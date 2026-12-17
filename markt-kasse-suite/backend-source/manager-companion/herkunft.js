'use strict';
/* KC-SEC-ZENTRAL-HERKUNFT: Darf eine Browser-Herkunft (Origin-Kopf) Antworten des lokalen Dienstes lesen?
   Erlaubt: keine Herkunft (kein Browser bzw. gleiche Seite), "null" (PC-Manager per Doppelklick als Datei geoeffnet)
   und Seiten von diesem PC selbst (http/https, 127.0.0.1 / localhost / [::1], beliebiger Port).
   Alles andere - jede Webseite aus dem Internet oder dem Stand-Netz - ist fremd. */
function lokal(origin) {
  if (origin === undefined || origin === null || origin === '' || origin === 'null') return true;
  if (typeof origin !== 'string' || origin.length > 200) return false;
  let o; try { o = new URL(origin); } catch (_) { return false; }
  if (o.origin !== origin) return false; // kein Pfad, keine Zugangsdaten, keine Zusaetze
  return ['http:', 'https:'].includes(o.protocol) && ['127.0.0.1', 'localhost', '[::1]'].includes(o.hostname);
}
module.exports = { lokal };
