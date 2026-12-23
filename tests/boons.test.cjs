'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Boons = require('../3d/boons.js');

test('boon offer cadence triggers on campaign key waves and endless intervals', () => {
  assert.deepEqual([1,2,3,4,5,6,7,8,9,10].filter(w => Boons.shouldOffer(w, 'campaign')), [2,4,6,8]);
  assert.equal(Boons.shouldOffer(13, 'endless'), false);
  assert.equal(Boons.shouldOffer(12, 'endless'), true);
  assert.equal(Boons.shouldOffer(15, 'endless'), true);
  assert.equal(Boons.shouldOffer(2, 'rush'), false);
  assert.equal(Boons.shouldOffer(2, 'daily'), false);
  assert.equal(Boons.shouldOffer(2, 'raid'), false);
});

test('rolling excludes maxed boons and returns unique picks', () => {
  const owned = { tempo: 3, flask: 2 };
  const picks = Boons.roll(owned, 3, () => 0);
  assert.equal(picks.length, 3);
  assert.equal(new Set(picks.map(p => p.id)).size, 3);
  assert.ok(!picks.some(p => p.id === 'tempo' || p.id === 'flask'));
  assert.equal(Boons.pick(owned, 'tempo'), null);
  assert.equal(Boons.pick(owned, 'keen').keen, 1);
  assert.equal(Boons.summary({ tempo: 1, fortune: 2, chain: 1 }).count, 4);
  assert.ok(Boons.summary({ tempo: 1 }).attackInterval < 1);
  assert.equal(Boons.summary({ fortune: 2 }).goldMult, 1.6);
});
