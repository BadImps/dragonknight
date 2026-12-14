/* Run in a loaded /3d/ page after models load. Starts a match, so reload afterwards. */
(async () => {
  const checks = [];
  const check = (name, value) => {
    checks.push({ name, passed: !!value });
    if (!value) throw new Error(name);
  };
  const waitFrame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  startGame();
  player.invuln = 999;

  check('pause button is visible in play', document.getElementById('btnPause').offsetParent !== null);
  document.getElementById('btnPause').click();
  check('pause opens', state.screen === 'paused' && !document.getElementById('pauseScreen').classList.contains('hidden'));
  const frozenTime = state.time;
  const enemy = enemies.find(e => !e.dead);
  const enemyX = enemy && enemy.x;
  await waitFrame();
  check('game clock freezes', state.time === frozenTime);
  check('enemies freeze', !enemy || enemy.x === enemyX);

  document.getElementById('optionsBtn').click();
  check('options opens', !document.getElementById('pauseOptions').classList.contains('hidden')
    && document.getElementById('pauseActions').classList.contains('hidden')
    && document.getElementById('optionsBtn').getAttribute('aria-expanded') === 'true');
  const muted = AudioSys.muted;
  document.getElementById('optionSound').click();
  check('sound option works', AudioSys.muted !== muted);
  document.getElementById('optionSound').click();
  document.getElementById('optionShake').click();
  check('screen-shake option works', state.reduceMotion === true);
  document.getElementById('optionShake').click();
  document.getElementById('optionsDone').click();
  check('options returns to pause actions', document.getElementById('pauseOptions').classList.contains('hidden'));

  document.getElementById('resumeBtn').click();
  check('resume works', state.screen === 'play' && document.getElementById('pauseScreen').classList.contains('hidden'));
  await waitFrame();
  check('clock resumes', state.time > frozenTime);

  document.getElementById('btnPause').click();
  document.getElementById('returnMenuBtn').click();
  check('return to menu', state.screen === 'menu'
    && !document.getElementById('main-menu-app').classList.contains('hidden'));
  return checks;
})();
