// KC Sync Live-Monitor – PC-Manager-Seite.
//
// Zeigt für jede unter "Kassen" eingetragene, aktive Kasse eine eigene LED-Gruppe (Ampel +
// Aktivitäts-LED) in der Kopfzeile - dynamisch aus der bestehenden Kassenliste (window.registers)
// abgeleitet, keine eigene, zweite Geräteliste. Zusätzlich eine Live-Monitor-Seite mit
// Verkehrsanzeige (Zeigerinstrument), laufendem Ereignisstrom (Verkäufe, Storno-Fälle,
// Kommen/Gehen) und Filtern.
//
// Seit Version 9 werden Verkäufe/Kommen-Gehen zusätzlich dauerhaft im Manager gespeichert
// (live_event_log) - beim Öffnen dieser Seite wird die letzte Historie nachgeladen. WICHTIG:
// das bleibt eine NACHRANGIGE Verlaufsanzeige, nicht die eigentliche Buchung - die läuft
// weiterhin unverändert über den bestehenden, zuverlässigen Sync-Kanal.
(function (global) {
  'use strict';
  const WS_HOST = global.KC_SYNC_MANAGER_HOST || '127.0.0.1';
  const WS_PORT = global.KC_SYNC_LIVE_MONITOR_PORT || 47392;
  const FRESHNESS_MS = 30000; // Herzschlag alle 15s + Toleranz
  const MAX_BUFFER = 500;

  // VORGABE DES VEREINS (01.09.2026): "Die gruene LED soll IMMER leuchten bei Verbindung,
  // nicht nur bei Verkauf. Bei realem Datenverkehr soll die gelbe flackern."
  //
  // BEFUND: genau das tat sie nicht. Die Status-LED haing an "lastSeenAt" - also am letzten
  // Ereignis, das eine geoeffnete Kasse geschickt hat. Ist am Tablet Safari im Hintergrund
  // oder der Bildschirm aus, friert iOS die Seite ein, es kommen keine Herzschlaege mehr, und
  // die LED ging auf rot - obwohl die Kasse sehr wohl gekoppelt und der Dienst erreichbar war.
  // Der Manager sagte "nicht verbunden", waehrend alles stand.
  //
  // Der Manager-Dienst weiss es besser: unter /kassen-verbindungen fuehrt er, welche Kasse
  // gekoppelt ist. Das ist die Verbindungsauskunft; das Ereignis ist nur der Verkehr.
  // Seitdem gilt:
  //   gruene LED (Status)    = Dienst erreichbar UND diese Kasse gekoppelt -> leuchtet dauerhaft
  //   gelbe LED (Aktivitaet) = flackert bei jedem echten Ereignis
  //   rot                    = Dienst antwortet nicht ODER diese Kasse ist nicht gekoppelt
  const KOPPLUNG_URL = `http://${WS_HOST}:${WS_PORT}/kassen-verbindungen`;
  // lebenszeichen/fernmodus (KC-PCM-LIVE-LEDS, 06.12.2026): was der Dienst je Kasse zuletzt gehoert hat und - zu Hause - wie alt
  // der Spiegel vom Stand ist. Die Geraete-Leiste (kc-geraete-leiste.js) liest das ueber KCLiveMonitor.zustand(), ohne eigene Abfrage.
  let kopplung = { dienstErreichbar: null, kassen: new Map(), lebenszeichen: new Map(), fernmodus: null, abgefragtUm: 0 };
  // KC-PCM-LIVE-LEDS Stufe 2: Geräte am Stand (Fernseher, gesperrte Kassen) - im selben Takt wie die Kopplung. Kennt der Mini-PC
  // die Adresse noch nicht (alte Version) oder ist man zu Hause, bleibt es null = unbekannt (nie „in Ordnung“, Regel 11).
  const GERAETE_URL = `http://${WS_HOST}:${WS_PORT}/stand-geraete`;
  let standGeraete = null;
  // KC-PCM-ABSCHLUSS-LIVE (07.12.2026, Wunsch Hansi „Tagesabschluss an Kasse 1 usw. durchgeführt – im Live-Monitor am Stand-PC und zu Hause“):
  // fertige Tagesabschlüsse aus /abschluesse/liste – am Stand vom Manager-Dienst, zu Hause derselbe Pfad über den Fernmodus-Spiegel (kc-fernmodus.js).
  // Nur lesen, keine zweite Abschlussliste. Zugeordnet nach dem Markttag des Abschlusses (businessDate); der Markttag läuft wie beim Feierabend
  // von 06:00 bis 06:00 - ein Abschluss nach Mitternacht gehört zum Vortag. Liste nicht abrufbar → „unbekannt“, nie „nicht gemacht“ (Regel 11).
  const ABSCHLUSS_URL = `http://${WS_HOST}:${WS_PORT}/abschluesse/liste`;
  const ABSCHLUSS_TAKT_MS = 60000, MARKTTAG_WECHSEL_STUNDE = 6;
  let abschluesse = { liste: null, geholtUm: 0 }; // liste null = unbekannt
  const zweistellig = (n) => String(n).padStart(2, '0');
  function markttagHeute(jetzt) {
    const d = new Date((jetzt || new Date()).getTime() - MARKTTAG_WECHSEL_STUNDE * 3600000);
    return `${d.getFullYear()}-${zweistellig(d.getMonth() + 1)}-${zweistellig(d.getDate())}`;
  }
  async function holeAbschluesse() {
    try {
      const a = await fetch(ABSCHLUSS_URL, { cache: 'no-store' });
      if (!a.ok) throw new Error('HTTP ' + a.status);
      const d = await a.json();
      abschluesse = { liste: Array.isArray(d && d.abschluesse) ? d.abschluesse : null, vermerke: Array.isArray(d && d.vermerke) ? d.vermerke : [], geholtUm: Date.now() };
    } catch (e) { abschluesse = { liste: null, geholtUm: Date.now() }; }
    try { renderStatusList(); } catch (e) { /* Anzeige darf den Monitor nie stoeren */ }
  }
  function abschlussHeute(registerId, jetzt) {
    if (!Array.isArray(abschluesse.liste)) return { stand: 'unbekannt', text: 'Tagesabschluss: unbekannt', farbe: '#5b6572' };
    const tag = markttagHeute(jetzt), gesucht = String(registerId).toLowerCase();
    const alle = abschluesse.liste.filter((a) => a && (!a.status || a.status === 'fertig') && String(a.registerId || '').toLowerCase() === gesucht
      && a.businessDate === tag && !Number.isNaN(Date.parse(a.createdAt))).sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)));
    // KC-KASSE-ABSCHLUSS-IRRTUM (12.12.2026): als Irrtum gekennzeichnete Abschlüsse (ganz) zählen nicht als „gemacht“, sind aber sichtbar
    const rk = global.KCAbschlussVermerk?.berechne?.(abschluesse.liste, abschluesse.vermerke || []);
    const irrtum = (a) => rk?.proAbschluss?.get(a.closingId)?.irrtum || null;
    const l = alle.filter((a) => irrtum(a)?.umfang !== 'ganz');
    const zusatz = `${alle.some(irrtum) ? ` · ⚠ ${alle.filter(irrtum).length}× Irrtum` : ''}${rk?.offen?.get(gesucht) ? ` · Übertrag +${(Math.round(rk.offen.get(gesucht).betrag * 100) / 100).toFixed(2).replace('.', ',')} € offen` : ''}${l[0] && rk?.proAbschluss?.get(l[0].closingId)?.uebertragRein ? ' · Soll inkl. Übertrag' : ''}`;
    if (!l.length) return { stand: 'offen', text: `Tagesabschluss noch nicht gemacht${zusatz}`, farbe: alle.length ? '#b42318' : '#5b6572' };
    const uhr = new Date(l[0].createdAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    return { stand: 'fertig', text: `Tagesabschluss ✓ ${uhr}${l[0].operator ? ` (${l[0].operator})` : ''}${l[0].ausgeloest === 'fern' ? ' · von zu Hause' : ''}${l.length > 1 ? ` · ${l.length}×` : ''}${zusatz}`, farbe: '#166534' };
  }
  // KC-PCM-BARGELD-TAGESSTAND (07.12.2026, Wunsch Hansi „Entnahme, Trinkgeld etc. auch anzeigen, dann brauche ich nicht auf den Tagesabschluss
  // warten“): Summen je Kasse und Markttag aus /bargeld/tagesstand (Manager-Dienst; zu Hause derselbe Pfad aus dem Spiegel). Nur lesen.
  // Alter Mini-PC ohne diese Adresse oder nicht erreichbar → „unbekannt“, nie „keine“ (Regel 11).
  const BARGELD_URL = `http://${WS_HOST}:${WS_PORT}/bargeld/tagesstand`;
  let bargeld = { tage: null, geholtUm: 0 }; // tage null = unbekannt
  const euro = (n) => Number(n || 0).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
  async function holeBargeld() {
    try {
      const a = await fetch(BARGELD_URL, { cache: 'no-store' });
      if (!a.ok) throw new Error('HTTP ' + a.status);
      const d = await a.json();
      bargeld = { tage: d && d.tage && typeof d.tage === 'object' ? d.tage : null, geholtUm: Date.now() };
    } catch (e) { bargeld = { tage: null, geholtUm: Date.now() }; }
    try { renderStatusList(); } catch (e) { /* Anzeige darf den Monitor nie stoeren */ }
  }
  function bargeldHeute(registerId, jetzt) {
    if (!bargeld.tage) return { stand: 'unbekannt', entnahmen: null, trinkgeld: null, text: 'Entnahmen/Trinkgeld: unbekannt', farbe: '#5b6572' };
    const tag = bargeld.tage[markttagHeute(jetzt)] || {};
    const k = tag[String(registerId).toUpperCase()] || null;
    const entnahmen = k ? Number(k.entnahmen) || 0 : 0, trinkgeld = k ? Number(k.trinkgeld) || 0 : 0;
    const nE = k ? k.entnahmenAnzahl || 0 : 0;
    const text = `Entnahmen ${nE ? `${euro(entnahmen)} (${nE}×)` : 'keine'} · Trinkgeld ${k && k.trinkgeldAnzahl ? euro(trinkgeld) : 'keins'}`;
    return { stand: k ? 'da' : 'leer', entnahmen, trinkgeld, text, farbe: '#1e3a8a' };
  }
  // KC-PCM-WECHSELGELD-LIVE (08.12.2026, Wunsch Hansi „Bestätigung des Wechselgelds an der Kasse auch im Live-Monitor“):
  // Bestätigte Übergaben aus /cash-transfer-confirmations (Manager-Dienst, bestehender Endpunkt; zu Hause derselbe Pfad aus dem Spiegel).
  // Nur lesen. Zugeordnet nach dem Markttag der Übergabe (businessDate), sonst nach der Uhrzeit der Bestätigung (06:00–06:00).
  // Nicht abrufbar → „unbekannt“, nie „nicht bestätigt“ (Regel 11). Gleiche Übergabe-ID zählt nur einmal.
  const WECHSELGELD_URL = `http://${WS_HOST}:${WS_PORT}/cash-transfer-confirmations`;
  const WECHSELGELD_FENSTER_MS = 3 * 86400000; // nur die letzten Tage abfragen – der Dienst liefert ohne „since“ nur die ältesten 200
  let wechselgeld = { liste: null, geholtUm: 0 }; // liste null = unbekannt
  async function holeWechselgeld() {
    try {
      const seit = new Date(Date.now() - WECHSELGELD_FENSTER_MS).toISOString();
      const a = await fetch(`${WECHSELGELD_URL}?since=${encodeURIComponent(seit)}`, { cache: 'no-store' });
      if (!a.ok) throw new Error('HTTP ' + a.status);
      const d = await a.json();
      wechselgeld = { liste: Array.isArray(d && d.bestaetigungen) ? d.bestaetigungen : null, geholtUm: Date.now() };
    } catch (e) { wechselgeld = { liste: null, geholtUm: Date.now() }; }
    try { renderStatusList(); } catch (e) { /* Anzeige darf den Monitor nie stoeren */ }
  }
  function wechselgeldHeute(registerId, jetzt) {
    if (!Array.isArray(wechselgeld.liste)) return { stand: 'unbekannt', summe: null, anzahl: 0, text: 'Wechselgeld: unbekannt', farbe: '#5b6572' };
    const tag = markttagHeute(jetzt), gesucht = String(registerId).toLowerCase(), gesehen = new Set();
    const l = wechselgeld.liste.filter((b) => {
      if (!b || String(b.registerId || '').toLowerCase() !== gesucht) return false;
      const zeit = b.confirmedAt || b.receivedAt;
      const bTag = /^\d{4}-\d{2}-\d{2}$/.test(String(b.businessDate || '')) ? b.businessDate : (Number.isNaN(Date.parse(zeit)) ? null : markttagHeute(new Date(zeit)));
      if (bTag !== tag) return false;
      const id = b.transferId || b.eventId;
      if (id && gesehen.has(id)) return false;
      if (id) gesehen.add(id);
      return true;
    }).sort((x, y) => String(y.confirmedAt || y.receivedAt).localeCompare(String(x.confirmedAt || x.receivedAt)));
    if (!l.length) return { stand: 'offen', summe: 0, anzahl: 0, text: 'Wechselgeld noch nicht bestätigt', farbe: '#5b6572' };
    const summe = Math.round(l.reduce((s, b) => s + (Number(b.amount) || 0), 0) * 100) / 100;
    const z = Date.parse(l[0].confirmedAt || l[0].receivedAt);
    const uhr = Number.isNaN(z) ? '' : new Date(z).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    const zusatz = l.length > 1 ? ` (${l.length}×${uhr ? `, zuletzt ${uhr}` : ''})` : (uhr ? ` (${uhr})` : '');
    return { stand: 'bestaetigt', summe, anzahl: l.length, text: `Wechselgeld ✓ ${euro(summe)}${zusatz}`, farbe: '#166534' };
  }
  async function holeStandGeraete() {
    try {
      const a = await fetch(GERAETE_URL, { cache: 'no-store' });
      standGeraete = a.ok ? { ...(await a.json()), geholtUm: Date.now() } : null;
    } catch (e) { standGeraete = null; }
  }
  async function holeKopplung() {
    const geraeteFertig = holeStandGeraete();
    try {
      const antwort = await fetch(KOPPLUNG_URL, { cache: 'no-store' });
      if (!antwort.ok) throw new Error('HTTP ' + antwort.status);
      const daten = await antwort.json();
      const karte = new Map();
      (daten.kassen || []).forEach((k) => karte.set(String(k.kasse), k));
      const lebenszeichen = new Map();
      (Array.isArray(daten.lebenszeichen) ? daten.lebenszeichen : []).forEach((k) => { if (k && k.registerId) lebenszeichen.set(String(k.registerId), k); });
      kopplung = { dienstErreichbar: true, kassen: karte, lebenszeichen, lebenszeichenBekannt: Array.isArray(daten.lebenszeichen), fernmodus: daten.fernmodus || null, abgefragtUm: Date.now() };
    } catch (e) {
      kopplung = { dienstErreichbar: false, kassen: new Map(), lebenszeichen: new Map(), fernmodus: null, abgefragtUm: Date.now() };
    }
    await geraeteFertig;
    try { renderStatusList(); (global.registers || []).forEach((r) => updateStatusLed(r.id)); } catch (e) {}
    try { global.KCGeraeteLeiste?.aktualisieren?.(); } catch (e) { /* Leiste darf den Monitor nie stoeren */ }
  }
  // Eine Kasse gilt als verbunden, wenn der Dienst laeuft und sie dort als gekoppelt steht.
  // Gross-/Kleinschreibung spielt keine Rolle: der Dienst fuehrt sie unter dem Etikett, die
  // Oberflaeche unter der Kassen-ID - beim Verein sind das dieselben Werte, aber verlassen
  // sollte man sich darauf nicht.
  function istVerbunden(registerId) {
    if (kopplung.dienstErreichbar !== true) return false;
    const gesucht = String(registerId).toLowerCase();
    for (const [name, k] of kopplung.kassen) {
      if (String(name).toLowerCase() === gesucht && k.gekoppelt) return true;
    }
    return false;
  }

  let ws = null, reconnectTimer = null;
  const perRegister = new Map(); // registerId -> {lastSeenAt, lastActivityAt}
  // Bruecke Kasse -> KC System Check (kicc-program-heartbeat), siehe handleEvent.
  const BRIDGE_MIN_INTERVAL_MS = 45000;
  const bridgeLastSent = new Map(); // instanceId -> letzter Sendezeitpunkt
  function kasseHeartbeatInstanceId(payload) {
    const roh = String(payload?.instanceId || payload?.registerId || '').trim().toLowerCase();
    const id = roh.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
    return id || null;
  }
  const eventBuffer = [];
  let listView = null;

  // Klare Textstatusliste je Kasse (User-Wunsch: "wie eine Fritzbox-Datei") - ergänzt die
  // kleinen LEDs um eine gut lesbare Übersicht "Kasse 1: Angemeldet, Kasse 2: Keine Verbindung".
  function zeigeKasseninfo(registerId) {
    const register = (global.registers || []).find((r) => r.id === registerId);
    const entry = perRegister.get(registerId);
    const verbindung = kassenVerbindungen?.[registerId];
    const jetzt = Date.now();
    const zeile = (label, wert) => `<div style="display:flex;justify-content:space-between;gap:16px;padding:5px 0;border-bottom:1px solid #eee;"><span style="color:#666;">${label}</span><span style="font-weight:700;text-align:right;">${wert}</span></div>`;
    const alter = document.getElementById('kcKasseninfoOverlay');
    if (alter) alter.remove();
    const overlay = document.createElement('div');
    overlay.id = 'kcKasseninfoOverlay';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(7,17,31,.6);z-index:99996;display:flex;align-items:center;justify-content:center;';
    const box = document.createElement('div');
    box.style.cssText = 'background:#fff;border-radius:12px;padding:22px 26px;min-width:300px;max-width:90vw;box-shadow:0 10px 40px rgba(0,0,0,.3);';
    box.innerHTML = `
      <div style="font-size:1.2rem;font-weight:900;margin-bottom:12px;">${escLabel(register?.name || registerId)}</div>
      ${zeile('Kassen-ID', escLabel(registerId))}
      ${zeile('Geräteart', entry?.geraeteart ? escLabel(entry.geraeteart) : 'Noch keine Meldung erhalten')}
      ${zeile('Bediener', entry?.operator ? escLabel(entry.operator) : '—')}
      ${zeile('Verbindung', entry ? (jetzt - entry.lastSeenAt < 30000 ? '<span style="color:#166534;">Angemeldet</span>' : '<span style="color:#b91c1c;">Keine Verbindung</span>') : '<span style="color:#b91c1c;">Noch nie verbunden</span>')}
      ${entry ? zeile('Zuletzt gesehen', new Date(entry.lastSeenAt).toLocaleTimeString('de-DE')) : ''}
      ${verbindung ? zeile('Netzwerk-Port', verbindung.port) : ''}
      ${(() => { const bg = bargeldHeute(registerId); return bg.stand === 'unbekannt' ? zeile('Entnahmen / Trinkgeld', '<span style="color:#5b6572;">unbekannt</span>')
        : zeile('Entnahmen (heute)', euro(bg.entnahmen)) + zeile('Trinkgeld (heute)', euro(bg.trinkgeld)); })()}
      ${(() => { const wg = wechselgeldHeute(registerId); return zeile('Wechselgeld (heute)', `<span style="color:${wg.farbe};">🪙 ${escLabel(wg.text.replace(/^Wechselgeld:? ?/, '') || wg.text)}</span>`); })()}
      ${(() => { const ab = abschlussHeute(registerId); return zeile('Tagesabschluss', `<span style="color:${ab.farbe};">📒 ${escLabel(ab.text.replace(/^Tagesabschluss:? ?/, '') || ab.text)}</span>`); })()}
      <button type="button" id="kcKasseninfoClose" style="margin-top:14px;width:100%;padding:10px;font-weight:900;border-radius:8px;border:none;background:#166534;color:#fff;">Schließen</button>
    `;
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    document.getElementById('kcKasseninfoClose').addEventListener('click', () => overlay.remove());
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  }

  function renderStatusList() {
    const container = document.getElementById('kcLiveStatusList');
    if (!container) return;
    const all = global.registers || [];
    const jetzt = Date.now();
    container.innerHTML = all.map((r) => {
      if (!r.active) return `<div style="padding:6px 10px;color:#94a3b8;">${escLabel(r.name || r.id)}: <em>deaktiviert</em></div>`;
      const entry = perRegister.get(r.id);
      const seitMs = entry ? jetzt - entry.lastSeenAt : Infinity;
      let text, farbe;
      if (kopplung.dienstErreichbar === false) {
        text = 'Manager-Dienst antwortet nicht'; farbe = '#b91c1c';
      } else if (!istVerbunden(r.id)) {
        text = kopplung.dienstErreichbar === null ? 'wird geprüft …' : 'Nicht gekoppelt';
        farbe = kopplung.dienstErreichbar === null ? '#5b6572' : '#b91c1c';
      } else if (seitMs < 30000) {
        text = 'Verbunden · Kasse sendet'; farbe = '#166534';
      } else {
        // Verbunden bleibt verbunden. Dass gerade keine Kasse sendet, ist eine Angabe ueber den
        // VERKEHR, nicht ueber die Verbindung - am Tablet friert iOS die Seite im Hintergrund ein.
        text = entry?.standbySeit ? `Verbunden · Bildschirm aus (Standby seit ${new Date(entry.standbySeit).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })})`
          : entry ? 'Verbunden · zurzeit keine Meldungen' : 'Verbunden · noch keine Meldung';
        farbe = '#166534';
        // KC-F-M17 (22.12.2026, Prüfung fünf, Regel 11): „Verbunden“ heißt weiter „gekoppelt“ (Vorgabe, auch ohne geöffnete Kasse) –
        // GRÜN aber nur mit frischem Lebenszeichen vom Mini-PC. Vorher stand es nach Stunden ohne jede Meldung grün da, eine
        // abgestürzte Kasse wirkte in Ordnung. Bewertung wie in der Geräte-Leiste (KCGeraeteLeiste.kasseZustand, kein zweiter Maßstab):
        // frisch oder Standby → grün; kein Lebenszeichen mehr → orange mit „seit wann“; unbekannt → grau, nie grün.
        if (!entry?.standbySeit) {
          let lz = null; const gesucht = String(r.id).toLowerCase();
          for (const [k, v] of kopplung.lebenszeichen) if (String(k).toLowerCase() === gesucht) lz = v;
          const z = global.KCGeraeteLeiste?.kasseZustand?.({ dienst: true, fernmodus: kopplung.fernmodus, gekoppelt: true, lebenszeichen: lz });
          if (!z || kopplung.lebenszeichenBekannt !== true) { text = 'Verbunden (gekoppelt) · Lebenszeichen unbekannt (Mini-PC meldet sie nicht)'; farbe = '#5b6572'; }
          else if (z.farbe === 'rot') { text = `Verbunden (gekoppelt) · ${z.hinweis}`; farbe = '#b45309'; }
          else if (!['gruen', 'gruen-blink', 'blau'].includes(z.farbe)) { text = `Verbunden (gekoppelt) · ${z.hinweis}`; farbe = '#5b6572'; }
        }
      }
      const ab = abschlussHeute(r.id); // KC-PCM-ABSCHLUSS-LIVE
      const bg = bargeldHeute(r.id); // KC-PCM-BARGELD-TAGESSTAND
      const wg = wechselgeldHeute(r.id); // KC-PCM-WECHSELGELD-LIVE
      return `<div style="padding:6px 10px;font-weight:700;">${escLabel(r.name || r.id)}: <span style="color:${farbe};">${text}</span> <span data-kc-abschluss="${ab.stand}" style="color:${ab.farbe};white-space:nowrap;">· 📒 ${escLabel(ab.text)}</span> <span data-kc-bargeld="${bg.stand}" style="color:${bg.farbe};white-space:nowrap;">· 💶 ${escLabel(bg.text)}</span> <span data-kc-wechselgeld="${wg.stand}" style="color:${wg.farbe};white-space:nowrap;">· 🪙 ${escLabel(wg.text)}</span></div>`;
    }).join('');
  }

  // KC-PCM-LIVE-EINFACH (10.12.2026, Befund Hansi am Stand-PC: „jede Buchung 2 x im Live Monitor“): beim Wiederverbinden
  // (z. B. Bildschirm wieder an) konnte die alte Verbindung noch im Schließen sein; ihr spätes onclose startete eine
  // ZWEITE neue Verbindung, während die erste neue offen blieb - danach kam jedes Ereignis doppelt an. Jetzt gilt nur die
  // jeweils neueste Verbindung: die alte wird abgehängt und geschlossen, Nachrichten und onclose alter Verbindungen
  // zählen nicht mehr. Zusätzlich trägt die Liste kein Ereignis zweimal ein (siehe istSchonDa).
  function connect() {
    let s;
    try {
      s = new WebSocket(`ws://${WS_HOST}:${WS_PORT}/live-monitor`);
    } catch (e) { scheduleReconnect(); return; }
    const alt = ws; ws = s;
    if (alt && alt !== s) { try { alt.onmessage = null; alt.onclose = null; alt.onerror = null; alt.close(); } catch (e) { /* schon zu */ } }
    s.onmessage = (msg) => {
      if (s !== ws) return; // alte Verbindung: nichts mehr annehmen
      let evt = null;
      try { evt = JSON.parse(msg.data); } catch (e) { return; /* fehlerhafte Nachricht ignorieren */ }
      // KC-PCM-LIVE-LEDS Stufe 3: Verkehrspaket des Mini-PCs (Gerät/Zeit/Größe) - nur für die Geräte-Leiste, kein Ereignis,
      // nicht im Ereignisstrom, flackert selbst nicht.
      if (evt && evt.type === 'verkehr') { try { global.KCGeraeteLeiste?.verkehrPaket?.(evt.payload); } catch (e) { /* */ } return; }
      // KC-PCM-LIVE-LEDS: jede echte Meldung (auch Lebenszeichen) laesst die gelbe LED des Geraets einmal aufleuchten
      try { global.KCGeraeteLeiste?.verkehr?.(evt, String(msg.data || '').length); } catch (e) { /* Leiste darf den Monitor nie stoeren */ }
      try { handleEvent(evt); } catch (e) { /* fehlerhafte Nachricht ignorieren */ }
    };
    s.onclose = () => { if (s === ws) scheduleReconnect(); };
    s.onerror = () => { try { s.close(); } catch (e) {} };
  }
  function scheduleReconnect() {
    if (reconnectTimer) return;
    reconnectTimer = setTimeout(() => { reconnectTimer = null; connect(); }, 1200);
  }

  // Absicherung gegen Browser-Drosselung von Hintergrund-Tabs: sobald dieser Tab wieder
  // sichtbar wird (Nutzer wechselt zurück), sofort prüfen ob die Verbindung noch offen ist -
  // statt auf den regulären, in einem gedrosselten Tab selbst verzögerten Wiederverbindungs-
  // Timer zu warten.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
      if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
      connect();
    }
  });

  function handleEvent(evt) {
    const registerId = evt.payload?.registerId;
    // KC-WECHSELGELD-MELDUNGEN: "geschickt"/"bestaetigt" meldet der Mini-PC selbst (quelle mini-pc) -
    // das ist kein Lebenszeichen der Kasse und darf ihre LED/Status nicht auffrischen.
    if (registerId && evt.payload?.quelle !== 'mini-pc') {
      // Datenfluss-Melder (kc-datenfluss-melder.js): Kasse -> PC-Manager mitzählen, falls geladen
      try { global.KCDatenfluss?.kasse(registerId, evt); } catch (e) { /* Zählung darf den Monitor nie stören */ }
      const entry = perRegister.get(registerId) || {};
      entry.lastSeenAt = Date.now();
      if (evt.type !== 'heartbeat') entry.lastActivityAt = Date.now();
      entry.standbySeit = evt.type === 'screen_off' ? Date.now() : null; // KASSE-STANDBY: jede andere Meldung heisst "wieder wach"
      if (evt.payload?.geraeteart) entry.geraeteart = evt.payload.geraeteart;
      if (evt.payload?.operator) entry.operator = evt.payload.operator;
      if (evt.type === 'heartbeat') entry.training = !!evt.payload?.training; // KC-PCM-LIVE-LEDS: Wartung (Trainingsmodus) = blau
      if (evt.type === 'heartbeat') entry.update = !!evt.payload?.update;     // KC-PCM-LIVE-LEDS Stufe 2: Update wartet auf Ruhepause = blau
      // KC-PCM-LED-DETAILS (12.12.2026): Werte für das Infofenster der Geräte-Leiste – nur Technik (Akku, Antwortzeit, Version).
      if (evt.type === 'heartbeat') {
        if (evt.payload?.akku && typeof evt.payload.akku === 'object') entry.akku = { ...evt.payload.akku };
        if (typeof evt.payload?.antwortMs === 'number' && Number.isFinite(evt.payload.antwortMs)) { entry.antwortMs = evt.payload.antwortMs; entry.antwortUm = Date.now(); }
        if (evt.payload?.version) entry.version = String(evt.payload.version).slice(0, 40);
        entry.lebenszeichenUm = Date.now();
      }
      perRegister.set(registerId, entry);
      flashActivityLed(registerId);
      updateStatusLed(registerId);
    }
    if (evt.type !== 'heartbeat' && !istSchonDa(evt)) {
      eventBuffer.unshift(evt);
      sortiereNeuesteZuerst();
      if (eventBuffer.length > MAX_BUFFER) eventBuffer.length = MAX_BUFFER;
      updateCounter();
      renderGauge();
      if (listView && !listView.hidden) renderList();
    }
    // 10.09.2026 (Betreiber/KC System Check: "die fehlende Bruecke Manager -> Supabase
    // bauen"): der Companion-Heartbeat der Kasse kam bisher lokal beim Manager an und blieb
    // dort liegen - keine Weiterleitung an Supabase, KC Check bekam dadurch NIE etwas zu
    // sehen, egal was die Kasse sendete. Nur Heartbeats mit einer instanceId weiterreichen
    // (die von der Kasse gemeldete "kasse-01"/"kasse-02" - vgl. pos/kc-sync-live-event.js);
    // "fire and forget" wie der Rest der Live-Anzeige - ein Fehlschlag (Manager nicht bei
    // Supabase angemeldet, kein Netz) darf die lokale Kassenbedienung/-anzeige nie
    // beeintraechtigen.
    // 10.09.2026, ergaenzt (KC System Check kennt das genaue, produktive Format): neben
    // programId/instanceId/trafficTx braucht die Funktion zusaetzlich einen aktuellen
    // Zeitstempel, einen ONLINE-Status und einen je Aufruf einmaligen Nonce (Zufallswert) -
    // ohne die drei liesse sich der Heartbeat zwar empfangen, aber nicht sicher als echte,
    // neue, dieser Kasse zuzuordnende Bewegung verbuchen.
    // 09.12.2026 (KC System Check zeigte trotz laufender Kassen "Kasse 1/2: Telemetrie
    // vorbereitet"; in kicc_program_heartbeats stand nie ein kc-bilderkasse-Eintrag). Zwei
    // Fehler in dieser Bruecke:
    //  1. Das Lebenszeichen der Kasse (pos/kc-sync-live-event.js) enthaelt KEINE instanceId,
    //     nur die registerId ("KASSE-01"). Die Bedingung "nur mit instanceId" liess deshalb nie
    //     etwas durch. Jetzt: instanceId der Kasse, sonst die Kassen-Kennung (kasse-01).
    //  2. Der Zeitstempel ging als "timestamp" raus; die Edge Function liest nur "sentAt"
    //     bzw. "measuredAt" und antwortete mit 400 invalid_envelope.
    // Zero-Cost: hoechstens ein Aufruf je Kasse alle 45 s (Kasse meldet alle 15-30 s; der
    // System Check wertet bis 90 s als aktuell). Automatisierte Testlaeufe senden nichts.
    const bridgeId = kasseHeartbeatInstanceId(evt.payload);
    if (evt.type === 'heartbeat' && bridgeId && !global.navigator?.webdriver && global.KCSupabase?.istAngemeldet?.()) {
      const jetzt = Date.now();
      if (jetzt - (bridgeLastSent.get(bridgeId) || 0) >= BRIDGE_MIN_INTERVAL_MS) {
        bridgeLastSent.set(bridgeId, jetzt);
        const sentAt = new Date(jetzt).toISOString();
        global.KCSupabase.rufeEdgeFunktionAuf('kicc-program-heartbeat', {
          programId: 'kc-bilderkasse',
          instanceId: bridgeId,
          registerId: evt.payload.registerId || null,
          status: 'ONLINE',
          sentAt,
          measuredAt: sentAt,
          nonce: (global.crypto || crypto).randomUUID(),
          trafficTx: Number(evt.payload.trafficTx || 0),
          queueDepth: evt.payload.queueDepth ?? null,
          version: evt.payload.version || null,
        }).catch(() => { bridgeLastSent.delete(bridgeId); /* bewusst ignoriert - reine Anzeige-Weiterleitung, siehe oben */ });
      }
    }
  }

  // --- LED-Gruppen in der Kopfzeile, dynamisch aus window.registers ---
  function ledGroupsContainer() {
    let el = document.getElementById('kcLiveLedGroups');
    if (!el) {
      const meta = document.querySelector('.header-meta');
      if (!meta) return null;
      el = document.createElement('div');
      el.id = 'kcLiveLedGroups';
      el.className = 'kc-live-led-groups';
      el.setAttribute('aria-live', 'polite');
      meta.appendChild(el);
    }
    return el;
  }
  function renderLedGroups() {
    const container = ledGroupsContainer();
    if (!container) return;
    const all = (global.registers || []);
    const existingIds = new Set([...container.children].map((c) => c.dataset.registerId));
    const wantedIds = new Set(all.map((r) => r.id));
    // Verwaiste Gruppen entfernen (Kasse wurde tatsächlich GELÖSCHT, nicht nur deaktiviert).
    // KC-KOPFZEILE-KNOPF-BLEIBT: nur Kassen-Gruppen - der Knopf „Verbindungen prüfen“ liegt im selben Behälter und verschwand sonst alle paar Sekunden.
    [...container.children].forEach((c) => { if (c.dataset.registerId && !wantedIds.has(c.dataset.registerId)) c.remove(); });
    all.forEach((r) => {
      let group = container.querySelector(`.kc-live-led-group[data-register-id="${cssEscape(r.id)}"]`);
      if (!group) {
        group = document.createElement('div');
        group.className = 'kc-live-led-group';
        group.dataset.registerId = r.id;
        group.style.cursor = 'pointer';
        group.addEventListener('click', () => zeigeKasseninfo(r.id));
        container.insertBefore(group, [...container.children].find((c) => !c.dataset.registerId) || null); // Knopf bleibt hinten
      }
      group.title = r.name || r.id;
      group.classList.toggle('kc-live-led-group-inactive', !r.active);
      if (r.active) {
        // Nur bei Bedarf neu aufbauen - nicht bei jedem Aufruf, sonst würde eine gerade
        // laufende Aufblitz-Animation der Aktivitäts-LED abgeschnitten.
        if (!group.querySelector('.kc-live-led-pair')) {
          group.innerHTML = `<span class="kc-live-led-group-label">${escLabel(r.name || r.id)}</span><span class="kc-live-led-pair"><span class="kc-live-led kc-live-led-status"></span><span class="kc-live-led kc-live-led-activity"></span></span>`;
          updateStatusLed(r.id);
        } else {
          const label = group.querySelector('.kc-live-led-group-label');
          if (label) label.textContent = r.name || r.id;
        }
      } else {
        // Deaktiviert: rotes X statt der beiden LEDs, keine Verbindungsprüfung mehr nötig.
        group.innerHTML = `<span class="kc-live-led-group-label">${escLabel(r.name || r.id)}</span><span class="kc-live-led-inactive-mark" title="Kasse ist deaktiviert (Häkchen 'Aktiv' entfernt)">✕</span>`;
      }
    });
  }
  function escLabel(s) { return String(s).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c])); }
  function updateStatusLed(registerId) {
    const group = document.querySelector(`.kc-live-led-group[data-register-id="${cssEscape(registerId)}"]`);
    if (!group || group.classList.contains('kc-live-led-group-inactive')) return;
    const statusLed = group.querySelector('.kc-live-led-status');
    if (!statusLed) return;
    const entry = perRegister.get(registerId);
    statusLed.classList.remove('kc-live-gruen', 'kc-live-gelb', 'kc-live-rot');
    if (kopplung.dienstErreichbar === null) { statusLed.title = 'Verbindung wird geprüft …'; return; }
    if (kopplung.dienstErreichbar === false) {
      statusLed.classList.add('kc-live-rot');
      statusLed.title = 'Manager-Dienst antwortet nicht (Port 47392) - läuft das schwarze Fenster?';
      return;
    }
    if (!istVerbunden(registerId)) {
      statusLed.classList.add('kc-live-rot');
      statusLed.title = 'Diese Kasse ist nicht mit dem Manager gekoppelt';
      return;
    }
    // Ab hier: verbunden. Die LED bleibt gruen, auch wenn gerade nichts gesendet wird -
    // Verkehr zeigt die Aktivitaets-LED daneben an.
    statusLed.classList.add('kc-live-gruen');
    const alter = entry?.lastSeenAt ? Math.round((Date.now() - entry.lastSeenAt) / 1000) : null;
    statusLed.title = alter === null
      ? 'Verbunden (gekoppelt) - noch keine Meldung von dieser Kasse'
      : (alter < 30 ? 'Verbunden - Kasse sendet gerade' : `Verbunden - letzte Meldung vor ${alter} s`);
  }
  function flashActivityLed(registerId) {
    const group = document.querySelector(`.kc-live-led-group[data-register-id="${cssEscape(registerId)}"]`);
    const led = group?.querySelector('.kc-live-led-activity');
    if (!led) return;
    led.classList.remove('kc-live-aktiv'); void led.offsetWidth; led.classList.add('kc-live-aktiv');
  }
  function cssEscape(s) { return window.CSS?.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'); }

  // Alle LEDs regelmäßig auf "veraltet" prüfen, nicht nur bei eingehenden Ereignissen - sonst
  // bliebe eine tatsächlich getrennte Kasse fälschlich grün, bis zufällig wieder ein Ereignis kommt.
  holeKopplung();
  setInterval(holeKopplung, 5000);   // Verbindungsauskunft direkt beim Manager-Dienst
  holeAbschluesse();
  holeBargeld();
  setInterval(holeBargeld, ABSCHLUSS_TAKT_MS); // KC-PCM-BARGELD-TAGESSTAND: Entnahmen + Trinkgeld je Kasse
  setInterval(holeAbschluesse, ABSCHLUSS_TAKT_MS); // KC-PCM-ABSCHLUSS-LIVE: fertige Tagesabschlüsse (zu Hause aus dem Spiegel)
  holeWechselgeld();
  setInterval(holeWechselgeld, ABSCHLUSS_TAKT_MS); // KC-PCM-WECHSELGELD-LIVE: Wechselgeld-Bestätigungen der Kassen
  setInterval(() => { (global.registers || []).forEach((r) => updateStatusLed(r.id)); }, 5000);
  setInterval(renderLedGroups, 4000); // erkennt neu angelegte/gelöschte Kassen automatisch

  // --- Live-Monitor-Seite ---
  function pageEntry() {
    if (document.querySelector('[data-view="live-monitor"]')) return;
    const operation = document.querySelector('[data-nav-group="operation"] .nav-submenu');
    if (!operation) return;
    const btn = document.createElement('button');
    btn.className = 'nav'; btn.type = 'button'; btn.dataset.view = 'live-monitor';
    btn.textContent = 'Live-Monitor';
    operation.appendChild(btn);

    const section = document.createElement('section');
    section.className = 'view'; section.dataset.viewPanel = 'live-monitor'; section.hidden = true;
    section.innerHTML = `
      <div class="page-head"><div><h1>Live-Monitor</h1><p>Laufender Ereignisstrom aller Kassen - Verkäufe/Kommen-Gehen werden zusätzlich dauerhaft im Manager mitgeschrieben.</p></div></div>
      <div class="kc-live-gauge-row" id="kcLiveGaugeRow"></div>
      <div class="kc-live-status-list" id="kcLiveStatusList" style="margin-bottom:14px;"></div>
      <div class="kc-live-monitor-toolbar">
        <label>Kasse<select id="kcLiveFilterRegister"><option value="">Alle Kassen</option></select></label>
        <label>Art<select id="kcLiveFilterType"><option value="">Alle</option><option value="sale">Verkauf</option><option value="staff">Kommen/Gehen</option><option value="connection_lost">Verbindung verloren</option><option value="connection_regained">Verbindung wiederhergestellt</option><option value="screen_off">Bildschirm aus (Standby)</option><option value="screen_on">Bildschirm wieder an</option><option value="sold_out_changed">Ausverkauft-Änderung</option><option value="wechselgeld_geschickt">Wechselgeld geschickt</option><option value="wechselgeld_angezeigt">Wechselgeld-Fenster erschienen</option><option value="wechselgeld_spaeter">Wechselgeld auf „Später“</option><option value="wechselgeld_bestaetigt">Wechselgeld bestätigt</option><option value="nachricht_gesendet">Nachricht gesendet</option><option value="nachricht_angezeigt">Nachricht angezeigt</option><option value="nachricht_bestaetigt">Nachricht gelesen</option></select></label>
        <label>Bediener/Person<input id="kcLiveFilterOperator" type="text" placeholder="Name"></label>
        <label>Betrag von<input id="kcLiveFilterAmountMin" type="number" step="0.01"></label>
        <label>Betrag bis<input id="kcLiveFilterAmountMax" type="number" step="0.01"></label>
        <span class="kc-live-monitor-counter" id="kcLiveCounter">0 Ereignisse</span>
      </div>
      <div class="kc-live-monitor-list" id="kcLiveList"><p class="kc-live-empty">Noch keine Ereignisse in dieser Sitzung.</p></div>
    `;
    document.querySelector('.content')?.appendChild(section);
    listView = section;

    ['kcLiveFilterRegister', 'kcLiveFilterType', 'kcLiveFilterOperator', 'kcLiveFilterAmountMin', 'kcLiveFilterAmountMax']
      .forEach((id) => document.getElementById(id).addEventListener('input', renderList));

    btn.onclick = () => {
      document.querySelectorAll('.nav').forEach((x) => x.classList.toggle('active', x === btn));
      document.querySelectorAll('.view').forEach((x) => { const active = x.dataset.viewPanel === 'live-monitor'; x.classList.toggle('active', active); x.hidden = !active; });
      fillRegisterFilter();
      ladeHistorieEinmalig();
      renderList();
      renderStatusList();
      renderGauge();
    };
  }

  // EINE Stelle bestimmt die Reihenfolge - immer neueste zuerst.
  //
  // BEFUND 02.09.2026 (aus einem Bildschirmfoto des Betreibers): oben standen die drei
  // Verkaeufe neueste-zuerst, darunter die Verbindungsmeldungen aelteste-zuerst. Ursache: die
  // nachgeladene Vorgeschichte kommt vom Manager bereits neueste-zuerst und wurde hier noch
  // einmal umgedreht. Zwei Stellen wussten die Reihenfolge, beide nur halb.
  // Jetzt sortiert eine einzige Funktion nach jedem Einfuegen, egal woher das Ereignis kam.
  // Ereignisse ohne verwertbaren Zeitstempel bleiben, wo sie sind, statt nach ganz unten zu
  // rutschen - eine fehlende Zeit ist kein Grund, ein Ereignis zu verstecken.
  function zeitpunktVon(evt) {
    const roh = evt && (evt.receivedAt || evt.timestamp || evt.zeit);
    const t = roh ? new Date(roh).getTime() : NaN;
    return Number.isFinite(t) ? t : null;
  }
  // KC-PCM-LIVE-EINFACH: dasselbe Ereignis (gleiche Art, gleicher Eingang beim Manager, gleicher Inhalt) nur einmal.
  // Der Eingangszeitpunkt (receivedAt) kommt vom Manager-Dienst und ist live und im Verlauf derselbe.
  function ereignisSchluessel(e) {
    let inhalt = ''; try { inhalt = JSON.stringify(e.payload ?? null); } catch (x) { inhalt = ''; }
    return `${e.type}|${e.receivedAt || ''}|${inhalt}`;
  }
  function istSchonDa(e) {
    if (!e || !e.receivedAt) return false; // ohne Eingangszeit nicht sicher vergleichbar - lieber zeigen als verschlucken
    const k = ereignisSchluessel(e);
    return eventBuffer.some((x) => x && x.receivedAt === e.receivedAt && ereignisSchluessel(x) === k);
  }
  function sortiereNeuesteZuerst() {
    eventBuffer.sort((a, b) => {
      const za = zeitpunktVon(a); const zb = zeitpunktVon(b);
      if (za === null && zb === null) return 0;
      if (za === null) return -1;   // ohne Zeit: oben lassen, nicht wegsortieren
      if (zb === null) return 1;
      return zb - za;
    });
  }

  // Lädt beim allerersten Öffnen dieser Seite die zuletzt gespeicherten Ereignisse aus dem
  // Manager nach. Läuft nur EINMAL pro Sitzung - danach übernehmen die live über WebSocket
  // eintreffenden Ereignisse nahtlos.
  let historieGeladen = false;
  async function ladeHistorieEinmalig() {
    if (historieGeladen) return;
    historieGeladen = true;
    try {
      const antwort = await fetch(`http://${WS_HOST}:${WS_PORT}/live-event-log?limit=200`);
      if (!antwort.ok) return;
      const daten = await antwort.json();
      // NICHT mehr umdrehen: der Manager liefert bereits neueste zuerst. Einsortiert wird
      // ueber sortiereNeuesteZuerst() - dadurch landet die Vorgeschichte auch dann richtig,
      // wenn waehrend des Nachladens schon live etwas hereinkam.
      // KC-PCM-LIVE-EINFACH: was während des Nachladens schon live kam, nicht ein zweites Mal
      eventBuffer.push(...(daten.events || []).filter((e) => e && !istSchonDa(e)));
      sortiereNeuesteZuerst();
      if (eventBuffer.length > MAX_BUFFER) eventBuffer.length = MAX_BUFFER;
      updateCounter();
      if (listView && !listView.hidden) renderList();
      renderGauge();
    } catch (e) { /* Manager gerade nicht erreichbar - Live-Monitor funktioniert trotzdem, nur ohne Vorgeschichte */ }
  }

  // --- Verkehrsanzeige (Zeigerinstrument): wie viele Ereignisse kamen in der letzten Minute an ---
  function gaugeContainer() {
    // KC-PCM-LIVE-LEDS: das Instrument bekommt ein eigenes Feld - die Reihe teilt es sich mit der Geraete-Leiste
    const reihe = document.getElementById('kcLiveGaugeRow');
    if (!reihe) return null;
    let el = document.getElementById('kcLiveGaugeBox');
    if (!el) { el = document.createElement('div'); el.id = 'kcLiveGaugeBox'; el.className = 'kc-live-gauge-box'; reihe.prepend(el); }
    return el;
  }
  function renderGauge() {
    const row = gaugeContainer();
    if (!row) return;
    const jetzt = Date.now();
    const letzteMinute = eventBuffer.filter((e) => jetzt - new Date(e.receivedAt || jetzt).getTime() < 60000).length;
    // Skala 0-20 Ereignisse/Minute deckt einen sehr regen Marktstand ab - alles darüber zeigt voll aus.
    const anteil = Math.min(1, letzteMinute / 20);
    const winkel = -90 + anteil * 180; // -90° (links, leer) bis +90° (rechts, voll)
    const farbe = letzteMinute === 0 ? '#94a3b8' : letzteMinute < 6 ? '#166534' : letzteMinute < 14 ? '#b45309' : '#b91c1c';
    row.innerHTML = `
      <div class="kc-live-gauge">
        <svg viewBox="0 0 200 120" width="200" height="120">
          <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="#e2e8f0" stroke-width="14" stroke-linecap="round"/>
          <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="${farbe}" stroke-width="14" stroke-linecap="round"
                stroke-dasharray="${anteil * 251.3} 251.3"/>
          <line x1="100" y1="100" x2="${100 + 65 * Math.sin(winkel * Math.PI / 180)}" y2="${100 - 65 * Math.cos(winkel * Math.PI / 180)}"
                stroke="#1c2430" stroke-width="3" stroke-linecap="round"/>
          <circle cx="100" cy="100" r="6" fill="#1c2430"/>
        </svg>
        <div class="kc-live-gauge-label"><b>${letzteMinute}</b> Ereignis${letzteMinute === 1 ? '' : 'se'}/Min.</div>
      </div>`;
  }
  setInterval(renderGauge, 5000); // auch ohne neue Ereignisse regelmäßig aktualisieren (Anzeige soll wieder absinken)
  function fillRegisterFilter() {
    const sel = document.getElementById('kcLiveFilterRegister');
    if (!sel) return;
    const current = sel.value;
    const opts = (global.registers || []).map((r) => `<option value="${escLabel(r.id)}">${escLabel(r.name || r.id)}</option>`).join('');
    sel.innerHTML = '<option value="">Alle Kassen</option>' + opts;
    sel.value = current;
  }
  function updateCounter() {
    const counter = document.getElementById('kcLiveCounter');
    if (counter) counter.textContent = `${eventBuffer.length} Ereignis${eventBuffer.length === 1 ? '' : 'se'} in dieser Sitzung`;
  }
  function renderList() {
    const list = document.getElementById('kcLiveList');
    if (!list) return;
    const fRegister = document.getElementById('kcLiveFilterRegister')?.value || '';
    const fType = document.getElementById('kcLiveFilterType')?.value || '';
    const fOperator = (document.getElementById('kcLiveFilterOperator')?.value || '').toLowerCase();
    const fMin = parseFloat(document.getElementById('kcLiveFilterAmountMin')?.value);
    const fMax = parseFloat(document.getElementById('kcLiveFilterAmountMax')?.value);
    const rows = eventBuffer.filter((evt) => {
      const p = evt.payload || {};
      if (fRegister && p.registerId !== fRegister) return false;
      if (fType && evt.type !== fType) return false;
      const person = (p.operator || p.personName || '').toLowerCase();
      if (fOperator && !person.includes(fOperator)) return false;
      const amount = typeof p.due === 'number' ? p.due : null;
      if (!isNaN(fMin) && (amount === null || amount < fMin)) return false;
      if (!isNaN(fMax) && (amount === null || amount > fMax)) return false;
      return true;
    });
    if (!rows.length) { list.innerHTML = '<p class="kc-live-empty">Keine Ereignisse für diese Filter.</p>'; return; }
    list.innerHTML = rows.map(renderRow).join('');
  }
  // KC-WECHSELGELD-MELDUNGEN: Weg des Wechselgelds in der Auflistung sichtbar machen
  // (geschickt vom Mini-PC -> Fenster an der Kasse erschienen -> ggf. "Später" -> bestätigt).
  const WECHSELGELD_TEXTE = {
    wechselgeld_geschickt: ['📤', 'Wechselgeld an die Kasse geschickt', 'kc-live-row-staff'],
    wechselgeld_angezeigt: ['📥', 'Wechselgeld-Fenster an der Kasse erschienen', 'kc-live-row-staff'],
    wechselgeld_spaeter: ['⏸', 'Wechselgeld auf „Später“ gesetzt – noch nicht bestätigt', 'kc-live-row-storno'],
    wechselgeld_bestaetigt: ['✅', 'Wechselgeld bestätigt', 'kc-live-row-staff']
  };
  // KC-KASSE-NACHRICHT: Nachricht vom Kassenwart an eine Kasse (gesendet → an der Kasse angezeigt → gelesen)
  const NACHRICHT_TEXTE = {
    nachricht_gesendet: ['💬', 'Nachricht gesendet', 'kc-live-row-staff'],
    nachricht_angezeigt: ['👀', 'Nachricht an der Kasse angezeigt', 'kc-live-row-staff'],
    nachricht_bestaetigt: ['✅', 'Nachricht gelesen', 'kc-live-row-staff'],
    nachricht_status: ['⚠️', 'Nachricht konnte an der Kasse nicht angezeigt werden (Kasse-Update fehlt)', 'kc-live-row-storno']
  };
  // KC-KASSE-MITGLIEDER-NACHRICHT (11.12.2026): persönliche Nachricht – ohne Text, dafür an wen bzw. wer gelesen hat (Pseudonym)
  function nachrichtPersoenlich(typ, p) {
    if (!p || !p.persoenlich) return '';
    if (typ === 'nachricht_gesendet') return escLabel(p.empfaenger === 'alle' ? ' · persönlich an alle, die sich anmelden' : ` · persönlich an ${p.empfaenger || '?'} Mitglied(er)`);
    return p.fuer ? escLabel(' · für ' + String(p.fuer).slice(0, 60)) : '';
  }
  function wechselgeldZeile(evt, time, registerLabel) {
    const p = evt.payload || {};
    const [icon, text, klasse] = WECHSELGELD_TEXTE[evt.type];
    const betrag = typeof p.betrag === 'number' && isFinite(p.betrag) ? ' ' + p.betrag.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' }) : '';
    const art = p.art === 'topup' ? ' (Nachschub)' : '';
    return `<div class="kc-live-row ${klasse}"><time>${time}</time><span>${escLabel(registerLabel)}</span><span></span><span>${icon} ${escLabel(text)}${escLabel(betrag)}${escLabel(art)}</span><span></span></div>`;
  }
  function renderRow(evt) {
    const p = evt.payload || {};
    const time = new Date(evt.receivedAt || Date.now()).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const registerLabel = (global.registers || []).find((r) => r.id === p.registerId)?.name || p.registerId || '';
    if (evt.type === 'staff') {
      // Der Abmeldegrund ("krank geworden", "früher entlassen") wird an der Kasse miterfasst,
      // wurde hier aber nicht angezeigt: man sah nur "Einhorn - Gehen" und musste sich den
      // Grund anderswo suchen. Er steht jetzt in der letzten Spalte, wo bisher nichts stand.
      const grund = p.shiftReason ? escLabel(p.shiftReason) : '';
      return `<div class="kc-live-row kc-live-row-staff"><time>${time}</time><span>${escLabel(registerLabel)}</span><span>${escLabel(p.personName || '')}</span><span>${p.kind === 'in' ? 'Kommen' : 'Gehen'}</span><span class="kc-live-grund">${grund}</span></div>`;
    }
    if (evt.type === 'connection_lost' || evt.type === 'connection_regained') {
      const verloren = evt.type === 'connection_lost';
      return `<div class="kc-live-row ${verloren ? 'kc-live-row-storno' : 'kc-live-row-staff'}"><time>${time}</time><span>${escLabel(registerLabel)}</span><span></span><span>${verloren ? '🔴 Verbindung verloren' : '🟢 Verbindung wiederhergestellt'}</span><span></span></div>`;
    }
    if (evt.type === 'screen_off' || evt.type === 'screen_on') { // KASSE-STANDBY: Bildschirm des Tablets aus/an - kein Verbindungsabbruch
      return `<div class="kc-live-row kc-live-row-staff"><time>${time}</time><span>${escLabel(registerLabel)}</span><span></span><span>${evt.type === 'screen_off' ? '🌙 Bildschirm aus (Standby)' : '☀️ Bildschirm wieder an'}</span><span></span></div>`;
    }
    if (WECHSELGELD_TEXTE[evt.type]) return wechselgeldZeile(evt, time, registerLabel);
    if (NACHRICHT_TEXTE[evt.type]) { // KC-KASSE-NACHRICHT
      const [icon, text, klasse] = NACHRICHT_TEXTE[evt.type];
      return `<div class="kc-live-row ${klasse}"><time>${time}</time><span>${escLabel(registerLabel)}</span><span></span><span>${icon} ${escLabel(text)}${p.text ? `: „${escLabel(String(p.text).slice(0, 200))}“` : ''}${nachrichtPersoenlich(evt.type, p)}</span><span></span></div>`;
    }
    if (evt.type === 'sold_out_changed') {
      let artikelName = p.articleId;
      try { artikelName = (JSON.parse(localStorage.getItem('kcm_articles') || '[]').find((a) => a.id === p.articleId) || {}).name || p.articleId; } catch (e) { /* Fallback: Artikel-ID anzeigen */ }
      return `<div class="kc-live-row ${p.soldOut ? 'kc-live-row-storno' : 'kc-live-row-staff'}"><time>${time}</time><span>${escLabel(registerLabel)}</span><span></span><span>${p.soldOut ? '🚫 Ausverkauft: ' : '✅ Wieder verfügbar: '}${escLabel(artikelName)}</span><span></span></div>`;
    }
    const isStorno = p.isPayout || (typeof p.due === 'number' && p.due < 0);
    const methodLabel = { bar: 'Bar', card: 'Karte', account: 'Konto', personal: 'Personal' }[p.method] || (p.method || '');
    const amount = typeof p.due === 'number' ? p.due.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' }) : '';
    return `<div class="kc-live-row ${isStorno ? 'kc-live-row-storno' : ''}"><time>${time}</time><span>${escLabel(registerLabel)}</span><span>${escLabel(p.operator || '')}</span><span>${isStorno ? 'Storno/Auszahlung · ' : ''}${escLabel(methodLabel)}${p.itemCount ? ` · ${p.itemCount} Pos.` : ''}</span><span class="kc-live-amount">${amount}</span></div>`;
  }

  // --- Tablet-Verbindungsadressen im "Kassen"-Bereich anzeigen ---
  // Die Einrichtungsdatei (KC_Sync_Einrichtung_starten.ps1) legt beim Einrichten eine kleine
  // JSON-Datei mit den fertigen Adressen je Kasse an - hier wird sie gelesen und neben der
  // passenden Kassen-Karte angezeigt, nach Position zugeordnet (1. Karte = Kasse 1 usw.), damit
  // der Betreiber die Adresse jederzeit im PC Manager wiederfindet, statt sie sich aus dem
  // Einrichtungsfenster merken zu müssen.
  let kassenVerbindungen = null;
  async function ladeKassenVerbindungen() {
    try {
      const res = await fetch('kassen-verbindungen.json', { cache: 'no-store' });
      if (res.ok) kassenVerbindungen = await res.json();
    } catch (e) { /* Datei existiert (noch) nicht oder Einrichtung liegt vor dieser Funktion - kein Fehler */ }
  }
  function zeigeVerbindungsadressen() {
    if (!kassenVerbindungen) return;
    document.querySelectorAll('.register-card[data-register-index]').forEach((card) => {
      const index = Number(card.dataset.registerIndex);
      const register = (global.registers || [])[index];
      if (!register) return;
      const alt = card.querySelector('.kc-tablet-adresse');
      // Zwei Formate: neu (Kassen-Start KS-01) { kassen:[{id, qrAdresse, ...}] }, alt { "KASSE-01": {url} }.
      const ausListe = Array.isArray(kassenVerbindungen.kassen)
        ? kassenVerbindungen.kassen.find((k) => String(k.id) === String(register.id)) : null;
      const eintrag = ausListe ? (ausListe.qrAdresse ? { url: ausListe.qrAdresse } : null) : kassenVerbindungen[register.id];
      if (alt && alt.dataset.fuerId === register.id) return; // schon korrekt angezeigt, nichts zu tun
      if (alt) alt.remove(); // Kassen-ID der Karte hat sich geändert (z.B. umbenannt) - neu aufbauen

      const block = document.createElement('div');
      block.className = 'kc-tablet-adresse';
      block.dataset.fuerId = register.id;
      block.style.cssText = 'margin-top:8px;padding:8px;border-radius:6px;font-size:.82rem;';
      if (eintrag) {
        block.style.background = '#f0f7ff';
        block.innerHTML = `<div style="font-weight:700;margin-bottom:4px;">Tablet-Adresse für ${escLabel(register.id)} (einmalig auf dem Tablet öffnen – bequemer: <a href="kassen-zettel.html" target="_blank">QR-Zettel drucken</a>):</div><div style="word-break:break-all;font-family:monospace;">${escLabel(eintrag.url)}</div><button type="button" style="margin-top:6px;padding:4px 10px;">In Zwischenablage kopieren</button>`;
        block.querySelector('button').onclick = (ev) => {
          ev.stopPropagation();
          navigator.clipboard?.writeText(eintrag.url).then(() => { block.querySelector('button').textContent = 'Kopiert!'; setTimeout(() => { const b = block.querySelector('button'); if (b) b.textContent = 'In Zwischenablage kopieren'; }, 2000); });
        };
      } else {
        // Klarer Hinweis statt stillschweigend nichts zu zeigen (User-Wunsch: "logisch und
        // auffindbar, sonst Chaos") - diese Kassen-ID hat keine passende Hintergrund-Instanz.
        block.style.background = '#fef3c7';
        block.textContent = `Keine Tablet-Adresse für "${register.id}" hinterlegt - die Kassen-ID in der Kassenverwaltung muss genau einer der bei der Einrichtung angelegten Kassen entsprechen (z. B. KASSE-01, KASSE-02, KASSE-03).`;
      }
      card.appendChild(block);
    });
  }
  ladeKassenVerbindungen().then(zeigeVerbindungsadressen);
  setInterval(() => { zeigeVerbindungsadressen(); renderLedGroups(); renderStatusList(); }, 3000); // erfasst auch neu gerenderte Karten und geänderte "Aktiv"-Häkchen

  function mount() {
    renderLedGroups();
    pageEntry();
    connect();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  // KC-PCM-LED-DETAILS: Uhrzeit der letzten Buchung einer Kasse aus dem Ereignisstrom - nur der Zeitpunkt (ms), kein Betrag, kein Bon.
  function letzteBuchung(registerId) {
    const gesucht = String(registerId || '').toLowerCase();
    let neueste = null;
    for (const e of eventBuffer) {
      if (!e || e.type !== 'sale' || String(e.payload?.registerId || '').toLowerCase() !== gesucht) continue;
      const z = zeitpunktVon(e);
      if (z !== null && (neueste === null || z > neueste)) neueste = z;
    }
    return neueste;
  }
  global.KCLiveMonitor = {
    version: '0.9.2',
    // KC-PCM-LIVE-LEDS: nur lesen - dieselben Daten, die auch die Kopfzeilen-LEDs benutzen
    zustand: () => ({ dienstErreichbar: kopplung.dienstErreichbar, kassen: kopplung.kassen, lebenszeichen: kopplung.lebenszeichen,
      fernmodus: kopplung.fernmodus, abgefragtUm: kopplung.abgefragtUm, perRegister, standGeraete, abschluesse, bargeld, wechselgeld }),
    abschlussHeute, // KC-PCM-ABSCHLUSS-LIVE: nur lesen
    bargeldHeute, // KC-PCM-BARGELD-TAGESSTAND: nur lesen
    wechselgeldHeute, // KC-PCM-WECHSELGELD-LIVE: nur lesen
    zeigeKasseninfo,
    letzteBuchung, // KC-PCM-LED-DETAILS: nur die Uhrzeit
  };
})(window);
