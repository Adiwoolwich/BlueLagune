import { expect, test, type Locator, type Page } from "@playwright/test";
import { openMap } from "./helpers";

test.use({ locale: "de-DE" });

const PATH = "/?lat=50.94&lng=6.96&z=11&design=teal&konzept=1";

function overlap(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) {
  return !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
}

async function contrast(l: Locator) {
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
    let n: Element | null = el;
    let bg = [255, 255, 255, 0];
    while (n) {
      const c = rgb(getComputedStyle(n).backgroundColor);
      if (c[3]! > 200) {
        bg = c;
        break;
      }
      n = n.parentElement;
    }
    if (bg[3]! <= 200) bg = rgb(getComputedStyle(document.body).backgroundColor);
    const a = lum(rgb(getComputedStyle(el).color));
    const b = lum(bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
}

async function openK1Matrix(page: Page, width: number, scheme: "dark" | "light") {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  page.on("pageerror", (e) => pageErrors.push(String(e)));
  await page.emulateMedia({ colorScheme: scheme });
  await page.addInitScript(() => { localStorage.setItem("bl-skip-landing", "1"); localStorage.setItem("bl-sat-preview", "yes"); });
  const height = width >= 1024 ? 800 : 844;
  await openMap(page, { width, height, path: PATH });
  await expect(page.locator("[data-k1-tabbar]")).toBeVisible();
  return { consoleErrors, pageErrors };
}

for (const width of [360, 390, 402, 874, 1280] as const) {
  for (const scheme of ["dark", "light"] as const) {
    test(`Matrix ${width}px ${scheme}: BL-19/20/21/15, 0px Overflow, Escape & Fokus-Restore, 0 Errors`, async ({ page }) => {
      const { consoleErrors, pageErrors } = await openK1Matrix(page, width, scheme);

      // BL-21: Pro-Chip weg, Pro-Tab bleibt
      await expect(page.locator("[data-k1-pro-chip]")).toHaveCount(0);
      await expect(page.locator('[data-k1-tab="pro"]')).toBeVisible();

      // BL-15: Feedback-Button sichtbar, >= 44px, Kontrast >= 4.5:1, keine Überlappung
      const fb = page.locator("[data-k1-feedback-btn]");
      await expect(fb).toBeVisible();
      await expect(fb).toHaveAttribute("href", "/feedback");
      const fbb = (await fb.boundingBox())!;
      expect(fbb.height, `Feedback height @ ${width}`).toBeGreaterThanOrEqual(43.5);
      expect(fbb.x + fbb.width, `Feedback right edge @ ${width}`).toBeLessThanOrEqual(width + 0.5);
      expect(await contrast(fb), `Feedback contrast @ ${width} ${scheme}`).toBeGreaterThanOrEqual(4.5);

      for (const sel of [".k1-top button", "[data-k1-tabbar]", ".leaflet-control-attribution"]) {
        for (const el of await page.locator(sel).all()) {
          const b = await el.boundingBox();
          if (b && (await el.isVisible())) {
            expect(overlap(fbb, b), `Feedback überlappt ${sel} @ ${width}`).toBe(false);
          }
        }
      }

      // BL-19/BL-20: Ebenen-Popover genau 2 Ebenen (Straßenkarte + Satellit), kein Klarheit
      const layersBtn = page.locator("[data-bl-layers]");
      await layersBtn.click();
      await expect(page.locator("[data-k1-layers]")).toBeVisible();
      const tiles = page.locator("[data-k1-layers] [data-k1-layer]");
      await expect(tiles).toHaveCount(2);
      await expect(tiles.nth(0)).toContainText("Straßenkarte");
      await expect(tiles.nth(1)).toContainText("Satellit");
      await expect(page.locator("[data-k1-placeholder]")).toHaveCount(0);
      await expect(page.locator("[data-k1-clarity-note]")).toHaveCount(0);
      await expect(page.locator("[data-k1-layers] button", { hasText: "Klarheit" })).toHaveCount(0);

      // Escape schließt Popover & stellt Fokus auf [data-bl-layers] wieder her
      await page.keyboard.press("Escape");
      await expect(page.locator("[data-k1-layers]")).toHaveCount(0);
      await expect(layersBtn).toBeFocused();

      // 0 px horizontaler Overflow
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

      // 0 Console / Page Errors
      expect(consoleErrors, `Console errors @ ${width} ${scheme}`).toEqual([]);
      expect(pageErrors, `Page errors @ ${width} ${scheme}`).toEqual([]);
    });
  }
}

test("BL-18: Eigener Standort wird als klares Wohnmobil-Symbol gerendert (station-map.tsx)", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 50.94, longitude: 6.96 });
  await openK1Matrix(page, 390, "dark");

  await page.locator(".k1-tool-locate button").click();
  const camper = page.locator('[data-bl-user-camper="1"]');
  await expect(camper).toBeVisible({ timeout: 5000 });
  const svg = camper.locator('[data-bl-camper-svg="1"]');
  await expect(svg).toBeVisible();
  await expect(svg).toHaveAttribute("aria-label", "Eigener Standort (Wohnmobil)");
  const box = (await camper.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(40);
  expect(box.height).toBeGreaterThanOrEqual(40);
});

test("BL-13: Web-Manifest & Apple-Touch-Icon liefern HTTP 200 mit gültigen PNGs", async ({ request, page }) => {
  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", "/apple-touch-icon.png");

  const mfRes = await request.get("/manifest.webmanifest");
  expect(mfRes.status()).toBe(200);
  const mf = await mfRes.json();
  expect(mf.short_name).toBe("Blue Lagune");
  expect(mf.icons.length).toBeGreaterThanOrEqual(2);

  for (const url of ["/apple-touch-icon.png", "/icon-192.png", "/icon-512.png", "/favicon-32.png"]) {
    const res = await request.get(url);
    expect(res.status(), url).toBe(200);
    const body = await res.body();
    expect(body[0]).toBe(0x89);
    expect(body[1]).toBe(0x50);
    expect(body[2]).toBe(0x4e);
    expect(body[3]).toBe(0x47);
  }
});
