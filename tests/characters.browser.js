/* Run in a loaded /3d/ page's dev console, or via browser.evaluate.
   Exercises gameplay state; reload afterwards to restore the menu. */
(() => {
  const checks = [];
  const check = (label, passed) => {
    checks.push({ label, passed });
    if (!passed) throw new Error(label);
  };
  for (const loadout of LOADOUTS) {
    __dk3forge.setLoadout(loadout.id);
    check(loadout.id + ': distinct walk/run', player.anim.walk !== player.anim.run);
    check(loadout.id + ': melee clip', !!player.character.actions[player.anim.attack]);
    player.character.root.traverse(o => {
      if (o.isSkinnedMesh) check(loadout.id + ': toon skinning', o.material.skinning);
    });
  }
  __dk3forge.setLoadout('classic');
  startGame();
  state.spawnQueue = []; state.waveState = 'idle';
  touch.joyId = 1; touch.joyX = 0.3; touch.joyY = 0;
  update(0.016);
  check('light joystick walks', player.character.current === player.anim.walk);
  touch.joyX = 1; update(0.016);
  check('full joystick runs', player.character.current === player.anim.run);
  touch.joyId = -1; touch.joyX = 0; update(0.016);
  check('release idles', player.character.current === player.anim.idle);
  tryAttack();
  check('attack is one-shot', player.character.actions[player.anim.attack].loop === THREE.LoopOnce);
  for (let i = 0; i < 32; i++) update(0.016);
  tryAttack();
  check('second strike chains into a diagonal cut', player.character.current === '1H_Melee_Attack_Slice_Diagonal');
  for (let i = 0; i < 55; i++) update(.016);
  tryAttack();
  check('pause resets combo', player.character.current === player.anim.attack);
  player.attackAnim = 0; player.strikeTime = 0;
  for (const type of ['goblin', 'soldier', 'orc', 'brute']) {
    const enemy = spawnEnemy(type);
    enemy.x = player.x; enemy.z = player.z + 2.2; enemy.attackCd = 0;
    update(0.016);
    check(type + ': melee windup', enemy.attackTime > 0);
    const hp = player.hp;
    player.invuln = 0;
    for (let i = 0; i < 18; i++) update(0.016);
    check(type + ': swing deals damage', player.hp < hp);
    killEnemy(enemy);
    update(0.016);
  }
  check('death mixers retained', corpses.length === 4);
  for (const corpse of corpses) corpse.char.mixer.update(0.3);
  check('death animation advances', corpses.every(({ char }) =>
    /death/i.test(char.current) && char.actions[char.current].time > 0));
  const target = spawnEnemy('soldier');
  player.facing = 0; player.attackCd = 0; player.hurtFlash = 0;
  target.x = player.x; target.z = player.z + 3; target.attackCd = 10; target.speed = 0;
  const before = target.hp;
  tryAttack();
  update(0.1);
  check('player strike waits for swing', target.hp === before);
  update(0.06);
  check('player swing hits once', target.hp === before - player.damage);
  update(0.1);
  check('player swing does not hit twice', target.hp === before - player.damage);
  killEnemy(target);
  tryDash();
  check('dash uses dodge clip', player.character.current === 'Dodge_Forward');
  for (const map of GameMaps.MAPS) {
    setMap(map.id);
    renderer.render(scene, camera);
    check(map.id + ': rendered', renderer.info.render.triangles > 0);
  }

  /* Interiors and shops */
  setMap('highland');
  startGame();
  state.spawnQueue = []; state.waveState = 'idle';
  check('shop doors exist', interior.doors.length >= 1);
  check('shop doors stay in the arena', interior.doors.every(d => Math.hypot(d.x, d.z) < ARENA_R));
  const shopDoor = interior.doors[0];
  player.x = shopDoor.x; player.z = shopDoor.z + 1;
  update(0.016);
  check('door prompt appears', interior.prompt === shopDoor.prompt);
  check('enter shop', interact());
  check('interior swaps colliders', colliders === interior.active.colliders);
  check('player spawns in the room', Math.hypot(player.x - interior.active.origin.x - interior.active.spawn.x, player.z - interior.active.origin.z - interior.active.spawn.z) < 3);
  player.x = interior.active.origin.x + interior.active.counter.x;
  player.z = interior.active.origin.z + interior.active.counter.z + 1.5;
  update(0.016);
  check('counter prompt appears', /^Shop at /.test(interior.prompt));
  state.gold = 50; player.hp = 40; player.potions = 0;
  openShop(interior.active);
  const buyButton = document.querySelector('#shopItems button[data-item]:not([disabled])');
  check('shop lists an affordable item', !!buyButton);
  const goldBefore = state.gold;
  buyButton.click();
  check('shopping spends gold', state.gold < goldBefore);
  closeShop();
  check('shop closes', !state.shop);
  player.z = interior.active.origin.z + 9.1;
  update(0.016);
  check('walking out exits the shop', !interior.active);
  check('battlefield colliders restored', colliders === currentMap.colliders);
  return checks;
})();
