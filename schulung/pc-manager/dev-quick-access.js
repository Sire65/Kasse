/* KC-MANAGER-SPERRE-OHNE-HINTERTUER (18.12.2026): Der "Entwicklungs-Schnellzugang" aus V0.29.19 (Doppelklick auf die
   Ueberschrift des Entsperrdialogs oeffnete den Manager ohne PIN) ist ENTFERNT - wie in seiner eigenen Beschreibung
   fuer die Produktivfreigabe verlangt. Der Manager oeffnet nur noch mit der Master-PIN (oder "Auf diesem PC
   angemeldet bleiben"). Diese Datei laedt weiterhin die Zusatzmodule (siehe unten); ihr Name bleibt, damit die
   Einbindung in index.html und die Modulliste unveraendert bleiben.
*/

/* Zusatzmodule getrennt und in fester Reihenfolge laden. Ein gemeinsamer Git-Hauptstand, keine Parallelversion. */
(()=>{
  const modules=[
    ['inventory-supabase-integration.js?build=0.1.0','data-kc-inventory-supabase'],
    ['kc-communication-client.js?build=0.2.0','data-kc-communication-client'],
    ['kc-communication-adapters.js?build=0.2.0','data-kc-communication-adapters'],
    ['kc-finance-bridge.js?build=1.0.0','data-kc-finance-bridge'],
    ['kc-supabase-tabellen.js?build=1.2.0','data-kc-supabase-tabellen'],
    ['kc-finance-uebergaben.js?build=1.4.2','data-kc-finance-uebergaben'],
    ['kc-tagesabschluss-versand.js?build=1.0.1','data-kc-tagesabschluss-versand'],
    ['time-clock-supabase-sync.js?build=1.0.0','data-kc-timeclock-sync'],
    ['kc-schulung-kachel.js?build=1.0.0','data-kc-schulung-kachel'],
    ['kc-claude-merge-ui.js?build=1.0.0','data-kc-claude-merge-ui'],
    ['kc-database-center.js?build=1.0.0','data-kc-database-center'],
    ['kc-supplier-link.js?build=1.0.2','data-kc-supplier-link'] // KC-PRUEFUNG-ELF-REST: 1.0.2 Nummernänderung
  ];
  function loadAt(i){if(i>=modules.length)return;const [src,attr]=modules[i];if(document.querySelector(`script[${attr}]`)){loadAt(i+1);return;}const s=document.createElement('script');s.src=src;s.setAttribute(attr,'1');s.onload=()=>loadAt(i+1);s.onerror=()=>{console.error('KC Zusatzmodul konnte nicht geladen werden:',src);loadAt(i+1);};document.head.appendChild(s);}
  loadAt(0);
})();
