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
  Plus,
  RefreshCw,
  Smartphone,
  Trash2,
  Type,
} from "lucide-react";
import { useRef, useState } from "react";
import { deleteCmsStorageFile, uploadCmsImage } from "@/lib/cms";
import {
  resolveEmbedTarget,
  sanitizeRichTextHtml,
  type ContentBlock,
  type ContentBlockType,
} from "@/lib/works";

interface ProjectContentBuilderProps {
  blocks: ContentBlock[];
  onChange: (next: ContentBlock[]) => void;
}

const BLOCK_CATALOG: {
  type: ContentBlockType;
  label: string;
  description: string;
  icon: typeof ImageIcon;
}[] = [
  { type: "image", label: "Image", description: "Full-width high-res image", icon: ImageIcon },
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

function EmbedBlockPreview({
  block,
  onUpdate,
}: {
  block: ContentBlock;
  onUpdate: (patch: Partial<ContentBlock>) => void;
}) {
  const blockKind = block.type as "media" | "embed" | "prototype" | "three_d";
  const resolved = block.embedUrl
    ? resolveEmbedTarget(block.embedUrl, blockKind)
    : null;

  const placeholderByType: Record<typeof blockKind, string> = {
    media: "https://www.youtube.com/watch?v=... or https://vimeo.com/... or .mp4/.mp3 URL",
    embed: "https://...",
    prototype: "https://www.figma.com/proto/...",
    three_d: "https://sketchfab.com/3d-models/... or https://my.spline.design/...",
  };

  return (
    <div className="space-y-3">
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
        <div className="overflow-hidden rounded-lg border border-neutral-200 bg-neutral-100">
          <iframe
            src={resolved.src}
            title={block.title || `${block.type} preview`}
            loading="lazy"
            sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
            allowFullScreen
            className="aspect-video w-full border-0"
          />
        </div>
      )}
    </div>
  );
}

export function ProjectContentBuilder({ blocks, onChange }: ProjectContentBuilderProps) {
  const [uploadingBlockId, setUploadingBlockId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const dragIdRef = useRef<string | null>(null);

  function reindex(list: ContentBlock[]): ContentBlock[] {
    return list.map((b, idx) => ({ ...b, order: idx }));
  }

  function addBlock(type: ContentBlockType) {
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
    try {
      const url = await uploadCmsImage(file, undefined, "projects/gallery");
      updateBlock(blockId, { imageUrl: url });
      if (prevUrl) await deleteCmsStorageFile(prevUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setUploadingBlockId(null);
    }
  }

  async function handleGridImagesUpload(block: ContentBlock, files: FileList | null) {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    setUploadingBlockId(block.id);
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files)) {
        const url = await uploadCmsImage(file, undefined, "projects/gallery");
        uploaded.push(url);
      }
      updateBlock(block.id, {
        gridImages: [...(block.gridImages ?? []), ...uploaded],
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Grid image upload failed");
    } finally {
      setUploadingBlockId(null);
    }
  }

  return (
    <section className="rounded-xl border border-neutral-200 bg-white p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-4">
        <div>
          <h3 className="text-sm font-semibold text-neutral-950">
            C. Project Content Builder
          </h3>
          <p className="mt-0.5 text-xs text-neutral-500">
            Build your case study with ordered images, rich text, photo grids, media, embeds, prototypes, and 3D blocks.
          </p>
        </div>
        <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-[11px] font-medium text-neutral-600">
          {blocks.length} {blocks.length === 1 ? "block" : "blocks"}
        </span>
      </div>

      {errorMsg && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Central Editing Canvas */}
        <div className="space-y-4 lg:col-span-8">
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

              return (
                <div
                  key={block.id}
                  draggable
                  onDragStart={() => {
                    dragIdRef.current = block.id;
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropReorder(block.id)}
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
                  {block.type === "image" && (
                    <div className="space-y-3">
                      {block.imageUrl ? (
                        <div className="space-y-2.5">
                          <div className="overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50">
                            <img
                              src={block.imageUrl}
                              alt={block.caption || "Project block image"}
                              className="mx-auto max-h-[420px] w-full object-contain"
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50">
                              <RefreshCw className="h-3 w-3" />
                              <span>{isUploading ? "Uploading…" : "Replace Image"}</span>
                              <input
                                type="file"
                                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                                disabled={isUploading}
                                onChange={(e) => {
                                  const f = e.target.files?.[0] ?? null;
                                  e.target.value = "";
                                  void handleSingleImageUpload(block.id, f, block.imageUrl);
                                }}
                                className="sr-only"
                              />
                            </label>
                            <input
                              type="text"
                              value={block.caption ?? ""}
                              onChange={(e) => updateBlock(block.id, { caption: e.target.value })}
                              placeholder="Optional image caption…"
                              className="flex-1 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs outline-none focus:border-neutral-950"
                            />
                          </div>
                        </div>
                      ) : (
                        <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-neutral-50 px-4 py-8 text-center transition hover:border-neutral-950">
                          <ImageIcon className="mb-2 h-6 w-6 text-neutral-400" />
                          <span className="text-xs font-medium text-neutral-800">
                            {isUploading ? "Uploading image…" : "Click to upload high-resolution image"}
                          </span>
                          <span className="mt-0.5 text-[11px] text-neutral-400">
                            JPG, JPEG, PNG, or WebP
                          </span>
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                            disabled={isUploading}
                            onChange={(e) => {
                              const f = e.target.files?.[0] ?? null;
                              e.target.value = "";
                              void handleSingleImageUpload(block.id, f);
                            }}
                            className="sr-only"
                          />
                        </label>
                      )}
                    </div>
                  )}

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
                            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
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

                  {(block.type === "media" ||
                    block.type === "embed" ||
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

        {/* Right Sticky Add Content Panel */}
        <aside className="rounded-xl border border-neutral-200 bg-neutral-50/60 p-4 lg:sticky lg:top-6 lg:col-span-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            Add Content
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            Click a block to append it to your project canvas.
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-1">
            {BLOCK_CATALOG.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => addBlock(item.type)}
                  className="flex items-center gap-2.5 rounded-lg border border-neutral-200 bg-white px-3 py-2.5 text-left transition hover:border-neutral-950 hover:bg-neutral-50"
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
        </aside>
      </div>
    </section>
  );
}
