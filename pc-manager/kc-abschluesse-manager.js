// Von den Kassen gemeldete Tagesabschlüsse im PC-Manager.
//
// Bisher blieb der Abschluss auf der Kasse liegen und musste als QR-Code, Datei oder Ausdruck
// am Stand eingesammelt werden. Jetzt meldet ihn die Kasse selbst, sobald er fertig ist -
// über denselben zuverlässigen Weg wie jeder Verkauf, also auch über die Fernstrecke.
//
// ZWEI GRUNDSÄTZE, die hier sichtbar werden:
// 1. Es wird nur ein FERTIGER Abschluss angezeigt. Die Kasse baut auf Anforderung keinen -
//    das bleibt eine bewusste Handlung am Stand. Gibt es noch keinen, kommt "noch nicht
//    gemacht" zurück statt einer halben Tageszahl, die wie eine fertige aussieht.
// 2. An der Kasse ist von alldem nichts zu sehen. Das Anfordern läuft still über die
//    bestehende Fernbefehl-Warteschlange.
//
// KC-KASSE-ABSCHLUSS-PRUEFUNG / KC-KASSE-ABSCHLUSS-IRRTUM (12.12.2026, Version 0.4.0). Anlass: Kasse 1 wurde am 12.12. um 09:46
// von zu Hause versehentlich abgeschlossen (nur Wechselgeld 739,50 €, kein Verkauf); bei Kasse 2 landete das Wechselgeld vom
// 12.12. im Abschluss vom 11.12.; am 11.12. gab es zwei leere Abschlüsse über 0 €.
//  • Fern-Abschluss: Rückfrage mit dem Namen der Kasse GROSS und einer Vorprüfung (letzter Abschluss vor < 30 Minuten, heute schon
//    abgeschlossen, letzter Abschluss leer). Meldet die Kasse eine Auffälligkeit („warnung“), schließt sie NICHT selbst ab –
//    erst ein erneutes „Trotzdem abschließen“ (oder „Nur bis zum Markttagwechsel“) von hier.
//  • „Als Irrtum kennzeichnen“: eigener, verknüpfter Vermerk mit Grund, Name und Zeit (Mini-PC, Tabelle closing_vermerke). Der
//    Abschluss bleibt unverändert. Das Soll geht in den nächsten Abschluss derselben Kasse (shared/kc-abschluss-vermerk.js).
//    Ablauf nach Regel 10: Analyse (Abschluss wird gezeigt) → Auswirkung → Recovery (Vermerk lässt sich zurücknehmen, Original
//    bleibt) → Autorisierung (Name + Bestätigung) → Ausführung → Verifikation (erst „bestätigt“, wenn der Mini-PC ihn liefert) → Audit.
(function (global) {
  'use strict';
  const el = (id) => document.getElementById(id);
  const DIENST = 47392;
  const VERMERK_KEY = 'kcm_closing_vermerke_v1', NAME_KEY = 'kcm_closing_vermerk_name_v1';
  let letzteListe = null;     // null = unbekannt (Regel 11)
  let letzteVermerke = [];
  const geld = (v) => Number(v || 0).toLocaleString('de-DE', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' \u20ac';
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const zeit = (iso) => iso ? new Date(iso).toLocaleString('de-DE', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}) : '';

  let geladen = false, letzteLadezeit = null, aeltereGeholt = false;

  function stand(text, art) {
    const feld = el('mgrAbschlussStand');
    if (!feld) return;
    feld.textContent = text;
    feld.className = 'tc-status' + (art === 'warn' ? ' warn' : art === 'ok' ? ' ok' : '');
  }

  let letzterStand = '';
  async function laden(still) {
    try {
      const antwort = await fetch(`http://127.0.0.1:${DIENST}/abschluesse/liste`,
        {signal: AbortSignal.timeout(4000), cache: 'no-store'});
      if (!antwort.ok) throw new Error(String(antwort.status));
      const daten = await antwort.json();
      const liste = daten.abschluesse || [];
      // KC-KASSE-ABSCHLUSS-IRRTUM: Vermerke kommen als eigene Liste (älterer Mini-PC: keine → bisherige Anzeige)
      if (Array.isArray(daten.vermerke)) {
        letzteVermerke = daten.vermerke;
        global.KCAbschlussVermerkeListe = daten.vermerke;
        try { localStorage.setItem(VERMERK_KEY, JSON.stringify(daten.vermerke)); } catch (e) { /* */ }
      }
      letzteListe = liste;
      for (const abschluss of liste) {
        try {
          // KC-KASSE-ABSCHLUSS-QR (29.11.2026): ein Manager-Dienst mit altem Stand liefert die Kennung „format“ nicht mit – die
          // Liste enthält aber nur fertige Kassenabschlüsse (Manager-Dienst nimmt nur type "closing", status "fertig" an).
          global.KCClosingCore?.ingestClosingPayload?.(abschluss.format ? abschluss : { format: 'KC_CASH_CLOSING', ...abschluss }, 'companion-auto');
          if (abschluss.cashCount) global.KCClosingCore?.ingestCashCountPayload?.(abschluss.cashCount, 'companion-closing-count');
        }
        catch (e) { console.warn('Automatische Abschluss-/Zählübernahme übersprungen:', e?.message || e); }
      }
      // 0.4.2 (KC-F-N15): Der Dienst liefert je Abruf höchstens 500 Abschlüsse. Gibt es mehr, werden die älteren einmal je
      // Sitzung seitenweise nachgeholt und übernommen (sonst kannte ein neu eingerichteter PC-Manager sie nicht).
      // Gezeigt werden weiter die neuesten; die Statuszeile nennt die Gesamtzahl.
      const gesamt = Number.isFinite(Number(daten.gesamt)) ? Number(daten.gesamt) : liste.length;
      let nachgeholt = 0, nachholFehler = false;
      if (daten.weitere === true && !aeltereGeholt) {
        try {
          for (let ab = liste.length, runde = 0; ab < gesamt && runde < 200; runde++) {
            const a2 = await fetch(`http://127.0.0.1:${DIENST}/abschluesse/liste?ab=${ab}`, {signal: AbortSignal.timeout(8000), cache: 'no-store'});
            if (!a2.ok) throw new Error(String(a2.status));
            const d2 = await a2.json(), teil = d2.abschluesse || [];
            for (const abschluss of teil) {
              try {
                global.KCClosingCore?.ingestClosingPayload?.(abschluss.format ? abschluss : { format: 'KC_CASH_CLOSING', ...abschluss }, 'companion-auto');
                if (abschluss.cashCount) global.KCClosingCore?.ingestCashCountPayload?.(abschluss.cashCount, 'companion-closing-count');
              } catch (e) { console.warn('Automatische Abschluss-/Zählübernahme übersprungen:', e?.message || e); }
            }
            nachgeholt += teil.length; ab += teil.length;
            if (!teil.length || d2.weitere !== true) break;
          }
          aeltereGeholt = true;
        } catch (e) { nachholFehler = true; }
      }
      zeichne(liste);
      fuelleKassen(liste);
      try { global.KCClosingCore?.render?.(); } catch (e) { /* Anzeige ist Zusatz */ }
      // KC-KASSE-ABSCHLUSS-QR (29.11.2026): beim stillen Nachsehen im Hintergrund nur dann zentral abgleichen, wenn sich etwas
      // geändert hat (neuer Abschluss oder neue Zählung) – sonst keine Datenbank-Anfrage.
      const fingerabdruck = liste.map((a) => `${a.closingId}:${a.cashCount ? 1 : 0}`).join('|') + '#' + letzteVermerke.map((v) => v.vermerkId).join('|');
      if (!still || fingerabdruck !== letzterStand) setTimeout(() => global.KCTagesabschlussZentrale?.sync?.(), 0);
      letzterStand = fingerabdruck;
      letzteLadezeit = new Date().toISOString();
      const mehr = gesamt > liste.length
        ? ` Angezeigt die neuesten ${liste.length} von ${gesamt}.${nachholFehler ? ' Die älteren konnten nicht vollständig übernommen werden – bitte später erneut laden.' : aeltereGeholt ? ' Die älteren sind übernommen.' : ''}` : '';
      stand(liste.length
        ? `${gesamt > liste.length ? gesamt : liste.length} gemeldete(r) Abschluss/Abschlüsse · Stand ${zeit(letzteLadezeit)}.${mehr}`
        : 'Es wurde noch kein Abschluss gemeldet.', liste.length ? (nachholFehler ? 'warn' : 'ok') : '');
      geladen = true;
    } catch (e) {
      // KC-F-N16 (22.12.2026, Prüfung fünf, Regel 11): Die zuletzt gezeigte Tabelle blieb ohne Hinweis stehen und sah aktuell aus.
      // Jetzt wird sie sichtbar als veraltet markiert (mit Uhrzeit des letzten Stands); der nächste erfolgreiche Abruf zeichnet neu.
      const ziel = el('mgrAbschluesse');
      if (ziel && geladen && !ziel.querySelector('.kcbs-veraltet')) {
        ziel.insertAdjacentHTML('afterbegin', `<p class="kcbs-veraltet" role="status" style="margin:0 0 8px;padding:8px 12px;border-radius:8px;background:#fff4e5;border:1px solid #f0b35a;color:#7c2d12;font-weight:700;">⚠ Veraltet – das ist der Stand von ${esc(zeit(letzteLadezeit))}. Der Manager-Dienst antwortet gerade nicht.</p>`);
        const tab = ziel.querySelector('table'); if (tab) tab.style.opacity = '0.6';
      }
      stand('Der Manager-Dienst ist nicht erreichbar. Läuft das Markttag-Fenster, und ist diese '
        + 'Seite über 127.0.0.1 geöffnet? Die Kassen behalten ihre Abschlüsse so lange bei sich.'
        + (geladen ? ` Die Liste unten ist der Stand von ${zeit(letzteLadezeit)}.` : ''), 'warn');
    }
  }

  // Die Kassenauswahl kommt aus den bereits angelegten Kassen; sind noch keine da, wird sie
  // aus den gemeldeten Abschlüssen gefüllt - anfordern kann man nur bei einer bekannten Kasse.
  function fuelleKassen(liste) {
    const auswahl = el('mgrAbschlussKasse');
    if (!auswahl) return;
    const ausManager = (global.registers || []).filter((r) => r.active).map((r) => r.id);
    const ausMeldungen = [...new Set((liste || []).map((a) => a.registerId).filter(Boolean))];
    const alle = [...new Set([...ausManager, ...ausMeldungen])].sort();
    const soll = alle.join('|');
    if (auswahl.dataset.stand === soll) return;
    const gewaehlt = auswahl.value;
    auswahl.innerHTML = alle.map((k) => `<option value="${esc(k)}">${esc(k)}</option>`).join('')
      || '<option value="">keine Kasse bekannt</option>';
    auswahl.dataset.stand = soll;
    if (alle.includes(gewaehlt)) auswahl.value = gewaehlt;
  }

  function zeichne(liste) {
    const ziel = el('mgrAbschluesse');
    if (!ziel) return;
    if (!liste.length) { ziel.innerHTML = '<p class="kcbs-leer">Noch nichts gemeldet.</p>'; return; }
    const rk = global.KCAbschlussVermerk?.berechne?.(liste, letzteVermerke);
    const vermerkZelle = (a) => {
      const i = rk?.proAbschluss?.get(a.closingId);
      const teile = [];
      if (i?.irrtum) teile.push(`<span class="kc-irrtum" data-irrtum="${esc(a.closingId)}" style="color:#b42318;font-weight:700;">⚠ Irrtum${i.irrtum.umfang === 'teil' ? ` (Teil ${geld(i.irrtum.betrag)})` : ''}</span><br><small>${esc(i.irrtum.name)}, ${esc(zeit(i.irrtum.zeit))}: ${esc(i.irrtum.grund)}</small>`);
      if (i?.uebertragRein) teile.push(`<small style="color:#0b6b3a;font-weight:700;">Soll inkl. Übertrag +${geld(i.uebertragRein)} = ${geld(i.sollWirksam)}</small>`);
      const knopf = i?.irrtum
        ? `<button type="button" data-vermerk-zurueck="${esc(a.closingId)}">Vermerk zurücknehmen</button>`
        : `<button type="button" data-vermerk-irrtum="${esc(a.closingId)}">Als Irrtum kennzeichnen</button>`;
      return `${teile.join('<br>')}${teile.length ? '<br>' : ''}${knopf}`;
    };
    ziel.innerHTML = `<table class="kcbs-tabelle"><thead><tr>
        <th>Zeitpunkt</th><th>Kasse</th><th>Wie</th><th>Erwartet</th><th>Barverkäufe</th>
        <th>Einlagen</th><th>Trinkgeld</th><th>Entnahmen</th><th>Bons</th><th>Vermerk</th></tr></thead><tbody>
      ${liste.map((a) => `<tr${rk?.proAbschluss?.get(a.closingId)?.irrtum ? ' class="kc-irrtum-zeile" style="background:#fff4f2;"' : ''}>
        <td>${esc(zeit(a.createdAt))}</td>
        <td>${esc(a.registerName || a.registerId || '')}</td>
        <td>${a.ausgeloest === 'fern' ? '🏠 von zu Hause' : 'am Gerät'}</td>
        <td class="kcbs-zahl"><b>${geld(a.expectedCash)}</b>${Array.isArray(a.datenSchaden) && a.datenSchaden.length ? `<br><small data-daten-schaden="1" style="color:#b42318;font-weight:700;">⚠ unvollständig: ${esc(a.datenSchaden.join(', '))}</small>` : ''}</td>
        <td class="kcbs-zahl">${geld(a.cashSales)}</td>
        <td class="kcbs-zahl">${geld(a.cashIn)}</td>
        <td class="kcbs-zahl">${geld(a.cashTips)}</td>
        <td class="kcbs-zahl">${geld(a.cashOut)}</td>
        <td class="kcbs-zahl">${Number(a.transactionCount || 0)}</td>
        <td>${vermerkZelle(a)}</td></tr>`).join('')}
      </tbody></table>
      ${[...(rk?.offen?.entries?.() || [])].map(([k, o]) => `<p class="tc-status warn" data-uebertrag-offen="${esc(k)}">${esc(k.toUpperCase())}: offener Übertrag ${geld(o.betrag)} aus Irrtum-Abschluss – wird beim nächsten Abschluss dieser Kasse zum Soll dazugerechnet.</p>`).join('')}`;
  }

  // ---- Fenster mit großem Kassennamen (Regel 10: Auswirkung vor der Ausführung) --------------------------------------------
  function kassenName(id) {
    const s = String(id || '');
    try { if (typeof registers !== 'undefined' && Array.isArray(registers)) { const r = registers.find((x) => String(x.id).toLowerCase() === s.toLowerCase()); if (r?.name) return r.name; } } catch (e) { /* */ }
    const a = (letzteListe || []).find((x) => String(x.registerId).toLowerCase() === s.toLowerCase() && x.registerName);
    return a ? a.registerName : s;
  }
  function frage({ titel, kasse, zeilen, warnungen, inhalt, knoepfe }) {
    return new Promise((fertig) => {
      document.getElementById('mgrAbschlussFrage')?.remove();
      const d = document.createElement('dialog');
      d.id = 'mgrAbschlussFrage';
      d.style.cssText = 'max-width:620px;width:calc(100% - 32px);border:0;border-radius:16px;padding:24px;box-shadow:0 20px 60px rgba(0,0,0,.35);font-family:system-ui,sans-serif;';
      const name = kassenName(kasse);
      d.innerHTML = `<h2 style="margin:0 0 6px;font-size:1.2rem;">${esc(titel)}</h2>
        <div id="mgrAbschlussFrageKasse" style="font-size:2.2rem;font-weight:900;color:#0b315d;background:#eef4fb;border:3px solid #0b315d;border-radius:12px;padding:10px 14px;margin:0 0 12px;text-align:center;">${esc(name)}${name !== kasse ? `<div style="font-size:1rem;font-weight:600;">${esc(kasse)}</div>` : ''}</div>
        ${warnungen && warnungen.length ? `<div id="mgrAbschlussFrageWarnung" style="background:#fff4f2;border:2px solid #f3b3ab;border-radius:10px;padding:10px 12px;margin:0 0 12px;color:#7a271a;"><b>⚠️ Bitte prüfen:</b><ul style="margin:6px 0 0;padding-left:20px;">${warnungen.map((w) => `<li data-warnung="${esc(w.code || '')}">${esc(w.text || w)}</li>`).join('')}</ul></div>` : ''}
        ${zeilen && zeilen.length ? `<ul style="margin:0 0 12px;padding-left:20px;line-height:1.4;">${zeilen.map((z) => `<li>${esc(z)}</li>`).join('')}</ul>` : ''}
        ${inhalt || ''}
        <p id="mgrAbschlussFrageFehler" class="tc-status warn" hidden></p>
        <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:flex-end;">${knoepfe.map((k) => `<button type="button" data-wahl="${esc(k.wahl)}" style="min-height:48px;padding:0 16px;border-radius:10px;font-weight:700;${k.art === 'gefahr' ? 'background:#b42318;color:#fff;border:0;' : k.art === 'ok' ? 'background:#0b6b3a;color:#fff;border:0;' : 'background:#fff;border:2px solid #0b315d;color:#0b315d;'}">${esc(k.text)}</button>`).join('')}</div>`;
      document.body.appendChild(d);
      let wahl = 'abbrechen';
      d.addEventListener('click', (e) => {
        const b = e.target.closest?.('button[data-wahl]'); if (!b) return;
        const k = knoepfe.find((x) => x.wahl === b.dataset.wahl);
        if (k && k.pruefe) { const fehler = k.pruefe(d); if (fehler) { const p = d.querySelector('#mgrAbschlussFrageFehler'); p.textContent = fehler; p.hidden = false; return; } }
        wahl = b.dataset.wahl; d.close();
      });
      d.addEventListener('close', () => { const werte = {}; d.querySelectorAll('[name]').forEach((n) => { if (n.type === 'radio') { if (n.checked) werte[n.name] = n.value; } else if (n.type === 'checkbox') werte[n.name] = n.checked; else werte[n.name] = n.value; }); d.remove(); fertig({ wahl, werte }); });
      try { d.showModal(); } catch (e) { d.setAttribute('open', ''); }
    });
  }

  // Vorprüfung vor dem Absenden (KC-KASSE-ABSCHLUSS-PRUEFUNG) – nur mit dem, was der PC-Manager sicher weiß. Ist die Liste
  // unbekannt, steht das so da (Regel 11) – die Kasse prüft ohnehin selbst vor dem Abschluss.
  function vorpruefung(kasse, jetzt) {
    const w = [];
    if (!Array.isArray(letzteListe)) return [{ code: 'liste_unbekannt', text: 'Die letzten Abschlüsse dieser Kasse sind gerade nicht bekannt (Liste nicht geladen). Die Kasse prüft vor dem Abschluss selbst.' }];
    const n = (jetzt ? new Date(jetzt) : new Date()).getTime();
    const eigene = letzteListe.filter((a) => String(a.registerId || '').toLowerCase() === String(kasse).toLowerCase() && !Number.isNaN(Date.parse(a.createdAt)))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const l = eigene[0];
    if (!l) return w;
    const min = Math.floor((n - Date.parse(l.createdAt)) / 60000);
    if (min >= 0 && min < 30) w.push({ code: 'kurz_danach', text: `Der letzte Abschluss dieser Kasse war erst vor ${min} ${min === 1 ? 'Minute' : 'Minuten'} (${zeit(l.createdAt)}, Soll ${geld(l.expectedCash)}).` });
    const d = new Date(n - 6 * 3600000), markttag = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (min >= 30 && l.businessDate === markttag) w.push({ code: 'heute_schon', text: `Für den heutigen Markttag gibt es an dieser Kasse schon einen Abschluss (${zeit(l.createdAt)}, Soll ${geld(l.expectedCash)}).` });
    if (!Number(l.transactionCount || 0) && !Number(l.expectedCash || 0)) w.push({ code: 'letzter_leer', text: `Der letzte Abschluss dieser Kasse (${zeit(l.createdAt)}) war leer (0,00 €).` });
    if (!Number(l.transactionCount || 0) && Number(l.expectedCash || 0) > 0 && l.businessDate === markttag) w.push({ code: 'letzter_ohne_verkauf', text: `Der letzte Abschluss dieser Kasse (${zeit(l.createdAt)}) hatte keinen Verkauf, nur ${geld(l.expectedCash)} Wechselgeld.` });
    return w;
  }

  async function anfordern() {
    const kasse = el('mgrAbschlussKasse')?.value;
    if (!kasse) return stand('Es ist keine Kasse ausgewählt.', 'warn');
    stand(`Anfrage an ${kasse} wird eingereiht …`, '');
    try {
      const antwort = await fetch(`http://127.0.0.1:${DIENST}/remote-command/queue`, {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({registerId: kasse, command: 'abschluss_melden'}),
        signal: AbortSignal.timeout(4000),
      });
      if (!antwort.ok) throw new Error(String(antwort.status));
      stand(`Anfrage an ${kasse} eingereiht. Die Kasse antwortet beim nächsten Abgleich – das `
        + 'dauert bis zu einer halben Minute. Gibt es dort noch keinen fertigen Abschluss, '
        + 'bleibt diese Liste unverändert.', 'ok');
      // Zweimal nachsehen: einmal nach dem üblichen Abholtakt, einmal mit Puffer.
      setTimeout(() => laden(), 25000);
      setTimeout(() => laden(), 45000);
    } catch (e) {
      stand('Die Anfrage konnte nicht eingereiht werden – der Manager-Dienst ist nicht erreichbar.', 'warn');
    }
  }

  // KC-KASSE-ABSCHLUSS-FERN (08.12.2026, Hansi: „Tagesabschluss der Tablet-Kassen von Zuhause über den PC-Manager“).
  // Kritische Aktion (Regel 10): Auswirkung wird vorher genannt, erst nach Bestätigung eingereiht. Ausgeführt wird an der
  // Kasse selbst: sie fragt sichtbar nach (3 Minuten, „Später“ möglich) und macht denselben Abschluss wie am Stand
  // (Zählung „Beim Kassenwart“). Rückmeldung kommt als Ereignis „abschluss_status“ (quelle „fern“) – bis dahin steht hier
  // „unterwegs“, nie „erledigt“ (Regel 11). Zu Hause läuft der Auftrag über den Fernmodus (Stand-Brücke), am Stand direkt.
  const FERN_TEXTE = {
    wartet: (e) => `Die Kasse fragt gerade nach (Soll ${geld(e.expectedCash)}, ${Number(e.transactionCount || 0)} Bons). Ohne Antwort schließt sie in etwa 3 Minuten selbst ab.`,
    gemacht: (e) => `✅ Tagesabschluss gemacht – Soll ${geld(e.expectedCash)}, ${Number(e.transactionCount || 0)} Bons, Markttag ${esc(e.businessDate || '')}.`,
    abgelehnt: () => 'Am Stand wurde „Später“ gewählt – kein Abschluss gemacht.',
    am_geraet: () => 'Am Stand wird der Tagesabschluss gerade selbst am Gerät gemacht (mit Zählen) …',
    am_geraet_gemacht: (e) => `✅ Tagesabschluss am Gerät gemacht – Soll ${geld(e.expectedCash)}, ${Number(e.transactionCount || 0)} Bons, Markttag ${esc(e.businessDate || '')}.`,
    warnung: (e) => `⚠️ Die Kasse hat NICHT abgeschlossen – Auffälligkeit: ${(e.warnungen || []).map((w) => esc(w.text || w.code)).join(' ')} Bitte entscheiden: „Trotzdem abschließen“ oder „Abbrechen“.`,
    nichts_offen: () => 'Nichts offen: seit dem letzten Abschluss gab es an dieser Kasse weder Bons noch Wechselgeld – kein Abschluss nötig.',
    nicht_moeglich: (e) => `Nicht möglich (${esc({ bon_offen: 'gerade ist ein Bon offen', kasse_veraltet: 'Kasse hat das Update noch nicht', modul_fehlt: 'Kasse hat das Update noch nicht', abschluss_fehlgeschlagen: 'Abschluss ist an der Kasse fehlgeschlagen', kein_stand: 'Kasse konnte ihren Stand nicht lesen', bis_markttag_nicht_moeglich: 'nur bis zum Markttagwechsel geht hier nicht', /* KC-FERNABSCHLUSS-NICHT-IN-SCHULUNG (r182) */ schulung: 'das ist die Schulungskasse (Übung) – dort wird nicht echt abgeschlossen' }[e.grund] || e.grund || 'unbekannt')}).`,
  };
  let fernUhr = null;
  async function fernStatusHolen(kasse, seit) {
    const antwort = await fetch(`http://127.0.0.1:${DIENST}/live-event-log?limit=200`, {signal: AbortSignal.timeout(6000), cache: 'no-store'});
    if (!antwort.ok) return null;
    const liste = (await antwort.json()).events || [];
    return liste.filter((e) => e && e.type === 'abschluss_status' && e.payload?.quelle === 'fern'
        && String(e.payload?.registerId || '').toLowerCase() === String(kasse).toLowerCase()
        && String(e.receivedAt || e.payload?.zeit || '') >= seit)
      .sort((a, b) => String(b.receivedAt || '').localeCompare(String(a.receivedAt || '')))[0] || null;
  }
  async function fernAbschluss() {
    const kasse = el('mgrAbschlussKasse')?.value;
    if (!kasse) return stand('Es ist keine Kasse ausgewählt.', 'warn');
    const warnungen = vorpruefung(kasse);
    const { wahl } = await frage({
      titel: 'Tagesabschluss von hier auslösen für:', kasse, warnungen,
      zeilen: ['Die Kasse zeigt ein Fenster „Der Kassenwart möchte den Tagesabschluss machen“.',
        'Am Stand kann jemand „Später“ tippen. Reagiert niemand und ist kein Bon offen, schließt die Kasse nach 3 Minuten selbst ab.',
        'Gezählt wird nicht an der Kasse, sondern später beim Kassenwart (Kassette, Money Butler).',
        'Vorher prüft die Kasse den Abschluss. Bei einer Auffälligkeit schließt sie NICHT ab und fragt hier noch einmal nach.',
        'Danach kassierte Bons kommen in einen weiteren Abschluss.'],
      knoepfe: [{ wahl: 'abbrechen', text: 'Abbrechen' }, { wahl: 'ok', text: warnungen.length ? 'Trotzdem auslösen' : 'Tagesabschluss auslösen', art: warnungen.length ? 'gefahr' : 'ok' }],
    });
    if (wahl !== 'ok') return stand('Fern-Abschluss nicht ausgelöst.', '');
    return fernSenden(kasse, 'abschluss_fern');
  }

  // Auftrag senden und auf die Rückmeldung der Kasse warten. befehl: abschluss_fern bzw. abschluss_fern:{"trotzdem":true} …
  async function fernSenden(kasse, befehl) {
    const seit = new Date(Date.now() - 5000).toISOString();
    stand(`Auftrag an ${kasse} wird eingereiht …`, '');
    try {
      const antwort = await fetch(`http://127.0.0.1:${DIENST}/remote-command/queue`, {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({registerId: kasse, command: befehl}),
        signal: AbortSignal.timeout(45000),
      });
      if (!antwort.ok) throw new Error(String(antwort.status));
    } catch (e) {
      return stand('Der Auftrag konnte nicht eingereiht werden – Manager-Dienst bzw. Stand gerade nicht erreichbar. Bitte später erneut versuchen.', 'warn');
    }
    stand(`Auftrag an ${kasse} unterwegs. Die Kasse holt ihn beim nächsten Abgleich ab (bis etwa 1 Minute) …`, '');
    if (fernUhr) clearInterval(fernUhr);
    const start = Date.now();
    let letzter = '';
    fernUhr = setInterval(async () => {
      let e = null;
      try { e = await fernStatusHolen(kasse, seit); } catch (x) { e = null; }
      if (e && e.payload?.status !== letzter) {
        letzter = e.payload.status;
        const text = (FERN_TEXTE[letzter] || (() => `Rückmeldung: ${esc(letzter)}`))(e.payload);
        const zwischen = letzter === 'wartet' || letzter === 'am_geraet';
        const fertig = letzter === 'gemacht' || letzter === 'am_geraet_gemacht';
        stand(`${kasse}: ${text}`, fertig ? 'ok' : zwischen ? '' : 'warn');
        if (fertig) setTimeout(() => laden(), 2000);
        if (!zwischen) { clearInterval(fernUhr); fernUhr = null; }
        if (letzter === 'warnung') setTimeout(() => warnungEntscheiden(kasse, e.payload), 0);
      }
      // am Gerät wird gezählt – das darf dauern: dann 30 statt 10 Minuten warten
      if (fernUhr && Date.now() - start > (letzter === 'am_geraet' ? 30 : 10) * 60000) {
        clearInterval(fernUhr); fernUhr = null;
        stand(`${kasse}: keine Rückmeldung (${letzter === 'am_geraet' ? 30 : 10} Minuten). Ist das Tablet an und im WLAN vom Stand? Status unbekannt – nicht als erledigt werten.`, 'warn');
      }
    }, 15000);
  }

  // KC-KASSE-ABSCHLUSS-PRUEFUNG: Die Kasse hat eine Auffälligkeit gemeldet und NICHT abgeschlossen. Erst ein erneutes
  // „Trotzdem“ von hier schließt ab (die Kasse fragt dann wie gewohnt mit 3-Minuten-Uhr nach).
  async function warnungEntscheiden(kasse, p) {
    const knoepfe = [{ wahl: 'abbrechen', text: 'Abbrechen' }];
    if (p.bisMarkttagMoeglich) knoepfe.push({ wahl: 'bis_markttag', text: '📅 Nur bis zum Markttagwechsel abschließen', art: 'ok' });
    knoepfe.push({ wahl: 'trotzdem', text: 'Trotzdem abschließen', art: 'gefahr' });
    const { wahl } = await frage({
      titel: 'Die Kasse hat eine Auffälligkeit gemeldet und NICHT abgeschlossen:', kasse, warnungen: p.warnungen || [],
      zeilen: [`Soll laut Kasse: ${geld(p.expectedCash)} · Bons: ${Number(p.transactionCount || 0)}`,
        ...(p.bisMarkttagMoeglich ? ['„Nur bis zum Markttagwechsel“: abgeschlossen werden nur die Verkäufe des alten Markttags; das Wechselgeld vom neuen Markttag bleibt für den nächsten Abschluss.'] : [])],
      knoepfe,
    });
    if (wahl === 'trotzdem') return fernSenden(kasse, 'abschluss_fern:' + JSON.stringify({ trotzdem: true }));
    if (wahl === 'bis_markttag') return fernSenden(kasse, 'abschluss_fern:' + JSON.stringify({ bisMarkttag: true }));
    stand(`${kasse}: Fern-Abschluss abgebrochen – es wurde nichts abgeschlossen.`, '');
  }

  // ---- KC-KASSE-ABSCHLUSS-IRRTUM: Abschluss als Irrtum kennzeichnen / Vermerk zurücknehmen ----------------------------------
  const GRUENDE = ['Versehentlich abgeschlossen (zu früh / falsche Kasse)', 'Wechselgeld vom neuen Markttag im Abschluss', 'Doppelt gedrückt (leerer Abschluss)', 'Sonstiges'];
  function ort() { try { return global.KCFernmodus?.modus?.() === 'fern' ? 'zuhause' : 'stand'; } catch (e) { return 'stand'; } }
  function neueId() { try { return global.crypto.randomUUID(); } catch (e) { return 'v-' + Date.now() + '-' + Math.random().toString(36).slice(2); } }
  async function vermerkSenden(kasse, vermerk) {
    const antwort = await fetch(`http://127.0.0.1:${DIENST}/remote-command/queue`, {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ registerId: kasse, command: 'abschluss_vermerk:' + JSON.stringify(vermerk) }),
      signal: AbortSignal.timeout(45000),
    });
    if (!antwort.ok) throw new Error(String(antwort.status));
  }
  // Verifikation (Regel 10/11): erst „bestätigt“, wenn der Mini-PC den Vermerk in seiner Liste führt.
  async function vermerkPruefen(kasse, vermerkId, text) {
    for (const warte of [1500, 5000, 15000, 30000, 45000]) {
      await new Promise((r) => setTimeout(r, warte));
      await laden(true);
      if (letzteVermerke.some((v) => v.vermerkId === vermerkId)) return stand(`${kasse}: ✅ ${text} – vom Mini-PC bestätigt.`, 'ok');
    }
    stand(`${kasse}: ${text} – noch NICHT vom Mini-PC bestätigt. Status unbekannt (Mini-PC ohne Update oder nicht erreichbar?). Bitte später „Aktualisieren“.`, 'warn');
  }
  async function irrtumKennzeichnen(closingId) {
    const a = (letzteListe || []).find((x) => x.closingId === closingId);
    if (!a) return stand('Dieser Abschluss ist nicht (mehr) in der Liste. Bitte „Aktualisieren“.', 'warn');
    const kasse = a.registerId, soll = Number(a.expectedCash || 0), ein = Number(a.cashIn || 0);
    const letzterName = (() => { try { return localStorage.getItem(NAME_KEY) || ''; } catch (e) { return ''; } })();
    const radio = (wert, text, an) => `<label style="display:block;margin:4px 0;"><input type="radio" name="umfang" value="${wert}"${an ? ' checked' : ''}> ${text}</label>`;
    const inhalt = `
      <div style="border:1px solid #c7ced6;border-radius:10px;padding:10px 12px;margin:0 0 12px;">
        <b>Abschluss (bleibt unverändert):</b> ${esc(zeit(a.createdAt))} · Markttag ${esc(a.businessDate || '')} · ${a.ausgeloest === 'fern' ? '🏠 von zu Hause' : 'am Gerät'}<br>
        Soll <b>${geld(soll)}</b> · Barverkäufe ${geld(a.cashSales)} · Wechselgeld/Nachfüllung ${geld(ein)} · Bons ${Number(a.transactionCount || 0)}
      </div>
      <fieldset style="border:1px solid #c7ced6;border-radius:10px;margin:0 0 10px;"><legend><b>Was gehört in den nächsten Abschluss dieser Kasse?</b></legend>
        ${radio('ganz', `Das ganze Soll (${geld(soll)}) – der Abschluss war insgesamt ein Irrtum, das Geld ist noch in der Kasse`, !Number(a.transactionCount || 0))}
        ${ein > 0 && ein < soll ? radio('wechselgeld', `Nur das Wechselgeld/die Nachfüllung (${geld(ein)})`, !!Number(a.transactionCount || 0)) : ''}
        ${radio('betrag', 'Anderer Teilbetrag:', false)}<input type="number" name="betrag" min="0.01" step="0.01" max="${soll}" style="margin-left:24px;width:140px;" placeholder="z. B. 739,50">
      </fieldset>
      <label style="display:block;margin:0 0 8px;"><b>Grund</b><br><select name="grund" style="width:100%;min-height:40px;">${GRUENDE.map((g, i) => `<option value="${esc(g)}"${i === (Number(a.transactionCount || 0) ? 1 : soll ? 0 : 2) ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select></label>
      <label style="display:block;margin:0 0 8px;">Ergänzung (bei „Sonstiges“ nötig)<br><input type="text" name="ergaenzung" maxlength="200" style="width:100%;min-height:36px;"></label>
      <label style="display:block;margin:0 0 8px;"><b>Name</b> (wer kennzeichnet)<br><input type="text" name="name" maxlength="60" value="${esc(letzterName)}" style="width:100%;min-height:36px;"></label>
      <label style="display:block;margin:0 0 12px;"><input type="checkbox" name="geprueft"> Ich habe den Abschluss geprüft. Er bleibt als Kassenbeleg unverändert; der Vermerk lässt sich zurücknehmen.</label>`;
    const { wahl, werte } = await frage({
      titel: 'Abschluss als Irrtum kennzeichnen – Kasse:', kasse, inhalt,
      zeilen: ['Auswirkung: Der gewählte Betrag wird beim nächsten Abschluss dieser Kasse zum Soll dazugerechnet (PC-Manager, Live-Monitor, Money Butler).',
        'Der Original-Abschluss bleibt unverändert. Der Vermerk ist ein eigener Eintrag mit Grund, Name und Zeit.'],
      knoepfe: [{ wahl: 'abbrechen', text: 'Abbrechen' }, { wahl: 'ok', text: '⚠ Als Irrtum kennzeichnen', art: 'gefahr', pruefe: (d) => {
        const w = (n) => d.querySelector(`[name="${n}"]`);
        const umfang = d.querySelector('[name="umfang"]:checked')?.value;
        if (!umfang) return 'Bitte wählen, was in den nächsten Abschluss gehört.';
        if (umfang === 'betrag') { const b = Number(String(w('betrag').value).replace(',', '.')); if (!(b > 0) || b > soll) return `Bitte einen Betrag zwischen 0,01 € und ${geld(soll)} eintragen.`; }
        if (w('grund').value === 'Sonstiges' && !w('ergaenzung').value.trim()) return 'Bei „Sonstiges“ bitte kurz den Grund ergänzen.';
        if (!w('name').value.trim()) return 'Bitte den Namen eintragen (wer kennzeichnet).';
        if (!w('geprueft').checked) return 'Bitte bestätigen, dass der Abschluss geprüft wurde.';
        return '';
      } }],
    });
    if (wahl !== 'ok') return stand('Nichts gekennzeichnet.', '');
    const umfang = werte.umfang === 'ganz' ? 'ganz' : 'teil';
    const betrag = werte.umfang === 'ganz' ? soll : werte.umfang === 'wechselgeld' ? ein : Math.round(Number(String(werte.betrag).replace(',', '.')) * 100) / 100;
    const name = String(werte.name || '').trim();
    try { localStorage.setItem(NAME_KEY, name); } catch (e) { /* */ }
    const vermerk = { vermerkId: neueId(), closingId, art: 'irrtum', umfang, betrag, name, ort: ort(),
      grund: werte.grund === 'Sonstiges' ? `Sonstiges: ${String(werte.ergaenzung || '').trim()}` : `${werte.grund}${werte.ergaenzung ? ` – ${String(werte.ergaenzung).trim()}` : ''}` };
    stand(`${kasse}: Irrtum-Vermerk wird übertragen …`, '');
    try { await vermerkSenden(kasse, vermerk); }
    catch (e) { return stand('Der Vermerk konnte nicht übertragen werden – Manager-Dienst bzw. Stand gerade nicht erreichbar. Es wurde nichts gekennzeichnet.', 'warn'); }
    stand(`${kasse}: Irrtum-Vermerk unterwegs (${geld(betrag)} → nächster Abschluss) – wartet auf Bestätigung vom Mini-PC …`, '');
    return vermerkPruefen(kasse, vermerk.vermerkId, `Abschluss ${zeit(a.createdAt)} als Irrtum gekennzeichnet (${geld(betrag)} → nächster Abschluss)`);
  }
  async function vermerkZuruecknehmen(closingId) {
    const a = (letzteListe || []).find((x) => x.closingId === closingId);
    const v = global.KCAbschlussVermerk?.aktive?.(letzteVermerke)?.get(closingId);
    if (!a || !v) return stand('Kein gültiger Vermerk gefunden. Bitte „Aktualisieren“.', 'warn');
    const letzterName = (() => { try { return localStorage.getItem(NAME_KEY) || ''; } catch (e) { return ''; } })();
    const { wahl, werte } = await frage({
      titel: 'Irrtum-Vermerk zurücknehmen – Kasse:', kasse: a.registerId,
      zeilen: [`Vermerk von ${v.name} (${zeit(v.zeit)}): ${v.grund}`, `Danach zählt der Abschluss ${zeit(a.createdAt)} wieder mit seinem Soll ${geld(a.expectedCash)}; der Übertrag in den nächsten Abschluss entfällt.`,
        'Der Vermerk wird nicht gelöscht – die Rücknahme ist ein weiterer Eintrag.'],
      inhalt: `<label style="display:block;margin:0 0 8px;"><b>Grund der Rücknahme</b><br><input type="text" name="grund" maxlength="200" style="width:100%;min-height:36px;" value="Versehentlich gekennzeichnet"></label>
        <label style="display:block;margin:0 0 12px;"><b>Name</b><br><input type="text" name="name" maxlength="60" value="${esc(letzterName)}" style="width:100%;min-height:36px;"></label>`,
      knoepfe: [{ wahl: 'abbrechen', text: 'Abbrechen' }, { wahl: 'ok', text: 'Vermerk zurücknehmen', art: 'gefahr', pruefe: (d) => (!d.querySelector('[name="name"]').value.trim() ? 'Bitte den Namen eintragen.' : !d.querySelector('[name="grund"]').value.trim() ? 'Bitte einen Grund eintragen.' : '') }],
    });
    if (wahl !== 'ok') return stand('Vermerk bleibt bestehen.', '');
    const vermerk = { vermerkId: neueId(), closingId, art: 'aufgehoben', hebtAuf: v.vermerkId, name: String(werte.name).trim(), grund: String(werte.grund).trim(), ort: ort() };
    try { await vermerkSenden(a.registerId, vermerk); }
    catch (e) { return stand('Die Rücknahme konnte nicht übertragen werden – Manager-Dienst bzw. Stand gerade nicht erreichbar.', 'warn'); }
    stand(`${a.registerId}: Rücknahme unterwegs – wartet auf Bestätigung vom Mini-PC …`, '');
    return vermerkPruefen(a.registerId, vermerk.vermerkId, 'Irrtum-Vermerk zurückgenommen');
  }

  function bind() {
    // KC-KASSE-ABSCHLUSS-QR (29.11.2026, Hansi: „Ist der ganze Weg plausibel gebaut?“): Bisher holte der PC-Manager die Abschlüsse der
    // Kassen nur, wenn jemand die Seite „Kassenabschluss“ öffnete. Jetzt auch von selbst: kurz nach dem Start und alle 5 Minuten – nur
    // beim Manager-Dienst auf demselben Rechner (127.0.0.1), kostet keine Datenbank-Anfrage.
    setTimeout(() => laden(true), 10000);
    setInterval(() => { if (!global.document?.hidden) laden(true); }, 5 * 60000);
    el('mgrAbschlussAktualisieren')?.addEventListener('click', () => laden());
    el('mgrAbschlussAnfordern')?.addEventListener('click', anfordern);
    el('mgrAbschlussFern')?.addEventListener('click', fernAbschluss);
    el('mgrAbschluesse')?.addEventListener('click', (e) => {
      const irrtum = e.target.closest?.('[data-vermerk-irrtum]'), zurueck = e.target.closest?.('[data-vermerk-zurueck]');
      if (irrtum) irrtumKennzeichnen(irrtum.dataset.vermerkIrrtum);
      if (zurueck) vermerkZuruecknehmen(zurueck.dataset.vermerkZurueck);
    });
    document.querySelectorAll('[data-view="closing"]').forEach((knopf) =>
      knopf.addEventListener('click', () => { if (!geladen) setTimeout(() => laden(), 200); }));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
  global.KCAbschluesseManager = {laden, fernAbschluss, irrtumKennzeichnen, vermerkZuruecknehmen, vorpruefung, _fernStatusHolen: fernStatusHolen, VERSION: '0.4.4'};
})(window);
