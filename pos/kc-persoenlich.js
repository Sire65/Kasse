// KC-KASSE-PERSOENLICH (17.12.2026, Betreiber): persoenliche Einstellungen je Bedienung.
//
// WUNSCH: Jede Bedienung stellt sich die Kasse einmal so ein, wie sie es mag (Ton, Kachelgroesse,
// Ansicht ...), tippt unter MEHR -> Einstellungen auf "So fuer mich merken" - und findet das an
// JEDER Kasse wieder. Die Kasse gibt die Einstellungen ueber den vorhandenen Meldeweg weiter; von
// dort kommen sie mit den Stammdaten auf alle Kassen (state.master.operatorPrefs).
//
// UEBERNEHMEN:
//   - Bedienung waehlt ihren Namen per Taste  -> Frage "Moechtest du deine persoenlichen
//     Einstellungen uebernehmen?"
//   - Bedienung kommt ueber Stechuhr/Ausweis  -> ohne Frage, mit Meldung in der Kopfzeile.
//   - Danach Team oder jemand ohne eigene Einstellungen -> der Stand der Kasse von vorher kommt
//     zurueck. So bleibt keine Kasse "verstellt" stehen.
//
// KEIN ZWEITER SPEICHER fuer die Einstellungen selbst: gelesen und gesetzt wird ueber die Zeilen
// von MEHR -> Einstellungen (kc-bedienung-farbig.js), also ueber das jeweils zustaendige Modul.
// Hier liegt nur, WAS sich eine Bedienung gemerkt hat, und was noch zu senden ist.
(function (global) {
  'use strict';
  const VERSION = '1.0.0';
  const KEY = 'kc_persoenlich_v1';
  // Was persoenlich ist. Bewusst NICHT dabei: Akku-Warnung und Oberflaeche (Sache des Geraets),
  // Preise, Artikel und alle verdeckten Einstellungen.
  const PERSOENLICH = ['ton', 'spalten', 'ansicht', 'kopf', 'menge', 'haken', 'erinnerung', 'erinnerungZeit', 'fertig', 'fertigGross', 'fertigKlein'];

  const sicher = (fn, sonst) => { try { return fn(); } catch (e) { return sonst; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  function hinweis(text, art) { sicher(() => global.setSystemHint(text, art)); }

  function lade() {
    const d = sicher(() => JSON.parse(localStorage.getItem(KEY) || '{}'), {}) || {};
    return {standard: d.standard && typeof d.standard === 'object' ? d.standard : null,
      aktiv: typeof d.aktiv === 'string' ? d.aktiv : null,
      lokal: d.lokal && typeof d.lokal === 'object' ? d.lokal : {},
      offen: d.offen && typeof d.offen === 'object' ? d.offen : {}};
  }
  function sichere(d) { sicher(() => localStorage.setItem(KEY, JSON.stringify(d))); }

  // ---- Einstellungen lesen und setzen (ueber die Zeilen von MEHR -> Einstellungen) -------------
  function zeilen() {
    const alle = sicher(() => global.KCBedienungFarbig.einstellZeilen(), []) || [];
    return PERSOENLICH.map(id => alle.find(z => z.id === id)).filter(z => z && sicher(() => z.da(), false));
  }
  function lesen() {
    const p = {};
    zeilen().forEach(z => { const w = sicher(() => z.ist(), null); if (w !== null && w !== undefined && w !== '') p[z.id] = String(w); });
    return p;
  }
  // Setzt nur, was diese Kasse kennt und anbietet - ein unbekannter Wert wird uebergangen.
  function anwenden(prefs) {
    let n = 0;
    zeilen().forEach(z => {
      const soll = prefs ? prefs[z.id] : undefined;
      if (soll === undefined || soll === null) return;
      const erlaubt = (sicher(() => z.wahl(), []) || []).some(([w]) => String(w) === String(soll));
      if (!erlaubt || String(sicher(() => z.ist(), '')) === String(soll)) return;
      sicher(() => z.setze(String(soll))); n++;
    });
    return n;
  }
  function gleich(prefs) {
    const ist = lesen();
    return zeilen().every(z => prefs[z.id] === undefined || String(prefs[z.id]) === String(ist[z.id]));
  }

  // ---- Wer bedient gerade? ----------------------------------------------------------------------
  function profile() { return sicher(() => global.normalizeOperatorProfiles(), []) || []; }
  function istTeam(p) { return !p || String(p.id || '').toLowerCase() === 'team' || p.name === 'Team'; }
  function aktuell() {
    const name = sicher(() => state.master.operatorName, '');
    return profile().find(p => p.name === name) || null;
  }
  const kennung = p => String((p && p.id) || '').toLowerCase();

  // Neuester Stand fuer eine Bedienung: eigener (hier gemerkt) oder vom Manager verteilt.
  function gemerkt(opId) {
    if (!opId) return null;
    const hier = lade().lokal[opId];
    const fern = sicher(() => state.master.operatorPrefs[opId], null);
    let bester = null;
    [hier, fern].forEach(e => {
      if (!e || typeof e !== 'object' || !e.prefs || typeof e.prefs !== 'object') return;
      if (!bester || String(e.updatedAt || '') > String(bester.updatedAt || '')) bester = e;
    });
    if (!bester || !Object.keys(bester.prefs).length) return null;   // leer = zurueckgesetzt
    return bester;
  }

  // ---- Senden: ueber den Meldeweg, mit Nachsenden ---------------------------------------------
  let sendetGerade = false;
  async function senden() {
    if (sendetGerade) return;
    const melden = global.KCMeldeweg && global.KCMeldeweg.ueberCompanion;
    if (typeof melden !== 'function') return;
    // Erst senden, wenn der Dienst am Stand-PC die Meldung kennt - er zeigt das, indem er die Liste
    // (auch leer) mit den Stammdaten schickt. Ein aelterer Dienst wuerde die Meldung endgueltig
    // abweisen; so bleibt sie hier liegen, bis er aktualisiert ist.
    const kennt = sicher(() => state.master.operatorPrefs, null);
    if (!kennt || typeof kennt !== 'object') return;
    sendetGerade = true;
    try {
      for (const [opId, paket] of Object.entries(lade().offen)) {
        const ok = await melden('operator_prefs', paket);
        if (ok !== true) continue;
        const d = lade();
        // Nur streichen, wenn inzwischen nichts Neueres zum Senden bereitliegt.
        if (d.offen[opId] && d.offen[opId].updatedAt === paket.updatedAt) { delete d.offen[opId]; sichere(d); }
      }
    } catch (e) { /* beim naechsten Takt erneut */ }
    sendetGerade = false;
    zeichnen();
  }
  function vormerken(opId, prefs) {
    const d = lade(), jetzt = new Date().toISOString();
    d.lokal[opId] = {prefs: prefs || {}, updatedAt: jetzt};
    d.offen[opId] = {operatorId: opId, prefs: prefs, updatedAt: jetzt, registerId: String(sicher(() => state.master.registerId, '') || '')};
    return d;
  }

  // ---- Die drei Handgriffe der Bedienung ----------------------------------------------------------
  function merken() {
    const p = aktuell();
    if (istTeam(p)) return hinweis('Bitte zuerst den eigenen Namen als Bediener wählen', 'warn');
    const opId = kennung(p), d = vormerken(opId, lesen());
    d.aktiv = opId; sichere(d);
    hinweis(`Einstellungen für ${p.name} gemerkt – gelten auf jeder Kasse`);
    senden(); zeichnen();
  }
  function meineLaden() {
    const p = aktuell(), e = gemerkt(kennung(p));
    if (istTeam(p) || !e) return;
    uebernehmen(p, e);
  }
  function loeschen() {
    const p = aktuell();
    if (istTeam(p)) return;
    const opId = kennung(p), d = vormerken(opId, null);
    if (d.aktiv === opId) { if (d.standard) anwenden(d.standard); d.aktiv = null; }
    sichere(d);
    hinweis(`Persönliche Einstellungen von ${p.name} gelöscht`, 'warn');
    senden(); neuZeichnenLassen();
  }

  function uebernehmen(p, e) {
    const d = lade();
    if (!d.aktiv) d.standard = lesen();   // Stand der Kasse merken, bevor er ueberschrieben wird
    d.aktiv = kennung(p); sichere(d);
    anwenden(e.prefs);
    hinweis(`Persönliche Einstellungen von ${p.name} geladen`);
    neuZeichnenLassen();
  }
  function zurueckZumStandard() {
    const d = lade();
    if (!d.aktiv) return;
    const n = d.standard ? anwenden(d.standard) : 0;
    d.aktiv = null; sichere(d);
    if (n) hinweis('Einstellungen der Kasse wieder wie vorher');
    neuZeichnenLassen();
  }

  // ---- Frage beim Anwaehlen per Taste -------------------------------------------------------------
  function frage(p, e) {
    let dlg = document.getElementById('kcPersoenlichFrage');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'kcPersoenlichFrage';
      dlg.innerHTML = '<form method="dialog" class="dialog-card"><h2 id="kcPersoenlichFrageTitel"></h2>'
        + '<p>Möchtest du deine persönlichen Einstellungen übernehmen?</p>'
        + '<div class="dialog-actions"><button value="nein" formnovalidate>Nein, so lassen</button>'
        + '<button value="ja" id="kcPersoenlichJa" class="primary-action">Ja, übernehmen</button></div></form>';
      document.body.appendChild(dlg);
    }
    dlg.querySelector('#kcPersoenlichFrageTitel').textContent = `Hallo ${p.name}!`;
    dlg.onclose = () => {
      if (dlg.returnValue !== 'ja') return;
      // Nur, wenn inzwischen nicht schon wieder jemand anderes bedient.
      if (kennung(aktuell()) === kennung(p)) uebernehmen(p, e);
    };
    dlg.returnValue = '';
    sicher(() => dlg.showModal());
  }

  // Einzige Stelle, an der die Kasse einen Bedienerwechsel meldet (confirmOperator in app.js).
  // quelle: "button" = per Taste gewaehlt, "qr" = Ausweis oder Stechuhr.
  function bedienerGewechselt(p, quelle) {
    const d = lade();
    if (!d.aktiv) { d.standard = lesen(); sichere(d); }
    const e = istTeam(p) ? null : gemerkt(kennung(p));
    if (!e) return zurueckZumStandard();
    if (gleich(e.prefs)) { d.aktiv = kennung(p); sichere(d); return; }
    if (quelle === 'qr') return uebernehmen(p, e);
    frage(p, e);
  }

  // ---- Kasten unter MEHR -> Einstellungen ---------------------------------------------------------
  function stil() {
    if (document.getElementById('kcPersoenlichStil')) return;
    const s = document.createElement('style');
    s.id = 'kcPersoenlichStil';
    s.textContent = '#kcPersoenlich{margin:0 0 8px;padding:10px 12px;border-radius:12px;background:#ecfdf5;border:2px solid #10b981;color:#064e3b;font:700 15px/1.35 Arial,sans-serif}'
      + '#kcPersoenlich h3{margin:0 0 4px;font:900 17px/1.2 Arial,sans-serif}'
      + '#kcPersoenlich p{margin:0 0 6px}'
      + '#kcPersoenlich .kc-ps-stand{font-weight:400}'
      + '#kcPersoenlich .kc-ps-knoepfe{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}'
      + '#kcPersoenlich .kc-ps-knoepfe button{min-height:48px;padding:8px 14px;border-radius:10px;border:2px solid #047857;background:#fff;color:#064e3b;font:900 16px/1.1 Arial,sans-serif}'
      + '#kcPersoenlich .kc-ps-knoepfe button.kc-ps-haupt{background:#047857;color:#fff}'
      + '#kcPersoenlich .kc-ps-knoepfe button.kc-ps-weg{border-color:#b91c1c;color:#b91c1c}';
    document.head.appendChild(s);
  }
  function zeit(iso) {
    const t = new Date(iso);
    return isNaN(t) ? '' : t.toLocaleString('de-DE', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});
  }
  function zeichnen() {
    const feld = document.getElementById('kcMehrEinst');
    if (!feld) return;
    stil();
    let k = document.getElementById('kcPersoenlich');
    if (!k) {
      k = document.createElement('div'); k.id = 'kcPersoenlich';
      feld.insertBefore(k, feld.firstChild);
      k.addEventListener('click', ev => {
        const b = ev.target.closest('button[data-kc-ps]');
        if (!b) return;
        ev.preventDefault();
        ({merken, laden: meineLaden, loeschen})[b.dataset.kcPs]();
      });
    }
    const p = aktuell();
    let html;
    if (istTeam(p)) {
      html = '<h3>👤 Persönliche Einstellungen</h3>'
        + '<p class="kc-ps-stand">Wähle zuerst deinen Namen als Bediener. Dann kannst du dir deine Einstellungen merken lassen – sie kommen auf jede Kasse mit.</p>';
    } else {
      const opId = kennung(p), e = gemerkt(opId), wartet = !!lade().offen[opId];
      let stand;
      if (!e) stand = 'Noch nichts gemerkt. Stelle unten alles so ein, wie du es magst, und tippe dann auf „So für mich merken“.';
      else if (gleich(e.prefs)) stand = `Gemerkt am ${zeit(e.updatedAt)}. Die Kasse ist gerade so eingestellt.`;
      else stand = `Gemerkt am ${zeit(e.updatedAt)}. Unten ist gerade etwas anders eingestellt.`;
      if (wartet) stand += ' Wird an die anderen Kassen gesendet, sobald die Verbindung da ist.';
      html = `<h3>👤 Persönliche Einstellungen von ${esc(p.name)}</h3><p class="kc-ps-stand" id="kcPersoenlichStand">${esc(stand)}</p>`
        + '<div class="kc-ps-knoepfe"><button type="button" class="kc-ps-haupt" data-kc-ps="merken">💾 So für mich merken</button>'
        + (e && !gleich(e.prefs) ? '<button type="button" data-kc-ps="laden">↩ Meine laden</button>' : '')
        + (e ? '<button type="button" class="kc-ps-weg" data-kc-ps="loeschen">🗑 Löschen</button>' : '')
        + '</div>';
    }
    if (k.dataset.kcHtml !== html) { k.dataset.kcHtml = html; k.innerHTML = html; }
  }
  function neuZeichnenLassen() {
    // Die Zeilen darunter zeigen den neuen Stand erst nach deren eigenem Neuzeichnen.
    if (!sicher(() => { global.KCBedienungFarbig.einstellungenNeu(); return true; }, false)) zeichnen();
  }

  // ---- Start ------------------------------------------------------------------------------------
  // Die Kasse startet immer mit "Team". Stand hier noch eine persoenliche Einstellung vom letzten
  // Mal, kommt der Stand der Kasse zurueck - aber erst, wenn alle Module ihre Schalter haben.
  setTimeout(() => {
    const d = lade();
    if (d.aktiv && d.aktiv !== kennung(aktuell())) zurueckZumStandard();
    senden();
  }, 1500);
  setInterval(senden, 60000);
  global.addEventListener('online', senden);

  global.KCPersoenlich = {version: VERSION, bedienerGewechselt, merken, meineLaden, loeschen, zeichnen, lesen, anwenden, gemerkt, senden, schluessel: PERSOENLICH.slice()};
})(window);
