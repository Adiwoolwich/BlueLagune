import { useSyncExternalStore } from "react";
import { ESRI_API_KEY, SAT_SOURCES, satTileUrl } from "./sat-source";

/**
 * Satelliten-Vorschau (2×2 Kacheln) für Stationskarten.
 * - SAT_PREVIEW: abschaltbar per VITE_SAT_PREVIEW=0.
 * - Mock-Pflicht: solange VITE_SAT_MOCK nicht ausdrücklich "0" ist, werden NUR lokale Platzhalter (/mock-sat/) geladen.
 * - Echt (später): Esri World Imagery aus SAT_SOURCES, Key kommt ausschließlich aus der Umgebung (ESRI_API_KEY → __ESRI_API_KEY__).
 * - Einwilligung siehe unten; Laden erst danach, lazy nur für sichtbare Karten (IntersectionObserver).
 * - Nur normaler Browser-Memory-/HTTP-Cache: leichter Client-Prefetch nur für unmittelbare Nachbar-Cards nach Einwilligung; kein Server-/SW-/Offline-/Storage-Cache (SW überspringt /mock-sat/ und Esri-Hosts).
 */
const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
export const SAT_PREVIEW: boolean = env.VITE_SAT_PREVIEW !== "0";
export const SAT_PREVIEW_MOCK: boolean = env.VITE_SAT_MOCK !== "0";
export const SAT_PREVIEW_ZOOM = 17;
/** Fallback-Bildquelle (Lex-QS 30.10.: Fallback nach Lex-Nachtrag); echt dynamisch aus copyrightText wie bei der Karte. */
export const SAT_PREVIEW_ATTRIBUTION = "Esri, Vantor, Earthstar Geographics, and the GIS User Community";
export const SAT_PREVIEW_POWERED = "Powered by Esri";

/** Metadaten-URL aus der Kachel-Vorlage in sat-source.ts (dort unverändert). */
const previewMetaUrl = (key: string) => `${SAT_SOURCES["esri-imagery"].url.split("/tile/")[0]}?f=json&token=${encodeURIComponent(key)}`;
/** copyrightText aus den Service-Metadaten; jeder Fehler → Fallback. Kein Cookie, kein Referrer, kein Cache. */
export async function fetchPreviewCopyright(
  key: string,
  fetchFn: (u: string, init?: RequestInit) => Promise<Response> = (u, i) => fetch(u, i),
): Promise<string> {
  if (!key) return SAT_PREVIEW_ATTRIBUTION;
  try {
    const r = await fetchFn(previewMetaUrl(key), { credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer" });
    if (!r.ok) return SAT_PREVIEW_ATTRIBUTION;
    const j = (await r.json()) as { copyrightText?: unknown };
    const t = typeof j.copyrightText === "string" ? j.copyrightText.trim() : "";
    return t ? t.slice(0, 300) : SAT_PREVIEW_ATTRIBUTION;
  } catch {
    return SAT_PREVIEW_ATTRIBUTION;
  }
}
let previewSources = SAT_PREVIEW_ATTRIBUTION;
let previewLoading = false;
const srcSubs = new Set<() => void>();
/** Bildquellen der Vorschau: Mock/ohne Key → Fallback; echt erst nach Einwilligung einmal laden (Aufruf nur aus sichtbarer Vorschau). */
export function useSatPreviewSources(live: boolean): string {
  const v = useSyncExternalStore((f) => (srcSubs.add(f), () => srcSubs.delete(f)), () => previewSources, () => previewSources);
  if (live && !SAT_PREVIEW_MOCK && ESRI_API_KEY && !previewLoading) {
    previewLoading = true;
    void fetchPreviewCopyright(ESRI_API_KEY).then((t) => { previewSources = t; srcSubs.forEach((f) => f()); });
  }
  return v;
}

export type PreviewTile = { x: number; y: number; z: number; left: number; top: number; url: string | null };
export type PreviewGrid = { tiles: PreviewTile[]; offX: number; offY: number };

export function worldPx(lat: number, lng: number, z: number) {
  const n = 256 * 2 ** z;
  const s = Math.sin((Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180);
  return { x: ((lng + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
}

/** Kachel-URL: Mock → lokaler Platzhalter; echt → Esri-Vorlage mit Key aus der Umgebung, ohne Key null (→ Vektor-Miniatur). */
export function previewTileUrl(z: number, x: number, y: number, opts: { mock?: boolean; key?: string } = {}): string | null {
  const mock = opts.mock ?? SAT_PREVIEW_MOCK;
  if (mock) return `/mock-sat/mock-${(x & 1) + (y & 1) * 2}.svg`;
  const tpl = satTileUrl(SAT_SOURCES["esri-imagery"], opts.key ?? ESRI_API_KEY);
  if (!tpl) return null;
  return tpl.replace("{z}", String(z)).replace("{y}", String(y)).replace("{x}", String(x));
}

/** 2×2-Raster, das die Station enthält; offX/offY = Lage der Station im 512×512-Raster (128…384). */
export function previewGrid(lat: number, lng: number, z = SAT_PREVIEW_ZOOM, opts?: { mock?: boolean; key?: string }): PreviewGrid {
  const p = worldPx(lat, lng, z);
  const tx0 = Math.floor(p.x / 256 - 0.5);
  const ty0 = Math.floor(p.y / 256 - 0.5);
  const tiles: PreviewTile[] = [];
  for (let dy = 0; dy < 2; dy++)
    for (let dx = 0; dx < 2; dx++)
      tiles.push({ x: tx0 + dx, y: ty0 + dy, z, left: dx * 256, top: dy * 256, url: previewTileUrl(z, tx0 + dx, ty0 + dy, opts) });
  return { tiles, offX: p.x - tx0 * 256, offY: p.y - ty0 * 256 };
}

/* Einwilligung (Lex, 30.10.2026): einmalige Abfrage mit [Erlauben]/[Nicht jetzt], nichts vorausgewählt.
 * Erlauben → localStorage „yes“. Nicht jetzt → nur sessionStorage-Sperre (nächste Sitzung oder Klick auf den Platzhalter fragt erneut).
 * Widerruf unter „Datenschutz“ → „Satellitenvorschau“. Dasselbe Gate gilt für die Satellitenansicht der Karte (sat-source.ts unverändert). */
export const SAT_CONSENT_KEY = "bl-sat-preview";
export const SAT_LATER_KEY = "bl-sat-preview-later";
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const ls = (): Store | null => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };
const ss = (): Store | null => { try { return typeof sessionStorage === "undefined" ? null : sessionStorage; } catch { return null; } };

type State = { allowed: boolean; later: boolean; open: boolean };
let state: State = { allowed: false, later: false, open: false };
let pending: (() => void) | null = null;
const subs = new Set<() => void>();
function emit(next: Partial<State>) {
  state = { ...state, ...next };
  subs.forEach((f) => f());
}
/** Zustand aus dem Gerätespeicher lesen (beim Start und in Tests). */
export function loadSatConsent() {
  state = { allowed: ls()?.getItem(SAT_CONSENT_KEY) === "yes", later: ss()?.getItem(SAT_LATER_KEY) === "1", open: false };
  subs.forEach((f) => f());
}
loadSatConsent();

/** Darf überhaupt etwas von Esri (bzw. im Mock vom Platzhalter) geladen werden? */
export const satAllowed = () => state.allowed;
/** Soll die Abfrage gerade sichtbar sein? */
export const satAskVisible = () => !state.allowed && (state.open || !state.later);

export function allowSat() {
  try { ls()?.setItem(SAT_CONSENT_KEY, "yes"); } catch { /* nur Sitzung */ }
  emit({ allowed: true, open: false });
  const p = pending;
  pending = null;
  p?.();
}
export function notNowSat() {
  try { ss()?.setItem(SAT_LATER_KEY, "1"); } catch { /* ignorieren */ }
  pending = null;
  emit({ later: true, open: false });
}
/** Widerruf (Menü „Datenschutz“ → „Satellitenvorschau“): danach wird nichts mehr geladen. */
export function revokeSat() {
  resetSatPrefetch();
  try { ls()?.removeItem(SAT_CONSENT_KEY); ss()?.setItem(SAT_LATER_KEY, "1"); } catch { /* ignorieren */ }
  emit({ allowed: false, later: true, open: false });
}
/** Abfrage erneut öffnen (Klick auf Platzhalter oder Satellit-Ebene); onAllow läuft nach „Erlauben“. */
export function askSat(onAllow?: () => void) {
  if (state.allowed) return void onAllow?.();
  pending = onAllow ?? null;
  emit({ open: true });
}
/** Gate vor der Satellitenansicht der Karte. */
export function withSatConsent(action: () => void) {
  askSat(action);
}
export function useSatConsent(): State {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => state,
    () => state,
  );
}

/** Nur DE/EN (User 30.10.2026 12:42: Niederländisch raus); nl fällt auf EN zurück. */
type L2 = { de: string; en: string };
export const l2 = (v: L2, lang: string) => (lang === "de" ? v.de : v.en);
export const SAT_ASK: { q: L2; body: L2; allow: L2; notNow: L2 } = {
  q: {"de": "Satellitenvorschau anzeigen?", "en": "Show satellite previews?"},
  body: {"de": "Die Vorschaubilder auf den Stationskarten lädt dein Browser direkt von Esri (Environmental Systems Research Institute, Inc., USA). Dabei wird deine IP-Adresse an Esri in die USA übertragen. Zweck: Anzeige der Satellitenbilder sowie Abrechnung und Missbrauchsschutz bei Esri. Deine Wahl speichern wir nur auf deinem Gerät. Du kannst sie jederzeit unter „Datenschutz“ → „Satellitenvorschau“ widerrufen.", "en": "Your browser loads the preview images on the station cards directly from Esri (Environmental Systems Research Institute, Inc., USA). This transmits your IP address to Esri in the USA. Purpose: displaying the satellite images, plus billing and abuse protection at Esri. We store your choice only on your device. You can withdraw it at any time under \"Privacy\" → \"Satellite preview\"."},
  allow: {"de": "Erlauben", "en": "Allow"},
  notNow: {"de": "Nicht jetzt", "en": "Not now"},
};

/* Client-Prefetch für unmittelbare Nachbar-Cards im Karussell (BL-16).
 * Streng Esri-AGB-konform: ausschließlich im Browser-Memory per new Image() nach Einwilligung,
 * kein Service-Worker-, localStorage-, IndexedDB- oder Server-Cache. */
const PREFETCH_MAX_TRACKED = 128;
const prefetchedUrls = new Set<string>();

export function resetSatPrefetch(): void {
  prefetchedUrls.clear();
}

export function neighborStations<T>(list: readonly T[], activeIndex: number): T[] {
  if (!Number.isInteger(activeIndex) || activeIndex < 0 || activeIndex >= list.length) return [];
  const out: T[] = [];
  if (activeIndex > 0) out.push(list[activeIndex - 1]);
  if (activeIndex + 1 < list.length) out.push(list[activeIndex + 1]);
  return out;
}

export function collectNeighborTileUrls(
  stations: readonly { lat: number; lng: number }[],
  activeIndex: number,
  opts?: { mock?: boolean; key?: string },
): string[] {
  const neighbors = neighborStations(stations, activeIndex);
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const s of neighbors) {
    const grid = previewGrid(s.lat, s.lng, SAT_PREVIEW_ZOOM, opts);
    for (const tile of grid.tiles) {
      if (tile.url && !seen.has(tile.url)) {
        seen.add(tile.url);
        urls.push(tile.url);
      }
    }
  }
  return urls;
}

function defaultLoadImage(url: string): void {
  if (typeof Image === "undefined") return;
  const img = new Image();
  img.referrerPolicy = "no-referrer";
  img.decoding = "async";
  img.src = url;
}

export function prefetchSatUrls(
  urls: readonly string[],
  opts?: { loadImage?: (url: string) => void; maxPerBatch?: number },
): string[] {
  if (!SAT_PREVIEW || !satAllowed()) return [];
  const loader = opts?.loadImage ?? defaultLoadImage;
  const limit = opts?.maxPerBatch ?? 8;
  const started: string[] = [];
  for (const url of urls) {
    if (started.length >= limit) break;
    if (!url || prefetchedUrls.has(url)) continue;
    if (prefetchedUrls.size >= PREFETCH_MAX_TRACKED) {
      const oldest = prefetchedUrls.values().next().value;
      if (typeof oldest === "string") prefetchedUrls.delete(oldest);
    }
    prefetchedUrls.add(url);
    loader(url);
    started.push(url);
  }
  return started;
}
