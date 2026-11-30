import type { CSSProperties } from "react";
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import seedWorks from "@/data/works.json";
import { getSupabaseClient, isSupabaseConfigured } from "./supabase";

export interface CoverPosition {
  x: number;
  y: number;
  zoom: number;
  fit: "cover" | "contain";
}

export const DEFAULT_COVER_POSITION: CoverPosition = {
  x: 50,
  y: 50,
  zoom: 1,
  fit: "cover",
};

export interface Work {
  /** Public URL slug used by /work/$projectSlug */
  id: string;
  /** Optional Supabase UUID primary key */
  dbId?: string;
  title: string;
  subtitle?: string;
  category: string;
  year?: string;
  medium?: string;
  client?: string;
  description?: string;
  story?: string;
  imageSrc: string;
  coverPosition?: CoverPosition;
  previewImages?: string[];
  gallery?: string[];
  behanceUrl?: string;
  contraUrl?: string;
  featured?: boolean;
  status?: "published" | "draft";
  sortOrder?: number;
  projectNumber?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type WorkInput = Omit<Work, "id"> & { id?: string };

export interface SiteSettings {
  ownerName: string;
  ownerRole: string;
  location: string;
  availability: string;
  defaultCategory: string;
  defaultCoverPosition: CoverPosition;
  autoNumbering: boolean;
  showFeaturedOnly: boolean;
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  ownerName: "Shan pc",
  ownerRole: "Graphic Designer & Visual Storyteller",
  location: "Kozhikode, India",
  availability: "Available for select commissions",
  defaultCategory: "Branding & Identity",
  defaultCoverPosition: { ...DEFAULT_COVER_POSITION },
  autoNumbering: true,
  showFeaturedOnly: false,
};

export const DEFAULT_CATEGORIES = [
  "Illustration",
  "Branding & Identity",
  "Packaging Design",
  "Social Media Design",
  "Ad Campaigns",
  "Photo Manipulation",
  "Visual Storytelling",
] as const;

export const ARCHIVE_CATEGORIES = ["All", ...DEFAULT_CATEGORIES] as const;

export function normalizeCoverPosition(pos?: Partial<CoverPosition> | null): CoverPosition {
  const x =
    typeof pos?.x === "number" && Number.isFinite(pos.x) ? Math.min(100, Math.max(0, pos.x)) : 50;
  const y =
    typeof pos?.y === "number" && Number.isFinite(pos.y) ? Math.min(100, Math.max(0, pos.y)) : 50;
  const zoom =
    typeof pos?.zoom === "number" && Number.isFinite(pos.zoom)
      ? Math.min(3, Math.max(0.25, pos.zoom))
      : 1;
  const fit = pos?.fit === "contain" ? "contain" : "cover";
  return { x, y, zoom, fit };
}

export function getCoverImageStyle(pos?: Partial<CoverPosition> | null): CSSProperties {
  const p = normalizeCoverPosition(pos);
  const effectiveScale = p.fit === "cover" ? Math.max(1, p.zoom) : p.zoom;
  return {
    objectFit: p.fit,
    objectPosition: `${p.x}% ${p.y}%`,
    transform: effectiveScale !== 1 ? `scale(${effectiveScale})` : undefined,
    transformOrigin: `${p.x}% ${p.y}%`,
  };
}

export function normalizeWork(raw: Partial<Work>, fallbackIndex = 0): Work {
  const title = (raw.title ?? "Untitled Work").trim() || "Untitled Work";
  const gallery = Array.isArray(raw.gallery)
    ? raw.gallery.map((item) => String(item).trim()).filter(Boolean)
    : undefined;
  const previewImages = Array.isArray(raw.previewImages)
    ? raw.previewImages.map((item) => String(item).trim()).filter(Boolean)
    : undefined;

  return {
    id:
      raw.id?.trim() ||
      `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "work"}-${fallbackIndex}`,
    dbId: raw.dbId,
    title,
    subtitle: raw.subtitle?.trim() || undefined,
    category: (raw.category ?? "Branding & Identity").trim() || "Branding & Identity",
    year: raw.year?.trim() || undefined,
    medium: raw.medium?.trim() || undefined,
    client: raw.client?.trim() || undefined,
    description: raw.description?.trim() || undefined,
    story: raw.story?.trim() || undefined,
    imageSrc: raw.imageSrc?.trim() || "/projects/covers/traces-illustration-story.jpg",
    coverPosition: raw.coverPosition ? normalizeCoverPosition(raw.coverPosition) : undefined,
    previewImages: previewImages && previewImages.length > 0 ? previewImages : undefined,
    gallery: gallery && gallery.length > 0 ? gallery : undefined,
    behanceUrl: raw.behanceUrl?.trim() || undefined,
    contraUrl: raw.contraUrl?.trim() || undefined,
    featured: Boolean(raw.featured),
    status: raw.status === "draft" ? "draft" : "published",
    sortOrder: typeof raw.sortOrder === "number" ? raw.sortOrder : fallbackIndex,
    projectNumber: raw.projectNumber?.trim() || undefined,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

interface SupabaseProjectRow {
  id: string;
  slug: string;
  title: string;
  subtitle?: string | null;
  project_number?: string | null;
  year?: string | null;
  client?: string | null;
  tools?: string | null;
  short_description?: string | null;
  detailed_description?: string | null;
  cover_image_url: string;
  cover_position_x?: number | null;
  cover_position_y?: number | null;
  cover_zoom?: number | null;
  cover_crop_metadata?: Partial<CoverPosition> | null;
  behance_url?: string | null;
  contra_url?: string | null;
  status?: string | null;
  is_featured?: boolean | null;
  display_order?: number | null;
  created_at?: string | null;
  updated_at?: string | null;
  categories?: { name?: string | null } | null;
  project_images?: { image_url: string; image_type: string; display_order: number }[] | null;
}

export function mapSupabaseRowToWork(row: SupabaseProjectRow, idx = 0): Work {
  const images = [...(row.project_images ?? [])].sort(
    (a, b) => (a.display_order ?? 0) - (b.display_order ?? 0),
  );
  const previewImages = images
    .filter((img) => img.image_type === "preview")
    .map((img) => img.image_url);
  const gallery = images
    .filter((img) => img.image_type === "gallery")
    .map((img) => img.image_url);

  const metaPos = row.cover_crop_metadata ?? {};
  const coverPos = normalizeCoverPosition({
    x: typeof row.cover_position_x === "number" ? row.cover_position_x : metaPos.x,
    y: typeof row.cover_position_y === "number" ? row.cover_position_y : metaPos.y,
    zoom: typeof row.cover_zoom === "number" ? row.cover_zoom : metaPos.zoom,
    fit: metaPos.fit ?? "cover",
  });

  return normalizeWork(
    {
      id: row.slug,
      dbId: row.id,
      title: row.title,
      subtitle: row.subtitle ?? undefined,
      category: row.categories?.name ?? "Branding & Identity",
      year: row.year ?? undefined,
      medium: row.tools ?? undefined,
      client: row.client ?? undefined,
      description: row.short_description ?? undefined,
      story: row.detailed_description ?? undefined,
      imageSrc: row.cover_image_url,
      coverPosition: coverPos,
      previewImages: previewImages.length > 0 ? previewImages : undefined,
      gallery: gallery.length > 0 ? gallery : undefined,
      behanceUrl: row.behance_url ?? undefined,
      contraUrl: row.contra_url ?? undefined,
      featured: Boolean(row.is_featured),
      status: row.status === "draft" ? "draft" : "published",
      sortOrder: typeof row.display_order === "number" ? row.display_order : idx,
      projectNumber: row.project_number ?? undefined,
      createdAt: row.created_at ?? undefined,
      updatedAt: row.updated_at ?? undefined,
    },
    idx,
  );
}

export async function fetchWorks(): Promise<Work[]> {
  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (sb) {
      try {
        const { data, error } = await sb
          .from("projects")
          .select("*, categories(name), project_images(image_url, image_type, display_order)")
          .eq("status", "published")
          .order("display_order", { ascending: true })
          .order("created_at", { ascending: true });

        if (!error && Array.isArray(data) && data.length > 0) {
          return data.map((row, idx) => mapSupabaseRowToWork(row as SupabaseProjectRow, idx));
        }
      } catch {
        // Fallback to seed JSON if Supabase is unreachable
      }
    }
  }

  try {
    const res = await fetch("/api/works", { cache: "no-store" });
    const contentType = res.headers.get("content-type") ?? "";
    if (res.ok && contentType.includes("application/json")) {
      const data = (await res.json()) as Partial<Work>[];
      if (Array.isArray(data)) {
        return data
          .map((item, idx) => normalizeWork(item, idx))
          .filter((w) => w.status !== "draft");
      }
    }
  } catch {
    // Fallback to bundled JSON on static build without backend
  }

  return (seedWorks as Partial<Work>[])
    .map((item, idx) => normalizeWork(item, idx))
    .filter((w) => w.status !== "draft");
}

export async function fetchHomepageWorks(): Promise<Work[]> {
  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (sb) {
      try {
        const { data, error } = await sb
          .from("projects")
          .select("*, categories(name), project_images(image_url, image_type, display_order)")
          .eq("status", "published")
          .eq("is_featured", true)
          .order("display_order", { ascending: true })
          .order("created_at", { ascending: true });

        if (!error && Array.isArray(data)) {
          return data.map((row, idx) => mapSupabaseRowToWork(row as SupabaseProjectRow, idx));
        }
      } catch {
        // Fallback to local/seed if Supabase is unreachable
      }
    }
  }

  try {
    const res = await fetch("/api/works", { cache: "no-store" });
    const contentType = res.headers.get("content-type") ?? "";
    if (res.ok && contentType.includes("application/json")) {
      const data = (await res.json()) as Partial<Work>[];
      if (Array.isArray(data)) {
        return data
          .map((item, idx) => normalizeWork(item, idx))
          .filter((w) => w.status !== "draft" && Boolean(w.featured));
      }
    }
  } catch {
    // Fallback to bundled JSON on static build without backend
  }

  return (seedWorks as Partial<Work>[])
    .map((item, idx) => normalizeWork(item, idx))
    .filter((w) => w.status !== "draft" && Boolean(w.featured));
}

export function createWorkSlug(title: string, existingIds: Set<string>): string {
  const base =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "work";
  if (!existingIds.has(base)) return base;
  let counter = 2;
  while (existingIds.has(`${base}-${counter}`)) counter += 1;
  return `${base}-${counter}`;
}

export const worksQueryOptions = () =>
  queryOptions({
    queryKey: ["works"],
    queryFn: fetchWorks,
    staleTime: 1000 * 30,
  });

export async function ensureWorksData(queryClient: QueryClient): Promise<Work[]> {
  return queryClient.ensureQueryData(worksQueryOptions());
}

export const homepageWorksQueryOptions = () =>
  queryOptions({
    queryKey: ["works", "homepage"],
    queryFn: fetchHomepageWorks,
    staleTime: 1000 * 30,
  });

export async function ensureHomepageWorksData(queryClient: QueryClient): Promise<Work[]> {
  return queryClient.ensureQueryData(homepageWorksQueryOptions());
}

export function filterWorks(works: Work[], category: string): Work[] {
  if (!category || category === "All") return works;
  return works.filter((w) => w.category === category);
}

export function categoriesInUse(works: Work[]): string[] {
  const seen = new Set<string>(DEFAULT_CATEGORIES);
  for (const w of works) {
    if (w.category) seen.add(w.category);
  }
  return ["All", ...Array.from(seen)];
}

export function getSeedWorks(): Work[] {
  return (seedWorks as Partial<Work>[]).map((item, idx) => normalizeWork(item, idx));
}

export interface SaveResult {
  works: Work[];
  mode: "disk" | "browser";
}

export async function saveWorks(works: Work[]): Promise<SaveResult> {
  const normalized = works.map((item, idx) => normalizeWork(item, idx));
  try {
    const res = await fetch("/api/works", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(normalized),
    });
    const contentType = res.headers.get("content-type") ?? "";
    if (res.ok && contentType.includes("application/json")) {
      return { works: normalized, mode: "disk" };
    }
  } catch {
    // Fallback
  }
  return { works: normalized, mode: "browser" };
}

export async function uploadArtworkFile(
  file: File,
): Promise<{ url: string; storedOnDisk: boolean }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read image file"));
    reader.readAsDataURL(file);
  });

  try {
    const res = await fetch("/api/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ filename: file.name, dataUrl }),
    });
    const contentType = res.headers.get("content-type") ?? "";
    if (res.ok && contentType.includes("application/json")) {
      const body = (await res.json()) as { url: string };
      return { url: body.url, storedOnDisk: true };
    }
  } catch {
    // Fallback
  }

  return { url: dataUrl, storedOnDisk: false };
}
