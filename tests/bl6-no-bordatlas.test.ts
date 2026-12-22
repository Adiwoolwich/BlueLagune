import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { STATIONS, SOURCE_LABEL } from "../src/lib/stations";

// BL-6: Bordatlas-Datensätze sind entfernt (User-Entscheidung 22.12.2026).
const DATA = join(__dirname, "../src/data");
const files = readdirSync(DATA).filter((f) => /^stations-.*\.json$/.test(f));
const rows = files.flatMap((f) => (JSON.parse(readFileSync(join(DATA, f), "utf8")) as Record<string, unknown>[]).map((r) => ({ f, r })));
const ALLOWED = new Set(["osm", "community", "operator"]);

describe("BL-6 keine Bordatlas-Einträge", () => {
  it("0 Einträge mit source bordatlas in src/data/stations-*.json", () => {
    const hits = rows.filter(({ r }) => String(r.source).toLowerCase() === "bordatlas");
    expect(hits.length, `${hits.length} Bordatlas-Einträge gefunden – BL-6 verlangt 0`).toBe(0);
  });
  it("keine bordatlas-IDs und nur erlaubte Quellen", () => {
    expect(rows.filter(({ r }) => /bordatlas/i.test(String(r.id))).length).toBe(0);
    expect(rows.filter(({ r }) => !ALLOWED.has(String(r.source))).map(({ f, r }) => f + ":" + r.id)).toEqual([]);
    expect(Object.keys(SOURCE_LABEL)).not.toContain("bordatlas");
  });
  it("übrige Stationen vollständig und schema-valide (1.922 nach BL-6, vorher 2.116)", () => {
    expect(STATIONS.length).toBe(1922);
    expect(new Set(STATIONS.map((s) => s.id)).size).toBe(STATIONS.length);
    for (const s of STATIONS) {
      expect(typeof s.id === "string" && s.id.length > 0).toBe(true);
      expect(typeof s.name).toBe("string");
      expect(Number.isFinite(s.lat) && Number.isFinite(s.lng)).toBe(true);
      expect(ALLOWED.has(s.source)).toBe(true);
    }
  });
});
