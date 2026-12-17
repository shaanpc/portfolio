#!/usr/bin/env node
/**
 * Phase 2B.1 Firebase Public Data Layer Emulator Tests
 *
 * Imports the real 6-table Supabase export into the local Firestore Emulator,
 * adds a synthetic draft project + draft image, and exercises the actual
 * `src/lib/firebase-public.ts` & `src/lib/works.ts` functions through
 * unauthenticated Firestore Rules (`@firebase/rules-unit-testing`).
 *
 * Run via:
 *   npx firebase emulators:exec --only firestore --project shan-portfolio-1a396 "node scripts/test-firebase-public-emulator.mjs"
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { build } from "esbuild";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { runImport } from "./migrate-supabase-to-firebase.mjs";

const PROJECT_ID = "shan-portfolio-1a396";

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error("FIRESTORE_EMULATOR_HOST must be set; refusing to run.");
}

async function bundleModule(entryRelPath, envOverrides) {
  const cacheRoot = path.resolve(process.cwd(), "node_modules/.cache");
  fs.mkdirSync(cacheRoot, { recursive: true });
  const outDir = fs.mkdtempSync(path.join(cacheRoot, "fb-public-test-"));
  const outFile = path.join(outDir, "bundle.mjs");

  const define = {
    "import.meta.env.DEV": JSON.stringify(!envOverrides.PROD),
    "import.meta.env.PROD": JSON.stringify(Boolean(envOverrides.PROD)),
    "import.meta.env.VITE_PUBLIC_DATA_PROVIDER": JSON.stringify(
      envOverrides.VITE_PUBLIC_DATA_PROVIDER ?? "",
    ),
    "import.meta.env.VITE_USE_FIREBASE_EMULATOR": JSON.stringify(
      envOverrides.VITE_USE_FIREBASE_EMULATOR ?? "",
    ),
    "import.meta.env.VITE_FIREBASE_API_KEY": JSON.stringify(
      envOverrides.VITE_FIREBASE_API_KEY ?? "test-api-key",
    ),
    "import.meta.env.VITE_FIREBASE_AUTH_DOMAIN": JSON.stringify(
      "shan-portfolio-1a396.firebaseapp.com",
    ),
    "import.meta.env.VITE_FIREBASE_PROJECT_ID": JSON.stringify(PROJECT_ID),
    "import.meta.env.VITE_FIREBASE_STORAGE_BUCKET": JSON.stringify(
      "shan-portfolio-1a396.firebasestorage.app",
    ),
    "import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID": JSON.stringify("681845886168"),
    "import.meta.env.VITE_FIREBASE_APP_ID": JSON.stringify(
      envOverrides.VITE_FIREBASE_APP_ID ?? "1:681845886168:web:test",
    ),
    "import.meta.env.VITE_FIRESTORE_EMULATOR_HOST": JSON.stringify(
      process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080",
    ),
    "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(""),
    "import.meta.env.VITE_SUPABASE_ANON_KEY": JSON.stringify(""),
    "import.meta.env.VITE_CMS_ADMIN_EMAIL": JSON.stringify(""),
  };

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
    define,
    logLevel: "silent",
  });

  const mod = await import(`file://${outFile.replace(/\\/g, "/")}`);
  return { mod, cleanup: () => fs.rmSync(outDir, { recursive: true, force: true }) };
}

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

  try {
    // 1. Provider switch safety & production configuration checks
    {
      const { mod, cleanup } = await bundleModule("src/lib/firebase-public.ts", {
        VITE_PUBLIC_DATA_PROVIDER: "",
        VITE_USE_FIREBASE_EMULATOR: "false",
      });
      assert.equal(mod.getPublicDataProvider(), "supabase");
      cleanup();
    }

    {
      const { mod, cleanup } = await bundleModule("src/lib/firebase-public.ts", {
        PROD: true,
        VITE_PUBLIC_DATA_PROVIDER: "firebase",
        VITE_USE_FIREBASE_EMULATOR: "false",
      });
      assert.equal(mod.getPublicDataProvider(), "firebase");
      cleanup();
    }

    {
      const { mod, cleanup } = await bundleModule("src/lib/firebase-public.ts", {
        PROD: true,
        VITE_PUBLIC_DATA_PROVIDER: "firebase",
        VITE_USE_FIREBASE_EMULATOR: "true",
      });
      assert.throws(() => mod.getPublicDataProvider(), /VITE_USE_FIREBASE_EMULATOR=true/);
      cleanup();
    }

    {
      const { mod, cleanup } = await bundleModule("src/lib/firebase-public.ts", {
        PROD: true,
        VITE_PUBLIC_DATA_PROVIDER: "firebase",
        VITE_USE_FIREBASE_EMULATOR: "false",
        VITE_FIREBASE_API_KEY: "",
      });
      assert.throws(() => mod.getPublicDataProvider(), /VITE_FIREBASE_API_KEY/);
      cleanup();
    }
    console.log("PASS 1: Provider switch supports prod Firebase (emulator=false), keeps supabase rollback, and blocks emulator in prod");

    // Load bundled firebase-public & works modules in safe dev+emulator mode
    const fbPublicBundle = await bundleModule("src/lib/firebase-public.ts", {
      PROD: false,
      VITE_PUBLIC_DATA_PROVIDER: "firebase",
      VITE_USE_FIREBASE_EMULATOR: "true",
    });
    const worksBundle = await bundleModule("src/lib/works.ts", {
      PROD: false,
      VITE_PUBLIC_DATA_PROVIDER: "firebase",
      VITE_USE_FIREBASE_EMULATOR: "true",
    });

    try {
      assert.equal(fbPublicBundle.mod.getPublicDataProvider(), "firebase");
      const publicDb = testEnv.unauthenticatedContext().firestore();

      // 2. Empty collections & missing optional fields handled safely
      await testEnv.clearFirestore();
      const emptyWorks = await fbPublicBundle.mod.fetchFirebasePublishedWorks(publicDb);
      const emptyFeatured = await fbPublicBundle.mod.fetchFirebaseHomepageWorks(publicDb);
      const emptyCategories = await fbPublicBundle.mod.fetchFirebasePublishedCategories(publicDb);
      const emptySettings = await fbPublicBundle.mod.fetchFirebasePublicSiteSettings(publicDb);
      assert.deepEqual(emptyWorks, []);
      assert.deepEqual(emptyFeatured, []);
      assert.deepEqual(emptyCategories, []);
      assert.equal(emptySettings.ownerName, "Shan pc");
      console.log("PASS 2: Empty collections and missing site_settings handled safely");

      // 3. Import real 6-table Supabase export into Emulator + add synthetic draft project
      const importRes = await runImport({
        dir: path.resolve(process.cwd(), "exports"),
        isDryRun: false,
        allowForceOverwrite: false,
        requireEmulator: true,
      });
      assert.equal(importRes.destinationCounts.projects, 13);

      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const adminDb = ctx.firestore();
        await adminDb.collection("projects").doc("draft-hidden-id").set({
          id: "draft-hidden-id",
          title: "Secret Draft Project",
          slug: "secret-draft-project",
          category_id: "a89d153d-e7e2-478b-b577-4caaa1c3c9dd",
          category_name: "Branding & Identity",
          cover_image_url: "https://example.com/draft.png",
          status: "draft",
          is_featured: true,
          display_order: -1,
          likes_count: 0,
          created_at: "2026-12-10T00:00:00.000Z",
          updated_at: "2026-12-10T00:00:00.000Z",
        });
        await adminDb.collection("project_images").doc("draft-hidden-img").set({
          id: "draft-hidden-img",
          project_id: "draft-hidden-id",
          project_status: "draft",
          image_url: "https://example.com/draft-gallery.png",
          image_type: "gallery",
          display_order: 0,
        });
      });

      // 4. Published projects load & draft projects remain hidden (under unauthenticated rules)
      const works = await fbPublicBundle.mod.fetchFirebasePublishedWorks(publicDb);
      assert.equal(works.length, 13, "Expected all 13 published projects");
      assert.equal(
        works.some((w) => w.id === "secret-draft-project"),
        false,
        "Draft project must remain hidden",
      );
      console.log("PASS 3: Published projects (13) loaded and draft project hidden under Firestore rules");

      // 5. Categories load in display_order & category filtering works
      const categories = await fbPublicBundle.mod.fetchFirebasePublishedCategories(publicDb);
      assert.equal(categories.length, 7);
      assert.equal(categories[0].name, "Illustration");
      const packagingWorks = worksBundle.mod.filterWorks(works, "Packaging Design");
      assert.ok(packagingWorks.length >= 1);
      assert.ok(packagingWorks.every((w) => w.category === "Packaging Design"));
      console.log("PASS 4: Categories (7) loaded in display_order and category filtering works");

      // 6. Featured-only filtering works
      const featured = await fbPublicBundle.mod.fetchFirebaseHomepageWorks(publicDb);
      assert.ok(featured.length > 0 && featured.length <= 13);
      assert.ok(featured.every((w) => w.featured === true && w.status === "published"));
      assert.equal(
        featured.some((w) => w.id === "secret-draft-project"),
        false,
      );
      console.log("PASS 5: Featured-only homepage works filtered accurately");

      // 7. Project cover, crop, ordering, and Behance URL preserved without unnecessary gallery reads
      const dyson = works.find((w) => w.id === "dyson-social-media-campaign");
      assert.ok(dyson);
      assert.equal(dyson.previewImages, undefined);
      assert.equal(dyson.gallery, undefined);
      assert.equal(
        dyson.behanceUrl,
        "https://www.behance.net/gallery/258747007/Dyson-social-mediacampaign",
      );
      assert.equal(dyson.coverPosition?.x, 76);
      assert.equal(dyson.coverPosition?.y, 4);
      assert.equal(dyson.contentStyles?.imageBackground, "dark");

      const traces = works.find((w) => w.id === "traces");
      assert.ok(traces);
      assert.equal(traces.sortOrder, 0);
      assert.equal(traces.behanceUrl, undefined);
      console.log("PASS 6: Project cover, crop, ordering, and Behance URL preserved without gallery reads");

      // 8. Site settings load correctly
      const settings = await fbPublicBundle.mod.fetchFirebasePublicSiteSettings(publicDb);
      assert.equal(settings.ownerName, "Shan pc");
      assert.equal(settings.ownerRole, "Graphic Designer & Visual Storyteller");
      assert.equal(settings.location, "Kozhikode, India");
      assert.equal(settings.availability, "Available for select commissions");
      assert.equal(settings.defaultCategory, "Branding & Identity");
      assert.equal(settings.autoNumbering, true);
      assert.equal(settings.showFeaturedOnly, true);
      assert.equal(settings.aboutGalleryImages.length, 6);
      assert.equal(settings.aboutBackgroundAnimation.style, "curved");
      console.log("PASS 7: Site settings (all fields) loaded accurately");

      // 9. Verify works.ts Supabase fallback mode still works when provider is supabase
      const supabaseDefaultWorksBundle = await bundleModule("src/lib/works.ts", {
        PROD: true,
        VITE_PUBLIC_DATA_PROVIDER: "",
        VITE_USE_FIREBASE_EMULATOR: "false",
      });
      const seed = supabaseDefaultWorksBundle.mod.getSeedWorks();
      assert.ok(Array.isArray(seed) && seed.length > 0);
      supabaseDefaultWorksBundle.cleanup();
      console.log("PASS 8: Production Supabase default mode remains intact");

      console.log("ALL_FIREBASE_PUBLIC_DATA_TESTS_PASSED");
    } finally {
      fbPublicBundle.cleanup();
      worksBundle.cleanup();
    }
  } finally {
    await testEnv.cleanup();
  }
}

run().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
