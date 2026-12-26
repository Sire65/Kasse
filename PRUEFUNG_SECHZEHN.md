# Sechzehnte Prüfung – Kasse und PC-Manager (26.12.2026)

Geprüft wurde der Stand r185. Korrigiert wurde mit r186 – jeder Fund mit Test, der den Fehler am Stand r185 zeigt, und eigenem Dauertest.
Dieses Repo ist öffentlich: keine Namen, Schlüssel, Beträge oder Mitgliederdaten.

## Was geprüft wurde

- Echte Kasse und Schulungskasse **gleichzeitig** offen im selben Browser, auch mit mehrfachem Neuladen.
- Alle Übungswege: Schulungskasse, Schulungstablet (`?schulung=1`), Schulungsvideo, interaktive Schulung aus dem PC-Manager, Trainingsknopf.
- Vergleich des gesamten Kassenspeichers vor und nach jeder Tätigkeit in der Übung.
- Schulungs-PC-Manager und echter PC-Manager nacheinander und gleichzeitig im selben Browser, auch mit geübter Wiederherstellung einer Sicherung.
- Geparkte und verbundene Bons, Konten und Sammelrechnungen, Aufteilung „Auf Konto“ im Tagesabschluss.

## Funde und Korrekturen (r186)

| Nr. | Wo | Fund | Korrektur (Kennung) |
|---|---|---|---|
| 1 | Schulungskasse, Schulungsvideo, interaktive Schulung | Sie stellten die gemeinsamen Einstellungen auf Übung. War die Schulungskasse gleichzeitig offen oder lief vorher das Video, buchte die echte Kasse nach dem nächsten Neuladen echte Verkäufe als Übung. Ein echter Gutschein galt als Übung und umgekehrt | Übungsfenster behalten Übungsmodus, Kennung und Bonnummer für sich (`KC-UEBUNG-SCHREIBT-NICHT-ECHT`); beim Gutschein zählt die Kasse im eigenen Fenster (`KC-GUTSCHEIN-EIGENES-FENSTER`) |
| 2 | Schulungstablet, Video, interaktive Schulung, Trainingsknopf | „Stoßzeiten“ oder „Training aus“ vom PC-Manager beendete dort die Übung, danach wurde echt gebucht. Ein offener Übungsbon wurde dabei zum echten Verkauf | reine Übungsgeräte bleiben immer in der Übung (`KC-UEBUNGSGERAET-BLEIBT`); das Training endet erst bei leerem Einkaufswagen (`KC-TRAINING-ENDE-NUR-OHNE-BON`) |
| 3 | Schulungskasse | Geübtes Einstellen (Preis, Warengruppe, Bonkopf, Knöpfe) änderte die echte Kasse. Eine geübte Sammelrechnung stellte echte Kontobuchungen auf „berechnet“ oder „bezahlt“ | eigene Ablage für Einstellungen; Artikel, Gruppen, Kombis und Angebote gelten nur bis zum Neuladen; Sammelrechnungen nur in der echten Kasse (`KC-SCHULUNG-AENDERT-NICHT-ECHT`) |
| 4 | Schulungskasse | Die Übungskonten waren danach in der echten Kasse auswählbar | eigene Liste; Reste werden ausgeblendet, außer es liegt eine echte Buchung darauf (`KC-UEBUNGSKONTO-NUR-UEBUNG`) |
| 5 | Geparkte Bons, verbunden | Verbundene echte Bons ließen sich in der Übung holen und waren dann ohne Umsatz weg, geübte wurden echt gebucht. Bei vollem Speicher waren sie doppelt da | gleiche Sperre wie bei einzelnen Bons; Echte und Geübte lassen sich nicht verbinden (`KC-PARKGRUPPE-GETRENNT`) |
| 6 | Tagesabschluss | Die Aufteilung „Auf Konto“ konnte von der Summe darüber abweichen (Uhr zurückgestellt) | beide rechnen aus denselben Bons (`KC-KONTO-AUFTEILUNG-WIE-SUMME`) |
| 7 | Schulungs-PC-Manager | **Schwerster Fund.** Er teilte sich den Speicher mit dem echten PC-Manager. Schon das Öffnen ersetzte dort Verkäufe, Trinkgeld, Abschlüsse und Bargeldbewegungen durch Vorführdaten; geübte Preise und Angaben galten echt, eine geübte Wiederherstellung hätte alles ersetzt | eigene Ablage je Übungsfenster, der echte Speicher wird nur gelesen (`KC-SCHULUNGS-MANAGER-EIGENE-ABLAGE`) |

Dauertests: `tests/pruefung-sechzehn-kasse.test.cjs` (S1–S6) und `tests/pruefung-sechzehn-manager.test.cjs` (Fund 7), jeweils mit Gegenprobe für den echten Betrieb.
Am Stand r185 schlagen alle Teile fehl.

**Wo die Funde auftreten konnten:** Schulungskasse und Schulungs-PC-Manager (`schulung/…`) gehören nicht zum Stand-Paket. Auf den Kassen-PCs gibt es sie nicht,
nur über die Internetadresse. Dort teilen sie den Speicher mit Kasse und PC-Manager unter derselben Adresse (z. B. PC-Manager zu Hause) – das betrifft
die Funde 3, 4 und 7. Schulungstablet (`?schulung=1`), Schulungsvideo, interaktive Schulung und Trainingsknopf gibt es auch am Stand (Funde 1, 2 und 5).
Fund 6 betrifft jede Kasse.

## Geändertes Verhalten

- In der Schulungskasse geänderte Artikel und Preise gelten nur dort und nur bis zum Neuladen. Die Kasse sagt das beim Speichern.
- Eine Sicherung oder Datei vom PC-Manager, die in der Schulungskasse eingespielt wird, gilt wie bisher auch für die echte Kasse.
- Schulungsvideo und interaktive Schulung lassen sich nicht mehr auf „echt“ umschalten. „Stoßzeiten“ lässt sich dort üben, die Übung läuft weiter.
- Schaltet der PC-Manager Training ab, während ein Übungsbon offen ist, wird dieser Bon noch als Übung beendet.
- Schulungs-PC-Manager: Geübtes gilt bis zum Schließen des Fensters (Neuladen übersteht es). Ein neues Fenster beginnt wieder mit Artikeln und Angaben des echten
  PC-Managers und den Vorführdaten.
- Acht vorhandene Tests sind angepasst, weil die Schulung jetzt in eigener Ablage speichert und die gemeinsamen Angaben unverändert lässt:
  `pruefung-elf-kasse` (E6), `schulung-angleichen`, `kasse-mehr-einstellungen`, `kasse-plus-zeichen`, `kassenname-aus-kennung`, `pruefung-fuenf-niedrig-a`,
  `pruefung-fuenf-manager-speichern`; `pruefung-fuenf-void-protokoll` nur wegen der Modulnummer.

## Nicht behoben

- Preise und Einstellungen, die vor r186 beim Üben geändert wurden, sind nicht gekennzeichnet. Artikel und Preise an Geräten mit Schulungskasse einmal ansehen.
- Gutscheine, die vor r186 bei gleichzeitig offener Schulungskasse ausgestellt wurden, können falsch gekennzeichnet sein.
- Wurde der Schulungs-PC-Manager vor r186 im Browser des echten PC-Managers geöffnet, stehen dort Vorführdaten. Der vorherige Stand ist gesichert:
  im echten PC-Manager unter „Vorführdaten“ auf „Vorführdaten entfernen“ tippen (vorher Vollsicherung). Danach Eingelesenes ist dann neu einzulesen.
- TV-Designer und Money Butler im Schulungs-PC-Manager haben weiterhin keine eigene Ablage. Ebenso gehen Aufträge an den Manager-Dienst (z. B. Fernbefehle,
  Nachrichten an Kassen) auch aus der Schulung hinaus; so war es seit r157 festgelegt. Zu entscheiden: auch das sperren?
- Kurzcode für Wechselgeld: Derselbe Betrag lässt sich am selben Tag nur einmal per Kurzcode einbuchen (Schutz gegen doppeltes Einlesen, so gewollt).
- Unverändert offen: die Punkte aus `PRUEFUNG_FUENFZEHN.md`, Abschnitt „Nicht behoben“.

## Nicht geprüft

- Echte Geräte am Stand (Tablets, Bondrucker, Fernseher), echtes Netz, echte Vereinsdatenbank.
- TSE über Cloud (Schalter ist aus).

## Prüfergebnis

Alle 377 Testdateien ausgeführt. 15 waren im ersten Durchgang rot: 9 brauchen eine echte Netzwerkadresse oder Internetanzeige und sind im Einzellauf mit Netz grün,
5 prüften das alte Speichern der Schulung (angepasst, siehe oben) und sind grün. `fernseher` schlug in 4 Einzelläufen mit Netz einmal fehl (Zahl der Neustarts), sonst grün.
