'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../3d/ui/lobby-effects.js'), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));

function load(soundOn) {
  let autoResume = false;
  const contexts = [], oscillators = [], listeners = {};
  class FakeAudioContext {
    constructor() {
      this.state = 'suspended';
      this.currentTime = 0;
      this.destination = {};
      this.handlers = [];
      contexts.push(this);
    }
    addEventListener(type, handler) { if (type === 'statechange') this.handlers.push(handler); }
    resume() {
      if (autoResume) {
        this.state = 'running';
        for (const handler of this.handlers) handler();
        return Promise.resolve();
      }
      return new Promise(resolve => { this.resolveResume = () => { this.state = 'running'; resolve(); }; });
    }
    createOscillator() {
      const osc = { frequency: { value: 0 }, connect(gain) { return gain; }, start(time) { osc.started = time; }, stop(time) { osc.stopped = time; } };
      oscillators.push(osc);
      return osc;
    }
    createGain() {
      const gain = { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect(dest) { return dest; } };
      return gain;
    }
  }
  const noop = () => {};
  const gradient = () => ({ addColorStop: noop });
  const ctx2d = () => new Proxy({ canvas: { width: 800, height: 600 } }, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return gradient;
      if (prop === 'measureText') return () => ({ width: 10 });
      return noop;
    },
    set(target, prop, value) { target[prop] = value; return true; },
  });
  const fx = ctx2d(), gate = ctx2d();
  const digits = { textContent: '' }, small = { textContent: '' };
  const layout = {
    dataset: {},
    querySelector(selector) {
      if (selector === '.lobby-fx') return { getContext: () => fx };
      if (selector === '.lobby-counter') return { hidden: false, querySelector: tag => tag === 'strong' ? digits : small };
      return null;
    },
    querySelectorAll() { return []; },
  };
  class Mesh {
    constructor() {
      this.scale = { set: noop };
      this.quaternion = { copy: noop };
      this.position = { copy() { return this; }, multiplyScalar() { return this; } };
      this.material = {};
    }
  }
  const context = {
    console,
    window: { AudioContext: FakeAudioContext },
    document: {
      addEventListener(type, handler) { (listeners[type] ||= []).push(handler); },
      removeEventListener() {},
      createElement() { return { getContext: () => gate, width: 0, height: 0 }; },
    },
    GamePreferences: { read: () => ({ sound: soundOn }) },
    THREE: {
      CanvasTexture: class { constructor() { this.needsUpdate = false; } dispose() {} },
      PlaneGeometry: class { dispose() {} },
      MeshBasicMaterial: class { dispose() {} },
      Mesh,
      sRGBEncoding: 0,
      LinearFilter: 0,
      Vector3: class {}, Quaternion: class {}, Euler: class {},
      LoopRepeat: 0,
    },
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(source, context);
  const effects = context.window.LobbyEffects.create(
    layout,
    { add: noop, remove: noop },
    { quaternion: {}, position: { copy() { return this; }, multiplyScalar() { return this; } } },
    new Map(),
    () => 1000,
    true,
  );
  return {
    effects, contexts, oscillators, listeners,
    enableAutoResume() { autoResume = true; },
    resolveResume() { for (const ac of contexts) ac.resolveResume?.(); },
  };
}

test('solo countdown chimes queue until the unlocked audio context is running', async () => {
  const { effects, contexts, oscillators, listeners, resolveResume } = load(true);
  for (const type of ['pointerdown', 'keydown', 'touchstart']) assert.ok(listeners[type]?.length, 'listens for ' + type);
  effects.resize(800, 600);
  effects.update([], { mode: 'solo', town: false, countdown: { endsAt: 4000 } });
  effects.begin();
  assert.equal(contexts.length, 1, 'audio context is created for the countdown');
  assert.equal(oscillators.length, 0, 'nothing plays before resume resolves');
  resolveResume();
  await tick();
  assert.ok(oscillators.length > 0, 'queued countdown notes play after resume');
  assert.ok(oscillators.every(osc => Number.isFinite(osc.started) && Number.isFinite(osc.stopped)));

  // A context suspended by backgrounding resumes from the next countdown or tap.
  effects.update([], { mode: 'solo', town: false, countdown: null });
  effects.update([], { mode: 'solo', town: false, countdown: { endsAt: 12000 } });
  contexts[0].state = 'suspended';
  const before = oscillators.length;
  effects.begin();
  assert.equal(oscillators.length, before, 'suspended context waits for resume');
  resolveResume();
  await tick();
  assert.ok(oscillators.length > before, 'audio recovers after the context is suspended');
});

test('countdown chimes respect the saved sound preference', async () => {
  const { effects, contexts, oscillators } = load(false);
  effects.resize(800, 600);
  effects.update([], { mode: 'solo', town: false, countdown: { endsAt: 4000 } });
  effects.begin();
  await tick();
  assert.equal(contexts.length, 0);
  assert.equal(oscillators.length, 0);
});
