import { describe, expect, it } from "vitest";
import { isSensibleNavCoords } from "../src/lib/geo";
import { parseUrl } from "../src/lib/url-state";

describe("BL-14: Europa-Koordinaten (isSensibleNavCoords & url-state)", () => {
  it("akzeptiert gültige Koordinaten in DE, NL, FR, AT, CH, ES (Festland + Balearen + Kanaren), IT (inkl. Sizilien & Sardinien)", () => {
    const valid: Array<[string, number, number]> = [
      ["DE Berlin", 52.52, 13.405],
      ["NL Amsterdam", 52.3676, 4.9041],
      ["FR Paris", 48.8566, 2.3522],
      ["FR Korsika (Ajaccio)", 41.9192, 8.7386],
      ["FR Bretagne (Brest)", 48.3904, -4.4861],
      ["AT Wien", 48.2082, 16.3738],
      ["CH Zürich", 47.3769, 8.5417],
      ["ES Madrid", 40.4168, -3.7038],
      ["ES Mallorca", 39.5696, 2.6502],
      ["ES Teneriffa (Kanaren)", 28.4636, -16.2518],
      ["ES Gran Canaria (Kanaren)", 27.95, -15.59],
      ["ES El Hierro (Kanaren)", 27.74, -18.02],
      ["IT Rom", 41.9028, 12.4964],
      ["IT Sizilien (Palermo)", 38.1157, 13.3615],
      ["IT Sardinien (Cagliari)", 39.2238, 9.1217],
    ];
    for (const [label, lat, lng] of valid) {
      expect(isSensibleNavCoords(lat, lng), label).toBe(true);
    }
  });

  it("weist ungültige, vertauschte oder außereuropäische Koordinaten ab", () => {
    const invalid: Array<[string, unknown, unknown]> = [
      ["Null-Insel (0,0)", 0, 0],
      ["NaN lat", Number.NaN, 10],
      ["Infinity lng", 48, Number.POSITIVE_INFINITY],
      ["undefined", undefined, 10],
      ["New York (USA)", 40.7128, -74.006],
      ["Sydney (Australien)", -33.8688, 151.2093],
      ["Tokio (Japan)", 35.6762, 139.6503],
      ["Vertauscht DE (lng, lat)", 10.45, 51.16],
      ["Vertauscht FR (lng, lat)", 2.35, 48.85],
      ["Nordafrika tief (Sahara)", 24.0, 5.0],
      ["Atlantik zwischen Festland & Kanaren", 32.0, -16.0],
    ];
    for (const [label, lat, lng] of invalid) {
      expect(isSensibleNavCoords(lat, lng), label).toBe(false);
    }
  });

  it("parseUrl schneidet EU-Permalinks (FR, ES, IT, Kanaren) nicht auf DE/NL ab", () => {
    const es = parseUrl("?c=40.4168,-3.7038&z=10");
    expect(es.lat).toBeCloseTo(40.4168, 4);
    expect(es.lng).toBeCloseTo(-3.7038, 4);

    const canaries = parseUrl("?c=28.4636,-16.2518&z=11");
    expect(canaries.lat).toBeCloseTo(28.4636, 4);
    expect(canaries.lng).toBeCloseTo(-16.2518, 4);

    const itView = parseUrl("?c=38.1157,13.3615&z=9");
    expect(itView.lat).toBeCloseTo(38.1157, 4);
    expect(itView.lng).toBeCloseTo(13.3615, 4);
  });
});
