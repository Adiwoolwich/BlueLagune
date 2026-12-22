import { expect, test, type Page } from "@playwright/test";

const WAVE3_SAMPLES = [
  {
    cc: "pt",
    id: "osm-pt-n10159350218",
    lat: 40.332453,
    lng: -7.203512,
    name: "Sortelha",
    feeText: "Gebühr unbekannt",
    label: "PT Festland",
  },
  {
    cc: "pt",
    id: "osm-pt-w514584133",
    lat: 32.645766,
    lng: -16.908484,
    name: "Cais de recreio do Funchal",
    feeText: "Gebühr",
    label: "PT Madeira",
  },
  {
    cc: "pt",
    id: "osm-pt-w744693187",
    lat: 38.680677,
    lng: -27.170811,
    name: "Entsorgungsstation (PT)",
    feeText: "Gebühr unbekannt",
    label: "PT Azoren",
  },
  {
    cc: "hr",
    id: "osm-hr-n10010200905",
    lat: 45.032826,
    lng: 14.881837,
    name: "Entsorgungsstation (HR)",
    feeText: "Gebühr unbekannt",
    label: "HR",
  },
  {
    cc: "pl",
    id: "osm-pl-n10820206549",
    lat: 51.287316,
    lng: 15.235806,
    name: "UGiM Węgliniec",
    feeText: "Gebühr unbekannt",
    label: "PL",
  },
  {
    cc: "cz",
    id: "osm-cz-n11138823964",
    lat: 48.750349,
    lng: 14.052923,
    name: "Entsorgungsstation (CZ)",
    feeText: "Gebühr unbekannt",
    label: "CZ",
  },
] as const;

async function setupOfflineRoutes(page: Page, lang: "de" | "en" = "de") {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await page.route("**/api/**", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: "{}" }),
  );
  await page.addInitScript((l) => {
    localStorage.setItem("bl-skip-landing", "1");
    localStorage.setItem("bl-lang", l);
  }, lang);
}

test.describe("BL-14: EU-Paket Welle 3 (PT, HR, PL, CZ) — Offline-Smoke & Regressionen", () => {
  test("DE-Start in Hamburg lädt 0 EU-JSONs vorab (alle 13 EU-Länder strikt lazy)", async ({ page }) => {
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

  for (const sample of WAVE3_SAMPLES) {
    test(`Welle-3 ${sample.label}: On-Demand HTTP 200, Detail-Sheet, Navigation & saubere Trenner (${sample.id})`, async ({ page }) => {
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
      await page.goto(`/?c=${sample.lat},${sample.lng}&z=11&id=${sample.id}`);
      await page.locator(".leaflet-container").waitFor({ timeout: 15000 });

      const detail = page.locator("[data-bl-detail]");
      await expect(detail).toBeVisible({ timeout: 10000 });
      await expect(detail).toContainText(sample.name);
      await expect(detail).toContainText(sample.feeText);

      // Navigations-Link nutzt exakte Zielkoordinaten (insb. Madeira & Azoren ohne Fallback/Abweisung)
      const navHref = await detail.locator("a.shadow-btn").getAttribute("href");
      expect(navHref ?? "", `navHref for ${sample.id}`).toContain(sample.lat.toFixed(4));
      expect(navHref ?? "", `navHref for ${sample.id}`).toContain(sample.lng.toFixed(4));

      expect(loadedAssets.length).toBeGreaterThanOrEqual(1);
      expect(loadedAssets[0]?.status).toBe(200);
      expect(loadedAssets[0]?.ct).toContain("json");

      // „Alle Details“ öffnen: saubere Trenner (kein führender Punkt, kein einsames Komma) & Escape schließt
      await page.getByRole("button", { name: "Alle Details" }).click();
      const meta = page.locator("[data-bl-detail-meta]");
      await expect(meta).toBeVisible();
      const metaText = (await meta.textContent())?.trim() ?? "";
      expect(metaText, `${sample.id} meta`).not.toMatch(/^[·,]|·\s*$/);
      expect(await page.locator("[data-bl-detail-addr]").count()).toBe(0);

      await page.keyboard.press("Escape");
      await expect(meta).toHaveCount(0);
      await expect(detail).toHaveCount(0);
    });
  }

  test("Impressum (/impressum) listet alle 13 EU-Länder (FR..IT, NO..BE, PT, HR, PL, CZ) + DE/NL mit ODbL 1.0 (DE & EN, 0 px Overflow)", async ({ page }) => {
    const all13 = ["FR", "AT", "CH", "ES", "IT", "NO", "SE", "DK", "BE", "PT", "HR", "PL", "CZ"];
    for (const lang of ["de", "en"] as const) {
      await setupOfflineRoutes(page, lang);
      for (const vp of [
        { width: 360, height: 800 },
        { width: 390, height: 844 },
        { width: 402, height: 874 },
        { width: 1280, height: 800 },
      ]) {
        await page.setViewportSize(vp);
        await page.goto("/impressum");
        const box = page.locator("[data-bl-odbl-sources]");
        await expect(box).toBeVisible();
        const text = (await box.textContent()) ?? "";
        expect(text).toContain("ODbL 1.0");
        expect(text).toContain("DE/NL");
        for (const cc of all13) {
          expect(text, `${lang} ${vp.width}px missing ${cc}`).toContain(cc);
        }
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflow, `impressum overflow ${lang} ${vp.width}px`).toBeLessThanOrEqual(0);
      }
    }
  });

  test("Escape-Vorrang über Welle-3-Detailkarte (Ebenen-Menü & Melden-Modus)", async ({ page }) => {
    await setupOfflineRoutes(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/?c=32.645766,-16.908484&z=11&id=osm-pt-w514584133");
    const detail = page.locator("[data-bl-detail]");
    await expect(detail).toBeVisible({ timeout: 10000 });

    // Ebenen-Menü Vorrang
    await page.locator("[data-bl-layers]").click();
    await expect(page.locator("[data-k1-layers]")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-k1-layers]")).toHaveCount(0);
    await expect(detail).toBeVisible();

    // Melden-Modus Vorrang
    await detail.getByRole("button", { name: "Melden" }).click();
    await expect(detail.getByRole("button", { name: "Funktioniert" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(detail.getByRole("button", { name: "Funktioniert" })).toHaveCount(0);
    await expect(detail).toBeVisible();

    // Detailkarte schließen
    await page.keyboard.press("Escape");
    await expect(detail).toHaveCount(0);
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
    test(`K1-Footer & Escape mit PT-Azoren-Station ${m.width}x${m.height} ${m.scheme}: 0 Overflow, ODbL >= 4.5:1`, async ({ page }) => {
      await setupOfflineRoutes(page);
      await page.setViewportSize({ width: m.width, height: m.height });
      await page.emulateMedia({ colorScheme: m.scheme, reducedMotion: "reduce" });
      await page.goto("/?c=38.680677,-27.170811&z=11&id=osm-pt-w744693187");
      await page.locator(".leaflet-container").waitFor({ timeout: 15000 });

      const detail = page.locator("[data-bl-detail]");
      await expect(detail).toBeVisible({ timeout: 10000 });

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `overflow ${m.width}x${m.height} ${m.scheme}`).toBeLessThanOrEqual(0);

      await expect(page.locator(".leaflet-control-attribution")).toContainText("ODbL 1.0", { timeout: 10000 });
      const attrCheck = await page.evaluate(() => {
        const el = document.querySelector<HTMLElement>(".leaflet-control-attribution");
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const imp = el.querySelector<HTMLAnchorElement>('a[href="/impressum#datenquellen"]');
        const impR = imp?.getBoundingClientRect() ?? null;
        const parseRgb = (s: string) => {
          const mm = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
          return mm ? [Number(mm[1]), Number(mm[2]), Number(mm[3])] : null;
        };
        const lum = (rgb: number[]) => {
          const c = rgb.map((v) => {
            const x = v / 255;
            return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.722 * c[2]! * 0 + 0.0722 * c[2]!;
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
      expect(attrCheck).not.toBeNull();
      expect(attrCheck!.scrollWidth).toBeLessThanOrEqual(attrCheck!.clientWidth + 1);
      expect(attrCheck!.text).toContain("ODbL 1.0");
      expect(attrCheck!.impVisible).toBe(true);
      expect(attrCheck!.contrast).toBeGreaterThanOrEqual(4.5);
      expect(attrCheck!.overlapsTabbar).toBe(false);

      await page.keyboard.press("Escape");
      await expect(detail).toHaveCount(0);
    });
  }

  for (const scheme of ["light", "dark"] as const) {
    test(`S4 Querformat 874x402 (${scheme}): Welle-3-Detailkarte oberhalb Tabbar, Hauptinfos & Aktionen ohne Scrollen voll sichtbar`, async ({ page }) => {
      await setupOfflineRoutes(page);
      await page.setViewportSize({ width: 874, height: 402 });
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.goto("/?c=48.750349,14.052923&z=11&id=osm-cz-n11138823964");
      await page.locator(".leaflet-container").waitFor({ timeout: 15000 });

      const detail = page.locator("[data-bl-detail]");
      await expect(detail).toBeVisible({ timeout: 10000 });
      await expect(detail).toContainText("Entsorgungsstation (CZ)");

      const tabbar = page.locator("[data-k1-tabbar]");
      await expect(tabbar).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `S4 overflow (${scheme})`).toBeLessThanOrEqual(0);

      const detailBox = (await detail.boundingBox())!;
      const tabBox = (await tabbar.boundingBox())!;
      expect(detailBox, "detail boundingBox").not.toBeNull();
      expect(tabBox, "tabbar boundingBox").not.toBeNull();
      expect(
        detailBox.y + detailBox.height,
        `Detailkarte bottom (${Math.round(detailBox.y + detailBox.height)}) muss <= Tabbar top (${Math.round(tabBox.y)}) sein`,
      ).toBeLessThanOrEqual(tabBox.y + 0.5);

      const scrollCheck = await detail.evaluate((el) => ({
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
      }));
      expect(
        scrollCheck.scrollHeight,
        `Detailkarte schneidet Inhalt ab (scrollHeight ${scrollCheck.scrollHeight} > clientHeight ${scrollCheck.clientHeight})`,
      ).toBeLessThanOrEqual(scrollCheck.clientHeight + 2);

      const items = [
        { name: "Titel", loc: detail.locator(".bl-g-title") },
        { name: "Badge-Row", loc: detail.locator(".bl-g-badge-row") },
        { name: "Route-Button", loc: detail.locator(".shadow-btn") },
        { name: "Teilen-Button", loc: detail.getByRole("button", { name: "Teilen" }) },
        { name: "Melden-Button", loc: detail.getByRole("button", { name: "Melden" }) },
        { name: "Alle-Details-Button", loc: detail.getByRole("button", { name: "Alle Details" }) },
      ];
      for (const item of items) {
        await expect(item.loc, item.name).toBeVisible();
        const box = (await item.loc.boundingBox())!;
        expect(box, `${item.name} box`).not.toBeNull();
        expect(
          box.y + box.height,
          `${item.name} bottom (${Math.round(box.y + box.height)}) muss <= Detail-Unterkante (${Math.round(detailBox.y + detailBox.height)}) und <= Tabbar top (${Math.round(tabBox.y)}) sein`,
        ).toBeLessThanOrEqual(Math.min(detailBox.y + detailBox.height, tabBox.y) + 1);
        expect(box.y, `${item.name} top >= 0`).toBeGreaterThanOrEqual(0);
      }

      for (const btn of [
        detail.getByRole("button", { name: "Schließen" }),
        detail.locator(".shadow-btn"),
        detail.getByRole("button", { name: "Teilen" }),
        detail.getByRole("button", { name: "Melden" }),
        detail.getByRole("button", { name: "Alle Details" }),
      ]) {
        const b = (await btn.boundingBox())!;
        expect(b.height).toBeGreaterThanOrEqual(44);
      }

      await page.keyboard.press("Escape");
      await expect(detail).toHaveCount(0);
    });
  }
});
