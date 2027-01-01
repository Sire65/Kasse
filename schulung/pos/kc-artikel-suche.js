/* KC-KASSE-ARTIKELSUCHE (r207, Betreiber 01.01.2027): „Smoothie Maracuja mit ‚mara‘ schnell finden, egal ob Nummer oder Text“, für
   Kassen mit vielen Artikeln. Taste SUCHE am Ende der Warengruppen; Feld über den Warengruppen, eigene Tastatur unter den Kacheln.
   Warenkorb, GESAMT und BAR bleiben frei. Gefiltert wird in app.js (allProductsForCategory) über finden(), gebucht wie immer über die
   Kachel. Den Suchtext hält das vorhandene Feld #productSearchInput.
   Nach dem Antippen bleibt das Ergebnis stehen (mehrmals tippen = mehr Stück), der nächste Buchstabe beginnt eine neue Suche. Würden
   die Kacheln sofort wechseln, träfe ein schneller zweiter Tipp einen fremden Artikel. */
(function (global) {
  'use strict';
  if (global.KCArtikelSuche) return;
  const VERSION = '1.0.0', doc = document;
  const el = (id) => doc.getElementById(id);

  /* ---- Suchen: reine Funktionen ---- */
  // Gleich klingende Schreibweisen werden gleich: Umlaute, c/k, ph/f, th/t, y/i, Doppelbuchstaben („marakuja“, „gluh“, „smoothi“).
  function einfach(t) {
    return String(t == null ? '' : t).toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/([aou])e/g, '$1').replace(/ph/g, 'f').replace(/th/g, 't').replace(/ck/g, 'k').replace(/c/g, 'k').replace(/y/g, 'i')
      .replace(/([a-z])\1+/g, '$1');
  }
  const worte = (t) => einfach(t).split(/[^a-z0-9]+/).filter(Boolean);
  // Kleinster Abstand des Suchworts zu irgendeinem Anfang des Worts (ein Buchstabe falsch, zu viel, vergessen oder zwei vertauscht).
  function abstandAnfang(such, wort) {
    let vor2 = null, vor = Array.from({ length: wort.length + 1 }, (_, i) => i);
    for (let i = 1; i <= such.length; i++) {
      const neu = [i];
      for (let j = 1; j <= wort.length; j++) {
        neu[j] = Math.min(vor[j] + 1, neu[j - 1] + 1, vor[j - 1] + (such[i - 1] === wort[j - 1] ? 0 : 1));
        if (vor2 && j > 1 && such[i - 1] === wort[j - 2] && such[i - 2] === wort[j - 1]) neu[j] = Math.min(neu[j], vor2[j - 2] + 1);
      }
      vor2 = vor; vor = neu;
    }
    return Math.min(...vor);
  }
  // Nummer: 01103, 1103 oder kurz 101 für 01001 (Warengruppe + zwei Stellen). 0 = genau, 1 = fängt so an, -1 = nein.
  function nummer(artikel, ziffern) {
    const voll = String(artikel.barcode || '').replace(/\D/g, ''); if (!voll) return -1;
    const kurz = (voll.match(/^0([1-9])0(\d\d)$/) || []).slice(1).join('');
    const formen = [voll, voll.replace(/^0+/, ''), kurz].filter(Boolean);
    return formen.includes(ziffern) ? 0 : formen.some((n) => n.startsWith(ziffern)) ? 1 : -1;
  }
  // Rang: 0 Nummer genau, 1 Name beginnt so, 2 jedes Suchwort beginnt ein Wort, 3 kommt irgendwo vor, 4 Tippfehler. Keine Treffer: -1.
  function rang(artikel, teile, ganz, tippfehler) {
    const name = worte(artikel.name), alle = [...new Set([...name, ...worte(artikel.shortName), ...worte(artikel.receiptText)])];
    let r = !tippfehler && name.join(' ').startsWith(ganz) ? 1 : 2;
    for (const t of teile) {
      if (/^\d+$/.test(t)) { const n = nummer(artikel, t); if (n === 0 && teile.length === 1) return 0; if (n >= 0) continue; }
      if (alle.some((w) => w.startsWith(t))) continue;
      if (t.length > 1 && alle.some((w) => w.includes(t))) { r = Math.max(r, 3); continue; }
      const erlaubt = !tippfehler || /\d/.test(t) || t.length < 4 ? 0 : t.length < 8 ? 1 : 2;
      if (!erlaubt || !alle.some((w) => abstandAnfang(t, w) <= erlaubt)) return -1;
      r = 4;
    }
    return r;
  }
  // haeufig: Artikelkennungen, meistverkaufte zuerst. Innerhalb eines Rangs kommen sie vorn, sonst bleibt die Reihenfolge.
  function finden(liste, text, haeufig) {
    const teile = worte(text); if (!teile.length) return (liste || []).slice();
    const ganz = teile.join(' '), oft = haeufig || [], platz = (a) => { const i = oft.indexOf(a.id); return i < 0 ? oft.length : i; };
    const lauf = (tippfehler) => (liste || []).map((a, i) => ({ a, i, r: rang(a, teile, ganz, tippfehler) })).filter((x) => x.r >= 0);
    let t = lauf(false); if (!t.length) t = lauf(true);
    return t.sort((x, y) => x.r - y.r || platz(x.a) - platz(y.a) || x.i - y.i).map((x) => x.a);
  }

  /* ---- Bedienung ---- */
  const REIHEN = ['1234567890', 'qwertzuiop', 'asdfghjkl', 'yxcvbnm'], RAND = 6, TASTATUR_MIN = 190;
  let feld = null, tastatur = null, neuBeginnen = false, waechter = null;
  const offen = () => !!feld && !feld.hidden;
  const eingabe = () => el('productSearchInput');
  const text = () => (eingabe() ? eingabe().value : '');
  // Eigene Grafik statt Emoji: ältere Tablets zeichnen das Emoji grau.
  const LUPE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" stroke-width="3"/><path d="M15 15l6 6" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/></svg>';
  const knopf = () => '<span class="kc-suche-halter"><button type="button" id="kcSucheTaste" title="Artikel suchen (Name oder Nummer)" aria-label="Artikel suchen, Name oder Nummer">' + LUPE + '<b>SUCHE</b></button></span>';

  function bauen() {
    if (feld) return;
    const stil = doc.createElement('style'); stil.id = 'kcSucheStil'; stil.textContent = `
#categories > .kc-suche-halter{display:flex!important;position:sticky;right:0;z-index:3;padding:0!important;flex:0 0 96px;min-width:48px!important;align-self:center;height:48px}
.kc-bereich.gruppen.leiste > #categories > .kc-suche-halter{height:66px}.kc-bereich.gruppen.spalte > #categories > .kc-suche-halter{width:100%;align-self:stretch}
#categories #kcSucheTaste{display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;gap:2px!important;flex:1 1 0!important;width:100%!important;min-width:0!important;
  height:100%!important;min-height:0!important;max-height:none!important;margin:0!important;padding:2px!important;border:2px solid #0f766e!important;border-radius:10px!important;background:#0f766e!important;color:#fff!important;touch-action:manipulation}
#categories #kcSucheTaste::before,#categories #kcSucheTaste::after{display:none!important}
#categories #kcSucheTaste svg{width:28px!important;height:28px!important;flex:0 0 auto}#kcSucheText svg{width:28px;height:28px;flex:0 0 auto;color:#0f766e}#kcSucheTaste b{font-size:11px;line-height:1;letter-spacing:.02em}
@media(max-width:900px){.kc-bereich.gruppen.leiste > #categories > button{min-width:44px!important}}
#kcSucheFeld,#kcSucheTastatur{position:fixed;z-index:40;box-sizing:border-box;background:#e8eef4}
#kcSucheFeld[hidden],#kcSucheTastatur[hidden]{display:none!important}
#kcSucheFeld{display:flex;align-items:center;gap:8px;padding:6px}
#kcSucheText{flex:1 1 0;min-width:0;height:100%;max-height:72px;display:flex;align-items:center;gap:8px;padding:0 12px;box-sizing:border-box;border:3px solid #0f766e;border-radius:12px;background:#fff;color:#0f172a;font-size:24px;font-weight:800;white-space:nowrap;overflow:hidden}
#kcSucheText .wort{overflow:hidden;text-overflow:ellipsis}#kcSucheText .wort.leer{color:#64748b;font-weight:600;font-size:17px}#kcSucheText .wort.fertig{color:#94a3b8}
#kcSucheZahl{margin-left:auto;flex:0 0 auto;font-size:15px;color:#0f766e}#kcSucheZahl.nichts{color:#b91c1c}
#kcSucheFertig{flex:0 0 auto;height:100%;max-height:72px;min-height:44px;padding:0 14px;border:0;border-radius:12px;background:#334155;color:#fff;font-size:16px;font-weight:900;touch-action:manipulation}
#kcSucheTastatur{display:grid;grid-template-rows:repeat(4,minmax(0,1fr));gap:5px;padding:5px}
#kcSucheTastatur div{display:grid;grid-template-columns:repeat(20,minmax(0,1fr));gap:4px;min-height:0}
#kcSucheTastatur button{grid-column:span 2;min-width:0;min-height:0;margin:0;padding:0;border:1px solid #94a3b8;border-radius:8px;background:#fff;color:#0f172a;font-size:22px;font-weight:800;touch-action:manipulation;user-select:none;-webkit-user-select:none}
#kcSucheTastatur button:active{background:#99f6e4}#kcSucheTastatur .ziffer{background:#dbeafe}
#kcSucheTastatur .weg{background:#fecaca}#kcSucheTastatur .leertaste,#kcSucheTastatur .alles{font-size:14px;grid-column:span 3}`;
    doc.head.appendChild(stil);
    feld = doc.createElement('div'); feld.id = 'kcSucheFeld'; feld.hidden = true; feld.setAttribute('role', 'search');
    feld.innerHTML = '<div id="kcSucheText" role="status" aria-live="polite">' + LUPE + '<span class="wort"></span><span id="kcSucheZahl"></span></div><button type="button" id="kcSucheFertig">FERTIG</button>';
    tastatur = doc.createElement('div'); tastatur.id = 'kcSucheTastatur'; tastatur.hidden = true; tastatur.setAttribute('aria-label', 'Tastatur für die Artikelsuche');
    const taste = (w, k = '', name = w.toUpperCase(), lang = '') => `<button type="button" data-suche="${w}"${k ? ` class="${k}"` : ''}${lang ? ` aria-label="${lang}"` : ''}>${name}</button>`;
    tastatur.innerHTML = REIHEN.map((r, i) => `<div>${[...r].map((z) => taste(z, i ? '' : 'ziffer')).join('')}${i === 2 ? taste('zurueck', 'weg', '⌫', 'Letztes Zeichen löschen') : ''}${i === 3 ? taste('leer', 'leertaste', 'LEER', 'Leerzeichen') + taste('alles', 'alles', 'NEU', 'Suche leeren') : ''}</div>`).join('');
    doc.body.append(feld, tastatur);
    el('kcSucheFertig').addEventListener('click', schliesse);
    // Ohne Fokus auf der Taste: sonst löst das Enter eines Scanners die zuletzt getippte Taste aus.
    [feld, tastatur].forEach((e) => e.addEventListener('mousedown', (x) => x.preventDefault()));
    tastatur.addEventListener('click', (e) => { const b = e.target.closest('button[data-suche]'); if (b) tippe(b.dataset.suche); });
  }

  // Lage gemessen, nicht geraten: Feld über den Warengruppen, Tastatur von der Unterkante der Kacheln bis zum Bildrand. Ist dort zu
  // wenig Platz, ragt sie in die Kacheln; die Liste bekommt dann unten Luft, damit jede Kachel erreichbar bleibt.
  function legen() {
    const g = el('productGrid'), k = el('categories'), rg = g && g.getBoundingClientRect(), rk = k && k.getBoundingClientRect();
    if (!rg || !rg.width || !rk || !rk.width) return false;
    const setze = (e, l, t, b, h) => { Object.assign(e.style, { left: l + 'px', top: t + 'px', width: b + 'px', height: h + 'px' }); };
    setze(feld, rk.left, rk.top, rk.width, Math.max(rk.height, 56));
    const sicht = doc.documentElement.clientHeight, platz = sicht - rg.bottom - RAND, hoehe = Math.min(Math.max(platz, TASTATUR_MIN), 320);
    setze(tastatur, rg.left, platz >= TASTATUR_MIN ? rg.bottom + RAND : sicht - hoehe, rg.width, hoehe);
    g.style.paddingBottom = platz >= TASTATUR_MIN ? '' : Math.ceil(hoehe - platz) + 'px';
    return true;
  }
  function zeichnen() {
    try { state.productPage = 0; renderProducts(); } catch (e) { console.warn('Artikelsuche', e); } // eslint-disable-line no-undef
    const w = feld.querySelector('.wort'), z = el('kcSucheZahl'), t = text(), n = doc.querySelectorAll('#productGrid .product-tile').length;
    w.textContent = t ? t.toUpperCase() : 'Name oder Nummer'; w.className = 'wort' + (t ? neuBeginnen ? ' fertig' : '' : ' leer');
    z.textContent = !t ? '' : n ? `${n} Treffer` : 'Nichts gefunden'; z.className = t && !n ? 'nichts' : '';
  }
  function tippe(w) {
    if (!offen()) return;
    let t = text();
    if (w === 'alles') t = '';
    else if (w === 'zurueck') t = t.slice(0, -1);
    else { if (neuBeginnen) t = ''; t = (t + (w === 'leer' ? ' ' : w)).replace(/^ +/, '').replace(/ {2,}/g, ' ').slice(0, 30); }
    neuBeginnen = false; eingabe().value = t; zeichnen();
  }
  const verdeckt = () => ['kcZahlenEbene', 'kcSammelEbene', 'kcReklamationEbene', 'kcParkEbene'].some((id) => { const e = el(id); return !!e && !e.hidden && e.getClientRects().length > 0; })
    || doc.body.classList.contains('kc-zahl-zoom') || doc.body.classList.contains('kc-korb-zoom');
  function oeffne() {
    bauen(); if (offen()) return true;
    feld.hidden = tastatur.hidden = false;
    if (!legen()) { feld.hidden = tastatur.hidden = true; return false; }
    neuBeginnen = false; eingabe().value = ''; zeichnen();
    clearInterval(waechter); waechter = setInterval(() => { if (verdeckt() || !legen()) schliesse(); }, 300);
    return true;
  }
  function schliesse() {
    clearInterval(waechter); waechter = null; if (!offen()) return;
    feld.hidden = tastatur.hidden = true; neuBeginnen = false; eingabe().value = ''; el('productGrid').style.paddingBottom = '';
    zeichnen();
  }

  doc.addEventListener('click', (e) => {
    if (e.target.closest('#kcSucheTaste')) return void oeffne();
    if (offen() && text() && e.target.closest('#productGrid .product-tile, #productGrid .product-variant-button')) { neuBeginnen = true; feld.querySelector('.wort').classList.add('fertig'); }
  }, true);
  doc.addEventListener('kc:sale-completed', schliesse); // nächster Kunde beginnt mit der gewohnten Ansicht
  global.addEventListener('resize', () => { if (offen()) legen(); });

  global.KCArtikelSuche = { VERSION, finden, einfach, knopf, oeffne, schliesse, tippe, offen };
  bauen(); try { renderCategories(); } catch (e) { /* kommt beim nächsten Zeichnen */ } // eslint-disable-line no-undef
})(window);
