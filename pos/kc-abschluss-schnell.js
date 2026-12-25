// KC-KASSE-ABSCHLUSS-QR (29.11.2026, Wunsch Hansi: „Der Ablauf scheint mir zu kompliziert zu sein. Erst lange drücken, viele
// Funktionen. Besser einen QR-Code, der genau nur den Tagesabschluss aufmacht. Dort dann anklicken, was man machen will: zählen,
// wiegen, nur Scheine eingeben – oder Abschluss beim Kassenwart.“ – „Ja bauen, eine Karte für alle … alles bedienerfreundlich,
// logisch teilweise ausgegraut wenn nicht relevant, alles ordentlich untereinander, übersichtlich.“)
//
// Die Abschluss-Karte CMD-TAGESABSCHLUSS (eine Karte für alle Kassen, liegt in der Geldkassette) öffnet an der Kasse direkt den
// Tagesabschluss – in einer schlichten Ansicht: Soll-Betrag, vier große Knöpfe (Zählen · Wiegen · Nur Scheine · Beim Kassenwart),
// Notiz, „✅ Abschließen“. Die Kennzahlen und der X-Bericht stehen hinter „📊 Einzelheiten“.
//
// KEIN Parallel-Core: Es ist derselbe Tagesabschluss-Dialog (#closingDialog), dieselbe Zählung (KCClosingCountUI) und derselbe
// Abschluss (createClosing → KCLOSE1, stilles Sichern über den Mini-PC). Diese Datei ordnet nur die Ansicht anders an und
// erklärt die Schritte. Der bisherige Weg (Kassenfunktionen mit PIN, MEHR) bleibt unverändert.
// Weg: Kasse → Kassen-Companion (auf dem Tablet, Sende-Warteschlange mit Wiederholung) → PC-Manager auf dem Mini-PC. In die Datenbank
// geht erst das fertige Soll/Ist-Ergebnis vom PC-Manager, nachdem der Kassenwart gezählt hat (kc-tagesabschluss-zentrale.js).
// Regel 11: „Übergeben“ steht erst da, wenn der Companion die Übernahme bestätigt hat (meldeAbschluss).
// 29.11.2026 Hansi „Ja, einfach, aber den großen Abschluss auch drin lassen, alles mit Einklappbereichen“: Standard = Soll, Notiz,
// „✅ Abschließen“ (zählt der Kassenwart); einklappbar „🔢 Selbst zählen“ und „📊 Einzelheiten“ (Kennzahlen, X-Bericht).
(function (global) {
  'use strict';
  const doc = global.document;
  const $ = (id) => doc.getElementById(id);
  const CODE = /^CMD[^A-Z0-9]?TAGESABSCHLUSS$/i;            // „-“ kommt bei falschem Scanner-Layout als „ß“ o. Ä. an
  const GEMELDET_KEY = 'kc_closings_gemeldet_v1';            // von meldeAbschluss (app.js) geführt
  const ARTEN = {
    count: ['🔢', 'Zählen', 'Scheine und Münzen zählen'],
    weigh: ['⚖', 'Wiegen', 'Scheine zählen, Münzen wiegen'],
    notes: ['💶', 'Nur Scheine', 'Münzen und Rollen zählt der Kassenwart'],
    defer: ['👜', 'Beim Kassenwart', 'Hier nichts zählen – alles in die Kassette'],
  };
  const geld = (n) => { try { return global.money(n); } catch (e) { return (Math.round(Number(n || 0) * 100) / 100).toFixed(2).replace('.', ',') + ' €'; } };
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[z]));
  let an = false, nochmalOk = false, alteTexte = null, wachTimer = 0;

  function stil() {
    if ($('kcAbschlussSchnellStil')) return;
    const s = doc.createElement('style'); s.id = 'kcAbschlussSchnellStil';
    s.textContent = `
#closingDialog.kc-schnell .closing-card{display:flex;flex-direction:column;gap:12px;max-width:760px}
#closingDialog.kc-schnell .closing-card>*{margin-top:0;margin-bottom:0}
#closingDialog.kc-schnell .closing-card>.admin-home-head{display:none}
#closingDialog.kc-schnell #kcSchnellKopf{order:0}
#closingDialog.kc-schnell #closingOpeningHint{order:1}
#closingDialog.kc-schnell #kcSchnellLage{order:2}
#closingDialog.kc-schnell #kcSchnellZaehlen{order:3}
#closingDialog.kc-schnell .closing-count-section{order:4}
#closingDialog.kc-schnell #kcSchnellEinzel{order:5}
#closingDialog.kc-schnell .closing-kpis,#closingDialog.kc-schnell #closingDetails{order:6}
#closingDialog.kc-schnell .closing-card>label{order:7}
#closingDialog.kc-schnell .closing-card>.kc-aktion{order:8}
#closingDialog.kc-schnell #kcSchnellSperre{order:9}
#closingDialog.kc-schnell #kcSchnellFertig{order:10}
#closingDialog.kc-schnell #closingPayload,#closingDialog.kc-schnell #closingQrCanvas,#closingDialog.kc-schnell .closing-card>.kc-notweg-knoepfe{order:11}
#closingDialog.kc-schnell:not(.kc-zaehlen) .closing-count-section{display:none}
#closingDialog.kc-schnell .kc-klapp{display:flex;justify-content:space-between;align-items:center;width:100%;min-height:52px;padding:10px 14px;border-radius:12px;
  border:2px solid #c7ced6;background:#f8fafc;color:#0b315d;font-size:1.05rem;font-weight:700;text-align:left}
#closingDialog.kc-schnell .kc-klapp small{display:block;font-weight:500;font-size:.82rem;color:#475467}
#closingDialog.kc-schnell .kc-klapp b{font-size:1.2rem}
#closingDialog.kc-schnell.kc-fertig .kc-klapp,#closingDialog.kc-schnell.kc-fertig .closing-kpis,#closingDialog.kc-schnell.kc-fertig #closingDetails{display:none}
#closingDialog.kc-schnell:not(.kc-einzel) .closing-kpis,#closingDialog.kc-schnell:not(.kc-einzel) #closingDetails{display:none}
#closingDialog.kc-schnell:not(.kc-notweg) #closingPayload,#closingDialog.kc-schnell:not(.kc-notweg) #closingQrCanvas,
#closingDialog.kc-schnell:not(.kc-notweg) .closing-card>.kc-notweg-knoepfe{display:none}
#kcSchnellKopf{display:flex;align-items:flex-start;gap:12px;border-bottom:2px solid #d4dae0;padding-bottom:10px}
#kcSchnellKopf h2{margin:0;font-size:1.5rem;color:#0b315d}
#kcSchnellKopf .kc-schnell-wer{color:#475467;font-size:.95rem;margin-top:2px}
#kcSchnellKopf .kc-schnell-soll{margin-left:auto;text-align:right}
#kcSchnellKopf .kc-schnell-soll span{display:block;color:#667085;font-size:.8rem}
#kcSchnellKopf .kc-schnell-soll strong{display:block;font-size:1.7rem;color:#0b315d;white-space:nowrap}
#kcSchnellKopf .kc-schnell-zu{min-width:44px;min-height:44px;font-size:1.4rem;border-radius:10px}
#kcSchnellLage:empty{display:none}
#kcSchnellLage p{margin:0 0 6px;padding:10px 12px;border-radius:10px;font-weight:600}
#kcSchnellLage .rot{background:#fdecec;color:#8a1c1c;border:1px solid #f1b5b5}
#kcSchnellLage .gelb{background:#fff7e0;color:#7a5200;border:1px solid #f0d58a}
#closingDialog.kc-schnell .closing-count-head h3{margin:0;font-size:1.15rem}
#closingDialog.kc-schnell .closing-count-head p{display:none}
#closingDialog.kc-schnell .closing-count-mode{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:8px 0 10px}
#closingDialog.kc-schnell .closing-count-mode button{display:flex;flex-direction:column;align-items:flex-start;text-align:left;gap:2px;
  min-height:76px;padding:10px 14px;border-radius:12px;border:2px solid #c7ced6;background:#fff;font-size:1.08rem;font-weight:700;color:#0b315d}
#closingDialog.kc-schnell .closing-count-mode button small{font-size:.82rem;font-weight:500;color:#475467}
#closingDialog.kc-schnell .closing-count-mode button.active{border-color:#0b6b3a;background:#e8f5ee;box-shadow:0 0 0 2px #0b6b3a inset}
#closingDialog.kc-schnell .closing-count-mode button.active::after{content:"✓ gewählt";font-size:.78rem;color:#0b6b3a;font-weight:700}
#closingDialog.kc-schnell .closing-count-mode button[data-closing-count-mode="count"]{order:1}
#closingDialog.kc-schnell .closing-count-mode button[data-closing-count-mode="weigh"]{order:2}
#closingDialog.kc-schnell .closing-count-mode button[data-closing-count-mode="notes"]{order:3}
#closingDialog.kc-schnell .closing-count-mode button[data-closing-count-mode="defer"]{order:4}
#closingDialog.kc-schnell .kc-schnell-nichts{padding:12px;border-radius:10px;background:#f2f4f7;color:#667085;border:1px dashed #c7ced6}
#closingDialog.kc-schnell .closing-card>.kc-aktion{display:flex;gap:10px;justify-content:space-between}
#closingDialog.kc-schnell #createClosingCode{flex:1;min-height:58px;font-size:1.25rem}
#closingDialog.kc-schnell #createClosingCode:disabled{opacity:.45;cursor:not-allowed}
#kcSchnellFertig{padding:14px;border-radius:12px;background:#e8f5ee;border:2px solid #0b6b3a;color:#0b3d22}
#kcSchnellFertig h3{margin:0 0 6px;font-size:1.25rem}
#kcSchnellFertig p{margin:4px 0}
#kcSchnellFertig .kc-schnell-weg.wartet{color:#7a5200}
#kcSchnellFertig .dialog-actions{margin-top:10px}
#closingDialog.kc-schnell.kc-fertig .closing-count-section,#closingDialog.kc-schnell.kc-fertig .closing-card>label,
#closingDialog.kc-schnell.kc-fertig .closing-card>.kc-aktion,#closingDialog.kc-schnell.kc-fertig #kcSchnellLage{display:none}
@media(max-width:700px){#closingDialog.kc-schnell .closing-count-mode{grid-template-columns:1fr}#kcSchnellKopf{flex-wrap:wrap}}
#closingDialog:not(.kc-schnell) #kcSchnellKopf,#closingDialog:not(.kc-schnell) #kcSchnellLage,#closingDialog:not(.kc-schnell) #kcSchnellFertig,
#closingDialog:not(.kc-schnell) #kcSchnellEinzel,#closingDialog:not(.kc-schnell) #kcSchnellZaehlen,#closingDialog:not(.kc-schnell) .kc-schnell-nichts,#closingDialog:not(.kc-schnell) .closing-count-mode small{display:none}`;
    doc.head.appendChild(s);
  }

  const dialog = () => $('closingDialog');
  const karte = () => dialog()?.querySelector('.closing-card');
  const kasse = () => { try { return state.master; } catch (e) { return {}; } };              // eslint-disable-line no-undef
  const offenerBon = () => { try { return Array.isArray(state.cart) && state.cart.length > 0; } catch (e) { return false; } }; // eslint-disable-line no-undef
  const sollBetrag = () => { try { return closingSnapshot().expectedCash; } catch (e) { return null; } };                      // eslint-disable-line no-undef
  const heuteSchon = () => { try { return global.KCAbschlussSicherung?.letzterAbschlussHeute?.() || null; } catch (e) { return null; } };
  const modus = () => global.KCClosingCountUI?.mode || 'defer';

  function teileAnlegen() {
    const k = karte(); if (!k) return false;
    const leisten = k.querySelectorAll(':scope > .dialog-actions');      // [0] Abbrechen/Abschließen · [1] Code kopieren/Datei/Drucken (Notweg)
    leisten[0]?.classList.add('kc-aktion'); leisten[1]?.classList.add('kc-notweg-knoepfe');
    if (!$('kcSchnellKopf')) {
      k.insertAdjacentHTML('afterbegin', `<div id="kcSchnellKopf"><div><h2>🔒 Tagesabschluss</h2><div class="kc-schnell-wer" id="kcSchnellWer"></div></div>
        <div class="kc-schnell-soll"><span>Soll in der Kasse</span><strong id="kcSchnellSoll">–</strong></div>
        <button type="button" class="kc-schnell-zu" id="kcSchnellZu" aria-label="Schließen" title="Schließen">×</button></div>
        <div id="kcSchnellLage" aria-live="polite"></div>`);
      $('kcSchnellZu').onclick = () => dialog()?.close();
    }
    if (!$('kcSchnellEinzel')) {
      k.insertAdjacentHTML('beforeend', `<button type="button" id="kcSchnellZaehlen" class="kc-klapp" aria-expanded="false"></button>
        <button type="button" id="kcSchnellEinzel" class="kc-klapp" aria-expanded="false"></button><div id="kcSchnellFertig" hidden></div>`);
      // Einklappbereich 1: selbst zählen (freiwillig). Zugeklappt = „Beim Kassenwart“ (am Stand wird nichts gezählt).
      $('kcSchnellZaehlen').onclick = () => { const d = dialog(), auf = d.classList.toggle('kc-zaehlen');
        if (!auf) global.KCClosingCountUI?.setMode?.('defer');
        klappTexte(); lage(); };
      // Einklappbereich 2: der große Abschluss – alle Kennzahlen und der X-Bericht
      $('kcSchnellEinzel').onclick = () => { dialog().classList.toggle('kc-einzel'); klappTexte(); };
    }
    return true;
  }

  // Knöpfe der Zählart: in der schlichten Ansicht mit Erklärzeile und „Beim Kassenwart“ statt „Später im Money Butler“
  function klappTexte() {
    const d = dialog(), z = $('kcSchnellZaehlen'), e = $('kcSchnellEinzel'); if (!d || !z || !e) return;
    const zAuf = d.classList.contains('kc-zaehlen'), eAuf = d.classList.contains('kc-einzel');
    z.innerHTML = `<span>🔢 Selbst zählen <small>freiwillig – Zählen, Wiegen oder nur Scheine. Sonst zählt der Kassenwart.</small></span><b>${zAuf ? '▾' : '▸'}</b>`;
    e.innerHTML = `<span>📊 Einzelheiten <small>alle Kennzahlen und der X-Bericht von heute</small></span><b>${eAuf ? '▾' : '▸'}</b>`;
    z.setAttribute('aria-expanded', String(zAuf)); e.setAttribute('aria-expanded', String(eAuf));
  }
  function knoepfeBeschriften(schnell) {
    doc.querySelectorAll('#closingDialog [data-closing-count-mode]').forEach((b) => {
      const art = b.dataset.closingCountMode, a = ARTEN[art]; if (!a) return;
      if (schnell) {
        alteTexte = alteTexte || {}; if (!(art in alteTexte)) alteTexte[art] = b.innerHTML;
        b.innerHTML = `<span>${a[0]} ${esc(a[1])}</span><small>${esc(a[2])}</small>`;
      } else if (alteTexte && art in alteTexte) b.innerHTML = alteTexte[art];
    });
    const h3 = doc.querySelector('#closingDialog .closing-count-head h3');
    if (h3) { if (schnell) { h3.dataset.kcAlt = h3.dataset.kcAlt || h3.textContent; h3.textContent = 'Wie willst du abschließen?'; } else if (h3.dataset.kcAlt) { h3.textContent = h3.dataset.kcAlt; delete h3.dataset.kcAlt; } }
    if (!schnell) alteTexte = null;
    const knopf = $('createClosingCode');
    if (knopf) { if (schnell) { knopf.dataset.kcAlt = knopf.dataset.kcAlt || knopf.textContent; } else if (knopf.dataset.kcAlt) { knopf.textContent = knopf.dataset.kcAlt; delete knopf.dataset.kcAlt; knopf.disabled = false; knopf.removeAttribute('title'); } }
  }

  // Lage prüfen: offener Bon (gesperrt), heute schon abgeschlossen (nochmal bestätigen), Zählart ohne Eingabe (ausgegraut)
  function lage() {
    if (!an) return;
    const box = $('kcSchnellLage'), knopf = $('createClosingCode'); if (!box || !knopf) return;
    const z = [], m = modus(); let sperre = '';
    if (offenerBon()) { sperre = 'Erst den offenen Bon abschließen oder leeren.'; z.push(`<p class="rot">🧾 Es ist noch ein Bon offen. ${sperre}</p>`); }
    const schon = heuteSchon();
    if (schon && !nochmalOk) z.push(`<p class="gelb">ℹ️ Diese Kasse wurde heute schon um ${esc(new Date(schon.createdAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }))} Uhr abgeschlossen. Ein zweiter Abschluss ist möglich – der Kassenwart sieht dann beide.</p>`);
    let betrag = null; try { betrag = global.KCClosingCountUI?.read?.().total; } catch (e) { betrag = null; }
    if (!sperre && m !== 'defer' && !(Number(betrag) > 0)) sperre = m === 'notes' ? 'Bitte die Scheine eintragen – oder „Beim Kassenwart“ wählen.' : 'Bitte den Bestand eintragen – oder „Beim Kassenwart“ wählen.';
    box.innerHTML = z.join('');
    knopf.disabled = !!sperre;
    if (sperre) knopf.title = sperre; else knopf.removeAttribute('title');
    knopf.textContent = schon && !nochmalOk ? '✅ Trotzdem nochmal abschließen' : '✅ Abschließen';
    let hinweis = $('kcSchnellSperre');
    if (!hinweis) { knopf.closest('.dialog-actions')?.insertAdjacentHTML('afterend', '<p id="kcSchnellSperre" class="hinweis" style="margin:0;color:#8a1c1c"></p>'); hinweis = $('kcSchnellSperre'); }
    if (hinweis) { hinweis.textContent = sperre && !offenerBon() ? sperre : ''; hinweis.hidden = !hinweis.textContent; }
    // „Beim Kassenwart“: kein Eingabefeld nötig – sichtbar erklärt statt leerer Fläche
    const feld = $('closingCountInputs');
    if (feld && m === 'defer' && !feld.querySelector('.kc-schnell-nichts')) feld.innerHTML = '<div class="kc-schnell-nichts">👜 Hier wird nichts gezählt. Das Geld kommt in die Geldkassette, der Kassenwart zählt es im Money Butler.</div>';
  }

  function kopfFuellen() {
    const m = kasse() || {}, soll = sollBetrag();
    const tag = new Date().toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
    if ($('kcSchnellWer')) $('kcSchnellWer').textContent = `${m.registerName || m.registerId || 'Kasse'} · ${tag} · Abschluss durch ${m.operatorName || 'Team'}`;
    if ($('kcSchnellSoll')) $('kcSchnellSoll').textContent = soll === null || soll === undefined ? 'unbekannt' : geld(soll);
  }

  function oeffnen() {
    if (typeof global.openClosingDialog !== 'function' || !dialog()) {
      try { global.showMessage('Tagesabschluss', '!', 'Der Tagesabschluss ist auf dieser Kasse gerade nicht verfügbar. Bitte über die Kassenfunktionen öffnen.'); } catch (e) { /* nichts */ }
      return false;
    }
    stil(); doc.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* nichts */ } });
    global.openClosingDialog();                         // derselbe Abschluss wie immer (füllt Kennzahlen, Zählart „defer“, öffnet)
    const d = dialog(); if (!teileAnlegen()) return false;
    an = true; nochmalOk = false;
    d.classList.add('kc-schnell'); d.classList.remove('kc-einzel', 'kc-zaehlen', 'kc-notweg', 'kc-fertig');
    $('kcSchnellFertig').hidden = true;
    const notiz = $('closingNote'); if (notiz && !notiz.value) notiz.placeholder = 'Notiz (freiwillig), z. B. „Kassette an Kassenwart übergeben“';
    knoepfeBeschriften(true); kopfFuellen(); klappTexte();
    global.KCClosingCountUI?.setMode?.('defer');       // Vorauswahl „Beim Kassenwart“ (Antwort Hansi F3)
    lage();
    clearInterval(wachTimer); wachTimer = setInterval(() => { if (!d.open) { clearInterval(wachTimer); return; } lage(); }, 1500);
    try { global.setSystemHint?.('Tagesabschluss geöffnet'); } catch (e) { /* nichts */ }
    return true;
  }

  // Nach „✅ Abschließen“: createClosing (app.js) hat den Abschluss gebaut und still gesichert. Hier nur die klare Rückmeldung.
  function nachAbschluss() {
    if (!an) return;
    const code = $('closingPayload')?.value; if (!code) { lage(); return; }   // Abschluss kam nicht zustande (Meldung steht schon da)
    const id = heuteSchon()?.closingId || '';                 // der eben gebaute Abschluss (neuester von heute)
    const m = modus(), a = ARTEN[m] || ARTEN.defer, d = dialog(), box = $('kcSchnellFertig');
    d.classList.add('kc-fertig'); box.hidden = false;
    box.innerHTML = `<h3>✅ Tagesabschluss gespeichert</h3>
      <p>Art: <b>${a[0]} ${esc(a[1])}</b>${m === 'defer' ? ' – das Geld bitte in die Geldkassette, der Kassenwart zählt.' : m === 'notes' ? ' – Münzen und Rollen zählt der Kassenwart.' : '.'}</p>
      <p class="kc-schnell-weg wartet" id="kcSchnellWeg">⏳ Wird an den PC-Manager (Mini-PC) übergeben …</p>
      <div class="dialog-actions"><button type="button" id="kcSchnellNotweg">📄 Notweg: Abschluss-Code / Zettel</button><button type="button" class="primary-action" id="kcSchnellOk">Fertig</button></div>`;
    $('kcSchnellOk').onclick = () => dialog()?.close();
    $('kcSchnellNotweg').onclick = () => { d.classList.toggle('kc-notweg'); };
    // Regel 11: erst „Übergeben“, wenn meldeAbschluss den Abschluss als gemeldet eingetragen hat
    let versuche = 0;
    const pruefe = () => {
      const weg = $('kcSchnellWeg'); if (!weg || !d.open) return;
      // KC-UEBUNGS-ABSCHLUSS-BLEIBT-HIER (r183): ein Übungs-Abschluss wird nicht übergeben – also auch nicht darauf warten
      if (global.kcUebungsAbschluss?.(heuteSchon() || {})) { weg.className = 'kc-schnell-weg'; weg.textContent = '🎓 Übung – geht nicht an den PC-Manager.'; return; }
      let gemeldet = []; try { gemeldet = JSON.parse(localStorage.getItem(GEMELDET_KEY) || '[]'); } catch (e) { gemeldet = []; }
      if (id && gemeldet.includes(id)) { weg.className = 'kc-schnell-weg'; weg.textContent = '✅ Übergeben – geht automatisch an den PC-Manager auf dem Mini-PC.'; return; }
      if (++versuche < 10) { setTimeout(pruefe, 800); return; }
      weg.textContent = '⏳ Gerade keine Verbindung zum PC-Manager. Der Abschluss bleibt sicher auf dieser Kasse und geht von selbst raus, sobald die Verbindung wieder da ist.';
      d.classList.add('kc-notweg');
    };
    setTimeout(pruefe, 600);
  }

  function ende() {
    if (!an) return;
    an = false; clearInterval(wachTimer);
    const d = dialog(); d?.classList.remove('kc-schnell', 'kc-einzel', 'kc-zaehlen', 'kc-notweg', 'kc-fertig');
    knoepfeBeschriften(false);
    const h = $('kcSchnellSperre'); if (h) h.hidden = true;
  }

  function einrichten() {
    const d = dialog(); if (!d || d.dataset.kcSchnell) return;
    d.dataset.kcSchnell = '1';
    d.addEventListener('close', ende);
    // nach createClosing (dessen onclick ist zuerst registriert) – nur in der schlichten Ansicht
    $('createClosingCode')?.addEventListener('click', () => { if (an) { nochmalOk = true; setTimeout(nachAbschluss, 50); } });
    d.addEventListener('click', (e) => { if (an && e.target.closest?.('[data-closing-count-mode]')) setTimeout(lage, 30); });
    d.addEventListener('input', () => { if (an) lage(); });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', einrichten); else einrichten();

  // KC-KASSE-ABSCHLUSS-PRUEFUNG (12.12.2026): nach „Trotzdem abschließen“ entsteht der Abschluss erst nach der Rückfrage –
  // app.js meldet ihn dann hier, damit die schlichte Ansicht ihre Erfolgsmeldung zeigt (1.0.1).
  global.KCAbschlussSchnell = { istCode: (c) => CODE.test(String(c || '').trim()), oeffnen, CODE: 'CMD-TAGESABSCHLUSS', fertigMelden: () => nachAbschluss() };
})(typeof window !== 'undefined' ? window : globalThis);
