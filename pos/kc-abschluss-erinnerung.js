// KC-ABSCHLUSS-ERINNERUNG + KC-TRAINING-DEUTLICH (04.12.2026, Wunsch Hansi)
//
// 1) „Wenn nach x Sekunden kein Tipp auf Bar oder Rückgeld passiert, muss ein großes blinkendes Fenster kommen
//    ‚Verkauf abschließen !!!‘ … Das Fenster soll nur daran erinnern, den Verkauf abzuschließen, bevor der nächste
//    Kunde dran ist, sonst landet das im Warenkorb des nächsten Kunden.“
//    - Zeit läuft, sobald etwas im Bon steht, und startet bei JEDEM Tipp neu (wer arbeitet, wird nicht gestört).
//    - Unten über dem Warenkorb schwebt ein Zeitbalken mit Sekunden rückwärts (nimmt keinen Platz weg).
//    - Ist die Zeit um, liegt ein großes rot blinkendes Fenster ÜBER DEN ARTIKELN (nicht über den Zahlknöpfen).
//      Damit kann der nächste Kunde nicht versehentlich in den alten Bon getippt werden.
//    - Es muss nicht geschlossen werden: jeder normale Abschluss (Bar, Rückgeld, Trinkgeld, Konto, Gutschein …)
//      leert den Bon – dann verschwindet es von selbst. Bon verwerfen ebenso.
//    - Kauft der Kunde noch etwas dazu: Fenster antippen → weg, Zeit beginnt neu.
//    - Einstellung: PC-Manager → Einstellungen → „Erinnerung … nach … Sekunden“ (master.abschlussErinnerungSek,
//      Standard 30, 0 = aus).
//    - Am Stand schnell umschalten (05.12.2026, Wunsch Hansi): MENÜ → „⏰ Erinnerung: AN/AUS“ und
//      „⏱ Erinnerung nach: 30 s“ (tippen = 15/20/30/45/60/90 s). Gilt für DIESE Kasse (localStorage) und hat
//      Vorrang vor dem PC-Manager-Wert. Solange am Stand nichts umgestellt wurde, gilt der PC-Manager-Wert.
// 2) „Ein Mitglied mit Sehproblemen hat heute echte Verkäufe auf Trainingsmodus gemacht.“
//    Im Trainingsmodus pulsiert der ganze Einkaufswagen orange, groß „TRAINING“ quer darüber, oben ein dunkles Band
//    „TRAINING – KEIN ECHTER VERKAUF“, die Zahlknöpfe bekommen einen gestrichelten Rahmen. Gilt auch bei leerem Bon.
//
// KEIN Eingriff in den Verkaufsablauf: diese Datei liest nur `state` (let in app.js, über den Namen erreichbar)
// und legt eigene Ebenen mit pointer-events darüber.
(function (global) {
  'use strict';
  const doc = global.document;
  const STANDARD_SEK = 30;
  const LAGER_AN = 'kc-abschluss-erinnerung-an', LAGER_SEK = 'kc-abschluss-erinnerung-sek';
  const STUFEN = [15, 20, 30, 45, 60, 90];
  let letzterTipp = Date.now();
  let alarmAn = false;
  let alarm, uhr, trainingEbene;

  function st() { try { return (typeof state !== 'undefined' && state) ? state : null; } catch (e) { return null; } }
  function sichtbar(node) {
    if (!node) return null;
    const r = node.getBoundingClientRect();
    return (r.width > 40 && r.height > 40 && getComputedStyle(node).visibility !== 'hidden') ? r : null;
  }
  function ersteSichtbare(selektoren) {
    for (const s of selektoren) for (const n of doc.querySelectorAll(s)) { const r = sichtbar(n); if (r) return { n, r }; }
    return null;
  }
  function legeAuf(node, r) {
    node.style.left = r.left + 'px'; node.style.top = r.top + 'px';
    node.style.width = r.width + 'px'; node.style.height = r.height + 'px';
  }
  function lies(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function schreib(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) { /* ohne Speicher weiter */ } }
  function masterSek() {
    const s = st(); const v = Number(s && s.master && s.master.abschlussErinnerungSek);
    return Number.isFinite(v) && v >= 0 ? v : STANDARD_SEK;
  }
  // Eingestellte Zeit (auch wenn gerade AUS) – Kasse vor PC-Manager
  function zeitWert() {
    const lokal = Number(lies(LAGER_SEK));
    if (Number.isFinite(lokal) && lokal > 0) return lokal;
    const m = masterSek(); return m > 0 ? m : STANDARD_SEK;
  }
  function istAn() {
    const a = lies(LAGER_AN);
    if (a === '0') return false;
    if (a === '1') return true;
    return masterSek() > 0;
  }
  function sekunden() { return istAn() ? zeitWert() : 0; }
  function pause() {
    const s = st();
    if (!s || s.saleInProgress) return true;
    if (doc.querySelector('dialog[open]')) return true;            // Konto, Gutschein, Rabatt … = man ist dabei
    const ss = doc.getElementById('screenSaver'); if (ss && !ss.hidden) return true;
    const pin = doc.getElementById('kcPinLockOverlay'); if (pin && sichtbar(pin)) return true;   // Kasse gesperrt
    return false;
  }

  function bauen() {
    alarm = doc.createElement('div');
    alarm.id = 'kcAbschlussAlarm'; alarm.hidden = true;
    alarm.setAttribute('role', 'alert');
    alarm.innerHTML = '<div class="kc-aa-zeichen" aria-hidden="true">!</div>'
      + '<div class="kc-aa-titel">Verkauf abschließen !!!</div>'
      + '<div class="kc-aa-text">Erst Bar, Rückgeld, Konto … tippen –<br>dann der nächste Kunde.</div>'
      + '<div class="kc-aa-weiter">Kunde kauft noch etwas? Hier antippen.</div>';
    alarm.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); alarmAus(); letzterTipp = Date.now(); }, true);
    doc.body.appendChild(alarm);

    uhr = doc.createElement('div');
    uhr.id = 'kcAbschlussUhr'; uhr.hidden = true;
    uhr.innerHTML = '<span class="kc-au-text">Abschließen</span><span class="kc-au-balken"><i></i></span><b class="kc-au-sek"></b>';
    doc.body.appendChild(uhr);

    trainingEbene = doc.createElement('div');
    trainingEbene.id = 'kcTrainingEbene'; trainingEbene.hidden = true; trainingEbene.setAttribute('aria-hidden', 'true');
    trainingEbene.innerHTML = '<div class="kc-te-band">🎓 TRAINING – KEIN ECHTER VERKAUF</div><div class="kc-te-wz">TRAINING</div>';
    doc.body.appendChild(trainingEbene);
  }

  // Zwei Knöpfe im MENÜ („Weitere Funktionen“), gleich neben dem Mengenfenster-Schalter
  function knopf(id, titel, wenn) {
    const grid = doc.querySelector('.more-grid'); if (!grid) return null;
    let k = doc.getElementById(id);
    if (!k) {
      k = doc.createElement('button'); k.type = 'button'; k.id = id; k.className = 'kc-ansicht-schalter';
      k.title = titel;
      k.innerHTML = '<span class="kc-ansicht-punkt" aria-hidden="true"></span><span class="kc-ansicht-text"></span>';
      const vor = grid.querySelector('button[value="close"]');
      grid.insertBefore(k, vor || null);
      k.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); wenn(); beschriften(); });
    }
    return k;
  }
  function hinweis(t) { if (typeof global.setSystemHint === 'function') global.setSystemHint(t, 'info'); }
  function schalter() {
    const a = knopf('kcErinnerungSchalter', 'Erinnerung „Verkauf abschließen“ ein- oder ausschalten', () => {
      schreib(LAGER_AN, istAn() ? '0' : '1');
      letzterTipp = Date.now(); if (!istAn()) alarmAus();
      hinweis(istAn() ? 'Erinnerung eingeschaltet (' + zeitWert() + ' s)' : 'Erinnerung ausgeschaltet');
    });
    const b = knopf('kcErinnerungZeit', 'Nach wie vielen Sekunden erinnert wird – tippen zum Umschalten', () => {
      const jetzt = zeitWert();
      const naechste = STUFEN.find((x) => x > jetzt) || STUFEN[0];
      schreib(LAGER_SEK, naechste); schreib(LAGER_AN, '1');
      letzterTipp = Date.now(); alarmAus();
      hinweis('Erinnerung nach ' + naechste + ' Sekunden');
    });
    beschriften();
    return !!(a && b);
  }
  function beschriften() {
    const an = istAn();
    const a = doc.getElementById('kcErinnerungSchalter');
    if (a) { a.classList.toggle('an', an); a.setAttribute('aria-pressed', String(an)); a.querySelector('.kc-ansicht-text').textContent = an ? '⏰ Erinnerung: AN' : '⏰ Erinnerung: AUS'; }
    const b = doc.getElementById('kcErinnerungZeit');
    if (b) { b.classList.toggle('an', an); b.classList.toggle('kc-er-aus', !an); b.querySelector('.kc-ansicht-text').textContent = '⏱ Erinnerung nach: ' + zeitWert() + ' s'; }
  }

  function ton() {
    try {
      const knopf = doc.getElementById('cashSoundBtn');
      if (knopf && !knopf.classList.contains('active')) return;   // Kassenton aus = auch hier still
      const AC = global.AudioContext || global.webkitAudioContext; if (!AC) return;
      const ac = ton.ac || (ton.ac = new AC());
      [0, 0.25].forEach((t) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.frequency.value = 880; g.gain.value = 0.15;
        o.connect(g); g.connect(ac.destination);
        o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.15);
      });
    } catch (e) { /* ohne Ton weiter */ }
  }
  function alarmAn_() { if (alarmAn) return; alarmAn = true; alarm.hidden = false; doc.body.classList.add('kc-abschluss-alarm'); ton(); }
  function alarmAus() { alarmAn = false; alarm.hidden = true; doc.body.classList.remove('kc-abschluss-alarm'); }

  // Der Zeitbalken SCHWEBT unten über dem Warenkorb (wie Mengenfenster und Trainings-Ebene) und nimmt keinen Platz weg.
  // Prüfung mengenfenster: ein Balken im Fluss unter GESAMT ließ das Fenster springen bzw. machte auf 1024×768 die
  // Mengentasten zu klein. Unter dem Mengenfenster (z-index) – solange das offen ist, wird ohnehin gearbeitet.
  function uhrLegen() {
    const z = ersteSichtbare(['.kc-bereich.bon #cartList', '#cartList']);
    if (!z) return false;
    legeAuf(uhr, { left: z.r.left + 8, top: z.r.bottom - 38, width: z.r.width - 16, height: 32 });
    return true;
  }

  function takt() {
    const s = st(); if (!s || !alarm) return;
    // --- 2) Trainingsmodus ---
    const training = !!(s.master && s.master.trainingMode);
    doc.body.classList.toggle('kc-tr-aktiv', training);
    const bon = training ? ersteSichtbare(['.kc-bereich.bon #cartList', '#cartList']) : null;
    if (bon) { legeAuf(trainingEbene, bon.r); trainingEbene.hidden = false; } else trainingEbene.hidden = true;

    // --- 1) Abschluss-Erinnerung ---
    const grenze = sekunden();
    const offen = Array.isArray(s.cart) && s.cart.length > 0;
    const aus = () => { uhr.hidden = true; doc.body.classList.remove('kc-au-laeuft'); };
    if (!offen || grenze <= 0) { alarmAus(); aus(); letzterTipp = Date.now(); return; }
    if (pause()) { letzterTipp = Date.now(); if (!alarmAn) { aus(); return; } }
    const rest = Math.max(0, grenze - (Date.now() - letzterTipp) / 1000);
    if (uhrLegen()) {
      uhr.hidden = false; doc.body.classList.add('kc-au-laeuft');
      uhr.classList.toggle('kc-au-knapp', rest <= Math.min(10, grenze / 3));
      uhr.classList.toggle('kc-au-null', alarmAn);
      uhr.querySelector('i').style.width = (alarmAn ? 0 : (rest / grenze) * 100) + '%';
      uhr.querySelector('.kc-au-sek').textContent = alarmAn ? 'JETZT' : Math.ceil(rest) + ' s';
    }
    if (rest <= 0 && !pause()) alarmAn_();
    if (alarmAn) {
      const art = ersteSichtbare(['.kc-bereich.artikel', '#productGrid', '.sales-area']);
      if (art) legeAuf(alarm, art.r);
      else legeAuf(alarm, { left: global.innerWidth * 0.1, top: global.innerHeight * 0.15, width: global.innerWidth * 0.5, height: global.innerHeight * 0.5 });
    }
  }

  function start() {
    if (start.laeuft) return; start.laeuft = true;
    bauen();
    const tipp = () => { letzterTipp = Date.now(); };
    doc.addEventListener('pointerdown', tipp, true);
    doc.addEventListener('keydown', tipp, true);
    setInterval(() => { try { takt(); } catch (e) { console.warn('Abschluss-Erinnerung', e); } }, 250);
    let n = 0; const versuch = () => { if (schalter() || ++n > 60) return; setTimeout(versuch, 500); }; versuch();
    const more = doc.getElementById('moreDialog');
    if (more && global.MutationObserver) new MutationObserver(beschriften).observe(more, { attributes: true, attributeFilter: ['open'] });
  }
  global.KCAbschlussErinnerung = { pruefen: takt, alarmAus, sekunden, istAn, version: '1.1.0' };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(window);
