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

test('the lobby shares selected heroes, map and cosmetics with every socket',async t=>{
  const server=createGameServer();
  const port=await server.listen(0,'127.0.0.1');
  const players=Array.from({length:4},()=>createClient({WebSocket}));
  t.after(async()=>{ for (const p of players)p.close();await server.close(); });
  for(const p of players){
    await p.connect('ws://127.0.0.1:'+port+'/ws');
    const joined=next(p,'joined');
    p.join({name:'Aria',room:'HERO',loadout:'classic',mapId:p===players[0]?'winterfell':'highland'});
    await joined;
  }
  const changed=players.map(p=>next(p,'lobby',m=>m.players[1]?.loadout==='sentinel'));
  players[1].hero({loadout:'sentinel',level:9,showHelmet:true,look:{gender:1,style:8,skin:5,armor:3,hair:200},bag:[{worn:true,slot:1,tier:3,element:2},{worn:true,slot:3,tier:5,element:1}]});
  for(const m of await Promise.all(changed)){
    assert.equal(m.mapId,'winterfell');
    assert.deepEqual(m.players.map(p=>p.id),players.map(p=>p.id));
    assert.deepEqual(m.players[1].look,{gender:1,style:8,skin:5,hair:0,armor:3});
    assert.equal(m.players[1].showHelmet,undefined);
    assert.equal(m.players[0].showHelmet,undefined);
    assert.equal(m.players[1].bag.find(i=>i.slot===3).tier,5);
    assert.equal(m.players[1].level,9);
    assert.equal(m.players[1].bag[0].tier,3);
  }
  const left=players.slice(1).map(p=>next(p,'lobby',m=>m.players.length===3));
  players[0].close();
  for(const m of await Promise.all(left))assert.equal(m.hostId,players[1].id);
});

test('version 2.7 clients share the host-clock countdown and relay emotes', async t => {
  const server = createGameServer();
  const port = await server.listen(0, '127.0.0.1');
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
  host.join({ name: 'Host', lobbyVersion: 27 });
  const joined = await hostJoined;

  await guest.connect(url);
  const guestJoined = next(guest, 'joined');
  const hostLobby = next(host, 'lobby', message => message.players.length === 2);
  guest.join({ room: joined.room, name: 'Guest', lobbyVersion: 27 });
  await guestJoined;
  const lobby = await hostLobby;
  assert.equal(lobby.lobbyVersion, 27);
  assert.equal(lobby.countdown, null);
  assert.equal(typeof lobby.serverTime, 'number');
  assert.ok(Math.abs(host.hostTime() - Date.now()) < 2000, 'host clock is calibrated');

  const emotes = [next(host, 'emote'), next(guest, 'emote')];
  guest.emote('dance');
  for (const emote of await Promise.all(emotes)) {
    assert.equal(emote.id, guest.id);
    assert.equal(emote.kind, 'dance');
  }

  // One ready player is not enough to begin the countdown.
  const lonely = next(host, 'lobby', message => message.players.find(p => p.id === host.id)?.ready);
  host.ready(true);
  assert.equal((await lonely).countdown, null);

  const counting = [
    next(host, 'lobby', message => !!message.countdown),
    next(guest, 'lobby', message => !!message.countdown),
  ];
  guest.ready(true);
  const [hostCountdown, guestCountdown] = await Promise.all(counting);
  assert.deepEqual(hostCountdown.countdown, guestCountdown.countdown);
  const { countdown } = hostCountdown;
  assert.equal(countdown.launchAt - countdown.endsAt, 3500);
  assert.ok(hostCountdown.serverTime - countdown.endsAt >= -5000 && hostCountdown.serverTime - countdown.endsAt < 0,
    'countdown ends five seconds after the host clock snapshot');

  const cancelled = [
    next(host, 'lobby', message => message.countdown === null),
    next(guest, 'lobby', message => message.countdown === null),
  ];
  guest.ready(false);
  const [hostCancel, guestCancel] = await Promise.all(cancelled);
  assert.equal(hostCancel.players.find(p => p.id === host.id).ready, true);
  assert.equal(hostCancel.players.find(p => p.id === guest.id).ready, false);
  assert.equal(guestCancel.players.find(p => p.id === guest.id).ready, false);
});
test('four connected clients see a rename on the same seat without rejoining', async t=>{
  const server=createGameServer(),port=await server.listen(0,'127.0.0.1');
  const players=Array.from({length:4},()=>createClient({WebSocket}));
  t.after(async()=>{for(const c of players)c.close();await server.close()});
  let room;
  for(const [i,c] of players.entries()){
    await c.connect('ws://127.0.0.1:'+port+'/ws');
    const joined=next(c,'joined');
    c.join({room,name:'Knight'+i});
    room=(await joined).room;
  }
  const views=players.map(c=>next(c,'lobby',m=>m.players.some(p=>p.name==='Ari')));
  assert.ok(players[2].rename('Ari'));
  for(const view of await Promise.all(views)){
    assert.deepEqual(view.players.map(p=>p.name),['Knight0','Knight1','Ari','Knight3']);
    assert.equal(view.players[2].id,players[2].id);
  }
});
