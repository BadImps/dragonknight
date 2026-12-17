'use strict';
/* ============================================================
   Online co-op client: lobby, input, snapshot interpolation and
   the 3D arena. The server is authoritative; this file only
   renders its snapshots and sends input intents.
   ============================================================ */
(() => {
  const $ = id => document.getElementById(id);
  const Sim = window.GameSim;
  const Buffer = window.NetBuffer;
  const CoopClient = window.CoopClient;

  const ui = {
    lobby: $('lobby'), joinPanel: $('joinPanel'), roomPanel: $('roomPanel'),
    serverUrl: $('serverUrl'), playerName: $('playerName'), roomCode: $('roomCode'),
    joinBtn: $('joinBtn'), lobbyStatus: $('lobbyStatus'), roomCodeLabel: $('roomCodeLabel'),
    mapSelect: $('mapSelect'), difficultySelect: $('difficultySelect'), modeSelect: $('modeSelect'),
    chat: $('chat'), chatLog: $('chatLog'), chatForm: $('chatForm'), chatInput: $('chatInput'), hubLeave: $('hubLeave'),
    lobbyPlayers: $('lobbyPlayers'), readyBtn: $('readyBtn'), startBtn: $('startBtn'),
    leaveBtn: $('leaveBtn'), backBtn: $('backBtn'),
    hud: $('hud'), playerHud: $('playerHud'), waveText: $('waveText'), goldText: $('goldText'),
    bossWrap: $('bossWrap'), bossName: $('bossName'), bossFill: $('bossFill'),
    banner: $('banner'), labels: $('labels'), touch: $('touch'),
    joy: $('joy'), nub: $('nub'), btnAttack: $('btnAttack'), btnPotion: $('btnPotion'),
    potionCount: $('potionCount'), end: $('end'), endBtn: $('endBtn'),
    toast: $('toast'), loading: $('loading'),
  };

  /* ---------------- storage & small helpers ---------------- */
  const read = key => { try { return localStorage.getItem(key); } catch (e) { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch (e) {} };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const mulberry32 = seed => {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  let toastTimer = 0;
  function showToast(message) {
    ui.toast.textContent = message;
    ui.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 3000);
  }
  function setStatus(message, bad) {
    ui.lobbyStatus.textContent = message || '';
    ui.lobbyStatus.classList.toggle('bad', !!bad);
  }

  /* ---------------- lobby ---------------- */
  function defaultServerUrl() {
    const saved = read('dk3_server_url');
    if (saved) return saved;
    const host = location.hostname;
    if (host === 'appassets.androidplatform.net') return 'ws://10.0.2.2:8787/ws';
    if (host && host !== 'localhost' && host !== '127.0.0.1') return 'ws://' + host + ':8787/ws';
    return 'ws://127.0.0.1:8787/ws';
  }
  ui.serverUrl.value = defaultServerUrl();
  ui.playerName.value = read('dk3_player_name') || 'Knight';
  for (const map of GameMaps.MAPS) {
    const option = document.createElement('option');
    option.value = map.id;
    option.textContent = map.name;
    ui.mapSelect.append(option);
  }

  let client = null;
  let buffer = null;
  let inMatch = false, ended = false, lastWave = 0, bannerUntil = 0, matchMode = 'coop';
  let inputTimer = 0, sequence = 0;
  const nearbyBridge = window.DragonknightNative;
  let nearbyTimer = 0;
  const nearbyButtons = new Map();
  const probes = new Map();

  function browseRooms(url, output, nearby) {
    probes.get(output)?.();
    output.textContent = 'Looking for rooms…';
    const probe = CoopClient.createClient({ url });
    const timer = setTimeout(() => finish('Room list unavailable.'), 4500);
    function finish(status) {
      if (probes.get(output) !== finish) return;
      clearTimeout(timer);
      probes.delete(output);
      probe.close();
      output.textContent = status || '';
    }
    probes.set(output, finish);
    probe.on('rooms', message => {
      const rooms = Array.isArray(message.rooms) ? message.rooms.slice(0, 24) : [];
      finish(rooms.length ? '' : 'No open rooms listed.');
      for (const room of rooms) {
        if (!room || !/^[A-Z0-9]{4}$/.test(room.room)) continue;
        const map = GameMaps.MAPS.find(m => m.id === room.mapId);
        if (!map) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn wide room-option';
        button.textContent = `${map.name} · ${room.mode === 'hub' ? 'Social hub' : 'Co-op arena'} · ${room.count}/${room.capacity}`;
        const detail = document.createElement('small');
        detail.textContent = `Join ${room.room} · ${room.difficulty}`;
        button.append(detail);
        button.onclick = () => joinRoom(nearby ? url : null, room.room);
        output.append(button);
      }
    });
    probe.on('error', () => finish('Room list unavailable.'));
    probe.connect().then(() => probe.rooms()).catch(() => finish('Cannot reach this server.'));
  }
  $('browseBtn').onclick = () => browseRooms(ui.serverUrl.value.trim(), $('manualResults'), false);
  ui.serverUrl.oninput = () => {
    probes.get($('manualResults'))?.();
    $('manualResults').replaceChildren();
  };

  function stopNearbyScan(cancelProbes = true) {
    clearInterval(nearbyTimer);
    if (cancelProbes) for (const finish of probes.values()) finish();
    nearbyTimer = 0;
    if (nearbyBridge?.stopNearbyGames) nearbyBridge.stopNearbyGames();
  }

  function scanNearby() {
    stopNearbyScan();
    nearbyBridge.scanNearbyGames();
    nearbyButtons.clear();
    $('nearbyList').replaceChildren();
    $('nearbyStatus').textContent = 'Looking for Dragonknight servers on your Wi-Fi…';
    $('nearbyRefresh').disabled = true;
    const deadline = performance.now() + 8500;
    nearbyTimer = setInterval(() => {
      const games = JSON.parse(nearbyBridge.nearbyGames());
      const seen = new Set();
      for (const { name, url } of games) {
        seen.add(url);
        if (nearbyButtons.has(url)) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn primary wide';
        button.textContent = `${name} · Join / Create`;
        button.onclick = () => joinRoom(url);
        const results = document.createElement('div');
        results.className = 'room-results hint';
        $('nearbyList').append(button, results);
        browseRooms(url, results, true);
        nearbyButtons.set(url, button);
      }
      for (const [url, button] of nearbyButtons) {
        if (!seen.has(url)) {
          const results = button.nextElementSibling;
          probes.get(results)?.();
          results.remove(); button.remove(); nearbyButtons.delete(url);
        }
      }
      const finished = performance.now() >= deadline;
      if (seen.size) $('nearbyStatus').textContent = 'Choose a nearby room or tap a server to use a code or create a room.';
      if (finished) {
        stopNearbyScan(false);
        $('nearbyRefresh').disabled = false;
        if (!seen.size) $('nearbyStatus').textContent = 'No servers found. Check that your PC server is running on the same Wi-Fi.';
      }
    }, 400);
  }

  if (nearbyBridge?.scanNearbyGames) {
    $('nearby').classList.remove('hidden');
    $('manualServer').open = false;
    $('nearbyRefresh').onclick = scanNearby;
    addEventListener('pagehide', stopNearbyScan);
    addEventListener('pageshow', () => {
      if (!ui.joinPanel.classList.contains('hidden')) scanNearby();
    });
  }

  function wireClient(c) {
    c.on('open', () => setStatus('Connected'));
    c.on('joined', message => {
      stopNearbyScan();
      ui.joinPanel.classList.add('hidden');
      if (!inMatch) ui.roomPanel.classList.remove('hidden');
      ui.roomCodeLabel.textContent = 'ROOM ' + message.room;
      ui.joinBtn.disabled = false;
      setStatus('');
    });
    c.on('lobby', message => renderLobby(message));
    c.on('started', message => beginMatch(message));
    c.on('snap', message => { if (buffer) buffer.push(message); });
    c.on('chat', message => addChat(message));
    c.on('portal', renderPortal);
    c.on('error', message => {
      if ($('portal').open) $('partyHint').textContent = message.message;
      else if (inMatch) showToast(message.message);
      else setStatus(message.message, true);
      ui.joinBtn.disabled = false;
    });
    c.on('reconnecting', () => {
      resetControls();
      $('portal').close();
      $('connection').textContent = 'Reconnecting… Your spot is held for 30 seconds.';
      $('connection').classList.remove('hidden');
    });
    c.on('close', () => {
      if (ended) return;
      $('connection').classList.add('hidden');
      if (inMatch) {
        ui.touch.classList.add('hidden');
        ui.chat.classList.add('hidden');
        $('portal').close();
        ui.end.classList.remove('hidden');
        ui.end.querySelector('h1').textContent = 'Disconnected';
        $('victoryStats').textContent = 'Could not rejoin. Check your Wi-Fi and try again.';
        clearInterval(inputTimer);
        ended = true;
      } else {
        ui.leaveBtn.click();
        setStatus('Disconnected from the server', true);
      }
    });
  }

  function renderLobby(message) {
    ui.lobbyPlayers.replaceChildren(...message.players.map(player => {
      const item = document.createElement('li');
      item.textContent = player.name
        + (player.id === message.hostId ? ' · host' : '')
        + (player.ready ? ' · ready' : '');
      return item;
    }));
    ui.mapSelect.value = message.mapId;
    ui.difficultySelect.value = message.difficulty;
    ui.modeSelect.value = message.mode || 'hub';
    const host = client && client.id === message.hostId;
    ui.startBtn.classList.toggle('hidden', !host);
    ui.startBtn.textContent = ui.modeSelect.value === 'hub' ? 'Enter hub' : 'Start match';
    ui.mapSelect.disabled = !host;
    ui.difficultySelect.disabled = !host;
    ui.modeSelect.disabled = !host;
  }

  function joinRoom(nearbyUrl, listing) {
    if (ui.joinBtn.disabled) return;
    const url = nearbyUrl || ui.serverUrl.value.trim();
    if (!url) return setStatus('Enter the server address', true);
    write('dk3_player_name', ui.playerName.value.trim());
    if (client) client.close();
    client = CoopClient.createClient({ url });
    wireClient(client);
    ui.joinBtn.disabled = true;
    setStatus('Connecting…');
    client.connect().then(() => {
      // Discovered addresses are session-only; they must not change the OTA source.
      if (!nearbyUrl) write('dk3_server_url', url);
      client.join({
        room: listing || ui.roomCode.value.trim().toUpperCase(),
        fromList: !!listing, listed: $('listed').checked, reconnect: true,
        name: ui.playerName.value.trim(),
        loadout: 'classic',
      });
    }).catch(error => {
      ui.joinBtn.disabled = false;
      setStatus(error.message, true);
    });
  }
  ui.joinBtn.onclick = () => joinRoom();
  ui.roomCode.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    if ($('manualServer').open) joinRoom();
    else if (nearbyButtons.size === 1) nearbyButtons.values().next().value.click();
  });
  ui.mapSelect.onchange = () => client && client.configure(ui.mapSelect.value, ui.difficultySelect.value, ui.modeSelect.value);
  ui.difficultySelect.onchange = () => client && client.configure(ui.mapSelect.value, ui.difficultySelect.value, ui.modeSelect.value);
  ui.modeSelect.onchange = () => client && client.configure(ui.mapSelect.value, ui.difficultySelect.value, ui.modeSelect.value);
  ui.chatForm.onsubmit = event => {
    event.preventDefault();
    const text = ui.chatInput.value.trim();
    if (!text || !client) return;
    client.chat(text);
    ui.chatInput.value = '';
  };
  ui.hubLeave.onclick = $('leaveArena').onclick = ui.endBtn.onclick = () => {
    client?.close();
    location.reload();
  };
  ui.readyBtn.onclick = () => client && client.ready();
  ui.startBtn.onclick = () => client && client.start();
  ui.leaveBtn.onclick = () => {
    if (client) client.close();
    client = null;
    ui.roomPanel.classList.add('hidden');
    ui.joinPanel.classList.remove('hidden');
    ui.joinBtn.disabled = false;
    setStatus('');
    if (nearbyBridge?.scanNearbyGames) scanNearby();
  };
  ui.backBtn.onclick = () => { client?.close(); location.href = 'index.html'; };

  function statRow(label, value) {
    const row = document.createElement('li');
    const stat = document.createElement('strong');
    stat.textContent = value;
    row.append(document.createTextNode(label), stat);
    return row;
  }

  for (const option of ui.mapSelect.options) $('portalMap').append(option.cloneNode(true));
  for (const option of ui.difficultySelect.options) $('portalDifficulty').append(option.cloneNode(true));
  $('portalBtn').onclick = () => {
    resetControls();
    $('portal').showModal();
  };
  $('portalClose').onclick = () => $('portal').close();
  for (const action of ['Join', 'Leave', 'Ready', 'Launch']) {
    $('party' + action).onclick = () => client.portal(action.toLowerCase());
  }
  $('portalMap').onchange = $('portalDifficulty').onchange = () =>
    client.portal('configure', $('portalMap').value, $('portalDifficulty').value);

  function renderPortal({ players, difficulty, mapId }) {
    const me = players.find(p => p.id === client.id);
    const leader = players[0]?.id === client.id;
    $('partyCount').textContent = `${players.length} / 3 · ${players.length ? 'Party' : 'Form party'}`;
    $('partyHint').textContent = players.length
      ? `${players[0].name} leads. Everyone must ready up before entering.`
      : 'Choose a battlefield with up to two other knights. The rest stay in the hub.';
    $('portalMap').value = mapId;
    $('portalDifficulty').value = difficulty;
    $('portalMap').disabled = $('portalDifficulty').disabled = !leader;
    $('partyList').replaceChildren(...players.map(p =>
      statRow(p.name + (p === me ? ' · you' : ''), p.ready ? 'Ready' : 'Waiting')));
    $('partyJoin').classList.toggle('hidden', !!me);
    $('partyJoin').disabled = players.length >= 3;
    $('partyJoin').textContent = players.length >= 3 ? 'Party full' : players.length ? 'Join party' : 'Form party';
    $('partyReady').classList.toggle('hidden', !me);
    $('partyReady').textContent = me?.ready ? 'Cancel ready' : 'Ready';
    $('partyLeave').classList.toggle('hidden', !me);
    $('partyLaunch').classList.toggle('hidden', !leader);
    $('partyLaunch').disabled = !players.every(p => p.ready);
  }

  function addChat(message) {
    const line = document.createElement('p');
    const name = document.createElement('strong');
    name.textContent = message.name + ': ';
    line.append(name, document.createTextNode(message.text));
    ui.chatLog.append(line);
    while (ui.chatLog.children.length > 60) ui.chatLog.firstChild.remove();
    ui.chatLog.scrollTop = ui.chatLog.scrollHeight;
  }

  /* ---------------- three.js scene ---------------- */
  let renderer, scene, camera, hemi, sun, sky, currentMap = null, lastTs = 0;
  const playerEntries = new Map(), enemyEntries = new Map(), labelEls = new Map();

  function initRenderer() {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.domElement.className = 'webgl';
    document.body.prepend(renderer.domElement);
    Toon.init();

    scene = new THREE.Scene();
    sky = DragonFactory.makeSkyTexture();
    scene.background = sky;
    scene.fog = new THREE.Fog(0xb99a85, 44, 130);
    camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.5, 220);
    camera.position.set(0, 21, 16);
    camera.lookAt(0, 0.6, 0);

    hemi = new THREE.HemisphereLight(0xc6e0fa, 0x575042, 0.55);
    scene.add(hemi);
    sun = new THREE.DirectionalLight(0xffddab, 1.4);
    sun.position.set(28, 42, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -34; sun.shadow.camera.right = 34;
    sun.shadow.camera.top = 34; sun.shadow.camera.bottom = -34;
    sun.shadow.camera.near = 5; sun.shadow.camera.far = 110;
    sun.shadow.bias = -0.0006;
    scene.add(sun);
    scene.add(sun.target);

    addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });
    requestAnimationFrame(loop);
  }

  function applyPalette(palette) {
    if (!palette) return;
    scene.background = palette.edgeWeather ? new THREE.Color(palette.fog) : sky;
    scene.fog.color.setHex(palette.fog);
    scene.fog.near = palette.fogNear; scene.fog.far = palette.fogFar;
    hemi.color.setHex(palette.hemiSky); hemi.groundColor.setHex(palette.hemiGround);
    hemi.intensity = palette.hemiI * 0.8;
    sun.color.setHex(palette.sun); sun.intensity = palette.sunI * 1.15;
    renderer.toneMappingExposure = palette.exposure;
  }

  function makeGate() {
    // A rotating ring of inlaid light over the compass, visible from above.
    const gate = new THREE.Group();
    const material = new THREE.MeshBasicMaterial({ color: 0x63ffe1, transparent: true,
      opacity: .88, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.12, 2.2, 64), material);
    ring.rotation.x = -Math.PI / 2;
    gate.add(ring);
    const crystal = new THREE.OctahedronGeometry(.18);
    for (let i = 0; i < 8; i++) {
      const gem = new THREE.Mesh(crystal, material);
      gem.position.set(2.16 * Math.cos(i * Math.PI / 4), .18, 2.16 * Math.sin(i * Math.PI / 4));
      gem.scale.y = 2;
      gate.add(gem);
    }
    gate.position.y = .15;
    currentMap.root.add(gate);
    return gate;
  }
  let gate = null;
  function initArena(mapId, seed) {
    if (!renderer) initRenderer();
    if (currentMap) { GameMaps.dispose(currentMap, scene); currentMap = null; }
    for (const entry of playerEntries.values()) removeEntry(entry);
    for (const entry of enemyEntries.values()) removeEntry(entry);
    playerEntries.clear(); enemyEntries.clear();
    for (const el of labelEls.values()) el.remove();
    labelEls.clear();
    currentMap = GameMaps.build(scene, mapId, Sim.ARENA_R, mulberry32(seed || 1));
    gate = matchMode === 'hub' ? makeGate() : null;
    applyPalette(currentMap.palette);
    camera.position.set(0, 21, 16);
    camera.lookAt(0, 0.6, 0);
  }

  function loop(ts) {
    requestAnimationFrame(loop);
    const dt = Math.min((ts - lastTs) / 1000 || 0, 0.05);
    lastTs = ts;
    if (inMatch && buffer && currentMap) updateMatch(dt);
    if (renderer) renderer.render(scene, camera);
  }

  /* ---------------- models & animation ---------------- */
  const loader = new THREE.GLTFLoader();
  const MODEL_FILES = {
    knight: 'models/fantasy/Knight.glb',
    grunt: 'models/fantasy/Skeleton_Minion.glb',
    soldier: 'models/fantasy/Skeleton_Warrior.glb',
    orc: 'models/fantasy/creatures/OrcWarrior.glb',
    brute: 'models/fantasy/creatures/Monster.glb',
    wolf: 'models/fantasy/creatures/Wolf.glb',
    bear: 'models/fantasy/creatures/Bear.glb',
    dragon: 'models/fantasy/creatures/Dragon.glb',
    dragonEvolved: 'models/fantasy/creatures/DragonEvolved.glb',
  };
  const models = {};
  const loadGLB = url => new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
  const modelsReady = Promise.all(Object.entries(MODEL_FILES).map(([key, file]) =>
    loadGLB(file).then(gltf => { models[key] = gltf; })
      .catch(() => console.warn('Could not load ' + file))));
  const mapAssetsReady = window.GameMapAssets
    ? window.GameMapAssets.preload().catch(() => null) : Promise.resolve(null);
  Promise.all([modelsReady, mapAssetsReady]).then(() => ui.loading.classList.add('hidden'));

  const ENEMY_VISUAL = {
    goblin: { model: 'grunt', height: 1.55, tint: '#c8f0a0' },
    soldier: { model: 'soldier', height: 1.9 },
    orc: { model: 'orc', height: 2.1, tint: '#96ba9a' },
    brute: { model: 'brute', height: 2.35, tint: '#bac8dc' },
    greaterBrute: { model: 'brute', height: 3.05, tint: '#a5b4d6' },
    wolf: { model: 'wolf', height: 1.15, tint: '#aeb2b8' },
    alphaWolf: { model: 'wolf', height: 1.48, tint: '#8c939d' },
    bear: { model: 'bear', height: 2.05 },
    dragon: { model: 'dragon', height: 6 },
    wyrm: { model: 'dragonEvolved', height: 7 },
    ice: { model: 'dragon', height: 6, tint: '#a9cee6' },
  };
  const PLAYER_TINTS = [null, '#7cd8f0', '#ffd27a'];

  function normHeight(object, targetHeight) {
    const box = new THREE.Box3().setFromObject(object);
    const height = box.max.y - box.min.y;
    if (!height) return;
    object.scale.setScalar(targetHeight / height);
    const scaled = new THREE.Box3().setFromObject(object);
    object.position.y -= scaled.min.y;
  }
  function pickClip(actions, patterns) {
    const names = Object.keys(actions);
    for (const pattern of patterns) {
      const found = names.find(name => pattern.test(name));
      if (found) return found;
    }
    return null;
  }
  function makeEntry(gltf, height, tint) {
    const root = THREE.SkeletonUtils.clone(gltf.scene);
    root.traverse(object => {
      if (!object.isMesh) return;
      object.castShadow = true;
      if (object.material) {
        object.material = object.material.clone();
        if (tint && object.material.color) object.material.color.multiply(new THREE.Color(tint));
      }
    });
    normHeight(root, height);
    Toon.applyToObject(root);
    const wrap = new THREE.Group();
    wrap.add(root);
    scene.add(wrap);
    const mixer = new THREE.AnimationMixer(root);
    const actions = {};
    for (const clip of gltf.animations) actions[clip.name] = mixer.clipAction(clip);
    return {
      wrap, root, mixer, actions, current: null, lastX: 0, lastZ: 0,
      anim: {
        idle: pickClip(actions, [/^idle$/i, /flying_idle/i, /idle/i]),
        run: pickClip(actions, [/running_a/i, /^run/i, /gallop/i, /walk/i]),
        attack: pickClip(actions, [/melee_attack/i, /weapon/i, /punch/i, /attack/i]),
      },
    };
  }
  function play(entry, name, fade = 0.2) {
    const next = entry.actions[name];
    if (!next || entry.current === name) return;
    for (const [key, action] of Object.entries(entry.actions)) {
      if (key !== name && action.isRunning()) action.fadeOut(fade);
    }
    next.reset().fadeIn(fade).play();
    entry.current = name;
  }
  function removeEntry(entry) {
    scene.remove(entry.wrap);
    entry.mixer.stopAllAction();
    entry.mixer.uncacheRoot(entry.root);
  }

  /* ---------------- snapshot rendering ---------------- */
  function syncPlayers(state, dt) {
    const seen = new Set();
    for (const player of state.players) {
      seen.add(player.id);
      let entry = playerEntries.get(player.id);
      if (!entry) {
        if (!models.knight) continue;
        entry = makeEntry(models.knight, 2.05, PLAYER_TINTS[playerEntries.size % PLAYER_TINTS.length]);
        playerEntries.set(player.id, entry);
      }
      const moving = Math.hypot(player.x - entry.lastX, player.z - entry.lastZ) > 0.02;
      entry.lastX = player.x; entry.lastZ = player.z;
      entry.wrap.position.set(player.x, 0, player.z);
      entry.wrap.rotation.z = player.downed ? Math.PI / 2 : 0;
      if (player.downed) entry.wrap.position.y = .45;
      entry.wrap.rotation.y = player.facing;
      play(entry, moving ? entry.anim.run : entry.anim.idle);
      entry.mixer.update(dt);
    }
    for (const [id, entry] of playerEntries) {
      if (!seen.has(id)) { removeEntry(entry); playerEntries.delete(id); }
    }
  }

  function syncEnemies(state, dt) {
    const seen = new Set();
    for (const enemy of state.enemies) {
      seen.add(enemy.id);
      let entry = enemyEntries.get(enemy.id);
      if (!entry) {
        const visual = ENEMY_VISUAL[enemy.type] || ENEMY_VISUAL.goblin;
        const gltf = models[visual.model];
        if (!gltf) continue;
        entry = makeEntry(gltf, visual.height, visual.tint);
        enemyEntries.set(enemy.id, entry);
      }
      const dx = enemy.x - entry.lastX, dz = enemy.z - entry.lastZ;
      const moving = Math.hypot(dx, dz) > 0.02;
      if (moving) entry.wrap.rotation.y = Math.atan2(dx, dz);
      entry.lastX = enemy.x; entry.lastZ = enemy.z;
      entry.wrap.position.set(enemy.x, 0, enemy.z);
      play(entry, moving ? entry.anim.run : entry.anim.idle);
      entry.mixer.update(dt);
    }
    for (const [id, entry] of enemyEntries) {
      if (!seen.has(id)) { removeEntry(entry); enemyEntries.delete(id); }
    }
  }

  function labelFor(key, kind) {
    let el = labelEls.get(key);
    if (!el) {
      el = document.createElement('div');
      el.className = 'label ' + kind;
      el.innerHTML = '<span></span><div class="bar"><i></i></div>';
      ui.labels.append(el);
      labelEls.set(key, el);
    }
    return el;
  }
  function positionLabel(el, x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera);
    if (v.z > 1) { el.style.display = 'none'; return; }
    el.style.display = '';
    el.style.transform = 'translate(-50%,-50%) translate('
      + ((v.x * 0.5 + 0.5) * window.innerWidth) + 'px,'
      + ((-v.y * 0.5 + 0.5) * window.innerHeight) + 'px)';
  }
  function syncLabels(state) {
    const seen = new Set();
    for (const player of state.players) {
      const key = 'p' + player.id;
      seen.add(key);
      const el = labelFor(key, 'player');
      const status = player.offline ? ' · Reconnecting' : !player.downed ? '' :
        player.aid ? ` · Reviving ${Math.round(player.aid * 100)}%` : ` · Down ${Math.ceil(player.reviveTimer || 0)}s`;
      el.querySelector('span').textContent = player.name + status;
      el.querySelector('i').style.width = clamp((player.aid || player.hp / player.maxHp) * 100, 0, 100) + '%';
      positionLabel(el, player.x, 2.5, player.z);
    }
    for (const enemy of state.enemies) {
      const key = 'e' + enemy.id;
      seen.add(key);
      const el = labelFor(key, enemy.boss ? 'boss' : 'enemy');
      el.querySelector('span').textContent = enemy.boss
        ? ((Sim.ENEMY_STATS[enemy.type] || {}).name || 'Dragon') : '';
      el.querySelector('i').style.width = clamp(enemy.hp / enemy.maxHp * 100, 0, 100) + '%';
      positionLabel(el, enemy.x, enemy.boss ? 5 : 2.1, enemy.z);
    }
    for (const [key, el] of labelEls) {
      if (!seen.has(key)) { el.remove(); labelEls.delete(key); }
    }
  }

  function updateHud(state) {
    const team = matchMode === 'hub' ? state.players.filter(player => player.id === client.id) : state.players;
    ui.playerHud.replaceChildren(...team.map(player => {
      const row = document.createElement('div');
      row.className = 'hud-player'
        + (client && player.id === client.id ? ' me' : '')
        + (player.downed ? ' down' : '');
      const name = document.createElement('span');
      name.textContent = player.name;
      const mini = document.createElement('div');
      mini.className = 'mini';
      const fill = document.createElement('i');
      fill.style.width = clamp(player.hp / player.maxHp * 100, 0, 100) + '%';
      mini.append(fill);
      row.append(name, mini);
      return row;
    }));
    ui.waveText.textContent = matchMode === 'hub'
      ? 'HUB · ' + state.players.length + (state.players.length === 1 ? ' knight' : ' knights')
      : 'WAVE ' + state.wave + ' / ' + Sim.MAX_WAVE;
    ui.goldText.textContent = matchMode === 'hub' ? 'Room ' + client.room : 'Gold ' + state.gold;
    const boss = matchMode === 'hub' ? null : state.enemies.find(enemy => enemy.boss);
    ui.bossWrap.classList.toggle('hidden', !boss);
    if (boss) {
      ui.bossName.textContent = ((Sim.ENEMY_STATS[boss.type] || {}).name || 'Dragon').toUpperCase();
      ui.bossFill.style.width = clamp(boss.hp / boss.maxHp * 100, 0, 100) + '%';
    }
    if (matchMode !== 'hub' && state.wave !== lastWave && state.wave > 0) {
      lastWave = state.wave;
      ui.banner.textContent = 'WAVE ' + state.wave;
      ui.banner.classList.remove('hidden');
      bannerUntil = performance.now() + 1700;
    }
    if (bannerUntil && performance.now() > bannerUntil) {
      ui.banner.classList.add('hidden');
      bannerUntil = 0;
    }
    const me = state.players.find(player => client && player.id === client.id);
    if (me) ui.potionCount.textContent = '×' + me.potions;
    const fallen = state.players.find(p => p.downed && !p.offline && p !== me);
    const hint = me?.downed ? `Returning in ${Math.ceil(me.reviveTimer || 0)}s` : fallen ?
      (fallen.aid ? `Reviving ${fallen.name} · ${Math.round(fallen.aid * 100)}%` : `Stand by ${fallen.name} for 2s to revive`) : '';
    if ($('aidHint').textContent !== hint) {
      $('aidHint').textContent = hint;
      $('aidHint').classList.toggle('hidden', !hint);
    }
  }

  function followCamera(state, dt) {
    const me = state.players.find(player => client && player.id === client.id) || state.players[0];
    if (!me) return;
    currentMap.update(lastTs * .001, me.x, me.z);
    if (gate) {
      gate.rotation.y = lastTs * .0004;
      gate.position.y = .18 + Math.sin(lastTs * .002) * .08;
    }
    camera.position.lerp(new THREE.Vector3(me.x, 21, me.z + 16), 1 - Math.pow(0.0015, dt));
    camera.lookAt(me.x, 0.6, me.z);
    sun.target.position.set(me.x, 0, me.z);
    sun.position.set(me.x + 26, 40, me.z + 16);
  }

  function updateMatch(dt) {
    const state = buffer.sample();
    if (!state) return;
    syncPlayers(state, dt);
    syncEnemies(state, dt);
    syncLabels(state);
    updateHud(state);
    followCamera(state, dt);
    if (state.won && !ended) {
      ended = true;
      ui.toast.classList.remove('show');
      $('victoryStats').textContent = `${state.wave} waves · ${state.score} points · ${state.gold} gold`;
      $('highlights').replaceChildren(...state.players.map(p =>
        statRow(p.name, `${p.kills} kills · ${p.damageDealt || 0} damage · ${p.revives || 0} revives`)));
      clearInterval(inputTimer);
      ui.touch.classList.add('hidden');
      ui.end.classList.remove('hidden');
    }
  }

  /* ---------------- match lifecycle ---------------- */
  function beginMatch(message) {
    $('connection').classList.add('hidden');
    $('portal').close();
    if (message.resumed && currentMap && inMatch && matchMode === message.mode && currentMap.id === message.mapId) {
      buffer.clear();
      showToast('Rejoined room ' + client.room);
      return;
    }
    resetControls();
    inMatch = true;
    ended = false;
    lastWave = 0;
    matchMode = message.mode === 'hub' ? 'hub' : 'coop';
    buffer = Buffer.createBuffer({ delay: 120 });
    ui.lobby.classList.add('hidden');
    ui.hud.classList.remove('hidden');
    ui.touch.classList.remove('hidden');
    ui.chat.classList.toggle('hidden', matchMode !== 'hub');
    $('portalBtn').classList.toggle('hidden', matchMode !== 'hub');
    $('leaveArena').classList.toggle('hidden', matchMode === 'hub');
    ui.btnAttack.classList.toggle('hidden', matchMode === 'hub');
    ui.btnPotion.classList.toggle('hidden', matchMode === 'hub');
    ui.chatLog.replaceChildren();
    ui.end.classList.add('hidden');
    ui.banner.classList.add('hidden');
    Promise.all([modelsReady, mapAssetsReady]).then(() => {
      initArena(message.mapId, message.seed);
      clearInterval(inputTimer);
      inputTimer = setInterval(sendInput, 50);
    }).catch(error => showToast('Could not load the arena: ' + error.message));
  }

  function sendInput() {
    if (!client || !client.started) return;
    const move = moveVector();
    client.sendInput({
      seq: ++sequence,
      moveX: move.x, moveZ: move.z,
      attack: input.attack, potion: input.potion,
    });
    input.potion = false;
  }

  /* ---------------- input ---------------- */
  const input = { joyX: 0, joyZ: 0, attack: false, potion: false };
  const keys = new Set();
  function resetControls() {
    keys.clear();
    joyReset();
    input.attack = input.potion = false;
    ui.btnAttack.classList.remove('pressed');
  }
  addEventListener('blur', resetControls);
  function moveVector() {
    let x = input.joyX, z = input.joyZ;
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;
    if (keys.has('w') || keys.has('arrowup')) z -= 1;
    if (keys.has('s') || keys.has('arrowdown')) z += 1;
    const length = Math.hypot(x, z);
    if (length > 1) { x /= length; z /= length; }
    return { x, z };
  }
  addEventListener('keydown', event => {
    if (!inMatch || ended || $('portal').open || event.target.closest('input,select')) return;
    if (event.key === ' ' && event.target.closest('button')) return;
    const key = event.key.toLowerCase();
    keys.add(key);
    if (event.key === ' ') { input.attack = true; event.preventDefault(); }
    if (key === 'q') input.potion = true;
  });
  addEventListener('keyup', event => {
    const key = event.key.toLowerCase();
    keys.delete(key);
    if (event.key === ' ') input.attack = false;
  });

  let joyPointer = null;
  function joyMove(event) {
    const rect = ui.joy.getBoundingClientRect();
    const radius = rect.width / 2;
    let dx = event.clientX - (rect.left + radius);
    let dz = event.clientY - (rect.top + radius);
    const length = Math.hypot(dx, dz);
    if (length > radius) { dx = dx / length * radius; dz = dz / length * radius; }
    ui.nub.style.transform = 'translate(' + dx + 'px,' + dz + 'px)';
    input.joyX = dx / radius;
    input.joyZ = dz / radius;
  }
  function joyReset() {
    joyPointer = null;
    input.joyX = input.joyZ = 0;
    ui.nub.style.transform = 'translate(0,0)';
  }
  ui.joy.addEventListener('pointerdown', event => {
    joyPointer = event.pointerId;
    ui.joy.setPointerCapture(event.pointerId);
    joyMove(event);
    event.preventDefault();
  });
  ui.joy.addEventListener('pointermove', event => { if (event.pointerId === joyPointer) joyMove(event); });
  ui.joy.addEventListener('pointerup', event => { if (event.pointerId === joyPointer) joyReset(); });
  ui.joy.addEventListener('pointercancel', joyReset);
  ui.btnAttack.addEventListener('pointerdown', event => {
    input.attack = true;
    ui.btnAttack.classList.add('pressed');
    event.preventDefault();
  });
  addEventListener('pointerup', () => {
    input.attack = false;
    ui.btnAttack.classList.remove('pressed');
  });
  ui.btnPotion.addEventListener('pointerdown', event => {
    input.potion = true;
    event.preventDefault();
  });
})();
