// Fragt regelmäßig beim lokalen Companion nach, ob Money Butler eine Bargeldübergabe für DIESE
// Kasse abgelegt hat (nur im selben WLAN, siehe kc-sync-cash-transfer-Route im Companion).
// Läuft durch dieselbe geprüfte applyCashPayload()-Funktion wie der QR-Scan/Kurzcode-Weg -
// keine zweite, eigene Annahme-Logik, dieselbe Prüfsummen- und Duplikat-Sicherheit.
(function () {
  'use strict';
  const kcZeitlimit = (ms) => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? AbortSignal.timeout(ms) : undefined;  // 08.10.2026: haengende Netzanfragen beenden

  if (!window.KCSyncConnection) return; // kein Companion konfiguriert - Funktion bleibt einfach inaktiv

  let pruefeGeradeSchon = false;
  const spaeter = new Map();   // Übergabe-ID -> Zeitpunkt, ab dem nach „Später entscheiden“ wieder gefragt wird
  // KC-UEBERGABE-NUR-ECHT (r185, fünfzehnte Prüfung): Eine Schulungskasse nahm das für die echte Kasse bestimmte Geld selbst an und
  // bestätigte es. In der Übung (Schulungskasse, Schulungstablet, Trainingsknopf) wird nicht nachgefragt; die Übergabe wartet.
  const uebung = () => window.KC_SCHULUNG_FEST === true || window.kcUebungJetzt?.() === true;

  async function pruefeAufBargeldUebergabe() {
    if (pruefeGeradeSchon || uebung()) return;
    pruefeGeradeSchon = true;
    try {
      const antwort = await fetch(window.KCSyncConnection.buildUrl('/kc-sync-cash-transfer'), { signal: kcZeitlimit(4000) });
      const daten = await antwort.json();
      if (!daten?.ok || !daten.pending) return;

      const { transferId, payload } = daten.pending;
      const codeText = 'KCASH1:' + btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
      let ergebnis;
      try {
        ergebnis = applyCashPayload(codeText, 'manager-direct');
      } catch (fehler) {
        let e = fehler;
        // KC-WECHSELGELD-GLEICHES-GELD (r192): Derselbe Betrag wurde heute schon per Kurzcode gebucht - nachfragen, nie mitten im Verkauf.
        if (e.code === 'KC_CASH_GLEICH' && typeof kcGleichesGeldFragen === 'function') {
          const mitten = state.cart.length || state.saleInProgress || state.master.rushMode || document.querySelector('dialog[open],#kcPinLockOverlay,#kcStartkarteOverlay,#kcFinanceTransferOverlay');
          if (mitten) {
            if (!spaeter.has(transferId)) { spaeter.set(transferId, 0); window.setSystemHint?.('Vom Büro liegt Wechselgeld bereit – die Kasse fragt nach, sobald kein Bon offen ist (nicht in der Stoßzeit).', 'warn'); }
            return;
          }
          if (Number(spaeter.get(transferId) || 0) > Date.now()) return;
          const wahl = await kcGleichesGeldFragen(e.vorhanden, e.neu);
          if (wahl === 'spaeter' || uebung()) { spaeter.set(transferId, Date.now() + 5 * 60000); return; }
          if (wahl === 'dasselbe') kcGleichesGeldMerken(e.vorhanden.transferId, e.key);   // ab jetzt wie eine schon gebuchte Übergabe
          try { ergebnis = applyCashPayload(codeText, 'manager-direct', { weiteresGeld: wahl === 'weiteres' }); } catch (x) { e = x; }
        }
        if (!ergebnis) {
        // Nur eine bereits lokal verbuchte Übergabe quittieren. Falsches Datum, falsche
        // Kasse oder beschädigte Pakete sind KEINE erfolgreiche Lieferung.
        const key=payload.scope==='split'||payload.scope==='shared'?`${payload.transferId}#${typeof state!=='undefined'?state.master.registerId:payload.registerId}`:payload.transferId;
        const moves=JSON.parse(localStorage.getItem('kc_cash_movements')||'[]');
        if(e.code==='KC_CASH_DUPLICATE'&&moves.some(m=>m.transferId===key||m.gleichesGeld?.includes?.(key)||(payload.scope==='shared'&&m.transferId===payload.transferId)))await fetch(window.KCSyncConnection.buildUrl('/kc-sync-cash-transfer-ack'), {
          method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({transferId}),signal:kcZeitlimit(4000)
        }).catch(()=>{});
        return;
        }
      }

      await fetch(window.KCSyncConnection.buildUrl('/kc-sync-cash-transfer-ack'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transferId }),signal:kcZeitlimit(4000),
      }).catch(() => {});

      if (typeof setSystemHint === 'function') {
        setSystemHint(`Bargeldübergabe vom Manager eingegangen: ${ergebnis.type === 'opening' ? 'Anfangsbestand' : 'Nachfüllung'} über ${ergebnis.total.toFixed(2).replace('.', ',')} € automatisch übernommen. Übergabe-Nr. ${window.KCWechselgeldNr?.nummer(ergebnis.transferId) || '—'}.`, 'ok');
      }
    } catch (e) { /* Companion gerade nicht erreichbar - beim nächsten Takt erneut versuchen */ }
    finally { pruefeGeradeSchon = false; }
  }

  setInterval(pruefeAufBargeldUebergabe, 15000);
  setTimeout(pruefeAufBargeldUebergabe, 3000); // einmal kurz nach dem Start auch schon prüfen
})();
