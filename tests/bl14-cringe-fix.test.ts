import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { formatStationAddress, formatStationMeta } from "../src/lib/stations";
import { baseAttribution } from "../src/lib/map-base-style";
import { setLang } from "../src/lib/i18n";

describe("BL-14 Cringe-Nachbesserung (SOLL-1, SOLL-2, KANN-1)", () => {
  it("SOLL-1: Karten-Attribution erlaubt Umbruch (kein nowrap-Clipping) und enthält ODbL 1.0 + Impressum", () => {
    setLang("de");
    const de = baseAttribution();
    expect(de).toContain("ODbL 1.0");
    expect(de).toContain("/impressum#datenquellen");
    setLang("en");
    const en = baseAttribution();
    expect(en).toContain("ODbL 1.0");
    expect(en).toContain("/impressum#datenquellen");
    setLang("de");

    const designCss = readFileSync("src/theme/design.css", "utf8");
    expect(designCss).toMatch(/\.leaflet-control-attribution\s*\{[^}]*white-space:\s*normal/);
    const stylesCss = readFileSync("src/styles.css", "utf8");
    expect(stylesCss).not.toMatch(/\.leaflet-control-attribution\s*\{[^}]*white-space:\s*nowrap/);
  });

  it("SOLL-1 (Nachbesserung 2): DetailCard-Escape gibt Dialogen/Ebenen-Menü & Melden-Modus deterministisch Vorrang", () => {
    const ds = readFileSync("src/components/shell/design-shell.tsx", "utf8");
    expect(ds).toContain('e.key !== "Escape"');
    expect(ds).toContain('[role="dialog"][aria-modal="true"], [data-k1-layers]');
    expect(ds).toContain("if (reporting) {");
    expect(ds).toContain("setReporting(false);");
    expect(ds).toContain('window.removeEventListener("keydown", onKey)');
  });

  it("SOLL-2 (Nachbesserung 2): Alle Details (station-panel Detail) schließt per Escape mit Menü-Vorrang & sub-Cleanup", () => {
    const sp = readFileSync("src/components/station-panel.tsx", "utf8");
    expect(sp).toContain('[role="dialog"][aria-modal="true"], [data-k1-layers]');
    expect(sp).toContain('window.removeEventListener("keydown", onKey)');
    const k1 = readFileSync("src/components/shell/konzept1.tsx", "utf8");
    expect(k1).toContain('cur === "details" ? null : cur');
  });

  it("KANN-1: formatStationMeta & formatStationAddress erzeugen keine führenden Trennpunkte oder einsamen Kommas", () => {
    expect(formatStationMeta("", "Kombi V+E")).toBe("Kombi V+E");
    expect(formatStationMeta("   ", "Combo")).toBe("Combo");
    expect(formatStationMeta("Bayern", "Kombi V+E")).toBe("Bayern · Kombi V+E");

    expect(formatStationAddress({ address: "", postalCode: "", city: "" })).toBe("");
    expect(formatStationAddress({ address: "Hauptstr. 1", postalCode: "", city: "" })).toBe("Hauptstr. 1");
    expect(formatStationAddress({ address: "", postalCode: "10115", city: "Berlin" })).toBe("10115 Berlin");
    expect(formatStationAddress({ address: "Hauptstr. 1", postalCode: "10115", city: "Berlin" })).toBe(
      "Hauptstr. 1, 10115 Berlin",
    );
  });
});
