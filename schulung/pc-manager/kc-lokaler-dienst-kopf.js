// KC PC-Manager – Schreibaufträge an den Manager-Dienst kennzeichnen (KC-SEC-FERNBEFEHL-HERKUNFT, r141, Paket F1)
// VERSION 1.0.0
//
// Der Manager-Dienst (http://127.0.0.1:47392) nimmt Schreibaufträge aus dem Browser nur noch an, wenn sie
//   - von einer Seite dieses PCs kommen (Origin 127.0.0.1 / localhost),
//   - den eigenen Kopf X-KC-Aktion: 1 tragen und
//   - als JSON geschickt werden (Content-Type application/json).
// Vorher genügte ein einfacher Text-POST von JEDER Webseite, die im Browser des Stand-PCs offen war, um z. B. einen
// Löschbefehl an eine Kasse zu schicken (siehe markt-kasse-suite/backend-source/manager-companion/herkunft.js).
// Kopf und JSON erzwingen bei fremden Seiten eine Vorabfrage, und die erlaubt der Dienst nur Seiten dieses PCs.
//
// Diese Datei setzt beides an EINER Stelle für jeden Schreibaufruf des PC-Managers an den Dienst – die vielen
// Aufrufer (Stammdaten, Fernbefehle, Kopplung, Geld-Übergaben, Dienstplan …) bleiben unverändert.
// Lesen (GET) bleibt ohne Kopf: sonst bräuchte jede Abfrage eine zusätzliche Vorabfrage.
// Muss VOR kc-fernmodus.js geladen werden (der Fernmodus nimmt das fetch, das er beim Laden vorfindet).
(function (global) {
  'use strict';
  if (global.KCLokalerDienstKopf) return;
  const DIENST = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\]):(\d+)(\/|$|\?)/i;
  const echtFetch = global.fetch.bind(global);
  // Port des Dienstes: fest 47392, einstellbar wie in kc-kassen-statistik.js (KC_SYNC_LIVE_MONITOR_PORT)
  const dienstPort = () => String(global.KC_SYNC_LIVE_MONITOR_PORT || 47392);

  function kennzeichnen(eingabe, optionen) {
    const url = typeof eingabe === 'string' ? eingabe : (eingabe instanceof URL ? eingabe.href : (eingabe && eingabe.url) || '');
    const m = DIENST.exec(url);
    if (!m || m[2] !== dienstPort()) return [eingabe, optionen];
    const anfrage = eingabe && typeof eingabe === 'object' && !(eingabe instanceof URL) ? eingabe : null;
    const methode = String((optionen && optionen.method) || (anfrage && anfrage.method) || 'GET').toUpperCase();
    if (methode === 'GET' || methode === 'HEAD' || methode === 'OPTIONS') return [eingabe, optionen];
    const koepfe = new Headers((optionen && optionen.headers) || (anfrage && anfrage.headers) || undefined);
    koepfe.set('X-KC-Aktion', '1');
    if (!koepfe.has('Content-Type')) koepfe.set('Content-Type', 'application/json');
    return [eingabe, Object.assign({}, optionen || {}, { headers: koepfe })];
  }

  global.fetch = function (eingabe, optionen) { return echtFetch(...kennzeichnen(eingabe, optionen)); };
  global.KCLokalerDienstKopf = { version: '1.0.0', kennzeichnen };
})(typeof window !== 'undefined' ? window : globalThis);
