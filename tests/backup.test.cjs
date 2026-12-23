'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const SaveBackup = require('../3d/backup.js');

function memStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return {
    get length() { return m.size; },
    key: i => Array.from(m.keys())[i] ?? null,
    getItem: k => m.has(k) ? m.get(k) : null,
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k),
  };
}

test('exportData captures only dk3_ keys and importData restores them safely', () => {
  const src = memStorage({ dk3_campaign_v1: '{"coins":900}', dk3_warband_v1: '[{"id":"a"}]', other: 'ignore' });
  const raw = SaveBackup.exportData(src);
  const parsed = JSON.parse(raw);
  assert.equal(parsed.app, 'dragonknight');
  assert.equal(Object.hasOwn(parsed.keys, 'other'), false);

  const dst = memStorage({ dk3_campaign_v1: '{"coins":0}', keep: 'yes' });
  assert.equal(SaveBackup.importData(raw, dst).ok, true);
  assert.equal(dst.getItem('dk3_campaign_v1'), '{"coins":900}');
  assert.equal(dst.getItem('dk3_warband_v1'), '[{"id":"a"}]');
  assert.equal(dst.getItem('keep'), 'yes');
});

test('corrupt or foreign backups are rejected without wiping existing data', () => {
  const dst = memStorage({ dk3_campaign_v1: '{"coins":500}' });
  assert.equal(SaveBackup.importData('not json', dst).ok, false);
  assert.equal(SaveBackup.importData('{"app":"other","v":1,"keys":{"dk3_x":"1"}}', dst).ok, false);
  assert.equal(SaveBackup.importData('{"app":"dragonknight","v":1,"keys":{"evil":"1"}}', dst).ok, false);
  assert.equal(dst.getItem('dk3_campaign_v1'), '{"coins":500}');
});
