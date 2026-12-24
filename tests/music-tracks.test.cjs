'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const MUSIC_DIR = path.join(ROOT, '3d', 'audio', 'music');
const GAME_JS_PATH = path.join(ROOT, '3d', 'game.js');
const SOURCES_MD_PATH = path.join(MUSIC_DIR, 'SOURCES.md');

const REQUIRED_TRACKS = [
  'menu-open.ogg',
  'menu-return-1.ogg',
  'menu-return-2.ogg',
  'town.ogg',
  'dragon.ogg',
  'highland.ogg',
  'forge.ogg',
  'desert.ogg',
  'stormwall.ogg',
  'winterfell.ogg',
  'castleville.ogg',
];

const REMOVED_OLD_TRACKS = [
  'battle.mp3',
  'boss.ogg',
  'menu.ogg',
  'menu-2.ogg',
  'menu-3.ogg',
  'menu-4.ogg',
  'winter.ogg',
];

const MAP_IDS = ['highland', 'forge', 'desert', 'stormwall', 'winterfell', 'castleville'];
const gameSource = fs.readFileSync(GAME_JS_PATH, 'utf8');

function extractAudioSys(src) {
  const start = src.indexOf('const AudioSys = (() => {');
  assert.ok(start >= 0, 'AudioSys block exists in 3d/game.js');
  const end = src.indexOf('})();', start);
  assert.ok(end > start, 'AudioSys IIFE closes cleanly');
  return src.slice(start, end + 5);
}

const audioSysSource = extractAudioSys(gameSource);
const flush = () => new Promise(resolve => setImmediate(resolve));

function createAudioHarness({ music = true, musicVolume = 0.4, soundVolume = 1, enableWebAudio = false } = {}) {
  const audioInstances = [];
  const bufferSources = [];
  const gains = [];
  const listeners = new Map();
  let prefState = { music, musicVolume, soundVolume };

  class FakeAudio {
    constructor(src) {
      this.src = src;
      this.loop = false;
      this.volume = 1;
      this.currentTime = 0;
      this.paused = true;
      this.onended = null;
      this.playCalls = 0;
      this.pauseCalls = 0;
      audioInstances.push(this);
    }
    play() {
      this.playCalls++;
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.pauseCalls++;
      this.paused = true;
    }
    triggerEnded() {
      this.paused = true;
      if (typeof this.onended === 'function') this.onended();
    }
  }

  class FakeAudioContext {
    constructor() {
      this.state = 'running';
      this.currentTime = 0;
      this.destination = { id: 'dest' };
      this.sampleRate = 44100;
    }
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
    decodeAudioData(data, resolve) {
      resolve({ duration: 120, byteLength: data.byteLength });
    }
    createGain() {
      const gain = {
        gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connected: false,
        disconnected: false,
        connect(dest) { this.connected = true; return dest; },
        disconnect() { this.disconnected = true; },
      };
      gains.push(gain);
      return gain;
    }
    createBufferSource() {
      const source = {
        buffer: null,
        loop: false,
        onended: null,
        started: false,
        startOffset: null,
        stopped: false,
        disconnected: false,
        connect(dest) { return dest; },
        disconnect() { this.disconnected = true; },
        start(_when, offset = 0) { this.started = true; this.startOffset = offset; },
        stop() {
          if (this.stopped) return;
          this.stopped = true;
          if (typeof this.onended === 'function') this.onended();
        },
        triggerEnded() {
          this.stopped = true;
          if (typeof this.onended === 'function') this.onended();
        },
      };
      bufferSources.push(source);
      return source;
    }
  }

  const context = {
    Audio: FakeAudio,
    GamePreferences: { read: () => ({ ...prefState }) },
    fetch: async () => ({ ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(16) }),
    document: {
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn);
      },
    },
    window: enableWebAudio ? { AudioContext: FakeAudioContext } : {},
    Map,
    Math,
    Promise,
    Error,
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(`${audioSysSource}\nglobalThis.__AudioSys = AudioSys;`, context);

  return {
    AudioSys: context.__AudioSys,
    audioInstances,
    bufferSources,
    gains,
    setPrefs(next) { prefState = { ...prefState, ...next }; },
  };
}

test('all 11 replacement .ogg tracks exist, start with OggS, and all old tracks are removed', () => {
  const entries = fs.readdirSync(MUSIC_DIR);
  for (const oldFile of REMOVED_OLD_TRACKS) {
    assert.ok(!entries.includes(oldFile), `old track ${oldFile} must be removed`);
  }
  const header = Buffer.alloc(4);
  for (const file of REQUIRED_TRACKS) {
    const full = path.join(MUSIC_DIR, file);
    assert.ok(fs.existsSync(full), `required track ${file} exists`);
    const stat = fs.statSync(full);
    assert.ok(stat.size > 100_000, `${file} must be a non-empty audio file (${stat.size} bytes)`);
    const fd = fs.openSync(full, 'r');
    try {
      fs.readSync(fd, header, 0, 4, 0);
    } finally {
      fs.closeSync(fd);
    }
    assert.equal(header.toString('ascii'), 'OggS', `${file} starts with OggS magic bytes`);
  }
  const oggFiles = entries.filter(name => /\.(ogg|mp3|wav|m4a)$/i.test(name)).sort();
  assert.deepEqual(oggFiles, [...REQUIRED_TRACKS].sort(), 'music folder contains exactly the 11 replacement tracks');
});

test('3d/audio/music/SOURCES.md documents all 11 tracks with credits and licenses', () => {
  assert.ok(fs.existsSync(SOURCES_MD_PATH), 'SOURCES.md exists');
  const md = fs.readFileSync(SOURCES_MD_PATH, 'utf8');
  for (const file of REQUIRED_TRACKS) {
    assert.ok(md.includes(file), `SOURCES.md lists ${file}`);
  }
  assert.match(md, /CC0|CC-BY/i, 'SOURCES.md includes open license credits');
  assert.match(md, /https?:\/\//, 'SOURCES.md includes source URLs');
});

test('AudioSys plays menu-open.ogg on initial opening and rotates menu-return-1/2 on end and on return', () => {
  const { AudioSys, audioInstances } = createAudioHarness({ enableWebAudio: false });

  // 1. Very first main menu opening plays menu-open.ogg (non-looping)
  AudioSys.music('menu');
  assert.equal(AudioSys.current.src, 'audio/music/menu-open.ogg');
  assert.equal(AudioSys.current.loop, false);
  assert.equal(audioInstances.length, 1);

  // Calling music('menu') again while already in menu (e.g., bootMenu right after load) does not skip/restart
  AudioSys.music('menu');
  assert.equal(AudioSys.current.src, 'audio/music/menu-open.ogg');
  assert.equal(audioInstances.length, 1);

  // 2. When menu-open.ogg finishes naturally, it transitions to menu-return-1.ogg, then menu-return-2.ogg, then loops back
  audioInstances.at(-1).triggerEnded();
  assert.equal(AudioSys.current.src, 'audio/music/menu-return-1.ogg');
  assert.equal(AudioSys.current.loop, false);

  audioInstances.at(-1).triggerEnded();
  assert.equal(AudioSys.current.src, 'audio/music/menu-return-2.ogg');
  assert.equal(AudioSys.current.loop, false);

  audioInstances.at(-1).triggerEnded();
  assert.equal(AudioSys.current.src, 'audio/music/menu-return-1.ogg');

  // 3. Entering gameplay stops menu track cleanly and switches to battlefield map track (looping)
  const prevMenuEl = audioInstances.at(-1);
  AudioSys.music('forge');
  assert.equal(prevMenuEl.paused, true);
  assert.equal(prevMenuEl.onended, null, 'stopped menu track detaches onended handler');
  assert.equal(AudioSys.current.src, 'audio/music/forge.ogg');
  assert.equal(AudioSys.current.loop, true);

  // 4. Returning to main menu alternates to the OTHER return track (menu-return-2.ogg), never menu-open.ogg
  AudioSys.music('menu');
  assert.equal(AudioSys.current.src, 'audio/music/menu-return-2.ogg');
  // Duplicate call from returnMenuBtn -> returnToMenu() + bootMenu() stays on menu-return-2.ogg
  AudioSys.music('menu');
  assert.equal(AudioSys.current.src, 'audio/music/menu-return-2.ogg');

  // 5. Visiting town and returning to menu alternates again to menu-return-1.ogg
  AudioSys.music('town');
  assert.equal(AudioSys.current.src, 'audio/music/town.ogg');
  assert.equal(AudioSys.current.loop, true);
  AudioSys.music('menu');
  assert.equal(AudioSys.current.src, 'audio/music/menu-return-1.ogg');
});

test('AudioSys WebAudio buffer mode rotates menu tracks on end without overlapping or stale triggers', async () => {
  const { AudioSys, audioInstances, bufferSources } = createAudioHarness({ enableWebAudio: true, musicVolume: 0.55 });
  AudioSys.unlock();

  AudioSys.music('menu');
  await flush();
  assert.equal(AudioSys.current.mode, 'buffer');
  assert.equal(AudioSys.current.src, 'audio/music/menu-open.ogg');
  assert.equal(AudioSys.current.loop, false);
  assert.equal(AudioSys.current.volume, 0.55);
  assert.equal(bufferSources.length, 1);
  assert.equal(audioInstances.at(-1).paused, true, 'element fallback paused once buffer playback takes over');

  // Natural completion in WebAudio buffer mode transitions to menu-return-1.ogg -> menu-return-2.ogg -> menu-return-1.ogg
  bufferSources.at(-1).triggerEnded();
  await flush();
  assert.equal(AudioSys.current.mode, 'buffer');
  assert.equal(AudioSys.current.src, 'audio/music/menu-return-1.ogg');

  bufferSources.at(-1).triggerEnded();
  await flush();
  assert.equal(AudioSys.current.src, 'audio/music/menu-return-2.ogg');

  // Switching to dragon phase stops the buffer cleanly without triggering a spurious menu rotation
  const activeMenuSource = bufferSources.at(-1);
  AudioSys.music('dragon');
  await flush();
  assert.equal(activeMenuSource.stopped, true);
  assert.equal(activeMenuSource.onended, null);
  assert.equal(AudioSys.current.src, 'audio/music/dragon.ogg');
  assert.equal(AudioSys.current.loop, true);
  assert.equal(bufferSources.at(-1).loop, true);

  // Volume slider updates WebAudio gain live
  AudioSys.setMusicVolume(0.25);
  assert.equal(AudioSys.current.volume, 0.25);
});

test('AudioSys maps all 6 battlefields, town, and dragon phase to dedicated .ogg tracks', () => {
  const { AudioSys } = createAudioHarness({ enableWebAudio: false });
  for (const mapId of MAP_IDS) {
    AudioSys.music(mapId);
    assert.equal(AudioSys.current.src, `audio/music/${mapId}.ogg`);
    assert.equal(AudioSys.current.loop, true);
  }
  AudioSys.music('town');
  assert.equal(AudioSys.current.src, 'audio/music/town.ogg');
  assert.equal(AudioSys.current.loop, true);

  AudioSys.music('dragon');
  assert.equal(AudioSys.current.src, 'audio/music/dragon.ogg');
  assert.equal(AudioSys.current.loop, true);

  // Verify game.js call sites route directly to selectedMap, town, and dragon without legacy track keys
  assert.match(gameSource, /function spawnDragon[\s\S]{0,80}AudioSys\.music\('dragon'\)/);
  assert.match(gameSource, /function waveCleared[\s\S]{0,400}AudioSys\.music\(selectedMap\)/);
  assert.match(gameSource, /AudioSys\.music\(state\.town \? 'town' : selectedMap\)/);
  assert.doesNotMatch(gameSource, /audio\/music\/(battle\.mp3|boss\.ogg|winter\.ogg|menu-2\.ogg)/);
});
