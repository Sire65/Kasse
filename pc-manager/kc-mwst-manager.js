/* KC-MWST-PAKET (19.12.2026) – MwSt im PC-Manager, alles einstellbar:
   1. Steuersätze (normal / ermäßigt) einstellbar; das Steuerfeld im Artikelstamm bietet genau diese Sätze und 0 % an.
      Ein Artikel mit einem anderen, schon gespeicherten Satz behält ihn (wird als eigene Auswahl angezeigt, nie still geändert).
   2. Pfand-Abgleich: Pfand wird beim Verkauf mit dem Satz der Ware kassiert (Glühwein 19 %, Eintopf 7 %). Steht die Rückgabe
      auf einem anderen Satz (z. B. 0 %), wird zu viel MwSt abgeführt. Der Abgleich zeigt das und schlägt je Rückgabe-Artikel den
      Satz vor, mit dem dieses Pfand kassiert wird - übernommen wird nur auf Knopfdruck (Auswahl statt Freitext).
   3. Auswertungen: „Umsatz nach Steuersatz“ (Brutto, Netto, MwSt) für die gewählte Kasse, den Zeitraum und die Zahlart -
      gerechnet vom gemeinsamen MwSt-Kern wie Bon, X-/Z-Bericht und Finanzamt-Export. Tage nach deutscher Uhrzeit.
   Die MwSt-Darstellung auf dem Bon wird in der Bonvorlage gewählt (rVat) und an die Kassen gegeben. */
(function (global) {
  'use strict';
  const VERSION = '1.0.4';   // 1.0.4 (r176, KC-PCM-UMSATZ-ERKLAERT): Überschrift mit „i“-Erklärung
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const geld = (v) => Number(v || 0).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const lies = (f, d) => { try { const v = f(); return v === undefined ? d : v; } catch (e) { return d; } };
  /* global settings, articles, sales, saveAll, queueSync */
  const STANDARD = { normal: 19, ermaessigt: 7 };
  const gueltig = (v) => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) / 100 : null; };

  function saetze() {
    const s = lies(() => settings.mwstSaetze, null) || {};
    return { normal: gueltig(s.normal) ?? STANDARD.normal, ermaessigt: gueltig(s.ermaessigt) ?? STANDARD.ermaessigt };
  }
  const pct = (n) => `${String(n).replace('.', ',')} %`;

  // 1. Steuerfeld im Artikelstamm
  function steuerfeld(wert) {
    const sel = $('aTax'); if (!sel) return;
    const s = saetze(), vorhanden = gueltig(wert);
    const optionen = [[0, '0 % (nicht steuerbar / Pfand ohne Ware)'], [s.ermaessigt, `${pct(s.ermaessigt)} (ermäßigt)`], [s.normal, `${pct(s.normal)} (normal)`]];
    if (vorhanden !== null && !optionen.some((o) => o[0] === vorhanden)) optionen.push([vorhanden, `${pct(vorhanden)} (bisheriger Satz dieses Artikels)`]);
    // KC-KEIN-STILLES-19 (r137, dritte Prüfung Paket B): Ohne Satz stand hier der normale Satz (19 %) vorausgewählt - ein Artikel
    // ohne Satz wurde beim nächsten Speichern still zu 19 %. Jetzt „– bitte wählen –“; Speichern verlangt eine Wahl.
    // Vorhandener Satz - auch 0 % - bleibt, wie er ist.
    if (vorhanden === null) optionen.unshift(['', '– bitte wählen –']);
    sel.innerHTML = optionen.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('');
    sel.value = vorhanden !== null ? String(vorhanden) : '';
  }

  // 2. Pfand-Abgleich
  function pfandLage() {
    const liste = lies(() => articles, []) || [];
    const betrag = (x) => Math.round(Math.abs(Number(x || 0)) * 100);
    // Satz, mit dem ein Pfand-Betrag beim Verkauf kassiert wird: Satz der Ware, an der das Pfandteil hängt
    const ausgabe = new Map();   // centBetrag -> Map(satz -> anzahl Artikel)
    liste.filter((a) => a && a.active !== false && a.category !== 'Pfand').forEach((a) => (Array.isArray(a.depositComponents) ? a.depositComponents : []).forEach((d) => {
      const c = betrag(d?.price), s = gueltig(a.taxRate); if (!c || s === null) return;
      const m = ausgabe.get(c) || new Map(); m.set(s, (m.get(s) || 0) + 1); ausgabe.set(c, m);
    }));
    const rueckgaben = liste.filter((a) => a && a.category === 'Pfand' && Number(a.price) < 0);
    return rueckgaben.map((a) => {
      // Vorschlag: Satz, mit dem Pfand dieses Betrags (oder eines Teilbetrags, z. B. Glas + Zange) am häufigsten kassiert wird
      const kandidaten = [...ausgabe.entries()].filter(([c]) => c === betrag(a.price) || betrag(a.price) % c === 0);
      const summe = new Map(); kandidaten.forEach(([, m]) => m.forEach((n, s) => summe.set(s, (summe.get(s) || 0) + n)));
      const sortiert = [...summe.entries()].sort((x, y) => y[1] - x[1]);
      const vorschlag = sortiert.length ? sortiert[0][0] : null, eindeutig = sortiert.length === 1;
      const ist = gueltig(a.taxRate);
      return { a, ist, vorschlag, eindeutig, saetze: sortiert.map((x) => x[0]), abweichend: vorschlag !== null && ist !== vorschlag };
    });
  }
  function artikelSpeichern(a) {
    try { if (typeof queueSync === 'function') queueSync('article', 'upsert', a); } catch (e) { console.warn('MwSt: Abgleich', e); }
  }
  function zeichneEinstellungen() {
    const ziel = $('rVat')?.closest('label'); if (!ziel) return;
    let box = $('kcMwstEinstellungen');
    if (!box) { box = document.createElement('div'); box.id = 'kcMwstEinstellungen'; box.className = 'kc-mwst-box'; ziel.insertAdjacentElement('afterend', box); }
    const s = saetze(), lage = pfandLage(), abw = lage.filter((x) => x.abweichend);
    box.innerHTML = `<h3>MwSt</h3>
      <p class="kc-mwst-hinweis">Die Darstellung auf dem Bon wählen Sie oben bei „MwSt-Darstellung“. Sie gilt für alle Kassen und lässt sich an jeder Kasse unter „Mehr → Einstellungen“ ändern.</p>
      <div class="kc-mwst-saetze"><label>Normaler Steuersatz<input id="kcMwstNormal" type="number" min="0" max="100" step="0.1" value="${s.normal}"></label>
      <label>Ermäßigter Steuersatz<input id="kcMwstErm" type="number" min="0" max="100" step="0.1" value="${s.ermaessigt}"></label>
      <button type="button" id="kcMwstSpeichern">Steuersätze speichern</button></div>
      <p class="kc-mwst-hinweis">Ändern Sie hier einen Satz, bleiben vorhandene Artikel unverändert; ein Knopf bietet danach an, die Artikel mit dem alten Satz umzustellen.</p>
      <div id="kcMwstUmstellen"></div>
      <h4>Pfand-Rückgabe</h4>
      ${lage.length ? `<table class="kc-mwst-tab"><thead><tr><th>Rückgabe-Artikel</th><th>Betrag</th><th>Steuersatz jetzt</th><th>Pfand wird kassiert mit</th></tr></thead><tbody>${lage.map((x) => `<tr class="${x.abweichend ? 'abw' : ''}"><td>${esc(x.a.name)}</td><td>${geld(x.a.price)}</td><td>${x.ist === null ? '<b>ohne Satz</b>' : pct(x.ist)}</td><td>${x.vorschlag === null ? 'kein Artikel mit diesem Pfand gefunden' : x.saetze.map(pct).join(' und ') + (x.eindeutig ? '' : ' (verschieden – Vorschlag: häufigster)')}</td></tr>`).join('')}</tbody></table>
      ${abw.length ? `<p class="kc-mwst-warn">${abw.length} Rückgabe-Artikel ${abw.length === 1 ? 'hat' : 'haben'} einen anderen Steuersatz als das kassierte Pfand. Dann wird bei jeder Rückgabe zu viel oder zu wenig MwSt abgeführt. Bitte mit dem Steuerberater abstimmen.</p><button type="button" id="kcMwstPfandAngleichen">Vorschlag übernehmen (${abw.length})</button>` : '<p class="kc-mwst-ok">Rückgabe und Ausgabe haben denselben Steuersatz.</p>'}` : '<p>Keine Rückgabe-Artikel (Warengruppe „Pfand“ mit Minus-Preis) vorhanden.</p>'}`;
    $('kcMwstSpeichern').onclick = () => {
      const n = gueltig($('kcMwstNormal').value), e = gueltig($('kcMwstErm').value);
      if (n === null || e === null) { alert('Bitte Steuersätze zwischen 0 und 100 eingeben.'); return; }
      const alt = saetze();
      try { settings.mwstSaetze = { normal: n, ermaessigt: e }; if (typeof saveAll === 'function') saveAll(); } catch (err) { console.warn('MwSt speichern', err); }
      const umstellen = [[alt.normal, n], [alt.ermaessigt, e]].filter(([a, b]) => a !== b).map(([a, b]) => ({ von: a, nach: b, anzahl: (lies(() => articles, []) || []).filter((x) => gueltig(x.taxRate) === a).length })).filter((u) => u.anzahl);
      zeichneEinstellungen();
      $('kcMwstUmstellen').innerHTML = umstellen.map((u, i) => `<button type="button" data-kc-umstellen="${i}">${u.anzahl} Artikel von ${pct(u.von)} auf ${pct(u.nach)} umstellen</button>`).join(' ');
      $('kcMwstUmstellen').querySelectorAll('[data-kc-umstellen]').forEach((b) => { b.onclick = () => {
        const u = umstellen[Number(b.dataset.kcUmstellen)];
        if (!confirm(`${u.anzahl} Artikel von ${pct(u.von)} auf ${pct(u.nach)} umstellen? Bereits verkaufte Bons behalten ihren Satz.`)) return;
        articles.filter((x) => gueltig(x.taxRate) === u.von).forEach((x) => { x.taxRate = u.nach; artikelSpeichern(x); });
        if (typeof saveAll === 'function') saveAll(); b.remove(); zeichneEinstellungen();
      }; });
    };
    const ang = $('kcMwstPfandAngleichen');
    if (ang) ang.onclick = () => {
      const liste = pfandLage().filter((x) => x.abweichend);
      if (!confirm(`Steuersatz bei ${liste.length} Rückgabe-Artikel(n) übernehmen?\n\n${liste.map((x) => `${x.a.name}: ${x.ist === null ? 'ohne' : pct(x.ist)} → ${pct(x.vorschlag)}`).join('\n')}`)) return;
      liste.forEach((x) => { x.a.taxRate = x.vorschlag; artikelSpeichern(x.a); });
      if (typeof saveAll === 'function') saveAll(); zeichneEinstellungen();
    };
  }

  // 3. Auswertung „Umsatz nach Steuersatz“
  const tagLokal = (t) => { const d = new Date(t); return Number.isFinite(d.getTime()) ? d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }) : String(t || '').slice(0, 10); };
  function zeichneAuswertung() {
    const kopf = document.querySelector('[data-view-panel="reports"] .report-actions'); if (!kopf) return;
    let box = $('kcMwstAuswertung');
    if (!box) { box = document.createElement('div'); box.id = 'kcMwstAuswertung'; box.className = 'kc-mwst-box'; kopf.insertAdjacentElement('beforebegin', box); }
    const K = global.KCMwstCore;
    if (!K) { box.innerHTML = '<h3>🧮 Umsatz nach Steuersatz</h3><p class="kc-mwst-warn">MwSt-Rechenkern nicht geladen – bitte den PC-Manager neu laden.</p>'; return; }
    // 1.0.2 (r142, G11e): der Bediener-Filter der Auswertung galt hier nicht - die Steuersumme passte nicht zu den übrigen Zahlen.
    // Gleiche Regel wie die Sonderbuchungen: Teil des Namens, Groß/klein egal.
    const rid = $('rRegister')?.value || '', von = $('rFrom')?.value || '', bis = $('rTo')?.value || '', zahl = $('rPayment')?.value || '', bediener = String($('rOperator')?.value || '').trim().toLowerCase();
    const bons = (lies(() => sales, []) || []).filter((t) => !t.training && (!rid || t.registerId === rid) && (!von || tagLokal(t.time) >= von) && (!bis || tagLokal(t.time) <= bis) && (!zahl || String(t.method || t.payment || '').startsWith(zahl)) && (!bediener || String(t.operator || '').toLowerCase().includes(bediener)));
    const m = K.bons(bons);
    // 1.0.3 (r142, Nachprüfung G): die aktiven Filter stehen sichtbar über der Tabelle (sonst hielt man eine gefilterte Summe
    // leicht für den ganzen Umsatz).
    const wahl = (id) => { const s = $(id); return s && s.value ? (s.options?.[s.selectedIndex]?.text || s.value) : ''; };
    const filter = [rid && `Kasse ${wahl('rRegister')}`, (von || bis) && `Zeitraum ${von || '…'} bis ${bis || '…'}`, zahl && `Zahlart ${wahl('rPayment')}`, bediener && `Bediener enthält „${$('rOperator').value.trim()}“`].filter(Boolean);
    box.innerHTML = `<h3>🧮 Umsatz nach Steuersatz (Brutto, Netto, MwSt)<button type="button" class="kc-umsatz-i" data-umsatz-i="steuer" aria-label="Erklärung: Umsatz nach Steuersatz – was ist enthalten?" title="Was ist enthalten?">i</button></h3>
      <p class="kc-mwst-filter" id="kcMwstFilter">${filter.length ? `<b>Aktive Filter:</b> ${filter.map(esc).join(' · ')}` : 'Keine Filter: alle Kassen, ganzer Zeitraum, alle Zahlarten, alle Bediener.'}</p>
      <table class="kc-mwst-tab"><thead><tr><th>Steuersatz</th><th>Brutto</th><th>Netto</th><th>MwSt</th></tr></thead><tbody>
      ${m.saetze.map((x) => `<tr><td>${pct(x.satz)}</td><td>${geld(x.brutto)}</td><td>${geld(x.netto)}</td><td>${geld(x.steuer)}</td></tr>`).join('') || '<tr><td colspan="4">Keine Umsätze im gewählten Zeitraum.</td></tr>'}
      ${m.ohneSteuersatz ? `<tr class="abw"><td>ohne Steuersatz-Angabe</td><td>${geld(m.ohneSteuersatz)}</td><td colspan="2">nicht zuordenbar (alte Bons oder Artikel ohne Satz)</td></tr>` : ''}
      </tbody><tfoot><tr><th>Summe</th><th>${geld(m.brutto)}</th><th>${geld(m.netto)}</th><th>${geld(m.steuer)}</th></tr></tfoot></table>
      <p class="kc-mwst-hinweis">${m.bons} Bons · ohne Übung, Personal und Helfer (kein Entgelt) · Stornos und Rabatte mindern · Gutschein-Einlösung ist Zahlung, kein Umsatz · Tage nach deutscher Uhrzeit · Kasse, Zeitraum, Zahlart und Bediener werden berücksichtigt · der Filter „Warengruppe“ gilt hier nicht (MwSt wird je Bon gerechnet).</p>`;
  }
  function stil() {
    if ($('kcMwstStil')) return;
    const st = document.createElement('style'); st.id = 'kcMwstStil';
    st.textContent = '.kc-mwst-box{border:1px solid #cbd5e1;border-radius:12px;padding:12px 14px;margin:12px 0;background:#fff}.kc-mwst-box h3{margin:0 0 8px}.kc-mwst-box h4{margin:12px 0 6px}'
      + '.kc-mwst-saetze{display:flex;flex-wrap:wrap;gap:10px;align-items:end}.kc-mwst-saetze input{width:7em}.kc-mwst-tab{width:100%;border-collapse:collapse}.kc-mwst-tab th,.kc-mwst-tab td{padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right}'
      + '.kc-mwst-tab th:first-child,.kc-mwst-tab td:first-child{text-align:left}.kc-mwst-tab tr.abw td{background:#fef3c7}.kc-mwst-hinweis{font-size:.85em;color:#475569}.kc-mwst-warn{color:#92400e;background:#fef3c7;padding:6px 8px;border-radius:8px}.kc-mwst-ok{color:#166534}';
    document.head.appendChild(st);
  }
  function einhaengen() {
    stil();
    const alt = global.renderReport;
    if (typeof alt === 'function' && !alt.__kcMwst) { const neu = function () { const r = alt.apply(this, arguments); try { zeichneAuswertung(); } catch (e) { console.warn('MwSt-Auswertung', e); } return r; }; neu.__kcMwst = true; global.renderReport = neu; }
    const alt2 = global.loadReceipt;
    if (typeof alt2 === 'function' && !alt2.__kcMwst) { const neu2 = function () { const r = alt2.apply(this, arguments); try { zeichneEinstellungen(); } catch (e) { console.warn('MwSt-Einstellungen', e); } return r; }; neu2.__kcMwst = true; global.loadReceipt = neu2; }
    try { zeichneEinstellungen(); zeichneAuswertung(); } catch (e) { console.warn('MwSt', e); }
    // 1.0.3 (r142, Nachprüfung G): app.js bindet seine eigene renderReport-Funktion direkt an die Filter (nicht window.renderReport),
    // deshalb hängt sich die Auswertung selbst an alle Filter - auch an den Bediener (Tippen) und an „Anzeigen“.
    const neu = () => { try { zeichneAuswertung(); } catch (e) { /* egal */ } };
    ['rRegister', 'rFrom', 'rTo', 'rPayment', 'rGroup', 'rDataType'].forEach((id) => $(id)?.addEventListener('change', neu));
    $('rOperator')?.addEventListener('input', neu); $('rOperator')?.addEventListener('change', neu);
    $('applyReport')?.addEventListener('click', neu);
  }
  global.KCMwstManager = { VERSION, saetze, steuerfeld, pfandLage, zeichneEinstellungen, zeichneAuswertung, tagLokal };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', einhaengen); else einhaengen();
  global.KCReleaseManifest?.register?.('mwstManager', VERSION);
})(window);
