'use strict';
/* Battlefield chooser: one live 3D map preview at a time plus unlock details. */
(() => {
  const $ = id => document.getElementById(id);
  const MAPS = window.GameMaps.MAPS;
  const Progress = window.GameProgress;
  const Sim = window.GameSim;
  const ARENA_R = 76;

  const readChoice = () => { try { return sessionStorage.getItem('dk3_campaign_map'); } catch (e) { return null; } };
  const progressNow = () => Progress.read();
  const initialProgress = progressNow();
  const stored = readChoice();
  const firstOpen = MAPS.find(map => Progress.isUnlocked(initialProgress, map.id)) || MAPS[0];
  let selectedId = MAPS.some(map => map.id === stored) ? stored : firstOpen.id;

  const mulberry32 = seed => {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /* ---------------- renderer ---------------- */
  const canvas = $('mapCanvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  Toon.init();

  const scene = new THREE.Scene();
  const sky = DragonFactory.makeSkyTexture();
  scene.background = sky;
  scene.fog = new THREE.Fog(0xb99a85, 44, 130);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 260);
  const hemi = new THREE.HemisphereLight(0xc6e0fa, 0x575042, 0.55);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffddab, 1.3);
  sun.position.set(28, 42, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -40; sun.shadow.camera.right = 40;
  sun.shadow.camera.top = 40; sun.shadow.camera.bottom = -40;
  sun.shadow.camera.near = 5; sun.shadow.camera.far = 140;
  scene.add(sun);
  scene.add(sun.target);

  function resize() {
    const width = canvas.clientWidth || 360;
    const height = canvas.clientHeight || 220;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  let currentMap = null, angle = 0.7, time = 0;
  const clock = new THREE.Clock();
  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;
    angle += dt * 0.07;
    camera.position.set(Math.sin(angle) * 60, 32 + Math.sin(angle * 0.6) * 4, Math.cos(angle) * 60);
    camera.lookAt(0, 2, 0);
    if (currentMap && currentMap.update) currentMap.update(time, 0, 0);
    renderer.render(scene, camera);
  }
  frame();

  function applyPalette(palette) {
    if (!palette) return;
    scene.background = palette.edgeWeather ? new THREE.Color(palette.fog) : sky;
    scene.fog.color.setHex(palette.fog);
    scene.fog.near = palette.fogNear;
    scene.fog.far = palette.fogFar;
    hemi.color.setHex(palette.hemiSky);
    hemi.groundColor.setHex(palette.hemiGround);
    hemi.intensity = palette.hemiI * 0.8;
    sun.color.setHex(palette.sun);
    sun.intensity = palette.sunI * 1.15;
    renderer.toneMappingExposure = palette.exposure;
  }

  /* ---------------- map preview ---------------- */
  const assetsReady = window.GameMapAssets
    ? window.GameMapAssets.preload().catch(() => null) : Promise.resolve(null);
  let buildToken = 0;

  function showMap(id) {
    const map = MAPS.find(item => item.id === id) || MAPS[0];
    selectedId = map.id;
    renderStageList();
    renderDetails(map);
    const token = ++buildToken;
    $('previewStatus').classList.remove('hidden');
    $('previewStatus').textContent = 'Summoning ' + map.name + '…';
    assetsReady.then(() => {
      if (token !== buildToken) return;
      // Let the status paint before the (heavy) synchronous map build.
      setTimeout(() => {
        if (token !== buildToken) return;
        try {
          if (currentMap) { GameMaps.dispose(currentMap, scene); currentMap = null; }
          currentMap = GameMaps.build(scene, map.id, ARENA_R, mulberry32(0xc0ffee));
          applyPalette(currentMap.palette);
          canvas.classList.toggle('locked', !Progress.isUnlocked(progressNow(), map.id));
          canvas.setAttribute('aria-label', '3D preview of ' + map.name);
          $('previewStatus').classList.add('hidden');
        } catch (error) {
          console.error(error);
          $('previewStatus').textContent = 'The 3D preview could not start on this device.';
        }
      }, 30);
    });
  }

  /* ---------------- details and lock state ---------------- */
  const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1);
  function renderDetails(map) {
    const progress = progressNow();
    const unlocked = Progress.isUnlocked(progress, map.id);
    const stageIndex = Progress.STAGES.findIndex(stage => stage.id === map.id);
    const stage = Progress.STAGES[stageIndex];
    const previous = stageIndex > 0 ? Progress.STAGES[stageIndex - 1] : null;
    const choose = $('chooseBtn');
    choose.disabled = !unlocked;
    choose.textContent = unlocked ? 'Choose ' + map.name : map.name + ' is locked';

    const notice = $('lockNotice');
    notice.classList.toggle('hidden', unlocked);
    if (!unlocked) {
      const reasons = [];
      if (previous && !progress.cleared.includes(previous.id)) reasons.push('clear all 10 waves of ' + previous.name);
      if (progress.coins < stage.coins) reasons.push('bank ' + (stage.coins - progress.coins) + ' more gold (' + progress.coins + ' / ' + stage.coins + ')');
      notice.textContent = 'Locked. To open ' + map.name + ': ' + reasons.join(' and ') + '.';
    }

    $('mapName').textContent = map.name;
    $('mapBlurb').textContent = map.blurb;
    const enemyNames = map.enemies.map(type => (Sim.ENEMY_STATS[type] || {}).name || type);
    const dragon = (Sim.ENEMY_STATS[map.boss] || {}).name || map.boss;
    const rows = [
      ['Terrain', capitalize(map.kind)],
      ['Weather', map.edgeWeather === 'sandstorm' ? 'Sandstorm'
        : map.edgeWeather === 'blizzard' ? 'Blizzard' : 'Clear skies'],
      ['Enemies', enemyNames.join(', ')],
      ['Dragon', dragon],
      ['Buildings', String(map.buildings || 0)],
      ['Trees', String(map.trees || 0)],
      ['Grass tufts', String(map.extraGrass || 0)],
      ['Streets', map.roads === false ? 'None' : String((map.lanes || []).length)],
      ['Walls', map.wallHeight ? map.wallHeight + ' m' : 'Low'],
      ['Unlock cost', String(stage.coins) + ' gold'],
    ];
    $('mapDetails').replaceChildren(...rows.flatMap(([label, value]) => {
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.textContent = value;
      return [dt, dd];
    }));
  }

  function renderStageList() {
    const progress = progressNow();
    $('stageList').replaceChildren(...MAPS.map(map => {
      const unlocked = Progress.isUnlocked(progress, map.id);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'stage' + (unlocked ? '' : ' locked');
      button.setAttribute('aria-pressed', String(map.id === selectedId));
      const swatch = document.createElement('span');
      swatch.className = 'swatch';
      swatch.style.background = map.swatch;
      const copy = document.createElement('span');
      copy.className = 'copy';
      const name = document.createElement('strong');
      name.textContent = map.name;
      const status = document.createElement('small');
      status.textContent = unlocked ? 'Open' : 'Locked · ' + (Progress.STAGES.find(stage => stage.id === map.id) || {}).coins + ' gold';
      copy.append(name, status);
      button.append(swatch, copy);
      button.onclick = () => showMap(map.id);
      return button;
    }));
  }

  /* ---------------- actions ---------------- */
  $('chooseBtn').onclick = () => {
    if (!Progress.isUnlocked(progressNow(), selectedId)) return;
    try { sessionStorage.setItem('dk3_campaign_map', selectedId); } catch (e) { /* storage denied */ }
    location.assign('../character-select.html');
  };
  $('backBtn').onclick = () => {
    if (history.length > 1) history.back();
    else location.assign('../character-select.html');
  };
  addEventListener('keydown', event => { if (event.key === 'Escape') $('backBtn').click(); });

  showMap(selectedId);
})();
