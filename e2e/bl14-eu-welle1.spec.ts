import { expect, test, type Page } from "@playwright/test";

const EU_SAMPLES = [
  { cc: "fr", id: "osm-fr-n10000306455", lat: 48.259117, lng: -1.411724, name: "Entsorgungsstation (FR)" },
  { cc: "at", id: "osm-at-n10129883391", lat: 46.739495, lng: 12.366837, name: "Entsorgungsstation (AT)" },
  { cc: "ch", id: "osm-ch-n10732330990", lat: 46.139012, lng: 8.906806, name: "Stellplatz Rivera Entsorgung" },
  { cc: "es", id: "osm-es-n10109363818", lat: 40.332918, lng: -1.08616, name: "Entsorgungsstation (ES)" },
  { cc: "it", id: "osm-it-n10024107638", lat: 45.596063, lng: 7.387906, name: "Entsorgungsstation (IT)" },
] as const;

async function setupOfflineRoutes(page: Page) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await page.route("**/api/**", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: "{}" }),
  );
  await page.addInitScript(() => {
    localStorage.setItem("bl-skip-landing", "1");
    localStorage.setItem("bl-lang", "de");
  });
}

test.describe("BL-14: EU-Paket Welle 1 (FR, AT, CH, ES, IT) — Offline-Smoke", () => {
  test("DE-Start in Hamburg lädt keine EU-JSONs vorab (echtes Lazy-Loading)", async ({ page }) => {
    const euRequests: string[] = [];
    page.on("request", (req) => {
      if (req.url().includes("/data/stations-") && req.url().includes("-osm.json")) {
        euRequests.push(req.url());
      }
    });
    await setupOfflineRoutes(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/?c=53.55,9.99&z=11");
    await page.locator(".leaflet-container").waitFor({ timeout: 15000 });
    await page.waitForTimeout(500);
    expect(euRequests).toEqual([]);
    const attr = page.locator(".leaflet-control-attribution");
    await expect(attr).toContainText("ODbL 1.0");
    await expect(attr).toContainText("OpenStreetMap-Mitwirkende");
  });

  for (const sample of EU_SAMPLES) {
    test(`EU-Land ${sample.cc.toUpperCase()}: Lazy-Load, Detail-Sheet & Unbekannt-Status (${sample.id})`, async ({ page }) => {
      const loadedAssets: Array<{ url: string; status: number; ct: string }> = [];
      page.on("response", (res) => {
        if (res.url().includes(`/data/stations-${sample.cc}-osm.json`)) {
          loadedAssets.push({
            url: res.url(),
            status: res.status(),
            ct: res.headers()["content-type"] ?? "",
          });
        }
      });
      await setupOfflineRoutes(page);
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(`/?c=${sample.lat},${sample.lng}&z=11&id=${sample.id}&alt=1`);
      await page.locator(".leaflet-container").waitFor({ timeout: 15000 });

      // Detail-Sheet öffnet sich nach Lazy-Load der Länderdatei
      await expect(page.getByRole("heading", { name: sample.name })).toBeVisible({ timeout: 10000 });
      expect(loadedAssets.length).toBeGreaterThanOrEqual(1);
      expect(loadedAssets[0]?.status).toBe(200);
      expect(loadedAssets[0]?.ct).toContain("json");

      // Unbekannt-Status ehrlich angezeigt (nicht Kostenlos / 24h)
      await expect(page.locator('[data-fee-state="unknown"]')).toContainText("Gebühr unbekannt");
      await expect(page.locator("body")).toContainText("Öffnungszeiten: unbekannt");
      await expect(page.locator('[data-feature-state="unknown"]').first()).toContainText("Unbekannt");

      // ODbL-1.0-Attribution sichtbar
      await expect(page.locator(".leaflet-control-attribution")).toContainText("ODbL 1.0");
    });
  }

  test("Impressum (/impressum) zeigt ODbL-1.0-Pflichttext, Collective-Database-Trennung & OSM-Copyright-Link", async ({ page }) => {
    await setupOfflineRoutes(page);
    for (const vp of [
      { width: 360, height: 800 },
      { width: 390, height: 844 },
      { width: 402, height: 874 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("/impressum");
      const sec = page.locator("[data-bl-odbl-sources]");
      await expect(sec).toBeVisible();
      await expect(sec).toContainText("ODbL 1.0");
      await expect(sec).toContainText("Collective Database");
      await expect(sec).toContainText("FR, AT, CH, ES, IT");
      const osmLink = sec.locator('a[href="https://www.openstreetmap.org/copyright"]');
      await expect(osmLink).toBeVisible();
      await expect(osmLink).toHaveAttribute("rel", /noopener/);
      await expect(osmLink).toHaveAttribute("rel", /noreferrer/);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `impressum overflow at ${vp.width}px`).toBeLessThanOrEqual(0);
    }
  });

  const MATRIX: Array<{ width: number; height: number; scheme: "light" | "dark" }> = [
    { width: 360, height: 800, scheme: "light" },
    { width: 360, height: 800, scheme: "dark" },
    { width: 390, height: 844, scheme: "light" },
    { width: 390, height: 844, scheme: "dark" },
    { width: 402, height: 874, scheme: "light" },
    { width: 402, height: 874, scheme: "dark" },
    { width: 1280, height: 800, scheme: "light" },
    { width: 1280, height: 800, scheme: "dark" },
  ];

  for (const m of MATRIX) {
    test(`K1-Ansicht mit EU-Station (FR) ${m.width}x${m.height} ${m.scheme}: 0 Overflow, ≥44px Ziele, Escape & ODbL`, async ({ page }) => {
      await setupOfflineRoutes(page);
      await page.setViewportSize({ width: m.width, height: m.height });
      await page.emulateMedia({ colorScheme: m.scheme, reducedMotion: "reduce" });
      await page.goto("/?c=48.259117,-1.411724&z=11&id=osm-fr-n10000306455");
      await page.locator(".leaflet-container").waitFor({ timeout: 15000 });

      const detail = page.locator("[data-bl-detail]");
      await expect(detail).toBeVisible({ timeout: 10000 });
      await expect(detail).toContainText("Entsorgungsstation (FR)");
      await expect(detail).toContainText("Gebühr unbekannt");

      // 0 px horizontaler Überhang
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `overflow ${m.width}x${m.height} ${m.scheme}`).toBeLessThanOrEqual(0);

      // Schließen-Button im Detail-Sheet ≥ 44 px
      const closeBtn = detail.getByRole("button", { name: "Schließen" });
      const box = await closeBtn.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);

      // Klick auf Schließen schließt Detail sauber
      await closeBtn.click();
      await expect(detail).toHaveCount(0);

      // Mehr-Tab zeigt ODbL-Attribution (auf Desktop & Mobil)
      await page.getByRole("button", { name: "Mehr" }).click();
      await expect(page.locator("[data-k1-odbl-attr]")).toContainText("ODbL 1.0");
      await page.keyboard.press("Escape");
    });
  }
});
