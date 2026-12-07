import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Move,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { readListingOrigin } from "@/lib/scroll-restore";
import { buildProjectJsonLd } from "@/lib/seo";
import {
  DEFAULT_PROJECT_STYLES,
  extractGalleryFromBlocks,
  resolveEmbedTarget,
  sanitizeRichTextHtml,
  type ContentBlock,
  type Work,
} from "@/lib/works";
import { JsonLd } from "./json-ld";
import { ProjectNavigation } from "./project-navigation";
import { Reveal } from "./scroll-reveal";

interface ProjectDetailProps {
  works: Work[];
  projectSlug: string;
  previewMode?: boolean;
}

function LazyEmbedFrame({
  src,
  title,
  allow,
  referrerPolicy,
  aspectRatio,
  bordered = false,
}: {
  src: string;
  title: string;
  allow?: string;
  referrerPolicy?: string;
  aspectRatio?: number;
  bordered?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return !("IntersectionObserver" in window);
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setActive(entry.isIntersecting);
      },
      { rootMargin: "320px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      style={aspectRatio ? { paddingTop: `${aspectRatio}%`, position: "relative" } : undefined}
      className={`w-full overflow-hidden ${bordered ? "border border-rule bg-surface" : "bg-transparent"}`}
    >
      {active ? (
        <iframe
          src={src}
          title={title}
          loading="lazy"
          allow={
            allow ||
            "autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media; web-share"
          }
          referrerPolicy={
            (referrerPolicy as React.HTMLAttributeReferrerPolicy) ||
            "strict-origin-when-cross-origin"
          }
          sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
          allowFullScreen
          className={
            aspectRatio ? "block absolute inset-0 h-full w-full border-0" : "block aspect-video w-full border-0"
          }
        />
      ) : (
        <div
          aria-hidden="true"
          className={aspectRatio ? "absolute inset-0 bg-surface" : "aspect-video w-full bg-surface"}
        />
      )}
    </div>
  );
}

export function ProjectDetail({ works, projectSlug, previewMode = false }: ProjectDetailProps) {
  const idx = works.findIndex((w) => w.id === projectSlug);
  const work = idx >= 0 ? works[idx] : undefined;

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragMode, setDragMode] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const contentBlocks = work?.contentBlocks ?? [];
  const contentStyles = work?.contentStyles ?? DEFAULT_PROJECT_STYLES;
  const hasBlocks = contentBlocks.length > 0;
  const blockImages = hasBlocks ? extractGalleryFromBlocks(contentBlocks) : [];
  const allImages = work
    ? hasBlocks
      ? blockImages
      : work.gallery ?? []
    : [];

  useEffect(() => {
    setLightboxIndex(null);
    window.scrollTo({ top: 0 });
  }, [projectSlug]);

  // Reset zoom/pan whenever active slide changes or lightbox closes
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setDragMode(false);
    setIsDragging(false);
    dragStartRef.current = null;
  }, [lightboxIndex]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setLightboxIndex(null);
      } else if (e.key === "ArrowRight") {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % allImages.length,
        );
      } else if (e.key === "ArrowLeft") {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + allImages.length) % allImages.length,
        );
      } else if (e.key === "+" || e.key === "=") {
        setZoom((z) => Math.min(5, Number((z + 0.5).toFixed(2))));
      } else if (e.key === "-") {
        setZoom((z) => {
          const next = Math.max(1, Number((z - 0.5).toFixed(2)));
          if (next === 1) setPan({ x: 0, y: 0 });
          return next;
        });
      } else if (e.key === "0") {
        setZoom(1);
        setPan({ x: 0, y: 0 });
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIndex, allImages.length]);

  if (!work) {
    return (
      <main className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col justify-center px-6 py-28 md:px-12 lg:px-16">
        <p className="font-label text-primary">Project Not Found</p>
        <h1 className="mt-4 font-heading text-4xl font-medium md:text-6xl">
          Piece not in archive.
        </h1>
        <div className="mt-8">
          <Link
            to="/work"
            className="border-b border-foreground pb-1 text-base font-medium text-foreground transition-colors hover:border-primary hover:text-primary"
          >
            Back to All Projects
          </Link>
        </div>
      </main>
    );
  }

  const prevWork =
    works.length > 1 ? works[(idx - 1 + works.length) % works.length] : undefined;
  const nextWork = works.length > 1 ? works[(idx + 1) % works.length] : undefined;
  const gallerySlides = work.gallery ?? [];
  const listingOrigin = readListingOrigin();
  const backTarget = listingOrigin?.from ?? "/work";

  return (
    <main className="w-full pb-28 md:mx-auto md:max-w-[1360px] md:px-12 md:pb-24 md:pt-8 lg:px-16 2xl:max-w-[1680px]">
      {!previewMode && <JsonLd data={buildProjectJsonLd(work)} />}
      {/* Mobile-only (< 768px) Immersive Editorial Project Detail */}
      <div className="md:hidden">
        {/* Floating circular back button */}
        <div className="pointer-events-none sticky top-[4.5rem] z-30 px-3 pt-2">
          <Link
            to={backTarget}
            aria-label={backTarget === "/" ? "Back to Selected Work" : "Back to Complete Archive"}
            className="pointer-events-auto inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-white/75 text-[#141413] shadow-[0_6px_18px_rgba(0,0,0,0.18)] backdrop-blur-md transition-transform duration-200 active:scale-95 dark:bg-black/65 dark:text-white"
          >
            <ArrowLeft className="h-4.5 w-4.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Full-bleed storytelling canvas (Behance-style blocks or cover + gallery plates) */}
        {hasBlocks ? (
          <div
            className={`-mt-10 overflow-hidden ${
              contentStyles.imageBackground === "dark"
                ? "bg-[#0d0d0d]"
                : contentStyles.imageBackground === "surface"
                  ? "bg-surface"
                  : ""
            }`}
          >
            {contentBlocks.map((block: ContentBlock, blockIdx: number) => {
              const prevBlock = blockIdx > 0 ? contentBlocks[blockIdx - 1] : null;
              const isImagePair =
                (prevBlock?.type === "image" || prevBlock?.type === "gif") &&
                (block.type === "image" || block.type === "gif");
              const isEmbedAdjacent =
                (prevBlock?.type === "embed" || block.type === "embed") &&
                (prevBlock?.type === "image" || prevBlock?.type === "gif" || prevBlock?.type === "embed") &&
                (block.type === "image" || block.type === "gif" || block.type === "embed");
              const topMarginPx =
                blockIdx === 0
                  ? 0
                  : isImagePair
                    ? contentStyles.imageSpacing
                    : isEmbedAdjacent
                      ? contentStyles.embedGap === "default"
                        ? 24
                        : 0
                      : 24;

              if ((block.type === "image" || block.type === "gif") && block.imageUrl) {
                const imgIdx = allImages.indexOf(block.imageUrl);
                const sidePadPx =
                  block.imageLayout === "padded" ? Math.min(block.horizontalPadding ?? 24, 24) : 0;
                return (
                  <figure
                    key={block.id}
                    style={{
                      marginTop: `${topMarginPx}px`,
                      ...(sidePadPx > 0
                        ? { paddingLeft: `${sidePadPx}px`, paddingRight: `${sidePadPx}px` }
                        : undefined),
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(imgIdx >= 0 ? imgIdx : 0)}
                      className="block w-full overflow-hidden focus-visible:outline-2 focus-visible:outline-primary"
                      aria-label={`Open ${work.title} image full screen`}
                    >
                      <img
                        src={block.imageUrl}
                        alt={block.caption || `${work.title} — ${work.category} plate ${blockIdx + 1}`}
                        loading={blockIdx < 2 ? "eager" : "lazy"}
                        decoding="async"
                        className="block h-auto w-full object-contain"
                      />
                    </button>
                    {block.caption && (
                      <figcaption className="mt-2 px-4 text-xs leading-relaxed text-muted-foreground">
                        {block.caption}
                      </figcaption>
                    )}
                  </figure>
                );
              }

              if (block.type === "text" && block.textHtml) {
                const safeHtml = sanitizeRichTextHtml(block.textHtml);
                const variantClass =
                  block.textVariant === "heading"
                    ? "font-heading text-2xl font-medium text-foreground"
                    : block.textVariant === "subheading"
                      ? "font-heading text-lg font-medium text-foreground"
                      : "text-[15px] leading-[1.7] text-muted-foreground";
                return (
                  <div
                    key={block.id}
                    style={{
                      marginTop: `${topMarginPx}px`,
                      textAlign: block.textAlign ?? "left",
                      color: block.textColor || undefined,
                    }}
                    className={`px-5 [&_a]:underline [&_a]:underline-offset-4 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 ${variantClass}`}
                    dangerouslySetInnerHTML={{ __html: safeHtml }}
                  />
                );
              }

              if (block.type === "photo_grid" && (block.gridImages?.length ?? 0) > 0) {
                return (
                  <div
                    key={block.id}
                    style={{ marginTop: `${topMarginPx}px` }}
                    className={`grid gap-3 px-4 ${
                      block.gridColumns === 3 ? "grid-cols-2" : "grid-cols-2"
                    }`}
                  >
                    {(block.gridImages ?? []).map((url, gIdx) => {
                      const imgIdx = allImages.indexOf(url);
                      return (
                        <button
                          key={`${block.id}-${gIdx}`}
                          type="button"
                          onClick={() => setLightboxIndex(imgIdx >= 0 ? imgIdx : 0)}
                          className="block overflow-hidden rounded-xl bg-surface focus-visible:outline-2 focus-visible:outline-primary"
                          aria-label={`Open ${work.title} grid image ${gIdx + 1}`}
                        >
                          <img
                            src={url}
                            alt={`${work.title} — grid ${gIdx + 1}`}
                            loading="lazy"
                            decoding="async"
                            className="aspect-[4/3] w-full object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                );
              }

              if (
                (block.type === "media" ||
                  block.type === "embed" ||
                  block.type === "prototype" ||
                  block.type === "three_d") &&
                block.embedUrl
              ) {
                const resolved = resolveEmbedTarget(block.embedUrl, block.type);
                if (resolved.kind === "invalid") return null;
                return (
                  <figure
                    key={block.id}
                    style={{ marginTop: `${topMarginPx}px` }}
                    className="w-full"
                  >
                    {resolved.kind === "video" && (
                      <video src={resolved.src} controls className="aspect-video w-full bg-black" />
                    )}
                    {resolved.kind === "audio" && (
                      <div className="border border-rule bg-surface p-3">
                        <audio src={resolved.src} controls className="w-full" />
                      </div>
                    )}
                    {resolved.kind === "iframe" && (
                      <LazyEmbedFrame
                        src={resolved.src}
                        title={block.title || `${work.title} ${block.type}`}
                        allow={block.embedAllow}
                        referrerPolicy={block.embedReferrerPolicy}
                        aspectRatio={
                          block.type === "embed" && block.embedAspectRatio
                            ? block.embedAspectRatio
                            : undefined
                        }
                      />
                    )}
                    {(block.type === "embed" ? block.caption : block.title) && (
                      <figcaption className="mt-2 px-4 text-xs text-muted-foreground">
                        {block.type === "embed" ? block.caption : block.title}
                      </figcaption>
                    )}
                  </figure>
                );
              }

              return null;
            })}
          </div>
        ) : (
          /* Cover-led intro + gallery plates for projects without custom contentBlocks */
          <div className="-mt-10">
            {work.imageSrc && (
              <div className="w-full overflow-hidden bg-[#141413]">
                <img
                  src={work.imageSrc}
                  alt={`${work.title}${work.subtitle ? ` — ${work.subtitle}` : ""}`}
                  loading="eager"
                  decoding="async"
                  className="block h-auto w-full object-contain"
                />
              </div>
            )}
          </div>
        )}

        {/* Editorial Project Details & Story (all projects) */}
        <section className="px-5 pt-7">
          <p className="font-label text-[11px] text-muted-foreground">
            <span className="text-primary">{String(idx + 1).padStart(2, "0")}</span> /{" "}
            {work.category}
            {work.year ? ` · ${work.year}` : ""}
          </p>
          <h1 className="mt-2 font-heading text-[2rem] font-medium leading-[1.06] tracking-[-0.02em] text-foreground">
            {work.title}
          </h1>
          {work.subtitle && (
            <p className="mt-1.5 text-base text-muted-foreground">{work.subtitle}</p>
          )}
          {work.description && (
            <p className="mt-4 text-[15px] leading-[1.68] text-muted-foreground">
              {work.description}
            </p>
          )}

          {(work.behanceUrl || work.contraUrl) && (
            <div className="mt-4 flex flex-wrap items-center gap-5 text-sm">
              {work.behanceUrl && (
                <a
                  href={work.behanceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-foreground transition-colors hover:text-primary"
                >
                  <span>View on Behance</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
              {work.contraUrl && (
                <a
                  href={work.contraUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <span>Contra</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          )}

          <dl className="mt-6 grid grid-cols-2 gap-4 border-y border-rule py-4">
            <div>
              <dt className="font-label text-[10px] text-muted-foreground">Category</dt>
              <dd className="mt-1 text-sm font-medium text-foreground">{work.category}</dd>
            </div>
            {work.client && (
              <div>
                <dt className="font-label text-[10px] text-muted-foreground">Context</dt>
                <dd className="mt-1 text-sm font-medium text-foreground">{work.client}</dd>
              </div>
            )}
            {work.year && (
              <div>
                <dt className="font-label text-[10px] text-muted-foreground">Year</dt>
                <dd className="mt-1 text-sm font-medium text-foreground">{work.year}</dd>
              </div>
            )}
            {work.medium && (
              <div>
                <dt className="font-label text-[10px] text-muted-foreground">Tools</dt>
                <dd className="mt-1 text-sm font-medium text-foreground">{work.medium}</dd>
              </div>
            )}
          </dl>

          {work.story && (
            <div className="mt-7">
              <p className="font-label text-primary">Creative Process</p>
              <h2 className="mt-1.5 font-heading text-2xl font-medium text-foreground">
                Concept &amp; execution
              </h2>
              <p className="mt-3 text-[15px] leading-[1.7] text-muted-foreground">{work.story}</p>
            </div>
          )}
        </section>

        {/* Legacy gallery plates on mobile when contentBlocks is empty */}
        {!hasBlocks && gallerySlides.length > 0 && (
          <section className="mt-8 space-y-5">
            {gallerySlides.map((slideUrl, i) => (
              <figure key={slideUrl} className="space-y-2">
                <button
                  type="button"
                  onClick={() => setLightboxIndex(i)}
                  className="block w-full overflow-hidden bg-surface focus-visible:outline-2 focus-visible:outline-primary"
                  aria-label={`Open ${work.title} plate ${i + 1} full screen`}
                >
                  <img
                    src={slideUrl}
                    alt={`${work.title} — plate ${i + 1}`}
                    loading="lazy"
                    decoding="async"
                    className="block h-auto w-full object-contain"
                  />
                </button>
                <figcaption className="flex items-center justify-between px-5 text-xs text-muted-foreground">
                  <span className="font-label text-[10px]">
                    Plate {String(i + 1).padStart(2, "0")} /{" "}
                    {String(gallerySlides.length).padStart(2, "0")}
                  </span>
                  <span>{work.title}</span>
                </figcaption>
              </figure>
            ))}
          </section>
        )}

        {!previewMode && (
          <div className="px-5">
            <ProjectNavigation prevWork={prevWork} nextWork={nextWork} />
          </div>
        )}
      </div>

      {/* Desktop & Tablet (>= 768px) Layout — Unchanged */}
      <div className="hidden md:block">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-rule pb-4">
        <Link
          to={backTarget}
          className="group inline-flex items-center gap-2.5 rounded-full border border-foreground/30 bg-transparent px-7 py-2.5 text-[15px] font-medium tracking-[-0.01em] text-foreground transition-all duration-300 ease-out hover:border-foreground/65 hover:bg-surface"
        >
          <ArrowLeft
            className="h-4 w-4 transition-transform duration-300 ease-out group-hover:-translate-x-1"
            aria-hidden="true"
          />
          <span>{backTarget === "/work" ? "Back to Archive" : "Back to Home"}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-5 text-sm">
          {work.behanceUrl && (
            <a
              href={work.behanceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-foreground transition-colors hover:text-primary"
            >
              <span>View on Behance</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
          {work.contraUrl && (
            <a
              href={work.contraUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              <span>Contra</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      {/* Header */}
      <header className="mt-8 grid gap-7 md:mt-10 md:grid-cols-12 md:gap-10">
        <div className="md:col-span-7">
          <p className="font-label text-muted-foreground">
            <span className="text-primary">{String(idx + 1).padStart(2, "0")}</span> /{" "}
            {work.category}
            {work.year ? ` · ${work.year}` : ""}
          </p>
          <h1 className="mt-2 font-heading text-[clamp(2.35rem,5vw,4.25rem)] font-medium leading-[1.03] text-foreground">
            {work.title}
          </h1>
          {work.subtitle && (
            <p className="mt-1.5 text-lg text-muted-foreground sm:text-xl">{work.subtitle}</p>
          )}
        </div>

        <div className="flex flex-col justify-end md:col-span-5">
          {work.description && (
            <p className="text-[15px] leading-[1.68] text-muted-foreground md:text-base">
              {work.description}
            </p>
          )}
        </div>
      </header>

      {/* Metadata Strip */}
      <dl className="mt-8 grid grid-cols-2 gap-5 border-y border-rule py-5 sm:grid-cols-4 sm:gap-6">
        <div>
          <dt className="font-label text-[10px] text-muted-foreground">Category</dt>
          <dd className="mt-1.5 text-sm font-medium text-foreground">{work.category}</dd>
        </div>
        {work.client && (
          <div>
            <dt className="font-label text-[10px] text-muted-foreground">Context</dt>
            <dd className="mt-1.5 text-sm font-medium text-foreground">{work.client}</dd>
          </div>
        )}
        {work.year && (
          <div>
            <dt className="font-label text-[10px] text-muted-foreground">Year</dt>
            <dd className="mt-1.5 text-sm font-medium text-foreground">{work.year}</dd>
          </div>
        )}
        {work.medium && (
          <div>
            <dt className="font-label text-[10px] text-muted-foreground">Tools</dt>
            <dd className="mt-1.5 text-sm font-medium text-foreground">{work.medium}</dd>
          </div>
        )}
      </dl>

      {/* Authentic Process & Story */}
      {work.story && (
        <section className="mt-9 grid gap-5 md:mt-11 md:grid-cols-12 md:gap-10">
          <div className="md:col-span-4">
            <Reveal>
              <p className="font-label text-primary">Creative Process</p>
              <h2 className="mt-1.5 font-heading text-2xl font-medium text-foreground sm:text-3xl">
                Concept &amp; execution
              </h2>
            </Reveal>
          </div>
          <div className="md:col-span-8">
            <Reveal delay={80}>
              <p className="max-w-3xl text-[15px] leading-[1.7] text-muted-foreground md:text-base">
                {work.story}
              </p>
            </Reveal>
          </div>
        </section>
      )}

      {/* Ordered Content Blocks (Behance-style) or Legacy Multi-plate Gallery */}
      {hasBlocks ? (
        <section
          className={
            work.story
              ? "mt-10 border-t border-rule pt-10 md:mt-12 md:pt-12"
              : "mt-8 md:mt-10"
          }
        >
          <div
            className={`overflow-hidden rounded-[16px] sm:rounded-[20px] ${
              contentStyles.imageBackground === "dark"
                ? "bg-[#0d0d0d]"
                : contentStyles.imageBackground === "surface"
                  ? "bg-surface"
                  : ""
            }`}
          >
            {contentBlocks.map((block: ContentBlock, blockIdx: number) => {
              const prevBlock = blockIdx > 0 ? contentBlocks[blockIdx - 1] : null;
              const isImagePair =
                (prevBlock?.type === "image" || prevBlock?.type === "gif") &&
                (block.type === "image" || block.type === "gif");
              const isEmbedAdjacent =
                (prevBlock?.type === "embed" || block.type === "embed") &&
                (prevBlock?.type === "image" || prevBlock?.type === "gif" || prevBlock?.type === "embed") &&
                (block.type === "image" || block.type === "gif" || block.type === "embed");
              const topMarginPx =
                blockIdx === 0
                  ? 0
                  : isImagePair
                    ? contentStyles.imageSpacing
                    : isEmbedAdjacent
                      ? contentStyles.embedGap === "default"
                        ? 32
                        : 0
                      : 32;

              if ((block.type === "image" || block.type === "gif") && block.imageUrl) {
                const imgIdx = allImages.indexOf(block.imageUrl);
                const imgMaxWidthClass = "w-full";
                const sidePadPx =
                  block.imageLayout === "padded" ? (block.horizontalPadding ?? 48) : 0;
                return (
                  <Reveal key={block.id} delay={(blockIdx % 2) * 40}>
                    <figure
                      style={{
                        marginTop: `${topMarginPx}px`,
                        ...(sidePadPx > 0
                          ? {
                              paddingLeft: `min(${sidePadPx}px, 8vw)`,
                              paddingRight: `min(${sidePadPx}px, 8vw)`,
                            }
                          : undefined),
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setLightboxIndex(imgIdx >= 0 ? imgIdx : 0)}
                        className="group block w-full cursor-zoom-in overflow-hidden focus-visible:outline-2 focus-visible:outline-primary"
                        aria-label={`Open ${work.title} image full screen`}
                      >
                        <img
                          src={block.imageUrl}
                          alt={block.caption || `${work.title} — ${work.category} plate ${blockIdx + 1}`}
                          loading="lazy"
                          className={`block ${imgMaxWidthClass} h-auto object-contain`}
                        />
                      </button>
                      {block.caption && (
                        <figcaption className="mt-3 text-xs text-muted-foreground">
                          {block.caption}
                        </figcaption>
                      )}
                    </figure>
                  </Reveal>
                );
              }

              if (block.type === "text" && block.textHtml) {
                const safeHtml = sanitizeRichTextHtml(block.textHtml);
                const variantClass =
                  block.textVariant === "heading"
                    ? "font-heading text-2xl font-medium text-foreground sm:text-3xl md:text-4xl"
                    : block.textVariant === "subheading"
                      ? "font-heading text-xl font-medium text-foreground sm:text-2xl"
                      : "text-base leading-[1.78] text-muted-foreground";
                return (
                  <Reveal key={block.id} delay={40}>
                    <div
                      style={{
                        marginTop: `${topMarginPx}px`,
                        textAlign: block.textAlign ?? "left",
                        color: block.textColor || undefined,
                      }}
                      className={`mx-auto max-w-[920px] [&_a]:underline [&_a]:underline-offset-4 hover:[&_a]:text-primary [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 ${variantClass}`}
                      dangerouslySetInnerHTML={{ __html: safeHtml }}
                    />
                  </Reveal>
                );
              }

              if (block.type === "photo_grid" && (block.gridImages?.length ?? 0) > 0) {
                const colsClass =
                  block.gridColumns === 3
                    ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
                    : "grid-cols-1 sm:grid-cols-2";
                return (
                  <Reveal key={block.id} delay={50}>
                    <div
                      style={{ marginTop: `${topMarginPx}px` }}
                      className={`grid gap-4 md:gap-5 ${colsClass}`}
                    >
                      {(block.gridImages ?? []).map((url, gIdx) => {
                        const imgIdx = allImages.indexOf(url);
                        return (
                          <button
                            key={`${block.id}-${gIdx}`}
                            type="button"
                            onClick={() => setLightboxIndex(imgIdx >= 0 ? imgIdx : 0)}
                            className="group block overflow-hidden rounded-[14px] bg-surface focus-visible:outline-2 focus-visible:outline-primary sm:rounded-[18px]"
                            aria-label={`Open ${work.title} grid image ${gIdx + 1}`}
                          >
                            <img
                              src={url}
                              alt={`${work.title} — grid ${gIdx + 1}`}
                              loading="lazy"
                              className="aspect-[4/3] w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </Reveal>
                );
              }

              if (
                (block.type === "media" ||
                  block.type === "embed" ||
                  block.type === "prototype" ||
                  block.type === "three_d") &&
                block.embedUrl
              ) {
                const resolved = resolveEmbedTarget(block.embedUrl, block.type);
                if (resolved.kind === "invalid") return null;
                return (
                  <Reveal key={block.id} delay={50}>
                    <figure
                      style={{ marginTop: `${topMarginPx}px` }}
                      className="w-full"
                    >
                      {resolved.kind === "video" && (
                        <video
                          src={resolved.src}
                          controls
                          className="aspect-video w-full bg-black"
                        />
                      )}
                      {resolved.kind === "audio" && (
                        <div className="border border-rule bg-surface p-4">
                          <audio src={resolved.src} controls className="w-full" />
                        </div>
                      )}
                      {resolved.kind === "iframe" && (
                        <LazyEmbedFrame
                          src={resolved.src}
                          title={block.title || `${work.title} ${block.type}`}
                          allow={block.embedAllow}
                          referrerPolicy={block.embedReferrerPolicy}
                          aspectRatio={
                            block.type === "embed" && block.embedAspectRatio
                              ? block.embedAspectRatio
                              : undefined
                          }
                          bordered={block.type !== "embed"}
                        />
                      )}
                      {(block.type === "embed" ? block.caption : block.title) && (
                        <figcaption className="mt-2 text-xs text-muted-foreground">
                          {block.type === "embed" ? block.caption : block.title}
                        </figcaption>
                      )}
                    </figure>
                  </Reveal>
                );
              }

              return null;
            })}
          </div>
        </section>
      ) : (
        gallerySlides.length > 0 && (
          <section
            className={
              work.story
                ? "mt-10 border-t border-rule pt-10 md:mt-12 md:pt-12"
                : "mt-8 md:mt-10"
            }
          >
            <div className="mb-6 flex flex-wrap items-baseline justify-between gap-4">
              <div>
                <p className="font-label text-primary">Project Plates</p>
                <h2 className="mt-1 font-heading text-2xl font-medium text-foreground sm:text-3xl">
                  Full presentation
                </h2>
              </div>
              <span className="font-label text-[10px] text-muted-foreground">
                {String(gallerySlides.length).padStart(2, "0")} plates · Click to expand
              </span>
            </div>

            <div className="space-y-6 md:space-y-8">
              {gallerySlides.map((slideUrl, i) => (
                <Reveal key={slideUrl} delay={(i % 2) * 60}>
                  <figure className="space-y-2.5">
                    <div className="overflow-hidden rounded-[16px] bg-surface sm:rounded-[20px]">
                      <button
                        type="button"
                        onClick={() => setLightboxIndex(i)}
                        className="group block w-full cursor-zoom-in overflow-hidden focus-visible:outline-2 focus-visible:outline-primary"
                        aria-label={`Open ${work.title} plate ${i + 1} full screen`}
                      >
                        <img
                          src={slideUrl}
                          alt={`${work.title} — plate ${i + 1}`}
                          loading="lazy"
                          className="block h-auto w-full object-contain transition-transform duration-500 ease-out group-hover:scale-[1.008]"
                        />
                      </button>
                    </div>
                    <figcaption className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-label text-[10px]">
                        Plate {String(i + 1).padStart(2, "0")} /{" "}
                        {String(gallerySlides.length).padStart(2, "0")}
                      </span>
                      <span>{work.title}</span>
                    </figcaption>
                  </figure>
                </Reveal>
              ))}
            </div>
          </section>
        )
      )}

      {!previewMode && <ProjectNavigation prevWork={prevWork} nextWork={nextWork} />}
      </div>

      {/* Lightbox (portaled to body so it sits above SiteNav and FloatingDock) */}
      {lightboxIndex !== null &&
        allImages[lightboxIndex] &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${work.title} image viewer`}
            onClick={() => setLightboxIndex(null)}
            className="fixed inset-0 z-[100] flex flex-col bg-black/95 p-4 text-white backdrop-blur-xs md:p-8"
          >
            <div
              className="flex items-center justify-between gap-4"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="font-label text-[11px] text-white/75">
                {work.title} — {String(lightboxIndex + 1).padStart(2, "0")} /{" "}
                {String(allImages.length).padStart(2, "0")}
              </span>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close image viewer"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>

            <div
              className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden py-4"
              onWheel={(e) => {
                e.preventDefault();
                const delta = e.deltaY < 0 ? 0.25 : -0.25;
                setZoom((z) => {
                  const next = Math.min(5, Math.max(1, Number((z + delta).toFixed(2))));
                  if (next === 1) setPan({ x: 0, y: 0 });
                  return next;
                });
              }}
            >
              {allImages.length > 1 && (
                <button
                  type="button"
                  aria-label="Previous image"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIndex((prev) =>
                      prev === null ? null : (prev - 1 + allImages.length) % allImages.length,
                    );
                  }}
                  className="absolute left-2 z-20 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}

              <img
                src={allImages[lightboxIndex]}
                alt={`${work.title} — fullscreen view ${lightboxIndex + 1}`}
                draggable={false}
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (zoom > 1) {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  } else {
                    setZoom(2.2);
                  }
                }}
                onPointerDown={(e) => {
                  if (zoom <= 1 && !dragMode) return;
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setIsDragging(true);
                  dragStartRef.current = {
                    x: e.clientX,
                    y: e.clientY,
                    panX: pan.x,
                    panY: pan.y,
                  };
                }}
                onPointerMove={(e) => {
                  if (!isDragging || !dragStartRef.current) return;
                  e.stopPropagation();
                  const dx = e.clientX - dragStartRef.current.x;
                  const dy = e.clientY - dragStartRef.current.y;
                  setPan({
                    x: dragStartRef.current.panX + dx,
                    y: dragStartRef.current.panY + dy,
                  });
                }}
                onPointerUp={(e) => {
                  if (!isDragging) return;
                  e.stopPropagation();
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                  setIsDragging(false);
                  dragStartRef.current = null;
                }}
                onPointerCancel={() => {
                  setIsDragging(false);
                  dragStartRef.current = null;
                }}
                style={{
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                  transition: isDragging ? "none" : "transform 160ms ease-out",
                  touchAction: zoom > 1 || dragMode ? "none" : "auto",
                }}
                className={`max-h-full max-w-full select-none object-contain ${
                  zoom > 1 || dragMode
                    ? isDragging
                      ? "cursor-grabbing"
                      : "cursor-grab"
                    : "cursor-zoom-in"
                }`}
              />

              {allImages.length > 1 && (
                <button
                  type="button"
                  aria-label="Next image"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIndex((prev) =>
                      prev === null ? null : (prev + 1) % allImages.length,
                    );
                  }}
                  className="absolute right-2 z-20 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}

              {/* Right-side Zoom & Drag Controls */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute bottom-3 right-3 z-20 flex flex-col items-center gap-1.5 rounded-2xl border border-white/15 bg-black/75 p-1.5 text-white shadow-xl backdrop-blur-md sm:bottom-5 sm:right-5"
              >
                <button
                  type="button"
                  aria-label="Zoom in"
                  title="Zoom in (+)"
                  disabled={zoom >= 5}
                  onClick={() => setZoom((z) => Math.min(5, Number((z + 0.5).toFixed(2))))}
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ZoomIn className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  aria-label="Reset zoom"
                  title="Reset zoom (0)"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                    setDragMode(false);
                  }}
                  className="inline-flex h-7 w-9 cursor-pointer items-center justify-center rounded-lg text-[11px] font-medium tabular-nums text-white/80 transition hover:bg-white/15 hover:text-white"
                >
                  {Math.round(zoom * 100)}%
                </button>

                <button
                  type="button"
                  aria-label="Zoom out"
                  title="Zoom out (-)"
                  disabled={zoom <= 1}
                  onClick={() =>
                    setZoom((z) => {
                      const next = Math.max(1, Number((z - 0.5).toFixed(2)));
                      if (next === 1) {
                        setPan({ x: 0, y: 0 });
                        setDragMode(false);
                      }
                      return next;
                    })
                  }
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ZoomOut className="h-4 w-4" aria-hidden="true" />
                </button>

                <span className="h-px w-6 bg-white/15" aria-hidden="true" />

                <button
                  type="button"
                  aria-label="Toggle drag and move"
                  aria-pressed={dragMode || zoom > 1}
                  title="Drag / Move image"
                  onClick={() => {
                    if (dragMode) {
                      setDragMode(false);
                    } else {
                      setDragMode(true);
                      if (zoom <= 1) setZoom(1.8);
                    }
                  }}
                  className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition ${
                    dragMode || zoom > 1
                      ? "bg-white text-black"
                      : "text-white hover:bg-white/15"
                  }`}
                >
                  <Move className="h-4 w-4" aria-hidden="true" />
                </button>

                {(zoom > 1 || pan.x !== 0 || pan.y !== 0) && (
                  <button
                    type="button"
                    aria-label="Reset view"
                    title="Reset position"
                    onClick={() => {
                      setZoom(1);
                      setPan({ x: 0, y: 0 });
                      setDragMode(false);
                    }}
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-white/80 transition hover:bg-white/15 hover:text-white"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </main>
  );
}
