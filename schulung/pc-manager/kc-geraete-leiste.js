// KC PC-Manager – Geräte-Leiste (KC-PCM-LIVE-LEDS, Stufe 1) · 06.12.2026
//
// Wunsch Hansi: „Die Objekte in eine waagerechte Linie. Mini-PC-LED, darunter die gelbe flackernde Datenverkehr-LED, daneben
// die Kassen mit der Verbindungs-LED, darunter die flackernden gelben usw. Rot keine Verbindung, Blau Wartung, Grau nicht
// verbunden, Grün verbunden.“ – „Grün blinkend, wenn Bildschirm Standby.“ – „Lebenszeichen ja, auch klein auf der Startseite.
// Alles ordentlich gebaut und ausgerichtet, bedienerfreundlich, logisch, kein unnötiger Platz.“
// Konzept: KONZEPT_LIVE_MONITOR_LEDS.md
//
// KEIN Parallel-Core: Alle Daten kommen aus dem vorhandenen Live-Monitor (kc-live-monitor.js): Kopplungsauskunft und
// Lebenszeichen des Manager-Dienstes (/kassen-verbindungen, zu Hause der Spiegel der Stand-Brücke) und die Meldungen der
// Live-Monitor-Leitung. Hier wird nur entschieden, welche Farbe eine LED hat, und gezeichnet.
//
// Regel 5 (Status und Verkehr getrennt): Die obere LED zeigt nur den Verbindungszustand. Die untere gelbe LED leuchtet NUR,
// wenn über die Live-Monitor-Leitung wirklich eine Meldung dieses Geräts ankam – je Meldung ein kurzer Impuls, in der
// Reihenfolge der Ankunft. Kein Zufall, keine Endlosschleife. Die eigenen Abfragen des PC-Managers zählen nicht.
// Regel 11: Ohne Antwort ist nichts grün („prüft …“), ein zu alter Stand zu Hause heißt „unbekannt“.
// Regel 4: Die Kassen kommen aus der Kassenverwaltung (window.registers), keine fest eingebauten Geräte.
(function (global) {
  'use strict';
  const VERSION = '1.0.0';
  const FRISCH_SEK = 45;              // Lebenszeichen alle 15 s – wie „Verbindung prüfen“ (kc-verbindung-pruefen.js)
  const SPIEGEL_ZU_ALT_SEK = 120;     // wie VERALTET_SEK im Fernmodus
  const IMPULS_MS = 45, PAUSE_MS = 45, IMPULS_LANG_MS = 90, LANG_AB_BYTES = 2048, STAU_MAX_MS = 1500;
  const doc = global.document;

  // ---------------------------------------------------------------- Zustände (reine Funktionen, getestet)
  // farbe: gruen · gruen-blink · blau · grau · pruefen · rot
  const dauer = (sek) => (sek < 90 ? `${sek} s` : sek < 5400 ? `${Math.round(sek / 60)} Min.` : `${Math.round(sek / 3600)} Std.`);

  function miniPcZustand({ dienst, fernmodus }) {
    if (dienst === null || dienst === undefined) return { farbe: 'pruefen', wort: 'prüft …', hinweis: 'Verbindung zum Mini-PC wird geprüft' };
    if (dienst === false) return { farbe: 'rot', wort: 'keine Verbindung', hinweis: fernmodus === false || fernmodus === undefined
      ? 'Der Manager-Dienst auf dem Mini-PC antwortet nicht (Port 47392) – ist das schwarze Fenster offen?'
      : 'Keine Verbindung zum Stand über das Internet' };
    if (fernmodus) {
      const alt = Math.max(0, Number(fernmodus.sekundenAlt) || 0);
      if (alt > SPIEGEL_ZU_ALT_SEK) return { farbe: 'rot', wort: 'keine Meldung', hinweis: `Der Stand hat sich seit ${dauer(alt)} nicht gemeldet – Mini-PC aus oder ohne Internet?` };
      return { farbe: 'gruen', wort: 'über Internet', hinweis: `Verbunden über das Internet – letzte Meldung vom Stand vor ${dauer(alt)}` };
    }
    return { farbe: 'gruen', wort: 'verbunden', hinweis: 'Manager-Dienst auf dem Mini-PC antwortet' };
  }

  function kasseZustand({ dienst, fernmodus, gekoppelt, lebenszeichen, training }) {
    if (dienst === null || dienst === undefined) return { farbe: 'pruefen', wort: 'prüft …', hinweis: 'Verbindung wird geprüft' };
    if (dienst === false) return { farbe: 'rot', wort: 'keine Verbindung', hinweis: 'Der Mini-PC antwortet nicht – der Zustand der Kasse ist darum unbekannt' };
    if (fernmodus && Number(fernmodus.sekundenAlt) > SPIEGEL_ZU_ALT_SEK) {
      return { farbe: 'pruefen', wort: 'unbekannt', hinweis: `Der letzte Stand vom Mini-PC ist ${dauer(Math.round(Number(fernmodus.sekundenAlt)))} alt – ob die Kasse jetzt verbunden ist, lässt sich nicht sagen` };
    }
    if (!gekoppelt) return { farbe: 'grau', wort: 'nicht gekoppelt', hinweis: 'Diese Kasse ist nicht mit dem Mini-PC gekoppelt' };
    if (!lebenszeichen) return { farbe: 'grau', wort: 'nicht verbunden', hinweis: 'Seit dem Start des Mini-PCs hat sich diese Kasse noch nicht gemeldet' };
    const sek = Math.max(0, Number(lebenszeichen.zuletztGehoertVorSek) || 0);
    if (lebenszeichen.standby) return { farbe: 'gruen-blink', wort: 'Bildschirm aus', hinweis: 'Verbunden – der Bildschirm des Tablets ist aus (Standby). Sobald jemand es anfasst, meldet es sich wieder.' };
    if (sek <= FRISCH_SEK) {
      if (training) return { farbe: 'blau', wort: 'Training', hinweis: `Wartung: Die Kasse ist im Trainingsmodus – zuletzt gehört vor ${dauer(sek)}` };
      return { farbe: 'gruen', wort: 'verbunden', hinweis: `Verbunden – zuletzt gehört vor ${dauer(sek)}` };
    }
    return { farbe: 'rot', wort: 'keine Verbindung', hinweis: `Kein Lebenszeichen seit ${dauer(sek)} – ist die Kasse noch geöffnet?` };
  }

  // ---------------------------------------------------------------- Geräte (aus der Kassenverwaltung)
  const klein = (s) => String(s ?? '').toLowerCase();
  function suche(karte, id) {
    if (!karte) return null;
    const g = klein(id);
    for (const [k, v] of karte) if (klein(k) === g) return v;
    return null;
  }
  function geraete() {
    const liste = [{ schluessel: 'mini-pc', art: 'mini', name: 'Mini-PC', symbol: '🖥️' }];
    (global.registers || []).filter((r) => r && r.active !== false && r.id).forEach((r) => {
      liste.push({ schluessel: 'kasse:' + klein(r.id), art: 'kasse', registerId: r.id, name: r.name || r.id, symbol: '🧾' });
    });
    return liste;
  }
  function zustandVon(g) {
    const z = global.KCLiveMonitor?.zustand?.() || {};
    if (g.art === 'mini') return miniPcZustand({ dienst: z.dienstErreichbar, fernmodus: z.fernmodus });
    const kopplung = suche(z.kassen, g.registerId);
    const lz = suche(z.lebenszeichen, g.registerId);
    const eintrag = suche(z.perRegister, g.registerId);
    return kasseZustand({ dienst: z.dienstErreichbar, fernmodus: z.fernmodus, gekoppelt: !!kopplung?.gekoppelt, lebenszeichen: lz, training: !!eintrag?.training });
  }

  // ---------------------------------------------------------------- Datenverkehr: echte Impulse je Gerät
  const reduziert = () => { try { return global.matchMedia?.('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const impulse = new Map();          // schluessel -> {frei, ruhigTimer}
  function impuls(schluessel, lang) {
    const leds = doc.querySelectorAll(`.kc-gl-geraet[data-schluessel="${schluessel}"] .kc-gl-verkehr`);
    if (!leds.length) return;
    const p = impulse.get(schluessel) || { frei: 0, ruhig: 0 };
    impulse.set(schluessel, p);
    if (reduziert()) {                 // ruhiges Leuchten, solange Verkehr fließt
      leds.forEach((l) => l.classList.add('an'));
      clearTimeout(p.ruhig); p.ruhig = setTimeout(() => leds.forEach((l) => l.classList.remove('an')), 800);
      return;
    }
    const jetzt = global.performance ? global.performance.now() : Date.now();
    const start = Math.max(jetzt, p.frei);
    if (start - jetzt > STAU_MAX_MS) return;   // Stau: die LED ist ohnehin fast durchgehend an
    const an = lang ? IMPULS_LANG_MS : IMPULS_MS;
    p.frei = start + an + PAUSE_MS;
    setTimeout(() => {
      leds.forEach((l) => l.classList.add('an'));
      setTimeout(() => leds.forEach((l) => l.classList.remove('an')), an);
    }, start - jetzt);
  }
  // Aufgerufen vom Live-Monitor für JEDE Meldung, die über die Leitung ankommt (auch Lebenszeichen).
  function verkehr(evt, bytes) {
    const lang = Number(bytes) > LANG_AB_BYTES;
    zaehler.push(Date.now());
    impuls('mini-pc', lang);           // alles läuft über den Mini-PC
    const id = evt?.payload?.registerId || evt?.registerId;
    if (id) impuls('kasse:' + klein(id), lang);
  }
  const zaehler = [];                  // Zeitpunkte der letzten Minute – für die Zahl neben der Überschrift
  function meldungenLetzteMinute() {
    const grenze = Date.now() - 60000;
    while (zaehler.length && zaehler[0] < grenze) zaehler.shift();
    return zaehler.length;
  }

  // ---------------------------------------------------------------- Zeichnen
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const FARBWORT = { gruen: 'verbunden', 'gruen-blink': 'verbunden, Bildschirm aus', blau: 'Wartung', grau: 'nicht verbunden', pruefen: 'unbekannt', rot: 'keine Verbindung' };

  function geraetHtml(g, gross) {
    return `<button type="button" class="kc-gl-geraet kc-gl-${g.art}" data-schluessel="${esc(g.schluessel)}">
      ${gross ? `<span class="kc-gl-symbol" aria-hidden="true">${g.symbol}</span>` : ''}
      <span class="kc-gl-name">${esc(g.name)}</span>
      <span class="kc-gl-leds"><span class="kc-gl-led kc-gl-status"></span><span class="kc-gl-led kc-gl-verkehr" title="Datenverkehr – leuchtet nur bei echten Meldungen"></span></span>
      <span class="kc-gl-wort"></span></button>`;
  }
  function geruest(ziel, gross) {
    const liste = geraete();
    const signatur = liste.map((g) => g.schluessel + '=' + g.name).join('|');
    if (ziel.dataset.signatur !== signatur) {
      ziel.dataset.signatur = signatur;
      ziel.querySelector('.kc-gl-reihe').innerHTML = liste.map((g) => geraetHtml(g, gross)).join('');
    }
    return liste;
  }
  function fuellen(ziel, liste) {
    liste.forEach((g) => {
      const knoten = ziel.querySelector(`.kc-gl-geraet[data-schluessel="${g.schluessel}"]`); if (!knoten) return;
      const z = zustandVon(g);
      const led = knoten.querySelector('.kc-gl-status');
      const klasse = 'kc-gl-led kc-gl-status kc-gl-' + z.farbe;
      if (led.className !== klasse) led.className = klasse;          // nur bei Änderung – sonst würde das Blinken neu starten
      const wort = knoten.querySelector('.kc-gl-wort');
      if (wort.textContent !== z.wort) wort.textContent = z.wort;
      knoten.dataset.farbe = z.farbe;
      knoten.title = `${g.name}: ${z.hinweis}`;
      knoten.setAttribute('aria-label', `${g.name}: ${FARBWORT[z.farbe] || z.wort}. ${z.hinweis}`);
    });
  }

  function grossEinbauen() {
    const reihe = doc.getElementById('kcLiveGaugeRow'); if (!reihe) return null;
    let ziel = doc.getElementById('kcGeraeteLeiste');
    if (!ziel) {
      ziel = doc.createElement('section'); ziel.id = 'kcGeraeteLeiste'; ziel.className = 'kc-gl kc-gl-gross';
      ziel.innerHTML = `<div class="kc-gl-kopf"><h2>Geräte am Stand</h2><span class="kc-gl-info"></span></div>
        <div class="kc-gl-reihe"></div>
        <div class="kc-gl-legende"><span><i class="kc-gl-led kc-gl-gruen"></i>verbunden</span><span><i class="kc-gl-led kc-gl-gruen-blink"></i>blinkt: Bildschirm aus</span><span><i class="kc-gl-led kc-gl-blau"></i>Wartung</span><span><i class="kc-gl-led kc-gl-grau"></i>nicht verbunden</span><span><i class="kc-gl-led kc-gl-rot"></i>keine Verbindung</span><span><i class="kc-gl-led kc-gl-pruefen"></i>unbekannt</span><span><i class="kc-gl-led kc-gl-verkehr an"></i>flackert: echter Datenverkehr</span></div>`;
      ziel.addEventListener('click', klick);
      reihe.appendChild(ziel);
    }
    return ziel;
  }
  function kleinEinbauen() {
    const seite = doc.querySelector('[data-view-panel="dashboard"]'); if (!seite) return null;
    let ziel = doc.getElementById('kcGeraeteLeisteKlein');
    if (!ziel) {
      ziel = doc.createElement('section'); ziel.id = 'kcGeraeteLeisteKlein'; ziel.className = 'kc-gl kc-gl-klein';
      ziel.innerHTML = `<div class="kc-gl-kopf"><h2>Geräte am Stand</h2><button type="button" class="kc-gl-mehr">Live-Monitor ›</button></div><div class="kc-gl-reihe"></div>`;
      ziel.addEventListener('click', klick);
      const kopf = seite.querySelector('.page-head');
      if (kopf) kopf.insertAdjacentElement('afterend', ziel); else seite.prepend(ziel);
    }
    return ziel;
  }
  function klick(ev) {
    if (ev.target.closest('.kc-gl-mehr')) { doc.querySelector('.nav[data-view="live-monitor"]')?.click(); return; }
    const knoten = ev.target.closest('.kc-gl-geraet'); if (!knoten) return;
    const g = geraete().find((x) => x.schluessel === knoten.dataset.schluessel);
    if (g?.art === 'kasse' && global.KCLiveMonitor?.zeigeKasseninfo) global.KCLiveMonitor.zeigeKasseninfo(g.registerId);
    else if (ev.currentTarget.id === 'kcGeraeteLeisteKlein') doc.querySelector('.nav[data-view="live-monitor"]')?.click();
  }

  function aktualisieren() {
    const z = global.KCLiveMonitor?.zustand?.() || {};
    [[grossEinbauen(), true], [kleinEinbauen(), false]].forEach(([ziel, gross]) => {
      if (!ziel) return;
      fuellen(ziel, geruest(ziel, gross));
      const info = ziel.querySelector('.kc-gl-info');
      if (info) {
        const n = meldungenLetzteMinute();
        const text = (z.fernmodus ? 'über Internet, verzögert · ' : '') + `${n} Meldung${n === 1 ? '' : 'en'} in der letzten Minute`;
        if (info.textContent !== text) info.textContent = text;
      }
    });
  }

  if (doc) {
    const los = () => { aktualisieren(); setInterval(aktualisieren, 2000); };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', los); else los();
  }
  global.KCGeraeteLeiste = { version: VERSION, aktualisieren, verkehr, kasseZustand, miniPcZustand };
})(typeof window !== 'undefined' ? window : globalThis);
