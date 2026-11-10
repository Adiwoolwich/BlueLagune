/**
 * BL-22: www.blue-lagune.com -> 301 auf https://blue-lagune.com, Pfad und Query bleiben erhalten.
 * COP-Muster (cop/app/worker/src/worker.js): ganz am Anfang von fetch, vor jeder anderen Logik,
 * damit www weder den Besuchszähler noch APIs noch Assets erreicht. Body leer.
 */
export const APEX_HOST = "blue-lagune.com";
export const WWW_HOST = "www.blue-lagune.com";

export function wwwRedirect(url: URL): Response | null {
  // URL normalisiert den Host bereits auf Kleinbuchstaben.
  if (url.hostname !== WWW_HOST) return null;
  return new Response(null, {
    status: 301,
    headers: { Location: `https://${APEX_HOST}${url.pathname}${url.search}` },
  });
}
