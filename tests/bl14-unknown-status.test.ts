import { afterEach, describe, expect, it } from "vitest";
import {
  FEE_LABEL,
  HOURS_LABEL,
  getHoursCertainty,
  hoursSummary,
  isOpenNow,
  type Station,
} from "../src/lib/stations";
import { countryLabel, feeLabel, hoursKindLabel, hoursLine, setLang, t } from "../src/lib/i18n";
import { applyFilters, defaultFilters, stationCountry, stationLayer } from "../src/lib/store";

afterEach(() => setLang("de"));

function makeOsmStation(overrides: Partial<Station> = {}): Station {
  return {
    id: "osm-fr-n999999",
    name: "Aire de services (FR)",
    country: "FR",
    city: "",
    postalCode: "",
    state: "",
    lat: 48.8566,
    lng: 2.3522,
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
    lastVerified: "2026-12-21",
    source: "osm",
    license: "ODbL-1.0",
    sourceId: "osm:node/999999",
    lastSynced: "2026-12-22",
    description: "",
    ...overrides,
  };
}

const baseFilterState = {
  query: "",
  filters: { ...defaultFilters },
  reports: {},
  serverReports: {},
  userPos: null,
  route: null,
  routePath: null,
  corridorKm: 25,
};

describe("BL-14: Sauberer Unbekannt-Status (FeeKind, HoursKind, boolean|null Subtags)", () => {
  it("labels & i18n geben für unknown DE/EN sauber Unbekannt/Unknown statt kostenlos/24h aus", () => {
    expect(FEE_LABEL.unknown).toBe("Unbekannt");
    expect(HOURS_LABEL.unknown).toBe("Unbekannt");

    setLang("de");
    expect(feeLabel("unknown")).toBe("Gebühr unbekannt");
    expect(hoursKindLabel("unknown")).toBe("unbekannt");
    expect(t("unknownVal")).toBe("Unbekannt");
    expect(countryLabel("fr")).toBe("Frankreich");
    expect(countryLabel("at")).toBe("Österreich");
    expect(countryLabel("ch")).toBe("Schweiz");
    expect(countryLabel("es")).toBe("Spanien");
    expect(countryLabel("it")).toBe("Italien");

    setLang("en");
    expect(feeLabel("unknown")).toBe("Fee unknown");
    expect(hoursKindLabel("unknown")).toBe("unknown");
    expect(t("unknownVal")).toBe("Unknown");
    expect(countryLabel("fr")).toBe("France");
    expect(countryLabel("at")).toBe("Austria");
    expect(countryLabel("ch")).toBe("Switzerland");
    expect(countryLabel("es")).toBe("Spain");
    expect(countryLabel("it")).toBe("Italy");
  });

  it("hours=unknown liefert hoursLine=null, getHoursCertainty=unknown, hoursSummary=Unbekannt und isOpenNow=false", () => {
    const s = makeOsmStation();
    expect(getHoursCertainty(s)).toBe("unknown");
    expect(hoursSummary(s)).toBe("Unbekannt");
    expect(hoursLine(s)).toBeNull();
    expect(isOpenNow(s, new Date("2026-12-22T12:00:00"))).toBe(false);
  });

  it("stationCountry und stationLayer ordnen EU-OSM-Stationen mit cassette=null dem Standard-Layer zu", () => {
    const s = makeOsmStation({ country: "IT", cassette: null, type: "combo" });
    expect(stationCountry(s)).toBe("it");
    expect(stationLayer(s)).toBe("cassette");

    const gwOnly = makeOsmStation({ country: "ES", cassette: false, greywater: true, type: "greywater" });
    expect(stationCountry(gwOnly)).toBe("es");
    expect(stationLayer(gwOnly)).toBeNull();
  });

  it("Filterung: unknown/null bleibt ohne Filter sichtbar, wird bei expliziten Filtern aber nicht fälschlich gematcht", () => {
    const unk = makeOsmStation({ id: "osm-fr-unk" });
    const known = makeOsmStation({
      id: "osm-fr-known",
      fee: "free",
      hours: "24h",
      cassette: true,
      greywater: true,
      freshwater: true,
      hose: true,
    });
    const list = [unk, known];

    // Standard ohne Filter: beide sichtbar
    expect(applyFilters(list, baseFilterState).map((s) => s.id)).toEqual(["osm-fr-unk", "osm-fr-known"]);

    // Filter Kostenlos: unknown wird NICHT als kostenlos gematcht
    expect(
      applyFilters(list, { ...baseFilterState, filters: { ...defaultFilters, feeFree: true } }).map((s) => s.id),
    ).toEqual(["osm-fr-known"]);

    // Filter Frischwasser: freshwater=null wird NICHT als vorhanden gematcht
    expect(
      applyFilters(list, { ...baseFilterState, filters: { ...defaultFilters, freshwater: true } }).map((s) => s.id),
    ).toEqual(["osm-fr-known"]);

    // Filter Grauwasser: greywater=null wird NICHT als vorhanden gematcht
    expect(
      applyFilters(list, { ...baseFilterState, filters: { ...defaultFilters, greywater: true } }).map((s) => s.id),
    ).toEqual(["osm-fr-known"]);

    // Filter 24h / Jetzt offen: hours=unknown wird NICHT gematcht
    expect(
      applyFilters(list, { ...baseFilterState, filters: { ...defaultFilters, h24: true } }).map((s) => s.id),
    ).toEqual(["osm-fr-known"]);
    expect(
      applyFilters(list, { ...baseFilterState, filters: { ...defaultFilters, openNow: true } }).map((s) => s.id),
    ).toEqual(["osm-fr-known"]);

    // Länderfilter FR ausblenden
    expect(
      applyFilters(list, { ...baseFilterState, filters: { ...defaultFilters, countryFr: false } }),
    ).toEqual([]);
  });
});
