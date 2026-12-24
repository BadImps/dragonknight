'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const src = fs.readFileSync(__dirname + '/../3d/game.js', 'utf8').replace(/\r\n/g, '\n');

test('staggered non-boss enemies never call a missing AnimationMixer', () => {
  const start = src.indexOf('if(e.staggered>0){');
  assert.ok(start > 0, 'stagger branch exists');
  const end = src.indexOf('continue;', start);
  const branch = src.slice(start, end);
  // Regional and procedural creatures expose update() and have no mixer.
  assert.match(branch, /if \(e\.char\.update\) e\.char\.update\(/);
  assert.match(branch, /else if \(e\.char\.mixer\)/);
  assert.doesNotMatch(branch.replace(/else if \(e\.char\.mixer\)[\s\S]*/, ''), /e\.char\.mixer\.update/);
});

test('regional and creature characters really have no mixer (why the guard matters)', () => {
  const creatures = fs.readFileSync(__dirname + '/../3d/creatures.js', 'utf8');
  assert.match(creatures, /mixer: null/);
  const regional = fs.readFileSync(__dirname + '/../3d/regional.js', 'utf8');
  assert.match(regional, /return \{wrap,root,actions:\{\}/);
});

test('a simulation error cannot freeze rendering', () => {
  assert.match(src, /try \{ update\(simDt\); \}\s*catch \(error\)/);
});
