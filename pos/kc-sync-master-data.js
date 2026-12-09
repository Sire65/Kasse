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

  async function holeUndUebernehmeStammdaten() {
    try {
      const antwort = await fetch(URL_STAMMDATEN, { signal: AbortSignal.timeout(2500) });
      if (!antwort.ok) return;
      const daten = await antwort.json();
      if (!daten.vorhanden) return; // Manager hat noch nie Stammdaten gesendet - bisheriger Stand bleibt
      if (Array.isArray(daten.groups) && daten.groups.length) localStorage.setItem('kc_groups_v050', JSON.stringify(daten.groups));
      if (Array.isArray(daten.articles) && daten.articles.length) localStorage.setItem('kc_products_v050', JSON.stringify(daten.articles));
      // 24.09.2026: ECHTER FUND - der PC-Manager sendet beim Stammdaten-Abgleich packages: [] mit;
      // das loeschte auf jeder Kasse ALLE Kombis. Wie bei Warengruppen/Artikeln nur eine gefuellte
      // Liste uebernehmen.
      if (Array.isArray(daten.packages) && daten.packages.length) localStorage.setItem('kc_packages_v100', JSON.stringify(daten.packages));
      if (Array.isArray(daten.accounts) && daten.accounts.length) {
        const konten = JSON.stringify(daten.accounts);
        // kc_account_master_v029 ist der von der Kontofunktion tatsächlich gelesene Schlüssel.
        // kc_accounts_v1 bleibt als kompatible Zweitschrift für ältere Diagnose-/Migrationswege.
        localStorage.setItem('kc_account_master_v029', konten);
        localStorage.setItem('kc_accounts_v1', konten);
      }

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
    } catch (e) { /* Companion nicht erreichbar (z. B. offline) - zuletzt bekannter Stand bleibt gültig, kein Fehler für die Kasse */ }
  }

  global.KCMasterDataSync = { bereit: holeUndUebernehmeStammdaten(), aktualisieren: holeUndUebernehmeStammdaten };
  setInterval(holeUndUebernehmeStammdaten, 60000);
})(window);
