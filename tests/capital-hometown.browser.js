// Run in a disposable browser profile with a selected Highland hero and Stormwall locked.
(async () => {
  const check = (ok, message) => { if (!ok) throw Error(message); };
  async function waitFor(test, message) {
    const until = performance.now() + 60000;
    while (!test()) {
      check(performance.now() < until, message);
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
  const campaign = localStorage.getItem('dk3_map');
  const checkpoint = localStorage.getItem(WorldState.KEY);
  const locked = () => !GameProgress.isUnlocked(GameProgress.read(), 'stormwall');
  check(locked() && campaign === 'highland', 'Use a fresh Highland profile');
  async function enter() {
    document.getElementById('home-status').click();
    await waitFor(() => state.town && currentMap.capital && !document.getElementById('capital-loading'), 'Capital failed to load');
    check(locked() && localStorage.getItem('dk3_map') === campaign, 'Town changed campaign access or selection');
  }
  function leave() {
    document.getElementById('returnMenuBtn').click();
    check(state.screen === 'menu' && !state.town && currentMap.id === campaign, 'Wrong return map');
    check(localStorage.getItem(WorldState.KEY) === checkpoint, 'Campaign checkpoint overwritten');
  }
  await enter();
  const stops = CapitalNavigation.stops;
  const at = stop => Math.hypot(player.x-stop.x,player.z-stop.z)<0.01;
  const select = document.querySelector('#townTools select');
  check(select.options.length === stops.length + 1, 'District list incomplete');
  for (const [i,stop] of stops.entries()) {
    select.value = String(i);
    select.dispatchEvent(new Event('change'));
    check(at(stop), 'Cannot reach '+stop.id);
  }
  Atlas.open();
  document.querySelector('[data-district="market"]').click();
  await waitFor(() => state.screen === 'play' && at(stops[1]), 'Atlas travel failed');
  leave();
  await enter();
  check(at(stops[1]), 'Town checkpoint not restored');
  leave();
  return 'Capital access, districts, atlas, checkpoint and campaign isolation passed';
})();
