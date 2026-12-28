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

async function setup(t, count, options) {
  const server = createGameServer(options);
  const port = await server.listen(0, '127.0.0.1');
  const clients = Array.from({ length: count }, () => createClient({ WebSocket }));
  t.after(async () => {
    for (const client of clients) client.close();
    await server.close();
  });
  await Promise.all(clients.map(c => c.connect(`ws://127.0.0.1:${port}/ws`)));
  return { clients, server };
}

async function request(client, data, type) {
  const result = next(client, 'message', m => m.t === type || m.t === 'error');
  client.ws.send(JSON.stringify(data));
  const reply = await result;
  assert.equal(reply.t, type, reply.message);
  return reply;
}

test('only advertised joinable rooms appear; a stale listing cannot create a room', async t => {
  const { clients: [a, b, visitor] } = await setup(t, 3);
  await request(a, { t: 'join', room: 'PRIV' }, 'joined');
  await request(b, { t: 'join', listed: true }, 'joined');
  await request(b, { t: 'configure', mode: 'coop', mapId: 'forge' }, 'lobby');
  const list = await request(visitor, { t: 'rooms' }, 'rooms');
  assert.deepEqual(list.rooms.map(r => [r.room, r.mapId, r.count, r.capacity]), [[b.room, 'forge', 1, 3]]);
  await request(b, { t: 'start' }, 'started');
  assert.deepEqual((await request(visitor, { t: 'rooms' }, 'rooms')).rooms, []);
  await request(visitor, { t: 'join', room: 'GONE', fromList: true }, 'error');
  await request(visitor, { t: 'join', room: 'PRIV', fromList: true }, 'error');
  await request(visitor, { t: 'join', room: 'PRIV' }, 'joined');
});

test('a hub portal sends only the ready party to its own configured arena', async t => {
  const { clients: [leader, ally, third, observer], server } = await setup(t, 4);
  const { room } = await request(leader, { t: 'join' }, 'joined');
  await request(leader, { t: 'start' }, 'started');
  const look={gender:1,style:8,skin:5,hair:9,armor:4};
  for (const c of [ally, third, observer]) await request(c, { t: 'join', room, look:c===ally?look:undefined }, 'started');
  const positions = [...server.rooms.get(room).world.players.values()].map(p => `${p.x.toFixed(2)},${p.z.toFixed(2)}`);
  assert.equal(new Set(positions).size, 4, 'a fourth hero should not spawn inside the host');
  const portal = (c, action, type = 'portal', data = {}) =>
    request(c, { t: 'portal', action, ...data }, type);
  await portal(leader, 'join');
  await portal(ally, 'join');
  await portal(third, 'join');
  await portal(observer, 'join', 'error');
  await portal(observer, 'ready', 'error');
  await portal(third, 'leave');
  await portal(third, 'join');
  await portal(ally, 'configure', 'error', { mapId: 'winterfell' });
  await portal(leader, 'configure', 'error', { mapId: 'forge', difficulty: 'constructor' });
  await portal(ally, 'ready');
  const changed = await portal(leader, 'configure', 'portal', { mapId: 'forge', difficulty: 'Hard' });
  assert.ok(changed.players.every(p => !p.ready));
  await portal(leader, 'launch', 'error');
  for (const c of [leader, ally, third]) await portal(c, 'ready');
  await portal(ally, 'launch', 'error');
  const launch = next(ally, 'started');
  await portal(leader, 'launch', 'started');
  const run = await launch;
  assert.equal(run.appearances.length,3);
  assert.deepEqual(run.appearances.find(p=>p.id===ally.id).look,look);
  assert.deepEqual([run.mode, run.mapId, run.difficulty], ['coop', 'forge', 'Hard']);
  assert.notEqual(ally.room, room);
  assert.equal(server.rooms.get(ally.room).world.players.size, 3);
  assert.deepEqual([...server.rooms.get(room).world.players.keys()], [observer.id]);
  assert.equal((await next(observer, 'snap')).wave, 0);
});

test('private party chat, invitations and a server-owned relic exchange', async t => {
  const { clients:[a,b,c],server }=await setup(t,3);
  const {room}=await request(a,{t:'join'},'joined');
  await request(a,{t:'start'},'started');
  for(const member of [b,c])await request(member,{t:'join',room},'started');
  const portal=(client,action,data={})=>request(client,{t:'portal',action,...data},action==='launch'?'started':'portal');
  await portal(a,'join');
  const invite=next(b,'social');
  a.social('invite',b.id);
  assert.equal((await invite).id,a.id);
  await portal(b,'join');
  let leaked=false;
  c.on('chat',()=>{leaked=true;});
  const line=next(a,'chat');
  b.chat('Vault?',true);
  assert.equal((await line).party,true);
  await portal(a,'configure',{mapId:'forge',difficulty:'Normal',activity:'dungeon'});
  for(const member of [a,b,c]){
    if(member===c)await portal(c,'join');
    await portal(member,'ready');
  }
  assert.equal((await portal(a,'launch')).activity,'dungeon');
  assert.equal(leaked,false);
  const offer=next(a,'social');
  b.social('trade',a.id);
  const trade=await offer;
  const players=server.rooms.get(a.room).world.players;
  await request(c,{t:'social',action:'accept',target:b.id,offer:trade.offer},'error');
  assert.equal(players.get(b.id).relic,'Ward');
  const result=next(b,'social');
  server.rooms.get(a.room).clients.get(a.id).lastSocial=0;
  a.social('accept',b.id,trade.offer);
  assert.equal((await result).action,'swapped');
  assert.deepEqual([a,b,c].map(p=>players.get(p.id).relic),['Ward','Fang','Wing']);
});

test('lost sockets can reclaim their hero once; reservations expire and leave releases immediately', async t => {
  const { clients: [a, b, stranger], server } = await setup(t, 3, { reserveMs: 500 });
  const { room, id, token } = await request(a, { t: 'join', reconnect: true }, 'joined');
  assert.ok(token);
  await request(a, { t: 'start' }, 'started');
  const world = server.rooms.get(room).world;
  world.players.get(id).hp = 42;
  const closed = next(a, 'reconnecting');
  a.ws.terminate();
  await closed;
  a.close(); // hand over to a fresh transport rather than retrying automatically
  const resume = { t: 'resume', room, token };
  await request(stranger, { ...resume, token: 'invalid' }, 'error');
  const started = next(b, 'started');
  const joined = await request(b, resume, 'joined');
  assert.equal(joined.id, id);
  assert.notEqual(joined.token, token);
  assert.equal((await started).seed, world.seed);
  assert.equal((await next(b, 'snap')).players[0].hp, 42);
  await request(stranger, resume, 'error');
  const dropped = next(b, 'reconnecting');
  b.ws.terminate();
  await dropped;
  b.close();
  await new Promise(resolve => setTimeout(resolve, 650));
  assert.equal(server.rooms.size, 0);
  await request(stranger, { ...resume, token: joined.token }, 'error');
  await request(stranger, { t: 'join', reconnect: true }, 'joined');
  await request(stranger, { t: 'start' }, 'started');
  stranger.leave();
  await request(stranger, { t: 'ping' }, 'pong');
  assert.equal(server.rooms.size, 0);
});

test('the game client browses rooms and resumes after a dropped connection', async t => {
  const { clients: [a, b], server } = await setup(t, 2);
  const joined = next(a, 'joined');
  a.join({ name: 'Host', listed: true, reconnect: true });
  const { room, id } = await joined;
  const listing = next(b, 'rooms');
  b.rooms();
  assert.equal((await listing).rooms[0].room, room);
  const launched = next(a, 'started');
  a.start();
  await launched;
  const party = next(a, 'portal', m => m.players.length === 1);
  a.portal('join');
  assert.equal((await party).players[0].id, id);
  const restored = next(a, 'started', m => m.resumed);
  server.rooms.get(room).clients.get(id).ws.terminate();
  await restored;
  assert.equal(a.id, id);
  assert.equal(a.started, true);
  a.close();
  await request(b, { t: 'ping' }, 'pong');
  assert.equal(server.rooms.size, 0);
});
test('Capital residents share a clock and accept simultaneous visitors, including late arrivals',async t=>{
  const life=require('../../3d/sim/capital-life.js');
  const server=createGameServer(),port=await server.listen(0,'127.0.0.1');
  const clients=Array.from({length:4},()=>createClient({WebSocket}));
  t.after(async()=>{clients.forEach(c=>c.close());await server.close()});
  const host=clients[0],plans=[];
  async function join(c,late=false){
    await c.connect('ws://127.0.0.1:'+port+'/ws');
    const joined=next(c,late?'started':'joined');
    c.join({name:'Visitor',room:host.room,mapId:'stormwall',hometown:true});
    return joined;
  }
  for(const c of clients.slice(0,3))await join(c);
  const starts=clients.slice(0,3).map(c=>next(c,'started'));
  host.start();
  for(const m of await Promise.all(starts))assert.equal(m.mapId,'stormwall');
  const updates=clients.slice(0,3).map(c=>next(c,'skies'));
  host.setSkies({hour:12,weather:'Clear',playing:false,length:180,intensity:85});
  for(const m of await Promise.all(updates))plans.push(m.skies);
  plans.push((await join(clients[3],true)).skies);
  const clocks=clients.map(()=>life.timeline());
  let previous;
  for(const dt of [500,1800,4100]){
    const poses=clocks.map((sample,i)=>sample(plans[i],plans[0].at+dt));
    assert.equal(poses[0].length,30);
    for(const pose of poses)assert.deepEqual(pose,poses[0]);
    if(previous)assert.notDeepEqual(poses[0],previous);
    previous=poses[0];
  }
  const everyone=predicate=>Promise.all(clients.map(c=>next(c,'snap',m=>m.players.length===4&&predicate(m.players))));
  const arrived=everyone(ps=>ps.every(p=>p.trip===1));
  for(const c of clients)c.sendInput({capitalStop:'market'});
  await arrived;
  const chatting=everyone(ps=>ps.every(p=>p.resident==='lark'));
  for(const c of clients)c.sendInput({resident:'lark'});
  await chatting;
  const changed=everyone(ps=>ps.filter(p=>p.resident==='lark').length===1&&
    ps.filter(p=>p.resident==='pip').length===1&&ps.filter(p=>!p.resident).length===2);
  clients[0].sendInput({resident:'soren'});
  clients[1].sendInput({resident:'pip'});
  clients[2].sendInput({});
  await changed;
  await everyone(ps=>ps.every(p=>!p.resident));
});

test('online weather uses one clock through host overrides and late joins',async t=>{
  const server=createGameServer(),port=await server.listen(0);
  const clients=Array.from({length:5},()=>createClient({WebSocket}));
  t.after(async()=>{clients.forEach(c=>c.close());await server.close();});
  const [owner,guest,,,late]=clients;
  for(const c of clients.slice(0,4)){
    await c.connect('ws://127.0.0.1:'+port+'/ws');
    const joined=next(c,'joined');
    c.join({name:'Knight',room:owner.room,hometown:true});
    await joined;
  }
  const launch=clients.slice(0,4).map(c=>next(c,'started'));
  owner.start();
  const starts=await Promise.all(launch);
  for(const s of starts)assert.deepEqual(s.skies,starts[0].skies);
  const changes=clients.slice(0,4).map(c=>next(c,'skies'));
  guest.setSkies({hour:2,weather:'Rain',intensity:80,length:60,playing:true});
  owner.setSkies({hour:22,weather:'Snow',intensity:85,length:180,playing:false});
  const plans=await Promise.all(changes);
  for(const p of plans)assert.deepEqual(p,plans[0]);
  const plan=plans[0].skies;
  assert.equal(plan.weather,'Snow');
  await late.connect('ws://127.0.0.1:'+port+'/ws');
  const arrival=next(late,'started');
  late.join({name:'Late',room:owner.room,hometown:true});
  assert.deepEqual((await arrival).skies,plan);
  const skies=require('../../3d/sim/skies');
  assert.equal(skies.sample(plan,plan.at-1).kind,'Clear');
  for(const c of clients){
    assert.ok(Math.abs(c.hostTime()-Date.now())<1000);
    assert.equal(skies.sample(plan,plan.at+200000).hour,22);
  }
});

test('four sockets defeat the same invasion and a late guest sees the result',async t=>{
  const server=createGameServer(),port=await server.listen(0);
  const clients=Array.from({length:5},()=>createClient({WebSocket}));
  t.after(async()=>{clients.forEach(c=>c.close());await server.close()});
  const enter=async c=>{
    await c.connect('ws://127.0.0.1:'+port+'/ws');
    const joined=next(c,'joined');
    c.join({name:'Knight',room:clients[0].room,hometown:true});await joined;
  };
  const party=clients.slice(0,4);
  for(const c of party)await enter(c);
  const start=party.map(c=>next(c,'started'));
  clients[0].start();await Promise.all(start);
  const saved=party.map(c=>next(c,'snap',s=>s.event?.phase==='saved',22000));
  for(const c of party)c.sendInput({attack:true,seq:1});
  const results=await Promise.all(saved);
  for(const r of results){
    assert.deepEqual(r.event,results[0].event);
    assert.equal(r.event.score,9);
    assert.ok(r.players.every(p=>p.swing>0));
  }
  await enter(clients[4]);
  const late=await next(clients[4],'snap');
  assert.equal(late.event.phase,'saved');
  assert.equal(late.event.score,9);
});

test('live world hunt accepts a mid-fight arrival and replicates shared damage',async t=>{
 const server=createGameServer(),port=await server.listen(0);
 const clients=Array.from({length:4},()=>createClient({WebSocket}));
 t.after(async()=>{clients.forEach(c=>c.close());await server.close()});
 const enter=async c=>{
   await c.connect('ws://127.0.0.1:'+port+'/ws');
   const joined=next(c,'joined');
   c.join({name:'Hunt',room:clients[0].room,hometown:true});await joined;
 };
 const party=clients.slice(0,3);
 for(const c of party)await enter(c);
 const launch=party.map(c=>next(c,'started'));
 clients[0].start();await Promise.all(launch);
 clients[1].sendInput({hunt:0,attack:true});
 const hurt=await next(clients[0],'snap',s=>s.hunt.hp<1000);
 assert.equal(hurt.hunt.phase,'hunting');
 await enter(clients[3]);
 const arrival=await next(clients[3],'snap');
 assert.equal(arrival.hunt.id,hurt.hunt.id);
 assert.ok(arrival.hunt.hp<=hurt.hunt.hp);
 const wins=clients.map(c=>next(c,'snap',s=>s.hunt.phase==='victory',16000));
 for(const c of clients)c.sendInput({attack:true});
 const results=await Promise.all(wins);
 for(const s of results){
   assert.deepEqual(s.hunt,results[0].hunt);
   assert.equal(s.hunt.hp,0);
   assert.ok(s.players.every(p=>p.swing>0));
 }
});
