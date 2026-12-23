/* KC PC-Manager – „Umsatz“ eindeutig beschriftet und erklärt.
   Feature-ID: KC-PCM-UMSATZ-ERKLAERT · r176 · 23.12.2026 · Beschreibung und Definition of Done: ENTSCHEIDUNGEN_23_12.md
   Entscheidung Betreiber 23.12.2026 (siebte Prüfung, „Nicht geändert“): „Die Umsatz-Zahlen im PC-Manager eindeutig beschriften,
   jede mit i-Erklärung, was enthalten ist.“
   Im PC-Manager stehen vier Zahlen, die „Umsatz“ heißen und verschieden gerechnet werden. Jede hat jetzt einen eigenen Namen
   und einen Knopf „i“ (data-umsatz-i="…"). Die Texte stehen NUR hier – die Rechnung selbst wird nicht angefasst. */
(function (global) {
  'use strict';
  if (global.KCUmsatzErklaerung) return;
  const VERSION = '1.0.1';
  const TEXTE = Object.freeze({
    kasse: {
      titel: 'Gesamtumsatz laut Kasse',
      wo: 'Dashboard, Kachel oben links',
      kurz: 'Summe aller Bons, so wie sie an der Kasse gebucht wurden.',
      drin: ['Speisen und Getränke, mit Zusätzen wie einem Schuss', 'ausgegebenes Pfand', 'Beträge, die mit einem Gutschein bezahlt wurden'],
      ab: ['zurückgezahltes Pfand', 'Rabatte', 'Stornos und Auszahlungen für Reklamationen'],
      nicht: ['Verzehr von Personal und Helfern', 'Trinkgeld'],
      filter: 'Es gelten die Filter aus „Berichte“ (Kasse, Warengruppe, Datum, Bediener, Zahlungsart). Ist einer gesetzt, steht das über den Kacheln.',
      gleich: 'Entspricht „Umsatz laut Kasse“ in der Club-App und „Umsatz gesamt“ im Tagesabschluss. Die Aufteilung steht im Kasten „So setzt sich der Gesamtumsatz zusammen“.'
    },
    analyse: {
      titel: 'Umsatz in der Analyse',
      wo: 'Dashboard, Reiter „Umsatz- und Kundenanalyse“',
      kurz: 'Gleiche Rechnung wie „Gesamtumsatz laut Kasse“, aber nur für die Auswahl in diesem Reiter.',
      drin: ['Speisen und Getränke, mit Zusätzen', 'ausgegebenes Pfand', 'Beträge, die mit einem Gutschein bezahlt wurden'],
      ab: ['zurückgezahltes Pfand', 'Rabatte', 'Stornos und Auszahlungen für Reklamationen'],
      nicht: ['Verzehr von Personal und Helfern', 'Trinkgeld'],
      filter: 'Es gelten die eigenen Filter dieses Reiters (Zeitraum, Wochentag, Uhrzeit, Artikel, Warengruppe, Kasse, Bediener) – nicht die Filter aus „Berichte“. Deshalb kann die Zahl von der Kachel „Gesamtumsatz laut Kasse“ abweichen.',
      gleich: 'Die Listen „Umsatzstärkste Artikel“ und „Meistverkaufte Artikel“ darunter zählen ohne Pfand.'
    },
    steuer: {
      titel: 'Umsatz nach Steuersatz (Brutto, Netto, MwSt)',
      wo: 'Berichte, Kasten über der Tabelle',
      kurz: 'Der Umsatz, auf den Mehrwertsteuer anfällt, getrennt nach Steuersatz.',
      drin: ['Speisen und Getränke mit ihrem Steuersatz', 'ausgegebenes Pfand mit seinem eigenen Steuersatz', 'Ware, die mit einem Gutschein bezahlt wurde'],
      ab: ['zurückgezahltes Pfand', 'Rabatte', 'Stornos und Auszahlungen für Reklamationen'],
      nicht: ['Übungsbons', 'Verzehr von Personal und Helfern (kein Entgelt)', 'verkaufte Gutscheine (die Steuer entsteht erst beim Einlösen)', 'Trinkgeld'],
      filter: 'Es gelten Kasse, Zeitraum, Zahlungsart und Bediener aus „Berichte“. Der Filter „Warengruppe“ gilt hier nicht, weil die Steuer je Bon gerechnet wird.',
      gleich: 'Die Summe „Brutto“ entspricht dem „Gesamtumsatz laut Kasse“. Sie weicht nur ab, wenn dort ein Warengruppen-Filter gesetzt ist.'
    },
    export: {
      titel: 'Umsatz ohne Pfand (Finanzamt-Export)',
      wo: 'Finanzamt-Export, Prüfbericht',
      kurz: 'Summe der Geschäftsvorfälle „Umsatz“ und „Rabatt“ aus den gewählten Tagesabschlüssen (brutto).',
      drin: ['Speisen und Getränke, mit Zusätzen'],
      ab: ['Rabatte', 'Stornos und Auszahlungen für Reklamationen'],
      nicht: ['Pfand und Pfandrückzahlung (eigene Zeilen im Export)', 'Trinkgeld (eigene Zeile)', 'Gutscheine (eigene Zeilen)', 'Verzehr von Personal und Helfern', 'Übungsbons', 'Tage ohne Tagesabschluss'],
      filter: 'Es gilt der Zeitraum des Exports. Gezählt werden nur Tage mit Tagesabschluss.',
      gleich: 'Diese Zahl ist kleiner als der „Gesamtumsatz laut Kasse“, weil das Pfand hier getrennt ausgewiesen wird.'
    }
  });
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const knopf = (art) => (TEXTE[art] ? `<button type="button" class="kc-umsatz-i" data-umsatz-i="${art}" aria-label="Erklärung: ${esc(TEXTE[art].titel)} – was ist enthalten?" title="Was ist enthalten?">i</button>` : '');
  function stil() {
    if (document.getElementById('kcUmsatzStil')) return;
    const s = document.createElement('style'); s.id = 'kcUmsatzStil';
    s.textContent = `.kc-umsatz-i{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;min-width:22px;margin-left:6px;padding:0;border:2px solid #1769aa;border-radius:50%;background:#fff;color:#1769aa;font:italic 700 14px/1 Georgia,serif;cursor:pointer;vertical-align:middle;position:relative}
.kc-umsatz-i::after{content:"";position:absolute;inset:-11px}
.kc-umsatz-i:hover,.kc-umsatz-i:focus-visible{background:#1769aa;color:#fff;outline:2px solid #0b315d;outline-offset:2px}
.kpis span .kc-umsatz-i{display:inline-flex}
dialog.kc-umsatz-dialog{max-width:min(560px,92vw);border:0;border-radius:14px;padding:0;box-shadow:0 18px 50px rgba(0,0,0,.35);color:#0f172a}
dialog.kc-umsatz-dialog::backdrop{background:rgba(15,23,42,.45)}
.kc-umsatz-dialog header{background:#0b315d;color:#fff;padding:14px 18px}
.kc-umsatz-dialog header h2{margin:0;font-size:1.15rem;color:#fff}.kc-umsatz-dialog header p{margin:4px 0 0;font-size:.85rem;opacity:.9}
.kc-umsatz-dialog .kc-umsatz-inhalt{padding:14px 18px 6px;font-size:.95rem;line-height:1.45}
.kc-umsatz-dialog h3{margin:12px 0 4px;font-size:.95rem;color:#0b315d}.kc-umsatz-dialog ul{margin:0;padding-left:20px}.kc-umsatz-dialog p{margin:0 0 6px}
.kc-umsatz-dialog footer{padding:10px 18px 16px;text-align:right}
.kc-umsatz-dialog footer button{min-height:42px;padding:0 22px;border:0;border-radius:10px;background:#0b315d;color:#fff;font-weight:700;font-size:1rem;cursor:pointer}`;
    document.head.appendChild(s);
  }
  function zeigen(art) {
    const t = TEXTE[art]; if (!t) return false;
    stil();
    let d = document.getElementById('kcUmsatzDialog');
    if (!d) { d = document.createElement('dialog'); d.id = 'kcUmsatzDialog'; d.className = 'kc-umsatz-dialog'; document.body.appendChild(d); d.addEventListener('click', (ev) => { if (ev.target === d || ev.target.closest('[data-umsatz-zu]')) d.close(); }); }
    const liste = (l) => `<ul>${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    d.dataset.umsatzArt = art;
    d.innerHTML = `<header><h2>${esc(t.titel)}</h2><p>${esc(t.wo)}</p></header><div class="kc-umsatz-inhalt"><p><b>${esc(t.kurz)}</b></p>
      <h3>Enthalten</h3>${liste(t.drin)}<h3>Abgezogen</h3>${liste(t.ab)}<h3>Nicht enthalten</h3>${liste(t.nicht)}
      <h3>Welche Filter gelten?</h3><p>${esc(t.filter)}</p><h3>Vergleich</h3><p>${esc(t.gleich)}</p></div>
      <footer><button type="button" data-umsatz-zu>Schließen</button></footer>`;
    if (!d.open) { try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } }
    return true;
  }
  document.addEventListener('click', (ev) => { const k = ev.target && ev.target.closest ? ev.target.closest('[data-umsatz-i]') : null; if (!k) return; ev.preventDefault(); ev.stopPropagation(); zeigen(k.dataset.umsatzI); }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', stil); else stil();
  global.KCUmsatzErklaerung = { VERSION, TEXTE, knopf, zeigen };
  global.KCReleaseManifest?.register?.('umsatzErklaerung', VERSION);
})(window);
