import { Router } from './router.js';
import { GameState, SCREENS, updateConfig } from './state.js';
import { Audio } from './audio.js';

const DEFAULT_NAME = 'Knight';
const CHOICES = {
  difficulty: ['Easy', 'Normal', 'Hard'],
  orientation: ['Portrait', 'Landscape'],
};

function choiceGroup(name, label, options) {
  return `<fieldset class="choice-group">
    <legend>${label}</legend>
    <div class="choices" id="choices-${name}">
      ${options.map(value => `<button type="button" class="choice" data-value="${value}">${value}</button>`).join('')}
    </div>
  </fieldset>`;
}

export function createSettingsScreen() {
  const el = document.createElement('section');
  el.id = 'screen-settings';
  el.innerHTML = `
    <div class="settings-card">
      <form id="settings-form" novalidate>
        <label class="field">
          <span>Player Name</span>
          <input id="player-name" type="text" maxlength="18" autocomplete="off" placeholder="Knight" />
        </label>
        ${choiceGroup('difficulty', 'Difficulty', CHOICES.difficulty)}
        ${choiceGroup('orientation', 'Screen orientation', CHOICES.orientation)}
        <div class="toggles">
          <label class="toggle"><input type="checkbox" id="sound-toggle" checked /><span class="track"></span><span>Sound</span></label>
          <label class="toggle"><input type="checkbox" id="music-toggle" checked /><span class="track"></span><span>Music</span></label>
        </div>
        <button type="button" class="btn ghost wide" id="btn-back">‹ Back</button>
        <button type="submit" class="btn primary wide" id="btn-start">Select A Character</button>
      </form>
    </div>
  `;

  const form = el.querySelector('#settings-form');
  const selection = { ...GameState.config };

  function reflect(key, value) {
    selection[key] = value;
    el.querySelectorAll(`#choices-${key} .choice`).forEach(btn => {
      const active = btn.dataset.value === value;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  for (const key of Object.keys(CHOICES)) {
    el.querySelectorAll(`#choices-${key} .choice`).forEach(btn => {
      btn.addEventListener('click', () => { Audio.play('click'); reflect(key, btn.dataset.value); });
    });
  }

  el.querySelector('#btn-back').addEventListener('click', () => {
    Audio.play('click');
    Router.show(SCREENS.MENU);
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    const name = el.querySelector('#player-name').value.trim();
    const config = updateConfig({
      ...selection,
      playerName: name || DEFAULT_NAME,
      sound: el.querySelector('#sound-toggle').checked,
      music: el.querySelector('#music-toggle').checked,
    });
    try { localStorage.setItem('dk3_orientation', config.orientation); } catch (e) {}
    if (window.DragonknightNative) window.DragonknightNative.setOrientation(config.orientation.toLowerCase());
    // Carry the remaining choices through character selection to the match.
    try {
      sessionStorage.setItem('dk3_pending_config', JSON.stringify({
        playerName: config.playerName, difficulty: config.difficulty,
        sound: config.sound, music: config.music,
      }));
    } catch (e) { /* Storage can be denied; the launch then uses defaults. */ }
    Audio.play('start');
    const target = new URL('../character-select.html', location.href).href;
    try {
      if (window.top !== window) { window.top.location.assign(target); return; }
    } catch (e) { /* Cross-origin parent: stay in this frame. */ }
    location.assign(target);
  });

  el.addEventListener('screenenter', () => {
    GameState.screen = SCREENS.SETTINGS;
    Object.assign(selection, GameState.config);
    el.querySelector('#player-name').value = GameState.config.playerName === DEFAULT_NAME ? '' : GameState.config.playerName;
    el.querySelector('#sound-toggle').checked = GameState.config.sound;
    el.querySelector('#music-toggle').checked = GameState.config.music;
    for (const key of Object.keys(CHOICES)) reflect(key, selection[key]);
  });

  return el;
}
