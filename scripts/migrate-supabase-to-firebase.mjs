#!/usr/bin/env node
/**
 * Idempotent Supabase-export -> Cloud Firestore migration script.
 *
 * Usage:
 *   node scripts/migrate-supabase-to-firebase.mjs --dir exports [--dry-run] [--force-overwrite] [--emulator-only]
 *
 * Safety guarantees:
 * - Deterministic document IDs (re-runs never create duplicates).
 * - Checks for conflicting existing documents before writing (refuses unless --force-overwrite).
 * - Never deletes or modifies unrelated Firestore documents.
 * - Never mutates source export files or Supabase records.
 * - Verifies imported document IDs, counts, and likes_count consistency after import.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { cert, getApp, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { validateExportDirectory } from "./validate-supabase-export.mjs";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const forceOverwrite = args.includes("--force-overwrite");
const emulatorOnly = args.includes("--emulator-only");
const dirIdx = args.indexOf("--dir");
const exportDir = path.resolve(
  process.cwd(),
  dirIdx !== -1 && args[dirIdx + 1] ? args[dirIdx + 1] : "exports",
);

function parseJson(val, fallback) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === "object") return val;
  if (typeof val === "string") {
    try {
      return JSON.parse(val);
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function readTable(name) {
  const filePath = path.join(exportDir, `${name}.json`);
  if (!fs.existsSync(filePath)) return [];
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function initAdminFirestore(requireEmulator = emulatorOnly) {
  const isEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
  if (requireEmulator && !isEmulator) {
    throw new Error("Refusing to run: --emulator-only requires FIRESTORE_EMULATOR_HOST.");
  }
  const projectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    "shan-portfolio-1a396"
  ).trim();

  if (getApps().length > 0) return getFirestore(getApp());
  if (isEmulator) {
    return getFirestore(initializeApp({ projectId }));
  }

  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || "").trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n").trim();
  if (!clientEmail || !privateKey) {
    throw new Error(
      "FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY are required when not using the Firestore Emulator.",
    );
  }
  return getFirestore(
    initializeApp({ credential: cert({ projectId, clientEmail, privateKey }), projectId }),
  );
}

async function checkForConflicts(db, ops) {
  if (ops.length === 0) return [];
  const conflicts = [];
  const CHUNK = 100;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const slice = ops.slice(i, i + CHUNK);
    const snaps = await db.getAll(...slice.map((o) => o.ref));
    snaps.forEach((snap, idx) => {
      if (!snap.exists) return;
      const existing = snap.data() || {};
      const incoming = slice[idx].data;
      // Same Supabase-migrated record (matching slug/id/email) is safe for idempotent rerun.
      const isSameProject =
        slice[idx].collection === "projects" &&
        existing.id === incoming.id &&
        existing.slug === incoming.slug;
      const isSameCategory =
        slice[idx].collection === "categories" &&
        existing.id === incoming.id &&
        existing.slug === incoming.slug;
      const isSameImage =
        slice[idx].collection === "project_images" &&
        existing.id === incoming.id &&
        existing.project_id === incoming.project_id;
      const isSameAdmin =
        slice[idx].collection === "cms_admins" && existing.email === incoming.email;
      const isSameLike =
        slice[idx].collection === "project_likes" &&
        existing.project_id === incoming.project_id &&
        existing.visitor_id === incoming.visitor_id;
      const isSameSettings =
        slice[idx].collection === "site_settings" && existing.id === incoming.id;

      if (
        !isSameProject &&
        !isSameCategory &&
        !isSameImage &&
        !isSameAdmin &&
        !isSameLike &&
        !isSameSettings
      ) {
        conflicts.push({
          path: snap.ref.path,
          reason: "Existing document has differing identity/keys",
        });
      }
    });
  }
  return conflicts;
}

async function commitInBatches(db, ops) {
  const MAX_OPS_PER_BATCH = 400;
  const MAX_BYTES_PER_BATCH = 4 * 1024 * 1024; // 4 MiB safety margin under Firestore 10 MiB limit
  let batchesCommitted = 0;
  let currentBatch = db.batch();
  let currentOps = 0;
  let currentBytes = 0;

  for (const op of ops) {
    const opBytes = Buffer.byteLength(JSON.stringify(op.data), "utf8");
    if (
      currentOps > 0 &&
      (currentOps >= MAX_OPS_PER_BATCH || currentBytes + opBytes > MAX_BYTES_PER_BATCH)
    ) {
      await currentBatch.commit();
      batchesCommitted++;
      currentBatch = db.batch();
      currentOps = 0;
      currentBytes = 0;
    }
    currentBatch.set(op.ref, op.data, { merge: false });
    currentOps++;
    currentBytes += opBytes;
  }

  if (currentOps > 0) {
    await currentBatch.commit();
    batchesCommitted++;
  }
  return batchesCommitted;
}

export async function runImport({
  dir = exportDir,
  isDryRun = dryRun,
  allowForceOverwrite = forceOverwrite,
  requireEmulator = emulatorOnly,
} = {}) {
  const validation = validateExportDirectory(dir);
  if (!validation.ok) {
    throw new Error(`Export validation failed: ${validation.errors.join("; ")}`);
  }

  const readFromDir = (name) => {
    const filePath = path.join(dir, `${name}.json`);
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (
      Array.isArray(parsed) &&
      parsed.length === 1 &&
      parsed[0] &&
      typeof parsed[0] === "object"
    ) {
      if (Array.isArray(parsed[0].data)) return parsed[0].data;
      if (Array.isArray(parsed[0].coalesce)) return parsed[0].coalesce;
    }
    return parsed;
  };

  const categories = readFromDir("categories");
  const projects = readFromDir("projects");
  const projectImages = readFromDir("project_images");
  const cmsAdmins = readFromDir("cms_admins");
  const projectLikes = readFromDir("project_likes");
  const siteSettings = readFromDir("site_settings");

  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));
  const projectById = new Map(projects.map((p) => [p.id, p]));

  // Non-destructive likes_count consistency check
  const likesCountByProject = new Map();
  for (const lk of projectLikes) {
    likesCountByProject.set(lk.project_id, (likesCountByProject.get(lk.project_id) || 0) + 1);
  }
  const likesWarnings = [];
  for (const p of projects) {
    const exportedRowCount = likesCountByProject.get(p.id) || 0;
    const storedCount = Math.max(0, Number(p.likes_count ?? 0));
    if (projectLikes.length > 0 && storedCount !== exportedRowCount) {
      likesWarnings.push(
        `Project ${p.slug}: likes_count=${storedCount} differs from project_likes rows=${exportedRowCount} (preserved source value ${storedCount}).`,
      );
    }
  }

  if (isDryRun) {
    return {
      mode: "dry-run",
      valid: true,
      writesPerformed: 0,
      wouldImport: validation.counts,
      maxDocumentBytes: validation.maxDocumentBytes,
      warnings: [...validation.warnings, ...likesWarnings],
    };
  }

  const db = initAdminFirestore(requireEmulator);
  const ops = [];

  for (const c of categories) {
    ops.push({
      collection: "categories",
      ref: db.collection("categories").doc(c.id),
      data: {
        id: c.id,
        name: String(c.name).trim(),
        slug: String(c.slug).trim(),
        display_order: Number(c.display_order ?? 0),
        created_at: c.created_at || new Date().toISOString(),
      },
    });
  }

  for (const p of projects) {
    ops.push({
      collection: "projects",
      ref: db.collection("projects").doc(p.id),
      data: {
        id: p.id,
        title: String(p.title).trim(),
        subtitle: p.subtitle ?? null,
        slug: String(p.slug).trim(),
        category_id: p.category_id ?? null,
        category_name:
          (p.category_id && categoryNameById.get(p.category_id)) || "Branding & Identity",
        project_number: p.project_number ?? null,
        year: p.year ?? null,
        client: p.client ?? null,
        tools: p.tools ?? null,
        short_description: p.short_description ?? null,
        detailed_description: p.detailed_description ?? null,
        cover_image_url: String(p.cover_image_url || ""),
        cover_position_x: Number(p.cover_position_x ?? 50),
        cover_position_y: Number(p.cover_position_y ?? 50),
        cover_zoom: Number(p.cover_zoom ?? 1),
        cover_crop_metadata: parseJson(p.cover_crop_metadata, {
          x: 50,
          y: 50,
          zoom: 1,
          fit: "cover",
        }),
        behance_url: p.behance_url ?? null,
        contra_url: p.contra_url ?? null,
        content_blocks: parseJson(p.content_blocks, []),
        content_styles: parseJson(p.content_styles, {
          imageSpacing: 24,
          imageLayout: "contained",
          imageBackground: "none",
        }),
        status: p.status === "draft" ? "draft" : "published",
        is_featured: Boolean(p.is_featured),
        display_order: Number(p.display_order ?? 0),
        likes_count: Math.max(0, Number(p.likes_count ?? 0)),
        created_at: p.created_at || new Date().toISOString(),
        updated_at: p.updated_at || new Date().toISOString(),
      },
    });
  }

  for (const img of projectImages) {
    const parent = projectById.get(img.project_id);
    ops.push({
      collection: "project_images",
      ref: db.collection("project_images").doc(img.id),
      data: {
        id: img.id,
        project_id: img.project_id,
        project_status: parent?.status === "draft" ? "draft" : "published",
        image_url: String(img.image_url),
        image_type: img.image_type === "preview" ? "preview" : "gallery",
        display_order: Number(img.display_order ?? 0),
        created_at: img.created_at || new Date().toISOString(),
      },
    });
  }

  for (const adm of cmsAdmins) {
    const email = String(adm.email).trim().toLowerCase();
    ops.push({
      collection: "cms_admins",
      ref: db.collection("cms_admins").doc(email),
      data: {
        email,
        role: "admin",
        created_at: adm.created_at || new Date().toISOString(),
      },
    });
  }

  for (const lk of projectLikes) {
    const parent = projectById.get(lk.project_id);
    ops.push({
      collection: "project_likes",
      ref: db.collection("project_likes").doc(`${lk.project_id}__${lk.visitor_id}`),
      data: {
        project_id: lk.project_id,
        project_slug: parent?.slug || "",
        visitor_id: String(lk.visitor_id),
        created_at: lk.created_at || new Date().toISOString(),
      },
    });
  }

  for (const s of siteSettings) {
    ops.push({
      collection: "site_settings",
      ref: db.collection("site_settings").doc(String(s.id || "default")),
      data: {
        ...s,
        default_cover_position: parseJson(s.default_cover_position, {
          x: 50,
          y: 50,
          zoom: 1,
          fit: "cover",
        }),
        about_gallery_images: parseJson(s.about_gallery_images, []),
        about_bg_animation: parseJson(s.about_bg_animation, {
          enabled: true,
          style: "curved",
        }),
      },
    });
  }

  const conflicts = await checkForConflicts(db, ops);
  if (conflicts.length > 0 && !allowForceOverwrite) {
    throw new Error(
      `Conflicting existing Firestore document(s) detected: ${conflicts.map((c) => c.path).join(", ")}. Re-run with --force-overwrite only if intended.`,
    );
  }

  const batchesCommitted = await commitInBatches(db, ops);

  // Verify every imported doc ID exists in Firestore + collection counts
  const verifiedIdsByCollection = {
    categories: 0,
    projects: 0,
    project_images: 0,
    cms_admins: 0,
    project_likes: 0,
    site_settings: 0,
  };
  const CHUNK = 100;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const slice = ops.slice(i, i + CHUNK);
    const snaps = await db.getAll(...slice.map((o) => o.ref));
    snaps.forEach((snap, idx) => {
      if (snap.exists) verifiedIdsByCollection[slice[idx].collection]++;
    });
  }

  const destCounts = {};
  for (const col of Object.keys(verifiedIdsByCollection)) {
    const agg = await db.collection(col).count().get();
    destCounts[col] = agg.data().count;
  }

  return {
    mode: "import-complete",
    batchesCommitted,
    sourceCounts: validation.counts,
    verifiedIdsByCollection,
    destinationCounts: destCounts,
    warnings: [...validation.warnings, ...likesWarnings],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runImport()
    .then((res) => console.log(JSON.stringify(res, null, 2)))
    .catch((err) => {
      console.error("Import failed:", err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
