import crypto from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { getFirebaseAdminDb, verifyFirebaseAdminRequest } from "./_firebase-admin.js";
import { assertWithinFirestoreLimit, readJsonBody, sendJson } from "./_http.js";

function toSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "category"
  );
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
      const [catsSnap, settingsSnap] = await Promise.all([
        db.collection("categories").orderBy("display_order", "asc").get(),
        db.collection("site_settings").doc("default").get(),
      ]);

      const categories = catsSnap.docs.map((d) => String(d.data().name ?? ""));
      const settings = settingsSnap.exists
        ? (settingsSnap.data() as Record<string, unknown>)
        : null;
      sendJson(res, 200, { categories, settings });
      return;
    }

    if (req.method === "PUT") {
      const body = await readJsonBody<{
        categories?: string[];
        settings?: Record<string, unknown>;
      }>(req);

      const settingsRef = db.collection("site_settings").doc("default");
      const existingSettingsSnap = await settingsRef.get();
      const existingSettings = existingSettingsSnap.exists
        ? (existingSettingsSnap.data() as Record<string, unknown>)
        : {};

      const incomingSettings =
        body.settings && typeof body.settings === "object" ? body.settings : {};
      const mergedSettings: Record<string, unknown> = {
        ...existingSettings,
        ...incomingSettings,
        id: "default",
        updated_at: new Date().toISOString(),
      };
      assertWithinFirestoreLimit(mergedSettings, "site_settings/default");

      const batch = db.batch();
      batch.set(settingsRef, mergedSettings, { merge: true });

      if (Array.isArray(body.categories)) {
        const existingCatsSnap = await db.collection("categories").get();
        const existingByName = new Map<string, { id: string; created_at: string }>();
        for (const d of existingCatsSnap.docs) {
          const data = d.data();
          existingByName.set(String(data.name ?? "").trim().toLowerCase(), {
            id: String(data.id ?? d.id),
            created_at: String(data.created_at ?? new Date().toISOString()),
          });
        }

        const nextNames = new Set(body.categories.map((n) => n.trim().toLowerCase()));
        // Only delete unreferenced removed categories; preserve referenced ones safely
        for (const d of existingCatsSnap.docs) {
          const nameKey = String(d.data().name ?? "").trim().toLowerCase();
          if (!nextNames.has(nameKey)) {
            const refs = await db
              .collection("projects")
              .where("category_id", "==", d.id)
              .limit(1)
              .get();
            if (!refs.empty) {
              sendJson(res, 409, {
                error: `Cannot remove category "${d.data().name}" while projects still reference it.`,
              });
              return;
            }
            batch.delete(d.ref);
          }
        }

        body.categories.forEach((rawName, idx) => {
          const name = rawName.trim();
          if (!name) return;
          const prev = existingByName.get(name.toLowerCase());
          const id = prev?.id || crypto.randomUUID();
          batch.set(
            db.collection("categories").doc(id),
            {
              id,
              name,
              slug: toSlug(name),
              display_order: idx + 1,
              created_at: prev?.created_at || new Date().toISOString(),
            },
            { merge: true },
          );
        });
      }

      await batch.commit();
      sendJson(res, 200, { settings: mergedSettings });
      return;
    }

    res.setHeader("Allow", "GET, PUT");
    sendJson(res, 405, { error: "Method not allowed" });
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : "Failed to process site settings request.",
    });
  }
}
