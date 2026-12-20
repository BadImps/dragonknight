const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const THREE = require('../3d/lib/three.min.js');

function load() {
  const window = {};
  const context = vm.createContext({ window, THREE });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../3d/interiors.js'), 'utf8'), context);
  return window.GameInteriors;
}

const lot = (key, x, z, extra = {}) => ({
  key, x, z, door: .4, d: 4, cos: 1, sin: 0, half: 3, front: 8, verge: 1.5, ...extra,
});

test('shop doors are deterministic, unique per kind and sit outside the facade', () => {
  const I = load();
  const plots = [lot('inn', 10, 5), lot('house1', -20, 8), lot('blacksmith', 25, -12),
    lot('house3', -35, 20), lot('house4', 40, 30)];
  const doors = I.doors(plots, 76);
  assert.equal(doors.length, 3);
  assert.equal(JSON.stringify(doors.map(d => d.kind)), JSON.stringify(['tavern', 'smithy', 'merchant']));
  assert.equal(JSON.stringify(doors), JSON.stringify(I.doors(plots, 76)));
  assert.equal(new Set(doors.map(d => d.plot)).size, 3);
  assert.equal(doors[0].x, 10.4);
  assert.equal(doors[0].z, 7.62);
  assert.match(doors[0].prompt, /^Enter The Gilded Hearth$/);
  // Plots beyond the arena wall never become doors.
  assert.equal(I.doors([lot('inn', 90, 0)], 76).length, 0);
  assert.equal(I.doors(null).length, 0);
});

test('each interior kind builds a solid, deterministic room with a clear spawn', () => {
  const I = load();
  I.KINDS.forEach((kind, i) => {
    const room = I.build({ kind, palette: { roof: 0x884433, wall: 0x778899 }, origin: { x: 6000 + i * 48, z: 6000 } });
    assert.ok(room.root.isGroup, kind);
    assert.equal(room.root.position.x, 6000 + i * 48);
    assert.equal(room.shop.items.length, 3);
    assert.ok(room.colliders.length >= 6, kind + ' has furniture and walls');
    for (const c of room.colliders) {
      if (c.hx !== undefined) {
        assert.ok(!(Math.abs(room.spawn.x - c.x) < c.hx && Math.abs(room.spawn.z - c.z) < c.hz), kind + ' spawn blocked');
      } else {
        assert.ok(Math.hypot(room.spawn.x - c.x, room.spawn.z - c.z) >= c.r, kind + ' spawn blocked');
      }
    }
    assert.ok(room.counter.z < 0 && room.exit.z > room.spawn.z, kind + ' layout');
    room.update(1.25);
    room.update(9.5);
    room.dispose();
  });
});

test('door markers hang one sign per shop on the map root', () => {
  const I = load();
  const root = new THREE.Group();
  const doors = I.doors([lot('inn', 10, 5), lot('house1', -20, 8)], 76);
  const group = I.markers(root, doors, {});
  assert.ok(group);
  assert.equal(group.name, 'shop-markers');
  assert.equal(group.children.length, doors.length);
  assert.equal(root.getObjectByName('shop-markers'), group);
  assert.equal(I.markers(root, [], {}), null);
});

test('purchases deduct gold, cap at the player limits and refuse without mutating', () => {
  const I = load();
  const player = { hp: 60, maxHp: 120, potions: 1, maxPotions: 3 };
  const state = { gold: 100, boons: {}, bought: {} };

  let result = I.buy('tavern', 'potion', player, state);
  assert.ok(result.ok);
  assert.equal(state.gold, 82);
  assert.equal(player.potions, 2);
  player.potions = 3;
  assert.equal(I.buy('tavern', 'potion', player, state).ok, false, 'potions cap');

  result = I.buy('tavern', 'meal', player, state);
  assert.ok(result.ok);
  assert.equal(player.hp, 60 + 42);
  assert.ok(I.buy('tavern', 'meal', player, state).ok);
  assert.equal(player.hp, 120);
  assert.equal(I.buy('tavern', 'meal', player, state).ok, false, 'heal caps');
  assert.equal(I.buy('tavern', 'meal', player, state).reason, 'Already rested');

  const before = { gold: state.gold, potions: player.potions };
  player.hp = 10;
  assert.equal(I.buy('nonsense', 'potion', player, state).ok, false);
  assert.deepEqual({ gold: state.gold, potions: player.potions }, before);

  const flaskPlayer = { hp: 120, maxHp: 120, potions: 0, maxPotions: 3 };
  const flaskState = { gold: 200, boons: {}, bought: {} };
  assert.ok(I.buy('merchant', 'flask', flaskPlayer, flaskState).ok);
  assert.equal(flaskPlayer.maxPotions, 4);
  assert.ok(I.buy('merchant', 'flask', flaskPlayer, flaskState).ok);
  assert.equal(flaskPlayer.maxPotions, 5);
  assert.equal(I.buy('merchant', 'flask', flaskPlayer, flaskState).ok, false, 'flask limit');
});

test('boons stack to their cap and cannot be bought past it', () => {
  const I = load();
  const player = { hp: 120, maxHp: 120, potions: 0, maxPotions: 3 };
  const state = { gold: 500, boons: {}, bought: {} };
  assert.ok(I.buy('smithy', 'whetstone', player, state).ok);
  assert.ok(I.buy('smithy', 'whetstone', player, state).ok);
  assert.ok(Math.abs(state.boons.damage - .2) < 1e-9);
  assert.equal(I.buy('smithy', 'whetstone', player, state).ok, false);
  assert.equal(I.buy('smithy', 'whetstone', player, state).reason, 'Mastered');
  const poor = { gold: 3, boons: {}, bought: {} };
  assert.equal(I.buy('merchant', 'charm', player, poor).ok, false);
  assert.equal(poor.gold, 3);
  assert.ok(I.availability(I.SHOPS.merchant.items[0], player, poor).reason.startsWith('Need'));
});
