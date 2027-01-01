const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

test('expeditions labels skip dummies and guard missing enemy type/char', () => {
  const src = fs.readFileSync(path.join(root, '3d/expeditions.js'), 'utf8');
  assert.match(src, /!e\.dummy/, 'dummy enemies must be excluded from overworld labels');
  assert.match(src, /ENEMY_TYPES\[e\.type\]/, 'label path must guard unknown enemy types');
  assert.match(src, /e\.char\?\.wrap\.scale\.y\s*\|\|\s*1/, 'label height must tolerate missing char/wrap');
});

test('damageEnemy tolerates missing char root (mesh-only enemies like training dummy)', () => {
  const src = fs.readFileSync(path.join(root, '3d/game.js'), 'utf8');
  assert.match(src, /e\.char\?\.root\s*\|\|\s*e\.mesh/, 'damageEnemy must fall back when char.root is missing');
  assert.match(src, /if \(mesh\) combat\.flash/, 'damageEnemy must not flash a missing mesh');
});
