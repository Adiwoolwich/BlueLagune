/** Texte für den unverbindlichen 30-Tage-Interessentest (DE & EN, § 5 UWG konform).
 * Alle 15 Länder / 12.721 Stationen sind live und dauerhaft kostenlos; Pro Europa ist eine ehrliche Vorschau auf optionale Zusatz-Werkzeuge. */
type T = {
  chip: string; detail: string; headline: { europa: string; frankreich: string };
  benefits: { europa: string[]; frankreich: string[] };
  price: string; preview: string; honest: string; cta: string; thanks: string; until: string; close: string;
  faq: [string, string][];
};
const de: T = {
  chip: "Pro Europa · Vorschau",
  detail: "Zusatz-Werkzeuge für diese Route? → Pro Europa",
  headline: {
    europa: "Optionales Werkzeug-Paket für deine Europa-Tour.",
    frankreich: "Mehr Komfort auf jeder Camper-Route in Europa.",
  },
  benefits: {
    europa: [
      "✅ Alle 15 Länder (12.721 Stationen) sind bereits live und bleiben dauerhaft kostenlos.",
      "📦 Geplant – Offline-Kartenpakete: Regionen vor der Fahrt speichern und ohne Mobilfunk nutzen.",
      "🛣️ Geplant – Routen-Suche & Favoriten: Entsorgungsstationen entlang deiner Strecke finden und Favoriten verwalten.",
      "🔔 Geplant – Live-Status-Push: Warnung, wenn eine Station auf deiner Route als defekt, geschlossen oder kostenpflichtig gemeldet wird.",
    ],
    frankreich: [
      "✅ Alle 15 Länder (12.721 Stationen, inkl. Frankreich) sind bereits live und bleiben dauerhaft kostenlos.",
      "📦 Geplant – Offline-Kartenpakete: Regionen vor der Fahrt speichern und ohne Mobilfunk nutzen.",
      "🛣️ Geplant – Routen-Suche & Favoriten: Entsorgungsstationen entlang deiner Strecke finden und Favoriten verwalten.",
      "🔔 Geplant – Live-Status-Push: Warnung, wenn eine Station auf deiner Route als defekt, geschlossen oder kostenpflichtig gemeldet wird.",
    ],
  },
  price: "9,99 € pro Jahr inkl. MwSt.",
  preview: "Vorschau – noch nicht erhältlich, nichts wird berechnet",
  honest:
    "Pro Europa ist ein geplantes optionales Werkzeug-Paket und noch nicht erhältlich. Alle 15 Länder (12.721 Stationen), Suche, Details und Defektmeldungen bleiben dauerhaft kostenlos. Wir prüfen gerade, ob genug Camper die Zusatz-Werkzeuge wollen – heute wird nichts berechnet, und du gehst keine Verpflichtung ein.",
  cta: "Interesse zeigen",
  thanks: "Danke! Wir zählen nur anonym mit, wie viele Interesse haben – nichts über dich.",
  until: "Test läuft bis {date}.",
  close: "Schließen",
  faq: [
    ["Kostet das jetzt etwas?", "Nein. Es gibt noch keine Zahlung und kein Konto."],
    ["Bleibt BlueLagune kostenlos?", "Ja. Alle 15 Länder (12.721 Stationen), Karte, Suche, Details und Melden bleiben dauerhaft kostenlos."],
    ["Wann kommt Pro?", "Das hängt von diesem Test ab. Ein Datum gibt es noch nicht."],
    [
      "Welche Länder sind dabei?",
      "Alle 15 Länder (Deutschland, Niederlande und 13 weitere europäische Länder mit 12.721 Stationen) sind bereits live und gratis. Pro Europa umfasst nur optionale Zusatz-Werkzeuge wie Offline-Kartenpakete, Routen-Suche und Favoriten.",
    ],
    ["Was speichert ihr?", "Nur anonyme Tagessummen, nichts Persönliches."],
  ],
};
const en: T = {
  chip: "Pro Europa · Preview",
  detail: "Extra tools for this route? → Pro Europa",
  headline: {
    europa: "Optional toolkit for your Europe trip.",
    frankreich: "Extra tools for every camper route across Europe.",
  },
  benefits: {
    europa: [
      "✅ All 15 countries (12,721 stations) are already live and stay free permanently.",
      "📦 Planned – offline map packs: save regions before your trip and use them without mobile data.",
      "🛣️ Planned – route search & favourites: find dump stations along your route and manage favourites.",
      "🔔 Planned – live status push: alerts when a station on your route is reported broken, closed or paid.",
    ],
    frankreich: [
      "✅ All 15 countries (12,721 stations, incl. France) are already live and stay free permanently.",
      "📦 Planned – offline map packs: save regions before your trip and use them without mobile data.",
      "🛣️ Planned – route search & favourites: find dump stations along your route and manage favourites.",
      "🔔 Planned – live status push: alerts when a station on your route is reported broken, closed or paid.",
    ],
  },
  price: "€9.99 per year incl. VAT",
  preview: "Preview – not yet available, nothing will be charged",
  honest:
    "Pro Europa is a planned optional toolkit and is not available yet. All 15 countries (12,721 stations), search, details and reports stay free permanently. We're checking whether enough campers want these extra tools – nothing is charged today and you make no commitment.",
  cta: "Show interest",
  thanks: "Thanks! We only count anonymously how many people are interested – nothing about you.",
  until: "Test runs until {date}.",
  close: "Close",
  faq: [
    ["Does this cost anything now?", "No. There is no payment and no account yet."],
    ["Will BlueLagune stay free?", "Yes. All 15 countries (12,721 stations), map, search, details and reports stay free permanently."],
    ["When is Pro coming?", "That depends on this test. There is no date yet."],
    [
      "Which countries are included?",
      "All 15 countries (Germany, the Netherlands and 13 more European countries with 12,721 stations) are already live and free. Pro Europa only covers optional extra tools such as offline map packs, route search and favourites.",
    ],
    ["What do you store?", "Only anonymous daily totals, nothing personal."],
  ],
};
// User-Entscheid 30.10. 12:42: Pro Europa nur Deutsch und Englisch; NL-Nutzer sehen Englisch.
export const PRO_TEXT = { de, en };
export function proText(lang: string): T {
  return lang === "de" ? de : en;
}
