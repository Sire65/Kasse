// KC Schulungsvideos – INHALTE (Themen und kleine Videos)                     KC-KASSE-SCHULUNGSVIDEOS-INHALT 0.4.1 · 16.12.2026
//
// Getrennt vom Abspieler (kc-schulungsvideos.js): hier stehen nur Texte und Fingerwege. Ein neues Video = ein neuer
// Eintrag in VIDEOS; eine Ueberarbeitung zaehlt "stand" hoch (die Bewertung zaehlt dann neu).
//
// Regeln fuer jedes Video (Betreiber: "kleine Videos, immer ein Thema, wie in der Club-App"):
// * ein Gedanke je Schritt, kurzer Satz, genau dabei tippt der Finger (tipp) – gesagt wird nur, was zu sehen ist
// * erwaehnte Knoepfe pulsieren (zeig)
// * NIE etwas buchen: BAR, STIMMT SO, Speichern, Bestaetigen beim Bon-Verwerfen werden nur gezeigt, nicht getippt
// * "uebung" verweist auf die passende Aufgabe der Uebungsliste
// * Einstellungen werden nur gezeigt, nie umgestellt (sie gelten fuer das Geraet und blieben sonst veraendert zurueck)
// * was sich im Video nicht ohne Buchung oder Verbindung zeigen laesst (Nachricht, Wechselgeld, Fenster "Verkauf
//   abschliessen", Fertigmachen), steht auf einer Tafel mit den Worten vom Bildschirm
//
// 0.4.0 (16.12.2026, KC-SCHULUNG-STAND-1216): an die Kasse vom 16.12.2026 angepasst – Mengenfenster, MEHR mit zwei
// Reitern, SONDER, Favoriten, Kopfzeile; neu: Einstellungen, SONDER (gratis und Rabatt), Erinnerung, gruener Haken,
// Fertigmachen und das Thema "Rund um die Kasse" (Kommen und Gehen, Nachricht, Wechselgeld, Kamera).
// 0.4.1 (16.12.2026, KC-SCHULUNG-STAND-1216B): Stand vom Abend des 16.12.2026 – Scanner-Lampe, Akku-Warnung, Meldung bei
// Mengenaenderung, RABATT-Taste rot und pulsierend, Papierkorb im Fenster "Verkauf abschliessen", SONDER in Stosszeiten,
// Kreuz und Abbrechen schliessen jedes Fenster.
//
// Station: { wer: 'laura'|'marc', x: Text, tipp?: Waehler | [Waehler…], zeig?: [Waehler…], tafel?: HTML,
//            vor?: async () => vorbereiten (ohne Finger), tun?: async F => besondere Vorfuehrung }
(function (global) {
  'use strict';
  global.KCSchulungsvideoInhalt = function (H) {
    const {tafel, el, warte, alleFensterZu, artikel, gruppe, variante, info, lege} = H;

    const THEMEN = [
      {id: 'oberflaeche', sym: '🖥️', t: 'Oberfläche'},
      {id: 'verkaufen', sym: '🛒', t: 'Verkaufen'},
      {id: 'rueckgeld', sym: '💶', t: 'Rückgeld & Bezahlen'},
      {id: 'entnahmen', sym: '💸', t: 'Entnahmen'},
      {id: 'rundum', sym: '🧑‍🍳', t: 'Rund um die Kasse'}
    ];

    // Mengenfenster neben den Kacheln (kc-mengenfenster.js) und Zeilen im Reiter „Einstellungen“ unter MEHR
    const menge = was => `#kcMenge [data-km="${was}"]`;
    const mengeZahl = z => `#kcMenge [data-km-zahl="${z}"]`;
    const zeile = id => `#kcMehrEinst [data-kc-zeile="${id}"]`;
    const hin = waehler => async () => { const n = document.querySelector(waehler); if (n) n.scrollIntoView({block: 'center'}); await warte(300); };
    const kameraHinweisZu = () => { const n = el('kcKameraAnleitung'); if (n) n.remove(); };

    const VIDEOS = [
      {id:'v-haendlerausweis',stand:'1',thema:'verkaufen',sym:'🪪',t:'Händler-Ausweis und Gesamtrabatt',u:'Ausweis scannen, 10 % übernehmen und bei Bedarf ändern',
        st:[
          {wer:'laura',x:'Der Händler zeigt seinen Ausweis. Scanne den QR-Code. Die Kasse prüft das Marktjahr, den Prüfcode und ob der Ausweis gesperrt ist.'},
          {wer:'marc',x:'Ein gültiger Ausweis öffnet den Einkaufswagen und setzt 10 Prozent Gesamtrabatt. Du kannst den Ausweis schon vor dem ersten Artikel scannen.'},
          {wer:'laura',x:'Speisen und Getränke erhalten den Rabatt. Pfand bleibt vollständig zu bezahlen. Der Rabatt steht unten als Gesamtrabatt.',zeig:['#discountDisplay']},
          {wer:'marc',x:'Über RABATT kannst du den Prozentsatz ändern oder den Rabatt entfernen. Noch einmal derselbe Ausweis verändert deine Einstellung nicht.',zeig:['#discountBtn']},
          {wer:'laura',x:'Nach Bezahlung oder Bon-Abbruch ist der Rabatt wieder gelöscht. Für den nächsten Händler wird neu gescannt.'},
          {wer:'marc',x:'Den Musterausweis Nummer 000 mit Prüfcode MSTR kannst du ausschließlich im Trainingsmodus ausprobieren. Fehlt die Ausweisliste, bitte die Stammdaten abgleichen.'}
        ]},
      // ===================================== 🖥️ OBERFLÄCHE =====================================
      {id: 'o-kopfzeile', stand: '3', thema: 'oberflaeche', sym: '🔝', t: 'Kopfzeile und Lampen', u: 'Was oben steht und was die Lampen sagen (ca. 1 Min.)',
        st: [
          {wer: 'laura', x: 'Hallo, ich bin Laura. Ich zeige dir die Kopfzeile der Kasse.', zeig: ['.app-header']},
          {wer: 'laura', x: 'Oben links wählst du die Warengruppen: Getränke, Speisen, Pfand und mehr.', zeig: ['#categories']},
          {wer: 'marc', x: 'Die Lampen zeigen: Gerät, Sicherung und Online. An der echten Kasse ist die vierte Lampe der Scanner. Grün heißt: alles in Ordnung.', zeig: ['#kcLedBlock']},
          {wer: 'laura', x: 'Die Scanner-Lampe ist grau, wenn eine halbe Stunde nichts gescannt wurde. Ein Tipp auf sie öffnet den Scanner-Test.', zeig: ['#kcLedBlock']},
          {wer: 'marc', x: 'Ist eine Lampe nicht grün, kassierst du trotzdem weiter. Die Kasse speichert alles auf dem Gerät.', zeig: ['#kcLedBlock']},
          {wer: 'laura', x: 'Daneben: das Programm, das Schloss, der Kassenton, die Uhr zum Kommen und Gehen und der Dienstplan.', zeig: ['#kcProgramStatusBtn', '#screenLockBtn', '#cashSoundBtn', '#timeClockBtn', '#dienstplanBtn']},
          {wer: 'marc', x: 'Ganz rechts sind das Menü und der Ausgang.', zeig: ['#menuBtn', '#headerExitBtn']},
          {wer: 'laura', x: 'Unter der Kopfzeile steht die Meldungszeile. Dort sagt dir die Kasse, was sie gerade getan hat.', zeig: ['#systemHint']}
        ]},
      {id: 'o-warengruppen', stand: '2', thema: 'oberflaeche', sym: '🗂️', t: 'Warengruppen', u: 'Zwischen Getränken, Speisen und Kombis wechseln (ca. 1 Min.)', uebung: 'Aufgabe 2 und 8',
        st: [
          {wer: 'marc', x: 'Die Artikel sind nach Warengruppen sortiert. Die Zahl zeigt, wie viele Artikel darin sind.', zeig: ['#categories']},
          {wer: 'marc', x: 'Tippe auf Speisen.', tipp: gruppe('Speisen')},
          {wer: 'laura', x: 'Jetzt siehst du Grünkohl, Eintopf, Kartoffeln und Mettwurst.', zeig: ['#productGrid']},
          {wer: 'laura', x: 'Unter Favoriten stehen die Artikel, die an dieser Kasse am meisten verkauft werden. Ausverkaufte Artikel fehlen dort.', tipp: gruppe('Favoriten')},
          {wer: 'marc', x: 'Und zurück zu den Getränken.', tipp: gruppe('Getränke')}
        ]},
      {id: 'o-kacheln', stand: '2', thema: 'oberflaeche', sym: '🟦', t: 'Artikelkacheln lesen', u: 'Preis, i für Infos und das blaue Plus (ca. 1 Min.)', uebung: 'Aufgabe 46',
        vor: async () => H.gruppeWaehlen('Getränke'),
        st: [
          {wer: 'laura', x: 'Jede Kachel ist ein Artikel. Unten links steht der Preis – bei Getränken im Glas mit Pfand.', zeig: [artikel('Glühwein rot')]},
          {wer: 'laura', x: 'Das kleine i zeigt Infos und Allergene.', tipp: info('Glühwein rot')},
          {wer: 'marc', x: 'Hier stehen Zutaten und Allergene. Damit beantwortest du Fragen der Gäste.', zeig: ['#productInfoDialog .dialog-card', 'dialog[open] .dialog-card']},
          {wer: 'marc', x: 'Das blaue Plus öffnet die Varianten, zum Beispiel einen Schuss Rum.', vor: async () => alleFensterZu(), zeig: [variante('Glühwein rot')]},
          {wer: 'laura', x: 'Ein Tipp auf die Kachel selbst legt den Artikel in den Warenkorb.', tipp: artikel('Glühwein rot')},
          {wer: 'laura', x: 'Die Kachel bekommt einen grünen Haken mit der Menge. So siehst du, was schon im Warenkorb liegt.', zeig: [artikel('Glühwein rot')]}
        ]},
      {id: 'o-warenkorb', stand: '2', thema: 'oberflaeche', sym: '🧺', t: 'Der Warenkorb', u: 'Mengenfenster, Zeilen und Gesamtbetrag (ca. 1 Min.)',
        st: [
          {wer: 'marc', x: 'Rechts ist der Warenkorb. Tippe auf Glühwein rot.', tipp: artikel('Glühwein rot')},
          {wer: 'marc', x: 'Über dem Warenkorb öffnet sich das Mengenfenster. Dort steht der Artikel mit dem Preis.', zeig: ['#kcMenge']},
          {wer: 'laura', x: 'Mit der Tür schließt du das Mengenfenster. Nach kurzer Zeit geht es auch von selbst zu.', tipp: menge('zu')},
          {wer: 'laura', x: 'Jetzt siehst du die Zeile im Warenkorb: halbe Portion, Minus, Plus und der rote Papierkorb.', zeig: ['.cart-row [data-a="half"]', '.cart-row [data-a="minus"]', '.cart-row [data-a="plus"]', '.cart-row [data-a="delete"]']},
          {wer: 'marc', x: 'Oben die Mengenknöpfe von eins bis sechs.', zeig: ['#cartQuantityBar']},
          {wer: 'marc', x: 'Unten steht, was der Gast bezahlen muss.', zeig: ['#grandTotal']}
        ]},
      {id: 'o-bar-rueckgeld', stand: '1', thema: 'oberflaeche', sym: '💶', t: 'BAR und RÜCKGELD', u: 'Die beiden Wege zum Bezahlen (ca. 1 Min.)', uebung: 'Aufgabe 1 und 18',
        vor: async () => lege('Glühwein rot'),
        st: [
          {wer: 'laura', x: 'Zum Bezahlen gibt es zwei Wege.', zeig: ['#payBtn', '#kcZahlenTaste']},
          {wer: 'laura', x: 'Gibt der Gast passend, tippst du auf BAR. Das schließt den Bon ab.', zeig: ['#payBtn']},
          {wer: 'marc', x: 'Gibt der Gast mehr, tippst du auf RÜCKGELD.', tipp: '#kcZahlenTaste'},
          {wer: 'marc', x: 'Hier tippst du die Scheine und Münzen an. Die Kasse rechnet das Rückgeld aus.', zeig: ['#banknotes', '#coins']},
          {wer: 'laura', x: 'Mit dem Pfeil unten links geht es zurück zur Kasse.', tipp: '#kcZahlenZurueckTaste'}
        ]},
      {id: 'o-mehr', stand: '3', thema: 'oberflaeche', sym: '•••', t: 'MEHR: weitere Funktionen', u: 'Wo die weiteren Funktionen sind (ca. 1 Min.)',
        st: [
          {wer: 'marc', x: 'Was nicht auf der Hauptseite ist, findest du unter Mehr.', tipp: '#moreBtn'},
          {wer: 'marc', x: 'Oben siehst du zwei Reiter: Funktionen und Einstellungen. Funktionen ist immer zuerst offen.', zeig: ['#moreDialog [data-kc-reiter]']},
          {wer: 'laura', x: 'Unter Geld: Entnahme, Trinkgeld, Pfandrückgabe, Gutschein und Wertmarke.', zeig: ['#moreDialog [data-action="withdraw"]', '#moreDialog [data-action="tip"]', '#moreDialog [data-action="deposit"]', '#moreDialog [data-action="gutschein"]', '#moreDialog [data-action="wertmarke"]']},
          {wer: 'laura', x: 'Darunter die Reklamation. Personal, Helfer und Rabatt findest du auf der Kasse unter SONDER.', zeig: ['#moreDialog [data-action="reklamation"]']},
          {wer: 'marc', x: 'An der echten Kasse steht hier auch Feierabend. Damit wird abends der Kassen-PC heruntergefahren.',
            tun: async () => { const b = el('kcFeierabendBtn'); if (b) b.classList.add('kc-sv-puls'); await warte(1200); }},
          {wer: 'marc', x: 'Bon und Übersicht: letzter Bon, X-Bericht, Kontostände, Währungsrechner und Bediener wechseln.', vor: hin('#moreDialog [data-action="xbericht"]'),
            zeig: ['#moreDialog [data-action="lastbon"]', '#moreDialog [data-action="xbericht"]', '#accountBalanceOpen', '#moreDialog [data-action="currency"]', '#moreDialog [data-action="operator"]']},
          {wer: 'laura', x: 'Ganz unten liest die Kamera einen Code. Und hier sind auch diese Schulungsvideos.', vor: hin('#kcKameraBtn'), zeig: ['#kcKameraBtn', '#kcKameraGalerieBtn', '#kcSvMehrBtn']},
          {wer: 'laura', x: 'Mit Schließen geht es zurück zur Kasse. Das Kreuz und Abbrechen schließen jedes Fenster, ohne etwas zu speichern.', tipp: '#moreDialog button[value="close"]'}
        ]},
      {id: 'o-einstellungen', stand: '2', thema: 'oberflaeche', sym: '⚙️', t: 'Einstellungen für deine Kasse', u: 'Was du unter MEHR selbst einstellen kannst (ca. 1½ Min.)', uebung: 'Aufgabe 75 und 81',
        st: [
          {wer: 'laura', x: 'Manches stellst du dir selbst ein. Tippe auf Mehr.', tipp: '#moreBtn'},
          {wer: 'laura', x: 'Dann oben auf Einstellungen.', tipp: '#moreDialog [data-kc-reiter="einstellungen"]'},
          {wer: 'marc', x: 'Alles hier gilt nur für diese Kasse. Ein Tipp schaltet sofort um. Speichern musst du nicht.', zeig: ['#kcMehrEinst .kc-me-hinweis']},
          {wer: 'marc', x: 'Artikel nebeneinander: drei, vier oder automatisch. Bei vier sind die Kacheln kleiner, und du blätterst weniger.', zeig: [zeile('spalten') + ' button']},
          {wer: 'laura', x: 'Ansicht: normal, schmal oder linkshändig.', zeig: [zeile('ansicht') + ' button']},
          {wer: 'laura', x: 'Kopfzeile klein: Dann bleiben oben nur die Lampen, die Taste Leiste und der Ausgang. Die Meldungen werden größer.', zeig: [zeile('kopf') + ' button']},
          {wer: 'marc', x: 'Akku-Warnung: Fällt der Akku auf diesen Wert und das Tablet lädt nicht, zeigt die Kasse ein Fenster. Danach blinken ein roter Rahmen und ein Akku-Zeichen, bis das Ladegerät angeschlossen ist.', zeig: [zeile('akku') + ' button']},
          {wer: 'marc', x: 'Darunter: Mengenfenster und grüner Haken, jeweils an oder aus.', vor: hin(zeile('haken')), zeig: [zeile('menge') + ' button', zeile('haken') + ' button']},
          {wer: 'marc', x: 'Die Erinnerung Verkauf abschließen: an oder aus, und nach wie vielen Sekunden sie kommt.', vor: hin(zeile('erinnerungZeit')), zeig: [zeile('erinnerung') + ' button', zeile('erinnerungZeit') + ' button']},
          {wer: 'laura', x: 'Ganz unten: Zum Fertigmachen, mit großem und kleinem Fenster.', vor: hin(zeile('fertigKlein')), zeig: [zeile('fertig') + ' button', zeile('fertigGross') + ' button', zeile('fertigKlein') + ' button']},
          {wer: 'laura', x: 'Im Video stelle ich nichts um. Mit Schließen geht es zurück zur Kasse.', tipp: '#moreDialog button[value="close"]'}
        ]},

      // ===================================== 🛒 VERKAUFEN =====================================
      {id: 'v-ein-artikel', stand: '2', thema: 'verkaufen', sym: '🍷', t: 'Einen Artikel verkaufen', u: 'Antippen, BAR – fertig (ca. 1 Min.)', uebung: 'Aufgabe 1 und 2',
        st: [
          {wer: 'laura', tafel: tafel('frage', '🗣️ Der Gast sagt', ['„Einen roten Glühwein, bitte.“']), x: 'Der Gast sagt: Einen roten Glühwein, bitte.'},
          {wer: 'laura', x: 'Tippe auf Glühwein rot.', tipp: artikel('Glühwein rot')},
          {wer: 'marc', x: 'Daneben öffnet sich das Mengenfenster. Der Glühwein kostet fünf Euro fünfzig. Darin sind zwei Euro Glaspfand.', zeig: ['#kcMenge', '#grandTotal']},
          {wer: 'marc', x: 'Gibt der Gast passend, tippst du auf BAR. Fertig. Hier im Video schließe ich nicht ab.', zeig: ['#payBtn']}
        ]},
      {id: 'v-warengruppen', stand: '2', thema: 'verkaufen', sym: '🍲', t: 'Getränk und Essen', u: 'Artikel aus zwei Warengruppen (ca. 1 Min.)', uebung: 'Aufgabe 8',
        st: [
          {wer: 'laura', tafel: tafel('frage', '🗣️ Der Gast sagt', ['„Einen roten Glühwein und einen Grünkohl.“']), x: 'Der Gast möchte einen roten Glühwein und einen Grünkohl.'},
          {wer: 'laura', x: 'Erst Glühwein rot.', tipp: artikel('Glühwein rot')},
          {wer: 'marc', x: 'Dann oben auf Speisen.', tipp: gruppe('Speisen')},
          {wer: 'marc', x: 'Und auf Grünkohl. Das Mengenfenster wechselt gleich zum neuen Artikel.', tipp: artikel('Grünkohl')},
          {wer: 'laura', x: 'Mit der Tür schließt du das Mengenfenster.', tipp: menge('zu')},
          {wer: 'laura', x: 'Beide stehen untereinander im Warenkorb: elf Euro.', zeig: ['#cartList', '#grandTotal']},
          {wer: 'marc', x: 'Danach wie immer: BAR oder RÜCKGELD.', zeig: ['#payBtn', '#kcZahlenTaste'], tun: async () => H.gruppeWaehlen('Getränke')}
        ]},
      {id: 'v-menge', stand: '3', thema: 'verkaufen', sym: '🔢', t: 'Menge ändern', u: 'Das Mengenfenster: Zahl antippen, Plus und Minus (ca. 1 Min.)', uebung: 'Aufgabe 3 und 17',
        st: [
          {wer: 'marc', tafel: tafel('frage', '🗣️ Der Gast sagt', ['„Drei rote Glühwein, bitte.“']), x: 'Der Gast möchte drei rote Glühwein.'},
          {wer: 'marc', x: 'Erst den Artikel antippen.', tipp: artikel('Glühwein rot')},
          {wer: 'laura', x: 'Daneben öffnet sich das Mengenfenster. Tippe auf die Drei.', tipp: mengeZahl(3)},
          {wer: 'laura', x: 'Jetzt sind es drei Glühwein. Die gewählte Zahl ist grün.', zeig: ['#kcMenge .km-summe', mengeZahl(3)]},
          {wer: 'marc', x: 'Oben meldet die Kasse jede Änderung: Glühwein rot, Menge jetzt drei.', zeig: ['#systemHint']},
          {wer: 'laura', x: 'Einer mehr? Unten rechts auf Plus.', tipp: menge('plus')},
          {wer: 'marc', x: 'Einer weniger? Unten links auf Minus.', tipp: menge('minus')},
          {wer: 'laura', x: 'Das Fenster schließt du mit der Tür. Beim nächsten Artikel wechselt es von selbst.', zeig: [menge('zu')]},
          {wer: 'laura', x: 'Für große Mengen gibt es oben die drei Punkte. Dort tippst du jede Zahl ein.', zeig: ['#moreQuantityBtn']}
        ]},
      {id: 'v-halbe-portion', stand: '2', thema: 'verkaufen', sym: '½', t: 'Halbe Portion', u: 'Ein ganzer und ein halber Glühwein (ca. 1 Min.)', uebung: 'Aufgabe 11 bis 14',
        st: [
          {wer: 'laura', tafel: tafel('frage', '🗣️ Der Gast sagt', ['„Einen ganzen und einen halben roten Glühwein.“']), x: 'Der Gast möchte einen ganzen und einen halben roten Glühwein.'},
          {wer: 'laura', x: 'Tippe zweimal auf Glühwein rot.', tipp: [artikel('Glühwein rot'), artikel('Glühwein rot')]},
          {wer: 'marc', x: 'Das Halb-Zeichen ist in der Zeile im Warenkorb. Schließe dafür das Mengenfenster mit der Tür.', tipp: menge('zu')},
          {wer: 'marc', x: 'Dann in der Zeile auf das Halb-Zeichen.', tipp: '.cart-row [data-a="half"]'},
          {wer: 'laura', x: 'Eine Zeile wandert als halbe Portion darunter. Zusammen neun Euro fünfundzwanzig.', zeig: ['#cartList', '#grandTotal']},
          {wer: 'laura', tafel: tafel('merke', '💡 Merke', ['Das Pfand wird <b>nie</b> halbiert.']), x: 'Merke: Das Pfand wird nie halbiert.'}
        ]},
      {id: 'v-variante', stand: '2', thema: 'verkaufen', sym: '➕', t: 'Variante über das Plus', u: 'Glühwein mit Schuss Rum (ca. 1 Min.)', uebung: 'Aufgabe 4 und 5',
        st: [
          {wer: 'marc', tafel: tafel('frage', '🗣️ Der Gast sagt', ['„Einen roten Glühwein mit Schuss Rum.“']), x: 'Der Gast möchte einen roten Glühwein mit Schuss Rum.'},
          {wer: 'marc', x: 'Tippe auf der Kachel auf das blaue Plus.', tipp: variante('Glühwein rot')},
          {wer: 'laura', x: 'Jetzt wählst du den Schuss: Schuss Rum.', tipp: '#optionDialog [data-option="rum"]'},
          {wer: 'laura', x: 'Der Glühwein liegt mit Schuss Rum im Warenkorb. Zusammen sechs Euro fünfzig.', zeig: ['#kcMenge .km-name', '#grandTotal']}
        ]},
      {id: 'v-kombi', stand: '2', thema: 'verkaufen', sym: '🍽️', t: 'Kombi und Favoriten', u: 'Essen und Getränk mit einem Tipp (ca. 1 Min.)', uebung: 'Aufgabe 6 und 7',
        st: [
          {wer: 'laura', tafel: tafel('frage', '🗣️ Der Gast sagt', ['„Einmal Grünkohl und einen roten Glühwein.“']), x: 'Der Gast möchte Grünkohl und einen roten Glühwein.'},
          {wer: 'laura', x: 'Das geht mit einem Tipp. Oben auf Kombi.', tipp: gruppe('Kombi')},
          {wer: 'marc', x: 'Und auf Grünkohl plus Glühwein rot.', tipp: artikel('Grünkohl + Glühwein rot')},
          {wer: 'marc', x: 'Der Preis ist derselbe wie einzeln: elf Euro.', zeig: ['#grandTotal']},
          {wer: 'laura', x: 'Unter Favoriten findest du, was an dieser Kasse am meisten verkauft wird. Ausverkauftes steht dort nicht.', tipp: gruppe('Favoriten'), tun: async () => { await warte(900); H.gruppeWaehlen('Getränke'); }}
        ]},
      {id: 'v-loeschen', stand: '2', thema: 'verkaufen', sym: '🗑️', t: 'Artikel oder Bon löschen', u: 'Einen Artikel herausnehmen oder den ganzen Bon verwerfen (ca. 1 Min.)', uebung: 'Aufgabe 9 und 10',
        st: [
          {wer: 'marc', tafel: tafel('frage', '🗣️ Der Gast sagt', ['„Glühwein weiß und Feuerzangenbowle … ach nein, doch keine Feuerzangenbowle.“']), x: 'Der Gast bestellt Glühwein weiß und Feuerzangenbowle. Dann doch keine Feuerzangenbowle.'},
          {wer: 'marc', x: 'Tippe Glühwein weiß und Feuerzangenbowle.', tipp: [artikel('Glühwein weiß'), artikel('Feuerzangenbowle')]},
          {wer: 'laura', x: 'Im Mengenfenster steht die Feuerzangenbowle. Unten links ist der rote Papierkorb: RAUS.', zeig: [menge('minus')]},
          {wer: 'laura', x: 'Ein Tipp auf RAUS nimmt sie aus dem Warenkorb.', tipp: menge('minus')},
          {wer: 'marc', x: 'Die Feuerzangenbowle ist weg. Nur der Glühwein bleibt.', zeig: ['#kcMenge .km-name', '#grandTotal']},
          {wer: 'marc', x: 'Will der Gast gar nichts mehr, verwirfst du den ganzen Bon mit dem Papierkorb oben.', tipp: '#voidBonBtn'},
          {wer: 'laura', x: 'Mit Bestätigen ist der Bon weg. Hier im Video tippe ich auf Abbrechen.', zeig: ['#confirmAction'],
            tun: async F => { await warte(1200); await F.click('#confirmDialog button[value="cancel"]', {after: 600}); }}
        ]},
      {id: 'v-sonder-gratis', stand: '2', thema: 'verkaufen', sym: '⭐', t: 'SONDER: Personal und Helfer', u: 'Gratis buchen – kein Geld, kein Pfand (ca. 1 Min.)', uebung: 'Aufgabe 40, 41 und 45',
        st: [
          {wer: 'laura', tafel: tafel('frage', '🍲 Die Lage', ['Du hast Feierabend und nimmst einen Grünkohl mit.']), x: 'Du hast Feierabend und nimmst einen Grünkohl mit.'},
          {wer: 'laura', x: 'Erst den Artikel: Speisen und Grünkohl.', tipp: [gruppe('Speisen'), artikel('Grünkohl')]},
          {wer: 'marc', x: 'Dann unten auf SONDER. Die Taste bleibt auch in Stoßzeiten stehen.', tipp: '#staffBtn'},
          {wer: 'marc', x: 'Oben steht der Block GRATIS: kein Geld, kein Pfand. Dort sind PERSONAL und die Helfergruppen.', zeig: ['#sonderPersonalBtn', '#sonderDialog [data-helfer-gruppe]']},
          {wer: 'laura', x: 'Für dich selbst tippst du auf PERSONAL.', tipp: '#sonderPersonalBtn'},
          {wer: 'laura', x: 'Die Kasse fragt nach. Mit Bestätigen ist es gebucht. Hier im Video tippe ich auf Abbrechen.', zeig: ['#confirmAction'],
            tun: async F => { await warte(1200); await F.click('#confirmDialog button[value="cancel"]', {after: 600}); }},
          {wer: 'marc', x: 'Für Gäste wie Bauhof oder Künstler: wieder SONDER.', tipp: '#staffBtn'},
          {wer: 'marc', x: 'Dann auf die Gruppe tippen. Auch hier fragt die Kasse nach.', zeig: ['#sonderDialog [data-helfer-gruppe]'], tun: async () => { await warte(2600); alleFensterZu(); H.gruppeWaehlen('Getränke'); }}
        ]},
      {id: 'v-sonder-rabatt', stand: '2', thema: 'verkaufen', sym: '🏷️', t: 'SONDER: Rabatt geben', u: 'Der Kunde zahlt weniger (ca. 1 Min.)', uebung: 'Aufgabe 37 und 38',
        st: [
          {wer: 'marc', tafel: tafel('frage', '🗣️ Der Gast sagt', ['„Ich bin vom Stand nebenan.“']), x: 'Ein Marktbeschicker vom Stand nebenan bekommt Rabatt.'},
          {wer: 'marc', x: 'Erst den Artikel, dann SONDER.', tipp: [artikel('Glühwein rot'), '#staffBtn']},
          {wer: 'laura', x: 'Unten steht der Block RABATT: Der Kunde zahlt weniger.', zeig: ['#sonderDialog [data-sonder-rabatt]']},
          {wer: 'laura', x: 'Ein Tipp auf Marktbeschicker setzt zwanzig Prozent auf den ganzen Warenkorb. Hier im Video tippe ich nicht.', zeig: ['#sonderDialog [data-sonder-rabatt="Marktbeschicker"]']},
          {wer: 'marc', x: 'Für einen anderen Prozentsatz gibt es: Anderer Rabatt.', zeig: ['#sonderAndererRabatt']},
          {wer: 'marc', x: 'Danach kassierst du ganz normal mit BAR. Auf Pfand gibt es nie Rabatt.', vor: async () => alleFensterZu(), zeig: ['#payBtn']},
          {wer: 'laura', x: 'RABATT am Warenkorb öffnet dasselbe Fenster. Solange ein Rabatt im Bon steht, ist die Taste rot und pulsiert. Dort kannst du ihn auch wieder entfernen.', zeig: ['#discountBtn']}
        ]},

      // ===================================== 💶 RÜCKGELD & BEZAHLEN =====================================
      {id: 'r-passend', stand: '1', thema: 'rueckgeld', sym: '✅', t: 'BAR – der Gast zahlt passend', u: 'Der schnellste Weg (ca. ½ Min.)', uebung: 'Aufgabe 1',
        st: [
          {wer: 'laura', x: 'Ein roter Glühwein kostet mit Pfand fünf Euro fünfzig.', tipp: artikel('Glühwein rot')},
          {wer: 'laura', tafel: tafel('frage', '🗣️ Der Gast gibt', ['genau 5,50 €']), x: 'Der Gast gibt genau fünf Euro fünfzig.'},
          {wer: 'marc', x: 'Dann tippst du direkt auf BAR. Der Bon ist abgeschlossen. Im Video tippe ich nicht.', zeig: ['#payBtn']}
        ]},
      {id: 'r-schein', stand: '1', thema: 'rueckgeld', sym: '💶', t: 'Rückgeld mit Schein', u: 'Schein antippen, Rückgeld ablesen (ca. 1 Min.)', uebung: 'Aufgabe 18',
        vor: async () => lege('Glühwein rot'),
        st: [
          {wer: 'marc', tafel: tafel('frage', '🗣️ Der Gast gibt', ['einen 10-€-Schein für 5,50 €']), x: 'Der Gast gibt für fünf Euro fünfzig einen Zehner.'},
          {wer: 'marc', x: 'Tippe auf RÜCKGELD.', tipp: '#kcZahlenTaste'},
          {wer: 'laura', x: 'Dann auf den Zehn-Euro-Schein.', tipp: '#banknotes [data-value="10"]'},
          {wer: 'laura', x: 'Die Kasse zeigt: vier Euro fünfzig zurück.', zeig: ['.change-card']},
          {wer: 'marc', x: 'Rückgeld geben, dann auf BAR. Im Video schließe ich nicht ab.', zeig: ['#payBtn']}
        ]},
      {id: 'r-stimmt-so', stand: '1', thema: 'rueckgeld', sym: '💝', t: '„Stimmt so“ und Aufrunden', u: 'Wenn der Gast Trinkgeld gibt (ca. 1 Min.)', uebung: 'Aufgabe 19 und 21',
        vor: async () => lege('Glühwein rot'),
        st: [
          {wer: 'laura', tafel: tafel('frage', '🗣️ Der Gast sagt', ['„Hier sind zehn Euro, stimmt so.“']), x: 'Der Gast gibt zehn Euro und sagt: Stimmt so.'},
          {wer: 'laura', x: 'Tippe auf RÜCKGELD und auf den Zehner.', tipp: ['#kcZahlenTaste', '#banknotes [data-value="10"]']},
          {wer: 'marc', x: 'Jetzt auf Stimmt so. Der Rest wird als Trinkgeld gebucht, und der Bon ist fertig. Im Video tippe ich nicht.', zeig: ['#exactCashBtn']},
          {wer: 'marc', x: 'Sagt der Gast: Mach zehn draus, nimmst du Aufrunden.', tipp: '#roundUpBtn'},
          {wer: 'laura', x: 'Hier wählst du den Betrag. Darunter steht, wie viel Trinkgeld das ist.', zeig: ['#roundUpDialog .dialog-card'],
            tun: async () => { await warte(1800); el('roundUpDialog')?.close(); }}
        ]},
      {id: 'r-zu-wenig', stand: '1', thema: 'rueckgeld', sym: '⚠️', t: 'Zu wenig gegeben', u: 'Wenn noch Geld fehlt (ca. 1 Min.)', uebung: 'Aufgabe 25',
        vor: async () => lege('Glühwein rot'),
        st: [
          {wer: 'marc', tafel: tafel('frage', '🗣️ Der Gast gibt', ['nur 5 € für 5,50 €']), x: 'Der Gast gibt nur fünf Euro. Es kostet aber fünf Euro fünfzig.'},
          {wer: 'marc', x: 'RÜCKGELD und den Fünfer antippen.', tipp: ['#kcZahlenTaste', '#banknotes [data-value="5"]']},
          {wer: 'laura', x: 'Die Kasse wird rot: noch fünfzig Cent fehlen.', zeig: ['.change-card']},
          {wer: 'laura', x: 'Gibt der Gast noch fünfzig Cent, tippst du die Münze dazu.', tipp: '#coins [data-value="0.5"]'},
          {wer: 'marc', x: 'Jetzt passt es. Dann auf BAR.', zeig: ['.change-card', '#payBtn']}
        ]},
      {id: 'r-korrigieren', stand: '1', thema: 'rueckgeld', sym: '↶', t: 'Vertippt? Korrigieren', u: 'Letzte Eingabe zurück oder alles löschen (ca. 1 Min.)', uebung: 'Aufgabe 20',
        vor: async () => lege('Feuerzangenbowle'),
        st: [
          {wer: 'laura', tafel: tafel('frage', '🗣️ Der Gast sagt', ['„Hier sind 100 Euro … ach, ich hab’s passender: 2 × 50 Euro.“']), x: 'Der Gast gibt erst hundert Euro. Dann hat er es doch passender.'},
          {wer: 'laura', x: 'Tippe auf RÜCKGELD und auf den Hunderter.', tipp: ['#kcZahlenTaste', '#banknotes [data-value="100"]']},
          {wer: 'marc', x: 'Mit Zurück nimmst du die letzte Eingabe zurück.', tipp: '#undoCashBtn'},
          {wer: 'marc', x: 'Dann zweimal den Fünfziger.', tipp: ['#banknotes [data-value="50"]', '#banknotes [data-value="50"]']},
          {wer: 'laura', x: 'Alles falsch? Mit Löschen ist alles Gegebene weg, und du fängst neu an.', zeig: ['#kcGegebenLoeschen']}
        ]},
      {id: 'r-erinnerung', stand: '2', thema: 'rueckgeld', sym: '⏰', t: 'Erinnerung: Verkauf abschließen', u: 'Das rote Fenster mit BAR, WEITER VERKAUFEN und dem Papierkorb (ca. 1 Min.)', uebung: 'Aufgabe 77',
        st: [
          {wer: 'laura', x: 'Ein Artikel liegt im Warenkorb, aber niemand kassiert.', tipp: artikel('Glühwein rot')},
          {wer: 'laura', x: 'Ich schließe das Mengenfenster. Unten im Warenkorb läuft ein Zeitbalken: Abschließen.', tipp: menge('zu'), zeig: ['#kcAbschlussUhr', '#cartList']},
          {wer: 'marc', x: 'In den letzten fünf Sekunden schwillt die BAR-Taste auf und ab.', zeig: ['#payBtn']},
          {wer: 'marc', tafel: tafel('falsch', '❗ Verkauf abschließen !!!', ['<b>BAR 5,50 €</b> – Verkauf sofort abschließen', '<b>WEITER VERKAUFEN</b> – Kunde möchte noch etwas']),
            x: 'Dann erscheint über den Artikeln das rote Fenster: Verkauf abschließen. Es hat zwei Tasten.'},
          {wer: 'marc', tafel: tafel('falsch', '❗ Verkauf abschließen !!!', ['<b>BAR 5,50 €</b> – Verkauf sofort abschließen', '<b>WEITER VERKAUFEN</b> – Kunde möchte noch etwas']),
            x: 'BAR schließt den Verkauf mit einem Tipp ab. Weiter verkaufen lässt den Warenkorb, wie er ist. Die Zeit beginnt neu.'},
          {wer: 'laura', tafel: tafel('falsch', '❗ Verkauf abschließen !!!', ['<b>BAR 5,50 €</b> – Verkauf sofort abschließen', '<b>WEITER VERKAUFEN</b> – Kunde möchte noch etwas', '<b>🗑️ oben rechts</b> – Kunde möchte nichts: Bon verwerfen']),
            x: 'Oben rechts im Fenster ist der rote Papierkorb. Will der Gast gar nichts mehr, verwirfst du damit den Bon. Die Kasse fragt vorher nach.'},
          {wer: 'laura', tafel: tafel('merke', '💡 Merke', ['Ein Tipp auf die rote Fläche tut nichts.', 'Rückgeld, Konto und Gutschein: wie gewohnt rechts unten.']),
            x: 'Merke: Ein Tipp auf die rote Fläche tut nichts. Rückgeld, Konto und Gutschein erreichst du wie gewohnt rechts unten.'},
          {wer: 'marc', x: 'An oder aus und die Sekunden stellst du unter Mehr bei den Einstellungen ein.', zeig: ['#moreBtn']}
        ]},
      {id: 'r-gruener-haken', stand: '1', thema: 'rueckgeld', sym: '✅', t: 'Grüner Haken nach dem Verkauf', u: 'Die stille Bestätigung, wenn der Kassenton aus ist (ca. 1 Min.)', uebung: 'Aufgabe 76',
        st: [
          {wer: 'marc', x: 'Nach BAR hörst du den Kassenton. Ist der Ton aus, zeigt die Kasse stattdessen einen großen grünen Haken.', zeig: ['#cashSoundBtn']},
          {wer: 'marc', x: 'So sieht er aus. Tippe auf Mehr und oben auf Einstellungen.', tipp: ['#moreBtn', '#moreDialog [data-kc-reiter="einstellungen"]']},
          {wer: 'laura', x: 'Beim grünen Haken tippst du auf Dauer.', vor: hin(zeile('haken')), tipp: zeile('haken') + ' [data-kc-mehr]'},
          {wer: 'laura', x: 'Und auf Vorschau zeigen.', tipp: '#kcHakenDialog [data-haken="probe"]'},
          {wer: 'marc', x: 'Der Haken kommt erst, wenn der Verkauf gespeichert ist. Du kannst sofort weiterkassieren.', zeig: ['#kcHakenDialog [data-haken="probe"]']},
          {wer: 'marc', x: 'Bei Trinkgeld, Entnahme und Reklamation erscheint er immer. Dort gibt es keinen Kassenton.', zeig: ['#kcHakenDialog [data-haken="an"]', '#kcHakenDialog [data-haken="aus"]']},
          {wer: 'laura', x: 'Hier wählst du auch, wie lange der Haken zu sehen ist. Im Video stelle ich nichts um.', zeig: ['#kcHakenDialog [data-sekunden]']}
        ]},
      {id: 'r-fertigmachen', stand: '1', thema: 'rueckgeld', sym: '🍽️', t: 'Nach BAR: Zum Fertigmachen', u: 'Was musst du nach dem Kassieren ausgeben? (ca. 1 Min.)', uebung: 'Aufgabe 78',
        st: [
          {wer: 'laura', tafel: tafel('frage', '🍽️ Die Lage', ['Fünf Artikel bestellt, BAR getippt.', 'Der Warenkorb ist leer – was muss ich jetzt fertig machen?']),
            x: 'Du hast fünf Artikel kassiert. Der Warenkorb ist leer. Was musst du jetzt fertig machen?'},
          {wer: 'marc', x: 'Neben BAR steht sonst die Taste Konto.', zeig: ['#accountChargeBtn']},
          {wer: 'marc', tafel: tafel('richtig', '🍽️ FERTIGMACHEN · 5 Artikel', ['Nach BAR wird die Taste neben BAR grün.', 'Ein Tipp zeigt alles groß: links Getränke, rechts Speisen.']),
            x: 'Nach BAR wird sie grün und heißt Fertigmachen. Ein Tipp zeigt alles groß: links die Getränke, rechts die Speisen.'},
          {wer: 'laura', tafel: tafel('richtig', '🍽️ FERTIGMACHEN · 5 Artikel', ['Nach BAR wird die Taste neben BAR grün.', 'Ein Tipp zeigt alles groß: links Getränke, rechts Speisen.', '<b>✓ AUSGEGEBEN</b> – alles ist beim Gast.']),
            x: 'Ist alles beim Gast, tippst du auf Ausgegeben.'},
          {wer: 'laura', x: 'Beim ersten Artikel für den nächsten Gast steht dort wieder Konto.', zeig: ['#accountChargeBtn']},
          {wer: 'marc', tafel: tafel('merke', '💡 Merke', ['<b>📲 AN AUSGABE</b>: ein zweites Tablet zeigt die Bons zum Fertigmachen.', 'Kassieren geht immer – auch wenn das zweite Tablet aus ist.']),
            x: 'Steht dort An Ausgabe, zeigt ein zweites Tablet die Bons zum Fertigmachen. Kassieren geht immer.'}
        ]},

      // ===================================== 💸 ENTNAHMEN =====================================
      {id: 'entnahme-zeitpunkt', stand: '2', thema: 'entnahmen', sym: '🛒', t: 'Erst einkaufen, dann entnehmen',
        u: 'Warum die Entnahme erst nach dem Einkauf gebucht wird (ca. 1½ Min.)', uebung: 'Aufgabe 56 und 57',
        st: [
          {wer: 'laura', tafel: tafel('frage', '🛒 Schnell etwas einkaufen', ['Jemand vom Team kauft im Supermarkt ein.', 'Das Geld kommt aus der Kasse.']),
            x: 'Hallo, ich bin Laura. Heute zeigen Marc und ich dir die Entnahme. Jemand vom Team kauft im Supermarkt ein. Das Geld kommt aus der Kasse.'},
          {wer: 'marc', tafel: tafel('falsch', '❌ So bitte nicht', ['50 € nehmen und <b>sofort</b> 50 € buchen']),
            x: 'So bitte nicht: fünfzig Euro nehmen und sofort fünfzig Euro buchen.'},
          {wer: 'marc', tafel: tafel('falsch', '❌ So bitte nicht', ['50 € nehmen und <b>sofort</b> 50 € buchen', 'Einkauf kostet nur 38,40 €', '11,60 € kommen zurück → <b>zweite Buchung</b>']),
            x: 'Der Einkauf kostet aber nur achtunddreißig Euro vierzig. Elf Euro sechzig kommen zurück. Dann brauchst du eine zweite Buchung.'},
          {wer: 'laura', tafel: tafel('richtig', '✅ So ist es richtig', ['<b>Erst einkaufen</b> – Geld mitgeben, noch nichts buchen']),
            x: 'Richtig ist: Erst einkaufen. Du gibst das Geld mit, buchst aber noch nichts.'},
          {wer: 'laura', tafel: tafel('richtig', '✅ So ist es richtig', ['<b>Erst einkaufen</b> – Geld mitgeben, noch nichts buchen', 'Rückgeld zurück in die Kasse', '<b>Einmal</b> den Betrag vom Bon buchen']),
            x: 'Kommt der Einkauf zurück, legst du das Rückgeld in die Kasse. Dann buchst du einmal den Betrag vom Bon.'},
          {wer: 'marc', x: 'So geht es an der Kasse. Tippe unten auf Mehr.', tipp: '#moreBtn'},
          {wer: 'marc', x: 'Dann auf Entnahme.', tipp: '#moreDialog [data-action="withdraw"]'},
          {wer: 'laura', x: 'Wähle den Grund: Einkauf Lebensmittel.', tipp: '[data-withdraw-reason="Einkauf Lebensmittel"]'},
          {wer: 'marc', x: 'Auf dem Bon stehen achtunddreißig Euro vierzig. Tippe auf Anderer Betrag.', tipp: '[data-geld-anders]'},
          {wer: 'marc', x: 'Drei, acht, Komma, vier, null. Und OK.', tun: H.ziffern('38,40')},
          {wer: 'laura', x: 'Jetzt steht oben der Betrag vom Bon.', zeig: ['#kcGeldSumme']},
          {wer: 'laura', x: 'Schreib kurz dazu, wo eingekauft wurde.', tun: H.notiz('Supermarkt')},
          {wer: 'marc', x: 'Der Bon ist da. Dann muss Bon oder Quittung vorhanden angehakt sein. Den Bon legst du zur Kasse.', zeig: ['#withdrawReceiptToggle'], tun: H.bonHaken(true)},
          {wer: 'marc', x: 'Zum Schluss: Entnahme speichern. Hier im Video speichere ich nichts.', zeig: ['#saveWithdrawal']},
          {wer: 'laura', tafel: tafel('merke', '💡 Merke', ['Erst einkaufen.', 'Dann <b>einmal</b> den Betrag vom Bon buchen.'], 'Üben: Übungsliste Aufgabe 56 und 57'),
            x: 'Merke: Erst einkaufen. Dann einmal den Betrag vom Bon buchen. Üben kannst du das mit Aufgabe sechsundfünfzig und siebenundfünfzig.',
            vor: async () => alleFensterZu()}
        ]},
      {id: 'e-mit-bon', stand: '1', thema: 'entnahmen', sym: '🧾', t: 'Entnahme mit Bon', u: 'Bier für das Team, Bon ist da (ca. 1 Min.)', uebung: 'Aufgabe 56',
        st: [
          {wer: 'marc', tafel: tafel('frage', '🍺 Die Lage', ['Ein Kollege hat Bier für das Team geholt.', '20 € – der Bon ist da.']), x: 'Ein Kollege hat für zwanzig Euro Bier für das Team geholt. Der Bon ist da.'},
          {wer: 'marc', x: 'Mehr, dann Entnahme.', tipp: ['#moreBtn', '#moreDialog [data-action="withdraw"]']},
          {wer: 'laura', x: 'Grund: Getränke Personal.', tipp: '[data-withdraw-reason="Getränke Personal"]'},
          {wer: 'laura', x: 'Den Zwanzig-Euro-Schein antippen.', tipp: '#kcBetragBlock [data-geld="20"]'},
          {wer: 'marc', x: 'Notiz dazu, zum Beispiel: Bier.', tun: H.notiz('Bier')},
          {wer: 'marc', x: 'Bon oder Quittung vorhanden muss angehakt sein.', zeig: ['#withdrawReceiptToggle'], tun: H.bonHaken(true)},
          {wer: 'laura', x: 'Speichern ist jetzt grün. Hier im Video speichere ich nicht.', zeig: ['#saveWithdrawal']}
        ]},
      {id: 'e-ohne-bon', stand: '1', thema: 'entnahmen', sym: '❔', t: 'Entnahme ohne Bon', u: 'Der Bon ist weg – so buchst du trotzdem richtig (ca. 1 Min.)', uebung: 'Aufgabe 57',
        st: [
          {wer: 'laura', tafel: tafel('frage', '🛍️ Die Lage', ['Getränke fürs Personal gekauft: 12,80 €.', 'Der Bon ist weg.']), x: 'Für das Personal wurden Getränke für zwölf Euro achtzig gekauft. Der Bon ist weg.'},
          {wer: 'laura', x: 'Mehr, dann Entnahme.', tipp: ['#moreBtn', '#moreDialog [data-action="withdraw"]']},
          {wer: 'marc', x: 'Grund: Getränke Personal.', tipp: '[data-withdraw-reason="Getränke Personal"]'},
          {wer: 'marc', x: 'Anderer Betrag: eins, zwei, Komma, acht, null und OK.', tipp: '[data-geld-anders]', tun: H.ziffern('12,80')},
          {wer: 'laura', x: 'Schreib dazu, wo eingekauft wurde.', tun: H.notiz('Getränkemarkt, Bon fehlt')},
          {wer: 'laura', x: 'Ohne Bon tippst du auf Kein Bon. Der Haken bei Bon vorhanden bleibt leer.', zeig: ['#kcKeinBonKnopf'], tun: H.bonHaken(false)},
          {wer: 'marc', x: 'Dann speichern. Hier im Video speichere ich nicht.', zeig: ['#saveWithdrawal']}
        ]},
      {id: 'e-korrigieren', stand: '1', thema: 'entnahmen', sym: '↶', t: 'Betrag korrigieren', u: 'Letzte zurück und Leeren in der Entnahme (ca. 1 Min.)',
        st: [
          {wer: 'marc', x: 'Mehr, dann Entnahme.', tipp: ['#moreBtn', '#moreDialog [data-action="withdraw"]']},
          {wer: 'laura', x: 'Zuerst immer der Grund – vorher ist alles andere grau. Hier: Essen Personal.', tipp: '[data-withdraw-reason="Essen Personal"]'},
          {wer: 'marc', x: 'Jedes Antippen zählt dazu: zwei Fünfer sind zehn Euro.', tipp: ['#kcBetragBlock [data-geld="5"]', '#kcBetragBlock [data-geld="5"]']},
          {wer: 'laura', x: 'Ein Fünfer zu viel? Letzte zurück.', tipp: '#kcBetragBlock [data-geld-zurueck]'},
          {wer: 'laura', x: 'Ganz neu anfangen? Leeren.', tipp: '#kcBetragBlock [data-geld-leeren]'},
          {wer: 'marc', x: 'Erst Grund, dann Betrag, dann Bon ja oder nein. Vorher bleibt Speichern grau. So kann nichts Falsches gebucht werden.', zeig: ['#saveWithdrawal']}
        ]},

      // ===================================== 🧑‍🍳 RUND UM DIE KASSE =====================================
      {id: 'k-kommen-gehen', stand: '1', thema: 'rundum', sym: '🕒', t: 'Kommen und Gehen', u: 'Arbeitszeit an der Kasse erfassen (ca. 1 Min.)', uebung: 'Aufgabe 63 und 64',
        st: [
          {wer: 'laura', x: 'Deine Arbeitszeit erfasst du mit der Uhr oben rechts.', tipp: '#timeClockBtn'},
          {wer: 'laura', x: 'Scanne deinen Ausweis. Ausweis vergessen? Dann tippst du deinen Geburtstag als sechs Ziffern ein und auf Weiter.', zeig: ['#timeClockDialog [data-ziffer]', '#tcPosIdentify']},
          {wer: 'marc', vor: async () => alleFensterZu(), tafel: tafel('frage', '🕒 Nach dem Scan', ['Zwei große Knöpfe: grün <b>Kommt</b>, rot <b>Geht</b>.', 'Der Vorschlag der Kasse pulsiert.']),
            x: 'Nach dem Scan siehst du zwei große Knöpfe: grün Kommt und rot Geht. Der Vorschlag der Kasse pulsiert.'},
          {wer: 'marc', tafel: tafel('frage', '🕒 Nach dem Scan', ['Zwei große Knöpfe: grün <b>Kommt</b>, rot <b>Geht</b>.', 'Der Vorschlag der Kasse pulsiert.', 'Stimmt er nicht: den anderen Knopf antippen.']),
            x: 'Stimmt der Vorschlag nicht, tippst du auf den anderen Knopf.'},
          {wer: 'laura', tafel: tafel('richtig', '✅ Buchen', ['Darunter steht zum Beispiel: <b>KOMMEN um 11:00 buchen</b>.', 'Antippen – die Zeit ist gespeichert.']),
            x: 'Darunter steht zum Beispiel: Kommen um elf Uhr buchen. Ein Tipp, und die Zeit ist gespeichert.'},
          {wer: 'laura', tafel: tafel('merke', '💡 Merke', ['Beim Kommen <b>und</b> beim Gehen stempeln.', 'Du kannst an jeder Kasse stempeln.'], 'Üben: Übungsliste Aufgabe 63 und 64'),
            x: 'Merke: Beim Kommen und beim Gehen stempeln. Das geht an jeder Kasse.'}
        ]},
      {id: 'k-nachricht', stand: '1', thema: 'rundum', sym: '💬', t: 'Nachricht vom Kassenwart', u: 'Das Fenster mit „✓ Gelesen“ (ca. 1 Min.)', uebung: 'Aufgabe 79',
        st: [
          {wer: 'marc', tafel: tafel('frage', '💬 Nachricht vom Kassenwart', ['„Bitte an das Abmelden denken.“', '<b>✓ Gelesen</b>']),
            x: 'Manchmal erscheint mitten auf der Kasse ein Fenster: Nachricht vom Kassenwart. Es pulsiert.'},
          {wer: 'marc', tafel: tafel('frage', '💬 Nachricht vom Kassenwart', ['„Bitte an das Abmelden denken.“', '<b>✓ Gelesen</b>']),
            x: 'Es kommt erst, wenn die Kasse frei ist: Der Warenkorb ist leer, und kein Fenster ist offen.'},
          {wer: 'laura', tafel: tafel('richtig', '✅ So geht es', ['Nachricht lesen.', '<b>✓ Gelesen</b> antippen – das Fenster geht zu.']),
            x: 'Lies die Nachricht und tippe auf Gelesen. Dann geht das Fenster zu.'},
          {wer: 'laura', tafel: tafel('frage', '💬 Nachricht für Einhorn', ['von Kassenwart', '„Danke für deinen Einsatz gestern!“', '<b>✓ Gelesen</b>']),
            x: 'Eine Nachricht kann auch nur für dich sein. Sie erscheint, sobald du dich an einer Kasse anmeldest.'},
          {wer: 'marc', tafel: tafel('merke', '💡 Merke', ['Die Nachricht ändert nichts an deinen Buchungen.', 'Der Kassenwart sieht, dass sie gelesen wurde.']),
            x: 'Merke: Die Nachricht ändert nichts an deinen Buchungen. Der Kassenwart sieht, dass sie gelesen wurde.'}
        ]},
      {id: 'k-wechselgeld', stand: '1', thema: 'rundum', sym: '💶', t: 'Wechselgeld übernehmen', u: 'Das Fenster „Neue Kassenfüllung“ (ca. 1 Min.)', uebung: 'Aufgabe 67',
        st: [
          {wer: 'laura', tafel: tafel('frage', '💶 Neue Kassenfüllung vom PC Manager', ['Nachfüllung: <b>100,00 €</b>', 'Später &nbsp;·&nbsp; <b>Übernehmen</b>']),
            x: 'Der Kassenwart schickt Wechselgeld an deine Kasse. Dann erscheint das Fenster: Neue Kassenfüllung. Es pulsiert.'},
          {wer: 'marc', tafel: tafel('richtig', '✅ So geht es', ['Geld nachzählen.', 'Betrag stimmt: <b>Übernehmen</b>.']),
            x: 'Zähle das Geld nach. Stimmt der Betrag, tippst du auf Übernehmen.'},
          {wer: 'marc', tafel: tafel('richtig', '✅ So geht es', ['Geld nachzählen.', 'Betrag stimmt: <b>Übernehmen</b>.', 'Kurz warten: „✓ Übernommen und bestätigt“.']),
            x: 'Warte kurz. Dann steht da: Übernommen und bestätigt.'},
          {wer: 'laura', tafel: tafel('frage', '⏳ Gerade keine Zeit?', ['<b>Später</b> antippen.', 'Das Fenster kommt von selbst wieder.']),
            x: 'Gerade keine Zeit? Tippe auf Später. Das Fenster kommt von selbst wieder.'},
          {wer: 'laura', tafel: tafel('merke', '💡 Merke', ['Erst mit <b>Übernehmen</b> ist das Geld in deiner Kasse gebucht.', 'Der Kassenwart sieht, ob jede Kasse bestätigt hat.'], 'Üben: Übungsliste Aufgabe 67'),
            x: 'Merke: Erst mit Übernehmen ist das Geld in deiner Kasse gebucht. Der Kassenwart sieht, ob jede Kasse bestätigt hat.'}
        ]},
      {id: 'k-kamera', stand: '1', thema: 'rundum', sym: '📷', t: 'Code mit der Kamera lesen', u: 'Wenn kein Handscanner da ist (ca. 1 Min.)', uebung: 'Aufgabe 80',
        st: [
          {wer: 'marc', x: 'Kein Handscanner da? Dann liest die Kamera des Tablets den Code. Tippe auf Mehr.', tipp: '#moreBtn'},
          {wer: 'marc', x: 'Ganz unten stehen Kamera und Foto wählen. Foto wählen nimmt ein Foto, das schon gemacht ist.', vor: hin('#kcKameraBtn'), zeig: ['#kcKameraBtn', '#kcKameraGalerieBtn']},
          {wer: 'laura', x: 'Tippe auf Kamera.', tipp: '#kcKameraBtn'},
          {wer: 'laura', x: 'So geht es: Code ins Bild halten, Auslöser drücken, Foto mit OK bestätigen.', zeig: ['#kcKameraAnleitung ol']},
          {wer: 'marc', x: 'Nur drüberhalten reicht nicht. Die Kasse liest den Code aus dem Foto.', zeig: ['#kcKameraLos']},
          {wer: 'marc', x: 'Hier im Video tippe ich auf Abbrechen.', tipp: '#kcKameraZurueck'},
          {wer: 'laura', vor: async () => kameraHinweisZu(), tafel: tafel('merke', '💡 Merke', ['Die Kasse behandelt den Code wie einen Scan.', 'Nichts gefunden? Dann steht da: <b>Kein Code erkannt</b>.']),
            x: 'Merke: Die Kasse behandelt den Code wie einen Scan. Findet sie nichts, steht da: Kein Code erkannt.'}
        ]}
    ];
    return {THEMEN, VIDEOS};
  };
})(window);
