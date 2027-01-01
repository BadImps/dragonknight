'use strict';
/* Endgame systems: Codex (bestiary + set collection), Heroic map modifiers,
   active set-bonus HUD callout and the Capital training dummy with live DPS.
   Runs after game.js globals exist; every hook in game.js is optional-chained. */
window.Endgame = (() => {
  const CODEX_KEY = 'dk3_codex', HEROIC_KEY = 'dk3_heroic';
  const read = (k, d) => { try { return { ...d, ...(JSON.parse(localStorage.getItem(k)) || {}) }; } catch { return { ...d }; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const codex = read(CODEX_KEY, { kills: {}, sets: {} });
  const heroic = read(HEROIC_KEY, { active: [] });
  if (!Array.isArray(heroic.active)) heroic.active = [];

  const MODS = {
    frenzied: { name: 'Frenzied Waves', desc: 'Enemies move 18% faster.' },
    vampiric: { name: 'Vampiric Elites', desc: 'Elites gain +60% health and +30% damage.' },
    double: { name: 'Double Miniboss', desc: 'A second miniboss joins wave 5.' },
  };

  const mapCleared = () => {
    try { return GameProgress.read().cleared.includes(selectedMap); } catch { return false; }
  };
  const live = () => !state.town && state.mode === 'campaign' && mapCleared();
  const mods = () => (live() ? heroic.active.filter(id => MODS[id]) : []);

  /* ---------- Codex ---------- */
  function codexRank() {
    const kinds = Object.keys(codex.kills).length;
    const sets = Object.values(codex.sets).filter(s => s && s.length >= 5).length;
    return Math.min(10, Math.floor((kinds + sets * 3) / 3));
  }

  /* ---------- Gameplay hooks ---------- */
  function onSpawn(e) {
    const m = mods();
    if (!m.length || e.dummy) return;
    if (m.includes('frenzied')) e.speed *= 1.18;
    if (m.includes('vampiric') && e.elite) {
      e.hp *= 1.6; e.maxHp = e.hp; e.damage *= 1.3;
    }
  }
  function onWave(w) {
    if (w !== 5 || !mods().includes('double')) return;
    const type = (state.spawnQueue || []).find(t => typeof t === 'string' && ENEMY_TYPES[t]?.miniboss);
    if (type) state.spawnQueue.push(type);
  }
  function onKill(e) {
    if (e.dummy) return;
    codex.kills[e.type] = (codex.kills[e.type] || 0) + 1;
    write(CODEX_KEY, codex);
    const n = mods().length;
    const rank = codexRank();
    const bonus = n * 0.2 + rank * 0.01;
    if (bonus > 0) {
      awardRunGold(Math.max(1, Math.round((e.gold || 1) * 0.45 * bonus)));
      gainXP(Math.max(1, Math.round((e.xp || 1) * 0.6 * n * 0.2)));
    }
  }
  function bonusDrop(e) {
    const n = mods().length;
    return n > 0 && (e.elite || e.boss || e.miniboss) && Math.random() < 0.2 * n;
  }
  function onDrop(item) {
    if (!item?.setId) return;
    const list = (codex.sets[item.setId] = codex.sets[item.setId] || []);
    const key = item.slot;
    if (!list.includes(key)) { list.push(key); write(CODEX_KEY, codex); }
  }

  /* ---------- Training dummy + DPS ---------- */
  const hits = []; // {t, dmg}
  const dps = { total: 0, peak: 0, max: 0, start: 0 };
  function onHit(e, dmg) {
    if (!e.dummy) return;
    const now = performance.now() / 1000;
    if (!dps.start || now - (hits[hits.length - 1]?.t ?? now) > 8) { dps.total = 0; dps.peak = 0; dps.max = 0; dps.start = now; hits.length = 0; }
    hits.push({ t: now, dmg });
    dps.total += dmg; dps.max = Math.max(dps.max, dmg);
    e.wobble = 0.35;
  }
  function makeDummy(x, z) {
    const g = new THREE.Group();
    const wood = new THREE.MeshLambertMaterial({ color: 0x8a5a33 });
    const straw = new THREE.MeshLambertMaterial({ color: 0xe0c070 });
    const red = new THREE.MeshBasicMaterial({ color: 0xd33a2c });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.12, .16, 2.2, 8), wood); post.position.y = 1.1;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.3, .14, .14), wood); bar.position.y = 1.7;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(.42, .5, 1, 12), straw); body.position.y = 1.35;
    const head = new THREE.Mesh(new THREE.SphereGeometry(.32, 12, 10), straw); head.position.y = 2.15;
    const ring = new THREE.Mesh(new THREE.RingGeometry(.18, .32, 20), red); ring.position.set(0, 1.4, .51);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.6, .7, .12, 12), wood); base.position.y = .06;
    g.add(post, bar, body, head, ring, base);
    g.position.set(x, combatGround(x, z), z);
    scene.add(g);
    return {
      type: 'dummy', dummy: true, name: 'Training Dummy', x, z, r: .9,
      hp: 1e9, maxHp: 1e9, speed: 0, damage: 0, xp: 0, gold: 0, boss: false,
      dead: false, kbX: 0, kbZ: 0, hitFlash: 0, stagger: 0, staggered: 0, staggerMax: 0,
      mesh: g, rig: { dispose() {} }, wobble: 0,
    };
  }
  function ensureDummy() {
    if (!(state.town && currentMap?.capital && state.screen === 'play')) return;
    if (enemies.some(e => e.dummy && !e.dead)) return;
    const nav = currentMap.navigation;
    const offsets = [[5, 0], [-5, 0], [0, -5], [0, 5], [7, 3], [-7, 3], [4, -6]];
    for (const [dx, dz] of offsets) {
      const x = player.x + dx, z = player.z + dz;
      if (!nav.reachable || nav.reachable(x, z)) { enemies.push(makeDummy(x, z)); return; }
    }
  }
  function tickDummy(e, dt) {
    e.hp = e.maxHp; e.kbX = e.kbZ = 0; e.hitFlash = 0; e.stagger = 0;
    e.wobble = Math.max(0, e.wobble - dt);
    e.mesh.rotation.z = Math.sin(state.time * 40) * e.wobble * .25;
    e.mesh.rotation.y = Math.atan2(player.x - e.x, player.z - e.z);
  }

  /* ---------- HUD ---------- */
  const css = document.createElement('style');
  css.textContent = `
    #dpsMeter{position:fixed;right:max(12px,env(safe-area-inset-right));top:max(132px,calc(env(safe-area-inset-top) + 120px));z-index:5;min-width:132px;padding:8px 10px;border:1px solid #d5a96a;border-radius:12px;background:#291d30ec;color:#ffe3a9;font:12px system-ui;pointer-events:none}
    #dpsMeter b{display:block;font:bold 20px Georgia;color:#fff1c7}
    #dpsMeter[hidden],#setChip[hidden]{display:none}
    #setChip{position:fixed;left:max(12px,env(safe-area-inset-left));top:max(108px,calc(env(safe-area-inset-top) + 96px));z-index:4;display:flex;flex-direction:column;gap:3px;pointer-events:none}
    #setChip span{padding:3px 9px;border-radius:999px;background:#1d1626e6;border:1px solid var(--c,#ffd36a);color:var(--c,#ffd36a);font:bold 11px system-ui}
    #codexDlg{margin:auto;padding:16px;box-sizing:border-box;width:min(560px,96vw);max-height:90dvh;overflow:auto;background:linear-gradient(145deg,#412e46,#191326);border:1px solid #d5a96a;border-radius:18px;color:#ffe6b6;font:14px system-ui}
    #codexDlg::backdrop{background:#100b1ca1}
    #codexDlg h2{margin:0 0 8px;font:bold 21px Georgia}
    #codexDlg .tabs{display:flex;gap:6px;margin:8px 0}
    #codexDlg button{border:1px solid #b88857;background:#312038;color:#ffe2b0;border-radius:10px;padding:7px 11px;font:bold 13px system-ui;cursor:pointer}
    #codexDlg button.on{background:#7a4f2a;border-color:#ffd36a}
    #codexDlg .row{display:flex;justify-content:space-between;gap:8px;padding:6px 2px;border-bottom:1px solid #ffffff14}
    #codexDlg .dim{color:#a89a82}
    #codexDlg .mod{display:block;padding:8px;margin:6px 0;border:1px solid #b88857;border-radius:10px}
    #codexDlg .mod small{display:block;color:#cdb893}
  `;
  document.head.append(css);

  const meter = document.createElement('div');
  meter.id = 'dpsMeter'; meter.hidden = true;
  document.body.append(meter);
  const chip = document.createElement('div');
  chip.id = 'setChip'; chip.hidden = true;
  document.body.append(chip);
  let chipKey = '', chipAt = 0;

  function refreshChip() {
    const hero = state.hero;
    let sets = [];
    try { sets = hero && window.GearDB ? GearDB.evaluateSetBonuses(hero) : []; } catch {}
    const key = sets.map(s => s.setId + s.count).join('|');
    if (key === chipKey) return;
    chipKey = key;
    chip.replaceChildren();
    for (const s of sets) {
      const el = document.createElement('span');
      el.style.setProperty('--c', s.color || '#ffd36a');
      el.textContent = `${s.name} \u00b7 ${s.count}pc`;
      chip.append(el);
    }
    chip.hidden = !sets.length;
  }

  function tick(dt) {
    const playing = state.screen === 'play' && document.body.classList.contains('inGame');
    const now = performance.now() / 1000;
    if (playing && now - chipAt > 1.5) { chipAt = now; refreshChip(); }
    if (!playing && !chip.hidden) { chip.hidden = true; chipKey = ''; }
    ensureDummy();
    const nearDummy = playing && state.town && currentMap?.capital &&
      enemies.some(e => e.dummy && !e.dead && Math.hypot(e.x - player.x, e.z - player.z) <= 12);
    const show = !!nearDummy;
    meter.hidden = !show;
    if (!show) return;
    while (hits.length && now - hits[0].t > 5) hits.shift();
    const window5 = hits.reduce((a, h) => a + h.dmg, 0) / 5;
    dps.peak = Math.max(dps.peak, window5);
    meter.innerHTML = `Training Dummy<b>${Math.round(window5).toLocaleString()} DPS</b>Peak ${Math.round(dps.peak).toLocaleString()} \u00b7 Best hit ${Math.round(dps.max).toLocaleString()}<br>Total ${Math.round(dps.total).toLocaleString()}`;
  }

  /* ---------- Codex dialog ---------- */
  let dlg, tab = 'bestiary';
  function openCodex() {
    if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'codexDlg'; document.body.append(dlg); }
    render();
    if (!dlg.open) dlg.showModal();
  }
  function render() {
    const rank = codexRank();
    const tabs = ['bestiary', 'sets', 'heroic'].map(t => `<button data-t="${t}" class="${t === tab ? 'on' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('');
    let body = '';
    if (tab === 'bestiary') {
      const rows = [...Object.entries(ENEMY_TYPES), ...Object.entries(DRAGON_TYPES)];
      body = rows.map(([id, t]) => {
        const n = codex.kills[id] || 0;
        return `<div class="row"><span class="${n ? '' : 'dim'}">${n ? t.name : '???'}${t.miniboss ? ' \u00b7 Miniboss' : ''}</span><span>${n ? n.toLocaleString() + ' slain' : 'Undiscovered'}</span></div>`;
      }).join('');
    } else if (tab === 'sets') {
      const activeHero = state.hero || window.Warband?.selected?.();
      const sets = (window.GearDB && GearDB.sets[activeHero?.loadout]) || [];
      body = sets.length ? sets.map(s => {
        const found = (codex.sets[s.id] || []).length;
        return `<div class="row"><span style="color:${s.color || '#ffd36a'}">${s.name}</span><span>${found}/5 pieces${found >= 5 ? ' \u2713' : ''}</span></div>`;
      }).join('') : '<p class="dim">Choose a hero to see their set collection.</p>';
    } else {
      const ok = mapCleared();
      body = ok ? '' : `<p class="dim">Clear the selected map once to unlock Heroic modifiers for it.</p>`;
      body += Object.entries(MODS).map(([id, m]) => `<label class="mod"><input type="checkbox" data-m="${id}" ${heroic.active.includes(id) ? 'checked' : ''} ${ok ? '' : 'disabled'}> <b>${m.name}</b><small>${m.desc}</small></label>`).join('');
      body += `<p class="dim">Each active modifier: +20% gold and XP and +20% bonus elite/boss gear chance.</p>`;
    }
    dlg.innerHTML = `<h2>Codex</h2><div class="dim">Codex rank ${rank}/10 \u00b7 +${rank}% gold</div><div class="tabs">${tabs}<button data-x="1" style="margin-left:auto">Close</button></div>${body}`;
    dlg.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; render(); });
    dlg.querySelector('[data-x]').onclick = () => dlg.close();
    dlg.querySelectorAll('[data-m]').forEach(c => c.onchange = () => {
      heroic.active = Object.keys(MODS).filter(id => dlg.querySelector(`[data-m="${id}"]`)?.checked);
      write(HEROIC_KEY, heroic);
    });
  }

  function mountButtons() {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = 'Codex';
    b.onclick = () => openCodex();
    try { Hometown.bar.append(b); } catch {}
    const pause = document.getElementById('pauseActions');
    if (pause) {
      const p = document.createElement('button');
      p.type = 'button'; p.textContent = 'Codex & Heroic'; p.className = 'btn ghost wide';
      p.onclick = () => openCodex();
      pause.insertBefore(p, document.getElementById('returnMenuBtn'));
    }
  }
  mountButtons();

  return { onSpawn, onWave, onKill, onDrop, onHit, bonusDrop, tick, tickDummy, openCodex, mods };
})();
