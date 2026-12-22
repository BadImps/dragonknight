'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { createGameServer } = require('../index.js');
const { createClient } = require('../../3d/net/coop-client.js');

const JPEG = 'data:image/jpeg;base64,';
const avatarOf = (length, char = 'A') => JPEG + char.repeat(length - JPEG.length);
const waitUntil = async (predicate, ms = 5000) => {
  const until = Date.now() + ms;
  while (!predicate()) {
    if (Date.now() > until) throw new Error('timed out waiting for server state');
    await new Promise(resolve => setTimeout(resolve, 15));
  }
};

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

async function setup(t, count) {
  const server = createGameServer();
  const port = await server.listen(0, '127.0.0.1');
  const clients = Array.from({ length: count }, () => createClient({ WebSocket }));
  t.after(async () => {
    for (const client of clients) client.close();
    await server.close();
  });
  await Promise.all(clients.map(c => c.connect(`ws://127.0.0.1:${port}/ws`)));
  return { clients, server };
}

test('the node hub relays chunked custom portraits and party faces', async t => {
  const { clients: [host, guest], server } = await setup(t, 2);
  const hostJoined = next(host, 'joined');
  host.join({ name: 'Host', loadout: 'auric' });
  const joined = await hostJoined;
  host.start();
  await next(host, 'started');

  const guestStarted = next(guest, 'started');
  guest.join({ room: joined.room, name: 'Guest', loadout: 'sentinel' });
  await guestStarted;

  const profile = avatarOf(6000, 'G');
  const appearance = next(host, 'appearance', m => m.players.some(p => p.id === guest.id && p.avatar === profile));
  assert.equal(guest.avatar(profile), true);
  await appearance;
  const member = server.rooms.get(joined.room).clients.get(guest.id);
  assert.equal(member.avatar, profile, 'custom thumbnail is stored after full reassembly');

  // Malformed or incomplete frames leave the previous portrait untouched.
  guest.ws.send(JSON.stringify({ t: 'avatar', index: 0, total: 4, data: 'x' }));
  guest.ws.send(JSON.stringify({ t: 'avatar', index: 2, total: 2, data: 'x' }));
  guest.ws.send(JSON.stringify({ t: 'avatar', index: 1, total: 2, data: 'x'.repeat(3001) }));
  guest.ws.send(JSON.stringify({ t: 'avatar', index: 0, total: 2, data: JPEG + 'B'.repeat(2999) }));
  guest.ws.send(JSON.stringify({ t: 'avatar', index: 1, total: 3, data: 'B' }));
  guest.ws.send(JSON.stringify({ t: 'avatar', index: 1, total: 2, data: avatarOf(7000, 'B').slice(3000) }));
  await new Promise(resolve => setTimeout(resolve, 150));
  assert.equal(member.avatar, profile);

  const hostFace = next(guest, 'portal', m => Array.isArray(m.players) && m.players.some(p => p.id === host.id));
  host.portal('join');
  await hostFace;
  const joinedParty = next(guest, 'portal', m => Array.isArray(m.players) && m.players.some(p => p.id === guest.id));
  guest.portal('join');
  const portal = await joinedParty;
  const faces = Object.fromEntries(portal.players.map(p => [p.id, { loadout: p.loadout, avatar: p.avatar }]));
  assert.equal(faces[guest.id].avatar, profile);
  assert.equal(faces[guest.id].loadout, 'sentinel');
  assert.equal(faces[host.id].avatar, 'portraits/auric.webp');
  assert.equal(faces[host.id].loadout, 'auric');
});

test('twelve-player hub broadcasts stay inside the Android receive limit', async t => {
  const { clients, server } = await setup(t, 12);
  const [host, ...guests] = clients;
  const frames = [];
  for (const c of clients) {
    c.ws.on('message', data => frames.push(data.length));
  }
  const joined = next(host, 'joined');
  host.join({ name: 'Host', loadout: 'classic' });
  const { room } = await joined;
  const started = next(host, 'started');
  host.start();
  await started;

  for (const [index, guest] of guests.entries()) {
    const launch = next(guest, 'started');
    guest.join({ room, name: `Knight${index + 2}`, loadout: 'classic' });
    await launch;
  }

  for (const [index, client] of clients.entries()) {
    client.avatar(avatarOf(7200, String.fromCharCode(65 + index)));
  }
  const roomState = server.rooms.get(room);
  await waitUntil(() => clients.every(c => roomState.clients.get(c.id)?.avatar?.length === 7200));
  await waitUntil(() => frames.some(length => length > 70000));
  await new Promise(resolve => setTimeout(resolve, 100));

  const largest = Math.max(...frames);
  assert.ok(largest > 80000, `expected a full twelve-avatar roster, saw ${largest}`);
  assert.ok(largest <= 131072, `roster frame ${largest} exceeds Android's 131072-character receive limit`);
  assert.ok(frames.every(length => length <= 131072));
  assert.ok(clients.every(c => roomState.clients.get(c.id).avatar.length === 7200));
});
