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
 * - Keine PIN im Programm: gespeichert ist nur eine Pruefsumme. Das ist eine Hoeflichkeitssperre
 *   fuer Uebungsdaten, kein Schutz gegen jemanden, der es darauf anlegt.
 */
(function (global) {
  'use strict';
  var LAGER = 'kc.schulung.sperre.freigabe.v1';
  var SPERRSEITE = 'schulung-gesperrt.html';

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
    if (freigabe && freigabe.id === c.id) return { gesperrt: false, grund: 'pin-freigabe' };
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
  /* PIN pruefen: Pruefsumme aus Salz und PIN, verglichen mit der Vorgabe. Rueckruf mit true/false. */
  function pinPruefen(pin, fertig) {
    var c = config();
    if (!c || !c.pinHash || !global.KCKrypto) { fertig(false); return; }
    global.KCKrypto.sha256Hex(c.pinSalz + ':' + String(pin)).then(function (h) {
      var ok = h === c.pinHash;
      if (ok) { try { global.localStorage.setItem(LAGER, JSON.stringify({ id: c.id, am: new Date().toISOString() })); } catch (e) { /* voll */ } }
      fertig(ok);
    }, function () { fertig(false); });
  }
  function wiederSperren() { try { global.localStorage.removeItem(LAGER); } catch (e) { /* egal */ } }

  global.KCSchulungSperre = { stand: stand, pruefen: pruefen, pinPruefen: pinPruefen, wiederSperren: wiederSperren, entscheide: entscheide, ausDemInternet: ausDemInternet };
  if (global.location && global.document) { pruefen(); global.setInterval(pruefen, 60000); }
})(typeof window !== 'undefined' ? window : globalThis);
