// KC Sync – Zentrale Stammdaten (Warengruppen/Artikel/Pakete) vom PC-Manager übernehmen.
//
// PC-Manager bleibt die einzige Pflegestelle für Warengruppen/Artikel/Preise/Pfand/Allergene/
// Bilder/Favoriten - die Kasse liest diese nur noch, bearbeitet sie nicht selbst (hatte ohnehin
// nie eine eigene Bearbeitungsoberfläche dafür). Dieses Skript läuft VOR app.js und schreibt den
// vom Manager-Companion abgerufenen Stand in genau die localStorage-Schlüssel, die app.js beim
// Start selbst schon liest ("kc_groups_v050"/"kc_products_v050") - dadurch ist an app.js selbst
// keine einzige Zeile Änderung nötig, die bestehende, bereits geprüfte Ladelogik bleibt unberührt.
//
// Bewusst mit kurzer Zeitgrenze und index.html wartet auf dieses Skript (siehe dort), bevor
// app.js überhaupt geladen wird - ein nicht erreichbarer Companion (z. B. ganz am Anfang, bevor
// je synchronisiert wurde) blockiert den Kassenstart dadurch nicht, es wird einfach mit dem
// bisherigen Stand (zuletzt zwischengespeichert oder die eingebauten Standardartikel) weitergemacht.
(function (global) {
  'use strict';
  const URL_STAMMDATEN = (global.KCSyncConnection?.buildUrl('/kc-sync-master-data')) || 'http://127.0.0.1:47391/kc-sync-master-data';

  // KC-SYNC-STAMMDATEN-SPARSAM (13.12.2026, Prüfbericht Kassenverkehr A2): bisher kamen jede Minute die kompletten Stammdaten
  // (bis 2 MB), auch wenn sich nichts geändert hatte. Jetzt schickt das Tablet die Kennung des zuletzt übernommenen Stands mit
  // (?stand=…); ist sie noch aktuell, antwortet der Kassen-Dienst nur „unverändert“. Die Kennung liegt NUR im Arbeitsspeicher:
  // nach jedem Neuladen kommt also wie bisher einmal alles. Spätestens jeder 10. Abruf (etwa alle 10 Minuten) holt trotzdem
  // alles und wendet es an wie bisher - die bisherige Selbstkorrektur bleibt erhalten. Ein älterer Kassen-Dienst kennt ?stand=
  // nicht und schickt immer alles; dann verhält sich das Tablet genau wie vorher.
  const VOLL_SPAETESTENS = 10;
  let bekannterStand = null;
  let abrufeSeitVoll = 0;
  function stammdatenUrl() {
    if (!bekannterStand || abrufeSeitVoll >= VOLL_SPAETESTENS - 1) return URL_STAMMDATEN;
    try { const u = new URL(URL_STAMMDATEN); u.searchParams.set('stand', bekannterStand); return u.toString(); }
    catch (e) { return URL_STAMMDATEN; }
  }

  async function holeUndUebernehmeStammdaten() {
    try {
      const antwort = await fetch(stammdatenUrl(), { signal: AbortSignal.timeout(2500) });
      if (!antwort.ok) return;
      const daten = await antwort.json();
      if (daten.unveraendert === true) {
        // Nur gültig, wenn es wirklich der Stand ist, den dieses Tablet schon übernommen hat - sonst beim nächsten Mal alles.
        if (bekannterStand && daten.stand === bekannterStand) abrufeSeitVoll++;
        else bekannterStand = null;
        return;
      }
      bekannterStand = null; // erst nach vollständiger Übernahme (unten) wieder gesetzt
      if (!daten.vorhanden) return; // Manager hat noch nie Stammdaten gesendet - bisheriger Stand bleibt
      if (Array.isArray(daten.groups) && daten.groups.length) localStorage.setItem('kc_groups_v050', JSON.stringify(daten.groups));
      if (Array.isArray(daten.articles) && daten.articles.length) localStorage.setItem('kc_products_v050', JSON.stringify(daten.articles));
      // 24.09.2026: ECHTER FUND - der PC-Manager sendet beim Stammdaten-Abgleich packages: [] mit;
      // das loeschte auf jeder Kasse ALLE Kombis. Wie bei Warengruppen/Artikeln nur eine gefuellte
      // Liste uebernehmen.
      if (Array.isArray(daten.packages) && daten.packages.length) localStorage.setItem('kc_packages_v100', JSON.stringify(daten.packages));
      kontenUebernehmen(daten.accounts);

      // Darstellung übernehmen: Knopfgrößen, Bild oder Text, Farben, welche Sondertasten es
      // gibt, Vereinsname, Bedienerliste. Das entscheidet der Betreiber, nicht das Gerät.
      //
      // WAS AUSDRÜCKLICH NICHT ÜBERNOMMEN WIRD - der Manager-Dienst filtert es bereits, hier
      // steht die zweite Sperre, weil ein Fehler an dieser Stelle teuer wäre:
      //   registerId/registerName - sonst meldet sich das Tablet als eine andere Kasse
      //   neuesLayout/Spiegelung  - die Anordnung wählt der Bediener für SEINE Schicht;
      //                             am nächsten Morgen steht sie ohnehin wieder auf Normal
      //   nextBon, Betriebszustand - gehört dem einzelnen Gerät
      if (daten.settings && typeof daten.settings === 'object') {
        const NICHT_UEBERNEHMEN = new Set(['registerId', 'registerName', 'neuesLayout',
          'spiegelModus', 'nextBon', 'trainingMode', 'rushMode', 'superAdminAccess', 'pinLockEnabled',
          'zeiterfassung']);   // eigener Weg, siehe unten - gehoert nicht in die Kasseneinstellungen
        // 12.10.2026 (KC-ZEITERFASSUNG-ZUGAENGE): Zugaenge der Stechuhr (Ausweis + Geburtstagscode, nur
        // Pseudonyme) vom PC-Manager. Abgelegt und gemeldet - uebernommen wird es in time-clock-pos.js.
        const zt = daten.settings.zeiterfassung;
        if (zt && zt.schema === 'KC_TIME_CLOCK_CONFIG_V1' && Array.isArray(zt.people) && zt.people.length) {
          try {
            const bisher = localStorage.getItem('kc_time_clock_zugaenge_stand_v1');
            // 09.12.2026: Der Stand umfasst auch den gemeinsamen Stempelstand (sharedState). Vorher galt nur
            // Paketkennung + Personenzahl - spaetere Stempel anderer Kassen kamen so nie an, und die Kasse
            // schlug nach einem Kommen an Kasse 2 an Kasse 1 erneut Kommen vor.
            const gemeinsam = JSON.stringify(Array.isArray(zt.sharedState) ? zt.sharedState : []);
            let pruef = 5381;
            for (let i = 0; i < gemeinsam.length; i++) pruef = ((pruef * 33) ^ gemeinsam.charCodeAt(i)) >>> 0;
            const stand = String(zt.packageId || '') + '|' + zt.people.length + '|' + gemeinsam.length + '.' + pruef.toString(36);
            if (bisher !== stand) {
              localStorage.setItem('kc_time_clock_zugaenge_eingang_v1', JSON.stringify(zt));
              localStorage.setItem('kc_time_clock_zugaenge_stand_v1', stand);
              global.dispatchEvent(new CustomEvent('kc-zeiterfassung-zugaenge'));
            }
          } catch (e) { /* Speicher gesperrt - beim naechsten Abgleich erneut */ }
        }
        try {
          const master = JSON.parse(localStorage.getItem('kc_master_v040') || '{}');
          let geaendert = false;
          for (const [schluessel, wert] of Object.entries(daten.settings)) {
            if (NICHT_UEBERNEHMEN.has(schluessel)) continue;
            if (JSON.stringify(master[schluessel]) === JSON.stringify(wert)) continue;
            // KC-DIVERS-SATZ-AN-KASSE (r137): Bonvorgabe des PC-Managers (Steuersatz für „Divers“) in die Bon-Einstellung der Kasse.
            // Nur wenn sie sich im PC-Manager geändert hat - eine spätere Änderung an der Kasse gilt bis zur nächsten im PC-Manager.
            // Ein leerer Satz beim allerersten Empfang löscht keinen an der Kasse eingestellten Satz.
            // KC-MWST-DARSTELLUNG-AN-KASSE (r140, E4): auch die MwSt-Darstellung (vat: peritem/block/none). Jedes Feld nur, wenn es sich
            // im PC-Manager geändert hat (Vergleich je Feld mit der zuletzt empfangenen Vorgabe); alle übrigen Bon-Felder der Kasse bleiben.
            if (schluessel === 'bonVorgabe') bonVorgabeAnwenden(master, wert);
            master[schluessel] = wert;
            geaendert = true;
          }
          if (daten.settings.cashMeasureSettings && typeof daten.settings.cashMeasureSettings === 'object') {
            localStorage.setItem('kc_cash_measure_settings_v1', JSON.stringify(daten.settings.cashMeasureSettings));
            global.dispatchEvent(new CustomEvent('kc-cash-measure-settings-updated',{detail:daten.settings.cashMeasureSettings}));
          }
          if (geaendert) {
            localStorage.setItem('kc_master_v040', JSON.stringify(master));
            // Die Kasse liest die Darstellung beim Start ein - damit die Änderung ohne
            // Neustart sichtbar wird, hier ausdrücklich anwenden lassen.
            global.applyMasterSettings?.();
            global.setSystemHint?.('Darstellung aktualisiert');
          }
        } catch (e) { /* Speicher gesperrt - beim nächsten Abgleich erneut */ }
      }
      nummernwechselAnwenden(daten.settings?.artikelNummernwechsel, daten.articles);
      // Vollständig übernommen: ab jetzt reicht beim nächsten Abruf „unverändert“.
      bekannterStand = typeof daten.stand === 'string' && daten.stand ? daten.stand : null;
      abrufeSeitVoll = 0;
    } catch (e) { /* Companion nicht erreichbar (z. B. offline) - zuletzt bekannter Stand bleibt gültig, kein Fehler für die Kasse */ }
  }

  // Konten für „Auf Konto“: eine Regel für den Stammdaten-Abgleich und die .kcpos-Datei (1.2.4). Nur eine gefüllte Liste zählt.
  function kontenUebernehmen(accounts) {
    if (!Array.isArray(accounts) || !accounts.length) return;
    const konten = JSON.stringify(accounts);
    // kc_account_master_v029 ist der von der Kontofunktion tatsächlich gelesene Schlüssel.
    // kc_accounts_v1 bleibt als kompatible Zweitschrift für ältere Diagnose-/Migrationswege.
    localStorage.setItem('kc_account_master_v029', konten);
    localStorage.setItem('kc_accounts_v1', konten);
  }

  // KC-NUMMERNWECHSEL-UEBERALL (r197): Wurde im PC-Manager die Nummer eines Artikels geändert, hingen Kombis und Angebote dieser
  // Kasse noch an der alten. Umgezogen wird nur, wenn es die neue Nummer im Artikelstamm gibt und die alte nicht mehr.
  // 1.2.4 (zwanzigste Prüfung): dieselbe Regel gilt in app.js für die mitgelieferten Kombis eines neuen Tablets und für die
  // .kcpos-Datei; auch das gewählte Bild einer Kombi (imageProductId, vorneProductId) zieht mit. Ergebnis: wurde etwas geändert?
  function nummernInListe(liste, wechsel, artikel) {
    if (!wechsel || typeof wechsel !== 'object' || !Array.isArray(liste) || !Array.isArray(artikel) || !artikel.length) return false;
    const da = new Set(artikel.map((a) => String(a?.id))), heute = (id) => (Object.prototype.hasOwnProperty.call(wechsel, id) && !da.has(String(id)) && da.has(String(wechsel[id])) ? wechsel[id] : id);
    let anders = false;
    liste.forEach((x) => {
      ['componentIds', 'productIds'].forEach((feld) => { if (!Array.isArray(x?.[feld])) return; const neu = x[feld].map(heute); if (neu.some((id, i) => id !== x[feld][i])) { x[feld] = neu; anders = true; } });
      ['imageProductId', 'vorneProductId'].forEach((feld) => { if (!x?.[feld]) return; const neu = heute(x[feld]); if (neu !== x[feld]) { x[feld] = neu; anders = true; } });
    });
    return anders;
  }
  function nummernwechselAnwenden(wechsel, artikel) {
    if (!wechsel || typeof wechsel !== 'object' || !Array.isArray(artikel) || !artikel.length) return;
    ['kc_packages_v100', 'kc_offers_v100'].forEach((schluessel) => {
      try {
        const liste = JSON.parse(localStorage.getItem(schluessel) || 'null'); if (!Array.isArray(liste)) return;
        if (nummernInListe(liste, wechsel, artikel)) localStorage.setItem(schluessel, JSON.stringify(liste));
      } catch (e) { /* Speicher voll oder gesperrt - beim nächsten Abgleich erneut */ }
    });
  }

  // Eine Regel für beide Wege (Stammdaten-Abgleich und .kcpos-Datei, r140): bonVorgabe des PC-Managers in die Bon-Einstellung
  // der Kasse. Jedes Feld nur, wenn es sich gegenüber der zuletzt empfangenen Vorgabe geändert hat; ein leerer Divers-Satz beim
  // allerersten Empfang löscht keinen an der Kasse eingestellten. Übrige Bon-Felder der Kasse bleiben. Ändert master.receipt;
  // master.bonVorgabe setzt der Aufrufer.
  function bonVorgabeAnwenden(master, wert) {
    const alt = master.bonVorgabe && typeof master.bonVorgabe === 'object' ? master.bonVorgabe : undefined;
    const w = wert && typeof wert === 'object' ? wert : {};
    const neu = typeof w.diversSatz === 'string' && /^(|0|7|19)$/.test(w.diversSatz) ? w.diversSatz : null;
    if (neu !== null && !(neu === '' && alt === undefined) && (alt === undefined || alt.diversSatz !== neu)) master.receipt = { ...(master.receipt || {}), diversSatz: neu };
    const vat = ['peritem', 'block', 'none'].includes(w.vat) ? w.vat : null;
    if (vat !== null && (alt === undefined || alt.vat !== vat)) master.receipt = { ...(master.receipt || {}), vat };
    return master;
  }
  global.KCMasterDataSync = { bereit: holeUndUebernehmeStammdaten(), aktualisieren: holeUndUebernehmeStammdaten, bonVorgabeAnwenden, nummernwechselAnwenden, nummernInListe, kontenUebernehmen };
  setInterval(holeUndUebernehmeStammdaten, 60000);
})(window);
