import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { LEGAL, hasCompleteImprint } from "../src/lib/legal";
import { PRO_TEXT } from "../src/lib/pro-texts";
import { de, en } from "../src/lib/i18n";
import { extraDe, extraEn } from "../src/lib/i18n-extra";

describe("BlueLagune 30-Tage-Test Recht: Impressum (§ 5 DDG)", () => {
  it("enthält vollständige Betreiberdaten ohne Telefonnummer", () => {
    expect(hasCompleteImprint()).toBe(true);
    expect(LEGAL.operatorName).toBe("Adrian Wolf");
    expect(LEGAL.street).toBe("Torfwerk Bad Feilnbach 16");
    expect(LEGAL.zip).toBe("83075");
    expect(LEGAL.city).toBe("Bad Feilnbach");
    expect(LEGAL.country).toBe("Deutschland");
    expect(LEGAL.email).toBe("adiwolf86@gmail.com");
    expect(LEGAL.phone).toBe("");
    expect(LEGAL.contactFormPath).toBe("/feedback");
  });

  it("rendert im Impressum keine leere Tel.-Zeile und verlinkt das echte Kontaktformular", () => {
    const src = readFileSync("src/components/legal-pages.tsx", "utf8");
    expect(src).toContain("LEGAL.contactFormPath");
    expect(src).not.toMatch(/Tel\.:\s*\{LEGAL\.phone\}/);
  });
});

describe("BlueLagune 30-Tage-Test Recht: Pro-Text (§ 5 UWG, DE & EN)", () => {
  it("streicht 'Geplant – Europa-Karte' und 'Planned – Europe map' vollständig", () => {
    const joinedDe = [
      PRO_TEXT.de.headline.europa,
      PRO_TEXT.de.headline.frankreich,
      ...PRO_TEXT.de.benefits.europa,
      ...PRO_TEXT.de.benefits.frankreich,
      PRO_TEXT.de.honest,
      ...PRO_TEXT.de.faq.flat(),
    ].join(" ");
    const joinedEn = [
      PRO_TEXT.en.headline.europa,
      PRO_TEXT.en.headline.frankreich,
      ...PRO_TEXT.en.benefits.europa,
      ...PRO_TEXT.en.benefits.frankreich,
      PRO_TEXT.en.honest,
      ...PRO_TEXT.en.faq.flat(),
    ].join(" ");

    expect(joinedDe).not.toMatch(/Geplant\s*[–-]\s*Europa-Karte/i);
    expect(joinedDe).not.toMatch(/Geplant\s*[–-]\s*Frankreich-Karte/i);
    expect(joinedEn).not.toMatch(/Planned\s*[–-]\s*Europe map/i);
    expect(joinedEn).not.toMatch(/Planned\s*[–-]\s*France map/i);

    expect(joinedDe).toContain("15 Länder");
    expect(joinedDe).toContain("12.721");
    expect(joinedDe).toMatch(/Offline-Kartenpakete/i);
    expect(joinedDe).toMatch(/Routen-Suche/i);
    expect(joinedDe).toMatch(/Favoriten/i);

    expect(joinedEn).toContain("15 countries");
    expect(joinedEn).toContain("12,721");
    expect(joinedEn).toMatch(/offline map packs/i);
    expect(joinedEn).toMatch(/route search/i);
    expect(joinedEn).toMatch(/favourites/i);
  });
});

describe("BlueLagune 30-Tage-Test Recht: Datenschutzerklärung (DSGVO & § 25 TDDDG, DE & EN)", () => {
  it("enthält VisitorCounter-Abschnitt inkl. Durable Object, § 25 TDDDG, Art. 6 Abs. 1 lit. f und UTC-Verfall", () => {
    expect(extraDe.privacyVisitP).toContain("Durable Object");
    expect(extraDe.privacyVisitP).toContain("TDDDG");
    expect(extraDe.privacyVisitP).toContain("Art. 6 Abs. 1 lit. f DSGVO");
    expect(extraDe.privacyVisitP).toContain("00:00");
    expect(extraDe.privacyVisitP).toContain("UTC");

    expect(extraEn.privacyVisitP).toContain("Durable Object");
    expect(extraEn.privacyVisitP).toContain("TDDDG");
    expect(extraEn.privacyVisitP).toContain("Art. 6(1)(f) GDPR");
    expect(extraEn.privacyVisitP).toContain("00:00 UTC");
  });

  it("enthält Cloudflare-Abschnitt mit Art. 28 DSGVO / DPA, DPF/SCC und Server-Logfiles", () => {
    expect(de.privacyHostP).toContain("Cloudflare");
    expect(de.privacyHostP).toContain("Art. 28 DSGVO");
    expect(de.privacyHostP).toContain("Data Privacy Framework");
    expect(de.privacyHostP).toMatch(/Standardvertragsklauseln|SCC/);
    expect(de.privacyHostP).toMatch(/Server-Logfiles|Logfiles/i);

    expect(en.privacyHostP).toContain("Cloudflare");
    expect(en.privacyHostP).toContain("Art. 28 GDPR");
    expect(en.privacyHostP).toContain("Data Privacy Framework");
    expect(en.privacyHostP).toMatch(/Standard Contractual Clauses|SCC/);
    expect(en.privacyHostP).toMatch(/server log/i);
  });

  it("enthält Kontaktformular-Abschnitt (Art. 6 Abs. 1 lit. b/f, Löschung) und BayLDA-Beschwerderecht", () => {
    expect(extraDe.privacyContactP).toContain("Art. 6 Abs. 1 lit. b");
    expect(extraDe.privacyContactP).toContain("Art. 6 Abs. 1 lit. f");
    expect(extraDe.privacyContactP).toMatch(/gelöscht|Löschung/i);

    expect(extraEn.privacyContactP).toContain("Art. 6(1)(b)");
    expect(extraEn.privacyContactP).toContain("Art. 6(1)(f)");
    expect(extraEn.privacyContactP).toMatch(/deleted|erased/i);

    expect(de.privacyRightsP).toContain("BayLDA");
    expect(de.privacyRightsP).toContain("Art. 77 DSGVO");
    expect(en.privacyRightsP).toContain("BayLDA");
    expect(en.privacyRightsP).toContain("Art. 77 GDPR");
  });
});
