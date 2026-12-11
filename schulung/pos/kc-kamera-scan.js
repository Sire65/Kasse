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
  // 1.1.0 KC-KASSE-KAMERA-ROBUST (11.12.2026, Hansi: „Kamera … hat den Tagesabschluss-Code nicht gelesen. Es kam keine Fehlermeldung,
  // einfach keine Reaktion.“): Die Kasse merkt sich den Kamera-Versuch. Lädt das Tablet die Kasse neu, während die Kamera-App offen ist
  // (Android tut das bei wenig Speicher – das Foto ist dann weg), sagt die Kasse danach, was passiert ist und wie es sicher geht.
  // Kommt kein Foto zurück, gibt es ebenfalls eine Meldung. Neu: „🖼️ Foto wählen“ – ein vorher mit der Kamera-App gemachtes Foto.
  const VERSUCH = 'kc_kamera_versuch_v1', VERSUCH_MS = 5 * 60000;
  let jsqrLaden = null, aktiv = false;
  const versuchMerken = (an) => { try { if (an) localStorage.setItem(VERSUCH, String(Date.now())); else localStorage.removeItem(VERSUCH); } catch (e) { /* egal */ } };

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

  // 1.1.0: Kurzanleitung vor der Kamera (Befund Hansi 11.12.2026: „Ich habe die Kamera nur drübergehalten, kein Foto gemacht.“ –
  // ein Live-Lesen geht über http nicht, es braucht ein Foto). „Kamera öffnen“ ist selbst ein Tipp, darum darf die Kamera danach starten.
  function anleitung() {
    if ($('kcKameraAnleitung')) return;
    try { const m = $('moreDialog'); if (m && m.open) m.close(); } catch (e) { /* egal */ }
    const o = doc.createElement('div'); o.id = 'kcKameraAnleitung'; o.setAttribute('role', 'dialog');
    o.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:99991;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,.6);padding:16px';
    o.innerHTML = '<div style="background:#fff;border-radius:16px;padding:22px 26px;max-width:440px;font:16px/1.45 Arial,sans-serif;color:#111827">'
      + '<div style="font:800 21px Arial,sans-serif;margin-bottom:10px">\u{1F4F7} So geht\u2019s</div>'
      + '<ol style="margin:0 0 16px 20px;padding:0"><li>Code ins Bild halten</li><li><b>Auslöser drücken</b> – also wirklich ein Foto machen</li>'
      + '<li>Foto mit <b>\u2713 / OK</b> bestätigen</li></ol>'
      + '<div style="color:#4b5563;font-size:14px;margin-bottom:16px">Nur drüberhalten reicht nicht – die Kasse liest den Code aus dem Foto.</div>'
      + '<div style="display:flex;gap:10px;justify-content:flex-end"><button type="button" id="kcKameraZurueck" style="padding:12px 16px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;font-size:16px">Abbrechen</button>'
      + '<button type="button" id="kcKameraLos" style="padding:12px 20px;border-radius:10px;border:0;background:#166534;color:#fff;font-weight:800;font-size:16px">\u{1F4F7} Kamera öffnen</button></div></div>';
    doc.body.appendChild(o);
    $('kcKameraZurueck').addEventListener('click', () => o.remove());
    $('kcKameraLos').addEventListener('click', () => { o.remove(); oeffnen(false); });
  }

  function oeffnen(ausGalerie) {
    if (aktiv) return;
    const id = ausGalerie ? 'kcKameraGalerie' : 'kcKameraEingabe';
    let inp = $(id);
    if (!inp) {
      inp = doc.createElement('input'); inp.type = 'file'; inp.id = id;
      inp.accept = 'image/*'; if (!ausGalerie) inp.setAttribute('capture', 'environment');
      inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
      inp.addEventListener('change', () => {
        const f = inp.files && inp.files[0]; aktiv = false; versuchMerken(false);
        inp.value = ''; try { inp.blur(); } catch (e) { /* egal */ }
        if (!f) { meldung('Kein Foto bekommen', 'Die Kasse hat kein Foto erhalten.\n\nBitte noch einmal versuchen – oder das Foto zuerst mit der Kamera-App machen und dann unter MEHR → „🖼️ Foto wählen“ nehmen.'); return; }
        verarbeite(f);
      });
      doc.body.appendChild(inp);
    }
    versuchMerken(true);
    try { const m = $('moreDialog'); if (m && m.open) m.close(); } catch (e) { /* egal */ }
    ladeJsqr().catch(() => { /* wird beim Lesen erneut versucht */ });
    inp.click();                                            // muss direkt im Tipp passieren, sonst blockt der Browser die Kamera
  }

  // Knöpfe „📷 Kamera“ und „🖼️ Foto wählen“ unter MEHR – bewusst neutral benannt (Wunsch Hansi), hinter dem Währungsrechner.
  function einbauen() {
    let b = $('kcKameraBtn');
    if (!b) {
      const grid = doc.querySelector('#moreDialog .more-grid'); if (!grid) return;
      b = doc.createElement('button'); b.type = 'button'; b.id = 'kcKameraBtn'; b.textContent = '\u{1F4F7} Kamera';
      const nach = grid.querySelector('[data-action="currency"]');
      if (nach && nach.nextSibling) grid.insertBefore(b, nach.nextSibling); else grid.appendChild(b);
    }
    let g = $('kcKameraGalerieBtn');
    if (!g) { g = doc.createElement('button'); g.type = 'button'; g.id = 'kcKameraGalerieBtn'; g.textContent = '\u{1F5BC}\u{FE0F} Foto wählen'; b.after(g); }
    if (b.dataset.kcKamera) return;
    b.dataset.kcKamera = '1';
    b.addEventListener('click', (e) => { e.preventDefault(); anleitung(); });
    g.addEventListener('click', (e) => { e.preventDefault(); oeffnen(true); });
    nachNeustartPruefen();
  }
  // Wurde die Kasse neu geladen, während die Kamera offen war? Dann ist das Foto verloren – sagen, statt still zu bleiben (Regel 11).
  function nachNeustartPruefen() {
    let um = 0; try { um = Number(localStorage.getItem(VERSUCH)) || 0; } catch (e) { um = 0; }
    if (!um) return;
    versuchMerken(false);
    if (Date.now() - um > VERSUCH_MS) return;
    let n = 0, frei = 0;
    const bereit = () => { const gate = $('fullscreenGate');
      return !doc.querySelector('#kcPinLockOverlay,#kcStartkarteOverlay,dialog[open]') && (!gate || gate.hidden); };
    const t = setInterval(() => { // erst zeigen, wenn die Kasse bedienbar ist (Start, PIN, kein Fenster offen) – höchstens 10 Minuten warten
      frei = bereit() ? frei + 1 : 0;
      if (++n > 300) return clearInterval(t);
      if (frei >= 2) {
        clearInterval(t);
        meldung('Kamera: Foto ist nicht angekommen', 'Das Tablet hat die Kasse neu geladen, während die Kamera offen war – dabei ist das Foto verloren gegangen.\n\nSo geht es sicher:\n1. Den Code mit der normalen Kamera-App fotografieren.\n2. Hier MEHR → „🖼️ Foto wählen“ und das Foto antippen.');
      }
    }, 2000);
  }

  global.KCKameraScan = { oeffnen, anleitung, lies, alsScan, verarbeite, BUILD: '1.1.0' };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', einbauen); else einbauen();
})(window);
