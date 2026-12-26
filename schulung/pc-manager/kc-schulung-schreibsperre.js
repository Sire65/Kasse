// KC Schulungs-Manager – Schreibsperre zur Cloud-Datenbank (KC-F-M18, r157, 22.12.2026, Prüfung fünf)
// VERSION 1.1.0
//
// r187 (26.12.2026, KC-SCHULUNG-SENDET-NICHT): Gesperrt sind jetzt auch Aufträge an den Manager-Dienst und den Stand-Dienst
// (Fernbefehle, Nachrichten, Stammdaten, Geldübergaben, Ausverkauft, Kopplung …), und die Sperre gilt auch im Money Butler der
// Schulung. Er läuft in einem eigenen Rahmen mit eigenem fetch und konnte eine geübte Übergabe echt an die Vereinsdatenbank senden.
//
// Befund M18: Der Schulungs-Manager ist eine Kopie des echten PC-Managers und spricht dieselbe Supabase-Datenbank an.
// Gesperrt waren nur der Finanzamt-Export und die Etiketten. Offen blieben z. B. Ausschankmaterial
// (recipe-serving-materials-supabase.js), Programmveröffentlichung (dp2-program-publication.js), Arbeitsstand
// (app.js, kc_manager_state_sections) und Rezepte. Eine Übung konnte so echte Vereinsdaten ändern.
//
// Hier wird das an EINER Stelle gesperrt, wie bei kc-lokaler-dienst-kopf.js. Die vielen Aufrufer bleiben unverändert.
// Gilt NUR in der Schulung (diese Datei gibt es nur unter schulung/pc-manager/) und nur für SCHREIBENDE Aufrufe
// (nicht GET/HEAD/OPTIONS) an FREMDE Adressen (Supabase, REST-Server, Manager-Dienst). Erlaubt bleiben:
//   - die Seite selbst (gleiche Herkunft), außer dem Stand-Dienst /kc-kassen-start/,
//   - die Anmeldung (/auth/v1/…), damit Lesen mit Berechtigung möglich bleibt,
//   - lesende Datenbankfunktionen aus LESEN (unten). Eine unbekannte Funktion gilt als schreibend (Regel 11).
// Ein gesperrter Aufruf bekommt eine ehrliche Ablehnung (Status 403, nie „ok“). Die Bedienperson sieht einmal
// je Aufrufart eine Meldung. Nichts wird still verworfen.
// Muss als ERSTES Skript geladen werden (andere Module merken sich das fetch beim Laden).
(function (global) {
  'use strict';
  if (global.KCSchulungSchreibsperre) return;
  const VERSION = '1.1.0';
  // Lesende Datenbankfunktionen: kc_pcm_tabellen, kc_zeiterfassung_zugaenge (im Repo als STABLE belegt) und die übrigen
  // rein lesenden Abfragen nach ihrem Namen. Alles andere (…_save_…, …_setzen, …_uebernehmen, …probe, …roundtrip,
  // kc_rt_programm_kanal, kicc_report_program_flow …) ist gesperrt.
  const LESEN = new Set(['kc_pcm_tabellen', 'kc_zeiterfassung_zugaenge', 'kc_core_dashboard_data', 'kc_core_takte',
    'kc_core_person_aenderungen_offen', 'kc_manager_inventory_recent', 'kc_manager_system_version', 'kc_manager_article_supplier_link']);
  // Aufträge an den Manager-Dienst mit einem Namen, den die Bedienperson kennt
  const AUFTRAG = { '/remote-command/queue': 'Auftrag oder Nachricht an eine Kasse', '/master-data/push': 'Stammdaten an die Kassen',
    '/dienstplan/push': 'Dienstplan an die Kassen', '/sold-out-status/setzen': 'Ausverkauft-Meldung', '/kassen/datenschluessel': 'Startkarte einer Kasse',
    '/kassen/kopplung-widerrufen': 'Kopplung einer Kasse', '/geraete/neustart': 'Neustart eines Geräts', '/api/v1/finance-transfer/queue': 'Geldübergabe an eine Kasse',
    '/api/v1/cash-transfer/queue': 'Geldübergabe an eine Kasse', '/bargeld/uebergabe': 'Geldübergabe', '/bargeld/protokoll': 'Übergabeprotokoll' };
  const echtFetch = global.fetch.bind(global);
  const gemeldet = new Set();
  const gesperrt = [];

  function pruefe(eingabe, optionen) {
    const anfrage = eingabe && typeof eingabe === 'object' && !(eingabe instanceof URL) ? eingabe : null;
    const roh = typeof eingabe === 'string' ? eingabe : (eingabe instanceof URL ? eingabe.href : (anfrage && anfrage.url) || '');
    const methode = String((optionen && optionen.method) || (anfrage && anfrage.method) || 'GET').toUpperCase();
    if (methode === 'GET' || methode === 'HEAD' || methode === 'OPTIONS') return null;
    let url;
    try { url = new URL(roh, global.location.href); } catch (e) { return null; }
    if (!/^https?:$/.test(url.protocol)) return null;
    const eigene = url.origin === global.location.origin;
    if (eigene && !url.pathname.startsWith('/kc-kassen-start/')) return null;               // Seite selbst
    if (eigene || url.protocol === 'http:' || /^(127\.0\.0\.1|localhost|\[::1\])$/.test(url.hostname)) {
      return { methode, art: AUFTRAG[url.pathname] || 'Auftrag ' + url.pathname, host: url.host, ziel: 'dienst' };
    }
    if (/^\/auth\/v1\//.test(url.pathname)) return null;                                   // Anmeldung
    const rpc = /\/rest\/v1\/rpc\/([A-Za-z0-9_]+)/.exec(url.pathname);
    if (rpc && LESEN.has(rpc[1])) return null;                                              // lesende Funktion
    const art = rpc ? 'Funktion ' + rpc[1] : (url.pathname.replace(/^\/(rest|functions|storage)\/v1\//, '').split(/[/?]/)[0] || url.host);
    return { methode, art, host: url.host, ziel: 'datenbank' };
  }

  const meldung = (g) => (g.ziel === 'dienst'
    ? `Schulung: „${g.art}“ wurde NICHT gesendet – aus der Schulung geht nichts an die echten Kassen und den Stand.`
    : `Schulung: „${g.art}“ wurde NICHT in die Vereinsdatenbank geschrieben – der Schulungs-Manager ändert keine echten Daten.`);

  function melden(g) {
    gesperrt.push({ ...g, um: new Date().toISOString() });
    if (gemeldet.has(g.art)) return;
    gemeldet.add(g.art);
    const text = meldung(g);
    try { console.warn('[KC-Schulung]', text); } catch (e) { /* */ }
    try {
      // Der Manager hat keine gemeinsame Meldungsleiste: eigener, gut sichtbarer Hinweis unten (bleibt 12 s, Liste: gesperrt()).
      const zeigen = () => {
        let box = document.getElementById('kcSchulungSperreHinweis');
        if (!box) {
          box = document.createElement('div');
          box.id = 'kcSchulungSperreHinweis'; box.setAttribute('role', 'status');
          box.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;max-width:min(720px,92vw);padding:12px 16px;border-radius:12px;background:#fff4e5;border:2px solid #b45309;color:#7c2d12;font-weight:700;box-shadow:0 8px 24px rgba(0,0,0,.2);';
          document.body.appendChild(box);
        }
        box.textContent = '🎓 ' + text; box.hidden = false;
        clearTimeout(box._weg); box._weg = setTimeout(() => { box.hidden = true; }, 12000);
      };
      if (document.body) zeigen(); else document.addEventListener('DOMContentLoaded', zeigen, { once: true });
    } catch (e) { /* Meldung darf die Sperre nie aufheben */ }
  }

  global.fetch = function (eingabe, optionen) {
    const g = pruefe(eingabe, optionen);
    if (!g) return echtFetch(eingabe, optionen);
    melden(g);
    const text = meldung(g);
    const body = JSON.stringify({ code: 'KC_SCHULUNG_SCHREIBSPERRE', error: text, message: text });
    return Promise.resolve(new Response(body, { status: 403, statusText: 'Schulung', headers: { 'Content-Type': 'application/json' } }));
  };
  global.KCSchulungSchreibsperre = { version: VERSION, pruefe, gesperrt: () => gesperrt.slice(), LESEN };

  // Sichtbar: Fenstertitel und Kopf zeigen „SCHULUNG“ (Befund M18: man sah es nicht).
  const markieren = () => {
    if (!/^SCHULUNG/.test(document.title)) document.title = 'SCHULUNG · ' + document.title;
    const kopf = document.querySelector('header.header .brand');
    if (kopf && !document.getElementById('kcSchulungMarke')) {
      const m = document.createElement('span');
      m.id = 'kcSchulungMarke';
      m.textContent = 'SCHULUNG – keine echten Daten';
      m.title = 'Übungs-Manager: Nichts geht in die Vereinsdatenbank oder an die echten Kassen.';
      m.style.cssText = 'margin-left:12px;padding:3px 10px;border-radius:999px;background:#b45309;color:#fff;font-weight:800;font-size:13px;letter-spacing:.04em;white-space:nowrap;';
      kopf.appendChild(m);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', markieren); else markieren();
})(window);
