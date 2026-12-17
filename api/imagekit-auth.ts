import crypto from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { isFirebaseAdminConfigured, verifyFirebaseAdminRequest } from "./_firebase-admin.js";

function shouldUseFirebaseAdminAuth(): boolean {
  const provider = (process.env.CMS_AUTH_PROVIDER || "").trim().toLowerCase();
  if (provider === "firebase") return true;
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.FIRESTORE_EMULATOR_HOST) {
    return true;
  }
  const hasSupabase = Boolean(
    (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "").trim(),
  );
  return isFirebaseAdminConfigured() && !hasSupabase;
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.end(JSON.stringify(payload));
}

function getBearerToken(req: IncomingMessage): string | null {
  const raw = req.headers.authorization;
  const header = Array.isArray(raw) ? raw[0] : raw;
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

async function verifySupabaseAdminSession(accessToken: string): Promise<
  { ok: true; email: string } | { ok: false; status: number; reason: string }
> {
  const supabaseUrl = (
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const supabaseAnonKey = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ""
  ).trim();
  const configuredAdminEmail = (
    process.env.VITE_CMS_ADMIN_EMAIL ||
    process.env.CMS_ADMIN_EMAIL ||
    ""
  )
    .trim()
    .toLowerCase();

  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      ok: false,
      status: 500,
      reason: "Supabase environment variables are not configured on the server.",
    };
  }

  let userEmail = "";
  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!userRes.ok) {
      return {
        ok: false,
        status: 401,
        reason: "Invalid or expired Supabase session. Please sign in again.",
      };
    }
    const user = (await userRes.json()) as { email?: string | null };
    userEmail = (user.email ?? "").trim().toLowerCase();
  } catch (error) {
    return {
      ok: false,
      status: 502,
      reason:
        error instanceof Error
          ? `Failed to verify Supabase session: ${error.message}`
          : "Failed to verify Supabase session.",
    };
  }

  if (!userEmail) {
    return {
      ok: false,
      status: 403,
      reason: "Authenticated user has no email address.",
    };
  }

  if (configuredAdminEmail && userEmail !== configuredAdminEmail) {
    return {
      ok: false,
      status: 403,
      reason: `Access denied for "${userEmail}".`,
    };
  }

  try {
    const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/is_cms_admin`, {
      method: "POST",
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    if (!rpcRes.ok) {
      return {
        ok: false,
        status: 403,
        reason: "CMS admin verification failed.",
      };
    }
    const isAdmin = (await rpcRes.json()) as unknown;
    if (isAdmin !== true) {
      return {
        ok: false,
        status: 403,
        reason: `"${userEmail}" is not authorized in public.cms_admins.`,
      };
    }
  } catch (error) {
    return {
      ok: false,
      status: 502,
      reason:
        error instanceof Error
          ? `Admin verification request failed: ${error.message}`
          : "Admin verification request failed.",
    };
  }

  return { ok: true, email: userEmail };
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  const publicKey = (process.env.IMAGEKIT_PUBLIC_KEY || "").trim();
  const privateKey = (process.env.IMAGEKIT_PRIVATE_KEY || "").trim();
  const urlEndpoint = (process.env.IMAGEKIT_URL_ENDPOINT || "").trim().replace(/\/+$/, "");

  if (!publicKey || !privateKey || !urlEndpoint) {
    sendJson(res, 500, {
      error:
        "ImageKit environment variables (IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, IMAGEKIT_URL_ENDPOINT) are not configured.",
    });
    return;
  }

  if (shouldUseFirebaseAdminAuth()) {
    const authResult = await verifyFirebaseAdminRequest(req);
    if (!authResult.ok) {
      sendJson(res, authResult.status, { error: authResult.error });
      return;
    }
  } else {
    const accessToken = getBearerToken(req);
    if (!accessToken) {
      sendJson(res, 401, { error: "Missing Authorization Bearer token." });
      return;
    }

    const adminCheck = await verifySupabaseAdminSession(accessToken);
    if (!adminCheck.ok) {
      sendJson(res, adminCheck.status, { error: adminCheck.reason });
      return;
    }
  }

  const token = crypto.randomUUID();
  const expire = Math.floor(Date.now() / 1000) + 60 * 10; // 10 minutes
  const signature = crypto
    .createHmac("sha1", privateKey)
    .update(`${token}${expire}`)
    .digest("hex");

  sendJson(res, 200, {
    token,
    expire,
    signature,
    publicKey,
    urlEndpoint,
  });
}
