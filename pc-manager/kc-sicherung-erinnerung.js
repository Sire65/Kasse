// KC PC-Manager – Erinnerung an die Vollsicherung (KC-PCM-SICHERUNG-ERINNERUNG, r195, 27.12.2026).
// Der PC-Manager erinnerte nie an die Sicherung; geht der PC kaputt, wären Artikel, Verkäufe und Abschlüsse weg.
//   - „Sicherung erstellen“ merkt sich Datum und Uhrzeit auf diesem PC.
//   - Auf dem Dashboard steht ein Hinweis, wenn von diesem PC noch keine Sicherung bekannt ist oder die letzte 7 Tage oder älter ist.
//   - Auf der Seite „Sicherung“ steht immer, wann zuletzt gesichert wurde. Unbekannt heißt unbekannt, nie „in Ordnung“.
// Es wird nichts von selbst gespeichert oder verschickt: Die Sicherung ist Klartext und gehört auf einen USB-Stick des Vereins.
// „Morgen erinnern“ blendet den Hinweis bis zum nächsten Kalendertag aus.
(function (global) {
  'use strict';
  if (global.KCSicherungErinnerung) return;
  const MERKER = 'kcm_letzte_sicherung_v1', PAUSE = 'kcm_sicherung_erinnern_ab_v1', TAGE = 7, TAG_MS = 86400000;
  const lies = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const heute = (d = new Date()) => d.toLocaleDateString('sv-SE');
  function lage(jetzt = Date.now()) {
    const roh = lies(MERKER), zeit = roh ? Date.parse(roh) : NaN;
    // Fehlt die Angabe oder liegt sie in der Zukunft (Uhr verstellt), ist der Stand unbekannt.
    if (!Number.isFinite(zeit) || zeit > jetzt + 5 * 60000) return { bekannt: false, faellig: true, tage: null, zeit: null };
    const tage = Math.max(0, Math.round((Date.parse(heute(new Date(jetzt))) - Date.parse(heute(new Date(zeit)))) / TAG_MS));
    return { bekannt: true, faellig: tage >= TAGE, tage, zeit };
  }
  function text(l) {
    if (!l.bekannt) return 'Von diesem PC ist noch keine Vollsicherung bekannt.';
    const wann = new Date(l.zeit).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    return `Letzte Vollsicherung: ${wann} Uhr (${l.tage === 0 ? 'heute' : l.tage === 1 ? 'gestern' : `vor ${l.tage} Tagen`}).`;
  }
  function zeichnen() {
    const l = lage(), seite = document.querySelector('[data-view-panel="backup"] .page-head'), dash = document.querySelector('[data-view-panel="dashboard"] .kpis');
    if (seite) {
      let z = document.getElementById('kcSicherungStand');
      if (!z) { z = document.createElement('p'); z.id = 'kcSicherungStand'; z.setAttribute('role', 'status'); z.style.cssText = 'margin:0 0 12px;padding:10px 14px;border-radius:10px;font-weight:600'; seite.after(z); }
      z.textContent = text(l) + ' Bitte die Datei auf einen USB-Stick kopieren.';
      z.style.background = l.faellig ? '#fff4e5' : '#eef1f4'; z.style.color = l.faellig ? '#6b3d00' : '#172033';
    }
    if (!dash) return;
    let h = document.getElementById('kcSicherungHinweis');
    const zeigen = l.faellig && !((lies(PAUSE) || '') > heute());
    if (!zeigen) { if (h) h.hidden = true; return; }
    if (!h) {
      h = document.createElement('div'); h.id = 'kcSicherungHinweis'; h.setAttribute('role', 'status');
      h.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:0 0 12px;padding:10px 14px;border-radius:10px;background:#fff4e5;border:1px solid #f0b35a;color:#6b3d00;font-weight:600';
      const t = document.createElement('span'); t.style.cssText = 'flex:1 1 260px';
      const knopf = (id, beschriftung, tun) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.textContent = beschriftung; b.onclick = tun; return b; };
      h.append(t, knopf('kcSicherungOeffnen', 'Zur Sicherung', () => document.querySelector('.nav[data-view="backup"]')?.click()),
        knopf('kcSicherungSpaeter', 'Morgen erinnern', () => { try { localStorage.setItem(PAUSE, heute(new Date(Date.now() + TAG_MS))); } catch (e) { /* dann nur bis zum Neuladen */ } h.hidden = true; }));
      dash.before(h);
    }
    h.hidden = false; h.firstChild.textContent = '💾 ' + text(l) + ' Bitte jetzt sichern.';
  }
  // app.js meldet hier jede erstellte Vollsicherung.
  function erstellt() { try { localStorage.setItem(MERKER, new Date().toISOString()); localStorage.removeItem(PAUSE); } catch (e) { console.warn('Sicherungsdatum nicht gemerkt', e); } zeichnen(); }
  global.KCSicherungErinnerung = { version: '1.0.0', lage, erstellt, zeichnen };
  zeichnen(); setInterval(zeichnen, 60 * 60 * 1000);
})(window);
