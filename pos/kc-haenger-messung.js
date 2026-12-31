// KC-KASSE-HAENGER-MESSUNG (13.12.2026) · build 1.2.0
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
//             der schon gewählten Gruppe zählt nicht. g / gMax nennen die Gruppe nicht (siehe aber w ab 1.2.0).
// Weitergabe: kc-sync-live-event.js holt die Zahlen mit KCHaengerMessung.nimm() und hängt sie an das ohnehin laufende
// Lebenszeichen (tempo). Der Mini-PC fasst sie je 5-Minuten-Fenster zusammen (kassen-statistik.js), die Stand-Brücke
// bringt sie nach Hause. Kein eigener Netzverkehr, keine neue Ereignisart (taucht nirgends als Verkauf auf).
//
// 1.2.0 (31.12.2026, KC-PCM-WECHSEL-ANALYSE, Wunsch Hansi: „zeige auch, warum der Wechsel gerade lange dauert“ – „aber an der
// laufenden Kasse nichts verändern, nichts blockieren“): zusätzlich w = die einzelnen Wechsel, zerlegt in
//   Warten (Antippen bis die Kasse dran ist) → Rechnen → Zeichnen → Bilder (bis alle Artikelbilder da sind),
//   dazu der Name der Warengruppe (Freigabe Hansi 31.12.2026), die Zahl der Kacheln und was kurz davor war
//   (bon = Bon wurde gespeichert, wach = Bildschirm ging an, start = Seite neu geladen).
//   Weiterhin nur zuhörend: kein eigener Netzverkehr, kein zusätzlicher Zeitgeber im Takt, nichts wartet darauf.
//   g / gMax bleiben genau wie bisher (ohne Bilder), damit alte und neue Werte vergleichbar sind.
//   Größe: höchstens 12 Wechsel und 1800 Zeichen je Lebenszeichen (der Mini-PC nimmt je Meldung 4 KB an, mehr würde er
//   verwerfen). Weil das Lebenszeichen bei schlechtem WLAN verloren gehen kann – und gerade dann sind die Werte wichtig –,
//   reist jeder Wechsel bis zu 5 Minuten lang mehrfach mit; der Mini-PC erkennt ihn an der Zeit und zählt ihn einmal.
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
  // KC-PCM-WECHSEL-ANALYSE: einzelne Wechsel, bis sie sicher angekommen sind.
  var EINZELN_JE_MELDUNG = 12, EINZELN_ZEICHEN = 1800, EINZELN_GEMERKT = 40, EINZELN_ALTER_MS = 300000, EINZELN_SENDUNGEN = 8;
  var BILDER_HOECHSTENS_MS = 30000, BON_NACHLAUF_MS = 1500, WACH_MS = 10000, START_MS = 20000;
  var einzeln = [], offen = null, bonEnde = null, wachSeit = null, geladenUm = jetzt();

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
            bonStart = null; bonEnde = jetzt();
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
      var genau = einzelnAnfang(knopf, t0);
      var fertig = function () {
        try {
          if (!sichtbar()) return;
          var d = jetzt() - t0;
          if (d >= 0 && d <= GRUPPE_HOECHSTENS_MS) { werte.g++; if (d > werte.gMax) werte.gMax = Math.round(d); einzelnGezeichnet(genau); }
        } catch (e2) { /* nachrangig */ }
      };
      // Erst nach dem Neuzeichnen messen: Bildaufbau abwarten, dann einen Schritt später (dann ist gezeichnet).
      if (typeof global.requestAnimationFrame === 'function') global.requestAnimationFrame(function () { global.setTimeout(fertig, 0); });
      else global.setTimeout(fertig, 0);
    } catch (e1) { /* nachrangig */ }
  }

  // ---- KC-PCM-WECHSEL-ANALYSE: ein Wechsel, zerlegt in Abschnitte. Jeder Schritt für sich abgesichert. ----
  function einzelnAnfang(knopf, t0) {
    try {
      if (offen) einzelnFertig(offen, true);            // der vorige Wechsel wartete noch auf Bilder
      var t = jetzt(), vorher = '';
      if (bonStart !== null || (bonEnde !== null && t0 - bonEnde < BON_NACHLAUF_MS)) vorher = 'bon';
      else if (wachSeit !== null && t0 - wachSeit < WACH_MS) vorher = 'wach';
      else if (t0 - geladenUm < START_MS) vorher = 'start';
      offen = { t0: t0, zeit: Date.now() - (t - t0), an: t, gerechnet: null, gezeichnet: null, vorher: vorher,
        gruppe: String(knopf.getAttribute('data-cat') || '').slice(0, 40), kacheln: null, bilder: [], uhr: null };
      return offen;
    } catch (e) { offen = null; return null; }
  }

  // Letzter Halt des Klicks (nach allen Knopf-Funktionen): bis hier hat die Kasse gerechnet.
  function einzelnGerechnet() { try { if (offen && offen.gerechnet === null) offen.gerechnet = jetzt(); } catch (e) { /* nachrangig */ } }

  function einzelnGezeichnet(w) {
    try {
      if (!w || w !== offen) return;
      w.gezeichnet = jetzt();
      if (w.gerechnet === null) w.gerechnet = w.an;
      var flaeche = doc.getElementById('productGrid');
      w.kacheln = flaeche.children.length;
      var alle = flaeche.getElementsByTagName('img'), i, rest = 0;
      var da = function () { rest--; if (rest <= 0) einzelnFertig(w, false); };
      for (i = 0; i < alle.length; i++) {
        if (alle[i].complete) continue;
        rest++;
        w.bilder.push(alle[i]);
        alle[i].addEventListener('load', da);
        alle[i].addEventListener('error', da);
      }
      w.da = da;
      if (!rest) einzelnFertig(w, false);
      else w.uhr = global.setTimeout(function () { einzelnFertig(w, true); }, BILDER_HOECHSTENS_MS);
    } catch (e) { if (offen === w) offen = null; }
  }

  // unvollstaendig: Bilder waren noch nicht alle da (nächster Wechsel, Bildschirm aus, 30 s um) -> „mindestens so lange“.
  function einzelnFertig(w, unvollstaendig) {
    try {
      if (w !== offen) return;
      offen = null;
      if (w.uhr !== null) global.clearTimeout(w.uhr);
      for (var i = 0; i < w.bilder.length; i++) { w.bilder[i].removeEventListener('load', w.da); w.bilder[i].removeEventListener('error', w.da); }
      if (w.gezeichnet === null) return;                // gar nicht gezeichnet (überholt): keine Aussage
      var ms = function (von, bis) { return Math.max(0, Math.round(bis - von)); };
      einzeln.push({ n: 0, um: jetzt(), z: [Math.round(w.zeit), w.gruppe, w.kacheln, ms(w.t0, w.an), ms(w.an, w.gerechnet), ms(w.gerechnet, w.gezeichnet),
        w.bilder.length ? ms(w.gezeichnet, jetzt()) : 0, w.vorher, unvollstaendig ? 1 : 0] });
      if (einzeln.length > EINZELN_GEMERKT) einzeln.shift();
    } catch (e) { offen = null; }
  }

  // Für das Lebenszeichen: zuerst die noch nie gesendeten, dann die am seltensten gesendeten.
  function einzelnNimm() {
    try {
      var t = jetzt(), rest = [], liste = [], zeichen = 0, i, laenge;
      for (i = 0; i < einzeln.length; i++) if (t - einzeln[i].um < EINZELN_ALTER_MS && einzeln[i].n < EINZELN_SENDUNGEN) rest.push(einzeln[i]);
      einzeln = rest;
      if (!rest.length) return undefined;
      var reihe = rest.slice().sort(function (a, b) { return a.n - b.n || a.um - b.um; });
      for (i = 0; i < reihe.length && liste.length < EINZELN_JE_MELDUNG; i++) {
        laenge = JSON.stringify(reihe[i].z).length + 1;
        if (zeichen + laenge > EINZELN_ZEICHEN) break;
        zeichen += laenge; reihe[i].n++; liste.push(reihe[i].z);
      }
      return { jetzt: Date.now(), l: liste };
    } catch (e) { return undefined; }
  }

  function gruppeBeobachten() {
    try {
      if (!doc || !doc.addEventListener) return;
      doc.addEventListener('click', gruppeGetippt, true);
      doc.addEventListener('click', einzelnGerechnet, false);
    } catch (e) { /* nachrangig */ }
  }

  function starten() {
    if (aktiv) return;
    aktiv = true;
    try {
      global.setInterval(takt, TAKT_MS);
      // Nach dem Aufwachen (Bildschirm wieder an) neu anfangen - die Schlafzeit ist kein Hänger.
      if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', function () {
        letzter = null;
        if (sichtbar()) wachSeit = jetzt(); else if (offen) einzelnFertig(offen, true);
      });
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
    var w = einzelnNimm();
    if (w) r.w = w;
    return r;
  }

  global.KCHaengerMessung = { version: '1.2.0', nimm: nimm, _takt: takt, _werte: function () { return werte; } };
  if (doc && doc.body) starten();
  else if (doc && doc.addEventListener) doc.addEventListener('DOMContentLoaded', starten);
})(typeof window !== 'undefined' ? window : globalThis);
