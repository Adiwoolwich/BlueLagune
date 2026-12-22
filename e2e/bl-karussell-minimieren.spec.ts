import { expect, test, type Locator, type Page } from "@playwright/test";
import { openMap } from "./helpers";

test.use({ locale: "de-DE" });

const PATH = "/?lat=50.94&lng=6.96&z=10&design=teal&konzept=1";

type Rect = { x: number; y: number; width: number; height: number };

function overlap(a: Rect, b: Rect): boolean {
  return !(a.x + a.width <= b.x + 0.5 || b.x + b.width <= a.x + 0.5 || a.y + a.height <= b.y + 0.5 || b.y + b.height <= a.y + 0.5);
}

async function contrast(l: Locator): Promise<number> {
  return l.evaluate((el) => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 1;
    const cx = cv.getContext("2d", { willReadFrequently: true })!;
    const rgb = (s: string) => {
      cx.clearRect(0, 0, 1, 1);
      cx.fillStyle = s;
      cx.fillRect(0, 0, 1, 1);
      return Array.from(cx.getImageData(0, 0, 1, 1).data.slice(0, 4));
    };
    const lum = (c: number[]) => {
      const [r, g, b] = c.map((v) => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const blend = (fg: number[], bg: number[]) => {
      const a = fg[3]! / 255;
      return [
        Math.round(fg[0]! * a + bg[0]! * (1 - a)),
        Math.round(fg[1]! * a + bg[1]! * (1 - a)),
        Math.round(fg[2]! * a + bg[2]! * (1 - a)),
        255,
      ];
    };
    const chain: number[][] = [];
    let n: Element | null = el;
    while (n) {
      const c = rgb(getComputedStyle(n).backgroundColor);
      if (c[3]! > 0) chain.unshift(c);
      n = n.parentElement;
    }
    let bg = [255, 255, 255, 255];
    for (const c of chain) bg = blend(c, bg);
    const fg = rgb(getComputedStyle(el).color);
    const a = lum(fg);
    const b = lum(bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
}

async function dispatchSwipe(page: Page, selector: string, dx: number, dy: number) {
  await page.locator(selector).first().evaluate((el, { dx: dX, dy: dY }) => {
    const r = el.getBoundingClientRect();
    const x0 = r.left + r.width / 2;
    const y0 = r.top + Math.min(22, r.height / 2);
    const makeTouch = (x: number, y: number) =>
      typeof Touch !== "undefined"
        ? new Touch({ identifier: 1, target: el, clientX: x, clientY: y, pageX: x, pageY: y })
        : ({ identifier: 1, target: el, clientX: x, clientY: y, pageX: x, pageY: y } as unknown as Touch);
    const t0 = makeTouch(x0, y0);
    const t1 = makeTouch(x0 + dX, y0 + dY);
    const startEv = new TouchEvent("touchstart", { bubbles: true, cancelable: true, touches: [t0], targetTouches: [t0], changedTouches: [t0] });
    const endEv = new TouchEvent("touchend", { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [t1] });
    el.dispatchEvent(startEv);
    el.dispatchEvent(endEv);
  }, { dx, dy });
}

async function openMobile(page: Page, width: number, height: number, scheme: "dark" | "light", lang: "de" | "en" = "de") {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  page.on("pageerror", (e) => pageErrors.push(String(e)));
  await page.emulateMedia({ colorScheme: scheme });
  await page.addInitScript((l) => {
    localStorage.setItem("bl-skip-landing", "1");
    localStorage.setItem("bl-sat-preview", "yes");
    localStorage.setItem("bl-lang", l);
  }, lang);
  await openMap(page, { width, height, path: PATH });
  await expect(page.locator("[data-k1-tabbar]")).toBeVisible();
  return { consoleErrors, pageErrors };
}

test("Button-Einklappen, Höhengewinn >= 120px, freie Kartenfläche klickbar & Wieder-Ausklappen (DE/EN)", async ({ page }) => {
  const { consoleErrors, pageErrors } = await openMobile(page, 390, 844, "dark", "de");
  const carousel = page.locator("[data-bl-carousel]");
  const toggle = page.locator("[data-bl-carousel-toggle]");
  const track = page.locator(".bl-g-carousel");

  await expect(carousel).toBeVisible();
  await expect(carousel).toHaveAttribute("data-collapsed", "false");
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(toggle).toHaveAttribute("aria-label", /einklappen/i);
  await expect(track).toBeVisible();

  const expandedBox = (await carousel.boundingBox())!;
  const trackBox = (await track.boundingBox())!;

  await toggle.click();

  await expect(carousel).toHaveAttribute("data-collapsed", "true");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toHaveAttribute("aria-label", /ausklappen/i);
  await expect(track).toHaveCount(0);

  const collapsedBox = (await carousel.boundingBox())!;
  const freedHeight = Math.round(collapsedBox.y - expandedBox.y);
  console.log(`[METRIC] 390x844 dark: expandedH=${Math.round(expandedBox.height)}px collapsedH=${Math.round(collapsedBox.height)}px freedHeight=${freedHeight}px`);
  expect(freedHeight, `Höhengewinn bei 390px zu gering: ${freedHeight}px (Soll >= 120px)`).toBeGreaterThanOrEqual(120);

  // Klick/Touch auf freigewordene Kartenfläche (wo vorher das Karussell war) erreicht die Karte, nicht das Karussell
  const hitOnMap = await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    return {
      inCarousel: Boolean(el?.closest("[data-bl-carousel]")),
      inMap: Boolean(el?.closest(".leaflet-container") || el?.closest("main")),
      tag: el?.tagName ?? "null",
    };
  }, { x: trackBox.x + trackBox.width / 2, y: trackBox.y + 20 });
  expect(hitOnMap.inCarousel, "Freigewordene Kartenfläche wird noch von [data-bl-carousel] abgefangen").toBe(false);
  expect(hitOnMap.inMap, "Freigewordene Fläche trifft nicht die Karte").toBe(true);

  // Wieder ausklappen
  await toggle.click();
  await expect(carousel).toHaveAttribute("data-collapsed", "false");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(track).toBeVisible();

  // EN-Labels prüfen
  await openMobile(page, 390, 844, "light", "en");
  await expect(toggle).toHaveAttribute("aria-label", /collapse/i);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-label", /expand/i);

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("Swipe-Gesten: Runterwischen klappt ein, Hochwischen klappt aus, zweites Hochwischen öffnet Liste, Horizontal ignoriert", async ({ page }) => {
  const { consoleErrors, pageErrors } = await openMobile(page, 390, 844, "light", "de");
  const carousel = page.locator("[data-bl-carousel]");
  const toggle = page.locator("[data-bl-carousel-toggle]");

  await expect(carousel).toHaveAttribute("data-collapsed", "false");

  // Horizontales Wischen darf NICHT einklappen
  await dispatchSwipe(page, "[data-bl-carousel]", 90, 12);
  await expect(carousel).toHaveAttribute("data-collapsed", "false");

  // Runterwischen (dy > 48) klappt ein
  await dispatchSwipe(page, "[data-bl-carousel]", 6, 80);
  await expect(carousel).toHaveAttribute("data-collapsed", "true");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".bl-g-carousel")).toHaveCount(0);

  // Hochwischen (dy < -48) im eingeklappten Zustand klappt erst wieder auf (öffnet noch nicht Liste)
  await dispatchSwipe(page, "[data-bl-carousel]", -4, -80);
  await expect(carousel).toHaveAttribute("data-collapsed", "false");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator('[data-k1-tab="karte"]')).toHaveAttribute("aria-current", "page");

  // Hochwischen im ausgeklappten Zustand öffnet wie bisher die Liste
  await dispatchSwipe(page, "[data-bl-carousel]", 2, -80);
  await expect(page.locator('[data-k1-tab="liste"]')).toHaveAttribute("aria-current", "page");

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("Tipp auf Pill-Text 'Alle X Stationen' öffnet Liste (ausgeklappt & eingeklappt) + DetailCard-Übergang sauber", async ({ page }) => {
  const { consoleErrors, pageErrors } = await openMobile(page, 390, 844, "dark", "de");
  const grab = page.locator(".bl-g-grab");
  const toggle = page.locator("[data-bl-carousel-toggle]");

  // 1. Ausgeklappt → Klick auf Pill-Text öffnet Liste
  await grab.click();
  await expect(page.locator('[data-k1-tab="liste"]')).toHaveAttribute("aria-current", "page");

  // Zurück auf Karte
  await page.locator('[data-k1-tab="karte"]').click();
  await expect(page.locator("[data-bl-carousel]")).toBeVisible();

  // 2. Eingeklappt → Klick auf Pill-Text öffnet Liste
  await toggle.click();
  await expect(page.locator("[data-bl-carousel]")).toHaveAttribute("data-collapsed", "true");
  await grab.click();
  await expect(page.locator('[data-k1-tab="liste"]')).toHaveAttribute("aria-current", "page");

  // Zurück auf Karte & DetailCard öffnen/schließen
  await page.locator('[data-k1-tab="karte"]').click();
  await expect(page.locator("[data-card]").first()).toBeVisible();
  await page.locator("[data-card]").first().click();
  await expect(page.locator("[data-bl-detail]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-bl-detail]")).toHaveCount(0);
  await expect(page.locator("[data-bl-carousel]")).toBeVisible();

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

const MOBILE_MATRIX = [
  { name: "360x844", width: 360, height: 844, minGain: 120 },
  { name: "390x844", width: 390, height: 844, minGain: 120 },
  { name: "402x844", width: 402, height: 844, minGain: 120 },
  { name: "S4-874x402", width: 874, height: 402, minGain: 100 },
] as const;

for (const vp of MOBILE_MATRIX) {
  for (const scheme of ["dark", "light"] as const) {
    test(`Matrix ${vp.name} ${scheme}: Touch >= 44px, Kontrast >= 4.5:1, Fokusring, 0 Overflow, keine Überlappung`, async ({ page }) => {
      const { consoleErrors, pageErrors } = await openMobile(page, vp.width, vp.height, scheme, "de");
      const carousel = page.locator("[data-bl-carousel]");
      const grab = page.locator(".bl-g-grab");
      const toggle = page.locator("[data-bl-carousel-toggle]");
      const tabbar = page.locator("[data-k1-tabbar]");
      const attr = page.locator(".leaflet-control-attribution");

      const checkLayout = async (stateLabel: string) => {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${vp.name} ${scheme} (${stateLabel}): horizontaler Overflow ${overflow}px`).toBeLessThanOrEqual(0);

        const gb = (await grab.boundingBox())!;
        const tb = (await toggle.boundingBox())!;
        const tabB = (await tabbar.boundingBox())!;
        const attrB = (await attr.boundingBox())!;
        const carB = (await carousel.boundingBox())!;

        expect(gb.height, `${vp.name} ${scheme} (${stateLabel}): .bl-g-grab Höhe ${gb.height}px < 44px`).toBeGreaterThanOrEqual(44);
        expect(gb.height, `${vp.name} ${scheme} (${stateLabel}): .bl-g-grab mehrzeilig (${gb.height}px)`).toBeLessThanOrEqual(48);
        expect(tb.width, `${vp.name} ${scheme} (${stateLabel}): Toggle Breite ${tb.width}px < 44px`).toBeGreaterThanOrEqual(44);
        expect(tb.height, `${vp.name} ${scheme} (${stateLabel}): Toggle Höhe ${tb.height}px < 44px`).toBeGreaterThanOrEqual(44);
        expect(overlap(gb, tb), `${vp.name} ${scheme} (${stateLabel}): .bl-g-grab und Toggle überlappen`).toBe(false);
        expect(overlap(carB, tabB), `${vp.name} ${scheme} (${stateLabel}): Karussell überlappt Tabbar`).toBe(false);
        expect(overlap(carB, attrB), `${vp.name} ${scheme} (${stateLabel}): Karussell überlappt Attribution`).toBe(false);

        // elementFromPoint Treffbarkeit beider Buttons
        for (const [label, loc] of [["grab", grab], ["toggle", toggle]] as const) {
          const hit = await loc.evaluate((el) => {
            const r = el.getBoundingClientRect();
            const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return Boolean(e && el.contains(e));
          });
          expect(hit, `${vp.name} ${scheme} (${stateLabel}): ${label} verdeckt`).toBe(true);
        }
      };

      const expandedBox = (await carousel.boundingBox())!;
      await checkLayout("ausgeklappt");

      // Kontrast >= 4.5:1 für Toggle und Grab-Pill
      const toggleContrast = await contrast(toggle);
      const grabContrast = await contrast(grab);
      expect(toggleContrast, `${vp.name} ${scheme}: Toggle-Kontrast ${toggleContrast.toFixed(2)} < 4.5`).toBeGreaterThanOrEqual(4.5);
      expect(grabContrast, `${vp.name} ${scheme}: Grab-Kontrast ${grabContrast.toFixed(2)} < 4.5`).toBeGreaterThanOrEqual(4.5);

      // Fokusring sichtbar per Tastatur (Tab bis Toggle oder focus-visible über Keyboard)
      await toggle.focus();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Shift+Tab");
      await expect(toggle).toBeFocused();
      const focusOutline = await toggle.evaluate((el) => {
        const s = getComputedStyle(el);
        return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) || 0 };
      });
      expect(focusOutline.style, `${vp.name} ${scheme}: kein Fokusring`).not.toBe("none");
      expect(focusOutline.width, `${vp.name} ${scheme}: Fokusring-Breite < 2px`).toBeGreaterThanOrEqual(2);

      // Einklappen & erneut prüfen
      await toggle.click();
      await expect(carousel).toHaveAttribute("data-collapsed", "true");
      const collapsedBox = (await carousel.boundingBox())!;
      const gain = Math.round(collapsedBox.y - expandedBox.y);
      console.log(`[MATRIX] ${vp.name} ${scheme}: gain=${gain}px toggleC=${toggleContrast.toFixed(2)} grabC=${grabContrast.toFixed(2)} toggle=${Math.round(collapsedBox.height)}px`);
      expect(gain, `${vp.name} ${scheme}: Höhengewinn ${gain}px < ${vp.minGain}px`).toBeGreaterThanOrEqual(vp.minGain);
      await checkLayout("eingeklappt");

      // S4 Querformat: DetailCard-Regression prüfen (bleibt sauber über Tabbar)
      if (vp.name === "S4-874x402") {
        await toggle.click();
        await page.locator("[data-card]").first().click();
        const detail = page.locator("[data-bl-detail]");
        await expect(detail).toBeVisible();
        const db = (await detail.boundingBox())!;
        const tabB = (await tabbar.boundingBox())!;
        expect(db.y + db.height, `S4 ${scheme}: DetailCard schneidet Tabbar (${Math.round(db.y + db.height)} > ${Math.round(tabB.y)})`).toBeLessThanOrEqual(tabB.y + 1);
      }

      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
    });
  }
}

for (const scheme of ["dark", "light"] as const) {
  test(`Desktop 1280x800 ${scheme}: unverändert, kein mobiles Karussell, 0 Overflow, 0 Errors`, async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
    page.on("pageerror", (e) => pageErrors.push(String(e)));
    await page.emulateMedia({ colorScheme: scheme });
    await page.addInitScript(() => { localStorage.setItem("bl-skip-landing", "1"); });
    await openMap(page, { width: 1280, height: 800, path: PATH });
    await expect(page.locator("[data-bl-carousel]")).toHaveCount(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
}

test("Worst-Case 360px (z=5, vierstellige Stationszahl): einzeilig, 0 Overflow, >= 44px Touch, keine Überlappung", async ({ page }) => {
  const { consoleErrors, pageErrors } = await openMobile(page, 360, 844, "light", "de");
  await openMap(page, { width: 360, height: 844, path: "/?lat=51.1&lng=10.4&z=5&design=teal&konzept=1" });
  const grab = page.locator(".bl-g-grab");
  const toggle = page.locator("[data-bl-carousel-toggle]");
  await expect(grab).toBeVisible();
  await expect(toggle).toBeVisible();
  const text = (await page.locator(".bl-g-grab-text").textContent()) ?? "";
  const gb = (await grab.boundingBox())!;
  const tb = (await toggle.boundingBox())!;
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log(`[WORST-CASE 360px] text="${text.trim()}" grab=${Math.round(gb.width)}x${Math.round(gb.height)} toggle=${Math.round(tb.width)}x${Math.round(tb.height)} overflow=${overflow}px`);
  expect(overflow).toBeLessThanOrEqual(0);
  expect(gb.height).toBeGreaterThanOrEqual(44);
  expect(gb.height).toBeLessThanOrEqual(48);
  expect(tb.width).toBeGreaterThanOrEqual(44);
  expect(tb.height).toBeGreaterThanOrEqual(44);
  expect(overlap(gb, tb)).toBe(false);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
