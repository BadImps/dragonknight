// Evaluate on a loaded solo battlefield, like characters.browser.js.
(() => {
  const checks = [];
  function check(ok, message) {
    if (!ok) throw Error(message);
    checks.push(message);
  }
  function prep(id) {
    __dk3forge.setLoadout(id);
    startGame();
    state.waveState = 'idle';
    state.spawnQueue = [];
    player.x = player.z = 0;
    player.facing = Math.PI;
    player.invuln = 100;
  }
  function target(x, z) {
    return Object.assign(spawnEnemy('bear'), { x, z, speed: 0, hp: 100, maxHp: 100, r: .45 });
  }
  const press = () => beginCharge(1, { clientX: 0, clientY: 0 });
  function cast() {
    press();
    aimCharge(1, { clientX: 40, clientY: 0 });
    charge.start -= 3001;
    releaseCharge(1, false);
  }
  prep('classic');
  press();
  releaseCharge(2, false);
  check(charge && !player.attackCd, 'unrelated finger ignored');
  releaseCharge(1, true);
  check(!charge && !player.attackCd && !chargeCooldown, 'cancel does not attack');
  press();
  releaseCharge(1, false);
  check(player.strikeTime > 0 && !chargeCooldown, 'tap uses normal strike');
  press();
  pauseGame();
  resumeGame();
  check(!charge && !chargeCooldown, 'pause cancels charge');
  prep('scout');
  press();
  aimCharge(1, { clientX: 55, clientY: 0 });
  releaseCharge(1, false);
  update(.16);
  check(projectiles[0].vx > 0 && Math.abs(projectiles[0].vz) < .001, 'short drag aims the ordinary bolt');
  prep('classic');
  const flank = target(3, 0), ahead = target(0, -3);
  press();
  aimCharge(1, { clientX: 55, clientY: 0 });
  releaseCharge(1, false);
  update(.16);
  check(flank.hp < 100 && ahead.hp === 100, 'short drag aims the ordinary sword swing');
  prep('scout');
  tryAbility();
  const pack = abilityState.wolves;
  const idle = w => w.char.current === w.anim.idle;
  check(pack.length === 2 && pack.every(idle), 'summoned wolves start idle');
  player.x += 6;
  updateHunterWolves(.05);
  check(pack.every(w => w.x > w.side * -1 && w.char.current === w.anim.run), 'wolves follow Vexmourn');
  for (let i = 0; i < 20; i++) updateHunterWolves(.05);
  check(pack.every(idle), 'wolves stop running on arrival');
  const prey = target(6, -3);
  for (let i = 0; i < 14; i++) updateHunterWolves(.05);
  check(prey.hp < 100, 'wolves break formation to attack');
  prey.x = 30;
  for (let i = 0; i < 20; i++) updateHunterWolves(.05);
  check(pack.every(w => idle(w) && Math.abs(w.z - 1.4) < .25), 'wolves return and idle after losing prey');
  for (const id of ['classic', 'auric', 'auricf', 'scout', 'sentinel']) {
    prep(id);
    const a = target(1.6, 0), b = target(4, 0), side = target(2, 5);
    const far = target(id === 'sentinel' ? 18 : 7, 0);
    cast();
    check(chargeCooldown === 10 && !charge, `${id} starts recovery on release`);
    const damage = { classic: 40, auric: 40, auricf: 10, scout: 30, sentinel: 30 }[id];
    for (let i = 0; i < 20; i++) update(.05);
    check(a.hp === 100 - damage && b.hp === a.hp, `${id} hits both once`);
    check(side.hp === 100 && far.hp === 100, `${id} respects path and range`);
    if (id === 'classic' || id === 'auric') {
      check(Math.abs(player.x - 4) < .001 && Math.abs(player.z) < .001, `${id} travels four paces`);
      check(id === 'classic' ? a.x > 4 : a.x < 2, `${id} knockback`);
    }
    if (id === 'auricf') {
      for (let i = 0; i < 65; i++) update(.05);
      check(a.hp === 75 && b.hp === 75 && !a.bleed, 'three bleed ticks then stop');
    }
    if (id === 'scout') {
      damageEnemy(a, 20, 0);
      check(a.hp === 49, 'defense debuff amplifies follow-up damage');
      for (let i = 0; i < 65; i++) update(.05);
      damageEnemy(a, 20, 0);
      check(a.hp === 29, 'defense debuff expires');
    }
    press();
    aimCharge(1, { clientX: -55, clientY: 0 });
    releaseCharge(1, false);
    check(!charge && player.strikeTime > 0, `${id} can attack during recovery`);
    check(player.facing === -Math.PI / 2, `${id} can aim during recovery`);
    if (id === 'sentinel') {
      for (let i = 0; i < 12; i++) update(.05);
      const p = projectiles.find(p => p.kind === 'staff');
      check(p && p.r === .5 && p.mesh.scale.x === 1, 'normal fireball stays small');
      for (let i = 0; i < 168; i++) update(.05);
      press();
      check(charge && !chargeCooldown, 'charge available again at ten seconds');
      cancelCharge();
    }
  }
  return checks;
})();
