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
// 3) KC-ABSCHLUSS-VORWARNUNG + KC-ALARM-TIPPSPERRE (06.12.2026, Wunsch Hansi)
//    a) „Lass den Bezahlbutton 5 Sekunden lang auf- und abschwellen, bevor das rote Fenster erscheint.“
//       In den letzten VORWARN_SEK Sekunden vor dem Fenster pulsiert der BAR-Knopf (#payBtn). Er schwillt dabei
//       NUR NACH INNEN (scale ≤ 1) und ein Leuchtring außen schwillt auf und ab: die antippbare Fläche wird nie
//       größer, KONTO/BEHALTEN daneben können nicht versehentlich als BAR getroffen werden. Jeder Tipp setzt die
//       Zeit zurück und beendet das Pulsieren. Ist die Erinnerungszeit kürzer als die Vorwarnung, pulsiert er
//       eben die ganze Zeit.
//    b) „Das Fenster kann ich antippen, damit es verschwindet. Dabei kann man scheinbar dahinterliegende
//       Artikel antippen aus Versehen und die landen im Warenkorb. Das darf nicht passieren.“
//       BEFUND: das Fenster schloss sich schon beim AUFSETZEN des Fingers (pointerdown). Der Rest derselben
//       Berührung (pointerup → click; auf dem iPad zusätzlich die nachgereichten mouse-/click-Ereignisse) traf
//       dann die nun freie Artikelkachel – und Kacheln buchen per click. Genau dasselbe Problem hatte der
//       Bildschirmschoner schon einmal (app.js, wakeTouch); gelöst wird es hier nach demselben Muster:
//       - Das Fenster schließt erst, wenn die Berührung auf dem Fenster ZU ENDE ist (click auf dem Fenster,
//         Rückfall: kurz nach pointerup, falls der Browser keinen click mehr liefert).
//       - Danach eine Nachlauf-Sperre (NACHLAUF_MS): alle Tipp-Ereignisse außerhalb werden verschluckt.
//       - Mindest-Anzeigezeit (MINDEST_MS): ein Tipp, der genau in dem Moment kommt, in dem das Fenster
//         erscheint, war für einen Artikel gemeint – er wird verschluckt und schließt das Fenster NICHT
//         unbemerkt.
// 4) KC-KASSE-WARNFENSTER-BAR (16.12.2026, Wunsch Betreiber): „Baue im Warnfenster auch den Bar-Button inkl. Preis
//    und Barcode ein. Wenn der geklickt wird, wird der Kauf direkt abgeschlossen und man muss nicht 2× klicken.
//    Aber auch einen Button ‚Weiter verkaufen‘, wenn der Kunde noch etwas möchte.“
//    - Im Fenster stehen zwei Tasten: BAR (Betrag + derselbe QR-Code wie auf der BAR-Taste) und WEITER VERKAUFEN.
//    - BAR löst die ECHTE BAR-Taste aus (#payBtn.click()) – derselbe Abschluss, dieselben Prüfungen, kein zweiter Weg.
//    - WEITER VERKAUFEN schließt das Fenster, der Warenkorb bleibt, die Zeit beginnt neu.
//    - Ein Tipp auf die rote Fläche daneben tut nichts mehr (vorher schloss er das Fenster) – niemand tippt es aus
//      Versehen weg. Mindest-Anzeigezeit und Nachlauf-Sperre aus 3b) gelten unverändert auch für die Tasten.
// 5) KC-KASSE-WARNFENSTER-VERWERFEN (16.12.2026, Wunsch Betreiber): „Oben im Fenster, wenn noch kein Abschluss war, einen
//    Mülleimer einbauen bei ‚Verkauf abschließen‘, wenn der Kunde alles nicht will. Der muss genau so aussehen wie der
//    Mülleimer oben über dem Warenkorb. Mit Sicherheitsabfrage.“
//    - Oben rechts im Fenster: derselbe rote Mülleimer wie „Bon verwerfen“ (#voidBonBtn), gleiche Form und Farben,
//      1,6-mal so groß („Mach den Mülleimer etwas größer“).
//    - Er löst die ECHTE Taste aus (#voidBonBtn.click()) – dieselbe Rückfrage „Offenen Bon verwerfen?“, dasselbe Protokoll.
//      Bei „Abbrechen“ bleibt der Bon, die Zeit beginnt neu.
// 6) KC-KASSE-BON-ZEILE (18.12.2026, Wunsch Betreiber): „Wenn ja, dann auch oben im Warnfenster links neben den Mülleimer.“
//    Ist die Bon-Zeile im Warenkorb eingeschaltet (kc-bon-zeile.js), steht dieselbe Angabe (Bon · Kasse · Bediener ·
//    Datum Uhrzeit) oben im Fenster, links neben dem Mülleimer, mit derselben kräftigen Linie darunter. Nur Anzeige –
//    ein Tipp darauf tut nichts. Ausgeschaltet oder Baustein fehlt: das Fenster sieht aus wie bisher.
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
  const VORWARN_SEK = 5;          // so lange pulsiert BAR, bevor das rote Fenster kommt
  const NACHLAUF_MS = 400;        // Tipp-Sperre nach dem Wegtippen des Fensters
  const MINDEST_MS = 700;         // so lange bleibt das Fenster mindestens stehen
  const EIMER_FAKTOR = 1.6;       // Mülleimer im Warnfenster: so viel größer als „Bon verwerfen“ über dem Warenkorb
  const RUECKFALL_MS = 250;       // pointerup ohne click: so lange warten, dann trotzdem schließen
  const TIPP_ARTEN = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'dblclick', 'contextmenu'];
  let letzterTipp = Date.now();
  let alarmAn = false;
  let alarmSeit = 0;              // wann das Fenster erschienen ist
  let schliessenBeruehrung = false; // eine Berührung zum Schließen hat AUF dem Fenster begonnen
  let tippZiel = '';              // auf welcher Taste des Fensters die Berührung begonnen hat ('bar' | 'weiter' | '')
  let rueckfall = null;
  let sperreBis = 0;              // bis dahin werden Tipps außerhalb verschluckt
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
    alarm.innerHTML = '<button type="button" class="kc-aa-verwerfen" data-kc-aa="verwerfen" title="Offenen Bon verwerfen" aria-label="Offenen Bon verwerfen – Kunde möchte nichts"></button>'
      + '<div class="kc-aa-bon" hidden></div>'
      + '<div class="kc-aa-zeichen" aria-hidden="true">!</div>'
      + '<div class="kc-aa-titel">Verkauf abschließen !!!</div>'
      + '<div class="kc-aa-tasten">'
      + '<button type="button" class="kc-aa-bar" data-kc-aa="bar"><span class="kc-aa-bar-text"><b class="kc-aa-bar-titel">BAR</b><strong class="kc-aa-bar-betrag"></strong><small class="kc-aa-bar-klein">Verkauf sofort abschließen</small></span><canvas class="kc-aa-qr" width="116" height="116" aria-hidden="true"></canvas></button>'
      + '<button type="button" class="kc-aa-mehr" data-kc-aa="weiter"><b>➕ WEITER VERKAUFEN</b><small>Kunde möchte noch etwas</small></button>'
      + '</div>'
      + '<div class="kc-aa-text">Rückgeld, Konto, Gutschein: wie gewohnt rechts unten.</div>';
    // Alle Tipp-Ereignisse auf dem Fenster bleiben beim Fenster (nichts reicht zur Kasse durch).
    TIPP_ARTEN.forEach((art) => alarm.addEventListener(art, alarmTipp, { capture: true, passive: false }));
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
  // KC-KASSE-MEHR-EINSTELLUNGEN: Zeit direkt waehlen (Reiter "Einstellungen") - gleiche Wirkung wie der Zeit-Knopf.
  function setzeSekunden(n) {
    const v = Number(n);
    if (!STUFEN.includes(v)) return false;
    schreib(LAGER_SEK, v); schreib(LAGER_AN, '1');
    letzterTipp = Date.now(); alarmAus();
    hinweis('Erinnerung nach ' + v + ' Sekunden'); beschriften();
    return true;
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
  function alarmAn_() {
    if (alarmAn) return;
    alarmAn = true; alarmSeit = Date.now(); schliessenBeruehrung = false;
    alarm.hidden = false; doc.body.classList.add('kc-abschluss-alarm'); vorwarnung(false); ton();
  }
  // Die BAR-Taste im Fenster zeigt dasselbe wie die echte BAR-Taste: Art, Betrag und QR-Code.
  function barSpiegeln() {
    if (!alarm) return;
    const text = (id) => { const e = doc.getElementById(id); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
    const setze = (sel, t) => { const e = alarm.querySelector(sel); if (e && e.textContent !== t) e.textContent = t; };
    setze('.kc-aa-bar-titel', text('payModeTitle') || 'BAR');
    setze('.kc-aa-bar-betrag', text('grandTotal'));
    const quelle = doc.getElementById('checkoutQrMini'), ziel = alarm.querySelector('.kc-aa-qr');
    if (quelle && ziel && quelle.width && quelle.height) {
      try { if (ziel.width !== quelle.width) ziel.width = quelle.width; if (ziel.height !== quelle.height) ziel.height = quelle.height;
        const c = ziel.getContext('2d'); c.clearRect(0, 0, ziel.width, ziel.height); c.drawImage(quelle, 0, 0); ziel.hidden = false; } catch (e) { ziel.hidden = true; }
    } else if (ziel) ziel.hidden = true;
    // Bon-Zeile oben links neben dem Mülleimer – nur wenn sie im Warenkorb eingeschaltet ist.
    // Mit der Zeile rückt der Inhalt des Fensters unter sie (Klasse kc-aa-mit-bon), nichts überdeckt sich.
    const bz = global.KCBonZeile && typeof global.KCBonZeile.text === 'function' ? global.KCBonZeile : null;
    const bonLang = bz ? String(bz.text() || '') : '';
    const bon = alarm.querySelector('.kc-aa-bon');
    if (bon) {
      if (bon.hidden !== !bonLang) bon.hidden = !bonLang;
      alarm.classList.toggle('kc-aa-mit-bon', !!bonLang);
      bon.classList.toggle('kc-aa-bon-uhr', bonLang.indexOf('⚠') !== -1);   // Tablet-Uhr weicht ab: orange
      // Passt die lange Angabe nicht neben den Mülleimer, wird die Schrift kleiner; reicht das nicht, steht die Kurzform „Bon 0464 · 19:30“.
      // Gemessen wird nur, wenn sich Text oder Platz geändert haben (kein Umschreiben im Viertelsekundentakt).
      const merk = bonLang + '|' + bon.clientWidth;
      if (bonLang && bon.dataset.kcMerk !== merk) {
        bon.classList.remove('kc-aa-bon-klein'); bon.textContent = bonLang;
        if (bon.scrollWidth > bon.clientWidth + 1) bon.classList.add('kc-aa-bon-klein');        // erst kleinere Schrift …
        if (bon.scrollWidth > bon.clientWidth + 1) { bon.classList.remove('kc-aa-bon-klein'); bon.textContent = String(bz.text({ kurz: true }) || bonLang); }   // … dann Kurzform
        bon.dataset.kcMerk = bonLang + '|' + bon.clientWidth;
      }
    }
    // Wird das Fenster mit der Bon-Zeile zu hoch (kleines Tablet), weicht das Ausrufezeichen – die Tasten behalten ihren Platz.
    const engMerk = alarm.clientHeight + '|' + alarm.clientWidth + '|' + bonLang.length;
    if (alarm.clientHeight > 0 && alarm.dataset.kcEng !== engMerk) {
      alarm.classList.remove('kc-aa-eng');
      // Maß ist der letzte Inhalt (Hinweiszeile): ragt er unten aus dem Fenster, ist es zu eng. (Der leere Innenrand zählt nicht.)
      const letzte = alarm.querySelector('.kc-aa-text');
      const innenUnten = alarm.getBoundingClientRect().top + alarm.clientTop + alarm.clientHeight;
      if (bonLang && letzte && letzte.getBoundingClientRect().bottom > innenUnten + 1) alarm.classList.add('kc-aa-eng');
      alarm.dataset.kcEng = engMerk;
    }
    // Mülleimer im Fenster: geformt wie „Bon verwerfen“ über dem Warenkorb, aber EIMER_FAKTOR-mal so groß
    // (Betreiber 16.12.2026: „Mach den Mülleimer etwas größer“) – Seitenverhältnis und Bild bleiben gleich.
    const muster = doc.getElementById('voidBonBtn'), eimer = alarm.querySelector('.kc-aa-verwerfen');
    if (muster && eimer) {
      const r = muster.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        const b = Math.round(r.width * EIMER_FAKTOR) + 'px', h = Math.round(r.height * EIMER_FAKTOR) + 'px';
        const rund = Math.round((parseFloat(global.getComputedStyle(muster).borderRadius) || 6) * EIMER_FAKTOR) + 'px';
        if (eimer.style.width !== b) eimer.style.width = b;
        if (eimer.style.height !== h) eimer.style.height = h;
        if (eimer.style.borderRadius !== rund) eimer.style.borderRadius = rund;
        // Die Bon-Zeile endet vor dem Mülleimer und steht auf seiner Höhe.
        if (bon) {
          const frei = (Math.round(r.width * EIMER_FAKTOR) + 28) + 'px'; if (bon.style.right !== frei) bon.style.right = frei; if (bon.style.minHeight !== h) bon.style.minHeight = h;
          const oben = bon.hidden ? '' : (Math.round(r.height * EIMER_FAKTOR) + 24) + 'px'; if (alarm.style.paddingTop !== oben) alarm.style.paddingTop = oben;
        }
      }
    }
  }
  // Mülleimer im Fenster: Fenster zu, dann die ECHTE Taste „Bon verwerfen“ auslösen – deren Rückfrage ist die Sicherheitsabfrage.
  function verwerfen() {
    if (!alarmAn) return;
    alarmAus(); letzterTipp = Date.now();
    const eimer = doc.getElementById('voidBonBtn');
    if (eimer) eimer.click();
    sperreBis = Date.now() + NACHLAUF_MS;
  }
  // BAR im Fenster: Fenster zu, dann die ECHTE BAR-Taste auslösen (vor der Nachlauf-Sperre, sonst würde sie verschluckt).
  function abschliessen() {
    if (!alarmAn) return;
    alarmAus(); letzterTipp = Date.now();
    const bar = doc.getElementById('payBtn');
    if (bar) bar.click();
    sperreBis = Date.now() + NACHLAUF_MS;
  }
  function alarmAus() {
    alarmAn = false; schliessenBeruehrung = false; tippZiel = ''; clearTimeout(rueckfall); rueckfall = null;
    alarm.hidden = true; doc.body.classList.remove('kc-abschluss-alarm');
  }
  // Wegtippen: erst schließen, wenn die Berührung auf dem Fenster zu Ende ist – dann Nachlauf-Sperre.
  function wegtippen() {
    if (!alarmAn) return;
    alarmAus(); letzterTipp = Date.now(); sperreBis = Date.now() + NACHLAUF_MS;
  }
  function alarmTipp(ev) {
    ev.preventDefault(); ev.stopPropagation();
    const t = ev.type;
    if (t === 'pointerdown' || t === 'touchstart' || t === 'mousedown') {
      // In der Mindest-Anzeigezeit galt der Tipp einem Artikel: verschlucken, Fenster bleibt.
      if (Date.now() - alarmSeit < MINDEST_MS) { schliessenBeruehrung = false; return; }
      // Nur eine Berührung, die AUF einer der beiden Tasten beginnt, zählt – die rote Fläche daneben tut nichts.
      const taste = ev.target && ev.target.closest ? ev.target.closest('[data-kc-aa]') : null;
      tippZiel = taste ? taste.getAttribute('data-kc-aa') : '';
      schliessenBeruehrung = !!tippZiel; clearTimeout(rueckfall); rueckfall = null;
      return;
    }
    if (!schliessenBeruehrung) return;
    const ausfuehren = () => { const z = tippZiel; if (z === 'bar') abschliessen(); else if (z === 'weiter') wegtippen(); else if (z === 'verwerfen') verwerfen(); };
    if (t === 'click') { ausfuehren(); return; }
    if ((t === 'pointerup' || t === 'touchend' || t === 'mouseup') && !rueckfall) {
      rueckfall = setTimeout(() => { rueckfall = null; if (schliessenBeruehrung) ausfuehren(); }, RUECKFALL_MS);
    }
  }
  // Nachlauf-Sperre: läuft VOR allen Kassen-Handlern (window, capture) und verschluckt den Rest der Berührung.
  function nachlauf(ev) {
    if (Date.now() >= sperreBis) return;
    if (alarm && alarm.contains(ev.target)) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
  }
  // Vorwarnung: BAR-Knopf schwillt in den letzten VORWARN_SEK Sekunden auf und ab.
  function vorwarnung(an) {
    if (doc.body.classList.contains('kc-zahl-vorwarnung') !== an) doc.body.classList.toggle('kc-zahl-vorwarnung', an);
  }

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
    if (!offen || grenze <= 0) { alarmAus(); aus(); vorwarnung(false); letzterTipp = Date.now(); return; }
    if (pause()) { letzterTipp = Date.now(); vorwarnung(false); if (!alarmAn) { aus(); return; } }
    const rest = Math.max(0, grenze - (Date.now() - letzterTipp) / 1000);
    if (uhrLegen()) {
      uhr.hidden = false; doc.body.classList.add('kc-au-laeuft');
      uhr.classList.toggle('kc-au-knapp', rest <= Math.min(10, grenze / 3));
      uhr.classList.toggle('kc-au-null', alarmAn);
      uhr.querySelector('i').style.width = (alarmAn ? 0 : (rest / grenze) * 100) + '%';
      uhr.querySelector('.kc-au-sek').textContent = alarmAn ? 'JETZT' : Math.ceil(rest) + ' s';
    }
    vorwarnung(!alarmAn && rest > 0 && rest <= VORWARN_SEK);
    if (rest <= 0 && !pause()) alarmAn_();
    if (alarmAn) {
      barSpiegeln();
      const art = ersteSichtbare(['.kc-bereich.artikel', '#productGrid', '.sales-area']);
      if (art) legeAuf(alarm, art.r);
      else legeAuf(alarm, { left: global.innerWidth * 0.1, top: global.innerHeight * 0.15, width: global.innerWidth * 0.5, height: global.innerHeight * 0.5 });
    }
  }

  function start() {
    if (start.laeuft) return; start.laeuft = true;
    bauen();
    TIPP_ARTEN.forEach((art) => global.addEventListener(art, nachlauf, { capture: true, passive: false }));
    const tipp = () => { letzterTipp = Date.now(); };
    doc.addEventListener('pointerdown', tipp, true);
    doc.addEventListener('keydown', tipp, true);
    setInterval(() => { try { takt(); } catch (e) { console.warn('Abschluss-Erinnerung', e); } }, 250);
    let n = 0; const versuch = () => { if (schalter() || ++n > 60) return; setTimeout(versuch, 500); }; versuch();
    const more = doc.getElementById('moreDialog');
    if (more && global.MutationObserver) new MutationObserver(beschriften).observe(more, { attributes: true, attributeFilter: ['open'] });
  }
  global.KCAbschlussErinnerung = { pruefen: takt, alarmAus, sekunden, istAn, zeit: zeitWert, stufen: STUFEN.slice(), setzeSekunden, vorwarnSek: VORWARN_SEK, version: '1.5.0' };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(window);
