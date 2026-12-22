import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import * as satLib from "../src/lib/sat-preview";

function fakeStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    m,
  };
}

const STATIONS = [
  { id: "st-0", lat: 50.94, lng: 6.96 },
  { id: "st-1", lat: 52.52, lng: 13.405 },
  { id: "st-2", lat: 48.137, lng: 11.576 },
  { id: "st-3", lat: 53.551, lng: 9.993 },
];

describe("C3: BL-16 Client-Prefetch der Nachbar-Cards (Esri-AGB-konform)", () => {
  const local = fakeStorage();
  const session = fakeStorage();
  (globalThis as Record<string, unknown>).localStorage = local;
  (globalThis as Record<string, unknown>).sessionStorage = session;

  function resetConsent(allowed: boolean) {
    local.clear();
    session.clear();
    satLib.loadSatConsent();
    if (allowed) satLib.allowSat();
    if (typeof (satLib as Record<string, unknown>).resetSatPrefetch === "function") {
      ((satLib as Record<string, unknown>).resetSatPrefetch as () => void)();
    }
  }

  it("exportiert neighborStations, collectNeighborTileUrls, prefetchSatUrls und resetSatPrefetch", () => {
    expect(typeof (satLib as Record<string, unknown>).neighborStations).toBe("function");
    expect(typeof (satLib as Record<string, unknown>).collectNeighborTileUrls).toBe("function");
    expect(typeof (satLib as Record<string, unknown>).prefetchSatUrls).toBe("function");
    expect(typeof (satLib as Record<string, unknown>).resetSatPrefetch).toBe("function");
  });

  it("neighborStations behandelt Grenzen sauber (Index 0, Mitte, Ende, leere Liste, 1 Element)", () => {
    const neighborStations = (satLib as Record<string, unknown>).neighborStations as <T>(
      list: readonly T[],
      activeIndex: number,
    ) => T[];
    expect(neighborStations([], 0)).toEqual([]);
    expect(neighborStations([STATIONS[0]], 0)).toEqual([]);
    expect(neighborStations(STATIONS, -1)).toEqual([]);
    expect(neighborStations(STATIONS, 99)).toEqual([]);
    expect(neighborStations(STATIONS, 0).map((s) => s.id)).toEqual(["st-1"]);
    expect(neighborStations(STATIONS, 1).map((s) => s.id)).toEqual(["st-0", "st-2"]);
    expect(neighborStations(STATIONS, 3).map((s) => s.id)).toEqual(["st-2"]);
  });

  it("ohne Einwilligung wird KEINE einzige URL vorgezogen (Datenschutz + Esri-Gate)", () => {
    resetConsent(false);
    const collectNeighborTileUrls = (satLib as Record<string, unknown>).collectNeighborTileUrls as (
      stations: readonly { lat: number; lng: number }[],
      activeIndex: number,
      opts?: { mock?: boolean; key?: string },
    ) => string[];
    const prefetchSatUrls = (satLib as Record<string, unknown>).prefetchSatUrls as (
      urls: readonly string[],
      opts?: { loadImage?: (url: string) => void },
    ) => string[];

    const urls = collectNeighborTileUrls(STATIONS, 1, { mock: false, key: "TESTKEY" });
    expect(urls.length).toBeGreaterThan(0);
    const loader = vi.fn();
    const started = prefetchSatUrls(urls, { loadImage: loader });
    expect(started).toEqual([]);
    expect(loader).not.toHaveBeenCalled();
  });

  it("mit Einwilligung werden Nachbar-URLs genau einmal vorgezogen (Deduplizierung, kein persistent storage)", () => {
    resetConsent(true);
    const collectNeighborTileUrls = (satLib as Record<string, unknown>).collectNeighborTileUrls as (
      stations: readonly { lat: number; lng: number }[],
      activeIndex: number,
      opts?: { mock?: boolean; key?: string },
    ) => string[];
    const prefetchSatUrls = (satLib as Record<string, unknown>).prefetchSatUrls as (
      urls: readonly string[],
      opts?: { loadImage?: (url: string) => void },
    ) => string[];

    const urls = collectNeighborTileUrls(STATIONS, 1, { mock: false, key: "TESTKEY" });
    expect(urls.length).toBe(8); // 2 Nachbarn × 4 Kacheln (weit auseinander)
    expect(urls.every((u) => u.includes("/World_Imagery/MapServer/tile/17/"))).toBe(true);

    const loader = vi.fn();
    const first = prefetchSatUrls(urls, { loadImage: loader });
    expect(first).toHaveLength(8);
    expect(loader).toHaveBeenCalledTimes(8);

    // Zweiter Aufruf mit denselben URLs darf NICHTS erneut laden
    const second = prefetchSatUrls(urls, { loadImage: loader });
    expect(second).toEqual([]);
    expect(loader).toHaveBeenCalledTimes(8);

    // Kein persistent storage für Kachel-URLs beschrieben (nur der Einwilligungs-Key existiert)
    expect(Array.from(local.m.keys())).toEqual([satLib.SAT_CONSENT_KEY]);
    expect(session.m.size).toBe(0);
  });

  it("sat-preview.tsx exportiert useSatNeighborPrefetch und design-shell.tsx bindet ihn im Carousel ein (ohne SW/Storage/Worker-Cache)", () => {
    const satTsx = readFileSync("src/components/sat-preview.tsx", "utf8");
    const satLibSrc = readFileSync("src/lib/sat-preview.ts", "utf8");
    const dsSrc = readFileSync("src/components/shell/design-shell.tsx", "utf8");
    const swSrc = readFileSync("public/sw.js", "utf8");

    expect(satTsx).toContain("export function useSatNeighborPrefetch");
    expect(dsSrc).toContain("useSatNeighborPrefetch");
    // Esri-AGB: kein caches.open / indexedDB / Service-Worker-Caching für Esri
    expect(satLibSrc).not.toMatch(/indexedDB|caches\.open|caches\.match/);
    expect(satTsx).not.toMatch(/indexedDB|caches\.open|caches\.match|localStorage|sessionStorage/);
    expect(swSrc).toContain('NO_CACHE_HOSTS = ["arcgis.com", "arcgisonline.com", "tiles.maps.eox.at"]');
  });
});
