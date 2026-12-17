// KC-KASSENPROTOKOLL (PC-Manager, 17.12.2026, Betreiber): Menüpunkt „Kassenprotokoll“ unter „Auswertung & Daten“.
// Zeigt die Meldungen der Info-Zeile aller Kassen mit Filtern nach Kasse, Tag, Bediener, Art, Ereignis und Text.
//   • Am Stand-PC: direkt aus dem Manager-Dienst (alles, was aufbewahrt ist; je Abfrage die neuesten 2000).
//   • Zu Hause (Fernmodus): kleine Kopie des Stands – die letzten 7 Tage, höchstens 1500 Einträge; das Alter steht dabei.
//   • Einträge älter als 90 Tage werden NICHT von selbst gelöscht: der PC-Manager meldet sie und löscht erst nach der
//     Sicherheitsabfrage „Wirklich löschen??“ (nur am Stand-PC). Das Löschen steht danach selbst im Protokoll.
// Regel 11: Antwortet der Dienst nicht, steht „Stand unbekannt“ – es werden keine alten Zeilen als aktuell gezeigt.
(function (global) {
  'use strict';
  const VERSION = '1.0.0';
  const DIENST = 'http://127.0.0.1:47392';
  const TAG_MS = 24 * 60 * 60 * 1000;
  const ARTEN = { E: ['✓', 'Erfolg'], I: ['ℹ', 'Hinweis'], W: ['⚠', 'Warnung'], F: ['⛔', 'Fehler'] };
  const EREIGNISSE = { bon: 'Bon / Storno', abschluss: 'Abschluss', bediener: 'Bediener', rabatt: 'Rabatt / Preis', geld: 'Geld', verbindung: 'Verbindung / Sicherung', geraet: 'Gerät', sonst: 'Sonstiges' };

  const el = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fern = () => { try { return global.KCFernmodus?.modus?.() === 'fern'; } catch (e) { return false; } };
  const zeit = (ms) => new Date(ms).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const tagText = (ms) => new Date(ms).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const heute = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const tagMs = (wert) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(wert || ''); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() : null; };

  let daten = null;        // null = Stand unbekannt
  let grund = '';          // warum unbekannt
  let gezeigt = [];
  let meldung = '';

  function filter() {
    const von = tagMs(el('kpVon')?.value), bisTag = tagMs(el('kpBis')?.value);
    return { von, bis: bisTag === null ? null : bisTag + TAG_MS, kasse: el('kpKasse')?.value || '', bediener: el('kpBediener')?.value || '',
      typ: el('kpArt')?.value || '', kat: el('kpEreignis')?.value || '', suche: (el('kpSuche')?.value || '').trim() };
  }
  // Derselbe Filter wie im Dienst – zu Hause liegt nur die Kopie vor, dort wird ausschließlich hier gefiltert.
  function passt(z, f) {
    if (f.von !== null && z[1] < f.von) return false;
    if (f.bis !== null && z[1] >= f.bis) return false;
    if (f.kasse && z[2] !== f.kasse) return false;
    if (f.bediener && z[3] !== f.bediener) return false;
    if (f.typ && z[4] !== f.typ) return false;
    if (f.kat && z[5] !== f.kat) return false;
    if (f.suche && !String(z[6]).toLowerCase().includes(f.suche.toLowerCase())) return false;
    return true;
  }

  async function laden() {
    const f = filter(), q = new URLSearchParams();
    Object.entries(f).forEach(([k, v]) => { if (v !== null && v !== '') q.set(k, String(v)); });
    try {
      const a = await fetch(`${DIENST}/kassenprotokoll/liste?${q}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (!a.ok) {
        const j = await a.json().catch(() => ({}));
        throw new Error(a.status === 404 ? 'alt' : j && j.error === 'stand_hat_noch_nichts_gemeldet' ? 'leer-fern' : j && j.error === 'nur_am_stand' ? 'alt' : 'aus');
      }
      const d = await a.json();
      if (!d || d.ok !== true || !Array.isArray(d.zeilen)) throw new Error('aus');
      daten = d; grund = '';
    } catch (e) { daten = null; grund = ['alt', 'leer-fern'].includes(e && e.message) ? e.message : 'aus'; }
    zeichnen();
  }

  function auswahl(id, werte, leerText, beschriftung) {
    const s = el(id); if (!s) return;
    const jetzt = s.value, html = `<option value="">${esc(leerText)}</option>` + werte.map((w) => `<option value="${esc(w)}">${esc(beschriftung ? beschriftung(w) : w)}</option>`).join('');
    if (s.dataset.kcHtml !== html) { s.dataset.kcHtml = html; s.innerHTML = html; }
    s.value = werte.includes(jetzt) ? jetzt : '';
  }

  function zeichnen() {
    const stand = el('kpStand'), koerper = el('kpZeilen'), altBox = el('kpAlt'), msg = el('kpMeldung');
    if (!stand || !koerper) return;
    if (msg) { msg.textContent = meldung; msg.hidden = !meldung; }
    if (daten === null) {
      gezeigt = [];
      koerper.innerHTML = '';
      el('kpTabelle').hidden = true; altBox.hidden = true;
      stand.className = 'kc-kp-warn';
      stand.textContent = grund === 'alt' ? 'Der Dienst auf dem Stand-PC ist noch eine ältere Version und führt kein Kassenprotokoll. Stand unbekannt.'
        : grund === 'leer-fern' ? 'Der Stand hat das Kassenprotokoll noch nicht hochgeladen (Mini-PC aus, noch alte Version oder Freigabe in der Cloud fehlt). Stand unbekannt.'
          : grund ? 'Der Dienst auf dem Stand-PC antwortet nicht. Stand unbekannt – es werden keine alten Einträge gezeigt.' : 'Wird geladen …';
      return;
    }
    const f = filter(), zuHause = fern() || !!daten.spiegel;
    gezeigt = daten.zeilen.filter((z) => passt(z, f));
    auswahl('kpKasse', daten.kassen || [], 'Alle Kassen');
    auswahl('kpBediener', daten.bediener || [], 'Alle Bediener');
    el('kpTabelle').hidden = false;
    koerper.innerHTML = gezeigt.length ? gezeigt.map((z) => {
      const art = ARTEN[z[4]] || ARTEN.I;
      return `<tr class="kc-kp-${esc(z[4])}"><td>${esc(zeit(z[1]))}</td><td>${esc(z[2])}</td><td>${esc(z[3] || '–')}</td><td>${art[0]} ${esc(art[1])}</td>`
        + `<td>${esc(EREIGNISSE[z[5]] || z[5])}</td><td>${esc(z[6])}${z[7] > 1 ? ` <strong>× ${z[7]}</strong>` : ''}</td></tr>`;
    }).join('') : '<tr><td colspan="6" class="kc-kp-leer">Keine Einträge für diese Auswahl.</td></tr>';
    let text = `${gezeigt.length} ${gezeigt.length === 1 ? 'Eintrag' : 'Einträge'}`;
    if (!zuHause && daten.abgeschnitten) text += ` – gezeigt werden die neuesten ${daten.zeilen.length} von ${daten.gesamt}. Bitte die Auswahl enger stellen.`;
    if (zuHause) {
      const alter = daten.fernmodus && Number.isFinite(Number(daten.fernmodus.sekundenAlt)) ? Math.round(Number(daten.fernmodus.sekundenAlt) / 60) : null;
      text += ` · Kopie vom Stand: die letzten ${daten.spiegel ? daten.spiegel.tage : 7} Tage, höchstens ${daten.spiegel ? daten.spiegel.hoechstens : 1500} Einträge`
        + (alter === null ? ' · Alter der Kopie unbekannt' : ` · Stand vor ${alter} ${alter === 1 ? 'Minute' : 'Minuten'}`)
        + (daten.abgeschnitten ? ' · es gibt am Stand mehr Einträge als hier gezeigt' : '');
    }
    const b = daten.bestand || {};
    if (b.anzahl) text += ` · insgesamt aufbewahrt: ${b.anzahl} (seit ${tagText(b.aeltesteMs)})`;
    stand.className = 'kc-kp-stand'; stand.textContent = text;
    const alt = daten.alt || {};
    if (alt.anzahl > 0) {
      altBox.hidden = false;
      altBox.innerHTML = `<strong>${alt.anzahl} ${alt.anzahl === 1 ? 'Eintrag ist' : 'Einträge sind'} älter als ${alt.tage} Tage</strong> (ältester vom ${esc(tagText(alt.aeltesteMs))}). `
        + (zuHause ? 'Löschen geht nur am Stand-PC.' : 'Es wird nichts von selbst gelöscht. <button type="button" id="kpAltLoeschen" class="danger" data-confirm-handler="1">Ältere als ' + alt.tage + ' Tage löschen …</button>');
    } else altBox.hidden = true;
  }

  async function altLoeschen() {
    const alt = (daten && daten.alt) || {};
    if (!(alt.anzahl > 0) || fern()) return;
    // Regel 10: Auswirkung nennen, ausdrücklich bestätigen lassen, danach prüfen und protokollieren.
    if (!global.confirm(`Wirklich löschen??\n\n${alt.anzahl} Einträge des Kassenprotokolls, die älter als ${alt.tage} Tage sind (ältester vom ${tagText(alt.aeltesteMs)}), werden endgültig gelöscht.\n\nDas lässt sich nicht rückgängig machen. Wer sie behalten will: vorher den Zeitraum auswählen und „Als Tabelle speichern“.`)) return;
    try {
      const a = await fetch(`${DIENST}/kassenprotokoll/alt-loeschen`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bestaetigt: true }), signal: AbortSignal.timeout(8000) });
      const d = await a.json().catch(() => ({}));
      meldung = a.ok && d.ok === true && d.rest === 0 ? `✓ ${d.geloescht} alte Einträge gelöscht.` : '⚠ Nicht gelöscht – der Dienst am Stand-PC hat nicht bestätigt.';
    } catch (e) { meldung = '⚠ Nicht gelöscht – der Dienst am Stand-PC antwortet nicht.'; }
    laden();
  }

  function speichernAlsTabelle() {
    if (!gezeigt.length) { meldung = 'Nichts zu speichern – die Auswahl ist leer.'; return zeichnen(); }
    const feld = (t) => `"${String(t == null ? '' : t).replace(/"/g, '""')}"`;
    const zeilen = [['Zeit', 'Kasse', 'Bediener', 'Art', 'Ereignis', 'Meldung', 'Anzahl'].map(feld).join(';')]
      .concat(gezeigt.map((z) => [zeit(z[1]), z[2], z[3], (ARTEN[z[4]] || ARTEN.I)[1], EREIGNISSE[z[5]] || z[5], z[6], z[7]].map(feld).join(';')));
    const blob = new Blob(['\ufeff' + zeilen.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `kassenprotokoll-${el('kpVon').value || 'alle'}-bis-${el('kpBis').value || 'alle'}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    meldung = `✓ ${gezeigt.length} Einträge als Tabelle gespeichert.`; zeichnen();
  }

  function start() {
    const ansicht = document.querySelector('[data-view-panel="kassenprotokoll"]');
    if (!ansicht) return;
    const s = document.createElement('style');
    s.textContent = '[data-view-panel="kassenprotokoll"] table{width:100%;border-collapse:collapse}'
      + '[data-view-panel="kassenprotokoll"] td,[data-view-panel="kassenprotokoll"] th{text-align:left;padding:6px 10px;border-bottom:1px solid #e2e8f0;vertical-align:top}'
      + '.kc-kp-W td{background:#fffbeb}.kc-kp-F td{background:#fef2f2}.kc-kp-leer{color:#64748b}'
      + '.kc-kp-warn{padding:10px 12px;border-radius:10px;background:#fef3c7;color:#92400e;font-weight:700;margin:10px 0}'
      + '.kc-kp-stand{margin:10px 0;color:#334155;font-weight:700}'
      + '#kpAlt{padding:10px 12px;border-radius:10px;background:#fee2e2;color:#7f1d1d;margin:10px 0}#kpAlt button{margin-left:8px}'
      + '#kpMeldung{margin:8px 0;font-weight:700}';
    document.head.appendChild(s);
    el('kpVon').value = heute(); el('kpBis').value = heute();
    auswahl('kpArt', Object.keys(ARTEN), 'Alle Arten', (k) => ARTEN[k][1]);
    auswahl('kpEreignis', Object.keys(EREIGNISSE), 'Alle Ereignisse', (k) => EREIGNISSE[k]);
    ['kpVon', 'kpBis', 'kpKasse', 'kpBediener', 'kpArt', 'kpEreignis'].forEach((id) => el(id).addEventListener('change', () => { meldung = ''; laden(); }));
    let tipp = null;
    el('kpSuche').addEventListener('input', () => { clearTimeout(tipp); tipp = setTimeout(() => { meldung = ''; laden(); }, 400); });
    el('kpAktualisieren').addEventListener('click', () => { meldung = ''; laden(); });
    el('kpHeute').addEventListener('click', () => { el('kpVon').value = heute(); el('kpBis').value = heute(); meldung = ''; laden(); });
    el('kpSpeichern').addEventListener('click', speichernAlsTabelle);
    ansicht.addEventListener('click', (ev) => { if (ev.target.closest('#kpAltLoeschen')) altLoeschen(); });
    document.addEventListener('click', (ev) => { if (ev.target.closest('button.nav[data-view="kassenprotokoll"]')) { meldung = ''; setTimeout(laden, 50); } });
    zeichnen();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(start, 0)); else setTimeout(start, 0);

  global.KCKassenprotokollManager = { version: VERSION, laden, ereignisse: () => ({ ...EREIGNISSE }) };
})(window);
