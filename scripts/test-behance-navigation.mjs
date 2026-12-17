#!/usr/bin/env node
/**
 * Phase 2B.2 Automated Tests: Behance Navigation, Missing URLs, and Sitemap
 *
 * Run via:
 *   node scripts/test-behance-navigation.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";

async function bundleTs(entryRelPath) {
  const cacheRoot = path.resolve(process.cwd(), "node_modules/.cache");
  fs.mkdirSync(cacheRoot, { recursive: true });
  const outDir = fs.mkdtempSync(path.join(cacheRoot, "behance-nav-test-"));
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
      "import.meta.env.DEV": "true",
      "import.meta.env.PROD": "false",
      "import.meta.env.VITE_PUBLIC_DATA_PROVIDER": '""',
      "import.meta.env.VITE_USE_FIREBASE_EMULATOR": '"false"',
      "import.meta.env.VITE_SUPABASE_URL": '""',
      "import.meta.env.VITE_SUPABASE_ANON_KEY": '""',
      "import.meta.env.VITE_CMS_ADMIN_EMAIL": '""',
    },
    logLevel: "silent",
  });

  const mod = await import(`file://${outFile.replace(/\\/g, "/")}`);
  return { mod, cleanup: () => fs.rmSync(outDir, { recursive: true, force: true }) };
}

async function run() {
  const worksBundle = await bundleTs("src/lib/works.ts");
  const sitemapBundle = await bundleTs("api/sitemap.ts");

  try {
    const { getValidBehanceProjectUrl } = worksBundle.mod;

    // 1. Valid Behance URLs
    assert.equal(
      getValidBehanceProjectUrl(
        "https://www.behance.net/gallery/258747007/Dyson-social-mediacampaign",
      ),
      "https://www.behance.net/gallery/258747007/Dyson-social-mediacampaign",
    );
    assert.equal(
      getValidBehanceProjectUrl("  http://behance.net/gallery/123/Test  "),
      "http://behance.net/gallery/123/Test",
    );

    // 2. Missing, empty, or invalid URLs must return null (non-clickable)
    assert.equal(getValidBehanceProjectUrl(null), null);
    assert.equal(getValidBehanceProjectUrl(undefined), null);
    assert.equal(getValidBehanceProjectUrl(""), null);
    assert.equal(getValidBehanceProjectUrl("   "), null);
    assert.equal(getValidBehanceProjectUrl("https://www.behance.net/"), null);
    assert.equal(getValidBehanceProjectUrl("https://example.com/gallery/123"), null);
    assert.equal(getValidBehanceProjectUrl("javascript:alert(1)"), null);
    assert.equal(getValidBehanceProjectUrl("not-a-url"), null);

    // 3. Verify all 13 exported projects classify cleanly (11 valid, 2 missing)
    const raw = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "exports/projects.json"), "utf8"),
    );
    const rows = raw[0]?.data || raw;
    let validCount = 0;
    let missingCount = 0;
    for (const p of rows) {
      if (getValidBehanceProjectUrl(p.behance_url)) validCount += 1;
      else missingCount += 1;
    }
    assert.equal(validCount, 11);
    assert.equal(missingCount, 2);

    // 4. Verify sitemap emits only /, /work, /studio and zero /work/<slug> or behance URLs
    let body = "";
    const mockRes = {
      statusCode: 0,
      headers: {},
      setHeader(k, v) {
        this.headers[k] = v;
      },
      end(chunk) {
        body = String(chunk || "");
      },
    };
    await sitemapBundle.mod.default({}, mockRes);
    assert.equal(mockRes.statusCode, 200);
    assert.ok(body.includes("<loc>https://shanpcdesigner.com/</loc>"));
    assert.ok(body.includes("<loc>https://shanpcdesigner.com/work</loc>"));
    assert.ok(body.includes("<loc>https://shanpcdesigner.com/studio</loc>"));
    assert.equal(body.includes("behance.net"), false);
    assert.equal(/https:\/\/shanpcdesigner\.com\/work\/[^<]+/.test(body), false);

    console.log("ALL_BEHANCE_NAVIGATION_TESTS_PASSED");
  } finally {
    worksBundle.cleanup();
    sitemapBundle.cleanup();
  }
}

run().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
