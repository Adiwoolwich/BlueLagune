/** Pflichtangaben nach § 5 DDG (vollständig gepflegt für den 30-Tage-Test). */
export const LEGAL = {
  siteName: "Blue Lagune",
  siteUrl: "https://blue-lagune.com",
  operatorName: "Adrian Wolf",
  street: "Torfwerk Bad Feilnbach 16",
  zip: "83075",
  city: "Bad Feilnbach",
  country: "Deutschland",
  countryEn: "Germany",
  email: "adiwolf86@gmail.com",
  /** Bewusst leer: keine private Telefonnummer öffentlich; keine leere Tel.-Zeile rendern. */
  phone: "",
  /** Zweiter schneller elektronischer Kontaktweg (§ 5 Abs. 1 Nr. 2 DDG): echtes Kontaktformular -> POST /api/feedback (Cloudflare Email Routing). */
  contactFormPath: "/feedback",
} as const;

export function legalCountry(lang: string): string {
  return lang === "de" ? LEGAL.country : LEGAL.countryEn;
}

export function hasCompleteImprint(): boolean {
  return Boolean(LEGAL.operatorName && LEGAL.street && LEGAL.zip && LEGAL.city && LEGAL.email);
}
