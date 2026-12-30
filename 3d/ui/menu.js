import { Router } from './router.js';
import { GameState, SCREENS } from './state.js';
import { Audio } from './audio.js';

export function createMenuScreen() {
  const el = document.createElement('section');
  el.id = 'screen-menu';
  el.innerHTML = window.LobbyHome?.markup();

  function openSelection(continuing) {
    Audio.play('start');
    try { sessionStorage.removeItem('dk3_name_draft'); } catch {}
    try { sessionStorage.removeItem('dk3_hero_draft'); } catch {}
    const target = new URL('../character-select.html' + (continuing ? '#continue' : ''), location.href).href;
    try {
      if (window.top !== window) { window.top.location.assign(target); return; }
    } catch { /* Cross-origin embed: navigate inside the frame. */ }
    location.assign(target);
  }
  el.querySelector('#btn-new').addEventListener('click', () => {
    if (lobby?.openHeroes) { Audio.play?.('click'); lobby.openHeroes(); return; }
    openSelection(Warband.list().length > 0);
  });
  el.querySelector('#btn-continue').addEventListener('click', () => enter(false));
  function enter(town) {
    const hero = Warband.selected();
    if (!hero) { openSelection(false); return; }
    if (town) {
      const visit = () => window.__dk3.visitTown(hero);
      if (lobby) lobby.enterPortal(true, visit);
      else visit();
      return;
    }
    const storedMap = (() => { try { return sessionStorage.getItem('dk3_campaign_map'); } catch { return null; } })();
    const map = storedMap && GameProgress.isUnlocked(GameProgress.read(), storedMap) ? storedMap : (hero.map || 'highland');
    if (!GameProgress.isUnlocked(GameProgress.read(), map)) {
      el.querySelector('#menu-hint').textContent = 'Choose an unlocked battlefield before entering.';
      return;
    }
    const launch=()=>launchHero(hero,map);
    if(lobby)lobby.enterPortal(false,launch);
    else launch();
  }
  function launchHero(hero,map) {
    try {
      sessionStorage.setItem('dk3_pending_config', JSON.stringify({ playerName: hero.name, heroId: hero.id, mode: hero.mode || 'campaign' }));
    } catch {
      el.querySelector('#menu-hint').textContent = 'Unable to start. Check device storage and try again.';
      return;
    }
    const url = new URL('index.html', location.href);
    url.search = new URLSearchParams({ launch: '1', loadout: hero.loadout, map }).toString();
    location.assign(url.href);
  }

  let lobby;
  function refreshSaves() {
    if (Router.current !== el || !window.__dk3menu?.visible) return;
    if (!Warband.list().length) {
      openSelection(false);
      return;
    }
    if (!lobby) lobby = LobbyHome.mount(el, window.__dk3.lobbyContext, {
      refresh:refreshSaves, town:()=>enter(true),
      createHero() { if (lobby?.openCreateHero) { Audio.play?.('click'); lobby.openCreateHero(); return; } openSelection(Warband.list().length > 0); },
      party() { Audio.play('click'); if (lobby?.openParty) { lobby.openParty(); return; } location.assign('online.html'); },
      map() { if (lobby?.openMap) { Audio.play?.('click'); lobby.openMap(); return; } location.assign('battlefield.html'); },
      mode() { if (lobby?.openMode) { Audio.play?.('click'); lobby.openMode(); return; } location.assign('battlefield.html#mode'); },
      index() { Audio.play('click'); window.__dk3.showForge(); },
      options() { Audio.play('click'); Router.show(SCREENS.SETTINGS); },
      quit() {
        if (window.DragonknightNative) return window.DragonknightNative.quit();
        window.close();
        const hint=el.querySelector('#menu-hint');
        hint.textContent='Close this browser tab to quit.';
        setTimeout(()=>{hint.textContent=''},2600);
      }
    });
    const hero=Warband.selected(), level=Warband.rank(hero?.xp).level;
    lobby.update([{...hero,id:'self',self:true,name:hero?.name||'Knight',loadout:hero?.loadout||'classic',
      level,status:'Lv. '+level+' · You'}],LobbyStage.selectedMap(hero));
  }
  window.addEventListener('pageshow', refreshSaves);
  el.addEventListener('screenenter', () => { GameState.screen = SCREENS.MENU; refreshSaves(); });
  el.addEventListener('screenleave', () => lobby?.hide());
  return el;
}
