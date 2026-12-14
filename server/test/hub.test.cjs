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

test('the hub stays open for late arrivals and relays chat', async t => {
  const server = createGameServer();
  const port = await server.listen(0);
  const url = `ws://127.0.0.1:${port}/ws`;
  const host = createClient({ WebSocket });
  const guest = createClient({ WebSocket });
  const late = createClient({ WebSocket });
  t.after(async () => {
    host.close(); guest.close(); late.close();
    await server.close();
  });

  await host.connect(url);
  const hostJoined = next(host, 'joined');
  host.join({ name: 'Host' });
  const joined = await hostJoined;

  await guest.connect(url);
  const guestJoined = next(guest, 'joined');
  guest.join({ room: joined.room, name: 'Guest' });
  await guestJoined;

  const hubLobby = next(host, 'lobby', message => message.mode === 'hub');
  host.configure('highland', 'Normal', 'hub');
  await hubLobby;

  const started = next(guest, 'started');
  host.start();
  const launch = await started;
  assert.equal(launch.mode, 'hub');

  const firstSnap = await next(guest, 'snap', message => message.players.length === 2);
  assert.equal(firstSnap.wave, 0, 'the hub does not start waves');
  assert.deepEqual(firstSnap.enemies, [], 'the hub spawns no enemies');

  await late.connect(url);
  const lateStarted = next(late, 'started', message => message.late === true);
  late.join({ room: joined.room, name: 'Late' });
  const lateLaunch = await lateStarted;
  assert.equal(lateLaunch.mode, 'hub');
  const threeSnap = await next(late, 'snap', message => message.players.length === 3);
  assert.equal(threeSnap.players.length, 3);

  const chat = next(late, 'chat', message => message.text === 'hello hub');
  guest.chat('hello hub');
  const message = await chat;
  assert.equal(message.name, 'Guest');
});
