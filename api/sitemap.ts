import type { IncomingMessage, ServerResponse } from "node:http";

const SITE_URL = "https://shanpcdesigner.com";

interface SitemapEntry {
  loc: string;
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

function buildSitemapXml(entries: SitemapEntry[]): string {
  const urls = entries
    .map(
      (entry) =>
        `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`,
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export default async function handler(_req: IncomingMessage, res: ServerResponse) {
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
    {
      loc: `${SITE_URL}/studio`,
      changefreq: "monthly",
      priority: "0.8",
    },
  ];

  const xml = buildSitemapXml(entries);
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  res.end(xml);
}
