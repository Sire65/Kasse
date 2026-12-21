/* KC Verzehraufstellung fuer Kundenkonten - PC-Manager (15.12.2026)
   Feature-ID: KC-PCM-VERZEHRAUFSTELLUNG · Beschreibung und Definition of Done: VERZEHRAUFSTELLUNG.md

   Betreiber: "PC-Manager einen Knopf 'Verzehraufstellung' fuer Kundenkonten bauen."
   Aus den Verkaeufen "auf Konto" (method === "account-charge", wie kc-sonderbuchungen.js) entsteht je Konto und
   Zeitraum eine druckfertige A4-Seite: Datum | Menge x Artikel | Betrag, gleiche Artikel je Tag zusammengefasst,
   Glaspfand und Glasrueckgabe als eigene Zeilen, Tagessummen, Gesamtbetrag, Bitte um Ausgleich an den Kassenwart.
   Bewusst NICHT auf der Seite: das Wort fuer einen Steuerbeleg, Bon-Nummern, ein Pfand-Hinweis.

   Regeln:
   - Liest nur. Einzige Schreibstelle: die Empfaengeradresse am Kundenkonto (auf Knopfdruck).
   - Betraege je Zeile kommen aus dem vorhandenen KCSalesImportCore.bonZeilen (kein zweiter Rechenweg).
   - Uebungsbuchungen (training) zaehlen nie.
   - Zuordnung zum Konto: 1. Konto am Vorgang, 2. Kontobuchung der Kasse (kcPostAccount: accountId/transactionId),
     3. Tagesabschluss nennt fuer die Kasse genau EIN Konto, 4. es gibt ueberhaupt nur ein Konto.
     Was danach nicht eindeutig ist, wird NICHT geraten, sondern sichtbar als "nicht zugeordnet" gemeldet.
   - Pruefung: Summe muss dem Kontoumsatz der Tagesabschluesse (accountBreakdown) entsprechen. Abweichung wird
     sichtbar gemeldet; fehlt ein Abschluss, heisst das "nicht pruefbar" - nie "stimmt". */
(function (global) {
  'use strict';
  const VERSION = '1.0.1';
  const FEATURE_ID = 'KC-PCM-VERZEHRAUFSTELLUNG';
  const KONTO_EREIGNISSE_KEY = 'kc_account_events_v029'; // Schluessel der Kasse (pos/app.js), nur lesend

  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const cent = (n) => Math.round((Number(n) || 0) * 100);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const gleich = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

  function eur(n) {
    const c = cent(n), s = Math.abs(c), ganz = String(Math.floor(s / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (c < 0 ? '−' : '') + ganz + ',' + String(s % 100).padStart(2, '0') + ' €';
  }
  /* Buchungstag in deutscher Ortszeit (ein Verkauf um 00:30 Uhr gehoert nicht zum UTC-Vortag). */
  let tagFormat = null;
  function tagVon(zeit) {
    const text = String(zeit || '');
    const d = new Date(text);
    if (!text || Number.isNaN(d.getTime())) return text.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
    try {
      tagFormat = tagFormat || new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });
      return tagFormat.format(d);
    } catch (e) { return text.slice(0, 10); }
  }
  const datumKurz = (iso) => { const [j, m, t] = String(iso).split('-'); return `${t}.${m}.${j}`; };
  function datumLang(iso) {
    const [j, m, t] = String(iso).split('-').map(Number);
    const wt = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][new Date(Date.UTC(j, m - 1, t)).getUTCDay()];
    return `${wt}., ${datumKurz(iso)}`;
  }

  const kern = () => global.KCSalesImportCore || (typeof require === 'function' ? require('../cores/sales-import-core/sales-import-core.js') : null);
  const istKontoVorgang = (t) => !t.training && t.type !== 'personal' && t.type !== 'helfer' && String(t.method || t.payment || '') === 'account-charge';
  const vorgangBetrag = (t) => Number(t.total ?? t.due ?? 0);
  const abschlussTag = (c) => String(c?.businessDate || c?.effectiveDate || c?.periodEnd || c?.createdAt || c?.time || '').slice(0, 10);

  /* Kontoumsatz laut Tagesabschluessen im Zeitraum: je Kasse die genannten Konten mit Betrag. */
  function abschluesseImZeitraum(closings, von, bis) {
    const gesehen = new Set(), liste = [];
    (closings || []).forEach((c) => {
      if (!c || c.training || !c.registerId) return;
      const tag = abschlussTag(c);
      if ((von && tag < von) || (bis && tag > bis)) return;
      const id = c.closingId || `${c.registerId}|${c.createdAt}`;
      if (gesehen.has(id)) return;
      gesehen.add(id); liste.push(c);
    });
    return liste;
  }

  /* Rechnet die Aufstellung. Reine Funktion - laeuft im Browser und im Test. */
  function berechne(eingabe) {
    const sales = eingabe.sales || [], konten = eingabe.accounts || [], kontoId = eingabe.kontoId;
    const von = eingabe.von || '', bis = eingabe.bis || '';
    const konto = konten.find((a) => a.id === kontoId) || { id: kontoId, name: kontoId };
    const passtKonto = (id, name) => (id && gleich(id, konto.id)) || (name && (gleich(name, konto.name) || gleich(name, konto.id)));
    const ereignisse = new Map();
    (eingabe.kontoEreignisse || []).forEach((e) => {
      if (!e || !e.transactionId || e.training) return;
      ereignisse.set(e.transactionId, e);
      if (e.voidReversalTransactionId) ereignisse.set(e.voidReversalTransactionId, e); // Storno gehoert zum selben Konto
    });
    const abschluesse = abschluesseImZeitraum(eingabe.closings, von, bis);

    // Welche Konten nennen die Abschluesse - je Kasse und insgesamt?
    const kontenJeKasse = new Map(), kontenGesamt = new Set();
    abschluesse.forEach((c) => (Array.isArray(c.accountBreakdown) ? c.accountBreakdown : []).forEach((k) => {
      const name = String(k?.name || '').trim(); if (!name) return;
      if (!kontenJeKasse.has(c.registerId)) kontenJeKasse.set(c.registerId, new Set());
      kontenJeKasse.get(c.registerId).add(name.toLowerCase()); kontenGesamt.add(name.toLowerCase());
    }));
    const einzigerName = (menge) => (menge && menge.size === 1 ? [...menge][0] : null);

    const zuordnung = { vorgang: 0, kontobuchung: 0, abschluss: 0, einzigesKonto: 0 };
    const offen = { anzahl: 0, betrag: 0 };
    const meine = [];
    sales.filter(istKontoVorgang).forEach((t) => {
      const tag = tagVon(t.time || t.endTime);
      if ((von && tag < von) || (bis && tag > bis)) return;
      const e = ereignisse.get(t.transactionId) || ereignisse.get(t.originalTransactionId);
      let weg = null, meins = false;
      if (t.accountId || t.accountName) { weg = 'vorgang'; meins = passtKonto(t.accountId, t.accountName); }
      else if (e) { weg = 'kontobuchung'; meins = passtKonto(e.accountId, e.accountName); }
      else {
        const jeKasse = kontenJeKasse.get(t.registerId);
        const name = jeKasse ? einzigerName(jeKasse) : einzigerName(kontenGesamt);
        if (name) { weg = 'abschluss'; meins = passtKonto(null, name); }
        else if (!(jeKasse || kontenGesamt.size) && konten.length === 1) { weg = 'einzigesKonto'; meins = konten[0].id === konto.id; }
      }
      if (!weg) { offen.anzahl++; offen.betrag += vorgangBetrag(t); return; }
      if (!meins) return;
      zuordnung[weg]++; meine.push({ t, tag });
    });

    // Zeilen je Tag zusammenfassen
    const glasPfand = Number(eingabe.glasPfandPreis) > 0 ? Number(eingabe.glasPfandPreis) : 2;
    const REIHE = { ware: 0, pfandAus: 1, pfandZurueck: 2, rabatt: 3, offen: 4 };
    const tage = new Map(), jeKasse = new Map();
    let vorgangSumme = 0, nichtAufgeschluesselt = 0;
    meine.forEach(({ t, tag }) => {
      vorgangSumme += vorgangBetrag(t);
      const kasse = jeKasse.get(t.registerId) || { registerId: t.registerId, name: t.registerName || t.registerId, betrag: 0 };
      if (!tage.has(tag)) tage.set(tag, new Map());
      const zeilen = tage.get(tag);
      // Vorgang direkt aus der Kasse (noch nicht ueber den Verkaufs-Kern eingelesen)? Dann erst vereinheitlichen.
      const einheitlich = t.betraege === undefined && (t.due !== undefined || t.kcSchlank) ? kern().transaction(t) : t;
      kern().bonZeilen(einheitlich).forEach((z) => {
        const betrag = Number(z.betrag) || 0, menge = Number(z.qty) || 0;
        if (z.anteil === 'gutschein' || (!betrag && !menge)) return;
        let name = z.name, art = z.anteil;
        if (z.virtuell && z.anteil === 'pfandAus') name = cent(z.price) === cent(glasPfand) ? 'Glaspfand' : 'Pfand';
        if (z.anteil === 'offen') { name = 'Weitere Beträge (Pfand/Zusätze)'; nichtAufgeschluesselt += betrag; }
        const stueck = menge ? cent(betrag / menge) : 0;
        const schluessel = `${art}|${name}|${stueck}`;
        const zeile = zeilen.get(schluessel) || { art, name, menge: 0, betrag: 0 };
        zeile.menge += menge; zeile.betrag += betrag; zeilen.set(schluessel, zeile);
        kasse.betrag += betrag;
      });
      jeKasse.set(t.registerId, kasse);
    });
    const tagListe = [...tage.keys()].sort().map((tag) => {
      const zeilen = [...tage.get(tag).values()].map((z) => ({ ...z, betrag: r2(z.betrag) }))
        .filter((z) => z.menge || cent(z.betrag))
        .sort((a, b) => (REIHE[a.art] ?? 9) - (REIHE[b.art] ?? 9));
      return { tag, zeilen, summe: r2(zeilen.reduce((s, z) => s + z.betrag, 0)) };
    }).filter((t) => t.zeilen.length);
    const summe = r2(tagListe.reduce((s, t) => s + t.summe, 0));

    // Pruefung gegen die Tagesabschluesse
    const abschlussJeKasse = new Map();
    abschluesse.forEach((c) => {
      const eintrag = abschlussJeKasse.get(c.registerId) || { registerId: c.registerId, name: c.registerName || c.registerId, betrag: 0, anzahl: 0 };
      eintrag.anzahl++;
      (Array.isArray(c.accountBreakdown) ? c.accountBreakdown : []).forEach((k) => { if (passtKonto(null, k?.name)) eintrag.betrag += Number(k.amount) || 0; });
      abschlussJeKasse.set(c.registerId, eintrag);
    });
    const kassenIds = [...new Set([...jeKasse.keys(), ...abschlussJeKasse.keys()])].sort();
    const kassen = kassenIds.map((id) => {
      const a = jeKasse.get(id), b = abschlussJeKasse.get(id);
      const aufstellung = r2(a ? a.betrag : 0), abschluss = b ? r2(b.betrag) : null;
      return { registerId: id, name: (a || b).name, aufstellung, abschluss, differenz: abschluss === null ? null : r2(aufstellung - abschluss) };
    }).filter((k) => cent(k.aufstellung) || cent(k.abschluss));
    const abschlussSumme = r2(kassen.reduce((s, k) => s + (k.abschluss || 0), 0));
    const ohneAbschluss = kassen.filter((k) => k.abschluss === null);
    let status = 'ok';
    if (!tagListe.length) status = 'leer';
    else if (ohneAbschluss.length) status = 'unbekannt';
    else if (kassen.some((k) => cent(k.differenz)) || cent(summe) !== cent(abschlussSumme)) status = 'abweichung';
    const warnungen = [];
    if (offen.anzahl) warnungen.push(`${offen.anzahl} Kontobuchung${offen.anzahl === 1 ? '' : 'en'} über ${eur(offen.betrag)} ${offen.anzahl === 1 ? 'ist' : 'sind'} keinem Konto eindeutig zuzuordnen und ${offen.anzahl === 1 ? 'fehlt' : 'fehlen'} in dieser Aufstellung.`);
    if (cent(vorgangSumme) !== cent(summe)) warnungen.push(`Die Zeilen ergeben ${eur(summe)}, die Kassenvorgänge ${eur(vorgangSumme)}.`);
    if (cent(nichtAufgeschluesselt)) warnungen.push(`${eur(nichtAufgeschluesselt)} sind von der Kasse nicht nach Artikel aufgeschlüsselt und stehen als „Weitere Beträge“ in der Aufstellung.`);

    return {
      konto, von, bis, tage: tagListe, summe, anzahlVorgaenge: meine.length, zuordnung,
      ersterTag: tagListe.length ? tagListe[0].tag : null, letzterTag: tagListe.length ? tagListe[tagListe.length - 1].tag : null,
      pruefung: { status, aufstellung: summe, abschluss: kassen.length && ohneAbschluss.length === kassen.length ? null : abschlussSumme, differenz: r2(summe - abschlussSumme), kassen, ohneAbschluss: ohneAbschluss.map((k) => k.name) },
      nichtZugeordnet: { anzahl: offen.anzahl, betrag: r2(offen.betrag) }, warnungen
    };
  }

  function pruefText(d) {
    const p = d.pruefung, jeKasse = p.kassen.map((k) => `${k.name}: ${eur(k.aufstellung)}${k.abschluss === null ? ' (kein Abschluss)' : cent(k.differenz) ? ` – Abschluss ${eur(k.abschluss)}` : ''}`).join(' · ');
    if (p.status === 'leer') return { art: 'unbekannt', text: 'Im gewählten Zeitraum gibt es für dieses Konto keine Buchungen.' };
    if (p.status === 'ok') return { art: 'ok', text: `Geprüft: ${eur(p.aufstellung)} entsprechen dem Kontoumsatz der Tagesabschlüsse. ${jeKasse}` };
    if (p.status === 'unbekannt') return { art: 'unbekannt', text: `Nicht prüfbar: Für ${p.ohneAbschluss.join(', ')} liegt im Zeitraum kein Tagesabschluss vor. Die Summe ${eur(p.aufstellung)} ist damit nicht bestätigt. ${jeKasse}` };
    return { art: 'abweichung', text: `Abweichung: Aufstellung ${eur(p.aufstellung)}, Tagesabschlüsse ${eur(p.abschluss)} (Unterschied ${eur(p.differenz)}). Bitte vor dem Versand klären. ${jeKasse}` };
  }

  function titel(d) {
    if (!d.ersterTag) return 'Verzehraufstellung';
    return d.ersterTag === d.letzterTag ? `Verzehraufstellung vom ${datumKurz(d.ersterTag)}` : `Verzehraufstellung vom ${datumKurz(d.ersterTag)} bis ${datumKurz(d.letzterTag)}`;
  }

  /* Druckfertige A4-Seite als eigenstaendiges HTML-Dokument. variante: "kopfbogen" (Weinrot/Beige, Kochmuetze) | "neutral". */
  function seiteHtml(d, opt) {
    const o = opt || {}, cd = o.variante !== 'neutral';
    const club = o.absender?.name || 'Köcheclub Werne', absZeilen = (o.absender?.zeilen || []).filter(Boolean);
    const emp = o.empfaenger || {}, empName = emp.name || d.konto.name || '';
    const empZeilen = [emp.zusatz, emp.strasse, [emp.plz, emp.ort].filter(Boolean).join(' ')].filter(Boolean);
    const anzahlZeilen = d.tage.reduce((n, t) => n + t.zeilen.length + 1, 0);
    const dicht = anzahlZeilen > 46 ? 'sehr-dicht' : anzahlZeilen > 34 ? 'dicht' : '';
    const zeilen = d.tage.map((t) => t.zeilen.map((z, i) => {
      const text = z.menge ? `${String(z.menge).replace('-', '−')} × ${z.name}` : z.name;
      return `<tr><td>${i === 0 ? datumLang(t.tag) : ''}</td><td>${esc(text)}</td><td class="r">${eur(z.betrag)}</td></tr>`;
    }).join('') + `<tr class="tagsumme"><td colspan="2">Summe ${datumLang(t.tag)}</td><td class="r">${eur(t.summe)}</td></tr>`).join('');
    const kopf = cd
      ? `<header class="kopf">${o.logoUrl ? `<img src="${esc(o.logoUrl)}" alt="">` : ''}<div><div class="club">${esc(club)}</div><div class="since">since 1991 · Gemeinsam kochen, gemeinsam helfen</div></div></header>`
      : `<header class="kopf-n"><div class="club">${esc(club)}</div></header>`;
    const rot = cd ? '#7a1f2b' : '#000';
    const anlass = o.veranstaltung ? `${esc(o.veranstaltung)} – Stand des ${esc(club)}. ` : '';
    return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>${esc(titel(d))} – ${esc(empName)}</title><style>
@page { size: A4; margin: 0 0 8mm }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact }
html, body { margin: 0 }
body { font: 10pt/1.45 "Segoe UI", "DejaVu Sans", Arial, sans-serif; color: #1f1b18; background: #fff }
.blatt { padding: ${cd ? '0' : '18mm'} 0 0 }
${cd ? `.kopf { background: #7a1f2b; color: #fff; display: flex; align-items: center; gap: 6mm; padding: 5mm 20mm; border-bottom: 2mm solid #ecdfcb }
.kopf img { height: 15mm }
.kopf .club { font-size: 20pt; font-weight: 700; letter-spacing: .5px }
.since { font-size: 9pt; color: #f6efe4 }` : `.kopf-n { padding: 0 20mm 3mm; border-bottom: .3mm solid #000 }
.kopf-n .club { font-size: 16pt; font-weight: 700 }`}
.inhalt { padding: 5mm 20mm 0 }
.absz { font-size: 7.5pt; color: #77736c; border-bottom: .2mm solid #ccc; display: inline-block; margin-bottom: 2mm }
.adr { display: flex; justify-content: space-between; margin-top: 3mm; min-height: 24mm }
.meta { align-self: flex-start; border-collapse: collapse } .meta td { padding: 0 0 0 4mm; font-size: 9pt } .meta td:first-child { color: #77736c }
h1 { font-size: 14pt; margin: 6mm 0 2mm; color: ${rot} }
table.pos { width: 100%; border-collapse: collapse; font-size: 9pt }
.pos th { text-align: left; padding: 1.6mm 2mm; background: ${cd ? '#7a1f2b' : '#fff'}; color: ${cd ? '#fff' : '#000'}; border-bottom: .4mm solid #000 }
.pos td { padding: .6mm 2mm; border-bottom: .2mm solid ${cd ? '#e2dccf' : '#ddd'} }
.pos tr:nth-child(even) td { background: ${cd ? '#f6efe4' : '#fff'} }
.pos .r { text-align: right; white-space: nowrap }
.pos td:first-child { white-space: nowrap; width: 30mm }
.tagsumme td { font-style: italic; color: #52514e; text-align: right; background: #fff !important }
.gesamt td { font-weight: 700; font-size: 11pt; border-top: .5mm solid #000; border-bottom: none; background: ${cd ? '#ecdfcb' : '#fff'} !important }
.bitte { margin-top: 4mm }
.fuss { margin-top: 3mm; padding: 4mm 20mm; page-break-inside: avoid; font-size: 7.5pt; color: ${cd ? '#f6efe4' : '#555'}; background: ${cd ? '#7a1f2b' : '#fff'}; border-top: ${cd ? 'none' : '.2mm solid #000'}; display: flex; justify-content: space-between }
tr { page-break-inside: avoid }
.dicht table.pos { font-size: 8.2pt } .dicht .pos td { padding: .3mm 2mm } .dicht h1 { margin-top: 4mm } .dicht .adr { min-height: 20mm }
.sehr-dicht table.pos { font-size: 7.4pt } .sehr-dicht .pos td { padding: .1mm 2mm; line-height: 1.25 } .sehr-dicht h1 { margin-top: 3mm } .sehr-dicht .adr { min-height: 18mm } ${cd ? '.sehr-dicht .kopf { padding: 3mm 20mm } .sehr-dicht .kopf img { height: 11mm }' : ''}
@media screen { body { background: #e7e5e4 } .blatt { background: #fff; width: 210mm; min-height: 297mm; margin: 0 auto } }
</style></head><body class="${dicht}"><div class="blatt">
${kopf}
<div class="inhalt">
<div class="adr"><div>
<div class="absz">${esc([club, ...absZeilen].join(' · '))}</div><br>
<b>${esc(empName)}</b>${empZeilen.map((z) => '<br>' + esc(z)).join('')}
</div><table class="meta"><tr><td>Datum</td><td>${datumKurz(o.belegdatum || tagVon(new Date().toISOString()))}</td></tr></table></div>
<h1>${esc(titel(d))}</h1>
<p>${anlass}Die folgenden Speisen und Getränke wurden über das Kundenkonto <b>${esc(d.konto.name || empName)}</b> ohne Barzahlung ausgegeben.</p>
<table class="pos"><thead><tr><th>Datum</th><th>Menge × Artikel</th><th class="r">Betrag</th></tr></thead>
<tbody>${zeilen}
<tr class="gesamt"><td colspan="2">Gesamtbetrag</td><td class="r">${eur(d.summe)}</td></tr></tbody></table>
<p class="bitte">Offener Betrag: <b>${eur(d.summe)}</b>. Wir bitten um Ausgleich an unseren Kassenwart.<br><br>
Vielen Dank für die gute Zusammenarbeit!<br><br>
______________________________<br>Kassenwart, ${esc(club)}</p>
</div>
<footer class="fuss"><span>${esc([club, ...absZeilen].join(' · '))}</span><span>${esc(o.veranstaltung || '')}</span></footer>
</div></body></html>`;
  }

  /* ---------- Oberflaeche im PC-Manager ---------- */
  const $ = (id) => document.getElementById(id);
  const lies = (fn, ersatz) => { try { const w = fn(); return w === undefined || w === null ? ersatz : w; } catch (e) { return ersatz; } };
  /* eslint-disable no-undef */
  const managerDaten = () => ({
    sales: lies(() => sales, []), closings: lies(() => closings, []), accounts: lies(() => accounts, []),
    settings: lies(() => settings, {}), articles: lies(() => articles, [])
  });
  /* eslint-enable no-undef */
  function kontoEreignisse() {
    // Laufen Kasse und PC-Manager auf demselben Rechner, liegen die Kontobuchungen der Kasse im selben Speicher.
    try { const liste = JSON.parse(localStorage.getItem(KONTO_EREIGNISSE_KEY) || '[]'); return Array.isArray(liste) ? liste : []; } catch (e) { return []; }
  }
  function zeitraumVorgabe(m) {
    const p = m.settings?.officialMarketHours?.period || global.KC_WM2026_PROGRAMM?.ZEITRAUM;
    if (p?.von && p?.bis) return { von: p.von, bis: p.bis };
    const tage = m.sales.filter(istKontoVorgang).map((t) => tagVon(t.time)).sort();
    return { von: tage[0] || '', bis: tage[tage.length - 1] || '' };
  }
  function aktuell() {
    const m = managerDaten(), kontoId = $('kcVzKonto').value;
    const glas = m.articles.find((a) => a.id === 'glasplus');
    const d = berechne({ sales: m.sales, closings: m.closings, accounts: m.accounts, kontoEreignisse: kontoEreignisse(), kontoId, von: $('kcVzVon').value, bis: $('kcVzBis').value, glasPfandPreis: glas?.price });
    const html = seiteHtml(d, {
      variante: $('kcVzVariante').value,
      absender: { name: m.settings.clubName || 'Köcheclub Werne', zeilen: [m.settings.clubAddress].filter(Boolean) },
      empfaenger: { name: $('kcVzEmpName').value.trim(), zusatz: $('kcVzEmpZusatz').value.trim(), strasse: $('kcVzEmpStrasse').value.trim(), plz: $('kcVzEmpPlz').value.trim(), ort: $('kcVzEmpOrt').value.trim() },
      veranstaltung: m.settings.eventName || '',
      logoUrl: new URL('assets/kc-kochmuetze-weiss.png', location.href).href
    });
    return { d, html };
  }
  function zeichnen() {
    const { d, html } = aktuell(), p = pruefText(d), z = d.zuordnung;
    const wege = [[z.vorgang + z.kontobuchung, 'über die Kontobuchung der Kasse'], [z.abschluss, 'über den Tagesabschluss (dort nur dieses Konto)'], [z.einzigesKonto, 'weil es nur dieses eine Konto gibt']]
      .filter(([n]) => n).map(([n, t]) => `${n} ${t}`).join(', ');
    $('kcVzPruefung').className = `kc-vz-pruefung ${p.art}`;
    $('kcVzPruefung').innerHTML = `<strong>${esc(p.text)}</strong>`
      + d.warnungen.map((w) => `<span class="kc-vz-warnung">⚠ ${esc(w)}</span>`).join('')
      + (d.anzahlVorgaenge ? `<small>${d.anzahlVorgaenge} Buchung${d.anzahlVorgaenge === 1 ? '' : 'en'} · Zuordnung: ${esc(wege)}</small>` : '');
    $('kcVzPruefung').dataset.status = d.pruefung.status;
    $('kcVzDrucken').disabled = !d.tage.length;
    $('kcVzVorschau').srcdoc = html;
  }
  function kontoGewaehlt() {
    const a = managerDaten().accounts.find((x) => x.id === $('kcVzKonto').value) || {};
    $('kcVzEmpName').value = a.addressName || a.name || '';
    $('kcVzEmpZusatz').value = a.addressExtra || '';
    $('kcVzEmpStrasse').value = a.addressStreet || '';
    $('kcVzEmpPlz').value = a.addressZip || '';
    $('kcVzEmpOrt').value = a.addressCity || '';
    $('kcVzAdresseStatus').textContent = '';
    zeichnen();
  }
  function adresseSpeichern() {
    const m = managerDaten(), a = m.accounts.find((x) => x.id === $('kcVzKonto').value);
    if (!a) return;
    a.addressName = $('kcVzEmpName').value.trim(); a.addressExtra = $('kcVzEmpZusatz').value.trim();
    a.addressStreet = $('kcVzEmpStrasse').value.trim(); a.addressZip = $('kcVzEmpPlz').value.trim(); a.addressCity = $('kcVzEmpOrt').value.trim();
    // 1.0.1 (r147, M9): saveAll wirft bei vollem Speicher nicht mehr, sondern meldet false – dann nicht „gespeichert“ anzeigen
    try { if (saveAll() === false) throw new Error('nicht gespeichert – siehe roten Hinweis oben'); $('kcVzAdresseStatus').textContent = 'Adresse am Konto gespeichert.'; } // eslint-disable-line no-undef
    catch (e) { $('kcVzAdresseStatus').textContent = 'Adresse konnte nicht gespeichert werden: ' + (e?.message || e); }
  }
  function drucken() {
    const rahmen = $('kcVzVorschau');
    try { rahmen.contentWindow.focus(); rahmen.contentWindow.print(); }
    catch (e) { alert('Die Druckansicht konnte nicht geöffnet werden: ' + (e?.message || e)); }
  }
  function baueDialog() {
    if ($('kcVzDialog')) return;
    const dlg = document.createElement('dialog');
    dlg.id = 'kcVzDialog'; dlg.className = 'kc-vz-dialog';
    dlg.innerHTML = `
      <div class="kc-vz-kopf"><h2>Verzehraufstellung für ein Kundenkonto</h2><button type="button" id="kcVzZu" aria-label="Schließen">✕</button></div>
      <div class="kc-vz-koerper">
        <div class="kc-vz-wahl">
          <label>Konto<select id="kcVzKonto"></select></label>
          <div class="kc-vz-zeile"><label>Von<input type="date" id="kcVzVon"></label><label>Bis<input type="date" id="kcVzBis"></label></div>
          <button type="button" id="kcVzZeitraum" class="kc-vz-leise">Veranstaltungszeitraum</button>
          <label>Aussehen<select id="kcVzVariante"><option value="kopfbogen">Kopfbogen Köcheclub (Weinrot)</option><option value="neutral">Neutral (schwarz-weiß)</option></select></label>
          <fieldset><legend>Empfänger</legend>
            <label>Name<input id="kcVzEmpName" autocomplete="off"></label>
            <label>Zusatz<input id="kcVzEmpZusatz" autocomplete="off" placeholder="z. B. Ansprechpartner"></label>
            <label>Straße und Hausnummer<input id="kcVzEmpStrasse" autocomplete="off"></label>
            <div class="kc-vz-zeile"><label>PLZ<input id="kcVzEmpPlz" autocomplete="off" inputmode="numeric"></label><label>Ort<input id="kcVzEmpOrt" autocomplete="off"></label></div>
            <button type="button" id="kcVzAdresse" class="kc-vz-leise">Adresse am Konto speichern</button><small id="kcVzAdresseStatus"></small>
          </fieldset>
          <div id="kcVzPruefung" class="kc-vz-pruefung" role="status"></div>
          <button type="button" id="kcVzDrucken" class="kc-vz-haupt">Als PDF speichern</button>
          <small class="kc-vz-tipp">Im Druckfenster als Ziel „Als PDF speichern“ wählen.</small>
        </div>
        <iframe id="kcVzVorschau" title="Vorschau Verzehraufstellung"></iframe>
      </div>`;
    document.body.appendChild(dlg);
    $('kcVzZu').onclick = () => dlg.close();
    $('kcVzKonto').onchange = kontoGewaehlt;
    ['kcVzVon', 'kcVzBis', 'kcVzVariante'].forEach((id) => { $(id).onchange = zeichnen; });
    ['kcVzEmpName', 'kcVzEmpZusatz', 'kcVzEmpStrasse', 'kcVzEmpPlz', 'kcVzEmpOrt'].forEach((id) => { $(id).oninput = zeichnen; });
    $('kcVzZeitraum').onclick = () => { const z = zeitraumVorgabe(managerDaten()); $('kcVzVon').value = z.von; $('kcVzBis').value = z.bis; zeichnen(); };
    $('kcVzAdresse').onclick = adresseSpeichern;
    $('kcVzDrucken').onclick = drucken;
  }
  function oeffnen() {
    baueDialog();
    const m = managerDaten(), wahl = $('kcVzKonto'), vorher = wahl.value;
    wahl.innerHTML = m.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name || a.id)}</option>`).join('');
    if (!m.accounts.length) { alert('Es ist noch kein Kundenkonto angelegt.'); return; }
    if (vorher && m.accounts.some((a) => a.id === vorher)) wahl.value = vorher;
    if (!$('kcVzVon').value && !$('kcVzBis').value) { const z = zeitraumVorgabe(m); $('kcVzVon').value = z.von; $('kcVzBis').value = z.bis; }
    kontoGewaehlt();
    const dlg = $('kcVzDialog'); if (!dlg.open) dlg.showModal();
  }
  function anbinden() {
    const knopf = $('kcVerzehraufstellungBtn'); if (!knopf || knopf.dataset.kcVz) return;
    knopf.dataset.kcVz = '1';
    knopf.addEventListener('click', () => { if (typeof requireAuth === 'function') requireAuth(oeffnen); else oeffnen(); }); // eslint-disable-line no-undef
  }

  const api = { VERSION, FEATURE_ID, berechne, seiteHtml, pruefText, titel, eur, tagVon, oeffnen };
  global.KCVerzehraufstellung = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', anbinden); else anbinden();
  }
})(typeof window !== 'undefined' ? window : globalThis);
