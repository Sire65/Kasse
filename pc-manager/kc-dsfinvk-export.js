// KC-PCM-DSFINVK (18.12.2026): PC-Manager → Auswertung & Daten → „Finanzamt-Export (DSFinV-K)“.
// Baut aus Bons, Trinkgeld, Entnahmen und Tagesabschlüssen die Dateien der DSFinV-K 2.4 (20 CSV, index.xml, DTD) als ZIP.
// Gerechnet wird ausschließlich im Kern cores/dsfinvk-export-core – hier nur: Daten holen, Prüfung zeigen, ZIP speichern.
//
// DATENQUELLE
//  • Am Stand-PC: vollständige Bons aus dem Manager-Dienst (GET /verkaeufe-abholen – nur lesen, derselbe Weg wie
//    „Verkäufe abholen“). Nur dort stehen Startzeit, gegeben/Rückgeld und die Prüfsumme des Bons.
//  • Antwortet der Dienst nicht (z. B. zu Hause): der Speicher des PC-Managers – das sind GEKÜRZTE Bons. Das steht dann
//    sichtbar über der Prüfung und im Prüfbericht; es wird nie als vollständig ausgegeben (Regel 11).
// VOR DEM EXPORT steht immer die Prüfung. Fehlt etwas (TSE, Steuernummer, Steuersatz …), heißt der Knopf
// „Unvollständig exportieren“ und der Prüfbericht liegt als KC_Pruefbericht.txt im ZIP.
(function (global) {
  'use strict';
  const VERSION = '1.3.0';   // 1.3.0 (r205, KC-KASSE-EINZELBUCHUNG): Gutscheinverkauf und Wechselgeld-Einlage als einzelne Vorgänge vom Manager-Dienst
  // 1.2.3 (r176, KC-PCM-UMSATZ-ERKLAERT): „Umsatz ohne Pfand“ mit „i“-Erklärung
  const DIENST = 'http://127.0.0.1:47392';
  // 1.2.0 KC-DSFINVK-SCHULUNG (19.12.2026, zweite Prüfung): auch im Schulungs-Manager – dort zum Üben. Die Schulung fragt den
  // Manager-Dienst NIE (der liefert die echten Verkäufe), nimmt nur ihren eigenen Speicher, und jede Datei ist als SCHULUNG
  // markiert (Dateiname, Hinweisdatei im ZIP, Hinweis über der Prüfung) – nicht für das Finanzamt.
  const SCHULUNG = /\/schulung\//.test(global.location?.pathname || '');
  const SCHULUNG_TEXT = 'SCHULUNG – Übungsdaten, NICHT für das Finanzamt bestimmt.';
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lies = (f, ersatz) => { try { const v = f(); return v === undefined || v === null ? ersatz : v; } catch (e) { return ersatz; } };
  const kern = () => global.KCDsfinvkExportCore;
  const tagDe = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? `${m[3]}.${m[2]}.${m[1]}` : ''; };
  const geld = (v) => Number(v || 0).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  let letztes = null, letztesVoll = false, laeuft = false;

  /* global sales, closings, articles, settings, managerTips, cashWithdrawals */
  // 1.2.1 KC-DSFINVK-OHNE-DEMO (r143, PRUEFUNG_FUENF H6): Demodaten (kc-demo-daten.js, demo:true bzw. source "demodaten")
  // tragen echte Kassen-IDs und Abschluesse - ungefiltert standen Demo-Bons und Demo-Abschluesse in der ZIP und verschoben die
  // Z-Nummern. Jetzt fliegen sie VOR dem Kern heraus (Bons, Abschluesse, Trinkgeld, Entnahmen); die Zahl steht sichtbar in der
  // Datenquelle und damit auch im Pruefbericht (Regel 11).
  const istDemo = (x) => !!(x && (x.demo === true || x.source === 'demodaten' || global.KCDemoDaten?.istDemo?.(x)));
  let demoWeg = 0;
  const ohneDemo = (liste) => { const l = Array.isArray(liste) ? liste : []; const r = l.filter((x) => !istDemo(x)); demoWeg += l.length - r.length; return r.length === l.length ? l : r; }; // ohne Demodaten: dieselbe Liste wie bisher
  function managerDaten() {
    return {
      sales: lies(() => sales, []), closings: lies(() => closings, []), articles: lies(() => articles, []), settings: lies(() => settings, {}),
      trinkgeld: lies(() => managerTips, []), entnahmen: lies(() => cashWithdrawals, [])
    };
  }
  function unternehmen(s) {
    return { name: s.clubName || '', strasse: s.clubStreet || '', plz: s.clubZip || '', ort: s.clubCity || '', land: 'DEU', steuernummer: s.taxNumber || '', ustId: s.vatId || '', standort: s.eventName || '' };
  }

  // Vollständige Bons vom Manager-Dienst; null = nicht erreichbar (dann gekürzter Speicher, sichtbar benannt)
  async function vomDienst() {
    if (SCHULUNG) return null;
    try {
      const antwort = await fetch(DIENST + '/verkaeufe-abholen', { cache: 'no-store', signal: AbortSignal.timeout(15000) });
      if (!antwort.ok) return null;
      const daten = await antwort.json();
      if (!daten || !Array.isArray(daten.verkaeufe)) return null;
      const liste = daten.verkaeufe.filter((r) => r && typeof r === 'object');
      return {
        bons: liste.filter((r) => !r.kcArt), trinkgeld: liste.filter((r) => r.kcArt === 'trinkgeld'), entnahmen: liste.filter((r) => r.kcArt === 'entnahme'),
        gutscheine: liste.filter((r) => r.kcArt === 'gutschein'), einlagen: liste.filter((r) => r.kcArt === 'einlage'),
        // 1.1.0: TSE-Signaturen und TSE-Stammdaten, die die Kasse meldet (kc-tse-relay.js ab 0.2.0). Ohne TSE: leere Listen.
        tse: { signaturen: liste.filter((r) => r.kcArt === 'tse'), stamm: liste.filter((r) => r.kcArt === 'tse-stamm') }
      };
    } catch (e) { return null; }
  }

  // Eingabe für den Kern zusammenstellen. dienst = Ergebnis von vomDienst() oder null.
  function eingabe(m, dienst, von, bis) {
    const nachId = (a, b, id) => { const map = new Map(); for (const x of [...a, ...b]) { const k = x && x[id]; if (k && !map.has(k)) map.set(k, x); } return [...map.values()]; };
    const voll = !!dienst;
    demoWeg = 0;
    m = { ...m, sales: ohneDemo(m.sales), closings: ohneDemo(m.closings), trinkgeld: ohneDemo(m.trinkgeld), entnahmen: ohneDemo(m.entnahmen) };
    if (dienst) dienst = { ...dienst, bons: ohneDemo(dienst.bons), trinkgeld: ohneDemo(dienst.trinkgeld), entnahmen: ohneDemo(dienst.entnahmen), gutscheine: ohneDemo(dienst.gutscheine), einlagen: ohneDemo(dienst.einlagen) };
    const demoText = demoWeg ? ` · ${demoWeg} Demodatensatz/-sätze nicht exportiert` : '';
    return {
      vorgabe: global.KCDsfinvkVorgabe,
      // Erst die vollständigen Bons des Dienstes, dann – nur für dort fehlende – der Speicher des PC-Managers
      bons: voll ? nachId(dienst.bons, m.sales, 'transactionId') : m.sales,
      trinkgeld: voll ? nachId(dienst.trinkgeld, m.trinkgeld, 'id') : m.trinkgeld,
      entnahmen: voll ? nachId(dienst.entnahmen, m.entnahmen, 'withdrawalId') : m.entnahmen,
      gutscheine: voll ? dienst.gutscheine : [], einlagen: voll ? dienst.einlagen : [],   // liegen nur am Stand-PC vor (wie die TSE-Signaturen)
      tse: voll ? dienst.tse : null,
      abschluesse: m.closings, artikel: m.articles, unternehmen: unternehmen(m.settings), von, bis,
      software: { marke: 'KC MarktKasse', version: lies(() => global.KC_CENTRAL_RELEASE_MANIFEST.stand.kasseBuild, '') },
      quelle: (voll ? 'Manager-Dienst am Stand-PC (vollständige Bons)' : 'Speicher des PC-Managers (gekürzte Bons – Manager-Dienst nicht erreichbar)') + demoText
    };
  }

  // Dateiname ohne Umlaute/Sonderzeichen - so kommt er auf jedem Rechner und in jedem Prüfprogramm gleich an
  function dateiname(b) {
    const u = { 'ä': 'ae', 'ö': 'oe', 'ü': 'ue', 'Ä': 'Ae', 'Ö': 'Oe', 'Ü': 'Ue', 'ß': 'ss' };
    const name = (b.unternehmen.name || 'Export').replace(/[äöüÄÖÜß]/g, (c) => u[c]).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'Export';
    return `${SCHULUNG ? 'SCHULUNG_' : ''}DSFinV-K_${name}_${b.von || 'Anfang'}_bis_${b.bis || 'Ende'}.zip`;
  }

  // 1.2.2 KC-DSFINVK-ZUHAUSE (21.12.2026, Betreiber-Bild: 28 Abschlüsse, 0 Vorgänge): Zu Hause kommen die Tagesabschlüsse über
  // das Internet, die einzelnen Bons aber nur am Stand (Manager-Dienst, „Verkäufe abholen“). Die Prüfung meldete das nur als
  // „Die Zahl der Bons weicht vom Tagesabschluss ab“ - jetzt steht oben ausdrücklich, woran es liegt und was zu tun ist.
  // Gilt nur ohne Manager-Dienst und nicht in der Schulung. Am Ergebnis und an der ZIP ändert sich nichts.
  function zuhauseHinweis(b, vollQuelle) {
    if (vollQuelle || SCHULUNG || !b || !b.zahlen || !(b.zahlen.abschluesse > 0)) return null;
    const fehlen = (b.befunde || []).some((x) => x.code === 'ABSCHLUSS-ANZAHL');
    if (b.zahlen.belege === 0) return { art: 'keine', titel: 'Hier liegen für diesen Zeitraum keine Bons vor – bitte am Stand-PC exportieren.' };
    if (fehlen) return { art: 'teil', titel: 'Hier fehlen Bons, die nur am Stand-PC liegen – bitte am Stand-PC exportieren.' };
    return null;
  }
  function zuhauseHtml(z) {
    if (!z) return '';
    return `<div class="kc-dsf-status fehler kc-dsf-zuhause" data-art="${z.art}"><strong>${esc(z.titel)}</strong>`
      + '<span>Die Tagesabschlüsse kommen über das Internet auch nach Hause, die einzelnen Bons nicht – die liegen auf dem Mini-PC am Stand. '
      + 'So geht es: 1. Mini-PC einschalten und das schwarze Fenster starten (KC_Manager_Start.cmd). 2. Am Mini-PC den PC-Manager öffnen, '
      + '„Finanzamt-Export“, denselben Zeitraum, „Daten prüfen“. Dort holt der Export die vollständigen Bons selbst. '
      + 'Notlösung: am Stand „Verkäufe abholen“ – dann sind die Bons auch hier, aber nur gekürzt.</span></div>';
  }

  function berichtHtml(b, vollQuelle) {
    const kopf = { leer: ['warn', 'Kein Export möglich'], unvollstaendig: ['fehler', 'Unvollständig – der Export erfüllt die DSFinV-K nicht vollständig'], 'mit-warnungen': ['warn', 'Export möglich – mit Warnungen'], vollstaendig: ['ok', 'Ohne Befund'] }[b.status];
    const titel = { fehler: '⛔ Fehlt / falsch', warnung: '⚠ Warnung', hinweis: 'ℹ Hinweis' };
    let h = `<div class="kc-dsf-status ${kopf[0]}"><strong>${esc(kopf[1])}</strong><span>${b.fehler} Fehler · ${b.warnungen} Warnung(en)</span></div>`;
    h += zuhauseHtml(zuhauseHinweis(b, vollQuelle));
    if (SCHULUNG) h += `<div class="kc-dsf-status warn kc-dsf-schulung"><strong>${esc(SCHULUNG_TEXT)}</strong><span>Daten aus dem Speicher des Schulungs-Managers</span></div>`;
    h += `<p class="kc-dsf-quelle ${vollQuelle ? '' : 'warn'}">Datenquelle: ${esc(b.quelle)}</p>`;
    h += `<p>Zeitraum ${esc(tagDe(b.von))} bis ${esc(tagDe(b.bis))} · ${b.zahlen.abschluesse} Tagesabschlüsse · ${b.zahlen.belege} Vorgänge (${b.zahlen.signiert} mit TSE-Signatur) · ${b.zahlen.positionen} Positionen · Umsatz ohne Pfand ${geld(b.zahlen.umsatz)}<button type="button" class="kc-umsatz-i" data-umsatz-i="export" aria-label="Erklärung: Umsatz ohne Pfand – was ist enthalten?" title="Was ist enthalten?">i</button> · Bar ${geld(b.zahlen.bar)}</p>`;
    for (const stufe of ['fehler', 'warnung', 'hinweis']) {
      const liste = b.befunde.filter((x) => x.stufe === stufe); if (!liste.length) continue;
      h += `<h3>${titel[stufe]}</h3><ul class="kc-dsf-befunde ${stufe}">` + liste.map((x) => `<li data-code="${esc(x.code)}">${x.anzahl === undefined ? '' : `<b>${x.anzahl}×</b> `}${esc(x.text)}</li>`).join('') + '</ul>';
    }
    if (b.abschluesse.length) {
      h += '<div class="table-card"><table><thead><tr><th>Kasse</th><th>Z-Nr.</th><th>Buchungstag</th><th>Vorgänge</th><th>Bons (Abschluss nennt)</th><th>Umsatz ohne Pfand</th><th>Bar</th></tr></thead><tbody>'
        + b.abschluesse.map((a) => `<tr><td>${esc(a.name)}</td><td>${a.zNr}</td><td>${esc(tagDe(a.tag))}</td><td>${a.belege}</td><td class="${a.stimmt === false ? 'kc-dsf-rot' : a.stimmt === null ? 'kc-dsf-gelb' : ''}">${a.bons} (${a.gemeldet === null ? 'unbekannt' : a.gemeldet})</td><td>${geld(a.umsatz)}</td><td>${geld(a.bar)}</td></tr>`).join('')
        + '</tbody></table></div>';
    }
    return h;
  }

  async function pruefen() {
    if (laeuft) return null;
    const von = $('kcDsfVon').value, bis = $('kcDsfBis').value, feld = $('kcDsfBericht'), knopf = $('kcDsfExport');
    if (!kern() || !global.KCDsfinvkVorgabe) { feld.innerHTML = '<div class="kc-dsf-status fehler"><strong>Export-Modul fehlt – bitte den PC-Manager neu laden.</strong></div>'; return null; }
    if (!von || !bis || von > bis) { feld.innerHTML = '<div class="kc-dsf-status warn"><strong>Bitte einen gültigen Zeitraum wählen (von ≤ bis).</strong></div>'; knopf.hidden = true; return null; }
    laeuft = true; letztes = null; knopf.hidden = true; $('kcDsfPruefen').disabled = true;
    feld.innerHTML = '<p>Daten werden geholt und geprüft …</p>';
    try {
      const dienst = await vomDienst();
      const ergebnis = kern().baue(eingabe(managerDaten(), dienst, von, bis));
      letztes = ergebnis; letztesVoll = !!dienst;
      feld.innerHTML = berichtHtml(ergebnis.bericht, !!dienst);
      if (ergebnis.dateien.length) {
        knopf.hidden = false;
        knopf.textContent = ergebnis.bericht.fehler ? 'Unvollständig exportieren (ZIP)' : 'Export speichern (ZIP)';
        knopf.classList.toggle('kc-dsf-unvollstaendig', !!ergebnis.bericht.fehler);
      }
      return ergebnis;
    } catch (err) {
      feld.innerHTML = `<div class="kc-dsf-status fehler"><strong>Prüfung fehlgeschlagen: ${esc(err && err.message || err)}</strong></div>`;
      return null;
    } finally { laeuft = false; $('kcDsfPruefen').disabled = false; }
  }

  function speichern() {
    if (!letztes || !letztes.dateien.length) return;
    const b = letztes.bericht;
    const zh = zuhauseHinweis(b, letztesVoll);
    if (b.fehler && !global.confirm(`${zh ? zh.titel + '\n\n' : ''}Der Export ist UNVOLLSTÄNDIG (${b.fehler} Fehler, siehe Prüfung).\n\nEr erfüllt die DSFinV-K so nicht vollständig. Der Prüfbericht liegt im ZIP (KC_Pruefbericht.txt).\n\nTrotzdem speichern?`)) return;
    const dateien = SCHULUNG ? [{ name: 'SCHULUNG_NICHT_FUER_DAS_FINANZAMT.txt', text: SCHULUNG_TEXT + '\r\nErstellt im Schulungs-Manager mit Übungsdaten.\r\n' }, ...letztes.dateien] : letztes.dateien;
    const blob = new Blob([kern().zip(dateien)], { type: 'application/zip' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = dateiname(b); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    global.KCManagerMessages?.[b.fehler ? 'warning' : 'success']?.(`DSFinV-K-Export gespeichert: ${a.download}${b.fehler ? ' (unvollständig – Prüfbericht liegt bei)' : ''}`);
  }

  function angaben() {
    const u = unternehmen(managerDaten().settings), feld = $('kcDsfUnternehmen'); if (!feld) return;
    const z = (name, wert, pflicht) => `<span class="${wert ? '' : pflicht ? 'kc-dsf-rot' : 'kc-dsf-grau'}">${name}: <b>${esc(wert || (pflicht ? 'fehlt' : '–'))}</b></span>`;
    feld.innerHTML = z('Name', u.name, true) + z('Straße', u.strasse, true) + z('PLZ', u.plz, true) + z('Ort', u.ort, true) + z('Steuernummer', u.steuernummer, true) + z('USt-IdNr.', u.ustId, false);
  }

  function vorgabeZeitraum() {
    const m = managerDaten(), tage = m.closings.map((c) => String(c.businessDate || c.createdAt || '').slice(0, 10)).filter((t) => /^\d{4}-\d{2}-\d{2}$/.test(t)).sort();
    const p = m.settings?.officialMarketHours?.period || global.KC_WM2026_PROGRAMM?.ZEITRAUM;
    return { von: tage[0] || p?.von || '', bis: tage[tage.length - 1] || p?.bis || '' };
  }

  function start() {
    if (!$('kcDsfPruefen')) return;
    const v = vorgabeZeitraum(); if (!$('kcDsfVon').value) $('kcDsfVon').value = v.von; if (!$('kcDsfBis').value) $('kcDsfBis').value = v.bis;
    $('kcDsfPruefen').onclick = () => { angaben(); pruefen(); };
    $('kcDsfExport').onclick = speichern;
    for (const id of ['kcDsfVon', 'kcDsfBis']) $(id).onchange = () => { letztes = null; $('kcDsfExport').hidden = true; $('kcDsfBericht').innerHTML = '<p>Zeitraum geändert – bitte neu prüfen.</p>'; };
    document.querySelector('[data-view="dsfinvk"]')?.addEventListener('click', angaben);
    angaben();
  }

  const api = { VERSION, eingabe, unternehmen, berichtHtml, zuhauseHinweis, dateiname, pruefen, speichern, start };
  global.KCDsfinvkExport = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start(); }
})(typeof window !== 'undefined' ? window : globalThis);
