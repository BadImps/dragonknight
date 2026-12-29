'use strict';
/* Offline campaign rules. Shared by the game, character selector and Node tests. */
(function (root) {
  const STAGES = Object.freeze([
    { id: 'highland', name: 'Highland Q', coins: 0 },
    { id: 'forge', name: 'Forged', coins: 3000 },
    { id: 'desert', name: 'Desert Lands', coins: 6500 },
    { id: 'stormwall', name: 'Stormwall City', coins: 10500 },
    { id: 'winterfell', name: 'WinterFell', coins: 15000 },
    { id: 'castleville', name: 'Castleville', coins: 20000 },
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
    // Old saves only recorded the balance. Retain access to their next open stage.
    const oldCosts = [0,1500,2350,3200,4050,4900];
    const legacy = raw?.earned == null && coins >= oldCosts[cleared.length]
      ? cleared.length : Number.isInteger(raw?.legacy) ? Math.min(cleared.length,raw.legacy) : 0;
    const earned = Number.isSafeInteger(raw?.earned) ? Math.max(coins,raw.earned) : coins;
    const wallet={ coins, cleared, earned, legacy };
    if(Number.isInteger(raw?.shieldStage) && raw.shieldStage>0 && raw.shieldStage<=4)wallet.shieldStage=raw.shieldStage;
    if(Number.isSafeInteger(raw?.herbs) && raw.herbs>0)wallet.herbs=raw.herbs;
    // Like the existing watch errand, Capital requests and herbs belong to
    // the local campaign. Keep their progress and gold in one atomic write.
    for(const [id,max] of [['seal',4],['canals',5],['remedy',4]]){
      const step=raw?.capital?.[id];
      if(Number.isInteger(step)&&step>0&&step<=max)(wallet.capital||={})[id]=step;
    }
    return wallet;
  }
  function read(heroId) {
    try {
      const key=walletKey(heroId);
      return normalize(JSON.parse(localStorage.getItem(key)));
    }
    catch (_) { return normalize(null); }
  }
  function walletKey(heroId){
    const hero=root.Warband?.selected?.();
    const id=heroId||hero?.id;
    if(!id)return STORAGE_KEY;
    const key=STORAGE_KEY+'_'+id;
    const ownerKey=STORAGE_KEY+'_owner';
    if(localStorage.getItem(key)==null){
      const owner=localStorage.getItem(ownerKey);
      if(!owner){
        const legacy=localStorage.getItem(STORAGE_KEY);
        if(legacy!=null)localStorage.setItem(key,legacy);
        localStorage.setItem(ownerKey,id);
      }
    }
    return key;
  }
  function save(progress,heroId) {
    try { localStorage.setItem(walletKey(heroId), JSON.stringify(normalize(progress))); return true; }
    catch (_) { return false; }
  }
  function isUnlocked(progress, id) {
    const i = STAGES.findIndex(s => s.id === id);
    if (i < 0) return false;
    if (i === 0) return true;
    const p = normalize(progress);
    return p.coins >= STAGES[i].coins;
  }
  // The next battlefield in sequence once its ten-wave victory and coin target
  // are met, so the end screen can offer it without a trip through the menu.
  function nextStage(progress, id) {
    const i = STAGES.findIndex(s => s.id === id);
    if (i < 0 || i >= STAGES.length - 1) return null;
    const next = STAGES[i + 1];
    return isUnlocked(progress, next.id) ? next : null;
  }
  function addCoins(progress, earned) {
    const p = normalize(progress);
    if (!Number.isSafeInteger(earned) || earned < 0) return p;
    return { ...p, coins: Math.min(Number.MAX_SAFE_INTEGER, p.coins + earned),
      earned: Math.min(Number.MAX_SAFE_INTEGER,p.earned + earned) };
  }
  function spend(progress, price) {
    const p=normalize(progress);
    if(!Number.isSafeInteger(price) || price<0 || price>p.coins)return null;
    return {...p,coins:p.coins-price};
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
  function enemyLevelScale(level) {
    // Slightly outpace +5 attack / +18 HP on a 16 attack / 120 HP knight.
    // Linear growth leaves gear, boons and temporary buffs worth earning.
    const ranks = Math.max(0, level - 1);
    return { hp: 1 + .35 * ranks, damage: 1 + .17 * ranks };
  }
  const MINIBOSSES = Object.freeze({
    highland: 'stoneTroll',
    forge: 'fireGolemBoss',
    desert: 'desertWorm',
    stormwall: 'giantCrab',
    winterfell: 'iceYeti',
    castleville: 'darkKnightBoss',
  });
  function waveRoster(wave, roster, boss, miniboss = null) {
    const queue = [];
    const add = (index, n, firstWave) => {
      if (wave >= firstWave && roster[index])
        for (let i = 0; i < n; i++) queue.push(roster[index]);
    };
    if (wave === 5) {
      add(0, 4, 1); add(1, 3, 2); queue.push(miniboss || boss);
    } else if (wave === 10) {
      add(2, 3, 4); add(3, 2, 7); queue.push(boss);
    } else {
      add(0, 2 + wave, 1);
      add(1, Math.floor(wave * 1.4), 2);
      add(2, Math.floor((wave - 1) * 1.3), 4);
      add(3, Math.floor((wave - 2) * .8), 7);
    }
    // Reinforce the ordinary ranks (+125% extra), leaving the boss alone at the back.
    const count = queue.length - Number(wave === 5 || wave === 10);
    const extra = Math.ceil(count * 1.25);
    for (let i = 0; i < extra; i++) queue.splice(count + i, 0, queue[Math.floor((i + .5) * count / extra)]);
    // Double the reinforced ranks without duplicating the final boss.
    const ordinary=count+extra;
    queue.splice(ordinary,0,...queue.slice(0,ordinary));
    return queue;
  }
  function spawnInterval(wave, opening) {
    const base = Math.max(.32, 1.22 - wave * .085);
    return opening ? base : base * .72;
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
  const beam = { length:46, radius:1.7, duration:.5, damage:800 };
  function dragonFocus() {
    return { fireCount:0, focus:0, focusPhase:'idle', focusTimer:0, beamAngle:0 };
  }
  function recordFireball(e, angle) {
    if (!e.boss || e.dead || e.focusPhase !== 'idle') return false;
    e.focus = ++e.fireCount / 10;
    if (e.fireCount < 10) return false;
    e.focusPhase = 'charge';
    e.focusTimer = .9;
    e.beamAngle = angle;
    return true;
  }
  function tickFocus(e, dt) {
    if (e.focusPhase === 'idle' || (e.focusTimer -= dt) > 1e-9) return false;
    if (e.focusPhase === 'charge') {
      e.focusPhase = 'beam';
      e.focusTimer = beam.duration;
      return true;
    }
    Object.assign(e, dragonFocus());
    return false;
  }
  function beamHits(e, target, radius, nav) {
    const dx = Math.sin(e.beamAngle), dz = Math.cos(e.beamAngle);
    const x = target.x - e.x, z = target.z - e.z;
    const along = x*dx + z*dz;
    return along > 0 && along < beam.length && Math.abs(x*dz-z*dx) < beam.radius+radius
      && (!nav || nav.clear(e,target));
  }
  const fireballDamage = type => ({dragon:18, wyrm:26, sandKing:18, storm:26, ice:23, black:26}[type] * 1.12);
  // Only simulation time advances this clock. Health phases never reset it.
  const rageAfter = 45;
  function tickEnrage(enemy,dt){
    if(enemy.dead || enemy.timedRage)return false;
    enemy.battleTime=(enemy.battleTime||0)+dt;
    if(enemy.battleTime+1e-8<rageAfter)return false;
    enemy.timedRage=true;
    return true;
  }
  function dragonVolley(enemy){
    if(!enemy.timedRage)return enemy.enraged?[-.32,0,.32]:[0];
    switch(enemy.type){
      case 'ice':return [-.42,-.21,0,.21,.42];
      case 'sandKing':return [-.6,-.3,0,.3,.6];
      case 'storm':return [-.48,-.16,0,.16,.48];
      case 'black':return [-.32,0,.32];
      case 'wyrm':return [-.2,0,.2];
      default:return [-.46,0,.46];
    }
  }
  const FLY_PHASE_DRAGONS = ['sandKing', 'black'];
  const DRAGON_HP_SEGMENTS = 5;
  const SANDSTORM_DOT = { duration: 3.0, ticks: 20, interval: 3.0 / 20 };
  function canFlyPhase(type) {
    return FLY_PHASE_DRAGONS.includes(type);
  }
  // Sand King hovers low and remains targetable by hero projectiles during flight.
  function isLowHoverFlight(type) {
    return type === 'sandKing';
  }
  function createFlightPhase() {
    return {
      phase: 'ground',
      timer: 0,
      strikesLeft: 0,
      strikesTotal: 0,
      strikeCd: 0,
      warnTime: 1.15,
      strikeInterval: 1.15,
      enragedRun: false,
      progress: 0,
      landX: 0,
      landZ: 0,
      segmentsDepleted: 0,
      pendingFlights: 0,
    };
  }
  // Checks how many 20% HP segments (out of 5) have newly depleted and queues flight phases.
  function checkFlightSegments(e) {
    if (!e || !e.flight || !canFlyPhase(e.type) || e.dead || !(e.maxHp > 0)) return 0;
    const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
    // Clamp to max 4 triggers (at 80%, 60%, 40%, 20% remaining HP; 0% is death)
    const depleted = Math.min(DRAGON_HP_SEGMENTS - 1, Math.floor((1 - ratio) * DRAGON_HP_SEGMENTS + 1e-9));
    const newly = depleted - (e.flight.segmentsDepleted || 0);
    if (newly > 0) {
      e.flight.segmentsDepleted = depleted;
      e.flight.pendingFlights = (e.flight.pendingFlights || 0) + newly;
      return newly;
    }
    return 0;
  }
  function sandstormParams(enraged) {
    return enraged
      ? { count: 4, interval: 1.15, speed: 8.0, radius: 2.5, life: 6.5, takeoff: 0.9, landing: 0.85 }
      : { count: 2, interval: 1.9, speed: 5.8, radius: 2.3, life: 6.0, takeoff: 1.1, landing: 0.95 };
  }
  function flightParams(enraged, type) {
    if (isLowHoverFlight(type)) {
      const s = sandstormParams(enraged);
      return { strikes: s.count, interval: s.interval, warnTime: 0.45, takeoff: s.takeoff, landing: s.landing, radius: s.radius, speed: s.speed, life: s.life };
    }
    return enraged
      ? { strikes: 7, interval: 0.62, warnTime: 0.72, takeoff: 1.05, landing: 0.95, radius: 3.6 }
      : { strikes: 4, interval: 1.15, warnTime: 1.15, takeoff: 1.35, landing: 1.15, radius: 3.6 };
  }
  function startFlightPhase(e, enraged = !!e?.timedRage) {
    if (!e || !canFlyPhase(e.type) || e.dead) return false;
    if (!e.flight) e.flight = createFlightPhase();
    if (e.flight.phase !== 'ground') return false;
    const p = flightParams(enraged, e.type);
    e.flight.phase = 'takeoff';
    e.flight.timer = p.takeoff;
    e.flight.strikesTotal = p.strikes;
    e.flight.strikesLeft = p.strikes;
    e.flight.strikeInterval = p.interval;
    e.flight.warnTime = p.warnTime;
    e.flight.strikeCd = 0.25;
    e.flight.enragedRun = !!enraged;
    e.flight.progress = 0;
    return true;
  }
  function applySandstormHit(target, hitDamage) {
    target.staggerTimer = SANDSTORM_DOT.duration;
    target.sandstormDot = {
      ticksLeft: SANDSTORM_DOT.ticks,
      interval: SANDSTORM_DOT.interval,
      timer: SANDSTORM_DOT.interval,
      tickDmg: Math.max(1, hitDamage),
    };
  }
  function tickSandstormDot(target, dt) {
    if (!target) return 0;
    if (target.staggerTimer > 0) {
      target.staggerTimer = Math.max(0, target.staggerTimer - dt);
      if (target.staggerTimer <= 1e-9) target.staggerTimer = 0;
    }
    const dot = target.sandstormDot;
    if (!dot || dot.ticksLeft <= 0) {
      target.sandstormDot = null;
      return 0;
    }
    let hits = 0;
    dot.timer -= dt;
    while (dot.timer <= 1e-9 && dot.ticksLeft > 0) {
      dot.timer += dot.interval;
      dot.ticksLeft -= 1;
      hits += 1;
    }
    if (dot.ticksLeft <= 0) target.sandstormDot = null;
    return hits;
  }
  // Returns { event: 'takeoff'|'airborne'|'strike'|'landing'|'landed'|null, warnTime, radius, speed, life, lowHover, enraged }
  function tickFlightPhase(e, dt) {
    const f = e && e.flight;
    if (!f || !canFlyPhase(e.type) || e.dead) return null;
    const lowHover = isLowHoverFlight(e.type);
    if (f.phase === 'ground') {
      if ((f.pendingFlights || 0) > 0) {
        f.pendingFlights -= 1;
        startFlightPhase(e, !!e.timedRage);
        return { event: 'takeoff', lowHover, enraged: f.enragedRun };
      }
      return null;
    }
    const p = flightParams(f.enragedRun || !!e.timedRage, e.type);
    if (f.phase === 'takeoff') {
      f.timer -= dt;
      f.progress = Math.max(0, Math.min(1, 1 - f.timer / p.takeoff));
      if (f.timer <= 0) {
        f.phase = 'airborne';
        f.progress = 1;
        f.strikeCd = lowHover ? 0.35 : 0.22;
        return { event: 'airborne', lowHover, enraged: f.enragedRun };
      }
      return null;
    }
    if (f.phase === 'airborne') {
      // Mid-flight enrage immediately escalates remaining cadence
      if (e.timedRage && !f.enragedRun) {
        f.enragedRun = true;
        f.strikeInterval = p.interval;
        f.warnTime = p.warnTime;
        f.strikesLeft += 2;
        f.strikesTotal += 2;
      }
      f.strikeCd -= dt;
      if (f.strikesLeft > 0 && f.strikeCd <= 0) {
        f.strikesLeft -= 1;
        f.strikeCd = f.strikeInterval;
        return {
          event: 'strike',
          lowHover,
          warnTime: f.warnTime,
          radius: p.radius,
          speed: p.speed,
          life: p.life,
          enraged: f.enragedRun,
        };
      }
      if (f.strikesLeft <= 0 && f.strikeCd <= -(lowHover ? 1.6 : f.warnTime * 0.55)) {
        f.phase = 'landing';
        f.timer = p.landing;
        f.progress = 0;
        return { event: 'landing', lowHover, enraged: f.enragedRun };
      }
      return null;
    }
    if (f.phase === 'landing') {
      f.timer -= dt;
      f.progress = Math.max(0, Math.min(1, 1 - f.timer / p.landing));
      if (f.timer <= 0) {
        f.phase = 'ground';
        f.timer = f.enragedRun ? 11 : 15;
        f.progress = 0;
        return { event: 'landed', lowHover, enraged: f.enragedRun };
      }
      return null;
    }
    return null;
  }
  const api = { tickEnrage, rageAfter, dragonVolley,
    FLY_PHASE_DRAGONS, DRAGON_HP_SEGMENTS, SANDSTORM_DOT, canFlyPhase, isLowHoverFlight, createFlightPhase, checkFlightSegments, sandstormParams, flightParams, startFlightPhase, tickFlightPhase,
    applySandstormHit, tickSandstormDot,
    STAGES, MINIBOSSES, STORAGE_KEY, normalize, read, save, isUnlocked, nextStage, addCoins, spend, complete,
    beam, dragonFocus, recordFireball, tickFocus, beamHits, fireballDamage,
    waveMultiplier, enemyLevelScale, waveRoster, spawnInterval, createDragonDash, tickDragonDash };
  root.GameProgress = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
