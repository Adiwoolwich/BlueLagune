import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { baseAttribution } from "../src/lib/map-base-style";
import { setLang, t } from "../src/lib/i18n";

afterEach(() => setLang("de"));

describe("BL-14: ODbL-1.0-Pflichtangabe (Karten-Footer & Impressum)", () => {
  it("Karten-Attribution enthält ODbL 1.0, OpenStreetMap-Copyright-Link mit noopener noreferrer, OpenFreeMap & Impressum-Link (DE + EN)", () => {
    setLang("de");
    const de = baseAttribution();
    expect(de).toContain("ODbL 1.0");
    expect(de).toContain("https://www.openstreetmap.org/copyright");
    expect(de).toContain('rel="noopener noreferrer"');
    expect(de).toContain("OpenStreetMap-Mitwirkende");
    expect(de).toContain("OpenFreeMap");
    expect(de).toContain("/impressum#datenquellen");

    setLang("en");
    const en = baseAttribution();
    expect(en).toContain("ODbL 1.0");
    expect(en).toContain("https://www.openstreetmap.org/copyright");
    expect(en).toContain('rel="noopener noreferrer"');
    expect(en).toContain("OpenStreetMap contributors");
    expect(en).toContain("OpenFreeMap");
    expect(en).toContain("/impressum#datenquellen");
  });

  it("Impressum-Text enthält ODbL-1.0- & Collective-Database-Pflichtangabe (DE + EN)", () => {
    setLang("de");
    expect(t("imprintSourcesOsmP")).toContain("https://www.openstreetmap.org/copyright");
    expect(t("imprintSourcesOsmP")).toContain("ODbL 1.0");
    expect(t("imprintSourcesOsmP")).toContain("Collective Database");
    expect(t("imprintSourcesEuP")).toContain("FR, AT, CH, ES, IT");

    setLang("en");
    expect(t("imprintSourcesOsmP")).toContain("https://www.openstreetmap.org/copyright");
    expect(t("imprintSourcesOsmP")).toContain("ODbL 1.0");
    expect(t("imprintSourcesOsmP")).toContain("Collective Database");
    expect(t("imprintSourcesEuP")).toContain("FR, AT, CH, ES, IT");
  });

  it("legal-pages.tsx & konzept1.tsx rendern ODbL-Sektion/Links strikt ohne innerHTML", () => {
    const lp = readFileSync("src/components/legal-pages.tsx", "utf8");
    expect(lp).toContain("data-bl-odbl-sources");
    expect(lp).toContain('id="datenquellen"');
    expect(lp).not.toMatch(/dangerouslySetInnerHTML|innerHTML/);

    const k1 = readFileSync("src/components/shell/konzept1.tsx", "utf8");
    expect(k1).toContain("data-k1-odbl-attr");
    expect(k1).toContain('rel="noopener noreferrer"');
    expect(k1).not.toMatch(/dangerouslySetInnerHTML|innerHTML/);
  });
});
