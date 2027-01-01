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
const CAM_INTERIOR = new THREE.Vector3(0, 17, 13); // tighter, cosier room framing
const CAM_LOOK_AHEAD = 0.35;

/* ---------------- DOM handles ---------------- */
const $ = (id) => document.getElementById(id);
const ui = {
  hpFill: $('hpFill'), xpFill: $('xpFill'), levelText: $('levelText'),
  potionText: $('potionText'), waveText: $('waveText'), scoreText: $('scoreText'), goldText: $('goldText'),
  potionCount: $('potionCount'),
  bossWrap: $('bossWrap'), bossFill: $('bossFill'), bossName: $('bossName'),
  focusTrack: $('focusTrack'), focusFill: $('focusFill'),
  banner: $('banner'), hurtVin: $('hurtVin'),
  menu: $('menu'), endScreen: $('endScreen'), endTitle: $('endTitle'), endSub: $('endSub'),
  statWave: $('statWave'), statScore: $('statScore'), statGold: $('statGold'), statKills: $('statKills'), statBest: $('statBest'), nextBtn: $('nextBtn'),
  floaters: $('floaters'), loading: $('loading'),
  interactPrompt: $('interactPrompt'), interactText: $('interactText'), btnInteract: $('btnInteract'),
  shopPanel: $('shopPanel'), shopTitle: $('shopTitle'), shopSub: $('shopSub'), shopGold: $('shopGold'),
  shopHero: $('shopHero'), shopPotions: $('shopPotions'), shopItems: $('shopItems'), shopClose: $('shopClose'),
};

/* ---------------- Best score ---------------- */
let bestScore = 0, bestWave = 0;
try { bestScore = +(localStorage.getItem('dk3_best_score') || 0); bestWave = +(localStorage.getItem('dk3_best_wave') || 0); } catch (e) {}
function saveBest() {
  try { localStorage.setItem('dk3_best_score', String(bestScore)); localStorage.setItem('dk3_best_wave', String(bestWave)); } catch (e) {}
}

/* ---------------- Audio synth ---------------- */
const AudioSys = (() => {
  let ac = null, muted = false, bgSuspended = false;
  const tracks = {
    menuOpen: 'audio/music/menu-open.ogg',
    menuRotate: ['audio/music/menu-return-1.ogg', 'audio/music/menu-return-2.ogg'],
    highland: 'audio/music/highland.ogg',
    forge: 'audio/music/forge.ogg',
    desert: 'audio/music/desert.ogg',
    stormwall: 'audio/music/stormwall.ogg',
    winterfell: 'audio/music/winterfell.ogg',
    castleville: 'audio/music/castleville.ogg',
    town: 'audio/music/town.ogg',
    dragon: 'audio/music/dragon.ogg',
  };
  let musicEl = null, musicSrc = '', musicWant = null, musicLoop = true;
  let retryBound = false, ensureBound = false, musicBuffer = null, musicToken = 0;
  let menuOpened = false, menuRotateIndex = -1, menuActiveSrc = '';
  const bufferCache = new Map();
  function nextMenuTrack() {
    menuRotateIndex = (menuRotateIndex + 1) % tracks.menuRotate.length;
    menuActiveSrc = tracks.menuRotate[menuRotateIndex];
    return menuActiveSrc;
  }
  function pickTrack(name, entering) {
    if (name === 'menu') {
      if (!menuOpened) {
        menuOpened = true;
        menuActiveSrc = tracks.menuOpen;
        return menuActiveSrc;
      }
      if (entering || !menuActiveSrc) return nextMenuTrack();
      return menuActiveSrc;
    }
    return typeof tracks[name] === 'string' ? tracks[name] : null;
  }
  const prefs = () => { try { return GamePreferences.read(); } catch (e) { return {}; } };
  const musicEnabled = () => prefs().music !== false;
  const volumeOf = key => { const v = prefs()[key]; return typeof v === 'number' ? Math.min(1, Math.max(0, v)) : 1; };
  const musicVolume = () => volumeOf('musicVolume');
  const sfxVolume = () => volumeOf('soundVolume');
  function stopBuffer() {
    if (!musicBuffer) return;
    musicBuffer.source.onended = null;
    try { musicBuffer.source.stop(); } catch (e) {}
    try { musicBuffer.source.disconnect(); } catch (e) {}
    try { musicBuffer.gain.disconnect(); } catch (e) {}
    musicBuffer = null;
  }
  function stopMusic() {
    musicToken++;
    stopBuffer();
    if (musicEl) {
      musicEl.onended = null;
      musicEl.pause();
      musicEl.src = '';
    }
    musicEl = null; musicSrc = '';
  }
  function onTrackEnded(token) {
    if (token !== musicToken || musicWant !== 'menu' || muted || !musicEnabled()) return;
    startTrack(nextMenuTrack(), false);
  }
  function bufferFor(src) {
    if (!bufferCache.has(src)) {
      const pending = fetch(src)
        .then(response => response.ok ? response.arrayBuffer() : Promise.reject(new Error(String(response.status))))
        .then(data => new Promise((resolve, reject) => {
          // Some WebViews use callbacks, while Chrome can also reject a
          // returned promise. Send both failures to the element fallback.
          ac.decodeAudioData(data, resolve, reject)?.catch(reject);
        }))
        .catch(() => { bufferCache.delete(src); return null; });
      bufferCache.set(src, pending);
    }
    return bufferCache.get(src);
  }
  // WebAudio buffer playback: honours the volume slider even in WebViews that
  // ignore HTMLMediaElement.volume, loops non-menu tracks gaplessly, and
  // rotates main menu tracks cleanly when each track finishes.
  async function playBuffer() {
    if (!ac || ac.state !== 'running' || !musicSrc || !musicWant || musicBuffer || muted || !musicEnabled()) return;
    const src = musicSrc;
    const token = musicToken;
    const loop = musicLoop;
    const offset = musicEl ? musicEl.currentTime || 0 : 0;
    const buffer = await bufferFor(src);
    if (!buffer || token !== musicToken || musicSrc !== src || !musicWant || musicBuffer || muted || !musicEnabled()) return;
    if (!loop && buffer.duration && offset >= buffer.duration - 0.05) {
      onTrackEnded(token);
      return;
    }
    if (musicEl) musicEl.pause();
    const gain = ac.createGain();
    gain.gain.value = musicEl ? musicEl.volume : musicVolume();
    gain.connect(ac.destination);
    const source = ac.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    if (!loop) source.onended = () => onTrackEnded(token);
    source.connect(gain);
    source.start(0, buffer.duration ? (loop ? offset % buffer.duration : offset) : 0);
    musicBuffer = { source, gain };
  }
  // Promote element playback to WebAudio buffers on the first user gesture so
  // volume control works even when the element autoplayed (WebView ignores
  // HTMLMediaElement.volume).
  function ensureOnGesture() {
    if (ac && ac.state === 'running') return;
    if (ensureBound || typeof document === 'undefined') return;
    ensureBound = true;
    const events = ['pointerdown', 'touchend', 'click', 'keydown'];
    const go = () => {
      for (const type of events) document.removeEventListener(type, go, true);
      ensureBound = false;
      ensure();
    };
    for (const type of events) document.addEventListener(type, go, true);
  }
  // Play may be rejected outside a gesture (autoplay policy): retry once the user taps again.
  function resumeOnGesture() {
    if (retryBound || typeof document === 'undefined') return;
    retryBound = true;
    const events = ['pointerdown', 'touchend', 'click', 'keydown'];
    const retry = () => {
      for (const type of events) document.removeEventListener(type, retry, true);
      retryBound = false;
      if (!musicWant || muted || !musicEnabled()) return;
      // A user gesture: create/resume AudioContext so buffer playback (which
      // respects volume in WebViews) can start, and retry the element fallback.
      ensure();
      if (musicEl && musicEl.paused && !musicBuffer) musicEl.play().catch(resumeOnGesture);
    };
    for (const type of events) document.addEventListener(type, retry, true);
  }
  function playElement() {
    if (musicEl) musicEl.play().catch(resumeOnGesture);
  }
  function startTrack(src, loop) {
    stopMusic();
    const token = musicToken;
    musicSrc = src;
    musicLoop = loop;
    musicEl = new Audio(src);
    musicEl.loop = loop; musicEl.volume = musicVolume();
    if (!loop) musicEl.onended = () => { if (!musicBuffer) onTrackEnded(token); };
    playElement();
    playBuffer();
    ensureOnGesture();
  }
  function playMusic(name) {
    const nextWant = name || null;
    const entering = nextWant !== musicWant;
    musicWant = nextWant;
    const src = musicWant && pickTrack(musicWant, entering);
    if (!src || muted || !musicEnabled()) { stopMusic(); return; }
    const loop = musicWant !== 'menu';
    if (musicSrc === src && musicLoop === loop && (musicEl || musicBuffer)) {
      if (musicBuffer) return;
      if (ac && ac.state === 'running') playBuffer();
      else if (musicEl.paused) playElement();
      ensureOnGesture();
      return;
    }
    startTrack(src, loop);
  }
  function setMusicVolume(v) {
    v = Math.min(1, Math.max(0, v));
    if (musicBuffer) musicBuffer.gain.gain.value = v;
    if (musicEl) musicEl.volume = v;
    // Promote to WebAudio buffer on volume change so the slider works in
    // WebViews that ignore HTMLMediaElement.volume.
    if (!musicBuffer && musicWant && musicSrc) ensure();
  }
  function setMusicEnabled(on) {
    if (!on) { if (musicEl) musicEl.pause(); stopBuffer(); return; }
    if (musicWant) playMusic(musicWant);
  }
  const ensure = () => {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
    if (ac && ac.state !== 'running') ac.resume().then(playBuffer).catch(() => {});
    else if (ac) playBuffer();
    // Autoplay is blocked until a gesture; retry the wanted track then.
    if (musicWant && musicEl && musicEl.paused && !musicBuffer && !muted && musicEnabled()) playElement();
    return ac;
  };
  function tone(freq, dur, type, vol, slideTo, delay) {
    if (muted) return;
    const a = ensure(); if (!a) return;
    type = type || 'square'; vol = (vol || 0.15) * sfxVolume(); delay = delay || 0;
    const t0 = a.currentTime + delay;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012);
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
    const g = a.createGain(); g.gain.setValueAtTime(Math.max(0.0002, (vol || 0.2) * sfxVolume()), a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
    src.connect(g); g.connect(a.destination); src.start();
  }
  const _suspendBg = () => { bgSuspended = true; if (musicEl && !musicEl.paused) { try { musicEl.pause(); } catch (e) {} } stopBuffer(); if (ac && ac.state === 'running') { try { ac.suspend().catch(() => {}); } catch (e) {} } };
  const _resumeBg = () => { if (!bgSuspended) return; bgSuspended = false; if (typeof document !== 'undefined' && document.hidden) return; if (muted || !musicWant) return; ensure(); if (musicWant && musicEnabled()) playMusic(musicWant); };
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => { if (document.hidden) _suspendBg(); else _resumeBg(); });
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('pagehide', _suspendBg);
    window.addEventListener('pageshow', () => { if (typeof document === 'undefined' || !document.hidden) _resumeBg(); });
  }
  return {
    unlock: ensure,
    music: playMusic,
    setMusicEnabled,
    setMusicVolume,
    setMuted(v) { muted = !!v; if (!muted && musicWant && musicEnabled()) playMusic(musicWant); },
    get muted() { return muted; },
    suspendForBackground() {
      bgSuspended = true;
      if (musicEl && !musicEl.paused) { try { musicEl.pause(); } catch (e) {} }
      stopBuffer();
      if (ac && ac.state === 'running') { try { ac.suspend().catch(() => {}); } catch (e) {} }
    },
    resumeFromBackground() {
      if (!bgSuspended) return;
      bgSuspended = false;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (muted || !musicWant) return;
      ensure();
      if (musicWant && musicEnabled()) playMusic(musicWant);
    },
    get tracks() { return tracks; },
    get current() {
      if (!musicSrc) return null;
      return {
        want: musicWant, src: musicSrc, loop: musicLoop,
        mode: musicBuffer ? 'buffer' : 'element',
        paused: musicBuffer ? false : !musicEl || musicEl.paused,
        volume: musicBuffer ? musicBuffer.gain.gain.value : musicEl?.volume,
      };
    },
    slash() {
      const pitch = 0.9 + Math.random() * 0.22;
      tone(760 * pitch, 0.08, 'triangle', 0.075, 210 * pitch);
      noise(0.065, 0.085);
    },
    hit(crit) {
      const pitch = 0.92 + Math.random() * 0.16;
      tone(165 * pitch, 0.11, 'triangle', 0.2, 62 * pitch);
      noise(0.038, 0.09);
      if (crit) {
        tone(880 * pitch, 0.14, 'sine', 0.11, 1320 * pitch, 0.01);
        tone(1320 * pitch, 0.16, 'triangle', 0.08, 1760 * pitch, 0.04);
      }
    },
    parry() {
      tone(1046, 0.22, 'sine', 0.16, 987);
      tone(1568, 0.28, 'triangle', 0.11, 1480, 0.01);
      tone(2093, 0.18, 'sine', 0.07, null, 0.02);
      noise(0.05, 0.1);
    },
    enemyDie() {
      const pitch = 0.88 + Math.random() * 0.24;
      tone(210 * pitch, 0.17, 'triangle', 0.16, 52 * pitch);
      tone(110 * pitch, 0.22, 'sawtooth', 0.08, 40, 0.02);
      noise(0.14, 0.12);
    },
    hurt() {
      tone(145, 0.22, 'sawtooth', 0.18, 58);
      noise(0.08, 0.09);
    },
    coin() {
      const p = 0.96 + Math.random() * 0.08;
      tone(1245 * p, 0.07, 'sine', 0.11);
      tone(1760 * p, 0.13, 'sine', 0.095, null, 0.055);
    },
    loot(tier = 0) {
      const notes = tier >= 4 ? [523, 659, 784, 1047, 1319]
        : tier >= 3 ? [523, 659, 784, 1047]
        : tier >= 2 ? [587, 784, 988]
        : [659, 880];
      notes.forEach((f, i) => tone(f, tier >= 4 ? 0.28 : 0.18, i % 2 ? 'sine' : 'triangle', 0.11 + tier * 0.01, null, i * 0.065));
    },
    boon() {
      [440, 554, 659, 880].forEach((f, i) => tone(f, 0.22, 'sine', 0.11, null, i * 0.055));
    },
    combo() {
      tone(740, 0.09, 'sine', 0.085, 988);
      tone(988, 0.13, 'triangle', 0.075, null, 0.05);
    },
    chargeReady() {
      tone(880, 0.1, 'sine', 0.1, 1320);
      tone(1320, 0.15, 'triangle', 0.09, null, 0.05);
    },
    bossWarn() {
      tone(110, 0.36, 'sawtooth', 0.14, 78);
      tone(165, 0.34, 'triangle', 0.1, 110, 0.04);
      noise(0.22, 0.07);
    },
    hazardWarn(kind) {
      const s = String(kind || '');
      if (/Lightning/i.test(s)) { tone(1280, 0.18, 'sine', 0.055, 620); noise(0.12, 0.04); }
      else if (/Lava|Molten|Ashfall|Inferno/i.test(s)) { tone(84, 0.32, 'sawtooth', 0.07, 56); }
      else if (/Ice|Frost/i.test(s)) { tone(1520, 0.22, 'triangle', 0.05, 940); }
      else if (/Soul/i.test(s)) { tone(240, 0.38, 'sine', 0.06, 360); }
      else if (/Briar/i.test(s)) { noise(0.14, 0.05); tone(190, 0.16, 'triangle', 0.04, 120); }
      else if (/Quicksand/i.test(s)) { noise(0.24, 0.055); }
      else { tone(160, 0.22, 'triangle', 0.05, 110); }
    },
    hazardHit(kind) {
      const s = String(kind || '');
      if (/Lightning/i.test(s)) {
        // Sharp crack followed by a rolling thunder rumble.
        noise(0.12, 0.24);
        tone(1900, 0.06, 'sawtooth', 0.09, 240);
        noise(0.58, 0.18);
        tone(76, 0.52, 'triangle', 0.2, 34, 0.04);
      } else if (/Lava|Molten|Ashfall|Inferno/i.test(s)) {
        tone(96, 0.42, 'sawtooth', 0.18, 38);
        noise(0.36, 0.17);
      } else if (/Ice|Frost/i.test(s)) {
        noise(0.14, 0.16);
        [1760, 2349, 1480].forEach((f, i) => tone(f, 0.14, 'triangle', 0.08, f * 0.65, i * 0.025));
      } else if (/Soul/i.test(s)) {
        tone(392, 0.44, 'sine', 0.1, 196);
        tone(294, 0.48, 'triangle', 0.08, 146, 0.04);
      } else if (/Briar/i.test(s)) {
        noise(0.16, 0.15);
        tone(240, 0.14, 'sawtooth', 0.09, 92);
      } else if (/Quicksand/i.test(s)) {
        noise(0.42, 0.15);
        tone(110, 0.34, 'sine', 0.09, 64);
      } else if (/Tidal/i.test(s)) {
        noise(0.34, 0.18);
        tone(260, 0.22, 'sine', 0.09, 95);
      } else {
        noise(0.2, 0.12);
        tone(180, 0.18, 'triangle', 0.08, 82);
      }
    },
    door() { tone(190, 0.1, 'triangle', 0.09, 150); tone(95, 0.14, 'sine', 0.06, null, 0.07); },
    potion() { tone(520, 0.14, 'sine', 0.13, 880); tone(880, 0.2, 'sine', 0.1, 1320, 0.11); },
    levelUp() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.13, null, i * 0.08)); },
    dash() { noise(0.085, 0.09); tone(320, 0.09, 'sine', 0.06, 160); },
    fireball() { tone(210, 0.28, 'sawtooth', 0.1, 440); noise(0.18, 0.07); },
    roar() {
      tone(92, 0.72, 'sawtooth', 0.22, 44);
      tone(138, 0.58, 'triangle', 0.14, 58, 0.04);
      noise(0.55, 0.16);
    },
    victory() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, 'triangle', 0.13, null, i * 0.12));
      [659, 1047, 1319].forEach(f => tone(f, 0.55, 'sine', 0.08, null, 0.48));
    },
    gameOver() {
      [392, 349, 294, 220].forEach((f, i) => tone(f, 0.38, 'triangle', 0.14, f * 0.96, i * 0.18));
    },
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
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.NoToneMapping;   // flat cel colours
renderer.toneMappingExposure = 1.0;
// A lost context (GPU reset, backgrounded tab, driver hiccup) would otherwise leave a black canvas.
window.__dk3Errors = window.__dk3Errors || [];
const __dk3err = (kind, err) => { try { const q = window.__dk3Errors; q.push({ t: Date.now(), kind, msg: String(err && (err.stack || err.message) || err || '') }); while (q.length > 60) q.shift(); } catch {} };
window.addEventListener('error', e => __dk3err('error', e.error || e.message));
window.addEventListener('unhandledrejection', e => __dk3err('reject', e.reason));
const gfxStatus = (msg) => { const el = document.getElementById('gfxStatus'); if (!el) return; el.textContent = msg || ''; el.style.display = msg ? 'block' : 'none'; };
renderer.domElement.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  gfxStatus('Graphics reloading…');
  console.warn('[gfx] webglcontextlost');
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
  renderer.shadowMap.needsUpdate = true;
  gfxStatus('');
  window.dispatchEvent(new Event('resize'));
  console.info('[gfx] webglcontextrestored');
});
Toon.init();
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const sky = window.GameClimate ? null : DragonFactory.makeSkyTexture();
const stormSky = new THREE.Color();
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
const budget=GameBudget.create(renderer,scene,camera,sun);
budget.resize(innerWidth,innerHeight);
/* ============================================================
   BATTLEFIELD — swappable maps (ground, props, water, palette)
   ============================================================ */
let colliders = [];
let pondInfo = null;
let currentMap = null;
let selectedMap = "highland";
try { selectedMap = localStorage.getItem("dk3_map") || "highland"; } catch (e) {}
if (!GameProgress.isUnlocked(GameProgress.read(), selectedMap)) selectedMap = 'highland';
// Load props alongside the heroes and build only the scene that will be shown.

function applyMapPalette(p) {
  scene.background = p.edgeWeather ? stormSky.setHex(p.fog) : sky;
  scene.fog.color.setHex(p.fog);
  scene.fog.near = p.fogNear; scene.fog.far = p.fogFar;
  hemi.color.setHex(p.hemiSky); hemi.groundColor.setHex(p.hemiGround); hemi.intensity = p.hemiI * 0.8;
  sun.color.setHex(p.sun); sun.intensity = p.sunI * 1.15;
  renderer.toneMappingExposure = p.exposure;
}
function setMap(id, town=false) {
  if (!GameMaps.MAPS.some(m => m.id === id)) id = "highland";
  exitInterior(true);
  clearInteriorRooms();
  selectedMap = id;
  if (currentMap) GameMaps.dispose(currentMap, scene);
  currentMap = GameMaps.build(scene, id, ARENA_R, mulberry32(0xc0ffee),town);
  currentMap.town=town;
  selectedMap = currentMap.id;
  if (!town) try { localStorage.setItem('dk3_map', selectedMap); } catch (e) {}
  colliders = currentMap.colliders;
  currentMap.navigation ||= createNavigation(colliders);
  pondInfo = currentMap.pond;
  applyMapPalette(currentMap.palette);
  window.GameClimate?.install(currentMap,scene,sun,hemi,renderer);
  interior.doors = window.GameInteriors
    ? GameInteriors.doors(currentMap.root.userData.plots, ARENA_R) : [];
  if (interior.doors.length) GameInteriors.markers(currentMap.root, interior.doors, currentMap.palette);
  Expedition.build(currentMap,interior.doors);
  Atlas.build(currentMap);
  FieldFX.build(currentMap);
  setPrompt('');
  const loadingText = $('loadingText');
  if (loadingText) loadingText.textContent = currentMap.palette.loading;
  return currentMap;
}
let worldSaveClock = 0;
function townKey() {
  return state.town ? 'dk3_town_300_' + state.hero?.id + '_' + selectedMap : undefined;
}
// District shortcuts and the full atlas share the same validated landing points.
function travelTown(point) {
  if(!state.town || interior.active || state.screen!=='play')return;
  if(currentMap.capital){
    if(!currentMap.navigation.travel(player,point.id))return;
  }else{
    player.x=point.x;player.z=point.z;
  }
  cancelCharge();rush=null;player.dashTime=0;player.strikeTime=0;
  delete player.job;
  currentMap.navigation.place(player);
  saveWorldCheckpoint();
}
function saveWorldCheckpoint() {
  if (!window.WorldState || !['play','paused'].includes(state.screen) || interior.active || !currentMap?.navigation) return false;
  const point = { x: player.x, z: player.z };
  currentMap.navigation.place(point);
  return WorldState.save({ map: selectedMap, x: point.x, z: point.z, facing: player.facing, heroId: state.hero?.id || '' }, townKey());
}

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
    wolf: 'Wolf.glb', archerWolf: 'ArcherWolf.glb', bear: 'GrizzlyBear.glb', orcNew: 'OrcWarrior.glb',
    reaverNew: 'Monster.glb', dragonNew: 'Dragon.glb',
    ashDragon: 'AshDragon.glb',
    dragonEvolved: 'DragonEvolved.glb',
    stoneTroll: 'StoneTroll.glb',
    fireGolemBoss: 'FireGolemMiniboss.glb',
    desertWorm: 'DesertWorm.glb',
    giantCrab: 'GiantTideCrab.glb', darkKnightBoss: 'DreadKnight.glb',
    iceYeti: 'IceYeti.glb',
  }).map(async ([key, filename]) => {
    try { MODELS[key] = await loadGLB('models/fantasy/creatures/' + filename + (key === 'darkKnightBoss' ? '?v=7' : '?v=5')); }
    catch (error) { console.warn('Falling back for ' + filename, error); }
  }));
  // Load lightweight UV-matched PBR reskins for Inferno (wyrm) & Ice dragons reusing AshDragon.glb
  const tl = new THREE.TextureLoader();
  const loadSkinTex = url => new Promise(res => {
    tl.load(url, t => { t.flipY = false; t.encoding = THREE.sRGBEncoding; res(t); }, undefined, () => res(null));
  });
  const [infAlb, infEmi, iceAlb, iceEmi] = await Promise.all([
    loadSkinTex('models/fantasy/creatures/ash_dragon_inferno_albedo.jpg?v=1'),
    loadSkinTex('models/fantasy/creatures/ash_dragon_inferno_emissive.jpg?v=1'),
    loadSkinTex('models/fantasy/creatures/ash_dragon_ice_albedo.jpg?v=1'),
    loadSkinTex('models/fantasy/creatures/ash_dragon_ice_emissive.jpg?v=1'),
  ]);
  MODELS.dragonSkins = {
    dragon: { map: iceAlb, tint: 0xf326ff, emissiveMap: iceEmi, emissive: 0xd975ff },
    wyrm: { map: infAlb, tint: 0x483031, emissiveMap: infEmi, emissive: 0xff6a24 },
    sandKing: { map: iceAlb, tint: 0xff5508, emissiveMap: infEmi, emissive: 0xffc24a },
    storm: { map: iceAlb, tint: 0x1659be, emissiveMap: iceEmi, emissive: 0x42efff },
    ice: { map: iceAlb, tint: 0xffffff, emissiveMap: iceEmi, emissive: 0x6ce8ff },
    black: { map: infAlb, tint: 0x110d1b, emissiveMap: infEmi, emissive: 0xff174e },
  };
  // A normal home visit can lead straight to the peaceful Capital. Avoid
  // decoding all of the 2K creature maps just to display that scene.
  if(direct)await Regional.preload(loadGLB);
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
  // These rigs already key floor contact, including the crab's elevated shell.
  if(gltf.animations.some(clip=>clip.name==='Ultimate Strike')){
    root.position.y=0;
  }
  Toon.applyToObject(root);
  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const clip of gltf.animations) actions[clip.name] = mixer.clipAction(clip);
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    scene.remove(wrap);mixer.stopAllAction();mixer.uncacheRoot(root);
    window.KnightGear?.release(root);
    root.getObjectByName('WarbandPortrait')?.geometry.dispose();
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
    if (key !== name && a.enabled && a.isScheduled()) a.fadeOut(fade);
  }
  if (!loop) { next.setLoop(THREE.LoopOnce); next.clampWhenFinished = true; }
  else next.setLoop(THREE.LoopRepeat);
  next.reset().setEffectiveWeight(1);
  if (ch.current && ch.current !== name) next.fadeIn(fade);
  next.play();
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
    desc: 'For 15s you grow 8% bigger and turn stone grey: incoming damage × 0.5, attack interval × 1.15 and attack hit × 1.15.' },
  { id: 'auricf',   key: '3', name: 'Vanish', duration: 12, cooldown: 40,
    desc: 'Fades to 3% for 12s: enemies stand still and cannot attack, and you heal 2/s. Attacking breaks stealth with a doubled hit; defence drops to 3% for 4s.' },
  { id: 'scout',    key: '4', name: 'Hunter & Prey', duration: 8.4, cooldown: 45,
    desc: 'Summons two grey wolves for 8.4 seconds; they attack nearby enemies (30.6 damage each) and each kill restores 2 health.' },
  { id: 'sentinel', key: '5', name: 'Life Barrier', duration: 10, cooldown: 45,
    desc: 'A bubble around you for 10s: enemies touching it take 5 damage/s and restore 5 health to you per second; enemy damage heals you instead.' },
];
const abilityById = id => ABILITIES.find(a => a.id === id) || null;
const abilityByKey = {}; for (const a of ABILITIES) abilityByKey[a.key] = a.id;
/* One icon-set palette per hero: the HUD medallions and the ability glyph
   follow the selected hero. Values mirror the preview icon sheet. */
const HERO_HUD = {
  classic:  { ring: '#ffd0a8', fill: '#5a2a48', glass: '#2a1226', glyph: '#ffe9f2', glow: '#ff8a3d55', ability: 'g-divine-shield',  name: 'Divine Shield' },
  auric:    { ring: '#ffc46a', fill: '#5c2e3a', glass: '#2a1226', glyph: '#fff0d8', glow: '#ffb04a55', ability: 'g-stone-berserker', name: 'Stone Berserker' },
  auricf:   { ring: '#d9b8ff', fill: '#452a52', glass: '#241022', glyph: '#f3e8ff', glow: '#c79bff55', ability: 'g-vanish',         name: 'Vanish' },
  scout:    { ring: '#ffb0c8', fill: '#5a2440', glass: '#2a1226', glyph: '#ffe4ec', glow: '#ff5f8755', ability: 'g-hunter-prey',    name: 'Hunter & Prey' },
  sentinel: { ring: '#b8e0c8', fill: '#2f4a44', glass: '#1c2a28', glyph: '#eafff3', glow: '#8fd8b855', ability: 'g-life-barrier',   name: 'Life Barrier' },
};
const DEFAULT_HUD = { ring: '#ffd0a8', fill: '#5a2a48', glass: '#2a1226', glyph: '#ffe9f2', glow: '#ff8a3d55', ability: 'g-ability', name: 'Hero ability' };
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
  { id: 'classic',   label: 'Ashwarden',        model: 'knight',   rig: RIG_HUMAN, weapon: 'sword', height: 2.05, tint: null, swatch: 'linear-gradient(160deg,#eef1f8,#7a879e)', heroName: 'Aeloria', className: 'Knight', zone: 'Highland Q', mapId: 'highland', title: 'Wielder of the Light', blurb: 'A dawn-forged knight who holds the line with sword and shield.' },
  { id: 'obsidian',  label: 'Obsidian Wyrm',    model: 'knight',   rig: { ...RIG_HUMAN, attack: '2H_Melee_Attack_Slice' }, weapon: 'greatsword', height: 2.05, tint: '#858599', swatch: 'linear-gradient(160deg,#3d3d48,#08080d)', className: 'Knight', blurb: 'A blackened Forge skin: the same knight, sworn to a two-handed greatsword.' },
  { id: 'celestial', label: 'Dawn Paladin',     model: 'silverM',  rig: RIG_HUMAN, weapon: 'sword', height: 2.10, tint: '#cfe9ff', swatch: 'linear-gradient(160deg,#ffffff,#7cd4ff)', className: 'Paladin', blurb: 'A radiant paladin skin in pale dawn silver, sword and shield raised.' },
  { id: 'crest',     label: 'Silver Crest',     model: 'silverM',  rig: RIG_HUMAN, weapon: 'sword', height: 2.10, tint: '#d8d8e2', swatch: 'linear-gradient(160deg,#dcdce6,#4a4a56)', className: 'Ranger', blurb: 'A silver-crested ranger skin built for balanced sword work.' },
  { id: 'auric',     label: 'Auric Lion',       model: 'brute',    rig: { ...RIG_HUMAN, attack: '2H_Melee_Attack_Chop' }, weapon: 'greataxe', height: 2.10, tint: '#ffe1a0', swatch: 'linear-gradient(160deg,#ffe066,#8a5c00)', heroName: 'Tharok', className: 'Reaver', zone: 'Forged', mapId: 'forge', title: 'Master of the Greataxe', blurb: 'A golden brute who ends fights with a two-handed greataxe chop.' },
  { id: 'auricf',    label: 'Shadow Rogue',     model: 'goldenF',  rig: { ...RIG_HUMAN, attack: 'Dualwield_Melee_Attack_Slice' }, weapon: 'dual-knives', height: 2.05, tint: '#17171c', swatch: 'linear-gradient(160deg,#292b35,#08090c)', heroName: 'Sylvara', className: 'Rogue', zone: 'Desert Lands', mapId: 'desert', title: 'Keeper of the Shadows', blurb: 'A black-clad rogue who strikes rapidly with a blade in each hand.' },
  { id: 'scout',     label: 'Frost Archer',     model: 'rogue',    rig: { ...RIG_HUMAN, idle: '2H_Ranged_Aiming', attack: '2H_Ranged_Shoot' }, weapon: 'crossbow', height: 2.05, tint: null, swatch: 'linear-gradient(160deg,#d5e4da,#47778a)', heroName: 'Vexmourn', className: 'Archer', zone: 'WinterFell', mapId: 'winterfell', title: 'The Unseen Arrow', blurb: 'An archer who stays at range, crossbow raised, and lets the bolt do the talking.' },
  { id: 'sentinel',  label: 'Arcane Magus',     model: 'mage',     rig: { ...RIG_HUMAN, attack: 'Spellcast_Shoot' }, weapon: 'staff', height: 2.10, tint: null, swatch: 'linear-gradient(160deg,#e0d8bf,#344c48)', heroName: 'Zephyrax', className: 'Mage', zone: 'Castleville', mapId: 'castleville', title: 'Keeper of the Arcane', blurb: 'A keeper of the arcane who channels spellfire through a tall staff.' },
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
    idle:   [rig.idle, 'Idle', 'Idle_Neutral', 'Walk'],
    walk:   [rig.walk, 'Walking_A', 'Walk'],
    run:    [rig.run, 'Run', 'Running_A'],
    attack: [rig.attack, 'Strike', '1H_Melee_Attack_Slice_Horizontal', '2H_Ranged_Shoot',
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
  if (state.hero?.loadout === lo.id) dressHero(player.character.root, state.hero.look);
  Equipment.paint(player.character.root,state.hero);
  player.character.wrap.position.set(player.x, 0, player.z);
  player.character.wrap.rotation.y = player.facing;
  scene.add(player.character.wrap);
  player.anim = resolveRig(MODELS[lo.model], lo.rig);
  playAction(player.character, player.anim.idle);
  player.character.mixer.update(0);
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
  mode:'campaign',
  screen: 'loading',
  time: 0,
  shake: 0, reduceMotion: false,
  wave: 0, waveState: 'idle',
  spawnQueue: [], spawnTimer: 0, waveBanner: 0,
  bossRef: null, score: 0, kills: 0,
  wallet: null,
  get gold() { return this.wallet?.coins ?? 0; },
  set gold(value) {
    const delta=value-this.gold;
    if(!delta || !Number.isSafeInteger(value) || value<0)return;
    this.wallet=delta>0 ? GameProgress.addCoins(this.wallet,delta) : GameProgress.spend(this.wallet,-delta);
    if(!GameProgress.save(this.wallet))addFloater(player.x,3,player.z,'Gold not saved','#ffb0aa',16);
  },
  boons: {}, bought: {}, shop: null,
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
const beams = [];       // Dragon focus beams: {mesh, core, life}
let pickups = [];       // {kind, x, z, value, bob, life}
let floaters = [];      // DOM-backed {el, x, y, z, vy, life}
/* Interiors: shop doors on the current map, rooms built on first entry, and
   the room the player is currently inside (null while on the battlefield). */
const interior = {
  doors: [], rooms: new Map(), active: null, returnTo: null,
  nearDoor: null, nearCounter: false, nearExit: false, prompt: '', focus: null,
};

const ENEMY_TYPES = {
  ...Regional.stats,
  goblin:  { model: 'grunt',   tint: '#c8f0a0', weapon: 'sword', height: 1.55, r: 0.8, hp: 26, speed: 4.4, damage: 5, xp: 10, gold: 3, name: 'Bone Scout', role: 'Fast skirmisher', blurb: 'A brittle skeleton minion that rushes in first and folds under pressure.' },
  soldier: { model: 'soldier', tint: null, weapon: 'sword', height: 1.9, r: 0.95, hp: 48, speed: 3.1, damage: 8, xp: 14, gold: 6, name: 'Undead Sentinel', role: 'Frontline soldier', blurb: 'A risen skeleton warrior that holds the line with sword and shield.' },
  orc:     { model: 'orcCook', regional:true, tint: '#96ba9a', weaponLabel: 'War cleaver', rig: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' }, height: 2.1, r: 0.95, hp: 80, speed: 3.7, damage: 13, xp: 18, gold: 8, name: 'Blight Warrior', role: 'Heavy infantry', blurb: 'An armed, blight-tinted orc warrior who charges the line.' },
  brute:   { model: 'reaverNew', tint: '#bac8dc', rig: { idle: 'Idle1_Action', walk: 'Walk1_Action', run: 'Walk2_Action', attack: 'Punch_Action', hit: 'Damage_Action', death: 'Death_Action' }, height: 2.35, r: 1.2, hp: 130, speed: 2.1, damage: 18, xp: 24, gold: 12, name: 'Mutant Weaver', role: 'Bruiser', blurb: 'A frost-tinted mutant whose punch hits like a falling tree.' },
  greaterBrute: { model: 'reaverNew', tint: '#a5b4d6', rig: { idle: 'Idle1_Action', walk: 'Walk1_Action', run: 'Walk2_Action', attack: 'Punch_Action', hit: 'Damage_Action', death: 'Death_Action' }, height: 2.35 * 1.5, r: 1.55, hp: 310, speed: 2.3, damage: 32, xp: 38, gold: 20, name: 'Greater Mutant Weaver', role: 'Elite bruiser', blurb: 'A larger, tougher mutant with crushing reach.' },
  wolf:    { model: 'wolf', creature: 'wolf', tint: '#aeb2b8', rig: { idle: 'AnimalArmature|Idle', walk: 'AnimalArmature|Walk', run: 'AnimalArmature|Gallop', attack: 'AnimalArmature|Attack', death: 'AnimalArmature|Death' }, height: 1.15, r: 0.7, hp: 36, speed: 5.2, damage: 7, xp: 12, gold: 4, name: 'Grey Wolf', role: 'Swift beast', blurb: 'A grey hunter that bounds in fast and bites before you turn.' },
  alphaWolf: { model: 'wolf', creature: 'wolf', tint: '#8c939d', rig: { idle: 'AnimalArmature|Idle', walk: 'AnimalArmature|Walk', run: 'AnimalArmature|Gallop', attack: 'AnimalArmature|Attack', death: 'AnimalArmature|Death' }, height: 1.15 * 1.5, r: 0.9, hp: 165, speed: 5.6, damage: 20, xp: 21, gold: 8, name: 'Alpha Grey Wolf', role: 'Pack leader', blurb: 'The bigger, stronger grey wolf that leads the winter pack.' },
  bear:    { model: 'bear', creature: 'bear', tint: null, rig: { idle: 'Bear_Idle', walk: 'Bear_Walk', run: 'Bear_Run', attack: 'Bear_Attack', hit: 'Bear_Hit', death: 'Bear_Death' }, height: 2.05, r: 1.25, hp: 125, speed: 3.0, damage: 17, xp: 26, gold: 11, name: 'Grizzly Bear', role: 'Apex beast', blurb: 'A massive grizzly — slow to rise, devastating when it swings.' },
  // Wave 5 Campaign Minibosses (one unique miniboss per battlefield)
  stoneTroll:     { model: 'stoneTroll',     miniboss: true, creature: 'troll', tint: null, height: 3.4,  r: 1.55, hp: 520, speed: 2.8, damage: 22, xp: 68,  gold: 45, name: 'Stone Troll',       role: 'Wave 5 miniboss', blurb: 'A towering highland troll forged from mossy crag stone.' },
  fireGolemBoss:  { model: 'fireGolemBoss',  miniboss: true, creature: 'golem', tint: null, height: 3.6,  r: 1.65, hp: 620, speed: 2.6, damage: 25, xp: 78,  gold: 52, name: 'Fire Golem',        role: 'Wave 5 miniboss', blurb: 'A furnace-hearted colossus of cracked obsidian and magma.' },
  desertWorm:     { model: 'desertWorm',     miniboss: true, creature: 'worm',  tint: null, height: 3.3,  r: 1.85, hp: 680, speed: 3.2, damage: 26, xp: 85,  gold: 56, name: 'Giant Desert Worm', role: 'Wave 5 miniboss', blurb: 'An enormous sand-burrowing terror lurking beneath the dunes.' },
  giantCrab:      { model: 'giantCrab',      miniboss: true, creature: 'crab',  tint: null, height: 2.7,  r: 1.95, hp: 710, speed: 2.9, damage: 27, xp: 88,  gold: 58, name: 'Giant Tide Crab',   role: 'Wave 5 miniboss', blurb: 'A colossal storm-armoured crustacean of Stormwall harbor.' },
  iceYeti:        { model: 'iceYeti',        miniboss: true, creature: 'yeti',  tint: null, height: 3.5,  r: 1.60, hp: 780, speed: 3.1, damage: 28, xp: 94,  gold: 62, name: 'Ice Yeti',          role: 'Wave 5 miniboss', blurb: 'A savage frostbound beast prowling the peaks of WinterFell.' },
  darkKnightBoss: { model: 'darkKnightBoss',         miniboss: true, weapon: 'greatsword',   tint: '#2e2438', height: 2.75, r: 1.25, hp: 820, speed: 3.5, damage: 30, xp: 100, gold: 66, name: 'Dread Knight',      role: 'Wave 5 miniboss', blurb: 'A fallen royal champion guarding the road to Castleville.' },
};

/* Dragon bosses (spawnDragon reads these exact stats). Base health is 30%
   above the original design and attacks hit 12% harder. */
const DRAGON_TYPES = {
  dragon: { name: 'Arcane Dragon', r: 2.6, hp: 806, speed: 4.0, damage: 28, xp: 120, gold: 80, loot: 'arcane', encounter: 'Boss · Highland Q', weapon: 'Arcane pulse', role: 'Boss dragon', blurb: 'Violet runes blaze across its wings as it gathers power above the highlands.', swatch: 'linear-gradient(160deg,#d975ff,#a047ff)' },
  wyrm: { name: 'Ash Dragon', r: 3.4, hp: 1495, speed: 4.4, damage: 35.84, xp: 250, gold: 150, loot: 'ash', encounter: 'Boss · Forged', weapon: 'Ashfall', role: 'Boss dragon', blurb: 'A charcoal-scaled dragon that scatters embers from the furnaces of Forged.', swatch: 'linear-gradient(160deg,#ff6a24,#483031)' },
  sandKing: { name: 'Sand King Dragon', r: 2.6, hp: 806, speed: 4.0, damage: 28, xp: 120, gold: 80, loot: 'sandKing', encounter: 'Boss · Desert Lands', weapon: 'Dune eruption', role: 'Boss dragon', blurb: 'The king of the dunes raises pillars of sand beneath its prey.', swatch: 'linear-gradient(160deg,#ffc24a,#ffac36)' },
  storm: { name: 'Storm Dragon', r: 3.4, hp: 1495, speed: 4.4, damage: 35.84, xp: 250, gold: 150, loot: 'storm', encounter: 'Boss · Stormwall City', weapon: 'Chain lightning', role: 'Boss dragon', blurb: 'Blue scales crackle with lightning as it circles the harbor.', swatch: 'linear-gradient(160deg,#42efff,#1659be)' },
  ice: { name: 'Ice Dragon', r: 3.0, hp: 1716, speed: 4.0, damage: 32.48, xp: 280, gold: 170, loot: 'ice', encounter: 'Boss · WinterFell', weapon: 'Frost breath', role: 'Boss dragon', blurb: 'A frostbound dragon guarding the mountain passes of WinterFell.', swatch: 'linear-gradient(160deg,#6ce8ff,#ffffff)' },
  black: { name: 'Black Dragon', r: 3.4, hp: 1495, speed: 4.4, damage: 35.84, xp: 250, gold: 150, loot: 'black', encounter: 'Boss · Castleville', weapon: 'Shadow rift', role: 'Boss dragon', blurb: 'A black dragon with crimson fissures guards the gates of Castleville.', swatch: 'linear-gradient(160deg,#ff174e,#110d1b)' },
};
const MODEL_FILES = {
  knight: 'Knight.glb', silverM: 'Knight.glb', goldenM: 'Knight.glb',
  grunt: 'Skeleton_Minion.glb', soldier: 'Skeleton_Warrior.glb',
  brute: 'Barbarian.glb', rogue: 'Rogue.glb', rogueHooded: 'Rogue_Hooded.glb',
  goldenF: 'Rogue_Hooded.glb', mage: 'Mage.glb',
  orcNew: 'OrcWarrior.glb', orcCook: 'OrcCook.glb', reaverNew: 'Monster.glb', wolf: 'Wolf.glb', bear: 'GrizzlyBear.glb',
  glacierStag: 'SwampDeer.glb', duskBat: 'MintBat.glb', fireWolf: 'Hellhound.glb', fireGolem: 'LowPolyGolem.glb',
  sunScorpion: 'DesertScorpion.glb', tideCrab: 'CoconutCrab.glb', thornBoar: 'WarBoar.glb',
  stoneTroll: 'StoneTroll.glb', fireGolemBoss: 'FireGolemMiniboss.glb', desertWorm: 'DesertWorm.glb',
  giantCrab: 'GiantTideCrab.glb', darkKnightBoss: 'DreadKnight.glb', iceYeti: 'IceYeti.glb',
};
const WEAPON_LABELS = {
  sword: 'Sword & Shield', greatsword: 'Greatsword', axe: 'Axe', greataxe: 'Greataxe',
  knife: 'Knife', 'dual-knives': 'Twin blades', crossbow: 'Crossbow', staff: 'Staff', wand: 'Wand',
};

/* Pure Forge Index builder: heroes from the loadouts, enemies from the enemy
   and dragon tables. `maps` is GameMaps.MAPS (each with an enemy palette). */
function buildForgeIndex(loadouts, enemyTypes, dragonTypes, maps, minibossMaps) {
  const mapById = {};
  for (const m of maps || []) mapById[m.id] = m;
  minibossMaps = minibossMaps || (typeof GameProgress !== 'undefined' && GameProgress.MINIBOSSES) || {};
  const heroes = loadouts.filter(lo => lo.heroName).map(lo => {
    const ab = abilityById(lo.id);
    return {
    id: lo.id,
    name: lo.heroName || lo.label,
    loadoutLabel: lo.label,
    className: lo.className || '',
    get level() {
      const saved=window.Warband?.list().find(h=>h.loadout===lo.id);
      return saved ? window.Warband.rank(saved.xp).level : 1;
    },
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
  const foundIn = (type) => {
    const names = (maps || [])
      .filter(m => (m.enemies || []).includes(type) || m.boss === type)
      .map(m => m.name);
    for (const [mapId, minibossType] of Object.entries(minibossMaps)) {
      if (minibossType === type) {
        const map = (maps || []).find(m => m.id === mapId);
        if (map && !names.includes(map.name)) names.push(map.name);
      }
    }
    return names;
  };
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
       modelFile: t.regional ? Regional.files[type]+'.glb' : MODEL_FILES[t.model] || (t.creature ? 'Procedural creature (' + t.creature + ')' : t.model),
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
       modelKey: 'ashDragon', modelFile: 'AshDragon.glb',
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
state.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const combat = CombatFX.create(scene,camera);
const burst = combat.burst;
const fallenDragons = [];
const cameraKick = new THREE.Vector3();
// The Forge uses the same equipped rigs as gameplay, never a second model list.
window.__dk3forge.preparePreview = entry => Regional.files[entry.id]
  ? Regional.preload(loadGLB,[entry.id]) : null;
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
  if(enemy?.regional){
    const ch=Regional.create(entry.id);
    let elapsed=0;
    return {object:ch.wrap,dispose:ch.dispose,update(dt){
      elapsed=(elapsed+dt)%6.5;
      ch.update(dt,elapsed,elapsed<2?'Idle':elapsed<4.5?'Walk':elapsed<5.22?'Attack':'Death');
    }};
  }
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
  const {enemies:types,boss}=currentMap.palette;
  const miniboss=GameProgress.MINIBOSSES?.[selectedMap]||null;
  const q=Chronicle.roster(state.mode,w,types,boss,state.day,GameProgress.waveRoster,miniboss);
  if(state.mode==='raid')return q;
  const last=q.at(-1);
  const end = (DRAGON_TYPES[last] || ENEMY_TYPES[last]?.miniboss) ? q.length - 1 : q.length;
  for (let i = end - 1; i > 0; i--) { const j = randInt(0, i); const tmp = q[i]; q[i] = q[j]; q[j] = tmp; }
  if(['campaign','nightmare','endless'].includes(state.mode)&&[3,6,9].includes(Chronicle.stage(w)))
    q.push({warden:Chronicle.lands[selectedMap][2]});
  return q;
}
function startWave(w) {
  state.spawnNumber=0;
  state.wave = w;
  state.waveDrops = 0;
  if(w>=5)window.DailyRewards?.record('wave5',w);
  if(w===1&&!state.town)maybeShowTip('charge','Tip: Hold Attack 3s to unleash a Charged Attack');
  if(state.mode==='daily'&&state.hero){
    state.hero.dailyRun={day:state.day,count:Math.min(2,w-1)};
    Warband.save(state.hero);
  }
  state.spawnQueue = waveComposition(w);
  window.Endgame?.onWave(w);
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
  AudioSys.music(selectedMap);
  if (state.wave >= MAX_WAVE) {
    state.screen = 'win';
    if (state.mode==='campaign' && state.wave >= 10) {
      state.wallet = GameProgress.complete(state.wallet, selectedMap, state.wave, 0);
      GameProgress.save(state.wallet);
    }
    bestScore = Math.max(bestScore, state.score);
    bestWave = Math.max(bestWave, state.wave);
    saveBest();
    showEndScreen(true);
    AudioSys.victory();
  } else if (window.Boons && Boons.shouldOffer(state.wave, state.mode)) {
    openBoonPicker();
  } else {
    if (state.wave === 2) maybeShowTip('shop', 'Tip: Walk to shop doors between waves to heal & buy boons');
    state.nextWaveIn = 1.6;
  }
}

/* ---------------- Spawning ---------------- */
function matchHeroLevel(e) {
  // Snapshot at spawn, including future projectiles from this enemy.
  e.level = player.level;
  const scale = GameProgress.enemyLevelScale(e.level);
  e.maxHp = e.hp *= scale.hp;
  e.damage *= scale.damage;
  e.projectileDamage = (e.boss ? GameProgress.fireballDamage(e.type) : 18) * scale.damage;
}
function waveScale(){
  const base=GameProgress.waveMultiplier(DIFFICULTY.name,Math.min(10,state.wave));
  return base*(state.mode==='nightmare'?1.8:1)*(1+Math.max(0,state.wave-10)*.08);
}
function spawnEnemy(type,warden=false) {
  if (Object.hasOwn(DRAGON_TYPES,type)) return spawnDragon(type);
  const t = ENEMY_TYPES[type];
  const imported = MODELS[t.model];
  const replacement = ['wolf', 'bear', 'orcNew', 'reaverNew'].includes(t.model);
  const ch = t.regional ? Regional.create(type)
    : imported ? makeCharacter(imported, t.height, t.tint, replacement ? null : t.weapon)
    : t.creature ? CreatureFactory.create(t.creature)
    : makeCharacter(MODELS[t.model === 'orcNew' ? 'soldier' : 'brute'], t.height, t.tint, t.weapon);
  let x, z;
  for (let tries = 0; tries < 16; tries++) {
    const a = rand(0, TAU), d = rand(34, ARENA_R - 4);
    x = player.x + Math.cos(a) * d; z = player.z + Math.sin(a) * d;
    if (Math.hypot(x, z) < ARENA_R - 2 && currentMap.navigation.reachable(x,z)) break;
  }
  x = clamp(x, -ARENA_R + 2, ARENA_R - 2); z = clamp(z, -ARENA_R + 2, ARENA_R - 2);
  if (inPond(x, z)) { x = 0; z = 30; }
  ch.wrap.position.set(x, 0, z);
  scene.add(ch.wrap);
  const wave = waveScale();
  const e = {
    type, x, z, r: t.r,
    hp: t.hp * DIFFICULTY.hp * wave,
    speed: t.speed * rand(0.9, 1.1) * Math.min(1.65,wave),
    damage: t.damage * DIFFICULTY.dmg * wave,
    xp: t.xp, gold: t.gold, name: t.name,
    boss: false, char: ch, mixer: ch.mixer,
    anim: ch.update ? Q_ANIM : resolveRig(imported || MODELS[t.model === 'orcNew' ? 'soldier' : 'brute'], t.rig || RIG_HUMAN),
    attackCd: rand(0.2, 0.7), attackTime: 0, strikeTime: 0,
    hitFlash: 0, walkPhase: rand(0, TAU), fireCd: rand(1.5, 3),
    kbX: 0, kbZ: 0, dead: false, animTime: rand(0, 10),
  };
  currentMap.navigation.place(e);
  ch.wrap.position.set(e.x,0,e.z);
  e.flank = (++state.spawnNumber % 3)-1;
  if (t.miniboss) {
    e.miniboss = true;
    // Keep the worm's mouth near its combat radius while its tail trails behind.
    if(type==='desertWorm' && imported)ch.root.position.z=e.r-.49*ch.root.scale.z;
    e.specialCd=type==='stoneTroll'?MINI_MOVES.stoneTroll.cooldown:4;
    e.orbCd=1;
    e.rushCd=3;
    e.rush=null;
    e.maxHp = e.hp;
    e.attackAngle = 0;
    state.bossRef = e;
    addFloater(player.x, 3.3, player.z, 'Miniboss · ' + e.name, '#ffd27a', 20);
  } else if (warden || (state.wave>=3 && state.spawnNumber===2)) {
    e.elite=true;
    e.hp=Math.max(e.hp*2.1,150*wave*DIFFICULTY.hp);
    e.damage=Math.max(e.damage*1.5,16*DIFFICULTY.dmg);
    e.gold*=2;e.xp*=2;
    ch.wrap.scale.multiplyScalar(1.5);
    if(warden){
      e.warden=true;e.name='Warden · '+e.name;e.hp*=2;e.gold*=3;
      addFloater(player.x,3,player.z,e.name,'#ff9579',18);
    }
    Wilds.mark(e);
  }
  matchHeroLevel(e);
  e.veteran=e.elite||type==='alphaWolf'||type==='greaterBrute';
  if(e.veteran){
    const hit=currentStats().attackDamage+(player.level-1)*5;
    e.maxHp=e.hp=Math.max(e.hp,hit*(e.elite?4:3.5));
  }
  e.staggerMax = e.miniboss ? e.maxHp*.28 : (e.boss ? e.maxHp*0.22 : (e.elite||e.veteran) ? Math.max(40,e.maxHp*0.35) : 0);
  e.stagger = 0;
  e.staggered = 0;
  playAction(ch, e.anim.run);
  enemies.push(e);
  window.Endgame?.onSpawn(e);
  return e;
}
function inPond(x, z) {
  if (!pondInfo) return false;
  const dx = (x - pondInfo.x) / pondInfo.rx, dz = (z - pondInfo.z) / pondInfo.rz;
  return dx * dx + dz * dz < 1;
}
function createDragonModel(kind) {
  const evolved = false;
  const useAsh = !!MODELS.ashDragon;
  const model = useAsh ? MODELS.ashDragon : MODELS.dragonNew;
  if (!model) return DragonFactory.create(kind);
  const ch = makeCharacter(model, DRAGON_TYPES[kind].r > 3 ? 7.0 : 6, null, null);
  const palettes = {
    dragon: { Main: 0xa047ff, Wings: 0xa047ff, Belly: 0xd975ff, Claws: 0x302532 },
    wyrm: { Main: 0x483031, Wings: 0x483031, Belly: 0xff6a24, Claws: 0x302532 },
    sandKing: { Main: 0xffac36, Wings: 0xffac36, Belly: 0xffc24a, Claws: 0x302532 },
    storm: { Main: 0x1659be, Wings: 0x1659be, Belly: 0x42efff, Claws: 0x302532 },
    ice: { Main: 0xffffff, Wings: 0xffffff, Belly: 0x6ce8ff, Claws: 0x302532 },
    black: { Main: 0x110d1b, Wings: 0x110d1b, Belly: 0xff174e, Claws: 0x302532 },
  };
  // Apply UV-matched Inferno / Ice dragon PBR reskins when reusing AshDragon.glb
  const skin = useAsh && MODELS.dragonSkins && MODELS.dragonSkins[kind];
  if (skin) {
    ch.root.traverse(o => {
      if (o.isMesh && o.material) {
        const m = o.material.clone();
        m.map = skin.map || m.map;
        m.color.setHex(skin.tint);
        if (skin.emissiveMap) {
          m.emissiveMap = skin.emissiveMap;
          m.emissive.setHex(skin.emissive);
          m.emissiveIntensity = 1.1;
        }
        m.needsUpdate = true;
        o.material = m;
      }
    });
  }
  // The exported GLB has unnamed materials; its four authored base colours
  // identify body, wings, belly and claws after toon conversion.
  const materialSlot = { '0c0203': 'Main', '030303': 'Wings',
    '533905': 'Belly', '020202': 'Claws' };
  if (!evolved && !useAsh) ch.root.traverse(o => {
    if (o.isMesh && o.material?.color) {
      const name = materialSlot[o.material.color.getHexString()];
      if (palettes[kind][name]) o.material.color.set(palettes[kind][name]).convertSRGBToLinear();
      if (kind === 'wyrm' && o.material.emissive) {
        o.material.emissive.set(name === 'Belly' ? '#ff9a24' : '#d8380a').convertSRGBToLinear();
        o.material.emissiveIntensity = name === 'Belly' ? 0.32 : 0.22;
      } else if (kind === 'dragon' && o.material.emissive) {
        o.material.emissive.set(name === 'Belly' ? '#d975ff' : '#7020a0').convertSRGBToLinear();
        o.material.emissiveIntensity = name === 'Belly' ? 0.28 : 0.14;
      }
    }
  });
  // Ash Dragon: shrouded in live billowing dark smoke & rising embers ("rose from the ashes").
  let ashDispose = null, ashTick = null;
  if (kind === 'wyrm') {
    const ashGroup = new THREE.Group();
    const smokeMats = [0x151114, 0x262023, 0x3f383a].map((hex, idx) => new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(hex) }, uOpacity: { value: 0.62 - idx * 0.1 } },
      vertexShader: `varying vec3 vN; varying vec3 vV;
        void main(){ vN=normalize(normalMatrix*normal); vec4 wp=modelViewMatrix*vec4(position,1.0); vV=normalize(-wp.xyz); gl_Position=projectionMatrix*wp; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec3 vN; varying vec3 vV;
        void main(){ float f=clamp(dot(normalize(vN),normalize(vV)),0.0,1.0); gl_FragColor=vec4(uColor,pow(f,1.9)*uOpacity); }`,
      transparent: true, depthWrite: false, blending: THREE.NormalBlending
    }));
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xff8528, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false });
    const smokePuffs = [];
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(fireGeo, smokeMats[i % 3]);
      ashGroup.add(m);
      smokePuffs.push({ m, phase: i * 0.43, ang: i * 2.399, r: 0.8 + (i % 4) * 0.48, h: 1.8 + (i % 3) * 0.9 });
    }
    const cinders = [];
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(iceCoreGeo, emberMat);
      ashGroup.add(m);
      cinders.push({ m, phase: i * 0.618, ang: i * 1.9, r: 0.9 + (i % 4) * 0.55 });
    }
    const sootRingMat = new THREE.MeshBasicMaterial({ color: 0x161114, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
    const sootRingGeo = new THREE.RingGeometry(0.4, 3.8, 32);
    const sootRing = new THREE.Mesh(sootRingGeo, sootRingMat);
    sootRing.rotation.x = -Math.PI / 2;
    sootRing.position.y = 0.12;
    ashGroup.add(sootRing);
    ch.wrap.add(ashGroup);
    let aTime = 0;
    ashTick = dt => {
      aTime += dt;
      for (const p of smokePuffs) {
        const u = (p.phase + aTime * 0.38) % 1;
        const a = p.ang + aTime * 0.42;
        p.m.position.set(Math.cos(a) * p.r * (0.75 + u * 0.9), 0.7 + u * (p.h + 2.6), Math.sin(a) * p.r * (0.75 + u * 0.9));
        const sc = (1.6 + u * 2.8) * Math.sin(u * Math.PI);
        p.m.scale.setScalar(Math.max(0.01, sc));
      }
      for (const c of cinders) {
        const u = (c.phase + aTime * 0.72) % 1;
        const a = c.ang + aTime * 0.9;
        c.m.position.set(Math.cos(a) * c.r * (0.8 + u * 0.8), 0.6 + u * 4.8, Math.sin(a) * c.r * (0.8 + u * 0.8));
        c.m.scale.setScalar(Math.max(0.01, Math.sin(u * Math.PI) * 0.42));
      }
      sootRing.scale.setScalar(0.92 + 0.12 * Math.sin(aTime * 2.2));
    };
    ashTick(0.2);
    ashDispose = () => {
      ch.wrap.remove(ashGroup);
      smokeMats.forEach(mt => mt.dispose());
      emberMat.dispose(); sootRingMat.dispose(); sootRingGeo.dispose();
    };
  }
  const clips = evolved ? {
    idle:'CharacterArmature|Flying_Idle', attack:'CharacterArmature|Headbutt',
    hit:'CharacterArmature|HitReact', death:'CharacterArmature|Death',
    dash:'CharacterArmature|Fast_Flying'
  } : useAsh ? {
    idle: kind === 'sandKing' ? 'Dragon_Flying' : 'Dragon_Walk',
    fly: 'Dragon_Flying',
    attack:'Dragon_Attack',attackL:'Dragon_Attack_L',
    fire:'Dragon_Fire',hit:'Dragon_Hit',death:'Dragon_Death',
    dash: kind === 'sandKing' ? 'Dragon_Flying' : 'Dragon_Run'
  } : {idle:'Dragon_Flying',fly:'Dragon_Flying',attack:'Dragon_Attack',hit:'Dragon_Hit',
    death:'Dragon_Death',dash:'Dragon_Attack2'};
  let remaining=0, pose='idle';
  playAction(ch,clips.idle);
  function react(name,duration){
    const clipName = clips[name] && ch.actions[clips[name]] ? clips[name] : clips.attack;
    const action=ch.actions[clipName];
    if(!action || pose==='death' || (name==='hit'&&remaining>0))return;
    pose=name;remaining=duration;
    playAction(ch,clipName,{loop:false,restart:true,fade:.07,speed:action.getClip().duration/duration});
  }
  function setFlight(active){
    if(pose==='death')return;
    const clipName = active ? (clips.fly || clips.idle) : clips.idle;
    if(!ch.actions[clipName])return;
    remaining=0; pose=active?'fly':'idle';
    playAction(ch,clipName,{fade:.14,speed:active?1.25:1});
  }
  function update(dt){
    ch.mixer.update(dt);
    if(ashTick) ashTick(dt);
    if(remaining>0 && (remaining-=dt)<=0 && pose!=='death'){
      playAction(ch,clips.idle,{fade:.14});pose='idle';
    }
  }
  return {group:ch.wrap,update,react,setFlight,head:ch.root.getObjectByName('Head'),dispose:()=>{if(ashDispose)ashDispose();ch.dispose();},imported:true};
}
function spawnDragon(kind) {
  AudioSys.music('dragon');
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
    hp: dt.hp,
    speed: dt.speed, damage: dt.damage,
    xp: dt.xp, gold: dt.gold,
    name: dt.name,
    boss: true, mesh: dragon, rig, bobPhase: rand(0, TAU),
    hitFlash: 0, walkPhase: 0, fireCd: 1.2,
    ...GameProgress.dragonFocus(),
    dash: DIFFICULTY.name === 'Hard' ? GameProgress.createDragonDash() : null,
    flight: GameProgress.canFlyPhase(kind) ? GameProgress.createFlightPhase() : null,
    kbX: 0, kbZ: 0, dead: false, animTime: 0,
  };
  const scaling = waveScale();
  e.hp *= DIFFICULTY.hp * scaling * (state.mode==='raid'?2.5:1);
  e.damage *= DIFFICULTY.dmg * scaling;
  matchHeroLevel(e);
  e.speed *= Math.min(1.65,scaling);
  e.staggerMax = e.maxHp * 0.18;
  e.stagger = 0;
  e.staggered = 0;
  state.bossRef = e;
  currentMap.navigation.place(e);
  dragon.position.set(e.x,.9,e.z);
  if (!state.reduceMotion && state.screen==='play' && [5,10].includes(state.wave)) {
    state.intro=1.45;
    $('bossIntro').textContent=e.name;
    $('bossIntro').hidden=false;
    cancelCharge();
  }
  enemies.push(e);
  return e;
}

/* ---------------- Combat ---------------- */
function townCombatBlocked(){
  return state.town && (!currentMap.capital || TownLife.busy || FieldUI.busy || Hometown.busy || journal.open);
}
function combatGround(x,z) {
  return state.town && currentMap?.capital ? CapitalNavigation.height(x,z) : 0;
}
function addFloater(x, y, z, text, color, size, kind) {
  y+=combatGround(x,z);
  const el = document.createElement('div');
  el.className = 'floater' + (kind ? ' floater-' + kind : (size >= 22 ? ' floater-big' : ''));
  el.textContent = text;
  el.style.color = color || '#fff';
  el.style.fontSize = (size || 16) + 'px';
  ui.floaters.appendChild(el);
  floaters.push({ el, x, y, z, vy: 2.8, life: 1.35, big: !!kind || size >= 22 });
}
let ultAura=null;
function ensureUltAura(){
  if(ultAura) return ultAura;
  const group = new THREE.Group();
  group.visible = false;
  const makeShell = (rBot, rTop, h, color, opacity, y) => {
    const geo = new THREE.CylinderGeometry(rTop, rBot, h, 20, 6, true);
    const mat = new THREE.MeshBasicMaterial({color, transparent:true, opacity, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending});
    const m = new THREE.Mesh(geo, mat);
    m.position.y = y;
    group.add(m);
    return m;
  };
  // Single DBZ-style charged aura cone (closest to hero)
  group.userData.inner = makeShell(0.45, 1.2, 3.8, 0xfff2b0, 0.28, 1.9);
  // ground glow
  const ringGeo = new THREE.RingGeometry(0.7, 2.0, 40);
  const ringMat = new THREE.MeshBasicMaterial({color:0xffd36a, transparent:true, opacity:0.28, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending});
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI/2;
  ring.position.y = 0.08;
  group.add(ring);
  group.userData.ring = ring;
  // rising sparks
  const sparkGeo = new THREE.BufferGeometry();
  const N = 24;
  const pos = new Float32Array(N*3);
  for(let i=0;i<N;i++){ pos[i*3]=(Math.random()-0.5)*1.2; pos[i*3+1]=Math.random()*3.5; pos[i*3+2]=(Math.random()-0.5)*1.2; }
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(pos,3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({color:0xfff6c0, size:0.12, transparent:true, opacity:0.8, depthWrite:false, blending:THREE.AdditiveBlending}));
  group.add(sparks);
  group.userData.sparks = sparks;
  group.renderOrder = 3;
  ultAura = group;
  scene.add(group);
  return group;
}
function updateUltAura(){
  const a=ensureUltAura();
  const ready=!!state.ultReady && state.screen==='play' && !interior.active;
  a.visible=ready;
  if(!ready) return;
  const id = ({obsidian:'classic',celestial:'classic',crest:'classic'})[getLoadout().id]||getLoadout().id;
  const col = ({classic:0xffd36a,auric:0xffb347,auricf:0xb388ff,scout:0x7dd3fc,sentinel:0x7ef2c6})[id]||0xffd36a;
  const pale = ({classic:0xfff2b0,auric:0xffdfb0,auricf:0xe2c8ff,scout:0xd6f4ff,sentinel:0xd8fff0})[id]||0xfff2b0;
  a.position.set(player.x,combatGround(player.x,player.z)+0.02,player.z);
  const t = state.time;
  const pulse = 1 + Math.sin(t*10)*0.06;
  const flicker = 0.85 + Math.sin(t*23)*0.15;
  const sway = Math.sin(t*6)*0.04;
  const m=a.userData.inner;
  if(m){
    m.material.color.setHex(pale);
    m.material.opacity = 0.30 * flicker;
    m.scale.set(pulse, 0.95 + Math.sin(t*14)*0.12, pulse);
    m.rotation.y += 0.01;
    m.position.x = sway * 0.5;
  }
  const ring=a.userData.ring;
  ring.material.color.setHex(col);
  ring.material.opacity = 0.22 + Math.sin(t*5)*0.08;
  ring.scale.setScalar(1 + Math.sin(t*4)*0.06);
  const sparks=a.userData.sparks;
  sparks.material.color.setHex(pale);
  const parr = sparks.geometry.attributes.position.array;
  for(let i=0;i<parr.length/3;i++){
    parr[i*3+1] += 0.06 + (i%3)*0.01;
    parr[i*3] += Math.sin(t*8 + i)*0.003;
    parr[i*3+2] += Math.cos(t*7 + i)*0.003;
    if(parr[i*3+1] > 4.2){ parr[i*3+1]=0.2; parr[i*3]=(Math.random()-0.5)*1.4; parr[i*3+2]=(Math.random()-0.5)*1.4; }
  }
  sparks.geometry.attributes.position.needsUpdate = true;
}
function yell(text,color){
  const id = ({obsidian:'classic',celestial:'classic',crest:'classic'})[getLoadout().id]||getLoadout().id;
  const col = color || ({classic:'#ffd36a',auric:'#ffb347',auricf:'#b388ff',scout:'#7dd3fc',sentinel:'#7ef2c6'})[id] || '#ffd36a';
  const msg = String(text||'').toUpperCase();
  state.yell = { text:msg, color:col, until: state.time + 1.8, big:true };
  const f = $('ultFlash');
  if(f){ f.textContent = msg; f.style.setProperty('--ult-color', col); f.classList.remove('show'); void f.offsetWidth; f.classList.add('show'); }
}
function say(text,color){
  const col = color || '#fff0e1';
  state.yell = { text:String(text||''), color:col, until: state.time + 1.4, big:false };
}
function updateYell(){
  const el=$('speech');
  if(!el) return;
  if(state.yell && state.yell.until > state.time && state.screen==='play'){
    el.hidden=false;
    el.classList.toggle('yell', !!state.yell.big);
    if(el.textContent !== state.yell.text) el.textContent = state.yell.text;
    if(state.yell.big){
      el.style.setProperty('--ult-color', state.yell.color||'#ffd36a');
    } else {
      el.style.removeProperty('--ult-color');
      el.style.borderColor = state.yell.color || '#f7b576';
      el.style.color = state.yell.color || '#fff0e1';
    }
    const v = new THREE.Vector3(player.x, 3.4, player.z).project(camera);
    const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
    el.style.left = sx.toFixed(1)+'px';
    el.style.top = sy.toFixed(1)+'px';
  } else {
    if(!el.hidden || el.textContent){
      el.hidden=true; el.classList.remove('yell'); el.textContent='';
      el.style.removeProperty('--ult-color'); el.style.borderColor=''; el.style.color='';
    }
    if(state.yell && state.yell.until <= state.time) state.yell=null;
  }
}
function updateFloaters(dt) {
  updateYell();
  updateUltAura();
  const v = new THREE.Vector3();
  for (const f of floaters) {
    f.y += f.vy * dt; f.vy *= 0.96; f.life -= dt;
    v.set(f.x, f.y, f.z).project(camera);
    const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const pop = f.big ? (1 + Math.max(0, f.life - 1.05) * 0.9) : 1;
    f.el.style.transform = 'translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px) translate(-50%,-50%) scale(' + pop.toFixed(3) + ')';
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
let baseCameraFov = null, cameraFovKick = 0;
function fovKick(delta) {
  if (state.reduceMotion || typeof camera === 'undefined' || !camera) return;
  if (baseCameraFov === null) baseCameraFov = camera.fov;
  cameraFovKick = clamp(cameraFovKick + delta, -8, 12);
}
function comboMomentum() {
  const c = state.combo || 0;
  if (c >= 35) return 1.45;
  if (c >= 20) return 1.3;
  if (c >= 10) return 1.15;
  return 1;
}
let _lootBeamTex = null, _chainOrbTex = null;
const _gameVfxTex = {};
function getGameVfxTex(file, repeatV = false) {
  const key = file + (repeatV ? ':rv' : '');
  if (_gameVfxTex[key]) return _gameVfxTex[key];
  if (typeof THREE === 'undefined' || !THREE.TextureLoader) return null;
  const t = new THREE.TextureLoader().load('ui/lobby-assets/' + file + '?v=1', undefined, undefined, () => { t.userData._dkFailed = true; });
  if (repeatV) { t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; }
  _gameVfxTex[key] = t;
  return t;
}
function spawnMeleeSlashVfx(x, z, facing, range, weapon, combo = 0, tint = null) {
  if (typeof THREE === 'undefined' || typeof scene === 'undefined') return false;
  const heavy = weapon === 'greataxe' || weapon === 'greatsword';
  const dual = weapon === 'dual-knives';
  const color = tint || (dual ? 0xcb87ff : heavy ? 0xff9237 : 0x52e6ff);
  const group = new THREE.Group();
  group.position.set(x, combatGround(x,z)+1.28, z);
  group.rotation.y = facing;
  const mat = new THREE.MeshBasicMaterial({ color, transparent:true, opacity:.94, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending, vertexColors:true });
  const arcs=[];
  function addArc(reverse, lift) {
    const positions=[], colors=[], indices=[];
    for(let i=0;i<=32;i++){
      const t=i/32, angle=(t-.5)*2.1*(reverse?-1:1);
      const width=Math.sin(Math.PI*t)*range*.22;
      for(const radius of [range-width,range]){
        positions.push(Math.sin(angle)*radius,lift+Math.sin(Math.PI*t)*.12,Math.cos(angle)*radius);
        const brightness=Math.sin(Math.PI*t);
        colors.push(brightness,brightness,brightness);
      }
      if(i<32){const j=i*2;indices.push(j,j+1,j+2,j+1,j+3,j+2);}
    }
    const geo=new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    group.add(new THREE.Mesh(geo,mat));
    arcs.push(geo);
  }
  addArc(combo===1,0);
  if(dual)addArc(combo!==1,.18);
  group.renderOrder = 54;
  scene.add(group);
  let life = heavy ? 0.28 : 0.2, max = life;
  const step = () => {
    life -= 0.016;
    const p = 1 - Math.max(0, life / max);
    for(const arc of arcs)arc.setDrawRange(0,Math.min(32,Math.max(1,Math.ceil(p*40)))*6);
    mat.opacity = 0.94 * Math.max(0, 1 - p * p);
    if (life > 0) requestAnimationFrame(step);
    else { scene.remove(group); for(const arc of arcs)arc.dispose(); mat.dispose(); }
  };
  requestAnimationFrame(step);
  return true;
}
function spawnReactionVfx(kind, x, y, z) {
  if (typeof THREE === 'undefined' || typeof scene === 'undefined') return;
  const orbTex = getGameVfxTex('vfx-magic-orb.webp');
  const slashTex = getGameVfxTex('vfx-slash-arc.webp');
  const iceTex = getGameVfxTex('vfx-ice-crystal.webp');
  const flameTex = getGameVfxTex('vfx-flame-plume.webp');
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const meshes = [], disposables = [];
  const addPlane = (tex, w, h, color, px, py, pz, rx, ry, rz, billboard = false) => {
    if (!tex) return null;
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity: 0.96, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz); m.rotation.set(rx, ry, rz);
    m.renderOrder = 56;
    group.add(m);
    meshes.push({ m, mat, billboard });
    disposables.push(geo, mat);
    return m;
  };
  if (kind === 'thermal') {
    addPlane(orbTex, 5.2, 5.2, 0x7ef2ff, 0, y, 0, 0, 0, 0, true);
    addPlane(orbTex, 4.4, 4.4, 0xff9a3c, 0, 0.25, 0, -Math.PI / 2, 0, 0, false);
    addPlane(iceTex, 3.2, 3.6, 0xbef7ff, 0, 1.5, 0, 0, 0, 0, false);
    addPlane(iceTex, 3.2, 3.6, 0xbef7ff, 0, 1.5, 0, 0, Math.PI / 2, 0, false);
  } else if (kind === 'shatter') {
    addPlane(orbTex, 4.2, 4.2, 0xd48cff, 0, y, 0, 0, 0, 0, true);
    for (let i = 0; i < 3; i++) addPlane(slashTex, 4.4, 4.4, i % 2 ? 0xf0ccff : 0xb05cff, 0, y, 0, (i - 1) * 0.65, i * 1.1, i * 0.9, false);
  } else {
    // hemotoxin
    addPlane(orbTex, 6.2, 6.2, 0x5df28f, 0, 0.22, 0, -Math.PI / 2, 0, 0, false);
    addPlane(orbTex, 4.6, 4.6, 0xa8ff54, 0, y, 0, 0, 0, 0, true);
    addPlane(flameTex, 3.4, 4.2, 0x6dff9e, 0, 1.7, 0, 0, 0, 0, false);
    addPlane(flameTex, 3.4, 4.2, 0x6dff9e, 0, 1.7, 0, 0, Math.PI / 2, 0, false);
  }
  if (!meshes.length) return;
  scene.add(group);
  let life = 0.52, max = 0.52;
  const step = () => {
    life -= 0.016;
    const p = 1 - Math.max(0, life / max);
    group.scale.setScalar(0.55 + p * 0.85);
    for (const item of meshes) {
      if (item.billboard && typeof camera !== 'undefined') item.m.quaternion.copy(camera.quaternion);
      item.mat.opacity = 0.96 * Math.max(0, 1 - p * p);
    }
    if (life > 0) requestAnimationFrame(step);
    else { scene.remove(group); disposables.forEach(d => d.dispose?.()); }
  };
  requestAnimationFrame(step);
}
function spawnChainLightning(x1, z1, x2, z2, colorHex = 0x74e8ff) {
  if (typeof THREE === 'undefined' || typeof scene === 'undefined') return;
  if (!_chainOrbTex && THREE.TextureLoader) _chainOrbTex = new THREE.TextureLoader().load('ui/lobby-assets/vfx-magic-orb.webp?v=1');
  const group = new THREE.Group();
  const segs = 7;
  const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xf4feff, transparent: true, opacity: 0.98, depthWrite: false, blending: THREE.AdditiveBlending });
  const glowMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending });
  const coreMeshes = [], glowMeshes = [];
  for (let i = 0; i < segs; i++) {
    const cm = new THREE.Mesh(unitCyl, coreMat);
    const gm = new THREE.Mesh(unitCyl, glowMat);
    group.add(cm, gm);
    coreMeshes.push(cm); glowMeshes.push(gm);
  }
  const flares = [];
  let flareGeo = null, flareMat = null;
  if (_chainOrbTex) {
    flareGeo = new THREE.PlaneGeometry(2.1, 2.1);
    flareMat = new THREE.MeshBasicMaterial({ map: _chainOrbTex, color: colorHex, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    for (const [fx, fz] of [[x1, z1], [x2, z2]]) {
      const fm = new THREE.Mesh(flareGeo, flareMat);
      fm.position.set(fx, 1.5, fz);
      fm.renderOrder = 56;
      group.add(fm);
      flares.push(fm);
    }
  }
  const up = new THREE.Vector3(0, 1, 0), vA = new THREE.Vector3(), vB = new THREE.Vector3(), dir = new THREE.Vector3();
  const rebuild = (intensity) => {
    const dx = x2 - x1, dz = z2 - z1, dist = Math.hypot(dx, dz) || 1;
    const px = -dz / dist, pz = dx / dist;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const env = Math.sin(Math.PI * f);
      const jit = i === 0 || i === segs ? 0 : (Math.random() * 2 - 1) * Math.min(1.1, dist * 0.16) * env;
      const jy = i === 0 || i === segs ? 1.5 : 1.5 + (Math.random() * 2 - 1) * 0.55 * env;
      pts.push([x1 + dx * f + px * jit, jy, z1 + dz * f + pz * jit]);
    }
    for (let i = 0; i < segs; i++) {
      vA.set(pts[i][0], pts[i][1], pts[i][2]);
      vB.set(pts[i + 1][0], pts[i + 1][1], pts[i + 1][2]);
      dir.subVectors(vB, vA);
      const len = dir.length();
      if (len < 0.001) continue;
      dir.normalize();
      for (const [m, rad] of [[coreMeshes[i], 0.048 * intensity], [glowMeshes[i], 0.155 * intensity]]) {
        m.position.copy(vA).add(vB).multiplyScalar(0.5);
        m.scale.set(rad, len, rad);
        m.quaternion.setFromUnitVectors(up, dir);
      }
    }
  };
  rebuild(1);
  group.renderOrder = 55;
  scene.add(group);
  let life = 0.28, max = 0.28, tick = 0;
  const step = () => {
    life -= 0.016;
    const t = Math.max(0, life / max);
    if ((tick -= 0.016) <= 0) { tick = 0.048; rebuild(0.55 + 0.45 * t); }
    coreMat.opacity = 0.98 * t;
    glowMat.opacity = 0.72 * t;
    if (flareMat) {
      flareMat.opacity = 0.95 * t;
      for (const fm of flares) {
        if (typeof camera !== 'undefined') fm.quaternion.copy(camera.quaternion);
        fm.scale.setScalar(0.65 + (1 - t) * 0.65);
      }
    }
    if (life > 0) requestAnimationFrame(step);
    else {
      scene.remove(group);
      unitCyl.dispose(); coreMat.dispose(); glowMat.dispose();
      flareGeo?.dispose(); flareMat?.dispose();
    }
  };
  requestAnimationFrame(step);
}
function spawnLootBeam(x, z, colorHex, tier = 1) {
  if (typeof THREE === 'undefined' || !THREE.TextureLoader || typeof scene === 'undefined') return;
  if (!_lootBeamTex) _lootBeamTex = new THREE.TextureLoader().load('ui/lobby-assets/vfx-loot-beam.webp?v=1');
  const h = tier >= 3 ? 11.5 : tier >= 2 ? 9.0 : 7.0;
  const w = tier >= 3 ? 3.2 : 2.3;
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ map: _lootBeamTex, color: colorHex, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const geo = new THREE.PlaneGeometry(w, h);
  const p1 = new THREE.Mesh(geo, mat); p1.position.y = h / 2;
  const p2 = new THREE.Mesh(geo, mat); p2.position.y = h / 2; p2.rotation.y = Math.PI / 2;
  group.add(p1, p2);
  group.position.set(x, 0.05, z);
  group.renderOrder = 45;
  scene.add(group);
  let life = tier >= 3 ? 3.4 : 2.4, max = life;
  const step = () => {
    life -= 0.016;
    const p = 1 - Math.max(0, life / max);
    group.rotation.y += 0.018;
    const sx = p < 0.08 ? 0.3 + 0.7 * (p / 0.08) : 1.0 - p * 0.25;
    group.scale.set(sx, p < 0.1 ? 0.4 + 0.6 * (p / 0.1) : 1, sx);
    mat.opacity = 0.92 * (p < 0.1 ? p / 0.1 : Math.pow(Math.max(0, 1 - (p - 0.1) / 0.9), 1.4));
    if (life > 0) requestAnimationFrame(step);
    else { scene.remove(group); geo.dispose(); mat.dispose(); }
  };
  requestAnimationFrame(step);
}
function currentSpecHex() {
  if (typeof Chronicle === 'undefined' || typeof CombatFX === 'undefined' || !CombatFX.specHex) return null;
  const spec = Chronicle.specOf(state.hero || (getLoadout && getLoadout().id));
  return spec ? CombatFX.specHex(spec.id) : null;
}
function updateCombat(dt) {
  combat.update(dt,state.reduceMotion);
  if(state.screen==='play'){
    if (charge && !interior.active) combat.aim(player, charge.angle ?? player.facing,
      charge.normalOnly ? currentStats().attackRange : Math.min(charge.skill.range,2*ARENA_R+8), charge.normalOnly ? 0 : chargeProgress());
    if(ability?.id!=='auricf'){
      for(const e of enemies) {
        if(e.dead)continue;
        if(e.boss)combat.dragon(e,player);
        else if(e.strikeTime>0)combat.windup(e,player);
        if((e.burn||e.chilled>0||e.exposed>0||e.bleed)&&combat.afflictions)combat.afflictions(e,state.time||0);
      }
    }
    for(const p of projectiles) combat.trail(p);
  }
  combat.finish(dt);
  for(let i=fallenDragons.length-1;i>=0;i--){
    const e=fallenDragons[i];
    e.fall+=dt;
    if(e.fall>=1.25){
      scene.remove(e.mesh);e.rig.dispose();fallenDragons.splice(i,1);
    }else{
      e.rig.update(dt,state.time);
      if(!state.reduceMotion){
        if(!e.crashed&&e.fall>.65){
          e.crashed=true;burst(e.x,.5,e.z,CombatFX.element(e.type),32,10);shake(.45);
        }
        e.mesh.position.y-=dt*(.6+Math.max(0,e.fall-.5)*12);
        if(!e.rig.imported)e.mesh.rotation.z+=dt*.65;
      }
    }
  }
}
const aerialStrikes = [];
const sandstorms = [];
function clearAerialStrikes() {
  for (const s of aerialStrikes) {
    scene.remove(s.group);
    s.ringGeo.dispose(); s.ringMat.dispose();
    s.fillGeo.dispose(); s.fillMat.dispose();
    s.orbGeo.dispose(); s.orbMat.dispose();
  }
  aerialStrikes.length = 0;
  for (const v of sandstorms) {
    scene.remove(v.group);
    v.parts.forEach(pt => { pt.geo.dispose(); pt.mat.dispose(); });
  }
  sandstorms.length = 0;
}
function spawnSandstormVortex(e, radius, speed, life, enraged) {
  const group = new THREE.Group();
  const ang = angleTo(e.x, e.z, player.x, player.z);
  const sx = e.x + Math.sin(ang) * 2.4;
  const sz = e.z + Math.cos(ang) * 2.4;
  group.position.set(sx, 0, sz);
  const parts = [];
  // Stacked swirling golden-sand vortex funnel rings
  const layers = 7;
  for (let i = 0; i < layers; i++) {
    const frac = i / (layers - 1);
    const r = radius * (0.42 + frac * 0.72);
    const geo = new THREE.TorusGeometry(r, 0.22 + frac * 0.14, 8, 22);
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0xffc24a : 0xd99136,
      transparent: true,
      opacity: 0.78 - frac * 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = Math.PI / 2;
    m.position.y = 0.35 + frac * 5.2;
    group.add(m);
    parts.push({ geo, mat, mesh: m, spin: (i % 2 === 0 ? 1 : -1) * (5 + i * 1.4), baseR: r, idx: i });
  }
  // Base ground warning ring + NB3 rune decal overlay
  const gGeo = new THREE.RingGeometry(Math.max(0.2, radius - 0.25), radius, 32);
  const gMat = new THREE.MeshBasicMaterial({ color: 0xffc24a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const gRing = new THREE.Mesh(gGeo, gMat);
  gRing.rotation.x = -Math.PI / 2;
  gRing.position.y = 0.08;
  group.add(gRing);
  parts.push({ geo: gGeo, mat: gMat, mesh: gRing, spin: 0, baseR: radius, idx: -1 });
  const vRuneTex = getGameVfxTex('vfx-cc0/sand-twirl.webp') || getGameVfxTex('vfx-sandstorm-vortex.webp');
  if (vRuneTex) {
    const dGeo = new THREE.PlaneGeometry(radius * 2.1, radius * 2.1);
    const dMat = new THREE.MeshBasicMaterial({ map: vRuneTex, color: 0xffc24a, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const dMesh = new THREE.Mesh(dGeo, dMat);
    dMesh.rotation.x = -Math.PI / 2;
    dMesh.position.y = 0.1;
    group.add(dMesh);
    parts.push({ geo: dGeo, mat: dMat, mesh: dMesh, spin: 2.2, baseR: radius, idx: -2 });
  }
  const vPlumeTex = getGameVfxTex('vfx-flame-plume.webp');
  if (vPlumeTex) {
    for (let k = 0; k < 2; k++) {
      const pGeo = new THREE.PlaneGeometry(radius * 1.45, 5.2);
      const pMat = new THREE.MeshBasicMaterial({ map: vPlumeTex, color: k ? 0xd99136 : 0xffd07a, transparent: true, opacity: 0.68, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
      const pMesh = new THREE.Mesh(pGeo, pMat);
      pMesh.position.y = 2.6;
      pMesh.rotation.y = k * Math.PI / 2;
      group.add(pMesh);
      parts.push({ geo: pGeo, mat: pMat, mesh: pMesh, spin: 4.5, baseR: radius, idx: -3 });
    }
  }
  scene.add(group);
  const initDmg = Math.max(10, Math.round((e.projectileDamage || e.damage || 28) * (enraged ? 0.9 : 0.7)));
  const tickDmg = Math.max(2, Math.round((e.damage || 28) * (enraged ? 0.22 : 0.16)));
  sandstorms.push({ x: sx, z: sz, radius, speed, life, t: 0, initDmg, tickDmg, group, parts, owner: e });
  AudioSys.bossWarn();
}
function updateSandstorms(dt) {
  for (let i = sandstorms.length - 1; i >= 0; i--) {
    const v = sandstorms[i];
    v.t += dt;
    v.life -= dt;
    // Gently home toward hero so the vortex actively chases
    const dx = player.x - v.x, dz = player.z - v.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.2) {
      v.x += (dx / d) * v.speed * dt;
      v.z += (dz / d) * v.speed * dt;
    }
    v.group.position.set(v.x, 0, v.z);
    for (const pt of v.parts) {
      if (pt.idx >= 0) {
        pt.mesh.rotation.z += pt.spin * dt;
        const wob = Math.sin(v.t * 9 + pt.idx * 0.9) * 0.22;
        pt.mesh.position.x = wob;
        pt.mesh.position.z = Math.cos(v.t * 8 + pt.idx * 0.9) * 0.22;
      } else if (pt.idx === -2) {
        pt.mesh.rotation.z -= pt.spin * dt;
      } else if (pt.idx === -3) {
        pt.mesh.rotation.y += pt.spin * dt;
      } else {
        pt.mat.opacity = 0.55 + 0.3 * Math.sin(v.t * 16);
      }
    }
    if (Math.hypot(player.x - v.x, player.z - v.z) < v.radius + player.r * 0.65) {
      damagePlayer(v.initDmg);
      GameProgress.applySandstormHit(player, v.tickDmg);
      burst(player.x, 1.8, player.z, 0xffc24a, 24, 9);
      addFloater(player.x, 3.8, player.z, 'SANDSTORM! STAGGERED 3s', '#ffc24a', 23, 'big');
      shake(0.38);
      AudioSys.fireball();
      scene.remove(v.group);
      v.parts.forEach(pt => { pt.geo.dispose(); pt.mat.dispose(); });
      sandstorms.splice(i, 1);
      continue;
    }
    if (v.life <= 0) {
      scene.remove(v.group);
      v.parts.forEach(pt => { pt.geo.dispose(); pt.mat.dispose(); });
      sandstorms.splice(i, 1);
    }
  }
}
function spawnAerialStrike(e, tx, tz, radius, warnTime, enraged) {
  const isBlack = e.type === 'black';
  const color = isBlack ? 0xff174e : 0xffc24a;
  const edgeColor = isBlack ? 0x6b0b2e : 0xff7a1a;
  const group = new THREE.Group();
  const x = clamp(tx, -ARENA_R + 2.5, ARENA_R - 2.5);
  const z = clamp(tz, -ARENA_R + 2.5, ARENA_R - 2.5);
  group.position.set(x, 0, z);
  const ringGeo = new THREE.RingGeometry(Math.max(0.2, radius - 0.34), radius, 36);
  const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.09;
  group.add(ring);
  const fillGeo = new THREE.CircleGeometry(radius, 36);
  const fillMat = new THREE.MeshBasicMaterial({ color: edgeColor, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
  const fill = new THREE.Mesh(fillGeo, fillMat);
  fill.rotation.x = -Math.PI / 2;
  fill.position.y = 0.07;
  fill.scale.setScalar(0.05);
  group.add(fill);
  const orbGeo = new THREE.SphereGeometry(enraged ? 1.15 : 0.95, 14, 12);
  const orbMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
  const orb = new THREE.Mesh(orbGeo, orbMat);
  orb.position.y = 22;
  group.add(orb);
  scene.add(group);
  const dmg = (e.projectileDamage || e.damage || 30) * (enraged ? 1.3 : 1.1);
  aerialStrikes.push({ owner: e, x, z, radius, t: 0, warnTime, dmg, color, group, ringGeo, ringMat, fillGeo, fillMat, fill, orbGeo, orbMat, orb, warned: false });
  AudioSys.bossWarn();
}
function updateAerialStrikes(dt) {
  for (let i = aerialStrikes.length - 1; i >= 0; i--) {
    const s = aerialStrikes[i];
    s.t += dt;
    const p = Math.min(1, s.t / Math.max(0.15, s.warnTime));
    s.fill.scale.setScalar(Math.max(0.05, p));
    s.ringMat.opacity = 0.55 + 0.4 * Math.sin(s.t * 22);
    // Accelerating drop from sky onto target ring
    s.orb.position.y = 22 * (1 - p * p);
    s.orb.scale.setScalar(0.75 + p * 0.65);
    if (s.t >= s.warnTime) {
      if (combat?.impact) combat.impact(s.x, 1.1, s.z, s.color, true);
      if (combat?.decal) combat.decal(s.x, s.z, s.radius, s.color, 2.8, 'scorch');
      burst(s.x, 0.9, s.z, s.color, 22, 8);
      AudioSys.fireball();
      shake(0.32);
      if (Math.hypot(player.x - s.x, player.z - s.z) < s.radius + player.r) {
        damagePlayer(s.dmg);
        if (preferences.damageNumbers) addFloater(player.x, 3.0, player.z, '−' + Math.round(s.dmg), s.owner?.type === 'black' ? '#ff4a7c' : '#ffc24a', 22);
      }
      scene.remove(s.group);
      s.ringGeo.dispose(); s.ringMat.dispose();
      s.fillGeo.dispose(); s.fillMat.dispose();
      s.orbGeo.dispose(); s.orbMat.dispose();
      aerialStrikes.splice(i, 1);
    }
  }
}
function clearCombat(){
  rush = null;
  chargeCooldown = 0;
  cancelCharge();
  combat.clear();
  clearAerialStrikes();
  cameraKick.set(0,0,0);
  for(const e of fallenDragons){scene.remove(e.mesh);e.rig.dispose()}
  fallenDragons.length=0;
}
function damageEnemy(e, dmg, knockAngle, force = 1, fromProc = false) {
  if(e.dead || (e.flight && e.flight.phase === 'airborne' && !GameProgress.isLowHoverFlight(e.type)))return;
  const boon=window.Boons&&state.runBoons?Boons.summary(state.runBoons):null;
  Lodge.charge((e.boss?5:3)*(player.level>=20?2:1));
  dmg*=state.build.multiplier;
  if(boon && (e.boss||e.elite)) dmg*=boon.bossMult;
  const weapon = Equipment.equipped(state.hero, 0);
  const riposte=player.riposte>0;
  if(riposte && !fromProc) player.riposte=0;
  const critChance=.04 + state.build.crit + Equipment.power(Equipment.equipped(state.hero,2))/100 + (boon?boon.critChance:0);
  const crit = riposte || (state.hero && Math.random() < critChance) || (!state.hero && boon && Math.random() < boon.critChance);
  if (crit) dmg *= (riposte ? 1.6 : 1.5) + (boon ? boon.critMult : 0);
  if (crit && !fromProc && dmg > (state.runBiggestCrit || 0)) state.runBiggestCrit = Math.round(dmg);
  if (weapon && !fromProc && Math.random() < Equipment.procPercent(state.hero)/100) {
    combat.impact(e.x,1.5,e.z,parseInt(Equipment.sparks[weapon.element].slice(1),16));
    if (weapon.element===0) dmg += 6;
    if (weapon.element===1) e.chilled = 1.6;
    if (weapon.element===2) { dmg += 3; force *= 1.6; }
  }
  if(boon && !fromProc){
    if(boon.burnDmg>0) e.burn={dmg:boon.burnDmg,ticks:2,next:1};
    if(boon.slowSec>0) e.chilled=Math.max(e.chilled||0,boon.slowSec);
  }
  if (e.exposed > 0) dmg *= 1.05;
  // Elemental Reaction: Thermal Shock (Burn + Chilled -> AoE steam burst!)
  if (!fromProc && e.burn && e.chilled > 0 && (state.time || 0) >= (e.reactionCd || 0)) {
    e.reactionCd = (state.time || 0) + 2.5;
    state.runReactions = (state.runReactions || 0) + 1;
    const shockDmg = Math.max(18, Math.round(dmg * 0.65));
    combat.impact(e.x, e.boss ? 2.4 : 1.4, e.z, 0x7ef2ff, true);
    spawnReactionVfx('thermal', e.x, e.boss ? 2.4 : 1.5, e.z);
    if (combat.decal) combat.decal(e.x, e.z, 3.8, 0x7ef2ff, 2.2, 'scorch');
    burst(e.x, 1.8, e.z, 0xffaa44, 14, 7);
    addFloater(e.x, e.boss ? 4.2 : 3.2, e.z, 'THERMAL SHOCK!', '#8ef7ff', 21, 'big');
    fovKick(2.8);
    for (const o of enemies) {
      if (o !== e && !o.dead && Math.hypot(o.x - e.x, o.z - e.z) <= 4.8) {
        damageEnemy(o, shockDmg, angleTo(e.x, e.z, o.x, o.z), 0.7, true);
      }
    }
  }
  // Elemental Reaction: Armor Shatter (Exposed + Crit -> massive stagger burst!)
  if (!fromProc && e.exposed > 0 && crit) {
    e.exposed = 0;
    state.runReactions = (state.runReactions || 0) + 1;
    if (e.staggerMax > 0) e.stagger = Math.min(e.staggerMax, (e.stagger || 0) + e.staggerMax * 0.35);
    e.staggered = Math.max(e.staggered || 0, e.boss ? 0.55 : 0.9);
    combat.impact(e.x, e.boss ? 2.6 : 1.5, e.z, 0xd48cff, true);
    spawnReactionVfx('shatter', e.x, e.boss ? 2.5 : 1.5, e.z);
    addFloater(e.x, e.boss ? 4.4 : 3.3, e.z, 'ARMOR SHATTER!', '#e2a8ff', 21, 'big');
  }
  e.hp -= dmg;
  window.Endgame?.onHit(e, dmg);
  if (e.boss && e.flight && e.hp > 0) GameProgress.checkFlightSegments(e);
  // Every miniboss and dragon spawns 2 random elites whenever a 20% HP segment (of 5) depletes
  if ((e.boss || e.miniboss) && !e.dead && e.hp > 0 && e.maxHp > 0) {
    const segs = GameProgress.DRAGON_HP_SEGMENTS || 5;
    const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
    const depleted = Math.min(segs - 1, Math.floor((1 - ratio) * segs + 1e-9));
    const prev = e.eliteSegmentsDepleted || 0;
    if (depleted > prev) {
      const crossed = depleted - prev;
      e.eliteSegmentsDepleted = depleted;
      const pool = (currentMap?.enemies && currentMap.enemies.length) ? currentMap.enemies : ['goblin', 'soldier', 'orc', 'brute'];
      if (typeof spawnEnemy === 'function') {
        for (let c = 0; c < crossed; c++) {
          for (const s of [-1, 1]) {
            const pick = pool[Math.floor(Math.random() * pool.length)];
            const ex = clamp(e.x + s * (4.5 + c * 1.2), -ARENA_R + 3, ARENA_R - 3);
            const ez = clamp(e.z + 2.5 + c * 0.8, -ARENA_R + 3, ARENA_R - 3);
            const ne = spawnEnemy(pick, true);
            if (ne) {
              ne.x = ex; ne.z = ez;
              if (ne.char?.wrap) ne.char.wrap.position.set(ex, 0, ez);
              if (ne.mesh) ne.mesh.position.set(ex, 0, ez);
              currentMap?.navigation?.place?.(ne);
            }
          }
        }
      }
      addFloater(e.x, e.boss ? 5.2 : 4.2, e.z, 'ELITE REINFORCEMENTS!', '#ffca6b', 22, 'big');
    }
  }
  if(!fromProc && state.build?.lifesteal>0) player.hp=Math.min(player.maxHp,player.hp+dmg*state.build.lifesteal);
  if(!fromProc && state.build?.burn>0) e.burn={dmg:Math.max(e.burn?.dmg||0,state.build.burn),ticks:Math.max(e.burn?.ticks||0,3),next:1};
  e.hitFlash = 0.12;
  if(state.combo>0) state.comboTimer=Math.max(state.comboTimer,2.6);
  if (knockAngle !== null && force && (!e.boss || (e.focusPhase==='idle' && !e.staggered))) {
    const kb = (e.boss ? 1.2 : e.veteran ? 2.4 : 6) * force;
    e.kbX += Math.sin(knockAngle) * kb;
    e.kbZ += Math.cos(knockAngle) * kb;
  }
  if(preferences.damageNumbers)addFloater(e.x, 2.6, e.z, Math.round(dmg)+(crit?'!':''), riposte?'#86f3ff':crit?'#ff886a':'#ffe08a', riposte?25:crit?23:17, riposte?'parry':(crit?'crit':''));
  if((crit || e.boss) && !fromProc) {
    vibrateHit(crit?22:12);
    if(crit&&!state.reduceMotion){
      const duration=({greataxe:.068,greatsword:.062,'dual-knives':.022,crossbow:.028,staff:.036})[getLoadout().weapon]||.044;
      state.hitstop=Math.max(state.hitstop||0,duration);
    }
    if(crit) shake(e.boss?0.24:0.14);
  }
  if(e.staggerMax>0 && !fromProc){
    const stagMult = comboMomentum() > 1 ? 1 + (comboMomentum() - 1) * 0.9 : 1;
    e.stagger = Math.min(e.staggerMax, (e.stagger||0) + dmg * stagMult * (riposte?1.8:crit?1.4:1) + (force>=3?8:0));
    if(e.stagger>=e.staggerMax && !e.staggered){
      e.stagger = 0;
      e.staggered = e.boss ? 1.2 : 1.6;
      e.attackCd = Math.max(e.attackCd||0, e.staggered);
      e.attackTime = 0; e.strikeTime = 0; e.charging = 0; e.special=null; e.rush=null;
      if(e.focusPhase && e.focusPhase!=='idle'){ e.focusPhase='idle'; e.beamWarned=false; }
      if(!e._staggerFloatCd || state.time>=e._staggerFloatCd){ addFloater(e.x,(e.boss?3.6:2.8),e.z,'STAGGER!', '#ffd36a', e.boss?24:20,'big'); e._staggerFloatCd = state.time + 0.8; }
      shake(e.boss?0.18:0.1);
    }
  }
  const mesh = e.boss ? e.mesh : (e.char?.root || e.mesh);
  if (mesh) combat.flash(mesh,riposte?0x86f3ff:0xffe0a4,.14);
  const heroTint = !fromProc ? currentSpecHex() : null;
  if(!fromProc){
    e.impactAngle=knockAngle??Math.atan2(e.x-player.x,e.z-player.z);
    globalThis.WorldVisuals?.impact(e,e.impactAngle,heroTint||0xffcb58,crit||riposte);
  }
  combat.impact(e.x,e.boss?2.5:1.25,e.z,riposte?0x86f3ff:e.boss?CombatFX.element(e.type):(heroTint||0xffcb58),!!crit);
  // Dragon Boss Phase Shifts tied directly to the 50% and 25% HP bar ticks.
  if (e.boss && !e.dead && e.hp > 0 && e.maxHp > 0) {
    const hpRatio = e.hp / e.maxHp;
    const bCol = CombatFX.element(e.type);
    if (hpRatio <= 0.5 && !e.phase2) {
      e.phase2 = true;
      e.speed *= 1.18;
      e.attackCd = 0.6;
      combat.impact(e.x, 2.8, e.z, bCol, true);
      if (combat.decal) combat.decal(e.x, e.z, 6.2, bCol, 4.5, 'scorch');
      burst(e.x, 2.4, e.z, bCol, 28, 10);
      fovKick(5.5); shake(0.5);
      addFloater(e.x, 4.8, e.z, 'PHASE II · REINFORCEMENTS!', '#ffca6b', 25, 'big');
      const escortType = currentMap?.enemies?.[0] || 'goblin';
      if (typeof spawnEnemy === 'function') {
        for (const s of [-1, 1]) {
          const ex = clamp(e.x + s * 4.5, -ARENA_R + 3, ARENA_R - 3);
          const ez = clamp(e.z + 2.5, -ARENA_R + 3, ARENA_R - 3);
          spawnEnemy(escortType, ex, ez);
        }
      }
      if (e.flight && !e.dead && e.hp > 0) {
        GameProgress.checkFlightSegments(e);
      }
    } else if (hpRatio <= 0.25 && !e.phase3) {
      e.phase3 = true;
      e.speed *= 1.12;
      if (e.staggerMax > 0) e.stagger = Math.max(e.stagger || 0, e.staggerMax * 0.55);
      combat.impact(e.x, 3.0, e.z, bCol, true);
      if (combat.decal) combat.decal(e.x, e.z, 8.0, bCol, 5.5, 'scorch');
      burst(e.x, 2.6, e.z, 0xffe49e, 34, 12);
      fovKick(6.5); shake(0.65);
      addFloater(e.x, 5.0, e.z, 'PHASE III · DESPERATION!', '#ff6e7a', 26, 'big');
    }
  }
  if(boon && !fromProc && boon.chainChance>0 && Math.random()<boon.chainChance){
    const near=enemies.find(o=>o!==e && !o.dead && Math.hypot(o.x-e.x,o.z-e.z)<9);
    if(near){
      spawnChainLightning(e.x, e.z, near.x, near.z, 0x74e8ff);
      combat.impact(near.x,1.5,near.z,0x82d8ff,false);
      damageEnemy(near,dmg*boon.chainDmg,angleTo(e.x,e.z,near.x,near.z),0.4,true);
    }
  }
  if (e.hp <= 0) killEnemy(e); else if (knockAngle !== null && !fromProc) {
     AudioSys.hit(crit);
     if(e.boss)e.rig.react?.('hit',.26);
     if (e.char && e.char.hurt) e.char.hurt();
     if (e.char && !e.char.update && !e.veteran && !e.miniboss) {
       e.attackTime = 0; e.strikeTime = 0;
       playAction(e.char, e.anim.hit, { loop: false, restart: true, fade: 0.06 });
     }
   }
}
function killEnemy(e) {
  if (e.dead||state.screen==='over') return;
  e.dead = true;
  state.kills++;
  window.Endgame?.onKill(e);
  const boon=window.Boons&&state.runBoons?Boons.summary(state.runBoons):null;
  // Kill-streak combo meter rewards aggressive pacing with bonus gold and score.
  state.combo=(state.combo||0)+1;
  state.comboTimer=4.5;
  state.bestCombo=Math.max(state.bestCombo||0,state.combo);
  if([5,10,20,35,50].includes(state.combo))AudioSys.combo();
  window.DailyRewards?.record('slay',1);
  if(e.elite)window.DailyRewards?.record('elites',1);
  if(e.boss)window.DailyRewards?.record('boss',1);
  window.DailyRewards?.record('combo',state.combo);
  updateComboUI(true);
  const comboBonus=1+Math.min(.5,Math.floor(state.combo/5)*.05);
  if(Expedition.quest&&!Expedition.quest.done&&state.kills-Expedition.quest.start<=8)Expedition.saveQuest();
  state.score += Math.round((e.boss ? 1000 : 50 + state.wave * 5) * comboBonus);
  const gold=Math.max(1,Math.round(e.gold*0.45*(state.mode==='nightmare'?1.6:1)*(boon?boon.goldMult:1)*comboBonus));
  awardRunGold(gold);
  Lodge.track(e);
  if(boon && boon.lifestealPct>0){
    const heal=Math.max(1,Math.round(player.maxHp*boon.lifestealPct));
    player.hp=Math.min(player.maxHp,player.hp+heal);
  }
  // Rewarding loot system: dragons always drop trophies, elites frequently drop gear,
  // and ordinary foes feed a pity counter so dry streaks always pay out.
  if (state.hero) {
    const item=Equipment.combatDrop(e.boss ? DRAGON_TYPES[e.type].loot : e.elite ? 'elite' : e.type, state.hero, Math.random, state.waveDrops || 0) || (window.Endgame?.bonusDrop(e) ? Equipment.combatDrop('elite', state.hero, Math.random, 0) : null);
    if(item)window.Endgame?.onDrop(item);
    if(item){
      awardGear(item,e.x,e.z);
      state.runDrops=(state.runDrops||0)+1;
      if(!e.boss) state.waveDrops=(state.waveDrops||0)+1;
      AudioSys.loot(item.tier);
      const hue=Equipment.hues[item.tier]||'#ffe08a';
      const hex=parseInt(hue.slice(1),16);
      burst(e.x,1.9,e.z,hex,item.tier>=3?26:14,item.tier>=3?10:6);
      spawnLootBeam(e.x,e.z,hex,item.tier);
      addFloater(e.x,3.3,e.z,`${Equipment.tiers[item.tier]} drop!`,hue,item.tier>=3?22:18);
    } else Warband.save(state.hero);
  }
  gainXP(Math.max(1,Math.round(e.xp*0.60*(boon?boon.xpMult:1))));
  if (ability && ability.id === 'scout') {
    // Hunter & Prey: each kill the wolves make restores 2 health to the hero.
    player.hp = Math.min(player.maxHp, player.hp + 2);
    addFloater(player.x, 2.6, player.z, '+2', '#7dffb0', 15);
  }
  // Elemental Reaction: Hemotoxin (killing a Bleeding + Burning/Chilled foe chains toxic burst!)
  if (e.bleed && (e.burn || e.chilled > 0)) {
    state.runReactions = (state.runReactions || 0) + 1;
    const toxDmg = Math.max(22, Math.round(25 + (player.level || 1) * 6));
    combat.impact(e.x, 1.6, e.z, 0x5df28f, true);
    spawnReactionVfx('hemotoxin', e.x, 1.5, e.z);
    if (combat.decal) combat.decal(e.x, e.z, 4.4, 0x5df28f, 3.2, 'venomblade');
    addFloater(e.x, 3.4, e.z, 'HEMOTOXIN!', '#6dff9e', 21, 'big');
    for (const o of enemies) {
      if (o !== e && !o.dead && Math.hypot(o.x - e.x, o.z - e.z) <= 5.5) {
        damageEnemy(o, toxDmg, angleTo(e.x, e.z, o.x, o.z), 0.6, true);
      }
    }
  }
  if(!e.boss)burst(e.x,1.6,e.z,0xffad51,12,8);
  else state.hitstop=Math.max(state.hitstop||0,.11);
  shake(e.boss ? 0.55 : 0.18);
  AudioSys.enemyDie();
  addFloater(e.x, 2.2, e.z, '+' + gold + 'g', '#ffd700', 15);
  // remove from scene after death anim
  const ch = e.char;
  if (ch) {
    if (ch.die) ch.die();
    const death = playAction(ch, e.anim.death, { loop: false, restart: true, fade: 0.1 });
    corpses.push({ char: ch, life: death ? death.getClip().duration + 0.2 : 1.2 });
  } else if (e.mesh) {
    // dragon death: burst + sink
    combat.impact(e.x,3,e.z,CombatFX.element(e.type),true);
    e.rig.react?.('death',.84);
    e.fall=0;
    fallenDragons.push(e);
  }
  if (e.boss) {
    for (let i = 0; i < 3; i++) spawnCoin(e.x + rand(-4, 4), e.z + rand(-4, 4), 8);
    spawnPotion(e.x, e.z);
  } else if (e.elite) {
    if (Math.random() < 0.20) spawnCoin(e.x, e.z, randInt(2, 5));
    if (Math.random() < 0.05 && player.potions < player.maxPotions) spawnPotion(e.x, e.z);
  }
}
function awardRunGold(amount) {
  if(state.screen==='over')return;
  state.gold+=amount;
  if(state.runLoot)state.runLoot.gold+=amount;
}
function gainXP(amount) {
  if(state.runLoot)state.runLoot.xp+=amount;
  if (state.hero) {
    state.hero.xp = (state.hero.xp||0)+amount;
    Warband.save(state.hero);
  }
  player.xp += amount;
  while (player.xp >= player.xpNext) {
    player.xp -= player.xpNext;
    player.level++;
    if(player.level%5===0){
      Lodge.refresh();
      addFloater(player.x,4.5,player.z,'Skill point · Pause → Skills','#ffcf78',17);
    }
    player.xpNext = Math.floor(player.xpNext * 1.62) + 45;
    player.maxHp += 18; player.damage += 5;
    player.hp = Math.min(player.maxHp, player.hp + Math.floor(player.maxHp * 0.35));
    addFloater(player.x, 3.6, player.z, 'LEVEL UP!', '#7dffb0', 28, 'big');
    burst(player.x, 1.6, player.z, 0x7dffb0, 24, 8);
    AudioSys.levelUp();
    const lf = $('levelFlash'); if (lf) { lf.classList.remove('on'); void lf.offsetWidth; lf.classList.add('on'); }
  }
}
function damagePlayer(dmg) {
  if(player.dashTime>.08)Lodge.counter(true);
  if (player.invuln > 0 || player.dashTime > 0) return;
  if (player.guard>0) {
    const parried = player.guard>.22;
    if(parried)Lodge.counter(false);
    player.invuln=.45;player.guard=0;player.guardCd=.7;
    combat.impact(player.x,1.5,player.z,0x82dfff);
    if(!parried){
      addFloater(player.x,2.7,player.z,'BLOCK','#acf3ff',22,'block');
    shake(0.12);
      AudioSys.hit();
    }
    return;
  }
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
  vibrateHit(36);
  player.invuln = 0.8;
  player.hurtFlash = 0.3;
  ui.hurtVin.classList.add('on');
  setTimeout(() => ui.hurtVin.classList.remove('on'), 260);
  shake(0.35);
  AudioSys.hurt();
  combat.impact(player.x,1.5,player.z,0xff4657);
  if(player.character)combat.flash(player.character.root,0xff2837,.3);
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
window.hazardFlash = function (color) {
  if (state.reduceMotion) return;
  const el = $('hazardFlash');
  if (!el) return;
  el.style.background = color;
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
};

/* ---------------- Pickups ---------------- */
const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16);
const coinMat = new THREE.MeshToonMaterial({ color: 0xffd700, gradientMap:Toon.init(), emissive: 0x664400, emissiveIntensity: 0.7 });
const potionGeo = new THREE.SphereGeometry(0.45, 10, 10);
const potionMat = new THREE.MeshStandardMaterial({ color: 0xff4d6d, roughness: 0.3, emissive: 0x5a0a1e, emissiveIntensity: 0.8 });
const lootBatches={coin:[],potion:[]};
const lootPose=new THREE.Object3D();
function clearLoot(){
  for(const batches of Object.values(lootBatches)){
    for(const batch of batches){batch.count=0;batch.visible=false;}
  }
}
function drawLoot(pk){
  const batches=lootBatches[pk.kind],coin=pk.kind==='coin';
  let batch=batches.find(b=>b.count<b.instanceMatrix.count);
  if(!batch){
    batch=new THREE.InstancedMesh(coin?coinGeo:potionGeo,coin?coinMat:potionMat,64);
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    batch.count=0;batch.frustumCulled=false;batch.castShadow=true;
    batches.push(batch);scene.add(batch);
  }
  lootPose.position.set(pk.x,.75+(pk.y||0)+Math.sin(pk.bob)*.22,pk.z);
  lootPose.rotation.set(coin?1.15:0,pk.bob*.67,0,'YXZ');
  lootPose.updateMatrix();
  batch.setMatrixAt(batch.count++,lootPose.matrix);
  if(!batch.visible){batch.visible=true;batch.instanceMatrix.needsUpdate=true;}
}
function spawnCoin(x, z, value) {
  pickups.push({ kind: 'coin', x, z, y: 0.9, vy: 5.2, value, bob: rand(0, TAU), life: 14 });
}
function spawnPotion(x, z) {
  pickups.push({ kind: 'potion', x, z, y: 0.9, vy: 5.8, bob: rand(0, TAU), life: 14 });
}
function updatePickups(dt) {
  clearLoot();
  let kept=0;
  for (const pk of pickups) {
    pk.life -= dt; pk.bob += dt * 3;
    if (pk.y > 0 || pk.vy) {
      pk.y = (pk.y || 0) + (pk.vy || 0) * dt;
      pk.vy = (pk.vy || 0) - 18 * dt;
      if (pk.y <= 0) { pk.y = 0; pk.vy = Math.abs(pk.vy) > 1.8 ? -pk.vy * 0.35 : 0; }
    }
    const d = Math.hypot(pk.x - player.x, pk.z - player.z);
    if (d < 6.4) {
      const pull = clamp((1 - d / 6.4) * 0.28 + 0.08, 0.08, 0.34);
      pk.x = lerp(pk.x, player.x, pull); pk.z = lerp(pk.z, player.z, pull);
    }
    if (d < 1.6) {
      if (pk.kind === 'coin') { awardRunGold(pk.value); state.score += pk.value * 10; AudioSys.coin(); addFloater(pk.x, 1.8, pk.z, '+' + pk.value + 'g', '#ffd700', 14); }
      else if (player.potions < player.maxPotions) { player.potions++; addFloater(pk.x, 1.8, pk.z, '+Potion', '#ff7d9c', 15); AudioSys.potion(); }
      else { state.score += 150; addFloater(pk.x, 1.8, pk.z, '+150', '#ffd700', 13); }
      pk.life = 0;
    }
    if(pk.life>0){pickups[kept++]=pk;drawLoot(pk);}
  }
  pickups.length=kept;
}

/* ---------------- Fireballs ---------------- */
const fireGeo = new THREE.SphereGeometry(0.42, 16, 16);
const fireShellGeo = new THREE.DodecahedronGeometry(0.56, 1);
const fireTailGeo = new THREE.ConeGeometry(0.44, 1.9, 14, 1, true).translate(0, -0.95, 0);
const fireRingGeo = new THREE.TorusGeometry(0.58, 0.048, 8, 24);
const iceLanceGeo = new THREE.ConeGeometry(0.24, 1.85, 6).translate(0, 0.62, 0);
const iceButtGeo = new THREE.ConeGeometry(0.24, 0.68, 6).rotateX(Math.PI).translate(0, -0.64, 0);
const iceShardGeo = new THREE.ConeGeometry(0.11, 0.92, 4).translate(0, 0.16, 0);
const iceCoreGeo = new THREE.OctahedronGeometry(0.26, 0);
const starSpokeGeo = new THREE.OctahedronGeometry(0.22, 0);
const bossShotGeo = {
  dragon: new THREE.DodecahedronGeometry(.42, 1),
  wyrm: new THREE.IcosahedronGeometry(.42, 1),
  ice: new THREE.OctahedronGeometry(.44, 1),
};
const _sharedOrbGeos = new Set([fireGeo, fireShellGeo, fireTailGeo, fireRingGeo, iceLanceGeo, iceButtGeo, iceShardGeo, iceCoreGeo, starSpokeGeo, bossShotGeo.dragon, bossShotGeo.wyrm, bossShotGeo.ice]);
function makeSoftHaloMat(colorHex, opacity = 0.75) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(colorHex) }, uOpacity: { value: opacity } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main(){ vN=normalize(normalMatrix*normal); vec4 wp=modelViewMatrix*vec4(position,1.0); vV=normalize(-wp.xyz); gl_Position=projectionMatrix*wp; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec3 vN; varying vec3 vV;
      void main(){ float f=clamp(dot(normalize(vN),normalize(vV)),0.0,1.0); float glow=pow(f,2.6); gl_FragColor=vec4(uColor,glow*uOpacity); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
}
function makeTailShaderMat(midHex, outerHex) {
  return new THREE.ShaderMaterial({
    uniforms: { uMid: { value: new THREE.Color(midHex) }, uOuter: { value: new THREE.Color(outerHex) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uMid; uniform vec3 uOuter; varying vec2 vUv;
      void main(){ float len=smoothstep(0.0,1.0,vUv.y); float alpha=pow(len,1.55)*0.82; vec3 col=mix(uOuter,uMid,len); gl_FragColor=vec4(col,alpha); }`,
    side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
}
function makeArcaneTwinStars(scale = 1.05) {
  const g = new THREE.Group();
  const makeStarHead = (coreHex, haloHex) => {
    const sg = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: coreHex });
    const sx = new THREE.Mesh(starSpokeGeo, mat); sx.scale.set(2.1, 0.34, 0.34);
    const sy = new THREE.Mesh(starSpokeGeo, mat); sy.scale.set(0.34, 2.1, 0.34);
    const sz = new THREE.Mesh(starSpokeGeo, mat); sz.scale.set(0.34, 0.34, 2.1);
    const core = new THREE.Mesh(iceCoreGeo, mat); core.scale.setScalar(0.85);
    const halo = new THREE.Mesh(fireGeo, makeSoftHaloMat(haloHex, 0.85)); halo.scale.setScalar(1.65);
    sg.add(halo, sx, sy, sz, core);
    return sg;
  };
  const starConfigs = [
    { core: 0xf0fffb, mid: 0x5ef7cc, outer: 0x227dff, phase: 0 },
    { core: 0xf0f7ff, mid: 0x8be4ff, outer: 0x7c54ff, phase: Math.PI }
  ];
  const trails = [];
  const heads = [];
  const embers = [];
  const orbitR = 0.34;
  for (let s = 0; s < 2; s++) {
    const cfg = starConfigs[s];
    const head = makeStarHead(cfg.core, cfg.mid);
    head.position.set(Math.cos(cfg.phase) * orbitR, 0.08, Math.sin(cfg.phase) * orbitR);
    g.add(head);
    heads.push({ head, phase: cfg.phase });
    const cCore = new THREE.Color(cfg.core), cMid = new THREE.Color(cfg.mid), cOuter = new THREE.Color(cfg.outer);
    const puffCount = 9;
    for (let i = 0; i < puffCount; i++) {
      const f = (i + 1) / puffCount;
      const pCol = f < 0.35 ? cCore.clone().lerp(cMid, f / 0.35)
                 : f < 0.72 ? cMid.clone().lerp(cOuter, (f - 0.35) / 0.37)
                 : cOuter.clone().multiplyScalar(0.55);
      const pm = new THREE.Mesh(fireGeo, makeSoftHaloMat(pCol.getHex(), (1 - f * 0.72) * 0.88));
      const dist = 0.22 + f * 2.1;
      const rad = (0.76 - f * 0.42) * (i % 2 ? 1.1 : 0.92);
      const ang = cfg.phase - f * 4.4;
      pm.position.set(Math.cos(ang) * orbitR * (1 - f * 0.25), -dist, Math.sin(ang) * orbitR * (1 - f * 0.25));
      pm.scale.set(rad, rad * 1.32, rad);
      g.add(pm);
      trails.push({ m: pm, baseDist: dist, baseRad: rad, f, phase: cfg.phase, idx: i });
    }
    const eMat = new THREE.MeshBasicMaterial({ color: cfg.core, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let k = 0; k < 4; k++) {
      const em = new THREE.Mesh(iceCoreGeo, eMat);
      em.scale.setScalar(0.2 + (k % 2) * 0.1);
      g.add(em);
      embers.push({ m: em, phase: cfg.phase + k * 1.57, off: k * 0.25 });
    }
  }
  g.scale.setScalar(scale);
  g.userData.starParts = { heads, trails, embers, orbitR, time: 0 };
  return g;
}
function makeIceShardCluster(scale = 1.2) {
  const g = new THREE.Group();
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x8ef0ff, emissive: 0x1e88c8, emissiveIntensity: 0.72,
    roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.9, flatShading: true
  });
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0xbef7ff, emissive: 0x35b8ff, emissiveIntensity: 0.65,
    roughness: 0.1, metalness: 0.25, transparent: true, opacity: 0.86, flatShading: true
  });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xf4ffff });
  // Central hexagonal glacier spear + tapered rear crystal butt
  const lance = new THREE.Mesh(iceLanceGeo, crystalMat);
  const butt = new THREE.Mesh(iceButtGeo, crystalMat);
  const core = new THREE.Mesh(iceCoreGeo, coreMat);
  core.scale.set(0.85, 2.2, 0.85);
  // 4 flanking jagged crystal shards fanned backward around the lance
  const shardGroup = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const s = new THREE.Mesh(iceShardGeo, shardMat);
    const r = 0.42;
    s.position.set(Math.cos(a) * r, -0.35 - (i % 2) * 0.14, Math.sin(a) * r);
    s.rotation.z = -Math.cos(a) * 0.34;
    s.rotation.x = Math.sin(a) * 0.34;
    s.scale.setScalar(i % 2 ? 0.9 : 1.08);
    shardGroup.add(s);
  }
  // Soft glacial glow halo + tapered frost-mist wake
  const halo = new THREE.Mesh(fireGeo, makeSoftHaloMat(0x36c7ff, 0.68));
  halo.scale.set(1.9, 2.6, 1.9);
  const tail = new THREE.Mesh(fireTailGeo, makeTailShaderMat(0x9bf4ff, 0x1a7eff));
  tail.position.y = -0.05;
  tail.scale.set(1.05, 1.15, 1.05);
  g.add(halo, tail, lance, butt, core, shardGroup);
  g.scale.setScalar(scale);
  g.userData.shardParts = { shardGroup, tail, halo };
  return g;
}
function makeFireSurfaceMat(coreCol, midCol, outerCol) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCore: { value: new THREE.Color(coreCol) },
      uMid: { value: new THREE.Color(midCol) },
      uOuter: { value: new THREE.Color(outerCol) }
    },
    vertexShader: `uniform float uTime; varying vec3 vPos; varying vec3 vN; varying vec3 vV;
      float hash(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
      float noise(vec3 p){
        vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
      }
      void main(){
        vPos=position;
        float n=noise(position*4.2 - vec3(0.0, uTime*5.5, 0.0))*0.65 + noise(position*8.5 - vec3(0.0, uTime*8.0, uTime*2.0))*0.35;
        vec3 displaced=position + normal*(n-0.35)*0.19;
        vN=normalize(normalMatrix*normal);
        vec4 wp=modelViewMatrix*vec4(displaced,1.0);
        vV=normalize(-wp.xyz);
        gl_Position=projectionMatrix*wp;
      }`,
    fragmentShader: `uniform float uTime; uniform vec3 uCore; uniform vec3 uMid; uniform vec3 uOuter;
      varying vec3 vPos; varying vec3 vN; varying vec3 vV;
      float hash(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
      float noise(vec3 p){
        vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
      }
      void main(){
        float fbm=noise(vPos*4.6 - vec3(0.0,uTime*6.2,0.0))*0.6 + noise(vPos*9.8 - vec3(uTime*1.8,uTime*9.5,0.0))*0.4;
        float rim=clamp(dot(normalize(vN),normalize(vV)),0.0,1.0);
        float heat=clamp(fbm*0.82 + rim*0.55, 0.0, 1.0);
        vec3 col=mix(uOuter,uMid,smoothstep(0.18,0.58,heat));
        col=mix(col,uCore,smoothstep(0.62,0.92,heat));
        gl_FragColor=vec4(col,1.0);
      }`
  });
}
function makeAshSmokeOrb(scale = 1.22) {
  const g = new THREE.Group();
  // Boiling charred obsidian core with deep glowing ember fissures underneath
  const fireMat = makeFireSurfaceMat(0xff9438, 0x3b1f1a, 0x110c10);
  const core = new THREE.Mesh(fireGeo, fireMat);
  core.scale.setScalar(1.08);
  // Soft dark smoke halo (NormalBlending so black smoke reads clearly in bright arenas!)
  const makeSmokeMat = (hex, opacity) => new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(hex) }, uOpacity: { value: opacity } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main(){ vN=normalize(normalMatrix*normal); vec4 wp=modelViewMatrix*vec4(position,1.0); vV=normalize(-wp.xyz); gl_Position=projectionMatrix*wp; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec3 vN; varying vec3 vV;
      void main(){ float f=clamp(dot(normalize(vN),normalize(vV)),0.0,1.0); float glow=pow(f,2.1); gl_FragColor=vec4(uColor,glow*uOpacity); }`,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending
  });
  const halo = new THREE.Mesh(fireGeo, makeSmokeMat(0x181316, 0.78));
  halo.scale.setScalar(2.35);
  // Billowing 10-puff dark charcoal-to-soot-grey smoke trail
  const trailPuffs = [];
  const cDark = new THREE.Color(0x141012), cMid = new THREE.Color(0x2c2426), cGrey = new THREE.Color(0x4a4242);
  const puffCount = 10;
  for (let i = 0; i < puffCount; i++) {
    const f = (i + 1) / puffCount;
    const pCol = f < 0.35 ? cDark.clone().lerp(cMid, f / 0.35)
               : cMid.clone().lerp(cGrey, (f - 0.35) / 0.65);
    const pm = new THREE.Mesh(fireGeo, makeSmokeMat(pCol.getHex(), (1 - f * 0.68) * 0.92));
    const dist = 0.25 + f * 2.35;
    const rad = (0.98 + f * 0.42) * (i % 2 ? 1.12 : 0.92);
    pm.position.set(Math.sin(i * 2.1) * f * 0.2, -dist, Math.cos(i * 2.1) * f * 0.2);
    pm.scale.set(rad, rad * 1.25, rad);
    g.add(pm);
    trailPuffs.push({ m: pm, baseDist: dist, baseRad: rad, f, phase: i * 1.8 });
  }
  // Tiny glowing orange-gold cinder sparks drifting out of the black smoke
  const embers = [];
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xff8a30, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < 6; i++) {
    const em = new THREE.Mesh(iceCoreGeo, emberMat);
    const a = (i / 6) * Math.PI * 2;
    const er = 0.3 + (i % 3) * 0.16;
    const ed = 0.45 + i * 0.34;
    em.position.set(Math.cos(a) * er, -ed, Math.sin(a) * er);
    em.scale.setScalar(0.18 + (i % 2) * 0.1);
    g.add(em);
    embers.push({ m: em, a, er, phase: i * 0.618 });
  }
  g.add(halo, core);
  g.scale.setScalar(scale);
  g.userData.orbParts = { fireMat, trailPuffs, embers, halo, time: 0 };
  return g;
}
function makeFireOrb(coreCol, midCol, outerCol, scale = 1, coreGeo = fireGeo) {
  const g = new THREE.Group();
  const fireMat = makeFireSurfaceMat(coreCol, midCol, outerCol);
  const core = new THREE.Mesh(fireGeo, fireMat);
  core.scale.setScalar(1.06);
  // Soft volumetric glow corona
  const halo = new THREE.Mesh(fireGeo, makeSoftHaloMat(midCol, 0.65));
  halo.scale.setScalar(2.4);
  // Multi-puff billowing fire trail cooling from bright core -> mid -> outer -> ember smoke
  const trailPuffs = [];
  const cCore = new THREE.Color(coreCol), cMid = new THREE.Color(midCol), cOuter = new THREE.Color(outerCol);
  const puffCount = 9;
  for (let i = 0; i < puffCount; i++) {
    const f = (i + 1) / puffCount;
    const pCol = f < 0.35 ? cCore.clone().lerp(cMid, f / 0.35)
               : f < 0.72 ? cMid.clone().lerp(cOuter, (f - 0.35) / 0.37)
               : cOuter.clone().multiplyScalar(0.55);
    const pMat = makeSoftHaloMat(pCol.getHex(), (1 - f * 0.72) * 0.92);
    const pm = new THREE.Mesh(fireGeo, pMat);
    const dist = 0.28 + f * 2.15;
    const rad = (0.95 - f * 0.52) * (i % 2 ? 1.12 : 0.92);
    pm.position.set(Math.sin(i * 2.3) * f * 0.14, -dist, Math.cos(i * 2.3) * f * 0.14);
    pm.scale.set(rad, rad * 1.35, rad);
    g.add(pm);
    trailPuffs.push({ m: pm, baseDist: dist, baseRad: rad, f, phase: i * 1.7 });
  }
  // Sharp streaming embers flickering off the fireball
  const embers = [];
  const emberMat = new THREE.MeshBasicMaterial({ color: coreCol, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < 6; i++) {
    const em = new THREE.Mesh(iceCoreGeo, emberMat);
    const a = (i / 6) * Math.PI * 2;
    const er = 0.22 + (i % 3) * 0.14;
    const ed = 0.5 + i * 0.34;
    em.position.set(Math.cos(a) * er, -ed, Math.sin(a) * er);
    em.scale.setScalar(0.22 + (i % 2) * 0.12);
    g.add(em);
    embers.push({ m: em, a, er, phase: i * 0.618 });
  }
  g.add(halo, core);
  g.scale.setScalar(scale);
  g.userData.orbParts = { fireMat, trailPuffs, embers, halo, time: 0 };
  return g;
}
function disposeProjectile(p) {
  scene.remove(p.mesh);
  p.mesh.traverse(o => {
    if (!o.isMesh) return;
    if (!_sharedOrbGeos.has(o.geometry)) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
}
function spawnHeroProjectile(weapon, facing, mult = 1, skill = null) {
  const stats = currentStats();
  const arrow = weapon === 'crossbow';
  const knife = weapon === 'knife';
  const smallFire = weapon === 'staff' && !skill;
  const mesh = new THREE.Group();
  if (arrow || knife) {
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(.075, .075, knife ? .55 : 1.1, 6),
      new THREE.MeshBasicMaterial({ color: arrow ? 0xe5f4ff : 0x952148 }));
    mesh.add(shaft);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(.23, knife ? .94 : .48, knife ? 4 : 6),
      new THREE.MeshBasicMaterial({ color: knife ? 0xffd8ef : 0xb9ebff }));
    tip.position.y = knife ? .48 : .74;
    if (knife) tip.scale.z = .25;
    mesh.add(tip);
    const beamTex = getGameVfxTex('vfx-energy-beam.webp', true);
    const orbTex = getGameVfxTex('vfx-magic-orb.webp');
    const slashTex = getGameVfxTex('vfx-slash-arc.webp');
    if (beamTex) {
      const wakeW = arrow ? (skill ? 0.95 : 0.62) : 0.78;
      const wakeH = arrow ? (skill ? 3.8 : 2.5) : 2.3;
      const wakeMat = new THREE.MeshBasicMaterial({ map: beamTex, color: arrow ? 0x62deff : 0xff4c84, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
      const wGeo = new THREE.PlaneGeometry(wakeW, wakeH);
      const w1 = new THREE.Mesh(wGeo, wakeMat), w2 = new THREE.Mesh(wGeo, wakeMat);
      w1.position.y = w2.position.y = -wakeH * 0.42;
      w2.rotation.y = Math.PI / 2;
      mesh.add(w1, w2);
    }
    if (orbTex) {
      const fSize = arrow ? (skill ? 1.55 : 1.05) : 1.25;
      const flare = new THREE.Mesh(new THREE.PlaneGeometry(fSize, fSize),
        new THREE.MeshBasicMaterial({ map: orbTex, color: arrow ? 0xbef7ff : 0xff70a6, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      flare.position.y = knife ? 0.35 : 0.62;
      flare.rotation.x = Math.PI / 2;
      mesh.add(flare);
      mesh.userData.tipFlare = flare;
    }
    if (knife && slashTex) {
      const spinArc = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.75),
        new THREE.MeshBasicMaterial({ map: slashTex, color: 0xff5a92, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      spinArc.position.y = 0.22;
      spinArc.rotation.x = Math.PI / 2;
      mesh.add(spinArc);
      mesh.userData.spinArc = spinArc;
    }
  } else {
    const specHex = currentSpecHex();
    const isArcane = specHex === 0x7ef2c6;
    const proj = isArcane
      ? makeArcaneTwinStars(smallFire ? 1.05 : 1.32)
      : makeFireOrb(0xfff5c2, 0xff7b24, 0xd82808, smallFire ? 1.05 : 1.35);
    mesh.add(proj);
  }
  // Authored primitive points along +Y; face the horizontal travel vector.
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing)));
  const offset = skill ? 0 : 1.1;
  mesh.position.set(player.x + Math.sin(facing) * offset, combatGround(player.x,player.z)+1.5,
    player.z + Math.cos(facing) * offset);
  scene.add(mesh);
  const speed = arrow ? 32 : knife ? 21 : 15;
  const range = skill ? skill.range : stats.attackRange;
  projectiles.push({ mesh, owner: 'hero', kind: weapon, skill,
    x: mesh.position.x, z: mesh.position.z,
    vx: Math.sin(facing) * speed, vz: Math.cos(facing) * speed,
    r: arrow || knife ? .4 : smallFire ? .5 : .7,
    damage: skill ? skill.damage : (stats.attackDamage + (player.level - 1) * 5) * mult,
    life: range / speed, range,
    travelled: 0, hits: new Set() });
  if (weapon === 'staff') AudioSys.fireball();
}
function inSweep(e, x, z, endX, endZ, radius) {
  const dx = endX - x, dz = endZ - z;
  const t = clamp(((e.x - x) * dx + (e.z - z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(e.x - x - t * dx, e.z - z - t * dz) <= e.r + radius;
}
function updateHeroProjectiles(p, dt) {
  const fromX = p.x, fromZ = p.z;
  dt = Math.min(dt, p.life);
  const step = Math.hypot(p.vx, p.vz) * dt;
  p.x += p.vx * dt; p.z += p.vz * dt;
  p.travelled += step;
  p.life -= dt;
  if (p.kind === 'staff' && p.skill) {
    p.r = Math.min(2.4, 0.7 + p.travelled * 0.22);
    p.mesh.scale.setScalar(p.r / 0.7);
  }
  if(state.town && !currentMap.navigation.clear({x:fromX,z:fromZ},p)){p.life=0;return;}
  p.mesh.position.set(p.x, combatGround(p.x,p.z)+1.5, p.z);
  if (p.mesh.userData?.spinArc) p.mesh.userData.spinArc.rotation.z += dt * 16;
  if (p.mesh.userData?.tipFlare) p.mesh.userData.tipFlare.rotation.z -= dt * 9;
  const orbChild = p.mesh.children && p.mesh.children[0];
  if (orbChild?.userData?.starParts) {
    const sp = orbChild.userData.starParts;
    sp.time += dt;
    const spin = sp.time * 9.5;
    for (const h of sp.heads) {
      const a = h.phase + spin;
      h.head.position.set(Math.cos(a) * sp.orbitR, 0.08, Math.sin(a) * sp.orbitR);
      h.head.rotation.y += dt * 7;
      h.head.rotation.z += dt * 5;
    }
    for (const pf of sp.trails) {
      const a = pf.phase + spin - pf.f * 4.4;
      const rr = sp.orbitR * (1 - pf.f * 0.25);
      pf.m.position.set(Math.cos(a) * rr, -pf.baseDist, Math.sin(a) * rr);
      const sc = pf.baseRad * (0.9 + 0.2 * Math.sin(sp.time * 13 + pf.idx));
      pf.m.scale.set(sc, sc * 1.32, sc);
    }
    for (const eb of sp.embers) {
      const u = (eb.off + sp.time * 2.1) % 1;
      const a = eb.phase + spin - u * 4.6;
      const rr = sp.orbitR * (1 + u * 0.55);
      eb.m.position.set(Math.cos(a) * rr, -0.25 - u * 2.1, Math.sin(a) * rr);
      eb.m.scale.setScalar(Math.max(0.01, (1 - u) * 0.3));
    }
  } else if (orbChild?.userData?.orbParts) {
    const op = orbChild.userData.orbParts;
    op.time += dt;
    op.fireMat.uniforms.uTime.value = op.time;
    for (const pf of op.trailPuffs) {
      const wobble = Math.sin(op.time * 12 + pf.phase) * pf.f * 0.16;
      pf.m.position.x = wobble;
      pf.m.position.z = Math.cos(op.time * 10 + pf.phase) * pf.f * 0.16;
      const sc = pf.baseRad * (0.9 + 0.22 * Math.sin(op.time * 14 + pf.phase));
      pf.m.scale.set(sc, sc * 1.4, sc);
    }
    for (const eb of op.embers) {
      const u = (eb.phase + op.time * 2.4) % 1;
      eb.m.position.set(Math.cos(eb.a + op.time * 4) * eb.er * (1 + u * 0.8), -0.3 - u * 2.2, Math.sin(eb.a + op.time * 4) * eb.er * (1 + u * 0.8));
      eb.m.scale.setScalar(Math.max(0.01, (1 - u) * 0.34));
    }
  }
  // Swept XZ collision avoids tunnelling through small enemies at low FPS.
  for (const e of enemies) {
    if (e.dead || p.hits.has(e)) continue;
    if (!inSweep(e, fromX, fromZ, p.x, p.z, p.r)) continue;
    damageEnemy(e, p.damage, Math.atan2(p.vx, p.vz), p.skill ? 0 : 1);
    if (!e.dead && p.kind === 'knife') {
      e.bleed = { ticks: 3, next: 1 };
      addFloater(e.x, 3.4, e.z, 'Bleed', '#ff7196', 15);
    }
    if (!e.dead && p.skill && p.kind === 'crossbow') {
      e.exposed = 4;
      addFloater(e.x, 3.4, e.z, '−5% DEF', '#b9ebff', 15);
    }
    p.hits.add(e);
    burst(e.x, 1.5, e.z, p.kind === 'staff' ? 0xff8438 : 0xb9ebff, 7, 4);
    if (p.kind === 'crossbow' && !p.skill) { p.life = 0; break; }
  }
  if (p.travelled >= p.range || Math.hypot(p.x, p.z) > ARENA_R + 8) p.life = 0;
}
// Ground strikes lock their center at wind-up. Fans lock their bearings.
const MINI_MOVES = {
  stoneTroll: {name:'Fault Slam', color:0xffba66, range:6, radius:5.4, cooldown:7, windup:3},
  fireGolemBoss: {name:'Magma Burst', color:0xff5729, range:17, shots:[-.54,-.27,0,.27,.54], speed:10, cooldown:9},
  desertWorm: {name:'Sand Eruption', color:0xffcf77, range:19, radius:3.5, target:true, cooldown:7},
  giantCrab: {name:'Tidal Crossfire', color:0x45dfed, range:16, shots:[-.38,-.14,.14,.38], speed:12, cooldown:7},
  iceYeti: {name:'Glacier Spikes', color:0x8bcaff, range:21, shots:[-.24,0,.24], speed:15, cooldown:8},
  darkKnightBoss: {name:'Eclipse Whirl', color:0xcf79ff, range:8, radius:6.5, cooldown:8},
};
function makeWaveGeo(width, height, depth) {
  // Thick, volumetric closed-solid 3D wave with a rounded bulging front crest & tapered flanks (never paper-thin!)
  const shape = new THREE.Shape();
  shape.moveTo(-depth * 0.95, 0);
  shape.quadraticCurveTo(-depth * 0.25, height * 0.16, depth * 0.12, height * 0.62);
  shape.bezierCurveTo(depth * 0.34, height * 1.06, depth * 0.88, height * 1.08, depth * 0.92, height * 0.54);
  shape.bezierCurveTo(depth * 0.94, height * 0.22, depth * 0.66, 0, depth * 0.42, 0);
  shape.lineTo(-depth * 0.95, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: Math.min(height, depth) * 0.22,
    bevelSize: Math.min(height, depth) * 0.16,
    bevelSegments: 3,
    curveSegments: 14,
  });
  // Rotate so extruded width runs along X and wave surges forward along +Z
  geo.rotateY(-Math.PI / 2);
  geo.translate(width * 0.5, 0, 0);
  // Subtle curved arc & thicker center bulge for organic mass
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const u = Math.min(1, Math.abs(x) / Math.max(0.01, width * 0.5));
    const taper = 1 - u * u * 0.38;
    const bow = Math.cos(u * Math.PI * 0.5) * depth * 0.35;
    pos.setY(i, Math.max(0, y * taper));
    pos.setZ(i, z + bow);
  }
  geo.computeVertexNormals();
  return geo;
}
function spawnBossSpellFx(kind, x, z, angle, radius, color) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = angle || 0;
  const disposables = [];
  const addMesh = (geo, mat, pos, rot) => {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    g.add(m); disposables.push(geo, mat); return m;
  };
  let dur = 0.85, onTick = () => {};
  if (kind === 'stoneTroll') {
    // Broken earth crater & rising stone slabs — NO fire
    const crackTex = getGameVfxTex('vfx-cc0/fault-crack.webp');
    const dirtTex = getGameVfxTex('vfx-cc0/fault-dirt.webp');
    const ring = addMesh(new THREE.PlaneGeometry(radius * 2.1, radius * 2.1),
      new THREE.MeshBasicMaterial({ map: crackTex || null, color: 0x5c4a38, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }),
      [0, 0.08, 0], [-Math.PI / 2, 0, 0]);
    const slabs = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU, r = radius * (0.45 + (i % 2) * 0.28), h = 0.9 + (i % 3) * 0.45;
      const m = addMesh(new THREE.BoxGeometry(0.85, h, 0.35),
        new THREE.MeshToonMaterial({ color: i % 2 ? 0x6e5b49 : 0x9b846b }),
        [Math.cos(a) * r, h * 0.3, Math.sin(a) * r], [0.35, -a + Math.PI / 2, 0]);
      Toon.addOutlines?.(m, 0.04);
      slabs.push({ m, h });
    }
    const dust = dirtTex ? addMesh(new THREE.PlaneGeometry(radius * 1.9, radius * 1.9),
      new THREE.MeshBasicMaterial({ map: dirtTex, color: 0xb8a082, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false }),
      [0, 0.8, 0], [-Math.PI / 2, 0, 0]) : null;
    dur = 1.05;
    onTick = p => {
      const pop = Math.sin(Math.min(1, p * 2.4) * Math.PI / 2) * (1 - Math.max(0, (p - 0.65) / 0.35));
      slabs.forEach(s => { s.m.position.y = -0.35 + (s.h * 0.7) * pop; });
      ring.material.opacity = 0.92 * (1 - p * 0.7);
      if (dust) { dust.scale.setScalar(0.6 + p * 0.8); dust.material.opacity = 0.8 * (1 - p); }
    };
  } else if (kind === 'fireGolemBoss') {
    // Solid volumetric cel-shaded 3D Lava Wave expanding from small near the boss into a wide cone!
    const magmaTex = getGameVfxTex('vfx-efk/magma.webp', true);
    const waveGrp = new THREE.Group();
    g.add(waveGrp);
    const wave = new THREE.Mesh(makeWaveGeo(6.4, 2.0, 2.6),
      new THREE.MeshToonMaterial({ map: magmaTex || null, color: 0xff5a18, emissive: 0xd62806, emissiveIntensity: 0.62 }));
    waveGrp.add(wave); disposables.push(wave.geometry, wave.material);
    const blobs = [];
    for (let i = 0; i < 9; i++) {
      const u = (i / 8) * 2 - 1;
      const r = 0.58 + (1 - u * u) * 0.34;
      const bg = new THREE.DodecahedronGeometry(r, 1);
      const bm = new THREE.MeshToonMaterial({ color: i % 2 ? 0xffa630 : 0xff4510, emissive: 0xff5a10, emissiveIntensity: 0.7 });
      const b = new THREE.Mesh(bg, bm);
      b.position.set(u * 2.8, 1.15 * (1 - u * u * 0.35), 1.45 + Math.cos(u * Math.PI * 0.5) * 0.9);
      waveGrp.add(b); disposables.push(bg, bm);
      blobs.push({ b, phase: i * 0.7 });
    }
    dur = 1.0;
    onTick = p => {
      const ease = p * (0.35 + 0.65 * p);
      waveGrp.position.z = 0.6 + p * 11.8;
      waveGrp.scale.set(0.22 + p * 1.48, 0.28 + ease * 0.95, 0.35 + p * 0.78);
      if (magmaTex) magmaTex.offset.y = -p * 1.5;
      for (const o of blobs) {
        o.b.rotation.x += 0.14;
      }
    };
  } else if (kind === 'desertWorm') {
    // Vertical sand burst erupting up from the ground
    const sandTex = getGameVfxTex('vfx-efk/smoke.webp') || getGameVfxTex('vfx-cc0/sand-burst.webp');
    const col = addMesh(new THREE.CylinderGeometry(radius * 0.45, radius * 0.18, 4.4, 14, 1, true),
      new THREE.MeshToonMaterial({ map: sandTex || null, color: 0xecc47e, transparent: true, opacity: 0.86, side: THREE.DoubleSide, depthWrite: false }),
      [0, 1.8, 0]);
    const ring = addMesh(new THREE.RingGeometry(radius * 0.35, radius, 24),
      new THREE.MeshBasicMaterial({ color: 0xd4a459, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false }),
      [0, 0.08, 0], [-Math.PI / 2, 0, 0]);
    dur = 0.9;
    onTick = p => {
      col.scale.set(0.65 + p * 0.7, 0.25 + Math.sin(p * Math.PI) * 1.15, 0.65 + p * 0.7);
      col.rotation.y = p * 4.5;
      col.material.opacity = 0.85 * (1 - p);
      ring.scale.setScalar(0.5 + p * 0.8); ring.material.opacity = 0.8 * (1 - p);
    };
  } else if (kind === 'giantCrab') {
    // Solid volumetric cel-shaded 3D Tidal Wave expanding from small near the boss into a wide cone!
    const flowTex = getGameVfxTex('vfx-efk/water-flow.webp', true);
    const wallGrp = new THREE.Group();
    g.add(wallGrp);
    const wall = new THREE.Mesh(makeWaveGeo(6.8, 2.35, 2.8),
      new THREE.MeshToonMaterial({ map: flowTex || null, color: 0x1cb2f5, emissive: 0x0a5394, emissiveIntensity: 0.4, transparent: true, opacity: 0.94 }));
    wallGrp.add(wall); disposables.push(wall.geometry, wall.material);
    const foamPuffs = [];
    for (let i = 0; i < 11; i++) {
      const u = (i / 10) * 2 - 1;
      const r = 0.52 + (1 - u * u) * 0.32;
      const fg = new THREE.IcosahedronGeometry(r, 1);
      const fm = new THREE.MeshToonMaterial({ color: i % 2 ? 0xe8fbff : 0x8deaff, emissive: 0x268ac4, emissiveIntensity: 0.25 });
      const f = new THREE.Mesh(fg, fm);
      f.position.set(u * 3.1, 1.75 * (1 - u * u * 0.35), 1.6 + Math.cos(u * Math.PI * 0.5) * 0.95);
      wallGrp.add(f); disposables.push(fg, fm);
      foamPuffs.push({ f, phase: i * 0.6 });
    }
    dur = 1.0;
    onTick = p => {
      const ease = p * (0.35 + 0.65 * p);
      wallGrp.position.z = 0.6 + p * 12.0;
      wallGrp.scale.set(0.22 + p * 1.52, 0.28 + ease * 0.98, 0.35 + p * 0.8);
      if (flowTex) flowTex.offset.y = -p * 1.8;
      for (const o of foamPuffs) {
        o.f.rotation.x += 0.16;
      }
    };
  } else if (kind === 'iceYeti') {
    // Actual jagged crystalline ice spikes erupting in 3 forward lanes
    const spikes = [];
    for (const lane of [-1.2, 0, 1.2]) {
      for (let j = 0; j < 4; j++) {
        const h = 1.2 + j * 0.45;
        const m = addMesh(new THREE.ConeGeometry(0.34, h, 5),
          new THREE.MeshToonMaterial({ color: j % 2 ? 0xc2f0ff : 0x64ccff, emissive: 0x1a5f99, emissiveIntensity: 0.35, transparent: true, opacity: 0.94 }),
          [lane * (0.7 + j * 0.3), h * 0.5, 2.0 + j * 2.4], [0.18, 0, -lane * 0.12]);
        Toon.addOutlines?.(m, 0.035);
        spikes.push({ m, h, j });
      }
    }
    dur = 0.95;
    onTick = p => {
      for (const s of spikes) {
        const k = Math.max(0.01, Math.min(1, (p - s.j * 0.1) / 0.25)) * (p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : 1);
        s.m.scale.set(1, k, 1); s.m.position.y = s.h * 0.5 * k;
      }
    };
  } else {
    const ecTex = getGameVfxTex('vfx-cc0/eclipse-ring.webp');
    const ring = addMesh(new THREE.PlaneGeometry(radius * 2.2, radius * 2.2),
      new THREE.MeshBasicMaterial({ map: ecTex || null, color: color || 0xcf79ff, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
      [0, 0.12, 0], [-Math.PI / 2, 0, 0]);
    dur = 0.75;
    onTick = p => { ring.scale.setScalar(0.3 + p * 0.95); ring.rotation.z = p * 3.5; ring.material.opacity = 0.92 * (1 - p); };
  }
  scene.add(g);
  let t = 0;
  const step = () => {
    t += 0.016;
    const p = Math.min(1, t / dur);
    onTick(p);
    if (p < 1) requestAnimationFrame(step);
    else { scene.remove(g); disposables.forEach(d => d.dispose?.()); }
  };
  requestAnimationFrame(step);
}
const MINI_ORBS={
  stoneTroll:['Boulder',0xa69780],
  desertWorm:['Mud Blast',0x98532b],
  iceYeti:['Ice Ball',0x8be6ff],
  darkKnightBoss:['Dark Orb',0xb05aff],
  giantCrab:['Fireball',0xff762b],
  fireGolemBoss:['Fireball',0xff762b]
};
function minibossOrb(type,color){
  if(type==='fireGolemBoss'||type==='giantCrab')return makeFireOrb(0xfff6d0,color,0xdd2504,1);
  const group=new THREE.Group();
  const mud=type==='desertWorm',ice=type==='iceYeti',dark=type==='darkKnightBoss';
  function chunk(geo,tint,glow=0){
    const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({
      color:tint,emissive:glow,flatShading:true,roughness:mud?.32:ice?.15:.88
    }));
    group.add(mesh);
    return mesh;
  }
  if(dark){
    chunk(new THREE.IcosahedronGeometry(.48,2),0x160728,0x1f003e);
    for(const angle of [-.7,.7]){
      const ring=chunk(new THREE.TorusGeometry(.52,.045,5,24),color,0x9127ff);
      ring.rotation.x=angle;
    }
  }else if(ice){
    chunk(new THREE.IcosahedronGeometry(.51,1),0xc8faff,0x14648a);
    for(let i=0;i<6;i++){
      const crystal=chunk(new THREE.OctahedronGeometry(.17),0xffffff,0x58bfff);
      crystal.position.setFromSphericalCoords(.44,Math.acos((i-2.5)/3),i*2.4);
      crystal.scale.y=1.5;
    }
  }else{
    const core=chunk(new THREE.DodecahedronGeometry(.52,mud?1:0),mud?0x784022:0x837768);
    core.scale.set(1.1,mud?.78:.93,.93);
    for(let i=0;i<(mud?12:5);i++){
      const r=mud?.07+(i%4)*.035:.18+i*.022;
      const piece=chunk(new THREE.IcosahedronGeometry(r,mud?1:0),i%2?color:mud?0x512813:0x5b5149);
      piece.position.setFromSphericalCoords(mud?.49+i*.022:.36,Math.acos(1-2*(i+.5)/(mud?12:5)),i*2.4);
    }
  }
  return group;
}
function advanceMiniRush(e,dt,visible){
  const rush=e.rush;
  e.attackTime=.15;
  if(!visible){e.rush=null;return;}
  rush.delay-=dt;
  if(rush.delay>0)return;
  if(!rush.started){
    rush.started=true;
    if(e.mixer)playAction(e.char,e.anim.run,{fade:.07,speed:1.8});
  }
  const step=Math.min(rush.left,dt*(e.timedRage?27:22));
  const x=e.x,z=e.z;
  currentMap.navigation.move(e,Math.sin(e.attackAngle)*step,Math.cos(e.attackAngle)*step);
  rush.left-=step;
  const hit=Math.hypot(player.x-e.x,player.z-e.z)<=e.r+player.r+.2;
  if(hit||rush.left<=0||Math.hypot(e.x-x,e.z-z)<step*.4){
    e.rush=null;
    e.attackTime=.38;
    if(hit&&currentMap.navigation.clear(e,player))damagePlayer(e.damage);
  }
}
function releaseSpecial(e){
  const move=e.special;
  if(move.radius){
    spawnBossSpellFx(e.type, move.x, move.z, e.attackAngle, move.radius, move.color);
    if (e.type !== 'stoneTroll') {
      burst(move.x,.4,move.z,move.color,24,8);
      combat.impact(move.x,.4,move.z,move.color,true);
    } else {
      burst(move.x,.4,move.z,0x8f7a64,18,6);
    }
    combat.decal?.(move.x,move.z,move.radius,e.type==='stoneTroll'?0x5c4a38:move.color,.65,'scorch');
    if(Math.hypot(player.x-move.x,player.z-move.z)<=move.radius+player.r &&
        currentMap.navigation.clear(move,player))damagePlayer(e.damage*1.2);
    shake(.25);
    return;
  }
  if (!move.ball && (e.type === 'fireGolemBoss' || e.type === 'giantCrab' || e.type === 'iceYeti')) {
    spawnBossSpellFx(e.type, e.x, e.z, e.attackAngle, 5.5, move.color);
  }
  for(const offset of move.shots){
    const angle=e.attackAngle+offset,dx=Math.sin(angle),dz=Math.cos(angle);
    const speed=move.speed*(e.timedRage?1.25:1);
    const mesh=move.ball?minibossOrb(e.type,move.color):e.type==='iceYeti'?makeIceShardCluster(.87):
      makeFireOrb(0xffffff,move.color,e.type==='giantCrab'?0x275bca:0xe62803,.85);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(dx,0,dz));
    mesh.position.set(e.x,1.35,e.z);scene.add(mesh);
    projectiles.push({mesh,owner:'enemy',kind:e.type,color:move.color,x:e.x,z:e.z,
      vx:dx*speed,vz:dz*speed,r:.42,damage:e.damage*.85,life:(move.range+5)/speed,travelled:0});
  }
  AudioSys.fireball();
}
function updateMiniboss(e,dt,d,ang,visible){
  const rate=e.timedRage?1.30:1;
  // Fault Slam keeps its full warning and cooldown even during enrage.
  e.specialCd-=dt*(e.type==='stoneTroll'?1:rate);
  e.orbCd-=dt*rate;
  e.rushCd-=dt*rate;
  if(e.rush){advanceMiniRush(e,dt,visible);return;}
  e.attackCd-=dt*rate;
  e.attackTime=Math.max(0,e.attackTime-dt);
  if(e.strikeTime>0){
    e.strikeTime=Math.max(0,e.strikeTime-dt);
    if(!e.strikeTime && visible){
      if(e.special)releaseSpecial(e);
      else if(d<e.r+player.r+.9 && Math.cos(ang-e.attackAngle)>=Math.cos(.82))damagePlayer(e.damage);
    }
  }
  if(e.attackTime>0)return;
  e.special=null;
  if(!visible || e.attackCd>0)return;
  const move=MINI_MOVES[e.type];
  const casting=e.specialCd<=0 && d<=move.range;
  const reach=e.r+player.r;
  if(!casting && e.rushCd<=0 && d>reach+1 && d<=16){
    // Commit to a heading so a sidestep during the warning evades the dash.
    e.rush={delay:.55/rate,left:Math.min(13,d+.5)};
    e.attackAngle=ang;
    e.attackTime=.6;
    e.rushCd=8;
    e.attackCd=1.5;
    addFloater(e.x,3.9,e.z,'Dash!','#ff9659',19);
    AudioSys.bossWarn();
    return;
  }
  const shooting=!casting&&e.orbCd<=0&&d<=24&&d>reach+.35;
  if(!shooting&&!casting&&d>=reach+.65)return;
  const name=casting?'Ultimate Strike':'Strike';
  const length=e.char.actions?.[name]?.getClip().duration || (casting?2:.9);
  // The impact pose is 61% of the way through the ultimate clip.
  const windup=casting?move.windup:undefined;
  const duration=windup ? windup/.61 : (casting?Math.max(1.65,length):.85)/(e.timedRage?1.25:1);
  e.attackAngle=ang;
  e.attackTime=duration;
  e.strikeTime=e.windup=windup??(duration*(casting?.61:.46));
  e.attackCd=casting?2.8:1.32;
  if(shooting){
    const [label,color]=MINI_ORBS[e.type];
    e.special={ball:true,shots:[0],speed:12,range:24,color};
    e.orbCd=5;
    addFloater(e.x,3.9,e.z,label,'#ffdc89',17);
  }else if(casting){
    const center=move.target?player:e;
    e.special={...move,x:center.x,z:center.z};
    e.specialCd=move.cooldown+(windup||0);
    addFloater(e.x,3.9,e.z,move.name,'#ffdc89',19);
    AudioSys.bossWarn();
  }
  if(e.mixer)playAction(e.char,name,{loop:false,restart:true,fade:.08,speed:length/duration});
}

function fireFireball(e, ang, countFocus=true) {
  const isWyrm = ['wyrm','storm','black'].includes(e.type), isIce = e.type === 'ice', isAsh = e.type === 'wyrm';
  const hue=CombatFX.element(e.type);
  const m = isIce
    ? makeIceShardCluster(1.22)
    : isAsh
    ? makeAshSmokeOrb(1.24)
    : makeFireOrb(0xfff6e6, hue, hue, isWyrm ? 1.55 : 1.18, bossShotGeo[e.type] || fireGeo);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang)));
  const speed = (isWyrm ? 17 : isIce ? 15 : 13)*(e.timedRage?1.25:1);
  m.position.set(e.x + Math.sin(ang) * 2, 3.2, e.z + Math.cos(ang) * 2);
  scene.add(m);
  const fxCol = isAsh ? 0x2c2226 : CombatFX.element(e.type);
  burst(m.position.x,3.2,m.position.z,fxCol,10,5);
  if (isAsh) burst(m.position.x,3.2,m.position.z,0xff8a30,5,4);
  if(combat?.impact)combat.impact(m.position.x,3.2,m.position.z,isAsh?0x221a1e:fxCol,false);
  projectiles.push({ mesh: m, owner: 'enemy', kind:e.type, x: m.position.x, z: m.position.z, vx: Math.sin(ang) * speed, vz: Math.cos(ang) * speed, r: isWyrm ? 0.75 : isIce ? 0.62 : 0.5, damage: e.projectileDamage, life: 4.2, travelled: 0 });
  AudioSys.fireball();
  if(countFocus && GameProgress.recordFireball(e,ang)){
    e.kbX=e.kbZ=0;
    addFloater(e.x,4.4,e.z,'FOCUS · BEAM INCOMING','#ffe082',20);
  }
}

/* After ten fireballs the dragon stops to charge a focused beam in the last
   direction it faced. The beam is a short-lived visual; its hit is resolved
   once when the beam fires so a hundred frames cannot deal a hundred hits. */
const beamGeo = new THREE.CylinderGeometry(GameProgress.beam.radius,GameProgress.beam.radius,1,14,1,true);
const beamCoreGeo = new THREE.CylinderGeometry(.24,.55,1,10,1,true);
const beamUp = new THREE.Vector3(0,1,0);
const {length:BEAM_LENGTH,duration:BEAM_TIME} = GameProgress.beam;
function fireFocusBeam(e) {
  const dx=Math.sin(e.beamAngle), dz=Math.cos(e.beamAngle);
  const color = CombatFX.element(e.type);
  const beamTex = getGameVfxTex('vfx-energy-beam.webp', true);
  const makeHyperMat = (col, op, spd) => (beamTex && THREE.ShaderMaterial) ? new THREE.ShaderMaterial({
    uniforms: { uMap: { value: beamTex }, uColor: { value: new THREE.Color(col) }, uOpacity: { value: op }, uTime: { value: 0 }, uSpeed: { value: spd } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uColor; uniform float uOpacity; uniform float uTime; uniform float uSpeed; varying vec2 vUv;
      void main(){
        vec2 uv = vec2(vUv.x, fract(vUv.y * 4.0 + uTime * uSpeed));
        float v = texture2D(uMap, uv).r;
        float ends = smoothstep(0.0, 0.04, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
        vec3 c = mix(uColor, vec3(1.0, 0.99, 0.92), smoothstep(0.48, 0.9, v));
        gl_FragColor = vec4(c, (0.28 + v * 0.72) * ends * uOpacity);
      }`,
    transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
  }) : new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const glow = makeHyperMat(color, 0.72, -4.5);
  const core = makeHyperMat(0xfff4d8, 0.98, -7.2);
  const shell = new THREE.Mesh(beamGeo, glow), heart = new THREE.Mesh(beamCoreGeo, core);
  const axis = new THREE.Vector3(dx, 0, dz);
  for (const m of [shell, heart]) {
    m.quaternion.setFromUnitVectors(beamUp, axis);
    m.scale.set(1, BEAM_LENGTH, 1);
    m.position.set(e.x + dx * BEAM_LENGTH / 2, 2.2, e.z + dz * BEAM_LENGTH / 2);
    scene.add(m);
  }
  // Crossed NB3 energy ribbon core inside the hyper beam for dramatic volumetric energy streaks
  let ribbon = null;
  if (beamTex) {
    const rGeo = new THREE.PlaneGeometry(GameProgress.beam.radius * 2.4, 1);
    const rMat = makeHyperMat(color, 0.94, -6.0);
    ribbon = new THREE.Group();
    const r1 = new THREE.Mesh(rGeo, rMat), r2 = new THREE.Mesh(rGeo, rMat);
    r2.rotation.y = Math.PI / 2;
    ribbon.add(r1, r2);
    ribbon.quaternion.setFromUnitVectors(beamUp, axis);
    ribbon.scale.set(1, BEAM_LENGTH, 1);
    ribbon.position.set(e.x + dx * BEAM_LENGTH / 2, 2.2, e.z + dz * BEAM_LENGTH / 2);
    scene.add(ribbon);
  }
  beams.push({ mesh: shell, core: heart, ribbon, life: BEAM_TIME });
  AudioSys.fireball();shake(1);
  fovKick(4.5);
  burst(e.x+dx*2,2.4,e.z+dz*2,color,30,10);
  if(combat?.impact)combat.impact(e.x+dx*2.2,2.2,e.z+dz*2.2,color,true);
  if(combat?.decal)combat.decal(e.x+dx*4.5,e.z+dz*4.5,4.2,color,5.5,'scorch');
  if(typeof THREE!=='undefined'&&THREE.TextureLoader){
    const _bTex=new THREE.TextureLoader().load('ui/lobby-assets/vfx-riposte-flare.webp?v=1');
    const _bMat=new THREE.MeshBasicMaterial({map:_bTex,color,transparent:true,opacity:0.95,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending});
    const _bm=new THREE.Mesh(new THREE.PlaneGeometry(5.6,5.6),_bMat);
    _bm.position.set(e.x+dx*2.4,2.2,e.z+dz*2.4);
    _bm.renderOrder=55;scene.add(_bm);
    let _bl=0.45;const _bt=()=>{_bl-=0.016;const p=1-Math.max(0,_bl/0.45);_bm.quaternion.copy(camera.quaternion);_bm.scale.setScalar(0.6+p*1.1);_bMat.opacity=Math.max(0,1-p*p);if(_bl>0)requestAnimationFrame(_bt);else{scene.remove(_bm);_bm.geometry?.dispose?.();_bMat.dispose();}};
    requestAnimationFrame(_bt);
  }
  if(GameProgress.beamHits(e,player,player.r,currentMap.navigation)){
    const hp=player.hp;
    damagePlayer(GameProgress.beam.damage);
    if(player.hp<hp && preferences.damageNumbers)addFloater(player.x,3.2,player.z,'−'+(hp-player.hp),'#ffb14b',26);
  }
}
function updateBeams(dt) {
  const setBeamOp = (mat, op) => {
    if (mat.uniforms?.uOpacity) { mat.uniforms.uOpacity.value = op; mat.uniforms.uTime.value += dt; }
    else mat.opacity = op;
  };
  for(const beam of beams){
    beam.life=Math.max(0,beam.life-dt);
    const fade=beam.life/BEAM_TIME;
    setBeamOp(beam.mesh.material, 0.72 * fade);
    setBeamOp(beam.core.material, 0.98 * fade);
    if (beam.ribbon) beam.ribbon.traverse(o => { if (o.isMesh) setBeamOp(o.material, 0.94 * fade); });
  }
  for(let i=beams.length-1;i>=0;i--){
    if(beams[i].life>0)continue;
    const beam=beams[i];
    scene.remove(beam.mesh,beam.core);
    beam.mesh.material.dispose();beam.core.material.dispose();
    if (beam.ribbon) {
      scene.remove(beam.ribbon);
      const gs = new Set(), ms = new Set();
      beam.ribbon.traverse(o => { if (o.isMesh) { gs.add(o.geometry); ms.add(o.material); } });
      gs.forEach(g => g.dispose?.()); ms.forEach(m => m.dispose?.());
    }
    beams.splice(i,1);
  }
}
function clearBeams() {
  for(const beam of beams){
    scene.remove(beam.mesh,beam.core);
    beam.mesh.material.dispose();beam.core.material.dispose();
    if (beam.ribbon) {
      scene.remove(beam.ribbon);
      const gs = new Set(), ms = new Set();
      beam.ribbon.traverse(o => { if (o.isMesh) { gs.add(o.geometry); ms.add(o.material); } });
      gs.forEach(g => g.dispose?.()); ms.forEach(m => m.dispose?.());
    }
  }
  beams.length=0;
}
function updateProjectiles(dt) {
  for (const p of projectiles) {
    if (p.owner === 'hero') { updateHeroProjectiles(p, dt); continue; }
    const next={x:p.x+p.vx*dt,z:p.z+p.vz*dt};
    if(!currentMap.navigation.clear(p,next)){p.life=0;continue;}
    p.x=next.x;p.z=next.z;p.life-=dt;
    p.travelled+=Math.hypot(p.vx,p.vz)*dt;
    p.mesh.position.set(p.x, p.mesh.position.y, p.z);
    if (p.owner === 'enemy') {
      const sp = p.mesh.userData?.shardParts;
      const op = p.mesh.userData?.orbParts;
      if (sp) {
        sp.shardGroup.rotation.y += dt * 7.5;
        sp.tail.scale.y = 1.0 + 0.28 * Math.sin(p.travelled * 5.8);
      } else if (op) {
        op.time += dt;
        op.fireMat.uniforms.uTime.value = op.time;
        for (const pf of op.trailPuffs) {
          pf.m.position.x = Math.sin(op.time * 12 + pf.phase) * pf.f * 0.16;
          pf.m.position.z = Math.cos(op.time * 10 + pf.phase) * pf.f * 0.16;
          const sc = pf.baseRad * (0.9 + 0.22 * Math.sin(op.time * 14 + pf.phase));
          pf.m.scale.set(sc, sc * 1.4, sc);
        }
        for (const eb of op.embers) {
          const u = (eb.phase + op.time * 2.4) % 1;
          eb.m.position.set(Math.cos(eb.a + op.time * 4) * eb.er * (1 + u * 0.8), -0.3 - u * 2.2, Math.sin(eb.a + op.time * 4) * eb.er * (1 + u * 0.8));
          eb.m.scale.setScalar(Math.max(0.01, (1 - u) * 0.34));
        }
      } else {
        p.mesh.rotation.x += dt * (p.kind === 'ice' ? 2.8 : 4.1);
        p.mesh.rotation.y += dt * (p.kind === 'wyrm' ? 3.6 : 2.2);
      }
    }
    if (p.owner === 'enemy' && Math.hypot(p.x - player.x, p.z - player.z) < p.r + player.r) {
      damagePlayer(p.damage); p.life = 0;
      combat.impact(p.x,1.4,p.z,p.color??CombatFX.element(p.kind));
    }
    if (Math.hypot(p.x, p.z) > ARENA_R + 8) p.life = 0;
  }
  const keep = [];
  for (const p of projectiles) { if (p.life <= 0) disposeProjectile(p); else keep.push(p); }
  projectiles = keep;
}

// Charged strikes are independent of the hero ability and normal attack timers.
const CHARGED = {
  classic:  { name: 'Shield Bash', range: 4, damage: 40, duration: .22 },
  auric:    { name: 'Cleave Storm', range: 4, damage: 40, duration: .46 },
  auricf:   { name: 'Rupture', range: 5, damage: 10, weapon: 'knife' },
  scout:    { name: 'Focused Shot', range: Infinity, damage: 45, weapon: 'crossbow' },
  sentinel: { name: 'Pyroblast', range: CLASS_STATS.sentinel.attackRange, damage: 30, weapon: 'staff' },
};
const HOLD_MS = 3000, RECOVERY = 10;
let charge = null, rush = null, chargeCooldown = 0;
const attackControl = $('btnAttack'), chargeLabel = $('chargeLabel');
function chargeProgress() {
  return clamp((performance.now() - charge.start) / HOLD_MS, 0, 1);
}
function drawCharge() {
  const charging = charge && !charge.normalOnly;
  const progress = charging ? chargeProgress() : chargeCooldown / RECOVERY;
  const phase = charging ? (progress === 1 ? 'ready' : 'charging') : chargeCooldown ? 'cooling' : '';
  if (!phase) {
    delete attackControl.dataset.phase;
    attackControl.style.removeProperty('--sweep');
  } else {
    if (attackControl.dataset.phase !== phase) {
      if (phase === 'ready') AudioSys.chargeReady();
      attackControl.dataset.phase = phase;
    }
    attackControl.style.setProperty('--sweep', `${progress * 360}deg`);
  }
  const text = charging ? charge.skill.name : chargeCooldown ? `${Math.ceil(chargeCooldown)}s` : '';
  if (chargeLabel.textContent !== text) chargeLabel.textContent = text;
}
function cancelCharge() {
  charge = null;
  drawCharge();
}
function beginCharge(id, p) {
  if(townCombatBlocked())return;
  if(state.intro)return;
  if (charge || rush || state.screen !== 'play' || interior.active || state.shop) return;
  AudioSys.unlock();
  const skill = CHARGED[getLoadout().id];
  if (!skill) return tryAttack();
  charge = { id, skill, normalOnly: chargeCooldown > 0, start: performance.now(), x: p.clientX, y: p.clientY, angle: null };
  drawCharge();
}
function aimCharge(id, p) {
  if (charge?.id !== id) return;
  const x = p.clientX - charge.x, z = p.clientY - charge.y;
  charge.angle = Math.hypot(x, z) > 10 ? Math.atan2(x, z) : null;
}
function releaseCharge(id, cancelled) {
  if (charge?.id !== id) return;
  if (cancelled || state.screen !== 'play' || interior.active || state.shop) return cancelCharge();
  const { skill, angle } = charge;
  if (charge.normalOnly || chargeProgress() < 1) {
    cancelCharge();
    if (angle !== null && player.attackCd <= 0) player.facing = angle;
    return tryAttack(angle !== null);
  }
  if(state.town)Lodge.charge(25);
  chargeCooldown = RECOVERY;
  dismissTip('charge');
  cancelCharge();
  player.facing = angle ?? (preferences.autoAim ? combatTarget(true) : null) ?? player.facing;
  player.dashTime = 0;
  if (ability?.id === 'auricf') {
    breakVanish();
    abilityState.stealthStrike = false;
  }
  player.attackAnim = player.attackCd = skill.duration || .28;
  const ch = player.character;
  const clip = skill === CHARGED.auric ? '2H_Melee_Attack_Slice' : player.anim?.attack;
  const action = ch?.actions[clip];
  if (action) playAction(ch, clip, { loop: false, restart: true, fade: .04,
    speed: action.getClip().duration / player.attackAnim });
  AudioSys.slash();
  if (skill.weapon) spawnHeroProjectile(skill.weapon, player.facing, 1, skill);
  else {
    rush = { skill, angle: player.facing, left: skill.duration, hits: new Set() };
    AudioSys.dash();
  fovKick(5.5);
  }
}
function advanceRush(dt) {
  const { skill, angle, left } = rush;
  const step = skill.range * Math.min(left, dt) / skill.duration;
  rush.left = Math.max(0, left - dt);
  player.x += Math.sin(angle) * step;
  player.z += Math.cos(angle) * step;
}
function resolveRush(x, z) {
  const { skill, angle, left, hits } = rush;
  const spin = skill === CHARGED.auric;
  for (const e of enemies) {
    if (e.dead || hits.has(e) || !inSweep(e, x, z, player.x, player.z, spin ? 1.55 : player.r)) continue;
    hits.add(e);
    state.hitstop = Math.max(state.hitstop || 0, 0.045);
    damageEnemy(e, skill.damage, angle, spin ? 0 : 4);
  }
  const turn = spin ? Math.PI * 2 * (1 - left / skill.duration) : 0;
  if (spin && !state.reduceMotion && player.character) player.character.wrap.rotation.y = angle + turn;
  burst(x, 1, z, spin ? 0xff994b : 0xffe5a1, 2, 2);
  if (!left) rush = null;
}
function tickAfflictions(e, dt) {
  if (e.exposed > 0) e.exposed = Math.max(0, e.exposed - dt);
  if (e.burn) {
    e.burn.next -= dt;
    while (e.burn && e.burn.next <= 1e-9) {
      e.burn.next += 1;
      const dmg = e.burn.dmg;
      if (--e.burn.ticks <= 0) e.burn = null;
      damageEnemy(e, dmg, null, 0, true);
      if (e.dead) return;
    }
  }
  if (!e.bleed) return;
  e.bleed.next -= dt;
  while (e.bleed && e.bleed.next <= 1e-9) {
    e.bleed.next += 1;
    if (--e.bleed.ticks === 0) e.bleed = null;
    // Bleed ticks award kills normally without interrupting an enemy's attack.
    damageEnemy(e, 5, null, 0, true);
    if (e.dead) break;
  }
}
attackControl.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  e.preventDefault();
  attackControl.setPointerCapture(e.pointerId);
  beginCharge(e.pointerId, e);
});
attackControl.addEventListener('pointermove', e => aimCharge(e.pointerId, e));
attackControl.addEventListener('pointerup', e => releaseCharge(e.pointerId, false));
for (const type of ['pointercancel', 'lostpointercapture']) {
  attackControl.addEventListener(type, e => releaseCharge(e.pointerId, true));
}
window.addEventListener('blur', cancelCharge);
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelCharge(); });

/* ---------------- Input: touch and desktop pointer drag ---------------- */

const touch = { joyId: -1, joyBaseX: 0, joyBaseY: 0, joyX: 0, joyY: 0 };
const JOY_R = 62;
const getTouchSensitivity = () => (typeof GamePreferences !== 'undefined' ? (GamePreferences.read().touchSensitivity ?? 1.5) : 1);
function applyJoystick(dx, dy) {
  let vx = (dx / JOY_R) * getTouchSensitivity();
  let vy = (dy / JOY_R) * getTouchSensitivity();
  const mag = Math.hypot(vx, vy);
  if (mag > 1) { vx /= mag; vy /= mag; }
  touch.joyX = vx; touch.joyY = vy;
}
const JOYSTICK_ZONE = 0.45;
function inMovementZone(x) {
  const distance=window.TouchLayout?.moveRight ? window.innerWidth-x : x;
  return distance < window.innerWidth * JOYSTICK_ZONE;
}
function canvasPos(t) { const r = renderer.domElement.getBoundingClientRect(); return { x: t.clientX - r.left, y: t.clientY - r.top }; }
function inCircle(p, c) { const dx = p.x - c.x, dy = p.y - c.y; return dx * dx + dy * dy <= c.r * c.r; }
// hit zones are read from the live DOM buttons so JS always matches CSS (incl. safe-area offsets)
const btnZone = (id) => { const el = document.getElementById(id); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; };
const attackBtn = () => btnZone('btnAttack');
const dashBtn   = () => btnZone('btnDash');
const potionBtn = () => btnZone('btnPotion');
const abilityBtn = () => btnZone('btnAbility');
const interactBtn = () => btnZone('btnInteract');

renderer.domElement.addEventListener('touchstart', onTouchStart, { passive: false });
renderer.domElement.addEventListener('touchmove',  onTouchMove,  { passive: false });
renderer.domElement.addEventListener('touchend',   onTouchEnd,   { passive: false });
renderer.domElement.addEventListener('touchcancel', onTouchEnd,  { passive: false });
// Touch uses its original multi-touch path. Pointer events add mouse/pen drag
// support to the same joystick without processing a touch twice.
renderer.domElement.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch' || e.button !== 0 || state.screen !== 'play' || touch.joyId !== -1) return;
  const p = canvasPos(e);
  if (!inMovementZone(p.x)) return;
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
  applyJoystick(dx, dy);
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
    if (inCircle(p, attackBtn())) { beginCharge('touch:' + t.identifier, t); continue; }
    if (inCircle(p, dashBtn())) { tryDash(); continue; }
    if (inCircle(p, potionBtn())) { usePotion(); continue; }
    if (inCircle(p, abilityBtn())) { tryAbility(); continue; }
    if (interior.prompt && inCircle(p, interactBtn())) { interact(); continue; }
    if (touch.joyId === -1 && inMovementZone(p.x)) {
      touch.joyId = t.identifier; touch.joyBaseX = p.x; touch.joyBaseY = p.y; touch.joyX = 0; touch.joyY = 0;
      showJoystick(p.x, p.y, p.x, p.y);
    }
  }
}
function onTouchMove(e) {
  e.preventDefault();
  for (const t of e.changedTouches) {
    aimCharge('touch:' + t.identifier, t);
    if (t.identifier === touch.joyId) {
      const p = canvasPos(t);
      let dx = p.x - touch.joyBaseX, dy = p.y - touch.joyBaseY;
      const len = Math.hypot(dx, dy);
      if (len > JOY_R) { dx = dx / len * JOY_R; dy = dy / len * JOY_R; }
      applyJoystick(dx, dy);
      showJoystick(touch.joyBaseX, touch.joyBaseY, touch.joyBaseX + dx, touch.joyBaseY + dy);
    }
  }
}
function onTouchEnd(e) {
  e.preventDefault();
  for (const t of e.changedTouches) releaseCharge('touch:' + t.identifier, e.type === 'touchcancel');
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
document.addEventListener('selectstart', e => {
  if (!isTypingTarget(e.target)) e.preventDefault();
});
const keysDown = new Set();
const isTypingTarget = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
if (typeof window.addEventListener === 'function') {
  window.addEventListener('keydown', (e) => {
    if (isTypingTarget(document.activeElement)) return;
    const k = e.key.toLowerCase();
    keysDown.add(k);
    if(['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d',' '].includes(k) && state.screen==='play') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { keysDown.delete(e.key.toLowerCase()); });
  window.addEventListener('blur', () => keysDown.clear());
}
function moveInput() {
  let dx = 0, dz = 0;
  if (touch.joyId !== -1) { dx += touch.joyX; dz += touch.joyY; }
  if (keysDown.has('a') || keysDown.has('arrowleft')) dx -= 1;
  if (keysDown.has('d') || keysDown.has('arrowright')) dx += 1;
  if (keysDown.has('w') || keysDown.has('arrowup')) dz -= 1;
  if (keysDown.has('s') || keysDown.has('arrowdown')) dz += 1;
  const len = Math.hypot(dx, dz);
  if (len > 1) { dx /= len; dz /= len; }
  return { x: dx, z: dz, active: len > 0.12 };
}

const followThrough = {
  sword: ['1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Chop'],
  greatsword: ['2H_Melee_Attack_Chop', '2H_Melee_Attack_Stab'],
  greataxe: ['2H_Melee_Attack_Slice', '2H_Melee_Attack_Chop'],
  'dual-knives': ['Dualwield_Melee_Attack_Stab', 'Dualwield_Melee_Attack_Chop'],
};

function combatTarget(aim){
  return GamePreferences.targetAngle(player,enemies,currentStats().attackRange,aim,(e,p)=>currentMap.navigation.clear(e,p));
}
function tryAttack(manualDirection=false) {
  if(townCombatBlocked())return;
  if (state.screen !== 'play' || interior.active || state.shop) return;
  if (player.attackCd > 0) return;
  if (ability && ability.id === 'auricf') breakVanish();
  if(preferences.autoAim && !manualDirection)player.facing=combatTarget(true) ?? player.facing;
  player.attackCd = currentStats().attackCooldown;
  player.attackAnim = currentStats().attackCooldown;
  player.strikeTime = 0.15;
  AudioSys.slash();
  const ch = player.character;
  if (ch && player.anim) {
    const extra = followThrough[getLoadout().weapon];
    ch.combo = extra && state.time <= ch.comboUntil ? (ch.combo + 1) % 3 : 0;
    ch.comboUntil = state.time + player.attackCd + .32;
    const next = ch.combo && extra[ch.combo - 1];
    const name = ch.actions[next] ? next : player.anim.attack;
    const action = ch.actions[name];
    if (action) playAction(ch, name, { loop: false, restart: true, fade: 0.06,
      speed: action.getClip().duration / player.attackAnim });
  }
}
function performPlayerStrike() {
  if(state.town)Lodge.charge(10);
  else Wilds.smash();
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
  if (!spawnMeleeSlashVfx(player.x,player.z,player.facing,range,weapon,player.character?.combo,currentSpecHex())) {
    combat.strike(player.x,player.z,player.facing,range,weapon,player.character?.combo,currentSpecHex());
  }
}
function guard(){
  if(townCombatBlocked())return;
  if(state.screen!=='play'||state.intro||interior.active||player.guardCd>0||player.dashTime>0)return;
  player.guard=.38;player.guardCd=2.2*Equipment.factor(state.hero,3);
  combat.flash(player.character.root,0x80ccff,.35);
}
$('btnGuard').onclick=()=>{ if(state.ultReady) { Lodge.ultimate(); } else { guard(); } };
function tryDash() {
  if (rush || townCombatBlocked()) return;
  if (state.screen !== 'play' || state.shop || player.dashCd > 0) return;
  const mv = moveInput();
  let dir = player.facing;
  if (mv.active) dir = Math.atan2(mv.x, mv.z);
  player.dashDir = dir;
  player.dashTime = 0.17;
  player.dashCd = 1.15 * Equipment.factor(state.hero,7) * (window.Boons&&state.runBoons?Boons.summary(state.runBoons).dashCd:1);
  AudioSys.dash();
  fovKick(5.5);
  const ch = player.character;
  if (ch && player.anim) {
    const dodge = ch.actions[player.anim.dash];
    if (dodge) playAction(ch, player.anim.dash, { loop: false, restart: true,
      fade: .035, speed: dodge.getClip().duration / player.dashTime });
    else playAction(ch, player.anim.run, { fade: .06, speed: 1.65 });
  }
  burst(player.x, 1.1, player.z, 0xcfe8ff, 8, 5);
}

/* ---------------- Reset / end ---------------- */
function startGame(town = false, _reserved, nextMap) {
  state.town = town === true;
  document.body.classList.toggle('hometown',state.town);
  document.body.classList.toggle('capital-practice',state.town);
  if(state.town) state.mode='campaign';
  const savedWorld = window.WorldState?.read();
  let requestedMap = '';
  try { requestedMap = sessionStorage.getItem('dk3_campaign_map') || ''; } catch {}
  requestedMap = nextMap || launch?.map || requestedMap;
  if (state.town) {
    // The public capital shares Stormwall scenery, never its campaign unlock.
    setMap('stormwall',true);
  } else if (requestedMap && GameProgress.isUnlocked(GameProgress.read(), requestedMap)) setMap(requestedMap);
  else if (savedWorld && GameProgress.isUnlocked(GameProgress.read(), savedWorld.map)) setMap(savedWorld.map);
  if(!state.town && currentMap.town)setMap(currentMap.id);
  // Legacy in-page starts and other towns also use regional creatures.
  if(!direct&&!currentMap.capital)Regional.preload(loadGLB);
  MAX_WAVE=Chronicle.limit(state.mode);
  if (!state.town && !GameProgress.isUnlocked(GameProgress.read(), selectedMap)) setMap('highland');
  exitInterior(true);
  closeShop();
  AudioSys.unlock();
  budget.restore();
  window.__dk3RendererOwner = 'game';
  $('pauseScreen').classList.add('hidden');
  $('btnPause').setAttribute('aria-expanded', 'false');
  for (const corpse of corpses) { scene.remove(corpse.char.wrap); corpse.char.dispose(); }
  corpses = [];
  // clear world entities
  for (const e of enemies) { if(e.dead)continue; if (e.char) e.char.dispose(); else if (e.mesh) {scene.remove(e.mesh);e.rig.dispose();} }
  for (const p of projectiles) disposeProjectile(p);
  clearBeams();
  clearCombat();
  clearLoot();
  for (const f of floaters) f.el.remove();
  enemies = []; projectiles = []; pickups = []; floaters = [];
  resetAbility();

  state.screen = 'play';
  state.time = 0; state.shake = 0;
  state.wave = 0; state.waveState = 'idle'; state.spawnQueue = []; state.spawnTimer = 0; state.waveBanner = 0; state.bossRef = null;
  state.score = 0; state.wallet = GameProgress.read(); state.kills = 0;
  state.boons = {}; state.bought = {};
  state.runLoot=CampaignLoot.begin(state);
  state.runBoons = {}; state.runDrops = 0; state.boonOpen = false;
  state.runBiggestCrit = 0; state.runParries = 0; state.runReactions = 0; state.runStartTime = Date.now();
  state.hitstop = 0; state.slowMo = 0;
  state.combo = 0; state.comboTimer = 0; state.bestCombo = 0;
  // Snapshot hero & wallet at start of combat match so manual quit rolls back all match gains!
  state.matchSnapshot = (!state.town && state.hero) ? {
    heroId: state.hero.id,
    xp: state.hero.xp || 0,
    bag: JSON.parse(JSON.stringify(state.hero.bag || [])),
    unseenGear: state.hero.unseenGear || 0,
    lootPity: state.hero.lootPity || 0,
    shards: state.hero.shards || 0,
    wallet: JSON.parse(JSON.stringify(GameProgress.read() || {})),
    gold: state.gold || 0,
  } : null;
  $('boonOverlay')?.classList.add('hidden');
  updateComboUI(false);
  player.riposte = 0; player.frenzy = 0;
  Expedition.reset();
  FieldFX.reset();
  const restored = window.WorldState?.restore(selectedMap, currentMap?.navigation, townKey());
  player.x = restored?.x ?? 0; player.z = restored?.z ?? 0;
  if(currentMap.capital&&!restored){player.x=0;player.z=425;currentMap.navigation.place(player)}
  player.hp = getLoadout().stats.maxHp; player.maxHp = player.hp; player.level = 1; player.xp = 0; player.xpNext = 40;
  player.damage = getLoadout().stats.attackDamage; player.facing = restored?.facing ?? Math.PI; player.attackCd = 0; player.attackAnim = 0; player.strikeTime = 0;
  if (state.hero) {
    Object.assign(player, Warband.rank(state.hero.xp));
    player.maxHp += (player.level - 1) * 18;
    player.hp = player.maxHp;
    player.damage += (player.level - 1) * 5;
  }
  player.dashCd = 0; player.dashTime = 0; player.potions = DIFFICULTY.potions; player.maxPotions = 3;
  player.guard=player.guardCd=state.intro=0;
  if(state.mode==='nightmare')player.potions=1;
  $('bossIntro').hidden=true;
  player.invuln = 0; player.hurtFlash = 0; player.moving = false;
  buildPlayerCharacter();
  Wilds.reset();Lodge.reset();
  ui.menu.classList.add('hidden');
  ui.endScreen.classList.add('hidden');
  if (state.town) {
    state.field.next=Infinity;
    if(!restored) player.facing=currentMap.capital?Math.PI:0;
    Hometown.open(interior.doors,travelTown,null,currentMap.capital);
    TownLife.open(currentMap,wallet=>state.wallet=wallet,state.hero);
    FieldUI.open(currentMap,player);
    updateBanner();
  } else startWave(1);
  if (restored) addFloater(player.x, 2.5, player.z, 'Checkpoint restored', '#9ef1c6', 16);
  AudioSys.music(state.town ? 'town' : selectedMap);
  saveWorldCheckpoint();
}
function showEndScreen(win) {
  state.waveBanner=0;
  state.boonOpen=false;boonChoices=[];$('boonOverlay')?.classList.add('hidden');
  state.combo=0;state.comboTimer=0;state.hitstop=0;state.slowMo=0;
  updateComboUI(false);
  if(activeTipId){activeTipId='';const tip=$('tipBanner');if(tip)tip.hidden=true;}
  updateBanner();
  setPrompt('');
  state.intro=0;$('bossIntro').hidden=true;
  FieldFX.end(win);
  cancelCharge();
  ui.endTitle.textContent = win ? 'VICTORY!' : 'YOU HAVE FALLEN';
  // ultimate is shown via guard button + ult bar
  const penalty=CampaignLoot.settle(state,win,GameProgress,Warband.save);
  let result=win?' cleared!':' ended. Gold kept.';
  if(penalty?.failed)result=' ended. Could not save the defeat penalty.';
  else if(penalty){
    const {rate,gold,shards,xp,items}=penalty;
    result=' · '+rate+'% defeat penalty · Lost '+gold+' gold, '+shards+' shards, '+xp+' XP, '+items+(items===1?' item':' items');
    if(state.hero)Object.assign(player,Warband.rank(state.hero.xp));
  }
  ui.endSub.textContent=Chronicle.modes[state.mode][0]+result+Lodge.finish(win);
  ui.endTitle.style.color = win ? '#ffd76a' : '#ff8a8a';
  ui.statWave.textContent = state.wave + ' / ' + (MAX_WAVE===Infinity?'∞':MAX_WAVE);
  ui.statScore.textContent = String(state.score);
  ui.statGold.textContent = String(state.gold);
  ui.statKills.textContent = String(state.kills);
  ui.statBest.textContent = String(bestScore);
  const goalCard = $('endGoalCard'), upgBtn = $('endUpgradeBtn');
  if (goalCard) {
    const lines = [];
    if (!win && (state.wave === 5 || state.wave === 10)) {
      const aliveBoss = enemies.find(e => e.boss && !e.dead);
      if (aliveBoss) {
        const pct = Math.max(1, Math.ceil((aliveBoss.hp / aliveBoss.maxHp) * 100));
        lines.push(`<div class="goal-line"><div class="goal-row"><span>Boss remaining</span><span>${pct}% HP left</span></div><progress max="100" value="${100-pct}"></progress></div>`);
      }
    }
    const wallet = GameProgress.read();
    const curIdx = GameProgress.STAGES.findIndex(s => s.id === selectedMap);
    const targetStage = curIdx >= 0 && curIdx < GameProgress.STAGES.length - 1 ? GameProgress.STAGES[curIdx + 1] : null;
    if (targetStage && !GameProgress.isUnlocked(wallet, targetStage.id)) {
      const need = Math.max(0, targetStage.coins - wallet.coins);
      const label = `${need.toLocaleString()}g to unlock ${targetStage.name}`;
      lines.push(`<div class="goal-line"><div class="goal-row"><span>Next battlefield</span><span>${label}</span></div><progress max="${targetStage.coins}" value="${Math.min(targetStage.coins, wallet.coins)}"></progress></div>`);
    }
    if (state.hero) {
      const r = Warband.rank(state.hero.xp);
      lines.push(`<div class="goal-line"><div class="goal-row"><span>Level ${r.level} progress</span><span>${r.xpNext - r.xp} XP to Lv ${r.level + 1}</span></div><progress max="${r.xpNext}" value="${r.xp}"></progress></div>`);
    }
    const pills = [];
    if (state.bestCombo >= 2) pills.push(`Best streak ${state.bestCombo}×`);
    if (state.runDrops > 0) pills.push(`${state.runDrops} gear drop${state.runDrops>1?'s':''}`);
    const boonCount = window.Boons && state.runBoons ? Boons.summary(state.runBoons).count : 0;
    if (boonCount > 0) pills.push(`${boonCount} boon${boonCount>1?'s':''}`);
    if (pills.length) lines.push(`<div class="run-pills">${pills.map(p=>`<span>${p}</span>`).join('')}</div>`);
    // Persistent Personal Bests summary grid.
    let pb = { combo: 0, crit: 0, parries: 0, reactions: 0 };
    try { const raw = JSON.parse(localStorage.getItem('dk3_pb_v1') || '{}'); if (raw && typeof raw === 'object') pb = { combo: raw.combo||0, crit: raw.crit||0, parries: raw.parries||0, reactions: raw.reactions||0 }; } catch {}
    const curCombo = state.bestCombo || 0, curCrit = state.runBiggestCrit || 0, curParries = state.runParries || 0, curReact = state.runReactions || 0;
    const isPbCombo = curCombo > pb.combo && curCombo >= 2;
    const isPbCrit = curCrit > pb.crit && curCrit > 0;
    const isPbParry = curParries > pb.parries && curParries > 0;
    const isPbReact = curReact > pb.reactions && curReact > 0;
    if (isPbCombo || isPbCrit || isPbParry || isPbReact) {
      pb.combo = Math.max(pb.combo, curCombo);
      pb.crit = Math.max(pb.crit, curCrit);
      pb.parries = Math.max(pb.parries, curParries);
      pb.reactions = Math.max(pb.reactions, curReact);
      try { localStorage.setItem('dk3_pb_v1', JSON.stringify(pb)); } catch {}
    }
    const statTile = (lbl, val, isNew) => `<div style="padding:6px 8px;border-radius:8px;background:rgba(28,17,36,.88);border:1px solid ${isNew?'rgba(255,213,106,.85)':'rgba(212,163,92,.32)'};text-align:center"><div style="font:700 9px/1.1 system-ui;letter-spacing:.08em;color:#cbb8d4">${lbl}${isNew?' <b style="color:#ffd56a">★PB</b>':''}</div><div style="font:800 15px/1.25 system-ui;color:${isNew?'#ffe596':'#fff0d4'}">${val}</div></div>`;
    lines.push(`<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:6px">${statTile('MAX COMBO', curCombo+'×', isPbCombo)}${statTile('BIG CRIT', curCrit, isPbCrit)}${statTile('PARRIES', curParries, isPbParry)}${statTile('REACTIONS', curReact, isPbReact)}</div>`);
    const tips = win
      ? ['Push a harder mode for bigger rewards.','Try a new build in Skills before next run.','Grab the next battlefield and keep the streak.']
      : ['Use Guard/Parry on heavy hits to stagger elites.','Keep moving after attacks to avoid mob damage.','Spend gold or skill points, then retry for a stronger run.'];
    const tip = tips[(state.wave + state.kills + (win?1:0)) % tips.length];
    lines.push(`<div class="goal-line" style="opacity:.92"><div class="goal-row"><span>Try next</span><span style="text-align:right;max-width:62%">${tip}</span></div></div>`);
    goalCard.innerHTML = lines.join('');
    goalCard.hidden = !lines.length;
  }
  if (upgBtn) {
    const budget = state.hero && window.Chronicle ? Chronicle.budget(state.hero, Warband.rank(state.hero.xp).level) : { attributes: 0, talents: 0 };
    const pts = budget.attributes + budget.talents;
    const newGear = state.hero?.unseenGear || 0;
    upgBtn.hidden = !(pts > 0 || newGear > 0);
    if (!upgBtn.hidden) {
      upgBtn.dataset.target = newGear > 0 ? 'armory' : 'skills';
      upgBtn.textContent = newGear > 0 ? `INSPECT ${newGear} NEW DROP${newGear>1?'S':''}` : `SPEND ${pts} SKILL POINT${pts>1?'S':''}`;
    }
  }
  QuestBook.results(state,selectedMap,ui.endSub);
  const next = win && state.mode === 'campaign' ? GameProgress.nextStage(GameProgress.read(), selectedMap) : null;
  ui.nextBtn.hidden = !next;
  if (next) {
    ui.nextBtn.dataset.map = next.id;
    ui.nextBtn.textContent = 'NEXT · ' + next.name.toUpperCase();
  } else delete ui.nextBtn.dataset.map;
  // Natural match completion clears the forfeit snapshot so end-screen exit keeps earned rewards
  state.matchSnapshot = null;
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
  const s = { ...getLoadout().stats };
  const boon=typeof Boons!=='undefined'&&state.runBoons?Boons.summary(state.runBoons):null;
  if(state.build){
    const b=state.build;
    s.attackDamage+=b.damage;s.attackRange+=b.reach;
    s.defence=Math.min(.75,s.defence+b.defence);
    s.moveSpeed*=b.speed;s.attackCooldown*=b.interval;
  }
  if(boon){
    s.attackCooldown*=boon.attackInterval;
    s.moveSpeed*=boon.moveSpeed;
    s.defence=Math.min(.75,s.defence+boon.defence);
  }
  if (state.hero?.bag) {
    s.attackDamage += Equipment.power(Equipment.equipped(state.hero,0));
    s.defence = Math.min(.75,s.defence+Equipment.power(Equipment.equipped(state.hero,1))/100);
    s.moveSpeed *= Equipment.factor(state.hero,4);
    s.attackCooldown *= Equipment.factor(state.hero,6);
  }
  if (ability && ability.id === 'auric') { s.attackCooldown *= 1.15; s.attackDamage *= 1.15; }
  if (typeof player !== 'undefined' && player.frenzy > 0) { s.attackCooldown *= 0.65; s.moveSpeed *= 1.25; }
  // Shop boons last for this run only; the base loadout is never mutated.
  const boons = state.boons || {};
  if (boons.damage) s.attackDamage *= 1 + boons.damage;
  if (boons.defence) s.defence = Math.min(.75, s.defence + boons.defence);
  if (boons.speed) s.moveSpeed *= 1 + boons.speed;
  if(state.field&&!interior.active)s.moveSpeed*=state.field.freeze?0:state.field.slow?.5:1;
  return s;
}
function currentDefence() {
  if (abilityState.breakDefence > 0) return 0.03;
  return currentStats().defence;
}
function tryAbility(id) {
  if(townCombatBlocked())return;
  if(state.intro)return;
  if (state.screen !== 'play' || interior.active || state.shop) return false;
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
function disposeBarrier(mesh) {
  if (!mesh) return;
  scene.remove(mesh);
  mesh.traverse(o => {
    if (!o.isMesh) return;
    o.geometry?.dispose?.();
    if (Array.isArray(o.material)) o.material.forEach(m => m?.dispose?.());
    else o.material?.dispose?.();
  });
}
function endAbility() {
  const a = ability;
  if (a && a.id === 'classic' && abilityState.divineShield) {
    disposeBarrier(abilityState.divineShield.mesh);
    abilityState.divineShield = null;
  }
  if (a && a.id === 'sentinel' && abilityState.lifeBarrier) {
    disposeBarrier(abilityState.lifeBarrier.mesh);
    abilityState.lifeBarrier = null;
  }
  if (a && a.id === 'auric') shrinkBerserker();
  if (a && a.id === 'auricf') endVanish();
  clearWolves();
  ability = null;
  if (a) abilityCd = a.def.cooldown * Equipment.factor(state.hero,5)*state.build.cooldown*(window.Boons&&state.runBoons?Boons.summary(state.runBoons).abilityCd:1);
}
function breakVanish() {
  if (!ability || ability.id !== 'auricf') return false;
  abilityState.stealthStrike = true; // the breaking hit deals double damage
  endAbility();
  abilityState.breakDefence = 4;
  return true;
}
let _barrierHexTex = null, _barrierRuneTex = null;
function makeBarrierMesh(radius, color) {
  // Fresnel + NB3 filigree hex-lattice ward sphere with rotating ground sigil.
  const geo = new THREE.SphereGeometry(radius, 32, 20);
  if (!_barrierHexTex && typeof THREE !== 'undefined' && THREE.TextureLoader) {
    _barrierHexTex = new THREE.TextureLoader().load('ui/lobby-assets/vfx-barrier-hex.webp?v=1');
    _barrierHexTex.wrapS = THREE.MirroredRepeatWrapping;
    _barrierHexTex.wrapT = THREE.MirroredRepeatWrapping;
  }
  if (!_barrierRuneTex && typeof THREE !== 'undefined' && THREE.TextureLoader) {
    _barrierRuneTex = new THREE.TextureLoader().load('ui/lobby-assets/vfx-rune-decal.webp?v=1');
  }
  const mat = _barrierHexTex && THREE.ShaderMaterial ? new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uMap: { value: _barrierHexTex },
      uTime: { value: 0 },
    },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){
        vUv = uv;
        vY = position.y;
        vN = normalize(normalMatrix * normal);
        vec4 wp = modelViewMatrix * vec4(position, 1.0);
        vV = normalize(-wp.xyz);
        gl_Position = projectionMatrix * wp;
      }`,
    fragmentShader: `uniform vec3 uColor; uniform sampler2D uMap; uniform float uTime;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){
        float ndv = abs(dot(normalize(vN), normalize(vV)));
        float fresnel = pow(1.0 - ndv, 2.05);
        vec2 uv1 = vUv * vec2(3.0, 2.0) + vec2(uTime * 0.07, -uTime * 0.04);
        float hex = texture2D(uMap, uv1).r;
        float scan = 0.65 + 0.35 * sin(vY * 2.8 - uTime * 3.6);
        float alpha = clamp(fresnel * 0.78 + hex * (0.26 + fresnel * 0.62) * scan + 0.05, 0.0, 0.96);
        vec3 col = mix(uColor, vec3(1.0, 0.99, 0.92), clamp(hex * 0.48 + pow(fresnel, 3.0) * 0.55, 0.0, 0.85));
        gl_FragColor = vec4(col, alpha);
      }`,
    transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
  }) : new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 1.1;
  m.renderOrder = 48;
  // Glowing ground ring + spinning NB3 arcane rune sigil anchored at hero feet
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.84, radius * 0.98, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  ring.position.y = -1.03;
  m.add(ring);
  let rune = null;
  if (_barrierRuneTex) {
    rune = new THREE.Mesh(
      new THREE.PlaneGeometry(radius * 1.92, radius * 1.92),
      new THREE.MeshBasicMaterial({ map: _barrierRuneTex, color, transparent: true, opacity: 0.52, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    rune.rotation.x = -Math.PI / 2;
    rune.position.y = -1.01;
    m.add(rune);
  }
  m.userData.barrierShader = mat.uniforms ? mat : null;
  m.userData.barrierRune = rune;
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
const SUMMON_WOLF_SPEED = 4.5 * 1.05 * 1.05 * 1.05; // +5% additional movement speed
const SUMMON_WOLF_DAMAGE = 30 * 1.02; // +2% damage (30.6)
function makeSummonWolf(x, z) {
  const t = ENEMY_TYPES.wolf;
  const imported = MODELS.archerWolf || MODELS.wolf;
  const ch = imported ? makeCharacter(imported, t.height, t.tint, null) : null;
  const w = { x, z, r: t.r, speed: SUMMON_WOLF_SPEED, attackCd: rand(0.4, 0.9), dead: false, char: ch, anim: null };
  if (ch) {
    const wolfRig = imported === MODELS.archerWolf
      ? { idle: 'Wolf_Idle', walk: 'Wolf_Walk', run: 'Wolf_Run', attack: 'Wolf_Attack', death: 'Wolf_Death' }
      : (t.rig || RIG_HUMAN);
    w.anim = resolveRig(imported, wolfRig);
    ch.wrap.position.set(x, 0, z);
    scene.add(ch.wrap);
    playAction(ch, w.anim.idle);
  }
  return w;
}
function startHunterWolves() {
  abilityState.wolves = [];
  for (let i = 0; i < 2; i++) {
    const side = i ? 1.55 : -1.55;
    const slot = wolfSlot(side);
    const wolf = makeSummonWolf(slot.x, slot.z);
    wolf.side = side;
    abilityState.wolves.push(wolf);
  }
}
function wolfSlot(side) {
  const u = Math.sin(player.facing), v = Math.cos(player.facing);
  return { x: player.x - u * 1.4 + v * side, z: player.z - v * 1.4 - u * side };
}
function resetAbility() {
  if (ability && ability.id === 'classic' && abilityState.divineShield) {
    disposeBarrier(abilityState.divineShield.mesh);
    abilityState.divineShield = null;
  }
  if (ability && ability.id === 'sentinel' && abilityState.lifeBarrier) {
    disposeBarrier(abilityState.lifeBarrier.mesh);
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
  if (abilityState.divineShield) {
    abilityState.divineShield.mesh.position.set(player.x, combatGround(player.x,player.z)+1.1, player.z);
    if (abilityState.divineShield.mesh.userData?.barrierShader) abilityState.divineShield.mesh.userData.barrierShader.uniforms.uTime.value += dt;
    if (abilityState.divineShield.mesh.userData?.barrierRune) abilityState.divineShield.mesh.userData.barrierRune.rotation.z += dt * 0.55;
  }
  if (abilityState.lifeBarrier) {
    abilityState.lifeBarrier.mesh.position.set(player.x, combatGround(player.x,player.z)+1.1, player.z);
    if (abilityState.lifeBarrier.mesh.userData?.barrierShader) abilityState.lifeBarrier.mesh.userData.barrierShader.uniforms.uTime.value += dt;
    if (abilityState.lifeBarrier.mesh.userData?.barrierRune) abilityState.lifeBarrier.mesh.userData.barrierRune.rotation.z -= dt * 0.55;
  }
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
function updateHunterWolves(dt) {
  for (const w of abilityState.wolves) {
    if (w.dead) continue;
    w.attackCd = Math.max(0, w.attackCd - dt);
    let best = null, bd = Infinity;
    for (const e of enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - w.x, e.z - w.z);
      if (d < bd) { bd = d; best = e; }
    }
    const target = best || wolfSlot(w.side);
    const distance = Math.hypot(target.x - w.x, target.z - w.z);
    const reach = best ? w.r + best.r + .9 : .2;
    const angle = angleTo(w.x, w.z, target.x, target.z);
    const moving = distance > reach + .001;
    const biting = best && !moving && w.attackCd <= 0;
    if (moving) {
      const speed = best ? w.speed : Math.max(w.speed, currentStats().moveSpeed + 2);
      const step = Math.min(distance - reach, speed * dt);
      w.x += Math.sin(angle) * step;
      w.z += Math.cos(angle) * step;
    } else if (biting) {
      damageEnemy(best, SUMMON_WOLF_DAMAGE, angle);
      w.attackCd = rand(0.4, 0.9);
    }
    if (w.char) {
      w.char.wrap.position.set(w.x, combatGround(w.x,w.z), w.z);
      w.char.wrap.rotation.y = best || moving ? angle : player.facing;
      if (biting) playAction(w.char, w.anim.attack, { loop: false, restart: true, fade: .06 });
      else if (moving) playAction(w.char, w.anim.run, { fade: .1, speed: 1.05 * 1.05 });
      else if (!best || !w.char.actions[w.anim.attack]?.isRunning()) playAction(w.char, w.anim.idle, { fade: .1 });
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
  if(state.boonOpen) return;
  if(state.intro>0 && state.bossRef){
    const boss=state.bossRef;
    state.intro=Math.max(0,state.intro-dt);
    if(state.intro===0||state.reduceMotion){
      state.intro=0;snapCamera();$('bossIntro').hidden=true;
    }else{
      boss.rig.update(dt,state.time+1.45-state.intro);
      camera.position.set(boss.x,6,boss.z+13+state.intro*2);
      camera.lookAt(boss.x,3,boss.z);
    }
    return;
  }
  player.guard=Math.max(0,player.guard-dt);
  player.guardCd=Math.max(0,player.guardCd-dt);
  player.riposte=Math.max(0,(player.riposte||0)-dt);
  player.frenzy=Math.max(0,(player.frenzy||0)-dt);
  if(state.combo>0){
    state.comboTimer-=dt;
    if(state.comboTimer<=0){state.combo=0;state.comboTimer=0;updateComboUI(false);}
    else updateComboUI(false);
  }
  const guardBtn=$('btnGuard');
  if(state.ultReady){
    guardBtn.disabled=false;
    guardBtn.classList.remove('ready');
  } else {
    guardBtn.disabled=player.guardCd>0;
    guardBtn.classList.toggle('ready',player.guard>0);
  }
  state.time += dt;
  worldSaveClock += dt;
  if (worldSaveClock >= 8) { worldSaveClock = 0; saveWorldCheckpoint(); }
  if (chargeCooldown > 0) {
    chargeCooldown = Math.max(0, chargeCooldown - dt * comboMomentum());
    if (chargeCooldown < 1e-9) chargeCooldown = 0;
    drawCharge();
  } else if (charge) drawCharge();
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.4);
  if (state.waveBanner > 0) { state.waveBanner -= dt; if (state.waveBanner <= 0) updateBanner(); }

  player.attackCd = Math.max(0, player.attackCd - dt);
  player.attackAnim = Math.max(0, player.attackAnim - dt);
  if (player.strikeTime > 0) {
    player.strikeTime -= dt;
    if (player.strikeTime <= 0) performPlayerStrike();
  }
  if (player.staggerTimer > 0 || player.sandstormDot) {
    const dotHits = GameProgress.tickSandstormDot(player, dt);
    if (dotHits > 0) {
      const perHit = player.sandstormDot?.tickDmg || Math.max(2, Math.round(player.maxHp * 0.01));
      const total = perHit * dotHits;
      const oldInv = player.invuln;
      player.invuln = 0;
      damagePlayer(total);
      player.invuln = oldInv;
      if (preferences.damageNumbers) addFloater(player.x + rand(-0.6, 0.6), 2.8 + rand(0, 0.5), player.z, '−' + total, '#ffcf66', 15);
      burst(player.x, 1.4, player.z, 0xffc24a, 2, 4);
    }
  }
  if(preferences.autoAttack && !player.staggerTimer && !charge && !rush && !state.town && !state.shop && !interior.active &&
      player.hp>0 && !player.attackCd && !player.dashTime && ability?.id!=='auricf' && !document.hidden){
    const angle=combatTarget(preferences.autoAim);
    if(angle!==null){
      if(preferences.autoAim)player.facing=angle;
      tryAttack(true);
    }
  }
  const mom = comboMomentum();
  player.dashCd = Math.max(0, player.dashCd - dt * mom);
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

  const mv = (player.staggerTimer > 0) || state.shop || globalThis.Hometown?.busy || globalThis.TownLife?.busy || globalThis.FieldUI?.busy ? { x: 0, z: 0, active: false } : moveInput();
  if(state.town)FieldUI.tick(dt,player,mv.active,interior.active);
  if(state.town&&!currentMap.capital){
    const available=!interior.active&&!journal.open&&!state.shop&&!globalThis.Hometown?.busy&&!globalThis.TownLife?.busy&&!globalThis.FieldUI?.busy;
    const shot=HuntUI.tick(player,dt,available);
    const aim=HuntUI.solo.phase==='roaming'?WatchUI.tick(player,dt,available):shot;
    if(aim!==null){
      player.facing=aim;player.attackAnim=.36;
      playAction(player.character,player.anim.attack,{loop:false,restart:true,fade:.06});
      if(!spawnMeleeSlashVfx(player.x,player.z,aim,3.8,'sword',0,currentSpecHex())){
        combat.strike(player.x,player.z,aim,3.8,'sword',0,currentSpecHex());
      }
    }
  }
  player.moving = mv.active||!!player.job;
  const speed = player.dashTime > 0 ? 21 : currentStats().moveSpeed;
  const prevX = player.x, prevZ = player.z;
  if (rush) {
    advanceRush(dt);
  } else if (player.dashTime > 0) {
    player.x += Math.sin(player.dashDir) * speed * dt;
    player.z += Math.cos(player.dashDir) * speed * dt;
  } else if (mv.active) {
    player.x += mv.x * speed * dt;
    player.z += mv.z * speed * dt;
     if (player.attackAnim <= 0) player.facing = Math.atan2(mv.x, mv.z);
    player.walkPhase += dt * 11;
  }
  // Both solo and co-op use swept movement against the Capital street grid.
  if(currentMap?.capital&&!interior.active){
    const dx=player.x-prevX,dz=player.z-prevZ;
    player.x=prevX;player.z=prevZ;
    currentMap.navigation.move(player,dx,dz);
  }else for (const c of colliders) {
    if (c.crossing) {
      const {bridge,rx,rz} = c.crossing;
      if (Math.abs(player.x-bridge.x) <= bridge.half) continue;
      const dx=player.x-c.x, dz=player.z-c.z;
      const dist=Math.hypot(dx/(rx+.6),dz/(rz+.6));
      if (dist < 1 && dist > 0) {
        player.x=c.x+dx/dist;
        player.z=c.z+dz/dist;
      }
      continue;
    }
    if (c.hx !== undefined) {
      const dx = player.x-c.x, dz = player.z-c.z;
      const px = c.hx+player.r*.75-Math.abs(dx), pz = c.hz+player.r*.75-Math.abs(dz);
      if (px > 0 && pz > 0) {
        if (px < pz) player.x += dx < 0 ? -px : px;
        else player.z += dz < 0 ? -pz : pz;
      }
      continue;
    }
    const dx = player.x - c.x, dz = player.z - c.z;
    const d = Math.hypot(dx, dz), minD = c.r + player.r * 0.75;
    if (d < minD && d > 0.001) { player.x += (dx / d) * (minD - d); player.z += (dz / d) * (minD - d); }
  }
  if (currentMap?.capital && !interior.active) {
    currentMap.navigation.place(player);
  } else if (!interior.active) {
    const dc = Math.hypot(player.x, player.z);
    if (dc > ARENA_R - player.r) { player.x *= (ARENA_R - player.r) / dc; player.z *= (ARENA_R - player.r) / dc; }
  }

  // player model: position, rotation, animation state
  Wilds.animateDress();
  const ch = player.character;
  if (ch) {
    ch.wrap.position.set(player.x, currentMap?.capital&&!interior.active?CapitalNavigation.height(player.x,player.z):0, player.z);
    const roll=player.dashTime>0&&!state.reduceMotion ? (1-player.dashTime/.17)*TAU : 0;
    ch.wrap.rotation.set(roll,player.dashTime>0 && player.attackAnim<=0 ? player.dashDir : player.facing,0,'YXZ');
    if(roll)ch.wrap.position.y+=1-Math.cos(roll);
    if (player.anim && player.attackAnim <= 0 && player.hurtFlash <= 0 && player.dashTime <= 0) {
      if(state.town&&player.job)playAction(ch,player.job.finish?player.anim.attack:player.anim.run,{fade:.1});
      else if (mv.active) {
        const magnitude = Math.min(1, Math.hypot(mv.x, mv.z));
        const walking = magnitude < 0.55;
        playAction(ch, walking ? player.anim.walk : player.anim.run, {
          fade: 0.16, speed: (walking ? clamp(magnitude * 2.5, 0.65, 1.3) : magnitude * 1.15)
            *speed/getLoadout().stats.moveSpeed });
      }
      else playAction(ch, player.anim.idle, { fade: 0.2 });
    }
    ch.mixer.update(dt);
  }

  if (rush) resolveRush(prevX, prevZ);

  /* Inside a shop the wave keeps its state but the battlefield sleeps: no
     spawning, enemy movement, projectiles or pickups. The player can shop,
     rest and walk back out to the fight. */
  if (interior.active) {
    updateInterior(dt);
    updateCameraFollow(dt);
    updateFloaters(dt);
    updateHUD();
    return;
  }
  if(!state.town) Wilds.tick(dt);
  if(state.screen!=='play')return;
  updateDoorPrompt();
  FieldFX.step(player.x-prevX,player.z-prevZ);
  if(state.waveState==='cleared' && (state.nextWaveIn-=dt)<=0)startWave(state.wave+1);

  // spawning
  if (state.waveState === 'spawning' || state.waveState === 'fighting') {
    if (state.spawnQueue.length > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        const type = state.spawnQueue.shift();
        if(type.warden)spawnEnemy(type.warden,true);
        else spawnEnemy(type);
        state.spawnTimer = GameProgress.spawnInterval(state.wave, state.waveState === 'spawning');
        state.waveState = 'fighting';
        if(state.intro)return;
      }
    } else if (enemies.filter(e => !e.dead).length === 0 && state.waveState !== 'cleared') {
      waveCleared();
      if(state.screen!=='play')return;
    }
  }

  // enemies
  currentMap.navigation.crowd(enemies);
  for (const e of enemies) {
    if (e.dead) continue;
    if (e.dummy) { window.Endgame.tickDummy(e, dt); continue; }
    tickAfflictions(e, dt);
    if (e.chilled>0) e.chilled-=dt;
    if (e.dead) continue;
    e.animTime = (e.animTime || 0) + dt;
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    if(e.staggered>0) e.staggered = Math.max(0, e.staggered - dt);
    if(e.staggerMax>0 && !e.staggered && e.stagger>0) e.stagger = Math.max(0, e.stagger - dt * (e.boss?18:10));
    if((e.boss||e.miniboss) && GameProgress.tickEnrage(e,dt)){
      addFloater(e.x,4,e.z,'ENRAGED!','#ff664d',24,'big');
      burst(e.x,2,e.z,0xff4828,20,7);
      AudioSys.bossWarn();
    }
    const nav=currentMap.navigation;
    nav.move(e,e.kbX*dt,e.kbZ*dt);
    e.kbX *= Math.pow(0.001, dt); e.kbZ *= Math.pow(0.001, dt);
    const ang = angleTo(e.x, e.z, player.x, player.z);
    const d = Math.hypot(player.x - e.x, player.z - e.z);
    const vanishActive = ability && ability.id === 'auricf';
    const sight=nav.clear(e,player);
    Wilds.enemy(e,dt,d,sight&&!vanishActive);
    const heading=sight?ang:nav.steer(e,player,ang,false);
    if(e.staggered>0){
      if(e.boss){
        e.mesh.position.set(e.x, 0.8 + Math.sin(state.time*1.2+e.bobPhase)*0.15, e.z);
        e.mesh.rotation.y = ang;
        e.rig.update(dt,state.time+e.bobPhase);
      } else {
        e.char.wrap.position.set(e.x,0,e.z);
        e.char.wrap.rotation.y = ang;
        // Procedural/regional creatures animate through update() and have no AnimationMixer.
        if (e.char.update) e.char.update(dt, state.time, 'Idle');
        else if (e.char.mixer) {
          playAction(e.char, (e.anim && (e.anim.hit || e.anim.idle)) || '', { fade: 0.08 });
          e.char.mixer.update(dt);
        }
      }
      continue;
    }
    if (e.boss) {
      // Sand King (low-hover targetable Sandstorm vortices) & Black Dragon (off-screen airborne barrage)
      const flight = e.flight;
      if (flight && e.focusPhase === 'idle' && !e.staggered) {
        const fe = GameProgress.tickFlightPhase(e, dt);
        const lowHover = GameProgress.isLowHoverFlight(e.type);
        if (fe?.event === 'takeoff') {
          e.charging = false; e.beamWarned = false;
          if (e.dash) e.dash.phase = 'waiting';
          e.rig.setFlight?.(true);
          AudioSys.bossWarn();
          addFloater(e.x, 4.6, e.z, lowHover ? 'SANDSTORM FLIGHT!' : (fe.enraged ? 'ENRAGED FLIGHT!' : 'TAKING FLIGHT!'), e.type === 'black' ? '#ff4a7c' : '#ffc24a', 24, 'big');
        } else if (fe?.event === 'airborne') {
          if (lowHover) {
            e.mesh.visible = true;
            addFloater(e.x, 4.8, e.z, fe.enraged ? 'ENRAGED SANDSTORMS!' : 'SANDSTORM VORTEX!', '#ffc24a', 22, 'big');
          } else {
            e.mesh.visible = false;
            addFloater(player.x, 3.8, player.z, fe.enraged ? 'ENRAGED BARRAGE · DODGE!' : 'AERIAL ATTACKS · DODGE!', '#ff4a7c', 22, 'big');
          }
        } else if (fe?.event === 'strike') {
          if (lowHover) {
            spawnSandstormVortex(e, fe.radius, fe.speed, fe.life, fe.enraged);
          } else {
            const jitter = fe.enraged ? 1.8 : 0.8;
            spawnAerialStrike(e, player.x + rand(-jitter, jitter), player.z + rand(-jitter, jitter), fe.radius, fe.warnTime, fe.enraged);
          }
        } else if (fe?.event === 'landing') {
          if (!lowHover) {
            const la = rand(0, TAU), lr = rand(6, 11);
            flight.landX = clamp(player.x + Math.sin(la) * lr, -ARENA_R + 4, ARENA_R - 4);
            flight.landZ = clamp(player.z + Math.cos(la) * lr, -ARENA_R + 4, ARENA_R - 4);
            e.x = flight.landX; e.z = flight.landZ;
          }
          e.mesh.visible = true;
          e.rig.setFlight?.(true);
        } else if (fe?.event === 'landed') {
          e.mesh.visible = true;
          e.rig.setFlight?.(false);
          e.fireCd = 1.1;
          burst(e.x, 0.8, e.z, CombatFX.element(e.type), 26, 9);
          if (combat?.decal) combat.decal(e.x, e.z, 5.2, CombatFX.element(e.type), 3.6, 'scorch');
          shake(0.42);
          AudioSys.fireball();
        }
        if (flight.phase !== 'ground') {
          if (lowHover) {
            // Stay low & visible so hero projectiles can hit Sand King while he hovers!
            const hoverY = flight.phase === 'takeoff'
              ? 0.9 + flight.progress * 1.35
              : flight.phase === 'landing'
              ? 2.25 - flight.progress * 1.35
              : 2.25 + Math.sin(state.time * 2.4 + e.bobPhase) * 0.3;
            e.mesh.visible = true;
            e.mesh.position.set(e.x, hoverY, e.z);
            e.mesh.rotation.set(-0.08, ang, Math.sin(state.time * 1.6) * 0.08, 'YXZ');
            e.rig.update(dt * (fe?.enraged ? 1.45 : 1.15), state.time + e.bobPhase);
          } else if (flight.phase === 'takeoff') {
            const p = flight.progress;
            e.mesh.visible = true;
            e.mesh.position.set(e.x, 0.9 + p * p * 26, e.z);
            e.mesh.rotation.set(-0.34 * p, ang, 0, 'YXZ');
            e.rig.update(dt * (fe?.enraged ? 1.5 : 1.2), state.time + e.bobPhase);
          } else if (flight.phase === 'airborne') {
            e.mesh.visible = false;
          } else if (flight.phase === 'landing') {
            const p = flight.progress;
            const y = 26 * (1 - p) * (1 - p) + 0.9;
            e.mesh.visible = true;
            e.mesh.position.set(e.x, y, e.z);
            e.mesh.rotation.set(0.28 * (1 - p), ang, 0, 'YXZ');
            e.rig.update(dt * 1.25, state.time + e.bobPhase);
          }
          continue;
        }
      }
      const dash = e.dash;
      const lastPhase=dash?.phase;
      const focusHold=e.focusPhase!=='idle';
      if (dash && !vanishActive && !focusHold) GameProgress.tickDragonDash(dash, dt, player.x, player.z);
      if(lastPhase==='waiting' && dash.phase==='warning' && !focusHold) AudioSys.bossWarn();
      if(lastPhase==='warning' && dash.phase==='dashing' && !focusHold)e.rig.react?.('dash',.38);
      const want = 9;
      const dir = focusHold || vanishActive ? 0 : dash && dash.phase !== 'waiting' ? 0 : d > want + 2 ? 1 : d < want - 2 ? -0.7 : 0;
      const advance=focusHold?0:(!sight&&!vanishActive&&(!dash||dash.phase==='waiting')?1:dir);
      nav.move(e,Math.sin(heading)*e.speed*advance*dt,Math.cos(heading)*e.speed*advance*dt);
      if (dash && dash.phase === 'dashing' && !focusHold) {
        const dx = dash.targetX - e.x, dz = dash.targetZ - e.z;
        const length = Math.hypot(dx, dz);
        const step = Math.min(length, Math.max(24, e.speed * 5) * dt);
        if (length > .01) nav.move(e,dx/length*step,dz/length*step);
      }
      const warning = dash && dash.phase === 'warning' && !vanishActive && !focusHold;
      e.mesh.position.set(e.x, 0.9 + Math.sin(state.time * 1.8 + e.bobPhase) * 0.35, e.z);
      e.mesh.rotation.order='YXZ';
      const pitch=e.focusPhase==='charge'?-.26:warning ? -.19 : dash?.phase==='dashing' ? .19 : e.charging ? -.105 : 0;
      const ease=1-Math.exp(-dt*14);
      e.mesh.rotation.x=state.reduceMotion ? 0 : e.mesh.rotation.x+(pitch-e.mesh.rotation.x)*ease;
      const bank=focusHold?0:Math.sin(heading-e.mesh.rotation.y)*.28;
      e.mesh.rotation.z=state.reduceMotion ? 0 : e.mesh.rotation.z+(bank-e.mesh.rotation.z)*ease;
      e.mesh.rotation.y = focusHold ? e.beamAngle
        : dash && dash.phase!=='waiting' && Math.hypot(dash.targetX-e.x,dash.targetZ-e.z)>.01
        ? angleTo(e.x,e.z,dash.targetX,dash.targetZ) : ang;
      e.rig.update(dt,state.time+e.bobPhase);
      if(GameProgress.tickFocus(e,dt))fireFocusBeam(e);
      if(e.focusPhase==='charge'&&!e.beamWarned){e.beamWarned=true;AudioSys.bossWarn();e.rig.react?.('fire',.95);}
      if(e.focusPhase==='idle')e.beamWarned=false;
      e.fireCd -= dt*(e.timedRage?1.30:1);
      e.canShoot=sight && d<40 && !vanishActive && !focusHold && (!dash||dash.phase==='waiting');
      if(!e.canShoot){e.fireCd=Math.max(.55,e.fireCd);e.charging=false;}
      if(e.fireCd<=.48 && !e.charging && e.canShoot){
        e.charging=true;
        if(d < e.r + player.r + 3.2){
          e._swipeLeft = !e._swipeLeft;
          e.rig.react?.(e._swipeLeft ? 'attackL' : 'attack', .76);
        } else {
          e.rig.react?.('fire', .82);
        }
      }
      if (sight && e.fireCd <= 0 && d < 40 && !vanishActive && !focusHold && (!dash || dash.phase === 'waiting')) {
        e.charging=false;
        e.fireCd = rand(1.5, 2.3);
        for(const offset of GameProgress.dragonVolley(e))fireFireball(e,ang+offset,offset===0);
      }
    } else {
      const pressure=Math.max(1,Math.hypot(e.pushX,e.pushZ));
      const sx=e.pushX/pressure,sz=e.pushZ/pressure;
      if(e.miniboss) updateMiniboss(e,dt,d,ang,sight&&!vanishActive);
      else if (!e.char.update) {
        e.attackCd = Math.max(0, e.attackCd - dt);
        e.attackTime = Math.max(0, e.attackTime - dt);
        if (e.strikeTime > 0) {
          e.strikeTime -= dt;
          if (sight && e.strikeTime <= 0 && d < e.r + player.r + 0.9 && !vanishActive) damagePlayer(e.damage);
        }
        if (sight && d < e.r + player.r + 0.65 && e.attackCd <= 0 && (e.veteran || e.hitFlash <= 0) && !vanishActive) {
          maybeShowTip('parry','Tip: Tap Shield (B) just before impact to PARRY & counter');
          e.attackCd = 1.05; e.attackTime = 0.65; e.strikeTime = 0.26;
          const action = e.char.actions[e.anim.attack];
          if (action) playAction(e.char, e.anim.attack, { loop: false, restart: true,
            fade: 0.08, speed: action.getClip().duration / 0.65 });
        }
      }
      const advancing = e.attackTime<=0 && (e.char.update || e.miniboss || e.hitFlash<=0);
      const pace = (!e.char.update && e.speed < 3.4 ? 0.85 : 1) * (e.chilled>0 ? .6 : 1)
        *(state.field.night?1.14:1)*(e.chargeUntil>state.time?2.3:1);
      if(e.elite && !vanishActive && d<16 && d>4 && sight && e.type!=='fireWolf' && (e.fireCd-=dt)<=0){
        fireFireball(e,ang);e.fireCd=5;
      }
      if(!e.miniboss && !e.retreated && e.hp<e.maxHp*.25 && d<5){e.retreated=true;e.retreat=.65;}
      if(e.retreat>0)e.retreat-=dt;
      if (advancing && !vanishActive && (!sight || e.retreat>0 || d > e.r + player.r + 0.25)) {
        const approach=!sight?heading:ang+(e.retreat>0?Math.PI:d>5&&d<18?e.flank*.48:0);
        const spread=sight?2.2:.32;
        nav.move(e,(Math.sin(approach)*e.speed*pace+sx*spread)*dt,(Math.cos(approach)*e.speed*pace+sz*spread)*dt);
      }
      e.char.wrap.position.set(e.x, 0, e.z);
      const recoil=state.reduceMotion||e.miniboss?0:-(e.veteran?.12:.26)*Math.sin(Math.PI*e.hitFlash/.12);
      if(!e.boss&&!e.miniboss){
        const squash=state.reduceMotion?0:.065*Math.sin(Math.PI*clamp(e.hitFlash/.12,0,1));
        const base=e.restScale??=e.char.wrap.scale.clone();
        e.char.wrap.scale.set(base.x*(1+squash*.5),base.y*(1-squash),base.z*(1+squash*.5));
      }
      const direction=(e.impactAngle??heading)-heading;
      e.char.wrap.rotation.set(-recoil*Math.cos(direction),e.miniboss && e.attackTime>0 ? e.attackAngle : heading,recoil*Math.sin(direction),'YXZ');
      if (e.char && e.char.update) {
        const touching=sight && !vanishActive && d<e.r+player.r+.35;
        e.char.update(dt,state.time,touching||e.castUntil>state.time?'Attack':vanishActive?'Idle':'Walk');
      }
      else if (e.mixer) e.mixer.update(dt);
      const walking=e.miniboss ? d<9 : e.speed<3.4;
      if (e.mixer && advancing) playAction(e.char, walking ? e.anim.walk : e.anim.run,
        { fade: 0.18, speed: clamp(e.speed / (walking ? 2.8 : 4.5), 0.7, 1.4) });
    }
    if(e.boss)e.contactCd=Math.max(0,(e.contactCd||0)-dt);
    if (!vanishActive && sight && (e.boss ? e.focusPhase==='idle' && !e.contactCd : e.char.update && !e.miniboss) &&
        Math.hypot(player.x - e.x, player.z - e.z) < e.r + player.r+.35){
      damagePlayer(e.damage);
      if(e.boss)e.contactCd=1.05/(e.timedRage?1.30:1);
    }
  }
  enemies = enemies.filter(e => !e.dead);
  if (state.bossRef && state.bossRef.dead) state.bossRef = null;

  updateAbility(dt);
  updateProjectiles(dt);
  updateAerialStrikes(dt);
  updateSandstorms(dt);
  updateBeams(dt);
  updatePickups(dt);
  updateFloaters(dt);

  updateTargetRing(dt);
  window.Endgame?.tick(dt);
  updateSpecialTelegraphs();
  updateCameraFollow(dt);
  updateHUD();
}

/* Soft ground ring under the enemy the next attack will track. */
let targetRing = null;
function updateTargetRing(dt) {
  if (!targetRing) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
    targetRing = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.98, 40), mat);
    targetRing.rotation.x = -Math.PI / 2;
    targetRing.renderOrder = 40;
    targetRing.visible = false;
    scene.add(targetRing);
  }
  let best = null, bd = Infinity;
  if (state.screen === 'play' && !state.town && !interior.active) {
    const reach = currentStats().attackRange + 3;
    for (const e of enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - player.x, e.z - player.z);
      if (d < reach && d < bd) { bd = d; best = e; }
    }
  }
  if (!best) { targetRing.visible = false; return; }
  const s = (best.boss ? 2.4 : best.elite ? 1.35 : 1) * (1 + Math.sin(state.time * 6) * 0.05);
  targetRing.visible = true;
  targetRing.scale.setScalar(s);
  targetRing.position.set(best.x, 0.07, best.z);
  targetRing.material.color.setHex(best.boss ? 0xff5a4a : best.elite ? 0xc98bff : 0xffd36a);
}

/* Ground warning for miniboss specials: a circle for slams, a wedge for fans. */
const teleMeshes = [], teleWedges = new Map();
function teleWedge(spread) {
  const key = spread.toFixed(2);
  if (teleWedges.has(key)) return teleWedges.get(key);
  const pts = [0, 0.05, 0];
  const n = 20;
  for (let i = 0; i <= n; i++) { const a = -spread + (2 * spread * i) / n; pts.push(Math.sin(a), 0.05, Math.cos(a)); }
  const idx = [];
  for (let i = 1; i <= n; i++) idx.push(0, i, i + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.setIndex(idx);
  teleWedges.set(key, g);
  return g;
}
let teleCircle = null;
function updateSpecialTelegraphs() {
  let used = 0;
  if (state.screen === 'play' && !state.town) {
    for (const e of enemies) {
      const sp = e.special;
      if (e.dead || !sp || sp.ball || !(e.strikeTime > 0) || !e.windup) continue;
      const round = sp.radius > 0;
      if (!round && !(sp.shots && sp.shots.length)) continue;
      let m = teleMeshes[used];
      if (!m) {
        m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xff3b2e, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
        m.renderOrder = 39; m.frustumCulled = false;
        scene.add(m); teleMeshes[used] = m;
      }
      const prog = clamp(1 - e.strikeTime / e.windup, 0, 1);
      if (round) {
        teleCircle = teleCircle || new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2).translate(0, 0.05, 0);
        m.geometry = teleCircle;
        m.position.set(sp.x, 0.06, sp.z); m.rotation.set(0, 0, 0);
        m.scale.set(sp.radius, 1, sp.radius);
      } else {
        const spread = Math.max(...sp.shots.map(Math.abs)) + 0.12;
        m.geometry = teleWedge(spread);
        m.position.set(e.x, 0.06, e.z); m.rotation.set(0, e.attackAngle, 0);
        m.scale.setScalar(sp.range);
      }
      m.material.opacity = 0.16 + 0.3 * prog * (0.75 + 0.25 * Math.sin(state.time * 22));
      m.material.color.setHex(prog > 0.75 ? 0xff1f1f : 0xff7a2e);
      m.visible = true;
      used++;
    }
  }
  for (let i = used; i < teleMeshes.length; i++) teleMeshes[i].visible = false;
}

function updateCameraFollow(dt) {
  if(state.town) Hometown.bar.hidden=!!interior.active;
  if(state.town && !interior.active && !currentMap.capital) {
    Hometown.follow(camera,player,dt,false);
    HuntUI.follow(camera,player,HuntUI.solo);
    sun.target.position.set(player.x,0,player.z);
    sun.position.set(player.x+26,40,player.z+16);
    return;
  }
  const groundY = combatGround(player.x, player.z);
  const offset = interior.active ? CAM_INTERIOR : CAM_OFFSET;
  const cameraScale = state.town && currentMap.capital && Hometown.isWide() ? 1.4 : 1;
  const lookX = player.x + Math.sin(player.facing) * CAM_LOOK_AHEAD * 3;
  const lookZ = player.z + Math.cos(player.facing) * CAM_LOOK_AHEAD * 3;
  const camTarget = new THREE.Vector3(player.x + offset.x * cameraScale, groundY + offset.y * cameraScale, player.z + offset.z * cameraScale);
  // Subtract the preceding impulse so the follow camera never accumulates drift.
  camera.position.sub(cameraKick).lerp(camTarget, 1 - Math.pow(0.0015, dt));
  const kick=state.reduceMotion?0:state.shake;
  cameraKick.set(.36*Math.sin(state.time*64),-.65,.32*Math.cos(state.time*48)).multiplyScalar(kick);
  camera.position.add(cameraKick);
  camera.lookAt(lookX, groundY + 0.6, lookZ);
  sun.target.position.set(player.x, groundY, player.z);
  sun.position.set(player.x + 26, groundY + 40, player.z + 16);
}

function updateHUD() {
  ui.hpFill.style.width = (clamp(player.hp / player.maxHp, 0, 1) * 100) + '%';
  ui.xpFill.style.width = (clamp(player.xp / player.xpNext, 0, 1) * 100) + '%';
  ui.levelText.textContent = 'Lv ' + player.level + (state.build?.mastery?' ★':'');
  ui.potionText.textContent = '×' + player.potions;
  if (ui.potionCount) ui.potionCount.textContent = '×' + player.potions;
  // The row grows when a merchant sells an extra flask, then resets next run.
  const row = document.getElementById('potionRow');
  for (let i = 0; i < Math.max(3, player.maxPotions); i++) {
    let dot = document.getElementById('pdot' + i);
    if (!dot && row && ui.potionText) {
      dot = document.createElement('div');
      dot.className = 'potionDot'; dot.id = 'pdot' + i;
      row.insertBefore(dot, ui.potionText);
    }
    if (dot) dot.style.opacity = i < player.potions ? '1' : '0.18';
  }
  Lodge.hud();
  ui.waveText.textContent = state.town ? 'HOMETOWN' : 'WAVE ' + state.wave + ' / ' + (MAX_WAVE===Infinity?'∞':MAX_WAVE);
  ui.scoreText.textContent = 'Score ' + state.score;
  ui.goldText.textContent = 'Gold ' + state.gold;
  const boss=state.bossRef && !state.bossRef.dead ? state.bossRef : null;
  if (boss) {
    ui.bossWrap.classList.remove('hidden');
    ui.bossFill.style.width = (clamp(boss.hp / boss.maxHp, 0, 1) * 100) + '%';
    ui.bossName.textContent = boss.name.toUpperCase() + (boss.timedRage?' · ENRAGED':'') + (boss.flight && boss.flight.phase !== 'ground' ? ' · AIRBORNE' : '') + (boss.staggered>0 ? '  [STAGGERED]' : '');
    const stagOuter = $('staggerOuter'), stagFill = $('staggerFill');
    if (stagOuter && stagFill) {
      const sv = boss.staggerMax>0 ? clamp((boss.stagger||0)/boss.staggerMax,0,1) : 0;
      stagFill.style.width = (sv*100)+'%';
      stagOuter.classList.toggle('ready', sv>=0.999 || boss.staggered>0);
    }
    ui.focusTrack.hidden = !boss.hasOwnProperty('focus');
    if (!ui.focusTrack.hidden) {
      ui.focusFill.style.width = (clamp(boss.focus || 0, 0, 1) * 100) + '%';
      ui.focusTrack.classList.toggle('full', boss.focusPhase === 'charge' || boss.focusPhase === 'beam');
    }
  } else {
    ui.bossWrap.classList.add('hidden');
  }
  Lodge.hud();
}
function updateBanner() {
  if (state.waveBanner > 0) {
    ui.banner.textContent = state.mode==='daily'?'CHAMBER '+state.wave:
      state.spawnQueue.some(t=>DRAGON_TYPES[t])?'DRAGON!' : 'WAVE ' + state.wave;
    ui.banner.classList.remove('hidden');
  } else {
    ui.banner.classList.add('hidden');
  }
}

/* ============================================================
   INTERIORS & SHOPS
   ============================================================ */
function setPrompt(text) {
  text = text || '';
  if (text === interior.prompt) return;
  interior.prompt = text;
  if (ui.interactPrompt) ui.interactPrompt.classList.toggle('hidden', !text);
  if (ui.interactText) ui.interactText.textContent = text;
  if (ui.btnInteract) {
    ui.btnInteract.classList.toggle('hidden', !text);
    ui.btnInteract.setAttribute('aria-label', text || 'Interact');
    const icon = text.startsWith('Talk to ') ? '#g-talk' :
      interior.active?.shop.items.length && interior.nearCounter ? '#g-shop' : '#g-interact';
    ui.btnInteract.querySelector('use').setAttribute('href', icon);
  }
}

function updateDoorPrompt() {
  if(state.field?.key&&!interior.active){setPrompt('Enter secret vault');return;}
  if (state.screen !== 'play' || interior.active || !interior.doors.length) {
    interior.nearDoor = null;
    setPrompt('');
    return;
  }
  let best = null, bestDist = 2.6;
  for (const door of interior.doors) {
    const d = Math.hypot(player.x - door.x, player.z - door.z);
    if (d < bestDist) { bestDist = d; best = door; }
  }
  const prompt=Expedition.prompt(bestDist);
  interior.nearDoor = prompt?null:best;
  setPrompt(prompt||best?.prompt);
}

function updateInterior(dt) {
  const room = interior.active;
  if (!room) return;
  // Reduced motion holds the room's idle sway and flame flicker steady.
  room.update(state.reduceMotion ? 0 : state.time);
  const lx = player.x - room.origin.x, lz = player.z - room.origin.z;
  interior.nearCounter = !state.shop && Math.hypot(lx - room.counter.x, lz - room.counter.z) < 2.35;
  interior.nearExit = lz > room.exit.z - 1.3;
  if(room.kind==='vault'&&interior.nearCounter)setPrompt(room.treasure.visible?'Claim vault treasure':'Vault emptied');
  else if (state.shop) setPrompt('');
  else if (interior.nearCounter) setPrompt(room.shop.items.length?'Shop at '+room.shop.name:'Talk to '+room.shop.keeper);
  else if (interior.nearExit) setPrompt('Leave ' + room.shop.name);
  else setPrompt('');
  // Walking out through the open doorway returns to the battlefield.
  if (lz > 8.8) exitInterior();
}

function snapCamera() {
  const offset = interior.active ? CAM_INTERIOR : CAM_OFFSET;
  const lookX = player.x + Math.sin(player.facing) * CAM_LOOK_AHEAD * 3;
  const lookZ = player.z + Math.cos(player.facing) * CAM_LOOK_AHEAD * 3;
  cameraKick.set(0, 0, 0);
  camera.position.set(player.x + offset.x, offset.y, player.z + offset.z);
  camera.lookAt(lookX, 0.6, lookZ);
  sun.target.position.set(player.x, 0, player.z);
  sun.position.set(player.x + 26, 40, player.z + 16);
}

function enterInterior(door) {
  if (!door || interior.active || !window.GameInteriors) return false;
  if (rush) return false;
  cancelCharge();
  let room = interior.rooms.get(door.kind);
  if (!room) {
    const origin = { x: 6000 + interior.rooms.size * 48, z: 6000 };
    room = GameInteriors.build({ kind: door.kind, palette: currentMap.palette, origin });
    scene.add(room.root);
    interior.rooms.set(door.kind, room);
  }
  interior.returnTo = { x: player.x, z: player.z, facing: player.facing };
  interior.active = room;
  colliders = room.colliders;
  player.x = room.origin.x + room.spawn.x;
  player.z = room.origin.z + room.spawn.z;
  player.facing = room.spawn.yaw;
  player.strikeTime = 0; player.attackAnim = 0; player.dashTime = 0;
  if (player.character) {
    player.character.wrap.position.set(player.x, 0, player.z);
    player.character.wrap.rotation.y = player.facing;
  }
  snapCamera();
  AudioSys.door();
  dismissTip('shop');
  setPrompt('');
  return true;
}

function exitInterior(quiet) {
  if (!interior.active) return false;
  const back = interior.returnTo || { x: 0, z: 0, facing: Math.PI };
  interior.active = null;
  interior.returnTo = null;
  interior.nearCounter = interior.nearExit = false;
  closeShop();
  colliders = currentMap ? currentMap.colliders : [];
  player.x = back.x; player.z = back.z; player.facing = back.facing;
  player.strikeTime = 0; player.attackAnim = 0; player.dashTime = 0;
  if (player.character) {
    player.character.wrap.position.set(player.x, 0, player.z);
    player.character.wrap.rotation.y = player.facing;
  }
  snapCamera();
  if (!quiet) AudioSys.door();
  setPrompt('');
  return true;
}

function clearInteriorRooms() {
  for (const room of interior.rooms.values()) {
    scene.remove(room.root);
    room.dispose();
  }
  interior.rooms.clear();
  interior.doors = [];
  interior.nearDoor = null;
  setPrompt('');
}

function interact() {
  if(globalThis.Hometown?.busy||globalThis.TownLife?.busy||globalThis.FieldUI?.busy)return true;
  if(state.intro)return false;
  if (state.screen !== 'play') return false;
  if(state.town&&currentMap.capital)return TownLife.talkNearest();
  if(state.field.key&&!interior.active){Wilds.vault();return true;}
  if(interior.active?.kind==='vault'&&interior.nearCounter){
    if(interior.active.treasure.visible){
      interior.active.treasure.visible=false;
      awardRunGold(300);AudioSys.coin();
      addFloater(player.x,3,player.z,'+300 gold','#ffde80',20);
    }
    return true;
  }
  if (state.shop) { closeShop(); return true; }
  if (interior.active) {
    if (interior.nearCounter) { if(!Expedition.talk(interior.active))openShop(interior.active); return true; }
    if (interior.nearExit) { exitInterior(); return true; }
    return false;
  }
  if (interior.nearDoor) { enterInterior(interior.nearDoor); return true; }
  return Expedition.talk();
}

/* ---------------- shop counter panel ---------------- */
function openShop(room) {
  if (!room || state.shop) return;
  state.shop = room;
  interior.focus = document.activeElement;
  renderShop();
  ui.shopPanel?.classList.remove('hidden');
  setPrompt('');
  const first = ui.shopItems?.querySelector('button:not(:disabled)');
  (first || ui.shopClose)?.focus?.();
}

function closeShop() {
  if (!state.shop) return;
  state.shop = null;
  ui.shopPanel?.classList.add('hidden');
  if (interior.focus && interior.focus.focus) interior.focus.focus();
  interior.focus = null;
}

function renderShop() {
  const room = state.shop;
  if (!room) return;
  ui.shopTitle.textContent = room.shop.name;
  ui.shopSub.textContent = room.shop.sub + ' · ' + room.shop.keeper;
  ui.shopGold.textContent = 'Gold ' + Math.floor(state.gold);
  ui.shopHero.textContent = 'HP ' + Math.ceil(player.hp) + ' / ' + player.maxHp;
  ui.shopPotions.textContent = 'Potions ' + player.potions + ' / ' + player.maxPotions;
  ui.shopItems.innerHTML = room.shop.items.map(item => {
    const status = GameInteriors.availability(item, player, state);
    return '<div class="shop-item">'+RelicArt.shop(item.id)+'<div><strong>' + item.name + '</strong><small>' + item.desc +
      (status.ok ? '' : ' · ' + status.reason) + '</small></div>' +
      '<button type="button" class="shop-buy" data-item="' + item.id + '"' +
      (status.ok ? '' : ' disabled') + '>' + item.price + 'g</button></div>';
  }).join('');
}

if (ui.shopItems) ui.shopItems.addEventListener('click', event => {
  const button = event.target.closest('button[data-item]');
  if (!button || !state.shop) return;
  const result = GameInteriors.buy(state.shop.kind, button.dataset.item, player, state);
  if (!result.ok) return;
  AudioSys.coin();
  addFloater(player.x, 2.4, player.z, 'Bought ' + result.item.name, '#ffd76a', 15);
  updateHUD();
  renderShop();
});
if (ui.shopClose) ui.shopClose.addEventListener('click', closeShop);

/* ============================================================
   MAIN LOOP
   ============================================================ */
let lastTs = 0, pausedFrame=false;
const preferences = GamePreferences.read();
const feedbackKeys=['autoAttack','autoAim','damageNumbers','haptics','monitor'];
let lastPulse=-Infinity;
function vibrateHit(ms){
  const now=performance.now();
  if(!preferences.haptics || now-lastPulse<120)return;
  lastPulse=now;
  navigator.vibrate?.(ms);
}
const meter=document.createElement('div');
meter.hidden=true;
meter.style.cssText='position:fixed;bottom:env(safe-area-inset-bottom,0px);left:50%;transform:translateX(-50%);pointer-events:none;z-index:20;background:#170f20d9;color:#ffe6c2;font:11px monospace;white-space:nowrap;padding:3px 7px;border-radius:5px';
document.body.append(meter);
let meterTime=0,meterFrames=0;
function measureFrame(dt){
  meter.hidden=!preferences.monitor || state.screen!=='play';
  if(meter.hidden || dt>1){meterTime=meterFrames=0;return;}
  meterTime+=dt;meterFrames++;
  if(meterTime<.75)return;
  const {width,height}=renderer.domElement;
  meter.textContent=`${Math.round(meterFrames/meterTime)} FPS · ${width}×${height} · ${renderer.info.render.calls} calls`;
  meterTime=meterFrames=0;
}
const heroPlate = $('heroNameplate');
const platePosition = new THREE.Vector3();
function updateHeroPlate() {
  if (!preferences.ownNameplate || !state.playerName || state.screen !== 'play') {
    heroPlate.hidden = true;
    return;
  }
  const height = getLoadout().height * (ability?.id === 'auric' ? 1.08 : 1);
  const ground=currentMap?.capital?CapitalNavigation.height(player.x,player.z):0;
  const p = platePosition.set(player.x, ground+height+.25, player.z).project(camera);
  heroPlate.hidden = p.z < -1 || p.z > 1;
  if (heroPlate.textContent !== state.playerName) heroPlate.textContent = state.playerName;
  const x = Math.round((1 + p.x) * innerWidth / 2);
  const y = Math.round((1 - p.y) * innerHeight / 2);
  heroPlate.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
}
function frame(ts) {
  requestAnimationFrame(frame);
  if (!lastTs) lastTs = ts;
  const elapsed = (ts - lastTs) / 1000; lastTs = ts;
  // The live lobby owns the renderer until the menu is dismissed.
  if (state.screen === 'menu' && window.__dk3menu?.visible) return;
  if(state.screen==='paused' && pausedFrame)return;
  pausedFrame=state.screen==='paused';
  const dt = Math.min(elapsed, 0.05);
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
  if (state.screen === 'play') {
    if (state.hitstop > 0) {
      state.hitstop = Math.max(0, state.hitstop - dt);
      if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.4);
      updateFloaters(dt);
    } else {
      let simDt = dt;
      if (state.slowMo > 0) {
        state.slowMo = Math.max(0, state.slowMo - dt);
        simDt = dt * 0.45;
      }
      // A throw inside the simulation must never freeze rendering; log once per second and keep drawing.
      try { update(simDt); }
      catch (error) {
        if (!window.__dk3Errors) window.__dk3Errors = [];
        const now = performance.now();
        if (!frame._lastErr || now - frame._lastErr > 1000) { frame._lastErr = now; console.error('Dragonknight update failed', error); window.__dk3Errors.push(String(error && error.stack || error)); }
      }
    }
  }
  else if (state.screen !== 'paused') {
    state.time += dt; updateFloaters(dt);
    if (state.screen === 'menu') {
      playAction(player.character,player.anim.idle);
      player.character.mixer.update(dt);
      const orbit = state.time * .11;
      camera.position.set(Math.sin(orbit) * 19, 8 + Math.sin(orbit * .53) * 2, Math.cos(orbit) * 19);
      camera.lookAt(0, 1.3, 0);
    }
  }
  if(state.screen!=='paused') updateCombat(dt);
  // Phase 3: settlements react to an active wave — civilians flee indoors.
  if (currentMap && currentMap.setThreat) {
    currentMap.setThreat(state.waveState === 'spawning' || state.waveState === 'fighting');
  }
  const townSky=state.town?Hometown.updateClimate(currentMap.climate,state.time):null;
  if(!state.town)currentMap?.climate?.update(state.time);
  if (currentMap && currentMap.update) currentMap.update(state.time, player.x, player.z,townSky);
  FieldFX.tick(dt);
  if (baseCameraFov !== null && (Math.abs(cameraFovKick) > 0.02 || camera.fov !== baseCameraFov)) {
    cameraFovKick *= Math.pow(0.015, dt);
    if (Math.abs(cameraFovKick) < 0.02) cameraFovKick = 0;
    camera.fov = baseCameraFov + cameraFovKick;
    camera.updateProjectionMatrix();
  }
  budget.prepare(currentMap,elapsed);
  WorldVisuals.render(renderer,scene,camera,currentMap,budget,state.time,state.reduceMotion,state.intro);
  measureFrame(elapsed);
  updateHeroPlate();
  Expedition.markers();
  if(state.town){
    const active=state.screen==='play'&&!interior.active&&!journal.open;
    TownLife.draw(camera,player,active);
    FieldUI.draw(camera,player,active);
  }
  if(state.town&&!currentMap.capital){
    const active=state.screen==='play'&&!interior.active&&!journal.open;
    WatchUI.draw(scene,WatchUI.solo,player,state.time,active?dt:0,active,HuntUI.solo);
    const hunt=HuntUI.solo;
    if(hunt)HuntUI.draw(scene,WorldHunt.snapshot(hunt),player,active,active?dt:0,MODELS,makeCharacter,m=>m.dispose(),combat);
  }
  Atlas.tick(ts);
  Threats.update(camera,enemies,state.screen==='play'&&!interior.active&&!state.intro,player);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  if (!(state.screen === 'menu' && window.__dk3menu?.visible)) budget.resize(innerWidth, innerHeight);
  pausedFrame=false;
});

/* Paint the HUD medallions in the selected hero's icon-set colours and
   swap the ability glyph to match that hero's ability. */
function applyHudTheme() {
  if (typeof document === 'undefined') return;
  const skill = CHARGED[getLoadout().id];
  attackControl.setAttribute('aria-label', skill ? `Attack · Hold 3 seconds and drag to aim ${skill.name}` : 'Attack');
  const loId = getLoadout().id;
  const theme = HERO_HUD[loId] || DEFAULT_HUD;
  const style = document.documentElement.style;
  style.setProperty('--set-ring', theme.ring);
  style.setProperty('--set-fill', theme.fill);
  style.setProperty('--set-glass', theme.glass);
  style.setProperty('--set-glyph', theme.glyph);
  style.setProperty('--set-glow', theme.glow);
  const glyph = document.getElementById('abilityGlyph');
  if (glyph) glyph.setAttribute('href', '#' + theme.ability);
  const aImg = document.getElementById('abilityImg');
  if (aImg) aImg.src = 'ui/lobby-assets/icon-ability-' + (HERO_HUD[loId] ? loId : 'classic') + '.webp?v=1';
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
    b.addEventListener('click', async () => {
      if(!GameProgress.isUnlocked(GameProgress.read(),m.id))return;
      await GameMapAssets.preload(m.id);
      if(state.screen==='menu'){setMap(m.id);refresh();}
    });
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

/* Accept only known fields from the selector's one-use launch data. */
function readPendingConfig(raw) {
  try {
    const config = JSON.parse(raw);
    if (!config || typeof config !== 'object' || Array.isArray(config)) return null;
    const result = {};
    if (typeof config.heroId === 'string') result.heroId = config.heroId;
    if(typeof config.mode==='string'&&Object.hasOwn(Chronicle.modes,config.mode))result.mode=config.mode;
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

const launch = readWorldLaunch(location.search,
  LOADOUTS.map(loadout => loadout.id), GameMaps.MAPS.map(map => map.id));
const direct=launch && GameProgress.isUnlocked(GameProgress.read(),launch.map);
const homeMap = direct ? launch.map : LobbyStage.selectedMap(Warband.selected());
const mapAssetsReady=window.GameMapAssets?.preload(homeMap);
Promise.all([loadAllModels(),mapAssetsReady]).then(() => {
  if (new URLSearchParams(location.search).has('launch')) {
    const clean = new URL(location.href);
    for (const key of ['launch', 'loadout', 'map']) clean.searchParams.delete(key);
    history.replaceState(history.state, '', clean.href);
  }
  if (direct) {
    selectedLoadout = launch.loadout;
    try { localStorage.setItem('dk3_loadout', selectedLoadout); } catch (e) {}
  }
  setMap(homeMap);
  if (direct) {
    let pending = null;
    try {
      pending = readPendingConfig(sessionStorage.getItem('dk3_pending_config'));
      sessionStorage.removeItem('dk3_pending_config');
    } catch (e) { /* Storage can be denied; keep the defaults. */ }
    if (!pending?.playerName) {
      try { pending = { ...pending, playerName: localStorage.getItem('dk3_player_name') }; } catch {}
    }
    state.hero = Warband.list().find(h => h.id === pending?.heroId && h.loadout === selectedLoadout);
    if(state.hero)pending.playerName=state.hero.name;
    state.mode=pending?.mode||'campaign';
    window.__dk3.applySettings({ ...preferences, ...pending });
  }
  if(!direct)buildPlayerCharacter();
  buildLoadoutUI();
  buildMapUI();
  applyHudTheme();
  finishLoading(() => {
    state.screen = 'menu';
    state.intro=0;$('bossIntro').hidden=true;
    ui.loading.classList.add('hidden');
    if (direct) {
      if (window.__dk3menu) window.__dk3menu.hide();
      startGame();
      camera.position.copy(CAM_OFFSET);
      camera.lookAt(player.x, 0.6, player.z);
    } else {
      if (window.__dk3menu) window.__dk3menu.show();
      else ui.menu.classList.remove('hidden');
      camera.position.set(0, 8, 19);
      camera.lookAt(0, 1.3, 0);
    }
    requestAnimationFrame(frame);
  });
}).catch(err => {
  const loadingText = $('loadingText');
  if (loadingText) loadingText.textContent = 'Failed to load models: ' + err;
  console.error(err);
});

/* debug/testing handle */
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveWorldCheckpoint(); });
window.addEventListener('pagehide', saveWorldCheckpoint);
window.__dk3 = { state, player, audio: AudioSys, get enemies() { return enemies; }, get projectiles() { return projectiles; }, get beams() { return beams; }, fireFocusBeam, startGame, tryAttack, tryDash, usePotion, tryAbility, update, damageEnemy, damagePlayer, abilityState, get ability() { return ability; }, startWave,
  interior, interact, enterInterior, exitInterior, openShop, closeShop };
window.__dk3maps = { MAPS: GameMaps.MAPS, get current() { return currentMap; }, get id() { return selectedMap; }, set: setMap };
window.__dk3.lobbyContext = {
  renderer, scene, sun, models: MODELS,
  getWorld(id) {
    if (currentMap?.id !== id) setMap(id);
    currentMap.setThreat?.(false);
    sun.target.position.set(0,0,0);
    return currentMap;
  }
};
window.__dk3mapassets = window.GameMapAssets || null;

/* Main Menu integration — settings applied to the real game before play */
const CLASS_LOADOUT = { Warrior: 'classic', Ranger: 'crest', Mage: 'celestial', Paladin: 'auric' };
window.__dk3.applySettings = function (cfg) {
  cfg = cfg || {};
  for(const key of feedbackKeys)if(typeof cfg[key]==='boolean')preferences[key]=cfg[key];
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
  AudioSys.setMusicEnabled(state.musicOn);
  return { difficulty: DIFFICULTY.name, maxWave: MAX_WAVE,
    loadout: getLoadout().label, playerName: state.playerName, sound: !AudioSys.muted, music: state.musicOn };
};
window.__dk3.visitTown = function(hero) {
  window.__dk3menu.hide();
  state.hero=hero;
  selectedLoadout=hero.loadout;
  window.__dk3.applySettings({...GamePreferences.read(),playerName:hero.name});
  applyHudTheme();
  startGame(true);
};
window.__dk3.bootMenu = function () {
  ui.menu.classList.add('hidden');
  ui.endScreen.classList.add('hidden');
  state.screen = 'menu';
  AudioSys.music('menu');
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
  saveWorldCheckpoint();
  if(state.town){resetAbility();cancelCharge();rush=null;state.ultReady=false;}
  state.town=false;document.body.classList.remove('hometown','capital-practice');Hometown.close();
  Wilds.clear();state.mode='campaign';
  state.waveBanner=0;
  state.boonOpen=false;boonChoices=[];$('boonOverlay')?.classList.add('hidden');
  state.combo=0;state.comboTimer=0;state.hitstop=0;state.slowMo=0;
  updateComboUI(false);
  if(activeTipId){activeTipId='';const tip=$('tipBanner');if(tip)tip.hidden=true;}
  updateBanner();
  setPrompt('');
  ui.hurtVin.style.opacity='0';
  state.intro=0;$('bossIntro').hidden=true;
  for (const e of enemies) { if (e.dead) continue; if (e.char) e.char.dispose(); else if (e.mesh) { scene.remove(e.mesh); e.rig.dispose(); } }
  for (const p of projectiles) disposeProjectile(p);
  clearBeams();
  clearCombat();
  clearLoot();
  for (const f of floaters) f.el.remove();
  enemies = []; projectiles = []; pickups = []; floaters = [];
  state.spawnQueue = []; state.bossRef = null; state.screen = 'menu';
  exitInterior(true);
  const next = LobbyStage.selectedMap(Warband.selected());
  if (currentMap.id !== next || currentMap.capital) setMap(next);
  ui.endScreen.classList.add('hidden');
  AudioSys.music('menu');
};

/* Journal panels share the pause clock, including when opened in town. */
const journal = $('journal');
let resumeAfterJournal = false;
function journalPanel(title) {
  if (!journal.open) {
    resumeAfterJournal = state.screen === 'play';
    if (resumeAfterJournal) pauseGame();
    journal.showModal();
  }
  $('journalTitle').textContent=title;
  $('journalBody').replaceChildren();
  $('journalBody').classList.remove('lodge');
  return $('journalBody');
}
function journalText(parent, text, tag='p') {
  const el=document.createElement(tag);
  el.textContent=text;parent.append(el);return el;
}
function journalButton(parent,text,onClick) {
  const el=journalText(parent,text,'button');
  el.className='btn ghost';el.onclick=onClick;return el;
}
journal.onclose=()=>{if(resumeAfterJournal)resumeGame();};
$('journalClose').onclick=()=>journal.close();
function awardGear(item,x,z) {
  const hero=state.hero;
  if (!hero) return;
  if (!Equipment.collect(hero,item)) {
    awardRunGold(10);
    addFloater(x,3.4,z,'Bag full · +10g','#ffcf71',14);
    return;
  }
  if(state.runLoot)hero.bag.at(-1).campaignRun=state.runLoot.id;
  hero.unseenGear=(hero.unseenGear||0)+1;
  Lodge.refresh();
  Armory.pickup(hero,hero.bag.at(-1));
  $('bagBtn').textContent='Inventory & Inspect · '+hero.bag.length;
  Warband.save(hero);
}
function inventory() {
  const hero=state.hero, lo=getLoadout();
  const body=journalPanel('Inventory & Inspect');
  if (!hero) return journalText(body,'Choose a saved hero from My heroes to collect and equip gear.');
  Armory.mount(body,hero,{...lo,model:MODEL_FILES[lo.model]},{
    stats(){
      const stats=currentStats();
      return [['Damage',Math.round((stats.attackDamage+(player.level-1)*5)*state.build.multiplier)],
        ['Defence',Math.round(stats.defence*100)+'%'],['Critical',Math.round(4+Equipment.bonus(hero,2)+100*state.build.crit)+'%']];
    },
    sell(){state.gold+=10;},
    onChange(){
      if(player.character)Equipment.paint(player.character.root,hero);
      Lodge.refresh();
      $('bagBtn').textContent='Inventory & Inspect · '+hero.bag.length;
    }
  });
}
$('bagBtn').onclick=inventory;
$('skillsBtn').onclick=Lodge.skills;
$('smithBtn').onclick=()=>Lodge.smith();
$('modesBtn').onclick=Lodge.adventures;
// ultimate trigger is handled by guard button when ready (and U key)
/* ---------------- Pause menu ---------------- */
function pauseGame() {
  if (state.screen !== 'play') return;
  cancelCharge();
  state.screen = 'paused';
  touch.joyId = -1; touch.joyX = 0; touch.joyY = 0; hideJoystick();
  $('pauseScreen').classList.remove('hidden');
  $('pauseActions').classList.remove('hidden');
  $('pauseOptions').classList.add('hidden');
  $('compassWrap').hidden = true;
  $('compass').hidden = true;
  $('optionsBtn').setAttribute('aria-expanded', 'false');
  $('btnPause').setAttribute('aria-expanded', 'true');
  $('optionSound').checked = !AudioSys.muted;
  if(window.WorldVisuals){
    const box=$('pauseOptions');
    if(!box.querySelector('[data-graphics]'))box.insertAdjacentHTML('afterbegin',WorldVisuals.control);
    const select=box.querySelector('[data-graphics]');
    select.value=WorldVisuals.choice;
    select.onchange=()=>WorldVisuals.select(select.value);
  }
  $('optionShake').checked = !state.reduceMotion;
  const tsEl = $('optionTouchSensitivity'), tsOut = $('optionTouchSensitivityOut');
  if (tsEl) {
    tsEl.value = String(Math.round((preferences.touchSensitivity ?? 1.5) * 100));
    if (tsOut) tsOut.textContent = tsEl.value + '%';
  }
  $('optionOrientation').value=window.GameState?.config.orientation||'Landscape';
  try{const savedOrientation=localStorage.getItem('dk3_orientation');if(savedOrientation==='Portrait'||savedOrientation==='Landscape')$('optionOrientation').value=savedOrientation;}catch{}
  $('optionOwnPlate').checked = preferences.ownNameplate;
  $('optionOtherPlates').checked = preferences.otherNameplates;
  for(const key of feedbackKeys)$(key).checked=preferences[key];
  $('resumeBtn').focus();
}
function resumeGame() {
  if (state.screen !== 'paused') return;
  state.screen = 'play';
  $('pauseScreen').classList.add('hidden');
  $('compassWrap').hidden = false;
  $('compass').hidden = !!(typeof interior !== 'undefined' && interior.active);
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
$('optionOrientation').onchange=event=>{
  const orientation=event.target.value;
  if(window.GameState)window.GameState.config.orientation=orientation;
  try{localStorage.setItem('dk3_orientation',orientation);}catch{}
  window.DragonknightNative?.setOrientation(orientation.toLowerCase());
};
$('optionShake').onchange = () => { state.reduceMotion = !$('optionShake').checked; };
if ($('optionTouchSensitivity')) {
  const saveTs = () => {
    const val = Number($('optionTouchSensitivity').value) / 100;
    if ($('optionTouchSensitivityOut')) $('optionTouchSensitivityOut').textContent = $('optionTouchSensitivity').value + '%';
    preferences.touchSensitivity = GamePreferences.sensitivity ? GamePreferences.sensitivity(val) : val;
    GamePreferences.save(preferences);
    if (window.GameState) Object.assign(window.GameState.config, preferences);
  };
  $('optionTouchSensitivity').oninput = saveTs;
  $('optionTouchSensitivity').onchange = saveTs;
}
for(const id of ['optionSound','optionOwnPlate','optionOtherPlates',...feedbackKeys])$(id).onchange = () => {
  for(const key of feedbackKeys)preferences[key]=$(key).checked;
  preferences.sound = $('optionSound').checked;
  AudioSys.setMuted(!preferences.sound);
  preferences.ownNameplate = $('optionOwnPlate').checked;
  preferences.otherNameplates = $('optionOtherPlates').checked;
  GamePreferences.save(preferences);
  if (window.GameState) Object.assign(window.GameState.config, preferences);
};
function forfeitMatch() {
  const snap = state.matchSnapshot;
  state.matchSnapshot = null;
  if (!snap) return;
  if (state.hero && (!snap.heroId || state.hero.id === snap.heroId)) {
    state.hero.xp = snap.xp;
    state.hero.bag = JSON.parse(JSON.stringify(snap.bag));
    state.hero.unseenGear = snap.unseenGear;
    state.hero.lootPity = snap.lootPity;
    state.hero.shards = snap.shards;
    if (window.Warband?.save) Warband.save(state.hero);
  }
  if (snap.wallet && window.GameProgress?.save) {
    GameProgress.save(snap.wallet);
  }
  state.gold = snap.gold || 0;
  state.runDrops = 0;
  state.runLoot = null;
}
function confirmReturnToMenu(onConfirm) {
  let modal = document.getElementById('wowForfeitModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'wowForfeitModal';
    modal.setAttribute('role', 'alertdialog');
    modal.setAttribute('aria-modal', 'true');
    modal.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:rgba(6,4,10,.76);backdrop-filter:blur(4px);padding:16px';
    modal.innerHTML = `
      <div style="width:min(390px,100%);background:linear-gradient(180deg,#1f1727 0%,#120d18 100%);border:2px solid #d4a35c;border-radius:10px;box-shadow:0 0 0 1px rgba(0,0,0,.85) inset,0 18px 46px rgba(0,0,0,.78),0 0 28px rgba(212,163,92,.22);padding:20px 22px;text-align:center;color:#f5ebd6;font-family:Cinzel,Georgia,serif">
        <div style="font-size:19px;font-weight:700;letter-spacing:.06em;color:#ffd27a;text-shadow:0 2px 6px rgba(0,0,0,.7);margin-bottom:10px">ABANDON MATCH?</div>
        <p style="font-family:system-ui,-apple-system,sans-serif;font-size:13.5px;line-height:1.48;color:#dfd2b8;margin:0 0 18px">
          Returning to the menu now will forfeit this match.<br>
          <strong style="color:#ff847c">Everything gathered or collected during this match</strong> (gold, XP, shards, and dropped items) will be lost.
        </p>
        <div style="display:flex;gap:12px;justify-content:center">
          <button id="forfeitYesBtn" type="button" style="min-width:110px;padding:9px 18px;border-radius:6px;border:1.5px solid #ff9b8f;background:linear-gradient(180deg,#9e1f24 0%,#681115 100%);color:#fff5e6;font:700 13px/1 Cinzel,Georgia,serif;letter-spacing:.08em;cursor:pointer;box-shadow:0 3px 12px rgba(0,0,0,.45)">YES</button>
          <button id="forfeitNoBtn" type="button" style="min-width:110px;padding:9px 18px;border-radius:6px;border:1.5px solid #d4a35c;background:linear-gradient(180deg,#30263a 0%,#1d1525 100%);color:#ffe3a6;font:700 13px/1 Cinzel,Georgia,serif;letter-spacing:.08em;cursor:pointer;box-shadow:0 3px 12px rgba(0,0,0,.45)">NO</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
  }
  modal.style.display = 'grid';
  modal.querySelector('#forfeitYesBtn').onclick = () => { modal.style.display = 'none'; onConfirm(); };
  modal.querySelector('#forfeitNoBtn').onclick = () => { modal.style.display = 'none'; };
}
$('returnMenuBtn').onclick = () => {
  const exitNow = () => {
    $('pauseScreen').classList.add('hidden');
    $('btnPause').setAttribute('aria-expanded', 'false');
    touch.joyId = -1; touch.joyX = 0; touch.joyY = 0; hideJoystick();
    window.__dk3.returnToMenu();
    if (window.__dk3menu) window.__dk3menu.show();
    if (window.__dk3.bootMenu) window.__dk3.bootMenu();
    document.body.classList.remove('inGame');
    $('compassWrap').hidden = true;
  };
  if (!state.town && state.matchSnapshot && state.screen !== 'end') {
    confirmReturnToMenu(() => {
      forfeitMatch();
      exitNow();
    });
    return;
  }
  exitNow();
};
let boonChoices=[];
function updateComboUI(pop){
  const el=$('comboBadge');
  if(!el)return;
  if(state.combo<2||state.screen!=='play'){el.hidden=true;return;}
  el.hidden=false;
  const maxT=4.5;
  const ratio = clamp(state.comboTimer/maxT,0,1);
  $('comboNum').textContent=`${state.combo}x`;
  const rankEl=$('comboRank');
  rankEl.textContent=state.combo>=35?'DRAGONBANE':state.combo>=20?'UNSTOPPABLE':state.combo>=10?'RELENTLESS':state.combo>=5?'FIERCE':'STREAK';
  rankEl.style.color=state.combo>=35?'#e09eff':state.combo>=20?'#ff7fa3':state.combo>=10?'#ffb347':'#ffd36a';
  const ring = $('comboRing');
  if(ring){
    const c = 113.097;
    ring.style.strokeDashoffset = String(c * (1-ratio));
    ring.style.stroke = ratio < 0.25 ? '#ff6a4a' : (ratio < 0.5 ? '#ffb347' : '#ffd36a');
  } else {
    const bar = $('comboBar');
    if(bar) bar.style.transform=`scaleX(${ratio})`;
  }
  if(pop){el.classList.remove('pop');void el.offsetWidth;el.classList.add('pop');setTimeout(()=>el.classList.remove('pop'),500);}
}
const TIPS_KEY='dk3_tips_v1';
let activeTipId='';
const LOADING_TIPS=[
  'Hold Attack to charge a heavy hit.',
  'Tap Block just before impact to parry and counter.',
  'Build UP (Ultimate Power), then tap the glowing guard button to unleash it.',
  'Use WASD or Arrow keys to move on desktop.',
  'Break elite and boss stagger bars for a big opening.',
  'Dodge rolling has i-frames — use it to escape mob hits.',
  'Spend gold at shops between waves to heal and buy boons.',
  'Watch red ground telegraphs and move before the hazard hits.',
  'Chests and secrets can turn a run around — explore between fights.',
  'Daily and Nightmare modes give tougher fights and bigger rewards.'
];
function pickLoadingTip(){
  const el=$('loadingTip');
  if(!el) return;
  el.textContent = LOADING_TIPS[Math.floor(Math.random()*LOADING_TIPS.length)];
}
const LOADING_MIN_MS=5000; const loadingStartedAt=performance.now();
const setLoadingProgress=(p)=>{ const el=document.getElementById('loadingBarFill'); if(el) el.style.width=Math.max(0,Math.min(100,p))+'%'; };
const animateLoadingProgress=()=>{ const tick=()=>{ const e=performance.now()-loadingStartedAt; setLoadingProgress((e/LOADING_MIN_MS)*100); if(e<LOADING_MIN_MS) requestAnimationFrame(tick); }; requestAnimationFrame(tick); };
animateLoadingProgress();
function finishLoading(fn){ const remaining=Math.max(0,LOADING_MIN_MS-(performance.now()-loadingStartedAt)); setTimeout(()=>{ setLoadingProgress(100); fn(); }, remaining); }
pickLoadingTip();
function maybeShowTip(_id,_text){
  // Tips are shown only on loading screens.
  pickLoadingTip();
}
function dismissTip(_id){
  const el=$('tipBanner');if(el)el.hidden=true;
  activeTipId='';
}
let selectedBoonIndex=-1;
function selectBoon(index){
  const b=boonChoices[index];
  if(!state.boonOpen||!b)return;
  selectedBoonIndex=index;
  const host=$('boonCards');
  if(host){
    Array.from(host.children).forEach((el,idx)=>{
      const sel=idx===index;
      el.classList.toggle('is-selected',sel);
      el.setAttribute('aria-pressed',String(sel));
    });
  }
  const actions=$('boonActions'), accept=$('boonAcceptBtn');
  if(accept) accept.textContent='Accept · '+b.name;
  if(actions) actions.hidden=false;
}
function openBoonPicker(){
  boonChoices=Boons.roll(state.runBoons,3);
  if(!boonChoices.length){state.nextWaveIn=1.6;return;}
  state.boonOpen=true;
  selectedBoonIndex=-1;
  cancelCharge();
  touch.joyId=-1;touch.joyX=0;touch.joyY=0;hideJoystick();
  const host=$('boonCards');host.replaceChildren();
  const actions=$('boonActions'), accept=$('boonAcceptBtn');
  if(actions) actions.hidden=true;
  if(accept) accept.onclick=()=>{ if(selectedBoonIndex>=0) chooseBoon(selectedBoonIndex); };
  boonChoices.forEach((b,i)=>{
    const cur=(state.runBoons?.[b.id]||0);
    const btn=document.createElement('button');
    btn.type='button';btn.className='boon-card';btn.dataset.rarity=b.rarity;
    btn.setAttribute('aria-pressed','false');
    btn.innerHTML=`<span class="boon-icon"><img src="ui/lobby-assets/boon-icons/${b.id}.webp?v=1" alt="" draggable="false"></span><div class="boon-body"><small>${b.rarity} · Key ${i+1}</small><strong>${b.name}</strong><span>${b.desc}</span><em>Rank ${cur+1} / ${b.max}</em></div>`;
    btn.onclick=()=>selectBoon(i);
    host.append(btn);
  });
  $('boonSub').textContent=`Wave ${state.wave} cleared — select 1 boon, then press Accept`;
  $('boonOverlay').classList.remove('hidden');
  AudioSys.boon();
  host.firstChild?.focus();
}
function chooseBoon(index){
  const b=boonChoices[index];
  if(!state.boonOpen||!b)return;
  const next=Boons.pick(state.runBoons,b.id);
  if(next)state.runBoons=next;
  if(b.id==='iron'){player.maxHp+=25;player.hp=Math.min(player.maxHp,player.hp+25);}
  if(b.id==='flask'){player.maxPotions+=1;player.potions=player.maxPotions;player.hp=player.maxHp;}
  state.boonOpen=false;boonChoices=[];selectedBoonIndex=-1;
  const actions=$('boonActions'); if(actions) actions.hidden=true;
  $('boonOverlay').classList.add('hidden');
  window.DailyRewards?.record('boons',1);
  addFloater(player.x,3.2,player.z,b.name+'!','#ffe08a',22);
  burst(player.x,1.6,player.z,0xffd068,18,7);
  AudioSys.levelUp();
  state.nextWaveIn=1.1;
}
document.addEventListener('keydown', event => {
  if (state.boonOpen) {
    if (['1','2','3'].includes(event.key) && !event.repeat) selectBoon(Number(event.key)-1);
    else if (event.key === 'Enter' && !event.repeat && selectedBoonIndex >= 0) { event.preventDefault(); chooseBoon(selectedBoonIndex); }
    return;
  }
  if (journal.open) return;
  if (event.code==='KeyM' && !event.repeat)Atlas.open();
  if (event.code==='KeyB' && !event.repeat)guard();
  if (event.code==='KeyU' && !event.repeat)Lodge.ultimate();
  if (event.key === 'Escape') {
    if (state.shop) closeShop();
    else if (state.screen === 'play') pauseGame();
    else if (state.screen === 'paused') resumeGame();
  } else if (event.key === 'e' || event.key === 'E' || (event.key === 'Enter' && !state.shop)) {
    if (!event.repeat && interact()) event.preventDefault();
  } else if (event.key >= '1' && event.key <= '5') {
    const id = abilityByKey[event.key];
    if (id && id === getLoadout().id) tryAbility(id);
  }
});
Object.assign(window.__dk3, { pauseGame, resumeGame, showPauseOptions, openBoonPicker, chooseBoon, dismissTip, openSkillsFromEnd: () => { resumeAfterJournal = false; Lodge.skills(); } });
AudioSys.music('menu');
