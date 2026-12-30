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
  const attacks = {
    Knight:'1H_Melee_Attack_Slice_Horizontal', Reaver:'2H_Melee_Attack_Chop',
    Rogue:'Dualwield_Melee_Attack_Slice', Archer:'2H_Ranged_Shoot', Mage:'Spellcast_Shoot'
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
    const fill=new THREE.DirectionalLight(0xffcf86,.36);
    fill.position.set(-2,.7,-3);
    scene.add(fill);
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
    const hands=[];
    root.traverse(o=>{if(/^handslot[._]?[lr]$/i.test(o.name))hands.push(o);});
    const rightName={sword:'1H_Sword',greatsword:'2H_Sword',greataxe:'2H_Axe',knife:'Knife',
      'dual-knives':'Knife',crossbow:'2H_Crossbow',staff:'2H_Staff',wand:'1H_Wand'}[weapon];
    for(const slot of hands){
      const left=/l$/i.test(slot.name);
      const name=left?(weapon==='sword'?'Badge_Shield':weapon==='dual-knives'?'Knife_Offhand':null):rightName;
      let chosen=name&&slot.children.find(o=>o.name===name);
      if(name&&!chosen){
        const source=donor.scene.getObjectByName(name);
        if(source){chosen=source.clone(true);slot.add(chosen);}
      }
      for(const child of [...slot.children])if(!child.isBone&&child!==chosen)slot.remove(child);
    }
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
    // Frame the wearer rather than the weapon, cloak or hidden helmet.
    const inspecting=!!host.closest('.arm-frame');
    function bodyBounds(){
      const box=new THREE.Box3();
      if(inspecting)root.traverse(o=>{
        if(o.isMesh&&/_(Body|Head|Head_Hooded|LegLeft|LegRight)$/.test(o.name))
          box.union(new THREE.Box3().setFromObject(o));
      });
      return box.isEmpty()?box.setFromObject(root):box;
    }
    const bounds = bodyBounds();
    const height = Math.max(0.01, bounds.max.y - bounds.min.y);
    root.scale.setScalar(2.5 / height);
    root.updateMatrixWorld(true);
    const fitted = bodyBounds();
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
    if (idle) {
      const action = mixer.clipAction(idle);
      action.setLoop(THREE.LoopRepeat);
      action.play();
      const strike = spec.attackPreview && gltf.animations.find(c => c.name === attacks[spec.className]);
      if (strike && !reducedMotion.matches) {
        const attack = mixer.clipAction(strike);
        attack.setLoop(THREE.LoopOnce, 1);
        attack.clampWhenFinished = true;
        attack.play();
        action.stop();
        mixer.addEventListener('finished', () => {
          action.reset().play().crossFadeFrom(attack, .16, false);
        });
      }
    }
    mixer.update(spec.attackPreview ? 0 : 0.15);
    root.updateMatrixWorld(true);
    const skins = new Set();
    root.traverse(o => { if (o.isSkinnedMesh) skins.add(o.skeleton); });
    return {
      root, mixer, width: inspecting?3.65:fitted.max.x - fitted.min.x,
      dispose() {
        window.KnightGear?.release(root);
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
    const inspect=host.closest('.arm-frame');
    camera.position.set(2.4,inspect?2.25:2.25+(camera.zoom-1)*.72,7);
    camera.lookAt(0,1.25,0);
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
    window.WorldVisuals?.preview(time*.001,reducedMotion.matches);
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

  // Draw one option at a time using the stage context and cached class assets.
  async function colorTiles(spec, key, row) {
    initialize();
    const [model, donor] = await Promise.all([loadModel(spec.model),loadModel('Knight.glb')]);
    const studio = new THREE.Scene();
    for (const light of scene.children.filter(o=>o.isLight)) {
      const copy=light.clone();
      copy.castShadow=false;
      studio.add(copy);
    }
    const lens=new THREE.OrthographicCamera(-1,1,1,-1,.01,20);
    for(const [index,button] of [...row.querySelectorAll('button')].entries()){
      await new Promise(requestAnimationFrame);
      if(!row.isConnected || contextLost)return;
      const look={...spec.look,[key]:index};
      if(key==='hair'&&!look.style)look.style=1;
      const hero=makeInstance(model,{...spec,look},donor);
      const viewport=renderer.getViewport(new THREE.Vector4());
      try{
        studio.add(hero.root);
        const head=hero.root.getObjectByName('WarbandPortrait');
        const center=new THREE.Vector3(0,1.25,0);
        lens.zoom=.69;
        if(head && key!=='armor'){
          head.geometry.computeBoundingBox();
          const bounds=head.geometry.boundingBox.clone().applyMatrix4(head.matrixWorld);
          bounds.getCenter(center);
          const size=bounds.getSize(new THREE.Vector3());
          center.y-=size.y*.12;
          lens.zoom=1.48/Math.max(size.x,size.y);
        }
        lens.position.copy(center).add(new THREE.Vector3(2.4,1,7));
        lens.lookAt(center);lens.updateProjectionMatrix();
        const side=Math.min(canvas.width,canvas.height,180);
        renderer.setViewport(0,0,side/renderer.getPixelRatio(),side/renderer.getPixelRatio());
        renderer.render(studio,lens);
        const tile=document.createElement('canvas');
        tile.width=tile.height=144;
        tile.setAttribute('aria-hidden','true');
        tile.getContext('2d').drawImage(canvas,0,canvas.height-side,side,side,0,0,144,144);
        button.prepend(tile);
      }finally{
        renderer.setViewport(viewport);
        studio.remove(hero.root);
        hero.dispose();
        renderer.render(scene,camera);
      }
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
      if(host.closest('.arm-frame'))camera.zoom=1;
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
    select, zoom, colorTiles,
    setPaused(value) { paused = !!value; resume(); },
    get model() { return active; },
    get renderer() { return renderer; },
    get camera() { return camera; },
    get scene() { return scene; }
  };
})();
