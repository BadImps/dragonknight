import { Router } from './router.js';
import { GameState, SCREENS } from './state.js';
import { Audio } from './audio.js';

/* Character Forge — Forge Index page.
   Two sub-categories (Hero's Index / Enemy's Index) with detailed records for
   every character. Data comes from window.__dk3forge.INDEX, built in game.js
   from the same LOADOUTS / ENEMY_TYPES / DRAGON_TYPES tables the game spawns
   from, so the index can never drift from the roster. Selecting a hero also
   equips its loadout, exactly as the old Forge strip did. */
export function createForgeScreen() {
  const el = document.createElement('section');
  el.id = 'screen-forge';
  el.innerHTML = `
    <div class="forge-card">
      <p class="eyebrow">Character Forge</p>
      <div class="screen-head">
        <img src="icon.png?v=dragon" alt="" width="38" height="38">
        <h2>Forge Index</h2>
      </div>
      <p class="subtitle">Detailed records of every hero and enemy in the vale.</p>
      <div class="forge-tabs" role="tablist" aria-label="Forge index categories">
        <button type="button" class="forge-tab" id="tab-heroes" role="tab" aria-selected="true" aria-controls="forgePanel">Hero's Index</button>
        <button type="button" class="forge-tab" id="tab-enemies" role="tab" aria-selected="false" aria-controls="forgePanel" tabindex="-1">Enemy's Index</button>
      </div>
      <div class="forge-panel" id="forgePanel" role="tabpanel" aria-labelledby="tab-heroes">
        <div class="forge-stage" id="forgeStage" role="img" aria-label="Rotating character model">
          <canvas id="forgeCanvas" aria-hidden="true"></canvas>
        </div>
        <div class="forge-detail" id="forgeDetail" aria-live="polite"></div>
        <p class="forge-count" id="forgeCount"></p>
        <div class="forge-list" id="forgeList" role="group" aria-label="Heroes"></div>
      </div>
      <button type="button" class="btn ghost wide" id="forge-back">‹ Back</button>
    </div>
  `;

  const tabs = {
    heroes: el.querySelector('#tab-heroes'),
    enemies: el.querySelector('#tab-enemies'),
  };
  const listEl = el.querySelector('#forgeList');
  const detailEl = el.querySelector('#forgeDetail');
  const countEl = el.querySelector('#forgeCount');
  const panelEl = el.querySelector('#forgePanel');
  const stage = el.querySelector('#forgeStage');
  const canvas = el.querySelector('#forgeCanvas');

  let category = 'heroes';
  const selected = { heroes: null, enemies: null };
  let preview = null, renderer = null, scene = null, camera = null, frame = 0, lastTime = 0;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function clearPreview() {
    if (preview) {
      scene.remove(preview.object);
      preview.dispose();
      preview = null;
    }
  }
  function animate(time) {
    if (!el.isConnected || el.classList.contains('hidden')) { frame = 0; return; }
    frame = requestAnimationFrame(animate);
    const dt = Math.min((time - (lastTime || time)) / 1000, 0.05);
    lastTime = time;
    if (preview) {
      if (!reducedMotion.matches) {
        preview.object.rotation.y += dt * 0.16; // ~39 seconds per revolution
        preview.update(dt);
      }
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (w && h) {
        if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) ||
            canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
          renderer.setSize(w, h, false);
        }
        if (camera.aspect !== w / h) {
          camera.aspect = w / h;
          camera.zoom = Math.min(1, camera.aspect);
          camera.updateProjectionMatrix();
        }
        renderer.render(scene, camera);
      }
    }
  }
  function showPreview(entry) {
    clearPreview();
    if (!window.__dk3forge?.createPreview) return;
    if (!renderer) {
      try {
        renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
        scene = new THREE.Scene();
        scene.add(new THREE.HemisphereLight(0xdceaff, 0x33243b, 2.2));
        const sun = new THREE.DirectionalLight(0xffddb0, 2.3);
        sun.position.set(4, 7, 6); scene.add(sun);
        camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
      } catch (error) {
        stage.setAttribute('aria-label', '3D preview unavailable');
        return;
      }
    }
    preview = window.__dk3forge.createPreview(entry);
    if (!preview) return;
    scene.add(preview.object);
    const bounds = new THREE.Box3().setFromObject(preview.object);
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const extent = Math.max(size.x, size.y, size.z, 1);
    camera.position.set(center.x + extent * 0.08, center.y + extent * 0.10, center.z + extent * 1.85);
    camera.lookAt(center);
    stage.setAttribute('aria-label', 'Slowly rotating 3D model of ' + entry.name);
    if (!frame) { lastTime = 0; frame = requestAnimationFrame(animate); }
  }

  function forgeIndex() {
    const forge = window.__dk3forge;
    return (forge && forge.INDEX) || { heroes: [], enemies: [] };
  }

  function entries() {
    return forgeIndex()[category] || [];
  }

  function heroMeta(h) {
    return [h.className, h.level ? 'Level ' + h.level : null].filter(Boolean).join(' · ');
  }

  function enemyMeta(e) {
    return e.boss ? (e.encounter || 'Boss') : e.role;
  }

  function detailRows(entry) {
    const rows = [];
    const cell = (label, value) => { if (value !== undefined && value !== null && value !== '') rows.push([label, String(value)]); };
    if (category === 'heroes') {
      cell('Class', entry.className);
      if (entry.level) cell('Level', entry.level);
      cell('Title', entry.title);
      cell('Home battlefield', entry.zone);
      cell('Weapon', entry.weaponLabel);
      cell('Movement speed', entry.stats.moveSpeed + ' units/s');
      cell('Attack hit', entry.stats.attackDamage + ' damage');
      cell('Defence', Math.round(entry.stats.defence * 100) + '% damage reduction');
      cell('Range', entry.stats.attackRange + ' units');
      cell('Attack interval', entry.stats.attackCooldown + ' s');
      cell('Health', entry.stats.maxHp);
    } else {
      cell('Kind', entry.boss ? (entry.encounter || 'Boss dragon') : entry.role);
      cell('Weapon', entry.weaponLabel);
      cell('Found in', entry.foundIn && entry.foundIn.length ? entry.foundIn.join(', ') : 'Every battlefield');
      cell('Health', entry.hp);
      cell('Speed', entry.speed);
      cell('Damage', entry.damage);
      cell('Experience', entry.xp);
      cell('Gold', entry.gold + 'g');
    }
    return rows;
  }

  function equippedId() {
    const forge = window.__dk3forge;
    const current = forge && forge.getLoadout && forge.getLoadout();
    return current ? current.id : null;
  }

  function renderDetail() {
    detailEl.scrollTop = 0;
    const list = entries();
    const entry = list.find(e => e.id === selected[category]) || list[0] || null;
    detailEl.replaceChildren();
    if (!entry) {
      const p = document.createElement('p');
      p.className = 'forge-empty';
      p.textContent = 'Forge records are unavailable right now.';
      detailEl.append(p);
      return;
    }
    selected[category] = entry.id;
    showPreview(entry);

    const head = document.createElement('div');
    head.className = 'forge-detail-head';
    const name = document.createElement('h3');
    name.textContent = entry.name;
    head.append(name);
    if (category === 'heroes' && equippedId() === entry.id) {
      const badge = document.createElement('span');
      badge.className = 'forge-badge';
      badge.textContent = 'Equipped';
      head.append(badge);
    }
    detailEl.append(head);

    if (entry.blurb) {
      const blurb = document.createElement('p');
      blurb.className = 'forge-blurb';
      blurb.textContent = entry.blurb;
      detailEl.append(blurb);
    }

    if (entry.ability) {
      const ab = document.createElement('p');
      ab.className = 'forge-blurb';
      ab.textContent = entry.ability + ' — ' + (entry.abilityDesc || '');
      detailEl.append(ab);
    }

    const summary = document.createElement('div');
    summary.className = 'summary forge-summary';
    for (const [label, value] of detailRows(entry)) {
      const row = document.createElement('div');
      row.className = 'summary-row';
      const k = document.createElement('span');
      k.textContent = label;
      const v = document.createElement('strong');
      v.textContent = value;
      row.append(k, v);
      summary.append(row);
    }
    detailEl.append(summary);
  }

  function renderList() {
    const list = entries();
    listEl.replaceChildren();
    listEl.setAttribute('aria-label', category === 'heroes' ? 'Heroes' : 'Enemies');
    countEl.textContent = category === 'heroes'
      ? list.length + (list.length === 1 ? ' hero' : ' heroes')
      : list.length + (list.length === 1 ? ' enemy' : ' enemies');
    for (const entry of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'forge-item';
      btn.dataset.id = entry.id;
      btn.setAttribute('aria-pressed', String(entry.id === selected[category]));
      btn.classList.toggle('active', entry.id === selected[category]);

      const swatch = document.createElement('span');
      swatch.className = 'forge-swatch';
      swatch.style.background = entry.swatch || '#8fa8d8';
      if(category === 'heroes'){
        const portrait = document.createElement('img');
        portrait.src = 'portraits/' + entry.id + '.webp';
        portrait.alt = '';
        swatch.append(portrait);
      }
      swatch.setAttribute('aria-hidden', 'true');

      const copy = document.createElement('span');
      copy.className = 'forge-item-copy';
      const title = document.createElement('span');
      title.className = 'forge-item-name';
      title.textContent = entry.name;
      const meta = document.createElement('span');
      meta.className = 'forge-item-meta';
      meta.textContent = category === 'heroes' ? heroMeta(entry) : enemyMeta(entry);
      copy.append(title, meta);

      btn.append(swatch, copy);
      btn.addEventListener('click', () => select(entry.id));
      listEl.append(btn);
    }
  }

  function render() {
    const isHeroes = category === 'heroes';
    tabs.heroes.setAttribute('aria-selected', String(isHeroes));
    tabs.enemies.setAttribute('aria-selected', String(!isHeroes));
    tabs.heroes.tabIndex = isHeroes ? 0 : -1;
    tabs.enemies.tabIndex = isHeroes ? -1 : 0;
    panelEl.setAttribute('aria-labelledby', isHeroes ? 'tab-heroes' : 'tab-enemies');
    renderDetail();
    renderList();
    listEl.querySelector('.active')?.scrollIntoView({block:'nearest'});
  }

  function select(id) {
    selected[category] = id;
    if (category === 'heroes' && window.__dk3forge && window.__dk3forge.setLoadout) {
      window.__dk3forge.setLoadout(id);
      const hero = Warband.list().find(item => item.loadout === id);
      if (hero) {
        Warband.select(hero.id);
        try { sessionStorage.removeItem('dk3_campaign_map'); } catch {}
        Router.show(SCREENS.MENU);
      } else {
        try { sessionStorage.removeItem('dk3_hero_draft'); sessionStorage.removeItem('dk3_name_draft'); } catch {}
        const target = new URL('../character-select.html', location.href);
        target.searchParams.set('loadout', id);
        try { if (window.top !== window) { window.top.location.assign(target.href); return; } } catch {}
        location.assign(target.href);
      }
      return;
    }
    for (const button of listEl.children) {
      const active = button.dataset.id === id;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    renderDetail();
  }

  function showCategory(next) {
    if (category === next) { render(); return; }
    category = next;
    Audio.play('click');
    render();
    tabs[next].focus({ preventScroll: true });
  }

  tabs.heroes.addEventListener('click', () => showCategory('heroes'));
  tabs.enemies.addEventListener('click', () => showCategory('enemies'));
  el.querySelector('.forge-tabs').addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    showCategory(category === 'heroes' ? 'enemies' : 'heroes');
  });

  el.querySelector('#forge-back').addEventListener('click', () => {
    Audio.play('click');
    Router.show(SCREENS.MENU);
  });

  el.addEventListener('screenenter', () => {
    GameState.screen = SCREENS.FORGE;
    const equipped = equippedId();
    if (equipped) selected.heroes = equipped;
    render();
  });
  el.addEventListener('screenleave', () => {
    cancelAnimationFrame(frame);
    frame = 0;
    clearPreview();
  });

  return el;
}
