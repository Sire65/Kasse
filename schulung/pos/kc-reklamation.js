/* KC REKLAMATION - schneller, eigenstaendiger Ablauf.                                09.09.2026
 * ANLASS (Betreiber): "Button drücken, Grund antippen und wählen. Ersatz oder Auszahlung oder
 * nix. Der Ablauf soll einfach, bedienerfreundlich und schnell sein - keine Rückfrage zu
 * Bonnummer, jetzt muss nur noch der Artikel schnell angewählt werden." Drei Schritte, alles
 * Antippen, kein Pflichttext. Rührt den laufenden Warenkorb NIE an - jedes Ergebnis bucht
 * sofort und für sich (siehe kcReklamationBuchenPosten in app.js).
 * Läuft überall (Standard-Ansicht UND Aufbau), eigene, einfache CSS-Klassen.
 *
 * 0.2.0 (09.10.2026, Betreiber: "unter Reklamation die Warengruppen wie auf der Kassenseite und
 * darunter jeweils die Bilder der Artikel mit einer Anzahl. Z. B. reklamiert ein Kunde 3 kalte
 * Glühwein ... Auf die Bildgröße achten, dass alles sauber drauf passt und die Bilder gut zu
 * erkennen sind. Schuss Rum und Amaretto muss berücksichtigt werden. Alles übersichtlich."):
 * Schritt 1 zeigt Bildkacheln wie die Kasse. Jedes Antippen zählt 1 Stück (Zahl auf der Kachel),
 * bei Artikeln mit Schuss gibt es darunter "+ Rum" / "+ Amaretto". Rechts steht, was reklamiert
 * wird, mit − / + und Summe; "Weiter" führt zu Grund und Ergebnis. Mehrere Artikel in einem
 * Vorgang. Pfand-Rückgaben, Pfand und freie Beträge erscheinen hier nicht.
 *
 * 0.4.0 (r176, 23.12.2026, KC-REKLAMATION-BON-PREIS, Entscheidung Betreiber: „Reklamation erstattet genau den
 * bezahlten Preis vom Original-Bon, auch bei Happy Hour oder Aktion“): In Schritt 1 gibt es „Bon des Kunden wählen“.
 * Mit Bon zeigt Schritt 1 die Zeilen dieses Bons mit dem dort bezahlten Preis; mehr als gekauft (abzüglich schon
 * reklamiert) lässt sich nicht antippen. Ohne Bon bleibt der bisherige Weg (heutiger Normalpreis oder ½-Preis).
 * Gerechnet wird in app.js (kcReklamationBons, kcReklamationBonZeilen).
 *
 * 0.5.0 (r197, KC-REKLAMATION-ANDERE-KASSE): Die Bon-Liste zeigt auch die Bons der anderen Kassen (vom Kassen-PC geholt, mit
 *     Kassenname). Kassen-PC weg = klare Meldung statt leerer Liste. Rechnen und Vormerken: kc-reklamation-fremd.js und app.js.
 * 0.4.2 (r179, Prüfung 10): Bon-Liste je Durchlauf nur einmal holen (träge bei mehreren Tausend Bons).
 * 0.4.1 (r178, Prüfung 9):
 *  K3 KC-REKLAMATION-GUTSCHEIN-NICHT-BAR (Entscheidung Betreiber 23.12.2026: „Gutschein-Anteil nicht bar erstatten“): Am gewählten Bon,
 *     in der Bon-Liste und an jeder Kachel steht, was mit Gutschein bezahlt wurde; bar zurück geht nur der Rest. Ein ganz mit
 *     Gutschein bezahlter Bon bleibt wählbar (für ERSATZ und NICHTS), AUSZAHLUNG ist dort gesperrt und sagt warum.
 *  K6 KC-REKLAMATION-BON-SUCHE: Die Eingabetaste löst die Suche aus; im Übungsmodus sind Übungsbons („T-000001“ oder nur „1“) suchbar.
 *  K7 KC-REKLAMATION-FENSTER-KEINE-RUHEPAUSE: Das Fenster ist als Dialog gekennzeichnet (aria-modal) – solange es offen ist, lädt
 *     sich die Kasse nicht selbst neu (Update/„Kasse neu laden“ warten, wie bei den anderen Fenstern).
 */
(function (global) {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const GRUENDE = [
    ['Kalt ausgegeben', '🥶'], ['Verbrannt', '🔥'], ['Verdorben', '🤢'], ['Hat nicht geschmeckt', '👎'],
    ['Zu kleine Menge', '📉'], ['Falscher Artikel', '❌'], ['Beschädigt oder verschüttet', '💥'],
    // 28.11.2026 (Betreiber: „unter Reklamation-Gründe muss noch Glas defekt / unrein als Rückgabegrund hin“)
    ['Glas defekt / unrein', '🍷'], ['Sonstiges', '⋯'],
  ];
  let schritt = 1, grund = null, ebene = null, gruppe = null;
  const auswahl = new Map();   // "artikelId|optionId" -> Menge
  // KC-REKLAMATION-BON-PREIS: gewählter Bon des Kunden ({id, bon, time, due}) und die Menge je Bon-Zeile.
  let bonWahl = null, bonListeOffen = false, bonSuche = '';
  const bonAuswahl = new Map();   // Schlüssel der Bon-Zeile -> Menge
  // r179 (Prüfung 10): Ein Neuzeichnen fragte die Bon-Liste mehrfach ab (jedes Mal über alle Bons). Innerhalb EINES
  // Durchlaufs wird sie jetzt einmal geholt; der Merker gilt nur bis zum Ende des laufenden Schritts (Mikrotask).
  let bonsMerker = null;
  function bons() { if (bonsMerker) return bonsMerker; try { bonsMerker = kcReklamationBons(); } catch (e) { bonsMerker = []; } Promise.resolve().then(() => { bonsMerker = null; }); return bonsMerker; }
  function bonZeilen() { if (!bonWahl) return []; const b = bons().find((x) => x.id === bonWahl.id); return b ? b.zeilen : []; }
  const bonNr = (b) => String(b.bon || '').padStart(6, '0');
  const uhr = (t) => { try { return new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
  function bonWaehlen(id) {
    const b = bons().find((x) => x.id === id); if (!b) return;
    bonWahl = { id: b.id, bon: b.bon, kasse: b.kasse || '', time: b.time, due: b.due, gutscheinCents: b.gutscheinCents || 0, erstattbarCents: b.erstattbarCents || 0 }; bonListeOffen = false; bonAuswahl.clear(); auswahl.clear();
    zeichneSchritt1(true);
  }
  // KC-REKLAMATION-ANDERE-KASSE: Zustand der Abfrage am Kassen-PC: '' | 'laedt' | 'ok' | 'offline' | 'uebung'
  let fremdStand = '', fremdNr = 0;
  async function fremdeLaden() {
    const F = global.KCReklamationFremd; if (!F) return;
    const nr = ++fremdNr; fremdStand = 'laedt';
    const r = await F.laden({ nummer: bonSuche, ids: bons().filter((b) => !b.kasse).slice(0, 40).map((b) => b.id) });
    if (nr !== fremdNr) return;   // inzwischen neu gesucht
    fremdStand = r; bonsMerker = null;
    if (ebene && bonListeOffen && schritt === 1) {
      const feld = $('#kcRekBonSuche', ebene), wert = feld ? feld.value : null, fokus = feld && document.activeElement === feld;
      zeichneBonListe();
      const neu = $('#kcRekBonSuche', ebene); if (neu && wert !== null) { neu.value = wert; if (fokus) neu.focus(); }
    }
  }
  function ohneBon() { bonWahl = null; bonListeOffen = false; bonAuswahl.clear(); zeichneSchritt1(true); }

  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  function geld(v) { try { return money(v); } catch (e) { return Number(v || 0).toFixed(2).replace('.', ',') + ' €'; } }
  function produkte() { try { return PRODUCTS; } catch (e) { return []; } }
  function optionen(p) { try { return p && p.optionGroup ? ((OPTIONS[p.optionGroup] || {}).choices || []).filter((c) => Number(c.price || 0) > 0) : []; } catch (e) { return []; } }
  // Nur, was man wirklich reklamieren kann: kein Pfand, keine Rückgaben, keine freien Beträge.
  function reklamierbar(p) {
    return p && Number(p.price || 0) > 0 && !p.isFreieZahlung && p.category !== 'Pfand'
      && !/pfand|wertmarke/i.test(`${p.id} ${p.name}`);
  }
  function artikelDerGruppe(g) {
    let st; try { st = state; } catch (e) { return []; }
    const alt = st.activeCategory; st.activeCategory = g;
    let l = []; try { l = allProductsForCategory(); } catch (e) { l = []; }
    st.activeCategory = alt; return l.filter(reklamierbar);
  }
  function kategorien() {
    let g = []; try { g = categories(); } catch (e) { g = []; }
    return g.filter((x) => artikelDerGruppe(x).length);
  }
  const halbMoeglich = (p) => !!(p && p.halfAllowed && Number(p.halfPrice || 0) > 0 && Number(p.halfPrice) < Number(p.price || 0));
  // „½“ in der Liste: schaltet den ganzen Posten zwischen ganzer und halber Portion um.
  function halbUmschalten(key) {
    const [id, optionId, h] = key.split('|'), ziel = h === 'h' ? `${id}|${optionId || ''}` : `${id}|${optionId || ''}|h`;
    const n = auswahl.get(key) || 0; if (!n) return;
    auswahl.delete(key); auswahl.set(ziel, Math.min(99, (auswahl.get(ziel) || 0) + n));
    zeichneSchritt1(false);
  }
  function posten() {
    if (bonWahl) return bonZeilen().map((z, i) => ({ z, i, qty: Math.min(bonAuswahl.get(z.key) || 0, z.offen) })).filter((x) => x.qty > 0).map(({ z, i, qty }) => {
      const betrag = z.betragFuer(qty) / 100;
      return { key: `@${i}`, bonZeile: z.key, id: z.id, optionId: z.option ? z.option.id : '', qty, preis: betrag / qty, betrag, halb: z.halb, halbMoeglich: false, name: z.name, gutschein: z.gutscheinCents > 0 };
    });
    return [...auswahl.entries()].filter(([, n]) => n > 0).map(([k, qty]) => {
      const [id, optionId, h] = k.split('|');
      const p = produkte().find((x) => x.id === id);
      const opt = optionen(p).find((c) => c.id === optionId) || null;
      // KC-REKLAMATION-HALBE-PORTION (r173, Prüfung 7): Für eine halbe Portion (1,75 €) wurde der volle Preis (3,50 €) ausgezahlt.
      // Jetzt lässt sich ein Posten mit „½“ als halbe Portion kennzeichnen – dann gilt der ½-Preis des Artikels.
      const halb = h === 'h' && halbMoeglich(p);
      const preis = Number(p ? (halb ? p.halfPrice : p.price) : 0) + Number(opt ? opt.price : 0);
      const name = p ? (opt ? `${p.name} + ${opt.name}` : p.name) : id;
      return {key: k, id, optionId: opt ? opt.id : '', qty, preis, betrag: preis * qty, halb, halbMoeglich: halbMoeglich(p), name: halb ? `½ ${name}` : name};
    });
  }
  const stueck = () => posten().reduce((s, x) => s + x.qty, 0);
  const summe = () => Math.round(posten().reduce((s, x) => s + x.betrag, 0) * 100) / 100;
  const kurz = (c) => '+ ' + String(c.name).replace(/^Schuss\s+/i, '');
  function bild(p) { return (p && (p.image || (p.kombiBilder && p.kombiBilder.oben))) || 'assets/logo.webp'; }

  function stil() {
    if (document.getElementById('kcRekStil')) return;
    const s = document.createElement('style'); s.id = 'kcRekStil';
    s.textContent = `
.kc-rek-s1{display:flex;flex-direction:column;gap:12px;height:100%;min-height:0}
.kc-rek-s1-haupt{flex:1;display:flex;gap:14px;min-height:0}
.kc-rek-kacheln{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(148px,1fr));gap:12px;align-content:start;padding:2px}
.kc-rek-kachel{position:relative;display:flex;flex-direction:column;background:#fff;border:2px solid #334155;border-radius:14px;overflow:hidden}
.kc-rek-kachel.gewaehlt{border-color:#b91c1c;box-shadow:0 0 0 3px rgba(185,28,28,.25)}
.kc-rek-k-haupt{display:flex;flex-direction:column;align-items:stretch;gap:0;padding:0;border:0;background:none;cursor:pointer;text-align:center;font:inherit;color:#0f172a;touch-action:manipulation}
.kc-rek-k-bild{display:block;aspect-ratio:1/1;background:#f1f5f9;padding:6px}
.kc-rek-k-bild img{width:100%;height:100%;object-fit:contain;display:block}
.kc-rek-k-text{display:flex;flex-direction:column;gap:2px;padding:7px 8px 9px;min-height:58px;justify-content:center}
.kc-rek-k-name{font-weight:800;font-size:15px;line-height:1.15;hyphens:auto;-webkit-hyphens:auto;overflow-wrap:break-word}
.kc-rek-k-preis{font-size:14px;color:#475569;font-weight:700}
.kc-rek-k-zahl{position:absolute;top:6px;right:6px;min-width:40px;height:40px;padding:0 8px;border-radius:20px;background:#b91c1c;color:#fff;font-size:22px;font-weight:900;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.35);pointer-events:none}
.kc-rek-k-opt{display:flex;border-top:2px solid #e2e8f0}
.kc-rek-k-opt button{flex:1;min-width:0;min-height:44px;padding:0 2px;border:0;background:#e0f2fe;color:#0c4a6e;font-weight:800;font-size:13px;letter-spacing:-.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;touch-action:manipulation}
.kc-rek-k-opt button+button{border-left:2px solid #fff}
.kc-rek-k-opt button.hat{background:#0369a1;color:#fff}
.kc-rek-auswahl{width:300px;flex:0 0 300px;display:flex;flex-direction:column;gap:8px;background:#fff;border:2px solid #334155;border-radius:14px;padding:12px;min-height:0}
.kc-rek-auswahl h3{margin:0;font-size:17px;color:#0c1726}
.kc-rek-zeilen{flex:1;overflow:auto;display:flex;flex-direction:column;gap:6px}
.kc-rek-zeile{display:grid;grid-template-columns:1fr auto;gap:4px 8px;align-items:center;padding:7px 8px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0}
.kc-rek-zeile b{font-size:15px}
.kc-rek-zeile small{grid-column:1;color:#475569;font-size:13px}
.kc-rek-zeile .kc-rek-pm{grid-row:1 / span 2;grid-column:2;display:flex;gap:6px}
.kc-rek-pm button{width:44px;height:44px;border-radius:10px;border:2px solid #334155;background:#fff;font-size:22px;font-weight:900;cursor:pointer}
.kc-rek-pm button.kc-rek-halb.an{background:#b45309;border-color:#7c2d12;color:#fff}
.kc-rek-hinweis{color:#64748b;font-size:14px;line-height:1.35}
.kc-rek-summe{display:flex;justify-content:space-between;font-size:18px;font-weight:900;border-top:2px solid #e2e8f0;padding-top:8px}
.kc-rek-weiter{min-height:56px;border:0;border-radius:12px;background:#b91c1c;color:#fff;font-size:18px;font-weight:900;cursor:pointer}
.kc-rek-weiter:disabled{background:#cbd5e1;color:#64748b;cursor:not-allowed}
.kc-rek-bonzeile{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;background:#fff;border:2px solid #334155;border-radius:12px;padding:8px 12px}
.kc-rek-bonzeile.gewaehlt{border-color:#166534;background:#f0fdf4}
.kc-rek-bonzeile b{font-size:16px;color:#0c1726}
.kc-rek-bonzeile small{color:#475569;font-size:13px;flex:1 1 220px}
.kc-rek-bonzeile button,.kc-rek-bonsuche button{min-height:44px;padding:0 16px;border:2px solid #334155;border-radius:10px;background:#fff;font-weight:800;font-size:15px;cursor:pointer;touch-action:manipulation}
.kc-rek-bonzeile button.haupt{background:#123a5c;border-color:#123a5c;color:#fff}
.kc-rek-bons{display:flex;flex-direction:column;gap:8px;overflow:auto;flex:1;min-height:0}
.kc-rek-bons button{display:grid;grid-template-columns:auto 1fr auto;gap:2px 14px;align-items:center;text-align:left;min-height:60px;padding:8px 14px;border:2px solid #334155;border-radius:12px;background:#fff;font:inherit;color:#0f172a;cursor:pointer;touch-action:manipulation}
.kc-rek-bons button b{font-size:17px}.kc-rek-bons button span{font-weight:800;font-size:17px}
.kc-rek-bons button small{grid-column:1 / -1;color:#475569;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kc-rek-bons button:disabled{opacity:.55;cursor:not-allowed}
.kc-rek-fremdkopf{margin:12px 0 0;font-size:17px;font-weight:900}
.kc-rek-bonsuche{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.kc-rek-bonsuche input{min-height:44px;width:180px;padding:0 10px;border:2px solid #334155;border-radius:10px;font-size:16px}
.kc-rek-k-aktion{font-size:12px;font-weight:800;color:#9a3412}
.kc-rek-gutschein{flex:1 1 100%;margin:0;padding:6px 10px;border-radius:8px;background:#fef3c7;border:2px solid #b45309;color:#7c2d12;font-weight:800;font-size:15px}
.kc-rek-ergebnisse button:disabled{opacity:.55;cursor:not-allowed}
.kc-rek-kachel.leer{opacity:.5}
.kc-rek-liste{background:#fff;border:2px solid #334155;border-radius:10px;padding:10px 14px;margin-bottom:14px;font-size:16px}
.kc-rek-liste div{display:flex;justify-content:space-between;gap:10px;padding:3px 0}
.kc-rek-liste .gesamt{border-top:2px solid #e2e8f0;margin-top:4px;padding-top:6px;font-weight:900}
@media (max-width:820px){.kc-rek-k-name{font-size:14px}.kc-rek-s1-haupt{flex-direction:column}.kc-rek-auswahl{width:auto;flex:0 0 auto;max-height:42vh}.kc-rek-kacheln{grid-template-columns:repeat(auto-fill,minmax(128px,1fr))}}`;
    document.head.appendChild(s);
  }

  function bauen() {
    if (ebene) return ebene;
    stil();
    ebene = document.createElement('div'); ebene.id = 'kcReklamationEbene'; ebene.className = 'kc-reklamation-ebene'; ebene.hidden = true; ebene.lang = 'de';   // fuer saubere Silbentrennung langer Artikelnamen
    // KC-REKLAMATION-FENSTER-KEINE-RUHEPAUSE (r178, Prüfung 9, K7): Das Fenster galt für das Selbst-Update als „nichts offen“ – nach
    // 2 Minuten ohne Antippen konnte die Kasse neu laden und die begonnene Reklamation verwerfen. Als Dialog gekennzeichnet wie die
    // anderen Fenster der Kasse (kc-programm-version.js wartet auf [aria-modal="true"]:not([hidden])).
    ebene.setAttribute('role', 'dialog'); ebene.setAttribute('aria-modal', 'true'); ebene.setAttribute('aria-label', 'Reklamation');
    // Betreiber-Wunsch (22.09.2026): ein klar beschrifteter Abbrechen-Weg, nicht nur ein
    // kleines Symbol - man muss auf einen Blick sehen koennen, wie man eine begonnene
    // Reklamation wieder verlaesst, ohne etwas zu buchen.
    ebene.innerHTML = '<div class="kc-rek-kopf"><button type="button" class="kc-rek-zurueck" data-rek="zurueck" aria-label="Zurück"><span>←</span> Zurück</button><strong class="kc-rek-titel"></strong><button type="button" class="kc-rek-schliessen" data-rek="schliessen" aria-label="Reklamation abbrechen"><span>✕</span> Abbrechen</button></div><div class="kc-rek-inhalt"></div>';
    document.body.appendChild(ebene);
    // KC-REKLAMATION-BON-SUCHE (r178, Prüfung 9, K6): Eingabetaste im Feld „Bonnummer“ sucht (vorher passierte nichts).
    ebene.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' || !ev.target || ev.target.id !== 'kcRekBonSuche') return;
      ev.preventDefault(); bonSuche = (ev.target.value || '').trim(); fremdeLaden(); zeichneSchritt1(true);
    });
    ebene.addEventListener('click', (ev) => {
      const bw = ev.target.closest('[data-rek-bon]'); if (bw) { bonWaehlen(bw.dataset.rekBon); return; }
      const ba = ev.target.closest('[data-rek-bonaktion]'); if (ba) {
        if (ba.dataset.rekBonaktion === 'liste') { bonListeOffen = true; bonSuche = ''; fremdeLaden(); zeichneSchritt1(true); }
        else if (ba.dataset.rekBonaktion === 'suchen') { bonSuche = (($('#kcRekBonSuche', ebene) || {}).value || '').trim(); fremdeLaden(); zeichneSchritt1(true); }
        else if (ba.dataset.rekBonaktion === 'zurueck') { bonListeOffen = false; zeichneSchritt1(true); }
        else ohneBon();
        return;
      }
      const g = ev.target.closest('[data-rek-gruppe]'); if (g) { gruppe = g.dataset.rekGruppe; zeichneSchritt1(true); return; }
      const plus = ev.target.closest('[data-rek-plus]'); if (plus) { aendern(plus.dataset.rekPlus, +1); return; }
      const minus = ev.target.closest('[data-rek-minus]'); if (minus) { aendern(minus.dataset.rekMinus, -1); return; }
      const halbK = ev.target.closest('[data-rek-halb]'); if (halbK) { halbUmschalten(halbK.dataset.rekHalb); return; }
      if (ev.target.closest('[data-rek-weiter]')) { if (stueck() > 0) { schritt = 2; zeichnen(); } return; }
      const gr = ev.target.closest('[data-rek-grund]'); if (gr) { grund = gr.dataset.rekGrund; schritt = 3; zeichnen(); return; }
      const erg = ev.target.closest('[data-rek-ergebnis]'); if (erg) { ergebnisWaehlen(erg.dataset.rekErgebnis); return; }
      const f = ev.target.closest('[data-rek]'); if (!f) return;
      if (f.dataset.rek === 'schliessen') schliessen();
      else if (f.dataset.rek === 'zurueck') { if (schritt > 1) { schritt -= 1; zeichnen(); } else schliessen(); }
    });
    return ebene;
  }
  function aendern(key, d) {
    if (key.charAt(0) === '@') {   // Bon-Zeile: höchstens, was auf dem Bon noch reklamierbar ist
      const z = bonZeilen()[Number(key.slice(1))]; if (!z) return;
      const m = Math.max(0, Math.min(z.offen, (bonAuswahl.get(z.key) || 0) + d));
      if (m) bonAuswahl.set(z.key, m); else bonAuswahl.delete(z.key);
      zeichneSchritt1(false); return;
    }
    const n = Math.max(0, (auswahl.get(key) || 0) + d);
    if (n) auswahl.set(key, Math.min(n, 99)); else auswahl.delete(key);
    zeichneSchritt1(false);
  }
  // 28.11.2026 (Betreiber: „wenn ich unter Artikel schon einen Artikel anwähle und gehe dann auf Reklamation, muss im nächsten
  // Fenster der schon vorher gewählte Artikel erscheinen“): reklamierbare Artikel aus dem offenen Bon werden in Schritt 1
  // übernommen (Menge, Schuss-Variante). Wird die Reklamation abgeschlossen, verlassen diese Zeilen den Bon (sie waren ja kein
  // Verkauf); bei Abbrechen bleibt der Bon unverändert. Halbe Portionen, Gutscheine, Pfand und Minus-Zeilen werden nicht übernommen.
  let uebernommen = [];   // [{ key: Bon-Zeile, qty }]
  function ausBonUebernehmen() {
    uebernommen = [];
    let st; try { st = state; } catch (e) { return null; }
    let ersteGruppe = null;
    for (const x of (st && st.cart) || []) {
      const menge = Number(x && x.qty) || 0;
      if (menge <= 0 || Number(x.portionFactor || 1) !== 1 || x.voucherCredit || x.lockedQuantity) continue;
      const p = produkte().find((q) => q.id === x.id);
      if (!reklamierbar(p)) continue;
      const mitAufpreis = x.option && Number(x.option.price || 0) > 0;
      const opt = mitAufpreis ? optionen(p).find((c) => c.id === x.option.id) : null;
      if (mitAufpreis && !opt) continue;
      const k = `${p.id}|${opt ? opt.id : ''}`;
      auswahl.set(k, Math.min(99, (auswahl.get(k) || 0) + menge));
      uebernommen.push({ key: x.key, qty: menge, wahl: k });
      if (!ersteGruppe) ersteGruppe = p.category || null;
    }
    return ersteGruppe;
  }
  function uebernommeneAusBonNehmen() {
    if (!uebernommen.length) return;
    let st; try { st = state; } catch (e) { return; }
    // KC-REKLAMATION-NUR-GEWAEHLTES (19.12.2026, zweite Prüfung): Aus dem Bon geht nur, was am Ende wirklich reklamiert wird.
    // Vorher verschwanden auch Artikel, die im Fenster auf 0 gesetzt wurden (z. B. die Getränke des wartenden Kunden).
    const rest = new Map(auswahl);
    for (const u of uebernommen) {
      const i = st.cart.findIndex((x) => x.key === u.key); if (i < 0) continue;
      // r173: wurde der Posten im Fenster auf „½“ umgeschaltet, zählt er für die Bon-Zeile weiter mit
      const wahl = (rest.get(u.wahl) || 0) > 0 ? u.wahl : `${u.wahl}|h`;
      const nimm = Math.min(u.qty, rest.get(wahl) || 0); if (!(nimm > 0)) continue;
      rest.set(wahl, (rest.get(wahl) || 0) - nimm);
      st.cart[i].qty = Number(st.cart[i].qty) - nimm;
      if (!(st.cart[i].qty > 0)) st.cart.splice(i, 1);
    }
    if (st.selectedCartKey && !st.cart.some((x) => x.key === st.selectedCartKey)) st.selectedCartKey = st.cart.length ? st.cart[st.cart.length - 1].key : null;
    uebernommen = [];
    try { renderCart(); } catch (e) { /* */ }
  }
  function oeffnen() {
    try { if (global.KCZahlZoom) global.KCZahlZoom.schliesse(); } catch (e) { /* */ }   // Geldzählen endet hier (Artikel wieder da)
    bauen(); schritt = 1; grund = null; auswahl.clear(); bonWahl = null; bonListeOffen = false; bonSuche = ''; fremdStand = ''; bonAuswahl.clear();
    const gr = kategorien(); gruppe = gr[0] || null;
    const ausBon = ausBonUebernehmen();
    if (ausBon && gr.includes(ausBon)) gruppe = ausBon;
    ebene.hidden = false; zeichnen();
  }
  function schliessen() { if (ebene) ebene.hidden = true; }

  function zeichnen() { schritt === 1 ? zeichneSchritt1(true) : schritt === 2 ? zeichneSchritt2() : zeichneSchritt3(); }

  function kachel(p) {
    const opts = optionen(p);
    const ohne = auswahl.get(`${p.id}|`) || 0;
    const gesamt = ohne + opts.reduce((s, c) => s + (auswahl.get(`${p.id}|${c.id}`) || 0), 0);
    return `<div class="kc-rek-kachel${gesamt ? ' gewaehlt' : ''}">
      <button type="button" class="kc-rek-k-haupt" data-rek-plus="${esc(p.id)}|" aria-label="${esc(p.name)} reklamieren, bisher ${gesamt}">
        <span class="kc-rek-k-bild"><img src="${esc(bild(p))}" alt="" loading="lazy" draggable="false"></span>
        <span class="kc-rek-k-text"><span class="kc-rek-k-name">${esc(p.name)}</span><span class="kc-rek-k-preis">${geld(p.price)}</span></span>
      </button>
      ${gesamt ? `<span class="kc-rek-k-zahl" aria-hidden="true">${gesamt}</span>` : ''}
      ${opts.length ? `<div class="kc-rek-k-opt">${opts.map((c) => { const n = auswahl.get(`${p.id}|${c.id}`) || 0; return `<button type="button" class="${n ? 'hat' : ''}" data-rek-plus="${esc(p.id)}|${esc(c.id)}" aria-label="${esc(p.name)} mit ${esc(c.name)}">${esc(kurz(c))}${n ? ` · ${n}` : ''}</button>`; }).join('')}</div>` : ''}
    </div>`;
  }
  function seitenleiste() {
    const l = posten();
    return `<h3>Reklamiert</h3>
      <div class="kc-rek-zeilen">${l.length ? l.map((x) => `<div class="kc-rek-zeile"><b>${x.qty} × ${esc(x.name)}</b><small>${Math.abs(Math.round(x.betrag * 100) / x.qty % 1) < 1e-6 ? `${geld(x.preis)} je Stück · ` : ''}${geld(x.betrag)}${x.bonZeile ? (x.gutschein ? ' · bar bezahlt laut Bon (ohne Gutschein)' : ' · bezahlt laut Bon') : ''}</small><span class="kc-rek-pm">${x.halbMoeglich ? `<button type="button" class="kc-rek-halb${x.halb ? ' an' : ''}" data-rek-halb="${esc(x.key)}" aria-pressed="${x.halb ? 'true' : 'false'}" aria-label="${x.halb ? 'war eine ganze Portion' : 'war eine halbe Portion'}">½</button>` : ''}<button type="button" data-rek-minus="${esc(x.key)}" aria-label="eins weniger">−</button><button type="button" data-rek-plus="${esc(x.key)}" aria-label="eins mehr">+</button></span></div>`).join('')
        : (bonWahl ? '<p class="kc-rek-hinweis">Artikel vom Bon antippen – jedes Antippen zählt 1 Stück.<br>Erstattet wird der Preis, der auf diesem Bon bezahlt wurde.' + (bonWahl.gutscheinCents > 0 ? '<br>Der Gutschein-Anteil wird nicht bar erstattet.' : '') + '</p>'
          : '<p class="kc-rek-hinweis">Artikel antippen – jedes Antippen zählt 1 Stück.<br>Glühwein mit Schuss: unter dem Bild „+ Rum“ oder „+ Amaretto“.</p>')}</div>
      ${bonWahl && uebernommen.length ? '<p class="kc-rek-hinweis">Im offenen Bon stehen schon Artikel. Sie bleiben dort – bitte danach prüfen.</p>' : ''}
      ${!bonWahl && uebernommen.length ? '<p class="kc-rek-hinweis">Aus dem Bon übernommen – wird beim Abschluss aus dem Bon genommen.</p>' : ''}
      <div class="kc-rek-summe"><span>${stueck()} Stück</span><span>${geld(summe())}</span></div>
      <button type="button" class="kc-rek-weiter" data-rek-weiter ${stueck() ? '' : 'disabled'}>Weiter → Grund</button>`;
  }
  function zeichneSchritt1(neu) {
    $('.kc-rek-titel', ebene).textContent = 'Reklamation · Schritt 1 von 3 – Welche Artikel? (antippen = 1 Stück)';
    // Betreiber: "oben rechts 2x Schließkreuz, das irritiert" - auf Schritt 1 kein Zurück.
    $('.kc-rek-zurueck', ebene).hidden = true;
    const alt = $('.kc-rek-kacheln', ebene), scroll = alt && !neu ? alt.scrollTop : 0;
    if (bonListeOffen) { zeichneBonListe(); return; }
    if (bonWahl) { zeichneBonArtikel(scroll); return; }
    const gruppen = kategorien();
    if (!gruppen.includes(gruppe)) gruppe = gruppen[0] || null;
    const liste = gruppe ? artikelDerGruppe(gruppe) : [];
    $('.kc-rek-inhalt', ebene).innerHTML =
      '<div class="kc-rek-s1">' + bonZeileHtml() + '<div class="kc-rek-gruppen">' +
      gruppen.map((g) => `<button type="button" data-rek-gruppe="${esc(g)}" class="${g === gruppe ? 'aktiv' : ''}">${esc(g)}</button>`).join('') +
      '</div><div class="kc-rek-s1-haupt"><div class="kc-rek-kacheln">' +
      (liste.map(kachel).join('') || '<p class="kc-rek-leer">Keine Artikel in dieser Gruppe.</p>') +
      `</div><aside class="kc-rek-auswahl">${seitenleiste()}</aside></div></div>`;
    const neuK = $('.kc-rek-kacheln', ebene); if (neuK) neuK.scrollTop = scroll;
  }
  // KC-REKLAMATION-BON-PREIS: Zeile über den Artikeln – Bon wählen oder gewählten Bon zeigen.
  function bonZeileHtml() {
    if (bonWahl) return `<div class="kc-rek-bonzeile gewaehlt" data-rek-bonzeile="gewaehlt"><b>🧾 Bon ${esc(bonNr(bonWahl))}${bonWahl.kasse ? ` · ${esc(bonWahl.kasse)}` : ''}</b><small>${esc(uhr(bonWahl.time))} Uhr · ${geld(bonWahl.due)} · erstattet wird der bezahlte Preis</small><button type="button" data-rek-bonaktion="liste">Anderer Bon</button><button type="button" data-rek-bonaktion="ohne">Ohne Bon</button>${gutscheinHinweis(bonWahl)}</div>`;
    return '<div class="kc-rek-bonzeile" data-rek-bonzeile="ohne"><button type="button" class="haupt" data-rek-bonaktion="liste">🧾 Bon des Kunden wählen</button><small>Mit Bon wird genau der bezahlte Preis erstattet (auch Happy Hour, Aktion, Rabatt). Ohne Bon gilt der heutige Normalpreis.</small></div>';
  }
  // KC-REKLAMATION-GUTSCHEIN-NICHT-BAR (r178, K3): Hinweis am Bon – was mit Gutschein bezahlt wurde, geht nicht bar zurück.
  function gutscheinHinweis(b) {
    if (!(b.gutscheinCents > 0)) return '';
    return `<p class="kc-rek-gutschein" data-rek-gutschein>🎟 Davon mit Gutschein bezahlt: ${geld(b.gutscheinCents / 100)} – wird nicht bar erstattet. ${b.erstattbarCents > 0 ? `Bar zurück höchstens ${geld(b.erstattbarCents / 100)}.` : 'Keine Barerstattung – ERSATZ ist möglich.'}</p>`;
  }
  const uebung = () => { try { return !!state.master.trainingMode; } catch (e) { return false; } };
  const ziffern = (t) => String(t || '').replace(/\D/g, '');
  function zeichneBonListe() {
    $('.kc-rek-titel', ebene).textContent = 'Reklamation · Bon des Kunden wählen';
    // K6 (r178): verglichen werden die Ziffern der Bonnummer – so findet „1“ auch den Übungsbon „T-000001“.
    const alle = bons(), n = ziffern(bonSuche), ueb = uebung();
    const passt = (b) => (n && ziffern(b.bon).padStart(6, '0') === n.padStart(6, '0')) || String(b.bon).toLowerCase() === bonSuche.toLowerCase();
    const eigene = alle.filter((b) => !b.kasse), fremde = alle.filter((b) => b.kasse);
    const liste = (bonSuche ? eigene.filter(passt) : eigene.slice(0, 40)), listeFremd = (bonSuche ? fremde.filter(passt) : fremde.slice(0, 40));
    const zeile = (b) => {
      const offen = b.zeilen.reduce((s, z) => s + z.offen, 0);
      return `<button type="button" data-rek-bon="${esc(b.id)}"${b.kasse ? ' data-rek-fremd' : ''} ${offen ? '' : 'disabled'}><b>Bon ${esc(bonNr(b))}</b><span>${b.kasse ? `${esc(b.kasse)} · ` : ''}${esc(uhr(b.time))} Uhr</span><span>${geld(b.due)}</span><small>${offen ? '' : 'schon reklamiert · '}${b.gutscheinCents > 0 ? (b.erstattbarCents > 0 ? `mit Gutschein bezahlt: ${geld(b.gutscheinCents / 100)} – nicht bar · ` : 'mit Gutschein bezahlt – keine Barerstattung · ') : ''}${esc(b.zeilen.map((z) => `${z.gekauft} × ${z.name}`).join(', '))}</small></button>`;
    };
    $('.kc-rek-inhalt', ebene).innerHTML = '<div class="kc-rek-s1"><div class="kc-rek-bonsuche"><button type="button" data-rek-bonaktion="zurueck">← Zurück zu den Artikeln</button>' +
      `<input type="text" id="kcRekBonSuche" inputmode="${ueb ? 'text' : 'numeric'}" enterkeyhint="search" maxlength="40" placeholder="${ueb ? 'Bonnummer, z. B. T-000001 oder 1' : 'Bonnummer'}" value="${esc(bonSuche)}" aria-label="Bonnummer"><button type="button" data-rek-bonaktion="suchen">Suchen</button></div>` +
      '<div class="kc-rek-bons">' + (liste.map(zeile).join('') || `<p class="kc-rek-leer">${bonSuche ? 'Dieser Bon wurde an dieser Kasse nicht gefunden (anderer Bon, andere Kasse oder storniert).' : 'An dieser Kasse gibt es noch keinen Bon mit reklamierbaren Artikeln.'}</p>`) +
      fremdHtml(listeFremd, zeile) +
      '</div><p class="kc-rek-hinweis">Gezeigt werden die letzten 40 Bons dieser Kasse und der anderen Kassen. Ältere über die Bonnummer suchen.</p></div>';
  }
  // Abschnitt „Andere Kassen“: nie eine leere Liste ohne Erklärung (nicht erreichbar ist nicht dasselbe wie nichts gefunden).
  function fremdHtml(liste, zeile) {
    const F = global.KCReklamationFremd; if (!F || fremdStand === 'uebung' || !fremdStand) return '';
    const kopf = (t) => `<h3 class="kc-rek-fremdkopf" data-rek-fremdstand="${fremdStand}">Bons der anderen Kassen${t}</h3>`, satz = (t) => `<p class="kc-rek-leer">${t}</p>`;
    if (fremdStand === 'laedt') return kopf('') + satz('Wird vom Kassen-PC geholt …');
    if (fremdStand === 'offline') return kopf('') + satz('Der Kassen-PC ist gerade nicht erreichbar. Bons der anderen Kassen bitte dort reklamieren oder später noch einmal versuchen. Ob ein Bon dieser Kasse schon anderswo reklamiert wurde, ist gerade nicht bekannt.');
    const still = F.stille();
    return kopf('') + (still.length ? satz(`⚠ ${esc(still.join(', '))} meldet sich gerade nicht. Neue Bons und Stornos von dort können hier noch fehlen.`) : '') +
      (liste.map(zeile).join('') || satz(bonSuche ? 'Auch an den anderen Kassen gibt es dazu keinen Bon, der sich reklamieren lässt.' : 'Von den anderen Kassen ist noch kein Bon mit reklamierbaren Artikeln angekommen.'));
  }
  function zeichneBonArtikel(scroll) {
    const zeilen = bonZeilen();
    $('.kc-rek-inhalt', ebene).innerHTML = '<div class="kc-rek-s1">' + bonZeileHtml() + '<div class="kc-rek-s1-haupt"><div class="kc-rek-kacheln">' +
      (zeilen.map((z, i) => {
        const n = Math.min(bonAuswahl.get(z.key) || 0, z.offen), einzel = z.bezahltCents / z.gekauft / 100, glatt = z.bezahltCents % z.gekauft === 0;
        return `<div class="kc-rek-kachel${n ? ' gewaehlt' : ''}${z.offen ? '' : ' leer'}">
          <button type="button" class="kc-rek-k-haupt" data-rek-plus="@${i}" ${z.offen ? '' : 'disabled'} aria-label="${esc(z.name)} reklamieren, bisher ${n} von ${z.offen}">
            <span class="kc-rek-k-bild"><img src="${esc(z.image || 'assets/logo.webp')}" alt="" loading="lazy" draggable="false"></span>
            <span class="kc-rek-k-text"><span class="kc-rek-k-name">${esc(z.name)}</span><span class="kc-rek-k-preis">bezahlt ${glatt ? `${geld(einzel)} je Stück` : `${geld(z.bezahltCents / 100)} für ${z.gekauft}`}</span>${z.aktion ? `<span class="kc-rek-k-aktion">${esc(z.aktion)}</span>` : ''}${z.gutscheinCents > 0 ? `<span class="kc-rek-k-aktion" data-rek-gutschein-zeile>davon Gutschein ${geld(z.gutscheinCents / 100)} · bar zurück ${geld(z.erstattbarCents / 100)}</span>` : ''}<span class="kc-rek-k-preis">${z.offen ? `noch ${z.offen} von ${z.gekauft}` : 'schon reklamiert'}</span></span>
          </button>
          ${n ? `<span class="kc-rek-k-zahl" aria-hidden="true">${n}</span>` : ''}
        </div>`;
      }).join('') || '<p class="kc-rek-leer">Dieser Bon ist nicht mehr vorhanden.</p>') +
      `</div><aside class="kc-rek-auswahl">${seitenleiste()}</aside></div></div>`;
    const neuK = $('.kc-rek-kacheln', ebene); if (neuK) neuK.scrollTop = scroll;
  }
  function listeHtml(mitPreis) {
    return '<div class="kc-rek-liste">' + posten().map((x) => `<div><span>${x.qty} × ${esc(x.name)}</span>${mitPreis ? `<span>${geld(x.betrag)}</span>` : ''}</div>`).join('') +
      (mitPreis ? `<div class="gesamt"><span>${bonWahl ? `${bonWahl.gutscheinCents > 0 ? 'Bar bezahlt' : 'Bezahlt'} laut Bon ${esc(bonNr(bonWahl))}${bonWahl.gutscheinCents > 0 ? ' (ohne Gutschein)' : ''}` : 'Zusammen'}</span><span>${geld(summe())}</span></div>` : '') + '</div>';
  }
  function zeichneSchritt2() {
    $('.kc-rek-titel', ebene).textContent = `Reklamation · Schritt 2 von 3 – Warum? (${stueck()} Stück)`;
    $('.kc-rek-zurueck', ebene).hidden = false; $('.kc-rek-zurueck', ebene).dataset.rek = 'zurueck';
    $('.kc-rek-inhalt', ebene).innerHTML = listeHtml(false) + '<div class="kc-rek-gruende">' +
      GRUENDE.map(([g, i]) => `<button type="button" data-rek-grund="${g}"><span class="kc-rek-grund-icon">${i}</span><span>${g}</span></button>`).join('') + '</div>';
  }
  // 28.11.2026 (Betreiber: „in Reklamation muss der Button Auszahlung rot sein, weil es sich um eine Auszahlung handelt“):
  // AUSZAHLUNG rot wie überall, wo Geld rausgeht (Entnahme, Pfandrückgabe, Storno); ERSATZ bleibt grün.
  function zeichneSchritt3() {
    const n = stueck(), nurGutschein = !!bonWahl && !(summe() > 0);   // K3 (r178): nichts bar bezahlt -> keine Auszahlung
    $('.kc-rek-titel', ebene).textContent = `Reklamation · Schritt 3 von 3 – Was bekommt der Kunde? (${grund})`;
    $('.kc-rek-zurueck', ebene).hidden = false; $('.kc-rek-zurueck', ebene).dataset.rek = 'zurueck';
    $('.kc-rek-inhalt', ebene).innerHTML = listeHtml(true) + (bonWahl ? gutscheinHinweis(bonWahl) : '') +
      '<div class="kc-rek-ergebnisse">' +
      `<button type="button" data-rek-ergebnis="ersatz"><span class="kc-rek-erg-icon">🔄</span><b>ERSATZ</b><small>${n === 1 ? 'Neuer Artikel' : `${n} neue Artikel`}, kostenlos</small></button>` +
      `<button type="button" data-rek-ergebnis="auszahlung" class="kc-rek-auszahlung" style="background:#b91c1c;box-shadow:0 0 0 3px #fecaca inset"${nurGutschein ? ' disabled' : ''}><span class="kc-rek-erg-icon">💶</span><b>AUSZAHLUNG</b><small>${nurGutschein ? 'Mit Gutschein bezahlt – keine Barerstattung' : `${geld(summe())} zurück`}</small></button>` +
      '<button type="button" data-rek-ergebnis="nichts"><span class="kc-rek-erg-icon">✔️</span><b>NICHTS</b><small>Kunde ist zufrieden</small></button>' +
      '</div>' +
      '<label class="kc-rek-bonfeld">Bonnummer (optional)<input type="text" id="kcRekBon" maxlength="40" placeholder="nicht nötig"' + (bonWahl ? ` value="${esc(bonNr(bonWahl))}" readonly` : '') + '></label>';
  }

  async function ergebnisWaehlen(ergebnis) {
    const buttons = $$('.kc-rek-ergebnisse button', ebene); buttons.forEach((b) => { b.disabled = true; });
    const l = posten(), betrag = summe(), n = stueck();
    let bonVorher = null;
    try {
      const ref = ($('#kcRekBon', ebene) || {}).value || '';
      try { bonVorher = JSON.parse(JSON.stringify(state.cart)); } catch (e) { bonVorher = null; }
      if (!bonWahl) uebernommeneAusBonNehmen();   // vorher angetippte Artikel verlassen den Bon (kein Verkauf)
      await kcReklamationBuchenPosten(l.map((x) => (x.bonZeile ? {bonId: bonWahl.id, bonZeile: x.bonZeile, qty: x.qty} : {id: x.id, optionId: x.optionId, qty: x.qty, halb: !!x.halb})), grund, ergebnis, bonWahl ? bonWahl.bon : ref);
      const was = l.length === 1 ? `${l[0].qty} × ${l[0].name}` : `${n} Artikel`;
      const text = ergebnis === 'ersatz' ? `✔ ${was} als Ersatz gebucht - kostenlos.`
        : ergebnis === 'auszahlung' ? `✔ ${geld(betrag)} liegt im Warenkorb bereit - jetzt auszahlen.`
        : '✔ Reklamation ohne Ausgleich vermerkt.';
      // Betreiber-Wunsch: eine kurze, klar sichtbare Bestaetigung nach der Wahl - besonders bei
      // Auszahlung wichtig, damit klar ist, dass die Kasse noch einen Schritt (auszahlen)
      // erwartet und nichts von selbst schon abgeschlossen wurde.
      try { setSystemHint(text, 'ok'); } catch (e) { /* egal */ }
      try { notify('success', text, 'reklamation', 5000); } catch (e) { /* egal */ }
      // KC-KASSE-GRUENER-HAKEN-UEBERALL: Ersatz/ohne Ausgleich sind fertig gebucht -> grüner Haken. Auszahlung erst nach dem Kassieren (Verkauf).
      try { if (ergebnis !== 'auszahlung' && window.KCGruenerHaken) window.KCGruenerHaken.zeigen('Reklamation'); } catch (e) { /* egal */ }
    } catch (err) {
      // Buchung gescheitert: übernommene Bon-Zeilen zurück in den Bon, nichts geht verloren.
      if (bonVorher) { try { state.cart = bonVorher; renderCart(); } catch (e) { /* */ } }
      try { setSystemHint(err.message || 'Reklamation konnte nicht gespeichert werden', 'error'); } catch (e) { /* egal */ }
      buttons.forEach((b) => { b.disabled = b.dataset.rekErgebnis === 'auszahlung' && !!bonWahl && !(summe() > 0); });   // K3: ohne Barbetrag bleibt AUSZAHLUNG gesperrt
      return;
    }
    schliessen();
  }

  // r142 (G12): die Versionsangabe stand seit 0.3.0 still, die Ladekennung (?build=) ging bis 0.3.2 - jetzt gleich (0.3.3).
  global.KCReklamation = { version: '0.5.0', oeffnen, schliessen };
})(window);
