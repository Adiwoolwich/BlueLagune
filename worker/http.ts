/**
 * HTTP-Grundregeln für den Blue-Lagune-Worker:
 * - www.blue-lagune.com -> 301 auf https://blue-lagune.com (Pfad & Query erhalten)
 * - Echte HTTP-404 statt Soft-404 (nur erlaubte SPA-Routen liefern index.html)
 * - Kompatible Security-Header (CSP, HSTS, X-Frame-Options, Permissions-Policy, etc.)
 * - immutable-Caching für gehashte Vite-Assets unter /assets/*
 */

export const APEX_HOST = "blue-lagune.com";
export const WWW_HOST = "www.blue-lagune.com";

/** Gültige SPA-Routen aus src/App.tsx (Startseite, Rechtliches, Feedback, Pro-Test). */
export const SPA_ROUTES = new Set<string>([
  "/",
  "/index.html",
  "/impressum",
  "/datenschutz",
  "/feedback",
  "/pro",
]);

/** Vite-Hash-Assets unter /assets/* (z. B. /assets/index-BiDSVdfq.js, /assets/inter-latin-400-normal-abc123.woff2). */
const HASHED_ASSET_RE = /^\/assets\/.+-[A-Za-z0-9_-]{6,}\.[a-z0-9]+$/i;
const ASSET_EXT_RE = /\.(js|mjs|css|png|jpe?g|gif|svg|ico|webp|avif|woff2?|ttf|eot|map|json|xml|txt|webmanifest)$/i;

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://tiles.openfreemap.org https://ibasemaps-api.arcgis.com https://tiles.maps.eox.at https://nominatim.openstreetmap.org https://router.project-osrm.org https://*.basemaps.cartocdn.com",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
].join("; ");

export const BASE_SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Permissions-Policy": "camera=(), microphone=(), payment=(), usb=(), geolocation=(self)",
};

export const CACHE_IMMUTABLE = "public, max-age=31536000, immutable";
export const CACHE_REVALIDATE = "public, max-age=0, must-revalidate";

export function normalizePath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed || "/";
}

export function isSpaRoute(pathname: string): boolean {
  return SPA_ROUTES.has(normalizePath(pathname));
}

export function isHashedAsset(pathname: string): boolean {
  return HASHED_ASSET_RE.test(pathname);
}

export function cacheControlForPath(pathname: string): string {
  if (isHashedAsset(pathname)) return CACHE_IMMUTABLE;
  return CACHE_REVALIDATE;
}

export function wwwRedirect(url: URL): Response | null {
  if (url.hostname.toLowerCase() !== WWW_HOST) return null;
  const location = `https://${APEX_HOST}${url.pathname}${url.search}`;
  return new Response(null, {
    status: 301,
    headers: {
      Location: location,
      "Cache-Control": "public, max-age=3600",
      ...BASE_SECURITY_HEADERS,
      "Content-Security-Policy": "frame-ancestors 'none'",
    },
  });
}

export function withSecurityHeaders(
  response: Response,
  options?: { isHtml?: boolean; cacheControl?: string },
): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(BASE_SECURITY_HEADERS)) {
    headers.set(key, value);
  }
  const contentType = headers.get("Content-Type") ?? "";
  const isHtml = options?.isHtml ?? contentType.toLowerCase().includes("text/html");
  headers.set("Content-Security-Policy", isHtml ? CONTENT_SECURITY_POLICY : "frame-ancestors 'none'");
  if (options?.cacheControl) {
    headers.set("Cache-Control", options.cacheControl);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export const NOT_FOUND_HTML = `<!doctype html>
<html lang="de">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex" />
  <title>404 – Seite nicht gefunden | Blue Lagune</title>
  <style>
    :root { color-scheme: light dark; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; display: grid; place-items: center; box-sizing: border-box; min-height: 100dvh; padding: 1.5rem; background: #f8fafc; color: #0f172a; }
    @media (prefers-color-scheme: dark) { body { background: #0b1220; color: #e2e8f0; } }
    main { max-width: 28rem; text-align: center; }
    h1 { font-size: 1.5rem; margin: 0 0 0.75rem; }
    p { margin: 0 0 1.25rem; line-height: 1.5; opacity: 0.85; }
    a { display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; min-height: 44px; padding: 0.65rem 1.25rem; border-radius: 999px; background: #0369a1; color: #fff; text-decoration: none; font-weight: 600; }
    a:hover, a:focus-visible { background: #075985; }
  </style>
</head>
<body>
  <main>
    <h1>404 – Seite nicht gefunden</h1>
    <p>Die angeforderte Seite existiert bei Blue Lagune nicht.</p>
    <a href="/">Zurück zur Karte</a>
  </main>
</body>
</html>
`;

export function notFoundResponse(request: Request, url: URL): Response {
  const isHead = request.method === "HEAD";
  if (url.pathname.startsWith("/api/")) {
    return withSecurityHeaders(
      new Response(isHead ? null : JSON.stringify({ ok: false, error: "not_found" }), {
        status: 404,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex",
        },
      }),
      { isHtml: false },
    );
  }
  if (url.pathname.startsWith("/assets/") || ASSET_EXT_RE.test(url.pathname)) {
    return withSecurityHeaders(
      new Response(isHead ? null : "404 Not Found\n", {
        status: 404,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex",
        },
      }),
      { isHtml: false },
    );
  }
  return withSecurityHeaders(
    new Response(isHead ? null : NOT_FOUND_HTML, {
      status: 404,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex",
      },
    }),
    { isHtml: true },
  );
}

/**
 * Bedient statische Dateien & erlaubte SPA-Routen über ASSETS.
 * Unbekannte Pfade erhalten echtes HTTP 404 statt Soft-404.
 */
export async function serveAssetOrSpa(
  request: Request,
  url: URL,
  assets: { fetch: (input: RequestInfo | URL) => Promise<Response> },
): Promise<Response> {
  if ((request.method === "GET" || request.method === "HEAD") && isSpaRoute(url.pathname)) {
    const assetReq =
      url.pathname === "/" || url.pathname === "/index.html"
        ? request
        : new Request(new URL("/index.html", url.origin), {
            method: request.method,
            headers: request.headers,
          });
    const res = await assets.fetch(assetReq);
    if (res.status === 404) return notFoundResponse(request, url);
    return withSecurityHeaders(res, { isHtml: true, cacheControl: CACHE_REVALIDATE });
  }

  const assetRes = await assets.fetch(request);
  if (assetRes.status === 404) {
    return notFoundResponse(request, url);
  }
  return withSecurityHeaders(assetRes, {
    cacheControl: cacheControlForPath(url.pathname),
  });
}
