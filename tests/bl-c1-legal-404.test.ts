import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { LEGAL } from "../src/lib/legal";

vi.mock("cloudflare:email", () => ({
  EmailMessage: class EmailMessage {
    constructor(public from: string, public to: string, public raw: string) {}
  },
}));

import worker, { type Env } from "../worker";

function makeEnv() {
  const assetFetches: string[] = [];
  const visitCalls: string[] = [];
  const env: Env = {
    ASSETS: {
      fetch: vi.fn(async (req: Request) => {
        const u = new URL(req.url);
        assetFetches.push(u.pathname);
        // Wie echtes ASSETS mit not_found_handling = "none" (891c783): nur vorhandene Dateien liefern 200.
        if (u.pathname !== "/" && !/\.[a-z0-9]+$/i.test(u.pathname)) return new Response("not found", { status: 404 });
        return new Response(`<html><body>SPA:${u.pathname}</body></html>`, {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      }),
    } as unknown as Fetcher,
    VISITORS: {
      idFromName: vi.fn(() => "global"),
      get: vi.fn(() => ({
        fetch: vi.fn(async (input: RequestInfo | URL) => {
          const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
          visitCalls.push(url);
          if (url.endsWith("/count")) return Response.json({ count: 42 });
          return Response.json({ ok: true });
        }),
      })),
    } as unknown as DurableObjectNamespace,
    EMAIL: { send: vi.fn(async () => undefined) },
  };
  const ctx = {
    waitUntil: vi.fn((p: Promise<unknown>) => { void p; }),
    passThroughOnException: vi.fn(),
  } as unknown as ExecutionContext;
  return { env, ctx, assetFetches, visitCalls };
}

describe("C1: BL-7/BL-23 Kontakt-E-Mail", () => {
  it("LEGAL.email zeigt auf adiwolf86@mail.grokbot.com (nicht mehr kontakt@blue-lagune.com)", () => {
    expect(LEGAL.email).toBe("adiwolf86@mail.grokbot.com");
    expect(LEGAL.email).not.toBe("kontakt@blue-lagune.com");
  });

  it("legal-pages.tsx referenziert LEGAL.email (keine hartcodierte Alt-Adresse)", () => {
    const src = readFileSync("src/components/legal-pages.tsx", "utf8");
    expect(src).toContain("LEGAL.email");
    expect(src).not.toContain("kontakt@blue-lagune.com");
  });

  it("Feedback-Ziel /api/feedback: worker.ts und wrangler.toml nutzen adiwolf86@mail.grokbot.com (CF-verifiziert 22.12.2026), nicht mehr die Alt-Adresse", () => {
    const wSrc = readFileSync("worker.ts", "utf8");
    const wrSrc = readFileSync("wrangler.toml", "utf8");
    expect(wSrc).toContain('const FEEDBACK_TO = "adiwolf86@mail.grokbot.com";');
    expect(wrSrc).toContain('destination_address = "adiwolf86@mail.grokbot.com"');
    expect(wSrc).not.toContain("woolwichvcc@gmail.com");
    expect(wrSrc).not.toContain("woolwichvcc@gmail.com");
  });
});

describe("C1: BL-4 Echte HTTP-404 im Worker", () => {
  it("unbekannter Pfad liefert echten HTTP 404 (deutsch, noindex, Link zu /) und keinen SPA-200", async () => {
    const { env, ctx, assetFetches, visitCalls } = makeEnv();
    const res = await worker.fetch(new Request("https://blue-lagune.com/nicht-existent-404-test"), env, ctx);
    expect(res.status).toBe(404);
    expect(res.headers.get("Content-Type")).toContain("text/html");
    expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
    const html = await res.text();
    expect(html).toContain("404");
    expect(html).toContain("Seite nicht gefunden");
    expect(html).toContain('href="/"');
    expect(html).toContain('name="robots" content="noindex');
    expect(assetFetches).not.toContain("/index.html");
    expect(visitCalls).toHaveLength(0);
  });

  it("unbekannte Unterpfade wie /en/impressum oder /nl/ liefern ebenfalls HTTP 404", async () => {
    for (const p of ["/en/impressum", "/nl/", "/foo/bar/baz"]) {
      const { env, ctx, assetFetches } = makeEnv();
      const res = await worker.fetch(new Request(`https://blue-lagune.com${p}`), env, ctx);
      expect(res.status, `Pfad ${p} muss 404 liefern`).toBe(404);
      expect(assetFetches).not.toContain("/index.html");
    }
  });

  it("unbekannte /api/*-Routen liefern JSON 404 statt SPA-Fallback", async () => {
    const { env, ctx, assetFetches } = makeEnv();
    const res = await worker.fetch(new Request("https://blue-lagune.com/api/gibt-es-nicht"), env, ctx);
    expect(res.status).toBe(404);
    expect(res.headers.get("Content-Type")).toContain("application/json");
    expect(assetFetches).toHaveLength(0);
  });

  it("erlaubte SPA-Routen werden weiterhin mit 200 an ASSETS durchgereicht", async () => {
    for (const p of ["/", "/impressum", "/impressum/", "/datenschutz", "/feedback", "/pro"]) {
      const { env, ctx, assetFetches } = makeEnv();
      const res = await worker.fetch(new Request(`https://blue-lagune.com${p}`), env, ctx);
      expect(res.status, `Pfad ${p} muss 200 liefern`).toBe(200);
      // 891c783: SPA-Routen werden auf /index.html umgeschrieben ("/" direkt).
      expect(assetFetches).toContain(p === "/" ? "/" : "/index.html");
    }
  });

  it("statische Assets und bekannte Root-Dateien werden weiterhin an ASSETS durchgereicht", async () => {
    for (const p of [
      "/assets/index-abc.js",
      "/mock-sat/mock-0.svg",
      "/robots.txt",
      "/favicon.svg",
      "/og.jpg",
      "/sw.js",
      "/manifest.webmanifest",
    ]) {
      const { env, ctx, assetFetches } = makeEnv();
      const res = await worker.fetch(new Request(`https://blue-lagune.com${p}`), env, ctx);
      expect(res.status, `Asset ${p} muss 200 liefern`).toBe(200);
      expect(assetFetches).toContain(p);
    }
  });

  it("Worker-eigene Routen (/sitemap.xml, /api/visitors, /admin/besuche) bleiben intakt", async () => {
    const { env, ctx } = makeEnv();
    const sm = await worker.fetch(new Request("https://blue-lagune.com/sitemap.xml"), env, ctx);
    expect(sm.status).toBe(200);
    expect(sm.headers.get("Content-Type")).toContain("application/xml");

    const vis = await worker.fetch(new Request("https://blue-lagune.com/api/visitors"), env, ctx);
    expect(vis.status).toBe(200);
    expect(await vis.json()).toEqual({ count: 42 });

    const adm = await worker.fetch(new Request("https://blue-lagune.com/admin/besuche"), env, ctx);
    expect(adm.status).toBe(200);
  });
});
