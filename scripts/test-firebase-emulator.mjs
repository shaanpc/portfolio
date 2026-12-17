#!/usr/bin/env node
/**
 * Phase 1 Firebase Emulator Suite Verification Tests
 * Run via: npx firebase emulators:exec --only auth,firestore "node scripts/test-firebase-emulator.mjs"
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  doc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  setDoc,
  deleteDoc,
  writeBatch,
} from "firebase/firestore";
import { initializeApp, getApps, deleteApp } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore as getAdminDb } from "firebase-admin/firestore";

const PROJECT_ID = "shan-portfolio-1a396";
const ADMIN_EMAIL = "shanpc8303@gmail.com";
const OTHER_EMAIL = "visitor@example.com";

async function run() {
  const rules = fs.readFileSync(path.resolve(process.cwd(), "firestore.rules"), "utf8");
  const testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: "127.0.0.1",
      port: 8080,
    },
  });

  // Ensure Admin SDK points at local emulators
  process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
  process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
  process.env.FIREBASE_PROJECT_ID = PROJECT_ID;
  process.env.CMS_ADMIN_EMAIL = ADMIN_EMAIL;

  for (const app of getApps()) await deleteApp(app);
  const adminApp = initializeApp({ projectId: PROJECT_ID });
  const adminAuth = getAdminAuth(adminApp);
  const adminDb = getAdminDb(adminApp);

  try {
    await testEnv.clearFirestore();

    // Seed baseline data using rules-disabled admin context
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "cms_admins", ADMIN_EMAIL), {
        email: ADMIN_EMAIL,
        role: "admin",
        created_at: new Date().toISOString(),
      });
      await setDoc(doc(db, "categories", "cat-1"), {
        id: "cat-1",
        name: "Branding & Identity",
        slug: "branding-identity",
        display_order: 1,
      });
      await setDoc(doc(db, "site_settings", "default"), {
        id: "default",
        owner_name: "Shan pc",
      });
      await setDoc(doc(db, "projects", "proj-pub"), {
        id: "proj-pub",
        title: "Published Project",
        slug: "published-project",
        status: "published",
        cover_image_url: "https://ik.imagekit.io/n7e2dbkldx/sample.png",
        display_order: 1,
        likes_count: 0,
        is_featured: true,
        created_at: new Date().toISOString(),
      });
      await setDoc(doc(db, "projects", "proj-draft"), {
        id: "proj-draft",
        title: "Draft Project",
        slug: "draft-project",
        status: "draft",
        cover_image_url: "https://ik.imagekit.io/n7e2dbkldx/draft.png",
        display_order: 2,
        likes_count: 0,
        is_featured: false,
        created_at: new Date().toISOString(),
      });
      await setDoc(doc(db, "project_images", "img-pub"), {
        id: "img-pub",
        project_id: "proj-pub",
        project_status: "published",
        image_type: "gallery",
        image_url: "https://ik.imagekit.io/n7e2dbkldx/g1.png",
        display_order: 1,
      });
      await setDoc(doc(db, "project_images", "img-draft"), {
        id: "img-draft",
        project_id: "proj-draft",
        project_status: "draft",
        image_type: "gallery",
        image_url: "https://ik.imagekit.io/n7e2dbkldx/g2.png",
        display_order: 1,
      });
      await setDoc(doc(db, "project_likes", "proj-pub__visitor_12345678"), {
        project_id: "proj-pub",
        project_slug: "published-project",
        visitor_id: "visitor_12345678",
        created_at: new Date().toISOString(),
      });
    });

    const anonDb = testEnv.unauthenticatedContext().firestore();
    const nonAdminDb = testEnv
      .authenticatedContext("user-visitor", { email: OTHER_EMAIL, admin: false })
      .firestore();
    const adminNoClaimDb = testEnv
      .authenticatedContext("user-admin-noclaim", { email: ADMIN_EMAIL })
      .firestore();
    const adminDbClient = testEnv
      .authenticatedContext("user-admin", { email: ADMIN_EMAIL, admin: true })
      .firestore();

    // 1. Public reads
    await assertSucceeds(getDoc(doc(anonDb, "projects", "proj-pub")));
    await assertSucceeds(
      getDocs(query(collection(anonDb, "projects"), where("status", "==", "published"))),
    );
    await assertSucceeds(getDoc(doc(anonDb, "project_images", "img-pub")));
    await assertSucceeds(getDoc(doc(anonDb, "categories", "cat-1")));
    await assertSucceeds(getDoc(doc(anonDb, "site_settings", "default")));
    console.log("PASS: Public published-project, image, category, and settings reads");

    // 2. Public draft & private denials
    await assertFails(getDoc(doc(anonDb, "projects", "proj-draft")));
    await assertFails(getDoc(doc(anonDb, "project_images", "img-draft")));
    await assertFails(getDoc(doc(anonDb, "cms_admins", ADMIN_EMAIL)));
    await assertFails(getDoc(doc(anonDb, "project_likes", "proj-pub__visitor_12345678")));
    await assertFails(
      setDoc(doc(anonDb, "project_likes", "proj-pub__attacker123"), {
        project_id: "proj-pub",
        visitor_id: "attacker123",
      }),
    );
    console.log("PASS: Public draft-project, draft-image, cms_admins, and project_likes denials");

    // 3. Unauthorized CMS writes denied
    await assertFails(
      setDoc(doc(nonAdminDb, "projects", "proj-evil"), {
        id: "proj-evil",
        title: "Evil",
        slug: "evil",
        status: "published",
        cover_image_url: "https://example.com/x.png",
        display_order: 99,
        likes_count: 0,
        is_featured: false,
      }),
    );
    await assertFails(
      setDoc(doc(adminNoClaimDb, "projects", "proj-evil2"), {
        id: "proj-evil2",
        title: "Evil2",
        slug: "evil2",
        status: "published",
        cover_image_url: "https://example.com/x.png",
        display_order: 99,
        likes_count: 0,
        is_featured: false,
      }),
    );
    console.log("PASS: Non-admin and missing-claim CMS writes denied");

    // 4. Admin CRUD + atomic batch unpublish sync
    await assertSucceeds(getDoc(doc(adminDbClient, "projects", "proj-draft")));
    await assertSucceeds(
      setDoc(doc(adminDbClient, "projects", "proj-new"), {
        id: "proj-new",
        title: "Admin Created",
        slug: "admin-created",
        status: "published",
        cover_image_url: "https://ik.imagekit.io/n7e2dbkldx/new.png",
        display_order: 3,
        likes_count: 0,
        is_featured: false,
      }),
    );
    await assertSucceeds(deleteDoc(doc(adminDbClient, "projects", "proj-new")));

    const batch = writeBatch(adminDbClient);
    batch.update(doc(adminDbClient, "projects", "proj-pub"), { status: "draft" });
    batch.update(doc(adminDbClient, "project_images", "img-pub"), { project_status: "draft" });
    await assertSucceeds(batch.commit());
    await assertFails(getDoc(doc(anonDb, "projects", "proj-pub")));
    await assertFails(getDoc(doc(anonDb, "project_images", "img-pub")));
    // Restore published state for like transaction tests
    const restoreBatch = writeBatch(adminDbClient);
    restoreBatch.update(doc(adminDbClient, "projects", "proj-pub"), { status: "published" });
    restoreBatch.update(doc(adminDbClient, "project_images", "img-pub"), {
      project_status: "published",
    });
    await assertSucceeds(restoreBatch.commit());
    console.log("PASS: Admin CRUD and atomic writeBatch publish/unpublish sync");

    // 5. Auth Emulator + Admin custom claim + verifyFirebaseAdminRequest test
    const createdAdmin = await adminAuth.createUser({
      email: ADMIN_EMAIL,
      password: "TestPassword!2026",
    });
    await adminAuth.setCustomUserClaims(createdAdmin.uid, { admin: true });
    const createdVisitor = await adminAuth.createUser({
      email: OTHER_EMAIL,
      password: "TestPassword!2026",
    });

    const signInEmulator = async (email, password) => {
      const res = await fetch(
        "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-key",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, returnSecureToken: true }),
        },
      );
      const data = await res.json();
      assert.ok(data.idToken, `Expected idToken for ${email}`);
      return data.idToken;
    };

    const adminToken = await signInEmulator(ADMIN_EMAIL, "TestPassword!2026");
    const visitorToken = await signInEmulator(OTHER_EMAIL, "TestPassword!2026");

    const decodedAdmin = await adminAuth.verifyIdToken(adminToken, true);
    assert.equal(decodedAdmin.admin, true);
    assert.equal(decodedAdmin.email, ADMIN_EMAIL);

    const decodedVisitor = await adminAuth.verifyIdToken(visitorToken, true);
    assert.notEqual(decodedVisitor.admin, true);
    assert.ok(createdVisitor.uid);
    console.log("PASS: Firebase Auth Emulator sign-in & admin custom claim verification");

    // 6. Concurrent transactional likes test (FieldValue.increment)
    const toggleLikeTx = async (slug, visitorId) => {
      return adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(
          adminDb.collection("projects").where("slug", "==", slug).limit(1),
        );
        const projDoc = snap.docs[0];
        assert.ok(projDoc && projDoc.data().status === "published");
        const likeRef = adminDb.collection("project_likes").doc(`${projDoc.id}__${visitorId}`);
        const likeSnap = await tx.get(likeRef);
        const cur = Math.max(0, Number(projDoc.data().likes_count || 0));
        if (likeSnap.exists) {
          tx.delete(likeRef);
          if (cur > 0) tx.update(projDoc.ref, { likes_count: FieldValue.increment(-1) });
          return false;
        }
        tx.set(likeRef, {
          project_id: projDoc.id,
          project_slug: slug,
          visitor_id: visitorId,
          created_at: new Date().toISOString(),
        });
        tx.update(projDoc.ref, { likes_count: FieldValue.increment(1) });
        return true;
      });
    };

    // 5 concurrent likes from distinct visitors
    await Promise.all([
      toggleLikeTx("published-project", "visitor_c_00001"),
      toggleLikeTx("published-project", "visitor_c_00002"),
      toggleLikeTx("published-project", "visitor_c_00003"),
      toggleLikeTx("published-project", "visitor_c_00004"),
      toggleLikeTx("published-project", "visitor_c_00005"),
    ]);
    const afterLikes = (await adminDb.collection("projects").doc("proj-pub").get()).data();
    assert.equal(afterLikes.likes_count, 5);
    console.log("PASS: 5 concurrent transactional likes produced likes_count = 5");

    // 7. 1 MiB Firestore document size check on seed works
    const seedWorks = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "src/data/works.json"), "utf8"),
    );
    let maxBytes = 0;
    let maxSlug = "";
    for (const w of seedWorks) {
      const sz = Buffer.byteLength(JSON.stringify(w), "utf8");
      if (sz > maxBytes) {
        maxBytes = sz;
        maxSlug = w.id;
      }
    }
    assert.ok(maxBytes < 1048576, `Largest seed doc ${maxSlug} exceeds 1 MiB`);
    console.log(`PASS: Largest seed document (${maxSlug}) is ${maxBytes} bytes (< 1 MiB limit)`);

    console.log("ALL_EMULATOR_TESTS_PASSED");
  } finally {
    await testEnv.cleanup();
  }
}

run().catch((err) => {
  console.error("EMULATOR_TEST_FAILED:", err);
  process.exit(1);
});
