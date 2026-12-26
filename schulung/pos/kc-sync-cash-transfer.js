// Fragt regelmäßig beim lokalen Companion nach, ob Money Butler eine Bargeldübergabe für DIESE
// Kasse abgelegt hat (nur im selben WLAN, siehe kc-sync-cash-transfer-Route im Companion).
// Läuft durch dieselbe geprüfte applyCashPayload()-Funktion wie der QR-Scan/Kurzcode-Weg -
// keine zweite, eigene Annahme-Logik, dieselbe Prüfsummen- und Duplikat-Sicherheit.
(function () {
  'use strict';
  const kcZeitlimit = (ms) => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? AbortSignal.timeout(ms) : undefined;  // 08.10.2026: haengende Netzanfragen beenden

  if (!window.KCSyncConnection) return; // kein Companion konfiguriert - Funktion bleibt einfach inaktiv

  let pruefeGeradeSchon = false;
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
      } catch (e) {
        // Nur eine bereits lokal verbuchte Übergabe quittieren. Falsches Datum, falsche
        // Kasse oder beschädigte Pakete sind KEINE erfolgreiche Lieferung.
        const key=payload.scope==='split'||payload.scope==='shared'?`${payload.transferId}#${typeof state!=='undefined'?state.master.registerId:payload.registerId}`:payload.transferId;
        const moves=JSON.parse(localStorage.getItem('kc_cash_movements')||'[]');
        if(e.code==='KC_CASH_DUPLICATE'&&moves.some(m=>m.transferId===key||(payload.scope==='shared'&&m.transferId===payload.transferId)))await fetch(window.KCSyncConnection.buildUrl('/kc-sync-cash-transfer-ack'), {
          method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({transferId}),signal:kcZeitlimit(4000)
        }).catch(()=>{});
        return;
      }

      await fetch(window.KCSyncConnection.buildUrl('/kc-sync-cash-transfer-ack'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transferId }),signal:kcZeitlimit(4000),
      }).catch(() => {});

      if (typeof setSystemHint === 'function') {
        setSystemHint(`Bargeldübergabe vom Manager eingegangen: ${ergebnis.type === 'opening' ? 'Anfangsbestand' : 'Nachfüllung'} über ${ergebnis.total.toFixed(2).replace('.', ',')} € automatisch übernommen.`, 'ok');
      }
    } catch (e) { /* Companion gerade nicht erreichbar - beim nächsten Takt erneut versuchen */ }
    finally { pruefeGeradeSchon = false; }
  }

  setInterval(pruefeAufBargeldUebergabe, 15000);
  setTimeout(pruefeAufBargeldUebergabe, 3000); // einmal kurz nach dem Start auch schon prüfen
})();
