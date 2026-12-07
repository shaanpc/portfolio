import fs from "node:fs";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";

const SITE_URL = "https://shanpcdesigner.com";

interface SitemapEntry {
  loc: string;
  lastmod?: string;
  changefreq: "weekly" | "monthly";
  priority: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toIsoDate(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString().split("T")[0];
}

async function fetchPublishedProjectEntries(): Promise<
  Array<{ slug: string; lastmod?: string }>
> {
  const supabaseUrl = (
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const supabaseKey = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ""
  ).trim();

  if (supabaseUrl && supabaseKey) {
    try {
      const endpoint = `${supabaseUrl}/rest/v1/projects?status=eq.published&select=slug,updated_at,created_at&order=display_order.asc,created_at.asc`;
      const response = await fetch(endpoint, {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Accept: "application/json",
        },
      });
      if (response.ok) {
        const rows = (await response.json()) as Array<{
          slug?: string;
          updated_at?: string | null;
          created_at?: string | null;
        }>;
        if (Array.isArray(rows) && rows.length > 0) {
          return rows
            .filter((row) => typeof row.slug === "string" && row.slug.trim().length > 0)
            .map((row) => ({
              slug: row.slug!.trim(),
              lastmod: toIsoDate(row.updated_at || row.created_at),
            }));
        }
      }
    } catch {
      // Fall through to bundled works.json fallback
    }
  }

  try {
    const worksPath = path.resolve(process.cwd(), "src/data/works.json");
    const raw = fs.readFileSync(worksPath, "utf8");
    const parsed = JSON.parse(raw) as Array<{
      id?: string;
      status?: string;
      updatedAt?: string;
      createdAt?: string;
    }>;
    if (Array.isArray(parsed)) {
      return parsed
        .filter((item) => item && item.status !== "draft" && typeof item.id === "string" && item.id.trim())
        .map((item) => ({
          slug: item.id!.trim(),
          lastmod: toIsoDate(item.updatedAt || item.createdAt),
        }));
    }
  } catch {
    // Ignore fallback read errors
  }

  return [];
}

function buildSitemapXml(entries: SitemapEntry[]): string {
  const urls = entries
    .map((entry) => {
      const lastmodTag = entry.lastmod
        ? `\n    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`
        : "";
      return `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>${lastmodTag}\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export default async function handler(_req: IncomingMessage, res: ServerResponse) {
  const projects = await fetchPublishedProjectEntries();
  const seen = new Set<string>();
  const entries: SitemapEntry[] = [
    {
      loc: `${SITE_URL}/`,
      changefreq: "weekly",
      priority: "1.0",
    },
    {
      loc: `${SITE_URL}/work`,
      changefreq: "weekly",
      priority: "0.9",
    },
  ];

  for (const project of projects) {
    if (seen.has(project.slug)) continue;
    seen.add(project.slug);
    entries.push({
      loc: `${SITE_URL}/work/${encodeURIComponent(project.slug)}`,
      lastmod: project.lastmod,
      changefreq: "monthly",
      priority: "0.8",
    });
  }

  const xml = buildSitemapXml(entries);
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  res.end(xml);
}
