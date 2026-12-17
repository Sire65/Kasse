'use strict';
// Texte der Kurzanleitung Bilderrechner (Version 5).
// Schreibregeln: Du-Form, kurze Sätze, ein Bild je Schritt. Verwaltungsfunktionen nicht erklären („frag die Standleitung“).
// «…» = Beschriftung aus dem Programm. pruefen.cjs sucht jede davon wörtlich im Code der Kasse (pos/, shared/).
//        „…“ innerhalb von «» steht für einen wechselnden Teil (Uhrzeit, Betrag).
// [NEU] = seit Anleitung 4.3 (Stand 11.10.2026) neu oder deutlich anders.
// Bilder: Name aus fotos.cjs. Die Zahl der Punkte in „legende“ muss zur Zahl der Marken des Bildes passen (bauen.cjs prüft).

const VERSION = { anleitung: '5', stand: '17.12.2026' };

const GUT_ZU_WISSEN = [
  'Diese Anleitung zeigt die <b>Kasse am Stand</b> – im Verein „Bilderrechner“ genannt, weil du die Artikel als Bilder antippst. Die Übungskasse (Schulung) sieht genauso aus, bucht aber nichts Echtes.',
  'Die Bilder zeigen erfundene Beispiel-Bons. Preise und Artikel an deinem Stand können anders sein.',
  'Graue Knöpfe kannst du gerade nicht benutzen. Zum Beispiel ist «BAR» grau, solange der Warenkorb leer ist.',
  '<span class="neu">NEU</span> markiert alles, was seit Version 4.3 dieser Anleitung (Oktober 2026) neu ist oder anders aussieht.',
  'Du siehst eine Einstellung, einen Knopf oder eine Meldung, die hier nicht steht? Dann <b>frag die Standleitung</b>. Sie kümmert sich auch um Kassenabschluss, Wechselgeld und alles, was mit Geräten und Netz zu tun hat.',
];

const TEILE = [
  // ------------------------------------------------------------------------------------------------ Schichtbeginn
  { id: 'anfang', titel: 'Zu Beginn deiner Schicht', unter: 'Kasse starten, Kommen buchen, deinen Namen wählen',
    bloecke: [
      { art: 'schritte', liste: [
        { bild: 'start', titel: 'Kasse starten', text: 'Ist die Kasse noch nicht offen, siehst du dieses Fenster. Tippe auf «KASSE STARTEN». Die Kasse füllt dann den ganzen Bildschirm.' },
        { bild: 'kommen', titel: 'Kommen buchen', text: 'Tippe oben auf die Uhr. Halte deinen Mitgliedsausweis an den Scanner. Ausweis vergessen? Tippe deinen Geburtstag als sechs Ziffern ein (TTMMJJ), dann «Weiter». Prüfe, dass «Kommt» grün markiert ist. Dann tippe auf den grünen Knopf «… um … buchen».' },
        { bild: 'bediener', titel: 'Deinen Namen wählen', text: 'Tippe unten auf «Team · aktiv». Tippe auf deinen Namen. Dann laufen deine Verkäufe unter deinem Namen.' },
      ] },
      { art: 'hinweis', text: '<b>Kommt oder Geht? [NEU]</b> Die Kasse schlägt die passende Richtung vor, der Knopf pulsiert. Stimmt sie nicht, tippe einfach auf den anderen Knopf. Mit dem Rad kannst du die Uhrzeit verstellen, falls du schon früher da warst. Am Ende deiner Schicht genauso: Uhr, Ausweis, «Geht».' },
    ] },

  // ------------------------------------------------------------------------------------------------ Verkauf
  { id: 'verkauf', titel: 'So geht ein Verkauf', unter: 'Vom Artikel bis zum Bezahlen – in fünf Schritten',
    bloecke: [
      { art: 'schritte', liste: [
        { bild: 'v1', titel: 'Warengruppe und Artikel antippen', text: 'Oben links tippst du die Warengruppe an, zum Beispiel Getränke (1). Dann tippst du auf das Bild des Artikels (2). Er liegt sofort im Warenkorb rechts. Pfand rechnet die Kasse von selbst dazu.' },
        { bild: 'v2', titel: 'Menge wählen [NEU]', text: 'Rechts geht das Mengenfenster auf. Möchte der Kunde zwei, tippe auf «2» (1). Nächster Artikel? Tippe gleich das nächste Bild an – das Fenster wechselt mit. Mit der roten Tür (2) machst du es zu.' },
        { bild: 'v3', titel: 'Warenkorb prüfen', text: 'Im Warenkorb (1) steht jeder Artikel mit Menge und Preis. Mit − und + änderst du die Menge. Unten bei «GESAMT» (2) steht, was der Kunde zahlen muss.' },
        { bild: 'v4', titel: 'Bezahlen', text: 'Gibt der Kunde genau passend? Tippe auf «BAR» (1) – fertig. Gibt er einen größeren Schein? Tippe auf «RÜCKGELD» (2) und tippe dort den Schein an. Die Kasse rechnet das Rückgeld aus (Seite <a data-teil="rueckgeld"></a>).' },
        { bild: 'v5', titel: 'Fertig [NEU]', text: 'Ist der Kassenton aus, erscheint kurz ein großer grüner Haken (1): Der Verkauf ist gespeichert. Der grüne Knopf «FERTIGMACHEN» (2) zeigt dir, was du jetzt zubereiten oder ausgeben musst (Seite <a data-teil="erinnerung"></a>).' },
      ] },
      { art: 'zeilen', titel: 'Kleine Hilfen beim Verkauf', zeilen: [
        ['Etikett scannen', 'Statt anzutippen kannst du den QR-Code auf dem Artikel-Etikett mit dem Scanner lesen. Der Artikel kommt in den Warenkorb.'],
        ['QR-Code auf «BAR»', 'Wird er gescannt, schließt er den Bon ab – genau wie ein Tipp auf «BAR».'],
        ['Kunde will doch nichts', 'Oben rechts über dem Warenkorb den roten Mülleimer antippen und bestätigen.'],
        ['Kunde bringt Pfand zurück', 'Warengruppe Pfand (Seite <a data-teil="pfand"></a>).'],
        ['Kunde zeigt Händlerausweis', 'Ausweis scannen – der Rabatt kommt von selbst (Seite <a data-teil="sonder"></a>).'],
      ] },
    ] },

  // ------------------------------------------------------------------------------------------------ Hauptseite
  { id: 'haupt', titel: '1. Die Hauptseite', unter: 'Alles, was du beim Verkaufen siehst',
    bloecke: [
      { art: 'bild', bild: 'haupt', breite: 178, legende: [
        ['Warengruppen', 'Getränke, Speisen, Pfand, Favoriten, Kombi, Sonstiges. Grüner Rahmen = gerade gewählt. Die kleine Zahl sagt, wie viele Artikel darin sind.'],
        ['Artikel', 'Die Bild-Kacheln zum Antippen. Mehr dazu auf der nächsten Seite.'],
        ['Warenkorb', 'Alles, was der Kunde gerade kauft – eine Zeile je Artikel.'],
        ['GESAMT', 'Der Betrag, den der Kunde zahlt. Pfand ist schon dabei.'],
        ['Bezahlen', '«BAR» schließt den Verkauf ab. Daneben «KONTO» für Kunden mit Konto – frag die Standleitung, wer das darf.'],
        ['Sonderknöpfe', '«RÜCKGELD», «SONDER», «PFAND», «TRINKGELD», «REKLAMATION», Bon drucken und «MEHR».'],
        ['Statusleiste', 'Übungsmodus, Stoßzeiten, Happy Hour und wer gerade kassiert.'],
        ['Kopfzeile', 'Lämpchen, Uhr, Dienstplan, Ausgang (Seite <a data-teil="kopf"></a>).'],
      ] },
      { art: 'zeilen', titel: 'Die Statusleiste (7)', zeilen: [
        ['Doktorhut – «Trainingsmodus»', 'Zum Üben. Nichts wird echt gebucht. Grüner Punkt = an, oben steht dann ein Hinweis. Nur nach Absprache mit der Standleitung einschalten.'],
        ['Bombe – Stoßzeiten', 'Bei großem Andrang: weniger Knöpfe, der Bildschirm wird nicht dunkel. «SONDER» bleibt auch dann da. [NEU] Nochmal tippen = wieder normal.'],
        ['«Happy Hour»', 'Orange = die Happy Hour läuft, die Preise sind niedriger. Dann gibt es auch eine eigene Warengruppe „Happy Hour“. Die Zeiten stellt die Standleitung ein.'],
        ['«Team · aktiv»', 'Wer gerade kassiert. Antippen = Namen wechseln (Seite <a data-teil="anfang"></a>).'],
      ] },,
    ] },

  { id: 'kacheln', weiter: true, titel: 'Artikel und Warenkorb', unter: 'Was die Zeichen auf den Kacheln und im Warenkorb bedeuten',
    bloecke: [
      { art: 'zeilen', titel: 'Auf den Artikel-Kacheln', zeilen: [
        ['Bild antippen', 'Legt den Artikel in den Warenkorb. Links unten steht der Preis.'],
        ['Blaues „i“', 'Zeigt Infos zum Artikel: Allergene, Verkäufe, „ausverkauft“ (Seite <a data-teil="info"></a>).'],
        ['Blaues „+“', 'Zusatz wählen, zum Beispiel «Schuss Rum» oder «Schuss Amaretto» (Aufpreis 1,00 €).'],
        ['Grüner Haken mit Zahl [NEU]', 'Dieser Artikel liegt schon im Warenkorb. Die Zahl sagt, wie oft.'],
        ['«mehr»', 'Weiter unten gibt es noch mehr Artikel. Du kannst auch mit dem Finger schieben.'],
        ['Rotes Kreuz, AUSVERKAUFT', 'Der Artikel ist gesperrt und lässt sich nicht verkaufen. Bei den Favoriten wird er gar nicht mehr gezeigt. [NEU]'],
        ['Favoriten [NEU]', 'Die beliebtesten Artikel – jetzt auch die, die an deiner Kasse am meisten verkauft werden.'],
      ] },
      { art: 'bild', bild: 'korbkopf', breite: 150, legende: [
        ['Einkaufswagen', 'Öffnet die Sammelbestellung (Seite <a data-teil="sammel"></a>).'],
        ['«P» Parken', 'Bon zur Seite legen und später holen (Seite <a data-teil="parken"></a>).'],
        ['Menge 1 bis 6', 'Menge vor dem Antippen des Artikels wählen. Orange = gewählt.'],
        ['«…»', 'Andere Menge für die markierte Zeile eingeben.'],
        ['Rückgängig', 'Nimmt die letzte Mengenänderung zurück.'],
        ['Roter Mülleimer oben', 'Den ganzen Bon verwerfen. Die Kasse fragt vorher nach. Danach steht oben «Bon wurde gelöscht». [NEU]'],
        ['«½»', 'Halbe Portion zum halben Preis – nur bei Artikeln, die das erlauben. Pfand wird nie halbiert.'],
        ['«%»', 'Rabatt nur für diesen einen Artikel.'],
        ['Mülleimer in der Zeile', 'Nimmt diesen Artikel aus dem Bon.'],
      ] },
      { art: 'text', text: 'Unter dem Warenkorb steht eine Zeile «Pos.:», «Ges.:», «Pfand» und «%»: Anzahl der Zeilen, Stück gesamt, Stück mit Pfand und Zeilen mit Rabatt. Der orange Balken «Abschließen» zählt die Sekunden bis zur Erinnerung (Seite <a data-teil="erinnerung"></a>).' },
    ] },

  // ------------------------------------------------------------------------------------------------ Kopfzeile
  { id: 'kopf', titel: '2. Die Kopfzeile', unter: 'Lämpchen und Knöpfe ganz oben rechts',
    bloecke: [
      { art: 'bild', bild: 'kopf', breite: 178, spalten: 2, legende: [
        ['Herz', 'Schlägt rot, wenn die Kasse mit dem Kassen-PC verbunden ist. Grau = gerade keine Verbindung.'],
        ['Lämpchen «GERÄT»', 'Speichern auf diesem Tablet. Grün = in Ordnung.'],
        ['Lämpchen «SICHERUNG»', 'Sicherung auf dem Kassen-PC.'],
        ['Lämpchen «ONLINE»', 'Sicherung im Internet. Grau = nicht eingerichtet.'],
        ['Lämpchen «SCANNER» [NEU]', 'Grün = Scanner bereit. Gelb = ein Scan käme gerade nicht im Bon an. Grau = lange kein Scan. Antippen = Scanner testen.'],
        ['«Programm»', 'Was heute auf der Bühne läuft.'],
        ['Zwei Punkte', 'Online-Sicherung. Nur zur Info.'],
        ['Ansicht [NEU]', 'Normal, Schmal oder Linkshändig – jeder Tipp schaltet weiter.'],
        ['Schloss', 'Bildschirm abdunkeln. Antippen weckt ihn wieder.'],
        ['Lautsprecher', 'Kassenton an oder aus.'],
        ['Uhr', '«Kommen & Gehen» buchen.'],
        ['Kalender', 'Dienstplan: wer wann Dienst hat. «Wer ist da?» zeigt, wer eingebucht ist.'],
        ['Drei Striche', 'Öffnet dasselbe Fenster wie «MEHR».'],
        ['Rote Tür', 'Kasse verlassen – nur am Ende, wenn die Standleitung es sagt.'],
        ['Blauer Pfeil', 'Vorige Meldung zeigen. Gedrückt halten = alle Meldungen.'],
      ] },
      { art: 'text', text: '<b>Lämpchen-Farben:</b> Grün = in Ordnung. Gelb = es hakt, Buchungen warten. Rot = keine Verbindung, die Kasse arbeitet trotzdem weiter. Grau = unbekannt – das heißt <b>nicht</b> „in Ordnung“. Bleibt ein Lämpchen länger gelb oder rot, sag der Standleitung Bescheid. Antippen zeigt eine Übersicht.' },
      { art: 'bild', bild: 'kopfklein', breite: 95, legende: [
        ['«LEISTE» [NEU]', 'Steht bei dir nur ein kleiner Kopf? Dann holt dieser Knopf die ganze Kopfzeile groß auf den Bildschirm. «Zu» oder 10 Sekunden warten blendet sie wieder aus.'],
        ['Ausgang', 'Die rote Tür ist immer da.'],
      ], text: 'Ob der Kopf klein oder ganz ist, stellst du unter «MEHR» → «⚙ Einstellungen» → «Kopfzeile» ein.' },
    ] },

  // ------------------------------------------------------------------------------------------------ Mengenfenster
  { id: 'menge', titel: '3. Das Mengenfenster', neu: true, unter: 'Geht auf, sobald du einen Artikel antippst',
    bloecke: [
      { art: 'bild', bild: 'menge', breite: 100, legende: [
        ['«i»', 'Infos zum Artikel.'],
        ['«+»', 'Zusatz wählen, zum Beispiel Schuss Rum.'],
        ['Tür', 'Fenster zu. Es geht auch von selbst zu, wenn du 25 Sekunden nichts tippst.'],
        ['Zahlen 1 bis 6', 'Die erste Zahl ersetzt die 1. Jede weitere zählt dazu: 5 und nochmal 5 = 10. Die gewählte Zahl ist grün.'],
        ['− und «RAUS»', 'Eins weniger. Steht nur noch 1 da, heißt der Knopf «RAUS» und nimmt den Artikel ganz heraus.'],
        ['+', 'Eins mehr.'],
        ['Bon-Zeile', 'Wie unter dem Warenkorb: Positionen, Stück, Pfand, Rabatt.'],
        ['Zeitbalken', 'Zeigt, wann das Fenster von selbst zugeht.'],
      ], text: 'Tippst du einen anderen Artikel an, wechselt das Fenster an derselben Stelle auf den neuen Artikel. «BAR» und «GESAMT» bleiben immer frei. Wer das Fenster nicht mag: «MEHR» → «⚙ Einstellungen» → «Mengenfenster» → «Aus».' },
      { art: 'bild', bild: 'variante', breite: 95, legende: [], text: '<b>Zusatz wählen:</b> Nach dem blauen „+“ wählst du «Ohne Schuss», «Schuss Rum» oder «Schuss Amaretto». «Abbrechen» lässt alles, wie es war.' },
    ] },

  // ------------------------------------------------------------------------------------------------ Rückgeld
  { id: 'rueckgeld', titel: '4. Die Rückgeldseite', unter: 'Öffnet sich über «RÜCKGELD» – für alle, die mit Schein bezahlen',
    bloecke: [
      { art: 'bild', bild: 'rueckgeld', breite: 178, spalten: 2, legende: [
        ['Scheine', 'Antippen zählt den Schein dazu (5 € bis 200 €).'],
        ['Münzen', 'Antippen zählt die Münze dazu (1 ct bis 2 €).'],
        ['Ziffernblock', 'Krummen Betrag eintippen, mit «OK» übernehmen.'],
        ['ZURÜCK', 'Nimmt die letzte Eingabe zurück.'],
        ['«LÖSCHEN»', 'Setzt das gegebene Geld auf null.'],
        ['Anzeige', '«Zu zahlen», «Gegeben» und darunter groß das Rückgeld. Rot = es fehlt noch Geld, grün = reicht.'],
        ['Bon-Vorschau', 'So sieht der Bon aus.'],
        ['Pfeil zurück', 'Zurück zur Kasse, ohne abzuschließen. Der Bon bleibt.'],
        ['«TRINKGELD»', 'Trinkgeld erfassen.'],
        ['«AUFRUNDEN»', 'Betrag aufrunden, der Rest wird Trinkgeld.'],
        ['«STIMMT SO»', 'Der Kunde will kein Rückgeld: abschließen, der Rest wird Trinkgeld.'],
        ['«BAR»', 'Abschließen. Gib dem Kunden das angezeigte Rückgeld.'],
        ['«KONTO»', 'Auf ein Kundenkonto buchen.'],
      ] },
      { art: 'text', text: '<b>So geht es:</b> Tippe die Scheine an, die der Kunde dir gibt. Lies das Rückgeld ab. Tippe auf «BAR» und gib das Rückgeld heraus. «EC-KARTE» ist grau – Kartenzahlung gibt es noch nicht.' },
    ] },

  // ------------------------------------------------------------------------------------------------ Erinnerung, Fertigmachen
  { id: 'erinnerung', titel: '5. Nach dem Bezahlen', neu: true, unter: 'Erinnerung, grüner Haken und „Zum Fertigmachen“',
    bloecke: [
      { art: 'bild', bild: 'erinnerung', breite: 120, legende: [
        ['«BAR»', 'Der Kunde hat bezahlt? Ein Tipp schließt den Verkauf sofort ab.'],
        ['«WEITER VERKAUFEN»', 'Der Kunde möchte noch etwas. Das Fenster geht zu, der Warenkorb bleibt.'],
        ['Mülleimer', 'Der Kunde will doch nichts. Die Kasse fragt nach, dann ist der Bon weg.'],
      ], text: 'Steht ein Bon eine Weile ohne Bezahlen da, pulsiert erst der «BAR»-Knopf. Dann kommt das rote Fenster «Verkauf abschließen !!!». Ein Tipp auf die rote Fläche schließt es nicht – so drückst du nichts aus Versehen. Wie lange die Kasse wartet, stellst du unter «MEHR» → «⚙ Einstellungen» ein.' },
      { art: 'bild', bild: 'fertig', breite: 120, legende: [
        ['Zum Fertigmachen', 'Was zum letzten Bon gehört. Häkchen setzen, wenn ausgegeben.'],
        ['«Alles ausgegeben»', 'Alles ist beim Kunden – die Karte geht weg.'],
        ['«FERTIGMACHEN»', 'Der Knopf neben «BAR» wird grün, solange etwas offen ist. Antippen öffnet die große Liste.'],
      ] },
      { art: 'bild', bild: 'fertiggross', breite: 120, legende: [
        ['Getränke', 'Links alle Getränke.'],
        ['Speisen', 'Rechts alle Speisen. Kombis stehen einzeln da.'],
        ['«✓ AUSGEGEBEN»', 'Bon ist erledigt. Sind mehrere offen, kommt der nächste.'],
        ['«Schließen»', 'Liste zu, der Bon bleibt offen.'],
      ], text: 'Sobald du den ersten Artikel für den nächsten Kunden antippst, heißt der Knopf wieder «KONTO».' },
    ] },

  // ------------------------------------------------------------------------------------------------ SONDER
  { id: 'sonder', titel: '6. SONDER – Personal, Helfer, Rabatt', neu: true, unter: 'Der Knopf «SONDER» ersetzt den früheren Knopf „PERSONAL“',
    bloecke: [
      { art: 'bild', bild: 'sonder', breite: 112, legende: [
        ['«PERSONAL»', 'Essen und Trinken für unser Standpersonal. Kein Geld, kein Pfand. Die Kasse fragt nach, dann ist gebucht.'],
        ['Helfergruppen', 'Verpflegung für Bauhof, Feuerwehr, Künstler und andere Helfer. Gruppe antippen, Rückfrage bestätigen.'],
        ['Rabatt-Knöpfe', 'Kunde zahlt weniger: «BEKANNTE/FREUNDE» 100 %, «MARKTBESCHICKER» 20 %, «STAMMGAST», «REKLAMATION», «KULANZ» je 10 %. Ein Tipp – dann normal kassieren.'],
        ['«ANDERER RABATT …»', 'Öffnet das große Rabattfenster (nächste Seite).'],
        ['«Abbrechen»', 'Nichts buchen.'],
      ], text: '<b>So geht es:</b> Erst die Artikel in den Warenkorb legen. Dann «SONDER». Oben steht der Betrag des Bons. Oben der Block <b>GRATIS</b>: kein Geld, kein Pfand. Unten der Block <b>RABATT</b>: der Kunde zahlt weniger.' },
      { art: 'hinweis', text: 'Ist schon ein Rabatt gesetzt, steht er im Fenster, und du kannst ihn mit «Rabatt entfernen» wieder herausnehmen. Auf Pfand gibt es nie Rabatt. Der Betrag wird auf volle 20 Cent gerundet. «Helfer» unter «MEHR» gibt es nicht mehr – Helfer buchst du nur noch hier.' },
      { art: 'bild', bild: 'rabatt', breite: 120, legende: [
        ['Für wen?', 'Zuerst den Grund wählen. Der übliche Prozentsatz ist dann schon markiert.'],
        ['Wie viel Prozent?', 'Zum Ändern eine andere Zahl antippen.'],
        ['«Frei»', 'Eigenen Prozentsatz eintippen.'],
        ['Kontrollzeile', 'Grund, Prozent und um wie viel der Bon günstiger wird.'],
        ['«Rabatt entfernen»', 'Gegebenen Rabatt wieder herausnehmen.'],
        ['«Abbrechen»', 'Nichts ändern.'],
        ['«Rabatt übernehmen»', 'Rabatt in den Bon. Grün, sobald ein Grund gewählt ist.'],
      ], text: '<b>Das große Rabattfenster</b> öffnet sich über «ANDERER RABATT …». Hier gibt es auch «SONSTIGES» mit freiem Prozentsatz. Rabatt für nur einen Artikel: in der Zeile auf «%» tippen.' },
      { art: 'hinweis', text: '<b>Händlerausweis:</b> Scannt ein Marktbeschicker seinen Ausweis, setzt die Kasse den Rabatt von selbst. Pfand bleibt voll.' },
    ] },

  // ------------------------------------------------------------------------------------------------ Pfand
  { id: 'pfand', titel: '7. Pfand zurückgeben', unter: 'Der Kunde bringt Glas oder Feuerzange zurück',
    bloecke: [
      { art: 'bild', bild: 'pfand', breite: 178, spalten: 2, legende: [
        ['Warengruppe Pfand', 'Oder unten «PFAND» antippen – die Kasse springt hierher.'],
        ['Rückgabe-Kachel', 'Der rote Pfeil heißt: Geld geht an den Kunden zurück. Für Glas und Feuerzange zusammen gibt es eine eigene Kachel.'],
        ['«AUSZAHLUNG»', 'Der Kunde bekommt das Geld. Der Knopf ist rot.'],
        ['«BEHALTEN»', 'Der Kunde sagt „Behalt es“: Das Pfand wird Trinkgeld.'],
        ['«ALS SPENDE»', 'Der Kunde schenkt das Pfand dem Verein. Die Kasse fragt nach.'],
      ], text: 'Ein Minus-Bon ist rot. Kauft der Kunde gleich etwas Neues, kannst du Rückgabe und Kauf in einem Bon zusammen kassieren.' },
    ] },

  // ------------------------------------------------------------------------------------------------ Sammelbestellung
  { id: 'sammel', titel: '8. Sammelbestellung', unter: 'Viele Artikel auf einmal – über den Einkaufswagen über dem Warenkorb',
    bloecke: [
      { art: 'bild', bild: 'sammel', breite: 178, spalten: 2, legende: [
        ['Kopfzeile', 'Wie viele Artikel markiert sind und was zu zahlen ist.'],
        ['Spalte', 'Jede Warengruppe hat eine Spalte. Der Pfeil klappt sie ein und aus.'],
        ['Artikel-Karte', 'Jeder Tipp zählt einen dazu. Das rote Minus nimmt einen weg.'],
        ['Pfeil zurück', 'Zurück zur Kasse, die Auswahl bleibt.'],
        ['«ABBRUCH»', 'Alles verwerfen.'],
        ['«ÜBERNEHMEN»', 'Die Auswahl kommt in den Warenkorb.'],
        ['«BAR»', 'Übernehmen und gleich bar abschließen.'],
        ['«RÜCKGELD»', 'Übernehmen und zur Rückgeldseite.'],
        ['«MEHR»', 'Artikel als Bild, Farbe oder nur Text zeigen.'],
      ] },
    ] },

  // ------------------------------------------------------------------------------------------------ Parken
  { id: 'parken', titel: '9. Bons parken und verbinden', unter: 'Für Gruppen, die Runde für Runde holen und am Ende zusammen zahlen',
    bloecke: [
      { art: 'bild', bild: 'parken', breite: 178, spalten: 2, legende: [
        ['Kästchen', 'Antippen markiert den Bon (Häkchen).'],
        ['«⬇ HOLEN»', 'Holt diesen Bon zurück in den Warenkorb.'],
        ['Mülleimer', 'Geparkten Bon verwerfen. Oben steht dann «Geparkter Bon wurde gelöscht». [NEU]'],
        ['«🔗 VERBINDEN»', 'Markierte Bons zusammenfassen – mit gemeinsamer Summe.'],
        ['«✂ LÖSEN»', 'Verbundene Bons wieder trennen.'],
        ['«↩ ZURÜCK ZUR KASSE»', 'Zurück, ohne etwas zu holen.'],
      ] },
      { art: 'text', text: '<b>So geht es:</b> Artikel einbongen und auf «P» tippen – der Bon ist geparkt, die Zahl am «P» zählt mit. Später: Bei leerem Warenkorb auf «P» tippen. Die Bons der Gruppe markieren, «🔗 VERBINDEN», dann «⬇ ALLE HOLEN». Gleiche Artikel werden zusammengezählt. Danach ganz normal kassieren.' },
    ] },

  // ------------------------------------------------------------------------------------------------ Artikel-Info
  { id: 'info', titel: '10. Artikel-Info und „ausverkauft“', unter: 'Das blaue „i“ auf einer Kachel',
    bloecke: [
      { art: 'bild', bild: 'info1', breite: 95, legende: [
        ['«Verkäufe & Prognose» [NEU]', 'Wie viele Portionen heute an dieser Kasse verkauft wurden.'],
        ['Prognose [NEU]', 'Wie viel in der nächsten Stunde wohl verkauft wird. Am Anfang steht dort «Noch zu wenig Daten».'],
        ['«Kurzinformation»', 'Was im Artikel steckt.'],
      ] },
      { art: 'bild', bild: 'info2', breite: 95, legende: [
        ['«Allergene»', 'Für Kundenfragen. Darunter steht zum Beispiel «Alkoholhaltig». Bei Zweifeln frag die Standleitung.'],
        ['«Als ausverkauft markieren»', 'Sperrt den Artikel an allen Kassen. Danach steht hier «Wieder verfügbar machen».'],
        ['«Verkäufe & Prognose»', 'Springt zur Verkaufskurve.'],
        ['«Vollständige Produktinformationen»', 'Alle Angaben zum Artikel.'],
        ['«Schließen»', 'Fenster zu.'],
      ] },
      { art: 'bild', bild: 'ausverkauft', breite: 95, legende: [
        ['Vorschlag', 'Die Kasse schlägt ähnliche Artikel zum Mitsperren vor. Was nicht gesperrt werden soll: Haken wegtippen.'],
        ['«Abbrechen»', 'Nichts sperren.'],
        ['«Alle sperren (…)»', 'Sperrt alle Artikel mit Haken.'],
      ], text: 'Ein gesperrter Artikel lässt sich nirgends mehr verkaufen – auch nicht in Kombis oder zur Happy Hour.' },
    ] },

  // ------------------------------------------------------------------------------------------------ MEHR
  { id: 'mehr', titel: '11. MEHR – Funktionen', neu: true, unter: 'Der Knopf «MEHR» unten rechts oder die drei Striche oben',
    bloecke: [
      { art: 'bild', bild: 'mehr1', breite: 95, legende: [
        ['Reiter «Funktionen»', 'Öffnet immer zuerst.'],
        ['Reiter «⚙ Einstellungen»', 'Die Kasse für dich einstellen (nächste Seite).'],
        ['Geld', '«Entnahme», «Trinkgeld», «Pfandrückgabe», «Gutschein», «Wertmarke» (noch nicht freigeschaltet).'],
        ['Rückgabe', '«Reklamation».'],
        ['Kasse', '«🌙 Feierabend»: nur der Letzte am Abend, wenn die Standleitung es sagt.'],
      ] },
      { art: 'bild', bild: 'mehr2', breite: 95, legende: [
        ['Bon und Übersicht', '«Letzten Bon», «X-Bericht», «Kontostände», «Währungsrechner», «Bediener wechseln».'],
        ['Code mit der Kamera lesen [NEU]', 'Scanner kaputt? Mit «Kamera» liest das Tablet einen QR-Code: Code ins Bild halten und auslösen.'],
        ['«Schließen»', 'Fenster zu. Das × oben rechts tut dasselbe.'],
      ], text: 'Die Knöpfe haben feste Farben und Plätze. So findest du jede Funktion immer an derselben Stelle.' },
    ] },

  { id: 'einstellungen', titel: '12. MEHR – Einstellungen', neu: true, unter: 'Stell dir die Kasse so ein, wie du es magst',
    bloecke: [
      { art: 'bild', bild: 'einst1', breite: 95, legende: [
        ['Persönliche Einstellungen', 'Erst deinen Namen wählen – dann kannst du dir alles merken lassen (unten).'],
        ['«Artikel nebeneinander»', '3, 4 oder «Automatisch». Mehr nebeneinander = kleinere Kacheln, weniger schieben.'],
        ['«Ansicht»', '«Normal», «Schmal» oder «Linkshändig».'],
        ['«Kopfzeile»', '«Klein» oder «Immer ganz» (Seite <a data-teil="kopf"></a>).'],
        ['«Akku-Warnung ab»', 'Lässt die Standleitung eingestellt. Bitte nicht ändern.'],
      ], text: 'Ein Tipp schaltet sofort um. Speichern musst du nicht. Es gilt nur für diese Kasse.' },
      { art: 'bild', bild: 'einst2', breite: 95, legende: [
        ['«Kassenton»', 'Ton nach jedem Verkauf.'],
        ['«Mengenfenster»', 'Das Fenster für die Stückzahl an oder aus.'],
        ['«Grüner Haken nach dem Verkauf»', 'An oder aus. Mit «Dauer …» stellst du ein, wie lange er bleibt.'],
        ['«Erinnerung»', 'Rotes Fenster «Verkauf abschließen» an oder aus.'],
        ['«Erinnerung nach»', 'Nach wie vielen Sekunden: 15 bis 90.'],
        ['«Zum Fertigmachen»', 'Liste nach dem Bezahlen an oder aus. Darunter: großes Fenster nach «BAR», kleines Fenster über dem Warenkorb.'],
      ] },
      { art: 'bild', bild: 'persoenlich', breite: 95, legende: [
        ['«💾 So für mich merken»', 'Merkt sich deine Einstellungen. Sie kommen auf jede Kasse mit.'],
      ], text: '<b>Für dich merken [NEU]:</b> Wähle deinen Namen (Seite <a data-teil="anfang"></a>), stell alles ein und tippe oben im grünen Kasten auf «💾 So für mich merken». Wählst du dich später an einer anderen Kasse, fragt sie: «Möchtest du deine persönlichen Einstellungen übernehmen?» Mit «↩ Meine laden» holst du sie zurück, mit «🗑 Löschen» sind sie weg.' },
    ] },

  // ------------------------------------------------------------------------------------------------ Einzelne Fenster
  { id: 'fenster', weiter: true, titel: '13. Trinkgeld und Entnahme', unter: 'Geld, das nicht zu einem Verkauf gehört',
    bloecke: [
      { art: 'bild', bild: 'trinkgeld', breite: 95, legende: [
        ['Betrag antippen', 'Ein Tipp auf einen Betrag speichert das Trinkgeld sofort. Der grüne Haken bestätigt es.'],
        ['«Freier Betrag»', 'Anderen Betrag eintippen.'],
        ['«Abbrechen»', 'Nichts speichern.'],
        ['«Trinkgeld speichern»', 'Speichert den freien Betrag.'],
      ], text: '<b>Trinkgeld</b> öffnest du über «TRINKGELD» unten oder über «MEHR». Bonnummer und Bemerkung sind freiwillig.' },
      { art: 'bild', bild: 'entnahme', breite: 178, spalten: 2, legende: [
        ['1. Grund', 'Zum Beispiel «ESSEN PERSONAL» oder «EINKAUF LEBENSMITTEL». Der gewählte Grund ist orange umrandet.'],
        ['2. Betrag', 'Münzen und Scheine antippen – jeder Tipp zählt dazu. Krumme Beträge über «⌨ Anderer Betrag».'],
        ['3. Beleg', '«☐ BON / QUITTUNG VORHANDEN» oder «✗ KEIN BON».'],
        ['«Entnahme speichern»', 'Bleibt grau, bis alles gewählt ist.'],
      ], text: '<b>Bargeldentnahme</b> (über «MEHR» → «💶 Entnahme»): wenn du Geld aus der Kasse nimmst, zum Beispiel für einen Einkauf. Jede Entnahme wird mit Zeit, Name und Kasse aufgeschrieben. Nur nach Absprache mit der Standleitung.' },
    ] },

  { id: 'reklamation', titel: '14. Reklamation', unter: 'Über «REKLAMATION» – eine eigene Seite in drei Schritten',
    bloecke: [
      { art: 'bild', bild: 'rekl1', breite: 178, spalten: 2, legende: [
        ['«← Zurück»', 'Einen Schritt zurück.'],
        ['Warengruppen', 'Wie auf der Hauptseite.'],
        ['Artikel', 'Jeder Tipp zählt ein Stück. Die rote Zahl zeigt, wie viele.'],
        ['«+ Rum»', 'Für Getränke mit Schuss.'],
        ['«Reklamiert»', 'Alles, was reklamiert wird. Mit − und + korrigieren.'],
        ['«Weiter → Grund»', 'Zu Schritt 2.'],
        ['«Abbrechen» oben rechts', 'Reklamation beenden, nichts wird gebucht.'],
      ], text: '<b>Schritt 1 – Welche Artikel?</b> Beispiel: zwei kalte Glühwein, einer davon mit Rum.' },
      { art: 'text', text: '<b>Schritt 2 – Warum?</b> Grund antippen: «Kalt ausgegeben», «Verbrannt», «Verdorben», «Hat nicht geschmeckt», «Zu kleine Menge», «Falscher Artikel», «Beschädigt oder verschüttet», «Glas defekt / unrein» oder «Sonstiges».' },
      { art: 'bild', bild: 'rekl3', breite: 150, spalten: 2, vor: '<b>Schritt 3 – Was bekommt der Kunde?</b>', legende: [
        ['«ERSATZ»', 'Der Kunde bekommt neue Artikel, kostenlos.'],
        ['«AUSZAHLUNG»', 'Der Betrag kommt als Minus-Zeile in den Warenkorb. Dann «BAR» und das Geld auszahlen. Pfand läuft über die Glasrückgabe.'],
        ['«NICHTS»', 'Der Kunde ist zufrieden. Es wird nur vermerkt.'],
        ['Bonnummer', 'Freiwillig.'],
      ] },
    ] },

  { id: 'gutschein', weiter: true, titel: '15. Gutschein, Bon und X-Bericht', unter: 'Über «MEHR» und den Drucker-Knopf',
    bloecke: [
      { art: 'bild', bild: 'gutschein', breite: 100, legende: [
        ['«Verkaufen»', 'Neuen Gutschein verkaufen.'],
        ['«Einlösen»', 'Gutschein annehmen: Nummer scannen oder eintippen, prüfen lassen.'],
        ['Schein antippen', '5 bis 100 €. Der gewählte hat einen Haken.'],
        ['«⌨ Anderer Betrag»', 'Anderen Betrag eintippen.'],
        ['«Gutschein ausstellen und drucken»', 'Zeigt Betrag und „gültig bis“ und druckt den Gutschein.'],
      ], text: '<b>Gutschein einlösen:</b> Erst die Artikel in den Warenkorb. Dann «MEHR» → «🎁 Gutschein» → «Einlösen». Reicht das Guthaben nicht, wird es angerechnet und du kassierst den Rest ganz normal.' },
      { art: 'bild', bild: 'bondruck', breite: 95, legende: [
        ['«Suchen»', 'Bonnummer eintippen und suchen.'],
        ['«Letzte fünf Bons»', 'Antippen zeigt den Bon. «Drucken» druckt ihn noch einmal.'],
      ], text: '<b>Bon drucken</b> über den Drucker-Knopf unten oder «MEHR» → «Letzten Bon».' },
      { art: 'text', text: '<b>X-Bericht</b> («MEHR» → «📊 X-Bericht»): ein Zwischenstand zur Kontrolle. Er schließt die Kasse <b>nicht</b> ab und setzt nichts zurück. Du darfst ihn so oft ansehen, wie du willst. Den Tagesabschluss macht die Standleitung.' },
    ] },

  // ------------------------------------------------------------------------------------------------ Hilfe
  { id: 'hilfe', titel: '16. Wenn etwas nicht klappt', unter: 'Die häufigsten Meldungen – und was du tust',
    bloecke: [
      { art: 'zeilen', zeilen: [
        ['«Bon wurde gelöscht» [NEU]', 'Der Bon ist weg – mit dem großen Mülleimer, oder der letzte Artikel wurde herausgenommen. Aus Versehen? Bon einfach neu eintippen.'],
        ['«Kassen-PC nicht erreichbar …» [NEU]', 'Lade die Seite <b>nicht</b> neu und lass das Tablet an. Kassieren geht weiter, die Verkäufe bleiben auf dem Tablet. Sag der Standleitung Bescheid.'],
        ['Rotes Fenster «Verkauf abschließen !!!»', 'Ein Bon ist noch offen. «BAR», wenn bezahlt ist, sonst «WEITER VERKAUFEN» (Seite <a data-teil="erinnerung"></a>).'],
        ['Bildschirm ist dunkel', 'Einmal antippen. Die Kasse wacht auf, ohne dass etwas gebucht wird.'],
        ['Scan kommt nicht an', 'Lämpchen «SCANNER» gelb? Ein Eingabefeld ist offen. Fenster schließen, dann noch einmal scannen. Notfalls «MEHR» → «Kamera».'],
        ['Artikel lässt sich nicht antippen', 'Rotes Kreuz = ausverkauft. Ist er wieder da: «i» → «Wieder verfügbar machen».'],
        ['Knopf ist grau', 'Er wird gerade nicht gebraucht, zum Beispiel «BAR» bei leerem Warenkorb.'],
        ['Etwas anderes', 'Frag die Standleitung. Bitte nichts in versteckten Einstellungen ausprobieren.'],
      ] },
    ] },
];

module.exports = { VERSION, GUT_ZU_WISSEN, TEILE };
