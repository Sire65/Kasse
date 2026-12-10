/* KC-KASSE-NACHRICHT 1.0.0 (Wunsch Hansi 10.12.2026: „dass ich eine Meldung an die Kassen senden kann, z. B. ‚bitte an Abmelden denken‘
   mit Bestätigungsbutton. Oder ‚PC runterfahren heute Abend‘ usw.“)
   Weg: PC-Manager (am Stand oder zu Hause im Fernmodus) → Fernbefehl „nachricht:{id,text}“ → Mini-PC → Kasse (kc-sync-remote-command.js).
   Die Kasse merkt sich die Nachricht (überlebt einen Neustart), zeigt sie erst, wenn die Kasse frei ist (leerer Warenkorb, kein Fenster
   offen) – pulsierend, mit „✓ Gelesen“. Rückmeldungen als Live-Meldung: nachricht_angezeigt und nachricht_bestaetigt (Live-Monitor,
   Club App). Nur Anzeige – die Nachricht ändert nichts an Buchungen. */
(function (global) {
  'use strict';
  const BUILD = '1.0.0', KEY = 'kc_kassen_nachricht_v1', MAX_TEXT = 200;
  const liste = () => { try { const l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  const speichern = (l) => { try { localStorage.setItem(KEY, JSON.stringify(l.slice(-10))); } catch (e) { /* Speicher voll - Anzeige trotzdem versuchen */ } };
  const kasse = () => global.KCSyncConnection?.config?.registerId || null;
  const melde = (art, n) => { try { global.KCSyncLiveEvent?.send?.(art, { registerId: kasse(), nachrichtId: n.id, text: n.text }); } catch (e) { /* Rückmeldung nachrangig */ } };

  // „nachricht:{"id":"…","text":"…"}“ → {id, text}; alles andere → null
  function lies(befehl) {
    const s = String(befehl || '');
    if (!s.startsWith('nachricht:')) return null;
    let d; try { d = JSON.parse(s.slice(10)); } catch (e) { return null; }
    const text = String(d?.text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
    const id = String(d?.id || '').slice(0, 60);
    return text && id ? { id, text, um: String(d?.um || '') } : null;
  }
  function empfange(befehl) {
    const n = lies(befehl);
    if (!n) return false;
    const l = liste();
    if (!l.some((x) => x.id === n.id)) { l.push({ ...n, erhalten: new Date().toISOString(), gezeigt: false }); speichern(l); }
    pruefe();
    return true;
  }
  function beschaeftigt() {
    try {
      const s = typeof state !== 'undefined' ? state : global.state;
      return !!(s?.cart?.length || s?.saleInProgress || s?.master?.rushMode || s?.discount?.haendlerausweis
        || document.querySelector('dialog[open],#kcPinLockOverlay,#kcStartkarteOverlay,#kcFinanceTransferOverlay,#kcKassenNachricht'));
    } catch (e) { return true; }
  }
  function pruefe() {
    const offen = liste()[0];
    if (!offen || beschaeftigt()) return;
    zeige(offen);
  }
  function zeige(n) {
    const o = document.createElement('div');
    o.id = 'kcKassenNachricht';
    o.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;inset:0;background:rgba(15,23,42,.75);z-index:999997;display:flex;align-items:center;justify-content:center;padding:20px;font-family:system-ui,sans-serif;';
    o.innerHTML = '<div class="kc-kn-puls" style="background:#fff;border-radius:14px;padding:28px;max-width:440px;width:100%;text-align:center;">'
      + '<div style="font-size:2.4rem;">💬</div><div style="font-weight:800;font-size:1.15rem;margin:6px 0 4px;">Nachricht vom Kassenwart</div>'
      + '<div class="kc-kn-text" style="font-size:1.3rem;line-height:1.35;margin:14px 0 22px;white-space:pre-wrap;"></div>'
      + '<button type="button" class="kc-kn-ok kc-kn-puls" style="padding:14px 30px;border-radius:10px;border:0;background:#166534;color:#fff;font-weight:800;font-size:1.15rem;">✓ Gelesen</button>'
      + '<style>@keyframes kcKnPuls{0%,100%{box-shadow:0 0 0 0 rgba(22,101,52,.75),0 20px 60px rgba(0,0,0,.3)}50%{box-shadow:0 0 0 18px rgba(22,101,52,0),0 20px 60px rgba(0,0,0,.3)}}'
      + '.kc-kn-puls{animation:kcKnPuls 1.4s ease-out infinite}@media (prefers-reduced-motion:reduce){.kc-kn-puls{animation:none}}</style></div>';
    o.querySelector('.kc-kn-text').textContent = n.text; // nie als HTML
    document.documentElement.appendChild(o);
    if (!n.gezeigt) { const l = liste(), x = l.find((y) => y.id === n.id); if (x) { x.gezeigt = true; speichern(l); } melde('nachricht_angezeigt', n); }
    o.querySelector('.kc-kn-ok').addEventListener('click', () => {
      speichern(liste().filter((y) => y.id !== n.id));
      melde('nachricht_bestaetigt', n);
      o.remove();
      setTimeout(pruefe, 1500); // nächste Nachricht, falls mehrere warten
    });
  }
  global.KCKassenNachricht = { BUILD, lies, empfange, pruefe, offene: liste };
  setInterval(pruefe, 3000);
  setTimeout(pruefe, 4000);
})(window);
