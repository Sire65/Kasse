// KC-MB-AUSDRUCKE (01.12.2026): Ausdrucke im Club-CD (Weinrot #741521, Kochmütze, Georgia-Überschriften).
// Gedruckt wird über den Druckdialog des Geräts - dort "Als PDF speichern" wählen, dann ist es ein PDF.
//   1. Tagesprotokoll    - je Tag: Ausgaben, Zählungen, Tagesabschluss mit Stückelung (aus der Tagesstatistik)
//   2. Übergabebeleg     - je Sendung, zwei Unterschriftszeilen "gebracht" / "erhalten" (Inhalt aus app.js)
//   3. Markt-Abschluss   - Summe aller Tage, Differenzen, welche Scheine/Rollen wie oft gebraucht wurden
//   4. Leere Zählliste   - alle Sorten zum Mitschreiben beim Zählen ohne Gerät
// Die Daten für 1 und 3 kommen über denselben Weg wie die Tagesstatistik (kc-finance-bridge, nur lesen).
(function (global) {
  'use strict';

  const SCHEINE = [200, 100, 50, 20, 10, 5];
  const MUENZEN = [2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01];
  const LOGO = 'assets/kochmuetze-weiss.png';
  const el = (id) => document.getElementById(id);
  const geld = (v) => Number(v || 0).toLocaleString('de-DE', {style: 'currency', currency: 'EUR'});
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const wertName = (w) => (Number(w) >= 1 ? `${Number(w).toLocaleString('de-DE')} €` : `${Math.round(Number(w) * 100)} ct`);
  const tagLang = (tag) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(tag || ''))) return 'ohne Datum';
    const [j, m, t] = tag.split('-').map(Number);
    return new Date(j, m - 1, t).toLocaleDateString('de-DE', {weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric'});
  };
  const tagKurz = (tag) => (/^\d{4}-\d{2}-\d{2}$/.test(String(tag || '')) ? tag.split('-').reverse().join('.') : '—');
  const uhr = (iso) => {
    const d = new Date(iso || '');
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit'});
  };
  const diffText = (d) => (!Number.isFinite(d) ? '—' : Math.abs(d) < 0.005 ? '± 0,00 €' : (d > 0 ? '+' : '') + geld(d));
  const diffKlasse = (d) => (!Number.isFinite(d) ? '' : Math.abs(d) < 0.005 ? 'gut' : 'warn');

  // --- Seitenrahmen im Club-CD ---------------------------------------------------------------
  const CSS = `
    @page { size: A4; margin: 12mm 12mm 14mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font: 9.5pt/1.35 "Segoe UI", Roboto, Arial, sans-serif; color: #231f1c; background: #fff;
      -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .seite { break-after: page; }
    .seite:last-child { break-after: auto; }
    .kopf { background: #741521; color: #fff; padding: 4mm 6mm; display: flex; align-items: center; gap: 4mm; border-radius: 2mm; }
    .kopf img { height: 13mm; width: auto; }
    .kopf h1 { font: 700 15pt/1.15 Georgia, "Times New Roman", serif; margin: 0; }
    .kopf p { margin: .6mm 0 0; font-size: 8.5pt; opacity: .9; }
    .kopf .rechts { margin-left: auto; text-align: right; font-size: 8.5pt; }
    h2 { font: 700 11.5pt/1.2 Georgia, serif; color: #741521; margin: 6mm 0 2mm; border-bottom: .4mm solid #741521; padding-bottom: 1mm; }
    h3 { font: 700 10pt/1.2 Georgia, serif; color: #741521; margin: 4mm 0 1.5mm; }
    table { width: 100%; border-collapse: collapse; margin: 0 0 2mm; }
    th { text-align: left; font-size: 8pt; text-transform: uppercase; letter-spacing: .03em; color: #5a0f19; background: #f3e7e4; padding: 1.4mm 2mm; }
    td { padding: 1.6mm 2mm; border-bottom: .25mm solid #e3d6d0; vertical-align: top; }
    td.z, th.z { text-align: right; white-space: nowrap; }
    tr.summe td { border-top: .5mm solid #741521; border-bottom: 0; font-weight: 800; }
    .klein { font-size: 8pt; color: #5f544e; }
    .leer { color: #776b64; font-style: italic; margin: 1mm 0 2mm; }
    .gut { color: #166534; font-weight: 700; } .warn { color: #9a1b1b; font-weight: 700; }
    .kasten { border-left: 1.2mm solid #741521; background: #f8f1ef; padding: 2.4mm 3mm; border-radius: 0 2mm 2mm 0; margin: 3mm 0; }
    .unterschriften { display: grid; grid-template-columns: 1fr 1fr; gap: 12mm; margin-top: 16mm; break-inside: avoid; }
    .unterschriften div { font-size: 8.5pt; color: #5f544e; }
    .linie { display: block; border-top: .3mm solid #231f1c; margin-bottom: 1.2mm; }
    .fuss { margin-top: 6mm; display: flex; justify-content: space-between; font-size: 7.5pt; color: #776b64; border-top: .3mm solid #741521; padding-top: 1.4mm; }
    .feld { display: inline-block; min-width: 45mm; border-bottom: .3mm solid #231f1c; height: 6mm; vertical-align: bottom; }
    .kreuz { display: inline-block; width: 4mm; height: 4mm; border: .3mm solid #231f1c; vertical-align: -0.6mm; margin: 0 1mm 0 4mm; }
    .zaehl td { height: 9mm; vertical-align: middle; }
    .zaehl td.frei { border-bottom: .3mm solid #231f1c; }
    .beleg-kopf { display: flex; gap: 6mm; align-items: flex-start; justify-content: space-between; }
    .beleg-kopf img.qr { width: 42mm; height: 42mm; border: .3mm solid #e3d6d0; }
    .beleg-kopf small { display: block; text-align: center; font-family: monospace; font-size: 8pt; }
  `;
  function rahmen(titel, unterzeile, inhalt) {
    const gedruckt = new Date().toLocaleString('de-DE', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
    return `<section class="seite">
      <div class="kopf"><img src="${LOGO}" alt="">
        <div><h1>${esc(titel)}</h1><p>${esc(unterzeile)}</p></div>
        <div class="rechts">KC Money Butler</div></div>
      ${inhalt}
      <div class="fuss"><span>KC Money Butler · ${esc(titel)}</span><span>Gedruckt ${esc(gedruckt)}</span></div>
    </section>`;
  }

  // --- Drucken über ein unsichtbares Fenster ------------------------------------------------
  function drucken(dokTitel, seitenHtml) {
    const alt = el('mbDruckRahmen');
    if (alt) alt.remove();
    const rahmenEl = document.createElement('iframe');
    rahmenEl.id = 'mbDruckRahmen';
    rahmenEl.setAttribute('aria-hidden', 'true');
    rahmenEl.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    // base: damit das Logo (relativer Pfad) im Druckfenster gefunden wird.
    rahmenEl.srcdoc = `<!doctype html><html lang="de"><head><meta charset="utf-8"><base href="${esc(document.baseURI)}">
      <title>${esc(dokTitel)}</title><style>${CSS}</style></head><body>${seitenHtml}</body></html>`;
    rahmenEl.onload = () => {
      const w = rahmenEl.contentWindow;
      const bilder = [...w.document.images];
      Promise.all(bilder.map((b) => (b.complete ? 0 : new Promise((r) => { b.onload = b.onerror = r; }))))
        .then(() => { w.focus(); w.print(); });
    };
    document.body.appendChild(rahmenEl);
  }

  // --- Reine Auswertungen (Test) -----------------------------------------------------------
  // Summiert die Stückelung über Vorgänge: Map wert -> {stueck, rollen, mal}
  function stueckelungSumme(vorgaenge) {
    const m = new Map();
    for (const v of vorgaenge || []) {
      for (const z of v.stueckelung || []) {
        const e = m.get(z.wert) || {wert: z.wert, stueck: 0, rollen: 0, mal: 0};
        e.stueck += Number(z.stueck || 0);
        e.rollen += Number(z.rollen || 0);
        e.mal += 1;
        m.set(z.wert, e);
      }
    }
    return [...m.values()].sort((a, b) => b.wert - a.wert);
  }
  function marktAbschluss(tage) {
    const liste = [...(tage || [])].sort((a, b) => String(a.tag).localeCompare(String(b.tag)));
    const alleAusgaben = liste.flatMap((t) => t.ausgaben || []);
    const anfang = alleAusgaben.filter((a) => a.art === 'opening');
    const nach = alleAusgaben.filter((a) => a.art === 'topup');
    const mitAbschluss = liste.filter((t) => t.summe);
    const ohneAbschluss = liste.filter((t) => !t.summe);
    const summe = (arr, f) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0);
    const werte = new Map();
    const eintragen = (gruppe, schluessel) => {
      for (const z of stueckelungSumme(gruppe)) {
        const e = werte.get(z.wert) || {wert: z.wert, anfang: {stueck: 0, rollen: 0}, nach: {stueck: 0, rollen: 0}, mal: 0};
        e[schluessel].stueck += z.stueck;
        e[schluessel].rollen += z.rollen;
        e.mal += z.mal;
        werte.set(z.wert, e);
      }
    };
    eintragen(anfang, 'anfang');
    eintragen(nach, 'nach');
    return {
      tage: liste,
      ausgegeben: summe(alleAusgaben, (a) => a.betrag),
      anfangSumme: summe(anfang, (a) => a.betrag),
      nachSumme: summe(nach, (a) => a.betrag),
      nachAnzahl: nach.length,
      soll: summe(mitAbschluss, (t) => t.summe.soll),
      ist: summe(mitAbschluss, (t) => t.summe.ist),
      differenz: summe(mitAbschluss, (t) => t.summe.differenz),
      tageMitAbschluss: mitAbschluss.length,
      tageOhneAbschluss: ohneAbschluss.map((t) => t.tag),
      stueckelung: [...werte.values()].sort((a, b) => b.wert - a.wert),
    };
  }

  // --- 1. Tagesprotokoll --------------------------------------------------------------------
  function stueckZelle(stueckelung) {
    if (!stueckelung || !stueckelung.length) return '<i class="klein">nicht übermittelt</i>';
    return stueckelung.map((z) => [
      z.stueck ? `${z.stueck}× ${wertName(z.wert)}` : '',
      z.rollen ? `${z.rollen} ${z.rollen === 1 ? 'Rolle' : 'Rollen'} ${wertName(z.wert)}` : '',
    ].filter(Boolean).join(' + ')).join(' · ');
  }
  function vorgangTabelle(liste, leer) {
    if (!liste.length) return `<p class="leer">${esc(leer)}</p>`;
    return `<table><thead><tr><th>Uhrzeit</th><th>Vorgang</th><th>Kasse</th><th>Stückelung</th><th class="z">Betrag</th></tr></thead><tbody>
      ${liste.map((x) => `<tr><td>${esc(uhr(x.zeit))}</td><td>${esc(x.artText)}</td><td>${esc(x.kasse)}</td>
        <td class="klein">${stueckZelle(x.stueckelung)}</td><td class="z">${esc(geld(x.betrag))}</td></tr>`).join('')}
      <tr class="summe"><td colspan="4">Summe</td><td class="z">${esc(geld(liste.reduce((s, x) => s + x.betrag, 0)))}</td></tr>
      </tbody></table>`;
  }
  function tagesprotokollSeite(t) {
    const abschluss = t.abschluesse.length
      ? `<table><thead><tr><th>Kasse</th><th class="z">Soll</th><th class="z">Ist</th><th class="z">Differenz</th></tr></thead><tbody>
          ${t.abschluesse.map((a) => `<tr><td>${esc(a.kasse)}</td><td class="z">${esc(geld(a.soll))}</td><td class="z">${esc(geld(a.ist))}</td>
            <td class="z ${diffKlasse(a.differenz)}">${esc(diffText(a.differenz))}</td></tr>`).join('')}
          ${t.summe && t.abschluesse.length > 1 ? `<tr class="summe"><td>Gesamt</td><td class="z">${esc(geld(t.summe.soll))}</td><td class="z">${esc(geld(t.summe.ist))}</td>
            <td class="z ${diffKlasse(t.summe.differenz)}">${esc(diffText(t.summe.differenz))}</td></tr>` : ''}
        </tbody></table>${t.abschluesseErsetzt ? `<p class="klein">${t.abschluesseErsetzt} ältere Abschlüsse durch eine spätere Zählung ersetzt.</p>` : ''}`
      : `<div class="kasten"><b class="warn">${t.zaehlungen.length ? 'Gezählt, aber noch kein Tagesabschluss mit Soll/Ist.' : 'Kein Tagesabschluss vorhanden.'}</b></div>`;
    return rahmen('Tagesprotokoll', tagLang(t.tag), `
      <h2>Ausgegeben (Anfangsbestand und Nachfüllung)</h2>${vorgangTabelle(t.ausgaben, 'Keine Ausgabe an diesem Tag.')}
      <h2>Gezählt (Abend- und Nachzählung)</h2>${vorgangTabelle(t.zaehlungen, 'Keine Zählung an diesem Tag.')}
      <h2>Tagesabschluss</h2>${abschluss}
      <div class="unterschriften"><div><span class="linie"></span>Kassenwart, Datum</div><div><span class="linie"></span>Zweite Person, Datum</div></div>`);
  }

  // --- 3. Markt-Abschluss ------------------------------------------------------------------
  function mengeText(m) {
    return [m.stueck ? `${m.stueck} St.` : '', m.rollen ? `${m.rollen} ${m.rollen === 1 ? 'Rolle' : 'Rollen'}` : ''].filter(Boolean).join(' + ') || '—';
  }
  function marktAbschlussSeite(von, bis, tage) {
    const a = marktAbschluss(tage);
    const tageZeilen = a.tage.map((t) => `<tr><td>${esc(tagKurz(t.tag))}</td><td class="z">${esc(geld(t.summeAusgabe))}</td>
      <td class="z">${(t.ausgaben || []).filter((x) => x.art === 'topup').length}</td>
      <td class="z">${t.summe ? esc(geld(t.summe.soll)) : '—'}</td><td class="z">${t.summe ? esc(geld(t.summe.ist)) : '—'}</td>
      <td class="z ${t.summe ? diffKlasse(t.summe.differenz) : 'warn'}">${t.summe ? esc(diffText(t.summe.differenz)) : 'kein Abschluss'}</td></tr>`).join('');
    const stZeilen = a.stueckelung.map((s) => {
      const ges = {stueck: s.anfang.stueck + s.nach.stueck, rollen: s.anfang.rollen + s.nach.rollen};
      return `<tr><td>${esc(wertName(s.wert))}</td><td class="z">${esc(mengeText(s.anfang))}</td><td class="z">${esc(mengeText(s.nach))}</td>
        <td class="z"><b>${esc(mengeText(ges))}</b></td><td class="z">${s.mal}×</td></tr>`;
    }).join('');
    return rahmen('Markt-Abschluss', `${tagKurz(von)} bis ${tagKurz(bis)}`, `
      <h2>Auf einen Blick</h2>
      <table><tbody>
        <tr><td>Ausgegeben gesamt</td><td class="z"><b>${esc(geld(a.ausgegeben))}</b></td></tr>
        <tr><td>davon Anfangsbestände</td><td class="z">${esc(geld(a.anfangSumme))}</td></tr>
        <tr><td>davon Nachfüllungen (${a.nachAnzahl}×)</td><td class="z">${esc(geld(a.nachSumme))}</td></tr>
        <tr><td>Soll laut Kassen (${a.tageMitAbschluss} ${a.tageMitAbschluss === 1 ? 'Tag' : 'Tage'} mit Abschluss)</td><td class="z">${esc(geld(a.soll))}</td></tr>
        <tr><td>Ist gezählt</td><td class="z">${esc(geld(a.ist))}</td></tr>
        <tr class="summe"><td>Differenz gesamt</td><td class="z ${diffKlasse(a.differenz)}">${esc(diffText(a.differenz))}</td></tr>
      </tbody></table>
      ${a.tageOhneAbschluss.length ? `<div class="kasten"><b class="warn">Ohne Tagesabschluss:</b> ${a.tageOhneAbschluss.map(tagKurz).map(esc).join(', ')} – diese Tage fehlen in Soll, Ist und Differenz.</div>` : ''}
      <h2>Die einzelnen Tage</h2>
      ${a.tage.length ? `<table><thead><tr><th>Tag</th><th class="z">Ausgegeben</th><th class="z">Nachfüllungen</th><th class="z">Soll</th><th class="z">Ist</th><th class="z">Differenz</th></tr></thead>
        <tbody>${tageZeilen}</tbody></table>` : '<p class="leer">Keine Daten in diesem Zeitraum.</p>'}
      <h2>Gebrauchtes Wechselgeld – Einkaufsliste fürs nächste Jahr</h2>
      ${a.stueckelung.length ? `<table><thead><tr><th>Sorte</th><th class="z">Anfangsbestände</th><th class="z">Nachfüllungen</th><th class="z">Zusammen</th><th class="z">Wie oft</th></tr></thead>
        <tbody>${stZeilen}</tbody></table>
        <p class="klein">„Zusammen“ ist die Menge, die über den ganzen Markt ausgegeben wurde – lose Stück und Rollen getrennt, weil bei der Bank in Rollen gekauft wird. „Wie oft“ zählt die Ausgaben, in denen die Sorte vorkam.</p>`
        : '<p class="leer">Keine Stückelung übermittelt.</p>'}
      <div class="unterschriften"><div><span class="linie"></span>Kassenwart, Datum</div><div><span class="linie"></span>Vorstand, Datum</div></div>`);
  }

  // --- 4. Leere Zählliste --------------------------------------------------------------------
  function rollenInhalt() {
    try {
      const r = global.KCCashMeasureSettings?.read?.()?.rolls || [];
      return Object.fromEntries(r.map((x) => [Number(x.value), Number(x.coins)]));
    } catch { return {}; }
  }
  function zaehllisteSeite() {
    const rollen = rollenInhalt();
    const zeile = (w, istMuenze) => `<tr><td><b>${esc(wertName(w))}</b></td><td class="frei"></td>
      <td class="${istMuenze ? 'frei' : ''}">${istMuenze ? '' : '<span class="klein">–</span>'}</td>
      <td class="klein">${istMuenze && rollen[w] ? `1 Rolle = ${rollen[w]} St. = ${esc(geld(rollen[w] * w))}` : ''}</td><td class="frei"></td></tr>`;
    return rahmen('Zählliste', 'Zum Mitschreiben beim Zählen – ohne Gerät', `
      <p style="margin:4mm 0 1mm">Kasse: <span class="kreuz"></span>Kasse 1 <span class="kreuz"></span>Kasse 2 <span class="kreuz"></span>Geldkassette (beide)
        &nbsp;&nbsp; Datum: <span class="feld" style="min-width:30mm"></span></p>
      <p style="margin:2mm 0 2mm">Vorgang: <span class="kreuz"></span>Anfangsbestand <span class="kreuz"></span>Nachfüllung <span class="kreuz"></span>Abendzählung <span class="kreuz"></span>Nachzählung</p>
      <h2>Scheine</h2>
      <table class="zaehl"><thead><tr><th>Sorte</th><th class="z" style="width:30mm">Stück</th><th style="width:22mm">Rollen</th><th>Hinweis</th><th class="z" style="width:32mm">Betrag</th></tr></thead>
        <tbody>${SCHEINE.map((w) => zeile(w, false)).join('')}</tbody></table>
      <h2>Münzen</h2>
      <table class="zaehl"><thead><tr><th>Sorte</th><th class="z" style="width:30mm">lose Stück</th><th style="width:22mm">Rollen</th><th>Rolleninhalt</th><th class="z" style="width:32mm">Betrag</th></tr></thead>
        <tbody>${MUENZEN.map((w) => zeile(w, true)).join('')}</tbody></table>
      <table class="zaehl" style="margin-top:3mm"><tbody><tr class="summe"><td>Gesamtbetrag</td><td class="frei" style="width:32mm"></td></tr></tbody></table>
      <div class="unterschriften"><div><span class="linie"></span>Gezählt von</div><div><span class="linie"></span>Zweite Person</div></div>`);
  }

  // --- 2. Übergabebeleg ------------------------------------------------------------------------
  // Nimmt den von app.js gebauten Inhalt (Stückelung, Anteile, QR-Code) und setzt ihn in den CD-Rahmen.
  function uebergabebeleg() {
    const quelle = el('protokollInhalt');
    if (!quelle || !quelle.innerHTML.trim()) { alert('Zuerst die Übergabe vorbereiten.'); return; }
    const kopie = quelle.cloneNode(true);
    const canvas = quelle.querySelector('canvas');
    const qrBild = canvas ? (() => { try { return canvas.toDataURL('image/png'); } catch { return ''; } })() : '';
    const belegNr = quelle.querySelector('#protokollQrText')?.textContent || '';
    const titel = kopie.querySelector('h3')?.textContent || 'Übergabebeleg';
    const zeile = kopie.querySelector('.protokoll-kopf p')?.textContent || '';
    kopie.querySelector('.protokoll-kopf')?.remove();
    kopie.querySelectorAll('.protokoll-unterschriften').forEach((n) => n.remove());
    kopie.querySelectorAll('table').forEach((t) => {
      t.removeAttribute('class');
      t.querySelectorAll('tr.protokoll-summe').forEach((r) => { r.className = 'summe'; });
      t.querySelectorAll('tr').forEach((r) => { const z = r.lastElementChild; if (z && r.children.length > 1) z.classList.add('z'); });
    });
    kopie.querySelectorAll('h4').forEach((h) => { const n = document.createElement('h2'); n.textContent = h.textContent; h.replaceWith(n); });
    drucken('Übergabebeleg', rahmen(titel.replace('Übergabeprotokoll', 'Übergabebeleg'), zeile, `
      <div class="beleg-kopf"><div class="kasten" style="flex:1">Dieser Beleg begleitet das Geld. Beim Übergeben zählen beide nach und unterschreiben.</div>
        ${qrBild ? `<div><img class="qr" src="${qrBild}" alt="QR-Code des Belegs"><small>${esc(belegNr)}</small></div>` : ''}</div>
      ${kopie.innerHTML}
      <div class="unterschriften"><div><span class="linie"></span>Gebracht von (Name, Datum, Uhrzeit)</div><div><span class="linie"></span>Erhalten von (Name, Datum, Uhrzeit)</div></div>`));
  }

  // --- Daten holen und Knöpfe -------------------------------------------------------------------
  async function tageLaden(von, bis) {
    const ts = global.KCMoneyButlerTagesstatistik;
    if (!ts?.laden) throw new Error('Tagesstatistik nicht geladen');
    return ts.auswerten(await ts.laden(von, bis)).filter((t) => t.tag);
  }
  async function mitDaten(status, arbeit) {
    const von = el('mbTsVon')?.value, bis = el('mbTsBis')?.value;
    if (!von || !bis || von > bis) { if (status) status.textContent = 'Bitte „Von“ und „Bis“ richtig wählen.'; return; }
    if (status) status.textContent = 'Wird für den Ausdruck geladen …';
    try {
      const tage = await tageLaden(von, bis);
      if (status) status.textContent = '';
      arbeit(von, bis, tage);
    } catch (err) {
      if (status) status.textContent = global.KCMoneyButlerTagesstatistik?.fehlerText?.(err) || 'Daten konnten nicht geladen werden.';
    }
  }
  function tagesprotokolle() {
    return mitDaten(el('mbTsStatus'), (von, bis, tage) => {
      if (!tage.length) { el('mbTsStatus').textContent = 'In diesem Zeitraum gibt es nichts zu drucken.'; return; }
      const reihenfolge = [...tage].sort((a, b) => String(a.tag).localeCompare(String(b.tag)));
      drucken(`Tagesprotokoll ${tagKurz(von)}–${tagKurz(bis)}`, reihenfolge.map(tagesprotokollSeite).join(''));
    });
  }
  function marktAbschlussDrucken() {
    return mitDaten(el('mbTsStatus'), (von, bis, tage) => drucken(`Markt-Abschluss ${tagKurz(von)}–${tagKurz(bis)}`, marktAbschlussSeite(von, bis, tage)));
  }
  function zaehlliste() { drucken('Zählliste', zaehllisteSeite()); }

  function init() {
    el('mbDruckTagesprotokoll')?.addEventListener('click', tagesprotokolle);
    el('mbDruckMarktabschluss')?.addEventListener('click', marktAbschlussDrucken);
    el('mbDruckZaehlliste')?.addEventListener('click', zaehlliste);
    const knopf = el('protokoll');
    if (knopf) knopf.onclick = () => uebergabebeleg();
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once: true});
    else init();
  }

  global.KCMoneyButlerAusdrucke = {
    marktAbschluss, stueckelungSumme, tagesprotokollSeite, marktAbschlussSeite, zaehllisteSeite,
    tagesprotokolle, marktAbschlussDrucken, zaehlliste, uebergabebeleg,
  };
})(typeof window !== 'undefined' ? window : globalThis);
