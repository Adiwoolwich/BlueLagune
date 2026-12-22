import { expect, test, type Page } from "@playwright/test";
import { openMap } from "./helpers";
import { NOT_FOUND_HTML } from "../worker/http";

// Cringe 7ae495c SOLL-1/2/3: Safe-Area Feedback-Button, 404-Scroll-Überhang, Ebenen-Button im Querformat.
// Safe-Area über CDP Emulation.setSafeAreaInsetsOverride (Chromium-Safe-Area, kein echtes iOS).
test.use({ locale: "de-DE" });
const PATH = "/?lat=50.94&lng=6.96&z=11&design=teal&konzept=1";
type Box = { x: number; y: number; width: number; height: number };
const overlap = (a: Box, b: Box) => !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);

async function insets(page: Page, i: { top: number; left: number; bottom: number; right: number }) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride" as never, { insets: i } as never);
  const probe = await page.evaluate(() => {
    const d = document.createElement("div");
    d.style.cssText = "position:fixed;padding-top:env(safe-area-inset-top);padding-left:env(safe-area-inset-left)";
    document.body.appendChild(d);
    const s = getComputedStyle(d); const r = [parseFloat(s.paddingTop), parseFloat(s.paddingLeft)]; d.remove(); return r;
  });
  expect(probe, "CDP-Safe-Area-Override wirkt nicht").toEqual([i.top, i.left]);
}

async function open(page: Page, w: number, h: number) {
  await page.addInitScript(() => { localStorage.setItem("bl-skip-landing", "1"); localStorage.setItem("bl-sat-preview", "yes"); });
  await openMap(page, { width: w, height: h, path: PATH, scheme: "dark" });
  await expect(page.locator("[data-k1-tabbar]")).toBeVisible();
}

const PROFILES = {
  S2: { w: 402, h: 874, i: { top: 62, left: 0, bottom: 34, right: 0 } },
  S3: { w: 402, h: 812, i: { top: 62, left: 0, bottom: 34, right: 0 } },
  S4: { w: 874, h: 402, i: { top: 0, left: 62, bottom: 20, right: 62 } },
} as const;

for (const name of ["S2", "S3"] as const) {
  test("SOLL-1 " + name + ": Feedback-Button überlappt Offline-Hinweis nicht (insetTop 62)", async ({ page, context }) => {
    const p = PROFILES[name];
    await open(page, p.w, p.h);
    await insets(page, p.i);
    await context.setOffline(true);
    const note = page.locator(".k1-top [data-bl-offline-note]");
    await expect(note).toBeVisible();
    await page.waitForTimeout(300);
    const fb = (await page.locator("[data-k1-feedback-btn]").boundingBox())!;
    const nb = (await note.boundingBox())!;
    expect(overlap(fb, nb), name + ": Feedback " + JSON.stringify(fb) + " überlappt Offline-Hinweis " + JSON.stringify(nb) + " – top muss env(safe-area-inset-top) und Hinweis-Unterkante beachten").toBe(false);
    for (const el of await page.locator(".k1-top button").all()) {
      const b = await el.boundingBox();
      if (b && (await el.isVisible())) expect(overlap(fb, b), name + ": Feedback überlappt Kopfleiste").toBe(false);
    }
    await context.setOffline(false);
  });
}

for (const name of ["Q874", "S4"] as const) {
  test("SOLL-1/3 " + name + ": Querformat 874×402 – Feedback frei von Card-Vorschaubild/Safe-Area, Ebenen-Button im Viewport, Escape & Fokus-Restore", async ({ page }) => {
    const p = name === "S4" ? PROFILES.S4 : { w: 874, h: 402, i: { top: 0, left: 0, bottom: 0, right: 0 } };
    await open(page, p.w, p.h);
    await insets(page, p.i);
    await page.waitForTimeout(300);
    const fbl = page.locator("[data-k1-feedback-btn]");
    await expect(fbl).toBeVisible();
    const fb = (await fbl.boundingBox())!;
    expect(fb.x, name + ": Feedback x=" + fb.x + " < insetLeft " + p.i.left).toBeGreaterThanOrEqual(p.i.left);
    expect(fb.y, name + ": Feedback y=" + fb.y).toBeGreaterThanOrEqual(p.i.top);
    expect(fb.y + fb.height, name + ": Feedback unten " + (fb.y + fb.height)).toBeLessThanOrEqual(p.h);
    for (const sel of [".bl-g-card", ".bl-g-card-satimg", "[data-k1-tabbar]", ".k1-top button", "[data-bl-fab] button"]) {
      for (const el of await page.locator(sel).all()) {
        const b = await el.boundingBox();
        if (b && b.width > 0 && (await el.isVisible())) expect(overlap(fb, b), name + ": Feedback " + JSON.stringify(fb) + " überlappt " + sel + " " + JSON.stringify(b)).toBe(false);
      }
    }
    const lb = page.locator("[data-bl-layers]");
    const b = (await lb.boundingBox())!;
    expect(b.y, name + ": Ebenen-Button y=" + b.y + " außerhalb (Soll >= 0)").toBeGreaterThanOrEqual(0);
    expect(b.y + b.height, name + ": Ebenen-Button unten " + (b.y + b.height) + " > " + p.h).toBeLessThanOrEqual(p.h);
    expect(b.x + b.width, name + ": Ebenen-Button rechts in Safe-Area").toBeLessThanOrEqual(p.w - p.i.right);
    await lb.click();
    const menu = page.locator("[data-k1-layers]");
    await expect(menu).toBeVisible();
    const mb = (await menu.boundingBox())!;
    expect(mb.y, name + ": Ebenen-Menü oben y=" + mb.y).toBeGreaterThanOrEqual(0);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(lb).toBeFocused();
  });
}

for (const [w, h] of [[360, 800], [390, 844], [402, 874], [874, 402], [1280, 800]] as const) {
  test("SOLL-2 404-Seite " + w + "×" + h + ": kein vertikaler Scroll-Überhang", async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(NOT_FOUND_HTML);
    const m = await page.evaluate(() => { window.scrollTo(0, 9999); return { sh: document.documentElement.scrollHeight, ih: window.innerHeight, sy: window.scrollY, sw: document.documentElement.scrollWidth, iw: window.innerWidth }; });
    expect(m.sh, "404 @" + w + "×" + h + ": scrollHeight " + m.sh + " > innerHeight " + m.ih + " (body braucht box-sizing: border-box)").toBeLessThanOrEqual(m.ih);
    expect(m.sy).toBe(0);
    expect(m.sw).toBeLessThanOrEqual(m.iw);
    const btn = (await page.locator("a", { hasText: "Zurück zur Karte" }).boundingBox())!;
    console.log("404-Knopf @" + w + "x" + h + ": " + btn.height + " px");
    expect(btn.height, "404-Knopf @" + w + "×" + h + ": Höhe " + btn.height + " < 44 px").toBeGreaterThanOrEqual(44);
  });
}
