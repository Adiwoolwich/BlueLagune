import type { MapBounds } from "./geo";
import type { Station } from "./stations";

export const EU_WAVE1_COUNTRIES = ["fr", "at", "ch", "es", "it"] as const;
export const EU_WAVE2_COUNTRIES = ["no", "se", "dk", "be"] as const;
export const EU_WAVE3_COUNTRIES = ["pt", "hr", "pl", "cz"] as const;
export const EU_COUNTRIES = [...EU_WAVE1_COUNTRIES, ...EU_WAVE2_COUNTRIES, ...EU_WAVE3_COUNTRIES] as const;
export type EuCountryCode = (typeof EU_COUNTRIES)[number];

export type EuCountryMeta = {
  code: EuCountryCode;
  assetPath: string;
  source: "osm";
  license: "ODbL-1.0";
  boxes: readonly MapBounds[];
};

/**
 * Collective-Database-Trennung (OSMF Guideline 2016):
 * Jedes EU-Land liegt als eigene statische ODbL-1.0-JSON-Datei unter /data/stations-<cc>-osm.json
 * und wird strikt erst bei Bedarf (Viewport, Deep-Link, Suche, Länderfilter) nachgeladen.
 */
export const EU_COUNTRY_META: Record<EuCountryCode, EuCountryMeta> = {
  fr: {
    code: "fr",
    assetPath: "/data/stations-fr-osm.json",
    source: "osm",
    license: "ODbL-1.0",
    boxes: [{ south: 41.2, west: -5.5, north: 51.2, east: 9.8 }],
  },
  at: {
    code: "at",
    assetPath: "/data/stations-at-osm.json",
    source: "osm",
    license: "ODbL-1.0",
    boxes: [{ south: 46.3, west: 9.4, north: 49.1, east: 17.3 }],
  },
  ch: {
    code: "ch",
    assetPath: "/data/stations-ch-osm.json",
    source: "osm",
    license: "ODbL-1.0",
    boxes: [{ south: 45.7, west: 5.9, north: 47.9, east: 10.6 }],
  },
  es: {
    code: "es",
    assetPath: "/data/stations-es-osm.json",
    source: "osm",
    license: "ODbL-1.0",
    boxes: [
      { south: 35.8, west: -9.6, north: 44.0, east: 4.5 },
      // Kanarische Inseln
      { south: 27.5, west: -18.5, north: 29.5, east: -13.3 },
    ],
  },
  it: {
    code: "it",
    assetPath: "/data/stations-it-osm.json",
    source: "osm",
    license: "ODbL-1.0",
    boxes: [{ south: 36.5, west: 6.5, north: 47.2, east: 18.7 }],
  },
  no: {
    code: "no",
    assetPath: "/data/stations-no-osm.json",
    source: "osm",
    license: "ODbL-1.0",
    boxes: [{ south: 57.9, west: 4.4, north: 71.3, east: 31.2 }],
  },
  se: {
    code: "se",
    assetPath: "/data/stations-se-osm.json",
    source: "osm",
    license: "ODbL-1.0",
    boxes: [{ south: 55.0, west: 10.5, north: 69.2, east: 24.5 }],
  },
  dk: {
    code: "dk",
    assetPath: "/data/stations-dk-osm.json",
    source: "osm",
    license: "ODbL-1.0",
    boxes: [{ south: 54.5, west: 7.9, north: 57.9, east: 15.3 }],
  },
  be: {
    code: "be",
    assetPath: "/data/stations-be-osm.json",
    source: "osm",
    license: "ODbL-1.0",
    boxes: [{ south: 49.4, west: 2.4, north: 51.6, east: 6.5 }],
  },
  pt: {
    code: "pt",
    assetPath: "/data/stations-pt-osm.json",
    source: "osm",
    license: "ODbL-1.0",
    boxes: [
      { south: 36.8, west: -9.6, north: 42.3, east: -6.1 },
      // Madeira
      { south: 32.5, west: -17.4, north: 33.2, east: -16.2 },
      // Azoren
      { south: 36.8, west: -31.4, north: 39.8, east: -24.9 },
    ],
  },
  hr: {
    code: "hr",
    assetPath: "/data/stations-hr-osm.json",
    source: "osm",
    license: "ODbL-1.0",
    boxes: [{ south: 42.3, west: 13.4, north: 46.6, east: 19.5 }],
  },
  pl: {
    code: "pl",
    assetPath: "/data/stations-pl-osm.json",
    source: "osm",
    license: "ODbL-1.0",
    boxes: [{ south: 49.0, west: 14.0, north: 55.0, east: 24.2 }],
  },
  cz: {
    code: "cz",
    assetPath: "/data/stations-cz-osm.json",
    source: "osm",
    license: "ODbL-1.0",
    boxes: [{ south: 48.5, west: 12.0, north: 51.1, east: 18.9 }],
  },
};

export function boundsIntersect(a: MapBounds, b: MapBounds): boolean {
  return a.west <= b.east && a.east >= b.west && a.south <= b.north && a.north >= b.south;
}

export function euCountriesForBounds(bounds: MapBounds): EuCountryCode[] {
  return EU_COUNTRIES.filter((cc) =>
    EU_COUNTRY_META[cc].boxes.some((box) => boundsIntersect(bounds, box)),
  );
}

const OSM_ID_RE = /^osm-(fr|at|ch|es|it|no|se|dk|be|pt|hr|pl|cz)-/i;

export function euCountryForStationId(id: string | null | undefined): EuCountryCode | null {
  if (!id) return null;
  const m = id.trim().match(OSM_ID_RE);
  return m ? (m[1]!.toLowerCase() as EuCountryCode) : null;
}

const QUERY_HINTS: Record<EuCountryCode, readonly string[]> = {
  fr: ["frankreich", "france", "paris", "lyon", "marseille", "bordeaux", "nizza", "nice", "strasbourg", "straßburg", "bretagne", "korsika", "corsica", "toulouse", "nantes"],
  at: ["österreich", "oesterreich", "austria", "wien", "vienna", "salzburg", "innsbruck", "graz", "linz", "tirol", "kärnten"],
  ch: ["schweiz", "switzerland", "suisse", "svizzera", "zürich", "zurich", "genf", "geneva", "basel", "bern", "luzern", "lugano"],
  es: ["spanien", "spain", "espana", "españa", "madrid", "barcelona", "valencia", "sevilla", "malaga", "málaga", "mallorca", "teneriffa", "tenerife", "kanaren", "bilbao", "alicante"],
  it: ["italien", "italy", "italia", "rom", "roma", "rome", "mailand", "milano", "milan", "venedig", "venezia", "florenz", "firenze", "neapel", "napoli", "bozen", "gardasee", "sizilien", "sardinien", "palermo"],
  no: ["norwegen", "norway", "norge", "oslo", "bergen", "trondheim", "stavanger", "tromsø", "tromso", "lofoten", "nordkap", "nordkapp", "vardø", "vardo"],
  se: ["schweden", "sweden", "sverige", "stockholm", "göteborg", "goteborg", "gothenburg", "malmö", "malmo", "uppsala", "kiruna", "gotland"],
  dk: ["dänemark", "daenemark", "denmark", "danmark", "kopenhagen", "copenhagen", "københavn", "aarhus", "odense", "aalborg", "bornholm", "jütland", "jutland"],
  be: ["belgien", "belgium", "belgique", "belgië", "belgie", "brüssel", "bruessel", "brussels", "bruxelles", "antwerpen", "antwerp", "brügge", "bruegge", "bruges", "gent", "ghent", "lüttich", "liege", "ostende"],
  pt: ["portugal", "lissabon", "lisbon", "lisboa", "porto", "faro", "algarve", "coimbra", "madeira", "funchal", "azoren", "azores", "ponta delgada"],
  hr: ["kroatien", "croatia", "hrvatska", "zagreb", "split", "dubrovnik", "rijeka", "zadar", "pula", "istrien", "istria", "dalmatien", "dalmatia", "krk"],
  pl: ["polen", "poland", "polska", "warschau", "warsaw", "warszawa", "krakau", "krakow", "kraków", "danzig", "gdansk", "gdańsk", "breslau", "wroclaw", "wrocław", "posen", "poznan", "poznań", "stettin", "szczecin", "masuren"],
  cz: ["tschechien", "czech", "czechia", "česko", "cesko", "prag", "prague", "praha", "brünn", "bruenn", "brno", "pilsen", "plzen", "plzeň", "karlsbad", "karlovy vary", "böhmen", "boehmen", "riesengebirge"],
};

export function euCountriesForQuery(query: string): EuCountryCode[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const fromId = euCountryForStationId(q);
  if (fromId) return [fromId];
  const out: EuCountryCode[] = [];
  for (const cc of EU_COUNTRIES) {
    if (q === cc || QUERY_HINTS[cc].some((h) => q.includes(h))) {
      out.push(cc);
    }
  }
  return out;
}

function normalizeOsmStation(raw: Station, cc: EuCountryCode): Station {
  return {
    ...raw,
    country: raw.country || cc.toUpperCase(),
    source: "osm",
    license: raw.license || "ODbL-1.0",
    hose: raw.hose ?? null,
    lighting: raw.lighting ?? null,
    covered: raw.covered ?? null,
    wheels: raw.wheels ?? null,
  };
}

const loadedCache = new Map<EuCountryCode, Station[]>();
const inflightCache = new Map<EuCountryCode, Promise<Station[]>>();

export function getLoadedEuCountry(cc: EuCountryCode): Station[] | undefined {
  return loadedCache.get(cc);
}

export function resetEuLoaderCache(): void {
  loadedCache.clear();
  inflightCache.clear();
}

export async function loadEuCountry(
  cc: EuCountryCode,
  fetchImpl: typeof fetch = fetch,
): Promise<Station[]> {
  const cached = loadedCache.get(cc);
  if (cached) return cached;
  const existing = inflightCache.get(cc);
  if (existing) return existing;

  const meta = EU_COUNTRY_META[cc];
  const req = (async () => {
    try {
      const res = await fetchImpl(meta.assetPath, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return [];
      const data: unknown = await res.json();
      if (!Array.isArray(data)) return [];
      const normalized = (data as Station[]).map((s) => normalizeOsmStation(s, cc));
      loadedCache.set(cc, normalized);
      return normalized;
    } catch {
      return [];
    } finally {
      inflightCache.delete(cc);
    }
  })();

  inflightCache.set(cc, req);
  return req;
}
