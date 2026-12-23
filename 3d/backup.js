'use strict';
/* Export / import localStorage progress safely so heroes survive device swaps. */
(function (root) {
  const PREFIX = 'dk3_';
  const VERSION = 1;
  function exportData(storage = root.localStorage) {
    const keys = {};
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (typeof k === 'string' && k.startsWith(PREFIX)) {
        keys[k] = storage.getItem(k);
      }
    }
    return JSON.stringify({
      app: 'dragonknight',
      v: VERSION,
      exportedAt: new Date().toISOString(),
      keys,
    }, null, 2);
  }
  function validate(text) {
    let data;
    try { data = JSON.parse(text); }
    catch { return { ok: false, error: 'Invalid JSON file.' }; }
    if (!data || data.app !== 'dragonknight' || data.v !== VERSION || !data.keys || typeof data.keys !== 'object' || Array.isArray(data.keys)) {
      return { ok: false, error: 'Not a valid Dragonknight backup.' };
    }
    const entries = Object.entries(data.keys);
    if (!entries.length) return { ok: false, error: 'Backup contains no save data.' };
    for (const [k, v] of entries) {
      if (!k.startsWith(PREFIX) || (typeof v !== 'string' && v !== null)) {
        return { ok: false, error: `Invalid entry for key "${k}".` };
      }
    }
    return { ok: true, count: entries.length, keys: data.keys, exportedAt: data.exportedAt || '' };
  }
  function importData(text, storage = root.localStorage) {
    const check = validate(text);
    if (!check.ok) return check;
    const backup = {};
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (typeof k === 'string' && k.startsWith(PREFIX)) backup[k] = storage.getItem(k);
    }
    try {
      for (const k of Object.keys(backup)) storage.removeItem(k);
      for (const [k, v] of Object.entries(check.keys)) {
        if (v !== null) storage.setItem(k, v);
      }
      return { ok: true, count: check.count, exportedAt: check.exportedAt };
    } catch (err) {
      // Roll back cleanly if storage quota or write fails.
      try {
        for (const k of Object.keys(check.keys)) storage.removeItem(k);
        for (const [k, v] of Object.entries(backup)) storage.setItem(k, v);
      } catch {}
      return { ok: false, error: 'Could not write save data to device.' };
    }
  }
  const api = { PREFIX, VERSION, exportData, validate, importData };
  root.SaveBackup = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
