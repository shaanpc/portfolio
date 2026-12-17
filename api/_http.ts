import type { IncomingMessage, ServerResponse } from "node:http";

export const FIRESTORE_MAX_BYTES = 1_048_576;

export function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.end(JSON.stringify(payload));
}

export async function readJsonBody<T = Record<string, unknown>>(
  req: IncomingMessage,
  maxBytes = FIRESTORE_MAX_BYTES,
): Promise<T> {
  const existingBody = (req as IncomingMessage & { body?: unknown }).body;
  if (existingBody && typeof existingBody === "object") {
    return existingBody as T;
  }

  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new Error("Request body exceeds maximum allowed size.");
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {} as T;
  return JSON.parse(raw) as T;
}

export function assertWithinFirestoreLimit(docData: unknown, label: string): void {
  const bytes = Buffer.byteLength(JSON.stringify(docData), "utf8");
  if (bytes >= FIRESTORE_MAX_BYTES) {
    throw new Error(
      `${label} exceeds Firestore's 1 MiB document size limit (${bytes} bytes).`,
    );
  }
}

export function validateOptionalBehanceUrl(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  const trimmed = String(raw).trim();
  if (!trimmed) return { ok: true, value: null };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { ok: false, error: "Behance URL must start with http:// or https://." };
    }
    const host = parsed.hostname.toLowerCase();
    if (host !== "behance.net" && !host.endsWith(".behance.net")) {
      return { ok: false, error: "Behance URL must point to behance.net." };
    }
    const pathname = parsed.pathname.replace(/\/+$/, "");
    if (!pathname || pathname === "/") {
      return { ok: false, error: "Behance URL must include a project path." };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: "Invalid Behance project URL." };
  }
}
