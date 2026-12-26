// Zeiterfassung an der Kasse - Kommen und Gehen per Mitgliedsausweis.
//
// GRUNDREGEL: an der Kasse gibt es KEINE Klarnamen. Weder beim Verkaufen noch beim Stempeln.
// Anne heisst hier ueberall "Einhorn". Die Zuordnung Klarname <-> Pseudonym liegt
// ausschliesslich im PC-Manager; zur Kasse wandert nur das Pseudonym. Beim Uebernehmen einer
// Personenliste wird ein evtl. mitgelieferter Klarname deshalb aktiv ersetzt (siehe
// anzeigenameFuer/uebernimmPersonen) - er wird hier gar nicht erst gespeichert.
//
// VERBINDUNG ZUM VERKAUF: eine Person, nicht zwei Listen. Die Mitgliedsnummer ist die Klammer -
// die Bedienerprofile der Kasse fuehren sie bereits mit (Einhorn = KC-0007), und der
// Mitgliedsausweis traegt im QR genau dieselbe Nummer. Wer sich einstempelt, wird dadurch
// automatisch zum gebuchten Bediener; beim Ausstempeln faellt die Kasse auf "Team" zurueck
// (falsch auf Team gebucht ist harmlos, falsch auf eine Person nicht).
//
// UHRZEIT: vorgeschlagen wird die erfasste Uhrzeit (seit 31.08.2026, frueher die volle halbe Stunde).
// Wer sie verstellt, bekommt den Vermerk „Von Hand auf … gestellt (erfasst …)“ (KC-TC-VERMERK-VON-HAND). Danebenliegend vier grosse Knoepfe
// (-15/-5/+5/+15) zum Nachstellen; bewusst Knoepfe statt Drehrad, das laesst sich am Stand mit
// kalten Fingern zuverlaessiger treffen. Der tatsaechliche Scanzeitpunkt bleibt in jedem Fall
// unveraendert als recordedAt erhalten, die angepasste Zeit steht daneben als effectiveAt.
(function (global) {
  'use strict';
  const VERSION = 'stempel-v11', CONFIG_KEY = 'kc_time_clock_config_v1', PEOPLE_KEY = 'kc_time_clock_people_v1';
  // KC-STEMPELN-UEBUNG-GETRENNT (r184, vierzehnte Prüfung): Kommen/Gehen in der Schulungskasse wurde als echte Arbeitszeit gespeichert
  // und an den Kassen-PC gemeldet. Übungs-Stempel tragen jetzt training:true, liegen in der Schulungskasse in einer eigenen Liste und
  // werden nie gemeldet. Echte und Übungs-Stempel zählen nie füreinander (auch nicht auf einem Schulungstablet über ?schulung=1).
  const EVENTS_KEY = global.KC_SCHULUNG_FEST === true ? 'kc_time_clock_events_schulung_v1' : 'kc_time_clock_events_v1';
  // KC-TRAININGSKNOPF-GETRENNT (r185, fünfzehnte Prüfung): gilt jetzt auch für den Trainingsknopf der echten Kasse. Dort bleiben echte,
  // noch nicht übertragene Buchungen trotzdem in der Meldung und im Export (nurUebungsGeraet).
  const nurUebungsGeraet = () => global.KC_SCHULUNG_FEST === true || global.KCSchulung?.stand?.()?.aktiv === true;
  const nurUebung = () => nurUebungsGeraet() || global.kcUebungJetzt?.() === true;
  const passend = (e) => (e?.training === true) === nurUebung();
  const core = global.KCTimeClockCore;
  if (!core) return;
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; } };
  // ECHTER FUND (Betreiber: "Ausweis erkannt (KC-0010), aber keine passende Person hinterlegt"):
  // die Stechuhr fuehrt ihre eigene Personenliste, getrennt von der Bedienerliste der Kasse,
  // und die startete bislang immer leer - sie erwartet eine Uebernahme vom PC-Manager
  // (uebernimmPersonen). Ohne PC-Manager in der Naehe (z.B. Schulung/Vorfuehrung) blieb jeder
  // Mitgliedsausweis unbekannt, obwohl dieselbe Nummer beim Bedieneranmelden laengst funktioniert.
  // Standardbesetzung deckt genau dieselben KC-00xx-Nummern ab wie die Bedienerliste (Pseudonyme,
  // keine Klarnamen - siehe Grundregel oben) und wird nur verwendet, solange keine echte
  // Personenliste vom PC-Manager uebernommen wurde.
  const STANDARD_PERSONEN=[
    ["kc-0001","Maja","KC-0001"],["kc-0002","Heidi","KC-0002"],["kc-0003","Puhbär","KC-0003"],
    ["kc-0004","Balu","KC-0004"],["kc-0005","Bibi","KC-0005"],["kc-0006","Willi","KC-0006"],
    ["kc-0007","Einhorn","KC-0007"],["kc-0008","Spock","KC-0008"],["kc-0009","Tigger","KC-0009"],
    ["kc-0010","Pumuckl","KC-0010"],["kc-0011","Wickie","KC-0011"],["kc-0012","Nemo","KC-0012"],
    ["kc-0013","Yoda","KC-0013"],["kc-0014","Bambi","KC-0014"],["kc-0015","Lillifee","KC-0015"],
    ["kc-0016","Maus","KC-0016"],["kc-0017","Sandmann","KC-0017"],["kc-0018","Simba","KC-0018"]
  ].map(([id,name,memberNo])=>({id,type:"member",displayName:name,credential:memberNo,active:true,role:"Mitglied"}));
  let config = read(CONFIG_KEY, {enabled:false,eventId:'WM-2026',allowBirthCode:true,allowManualTime:true});
  let people = read(PEOPLE_KEY, STANDARD_PERSONEN), events = read(EVENTS_KEY, []);
  events = Array.isArray(events) ? events.filter((e) => e && typeof e === 'object') : [];   // r184: ein leerer Eintrag brach das Stempeln ab
  let selected = null, source = 'id', erfasstAm = null, vorschlag = null;
  let schichtgrund = '';
  let stand = null;   // Buchungsstand der gescannten Person inkl. Vorschlag (KC-TC-RICHTUNGSWAHL)
  let planVorschlag = null;   // KC-TC-PLANZEIT: per Knopf gesetzte Dienstzeit (sonst null)
  // Gruende beim GEHEN. Bewusst sechs Stueck in zwei Reihen - genug fuer den echten Betrieb,
  // wenig genug, dass man sie ohne Lesen trifft. Beim Kommen gibt es bewusst keine Gruende:
  // dort stimmt die gerundete Zeit fast immer, und jeder Knopf mehr macht das Fenster langsamer.
  const GEH_GRUENDE = ['Krank geworden', 'Fr\u00fcher entlassen', 'Eigener Wunsch', 'L\u00e4nger geblieben', 'Abbau', 'Notfall'];
  const testAccess = global.KC_RUNTIME_FLAGS?.candidateTestAccess === true;
  // KASSE-EINE-KENNUNG: dieselbe Kennung wie Verkaeufe und Lebenszeichen (Kopplungs-Zettel), nicht der Kopfzeilen-Name
  const registerId = () => global.KCSyncConnection?.kasseId?.() || document.getElementById('registerName')?.textContent?.trim() || 'KASSE-01';
  const save = () => localStorage.setItem(EVENTS_KEY, JSON.stringify(events));
  const el = id => document.getElementById(id);
  const uhr = d => new Date(d).toLocaleTimeString('de-DE', {hour:'2-digit', minute:'2-digit'});
  const message = (text, tone = '') => {
    const node = el('tcPosMessage');
    if (node) { node.textContent = text; node.className = `tc-pos-message ${tone}`; }
  };

  // ---- Pseudonyme -----------------------------------------------------------------------
  // Bedienerprofile der Kasse holen (normalizeOperatorProfiles ist in app.js eine echte
  // function-Deklaration und haengt daher an window - anders als state/PRODUCTS, die mit
  // const/let deklariert sind und NICHT erreichbar waeren).
  function bedienerprofile() {
    try { return typeof global.normalizeOperatorProfiles === 'function' ? global.normalizeOperatorProfiles() : []; }
    catch (e) { return []; }
  }
  function profilZuMitgliedsnummer(memberNo) {
    if (!memberNo) return null;
    return bedienerprofile().find(p => p.memberNo && String(p.memberNo).trim() === String(memberNo).trim()) || null;
  }
  function teamProfil() {
    const alle = bedienerprofile();
    return alle.find(p => String(p.name).toLowerCase() === 'team') || alle[0] || null;
  }
  // Was an der Kasse angezeigt wird: Pseudonym, sonst die Mitgliedsnummer - niemals ein Klarname.
  function anzeigenameFuer(person) {
    const profil = profilZuMitgliedsnummer(person && person.credential);
    if (profil) return profil.name;
    return String((person && (person.credential || person.id)) || 'Unbekannt');
  }

  // ---- Uhrzeit --------------------------------------------------------------------------
  const HALBE_STUNDE = 30 * 60000;
  function rundeAufHalbeStunde(zeitpunkt) {
    return new Date(Math.round(new Date(zeitpunkt).getTime() / HALBE_STUNDE) * HALBE_STUNDE);
  }
  // ---- Drehfeld ------------------------------------------------------------------------
  // Zwei Rollen (Stunde / Minute in 5er-Schritten), die man mit dem Finger dreht. Die Mitte ist
  // durch ein farbiges Band markiert, dort steht der gewaehlte Wert. Antippen springt ebenfalls
  // dorthin - wer nicht scrollen mag, tippt einfach die Zahl an.
  const MINUTENSCHRITT = 5;
  let radBereit = false, radStumm = false;

  function baueRad(knoten, werte, formatiere) {
    knoten.innerHTML = '<div class="tc-fuell"></div>'
      + werte.map(v => `<div class="tc-wert" data-wert="${v}">${formatiere(v)}</div>`).join('')
      + '<div class="tc-fuell"></div>';
  }
  function radHoehe(knoten) {
    const erster = knoten.querySelector('.tc-wert');
    return erster ? erster.getBoundingClientRect().height : 64;
  }
  function setzeRad(knoten, wert) {
    const ziel = knoten.querySelector(`.tc-wert[data-wert="${wert}"]`);
    if (!ziel) return;
    radStumm = true;
    knoten.scrollTop = ziel.offsetTop - (knoten.clientHeight - ziel.clientHeight) / 2;
    markiereRad(knoten);
    setTimeout(() => { radStumm = false; }, 120);
  }
  function radWert(knoten) {
    const hoehe = radHoehe(knoten);
    const index = Math.round(knoten.scrollTop / hoehe);
    const werte = [...knoten.querySelectorAll('.tc-wert')];
    const treffer = werte[Math.max(0, Math.min(werte.length - 1, index))];
    return treffer ? Number(treffer.dataset.wert) : 0;
  }
  function markiereRad(knoten) {
    const aktiv = radWert(knoten);
    knoten.querySelectorAll('.tc-wert').forEach(w => w.classList.toggle('aktiv', Number(w.dataset.wert) === aktiv));
  }
  function radGedreht() {
    if (radStumm || !radBereit) return;
    const stunde = radWert(el('tcPosStunde'));
    const minute = radWert(el('tcPosMinute'));
    const neuerWert = new Date(vorschlag);
    neuerWert.setHours(stunde, minute, 0, 0);
    vorschlag = neuerWert;
    markiereRad(el('tcPosStunde')); markiereRad(el('tcPosMinute'));
    zeigeZeit();
  }
  function bereiteRaederVor() {
    const stundeRad = el('tcPosStunde'), minuteRad = el('tcPosMinute');
    if (!stundeRad || !minuteRad) return;
    const zweistellig = v => String(v).padStart(2, '0');
    baueRad(stundeRad, Array.from({length:24}, (_, i) => i), zweistellig);
    baueRad(minuteRad, Array.from({length: 60 / MINUTENSCHRITT}, (_, i) => i * MINUTENSCHRITT), zweistellig);
    [stundeRad, minuteRad].forEach(rad => {
      let zeitgeber = null;
      rad.addEventListener('scroll', () => {
        markiereRad(rad);
        clearTimeout(zeitgeber);
        zeitgeber = setTimeout(radGedreht, 90);
      });
      // Antippen statt scrollen
      rad.addEventListener('click', ereignis => {
        const wert = ereignis.target.closest('.tc-wert');
        if (!wert) return;
        setzeRad(rad, Number(wert.dataset.wert));
        setTimeout(radGedreht, 140);
      });
    });
  }
  // KC-TC-RAD-GLEICH-BUCHUNG (09.12.2026, Befund 04.12.): Scan 11:01 -> das Rad zeigte 11:00, gebucht wurde
  // aber 11:01, solange niemand das Rad bewegte. JETZT gilt: gebucht wird, was das Rad zeigt (naechster
  // 5-Minuten-Wert, aber NIE spaeter als der Scan - Regel vom 31.08.: keine Zeit vorschlagen, die noch nicht war;
  // eine Buchung in der Zukunft wuerde sonst vor Buchungen aus der App einsortiert). Abstand hoechstens 4:59 Min.,
  // also kein Korrekturgrund noetig. Die echte Scanzeit bleibt recordedAt. Weiterdrehen bleibt moeglich.
  function aufRadRaster(zeitpunkt) {
    const schritt = MINUTENSCHRITT * 60000, t = new Date(zeitpunkt).getTime();
    const naechster = Math.round(t / schritt) * schritt;
    return new Date(naechster > t ? Math.floor(t / schritt) * schritt : naechster);
  }
  // KC-TC-PLANZEIT (09.12.2026, Betreiber: "wer um 11:00 geplant ist und um 10:50 kommt, dreht auf 11:00"):
  // Die geplante Dienstzeit wird NICHT automatisch eingestellt - es gibt nur einen Knopf "Auf Dienstbeginn
  // 11:00 setzen" bzw. "Auf Dienstende ... setzen". Die Person entscheidet selbst; ohne Tipp bleibt die echte
  // Zeit. Daten aus dem vorhandenen Dienstplan der Kasse (KCDienstplanKasse), kein eigener Abruf.
  // Nur wenn: manuelle Zeit erlaubt, Name an dieser Kasse eindeutig, Schicht heute, hoechstens 30 Min. Abstand.
  const PLAN_FENSTER_MIN = 30;
  function planZeitFuer(kind) {
    if (!selected || !erfasstAm || !config.allowManualTime) return null;
    // Der Dienstplan kennt nur das Pseudonym (kc_core_pos_aliases) - dasselbe wie das Bedienerprofil.
    // Ohne Profil (Anzeige = Mitgliedsnummer) gibt es keinen sicheren Abgleich -> kein Knopf.
    const profil = profilZuMitgliedsnummer(selected.credential);
    const name = String(profil?.name || '').trim().toLowerCase();
    if (!name) return null;
    const gleichnamig = bedienerprofile().filter(x => String(x?.name || '').trim().toLowerCase() === name
      && String(x?.memberNo || '').trim() !== String(selected.credential || '').trim());
    if (gleichnamig.length) return null;   // Verwechslung ausgeschlossen: gleiches Pseudonym zweimal -> kein Knopf
    let schichten = [];
    try { schichten = global.KCDienstplanKasse?.schichten?.() || []; } catch (_) { schichten = []; }
    const scan = new Date(erfasstAm);
    const tag = `${scan.getFullYear()}-${String(scan.getMonth() + 1).padStart(2, '0')}-${String(scan.getDate()).padStart(2, '0')}`;
    let beste = null;
    for (const s of schichten) {
      if (!s || s.date !== tag || String(s.pseudonym || '').trim().toLowerCase() !== name) continue;
      const m = /^(\d{1,2}):(\d{2})/.exec(String(kind === 'in' ? s.start : s.end) || '');
      if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) continue;
      const zeit = new Date(scan); zeit.setHours(Number(m[1]), Number(m[2]), 0, 0);
      const abstand = Math.abs(zeit - scan) / 60000;
      if (abstand <= PLAN_FENSTER_MIN && (!beste || abstand < beste.abstand)) beste = {zeit, abstand};
    }
    return beste ? beste.zeit : null;
  }
  function zeigePlanKnopf() {
    const knopf = el('tcPosPlanZeit');
    if (!knopf) return;
    const kind = el('tcPosCommit')?.dataset.kind;
    const plan = planZeitFuer(kind);
    const gesetzt = !!(plan && planVorschlag && plan.getTime() === new Date(planVorschlag).getTime()
      && new Date(vorschlag).getTime() === plan.getTime());
    // Zeigt das Rad schon genau die Planzeit (ohne Tipp), braucht es keinen Knopf.
    knopf.hidden = !plan || (!gesetzt && new Date(vorschlag).getTime() === plan.getTime());
    if (knopf.hidden) return;
    const art = kind === 'in' ? 'Dienstbeginn' : 'Dienstende';
    knopf.textContent = gesetzt ? `✓ Auf ${art} ${uhr(plan)} gesetzt – zurück auf ${uhr(aufRadRaster(erfasstAm))}` : `Auf ${art} ${uhr(plan)} setzen`;
    knopf.classList.toggle('aktiv', gesetzt);
    knopf.dataset.plan = plan.toISOString();
  }
  function planKnopfGetippt() {
    const knopf = el('tcPosPlanZeit');
    if (!knopf || knopf.hidden || !knopf.dataset.plan) return;
    if (knopf.classList.contains('aktiv')) { planVorschlag = null; vorschlag = aufRadRaster(erfasstAm); }
    else { planVorschlag = new Date(knopf.dataset.plan); vorschlag = new Date(planVorschlag); }
    zeigeRaeder();
    zeigeZeit();
  }

  function zeigeRaeder() {
    // 08.10.2026 (Gesamtpruefung): auf den gerundeten ZEITPUNKT runden - vorher wurde aus 14:58 die
    // Anzeige 14:00 (Minute auf 00, Stunde blieb 14), und wer das Rad bewegte, buchte eine Stunde zu frueh.
    const d = new Date(Math.round(new Date(vorschlag).getTime() / (MINUTENSCHRITT * 60000)) * MINUTENSCHRITT * 60000);
    const minuteGerundet = d.getMinutes();
    radBereit = false;
    setzeRad(el('tcPosStunde'), d.getHours());
    setzeRad(el('tcPosMinute'), minuteGerundet);
    setTimeout(() => { radBereit = true; }, 200);
  }

  function zeigeZeit() {
    const abweichung = Math.round((new Date(vorschlag) - new Date(erfasstAm)) / 60000);
    const hinweis = el('tcPosZeitHinweis');
    if (hinweis) {
      hinweis.textContent = abweichung === 0
        ? `Erfasst um ${uhr(erfasstAm)}`
        : `Erfasst um ${uhr(erfasstAm)} · ${abweichung > 0 ? '+' : ''}${abweichung} Min.`;
    }
    const knopf = el('tcPosCommit');
    if (knopf) {
      const richtung = knopf.dataset.kind === 'in' ? 'KOMMEN' : 'GEHEN';
      knopf.textContent = `${richtung} um ${uhr(vorschlag)} buchen${schichtgrund ? ` · ${schichtgrund}` : ''}`;
      knopf.classList.toggle('tc-knopf-geht', knopf.dataset.kind === 'out');
    }
    zeigePlanKnopf();
  }

  // ---- Gruende beim Gehen ----------------------------------------------------------------
  function zeigeGruende(kind) {
    const feld = el('tcPosGruende');
    if (!feld) return;
    schichtgrund = '';
    if (kind !== 'out') { feld.hidden = true; feld.innerHTML = ''; return; }
    feld.hidden = false;
    feld.innerHTML = '<span class="tc-gruende-frage">Grund (optional)</span>'
      + GEH_GRUENDE.map(g => `<button type="button" class="tc-grund" data-grund="${g}">${g}</button>`).join('');
    feld.querySelectorAll('.tc-grund').forEach(knopf => {
      knopf.onclick = () => {
        // Nochmal antippen hebt die Auswahl wieder auf - kein Zurueck-Knopf noetig.
        const gleich = schichtgrund === knopf.dataset.grund;
        schichtgrund = gleich ? '' : knopf.dataset.grund;
        feld.querySelectorAll('.tc-grund').forEach(x => x.classList.toggle('aktiv', !gleich && x === knopf));
        zeigeZeit();
      };
    });
  }
  // Der Kern verlangt bei mehr als 5 Minuten Abweichung einen Korrekturgrund. Das ist richtig
  // und bleibt so - nur wird der Grund hier automatisch und wahrheitsgemaess gesetzt, statt das
  // Personal am Stand tippen zu lassen. Der echte Scanzeitpunkt bleibt ohnehin als recordedAt
  // erhalten, die Nachvollziehbarkeit wird also nicht schwaecher, sondern nur bequemer.
  // 06.12.2026 (Befund Markttag: um 20:35 auf 20:30 zurueckgedreht -> "Korrekturgrund erforderlich", nur 20:35
  // liess sich buchen): hier wurde die Abweichung auf ganze Minuten GERUNDET (20:35:20 -> 20:30 = 5 Min., kein
  // Grund), der Kern rechnet aber EXAKT (5,33 Min. > 5 -> Grund Pflicht) und lehnte ab. Jetzt dieselbe exakte
  // Rechnung wie im Kern - der Grund wird gesetzt, sobald der Kern ihn verlangt.
  function korrekturgrund() {
    const abweichung = Math.abs(new Date(vorschlag) - new Date(erfasstAm)) / 60000;
    if (abweichung <= 5) return '';
    if (planVorschlag && new Date(vorschlag).getTime() === new Date(planVorschlag).getTime()) {
      return `Auf die geplante Dienstzeit gesetzt (erfasst ${uhr(erfasstAm)}).`;
    }
    // 09.12.2026 (Befund Hansi: Maus 19:52 gescannt, gebucht 20:00 mit Vermerk „Automatisch … gerundet“ – das stimmte nicht):
    // vorgeschlagen wird seit 31.08. immer die erfasste Uhrzeit, jede Abweichung ist also von Hand eingestellt.
    // Der Vermerk sagt das jetzt ehrlich und nennt beide Zeiten (KC-TC-VERMERK-VON-HAND).
    return `Von Hand auf ${uhr(vorschlag)} gestellt (erfasst ${uhr(erfasstAm)}).`;
  }

  // ---- Oberflaeche ----------------------------------------------------------------------
  function mount() {
    const header = document.querySelector('.header-status');
    if (!header || el('timeClockBtn')) return;
    const button = document.createElement('button');
    button.id = 'timeClockBtn'; button.type = 'button'; button.className = 'header-tool-button time-clock-button';
    button.title = 'Kommen oder Gehen erfassen'; button.setAttribute('aria-label', button.title); button.innerHTML = '<svg class="kc-stechuhr-symbol" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 6.5V12l3.8 2.4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    // 23.09.2026 (Betreiber: "Uhrsymbol in der Stechuhr vergroessern, erkennt man kaum im Button"):
    // statt des kleinen Schriftzeichens eine klare Uhr, die den Knopf ausfuellt.
    header.insertBefore(button, el('menuBtn'));

    const dialog = document.createElement('dialog');
    dialog.id = 'timeClockDialog';
    dialog.innerHTML = `<form method="dialog" class="dialog-card tc-karte">
      <h2 class="tc-titel">Kommen &amp; Gehen</h2>

      <section id="tcPosSchritt1" class="tc-schritt">
        <p class="tc-anleitung">Ausweis scannen.<br><span class="tc-klein">Ausweis vergessen? Geburtstag als sechsstellige Zahl eingeben (TTMMJJ).</span></p>
        <input id="tcPosCredential" class="tc-eingabe" autocomplete="off" inputmode="none" placeholder="Ausweis scannen oder TTMMJJ">
        <div id="tcPosZiffern" class="tc-ziffern" aria-label="Zahlenfeld für den Geburtstag (TTMMJJ)">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(z => `<button type="button" data-ziffer="${z}">${z}</button>`).join('')}<button type="button" data-ziffer="weg" aria-label="Letzte Ziffer löschen">⌫</button><button type="button" data-ziffer="0">0</button><button type="button" data-ziffer="tastatur" aria-label="Tastatur einblenden" title="Tastatur einblenden">⌨️</button></div>
        <button type="button" id="tcPosIdentify" class="tc-knopf-gross">Weiter</button>
      </section>

      <section id="tcPosSchritt2" class="tc-schritt" hidden>
        <div class="tc-person"><span id="tcPosPseudonym" class="tc-pseudonym"></span><span id="tcPosRichtung" class="tc-richtung"></span></div>
        <div id="tcPosWahl" class="tc-wahl" role="radiogroup" aria-label="Kommen oder Gehen">
          <button type="button" id="tcPosWahlIn" class="tc-wahl-knopf tc-wahl-kommt" data-kind="in" role="radio" aria-checked="false">Kommt</button>
          <button type="button" id="tcPosWahlOut" class="tc-wahl-knopf tc-wahl-geht" data-kind="out" role="radio" aria-checked="false">Geht</button>
        </div>
        <p id="tcPosWahlHinweis" class="tc-wahl-hinweis" hidden></p>
        <div class="tc-drehfeld">
          <div class="tc-band" aria-hidden="true"></div>
          <div class="tc-rad" id="tcPosStunde" role="listbox" aria-label="Stunde" tabindex="0"></div>
          <div class="tc-doppelpunkt">:</div>
          <div class="tc-rad" id="tcPosMinute" role="listbox" aria-label="Minute" tabindex="0"></div>
        </div>
        <p id="tcPosZeitHinweis" class="tc-zeithinweis"></p>
        <button type="button" id="tcPosPlanZeit" class="tc-planzeit" hidden></button>
        <div id="tcPosGruende" class="tc-gruende" hidden></div>
        <button type="button" id="tcPosCommit" class="tc-knopf-gross tc-knopf-buchen"></button>
        <button type="button" id="tcPosZurueck" class="tc-knopf-flach">Andere Person</button>
      </section>

      <p id="tcPosMessage" class="tc-pos-message">Bereit.</p>
      <p id="tcPosOffen" class="tc-offen"></p>

      <section id="tcPosTestSetup" class="tc-pos-message warn" hidden><strong>Candidate-Testzugang anlegen</strong><p>Nur f\u00fcr diesen Teststand. Mitgliedsnummer und sechsstelligen Geburtstagscode TTMMJJ eingeben.</p><label>Mitgliedsnummer<input id="tcPosTestName" value="KC-0007"></label><label>Testcode TTMMJJ<input id="tcPosTestBirth" inputmode="numeric" maxlength="6" placeholder="TTMMJJ"></label><button type="button" id="tcPosCreateTest">Testzugang speichern</button></section>

      <div class="tc-pos-actions"><button type="button" id="tcPosExport">Tagesdaten exportieren</button><button value="cancel">Schlie\u00dfen</button></div>
    </form>`;
    document.body.append(dialog);

    button.onclick = () => { zurueckZuSchritt1(); dialog.showModal(); setTimeout(() => el('tcPosCredential').focus(), 50); };
    el('tcPosCredential').onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); identify(); } };
    // 26.11.2026 (Wunsch Betreiber: „wenn die Stechuhr gedrückt wird, wartet das Programm auf den Scan des QR-Codes – es könnte schon ein
    // Zahlenfeld eingeblendet werden, um bei Bedarf das Geburtsdatum einzugeben“): Zahlenfeld direkt unter dem Eingabefeld.
    // Der Scanner ist eine Tastatur und schreibt in das Feld, das gerade den Fokus hat. Darum nimmt das Zahlenfeld dem Eingabefeld
    // den Fokus NIE weg (pointerdown ohne Fokuswechsel) – der QR-Code klappt weiter jederzeit. inputmode="none": die Bildschirm-
    // tastatur verdeckt das Zahlenfeld nicht; ⌨️ blendet sie bei Bedarf ein (z. B. Mitgliedsnummer von Hand).
    // Sechs Ziffern über das Zahlenfeld = Geburtstag TTMMJJ → gleich weiter (wie „Weiter“).
    const ziffern = el('tcPosZiffern');
    ziffern.addEventListener('pointerdown', event => { if (event.target.closest('button')) event.preventDefault(); });
    ziffern.addEventListener('click', event => {
      const knopf = event.target.closest('button[data-ziffer]'); if (!knopf) return;
      const feld = el('tcPosCredential'), z = knopf.dataset.ziffer;
      if (z === 'tastatur') { feld.setAttribute('inputmode', 'text'); feld.blur(); setTimeout(() => feld.focus(), 30); return; }
      if (!/^\d*$/.test(feld.value)) feld.value = '';
      if (z === 'weg') feld.value = feld.value.slice(0, -1);
      else if (feld.value.length < 6) feld.value += z;
      feld.dataset.zahlenfeld = feld.value ? '1' : '';
      feld.focus();
      if (z !== 'weg' && feld.value.length === 6) identify();
    });
    // 28.11.2026 (Betreiber: „trotzdem muss der QR-Scan vom Barcode-Scanner erkannt werden“): Wurden schon Ziffern angetippt und
    // dann doch der Ausweis gescannt, stand vorher „1KC|0007|…“ im Feld – der Scan wurde nicht erkannt. Jetzt verwirft das erste
    // Zeichen vom Scanner (Tastatur) die angetippten Ziffern.
    el('tcPosCredential').addEventListener('keydown', event => {
      const feld = event.currentTarget;
      if (feld.dataset.zahlenfeld === '1' && event.key && event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) { feld.value = ''; feld.dataset.zahlenfeld = ''; }
    }, true);
    el('tcPosIdentify').onclick = identify;
    el('tcPosZurueck').onclick = zurueckZuSchritt1;
    el('tcPosPlanZeit').onclick = planKnopfGetippt;
    el('tcPosCommit').onclick = commit;
    // Umschalten von Hand: der Vorschlag hoert auf zu pulsieren, sobald jemand selbst waehlt.
    el('tcPosWahlIn').onclick = () => waehleRichtung('in', false);
    el('tcPosWahlOut').onclick = () => waehleRichtung('out', false);
    bereiteRaederVor();

    el('tcPosTestSetup').hidden = !testAccess || people.length > 0;
    el('tcPosCreateTest').onclick = () => {
      try {
        if (!/^\d{6}$/.test(el('tcPosTestBirth').value)) throw new Error('Bitte den Geburtstag als sechsstelligen Code TTMMJJ eingeben.');
        const memberNo = el('tcPosTestName').value.trim() || 'KC-0007';
        const person = core.normalizePerson({id:'TEST-HJK', displayName:memberNo, birthCode:el('tcPosTestBirth').value, credential:memberNo});
        people = [...people.filter(x => x.id !== person.id), person];
        config = Object.assign({}, config, {enabled:true, allowBirthCode:true});
        localStorage.setItem(CONFIG_KEY, JSON.stringify(config)); localStorage.setItem(PEOPLE_KEY, JSON.stringify(people));
        applyConfig();
        el('tcPosTestSetup').hidden = true;
        message(`Testzugang f\u00fcr ${anzeigenameFuer(person)} wurde angelegt. Jetzt ${person.birthCode} eingeben.`, 'ok');
        el('tcPosCredential').value = person.birthCode; el('tcPosCredential').focus();
      } catch (error) { message(error.message, 'warn'); }
    };
    el('tcPosExport').onclick = () => {
      if (nurUebungsGeraet()) { message('🎓 Übung: Es gibt keine echten Arbeitszeiten zu exportieren.', 'warn'); return; }
      const payload = core.makeEventDelta(events.filter((e) => e && e.training !== true), registerId());
      const blob = new Blob([JSON.stringify(payload, null, 2)], {type:'application/json'});
      const link = Object.assign(document.createElement('a'), {href:URL.createObjectURL(blob), download:`Zeiten_${registerId()}_${new Date().toISOString().slice(0,10)}.kctime`});
      link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000); message('Tagesdaten wurden exportiert.', 'ok');
    };
    applyConfig();
    zeigeOffeneZeiten();
    document.getElementById('importKCExchangeFile')?.addEventListener('change', importConfig, true);
  }

  function zurueckZuSchritt1() {
    selected = null; erfasstAm = null; vorschlag = null; schichtgrund = ''; stand = null; planVorschlag = null;
    if (el('tcPosSchritt1')) el('tcPosSchritt1').hidden = false;
    if (el('tcPosSchritt2')) el('tcPosSchritt2').hidden = true;
    if (el('tcPosCredential')) { el('tcPosCredential').value = ''; el('tcPosCredential').setAttribute('inputmode', 'none'); el('tcPosCredential').focus(); }
    if (el('tcPosCommit')) el('tcPosCommit').disabled = false;
    message('Bereit.');
  }

  /* BEFUND 31.08.2026: die Uhrtaste war IMMER sichtbar. Die Bedingung liess neben der
     Freigabe aus dem PC-Manager auch das Erprobungskennzeichen candidateTestAccess gelten,
     und das steht in shared/runtime-flags.js auf true. Auf einer frisch eingerichteten
     Kasse ohne jede Zeiterfassungs-Konfiguration stand die Taste damit im Kopf und
     oeffnete ein Fenster ohne eine einzige hinterlegte Person.
     JETZT: sichtbar, wenn der PC-Manager die Funktion freigegeben hat ODER wenn wirklich
     Personen hinterlegt sind (dann wurde sie offensichtlich eingerichtet). Das
     Erprobungskennzeichen allein reicht nicht mehr. */
  function applyConfig() {
    const button = el('timeClockBtn');
    if (button) button.hidden = !config.enabled && !(Array.isArray(people) && people.length);
    if (el('tcPosZiffern')) el('tcPosZiffern').hidden = config.allowBirthCode === false; // Zahlenfeld nur, wenn der Geburtstag hier erlaubt ist
  }

  // Personenliste uebernehmen. Ein mitgelieferter Klarname wird hier bewusst NICHT gespeichert -
  // an der Kasse steht ausschliesslich das Pseudonym (bzw. die Mitgliedsnummer, falls fuer die
  // Nummer noch kein Bedienerprofil hinterlegt ist).
  function uebernimmPersonen(liste) {
    return (liste || []).map(core.normalizePerson).map(person => Object.assign({}, person, {displayName: anzeigenameFuer(person)}));
  }

  async function importConfig(event) {
    const file = event.target.files && event.target.files[0]; if (!file) return;
    try {
      const payload = JSON.parse(await file.text());
      if (payload.schema !== 'KC_TIME_CLOCK_CONFIG_V1') return;
      config = payload.config || config;
      people = uebernimmPersonen(payload.people);
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config)); localStorage.setItem(PEOPLE_KEY, JSON.stringify(people));
      applyConfig();
      global.KCNotificationCore?.notify?.({message:'Zeiterfassung und Zug\u00e4nge wurden \u00fcbernommen.', type:'success'});
    } catch {}
  }

  // Erkennt das echte Koecheclub-QR-Format der Mitgliedsausweise (aus dem Verwaltungsprogramm):
  // "KNG|<Vereinsname>|<Mitgliedsnummer>|<interne ID>", z.B. "KNG|Koecheclub Werne|KC-0001|m_kc_0001".
  // Liefert die Mitgliedsnummer zurueck, gegen die abgeglichen wird - nicht die komplette
  // Zeichenkette, damit z.B. ein kuenftig geaenderter Vereinsname nichts kaputt macht.
  function parseKngQr(raw) {
    // Die Mitgliedsnummer wird aus dem GANZEN Code gezogen, nicht aus dem dritten Feld hinter
    // einem "|". Grund: ein Handscanner ist eine Tastatur; steht sein Tastaturlayout auf einer
    // anderen Sprache als das Tablet, kommt genau dieses Zeichen falsch an - und der Ausweis
    // waere unbrauchbar, obwohl die Nummer sauber gelesen wurde.
    const treffer = String(raw || '').match(/KC-\d{3,5}/i);
    if (treffer) return treffer[0].toUpperCase();
    if (!/^KNG\b/i.test(String(raw || ''))) return null;
    const memberNo = raw.split('|')[2] && raw.split('|')[2].trim();
    return memberNo || null;
  }

  // BEFUND beim Bauen der Mitgliedsausweise: Die Stechuhr erkannte nur den KNG-Ausweis oder
  // die eingetippte Mitgliedsnummer. Der QR-Code auf dem Mitgliedsausweis - derselbe, mit dem
  // man sich an der KASSE anmeldet - wurde hier abgewiesen. Ein Ausweis, der an einem Gerät
  // funktioniert und am anderen nicht, ist am Stand nicht erklärbar.
  //
  // Es wird bewusst nur ÜBERSETZT, nicht neu zugeordnet: aus der Bedienerkennung wird die
  // Mitgliedsnummer, und ab da läuft alles wie bisher.
  function parseBedienerQr(raw) {
    // Gross-/Kleinschreibung spielt keine Rolle: manche Scanner senden alles in Grossbuchstaben,
    // und ein eingeschaltetes Caps Lock am Tablet tut dasselbe.
    const s = String(raw || '').trim();
    // Gleiche Toleranz wie an der Kasse: mehrere Trennzeichen duerfen nicht stoeren
    // (gescannt wurde beim Betreiber "KCOPE1::team").
    if (!/^KCOPE1[\s:\-_.,;]*/i.test(s)) return null;
    const id = s.replace(/^KCOPE1[\s:\-_.,;]*/i, '').trim().toLowerCase();
    const profil = bedienerprofile().find(p => String(p.id).toLowerCase() === id);
    return (profil && profil.memberNo) ? String(profil.memberNo) : null;
  }

  function identify() {
    const raw = el('tcPosCredential').value.trim();
    const kngMemberNo = parseKngQr(raw) || parseBedienerQr(raw);
    const credential = kngMemberNo || raw;
    source = kngMemberNo ? 'qr' : /^\d{6}$/.test(raw) ? 'birth' : raw.startsWith('TC-') ? 'qr' : 'id';
    if (source === 'birth' && !config.allowBirthCode) return message('Geburtstagscode ist an dieser Kasse nicht freigegeben.', 'warn');
    const result = core.identify(people, credential);
    if (!result.ok) return message(kngMemberNo ? `Ausweis erkannt (${kngMemberNo}), aber keine passende Person hinterlegt.` : result.message, 'warn');

    selected = result.person;
    stand = ermittleStand();
    erfasstAm = new Date();
    /* BEFUND 31.08.2026: hier stand als Vorschlag die auf die volle halbe Stunde
       GERUNDETE Zeit. Wer um 10:50 gescannt hat, bekam "KOMMEN um 11:00 buchen"
       angeboten - also eine Zeit, die noch gar nicht war, mit bis zu 15 Minuten
       Abweichung nach oben. Das Pflichtenheft verlangt die aktuelle Uhrzeit als
       Standard, und wer die Uhr sieht, merkt den Unterschied sofort.
       JETZT: vorgeschlagen wird die erfasste Uhrzeit. Verstellen bleibt möglich
       (die beiden Räder), das war der eigentliche Zweck von allowManualTime. */
    // 09.12.2026 KC-TC-RAD-GLEICH-BUCHUNG: der 5-Minuten-Wert, den das Rad zeigt (nie spaeter als der Scan).
    vorschlag = aufRadRaster(erfasstAm);
    planVorschlag = null;

    el('tcPosPseudonym').textContent = anzeigenameFuer(selected);
    el('tcPosCommit').disabled = false;
    el('tcPosSchritt1').hidden = true;
    el('tcPosSchritt2').hidden = false;
    // Ohne Freigabe fuer manuelle Zeiten bleibt das Drehfeld gesperrt.
    el('tcPosSchritt2').querySelectorAll('.tc-rad').forEach(r => r.classList.toggle('gesperrt', !config.allowManualTime));
    zeigeRaeder();
    waehleRichtung(stand.plausibleKind, true);
  }

  // ---- Kommt / Geht waehlen (06.12.2026, KC-TC-RICHTUNGSWAHL) -----------------------------
  // Befund Markttag: "Marianne konnte sich nicht einbuchen. Es stand 'geht, angemeldet seit 14:15',
  // auf Kommen liess sich nicht umstellen." Vorher bestimmte allein die letzte Buchung die Richtung -
  // ein vergessenes Gehen vom Vortag sperrte die Person dauerhaft auf "Gehen".
  // JETZT: zwei Knoepfe, gruen "Kommt" und rot "Geht". Der plausibelste ist vorgewaehlt und pulsiert
  // (Kern: plausibleState). Ein Tipp auf den anderen schaltet um. Weicht die Wahl von der Reihenfolge
  // ab, wird NICHTS erfunden: das offene Kommen bleibt ohne Gehen (bzw. das Gehen ohne Kommen) und
  // steht im PC-Manager als Luecke zur Nacharbeit - der Hinweis unter den Knoepfen sagt das vorher.
  function ermittleStand() {
    const liste = buchungsstand();
    if (typeof core.plausibleState === 'function') return core.plausibleState(liste, selected.id, {staleAfterHours: config.staleAfterHours});
    const z = core.currentState(liste, selected.id);   // aelterer Kern: Verhalten wie bisher
    return Object.assign(z, {plausibleKind: z.nextKind, reason: '', stale: false, doubleScan: false});
  }
  function tagUndUhr(zeit) {
    const d = new Date(zeit), heute = new Date();
    if (d.toDateString() === heute.toDateString()) return uhr(d);
    return `${d.toLocaleDateString('de-DE', {weekday: 'short', day: '2-digit', month: '2-digit'})} ${uhr(d)}`;
  }
  function waehleRichtung(kind, alsVorschlag) {
    if (!stand) return;
    // Planzeit gilt nur fuer die Richtung, fuer die sie gesetzt wurde - beim Umschalten zurueck auf die echte Zeit.
    if (planVorschlag && el('tcPosCommit').dataset.kind && el('tcPosCommit').dataset.kind !== kind) {
      planVorschlag = null; vorschlag = aufRadRaster(erfasstAm); zeigeRaeder();
    }
    const commitKnopf = el('tcPosCommit');
    commitKnopf.dataset.kind = kind;
    el('tcPosRichtung').textContent = kind === 'in' ? 'kommt' : 'geht';
    // Pulsieren nur beim Vorschlag - und nicht beim moeglichen Doppelscan, da ist der Vorschlag unsicher.
    const pulsieren = alsVorschlag && !(kind === 'out' && stand.doubleScan);
    [['in', el('tcPosWahlIn')], ['out', el('tcPosWahlOut')]].forEach(([k, knopf]) => {
      const aktiv = k === kind;
      knopf.classList.toggle('aktiv', aktiv);
      knopf.classList.toggle('puls', aktiv && pulsieren);
      knopf.setAttribute('aria-checked', aktiv ? 'true' : 'false');
    });
    const seit = stand.last ? tagUndUhr(stand.last.effectiveAt) : '';
    let hinweis = '';
    if (kind === 'in' && stand.present) hinweis = `Offenes Kommen von ${seit} bleibt ohne Gehen und wird im PC-Manager als „Gehen fehlt“ markiert.`;
    else if (kind === 'out' && !stand.present) hinweis = 'Kein offenes Kommen – dieses Gehen wird im PC-Manager als „Kommen fehlt“ markiert.';
    else if (kind === 'out' && stand.stale) hinweis = `Achtung: das offene Kommen ist von ${seit} – Gehen jetzt ergäbe eine Schicht von ${Math.round((Date.now() - new Date(stand.last.effectiveAt)) / 3600000)} Stunden. Meist ist „Kommt“ richtig.`;
    else if (kind === 'out' && stand.doubleScan) hinweis = `Kommen wurde erst um ${seit} gebucht – doppelt gescannt? Dann einfach „Schließen“.`;
    const feld = el('tcPosWahlHinweis');
    feld.textContent = hinweis; feld.hidden = !hinweis;
    zeigeGruende(kind);
    zeigeZeit();
    message(kind === 'out' && stand.present ? `Angemeldet seit ${seit}.` : '');
  }

  // Nach dem Stempeln den gebuchten Bediener mitziehen: wer kommt, verkauft ab jetzt unter
  // seinem Pseudonym; wer geht, gibt an "Team" zurueck.
  function setzeBediener(person, kind) {
    try {
      const ziel = kind === 'in' ? profilZuMitgliedsnummer(person && person.credential) : teamProfil();
      if (ziel && typeof global.confirmOperator === 'function') global.confirmOperator(ziel, 'qr');
      return ziel ? ziel.name : null;
    } catch (e) { return null; }
  }

  function buchungsstand() {
    const shared=nurUebung() ? [] : config.sharedState || [];
    const remote=shared.filter(e=>e.member_no===selected?.credential &&
      String(e.event_id).replace(/^KC-/, '')===String(config.eventId).replace(/^KC-/, ''))
      .map(e=>({id:'REMOTE-'+e.id,personId:selected.id,kind:e.art,effectiveAt:e.zeit,
        recordedAt:e.erfasst_am,source:e.quelle}));
    return [...remote,...events.filter(passend)].sort((a,b)=>new Date(a.effectiveAt)-new Date(b.effectiveAt)||new Date(a.recordedAt)-new Date(b.recordedAt));
  }
  function commit() {
    try {
      if (!selected) throw new Error('Bitte zuerst den Ausweis scannen.');
      const kind = el('tcPosCommit').dataset.kind;
      const aktuell = core.currentState(buchungsstand(), selected.id);
      const event = core.createEvent({
        personId: selected.id, personType: selected.type, kind,
        recordedAt: erfasstAm, effectiveAt: vorschlag,
        registerId: registerId(), eventId: config.eventId, source,
        correctionReason: korrekturgrund(),
        shiftReason: schichtgrund,
        // Bewusst gewaehlte Abweichung von der Reihenfolge -> Luecke wird in der Buchung vermerkt.
        allowSequenceGap: kind !== aktuell.nextKind,
        suggestedKind: stand ? stand.plausibleKind : '',
      }, buchungsstand());
      event.credential=selected.credential;
      if (nurUebung()) event.training = true;
      const next=[...events,event];
      localStorage.setItem(EVENTS_KEY, JSON.stringify(next));
      events=next;
      zeigeOffeneZeiten();   // sofort auffrischen - auch wenn die Meldung gleich fehlschlaegt
      meldeZeiten();         // sofort melden; schlaegt es fehl, holt es der Zeittakt nach
      const pseudonym = anzeigenameFuer(selected);
      // KC Sync Live-Monitor: siehe kc-sync-live-event.js. NICHT awaited.
      // Bewusst das Pseudonym, nicht der Klarname - der ist hier ohnehin nicht vorhanden.
      if (global.KCSyncLiveEvent && !event.training) global.KCSyncLiveEvent.send('staff', {registerId:event.registerId, personName:pseudonym, kind:event.kind, effectiveAt:event.effectiveAt, shiftReason:event.shiftReason || ''});
      const bediener = setzeBediener(selected, kind);
      const aktion = kind === 'in' ? 'Kommen' : 'Gehen';
      message(`${event.training ? '🎓 Übung (keine echte Arbeitszeit) – ' : ''}${pseudonym}: ${aktion} um ${uhr(event.effectiveAt)} gespeichert.${event.shiftReason ? ` Grund: ${event.shiftReason}.` : ''}${bediener ? ` Bediener jetzt ${bediener}.` : ''}${event.sequenceGap ? (event.sequenceGap === 'gehen_fehlt' ? ' Fehlendes Gehen ist für den PC-Manager vermerkt.' : ' Fehlendes Kommen ist für den PC-Manager vermerkt.') : ''}`, 'ok');
      el('tcPosCommit').disabled = true;
      setTimeout(() => { const d = el('timeClockDialog'); if (d) d.close(); }, 1400);
    } catch (error) { message(error.message, 'warn'); }
  }

  // ---- Laufende Meldung an den Manager ---------------------------------------------------
  // GRUNDSATZ: Stunden duerfen nicht verloren gehen.
  // Bisher lagen die Zeiten ausschliesslich hier auf dem Tablet und mussten von Hand als Datei
  // exportiert und im Manager eingelesen werden. Vergisst das jemand am Markttag, sind die
  // Stunden weg.
  // Jetzt werden sie laufend gemeldet - aber HIER NICHT GELOESCHT. Gemerkt wird nur, welche
  // Buchungen der Manager bestaetigt hat. Dadurch liegen die Zeiten immer an zwei Stellen.
  // Geht eine Bestaetigung verloren, wird dieselbe Buchung einfach nochmal gemeldet; der
  // Manager erkennt sie an ihrer Kennung und legt sie kein zweites Mal an.
  const GEMELDET_KEY = 'kc_time_clock_gemeldet_v1';
  // Die Sammelstelle des Managers laeuft auf einem eigenen, festen Port (47392) - NICHT auf dem
  // Port des Kassen-Companions, den buildUrl() liefert. Der Rechner ist derselbe, nur der Port
  // unterscheidet sich. Fruehere Meldungen gingen an den Companion und liefen dort ins Leere.
  function managerUrl(pfad) {
    const host = global.KCSyncConnection?.config?.host || '127.0.0.1';
    return `http://${host}:47392${pfad}`;
  }
  const URL_MELDEN = managerUrl('/zeiterfassung/melden');
  let gemeldet = new Set(read(GEMELDET_KEY, []));

  function offeneEreignisse() {
    return nurUebungsGeraet() ? [] : events.filter(e => e && e.id && !e.training && !gemeldet.has(e.id));
  }

  async function meldeZeiten() {
    const offen = offeneEreignisse();
    if (!offen.length) return {gemeldet: 0, offen: 0};
    try {
      // Ueber den gemeinsamen Meldeweg (siehe kc-meldeweg.js): erst der zuverlaessige Kanal
      // ueber den Kassen-Companion - der funktioniert auch vom Tablet aus -, ersatzweise der
      // alte, nur-lokale Weg.
      const ergebnisWeg = await global.KCMeldeweg.melde('time_clock', '/zeiterfassung/melden',
        {registerId: registerId(), ereignisse: offen.map(e=>({...e,credential:e.credential || people.find(p=>p.id===e.personId)?.credential || ''}))});
      if (!ergebnisWeg.ok) { zeigeOffeneZeiten(); return {gemeldet: 0, offen: offen.length}; }
      // Ueber den Companion bestaetigt die Outbox die Uebernahme aller mitgegebenen Buchungen;
      // der alte Weg meldet einzeln zurueck, was angekommen ist.
      const ergebnis = ergebnisWeg.weg === 'companion'
        ? {angekommen: offen.map((e) => e.id)}
        : (ergebnisWeg.antwort || {angekommen: []});
      (ergebnis.angekommen || []).forEach(id => gemeldet.add(id));
      localStorage.setItem(GEMELDET_KEY, JSON.stringify([...gemeldet]));
      zeigeOffeneZeiten();
      return {gemeldet: (ergebnis.angekommen || []).length, offen: offeneEreignisse().length};
    } catch (e) {
      // Kein Netz, Manager aus - kein Problem: beim naechsten Versuch erneut. Die Anzeige muss
      // aber auch dann stimmen, sonst steht faelschlich "alles angekommen".
      zeigeOffeneZeiten();
      return {gemeldet: 0, offen: offen.length};
    }
  }

  // Sichtbar machen, wie viele Buchungen noch nicht beim Manager sind - damit niemand am
  // Markttag im Glauben nach Hause geht, alles sei uebertragen.
  function zeigeOffeneZeiten() {
    const anzeige = el('tcPosOffen');
    if (!anzeige) return;
    if (nurUebung()) { anzeige.textContent = '🎓 Übung – Zeitbuchungen zählen nicht als Arbeitszeit und werden nicht übertragen.'; anzeige.className = 'tc-offen ok'; return; }
    const offen = offeneEreignisse().length, echte = events.filter((e) => e && !e.training).length;
    anzeige.textContent = offen === 0
      ? `Alle ${echte} Zeitbuchungen sind beim Manager angekommen.`
      : `${offen} von ${echte} Zeitbuchungen noch nicht übertragen – sie bleiben gespeichert und werden automatisch nachgemeldet.`;
    anzeige.className = `tc-offen ${offen === 0 ? 'ok' : 'warn'}`;
  }

  // 12.10.2026 (KC-ZEITERFASSUNG-ZUGAENGE): Zugaenge fuer alle kommen vom PC-Manager ueber den
  // Stammdaten-Abgleich (kc-sync-master-data.js legt das Paket ab und meldet es). Das Paket ist massgeblich
  // (wer im Manager fuer die Veranstaltung ausgenommen ist, kann sich nicht mehr anmelden). Wer hier schon
  // unter derselben Mitgliedsnummer gefuehrt wird, behaelt seine interne Kennung - so bleibt jemand, der
  // gerade eingestempelt ist, eingestempelt. Klarnamen werden wie beim Datei-Weg nicht gespeichert.
  const ZUGAENGE_KEY = 'kc_time_clock_zugaenge_eingang_v1';
  function zugaengeAnwenden(paket) {
    if (!paket || paket.schema !== 'KC_TIME_CLOCK_CONFIG_V1' || !Array.isArray(paket.people) || !paket.people.length) return false;
    const neu = uebernimmPersonen(paket.people).map((p) => {
      const alt = p.credential && people.find((x) => x.credential === p.credential);
      return alt ? Object.assign({}, p, {id: alt.id}) : p;
    });
    config = Object.assign({}, config, paket.config || {}, {sharedState:paket.sharedState || []});
    people = neu;
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config)); localStorage.setItem(PEOPLE_KEY, JSON.stringify(people));
      localStorage.removeItem(ZUGAENGE_KEY);
    } catch (e) { /* Speicher gesperrt - beim naechsten Abgleich erneut */ }
    applyConfig();
    return true;
  }
  function zugaengeAusEingang() { const paket = read(ZUGAENGE_KEY, null); if (paket) zugaengeAnwenden(paket); }
  global.addEventListener('kc-zeiterfassung-zugaenge', () => zugaengeAusEingang());
  zugaengeAusEingang();

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  // Alle 30 Sekunden nachmelden, was noch offen ist.
  setInterval(meldeZeiten, 30000);
  setTimeout(meldeZeiten, 6000);
  global.KCTimeClockPOS = {
    version: VERSION, applyConfig, zugaengeAnwenden,
    // Fuer Pruefungen und spaetere Bausteine erreichbar gemacht:
    anzeigenameFuer, rundeAufHalbeStunde, uebernimmPersonen, profilZuMitgliedsnummer, teamProfil,
    meldeZeiten, offeneEreignisse: () => offeneEreignisse().map(e => e.id),
    gehGruende: () => GEH_GRUENDE.slice(), gewaehlterGrund: () => schichtgrund,
    richtung: () => (el('tcPosCommit') ? el('tcPosCommit').dataset.kind : ''), stand: () => (stand ? Object.assign({}, stand) : null),
    personen: () => people.map(p => Object.assign({}, p)), ereignisse: () => events.map(e => Object.assign({}, e)),
  };
})(window);
