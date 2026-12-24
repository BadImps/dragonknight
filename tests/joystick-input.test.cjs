const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../3d/game.js'), 'utf8');
const start = source.indexOf('/* ---------------- Input: touch and desktop pointer drag');
const end = source.indexOf('function tryAttack()', start);
assert.ok(start !== -1 && end > start);

function inputHarness() {
  const canvasEvents = {};
  const elements = {};
  for (const id of ['joyBase', 'joyNub', 'btnAttack', 'btnDash', 'btnPotion', 'btnAbility', 'btnInteract']) {
    elements[id] = {
      style: { removeProperty(property) { delete this[property]; } },
      getBoundingClientRect: () => ({ left: 280, top: 500, width: 50, height: 50 }),
    };
  }
  const capture = [];
  const canvas = {
    addEventListener: (type, handler) => { canvasEvents[type] = handler; },
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    setPointerCapture: id => capture.push(id),
  };
  const context = {
    renderer: { domElement: canvas },
    document: { getElementById: id => elements[id], addEventListener() {} },
    window: { innerWidth: 390 },
    state: { screen: 'play' },
    interior: { prompt: '' },
    AudioSys: { unlock() {} },
    aimCharge() {}, releaseCharge() {},
  };
  vm.runInNewContext(source.slice(start, end) + '\nthis.readMovement = moveInput;', context);
  const send = (type, x, y, pointerType = 'mouse') => {
    assert.ok(canvasEvents[type], `canvas listens for ${type}`);
    canvasEvents[type]({
      clientX: x, clientY: y, pointerId: 4, pointerType, button: 0,
      preventDefault() {},
    });
  };
  return { send, context, elements, capture, canvasEvents };
}

test('mouse drag on the visible joystick moves, clamps, and resets when released', () => {
  const { send, context, elements, capture } = inputHarness();
  send('pointerdown', 82, 580);
  send('pointermove', 220, 580);
  assert.equal(context.readMovement().x, 1);
  assert.equal(context.readMovement().active, true);
  assert.deepEqual(capture, [4]);
  assert.equal(elements.joyNub.style.left, '144px');
  send('pointerup', 220, 580);
  assert.equal(context.readMovement().active, false);
  assert.equal(elements.joyBase.style.left, undefined);
});

test('right-side movement mirrors the active zone, not movement direction', () => {
  const { send, context, canvasEvents } = inputHarness();
  context.window.TouchLayout = {moveRight:true};
  send('pointerdown', 82, 580);
  send('pointermove', 125, 580);
  assert.equal(context.readMovement().active, false);
  send('pointerdown', 310, 580);
  send('pointermove', 248, 580);
  assert.equal(context.readMovement().x, -1);
  send('pointerup', 248, 580);
  const touch = x => ({ preventDefault() {}, changedTouches: [{identifier:1,clientX:x,clientY:580}] });
  canvasEvents.touchstart(touch(310));
  canvasEvents.touchmove(touch(372));
  assert.equal(context.readMovement().x, 1);
});

test('touch input remains on its original touch path without double-handling pointer events', () => {
  const { send, canvasEvents, context } = inputHarness();
  send('pointerdown', 82, 580, 'touch');
  assert.equal(context.readMovement().active, false);
  const event = (x, y) => ({ preventDefault() {}, changedTouches: [{
    identifier: 1, clientX: x, clientY: y,
  }] });
  canvasEvents.touchstart(event(82, 580));
  canvasEvents.touchmove(event(82, 530));
  assert.equal(context.readMovement().z, -50 / 62);
  canvasEvents.touchend(event(82, 530));
  assert.equal(context.readMovement().active, false);
});

test('touchSensitivity scales joystick movement speed and clamps magnitude to 1', () => {
  const { canvasEvents, context } = inputHarness();
  context.GamePreferences = { read: () => ({ touchSensitivity: 2.0 }) };
  const ev = y => ({ preventDefault() {}, changedTouches: [{ identifier: 2, clientX: 82, clientY: y }] });
  canvasEvents.touchstart(ev(580));
  canvasEvents.touchmove(ev(564.5)); // 15.5px = 0.25 * JOY_R -> * 2.0 = 0.5
  assert.equal(context.readMovement().z, -0.5);
  canvasEvents.touchmove(ev(520)); // 60px -> * 2.0 > 1 -> clamped to -1
  assert.equal(context.readMovement().z, -1);
  canvasEvents.touchend(ev(520));
});
