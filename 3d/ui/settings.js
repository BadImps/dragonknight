import { Router } from './router.js';
import { GameState, SCREENS, updateConfig } from './state.js';
import { Audio } from './audio.js';

const CHOICES = {
  difficulty: ['Easy', 'Normal', 'Hard'],
  orientation: ['Landscape', 'Portrait'],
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
        <div class="screen-head"><h2>Options</h2></div>
        <div class="settings-body">
        <div class="settings-group">
        ${choiceGroup('difficulty', 'Difficulty', CHOICES.difficulty)}
        ${choiceGroup('orientation', 'Screen orientation', CHOICES.orientation)}
        ${window.WorldVisuals?.control||''}
        <div class="toggles">${window.WorldVisuals?.switches||''}</div>
        <button type="button" class="btn ghost wide" id="edit-menu-controls">Customize controls</button>
        <div class="toggles">
          <label class="toggle"><input type="checkbox" id="sound-toggle" checked /><span class="track"></span><span>Sound</span></label>
          <label class="toggle"><input type="checkbox" id="music-toggle" checked /><span class="track"></span><span>Music</span></label>
        </div>
        <div class="volume-rows">
          <label class="volume" for="music-volume">
            <span>Music volume</span>
            <input type="range" id="music-volume" min="0" max="100" step="1" value="40" />
            <output id="music-volume-out" for="music-volume">40%</output>
          </label>
          <label class="volume" for="sound-volume">
            <span>Sound volume</span>
            <input type="range" id="sound-volume" min="0" max="100" step="1" value="100" />
            <output id="sound-volume-out" for="sound-volume">100%</output>
          </label>
          <label class="volume" for="touch-sensitivity">
            <span>Touch sensitivity</span>
            <input type="range" id="touch-sensitivity" min="50" max="250" step="5" value="150" />
            <output id="touch-sensitivity-out" for="touch-sensitivity">150%</output>
          </label>
        </div>
        </div>
        <div class="settings-group">
        <fieldset class="choice-group" style="grid-column:1/-1;min-width:0">
          <legend>Auto Attack</legend>
          <label class="toggle"><input type="checkbox" id="menu-autoAttack"><span class="track"></span><span>Auto Attack</span></label>
          <label class="toggle" style="padding-left:18px"><input type="checkbox" id="menu-autoAim"><span class="track"></span><span>Auto Aim</span></label>
        </fieldset>
        <fieldset class="choice-group">
          <legend>Battle feedback</legend>
          <label class="toggle"><input type="checkbox" id="show-damage"><span class="track"></span><span>Damage numbers</span></label>
          <label class="toggle"><input type="checkbox" id="vibration"><span class="track"></span><span>Combat vibration</span></label>
          <label class="toggle"><input type="checkbox" id="show-meter"><span class="track"></span><span>Performance meter</span></label>
        </fieldset>
        <fieldset class="choice-group">
          <legend>Nameplates</legend>
          <label class="toggle"><input type="checkbox" id="own-nameplate" checked /><span class="track"></span><span>Show my nameplate</span></label>
          <label class="toggle"><input type="checkbox" id="other-nameplates" checked /><span class="track"></span><span>Show other players’ nameplates</span></label>
        </fieldset>
        <fieldset class="choice-group">
          <legend>Save backup</legend>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn ghost" id="export-save-btn">Export save</button>
            <button type="button" class="btn ghost" id="import-save-btn">Import save</button>
            <input type="file" id="import-save-file" accept=".json,application/json" hidden />
          </div>
          <small id="backup-status" role="status" style="display:block;margin-top:6px;opacity:.85"></small>
        </fieldset>
        <details class="settings-salvage">
          <summary>Salvage returns</summary>
          <table>
            <thead><tr><th>Item</th><th>Common · Uncommon · Rare</th><th>Epic</th><th>Legendary</th></tr></thead>
            <tbody>
              <tr><th>Helm · Armor · Weapon</th><td>2 shards</td><td>3 shards</td><td>15 shards · 2,000 gold</td></tr>
              <tr><th>Gloves</th><td>1 shard</td><td>3 shards</td><td>15 shards · 2,000 gold</td></tr>
              <tr><th>Other gear</th><td>1 shard</td><td>2 shards</td><td>15 shards · 2,000 gold</td></tr>
            </tbody>
          </table>
        </details>
        </div>
        </div>
        <button type="button" class="btn ghost wide" id="btn-back">‹ Back to Menu</button>
        <button type="submit" class="btn primary wide" id="btn-start">Save Options</button>
      </form>
    </div>
  `;

  const form = el.querySelector('#settings-form');
  el.querySelector('#edit-menu-controls').onclick = () => TouchLayout.open();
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

  const musicSlider = el.querySelector('#music-volume');
  const soundSlider = el.querySelector('#sound-volume');
  const touchSlider = el.querySelector('#touch-sensitivity');
  const showVolume = slider => {
    el.querySelector(`#${slider.id}-out`).textContent = `${slider.value}%`;
  };
  musicSlider.addEventListener('input', () => {
    showVolume(musicSlider);
    window.__dk3?.audio?.setMusicVolume?.(Number(musicSlider.value) / 100);
  });
  soundSlider.addEventListener('input', () => {
    showVolume(soundSlider);
    Audio.play('click', Number(soundSlider.value) / 100);
  });
  touchSlider.addEventListener('input', () => {
    showVolume(touchSlider);
  });

  const backupStatus = el.querySelector('#backup-status');
  const importInput = el.querySelector('#import-save-file');
  el.querySelector('#export-save-btn')?.addEventListener('click', () => {
    if (!window.SaveBackup) return;
    const raw = window.SaveBackup.exportData();
    try {
      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dragonknight-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      backupStatus.textContent = 'Backup downloaded.';
    } catch {
      navigator.clipboard?.writeText(raw).then(
        () => { backupStatus.textContent = 'Backup JSON copied to clipboard.'; },
        () => { backupStatus.textContent = 'Could not export save on this browser.'; },
      );
    }
  });
  el.querySelector('#import-save-btn')?.addEventListener('click', () => importInput?.click());
  importInput?.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    importInput.value = '';
    if (!file || !window.SaveBackup) return;
    try {
      const text = await file.text();
      const result = window.SaveBackup.importData(text);
      if (!result.ok) { backupStatus.textContent = result.error; return; }
      backupStatus.textContent = `Restored ${result.count} entries. Reloading…`;
      setTimeout(() => location.reload(), 650);
    } catch {
      backupStatus.textContent = 'Could not read backup file.';
    }
  });

  el.querySelector('#btn-back').addEventListener('click', () => {
    Audio.play('click');
    Router.show(SCREENS.MENU);
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    window.WorldVisuals?.settings(form,true);
    if(window.WorldVisuals)WorldVisuals.select(form.querySelector('[data-graphics]').value);
    const config = updateConfig({
      ...selection,
      autoAttack: el.querySelector('#menu-autoAttack').checked,
      autoAim: el.querySelector('#menu-autoAim').checked,
      damageNumbers: el.querySelector('#show-damage').checked,
      haptics: el.querySelector('#vibration').checked,
      monitor: el.querySelector('#show-meter').checked,
      ownNameplate: el.querySelector('#own-nameplate').checked,
      otherNameplates: el.querySelector('#other-nameplates').checked,
      sound: el.querySelector('#sound-toggle').checked,
      music: el.querySelector('#music-toggle').checked,
      soundVolume: Number(soundSlider.value) / 100,
      musicVolume: Number(musicSlider.value) / 100,
      touchSensitivity: Number(touchSlider.value) / 100,
    });
    GamePreferences.save(config);
    // Apply the audio toggles immediately, not just on the next launch.
    window.__dk3?.audio?.setMusicEnabled?.(config.music);
    window.__dk3?.audio?.setMuted?.(!config.sound);
    try { localStorage.setItem('dk3_orientation', config.orientation); } catch (e) {}
    if (window.DragonknightNative) window.DragonknightNative.setOrientation(config.orientation.toLowerCase());
    Audio.play('click');
    Router.show(SCREENS.MENU);
  });

  el.addEventListener('screenenter', () => {
    GameState.screen = SCREENS.SETTINGS;
    Object.assign(selection, GameState.config, GamePreferences.read());
    window.WorldVisuals?.settings(form);
    if(window.WorldVisuals)form.querySelector('[data-graphics]').value=WorldVisuals.choice;
    el.querySelector('#menu-autoAttack').checked = selection.autoAttack;
    el.querySelector('#menu-autoAim').checked = selection.autoAim;
    el.querySelector('#show-damage').checked = selection.damageNumbers;
    el.querySelector('#vibration').checked = selection.haptics;
    el.querySelector('#show-meter').checked = selection.monitor;
    el.querySelector('#own-nameplate').checked = selection.ownNameplate;
    el.querySelector('#other-nameplates').checked = selection.otherNameplates;
    el.querySelector('#sound-toggle').checked = GameState.config.sound;
    el.querySelector('#music-toggle').checked = GameState.config.music;
    musicSlider.value = Math.round((GameState.config.musicVolume ?? 1) * 100);
    soundSlider.value = Math.round((GameState.config.soundVolume ?? 1) * 100);
    touchSlider.value = Math.round((GameState.config.touchSensitivity ?? 1.5) * 100);
    showVolume(musicSlider);
    showVolume(soundSlider);
    showVolume(touchSlider);
    for (const key of Object.keys(CHOICES)) reflect(key, selection[key]);
  });

  return el;
}
