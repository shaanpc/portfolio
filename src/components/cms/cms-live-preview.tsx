import { ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { getCoverImageStyle, type Work } from "@/lib/works";

interface CmsLivePreviewProps {
  work: Work;
  projectNumber: string;
}

export function CmsLivePreview({ work, projectNumber }: CmsLivePreviewProps) {
  const [mode, setMode] = useState<"card" | "detail">("card");

  const tags: string[] = [work.category];
  if (work.medium) {
    for (const part of work.medium.split("·")) {
      const cleaned = part.trim();
      if (cleaned && !tags.includes(cleaned)) tags.push(cleaned);
    }
  }
  const visibleTags = tags.slice(0, 3);

  const previewThumbs =
    work.previewImages && work.previewImages.length > 0
      ? work.previewImages.slice(0, 3)
      : (work.gallery ?? []).slice(0, 3);

  const detailGallery =
    work.gallery && work.gallery.length > 0 ? work.gallery : work.previewImages ?? [];

  return (
    <div className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-neutral-950">Live Portfolio Preview</h3>
          <p className="mt-0.5 text-xs text-neutral-500">
            Matches the public Home card and Project Detail page.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-neutral-200 bg-neutral-100 p-0.5">
          <button
            type="button"
            onClick={() => setMode("card")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
              mode === "card" ? "bg-white text-neutral-950 shadow-xs" : "text-neutral-600"
            }`}
          >
            Home Card
          </button>
          <button
            type="button"
            onClick={() => setMode("detail")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
              mode === "detail" ? "bg-white text-neutral-950 shadow-xs" : "text-neutral-600"
            }`}
          >
            Detail Page
          </button>
        </div>
      </div>

      {mode === "card" ? (
        <div className="overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#191917] shadow-[0_24px_60px_-20px_rgba(17,17,17,0.3)] md:grid md:h-[460px] md:grid-cols-12">
          {/* Left Cover Image */}
          <div className="h-[220px] overflow-hidden bg-[#242421] md:col-span-6 md:h-full">
            {work.imageSrc ? (
              <img
                src={work.imageSrc}
                alt={work.title}
                style={getCoverImageStyle(work.coverPosition)}
                className="h-full w-full"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-neutral-400">
                No cover image
              </div>
            )}
          </div>

          {/* Right Dark Charcoal Panel */}
          <div className="flex flex-col justify-between bg-[#191917] p-6 md:col-span-6 md:h-full md:p-8">
            <div>
              <div className="flex flex-wrap items-center gap-2 font-label text-[11px] tracking-[0.09em]">
                <span className="text-[#d96243]">{projectNumber}</span>
                <span className="text-white/25">/</span>
                <span className="text-[#a4a29a]">{work.category}</span>
                {work.year && (
                  <>
                    <span className="text-white/25">·</span>
                    <span className="text-[#7f7d76]">{work.year}</span>
                  </>
                )}
              </div>

              <h4 className="mt-2.5 font-heading text-xl font-medium leading-[1.16] tracking-[-0.02em] text-[#f7f5f0] sm:text-2xl">
                {work.title || "Untitled Project"}
              </h4>
              {work.subtitle && <p className="mt-1 text-xs text-[#a4a29a]">{work.subtitle}</p>}

              {work.description && (
                <p className="mt-3 line-clamp-3 text-[13px] leading-[1.6] text-[#c7c5be]">
                  {work.description}
                </p>
              )}

              {previewThumbs.length > 0 && (
                <div className="mt-4 grid grid-cols-3 gap-2">
                  {previewThumbs.map((src, i) => (
                    <div
                      key={`${src}-${i}`}
                      className="aspect-[16/10] overflow-hidden rounded-lg border border-white/10 bg-[#242421]"
                    >
                      <img src={src} alt="" className="h-full w-full object-cover" />
                    </div>
                  ))}
                </div>
              )}

              {visibleTags.length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-1.5">
                  {visibleTags.map((tag) => (
                    <li
                      key={tag}
                      className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-label text-[10px] tracking-[0.06em] text-[#b5b3ac]"
                    >
                      {tag}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3.5">
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#e06a4b]">
                <span>View Project</span>
                <ArrowUpRight className="h-4 w-4" />
              </span>
              {work.behanceUrl && (
                <span className="inline-flex items-center gap-1 text-xs text-[#9b9991]">
                  <span>Behance</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6 rounded-2xl border border-neutral-200 bg-white p-6">
          <div className="grid gap-6 md:grid-cols-12 md:items-end">
            <div className="md:col-span-8">
              <p className="font-label text-[11px] text-[#c4492b]">
                {projectNumber} · {work.category}
              </p>
              <h4 className="mt-2 font-heading text-3xl font-medium tracking-[-0.025em] text-neutral-950">
                {work.title || "Untitled Project"}
              </h4>
              {work.subtitle && (
                <p className="mt-1 text-sm text-neutral-500">{work.subtitle}</p>
              )}
            </div>
            {work.description && (
              <p className="text-xs leading-relaxed text-neutral-600 md:col-span-4">
                {work.description}
              </p>
            )}
          </div>

          {work.imageSrc && (
            <div className="overflow-hidden rounded-xl bg-neutral-100">
              <img
                src={work.imageSrc}
                alt={work.title}
                className="mx-auto max-h-[340px] w-full object-contain"
              />
            </div>
          )}

          {work.story && (
            <div className="border-t border-neutral-200 pt-4">
              <p className="font-label text-[10px] text-neutral-500">Project Story</p>
              <p className="mt-2 text-sm leading-relaxed text-neutral-700">{work.story}</p>
            </div>
          )}

          {detailGallery.length > 0 && (
            <div className="grid gap-3 border-t border-neutral-200 pt-4 sm:grid-cols-2">
              {detailGallery.map((src, i) => (
                <div key={`${src}-${i}`} className="overflow-hidden rounded-lg bg-neutral-100">
                  <img src={src} alt="" className="w-full object-cover" />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
