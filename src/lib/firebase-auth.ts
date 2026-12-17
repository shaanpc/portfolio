import { onAuthStateChanged, type User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import {
  getFirebaseAuth,
  getFirebaseDb,
  getFirebaseIdToken,
  isFirebaseConfigured,
  isFirebaseEmulatorFlagSet,
  signInFirebaseEmail,
  signOutFirebase,
} from "./firebase";
import { isAuthorizedAdminEmail } from "./supabase";

export type CmsAuthProvider = "supabase" | "firebase";

export interface FirebaseCmsSession {
  authenticated: boolean;
  mode: "firebase";
  email?: string;
}

/**
 * Resolves the active CMS authentication provider.
 * Defaults to "supabase" for production safety. "firebase" is restricted to
 * local development with the Firebase Emulator Suite enabled until cutover.
 */
export function getCmsAuthProvider(): CmsAuthProvider {
  const raw = (import.meta.env?.VITE_CMS_AUTH_PROVIDER as string | undefined)
    ?.trim()
    .toLowerCase();

  if (!raw || raw === "supabase") {
    return "supabase";
  }

  if (raw !== "firebase") {
    throw new Error(
      `Unsupported VITE_CMS_AUTH_PROVIDER="${raw}". Expected "supabase" or "firebase".`,
    );
  }

  if (import.meta.env?.PROD && isFirebaseEmulatorFlagSet) {
    throw new Error(
      "Refusing to run: VITE_USE_FIREBASE_EMULATOR=true cannot be enabled in a production build.",
    );
  }

  if (!isFirebaseConfigured) {
    throw new Error(
      "Firebase CMS authentication requires VITE_FIREBASE_API_KEY, VITE_FIREBASE_PROJECT_ID, and VITE_FIREBASE_APP_ID.",
    );
  }

  return "firebase";
}

async function verifyFirebaseAdminUser(
  user: User,
): Promise<{ ok: true; email: string } | { ok: false; reason: string }> {
  const email = (user.email ?? "").trim().toLowerCase();
  if (!email) {
    return { ok: false, reason: "Authenticated Firebase account has no email address." };
  }

  if (!isAuthorizedAdminEmail(email)) {
    return { ok: false, reason: `Access denied for "${email}".` };
  }

  try {
    const tokenResult = await user.getIdTokenResult(true);
    if (tokenResult.claims.admin !== true) {
      return {
        ok: false,
        reason: `Account "${email}" does not have the required admin custom claim.`,
      };
    }
  } catch (err) {
    return {
      ok: false,
      reason:
        err instanceof Error
          ? `Failed to verify Firebase admin token: ${err.message}`
          : "Failed to verify Firebase admin token.",
    };
  }

  const db = getFirebaseDb();
  if (!db) {
    return { ok: false, reason: "Firestore is not configured." };
  }

  try {
    const adminSnap = await getDoc(doc(db, "cms_admins", email));
    if (!adminSnap.exists() || adminSnap.data()?.role !== "admin") {
      return {
        ok: false,
        reason: `Account "${email}" is not authorized in Firestore cms_admins.`,
      };
    }
  } catch (err) {
    return {
      ok: false,
      reason:
        err instanceof Error
          ? `Failed to verify cms_admins allowlist: ${err.message}`
          : "Failed to verify cms_admins allowlist.",
    };
  }

  return { ok: true, email };
}

export async function getFirebaseCmsSession(
  isSuppressed?: () => boolean,
): Promise<FirebaseCmsSession> {
  getCmsAuthProvider();
  const auth = getFirebaseAuth();
  if (!auth) return { authenticated: false, mode: "firebase" };

  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    return { authenticated: false, mode: "firebase" };
  }

  const check = await verifyFirebaseAdminUser(user);
  if (!check.ok) {
    if (!isSuppressed?.()) {
      await signOutFirebase().catch(() => {});
    }
    return { authenticated: false, mode: "firebase" };
  }

  return {
    authenticated: true,
    mode: "firebase",
    email: check.email,
  };
}

export async function loginFirebaseCms(params: {
  email?: string;
  password: string;
}): Promise<FirebaseCmsSession> {
  getCmsAuthProvider();
  const trimmedEmail = params.email?.trim();
  if (!trimmedEmail) {
    throw new Error("Admin email is required.");
  }

  const user = await signInFirebaseEmail(trimmedEmail, params.password);
  const check = await verifyFirebaseAdminUser(user);
  if (!check.ok) {
    await signOutFirebase().catch(() => {});
    throw new Error(check.reason);
  }

  return {
    authenticated: true,
    mode: "firebase",
    email: check.email,
  };
}

export async function logoutFirebaseCms(): Promise<void> {
  getCmsAuthProvider();
  await signOutFirebase();
}

export function subscribeFirebaseCmsAuthChange(
  onExpired: () => void,
  isSuppressed: () => boolean,
): () => void {
  if (getCmsAuthProvider() !== "firebase") return () => {};
  const auth = getFirebaseAuth();
  if (!auth) return () => {};

  let hadUser = Boolean(auth.currentUser);
  return onAuthStateChanged(auth, (user) => {
    if (isSuppressed()) {
      hadUser = Boolean(user);
      return;
    }
    if (hadUser && !user) {
      onExpired();
    }
    hadUser = Boolean(user);
  });
}

export async function getFirebaseCmsBearerToken(forceRefresh = false): Promise<string | null> {
  getCmsAuthProvider();
  return getFirebaseIdToken(forceRefresh);
}
