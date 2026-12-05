import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  DEFAULT_PROJECT_STYLES,
  extractGalleryFromBlocks,
  resolveEmbedTarget,
  sanitizeRichTextHtml,
  type ContentBlock,
  type Work,
} from "@/lib/works";
import { ProjectNavigation } from "./project-navigation";
import { Reveal } from "./scroll-reveal";

interface ProjectDetailProps {
  works: Work[];
  projectSlug: string;
  previewMode?: boolean;
}

export function ProjectDetail({ works, projectSlug, previewMode = false }: ProjectDetailProps) {
  const idx = works.findIndex((w) => w.id === projectSlug);
  const work = idx >= 0 ? works[idx] : undefined;

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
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

  return (
    <main className="mx-auto w-full max-w-[1360px] px-4 pb-18 pt-6 sm:px-6 md:px-12 md:pb-24 md:pt-8 lg:px-16 2xl:max-w-[1680px]">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-rule pb-4">
        <Link
          to="/"
          className="group inline-flex items-center gap-2.5 rounded-full border border-foreground/30 bg-transparent px-7 py-2.5 text-[15px] font-medium tracking-[-0.01em] text-foreground transition-all duration-300 ease-out hover:border-foreground/65 hover:bg-surface"
        >
          <ArrowLeft
            className="h-4 w-4 transition-transform duration-300 ease-out group-hover:-translate-x-1"
            aria-hidden="true"
          />
          <span>Back to Home</span>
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
              const topMarginPx =
                blockIdx === 0
                  ? 0
                  : prevBlock?.type === "image" && block.type === "image"
                    ? contentStyles.imageSpacing
                    : 32;

              if (block.type === "image" && block.imageUrl) {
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
                          alt={block.caption || `${work.title} — image ${blockIdx + 1}`}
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
                      className="w-full space-y-2.5"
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
                        <div className="overflow-hidden border border-rule bg-surface">
                          <iframe
                            src={resolved.src}
                            title={block.title || `${work.title} ${block.type}`}
                            loading="lazy"
                            sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
                            allowFullScreen
                            className="aspect-video w-full border-0"
                          />
                        </div>
                      )}
                      {block.title && (
                        <figcaption className="text-xs text-muted-foreground">
                          {block.title}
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

            <div className="relative flex min-h-0 flex-1 items-center justify-center py-4">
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
                  className="absolute left-2 z-10 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}

              <img
                src={allImages[lightboxIndex]}
                alt={`${work.title} — fullscreen view ${lightboxIndex + 1}`}
                onClick={(e) => e.stopPropagation()}
                className="max-h-full max-w-full object-contain"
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
                  className="absolute right-2 z-10 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}
            </div>
          </div>,
          document.body,
        )}
    </main>
  );
}
