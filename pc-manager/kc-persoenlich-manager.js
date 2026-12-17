// KC-KASSE-PERSOENLICH-MANAGER (17.12.2026, Betreiber): persönliche Einstellungen der Bediener im PC-Manager.
// Platz: Einstellungen, unter „Bediener-QR-Codes“ – dort werden die Bediener ohnehin gepflegt.
//   • zeigt je Bediener, was er sich gemerkt hat (wann, von welcher Kasse),
//   • Anlegen/Ändern mit denselben Schaltern wie an der Kasse (MEHR → Einstellungen), Löschen,
//   • „Für alle übernehmen“ (mit Rückfrage).
// Gespeichert wird im Manager-Dienst des Stand-PCs (Tabelle operator_prefs); von dort gehen die Einstellungen
// mit den Stammdaten an alle Kassen. Die neueste Änderung gilt. Nur am Stand-PC – im Fernmodus zu Hause wird
// nichts geladen und nichts gesendet.
// Regel 11: Antwortet der Dienst nicht, steht „Stand unbekannt“ – es werden keine alten Werte als aktuell gezeigt.
(function (global) {
  'use strict';
  const VERSION = '1.0.0';
  const DIENST = 'http://127.0.0.1:47392';
  const AN_AUS = [['an', 'An'], ['aus', 'Aus']];
  // Dieselben Schalter und Werte wie an der Kasse (pos/kc-persoenlich.js + kc-bedienung-farbig.js).
  // tests/persoenlich-manager.test.cjs vergleicht diese Liste mit der echten Kasse – weicht sie ab, schlägt der Test fehl.
  const SCHALTER = [
    { id: 'ton', name: 'Kassenton', hilfe: 'Ton nach jedem Verkauf', wahl: AN_AUS, standard: 'an' },
    { id: 'spalten', name: 'Artikel nebeneinander', hilfe: 'Mehr nebeneinander: kleinere Tasten', wahl: [['3', '3'], ['4', '4'], ['auto', 'Automatisch']], standard: '3' },
    { id: 'ansicht', name: 'Ansicht', hilfe: '', wahl: [['normal', 'Normal'], ['schmal', 'Schmal'], ['links', 'Linkshändig']], standard: 'normal' },
    { id: 'kopf', name: 'Kopfzeile', hilfe: 'Klein: nur Lämpchen, Leiste und Ausgang', wahl: [['klein', 'Klein'], ['ganz', 'Immer ganz']], standard: 'ganz' },
    { id: 'menge', name: 'Mengenfenster', hilfe: 'Fenster für die Stückzahl', wahl: AN_AUS, standard: 'an' },
    { id: 'haken', name: 'Grüner Haken nach dem Verkauf', hilfe: '', wahl: AN_AUS, standard: 'an' },
    { id: 'erinnerung', name: 'Erinnerung „Verkauf abschließen“', hilfe: '', wahl: AN_AUS, standard: 'an' },
    { id: 'erinnerungZeit', name: 'Erinnerung nach', hilfe: 'Sekunden ohne Tippen', wahl: [['15', '15 s'], ['20', '20 s'], ['30', '30 s'], ['45', '45 s'], ['60', '60 s'], ['90', '90 s']], standard: '30' },
    { id: 'fertig', name: 'Zum Fertigmachen', hilfe: 'Nach dem Bezahlen die Artikel zeigen', wahl: AN_AUS, standard: 'an' },
    { id: 'fertigGross', name: 'Großes Fenster nach BAR', hilfe: '', wahl: AN_AUS, standard: 'aus' },
    { id: 'fertigKlein', name: 'Kleines Fenster über dem Warenkorb', hilfe: '', wahl: AN_AUS, standard: 'an' }
  ];

  const el = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const zeit = (iso) => { const t = new Date(iso); return isNaN(t) ? '–' : t.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); };
  const fern = () => { try { return global.KCFernmodus?.modus?.() === 'fern'; } catch (e) { return false; } };

  let bekannt = null;      // null = Stand unbekannt (Regel 11), sonst {bedienerId: {prefs, updatedAt, registerId}}
  let fehlerText = '';
  let offen = null;        // {id, name, werte} – gerade in Bearbeitung
  let meldung = '';

  function bediener() {
    let profile = [];
    try { profile = global.normalizeManagerOperatorProfiles() || []; } catch (e) { profile = []; }
    const liste = profile.filter((p) => p && String(p.id).toLowerCase() !== 'team' && p.name !== 'Team')
      .map((p) => ({ id: String(p.id).toLowerCase(), name: p.name, inListe: true }));
    // Was der Dienst kennt, aber nicht (mehr) in der Bedienerliste steht: zeigen, damit es gelöscht werden kann.
    Object.keys(bekannt || {}).forEach((id) => {
      if (liste.some((b) => b.id === id) || id === 'team') return;
      if (Object.keys((bekannt[id] || {}).prefs || {}).length) liste.push({ id, name: id, inListe: false });
    });
    return liste;
  }
  const gemerkt = (id) => { const e = bekannt && bekannt[id]; return e && e.prefs && Object.keys(e.prefs).length ? e : null; };
  function kurz(prefs) {
    return SCHALTER.filter((s) => prefs[s.id] !== undefined).map((s) => {
      const w = s.wahl.find(([wert]) => wert === String(prefs[s.id]));
      return `${s.name}: ${w ? w[1] : String(prefs[s.id])}`;
    }).join(' · ');
  }
  const vonWo = (r) => (r === 'PC-MANAGER' ? 'PC-Manager' : r ? String(r) : '–');

  async function laden() {
    if (fern()) { bekannt = null; fehlerText = 'fern'; return zeichnen(); }
    try {
      const a = await fetch(`${DIENST}/bediener-einstellungen/liste`, { cache: 'no-store', signal: AbortSignal.timeout(4000) });
      if (!a.ok) throw new Error(a.status === 404 ? 'alt' : String(a.status));
      const d = await a.json();
      if (!d || d.ok !== true || !d.bediener || typeof d.bediener !== 'object') throw new Error('antwort');
      bekannt = d.bediener; fehlerText = '';
    } catch (e) { bekannt = null; fehlerText = e && e.message === 'alt' ? 'alt' : 'aus'; }
    zeichnen();
  }
  async function senden(eintraege) {
    try {
      const a = await fetch(`${DIENST}/bediener-einstellungen/setzen`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eintraege }), signal: AbortSignal.timeout(6000) });
      const d = await a.json().catch(() => ({}));
      if (!a.ok || d.ok !== true || !d.bediener) return { ok: false };
      bekannt = d.bediener; fehlerText = '';
      return { ok: true, geaendert: d.geaendert || 0, abgelehnt: d.abgelehnt || [] };
    } catch (e) { return { ok: false }; }
  }

  function werteAus(prefs) {
    const w = {};
    SCHALTER.forEach((s) => { const v = prefs && prefs[s.id] !== undefined ? String(prefs[s.id]) : s.standard; w[s.id] = s.wahl.some(([x]) => x === v) ? v : s.standard; });
    return w;
  }
  function bearbeiten(id) {
    const b = bediener().find((x) => x.id === id); if (!b) return;
    const e = gemerkt(id);
    offen = { id, name: b.name, werte: werteAus(e ? e.prefs : null), neu: !e };
    meldung = ''; zeichnen();
  }
  async function speichern() {
    if (!offen) return;
    const b = offen, erg = await senden([{ operatorId: b.id, prefs: b.werte }]);
    if (!erg.ok || erg.abgelehnt.length) { meldung = `⚠ Nicht gespeichert – der Dienst am Stand-PC hat nicht bestätigt. Bitte noch einmal versuchen.`; return zeichnen(); }
    offen = null; meldung = `✓ Einstellungen für ${b.name} gespeichert. Die Kassen haben sie in etwa einer Minute.`; zeichnen();
  }
  async function loeschen(id) {
    const b = bediener().find((x) => x.id === id); if (!b) return;
    if (!global.confirm(`Persönliche Einstellungen von ${b.name} löschen?\n\nAn den Kassen gilt für ${b.name} dann wieder der Stand der jeweiligen Kasse.`)) return;
    const erg = await senden([{ operatorId: id, prefs: null }]);
    meldung = erg.ok && !erg.abgelehnt.length ? `✓ Einstellungen von ${b.name} gelöscht.` : '⚠ Nicht gelöscht – der Dienst am Stand-PC hat nicht bestätigt.';
    if (offen && offen.id === id) offen = null;
    zeichnen();
  }
  async function fuerAlle(id) {
    const quelle = bediener().find((x) => x.id === id), e = gemerkt(id); if (!quelle || !e) return;
    const ziele = bediener().filter((x) => x.inListe && x.id !== id);
    if (!ziele.length) return;
    const schon = ziele.filter((x) => gemerkt(x.id)).length;
    if (!global.confirm(`Einstellungen von ${quelle.name} für alle ${ziele.length} anderen Bediener übernehmen?\n\n`
      + (schon ? `Achtung: ${schon} davon haben sich schon eigene Einstellungen gemerkt – die werden überschrieben.\n\n` : '')
      + 'Jeder kann sich danach an der Kasse wieder eigene Einstellungen merken.')) return;
    const erg = await senden(ziele.map((x) => ({ operatorId: x.id, prefs: werteAus(e.prefs) })));
    meldung = erg.ok && !erg.abgelehnt.length ? `✓ Einstellungen von ${quelle.name} für ${erg.geaendert} Bediener übernommen.`
      : erg.ok ? `⚠ Nur für ${erg.geaendert} Bediener übernommen – ${erg.abgelehnt.length} nicht.` : '⚠ Nicht übernommen – der Dienst am Stand-PC hat nicht bestätigt.';
    zeichnen();
  }

  function stil() {
    if (el('kcPmStil')) return;
    const s = document.createElement('style'); s.id = 'kcPmStil';
    s.textContent = '#kcPersoenlichManager table{width:100%;border-collapse:collapse;margin-top:8px}'
      + '#kcPersoenlichManager th,#kcPersoenlichManager td{text-align:left;padding:8px 10px;border-bottom:1px solid #e2e8f0;vertical-align:top}'
      + '#kcPersoenlichManager .kc-pm-leer{color:#64748b}'
      + '#kcPersoenlichManager .kc-pm-knoepfe{display:flex;flex-wrap:wrap;gap:6px}'
      + '#kcPersoenlichManager button{border:1px solid #94a3b8;background:#fff;border-radius:8px;padding:6px 10px;cursor:pointer;font-weight:700}'
      + '#kcPersoenlichManager button.kc-pm-haupt{background:#047857;border-color:#047857;color:#fff}'
      + '#kcPersoenlichManager button.kc-pm-weg{border-color:#b91c1c;color:#b91c1c}'
      + '#kcPersoenlichManager .kc-pm-form{margin-top:12px;padding:12px;border:2px solid #10b981;border-radius:12px;background:#ecfdf5}'
      + '#kcPersoenlichManager .kc-pm-zeile{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid #d1fae5}'
      + '#kcPersoenlichManager .kc-pm-zeile small{display:block;color:#475569;font-weight:400}'
      + '#kcPersoenlichManager .kc-pm-wahl{display:flex;flex-wrap:wrap;gap:6px}'
      + '#kcPersoenlichManager .kc-pm-wahl button.aktiv{background:#15803d;border-color:#15803d;color:#fff}'
      + '#kcPersoenlichManager .kc-pm-meldung{margin-top:8px;font-weight:700}'
      + '#kcPersoenlichManager .kc-pm-warn{padding:10px 12px;border-radius:10px;background:#fef3c7;color:#92400e;font-weight:700}';
    document.head.appendChild(s);
  }
  function karte() {
    let k = el('kcPersoenlichManager');
    if (k) return k;
    const ansicht = document.querySelector('[data-view-panel="settings"]');
    if (!ansicht) return null;
    stil();
    k = document.createElement('article'); k.className = 'panel'; k.id = 'kcPersoenlichManager';
    const nach = ansicht.querySelector('.operator-qr-manager');
    if (nach && nach.parentNode === ansicht) ansicht.insertBefore(k, nach.nextSibling); else ansicht.appendChild(k);
    k.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-kc-pm]'); if (!b) return;
      ev.preventDefault();
      const tun = b.dataset.kcPm, id = b.dataset.kcId;
      if (tun === 'neu-laden') { meldung = ''; laden(); }
      else if (tun === 'aendern') bearbeiten(id);
      else if (tun === 'loeschen') loeschen(id);
      else if (tun === 'alle') fuerAlle(id);
      else if (tun === 'wert' && offen) { offen.werte[b.dataset.kcSchalter] = b.dataset.kcWert; zeichnen(); }
      else if (tun === 'speichern') speichern();
      else if (tun === 'abbrechen') { offen = null; zeichnen(); }
    });
    return k;
  }
  function zeichnen() {
    const k = karte(); if (!k) return;
    let html = '<h3>👤 Persönliche Einstellungen der Bediener</h3>'
      + '<p>Jeder Bediener kann sich an der Kasse unter MEHR → Einstellungen seine Einstellungen merken. Hier siehst du sie, kannst sie ändern oder für neue Bediener vorab anlegen. Die neueste Änderung gilt; an der Kasse greift sie beim nächsten Anwählen oder Einchecken.</p>';
    if (bekannt === null) {
      const grund = fehlerText === 'fern' ? 'Das geht nur am Stand-PC. Im Fernmodus zu Hause werden die persönlichen Einstellungen nicht geladen.'
        : fehlerText === 'alt' ? 'Der Dienst auf dem Stand-PC ist noch eine ältere Version und kennt die persönlichen Einstellungen nicht. Stand unbekannt.'
          : fehlerText ? 'Der Dienst auf dem Stand-PC antwortet nicht. Stand unbekannt – es werden keine alten Werte gezeigt.' : 'Wird geladen …';
      html += `<div class="kc-pm-warn" id="kcPmUnbekannt">${esc(grund)}</div>`
        + (fehlerText && fehlerText !== 'fern' ? '<div class="kc-pm-knoepfe" style="margin-top:8px"><button type="button" data-kc-pm="neu-laden">↻ Noch einmal versuchen</button></div>' : '');
    } else {
      const liste = bediener();
      html += '<table><thead><tr><th>Bediener</th><th>Gemerkt</th><th>Geändert</th><th>Von</th><th></th></tr></thead><tbody>'
        + (liste.length ? liste.map((b) => {
          const e = gemerkt(b.id);
          return `<tr data-kc-bediener="${esc(b.id)}"><td><strong>${esc(b.name)}</strong>${b.inListe ? '' : '<br><small>steht nicht mehr in der Bedienerliste</small>'}</td>`
            + `<td class="${e ? '' : 'kc-pm-leer'}">${e ? esc(kurz(e.prefs)) : 'noch nichts gemerkt'}</td>`
            + `<td>${e ? esc(zeit(e.updatedAt)) : '–'}</td><td>${e ? esc(vonWo(e.registerId)) : '–'}</td>`
            + '<td><div class="kc-pm-knoepfe">'
            + (b.inListe ? `<button type="button" data-kc-pm="aendern" data-kc-id="${esc(b.id)}">${e ? 'Ändern' : 'Anlegen'}</button>` : '')
            + (e && b.inListe ? `<button type="button" data-kc-pm="alle" data-kc-id="${esc(b.id)}">Für alle übernehmen</button>` : '')
            // data-confirm-handler: dieser Knopf fragt selbst nach (mit Namen und Auswirkung) - keine zweite, allgemeine Rückfrage.
            + (e ? `<button type="button" class="kc-pm-weg" data-confirm-handler="1" data-kc-pm="loeschen" data-kc-id="${esc(b.id)}">Löschen</button>` : '')
            + '</div></td></tr>';
        }).join('') : '<tr><td colspan="5" class="kc-pm-leer">Noch keine Bediener angelegt (oben unter „Bediener“).</td></tr>')
        + '</tbody></table>'
        + '<div class="kc-pm-knoepfe" style="margin-top:8px"><button type="button" data-kc-pm="neu-laden">↻ Aktualisieren</button></div>';
      if (offen) {
        html += `<div class="kc-pm-form" id="kcPmForm"><strong>${offen.neu ? 'Einstellungen anlegen für' : 'Einstellungen ändern für'} ${esc(offen.name)}</strong>`
          + SCHALTER.map((s) => `<div class="kc-pm-zeile" data-kc-schalter-zeile="${s.id}"><div>${esc(s.name)}${s.hilfe ? `<small>${esc(s.hilfe)}</small>` : ''}</div><div class="kc-pm-wahl">`
            + s.wahl.map(([w, t]) => `<button type="button" data-kc-pm="wert" data-kc-schalter="${s.id}" data-kc-wert="${esc(w)}" class="${offen.werte[s.id] === w ? 'aktiv' : ''}" aria-pressed="${offen.werte[s.id] === w}">${esc(t)}</button>`).join('')
            + '</div></div>').join('')
          + '<div class="kc-pm-knoepfe" style="margin-top:10px"><button type="button" class="kc-pm-haupt" data-kc-pm="speichern">💾 Speichern und an die Kassen senden</button><button type="button" data-kc-pm="abbrechen">Abbrechen</button></div></div>';
      }
    }
    if (meldung) html += `<div class="kc-pm-meldung" id="kcPmMeldung">${esc(meldung)}</div>`;
    k.innerHTML = html;
  }

  function start() {
    if (!karte()) return;
    zeichnen(); laden();
    // Beim Öffnen von „Einstellungen“ und nach „Einstellungen speichern“ (Bedienerliste kann sich geändert haben) frisch laden.
    document.addEventListener('click', (ev) => {
      if (ev.target.closest('button.nav[data-view="settings"], #saveSettings')) setTimeout(laden, 300);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(start, 0)); else setTimeout(start, 0);

  global.KCPersoenlichManager = { version: VERSION, laden, schalter: () => SCHALTER.map((s) => ({ id: s.id, name: s.name, wahl: s.wahl.map((w) => w.slice()), standard: s.standard })) };
})(window);
