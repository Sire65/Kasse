/* KC-KASSE-NACHRICHT 1.0.0 (Wunsch Hansi 10.12.2026: „dass ich eine Meldung an die Kassen senden kann, z. B. ‚bitte an Abmelden denken‘
   mit Bestätigungsbutton. Oder ‚PC runterfahren heute Abend‘ usw.“)
   Weg: PC-Manager (am Stand oder zu Hause im Fernmodus) → Fernbefehl „nachricht:{id,text}“ → Mini-PC → Kasse (kc-sync-remote-command.js).
   Die Kasse merkt sich die Nachricht (überlebt einen Neustart), zeigt sie erst, wenn die Kasse frei ist (leerer Warenkorb, kein Fenster
   offen) – pulsierend, mit „✓ Gelesen“. Rückmeldungen als Live-Meldung: nachricht_angezeigt und nachricht_bestaetigt (Live-Monitor,
   Club App). Nur Anzeige – die Nachricht ändert nichts an Buchungen.

   KC-KASSE-MITGLIEDER-NACHRICHT 1.1.0 (Wunsch Hansi 11.12.2026: „dass ich Mitgliedern eine Nachricht senden kann, wenn sie sich an der
   Kasse anmelden … speziell an Mitglieder einzeln, alle, Gruppen“; Konzept KONZEPT_MITGLIEDER_NACHRICHT.md).
   Zusatzfeld „an“ im selben Befehl: nachricht:{id,text,um,von,bis,an:{alle|nr:[KC-0007…]|ps:[Pseudonym…]}}
     - ohne „an“: unverändert die Nachricht an die Kasse (sofort, sobald die Kasse frei ist).
     - mit „an“:  wartet, bis sich ein passender Bediener an DIESER Kasse anmeldet (Bedienertaste, Bediener-QR, Mitgliedsausweis oder
                  Einstempeln – alle Wege setzen den Bediener), und erscheint dann mit „Für <Pseudonym>“. Gruppen löst der Absender
                  auf (PC-Manager bzw. Club-Server) – die Kasse kennt nur Mitgliedsnummern (nr) bzw. Pseudonyme (ps), nie Klarnamen.
                  „alle“ = jeder, der sich anmeldet (nicht „Team“), jeder genau einmal. Ablauf „bis“ (sonst 7 Tage) – danach still weg.
                  Gelesen an einer Kasse → Mini-PC meldet es den anderen Kassen („nachricht_gelesen:“), dort erscheint sie nicht noch einmal.
                  Rückmeldungen ohne Text (persönlich: nur Kennung, Kasse, Pseudonym/Nummer). */
(function (global) {
  'use strict';
  const BUILD = '1.1.0', KEY = 'kc_kassen_nachricht_v1', MAX_TEXT = 200, MAX_LISTE = 30, MAX_ZIELE = 300, STANDARD_TAGE = 7, MAX_TAGE = 31;
  const liste = () => { try { const l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  const speichern = (l) => { try { localStorage.setItem(KEY, JSON.stringify(l.slice(-MAX_LISTE))); } catch (e) { /* Speicher voll - Anzeige trotzdem versuchen */ } };
  const kasse = () => global.KCSyncConnection?.config?.registerId || null;
  const persoenlich = (n) => !!(n && n.an);
  const melde = (art, n, b) => {
    try {
      // Persönliche Nachrichten gehen OHNE Text zurück (der steht beim Absender); die Nachricht an die Kasse wie bisher mit Text.
      global.KCSyncLiveEvent?.send?.(art, persoenlich(n)
        ? { registerId: kasse(), nachrichtId: n.id, persoenlich: true, fuer: b?.name || '', nr: b?.nr || '', schluessel: b?.schluessel || '' }
        : { registerId: kasse(), nachrichtId: n.id, text: n.text });
    } catch (e) { /* Rückmeldung nachrangig */ }
  };
  const nrNorm = (v) => { const m = String(v || '').toUpperCase().match(/KC-\d{3,5}/); return m ? m[0] : ''; };
  const psNorm = (v) => String(v || '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 60);
  const reinText = (v, max) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);

  // Empfänger prüfen: alle, Mitgliedsnummern, Pseudonyme. Unbrauchbares „an“ → null (Befehl wird abgelehnt statt still an alle).
  function liesAn(an) {
    if (an === undefined || an === null) return undefined;
    if (typeof an !== 'object') return null;
    if (an.alle === true) return { alle: true };
    const nr = [...new Set((Array.isArray(an.nr) ? an.nr : []).map(nrNorm).filter(Boolean))].slice(0, MAX_ZIELE);
    const ps = [...new Set((Array.isArray(an.ps) ? an.ps : []).map(psNorm).filter(Boolean))].slice(0, MAX_ZIELE);
    if (!nr.length && !ps.length) return null;
    const r = {};
    if (nr.length) r.nr = nr;
    if (ps.length) r.ps = ps;
    return r;
  }
  // „nachricht:{"id":"…","text":"…"}“ → {id, text, …}; alles andere → null
  function lies(befehl) {
    const s = String(befehl || '');
    if (!s.startsWith('nachricht:')) return null;
    let d; try { d = JSON.parse(s.slice(10)); } catch (e) { return null; }
    const text = reinText(d?.text, MAX_TEXT);
    const id = String(d?.id || '').slice(0, 60);
    if (!text || !id) return null;
    const n = { id, text, um: String(d?.um || '') };
    const an = liesAn(d?.an);
    if (an === null) return null;
    if (an) {
      n.an = an;
      const von = reinText(d?.von, 40);
      if (von) n.von = von;
      // Ablauf: angegeben (höchstens 31 Tage ab jetzt), sonst 7 Tage. Ungültig → Standard.
      const jetzt = Date.now(), bisMs = Date.parse(d?.bis || '');
      n.bis = new Date(Number.isFinite(bisMs) ? Math.min(bisMs, jetzt + MAX_TAGE * 864e5) : jetzt + STANDARD_TAGE * 864e5).toISOString();
      n.gelesen = [];
    }
    return n;
  }
  function empfange(befehl) {
    const n = lies(befehl);
    if (!n) return false;
    const l = liste();
    if (!l.some((x) => x.id === n.id)) { l.push({ ...n, erhalten: new Date().toISOString(), gezeigt: false }); speichern(l); }
    pruefe();
    return true;
  }
  // „nachricht_gelesen:{"id":"…","k":"KC-0007"|"ps:einhorn"}“ – an einer anderen Kasse schon gelesen (vom Mini-PC verteilt)
  function gelesenAnderswo(befehl) {
    const s = String(befehl || '');
    if (!s.startsWith('nachricht_gelesen:')) return false;
    let d; try { d = JSON.parse(s.slice(18)); } catch (e) { return false; }
    const id = String(d?.id || '').slice(0, 60), k = String(d?.k || '').slice(0, 64);
    if (!id || !k) return false;
    const l = liste(), n = l.find((x) => x.id === id && persoenlich(x));
    if (n && !n.gelesen.includes(k)) { n.gelesen.push(k); speichern(aufraeumen(l)); }
    return true;
  }

  // Wer ist gerade an DIESER Kasse angemeldet? „Team“ (nach dem Start oder nach dem Ausstempeln) ist niemand.
  function bediener() {
    try {
      const s = typeof state !== 'undefined' ? state : global.state;
      const name = String(s?.master?.operatorName || '').trim();
      if (!name || name === 'Team') return null;
      if (s?.master?.requireOperatorConfirmation === true && !s?.operatorConfirmedForSale) return null;
      const profil = (Array.isArray(s?.master?.operatorProfiles) ? s.master.operatorProfiles : []).find((p) => p && p.name === name) || null;
      if (profil && String(profil.id || '').toLowerCase() === 'team') return null;
      const nr = nrNorm(profil?.memberNo);
      return { name, nr, schluessel: nr || 'ps:' + psNorm(name) };
    } catch (e) { return null; }
  }
  const abgelaufen = (n, jetzt = Date.now()) => persoenlich(n) && !(Date.parse(n.bis || '') > jetzt);
  // Persönliche Nachricht an feste Empfänger ist erledigt, wenn alle gelesen haben; „alle“ bleibt bis zum Ablauf.
  function erledigt(n) {
    if (!persoenlich(n) || n.an.alle) return false;
    const g = new Set(n.gelesen || []);
    return (n.an.nr || []).every((x) => g.has(x)) && (n.an.ps || []).every((x) => g.has('ps:' + x));
  }
  function aufraeumen(l) { return l.filter((n) => !abgelaufen(n) && !erledigt(n)); }
  function passt(n, b) {
    if (!persoenlich(n) || !b || abgelaufen(n)) return false;
    if ((n.gelesen || []).includes(b.schluessel)) return false;
    if (n.an.alle) return true;
    return (!!b.nr && (n.an.nr || []).includes(b.nr)) || (n.an.ps || []).includes(psNorm(b.name));
  }

  function beschaeftigt() {
    try {
      const s = typeof state !== 'undefined' ? state : global.state;
      return !!(s?.cart?.length || s?.saleInProgress || s?.master?.rushMode || s?.discount?.haendlerausweis
        || document.querySelector('dialog[open],#kcPinLockOverlay,#kcStartkarteOverlay,#kcFinanceTransferOverlay,#kcKassenNachricht'));
    } catch (e) { return true; }
  }
  function pruefe() {
    const vorher = liste(), l = aufraeumen(vorher);
    if (l.length !== vorher.length) speichern(l);
    if (!l.length || beschaeftigt()) return;
    // Zuerst die Nachricht an die Kasse (wie bisher), dann die persönliche für den angemeldeten Bediener.
    const anKasse = l.find((n) => !persoenlich(n));
    if (anKasse) return zeige(anKasse, null);
    const b = bediener();
    const fuerMich = b && l.find((n) => passt(n, b));
    if (fuerMich) zeige(fuerMich, b);
  }
  function zeige(n, b) {
    const o = document.createElement('div');
    o.id = 'kcKassenNachricht';
    if (b) o.dataset.fuer = b.schluessel;
    o.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;inset:0;background:rgba(15,23,42,.75);z-index:999997;display:flex;align-items:center;justify-content:center;padding:20px;font-family:system-ui,sans-serif;';
    o.innerHTML = '<div class="kc-kn-puls" style="background:#fff;border-radius:14px;padding:28px;max-width:440px;width:100%;text-align:center;">'
      + '<div style="font-size:2.4rem;">💬</div><div class="kc-kn-titel" style="font-weight:800;font-size:1.15rem;margin:6px 0 4px;">Nachricht vom Kassenwart</div>'
      + '<div class="kc-kn-von" style="color:#475569;font-size:.95rem;"></div>'
      + '<div class="kc-kn-text" style="font-size:1.3rem;line-height:1.35;margin:14px 0 22px;white-space:pre-wrap;"></div>'
      + '<button type="button" class="kc-kn-ok kc-kn-puls" style="padding:14px 30px;border-radius:10px;border:0;background:#166534;color:#fff;font-weight:800;font-size:1.15rem;">✓ Gelesen</button>'
      + '<style>@keyframes kcKnPuls{0%,100%{box-shadow:0 0 0 0 rgba(22,101,52,.75),0 20px 60px rgba(0,0,0,.3)}50%{box-shadow:0 0 0 18px rgba(22,101,52,0),0 20px 60px rgba(0,0,0,.3)}}'
      + '.kc-kn-puls{animation:kcKnPuls 1.4s ease-out infinite}@media (prefers-reduced-motion:reduce){.kc-kn-puls{animation:none}}</style></div>';
    // alles nur als Text, nie als HTML
    o.querySelector('.kc-kn-text').textContent = n.text;
    if (b) {
      o.querySelector('.kc-kn-titel').textContent = 'Nachricht für ' + b.name;
      o.querySelector('.kc-kn-von').textContent = 'von ' + (n.von || 'Kassenwart');
    }
    document.documentElement.appendChild(o);
    if (b) {
      // persönlich: „angezeigt“ je Empfänger einmal
      const l = liste(), x = l.find((y) => y.id === n.id);
      if (x) {
        x.gezeigtFuer = Array.isArray(x.gezeigtFuer) ? x.gezeigtFuer : [];
        if (!x.gezeigtFuer.includes(b.schluessel)) { x.gezeigtFuer.push(b.schluessel); speichern(l); melde('nachricht_angezeigt', n, b); }
      }
    } else if (!n.gezeigt) { const l = liste(), x = l.find((y) => y.id === n.id); if (x) { x.gezeigt = true; speichern(l); } melde('nachricht_angezeigt', n, null); }
    o.querySelector('.kc-kn-ok').addEventListener('click', () => {
      if (b) {
        const l = liste(), x = l.find((y) => y.id === n.id);
        if (x && !x.gelesen.includes(b.schluessel)) x.gelesen.push(b.schluessel);
        speichern(aufraeumen(l));
      } else speichern(liste().filter((y) => y.id !== n.id));
      melde('nachricht_bestaetigt', n, b);
      o.remove();
      setTimeout(pruefe, 1500); // nächste Nachricht, falls mehrere warten
    });
  }
  global.KCKassenNachricht = { BUILD, lies, empfange, gelesenAnderswo, pruefe, offene: liste, bediener };
  setInterval(pruefe, 3000);
  setTimeout(pruefe, 4000);
})(window);
