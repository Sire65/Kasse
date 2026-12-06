// KC-KASSE-ABSCHLUSS-MARKTTAG (06.12.2026, Wunsch Hansi: An Kasse 3 ging der Tagesabschluss am Markttag nicht – er wurde
// am nächsten Tag zu Hause nachgeholt und hätte dann das heutige Datum bekommen. „Ja, bau das mit der Markttag-Auswahl ein.“)
//
// Wird ein Abschluss an einem späteren Tag gemacht als die Verkäufe, die er abschließt (am nächsten Morgen, zu Hause oder
// nach Mitternacht), fragt der Tagesabschluss: „Für welchen Markttag?“ – zwei Knöpfe zum Antippen, nichts zum Eintippen.
// Vorgewählt ist der Tag des letzten Verkaufs. Liegen alle Verkäufe auf heute (der Normalfall), erscheint nichts und der
// Abschluss bekommt wie bisher das heutige Datum.
//
// KEIN Parallel-Core: derselbe Tagesabschluss-Dialog (#closingDialog), derselbe createClosing (KCLOSE1). app.js fragt hier nur
// nach dem gewählten Geschäftstag (gewaehlterTag). Fehlt diese Datei, bleibt alles wie bisher (heutiges Datum).
// Regel 11: Gewählt werden kann nur der Tag der Verkäufe oder heute – nie ein Tag in der Zukunft, nie ein freies Datum.
(function (global) {
  'use strict';
  const doc = global.document;
  const $ = (id) => doc.getElementById(id);
  let angebot = null;      // {heute, letzter, erster} – nur wenn die Verkäufe vor heute liegen
  let gewaehlt = null;

  const heuteTag = () => { try { return global.localBusinessDate(); } catch (e) { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; } };
  const tagVon = (zeit) => { const d = new Date(zeit); if (!zeit || Number.isNaN(d.getTime())) return null; try { return global.localBusinessDate(d); } catch (e) { return null; } };
  const gestern = (heute) => { const [y, m, d] = heute.split('-').map(Number); return tagVon(new Date(y, m - 1, d - 1, 12).toISOString()); };
  function lesbar(tag, heute) {
    const [y, m, d] = String(tag).split('-').map(Number);
    const text = new Date(y, m - 1, d).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
    if (tag === heute) return 'Heute · ' + text;
    if (tag === gestern(heute)) return 'Gestern · ' + text;
    return text;
  }

  function stil() {
    if ($('kcMarkttagStil')) return;
    const s = doc.createElement('style'); s.id = 'kcMarkttagStil';
    s.textContent = `
#kcMarkttag{padding:12px 14px;border-radius:12px;background:#fff7e0;border:2px solid #f0d58a;color:#4a3300}
#kcMarkttag h3{margin:0 0 4px;font-size:1.15rem;color:#0b315d}
#kcMarkttag p{margin:0 0 8px;font-size:.92rem}
#kcMarkttag .kc-markttag-wahl{display:grid;grid-template-columns:1fr 1fr;gap:10px}
#kcMarkttag .kc-markttag-wahl button{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-height:64px;padding:10px 14px;border-radius:12px;
  border:2px solid #c7ced6;background:#fff;color:#0b315d;font-size:1.05rem;font-weight:700;text-align:left}
#kcMarkttag .kc-markttag-wahl button small{font-size:.8rem;font-weight:500;color:#475467}
#kcMarkttag .kc-markttag-wahl button.active{border-color:#0b6b3a;background:#e8f5ee;box-shadow:0 0 0 2px #0b6b3a inset}
#kcMarkttag .kc-markttag-wahl button.active::after{content:"✓ gewählt";font-size:.78rem;color:#0b6b3a;font-weight:700}
#closingDialog.kc-fertig #kcMarkttag{display:none}
@media(max-width:700px){#kcMarkttag .kc-markttag-wahl{grid-template-columns:1fr}}`;
    doc.head.appendChild(s);
  }

  function sektion() {
    let box = $('kcMarkttag'); if (box) return box;
    const karte = $('closingDialog')?.querySelector('.closing-card'); if (!karte) return null;
    stil();
    box = doc.createElement('section'); box.id = 'kcMarkttag'; box.hidden = true; box.setAttribute('aria-live', 'polite');
    const nach = $('closingOpeningHint');
    if (nach && nach.parentNode === karte) nach.insertAdjacentElement('afterend', box); else karte.insertAdjacentElement('afterbegin', box);
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest?.('button[data-markttag]'); if (!b || !angebot) return;
      if (b.dataset.markttag === angebot.letzter || b.dataset.markttag === angebot.heute) { gewaehlt = b.dataset.markttag; zeichnen(); }
    });
    return box;
  }

  function zeichnen() {
    const box = sektion(); if (!box) return;
    if (!angebot) { box.hidden = true; box.innerHTML = ''; return; }
    const { heute, letzter, erster } = angebot;
    const zeitraum = erster && erster !== letzter ? `vom ${lesbar(erster, heute).replace(/^(Gestern|Heute) · /, '')} bis ${lesbar(letzter, heute).replace(/^(Gestern|Heute) · /, '')}` : `vom ${lesbar(letzter, heute).replace(/^(Gestern|Heute) · /, '')}`;
    const knopf = (tag, zeile) => `<button type="button" data-markttag="${tag}" class="${tag === gewaehlt ? 'active' : ''}"><span>${lesbar(tag, heute)}</span><small>${zeile}</small></button>`;
    box.innerHTML = `<h3>📅 Für welchen Markttag?</h3>
      <p>Die Verkäufe in diesem Abschluss sind ${zeitraum}. Der Abschluss wird erst heute gemacht.</p>
      <div class="kc-markttag-wahl" role="group" aria-label="Markttag des Abschlusses">
        ${knopf(letzter, 'Tag der Verkäufe – nachgeholter Abschluss')}${knopf(heute, 'Abschluss zählt für heute')}
      </div>`;
    box.hidden = false;
  }

  // Aufgerufen von openClosingDialog (app.js) mit dem Abschluss-Stand (closingSnapshot)
  function vorbereiten(snapshot) {
    const heute = heuteTag();
    const tage = (Array.isArray(snapshot?.tx) ? snapshot.tx : []).map((t) => tagVon(t?.time)).filter((t) => t && t <= heute).sort();
    const letzter = tage[tage.length - 1] || null;
    angebot = letzter && letzter < heute ? { heute, letzter, erster: tage[0] } : null;
    gewaehlt = angebot ? angebot.letzter : heute;
    zeichnen();
  }

  // Aufgerufen von createClosing (app.js): nur ein angebotener Tag gilt, sonst heute
  function gewaehlterTag() {
    const heute = heuteTag();
    if (!angebot || angebot.heute !== heute) return heute;      // Dialog über Mitternacht offen: neu entscheiden lassen wäre besser, heute ist sicher
    return gewaehlt === angebot.letzter ? angebot.letzter : heute;
  }

  global.KCAbschlussMarkttag = { vorbereiten, gewaehlterTag, angebot: () => (angebot ? { ...angebot, gewaehlt } : null) };
})(typeof window !== 'undefined' ? window : globalThis);
