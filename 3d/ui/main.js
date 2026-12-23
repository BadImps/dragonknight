// Entry point for the integrated Main Menu.
import { Router } from './router.js';
import { GameState, SCREENS } from './state.js';
import { createMenuScreen } from './menu.js?v=307';
import { createSettingsScreen } from './settings.js?v=11';
import { createGameScreen } from './game.js?v=2';
import { createForgeScreen } from './forge.js?v=8';

const root = document.getElementById('main-menu-app');
Object.assign(GameState.config, GamePreferences.read());
try {
  const savedOrientation = localStorage.getItem('dk3_orientation');
  if (savedOrientation === 'Portrait' || savedOrientation === 'Landscape') GameState.config.orientation = savedOrientation;
} catch (e) {}
Router.register(SCREENS.MENU, createMenuScreen());
Router.register(SCREENS.SETTINGS, createSettingsScreen());
Router.register(SCREENS.GAME, createGameScreen());
Router.register(SCREENS.FORGE, createForgeScreen());

window.GameState = GameState;
window.Router = Router;
window.__dk3menu = {
  show() { root.classList.remove('hidden'); Router.show(SCREENS.MENU); },
  hide() { Router.current?.dispatchEvent(new CustomEvent('screenleave')); root.classList.add('hidden'); },
  get visible() { return !root.classList.contains('hidden'); },
};

// A selector launch may finish loading before this module's imports do, and
// the world is still loading while it does. Keep the homepage hidden behind
// the loading screen instead of flashing it before the match.
const loading = document.getElementById('loading');
const stillLoading = loading && !loading.classList.contains('hidden');
if (stillLoading || (window.__dk3 && window.__dk3.state.screen === 'play')) {
  window.__dk3menu.hide();
} else {
  window.__dk3menu.show();
  if (window.__dk3 && window.__dk3.bootMenu) window.__dk3.bootMenu();
}
