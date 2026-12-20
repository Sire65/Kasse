// KC Verkaufstafel – PC-Manager, Dashboard-Reiter „📋 Verkaufstafel“ (KC-MANAGER-VERKAUFSTAFEL, 08.12.2026).
//
// Festlegung Hansi 08.12.2026: Übersicht im PC-Manager als eigener Reiter im Dashboard (kein eigener Monitor nötig).
// Tabelle nach Markttagen und gesamt: Stück je Artikel, getrennt nach Warengruppe (Speisen, Getränke, …),
// dazu Pfand raus / zurück / noch draußen, Glas und Feuerzange getrennt.
//   * Halbe Portionen zählen als 0,5 (3 ganze + 1 halbe = 3,5 Portionen).
//   * „Pfand behalten“ (Kunde lässt das Pfand als Trinkgeld) steht als Glasrückgabe im Bon und zählt als „zurück“.
//   * Storno (Gegenbuchung mit Minus-Menge) und Reklamation ziehen ab, auch beim Pfand.
//   * Personal/Helfer: Ware zählt mit (sie ist weg), das weggelassene Pfand steht nur als „Leihglas“ darunter.
//
// Datenquelle: der Manager-Dienst am Mini-PC (GET /verkaeufe-abholen), derselbe Weg wie kc-verkaeufe-abholen.js – nur lesen.
// Bewusst NICHT die gespeicherte Umsatzliste des PC-Managers (kcm_sales): deren Speicherform enthält das automatische
// Pfand an der Getränkezeile und die halbe Portion nicht. Es wird nichts gespeichert, nichts geschrieben, die Kasse
// bucht völlig unabhängig weiter.
//
// Regel 11: Antwortet der Dienst nicht, steht der Grund da, nie leere Nullen. Schon geladene Zahlen bleiben sichtbar,
// sind dann aber als VERALTET markiert (auch wenn der letzte erfolgreiche Abruf älter als 3 Min. ist).
// Große Bons kommen nur in schlanker Form an (ohne Pfand-/Portionsangabe): Ihre Anzahl wird als Hinweis genannt.
(function (global) {
  'use strict';
  const VERSION = '1.0.1';
  const DIENST = 'http://127.0.0.1:47392';
  const AB_KEY = 'kcm_verkaeufe_ab'; // dieselbe Einstellung wie „Verkäufe zählen ab“ (kc-verkaeufe-abholen.js)
  const VORGABE_AB = global.KC_WM2026_PROGRAMM?.ZEITRAUM?.von || '2026-12-04';
  const TAKT_MS = 60000;
  const UEBERLAPPUNG_MS = 5 * 60000; // beim Nachholen 5 Min. zurück – Doppelte fallen über die Bon-Kennung heraus
  const VERALTET_MS = 3 * 60000;
  const VORNE = ['Speisen', 'Getränke']; // Reihenfolge der Abschnitte, alle anderen Warengruppen danach
  const KEINE_WARE = new Set(['Rabatt', 'Positionsrabatt', 'Reklamation']);
  const PFAND_ARTEN = [{ id: 'glas', name: 'Glas', muster: /glas/i }, { id: 'zange', name: 'Feuerzange', muster: /zange|tong/i }];

  // ---------- Rechnen (ohne Bildschirm, testbar) ----------
  const tagFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });
  function berlinerTag(zeit) { const d = new Date(zeit); return Number.isNaN(d.getTime()) ? null : tagFormat.format(d); }
  const zahl = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const plus = (ziel, tag, menge) => { ziel.tage[tag] = (ziel.tage[tag] || 0) + menge; ziel.gesamt += menge; };
  const leer = () => ({ tage: {}, gesamt: 0 });

  function pfandArten(text) {
    const treffer = PFAND_ARTEN.filter((a) => a.muster.test(String(text || '')));
    return treffer.length ? treffer.map((a) => a.id) : ['sonstiges'];
  }
  function istKeineWare(i) {
    const id = String(i.id || '');
    return !!(i.discountLine || i.voucherCredit || id === 'DISCOUNT' || id.startsWith('POSITION-DISCOUNT') || id === 'REFUND-ADJUSTMENT' || KEINE_WARE.has(i.category));
  }

  /** bons: Liste der Bons (wie vom Manager-Dienst); optionen: { ab: 'JJJJ-MM-TT', artikel: [{id,name,category}] } */
  function berechne(bons, optionen = {}) {
    const ab = /^\d{4}-\d{2}-\d{2}$/.test(optionen.ab || '') ? optionen.ab : null;
    const stamm = new Map((Array.isArray(optionen.artikel) ? optionen.artikel : []).filter((a) => a && a.id).map((a) => [String(a.id), a]));
    const tage = new Set(), gruppen = new Map(), schonGesehen = new Set();
    const pfand = new Map([...PFAND_ARTEN, { id: 'sonstiges', name: 'Sonstiges Pfand' }].map((a) => [a.id, { id: a.id, name: a.name, aus: leer(), zurueck: leer(), leih: leer() }]));
    let anzahl = 0, schlank = 0, ohneZeit = 0;
    for (const b of Array.isArray(bons) ? bons : []) {
      if (!b || typeof b !== 'object' || b.kcArt || b.training || !Array.isArray(b.items)) continue;
      if (b.transactionId) { if (schonGesehen.has(b.transactionId)) continue; schonGesehen.add(b.transactionId); }
      const tag = berlinerTag(b.time || b.endTime || b.startTime);
      if (!tag) { ohneZeit++; continue; }
      if (ab && tag < ab) continue;
      tage.add(tag); anzahl++;
      // r142 (G11a): seit r142 tragen auch gekürzte Bons Kennung/Namen des Pfands und ½ - gezählt werden nur noch ältere gekürzte
      // Bons, deren Pfand keine Angabe hat (dann fällt es unter „Sonstiges“).
      if (b.kcSchlank && (b.items || []).some((i) => (i?.deposits || []).some((d) => !d?.id && !d?.name))) schlank++;
      for (const i of b.items) {
        if (!i || typeof i !== 'object') continue;
        const qty = zahl(i.qty);
        if (!qty) continue;
        const s = stamm.get(String(i.id || ''));
        let gruppe = i.category || s?.category || 'Ohne Warengruppe';
        if (gruppe === 'Packages') gruppe = 'Kombi';
        if (gruppe === 'Pfand') {
          // eigene Pfand-Tasten: Plus-Preis = ausgegeben, Minus-Preis = zurück. Storno (Minus-Menge) zieht wieder ab.
          const preis = zahl(i.price);
          for (const art of pfandArten(`${i.id || ''} ${i.name || ''}`)) {
            if (preis > 0) plus(pfand.get(art).aus, tag, qty);
            else if (preis < 0) plus(pfand.get(art).zurueck, tag, qty);
          }
          continue;
        }
        if (istKeineWare(i)) continue;
        // Pfand, das automatisch am Getränk hängt (je Stück einmal je Pfandteil). Reklamation gibt kein Pfand zurück.
        if (Array.isArray(i.deposits) && !i.refund) for (const d of i.deposits) for (const art of pfandArten(`${d?.id || ''} ${d?.name || ''}`)) plus(pfand.get(art).aus, tag, qty);
        if (Array.isArray(i.leihPfand)) for (const d of i.leihPfand) for (const art of pfandArten(`${d?.id || ''} ${d?.name || ''}`)) plus(pfand.get(art).leih, tag, qty);
        const menge = qty * (zahl(i.portionFactor) === 0.5 ? 0.5 : 1);
        const schluessel = String(i.id || i.name || '?');
        if (!gruppen.has(gruppe)) gruppen.set(gruppe, new Map());
        const zeilen = gruppen.get(gruppe);
        if (!zeilen.has(schluessel)) zeilen.set(schluessel, { id: schluessel, name: String(s?.name || i.name || schluessel), ...leer() });
        plus(zeilen.get(schluessel), tag, menge);
      }
    }
    const rang = (g) => { const k = VORNE.indexOf(g); return k < 0 ? VORNE.length + (g === 'Ohne Warengruppe' ? 1 : 0) : k; };
    const abschnitte = [...gruppen.entries()]
      .sort(([a], [b]) => rang(a) - rang(b) || a.localeCompare(b, 'de'))
      .map(([name, zeilen]) => {
        const liste = [...zeilen.values()].sort((a, b) => b.gesamt - a.gesamt || a.name.localeCompare(b.name, 'de'));
        const summe = leer();
        for (const z of liste) for (const [t, m] of Object.entries(z.tage)) plus(summe, t, m);
        return { name, zeilen: liste, summe };
      });
    const pfandListe = [...pfand.values()]
      .filter((p) => p.id !== 'sonstiges' || p.aus.gesamt || p.zurueck.gesamt || p.leih.gesamt)
      .map((p) => { const offen = leer(); for (const t of tage) plus(offen, t, (p.aus.tage[t] || 0) - (p.zurueck.tage[t] || 0)); return { ...p, offen }; });
    return { tage: [...tage].sort(), abschnitte, pfand: pfandListe, bons: anzahl, schlank, ohneZeit };
  }

  // ---------- Abholen (nur lesen, nur der Mini-PC am Stand) ----------
  const zustand = { bons: new Map(), naechstesSeit: null, letzterErfolg: null, fehler: null, laeuft: false, vollstaendig: false };
  function abDatum() {
    let v = null; try { v = global.localStorage?.getItem(AB_KEY); } catch (e) { /* ohne Speicher: Vorgabe */ }
    return /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : VORGABE_AB;
  }
  async function holen() {
    if (zustand.laeuft) return false;
    zustand.laeuft = true;
    try {
      const url = new URL(DIENST + '/verkaeufe-abholen');
      if (zustand.naechstesSeit) url.searchParams.set('seit', zustand.naechstesSeit);
      const antwort = await global.fetch(url.toString(), { cache: 'no-store' });
      let j = null; try { j = await antwort.json(); } catch (e) { /* kein JSON */ }
      if (!antwort.ok) throw new Error(j?.hinweis || `Mini-PC-Dienst antwortet mit Fehler ${antwort.status}`);
      if (!j || !Array.isArray(j.verkaeufe)) throw new Error('Antwort des Mini-PC-Dienstes nicht lesbar');
      for (const b of j.verkaeufe) if (b && typeof b === 'object' && !b.kcArt && b.transactionId) zustand.bons.set(b.transactionId, b);
      const bis = new Date(j.abgefragtUm || Date.now());
      zustand.naechstesSeit = new Date(bis.getTime() - UEBERLAPPUNG_MS).toISOString();
      zustand.letzterErfolg = new Date(); zustand.fehler = null; zustand.vollstaendig = true;
      return true;
    } catch (e) {
      zustand.fehler = /Failed to fetch|NetworkError|Load failed|TypeError/i.test(String(e?.message || e)) && !/Fernmodus/.test(String(e?.message))
        ? 'Mini-PC-Dienst nicht erreichbar (läuft das schwarze Fenster am Stand?)' : String(e?.message || e);
      return false;
    } finally { zustand.laeuft = false; }
  }

  // ---------- Anzeige ----------
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
  const uhr = (d) => d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const datumDe = (iso) => { const [y, m, d] = String(iso).split('-'); return `${d}.${m}.${y}`; };
  const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const kopfTag = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${WT[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}<small>${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.</small>`; };
  const zelle = (v) => (v ? esc(fmt.format(v)) : '<span class="kc-vt-null">0</span>');

  function tabelleHtml(e) {
    const heute = berlinerTag(Date.now());
    const kopf = e.tage.map((t) => `<th class="${t === heute ? 'kc-vt-heute' : ''}">${kopfTag(t)}</th>`).join('');
    const reihe = (name, werte, klasse = '') => `<tr class="${klasse}"><th scope="row">${esc(name)}</th>${e.tage.map((t) => `<td class="${t === heute ? 'kc-vt-heute' : ''}">${zelle(werte.tage[t])}</td>`).join('')}<td class="kc-vt-gesamt">${zelle(werte.gesamt)}</td></tr>`;
    const spalten = e.tage.length + 2;
    let html = `<table class="kc-vt-tabelle"><thead><tr><th>Artikel</th>${kopf}<th class="kc-vt-gesamt">Gesamt</th></tr></thead>`;
    for (const a of e.abschnitte) {
      html += `<tbody><tr class="kc-vt-abschnitt"><th colspan="${spalten}">${esc(a.name)}</th></tr>`;
      html += a.zeilen.map((z) => reihe(z.name, z)).join('');
      html += reihe(`Summe ${a.name}`, a.summe, 'kc-vt-summe') + '</tbody>';
    }
    html += `<tbody><tr class="kc-vt-abschnitt kc-vt-pfand"><th colspan="${spalten}">Pfand (Stück)</th></tr>`;
    for (const p of e.pfand) {
      html += reihe(`${p.name}: ausgegeben`, p.aus);
      html += reihe(`${p.name}: zurück`, p.zurueck);
      html += reihe(`${p.name}: noch draußen`, p.offen, 'kc-vt-summe');
      if (p.leih.gesamt) html += reihe(`${p.name}: Leihpfand Personal/Helfer (ohne Pfand)`, p.leih, 'kc-vt-info');
    }
    return html + '</tbody></table>';
  }

  let flaeche = null, takt = null;
  function zeichnen() {
    if (!flaeche) return;
    const ab = abDatum();
    const e = berechne([...zustand.bons.values()], { ab, artikel: global.articles });
    const alt = zustand.letzterErfolg ? Date.now() - zustand.letzterErfolg.getTime() : Infinity;
    const veraltet = zustand.vollstaendig && (zustand.fehler || alt > VERALTET_MS);
    let stand;
    if (!zustand.vollstaendig && zustand.fehler) stand = `<span class="kc-vt-rot">⚠ ${esc(zustand.fehler)}</span>`;
    else if (!zustand.vollstaendig) stand = 'Verkäufe werden geholt …';
    else stand = `${veraltet ? '<span class="kc-vt-veraltet">VERALTET</span> ' : '<span class="kc-vt-ok">●</span> '}Stand ${uhr(zustand.letzterErfolg)}${zustand.fehler ? ` · <span class="kc-vt-rot">${esc(zustand.fehler)}</span>` : ''}`;
    const hinweise = [];
    if (e.schlank) hinweise.push(`${e.schlank} große${e.schlank === 1 ? 'r' : ''} Bon${e.schlank === 1 ? '' : 's'} kam${e.schlank === 1 ? '' : 'en'} ohne Angabe zum Pfand an (ältere Kasse): Pfand daraus steht unter „Sonstiges“.`);
    if (e.ohneZeit) hinweise.push(`${e.ohneZeit} Bon${e.ohneZeit === 1 ? '' : 's'} ohne Uhrzeit nicht gezählt.`);
    let inhalt;
    if (!zustand.vollstaendig) inhalt = `<p class="kc-vt-leer">${zustand.fehler ? 'Keine Zahlen – siehe Hinweis oben. Die Kasse bucht davon unabhängig weiter.' : 'Bitte warten …'}</p>`;
    else if (!e.tage.length) inhalt = `<p class="kc-vt-leer">Seit ${datumDe(ab)} noch keine Verkäufe angekommen.</p>`;
    else inhalt = `<div class="kc-vt-rahmen">${tabelleHtml(e)}</div>`;
    flaeche.innerHTML = `<div class="kc-vt-kopf"><div><h2>📋 Verkaufstafel</h2><small>Stück je Markttag ab ${datumDe(ab)} (wie „Verkäufe zählen ab“) · ${e.bons} Bons · ½ Portion = 0,5</small></div>`
      + `<div class="kc-vt-knoepfe"><span class="kc-vt-stand">${stand}</span><button type="button" data-kc-vt="holen">🔄 Jetzt holen</button><button type="button" data-kc-vt="vollbild">⛶ Vollbild</button></div></div>`
      + (hinweise.length ? `<p class="kc-vt-hinweis">${hinweise.map(esc).join('<br>')}</p>` : '') + inhalt;
    flaeche.querySelector('[data-kc-vt="holen"]').onclick = () => laden();
    flaeche.querySelector('[data-kc-vt="vollbild"]').onclick = () => {
      if (document.fullscreenElement) document.exitFullscreen?.(); else flaeche.requestFullscreen?.().catch(() => {});
    };
  }
  async function laden() { zeichnen(); await holen(); zeichnen(); }
  const sichtbar = () => !!flaeche && flaeche.classList.contains('active') && !document.hidden && !flaeche.closest('[hidden]');
  function taktStarten() {
    if (takt) return;
    takt = global.setInterval(() => { if (sichtbar()) laden(); else zeichnen(); }, TAKT_MS);
  }

  function einhaengen() {
    const tabs = document.querySelector('[data-view-panel="dashboard"] .kc-dashboard-tabs');
    if (!tabs || document.getElementById('kcVerkaufstafel')) return !!tabs;
    const dashboard = tabs.closest('[data-view-panel="dashboard"]');
    const knopf = document.createElement('button');
    knopf.type = 'button'; knopf.dataset.kcDashboard = 'verkaufstafel'; knopf.textContent = '📋 Verkaufstafel';
    tabs.append(knopf);
    flaeche = document.createElement('section');
    flaeche.id = 'kcVerkaufstafel'; flaeche.className = 'kc-dashboard-page kc-verkaufstafel'; flaeche.dataset.kcDashboardPage = 'verkaufstafel';
    flaeche.dataset.tablecore = 'off'; // keine Sortier-/Breitenknöpfe der Tabellen-Hilfe: Sortieren würde die Abschnitte zerreißen
    const seiten = dashboard.querySelectorAll('[data-kc-dashboard-page]');
    (seiten[seiten.length - 1] || tabs).after(flaeche);
    // Wie die vorhandenen Reiter (manager-sales-inventory-dashboard.js): Knopf aktiv, passende Seite zeigen.
    knopf.addEventListener('click', () => {
      tabs.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === knopf));
      dashboard.querySelectorAll('[data-kc-dashboard-page]').forEach((s) => s.classList.toggle('active', s === flaeche));
      laden(); taktStarten();
    });
    document.addEventListener('visibilitychange', () => { if (sichtbar()) laden(); });
    return true;
  }

  global.KCVerkaufstafel = { VERSION, berechne, holen, zeichnen, _zustand: zustand };
  if (typeof document === 'undefined') return;
  let versuche = 0;
  const versuchen = () => { if (einhaengen() || ++versuche > 60) return; global.setTimeout(versuchen, 500); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', versuchen); else versuchen();
})(typeof window !== 'undefined' ? window : globalThis);
