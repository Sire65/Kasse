// KC-KASSE-FERTIGMACHEN (Wunsch Hansi 05./06.12.2026: „Wenn man an der Kasse 5 verschiedene Artikel im Warenkorb hat und drückt BAR,
// weiß man danach nicht mehr, was in welchen Mengen im Warenkorb stand. Ich muss die Waren wie Getränke und Essen dann aber noch fertig
// machen“ – „Fertig machen, aber es muss sich unter Mehr ein- und ausschalten lassen.“)
// Nach jedem Verkauf bleibt eine Karte „🍽️ Zum Fertigmachen“ mit Artikeln und Mengen stehen. Zeilen einzeln abhaken, „✓ Alles ausgegeben“
// schließt den Bon. Beginnt schon der nächste Verkauf, schrumpft sie zu einer Zeile „🍽️ n offen“ über dem Warenkorb (antippen = aufklappen).
// Mehrere offene Bons werden gesammelt (ältester oben). Pfand, Rabatte und Gutscheine werden nicht angezeigt (nichts fertig zu machen).
// Nur Anzeige: Bon, Kassenbuch, Abschluss bleiben unberührt. Merker nur auf diesem Gerät (localStorage), offene Bons überstehen einen Neustart.
// Schalter unter ••• MEHR („🍽️ Zum Fertigmachen: an/aus“), Standard: an.
(function () {
  'use strict';
  var SPEICHER = 'kc_fertigmachen_v1', MAX_OFFEN = 15, MAX_ALTER_MS = 12 * 3600 * 1000;
  var auf = false; // Liste bei laufendem Verkauf aufgeklappt?

  function lesen() {
    try { var d = JSON.parse(localStorage.getItem(SPEICHER) || '{}'); return { an: d.an !== false, offen: Array.isArray(d.offen) ? d.offen : [] }; }
    catch (e) { return { an: true, offen: [] }; }
  }
  function schreiben(d) { try { localStorage.setItem(SPEICHER, JSON.stringify({ an: d.an, offen: d.offen })); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // Nur Ware, die ausgegeben werden muss – kein Pfand, kein Rabatt, kein Gutschein, keine Minus-Zeilen
  function zeilenAusBon(rec) {
    var items = Array.isArray(rec && rec.items) ? rec.items : [];
    var zeilen = [];
    items.forEach(function (i) {
      var q = Number(i && i.qty), name = String((i && (i.name || i.label)) || '').trim();
      if (!name || !(q > 0)) return;
      if (i.discountLine || i.voucherCredit || Number(i.lineTotal) < 0) return;
      if (/pfand|rabatt|gutschein|trinkgeld/i.test(String(i.category || '') + ' ' + name) || /^(DISCOUNT|POSITION-DISCOUNT|PFAND|DEPOSIT|TIP)/i.test(String(i.id || ''))) return;
      var gleich = zeilen.filter(function (z) { return z.n === name; })[0];
      if (gleich) gleich.q += q; else zeilen.push({ n: name, q: q, ok: false });
    });
    return zeilen;
  }
  function bonAufnehmen(rec) {
    if (!rec || (rec.type && rec.type !== 'sale')) return; // Rückgabe, Entnahme, Trinkgeld … nicht
    var d = lesen(); if (!d.an) return;
    var zeilen = zeilenAusBon(rec); if (!zeilen.length) return;
    var bon = String(rec.bon || rec.bonNumber || '');
    if (d.offen.some(function (b) { return b.bon === bon; })) return;
    d.offen.push({ bon: bon, zeit: rec.time || new Date().toISOString(), zeilen: zeilen });
    d.offen = d.offen.slice(-MAX_OFFEN);
    schreiben(d); auf = false; zeichnen();
  }
  function warenkorbLeer() {
    try { if (typeof state !== 'undefined' && state && Array.isArray(state.cart)) return state.cart.length === 0; } catch (e) {}
    var l = document.getElementById('cartList'); return !l || !l.querySelector('[data-key], .cart-item, .cart-row, li');
  }
  function uhr(iso) { try { return new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function platz() {
    var p = document.getElementById('kcFertigmachen'); if (p) return p;
    var l = document.getElementById('cartList'); if (!l || !l.parentNode) return null;
    // als Fläche ÜBER dem Warenkorb (nicht im Ablauf): verändert keine Höhen – das Mengenfenster misst seinen Platz selbst
    p = document.createElement('section'); p.id = 'kcFertigmachen'; p.className = 'kc-fertig'; p.setAttribute('aria-live', 'polite');
    document.body.appendChild(p); return p;
  }
  function anWarenkorb(p) {
    var l = document.getElementById('cartList'); if (!l) return;
    var r = l.getBoundingClientRect(), h = Math.max(120, Math.round(r.height));
    p.style.left = Math.round(r.left) + 'px'; p.style.top = Math.round(r.top) + 'px'; p.style.width = Math.round(r.width) + 'px'; p.style.maxHeight = h + 'px';
  }
  function kleinPlatz() {
    var k = document.getElementById('kcFertigKlein'); if (k) return k;
    var pc = document.getElementById('positionCount'); if (!pc || !pc.parentNode) return null;
    k = document.createElement('button'); k.type = 'button'; k.id = 'kcFertigKlein'; k.className = 'kc-fertig-klein'; k.setAttribute('data-fm', 'auf'); k.hidden = true;
    k.title = 'Offene Bons zum Fertigmachen anzeigen';
    pc.parentNode.insertBefore(k, pc.nextSibling); return k;
  }
  function zeichnen() {
    var p = platz(); if (!p) return;
    var d = lesen(), jetzt = Date.now();
    var offen = d.offen.filter(function (b) { return jetzt - Date.parse(b.zeit) < MAX_ALTER_MS; });
    if (offen.length !== d.offen.length) { d.offen = offen; schreiben(d); }
    var klein = kleinPlatz();
    if (!d.an || !offen.length) { p.innerHTML = ''; p.hidden = true; if (klein) klein.hidden = true; return; }
    var gross = warenkorbLeer() || auf;
    // Während ein neuer Verkauf läuft: nur ein kleiner Knopf in der Zeile „Pos. | Ges. | Pfand“ – nimmt dem Warenkorb und dem Mengenfenster keinen Platz
    if (klein) { klein.hidden = gross; klein.innerHTML = '🍽️ <b>' + offen.length + ' offen</b>'; }
    if (!gross) { p.innerHTML = ''; p.hidden = true; if (!klein) { p.hidden = false; p.innerHTML = '<button type="button" class="kc-fertig-zeile" data-fm="auf">🍽️ <b>' + offen.length + ' offen</b> zum Fertigmachen – antippen</button>'; } return; }
    p.hidden = false; anWarenkorb(p);
    p.innerHTML = offen.map(function (b) {
      return '<div class="kc-fertig-bon" data-bon="' + esc(b.bon) + '"><div class="kc-fertig-kopf">🍽️ Zum Fertigmachen · Bon ' + esc(b.bon) + ' · ' + esc(uhr(b.zeit)) + '</div>' +
        b.zeilen.map(function (z, k) {
          return '<button type="button" class="kc-fertig-pos' + (z.ok ? ' ok' : '') + '" data-fm="pos" data-k="' + k + '" aria-pressed="' + (z.ok ? 'true' : 'false') + '">' +
            '<span class="kc-fertig-haken">' + (z.ok ? '☑' : '☐') + '</span><b>' + esc(z.q) + '×</b> ' + esc(z.n) + '</button>';
        }).join('') +
        '<button type="button" class="kc-fertig-alles" data-fm="alles">✓ Alles ausgegeben</button></div>';
    }).join('') + (warenkorbLeer() ? '' : '<button type="button" class="kc-fertig-zeile" data-fm="zu">▲ einklappen</button>');
  }
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('#kcFertigmachen [data-fm], #kcFertigKlein') : null; if (!t) return;
    var d = lesen(), art = t.getAttribute('data-fm'), bonEl = t.closest('[data-bon]'), bon = bonEl && bonEl.getAttribute('data-bon');
    if (art === 'auf') { auf = true; return zeichnen(); }
    if (art === 'zu') { auf = false; return zeichnen(); }
    var b = d.offen.filter(function (x) { return x.bon === bon; })[0]; if (!b) return zeichnen();
    if (art === 'pos') { var z = b.zeilen[Number(t.getAttribute('data-k'))]; if (z) z.ok = !z.ok; }
    if (art === 'alles' || b.zeilen.every(function (z2) { return z2.ok; })) d.offen = d.offen.filter(function (x) { return x !== b; });
    schreiben(d); zeichnen();
  });
  // Schalter unter ••• MEHR
  function schalterText() { return '🍽️ Zum Fertigmachen: ' + (lesen().an ? 'an' : 'aus'); }
  function schalterEinbauen() {
    var g = document.querySelector('#moreDialog .more-grid'); if (!g || document.getElementById('kcFertigSchalter')) return;
    var b = document.createElement('button'); b.type = 'button'; b.id = 'kcFertigSchalter'; b.textContent = schalterText();
    b.title = 'Nach dem Bezahlen die Artikel mit Mengen zum Fertigmachen anzeigen (nur auf diesem Gerät)';
    b.addEventListener('click', function (e) { e.preventDefault(); var d = lesen(); d.an = !d.an; if (!d.an) d.offen = []; schreiben(d); b.textContent = schalterText(); zeichnen(); });
    g.appendChild(b);
  }
  document.addEventListener('kc:sale-completed', function () {
    setTimeout(function () {
      try { var tx = typeof allTransactions === 'function' ? allTransactions() : []; bonAufnehmen(tx[tx.length - 1]); } catch (e) { /* nur Anzeige – Verkauf ist schon gebucht */ }
    }, 0);
  });
  function start() {
    schalterEinbauen(); zeichnen();
    var l = document.getElementById('cartList');
    window.addEventListener('resize', function () { var p = document.getElementById('kcFertigmachen'); if (p && !p.hidden) anWarenkorb(p); });
    if (l && window.MutationObserver) new MutationObserver(function () { if (warenkorbLeer()) auf = false; zeichnen(); }).observe(l, { childList: true, subtree: false });
  }
  var css = document.createElement('style');
  css.textContent = '.kc-fertig{position:fixed;z-index:40;overflow:auto;background:#fff;border-radius:14px;box-shadow:0 6px 18px rgba(0,0,0,.18)}.kc-fertig[hidden]{display:none}' +
    '.kc-fertig-bon{border:3px solid #2e7d4f;border-radius:14px;background:#f2fbf5;padding:8px 10px;margin:0 0 6px}' +
    '.kc-fertig-kopf{font-weight:800;color:#1d5a37;margin:0 0 6px;font-size:1.05rem}' +
    '.kc-fertig-pos{display:flex;align-items:center;gap:10px;width:100%;text-align:left;font-size:1.35rem;line-height:1.2;padding:8px 6px;border:0;border-bottom:1px solid #cfe6d7;background:none;color:inherit;cursor:pointer}' +
    '.kc-fertig-pos.ok{opacity:.45;text-decoration:line-through}.kc-fertig-haken{font-size:1.5rem}' +
    '.kc-fertig-alles{margin-top:8px;width:100%;min-height:48px;font-size:1.1rem;font-weight:800;border-radius:12px;border:0;background:#2e7d4f;color:#fff;cursor:pointer}' +
    '.kc-fertig-klein{margin-left:8px;padding:2px 10px;min-height:30px;border-radius:999px;border:2px solid #2e7d4f;background:#f2fbf5;color:#1d5a37;font-size:.95rem;cursor:pointer;white-space:nowrap}.kc-fertig-klein[hidden]{display:none}' +
    '.kc-fertig-zeile{width:100%;min-height:44px;font-size:1.05rem;border-radius:12px;border:2px dashed #2e7d4f;background:#f2fbf5;color:#1d5a37;cursor:pointer}';
  document.head.appendChild(css);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.KCFertigmachen = { zeilenAusBon: zeilenAusBon, bonAufnehmen: bonAufnehmen, lesen: lesen, zeichnen: zeichnen };
})();
