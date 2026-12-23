'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const HazardVFX = require('../3d/hazard-vfx.js');

test('resolveStyle maps every map, elite, and boss hazard to its bespoke visual style', () => {
  assert.equal(HazardVFX.resolveStyle('Lightning'), 'lightning');
  assert.equal(HazardVFX.resolveStyle('Lava vent'), 'lava');
  assert.equal(HazardVFX.resolveStyle('Molten slam'), 'lava');
  assert.equal(HazardVFX.resolveStyle('Ashfall'), 'meteor');
  assert.equal(HazardVFX.resolveStyle('Inferno'), 'meteor');
  assert.equal(HazardVFX.resolveStyle('Briar snare'), 'briar');
  assert.equal(HazardVFX.resolveStyle('Quicksand'), 'quicksand');
  assert.equal(HazardVFX.resolveStyle('Ice fracture'), 'ice');
  assert.equal(HazardVFX.resolveStyle('Frost'), 'ice');
  assert.equal(HazardVFX.resolveStyle('Soul drain'), 'soul');
  assert.equal(HazardVFX.resolveStyle('Tidal crush'), 'water');
  assert.equal(HazardVFX.resolveStyle('Venom'), 'venom');
  assert.equal(HazardVFX.resolveStyle('Blight burst'), 'venom');
});

test('boltPath starts in the sky, ends at the ground, and stays bounded', () => {
  const pts = HazardVFX.boltPath(28, 12, 1.8, () => 0.9);
  assert.equal(pts.length, 13);
  assert.deepEqual(pts[0], [0, 28, 0]);
  assert.deepEqual(pts[12], [0, 0, 0]);
  for (let i = 1; i < pts.length; i++) {
    assert.ok(pts[i][1] < pts[i - 1][1], 'bolt should descend monotonically');
    assert.ok(Math.abs(pts[i][0]) < 3, 'bolt X displacement stays reasonable');
  }
  assert.ok(Object.keys(HazardVFX.PROFILES).every(k => HazardVFX.PROFILES[k].light > 0));
});
