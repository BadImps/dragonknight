'use strict';
/* ============================================================
   DRAGONKNIGHT 3D — real 3D knight vs waves & dragons
   Three.js r128 + Kay Kit/Quaternius CC0 models.
   Requires HTTP (models can't load from file://).
   ============================================================ */

/* ---------------- Configurable game tuning ---------------- */
let MAX_WAVE = 10;
const DIFFICULTY = { hp: 1, dmg: 1, potions: 2, name: 'Normal' };
const ARENA_R = 76;             // playable radius
const CAM_OFFSET = new THREE.Vector3(0, 21, 16);   // closer, screen-aligned 3/4 view
const CAM_LOOK_AHEAD = 0.35;

/* ---------------- DOM handles ---------------- */
const $ = (id) => document.getElementById(id);
const ui = {
  hpFill: $('hpFill'), xpFill: $('xpFill'), levelText: $('levelText'),
  potionText: $('potionText'), waveText: $('waveText'), scoreText: $('scoreText'), goldText: $('goldText'),
  potionCount: $('potionCount'),
  bossWrap: $('bossWrap'), bossFill: $('bossFill'), bossName: $('bossName'),
  banner: $('banner'), hurtVin: $('hurtVin'),
  menu: $('menu'), endScreen: $('endScreen'), endTitle: $('endTitle'), endSub: $('endSub'),
  statWave: $('statWave'), statScore: $('statScore'), statGold: $('statGold'), statKills: $('statKills'), statBest: $('statBest'),
  floaters: $('floaters'), loading: $('loading'),
};

/* ---------------- Best score ---------------- */
let bestScore = 0, bestWave = 0;
try { bestScore = +(localStorage.getItem('dk3_best_score') || 0); bestWave = +(localStorage.getItem('dk3_best_wave') || 0); } catch (e) {}
function saveBest() {
  try { localStorage.setItem('dk3_best_score', String(bestScore)); localStorage.setItem('dk3_best_wave', String(bestWave)); } catch (e) {}
}
/* Gold earned in a match is kept in the campaign wallet even on defeat.
   Unlocking a battlefield still requires clearing all 10 waves. */
function bankMatchGold() {
  if (state.goldBanked) return;
  state.goldBanked = true;
  if (!(state.gold > 0) || typeof GameProgress === 'undefined') return;
  try { GameProgress.save(GameProgress.addCoins(GameProgress.read(), state.gold)); } catch (e) {}
}

/* ---------------- Audio synth ---------------- */
const AudioSys = (() => {
  let ac = null, muted = false;
  const ensure = () => { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (ac && ac.state === 'suspended') ac.resume(); return ac; };
  function tone(freq, dur, type, vol, slideTo, delay) {
    if (muted) return;
    const a = ensure(); if (!a) return;
    type = type || 'square'; vol = vol || 0.15; delay = delay || 0;
    const t0 = a.currentTime + delay;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol) {
    if (muted) return;
    const a = ensure(); if (!a) return;
    const len = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = a.createBufferSource(); src.buffer = buf;
    const g = a.createGain(); g.gain.setValueAtTime(vol || 0.2, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
    src.connect(g); g.connect(a.destination); src.start();
  }
  return {
    unlock: ensure,
    setMuted(v) { muted = !!v; },
    get muted() { return muted; },
    slash()    { tone(720, 0.09, 'square', 0.1, 220); noise(0.05, 0.06); },
    hit()      { tone(180, 0.12, 'triangle', 0.18, 90); },
    enemyDie() { tone(320, 0.18, 'sawtooth', 0.12, 60); noise(0.12, 0.1); },
    hurt()     { tone(140, 0.25, 'sawtooth', 0.2, 70); },
    coin()     { tone(1250, 0.07, 'sine', 0.12); tone(1750, 0.12, 'sine', 0.1, null, 0.06); },
    potion()   { tone(520, 0.14, 'sine', 0.14, 880); tone(880, 0.18, 'sine', 0.1, 1320, 0.12); },
    levelUp()  { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'triangle', 0.14, null, i * 0.09)); },
    dash()     { noise(0.08, 0.08); },
    fireball() { tone(220, 0.3, 'sawtooth', 0.12, 440); },
    roar()     { tone(90, 0.7, 'sawtooth', 0.25, 45); noise(0.5, 0.15); },
    victory()  { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, 'triangle', 0.16, null, i * 0.14)); },
    gameOver() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'sawtooth', 0.14, null, i * 0.18)); },
  };
})();

/* ---------------- Utility ---------------- */
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const angleTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);
function angleDiff(a, b) { let d = a - b; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; }
const mulberry32 = (seed) => {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/* ============================================================
   THREE — scene setup
   ============================================================ */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.NoToneMapping;   // flat cel colours
renderer.toneMappingExposure = 1.0;
Toon.init();
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const sky = DragonFactory.makeSkyTexture();
const stormSky = new THREE.Color();
const skyFilter = new THREE.PMREMGenerator(renderer);
const reflections = skyFilter.fromEquirectangular(sky);
scene.environment = reflections.texture;
scene.background = sky;
skyFilter.dispose();
scene.fog = new THREE.Fog(0xb99a85, 44, 130);

const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.5, 220);
camera.position.set(0, 25, 19);
camera.lookAt(0, 0, 0);

const hemi = new THREE.HemisphereLight(0xc6e0fa, 0x575042, 0.55);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffddab, 1.55);
sun.position.set(28, 42, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -34; sun.shadow.camera.right = 34;
sun.shadow.camera.top = 34; sun.shadow.camera.bottom = -34;
sun.shadow.camera.near = 5; sun.shadow.camera.far = 110;
sun.shadow.bias = -0.0006;
scene.add(sun);
scene.add(sun.target);
/* ============================================================
   BATTLEFIELD — swappable maps (ground, props, water, palette)
   ============================================================ */
let colliders = [];
let pondInfo = null;
let currentMap = null;
let selectedMap = "highland";
try { selectedMap = localStorage.getItem("dk3_map") || "highland"; } catch (e) {}
if (!GameProgress.isUnlocked(GameProgress.read(), selectedMap)) selectedMap = 'highland';
/* Authored map props load alongside the hero models; the first map is built
   procedurally, then rebuilt with the cel-shaded set before play starts. */
const mapAssetsReady = window.GameMapAssets ? window.GameMapAssets.preload() : Promise.resolve();

function applyMapPalette(p) {
  scene.background = p.edgeWeather ? stormSky.setHex(p.fog) : sky;
  scene.fog.color.setHex(p.fog);
  scene.fog.near = p.fogNear; scene.fog.far = p.fogFar;
  hemi.color.setHex(p.hemiSky); hemi.groundColor.setHex(p.hemiGround); hemi.intensity = p.hemiI * 0.8;
  sun.color.setHex(p.sun); sun.intensity = p.sunI * 1.15;
  renderer.toneMappingExposure = p.exposure;
}
function setMap(id) {
  if (!GameMaps.MAPS.some(m => m.id === id)) id = "highland";
  selectedMap = id;
  try { localStorage.setItem("dk3_map", id); } catch (e) {}
  if (currentMap) GameMaps.dispose(currentMap, scene);
  currentMap = GameMaps.build(scene, id, ARENA_R, mulberry32(0xc0ffee));
  selectedMap = currentMap.id;
  try { localStorage.setItem('dk3_map', selectedMap); } catch (e) {}
  colliders = currentMap.colliders;
  pondInfo = currentMap.pond;
  applyMapPalette(currentMap.palette);
  if (ui.loading) ui.loading.textContent = currentMap.palette.loading;
  return currentMap;
}
setMap(selectedMap);

/* ============================================================
   MODEL LOADING
   ============================================================ */
const loader = new THREE.GLTFLoader();
function loadGLB(url) {
  return new Promise((resolve, reject) => {
    loader.load(url, (gltf) => {
      gltf.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
      resolve(gltf);
    }, undefined, reject);
  });
}
function normHeight(obj, targetH) {
  const box = new THREE.Box3().setFromObject(obj);
  const h = box.max.y - box.min.y;
  const s = targetH / h;
  obj.scale.setScalar(s);
  const box2 = new THREE.Box3().setFromObject(obj);
  obj.position.y -= box2.min.y;
  return s;
}
const MODELS = {};
async function loadAllModels() {
  const MV = '?v=1';
  const [knight, soldier, grunt, brute, rogue, rogueHooded, mage] = await Promise.all([
    loadGLB('models/fantasy/Knight.glb' + MV),
    loadGLB('models/fantasy/Skeleton_Warrior.glb' + MV),
    loadGLB('models/fantasy/Skeleton_Minion.glb' + MV),
    loadGLB('models/fantasy/Barbarian.glb' + MV),
    loadGLB('models/fantasy/Rogue.glb' + MV),
    loadGLB('models/fantasy/Rogue_Hooded.glb' + MV),
    loadGLB('models/fantasy/Mage.glb' + MV),
  ]);
  MODELS.knight = knight; MODELS.soldier = soldier; MODELS.grunt = grunt; MODELS.brute = brute;
  MODELS.rogue = rogue; MODELS.rogueHooded = rogueHooded; MODELS.mage = mage;
  MODELS.goldenM = knight; MODELS.goldenF = rogueHooded; MODELS.silverM = knight;
  // Optional replacements do not stop the match if an asset cannot be fetched.
  await Promise.all(Object.entries({
    wolf: 'Wolf.glb', bear: 'Bear.glb', orcNew: 'OrcWarrior.glb',
    reaverNew: 'Monster.glb', dragonNew: 'Dragon.glb',
    dragonEvolved: 'DragonEvolved.glb',
  }).map(async ([key, filename]) => {
    try { MODELS[key] = await loadGLB('models/fantasy/creatures/' + filename + '?v=2'); }
    catch (error) { console.warn('Falling back for ' + filename, error); }
  }));
}
/* Bake-pack weapons share one finger bone. Pick one, then reseat and resize it
   so the grip sits in the hand instead of towering over the shoulder. */
function alignWeapon(root, weapon, charScale) {
  // KayKit hand slots already contain correctly seated equipment. Do not
  // reseat these as though they were the old Quaternius finger attachments.
  const slots = [];
  root.traverse(o => { if (/^handslot[._]?[lr]$/i.test(o.name)) slots.push(o); });
  if (slots.length) {
    const rightName = { sword: '1H_Sword', greatsword: '2H_Sword',
      axe: '1H_Axe', greataxe: '2H_Axe', knife: 'Knife',
      crossbow: '2H_Crossbow', staff: '2H_Staff', wand: '1H_Wand' }[weapon];
    for (const slot of slots) {
      const left = /l$/i.test(slot.name);
      const chosen = left
        ? (weapon === 'sword' ? slot.children.find(o => /^(Badge_Shield|Barbarian_Round_Shield)$/.test(o.name))
          : weapon === 'dual-knives' ? slot.children.find(o => o.name === 'Knife_Offhand') : null)
        : slot.children.find(o => o.name === (weapon === 'dual-knives' ? 'Knife' : rightName));
      // Remove unused variants from this clone, not the shared source asset.
      for (const item of [...slot.children]) {
        if (!item.isBone && item !== chosen) slot.remove(item);
      }
    }
    return;
  }
  const targets = { axe: 0.95, spear: 1.45, shotgun: 0.9, sword: 1.05, bow: 1.2,
    mace: 0.95, shield: 0.8, knife: 0.6, bat: 1.0, pistol: 0.55, rifle: 1.1,
    smg: 0.7, guitar: 1.2 };
  const grip = /middle|index|thumb|pinky|ring|hand|fist|wrist|grip/i;
  root.traverse(o => {
    if (!o.parent || !grip.test(o.parent.name || '') || o.isBone) return;
    const key = Object.keys(targets).find(k => o.name.toLowerCase().includes(k)) || 'other';
    o.visible = key === weapon;
    if (!o.visible || !o.isMesh) return;
    o.geometry.computeBoundingBox();
    const b = o.geometry.boundingBox;
    const long = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) || 1;
    o.scale.setScalar((targets[key] || 1) / (long * charScale));
    o.position.set(0, -0.09, -0.04);
    o.rotation.set(key === 'shotgun' || key === 'rifle' || key === 'smg' ? 0 : -0.22, 0, key === 'axe' ? 0.2 : 0);
  });
}

function makeCharacter(gltf, targetH, tint, weapon) {
  const root = THREE.SkeletonUtils.clone(gltf.scene);
  let uniformMap = null;
  if (weapon === 'dual-knives') {
    root.traverse(o => {
      if (!uniformMap && o.isMesh && o.material.map)
        uniformMap = Toon.blackUniform(o.material.map);
    });
  }
  // Skeleton pack has empty hand slots. Reuse the knight's authored sword
  // with the same KayKit hand coordinate system, without arbitrary offsets.
  if (weapon === 'sword' && !root.getObjectByName('1H_Sword')) {
    let slot;
    root.traverse(o => { if (/^handslot[._]?r$/i.test(o.name)) slot = o; });
    const donor = MODELS.knight.scene.getObjectByName('1H_Sword');
    if (slot && donor) slot.add(donor.clone());
  }
  if (weapon) alignWeapon(root, weapon, 1);
  root.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      if (o.material && o.material.color) {
        o.material = o.material.clone();
        if (uniformMap && o.material.map) o.material.map = uniformMap;
        else if (tint) o.material.color.multiply(new THREE.Color(tint));
        // Preserve authored atlas colours before applying stepped toon light.
        if (o.material.map) {
          o.material.roughness = 0.88;
          o.material.metalness = 0.04;
          o.material.envMapIntensity = 0.75;
        }
      }
    }
  });
  const wrap = new THREE.Group();
  wrap.add(root);
  normHeight(root, targetH);
  Toon.applyToObject(root);
  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const clip of gltf.animations) actions[clip.name] = mixer.clipAction(clip);
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    scene.remove(wrap);mixer.stopAllAction();mixer.uncacheRoot(root);
    const skins=new Set();
    root.traverse(o=>{if(o.isMesh)o.material.dispose();if(o.isSkinnedMesh)skins.add(o.skeleton);});
    skins.forEach(s=>s.dispose());
    if (uniformMap) uniformMap.dispose();
  }
  return { wrap, root, mixer, actions, dispose };
}

/* animation helper — smooth crossfade */
function playAction(ch, name, { loop = true, fade = 0.18, restart = false, speed = 1 } = {}) {
  const next = ch.actions[name];
  if (!next) return null;
  next.setEffectiveTimeScale(speed);
  if (ch.current === name && !restart && next.isRunning()) return next;
  for (const key of Object.keys(ch.actions)) {
    const a = ch.actions[key];
    if (key !== name && a.isRunning()) a.fadeOut(fade);
  }
  if (!loop) { next.setLoop(THREE.LoopOnce); next.clampWhenFinished = true; }
  else next.setLoop(THREE.LoopRepeat);
  next.reset().setEffectiveWeight(1).fadeIn(fade).play();
  ch.current = name;
  return next;
}

/* ============================================================
   CHARACTER FORGE — model, rig and tint loadouts
   ============================================================ */
/* KayKit fantasy rigs share authored combat and locomotion clips. */
/* FORGE INDEX DATA START (extracted by tests/forge-index.test.cjs) */
const RIG_HUMAN = { idle: 'Idle', walk: 'Walking_A', run: 'Running_A',
  attack: '1H_Melee_Attack_Slice_Horizontal', dash: 'Dodge_Forward', hit: 'Hit_A', death: 'Death_A' };
/* One special ability per selectable hero, keyed 1-5. */
const ABILITIES = [
  { id: 'classic',   key: '1', name: 'Divine Shield',  duration: 10, cooldown: 30,
    desc: 'A bubble barrier appears around you; you take no damage for 10s. Enemies touching it take 10% of your attack hit.' },
  { id: 'auric',    key: '2', name: 'Stone Berserker', duration: 15, cooldown: 45,
    desc: 'For 15s you grow 8% bigger and turn stone grey: incoming damage × 0.5, move speed × 0.05, attack interval × 1.15 and attack hit × 1.15.' },
  { id: 'auricf',   key: '3', name: 'Vanish', duration: 12, cooldown: 40,
    desc: 'Fades to 3% for 12s: enemies stand still and cannot attack, and you heal 2/s. Attacking breaks stealth with a doubled hit; defence drops to 3% for 4s.' },
  { id: 'scout',    key: '4', name: 'Hunter & Prey', duration: 8, cooldown: 45,
    desc: 'Summons two grey wolves 5% faster than before; they attack nearby enemies (30 damage each) and each kill restores 2 health.' },
  { id: 'sentinel', key: '5', name: 'Life Barrier', duration: 10, cooldown: 45,
    desc: 'A bubble around you for 10s: enemies touching it take 5 damage/s and restore 5 health to you per second; enemy damage heals you instead.' },
];
const abilityById = id => ABILITIES.find(a => a.id === id) || null;
const abilityByKey = {}; for (const a of ABILITIES) abilityByKey[a.key] = a.id;
/* One icon-set palette per hero: the HUD medallions and the ability glyph
   follow the selected hero. Values mirror the preview icon sheet. */
const HERO_HUD = {
  classic:  { ring: '#e5c27c', fill: '#2c554e', glass: '#173634', glyph: '#f3dfae', glow: '#e5c27c55', ability: 'g-divine-shield',  name: 'Divine Shield' },
  auric:    { ring: '#c96a35', fill: '#5a2a16', glass: '#1a1210', glyph: '#ffc07a', glow: '#ff6a2a55', ability: 'g-stone-berserker', name: 'Stone Berserker' },
  auricf:   { ring: '#bfa6e0', fill: '#4b3968', glass: '#241a33', glyph: '#efe3ff', glow: '#b98aff55', ability: 'g-vanish',         name: 'Vanish' },
  scout:    { ring: '#cfe9f4', fill: '#2b5a70', glass: '#17303f', glyph: '#e6f8ff', glow: '#7fd4ff55', ability: 'g-hunter-prey',    name: 'Hunter & Prey' },
  sentinel: { ring: '#cfe0b8', fill: '#3f5c3c', glass: '#1d2e26', glyph: '#f1eacb', glow: '#9fe08a55', ability: 'g-life-barrier',   name: 'Life Barrier' },
};
const DEFAULT_HUD = { ring: '#f7efdc', fill: '#33413c', glass: '#15221e', glyph: '#f7efdc', glow: '#f7efdc33', ability: 'g-ability', name: 'Hero ability' };
/* World units / second, damage / landed hit, incoming damage reduction, and
   effective strike distance. These values drive gameplay as well as the Index. */
const CLASS_STATS = {
  classic:  { moveSpeed: 7.6, attackDamage: 16, defence: 0.20, attackRange: 4.2, attackCooldown: 0.46, maxHp: 120 },
  obsidian: { moveSpeed: 7.0, attackDamage: 21, defence: 0.17, attackRange: 4.7, attackCooldown: 0.62, maxHp: 120 },
  celestial:{ moveSpeed: 7.3, attackDamage: 16, defence: 0.24, attackRange: 4.2, attackCooldown: 0.46, maxHp: 125 },
  crest:   { moveSpeed: 7.8, attackDamage: 16, defence: 0.12, attackRange: 4.2, attackCooldown: 0.46, maxHp: 115 },
  auric:   { moveSpeed: 6.6, attackDamage: 23, defence: 0.12, attackRange: 4.8, attackCooldown: 0.68, maxHp: 135 },
  auricf:  { moveSpeed: 9.1, attackDamage: 13, defence: 0.08, attackRange: 3.4, attackCooldown: 0.35, maxHp: 100 },
  scout:   { moveSpeed: 8.2, attackDamage: 15, defence: 0.06, attackRange: 22, attackCooldown: 0.60, maxHp: 105 },
  sentinel:{ moveSpeed: 7.1, attackDamage: 18, defence: 0.10, attackRange: 14, attackCooldown: 0.72, maxHp: 110 },
};
const LOADOUTS = [
  { id: 'classic',   label: 'Ashwarden',        model: 'knight',   rig: RIG_HUMAN, weapon: 'sword', height: 2.05, tint: null, swatch: 'linear-gradient(160deg,#eef1f8,#7a879e)', heroName: 'Aeloria', className: 'Knight', level: 80, zone: 'Highland Q', mapId: 'highland', title: 'Wielder of the Light', blurb: 'A dawn-forged knight who holds the line with sword and shield.' },
  { id: 'obsidian',  label: 'Obsidian Wyrm',    model: 'knight',   rig: { ...RIG_HUMAN, attack: '2H_Melee_Attack_Slice' }, weapon: 'greatsword', height: 2.05, tint: '#858599', swatch: 'linear-gradient(160deg,#3d3d48,#08080d)', className: 'Knight', blurb: 'A blackened Forge skin: the same knight, sworn to a two-handed greatsword.' },
  { id: 'celestial', label: 'Dawn Paladin',     model: 'silverM',  rig: RIG_HUMAN, weapon: 'sword', height: 2.10, tint: '#cfe9ff', swatch: 'linear-gradient(160deg,#ffffff,#7cd4ff)', className: 'Paladin', blurb: 'A radiant paladin skin in pale dawn silver, sword and shield raised.' },
  { id: 'crest',     label: 'Silver Crest',     model: 'silverM',  rig: RIG_HUMAN, weapon: 'sword', height: 2.10, tint: '#d8d8e2', swatch: 'linear-gradient(160deg,#dcdce6,#4a4a56)', className: 'Ranger', blurb: 'A silver-crested ranger skin built for balanced sword work.' },
  { id: 'auric',     label: 'Auric Lion',       model: 'brute',    rig: { ...RIG_HUMAN, attack: '2H_Melee_Attack_Chop' }, weapon: 'greataxe', height: 2.10, tint: '#ffe1a0', swatch: 'linear-gradient(160deg,#ffe066,#8a5c00)', heroName: 'Tharok', className: 'Reaver', level: 80, zone: 'Forged', mapId: 'forge', title: 'Master of the Greataxe', blurb: 'A golden brute who ends fights with a two-handed greataxe chop.' },
  { id: 'auricf',    label: 'Shadow Rogue',     model: 'goldenF',  rig: { ...RIG_HUMAN, attack: 'Dualwield_Melee_Attack_Slice' }, weapon: 'dual-knives', height: 2.05, tint: '#17171c', swatch: 'linear-gradient(160deg,#292b35,#08090c)', heroName: 'Sylvara', className: 'Rogue', level: 74, zone: 'Desert Lands', mapId: 'desert', title: 'Keeper of the Shadows', blurb: 'A black-clad rogue who strikes rapidly with a blade in each hand.' },
  { id: 'scout',     label: 'Frost Archer',     model: 'rogue',    rig: { ...RIG_HUMAN, idle: '2H_Ranged_Aiming', attack: '2H_Ranged_Shoot' }, weapon: 'crossbow', height: 2.05, tint: null, swatch: 'linear-gradient(160deg,#d5e4da,#47778a)', heroName: 'Vexmourn', className: 'Archer', level: 60, zone: 'WinterFell', mapId: 'winterfell', title: 'The Unseen Arrow', blurb: 'An archer who stays at range, crossbow raised, and lets the bolt do the talking.' },
  { id: 'sentinel',  label: 'Arcane Magus',     model: 'mage',     rig: { ...RIG_HUMAN, attack: 'Spellcast_Shoot' }, weapon: 'staff', height: 2.10, tint: null, swatch: 'linear-gradient(160deg,#e0d8bf,#344c48)', heroName: 'Zephyrax', className: 'Mage', level: 80, zone: 'Castleville', mapId: 'castleville', title: 'Keeper of the Arcane', blurb: 'A keeper of the arcane who channels spellfire through a tall staff.' },
];
for (const lo of LOADOUTS) lo.stats = CLASS_STATS[lo.id];
let selectedLoadout = 'classic';
try { selectedLoadout = localStorage.getItem('dk3_loadout') || 'classic'; } catch (e) {}
const getLoadout = () => LOADOUTS.find(l => l.id === selectedLoadout) || LOADOUTS[0];

/* Some atlas rigs name the same motion differently — resolve to what the model has. */
function resolveRig(gltf, rig) {
  const names = gltf.animations.map(c => c.name);
  const out = {};
  const options = {
    idle:   [rig.idle, 'Idle', 'Idle_Neutral'],
    walk:   [rig.walk, 'Walking_A', 'Walk'],
    run:    [rig.run, 'Run', 'Running_A'],
    attack: [rig.attack, '1H_Melee_Attack_Slice_Horizontal', '2H_Ranged_Shoot',
      'Spellcast_Shoot', 'Slash', 'Sword_Slash', 'Punch'],
    dash:   [rig.dash, 'Dodge_Forward', 'Duck', 'Roll', 'Jump'],
    hit:    [rig.hit, 'HitReact', 'HitRecieve', 'Hit_A'],
    death:  [rig.death, 'Death_A', 'Death'],
  };
  for (const action of Object.keys(options)) {
    out[action] = options[action].find(n => n && names.includes(n)) || null;
  }
  return out;
}

function buildPlayerCharacter() {
  if (player.character) player.character.dispose();
  const lo = getLoadout();
  player.character = makeCharacter(MODELS[lo.model], lo.height, lo.tint, lo.weapon);
  player.character.wrap.position.set(player.x, 0, player.z);
  player.character.wrap.rotation.y = player.facing;
  scene.add(player.character.wrap);
  player.anim = resolveRig(MODELS[lo.model], lo.rig);
  Toon.addOutlines(player.character.root, 0.035);
}
window.__dk3forge = { LOADOUTS, getLoadout, buildPlayerCharacter, setLoadout(id) {
  if (!LOADOUTS.some(l => l.id === id)) return false;
  selectedLoadout = id;
  try { localStorage.setItem('dk3_loadout', id); } catch (e) {}
  buildPlayerCharacter();
  applyHudTheme();
  return true;
} };

/* ============================================================
   GAME STATE
   ============================================================ */
const state = {
  screen: 'loading',
  time: 0,
  shake: 0, reduceMotion: false,
  wave: 0, waveState: 'idle',
  spawnQueue: [], spawnTimer: 0, waveBanner: 0,
  bossRef: null, score: 0, gold: 0, kills: 0, goldBanked: false,
};
const player = {
  x: 0, z: 0, r: 1.15,
  hp: 120, maxHp: 120,
  level: 1, xp: 0, xpNext: 40,
  damage: 16,
  facing: Math.PI,          // three.js angle around Y; PI faces -Z? we use atan2(dx,dz)
  attackCd: 0, attackAnim: 0,
  dashCd: 0, dashTime: 0, dashDir: 0,
  potions: 2, maxPotions: 3,
  invuln: 0, hurtFlash: 0, walkPhase: 0, moving: false,
  character: null, anim: null,
};
let enemies = [];
let corpses = [];       // keep mixers alive until the death clip finishes
let projectiles = [];   // {mesh, x, z, vx, vz, r, damage, life}
let particles = [];     // {mesh, x,y,z, vx,vy,vz, life, maxLife}
let pickups = [];       // {mesh, kind, x, z, value, bob, life}
let floaters = [];      // DOM-backed {el, x, y, z, vy, life}

const ENEMY_TYPES = {
  goblin:  { model: 'grunt',   tint: '#c8f0a0', weapon: 'sword', height: 1.55, r: 0.8, hp: 26, speed: 4.4, damage: 5, xp: 10, gold: 3, name: 'Bone Scout', role: 'Fast skirmisher', blurb: 'A brittle skeleton minion that rushes in first and folds under pressure.' },
  soldier: { model: 'soldier', tint: null, weapon: 'sword', height: 1.9, r: 0.95, hp: 48, speed: 3.1, damage: 8, xp: 14, gold: 6, name: 'Undead Sentinel', role: 'Frontline soldier', blurb: 'A risen skeleton warrior that holds the line with sword and shield.' },
  orc:     { model: 'orcNew', tint: '#96ba9a', weaponLabel: 'War cleaver', rig: { idle: 'CharacterArmature|Idle', walk: 'CharacterArmature|Walk', run: 'CharacterArmature|Run', attack: 'CharacterArmature|Weapon', hit: 'CharacterArmature|HitReact', death: 'CharacterArmature|Death' }, height: 2.1, r: 0.95, hp: 80, speed: 3.7, damage: 13, xp: 18, gold: 8, name: 'Blight Warrior', role: 'Heavy infantry', blurb: 'An armed, blight-tinted orc warrior who charges the line.' },
  brute:   { model: 'reaverNew', tint: '#bac8dc', rig: { idle: 'Idle1_Action', walk: 'Walk1_Action', run: 'Walk2_Action', attack: 'Punch_Action', hit: 'Damage_Action', death: 'Death_Action' }, height: 2.35, r: 1.2, hp: 130, speed: 2.1, damage: 18, xp: 24, gold: 12, name: 'Mutant Weaver', role: 'Bruiser', blurb: 'A frost-tinted mutant whose punch hits like a falling tree.' },
  greaterBrute: { model: 'reaverNew', tint: '#a5b4d6', rig: { idle: 'Idle1_Action', walk: 'Walk1_Action', run: 'Walk2_Action', attack: 'Punch_Action', hit: 'Damage_Action', death: 'Death_Action' }, height: 3.05, r: 1.55, hp: 205, speed: 2.3, damage: 25, xp: 38, gold: 20, name: 'Greater Mutant Weaver', role: 'Elite bruiser', blurb: 'A larger, tougher mutant with crushing reach.' },
  wolf:    { model: 'wolf', creature: 'wolf', tint: '#aeb2b8', rig: { idle: 'AnimalArmature|Idle', walk: 'AnimalArmature|Walk', run: 'AnimalArmature|Gallop', attack: 'AnimalArmature|Attack', death: 'AnimalArmature|Death' }, height: 1.15, r: 0.7, hp: 36, speed: 5.2, damage: 7, xp: 12, gold: 4, name: 'Grey Wolf', role: 'Swift beast', blurb: 'A grey hunter that bounds in fast and bites before you turn.' },
  alphaWolf: { model: 'wolf', creature: 'wolf', tint: '#8c939d', rig: { idle: 'AnimalArmature|Idle', walk: 'AnimalArmature|Walk', run: 'AnimalArmature|Gallop', attack: 'AnimalArmature|Attack', death: 'AnimalArmature|Death' }, height: 1.48, r: 0.9, hp: 66, speed: 5.6, damage: 11, xp: 21, gold: 8, name: 'Alpha Grey Wolf', role: 'Pack leader', blurb: 'The bigger, stronger grey wolf that leads the winter pack.' },
  bear:    { model: 'bear', creature: 'bear', tint: null, height: 2.05, r: 1.25, hp: 125, speed: 3.0, damage: 17, xp: 26, gold: 11, name: 'Bear', role: 'Apex beast', blurb: 'A massive grizzly — slow to rise, devastating when it swings.' },
};

/* Dragon bosses (spawnDragon reads these exact stats). */
const DRAGON_TYPES = {
  dragon: { name: 'Ash Dragon', r: 2.6, hp: 620, speed: 4.0, damage: 25, xp: 120, gold: 80, encounter: 'Boss · Wave 5', weapon: 'Fire breath', role: 'Boss dragon', blurb: 'The ash-scaled dragon of the early waves, breathing cinders over the vale.', swatch: 'linear-gradient(160deg,#ffb08a,#8a3324)' },
  wyrm:   { name: 'Inferno Dragon', r: 3.4, hp: 1150, speed: 4.4, damage: 32, xp: 250, gold: 150, encounter: 'Boss · Wave 10', weapon: 'Inferno breath', role: 'Boss dragon', blurb: 'The inferno wyrm of the ironworks — larger, faster and far hotter.', swatch: 'linear-gradient(160deg,#ff9a45,#7a1406)' },
  ice:    { name: 'Ice Dragon', r: 3.0, hp: 1320, speed: 4.0, damage: 29, xp: 280, gold: 170, encounter: 'Boss · WinterFell', weapon: 'Frost breath', role: 'Boss dragon', blurb: 'A frostbound dragon of WinterFell, the hardiest boss in the vale.', swatch: 'linear-gradient(160deg,#ffffff,#5f9cc4)' },
};
const MODEL_FILES = {
  knight: 'Knight.glb', silverM: 'Knight.glb', goldenM: 'Knight.glb',
  grunt: 'Skeleton_Minion.glb', soldier: 'Skeleton_Warrior.glb',
  brute: 'Barbarian.glb', rogue: 'Rogue.glb', rogueHooded: 'Rogue_Hooded.glb',
  goldenF: 'Rogue_Hooded.glb', mage: 'Mage.glb',
  orcNew: 'OrcWarrior.glb', reaverNew: 'Monster.glb', wolf: 'Wolf.glb', bear: 'Bear.glb',
};
const WEAPON_LABELS = {
  sword: 'Sword & Shield', greatsword: 'Greatsword', axe: 'Axe', greataxe: 'Greataxe',
  knife: 'Knife', 'dual-knives': 'Twin blades', crossbow: 'Crossbow', staff: 'Staff', wand: 'Wand',
};

/* Pure Forge Index builder: heroes from the loadouts, enemies from the enemy
   and dragon tables. `maps` is GameMaps.MAPS (each with an enemy palette). */
function buildForgeIndex(loadouts, enemyTypes, dragonTypes, maps) {
  const mapById = {};
  for (const m of maps || []) mapById[m.id] = m;
  const heroes = loadouts.filter(lo => lo.heroName).map(lo => {
    const ab = abilityById(lo.id);
    return {
    id: lo.id,
    name: lo.heroName || lo.label,
    loadoutLabel: lo.label,
    className: lo.className || '',
    level: lo.level || null,
    title: lo.title || '',
    zone: lo.zone || (lo.mapId && mapById[lo.mapId] ? mapById[lo.mapId].name : ''),
    mapId: lo.mapId || null,
    blurb: lo.blurb || '',
    ability: ab ? ab.name : null,
    abilityDesc: ab ? ab.desc : null,
    modelKey: lo.model,
    modelFile: MODEL_FILES[lo.model] || lo.model,
    weapon: lo.weapon,
    weaponLabel: WEAPON_LABELS[lo.weapon] || lo.weapon,
    height: lo.height,
    tint: lo.tint || null,
    rig: { ...lo.rig },
    stats: lo.stats,
    swatch: lo.swatch,
    };
  });
  const foundIn = (type) => (maps || [])
    .filter(m => (m.enemies || []).includes(type) || m.boss === type)
    .map(m => m.name);
  const enemies = Object.keys(enemyTypes).map(type => {
    const t = enemyTypes[type];
    const humanoid = !t.creature;
    return {
      id: type,
      name: t.name,
      role: t.role || 'Enemy',
      blurb: t.blurb || '',
      boss: false,
      encounter: '',
      modelKey: t.model,
       modelFile: MODEL_FILES[t.model] || (t.creature ? 'Procedural creature (' + t.creature + ')' : t.model),
       weapon: t.weapon || (t.creature === 'wolf' ? 'Bite' : 'Claw swipe'),
       weaponLabel: t.weaponLabel || WEAPON_LABELS[t.weapon] || t.weapon || (t.creature === 'wolf' ? 'Bite' : 'Claw swipe'),
      height: t.height, r: t.r,
      hp: t.hp, speed: t.speed, damage: t.damage, xp: t.xp, gold: t.gold,
       rig: t.rig ? { ...t.rig } : (humanoid ? { ...RIG_HUMAN } : null),
      tint: t.tint || null,
      swatch: 'linear-gradient(160deg,' + (t.tint || '#8fa8d8') + ',#1d2742)',
      foundIn: foundIn(type),
    };
  });
  for (const kind of Object.keys(dragonTypes)) {
    const d = dragonTypes[kind];
    enemies.push({
      id: kind, name: d.name, role: d.role, blurb: d.blurb,
      boss: true, encounter: d.encounter,
       modelKey: 'dragon', modelFile: kind === 'wyrm' ? 'DragonEvolved.glb' : 'Dragon.glb',
      weapon: d.weapon, weaponLabel: d.weapon,
      height: null, r: d.r,
      hp: d.hp, speed: d.speed, damage: d.damage, xp: d.xp, gold: d.gold,
      rig: null, tint: null, swatch: d.swatch,
      foundIn: foundIn(kind),
    });
  }
  return { heroes, enemies };
}
const FORGE_INDEX = buildForgeIndex(LOADOUTS, ENEMY_TYPES, DRAGON_TYPES,
  (typeof GameMaps !== 'undefined' && GameMaps.MAPS) || []);
if (window.__dk3forge) window.__dk3forge.INDEX = FORGE_INDEX;
/* FORGE INDEX DATA END */
// The Forge uses the same equipped rigs as gameplay, never a second model list.
window.__dk3forge.createPreview = function (entry) {
  if (!entry || !MODELS || !Object.keys(MODELS).length) return null;
  const lo = LOADOUTS.find(item => item.id === entry.id && item.heroName);
  if (lo) {
    const character = makeCharacter(MODELS[lo.model], lo.height, lo.tint, lo.weapon);
    playAction(character, resolveRig(MODELS[lo.model], lo.rig).idle);
    return { object: character.wrap, update: dt => character.mixer.update(dt),
      dispose: () => character.dispose() };
  }
  const enemy = ENEMY_TYPES[entry.id];
  if (enemy) {
    const model = MODELS[enemy.model];
    const character = model ? makeCharacter(model, enemy.height, enemy.tint,
      ['wolf', 'bear', 'orcNew', 'reaverNew'].includes(enemy.model) ? null : enemy.weapon)
      : enemy.creature ? CreatureFactory.create(enemy.creature)
      : makeCharacter(MODELS[enemy.model === 'orcNew' ? 'soldier' : 'brute'],
        enemy.height, enemy.tint, enemy.weapon);
    if (model) playAction(character, resolveRig(model, enemy.rig || RIG_HUMAN).idle);
    return { object: character.wrap,
      update: dt => character.update ? character.update(dt, state.time) : character.mixer.update(dt),
      dispose: () => character.dispose() };
  }
  if (DRAGON_TYPES[entry.id]) {
    const dragon = createDragonModel(entry.id);
    Toon.applyToObject(dragon.group);
    return { object: dragon.group, update: dt => dragon.update(dt, state.time),
      dispose: () => dragon.dispose() };
  }
  return null;
};

/* Humanoid atlas-rig mapping (all enemies share this skeleton/clip set) */
const Q_ANIM = RIG_HUMAN;

/* ---------------- Waves ---------------- */
function waveComposition(w) {
  const q = GameProgress.waveRoster(w, currentMap.palette.enemies, currentMap.palette.boss);
  const end = (w === 5 || w === 10) ? q.length - 1 : q.length;
  for (let i = end - 1; i > 0; i--) { const j = randInt(0, i); const tmp = q[i]; q[i] = q[j]; q[j] = tmp; }
  return q;
}
function startWave(w) {
  state.wave = w;
  state.spawnQueue = waveComposition(w);
  state.spawnTimer = 0;
  state.waveState = 'spawning';
  state.waveBanner = 2.2;
  updateBanner();
  if (w === 5 || w === 10) AudioSys.roar(); else AudioSys.levelUp();
}
function waveCleared() {
  state.waveState = 'cleared';
  state.waveBanner = 2.0;
  const bonus = 20 + state.wave * 10;
  state.score += bonus;
  addFloater(player.x, 3.2, player.z, 'WAVE ' + state.wave + ' CLEARED  +' + bonus, '#ffd76a', 26);
  updateBanner();
  if (state.wave >= MAX_WAVE) {
    state.screen = 'win';
    if (state.wave >= 10) {
      const progress = GameProgress.complete(GameProgress.read(), selectedMap, state.wave, state.gold);
      GameProgress.save(progress);
      state.goldBanked = true;
    }
    bestScore = Math.max(bestScore, state.score);
    bestWave = Math.max(bestWave, state.wave);
    saveBest();
    showEndScreen(true);
    AudioSys.victory();
  } else {
    setTimeout(() => { if (state.screen === 'play') startWave(state.wave + 1); }, 1600);
  }
}

/* ---------------- Spawning ---------------- */
function spawnEnemy(type) {
  if (type === 'dragon' || type === 'wyrm' || type === 'ice') return spawnDragon(type);
  const t = ENEMY_TYPES[type];
  const imported = MODELS[t.model];
  const replacement = ['wolf', 'bear', 'orcNew', 'reaverNew'].includes(t.model);
  const ch = imported ? makeCharacter(imported, t.height, t.tint, replacement ? null : t.weapon)
    : t.creature ? CreatureFactory.create(t.creature)
    : makeCharacter(MODELS[t.model === 'orcNew' ? 'soldier' : 'brute'], t.height, t.tint, t.weapon);
  if (imported && t.model === 'bear') {
    // The CC0 bear is static; retain contact combat and add a restrained
    // breathing sway instead of pretending it has authored gait clips.
    ch.update = (dt, time) => { ch.root.rotation.z = Math.sin(time * 2) * 0.025; };
  }
  let x, z;
  for (let tries = 0; tries < 16; tries++) {
    const a = rand(0, TAU), d = rand(34, ARENA_R - 4);
    x = player.x + Math.cos(a) * d; z = player.z + Math.sin(a) * d;
    if (Math.hypot(x, z) < ARENA_R - 2 && !inPond(x, z)) break;
  }
  x = clamp(x, -ARENA_R + 2, ARENA_R - 2); z = clamp(z, -ARENA_R + 2, ARENA_R - 2);
  if (inPond(x, z)) { x = 0; z = 30; }
  ch.wrap.position.set(x, 0, z);
  scene.add(ch.wrap);
  const e = {
    type, x, z, r: t.r,
    hp: t.hp * DIFFICULTY.hp * GameProgress.waveMultiplier(DIFFICULTY.name, state.wave),
    maxHp: t.hp * DIFFICULTY.hp * GameProgress.waveMultiplier(DIFFICULTY.name, state.wave),
    speed: t.speed * rand(0.9, 1.1) * GameProgress.waveMultiplier(DIFFICULTY.name, state.wave),
    damage: t.damage * DIFFICULTY.dmg * GameProgress.waveMultiplier(DIFFICULTY.name, state.wave),
    xp: t.xp, gold: t.gold, name: t.name,
    boss: false, char: ch, mixer: ch.mixer,
    anim: ch.update ? Q_ANIM : resolveRig(imported || MODELS[t.model === 'orcNew' ? 'soldier' : 'brute'], t.rig || RIG_HUMAN),
    attackCd: rand(0.2, 0.7), attackTime: 0, strikeTime: 0,
    hitFlash: 0, walkPhase: rand(0, TAU), fireCd: rand(1.5, 3),
    kbX: 0, kbZ: 0, dead: false, animTime: rand(0, 10),
  };
  playAction(ch, e.anim.run);
  enemies.push(e);
  return e;
}
function inPond(x, z) {
  if (!pondInfo) return false;
  const dx = (x - pondInfo.x) / pondInfo.rx, dz = (z - pondInfo.z) / pondInfo.rz;
  return dx * dx + dz * dz < 1;
}
function createDragonModel(kind) {
  const evolved = kind === 'wyrm' && MODELS.dragonEvolved;
  const model = evolved || MODELS.dragonNew;
  if (!model) return DragonFactory.create(kind);
  const ch = makeCharacter(model, kind === 'wyrm' ? 7 : 6, null, null);
  const palettes = {
    dragon: { Main: '#a93e34', Wings: '#54242b', Belly: '#d7a656', Claws: '#261c29' },
    wyrm: { Main: '#e64c19', Wings: '#85201b', Belly: '#ffd064', Claws: '#361910' },
    ice: { Main: '#a9cee6', Wings: '#648eae', Belly: '#e3f4ff', Claws: '#283d54' },
  };
  // The exported GLB has unnamed materials; its four authored base colours
  // identify body, wings, belly and claws after toon conversion.
  const materialSlot = { '0c0203': 'Main', '030303': 'Wings',
    '533905': 'Belly', '020202': 'Claws' };
  if (!evolved) ch.root.traverse(o => {
    if (o.isMesh && o.material?.color) {
      const name = materialSlot[o.material.color.getHexString()];
      if (palettes[kind][name]) o.material.color.set(palettes[kind][name]);
    }
  });
  playAction(ch, evolved ? 'CharacterArmature|Flying_Idle' : 'Dragon_Flying');
  return { group: ch.wrap, update: dt => ch.mixer.update(dt), dispose: ch.dispose,
    imported: true };
}
function spawnDragon(kind) {
  const rig = createDragonModel(kind);
  const dragon = rig.group;
  Toon.applyToObject(dragon);
  if (rig.parts) rig.parts.bodyMat = Toon.toonMaterial(rig.bodyMat);
  Toon.addOutlines(dragon, 0.022);
  dragon.position.set(0, 0.9, -ARENA_R * 0.6);
  scene.add(dragon);

  const dt = DRAGON_TYPES[kind] || DRAGON_TYPES.dragon;
  const e = {
    type: kind, x: dragon.position.x, z: dragon.position.z,
    r: dt.r,
    hp: dt.hp, maxHp: dt.hp,
    speed: dt.speed, damage: dt.damage,
    xp: dt.xp, gold: dt.gold,
    name: dt.name,
    boss: true, mesh: dragon, rig, bobPhase: rand(0, TAU),
    hitFlash: 0, walkPhase: 0, fireCd: 1.2,
    dash: DIFFICULTY.name === 'Hard' ? GameProgress.createDragonDash() : null,
    kbX: 0, kbZ: 0, dead: false, animTime: 0,
  };
  const scaling = GameProgress.waveMultiplier(DIFFICULTY.name, state.wave);
  e.hp *= DIFFICULTY.hp * scaling; e.maxHp = e.hp;
  e.damage *= DIFFICULTY.dmg * scaling;
  e.speed *= scaling;
  state.bossRef = e;
  enemies.push(e);
  return e;
}

/* ---------------- Combat ---------------- */
function addFloater(x, y, z, text, color, size) {
  const el = document.createElement('div');
  el.className = 'floater';
  el.textContent = text;
  el.style.color = color || '#fff';
  el.style.fontSize = (size || 16) + 'px';
  ui.floaters.appendChild(el);
  floaters.push({ el, x, y, z, vy: 2.4, life: 1.25 });
}
function updateFloaters(dt) {
  const v = new THREE.Vector3();
  for (const f of floaters) {
    f.y += f.vy * dt; f.vy *= 0.96; f.life -= dt;
    v.set(f.x, f.y, f.z).project(camera);
    const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
    f.el.style.transform = 'translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px) translate(-50%,-50%)';
    f.el.style.opacity = String(clamp(f.life / 1.25, 0, 1));
  }
  const before = floaters.length;
  floaters = floaters.filter(f => f.life > 0);
  if (floaters.length !== before) {
    // remove dead nodes
    const alive = new Set(floaters.map(f => f.el));
    ui.floaters.querySelectorAll('.floater').forEach(n => { if (!alive.has(n)) n.remove(); });
  }
}
function burst(x, y, z, color, n, speed) {
  for (let i = 0; i < (n || 10); i++) {
    const a = rand(0, TAU), s = rand(2, speed || 7);
    const mat = new THREE.MeshBasicMaterial({ color });
    const m = new THREE.Mesh(new THREE.SphereGeometry(rand(0.09, 0.2), 6, 6), mat);
    m.position.set(x, y, z);
    scene.add(m);
    particles.push({ mesh: m, x, y, z, vx: Math.cos(a) * s, vy: rand(1, 5), vz: Math.sin(a) * s, life: rand(0.4, 0.85), maxLife: 0.85 });
  }
}
function updateParticles(dt) {
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vy -= 12 * dt; p.life -= dt;
    p.mesh.position.set(p.x, Math.max(0.08, p.y), p.z);
    p.mesh.material.opacity = clamp(p.life / p.maxLife, 0, 1);
    p.mesh.material.transparent = true;
  }
  const keep = [];
  for (const p of particles) {
    if (p.life <= 0) { scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose(); }
    else keep.push(p);
  }
  particles = keep;
}
function damageEnemy(e, dmg, knockAngle) {
  e.hp -= dmg;
  e.hitFlash = 0.12;
  const kb = e.boss ? 1.2 : 6;
  e.kbX += Math.sin(knockAngle) * kb;
  e.kbZ += Math.cos(knockAngle) * kb;
  addFloater(e.x, 2.6, e.z, String(Math.round(dmg)), '#ffe08a', 17);
  const mesh = e.boss ? e.mesh : e.char.root;
  flashMesh(mesh, 0xffffff, 0.12);
  burst(e.x, 1.4, e.z, e.boss ? 0xff9f43 : 0xffe08a, 6, 5);
   if (e.hp <= 0) killEnemy(e); else {
     AudioSys.hit();
     if (e.char && e.char.hurt) e.char.hurt();
     if (e.char && !e.char.update) {
       e.attackTime = 0; e.strikeTime = 0;
       playAction(e.char, e.anim.hit, { loop: false, restart: true, fade: 0.06 });
     }
   }
}
function flashMesh(root, color, dur) {
  root.traverse(o => {
    if (o.isMesh && o.material && o.material.emissive) {
      const prev = o.material.emissive.getHex();
      o.material.emissive.setHex(color);
      setTimeout(() => { o.material.emissive.setHex(prev); }, dur * 1000);
    }
  });
}
function killEnemy(e) {
  if (e.dead) return;
  e.dead = true;
  state.kills++;
  state.score += e.boss ? 1000 : 50 + state.wave * 5;
  state.gold += e.gold;
  gainXP(e.xp);
  if (ability && ability.id === 'scout') {
    // Hunter & Prey: each kill the wolves make restores 2 health to the hero.
    player.hp = Math.min(player.maxHp, player.hp + 2);
    addFloater(player.x, 2.6, player.z, '+2', '#7dffb0', 15);
  }
  burst(e.x, 1.6, e.z, e.boss ? 0xff6b35 : 0xa86a3a, e.boss ? 30 : 12, 8);
  shake(e.boss ? 0.5 : 0.18);
  AudioSys.enemyDie();
  addFloater(e.x, 2.2, e.z, '+' + e.gold + 'g', '#ffd700', 15);
  // remove from scene after death anim
  const ch = e.char;
  if (ch) {
    if (ch.die) ch.die();
    const death = playAction(ch, e.anim.death, { loop: false, restart: true, fade: 0.1 });
    corpses.push({ char: ch, life: death ? death.getClip().duration + 0.2 : 1.2 });
  } else if (e.mesh) {
    // dragon death: burst + sink
    burst(e.x, 3, e.z, 0xff6b35, 40, 10);
    setTimeout(() => {scene.remove(e.mesh);e.rig.dispose();}, 900);
  }
  if (e.boss) {
    for (let i = 0; i < 6; i++) spawnCoin(e.x + rand(-4, 4), e.z + rand(-4, 4), 15);
    spawnPotion(e.x, e.z);
  } else {
    if (Math.random() < 0.35) spawnCoin(e.x, e.z, randInt(3, 8));
    if (Math.random() < 0.06 && player.potions < player.maxPotions) spawnPotion(e.x, e.z);
  }
}
function gainXP(amount) {
  player.xp += amount;
  while (player.xp >= player.xpNext) {
    player.xp -= player.xpNext;
    player.level++;
    player.xpNext = Math.floor(player.xpNext * 1.35) + 15;
    player.maxHp += 18; player.damage += 5;
    player.hp = Math.min(player.maxHp, player.hp + Math.floor(player.maxHp * 0.35));
    addFloater(player.x, 3.6, player.z, 'LEVEL UP!', '#7dffb0', 26);
    burst(player.x, 1.6, player.z, 0x7dffb0, 24, 8);
    AudioSys.levelUp();
  }
}
function damagePlayer(dmg) {
  if (player.invuln > 0 || player.dashTime > 0) return;
  if (ability && ability.id === 'classic') return; // Divine Shield: no damage while active
  if (ability && ability.id === 'auricf') return; // Vanish: enemies cannot see or reach the hero
  let reduced = dmg * (1 - currentDefence());
  if (ability && ability.id === 'auric') reduced *= 0.5; // Stone Berserker halves received damage
  const amount = Math.max(1, Math.round(reduced));
  if (ability && ability.id === 'sentinel') {
    // Life Barrier: enemy damage heals the hero instead.
    player.hp = Math.min(player.maxHp, player.hp + amount);
    addFloater(player.x, 2.6, player.z, '+' + amount, '#7dffb0', 15);
    player.invuln = 0.8;
    return;
  }
  player.hp -= amount;
  player.invuln = 0.8;
  player.hurtFlash = 0.3;
  ui.hurtVin.classList.add('on');
  setTimeout(() => ui.hurtVin.classList.remove('on'), 260);
  shake(0.35);
  AudioSys.hurt();
  burst(player.x, 1.6, player.z, 0xff6b6b, 10, 7);
    const hit = player.character && player.anim && player.character.actions[player.anim.hit];
    if (hit) {
      player.attackAnim = 0; player.strikeTime = 0;
      playAction(player.character, player.anim.hit, { loop: false, restart: true,
        fade: 0.06, speed: hit.getClip().duration / 0.3 });
    }
  if (player.hp <= 0) {
    player.hp = 0;
    state.screen = 'over';
    bestScore = Math.max(bestScore, state.score);
    bestWave = Math.max(bestWave, state.wave);
    saveBest();
    bankMatchGold();
    showEndScreen(false);
    AudioSys.gameOver();
  }
}
function usePotion() {
  if (player.potions <= 0 || player.hp >= player.maxHp || state.screen !== 'play') return;
  player.potions--;
  player.hp = Math.min(player.maxHp, player.hp + Math.floor(player.maxHp * 0.55));
  addFloater(player.x, 3.4, player.z, '+' + Math.floor(player.maxHp * 0.55), '#7dffb0', 22);
  burst(player.x, 1.6, player.z, 0xff4d6d, 12, 6);
  AudioSys.potion();
}
function shake(mag) { if (!state.reduceMotion) state.shake = Math.max(state.shake, mag); }

/* ---------------- Pickups ---------------- */
const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16);
const coinMat = new THREE.MeshStandardMaterial({ color: 0xffd700, roughness: 0.25, metalness: 0.85, emissive: 0x664400, emissiveIntensity: 0.7 });
const potionGeo = new THREE.SphereGeometry(0.45, 10, 10);
const potionMat = new THREE.MeshStandardMaterial({ color: 0xff4d6d, roughness: 0.3, emissive: 0x5a0a1e, emissiveIntensity: 0.8 });
function spawnCoin(x, z, value) {
  const m = new THREE.Mesh(coinGeo, coinMat);
  m.position.set(x, 0.75, z); m.castShadow = true; scene.add(m);
  pickups.push({ mesh: m, kind: 'coin', x, z, value, bob: rand(0, TAU), life: 14 });
}
function spawnPotion(x, z) {
  const m = new THREE.Mesh(potionGeo, potionMat);
  m.position.set(x, 0.8, z); m.castShadow = true; scene.add(m);
  pickups.push({ mesh: m, kind: 'potion', x, z, bob: rand(0, TAU), life: 14 });
}
function updatePickups(dt) {
  for (const pk of pickups) {
    pk.life -= dt; pk.bob += dt * 3;
    pk.mesh.position.y = 0.75 + Math.sin(pk.bob) * 0.22;
    pk.mesh.rotation.y += dt * 2;
    const d = Math.hypot(pk.x - player.x, pk.z - player.z);
    if (d < 4.5) {
      pk.x = lerp(pk.x, player.x, 0.14); pk.z = lerp(pk.z, player.z, 0.14);
      pk.mesh.position.set(pk.x, pk.mesh.position.y, pk.z);
    }
    if (d < 1.6) {
      if (pk.kind === 'coin') { state.gold += pk.value; state.score += pk.value * 10; AudioSys.coin(); addFloater(pk.x, 1.8, pk.z, '+' + pk.value + 'g', '#ffd700', 14); }
      else if (player.potions < player.maxPotions) { player.potions++; addFloater(pk.x, 1.8, pk.z, '+Potion', '#ff7d9c', 15); AudioSys.potion(); }
      else { state.score += 150; addFloater(pk.x, 1.8, pk.z, '+150', '#ffd700', 13); }
      pk.life = 0;
    }
  }
  const keep = [];
  for (const pk of pickups) { if (pk.life <= 0) scene.remove(pk.mesh); else keep.push(pk); }
  pickups = keep;
}

/* ---------------- Fireballs ---------------- */
const fireGeo = new THREE.SphereGeometry(0.42, 12, 12);
function disposeProjectile(p) {
  scene.remove(p.mesh);
  if (p.owner === 'hero') {
    p.mesh.traverse(o => {
      if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); }
    });
  } else {
    p.mesh.material.dispose(); // fireGeo is shared by dragon shots
  }
}
function spawnHeroProjectile(weapon, facing, mult = 1) {
  const stats = currentStats();
  const arrow = weapon === 'crossbow';
  const mesh = new THREE.Group();
  const shaft = new THREE.Mesh(
    arrow ? new THREE.CylinderGeometry(0.075, 0.075, 1.1, 6)
      : new THREE.SphereGeometry(0.45, 16, 12), // a smaller fireball
    new THREE.MeshBasicMaterial({ color: arrow ? 0xe5f4ff : 0xff8438 }));
  mesh.add(shaft);
  if (arrow) {
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.48, 6),
      new THREE.MeshBasicMaterial({ color: 0xb9ebff }));
    tip.position.y = 0.74;
    mesh.add(tip);
  }
  // Authored primitive points along +Y; face the horizontal travel vector.
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing)));
  mesh.position.set(player.x + Math.sin(facing) * 1.1, 1.5,
    player.z + Math.cos(facing) * 1.1);
  scene.add(mesh);
  const speed = arrow ? 32 : 15;
  projectiles.push({ mesh, owner: 'hero', kind: weapon,
    x: mesh.position.x, z: mesh.position.z,
    vx: Math.sin(facing) * speed, vz: Math.cos(facing) * speed,
    r: arrow ? 0.4 : 0.7, damage: (stats.attackDamage + (player.level - 1) * 5) * mult,
    life: stats.attackRange / speed, range: stats.attackRange,
    travelled: 0, hits: new Set(), trail: 0 });
  if (!arrow) AudioSys.fireball();
}
function updateHeroProjectiles(p, dt) {
  const fromX = p.x, fromZ = p.z;
  const step = Math.hypot(p.vx, p.vz) * dt;
  p.x += p.vx * dt; p.z += p.vz * dt;
  p.travelled += step;
  p.life -= dt;
  if (p.kind === 'staff') {
    p.r = Math.min(2.4, 0.7 + p.travelled * 0.22);
    p.mesh.scale.setScalar(p.r / 0.7);
  }
  p.mesh.position.set(p.x, 1.5, p.z);
  // Swept XZ collision avoids tunnelling through small enemies at low FPS.
  for (const e of enemies) {
    if (e.dead || p.hits.has(e)) continue;
    const dx = p.x - fromX, dz = p.z - fromZ;
    const t = clamp(((e.x - fromX) * dx + (e.z - fromZ) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const distance = Math.hypot(e.x - (fromX + t * dx), e.z - (fromZ + t * dz));
    if (distance > e.r + p.r) continue;
    damageEnemy(e, p.damage, Math.atan2(p.vx, p.vz));
    p.hits.add(e);
    burst(e.x, 1.5, e.z, p.kind === 'staff' ? 0xff8438 : 0xb9ebff, 7, 4);
    if (p.kind === 'crossbow') { p.life = 0; break; }
  }
  if (p.travelled >= p.range || Math.hypot(p.x, p.z) > ARENA_R + 8) p.life = 0;
}
function fireFireball(e, ang) {
  const isWyrm = e.type === 'wyrm', isIce = e.type === 'ice';
  const mat = new THREE.MeshBasicMaterial({ color: isIce ? 0x9ce8ff : 0xffb03a });
  const m = new THREE.Mesh(fireGeo, mat);
  m.scale.setScalar(isWyrm ? 1.5 : isIce ? 1.3 : 1.1);
  const speed = isWyrm ? 17 : isIce ? 15 : 13;
  m.position.set(e.x + Math.sin(ang) * 2, 3.2, e.z + Math.cos(ang) * 2);
  scene.add(m);
  projectiles.push({ mesh: m, owner: 'enemy', x: m.position.x, z: m.position.z, vx: Math.sin(ang) * speed, vz: Math.cos(ang) * speed, r: isWyrm ? 0.75 : isIce ? 0.62 : 0.5, damage: isWyrm ? 26 : isIce ? 23 : 18, life: 4.2, trail: 0 });
  AudioSys.fireball();
}
function updateProjectiles(dt) {
  for (const p of projectiles) {
    if (p.owner === 'hero') { updateHeroProjectiles(p, dt); continue; }
    p.x += p.vx * dt; p.z += p.vz * dt; p.life -= dt; p.trail += dt;
    p.mesh.position.set(p.x, p.mesh.position.y, p.z);
    if (p.trail > 0.03) {
      p.trail = 0;
      burst(p.x, p.mesh.position.y, p.z, 0xff6b35, 1, 1.2);
    }
    if (p.owner === 'enemy' && Math.hypot(p.x - player.x, p.z - player.z) < p.r + player.r) {
      damagePlayer(p.damage); p.life = 0;
      burst(p.x, 1.4, p.z, 0xff9f43, 10, 6);
    }
    if (Math.hypot(p.x, p.z) > ARENA_R + 8) p.life = 0;
  }
  const keep = [];
  for (const p of projectiles) { if (p.life <= 0) disposeProjectile(p); else keep.push(p); }
  projectiles = keep;
}

/* ---------------- Input: touch and desktop pointer drag ---------------- */

const touch = { joyId: -1, joyBaseX: 0, joyBaseY: 0, joyX: 0, joyY: 0 };
const JOY_R = 62;
const JOYSTICK_ZONE = 0.45; // left 45% of the screen is the move zone; right side is buttons
function canvasPos(t) { const r = renderer.domElement.getBoundingClientRect(); return { x: t.clientX - r.left, y: t.clientY - r.top }; }
function inCircle(p, c) { const dx = p.x - c.x, dy = p.y - c.y; return dx * dx + dy * dy <= c.r * c.r; }
// hit zones are read from the live DOM buttons so JS always matches CSS (incl. safe-area offsets)
const btnZone = (id) => { const el = document.getElementById(id); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 + 10 }; };
const attackBtn = () => btnZone('btnAttack');
const dashBtn   = () => btnZone('btnDash');
const potionBtn = () => btnZone('btnPotion');
const abilityBtn = () => btnZone('btnAbility');

renderer.domElement.addEventListener('touchstart', onTouchStart, { passive: false });
renderer.domElement.addEventListener('touchmove',  onTouchMove,  { passive: false });
renderer.domElement.addEventListener('touchend',   onTouchEnd,   { passive: false });
renderer.domElement.addEventListener('touchcancel', onTouchEnd,  { passive: false });
// Touch uses its original multi-touch path. Pointer events add mouse/pen drag
// support to the same joystick without processing a touch twice.
renderer.domElement.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch' || e.button !== 0 || state.screen !== 'play' || touch.joyId !== -1) return;
  const p = canvasPos(e);
  if (p.x >= window.innerWidth * JOYSTICK_ZONE) return;
  e.preventDefault();
  touch.joyId = 'pointer:' + e.pointerId;
  touch.joyBaseX = p.x; touch.joyBaseY = p.y;
  touch.joyX = 0; touch.joyY = 0;
  renderer.domElement.setPointerCapture(e.pointerId);
  showJoystick(p.x, p.y, p.x, p.y);
});
renderer.domElement.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch' || touch.joyId !== 'pointer:' + e.pointerId) return;
  e.preventDefault();
  const p = canvasPos(e);
  let dx = p.x - touch.joyBaseX, dy = p.y - touch.joyBaseY;
  const len = Math.hypot(dx, dy);
  if (len > JOY_R) { dx = dx / len * JOY_R; dy = dy / len * JOY_R; }
  touch.joyX = dx / JOY_R; touch.joyY = dy / JOY_R;
  showJoystick(touch.joyBaseX, touch.joyBaseY, touch.joyBaseX + dx, touch.joyBaseY + dy);
});
const endPointerMove = e => {
  if (touch.joyId !== 'pointer:' + e.pointerId) return;
  touch.joyId = -1; touch.joyX = 0; touch.joyY = 0;
  hideJoystick();
};
renderer.domElement.addEventListener('pointerup', endPointerMove);
renderer.domElement.addEventListener('pointercancel', endPointerMove);
renderer.domElement.addEventListener('lostpointercapture', endPointerMove);
function onTouchStart(e) {
  e.preventDefault(); AudioSys.unlock();
  if (state.screen !== 'play') return;
  for (const t of e.changedTouches) {
    const p = canvasPos(t);
    if (inCircle(p, attackBtn())) { tryAttack(); continue; }
    if (inCircle(p, dashBtn())) { tryDash(); continue; }
    if (inCircle(p, potionBtn())) { usePotion(); continue; }
    if (inCircle(p, abilityBtn())) { tryAbility(); continue; }
    if (touch.joyId === -1 && p.x < window.innerWidth * JOYSTICK_ZONE) {
      touch.joyId = t.identifier; touch.joyBaseX = p.x; touch.joyBaseY = p.y; touch.joyX = 0; touch.joyY = 0;
      showJoystick(p.x, p.y, p.x, p.y);
    }
  }
}
function onTouchMove(e) {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === touch.joyId) {
      const p = canvasPos(t);
      let dx = p.x - touch.joyBaseX, dy = p.y - touch.joyBaseY;
      const len = Math.hypot(dx, dy);
      if (len > JOY_R) { dx = dx / len * JOY_R; dy = dy / len * JOY_R; }
      touch.joyX = dx / JOY_R; touch.joyY = dy / JOY_R;
      showJoystick(touch.joyBaseX, touch.joyBaseY, touch.joyBaseX + dx, touch.joyBaseY + dy);
    }
  }
}
function onTouchEnd(e) {
  e.preventDefault();
  for (const t of e.changedTouches) if (t.identifier === touch.joyId) { touch.joyId = -1; touch.joyX = 0; touch.joyY = 0; hideJoystick(); }
}
function showJoystick(bx, by, nx, ny) {
  const base = document.getElementById('joyBase'), nub = document.getElementById('joyNub');
  if (!base || !nub) return;
  base.style.left = bx + 'px'; base.style.top = by + 'px'; base.style.bottom = 'auto';
  base.style.transform = 'translate(-50%, -50%)';
  nub.style.left = nx + 'px'; nub.style.top = ny + 'px'; nub.style.bottom = 'auto';
  nub.style.transform = 'translate(-50%, -50%)';
}
function hideJoystick() {
  const base = document.getElementById('joyBase'), nub = document.getElementById('joyNub');
  for (const el of [base, nub]) {
    if (!el) continue;
    el.style.removeProperty('left'); el.style.removeProperty('top');
    el.style.removeProperty('bottom'); el.style.removeProperty('transform');
  }
}
document.addEventListener('contextmenu', e => e.preventDefault());
function moveInput() {
  let dx = 0, dz = 0;
  if (touch.joyId !== -1) { dx += touch.joyX; dz += touch.joyY; }
  const len = Math.hypot(dx, dz);
  if (len > 1) { dx /= len; dz /= len; }
  return { x: dx, z: dz, active: len > 0.12 };
}

function tryAttack() {
  if (state.screen !== 'play') return;
  if (player.attackCd > 0) return;
  if (ability && ability.id === 'auricf') breakVanish();
  player.attackCd = currentStats().attackCooldown;
  player.attackAnim = currentStats().attackCooldown;
  player.strikeTime = 0.15;
  AudioSys.slash();
  const ch = player.character;
  if (ch && player.anim) {
    const name = player.anim.attack;
    const action = ch.actions[name];
    if (action) playAction(ch, name, { loop: false, restart: true, fade: 0.06,
      speed: action.getClip().duration / player.attackAnim });
  }
}
function performPlayerStrike() {
  const stealthMult = abilityState.stealthStrike ? 2 : 1; // Vanish break: +100% attack hit
  abilityState.stealthStrike = false;
  const weapon = getLoadout().weapon;
  if (weapon === 'crossbow' || weapon === 'staff') {
    spawnHeroProjectile(weapon, player.facing, stealthMult);
    return;
  }
  const range = currentStats().attackRange, arc = 2.1;
  for (const e of enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - player.x, e.z - player.z);
    if (d > range + e.r) continue;
    const ang = angleTo(player.x, player.z, e.x, e.z);
    if (Math.abs(angleDiff(ang, player.facing)) < arc / 2 + 0.4)
      damageEnemy(e, (currentStats().attackDamage + (player.level - 1) * 5) * stealthMult, ang);
  }
  // Weapon-aware strike flourish: melee arc, bolt trail or spell burst.
  slashFlash(player.facing);
}
let slashFx = null;
function slashFlash(facing) {
  if (slashFx) { scene.remove(slashFx); slashFx.material.dispose(); slashFx = null; }
  const weapon = getLoadout().weapon;
  const ranged = weapon === 'crossbow' || weapon === 'staff';
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  if (weapon === 'crossbow') {
    const grad = g.createLinearGradient(4, 32, 124, 32);
    grad.addColorStop(0, 'rgba(170,230,255,0)');
    grad.addColorStop(0.5, 'rgba(220,246,255,0.9)');
    grad.addColorStop(1, 'rgba(255,255,255,1)');
    g.strokeStyle = grad; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(4, 32); g.lineTo(124, 32); g.stroke();
  } else if (weapon === 'staff') {
    const glow = g.createRadialGradient(64, 32, 2, 64, 32, 30);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.35, 'rgba(140,255,210,0.85)');
    glow.addColorStop(1, 'rgba(90,200,255,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(64, 32, 30, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(190,255,235,0.9)'; g.lineWidth = 2;
    g.beginPath(); g.arc(64, 32, 20, 0, Math.PI * 2); g.stroke();
  } else {
    g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 12; g.lineCap = 'round';
    g.beginPath(); g.arc(64, 60, 46, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const geo = ranged
    ? new THREE.PlaneGeometry(weapon === 'staff' ? 2.8 : 3.6, weapon === 'staff' ? 1.4 : 0.4)
    : new THREE.PlaneGeometry(4.4, 2.2);
  slashFx = new THREE.Mesh(geo, mat);
  if (weapon === 'staff') {
    slashFx.position.set(player.x + Math.sin(facing) * 3.2, 1.5, player.z + Math.cos(facing) * 3.2);
  } else if (weapon === 'crossbow') {
    slashFx.position.set(player.x + Math.sin(facing) * 2.5, 1.45, player.z + Math.cos(facing) * 2.5);
  } else {
    slashFx.position.set(player.x + Math.sin(facing) * 2.1, 1.6, player.z + Math.cos(facing) * 2.1);
  }
  // Billboard the flourish so it never turns edge-on to the camera, then tilt it
  // in screen space so the arc still opens along the hero's facing direction.
  slashFx.quaternion.copy(camera.quaternion);
  const dir = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing));
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const sx = dir.dot(right), sy = dir.dot(up);
  // Facing straight into or out of the screen has no meaningful screen direction.
  const screenAngle = Math.hypot(sx, sy) > 0.01 ? Math.atan2(sy, sx) : Math.PI / 2;
  slashFx.rotateZ(weapon === 'staff' ? 0 : weapon === 'crossbow' ? screenAngle : screenAngle - Math.PI / 2);
  scene.add(slashFx);
  setTimeout(() => {
    if (slashFx) {
      scene.remove(slashFx);
      slashFx.material.dispose();
      slashFx.material.map.dispose();
      slashFx = null;
    }
  }, ranged ? 260 : 200);
}
function tryDash() {
  if (state.screen !== 'play' || player.dashCd > 0) return;
  const mv = moveInput();
  let dir = player.facing;
  if (mv.active) dir = Math.atan2(mv.x, mv.z);
  player.dashDir = dir;
  player.dashTime = 0.17;
  player.dashCd = 1.15;
  AudioSys.dash();
  const ch = player.character;
  if (ch && player.anim) playAction(ch, player.anim.run, { fade: 0.06, speed: 1.65 });
  burst(player.x, 1.1, player.z, 0xcfe8ff, 8, 5);
}

/* ---------------- Reset / end ---------------- */
function startGame() {
  if (!GameProgress.isUnlocked(GameProgress.read(), selectedMap)) setMap('highland');
  AudioSys.unlock();
  $('pauseScreen').classList.add('hidden');
  $('btnPause').setAttribute('aria-expanded', 'false');
  for (const corpse of corpses) { scene.remove(corpse.char.wrap); corpse.char.dispose(); }
  corpses = [];
  // clear world entities
  for (const e of enemies) { if(e.dead)continue; if (e.char) e.char.dispose(); else if (e.mesh) {scene.remove(e.mesh);e.rig.dispose();} }
  for (const p of projectiles) disposeProjectile(p);
  for (const p of particles) scene.remove(p.mesh);
  for (const pk of pickups) scene.remove(pk.mesh);
  for (const f of floaters) f.el.remove();
  enemies = []; projectiles = []; particles = []; pickups = []; floaters = [];
  resetAbility();

  state.screen = 'play';
  state.time = 0; state.shake = 0;
  state.wave = 0; state.waveState = 'idle'; state.spawnQueue = []; state.spawnTimer = 0; state.waveBanner = 0; state.bossRef = null;
  state.score = 0; state.gold = 0; state.kills = 0; state.goldBanked = false;
  player.x = 0; player.z = 0;
  player.hp = getLoadout().stats.maxHp; player.maxHp = player.hp; player.level = 1; player.xp = 0; player.xpNext = 40;
  player.damage = getLoadout().stats.attackDamage; player.facing = Math.PI; player.attackCd = 0; player.attackAnim = 0; player.strikeTime = 0;
  player.dashCd = 0; player.dashTime = 0; player.potions = DIFFICULTY.potions; player.invuln = 0; player.hurtFlash = 0; player.moving = false;
  buildPlayerCharacter();
  ui.menu.classList.add('hidden');
  ui.endScreen.classList.add('hidden');
  startWave(1);
}
function showEndScreen(win) {
  ui.endTitle.textContent = win ? 'VICTORY!' : 'YOU HAVE FALLEN';
  ui.endSub.textContent = win ? 'Stage cleared! Gold banked toward the next battlefield.' : 'The horde claims another knight… but your gold is kept.';
  ui.endTitle.style.color = win ? '#ffd76a' : '#ff8a8a';
  ui.statWave.textContent = state.wave + ' / ' + MAX_WAVE;
  ui.statScore.textContent = String(state.score);
  ui.statGold.textContent = String(state.gold);
  ui.statKills.textContent = String(state.kills);
  ui.statBest.textContent = String(bestScore);
  ui.endScreen.classList.remove('hidden');
}

/* ============================================================
   HERO ABILITIES — runtime state and per-ability updates
   (the ABILITIES table lives in the Forge Index data block)
   ============================================================ */
let abilityCd = 0;      // seconds until the ability can be cast again
let ability = null;     // { id, left, def } for the active ability
const abilityState = {
  divineShield: null,   // { mesh, radius, hit: Set }
  lifeBarrier: null,    // { mesh, radius, tick }
  wolves: [],
  vanishRegen: 0,
  vanishMats: null,     // swapped hero materials while Vanish is active
  stealthStrike: false, // the next hit after Vanish breaks deals double damage
  berserkScale: 0,      // hero root scale saved by Stone Berserker
  berserkMats: null,    // swapped hero materials while Stone Berserker is active
  breakDefence: 0,
};

function currentStats() {
  const s = getLoadout().stats;
  if (ability && ability.id === 'auric') {
    return { ...s, moveSpeed: s.moveSpeed * 0.05, attackCooldown: s.attackCooldown * 1.15, attackDamage: s.attackDamage * 1.15 };
  }
  return s;
}
function currentDefence() {
  if (abilityState.breakDefence > 0) return 0.03;
  return currentStats().defence;
}
function tryAbility(id) {
  if (state.screen !== 'play') return false;
  id = id || getLoadout().id;
  if (abilityCd > 0 || ability) return false;
  const a = abilityById(id);
  if (!a) return false;
  ability = { id: a.id, left: a.duration, def: a };
  addFloater(player.x, 2.6, player.z, a.name, '#ffe066', 18);
  if (a.id === 'classic') startDivineShield();
  if (a.id === 'auric') growBerserker();
  if (a.id === 'auricf') startVanish();
  if (a.id === 'scout') startHunterWolves();
  if (a.id === 'sentinel') startLifeBarrier();
  return true;
}
function growBerserker() {
  const ch = player.character;
  if (!ch) return;
  abilityState.berserkScale = ch.root.scale.x;
  ch.root.scale.multiplyScalar(1.08); // Stone Berserker: 8% bigger
  abilityState.berserkMats = [];
  ch.root.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    const base = o.material;
    const stone = base.clone();
    if (stone.color) stone.color.set(0x8d9297); // overall stone-grey tint
    o.material = stone;
    abilityState.berserkMats.push({ mesh: o, base, stone });
  });
}
function shrinkBerserker() {
  const ch = player.character;
  if (ch && abilityState.berserkScale) ch.root.scale.setScalar(abilityState.berserkScale);
  abilityState.berserkScale = 0;
  for (const { mesh, base, stone } of abilityState.berserkMats || []) {
    if (mesh.material === stone) mesh.material = base;
    stone.dispose();
  }
  abilityState.berserkMats = null;
}
function startVanish() {
  const ch = player.character;
  if (!ch) return;
  abilityState.vanishMats = [];
  ch.root.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    const base = o.material;
    const ghost = base.clone();
    ghost.transparent = true;
    ghost.opacity = 0.03; // Vanish: the hero fades to 3% opacity
    ghost.depthWrite = false;
    o.material = ghost;
    abilityState.vanishMats.push({ mesh: o, base, ghost });
  });
}
function endVanish() {
  for (const { mesh, base, ghost } of abilityState.vanishMats || []) {
    if (mesh.material === ghost) mesh.material = base;
    ghost.dispose();
  }
  abilityState.vanishMats = null;
}
function endAbility() {
  const a = ability;
  if (a && a.id === 'classic' && abilityState.divineShield) {
    scene.remove(abilityState.divineShield.mesh);
    abilityState.divineShield = null;
  }
  if (a && a.id === 'sentinel' && abilityState.lifeBarrier) {
    scene.remove(abilityState.lifeBarrier.mesh);
    abilityState.lifeBarrier = null;
  }
  if (a && a.id === 'auric') shrinkBerserker();
  if (a && a.id === 'auricf') endVanish();
  clearWolves();
  ability = null;
  if (a) abilityCd = a.def.cooldown;
}
function breakVanish() {
  if (!ability || ability.id !== 'auricf') return false;
  abilityState.stealthStrike = true; // the breaking hit deals double damage
  endAbility();
  abilityState.breakDefence = 4;
  return true;
}
function makeBarrierMesh(radius, color) {
  // A translucent sphere reads as a visible bubble around the hero.
  const geo = new THREE.SphereGeometry(radius, 32, 20);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 1.1;
  scene.add(m);
  return m;
}
function startDivineShield() {
  abilityState.divineShield = { mesh: makeBarrierMesh(2.6, 0xffe066), radius: 2.6, hit: new Set() };
}
function startLifeBarrier() {
  abilityState.lifeBarrier = { mesh: makeBarrierMesh(3.4, 0x7dffb0), radius: 3.4, tick: 0 };
}
function clearWolves() {
  for (const w of abilityState.wolves) {
    if (w.char) { scene.remove(w.char.wrap); w.char.dispose(); }
  }
  abilityState.wolves = [];
}
const SUMMON_WOLF_SPEED = 4.5 * 1.05; // summoned wolves move 5% faster than before
function makeSummonWolf(x, z) {
  const t = ENEMY_TYPES.wolf;
  const imported = MODELS.wolf;
  const ch = imported ? makeCharacter(imported, t.height, t.tint, null) : null;
  const w = { x, z, r: t.r, speed: SUMMON_WOLF_SPEED, attackCd: rand(0.4, 0.9), dead: false, char: ch, anim: null };
  if (ch) {
    w.anim = resolveRig(imported, t.rig || RIG_HUMAN);
    ch.wrap.position.set(x, 0, z);
    scene.add(ch.wrap);
    playAction(ch, w.anim.run);
  }
  return w;
}
function startHunterWolves() {
  abilityState.wolves = [];
  for (let i = 0; i < 2; i++) {
    const a = rand(0, TAU), d = rand(0.5, 1.5);
    abilityState.wolves.push(makeSummonWolf(player.x + Math.cos(a) * d, player.z + Math.sin(a) * d));
  }
}
function resetAbility() {
  if (ability && ability.id === 'classic' && abilityState.divineShield) {
    scene.remove(abilityState.divineShield.mesh);
    abilityState.divineShield = null;
  }
  if (ability && ability.id === 'sentinel' && abilityState.lifeBarrier) {
    scene.remove(abilityState.lifeBarrier.mesh);
    abilityState.lifeBarrier = null;
  }
  if (ability && ability.id === 'auricf') endVanish();
  if (ability && ability.id === 'auric') shrinkBerserker();
  clearWolves();
  abilityState.breakDefence = 0;
  abilityState.stealthStrike = false;
  ability = null;
  abilityCd = 0;
}
function updateAbility(dt) {
  if (!ability) return;
  if (abilityState.divineShield) abilityState.divineShield.mesh.position.set(player.x, 1.1, player.z);
  if (abilityState.lifeBarrier) abilityState.lifeBarrier.mesh.position.set(player.x, 1.1, player.z);
  if (ability.id === 'classic' && abilityState.divineShield) {
    const b = abilityState.divineShield;
    for (const e of enemies) {
      if (e.dead || b.hit.has(e)) continue;
      if (Math.hypot(e.x - player.x, e.z - player.z) < b.radius) {
        b.hit.add(e);
        damageEnemy(e, currentStats().attackDamage * 0.1, angleTo(player.x, player.z, e.x, e.z));
      }
    }
  }
  if (ability.id === 'sentinel' && abilityState.lifeBarrier) {
    const b = abilityState.lifeBarrier;
    b.tick += dt;
    while (b.tick >= 1) {
      b.tick -= 1;
      for (const e of enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - player.x, e.z - player.z) < b.radius) {
          damageEnemy(e, 5, angleTo(player.x, player.z, e.x, e.z));
        }
      }
      player.hp = Math.min(player.maxHp, player.hp + 5);
    }
  }
  if (ability.id === 'scout') updateHunterWolves(dt);
}
function updateHunterWolves(dt) {  for (const w of abilityState.wolves) {
    if (w.dead) continue;
    w.attackCd = Math.max(0, w.attackCd - dt);
    let best = null, bd = 8;
    for (const e of enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - w.x, e.z - w.z);
      if (d < bd) { bd = d; best = e; }
    }
    if (best) {
      const d = Math.hypot(best.x - w.x, best.z - w.z);
      if (d < w.r + best.r + 0.9) {
        if (w.attackCd <= 0) {
          damageEnemy(best, 30, angleTo(w.x, w.z, best.x, best.z));
          w.attackCd = rand(0.4, 0.9);
        }
      } else {
        const ang = angleTo(w.x, w.z, best.x, best.z);
        w.x += Math.sin(ang) * w.speed * dt;
        w.z += Math.cos(ang) * w.speed * dt;
      }
    }
    if (w.char) {
      w.char.wrap.position.set(w.x, 0, w.z);
      if (best) w.char.wrap.rotation.y = angleTo(w.x, w.z, best.x, best.z);
      if (w.char.mixer) w.char.mixer.update(dt);
    }
  }
}
/* The ability button shows the remaining duration, then a greyed-out
   cooldown countdown until the ability resets. */
let abilityBtnEl = null, abilityTimerEl = null, abilityBtnText = null;
function refreshAbilityButton() {
  if (typeof document === 'undefined') return;
  if (!abilityBtnEl) {
    abilityBtnEl = document.getElementById('btnAbility');
    abilityTimerEl = document.getElementById('abilityTimer');
  }
  if (!abilityBtnEl) return;
  const cooling = !ability && abilityCd > 0;
  const text = ability ? String(Math.ceil(ability.left))
    : abilityCd > 0 ? String(Math.ceil(abilityCd)) : '';
  abilityBtnEl.classList.toggle('cooling', cooling);
  abilityBtnEl.classList.toggle('counting', text !== '');
  if (abilityTimerEl && text !== abilityBtnText) {
    abilityTimerEl.textContent = text;
    abilityBtnText = text;
  }
}

/* ---------------- Update ---------------- */
function update(dt) {
  state.time += dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.4);
  if (state.waveBanner > 0) { state.waveBanner -= dt; if (state.waveBanner <= 0) updateBanner(); }

  player.attackCd = Math.max(0, player.attackCd - dt);
  player.attackAnim = Math.max(0, player.attackAnim - dt);
  if (player.strikeTime > 0) {
    player.strikeTime -= dt;
    if (player.strikeTime <= 0) performPlayerStrike();
  }
  player.dashCd = Math.max(0, player.dashCd - dt);
  player.dashTime = Math.max(0, player.dashTime - dt);
  player.invuln = Math.max(0, player.invuln - dt);
  player.hurtFlash = Math.max(0, player.hurtFlash - dt);

  if (ability) {
    ability.left -= dt;
    if (ability.left <= 0) endAbility();
  }
  abilityCd = Math.max(0, abilityCd - dt);
  refreshAbilityButton();
  if (ability && ability.id === 'auricf') {
    abilityState.vanishRegen += dt;
    while (abilityState.vanishRegen >= 1) {
      player.hp = Math.min(player.maxHp, player.hp + 2);
      abilityState.vanishRegen -= 1;
    }
  }
  if (abilityState.breakDefence > 0) abilityState.breakDefence = Math.max(0, abilityState.breakDefence - dt);

  const mv = moveInput();
  player.moving = mv.active;
  const speed = player.dashTime > 0 ? 21 : currentStats().moveSpeed;
  if (player.dashTime > 0) {
    player.x += Math.sin(player.dashDir) * speed * dt;
    player.z += Math.cos(player.dashDir) * speed * dt;
  } else if (mv.active) {
    player.x += mv.x * speed * dt;
    player.z += mv.z * speed * dt;
     if (player.attackAnim <= 0) player.facing = Math.atan2(mv.x, mv.z);
    player.walkPhase += dt * 11;
  }
  // colliders
  for (const c of colliders) {
    const dx = player.x - c.x, dz = player.z - c.z;
    const d = Math.hypot(dx, dz), minD = c.r + player.r * 0.75;
    if (d < minD && d > 0.001) { player.x += (dx / d) * (minD - d); player.z += (dz / d) * (minD - d); }
  }
  const dc = Math.hypot(player.x, player.z);
  if (dc > ARENA_R - player.r) { player.x *= (ARENA_R - player.r) / dc; player.z *= (ARENA_R - player.r) / dc; }

  // player model: position, rotation, animation state
  const ch = player.character;
  if (ch) {
    ch.wrap.position.set(player.x, 0, player.z);
    ch.wrap.rotation.y = player.facing;
    if (player.anim && player.attackAnim <= 0 && player.hurtFlash <= 0) {
      if (player.dashTime > 0) playAction(ch, player.anim.run, { fade: 0.1, speed: 1.65 });
      else if (mv.active) {
        const magnitude = Math.min(1, Math.hypot(mv.x, mv.z));
        const walking = magnitude < 0.55;
        playAction(ch, walking ? player.anim.walk : player.anim.run, {
          fade: 0.16, speed: walking ? clamp(magnitude * 2.5, 0.65, 1.3) : magnitude * 1.15 });
      }
      else playAction(ch, player.anim.idle, { fade: 0.2 });
    }
    ch.mixer.update(dt);
    // hit flash tint
    const flashOn = player.hurtFlash > 0 || player.invuln > 0.55;
    ch.root.traverse(o => {
      if (o.isMesh && o.material && o.material.emissive) {
        o.material.emissive.setHex(flashOn ? 0x8a1a1a : 0x000000);
      }
    });
  }

  // spawning
  if (state.waveState === 'spawning' || state.waveState === 'fighting') {
    if (state.spawnQueue.length > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        const type = state.spawnQueue.shift();
        spawnEnemy(type);
        state.spawnTimer = (type === 'dragon' || type === 'wyrm') ? 2.5 : clamp(1.35 - state.wave * 0.09, 0.4, 1.35);
        state.waveState = 'fighting';
      }
    } else if (enemies.filter(e => !e.dead).length === 0 && state.waveState !== 'cleared') {
      waveCleared();
    }
  }

  // enemies
  for (const e of enemies) {
    if (e.dead) continue;
    e.animTime = (e.animTime || 0) + dt;
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.x += e.kbX * dt; e.z += e.kbZ * dt;
    e.kbX *= Math.pow(0.001, dt); e.kbZ *= Math.pow(0.001, dt);
    const ang = angleTo(e.x, e.z, player.x, player.z);
    const d = Math.hypot(player.x - e.x, player.z - e.z);
    const vanishActive = ability && ability.id === 'auricf';
    if (e.boss) {
      const dash = e.dash;
      if (dash && !vanishActive) GameProgress.tickDragonDash(dash, dt, player.x, player.z);
      const want = 9;
      const dir = vanishActive ? 0 : dash && dash.phase !== 'waiting' ? 0 : d > want + 2 ? 1 : d < want - 2 ? -0.7 : 0;
      e.x += Math.sin(ang) * e.speed * dir * dt;
      e.z += Math.cos(ang) * e.speed * dir * dt;
      if (dash && dash.phase === 'dashing') {
        const dx = dash.targetX - e.x, dz = dash.targetZ - e.z;
        const length = Math.hypot(dx, dz);
        const step = Math.min(length, Math.max(24, e.speed * 5) * dt);
        if (length > .01) { e.x += dx / length * step; e.z += dz / length * step; }
      }
      const warning = dash && dash.phase === 'warning' ? Math.sin(state.time * 58) * .24 : 0;
      e.mesh.position.set(e.x + warning, 0.9 + Math.sin(state.time * 1.8 + e.bobPhase) * 0.35, e.z);
      e.mesh.rotation.y = ang;
      e.rig.update(dt,state.time+e.bobPhase);
      e.fireCd -= dt;
      if (e.fireCd <= 0 && d < 40 && !vanishActive && (!dash || dash.phase === 'waiting')) { e.fireCd = rand(1.5, 2.3); fireFireball(e, ang); }
    } else {
      // gentle separation
      let sx = 0, sz = 0;
      for (const o of enemies) {
        if (o === e || o.dead || o.boss) continue;
        const dd = Math.hypot(o.x - e.x, o.z - e.z);
        if (dd > 0.001 && dd < e.r + o.r + 0.4) { sx += (e.x - o.x) / dd; sz += (e.z - o.z) / dd; }
      }
      if (!e.char.update) {
        e.attackCd = Math.max(0, e.attackCd - dt);
        e.attackTime = Math.max(0, e.attackTime - dt);
        if (e.strikeTime > 0) {
          e.strikeTime -= dt;
          if (e.strikeTime <= 0 && d < e.r + player.r + 0.9 && !vanishActive) damagePlayer(e.damage);
        }
        if (d < e.r + player.r + 0.65 && e.attackCd <= 0 && e.hitFlash <= 0 && !vanishActive) {
          e.attackCd = 1.05; e.attackTime = 0.65; e.strikeTime = 0.26;
          const action = e.char.actions[e.anim.attack];
          if (action) playAction(e.char, e.anim.attack, { loop: false, restart: true,
            fade: 0.08, speed: action.getClip().duration / 0.65 });
        }
      }
      const advancing = e.char.update || (e.attackTime <= 0 && e.hitFlash <= 0);
      const pace = !e.char.update && e.speed < 3.4 ? 0.85 : 1;
      if (advancing && !vanishActive && d > e.r + player.r + 0.25) {
        e.x += (Math.sin(ang) * e.speed * pace + sx * 2.2) * dt;
        e.z += (Math.cos(ang) * e.speed * pace + sz * 2.2) * dt;
      }
      e.char.wrap.position.set(e.x, 0, e.z);
      e.char.wrap.rotation.y = ang;
      if (e.char && e.char.update) e.char.update(dt, state.time);
      else if (e.mixer) e.mixer.update(dt);
      if (e.mixer && advancing) playAction(e.char, e.speed < 3.4 ? e.anim.walk : e.anim.run,
        { fade: 0.18, speed: clamp(e.speed / (e.speed < 3.4 ? 2.8 : 4.5), 0.7, 1.4) });
    }
    if (!vanishActive && (e.boss || e.char.update) &&
      Math.hypot(player.x - e.x, player.z - e.z) < e.r + player.r) damagePlayer(e.damage);
  }
  enemies = enemies.filter(e => !e.dead);
  if (state.bossRef && state.bossRef.dead) state.bossRef = null;

  updateAbility(dt);
  updateProjectiles(dt);
  updatePickups(dt);
  updateParticles(dt);
  updateFloaters(dt);

  // camera follow
  const lookX = player.x + Math.sin(player.facing) * CAM_LOOK_AHEAD * 3;
  const lookZ = player.z + Math.cos(player.facing) * CAM_LOOK_AHEAD * 3;
  const camTarget = new THREE.Vector3(player.x + CAM_OFFSET.x, CAM_OFFSET.y, player.z + CAM_OFFSET.z);
  camera.position.lerp(camTarget, 1 - Math.pow(0.0015, dt));
  if (state.shake > 0) {
    camera.position.x += (Math.random() - 0.5) * state.shake;
    camera.position.y += (Math.random() - 0.5) * state.shake * 0.6;
    camera.position.z += (Math.random() - 0.5) * state.shake;
  }
  camera.lookAt(lookX, 0.6, lookZ);
  sun.target.position.set(player.x, 0, player.z);
  sun.position.set(player.x + 26, 40, player.z + 16);

  updateHUD();
}

function updateHUD() {
  ui.hpFill.style.width = (clamp(player.hp / player.maxHp, 0, 1) * 100) + '%';
  ui.xpFill.style.width = (clamp(player.xp / player.xpNext, 0, 1) * 100) + '%';
  ui.levelText.textContent = 'Lv ' + player.level;
  ui.potionText.textContent = '×' + player.potions;
  if (ui.potionCount) ui.potionCount.textContent = '×' + player.potions;
  for (let i = 0; i < 3; i++) {
    const dot = document.getElementById('pdot' + i);
    if (dot) dot.style.opacity = i < player.potions ? '1' : '0.18';
  }
  ui.waveText.textContent = 'WAVE ' + state.wave + ' / ' + MAX_WAVE;
  ui.scoreText.textContent = 'Score ' + state.score;
  ui.goldText.textContent = 'Gold ' + state.gold;
  if (state.bossRef && !state.bossRef.dead) {
    ui.bossWrap.classList.remove('hidden');
    ui.bossFill.style.width = (clamp(state.bossRef.hp / state.bossRef.maxHp, 0, 1) * 100) + '%';
    ui.bossName.textContent = state.bossRef.name.toUpperCase();
  } else {
    ui.bossWrap.classList.add('hidden');
  }
}
function updateBanner() {
  if (state.waveBanner > 0) {
    ui.banner.textContent = (state.wave === 5 || state.wave === 10) ? 'DRAGON!' : 'WAVE ' + state.wave;
    ui.banner.classList.remove('hidden');
  } else {
    ui.banner.classList.add('hidden');
  }
}

/* ============================================================
   MAIN LOOP
   ============================================================ */
let lastTs = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  if (!lastTs) lastTs = ts;
  let dt = (ts - lastTs) / 1000; lastTs = ts;
  dt = Math.min(dt, 0.05);
  if (state.screen !== 'paused') {
    for (const corpse of corpses) {
      if (corpse.char.update) corpse.char.update(dt, state.time);
      else corpse.char.mixer.update(dt);
      corpse.life -= dt;
      if (corpse.life <= 0) { scene.remove(corpse.char.wrap); corpse.char.dispose(); }
    }
    corpses = corpses.filter(corpse => corpse.life > 0);
  }
  document.body.classList.toggle('inGame', state.screen === 'play' || state.screen === 'paused');
  if (state.screen === 'play') update(dt);
  else if (state.screen !== 'paused') {
    state.time += dt; updateFloaters(dt); updateParticles(dt);
    if (state.screen === 'menu') {
      playAction(player.character,player.anim.idle);
      player.character.mixer.update(dt);
      const orbit = state.time * .11;
      camera.position.set(Math.sin(orbit) * 19, 8 + Math.sin(orbit * .53) * 2, Math.cos(orbit) * 19);
      camera.lookAt(0, 1.3, 0);
    }
  }
  if (currentMap && currentMap.update) currentMap.update(state.time, player.x, player.z);
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* Paint the HUD medallions in the selected hero's icon-set colours and
   swap the ability glyph to match that hero's ability. */
function applyHudTheme() {
  if (typeof document === 'undefined') return;
  const theme = HERO_HUD[getLoadout().id] || DEFAULT_HUD;
  const style = document.documentElement.style;
  style.setProperty('--set-ring', theme.ring);
  style.setProperty('--set-fill', theme.fill);
  style.setProperty('--set-glass', theme.glass);
  style.setProperty('--set-glyph', theme.glyph);
  style.setProperty('--set-glow', theme.glow);
  const glyph = document.getElementById('abilityGlyph');
  if (glyph) glyph.setAttribute('href', '#' + theme.ability);
  const btn = document.getElementById('btnAbility');
  if (btn) btn.setAttribute('aria-label', theme.name);
}

/* build the forge UI on the menu */
function buildLoadoutUI() {
  const strip = document.getElementById('loadoutStrip');
  const skinName = document.getElementById('skinName');
  if (!strip) return;
  const refresh = () => {
    skinName.textContent = '— ' + getLoadout().label + ' —';
    strip.querySelectorAll('.loaf').forEach(b => b.classList.toggle('active', b.dataset.id === selectedLoadout));
  };
  for (const lo of LOADOUTS) {
    const b = document.createElement('button');
    b.className = 'loaf';
    b.dataset.id = lo.id;
    b.innerHTML = '<span class="loaf-swatch" style="background:' + lo.swatch + '"></span><span class="loaf-label">' + lo.label + '</span>';
    b.addEventListener('click', () => {
      window.__dk3forge.setLoadout(lo.id);
      refresh();
    });
    strip.appendChild(b);
  }
  refresh();
}

/* battlefield selector on the menu */
function buildMapUI() {
  const strip = document.getElementById('mapStrip');
  const label = document.getElementById('mapName');
  if (!strip) return;
  const refresh = () => {
    if (label) label.textContent = '— ' + currentMap.name + ' —';
    strip.querySelectorAll('.loaf').forEach(b => b.classList.toggle('active', b.dataset.id === selectedMap));
  };
  for (const m of GameMaps.MAPS) {
    const b = document.createElement('button');
    b.className = 'loaf';
    b.dataset.id = m.id;
    b.innerHTML = '<span class="loaf-swatch" style="background:' + m.swatch + '"></span><span class="loaf-label">' + m.name + '</span>';
    if (!GameProgress.isUnlocked(GameProgress.read(), m.id)) {
      b.disabled = true;
      b.title = 'Clear the previous stage and earn ' +
        GameProgress.STAGES.find(stage => stage.id === m.id).coins + ' coins to unlock';
    }
    b.addEventListener('click', () => { if (GameProgress.isUnlocked(GameProgress.read(), m.id)) setMap(m.id); refresh(); });
    strip.appendChild(b);
  }
  refresh();
}

/* boot: load models, then show menu */
function readWorldLaunch(search, loadouts, maps) {
  const params = new URLSearchParams(search);
  if (params.get('launch') !== '1') return null;
  const loadout = params.get('loadout'), map = params.get('map');
  if (!loadouts.includes(loadout) || !maps.includes(map)) return null;
  return { loadout, map };
}

/* The character selector sets the hero and map; name, difficulty and audio
   still come from the New Game page. Accept only known, well-typed fields. */
function readPendingConfig(raw) {
  try {
    const config = JSON.parse(raw);
    if (!config || typeof config !== 'object' || Array.isArray(config)) return null;
    const result = {};
    if (typeof config.playerName === 'string' && config.playerName.trim()) {
      result.playerName = config.playerName.trim().slice(0, 18);
    }
    if (['Easy', 'Normal', 'Hard'].includes(config.difficulty)) result.difficulty = config.difficulty;
    if (typeof config.sound === 'boolean') result.sound = config.sound;
    if (typeof config.music === 'boolean') result.music = config.music;
    return Object.keys(result).length ? result : null;
  } catch (error) {
    return null;
  }
}

loadAllModels().then(() => mapAssetsReady).then(() => {
  const launch = readWorldLaunch(location.search,
    LOADOUTS.map(loadout => loadout.id), GameMaps.MAPS.map(map => map.id));
  if (new URLSearchParams(location.search).has('launch')) {
    const clean = new URL(location.href);
    for (const key of ['launch', 'loadout', 'map']) clean.searchParams.delete(key);
    history.replaceState(history.state, '', clean.href);
  }
  if (launch && GameProgress.isUnlocked(GameProgress.read(), launch.map)) {
    selectedLoadout = launch.loadout;
    try { localStorage.setItem('dk3_loadout', selectedLoadout); } catch (e) {}
  }
  // Rebuild the battlefield now that the authored GLB props are decoded.
  setMap(launch && GameProgress.isUnlocked(GameProgress.read(), launch.map) ? launch.map : selectedMap);
  if (launch && GameProgress.isUnlocked(GameProgress.read(), launch.map)) {
    let pending = null;
    try {
      pending = readPendingConfig(sessionStorage.getItem('dk3_pending_config'));
      sessionStorage.removeItem('dk3_pending_config');
    } catch (e) { /* Storage can be denied; keep the defaults. */ }
    if (pending && window.__dk3 && window.__dk3.applySettings) window.__dk3.applySettings(pending);
  }
  buildPlayerCharacter();
  buildLoadoutUI();
  buildMapUI();
  applyHudTheme();
  state.screen = 'menu';
  ui.loading.classList.add('hidden');
  if (launch && GameProgress.isUnlocked(GameProgress.read(), launch.map)) {
    if (window.__dk3menu) window.__dk3menu.hide();
    startGame();
  } else if (window.__dk3menu) window.__dk3menu.show();
  else ui.menu.classList.remove('hidden');
  if (launch && GameProgress.isUnlocked(GameProgress.read(), launch.map)) {
    camera.position.copy(CAM_OFFSET);
    camera.lookAt(player.x, 0.6, player.z);
  } else {
    setMap(GameMaps.MAPS[randInt(0, GameMaps.MAPS.length - 1)].id);
    camera.position.set(0, 8, 19);
    camera.lookAt(0, 1.3, 0);
  }
  requestAnimationFrame(frame);
}).catch(err => {
  ui.loading.textContent = 'Failed to load models: ' + err;
  console.error(err);
});

/* debug/testing handle */
window.__dk3 = { state, player, get enemies() { return enemies; }, get projectiles() { return projectiles; }, startGame, tryAttack, tryDash, usePotion, tryAbility, update, damageEnemy, damagePlayer, abilityState, get ability() { return ability; }, startWave };
window.__dk3maps = { MAPS: GameMaps.MAPS, get current() { return currentMap; }, get id() { return selectedMap; }, set: setMap };
window.__dk3mapassets = window.GameMapAssets || null;

/* Main Menu integration — settings applied to the real game before play */
const CLASS_LOADOUT = { Warrior: 'classic', Ranger: 'crest', Mage: 'celestial', Paladin: 'auric' };
window.__dk3.applySettings = function (cfg) {
  cfg = cfg || {};
  const diff = {
    Easy:   { hp: 0.75, dmg: 0.7, potions: 3 },
    Normal: { hp: 1, dmg: 1, potions: 2 },
    Hard:   { hp: 1.35, dmg: 1.35, potions: 1 },
  }[cfg.difficulty] || { hp: 1, dmg: 1, potions: 2 };
  Object.assign(DIFFICULTY, diff, { name: ['Easy', 'Normal', 'Hard'].includes(cfg.difficulty) ? cfg.difficulty : 'Normal' });
  MAX_WAVE = 10;
  if (CLASS_LOADOUT[cfg.characterClass]) window.__dk3forge.setLoadout(CLASS_LOADOUT[cfg.characterClass]);
  AudioSys.setMuted(cfg.sound === false);
  state.playerName = cfg.playerName || 'Knight';
  state.musicOn = cfg.music !== false;
  return { difficulty: DIFFICULTY.name, maxWave: MAX_WAVE,
    loadout: getLoadout().label, playerName: state.playerName, sound: !AudioSys.muted, music: state.musicOn };
};
window.__dk3.bootMenu = function () {
  ui.menu.classList.add('hidden');
  ui.endScreen.classList.add('hidden');
  state.screen = 'menu';
};
window.__dk3.showForge = function () {
  ui.endScreen.classList.add('hidden');
  state.screen = 'menu';
  /* Character Forge is now the Forge Index screen (Hero's / Enemy's Index)
     inside the main-menu root; fall back to the legacy loadout overlay only
     if the menu module failed to register it. */
  if (window.Router) {
    const root = document.getElementById('main-menu-app');
    if (root) root.classList.remove('hidden');
    window.Router.show('forge');
    return;
  }
  if (window.__dk3menu) window.__dk3menu.hide();
  ui.menu.classList.remove('hidden');
};
window.__dk3.returnToMenu = function () {
  for (const e of enemies) { if (e.dead) continue; if (e.char) e.char.dispose(); else if (e.mesh) { scene.remove(e.mesh); e.rig.dispose(); } }
  for (const p of projectiles) disposeProjectile(p);
  for (const p of particles) { scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose(); }
  for (const pk of pickups) scene.remove(pk.mesh); // shared coin/potion geometry and materials
  for (const f of floaters) f.el.remove();
  enemies = []; projectiles = []; particles = []; pickups = []; floaters = [];
  state.spawnQueue = []; state.bossRef = null; state.screen = 'menu';
  setMap(GameMaps.MAPS[randInt(0, GameMaps.MAPS.length - 1)].id);
  ui.endScreen.classList.add('hidden');
};

/* ---------------- Pause menu ---------------- */
function pauseGame() {
  if (state.screen !== 'play') return;
  state.screen = 'paused';
  touch.joyId = -1; touch.joyX = 0; touch.joyY = 0; hideJoystick();
  $('pauseScreen').classList.remove('hidden');
  $('pauseActions').classList.remove('hidden');
  $('pauseOptions').classList.add('hidden');
  $('optionsBtn').setAttribute('aria-expanded', 'false');
  $('btnPause').setAttribute('aria-expanded', 'true');
  $('optionSound').checked = !AudioSys.muted;
  $('optionShake').checked = !state.reduceMotion;
  $('resumeBtn').focus();
}
function resumeGame() {
  if (state.screen !== 'paused') return;
  state.screen = 'play';
  $('pauseScreen').classList.add('hidden');
  $('btnPause').setAttribute('aria-expanded', 'false');
  $('btnPause').focus();
}
function showPauseOptions(show) {
  $('pauseActions').classList.toggle('hidden', show);
  $('pauseOptions').classList.toggle('hidden', !show);
  $('optionsBtn').setAttribute('aria-expanded', String(show));
  (show ? $('optionSound') : $('optionsBtn')).focus();
}
$('btnPause').onclick = pauseGame;
$('resumeBtn').onclick = resumeGame;
$('optionsBtn').onclick = () => showPauseOptions($('pauseOptions').classList.contains('hidden'));
$('optionsDone').onclick = () => showPauseOptions(false);
$('optionSound').onchange = () => AudioSys.setMuted(!$('optionSound').checked);
$('optionShake').onchange = () => { state.reduceMotion = !$('optionShake').checked; };
$('returnMenuBtn').onclick = () => {
  $('pauseScreen').classList.add('hidden');
  $('btnPause').setAttribute('aria-expanded', 'false');
  touch.joyId = -1; touch.joyX = 0; touch.joyY = 0; hideJoystick();
  window.__dk3.returnToMenu();
  if (window.__dk3menu) window.__dk3menu.show();
  if (window.__dk3.bootMenu) window.__dk3.bootMenu();
  document.body.classList.remove('inGame');
};
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    if (state.screen === 'play') pauseGame();
    else if (state.screen === 'paused') resumeGame();
  } else if (event.key >= '1' && event.key <= '5') {
    const id = abilityByKey[event.key];
    if (id && id === getLoadout().id) tryAbility(id);
  }
});
Object.assign(window.__dk3, { pauseGame, resumeGame, showPauseOptions });
