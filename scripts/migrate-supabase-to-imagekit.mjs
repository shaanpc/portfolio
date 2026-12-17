#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const SUPABASE_URL = (
  process.env.VITE_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  "https://rnqxgytefqqvqonaggfz.supabase.co"
)
  .trim()
  .replace(/\/+$/, "");

const SUPABASE_ANON_KEY = (
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  "sb_publishable_kdVJyIaxgJY3BsPqHt4QTg_9EENsjJn"
).trim();

const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const IMAGEKIT_PRIVATE_KEY = (process.env.IMAGEKIT_PRIVATE_KEY || "").trim();
const IMAGEKIT_MAX_BYTES = 26214400; // 25 MB limit enforced by ImageKit API

const MANIFEST_PATH = path.resolve(process.cwd(), "scripts/migration-manifest.json");
const CLEANUP_REPORT_PATH = path.resolve(process.cwd(), "scripts/cleanup-dry-run.json");
const DELETION_REPORT_PATH = path.resolve(process.cwd(), "scripts/deletion-report.json");
const COVERS_GALLERY_DELETION_REPORT_PATH = path.resolve(
  process.cwd(),
  "scripts/covers-gallery-deletion-report.json",
);

const args = new Set(process.argv.slice(2));
const modeAuditOnly = args.has("--audit-only");
const modeUploadOnly = args.has("--upload-only");
const modeUpdateDb = args.has("--update-db");
const modeCleanupDryRun = args.has("--cleanup-dry-run");
const modeCleanupExecute = args.has("--cleanup-execute") && args.has("--confirm-delete");
const modeEmptyCoversGallery =
  args.has("--empty-covers-gallery") && args.has("--confirm-delete");

function isNewSupabaseApiKey(key) {
  return key.startsWith("sb_publishable_") || key.startsWith("sb_secret_");
}

function readHeaders(writeMode = false) {
  const key = writeMode && SUPABASE_SERVICE_ROLE_KEY ? SUPABASE_SERVICE_ROLE_KEY : SUPABASE_ANON_KEY;
  const headers = {
    apikey: key,
    "Content-Type": "application/json",
  };
  // New-format Supabase keys (sb_publishable_ / sb_secret_) are not JWTs and must only be sent in `apikey`.
  if (!isNewSupabaseApiKey(key)) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

function parseSupabaseStorageUrl(url) {
  const match = url.match(/\/storage\/v1\/object\/public\/([^/]+)\/(.+?)(?:\?.*)?$/);
  if (!match) return null;
  const bucket = match[1];
  const storagePath = decodeURIComponent(match[2]);
  const parts = storagePath.split("/");
  const fileName = parts[parts.length - 1] || "asset";
  const folder = parts.slice(0, -1).join("/") || "projects/misc";
  return { bucket, storagePath, folder, fileName };
}

function loadManifest() {
  try {
    if (fs.existsSync(MANIFEST_PATH)) {
      return JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
    }
  } catch {
    // Start fresh if unreadable
  }
  return {
    generatedAt: new Date().toISOString(),
    imagekitMaxBytes: IMAGEKIT_MAX_BYTES,
    assets: {},
  };
}

function saveManifest(manifest) {
  manifest.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n", "utf8");
}

async function fetchSupabaseJson(endpointPath, hdrs) {
  const res = await fetch(`${SUPABASE_URL}${endpointPath}`, { headers: hdrs });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  if (!res.ok) {
    const msg =
      (parsed && typeof parsed === "object" && (parsed.message || parsed.error || parsed.hint)) ||
      text.slice(0, 200) ||
      res.statusText;
    const code = parsed && typeof parsed === "object" && parsed.code ? ` [${parsed.code}]` : "";
    throw new Error(`Supabase REST GET ${endpointPath} failed (HTTP ${res.status}${code}): ${String(msg)}`);
  }
  if (!Array.isArray(parsed)) {
    throw new Error(`Supabase REST GET ${endpointPath} returned unexpected non-array payload (HTTP ${res.status}).`);
  }
  return parsed;
}

async function fetchDatabaseSnapshot() {
  const hdrs = readHeaders(Boolean(SUPABASE_SERVICE_ROLE_KEY));
  const [projects, projectImages, siteSettings] = await Promise.all([
    fetchSupabaseJson("/rest/v1/projects?select=*&order=display_order.asc", hdrs),
    fetchSupabaseJson("/rest/v1/project_images?select=*&order=display_order.asc", hdrs),
    fetchSupabaseJson("/rest/v1/site_settings?select=*", hdrs),
  ]);

  return { projects, projectImages, siteSettings };
}

function collectReferences({ projects, projectImages, siteSettings }) {
  const map = new Map();
  const addRef = (url, location, projectSlug = null) => {
    if (typeof url !== "string" || !url.includes("supabase.co/storage")) return;
    if (!map.has(url)) {
      map.set(url, { url, references: [], projectSlugs: new Set() });
    }
    const entry = map.get(url);
    entry.references.push(location);
    if (projectSlug) entry.projectSlugs.add(projectSlug);
  };

  for (const p of projects) {
    addRef(p.cover_image_url, `projects.cover_image_url:${p.slug}`, p.slug);
    addRef(p.content_styles?.seo?.seoImage, `projects.content_styles.seo.seoImage:${p.slug}`, p.slug);
    if (Array.isArray(p.content_blocks)) {
      p.content_blocks.forEach((b, i) => {
        addRef(b.imageUrl, `projects.content_blocks[${i}].imageUrl:${p.slug}`, p.slug);
        addRef(b.embedUrl, `projects.content_blocks[${i}].embedUrl:${p.slug}`, p.slug);
        if (Array.isArray(b.gridImages)) {
          b.gridImages.forEach((g, gi) =>
            addRef(g, `projects.content_blocks[${i}].gridImages[${gi}]:${p.slug}`, p.slug),
          );
        }
      });
    }
  }

  for (const img of projectImages) {
    addRef(img.image_url, `project_images(${img.image_type}):${img.id}`);
  }

  for (const s of siteSettings) {
    addRef(s.resume_url, `site_settings.resume_url:${s.id}`);
    if (Array.isArray(s.about_gallery_images)) {
      s.about_gallery_images.forEach((g, gi) =>
        addRef(g, `site_settings.about_gallery_images[${gi}]:${s.id}`),
      );
    }
  }

  return map;
}

async function listBucketObjects(bucket, prefix = "", out = []) {
  const hdrs = readHeaders(Boolean(SUPABASE_SERVICE_ROLE_KEY));
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/list/${bucket}`, {
    method: "POST",
    headers: hdrs,
    body: JSON.stringify({ prefix, limit: 1000, offset: 0 }),
  });
  const rows = await res.json();
  if (!Array.isArray(rows)) return out;
  for (const item of rows) {
    const fullPath = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.id === null) {
      await listBucketObjects(bucket, fullPath, out);
    } else {
      out.push({
        bucket,
        storagePath: fullPath,
        publicUrl: `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${fullPath}`,
        size: item.metadata?.size ?? 0,
        mime: item.metadata?.mimetype ?? "application/octet-stream",
      });
    }
  }
  return out;
}

async function findExistingImageKitFile(fileName, folder) {
  const auth = "Basic " + Buffer.from(`${IMAGEKIT_PRIVATE_KEY}:`).toString("base64");
  const normalizedPath = `${folder.startsWith("/") ? folder : `/${folder}`}/${fileName}`;
  const res = await fetch(
    `https://api.imagekit.io/v1/files?path=${encodeURIComponent(folder.startsWith("/") ? folder : `/${folder}`)}&limit=1000`,
    { headers: { Authorization: auth } },
  );
  if (!res.ok) return null;
  const rows = await res.json().catch(() => []);
  if (!Array.isArray(rows)) return null;
  return rows.find((f) => f.filePath === normalizedPath || f.name === fileName) || null;
}

async function resolveVerifiedImageKitUrl(rawUrl, width, height) {
  const cleanUrl = rawUrl.split("?")[0];
  const pixelCount = (width || 0) * (height || 0);
  const candidates = pixelCount > 25_000_000 ? [`${cleanUrl}?tr=orig-true`, cleanUrl] : [cleanUrl, `${cleanUrl}?tr=orig-true`];
  for (const candidate of candidates) {
    const res = await fetch(candidate, { method: "HEAD" });
    if (res.ok) return candidate;
  }
  return null;
}
async function uploadToImageKit(buffer, mime, fileName, folder) {
  const auth = "Basic " + Buffer.from(`${IMAGEKIT_PRIVATE_KEY}:`).toString("base64");
  const form = new FormData();
  form.append("file", new Blob([buffer], { type: mime }), fileName);
  form.append("fileName", fileName);
  form.append("folder", folder.startsWith("/") ? folder : `/${folder}`);
  form.append("useUniqueFileName", "false");
  form.append("overwriteFile", "false");

  const res = await fetch("https://upload.imagekit.io/api/v1/files/upload", {
    method: "POST",
    headers: { Authorization: auth },
    body: form,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.url) {
    throw new Error(body.message || `ImageKit upload HTTP ${res.status}`);
  }
  return body;
}

async function main() {
  const snapshot = await fetchDatabaseSnapshot();
  const refMap = collectReferences(snapshot);
  const manifest = loadManifest();

  for (const [url, info] of refMap.entries()) {
    const parsed = parseSupabaseStorageUrl(url);
    if (!parsed) continue;
    const prev = manifest.assets[url] || {};
    manifest.assets[url] = {
      ...prev,
      originalUrl: url,
      bucket: parsed.bucket,
      storagePath: parsed.storagePath,
      fileName: parsed.fileName,
      imagekitFolder: `/${parsed.folder}`,
      projectSlugs: Array.from(info.projectSlugs),
      references: info.references,
      status: prev.status || "pending",
    };
  }
  saveManifest(manifest);

  if (modeAuditOnly) {
    console.log(`Audit saved: ${Object.keys(manifest.assets).length} unique URLs.`);
    return;
  }

  if (modeUploadOnly || (!modeUpdateDb && !modeCleanupDryRun && !modeCleanupExecute)) {
    if (!IMAGEKIT_PRIVATE_KEY) {
      throw new Error("IMAGEKIT_PRIVATE_KEY is required for uploading assets to ImageKit.");
    }

    let uploaded = 0;
    let skippedExisting = 0;
    let skippedOverLimit = 0;
    let failed = 0;
    let totalMigratedBytes = 0;

    for (const [url, record] of Object.entries(manifest.assets)) {
      if (record.status === "verified" && record.imagekitUrl) {
        skippedExisting++;
        totalMigratedBytes += record.size || 0;
        continue;
      }

      try {
        const headRes = await fetch(url, { method: "HEAD" });
        if (!headRes.ok) {
          record.status = "failed";
          record.error = `Source HEAD returned ${headRes.status}`;
          failed++;
          saveManifest(manifest);
          continue;
        }
        const size = Number(headRes.headers.get("content-length") || 0);
        const mime = headRes.headers.get("content-type") || "application/octet-stream";
        record.size = size;
        record.mime = mime;

        if (size > IMAGEKIT_MAX_BYTES) {
          record.status = "skipped_over_limit";
          record.error = `Exceeds ImageKit 25 MB (${IMAGEKIT_MAX_BYTES} bytes) upload limit (${(size / 1024 / 1024).toFixed(2)} MB)`;
          skippedOverLimit++;
          saveManifest(manifest);
          console.log(`SKIP (>25MB): ${record.fileName} (${(size / 1024 / 1024).toFixed(2)} MB)`);
          continue;
        }

        let ikResult = await findExistingImageKitFile(record.fileName, record.imagekitFolder);
        if (!ikResult) {
          const dlRes = await fetch(url);
          if (!dlRes.ok) {
            record.status = "failed";
            record.error = `Source GET returned ${dlRes.status}`;
            failed++;
            saveManifest(manifest);
            continue;
          }
          const buf = Buffer.from(await dlRes.arrayBuffer());
          ikResult = await uploadToImageKit(buf, mime, record.fileName, record.imagekitFolder);
        }

        const verifiedUrl = await resolveVerifiedImageKitUrl(
          ikResult.url,
          ikResult.width,
          ikResult.height,
        );
        if (!verifiedUrl) {
          record.status = "failed";
          record.error = "ImageKit verification HEAD failed for both standard and orig-true URLs";
          failed++;
          saveManifest(manifest);
          continue;
        }

        record.imagekitUrl = verifiedUrl;
        record.imagekitFileId = ikResult.fileId;
        record.status = "verified";
        record.error = null;
        record.migratedAt = new Date().toISOString();
        uploaded++;
        totalMigratedBytes += size;
        saveManifest(manifest);
        console.log(`OK: ${record.fileName} -> ${ikResult.url}`);
      } catch (err) {
        record.status = "failed";
        record.error = err instanceof Error ? err.message : String(err);
        failed++;
        saveManifest(manifest);
        console.log(`FAIL: ${record.fileName} -> ${record.error}`);
      }
    }

    console.log(
      JSON.stringify(
        {
          totalUnique: Object.keys(manifest.assets).length,
          uploaded,
          skippedExisting,
          skippedOverLimit,
          failed,
          totalMigratedBytes,
          totalMigratedMB: Number((totalMigratedBytes / 1024 / 1024).toFixed(2)),
        },
        null,
        2,
      ),
    );
  }

  if (modeUpdateDb) {
    if (!SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error(
        "SUPABASE_SERVICE_ROLE_KEY is required to update Supabase PostgreSQL records under RLS.",
      );
    }
    const hdrs = readHeaders(true);
    const urlMap = new Map();
    for (const [orig, rec] of Object.entries(manifest.assets)) {
      if (rec.status === "verified" && rec.imagekitUrl) {
        urlMap.set(orig, rec.imagekitUrl);
      }
    }
    const replaceUrl = (u) => (typeof u === "string" && urlMap.has(u) ? urlMap.get(u) : u);

    let updatedProjects = 0;
    for (const p of snapshot.projects) {
      const nextCover = replaceUrl(p.cover_image_url);
      let changed = nextCover !== p.cover_image_url;

      const nextStyles = p.content_styles ? JSON.parse(JSON.stringify(p.content_styles)) : {};
      if (nextStyles?.seo?.seoImage) {
        const nextSeo = replaceUrl(nextStyles.seo.seoImage);
        if (nextSeo !== nextStyles.seo.seoImage) {
          nextStyles.seo.seoImage = nextSeo;
          changed = true;
        }
      }

      const nextBlocks = Array.isArray(p.content_blocks)
        ? p.content_blocks.map((b) => {
            const copy = { ...b };
            if (copy.imageUrl) {
              const nu = replaceUrl(copy.imageUrl);
              if (nu !== copy.imageUrl) {
                copy.imageUrl = nu;
                changed = true;
              }
            }
            if (copy.embedUrl) {
              const nu = replaceUrl(copy.embedUrl);
              if (nu !== copy.embedUrl) {
                copy.embedUrl = nu;
                changed = true;
              }
            }
            if (Array.isArray(copy.gridImages)) {
              copy.gridImages = copy.gridImages.map((g) => {
                const nu = replaceUrl(g);
                if (nu !== g) changed = true;
                return nu;
              });
            }
            return copy;
          })
        : p.content_blocks;

      if (changed) {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/projects?id=eq.${p.id}`, {
          method: "PATCH",
          headers: hdrs,
          body: JSON.stringify({
            cover_image_url: nextCover,
            content_styles: nextStyles,
            content_blocks: nextBlocks,
            updated_at: new Date().toISOString(),
          }),
        });
        if (!res.ok) throw new Error(`Failed updating project ${p.slug}: ${await res.text()}`);
        updatedProjects++;
      }
    }

    let updatedImages = 0;
    for (const img of snapshot.projectImages) {
      const nextUrl = replaceUrl(img.image_url);
      if (nextUrl !== img.image_url) {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/project_images?id=eq.${img.id}`, {
          method: "PATCH",
          headers: hdrs,
          body: JSON.stringify({ image_url: nextUrl }),
        });
        if (!res.ok) throw new Error(`Failed updating project_images ${img.id}: ${await res.text()}`);
        updatedImages++;
      }
    }

    let updatedSettings = 0;
    for (const s of snapshot.siteSettings) {
      const nextResume = replaceUrl(s.resume_url);
      let changed = nextResume !== s.resume_url;
      const nextAbout = Array.isArray(s.about_gallery_images)
        ? s.about_gallery_images.map((g) => {
            const nu = replaceUrl(g);
            if (nu !== g) changed = true;
            return nu;
          })
        : s.about_gallery_images;
      if (changed) {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/site_settings?id=eq.${s.id}`, {
          method: "PATCH",
          headers: hdrs,
          body: JSON.stringify({
            resume_url: nextResume,
            about_gallery_images: nextAbout,
            updated_at: new Date().toISOString(),
          }),
        });
        if (!res.ok) throw new Error(`Failed updating site_settings ${s.id}: ${await res.text()}`);
        updatedSettings++;
      }
    }

    console.log(JSON.stringify({ updatedProjects, updatedImages, updatedSettings }, null, 2));
  }

  if (modeCleanupDryRun) {
    const allObjects = [
      ...(await listBucketObjects("portfolio-images")),
      ...(await listBucketObjects("portfolio-assets")),
    ];
    const report = {
      generatedAt: new Date().toISOString(),
      totalStorageObjects: allObjects.length,
      eligibleForDeletion: [],
      keepReferenced: [],
      unreferencedOrphans: [],
    };

    for (const obj of allObjects) {
      const manifestEntry = manifest.assets[obj.publicUrl];
      if (!manifestEntry) {
        report.unreferencedOrphans.push(obj);
      } else if (manifestEntry.status === "verified" && manifestEntry.imagekitUrl) {
        report.eligibleForDeletion.push({
          ...obj,
          imagekitUrl: manifestEntry.imagekitUrl,
        });
      } else {
        report.keepReferenced.push({
          ...obj,
          reason: manifestEntry.error || manifestEntry.status,
        });
      }
    }

    fs.writeFileSync(CLEANUP_REPORT_PATH, JSON.stringify(report, null, 2) + "\n", "utf8");
    console.log(
      JSON.stringify(
        {
          totalStorageObjects: report.totalStorageObjects,
          eligibleCount: report.eligibleForDeletion.length,
          eligibleMB: Number(
            (report.eligibleForDeletion.reduce((s, x) => s + x.size, 0) / 1024 / 1024).toFixed(2),
          ),
          keepCount: report.keepReferenced.length,
          keepMB: Number(
            (report.keepReferenced.reduce((s, x) => s + x.size, 0) / 1024 / 1024).toFixed(2),
          ),
          orphanCount: report.unreferencedOrphans.length,
          orphanMB: Number(
            (report.unreferencedOrphans.reduce((s, x) => s + x.size, 0) / 1024 / 1024).toFixed(2),
          ),
        },
        null,
        2,
      ),
    );
  }

  if (modeCleanupExecute) {
    if (!SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error(
        "SUPABASE_SERVICE_ROLE_KEY is required to delete Supabase Storage objects.",
      );
    }
    if (!fs.existsSync(CLEANUP_REPORT_PATH)) {
      throw new Error("Missing scripts/cleanup-dry-run.json. Run --cleanup-dry-run first.");
    }

    const dryRun = JSON.parse(fs.readFileSync(CLEANUP_REPORT_PATH, "utf8"));
    const eligibleList = Array.isArray(dryRun.eligibleForDeletion)
      ? dryRun.eligibleForDeletion
      : [];
    const protectedSet = new Set([
      ...(dryRun.keepReferenced || []).map((x) => `${x.bucket}/${x.storagePath}`),
      ...(dryRun.unreferencedOrphans || []).map((x) => `${x.bucket}/${x.storagePath}`),
    ]);

    const targets = [];
    for (const item of eligibleList) {
      const m = manifest.assets[item.publicUrl];
      if (!m || m.status !== "verified" || !m.imagekitUrl || !m.imagekitUrl.includes("ik.imagekit.io")) {
        throw new Error(`Refusing deletion: unverified manifest entry for ${item.storagePath}`);
      }
      if (protectedSet.has(`${item.bucket}/${item.storagePath}`)) {
        throw new Error(`Refusing deletion: protected path ${item.bucket}/${item.storagePath}`);
      }
      if (refMap.has(item.publicUrl)) {
        throw new Error(
          `Refusing deletion: ${item.storagePath} is still referenced in live Supabase DB (${refMap.get(item.publicUrl).references.join(", ")})`,
        );
      }
      const headRes = await fetch(m.imagekitUrl, { method: "HEAD" });
      if (!headRes.ok) {
        throw new Error(`Refusing deletion: ImageKit URL returned HTTP ${headRes.status} for ${item.storagePath}`);
      }
      targets.push(item);
    }

    const hdrs = readHeaders(true);
    const BATCH_SIZE = 10;
    const deleted = [];
    const failed = [];

    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
      const batch = targets.slice(i, i + BATCH_SIZE);
      const byBucket = new Map();
      for (const item of batch) {
        if (!byBucket.has(item.bucket)) byBucket.set(item.bucket, []);
        byBucket.get(item.bucket).push(item);
      }

      for (const [bucket, items] of byBucket.entries()) {
        const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${bucket}`, {
          method: "DELETE",
          headers: hdrs,
          body: JSON.stringify({ prefixes: items.map((x) => x.storagePath) }),
        });
        if (!res.ok) {
          const errText = await res.text();
          for (const item of items) {
            failed.push({
              bucket: item.bucket,
              storagePath: item.storagePath,
              size: item.size,
              error: `HTTP ${res.status}: ${errText.slice(0, 200)}`,
            });
          }
        } else {
          for (const item of items) {
            deleted.push({
              bucket: item.bucket,
              storagePath: item.storagePath,
              size: item.size,
              imagekitUrl: item.imagekitUrl,
            });
          }
        }
      }
    }

    const remainingObjects = [
      ...(await listBucketObjects("portfolio-images")),
      ...(await listBucketObjects("portfolio-assets")),
    ];
    const remainingKeys = new Set(remainingObjects.map((o) => `${o.bucket}/${o.storagePath}`));
    const deletedStillPresent = deleted.filter((d) => remainingKeys.has(`${d.bucket}/${d.storagePath}`));
    const protectedMissing = Array.from(protectedSet).filter((k) => !remainingKeys.has(k));

    const bytesFreed = deleted.reduce((sum, x) => sum + (x.size || 0), 0);
    const deletionReport = {
      executedAt: new Date().toISOString(),
      requestedCount: targets.length,
      deletedCount: deleted.length,
      failedCount: failed.length,
      bytesFreed,
      mbFreed: Number((bytesFreed / 1024 / 1024).toFixed(2)),
      remainingStorageCount: remainingObjects.length,
      remainingStorageMB: Number(
        (remainingObjects.reduce((s, o) => s + (o.size || 0), 0) / 1024 / 1024).toFixed(2),
      ),
      deletedStillPresentCount: deletedStillPresent.length,
      protectedMissingCount: protectedMissing.length,
      deleted,
      failed,
    };

    fs.writeFileSync(DELETION_REPORT_PATH, JSON.stringify(deletionReport, null, 2) + "\n", "utf8");
    console.log(
      JSON.stringify(
        {
          requestedCount: deletionReport.requestedCount,
          deletedCount: deletionReport.deletedCount,
          failedCount: deletionReport.failedCount,
          bytesFreed: deletionReport.bytesFreed,
          mbFreed: deletionReport.mbFreed,
          remainingStorageCount: deletionReport.remainingStorageCount,
          remainingStorageMB: deletionReport.remainingStorageMB,
          deletedStillPresentCount: deletionReport.deletedStillPresentCount,
          protectedMissingCount: deletionReport.protectedMissingCount,
        },
        null,
        2,
      ),
    );
  }

  if (modeEmptyCoversGallery) {
    if (!SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error(
        "SUPABASE_SERVICE_ROLE_KEY is required to delete Supabase Storage objects.",
      );
    }
    if (!fs.existsSync(CLEANUP_REPORT_PATH)) {
      throw new Error("Missing scripts/cleanup-dry-run.json.");
    }

    const dryRun = JSON.parse(fs.readFileSync(CLEANUP_REPORT_PATH, "utf8"));
    const candidates = [
      ...(dryRun.keepReferenced || []),
      ...(dryRun.unreferencedOrphans || []),
    ].filter(
      (item) =>
        item.bucket === "portfolio-images" &&
        (item.storagePath.startsWith("projects/covers/") ||
          item.storagePath.startsWith("projects/gallery/")),
    );

    const targets = [];
    for (const item of candidates) {
      const headRes = await fetch(item.publicUrl, { method: "HEAD" });
      if (headRes.ok) {
        targets.push(item);
      }
    }

    const hdrs = readHeaders(true);
    const BATCH_SIZE = 10;
    const deleted = [];
    const failed = [];

    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
      const batch = targets.slice(i, i + BATCH_SIZE);
      const res = await fetch(`${SUPABASE_URL}/storage/v1/object/portfolio-images`, {
        method: "DELETE",
        headers: hdrs,
        body: JSON.stringify({ prefixes: batch.map((x) => x.storagePath) }),
      });
      if (!res.ok) {
        const errText = await res.text();
        for (const item of batch) {
          failed.push({
            storagePath: item.storagePath,
            size: item.size,
            error: `HTTP ${res.status}: ${errText.slice(0, 200)}`,
          });
        }
      } else {
        for (const item of batch) {
          deleted.push({
            storagePath: item.storagePath,
            size: item.size,
          });
        }
      }
    }

    const remainingCovers = await listBucketObjects("portfolio-images", "projects/covers");
    const remainingGallery = await listBucketObjects("portfolio-images", "projects/gallery");

    let stillReachableCount = 0;
    for (const item of targets) {
      const headRes = await fetch(item.publicUrl, { method: "HEAD" });
      if (headRes.ok) stillReachableCount++;
    }

    const bytesFreed = deleted.reduce((sum, x) => sum + (x.size || 0), 0);
    const report = {
      executedAt: new Date().toISOString(),
      requestedCount: targets.length,
      deletedCount: deleted.length,
      failedCount: failed.length,
      bytesFreed,
      mbFreed: Number((bytesFreed / 1024 / 1024).toFixed(2)),
      remainingCoversCount: remainingCovers.length,
      remainingGalleryCount: remainingGallery.length,
      stillReachableCount,
      deleted,
      failed,
    };

    fs.writeFileSync(
      COVERS_GALLERY_DELETION_REPORT_PATH,
      JSON.stringify(report, null, 2) + "\n",
      "utf8",
    );
    console.log(
      JSON.stringify(
        {
          requestedCount: report.requestedCount,
          deletedCount: report.deletedCount,
          failedCount: report.failedCount,
          bytesFreed: report.bytesFreed,
          mbFreed: report.mbFreed,
          remainingCoversCount: report.remainingCoversCount,
          remainingGalleryCount: report.remainingGalleryCount,
          stillReachableCount: report.stillReachableCount,
          reportFile: "scripts/covers-gallery-deletion-report.json",
        },
        null,
        2,
      ),
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
