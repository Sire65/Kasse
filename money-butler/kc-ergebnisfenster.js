// KC-MB-ERGEBNISFENSTER (01.12.2026): Nach "Über KC Communicator senden" ein großes Fenster statt einer
// kleinen Statuszeile.
//   Erfolg: grün, "✓ 2.000,00 € erfolgreich an die Geldkassette gesendet (Kasse 1 … / Kasse 2 …)",
//           Knopf "Neue Übergabe".
//   Fehler: rot, in Klartext was zu tun ist, Knopf "Fehlerbericht an Hansi senden".
// Der Fehlerbericht geht über den KC Communicator (Ereignis system_error von kc-money-butler) und enthält
// NUR Uhrzeit, Gerät, Version, Fehlercode, Betrag und Vorgang - keine Zugangsdaten, kein Token, keine E-Mail.
// Kommt der Bericht selbst nicht durch (meist: kein Netz), bleibt er auf dem Gerät liegen und wird
// beim nächsten Start bzw. sobald wieder Netz da ist, nachgesendet.
(function (global) {
  'use strict';

  const SOURCE = 'kc-money-butler';
  const EMPFAENGER = [{personId: 'KC-P-002'}]; // Hansi (Admin) - dieselbe Person wie beim KC System Check
  const WARTESCHLANGE = 'kc_mb_fehlerberichte_offen_v1';
  const el = (id) => document.getElementById(id);
  const geld = (v) => Number(v || 0).toLocaleString('de-DE', {style: 'currency', currency: 'EUR'});
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const kasseKurz = (id) => {
    const m = String(id || '').match(/^KASSE-0?(\d+)$/);
    return m ? `Kasse ${m[1]}` : String(id || '');
  };

  function version() {
    const t = (typeof document !== 'undefined' && document.querySelector('.header-tools span')?.textContent) || '';
    return /^V\d/.test(t.trim()) ? t.trim() : 'unbekannt';
  }
  function geraet(ua = (global.navigator?.userAgent || '')) {
    const system = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iPhone/iPad'
      : /Windows/i.test(ua) ? 'Windows-PC' : /Mac OS X/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : 'unbekanntes Gerät';
    const browser = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox'
      : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
    return `${system} · ${browser}`;
  }

  // --- Erfolgstext ------------------------------------------------------------------------------
  // Reine Funktion (Test): payload = KC_CASH_TRANSFER/KC_CASH_COUNT, teile = Anteile der Geldkassette.
  function erfolgsText(payload, teile) {
    const p = payload || {};
    const betrag = geld(p.total);
    if (p.format === 'KC_CASH_COUNT') {
      const art = p.countKind === 'late' ? 'Nachzählung' : 'Abendzählung';
      const wo = p.scope === 'combined' ? 'der Geldkassette (beide Kassen gemeinsam)' : `von ${kasseKurz(p.registerId)}`;
      return `✓ ${art} ${wo} über ${betrag} erfolgreich gesendet`;
    }
    if (p.scope === 'split') {
      const ids = Array.isArray(p.registerIds) && p.registerIds.length ? p.registerIds : Object.keys(teile || {});
      const anteile = ids.map((id) => {
        const summe = teile?.[id]?.total ?? p.parts?.[id]?.total;
        return Number.isFinite(Number(summe)) ? `${kasseKurz(id)} ${geld(summe)}` : kasseKurz(id);
      }).join(' / ');
      return `✓ ${betrag} erfolgreich an die Geldkassette gesendet${anteile ? ` (${anteile})` : ''}`;
    }
    return `✓ ${betrag} erfolgreich an ${kasseKurz(p.registerId) || 'die Kasse'} gesendet`;
  }

  // --- Fehler in Klartext ----------------------------------------------------------------------
  // Reine Funktion (Test). Liefert {code, titel, tun}. "tun" sagt, was jetzt zu machen ist.
  function fehlerDeuten(err, online = global.navigator?.onLine !== false) {
    const text = String(err?.message || err || '');
    const code = String(err?.code || '');
    const status = Number(err?.status || 0);
    const qrWeg = 'Bis dahin geht die Übergabe auch per QR-Code oder Datei (Schritt 4).';
    if (!online || code === 'NETWORK_ERROR' || code === 'TIMEOUT' || /nicht erreichbar|Zeitüberschreitung|Failed to fetch|NetworkError|Load failed/i.test(text)) {
      return {code: 'MB-NETZ', titel: 'Keine Verbindung zum KC Communicator',
        tun: `Internet prüfen (WLAN oder mobile Daten) und dann noch einmal „Über KC Communicator senden“. ${qrWeg}`};
    }
    if (status === 401 || /anmelden|UNAUTHORIZED|abgelaufen|Token/i.test(text + code)) {
      return {code: 'MB-ANMELDUNG', titel: 'Die Anmeldung ist abgelaufen',
        tun: 'Oben rechts „Abmelden“ tippen, neu anmelden und die Übergabe noch einmal senden.'};
    }
    if (status === 403 || /FORBIDDEN|nicht freigegeben|Rechte/i.test(text + code)) {
      return {code: 'MB-RECHTE', titel: 'Dieser Zugang darf nicht senden',
        tun: `Bitte den Fehlerbericht an Hansi senden – er schaltet den Zugang frei. ${qrWeg}`};
    }
    if (/ATTACHMENT|Anhang/i.test(text + code)) {
      return {code: 'MB-ANHANG', titel: 'Die Übergabe-Datei kam nicht an',
        tun: `Noch einmal senden. Klappt es wieder nicht: Fehlerbericht an Hansi senden. ${qrWeg}`};
    }
    if (/Zuerst|erzeugen|Ungültig|fehlt/i.test(text)) {
      return {code: 'MB-DATEN', titel: 'Die Übergabe ist noch nicht fertig',
        tun: 'Erst in Schritt 3 „Übergabe erzeugen“ tippen und danach noch einmal senden.'};
    }
    return {code: 'MB-UNBEKANNT', titel: 'Senden hat nicht geklappt',
      tun: `Noch einmal senden. Klappt es wieder nicht: Fehlerbericht an Hansi senden. ${qrWeg}`};
  }

  // --- Fehlerbericht ----------------------------------------------------------------------------
  // Reine Funktion (Test): baut den Bericht. Bewusst OHNE Token, Passwort, E-Mail und ohne den Code-Text der Übergabe.
  function berichtBauen(err, payload, jetzt = new Date()) {
    const d = fehlerDeuten(err);
    const p = payload || {};
    const vorgang = p.format === 'KC_CASH_COUNT' ? (p.countKind === 'late' ? 'Nachzählung' : 'Abendzählung')
      : p.type === 'opening' ? 'Anfangsbestand' : p.type === 'topup' ? 'Nachfüllung' : 'Übergabe';
    const ziel = p.scope === 'split' ? 'Geldkassette (aufgeteilt)' : p.scope === 'combined' ? 'Geldkassette (gemeinsam)' : kasseKurz(p.registerId);
    const zeit = jetzt.toLocaleString('de-DE', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit'});
    const technisch = [err?.code, err?.status ? `HTTP ${err.status}` : '', String(err?.message || err || '')]
      .filter(Boolean).join(' · ').slice(0, 300);
    const zeilen = [
      'Fehlerbericht aus dem KC Money Butler',
      `Uhrzeit: ${zeit}`,
      `Gerät: ${geraet()}`,
      `Version: ${version()}`,
      `Fehlercode: ${d.code} (${d.titel})`,
      `Technisch: ${technisch || '—'}`,
      `Vorgang: ${vorgang} · Ziel: ${ziel || '—'} · Gültig für: ${p.effectiveDate || '—'}`,
      `Betrag: ${Number.isFinite(Number(p.total)) ? geld(p.total) : '—'}`,
    ];
    return {
      code: d.code,
      id: (global.crypto?.randomUUID?.() || String(Date.now())),
      variables: {
        programName: 'KC Money Butler',
        eventName: `Fehlerbericht ${d.code}`,
        message: zeilen.join('\n'),
        fehlercode: d.code, version: version(), geraet: geraet(), betrag: Number(p.total) || 0, zeit: jetzt.toISOString(),
      },
    };
  }

  async function berichtSenden(bericht) {
    const auth = global.KCMoneyButlerAuth;
    if (typeof global.KCCommunicationClient !== 'function' || !auth?.getAccessToken) throw new Error('KC Communication Client fehlt');
    const client = new global.KCCommunicationClient({sourceProgram: SOURCE, getAccessToken: () => auth.getAccessToken(), defaultTestOnly: false});
    return client.emitEvent('system_error', {
      recipients: EMPFAENGER, variables: bericht.variables, priority: 'critical', testOnly: false,
      correlationId: `money-butler-fehlerbericht-${bericht.id}`,
    });
  }
  function offeneLesen() {
    try { return JSON.parse(localStorage.getItem(WARTESCHLANGE) || '[]') || []; } catch { return []; }
  }
  function offeneSchreiben(liste) {
    try { localStorage.setItem(WARTESCHLANGE, JSON.stringify(liste.slice(-20))); } catch {}
  }
  async function offeneNachsenden() {
    const liste = offeneLesen();
    if (!liste.length || global.navigator?.onLine === false) return;
    const rest = [];
    for (const b of liste) {
      try { await berichtSenden(b); } catch { rest.push(b); }
    }
    offeneSchreiben(rest);
  }

  // --- Fenster ---------------------------------------------------------------------------------
  function fenster() {
    let d = el('mbErgebnisDialog');
    if (d) return d;
    d = document.createElement('dialog');
    d.id = 'mbErgebnisDialog';
    d.className = 'mb-ergebnis';
    d.innerHTML = `<div class="mb-ergebnis-karte">
      <div class="mb-ergebnis-symbol" aria-hidden="true"></div>
      <h2 id="mbErgebnisTitel"></h2>
      <p id="mbErgebnisText" class="mb-ergebnis-text"></p>
      <p id="mbErgebnisZusatz" class="mb-ergebnis-zusatz"></p>
      <p id="mbErgebnisBerichtStatus" class="mb-ergebnis-bericht" role="status" hidden></p>
      <div class="mb-ergebnis-knoepfe">
        <button type="button" id="mbErgebnisBericht" class="mb-ergebnis-haupt">Fehlerbericht an Hansi senden</button>
        <button type="button" id="mbErgebnisNeu" class="mb-ergebnis-haupt">Neue Übergabe</button>
        <button type="button" id="mbErgebnisZu">Schließen</button>
      </div>
    </div>`;
    document.body.appendChild(d);
    el('mbErgebnisZu').addEventListener('click', () => d.close());
    el('mbErgebnisNeu').addEventListener('click', () => {
      d.close();
      el('reset')?.click();
      global.scrollTo?.({top: 0, behavior: 'smooth'});
    });
    return d;
  }

  function erfolg(payload, teile) {
    const d = fenster();
    d.classList.remove('mb-ergebnis-fehler');
    d.classList.add('mb-ergebnis-ok');
    el('mbErgebnisTitel').textContent = 'Erfolgreich gesendet';
    el('mbErgebnisText').textContent = erfolgsText(payload, teile);
    el('mbErgebnisZusatz').textContent = payload?.format === 'KC_CASH_COUNT'
      ? 'Der PC-Manager hat die Zählung erhalten. Es wird kein Geld bewegt.'
      : payload?.confirmationRequested
        ? 'Der PC-Manager gibt den Betrag an die Kassen weiter. Sobald das Geld angekommen ist, kommt eine Bestätigung.'
        : 'Der PC-Manager gibt den Betrag an die Kassen weiter.';
    el('mbErgebnisBericht').hidden = true;
    el('mbErgebnisNeu').hidden = false;
    el('mbErgebnisBerichtStatus').hidden = true;
    if (!d.open) d.showModal();
  }

  function fehler(err, payload) {
    const d = fenster();
    const info = fehlerDeuten(err);
    d.classList.remove('mb-ergebnis-ok');
    d.classList.add('mb-ergebnis-fehler');
    el('mbErgebnisTitel').textContent = info.titel;
    el('mbErgebnisText').textContent = 'Die Übergabe ist NICHT angekommen. ' + info.tun;
    el('mbErgebnisZusatz').textContent = `Fehlercode ${info.code}${Number(payload?.total) ? ` · Betrag ${geld(payload.total)}` : ''}`;
    el('mbErgebnisNeu').hidden = true;
    const knopf = el('mbErgebnisBericht'), status = el('mbErgebnisBerichtStatus');
    knopf.hidden = false;
    knopf.disabled = false;
    status.hidden = true;
    knopf.onclick = async () => {
      knopf.disabled = true;
      status.hidden = false;
      status.textContent = 'Fehlerbericht wird gesendet …';
      const bericht = berichtBauen(err, payload);
      try {
        await berichtSenden(bericht);
        status.textContent = '✓ Fehlerbericht ist an Hansi unterwegs.';
      } catch {
        offeneSchreiben([...offeneLesen(), bericht]);
        status.textContent = 'Gerade keine Verbindung. Der Bericht ist auf diesem Gerät gespeichert und geht automatisch raus, sobald wieder Internet da ist.';
      }
    };
    if (!d.open) d.showModal();
  }

  if (typeof document !== 'undefined') {
    global.addEventListener?.('online', () => { offeneNachsenden().catch(() => {}); });
    global.KCMoneyButlerAuth?.ready?.then?.((ok) => { if (ok) setTimeout(() => offeneNachsenden().catch(() => {}), 1500); });
  }

  global.KCMoneyButlerErgebnis = {erfolg, fehler, erfolgsText, fehlerDeuten, berichtBauen, geraet, offeneNachsenden};
})(typeof window !== 'undefined' ? window : globalThis);
