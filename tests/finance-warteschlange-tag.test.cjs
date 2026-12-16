'use strict';
// KC-FINANCE-WARTESCHLANGE-TAG (05.12.2026): Wechselgeld vom Kassenwart kam an den Kassen nicht an.
// Befund am Weihnachtsmarkt: In der Warteschlange des Mini-PCs lag noch eine Uebergabe vom 04.12.
// Die Kasse bekam immer nur die aelteste offene Uebergabe, lehnte sie als "anderer Geschaeftstag"
// still ab - die Uebergabe vom 05.12. kam nie an die Reihe. Zusaetzlich schickte ein PC-Manager auf
// einem anderen PC morgens alle alten Uebergaben erneut an den Stand.
// Geprueft wird:
//  1. der Mini-PC gibt der Kasse die aelteste Uebergabe fuer HEUTE, alte und kuenftige blockieren nicht,
//  2. Uebergaben ohne Datum (aeltere Pakete) und kaputte Eintraege verhalten sich wie bisher bzw. stoeren nicht,
//  3. der Geschaeftstag gilt in deutscher Zeit (auch kurz nach Mitternacht),
//  4. der PC-Manager schickt Uebergaben vergangener Tage nicht mehr an die Kassen, heutige und kuenftige weiter,
//  5. PC-Manager und Schulungs-PC-Manager sind gleich, die Seite laedt die neue Fassung.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const WURZEL = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(WURZEL, p), 'utf8');
let rot = 0;
const p = (name, ok, info) => { if (!ok) rot++; console.log(`${ok ? 'OK    ' : 'FEHLER'}  ${name}${info ? ' - ' + info : ''}`); };

// ---------- 1.-3. Mini-PC (Manager-Dienst) ----------
// Die beiden Funktionen werden aus dem Quelltext geholt, damit der Test ohne die nativen Module des Dienstes laeuft.
const dienst = lies('markt-kasse-suite/backend-source/manager-companion/index.js');
const anfang = dienst.indexOf('function geschaeftstagBerlin');
const ende = dienst.indexOf("const SERVICE_TYPE = 'kcsync';");
p('Dienst: Auswahlfunktionen vorhanden', anfang > 0 && ende > anfang);
const ctx = {};
vm.runInNewContext(dienst.slice(anfang, ende) + '\nthis.waehle=waehleFinanceUebergabe;this.tag=geschaeftstagBerlin;', ctx);
const { waehle, tag } = ctx;

const eintrag = (id, payload) => ({ transfer_id: id, payload: typeof payload === 'string' ? payload : JSON.stringify(payload) });
const HEUTE = '2026-12-05';
const zeile = [
  eintrag('alt-540#kasse-01', { type: 'topup', total: 540, effectiveDate: '2026-12-04' }),
  eintrag('kaputt', '{nicht json'),
  eintrag('morgen#kasse-01', { type: 'opening', total: 900, effectiveDate: '2026-12-06' }),
  eintrag('heute-1718#kasse-01', { type: 'opening', total: 1718.5, effectiveDate: HEUTE }),
  eintrag('heute-spaeter#kasse-01', { type: 'topup', total: 100, effectiveDate: HEUTE })
];
const r = waehle(zeile, HEUTE);
p('alte Uebergabe vom Vortag blockiert nicht mehr', r && r.transferId === 'heute-1718#kasse-01', r && r.transferId);
p('Paket wird unveraendert weitergegeben', r && r.payload.total === 1718.5 && r.payload.effectiveDate === HEUTE);
p('ohne Uebergabe fuer heute: keine (statt einer alten)', waehle(zeile.slice(0, 3), HEUTE) === null);
p('leere Warteschlange: keine', waehle([], HEUTE) === null && waehle(undefined, HEUTE) === null);
p('aelteres Paket ohne Datum wird wie bisher geliefert', waehle([eintrag('ohne', { total: 5 })], HEUTE)?.transferId === 'ohne');
p('businessDate zaehlt wie an der Kasse vor effectiveDate',
  waehle([eintrag('b', { businessDate: HEUTE, effectiveDate: '2026-12-04' })], HEUTE)?.transferId === 'b');
p('Geschaeftstag in deutscher Zeit: 00:30 Uhr am 05.12. ist der 05.12.', tag(new Date('2026-12-04T23:30:00Z')) === '2026-12-05');
p('Geschaeftstag in deutscher Zeit: 23:30 Uhr am 04.12. ist der 04.12.', tag(new Date('2026-12-04T22:30:00Z')) === '2026-12-04');
const kompakt = dienst.replace(/\s+/g, '');
for (const tabelle of ['finance_bridge_transfers', 'cash_transfer_queue']) {
  p(`Dienst fragt ${tabelle} ueber die Auswahl ab (nicht mehr nur den aeltesten Eintrag)`,
    kompakt.includes(`waehleFinanceUebergabe(this.db.prepare('SELECTtransfer_id,payloadFROM${tabelle}WHEREregister_label=?ANDdelivered=0ORDERBYcreated_atASC').all(label),geschaeftstagBerlin())`)
    && !kompakt.includes(`FROM${tabelle}WHEREregister_label=?ANDdelivered=0ORDERBYcreated_atASCLIMIT1`));
}
p('nichts wird geloescht oder als zugestellt markiert', !/DELETE FROM finance_bridge_transfers/.test(dienst));

// ---------- 4. PC-Manager ----------
function managerLaden(datei, heute) {
  const g = {
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { addEventListener() {}, getElementById: () => null, hidden: false },
    setInterval() {}, setTimeout() {},
    localBusinessDate: () => heute,
    isBusinessDate: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '')
  };
  g.window = g;
  vm.runInNewContext(lies(datei), g);
  return g.KCMoneyButlerCloudIntake;
}
const mgr = managerLaden('pc-manager/kc-money-butler-cloud-intake.js', HEUTE);
p('PC-Manager: Uebergabe vom Vortag wird nicht mehr an die Kassen geschickt', mgr.istVergangen({ effectiveDate: '2026-12-04' }) === true);
p('PC-Manager: Uebergabe fuer heute geht weiter an die Kassen', mgr.istVergangen({ effectiveDate: HEUTE }) === false);
p('PC-Manager: Uebergabe fuer morgen geht weiter (Mini-PC haelt sie bis zum Tag zurueck)', mgr.istVergangen({ effectiveDate: '2026-12-06' }) === false);
p('PC-Manager: ohne gueltiges Datum keine stille Sperre (decodeRow prueft das Datum)', mgr.istVergangen({}) === false);
const intake = lies('pc-manager/kc-money-butler-cloud-intake.js');
const iSperre = intake.indexOf('if(istVergangen(payload))continue;');
p('PC-Manager: Pruefung steht vor beiden Weitergabe-Wegen', iSperre > 0 && iSperre < intake.indexOf('await anKasseGeben(row,payload);') && iSperre < intake.indexOf('await queueCashTransferPayload(payload);'));

// ---------- 5. Gleichstand und Laden ----------
p('Schulungs-PC-Manager ist gleich', intake === lies('schulung/pc-manager/kc-money-butler-cloud-intake.js'));
p('PC-Manager laedt die neue Fassung', /kc-money-butler-cloud-intake\.js\?build=1\.5\.1"/.test(lies('pc-manager/index.html')));
p('Schulungs-PC-Manager laedt die neue Fassung', /kc-money-butler-cloud-intake\.js\?build=1\.5\.1"/.test(lies('schulung/pc-manager/index.html')));

console.log(rot ? `\n${rot} FEHLER` : '\nKC-FINANCE-WARTESCHLANGE-TAG: alle Pruefungen OK');
process.exit(rot ? 1 : 0);
