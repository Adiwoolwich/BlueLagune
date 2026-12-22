import { expect, test } from "@playwright/test";
import { openK1 } from "./pro-k1-helpers";

const VIEWPORTS = [
  { name: "mobile-360", width: 360, height: 800 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "mobile-402", width: 402, height: 874 },
  { name: "desktop-1280", width: 1280, height: 800 },
] as const;

const THEMES = ["light", "dark"] as const;
const LANGS = ["de", "en"] as const;

for (const lang of LANGS) {
  for (const theme of THEMES) {
    for (const vp of VIEWPORTS) {
      test(`Impressum (§ 5 DDG): ${lang.toUpperCase()} / ${theme} / ${vp.name}`, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", (e) => errors.push(String(e)));
        await page.emulateMedia({ colorScheme: theme });
        await page.addInitScript((l) => {
          localStorage.setItem("bl-lang", l);
        }, lang);
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto("/impressum");

        const article = page.locator("article");
        await expect(article).toBeVisible();
        await expect(article).toContainText("Adrian Wolf");
        await expect(article).toContainText("Torfwerk Bad Feilnbach 16");
        await expect(article).toContainText("83075 Bad Feilnbach");
        await expect(article).toContainText(lang === "de" ? "Deutschland" : "Germany");
        await expect(article).toContainText("adiwolf86@gmail.com");

        // Keine leere Tel.-Zeile
        const text = await article.innerText();
        expect(text).not.toMatch(/Tel\.:/i);

        // 2. elektronischer Kontaktweg (§ 5 DDG) -> /feedback, Touch-Ziel >= 44 px
        const contactLink = page.locator("[data-bl-imprint-contact-form]");
        await expect(contactLink).toBeVisible();
        await expect(contactLink).toHaveAttribute("href", "/feedback");
        const box = await contactLink.boundingBox();
        expect(box, `Kontaktformular-Link Box (${vp.name})`).not.toBeNull();
        expect(box!.height, `Kontaktformular-Link Höhe (${vp.name}): ${box!.height}px`).toBeGreaterThanOrEqual(43.5);

        // 0 px horizontaler Überlauf & 0 pageerror
        const overflow = await page.evaluate(() => ({
          sw: document.documentElement.scrollWidth,
          cw: document.documentElement.clientWidth,
        }));
        expect(overflow.sw, `Overflow ${vp.name}: scrollWidth=${overflow.sw} > clientWidth=${overflow.cw}`).toBeLessThanOrEqual(overflow.cw);
        expect(errors).toEqual([]);
      });

      test(`Datenschutz (DSGVO & § 25 TDDDG): ${lang.toUpperCase()} / ${theme} / ${vp.name}`, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", (e) => errors.push(String(e)));
        await page.emulateMedia({ colorScheme: theme });
        await page.addInitScript((l) => {
          localStorage.setItem("bl-lang", l);
        }, lang);
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto("/datenschutz");

        // Verantwortlicher
        const ctrl = page.locator("[data-bl-privacy-controller]");
        await expect(ctrl).toBeVisible();
        await expect(ctrl).toContainText("Adrian Wolf");
        await expect(ctrl).toContainText("Torfwerk Bad Feilnbach 16");
        await expect(ctrl).toContainText("83075 Bad Feilnbach");
        await expect(ctrl).toContainText(lang === "de" ? "Deutschland" : "Germany");
        await expect(ctrl).toContainText("adiwolf86@gmail.com");

        // VisitorCounter (Durable Object, § 25 TDDDG, Art. 6 Abs. 1 lit. f, 00:00 UTC)
        const visit = page.locator("[data-bl-privacy-visit]");
        await expect(visit).toContainText("Durable Object");
        await expect(visit).toContainText("SHA-256");
        await expect(visit).toContainText("TDDDG");
        await expect(visit).toContainText("00:00");
        await expect(visit).toContainText("UTC");
        await expect(visit).toContainText(lang === "de" ? "Art. 6 Abs. 1 lit. f DSGVO" : "Art. 6(1)(f) GDPR");

        // Cloudflare (Art. 28 DSGVO/GDPR, DPF, SCC, Server-Logfiles)
        const cf = page.locator("[data-bl-privacy-cloudflare]");
        await expect(cf).toContainText("Cloudflare");
        await expect(cf).toContainText(lang === "de" ? "Art. 28 DSGVO" : "Art. 28 GDPR");
        await expect(cf).toContainText("Data Privacy Framework");
        await expect(cf).toContainText("SCC");

        // Kontaktformular
        await expect(page.locator("#kontaktformular")).toBeVisible();
        const contact = page.locator("[data-bl-privacy-contact]");
        await expect(contact).toContainText(lang === "de" ? "Art. 6 Abs. 1 lit. b" : "Art. 6(1)(b)");
        await expect(contact).toContainText(lang === "de" ? "gelöscht" : "deleted");

        // Betroffenenrechte inkl. BayLDA
        const rights = page.locator("[data-bl-privacy-rights]");
        await expect(rights).toContainText("BayLDA");
        await expect(rights).toContainText(lang === "de" ? "Art. 77 DSGVO" : "Art. 77 GDPR");

        // 0 px Überlauf & 0 pageerror
        const overflow = await page.evaluate(() => ({
          sw: document.documentElement.scrollWidth,
          cw: document.documentElement.clientWidth,
        }));
        expect(overflow.sw, `Overflow ${vp.name}: scrollWidth=${overflow.sw} > clientWidth=${overflow.cw}`).toBeLessThanOrEqual(overflow.cw);
        expect(errors).toEqual([]);
      });
    }
  }
}

for (const lang of LANGS) {
  for (const theme of THEMES) {
    for (const vp of VIEWPORTS) {
      test(`Pro-Tab (§ 5 UWG): ${lang.toUpperCase()} / ${theme} / ${vp.name}`, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", (e) => errors.push(String(e)));
        await page.emulateMedia({ colorScheme: theme });
        await page.addInitScript((l) => {
          localStorage.setItem("bl-lang", l);
        }, lang);
        await openK1(page, { width: vp.width, height: vp.height, q: "eu" });
        await page.locator('[data-k1-tab="pro"]').click();
        const tab = page.locator("[data-k1-pro]");
        await expect(tab).toBeVisible();

        const txt = await tab.innerText();
        expect(txt).not.toMatch(/Geplant\s*[–-]\s*Europa-Karte/i);
        expect(txt).not.toMatch(/Geplant\s*[–-]\s*Frankreich-Karte/i);
        expect(txt).not.toMatch(/Planned\s*[–-]\s*Europe map/i);
        expect(txt).not.toMatch(/Planned\s*[–-]\s*France map/i);

        if (lang === "de") {
          expect(txt).toContain("15 Länder");
          expect(txt).toContain("12.721");
          expect(txt).toContain("Offline-Kartenpakete");
          expect(txt).toContain("Routen-Suche");
          expect(txt).toContain("Favoriten");
        } else {
          expect(txt).toContain("15 countries");
          expect(txt).toContain("12,721");
          expect(txt).toContain("offline map packs");
          expect(txt).toContain("route search");
          expect(txt).toContain("favourites");
        }

        // Kein Kauf-Button, kein Checkout, kein Formular
        expect(txt).not.toMatch(/jetzt kaufen|zahlungspflichtig|checkout|buy now/i);
        await expect(tab.locator("input, form")).toHaveCount(0);

        // CTA Touch-Ziel >= 44 px
        const cta = tab.locator("[data-bl-pro-cta]");
        const ctaBox = await cta.boundingBox();
        expect(ctaBox).not.toBeNull();
        expect(ctaBox!.height).toBeGreaterThanOrEqual(43.5);

        // 0 px Überlauf & 0 pageerror
        const overflow = await page.evaluate(() => ({
          sw: document.documentElement.scrollWidth,
          cw: document.documentElement.clientWidth,
        }));
        expect(overflow.sw, `Overflow ${vp.name}: scrollWidth=${overflow.sw} > clientWidth=${overflow.cw}`).toBeLessThanOrEqual(overflow.cw);
        expect(errors).toEqual([]);
      });
    }
  }
}

test("Impressum -> Kontaktformular (/feedback) End-to-End (DE)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("bl-lang", "de"));
  let posted: unknown = null;
  await page.route("**/api/feedback", async (route) => {
    posted = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });

  await page.goto("/impressum");
  await page.locator("[data-bl-imprint-contact-form]").click();
  await expect(page).toHaveURL(/\/feedback$/);
  await expect(page.locator('a[href="/datenschutz#kontaktformular"]')).toBeVisible();

  await page.locator('input[name="name"]').fill("Max Mustermann");
  await page.locator('input[name="email"]').fill("max@example.com");
  await page.locator('textarea[name="message"]').fill("Testnachricht über den 2. Kontaktweg im Impressum.");
  await page.getByRole("button", { name: "Absenden" }).click();

  await expect(page.locator("main")).toContainText("Danke. Deine Nachricht ist raus.");
  expect(posted).toEqual({
    name: "Max Mustermann",
    email: "max@example.com",
    message: "Testnachricht über den 2. Kontaktweg im Impressum.",
    company: "",
  });
});
