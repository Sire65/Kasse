// KC Bilderrechner – Umsatzspeicher OHNE Speicherung (Feature RECHNER-001).
//
// Ersetzt im Rechner pos/kc-transaction-store.js. Dieselbe Schnittstelle (app.js ruft sie
// unveraendert auf), aber es gibt KEINE Datenbank und KEINE Verschluesselung - nichts wird
// abgelegt. Jeder Schreibauftrag wird bestaetigt und sofort vergessen.
// So bleibt app.js Byte fuer Byte identisch mit der Kasse: jede Verbesserung der Kasse
// kommt automatisch im Rechner an, ohne dass der Rechner Umsaetze aufzeichnen kann.
(function (global) {
  'use strict';
  const STORE_SALES = 'transactions';
  const STORE_TRAINING = 'trainingTransactions';
  const leer = () => [];
  function inBuchungsreihenfolge(rows) { return Array.isArray(rows) ? rows.slice() : []; }
  function rowIdentity(row, index = 0) { return (row && row.transactionId) || ('zeile-' + index); }
  function mergeRows() { return []; }

  global.KCTransactionStore = Object.freeze({
    RECHNER_OHNE_SPEICHERUNG: true,
    openDb: () => Promise.reject(new Error('Im Bilderrechner gibt es keinen Umsatzspeicher')),
    getAll: () => Promise.resolve(leer()),
    replaceAll: () => Promise.resolve(true),
    mergeRows,
    rowIdentity,
    reconcile: () => Promise.resolve({ rows: [], recovered: false }),
    gesperrteAnzahl: () => 0,
    requestPersistence: () => Promise.resolve('rechner-ohne-speicherung'),
    inBuchungsreihenfolge,
    STORE_SALES,
    STORE_TRAINING
  });
})(window);
