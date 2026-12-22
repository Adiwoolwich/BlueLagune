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

  test("KANN-1: Alle Details ohne führenden Trennpunkt oder einsames Komma (FR & AT, DE & EN)", async ({ page }) => {
    for (const lang of ["de", "en"] as const) {
      for (const sample of [
        { id: "osm-fr-n10000306455", lat: 48.259117, lng: -1.411724 },
        { id: "osm-at-n10129883391", lat: 46.739495, lng: 12.366837 },
      ]) {
        await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
        await page.route("**/api/**", (r) =>
          r.fulfill({ status: 200, contentType: "application/json", body: "{}" }),
        );
        await page.addInitScript((l) => {
          localStorage.setItem("bl-skip-landing", "1");
          localStorage.setItem("bl-lang", l);
        }, lang);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(`/?c=${sample.lat},${sample.lng}&z=11&id=${sample.id}`);
        await page.locator("[data-bl-detail]").waitFor({ timeout: 10000 });
        await page.getByRole("button", { name: lang === "de" ? "Alle Details" : "All details" }).click();
        const meta = page.locator("[data-bl-detail-meta]");
        await expect(meta).toBeVisible();
        const metaText = (await meta.textContent())?.trim() ?? "";
        expect(metaText, `${sample.id} (${lang}) meta`).not.toMatch(/^[·,]|·\s*$/);
        const addrCount = await page.locator("[data-bl-detail-addr]").count();
        expect(addrCount, `${sample.id} (${lang}) no empty comma address`).toBe(0);
      }
    }
  });

  test("SOLL-1 (Nachbesserung 2): Escape-Vorrang über Detailkarte (Ebenen-Menü & Melden-Modus)", async ({ page }) => {
    await setupOfflineRoutes(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/?c=48.259117,-1.411724&z=11&id=osm-fr-n10000306455");
    const detail = page.locator("[data-bl-detail]");
    await expect(detail).toBeVisible({ timeout: 10000 });

    // Fall A: Ebenen-Menü über Detailkarte -> 1x Escape schließt NUR Ebenen-Menü, 2x Escape schließt Detailkarte
    await page.locator("[data-bl-layers]").click();
    await expect(page.locator("[data-k1-layers]")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-k1-layers]")).toHaveCount(0);
    await expect(detail).toBeVisible();

    // Fall B: Melden-Modus in Detailkarte -> 1x Escape beendet NUR Melden-Modus, 2x Escape schließt Detailkarte
    await detail.getByRole("button", { name: "Melden" }).click();
    await expect(detail.getByRole("button", { name: "Funktioniert" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(detail.getByRole("button", { name: "Funktioniert" })).toHaveCount(0);
    await expect(detail).toBeVisible();
    await expect(detail.getByRole("button", { name: "Melden" })).toBeVisible();

    // 2. Escape schließt nun die Detailkarte sauber
    await page.keyboard.press("Escape");
    await expect(detail).toHaveCount(0);
  });

  test("SOLL-2 (Nachbesserung 2): Escape schließt Vollansicht Alle Details (mit Menü-Vorrang)", async ({ page }) => {
    await setupOfflineRoutes(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/?c=48.259117,-1.411724&z=11&id=osm-fr-n10000306455");
    await expect(page.locator("[data-bl-detail]")).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: "Alle Details" }).click();
    await expect(page.locator("[data-bl-detail-meta]")).toBeVisible();

    // Überlagerndes Ebenen-Menü hat auch über „Alle Details“ Vorrang
    await page.locator("[data-bl-layers]").click();
    await expect(page.locator("[data-k1-layers]")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-k1-layers]")).toHaveCount(0);
    await expect(page.locator("[data-bl-detail-meta]")).toBeVisible();

    // Nächstes Escape schließt „Alle Details“ sauber
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-bl-detail-meta]")).toHaveCount(0);
    await expect(page.locator("[data-bl-detail]")).toHaveCount(0);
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

      // SOLL-1: Karten-Footer (.leaflet-control-attribution) nicht abgeschnitten, ODbL 1.0 & /impressum voll sichtbar, Kontrast >= 4.5:1
      const attrCheck = await page.evaluate(() => {
        const el = document.querySelector<HTMLElement>(".leaflet-control-attribution");
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const imp = el.querySelector<HTMLAnchorElement>('a[href="/impressum#datenquellen"]');
        const impR = imp?.getBoundingClientRect() ?? null;
        const parseRgb = (s: string) => {
          const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
          return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
        };
        const lum = (rgb: number[]) => {
          const c = rgb.map((v) => {
            const x = v / 255;
            return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
        };
        const fg = parseRgb(getComputedStyle(el).color);
        const bgEl = el.closest<HTMLElement>(".leaflet-bottom.leaflet-right") ?? document.body;
        const bgRaw = getComputedStyle(bgEl).backgroundColor;
        const bg = parseRgb(bgRaw && bgRaw !== "rgba(0, 0, 0, 0)" ? bgRaw : getComputedStyle(document.body).backgroundColor);
        const contrast = fg && bg ? (Math.max(lum(fg), lum(bg)) + 0.05) / (Math.min(lum(fg), lum(bg)) + 0.05) : 0;
        const tabbar = document.querySelector<HTMLElement>("[data-k1-tabbar]");
        const tabR = tabbar ? tabbar.getBoundingClientRect() : null;
        const overlapsTabbar = tabR ? r.top < tabR.bottom - 1 && r.bottom > tabR.top + 1 : false;
        return {
          clientWidth: el.clientWidth,
          scrollWidth: el.scrollWidth,
          text: el.textContent ?? "",
          impVisible: Boolean(impR && impR.width > 0 && impR.height > 0 && impR.right <= window.innerWidth + 1 && impR.bottom <= window.innerHeight + 1),
          contrast: Number(contrast.toFixed(2)),
          overlapsTabbar,
        };
      });
      expect(attrCheck, `attrCheck ${m.width}x${m.height}`).not.toBeNull();
      expect(attrCheck!.scrollWidth, `SOLL-1 clipped at ${m.width}px (scrollWidth ${attrCheck!.scrollWidth} > clientWidth ${attrCheck!.clientWidth})`).toBeLessThanOrEqual(attrCheck!.clientWidth + 1);
      expect(attrCheck!.text).toContain("ODbL 1.0");
      expect(attrCheck!.impVisible, `SOLL-1 /impressum link visible at ${m.width}px`).toBe(true);
      expect(attrCheck!.contrast, `SOLL-1 contrast at ${m.width}px`).toBeGreaterThanOrEqual(4.5);
      expect(attrCheck!.overlapsTabbar, `SOLL-1 overlap with tabbar at ${m.width}px`).toBe(false);

      // SOLL-2: Escape schließt [data-bl-detail] sauber
      await page.keyboard.press("Escape");
      await expect(detail).toHaveCount(0);

      // Mehr-Tab zeigt ODbL-Attribution (auf Desktop & Mobil)
      await page.getByRole("button", { name: "Mehr" }).click();
      await expect(page.locator("[data-k1-odbl-attr]")).toContainText("ODbL 1.0");
      await page.keyboard.press("Escape");
    });
  }
});
