// KC Kasse – Update in einem Schritt (KC-KASSE-UPDATE-ATOMAR, r176, 23.12.2026).
// Entscheidung Betreiber 23.12.2026, AGENTS.md Regel 16: „erst alles laden, dann in einem Schritt umschalten“.
//
// Vorher übernahm ein neuer Service-Worker sofort nach dem Laden (skipWaiting) und löschte den alten Programmspeicher,
// während die Kasse noch mit dem alten Programm lief – neu geladen wurde erst in der nächsten Ruhepause. Was die alte Seite
// in dieser Zeit nachlud (Bilder, Stildateien, später geladene Module), kam schon aus dem neuen Stand: Mischstand.
//
// Jetzt:
//   1. Der neue Service-Worker lädt ALLE Dateien in einen eigenen Speicher (wie bisher; fehlt eine, wird er verworfen).
//   2. Danach WARTET er. Die laufende Kasse arbeitet unverändert mit dem alten, vollständigen Stand weiter.
//   3. In der Ruhepause (Bon leer, kein Fenster offen, 2 Minuten keine Bedienung) bittet die Kasse um das Umschalten.
//      Der Service-Worker schaltet um (alter Speicher weg, neuer aktiv) und die Kasse lädt sofort neu – ein Schritt.
//   4. Sind zwei Fenster derselben Kasse offen, wird erst umgeschaltet, wenn beide darum gebeten haben.
//   5. KC-UPDATE-OHNE-HAENGER (1.1.0, r190, 27.12.2026): Von der Bitte bis zum Wechsel hält die Kasse ihre eigenen Anfragen zurück
//      (höchstens 3 Sekunden, keine geht verloren). Traf eine Anfrage genau in die rund 15 ms, in denen der Browser den alten
//      Service-Worker beendet, startete er ihn neu und schaltete erst nach fünf Minuten um (UPDATE_UMSCHALTEN_URSACHE.md).
//   6. KC-UPDATE-ALLE-FENSTER (1.2.0, r200, 30.12.2026): Das galt nur für das Fenster, das gerade bittet. Eine Anfrage aus einem
//      zweiten Fenster derselben Kasse hielt den Wechsel genauso auf. Jetzt bittet der neue Service-Worker vor dem Umschalten alle
//      Fenster (Nachricht KC_ANHALTEN); jedes hält seine Anfragen kurz zurück und bestätigt das – erst, wenn auch die kurz vorher
//      abgeschickten angekommen sind.
// Diese Datei ist zugleich das Kennzeichen im Programmspeicher: Fehlt sie im alten Speicher (Stand vor r176), kennt die
// laufende Seite das Umschalten nicht – dann übernimmt der Service-Worker einmalig wie früher sofort.
(function (global) {
  'use strict';
  if (global.KCUpdateAtomar) return;
  const HALT_MS = 3000, NACHZUG_MS = 400;
  const EIGENE_DATEI = (document.currentScript && document.currentScript.src) || '';   // liegt immer im Programmspeicher
  let halt = null, gewechselt = false;
  let angefragt = 0, letzteAntwort = null, gemeldet = false;
  const sw = () => { try { return navigator.serviceWorker || null; } catch (e) { return null; } };
  async function registrierung() { try { return sw() ? (await sw().getRegistration()) || null : null; } catch (e) { return null; } }

  // Wartet, bis ein gerade ladendes Update fertig geladen (oder verworfen) ist. Ergebnis: liegt ein fertiges Update bereit?
  async function installAbwarten(ms) {
    const reg = await registrierung(); if (!reg) return false;
    const w = reg.installing; if (!w) return !!reg.waiting;
    return new Promise((fertig) => {
      const t = setTimeout(() => fertig(!!reg.waiting), ms || 60000);
      w.addEventListener('statechange', () => { if (w.state !== 'installing') { clearTimeout(t); fertig(!!reg.waiting); } });
    });
  }
  async function wartend() { const reg = await registrierung(); return !!(reg && reg.waiting); }

  // Hält neue Anfragen der Seite an. Rückgabe: Funktion, die sie wieder freigibt (in der Reihenfolge, in der sie kamen).
  // Freigegeben wird immer: beim Wechsel, bei einer Absage und spätestens nach HALT_MS.
  function anfragenHalten() {
    if (halt) return halt;
    const echt = global.fetch; let oeffnen;
    const tor = new Promise((r) => { oeffnen = r; });
    const angehalten = function (...a) { return tor.then(() => echt.apply(global, a)); };
    global.fetch = angehalten;
    // Was vor dem Anhalten abgeschickt wurde, kann noch unterwegs sein und käme erst an, wenn der alte Service-Worker schon beendet
    // wird. Eine letzte eigene Anfrage geht hinterher: Ist sie beantwortet, sind auch alle davor angekommen.
    const angekommen = () => Promise.race([new Promise((r) => setTimeout(r, NACHZUG_MS)), Promise.resolve().then(() => echt.call(global, EIGENE_DATEI)).then((a) => a.text()).catch(() => {})]);
    const frei = () => {
      if (halt !== frei) return;
      halt = null; clearTimeout(t);
      if (global.fetch === angehalten) global.fetch = echt;   // hat inzwischen jemand anders fetch ersetzt, reicht unsere Fassung nur noch durch
      oeffnen();
    };
    const t = setTimeout(() => frei(), HALT_MS);
    frei.angekommen = angekommen();
    halt = frei;
    return frei;
  }

  // Ein anderes Fenster hat um das Umschalten gebeten: auch hier Anfragen anhalten, bis gewechselt ist (höchstens HALT_MS).
  function aufAnhaltenHoeren() {
    const s = sw(); if (!s) return;
    s.addEventListener('message', (ev) => {
      if (!ev.data || ev.data.type !== 'KC_ANHALTEN') return;
      const frei = anfragenHalten();
      s.addEventListener('controllerchange', () => frei(), { once: true });
      frei.angekommen.then(() => { try { ev.ports[0].postMessage({ ok: true }); } catch (e) { /* ohne Bestätigung schaltet der Service-Worker nach kurzer Frist um */ } });
    });
  }

  // Bittet den wartenden Service-Worker umzuschalten.
  //   'nichts'       – es wartet kein Update (normales Neuladen ist unbedenklich)
  //   'laedt'        – das Update lädt noch: nicht neu laden, später erneut fragen
  //   'wartet'       – ein anderes Fenster derselben Kasse ist noch nicht so weit: später erneut fragen
  //   'umgeschaltet' – der Service-Worker schaltet um; gleich danach neu laden (wechselAbwarten)
  async function umschalten() {
    const reg = await registrierung(); if (!reg) return 'nichts';
    if (reg.installing) return 'laedt';
    const w = reg.waiting; if (!w) return 'nichts';
    angefragt = Date.now(); gewechselt = false;
    return new Promise((loesen) => {
      let kanal; try { kanal = new MessageChannel(); } catch (e) { loesen('wartet'); return; }
      const frei = anfragenHalten();
      // Schon VOR der Bitte auf den Wechsel hören: Er kann vor der Antwort eintreffen.
      sw().addEventListener('controllerchange', () => { gewechselt = true; frei(); }, { once: true });
      const fertig = (e) => { if (e !== 'umgeschaltet') frei(); loesen(e); };
      const t = setTimeout(() => fertig('wartet'), 5000);
      kanal.port1.onmessage = (ev) => { clearTimeout(t); letzteAntwort = ev.data || null; fertig(ev.data && ev.data.ok ? 'umgeschaltet' : 'wartet'); };
      frei.angekommen.then(() => { try { w.postMessage({ type: 'KC_UMSCHALTEN' }, [kanal.port2]); } catch (e) { clearTimeout(t); fertig('wartet'); } });
    });
  }
  // Nach 'umgeschaltet': warten, bis der neue Service-Worker diese Seite führt (höchstens ms).
  function wechselAbwarten(ms) {
    return new Promise((fertig) => {
      const s = sw(); if (!s) return fertig(false);
      if (gewechselt) return fertig(true);
      const t = setTimeout(() => fertig(false), ms || 10000);
      s.addEventListener('controllerchange', () => { clearTimeout(t); fertig(true); }, { once: true });
    });
  }

  // Liegt ein fertiges Update bereit (auch ohne Kassen-PC, z. B. über https), wird das Neuladen in der Ruhepause angefordert.
  function melden() {
    if (gemeldet) return; gemeldet = true;
    if (global.KCProgrammVersion && global.KCProgrammVersion.neuLadenAnfordern) { global.KCProgrammVersion.neuLadenAnfordern(); return; }
    // Ohne das Versions-Modul: umschalten, sobald der Bon leer und kein Fenster offen ist (neu geladen wird in app.js).
    const leer = () => { try { return !state.cart.length && !document.querySelector('dialog[open]'); } catch (e) { return false; } }; // eslint-disable-line no-undef
    const versuch = async () => { if (leer() && (await umschalten()) !== 'wartet') return; setTimeout(versuch, 5000); };
    versuch();
  }
  async function beobachten() {
    const s = sw(); if (!s || !s.controller) return;   // erste Einrichtung: nichts Altes da, nichts umzuschalten
    const reg = await registrierung(); if (!reg) return;
    const pruefe = (w) => { if (!w) return; if (w.state === 'installed') melden(); else w.addEventListener('statechange', () => { if (w.state === 'installed' && sw().controller) melden(); }); };
    if (reg.waiting) melden();
    pruefe(reg.installing);
    reg.addEventListener('updatefound', () => { gemeldet = false; pruefe(reg.installing); });
  }
  global.KCUpdateAtomar = { version: '1.2.0', umschalten, wartend, installAbwarten, wechselAbwarten, status: () => ({ angefragt, letzteAntwort, gemeldet, haelt: !!halt }) };
  aufAnhaltenHoeren();
  const los = () => { setTimeout(beobachten, 3000); };
  if (document.readyState === 'complete') los(); else global.addEventListener('load', los);
})(window);
