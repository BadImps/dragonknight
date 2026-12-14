'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { createGameServer } = require('../index.js');
const { createClient } = require('../../3d/net/coop-client.js');

function next(client, type, predicate = () => true, ms = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      client.off(type, handler);
      reject(new Error('timed out waiting for ' + type));
    }, ms);
    const handler = message => {
      if (!predicate(message)) return;
      clearTimeout(timer);
      client.off(type, handler);
      resolve(message);
    };
    client.on(type, handler);
  });
}

test('client joins a room, starts a match and receives interpolatable snapshots', async t => {
  const server = createGameServer();
  const port = await server.listen(0);
  const url = `ws://127.0.0.1:${port}/ws`;
  const host = createClient({ WebSocket });
  const guest = createClient({ WebSocket });
  t.after(async () => {
    host.close();
    guest.close();
    await server.close();
  });

  await host.connect(url);
  const hostJoined = next(host, 'joined');
  host.join({ name: 'Host' });
  const joined = await hostJoined;
  assert.match(joined.room, /^[A-Z0-9]{4}$/);
  assert.equal(host.id, joined.id);

  await guest.connect(url);
  const lobbyTwo = next(host, 'lobby', message => message.players.length === 2);
  const guestJoined = next(guest, 'joined');
  guest.join({ room: joined.room, name: 'Guest' });
  await guestJoined;
  await lobbyTwo;
  assert.equal(host.isHost(), true);
  assert.equal(guest.isHost(), false);

  const started = next(guest, 'started');
  host.configure('highland', 'Normal', 'coop');
  host.start();
  const launch = await started;
  assert.ok(launch.seed > 0);
  assert.equal(guest.mapId, 'highland');
  assert.equal(guest.started, true);

  host.sendInput({ seq: 1, moveX: 1, moveZ: 0, attack: false });
  const moved = await next(guest, 'snap', message =>
    message.players.some(player => player.id === host.id && player.x > 1));
  assert.ok(moved.enemies.length >= 0);

  guest.close();
  const left = await next(host, 'left');
  assert.equal(left.id, guest.id);
});
