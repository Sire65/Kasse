# Entwicklungs-Schnellzugang V0.29.19 – ENTFERNT

**Stand 18.12.2026 (KC-MANAGER-SPERRE-OHNE-HINTERTUER): Diese Funktion gibt es nicht mehr.**

Der Schnellzugang war eine temporäre Funktion der Entwicklungs- und Testphase: Ein Doppelklick auf die
Überschrift im Dialog „Manager entsperren“ gab den PC-Manager ohne PIN frei. Seine eigene Beschreibung
verlangte: „Die Erweiterung ist vor einer Produktivfreigabe vollständig zu entfernen.“ Bei der Prüfung von
Kasse und PC-Manager (Punkt 12) wurde das nachgeholt.

## Was jetzt gilt

- Der PC-Manager öffnet nur noch mit der sechsstelligen Master-PIN.
- „Auf diesem PC angemeldet bleiben“ funktioniert unverändert.
- Ein Doppelklick auf die Überschrift bewirkt nichts mehr; es gibt kein Entwicklungs-Banner mehr.

## Wichtig: Master-PIN nicht verlieren

Es gibt keinen Ersatzweg ohne PIN mehr. Bitte die Master-PIN sicher verwahren (z. B. beim Vorstand hinterlegen).

## Technik

- `pc-manager/dev-quick-access.js` und `schulung/pc-manager/dev-quick-access.js` enthalten keinen Schnellzugang mehr.
  Die Dateien laden weiterhin die Zusatzmodule des PC-Managers; deshalb bleibt der Dateiname.
- `dev-quick-access.css` bleibt unverändert liegen (wird nicht mehr gebraucht, stört nicht).
- Test: `tests/manager-sperre-kein-schnellzugang.test.cjs`
