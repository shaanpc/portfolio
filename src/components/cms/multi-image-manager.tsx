import { GripVertical, RefreshCw, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { deleteCmsStorageFile, uploadCmsImage, type StorageFolder } from "@/lib/cms";

interface MultiImageManagerProps {
  title: string;
  subtitle: string;
  images: string[];
  onChange: (next: string[]) => void;
  folder?: StorageFolder;
  minRecommended?: number;
  aspectClass?: string;
}

export function MultiImageManager({
  title,
  subtitle,
  images,
  onChange,
  folder = "projects/gallery",
  aspectClass = "aspect-[16/10]",
}: MultiImageManagerProps) {
  const addInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const replaceIndexRef = useRef<number | null>(null);
  const dragIndexRef = useRef<number | null>(null);

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setUploading(true);
    setProgress(10);
    try {
      const uploaded: string[] = [];
      const files = Array.from(fileList);
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        if (!file.type.startsWith("image/")) continue;
        const url = await uploadCmsImage(
          file,
          (pct) => {
            const overall = Math.round(((i + pct / 100) / files.length) * 100);
            setProgress(overall);
          },
          folder,
        );
        uploaded.push(url);
      }
      if (uploaded.length > 0) {
        onChange([...images, ...uploaded]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      setTimeout(() => setProgress(0), 400);
    }
  }

  async function handleReplace(file: File | undefined) {
    const idx = replaceIndexRef.current;
    if (!file || idx === null) return;
    setError(null);
    setUploading(true);
    try {
      const previousUrl = images[idx];
      const url = await uploadCmsImage(file, setProgress, folder);
      const next = [...images];
      next[idx] = url;
      onChange(next);
      if (previousUrl && previousUrl !== url) {
        void deleteCmsStorageFile(previousUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Replace failed");
    } finally {
      replaceIndexRef.current = null;
      setUploading(false);
      setTimeout(() => setProgress(0), 400);
    }
  }

  function handleDrop(targetIndex: number) {
    const fromIndex = dragIndexRef.current;
    dragIndexRef.current = null;
    if (fromIndex === null || fromIndex === targetIndex) return;
    const next = [...images];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(targetIndex, 0, moved);
    onChange(next);
  }

  return (
    <div className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-neutral-950">{title}</h3>
          <p className="mt-0.5 text-xs text-neutral-500">{subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => addInputRef.current?.click()}
          disabled={uploading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-900 transition hover:bg-neutral-50 disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>{uploading ? `Uploading ${progress}%` : "Upload Images"}</span>
        </button>

        <input
          ref={addInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={replaceInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            void handleReplace(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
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

      {images.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-200 bg-neutral-50/60 py-8 text-center text-xs text-neutral-500">
          No images uploaded yet. Click &ldquo;Upload Images&rdquo; to add files from your computer.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {images.map((src, idx) => (
            <div
              key={`${src}-${idx}`}
              draggable
              onDragStart={() => {
                dragIndexRef.current = idx;
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(idx)}
              className="group relative overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100"
            >
              <div className={`w-full overflow-hidden ${aspectClass}`}>
                <img src={src} alt={`Upload ${idx + 1}`} className="h-full w-full object-cover" />
              </div>

              <div className="flex items-center justify-between gap-1 border-t border-neutral-200 bg-white px-2 py-1.5 text-[11px] text-neutral-600">
                <span className="inline-flex cursor-grab items-center gap-1 font-mono">
                  <GripVertical className="h-3.5 w-3.5 text-neutral-400" />
                  #{idx + 1}
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Replace image"
                    onClick={() => {
                      replaceIndexRef.current = idx;
                      replaceInputRef.current?.click();
                    }}
                    className="rounded p-1 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900"
                  >
                    <RefreshCw className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    title="Remove image"
                    onClick={() => {
                      const removed = images[idx];
                      onChange(images.filter((_, i) => i !== idx));
                      if (removed) void deleteCmsStorageFile(removed);
                    }}
                    className="rounded p-1 text-neutral-500 transition hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
