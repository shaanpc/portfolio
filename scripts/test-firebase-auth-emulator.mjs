#!/usr/bin/env node
/**
 * Phase 2B.3 Firebase Authentication & ImageKit Auth API Emulator Tests
 *
 * Run via:
 *   npx firebase emulators:exec --only auth,firestore --project shan-portfolio-1a396 "node scripts/test-firebase-auth-emulator.mjs"
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import { initializeApp, getApps, deleteApp } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import { getFirestore as getAdminDb } from "firebase-admin/firestore";

const PROJECT_ID = "shan-portfolio-1a396";
const ADMIN_EMAIL = "shanpc8303@gmail.com";
const ADMIN_PASS = "test-admin-pass-123";
const NON_ADMIN_EMAIL = "visitor@example.com";
const NON_ADMIN_PASS = "visitor-pass-123";

if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error(
    "FIREBASE_AUTH_EMULATOR_HOST and FIRESTORE_EMULATOR_HOST must be set; refusing to run.",
  );
}

async function bundleTs(entryRelPath, envOverrides = {}) {
  const cacheRoot = path.resolve(process.cwd(), "node_modules/.cache");
  fs.mkdirSync(cacheRoot, { recursive: true });
  const outDir = fs.mkdtempSync(path.join(cacheRoot, "fb-auth-test-"));
  const outFile = path.join(outDir, "bundle.mjs");

  await build({
    entryPoints: [path.resolve(process.cwd(), entryRelPath)],
    outfile: outFile,
    bundle: true,
    packages: "external",
    platform: "node",
    format: "esm",
    alias: {
      "@": path.resolve(process.cwd(), "src"),
    },
    define: {
      "import.meta.env.DEV": JSON.stringify(!envOverrides.PROD),
      "import.meta.env.PROD": JSON.stringify(Boolean(envOverrides.PROD)),
      "import.meta.env.VITE_CMS_AUTH_PROVIDER": JSON.stringify(
        envOverrides.VITE_CMS_AUTH_PROVIDER ?? "",
      ),
      "import.meta.env.VITE_USE_FIREBASE_EMULATOR": JSON.stringify(
        envOverrides.VITE_USE_FIREBASE_EMULATOR ?? "",
      ),
      "import.meta.env.VITE_FIREBASE_API_KEY": JSON.stringify("test-api-key"),
      "import.meta.env.VITE_FIREBASE_AUTH_DOMAIN": JSON.stringify(
        "shan-portfolio-1a396.firebaseapp.com",
      ),
      "import.meta.env.VITE_FIREBASE_PROJECT_ID": JSON.stringify(PROJECT_ID),
      "import.meta.env.VITE_FIREBASE_STORAGE_BUCKET": JSON.stringify(
        "shan-portfolio-1a396.firebasestorage.app",
      ),
      "import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID": JSON.stringify("681845886168"),
      "import.meta.env.VITE_FIREBASE_APP_ID": JSON.stringify("1:681845886168:web:test"),
      "import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_HOST": JSON.stringify(
        `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`,
      ),
      "import.meta.env.VITE_FIRESTORE_EMULATOR_HOST": JSON.stringify(
        process.env.FIRESTORE_EMULATOR_HOST,
      ),
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(""),
      "import.meta.env.VITE_SUPABASE_ANON_KEY": JSON.stringify(""),
      "import.meta.env.VITE_CMS_ADMIN_EMAIL": JSON.stringify(ADMIN_EMAIL),
    },
    logLevel: "silent",
  });

  const mod = await import(`file://${outFile.replace(/\\/g, "/")}`);
  return { mod, cleanup: () => fs.rmSync(outDir, { recursive: true, force: true }) };
}

async function invokeImageKitAuth(handler, method, authHeader) {
  let status = 0;
  let body = "";
  const req = {
    method,
    headers: authHeader ? { authorization: authHeader } : {},
  };
  const res = {
    set statusCode(val) {
      status = val;
    },
    get statusCode() {
      return status;
    },
    setHeader() {},
    end(chunk) {
      body = String(chunk || "");
    },
  };
  await handler(req, res);
  return { status, body: JSON.parse(body || "{}") };
}

async function run() {
  // 1. Provider switch safety & production configuration checks
  {
    const b = await bundleTs("src/lib/firebase-auth.ts", {
      VITE_CMS_AUTH_PROVIDER: "",
      VITE_USE_FIREBASE_EMULATOR: "false",
    });
    assert.equal(b.mod.getCmsAuthProvider(), "supabase");
    b.cleanup();
  }
  {
    const b = await bundleTs("src/lib/firebase-auth.ts", {
      PROD: true,
      VITE_CMS_AUTH_PROVIDER: "firebase",
      VITE_USE_FIREBASE_EMULATOR: "false",
    });
    assert.equal(b.mod.getCmsAuthProvider(), "firebase");
    b.cleanup();
  }
  {
    const b = await bundleTs("src/lib/firebase-auth.ts", {
      PROD: true,
      VITE_CMS_AUTH_PROVIDER: "firebase",
      VITE_USE_FIREBASE_EMULATOR: "true",
    });
    assert.throws(() => b.mod.getCmsAuthProvider(), /VITE_USE_FIREBASE_EMULATOR=true/);
    b.cleanup();
  }
  console.log("PASS 1: CMS auth provider supports prod Firebase (emulator=false), keeps supabase rollback, and blocks emulator in prod");

  // 2. Provision admin and non-admin users in Auth Emulator + run scripts/set-firebase-admin.mjs
  const adminApp = initializeApp({ projectId: PROJECT_ID }, "auth-test-admin");
  const adminAuth = getAdminAuth(adminApp);
  const adminDb = getAdminDb(adminApp);

  const adminUser = await adminAuth.createUser({
    email: ADMIN_EMAIL,
    password: ADMIN_PASS,
  });
  const visitorUser = await adminAuth.createUser({
    email: NON_ADMIN_EMAIL,
    password: NON_ADMIN_PASS,
  });

  execFileSync("node", ["scripts/set-firebase-admin.mjs"], {
    env: {
      ...process.env,
      CMS_ADMIN_EMAIL: ADMIN_EMAIL,
      FIREBASE_PROJECT_ID: PROJECT_ID,
    },
    stdio: "pipe",
  });
  console.log("PASS 2: Admin provisioned via scripts/set-firebase-admin.mjs");

  const fbAuthBundle = await bundleTs("src/lib/firebase-auth.ts", {
    PROD: false,
    VITE_CMS_AUTH_PROVIDER: "firebase",
    VITE_USE_FIREBASE_EMULATOR: "true",
  });
  const imageKitBundle = await bundleTs("api/imagekit-auth.ts");

  try {
    process.env.CMS_AUTH_PROVIDER = "firebase";
    process.env.CMS_ADMIN_EMAIL = ADMIN_EMAIL;
    process.env.FIREBASE_PROJECT_ID = PROJECT_ID;
    process.env.IMAGEKIT_PUBLIC_KEY = "public_test_key";
    process.env.IMAGEKIT_PRIVATE_KEY = "private_test_secret_key";
    process.env.IMAGEKIT_URL_ENDPOINT = "https://ik.imagekit.io/test";

    // 3. Unauthenticated session & login/persistence/logout
    const initialSession = await fbAuthBundle.mod.getFirebaseCmsSession();
    assert.equal(initialSession.authenticated, false);

    let expiredCalls = 0;
    const unsub = fbAuthBundle.mod.subscribeFirebaseCmsAuthChange(
      () => {
        expiredCalls += 1;
      },
      () => false,
    );

    const loginRes = await fbAuthBundle.mod.loginFirebaseCms({
      email: ADMIN_EMAIL,
      password: ADMIN_PASS,
    });
    assert.equal(loginRes.authenticated, true);
    assert.equal(loginRes.mode, "firebase");
    assert.equal(loginRes.email, ADMIN_EMAIL);

    const persistedSession = await fbAuthBundle.mod.getFirebaseCmsSession();
    assert.equal(persistedSession.authenticated, true);
    assert.equal(persistedSession.email, ADMIN_EMAIL);

    const adminToken = await fbAuthBundle.mod.getFirebaseCmsBearerToken(true);
    assert.ok(adminToken && adminToken.length > 20);
    console.log("PASS 3: Admin login, session persistence, and ID token retrieval succeeded");

    // 4. ImageKit Auth API: unauthorized, authorized, and revoked token checks
    const unauthRes = await invokeImageKitAuth(imageKitBundle.mod.default, "POST", null);
    assert.equal(unauthRes.status, 401);

    const badTokenRes = await invokeImageKitAuth(
      imageKitBundle.mod.default,
      "POST",
      "Bearer invalid.token.value",
    );
    assert.equal(badTokenRes.status, 401);

    const okIkRes = await invokeImageKitAuth(
      imageKitBundle.mod.default,
      "POST",
      `Bearer ${adminToken}`,
    );
    assert.equal(okIkRes.status, 200);
    assert.ok(okIkRes.body.token);
    assert.ok(okIkRes.body.signature);
    assert.ok(okIkRes.body.expire);
    assert.equal(okIkRes.body.publicKey, "public_test_key");
    assert.equal(JSON.stringify(okIkRes.body).includes("private_test_secret_key"), false);

    // Revoke refresh tokens and verify verifyIdToken(token, true) rejects it
    await adminAuth.revokeRefreshTokens(adminUser.uid);
    const revokedRes = await invokeImageKitAuth(
      imageKitBundle.mod.default,
      "POST",
      `Bearer ${adminToken}`,
    );
    assert.equal(revokedRes.status, 401);
    console.log("PASS 4: ImageKit auth API verified (200 admin, 401 unauth/bad/revoked, no private key)");

    // 5. Logout triggers auth state change & clears session
    await fbAuthBundle.mod.logoutFirebaseCms();
    await new Promise((r) => setTimeout(r, 150));
    const afterLogout = await fbAuthBundle.mod.getFirebaseCmsSession();
    assert.equal(afterLogout.authenticated, false);
    assert.ok(expiredCalls >= 1);
    unsub();
    console.log("PASS 5: Logout cleared session and notified auth subscriber");

    // 6. Non-admin user rejected
    await assert.rejects(
      fbAuthBundle.mod.loginFirebaseCms({
        email: NON_ADMIN_EMAIL,
        password: NON_ADMIN_PASS,
      }),
      /Access denied/,
    );
    const afterNonAdmin = await fbAuthBundle.mod.getFirebaseCmsSession();
    assert.equal(afterNonAdmin.authenticated, false);

    // Non-admin user with forged/other email also rejected by ImageKit API even if given custom claim
    await adminAuth.setCustomUserClaims(visitorUser.uid, { admin: true });
    // Sign in via REST API on Auth Emulator to get visitor ID token
    const restRes = await fetch(
      `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=test`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: NON_ADMIN_EMAIL,
          password: NON_ADMIN_PASS,
          returnSecureToken: true,
        }),
      },
    );
    const { idToken: visitorToken } = await restRes.json();
    const visitorIkRes = await invokeImageKitAuth(
      imageKitBundle.mod.default,
      "POST",
      `Bearer ${visitorToken}`,
    );
    assert.equal(visitorIkRes.status, 403);

    // 7. Admin allowlist enforcement: remove cms_admins doc and verify rejection
    await adminDb.collection("cms_admins").doc(ADMIN_EMAIL).delete();
    await assert.rejects(
      fbAuthBundle.mod.loginFirebaseCms({
        email: ADMIN_EMAIL,
        password: ADMIN_PASS,
      }),
      /not authorized in Firestore cms_admins/,
    );
    console.log("PASS 6: Non-admin rejection and cms_admins allowlist enforcement verified");
    console.log("ALL_FIREBASE_AUTH_EMULATOR_TESTS_PASSED");
  } finally {
    fbAuthBundle.cleanup();
    imageKitBundle.cleanup();
    for (const a of getApps()) {
      await deleteApp(a).catch(() => {});
    }
  }
}

run().catch((err) => {
  console.error("AUTH TEST FAILED:", err);
  process.exit(1);
});
