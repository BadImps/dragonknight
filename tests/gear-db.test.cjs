const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const GearDB = require('../3d/gear-db.js');
const root = path.join(__dirname, '..');

const HEROES = ['classic', 'auric', 'auricf', 'scout', 'sentinel'];
const WEAPON_TYPES = [
  '1H Sword & Shield', 'Broadsword', '1H Weapon', '2H Weapon',
  'Dual 1H Weapons', 'Dual 2H Weapons', 'Daggers', 'Crossbow',
  'Shortbow', 'Longbow', 'Wand', 'Staff',
];

test('weaponModelFor returns existing local model files', () => {
  for (const type of WEAPON_TYPES) {
    for (let tier = 0; tier < 6; tier++) {
      for (const el of ['ember', 'shadow', 'blood', 'venom', 'frost']) {
        const model = GearDB.weaponModelFor(type, tier, el);
        assert.ok(model && model.main, `${type} tier ${tier} has main model`);
        const main = path.join(root, '3d', model.main);
        assert.ok(fs.existsSync(main), `missing main model ${model.main} for ${type} tier ${tier}`);
        if (model.off) {
          const off = path.join(root, '3d', model.off);
          assert.ok(fs.existsSync(off), `missing off model ${model.off} for ${type} tier ${tier}`);
        }
      }
    }
  }
});

test('gear-db armor and weapon pools exist for each hero and have valid shape', () => {
  const seenIds = new Set();
  for (const hero of HEROES) {
    const sets = GearDB.sets[hero];
    const armor = GearDB.armor[hero];
    const weapons = GearDB.weapons[hero];
    assert.ok(Array.isArray(sets) && sets.length > 0, `${hero} has sets`);
    assert.ok(Array.isArray(armor) && armor.length > 0, `${hero} has armor`);
    assert.ok(Array.isArray(weapons) && weapons.length > 0, `${hero} has weapons`);

    for (const set of sets) {
      assert.ok(set.id && set.name, `${hero} set has id/name`);
      assert.ok(set.bonuses && set.bonuses[2] && set.bonuses[3] && set.bonuses[5], `${set.id} has bonuses`);
    }

    for (const item of armor) {
      assert.ok(item.id, `${hero} armor has id`);
      assert.ok(!seenIds.has(item.id), `duplicate id ${item.id}`);
      seenIds.add(item.id);
      assert.ok([1, 3, 4, 6, 7].includes(item.slot), `${item.id} valid armor slot`);
      assert.ok(Number.isInteger(item.tier) && item.tier >= 0 && item.tier <= 5, `${item.id} valid tier`);
      assert.ok(item.name && item.setId, `${item.id} has name/setId`);
    }

    for (const item of weapons) {
      assert.ok(item.id, `${hero} weapon has id`);
      assert.ok(!seenIds.has(item.id), `duplicate id ${item.id}`);
      seenIds.add(item.id);
      assert.equal(item.slot, 0, `${item.id} weapon slot`);
      assert.ok(Number.isInteger(item.tier) && item.tier >= 0 && item.tier <= 5, `${item.id} valid tier`);
      assert.ok(item.name && item.weaponType, `${item.id} has name/weaponType`);
      if (item.model?.main) assert.ok(fs.existsSync(path.join(root, '3d', item.model.main)), `missing weapon model ${item.model.main}`);
      if (item.model?.off) assert.ok(fs.existsSync(path.join(root, '3d', item.model.off)), `missing weapon off model ${item.model.off}`);
    }
  }
});

test('gear-db rolls return valid items', () => {
  for (const hero of HEROES) {
    for (let tier = 0; tier < 6; tier++) {
      const piece = GearDB.rollSetPiece({ loadout: hero }, tier, () => 0);
      assert.ok(piece, `rollSetPiece ${hero} tier ${tier}`);
      assert.equal(piece.tier, tier);
      const weapon = GearDB.rollWeapon({ loadout: hero }, tier, null, () => 0);
      assert.ok(weapon, `rollWeapon ${hero} tier ${tier}`);
      assert.equal(weapon.tier, tier);
    }
  }
});
