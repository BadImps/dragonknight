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
  const skies=typeof module!=='undefined'?require('./skies.js'):root.HighlandSkies;
  const capitalLife=typeof module!=='undefined'&&module.exports?require('./capital-life.js'):root.CapitalLife;
  const hunt=typeof module!=='undefined'?require('./world-hunt.js'):root.WorldHunt;
  const events=typeof module!=='undefined'?require('./village-events.js'):root.VillageEvents;
  const field=typeof module!=='undefined'?require('./fieldcraft.js'):root.Fieldcraft;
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
    ...(root.Regional || require('../regional.js')).stats,
    goblin:       { hp: 26, speed: 4.4, damage: 5, r: 0.8, xp: 10, gold: 3, name: 'Bone Scout' },
    soldier:      { hp: 48, speed: 3.1, damage: 8, r: 0.95, xp: 14, gold: 6, name: 'Undead Sentinel' },
    orc:          { hp: 80, speed: 3.7, damage: 13, r: 0.95, xp: 18, gold: 8, name: 'Blight Warrior' },
    brute:        { hp: 130, speed: 2.1, damage: 18, r: 1.2, xp: 24, gold: 12, name: 'Mutant Weaver' },
    greaterBrute: { hp: 310, speed: 2.3, damage: 32, r: 1.55, xp: 38, gold: 20, name: 'Greater Mutant Weaver' },
    wolf:         { hp: 36, speed: 5.2, damage: 7, r: 0.7, xp: 12, gold: 4, name: 'Grey Wolf' },
    alphaWolf:    { hp: 165, speed: 5.6, damage: 20, r: 0.9, xp: 21, gold: 8, name: 'Alpha Grey Wolf' },
    bear:         { hp: 125, speed: 3.0, damage: 17, r: 1.25, xp: 26, gold: 11, name: 'Bear' },
    dragon: { name: 'Arcane Dragon', r: 2.6, hp: 806, speed: 4.0, damage: 28, xp: 120, gold: 80, boss: true },
    wyrm: { name: 'Ash Dragon', r: 3.4, hp: 1495, speed: 4.4, damage: 35.84, xp: 250, gold: 150, boss: true },
    sandKing: { name: 'Sand King Dragon', r: 2.6, hp: 806, speed: 4.0, damage: 28, xp: 120, gold: 80, boss: true },
    storm: { name: 'Storm Dragon', r: 3.4, hp: 1495, speed: 4.4, damage: 35.84, xp: 250, gold: 150, boss: true },
    ice: { name: 'Ice Dragon', r: 3.0, hp: 1716, speed: 4.0, damage: 32.48, xp: 280, gold: 170, boss: true },
    black: { name: 'Black Dragon', r: 3.4, hp: 1495, speed: 4.4, damage: 35.84, xp: 250, gold: 150, boss: true },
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
    const world = {
      skies: skies.create(Date.now()),
      town: options.town === true,
      hunt: options.town ? hunt.create() : null,
      event: options.town ? events.create() : null,
      field: options.town ? field.create() : null,
      map: {
        id: map.id || 'highland',
        enemies: (map.enemies || DEFAULT_MAP.enemies).slice(),
        boss: map.boss || DEFAULT_MAP.boss,
      },
      difficulty, seed, rng: mulberry32(seed),
      activity: ['raid','dungeon'].includes(options.activity) ? options.activity : 'arena',
      time: 0, tick: 0,
      wave: 0, waveState: 'idle',
      spawnQueue: [], spawnTimer: 0, nextWaveTimer: 0,
      players: new Map(), enemies: [], nextEnemyId: 1,
      fireballs: [], nextShotId: 1,
      score: 0, gold: 0,
    };
    if(world.town&&world.map.id==='stormwall'){
      world.navigation=typeof module!=='undefined'&&module.exports
        ?require('./capital-navigation.js'):root.CapitalNavigation;
      world.residentPositions=capitalLife.timeline();
      // The Capital uses its own districts, without arena-scale encounters.
      world.hunt=world.event=null;
    }
    return world;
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
      relic: ['Fang','Ward','Wing'][slot%3],
      x: Math.cos(angle) * 6, z: Math.sin(angle) * 6, facing: angle,
      hp: HERO.maxHp, maxHp: HERO.maxHp, damage: HERO.damage,
      attackCd: 0, swing: 0, strikeFacing: 0, potions: DIFFICULTY[world.difficulty].potions,
      kills: 0, damageDealt: 0, revives: 0, downed: false, reviveTimer: 0, aid: 0, offline: false,
      input: { moveX: 0, moveZ: 0, attack: false, potion: false, seq: 0 },
    };
    if (world.town) {
      // Stagger rows at the square, including guests joining a running town.
      const row = Math.floor(slot / 4);
      player.x = [-1.35,1.35,-.95,1.75][slot % 4];
      player.z = (slot % 4 >= 2 ? -1.25 : 1.25) + [0, 6, -6][row];
      if(world.navigation?.capital){player.z=425+player.z;player.facing=Math.PI}
      else player.facing = 0;
      world.navigation?.place(player);
    }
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
    if(world.town&&world.navigation?.capital&&!player.offline&&!player.downed&&
      typeof input.capitalStop==='string'&&world.navigation.travel(player,input.capitalStop)){
      delete player.job;
      player.trip=(player.trip||0)+1;
    }
    if(world.field)field.request(world,player,input.fieldAction);
    // Only relay a resident ID. Never share dialog text, wallets or quest saves.
    if(world.residentPositions){
      player.speaking=null;
      const spec=capitalLife.byId.get(input.resident);
      if(spec&&!player.offline&&!player.downed&&!player.job&&!input.moveX&&!input.moveZ&&!input.capitalStop){
        const pos=world.residentPositions(world.skies,Date.now())[capitalLife.residents.indexOf(spec)];
        if(Math.hypot(player.x-pos.x,player.z-pos.z)<=11&&world.navigation.clear(player,pos)){
          player.speaking=spec.id;
          player.speakingUntil=world.time+1;
        }
      }
    }
    const axis = value => Number.isFinite(+value) ? clamp(+value, -1, 1) : 0;
    let moveX = axis(input.moveX), moveZ = axis(input.moveZ);
    const length = Math.hypot(moveX, moveZ);
    if (length > 1) { moveX /= length; moveZ /= length; }
    player.input = {
      moveX, moveZ,
      attack: !!input.attack,
      hunt: Number.isSafeInteger(input.hunt)?input.hunt:null,
      potion: !!input.potion,
      seq: Number.isInteger(input.seq) ? input.seq : player.input.seq,
    };
    return true;
  }

  function startWave(world, wave) {
    world.wave = Math.max(1, Math.floor(wave));
    world.waveState = 'spawning';
    world.spawnQueue = progress().waveRoster(world.wave, world.map.enemies, world.map.boss);
    if(world.activity==='raid')world.spawnQueue=[world.map.boss,...world.map.enemies.slice(0,3),...world.map.enemies.slice(0,3)];
    if(world.activity==='dungeon'){
      world.spawnQueue=progress().waveRoster(wave===3?5:wave+1,world.map.enemies,world.map.boss);
      for(const p of world.players.values()){p.x=(p.slot-1)*3;p.z=6;}
    }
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
        const distance = world.activity==='dungeon'?rand(world,10,14):rand(world, 30, ARENA_R - 8);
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
    if(enemy.boss)Object.assign(enemy,progress().dragonFocus(),{fireCd:1.2,facing:0});
    if(enemy.boss && world.activity==='raid'){
      enemy.maxHp*=2+world.players.size;
      enemy.hp=enemy.maxHp;
      enemy.gold*=3;
    }
    world.navigation?.place(enemy);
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
    player.swing++;
    if (target) player.facing = Math.atan2(target.x - player.x, target.z - player.z);
    player.strikeFacing = player.facing;
    if (!target) return null;
    const damage=player.damage+(player.relic==='Fang' && world.activity!=='arena'?4:0);
    player.damageDealt += Math.min(target.hp, damage);
    target.hp -= damage;
    if(world.activity==='raid' && target.boss && !target.reinforced && target.hp<target.maxHp*.75){
      target.reinforced=true;
      world.spawnQueue.push(...world.map.enemies.slice(0,2));
    }
    if(world.activity==='raid' && target.boss && !target.enraged && target.hp<target.maxHp/2){
      target.enraged=true;target.speed*=1.4;
      world.spawnQueue.push(...world.map.enemies);
    }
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

  function hurt(world, player, damage) {
    const resist=player.relic==='Ward' && world.activity!=='arena' ? .8 : 1;
    player.hp=Math.max(0,player.hp-damage*resist);
    if(!player.hp){
      player.downed=true;
      player.reviveTimer=REVIVE_TIME;
    }
  }

  function advanceShot(world, shot, dt) {
    const next={x:shot.x+shot.vx*dt,z:shot.z+shot.vz*dt};
    if((shot.life-=dt)<=0 || (world.navigation && !world.navigation.clear(shot,next)))return false;
    Object.assign(shot,next);
    for(const p of world.players.values()){
      if(p.offline || p.downed || Math.hypot(shot.x-p.x,shot.z-p.z)>HERO.radius+.6)continue;
      hurt(world,p,shot.damage);
      return false;
    }
    return true;
  }

  function step(world, dt) {
    if (world.waveState === 'won') return world;
    dt = clamp(Number(dt) || 0, 0, 0.1);
    world.time += dt;
    world.tick++;

    for (const player of world.players.values()) {
      if(world.field)field.step(world,player,dt);
      if(player.speaking&&(player.offline||player.speakingUntil<=world.time))player.speaking=null;
      if (player.offline) continue;
      if (player.downed) {
        recover(world, player, dt);
        continue;
      }
      const input = player.input;
      if (input.moveX || input.moveZ) {
        const speed=HERO.speed*(player.relic==='Wing' && world.activity!=='arena'?1.15:1);
        if(world.navigation)world.navigation.move(player,input.moveX*speed*dt,input.moveZ*speed*dt);
        else {
          player.x += input.moveX * speed * dt;
          player.z += input.moveZ * speed * dt;
        }
        player.facing = Math.atan2(input.moveX, input.moveZ);
      }
      const distance = Math.hypot(player.x, player.z);
      const limit = (world.activity==='dungeon'?16:ARENA_R) - HERO.radius;
      if (!world.navigation?.capital && distance > limit) {
        player.x *= limit / distance;
        player.z *= limit / distance;
      }
      if(world.town) continue;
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

    if(world.event){
      const party=[...world.players.values()];
      hunt.step(world.hunt,party,dt);
      if(world.hunt.phase==='roaming')events.step(world.event,party,dt);
    }
    world.fireballs=world.fireballs.filter(shot=>advanceShot(world,shot,dt));
    for (const enemy of world.enemies) {
      if (enemy.dead) continue;
      if(enemy.boss)progress().tickEnrage(enemy,dt);
      if(enemy.boss && enemy.focusPhase!=='idle'){
        if(progress().tickFocus(enemy,dt)){
          for(const p of world.players.values()){
            if(!p.offline && !p.downed && progress().beamHits(enemy,p,HERO.radius,world.navigation))
              hurt(world,p,progress().beam.damage);
          }
        }
        continue;
      }
      const target = nearestPlayer(world, enemy);
      if (!target) continue;
      const dx = target.x - enemy.x, dz = target.z - enemy.z;
      const distance = Math.hypot(dx, dz) || 1;
      const contact = enemy.r + HERO.radius;
      const nav=world.navigation;
      const sight=!nav||nav.clear(enemy,target);
      if(enemy.boss){
        enemy.facing=Math.atan2(dx,dz);
        enemy.fireCd-=dt*(enemy.timedRage?1.30:1);
        if(sight && distance<40 && enemy.fireCd<=0){
          const speed=(['wyrm','storm','black'].includes(enemy.type)?17:enemy.type==='ice'?15:13)*(enemy.timedRage?1.25:1);
          for(const offset of progress().dragonVolley(enemy)){
            const angle=enemy.facing+offset;
            world.fireballs.push({id:world.nextShotId++,type:enemy.type,x:enemy.x,z:enemy.z,
              vx:Math.sin(angle)*speed,vz:Math.cos(angle)*speed,life:4.2,damage:progress().fireballDamage(enemy.type)});
          }
          enemy.fireCd=enemy.enraged?1.35:rand(world,1.5,2.3);
          if(progress().recordFireball(enemy,enemy.facing))continue;
        }
      }
      if(nav&&(!sight||distance>contact)){
        const angle=nav.steer(enemy,target,Math.atan2(dx,dz));
        nav.move(enemy,Math.sin(angle)*enemy.speed*dt,Math.cos(angle)*enemy.speed*dt);
      }else if (distance > contact) {
        enemy.x += dx / distance * enemy.speed * dt;
        enemy.z += dz / distance * enemy.speed * dt;
      }
      enemy.attackCd = Math.max(0, enemy.attackCd - dt);
      if (sight && distance <= contact + 0.35 && enemy.attackCd <= 0) {
        enemy.attackCd = 1.05/(enemy.timedRage?1.30:1);
        hurt(world,target,enemy.damage);
      }
    }
    world.enemies = world.enemies.filter(enemy => !enemy.dead);

    if (world.waveState === 'spawning' || world.waveState === 'fighting') {
      if (world.spawnQueue.length) {
        world.spawnTimer -= dt;
        if (world.spawnTimer <= 0) {
          spawnEnemy(world, world.spawnQueue.shift());
          world.spawnTimer = progress().spawnInterval(world.wave, world.waveState === 'spawning');
          world.waveState = 'fighting';
        }
      } else if (world.enemies.length === 0) {
        world.fireballs.length=0;
        world.waveState = 'cleared';
        const bonus = 20 + world.wave * 10;
        world.score += bonus;
        world.gold += bonus;
        if (world.wave >= (world.activity==='raid'?1:world.activity==='dungeon'?3:MAX_WAVE)) world.waveState = 'won';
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
      ...(world.hunt?{hunt:hunt.snapshot(world.hunt)}:{}),
      ...(world.event?{event:events.snapshot(world.event)}:{}),
      ...(world.field?{field:field.snapshot(world.field,world.time)}:{}),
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
        ...(player.trip?{trip:player.trip}:{}),
          ...(player.speaking?{resident:player.speaking}:{}),
        ...(player.job?{job:{id:player.job.id,finish:player.job.finish}}:{}),
        relic: player.relic,
        x: round2(player.x), z: round2(player.z), facing: round2(player.facing),
        swing: player.swing, strikeFacing: round2(player.strikeFacing),
        hp: Math.round(player.hp), maxHp: player.maxHp, kills: player.kills,
        damageDealt: Math.round(player.damageDealt), revives: player.revives,
        aid: round2(player.aid / AID_TIME), reviveTimer: round2(player.reviveTimer), offline: player.offline,
        downed: player.downed, potions: player.potions,
      })),
      fireballs: world.fireballs.map(({id,type,x,z})=>({id,type,x:round2(x),z:round2(z)})),
      enemies: world.enemies.map(enemy => ({
        ...(enemy.boss ? {timedRage:!!enemy.timedRage,focus:enemy.focus,focusPhase:enemy.focusPhase,facing:enemy.facing} : {}),
        id: enemy.id, type: enemy.type,
        x: round2(enemy.x), z: round2(enemy.z),
        hp: Math.round(enemy.hp), maxHp: Math.round(enemy.maxHp), boss: enemy.boss,
      })),
    };
  }

  const api = {
    skies, ARENA_R, MAX_WAVE, WAVE_DELAY, REVIVE_TIME,
    HERO, DIFFICULTY, ENEMY_STATS,
    createWorld, addPlayer, removePlayer, applyInput,
    startRun, startWave, spawnEnemy, enemyStats,
    step, snapshot,
  };
  root.GameSim = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
