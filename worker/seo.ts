/**
 * SEO-, Sitemap- und 404-Routing-Helfer für den Cloudflare Worker.
 * Rein funktional (ohne cloudflare:*-Imports), damit Vitest und Worker denselben Code nutzen.
 */

const SPA_ROUTES = new Set(["/", "/index.html", "/impressum", "/datenschutz", "/feedback", "/pro"]);

const STATIC_EXT_RE = /\.(js|css|png|jpe?g|svg|ico|webp|woff2?|map|json|txt|xml|webmanifest)$/i;

export function normalizePathname(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

export function isSpaRoute(pathname: string): boolean {
  return SPA_ROUTES.has(normalizePathname(pathname));
}

export function isStaticAssetPath(pathname: string): boolean {
  if (pathname.startsWith("/assets/") || pathname.startsWith("/mock-sat/")) return true;
  return STATIC_EXT_RE.test(pathname);
}

export const NOT_FOUND_HTML = `<!doctype html>
<html lang="de">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex, follow" />
    <title>404 – Seite nicht gefunden | Blue Lagune</title>
    <style>
      :root { color-scheme: light dark; }
      body {
        margin: 0;
        box-sizing: border-box;
        min-height: 100dvh;
        display: grid;
        place-items: center;
        padding: 24px;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #0c181d;
        color: #ecf4f6;
      }
      main {
        max-width: 440px;
        width: 100%;
        padding: 28px 24px;
        border-radius: 16px;
        background: #13252c;
        border: 1px solid rgba(236, 244, 246, 0.14);
        box-sizing: border-box;
      }
      .code {
        margin: 0 0 8px;
        font-size: 13px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #6fd3d3;
        font-weight: 600;
      }
      h1 { margin: 0 0 12px; font-size: 24px; line-height: 1.25; }
      p { margin: 0 0 20px; font-size: 15px; line-height: 1.5; color: #b8cdd3; }
      a.cta {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: 44px;
        padding: 0 20px;
        border-radius: 999px;
        background: #1ea8a8;
        color: #062023;
        font-weight: 600;
        text-decoration: none;
      }
      nav {
        margin-top: 20px;
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        font-size: 13px;
      }
      nav a { color: #9fc2cb; text-decoration: underline; text-underline-offset: 3px; }
    </style>
  </head>
  <body>
    <main>
      <p class="code">HTTP 404</p>
      <h1>Seite nicht gefunden</h1>
      <p>Die angeforderte Seite existiert bei Blue Lagune nicht oder wurde verschoben.</p>
      <a class="cta" href="/">Zurück zur Karte</a>
      <nav aria-label="Weitere Seiten">
        <a href="/feedback">Feedback</a>
        <a href="/impressum">Impressum</a>
        <a href="/datenschutz">Datenschutz</a>
      </nav>
    </main>
  </body>
</html>
`;

export function notFoundHtmlResponse(): Response {
  return new Response(NOT_FOUND_HTML, {
    status: 404,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, follow",
    },
  });
}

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
