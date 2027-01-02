/* KC-SCHULUNG-SPERRE - die Schulungskasse nach dem Markt sperren.                      17.12.2026
 *
 * Wunsch Betreiber: Mitglieder haben die Schulungskasse auf privaten Tablets. Nach dem
 * Weihnachtsmarkt soll sie nicht weiter benutzt werden; statt der Kasse erscheint eine Meldung.
 * Mit einer PIN laesst sich ein einzelnes Geraet trotzdem wieder oeffnen.
 *
 * - Die Einstellungen stehen in kc-schulung-sperre-config.js (Werkzeug: tools/schulung-sperre.cjs).
 * - Die Sperre gilt nur fuer die Auslieferung ueber das Internet (https). Am Stand (http im
 *   Stand-Netz) und in den Tests (127.0.0.1) greift sie nie - die Kasse am Markt darf an
 *   dieser Sperre nicht haengen.
 * - Dieses Skript laedt als eines der ersten in index.html und leitet bei Sperre sofort auf
 *   schulung-gesperrt.html um. Es prueft jede Minute erneut (Tablet bleibt ueber Mitternacht an).
 * - Bewusst in alter Schreibweise (kein async, kein Pfeil): laeuft auch auf dem alten Samsung-Tablet.
 * - KC-SCHULUNG-SPERRE-FRISCH (1.1.0, 02.01.2027, Betreiber: "Das Passwort nimmt er nicht mehr"): ein gesperrtes Tablet
 *   zeigte die Sperrseite aus dem Programmspeicher und kannte nur die alte PIN. Jetzt holt die Sperrseite die Einstellungen
 *   beim Oeffnen und vor jeder PIN-Pruefung direkt aus dem Internet; ohne Netz gelten die gespeicherten.
 * - Keine PIN im Programm: gespeichert ist nur eine Pruefsumme. Das ist eine Hoeflichkeitssperre
 *   fuer Uebungsdaten, kein Schutz gegen jemanden, der es darauf anlegt.
 */
(function (global) {
  'use strict';
  var LAGER = 'kc.schulung.sperre.freigabe.v1';
  var SPERRSEITE = 'schulung-gesperrt.html';
  var EINSTELLUNGEN = 'kc-schulung-sperre-config.js', FRIST_MS = 6000;

  function config() { return global.KC_SCHULUNG_SPERRE_CONFIG || null; }
  function ausDemInternet(ort) {
    ort = ort || global.location;
    return ort.protocol === 'https:' && !/^(localhost|127\.|\[::1\])/.test(String(ort.hostname || ''));
  }
  function freigabeLesen() { try { return JSON.parse(global.localStorage.getItem(LAGER) || 'null'); } catch (e) { return null; } }
  /* Reine Entscheidung - ohne Browser pruefbar (tests/schulung-sperre.test.cjs). */
  function entscheide(c, jetztMs, internet, freigabe) {
    if (!c || c.aktiv !== true) return { gesperrt: false, grund: 'aus' };
    if (!internet) return { gesperrt: false, grund: 'nicht-internet' };
    var ab = Date.parse(c.ab);
    if (isNaN(ab)) return { gesperrt: false, grund: 'datum-unlesbar' };
    if (jetztMs < ab) return { gesperrt: false, grund: 'noch-nicht' };
    if (freigabe && (freigabe.id === c.id || (freigabe.ids && freigabe.ids.indexOf(c.id) >= 0))) return { gesperrt: false, grund: 'pin-freigabe' };
    return { gesperrt: true, grund: 'gesperrt' };
  }
  function stand() { return entscheide(config(), Date.now(), ausDemInternet(), freigabeLesen()); }
  function aufSperrseite() { return /schulung-gesperrt\.html$/.test(global.location.pathname); }
  function pruefen() {
    var s = stand();
    if (s.gesperrt && !aufSperrseite()) {
      try { global.document.documentElement.style.visibility = 'hidden'; } catch (e) { /* egal */ }
      global.location.replace(SPERRSEITE);
    } else if (!s.gesperrt && aufSperrseite()) {
      global.location.replace('index.html?schulung=1');
    }
    return s;
  }
  /* Jede frische Abfrage landet im Programmspeicher (Service Worker) - die Kopien wieder entfernen. */
  function frischeKopienWeg() {
    try {
      global.caches.keys().then(function (namen) {
        namen.forEach(function (n) { global.caches.open(n).then(function (c) { c.keys().then(function (l) { l.forEach(function (r) { if (r.url.indexOf(EINSTELLUNGEN + '?frisch=') >= 0) c['delete'](r); }); }); }); });
      })['catch'](function () { /* egal */ });
    } catch (e) { /* kein Programmspeicher */ }
  }
  /* Einstellungen direkt aus dem Internet. Rueckruf mit den Einstellungen oder null (kein Netz, unlesbar, zu langsam). */
  function frischHolen(fertig) {
    var x, erledigt = false;
    function ende(c) { if (erledigt) return; erledigt = true; global.setTimeout(frischeKopienWeg, 1500); fertig(c); }
    try {
      x = new XMLHttpRequest();
      x.open('GET', EINSTELLUNGEN + '?frisch=' + Date.now());
      x.timeout = FRIST_MS;
      x.onload = function () {
        var c = null;
        try { c = x.status === 200 ? JSON.parse(x.responseText.match(/KC_SCHULUNG_SPERRE_CONFIG = (\{[\s\S]*\});/)[1]) : null; } catch (e) { c = null; }
        ende(c && c.id && c.pinHash ? c : null);
      };
      x.onerror = x.ontimeout = x.onabort = function () { ende(null); };
      x.send();
    } catch (e) { ende(null); }
  }
  /* Merkt die Freigabe auch fuer die Saison im gespeicherten Stand, sonst sperrt dieser bis zum Update gleich wieder. */
  function freigeben(ids) { try { global.localStorage.setItem(LAGER, JSON.stringify({ id: ids[0], ids: ids, am: new Date().toISOString() })); } catch (e) { /* voll */ } }
  /* Sperrseite beim Oeffnen: Ist die Sperre im Internet schon aufgehoben, gleich in die Schulung. */
  function auffrischen() {
    if (!aufSperrseite() || !stand().gesperrt) return;
    frischHolen(function (c) {
      var alt = config();
      if (!c || !alt || entscheide(c, Date.now(), ausDemInternet(), freigabeLesen()).gesperrt) return;
      freigeben([alt.id]); pruefen();
    });
  }
  /* PIN pruefen: Pruefsumme aus Salz und PIN, verglichen mit der Vorgabe. Rueckruf mit true/false. */
  function pinPruefen(pin, fertig) { frischHolen(function (c) { pinVergleichen(c || config(), pin, fertig); }); }
  function pinVergleichen(c, pin, fertig) {
    if (!c || !c.pinHash || !global.KCKrypto) { fertig(false); return; }
    global.KCKrypto.sha256Hex(c.pinSalz + ':' + String(pin)).then(function (h) {
      var ok = h === c.pinHash;
      if (ok) freigeben(config() && config().id !== c.id ? [c.id, config().id] : [c.id]);
      fertig(ok);
    }, function () { fertig(false); });
  }
  function wiederSperren() { try { global.localStorage.removeItem(LAGER); } catch (e) { /* egal */ } }

  global.KCSchulungSperre = { stand: stand, pruefen: pruefen, pinPruefen: pinPruefen, auffrischen: auffrischen, wiederSperren: wiederSperren, entscheide: entscheide, ausDemInternet: ausDemInternet };
  if (global.location && global.document) { pruefen(); global.setInterval(pruefen, 60000); if (ausDemInternet()) global.setTimeout(frischeKopienWeg, 3000); }
})(typeof window !== 'undefined' ? window : globalThis);
