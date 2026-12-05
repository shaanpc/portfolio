import { useState } from "react";
import { WorksCoverCard } from "@/components/site/selected-work";
import type { Work } from "@/lib/works";

interface CmsLivePreviewProps {
  work: Work;
  projectNumber: string;
}

export function CmsLivePreview({ work, projectNumber }: CmsLivePreviewProps) {
  const [mode, setMode] = useState<"card" | "detail">("card");

  const detailGallery =
    work.gallery && work.gallery.length > 0 ? work.gallery : work.previewImages ?? [];

  return (
    <div className="space-y-4 border-t border-neutral-200 pt-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-neutral-950">Live Portfolio Preview</h3>
          <p className="mt-0.5 text-sm text-neutral-500">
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
        <div className="mx-auto w-full max-w-[1040px]">
          <WorksCoverCard work={work} previewOnly />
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
