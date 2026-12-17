import crypto from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { getFirebaseAdminDb, verifyFirebaseAdminRequest } from "./_firebase-admin.js";
import {
  assertWithinFirestoreLimit,
  readJsonBody,
  sendJson,
  validateOptionalBehanceUrl,
} from "./_http.js";

function toSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "project"
  );
}

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  const num = typeof n === "number" && Number.isFinite(n) ? n : fallback;
  return Math.min(max, Math.max(min, num));
}

async function resolveOrCreateCategory(
  db: ReturnType<typeof getFirebaseAdminDb>,
  rawCategoryName?: string | null,
  rawCategoryId?: string | null,
): Promise<{ id: string; name: string }> {
  const catsSnap = await db.collection("categories").get();
  const byId = new Map<string, { id: string; name: string }>();
  const byName = new Map<string, { id: string; name: string }>();

  for (const d of catsSnap.docs) {
    const data = d.data();
    const entry = { id: String(data.id ?? d.id), name: String(data.name ?? "") };
    byId.set(entry.id, entry);
    byName.set(entry.name.trim().toLowerCase(), entry);
  }

  if (rawCategoryId && byId.has(rawCategoryId)) {
    return byId.get(rawCategoryId)!;
  }

  const trimmedName = (rawCategoryName || "Branding & Identity").trim();
  const existingByName = byName.get(trimmedName.toLowerCase());
  if (existingByName) return existingByName;

  const newId = crypto.randomUUID();
  const newCat = {
    id: newId,
    name: trimmedName,
    slug: toSlug(trimmedName),
    display_order: catsSnap.size + 1,
    created_at: new Date().toISOString(),
  };
  await db.collection("categories").doc(newId).set(newCat);
  return { id: newId, name: trimmedName };
}

function buildValidatedProjectDoc(
  input: Record<string, unknown>,
  category: { id: string; name: string },
  fallbackOrder: number,
  existing?: Record<string, unknown>,
): { ok: true; id: string; data: Record<string, unknown> } | { ok: false; error: string } {
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title || title.length > 200) {
    return { ok: false, error: "Project title is required (1–200 characters)." };
  }

  const rawSlug = typeof input.slug === "string" ? input.slug.trim() : "";
  const slug = rawSlug ? toSlug(rawSlug) : toSlug(title);
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return { ok: false, error: "Invalid project slug." };
  }

  const behanceCheck = validateOptionalBehanceUrl(input.behance_url);
  if (!behanceCheck.ok) {
    return { ok: false, error: behanceCheck.error };
  }

  const status = input.status === "draft" ? "draft" : "published";
  const coverImageUrl =
    typeof input.cover_image_url === "string" ? input.cover_image_url.trim() : "";
  const cropRaw =
    input.cover_crop_metadata && typeof input.cover_crop_metadata === "object"
      ? (input.cover_crop_metadata as Record<string, unknown>)
      : {};
  const x = clamp(input.cover_position_x ?? cropRaw.x, 0, 100, 50);
  const y = clamp(input.cover_position_y ?? cropRaw.y, 0, 100, 50);
  const zoom = clamp(input.cover_zoom ?? cropRaw.zoom, 0.25, 3, 1);
  const fit = cropRaw.fit === "contain" ? "contain" : "cover";

  const id =
    (typeof input.id === "string" && input.id.trim()) ||
    (typeof existing?.id === "string" && existing.id.trim()) ||
    crypto.randomUUID();
  const now = new Date().toISOString();

  const docData: Record<string, unknown> = {
    ...(existing ?? {}),
    id,
    title,
    slug,
    category_id: category.id,
    category_name: category.name,
    cover_image_url: coverImageUrl,
    cover_position_x: x,
    cover_position_y: y,
    cover_zoom: zoom,
    cover_crop_metadata: { x, y, zoom, fit },
    behance_url: behanceCheck.value,
    display_order:
      typeof input.display_order === "number" && Number.isFinite(input.display_order)
        ? Math.round(input.display_order)
        : fallbackOrder,
    is_featured: Boolean(input.is_featured),
    status,
    likes_count:
      typeof existing?.likes_count === "number" && existing.likes_count >= 0
        ? existing.likes_count
        : 0,
    created_at:
      (typeof input.created_at === "string" && input.created_at) ||
      (typeof existing?.created_at === "string" && existing.created_at) ||
      now,
    updated_at: now,
  };

  assertWithinFirestoreLimit(docData, `Project ${slug}`);
  return { ok: true, id, data: docData };
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const authResult = await verifyFirebaseAdminRequest(req);
  if (!authResult.ok) {
    sendJson(res, authResult.status, { error: authResult.error });
    return;
  }

  const db = getFirebaseAdminDb();

  try {
    if (req.method === "GET") {
      const snap = await db
        .collection("projects")
        .orderBy("display_order", "asc")
        .orderBy("created_at", "asc")
        .get();
      const projects = snap.docs.map((d) => ({ ...d.data(), id: String(d.data().id ?? d.id) }));
      sendJson(res, 200, { projects });
      return;
    }

    if (req.method === "POST") {
      const body = await readJsonBody<{ project?: Record<string, unknown> }>(req);
      const input = body.project ?? (body as unknown as Record<string, unknown>);
      const existingSnap =
        typeof input.id === "string" && input.id.trim()
          ? await db.collection("projects").doc(input.id.trim()).get()
          : null;
      const existing = existingSnap?.exists
        ? (existingSnap.data() as Record<string, unknown>)
        : undefined;

      const category = await resolveOrCreateCategory(
        db,
        typeof input.category_name === "string" ? input.category_name : undefined,
        typeof input.category_id === "string" ? input.category_id : undefined,
      );

      const built = buildValidatedProjectDoc(input, category, 0, existing);
      if (!built.ok) {
        sendJson(res, 400, { error: built.error });
        return;
      }

      await db.collection("projects").doc(built.id).set(built.data, { merge: true });
      sendJson(res, 200, { project: built.data });
      return;
    }

    if (req.method === "PUT") {
      const body = await readJsonBody<{ projects?: Record<string, unknown>[] }>(req);
      const list = Array.isArray(body.projects) ? body.projects : [];
      const existingSnap = await db.collection("projects").get();
      const existingById = new Map(
        existingSnap.docs.map((d) => [d.id, d.data() as Record<string, unknown>]),
      );

      const batch = db.batch();
      const saved: Record<string, unknown>[] = [];
      for (let i = 0; i < list.length; i += 1) {
        const input = list[i];
        const category = await resolveOrCreateCategory(
          db,
          typeof input.category_name === "string" ? input.category_name : undefined,
          typeof input.category_id === "string" ? input.category_id : undefined,
        );
        const existing =
          typeof input.id === "string" ? existingById.get(input.id.trim()) : undefined;
        const built = buildValidatedProjectDoc(input, category, i, existing);
        if (!built.ok) {
          sendJson(res, 400, { error: built.error });
          return;
        }
        batch.set(db.collection("projects").doc(built.id), built.data, { merge: true });
        saved.push(built.data);
      }

      await batch.commit();
      sendJson(res, 200, { projects: saved });
      return;
    }

    if (req.method === "DELETE") {
      const urlObj = new URL(req.url || "/", "http://localhost");
      const queryId = urlObj.searchParams.get("id")?.trim();
      const body = queryId ? {} : await readJsonBody<{ id?: string; slug?: string }>(req);
      const targetId = queryId || body.id?.trim() || "";
      const targetSlug = body.slug?.trim() || "";

      if (!targetId && !targetSlug) {
        sendJson(res, 400, { error: "Project id or slug is required for deletion." });
        return;
      }

      if (targetId) {
        const directSnap = await db.collection("projects").doc(targetId).get();
        if (directSnap.exists) {
          await directSnap.ref.delete();
          sendJson(res, 200, { deletedId: targetId });
          return;
        }
      }

      const bySlug = await db
        .collection("projects")
        .where("slug", "==", targetSlug || targetId)
        .limit(1)
        .get();
      if (bySlug.empty) {
        sendJson(res, 404, { error: "Project not found." });
        return;
      }
      await bySlug.docs[0].ref.delete();
      sendJson(res, 200, { deletedId: bySlug.docs[0].id });
      return;
    }

    res.setHeader("Allow", "GET, POST, PUT, DELETE");
    sendJson(res, 405, { error: "Method not allowed" });
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : "Failed to process project request.",
    });
  }
}
