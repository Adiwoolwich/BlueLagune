import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CACHE_IMMUTABLE,
  CACHE_REVALIDATE,
  CONTENT_SECURITY_POLICY,
  cacheControlForPath,
  isHashedAsset,
  isSpaRoute,
  notFoundResponse,
  serveAssetOrSpa,
  withSecurityHeaders,
  wwwRedirect,
} from "../worker/http";

function makeFakeAssets(files: Record<string, { body: string; contentType: string }>) {
  return {
    async fetch(input: RequestInfo | URL): Promise<Response> {
      const req = input instanceof Request ? input : new Request(input);
      const url = new URL(req.url);
      const key = url.pathname === "/" ? "/index.html" : url.pathname;
      const entry = files[key];
      if (!entry) return new Response("Not Found", { status: 404 });
      return new Response(req.method === "HEAD" ? null : entry.body, {
        status: 200,
        headers: { "Content-Type": entry.contentType },
      });
    },
  };
}

const SAMPLE_ASSETS = makeFakeAssets({
  "/index.html": { body: "<!doctype html><html><body><div id=root></div></body></html>", contentType: "text/html; charset=utf-8" },
  "/assets/index-BiDSVdfq.js": { body: "console.log('ok');", contentType: "application/javascript; charset=utf-8" },
  "/assets/index-BvPpMjRO.css": { body: "body{margin:0}", contentType: "text/css; charset=utf-8" },
  "/assets/inter-latin-400-normal-AbCd1234.woff2": { body: "font", contentType: "font/woff2" },
  "/robots.txt": { body: "User-agent: *\nAllow: /\n", contentType: "text/plain; charset=utf-8" },
  "/sw.js": { body: "self.addEventListener('fetch', () => {});", contentType: "application/javascript; charset=utf-8" },
  "/favicon.svg": { body: "<svg/>", contentType: "image/svg+xml" },
});

describe("www.blue-lagune.com -> 301 Redirect", () => {
  it("leitet www-Root per 301 auf Apex um", () => {
    const res = wwwRedirect(new URL("https://www.blue-lagune.com/"));
    expect(res).not.toBeNull();
    expect(res!.status).toBe(301);
    expect(res!.headers.get("Location")).toBe("https://blue-lagune.com/");
    expect(res!.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res!.headers.get("Strict-Transport-Security")).toContain("max-age=31536000");
  });

  it("erhält Pfad und Query-String exakt", () => {
    const res = wwwRedirect(new URL("https://www.blue-lagune.com/impressum?lang=en&lat=50.94"));
    expect(res!.status).toBe(301);
    expect(res!.headers.get("Location")).toBe("https://blue-lagune.com/impressum?lang=en&lat=50.94");
  });

  it("lässt Apex, workers.dev und localhost unberührt", () => {
    expect(wwwRedirect(new URL("https://blue-lagune.com/"))).toBeNull();
    expect(wwwRedirect(new URL("https://bluelagune.example.workers.dev/"))).toBeNull();
    expect(wwwRedirect(new URL("http://127.0.0.1:9814/"))).toBeNull();
  });
});

describe("SPA-Routen & echte HTTP-404 statt Soft-404", () => {
  it("erlaubt genau die gültigen SPA-Routen (inkl. Trailing-Slash)", () => {
    for (const p of ["/", "/index.html", "/impressum", "/impressum/", "/datenschutz", "/feedback", "/pro", "/pro/"]) {
      expect(isSpaRoute(p), p).toBe(true);
    }
    for (const p of ["/diese-seite-gibt-es-nicht", "/impressum/extra", "/api/foo", "/assets/index-BiDSVdfq.js"]) {
      expect(isSpaRoute(p), p).toBe(false);
    }
  });

  it("liefert für alle gültigen SPA-Routen HTTP 200 mit index.html und Revalidate-Cache", async () => {
    for (const p of ["/", "/impressum", "/datenschutz", "/feedback", "/pro?pro=eu"]) {
      const url = new URL(`https://blue-lagune.com${p}`);
      const res = await serveAssetOrSpa(new Request(url), url, SAMPLE_ASSETS);
      expect(res.status, p).toBe(200);
      expect(res.headers.get("Content-Type")).toContain("text/html");
      expect(res.headers.get("Cache-Control")).toBe(CACHE_REVALIDATE);
      expect(await res.text()).toContain('<div id=root>');
    }
  });

  it("liefert für unbekannte Seiten echtes HTTP 404 (HTML, noindex, no-store)", async () => {
    const url = new URL("https://blue-lagune.com/diese-seite-gibt-es-nicht-404-check");
    const res = await serveAssetOrSpa(new Request(url), url, SAMPLE_ASSETS);
    expect(res.status).toBe(404);
    expect(res.headers.get("Content-Type")).toContain("text/html");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
    const body = await res.text();
    expect(body).toContain("404");
    expect(body).toContain('href="/"');
  });

  it("liefert für unbekannte /api/*-Pfade JSON-404 und für fehlende Assets Text-404", async () => {
    const apiUrl = new URL("https://blue-lagune.com/api/unbekannt");
    const apiRes = notFoundResponse(new Request(apiUrl), apiUrl);
    expect(apiRes.status).toBe(404);
    expect(apiRes.headers.get("Content-Type")).toContain("application/json");
    expect(await apiRes.json()).toEqual({ ok: false, error: "not_found" });

    const assetUrl = new URL("https://blue-lagune.com/assets/missing-123456.js");
    const assetRes = await serveAssetOrSpa(new Request(assetUrl), assetUrl, SAMPLE_ASSETS);
    expect(assetRes.status).toBe(404);
    expect(assetRes.headers.get("Content-Type")).toContain("text/plain");
    expect(assetRes.headers.get("Cache-Control")).toBe("no-store");
  });

  it("unterstützt HEAD auf 404 ohne Body", () => {
    const url = new URL("https://blue-lagune.com/nicht-da");
    const res = notFoundResponse(new Request(url, { method: "HEAD" }), url);
    expect(res.status).toBe(404);
    expect(res.body).toBeNull();
  });
});

describe("immutable-Caching für /assets/* vs. HTML/SW/Robots", () => {
  it("erkennt gehashte Vite-Assets unter /assets/*", () => {
    expect(isHashedAsset("/assets/index-BiDSVdfq.js")).toBe(true);
    expect(isHashedAsset("/assets/index-BvPpMjRO.css")).toBe(true);
    expect(isHashedAsset("/assets/inter-latin-400-normal-AbCd1234.woff2")).toBe(true);
    expect(isHashedAsset("/sw.js")).toBe(false);
    expect(isHashedAsset("/robots.txt")).toBe(false);
    expect(isHashedAsset("/sitemap.xml")).toBe(false);
    expect(isHashedAsset("/index.html")).toBe(false);
    expect(isHashedAsset("/")).toBe(false);
  });

  it("setzt Cache-Control immutable auf gehashte Assets und must-revalidate auf HTML/SW/Robots", async () => {
    expect(cacheControlForPath("/assets/index-BiDSVdfq.js")).toBe(CACHE_IMMUTABLE);
    expect(cacheControlForPath("/robots.txt")).toBe(CACHE_REVALIDATE);
    expect(cacheControlForPath("/sw.js")).toBe(CACHE_REVALIDATE);

    const jsUrl = new URL("https://blue-lagune.com/assets/index-BiDSVdfq.js");
    const jsRes = await serveAssetOrSpa(new Request(jsUrl), jsUrl, SAMPLE_ASSETS);
    expect(jsRes.status).toBe(200);
    expect(jsRes.headers.get("Cache-Control")).toBe(CACHE_IMMUTABLE);

    const swUrl = new URL("https://blue-lagune.com/sw.js");
    const swRes = await serveAssetOrSpa(new Request(swUrl), swUrl, SAMPLE_ASSETS);
    expect(swRes.status).toBe(200);
    expect(swRes.headers.get("Cache-Control")).toBe(CACHE_REVALIDATE);
  });
});

describe("Security-Header & Karten-Kompatibilität", () => {
  it("setzt alle Pflicht-Security-Header auf HTML-Antworten inkl. kompatibler CSP & Geolocation", async () => {
    const url = new URL("https://blue-lagune.com/");
    const res = await serveAssetOrSpa(new Request(url), url, SAMPLE_ASSETS);
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Strict-Transport-Security")).toBe("max-age=31536000; includeSubDomains");
    expect(res.headers.get("Permissions-Policy")).toContain("geolocation=(self)");
    expect(res.headers.get("Permissions-Policy")).toContain("camera=()");
    expect(res.headers.get("Permissions-Policy")).toContain("microphone=()");

    const csp = res.headers.get("Content-Security-Policy") ?? "";
    expect(csp).toBe(CONTENT_SECURITY_POLICY);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("https://ibasemaps-api.arcgis.com");
    expect(csp).toContain("https://tiles.openfreemap.org");
    expect(csp).toContain("https://tiles.maps.eox.at");
    expect(csp).toContain("https://nominatim.openstreetmap.org");
    expect(csp).toContain("https://router.project-osrm.org");
    expect(csp).toContain("worker-src 'self' blob:");
  });

  it("setzt Security-Header auch auf JSON-/API-Antworten", () => {
    const res = withSecurityHeaders(Response.json({ ok: true }), { isHtml: false });
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Content-Security-Policy")).toBe("frame-ancestors 'none'");
  });
});

describe("wrangler.toml Vertragsprüfung", () => {
  const toml = readFileSync(path.resolve(__dirname, "../wrangler.toml"), "utf8");

  it("enthält workers_dev = true, Apex Custom Domain, www Route und not_found_handling = none", () => {
    expect(toml).toMatch(/^workers_dev\s*=\s*true$/m);
    expect(toml).toContain('pattern = "blue-lagune.com"');
    expect(toml).toContain("custom_domain = true");
    expect(toml).toContain('pattern = "www.blue-lagune.com/*"');
    expect(toml).toContain('zone_name = "blue-lagune.com"');
    expect(toml).toContain('not_found_handling = "none"');
    expect(toml).not.toContain('single-page-application');
  });
});

describe("404-Seite Layout & Kontrast (Cringe-Nachbesserung)", () => {
  it("body mit box-sizing:border-box, Button #0369a1, keine tote Dark-Regel", async () => {
    const url = new URL("https://blue-lagune.com/nicht-da");
    const html = await notFoundResponse(new Request(url), url).text();
    expect(html).toMatch(/body \{[^}]*box-sizing: border-box/);
    expect(html).toMatch(/a \{[^}]*background: #0369a1/);
    expect(html).toContain("background: #075985");
    expect(html).not.toContain("#38bdf8");
    expect(html).not.toContain("#0284c7");
  });
});
