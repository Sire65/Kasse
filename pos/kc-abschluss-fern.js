// KC-KASSE-ABSCHLUSS-FERN (08.12.2026, Wunsch Hansi: „Kannst du bauen, dass ich auch einen Tagesabschluss der Tablet-Kassen
// von Zuhause machen kann über PC-Manager Zuhause. Dann muss ich nicht abends zum Stand fahren.“)
// Entscheidungen Hansi 08.12.2026: Zählung wie „Beim Kassenwart“ (Soll von der Kasse, Ist später aus der Kassetten-Zählung
// im Money Butler) · Tablets bleiben abends an und im WLAN · Kasse fragt vorher nach.
//
// ÄNDERT eine frühere Festlegung bewusst und nur auf Auftrag des Betreibers: Bisher galt „den Abschluss zu machen bleibt eine
// bewusste Handlung am Stand“. Jetzt darf der Kassenwart ihn von zu Hause AUSLÖSEN – gemacht wird er weiterhin an der Kasse,
// mit genau demselben Abschluss wie am Stand. Der stille Fernbefehl „abschluss_melden“ bleibt unverändert und baut nie einen.
//
// Ablauf an der Kasse (Fernbefehl „abschluss_fern“ über Stand-Brücke → Mini-PC → Kassen-Companion → kc-sync-remote-command.js):
//  1. Nichts offen (keine Bons, kein Wechselgeld seit dem letzten Abschluss) → Rückmeldung „nichts_offen“, kein leerer Abschluss.
//  2. Sonst großes Fenster: „Der Kassenwart möchte von zu Hause den Tagesabschluss machen“ mit Soll und Markttag,
//     Knöpfe „✅ Jetzt abschließen“ und „Später“. Läuft eine Uhr (3 Minuten). Reagiert niemand und ist kein Bon offen,
//     schließt die Kasse danach von selbst ab – abends ist am Stand meist niemand mehr. Ist ein Bon offen, steht die Uhr.
//  3. Abschluss = derselbe Tagesabschluss-Dialog (openClosingDialog → createClosing, Zählart „Beim Kassenwart“). KEIN
//     Parallel-Core. Markttag wie beim Nachholen: Tag der Verkäufe (KCAbschlussMarkttag). Meldung über meldeAbschluss.
//  4. Rückmeldungen als Live-Ereignis „abschluss_status“ (quelle "fern"): wartet · gemacht · abgelehnt · nichts_offen ·
//     nicht_moeglich · am_geraet · am_geraet_gemacht. Der PC-Manager zu Hause zeigt sie an (Regel 11: nichts wird als
//     erledigt gezeigt, was nicht gemeldet ist).
//  5. Zusammenspiel mit dem Abschluss AM GERÄT (Konzept 08.12.2026, Hansi „Aber der Abschluss am Gerät sollte auch möglich
//     sein“ – „Ja, einbauen“): Der Abschluss am Tablet bleibt unverändert. Im Fenster gibt es „🔢 Selbst am Gerät abschließen“
//     (öffnet den normalen Tagesabschluss mit allen Zählarten). Ist der Tagesabschluss-Dialog offen – egal wie geöffnet –,
//     ist das Fenster ausgeblendet und die Uhr steht. Entsteht dabei ein Abschluss, ist der Auftrag erledigt
//     („am_geraet_gemacht“); wird abgebrochen, kommt das Fenster zurück und die Uhr läuft weiter.
//     Ein von hier gemachter Abschluss trägt ausgeloest:"fern" (createClosing fragt ausloeser()); ohne Feld = am Gerät.
//  6. KC-KASSE-ABSCHLUSS-PRUEFUNG (12.12.2026, Anlass: Kasse 1 am 12.12. um 09:46 von zu Hause versehentlich abgeschlossen –
//     nur Wechselgeld, kein Verkauf): Vor dem Fenster prüft die Kasse den Abschluss (kc-abschluss-pruefung.js). Gibt es eine
//     Auffälligkeit, zeigt sie KEIN Fenster und schließt auch nach 3 Minuten NICHT selbst ab. Sie meldet „warnung“ mit den
//     Hinweisen an den PC-Manager zurück. Erst ein erneuter Auftrag von dort mit „trotzdem“ (abschluss_fern:{"trotzdem":true})
//     bzw. „nur bis zum Markttagwechsel“ ({"bisMarkttag":true}) führt zum gewohnten Fenster mit Uhr.
(function (global) {
  'use strict';
  const doc = global.document;
  const WARTE_SEK = 180;
  const FERN_NOTIZ = 'Fern-Abschluss: vom Kassenwart von zu Hause ausgelöst (Zählung beim Kassenwart).';
  let offen = null; // { uhr, rest, bekannt:Set, amGeraetGemeldet }
  let ausloeserFern = false; // nur während createClosing() aus abschliessen()
  let auftrag = { bisZeit: null, warnungen: null }; // KC-KASSE-ABSCHLUSS-PRUEFUNG: bestätigter Auftrag (trotzdem / bis Markttag)

  function kasse() {
    try { if (typeof state !== 'undefined' && state.master?.registerId) return state.master.registerId; } catch (e) { /* */ }
    return global.KCSyncConnection?.config?.registerId || null;
  }
  function melde(status, extra) {
    try { global.KCSyncLiveEvent?.send?.('abschluss_status', { registerId: kasse(), status, quelle: 'fern', zeit: new Date().toISOString(), ...(extra || {}) }); }
    catch (e) { /* Meldung ist Zusatz */ }
  }
  function geld(n) { try { return global.money(n); } catch (e) { return (Math.round(Number(n || 0) * 100) / 100).toFixed(2).replace('.', ',') + ' €'; } }
  function bonOffen() {
    try { return typeof state === 'undefined' ? false : !!(state.cart?.length || state.saleInProgress); } catch (e) { return true; }
  }
  function schnappschuss() {
    try { return typeof closingSnapshot === 'function' ? closingSnapshot() : null; } catch (e) { return null; }
  }
  function markttagText(s) {
    // KC-KASSE-TAGESGRENZE (r137): Tag des letzten Bons nach deutscher Uhrzeit (vorher UTC: 0-1 Uhr = Vortag)
    const zeit = (s?.tx?.length ? s.tx[s.tx.length - 1]?.time : '') || '', d = new Date(zeit);
    const tag = zeit && Number.isFinite(d.getTime()) ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '';
    if (!tag) return 'heute';
    try { return new Date(tag + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }); }
    catch (e) { return tag; }
  }

  function abschlussIds() {
    try { const k = kasse(); return JSON.parse(localStorage.getItem('kc_closings') || '[]').filter((c) => c && c.registerId === k).map((c) => c.closingId); }
    catch (e) { return []; }
  }
  function neuerAbschluss(bekannt) {
    try {
      const k = kasse();
      return JSON.parse(localStorage.getItem('kc_closings') || '[]').filter((c) => c && c.registerId === k && c.closingId && !bekannt.has(c.closingId)).pop() || null;
    } catch (e) { return null; }
  }
  function dialogOffen() {
    try { return !!doc.getElementById('closingDialog')?.open; } catch (e) { return false; }
  }

  function schliesseFenster() {
    if (offen?.uhr) clearInterval(offen.uhr);
    offen = null;
    doc.getElementById('kcAbschlussFernOverlay')?.remove();
  }

  function abschliessen() {
    schliesseFenster();
    if (typeof openClosingDialog !== 'function' || typeof createClosing !== 'function') return melde('nicht_moeglich', { grund: 'kasse_veraltet' });
    if (bonOffen()) return melde('nicht_moeglich', { grund: 'bon_offen' });
    const notiz = doc.getElementById('closingNote');
    const vorher = notiz ? notiz.value : '';
    let ergebnis = null;
    try {
      openClosingDialog();                                   // setzt Zählart „Beim Kassenwart“ und Markttag (Tag der Verkäufe)
      global.KCClosingCountUI?.setMode?.('defer');
      if (notiz) notiz.value = FERN_NOTIZ;
      ausloeserFern = true;
      ergebnis = createClosing({ bisZeit: auftrag.bisZeit, warnungen: auftrag.warnungen }); // derselbe Abschluss wie am Stand, inkl. meldeAbschluss
    } catch (e) {
      ergebnis = null;
    } finally {
      ausloeserFern = false;
      auftrag = { bisZeit: null, warnungen: null };
      if (notiz) notiz.value = vorher;
      try { doc.getElementById('closingDialog')?.close?.(); } catch (e) { /* */ }
    }
    if (!ergebnis?.payload) return melde('nicht_moeglich', { grund: 'abschluss_fehlgeschlagen' });
    const p = ergebnis.payload;
    melde('gemacht', { closingId: p.closingId, businessDate: p.businessDate, expectedCash: p.expectedCash, transactionCount: p.transactionCount });
    zeigeHinweis(`Tagesabschluss vom Kassenwart gemacht – Soll ${geld(p.expectedCash)}. Geld bitte in die Kassette.`);
  }

  function zeigeHinweis(text) {
    try { global.setSystemHint?.(text); } catch (e) { /* */ }
  }

  function zeigeFenster(s) {
    const o = doc.createElement('div');
    o.id = 'kcAbschlussFernOverlay';
    o.setAttribute('role', 'dialog');
    o.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;inset:0;background:rgba(15,23,42,.78);z-index:999997;display:flex;align-items:center;justify-content:center;padding:20px;font-family:system-ui,sans-serif;';
    o.innerHTML = `
      <div style="background:#fff;border-radius:16px;padding:28px;max-width:460px;width:100%;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.3);">
        <div style="font-size:2.6rem;">🏠🧾</div>
        <h2 style="margin:10px 0 6px;font-size:1.35rem;">Der Kassenwart möchte von zu Hause den Tagesabschluss machen</h2>
        <p style="color:#475569;margin:0 0 4px;">Kasse: <strong>${String(kasse() || '').replace(/[<>&"]/g, '')}</strong> · Markttag: <strong>${markttagText(s)}</strong></p>
        <p style="color:#475569;margin:0 0 4px;">Soll in der Kasse: <strong>${geld(s.expectedCash)}</strong> · Bons: <strong>${s.tx.length}</strong></p>
        <p style="color:#475569;margin:0 0 14px;">Gezählt wird später beim Kassenwart (Kassette).</p>
        ${auftrag.bisZeit ? '<p style="color:#0b6b3a;font-weight:700;margin:0 0 10px;">📅 Nur bis zum Markttagwechsel – das Wechselgeld vom neuen Markttag bleibt in der Kasse für den nächsten Abschluss.</p>' : ''}
        ${auftrag.warnungen && auftrag.warnungen.length ? `<p style="background:#fff4f2;border:2px solid #f3b3ab;border-radius:10px;padding:8px;color:#7a271a;margin:0 0 12px;">⚠️ Der Kassenwart hat trotz Hinweis bestätigt: ${auftrag.warnungen.map((w) => String(w.text || w.code || '').replace(/[<>&"]/g, '')).join(' ')}</p>` : ''}
        <p id="kcAbschlussFernUhr" style="font-weight:700;margin:0 0 16px;"></p>
        <div style="display:flex;gap:10px;justify-content:center;">
          <button type="button" id="kcAbschlussFernSpaeter" style="flex:1;min-height:56px;border-radius:12px;border:2px solid #94a3b8;background:#fff;font-size:1.1rem;">Später</button>
          <button type="button" id="kcAbschlussFernJetzt" style="flex:1;min-height:56px;border-radius:12px;border:0;background:#0b6b3a;color:#fff;font-weight:700;font-size:1.1rem;">✅ Jetzt abschließen</button>
        </div>
        <button type="button" id="kcAbschlussFernSelbst" style="width:100%;margin-top:10px;min-height:52px;border-radius:12px;border:2px solid #0b6b3a;background:#e8f5ee;color:#0b6b3a;font-weight:700;font-size:1.05rem;">🔢 Selbst am Gerät abschließen (mit Zählen)</button>
      </div>`;
    doc.body.appendChild(o);
    doc.getElementById('kcAbschlussFernJetzt').onclick = () => abschliessen();
    doc.getElementById('kcAbschlussFernSpaeter').onclick = () => { schliesseFenster(); auftrag = { bisZeit: null, warnungen: null }; melde('abgelehnt'); };
    doc.getElementById('kcAbschlussFernSelbst').onclick = () => {
      try { openClosingDialog(); } catch (e) { /* Dialog nicht verfügbar - Fenster bleibt */ }
      takt();
    };
    offen = { rest: Math.max(1, Number(global.KCAbschlussFern?.warteSek) || WARTE_SEK), uhr: null, bekannt: new Set(abschlussIds()), amGeraetGemeldet: false }; // warteSek nur für Tests
    const zeichne = () => {
      const feld = doc.getElementById('kcAbschlussFernUhr');
      if (!feld || !offen) return;
      const m = Math.floor(offen.rest / 60), sek = String(offen.rest % 60).padStart(2, '0');
      feld.textContent = bonOffen()
        ? '⏸ Ein Bon ist offen – erst fertig kassieren, dann geht es weiter.'
        : `Ohne Antwort schließt die Kasse in ${m}:${sek} von selbst ab.`;
    };
    // Ein Takt pro Sekunde: Abschluss am Gerät erkannt? Dialog offen? Sonst Uhr weiter (nur ohne offenen Bon).
    function takt() {
      if (!offen) return;
      const neu = neuerAbschluss(offen.bekannt);
      if (neu) {
        schliesseFenster();
        melde('am_geraet_gemacht', { closingId: neu.closingId, businessDate: neu.businessDate, expectedCash: neu.expectedCash, transactionCount: neu.transactionCount });
        return;
      }
      if (dialogOffen()) {
        o.style.display = 'none';
        if (!offen.amGeraetGemeldet) { offen.amGeraetGemeldet = true; melde('am_geraet'); }
        return;
      }
      if (o.style.display === 'none') {
        o.style.display = 'flex';
        if (offen.amGeraetGemeldet) { offen.amGeraetGemeldet = false; melde('wartet', { expectedCash: s.expectedCash, transactionCount: s.tx.length, warteSek: offen.rest, grund: 'am_geraet_abgebrochen' }); }
      }
      if (!bonOffen()) offen.rest -= 1;
      zeichne();
      if (offen.rest <= 0) abschliessen();
    }
    zeichne();
    offen.uhr = setInterval(takt, 1000);
  }

  // opts (KC-KASSE-ABSCHLUSS-PRUEFUNG): {trotzdem:true} oder {bisMarkttag:true} – nur nach erneuter Bestätigung im PC-Manager
  function anfrage(opts) {
    const o = opts || {};
    if (offen || doc.getElementById('kcAbschlussFernOverlay')) return;
    // KC-FERNABSCHLUSS-NICHT-IN-SCHULUNG (r182, zwölfte Prüfung): Die Schulungskasse zeigte auf eine Anfrage von zu Hause das echte
    // Soll und hätte den Abschluss angeboten. Sie nimmt an Fern-Abschlüssen nicht teil und meldet das dem Kassenwart im Klartext.
    if (global.KC_SCHULUNG_FEST === true) { zeigeHinweis('Tagesabschluss von zu Hause angefragt – das hier ist die Schulungskasse (Übung). Es wurde nichts abgeschlossen.'); return melde('nicht_moeglich', { grund: 'schulung' }); }
    if (typeof openClosingDialog !== 'function' || typeof createClosing !== 'function') return melde('nicht_moeglich', { grund: 'kasse_veraltet' });
    let s = schnappschuss();
    if (!s) return melde('nicht_moeglich', { grund: 'kein_stand' });
    if (!s.tx.length && !(Number(s.cashIn) > 0)) return melde('nichts_offen');
    let warnungen = [];
    try { warnungen = global.KCAbschlussPruefung?.pruefe?.(s) || []; } catch (e) { warnungen = []; }
    const kurz = warnungen.map((w) => ({ code: w.code, text: w.text }));
    if (warnungen.length && !o.trotzdem && !o.bisMarkttag) {
      // Kein Fenster, keine Uhr, kein Selbst-Abschluss: erst der Kassenwart entscheidet (erneut „Trotzdem“ im PC-Manager).
      zeigeHinweis('Tagesabschluss von zu Hause angefragt – Auffälligkeit an den Kassenwart gemeldet, es wurde nichts abgeschlossen.');
      return melde('warnung', { warnungen: kurz, bisMarkttagMoeglich: warnungen.some((w) => w.bisZeit), expectedCash: s.expectedCash, transactionCount: s.tx.length });
    }
    let bisZeit = null;
    if (o.bisMarkttag) {
      bisZeit = warnungen.find((w) => w.bisZeit)?.bisZeit || null;
      if (!bisZeit) return melde('nicht_moeglich', { grund: 'bis_markttag_nicht_moeglich' });
      try { s = closingSnapshot(bisZeit); } catch (e) { return melde('nicht_moeglich', { grund: 'kein_stand' }); }
    }
    auftrag = { bisZeit, warnungen: warnungen.length ? kurz : null };
    melde('wartet', { expectedCash: s.expectedCash, transactionCount: s.tx.length, warteSek: WARTE_SEK, ...(bisZeit ? { bisMarkttag: true } : {}), ...(warnungen.length ? { trotzdem: true } : {}) });
    zeigeFenster(s);
  }

  global.KCAbschlussFern = { anfrage, _abschliessen: abschliessen, WARTE_SEK, ausloeser: () => (ausloeserFern ? 'fern' : null) };
})(window);
