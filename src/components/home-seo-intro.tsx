import { t, useLang } from "@/lib/i18n";

/**
 * Kompakter SEO-Info- und Erklärtext für die Startseite (BL-4 Basis).
 * - variant="sr": semantischer, barrierefreier Landmark-Text in den Vollbild-Kartenansichten (0 px Verdrängung).
 * - variant="visible": kompakter Info-Block auf der Start-/Landing-Seite (360/390/402 px & Desktop ohne Überlauf).
 */
export const HOME_SEO_COPY = {
  heading: "Wohnmobil-Entsorgungsstationen in Deutschland & den Niederlanden",
  lead: "Blue Lagune bündelt geprüfte Ver- und Entsorgungsstationen (V+E) für Chemietoiletten, Kassettentoiletten, Grauwasser und Frischwasser in ganz Deutschland und den Niederlanden.",
  detail: "Suche kostenlos nach Stadt, Postleitzahl oder Umkreis entlang deiner Route – inklusive Filter für kostenlose Stationen, Frischwasser und 24/7-Zugang, ganz ohne Anmeldung.",
} as const;

export function HomeSeoIntro({ variant }: { variant: "visible" | "sr" }) {
  useLang();
  if (variant === "sr") {
    return (
      <section className="sr-only" data-bl-home-seo="sr">
        <h1>{t("srTitle")}</h1>
        <p>{t("srLead")}</p>
        <p>{HOME_SEO_COPY.lead}</p>
        <p>{HOME_SEO_COPY.detail}</p>
      </section>
    );
  }
  return (
    <section
      aria-labelledby="bl-home-seo-heading"
      data-bl-home-seo="visible"
      className="mt-5 w-full rounded-xl bg-white/5 px-3.5 py-3 text-left ring-1 ring-white/10"
    >
      <h2 id="bl-home-seo-heading" className="text-[13px] leading-snug font-semibold text-fg">
        {HOME_SEO_COPY.heading}
      </h2>
      <p className="mt-1.5 text-xs leading-relaxed text-muted">{HOME_SEO_COPY.lead}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">{HOME_SEO_COPY.detail}</p>
    </section>
  );
}
