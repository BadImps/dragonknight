import { Router } from './router.js';
import { GameState, SCREENS } from './state.js';
import { Audio } from './audio.js';

export function createMenuScreen() {
  const el = document.createElement('section');
  el.id = 'screen-menu';
  el.innerHTML = `
    <div class="menu-card">
      <p class="eyebrow">A dragon sits on every throne</p>
      <h1 class="title">DRAGON<br><span>KNIGHT</span></h1>
      <p class="subtitle">Slay the armies. Fell the dragons.</p>
      <div class="menu-actions">
        <button class="btn primary" id="btn-new">New Game</button>
        <button class="btn ghost" id="btn-forge">Character Forge</button>
        <button class="btn ghost" id="btn-coop">Co-op Online</button>
        <button class="btn ghost" id="btn-quit">Quit / Exit</button>
      </div>
      <p class="hint" id="menu-hint">Touch or tap to begin</p>
    </div>
  `;

  el.querySelector('#btn-new').addEventListener('click', () => {
    Audio.play('click');
    Router.show(SCREENS.SETTINGS);
  });

  el.querySelector('#btn-forge').addEventListener('click', () => {
    Audio.play('click');
    if (window.__dk3) window.__dk3.showForge();
  });

  el.querySelector('#btn-coop').addEventListener('click', () => {
    Audio.play('click');
    location.assign('online.html');
  });


  el.querySelector('#btn-quit').addEventListener('click', () => {
    Audio.play('click');
    if (window.DragonknightNative) {
      window.DragonknightNative.quit();
      return;
    }
    window.close();
    const hint = el.querySelector('#menu-hint');
    hint.textContent = 'Browsers cannot close this tab. Please close it yourself.';
    hint.classList.add('flash');
    setTimeout(() => { hint.classList.remove('flash'); hint.textContent = 'Touch or tap to begin'; }, 2600);
  });

  el.addEventListener('screenenter', () => { GameState.screen = SCREENS.MENU; });
  return el;
}
