#!/usr/bin/env node
'use strict';
// Kurzanleitung Bilderrechner – Bildschirmfotos der Kasse (pos/) mit nummerierten Marken.
// Aufruf:  node werkzeuge/kurzanleitung-bilderrechner/fotos.cjs [name …]   (ohne Namen: alle Aufnahmen)
// Ergebnis: bilder/<name>.jpg, bilder/marken.json (Lage der Nummern in Prozent), bilder/stand.json (Versionsanzeige).
//
// Kein Netz (KC-TESTS-OHNE-ECHTSERVER): Chromium ohne Proxy, bekannte Dienste auf 0.0.0.0 umgeleitet, jede Anfrage
// außerhalb von 127.0.0.1/localhost wird abgebrochen (browser.cjs). Wird trotzdem etwas versucht, steht es am Ende
// unter „abgewiesen“ – erreicht hat es nichts.
// Nur Beispieldaten aus dem Programm selbst (Standard-Artikel, Bediener-Pseudonyme wie „Balu“). Keine echten Namen.
// Fester Zeitpunkt: Donnerstag 17.12.2026, 16:10 Uhr (keine Happy Hour, Dienstplan-Tag stimmt).
const fs = require('fs'), path = require('path');
const { server, browser, sperreNetz } = require('./browser.cjs');
const ZIEL = path.join(__dirname, 'bilder');
const ZEIT = '2026-12-17T16:10:00+01:00';
const BREIT = 1280, HOCH = 800;   // Tablet quer

// ---------------------------------------------------------------- Hilfen im Browser
const HILFE = () => {
  const sichtbar = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  // Element per CSS-Auswahl oder per Text: "t:Text" oder "t:Text@#bereich"; "q:auswahl" = alle Treffer, erster sichtbarer
  window.__kb = {
    finde(s) {
      if (s.startsWith('t:')) {
        const [text, bereich] = s.slice(2).split('@');
        const wurzel = bereich ? document.querySelector(bereich) : document;
        if (!wurzel) return null;
        const alle = [...wurzel.querySelectorAll('*')].filter(sichtbar);
        const txt = (e) => [String(e.textContent || '').replace(/\s+/g, ' ').trim(), String(e.innerText || '').replace(/\s+/g, ' ').trim()];
        const knopf = (e) => e.matches('button,[role=button],a,label');
        return alle.find((e) => knopf(e) && txt(e).includes(text))
          || alle.find((e) => txt(e).includes(text) && e.children.length === 0)
          || alle.find((e) => knopf(e) && txt(e).some((t) => t.includes(text)))
          || alle.find((e) => e.children.length === 0 && txt(e).some((t) => t.includes(text))) || null;
      }
      return [...document.querySelectorAll(s)].find(sichtbar) || null;
    },
    tippe(s) { const e = window.__kb.finde(s); if (!e) throw new Error('nicht gefunden: ' + s); e.click(); return true; },
    box(s) { const e = window.__kb.finde(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; },
  };
};

// ---------------------------------------------------------------- Bausteine der Abläufe
const TILE = (name) => `q:.product-tile[aria-label="${name} direkt verkaufen"]`;
async function tippe(p, s, warte = 450) {
  if (s.startsWith('q:')) await p.evaluate((sel) => { const e = document.querySelector(sel); if (!e) throw new Error('nicht gefunden: ' + sel); e.click(); }, s.slice(2));
  else await p.evaluate((sel) => window.__kb.tippe(sel), s);
  await p.waitForTimeout(warte);
}
const gruppe = (p, n) => tippe(p, `q:#categories button:nth-child(${n})`);
const mengeZu = (p) => p.evaluate(() => document.querySelector('#kcMenge [data-km=zu]')?.click()).then(() => p.waitForTimeout(350));
async function warenkorb(p) {   // Beispielbon: 2 × Glühwein rot, 1 × Eierlikörpunsch, 1 × Grünkohl + Mettwurst
  await gruppe(p, 1);
  await tippe(p, TILE('Glühwein rot')); await tippe(p, 't:2@#kcMenge');
  await tippe(p, TILE('Eierlikörpunsch'));
  await gruppe(p, 2); await tippe(p, TILE('Grünkohl + Mettwurst'));
  await mengeZu(p); await gruppe(p, 1);
}
async function mehr(p, reiter) {
  await tippe(p, 'q:#moreBtn', 600);
  if (reiter) await tippe(p, `t:${reiter}@#moreDialog`, 500);
}
const mehrFunktion = async (p, text) => { await mehr(p); await tippe(p, `t:${text}@#moreDialog`, 700); };

// ---------------------------------------------------------------- Die Aufnahmen
// bereich: CSS-Auswahl für einen Ausschnitt (sonst ganzer Bildschirm), rand: Pixel um den Ausschnitt
// marken: Elemente, die eine Nummer bekommen (Reihenfolge = Nummer). Jede Marke muss gefunden werden.
const AUFNAHMEN = [
  { name: 'start', vorStart: true, ab: async () => {}, marken: ['t:KASSE STARTEN'] },
  { name: 'kommen', ab: async (p) => {
      await tippe(p, 'q:#timeClockBtn', 700);
      await p.evaluate(() => { document.getElementById('tcPosCredential').value = 'KC-0004'; });
      await tippe(p, 't:Weiter@#timeClockDialog', 900);
    }, bereich: '#timeClockDialog', rand: 6, hoch: 600, marken: ['t:Kommt@#timeClockDialog', 't:Geht@#timeClockDialog', 'q:#timeClockDialog .tc-rad, #timeClockDialog [class*=rad]', 't:KOMMEN um 16:10 buchen@#timeClockDialog'] },
  { name: 'bediener', ab: async (p) => { await tippe(p, 'q:#operatorBtn', 700); }, bereich: '#operatorDialog', rand: 6, hoch: 300, marken: ['t:Team ✓@#operatorDialog', 't:Balu@#operatorDialog'] },

  // So geht ein Verkauf
  { name: 'v1', ab: async (p) => { await gruppe(p, 1); }, marken: ['q:#categories button:nth-child(1)', TILE('Glühwein rot')] },
  { name: 'v2', ab: async (p) => { await gruppe(p, 1); await tippe(p, TILE('Glühwein rot')); await tippe(p, 't:2@#kcMenge'); }, marken: ['t:2@#kcMenge', 'q:#kcMenge [data-km=zu]'] },
  { name: 'v3', ab: warenkorb, marken: ['q:#cartList', 'q:#grandTotal'] },
  { name: 'v4', ab: warenkorb, marken: ['q:#payBtn', 'q:#kcZahlenTaste'] },
  { name: 'v5', ab: async (p) => {
      await tippe(p, 'q:#cashSoundBtn', 300);     // Ton aus → grüner Haken erscheint
      await warenkorb(p); await tippe(p, 'q:#payBtn', 500);
    }, marken: ['q:.kc-gruener-haken, #kcGruenerHaken, [class*=gruener-haken]', 'q:#accountChargeBtn'] },

  // Hauptseite
  { name: 'haupt', ab: warenkorb, marken: ['q:#categories', 'q:#productGrid', 'q:#cartList', 'q:#grandTotal', 'q:#payBtn', 'q:#staffBtn', 'q:#trainingModeTopBtn', 'q:#kcLedBlock'] },
  { name: 'korbkopf', ab: warenkorb, bereich: '.kc-bereich.bon', rand: 0, hoch: 250,
    marken: ['q:.cart-title .cart-heading-icon', 'q:#kcParkBtn', 't:3@.kc-bereich.bon', 'q:#moreQuantityBtn', 'q:#undoQuantityBtn', 'q:#voidBonBtn', 'q:#cartList .half-portion-button', 'q:#cartList .position-discount-button', 'q:#cartList .delete-row'] },
  { name: 'kopf', ab: async () => {}, bereich: 'header, .topbar, #topbar', rand: 0, links: 640, hoch: 92, lage: 'unten',
    marken: ['q:#kcHerz', 'q:.kc-led-gruppe:nth-child(1)', 'q:.kc-led-gruppe:nth-child(2)', 'q:.kc-led-gruppe:nth-child(3)', 'q:.kc-led-gruppe:nth-child(4)', 'q:#kcProgramStatusBtn', 'q:.supabase-led-group', 'q:#mirrorLayoutBtn', 'q:#screenLockBtn', 'q:#cashSoundBtn', 'q:#timeClockBtn', 'q:#dienstplanBtn', 'q:#menuBtn', 'q:#headerExitBtn', 'q:#messageHistoryBtn'] },
  { name: 'menge', ab: async (p) => { await gruppe(p, 1); await tippe(p, TILE('Glühwein rot')); await tippe(p, 't:3@#kcMenge'); },
    bereich: '#kcMenge', rand: 4, marken: ['q:#kcMenge [data-km=info]', 'q:#kcMenge [data-km=variante]', 'q:#kcMenge [data-km=zu]', 't:3@#kcMenge', 'q:#kcMenge .km-pm', 'q:#kcMenge .km-pm[data-km=plus]', 'q:#kcMenge .km-bon', 'q:#kcMenge .km-zeit'] },
  { name: 'variante', ab: async (p) => { await gruppe(p, 1); await tippe(p, 'q:.product-variant-button[aria-label="Varianten zu Glühwein rot öffnen"]', 700); }, bereich: 'dialog[open]', rand: 6, marken: [] },
  { name: 'rueckgeld', ab: async (p) => { await warenkorb(p); await tippe(p, 'q:#kcZahlenTaste', 700); await tippe(p, 't:50 €', 400); },
    marken: ['t:50 €', 't:2 €', 't:7', 'q:#undoCashBtn', 'q:#kcGegebenLoeschen', 't:Zu zahlen:', 't:BON', 'q:#kcZahlenZurueckTaste', 'q:#tipBtn', 'q:#roundUpBtn', 'q:#exactCashBtn', 'q:#payBtn', 'q:#accountChargeBtn'] },
  { name: 'erinnerung', ab: async (p) => { await gruppe(p, 1); await tippe(p, TILE('Glühwein rot')); await mengeZu(p); await p.clock.runFor(40000); await p.waitForTimeout(800); },
    marken: ['q:[data-kc-aa=bar], .kc-aa-bar', 'q:[data-kc-aa=weiter], .kc-aa-weiter', 'q:[data-kc-aa=verwerfen]'] },
  { name: 'fertig', ab: async (p) => { await warenkorb(p); await tippe(p, 'q:#payBtn', 1600); }, marken: ['t:Zum Fertigmachen', 't:Alles ausgegeben', 'q:#accountChargeBtn'] },
  { name: 'fertiggross', ab: async (p) => { await warenkorb(p); await tippe(p, 'q:#payBtn', 1600); await tippe(p, 'q:#accountChargeBtn', 900); },
    marken: ['t:🥤 Getränke', 't:🍲 Speisen', 't:✓ AUSGEGEBEN', 't:Schließen'] },

  { name: 'pfand', ab: async (p) => { await gruppe(p, 3); await tippe(p, TILE('Glasrückgabe')); await mengeZu(p); },
    marken: ['q:#categories button:nth-child(3)', TILE('Glasrückgabe'), 'q:#payBtn', 'q:#keepAsTipBtn', 'q:#staffBtn'] },
  // SONDER und Rabatt
  { name: 'sonder', ab: async (p) => { await warenkorb(p); await tippe(p, 'q:#staffBtn', 700); }, bereich: '#sonderDialog', rand: 6,
    marken: ['t:👥 PERSONAL@#sonderDialog', 't:Bauhof@#sonderDialog', 't:STAMMGAST@#sonderDialog', 't:ANDERER RABATT@#sonderDialog', 't:Abbrechen@#sonderDialog'] },
  { name: 'rabatt', ab: async (p) => { await warenkorb(p); await tippe(p, 'q:#discountBtn', 700); await tippe(p, 't:ANDERER RABATT@#sonderDialog', 700); await tippe(p, 't:STAMMGAST@#discountDialog', 500); },
    bereich: '#discountDialog', rand: 6, marken: ['t:STAMMGAST@#discountDialog', 't:10 %@#discountDialog', 't:Frei@#discountDialog', 't:✓ STAMMGAST@#discountDialog', 'q:#clearDiscountBtn', 't:Abbrechen@#discountDialog', 'q:#applyDiscountBtn'] },

  // Sammelbestellung, Parken
  { name: 'sammel', ab: async (p) => {
      await tippe(p, 'q:.cart-title .cart-heading-icon', 800);
      for (const t of ['Glühwein rot', 'Glühwein rot', 'Eierlikörpunsch']) await p.evaluate((n) => { const k = [...document.querySelectorAll('.kc-sammel-mitte *')].find((e) => e.innerText && e.innerText.trim().startsWith(n) && e.closest('button,[role=button],.kc-sammel-karte')); (k.closest('button,[role=button],.kc-sammel-karte') || k).click(); }, t).then(() => p.waitForTimeout(300));
    }, marken: ['q:.kc-sammel-kopf', 'q:.kc-sammel-spalte-kopf', 'q:.kc-sammel-karte', 't:←', 't:✕ ABBRUCH', 't:ÜBERNEHMEN', 't:💶 BAR', 't:↪ RÜCKGELD', 't:⋯ MEHR'] },
  { name: 'parken', ab: async (p) => {
      await gruppe(p, 1);
      await tippe(p, TILE('Glühwein rot')); await tippe(p, 't:2@#kcMenge'); await mengeZu(p); await tippe(p, 'q:#kcParkBtn', 700);
      await tippe(p, TILE('Eierlikörpunsch')); await mengeZu(p); await tippe(p, 'q:#kcParkBtn', 700);
      await tippe(p, 'q:#kcParkBtn', 800); await tippe(p, 'q:.kc-park-haken', 400);
    }, bereich: '#kcParkEbene', hoch: 420, marken: ['q:.kc-park-haken', 't:⬇ HOLEN', 'q:.kc-park-weg', 't:🔗 VERBINDEN', 't:✂ LÖSEN', 't:↩ ZURÜCK ZUR KASSE'] },

  // Artikel-Info
  { name: 'info1', ab: async (p) => { await gruppe(p, 1); await tippe(p, 'q:.product-info-button[aria-label="Informationen zu Glühwein rot"]', 800); }, bereich: '#productInfoDialog', rand: 6, hoch: 610,
    marken: ['t:Verkäufe & Prognose@#productInfoDialog', 't:Prognose nächste 60 Minuten@#productInfoDialog', 't:Kurzinformation@#productInfoDialog'] },
  { name: 'info2', ab: async (p) => { await gruppe(p, 1); await tippe(p, 'q:.product-info-button[aria-label="Informationen zu Glühwein rot"]', 800);
      await p.evaluate(() => { const d = document.getElementById('productInfoDialog'); [d, ...d.querySelectorAll('*')].forEach((e) => { if (e.scrollHeight > e.clientHeight + 4) e.scrollTop = 99999; }); }); await p.waitForTimeout(300); }, bereich: '#productInfoDialog', rand: 6, unten: 430,
    marken: ['t:Allergene@#productInfoDialog', 'q:#productInfoAusverkauftBtn', 'q:#productInfoSalesBtn', 'q:#productInfoDetailsBtn', 't:Schließen@#productInfoDialog'] },
  { name: 'ausverkauft', ab: async (p) => { await gruppe(p, 1); await tippe(p, 'q:.product-info-button[aria-label="Informationen zu Glühwein rot"]', 800); await tippe(p, 'q:#productInfoAusverkauftBtn', 800); },
    bereich: '#kcAusverkauftSammelDialog', rand: 6, marken: ['t:Feuerzangenbowle@#kcAusverkauftSammelDialog', 't:Abbrechen@#kcAusverkauftSammelDialog', 't:Alle sperren (2)@#kcAusverkauftSammelDialog'] },

  // MEHR
  { name: 'mehr1', ab: (p) => mehr(p), bereich: '#moreDialog', rand: 6, marken: ['t:Funktionen@#moreDialog', 't:⚙ Einstellungen@#moreDialog', 't:💶 GELD@#moreDialog', 't:↩ RÜCKGABE@#moreDialog', 't:🔐 KASSE@#moreDialog'] },
  { name: 'mehr2', ab: async (p) => { await mehr(p); await p.evaluate(() => { const d = document.querySelector('#moreDialog'); [d, ...d.querySelectorAll('*')].forEach((e) => { if (e.scrollHeight > e.clientHeight + 4) e.scrollTop = 99999; }); }); await p.waitForTimeout(400); },
    bereich: '#moreDialog', rand: 6, marken: ['t:🧾 BON UND ÜBERSICHT@#moreDialog', 't:📷 CODE MIT DER KAMERA LESEN@#moreDialog', 't:Schließen@#moreDialog'] },
  { name: 'einst1', ab: (p) => mehr(p, '⚙ Einstellungen'), bereich: '#moreDialog', rand: 6, marken: ['t:👤 Persönliche Einstellungen@#moreDialog', 't:Mehr nebeneinander@#moreDialog', 't:Gilt bis zum Schließen der Kasse@#moreDialog', 't:Klein: nur Lämpchen@#moreDialog', 't:Meldefenster und blinkendes Zeichen@#moreDialog'] },
  { name: 'einst2', ab: async (p) => { await mehr(p, '⚙ Einstellungen'); await p.evaluate(() => { const z = [...document.querySelectorAll('#moreDialog *')].find((e) => e.children.length === 0 && /BEIM VERKAUFEN/.test(e.innerText || '')); z.scrollIntoView({ block: 'start' }); }); await p.waitForTimeout(400); },
    bereich: '#moreDialog', rand: 6, marken: ['t:Ton nach jedem Verkauf@#moreDialog', 't:Fenster für die Stückzahl neben den Kacheln@#moreDialog', 't:Zeigt kurz, dass der Verkauf fertig ist@#moreDialog', 't:Meldet sich, wenn ein Verkauf offen stehen bleibt@#moreDialog', 't:Sekunden ohne Tippen@#moreDialog', 't:Nach dem Bezahlen die Artikel zum Fertigmachen zeigen@#moreDialog'] },
  { name: 'persoenlich', ab: async (p) => {
      await tippe(p, 'q:#operatorBtn', 700); await tippe(p, 't:Balu@#operatorDialog', 900);
      await p.evaluate(() => { const d = document.querySelector('dialog[open]'); if (d && d.id !== 'moreDialog') { const n = [...d.querySelectorAll('button')].find((b) => /^Nein/.test(b.innerText.trim())); if (n) n.click(); } });
      await p.waitForTimeout(500); await mehr(p, '⚙ Einstellungen');
    }, bereich: '#moreDialog', rand: 6, marken: ['t:💾 So für mich merken@#moreDialog'] },

  // Einzelne Fenster
  { name: 'trinkgeld', ab: async (p) => { await warenkorb(p); await mehrFunktion(p, 'Trinkgeld'); }, bereich: '#tipDialog', rand: 6,
    marken: ['t:0,50 €@#tipDialog', 't:Freier Betrag@#tipDialog', 't:Abbrechen@#tipDialog', 't:Trinkgeld speichern@#tipDialog'] },
  { name: 'entnahme', ab: async (p) => { await mehrFunktion(p, '💶 Entnahme'); await tippe(p, 't:🍽 ESSEN PERSONAL@#withdrawDialog', 300); }, bereich: '#withdrawDialog', rand: 6,
    marken: ['t:🍽 ESSEN PERSONAL@#withdrawDialog', 't:2. Betrag – Münzen und Scheine antippen@#withdrawDialog', 't:☐ BON / QUITTUNG VORHANDEN@#withdrawDialog', 't:Entnahme speichern@#withdrawDialog'] },
  { name: 'rekl1', ab: async (p) => {
      await tippe(p, 'q:#complaintBtn', 800);
      await p.evaluate(() => { const k = [...document.querySelectorAll('button')].filter((b) => b.offsetParent && /^Glühwein rot/.test(b.innerText.trim())); k[0].click(); k[0].click(); }); await p.waitForTimeout(300);
      await p.evaluate(() => { const k = [...document.querySelectorAll('button')].find((b) => b.offsetParent && b.innerText.trim() === '+ Rum'); k.click(); }); await p.waitForTimeout(400);
    }, marken: ['t:← Zurück', 't:Getränke', 't:Glühwein rot 3,50 €', 't:+ Rum', 't:Reklamiert', 't:Weiter → Grund', 't:✕ Abbrechen'] },
  { name: 'rekl3', ab: async (p) => {
      await tippe(p, 'q:#complaintBtn', 800);
      await p.evaluate(() => { [...document.querySelectorAll('button')].find((b) => b.offsetParent && /^Glühwein rot/.test(b.innerText.trim())).click(); }); await p.waitForTimeout(300);
      await tippe(p, 't:Weiter → Grund', 600); await tippe(p, 't:Kalt ausgegeben', 700);
    }, bereich: 'body', hoch: 450, marken: ['t:ERSATZ', 't:AUSZAHLUNG', 't:NICHTS', 't:Bonnummer (optional)'] },
  { name: 'gutschein', ab: async (p) => { await mehrFunktion(p, '🎁 Gutschein'); await tippe(p, 't:20,00 €@#gutscheinDialog', 300); }, bereich: '#gutscheinDialog', rand: 6,
    marken: ['t:Verkaufen@#gutscheinDialog', 't:Einlösen@#gutscheinDialog', 't:20,00 €@#gutscheinDialog', 't:⌨ Anderer Betrag@#gutscheinDialog', 't:Gutschein ausstellen und drucken@#gutscheinDialog'] },
  { name: 'bondruck', ab: async (p) => { await warenkorb(p); await tippe(p, 'q:#payBtn', 1600); await tippe(p, 'q:#printBonBtn', 800); }, bereich: '#bonPrintDialog', rand: 6,
    marken: ['t:Suchen@#bonPrintDialog', 't:Letzte fünf Bons@#bonPrintDialog'] },
  { name: 'xbericht', ab: async (p) => { await warenkorb(p); await tippe(p, 'q:#payBtn', 1600); await mehrFunktion(p, '📊 X-Bericht'); }, bereich: '#xBerichtDialog', rand: 6, marken: [] },
  { name: 'kopfklein', ab: async (p) => {
      await mehr(p, '⚙ Einstellungen'); await tippe(p, 't:Klein@#moreDialog', 400); await tippe(p, 't:Schließen@#moreDialog', 600);
    }, bereich: 'header, .topbar, #topbar', rand: 0, links: 640, hoch: 92, lage: 'unten', marken: ['t:LEISTE', 'q:#headerExitBtn'] },
];

// ---------------------------------------------------------------- Ablauf
const START = async (p, port, vorStart) => {
  await p.clock.install({ time: new Date(ZEIT) });
  await p.addInitScript(() => {
    localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false }));
    localStorage.setItem('kc_offers_v100', '[]');   // keine Aktion zufällig aktiv
  });
  await p.addInitScript(HILFE);
  await p.goto(`http://127.0.0.1:${port}/pos/index.html`);
  await p.waitForTimeout(1500);
  if (vorStart) return;
  await tippe(p, 't:KASSE STARTEN', 1800);
  await p.evaluate(() => { const s = window.setSystemHint; if (typeof s === 'function') s('Vollbildmodus aktiv'); });
};

async function marken(p, liste, ausschnitt, lage) {
  const aus = [], fehlt = [];
  for (const m of liste) {
    const b = await p.evaluate((s) => window.__kb.box(s.startsWith('q:') ? s.slice(2) : s), m);
    if (!b) { fehlt.push(m); aus.push(null); continue; }
    // Nummer auf die linke obere Ecke, etwas nach innen
    // lage 'unten': Nummer unter das Element (für kleine Knöpfe, die sonst verdeckt würden)
    const x = lage === 'unten' ? b.x + b.w / 2 : b.x + Math.min(10, b.w * 0.25);
    const y = lage === 'unten' ? b.y + b.h + 9 : b.y + Math.min(10, b.h * 0.3);
    const pz = (v, a, l) => Math.min(97, Math.max(3, ((v - a) / l) * 100));
    if (b.x + b.w / 2 < ausschnitt.x || b.x + b.w / 2 > ausschnitt.x + ausschnitt.width || b.y + b.h / 2 < ausschnitt.y || b.y + b.h / 2 > ausschnitt.y + ausschnitt.height) fehlt.push('außerhalb des Bildes: ' + m);
    aus.push({ x: +pz(x, ausschnitt.x, ausschnitt.width).toFixed(1), y: +pz(y, ausschnitt.y, ausschnitt.height).toFixed(1) });
  }
  return { aus, fehlt };
}

async function aufnahme(b, port, a, protokoll) {
  const ctx = await b.newContext({ viewport: { width: BREIT, height: HOCH }, deviceScaleFactor: 1.5, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const p = await ctx.newPage();
  await sperreNetz(p, protokoll);
  const fehler = []; p.on('pageerror', (e) => fehler.push(e.message));
  try {
    await START(p, port, a.vorStart);
    await a.ab(p);
    await p.waitForTimeout(400);
    let clip = { x: 0, y: 0, width: BREIT, height: HOCH };
    if (a.bereich) {
      const r = await p.evaluate((s) => { const e = [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().width > 0); if (!e) return null; const k = e.getBoundingClientRect(); return { x: k.left, y: k.top, w: k.width, h: k.height }; }, a.bereich);
      if (!r) throw new Error('Bereich fehlt: ' + a.bereich);
      const rand = a.rand || 0;
      if (a.unten) { r.y = r.y + r.h - a.unten; r.h = a.unten; }
      const x = Math.max(0, (a.links ?? r.x) - rand), y = Math.max(0, r.y - rand);
      clip = { x, y, width: Math.min(BREIT - x, (a.links != null ? BREIT - a.links : r.w) + 2 * rand), height: Math.min(HOCH - y, (a.hoch || r.h) + 2 * rand) };
    }
    const m = await marken(p, a.marken || [], clip, a.lage);
    await p.screenshot({ path: path.join(ZIEL, a.name + '.jpg'), type: 'jpeg', quality: a.bereich ? 82 : 74, clip, scale: a.bereich ? 'device' : 'css' });
    const stand = await p.evaluate(() => (typeof kcStandText === 'function' ? kcStandText() : null)).catch(() => null); // eslint-disable-line no-undef
    return { name: a.name, marken: m.aus, fehlt: m.fehlt, fehler, stand };
  } finally { await ctx.close(); }
}

(async () => {
  fs.mkdirSync(ZIEL, { recursive: true });
  const nur = process.argv.slice(2);
  const liste = AUFNAHMEN.filter((a) => !nur.length || nur.includes(a.name));
  const { s, port } = await server();
  const b = await browser();
  const protokoll = [];
  const mdatei = path.join(ZIEL, 'marken.json');
  const alle = fs.existsSync(mdatei) ? JSON.parse(fs.readFileSync(mdatei, 'utf8')) : {};
  let stand = null, probleme = 0;
  const warte = [...liste];
  const arbeiter = async () => {
    for (let a = warte.shift(); a; a = warte.shift()) {
      try {
        const e = await aufnahme(b, port, a, protokoll);
        alle[e.name] = e.marken; if (e.stand) stand = e.stand;
        if (e.fehlt.length) { probleme++; console.log(`FEHLT  ${e.name}: ${e.fehlt.join(' | ')}`); } else console.log(`ok     ${e.name} (${e.marken.length} Marken)`);
        if (e.fehler.length) console.log(`       Programmfehler im Browser: ${e.fehler.slice(0, 2).join(' / ')}`);
      } catch (x) { probleme++; console.log(`FEHLER ${a.name}: ${x.message.split('\n')[0]}`); }
    }
  };
  await Promise.all([arbeiter(), arbeiter(), arbeiter(), arbeiter()]);
  fs.writeFileSync(mdatei, JSON.stringify(alle, null, 1));
  if (stand) fs.writeFileSync(path.join(ZIEL, 'stand.json'), JSON.stringify({ stand, aufgenommen: ZEIT }, null, 1));
  await b.close(); s.close();
  const fremd = [...new Set(protokoll.map((u) => u.replace(/^(\w+:\/\/[^/]+).*/, '$1')))];
  console.log(fremd.length ? `abgewiesen (nicht erreicht): ${fremd.join(', ')}` : 'keine Anfrage nach außen');
  console.log(probleme ? `${probleme} Aufnahme(n) mit Problemen` : `alles gefunden – Versionsanzeige: ${stand}`);
  process.exitCode = probleme ? 1 : 0;
})();
