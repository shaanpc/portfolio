#!/usr/bin/env node
/**
 * Phase 2B.4 Firebase Firestore CMS & ImageKit API Emulator Tests
 *
 * Run via:
 *   npx firebase emulators:exec --only auth,firestore --project shan-portfolio-1a396 "node scripts/test-firebase-cms-emulator.mjs"
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { build } from "esbuild";
import { initializeApp, getApps, deleteApp } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";

const PROJECT_ID = "shan-portfolio-1a396";
const ADMIN_EMAIL = "shanpc8303@gmail.com";
const ADMIN_PASS = "test-admin-pass-123";
const VISITOR_EMAIL = "visitor@example.com";
const VISITOR_PASS = "visitor-pass-123";

if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error(
    "FIREBASE_AUTH_EMULATOR_HOST and FIRESTORE_EMULATOR_HOST must be set; refusing to run.",
  );
}

async function bundleApi(entryRelPath) {
  const cacheRoot = path.resolve(process.cwd(), "node_modules/.cache");
  fs.mkdirSync(cacheRoot, { recursive: true });
  const outDir = fs.mkdtempSync(path.join(cacheRoot, "fb-cms-test-"));
  const outFile = path.join(outDir, "bundle.mjs");

  await build({
    entryPoints: [path.resolve(process.cwd(), entryRelPath)],
    outfile: outFile,
    bundle: true,
    packages: "external",
    platform: "node",
    format: "esm",
    logLevel: "silent",
  });

  const mod = await import(`file://${outFile.replace(/\\/g, "/")}`);
  return { mod, cleanup: () => fs.rmSync(outDir, { recursive: true, force: true }) };
}

async function invokeApi(handler, method, url, token, jsonBody) {
  const rawBody = jsonBody !== undefined ? JSON.stringify(jsonBody) : "";
  const req = Readable.from(rawBody ? [Buffer.from(rawBody)] : []);
  req.method = method;
  req.url = url;
  req.headers = token ? { authorization: `Bearer ${token}` } : {};

  let status = 0;
  let bodyStr = "";
  const res = {
    set statusCode(v) {
      status = v;
    },
    get statusCode() {
      return status;
    },
    setHeader() {},
    end(chunk) {
      bodyStr = String(chunk || "");
    },
  };

  await handler(req, res);
  return { status, body: JSON.parse(bodyStr || "{}") };
}

async function signInRest(email, password) {
  const res = await fetch(
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=test`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  const data = await res.json();
  return data.idToken;
}

async function run() {
  process.env.CMS_AUTH_PROVIDER = "firebase";
  process.env.CMS_ADMIN_EMAIL = ADMIN_EMAIL;
  process.env.FIREBASE_PROJECT_ID = PROJECT_ID;
  process.env.IMAGEKIT_PUBLIC_KEY = "public_test_key";
  process.env.IMAGEKIT_PRIVATE_KEY = "private_test_secret_key";
  process.env.IMAGEKIT_URL_ENDPOINT = "https://ik.imagekit.io/n7e2dbkldx";

  const adminApp = initializeApp({ projectId: PROJECT_ID }, "cms-test-admin");
  const adminAuth = getAdminAuth(adminApp);

  await adminAuth.createUser({ email: ADMIN_EMAIL, password: ADMIN_PASS });
  await adminAuth.createUser({ email: VISITOR_EMAIL, password: VISITOR_PASS });

  execFileSync("node", ["scripts/set-firebase-admin.mjs"], {
    env: { ...process.env, CMS_ADMIN_EMAIL: ADMIN_EMAIL, FIREBASE_PROJECT_ID: PROJECT_ID },
    stdio: "pipe",
  });

  const adminToken = await signInRest(ADMIN_EMAIL, ADMIN_PASS);
  const visitorToken = await signInRest(VISITOR_EMAIL, VISITOR_PASS);

  const projectsApi = await bundleApi("api/cms-projects.ts");
  const categoriesApi = await bundleApi("api/cms-categories.ts");
  const settingsApi = await bundleApi("api/cms-settings.ts");
  const imagekitAuthApi = await bundleApi("api/imagekit-auth.ts");
  const imagekitDeleteApi = await bundleApi("api/imagekit-delete.ts");

  try {
    // 1. Unauthorized & non-admin rejection across all CMS endpoints
    for (const [name, api, url] of [
      ["cms-projects", projectsApi, "/api/cms-projects"],
      ["cms-categories", categoriesApi, "/api/cms-categories"],
      ["cms-settings", settingsApi, "/api/cms-settings"],
      ["imagekit-auth", imagekitAuthApi, "/api/imagekit-auth"],
      ["imagekit-delete", imagekitDeleteApi, "/api/imagekit-delete"],
    ]) {
      const noTok = await invokeApi(api.mod.default, "POST", url, null, {});
      assert.equal(noTok.status, 401, `${name} should reject missing token`);
      const visTok = await invokeApi(api.mod.default, "POST", url, visitorToken, {});
      assert.equal(visTok.status, 403, `${name} should reject non-admin`);
    }
    console.log("PASS 1: All CMS & ImageKit endpoints reject unauthenticated (401) and non-admin (403) requests");

    // 2. Category CRUD & relationship protection
    const cat1 = await invokeApi(categoriesApi.mod.default, "POST", "/api/cms-categories", adminToken, {
      name: "Packaging Design",
    });
    assert.equal(cat1.status, 200);
    const cat2 = await invokeApi(categoriesApi.mod.default, "POST", "/api/cms-categories", adminToken, {
      name: "Brand Identity",
    });
    assert.equal(cat2.status, 200);

    // 3. Project CRUD, Behance URL validation, missing Behance URL, and crop metadata
    const invalidBehance = await invokeApi(projectsApi.mod.default, "POST", "/api/cms-projects", adminToken, {
      project: {
        title: "Invalid URL Project",
        slug: "invalid-url-project",
        category_name: "Packaging Design",
        cover_image_url: "https://ik.imagekit.io/n7e2dbkldx/cover.png",
        behance_url: "https://example.com/not-behance",
        status: "published",
      },
    });
    assert.equal(invalidBehance.status, 400);

    const createdValid = await invokeApi(projectsApi.mod.default, "POST", "/api/cms-projects", adminToken, {
      project: {
        title: "Plug Packaging",
        slug: "plug-packaging",
        category_id: cat1.body.category.id,
        category_name: "Packaging Design",
        cover_image_url: "https://ik.imagekit.io/n7e2dbkldx/projects/covers/plug.jpg",
        cover_position_x: 50,
        cover_position_y: 40,
        cover_zoom: 0.65,
        cover_crop_metadata: { x: 50, y: 40, zoom: 0.65, fit: "cover" },
        behance_url: "https://www.behance.net/gallery/254051627/Plug-Packaging-design",
        status: "published",
        is_featured: true,
      },
    });
    assert.equal(createdValid.status, 200);
    assert.equal(createdValid.body.project.cover_crop_metadata.zoom, 0.65);

    // Missing/empty Behance URL must be allowed
    const createdNoBehance = await invokeApi(projectsApi.mod.default, "POST", "/api/cms-projects", adminToken, {
      project: {
        title: "Traces",
        slug: "traces",
        category_id: cat1.body.category.id,
        category_name: "Packaging Design",
        cover_image_url: "https://ik.imagekit.io/n7e2dbkldx/projects/covers/traces.png",
        behance_url: "",
        status: "published",
      },
    });
    assert.equal(createdNoBehance.status, 200);
    assert.equal(createdNoBehance.body.project.behance_url, null);

    // Oversized document rejected (< 1 MiB limit)
    const oversized = await invokeApi(projectsApi.mod.default, "POST", "/api/cms-projects", adminToken, {
      project: {
        title: "Too Big",
        slug: "too-big",
        category_name: "Packaging Design",
        cover_image_url: "x".repeat(1_050_000),
      },
    });
    assert.notEqual(oversized.status, 200);
    console.log("PASS 2: Project CRUD, Behance validation, empty Behance URL, crop persistence & 1 MiB guard passed");

    // 4. Category rename & delete protection
    const renamed = await invokeApi(categoriesApi.mod.default, "PUT", "/api/cms-categories", adminToken, {
      id: cat1.body.category.id,
      name: "Packaging Systems",
    });
    assert.equal(renamed.status, 200);

    const listedAfterRename = await invokeApi(categoriesApi.mod.default, "GET", "/api/cms-projects", adminToken);
    // Check via projectsApi GET
    const projList = await invokeApi(projectsApi.mod.default, "GET", "/api/cms-projects", adminToken);
    assert.equal(projList.status, 200);
    assert.equal(projList.body.projects.length, 2);
    assert.ok(projList.body.projects.every((p) => p.category_name === "Packaging Systems"));

    const blockedDelete = await invokeApi(
      categoriesApi.mod.default,
      "DELETE",
      `/api/cms-categories?id=${cat1.body.category.id}`,
      adminToken,
    );
    assert.equal(blockedDelete.status, 409);

    const retargetDelete = await invokeApi(
      categoriesApi.mod.default,
      "DELETE",
      `/api/cms-categories?id=${cat1.body.category.id}&retargetTo=${cat2.body.category.id}`,
      adminToken,
    );
    assert.equal(retargetDelete.status, 200);
    assert.equal(retargetDelete.body.reassignedProjects, 2);
    console.log("PASS 3: Category rename sync, delete protection (409), and safe reassignment passed");

    // 5. Site settings read/write preserving all fields
    const putSettings = await invokeApi(settingsApi.mod.default, "PUT", "/api/cms-settings", adminToken, {
      settings: {
        owner_name: "Shan pc",
        owner_role: "Graphic Designer & Visual Storyteller",
        location: "Kozhikode, India",
        availability: "Available for select commissions",
        auto_numbering: true,
        show_featured_only: true,
        about_gallery_images: ["https://ik.imagekit.io/n7e2dbkldx/about/1.png"],
        about_bg_animation: { enabled: true, style: "curved" },
        resume_url: "https://ik.imagekit.io/n7e2dbkldx/portfolio-assets/resume/cv.pdf",
        resume_filename: "Shan-Resume.pdf",
        resume_updated_at: "2026-12-16T00:00:00.000Z",
      },
    });
    assert.equal(putSettings.status, 200);

    const getSettings = await invokeApi(settingsApi.mod.default, "GET", "/api/cms-settings", adminToken);
    assert.equal(getSettings.status, 200);
    assert.equal(getSettings.body.settings.owner_role, "Graphic Designer & Visual Storyteller");
    assert.equal(getSettings.body.settings.about_gallery_images.length, 1);
    assert.equal(getSettings.body.settings.resume_filename, "Shan-Resume.pdf");
    console.log("PASS 4: Site settings read/write preserved all exported and resume fields");

    // 6. ImageKit auth + delete (skip non-ImageKit URL, mock external ImageKit HTTP delete)
    const ikAuth = await invokeApi(imagekitAuthApi.mod.default, "POST", "/api/imagekit-auth", adminToken);
    assert.equal(ikAuth.status, 200);
    assert.ok(ikAuth.body.signature);

    const skipSupabase = await invokeApi(imagekitDeleteApi.mod.default, "POST", "/api/imagekit-delete", adminToken, {
      url: "https://rnqxgytefqqvqonaggfz.supabase.co/storage/v1/object/public/portfolio-assets/old.pdf",
    });
    assert.equal(skipSupabase.status, 200);
    assert.equal(skipSupabase.body.skipped, true);

    const origFetch = globalThis.fetch;
    let deletedFileId = null;
    globalThis.fetch = async (url, init) => {
      const s = String(url);
      if (s.startsWith("https://api.imagekit.io/v1/files?")) {
        return new Response(
          JSON.stringify([
            {
              fileId: "ik_file_123",
              filePath: "/portfolio-assets/resume/old.pdf",
              url: "https://ik.imagekit.io/n7e2dbkldx/portfolio-assets/resume/old.pdf",
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (s === "https://api.imagekit.io/v1/files/ik_file_123" && init?.method === "DELETE") {
        deletedFileId = "ik_file_123";
        return new Response(null, { status: 204 });
      }
      return origFetch(url, init);
    };
    try {
      const delIk = await invokeApi(imagekitDeleteApi.mod.default, "POST", "/api/imagekit-delete", adminToken, {
        url: "https://ik.imagekit.io/n7e2dbkldx/portfolio-assets/resume/old.pdf",
      });
      assert.equal(delIk.status, 200);
      assert.equal(delIk.body.deleted, true);
      assert.equal(deletedFileId, "ik_file_123");
    } finally {
      globalThis.fetch = origFetch;
    }

    // 7. Project delete
    const delProj = await invokeApi(
      projectsApi.mod.default,
      "DELETE",
      `/api/cms-projects?id=${createdNoBehance.body.project.id}`,
      adminToken,
    );
    assert.equal(delProj.status, 200);
    const afterDel = await invokeApi(projectsApi.mod.default, "GET", "/api/cms-projects", adminToken);
    assert.equal(afterDel.body.projects.length, 1);
    console.log("PASS 5: ImageKit auth/delete workflow and project deletion verified");

    console.log("ALL_FIREBASE_CMS_EMULATOR_TESTS_PASSED");
  } finally {
    projectsApi.cleanup();
    categoriesApi.cleanup();
    settingsApi.cleanup();
    imagekitAuthApi.cleanup();
    imagekitDeleteApi.cleanup();
    for (const a of getApps()) {
      await deleteApp(a).catch(() => {});
    }
  }
}

run().catch((err) => {
  console.error("CMS TEST FAILED:", err);
  process.exit(1);
});
