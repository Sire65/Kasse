// KC Wechsel-Analyse – PC-Manager, Dashboard-Reiter „⏱️ Warengruppen-Wechsel“ (KC-PCM-WECHSEL-ANALYSE, 31.12.2026).
//
// Festlegung Hansi 31.12.2026: eigenes Register oben im Dashboard. Grafik der Dauer je Wechsel, darunter Tabelle mit Filtern,
// dazu die wahrscheinliche Ursache langsamer Wechsel. Nur lesen – nichts geht an Kasse oder Mini-PC zurück.
//
// Zwei Quellen, beide vom Manager-Dienst (zu Hause lenkt kc-fernmodus.js dieselben Adressen auf Supabase um):
//   * GET /kassen-wechsel: jeder einzelne Wechsel mit seinen Abschnitten (Kasse ab r202). Daraus kommt die Ursache.
//   * GET /kassen-statistik (über shared/kc-kassen-statistik.js, keine zweite Abfrage-Logik): je 5 Minuten Buchungen, Antwortzeit
//     und der längste Wechsel. Aus älteren Kassen gibt es nur diesen – er wird als hohler Punkt gezeigt, Ursache „unbekannt“.
//
// Die Ursache ist eine Zuordnung nach festen Regeln (ursache()), kein Beweis – darum steht überall „wahrscheinlich“.
// Regel 11: Was nicht gemessen wurde, heißt „unbekannt“, nie 0 und nie grün.
(function (global) {
  'use strict';
  const VERSION = '1.0.1';
  const DIENST = 'http://127.0.0.1:47392';
  const TAKT_MS = 60000, SEITEN_MAX = 40, JE_SEITE = 20, PUNKTE_MAX = 2500, FENSTER_MIN = 5;
  const LANGSAM = 1000, SEHR_LANGSAM = 3000, SCHLANGE_VIEL = 20, ANTWORT_LANGSAM = 1000;
  const URSACHEN = Object.freeze({
    bon: 'Bon wurde gerade gespeichert', wach: 'Tablet gerade aufgewacht', start: 'Kasse gerade neu geladen',
    wlan: 'Bilder kamen spät, WLAN war langsam', bild: 'Bilder kamen spät', schlange: 'Lange Warteschlange (Bons noch nicht gesichert)',
    last: 'Tablet überlastet, Auslöser unbekannt', zeichnen: 'Bildaufbau dauert', offen: 'Unbekannt' });

  // ---------- Rechnen (ohne Bildschirm, testbar) ----------
  const zahl = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const uhrFormat = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const minute = (iso) => { const [h, m] = uhrFormat.format(new Date(iso)).split(':').map(Number); return h * 60 + m; };
  const uhr = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
  const uhrMin = (s) => { const t = /^(\d{2}):(\d{2})/.exec(s || ''); return t ? t[1] * 60 + Number(t[2]) : null; };

  // Regeln von oben nach unten, die erste passende gilt. Grundlage ist der längste Abschnitt des Wechsels.
  function ursache(w) {
    if (w.dauer < LANGSAM) return '';
    if (w.art !== 'einzeln') return 'offen';
    const halb = w.dauer / 2, bilder = w.bilder || 0;
    if (bilder >= halb) return w.vorher === 'start' ? 'start' : w.antwort !== null && w.antwort >= ANTWORT_LANGSAM ? 'wlan' : 'bild';
    if (w.warten + w.rechnen >= halb) {
      if (w.vorher) return w.vorher;
      if (w.schlange !== null && w.schlange >= SCHLANGE_VIEL) return 'schlange';
      return 'last';
    }
    return w.zeichnen >= halb ? 'zeichnen' : 'offen';
  }

  /** wechsel: Zeilen aus /kassen-wechsel; fenster: Zeilen aus KCKassenStatistik (Spaltennamen des Club-Servers). */
  function zusammenstellen(wechsel, fenster) {
    const aus = [], nachFenster = new Map(), jeKasse = new Map();
    for (const f of fenster || []) nachFenster.set(`${f.kasse}|${Math.floor(Date.parse(f.fenster_start) / 300000)}`, f);
    for (const z of wechsel || []) {
      const ms = Date.parse(z.zeit), teile = [zahl(z.wartenMs), zahl(z.rechnenMs), zahl(z.zeichnenMs)];
      if (!Number.isFinite(ms) || teile.includes(null)) continue;
      const f = nachFenster.get(`${z.kasse}|${Math.floor(ms / 300000)}`), bilder = zahl(z.bilderMs), [warten, rechnen, zeichnen] = teile;
      const w = { art: 'einzeln', kasse: z.kasse, ms, tag: z.tag, min: minute(z.zeit), gruppe: z.gruppe || null, artikel: zahl(z.artikel), warten, rechnen, zeichnen, bilder,
        mindestens: !!z.unvollstaendig || bilder === null, vorher: z.vorher || '', schlange: zahl(z.warteschlange), buch: f ? zahl(f.buchungen) : null, antwort: f ? zahl(f.antwort_ms_max) : null,
        dauer: warten + rechnen + zeichnen + (bilder || 0) };
      w.u = ursache(w); aus.push(w);
      if (!jeKasse.has(w.kasse)) jeKasse.set(w.kasse, []);
      jeKasse.get(w.kasse).push(w);
    }
    // 5-Minuten-Höchstwerte nur dort, wo der Wechsel nicht schon einzeln da ist (ältere Kasse oder Meldung verloren).
    for (const f of fenster || []) {
      const max = zahl(f.wechsel_ms_max); if (!zahl(f.wechsel_anzahl) || max === null) continue;
      const von = Date.parse(f.fenster_start);
      if ((jeKasse.get(f.kasse) || []).some((w) => w.ms >= von - 300000 && w.ms < von + 300000 && w.warten + w.rechnen + w.zeichnen >= max - 100)) continue;
      const w = { art: 'fenster', kasse: f.kasse, ms: von, tag: f.tag, min: minute(f.fenster_start), gruppe: null, artikel: null, warten: null, rechnen: null, zeichnen: null, bilder: null,
        mindestens: true, vorher: '', schlange: null, buch: zahl(f.buchungen), antwort: zahl(f.antwort_ms_max), dauer: max };
      w.u = ursache(w); aus.push(w);
    }
    return aus.sort((a, b) => a.ms - b.ms);
  }

  function filtern(liste, f) {
    const uv = uhrMin(f.uv), ub = uhrMin(f.ub);
    return liste.filter((w) => (!f.von || w.tag >= f.von) && (!f.bis || w.tag <= f.bis) && (uv === null || w.min >= uv) && (ub === null || w.min <= ub)
      && (!f.kasse || w.kasse === f.kasse) && (!f.gruppe || w.gruppe === f.gruppe) && w.dauer >= Number(f.dauer || 0) && (!f.ursache || w.u === f.ursache));
  }

  function auswerten(liste) {
    const einzeln = liste.filter((w) => w.art === 'einzeln'), langsam = liste.filter((w) => w.dauer >= LANGSAM), z = {};
    langsam.forEach((w) => { z[w.u] = (z[w.u] || 0) + 1; });
    const s = einzeln.map((w) => w.dauer).sort((a, b) => a - b);
    return { einzeln: einzeln.length, fenster: liste.length - einzeln.length, langsam: langsam.length, ursachen: Object.entries(z).sort((a, b) => b[1] - a[1]),
      typisch: s.length ? s[(s.length - 1) >> 1] : null, laengster: liste.length ? liste.reduce((m, w) => (w.dauer > m.dauer ? w : m)) : null };
  }

  // ---------- Laden ----------
  const Z = { wechsel: new Map(), bis: null, geholt: 0, fehler: '', laedt: false, quelle: '' };
  // KC-FERNMODUS-QUELLE: anderer Stand gewählt -> von vorn, keine Werte zweier Stände mischen.
  function quellePruefen() {
    const q = global.KCFernmodus?.quelle?.() || '';
    if (!q || q === Z.quelle) return false;
    const gewechselt = !!Z.quelle;
    Z.quelle = q;
    if (gewechselt) { Z.wechsel.clear(); Object.assign(Z, { bis: null, geholt: 0, fehler: '' }); }
    return gewechselt;
  }
  async function laden(holen = global.fetch.bind(global)) {
    if (Z.laedt) return Z;
    Z.laedt = true;
    try {
      for (let seite = 0; seite < SEITEN_MAX; seite++) {
        quellePruefen();
        const r = await holen(`${DIENST}/kassen-wechsel?limit=5000${Z.bis ? `&seit=${encodeURIComponent(Z.bis)}` : ''}`,
          { cache: 'no-store', signal: global.AbortSignal?.timeout ? AbortSignal.timeout(8000) : undefined });
        if (!r.ok) {
          let hinweis = ''; try { hinweis = String(((await r.json()) || {}).hinweis || ''); } catch (e) { hinweis = ''; }
          throw Object.assign(new Error('antwort'), { hinweis: hinweis || (r.status === 404 ? 'Das Programm auf dem Mini-PC ist noch zu alt für einzelne Wechsel' : `Mini-PC-Dienst antwortet mit Fehler ${r.status}`) });
        }
        const d = await r.json();
        if (quellePruefen()) continue; // Antwort gehört noch zum vorigen Stand
        if (!Array.isArray(d.wechsel)) throw Object.assign(new Error('leer'), { hinweis: 'Antwort des Mini-PC-Dienstes nicht lesbar' });
        for (const w of d.wechsel) Z.wechsel.set(`${w.kasse}|${w.kennung}`, w);
        const weiter = d.vollstaendig === false && d.bis && d.bis !== Z.bis;
        if (d.bis) Z.bis = d.bis;
        if (!weiter) break;
      }
      Z.fehler = ''; Z.geholt = Date.now();
    } catch (e) { Z.fehler = (e && e.hinweis) || 'Mini-PC-Dienst nicht erreichbar'; } finally { Z.laedt = false; }
    return Z;
  }

  global.KCWechselAnalyse = { VERSION, URSACHEN, ursache, zusammenstellen, filtern, auswerten, laden, _zustand: Z };
  if (typeof document === 'undefined') return;

  // ---------- Bildschirm ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ms = (v) => (v === null ? 'unbekannt' : v >= 1000 ? `${(v / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} s` : `${Math.round(v)} ms`);
  const anz = (v) => (v === null ? 'unbekannt' : v);
  const datum = (t) => String(t || '').split('-').reverse().join('.');
  const kasseName = (k) => { const m = /^KASSE-0*(\d+)$/i.exec(k || ''); return m ? `Kasse ${m[1]}` : String(k || 'Kasse ?'); };
  const farbe = (k) => { const m = /(\d+)$/.exec(k || ''); return m && Number(m[1]) === 1 ? 'k1' : m && Number(m[1]) === 2 ? 'k2' : 'k3'; };
  const marke = (v) => (v === null ? '' : v >= SEHR_LANGSAM ? '❌ ' : v >= LANGSAM ? '⚠️ ' : '');
  const dauerText = (w) => `${marke(w.dauer)}${w.mindestens ? 'mind. ' : ''}${ms(w.dauer)}`;
  const SPALTEN = [
    ['zeit', 'Tag und Uhrzeit', (w) => `${datum(w.tag)} ${uhr(w.min)}${w.art === 'fenster' ? `–${uhr(w.min + FENSTER_MIN)}` : ''}`, (w) => w.ms],
    ['kasse', 'Kasse', (w) => kasseName(w.kasse), (w) => w.kasse], ['gruppe', 'Warengruppe', (w) => w.gruppe || 'unbekannt', (w) => w.gruppe],
    ['artikel', 'Artikel', (w) => anz(w.artikel), (w) => w.artikel, 1], ['dauer', 'Dauer', dauerText, (w) => w.dauer, 1],
    ...[['warten', 'Warten'], ['rechnen', 'Rechnen'], ['zeichnen', 'Zeichnen'], ['bilder', 'Bilder']].map(([k, n]) => [k, n, (w) => ms(w[k]), (w) => w[k], 1]),
    ['u', 'Wahrscheinliche Ursache', (w) => (w.u ? URSACHEN[w.u] : '–'), (w) => (w.u ? URSACHEN[w.u] : null)],
    ['buch', 'Buchungen', (w) => anz(w.buch), (w) => w.buch, 1], ['antwort', 'WLAN', (w) => `${marke(w.antwort)}${ms(w.antwort)}`, (w) => w.antwort, 1],
    ['schlange', 'Schlange', (w) => anz(w.schlange), (w) => w.schlange, 1]];
  let flaeche = null, takt = null, alle = [], punkte = [], sort = ['zeit', -1], seite = 0, tagGewaehlt = false;
  const $ = (n) => flaeche.querySelector(`[data-wa="${n}"]`);
  const sichtbar = () => !!flaeche && flaeche.classList.contains('active') && !flaeche.closest('[data-view-panel]')?.hidden && !document.hidden;
  const statistik = () => global.KCKassenStatistik;
  const FELDER = ['von', 'bis', 'uv', 'ub', 'kasse', 'gruppe', 'dauer', 'ursache'];

  function geruest() {
    const wahl = (n, titel, o) => `<label>${titel}<select data-wa="${n}">${o.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></label>`;
    return `<div class="kc-wa-kopf"><h2>⏱️ Wechsel der Warengruppe</h2><span data-wa="stand"></span><button type="button" data-wa="neu">Aktualisieren</button></div>
      <div class="kc-wa-filter" data-wa="filter"><label>Tag von<input type="date" data-wa="von"></label><label>bis<input type="date" data-wa="bis"></label>
      <label>Uhrzeit von<input type="time" data-wa="uv"></label><label>bis<input type="time" data-wa="ub"></label>
      ${wahl('kasse', 'Kasse', [['', 'alle']])}${wahl('gruppe', 'Warengruppe', [['', 'alle']])}
      ${wahl('dauer', 'Dauer', [['0', 'alle'], ['1000', 'ab 1 s (langsam)'], ['3000', 'ab 3 s (sehr langsam)']])}
      ${wahl('ursache', 'Ursache', [['', 'alle'], ...Object.entries(URSACHEN)])}<button type="button" data-wa="reset">Zurücksetzen</button></div>
      <div class="kc-wa-karte kc-wa-fazit" data-wa="fazit" role="status"></div>
      <h3>Dauer je Wechsel</h3><div class="kc-wa-karte"><div class="kc-wa-leg" data-wa="legende"></div><div data-wa="grafik"></div></div>
      <h3>Was war zur selben Zeit los?</h3><p class="kc-wa-leise">Gleiche Zeitachse wie oben, höchster Wert der gewählten Kassen und Tage je 5 Minuten. Zeigt, was gleichzeitig war, nicht automatisch den Grund.</p><div class="kc-wa-karte" data-wa="umfeld"></div>
      <h3>Wahrscheinliche Ursache der langsamen Wechsel (ab 1 s)</h3><div class="kc-wa-karte kc-wa-balken" data-wa="gruende"></div>
      <h3>Alle Werte</h3><div class="kc-wa-karte kc-wa-tab"><table><thead><tr data-wa="kopf"></tr></thead><tbody data-wa="zeilen"></tbody></table></div>
      <div class="kc-wa-seiten"><button type="button" data-wa="zurueck" aria-label="Vorige Seite">‹</button><span data-wa="seite"></span><button type="button" data-wa="vor" aria-label="Nächste Seite">›</button></div>
      <details class="kc-wa-leise"><summary>Was bedeuten die Spalten?</summary><p><b>Warten:</b> vom Antippen, bis das Tablet reagiert. <b>Rechnen:</b> die Kasse stellt die Artikel zusammen. <b>Zeichnen:</b> sie erscheinen auf dem Bildschirm.
      <b>Bilder:</b> bis alle Artikelbilder da sind. <b>Buchungen</b> und <b>WLAN</b> (längste Antwortzeit des Mini-PCs) gelten für die 5 Minuten rundherum. <b>Schlange:</b> Bons, die noch nicht am Mini-PC angekommen waren.
      <b>mind.:</b> Der Wechsel dauerte mindestens so lange, das Ende wurde nicht gemessen.</p></details><div class="kc-wa-tip" data-wa="tip" hidden></div>`;
  }

  function auswahlFuellen(n, werte, name) {
    const s = $(n), alt = s.value, neu = `<option value="">alle</option>${werte.map((v) => `<option value="${esc(v)}">${esc(name(v))}</option>`).join('')}`;
    if (s.dataset.inhalt === neu) return;
    s.dataset.inhalt = neu; s.innerHTML = neu; if (werte.includes(alt)) s.value = alt;
  }

  function neuRechnen() {
    const st = statistik();
    alle = zusammenstellen([...Z.wechsel.values()], st ? [...st.zustand.fenster.values()] : []);
    auswahlFuellen('kasse', [...new Set(alle.map((w) => w.kasse))].sort(), kasseName);
    auswahlFuellen('gruppe', [...new Set(alle.map((w) => w.gruppe).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de')), (v) => v);
    if (!tagGewaehlt) { // Vorgabe: letzter Tag mit Werten
      const t = alle.length ? alle[alle.length - 1].tag : st ? st.berlinTag(Date.now()) : '';
      $('von').value = t; $('bis').value = t;
    }
    zeichnen();
  }

  function standText() {
    const st = statistik()?.zustand, teile = [];
    if (Z.geholt) teile.push(`abgerufen ${uhr(minute(new Date(Z.geholt).toISOString()))}`);
    if (st?.fern) teile.push(typeof st.fern.sekundenAlt === 'number' ? `vom Stand über Supabase, hochgeladen vor ${Math.round((st.fern.sekundenAlt + (Date.now() - st.geholt) / 1000) / 60)} Min.` : 'vom Stand über Supabase, Alter unbekannt');
    const alt = (Z.fehler && Z.geholt) || (Z.geholt && Date.now() - Z.geholt > 3 * TAKT_MS) || (st && st.erreichbar === false && st.geholt);
    return `${alt ? '<b class="kc-wa-veraltet">VERALTET</b> ' : ''}${esc(teile.join(' · '))}${Z.fehler ? ` <b>⚠️ ${esc(Z.fehler)}</b>` : ''}${st && st.erreichbar === false ? ` <b>⚠️ Statistik: ${esc(st.fehler)}</b>` : ''}`;
  }

  function zeichnen() {
    if (!flaeche) return;
    const f = Object.fromEntries(FELDER.map((n) => [n, $(n).value])), l = filtern(alle, f), a = auswerten(l);
    $('stand').innerHTML = standText();
    const geladen = Z.geholt || statistik()?.zustand.geholt;
    $('fazit').innerHTML = !l.length ? (geladen ? '⚪ <b>Keine Werte für diese Auswahl.</b> Das heißt nicht, dass alles schnell war.' : `⚪ <b>Noch keine Werte geladen.</b> ${esc(Z.fehler)}`)
      : `${a.langsam ? '🟡' : a.einzeln ? '🟢' : '⚪'} ${a.einzeln ? `<b>${a.einzeln} Wechsel gemessen.</b> Normal dauert einer ${ms(a.typisch)}. ` : '<b>Hier gibt es nur den längsten Wechsel je 5 Minuten</b> (ältere Messung, ohne Bilder). '}`
        + `Langsam ab 1 s: <b>${a.langsam}</b>. Der längste: ${a.laengster.mindestens ? 'mindestens ' : ''}${ms(a.laengster.dauer)}, ${datum(a.laengster.tag)} um ${uhr(a.laengster.min)} an ${esc(kasseName(a.laengster.kasse))}.`
        + (a.ursachen.length ? ` Häufigste Ursache: <b>${URSACHEN[a.ursachen[0][0]]}</b> (${a.ursachen[0][1]} von ${a.langsam}).` : '');
    grafik(l, f);
    $('gruende').innerHTML = a.ursachen.length ? a.ursachen.map(([k, n]) => `<span>${URSACHEN[k]}</span><span class="b"><i style="width:${n / a.ursachen[0][1] * 75}%"></i>${n}</span>`).join('')
      : `<span>${l.length ? 'Keine langsamen Wechsel in dieser Auswahl.' : 'Keine Werte in dieser Auswahl.'}</span>`;
    tabelle(l);
  }

  function grafik(l, f) {
    const W = 1120, L = 66, R = 16, st = statistik();
    const fen = (st ? [...st.zustand.fenster.values()] : []).filter((x) => (!f.von || x.tag >= f.von) && (!f.bis || x.tag <= f.bis) && (!f.kasse || x.kasse === f.kasse))
      .map((x) => ({ min: minute(x.fenster_start), buch: zahl(x.buchungen), antwort: zahl(x.antwort_ms_max) }));
    let von = uhrMin(f.uv), bis = uhrMin(f.ub);
    const mins = l.map((w) => w.min);
    if (von === null) von = mins.length ? Math.floor(mins.reduce((m, v) => Math.min(m, v)) / 60) * 60 : 600;
    if (bis === null) bis = mins.length ? Math.min(1440, Math.ceil((mins.reduce((m, v) => Math.max(m, v)) + 1) / 60) * 60) : 1320;
    bis = Math.max(von + 30, bis);
    const X = (m) => L + (m - von) / (bis - von) * (W - L - R), schritt = bis - von > 720 ? 120 : bis - von > 360 ? 60 : bis - von > 120 ? 30 : 10, ticks = [];
    for (let m = Math.ceil(von / schritt) * schritt; m <= bis; m += schritt) ticks.push(m);
    // Sehr viele Punkte: alle langsamen bleiben, die schnellen werden ausgedünnt (mit Hinweis).
    const langsam = l.filter((w) => w.dauer >= LANGSAM), schnell = l.filter((w) => w.dauer < LANGSAM), je = Math.max(1, Math.ceil(schnell.length / PUNKTE_MAX));
    punkte = schnell.filter((w, i) => i % je === 0).concat(langsam);
    const H = 280, o = 16, u = H - 26, hoch = Math.max(10000, l.reduce((m, w) => Math.max(m, w.dauer), 0)), lo = Math.log10(30), hi = Math.log10(hoch);
    const Y = (v) => u - (Math.log10(Math.max(30, v)) - lo) / (hi - lo) * (u - o);
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Dauer je Wechsel über die Uhrzeit, Werte stehen in der Tabelle unten">`;
    for (const v of [30, 100, 300, 10000, 30000]) if (v <= hoch) s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="gitter"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${ms(v)}</text>`;
    for (const v of [LANGSAM, SEHR_LANGSAM]) s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="grenze"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${ms(v)}</text>`;
    s += ticks.map((m) => `<text x="${X(m)}" y="${H - 6}" text-anchor="middle">${uhr(m)}</text>`).join('');
    s += punkte.map((w, i) => `<circle data-i="${i}" cx="${X(w.min).toFixed(1)}" cy="${Y(w.dauer).toFixed(1)}" r="4.5" class="${farbe(w.kasse)}${w.art === 'fenster' ? ' hohl' : ''}"/>`).join('');
    $('grafik').innerHTML = `${s}</svg>`;
    $('legende').innerHTML = [...new Set(l.map((w) => w.kasse))].sort().map((k) => `<span><i class="${farbe(k)}"></i>${esc(kasseName(k))}</span>`).join('')
      + (l.some((w) => w.art === 'fenster') ? '<span><i class="hohl"></i>hohl: nur der längste Wechsel in 5 Minuten bekannt, Ursache unbekannt</span>' : '')
      + '<span><i class="strich"></i>gestrichelt: ab 1 s langsam, ab 3 s sehr langsam</span>'
      + (je > 1 ? `<span>Von den schnellen Wechseln ist nur jeder ${je}. gezeichnet, die Tabelle hat alle.</span>` : '');
    const bw = Math.max(1.5, Math.min(24, (W - L - R) / (bis - von) * FENSTER_MIN - 2));
    $('umfeld').innerHTML = [['buch', 'Buchungen je 5 Min.', (v) => v, fen], ['antwort', 'Längste Antwortzeit über WLAN', ms, fen], ['schlange', 'Warteschlange beim Wechsel (noch nicht gesicherte Bons)', (v) => v, l]].map(([feld, name, fm, quelle]) => {
      const m = new Map();
      for (const x of quelle) { if (x[feld] === null || x.min < von || x.min > bis) continue; const k = Math.floor(x.min / FENSTER_MIN) * FENSTER_MIN; m.set(k, Math.max(m.get(k) || 0, x[feld])); }
      if (!m.size) return `<p><b>${name}:</b> unbekannt, für diese Auswahl nicht gemessen.</p>`;
      const max = [...m.values()].reduce((p, v) => Math.max(p, v), 1), h = 78;
      return `<svg viewBox="0 0 ${W} ${h}" role="img" aria-label="${name}"><text x="${L}" y="13" class="titel">${name}</text><text x="${L - 8}" y="27" text-anchor="end">${fm(max)}</text><text x="${L - 8}" y="${h - 4}" text-anchor="end">0</text><line x1="${L}" x2="${W - R}" y1="${h - 8}" y2="${h - 8}" class="gitter"/>`
        + [...m].map(([k, v]) => { const hh = v / max * (h - 30); return `<rect data-tip="${uhr(k)}–${uhr(k + FENSTER_MIN)}: ${fm(v)}" x="${X(k).toFixed(1)}" y="${(h - 8 - hh).toFixed(1)}" width="${bw.toFixed(1)}" height="${hh.toFixed(1)}" class="umfeld"/>`; }).join('') + '</svg>';
    }).join('');
  }

  function tabelle(l) {
    const wert = SPALTEN.find((x) => x[0] === sort[0])[3];
    const t = [...l].sort((x, y) => { // Unbekanntes immer ans Ende
      const a = wert(x), b = wert(y), al = a === null || a === undefined, bl = b === null || b === undefined;
      if (al || bl) return al === bl ? y.ms - x.ms : al ? 1 : -1;
      return (typeof a === 'string' ? a.localeCompare(b, 'de') : a - b) * sort[1] || y.ms - x.ms;
    });
    const n = Math.max(1, Math.ceil(t.length / JE_SEITE)); seite = Math.max(0, Math.min(seite, n - 1));
    $('kopf').innerHTML = SPALTEN.map((x) => `<th aria-sort="${sort[0] !== x[0] ? 'none' : sort[1] > 0 ? 'ascending' : 'descending'}"><button type="button" data-s="${x[0]}">${x[1]}${sort[0] === x[0] ? (sort[1] > 0 ? ' ▲' : ' ▼') : ''}</button></th>`).join('');
    $('zeilen').innerHTML = t.slice(seite * JE_SEITE, (seite + 1) * JE_SEITE).map((w) => `<tr>${SPALTEN.map((x) => `<td${x[4] ? ' class="z"' : x[0] === 'u' ? ' class="u"' : ''}>${esc(x[2](w))}</td>`).join('')}</tr>`).join('');
    $('seite').textContent = `Seite ${seite + 1} von ${n} (${t.length} Zeilen)`;
    $('zurueck').disabled = seite === 0; $('vor').disabled = seite >= n - 1;
  }

  async function auffrischen() { await Promise.all([laden(), statistik()?.laden()]); neuRechnen(); }

  function einhaengen() {
    const tabs = document.querySelector('[data-view-panel="dashboard"] .kc-dashboard-tabs');
    if (!tabs || flaeche) return !!tabs;
    const dashboard = tabs.closest('[data-view-panel="dashboard"]'), knopf = document.createElement('button');
    knopf.type = 'button'; knopf.dataset.kcDashboard = 'wechsel'; knopf.textContent = '⏱️ Warengruppen-Wechsel';
    tabs.append(knopf);
    flaeche = document.createElement('section');
    flaeche.id = 'kcWechselAnalyse'; flaeche.className = 'kc-dashboard-page kc-wechsel-analyse'; flaeche.dataset.kcDashboardPage = 'wechsel';
    flaeche.dataset.tablecore = 'off'; // sortiert selbst über alle Seiten
    flaeche.innerHTML = geruest();
    const seiten = dashboard.querySelectorAll('[data-kc-dashboard-page]');
    (seiten[seiten.length - 1] || tabs).after(flaeche);
    knopf.addEventListener('click', () => {
      tabs.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === knopf));
      dashboard.querySelectorAll('[data-kc-dashboard-page]').forEach((s) => s.classList.toggle('active', s === flaeche));
      neuRechnen(); auffrischen();
      if (!takt) takt = global.setInterval(() => { if (sichtbar()) auffrischen(); }, TAKT_MS); // geladen wird erst, wenn das Register offen ist
    });
    $('filter').addEventListener('input', (e) => { if (['von', 'bis'].includes(e.target.dataset.wa)) tagGewaehlt = true; seite = 0; zeichnen(); });
    flaeche.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.s) { sort = [b.dataset.s, sort[0] === b.dataset.s ? -sort[1] : ['zeit', 'dauer'].includes(b.dataset.s) ? -1 : 1]; seite = 0; zeichnen(); }
      else if (b.dataset.wa === 'neu') auffrischen();
      else if (b.dataset.wa === 'zurueck' || b.dataset.wa === 'vor') { seite += b.dataset.wa === 'vor' ? 1 : -1; zeichnen(); }
      else if (b.dataset.wa === 'reset') { for (const n of FELDER) $(n).value = n === 'dauer' ? '0' : ''; tagGewaehlt = false; seite = 0; neuRechnen(); }
    });
    flaeche.addEventListener('mousemove', (e) => {
      const z = e.target.closest('circle,[data-tip]'), t = $('tip');
      if (!z) { t.hidden = true; return; }
      if (z.dataset.tip) t.textContent = z.dataset.tip;
      else { const w = punkte[z.dataset.i]; t.innerHTML = `<b>${dauerText(w)}</b> · ${esc(kasseName(w.kasse))} · ${esc(w.gruppe || 'Gruppe unbekannt')}<br>${esc(SPALTEN[0][2](w))}<br>${w.u ? URSACHEN[w.u] : 'normal'}`; }
      t.hidden = false; t.style.left = `${Math.min(global.innerWidth - 310, e.clientX + 14)}px`; t.style.top = `${e.clientY + 14}px`;
    });
    flaeche.addEventListener('mouseleave', () => { $('tip').hidden = true; });
    global.addEventListener('kc-stand-gewechselt', () => { if (sichtbar()) auffrischen(); });
    document.addEventListener('visibilitychange', () => { if (sichtbar() && Date.now() - Z.geholt > TAKT_MS) auffrischen(); });
    return true;
  }
  let versuche = 0;
  const versuchen = () => { if (einhaengen() || ++versuche > 60) return; global.setTimeout(versuchen, 500); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', versuchen); else versuchen();
})(typeof window !== 'undefined' ? window : globalThis);
