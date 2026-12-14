'use strict';
/* Offline campaign rules. Shared by the game, character selector and Node tests. */
(function (root) {
  const STAGES = Object.freeze([
    { id: 'highland', name: 'Highland Q', coins: 0 },
    { id: 'forge', name: 'Forged', coins: 1500 },
    { id: 'desert', name: 'Desert Lands', coins: 2350 },
    { id: 'stormwall', name: 'Stormwall City', coins: 3200 },
    { id: 'winterfell', name: 'WinterFell', coins: 4050 },
    { id: 'castleville', name: 'Castleville', coins: 4900 },
  ]);
  const STORAGE_KEY = 'dk3_campaign_v1';
  const RATES = { Easy: .01, Normal: .015, Hard: .05 };

  function normalize(raw) {
    const coins = Number.isSafeInteger(raw && raw.coins) && raw.coins >= 0 ? raw.coins : 0;
    const submitted = raw && Array.isArray(raw.cleared) ? raw.cleared : [];
    const cleared = [];
    for (const stage of STAGES) {
      if (!submitted.includes(stage.id)) break;
      cleared.push(stage.id);
    }
    return { coins, cleared };
  }
  function read() {
    try { return normalize(JSON.parse(localStorage.getItem(STORAGE_KEY))); }
    catch (_) { return normalize(null); }
  }
  function save(progress) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(normalize(progress))); return true; }
    catch (_) { return false; }
  }
  function isUnlocked(progress, id) {
    const i = STAGES.findIndex(s => s.id === id);
    if (i < 0) return false;
    if (i === 0) return true;
    const p = normalize(progress);
    return p.cleared.includes(STAGES[i - 1].id) && p.coins >= STAGES[i].coins;
  }
  function addCoins(progress, earned) {
    const p = normalize(progress);
    if (!Number.isSafeInteger(earned) || earned < 0) return p;
    return { coins: Math.min(Number.MAX_SAFE_INTEGER, p.coins + earned), cleared: p.cleared };
  }
  function complete(progress, id, wave, earned) {
    const p = normalize(progress);
    if (!isUnlocked(p, id) || wave < 10 || !Number.isSafeInteger(earned) || earned < 0) return p;
    const banked = addCoins(p, earned);
    const index = STAGES.findIndex(s => s.id === id);
    if (index === p.cleared.length) banked.cleared.push(id);
    return banked;
  }
  function waveMultiplier(difficulty, wave) {
    return Math.pow(1 + (RATES[difficulty] || RATES.Normal), Math.max(0, Math.floor(wave) - 1));
  }
  function waveRoster(wave, roster, boss) {
    const queue = [];
    const add = (index, n, firstWave) => {
      if (wave >= firstWave && roster[index])
        for (let i = 0; i < n; i++) queue.push(roster[index]);
    };
    if (wave === 5) {
      add(0, 4, 1); add(1, 3, 2); queue.push(boss);
    } else if (wave === 10) {
      add(2, 3, 4); add(3, 2, 7); queue.push(boss);
    } else {
      add(0, 2 + wave, 1);
      add(1, Math.floor(wave * 1.4), 2);
      add(2, Math.floor((wave - 1) * 1.3), 4);
      add(3, Math.floor((wave - 2) * .8), 7);
    }
    return queue;
  }
  function createDragonDash(random = Math.random) {
    return { phase: 'waiting', cooldown: 2 + random() * 5, time: 0, targetX: 0, targetZ: 0 };
  }
  function tickDragonDash(dash, dt, x, z, random = Math.random) {
    if (dash.phase === 'waiting') {
      dash.cooldown -= dt;
      if (dash.cooldown <= 0) {
        dash.phase = 'warning'; dash.time = .65;
        dash.targetX = x; dash.targetZ = z;
      }
    } else {
      dash.time -= dt;
      if (dash.time <= 0 && dash.phase === 'warning') {
        dash.phase = 'dashing'; dash.time = .35;
      } else if (dash.time <= 0 && dash.phase === 'dashing') {
        dash.phase = 'waiting'; dash.cooldown = 2 + random() * 5;
      }
    }
    return dash.phase;
  }
  const api = { STAGES, STORAGE_KEY, normalize, read, save, isUnlocked, addCoins, complete,
    waveMultiplier, waveRoster, createDragonDash, tickDragonDash };
  root.GameProgress = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
