import seedWorks from "@/data/works.json";
import { getSupabaseClient, isSupabaseConfigured } from "./supabase";
import {
  DEFAULT_CATEGORIES,
  DEFAULT_SITE_SETTINGS,
  mapSupabaseRowToWork,
  normalizeCoverPosition,
  normalizeWork,
  type SiteSettings,
  type Work,
} from "./works";

export interface CmsSession {
  authenticated: boolean;
  mode: "supabase" | "local";
  email?: string;
}

export interface CmsMeta {
  categories: string[];
  settings: SiteSettings;
}

function workToSupabaseRow(w: Work, idx: number) {
  return {
    id: w.id,
    title: w.title,
    subtitle: w.subtitle ?? null,
    category: w.category,
    year: w.year ?? null,
    medium: w.medium ?? null,
    client: w.client ?? null,
    description: w.description ?? null,
    story: w.story ?? null,
    image_src: w.imageSrc,
    cover_position: normalizeCoverPosition(w.coverPosition),
    preview_images: w.previewImages ?? [],
    gallery: w.gallery ?? [],
    behance_url: w.behanceUrl ?? null,
    contra_url: w.contraUrl ?? null,
    featured: Boolean(w.featured),
    status: w.status === "draft" ? "draft" : "published",
    sort_order: typeof w.sortOrder === "number" ? w.sortOrder : idx,
    project_number: w.projectNumber ?? String(idx + 1).padStart(2, "0"),
    updated_at: new Date().toISOString(),
  };
}

export async function getCmsSession(): Promise<CmsSession> {
  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (sb) {
      const { data } = await sb.auth.getSession();
      return {
        authenticated: Boolean(data.session),
        mode: "supabase",
        email: data.session?.user?.email,
      };
    }
  }

  const res = await fetch("/api/cms/session", { cache: "no-store", credentials: "same-origin" });
  if (!res.ok) return { authenticated: false, mode: "local" };
  return (await res.json()) as CmsSession;
}

export async function loginCms(params: { email?: string; password: string }): Promise<CmsSession> {
  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (!sb) throw new Error("Supabase client unavailable");
    if (!params.email?.trim()) throw new Error("Email is required");
    const { data, error } = await sb.auth.signInWithPassword({
      email: params.email.trim(),
      password: params.password,
    });
    if (error) throw new Error(error.message);
    return {
      authenticated: Boolean(data.session),
      mode: "supabase",
      email: data.user?.email,
    };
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
  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (sb) await sb.auth.signOut();
    return;
  }
  await fetch("/api/cms/logout", { method: "POST", credentials: "same-origin" });
}

export async function fetchAllProjectsAdmin(): Promise<Work[]> {
  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (!sb) throw new Error("Supabase not configured");
    const { data, error } = await sb
      .from("projects")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    if (data && data.length > 0) {
      return data.map((row, idx) => mapSupabaseRowToWork(row as Record<string, unknown>, idx));
    }
    // Seed initial projects into Supabase on first admin login
    const initial = (seedWorks as Partial<Work>[]).map((w, i) =>
      normalizeWork({ ...w, status: "published", sortOrder: i }, i),
    );
    const { error: seedErr } = await sb
      .from("projects")
      .upsert(initial.map((w, i) => workToSupabaseRow(w, i)));
    if (!seedErr) return initial;
    return initial;
  }

  const res = await fetch("/api/cms/projects", { cache: "no-store", credentials: "same-origin" });
  if (!res.ok) throw new Error("Failed to load projects");
  const data = (await res.json()) as Partial<Work>[];
  return data.map((w, i) => normalizeWork(w, i));
}

export async function saveAllProjectsAdmin(projects: Work[]): Promise<Work[]> {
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
    const rows = normalized.map((w, i) => workToSupabaseRow(w, i));
    const { error } = await sb.from("projects").upsert(rows, { onConflict: "id" });
    if (error) throw new Error(error.message);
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

  const nextList =
    existingIdx >= 0
      ? currentList.map((item, i) => (i === existingIdx ? updatedItem : item))
      : [...currentList, updatedItem];

  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (!sb) throw new Error("Supabase not configured");
    const row = workToSupabaseRow(
      updatedItem,
      existingIdx >= 0 ? existingIdx : nextList.length - 1,
    );
    const { error } = await sb.from("projects").upsert(row, { onConflict: "id" });
    if (error) throw new Error(error.message);
    return nextList;
  }

  return saveAllProjectsAdmin(nextList);
}

export async function deleteProjectAdmin(projectId: string, currentList: Work[]): Promise<Work[]> {
  const nextList = currentList.filter((p) => p.id !== projectId);
  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (!sb) throw new Error("Supabase not configured");
    const { error } = await sb.from("projects").delete().eq("id", projectId);
    if (error) throw new Error(error.message);
    return nextList;
  }
  return saveAllProjectsAdmin(nextList);
}

export async function fetchCmsMeta(): Promise<CmsMeta> {
  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (sb) {
      const [{ data: catRows }, { data: settingsRow }] = await Promise.all([
        sb.from("categories").select("name").order("sort_order", { ascending: true }),
        sb.from("site_settings").select("*").eq("id", "default").maybeSingle(),
      ]);
      const categories =
        catRows && catRows.length > 0
          ? catRows.map((c) => String(c.name))
          : [...DEFAULT_CATEGORIES];
      const settings: SiteSettings = settingsRow
        ? {
            ownerName: String(settingsRow.owner_name ?? DEFAULT_SITE_SETTINGS.ownerName),
            ownerRole: String(settingsRow.owner_role ?? DEFAULT_SITE_SETTINGS.ownerRole),
            location: String(settingsRow.location ?? DEFAULT_SITE_SETTINGS.location),
            availability: String(settingsRow.availability ?? DEFAULT_SITE_SETTINGS.availability),
            defaultCategory: String(
              settingsRow.default_category ?? DEFAULT_SITE_SETTINGS.defaultCategory,
            ),
            defaultCoverPosition: normalizeCoverPosition(
              settingsRow.default_cover_position as SiteSettings["defaultCoverPosition"],
            ),
            autoNumbering: Boolean(settingsRow.auto_numbering ?? true),
            showFeaturedOnly: Boolean(settingsRow.show_featured_only ?? false),
          }
        : { ...DEFAULT_SITE_SETTINGS };
      return { categories, settings };
    }
  }

  const res = await fetch("/api/cms/meta", { cache: "no-store", credentials: "same-origin" });
  if (!res.ok) {
    return { categories: [...DEFAULT_CATEGORIES], settings: { ...DEFAULT_SITE_SETTINGS } };
  }
  return (await res.json()) as CmsMeta;
}

export async function saveCmsMeta(meta: CmsMeta): Promise<CmsMeta> {
  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (!sb) throw new Error("Supabase not configured");
    const catRows = meta.categories.map((name, i) => ({
      name,
      slug:
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || `cat-${i}`,
      sort_order: i + 1,
    }));
    await sb.from("categories").delete().neq("name", "__never__");
    if (catRows.length > 0) {
      const { error: catErr } = await sb.from("categories").insert(catRows);
      if (catErr) throw new Error(catErr.message);
    }
    const { error: setErr } = await sb.from("site_settings").upsert({
      id: "default",
      owner_name: meta.settings.ownerName,
      owner_role: meta.settings.ownerRole,
      location: meta.settings.location,
      availability: meta.settings.availability,
      default_category: meta.settings.defaultCategory,
      default_cover_position: normalizeCoverPosition(meta.settings.defaultCoverPosition),
      auto_numbering: meta.settings.autoNumbering,
      show_featured_only: meta.settings.showFeaturedOnly,
      updated_at: new Date().toISOString(),
    });
    if (setErr) throw new Error(setErr.message);
    return meta;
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

export async function uploadCmsImage(
  file: File,
  onProgress?: (pct: number) => void,
): Promise<string> {
  onProgress?.(15);

  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (!sb) throw new Error("Supabase client unavailable");
    const ext = file.name.split(".").pop()?.toLowerCase() || "png";
    const safeName =
      file.name
        .replace(/\.[^/.]+$/, "")
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48) || "artwork";
    const filePath = `uploads/${Date.now()}-${safeName}.${ext}`;
    onProgress?.(45);
    const { error } = await sb.storage.from("portfolio-media").upload(filePath, file, {
      cacheControl: "3600",
      upsert: false,
    });
    if (error) throw new Error(error.message);
    onProgress?.(90);
    const { data } = sb.storage.from("portfolio-media").getPublicUrl(filePath);
    onProgress?.(100);
    return data.publicUrl;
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
