// Kassen-Statistik im PC-Manager: Reiter „🧾 Live / 📈 Statistik“ im Live-Monitor (KASSE-STATISTIK Stufe 4).
//
// Festlegung Hansi 05.12.2026: Reiter im Live-Monitor wie in der Club-App, kein eigener Menüpunkt.
// Die Darstellung steckt im gemeinsamen Modul shared/kc-kassen-statistik.js - hier steht nur die Bedienung:
// Reiter einhängen, Tag wählen, nachladen. kc-live-monitor.js bleibt unverändert; die vorhandenen Elemente des
// Live-Monitors werden nur in einen Reiter-Behälter umgehängt (IDs und Verhalten bleiben gleich).
(function (global) {
  'use strict';
  const stat = global.KCKassenStatistik;
  if (!stat) return;
  const TAKT_MS = 60000; // lokal und billig: jede Minute nur das Neue (?seit=)
  let reiter = 'live', tag = '', takt = null, flaeche = null;

  const sichtbar = () => {
    const s = document.querySelector('[data-view-panel="live-monitor"]');
    return !!s && !s.hidden && reiter === 'statistik' && !document.hidden;
  };

  function zeichnen() {
    if (!flaeche) return;
    flaeche.innerHTML = stat.html(tag);
  }
  async function laden() {
    if (!flaeche) return;
    zeichnen();
    await stat.laden();
    zeichnen();
  }

  function reiterWechseln(r) {
    reiter = r;
    const s = document.querySelector('[data-view-panel="live-monitor"]');
    s.querySelectorAll('[data-kstreiter]').forEach((b) => { const an = b.dataset.kstreiter === r; b.classList.toggle('active', an); b.setAttribute('aria-selected', String(an)); });
    s.querySelector('.kc-kst-live').hidden = r !== 'live';
    flaeche.hidden = r !== 'statistik';
    if (r === 'statistik') laden();
  }

  function einhaengen() {
    const s = document.querySelector('[data-view-panel="live-monitor"]');
    if (!s || s.querySelector('.kc-kst-reiter')) return !!s;
    const kopf = s.querySelector('.page-head');
    const leiste = document.createElement('div');
    leiste.className = 'kc-kst-reiter'; leiste.setAttribute('role', 'tablist');
    leiste.innerHTML = [['live', '🧾 Live'], ['statistik', '📈 Statistik']]
      .map(([r, t]) => `<button type="button" role="tab" data-kstreiter="${r}" class="${r === 'live' ? 'active' : ''}" aria-selected="${r === 'live'}">${t}</button>`).join('');
    const live = document.createElement('div');
    live.className = 'kc-kst-live';
    [...s.children].filter((k) => k !== kopf).forEach((k) => live.appendChild(k));
    flaeche = document.createElement('div');
    flaeche.className = 'kc-kst'; flaeche.id = 'kcKassenStatistik'; flaeche.hidden = true;
    // Die Tabellen-Hilfe des Managers (Sortieren/Spaltenbreite) hier abschalten: sie schnitte Spalten ab, und die
    // Tabellen werden ohnehin jede Minute neu gezeichnet.
    flaeche.dataset.tablecore = 'off';
    if (kopf) kopf.after(leiste); else s.prepend(leiste);
    leiste.after(live); live.after(flaeche);

    leiste.addEventListener('click', (ev) => { const b = ev.target.closest('[data-kstreiter]'); if (b) reiterWechseln(b.dataset.kstreiter); });
    flaeche.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.kstag) { tag = stat.tagPlus(tag || stat.berlinTag(Date.now()), Number(b.dataset.kstag)); zeichnen(); }
      else if (b.dataset.ksneu) laden();
    });
    flaeche.addEventListener('change', (ev) => {
      if (ev.target.matches('[data-ksdatum]') && /^\d{4}-\d{2}-\d{2}$/.test(ev.target.value)) { tag = ev.target.value; zeichnen(); }
    });
    takt = setInterval(() => { if (sichtbar()) laden(); }, TAKT_MS);
    global.addEventListener('kc-stand-gewechselt', () => { if (sichtbar()) laden(); });
    document.addEventListener('visibilitychange', () => { if (sichtbar() && Date.now() - stat.zustand.geholt > TAKT_MS) laden(); });
    return true;
  }

  // Der Live-Monitor legt seine Seite beim Start an; falls das später geschieht, ein paar Mal nachsehen.
  function start() {
    let versuche = 0;
    const t = setInterval(() => { if (einhaengen() || ++versuche > 40) clearInterval(t); }, 250);
    einhaengen();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  global.KCKassenStatistikManager = { version: '1.0.1', reiterWechseln: (r) => reiterWechseln(r), laden };
})(window);
