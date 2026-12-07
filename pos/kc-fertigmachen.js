// KC-KASSE-FERTIGMACHEN (Wunsch Hansi 05./06.12.2026: „Wenn man an der Kasse 5 verschiedene Artikel im Warenkorb hat und drückt BAR,
// weiß man danach nicht mehr, was in welchen Mengen im Warenkorb stand. Ich muss die Waren wie Getränke und Essen dann aber noch fertig
// machen“ – „Fertig machen, aber es muss sich unter Mehr ein- und ausschalten lassen.“)
// Nach jedem Verkauf bleibt eine Karte „🍽️ Zum Fertigmachen“ mit Artikeln und Mengen stehen. Zeilen einzeln abhaken, „✓ Alles ausgegeben“
// schließt den Bon. Beginnt schon der nächste Verkauf, schrumpft sie zu einer Zeile „🍽️ n offen“ über dem Warenkorb (antippen = aufklappen).
// Mehrere offene Bons werden gesammelt (ältester oben). Pfand, Rabatte und Gutscheine werden nicht angezeigt (nichts fertig zu machen).
// Nur Anzeige: Bon, Kassenbuch, Abschluss bleiben unberührt. Merker nur auf diesem Gerät (localStorage), offene Bons überstehen einen Neustart.
// Schalter unter ••• MEHR („🍽️ Zum Fertigmachen: an/aus“), Standard: an.
//
// KC-KASSE-FERTIG-GROSS (Wunsch Hansi 06.12.2026): „Nach dem Tipp auf BAR ist der Warenkorb leer und ich weiß nicht genau, was ich
// herstellen muss.“ Solange der Warenkorb leer ist und ein Bon noch nicht ausgegeben wurde, wird der Knopf 📄 AUF KONTO neben BAR zum
// grünen Spezialknopf „🍽️ FERTIGMACHEN“ (er hat in diesem Moment nichts zu tun – ohne Artikel gibt es nichts aufs Konto zu buchen).
// Direkt nach BAR pulsiert er kurz. Antippen öffnet ein großes Fenster: links Getränke, rechts Speisen (Kombis in ihre Teile zerlegt),
// jede Spalte scrollt bei vielen Artikeln, unten „✓ AUSGEGEBEN“. Danach – oder sobald der nächste Artikel getippt wird – ist der Knopf
// sofort wieder AUF KONTO. Nach jedem Wechsel nimmt der Knopf 0,4 s keine Tipps an (kein Tipp landet im falschen Vorgang).
// Schalter unter ••• MEHR „🍽️ Großes Fenster nach BAR: an/aus“, Standard: aus (dann nur über den Spezialknopf).
// Abhaken einzelner Zeilen im großen Fenster ist eingebaut, aber bewusst noch NICHT aktiviert (HAEKCHEN_GROSS).
//
// KC-KASSE-AUSGABE-TABLET (Wunsch Hansi 07.12.2026): Ein zweites Tablet im Stand-WLAN zeigt die Bons zum Fertigmachen
// (shared/ausgabe-tablet.html). Nach BAR geht der Bon von selbst über den Kassen-Dienst an den Stand-PC (nur Bonnummer,
// Uhrzeit, Teile mit Menge und Spalte). Ist ein Ausgabe-Tablet für diese Kasse verbunden, heißt der grüne Knopf
// „📲 AN AUSGABE · n offen“ und das große Fenster geht nach BAR nicht von selbst auf; ohne Ausgabe-Tablet alles wie bisher.
// „Ausgegeben“ an einer Stelle gilt auch an der anderen (Abgleich alle 4 s, solange Bons offen sind). Kassieren hängt nie
// davon ab: alles läuft nebenbei, ohne Antwort gilt „nicht verbunden“. Übungs-Bons (Training/Schulung) gehen nie hinaus.
//
// KC-KASSE-FERTIG-KLEIN-SCHALTER (Wunsch Hansi 07.12.2026): Neuer Schalter unter ••• MEHR
// „🍽️ Kleines Fenster über dem Warenkorb: an/aus“, Standard: an (wie bisher). Aus: die Karte über dem Warenkorb und der kleine
// Knopf „🍽️ n offen“ erscheinen nicht mehr. Grüner Knopf, großes Fenster und Ausgabe-Tablet bleiben unberührt; die Bons werden
// weiter gesammelt. „🍽️ Zum Fertigmachen: an/aus“ schaltet wie bisher alles ab.
(function () {
  'use strict';
  var SPEICHER = 'kc_fertigmachen_v1', MAX_OFFEN = 15, MAX_ALTER_MS = 12 * 3600 * 1000;
  var auf = false; // Liste bei laufendem Verkauf aufgeklappt?
  var HAEKCHEN_GROSS = false; // KC-KASSE-FERTIG-GROSS: Abhaken im großen Fenster – vorbereitet, für später (Wunsch: erst mal nicht nötig)
  var TASTE_SPERRE_MS = 400, PULS_MS = 3000;

  function lesen() {
    try { var d = JSON.parse(localStorage.getItem(SPEICHER) || '{}'); return { an: d.an !== false, klein: d.klein !== false, grossAuto: d.grossAuto === true, offen: Array.isArray(d.offen) ? d.offen : [], erledigtMelden: Array.isArray(d.erledigtMelden) ? d.erledigtMelden : [] }; }
    catch (e) { return { an: true, klein: true, grossAuto: false, offen: [], erledigtMelden: [] }; }
  }
  function schreiben(d) { try { localStorage.setItem(SPEICHER, JSON.stringify({ an: d.an, klein: d.klein !== false, grossAuto: d.grossAuto === true, offen: d.offen, erledigtMelden: (d.erledigtMelden || []).slice(-50) })); } catch (e) {} }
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
  // KC-KASSE-FERTIG-GROSS: Spalte eines Artikels aus seiner Warengruppe (Stammdaten, keine feste Artikelliste):
  // 'g' = Getränke (links), 's' = Speisen (rechts), 'o' = Sonstiges (rechts darunter).
  function produktZu(id, name) {
    try { if (typeof PRODUCTS !== 'undefined' && Array.isArray(PRODUCTS)) return PRODUCTS.filter(function (p) { return (id && p.id === id) || (!id && name && p.name === name); })[0] || null; } catch (e) {}
    return null;
  }
  function spalteFuer(kategorie) {
    var k = String(kategorie || ''), gruppe = null;
    try { if (typeof GROUPS !== 'undefined' && Array.isArray(GROUPS)) gruppe = GROUPS.filter(function (g) { return g.name === k; })[0] || null; } catch (e) {}
    var kennung = String((gruppe && gruppe.id) || '') + ' ' + k + ' ' + String((gruppe && gruppe.shortName) || '');
    if (/\bWG01\b|getr[äa]nk|drink/i.test(kennung)) return 'g';
    if (/\bWG02\b|speise|essen|food/i.test(kennung)) return 's';
    return 'o';
  }
  function teileAusBon(rec) {
    var teile = [];
    function dazu(name, q, kat) {
      name = String(name || '').trim(); if (!name || !(q > 0)) return;
      if (/pfand|rabatt|gutschein|trinkgeld/i.test(String(kat || '') + ' ' + name)) return;
      var sp = spalteFuer(kat), gleich = teile.filter(function (t) { return t.n === name && t.s === sp; })[0];
      if (gleich) gleich.q += q; else teile.push({ n: name, q: q, s: sp, ok: false });
    }
    (Array.isArray(rec && rec.items) ? rec.items : []).forEach(function (i) {
      var q = Number(i && i.qty), name = String((i && (i.name || i.label)) || '').trim();
      if (!name || !(q > 0)) return;
      if (i.discountLine || i.voucherCredit || Number(i.lineTotal) < 0) return;
      if (/^(DISCOUNT|POSITION-DISCOUNT|PFAND|DEPOSIT|TIP)/i.test(String(i.id || ''))) return;
      // Kombis einzeln auflisten: jedes Teil in seine eigene Spalte
      if (i.isPackage && Array.isArray(i.components) && i.components.length) {
        i.components.forEach(function (c) { var p = produktZu(c && c.id, c && c.name); dazu((c && c.name) || (p && p.name), q, p && p.category); });
        return;
      }
      var p = produktZu(i.id, name);
      dazu(name, q, i.category || (p && p.category));
    });
    return teile;
  }
  // Ältere offene Bons (vor KC-KASSE-FERTIG-GROSS gespeichert) haben nur „zeilen“ – Spalte über den Artikelnamen nachschlagen
  function teileVon(b) {
    if (Array.isArray(b.teile) && b.teile.length) return b.teile;
    return (b.zeilen || []).map(function (z) { var p = produktZu(null, z.n); return { n: z.n, q: z.q, s: spalteFuer(p && p.category), ok: !!z.ok }; });
  }
  function bonAufnehmen(rec) {
    if (!rec || (rec.type && rec.type !== 'sale')) return; // Rückgabe, Entnahme, Trinkgeld … nicht
    var d = lesen(); if (!d.an) return;
    var zeilen = zeilenAusBon(rec); if (!zeilen.length) return;
    var bon = String(rec.bon || rec.bonNumber || '');
    if (d.offen.some(function (b) { return b.bon === bon; })) return;
    var neu = { bon: bon, zeit: rec.time || new Date().toISOString(), zeilen: zeilen, teile: teileAusBon(rec) };
    if (rec.training) neu.uebung = true; // KC-KASSE-AUSGABE-TABLET: Übungs-Bons nie ans Ausgabe-Tablet
    d.offen.push(neu);
    d.offen = d.offen.slice(-MAX_OFFEN);
    schreiben(d); auf = false; zeichnen();
    pulsieren();
    if (neu.uebung || !ausgabeMoeglich()) { if (d.grossAuto) grossOeffnen(); return; }
    // Mit Ausgabe-Tablet: erst nach der Antwort entscheiden, ob das große Fenster hier von selbst aufgeht (nur ohne Tablet)
    ausgabeBonSenden(neu).then(function () {
      if (d.grossAuto && !ausgabeVerbunden && warenkorbLeer() && offeneBons().some(function (x) { return x.bon === neu.bon; })) grossOeffnen();
    });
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
    tasteAktualisieren(d.an ? offen : []);
    if (gross_offen()) grossZeichnen();
    // KC-KASSE-FERTIG-KLEIN-SCHALTER: kleines Fenster aus -> nur grüner Knopf / großes Fenster / Ausgabe-Tablet
    if (!d.an || !d.klein || !offen.length) { p.innerHTML = ''; p.hidden = true; if (klein) klein.hidden = true; return; }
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
    if (art === 'alles' || b.zeilen.every(function (z2) { return z2.ok; })) { d.offen = d.offen.filter(function (x) { return x !== b; }); ausgabeErledigtVormerken(d, b); }
    schreiben(d); zeichnen(); ausgabeErledigtSenden();
  });
  // ---------------- KC-KASSE-FERTIG-GROSS: Spezialknopf (AUF KONTO) und großes Fenster ----------------
  var tasteModus = false, tasteSperreBis = 0, pulsUhr = null, grossIndex = 0;
  function taste() { return document.getElementById('accountChargeBtn'); }
  function artikelZahl(b) { return teileVon(b).reduce(function (a, t) { return a + Number(t.q || 0); }, 0); }
  function tasteAktualisieren(offen) {
    var k = taste(); if (!k || !k.classList) return;
    var modus = !!(offen && offen.length) && warenkorbLeer();
    if (modus !== tasteModus) { tasteModus = modus; tasteSperreBis = Date.now() + TASTE_SPERRE_MS; }
    k.classList.toggle('kc-fertig-taste', modus);
    k.classList.toggle('kc-fertig-ausgabe', modus && ausgabeVerbunden);
    if (modus && ausgabeVerbunden) {
      // KC-KASSE-AUSGABE-TABLET: Ausgabe-Tablet verbunden - Antippen zeigt die Bons trotzdem hier im großen Fenster
      k.setAttribute('data-kc-fertig-text', '📲 AN AUSGABE'); k.setAttribute('data-kc-fertig-zahl', offen.length + ' offen');
      k.setAttribute('aria-label', 'An Ausgabe-Tablet – ' + offen.length + ' offen – antippen zeigt die Bons hier');
    } else if (modus) {
      var text = offen.length > 1 ? offen.length + ' Bons offen' : artikelZahl(offen[0]) + ' Artikel';
      k.setAttribute('data-kc-fertig-text', '🍽️ FERTIGMACHEN'); k.setAttribute('data-kc-fertig-zahl', text);
      k.setAttribute('aria-label', 'Fertigmachen anzeigen – ' + text);
    } else {
      k.removeAttribute('data-kc-fertig-text'); k.removeAttribute('data-kc-fertig-zahl'); k.removeAttribute('aria-label');
      k.classList.remove('kc-fertig-puls');
    }
  }
  function pulsieren() {
    var k = taste(); if (!k || !tasteModus) return;
    k.classList.remove('kc-fertig-puls'); void k.offsetWidth; k.classList.add('kc-fertig-puls');
    clearTimeout(pulsUhr); pulsUhr = setTimeout(function () { k.classList.remove('kc-fertig-puls'); }, PULS_MS);
  }
  function offeneBons() { var jetzt = Date.now(); return lesen().offen.filter(function (b) { return jetzt - Date.parse(b.zeit) < MAX_ALTER_MS; }); }
  function gross_offen() { var g = document.getElementById('kcFertigGross'); return !!(g && !g.hidden); }
  function grossPlatz() {
    var g = document.getElementById('kcFertigGross'); if (g) return g;
    g = document.createElement('section'); g.id = 'kcFertigGross'; g.className = 'kc-fg'; g.hidden = true;
    g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true'); g.setAttribute('aria-label', 'Zum Fertigmachen');
    document.body.appendChild(g); return g;
  }
  function spalteHtml(titel, teile, klasse) {
    if (!teile.length) return '<div class="kc-fg-spalte ' + klasse + '"><h3>' + titel + '</h3><p class="kc-fg-leer">–</p></div>';
    return '<div class="kc-fg-spalte ' + klasse + '"><h3>' + titel + '</h3><div class="kc-fg-liste">' + teile.map(function (t) {
      var inhalt = '<b>' + esc(t.q) + '×</b> <span>' + esc(t.n) + '</span>';
      if (!HAEKCHEN_GROSS) return '<div class="kc-fg-pos">' + inhalt + '</div>';
      return '<button type="button" class="kc-fg-pos' + (t.ok ? ' ok' : '') + '" data-fg="pos" data-n="' + esc(t.n) + '" data-s="' + t.s + '" aria-pressed="' + (t.ok ? 'true' : 'false') + '">' +
        '<span class="kc-fertig-haken">' + (t.ok ? '☑' : '☐') + '</span>' + inhalt + '</button>';
    }).join('') + '</div></div>';
  }
  function grossZeichnen() {
    var g = grossPlatz(), offen = offeneBons();
    if (!offen.length) { g.hidden = true; g.innerHTML = ''; return; }
    grossIndex = Math.max(0, Math.min(grossIndex, offen.length - 1));
    var b = offen[grossIndex], teile = teileVon(b);
    var getraenke = teile.filter(function (t) { return t.s === 'g'; }), speisen = teile.filter(function (t) { return t.s === 's'; }), sonst = teile.filter(function (t) { return t.s === 'o'; });
    var rechts = spalteHtml('🍲 Speisen', speisen, 'kc-fg-speisen');
    if (sonst.length) rechts = rechts.replace(/<\/div>$/, '') + '<h3 class="kc-fg-sonst">Sonstiges</h3><div class="kc-fg-liste">' +
      sonst.map(function (t) { return '<div class="kc-fg-pos"><b>' + esc(t.q) + '×</b> <span>' + esc(t.n) + '</span></div>'; }).join('') + '</div></div>';
    g.innerHTML = '<div class="kc-fg-kasten" data-bon="' + esc(b.bon) + '">' +
      '<div class="kc-fg-kopf"><span>🍽️ Zum Fertigmachen · Bon ' + esc(b.bon) + ' · ' + esc(uhr(b.zeit)) + '</span>' +
      (offen.length > 1 ? '<span class="kc-fg-blaettern"><button type="button" data-fg="vor" aria-label="vorheriger Bon"' + (grossIndex ? '' : ' disabled') + '>‹</button> Bon ' + (grossIndex + 1) + ' von ' + offen.length +
        ' <button type="button" data-fg="nach" aria-label="nächster Bon"' + (grossIndex < offen.length - 1 ? '' : ' disabled') + '>›</button></span>' : '') + '</div>' +
      '<div class="kc-fg-spalten">' + spalteHtml('🥤 Getränke', getraenke, 'kc-fg-getraenke') + rechts + '</div>' +
      '<div class="kc-fg-fuss"><button type="button" class="kc-fg-schliessen" data-fg="zu">Schließen</button>' +
      '<button type="button" class="kc-fg-ausgegeben" data-fg="aus">✓ AUSGEGEBEN</button></div></div>';
    g.hidden = false;
  }
  function grossOeffnen() { if (!offeneBons().length) return; grossIndex = 0; grossZeichnen(); }
  function grossSchliessen() { var g = document.getElementById('kcFertigGross'); if (g) { g.hidden = true; g.innerHTML = ''; } }
  // Spezialknopf: im Fertigmachen-Modus öffnet AUF KONTO das große Fenster statt des Konto-Dialogs (Abfangen vor app.js).
  function tasteKlick(e) {
    var k = e.target && e.target.closest ? e.target.closest('#accountChargeBtn') : null; if (!k) return;
    var gesperrt = Date.now() < tasteSperreBis;
    if (!tasteModus && !gesperrt) return; // normaler Konto-Knopf
    e.preventDefault(); e.stopImmediatePropagation();
    if (gesperrt) return; // Tipp genau beim Wechsel: nichts auslösen
    grossOeffnen();
  }
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('#kcFertigGross [data-fg]') : null; if (!t) return;
    var art = t.getAttribute('data-fg'), offen = offeneBons(), b = offen[grossIndex];
    if (art === 'zu') return grossSchliessen();
    if (art === 'vor') { grossIndex--; return grossZeichnen(); }
    if (art === 'nach') { grossIndex++; return grossZeichnen(); }
    if (!b) return grossSchliessen();
    var d = lesen();
    if (art === 'aus') {
      d.offen = d.offen.filter(function (x) { return x.bon !== b.bon; }); ausgabeErledigtVormerken(d, b); schreiben(d); ausgabeErledigtSenden();
      if (!offeneBons().length) grossSchliessen();
      return zeichnen();
    }
    if (art === 'pos' && HAEKCHEN_GROSS) {
      var x = d.offen.filter(function (y) { return y.bon === b.bon; })[0]; if (!x) return;
      if (!Array.isArray(x.teile) || !x.teile.length) x.teile = teileVon(x);
      var tt = x.teile.filter(function (y) { return y.n === t.getAttribute('data-n') && y.s === t.getAttribute('data-s'); })[0]; if (tt) tt.ok = !tt.ok;
      schreiben(d); grossZeichnen();
    }
  });

  // ---------------- KC-KASSE-AUSGABE-TABLET: Bons ans Ausgabe-Tablet, Abgleich, „ausgegeben“ in beide Richtungen ----------------
  var ausgabeVerbunden = false, ausgabeLaeuft = false, ausgabeUhr = null, AUSGABE_TAKT_MS = 4000, AUSGABE_ZEIT_MS = 5000;
  function ausgabeMoeglich() {
    try {
      if (window.KCSyncLiveEvent && window.KCSyncLiveEvent.__rechner) return false; // Bilderrechner: nichts verlässt das Gerät
      return !!(window.fetch && window.KCSyncConnection && typeof window.KCSyncConnection.buildUrl === 'function');
    } catch (e) { return false; }
  }
  function kassenName() {
    try { if (typeof state !== 'undefined' && state && state.master && state.master.registerName) return String(state.master.registerName); } catch (e) {}
    var n = document.getElementById('registerName'); return n ? String(n.textContent || '').trim() : '';
  }
  // Eine Anfrage an den Kassen-Dienst; Antwort oder null. Wartet nie länger als AUSGABE_ZEIT_MS.
  function ausgabeAnfrage(daten) {
    if (!ausgabeMoeglich()) return Promise.resolve(null);
    var ctrl = null, uhr = null;
    try { ctrl = typeof AbortController === 'function' ? new AbortController() : null; } catch (e) { ctrl = null; }
    return new Promise(function (fertig) {
      uhr = setTimeout(function () { try { if (ctrl) ctrl.abort(); } catch (e) {} fertig(null); }, AUSGABE_ZEIT_MS);
      try {
        window.fetch(window.KCSyncConnection.buildUrl('/kc-sync-ausgabe'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten), signal: ctrl ? ctrl.signal : undefined })
          .then(function (r) { return r && r.ok ? r.json() : null; })
          .then(function (j) { clearTimeout(uhr); fertig(j && typeof j === 'object' ? j : null); }, function () { clearTimeout(uhr); fertig(null); });
      } catch (e) { clearTimeout(uhr); fertig(null); }
    });
  }
  function verbundenSetzen(wert) {
    wert = !!wert; if (wert === ausgabeVerbunden) return;
    ausgabeVerbunden = wert; zeichnen();
  }
  function ausgabeBonSenden(b) {
    if (!b || b.uebung || !ausgabeMoeglich()) return Promise.resolve(false);
    return ausgabeAnfrage({ aktion: 'bon', bon: b.bon, zeit: b.zeit, teile: teileVon(b).map(function (t) { return { n: t.n, q: t.q, s: t.s }; }), kasseName: kassenName() })
      .then(function (a) {
        if (!a) { verbundenSetzen(false); ausgabePlanen(); return false; } // nicht erreichbar: der Abgleich meldet ihn später nach
        if (a.erledigt) bonsEntfernen([b.bon]);
        if (typeof a.verbunden === 'boolean') verbundenSetzen(a.verbunden);
        ausgabePlanen();
        return !!a.angenommen;
      });
  }
  function bonsEntfernen(bons) {
    if (!bons || !bons.length) return;
    var d = lesen(), vorher = d.offen.length;
    d.offen = d.offen.filter(function (x) { return bons.indexOf(x.bon) < 0; });
    if (d.offen.length === vorher) return;
    schreiben(d);
    if (gross_offen() && !offeneBons().length) grossSchliessen();
    zeichnen();
  }
  function ausgabeErledigtVormerken(d, b) {
    if (!b || b.uebung || !ausgabeMoeglich()) return;
    if (d.erledigtMelden.indexOf(b.bon) < 0) d.erledigtMelden.push(b.bon);
  }
  function ausgabeErledigtSenden() {
    var liste = lesen().erledigtMelden.slice(0, 10);
    if (!liste.length) return Promise.resolve();
    return liste.reduce(function (kette, bon) {
      return kette.then(function (weiter) {
        if (!weiter) return false;
        return ausgabeAnfrage({ aktion: 'erledigt', bon: bon }).then(function (a) {
          if (!a) return false; // später erneut
          var d = lesen(); d.erledigtMelden = d.erledigtMelden.filter(function (x) { return x !== bon; }); schreiben(d); return true;
        });
      });
    }, Promise.resolve(true)).then(function () { ausgabePlanen(); });
  }
  // Abgleich: welche Bons wurden am Ausgabe-Tablet ausgegeben, welche kennt der Stand-PC nicht (nach Neustart), ist ein
  // Ausgabe-Tablet zuständig? Läuft nur, solange es offene Bons oder noch zu meldende „ausgegeben“ gibt.
  function ausgabeAbgleich() {
    ausgabeUhr = null;
    if (ausgabeLaeuft) return;
    var d = lesen(), offen = d.an ? offeneBons().filter(function (b) { return !b.uebung; }) : [];
    if (!ausgabeMoeglich() || (!offen.length && !d.erledigtMelden.length)) { verbundenSetzen(false); return; }
    if (typeof document !== 'undefined' && document.hidden) { ausgabePlanen(); return; } // dunkler Bildschirm: nicht fragen
    ausgabeLaeuft = true;
    ausgabeErledigtSenden().then(function () {
      if (!offen.length) return null;
      return ausgabeAnfrage({ aktion: 'abgleich', offen: offen.map(function (b) { return b.bon; }) });
    }).then(function (a) {
      if (!offen.length) return;
      if (!a) { verbundenSetzen(false); return; }
      verbundenSetzen(a.verbunden === true);
      bonsEntfernen(Array.isArray(a.erledigt) ? a.erledigt : []);
      (Array.isArray(a.fehlend) ? a.fehlend : []).slice(0, 5).forEach(function (bon) {
        var b = offeneBons().filter(function (x) { return x.bon === bon; })[0]; if (b) ausgabeBonSenden(b);
      });
    }).then(function () { ausgabeLaeuft = false; ausgabePlanen(); }, function () { ausgabeLaeuft = false; ausgabePlanen(); });
  }
  function ausgabePlanen() {
    if (ausgabeUhr || !ausgabeMoeglich()) return;
    var d = lesen();
    if (!d.erledigtMelden.length && !offeneBons().some(function (b) { return !b.uebung; })) { verbundenSetzen(false); return; }
    ausgabeUhr = setTimeout(ausgabeAbgleich, AUSGABE_TAKT_MS);
  }

  // Schalter unter ••• MEHR
  function schalterText() { return '🍽️ Zum Fertigmachen: ' + (lesen().an ? 'an' : 'aus'); }
  function schalterEinbauen() {
    var g = document.querySelector('#moreDialog .more-grid'); if (!g || document.getElementById('kcFertigSchalter')) return;
    var b = document.createElement('button'); b.type = 'button'; b.id = 'kcFertigSchalter'; b.textContent = schalterText();
    b.title = 'Nach dem Bezahlen die Artikel mit Mengen zum Fertigmachen anzeigen (nur auf diesem Gerät)';
    b.addEventListener('click', function (e) {
      e.preventDefault(); var d = lesen(); d.an = !d.an;
      if (!d.an) { d.offen.forEach(function (x) { ausgabeErledigtVormerken(d, x); }); d.offen = []; } // auch vom Ausgabe-Tablet nehmen
      schreiben(d); b.textContent = schalterText(); zeichnen(); ausgabeErledigtSenden();
    });
    g.appendChild(b);
    var gb = document.createElement('button'); gb.type = 'button'; gb.id = 'kcFertigGrossSchalter'; gb.textContent = grossSchalterText();
    gb.title = 'Nach BAR das große Fenster zum Fertigmachen von selbst öffnen (nur auf diesem Gerät). Aus: nur über den grünen Knopf neben BAR.';
    gb.addEventListener('click', function (e) { e.preventDefault(); var d = lesen(); d.grossAuto = !d.grossAuto; schreiben(d); gb.textContent = grossSchalterText(); });
    g.appendChild(gb);
    var kb = document.createElement('button'); kb.type = 'button'; kb.id = 'kcFertigKleinSchalter'; kb.textContent = kleinSchalterText();
    kb.title = 'Die Karte über dem Warenkorb und den kleinen Knopf „🍽️ n offen“ zeigen (nur auf diesem Gerät). Aus: nur grüner Knopf, großes Fenster und Ausgabe-Tablet.';
    kb.addEventListener('click', function (e) { e.preventDefault(); var d = lesen(); d.klein = !d.klein; schreiben(d); kb.textContent = kleinSchalterText(); auf = false; zeichnen(); });
    g.appendChild(kb);
  }
  function kleinSchalterText() { return '🍽️ Kleines Fenster über dem Warenkorb: ' + (lesen().klein ? 'an' : 'aus'); }
  function grossSchalterText() { return '🍽️ Großes Fenster nach BAR: ' + (lesen().grossAuto ? 'an' : 'aus'); }
  document.addEventListener('kc:sale-completed', function () {
    setTimeout(function () {
      try { var tx = typeof allTransactions === 'function' ? allTransactions() : []; bonAufnehmen(tx[tx.length - 1]); } catch (e) { /* nur Anzeige – Verkauf ist schon gebucht */ }
    }, 0);
  });
  function start() {
    schalterEinbauen(); zeichnen();
    document.addEventListener('click', tasteKlick, true);
    // KC-KASSE-AUSGABE-TABLET: nach einem Neustart offene Bons gleich abgleichen; Bildschirm wieder an -> sofort fragen
    setTimeout(ausgabeAbgleich, 1500);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && !ausgabeLaeuft) { clearTimeout(ausgabeUhr); ausgabeUhr = null; ausgabeAbgleich(); } });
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
    // KC-KASSE-FERTIG-GROSS: Spezialknopf – Knopf behält Größe und Platz, nur Farbe und Beschriftung wechseln
    // Leerer Bon graut AUF KONTO im Baukasten-Layout aus und sperrt Tipps (kc-oberflaechen-anwenden.css) – im Fertigmachen-Modus aufheben
    'body.kc-aufbau.kc-bon-leer #kcAufbau #accountChargeBtn.kc-fertig-taste,body #accountChargeBtn.kc-fertig-taste{pointer-events:auto!important;background:#2e7d4f!important;color:#fff!important;text-shadow:none!important;opacity:1!important}' +
    '#accountChargeBtn.kc-fertig-taste{background:#2e7d4f!important;border-color:#1d5a37!important;color:#fff!important;font-size:0!important;display:flex!important;flex-direction:column;align-items:center;justify-content:center}' +
    '#accountChargeBtn.kc-fertig-taste>*{display:none!important}' +
    '#accountChargeBtn.kc-fertig-taste::before{content:attr(data-kc-fertig-text);font-size:.92rem;font-weight:800;line-height:1.15;white-space:normal;text-align:center;max-width:100%;padding:0 4px;box-sizing:border-box}' +
    '#accountChargeBtn.kc-fertig-taste::after{content:attr(data-kc-fertig-zahl);font-size:.9rem;font-weight:600;line-height:1.15;opacity:.95}' +
    '#accountChargeBtn.kc-fertig-puls{animation:kcFertigPuls 1s ease-in-out 3}' +
    // KC-KASSE-AUSGABE-TABLET: verbundenes Ausgabe-Tablet - gleicher Knopf, etwas dunkleres Grün, damit man den Unterschied sieht
    'body #accountChargeBtn.kc-fertig-taste.kc-fertig-ausgabe{background:#1d5a37!important}' +
    '@keyframes kcFertigPuls{0%,100%{box-shadow:0 0 0 0 rgba(46,125,79,.0)}50%{box-shadow:0 0 0 6px rgba(46,125,79,.55),inset 0 0 0 3px #fff}}' +
    '@media (prefers-reduced-motion:reduce){#accountChargeBtn.kc-fertig-puls{animation:none}}' +
    '.kc-fg{position:fixed;top:0;right:0;bottom:0;left:0;inset:0;z-index:900;background:rgba(10,20,15,.55);display:flex;align-items:center;justify-content:center;padding:2vh 2vw}.kc-fg[hidden]{display:none}' +
    '.kc-fg-kasten{width:96vw;height:94vh;display:flex;flex-direction:column;background:#fff;border:4px solid #2e7d4f;border-radius:18px;box-shadow:0 10px 40px rgba(0,0,0,.4);overflow:hidden}' +
    '.kc-fg-kopf{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 18px;background:#f2fbf5;border-bottom:2px solid #cfe6d7;font-weight:800;color:#1d5a37;font-size:1.35rem}' +
    '.kc-fg-blaettern{white-space:nowrap;font-size:1.1rem}.kc-fg-blaettern button{min-width:48px;min-height:44px;font-size:1.5rem;border-radius:10px;border:2px solid #2e7d4f;background:#fff;color:#1d5a37;cursor:pointer}.kc-fg-blaettern button:disabled{opacity:.3}' +
    '.kc-fg-spalten{flex:1;min-height:0;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:minmax(0,1fr);gap:0;overflow:hidden}' +
    '.kc-fg-spalte{display:flex;flex-direction:column;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:8px 18px 12px}' +
    '.kc-fg-getraenke{border-right:2px solid #cfe6d7}' +
    '.kc-fg-spalte h3{margin:6px 0 4px;font-size:1.2rem;color:#1d5a37;position:sticky;top:-8px;background:#fff;padding:4px 0}' +
    '.kc-fg-pos{display:flex;align-items:baseline;gap:12px;width:100%;text-align:left;font-size:1.7rem;line-height:1.25;padding:10px 4px;border:0;border-bottom:1px solid #e2efe6;background:none;color:#111}' +
    '.kc-fg-pos b{min-width:2.6em;text-align:right;color:#1d5a37}.kc-fg-pos.ok{opacity:.45;text-decoration:line-through}.kc-fg-leer{font-size:1.4rem;color:#999}' +
    '.kc-fg-fuss{display:flex;gap:12px;padding:12px 18px;border-top:2px solid #cfe6d7;background:#f2fbf5}' +
    '.kc-fg-schliessen{min-height:64px;padding:0 22px;font-size:1.1rem;border-radius:14px;border:2px solid #777;background:#fff;color:#333;cursor:pointer}' +
    '.kc-fg-ausgegeben{flex:1;min-height:64px;font-size:1.6rem;font-weight:800;border-radius:14px;border:0;background:#2e7d4f;color:#fff;cursor:pointer}' +
    '.kc-fertig-zeile{width:100%;min-height:44px;font-size:1.05rem;border-radius:12px;border:2px dashed #2e7d4f;background:#f2fbf5;color:#1d5a37;cursor:pointer}';
  document.head.appendChild(css);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.KCFertigmachen = { zeilenAusBon: zeilenAusBon, teileAusBon: teileAusBon, bonAufnehmen: bonAufnehmen, lesen: lesen, zeichnen: zeichnen, grossOeffnen: grossOeffnen, grossSchliessen: grossSchliessen,
    ausgabe: { verbunden: function () { return ausgabeVerbunden; }, abgleich: ausgabeAbgleich, moeglich: ausgabeMoeglich } };
})();
