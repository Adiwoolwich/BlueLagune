import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { wwwRedirect, APEX_HOST, WWW_HOST } from "../worker/www";

// BL-22: www.blue-lagune.com -> 301 auf https://blue-lagune.com, Pfad und Query bleiben erhalten (COP-Muster).
describe("BL-22 www -> Apex (301)", () => {
  it("www mit Pfad und Query -> 301 auf den Apex, gleicher Pfad und gleiche Query", () => {
    const r = wwwRedirect(new URL("https://www.blue-lagune.com/karte?x=1&y=a%20b"));
    expect(r).not.toBeNull();
    expect(r!.status).toBe(301);
    expect(r!.headers.get("Location")).toBe("https://blue-lagune.com/karte?x=1&y=a%20b");
  });

  it("www ohne Pfad -> https://blue-lagune.com/", () => {
    const r = wwwRedirect(new URL("https://www.blue-lagune.com"));
    expect(r!.status).toBe(301);
    expect(r!.headers.get("Location")).toBe("https://blue-lagune.com/");
  });

  it("http://www und Großschreibung im Host -> ebenfalls 301 auf https-Apex", () => {
    const r = wwwRedirect(new URL("http://WWW.Blue-Lagune.com/api/visitors?q=1"));
    expect(r!.status).toBe(301);
    expect(r!.headers.get("Location")).toBe("https://blue-lagune.com/api/visitors?q=1");
  });

  it("301 hat keinen Body und setzt kein Cookie", async () => {
    const r = wwwRedirect(new URL("https://www.blue-lagune.com/x"))!;
    expect(await r.text()).toBe("");
    expect(r.headers.get("Set-Cookie")).toBeNull();
  });

  it("Apex, workers.dev und localhost bleiben unverändert (null)", () => {
    for (const u of [
      "https://blue-lagune.com/karte?x=1",
      "https://bluelagune.adiwolf86.workers.dev/",
      "http://127.0.0.1:9800/",
      "https://www.blue-lagune.com.evil.example/",
      "https://xwww.blue-lagune.com/",
    ]) expect(wwwRedirect(new URL(u))).toBeNull();
  });

  it("Hosts als Konstanten", () => {
    expect(APEX_HOST).toBe("blue-lagune.com");
    expect(WWW_HOST).toBe("www.blue-lagune.com");
  });

  it("worker.ts biegt www ganz am Anfang von fetch ab (vor Sitemap, API, Zähler, Assets)", () => {
    const w = readFileSync("worker.ts", "utf8");
    const start = w.indexOf("async fetch(request: Request, env: Env, ctx: ExecutionContext)");
    expect(start).toBeGreaterThan(0);
    const body = w.slice(start);
    const iRedirect = body.indexOf("wwwRedirect(url)");
    expect(iRedirect).toBeGreaterThan(0);
    for (const later of ['"/sitemap.xml"', '"/api/visitors"', "countVisit(", "env.ASSETS.fetch("]) {
      expect(body.indexOf(later)).toBeGreaterThan(iRedirect);
    }
  });
});

describe("BL-22 wrangler.toml: Apex bleibt Custom Domain, www kommt als Route dazu", () => {
  const t = readFileSync("wrangler.toml", "utf8");
  const routes = [...t.matchAll(/\[\[routes\]\]\s*\n((?:[a-z_]+\s*=.*\n?)+)/g)].map((m) => m[1]);

  it("genau zwei Routen-Einträge", () => {
    expect(routes.length).toBe(2);
  });

  it("Apex blue-lagune.com als Custom Domain (wie heute live), sonst nimmt der Deploy ihn weg", () => {
    const apex = routes.find((r) => /pattern\s*=\s*"blue-lagune\.com"/.test(r));
    expect(apex).toBeDefined();
    expect(apex).toMatch(/custom_domain\s*=\s*true/);
  });

  it("www.blue-lagune.com/* als Route in der Zone blue-lagune.com, keine Custom Domain (keine DNS-Änderung)", () => {
    const www = routes.find((r) => /pattern\s*=\s*"www\.blue-lagune\.com\/\*"/.test(r));
    expect(www).toBeDefined();
    expect(www).toMatch(/zone_name\s*=\s*"blue-lagune\.com"/);
    expect(www).not.toMatch(/custom_domain/);
  });

  it("workers_dev = true bleibt wie heute (sonst schaltet wrangler workers.dev mit routes ab)", () => {
    expect(t).toMatch(/^workers_dev\s*=\s*true\s*$/m);
  });

  it("Assets: run_worker_first bleibt true (Worker sieht www vor den Assets)", () => {
    expect(t).toMatch(/run_worker_first\s*=\s*true/);
  });
});
