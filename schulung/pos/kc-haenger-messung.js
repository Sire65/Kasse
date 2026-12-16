// KC-KASSE-HAENGER-MESSUNG (13.12.2026) · build 1.1.0
// 1.1.0 (15.12.2026, KC-KASSE-WECHSEL-MESSUNG): dazu g / gMax = Wechsel der Warengruppe (Anzahl, längster in ms).
//
// Wunsch Hansi: „Merkst du, ob die Kassen bei der Bearbeitung am Stand Hänger haben? – Messung einbauen, aber vorsichtig,
// nix kaputtmachen.“ Bisher sah man zu Hause nur die Antwortzeit des Lebenszeichens (Netz), nicht, ob der Bildschirm der
// Kasse selbst stockt oder ein Bon lange zum Speichern braucht.
//
// Was gemessen wird (nur auf dem Tablet, nur Zahlen – keine Bons, Beträge, Artikel oder Namen):
//   h / hMax  Hänger: der Bildschirm reagierte länger als 1 Sekunde nicht (ein Zeitgeber, der alle 250 ms laufen soll,
//             kam deutlich zu spät). Bei dunklem Bildschirm/Standby wird nicht gemessen; Lücken über 30 s gelten als
//             angehaltener Browser (Standby, Tab im Hintergrund) und zählen nicht.
//   b / bMax  Bons: wie lange das Speichern eines Bons dauerte (vom Antippen „bezahlt“ bis fertig gespeichert). Erkannt an
//             der vorhandenen Markierung „sale-in-progress“ am <body> (app.js setzt sie bei jedem Bon und nimmt sie im
//             finally wieder weg) – app.js selbst wird NICHT verändert.
//   g / gMax  Warengruppe gewechselt (KC-KASSE-WECHSEL-MESSUNG, Wunsch Hansi 15.12.2026: Mitglieder sagten, der Wechsel
//             habe manchmal länger gedauert): vom Antippen eines Gruppenknopfs (#categories) bis die neue Artikelfläche
//             gezeichnet ist. Nur zuhörend (Klick in der Einfangphase, nichts wird angehalten oder verändert); der Knopf
//             der schon gewählten Gruppe zählt nicht. Welche Gruppe es war, wird NICHT festgehalten.
// Weitergabe: kc-sync-live-event.js holt die Zahlen mit KCHaengerMessung.nimm() und hängt sie an das ohnehin laufende
// Lebenszeichen (tempo). Der Mini-PC fasst sie je 5-Minuten-Fenster zusammen (kassen-statistik.js), die Stand-Brücke
// bringt sie nach Hause. Kein eigener Netzverkehr, keine neue Ereignisart (taucht nirgends als Verkauf auf).
//
// Vorsicht: alles in try/catch, kein Warten, keine Änderung an Buchung oder Oberfläche. Fällt die Messung aus, läuft die
// Kasse genau wie vorher; das Lebenszeichen geht dann ohne „tempo“ (= unbekannt, nie „0 Hänger“).
(function (global) {
  'use strict';
  if (global.KCHaengerMessung) return;
  var TAKT_MS = 250, HAENGER_AB_MS = 1000, PAUSE_AB_MS = 30000, BON_HOECHSTENS_MS = 120000, GRUPPE_HOECHSTENS_MS = 120000;
  var doc = global.document;
  var jetzt = function () { return (global.performance && typeof global.performance.now === 'function') ? global.performance.now() : Date.now(); };
  var werte = { h: 0, hMax: 0, b: 0, bMax: 0, g: 0, gMax: 0 };
  var aktiv = false, letzter = null, bonStart = null;

  function sichtbar() { try { return !(doc && doc.hidden); } catch (e) { return true; } }

  function takt() {
    try {
      var t = jetzt();
      if (letzter !== null && sichtbar()) {
        var verspaetung = t - letzter - TAKT_MS;
        if (verspaetung > HAENGER_AB_MS && t - letzter < PAUSE_AB_MS) {
          werte.h++;
          if (verspaetung > werte.hMax) werte.hMax = Math.round(verspaetung);
        }
      }
      letzter = sichtbar() ? t : null;
    } catch (e) { /* Messung ist nachrangig */ }
  }

  function bonBeobachten() {
    try {
      if (!doc || !doc.body || typeof global.MutationObserver !== 'function') return;
      var war = doc.body.classList.contains('sale-in-progress');
      new global.MutationObserver(function () {
        try {
          var ist = doc.body.classList.contains('sale-in-progress');
          if (ist && !war) bonStart = jetzt();
          else if (!ist && war && bonStart !== null) {
            var d = jetzt() - bonStart;
            bonStart = null;
            if (d >= 0 && d <= BON_HOECHSTENS_MS) { werte.b++; if (d > werte.bMax) werte.bMax = Math.round(d); }
          }
          war = ist;
        } catch (e) { /* nachrangig */ }
      }).observe(doc.body, { attributes: true, attributeFilter: ['class'] });
    } catch (e) { /* nachrangig */ }
  }

  // KC-KASSE-WECHSEL-MESSUNG: Knopf einer Warengruppe (direkt in #categories), auch wenn das Symbol darin getroffen wurde.
  function gruppenKnopf(ziel) {
    var n = ziel, i = 0;
    while (n && i < 6) {
      if (n.tagName === 'BUTTON' && n.parentNode && n.parentNode.id === 'categories') return n;
      n = n.parentNode; i++;
    }
    return null;
  }

  function gruppeGetippt(e) {
    try {
      var knopf = gruppenKnopf(e && e.target);
      if (!knopf || !sichtbar()) return;
      if (knopf.classList && knopf.classList.contains('active')) return;
      var t0 = jetzt();
      // Zeitpunkt des Antippens, falls der Browser ihn auf derselben Uhr liefert (zählt die Wartezeit vor der Bearbeitung mit).
      var ts = e.timeStamp;
      if (typeof ts === 'number' && ts > 0 && ts <= t0 && t0 - ts < GRUPPE_HOECHSTENS_MS) t0 = ts;
      var fertig = function () {
        try {
          if (!sichtbar()) return;
          var d = jetzt() - t0;
          if (d >= 0 && d <= GRUPPE_HOECHSTENS_MS) { werte.g++; if (d > werte.gMax) werte.gMax = Math.round(d); }
        } catch (e2) { /* nachrangig */ }
      };
      // Erst nach dem Neuzeichnen messen: Bildaufbau abwarten, dann einen Schritt später (dann ist gezeichnet).
      if (typeof global.requestAnimationFrame === 'function') global.requestAnimationFrame(function () { global.setTimeout(fertig, 0); });
      else global.setTimeout(fertig, 0);
    } catch (e1) { /* nachrangig */ }
  }

  function gruppeBeobachten() {
    try { if (doc && doc.addEventListener) doc.addEventListener('click', gruppeGetippt, true); } catch (e) { /* nachrangig */ }
  }

  function starten() {
    if (aktiv) return;
    aktiv = true;
    try {
      global.setInterval(takt, TAKT_MS);
      // Nach dem Aufwachen (Bildschirm wieder an) neu anfangen - die Schlafzeit ist kein Hänger.
      if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', function () { letzter = null; });
      if (global.addEventListener) global.addEventListener('pageshow', function () { letzter = null; });
    } catch (e) { aktiv = false; }
    bonBeobachten();
    gruppeBeobachten();
  }

  // Für das Lebenszeichen: Zahlen seit dem letzten Abholen, danach zurück auf null.
  function nimm() {
    if (!aktiv) return null;
    var r = { h: werte.h, hMax: werte.h ? werte.hMax : null, b: werte.b, bMax: werte.b ? werte.bMax : null, g: werte.g, gMax: werte.g ? werte.gMax : null };
    werte = { h: 0, hMax: 0, b: 0, bMax: 0, g: 0, gMax: 0 };
    return r;
  }

  global.KCHaengerMessung = { version: '1.1.0', nimm: nimm, _takt: takt, _werte: function () { return werte; } };
  if (doc && doc.body) starten();
  else if (doc && doc.addEventListener) doc.addEventListener('DOMContentLoaded', starten);
})(typeof window !== 'undefined' ? window : globalThis);
