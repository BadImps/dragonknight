'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('the online client exposes a hub mode with chat', () => {
  const html = read('3d/online.html');
  for (const token of ['id="modeSelect"', 'value="hub"', 'id="chat"', 'id="chatLog"',
    'id="chatForm"', 'id="chatInput"', 'id="hubLeave"']) {
    assert.ok(html.includes(token), 'online page includes ' + token);
  }
  const js = read('3d/net/online.js');
  assert.match(js, /matchMode = message\.mode === 'hub' \? 'hub' : 'coop'/);
  assert.match(js, /client\.chat\(text,partyChat\)/);
  assert.match(js, /'Hometown · ' \+ state\.players\.length/);
  assert.match(js, /ui\.chat\.classList\.remove\('hidden'\);\s*ui\.chat\.classList\.add\('collapsed'\)/);
  const net = read('3d/net/coop-client.js');
  assert.match(net, /t: 'chat', text,party/);
  assert.match(net, /client\.configure = \(mapId, difficulty, mode\)/);
});

test('the server keeps the hub open and caps it above the co-op room', () => {
  const server = read('server/index.js');
  assert.match(server, /const MAX_HUB_PLAYERS = 12/);
  assert.match(server, /if \(this\.started && !hub\) return 'Match already started'/);
  assert.match(server, /t: 'started', appearances: .*mode: this\.mode/);
  assert.match(server, /late: true/);
  assert.match(server, /chat\(client, message\)/);
});
