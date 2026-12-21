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

/* KC-SEC-FERNBEFEHL-HERKUNFT (r141, Paket F1): Tor fuer den ganzen lokalen Kanal 47392 (Stammdaten, Fernbefehle,
   Kopplung, Datenschluessel, Geld, Verkaeufe, Live-Monitor).
   Befund: Fast jede Route spiegelte den Origin-Kopf ungeprueft zurueck und las den Koerper per JSON.parse, egal welcher
   Content-Type. Ein einfacher text/plain-POST von JEDER Webseite, die im Browser des Stand-PCs offen war, genuegte, z. B.
   {"registerId":"KASSE-01","command":"datenbank_leeren"} an /remote-command/queue. Die Loopback-Pruefung hilft dagegen
   nicht: der Browser laeuft ja auf demselben PC. Lesend bekam jede Webseite die Verkaeufe (/verkaeufe-abholen).
   Jetzt (Vorbild /geraete/neustart):
     - Browser-Aufrufe (mit Origin-Kopf) nur von Seiten dieses PCs: http(s)://127.0.0.1 | localhost | [::1], beliebiger
       Port. "null" (Datei, Sandbox-Rahmen) gilt hier als fremd: der PC-Manager wird immer ueber http://127.0.0.1:<port>
       geoeffnet (run-manager-service.js), und eine fremde Seite kann sich ueber einen Sandbox-Rahmen als "null" ausgeben.
     - Schreiben aus dem Browser (POST/PUT/PATCH/DELETE) nur mit eigenem Kopf X-KC-Aktion: 1 UND Content-Type
       application/json. Beides erzwingt bei fremden Seiten eine Vorabfrage, und die bekommen nur Seiten dieses PCs erlaubt.
     - Aufrufe OHNE Origin-Kopf kommen nicht aus einem Browser (der schickt ihn bei POST und bei WebSocket immer mit):
       Stand-Bruecke, Starter, Tests auf diesem PC. Fuer sie bleibt alles wie bisher (der Kanal lauscht nur auf 127.0.0.1).
   Ausgenommen sind Wege mit eigener, schon freigegebener Pruefung: /health (bewusst offen, nur Kennung und Uhrzeit),
   /zentral/* (KC-SEC-ZENTRAL-HERKUNFT) und /geraete/neustart-harmlos (nur ohne Origin). */
function amPc(origin) {
  return typeof origin === 'string' && origin !== '' && origin !== 'null' && lokal(origin);
}

const LOOPBACK = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];
const SCHREIBEND = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const ERLAUBTE_KOEPFE = 'Content-Type, X-KC-Aktion, Authorization';

function eigenePruefung(pfad) {
  return pfad === '/health' || pfad.startsWith('/zentral/') || pfad === '/geraete/neustart-harmlos';
}

// Ergebnis: { ok: true } oder { ok: false, status, fehler }
function tor(req, pfad) {
  if (eigenePruefung(pfad)) return { ok: true };
  if (!LOOPBACK.includes((req.socket && req.socket.remoteAddress) || '')) return { ok: false, status: 403, fehler: 'loopback_only' };
  const origin = req.headers.origin;
  if (origin === undefined) return { ok: true };
  if (!amPc(origin)) return { ok: false, status: 403, fehler: 'fremde_herkunft' };
  if (SCHREIBEND.has(req.method)) {
    if (req.headers['x-kc-aktion'] !== '1') return { ok: false, status: 403, fehler: 'kopf_fehlt' };
    if (!/^application\/json\s*(;|$)/i.test(String(req.headers['content-type'] || '').trim())) return { ok: false, status: 415, fehler: 'nur_json' };
  }
  return { ok: true };
}

// Vorabfrage (OPTIONS) einer Seite dieses PCs an EINER Stelle beantworten, damit jede Route dieselben Koepfe erlaubt.
function vorabfrage(req, res) {
  const origin = req.headers.origin;
  if (amPc(origin)) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', ERLAUBTE_KOEPFE);
  res.setHeader('Access-Control-Max-Age', '600');
  res.writeHead(204); res.end();
}

// WebSocket /live-monitor: ein Browser schickt beim Verbindungsaufbau immer seinen Origin mit.
function upgradeErlaubt(req) {
  if (!LOOPBACK.includes((req.socket && req.socket.remoteAddress) || '')) return false;
  const origin = req.headers.origin;
  return origin === undefined || amPc(origin);
}

module.exports = { lokal, amPc, tor, vorabfrage, upgradeErlaubt, ERLAUBTE_KOEPFE };
