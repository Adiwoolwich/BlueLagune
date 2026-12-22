import { expect, test, type Page } from "@playwright/test";
import { openMap } from "./helpers";

// Cringe d1b9a43 SOLL-1: Querformat – Offline-Banner komplett rechts neben der Stations-Card, 0 Überlappung.
test.use({ locale: "de-DE" });
const PATH = "/?lat=50.94&lng=6.96&z=11&design=teal&konzept=1";
type Box = { x: number; y: number; width: number; height: number };
const overlap = (a: Box, b: Box) => !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
const S4 = { top: 0, left: 62, bottom: 20, right: 62 };

async function visibleBoxes(page: Page, sel: string) {
  const out: Box[] = [];
  for (const el of await page.locator(sel).all()) { const b = await el.boundingBox(); if (b && b.width > 0 && (await el.isVisible())) out.push(b); }
  return out;
}

for (const name of ["Q874", "S4"] as const) {
  test("SOLL-1 d1b9a43 " + name + ": Offline-Banner rechts neben Stations-Card, lesbar, 0 Überlappung (auch mit offenem Ebenen-Menü)", async ({ page }) => {
    const ins = name === "S4" ? S4 : { top: 0, left: 0, bottom: 0, right: 0 };
    if (name === "S4") { const cdp = await page.context().newCDPSession(page); await cdp.send("Emulation.setSafeAreaInsetsOverride" as never, { insets: ins } as never); }
    await page.addInitScript(() => { localStorage.setItem("bl-skip-landing", "1"); localStorage.setItem("bl-sat-preview", "yes"); });
    await openMap(page, { width: 874, height: 402, path: PATH, scheme: "dark" });
    await page.context().setOffline(true);
    const noteL = page.locator("[data-bl-offline-note]");
    await expect(noteL).toBeVisible();
    await expect(page.locator(".bl-g-card").first()).toBeVisible();
    await page.waitForTimeout(400);
    const note = (await noteL.boundingBox())!;
    const cards = await visibleBoxes(page, ".bl-g-card");
    const cardRight = Math.max(...cards.filter((c) => c.x < 874 / 2).map((c) => c.x + c.width));
    expect(note.x, name + ": Banner links " + note.x + " muss rechts der Card (" + cardRight + ") liegen").toBeGreaterThanOrEqual(cardRight);
    expect(note.x + note.width, name + ": Banner rechts über Viewport/Safe-Area").toBeLessThanOrEqual(874 - ins.right);
    expect(note.y).toBeGreaterThanOrEqual(0);
    // Text tatsächlich sichtbar: elementFromPoint an Textmitte trifft den Banner
    const hit = await noteL.evaluate((n) => { const s = n.querySelector("span")!.getBoundingClientRect(); const pts = [0.1, 0.5, 0.9].map((f) => document.elementFromPoint(s.left + s.width * f, s.top + s.height / 2)); return pts.map((p) => (!!p && n.contains(p)) || (p ? p.tagName + "." + String(p.className).slice(0, 40) : "null")); });
    expect(hit, name + ": Bannertext verdeckt (elementFromPoint)").toEqual([true, true, true]);
    // Cringe df82524: Griff-Pille „1 Station“ liegt obenauf, nicht unter .k1-search-main
    const grab = page.locator(".bl-g-grab").first();
    await expect(grab).toBeVisible();
    const grabHit = await grab.evaluate((g) => { const r = g.getBoundingClientRect(); return [0.2, 0.5, 0.8].map((f) => { const e = document.elementFromPoint(r.left + r.width * f, r.top + r.height / 2); return (!!e && g.contains(e)) || (e ? e.tagName + "." + String(e.className).slice(0, 40) : "null"); }); });
    expect(grabHit, name + ": Griff-Pille .bl-g-grab verdeckt (elementFromPoint)").toEqual([true, true, true]);
    const check = async (label: string) => {
      for (const sel of [".bl-g-card", "[data-k1-feedback-btn]", ".k1-tools > button", ".k1-tool-locate button", "[data-k1-layers]", "[data-k1-tabbar]", ".leaflet-control-attribution"]) {
        for (const b of await visibleBoxes(page, sel)) expect(overlap(note, b), name + " " + label + ": Banner " + JSON.stringify(note) + " überlappt " + sel + " " + JSON.stringify(b)).toBe(false);
      }
    };
    await check("zu");
    const lb = page.locator("[data-bl-layers]");
    await lb.click();
    await expect(page.locator("[data-k1-layers]")).toBeVisible();
    await page.waitForTimeout(300);
    await check("Menü offen");
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-k1-layers]")).toHaveCount(0);
    await expect(lb).toBeFocused();
  });
}
