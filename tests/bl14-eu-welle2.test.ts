import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EU_COUNTRIES,
  EU_COUNTRY_META,
  EU_WAVE1_COUNTRIES,
  EU_WAVE2_COUNTRIES,
  euCountriesForBounds,
  euCountriesForQuery,
  euCountryForStationId,
  loadEuCountry,
  resetEuLoaderCache,
} from "../src/lib/eu-loader";
import { haversineKm, isSensibleNavCoords } from "../src/lib/geo";
import { countryLabel, setLang, t } from "../src/lib/i18n";
import { STATIONS, type Station } from "../src/lib/stations";
import { allStations, applyFilters, defaultFilters, stationCountry } from "../src/lib/store";
import { buildSearchParams, parseUrl } from "../src/lib/url-state";

type Wave2Code = (typeof EU_WAVE2_COUNTRIES)[number];

const EXPECTED_WAVE2_COUNTS: Record<Wave2Code, number> = {
  no: 452,
  se: 504,
  dk: 363,
  be: 177,
};

beforeEach(() => {
  resetEuLoaderCache();
});

afterEach(() => {
  setLang("de");
});

describe("BL-14 Welle 2: Europa-Koordinaten (Nordkap, Vardø & Skandinavien/Benelux)", () => {
  it("isSensibleNavCoords akzeptiert Nordkap (71.108, 25.783), Vardø (70.371, 31.110) sowie NO/SE/DK/BE", () => {
    const valid: Array<[string, number, number]> = [
      ["NO Nordkap", 71.108, 25.783],
      ["NO nördlichste OSM-Station", 71.107662, 25.813182],
      ["NO Vardø", 70.371, 31.11],
      ["NO Oslo", 59.9139, 10.7522],
      ["NO Bergen", 60.3913, 5.3221],
      ["NO Tromsø", 69.6492, 18.9553],
      ["SE Stockholm", 59.3293, 18.0686],
      ["SE Kiruna", 67.8558, 20.2253],
      ["DK Kopenhagen", 55.6761, 12.5683],
      ["DK Bornholm", 55.13, 14.92],
      ["BE Brüssel", 50.8503, 4.3517],
      ["BE Antwerpen", 51.2194, 4.4025],
    ];
    for (const [label, lat, lng] of valid) {
      expect(isSensibleNavCoords(lat, lng), label).toBe(true);
    }
  });

  it("isSensibleNavCoords weist Gegenproben außerhalb Europas sauber ab", () => {
    const invalid: Array<[string, unknown, unknown]> = [
      ["Spitzbergen (jenseits 71.5°N)", 78.2232, 15.6267],
      ["Reykjavík / Island (westlich -11°)", 64.1466, -21.9426],
      ["Östlich 32°E (Murmansk)", 68.9585, 33.0827],
      ["Vertauscht Nordkap (lng, lat)", 25.783, 71.108],
      ["Null-Insel (0, 0)", 0, 0],
      ["New York", 40.7128, -74.006],
    ];
    for (const [label, lat, lng] of invalid) {
      expect(isSensibleNavCoords(lat, lng), label).toBe(false);
    }
  });

  it("parseUrl erhält Nordkap- und Vardø-Permalinks ohne Abschneiden", () => {
    const nk = parseUrl("?c=71.108,25.783&z=11");
    expect(nk.lat).toBeCloseTo(71.108, 3);
    expect(nk.lng).toBeCloseTo(25.783, 3);

    const vardo = parseUrl("?c=70.371,31.110&z=11");
    expect(vardo.lat).toBeCloseTo(70.371, 3);
    expect(vardo.lng).toBeCloseTo(31.11, 3);
  });
});

describe("BL-14 Welle 2: Collective-Database-Assets (NO, SE, DK, BE — 1.496 Stationen, 0 Paare < 50 m)", () => {
  it("alle 4 Welle-2-JSONs liegen getrennt unter public/data/ mit exakten Zahlen & 0 Paaren < 50 m", () => {
    expect([...EU_WAVE2_COUNTRIES]).toEqual(["no", "se", "dk", "be"]);
    expect([...EU_COUNTRIES]).toEqual(expect.arrayContaining([...EU_WAVE1_COUNTRIES, ...EU_WAVE2_COUNTRIES]));

    let total = 0;
    const allIds = new Set<string>();
    for (const cc of EU_WAVE2_COUNTRIES) {
      const path = `public${EU_COUNTRY_META[cc].assetPath}`;
      const raw = JSON.parse(readFileSync(path, "utf8")) as Station[];
      expect(raw.length, cc).toBe(EXPECTED_WAVE2_COUNTS[cc]);
      total += raw.length;
      for (const s of raw) {
        expect(s.source).toBe("osm");
        expect(s.license).toBe("ODbL-1.0");
        expect(s.country).toBe(cc.toUpperCase());
        expect(isSensibleNavCoords(s.lat, s.lng), s.id).toBe(true);
        expect(allIds.has(s.id), `duplicate ${s.id}`).toBe(false);
        allIds.add(s.id);
      }
      // 0 Duplikat-Paare < 50 m pro Land
      let closePairs = 0;
      for (let i = 0; i < raw.length; i++) {
        const a = raw[i]!;
        for (let j = i + 1; j < raw.length; j++) {
          const b = raw[j]!;
          if (Math.abs(a.lat - b.lat) > 0.001 || Math.abs(a.lng - b.lng) > 0.003) continue;
          if (haversineKm(a, b) * 1000 < 50) closePairs++;
        }
      }
      expect(closePairs, `close pairs < 50m in ${cc}`).toBe(0);
    }
    expect(total).toBe(1496);
  });

  it("DE/NL-Bestand (STATIONS) enthält keine EU-OSM-Welle-2-IDs", () => {
    const euInBase = STATIONS.filter((s) => /^osm-(no|se|dk|be)-/i.test(s.id));
    expect(euInBase).toHaveLength(0);
  });
});

describe("BL-14 Welle 2: On-Demand Lazy-Loading, Filter, URL-State & Cache", () => {
  it("Viewport-Schnitt erkennt NO (inkl. Nordkap & Vardø), SE, DK (inkl. Bornholm) und BE präzise", () => {
    // Nordkap (NO)
    expect(euCountriesForBounds({ south: 70.9, west: 25.4, north: 71.2, east: 26.2 })).toEqual(["no"]);
    // Vardø (NO)
    expect(euCountriesForBounds({ south: 70.2, west: 30.8, north: 70.5, east: 31.2 })).toEqual(["no"]);
    // Stockholm (SE)
    expect(euCountriesForBounds({ south: 59.1, west: 17.8, north: 59.5, east: 18.3 })).toContain("se");
    // Bornholm (DK)
    expect(euCountriesForBounds({ south: 54.9, west: 14.6, north: 55.3, east: 15.2 })).toContain("dk");
    // Brüssel (BE)
    expect(euCountriesForBounds({ south: 50.7, west: 4.1, north: 51.0, east: 4.6 })).toContain("be");
    // Hamburg (DE): lädt 0 EU-Länder
    expect(euCountriesForBounds({ south: 53.3, west: 9.7, north: 53.8, east: 10.3 })).toEqual([]);
  });

  it("Deep-Link & Suche erkennen NO, SE, DK, BE", () => {
    expect(euCountryForStationId("osm-no-n2055915898")).toBe("no");
    expect(euCountryForStationId("osm-se-n10015635461")).toBe("se");
    expect(euCountryForStationId("osm-dk-n1028000785")).toBe("dk");
    expect(euCountryForStationId("osm-be-n10050619481")).toBe("be");

    expect(euCountriesForQuery("Nordkap")).toEqual(["no"]);
    expect(euCountriesForQuery("Norwegen")).toEqual(["no"]);
    expect(euCountriesForQuery("Stockholm")).toEqual(["se"]);
    expect(euCountriesForQuery("Schweden")).toEqual(["se"]);
    expect(euCountriesForQuery("Kopenhagen")).toEqual(["dk"]);
    expect(euCountriesForQuery("Bornholm")).toEqual(["dk"]);
    expect(euCountriesForQuery("Brüssel")).toEqual(["be"]);
    expect(euCountriesForQuery("Belgien")).toEqual(["be"]);
  });

  it("Caching & In-Flight-Deduplizierung für NO/SE/DK/BE", async () => {
    const mk = (cc: Wave2Code): Station => ({
      id: `osm-${cc}-n1`,
      name: `Test ${cc.toUpperCase()}`,
      country: cc.toUpperCase(),
      city: "Teststadt",
      postalCode: "1000",
      state: "",
      lat: 59.9,
      lng: 10.7,
      address: "",
      type: "combo",
      fee: "unknown",
      hours: "unknown",
      cassette: null,
      greywater: null,
      freshwater: true,
      chemical: "none",
      lastVerified: "2026-12-22",
      source: "osm",
      license: "ODbL-1.0",
    });

    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const m = url.match(/stations-(no|se|dk|be)-osm\.json$/);
      const cc = (m?.[1] ?? "no") as Wave2Code;
      return new Response(JSON.stringify([mk(cc)]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    for (const cc of EU_WAVE2_COUNTRIES) {
      const [a, b] = await Promise.all([loadEuCountry(cc, fetcher), loadEuCountry(cc, fetcher)]);
      const c = await loadEuCountry(cc, fetcher);
      expect(a).toHaveLength(1);
      expect(b).toBe(a);
      expect(c).toBe(a);
      expect(stationCountry(a[0]!)).toBe(cc);
    }
    expect(fetcher).toHaveBeenCalledTimes(4);

    // Filterung & allStations
    const euMap = { no: [mk("no")], se: [mk("se")], dk: [mk("dk")], be: [mk("be")] };
    const merged = allStations([], euMap);
    expect(merged.some((s) => s.id === "osm-no-n1")).toBe(true);
    const onlyNo = applyFilters(merged, {
      query: "",
      filters: {
        ...defaultFilters,
        countryDe: false,
        countryNl: false,
        countryFr: false,
        countryAt: false,
        countryCh: false,
        countryEs: false,
        countryIt: false,
        countryNo: true,
        countrySe: false,
        countryDk: false,
        countryBe: false,
      },
      reports: {},
      serverReports: {},
      userPos: null,
      route: null,
      routePath: null,
      corridorKm: 15,
    });
    expect(onlyNo.map((s) => s.id)).toEqual(["osm-no-n1"]);

    // URL-State Roundtrip für no/se/dk/be
    const qs = buildSearchParams({
      lat: 59.91,
      lng: 10.75,
      zoom: 10,
      filters: { ...defaultFilters, countryNo: false, countryBe: false },
    });
    expect(qs).toContain("no=0");
    expect(qs).toContain("be=0");
    const parsed = parseUrl(`?${qs}`);
    expect(parsed.filters.countryNo).toBe(false);
    expect(parsed.filters.countryBe).toBe(false);
    expect(parsed.filters.countrySe).toBeUndefined();
  });
});

describe("BL-14 Welle 2: Übersetzungen & Impressum-ODbL-1.0 (DE + EN)", () => {
  it("countryLabel liefert alle 4 Welle-2-Länder in DE und EN", () => {
    setLang("de");
    expect(countryLabel("no")).toBe("Norwegen");
    expect(countryLabel("se")).toBe("Schweden");
    expect(countryLabel("dk")).toBe("Dänemark");
    expect(countryLabel("be")).toBe("Belgien");

    setLang("en");
    expect(countryLabel("no")).toBe("Norway");
    expect(countryLabel("se")).toBe("Sweden");
    expect(countryLabel("dk")).toBe("Denmark");
    expect(countryLabel("be")).toBe("Belgium");
  });

  it("Impressum-Text listet alle 9 EU-Länder (Welle 1 + Welle 2) mit ODbL 1.0 in DE & EN", () => {
    for (const lang of ["de", "en"] as const) {
      setLang(lang);
      const txt = t("imprintSourcesEuP");
      for (const cc of ["FR", "AT", "CH", "ES", "IT", "NO", "SE", "DK", "BE"]) {
        expect(txt, `${lang} missing ${cc}`).toContain(cc);
      }
      expect(txt).toContain("ODbL 1.0");
    }
  });
});
