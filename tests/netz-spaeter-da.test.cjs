// KC-NETZ-SPAETER-DA: Morgens nach Strom-aus ist der PC schneller hochgefahren als der 4G-Router mit seinem WLAN.
// Der Kassen-Start darf dann nicht dauerhaft „keine Adresse“ behalten, sondern übernimmt die Adresse, sobald das
// WLAN steht – ohne Fenster-Neustart. Läuft alles, wird nichts mehr umgestellt.
// Aufruf: node tests/netz-spaeter-da.test.cjs
'use strict';
const { TabletKassenStart } = require('../markt-kasse-suite/backend-source/kassen-start.js');
let rot = 0; const p = (t, b, z = '') => { console.log(`${b ? 'OK    ' : 'FEHLER'} ${t}${z ? '  [' + z + ']' : ''}`); if (!b) rot++; };
const netz = (liste) => Object.fromEntries(liste.map(([name, adresse]) => [name, [{ family: 'IPv4', internal: false, address: adresse }]]));

function kassenStart(kassen) {
  const ks = Object.create(TabletKassenStart.prototype);
  let jetzt = {};                                        // Router noch aus: keine Netzwerkkarte mit Adresse
  Object.assign(ks, { kassen, meldungen: [], aktiv: true, webserverPort: 8090, _festeAdresse: null, netze: () => jetzt,
    log: (t) => ks.protokoll.push(t), fehlerLog: () => {}, protokoll: [], dateiGeschrieben: 0 });
  ks._schreibeVerbindungsdatei = () => { ks.dateiGeschrieben++; };
  ks.setzeNetz = (n) => { jetzt = n; };
  return ks;
}

const kasse = { id: 'KASSE-01', port: 47401, token: 'T1' };
const ks = kassenStart([kasse]);
ks._waehleAdresse();
kasse.zettel = { adresse: '192.168.1.50', webserverPort: 8090, hash: 'x' };   // Zettel wurden mit der reservierten Adresse gedruckt
ks._waehleAdresse(); ks._pruefeZettel();
p('Start ohne Router: keine Adresse, klare Meldung', ks.lanAdresse === null && ks.meldungen.some((m) => m.schluessel === 'adresse-keine'));
p('Meldung sagt: warten, der PC prüft selbst neu (kein „Fenster neu starten“ als erster Schritt)',
  /prüft alle 15 s von selbst neu/.test(JSON.stringify(ks.meldungen.find((m) => m.schluessel === 'adresse-keine'))));

p('Router noch nicht da: erneute Prüfung ändert nichts', ks._pruefeAdresseErneut() === false && ks.dateiGeschrieben === 0);

ks.setzeNetz(netz([['WLAN', '169.254.7.7']]));   // Windows-Notadresse, solange kein DHCP antwortet
p('Nur Windows-Notadresse (169.254…): zählt nicht als Netz', ks._pruefeAdresseErneut() === false && ks.lanAdresse === null);

ks.setzeNetz(netz([['vEthernet (WSL)', '172.25.16.1'], ['WLAN', '192.168.1.50']]));
const geaendert = ks._pruefeAdresseErneut();
p('Router online: Adresse der Zettel wird übernommen – ohne Neustart', geaendert && ks.lanAdresse === '192.168.1.50', ks.lanAdresse);
p('Meldung „keine Adresse“ ist verschwunden', !ks.meldungen.some((m) => /^adresse-/.test(m.schluessel)), JSON.stringify(ks.meldungen.map((m) => m.schluessel)));
p('Verbindungsdatei für PC-Manager/QR-Prüfung neu geschrieben', ks.dateiGeschrieben === 1);
p('Im schwarzen Fenster steht „Netzwerk jetzt da“', ks.protokoll.some((t) => /Netzwerk jetzt da.*192\.168\.1\.50/.test(t)));

ks.setzeNetz(netz([['WLAN', '192.168.1.77']]));
p('Läuft alles: keine weitere Umstellung (stabile Adresse)', ks._pruefeAdresseErneut() === false && ks.lanAdresse === '192.168.1.50' && ks.dateiGeschrieben === 1);

// Router gibt dem PC eine ANDERE Adresse als auf den Zetteln -> deutliche Meldung, wird weiter beobachtet
const ks2 = kassenStart([{ id: 'KASSE-01', port: 47401, token: 'T1', zettel: { adresse: '192.168.1.50', webserverPort: 8090, hash: 'x' } }]);
ks2._waehleAdresse();
ks2.setzeNetz(netz([['WLAN', '192.168.1.66']]));
ks2._pruefeAdresseErneut();
p('Andere Adresse als auf den Zetteln: „PC-ADRESSE HAT SICH GEÄNDERT“', ks2.meldungen.some((m) => m.schluessel === 'adresse-geaendert') && !ks2.meldungen.some((m) => m.schluessel === 'adresse-keine'));
ks2.setzeNetz(netz([['WLAN', '192.168.1.50']]));
p('…und sobald der Router die reservierte Adresse vergibt, ist alles wieder gut', ks2._pruefeAdresseErneut() && ks2.lanAdresse === '192.168.1.50' && !ks2.meldungen.some((m) => /^adresse-/.test(m.schluessel)));

const ks3 = kassenStart([kasse]); ks3.aktiv = false; ks3._waehleAdresse();
p('Nach dem Beenden wird nichts mehr geprüft', ks3._pruefeAdresseErneut() === false);

console.log(rot ? `\n${rot} FEHLER` : '\nNetz später da: alles bestanden'); process.exit(rot ? 1 : 0);
