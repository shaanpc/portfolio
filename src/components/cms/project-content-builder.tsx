import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  Box,
  Code2,
  Copy,
  Film,
  GripVertical,
  Image as ImageIcon,
  Italic,
  LayoutGrid,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  Smartphone,
  Sparkles,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { deleteCmsStorageFile, uploadCmsImage, uploadCmsVideo } from "@/lib/cms";
import {
  DEFAULT_PROJECT_STYLES,
  parseEmbedCode,
  resolveEmbedTarget,
  sanitizeRichTextHtml,
  type ContentBlock,
  type ContentBlockType,
  type ProjectStyles,
} from "@/lib/works";

interface ProjectContentBuilderProps {
  blocks: ContentBlock[];
  onChange: (next: ContentBlock[]) => void;
  styles?: ProjectStyles;
  onStylesChange?: (next: ProjectStyles) => void;
  featured?: boolean;
  onFeaturedChange?: (next: boolean) => void;
  status?: "published" | "draft";
}

const BLOCK_CATALOG: {
  type: ContentBlockType;
  label: string;
  description: string;
  icon: typeof ImageIcon;
}[] = [
  { type: "image", label: "Image", description: "Full-width high-res image", icon: ImageIcon },
  { type: "gif", label: "GIF", description: "Upload .gif or paste GIF URL", icon: Sparkles },
  { type: "text", label: "Text", description: "Heading, copy, lists & links", icon: Type },
  { type: "photo_grid", label: "Photo Grid", description: "2 or 3 column gallery grid", icon: LayoutGrid },
  { type: "media", label: "Video & Audio", description: "YouTube, Vimeo or audio URL", icon: Film },
  { type: "embed", label: "Embed", description: "Trusted external iframe URL", icon: Code2 },
  { type: "prototype", label: "Prototype", description: "Figma or interactive prototype", icon: Smartphone },
  { type: "three_d", label: "3D", description: "Sketchfab or Spline 3D scene", icon: Box },
];

const TEXT_COLORS = [
  { label: "Default", value: "" },
  { label: "Charcoal", value: "#171717" },
  { label: "Muted", value: "#66645e" },
  { label: "Accent", value: "#c4492b" },
];

function createBlock(type: ContentBlockType, order: number): ContentBlock {
  const id = `blk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  switch (type) {
    case "image":
    case "gif":
      return { id, type, order, imageUrl: "", caption: "" };
    case "text":
      return {
        id,
        type,
        order,
        textVariant: "paragraph",
        textHtml: "<p>Write your project story or section notes here…</p>",
        textAlign: "left",
        textColor: "",
      };
    case "photo_grid":
      return { id, type, order, gridColumns: 2, gridImages: [] };
    case "media":
      return { id, type, order, mediaKind: "video", embedUrl: "", title: "" };
    case "embed":
    case "prototype":
    case "three_d":
      return { id, type, order, embedUrl: "", title: "" };
  }
}

function RichTextBlockEditor({
  block,
  onUpdate,
}: {
  block: ContentBlock;
  onUpdate: (patch: Partial<ContentBlock>) => void;
}) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const [linkInputOpen, setLinkInputOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");

  function exec(command: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    if (editorRef.current) {
      onUpdate({ textHtml: sanitizeRichTextHtml(editorRef.current.innerHTML) });
    }
  }

  function applyLink(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = linkUrl.trim();
    if (!trimmed) return;
    if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("mailto:")) {
      exec("createLink", trimmed);
    }
    setLinkUrl("");
    setLinkInputOpen(false);
  }

  return (
    <div className="space-y-2.5">
      {/* Formatting Toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 p-1.5">
        <select
          value={block.textVariant ?? "paragraph"}
          onChange={(e) =>
            onUpdate({
              textVariant: e.target.value as ContentBlock["textVariant"],
            })
          }
          aria-label="Text block style"
          className="rounded border border-neutral-200 bg-white px-2 py-1 text-xs font-medium text-neutral-800 outline-none focus:border-neutral-950"
        >
          <option value="heading">Heading</option>
          <option value="subheading">Subheading</option>
          <option value="paragraph">Paragraph</option>
        </select>

        <span className="mx-0.5 h-4 w-px bg-neutral-200" />

        <button
          type="button"
          onClick={() => exec("bold")}
          title="Bold"
          className="rounded p-1.5 text-neutral-700 hover:bg-neutral-200/70"
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec("italic")}
          title="Italic"
          className="rounded p-1.5 text-neutral-700 hover:bg-neutral-200/70"
        >
          <Italic className="h-3.5 w-3.5" />
        </button>

        <span className="mx-0.5 h-4 w-px bg-neutral-200" />

        <button
          type="button"
          onClick={() => onUpdate({ textAlign: "left" })}
          title="Align left"
          className={`rounded p-1.5 ${
            (block.textAlign ?? "left") === "left"
              ? "bg-neutral-950 text-white"
              : "text-neutral-700 hover:bg-neutral-200/70"
          }`}
        >
          <AlignLeft className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onUpdate({ textAlign: "center" })}
          title="Align center"
          className={`rounded p-1.5 ${
            block.textAlign === "center"
              ? "bg-neutral-950 text-white"
              : "text-neutral-700 hover:bg-neutral-200/70"
          }`}
        >
          <AlignCenter className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onUpdate({ textAlign: "right" })}
          title="Align right"
          className={`rounded p-1.5 ${
            block.textAlign === "right"
              ? "bg-neutral-950 text-white"
              : "text-neutral-700 hover:bg-neutral-200/70"
          }`}
        >
          <AlignRight className="h-3.5 w-3.5" />
        </button>

        <span className="mx-0.5 h-4 w-px bg-neutral-200" />

        <button
          type="button"
          onClick={() => exec("insertUnorderedList")}
          title="Bullet list"
          className="rounded p-1.5 text-neutral-700 hover:bg-neutral-200/70"
        >
          <List className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec("insertOrderedList")}
          title="Numbered list"
          className="rounded p-1.5 text-neutral-700 hover:bg-neutral-200/70"
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setLinkInputOpen((v) => !v)}
          title="Insert link"
          className={`rounded p-1.5 ${
            linkInputOpen ? "bg-neutral-950 text-white" : "text-neutral-700 hover:bg-neutral-200/70"
          }`}
        >
          <Link2 className="h-3.5 w-3.5" />
        </button>

        <span className="mx-0.5 h-4 w-px bg-neutral-200" />

        <div className="flex items-center gap-1 pl-0.5">
          {TEXT_COLORS.map((c) => (
            <button
              key={c.label}
              type="button"
              title={`Color: ${c.label}`}
              onClick={() => onUpdate({ textColor: c.value })}
              className={`h-4 w-4 rounded-full border ${
                (block.textColor ?? "") === c.value
                  ? "border-neutral-950 ring-1 ring-neutral-950 ring-offset-1"
                  : "border-neutral-300"
              }`}
              style={{ backgroundColor: c.value || "#e5e5e5" }}
            />
          ))}
        </div>
      </div>

      {linkInputOpen && (
        <form onSubmit={applyLink} className="flex items-center gap-2">
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://example.com"
            className="flex-1 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs outline-none focus:border-neutral-950"
          />
          <button
            type="submit"
            className="rounded-lg bg-neutral-950 px-3 py-1.5 text-xs font-medium text-white"
          >
            Apply Link
          </button>
        </form>
      )}

      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={(e) =>
          onUpdate({
            textHtml: sanitizeRichTextHtml((e.target as HTMLDivElement).innerHTML),
          })
        }
        dangerouslySetInnerHTML={{
          __html: sanitizeRichTextHtml(block.textHtml ?? ""),
        }}
        style={{
          textAlign: block.textAlign ?? "left",
          color: block.textColor || undefined,
        }}
        className={`min-h-[84px] rounded-lg border border-neutral-200 bg-white px-3.5 py-2.5 outline-none focus:border-neutral-950 [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 ${
          block.textVariant === "heading"
            ? "font-heading text-2xl font-medium"
            : block.textVariant === "subheading"
              ? "font-heading text-lg font-medium"
              : "text-sm leading-relaxed"
        }`}
      />
    </div>
  );
}

function EmbedMediaModal({
  initialValue,
  isEditing,
  onClose,
  onSubmit,
}: {
  initialValue?: string;
  isEditing: boolean;
  onClose: () => void;
  onSubmit: (patch: Partial<ContentBlock>) => void;
}) {
  const [code, setCode] = useState(initialValue ?? "");
  const [error, setError] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  function handleEmbedSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseEmbedCode(code);
    if (!parsed.ok) {
      setError(parsed.reason);
      return;
    }
    onSubmit({
      embedUrl: parsed.embedUrl,
      embedProvider: parsed.provider,
      embedAspectRatio: parsed.aspectRatio,
      embedAllow: parsed.allow,
      embedReferrerPolicy: parsed.referrerPolicy,
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="embed-media-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-neutral-200 bg-white p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="embed-media-title" className="font-heading text-lg font-semibold text-neutral-950">
              Embed Media
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-neutral-600">
              Share from Vimeo, YouTube, Adobe, GIPHY, SoundCloud, Spotify and other supported
              platforms.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Embed Media modal"
            className="rounded-lg p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-950"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleEmbedSubmit} className="mt-4 space-y-3.5">
          <label className="block">
            <span className="text-xs font-medium text-neutral-800">Paste Embed Code</span>
            <textarea
              rows={6}
              autoFocus
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (error) setError(null);
              }}
              placeholder='<div style="padding:36.46% 0 0 0;position:relative;"><iframe src="https://player.vimeo.com/video/..." ...></iframe></div>'
              className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-neutral-50/50 p-3 font-mono text-xs leading-relaxed text-neutral-900 outline-none transition focus:border-neutral-950 focus:bg-white"
            />
          </label>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {error}
            </p>
          )}

          <div>
            <button
              type="button"
              onClick={() => setHelpOpen((v) => !v)}
              className="text-xs font-medium text-neutral-600 underline underline-offset-4 hover:text-neutral-950"
            >
              Supported embeds and platforms
            </button>
            {helpOpen && (
              <div className="mt-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-[11px] leading-relaxed text-neutral-600">
                <p className="font-medium text-neutral-800">Supported Providers:</p>
                <p className="mt-0.5">
                  Vimeo, YouTube, Adobe (Behance, XD, Express, InDesign), GIPHY, SoundCloud, and
                  Spotify. Paste either the full HTML <code className="text-neutral-900">&lt;iframe&gt;</code>{" "}
                  embed snippet or a direct share URL. Any <code className="text-neutral-900">&lt;script&gt;</code>{" "}
                  tags are automatically stripped for security.
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-neutral-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-neutral-200 bg-white px-4 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800"
            >
              {isEditing ? "Update Embed" : "Embed"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function EmbedBlockPreview({
  block,
  onUpdate,
  onOpenEmbedModal,
}: {
  block: ContentBlock;
  onUpdate: (patch: Partial<ContentBlock>) => void;
  onOpenEmbedModal?: () => void;
}) {
  const blockKind = block.type as "media" | "embed" | "prototype" | "three_d";
  const resolved = block.embedUrl
    ? resolveEmbedTarget(block.embedUrl, blockKind)
    : null;

  const placeholderByType: Record<typeof blockKind, string> = {
    media: "https://www.youtube.com/watch?v=... or https://vimeo.com/... or .mp4/.mp3 URL",
    embed: "https://player.vimeo.com/video/...",
    prototype: "https://www.figma.com/proto/...",
    three_d: "https://sketchfab.com/3d-models/... or https://my.spline.design/...",
  };

  const aspectPct =
    typeof block.embedAspectRatio === "number" && block.embedAspectRatio > 0
      ? block.embedAspectRatio
      : 56.25;

  const [videoUploading, setVideoUploading] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoError, setVideoError] = useState<string | null>(null);

  async function handleVideoSelect(file: File | null) {
    if (!file) return;
    setVideoError(null);
    setVideoUploading(true);
    setVideoProgress(0);
    try {
      const url = await uploadCmsVideo(file, setVideoProgress);
      onUpdate({ embedUrl: url, mediaKind: "video" });
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : "Video upload failed");
    } finally {
      setVideoUploading(false);
    }
  }

  return (
    <div className="space-y-3">
      {block.type === "embed" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2">
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded bg-neutral-950 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
              {block.embedProvider || "Embed"}
            </span>
            <span className="text-neutral-500">
              Aspect: {aspectPct}%
            </span>
          </div>
          {onOpenEmbedModal && (
            <button
              type="button"
              onClick={onOpenEmbedModal}
              className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-800 transition hover:border-neutral-950"
            >
              <Pencil className="h-3 w-3" />
              <span>Edit Embed Code</span>
            </button>
          )}
        </div>
      )}

      {block.type === "media" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2">
          <div className="text-[11px] text-neutral-600">
            Upload MP4/WebM/MOV directly to ImageKit (max 25 MB) or paste a YouTube/Vimeo URL below.
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800">
            <Plus className="h-3.5 w-3.5" />
            <span>{videoUploading ? `Uploading ${videoProgress}%…` : "Upload Video"}</span>
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
              disabled={videoUploading}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                void handleVideoSelect(f).finally(() => {
                  e.target.value = "";
                });
              }}
              className="sr-only"
            />
          </label>
        </div>
      )}

      {videoError && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {videoError}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-[11px] font-medium text-neutral-600">
            {block.type === "media"
              ? "Video / Audio URL"
              : block.type === "prototype"
                ? "Prototype URL"
                : block.type === "three_d"
                  ? "3D Scene URL"
                  : "Embed URL"}
          </span>
          <input
            type="url"
            value={block.embedUrl ?? ""}
            onChange={(e) => onUpdate({ embedUrl: e.target.value })}
            placeholder={placeholderByType[blockKind]}
            className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-1.5 text-xs outline-none focus:border-neutral-950"
          />
        </label>
        <label className="block">
          <span className="text-[11px] font-medium text-neutral-600">
            Caption / Title (optional)
          </span>
          <input
            type="text"
            value={block.title ?? ""}
            onChange={(e) => onUpdate({ title: e.target.value })}
            placeholder="e.g. Interactive Prototype"
            className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-1.5 text-xs outline-none focus:border-neutral-950"
          />
        </label>
      </div>

      {resolved?.kind === "invalid" && block.embedUrl?.trim() && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {resolved.reason}
        </p>
      )}

      {resolved && resolved.kind === "video" && (
        <video
          src={resolved.src}
          controls
          className="aspect-video w-full rounded-lg border border-neutral-200 bg-black"
        />
      )}

      {resolved && resolved.kind === "audio" && (
        <audio src={resolved.src} controls className="w-full" />
      )}

      {resolved && resolved.kind === "iframe" && (
        <div
          style={
            block.type === "embed" && block.embedAspectRatio
              ? { paddingTop: `${aspectPct}%`, position: "relative" }
              : undefined
          }
          className="overflow-hidden rounded-lg border border-neutral-200 bg-neutral-100"
        >
          <iframe
            src={resolved.src}
            title={block.title || `${block.type} preview`}
            loading="lazy"
            allow={block.embedAllow || "autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media; web-share"}
            referrerPolicy={(block.embedReferrerPolicy as React.HTMLAttributeReferrerPolicy) || "strict-origin-when-cross-origin"}
            sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
            allowFullScreen
            className={
              block.type === "embed" && block.embedAspectRatio
                ? "absolute inset-0 h-full w-full border-0"
                : "aspect-video w-full border-0"
            }
          />
        </div>
      )}
    </div>
  );
}

function EmbedBlockCanvasItem({
  block,
  idx,
  total,
  onUpdate,
  onMove,
  onDuplicate,
  onDelete,
  onOpenEmbedModal,
  onDragStart,
  onDrop,
}: {
  block: ContentBlock;
  idx: number;
  total: number;
  onUpdate: (patch: Partial<ContentBlock>) => void;
  onMove: (dir: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onOpenEmbedModal: () => void;
  onDragStart: () => void;
  onDrop: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [captionOpen, setCaptionOpen] = useState(false);
  const [captionDraft, setCaptionDraft] = useState(block.caption ?? "");
  const [reorderActive, setReorderActive] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCaptionDraft(block.caption ?? "");
  }, [block.caption]);

  useEffect(() => {
    if (!menuOpen) return;
    function onDocPointerDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", onDocPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const resolved = block.embedUrl ? resolveEmbedTarget(block.embedUrl, "embed") : null;
  const aspectPct =
    typeof block.embedAspectRatio === "number" && block.embedAspectRatio > 0
      ? block.embedAspectRatio
      : 56.25;

  return (
    <div
      ref={containerRef}
      draggable
      onDragStart={onDragStart}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      className="group relative"
    >
      <div className="relative">
        {resolved && resolved.kind === "iframe" ? (
          <div
            style={
              block.embedAspectRatio
                ? { paddingTop: `${aspectPct}%`, position: "relative" }
                : undefined
            }
            className="w-full overflow-hidden bg-transparent"
          >
            <iframe
              src={resolved.src}
              title={block.title || `${block.embedProvider || "Embed"} preview`}
              loading="lazy"
              allow={
                block.embedAllow ||
                "autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media; web-share"
              }
              referrerPolicy={
                (block.embedReferrerPolicy as React.HTMLAttributeReferrerPolicy) ||
                "strict-origin-when-cross-origin"
              }
              sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
              allowFullScreen
              className={
                block.embedAspectRatio
                  ? "block absolute inset-0 h-full w-full border-0"
                  : "block aspect-video w-full border-0"
              }
            />
          </div>
        ) : resolved && resolved.kind === "video" ? (
          <video src={resolved.src} controls className="aspect-video w-full bg-black" />
        ) : resolved && resolved.kind === "audio" ? (
          <div className="bg-neutral-50 p-4">
            <audio src={resolved.src} controls className="w-full" />
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 border border-dashed border-neutral-300 bg-neutral-50 py-12 text-center">
            <p className="text-xs text-neutral-500">
              {resolved?.kind === "invalid" && block.embedUrl?.trim()
                ? resolved.reason
                : "No valid embed code added yet."}
            </p>
            <button
              type="button"
              onClick={onOpenEmbedModal}
              className="rounded-lg bg-neutral-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800"
            >
              Edit Embed Code
            </button>
          </div>
        )}

        {/* Behance-style blue edit pencil trigger (visible on hover/focus/open, always visible on mobile) */}
        <div
          className={`absolute left-3 top-3 z-20 transition-opacity duration-150 ${
            menuOpen || reorderActive
              ? "opacity-100"
              : "opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
          }`}
        >
          <button
            type="button"
            aria-label="Edit embed block"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#0057ff] text-white shadow-md transition hover:bg-[#0046d5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0057ff]"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="mt-1.5 w-44 rounded-lg border border-neutral-200 bg-white py-1.5 shadow-lg"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenEmbedModal();
                }}
                className="flex w-full items-center px-3.5 py-2 text-left text-xs font-medium text-neutral-800 transition hover:bg-neutral-100"
              >
                Edit Embed Code
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setReorderActive((v) => !v);
                }}
                className="flex w-full items-center px-3.5 py-2 text-left text-xs font-medium text-neutral-800 transition hover:bg-neutral-100"
              >
                Reorder Project
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setCaptionOpen(true);
                }}
                className="flex w-full items-center px-3.5 py-2 text-left text-xs font-medium text-neutral-800 transition hover:bg-neutral-100"
              >
                {block.caption ? "Edit Caption" : "Add Caption"}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onDuplicate();
                }}
                className="flex w-full items-center px-3.5 py-2 text-left text-xs font-medium text-neutral-800 transition hover:bg-neutral-100"
              >
                Duplicate Embed
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setConfirmDelete(true);
                }}
                className="flex w-full items-center px-3.5 py-2 text-left text-xs font-medium text-red-600 transition hover:bg-red-50"
              >
                Delete Embed
              </button>
            </div>
          )}
        </div>
      </div>

      {reorderActive && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#0057ff]/30 bg-[#0057ff]/5 px-3 py-2 text-xs text-neutral-800">
          <span className="flex items-center gap-1.5 font-medium">
            <GripVertical className="h-3.5 w-3.5 text-[#0057ff]" />
            Drag this embed onto another block or use arrows to reorder
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={idx === 0}
              onClick={() => onMove(-1)}
              className="rounded border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium hover:bg-neutral-50 disabled:opacity-40"
            >
              Move Up
            </button>
            <button
              type="button"
              disabled={idx === total - 1}
              onClick={() => onMove(1)}
              className="rounded border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium hover:bg-neutral-50 disabled:opacity-40"
            >
              Move Down
            </button>
            <button
              type="button"
              onClick={() => setReorderActive(false)}
              className="rounded bg-neutral-950 px-2.5 py-1 text-[11px] font-medium text-white"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
          <span className="font-medium">Delete this embed from the project?</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="rounded border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(false);
                onDelete();
              }}
              className="rounded bg-red-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-red-700"
            >
              Delete
            </button>
          </div>
        </div>
      )}

      {captionOpen ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onUpdate({ caption: captionDraft.trim() });
            setCaptionOpen(false);
          }}
          className="mt-2 flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            autoFocus
            value={captionDraft}
            onChange={(e) => setCaptionDraft(e.target.value)}
            placeholder="Add an optional embed caption…"
            className="min-w-[200px] flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-neutral-950"
          />
          <button
            type="submit"
            className="rounded-lg bg-neutral-950 px-3 py-1.5 text-xs font-medium text-white"
          >
            Save
          </button>
          {block.caption && (
            <button
              type="button"
              onClick={() => {
                setCaptionDraft("");
                onUpdate({ caption: "" });
                setCaptionOpen(false);
              }}
              className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
            >
              Remove
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setCaptionDraft(block.caption ?? "");
              setCaptionOpen(false);
            }}
            className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700"
          >
            Cancel
          </button>
        </form>
      ) : (
        block.caption && (
          <p className="mt-2 text-center text-xs text-neutral-500">{block.caption}</p>
        )
      )}
    </div>
  );
}

function ImageBlockCanvasItem({
  block,
  idx,
  total,
  isUploading,
  isSelected,
  onSelect,
  onUpload,
  onUpdate,
  onMove,
  onDelete,
  onDragStart,
  onDrop,
}: {
  block: ContentBlock;
  idx: number;
  total: number;
  isUploading: boolean;
  isSelected: boolean;
  onSelect: () => void;
  onUpload: (file: File | null, prevUrl?: string) => void;
  onUpdate: (patch: Partial<ContentBlock>) => void;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
  onDragStart: () => void;
  onDrop: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [captionOpen, setCaptionOpen] = useState(false);
  const [captionDraft, setCaptionDraft] = useState(block.caption ?? "");
  const [reorderActive, setReorderActive] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setCaptionDraft(block.caption ?? "");
  }, [block.caption]);

  useEffect(() => {
    if (!menuOpen) return;
    function onDocPointerDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", onDocPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  if (!block.imageUrl) {
    return (
      <div
        ref={containerRef}
        draggable
        onDragStart={onDragStart}
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
        className="relative"
      >
        <button
          type="button"
          onClick={onDelete}
          aria-label="Remove empty image block"
          className="absolute right-3 top-3 rounded-full bg-white p-1.5 text-neutral-500 shadow-xs hover:text-neutral-950"
        >
          <X className="h-3.5 w-3.5" />
        </button>
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-neutral-50 px-4 py-10 text-center transition hover:border-neutral-950">
          <ImageIcon className="mb-2 h-6 w-6 text-neutral-400" />
          <span className="text-xs font-medium text-neutral-800">
            {isUploading ? "Uploading image…" : "Click to upload high-resolution image"}
          </span>
          <span className="mt-0.5 text-[11px] text-neutral-400">
            JPG, JPEG, PNG, or WebP · Max 50 MB
          </span>
          <input
            type="file"
            accept=".jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif"
            disabled={isUploading}
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              e.target.value = "";
              onUpload(f);
            }}
            className="sr-only"
          />
        </label>
      </div>
    );
  }

  const isPadded = block.imageLayout === "padded";
  const sidePadPx = isPadded ? (block.horizontalPadding ?? 48) : 0;

  return (
    <div
      ref={containerRef}
      draggable={reorderActive}
      onDragStart={onDragStart}
      onDragOver={(e) => e.preventDefault()}
      onDrop={() => {
        onDrop();
        setReorderActive(false);
      }}
      style={
        sidePadPx > 0
          ? {
              paddingLeft: `min(${sidePadPx}px, 8vw)`,
              paddingRight: `min(${sidePadPx}px, 8vw)`,
            }
          : undefined
      }
      className={`group relative transition-[padding] duration-200 ${
        reorderActive
          ? "ring-2 ring-[#0057ff] ring-offset-2"
          : isSelected
            ? "ring-1 ring-neutral-300 ring-offset-2"
            : ""
      }`}
    >
      {/* Hidden file input for Replace Image */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif"
        disabled={isUploading}
        onChange={(e) => {
          const f = e.target.files?.[0] ?? null;
          e.target.value = "";
          onUpload(f, block.imageUrl);
        }}
        className="sr-only"
      />

      <div className="relative">
        {/* Borderless image preserving original aspect ratio */}
        <img
          src={block.imageUrl}
          alt={block.caption || "Project block image"}
          onClick={() => {
            onSelect();
            setMenuOpen((v) => !v);
          }}
          className="block h-auto w-full cursor-pointer select-none"
        />

        {/* Uploading indicator */}
        {isUploading && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35 text-xs font-medium text-white">
            Uploading replacement…
          </div>
        )}

        {/* Top-right Behance-style Image Padding / Width Toggle */}
        <div
          className={`absolute right-3 top-3 z-20 transition-opacity duration-150 ${
            menuOpen || isSelected
              ? "opacity-100"
              : "opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
          }`}
        >
          <button
            type="button"
            title="Give the image some breathing room and add padding to the sides."
            aria-label={
              isPadded
                ? "Switch image to full width"
                : "Give the image some breathing room and add padding to the sides."
            }
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
              if (isPadded) {
                onUpdate({ imageLayout: "full-width" });
              } else {
                onUpdate({
                  imageLayout: "padded",
                  horizontalPadding:
                    block.horizontalPadding && block.horizontalPadding > 0
                      ? block.horizontalPadding
                      : 48,
                });
              }
            }}
            className="group/tip relative flex h-8 items-center gap-1.5 rounded-full bg-neutral-950/85 px-2.5 text-white shadow-md backdrop-blur-xs transition hover:bg-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0057ff]"
          >
            {isPadded ? (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="pointer-events-none absolute right-0 top-full mt-1.5 hidden w-56 rounded-md bg-neutral-950 px-2.5 py-1.5 text-left text-[11px] font-normal leading-snug text-white shadow-lg group-hover/tip:block">
              Give the image some breathing room and add padding to the sides.
            </span>
          </button>
        </div>

        {/* Behance-style blue edit pencil trigger (visible on hover/focus/open, always visible on mobile) */}
        <div
          className={`absolute left-3 top-3 z-20 transition-opacity duration-150 ${
            menuOpen || reorderActive
              ? "opacity-100"
              : "opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
          }`}
        >
        <button
          type="button"
          aria-label="Edit image block"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((v) => !v);
          }}
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#0057ff] text-white shadow-md transition hover:bg-[#0046d5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0057ff]"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>

        {menuOpen && (
          <div
            role="menu"
            className="mt-1.5 w-44 rounded-lg border border-neutral-200 bg-white py-1.5 shadow-lg"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                setReorderActive((v) => !v);
              }}
              className="flex w-full items-center px-3.5 py-2 text-left text-xs font-medium text-neutral-800 transition hover:bg-neutral-100"
            >
              Reorder Project
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                setCaptionOpen(true);
              }}
              className="flex w-full items-center px-3.5 py-2 text-left text-xs font-medium text-neutral-800 transition hover:bg-neutral-100"
            >
              {block.caption ? "Edit Caption" : "Add Caption"}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                fileInputRef.current?.click();
              }}
              className="flex w-full items-center px-3.5 py-2 text-left text-xs font-medium text-neutral-800 transition hover:bg-neutral-100"
            >
              Replace Image
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                setConfirmDelete(true);
              }}
              className="flex w-full items-center px-3.5 py-2 text-left text-xs font-medium text-red-600 transition hover:bg-red-50"
            >
              Delete Image
            </button>
          </div>
        )}
        </div>
      </div>

      {/* Inline Reorder controls when Reorder Project is active */}
      {reorderActive && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#0057ff]/30 bg-[#0057ff]/5 px-3 py-2 text-xs text-neutral-800">
          <span className="flex items-center gap-1.5 font-medium">
            <GripVertical className="h-3.5 w-3.5 text-[#0057ff]" />
            Drag this image onto another block or use arrows to reorder
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={idx === 0}
              onClick={() => onMove(-1)}
              className="rounded border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium hover:bg-neutral-50 disabled:opacity-40"
            >
              Move Up
            </button>
            <button
              type="button"
              disabled={idx === total - 1}
              onClick={() => onMove(1)}
              className="rounded border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium hover:bg-neutral-50 disabled:opacity-40"
            >
              Move Down
            </button>
            <button
              type="button"
              onClick={() => setReorderActive(false)}
              className="rounded bg-neutral-950 px-2.5 py-1 text-[11px] font-medium text-white"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {confirmDelete && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
          <span className="font-medium">Delete this image from the project?</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="rounded border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(false);
                onDelete();
              }}
              className="rounded bg-red-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-red-700"
            >
              Delete
            </button>
          </div>
        </div>
      )}

      {/* Caption editor */}
      {captionOpen ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onUpdate({ caption: captionDraft.trim() });
            setCaptionOpen(false);
          }}
          className="mt-2 flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            autoFocus
            value={captionDraft}
            onChange={(e) => setCaptionDraft(e.target.value)}
            placeholder="Add an optional image caption…"
            className="min-w-[200px] flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-neutral-950"
          />
          <button
            type="submit"
            className="rounded-lg bg-neutral-950 px-3 py-1.5 text-xs font-medium text-white"
          >
            Save
          </button>
          {block.caption && (
            <button
              type="button"
              onClick={() => {
                setCaptionDraft("");
                onUpdate({ caption: "" });
                setCaptionOpen(false);
              }}
              className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
            >
              Remove
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setCaptionDraft(block.caption ?? "");
              setCaptionOpen(false);
            }}
            className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700"
          >
            Cancel
          </button>
        </form>
      ) : (
        block.caption && (
          <p className="mt-2 text-xs text-neutral-500">{block.caption}</p>
        )
      )}
    </div>
  );
}

export function ProjectContentBuilder({
  blocks,
  onChange,
  styles = DEFAULT_PROJECT_STYLES,
  onStylesChange,
  featured = false,
  onFeaturedChange,
  status = "draft",
}: ProjectContentBuilderProps) {
  const [uploadingBlockId, setUploadingBlockId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<"content" | "styles" | "settings">("content");
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [embedModalState, setEmbedModalState] = useState<{
    mode: "create" | "edit";
    blockId?: string;
    initialValue?: string;
  } | null>(null);
  const dragIdRef = useRef<string | null>(null);

  const imageBlocks = blocks.filter((b) => b.type === "image" && Boolean(b.imageUrl));
  const activeImageBlock =
    imageBlocks.find((b) => b.id === selectedImageId) ?? imageBlocks[0] ?? null;

  const imageContainerClass = "w-full";
  const imageBgClass =
    styles.imageBackground === "dark"
      ? "bg-neutral-950"
      : styles.imageBackground === "surface"
        ? "bg-neutral-100"
        : "";

  function reindex(list: ContentBlock[]): ContentBlock[] {
    return list.map((b, idx) => ({ ...b, order: idx }));
  }

  function addBlock(type: ContentBlockType) {
    if (type === "embed") {
      setEmbedModalState({ mode: "create" });
      return;
    }
    const next = reindex([...blocks, createBlock(type, blocks.length)]);
    onChange(next);
  }

  function updateBlock(id: string, patch: Partial<ContentBlock>) {
    onChange(blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }

  function moveBlock(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    onChange(reindex(next));
  }

  function duplicateBlock(idx: number) {
    const source = blocks[idx];
    const copy: ContentBlock = {
      ...source,
      id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      gridImages: source.gridImages ? [...source.gridImages] : undefined,
    };
    const next = [...blocks];
    next.splice(idx + 1, 0, copy);
    onChange(reindex(next));
  }

  async function removeBlock(idx: number) {
    const target = blocks[idx];
    const next = blocks.filter((_, i) => i !== idx);
    onChange(reindex(next));
    if (target.imageUrl) await deleteCmsStorageFile(target.imageUrl);
    if (target.gridImages) {
      await Promise.all(target.gridImages.map((u) => deleteCmsStorageFile(u)));
    }
  }

  function handleDropReorder(targetId: string) {
    const sourceId = dragIdRef.current;
    dragIdRef.current = null;
    if (!sourceId || sourceId === targetId) return;
    const fromIdx = blocks.findIndex((b) => b.id === sourceId);
    const toIdx = blocks.findIndex((b) => b.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...blocks];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onChange(reindex(next));
  }

  async function handleSingleImageUpload(blockId: string, file: File | null, prevUrl?: string) {
    if (!file) return;
    setErrorMsg(null);
    setUploadingBlockId(blockId);
    setUploadProgress(5);
    try {
      const url = await uploadCmsImage(file, setUploadProgress, "projects/gallery");
      updateBlock(blockId, { imageUrl: url });
      if (prevUrl) await deleteCmsStorageFile(prevUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setUploadingBlockId(null);
      setUploadProgress(0);
    }
  }

  async function handleGridImagesUpload(block: ContentBlock, files: FileList | null) {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    setUploadingBlockId(block.id);
    setUploadProgress(5);
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files)) {
        const url = await uploadCmsImage(file, setUploadProgress, "projects/gallery");
        uploaded.push(url);
      }
      updateBlock(block.id, {
        gridImages: [...(block.gridImages ?? []), ...uploaded],
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Grid image upload failed");
    } finally {
      setUploadingBlockId(null);
      setUploadProgress(0);
    }
  }

  return (
    <section className="border-t border-neutral-200 pt-7">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 pb-2">
        <div>
          <h3 className="text-base font-semibold text-neutral-950">
            C. Project Content Builder
          </h3>
          <p className="mt-0.5 text-sm text-neutral-500">
            Build your case study with ordered images, rich text, photo grids, media, embeds, prototypes, and 3D blocks.
          </p>
        </div>
        <span className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-600">
          {blocks.length} {blocks.length === 1 ? "block" : "blocks"}
        </span>
      </div>

      {errorMsg && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {uploadingBlockId && (
        <div className="mb-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-neutral-600">
            <span>Uploading image…</span>
            <span>{uploadProgress}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
            <div
              className="h-full bg-neutral-950 transition-all duration-200"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      <div className="grid gap-7 lg:grid-cols-12 lg:items-start">
        {/* Central Editing Canvas */}
        <div className={`lg:col-span-9 ${imageBgClass ? `overflow-hidden rounded-xl ${imageBgClass}` : ""}`}>
          {blocks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50/70 px-6 py-12 text-center">
              <p className="font-heading text-lg font-medium text-neutral-900">
                Start building your project
              </p>
              <p className="mt-1 text-xs text-neutral-500">
                Choose any content block below or from the right panel to add it to your canvas.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {BLOCK_CATALOG.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => addBlock(item.type)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-800 shadow-2xs transition hover:border-neutral-950 hover:bg-neutral-50"
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            blocks.map((block, idx) => {
              const metaItem = BLOCK_CATALOG.find((c) => c.type === block.type);
              const Icon = metaItem?.icon ?? ImageIcon;
              const isUploading = uploadingBlockId === block.id;
              const prevBlock = idx > 0 ? blocks[idx - 1] : null;
              const isImagePair =
                (prevBlock?.type === "image" || prevBlock?.type === "gif") &&
                (block.type === "image" || block.type === "gif");
              const isEmbedAdjacent =
                (prevBlock?.type === "embed" || block.type === "embed") &&
                (prevBlock?.type === "image" || prevBlock?.type === "gif" || prevBlock?.type === "embed") &&
                (block.type === "image" || block.type === "gif" || block.type === "embed");
              const topMarginPx =
                idx === 0
                  ? 0
                  : isImagePair
                    ? styles.imageSpacing
                    : isEmbedAdjacent
                      ? styles.embedGap === "default"
                        ? 24
                        : 0
                      : 24;

              if (block.type === "image") {
                return (
                  <div
                    key={block.id}
                    style={{ marginTop: `${topMarginPx}px` }}
                    className={imageContainerClass}
                  >
                    <ImageBlockCanvasItem
                      block={block}
                      idx={idx}
                      total={blocks.length}
                      isUploading={isUploading}
                      isSelected={selectedImageId === block.id}
                      onSelect={() => setSelectedImageId(block.id)}
                      onUpload={(file, prevUrl) =>
                        void handleSingleImageUpload(block.id, file, prevUrl)
                      }
                      onUpdate={(patch) => updateBlock(block.id, patch)}
                      onMove={(dir) => moveBlock(idx, dir)}
                      onDelete={() => void removeBlock(idx)}
                      onDragStart={() => {
                        dragIdRef.current = block.id;
                      }}
                      onDrop={() => handleDropReorder(block.id)}
                    />
                  </div>
                );
              }

              if (block.type === "embed") {
                return (
                  <div
                    key={block.id}
                    style={{ marginTop: `${topMarginPx}px` }}
                    className={imageContainerClass}
                  >
                    <EmbedBlockCanvasItem
                      block={block}
                      idx={idx}
                      total={blocks.length}
                      onUpdate={(patch) => updateBlock(block.id, patch)}
                      onMove={(dir) => moveBlock(idx, dir)}
                      onDuplicate={() => duplicateBlock(idx)}
                      onDelete={() => void removeBlock(idx)}
                      onOpenEmbedModal={() =>
                        setEmbedModalState({
                          mode: "edit",
                          blockId: block.id,
                          initialValue: block.embedUrl ?? "",
                        })
                      }
                      onDragStart={() => {
                        dragIdRef.current = block.id;
                      }}
                      onDrop={() => handleDropReorder(block.id)}
                    />
                  </div>
                );
              }

              return (
                <div
                  key={block.id}
                  draggable
                  onDragStart={() => {
                    dragIdRef.current = block.id;
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropReorder(block.id)}
                  style={{ marginTop: `${topMarginPx}px` }}
                  className="rounded-xl border border-neutral-200 bg-white p-4 shadow-2xs transition hover:border-neutral-300"
                >
                  {/* Block Toolbar */}
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span
                        title="Drag to reorder"
                        className="cursor-grab text-neutral-400 hover:text-neutral-700"
                      >
                        <GripVertical className="h-4 w-4" />
                      </span>
                      <Icon className="h-3.5 w-3.5 text-neutral-700" />
                      <span className="text-xs font-semibold text-neutral-900">
                        {metaItem?.label ?? block.type}
                      </span>
                      <span className="font-mono text-[11px] text-neutral-400">
                        #{String(idx + 1).padStart(2, "0")}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveBlock(idx, -1)}
                        title="Move up"
                        className="rounded p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === blocks.length - 1}
                        onClick={() => moveBlock(idx, 1)}
                        title="Move down"
                        className="rounded p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateBlock(idx)}
                        title="Duplicate block"
                        className="rounded p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeBlock(idx)}
                        title="Delete block"
                        className="rounded p-1.5 text-neutral-500 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Block Body */}
                  {block.type === "text" && (
                    <RichTextBlockEditor
                      block={block}
                      onUpdate={(patch) => updateBlock(block.id, patch)}
                    />
                  )}

                  {block.type === "photo_grid" && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-neutral-600">Columns:</span>
                          {([2, 3] as const).map((cols) => (
                            <button
                              key={cols}
                              type="button"
                              onClick={() => updateBlock(block.id, { gridColumns: cols })}
                              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                                (block.gridColumns ?? 2) === cols
                                  ? "bg-neutral-950 text-white"
                                  : "border border-neutral-200 text-neutral-700 hover:bg-neutral-50"
                              }`}
                            >
                              {cols} Cols
                            </button>
                          ))}
                        </div>

                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800">
                          <Plus className="h-3.5 w-3.5" />
                          <span>{isUploading ? "Uploading…" : "Add Grid Images"}</span>
                          <input
                            type="file"
                            multiple
                            accept=".jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif"
                            disabled={isUploading}
                            onChange={(e) => {
                              const files = e.target.files;
                              void handleGridImagesUpload(block, files).finally(() => {
                                e.target.value = "";
                              });
                            }}
                            className="sr-only"
                          />
                        </label>
                      </div>

                      {(block.gridImages ?? []).length === 0 ? (
                        <div className="rounded-lg border border-dashed border-neutral-200 bg-neutral-50 py-6 text-center text-xs text-neutral-400">
                          No images in this photo grid yet.
                        </div>
                      ) : (
                        <div
                          className={`grid gap-3 ${
                            (block.gridColumns ?? 2) === 3 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2"
                          }`}
                        >
                          {(block.gridImages ?? []).map((url, imgIdx) => (
                            <div
                              key={`${url}-${imgIdx}`}
                              className="group relative overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50"
                            >
                              <img
                                src={url}
                                alt={`Grid item ${imgIdx + 1}`}
                                className="aspect-[4/3] w-full object-cover"
                              />
                              <div className="absolute right-1.5 top-1.5 flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                                {imgIdx > 0 && (
                                  <button
                                    type="button"
                                    title="Move earlier"
                                    onClick={() => {
                                      const imgs = [...(block.gridImages ?? [])];
                                      const [m] = imgs.splice(imgIdx, 1);
                                      imgs.splice(imgIdx - 1, 0, m);
                                      updateBlock(block.id, { gridImages: imgs });
                                    }}
                                    className="rounded bg-white/95 px-1.5 py-0.5 text-[10px] font-medium text-neutral-900 shadow"
                                  >
                                    ←
                                  </button>
                                )}
                                <button
                                  type="button"
                                  title="Remove image"
                                  onClick={() => {
                                    const imgs = (block.gridImages ?? []).filter((_, i) => i !== imgIdx);
                                    updateBlock(block.id, { gridImages: imgs });
                                    void deleteCmsStorageFile(url);
                                  }}
                                  className="rounded bg-white/95 p-1 text-red-600 shadow hover:bg-red-50"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {block.type === "gif" && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800">
                          <Plus className="h-3.5 w-3.5" />
                          <span>{isUploading ? "Uploading GIF…" : block.imageUrl ? "Replace GIF" : "Upload GIF"}</span>
                          <input
                            type="file"
                            accept=".gif,image/gif"
                            disabled={isUploading}
                            onChange={(e) => {
                              const file = e.target.files?.[0] ?? null;
                              void handleSingleImageUpload(block.id, file, block.imageUrl).finally(() => {
                                e.target.value = "";
                              });
                            }}
                            className="sr-only"
                          />
                        </label>
                        <input
                          type="url"
                          value={block.imageUrl ?? ""}
                          onChange={(e) => updateBlock(block.id, { imageUrl: e.target.value })}
                          placeholder="Or paste direct .gif URL (https://.../anim.gif)"
                          className="min-w-[200px] flex-1 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs outline-none focus:border-neutral-950"
                        />
                      </div>

                      {block.imageUrl ? (
                        <div className="overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50">
                          <img
                            src={block.imageUrl}
                            alt={block.caption || "Animated GIF preview"}
                            className="block h-auto w-full object-contain"
                          />
                        </div>
                      ) : (
                        <div className="rounded-lg border border-dashed border-neutral-200 bg-neutral-50 py-6 text-center text-xs text-neutral-400">
                          Upload a .gif file or paste a direct GIF URL above.
                        </div>
                      )}

                      <input
                        type="text"
                        value={block.caption ?? ""}
                        onChange={(e) => updateBlock(block.id, { caption: e.target.value })}
                        placeholder="Caption (optional)"
                        className="w-full rounded-lg border border-neutral-200 px-3 py-1.5 text-xs outline-none focus:border-neutral-950"
                      />
                    </div>
                  )}

                  {(block.type === "media" ||
                    block.type === "prototype" ||
                    block.type === "three_d") && (
                    <EmbedBlockPreview
                      block={block}
                      onUpdate={(patch) => updateBlock(block.id, patch)}
                    />
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Right Sticky Panel: Add Content + Edit Project (Styles / Settings) */}
        <aside className="space-y-4 rounded-xl border border-neutral-200 bg-neutral-50/60 p-5 lg:sticky lg:top-6 lg:col-span-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Add Content
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2 lg:grid-cols-1">
              {BLOCK_CATALOG.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => {
                      setRightTab("content");
                      addBlock(item.type);
                    }}
                    className="flex items-center gap-2.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-left transition hover:border-neutral-950 hover:bg-neutral-50"
                  >
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-neutral-100 text-neutral-800">
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-neutral-950">{item.label}</p>
                      <p className="truncate text-[10px] text-neutral-500">{item.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Edit Project: Styles & Settings */}
          <div className="border-t border-neutral-200 pt-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Edit Project
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-lg border border-neutral-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setRightTab(rightTab === "styles" ? "content" : "styles")}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                  rightTab === "styles"
                    ? "bg-neutral-950 text-white"
                    : "text-neutral-700 hover:bg-neutral-100"
                }`}
              >
                Styles
              </button>
              <button
                type="button"
                onClick={() => setRightTab(rightTab === "settings" ? "content" : "settings")}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                  rightTab === "settings"
                    ? "bg-neutral-950 text-white"
                    : "text-neutral-700 hover:bg-neutral-100"
                }`}
              >
                Settings
              </button>
            </div>

            {rightTab === "styles" && onStylesChange && (
              <div className="mt-3 space-y-4 rounded-lg border border-neutral-200 bg-white p-3.5">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-neutral-800">Image Spacing</span>
                    <span className="font-mono text-[11px] text-neutral-500">
                      {styles.imageSpacing}px
                    </span>
                  </div>

                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {[
                      { label: "No spacing (0px)", value: 0 },
                      { label: "Small (8px)", value: 8 },
                      { label: "Medium (16px)", value: 16 },
                      { label: "Large (24px)", value: 24 },
                    ].map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() =>
                          onStylesChange({ ...styles, imageSpacing: preset.value })
                        }
                        className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition ${
                          styles.imageSpacing === preset.value
                            ? "border-neutral-950 bg-neutral-950 text-white"
                            : "border-neutral-200 text-neutral-700 hover:bg-neutral-50"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={80}
                      step={2}
                      value={styles.imageSpacing}
                      onChange={(e) =>
                        onStylesChange({
                          ...styles,
                          imageSpacing: Number(e.target.value),
                        })
                      }
                      aria-label="Custom image spacing slider"
                      className="flex-1 accent-neutral-950"
                    />
                    <input
                      type="number"
                      min={0}
                      max={80}
                      value={styles.imageSpacing}
                      onChange={(e) => {
                        const v = Math.max(0, Math.min(80, Number(e.target.value) || 0));
                        onStylesChange({ ...styles, imageSpacing: v });
                      }}
                      aria-label="Custom image spacing px"
                      className="w-14 rounded border border-neutral-200 px-2 py-1 text-right font-mono text-xs outline-none focus:border-neutral-950"
                    />
                  </div>
                </div>

                <div>
                  <span className="text-xs font-medium text-neutral-800">Image Layout</span>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { label: "Contained", value: "contained" },
                        { label: "Full Width", value: "full" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          onStylesChange({ ...styles, imageLayout: opt.value })
                        }
                        className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
                          styles.imageLayout === opt.value
                            ? "border-neutral-950 bg-neutral-950 text-white"
                            : "border-neutral-200 text-neutral-700 hover:bg-neutral-50"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-xs font-medium text-neutral-800">Image Background</span>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { label: "None", value: "none" },
                        { label: "Soft", value: "surface" },
                        { label: "Dark", value: "dark" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          onStylesChange({ ...styles, imageBackground: opt.value })
                        }
                        className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition ${
                          styles.imageBackground === opt.value
                            ? "border-neutral-950 bg-neutral-950 text-white"
                            : "border-neutral-200 text-neutral-700 hover:bg-neutral-50"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-xs font-medium text-neutral-800">
                    Embed, GIF &amp; Image Gap
                  </span>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { label: "No Gap (0px)", value: "none" },
                        { label: "Standard (24px)", value: "default" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          onStylesChange({ ...styles, embedGap: opt.value })
                        }
                        className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition ${
                          (styles.embedGap ?? "none") === opt.value
                            ? "border-neutral-950 bg-neutral-950 text-white"
                            : "border-neutral-200 text-neutral-700 hover:bg-neutral-50"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Per-Image Side Padding */}
                <div className="border-t border-neutral-100 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-neutral-800">
                      Image Side Padding
                    </span>
                    {activeImageBlock && (
                      <span className="font-mono text-[11px] text-neutral-500">
                        {activeImageBlock.imageLayout === "padded"
                          ? `${activeImageBlock.horizontalPadding ?? 48}px`
                          : "0px"}
                      </span>
                    )}
                  </div>

                  {imageBlocks.length === 0 ? (
                    <p className="mt-1.5 text-[11px] text-neutral-400">
                      Upload an image block to adjust its side padding.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2.5">
                      {imageBlocks.length > 1 && (
                        <select
                          value={activeImageBlock?.id ?? ""}
                          onChange={(e) => setSelectedImageId(e.target.value)}
                          aria-label="Select image block for side padding"
                          className="w-full rounded-md border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium text-neutral-800 outline-none focus:border-neutral-950"
                        >
                          {imageBlocks.map((imgB, imgIdx) => (
                            <option key={imgB.id} value={imgB.id}>
                              Image #{imgIdx + 1} ({imgB.imageLayout === "padded" ? `${imgB.horizontalPadding ?? 48}px` : "Full Width"})
                            </option>
                          ))}
                        </select>
                      )}

                      {activeImageBlock && (
                        <>
                          <div className="grid grid-cols-2 gap-1.5">
                            {[
                              { label: "No padding – 0px", value: 0 },
                              { label: "Small – 24px", value: 24 },
                              { label: "Medium – 48px", value: 48 },
                              { label: "Large – 80px", value: 80 },
                            ].map((preset) => {
                              const currentPad =
                                activeImageBlock.imageLayout === "padded"
                                  ? (activeImageBlock.horizontalPadding ?? 48)
                                  : 0;
                              return (
                                <button
                                  key={preset.value}
                                  type="button"
                                  onClick={() =>
                                    updateBlock(activeImageBlock.id, {
                                      imageLayout: preset.value === 0 ? "full-width" : "padded",
                                      horizontalPadding: preset.value,
                                    })
                                  }
                                  className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition ${
                                    currentPad === preset.value
                                      ? "border-neutral-950 bg-neutral-950 text-white"
                                      : "border-neutral-200 text-neutral-700 hover:bg-neutral-50"
                                  }`}
                                >
                                  {preset.label}
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex items-center gap-2">
                            <input
                              type="range"
                              min={0}
                              max={160}
                              step={4}
                              value={
                                activeImageBlock.imageLayout === "padded"
                                  ? (activeImageBlock.horizontalPadding ?? 48)
                                  : 0
                              }
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                updateBlock(activeImageBlock.id, {
                                  imageLayout: val === 0 ? "full-width" : "padded",
                                  horizontalPadding: val,
                                });
                              }}
                              aria-label="Custom side padding slider"
                              className="flex-1 accent-neutral-950"
                            />
                            <input
                              type="number"
                              min={0}
                              max={160}
                              value={
                                activeImageBlock.imageLayout === "padded"
                                  ? (activeImageBlock.horizontalPadding ?? 48)
                                  : 0
                              }
                              onChange={(e) => {
                                const val = Math.max(0, Math.min(160, Number(e.target.value) || 0));
                                updateBlock(activeImageBlock.id, {
                                  imageLayout: val === 0 ? "full-width" : "padded",
                                  horizontalPadding: val,
                                });
                              }}
                              aria-label="Custom side padding px"
                              className="w-14 rounded border border-neutral-200 px-2 py-1 text-right font-mono text-xs outline-none focus:border-neutral-950"
                            />
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {rightTab === "settings" && (
              <div className="mt-3 space-y-3 rounded-lg border border-neutral-200 bg-white p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-neutral-700">Status</span>
                  <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 font-medium capitalize text-neutral-800">
                    {status}
                  </span>
                </div>
                {onFeaturedChange && (
                  <label className="flex cursor-pointer items-center justify-between gap-2 border-t border-neutral-100 pt-2.5">
                    <span className="font-medium text-neutral-800">Show on Homepage</span>
                    <input
                      type="checkbox"
                      checked={featured}
                      onChange={(e) => onFeaturedChange(e.target.checked)}
                      className="h-4 w-4 accent-neutral-950"
                    />
                  </label>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {embedModalState && (
        <EmbedMediaModal
          initialValue={embedModalState.initialValue}
          isEditing={embedModalState.mode === "edit"}
          onClose={() => setEmbedModalState(null)}
          onSubmit={(patch) => {
            if (embedModalState.mode === "edit" && embedModalState.blockId) {
              updateBlock(embedModalState.blockId, patch);
            } else {
              const newBlock: ContentBlock = {
                ...createBlock("embed", blocks.length),
                ...patch,
              };
              onChange(reindex([...blocks, newBlock]));
            }
            setEmbedModalState(null);
          }}
        />
      )}
    </section>
  );
}
