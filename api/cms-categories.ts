import crypto from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { getFirebaseAdminDb, verifyFirebaseAdminRequest } from "./_firebase-admin.js";
import { readJsonBody, sendJson } from "./_http.js";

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
      const snap = await db.collection("categories").orderBy("display_order", "asc").get();
      const categories = snap.docs.map((d) => ({
        ...d.data(),
        id: String(d.data().id ?? d.id),
      }));
      sendJson(res, 200, { categories });
      return;
    }

    if (req.method === "POST" || req.method === "PUT") {
      const body = await readJsonBody<{
        id?: string;
        name?: string;
        slug?: string;
        display_order?: number;
      }>(req);

      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name) {
        sendJson(res, 400, { error: "Category name is required." });
        return;
      }

      const id = (typeof body.id === "string" && body.id.trim()) || crypto.randomUUID();
      const slug = toSlug(typeof body.slug === "string" && body.slug.trim() ? body.slug : name);
      const existingSnap = await db.collection("categories").doc(id).get();
      const existing = existingSnap.exists ? existingSnap.data() : undefined;

      const catData = {
        id,
        name,
        slug,
        display_order:
          typeof body.display_order === "number" && Number.isFinite(body.display_order)
            ? Math.round(body.display_order)
            : typeof existing?.display_order === "number"
              ? existing.display_order
              : (await db.collection("categories").get()).size + 1,
        created_at:
          (typeof existing?.created_at === "string" && existing.created_at) ||
          new Date().toISOString(),
      };

      const batch = db.batch();
      batch.set(db.collection("categories").doc(id), catData, { merge: true });

      // Keep denormalized category_name in sync on referencing projects when renamed
      if (existing && existing.name !== name) {
        const refsSnap = await db
          .collection("projects")
          .where("category_id", "==", id)
          .get();
        for (const p of refsSnap.docs) {
          batch.update(p.ref, {
            category_name: name,
            updated_at: new Date().toISOString(),
          });
        }
      }

      await batch.commit();
      sendJson(res, 200, { category: catData });
      return;
    }

    if (req.method === "DELETE") {
      const urlObj = new URL(req.url || "/", "http://localhost");
      const id = urlObj.searchParams.get("id")?.trim() || "";
      const retargetTo = urlObj.searchParams.get("retargetTo")?.trim() || "";

      if (!id) {
        sendJson(res, 400, { error: "Category id is required." });
        return;
      }

      const catRef = db.collection("categories").doc(id);
      const catSnap = await catRef.get();
      if (!catSnap.exists) {
        sendJson(res, 404, { error: "Category not found." });
        return;
      }

      const referencingSnap = await db
        .collection("projects")
        .where("category_id", "==", id)
        .get();

      if (!referencingSnap.empty) {
        if (!retargetTo) {
          sendJson(res, 409, {
            error: `Cannot delete category "${catSnap.data()?.name}" because ${referencingSnap.size} project(s) still reference it.`,
            referencingCount: referencingSnap.size,
          });
          return;
        }

        const targetSnap = await db.collection("categories").doc(retargetTo).get();
        if (!targetSnap.exists) {
          sendJson(res, 400, { error: "Target reassignment category does not exist." });
          return;
        }

        const batch = db.batch();
        const targetName = String(targetSnap.data()?.name ?? "Branding & Identity");
        for (const proj of referencingSnap.docs) {
          batch.update(proj.ref, {
            category_id: retargetTo,
            category_name: targetName,
            updated_at: new Date().toISOString(),
          });
        }
        batch.delete(catRef);
        await batch.commit();
        sendJson(res, 200, { deletedId: id, reassignedProjects: referencingSnap.size });
        return;
      }

      await catRef.delete();
      sendJson(res, 200, { deletedId: id, reassignedProjects: 0 });
      return;
    }

    res.setHeader("Allow", "GET, POST, PUT, DELETE");
    sendJson(res, 405, { error: "Method not allowed" });
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : "Failed to process category request.",
    });
  }
}
