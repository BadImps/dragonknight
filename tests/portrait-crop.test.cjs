'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('portrait crop supports wheel, pinch, drag, slider and keyboard zoom and pan', () => {
  const js = read('3d/ui/lobby-home.js');
  assert.match(js, /addEventListener\('wheel',event=>\{[\s\S]*?zoomAt\(/);
  assert.match(js, /pointers\.size===2[\s\S]*?pinch=\{/);
  assert.match(js, /canvas\.setPointerCapture\(event\.pointerId\)/);
  assert.match(js, /const clampPan=\(\)=>\{/);
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) assert.ok(js.includes(`event.key==='${key}'`), key);
  assert.match(js, /zoom\.oninput=\(\)=>zoomAt\(Number\(zoom\.value\)\)/);
  assert.match(js, /canvas\.toDataURL\('image\/jpeg',\.82\)/);
  assert.match(js, /overlay\.setAttribute\('aria-modal','true'\)/);
  assert.match(js, /canvas\.tabIndex=0/);
});

test('the portrait tile edits the current portrait and can swap the image', () => {
  const js = read('3d/ui/lobby-home.js');
  assert.match(js, /editPortrait\.setAttribute\('aria-label','Edit or add portrait'\)/);
  assert.match(js, /if\(hero\.avatar\?\.startsWith\('data:image\/'\)\)openPortraitCrop\(hero\.avatar\);else file\.click\(\)/);
  assert.doesNotMatch(js, /avatar-upload/);
  assert.match(js, /swap\.textContent='Choose another'/);
  assert.match(js, /overlay\.remove\(\);openPortraitCrop\(String\(reader\.result\)\)/);
  for (const name of ['Wolf', 'Dragon', 'Stag', 'Bat', 'Crab', 'Scorpion', 'Golem', 'Phoenix', 'Storm', 'Boar']) {
    assert.match(js, new RegExp("\\['" + name + "','" + name.toLowerCase() + "'\\]"), name);
    assert.ok(fs.existsSync(path.join(__dirname, '..', '3d', 'portraits', name.toLowerCase() + '.webp')), name + '.webp');
  }
  for (const name of ['Knight', 'Reaver', 'Rogue', 'Archer', 'Mage']) {
    assert.match(js, new RegExp("\\['" + name + " crest','classes/" + name.toLowerCase() + "'\\]"), name + ' crest');
    assert.ok(fs.existsSync(path.join(__dirname, '..', '3d', 'portraits', 'classes', name.toLowerCase() + '.webp')), name + ' crest.webp');
  }
});

test('the crop overlay and biography panel fit short landscape screens', () => {
  const lobby = read('3d/ui/lobby.css');
  assert.match(lobby, /\.home-dialog \.portrait-crop-overlay\{position:fixed;inset:0;/);
  assert.match(lobby, /@media \(orientation:landscape\) and \(max-height:520px\)\{[\s\S]*?\.portrait-crop-canvas\{[^}]*calc\(100dvh - 44px\)/);
  const panels = read('3d/ui/panels.css');
  assert.match(panels, /@media\(orientation:landscape\) and \(max-height:520px\)\{[\s\S]*?\.hero-bio\{grid-area:1\/1;display:flex/);
  assert.match(panels, /@media\(orientation:landscape\) and \(max-height:520px\)\{[\s\S]*?\.home-dialog\[open\]:has\(\.hero-bio\) \.home-body\{[^}]*grid-template-rows:auto auto minmax\(0,1fr\)/);
  const online = read('3d/net/online.js');
  assert.match(online, /function portraitFor\(player\)/);
  assert.match(online, /face\.src=portraitFor\(p\)/);
});
