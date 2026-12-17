import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { defineConfig, loadEnv, type Plugin, type Connect } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";

const MAX_BODY_BYTES = 15 * 1024 * 1024; // 15 MB for high-resolution portfolio uploads
const SESSION_COOKIE = "pcsha_session";
const SESSION_SECRET =
  process.env.CMS_SESSION_SECRET ||
  crypto.createHash("sha256").update(__dirname + ":pcsha-dev-secret").digest("hex");

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error("Payload too large (max 15 MB)"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("Invalid JSON payload"));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(data));
}

function parseCookies(req: IncomingMessage): Record<string, string> {
  const header = req.headers.cookie ?? "";
  const out: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function signSession(exp: number): string {
  const payload = String(exp);
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

function verifySession(req: IncomingMessage): boolean {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const exp = Number(payload);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

const DEFAULT_META = {
  categories: [
    "Illustration",
    "Branding & Identity",
    "Packaging Design",
    "Social Media Design",
    "Ad Campaigns",
    "Photo Manipulation",
    "Visual Storytelling",
  ],
  settings: {
    ownerName: "Shan pc",
    ownerRole: "Graphic Designer & Visual Storyteller",
    location: "Kozhikode, India",
    availability: "Available for select commissions",
    defaultCategory: "Branding & Identity",
    defaultCoverPosition: { x: 50, y: 50, zoom: 1, fit: "cover" },
    autoNumbering: true,
    showFeaturedOnly: false,
  },
};

function attachCmsMiddlewares(middlewares: Connect.Server, rootDir: string) {
  const worksFile = path.resolve(rootDir, "src/data/works.json");
  const metaFile = path.resolve(rootDir, "src/data/cms-meta.json");
  const uploadsDir = path.resolve(rootDir, "public/uploads");
  const adminPassword = process.env.CMS_ADMIN_PASSWORD || "pcshan@123";

  const readWorks = (): Record<string, unknown>[] => {
    try {
      const raw = fs.readFileSync(worksFile, "utf8");
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const readMeta = () => {
    try {
      const raw = fs.readFileSync(metaFile, "utf8");
      const parsed = JSON.parse(raw);
      return {
        categories: Array.isArray(parsed.categories)
          ? parsed.categories
          : DEFAULT_META.categories,
        settings: { ...DEFAULT_META.settings, ...(parsed.settings ?? {}) },
      };
    } catch {
      return DEFAULT_META;
    }
  };

  middlewares.use("/api/imagekit-auth", async (req, res) => {
    try {
      const mod = await import("./api/imagekit-auth.ts");
      await mod.default(req, res);
    } catch (error) {
      sendJson(res, 500, {
        error: error instanceof Error ? error.message : "ImageKit auth handler failed",
      });
    }
  });

  middlewares.use("/sitemap.xml", async (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      next();
      return;
    }
    try {
      const mod = await import("./api/sitemap.ts");
      await mod.default(req, res);
    } catch {
      const works = readWorks().filter((w) => w.status !== "draft" && typeof w.id === "string");
      const urls = [
        `  <url>\n    <loc>https://shanpcdesigner.com/</loc>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>`,
        `  <url>\n    <loc>https://shanpcdesigner.com/work</loc>\n    <changefreq>weekly</changefreq>\n    <priority>0.9</priority>\n  </url>`,
        ...works.map(
          (w) =>
            `  <url>\n    <loc>https://shanpcdesigner.com/work/${encodeURIComponent(String(w.id))}</loc>\n    <changefreq>monthly</changefreq>\n    <priority>0.8</priority>\n  </url>`,
        ),
      ].join("\n");
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.end(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      );
    }
  });

  middlewares.use("/api/cms/login", async (req, res, next) => {
    if (req.method !== "POST") {
      next();
      return;
    }
    try {
      const body = (await readJsonBody(req)) as { password?: string };
      if (!body.password || body.password !== adminPassword) {
        sendJson(res, 401, { error: "Invalid credentials" });
        return;
      }
      const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
      const token = signSession(exp);
      res.setHeader(
        "Set-Cookie",
        `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`,
      );
      sendJson(res, 200, { authenticated: true });
    } catch (error) {
      sendJson(res, 400, {
        error: error instanceof Error ? error.message : "Login failed",
      });
    }
  });

  middlewares.use("/api/cms/logout", (req, res, next) => {
    if (req.method !== "POST") {
      next();
      return;
    }
    res.setHeader("Set-Cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
    sendJson(res, 200, { authenticated: false });
  });

  middlewares.use("/api/cms/session", (req, res, next) => {
    if (req.method !== "GET") {
      next();
      return;
    }
    sendJson(res, 200, { authenticated: verifySession(req), mode: "local" });
  });

  middlewares.use("/api/cms/projects", async (req, res, next) => {
    if (!verifySession(req)) {
      sendJson(res, 401, { error: "Unauthorized" });
      return;
    }
    if (req.method === "GET") {
      sendJson(res, 200, readWorks());
      return;
    }
    if (req.method === "PUT") {
      try {
        const body = await readJsonBody(req);
        if (!Array.isArray(body)) {
          sendJson(res, 400, { error: "Expected an array of projects" });
          return;
        }
        fs.mkdirSync(path.dirname(worksFile), { recursive: true });
        fs.writeFileSync(worksFile, JSON.stringify(body, null, 2) + "\n", "utf8");
        sendJson(res, 200, { ok: true, count: body.length });
      } catch (error) {
        sendJson(res, 400, {
          error: error instanceof Error ? error.message : "Failed to save works.json",
        });
      }
      return;
    }
    next();
  });

  middlewares.use("/api/cms/meta", async (req, res, next) => {
    if (!verifySession(req)) {
      sendJson(res, 401, { error: "Unauthorized" });
      return;
    }
    if (req.method === "GET") {
      sendJson(res, 200, readMeta());
      return;
    }
    if (req.method === "PUT") {
      try {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        fs.mkdirSync(path.dirname(metaFile), { recursive: true });
        fs.writeFileSync(metaFile, JSON.stringify(body, null, 2) + "\n", "utf8");
        sendJson(res, 200, { ok: true });
      } catch (error) {
        sendJson(res, 400, {
          error: error instanceof Error ? error.message : "Failed to save metadata",
        });
      }
      return;
    }
    next();
  });

  middlewares.use("/api/meta", (req, res, next) => {
    if (req.method !== "GET") {
      next();
      return;
    }
    sendJson(res, 200, readMeta());
  });

  middlewares.use("/api/works", async (req, res, next) => {
    if (req.method === "GET") {
      const works = readWorks().filter((w) => w.status !== "draft");
      sendJson(res, 200, works);
      return;
    }
    if (req.method === "PUT") {
      if (!verifySession(req)) {
        sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      try {
        const body = await readJsonBody(req);
        if (!Array.isArray(body)) {
          sendJson(res, 400, { error: "Expected an array of works" });
          return;
        }
        fs.mkdirSync(path.dirname(worksFile), { recursive: true });
        fs.writeFileSync(worksFile, JSON.stringify(body, null, 2) + "\n", "utf8");
        sendJson(res, 200, { ok: true, count: body.length });
      } catch (error) {
        sendJson(res, 400, {
          error: error instanceof Error ? error.message : "Failed to save works.json",
        });
      }
      return;
    }
    next();
  });

  middlewares.use("/api/upload", async (req, res, next) => {
    if (req.method !== "POST") {
      next();
      return;
    }
    if (!verifySession(req)) {
      sendJson(res, 401, { error: "Unauthorized" });
      return;
    }
    try {
      const body = (await readJsonBody(req)) as { filename?: string; dataUrl?: string };
      if (!body.dataUrl || typeof body.dataUrl !== "string") {
        sendJson(res, 400, { error: "Missing image dataUrl" });
        return;
      }
      const match = body.dataUrl.match(
        /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,(.+)$/i,
      );
      if (!match) {
        sendJson(res, 400, { error: "Unsupported image format" });
        return;
      }
      const extMap: Record<string, string> = {
        png: "png",
        jpeg: "jpg",
        jpg: "jpg",
        webp: "webp",
        gif: "gif",
        "svg+xml": "svg",
      };
      const ext = extMap[match[1].toLowerCase()] ?? "png";
      const baseName =
        (body.filename ?? "artwork")
          .replace(/\.[^/.]+$/, "")
          .toLowerCase()
          .replace(/[^a-z0-9-_]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 48) || "artwork";
      const uniqueName = `${Date.now()}-${baseName}.${ext}`;
      fs.mkdirSync(uploadsDir, { recursive: true });
      const buffer = Buffer.from(match[2], "base64");
      fs.writeFileSync(path.join(uploadsDir, uniqueName), buffer);
      sendJson(res, 200, { url: `/uploads/${uniqueName}` });
    } catch (error) {
      sendJson(res, 500, {
        error: error instanceof Error ? error.message : "Upload failed",
      });
    }
  });
}

const VERCEL_DEV_API_MAP: Record<string, string> = {
  "/api/cms-projects": "api/cms-projects.ts",
  "/api/cms-categories": "api/cms-categories.ts",
  "/api/cms-settings": "api/cms-settings.ts",
  "/api/imagekit-auth": "api/imagekit-auth.ts",
  "/api/imagekit-delete": "api/imagekit-delete.ts",
  "/api/sitemap": "api/sitemap.ts",
  "/sitemap.xml": "api/sitemap.ts",
};

function portfolioCmsPlugin(): Plugin {
  return {
    name: "portfolio-local-cms",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || "/").split("?")[0];
        const relFile = VERCEL_DEV_API_MAP[pathname];
        if (!relFile) {
          next();
          return;
        }
        try {
          const mod = await server.ssrLoadModule(path.resolve(__dirname, relFile));
          if (typeof mod.default === "function") {
            await mod.default(req, res);
            return;
          }
        } catch (err) {
          sendJson(res, 500, {
            error: err instanceof Error ? err.message : "Dev API handler error",
          });
          return;
        }
        next();
      });
      attachCmsMiddlewares(server.middlewares, __dirname);
    },
    configurePreviewServer(server) {
      attachCmsMiddlewares(server.middlewares, __dirname);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, "");
  for (const [k, v] of Object.entries(env)) {
    if (!(k in process.env)) {
      process.env[k] = v;
    }
  }
  return {
    plugins: [
      tanstackRouter({
        target: "react",
        autoCodeSplitting: true,
      }),
      react(),
    tailwindcss(),
    portfolioCmsPlugin(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            "react-vendor": ["react", "react-dom"],
            "router-vendor": ["@tanstack/react-router", "@tanstack/react-query"],
            "motion-vendor": ["framer-motion"],
            "supabase-vendor": ["@supabase/supabase-js"],
          },
        },
      },
    },
  };
});
