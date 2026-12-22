import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("cloudflare:email", () => ({
  EmailMessage: class EmailMessage {
    constructor(public from: string, public to: string, public raw: string) {}
  },
}));

import worker, { type Env } from "../worker";

function makeEnv(): { env: Env; ctx: ExecutionContext } {
  const env: Env = {
    ASSETS: { fetch: vi.fn(async () => new Response("ok")) } as unknown as Fetcher,
    VISITORS: {
      idFromName: vi.fn(() => "global"),
      get: vi.fn(() => ({ fetch: vi.fn(async () => Response.json({ ok: true })) })),
    } as unknown as DurableObjectNamespace,
    EMAIL: { send: vi.fn(async () => undefined) },
  };
  const ctx = {
    waitUntil: vi.fn(),
    passThroughOnException: vi.fn(),
  } as unknown as ExecutionContext;
  return { env, ctx };
}

describe("C2: BL-4 Sitemap-Basis", () => {
  it("public/sitemap.xml ist gültiges XML mit kanonischen https://blue-lagune.com-URLs, lastmod und ohne tote Routen", () => {
    const xml = readFileSync("public/sitemap.xml", "utf8");
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');

    const locs = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]);
    expect(locs).toEqual([
      "https://blue-lagune.com/",
      "https://blue-lagune.com/feedback",
      "https://blue-lagune.com/impressum",
      "https://blue-lagune.com/datenschutz",
    ]);

    const lastmods = Array.from(xml.matchAll(/<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/g)).map((m) => m[1]);
    expect(lastmods).toHaveLength(locs.length);

    expect(xml).not.toMatch(/\/nl\/|\/en\/|\/admin\/|\/api\/|http:\/\/blue-lagune\.com|www\.blue-lagune\.com/);
  });

  it("Worker /sitemap.xml liefert exakt denselben Inhalt wie public/sitemap.xml (Single Source of Truth)", async () => {
    const { env, ctx } = makeEnv();
    const res = await worker.fetch(new Request("https://blue-lagune.com/sitemap.xml"), env, ctx);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("application/xml");
    const body = await res.text();
    const fileXml = readFileSync("public/sitemap.xml", "utf8");
    expect(body.trim()).toBe(fileXml.trim());
  });
});

describe("C2: BL-4 Startseitentext (SEO-Info für Wohnmobil-Entsorgungsstationen)", () => {
  it("HomeSeoIntro-Komponente existiert mit prägnantem deutschem Erklärtext", () => {
    expect(existsSync("src/components/home-seo-intro.tsx")).toBe(true);
    const src = readFileSync("src/components/home-seo-intro.tsx", "utf8");
    expect(src).toContain("data-bl-home-seo");
    expect(src).toContain("Wohnmobil");
    expect(src).toContain("Chemietoilette");
    expect(src).toContain("Kassettentoilette");
    expect(src).toContain("Grauwasser");
    expect(src).toContain("Deutschland");
    expect(src).toContain("Niederlande");
  });

  it("Startseitentext ist in App.tsx (Landing sichtbar + Kartenansicht sr-only) und design-shell.tsx eingebunden", () => {
    const appSrc = readFileSync("src/App.tsx", "utf8");
    const dsSrc = readFileSync("src/components/shell/design-shell.tsx", "utf8");
    expect(appSrc).toContain("HomeSeoIntro");
    expect(appSrc).toContain('variant="visible"');
    expect(appSrc).toContain('variant="sr"');
    expect(dsSrc).toContain("HomeSeoIntro");
  });
});
