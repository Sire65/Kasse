/* Zentraler Umschalter für Hinweise, die nur während der Erprobung sichtbar sein dürfen. */
window.KC_RUNTIME_FLAGS=Object.freeze({
  testPhaseToolGuidance:true,
  candidateTestAccess:true,
  /* KC-ADMIN-OHNE-PIN-AUS (r173, Prüfung 7): Der Knopf „Adminbereich jetzt öffnen“ machte an der Kasse jeden
     Kassierer ohne PIN zum Hauptverwalter. Eigener Schalter, AUS. candidateTestAccess bleibt, weil die
     Stempeluhr es als Erprobungskennzeichen braucht. Nur für die Einrichtung am Entwicklungsrechner auf true. */
  developerAdminAccess:false,
  /* Uebergabeprotokoll fuer die Geldkassette (Bringen/Abholen, zwei Unterschriftszeilen,
     QR-Code mit dem vollstaendigen Belegdaten). EINGESCHALTET - zum Abschalten auf false. */
  uebergabeProtokoll:true
});
