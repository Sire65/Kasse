// KC Schulungs-Manager – eigene Ablage (KC-SCHULUNGS-MANAGER-EIGENE-ABLAGE, r186, 26.12.2026, sechzehnte Prüfung)
// VERSION 1.1.0
//
// Befund: Schulungs-Manager und echter PC-Manager liegen unter derselben Adresse und teilen sich damit den Browser-Speicher.
// Ein geübter Preis, eine geübte Vereinsangabe oder eine zum Üben eingespielte Sicherung standen danach im echten PC-Manager.
//
// Hier wird das an EINER Stelle getrennt, wie die Schreibsperre zur Datenbank. Die vielen Aufrufer bleiben unverändert:
//   - Lesen: was in diesem Fenster geübt wurde, sonst der Stand des echten PC-Managers (Übung beginnt mit echten Artikeln).
//   - Schreiben und Löschen: nur in die Ablage dieses Fensters (sessionStorage). Sie übersteht das Neuladen und endet mit dem Fenster.
//     So belegt die Übung auch keinen Platz im Speicher des echten PC-Managers.
//   - Gemeinsam bleiben nur Anmeldung, Fenster-Abgleich und Geräteinstanz (siehe GEMEINSAM).
//   - r187 (KC-SCHULUNG-TV-EIGENE-ABLAGE): Auch TV-Designer, TV-Vorführung und Money Butler der Schulung laden diese Datei. Der Money Butler
//     läuft als Rahmen im selben Fenster und teilt dessen Ablage. TV-Designer und Vorführung sind eigene Fenster: Sie benutzen die
//     Ablage des Fensters, das sie geöffnet hat, damit die Übersicht im Schulungs-Manager das Geübte zeigt. Eine Kopie bleibt im
//     eigenen Fenster, falls das andere geschlossen wird.
// Muss VOR allen Modulen geladen werden, die den Speicher benutzen. Diese Datei gibt es nur unter schulung/pc-manager/.
(function (global) {
  'use strict';
  if (global.KCSchulungEigeneAblage) return;
  const VERSION = '1.1.0', VOR = 'kcUebung:';
  const GEMEINSAM = new Set(['kc_manager_supabase_session_v1', 'kc_manager_fenster_v1', 'kc_manager_datenfluss_instanz_v1']);
  const istGemeinsam = (k) => GEMEINSAM.has(k);
  const echt = global.localStorage, eigen = global.sessionStorage, P = global.Storage.prototype;
  // Ablage des Übungsfensters, das dieses geöffnet hat (null: keins, geschlossen, fremd oder gerade beim Laden)
  const vomOeffner = () => { try { const o = global.opener; return o && !o.closed && o.KCSchulungEigeneAblage && o.KCSchulungEigeneAblage.getrennt() ? o.localStorage : null; } catch (e) { return null; } };
  // Wert in der eigenen Ablage: „=“ + Inhalt, oder „-“ für „hier gelöscht“.
  const lies = (k) => {
    const o = istGemeinsam(k) ? null : vomOeffner(); if (o) return o.getItem(k);
    if (!istGemeinsam(k)) { const w = P.getItem.call(eigen, VOR + k); if (w !== null) return w[0] === '=' ? w.slice(1) : null; }
    return P.getItem.call(echt, k);
  };
  const schreibe = (k, v) => {
    if (istGemeinsam(k)) return P.setItem.call(echt, k, v);
    const o = vomOeffner(); if (!o) return P.setItem.call(eigen, VOR + k, '=' + v);
    o.setItem(k, v);
    try { P.setItem.call(eigen, VOR + k, '=' + v); } catch (e) { P.removeItem.call(eigen, VOR + k); } // Kopie: ohne Platz lieber keine als eine alte
    return undefined;
  };
  const loesche = (k) => {
    if (istGemeinsam(k)) return P.removeItem.call(echt, k);
    const o = vomOeffner(); if (o) o.removeItem(k);
    if (P.getItem.call(echt, k) !== null) P.setItem.call(eigen, VOR + k, '-'); else P.removeItem.call(eigen, VOR + k);
    return undefined;
  };
  const namen = () => {
    const o = vomOeffner(); if (o) { const k = []; for (let i = 0; i < o.length; i++) k.push(o.key(i)); return k; }
    const n = new Set(Object.keys(echt));
    Object.keys(eigen).forEach((x) => { if (x.startsWith(VOR)) n.add(x.slice(VOR.length)); });
    return [...n].filter((k) => lies(k) !== null);
  };
  const METHODEN = {
    getItem: (k) => lies(String(k)),
    setItem: (k, v) => { schreibe(String(k), String(v)); },
    removeItem: (k) => { loesche(String(k)); },
    clear: () => { namen().filter((k) => !istGemeinsam(k)).forEach(loesche); },
    key: (i) => { const k = namen()[Number(i) || 0]; return k === undefined ? null : k; }
  };
  const ablage = new Proxy(Object.create(P), {
    get: (z, k) => { if (typeof k === 'symbol') return Reflect.get(P, k, echt); if (k === 'length') return namen().length; if (Object.prototype.hasOwnProperty.call(METHODEN, k)) return METHODEN[k]; const w = lies(k); return w === null ? Object.prototype[k] : w; },
    set: (z, k, v) => { schreibe(String(k), String(v)); return true; },
    deleteProperty: (z, k) => { loesche(String(k)); return true; },
    has: (z, k) => typeof k === 'string' && (k === 'length' || k in METHODEN || lies(k) !== null),
    ownKeys: () => namen(),
    getOwnPropertyDescriptor: (z, k) => { const w = typeof k === 'string' ? lies(k) : null; return w === null ? undefined : { value: w, writable: true, enumerable: true, configurable: true }; }
  });
  let getrennt = false;
  try { Object.defineProperty(global, 'localStorage', { configurable: true, enumerable: true, get: () => ablage }); getrennt = global.localStorage === ablage; } catch (e) { getrennt = false; }
  // Speichert der ECHTE PC-Manager, betrifft das dieses Fenster nicht mehr – sonst hielte es sich für veraltet und sperrte sich.
  global.addEventListener('storage', (e) => { if (getrennt && (e.key === null || !istGemeinsam(e.key))) e.stopImmediatePropagation(); }, true);
  global.KCSchulungEigeneAblage = { version: VERSION, getrennt: () => getrennt, istGemeinsam };
})(window);
