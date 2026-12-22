import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EU_COUNTRIES,
  EU_COUNTRY_META,
  EU_WAVE1_COUNTRIES,
  EU_WAVE2_COUNTRIES,
  EU_WAVE3_COUNTRIES,
  euCountriesForBounds,
  euCountriesForQuery,
  euCountryForStationId,
  loadEuCountry,
  resetEuLoaderCache,
} from "../src/lib/eu-loader";
import { EUROPE_NAV_BOUNDS, haversineKm, isSensibleNavCoords } from "../src/lib/geo";
import { countryLabel, setLang, t } from "../src/lib/i18n";
import { STATIONS, type Station } from "../src/lib/stations";
import { allStations, applyFilters, defaultFilters, stationCountry } from "../src/lib/store";
import { buildSearchParams, parseUrl } from "../src/lib/url-state";

type Wave3Code = (typeof EU_WAVE3_COUNTRIES)[number];

const EXPECTED_WAVE3_COUNTS: Record<Wave3Code, number> = {
  pt: 206,
  hr: 142,
  pl: 242,
  cz: 87,
};

beforeEach(() => {
  resetEuLoaderCache();
});

afterEach(() => {
  setLang("de");
});

describe("BL-14 Welle 3: Europa-Koordinaten (Madeira, Azoren & PT/HR/PL/CZ)", () => {
  it("isSensibleNavCoords akzeptiert Madeira, Azoren, PT-Festland, HR, PL und CZ", () => {
    const valid: Array<[string, number, number]> = [
      ["PT Madeira (Funchal OSM-Station)", 32.645766, -16.908484],
      ["PT Madeira Rand SW", 32.5, -17.4],
      ["PT Madeira Rand NO", 33.2, -16.2],
      ["PT Azoren (Terceira OSM-Station)", 38.680677, -27.170811],
      ["PT Azoren Rand SW", 36.8, -31.4],
      ["PT Azoren Rand NO", 39.8, -24.9],
      ["PT Lissabon", 38.7223, -9.1393],
      ["PT Porto", 41.1579, -8.6291],
      ["PT Faro", 37.0194, -7.9304],
      ["HR Zagreb", 45.815, 15.9819],
      ["HR Split", 43.5081, 16.4402],
      ["HR Dubrovnik", 42.6507, 18.0944],
      ["PL Warschau", 52.2297, 21.0122],
      ["PL Danzig", 54.352, 18.6466],
      ["PL Krakau", 50.0647, 19.945],
      ["CZ Prag", 50.0755, 14.4378],
      ["CZ Brünn", 49.1951, 16.6068],
    ];
    for (const [label, lat, lng] of valid) {
      expect(isSensibleNavCoords(lat, lng), label).toBe(true);
    }
  });

  it("isSensibleNavCoords weist Gegenproben rund um Madeira/Azoren und außerhalb Europas sauber ab", () => {
    const invalid: Array<[string, unknown, unknown]> = [
      ["Atlantik südlich Madeira (32.49, -16.9)", 32.49, -16.9],
      ["Atlantik nördlich Madeira (33.21, -16.9)", 33.21, -16.9],
      ["Atlantik westlich Madeira (32.7, -17.41)", 32.7, -17.41],
      ["Atlantik östlich Madeira (32.7, -16.19)", 32.7, -16.19],
      ["Atlantik südlich Azoren (36.79, -27.17)", 36.79, -27.17],
      ["Atlantik nördlich Azoren (39.81, -27.17)", 39.81, -27.17],
      ["Atlantik westlich Azoren (38.68, -31.41)", 38.68, -31.41],
      ["Atlantik östlich Azoren (38.68, -24.89)", 38.68, -24.89],
      ["Atlantik zwischen Azoren & Festland (38.68, -18.0)", 38.68, -18.0],
      ["Atlantik zwischen Kanaren & Madeira (31.0, -16.5)", 31.0, -16.5],
      ["Null-Insel (0, 0)", 0, 0],
      ["New York (USA)", 40.7128, -74.006],
      ["Kapverden (16.5, -24.0)", 16.5, -24.0],
    ];
    for (const [label, lat, lng] of invalid) {
      expect(isSensibleNavCoords(lat, lng), label).toBe(false);
    }
  });

  it("EUROPE_NAV_BOUNDS und parseUrl erhalten Madeira- und Azoren-Permalinks ohne Abschneiden", () => {
    expect(EUROPE_NAV_BOUNDS.west).toBeLessThanOrEqual(-31.4);

    const madeira = parseUrl("?c=32.645766,-16.908484&z=12");
    expect(madeira.lat).toBeCloseTo(32.645766, 4);
    expect(madeira.lng).toBeCloseTo(-16.908484, 4);

    const azores = parseUrl("?c=38.680677,-27.170811&z=11");
    expect(azores.lat).toBeCloseTo(38.680677, 4);
    expect(azores.lng).toBeCloseTo(-27.170811, 4);
  });
});

describe("BL-14 Welle 3: Collective-Database-Assets (PT, HR, PL, CZ — 677 Stationen, 0 Paare < 50 m)", () => {
  it("alle 4 Welle-3-JSONs liegen getrennt unter public/data/ mit exakten Zahlen, gueltigen Koords & 0 Paaren < 50 m", () => {
    expect([...EU_WAVE3_COUNTRIES]).toEqual(["pt", "hr", "pl", "cz"]);
    expect([...EU_COUNTRIES]).toEqual([
      ...EU_WAVE1_COUNTRIES,
      ...EU_WAVE2_COUNTRIES,
      ...EU_WAVE3_COUNTRIES,
    ]);
    expect(EU_COUNTRIES).toHaveLength(13);

    let total = 0;
    const allIds = new Set<string>();
    for (const cc of EU_WAVE3_COUNTRIES) {
      const path = `public${EU_COUNTRY_META[cc].assetPath}`;
      const raw = JSON.parse(readFileSync(path, "utf8")) as Station[];
      expect(raw.length, cc).toBe(EXPECTED_WAVE3_COUNTS[cc]);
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
          if (haversineKm(a, b) * 1000 < 50) closePairs++;
        }
      }
      expect(closePairs, `${cc} pairs < 50m`).toBe(0);
    }
    expect(total).toBe(677);

    // Madeira- und Azoren-Stationen sind im PT-Asset enthalten
    const ptStations = JSON.parse(readFileSync("public/data/stations-pt-osm.json", "utf8")) as Station[];
    expect(ptStations.some((s) => s.id === "osm-pt-w514584133")).toBe(true);
    expect(ptStations.some((s) => s.id === "osm-pt-w744693187")).toBe(true);

    // DE/NL-Bestandsdaten enthalten 0 Welle-3-OSM-Stationen
    const leaked = STATIONS.filter((s) => /^osm-(pt|hr|pl|cz)-/i.test(s.id));
    expect(leaked).toHaveLength(0);
  });

  it("euCountriesForBounds erkennt PT (Festland, Madeira, Azoren), HR, PL, CZ und laedt in Hamburg 0 EU-Laender", () => {
    // Hamburg (DE) schneidet keines der 13 EU-Länder
    expect(
      euCountriesForBounds({ south: 53.4, west: 9.7, north: 53.7, east: 10.3 }),
    ).toEqual([]);

    // PT Festland (Lissabon)
    expect(
      euCountriesForBounds({ south: 38.5, west: -9.4, north: 39.0, east: -8.9 }),
    ).toContain("pt");

    // PT Madeira (Funchal)
    expect(
      euCountriesForBounds({ south: 32.55, west: -17.1, north: 32.75, east: -16.8 }),
    ).toContain("pt");

    // PT Azoren (Terceira)
    expect(
      euCountriesForBounds({ south: 38.5, west: -27.4, north: 38.9, east: -27.0 }),
    ).toContain("pt");

    // HR (Split)
    expect(
      euCountriesForBounds({ south: 43.3, west: 16.2, north: 43.7, east: 16.7 }),
    ).toContain("hr");

    // PL (Warschau)
    expect(
      euCountriesForBounds({ south: 52.0, west: 20.7, north: 52.4, east: 21.3 }),
    ).toContain("pl");

    // CZ (Prag)
    expect(
      euCountriesForBounds({ south: 49.9, west: 14.2, north: 50.2, east: 14.7 }),
    ).toContain("cz");
  });

  it("euCountryForStationId & euCountriesForQuery erkennen alle 4 Welle-3-Laender", () => {
    expect(euCountryForStationId("osm-pt-w514584133")).toBe("pt");
    expect(euCountryForStationId("osm-hr-n10010200905")).toBe("hr");
    expect(euCountryForStationId("osm-pl-n10820206549")).toBe("pl");
    expect(euCountryForStationId("osm-cz-n11138823964")).toBe("cz");

    expect(euCountriesForQuery("Madeira")).toContain("pt");
    expect(euCountriesForQuery("Azoren")).toContain("pt");
    expect(euCountriesForQuery("Lissabon")).toContain("pt");
    expect(euCountriesForQuery("Dubrovnik")).toContain("hr");
    expect(euCountriesForQuery("Krakau")).toContain("pl");
    expect(euCountriesForQuery("Prag")).toContain("cz");
  });

  it("loadEuCountry laedt alle 4 Welle-3-Laender einzeln, normalisiert Felder und cacht sauber", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const m = url.match(/stations-(pt|hr|pl|cz)-osm\.json$/);
      if (!m) return new Response("not found", { status: 404 });
      const body = readFileSync(`public/data/stations-${m[1]}-osm.json`, "utf8");
      return new Response(body, {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    for (const cc of EU_WAVE3_COUNTRIES) {
      const first = await loadEuCountry(cc, fetchMock as unknown as typeof fetch);
      expect(first.length).toBe(EXPECTED_WAVE3_COUNTS[cc]);
      expect(first[0]?.source).toBe("osm");
      expect(first[0]?.license).toBe("ODbL-1.0");
      expect(first[0]?.hose).toBeNull();
      const second = await loadEuCountry(cc, fetchMock as unknown as typeof fetch);
      expect(second).toBe(first);
    }
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});

describe("BL-14 Welle 3: Filter, URL-State & Impressum DE/EN (alle 13 EU-Laender)", () => {
  it("stationCountry & applyFilters filtern PT/HR/PL/CZ sauber", () => {
    const sample = (cc: Wave3Code): Station => ({
      id: `osm-${cc}-n1`,
      name: `Test (${cc.toUpperCase()})`,
      country: cc.toUpperCase(),
      city: "",
      postalCode: "",
      state: "",
      lat: 50,
      lng: 15,
      address: "",
      type: "combo",
      fee: "unknown",
      hours: "unknown",
      hoursCertainty: "unknown",
      cassette: null,
      greywater: null,
      freshwater: null,
      campsite: false,
      chemical: "none",
      lastVerified: "2026-12-22",
      source: "osm",
      license: "ODbL-1.0",
    });

    const list = allStations([], {
      pt: [sample("pt")],
      hr: [sample("hr")],
      pl: [sample("pl")],
      cz: [sample("cz")],
    });
    expect(stationCountry(sample("pt"))).toBe("pt");
    expect(stationCountry(sample("hr"))).toBe("hr");
    expect(stationCountry(sample("pl"))).toBe("pl");
    expect(stationCountry(sample("cz"))).toBe("cz");

    const filtered = applyFilters(list, {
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
        countryNo: false,
        countrySe: false,
        countryDk: false,
        countryBe: false,
        countryPt: true,
        countryHr: false,
        countryPl: false,
        countryCz: true,
      },
      reports: {},
      serverReports: {},
      userPos: null,
      route: null,
      routePath: null,
      corridorKm: 20,
    });
    expect(filtered.map((s) => s.id)).toEqual(["osm-pt-n1", "osm-cz-n1"]);
  });

  it("URL-State serialisiert & parst pt, hr, pl, cz sauber", () => {
    const qs = buildSearchParams({
      lat: 38.680677,
      lng: -27.170811,
      zoom: 11,
      filters: { ...defaultFilters, countryPt: false, countryCz: false },
    });
    expect(qs).toContain("pt=0");
    expect(qs).toContain("cz=0");
    const parsed = parseUrl(`?${qs}`);
    expect(parsed.filters.countryPt).toBe(false);
    expect(parsed.filters.countryCz).toBe(false);
    expect(parsed.filters.countryHr).toBeUndefined();
    expect(parsed.filters.countryPl).toBeUndefined();
  });

  it("countryLabel und Impressum DE/EN enthalten alle 13 EU-Laender + DE/NL & ODbL 1.0", () => {
    const all13 = ["FR", "AT", "CH", "ES", "IT", "NO", "SE", "DK", "BE", "PT", "HR", "PL", "CZ"];

    setLang("de");
    expect(countryLabel("pt")).toBe("Portugal");
    expect(countryLabel("hr")).toBe("Kroatien");
    expect(countryLabel("pl")).toBe("Polen");
    expect(countryLabel("cz")).toBe("Tschechien");
    const deSep = t("imprintSourcesEuP");
    expect(deSep).toContain("DE/NL");
    expect(deSep).toContain("ODbL 1.0");
    for (const cc of all13) {
      expect(deSep, `DE missing ${cc}`).toContain(cc);
    }

    setLang("en");
    expect(countryLabel("pt")).toBe("Portugal");
    expect(countryLabel("hr")).toBe("Croatia");
    expect(countryLabel("pl")).toBe("Poland");
    expect(countryLabel("cz")).toBe("Czechia");
    const enSep = t("imprintSourcesEuP");
    expect(enSep).toContain("DE/NL");
    expect(enSep).toContain("ODbL 1.0");
    for (const cc of all13) {
      expect(enSep, `EN missing ${cc}`).toContain(cc);
    }
  });
});
