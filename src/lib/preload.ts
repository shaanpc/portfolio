export interface PreloadImageOptions {
  retries?: number;
  retryDelayMs?: number;
  timeoutMs?: number;
}

export interface PreloadImageResult {
  src: string;
  ok: boolean;
}

const completedImageCache = new Map<string, Promise<PreloadImageResult>>();

function loadOnce(src: string, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timerId);
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };

    const timerId = window.setTimeout(() => finish(false), timeoutMs);

    img.onload = () => {
      if (typeof img.decode === "function") {
        img
          .decode()
          .then(() => finish(true))
          .catch(() => finish(img.naturalWidth > 0));
      } else {
        finish(img.naturalWidth > 0);
      }
    };

    img.onerror = () => finish(false);
    img.src = src;

    if (img.complete && img.naturalWidth > 0) {
      if (typeof img.decode === "function") {
        img
          .decode()
          .then(() => finish(true))
          .catch(() => finish(true));
      } else {
        finish(true);
      }
    }
  });
}

/**
 * Preloads and decodes an image URL with retry and timeout fallback.
 * Deduplicates concurrent/repeated requests for the same URL.
 */
export function preloadAndDecodeImage(
  rawSrc: string,
  options: PreloadImageOptions = {},
): Promise<PreloadImageResult> {
  const src = rawSrc.trim();
  if (!src) return Promise.resolve({ src, ok: false });

  const existing = completedImageCache.get(src);
  if (existing) return existing;

  const retries = options.retries ?? 2;
  const retryDelayMs = options.retryDelayMs ?? 350;
  const timeoutMs = options.timeoutMs ?? 15000;

  const promise = (async (): Promise<PreloadImageResult> => {
    for (let attempt = 0; attempt <= retries; attempt++) {
      const ok = await loadOnce(src, timeoutMs);
      if (ok) return { src, ok: true };
      if (attempt < retries) {
        await new Promise((r) => window.setTimeout(r, retryDelayMs * (attempt + 1)));
      }
    }
    return { src, ok: false };
  })();

  completedImageCache.set(src, promise);
  return promise;
}

/**
 * Preloads and decodes a list of unique image URLs in parallel,
 * reporting exact completed/total counts as each image settles.
 */
export async function preloadImages(
  urls: string[],
  onProgress?: (completed: number, total: number) => void,
  options?: PreloadImageOptions,
): Promise<PreloadImageResult[]> {
  const uniqueUrls = Array.from(new Set(urls.map((u) => u.trim()).filter(Boolean)));
  const total = uniqueUrls.length;

  if (total === 0) {
    onProgress?.(0, 0);
    return [];
  }

  let completed = 0;
  onProgress?.(0, total);

  return Promise.all(
    uniqueUrls.map(async (url) => {
      const result = await preloadAndDecodeImage(url, options);
      completed += 1;
      onProgress?.(completed, total);
      return result;
    }),
  );
}
