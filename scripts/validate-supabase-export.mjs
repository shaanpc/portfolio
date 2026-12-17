#!/usr/bin/env node
/**
 * Read-only validator for Supabase database exports (6 JSON files) prior to
 * importing into Cloud Firestore.
 *
 * Usage:
 *   node scripts/validate-supabase-export.mjs [--dir exports]
 *
 * Never modifies the export directory, Supabase, or Firestore.
 */
import fs from "node:fs";
import path, { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SLUG_RE = /^[a-z0-9-]+$/;
const FIRESTORE_MAX_BYTES = 1_048_576; // 1 MiB

function parseArgs() {
  const args = process.argv.slice(2);
  const idx = args.indexOf("--dir");
  const dir = idx !== -1 && args[idx + 1] ? args[idx + 1] : "exports";
  return path.resolve(process.cwd(), dir);
}

function unwrapSupabaseSqlExport(parsed) {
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
}

function readJsonTable(exportDir, name, required = true) {
  const filePath = path.join(exportDir, `${name}.json`);
  if (!fs.existsSync(filePath)) {
    return {
      ok: false,
      missing: true,
      required,
      filePath,
      rows: [],
      error: `Missing ${name}.json`,
    };
  }
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = unwrapSupabaseSqlExport(JSON.parse(raw));
    if (!Array.isArray(parsed)) {
      return {
        ok: false,
        missing: false,
        required,
        filePath,
        rows: [],
        error: `${name}.json must contain a JSON array of rows.`,
      };
    }
    return { ok: true, missing: false, required, filePath, rows: parsed, error: null };
  } catch (err) {
    return {
      ok: false,
      missing: false,
      required,
      filePath,
      rows: [],
      error: `Invalid JSON in ${name}.json: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

function parseJsonField(val) {
  if (val === null || val === undefined) return { ok: true, value: val };
  if (typeof val === "object") return { ok: true, value: val };
  if (typeof val === "string") {
    try {
      return { ok: true, value: JSON.parse(val) };
    } catch {
      return { ok: false, value: null };
    }
  }
  return { ok: false, value: null };
}

export function validateExportDirectory(exportDir) {
  const errors = [];
  const warnings = [];
  const supabaseUrls = [];

  if (!fs.existsSync(exportDir)) {
    return {
      ok: false,
      exportDir,
      counts: {},
      maxDocumentBytes: 0,
      supabaseStorageRefsCount: 0,
      errors: [`Export directory not found: ${exportDir}`],
      warnings: [],
    };
  }

  const tables = {
    categories: readJsonTable(exportDir, "categories", true),
    projects: readJsonTable(exportDir, "projects", true),
    project_images: readJsonTable(exportDir, "project_images", true),
    cms_admins: readJsonTable(exportDir, "cms_admins", true),
    project_likes: readJsonTable(exportDir, "project_likes", false),
    site_settings: readJsonTable(exportDir, "site_settings", true),
  };

  for (const [name, res] of Object.entries(tables)) {
    if (!res.ok) {
      if (res.required) errors.push(res.error);
      else warnings.push(`${res.error} (optional if 0 likes exist)`);
    }
  }

  const categoryIds = new Set();
  const categorySlugs = new Set();
  for (const c of tables.categories.rows) {
    if (!c.id || !UUID_RE.test(String(c.id))) errors.push(`Invalid category UUID: ${c.id}`);
    if (categoryIds.has(c.id)) errors.push(`Duplicate category ID: ${c.id}`);
    categoryIds.add(c.id);
    if (!c.name || !String(c.name).trim()) errors.push(`Category ${c.id} missing name`);
    if (!c.slug || !SLUG_RE.test(String(c.slug))) errors.push(`Invalid category slug: ${c.slug}`);
    if (categorySlugs.has(c.slug)) errors.push(`Duplicate category slug: ${c.slug}`);
    categorySlugs.add(c.slug);
  }

  const projectIds = new Set();
  const projectSlugs = new Set();
  let maxDocBytes = 0;
  let maxDocSlug = null;
  let projectsWithoutLikesCount = 0;

  const trackUrl = (u, loc) => {
    if (typeof u === "string" && u.includes("supabase.co/storage")) {
      supabaseUrls.push({ loc, url: u });
    }
  };

  for (const p of tables.projects.rows) {
    if (!p.id || !UUID_RE.test(String(p.id))) errors.push(`Invalid project UUID: ${p.id}`);
    if (projectIds.has(p.id)) errors.push(`Duplicate project ID: ${p.id}`);
    projectIds.add(p.id);

    if (!p.title || !String(p.title).trim()) errors.push(`Project ${p.id} missing title`);
    if (!p.slug || !SLUG_RE.test(String(p.slug))) errors.push(`Invalid project slug: ${p.slug}`);
    if (projectSlugs.has(p.slug)) errors.push(`Duplicate project slug: ${p.slug}`);
    projectSlugs.add(p.slug);

    if (!["published", "draft"].includes(String(p.status))) {
      errors.push(`Project ${p.slug} has invalid status: ${p.status}`);
    }
    if (p.category_id && !categoryIds.has(p.category_id)) {
      errors.push(`Project ${p.slug} references missing category_id: ${p.category_id}`);
    }
    if (Number(p.likes_count ?? 0) < 0 || !Number.isFinite(Number(p.likes_count ?? 0))) {
      errors.push(`Project ${p.slug} has invalid likes_count: ${p.likes_count}`);
    }
    if (!Object.prototype.hasOwnProperty.call(p, "likes_count")) {
      projectsWithoutLikesCount += 1;
    }

    const blocksRes = parseJsonField(p.content_blocks);
    const stylesRes = parseJsonField(p.content_styles);
    const cropRes = parseJsonField(p.cover_crop_metadata);
    if (!blocksRes.ok) errors.push(`Project ${p.slug} has invalid JSON content_blocks`);
    if (!stylesRes.ok) errors.push(`Project ${p.slug} has invalid JSON content_styles`);
    if (!cropRes.ok) errors.push(`Project ${p.slug} has invalid JSON cover_crop_metadata`);

    trackUrl(p.cover_image_url, `projects.cover_image_url:${p.slug}`);
    const seoImg = stylesRes.value?.seo?.seoImage;
    trackUrl(seoImg, `projects.seoImage:${p.slug}`);
    if (Array.isArray(blocksRes.value)) {
      blocksRes.value.forEach((b, idx) => {
        trackUrl(b?.imageUrl, `projects.content_blocks[${idx}].imageUrl:${p.slug}`);
        trackUrl(b?.embedUrl, `projects.content_blocks[${idx}].embedUrl:${p.slug}`);
        if (Array.isArray(b?.gridImages)) {
          b.gridImages.forEach((g, gi) =>
            trackUrl(g, `projects.content_blocks[${idx}].gridImages[${gi}]:${p.slug}`),
          );
        }
      });
    }

    const docBytes = Buffer.byteLength(JSON.stringify(p), "utf8");
    if (docBytes > maxDocBytes) {
      maxDocBytes = docBytes;
      maxDocSlug = p.slug;
    }
    if (docBytes >= FIRESTORE_MAX_BYTES) {
      errors.push(`Project ${p.slug} exceeds Firestore 1 MiB limit (${docBytes} bytes)`);
    }
  }

  const imageIds = new Set();
  for (const img of tables.project_images.rows) {
    if (!img.id || !UUID_RE.test(String(img.id))) errors.push(`Invalid project_images UUID: ${img.id}`);
    if (imageIds.has(img.id)) errors.push(`Duplicate project_images ID: ${img.id}`);
    imageIds.add(img.id);
    if (!projectIds.has(img.project_id)) {
      errors.push(`project_images ${img.id} references missing project_id: ${img.project_id}`);
    }
    if (!["preview", "gallery"].includes(String(img.image_type))) {
      errors.push(`project_images ${img.id} has invalid image_type: ${img.image_type}`);
    }
    trackUrl(img.image_url, `project_images:${img.id}`);
  }

  const likeKeys = new Set();
  for (const lk of tables.project_likes.rows) {
    if (!projectIds.has(lk.project_id)) {
      errors.push(`project_likes ${lk.id} references missing project_id: ${lk.project_id}`);
    }
    const pairKey = `${lk.project_id}__${lk.visitor_id}`;
    if (likeKeys.has(pairKey)) errors.push(`Duplicate project_likes pair: ${pairKey}`);
    likeKeys.add(pairKey);
  }

  if (tables.cms_admins.ok && tables.cms_admins.rows.length === 0) {
    errors.push("cms_admins.json has 0 admin records.");
  }

  for (const s of tables.site_settings.rows) {
    trackUrl(s.resume_url, `site_settings.resume_url:${s.id}`);
    const aboutRes = parseJsonField(s.about_gallery_images);
    if (Array.isArray(aboutRes.value)) {
      aboutRes.value.forEach((g, gi) => trackUrl(g, `site_settings.about_gallery_images[${gi}]`));
    }
  }

  if (supabaseUrls.length > 0) {
    warnings.push(
      `Found ${supabaseUrls.length} remaining supabase.co/storage URL reference(s) in export.`,
    );
  }

  return {
    ok: errors.length === 0,
    exportDir,
    counts: {
      categories: tables.categories.rows.length,
      projects: tables.projects.rows.length,
      project_images: tables.project_images.rows.length,
      cms_admins: tables.cms_admins.rows.length,
      project_likes: tables.project_likes.rows.length,
      site_settings: tables.site_settings.rows.length,
    },
    maxDocumentBytes: maxDocBytes,
    maxDocumentSlug: maxDocSlug,
    schemaObservations: {
      projectsWithoutLikesCount,
      projectLikesEmpty: tables.project_likes.rows.length === 0,
      siteSettingsKeys: tables.site_settings.rows[0]
        ? Object.keys(tables.site_settings.rows[0])
        : [],
    },
    supabaseStorageRefsCount: supabaseUrls.length,
    supabaseStorageRefs: supabaseUrls,
    errors,
    warnings,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    const dir = parseArgs();
    const report = validateExportDirectory(dir);
    console.log(JSON.stringify(report, null, 2));
    if (!report.ok) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error("Export validation failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  }
}
