'use strict';
/* ============================================================
   GameSim — headless, authoritative co-op simulation.
   Runs unchanged in Node (room server) and the browser (client
   prediction / offline practice). It must never touch the DOM,
   THREE, audio or storage.

   Map metadata is supplied by the caller: the server reuses
   GameMaps.MAPS from 3d/maps.js, so rosters never drift.

   Balance tables mirror 3d/game.js (HERO = CLASS_STATS.classic,
   ENEMY_STATS = ENEMY_TYPES + DRAGON_TYPES). Update both together.
   ============================================================ */
(function (root) {
  const TAU = Math.PI * 2;
  const ARENA_R = 76;
  const MAX_WAVE = 10;
  const WAVE_DELAY = 3;
  const REVIVE_TIME = 8;
  const AID_TIME = 2, AID_RANGE = 3;

  const HERO = Object.freeze({
    speed: 7.6, damage: 16, maxHp: 120, range: 4.2,
    attackCd: 0.46, radius: 1.15, potionHeal: 40,
  });
  const DIFFICULTY = Object.freeze({
    Easy:   Object.freeze({ hp: 0.75, dmg: 0.7, potions: 3 }),
    Normal: Object.freeze({ hp: 1, dmg: 1, potions: 2 }),
    Hard:   Object.freeze({ hp: 1.35, dmg: 1.35, potions: 1 }),
  });
  const ENEMY_STATS = Object.freeze({
    goblin:       { hp: 26, speed: 4.4, damage: 5, r: 0.8, xp: 10, gold: 3, name: 'Bone Scout' },
    soldier:      { hp: 48, speed: 3.1, damage: 8, r: 0.95, xp: 14, gold: 6, name: 'Undead Sentinel' },
    orc:          { hp: 80, speed: 3.7, damage: 13, r: 0.95, xp: 18, gold: 8, name: 'Blight Warrior' },
    brute:        { hp: 130, speed: 2.1, damage: 18, r: 1.2, xp: 24, gold: 12, name: 'Mutant Weaver' },
    greaterBrute: { hp: 205, speed: 2.3, damage: 25, r: 1.55, xp: 38, gold: 20, name: 'Greater Mutant Weaver' },
    wolf:         { hp: 36, speed: 5.2, damage: 7, r: 0.7, xp: 12, gold: 4, name: 'Grey Wolf' },
    alphaWolf:    { hp: 66, speed: 5.6, damage: 11, r: 0.9, xp: 21, gold: 8, name: 'Alpha Grey Wolf' },
    bear:         { hp: 125, speed: 3.0, damage: 17, r: 1.25, xp: 26, gold: 11, name: 'Bear' },
    dragon:       { hp: 620, speed: 4.0, damage: 25, r: 2.6, xp: 120, gold: 80, name: 'Ash Dragon', boss: true },
    wyrm:         { hp: 1150, speed: 4.4, damage: 32, r: 3.4, xp: 250, gold: 150, name: 'Inferno Dragon', boss: true },
    ice:          { hp: 1320, speed: 4.0, damage: 29, r: 3.0, xp: 280, gold: 170, name: 'Ice Dragon', boss: true },
  });
  const DEFAULT_MAP = Object.freeze({
    id: 'highland',
    enemies: Object.freeze(['goblin', 'soldier', 'orc', 'brute']),
    boss: 'dragon',
  });

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const round2 = v => Math.round(v * 100) / 100;
  const mulberry32 = (seed) => {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const rand = (world, a, b) => a + world.rng() * (b - a);

  let localProgress = null;
  function progress() {
    if (root.GameProgress) return root.GameProgress;
    if (!localProgress && typeof require === 'function') localProgress = require('../progression.js');
    return localProgress;
  }

  function cleanName(name) {
    const text = String(name == null ? '' : name)
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .trim()
      .slice(0, 18);
    return text || 'Knight';
  }

  function enemyStats(type, wave, difficulty) {
    const base = ENEMY_STATS[type] || ENEMY_STATS.goblin;
    const diff = DIFFICULTY[difficulty] || DIFFICULTY.Normal;
    const scale = progress().waveMultiplier(difficulty, wave || 1);
    return {
      hp: base.hp * diff.hp * scale,
      damage: base.damage * diff.dmg * scale,
      speed: base.speed * scale,
      r: base.r, xp: base.xp, gold: base.gold,
      name: base.name, boss: !!base.boss,
    };
  }

  function createWorld(options) {
    options = options || {};
    const map = options.map || DEFAULT_MAP;
    const difficulty = DIFFICULTY[options.difficulty] ? options.difficulty : 'Normal';
    const seed = (Number(options.seed) >>> 0) || 1;
    return {
      map: {
        id: map.id || 'highland',
        enemies: (map.enemies || DEFAULT_MAP.enemies).slice(),
        boss: map.boss || DEFAULT_MAP.boss,
      },
      difficulty, seed, rng: mulberry32(seed),
      time: 0, tick: 0,
      wave: 0, waveState: 'idle',
      spawnQueue: [], spawnTimer: 0, nextWaveTimer: 0,
      players: new Map(), enemies: [], nextEnemyId: 1,
      score: 0, gold: 0,
    };
  }

  function addPlayer(world, data) {
    data = data || {};
    if (!data.id) throw new Error('player id required');
    const existing = world.players.get(data.id);
    if (existing) return existing;
    // Keep the original triangle for the arena. Fill gaps between those
    // three heroes for later hub arrivals, reusing spots vacated by leavers.
    const occupied = new Set([...world.players.values()].map(p => p.slot));
    let slot = 0;
    while (occupied.has(slot)) slot++;
    const angle = Math.PI / 2 + (slot % 3) * (TAU / 3) + Math.floor(slot / 3) * (TAU / 12);
    const player = {
      id: String(data.id), slot,
      name: cleanName(data.name),
      loadout: data.loadout || 'classic',
      x: Math.cos(angle) * 6, z: Math.sin(angle) * 6, facing: angle,
      hp: HERO.maxHp, maxHp: HERO.maxHp, damage: HERO.damage,
      attackCd: 0, potions: DIFFICULTY[world.difficulty].potions,
      kills: 0, damageDealt: 0, revives: 0, downed: false, reviveTimer: 0, aid: 0, offline: false,
      input: { moveX: 0, moveZ: 0, attack: false, potion: false, seq: 0 },
    };
    world.players.set(player.id, player);
    return player;
  }

  function removePlayer(world, id) {
    return world.players.delete(id);
  }

  function applyInput(world, id, input) {
    const player = world.players.get(id);
    if (!player) return false;
    input = input || {};
    const axis = value => Number.isFinite(+value) ? clamp(+value, -1, 1) : 0;
    let moveX = axis(input.moveX), moveZ = axis(input.moveZ);
    const length = Math.hypot(moveX, moveZ);
    if (length > 1) { moveX /= length; moveZ /= length; }
    player.input = {
      moveX, moveZ,
      attack: !!input.attack,
      potion: !!input.potion,
      seq: Number.isInteger(input.seq) ? input.seq : player.input.seq,
    };
    return true;
  }

  function startWave(world, wave) {
    world.wave = Math.max(1, Math.floor(wave));
    world.waveState = 'spawning';
    world.spawnQueue = progress().waveRoster(world.wave, world.map.enemies, world.map.boss);
    world.spawnTimer = 0;
    world.nextWaveTimer = 0;
    return world;
  }

  function startRun(world) {
    return startWave(world, 1);
  }

  function spawnEnemy(world, type, at) {
    const stats = enemyStats(type, world.wave || 1, world.difficulty);
    let x, z;
    if (at && Number.isFinite(at.x) && Number.isFinite(at.z)) {
      x = at.x; z = at.z;
    } else {
      for (let tries = 0; tries < 16; tries++) {
        const angle = rand(world, 0, TAU);
        const distance = rand(world, 30, ARENA_R - 8);
        x = Math.cos(angle) * distance;
        z = Math.sin(angle) * distance;
        if (Math.hypot(x, z) < ARENA_R - 4) break;
      }
      x = clamp(x, -ARENA_R + 2, ARENA_R - 2);
      z = clamp(z, -ARENA_R + 2, ARENA_R - 2);
    }
    const enemy = {
      id: world.nextEnemyId++, type, x, z, r: stats.r,
      hp: stats.hp, maxHp: stats.hp, speed: stats.speed, damage: stats.damage,
      xp: stats.xp, gold: stats.gold, name: stats.name, boss: stats.boss,
      attackCd: 0.6, dead: false,
    };
    world.enemies.push(enemy);
    return enemy;
  }

  function nearestPlayer(world, enemy) {
    let best = null, bestDistance = Infinity;
    for (const player of world.players.values()) {
      if (player.downed || player.offline) continue;
      const distance = Math.hypot(player.x - enemy.x, player.z - enemy.z);
      if (distance < bestDistance) { bestDistance = distance; best = player; }
    }
    return best;
  }

  function attack(world, player) {
    player.attackCd = HERO.attackCd;
    let target = null, bestDistance = Infinity;
    for (const enemy of world.enemies) {
      if (enemy.dead) continue;
      const distance = Math.hypot(enemy.x - player.x, enemy.z - player.z) - enemy.r;
      if (distance <= HERO.range && distance < bestDistance) {
        bestDistance = distance; target = enemy;
      }
    }
    if (!target) return null;
    player.facing = Math.atan2(target.x - player.x, target.z - player.z);
    player.damageDealt += Math.min(target.hp, player.damage);
    target.hp -= player.damage;
    if (target.hp <= 0 && !target.dead) {
      target.dead = true;
      player.kills++;
      world.gold += target.gold;
      world.score += 50 + world.wave * 5;
    }
    return target;
  }

  function recover(world, player, dt) {
    const helper = [...world.players.values()].find(other => !other.downed && !other.offline &&
      Math.hypot(other.x - player.x, other.z - player.z) <= AID_RANGE);
    player.aid = helper ? player.aid + dt : 0;
    player.reviveTimer -= dt;
    if (player.aid >= AID_TIME) {
      helper.revives++;
    } else if (player.reviveTimer <= 0) {
      player.x = 0; player.z = 0;
    } else return;
    player.downed = false;
    player.aid = player.reviveTimer = 0;
    player.hp = Math.round(player.maxHp * .5);
  }

  function step(world, dt) {
    if (world.waveState === 'won') return world;
    dt = clamp(Number(dt) || 0, 0, 0.1);
    world.time += dt;
    world.tick++;

    for (const player of world.players.values()) {
      if (player.offline) continue;
      if (player.downed) {
        recover(world, player, dt);
        continue;
      }
      const input = player.input;
      if (input.moveX || input.moveZ) {
        player.x += input.moveX * HERO.speed * dt;
        player.z += input.moveZ * HERO.speed * dt;
        player.facing = Math.atan2(input.moveX, input.moveZ);
      }
      const distance = Math.hypot(player.x, player.z);
      const limit = ARENA_R - HERO.radius;
      if (distance > limit) {
        player.x *= limit / distance;
        player.z *= limit / distance;
      }
      player.attackCd = Math.max(0, player.attackCd - dt);
      if (input.attack && player.attackCd <= 0) attack(world, player);
      if (input.potion) {
        input.potion = false;
        if (player.potions > 0 && player.hp < player.maxHp) {
          player.potions--;
          player.hp = Math.min(player.maxHp, player.hp + HERO.potionHeal);
        }
      }
    }

    for (const enemy of world.enemies) {
      if (enemy.dead) continue;
      const target = nearestPlayer(world, enemy);
      if (!target) continue;
      const dx = target.x - enemy.x, dz = target.z - enemy.z;
      const distance = Math.hypot(dx, dz) || 1;
      const contact = enemy.r + HERO.radius;
      if (distance > contact) {
        enemy.x += dx / distance * enemy.speed * dt;
        enemy.z += dz / distance * enemy.speed * dt;
      }
      enemy.attackCd = Math.max(0, enemy.attackCd - dt);
      if (distance <= contact + 0.35 && enemy.attackCd <= 0) {
        enemy.attackCd = 1.05;
        target.hp = Math.max(0, target.hp - enemy.damage);
        if (target.hp <= 0 && !target.downed) {
          target.downed = true;
          target.reviveTimer = REVIVE_TIME;
        }
      }
    }
    world.enemies = world.enemies.filter(enemy => !enemy.dead);

    if (world.waveState === 'spawning' || world.waveState === 'fighting') {
      if (world.spawnQueue.length) {
        world.spawnTimer -= dt;
        if (world.spawnTimer <= 0) {
          spawnEnemy(world, world.spawnQueue.shift());
          world.spawnTimer = clamp(1.35 - world.wave * 0.09, 0.4, 1.35);
          world.waveState = 'fighting';
        }
      } else if (world.enemies.length === 0) {
        world.waveState = 'cleared';
        const bonus = 20 + world.wave * 10;
        world.score += bonus;
        world.gold += bonus;
        if (world.wave >= MAX_WAVE) world.waveState = 'won';
        else world.nextWaveTimer = WAVE_DELAY;
      }
    } else if (world.waveState === 'cleared') {
      world.nextWaveTimer -= dt;
      if (world.nextWaveTimer <= 0) startWave(world, world.wave + 1);
    }
    return world;
  }

  function snapshot(world) {
    return {
      mapId: world.map.id,
      difficulty: world.difficulty,
      time: round2(world.time),
      wave: world.wave,
      waveState: world.waveState,
      score: world.score,
      gold: world.gold,
      won: world.waveState === 'won',
      players: [...world.players.values()].map(player => ({
        id: player.id, name: player.name, loadout: player.loadout,
        x: round2(player.x), z: round2(player.z), facing: round2(player.facing),
        hp: Math.round(player.hp), maxHp: player.maxHp, kills: player.kills,
        damageDealt: Math.round(player.damageDealt), revives: player.revives,
        aid: round2(player.aid / AID_TIME), reviveTimer: round2(player.reviveTimer), offline: player.offline,
        downed: player.downed, potions: player.potions,
      })),
      enemies: world.enemies.map(enemy => ({
        id: enemy.id, type: enemy.type,
        x: round2(enemy.x), z: round2(enemy.z),
        hp: Math.round(enemy.hp), maxHp: Math.round(enemy.maxHp), boss: enemy.boss,
      })),
    };
  }

  const api = {
    ARENA_R, MAX_WAVE, WAVE_DELAY, REVIVE_TIME,
    HERO, DIFFICULTY, ENEMY_STATS,
    createWorld, addPlayer, removePlayer, applyInput,
    startRun, startWave, spawnEnemy, enemyStats,
    step, snapshot,
  };
  root.GameSim = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
