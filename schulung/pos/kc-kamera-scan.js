// KC-KASSE-KAMERA-SCAN (09.12.2026, Hansi: „Ich habe das Gefühl, dass die beiden Scanner defekt sind … Dann kann der Abschluss
// nicht gemacht werden. Können wir das auch mit der Kamera machen?“ – „Ja einbauen, den Knopf unter MEHR … aber nur ‚Kamera‘
// nennen, damit man nicht weiß, dass der für den Tagesabschluss ist. Aber kann der Scan dann auch direkt das Abschlussfenster
// aufmachen an der Kasse?“)
//
// Ersatz für den Handscanner: MEHR → „📷 Kamera“ öffnet die Kamera des Tablets, es wird ein Foto des Codes gemacht, die Kasse
// liest den Code aus dem Foto und gibt ihn GENAU SO weiter, als hätte der Handscanner ihn gesendet (Zeichen + Enter an dieselbe
// Scanner-Erkennung in app.js). Darum kann die Kamera alles, was der Scanner kann – die Rückseite der Kassenkarte
// (CMD-TAGESABSCHLUSS) öffnet direkt den Tagesabschluss, der Kassenfunktionen-Code fragt weiter nach der PIN, Artikel-QR usw.
// KEIN Parallel-Core: keine eigene Code-Erkennung, keine eigene Freigabe.
//
// Warum ein Foto und keine Live-Kamera: Die Kasse läuft am Stand über http://192.168.…  Dort sperrt der Browser die Live-Kamera
// (nur bei https erlaubt). Ein Foto über die Kamera-App geht auch ohne https. Der Code wird im Gerät gelesen – das Foto verlässt
// das Tablet nicht und wird nicht gespeichert.
// Lesen: eingebauter Barcode-Leser des Browsers, wenn vorhanden (kann auch Strichcodes), sonst jsQR (Apache-2.0, kostenlos,
// liegt unter vendor/, wird erst beim ersten Kamera-Druck geladen).
(function (global) {
  'use strict';
  const doc = global.document;
  const $ = (id) => doc.getElementById(id);
  const JSQR = 'vendor/jsQR.js?build=1.4.0';
  let jsqrLaden = null, aktiv = false;

  function meldung(titel, text) {
    try { global.showMessage(titel, '\u{1F4F7}', text); } catch (e) { global.alert(titel + '\n\n' + text); }
  }

  function hinweis(an) {
    let h = $('kcKameraHinweis');
    if (!an) { if (h) h.remove(); return; }
    if (h) return;
    h = doc.createElement('div'); h.id = 'kcKameraHinweis'; h.setAttribute('role', 'status');
    h.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:99990;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,.55)';
    h.innerHTML = '<div style="background:#fff;border-radius:16px;padding:22px 30px;font:800 20px/1.3 Arial,sans-serif;color:#111827">\u{1F4F7} Bild wird gelesen …</div>';
    doc.body.appendChild(h);
  }

  function ladeJsqr() {
    if (global.jsQR) return Promise.resolve(global.jsQR);
    if (jsqrLaden) return jsqrLaden;
    jsqrLaden = new Promise((ok, nein) => {
      const s = doc.createElement('script'); s.src = JSQR;
      s.onload = () => (global.jsQR ? ok(global.jsQR) : nein(new Error('jsQR fehlt')));
      s.onerror = () => { jsqrLaden = null; nein(new Error('jsQR nicht ladbar')); };
      doc.head.appendChild(s);
    });
    return jsqrLaden;
  }

  function bildLaden(datei) {
    return new Promise((ok, nein) => {
      const url = URL.createObjectURL(datei); const img = new Image();
      img.onload = () => { ok(img); setTimeout(() => URL.revokeObjectURL(url), 1000); };
      img.onerror = () => { URL.revokeObjectURL(url); nein(new Error('Bild nicht lesbar')); };
      img.src = url;
    });
  }

  function pixel(img, max) {
    const f = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    const w = Math.max(1, Math.round((img.naturalWidth || img.width) * f)), h = Math.max(1, Math.round((img.naturalHeight || img.height) * f));
    const c = doc.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h);
    return { c, d: g.getImageData(0, 0, w, h) };
  }

  // Liest den Code aus dem Foto. Liefert den Text oder ''.
  async function lies(img) {
    if (global.BarcodeDetector) {
      try { const r = await new global.BarcodeDetector().detect(img); if (r && r[0] && r[0].rawValue) return r[0].rawValue; } catch (e) { /* weiter mit jsQR */ }
    }
    const jsQR = await ladeJsqr();
    for (const max of [1200, 800, 1800, 500]) {           // Handyfotos sind groß; verschiedene Größen erhöhen die Trefferquote
      const { d } = pixel(img, max);
      const r = jsQR(d.data, d.width, d.height, { inversionAttempts: 'attemptBoth' });
      if (r && r.data) return r.data;
    }
    return '';
  }

  // Gibt den Code an die Scanner-Erkennung der Kasse – wie der Handscanner: Zeichen für Zeichen, dann Enter.
  function alsScan(code) {
    try { if (doc.activeElement && doc.activeElement.blur) doc.activeElement.blur(); } catch (e) { /* egal */ }
    const taste = (key) => doc.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    for (const z of String(code).replace(/[\r\n]+$/, '')) taste(z);
    taste('Enter');
  }

  async function verarbeite(datei) {
    if (!datei) return;
    hinweis(true);
    let code = '';
    try { code = await lies(await bildLaden(datei)); } catch (e) { code = ''; }
    hinweis(false);
    if (!code) {
      meldung('Kein Code erkannt', 'Im Foto wurde kein Code gefunden.\n\nBitte noch einmal: Code gerade und formatfüllend ins Bild, gut beleuchtet, nicht verwackeln.');
      return;
    }
    setTimeout(() => alsScan(code), 30);
  }

  function oeffnen() {
    if (aktiv) return;
    let inp = $('kcKameraEingabe');
    if (!inp) {
      inp = doc.createElement('input'); inp.type = 'file'; inp.id = 'kcKameraEingabe';
      inp.accept = 'image/*'; inp.setAttribute('capture', 'environment');
      inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
      inp.addEventListener('change', () => {
        const f = inp.files && inp.files[0]; aktiv = false;
        inp.value = ''; try { inp.blur(); } catch (e) { /* egal */ }
        verarbeite(f);
      });
      doc.body.appendChild(inp);
    }
    try { const m = $('moreDialog'); if (m && m.open) m.close(); } catch (e) { /* egal */ }
    ladeJsqr().catch(() => { /* wird beim Lesen erneut versucht */ });
    inp.click();                                            // muss direkt im Tipp passieren, sonst blockt der Browser die Kamera
  }

  // Knopf „📷 Kamera“ unter MEHR – bewusst neutral benannt (Wunsch Hansi), steht hinter dem Währungsrechner.
  function einbauen() {
    let b = $('kcKameraBtn');
    if (!b) {
      const grid = doc.querySelector('#moreDialog .more-grid'); if (!grid) return;
      b = doc.createElement('button'); b.type = 'button'; b.id = 'kcKameraBtn'; b.textContent = '\u{1F4F7} Kamera';
      const nach = grid.querySelector('[data-action="currency"]');
      if (nach && nach.nextSibling) grid.insertBefore(b, nach.nextSibling); else grid.appendChild(b);
    }
    if (b.dataset.kcKamera) return;
    b.dataset.kcKamera = '1';
    b.addEventListener('click', (e) => { e.preventDefault(); oeffnen(); });
  }

  global.KCKameraScan = { oeffnen, lies, alsScan, verarbeite, BUILD: '1.0.0' };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', einbauen); else einbauen();
})(window);
