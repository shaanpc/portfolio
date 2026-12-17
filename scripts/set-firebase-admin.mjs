#!/usr/bin/env node
/**
 * One-time / idempotent script to assign the `{ admin: true }` custom claim
 * to an existing Firebase Auth user and register their lowercase email in
 * Firestore `cms_admins/{email}`.
 *
 * Works against both the Firebase Emulator Suite (`FIREBASE_AUTH_EMULATOR_HOST`
 * + `FIRESTORE_EMULATOR_HOST`) and production (`FIREBASE_PROJECT_ID`,
 * `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`).
 *
 * Never prints tokens, private keys, or passwords.
 */
import { cert, getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const adminEmail = (process.env.CMS_ADMIN_EMAIL || "").trim().toLowerCase();
if (!adminEmail) {
  console.error("Error: CMS_ADMIN_EMAIL environment variable is required.");
  process.exit(1);
}

const isEmulator = Boolean(
  process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.FIRESTORE_EMULATOR_HOST,
);
const projectId = (
  process.env.FIREBASE_PROJECT_ID ||
  process.env.VITE_FIREBASE_PROJECT_ID ||
  ""
).trim();

if (!projectId) {
  console.error("Error: FIREBASE_PROJECT_ID (or VITE_FIREBASE_PROJECT_ID) is required.");
  process.exit(1);
}

let app;
if (getApps().length > 0) {
  app = getApp();
} else if (isEmulator) {
  app = initializeApp({ projectId });
} else {
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || "").trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n").trim();
  if (!clientEmail || !privateKey) {
    console.error(
      "Error: FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY are required outside the Emulator.",
    );
    process.exit(1);
  }
  app = initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
    projectId,
  });
}

async function main() {
  const auth = getAuth(app);
  const db = getFirestore(app);

  const user = await auth.getUserByEmail(adminEmail);
  const existingClaims = user.customClaims || {};
  await auth.setCustomUserClaims(user.uid, { ...existingClaims, admin: true });

  await db.collection("cms_admins").doc(adminEmail).set(
    {
      email: adminEmail,
      role: "admin",
      updated_at: new Date().toISOString(),
    },
    { merge: true },
  );

  console.log(`Admin custom claim and cms_admins allowlist verified for ${adminEmail}.`);
}

main().catch((err) => {
  console.error("Failed to configure Firebase admin:", err instanceof Error ? err.message : err);
  process.exit(1);
});
