// KC-KASSE-DIALOG-SCHLIESSEN (16.12.2026, Betreiber-Befund "Konten & Rechnungen"):
// Ein Fenster der Kasse ist ein <dialog> mit <form method="dialog">. Das × und "Abbrechen"/
// "Schließen" sind dort Absende-Knöpfe. Enthält das Formular ein Pflichtfeld (z. B. "Name *"
// bei Konten & Rechnungen), prüft der Browser vor dem Schließen die Felder - ist eines leer,
// bleibt das Fenster offen und man kommt nicht mehr heraus.
// Lösung an der Quelle: Knöpfe zum Schließen/Abbrechen bekommen "formnovalidate". Dann schließt
// das Fenster immer, ohne Prüfung und ohne etwas zu speichern. Speichern-Knöpfe bleiben
// unverändert und prüfen weiterhin die Pflichtfelder.
// Gilt auch für Fenster, die erst später per Programm entstehen (Klick wird vorher abgefangen).
(function () {
  'use strict';
  var BUILD = '1.0.0';
  var SCHLIESS_WERTE = { close: 1, cancel: 1, schliessen: 1, abbrechen: 1 };

  function istSchliessKnopf(b) {
    if (!b || b.tagName !== 'BUTTON') return false;
    var typ = (b.getAttribute('type') || 'submit').toLowerCase();
    if (typ !== 'submit') return false;
    var form = b.form;
    if (!form || String(form.getAttribute('method') || '').toLowerCase() !== 'dialog') return false;
    var wert = String(b.getAttribute('value') || '').toLowerCase();
    if (SCHLIESS_WERTE[wert]) return true;
    return /(^|\s)icon-close(\s|$)/.test(b.className || '');
  }

  function markiere(b) {
    if (istSchliessKnopf(b) && !b.hasAttribute('formnovalidate')) b.setAttribute('formnovalidate', '');
  }

  function alleMarkieren(wurzel) {
    var liste = (wurzel || document).querySelectorAll('form[method="dialog"] button');
    for (var i = 0; i < liste.length; i++) markiere(liste[i]);
  }

  // Vor der Prüfung des Browsers greifen: Klick (Erfassungsphase) läuft vor dem Absenden.
  function beiKlick(e) {
    var b = e.target && e.target.closest ? e.target.closest('button') : null;
    if (b) markiere(b);
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('click', beiKlick, true);
    document.addEventListener('pointerdown', beiKlick, true);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { alleMarkieren(document); });
    else alleMarkieren(document);
  }

  var api = { BUILD: BUILD, istSchliessKnopf: istSchliessKnopf, alleMarkieren: alleMarkieren };
  if (typeof window !== 'undefined') window.KCDialogSchliessen = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
