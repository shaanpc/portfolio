import type { IncomingMessage, ServerResponse } from "node:http";
import { verifyFirebaseAdminRequest } from "./_firebase-admin.js";
import { readJsonBody, sendJson } from "./_http.js";

/**
 * Deletes an ImageKit asset by URL after verifying Firebase admin authorization.
 * Never exposes IMAGEKIT_PRIVATE_KEY to frontend code.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  const authResult = await verifyFirebaseAdminRequest(req);
  if (!authResult.ok) {
    sendJson(res, authResult.status, { error: authResult.error });
    return;
  }

  const privateKey = (process.env.IMAGEKIT_PRIVATE_KEY || "").trim();
  const urlEndpoint = (process.env.IMAGEKIT_URL_ENDPOINT || "").trim().replace(/\/+$/, "");

  if (!privateKey || !urlEndpoint) {
    sendJson(res, 500, { error: "ImageKit server credentials are not configured." });
    return;
  }

  try {
    const body = await readJsonBody<{ url?: string }>(req);
    const targetUrl = typeof body.url === "string" ? body.url.trim() : "";
    if (!targetUrl || !targetUrl.startsWith(urlEndpoint)) {
      sendJson(res, 200, { skipped: true, reason: "URL does not belong to ImageKit endpoint." });
      return;
    }

    const relativePath = decodeURIComponent(
      targetUrl.slice(urlEndpoint.length).split("?")[0],
    );
    const fileName = relativePath.split("/").filter(Boolean).pop();
    if (!fileName) {
      sendJson(res, 200, { skipped: true });
      return;
    }

    const authHeader = `Basic ${Buffer.from(`${privateKey}:`).toString("base64")}`;
    const searchUrl = `https://api.imagekit.io/v1/files?searchQuery=${encodeURIComponent(
      `name = "${fileName.replace(/"/g, "")}"`,
    )}&limit=5`;

    const searchRes = await fetch(searchUrl, {
      headers: { Authorization: authHeader },
    });
    if (!searchRes.ok) {
      sendJson(res, 502, { error: `ImageKit file lookup failed (${searchRes.status}).` });
      return;
    }

    const files = (await searchRes.json()) as Array<{
      fileId?: string;
      filePath?: string;
      url?: string;
    }>;
    const match = files.find(
      (f) => f.filePath === relativePath || f.url?.split("?")[0] === targetUrl.split("?")[0],
    );
    if (!match?.fileId) {
      sendJson(res, 200, { deleted: false, reason: "File not found on ImageKit." });
      return;
    }

    const delRes = await fetch(`https://api.imagekit.io/v1/files/${encodeURIComponent(match.fileId)}`, {
      method: "DELETE",
      headers: { Authorization: authHeader },
    });
    if (!delRes.ok) {
      sendJson(res, 502, { error: `ImageKit delete failed (${delRes.status}).` });
      return;
    }

    sendJson(res, 200, { deleted: true, fileId: match.fileId });
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : "Failed to delete ImageKit file.",
    });
  }
}
