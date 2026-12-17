import type { IncomingMessage } from "node:http";
import { cert, getApp, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth, type DecodedIdToken } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

let adminApp: App | null = null;

function isEmulatorRuntime(): boolean {
  return Boolean(
    process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.FIRESTORE_EMULATOR_HOST,
  );
}

export function isFirebaseAdminConfigured(): boolean {
  if (isEmulatorRuntime()) {
    return Boolean(
      (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || "").trim(),
    );
  }
  return Boolean(
    process.env.FIREBASE_PROJECT_ID?.trim() &&
      process.env.FIREBASE_CLIENT_EMAIL?.trim() &&
      process.env.FIREBASE_PRIVATE_KEY?.trim(),
  );
}

export function getFirebaseAdminApp(): App {
  if (adminApp) return adminApp;
  const existingDefault = getApps().find((a) => a.name === "[DEFAULT]");
  if (existingDefault) {
    adminApp = existingDefault;
    return adminApp;
  }

  const projectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    ""
  ).trim();

  if (isEmulatorRuntime()) {
    if (!projectId) {
      throw new Error("FIREBASE_PROJECT_ID is required when using Firebase Emulators.");
    }
    adminApp = initializeApp({ projectId });
    return adminApp;
  }

  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || "").trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n").trim();

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "Firebase Admin credentials (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY) are not configured.",
    );
  }

  adminApp = initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
    projectId,
  });
  return adminApp;
}

export function getFirebaseAdminAuth(): Auth {
  return getAuth(getFirebaseAdminApp());
}

export function getFirebaseAdminDb(): Firestore {
  return getFirestore(getFirebaseAdminApp());
}

export function extractBearerToken(req: IncomingMessage): string | null {
  const raw = req.headers.authorization;
  const header = Array.isArray(raw) ? raw[0] : raw;
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

export type AdminVerificationResult =
  | { ok: true; uid: string; email: string; token: DecodedIdToken }
  | { ok: false; status: number; error: string };

/**
 * Verifies a Firebase ID token and enforces server-only CMS_ADMIN_EMAIL,
 * the `admin: true` custom claim, and existence in Firestore `cms_admins/{email}`.
 */
export async function verifyFirebaseAdminRequest(
  req: IncomingMessage,
): Promise<AdminVerificationResult> {
  if (!isFirebaseAdminConfigured()) {
    return {
      ok: false,
      status: 500,
      error: "Firebase Admin SDK is not configured on the server.",
    };
  }

  const idToken = extractBearerToken(req);
  if (!idToken) {
    return { ok: false, status: 401, error: "Missing Authorization Bearer token." };
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await getFirebaseAdminAuth().verifyIdToken(idToken, true);
  } catch {
    return {
      ok: false,
      status: 401,
      error: "Invalid or expired Firebase session. Please sign in again.",
    };
  }

  const email = (decoded.email ?? "").trim().toLowerCase();
  if (!email) {
    return { ok: false, status: 403, error: "Authenticated account has no email." };
  }

  const expectedAdminEmail = (process.env.CMS_ADMIN_EMAIL || "").trim().toLowerCase();
  if (!expectedAdminEmail) {
    return {
      ok: false,
      status: 500,
      error: "Server-only CMS_ADMIN_EMAIL is not configured.",
    };
  }

  if (email !== expectedAdminEmail) {
    return { ok: false, status: 403, error: "Access denied for this account." };
  }

  if (decoded.admin !== true) {
    return {
      ok: false,
      status: 403,
      error: "Missing required admin custom claim.",
    };
  }

  try {
    const adminSnap = await getFirebaseAdminDb().collection("cms_admins").doc(email).get();
    if (!adminSnap.exists || adminSnap.data()?.role !== "admin") {
      return {
        ok: false,
        status: 403,
        error: "Account is not listed in cms_admins.",
      };
    }
  } catch {
    return {
      ok: false,
      status: 502,
      error: "Failed to verify cms_admins allowlist in Firestore.",
    };
  }

  return { ok: true, uid: decoded.uid, email, token: decoded };
}
