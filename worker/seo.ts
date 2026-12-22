/**
 * SEO- und Sitemap-Helfer für den Cloudflare Worker.
 * Rein funktional (ohne cloudflare:*-Imports), damit Vitest und Worker denselben Code nutzen.
 */

// 404-Auslieferung, SPA-Routen & Security-Header: einzige Quelle ist worker/http.ts (Akut-Paket 891c783).

export interface SitemapEntry {
  loc: string;
  lastmod: string;
  changefreq: "daily" | "weekly" | "monthly" | "yearly";
  priority: string;
}

export const SITEMAP_LASTMOD = "2026-12-22";

export const SITEMAP_ENTRIES: readonly SitemapEntry[] = [
  { loc: "https://blue-lagune.com/", lastmod: SITEMAP_LASTMOD, changefreq: "daily", priority: "1.0" },
  { loc: "https://blue-lagune.com/feedback", lastmod: SITEMAP_LASTMOD, changefreq: "monthly", priority: "0.6" },
  { loc: "https://blue-lagune.com/impressum", lastmod: SITEMAP_LASTMOD, changefreq: "yearly", priority: "0.3" },
  { loc: "https://blue-lagune.com/datenschutz", lastmod: SITEMAP_LASTMOD, changefreq: "yearly", priority: "0.3" },
];

export function buildSitemapXml(entries: readonly SitemapEntry[] = SITEMAP_ENTRIES): string {
  const urls = entries
    .map(
      (e) =>
        `  <url>\n    <loc>${e.loc}</loc>\n    <lastmod>${e.lastmod}</lastmod>\n    <changefreq>${e.changefreq}</changefreq>\n    <priority>${e.priority}</priority>\n  </url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
