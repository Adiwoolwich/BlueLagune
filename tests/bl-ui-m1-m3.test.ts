import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";

const read = (p: string) => readFileSync(p, "utf8");
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function pngDims(path: string): { width: number; height: number } {
  const buf = readFileSync(path);
  expect(buf.subarray(0, 8).equals(PNG_SIG), `${path} muss gültige PNG-Signatur haben`).toBe(true);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

describe("BlueLagune UI-Paket M1–M3 (BL-19, BL-20, BL-21, BL-15, BL-18, BL-13)", () => {
  it("M1 / BL-19 & BL-20: Klarheit-Platzhalter komplett entfernt, exakt 2 Karten-Ebenen (Straßenkarte + Satellit)", () => {
    const k1 = read("src/components/shell/konzept1.tsx");
    const css = read("src/theme/shell.css");
    expect(k1).not.toMatch(/Klarheit|Clarity|clarityNote|data-clarity|k1-badge-ph|data-k1-placeholder|data-k1-clarity-note/);
    expect(css).not.toMatch(/k1-thumb-clarity|data-clarity|k1-badge-ph|k1-ph-note/);
    expect(k1).toMatch(/\(\["map", "sat"\] as const\)/);
    expect(k1).toMatch(/de: "Straßenkarte"/);
    expect(k1).toMatch(/de: "Satellit"/);
  });

  it("M1 / BL-21: Pro-Chip oben rechts auf der Karte entfernt; Pro-Tab in Tab-Leiste bleibt", () => {
    const k1 = read("src/components/shell/konzept1.tsx");
    const css = read("src/theme/shell.css");
    const proCss = read("src/theme/pro-k1.css");
    expect(k1).not.toMatch(/k1-pro-chip|data-k1-pro-chip|useK1ProChipSeen/);
    expect(css).not.toMatch(/k1-pro-chip/);
    expect(proCss).not.toMatch(/k1-pro-chip/);
    expect(k1).toMatch(/\{ id: "pro", icon: Crown \}/);
  });

  it("M2 / BL-15: Gut sichtbarer Feedback-Button (≥ 44 px, /feedback, nur var(--bl-*))", () => {
    const k1 = read("src/components/shell/konzept1.tsx");
    const css = read("src/theme/shell.css");
    expect(k1).toMatch(/data-k1-feedback-btn/);
    expect(k1).toMatch(/href="\/feedback"/);
    expect(css).toMatch(/\.k1-feedback-btn\s*\{[\s\S]*?min-height:\s*44px/);
    expect(css).toMatch(/\.k1-feedback-btn:focus-visible/);
  });

  it("M2 / BL-18: Eigenen Standort als klar erkennbares Wohnmobil-Symbol (CAMPER_SVG) mit barrierefreiem Label", () => {
    const smap = read("src/components/station-map.tsx");
    const m = smap.match(/export const CAMPER_SVG = `([^`]+)`;/);
    expect(m, "CAMPER_SVG muss in station-map.tsx definiert sein").not.toBeNull();
    const svg = m![1]!;
    expect(svg).toContain('data-bl-camper-svg="1"');
    expect(svg).toContain('aria-label="Eigener Standort (Wohnmobil)"');
    expect((svg.match(/<circle /g) ?? []).length).toBeGreaterThanOrEqual(4);
    expect(svg).toContain("<path ");
    expect(smap).toContain('data-bl-user-camper="1"');
    expect(smap).toContain('title="Eigener Standort (Wohnmobil)"');
  });

  it("M3 / BL-13: Web-Manifest, Apple-Touch-Icon & App-Icons sauber verdrahtet und gültige PNGs", () => {
    const html = read("index.html");
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(html).toContain('<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />');
    expect(html).toContain('<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />');

    expect(existsSync("public/manifest.webmanifest")).toBe(true);
    const mf = JSON.parse(read("public/manifest.webmanifest"));
    expect(mf.short_name).toBe("Blue Lagune");
    expect(mf.display).toBe("standalone");
    expect(Array.isArray(mf.icons)).toBe(true);
    expect(mf.icons.some((i: { src: string; sizes: string }) => i.src === "/icon-192.png" && i.sizes === "192x192")).toBe(true);
    expect(mf.icons.some((i: { src: string; sizes: string }) => i.src === "/icon-512.png" && i.sizes === "512x512")).toBe(true);

    expect(pngDims("public/apple-touch-icon.png")).toEqual({ width: 180, height: 180 });
    expect(pngDims("public/icon-192.png")).toEqual({ width: 192, height: 192 });
    expect(pngDims("public/icon-512.png")).toEqual({ width: 512, height: 512 });
    expect(pngDims("public/favicon-32.png")).toEqual({ width: 32, height: 32 });
  });
});
