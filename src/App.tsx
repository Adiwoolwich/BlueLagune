import { useEffect, useMemo, useState } from "react";
import { MapHost } from "./components/map-host";
import {
  MapRoundButtons,
  SearchAndFilters,
  SearchBar,
  StationPanel,
} from "./components/station-panel";
import { SiteFooter } from "./components/site-footer";
import { HomeSeoIntro } from "./components/home-seo-intro";
import { DatenschutzPage, ImpressumPage } from "./components/legal-pages";
import { FeedbackPage } from "./components/feedback-form";
import { DUMP_STATIONS, hasPreciseCoords } from "./lib/stations";
import { allStations, applyFilters, useAppStore } from "./lib/store";
import { inBounds } from "./lib/geo";
import {
  EU_COUNTRIES,
  euCountriesForBounds,
  euCountriesForQuery,
  euCountryForStationId,
  loadEuCountry,
  type EuCountryCode,
} from "./lib/eu-loader";
import { parseUrl } from "./lib/url-state";
import { fetchReports } from "./lib/reports";
import { t, useLang } from "./lib/i18n";
import { cn } from "./lib/utils";
import { installTapHaptic } from "./lib/tap";
import { OfflineNotice } from "./components/offline-panel";
import { BottomSheet } from "./components/BottomSheet";
import { DesignShell, KONZEPT } from "./components/shell/design-shell";
import { ProPage } from "./components/pro-europa";
import { proActive } from "./lib/pro-test";

const SKIP_KEY = "bl-skip-landing";

function useFilteredStations() {
  const query = useAppStore((s) => s.query);
  const filters = useAppStore((s) => s.filters);
  const reports = useAppStore((s) => s.reports);
  const userPos = useAppStore((s) => s.userPos);
  const route = useAppStore((s) => s.route);
  const routePath = useAppStore((s) => s.routePath);
  const corridorKm = useAppStore((s) => s.corridorKm);
  const extraStations = useAppStore((s) => s.extraStations);
  const euStations = useAppStore((s) => s.euStations);
  const serverReports = useAppStore((s) => s.serverReports);
  return useMemo(
    () =>
      applyFilters(allStations(extraStations, euStations), {
        query,
        filters,
        reports,
        serverReports,
        userPos,
        route,
        routePath,
        corridorKm,
      }),
    [query, filters, reports, serverReports, userPos, route, routePath, corridorKm, extraStations, euStations],
  );
}

function Landing({ onDone }: { onDone: (openOffline?: boolean) => void }) {
  const lang = useLang();
  const n = DUMP_STATIONS.length;
  const [visitors, setVisitors] = useState<number | null>(null);
  useEffect(() => {
    fetch("/api/visitors")
      .then((r) => r.json())
      .then((d: { count?: number }) => {
        if (typeof d.count === "number") setVisitors(d.count);
      })
      .catch(() => {});
  }, []);
  function go(persist: boolean, openOffline = false) {
    if (persist) {
      try {
        localStorage.setItem(SKIP_KEY, "1");
      } catch {
        /* ignore */
      }
    }
    onDone(openOffline);
  }
  return (
    <div className="bl-landing relative min-h-dvh overflow-hidden text-fg">
      <div className="bl-landing-glow" aria-hidden />
      <svg className="bl-waves" viewBox="0 0 1440 320" preserveAspectRatio="none" aria-hidden>
        <path
          className="bl-wave-a"
          fill="#2c2c2e"
          fillOpacity="0.22"
          d="M0,192L80,176C160,160 320,128 480,133C640,139 800,181 960,181C1120,181 1280,139 1360,128L1440,117L1440,320L0,320Z"
        />
        <path
          className="bl-wave-b"
          fill="#1c1c1e"
          fillOpacity="0.18"
          d="M0,256L80,245C160,235 320,213 480,208C640,203 800,213 960,218C1120,224 1280,229 1360,232L1440,235L1440,320L0,320Z"
        />
      </svg>
      <div className="relative mx-auto flex min-h-dvh max-w-lg flex-col px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] sm:max-w-xl sm:px-8">
        <header className="flex items-center gap-3">
          <span className="bl-mark">
            <span className="bl-ripple" aria-hidden />
            <svg className="bl-drop-bob" viewBox="0 0 24 32" width="22" height="28" aria-hidden>
              <path
                fill="currentColor"
                d="M12 1.5C12 1.5 3.5 12.2 3.5 19.2a8.5 8.5 0 0 0 17 0C20.5 12.2 12 1.5 12 1.5z"
              />
            </svg>
          </span>
          <div>
            <p className="font-display text-xl leading-none font-semibold sm:text-2xl">Blue Lagune</p>
            <p className="mt-1 text-sm text-muted">{t("landingKicker")}</p>
          </div>
        </header>
        <main className="mt-7 flex flex-1 flex-col sm:mt-12">
          <h1 className="text-[1.55rem] leading-snug font-semibold sm:text-3xl">{t("landingH1")}</h1>
          <p className="mt-3 text-base leading-relaxed text-muted sm:text-lg">{t("landingLead")}</p>
          <div className="mt-4 rounded-xl bg-white/5 px-3.5 py-3 ring-1 ring-white/10">
            <p className="text-sm leading-relaxed text-fg">{t("landingOfflineHint")}</p>
            <button
              type="button"
              onClick={() => go(true, true)}
              className="mt-2 text-sm font-semibold text-primary underline underline-offset-4"
            >
              {t("landingOfflineCta")}
            </button>
          </div>
          <ul className="mt-6 grid grid-cols-3 gap-2 sm:mt-8 sm:gap-3">
            <li className="bl-tile">
              <span className="bl-float text-primary" aria-hidden>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <path d="M12 21s7-6.2 7-11.2A7 7 0 0 0 5 9.8C5 14.8 12 21 12 21z" stroke="currentColor" strokeWidth="1.7" />
                  <circle cx="12" cy="9.8" r="2.2" fill="currentColor" />
                </svg>
              </span>
              <p className="text-[13px] leading-tight font-medium">{t("landingTileFind")}</p>
              <p className="text-[11px] leading-snug text-muted">{t("landingTileFindSub")}</p>
            </li>
            <li className="bl-tile">
              <span className="bl-float bl-float-2 text-primary" aria-hidden>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <path fill="currentColor" d="M12 2C12 2 5 11.2 5 16a7 7 0 0 0 14 0C19 11.2 12 2 12 2z" />
                  <circle className="bl-drip" cx="12" cy="8.2" r="1.35" fill="#04151c" />
                  <ellipse className="bl-icon-ripple" cx="12" cy="20" rx="4.2" ry="1.15" stroke="currentColor" strokeWidth="1.2" />
                </svg>
              </span>
              <p className="text-[13px] leading-tight font-medium">{t("landingTileWater")}</p>
              <p className="text-[11px] leading-snug text-muted">{t("landingTileWaterSub")}</p>
            </li>
            <li className="bl-tile">
              <span className="bl-float bl-float-3 text-primary" aria-hidden>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <path d="M4 16.5V8.8c0-.7.5-1.3 1.2-1.4L12 6l6.8 1.4c.7.1 1.2.7 1.2 1.4v7.7" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                  <path d="M4 16.5c1.6 0 2.2 1.5 4 1.5s2.4-1.5 4-1.5 2.2 1.5 4 1.5 2.4-1.5 4-1.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                </svg>
              </span>
              <p className="text-[13px] leading-tight font-medium">{t("landingTileSave")}</p>
              <p className="text-[11px] leading-snug text-muted">{t("landingTileSaveSub")}</p>
            </li>
          </ul>
          <p className="mt-6 text-center text-sm tabular-nums text-muted">
            {t("landingCount", { n })}
            {visitors != null
              ? ` · ${t("landingVisitors", { n: visitors.toLocaleString(lang === "en" ? "en-GB" : lang === "nl" ? "nl-NL" : "de-DE") })}`
              : ""}
          </p>
          <div className="mt-auto flex flex-col items-center pt-8">
            <button
              type="button"
              onClick={() => go(true)}
              className="bl-cta h-12 w-full max-w-sm rounded-full bg-primary text-base font-semibold text-primary-fg shadow-btn"
            >
              {t("landingCta")}
            </button>
            <p className="mt-3 text-center text-xs text-subtle">{t("landingNext")}</p>
            <button
              type="button"
              onClick={() => go(false)}
              className="mt-2 inline-flex min-h-11 items-center px-4 text-sm font-medium text-primary underline-offset-2 hover:underline" data-bl-landing-once
            >
              {t("landingOnce")}
            </button>
            <HomeSeoIntro variant="visible" />
            <SiteFooter className="mt-6" />
          </div>
        </main>
      </div>
    </div>
  );
}

export function App() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/impressum") return <ImpressumPage />;
  if (path === "/datenschutz") return <DatenschutzPage />;
  if (path === "/feedback") return <FeedbackPage />;
  if (path === "/pro" && proActive()) return <ProPage />;
  return <MapApp />;
}

function MapApp() {
  useLang();
  useEffect(() => installTapHaptic(), []);
  const initial = useMemo(() => parseUrl(), []);
  const [openOffline, setOpenOffline] = useState(false);
  // Tesla-Prinzip: Karte sofort sichtbar. Die Infoseite bleibt über „‹" erreichbar.
  // Konzept 1 (?design=…&konzept=1): Landing wie in main beim ersten Besuch; sonst Karte sofort.
  const [showLanding, setShowLanding] = useState(() => {
    try {
      return Boolean(document.documentElement.dataset.design) && (KONZEPT === "1" || KONZEPT === "a") && localStorage.getItem(SKIP_KEY) !== "1";
    } catch {
      return false;
    }
  });

  const stations = useFilteredStations();
  const panel = useAppStore((s) => s.panel);
  const sheet = useAppStore((s) => s.sheet);
  const setSheet = useAppStore((s) => s.setSheet);
  const [guide, setGuide] = useState(false);
  const routePath = useAppStore((s) => s.routePath);
  const bounds = useAppStore((s) => s.bounds);
  const selectedId = useAppStore((s) => s.selectedId);
  const query = useAppStore((s) => s.query);
  const filters = useAppStore((s) => s.filters);
  const euStations = useAppStore((s) => s.euStations);
  const setEuCountryStations = useAppStore((s) => s.setEuCountryStations);

  useEffect(() => {
    const needed = new Set<EuCountryCode>();
    const filterMap: Record<EuCountryCode, boolean> = {
      fr: filters.countryFr,
      at: filters.countryAt,
      ch: filters.countryCh,
      es: filters.countryEs,
      it: filters.countryIt,
      no: filters.countryNo,
      se: filters.countrySe,
      dk: filters.countryDk,
      be: filters.countryBe,
      pt: filters.countryPt,
      hr: filters.countryHr,
      pl: filters.countryPl,
      cz: filters.countryCz,
    };
    if (bounds) {
      for (const cc of euCountriesForBounds(bounds)) {
        if (filterMap[cc]) needed.add(cc);
      }
    }
    const idCc = euCountryForStationId(selectedId ?? initial.id);
    if (idCc) needed.add(idCc);
    for (const cc of euCountriesForQuery(query)) {
      if (filterMap[cc]) needed.add(cc);
    }
    if (!filters.countryDe && !filters.countryNl) {
      for (const cc of EU_COUNTRIES) {
        if (filterMap[cc]) needed.add(cc);
      }
    }
    let cancelled = false;
    for (const cc of needed) {
      if (euStations[cc]) continue;
      void loadEuCountry(cc).then((list) => {
        if (!cancelled && list.length > 0) setEuCountryStations(cc, list);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [bounds, selectedId, initial.id, query, filters, euStations, setEuCountryStations]);

  const inViewCount = useMemo(() => {
    if (!bounds) return stations.filter(hasPreciseCoords).length;
    return stations.filter((s) => hasPreciseCoords(s) && inBounds(s, bounds)).length;
  }, [stations, bounds]);

  useEffect(() => {
    // Besuche zählt nur der Server beim Seitenabruf; kein Client-Zählaufruf.
    void fetchReports()
      .then((r) => useAppStore.getState().setServerReports(r))
      .catch(() => {});
    void useAppStore.persist.rehydrate();
    const s = useAppStore.getState();
    if (Object.keys(initial.filters).length) s.setFilters(initial.filters);
    if (initial.query) {
      s.setQuery(initial.query);
      s.setFilters({ place: initial.query, ...initial.filters });
    }
    s.setMapView({ lat: initial.lat, lng: initial.lng, zoom: initial.zoom });
    if (initial.id) s.select(initial.id);
  }, [initial]);



  if (showLanding) {
    return (
      <Landing
        onDone={(shouldOpenOffline) => {
          setShowLanding(false);
          setOpenOffline(Boolean(shouldOpenOffline));
        }}
      />
    );
  }

  // Neues Gerüst nur bei ?design=* (Tokens gesetzt); ohne Parameter bleibt alles wie bisher.
  if (typeof document !== "undefined" && document.documentElement.dataset.design) {
    return (
      <>
        <DesignShell stations={stations} initial={initial} inViewCount={inViewCount} offlineOpen={openOffline} onGuide={() => setGuide(true)} onLanding={() => setShowLanding(true)} />
        {guide ? <GuideOverlay onClose={() => setGuide(false)} /> : null}
      </>
    );
  }

  return (
    <div className="relative h-dvh overflow-hidden bg-bg text-fg" data-chrome="map">
      <HomeSeoIntro variant="sr" />

      <main className="absolute inset-0">
        <MapHost stations={stations} initialView={initial} />
        <div className="bl-map-fade" aria-hidden />
        <div
          data-bl-keep-clear
          className="bl-topbar pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center gap-2 px-3 pb-2 pt-[max(0.7rem,env(safe-area-inset-top))]"
        >
          <button
            type="button"
            className="bl-tap pointer-events-auto size-11 shrink-0 rounded-[10px] bg-chrome text-chrome-fg shadow-[var(--shadow-btn)] ring-1 ring-border"
            aria-label={t("back")}
            onClick={() => setShowLanding(true)}
          >
            <span className="text-lg leading-none">‹</span>
          </button>
          <div data-bl-search className="bl-search pointer-events-auto min-w-0 flex-1">
            <SearchBar overlay />
          </div>
          <OfflineNotice />
        </div>
        <div data-bl-rail data-sheet={sheet} className="pointer-events-auto absolute right-3 top-[max(4.5rem,9dvh)] z-30 lg:right-4 lg:top-4">
          <MapRoundButtons offlineOpen={openOffline} />
        </div>
      </main>

      <BottomSheet sheet={sheet} onSnap={setSheet} cycleSteps={panel === "list" ? ["peek", "mid", "full"] : ["mid", "full"]} label={t("sheetResize")}>
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden px-4 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {panel === "list" ? <SearchAndFilters count={inViewCount} compact={sheet === "peek"} /> : null}
          {routePath?.source === "straight" && panel === "list" && sheet !== "peek" ? (
            <p className="shrink-0 rounded-lg bg-stale/10 px-2.5 py-1.5 text-xs text-stale">{t("routeAir")}</p>
          ) : null}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <StationPanel stations={stations} />
          </div>
        </div>
      </BottomSheet>

      {guide ? <GuideOverlay onClose={() => setGuide(false)} /> : null}
    </div>
  );
}

function GuideOverlay({ onClose }: { onClose: () => void }) {
  useLang();
  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-bg p-5">
      <div className="mx-auto w-full max-w-lg overflow-y-auto">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl font-semibold">{t("guideTitle")}</h2>
          <button type="button" onClick={onClose} className="h-11 rounded-xl bg-surface px-3 text-sm ring-1 ring-border">
            {t("close")}
          </button>
        </div>
        <ol className="space-y-3 text-sm leading-relaxed text-muted">
          <li>
            <span className="font-medium text-fg">{t("guide1t")}</span> {t("guide1")}
          </li>
          <li>
            <span className="font-medium text-fg">{t("guide2t")}</span>
          </li>
          <li>
            <span className="font-medium text-fg">{t("guide3t")}</span>
          </li>
          <li>
            <span className="font-medium text-fg">{t("guide4t")}</span>
          </li>
          <li>
            <span className="font-medium text-fg">{t("guide5t")}</span> {t("guide5")}
          </li>
        </ol>
      </div>
      <SiteFooter className="mt-auto px-4 pb-4" />
    </div>
  );
}
