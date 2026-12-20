'use strict';

/* Lightweight, transparent character stage. Reuses the game's vendored
   engine, KayKit GLBs and Toon materials; it does not boot the game world. */
window.CharacterPreview = (() => {
  const models = new URL('models/fantasy/', document.currentScript.src);
  const canvas = document.getElementById('heroCanvas');
  const host = document.getElementById('modelStage');
  const message = document.getElementById('modelMessage');
  const status = document.getElementById('modelStatus');
  const retry = document.getElementById('previewRetry');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const allowedModels = new Set([
    'Knight.glb', 'Barbarian.glb', 'Rogue.glb', 'Rogue_Hooded.glb', 'Mage.glb',
    'Skeleton_Minion.glb', 'Skeleton_Warrior.glb'
  ]);
  // Combat-ready showcase loops: aim the crossbow and raise the staff instead
  // of starting the ranged heroes in the authored arms-down idle.
  const SHOWCASE = {
    crossbow: { clip: '2H_Ranged_Shoot', from: 0.22, to: 0.62 },
    staff: { clip: 'Spellcast_Raise', from: 0.33, to: 0.67 }
  };
  const cache = new Map();
  let renderer, scene, camera, loader, active = null, selected = null;
  let requestVersion = 0, animationFrame = 0, previousTime = 0;
  let paused = false, contextLost = false, modelWidth = 2.2;

  function showStatus(text, failed = false) {
    status.textContent = text;
    message.hidden = false;
    retry.hidden = !failed;
    host.dataset.state = failed ? 'error' : 'loading';
    host.setAttribute('aria-busy', String(!failed));
    canvas.style.opacity = '0';
  }

  function initialize() {
    if (renderer) return;
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene();
    camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 30);
    camera.position.set(2.4, 2.25, 7);
    camera.lookAt(0, 1.25, 0);
    scene.add(new THREE.HemisphereLight(0xcbdcf3, 0x676052, 0.75));
    const sun = new THREE.DirectionalLight(0xffe4bc, 1.4);
    sun.position.set(-3, 6, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(512, 512);
    sun.shadow.camera.left = sun.shadow.camera.bottom = -4;
    sun.shadow.camera.right = sun.shadow.camera.top = 4;
    sun.shadow.camera.near = 0.1;
    sun.shadow.camera.far = 15;
    sun.shadow.bias = -0.001;
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x8caed9, 0.7);
    rim.position.set(3, 3, -4);
    scene.add(rim);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 20),
      new THREE.ShadowMaterial({ opacity: 0.3, depthWrite: false })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.015;
    floor.receiveShadow = true;
    scene.add(floor);
    loader = new THREE.GLTFLoader();
    resize();
  }

  function loadModel(name) {
    if (!allowedModels.has(name)) return Promise.reject(new Error('Unknown character model'));
    if (!cache.has(name)) {
      const promise = loader.loadAsync(new URL(name + '?v=1',models).href)
        .catch(error => { cache.delete(name); throw error; });
      cache.set(name, promise);
    }
    return cache.get(name);
  }

  function equip(root, weapon, donor) {
    if (weapon === 'sword' && !root.getObjectByName('1H_Sword')) {
      let slot;
      root.traverse(o => { if (/^handslot[._]?r$/i.test(o.name)) slot = o; });
      const sword = donor.scene.getObjectByName('1H_Sword');
      if (slot && sword) slot.add(sword.clone());
    }
    root.traverse(slot => {
      if (!/^handslot[._]?[lr]$/i.test(slot.name)) return;
      const name = /l$/i.test(slot.name)
        ? (weapon === 'sword' ? 'Badge_Shield'
          : weapon === 'dual-knives' ? 'Knife_Offhand' : null)
        : { sword: '1H_Sword', greatsword: '2H_Sword', greataxe: '2H_Axe',
            knife: 'Knife', 'dual-knives': 'Knife', crossbow: '2H_Crossbow', staff: '2H_Staff',
            wand: '1H_Wand' }[weapon];
      for (const child of [...slot.children]) {
        if (!child.isBone && child.name !== name) slot.remove(child);
      }
    });
  }

  function makeInstance(gltf, spec, donor) {
    const root = THREE.SkeletonUtils.clone(gltf.scene);
    equip(root, spec.weapon, donor);
    let uniformMap = null;
    if (spec.weapon === 'dual-knives') {
      root.traverse(o => {
        if (!uniformMap && o.isMesh && o.material.map)
          uniformMap = Toon.blackUniform(o.material.map);
      });
    }
    const bounds = new THREE.Box3().setFromObject(root);
    const height = Math.max(0.01, bounds.max.y - bounds.min.y);
    root.scale.setScalar(2.5 / height);
    const fitted = new THREE.Box3().setFromObject(root);
    const center = fitted.getCenter(new THREE.Vector3());
    root.position.set(-center.x, -fitted.min.y, -center.z);
    const materials = new Set();
    root.traverse(o => {
      if (!o.isMesh) return;
      const cloneMaterial = original => {
        const copy = original.clone();
        if (uniformMap && copy.map) copy.map = uniformMap;
        else if (spec.tint && copy.color) copy.color.multiply(new THREE.Color(spec.tint));
        materials.add(copy);
        const toon = Toon.toonMaterial(copy);
        materials.add(toon);
        return toon;
      };
      o.material = Array.isArray(o.material)
        ? o.material.map(cloneMaterial) : cloneMaterial(o.material);
      if (o.isSkinnedMesh) {
        for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
          material.skinning = true;
        }
      }
      o.castShadow = true;
    });
    Toon.heraldry(root);
    Toon.equipKnight(root);
    const portrait = dressHero(root, spec.look);
    if (spec.bag) Equipment.paint(root,spec);
    if (portrait) materials.add(portrait.material);
    const blade = root.getObjectByName('1H_Sword');
    if (blade) materials.add(blade.material);
    // Keep the same thin ink edge as the in-game hero.
    const outlines = Toon.addOutlines(root, 0.018);
    for (const shell of outlines) materials.add(shell.material);
    const mixer = new THREE.AnimationMixer(root);
    const idle = gltf.animations.find(clip => clip.name === 'Idle');
    const showcase = SHOWCASE[spec.weapon];
    const source = showcase && gltf.animations.find(clip => clip.name === showcase.clip);
    let loop = idle;
    if (source) {
      const fps = 30;
      const start = Math.round(source.duration * showcase.from * fps);
      const end = Math.round(source.duration * showcase.to * fps);
      loop = THREE.AnimationUtils.subclip(source, 'Showcase', start, end, fps);
    }
    if (loop) {
      const action = mixer.clipAction(loop);
      action.setLoop(THREE.LoopRepeat);
      action.play();
    }
    mixer.update(0.15);
    root.updateMatrixWorld(true);
    const skins = new Set();
    root.traverse(o => { if (o.isSkinnedMesh) skins.add(o.skeleton); });
    return {
      root, mixer, width: fitted.max.x - fitted.min.x,
      dispose() {
        portrait?.geometry.dispose();
        scene.remove(root);
        mixer.stopAllAction();
        mixer.uncacheRoot(root);
        materials.forEach(material => material.dispose());
        if (uniformMap) uniformMap.dispose();
        skins.forEach(skin => skin.dispose());
        // Geometry and textures belong to cached source assets, not instances.
      }
    };
  }

  function resize() {
    if (!renderer || !host.clientWidth || !host.clientHeight || contextLost) return;
    const width = host.clientWidth, height = host.clientHeight;
    const aspect = width / height;
    const verticalSpan = Math.max(3.25, (modelWidth + 0.4) / aspect);
    camera.left = -verticalSpan * aspect / 2;
    camera.right = verticalSpan * aspect / 2;
    camera.top = verticalSpan / 2;
    camera.bottom = -verticalSpan / 2;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);
  }

  function tick(time) {
    animationFrame = 0;
    if (paused || document.hidden || contextLost) return;
    const dt = previousTime ? Math.min((time - previousTime) / 1000, 0.05) : 0;
    previousTime = time;
    if (active && !reducedMotion.matches) active.mixer.update(dt);
    renderer.render(scene, camera);
    if (!reducedMotion.matches) animationFrame = requestAnimationFrame(tick);
  }

  function resume() {
    cancelAnimationFrame(animationFrame);
    previousTime = 0;
    if (renderer && !paused && !document.hidden && !contextLost) {
      animationFrame = requestAnimationFrame(tick);
    }
  }

  async function select(spec) {
    selected = spec;
    const version = ++requestVersion;
    showStatus('Loading ' + spec.name + '…');
    try {
      if (location.protocol === 'file:') {
        throw new Error('Serve the project with python -m http.server 8123, then open http://localhost:8123/character-select.html.');
      }
      initialize();
      const [gltf, donor] = await Promise.all([
        loadModel(spec.model), loadModel('Knight.glb')
      ]);
      if (version !== requestVersion) return false;
      const next = makeInstance(gltf, spec, donor);
      if (active) active.dispose();
      active = next;
      active.root.rotation.y = turn;
      scene.add(active.root);
      modelWidth = next.width;
      host.dataset.model = spec.model;
      host.dataset.state = 'ready';
      host.setAttribute('aria-busy', 'false');
      message.hidden = true;
      canvas.style.opacity = '1';
      if (!reducedMotion.matches) {
        canvas.animate([
          { opacity: 0, transform: 'translateY(5px)' },
          { opacity: 1, transform: 'translateY(0)' }
        ], { duration: 280, easing: 'cubic-bezier(.16,1,.3,1)' });
      }
      resize();
      resume();
      return true;
    } catch (error) {
      if (version !== requestVersion) return false;
      const detail = location.protocol === 'file:' ? error.message
        : 'Check that the local server and 3d/models/fantasy files are available, then retry.';
      showStatus('Unable to load the character. ' + detail, true);
      return false;
    }
  }

  let dragX, turn = 0;
  canvas.addEventListener('pointerdown', e => { dragX = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (dragX === undefined || !active || !canvas.hasPointerCapture(e.pointerId)) return;
    turn += (e.clientX - dragX) * .022;
    dragX = e.clientX;
    active.root.rotation.y = turn;
    resize();
  });
  canvas.addEventListener('lostpointercapture', () => { dragX = undefined; });
  function zoom(step) {
    if (!camera) return;
    camera.zoom = Math.max(.75, Math.min(1.8, camera.zoom + step));
    camera.position.y = 2.25 + (camera.zoom - 1) * .72;
    resize();
  }
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(-Math.sign(e.deltaY) * .15); }, {passive:false});
  retry.addEventListener('click', () => { if (selected) select(selected); });
  new ResizeObserver(resize).observe(host);
  document.addEventListener('visibilitychange', resume);
  reducedMotion.addEventListener('change', resume);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    contextLost = true;
    cancelAnimationFrame(animationFrame);
    showStatus('The 3D preview was interrupted. Waiting for graphics to recover…');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    if (selected) select(selected);
  });
  return {
    select, zoom,
    setPaused(value) { paused = !!value; resume(); },
    get model() { return active; },
    get renderer() { return renderer; },
    get camera() { return camera; },
    get scene() { return scene; }
  };
})();
