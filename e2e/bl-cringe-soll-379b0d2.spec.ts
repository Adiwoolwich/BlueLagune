import { expect, test, type Page } from "@playwright/test";
import { openMap } from "./helpers";

// Cringe 379b0d2 SOLL-A/B, KANN-C + App-Icon Variante 3. Safe-Area per CDP (Chromium-Safe-Area, kein echtes iOS).
test.use({ locale: "de-DE" });
const PATH = "/?lat=50.94&lng=6.96&z=11&design=teal&konzept=1";
type Box = { x: number; y: number; width: number; height: number };
const overlap = (a: Box, b: Box) => !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
const S4 = { top: 0, left: 62, bottom: 20, right: 62 };

async function open(page: Page, w: number, h: number, insets?: typeof S4) {
  if (insets) { const cdp = await page.context().newCDPSession(page); await cdp.send("Emulation.setSafeAreaInsetsOverride" as never, { insets } as never); }
  await page.addInitScript(() => { localStorage.setItem("bl-skip-landing", "1"); localStorage.setItem("bl-sat-preview", "yes"); });
  await openMap(page, { width: w, height: h, path: PATH, scheme: "dark" });
  await expect(page.locator("[data-k1-tabbar]")).toBeVisible();
  await page.context().setOffline(true);
  await expect(page.locator("[data-bl-offline-note]")).toBeVisible();
  await page.waitForTimeout(300);
}
const box = async (page: Page, sel: string) => (await page.locator(sel).first().boundingBox())!;

for (const name of ["Q874", "S4"] as const) {
  test("SOLL-A/B " + name + ": Querformat mit Offline-Banner – Feedback & Werkzeuge unter dem Banner, offenes Ebenen-Menü ohne Verschiebung/Verdeckung", async ({ page }) => {
    await open(page, 874, 402, name === "S4" ? S4 : undefined);
    const note = await box(page, "[data-bl-offline-note]");
    const fb = await box(page, "[data-k1-feedback-btn]");
    const tools = await box(page, ".k1-tools");
    expect(overlap(fb, note), name + ": Feedback " + JSON.stringify(fb) + " überlappt Offline-Banner " + JSON.stringify(note)).toBe(false);
    expect(overlap(tools, note), name + ": Werkzeugleiste " + JSON.stringify(tools) + " überlappt Offline-Banner " + JSON.stringify(note)).toBe(false);
    const tab = await box(page, "[data-k1-tabbar]");
    const toolBtns = page.locator(".k1-tools > button, .k1-tool-locate button");
    const before = await toolBtns.evaluateAll((els) => els.map((e) => JSON.stringify(e.getBoundingClientRect())));
    const lb = page.locator("[data-bl-layers]");
    await lb.click();
    const menu = page.locator("[data-k1-layers]");
    await expect(menu).toBeVisible();
    await page.waitForTimeout(400);
    const after = await toolBtns.evaluateAll((els) => els.map((e) => JSON.stringify(e.getBoundingClientRect())));
    expect(after, name + ": Werkzeug-Buttons verschieben sich beim Öffnen des Ebenen-Menüs").toEqual(before);
    for (const s of after) { const b = JSON.parse(s) as Box; expect(b.y + b.height, name + ": Werkzeug-Button unten " + (b.y + b.height) + " reicht in Tabbar (" + tab.y + ")").toBeLessThanOrEqual(tab.y); }
    const mb = (await menu.boundingBox())!;
    const fb2 = await box(page, "[data-k1-feedback-btn]");
    expect(overlap(mb, fb2), name + ": Ebenen-Menü " + JSON.stringify(mb) + " verdeckt Feedback " + JSON.stringify(fb2)).toBe(false);
    expect(overlap(mb, tab), name + ": Ebenen-Menü überlappt Tabbar").toBe(false);
    expect(overlap(mb, note), name + ": Ebenen-Menü überlappt Offline-Banner").toBe(false);
    for (const el of await page.locator(".leaflet-control-attribution").all()) { const b = await el.boundingBox(); if (b && (await el.isVisible())) expect(overlap(mb, b), name + ": Menü über Attribution").toBe(false); }
    expect(mb.y).toBeGreaterThanOrEqual(0);
    expect(mb.x, name + ": Menü links in Safe-Area").toBeGreaterThanOrEqual(name === "S4" ? 62 : 0);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(lb).toBeFocused();
  });
}

test("KANN-C Desktop 1280×800: Offline-Banner rechts neben der Seitenleiste, nicht unter der Tab-Leiste", async ({ page }) => {
  await open(page, 1280, 800);
  const note = await box(page, "[data-bl-offline-note]");
  const tab = await box(page, "[data-k1-tabbar]");
  const fb = await box(page, "[data-k1-feedback-btn]");
  expect(overlap(note, tab), "Desktop: Offline-Banner " + JSON.stringify(note) + " unter Tab-Leiste " + JSON.stringify(tab)).toBe(false);
  expect(note.x, "Desktop: Banner muss rechts der Seitenleiste (x >= 400) stehen").toBeGreaterThanOrEqual(400);
  expect(overlap(note, fb), "Desktop: Banner überlappt Feedback").toBe(false);
  expect(note.x + note.width).toBeLessThanOrEqual(1280);
});

test("App-Icon Variante 3: HTTP 200 und exakte PNG-Maße", async ({ request }) => {
  for (const [url, px] of [["/icon-512.png", 512], ["/icon-192.png", 192], ["/apple-touch-icon.png", 180], ["/favicon-32.png", 32]] as const) {
    const res = await request.get(url);
    expect(res.status(), url).toBe(200);
    const b = await res.body();
    expect(b.subarray(0, 4).toString("hex"), url + " ist kein PNG").toBe("89504e47");
    expect([b.readUInt32BE(16), b.readUInt32BE(20)], url + " Maße").toEqual([px, px]);
    expect(res.headers()["content-length"] ?? String(b.length)).toBe(String(b.length));
  }
});
