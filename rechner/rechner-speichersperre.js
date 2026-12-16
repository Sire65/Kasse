// KC Bilderrechner – Speichersperre (Feature RECHNER-001).
//
// ZWECK: Der Bilderrechner ist ein Taschenrechner mit Bildern. Er darf KEINE Verkaeufe, Bons,
// Abschluesse, Entnahmen, Gutscheine, Trinkgelder oder sonstige Geschaeftsvorfaelle speichern -
// weder im Browser-Speicher (localStorage) noch in der Browser-Datenbank (IndexedDB).
//
// Dieses Skript laedt als ALLERERSTES im Rechner (noch vor kc-altbrowser.js) und legt eine feste
// Freigabeliste an. Nur Schluessel aus dieser Liste duerfen geschrieben werden:
//   - Stammdaten vom PC-Manager (Artikel, Warengruppen, Pakete, Angebote, Ausverkauft),
//   - Kommen/Gehen-Buchungen der Stempeluhr (Ist-Plan, Arbeitszeit - kein Geschaeftsvorfall),
//   - reine Geraete-/Bedienungseinstellungen (Verbindung, Ton, Spiegelmodus, Bildschirmsperre ...).
// Alles andere wird beim Schreiben verworfen und beim Lesen als "nicht vorhanden" gemeldet.
// Damit sieht der Rechner auch KEINE Altdaten einer Kasse, die frueher auf demselben Geraet lief.
//
// Es gibt bewusst KEINEN Schalter, keine Einstellung und keinen geheimen Zugang, der diese Sperre
// aufhebt. Wer eine Kasse braucht, startet die Kasse (pos/), nicht den Rechner.
(function (global) {
  'use strict';
  if (global.KCRechnerSperre) return;

  // Exakte Schluessel oder Praefixe (mit * am Ende). Nur diese duerfen geschrieben werden.
  const SCHREIBEN_ERLAUBT = Object.freeze([
    // Stammdaten (kommen vom PC-Manager, keine Umsaetze)
    'kc_products_v050', 'kc_groups_v050', 'kc_packages_v100', 'kc_offers_v100', 'kc_offer_overrides_v100',
    'kc_package_ai_state_v100', 'kc_warengruppen_reihenfolge_v1', 'kc_ausverkauft_v1', 'kc_artikelinfo_wm2026_*',
    'kc_kombi_gkm_ergaenzt_v1', 'kc_preis_hering_creme_v1', 'kc_pfand_plus_unter_sonstiges_v1',
    'kc_pfand_rueckgabe_unter_getraenke_v1', 'kc_event_program_package_v1', 'kc_pos_display_profile_v014',
    // Kommen/Gehen (Stempeluhr fuer den Ist-Plan)
    'kc_time_clock_*',
    // Geraet, Verbindung, Bedienung
    'kc_sync_connection_v1', 'kc_sync_device_session_id', 'kc_sync_status_v1', 'kc_spiegel_modus_v1',
    'kc_mengenfenster_v1', 'kc_sound_core_settings_v100', 'kc_pos_ui_*', 'kc_cash_measure_settings_v1',
    'kc_pin_lock_hash_v1', 'kc_pin_markttag_v1', 'kc_geraet_gesperrt_v1', 'kc_scanner_letzter_scan_v1',
    'kc_programm_neu_geladen', 'kc_rt_programm_kanal', 'kc_health_settings_v100', 'kc_health_probe',
    'kc_ohne_manager_ruhe_v1', 'kc_ansicht_sitzung_v1', 'kc_currency_ecb_cache_v1', 'kc_tuv_storage_probe',
    'kc_rechner_*'
  ]);
  // Nur LESEN erlaubt (Einstellungen der Kasse wie Kassenname, Pfandregel, Bedienerliste).
  // Schreiben wird verworfen - so zaehlt der Rechner z. B. keine Bonnummern hoch und veraendert
  // die Einstellungen einer Kasse auf demselben Geraet nicht.
  const NUR_LESEN = Object.freeze(['kc_master_v040', 'kc_master_v030']);

  function passt(liste, key) {
    key = String(key);
    return liste.some((e) => (e.endsWith('*') ? key.startsWith(e.slice(0, -1)) : key === e));
  }
  // Fremde Programme (nicht kc_) auf demselben Geraet bleiben unberuehrt lesbar, werden aber vom
  // Rechner ebenfalls nicht beschrieben.
  const darfSchreiben = (key) => passt(SCHREIBEN_ERLAUBT, key);
  const darfLesen = (key) => !String(key).startsWith('kc_') || darfSchreiben(key) || passt(NUR_LESEN, key);

  const verworfen = new Map();
  function merke(art, key) {
    const k = art + ':' + key;
    verworfen.set(k, (verworfen.get(k) || 0) + 1);
  }

  const S = global.Storage && global.Storage.prototype;
  if (S) {
    const orig = { get: S.getItem, set: S.setItem, remove: S.removeItem, key: S.key, clear: S.clear };
    const istLokal = (st) => { try { return st === global.localStorage; } catch (e) { return false; } };
    S.setItem = function (key, value) {
      if (istLokal(this) && !darfSchreiben(key)) { merke('schreiben', key); return undefined; }
      return orig.set.call(this, key, value);
    };
    S.getItem = function (key) {
      if (istLokal(this) && !darfLesen(key)) { merke('lesen', key); return null; }
      return orig.get.call(this, key);
    };
    S.removeItem = function (key) {
      if (istLokal(this) && !darfSchreiben(key)) return undefined; // Kassendaten nie anfassen
      return orig.remove.call(this, key);
    };
    S.clear = function () {
      if (istLokal(this)) return undefined; // kein Rundumschlag gegen Daten einer Kasse
      return orig.clear.call(this);
    };
  }

  // IndexedDB: der Rechner braucht keine Datenbank. Jeder Oeffnungsversuch scheitert sauber
  // (onerror), damit aufrufender Code in seinen vorhandenen Fehlerweg laeuft.
  try {
    const idb = global.indexedDB;
    if (idb && typeof idb.open === 'function') {
      const gesperrt = function (name) {
        merke('datenbank', name);
        const req = { result: undefined, error: new DOMException('Im Bilderrechner wird nichts gespeichert', 'SecurityError'),
          onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null, readyState: 'done',
          addEventListener(t, f) { if (t === 'error') this.onerror = f; }, removeEventListener() {} };
        setTimeout(() => { try { req.onerror && req.onerror({ target: req }); } catch (e) { /* egal */ } }, 0);
        return req;
      };
      Object.defineProperty(idb, 'open', { value: gesperrt, configurable: false, writable: false });
      Object.defineProperty(idb, 'deleteDatabase', { value: function () { return gesperrt('loeschen'); }, configurable: false, writable: false });
    }
  } catch (e) { /* aeltere Browser */ }

  // Offline-Speicher: die Kasse registriert ihren eigenen Service-Worker (pos/). Im Rechner wird
  // stattdessen der Rechner-Service-Worker verwendet, damit beide Programme getrennt bleiben.
  try {
    const sw = global.navigator && global.navigator.serviceWorker;
    if (sw && typeof sw.register === 'function') {
      const origRegister = sw.register.bind(sw);
      const rechnerSw = new URL('service-worker.js', global.KC_RECHNER_BASIS || global.location.href).href;
      sw.register = function (url, optionen) {
        let ziel = '';
        try { ziel = new URL(url, document.baseURI).pathname; } catch (e) { ziel = String(url); }
        if (/\/pos\/service-worker\.js$/.test(ziel) || /(^|\/)service-worker\.js$/.test(String(url))) {
          return origRegister(rechnerSw, { ...(optionen || {}), scope: new URL('./', rechnerSw).href });
        }
        return origRegister(url, optionen);
      };
    }
  } catch (e) { /* egal */ }

  global.KCRechnerSperre = Object.freeze({
    VERSION: '1.0.0',
    darfSchreiben,
    darfLesen,
    verworfen: () => Object.fromEntries(verworfen)
  });
})(window);
