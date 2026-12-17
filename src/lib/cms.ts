import seedWorks from "@/data/works.json";
import {
  configuredAdminEmail,
  getSupabaseClient,
  getSupabaseHost,
  isAuthorizedAdminEmail,
  isSupabaseConfigured,
} from "./supabase";
import {
  DEFAULT_CATEGORIES,
  DEFAULT_PROJECT_STYLES,
  mapSupabaseRowToWork,
  mapSupabaseSettingsRow,
  normalizeContentBlocks,
  normalizeCoverPosition,
  normalizeProjectStyles,
  normalizeSiteSettings,
  normalizeWork,
  type SiteSettings,
  type Work,
} from "./works";

export interface CmsSession {
  authenticated: boolean;
  mode: "supabase" | "firebase" | "local";
  email?: string;
}

function isFirebaseCmsAuthSelected(): boolean {
  const raw = (import.meta.env?.VITE_CMS_AUTH_PROVIDER as string | undefined)
    ?.trim()
    .toLowerCase();
  return Boolean(raw && raw !== "supabase");
}

export function getActiveCmsAuthMode(): "firebase" | "supabase" | "local" {
  if (isFirebaseCmsAuthSelected()) return "firebase";
  if (isSupabaseConfigured) return "supabase";
  return "local";
}

async function loadFirebaseAuthModule() {
  return import("./firebase-auth");
}

export interface CmsMeta {
  categories: string[];
  settings: SiteSettings;
}

export type StorageFolder =
  | "projects/covers"
  | "projects/previews"
  | "projects/gallery"
  | "projects/videos";

const STORAGE_BUCKET = "portfolio-images";
const ASSETS_BUCKET = "portfolio-assets";
const ALLOWED_MIME = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"]);
const ALLOWED_VIDEO_MIME = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const MAX_IMAGE_BYTES = 50 * 1024 * 1024; // 50 MB
const IMAGEKIT_PLAN_MAX_BYTES = 26_214_400; // 25 MB ImageKit per-file upload limit
const MAX_RESUME_BYTES = 10 * 1024 * 1024; // 10 MB

function toSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "item"
  );
}

async function resolveCategoryIdMap(
  categoryNames: string[],
): Promise<Map<string, string>> {
  const sb = getSupabaseClient();
  const map = new Map<string, string>();
  if (!sb) return map;

  const { data: existing, error: existingErr } = await sb
    .from("categories")
    .select("id, name");
  if (existingErr) throw new Error(`Failed to load categories: ${existingErr.message}`);

  const normalizedExisting = new Map<string, string>();
  for (const row of existing ?? []) {
    const rawName = String(row.name);
    const id = String(row.id);
    map.set(rawName, id);
    normalizedExisting.set(rawName.trim().toLowerCase(), id);
  }

  const missing: string[] = [];
  const seenMissing = new Set<string>();
  for (const rawName of categoryNames) {
    const trimmed = rawName.trim();
    if (!trimmed) continue;
    const norm = trimmed.toLowerCase();
    const existingId = normalizedExisting.get(norm);
    if (existingId) {
      map.set(rawName, existingId);
    } else if (!seenMissing.has(norm)) {
      seenMissing.add(norm);
      missing.push(trimmed);
    }
  }

  if (missing.length > 0) {
    const { data: inserted, error: insertErr } = await sb
      .from("categories")
      .upsert(
        missing.map((name, i) => ({
          name,
          slug: toSlug(name),
          display_order: (existing?.length ?? 0) + i + 1,
        })),
        { onConflict: "name" },
      )
      .select("id, name");
    if (insertErr) throw new Error(`Failed to create categories: ${insertErr.message}`);
    for (const row of inserted ?? []) {
      const rawName = String(row.name);
      const id = String(row.id);
      map.set(rawName, id);
      normalizedExisting.set(rawName.trim().toLowerCase(), id);
    }
    for (const rawName of categoryNames) {
      const id = normalizedExisting.get(rawName.trim().toLowerCase());
      if (id) map.set(rawName, id);
    }
  }

  return map;
}

function formatSupabaseProjectError(
  error: { code?: string; message?: string } | null | undefined,
  fallback: string,
): Error {
  const code = error?.code ?? "";
  const message = error?.message?.trim() || fallback;
  const host = getSupabaseHost();

  if (
    code === "PGRST204" ||
    code === "42703" ||
    /schema cache/i.test(message) ||
    /column .* does not exist/i.test(message)
  ) {
    return new Error(
      `${message} (Supabase host: ${host}). Run supabase/fix_content_blocks_cache.sql in this project's SQL Editor to ensure content_blocks/content_styles exist and reload the PostgREST schema cache (NOTIFY pgrst, 'reload schema';).`,
    );
  }

  return new Error(message);
}

function buildProjectPayload(w: Work, idx: number, categoryId?: string | null) {
  const pos = normalizeCoverPosition(w.coverPosition);
  return {
    slug: w.id,
    title: w.title,
    subtitle: w.subtitle ?? null,
    category_id: categoryId ?? null,
    project_number: w.projectNumber ?? String(idx + 1).padStart(2, "0"),
    year: w.year ?? null,
    client: w.client ?? null,
    tools: w.medium ?? null,
    short_description: w.description ?? null,
    detailed_description: w.story ?? null,
    cover_image_url: w.imageSrc,
    cover_position_x: pos.x,
    cover_position_y: pos.y,
    cover_zoom: pos.zoom,
    cover_crop_metadata: pos,
    behance_url: w.behanceUrl ?? null,
    contra_url: w.contraUrl ?? null,
    content_blocks: normalizeContentBlocks(w.contentBlocks ?? []),
    content_styles: normalizeProjectStyles({
      ...(w.contentStyles ?? DEFAULT_PROJECT_STYLES),
      seo: {
        seoTitle: w.seoTitle,
        seoDescription: w.seoDescription,
        seoImage: w.seoImage,
        coverAlt: w.coverAlt,
      },
    }),
    status: w.status === "draft" ? "draft" : "published",
    is_featured: Boolean(w.featured),
    display_order: typeof w.sortOrder === "number" ? w.sortOrder : idx,
    updated_at: new Date().toISOString(),
  };
}

async function syncProjectImages(projectUuid: string, work: Work) {
  const sb = getSupabaseClient();
  if (!sb) return;

  const { error: delErr } = await sb.from("project_images").delete().eq("project_id", projectUuid);
  if (delErr) {
    throw new Error(`Failed to clear project_images: ${delErr.message}`);
  }

  const rows: {
    project_id: string;
    image_url: string;
    image_type: "preview" | "gallery";
    display_order: number;
  }[] = [];

  (work.previewImages ?? []).forEach((url, idx) => {
    rows.push({
      project_id: projectUuid,
      image_url: url,
      image_type: "preview",
      display_order: idx,
    });
  });

  (work.gallery ?? []).forEach((url, idx) => {
    rows.push({
      project_id: projectUuid,
      image_url: url,
      image_type: "gallery",
      display_order: idx,
    });
  });

  if (rows.length > 0) {
    const { error } = await sb.from("project_images").insert(rows);
    if (error) throw new Error(error.message);
  }
}

async function loadFirebaseCmsModule() {
  return import("./firebase-cms");
}

export function extractStoragePathFromUrl(url: string): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${STORAGE_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(url.slice(idx + marker.length).split("?")[0]);
}

export async function deleteCmsStorageFile(url: string): Promise<void> {
  if (isFirebaseCmsAuthSelected()) {
    const fbCms = await loadFirebaseCmsModule();
    await fbCms.deleteFirebaseImageKitFile(url);
  }
}

let suppressAuthExpired = false;

type AdminCheckResult =
  | { ok: true; email: string }
  | { ok: false; reason: string };

async function verifySupabaseAdmin(
  sb: NonNullable<ReturnType<typeof getSupabaseClient>>,
  fallbackEmail?: string | null,
): Promise<AdminCheckResult> {
  const host = getSupabaseHost();
  const { data: sessionData, error: sessionErr } = await sb.auth.getSession();
  if (sessionErr) {
    return { ok: false, reason: `Session check failed on ${host}: ${sessionErr.message}` };
  }
  if (!sessionData.session) {
    return { ok: false, reason: `No active Supabase session on ${host}.` };
  }

  const sessionEmail = (sessionData.session.user?.email ?? fallbackEmail ?? "").trim().toLowerCase();
  if (!sessionEmail) {
    return { ok: false, reason: `Authenticated session on ${host} has no user email.` };
  }

  if (!isAuthorizedAdminEmail(sessionEmail)) {
    return {
      ok: false,
      reason: `Access denied on ${host}: "${sessionEmail}" does not match VITE_CMS_ADMIN_EMAIL ("${configuredAdminEmail ?? ""}").`,
    };
  }

  const [{ data: isAdminRpc, error: rpcErr }, { data: adminRows, error: adminErr }] =
    await Promise.all([
      sb.rpc("is_cms_admin"),
      sb.from("cms_admins").select("email"),
    ]);

  const matchedRow = (adminRows ?? []).some(
    (row) => typeof row.email === "string" && row.email.trim().toLowerCase() === sessionEmail,
  );

  if (isAdminRpc === true && matchedRow) {
    return { ok: true, email: sessionEmail };
  }

  if (isAdminRpc === true && !matchedRow) {
    const detail = adminErr
      ? `SELECT error ${adminErr.code ?? "unknown"}: ${adminErr.message}`
      : `SELECT returned ${adminRows?.length ?? 0} rows`;
    return {
      ok: false,
      reason: `Admin check mismatch on ${host} for "${sessionEmail}": is_cms_admin() returned true, but public.cms_admins ${detail}.`,
    };
  }

  if (rpcErr) {
    const rpcDetail = `${rpcErr.code ?? "unknown"}: ${rpcErr.message}`;
    const tableDetail = adminErr
      ? `${adminErr.code ?? "unknown"}: ${adminErr.message}`
      : `${adminRows?.length ?? 0} rows (matched=${String(matchedRow)})`;
    return {
      ok: false,
      reason: `Admin verification failed on ${host} for "${sessionEmail}". is_cms_admin() RPC error [${rpcDetail}]; cms_admins SELECT [${tableDetail}].`,
    };
  }

  const tableDetail = adminErr
    ? `cms_admins SELECT error [${adminErr.code ?? "unknown"}: ${adminErr.message}]`
    : `cms_admins visible rows: ${adminRows?.length ?? 0}`;
  return {
    ok: false,
    reason: `Access denied on ${host} for "${sessionEmail}": is_cms_admin() returned false (${tableDetail}). Confirm public.cms_admins contains "${sessionEmail}" in project ${host}.`,
  };
}

export function subscribeCmsAuthChange(onExpired: () => void): () => void {
  if (isFirebaseCmsAuthSelected()) {
    let unsub: (() => void) | undefined;
    let disposed = false;
    void loadFirebaseAuthModule()
      .then((fbAuth) => {
        if (disposed) return;
        unsub = fbAuth.subscribeFirebaseCmsAuthChange(onExpired, () => suppressAuthExpired);
      })
      .catch(() => {});
    return () => {
      disposed = true;
      unsub?.();
    };
  }

  if (!isSupabaseConfigured) return () => {};
  const sb = getSupabaseClient();
  if (!sb) return () => {};
  const { data } = sb.auth.onAuthStateChange((event, session) => {
    if (suppressAuthExpired) return;
    if (event === "SIGNED_OUT" || (event === "TOKEN_REFRESHED" && !session)) {
      onExpired();
    }
  });
  return () => data.subscription.unsubscribe();
}

export async function getCmsSession(): Promise<CmsSession> {
  if (isFirebaseCmsAuthSelected()) {
    const fbAuth = await loadFirebaseAuthModule();
    if (fbAuth.getCmsAuthProvider() === "firebase") {
      suppressAuthExpired = true;
      try {
        return await fbAuth.getFirebaseCmsSession(() => suppressAuthExpired);
      } finally {
        suppressAuthExpired = false;
      }
    }
  }

  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (sb) {
      suppressAuthExpired = true;
      try {
        const { data } = await sb.auth.getSession();
        if (!data.session) {
          return { authenticated: false, mode: "supabase" };
        }
        const check = await verifySupabaseAdmin(sb, data.session.user?.email);
        if (!check.ok) {
          await sb.auth.signOut();
          return { authenticated: false, mode: "supabase" };
        }
        return {
          authenticated: true,
          mode: "supabase",
          email: check.email,
        };
      } finally {
        suppressAuthExpired = false;
      }
    }
  }

  const res = await fetch("/api/cms/session", { cache: "no-store", credentials: "same-origin" });
  if (!res.ok) return { authenticated: false, mode: "local" };
  return (await res.json()) as CmsSession;
}

export async function loginCms(params: { email?: string; password: string }): Promise<CmsSession> {
  if (isFirebaseCmsAuthSelected()) {
    const fbAuth = await loadFirebaseAuthModule();
    if (fbAuth.getCmsAuthProvider() === "firebase") {
      suppressAuthExpired = true;
      try {
        return await fbAuth.loginFirebaseCms(params);
      } finally {
        suppressAuthExpired = false;
      }
    }
  }

  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (!sb) throw new Error("Supabase client unavailable");
    const trimmedEmail = params.email?.trim();
    if (!trimmedEmail) throw new Error("Admin email is required");

    suppressAuthExpired = true;
    try {
      const { data, error } = await sb.auth.signInWithPassword({
        email: trimmedEmail,
        password: params.password,
      });
      if (error) {
        throw new Error(`Sign-in failed on ${getSupabaseHost()}: ${error.message}`);
      }

      if (data.session) {
        await sb.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
      }

      const check = await verifySupabaseAdmin(sb, data.user?.email ?? trimmedEmail);
      if (!check.ok) {
        await sb.auth.signOut();
        throw new Error(check.reason);
      }

      return {
        authenticated: true,
        mode: "supabase",
        email: check.email,
      };
    } finally {
      suppressAuthExpired = false;
    }
  }

  const res = await fetch("/api/cms/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ password: params.password }),
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string; authenticated?: boolean };
  if (!res.ok || !body.authenticated) {
    throw new Error(body.error || "Invalid credentials");
  }
  return { authenticated: true, mode: "local" };
}

export async function logoutCms(): Promise<void> {
  if (isFirebaseCmsAuthSelected()) {
    const fbAuth = await loadFirebaseAuthModule();
    if (fbAuth.getCmsAuthProvider() === "firebase") {
      suppressAuthExpired = true;
      try {
        await fbAuth.logoutFirebaseCms();
      } finally {
        suppressAuthExpired = false;
      }
      return;
    }
  }

  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (sb) {
      suppressAuthExpired = true;
      try {
        await sb.auth.signOut();
      } finally {
        suppressAuthExpired = false;
      }
    }
    return;
  }
  await fetch("/api/cms/logout", { method: "POST", credentials: "same-origin" });
}

export interface MigrationReport {
  totalSeedProjects: number;
  projectsMigrated: number;
  projectsSkipped: number;
  coverImagesUploaded: number;
  previewImagesUploaded: number;
  galleryImagesUploaded: number;
  failedAssets: string[];
  errors: string[];
}

function inferMimeType(path: string, fallback?: string): string {
  if (fallback && ALLOWED_MIME.has(fallback.toLowerCase())) return fallback;
  const ext = path.split(".").pop()?.toLowerCase();
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  return "image/png";
}

async function migrateLocalAssetToStorage(
  sb: NonNullable<ReturnType<typeof getSupabaseClient>>,
  assetPath: string,
  folder: StorageFolder,
  projectSlug: string,
): Promise<{ url: string; uploaded: boolean }> {
  if (!assetPath) {
    throw new Error("Empty asset path");
  }
  if (/^https?:\/\//i.test(assetPath) || extractStoragePathFromUrl(assetPath)) {
    return { url: assetPath, uploaded: false };
  }

  const normalizedUrl = assetPath.startsWith("/") ? assetPath : `/${assetPath}`;
  const response = await fetch(normalizedUrl, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} fetching ${normalizedUrl}`);
  }

  const blob = await response.blob();
  const rawFilename = normalizedUrl.split("/").pop() || "image.png";
  const dotIdx = rawFilename.lastIndexOf(".");
  const base = dotIdx > 0 ? rawFilename.slice(0, dotIdx) : rawFilename;
  const ext = (dotIdx > 0 ? rawFilename.slice(dotIdx + 1) : "png").toLowerCase();
  const safeFile = `${toSlug(base).slice(0, 64) || "image"}.${ext}`;
  const storagePath = `${folder}/${toSlug(projectSlug)}/${safeFile}`;

  const contentType = inferMimeType(rawFilename, blob.type);
  const { error: uploadErr } = await sb.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, blob, {
      contentType,
      cacheControl: "3600",
      upsert: true,
    });

  if (uploadErr) {
    throw new Error(`Storage upload failed (${storagePath}): ${uploadErr.message}`);
  }

  const { data } = sb.storage.from(STORAGE_BUCKET).getPublicUrl(storagePath);
  return { url: data.publicUrl, uploaded: true };
}

export async function migrateSeedWorksToSupabase(): Promise<MigrationReport> {
  if (!isSupabaseConfigured) {
    throw new Error("Supabase is not configured");
  }
  const sb = getSupabaseClient();
  if (!sb) throw new Error("Supabase client unavailable");

  const report: MigrationReport = {
    totalSeedProjects: (seedWorks as Partial<Work>[]).length,
    projectsMigrated: 0,
    projectsSkipped: 0,
    coverImagesUploaded: 0,
    previewImagesUploaded: 0,
    galleryImagesUploaded: 0,
    failedAssets: [],
    errors: [],
  };

  const { data: existingRows, error: existingErr } = await sb
    .from("projects")
    .select("id, slug, cover_image_url");
  if (existingErr) {
    throw new Error(`Failed to check existing projects: ${existingErr.message}`);
  }

  const existingBySlug = new Map<string, { id: string; coverUrl: string }>();
  for (const row of existingRows ?? []) {
    existingBySlug.set(String(row.slug), {
      id: String(row.id),
      coverUrl: String(row.cover_image_url ?? ""),
    });
  }

  const initial = (seedWorks as Partial<Work>[]).map((w, i) =>
    normalizeWork(
      {
        ...w,
        status: w.status === "draft" ? "draft" : "published",
        sortOrder: typeof w.sortOrder === "number" ? w.sortOrder : i,
        projectNumber: w.projectNumber ?? String(i + 1).padStart(2, "0"),
      },
      i,
    ),
  );

  const catMap = await resolveCategoryIdMap(initial.map((w) => w.category));

  for (let i = 0; i < initial.length; i += 1) {
    const w = initial[i];
    const existing = existingBySlug.get(w.id);
    // Idempotent duplicate protection: skip projects already migrated with hosted URLs
    if (existing && /^https?:\/\//i.test(existing.coverUrl)) {
      report.projectsSkipped += 1;
      continue;
    }

    try {
      let coverUrl = w.imageSrc;
      try {
        const res = await migrateLocalAssetToStorage(sb, w.imageSrc, "projects/covers", w.id);
        coverUrl = res.url;
        if (res.uploaded) report.coverImagesUploaded += 1;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        report.failedAssets.push(`${w.id} cover (${w.imageSrc}): ${msg}`);
      }

      const migratedPreviews: string[] = [];
      for (const previewPath of w.previewImages ?? []) {
        try {
          const res = await migrateLocalAssetToStorage(sb, previewPath, "projects/previews", w.id);
          migratedPreviews.push(res.url);
          if (res.uploaded) report.previewImagesUploaded += 1;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          report.failedAssets.push(`${w.id} preview (${previewPath}): ${msg}`);
        }
      }

      const migratedGallery: string[] = [];
      for (const galleryPath of w.gallery ?? []) {
        try {
          const res = await migrateLocalAssetToStorage(sb, galleryPath, "projects/gallery", w.id);
          migratedGallery.push(res.url);
          if (res.uploaded) report.galleryImagesUploaded += 1;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          report.failedAssets.push(`${w.id} gallery (${galleryPath}): ${msg}`);
        }
      }

      const migratedWork: Work = {
        ...w,
        imageSrc: coverUrl,
        previewImages: migratedPreviews,
        gallery: migratedGallery,
      };

      if (existing) {
        // Existing project with local cover: upgrade cover URL without overwriting CMS edits, crops, or content_blocks
        if (coverUrl !== existing.coverUrl) {
          const { error: patchErr } = await sb
            .from("projects")
            .update({ cover_image_url: coverUrl, updated_at: new Date().toISOString() })
            .eq("id", existing.id);
          if (patchErr) {
            report.errors.push(
              `${w.id}: ${formatSupabaseProjectError(patchErr, "Update failed").message}`,
            );
            continue;
          }
        }
        report.projectsMigrated += 1;
        continue;
      }

      const payload = buildProjectPayload(
        migratedWork,
        typeof w.sortOrder === "number" ? w.sortOrder : i,
        catMap.get(w.category) ?? null,
      );

      const { data: savedRow, error: upErr } = await sb
        .from("projects")
        .upsert(payload, { onConflict: "slug" })
        .select("id")
        .single();

      if (upErr || !savedRow?.id) {
        report.errors.push(
          `${w.id}: ${formatSupabaseProjectError(upErr, "Upsert failed").message}`,
        );
        continue;
      }

      await syncProjectImages(String(savedRow.id), migratedWork);
      report.projectsMigrated += 1;
    } catch (err) {
      report.errors.push(`${w.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return report;
}

export async function fetchAllProjectsAdmin(): Promise<Work[]> {
  if (isFirebaseCmsAuthSelected()) {
    const fbCms = await loadFirebaseCmsModule();
    return fbCms.fetchFirebaseProjectsAdmin();
  }

  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (!sb) throw new Error("Supabase not configured");
    const { data, error } = await sb
      .from("projects")
      .select("*, categories(name), project_images(image_url, image_type, display_order)")
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) throw formatSupabaseProjectError(error, "Failed to load projects");

    if (data && data.length > 0) {
      return data.map((row, idx) => mapSupabaseRowToWork(row as never, idx));
    }

    // One-time automatic migration of existing 12 works.json projects & storage assets
    const report = await migrateSeedWorksToSupabase();
    if (report.errors.length > 0 && report.projectsMigrated === 0) {
      throw new Error(`Migration failed: ${report.errors[0]}`);
    }

    const { data: migratedData, error: reloadErr } = await sb
      .from("projects")
      .select("*, categories(name), project_images(image_url, image_type, display_order)")
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (reloadErr) throw new Error(reloadErr.message);
    return (migratedData ?? []).map((row, idx) => mapSupabaseRowToWork(row as never, idx));
  }

  const res = await fetch("/api/cms/projects", { cache: "no-store", credentials: "same-origin" });
  if (!res.ok) throw new Error("Failed to load projects");
  const data = (await res.json()) as Partial<Work>[];
  return data.map((w, i) => normalizeWork(w, i));
}

export async function saveAllProjectsAdmin(projects: Work[]): Promise<Work[]> {
  if (isFirebaseCmsAuthSelected()) {
    const fbCms = await loadFirebaseCmsModule();
    return fbCms.saveAllFirebaseProjectsAdmin(projects);
  }

  const normalized = projects.map((w, i) =>
    normalizeWork(
      {
        ...w,
        sortOrder: i,
        updatedAt: w.updatedAt || new Date().toISOString(),
      },
      i,
    ),
  );

  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (!sb) throw new Error("Supabase not configured");
    const catMap = await resolveCategoryIdMap(normalized.map((w) => w.category));

    for (let i = 0; i < normalized.length; i += 1) {
      const w = normalized[i];
      const payload = buildProjectPayload(w, i, catMap.get(w.category) ?? null);
      const { error } = await sb
        .from("projects")
        .upsert(payload, { onConflict: "slug" });
      if (error) throw formatSupabaseProjectError(error, "Failed to save projects");
    }
    return normalized;
  }

  const res = await fetch("/api/cms/projects", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(normalized),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || "Failed to save projects");
  }
  return normalized;
}

export async function upsertProjectAdmin(project: Work, currentList: Work[]): Promise<Work[]> {
  if (isFirebaseCmsAuthSelected()) {
    const fbCms = await loadFirebaseCmsModule();
    return fbCms.upsertFirebaseProjectAdmin(project, currentList);
  }

  const existingIdx = currentList.findIndex((p) => p.id === project.id);
  const now = new Date().toISOString();
  const updatedItem = normalizeWork(
    {
      ...project,
      createdAt: project.createdAt || now,
      updatedAt: now,
    },
    existingIdx >= 0 ? existingIdx : currentList.length,
  );

  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (!sb) throw new Error("Supabase not configured");
    const catMap = await resolveCategoryIdMap([updatedItem.category]);
    const orderIdx = existingIdx >= 0 ? existingIdx : currentList.length;
    const payload = buildProjectPayload(
      updatedItem,
      orderIdx,
      catMap.get(updatedItem.category) ?? null,
    );

    const { data: savedRow, error } = await sb
      .from("projects")
      .upsert(payload, { onConflict: "slug" })
      .select("id, slug, content_blocks, content_styles, status, updated_at")
      .single();
    if (error || !savedRow?.id) {
      throw formatSupabaseProjectError(error, "Failed to save project");
    }

    updatedItem.dbId = String(savedRow.id);
    if (typeof savedRow.updated_at === "string") {
      updatedItem.updatedAt = savedRow.updated_at;
    }
    await syncProjectImages(String(savedRow.id), updatedItem);
  }

  const nextList =
    existingIdx >= 0
      ? currentList.map((item, i) => (i === existingIdx ? updatedItem : item))
      : [...currentList, updatedItem];

  if (!isSupabaseConfigured) {
    return saveAllProjectsAdmin(nextList);
  }
  return nextList;
}

export async function deleteProjectAdmin(projectId: string, currentList: Work[]): Promise<Work[]> {
  if (isFirebaseCmsAuthSelected()) {
    const fbCms = await loadFirebaseCmsModule();
    return fbCms.deleteFirebaseProjectAdmin(projectId, currentList);
  }

  const target = currentList.find((p) => p.id === projectId);
  const nextList = currentList.filter((p) => p.id !== projectId);

  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (!sb) throw new Error("Supabase not configured");
    const { error } = await sb.from("projects").delete().eq("slug", projectId);
    if (error) throw new Error(error.message);

    // Clean up orphaned storage objects belonging to this deleted project
    if (target) {
      const urls = [
        target.imageSrc,
        ...(target.previewImages ?? []),
        ...(target.gallery ?? []),
      ].filter(Boolean);
      await Promise.all(urls.map((u) => deleteCmsStorageFile(u)));
    }
    return nextList;
  }

  return saveAllProjectsAdmin(nextList);
}

export async function fetchCmsMeta(): Promise<CmsMeta> {
  if (isFirebaseCmsAuthSelected()) {
    const fbCms = await loadFirebaseCmsModule();
    return fbCms.fetchFirebaseCmsMeta();
  }

  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (sb) {
      const [{ data: catRows, error: catErr }, { data: settingsRow, error: settingsErr }] =
        await Promise.all([
          sb.from("categories").select("name").order("display_order", { ascending: true }),
          sb.from("site_settings").select("*").eq("id", "default").maybeSingle(),
        ]);
      if (catErr) throw formatSiteSettingsError(catErr, "Failed to load categories");
      if (settingsErr) throw formatSiteSettingsError(settingsErr, "Failed to load site settings");
      const categories =
        catRows && catRows.length > 0
          ? catRows.map((c) => String(c.name))
          : [...DEFAULT_CATEGORIES];
      const settings = mapSupabaseSettingsRow(
        settingsRow as Record<string, unknown> | null | undefined,
      );
      return { categories, settings };
    }
  }

  const res = await fetch("/api/cms/meta", { cache: "no-store", credentials: "same-origin" });
  if (!res.ok) {
    return {
      categories: [...DEFAULT_CATEGORIES],
      settings: normalizeSiteSettings(undefined),
    };
  }
  const body = (await res.json()) as { categories?: string[]; settings?: Partial<SiteSettings> };
  return {
    categories: body.categories ?? [...DEFAULT_CATEGORIES],
    settings: normalizeSiteSettings(body.settings),
  };
}

function formatSiteSettingsError(
  error: { code?: string; message?: string } | null | undefined,
  fallback: string,
): Error {
  const code = error?.code ?? "";
  const message = error?.message?.trim() || fallback;
  const host = getSupabaseHost();

  if (
    code === "PGRST204" ||
    code === "42703" ||
    /schema cache/i.test(message) ||
    /column .* does not exist/i.test(message)
  ) {
    return new Error(
      `Schema cache mismatch on ${host}: ${message}. If the column already exists in public.site_settings, run "NOTIFY pgrst, 'reload schema';" in that project's SQL Editor.`,
    );
  }

  if (
    code === "42501" ||
    /row-level security|permission denied|not authorized|jwt/i.test(message)
  ) {
    return new Error(
      `Permissions error on ${host}: ${message}. Verify your admin email is listed in public.cms_admins.`,
    );
  }

  if (/failed to fetch|networkerror|fetch failed|load failed/i.test(message)) {
    return new Error(
      `Network error reaching Supabase (${host}): ${message}. Check your connection and try again.`,
    );
  }

  return new Error(message);
}

export async function saveCmsMeta(meta: CmsMeta): Promise<CmsMeta> {
  if (isFirebaseCmsAuthSelected()) {
    const fbCms = await loadFirebaseCmsModule();
    return fbCms.saveFirebaseCmsMeta(meta);
  }

  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (!sb) throw new Error("Supabase not configured");
    const catRows = meta.categories.map((name, i) => ({
      name,
      slug: toSlug(name) || `cat-${i}`,
      display_order: i + 1,
    }));

    const { data: existingCats } = await sb.from("categories").select("name");
    const nextSet = new Set(meta.categories);
    const removedNames = (existingCats ?? [])
      .map((c) => String(c.name))
      .filter((name) => !nextSet.has(name));
    if (removedNames.length > 0) {
      await sb.from("categories").delete().in("name", removedNames);
    }

    if (catRows.length > 0) {
      const { error: catErr } = await sb
        .from("categories")
        .upsert(catRows, { onConflict: "name" });
      if (catErr) throw new Error(catErr.message);
    }

    const normalizedSettings = normalizeSiteSettings(meta.settings);
    const settingsPayload: Record<string, unknown> = {
      id: "default",
      owner_name: normalizedSettings.ownerName,
      owner_role: normalizedSettings.ownerRole,
      location: normalizedSettings.location,
      availability: normalizedSettings.availability,
      default_category: normalizedSettings.defaultCategory,
      default_cover_position: normalizeCoverPosition(normalizedSettings.defaultCoverPosition),
      auto_numbering: normalizedSettings.autoNumbering,
      show_featured_only: normalizedSettings.showFeaturedOnly,
      email: normalizedSettings.links.email.trim(),
      behance_url: normalizedSettings.links.behance.trim(),
      instagram_url: normalizedSettings.links.instagram.trim(),
      linkedin_url: normalizedSettings.links.linkedin.trim(),
      x_url: normalizedSettings.links.x.trim(),
      contra_url: normalizedSettings.links.contra.trim(),
      resume_url: normalizedSettings.links.resumeUrl.trim(),
      resume_filename: normalizedSettings.links.resumeFilename.trim(),
      resume_updated_at: normalizedSettings.links.resumeUpdatedAt ?? null,
      about_gallery_images: normalizedSettings.aboutGalleryImages,
      about_bg_animation: normalizedSettings.aboutBackgroundAnimation,
      updated_at: new Date().toISOString(),
    };

    const optionalFallbackCols = new Set([
      "email",
      "behance_url",
      "instagram_url",
      "linkedin_url",
      "x_url",
      "contra_url",
      "resume_url",
      "resume_filename",
      "resume_updated_at",
    ]);

    let lastSetErr: { code?: string; message?: string } | null = null;
    let savedRow: Record<string, unknown> | null = null;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      try {
        const { data, error: setErr } = await sb
          .from("site_settings")
          .upsert(settingsPayload, { onConflict: "id" })
          .select("*")
          .single();
        if (!setErr) {
          lastSetErr = null;
          savedRow = (data as Record<string, unknown> | null) ?? null;
          break;
        }
        lastSetErr = setErr;
        const missingColMatch = setErr.message?.match(
          /Could not find the '([^']+)' column of 'site_settings'/i,
        );
        const missingCol = missingColMatch?.[1];
        if (missingCol && optionalFallbackCols.has(missingCol) && missingCol in settingsPayload) {
          delete settingsPayload[missingCol];
          continue;
        }
        break;
      } catch (networkErr) {
        throw formatSiteSettingsError(
          { message: networkErr instanceof Error ? networkErr.message : String(networkErr) },
          "Network error saving site settings",
        );
      }
    }

    if (lastSetErr) {
      throw formatSiteSettingsError(lastSetErr, "Failed to save site settings");
    }
    return {
      ...meta,
      settings: savedRow ? mapSupabaseSettingsRow(savedRow) : normalizedSettings,
    };
  }

  const res = await fetch("/api/cms/meta", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(meta),
  });
  if (!res.ok) throw new Error("Failed to save settings");
  return meta;
}

interface ImageKitAuthResponse {
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
  urlEndpoint: string;
}

function uploadFileToImageKit(
  file: File,
  fileName: string,
  folder: string,
  auth: ImageKitAuthResponse,
  onProgress?: (pct: number) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("file", file);
    form.append("fileName", fileName);
    form.append("folder", folder.startsWith("/") ? folder : `/${folder}`);
    form.append("useUniqueFileName", "true");
    form.append("publicKey", auth.publicKey);
    form.append("signature", auth.signature);
    form.append("expire", String(auth.expire));
    form.append("token", auth.token);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "https://upload.imagekit.io/api/v1/files/upload");

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || event.total <= 0) return;
      const pct = Math.min(95, 20 + Math.round((event.loaded / event.total) * 75));
      onProgress?.(pct);
    };

    xhr.onload = () => {
      let body: { url?: string; message?: string; width?: number; height?: number } = {};
      try {
        body = JSON.parse(xhr.responseText || "{}") as {
          url?: string;
          message?: string;
          width?: number;
          height?: number;
        };
      } catch {
        // Ignore invalid JSON
      }
      if (xhr.status >= 200 && xhr.status < 300 && body.url) {
        onProgress?.(100);
        const pixelCount = (body.width ?? 0) * (body.height ?? 0);
        const finalUrl =
          pixelCount > 25_000_000 && !body.url.includes("tr=orig-true")
            ? `${body.url}${body.url.includes("?") ? "&" : "?"}tr=orig-true`
            : body.url;
        resolve(finalUrl);
        return;
      }
      reject(
        new Error(
          body.message || `ImageKit upload failed with status ${xhr.status || "unknown"}.`,
        ),
      );
    };

    xhr.onerror = () => {
      reject(new Error("Network error while uploading image to ImageKit."));
    };

    xhr.ontimeout = () => {
      reject(new Error("ImageKit upload timed out. Please try again."));
    };

    xhr.send(form);
  });
}

export async function uploadCmsImage(
  file: File,
  onProgress?: (pct: number) => void,
  folder: StorageFolder = "projects/covers",
): Promise<string> {
  if (!ALLOWED_MIME.has(file.type.toLowerCase())) {
    throw new Error("Unsupported file type. Please upload JPG, JPEG, PNG, GIF, or WebP.");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error("File is too large. Maximum allowed image size is 50 MB.");
  }

  onProgress?.(10);

  if (isFirebaseCmsAuthSelected() || isSupabaseConfigured) {
    if (file.size > IMAGEKIT_PLAN_MAX_BYTES) {
      throw new Error(
        `File is ${(file.size / 1024 / 1024).toFixed(1)} MB, which exceeds ImageKit's 25 MB upload limit.`,
      );
    }

    let accessToken: string | null = null;
    if (isFirebaseCmsAuthSelected()) {
      const fbAuth = await loadFirebaseAuthModule();
      if (fbAuth.getCmsAuthProvider() === "firebase") {
        accessToken = await fbAuth.getFirebaseCmsBearerToken();
      }
    } else {
      const sb = getSupabaseClient();
      if (!sb) throw new Error("Supabase client unavailable");
      const { data: sessionData, error: sessionErr } = await sb.auth.getSession();
      if (!sessionErr) {
        accessToken = sessionData.session?.access_token ?? null;
      }
    }

    if (!accessToken) {
      throw new Error("CMS admin session expired. Please sign in again to upload images.");
    }

    const authRes = await fetch("/api/imagekit-auth", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    });

    const authBody = (await authRes.json().catch(() => ({}))) as Partial<ImageKitAuthResponse> & {
      error?: string;
    };
    if (
      !authRes.ok ||
      !authBody.token ||
      !authBody.signature ||
      !authBody.expire ||
      !authBody.publicKey
    ) {
      throw new Error(
        authBody.error || `ImageKit upload authentication failed (${authRes.status}).`,
      );
    }

    onProgress?.(20);
    const ext = file.name.split(".").pop()?.toLowerCase() || "png";
    const safeName = toSlug(file.name.replace(/\.[^/.]+$/, "")).slice(0, 48) || "artwork";
    const fileName = `${Date.now()}-${safeName}.${ext}`;

    return uploadFileToImageKit(
      file,
      fileName,
      folder,
      authBody as ImageKitAuthResponse,
      onProgress,
    );
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read image file"));
    reader.readAsDataURL(file);
  });
  onProgress?.(55);

  const res = await fetch("/api/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ filename: file.name, dataUrl }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || "Image upload failed");
  }
  const body = (await res.json()) as { url: string };
  onProgress?.(100);
  return body.url;
}

export async function uploadCmsVideo(
  file: File,
  onProgress?: (pct: number) => void,
): Promise<string> {
  if (!ALLOWED_VIDEO_MIME.has(file.type.toLowerCase())) {
    throw new Error("Unsupported video format. Please upload MP4, WebM, or MOV.");
  }
  if (file.size > IMAGEKIT_PLAN_MAX_BYTES) {
    throw new Error(
      `Video is ${(file.size / 1024 / 1024).toFixed(1)} MB, which exceeds ImageKit's 25 MB upload limit.`,
    );
  }
  if (!isFirebaseCmsAuthSelected() && !isSupabaseConfigured) {
    throw new Error("Video upload to ImageKit requires CMS admin authentication.");
  }

  onProgress?.(10);
  let accessToken: string | null = null;
  if (isFirebaseCmsAuthSelected()) {
    const fbAuth = await loadFirebaseAuthModule();
    if (fbAuth.getCmsAuthProvider() === "firebase") {
      accessToken = await fbAuth.getFirebaseCmsBearerToken();
    }
  } else {
    const sb = getSupabaseClient();
    if (!sb) throw new Error("Supabase client unavailable");
    const { data: sessionData, error: sessionErr } = await sb.auth.getSession();
    if (!sessionErr) {
      accessToken = sessionData.session?.access_token ?? null;
    }
  }

  if (!accessToken) {
    throw new Error("CMS admin session expired. Please sign in again to upload videos.");
  }

  const authRes = await fetch("/api/imagekit-auth", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const authBody = (await authRes.json().catch(() => ({}))) as Partial<ImageKitAuthResponse> & {
    error?: string;
  };
  if (
    !authRes.ok ||
    !authBody.token ||
    !authBody.signature ||
    !authBody.expire ||
    !authBody.publicKey
  ) {
    throw new Error(
      authBody.error || `ImageKit upload authentication failed (${authRes.status}).`,
    );
  }

  onProgress?.(20);
  const ext = file.name.split(".").pop()?.toLowerCase() || "mp4";
  const safeName = toSlug(file.name.replace(/\.[^/.]+$/, "")).slice(0, 48) || "video";
  const fileName = `${Date.now()}-${safeName}.${ext}`;

  return uploadFileToImageKit(
    file,
    fileName,
    "projects/videos",
    authBody as ImageKitAuthResponse,
    onProgress,
  );
}

export async function uploadResumePdf(
  file: File,
  onProgress?: (pct: number) => void,
): Promise<{ url: string; filename: string; updatedAt: string }> {
  const isPdfType =
    file.type.toLowerCase() === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf");
  if (!isPdfType) {
    throw new Error("Invalid file type. Please upload a PDF (.pdf) file.");
  }
  if (file.size > MAX_RESUME_BYTES) {
    throw new Error("Resume file is too large. Maximum allowed size is 10 MB.");
  }

  onProgress?.(15);
  const updatedAt = new Date().toISOString();

  if (isFirebaseCmsAuthSelected()) {
    const fbCms = await loadFirebaseCmsModule();
    return fbCms.uploadFirebaseResumePdf(file, onProgress);
  }

  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (!sb) throw new Error("Supabase client unavailable");
    const filePath = `documents/resume/${Date.now()}-Shan-Mohammed-PC-Resume.pdf`;
    onProgress?.(45);
    const { error } = await sb.storage
      .from(STORAGE_BUCKET)
      .upload(filePath, file, {
        contentType: "application/pdf",
        cacheControl: "3600",
        upsert: false,
      });
    if (error) {
      throw new Error(error.message);
    }
    onProgress?.(90);
    const { data } = sb.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
    onProgress?.(100);
    return {
      url: data.publicUrl,
      filename: file.name,
      updatedAt,
    };
  }

  onProgress?.(55);
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read PDF file"));
    reader.readAsDataURL(file);
  });
  onProgress?.(100);

  return { url: dataUrl, filename: file.name, updatedAt };
}

export async function deleteResumePdf(url: string): Promise<void> {
  if (isFirebaseCmsAuthSelected()) {
    const fbCms = await loadFirebaseCmsModule();
    await fbCms.deleteFirebaseImageKitFile(url);
    return;
  }

  if (!isSupabaseConfigured || !url) return;
  const sb = getSupabaseClient();
  if (!sb) return;
  for (const bucket of [STORAGE_BUCKET, ASSETS_BUCKET]) {
    const marker = `/storage/v1/object/public/${bucket}/`;
    const idx = url.indexOf(marker);
    if (idx !== -1) {
      const storagePath = decodeURIComponent(url.slice(idx + marker.length).split("?")[0]);
      await sb.storage.from(bucket).remove([storagePath]);
      return;
    }
  }
}
