/* KC-WECHSELGELD-UEBERGABE-NR (r193) – die eine Stelle für Übergabe-Nummer und Kurzcode.
   Jede Geldübergabe hat eine eindeutige Kennung (transferId). Daraus wird eine vierstellige Übergabe-Nummer gerechnet; sie steht auf dem
   Beleg, im PC-Manager, im Money Butler, an der Kasse und im Kurzcode. So erkennt die Kasse dieselbe Übergabe auch dann, wenn sie erst
   abgetippt und dann gescannt oder direkt gesendet wird.
   Kurzcode neu: Art-Kasse-Betrag-Nummer-Prüfziffer, z. B. 2-1-006000-4831-7 (Prüfziffer nach Luhn über alle 12 Ziffern davor).
   Kurzcode alt: Art-Kasse-Betrag-Prüfziffer (bis r192) wird weiter gelesen, trägt aber keine Nummer. */
(function (global) {
  'use strict';
  const stamm = (id) => String(id || '').split('#')[0];
  function luhn(ziffern) {
    let s = 0, doppelt = true;
    for (let i = ziffern.length - 1; i >= 0; i--) { let z = Number(ziffern[i]); if (doppelt) { z *= 2; if (z > 9) z -= 9; } s += z; doppelt = !doppelt; }
    return (10 - (s % 10)) % 10;
  }
  function altePruefziffer(ziffern) { let q = 0; for (let i = 0; i < ziffern.length; i++) q += Number(ziffern[i]) * (i + 2); return q % 10; }
  const istKurzcode = (id) => /^KURZCODE-/.test(String(id || ''));
  // Nummer einer Übergabe: aus der Kennung gerechnet; ein Kurzcode trägt sie selbst. '' = unbekannt (alter Kurzcode, keine Kennung)
  function nummer(id) {
    const s = stamm(id); if (!s) return '';
    if (istKurzcode(s)) { const m = s.match(/^KURZCODE-\d{8}(\d{4})-/); return m ? m[1] : ''; }
    let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return String((h >>> 0) % 10000).padStart(4, '0');
  }
  // Kurzcode einer Übergabe; null, wenn der Betrag nicht hineinpasst (über 9.999,99 Euro)
  function kurzcode(art, kasse, betrag, id) {
    const cent = String(Math.round(Number(betrag) * 100)).padStart(6, '0');
    if (cent.length > 6) return null;
    const nr = nummer(id), kopf = `${art === 'opening' ? '1' : '2'}${kasse}${cent}`;
    return `${kopf[0]}-${kopf[1]}-${cent}-${nr}-${luhn(kopf + nr)}`;
  }
  function fehler(text, grund) { const f = new Error(text); f.grund = grund; return f; }
  function lies(eingabe) {
    const teile = String(eingabe || '').trim().replace(/\s+/g, '').split('-');
    if (teile.length !== 4 && teile.length !== 5) throw fehler('Format muss Vorgangsart-Kasse-Betrag-Nummer-Prüfziffer sein, z. B. 2-1-060000-4831-7', 'format');
    const [art, kasse, cent] = teile, nr = teile.length === 5 ? teile[3] : '', pz = teile[teile.length - 1];
    if (!/^[12]$/.test(art)) throw fehler('Erste Ziffer muss 1 (Anfangsbestand) oder 2 (Nachfüllung) sein', 'format');
    // Zweite Ziffer = Kassennummer 1-8 (KASSE-01 bis KASSE-08), 9 = gemeinsam für KASSE-01 und KASSE-02.
    if (!/^[1-9]$/.test(kasse)) throw fehler('Zweite Ziffer muss die Kassennummer (1 bis 8) oder 9 für mehrere gemeinsam sein', 'format');
    if (!/^\d{6}$/.test(cent)) throw fehler('Betrag muss genau 6 Ziffern haben', 'format');
    if (teile.length === 5 && !/^\d{4}$/.test(nr)) throw fehler('Übergabe-Nummer muss genau 4 Ziffern haben', 'format');
    if (!/^\d$/.test(pz)) throw fehler('Prüfziffer muss eine einzelne Ziffer sein', 'format');
    const kopf = art + kasse + cent;
    if (Number(pz) !== (nr ? luhn(kopf + nr) : altePruefziffer(kopf))) throw fehler('Prüfziffer stimmt nicht - bitte den Code noch einmal genau ablesen und eingeben', 'pruefziffer');
    if (!(Number(cent) > 0)) throw fehler('Betrag muss größer als 0 sein', 'format');
    return { art: art === '1' ? 'opening' : 'topup', kasseZiffer: kasse, total: Number(cent) / 100, nummer: nr, ziffern: kopf + nr };
  }
  // Dieselbe Übergabe behält ihre Kennung, bis sich am Inhalt etwas ändert. vorher = zuletzt gemerkte Übergabe oder null
  function behalteKennung(vorher, payload) {
    const { transferId, time, poolId, checksum, ...rest } = payload, merkmal = JSON.stringify(rest);
    const u = vorher && vorher.merkmal === merkmal ? vorher : { id: transferId, time, poolId, merkmal, gesendet: false };
    payload.transferId = u.id; payload.time = u.time; if (poolId) payload.poolId = u.poolId;   // Kassette: poolId ist aus der Kennung gebildet
    return u;
  }
  global.KCWechselgeldNr = { nummer, kurzcode, lies, istKurzcode, behalteKennung, VERSION: '1.0.0' };
})(typeof window !== 'undefined' ? window : globalThis);
