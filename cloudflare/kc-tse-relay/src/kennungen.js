/* KC TSE-Relay (Cloud): Kennungen. fiskaly verlangt UUIDs (Version 4) fuer Vorgang und Kasse.
 * Die Kasse schickt ihre eigene Kennung; daraus wird immer dieselbe UUID abgeleitet, damit eine
 * wiederholte Anfrage denselben Vorgang trifft und nicht ein zweites Mal signiert wird. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function istUuid(text) { return typeof text === 'string' && UUID.test(text); }

export async function uuidAus(text) {
  const roh = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text))));
  const b = roh.slice(0, 16);
  b[6] = (b[6] & 0x0f) | 0x40; // Version 4
  b[8] = (b[8] & 0x3f) | 0x80; // Variante
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// Vorgang: eine echte UUID der Kasse wird unveraendert (klein geschrieben) verwendet.
export async function vorgangsKennung(transaktionId) {
  return istUuid(transaktionId) ? transaktionId.toLowerCase() : uuidAus('kc-tse-vorgang:' + transaktionId);
}

// Kasse: fiskaly erlaubt eine Kassen-Kennung nur an EINER TSE - deshalb geht die TSE mit ein.
export async function kassenKennung(tssId, kasseId) {
  return uuidAus('kc-tse-kasse:' + String(tssId).toLowerCase() + ':' + kasseId);
}
