// KC Schulungs-Manager – Schreibsperre zur Cloud-Datenbank (KC-F-M18, r157, 22.12.2026, Prüfung fünf)
// VERSION 1.0.0
//
// Befund M18: Der Schulungs-Manager ist eine Kopie des echten PC-Managers und spricht dieselbe Supabase-Datenbank an.
// Gesperrt waren nur der Finanzamt-Export und die Etiketten. Offen blieben z. B. Ausschankmaterial
// (recipe-serving-materials-supabase.js), Programmveröffentlichung (dp2-program-publication.js), Arbeitsstand
// (app.js, kc_manager_state_sections) und Rezepte. Eine Übung konnte so echte Vereinsdaten ändern.
//
// Hier wird das an EINER Stelle gesperrt, wie bei kc-lokaler-dienst-kopf.js. Die vielen Aufrufer bleiben unverändert.
// Gilt NUR im Schulungs-Manager (diese Datei gibt es nur unter schulung/pc-manager/) und nur für SCHREIBENDE Aufrufe
// (nicht GET/HEAD/OPTIONS) an FREMDE https-Adressen (Supabase, REST-Server). Erlaubt bleiben:
//   - der eigene Manager-Dienst und die Seite selbst (http/lokal bzw. gleiche Herkunft),
//   - die Anmeldung (/auth/v1/…), damit Lesen mit Berechtigung möglich bleibt,
//   - lesende Datenbankfunktionen aus LESEN (unten). Eine unbekannte Funktion gilt als schreibend (Regel 11).
// Ein gesperrter Aufruf bekommt eine ehrliche Ablehnung (Status 403, nie „ok“). Die Bedienperson sieht einmal
// je Aufrufart eine Meldung. Nichts wird still verworfen.
// Muss als ERSTES Skript geladen werden (andere Module merken sich das fetch beim Laden).
(function (global) {
  'use strict';
  if (global.KCSchulungSchreibsperre) return;
  const VERSION = '1.0.0';
  // Lesende Datenbankfunktionen: kc_pcm_tabellen, kc_zeiterfassung_zugaenge (im Repo als STABLE belegt) und die übrigen
  // rein lesenden Abfragen nach ihrem Namen. Alles andere (…_save_…, …_setzen, …_uebernehmen, …probe, …roundtrip,
  // kc_rt_programm_kanal, kicc_report_program_flow …) ist gesperrt.
  const LESEN = new Set(['kc_pcm_tabellen', 'kc_zeiterfassung_zugaenge', 'kc_core_dashboard_data', 'kc_core_takte',
    'kc_core_person_aenderungen_offen', 'kc_manager_inventory_recent', 'kc_manager_system_version', 'kc_manager_article_supplier_link']);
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
    if (url.protocol !== 'https:' || url.origin === global.location.origin) return null; // Seite selbst, Manager-Dienst (http)
    if (/^\/auth\/v1\//.test(url.pathname)) return null;                                   // Anmeldung
    const rpc = /\/rest\/v1\/rpc\/([A-Za-z0-9_]+)/.exec(url.pathname);
    if (rpc && LESEN.has(rpc[1])) return null;                                              // lesende Funktion
    const art = rpc ? 'Funktion ' + rpc[1] : (url.pathname.replace(/^\/(rest|functions|storage)\/v1\//, '').split(/[/?]/)[0] || url.host);
    return { methode, art, host: url.host };
  }

  function melden(g) {
    gesperrt.push({ ...g, um: new Date().toISOString() });
    if (gemeldet.has(g.art)) return;
    gemeldet.add(g.art);
    const text = `Schulung: „${g.art}“ wurde NICHT in die Vereinsdatenbank geschrieben – der Schulungs-Manager ändert keine echten Daten.`;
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
    const body = JSON.stringify({ code: 'KC_SCHULUNG_SCHREIBSPERRE', message: 'Schulung: Schreiben in die Vereinsdatenbank ist gesperrt.' });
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
      m.title = 'Übungs-Manager: Nichts wird in die Vereinsdatenbank geschrieben.';
      m.style.cssText = 'margin-left:12px;padding:3px 10px;border-radius:999px;background:#b45309;color:#fff;font-weight:800;font-size:13px;letter-spacing:.04em;white-space:nowrap;';
      kopf.appendChild(m);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', markieren); else markieren();
})(window);
