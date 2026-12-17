import { getCmsAuthProvider, getFirebaseCmsBearerToken } from "./firebase-auth";
import {
  DEFAULT_CATEGORIES,
  getValidBehanceProjectUrl,
  mapSupabaseRowToWork,
  mapSupabaseSettingsRow,
  normalizeCoverPosition,
  normalizeSiteSettings,
  normalizeWork,
  type SiteSettings,
  type SupabaseProjectRow,
  type Work,
} from "./works";

async function authedJsonFetch<T>(
  url: string,
  init: RequestInit = {},
): Promise<T> {
  getCmsAuthProvider();
  const token = await getFirebaseCmsBearerToken();
  if (!token) {
    throw new Error("CMS admin session expired. Please sign in again.");
  }

  const res = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: {
      ...(init.headers ?? {}),
      Authorization: `Bearer ${token}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
  });

  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(body.error || `Request to ${url} failed (${res.status}).`);
  }
  return body;
}

function mapFirestoreDocToWork(docData: Record<string, unknown>, idx: number): Work {
  const row: SupabaseProjectRow = {
    id: String(docData.id ?? ""),
    title: String(docData.title ?? "Untitled Project"),
    subtitle: (docData.subtitle as string | null | undefined) ?? null,
    slug: String(docData.slug ?? docData.id ?? ""),
    project_number: (docData.project_number as string | null | undefined) ?? null,
    year: (docData.year as string | null | undefined) ?? null,
    tools: (docData.tools as string | null | undefined) ?? null,
    client: (docData.client as string | null | undefined) ?? null,
    short_description: (docData.short_description as string | null | undefined) ?? null,
    detailed_description: null,
    cover_image_url: String(docData.cover_image_url ?? ""),
    cover_position_x:
      typeof docData.cover_position_x === "number" ? docData.cover_position_x : null,
    cover_position_y:
      typeof docData.cover_position_y === "number" ? docData.cover_position_y : null,
    cover_zoom: typeof docData.cover_zoom === "number" ? docData.cover_zoom : null,
    cover_crop_metadata:
      (docData.cover_crop_metadata as SupabaseProjectRow["cover_crop_metadata"]) ?? null,
    behance_url: (docData.behance_url as string | null | undefined) ?? null,
    contra_url: (docData.contra_url as string | null | undefined) ?? null,
    content_blocks: [],
    content_styles: docData.content_styles ?? null,
    status: docData.status === "draft" ? "draft" : "published",
    is_featured: Boolean(docData.is_featured),
    display_order: typeof docData.display_order === "number" ? docData.display_order : idx,
    likes_count: typeof docData.likes_count === "number" ? docData.likes_count : 0,
    created_at: (docData.created_at as string | null | undefined) ?? null,
    updated_at: (docData.updated_at as string | null | undefined) ?? null,
    categories: {
      name:
        typeof docData.category_name === "string" && docData.category_name
          ? docData.category_name
          : "Branding & Identity",
    },
    project_images: [],
  };
  return mapSupabaseRowToWork(row, idx);
}

function buildSimplifiedProjectInput(work: Work, displayOrder: number): Record<string, unknown> {
  const pos = normalizeCoverPosition(work.coverPosition);
  const rawBehance = (work.behanceUrl ?? "").trim();
  if (rawBehance && !getValidBehanceProjectUrl(rawBehance)) {
    throw new Error(
      "Behance URL must be a valid https://behance.net/... project link (or left empty).",
    );
  }

  return {
    ...(work.dbId ? { id: work.dbId } : {}),
    title: work.title.trim(),
    slug: work.id,
    category_name: work.category || "Branding & Identity",
    cover_image_url: work.imageSrc,
    cover_position_x: Math.round(pos.x),
    cover_position_y: Math.round(pos.y),
    cover_zoom: pos.zoom,
    cover_crop_metadata: pos,
    behance_url: rawBehance || null,
    display_order: displayOrder,
    is_featured: Boolean(work.featured),
    status: work.status === "draft" ? "draft" : "published",
    created_at: work.createdAt,
  };
}

export async function deleteFirebaseImageKitFile(url: string): Promise<void> {
  if (!url || !url.includes("ik.imagekit.io")) return;
  try {
    await authedJsonFetch("/api/imagekit-delete", {
      method: "POST",
      body: JSON.stringify({ url }),
    });
  } catch {
    // Non-fatal cleanup error; never fail database save because old file cleanup failed
  }
}

export async function fetchFirebaseProjectsAdmin(): Promise<Work[]> {
  const data = await authedJsonFetch<{ projects: Record<string, unknown>[] }>(
    "/api/cms-projects",
  );
  return (data.projects ?? []).map((docData, idx) => mapFirestoreDocToWork(docData, idx));
}

export async function saveAllFirebaseProjectsAdmin(projects: Work[]): Promise<Work[]> {
  const normalized = projects.map((w, i) =>
    normalizeWork({ ...w, sortOrder: i, updatedAt: new Date().toISOString() }, i),
  );
  const payload = normalized.map((w, i) => buildSimplifiedProjectInput(w, i));
  const data = await authedJsonFetch<{ projects: Record<string, unknown>[] }>(
    "/api/cms-projects",
    {
      method: "PUT",
      body: JSON.stringify({ projects: payload }),
    },
  );
  return (data.projects ?? []).map((docData, idx) => mapFirestoreDocToWork(docData, idx));
}

export async function upsertFirebaseProjectAdmin(
  project: Work,
  currentList: Work[],
): Promise<Work[]> {
  const existingIdx = currentList.findIndex((p) => p.id === project.id);
  const existing = existingIdx >= 0 ? currentList[existingIdx] : undefined;
  const orderIdx = existingIdx >= 0 ? existingIdx : currentList.length;

  const candidate = normalizeWork(
    {
      ...project,
      dbId: project.dbId ?? existing?.dbId,
      createdAt: project.createdAt || existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    orderIdx,
  );

  const payload = buildSimplifiedProjectInput(candidate, orderIdx);
  const data = await authedJsonFetch<{ project: Record<string, unknown> }>(
    "/api/cms-projects",
    {
      method: "POST",
      body: JSON.stringify({ project: payload }),
    },
  );

  const saved = mapFirestoreDocToWork(data.project, orderIdx);

  // Only remove old ImageKit cover AFTER the database write succeeded
  if (
    existing?.imageSrc &&
    saved.imageSrc &&
    existing.imageSrc !== saved.imageSrc &&
    existing.imageSrc.includes("ik.imagekit.io")
  ) {
    void deleteFirebaseImageKitFile(existing.imageSrc);
  }

  return existingIdx >= 0
    ? currentList.map((item, i) => (i === existingIdx ? saved : item))
    : [...currentList, saved];
}

export async function deleteFirebaseProjectAdmin(
  projectId: string,
  currentList: Work[],
): Promise<Work[]> {
  const target = currentList.find((p) => p.id === projectId);
  const idParam = target?.dbId || projectId;
  await authedJsonFetch(`/api/cms-projects?id=${encodeURIComponent(idParam)}`, {
    method: "DELETE",
  });

  if (target?.imageSrc && target.imageSrc.includes("ik.imagekit.io")) {
    void deleteFirebaseImageKitFile(target.imageSrc);
  }

  return currentList.filter((p) => p.id !== projectId);
}

export async function fetchFirebaseCmsMeta(): Promise<{
  categories: string[];
  settings: SiteSettings;
}> {
  const data = await authedJsonFetch<{
    categories?: string[];
    settings?: Record<string, unknown> | null;
  }>("/api/cms-settings");

  return {
    categories:
      Array.isArray(data.categories) && data.categories.length > 0
        ? data.categories
        : [...DEFAULT_CATEGORIES],
    settings: mapSupabaseSettingsRow(data.settings),
  };
}

export async function saveFirebaseCmsMeta(meta: {
  categories: string[];
  settings: SiteSettings;
}): Promise<{ categories: string[]; settings: SiteSettings }> {
  const normalized = normalizeSiteSettings(meta.settings);
  const settingsPayload: Record<string, unknown> = {
    id: "default",
    owner_name: normalized.ownerName,
    owner_role: normalized.ownerRole,
    location: normalized.location,
    availability: normalized.availability,
    default_category: normalized.defaultCategory,
    default_cover_position: normalizeCoverPosition(normalized.defaultCoverPosition),
    auto_numbering: normalized.autoNumbering,
    show_featured_only: normalized.showFeaturedOnly,
    about_gallery_images: normalized.aboutGalleryImages,
    about_bg_animation: normalized.aboutBackgroundAnimation,
    email: normalized.links.email.trim(),
    behance_url: normalized.links.behance.trim(),
    instagram_url: normalized.links.instagram.trim(),
    linkedin_url: normalized.links.linkedin.trim(),
    x_url: normalized.links.x.trim(),
    contra_url: normalized.links.contra.trim(),
    resume_url: normalized.links.resumeUrl.trim(),
    resume_filename: normalized.links.resumeFilename.trim() || "Shan-Mohammed-PC-Resume.pdf",
    resume_updated_at: normalized.links.resumeUpdatedAt ?? null,
  };

  await authedJsonFetch("/api/cms-settings", {
    method: "PUT",
    body: JSON.stringify({
      categories: meta.categories,
      settings: settingsPayload,
    }),
  });

  return { categories: meta.categories, settings: normalized };
}

export async function uploadFirebaseResumePdf(
  file: File,
  onProgress?: (pct: number) => void,
): Promise<{ url: string; filename: string; updatedAt: string }> {
  getCmsAuthProvider();
  const token = await getFirebaseCmsBearerToken();
  if (!token) {
    throw new Error("CMS admin session expired. Please sign in again to upload your resume.");
  }

  onProgress?.(15);
  const authRes = await fetch("/api/imagekit-auth", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  const authBody = (await authRes.json().catch(() => ({}))) as {
    token?: string;
    signature?: string;
    expire?: number;
    publicKey?: string;
    error?: string;
  };
  if (
    !authRes.ok ||
    !authBody.token ||
    !authBody.signature ||
    !authBody.expire ||
    !authBody.publicKey
  ) {
    throw new Error(authBody.error || "ImageKit resume upload authentication failed.");
  }

  onProgress?.(35);
  const form = new FormData();
  form.append("file", file);
  form.append("fileName", `${Date.now()}-Shan-Mohammed-PC-Resume.pdf`);
  form.append("folder", "/portfolio-assets/resume");
  form.append("useUniqueFileName", "false");
  form.append("publicKey", authBody.publicKey);
  form.append("signature", authBody.signature);
  form.append("expire", String(authBody.expire));
  form.append("token", authBody.token);

  const url = await new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "https://upload.imagekit.io/api/v1/files/upload");
    xhr.timeout = 120_000;
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.min(95, Math.round(35 + (ev.loaded / ev.total) * 60)));
      }
    };
    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || "{}") as { url?: string; message?: string };
        if (xhr.status >= 200 && xhr.status < 300 && parsed.url) {
          onProgress?.(100);
          resolve(parsed.url);
        } else {
          reject(new Error(parsed.message || `ImageKit upload failed (${xhr.status}).`));
        }
      } catch {
        reject(new Error(`ImageKit upload failed (${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error("Network error uploading resume to ImageKit."));
    xhr.ontimeout = () => reject(new Error("Resume upload timed out."));
    xhr.send(form);
  });

  return {
    url,
    filename: file.name,
    updatedAt: new Date().toISOString(),
  };
}
