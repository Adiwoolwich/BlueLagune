import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  EU_COUNTRY_META,
  EU_WAVE1_COUNTRIES,
  euCountriesForBounds,
  euCountriesForQuery,
  euCountryForStationId,
  loadEuCountry,
  resetEuLoaderCache,
  type EuCountryCode,
} from "../src/lib/eu-loader";
import { isSensibleNavCoords } from "../src/lib/geo";
import { allStations } from "../src/lib/store";
import { STATIONS, type Station } from "../src/lib/stations";

const EXPECTED_COUNTS: Record<EuCountryCode, number> = {
  fr: 4660,
  at: 251,
  ch: 263,
  es: 1298,
  it: 2154,
};

beforeEach(() => {
  resetEuLoaderCache();
});

describe("BL-14: Collective-Database-Trennung & statische EU-OSM-Assets", () => {
  it("alle 5 Welle-1-JSONs liegen getrennt unter public/data/ mit exakt 8.626 bereinigten ODbL-1.0-Stationen", () => {
    let total = 0;
    const allIds = new Set<string>();
    for (const cc of EU_WAVE1_COUNTRIES) {
      const path = `public${EU_COUNTRY_META[cc].assetPath}`;
      const raw = JSON.parse(readFileSync(path, "utf8")) as Station[];
      expect(raw.length, cc).toBe(EXPECTED_COUNTS[cc]);
      total += raw.length;
      for (const s of raw) {
        expect(s.source).toBe("osm");
        expect(s.license).toBe("ODbL-1.0");
        expect(s.country).toBe(cc.toUpperCase());
        expect(isSensibleNavCoords(s.lat, s.lng), s.id).toBe(true);
        expect(allIds.has(s.id), `duplicate ${s.id}`).toBe(false);
        allIds.add(s.id);
      }
    }
    expect(total).toBe(8626);
  });

  it("DE/NL-Bestand (STATIONS) enthält keine EU-OSM-Welle-1-IDs (strikte Collective-Database-Trennung)", () => {
    const euInBase = STATIONS.filter((s) => /^osm-(fr|at|ch|es|it)-/i.test(s.id));
    expect(euInBase).toHaveLength(0);
  });
});

describe("BL-14: On-Demand Lazy-Loading (Viewport, Deep-Link, Suche, Cache, Deduplizierung, Offline-Fehler)", () => {
  it("Viewport-Schnitt erkennt FR, AT, CH, ES (Festland + Kanaren) und IT präzise", () => {
    // Paris
    expect(euCountriesForBounds({ south: 48.5, west: 2.0, north: 49.0, east: 2.7 })).toEqual(["fr"]);
    // Wien
    expect(euCountriesForBounds({ south: 48.0, west: 16.0, north: 48.4, east: 16.6 })).toEqual(["at"]);
    // Zürich (schneidet zwingend CH; Rechteck-Boxen von FR/IT überlappen im Alpenraum legitim)
    expect(euCountriesForBounds({ south: 47.2, west: 8.3, north: 47.5, east: 8.8 })).toContain("ch");
    // Teneriffa (Kanaren → ES)
    expect(euCountriesForBounds({ south: 28.0, west: -16.8, north: 28.6, east: -16.1 })).toEqual(["es"]);
    // Sizilien (IT)
    expect(euCountriesForBounds({ south: 37.5, west: 13.0, north: 38.3, east: 14.5 })).toEqual(["it"]);
    // Norddeutschland (Hamburg): kein EU-Welle-1-Land geladen
    expect(euCountriesForBounds({ south: 53.3, west: 9.7, north: 53.8, east: 10.3 })).toEqual([]);
  });

  it("Deep-Link & Suche erkennen das passende EU-Land", () => {
    expect(euCountryForStationId("osm-fr-n12345")).toBe("fr");
    expect(euCountryForStationId("osm-it-w67890")).toBe("it");
    expect(euCountryForStationId("de-berlin-1")).toBeNull();
    expect(euCountriesForQuery("Paris")).toEqual(["fr"]);
    expect(euCountriesForQuery("Wien")).toEqual(["at"]);
    expect(euCountriesForQuery("Zürich")).toEqual(["ch"]);
    expect(euCountriesForQuery("Teneriffa")).toEqual(["es"]);
    expect(euCountriesForQuery("Rom")).toEqual(["it"]);
  });

  it("Caching & In-Flight-Deduplizierung: jedes Land wird höchstens einmal geladen", async () => {
    const sample: Station[] = [
      {
        id: "osm-at-n1",
        name: "Test AT",
        country: "AT",
        city: "Wien",
        postalCode: "1010",
        state: "",
        lat: 48.2,
        lng: 16.37,
        address: "",
        type: "combo",
        fee: "unknown",
        hours: "unknown",
        cassette: null,
        greywater: null,
        freshwater: true,
        chemical: "none",
        lastVerified: "2026-12-21",
        source: "osm",
        license: "ODbL-1.0",
        description: "",
      },
    ];
    let resolveFetch!: (res: Response) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    // Zwei parallele Aufrufe → nur 1 Fetch!
    const p1 = loadEuCountry("at", fetchMock as unknown as typeof fetch);
    const p2 = loadEuCountry("at", fetchMock as unknown as typeof fetch);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/data/stations-at-osm.json", expect.any(Object));

    resolveFetch(
      new Response(JSON.stringify(sample), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toHaveLength(1);
    expect(r2).toHaveLength(1);
    expect(r1[0]?.hose).toBeNull();

    // Dritter Aufruf nutzt Cache → weiter nur 1 Fetch!
    const r3 = await loadEuCountry("at", fetchMock as unknown as typeof fetch);
    expect(r3).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // allStations kombiniert DE/NL + EU ohne Duplikate
    const combined = allStations([], { at: r1 });
    expect(combined.length).toBe(STATIONS.length + 1);
  });

  it("Offline-/Netzwerkfehler wird graceful abgefangen und blockiert späteren Retry nicht", async () => {
    const failFetch = vi.fn(() => Promise.reject(new Error("offline")));
    const r1 = await loadEuCountry("ch", failFetch as unknown as typeof fetch);
    expect(r1).toEqual([]);
    expect(failFetch).toHaveBeenCalledTimes(1);

    const okFetch = vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    const r2 = await loadEuCountry("ch", okFetch as unknown as typeof fetch);
    expect(r2).toEqual([]);
    expect(okFetch).toHaveBeenCalledTimes(1);
  });
});
