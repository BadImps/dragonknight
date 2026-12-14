'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { createGameServer } = require('../index.js');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}
function inbox(ws) {
  const queue = [];
  ws.on('message', raw => queue.push(JSON.parse(String(raw))));
  return queue;
}
async function waitFor(queue, predicate, ms = 5000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const index = queue.findIndex(predicate);
    if (index >= 0) return queue.splice(index, 1)[0];
    await sleep(25);
  }
  throw new Error('timed out; received: ' + JSON.stringify(queue));
}

test('two players join, start a run and share authoritative snapshots', async t => {
  const server = createGameServer();
  const port = await server.listen(0);
  t.after(() => server.close());
  const url = `ws://127.0.0.1:${port}/ws`;
  const host = await connect(url);
  const guest = await connect(url);
  t.after(() => { host.close(); guest.close(); });
  const hostInbox = inbox(host);
  const guestInbox = inbox(guest);

  host.send(JSON.stringify({ t: 'join', room: 'test', name: 'Host' }));
  const joined = await waitFor(hostInbox, message => message.t === 'joined');
  assert.equal(joined.room, 'TEST');
  assert.equal(joined.hostId, joined.id);

  guest.send(JSON.stringify({ t: 'join', room: 'TEST', name: 'Guest' }));
  await waitFor(guestInbox, message => message.t === 'joined');
  const lobby = await waitFor(hostInbox, message => message.t === 'lobby' && message.players.length === 2);
  assert.equal(lobby.hostId, joined.id);
  assert.deepEqual(lobby.players.map(player => player.name).sort(), ['Guest', 'Host']);

  host.send(JSON.stringify({ t: 'configure', mapId: 'forge', difficulty: 'Hard', mode: 'coop' }));
  const configured = await waitFor(hostInbox, message =>
    message.t === 'lobby' && message.mapId === 'forge' && message.difficulty === 'Hard');
  assert.equal(configured.mapId, 'forge');
  guest.send(JSON.stringify({ t: 'configure', mapId: 'winterfell', difficulty: 'Easy' }));
  await sleep(200);
  assert.ok(!guestInbox.some(message => message.t === 'lobby' && message.mapId === 'winterfell'),
    'only the host can change match settings');

  host.send(JSON.stringify({ t: 'start' }));
  const started = await waitFor(guestInbox, message => message.t === 'started');
  assert.ok(started.seed > 0);
  assert.equal(started.mapId, 'forge');
  assert.equal(started.difficulty, 'Hard');
  assert.equal(started.tickRate, 20);

  host.send(JSON.stringify({ t: 'input', seq: 1, moveX: 1, moveZ: 0, attack: false }));
  const snapshot = await waitFor(guestInbox, message =>
    message.t === 'snap' && message.players.length === 2
    && message.players.some(player => player.id === joined.id && player.x > 1));
  assert.equal(snapshot.mapId, 'forge');
  assert.ok(snapshot.wave >= 1);
  assert.ok(Array.isArray(snapshot.enemies));

  guest.close();
  const left = await waitFor(hostInbox, message => message.t === 'left');
  assert.ok(left.id);
  host.close();
});

test('invalid messages are rejected and empty rooms are removed', async t => {
  const server = createGameServer();
  const port = await server.listen(0);
  t.after(() => server.close());
  const socket = await connect(`ws://127.0.0.1:${port}/ws`);
  const messages = inbox(socket);

  socket.send('not json');
  const error = await waitFor(messages, message => message.t === 'error');
  assert.equal(error.message, 'Invalid message');

  socket.send(JSON.stringify({ t: 'join', name: 'Solo' }));
  const joined = await waitFor(messages, message => message.t === 'joined');
  assert.match(joined.room, /^[A-Z0-9]{4}$/);
  assert.equal(server.rooms.size, 1);

  socket.close();
  const deadline = Date.now() + 3000;
  while (server.rooms.size && Date.now() < deadline) await sleep(25);
  assert.equal(server.rooms.size, 0);
});
