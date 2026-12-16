/* Money Butler · Standardfüllung für den Anfangsbestand (KC-MB-STANDARDFUELLUNG)        Build 1.0.0
 *
 * Wunsch des Betreibers (03.12.2026):
 *   - Knopf „⭐ Standard einsetzen“ NUR beim Anfangsbestand. Nachfüllungen sind jedes Mal anders
 *     (z. B. nur 5 Rollen 2 €) und bekommen bewusst keinen Standard.
 *   - Zahnrad → Reiter „Standardfüllung“: Haken „Alle Tage gleich“ oder getrennt Wochentag / Wochenende.
 *     Welche Tage zum Wochenende zählen, ist wählbar (vorbelegt Sa + So).
 *   - Welcher Standard gilt, entscheidet das Datum „Gültig für“ (nicht heute) - die Kassette wird oft
 *     am Vorabend gepackt.
 *   - Ändern dürfen alle Kassenrollen (Admin, Kassenwart, Vertretung).
 *   - Gespeichert wird im selben zentralen Datensatz wie Münzgewichte und Rollen (kc-finance-bridge,
 *     cash_measure_settings_*) unter `standardFill`. Keine neue Tabelle, keine Serveränderung.
 *
 * Sicherheitsregeln:
 *   - Einsetzen und Übernehmen nur nach Sicherheitsfrage mit Summe.
 *   - Vor dem Speichern wird der zentrale Stand neu geladen und nur `standardFill` geändert, damit
 *     gleichzeitig gepflegte Gewichte nicht überschrieben werden.
 *   - Ist die Cloud nicht erreichbar, wird das sichtbar gesagt (nie still als aktuell angezeigt).
 *
 * Nutzt aus app.js: el, money, denomLabel, DENOMS, COIN_ROLLS, CASH_MEASURE, getData, currentType,
 * updateTotal, zeichneAufteilung, clearTransferOutput, setEntryMode, entryMode, setMoneySection,
 * pullCashMeasureSettings, pushCashMeasureSettings, reloadCashMeasureSettings, activateSettingsTab,
 * isBusinessDate, displayBusinessDate.
 */
(function (global) {
  'use strict';
  if (typeof getData !== 'function' || !document.getElementById('generate')) return;

  const ARTEN = {
    alle: 'Alle Tage',
    wochentag: 'Wochentag',
    wochenende: 'Wochenende'
  };
  const TAGE = [
    { tag: 1, kurz: 'Mo', lang: 'Montag' }, { tag: 2, kurz: 'Di', lang: 'Dienstag' },
    { tag: 3, kurz: 'Mi', lang: 'Mittwoch' }, { tag: 4, kurz: 'Do', lang: 'Donnerstag' },
    { tag: 5, kurz: 'Fr', lang: 'Freitag' }, { tag: 6, kurz: 'Sa', lang: 'Samstag' },
    { tag: 0, kurz: 'So', lang: 'Sonntag' }
  ];
  const tagName = (n) => (TAGE.find((t) => t.tag === n) || {}).lang || '';
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[z]));

  // ---------- Daten ---------------------------------------------------------------------------
  function normalisiere(roh) {
    const r = roh && typeof roh === 'object' ? roh : {};
    const tage = Array.isArray(r.wochenendTage)
      ? [...new Set(r.wochenendTage.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))]
      : [6, 0];
    const standards = {};
    Object.keys(ARTEN).forEach((art) => {
      const s = r.standards && r.standards[art];
      if (s && typeof s === 'object' && (s.lose || s.rollen)) standards[art] = s;
    });
    return { version: 1, alleTageGleich: r.alleTageGleich !== false, wochenendTage: tage, standards };
  }
  const lesen = () => normalisiere(CASH_MEASURE.read().standardFill);

  // Datum „JJJJ-MM-TT“ -> welcher Standard gilt?
  function artFuerDatum(datum, fill) {
    if (!isBusinessDate(datum)) return null;
    if (fill.alleTageGleich) return 'alle';
    const [y, m, d] = datum.split('-').map(Number);
    const tag = new Date(y, m - 1, d).getDay();
    return fill.wochenendTage.includes(tag) ? 'wochenende' : 'wochentag';
  }
  function wochentagVon(datum) {
    const [y, m, d] = datum.split('-').map(Number);
    return new Date(y, m - 1, d).getDay();
  }

  // Inhalt eines Standards gegen die aktuellen Rollen-Einstellungen bewerten.
  function bewerte(std) {
    const zeilen = [];
    let summe = 0;
    const fehlend = [];
    DENOMS.forEach((wert) => {
      const n = Math.max(0, parseInt(std.lose && std.lose[wert], 10) || 0);
      if (n > 0) { zeilen.push(`${n} × ${denomLabel(wert)}`); summe += n * wert; }
    });
    Object.keys(std.rollen || {}).forEach((schluessel) => {
      const wert = Number(schluessel), n = Math.max(0, parseInt(std.rollen[schluessel], 10) || 0);
      if (!n) return;
      const rolle = COIN_ROLLS.find((r) => Number(r.value) === wert);
      if (!rolle) { fehlend.push(denomLabel(wert)); return; }
      zeilen.push(`${n} Rolle${n === 1 ? '' : 'n'} ${denomLabel(wert)}`);
      summe += n * rolle.coins * wert;
    });
    // Lose Sorten, die es im Formular nicht gibt, ebenfalls melden.
    Object.keys(std.lose || {}).forEach((schluessel) => {
      if (!DENOMS.some((w) => Number(w) === Number(schluessel)) && Number(std.lose[schluessel]) > 0) fehlend.push(denomLabel(Number(schluessel)));
    });
    return { zeilen, summe: +summe.toFixed(2), fehlend };
  }

  // Aktuelle Formulareingabe als Standard-Inhalt.
  function ausFormular() {
    const c = getData();
    const lose = {}, rollen = {};
    Object.keys(c.looseBreakdown).forEach((w) => { if (c.looseBreakdown[w] > 0) lose[w] = c.looseBreakdown[w]; });
    Object.keys(c.coinRolls).forEach((w) => { if (c.coinRolls[w].rolls > 0) rollen[w] = c.coinRolls[w].rolls; });
    return { lose, rollen, total: c.total };
  }
  const gleich = (a, b) => JSON.stringify(sortiert(a)) === JSON.stringify(sortiert(b));
  function sortiert(o) { const r = {}; Object.keys(o || {}).sort().forEach((k) => { if (Number(o[k]) > 0) r[k] = Number(o[k]); }); return r; }

  // ---------- Speichern (zentral, nur standardFill ändern) -----------------------------------
  function mitZeitlimit(promise, ms) {
    return Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve('zeitlimit'), ms))]);
  }
  async function speichern(aendern) {
    // Erst den zentralen Stand holen, damit gleichzeitig gepflegte Gewichte nicht überschrieben werden.
    try { await mitZeitlimit(pullCashMeasureSettings(), 6000); } catch (e) { /* weiter mit lokalem Stand */ }
    const s = CASH_MEASURE.read();
    const fill = normalisiere(s.standardFill);
    aendern(fill);
    s.standardFill = fill;
    CASH_MEASURE.save(s);
    reloadCashMeasureSettings();
    try {
      const ergebnis = await mitZeitlimit(pushCashMeasureSettings(s), 10000);
      if (ergebnis === 'zeitlimit') throw new Error('Zeitüberschreitung');
      return { zentral: true };
    } catch (e) {
      console.warn('Standardfüllung nicht zentral gespeichert:', e && e.message || e);
      return { zentral: false, fehler: e && e.message || String(e) };
    }
  }

  // ---------- Knopf im Formular --------------------------------------------------------------
  const stil = document.createElement('style');
  stil.textContent = '.mb-standard-bar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 16px}'
    + '.mb-standard-bar button{padding:11px 16px;border-radius:9px;border:1px solid #c99a06;background:#fff4c7;color:#5b4300;font-weight:800}'
    + '.mb-standard-bar button:disabled{opacity:.45;filter:grayscale(1);cursor:not-allowed}'
    + '.mb-standard-bar span{font-size:.9rem;color:#334155;font-weight:600}'
    + '.mb-standard-bar span.warn{color:#9a3412}'
    + '.mb-std-panel label.mb-std-alle{display:flex!important;flex-direction:row;justify-content:flex-start;gap:10px;align-items:center;text-align:left;font-weight:800;margin:6px 0 10px;cursor:pointer}'
    + '.mb-std-panel label.mb-std-alle input{flex:0 0 auto;width:22px!important;height:22px;margin:0}'
    + '.mb-std-tage{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 12px}'
    + '.mb-std-tage[hidden]{display:none}'
    + '.mb-std-tage button{min-width:46px;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:800}'
    + '.mb-std-tage button[aria-pressed="true"]{background:#173765;color:#fff;border-color:#173765}'
    + '.mb-std-karte{border:1px solid #d9e0e7;border-radius:10px;padding:12px;margin:0 0 10px;background:#fafbfc}'
    + '.mb-std-karte h3{margin:0 0 4px;font-size:1rem}.mb-std-karte .mb-std-summe{font-size:1.15rem;font-weight:900;color:#0b315d}'
    + '.mb-std-karte .mb-std-zeilen{margin:4px 0;color:#334155;font-size:.88rem}.mb-std-karte small{color:#667085}'
    + '.mb-std-karte .mb-std-knoepfe{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}'
    + '.mb-std-karte .mb-std-knoepfe button{padding:9px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;font-weight:800}'
    + '.mb-std-karte .mb-std-knoepfe button.primary{background:#173765;color:#fff;border-color:#173765}'
    + '.mb-std-status{font-weight:700;margin:6px 0 0}.mb-std-status.gut{color:#166534}.mb-std-status.warn{color:#9a3412}';
  document.head.appendChild(stil);

  const leiste = document.createElement('section');
  leiste.className = 'card mb-standard-bar';
  leiste.id = 'mbStandardBar';
  leiste.innerHTML = '<button type="button" id="mbStandardEinsetzen">⭐ Standard einsetzen</button><span id="mbStandardInfo"></span>';
  const zielKarte = document.querySelector('[data-money-section="target"]');
  if (zielKarte) zielKarte.insertAdjacentElement('afterend', leiste);
  const knopf = leiste.querySelector('#mbStandardEinsetzen');
  const info = leiste.querySelector('#mbStandardInfo');

  let eingesetzt = null; // {art, lose, rollen} - für den Vermerk in der Übergabe

  function datumText(datum) {
    return `${tagName(wochentagVon(datum))}, ${displayBusinessDate(datum)}`;
  }
  function leisteAktualisieren() {
    const sichtbar = currentType === 'opening';
    leiste.hidden = !sichtbar;
    if (!sichtbar) return;
    const fill = lesen(), datum = el('effectiveDate').value;
    const art = artFuerDatum(datum, fill);
    info.className = '';
    if (!art) { knopf.disabled = true; info.textContent = 'Erst das Datum „Gültig für“ wählen – danach passt der Standard zum Tag.'; return; }
    const std = fill.standards[art];
    if (!std) {
      knopf.disabled = true; info.className = 'warn';
      info.textContent = `Für ${datumText(datum)} ist noch kein Standard „${ARTEN[art]}“ hinterlegt (⚙ Zahnrad → Standardfüllung).`;
      return;
    }
    const b = bewerte(std);
    knopf.disabled = !(b.summe > 0);
    info.textContent = `Standard „${ARTEN[art]}“ für ${datumText(datum)}: ${money(b.summe)}`;
  }

  function setzeFormular(std) {
    if (typeof entryMode !== 'undefined' && entryMode === 'weigh' && typeof setEntryMode === 'function') setEntryMode('count');
    document.querySelectorAll('[data-weigh-target]').forEach((n) => { n.value = ''; n.dispatchEvent(new Event('input', { bubbles: true })); });
    document.querySelectorAll('[data-value]').forEach((n) => {
      const v = Math.max(0, parseInt(std.lose && std.lose[n.dataset.value], 10) || 0);
      n.value = v > 0 ? String(v) : '';
    });
    let rollenDa = false;
    document.querySelectorAll('[data-roll-value]').forEach((n) => {
      const v = Math.max(0, parseInt(std.rollen && std.rollen[n.dataset.rollValue], 10) || 0);
      n.value = v > 0 ? String(v) : '';
      if (v > 0) rollenDa = true;
    });
    updateTotal();
    // Bereiche aufklappen, damit man sieht, was eingesetzt wurde.
    const lose = document.querySelector('[data-money-section="loose"]');
    if (lose) setMoneySection(lose, true, false);
    const rollen = document.querySelector('[data-money-section="rolls"]');
    if (rollen && rollenDa) setMoneySection(rollen, true, false);
    // Geldkassette: Aufteilung frisch nach dem Vorschlag „gleich viel Geld“.
    zeichneAufteilung();
    const halb = document.querySelector('#kassetteAufteilung [data-kckass="halb"]');
    if (halb && !document.getElementById('kassetteSection').hidden) halb.click();
    clearTransferOutput();
    // Schrittfolge und andere Zuhörer informieren (wie eine Eingabe von Hand).
    const erstes = document.querySelector('[data-value]');
    if (erstes) erstes.dispatchEvent(new Event('input', { bubbles: true }));
  }

  knopf.addEventListener('click', async () => {
    if (currentType !== 'opening') return;
    const alterText = knopf.textContent;
    knopf.disabled = true; knopf.textContent = 'Lädt …';
    let frisch = false;
    try { frisch = (await mitZeitlimit(pullCashMeasureSettings(), 6000)) === true; } catch (e) { frisch = false; }
    knopf.textContent = alterText;
    leisteAktualisieren();
    const fill = lesen(), datum = el('effectiveDate').value, art = artFuerDatum(datum, fill);
    const std = art && fill.standards[art];
    if (!std) return;
    const b = bewerte(std);
    if (!(b.summe > 0)) return;
    const jetzt = getData();
    const frage = `Standard „${ARTEN[art]}“ für ${datumText(datum)} einsetzen?\n\n`
      + `Summe: ${money(b.summe)}\n${b.zeilen.join('\n')}\n`
      + (b.fehlend.length ? `\nNICHT einsetzbar (Sorte fehlt in den Einstellungen): ${b.fehlend.join(', ')}\n` : '')
      + (jetzt.total > 0 ? `\nAchtung: Die bisherige Eingabe (${money(jetzt.total)}) wird überschrieben.\n` : '')
      + (frisch ? '' : `\n⚠ Zentraler Stand nicht erreichbar – es gilt der auf diesem Gerät gespeicherte Standard${std.geaendertAm ? ' vom ' + new Date(std.geaendertAm).toLocaleString('de-DE') : ''}.\n`)
      + '\nDie Werte bleiben danach änderbar.';
    if (!confirm(frage)) return;
    setzeFormular(std);
    eingesetzt = { art, lose: sortiert(std.lose), rollen: sortiert(std.rollen) };
    info.className = '';
    info.textContent = `✓ Standard „${ARTEN[art]}“ eingesetzt: ${money(getData().total)} – bitte mit dem gepackten Geld vergleichen.`;
  });

  el('reset')?.addEventListener('click', () => { eingesetzt = null; setTimeout(leisteAktualisieren, 0); });
  // app.js setzt currentType per onclick (läuft vorher) - deshalb hier direkt aktualisieren.
  document.querySelectorAll('[data-type]').forEach((b) => b.addEventListener('click', leisteAktualisieren));
  el('effectiveDate').addEventListener('input', leisteAktualisieren);
  el('effectiveDate').addEventListener('change', leisteAktualisieren);
  document.querySelectorAll('.date-quick').forEach((b) => b.addEventListener('click', () => setTimeout(leisteAktualisieren, 0)));
  global.addEventListener('kc-cash-measure-settings-pulled', () => { leisteAktualisieren(); panelZeichnen(); });

  // Vermerk für die Übergabe (app.js -> payload.standardFill), z. B. "wochenende" oder "wochenende,geaendert".
  // Nur beim Anfangsbestand und nur, wenn ein Standard eingesetzt wurde.
  function vermerk(typ, daten) {
    if (typ !== 'opening' || !eingesetzt) return undefined;
    const lose = {}, rollen = {};
    Object.keys(daten.looseBreakdown || {}).forEach((w) => { if (daten.looseBreakdown[w] > 0) lose[w] = daten.looseBreakdown[w]; });
    Object.keys(daten.coinRolls || {}).forEach((w) => { if (daten.coinRolls[w].rolls > 0) rollen[w] = daten.coinRolls[w].rolls; });
    const unveraendert = gleich(lose, eingesetzt.lose) && gleich(rollen, eingesetzt.rollen);
    // Bewusst kurz (ein Text statt Objekt): der QR-Code einer vollen Kassette hat nur wenig Platz.
    return unveraendert ? eingesetzt.art : eingesetzt.art + ',geaendert';
  }

  // ---------- Zahnrad: Reiter „Standardfüllung“ ----------------------------------------------
  const reiterLeiste = document.querySelector('#settingsDialog .settings-tabs');
  const testReiter = document.querySelector('#settingsDialog [data-settings-tab="tests"]');
  const reiter = document.createElement('button');
  reiter.type = 'button'; reiter.dataset.settingsTab = 'standard'; reiter.textContent = 'Standardfüllung';
  if (reiterLeiste) {
    reiterLeiste.insertBefore(reiter, testReiter || null);
    reiterLeiste.style.gridTemplateColumns = 'repeat(auto-fit,minmax(110px,1fr))';
  }
  const panel = document.createElement('section');
  panel.dataset.settingsPanel = 'standard';
  panel.className = 'mb-std-panel';
  panel.hidden = true;
  const testPanel = document.querySelector('#settingsDialog [data-settings-panel="tests"]');
  if (testPanel) testPanel.insertAdjacentElement('beforebegin', panel);
  reiter.addEventListener('click', () => { activateSettingsTab('standard'); panelZeichnen(); });

  // Die Knöpfe „Standard wiederherstellen“/„Speichern“ unten gehören zu Gewichten und Rollen -
  // im Reiter Standardfüllung ausblenden, dort wird jede Änderung sofort gespeichert.
  function aktionenAbgleichen() {
    const imStandard = !panel.hidden;
    ['resetCashSettings', 'saveCashSettings'].forEach((id) => { const b = el(id); if (b) b.hidden = imStandard; });
  }
  new MutationObserver(aktionenAbgleichen).observe(panel, { attributes: true, attributeFilter: ['hidden'] });

  let statusText = '', statusArt = '';
  function status(text, art) { statusText = text; statusArt = art || ''; const s = panel.querySelector('.mb-std-status'); if (s) { s.textContent = text; s.className = 'mb-std-status' + (art ? ' ' + art : ''); } }

  function karte(art, fill) {
    const std = fill.standards[art];
    let inhalt;
    if (std) {
      const b = bewerte(std);
      const meta = [std.geaendertVon ? 'von ' + esc(std.geaendertVon) : '', std.geaendertAm ? 'am ' + esc(new Date(std.geaendertAm).toLocaleString('de-DE')) : ''].filter(Boolean).join(' ');
      inhalt = `<div class="mb-std-summe">${money(b.summe)}</div>
        <div class="mb-std-zeilen">${b.zeilen.map(esc).join(' · ') || '—'}</div>
        ${b.fehlend.length ? `<small class="warn">Nicht einsetzbar: ${esc(b.fehlend.join(', '))}</small><br>` : ''}
        ${meta ? `<small>Zuletzt geändert ${meta}</small>` : ''}`;
    } else {
      inhalt = '<div class="mb-std-zeilen">Noch kein Standard hinterlegt.</div>';
    }
    const fuer = art === 'alle' ? 'gilt für jeden Tag'
      : art === 'wochenende' ? 'gilt für ' + (TAGE.filter((t) => fill.wochenendTage.includes(t.tag)).map((t) => t.kurz).join(', ') || 'keinen Tag')
        : 'gilt für ' + (TAGE.filter((t) => !fill.wochenendTage.includes(t.tag)).map((t) => t.kurz).join(', ') || 'keinen Tag');
    return `<div class="mb-std-karte" data-std-karte="${art}">
      <h3>Standard „${ARTEN[art]}“ <small>(${fuer})</small></h3>
      ${inhalt}
      <div class="mb-std-knoepfe">
        <button type="button" class="primary" data-std-uebernehmen="${art}">Aktuelle Eingabe übernehmen</button>
        <button type="button" data-std-leeren="${art}" ${std ? '' : 'disabled'}>Leeren</button>
      </div>
    </div>`;
  }

  function panelZeichnen() {
    const fill = lesen();
    const arten = fill.alleTageGleich ? ['alle'] : ['wochentag', 'wochenende'];
    panel.innerHTML = `
      <p class="hint">Nur für den <strong>Anfangsbestand</strong>. Nachfüllungen sind jedes Mal anders und haben keinen Standard.
      So geht's: im Formular die Kassette einmal eintragen, dann hier „Aktuelle Eingabe übernehmen“. Welcher Standard gilt, richtet sich nach dem Datum „Gültig für“.</p>
      <label class="mb-std-alle"><input type="checkbox" id="mbStdAlleGleich" ${fill.alleTageGleich ? 'checked' : ''}> Alle Tage gleich</label>
      <div class="mb-std-tage" ${fill.alleTageGleich ? 'hidden' : ''}>
        <span>Zum Wochenende zählen:</span>
        ${TAGE.map((t) => `<button type="button" data-std-tag="${t.tag}" aria-pressed="${fill.wochenendTage.includes(t.tag)}" title="${t.lang}">${t.kurz}</button>`).join('')}
      </div>
      ${arten.map((a) => karte(a, fill)).join('')}
      <p class="mb-std-status${statusArt ? ' ' + statusArt : ''}" aria-live="polite">${esc(statusText)}</p>`;

    panel.querySelector('#mbStdAlleGleich').addEventListener('change', async (ev) => {
      const wert = ev.target.checked;
      ev.target.disabled = true;
      status('Speichert …');
      const r = await speichern((f) => { f.alleTageGleich = wert; });
      fertig(r, wert ? 'Ein Standard für alle Tage.' : 'Getrennt nach Wochentag und Wochenende.');
    });
    panel.querySelectorAll('[data-std-tag]').forEach((b) => b.addEventListener('click', async () => {
      const tag = Number(b.dataset.stdTag);
      panel.querySelectorAll('[data-std-tag]').forEach((x) => { x.disabled = true; });
      status('Speichert …');
      const r = await speichern((f) => {
        f.wochenendTage = f.wochenendTage.includes(tag) ? f.wochenendTage.filter((x) => x !== tag) : [...f.wochenendTage, tag];
      });
      fertig(r, `${tagName(tag)} geändert.`);
    }));
    panel.querySelectorAll('[data-std-uebernehmen]').forEach((b) => b.addEventListener('click', async () => {
      const art = b.dataset.stdUebernehmen;
      const neu = ausFormular();
      if (!(neu.total > 0)) { alert('Im Formular ist noch nichts eingetragen.\n\nBitte erst die Kassette im Formular eintragen (lose Scheine/Münzen und Rollen), dann hier übernehmen.'); return; }
      const alt = lesen().standards[art];
      const zeilen = bewerte({ lose: neu.lose, rollen: neu.rollen }).zeilen;
      const frage = `Aktuelle Eingabe als Standard „${ARTEN[art]}“ speichern?\n\nSumme: ${money(neu.total)}\n${zeilen.join('\n')}\n`
        + (alt ? `\nDer bisherige Standard (${money(bewerte(alt).summe)}) wird ersetzt.` : '');
      if (!confirm(frage)) return;
      b.disabled = true; status('Speichert …');
      const wer = global.KCMoneyButlerAuth?.getCurrent?.()?.displayName || '';
      const r = await speichern((f) => {
        f.standards[art] = { lose: neu.lose, rollen: neu.rollen, summe: neu.total, geaendertAm: new Date().toISOString(), geaendertVon: wer };
      });
      fertig(r, `Standard „${ARTEN[art]}“ gespeichert (${money(neu.total)}).`);
    }));
    panel.querySelectorAll('[data-std-leeren]').forEach((b) => b.addEventListener('click', async () => {
      const art = b.dataset.stdLeeren;
      if (!confirm(`Standard „${ARTEN[art]}“ wirklich leeren?`)) return;
      b.disabled = true; status('Speichert …');
      const r = await speichern((f) => { delete f.standards[art]; });
      fertig(r, `Standard „${ARTEN[art]}“ geleert.`);
    }));
  }
  function fertig(r, text) {
    if (r.zentral) status(`✓ ${text} Zentral gespeichert – gilt auf allen Money-Butler-Geräten.`, 'gut');
    else status(`⚠ ${text} Nur auf diesem Gerät gespeichert – Cloud nicht erreichbar (${r.fehler}). Bitte später noch einmal speichern.`, 'warn');
    panelZeichnen();
    leisteAktualisieren();
  }

  el('settingsBtn')?.addEventListener('click', () => { status('', ''); });

  leisteAktualisieren();
  global.KCMoneyButlerStandard = { vermerk, artFuerDatum, normalisiere, lesen, bewerte, aktualisieren: leisteAktualisieren };
})(window);
