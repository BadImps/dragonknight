// Entry point for the integrated Main Menu.
import { Router } from './router.js';
import { GameState, SCREENS } from './state.js';
import { createMenuScreen } from './menu.js?v=4';
import { createSettingsScreen } from './settings.js?v=3';
import { createGameScreen } from './game.js?v=2';
import { createForgeScreen } from './forge.js?v=4';

const root = document.getElementById('main-menu-app');
try {
  if (localStorage.getItem('dk3_orientation') === 'Landscape') GameState.config.orientation = 'Landscape';
} catch (e) {}
Router.register(SCREENS.MENU, createMenuScreen());
Router.register(SCREENS.SETTINGS, createSettingsScreen());
Router.register(SCREENS.GAME, createGameScreen());
Router.register(SCREENS.FORGE, createForgeScreen());

window.GameState = GameState;
window.Router = Router;
window.__dk3menu = {
  show() { root.classList.remove('hidden'); Router.show(SCREENS.MENU); },
  hide() { root.classList.add('hidden'); },
  get visible() { return !root.classList.contains('hidden'); },
};

// A selector launch may finish loading before this module's imports do.
// Never let a late menu initialization overwrite an already-running match.
if (window.__dk3 && window.__dk3.state.screen === 'play') {
  window.__dk3menu.hide();
} else {
  window.__dk3menu.show();
  if (window.__dk3 && window.__dk3.bootMenu) window.__dk3.bootMenu();
}
