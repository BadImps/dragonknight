import { Router } from './router.js';
import { GameState, SCREENS } from './state.js';
import { Audio } from './audio.js';

// Confirmation screen: echoes the settings, then launches the real 3D game.
export function createGameScreen() {
  const el = document.createElement('section');
  el.id = 'screen-game';
  el.innerHTML = `
    <div class="game-card">
      <p class="eyebrow">Match configured</p>
      <h2>Ready for Battle</h2>
      <p class="subtitle">These settings were passed into the game:</p>
      <div class="summary" id="summary"></div>
      <div class="menu-actions">
        <button class="btn primary wide" id="btn-enter">Enter Battle</button>
        <button class="btn ghost wide" id="btn-back">Back to Menu</button>
      </div>
    </div>
  `;

  el.querySelector('#btn-enter').addEventListener('click', () => {
    Audio.play('start');
    if (window.__dk3menu) window.__dk3menu.hide();
    if (window.__dk3) window.__dk3.startGame();
  });
  el.querySelector('#btn-back').addEventListener('click', () => {
    Audio.play('click');
    Router.show(SCREENS.MENU);
  });

  el.addEventListener('screenenter', () => {
    GameState.screen = SCREENS.GAME;
    const m = GameState.lastMatch || GameState.config;
    const applied = window.__dk3Applied || {};
    const rows = [
      ['Player', m.playerName],
      ['Class', m.characterClass],
      ['Difficulty', m.difficulty],
      ['Map Size', m.mapSize],
      ['Sound', m.sound ? 'On' : 'Off'],
      ['Music', m.music ? 'On' : 'Off'],
      ['Game Length', (applied.maxWave || '10') + ' waves'],
      ['Loadout', applied.loadout || getLoadoutLabel()],
    ];
    el.querySelector('#summary').innerHTML = rows.map(([k, v]) =>
      `<div class="summary-row"><span>${k}</span><strong>${v}</strong></div>`).join('');
  });

  function getLoadoutLabel() {
    return (window.__dk3forge && window.__dk3forge.getLoadout().label) || '—';
  }
  return el;
}
