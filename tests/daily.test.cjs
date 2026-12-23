'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function setup() {
  const map = new Map();
  const ctx = vm.createContext({
    structuredClone,
    localStorage: {
      getItem: k => map.has(k) ? map.get(k) : null,
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: k => map.delete(k),
    },
  });
  ctx.window = ctx;
  for (const f of ['progression', 'warband', 'equipment', 'daily']) {
    vm.runInContext(fs.readFileSync(__dirname + '/../3d/' + f + '.js', 'utf8'), ctx);
  }
  const hero = { id: 'h1', name: 'Ael', loadout: 'classic', bag: [], shards: 0 };
  ctx.Warband.save(hero);
  return ctx;
}

test('7-day streak advances on consecutive days, pays once per day, and resets if missed', () => {
  const ctx = setup();
  const { DailyRewards: D, GameProgress: G, Warband: W, Equipment: E } = ctx;
  const hero = W.selected();
  assert.equal(D.streakStatus(D.read(100), 100).currentDay, 1);
  assert.equal(D.claimStreak(hero, G, W, E, 100).ok, true);
  assert.equal(G.read().coins, 150);
  assert.equal(D.claimStreak(hero, G, W, E, 100).ok, false);
  // Day 2 consecutive: 3 shards
  assert.equal(D.claimStreak(hero, G, W, E, 101).day, 2);
  assert.equal(hero.shards, 3);
  // Missed a day -> resets back to day 1
  assert.equal(D.streakStatus(D.read(103), 103).currentDay, 1);
  // Day 4 grants rare gear + 100g + unseenGear flag
  ctx.localStorage.setItem(D.KEY, JSON.stringify({ streak: 3, lastClaim: 103, bountyDay: 104, bounties: D.pickBounties(104), progress: {}, claimed: [] }));
  const r4 = D.claimStreak(hero, G, W, E, 104);
  assert.equal(r4.ok, true);
  assert.equal(r4.day, 4);
  assert.equal(hero.bag[0].tier, 2);
  assert.equal(hero.unseenGear, 1);
});

test('daily bounties rotate deterministically, track progress, and pay once', () => {
  const { DailyRewards: D, GameProgress: G, Warband: W } = setup();
  const hero = W.selected();
  const list = D.listBounties(200);
  assert.equal(list.length, 3);
  assert.deepEqual(D.pickBounties(200), D.pickBounties(200));
  const target = list[0];
  D.record(target.id, target.goal, 200);
  assert.equal(D.listBounties(200)[0].ready, true);
  const before = G.read().coins;
  assert.equal(D.claimBounty(target.id, hero, G, W, 200).ok, true);
  assert.equal(G.read().coins, before + target.coins);
  assert.equal(hero.shards, target.shards);
  assert.equal(D.claimBounty(target.id, hero, G, W, 200).ok, false);
});
