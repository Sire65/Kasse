(function (root) {
  "use strict";

  function fail(code) {
    const error = new Error(code);
    error.code = code;
    throw error;
  }

  // 1.2.0 (KC-F-N19, 22.12.2026, Prüfung fünf): EIN Vergleich für alle Tabellen. Vorher sortierte die Manager-Tabelle ein
  // Datum „05.01.2027“ vor „21.12.2026“ (Ziffern als Zahl gelesen) und hatte dafür einen eigenen Vergleich (Regel 3).
  // Erkannt werden deutsches Datum (TT.MM.JJJJ, optional mit Uhrzeit) und ISO-Datum; sonst Zahl (1.234,50 €), sonst Text.
  function datumsSchluessel(text) {
    const t = String(text ?? "").trim();
    let m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[,\s]+(?:um\s+)?(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) return Number(m[3]) * 1e10 + Number(m[2]) * 1e8 + Number(m[1]) * 1e6 + Number(m[4] || 0) * 1e4 + Number(m[5] || 0) * 100 + Number(m[6] || 0);
    m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) return Number(m[1]) * 1e10 + Number(m[2]) * 1e8 + Number(m[3]) * 1e6 + Number(m[4] || 0) * 1e4 + Number(m[5] || 0) * 100 + Number(m[6] || 0);
    return null;
  }
  function vergleiche(left, right) {
    const l = String(left ?? ""), r = String(right ?? "");
    const ld = datumsSchluessel(l), rd = datumsSchluessel(r);
    if (ld !== null && rd !== null) return ld - rd;
    const number = value => Number(value.replace(/\./g, "").replace(",", ".").replace(/[^\d.-]/g, ""));
    const leftNumber = number(l), rightNumber = number(r);
    if (l && r && Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) return leftNumber - rightNumber;
    return l.localeCompare(r, "de", { numeric: true, sensitivity: "base" });
  }

  function create(columns) {
    if (!Array.isArray(columns) || !columns.length) fail("COLUMNS_REQUIRED");
    let rows = [];
    let selected = new Set();

    function add(row) {
      const copy = { ...row };
      rows.push(copy);
      return Object.freeze({ ...copy });
    }

    function replace(nextRows) {
      if (!Array.isArray(nextRows)) fail("ROWS_REQUIRED");
      rows = nextRows.map(row => ({ ...row }));
      selected = new Set([...selected].filter(id =>
        rows.some(row => String(row.__id) === id)
      ));
      return snapshot();
    }

    function sortBy(column, direction) {
      if (!columns.includes(column)) fail("UNKNOWN_COLUMN");
      const factor = direction === "desc" ? -1 : 1;
      rows = rows.slice().sort((left, right) => {
        const ld = datumsSchluessel(left[column]), rd = datumsSchluessel(right[column]);
        if (ld !== null && rd !== null) return (ld - rd) * factor;
        return String(left[column] ?? "").localeCompare(String(right[column] ?? ""), "de", { numeric: true }) * factor;
      });
      return snapshot();
    }

    function filter(column, value) {
      if (!columns.includes(column)) fail("UNKNOWN_COLUMN");
      const search = String(value ?? "").toLocaleLowerCase("de");
      return Object.freeze(rows
        .filter(row => String(row[column] ?? "").toLocaleLowerCase("de").includes(search))
        .map(row => Object.freeze({ ...row })));
    }

    function filterAny(value) {
      const search = String(value ?? "").toLocaleLowerCase("de");
      return Object.freeze(rows
        .filter(row => columns.some(column =>
          String(row[column] ?? "").toLocaleLowerCase("de").includes(search)
        ))
        .map(row => Object.freeze({ ...row })));
    }

    function select(id, enabled = true) {
      id = String(id);
      enabled ? selected.add(id) : selected.delete(id);
      return selection();
    }

    function clearSelection() {
      selected.clear();
      return selection();
    }

    function selection() {
      return Object.freeze([...selected]);
    }

    function snapshot() {
      return Object.freeze(rows.map(row => Object.freeze({ ...row })));
    }

    return Object.freeze({
      version: "1.1.0",
      add,
      replace,
      sortBy,
      filter,
      filterAny,
      select,
      clearSelection,
      selection,
      snapshot
    });
  }

  root.TableCore = Object.freeze({
    version: "1.2.0",
    apiVersion: "1.2",
    create,
    vergleiche,
    datumsSchluessel
  });
  root.KCReleaseManifestCore?.register?.("tableCore", "1.2.0");
})(typeof window !== "undefined" ? window : globalThis);
