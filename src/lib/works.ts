import type { CSSProperties } from "react";
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { DESIGNER_PROFILE } from "@/data/profile";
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

export type ContentBlockType =
  | "image"
  | "gif"
  | "text"
  | "photo_grid"
  | "media"
  | "embed"
  | "prototype"
  | "three_d";

export type EmbedProvider =
  | "vimeo"
  | "youtube"
  | "adobe"
  | "giphy"
  | "soundcloud"
  | "spotify";

export interface ContentBlock {
  id: string;
  type: ContentBlockType;
  order: number;
  // Image block
  imageUrl?: string;
  caption?: string;
  imageLayout?: "full-width" | "padded";
  horizontalPadding?: number;
  // Text block
  textVariant?: "heading" | "subheading" | "paragraph";
  textHtml?: string;
  textAlign?: "left" | "center" | "right";
  textColor?: string;
  // Photo grid block
  gridColumns?: 2 | 3;
  gridImages?: string[];
  // Video & Audio / Embed / Prototype / 3D
  mediaKind?: "video" | "audio";
  embedUrl?: string;
  embedProvider?: EmbedProvider;
  embedAspectRatio?: number;
  embedAllow?: string;
  embedReferrerPolicy?: string;
  title?: string;
}

export interface ProjectSeoMeta {
  seoTitle?: string;
  seoDescription?: string;
  seoImage?: string;
  coverAlt?: string;
}

export interface ProjectStyles {
  imageSpacing: number;
  imageLayout: "full" | "contained";
  imageBackground: "none" | "surface" | "dark";
  embedGap?: "none" | "default";
  seo?: ProjectSeoMeta;
}

export const DEFAULT_PROJECT_STYLES: ProjectStyles = {
  imageSpacing: 24,
  imageLayout: "contained",
  imageBackground: "none",
  embedGap: "none",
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
  contentBlocks?: ContentBlock[];
  contentStyles?: ProjectStyles;
  behanceUrl?: string;
  contraUrl?: string;
  featured?: boolean;
  status?: "published" | "draft";
  sortOrder?: number;
  projectNumber?: string;
  likesCount?: number;
  seoTitle?: string;
  seoDescription?: string;
  seoImage?: string;
  coverAlt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type WorkInput = Omit<Work, "id"> & { id?: string };

export interface ProfileLinksSettings {
  email: string;
  behance: string;
  instagram: string;
  linkedin: string;
  x: string;
  contra: string;
  resumeUrl: string;
  resumeFilename: string;
  resumeUpdatedAt?: string | null;
}

export type AboutBackgroundAnimationStyle = "curved" | "flat";

export interface AboutBackgroundAnimationSettings {
  enabled: boolean;
  style: AboutBackgroundAnimationStyle;
}

export const DEFAULT_ABOUT_BACKGROUND_ANIMATION: AboutBackgroundAnimationSettings = {
  enabled: true,
  style: "curved",
};

export function normalizeAboutBackgroundAnimation(
  raw: unknown,
): AboutBackgroundAnimationSettings {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_ABOUT_BACKGROUND_ANIMATION };
  }
  const r = raw as Partial<AboutBackgroundAnimationSettings>;
  return {
    enabled: typeof r.enabled === "boolean" ? r.enabled : true,
    style: r.style === "flat" ? "flat" : "curved",
  };
}

export interface SiteSettings {
  ownerName: string;
  ownerRole: string;
  location: string;
  availability: string;
  defaultCategory: string;
  defaultCoverPosition: CoverPosition;
  autoNumbering: boolean;
  showFeaturedOnly: boolean;
  aboutGalleryImages: string[];
  aboutBackgroundAnimation: AboutBackgroundAnimationSettings;
  links: ProfileLinksSettings;
}

export const DEFAULT_PROFILE_LINKS: ProfileLinksSettings = {
  email: DESIGNER_PROFILE.links.email,
  behance: DESIGNER_PROFILE.links.behance,
  instagram: DESIGNER_PROFILE.links.instagram,
  linkedin: DESIGNER_PROFILE.links.linkedin,
  x: DESIGNER_PROFILE.links.x,
  contra: DESIGNER_PROFILE.links.contra,
  resumeUrl: DESIGNER_PROFILE.links.resume,
  resumeFilename: "Shan-Mohammed-PC-Resume.pdf",
  resumeUpdatedAt: null,
};

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  ownerName: "Shan pc",
  ownerRole: "Graphic Designer & Visual Storyteller",
  location: "Kozhikode, India",
  availability: "Available for select commissions",
  defaultCategory: "Branding & Identity",
  defaultCoverPosition: { ...DEFAULT_COVER_POSITION },
  autoNumbering: true,
  showFeaturedOnly: false,
  aboutGalleryImages: [],
  aboutBackgroundAnimation: { ...DEFAULT_ABOUT_BACKGROUND_ANIMATION },
  links: { ...DEFAULT_PROFILE_LINKS },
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

/**
 * Returns responsive WebP srcSet/sizes for local project cover assets
 * without altering original high-resolution paths or Supabase URLs.
 */
export function getResponsiveCoverProps(
  src: string | undefined,
  sizes: string,
): { srcSet?: string; sizes?: string } {
  if (!src) return {};
  const match = src.match(/^(\/projects\/covers\/[^/?#]+)\.(png|jpe?g)$/i);
  if (!match) return {};
  const base = match[1];
  return {
    srcSet: `${base}-400.webp 400w, ${base}-800.webp 800w`,
    sizes,
  };
}

export function sanitizeRichTextHtml(html: string): string {
  if (!html) return "";
  return html
    .replace(/<\s*(script|style|iframe|object|embed|form|input|button)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|style|iframe|object|embed|form|input|button)[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/href\s*=\s*(['"])\s*javascript:[^'"]*\1/gi, 'href="#"');
}

export function normalizeContentBlocks(raw: unknown): ContentBlock[] {
  if (!Array.isArray(raw)) return [];
  const validTypes = new Set<ContentBlockType>([
    "image",
    "gif",
    "text",
    "photo_grid",
    "media",
    "embed",
    "prototype",
    "three_d",
  ]);
  const out: ContentBlock[] = [];
  raw.forEach((item, idx) => {
    if (!item || typeof item !== "object") return;
    const b = item as Partial<ContentBlock>;
    if (!b.type || !validTypes.has(b.type)) return;
    out.push({
      id: String(b.id || `block-${idx}-${Date.now()}`),
      type: b.type,
      order: idx,
      imageUrl: typeof b.imageUrl === "string" ? b.imageUrl.trim() : undefined,
      caption: typeof b.caption === "string" ? b.caption : undefined,
      imageLayout:
        b.imageLayout === "padded" || b.imageLayout === "full-width"
          ? b.imageLayout
          : undefined,
      horizontalPadding:
        typeof b.horizontalPadding === "number" && Number.isFinite(b.horizontalPadding)
          ? Math.max(0, Math.min(200, Math.round(b.horizontalPadding)))
          : undefined,
      textVariant:
        b.textVariant === "heading" || b.textVariant === "subheading"
          ? b.textVariant
          : "paragraph",
      textHtml: typeof b.textHtml === "string" ? sanitizeRichTextHtml(b.textHtml) : undefined,
      textAlign:
        b.textAlign === "center" || b.textAlign === "right" ? b.textAlign : "left",
      textColor: typeof b.textColor === "string" ? b.textColor : undefined,
      gridColumns: b.gridColumns === 3 ? 3 : 2,
      gridImages: Array.isArray(b.gridImages)
        ? b.gridImages.map((u) => String(u).trim()).filter(Boolean)
        : undefined,
      mediaKind: b.mediaKind === "audio" ? "audio" : "video",
      embedUrl: typeof b.embedUrl === "string" ? b.embedUrl.trim() : undefined,
      embedProvider:
        b.embedProvider === "vimeo" ||
        b.embedProvider === "youtube" ||
        b.embedProvider === "adobe" ||
        b.embedProvider === "giphy" ||
        b.embedProvider === "soundcloud" ||
        b.embedProvider === "spotify"
          ? b.embedProvider
          : undefined,
      embedAspectRatio:
        typeof b.embedAspectRatio === "number" &&
        Number.isFinite(b.embedAspectRatio) &&
        b.embedAspectRatio >= 15 &&
        b.embedAspectRatio <= 200
          ? Number(b.embedAspectRatio.toFixed(2))
          : undefined,
      embedAllow: typeof b.embedAllow === "string" ? b.embedAllow.trim() : undefined,
      embedReferrerPolicy:
        typeof b.embedReferrerPolicy === "string" ? b.embedReferrerPolicy.trim() : undefined,
      title: typeof b.title === "string" ? b.title : undefined,
    });
  });
  return out;
}

export function extractGalleryFromBlocks(blocks: ContentBlock[] | undefined): string[] {
  if (!blocks || blocks.length === 0) return [];
  const urls: string[] = [];
  for (const b of blocks) {
    if ((b.type === "image" || b.type === "gif") && b.imageUrl) {
      urls.push(b.imageUrl);
    } else if (b.type === "photo_grid" && b.gridImages) {
      urls.push(...b.gridImages.filter(Boolean));
    }
  }
  return urls;
}

export type ResolvedEmbed =
  | { kind: "iframe"; src: string }
  | { kind: "video"; src: string }
  | { kind: "audio"; src: string }
  | { kind: "invalid"; reason: string };

const SAFE_EMBED_ALLOW_TOKENS = new Set([
  "autoplay",
  "fullscreen",
  "picture-in-picture",
  "clipboard-write",
  "encrypted-media",
  "web-share",
  "accelerometer",
  "gyroscope",
]);

function sanitizeAllowAttribute(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const tokens = raw
    .split(";")
    .map((t) => t.trim().toLowerCase())
    .filter((t) => SAFE_EMBED_ALLOW_TOKENS.has(t));
  return tokens.length > 0 ? Array.from(new Set(tokens)).join("; ") : undefined;
}

export type ParsedEmbedResult =
  | {
      ok: true;
      provider: EmbedProvider;
      embedUrl: string;
      title?: string;
      aspectRatio: number;
      allow?: string;
      referrerPolicy?: string;
    }
  | { ok: false; reason: string };

function normalizeSupportedEmbedUrl(
  rawUrl: string,
): { ok: true; provider: EmbedProvider; embedUrl: string; defaultAspectRatio: number } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: "Invalid iframe or media URL. Please check the embed code." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, reason: "Only http:// and https:// embed URLs are allowed." };
  }

  const host = parsed.hostname.toLowerCase();

  // Vimeo
  if (host === "player.vimeo.com" || host === "vimeo.com" || host === "www.vimeo.com") {
    if (host === "player.vimeo.com" && /^\/video\/\d+/.test(parsed.pathname)) {
      parsed.protocol = "https:";
      return { ok: true, provider: "vimeo", embedUrl: parsed.toString(), defaultAspectRatio: 56.25 };
    }
    const idMatch = parsed.pathname.match(/\/(\d+)/);
    if (idMatch?.[1]) {
      const next = new URL(`https://player.vimeo.com/video/${idMatch[1]}`);
      next.search = parsed.search;
      return { ok: true, provider: "vimeo", embedUrl: next.toString(), defaultAspectRatio: 56.25 };
    }
    return { ok: false, reason: "Could not find a valid Vimeo video ID in that URL." };
  }

  // YouTube
  if (
    host === "www.youtube.com" ||
    host === "youtube.com" ||
    host === "www.youtube-nocookie.com" ||
    host === "youtu.be"
  ) {
    let vid = parsed.searchParams.get("v");
    if (!vid && host === "youtu.be") {
      vid = parsed.pathname.replace(/^\//, "").split("/")[0] || null;
    }
    if (!vid && parsed.pathname.startsWith("/shorts/")) {
      vid = parsed.pathname.split("/")[2] || null;
    }
    if (!vid && parsed.pathname.startsWith("/embed/")) {
      vid = parsed.pathname.split("/")[2] || null;
    }
    if (vid) {
      const next = new URL(`https://www.youtube.com/embed/${encodeURIComponent(vid)}`);
      for (const key of ["autoplay", "mute", "loop", "start", "controls", "rel"]) {
        const val = parsed.searchParams.get(key);
        if (val !== null) next.searchParams.set(key, val);
      }
      return { ok: true, provider: "youtube", embedUrl: next.toString(), defaultAspectRatio: 56.25 };
    }
    return { ok: false, reason: "Could not find a valid YouTube video ID in that URL." };
  }

  // GIPHY (page /gifs/...-<id>, /embed/<id>, or media.giphy.com)
  if (
    host === "giphy.com" ||
    host === "www.giphy.com" ||
    host === "media.giphy.com" ||
    host === "i.giphy.com"
  ) {
    if (parsed.pathname.startsWith("/embed/")) {
      parsed.protocol = "https:";
      return { ok: true, provider: "giphy", embedUrl: parsed.toString(), defaultAspectRatio: 56.25 };
    }
    const gifPageMatch = parsed.pathname.match(/-([a-zA-Z0-9]+)$/);
    if (gifPageMatch?.[1]) {
      return {
        ok: true,
        provider: "giphy",
        embedUrl: `https://giphy.com/embed/${gifPageMatch[1]}`,
        defaultAspectRatio: 56.25,
      };
    }
    return { ok: false, reason: "Please paste a GIPHY iframe embed code or /embed/ URL." };
  }

  // SoundCloud
  if (host === "w.soundcloud.com" && parsed.pathname.startsWith("/player")) {
    parsed.protocol = "https:";
    return { ok: true, provider: "soundcloud", embedUrl: parsed.toString(), defaultAspectRatio: 30 };
  }

  // Spotify
  if (host === "open.spotify.com") {
    parsed.protocol = "https:";
    const embedSrc = parsed.pathname.startsWith("/embed")
      ? parsed.toString()
      : `https://open.spotify.com/embed${parsed.pathname}`;
    return { ok: true, provider: "spotify", embedUrl: embedSrc, defaultAspectRatio: 38 };
  }

  // Adobe (Behance, XD, Express, InDesign Publish)
  if (
    (host === "www.behance.net" && parsed.pathname.startsWith("/embed")) ||
    (host === "xd.adobe.com" && parsed.pathname.startsWith("/embed")) ||
    (host === "indd.adobe.com" && parsed.pathname.startsWith("/embed")) ||
    host === "new.express.adobe.com"
  ) {
    parsed.protocol = "https:";
    return { ok: true, provider: "adobe", embedUrl: parsed.toString(), defaultAspectRatio: 56.25 };
  }

  return {
    ok: false,
    reason: `Unsupported embed provider (${host}). Supported platforms: Vimeo, YouTube, Adobe, GIPHY, SoundCloud, and Spotify.`,
  };
}

export function parseEmbedCode(rawInput: string): ParsedEmbedResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, reason: "Paste an embed code or supported media URL." };
  }

  // Direct URL pasted instead of <iframe> HTML
  if (/^https?:\/\//i.test(trimmed) && !trimmed.includes("<")) {
    const normalized = normalizeSupportedEmbedUrl(trimmed);
    if (!normalized.ok) return normalized;
    return {
      ok: true,
      provider: normalized.provider,
      embedUrl: normalized.embedUrl,
      aspectRatio: normalized.defaultAspectRatio,
      allow: "autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media; web-share",
      referrerPolicy: "strict-origin-when-cross-origin",
    };
  }

  // Parse HTML safely without executing scripts
  let src = "";
  let title: string | undefined;
  let allowAttr: string | null = null;
  let referrerPolicy: string | null = null;
  let paddingPercent: number | undefined;
  let widthAttr: number | undefined;
  let heightAttr: number | undefined;

  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(trimmed, "text/html");
    const iframe = doc.querySelector("iframe");
    if (!iframe) {
      return {
        ok: false,
        reason: "No <iframe> found. Paste a valid embed snippet from Vimeo, YouTube, or another supported platform.",
      };
    }
    src = (iframe.getAttribute("src") ?? "").trim();
    title = iframe.getAttribute("title")?.trim() || undefined;
    allowAttr = iframe.getAttribute("allow");
    referrerPolicy = iframe.getAttribute("referrerpolicy");

    const wRaw = Number(iframe.getAttribute("width"));
    const hRaw = Number(iframe.getAttribute("height"));
    if (Number.isFinite(wRaw) && wRaw > 0 && Number.isFinite(hRaw) && hRaw > 0) {
      widthAttr = wRaw;
      heightAttr = hRaw;
    }

    // Look for responsive padding-top / padding percentage on wrapper (e.g. padding:36.46% 0 0 0;)
    const wrapper = iframe.parentElement;
    const styleText = wrapper?.getAttribute("style") ?? "";
    const padMatch = styleText.match(/padding(?:-top|-bottom)?\s*:\s*([0-9]+(?:\.[0-9]+)?)%/i);
    if (padMatch?.[1]) {
      const val = Number(padMatch[1]);
      if (Number.isFinite(val) && val >= 15 && val <= 200) {
        paddingPercent = Number(val.toFixed(2));
      }
    }
  } else {
    const srcMatch = trimmed.match(/<iframe[^>]+src=["']([^"']+)["']/i);
    if (!srcMatch?.[1]) {
      return { ok: false, reason: "No <iframe> found in embed code." };
    }
    src = srcMatch[1].replace(/&amp;/g, "&").trim();
  }

  if (!src) {
    return { ok: false, reason: "The pasted <iframe> is missing a valid src URL." };
  }

  const normalized = normalizeSupportedEmbedUrl(src);
  if (!normalized.ok) return normalized;

  const aspectRatio =
    paddingPercent ??
    (widthAttr && heightAttr
      ? Math.max(15, Math.min(200, Number(((heightAttr / widthAttr) * 100).toFixed(2))))
      : normalized.defaultAspectRatio);

  const safeReferrer =
    referrerPolicy === "strict-origin-when-cross-origin" ||
    referrerPolicy === "origin" ||
    referrerPolicy === "no-referrer"
      ? referrerPolicy
      : "strict-origin-when-cross-origin";

  return {
    ok: true,
    provider: normalized.provider,
    embedUrl: normalized.embedUrl,
    title,
    aspectRatio,
    allow:
      sanitizeAllowAttribute(allowAttr) ??
      "autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media; web-share",
    referrerPolicy: safeReferrer,
  };
}

export function resolveEmbedTarget(
  rawUrl: string,
  blockType: "media" | "embed" | "prototype" | "three_d",
): ResolvedEmbed {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { kind: "invalid", reason: "Enter a URL to preview." };

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { kind: "invalid", reason: "Please enter a valid URL starting with https://." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { kind: "invalid", reason: "Only http:// and https:// URLs are supported." };
  }

  const lowerPath = parsed.pathname.toLowerCase();
  if (blockType === "media") {
    if (/\.(mp4|webm|mov)(\?.*)?$/i.test(lowerPath)) {
      return { kind: "video", src: parsed.toString() };
    }
    if (/\.(mp3|wav|ogg|m4a)(\?.*)?$/i.test(lowerPath)) {
      return { kind: "audio", src: parsed.toString() };
    }
    // YouTube
    if (parsed.hostname.includes("youtube.com") || parsed.hostname === "youtu.be") {
      let vid = parsed.searchParams.get("v");
      if (!vid && parsed.hostname === "youtu.be") {
        vid = parsed.pathname.replace(/^\//, "").split("/")[0];
      }
      if (!vid && parsed.pathname.startsWith("/shorts/")) {
        vid = parsed.pathname.split("/")[2];
      }
      if (!vid && parsed.pathname.startsWith("/embed/")) {
        vid = parsed.pathname.split("/")[2];
      }
      if (vid) {
        return { kind: "iframe", src: `https://www.youtube.com/embed/${encodeURIComponent(vid)}` };
      }
    }
    // Vimeo
    if (parsed.hostname.includes("vimeo.com")) {
      const idMatch = parsed.pathname.match(/\/(\d+)/);
      if (idMatch?.[1]) {
        return { kind: "iframe", src: `https://player.vimeo.com/video/${idMatch[1]}` };
      }
    }
    // Spotify
    if (parsed.hostname.includes("open.spotify.com") && !parsed.pathname.startsWith("/embed")) {
      return { kind: "iframe", src: `https://open.spotify.com/embed${parsed.pathname}` };
    }
  }

  if (blockType === "prototype" && parsed.hostname.includes("figma.com")) {
    if (parsed.pathname.startsWith("/embed")) {
      return { kind: "iframe", src: parsed.toString() };
    }
    return {
      kind: "iframe",
      src: `https://www.figma.com/embed?embed_host=share&url=${encodeURIComponent(parsed.toString())}`,
    };
  }

  if (blockType === "three_d" && parsed.hostname.includes("sketchfab.com")) {
    const parts = parsed.pathname.split("/").filter(Boolean);
    const last = parts[parts.length - 1] ?? "";
    const modelId = last.split("-").pop();
    if (modelId && !parsed.pathname.endsWith("/embed")) {
      return {
        kind: "iframe",
        src: `https://sketchfab.com/models/${encodeURIComponent(modelId)}/embed`,
      };
    }
  }

  if (blockType === "embed") {
    const normalized = normalizeSupportedEmbedUrl(parsed.toString());
    if (!normalized.ok) {
      return { kind: "invalid", reason: normalized.reason };
    }
    return { kind: "iframe", src: normalized.embedUrl };
  }

  return { kind: "iframe", src: parsed.toString() };
}

export function normalizeProjectStyles(raw: unknown): ProjectStyles {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_PROJECT_STYLES };
  }
  const s = raw as Partial<ProjectStyles>;
  const spacing =
    typeof s.imageSpacing === "number" && Number.isFinite(s.imageSpacing)
      ? Math.max(0, Math.min(80, Math.round(s.imageSpacing)))
      : DEFAULT_PROJECT_STYLES.imageSpacing;
  const rawSeo =
    s.seo && typeof s.seo === "object" ? (s.seo as Partial<ProjectSeoMeta>) : undefined;
  const seo: ProjectSeoMeta | undefined = rawSeo
    ? {
        ...(rawSeo.seoTitle?.trim() ? { seoTitle: rawSeo.seoTitle.trim() } : {}),
        ...(rawSeo.seoDescription?.trim() ? { seoDescription: rawSeo.seoDescription.trim() } : {}),
        ...(rawSeo.seoImage?.trim() ? { seoImage: rawSeo.seoImage.trim() } : {}),
        ...(rawSeo.coverAlt?.trim() ? { coverAlt: rawSeo.coverAlt.trim() } : {}),
      }
    : undefined;
  const hasSeo = Boolean(seo && Object.keys(seo).length > 0);

  return {
    imageSpacing: spacing,
    imageLayout: s.imageLayout === "full" ? "full" : "contained",
    imageBackground:
      s.imageBackground === "surface" || s.imageBackground === "dark"
        ? s.imageBackground
        : "none",
    embedGap: s.embedGap === "default" ? "default" : "none",
    ...(hasSeo ? { seo } : {}),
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
  const contentBlocks = normalizeContentBlocks(raw.contentBlocks);
  const contentStyles = raw.contentStyles
    ? normalizeProjectStyles(raw.contentStyles)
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
    imageSrc:
      raw.imageSrc?.trim() ||
      (raw.status === "draft" ? "" : "/projects/covers/traces-illustration-story.jpg"),
    coverPosition: raw.coverPosition ? normalizeCoverPosition(raw.coverPosition) : undefined,
    previewImages: previewImages && previewImages.length > 0 ? previewImages : undefined,
    gallery: gallery && gallery.length > 0 ? gallery : undefined,
    contentBlocks,
    contentStyles,
    behanceUrl: raw.behanceUrl?.trim() || undefined,
    contraUrl: raw.contraUrl?.trim() || undefined,
    featured: Boolean(raw.featured),
    status: raw.status === "draft" ? "draft" : "published",
    sortOrder: typeof raw.sortOrder === "number" ? raw.sortOrder : fallbackIndex,
    projectNumber: raw.projectNumber?.trim() || undefined,
    likesCount: typeof raw.likesCount === "number" ? Math.max(0, raw.likesCount) : 0,
    seoTitle: raw.seoTitle?.trim() || contentStyles?.seo?.seoTitle || undefined,
    seoDescription: raw.seoDescription?.trim() || contentStyles?.seo?.seoDescription || undefined,
    seoImage: raw.seoImage?.trim() || contentStyles?.seo?.seoImage || undefined,
    coverAlt: raw.coverAlt?.trim() || contentStyles?.seo?.coverAlt || undefined,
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
  content_blocks?: unknown;
  content_styles?: unknown;
  status?: string | null;
  is_featured?: boolean | null;
  display_order?: number | null;
  likes_count?: number | null;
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

  const contentBlocks = normalizeContentBlocks(row.content_blocks);
  const contentStyles = row.content_styles
    ? normalizeProjectStyles(row.content_styles)
    : undefined;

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
      contentBlocks,
      contentStyles,
      behanceUrl: row.behance_url ?? undefined,
      contraUrl: row.contra_url ?? undefined,
      featured: Boolean(row.is_featured),
      status: row.status === "draft" ? "draft" : "published",
      sortOrder: typeof row.display_order === "number" ? row.display_order : idx,
      projectNumber: row.project_number ?? undefined,
      likesCount: typeof row.likes_count === "number" ? row.likes_count : 0,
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

const VISITOR_ID_KEY = "shan_pc_visitor_id";

function readVisitorCookie(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${VISITOR_ID_KEY}=([^;]*)`));
  return match?.[1] ? decodeURIComponent(match[1]).trim() : null;
}

function writeVisitorCookie(id: string) {
  if (typeof document === "undefined") return;
  try {
    document.cookie = `${VISITOR_ID_KEY}=${encodeURIComponent(id)}; path=/; max-age=315360000; SameSite=Lax`;
  } catch {
    // Ignore cookie errors
  }
}

export function getOrCreateVisitorId(): string {
  if (typeof window === "undefined") return "";
  try {
    const fromStorage = window.localStorage.getItem(VISITOR_ID_KEY)?.trim();
    if (fromStorage && fromStorage.length >= 8) {
      writeVisitorCookie(fromStorage);
      return fromStorage;
    }
    const fromCookie = readVisitorCookie();
    if (fromCookie && fromCookie.length >= 8) {
      window.localStorage.setItem(VISITOR_ID_KEY, fromCookie);
      return fromCookie;
    }
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
    window.localStorage.setItem(VISITOR_ID_KEY, generated);
    writeVisitorCookie(generated);
    return generated;
  } catch {
    return readVisitorCookie() ?? "";
  }
}

export interface ToggleLikeResult {
  liked: boolean;
  likesCount: number;
}

export async function toggleProjectLike(
  slug: string,
  visitorId = getOrCreateVisitorId(),
): Promise<ToggleLikeResult | null> {
  if (!isSupabaseConfigured || !visitorId) return null;
  const sb = getSupabaseClient();
  if (!sb) return null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { data, error } = await sb.rpc("toggle_project_like", {
        p_slug: slug,
        p_visitor_id: visitorId,
      });
      if (error) {
        console.warn("[likes] toggle_project_like error:", error.message);
        return null;
      }
      if (!data || typeof data !== "object") return null;
      const record = data as { liked?: unknown; likesCount?: unknown };
      if (typeof record.liked !== "boolean" || typeof record.likesCount !== "number") {
        return null;
      }
      return {
        liked: record.liked,
        likesCount: Math.max(0, record.likesCount),
      };
    } catch {
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 450));
        continue;
      }
      return null;
    }
  }
  return null;
}

export async function fetchProjectLikeCounts(): Promise<Record<string, number> | null> {
  if (!isSupabaseConfigured) return null;
  const sb = getSupabaseClient();
  if (!sb) return null;
  try {
    const { data, error } = await sb
      .from("projects")
      .select("slug, likes_count")
      .eq("status", "published");
    if (error || !Array.isArray(data)) return null;
    const map: Record<string, number> = {};
    for (const row of data) {
      if (typeof row.slug === "string") {
        map[row.slug] = typeof row.likes_count === "number" ? Math.max(0, row.likes_count) : 0;
      }
    }
    return map;
  } catch {
    return null;
  }
}

export async function fetchVisitorLikedProjects(
  visitorId = getOrCreateVisitorId(),
): Promise<string[] | null> {
  if (!isSupabaseConfigured || !visitorId) return null;
  const sb = getSupabaseClient();
  if (!sb) return null;
  try {
    const { data, error } = await sb.rpc("get_visitor_liked_projects", {
      p_visitor_id: visitorId,
    });
    if (error || !Array.isArray(data)) return null;
    return data.map(String);
  } catch {
    return null;
  }
}

export function subscribeToProjectLikes(
  onUpdate: (payload: { slug: string; likesCount: number }) => void,
): () => void {
  if (!isSupabaseConfigured) return () => {};
  const sb = getSupabaseClient();
  if (!sb) return () => {};

  const channel = sb
    .channel("public:projects-likes")
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "projects",
      },
      (payload) => {
        const next = payload.new as { slug?: unknown; likes_count?: unknown } | null;
        if (
          next &&
          typeof next.slug === "string" &&
          typeof next.likes_count === "number"
        ) {
          onUpdate({
            slug: next.slug,
            likesCount: Math.max(0, next.likes_count),
          });
        }
      },
    )
    .subscribe();

  return () => {
    void sb.removeChannel(channel);
  };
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

export function mapSupabaseSettingsRow(
  row: Record<string, unknown> | null | undefined,
): SiteSettings {
  if (!row) {
    return {
      ...DEFAULT_SITE_SETTINGS,
      links: { ...DEFAULT_PROFILE_LINKS },
    };
  }
  const str = (key: string, fallback: string) =>
    row[key] !== undefined && row[key] !== null ? String(row[key]) : fallback;

  return {
    ownerName: str("owner_name", DEFAULT_SITE_SETTINGS.ownerName),
    ownerRole: str("owner_role", DEFAULT_SITE_SETTINGS.ownerRole),
    location: str("location", DEFAULT_SITE_SETTINGS.location),
    availability: str("availability", DEFAULT_SITE_SETTINGS.availability),
    defaultCategory: str("default_category", DEFAULT_SITE_SETTINGS.defaultCategory),
    defaultCoverPosition: normalizeCoverPosition(
      row.default_cover_position as SiteSettings["defaultCoverPosition"],
    ),
    autoNumbering: Boolean(row.auto_numbering ?? true),
    showFeaturedOnly: Boolean(row.show_featured_only ?? false),
    aboutGalleryImages: Array.isArray(row.about_gallery_images)
      ? row.about_gallery_images.map((u) => String(u).trim()).filter(Boolean)
      : [],
    aboutBackgroundAnimation: normalizeAboutBackgroundAnimation(row.about_bg_animation),
    links: {
      email: str("email", DEFAULT_PROFILE_LINKS.email),
      behance: str("behance_url", DEFAULT_PROFILE_LINKS.behance),
      instagram: str("instagram_url", DEFAULT_PROFILE_LINKS.instagram),
      linkedin: str("linkedin_url", DEFAULT_PROFILE_LINKS.linkedin),
      x: str("x_url", DEFAULT_PROFILE_LINKS.x),
      contra: str("contra_url", DEFAULT_PROFILE_LINKS.contra),
      resumeUrl: str("resume_url", DEFAULT_PROFILE_LINKS.resumeUrl),
      resumeFilename: str("resume_filename", DEFAULT_PROFILE_LINKS.resumeFilename),
      resumeUpdatedAt:
        typeof row.resume_updated_at === "string" ? row.resume_updated_at : null,
    },
  };
}

export function normalizeSiteSettings(
  raw: Partial<SiteSettings> | null | undefined,
): SiteSettings {
  return {
    ...DEFAULT_SITE_SETTINGS,
    ...raw,
    defaultCoverPosition: normalizeCoverPosition(raw?.defaultCoverPosition),
    aboutGalleryImages: Array.isArray(raw?.aboutGalleryImages)
      ? raw.aboutGalleryImages.map((u) => String(u).trim()).filter(Boolean)
      : [],
    aboutBackgroundAnimation: normalizeAboutBackgroundAnimation(raw?.aboutBackgroundAnimation),
    links: {
      ...DEFAULT_PROFILE_LINKS,
      ...(raw?.links ?? {}),
    },
  };
}

export async function fetchPublicSiteSettings(): Promise<SiteSettings> {
  if (isSupabaseConfigured) {
    const sb = getSupabaseClient();
    if (sb) {
      try {
        const { data, error } = await sb
          .from("site_settings")
          .select("*")
          .eq("id", "default")
          .maybeSingle();
        if (!error && data) {
          return mapSupabaseSettingsRow(data as Record<string, unknown>);
        }
      } catch {
        // Fallback to local/default
      }
    }
  }

  try {
    const res = await fetch("/api/cms/meta", { cache: "no-store" });
    const contentType = res.headers.get("content-type") ?? "";
    if (res.ok && contentType.includes("application/json")) {
      const body = (await res.json()) as { settings?: Partial<SiteSettings> };
      if (body.settings) {
        return normalizeSiteSettings(body.settings);
      }
    }
  } catch {
    // Fallback to default
  }

  return normalizeSiteSettings(undefined);
}

export const siteSettingsQueryOptions = () =>
  queryOptions({
    queryKey: ["site-settings"],
    queryFn: fetchPublicSiteSettings,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
  });

export function triggerResumeViewAndDownload(
  resumeUrl: string,
  downloadFilename = "Shan-Mohammed-PC-Resume.pdf",
): boolean {
  if (!resumeUrl) return false;

  // Open PDF in a new tab synchronously inside the click gesture
  const opened = window.open(resumeUrl, "_blank", "noopener,noreferrer");

  const triggerAnchorDownload = (href: string, revokeAfter?: () => void) => {
    const link = document.createElement("a");
    link.href = href;
    link.download = downloadFilename;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (revokeAfter) {
      window.setTimeout(revokeAfter, 1500);
    }
  };

  try {
    const resolved = new URL(resumeUrl, window.location.origin);
    if (resolved.origin === window.location.origin || resumeUrl.startsWith("data:")) {
      triggerAnchorDownload(resumeUrl);
      return Boolean(opened);
    }

    // Cross-origin (e.g., Supabase Storage): fetch as Blob so download filename is honored
    void fetch(resumeUrl, { mode: "cors", cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error("Fetch failed");
        const ct = res.headers.get("content-type") ?? "";
        if (ct.includes("text/html")) throw new Error("Unexpected HTML response");
        return res.blob();
      })
      .then((blob) => {
        const blobUrl = URL.createObjectURL(blob);
        triggerAnchorDownload(blobUrl, () => URL.revokeObjectURL(blobUrl));
      })
      .catch(() => {
        if (!opened) {
          triggerAnchorDownload(resumeUrl);
        }
      });
  } catch {
    triggerAnchorDownload(resumeUrl);
  }

  return Boolean(opened);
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
