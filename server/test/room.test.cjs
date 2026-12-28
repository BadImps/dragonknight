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

  host.send(JSON.stringify({ t: 'join', room: 'test', name: 'Host', loadout: 'classic' }));
  const joined = await waitFor(hostInbox, message => message.t === 'joined');
  assert.equal(joined.room, 'TEST');
  assert.equal(joined.hostId, joined.id);

  guest.send(JSON.stringify({ t: 'join', room: 'TEST', name: 'Guest', loadout: 'sentinel' }));
  await waitFor(guestInbox, message => message.t === 'joined');
  const lobby = await waitFor(hostInbox, message => message.t === 'lobby' && message.players.length === 2);
  assert.equal(lobby.hostId, joined.id);
  assert.deepEqual(lobby.players.map(player => player.name).sort(), ['Guest', 'Host']);
  const guestLobby = await waitFor(guestInbox, message => message.t === 'lobby' && message.players.length === 2);
  for (const state of [lobby, guestLobby]) {
    assert.deepEqual(state.players.map(player => [player.name, player.loadout]).sort(), [['Guest', 'sentinel'], ['Host', 'classic']]);
  }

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
  assert.deepEqual(snapshot.players.map(player => [player.name, player.loadout]).sort(), [['Guest', 'sentinel'], ['Host', 'classic']]);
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

test('version 2.7 rooms relay emotes and share one ready countdown across four clients', async t => {
  const server = createGameServer();
  const port = await server.listen(0, '127.0.0.1');
  const url = `ws://127.0.0.1:${port}/ws`;
  const sockets = await Promise.all([0, 1, 2, 3].map(() => connect(url)));
  t.after(async () => {
    sockets.forEach(socket => socket.close());
    await server.close();
  });
  const boxes = sockets.map(inbox);
  const flush = (list = boxes) => list.forEach(box => { box.length = 0; });
  const ids = [];

  sockets[0].send(JSON.stringify({ t: 'join', room: 'sync', name: 'Host', lobbyVersion: 27 }));
  const joined = await waitFor(boxes[0], message => message.t === 'joined');
  ids.push(joined.id);
  for (let i = 1; i < 4; i++) {
    sockets[i].send(JSON.stringify({ t: 'join', room: joined.room, name: 'P' + i, lobbyVersion: 27 }));
    ids.push((await waitFor(boxes[i], message => message.t === 'joined')).id);
  }
  for (const box of boxes) {
    const lobby = await waitFor(box, message => message.t === 'lobby' && message.players.length === 4);
    assert.equal(lobby.lobbyVersion, 27);
    assert.equal(lobby.countdown, null);
  }
  // With 2.7 sync active the arena holds four players, not the legacy three.
  sockets[0].send(JSON.stringify({ t: 'configure', mapId: 'highland', difficulty: 'Normal', mode: 'coop' }));
  for (const box of boxes) {
    const lobby = await waitFor(box, message => message.t === 'lobby' && message.mode === 'coop');
    assert.equal(lobby.maxPlayers, 4);
  }
  flush();

  sockets[1].send(JSON.stringify({ t: 'emote', kind: 'wave' }));
  for (const box of boxes) {
    const emote = await waitFor(box, message => message.t === 'emote');
    assert.equal(emote.id, ids[1]);
    assert.equal(emote.kind, 'wave');
    assert.ok(Number.isFinite(emote.at));
  }
  flush();

  for (let i = 0; i < 4; i++) sockets[i].send(JSON.stringify({ t: 'ready', value: true }));
  const deadlines = [];
  for (const box of boxes) {
    const lobby = await waitFor(box, message => message.t === 'lobby' && !!message.countdown);
    assert.ok(lobby.players.every(player => player.ready));
    deadlines.push(lobby.countdown);
    const remaining = lobby.countdown.endsAt - lobby.serverTime;
    assert.ok(remaining > 0 && remaining <= 5000, 'deadline is in the host clock');
  }
  assert.equal(new Set(deadlines.map(state => state.endsAt)).size, 1);
  assert.equal(new Set(deadlines.map(state => state.launchAt)).size, 1);
  flush();

  sockets[2].send(JSON.stringify({ t: 'ready', value: false }));
  for (const box of boxes) {
    const lobby = await waitFor(box, message => message.t === 'lobby' && message.countdown === null
      && message.players.find(player => player.id === ids[2])?.ready === false);
    assert.equal(lobby.players.find(player => player.id === ids[0]).ready, true);
  }
  flush();

  sockets[2].send(JSON.stringify({ t: 'ready', value: true }));
  for (const box of boxes) await waitFor(box, message => message.t === 'lobby' && !!message.countdown);
  flush();
  sockets[3].close();
  for (const box of boxes.slice(0, 3)) {
    const lobby = await waitFor(box, message => message.t === 'lobby'
      && message.players.length === 3 && message.countdown === null);
    assert.ok(lobby.players.every(player => !player.ready), 'roster change resets ready');
  }
  for (const socket of sockets.slice(0, 3)) socket.close();
});

test('a version 2.7 hub portal launches four ready players into a four-seat arena', async t => {
  const server = createGameServer();
  const port = await server.listen(0, '127.0.0.1');
  const url = `ws://127.0.0.1:${port}/ws`;
  const sockets = await Promise.all([0, 1, 2, 3].map(() => connect(url)));
  t.after(async () => {
    sockets.forEach(socket => socket.close());
    await server.close();
  });
  const boxes = sockets.map(inbox);
  const drain = () => boxes.forEach(box => { box.length = 0; });
  const send = (index, message) => sockets[index].send(JSON.stringify(message));

  send(0, { t: 'join', room: 'four', name: 'Leader', lobbyVersion: 27 });
  const joined = await waitFor(boxes[0], message => message.t === 'joined');
  for (let i = 1; i < 4; i++) {
    send(i, { t: 'join', room: joined.room, name: 'P' + i, lobbyVersion: 27 });
    await waitFor(boxes[i], message => message.t === 'joined');
  }
  for (const box of boxes) await waitFor(box, message => message.t === 'lobby' && message.players.length === 4);
  assert.equal(server.rooms.get(joined.room).sync.enabled, true);
  drain();

  // Enter the hub directly; the countdown launch path is covered separately.
  const hub = server.rooms.get(joined.room);
  hub.start(hub.clients.get(joined.id));
  for (const box of boxes) {
    const started = await waitFor(box, message => message.t === 'started');
    assert.equal(started.mode, 'hub');
  }
  drain();

  for (let i = 0; i < 4; i++) {
    send(i, { t: 'portal', action: 'join' });
    for (const box of boxes) {
      const state = await waitFor(box, message => message.t === 'portal' && message.players.length === i + 1);
      assert.equal(state.capacity, 4, 'the portal advertises four seats');
    }
  }
  drain();

  send(0, { t: 'portal', action: 'configure', mapId: 'forge', difficulty: 'Hard' });
  for (const box of boxes) {
    const state = await waitFor(box, message => message.t === 'portal' && message.mapId === 'forge' && message.difficulty === 'Hard');
    assert.equal(state.players.length, 4);
  }
  drain();

  for (let i = 0; i < 4; i++) {
    send(i, { t: 'portal', action: 'ready' });
    for (const box of boxes) {
      await waitFor(box, message => message.t === 'portal' && message.players.filter(player => player.ready).length === i + 1);
    }
  }
  drain();

  send(0, { t: 'portal', action: 'launch' });
  for (const box of boxes) {
    const started = await waitFor(box, message => message.t === 'started');
    assert.deepEqual([started.mode, started.mapId, started.difficulty], ['coop', 'forge', 'Hard']);
  }
  const arena = [...server.rooms.values()].find(room => room.mode === 'coop');
  assert.equal(arena.world.players.size, 4);
  assert.equal(arena.sync.enabled, true);
  const snapshot = await waitFor(boxes[3], message => message.t === 'snap' && message.players.length === 4);
  assert.equal(snapshot.players.length, 4);
});

test('online guild invitations require consent and transfer leadership',async t=>{
  const server=createGameServer(),port=await server.listen(0);

  const a=await connect('ws://127.0.0.1:'+port+'/ws'),b=await connect('ws://127.0.0.1:'+port+'/ws');
  t.after(()=>{a.close();b.close();return server.close();});
  const qa=inbox(a),qb=inbox(b);
  const send=(ws,action,data={})=>ws.send(JSON.stringify({t:'guild',action,...data}));
  for(const [ws,name] of [[a,'Alice'],[b,'Ben']])
    ws.send(JSON.stringify({t:'join',room:'GILD',name,loadout:'classic'}));
  await waitFor(qa,m=>m.t==='joined');
  const {id}=await waitFor(qb,m=>m.t==='joined');
  send(a,'sync',{key:'a'.repeat(32)});send(b,'sync',{key:'b'.repeat(32)});
  send(a,'create',{name:'Silver Guard'});
  await waitFor(qa,m=>m.group?.leader && m.eligible.includes(id));
  send(b,'accept',{name:'Silver Guard'});
  await waitFor(qb,m=>m.t==='guild' && m.error && !m.group);
  send(a,'invite',{id});
  const invite=await waitFor(qb,m=>m.invite==='Silver Guard');
  assert.equal(invite.group,null);
  assert.ok(!JSON.stringify(invite).includes('a'.repeat(32)));
  qb.length=0;
  send(b,'decline');await waitFor(qb,m=>m.t==='guild' && !m.invite && !m.group);
  send(a,'invite',{id});await waitFor(qb,m=>m.invite==='Silver Guard');
  send(b,'accept',{name:'Silver Guard'});
  const joined=await waitFor(qb,m=>m.group?.members.length===2);
  assert.deepEqual(joined.group.members,['Alice','Ben']);
  assert.equal(joined.group.leader,false);
  await waitFor(qa,m=>m.group?.members.length===2);
  send(a,'leave');await waitFor(qb,m=>m.group?.leader);
});
