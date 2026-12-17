#!/usr/bin/env node
/**
 * Phase 2A.1 Importer Safety Audit – Firebase Emulator Suite Tests
 * Run via:
 *   npx firebase emulators:exec --only firestore --project shan-portfolio-1a396 "node scripts/test-firebase-importer-emulator.mjs"
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { initAdminFirestore, runImport } from "./migrate-supabase-to-firebase.mjs";

const PROJECT_ID = "shan-portfolio-1a396";

function writeSyntheticExport(dir, overrides = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const catId = "11111111-1111-4111-8111-111111111111";
  const proj1Id = "22222222-2222-4222-8222-222222222222";
  const proj2Id = "33333333-3333-4333-8333-333333333333";
  const img1Id = "44444444-4444-4444-8444-444444444444";
  const img2Id = "55555555-5555-4555-8555-555555555555";
  const like1Id = "66666666-6666-4666-8666-666666666666";

  const data = {
    categories: [
      {
        id: catId,
        name: "Branding & Identity",
        slug: "branding-identity",
        display_order: 1,
        created_at: "2026-01-01T00:00:00.000Z",
      },
    ],
    projects: [
      {
        id: proj1Id,
        title: "Synthetic Published",
        slug: "synthetic-published",
        category_id: catId,
        status: "published",
        is_featured: true,
        display_order: 1,
        likes_count: 1,
        cover_image_url: "https://ik.imagekit.io/n7e2dbkldx/pub.png",
        content_blocks: [{ id: "b1", type: "image", order: 0, imageUrl: "https://ik.imagekit.io/n7e2dbkldx/b1.png" }],
        content_styles: { imageSpacing: 24, imageLayout: "contained", imageBackground: "none", seo: { seoTitle: "SEO Pub" } },
        cover_crop_metadata: { x: 50, y: 50, zoom: 1, fit: "cover" },
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-02T00:00:00.000Z",
      },
      {
        id: proj2Id,
        title: "Synthetic Draft",
        slug: "synthetic-draft",
        category_id: catId,
        status: "draft",
        is_featured: false,
        display_order: 2,
        likes_count: 0,
        cover_image_url: "https://ik.imagekit.io/n7e2dbkldx/draft.png",
        content_blocks: [],
        content_styles: { imageSpacing: 24, imageLayout: "contained", imageBackground: "none" },
        cover_crop_metadata: { x: 50, y: 50, zoom: 1, fit: "cover" },
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-02T00:00:00.000Z",
      },
    ],
    project_images: [
      {
        id: img1Id,
        project_id: proj1Id,
        image_url: "https://ik.imagekit.io/n7e2dbkldx/g1.png",
        image_type: "gallery",
        display_order: 1,
        created_at: "2026-01-01T00:00:00.000Z",
      },
      {
        id: img2Id,
        project_id: proj2Id,
        image_url: "https://ik.imagekit.io/n7e2dbkldx/g2.png",
        image_type: "preview",
        display_order: 1,
        created_at: "2026-01-01T00:00:00.000Z",
      },
    ],
    cms_admins: [{ email: "shanpc8303@gmail.com", created_at: "2026-01-01T00:00:00.000Z" }],
    project_likes: [
      {
        id: like1Id,
        project_id: proj1Id,
        visitor_id: "visitor_test_12345",
        created_at: "2026-01-01T00:00:00.000Z",
      },
    ],
    site_settings: [{ id: "default", owner_name: "Shan pc", resume_url: "/resume.pdf" }],
    ...overrides,
  };

  for (const [k, rows] of Object.entries(data)) {
    fs.writeFileSync(path.join(dir, `${k}.json`), JSON.stringify(rows, null, 2));
  }
  return { catId, proj1Id, proj2Id, img1Id, img2Id, like1Id };
}

async function run() {
  // Ensure strict Emulator isolation (no production credentials)
  delete process.env.FIREBASE_PRIVATE_KEY;
  delete process.env.FIREBASE_CLIENT_EMAIL;
  process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
  process.env.FIREBASE_PROJECT_ID = PROJECT_ID;

  const rules = fs.readFileSync(path.resolve(process.cwd(), "firestore.rules"), "utf8");
  const testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules, host: "127.0.0.1", port: 8080 },
  });

  const db = initAdminFirestore(true);
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "fb-importer-audit-"));

  try {
    // 1. Dry-run with zero writes
    await testEnv.clearFirestore();
    const validDir = path.join(tmpRoot, "valid");
    const ids = writeSyntheticExport(validDir);
    const dryRes = await runImport({ dir: validDir, isDryRun: true, requireEmulator: true });
    assert.equal(dryRes.mode, "dry-run");
    assert.equal(dryRes.writesPerformed, 0);
    const dryProjCount = (await db.collection("projects").count().get()).data().count;
    assert.equal(dryProjCount, 0);
    console.log("PASS 1: Dry-run performed zero Firestore writes");

    // 2. First import across all 6 collections
    const firstRes = await runImport({ dir: validDir, isDryRun: false, requireEmulator: true });
    assert.deepEqual(firstRes.destinationCounts, {
      categories: 1,
      projects: 2,
      project_images: 2,
      cms_admins: 1,
      project_likes: 1,
      site_settings: 1,
    });
    assert.deepEqual(firstRes.verifiedIdsByCollection, firstRes.sourceCounts);
    const img2Snap = await db.collection("project_images").doc(ids.img2Id).get();
    assert.equal(img2Snap.data().project_status, "draft");
    console.log("PASS 2: First import populated all 6 collections with exact IDs and project_status");

    // 3. Second identical import (idempotency & unrelated doc preservation)
    await db.collection("projects").doc("unrelated-doc").set({
      id: "unrelated-doc",
      title: "Unrelated",
      slug: "unrelated",
      status: "draft",
      cover_image_url: "https://example.com/u.png",
      display_order: 99,
      likes_count: 0,
      is_featured: false,
    });
    const secondRes = await runImport({ dir: validDir, isDryRun: false, requireEmulator: true });
    assert.equal(secondRes.verifiedIdsByCollection.projects, 2);
    assert.equal(secondRes.destinationCounts.projects, 3); // 2 imported + 1 unrelated preserved
    const unrelatedSnap = await db.collection("projects").doc("unrelated-doc").get();
    assert.ok(unrelatedSnap.exists);
    console.log("PASS 3: Second identical import is idempotent and preserves unrelated documents");

    // 4. Interrupted import and recovery
    await testEnv.clearFirestore();
    // Simulate partial import: only categories + 1 project written before interruption
    await db.collection("categories").doc(ids.catId).set({
      id: ids.catId,
      name: "Branding & Identity",
      slug: "branding-identity",
      display_order: 1,
    });
    await db.collection("projects").doc(ids.proj1Id).set({
      id: ids.proj1Id,
      title: "Synthetic Published",
      slug: "synthetic-published",
      status: "published",
    });
    const recoveredRes = await runImport({ dir: validDir, isDryRun: false, requireEmulator: true });
    assert.deepEqual(recoveredRes.destinationCounts, recoveredRes.sourceCounts);
    console.log("PASS 4: Interrupted import safely recovered without duplicates");

    // 5. Existing conflicting document (different slug under same ID) refused
    await db.collection("projects").doc(ids.proj1Id).set({
      id: ids.proj1Id,
      title: "Different Existing Project",
      slug: "different-slug",
      status: "published",
    });
    await assert.rejects(
      () => runImport({ dir: validDir, isDryRun: false, requireEmulator: true }),
      /Conflicting existing Firestore document/,
    );
    console.log("PASS 5: Conflicting existing document rejected safely");

    // 6. Invalid foreign key rejected before any write
    await testEnv.clearFirestore();
    const badFkDir = path.join(tmpRoot, "bad-fk");
    writeSyntheticExport(badFkDir, {
      project_images: [
        {
          id: ids.img1Id,
          project_id: "99999999-9999-4999-8999-999999999999",
          image_url: "https://ik.imagekit.io/n7e2dbkldx/bad.png",
          image_type: "gallery",
          display_order: 1,
        },
      ],
    });
    await assert.rejects(
      () => runImport({ dir: badFkDir, isDryRun: false, requireEmulator: true }),
      /missing project_id/,
    );
    assert.equal((await db.collection("projects").count().get()).data().count, 0);
    console.log("PASS 6: Invalid foreign key rejected with zero writes");

    // 7. Empty collection (project_likes: []) + likes_count preservation check
    await testEnv.clearFirestore();
    const emptyLikesDir = path.join(tmpRoot, "empty-likes");
    writeSyntheticExport(emptyLikesDir, { project_likes: [] });
    const emptyRes = await runImport({ dir: emptyLikesDir, isDryRun: false, requireEmulator: true });
    assert.equal(emptyRes.destinationCounts.project_likes, 0);
    const p1Snap = await db.collection("projects").doc(ids.proj1Id).get();
    assert.equal(p1Snap.data().likes_count, 1); // Preserved source value without mutation
    console.log("PASS 7: Empty project_likes handled cleanly and source likes_count preserved");

    console.log("ALL_IMPORTER_AUDIT_TESTS_PASSED");
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    await testEnv.cleanup();
  }
}

run().catch((err) => {
  console.error("IMPORTER_AUDIT_FAILED:", err);
  process.exit(1);
});
