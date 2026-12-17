import { Check, Crop, GripHorizontal, Minus, Plus, RotateCcw, ThumbsUp, Upload, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { WorksCoverCard } from "@/components/site/selected-work";
import { deleteCmsStorageFile, uploadCmsImage } from "@/lib/cms";
import {
  DEFAULT_COVER_POSITION,
  type CoverPosition,
  type Work,
} from "@/lib/works";

interface CoverImageEditorProps {
  work: Work;
  imageSrc: string;
  position: CoverPosition;
  onImageChange: (url: string) => void;
  onPositionChange: (pos: CoverPosition) => void;
  onTitleChange?: (title: string) => void;
  onSubtitleChange?: (subtitle: string) => void;
}

const CARD_ASPECT = 16 / 11;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 3.0;
const ZOOM_STOPS = [0.25, 0.35, 0.5, 0.65, 0.75, 0.85, 1.0, 1.25, 1.5, 2.0, 3.0];

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function clampOrdered(v: number, a: number, b: number) {
  return clamp(v, Math.min(a, b), Math.max(a, b));
}

export function CoverImageEditor({
  work,
  imageSrc,
  position,
  onImageChange,
  onPositionChange,
  onTitleChange,
  onSubtitleChange,
}: CoverImageEditorProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const dragModeRef = useRef<{
    mode: "image" | "frame";
    clientX: number;
    clientY: number;
    startImgX: number;
    startImgY: number;
    startFrameX: number;
    startFrameY: number;
  } | null>(null);
  const pinchRef = useRef<{ dist: number; startZoom: number } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [activeDrag, setActiveDrag] = useState<"image" | "frame" | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<{ w: number; h: number } | null>(null);

  // Stage geometry for dual image + crop-frame dragging
  const [zoom, setZoom] = useState(position.zoom || 1);
  const [baseSize, setBaseSize] = useState<{ w: number; h: number }>({ w: 420, h: 420 });
  const [frameSize, setFrameSize] = useState<{ w: number; h: number }>({ w: 300, h: 307 });
  const [imgPos, setImgPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [framePos, setFramePos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    setDimensions(null);
  }, [imageSrc]);

  // Compute initial base image size, fixed crop frame size, and restore saved {x, y, zoom}
  const initModalGeometry = useCallback(
    (posToRestore: CoverPosition) => {
      const stage = stageRef.current;
      if (!stage) return;
      const stageW = Math.max(stage.clientWidth - 48, 240);
      const stageH = Math.max(stage.clientHeight - 48, 240);
      const natW = dimensions?.w || 900;
      const natH = dimensions?.h || 900;
      const natAspect = natW / natH;

      let bw = stageW;
      let bh = bw / natAspect;
      if (bh > stageH) {
        bh = stageH;
        bw = bh * natAspect;
      }

      // Crop frame fits comfortably inside the unzoomed image with exact Works card aspect ratio
      let fw = bw * 0.84;
      let fh = fw / CARD_ASPECT;
      if (fh > bh * 0.88) {
        fh = bh * 0.88;
        fw = fh * CARD_ASPECT;
      }

      const z = clamp(posToRestore.zoom || 1, MIN_ZOOM, MAX_ZOOM);
      const imgW = bw * z;
      const imgH = bh * z;
      const centeredImgX = (stage.clientWidth - imgW) / 2;
      const centeredImgY = (stage.clientHeight - imgH) / 2;

      const slackX = Math.max(imgW - fw, 0);
      const slackY = Math.max(imgH - fh, 0);

      setBaseSize({ w: bw, h: bh });
      setFrameSize({ w: fw, h: fh });
      setZoom(z);
      setImgPos({ x: centeredImgX, y: centeredImgY });
      setFramePos({
        x: centeredImgX + (posToRestore.x / 100) * slackX,
        y: centeredImgY + (posToRestore.y / 100) * slackY,
      });
    },
    [dimensions],
  );

  useEffect(() => {
    if (!modalOpen) return;
    const raf = window.requestAnimationFrame(() => initModalGeometry(position));
    return () => window.cancelAnimationFrame(raf);
  }, [modalOpen, position, initModalGeometry]);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file (PNG, JPG, WebP).");
      return;
    }
    setError(null);
    setUploading(true);
    setProgress(10);
    try {
      const previousUrl = imageSrc;
      const url = await uploadCmsImage(file, setProgress, "projects/covers");
      onImageChange(url);
      onPositionChange({ ...DEFAULT_COVER_POSITION });
      setModalOpen(true);
      if (previousUrl && previousUrl !== url) {
        void deleteCmsStorageFile(previousUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      setTimeout(() => setProgress(0), 400);
    }
  }

  function applyZoom(nextZoomRaw: number) {
    const nextZoom = Number(clamp(nextZoomRaw, MIN_ZOOM, MAX_ZOOM).toFixed(2));
    const prevZoom = zoom;
    if (nextZoom === prevZoom) return;

    // Keep crop frame center anchored while zooming the image
    const frameCenterX = framePos.x + frameSize.w / 2;
    const frameCenterY = framePos.y + frameSize.h / 2;
    const ratio = nextZoom / prevZoom;

    const nextImgW = baseSize.w * nextZoom;
    const nextImgH = baseSize.h * nextZoom;
    let nextImgX = frameCenterX - (frameCenterX - imgPos.x) * ratio;
    let nextImgY = frameCenterY - (frameCenterY - imgPos.y) * ratio;

    nextImgX = clampOrdered(nextImgX, framePos.x + frameSize.w - nextImgW, framePos.x);
    nextImgY = clampOrdered(nextImgY, framePos.y + frameSize.h - nextImgH, framePos.y);

    setZoom(nextZoom);
    setImgPos({ x: nextImgX, y: nextImgY });
  }

  function stepZoom(direction: 1 | -1) {
    if (direction === 1) {
      const next = ZOOM_STOPS.find((s) => s > zoom + 0.01) ?? MAX_ZOOM;
      applyZoom(next);
    } else {
      const prev = [...ZOOM_STOPS].reverse().find((s) => s < zoom - 0.01) ?? MIN_ZOOM;
      applyZoom(prev);
    }
  }

  function startDrag(mode: "image" | "frame", e: React.PointerEvent<HTMLElement>) {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setActiveDrag(mode);
    dragModeRef.current = {
      mode,
      clientX: e.clientX,
      clientY: e.clientY,
      startImgX: imgPos.x,
      startImgY: imgPos.y,
      startFrameX: framePos.x,
      startFrameY: framePos.y,
    };
  }

  function onPointerMove(e: React.PointerEvent<HTMLElement>) {
    const drag = dragModeRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.clientX;
    const dy = e.clientY - drag.clientY;
    const imgW = baseSize.w * zoom;
    const imgH = baseSize.h * zoom;

    if (drag.mode === "image") {
      setImgPos({
        x: clampOrdered(drag.startImgX + dx, framePos.x + frameSize.w - imgW, framePos.x),
        y: clampOrdered(drag.startImgY + dy, framePos.y + frameSize.h - imgH, framePos.y),
      });
    } else {
      setFramePos({
        x: clampOrdered(drag.startFrameX + dx, imgPos.x, imgPos.x + imgW - frameSize.w),
        y: clampOrdered(drag.startFrameY + dy, imgPos.y, imgPos.y + imgH - frameSize.h),
      });
    }
  }

  function endDrag() {
    dragModeRef.current = null;
    setActiveDrag(null);
  }

  function handleWheel(e: React.WheelEvent<HTMLDivElement>) {
    e.preventDefault();
    applyZoom(zoom + (e.deltaY < 0 ? 0.1 : -0.1));
  }

  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (e.touches.length === 2) {
      dragModeRef.current = null;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = { dist: Math.hypot(dx, dy), startZoom: zoom };
    }
  }

  function handleTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    if (e.touches.length === 2 && pinchRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const ratio = Math.hypot(dx, dy) / Math.max(pinchRef.current.dist, 1);
      applyZoom(pinchRef.current.startZoom * ratio);
    }
  }

  function handleTouchEnd() {
    pinchRef.current = null;
  }

  function computeSavedPosition(): CoverPosition {
    const imgW = baseSize.w * zoom;
    const imgH = baseSize.h * zoom;
    const slackX = Math.max(imgW - frameSize.w, 0);
    const slackY = Math.max(imgH - frameSize.h, 0);
    const relX = clamp(framePos.x - imgPos.x, 0, slackX);
    const relY = clamp(framePos.y - imgPos.y, 0, slackY);

    return {
      x: slackX > 0.5 ? Math.round((relX / slackX) * 100) : 50,
      y: slackY > 0.5 ? Math.round((relY / slackY) * 100) : 50,
      zoom,
      fit: "cover",
    };
  }

  function confirmCrop() {
    onPositionChange(computeSavedPosition());
    setModalOpen(false);
  }

  const aspectText =
    dimensions && dimensions.h > 0
      ? `${dimensions.w} × ${dimensions.h}px (${(dimensions.w / dimensions.h).toFixed(2)}:1)`
      : null;

  return (
    <div className="space-y-4 border-t border-neutral-200 pt-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-neutral-950">
            A. Main Cover Image &amp; Positioning
          </h3>
          <p className="mt-0.5 text-sm text-neutral-500">
            Exact 1.9:1 Homepage Works card frame. Drag image or move the crop frame inside &ldquo;Adjust Crop&rdquo;.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {aspectText && (
            <span className="rounded-md bg-neutral-100 px-2.5 py-1 font-mono text-[11px] text-neutral-600">
              {aspectText}
            </span>
          )}
          {imageSrc && (
            <>
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-900 transition hover:bg-neutral-50"
              >
                <Crop className="h-3.5 w-3.5" />
                <span>Adjust Crop</span>
              </button>
              <button
                type="button"
                onClick={() => onPositionChange({ ...DEFAULT_COVER_POSITION })}
                title="Reset positioning"
                className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-xs font-medium text-neutral-600 transition hover:bg-neutral-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>
              {uploading ? `Uploading ${progress}%` : imageSrc ? "Replace Cover" : "Upload Cover"}
            </span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void handleFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
      </div>

      {uploading && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-100">
          <div
            className="h-full bg-neutral-950 transition-all duration-200"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      )}

      {/* Exact Homepage Works Cover Card Preview */}
      <div className="mx-auto w-full max-w-[1040px]">
        <WorksCoverCard
          work={{ ...work, imageSrc, coverPosition: position }}
          previewOnly
          onImageClick={imageSrc ? () => setModalOpen(true) : () => fileInputRef.current?.click()}
        />
        {imageSrc && (
          <img
            src={imageSrc}
            alt=""
            onLoad={(e) => {
              const img = e.currentTarget;
              setDimensions({ w: img.naturalWidth, h: img.naturalHeight });
            }}
            className="hidden"
          />
        )}
      </div>

      {/* Cover Card Fields: Title, Subtitle, Read-only Like Count */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
        <div className="sm:col-span-5">
          <label className="mb-1.5 block text-xs font-medium text-neutral-600">
            Card Title
          </label>
          <input
            type="text"
            value={work.title}
            onChange={(e) => onTitleChange?.(e.target.value)}
            placeholder="e.g. Dyson Supersonic"
            className="w-full rounded-lg border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none"
          />
        </div>
        <div className="sm:col-span-5">
          <label className="mb-1.5 block text-xs font-medium text-neutral-600">
            Card Subtitle
          </label>
          <input
            type="text"
            value={work.subtitle}
            onChange={(e) => onSubtitleChange?.(e.target.value)}
            placeholder="e.g. Social Media Campaign"
            className="w-full rounded-lg border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-medium text-neutral-600">
            Likes
          </label>
          <div className="flex h-[42px] items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 text-sm font-medium text-neutral-700">
            <ThumbsUp className="h-4 w-4 text-neutral-500" />
            <span>{work.likesCount ?? 0}</span>
          </div>
        </div>
      </div>

      {/* WhatsApp-Style Rectangular Crop Modal with Dual Drag */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Drag the image or crop frame to adjust"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs sm:p-6"
        >
          <div className="relative flex w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#151515] text-white shadow-2xl">
            {/* Modal Top Header */}
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3.5 sm:px-6">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close crop modal"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
                <h4 className="text-sm font-medium text-white sm:text-base">
                  Drag image or crop frame to adjust
                </h4>
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-white/20 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{uploading ? `${progress}%` : "Replace Image"}</span>
              </button>
            </div>

            {/* Large Interactive Stage */}
            <div
              ref={stageRef}
              onWheel={handleWheel}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              className="relative h-[62vh] min-h-[360px] max-h-[560px] w-full overflow-hidden bg-[#101010] select-none"
            >
              {/* Full Original Image Layer (draggable) */}
              <img
                src={imageSrc}
                alt="Crop workspace"
                draggable={false}
                onPointerDown={(e) => startDrag("image", e)}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                style={{
                  left: `${imgPos.x}px`,
                  top: `${imgPos.y}px`,
                  width: `${baseSize.w * zoom}px`,
                  height: `${baseSize.h * zoom}px`,
                }}
                className="absolute max-w-none cursor-grab touch-none select-none active:cursor-grabbing"
              />

              {/* Fixed-Ratio Movable Rectangular Crop Frame */}
              <div
                data-testid="crop-frame"
                style={{
                  left: `${framePos.x}px`,
                  top: `${framePos.y}px`,
                  width: `${frameSize.w}px`,
                  height: `${frameSize.h}px`,
                  boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.65)",
                }}
                className="pointer-events-none absolute z-10 border-[1.5px] border-white/90"
              >
                {/* Inner area passes pointer events to image underneath? No — allow dragging image inside! */}
                <div
                  data-testid="crop-image-area"
                  onPointerDown={(e) => startDrag("image", e)}
                  onPointerMove={onPointerMove}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className="pointer-events-auto h-full w-full cursor-grab touch-none active:cursor-grabbing"
                />

                {/* Top Frame Handle to Drag the Entire Crop Frame */}
                <div
                  data-testid="crop-frame-handle"
                  title="Drag to move crop frame"
                  onPointerDown={(e) => startDrag("frame", e)}
                  onPointerMove={onPointerMove}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className="pointer-events-auto absolute -top-3.5 left-1/2 flex h-6 w-14 -translate-x-1/2 cursor-move touch-none items-center justify-center rounded-full border border-white/30 bg-[#1f1f1f] text-white shadow-md"
                >
                  <GripHorizontal className="h-3.5 w-3.5" />
                </div>

                {/* Draggable Frame Border Edges & Corner Handles */}
                <div
                  onPointerDown={(e) => startDrag("frame", e)}
                  onPointerMove={onPointerMove}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className="pointer-events-auto absolute -inset-1.5 cursor-move touch-none border-4 border-transparent"
                  style={{ clipPath: "polygon(0 0,100% 0,100% 100%,0 100%,0 0,8px 8px,8px calc(100% - 8px),calc(100% - 8px) calc(100% - 8px),calc(100% - 8px) 8px,8px 8px)" }}
                />

                {/* Corner visual ticks */}
                <span className="pointer-events-none absolute -left-0.5 -top-0.5 h-3 w-3 border-l-2 border-t-2 border-white" />
                <span className="pointer-events-none absolute -right-0.5 -top-0.5 h-3 w-3 border-r-2 border-t-2 border-white" />
                <span className="pointer-events-none absolute -bottom-0.5 -left-0.5 h-3 w-3 border-b-2 border-l-2 border-white" />
                <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 h-3 w-3 border-b-2 border-r-2 border-white" />

                {/* Rule-of-thirds grid while dragging */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 transition-opacity duration-200 ${
                    activeDrag ? "opacity-55" : "opacity-0"
                  }`}
                >
                  <div className="border-b border-r border-white/40" />
                  <div className="border-b border-r border-white/40" />
                  <div className="border-b border-white/40" />
                  <div className="border-b border-r border-white/40" />
                  <div className="border-b border-r border-white/40" />
                  <div className="border-b border-white/40" />
                  <div className="border-r border-white/40" />
                  <div className="border-r border-white/40" />
                  <div />
                </div>
              </div>

              {/* Floating Zoom Controls (+ / -) on the right */}
              <div className="absolute right-4 top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-2 rounded-full border border-white/10 bg-[#1f1f1f]/90 p-1.5 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => stepZoom(1)}
                  disabled={zoom >= MAX_ZOOM}
                  aria-label="Zoom in"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-white transition hover:bg-white/15 disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <span className="font-mono text-[10px] text-white/80">
                  {zoom.toFixed(2).replace(/\.00$/, ".0")}x
                </span>
                <button
                  type="button"
                  onClick={() => stepZoom(-1)}
                  disabled={zoom <= MIN_ZOOM}
                  aria-label="Zoom out"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-white transition hover:bg-white/15 disabled:opacity-40"
                >
                  <Minus className="h-4 w-4" />
                </button>
              </div>

              {/* Green Circular Confirmation Button at Bottom-Right */}
              <button
                type="button"
                onClick={confirmCrop}
                aria-label="Confirm crop"
                className="absolute bottom-5 right-5 z-20 flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-[0_10px_28px_rgba(37,211,102,0.4)] transition hover:scale-105 hover:bg-[#20bd5a] active:scale-95"
              >
                <Check className="h-6 w-6 stroke-[2.5]" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
