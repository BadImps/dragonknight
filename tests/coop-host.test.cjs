'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Sim = require('../3d/sim/coop.js');
const CoopHost = require('../3d/net/host.js');

const MAPS = [{ id: 'highland', name: 'Highland', enemies: ['goblin', 'soldier'], boss: 'dragon' }];

test('WebView timers use their global receiver for starting and stopping a match',()=>{
  const vm=require('node:vm');
  const source=require('node:fs').readFileSync(require.resolve('../3d/net/host.js'),'utf8');
  const context=vm.createContext({Sim,MAPS});
  vm.runInContext(`
    let tick, stopped=false;
    function setInterval(fn) {
      if(this!==globalThis) throw Error('Illegal invocation');
      tick=fn;return 1;
    }
    function clearInterval() {
      if(this!==globalThis) throw Error('Illegal invocation');
      stopped=true;
    }
    function clearTimeout() {}
    function setTimeout() {}
  `,context);
  vm.runInContext(source,context);
  const result=vm.runInContext(`
    const messages=[];
    const host=CoopHost.create({sim:Sim,maps:MAPS,owner:'owner',random:()=>.5,
      transport:{send:(_,text)=>messages.push(JSON.parse(text))}});
    host.receive({peer:'owner',kind:'open'});
    for(const t of ['join','start'])host.receive({peer:'owner',kind:'text',text:JSON.stringify({t,room:'TEST'})});
    tick();tick();
    host.stop();
    stopped && messages.some(m=>m.t==='snap'&&m.wave===1&&m.time>0);
  `,context);
  assert.equal(result,true);
});

function harness() {
  const sent = [];
  const intervals = new Map();
  let nextTimer = 0;
  const timers = {
    setInterval: fn => { intervals.set(++nextTimer, fn); return nextTimer; },
    clearInterval: id => intervals.delete(id),
    setTimeout: () => ++nextTimer,
    clearTimeout: () => {},
  };
  const host = CoopHost.create({
    sim: Sim, maps: MAPS, timers, owner:'p1',
    transport: { send: (peer, text) => sent.push([peer, JSON.parse(text)]), close: () => {} },
  });
  const receive = (peer, kind, text) => host.receive({ peer, kind, text });
  const say = (peer, message) => receive(peer, 'text', JSON.stringify(message));
  const last = (peer, type) => sent.filter(([to, m]) => to === peer && m.t === type).at(-1)?.[1];
  const tick = times => { for (let i = 0; i < times; i++) for (const fn of intervals.values()) fn(); };
  return { host, sent, receive, say, last, tick };
}

test('every phone receives all connected player names and hero choices', () => {
  const { host, receive, say, last } = harness();
  const players = [
    ['p1', 'One', 'classic'], ['p2', 'Two', 'auric'],
    ['p3', 'Three', 'scout'], ['p4', 'Four', 'sentinel'],
  ];
  for (const [id, name, loadout] of players) {
    receive(id, 'open');
    say(id, { t: 'join', room: 'TEST', name, loadout });
  }
  for (const [id] of players) {
    const lobby = last(id, 'lobby');
    assert.deepEqual(lobby.players.map(player => [player.name, player.loadout]),
      players.map(([, name, loadout]) => [name, loadout]));
  }
  host.stop();
});

test('a blank or mistyped code cannot create a second game or hijack hosting',()=>{
  const {host,receive,say,last}=harness();
  receive('guest','open');
  say('guest',{t:'join',room:'TEST'});
  assert.equal(host.rooms.size,0);
  receive('p1','open');
  say('p1',{t:'join',room:'TEST'});
  for(const room of ['','TEST1','TESS']){
    say('guest',{t:'join',room});
    assert.equal(host.rooms.size,1);
    assert.equal(last('guest','joined'),undefined);
  }
  say('guest',{t:'rooms'});
  assert.deepEqual(last('guest','rooms').rooms,[]);
  say('guest',{t:'join',room:'test'});
  assert.equal(last('guest','joined').hostId,'p1');
});

test('a host phone creates a room and drives the authoritative co-op world', () => {
  const { host, receive, say, last, tick } = harness();
  receive('p1', 'open');
  say('p1', { t: 'join', room: 'q7xz', name: '  Host  ' });
  const joined = last('p1', 'joined');
  assert.equal(joined.room, 'Q7XZ');
  assert.equal(host.rooms.get('Q7XZ').hostId, 'p1');
  assert.equal(last('p1', 'lobby').players[0].name, 'Host');

  receive('p2', 'open');
  say('p2', { t: 'join', room: 'Q7XZ', name: 'Guest' });
  say('p1', { t: 'configure', mapId: 'highland', difficulty: 'Hard', mode: 'coop' });
  say('p2', { t: 'ready' });
  say('p1', { t: 'start' });
  assert.equal(last('p2', 'started').difficulty, 'Hard');

  tick(2);
  const snap = last('p2', 'snap');
  assert.ok(snap);
  assert.equal(snap.players.length, 2);

  say('p2', { t: 'chat', text: 'hello' });
  assert.equal(last('p1', 'chat').text, 'hello');
  say('p2', { t: 'input', move: 0, attack: false });
  assert.ok(host.rooms.get('Q7XZ').world);
});

test('a phone host lists open rooms and releases them when everyone leaves', () => {
  const { host, sent, receive, say, last } = harness();
  receive('p1', 'open');
  say('p1', { t: 'join', room: 'LIST', name: 'Host', listed: true });
  receive('p2', 'open');
  say('p2', { t: 'rooms' });
  const rooms = last('p2', 'rooms').rooms;
  assert.deepEqual(rooms.map(room => room.room), ['LIST']);
  assert.equal(rooms[0].count, 1);

  receive('p1', 'close');
  assert.equal(host.rooms.size, 0);
  assert.ok(sent.some(([peer, message]) => peer === 'p2' && message.t === 'rooms'));
});

test('reconnecting keeps a player seat for thirty seconds', () => {
  const { host, receive, say, last } = harness();
  receive('p1', 'open');
  say('p1', { t: 'join', room: 'HOLD', name: 'Host', reconnect: true });
  say('p1', { t: 'start' });
  const token = last('p1', 'joined').token;
  receive('p1', 'close');
  assert.equal(host.rooms.get('HOLD').world.players.get('p1').offline, true);
  receive('p9', 'open');
  say('p9', { t: 'resume', room: 'HOLD', token });
  assert.equal(last('p9', 'joined').resumed, true);
  assert.equal(host.rooms.get('HOLD').world.players.get('p1').offline, false);
});

test('four phones keep separate rigs and update ready state, outfits and departures', () => {
  const {host,receive,say,last}=harness();
  const ids=['p1','p2','p3','p4'];
  for(const id of ids){
    receive(id,'open');
    say(id,{t:'join',room:'TEST',name:'Twin',loadout:'classic'});
  }
  say('p3',{t:'ready'});
  say('p3',{t:'hero',name:'Spoof',loadout:'auricf',level:19,finish:2,
    look:{hair:3,style:1,skin:2,armor:5},bag:[
      {slot:0,tier:4,element:2,worn:true,upgrade:6,private:'local'},
      {slot:1,tier:2,element:0,worn:false},
    ]});
  for(const id of ids){
    const roster=last(id,'lobby').players;
    assert.deepEqual(roster.map(p=>p.id),ids);
    assert.equal(roster[2].name,'Twin');
    assert.equal(roster[2].ready,false);
    assert.equal(roster[2].loadout,'auricf');
    assert.equal(roster[2].level,19);
    assert.equal(roster[2].look.armor,5);
    assert.equal(roster[2].finish,2);
    assert.deepEqual(roster[2].bag,[{slot:0,tier:4,element:2,worn:true,upgrade:6}]);
  }
  receive('p2','close');
  for(const id of ['p1','p3','p4'])assert.deepEqual(last(id,'lobby').players.map(p=>p.id),['p1','p3','p4']);
  say('p1',{t:'start'});
  say('p3',{t:'hero',loadout:'scout'});
  assert.equal(host.rooms.get('TEST').world.players.get('p3').loadout,'auricf');
  host.stop();
});

function clockHarness() {
  let now = 1_000_000;
  const intervals = new Map(), timeouts = new Map();
  let nextTimer = 0;
  const timers = {
    setInterval: fn => { intervals.set(++nextTimer, fn); return nextTimer; },
    clearInterval: id => intervals.delete(id),
    setTimeout: (fn, ms) => { timeouts.set(++nextTimer, { fn, at: now + ms }); return nextTimer; },
    clearTimeout: id => timeouts.delete(id),
  };
  const sent = [];
  const host = CoopHost.create({
    sim: Sim, maps: MAPS, owner: 'p1', timers, now: () => now,
    transport: { send: (peer, text) => sent.push([peer, JSON.parse(text)]), close: () => {} },
  });
  const receive = (peer, kind, text) => host.receive({ peer, kind, text });
  const say = (peer, message) => receive(peer, 'text', JSON.stringify(message));
  const last = (peer, type) => sent.filter(([to, m]) => to === peer && m.t === type).at(-1)?.[1];
  function join(ids, room = 'SYNC') {
    for (const id of ids) {
      receive(id, 'open');
      say(id, { t: 'join', room, name: id, loadout: 'classic', lobbyVersion: 27 });
    }
  }
  function advance(ms) {
    const end = now + ms;
    for (;;) {
      let dueId, due;
      for (const [id, timer] of timeouts) {
        if (timer.at <= end && (!due || timer.at < due.at)) { dueId = id; due = timer; }
      }
      if (!due) break;
      timeouts.delete(dueId);
      now = due.at;
      due.fn();
    }
    now = end;
  }
  return { host, sent, receive, say, last, join, advance, timeouts, get now() { return now; } };
}

test('version 2.7 lobbies relay emotes and share one ready countdown with cancellation', () => {
  const clock = clockHarness();
  const { host, sent, receive, say, last, join, advance } = clock;
  join(['p1', 'p2', 'p3', 'p4']);
  const lobby = last('p1', 'lobby');
  assert.equal(lobby.lobbyVersion, 27);
  assert.equal(lobby.maxPlayers, 4);
  assert.equal(lobby.countdown, null);
  assert.equal(lobby.serverTime, clock.now);
  assert.ok(lobby.players.every(p => !p.ready && !p.emote));

  say('p2', { t: 'emote', kind: 'wave' });
  for (const id of ['p1', 'p2', 'p3', 'p4']) {
    assert.deepEqual(last(id, 'emote'), { t: 'emote', id: 'p2', kind: 'wave', at: clock.now });
  }
  // Invalid kinds and rapid repeat clicks are dropped.
  say('p2', { t: 'emote', kind: 'fly' });
  say('p2', { t: 'emote', kind: 'dance' });
  assert.equal(sent.filter(([, m]) => m.t === 'emote').length, 4);
  say('p1', { t: 'configure', mapId: 'highland', difficulty: 'Normal', mode: 'hub' });
  assert.deepEqual(last('p4', 'lobby').players.find(p => p.id === 'p2').emote, { kind: 'wave', at: clock.now });
  advance(400);
  say('p2', { t: 'emote', kind: 'dance' });
  assert.equal(last('p1', 'emote').at, clock.now);
  assert.equal(last('p1', 'emote').kind, 'dance');
  advance(4000);
  say('p1', { t: 'configure', mapId: 'highland', difficulty: 'Normal', mode: 'hub' });
  assert.equal(last('p1', 'lobby').players.find(p => p.id === 'p2').emote, undefined);

  for (const id of ['p1', 'p2', 'p3']) say(id, { t: 'ready', value: true });
  assert.equal(last('p1', 'lobby').countdown, null);
  say('p4', { t: 'ready', value: true });
  const counting = last('p1', 'lobby').countdown;
  assert.deepEqual(counting, { endsAt: clock.now + 5000, launchAt: clock.now + 8500 });
  for (const id of ['p1', 'p2', 'p3', 'p4']) {
    assert.deepEqual(last(id, 'lobby').countdown, counting);
    assert.ok(last(id, 'lobby').players.every(p => p.ready));
  }
  // Emotes lock while the countdown runs.
  const before = sent.filter(([, m]) => m.t === 'emote').length;
  say('p3', { t: 'emote', kind: 'cheer' });
  assert.equal(sent.filter(([, m]) => m.t === 'emote').length, before);
  // Any player can cancel; everyone else stays ready.
  say('p2', { t: 'ready', value: false });
  for (const id of ['p1', 'p3', 'p4']) {
    const state = last(id, 'lobby');
    assert.equal(state.countdown, null);
    assert.equal(state.players.find(p => p.id === 'p2').ready, false);
    assert.equal(state.players.find(p => p.id === 'p1').ready, true);
  }
  // All ready again; a roster change cancels and resets everyone.
  say('p2', { t: 'ready', value: true });
  assert.ok(last('p1', 'lobby').countdown);
  receive('p3', 'close');
  const afterLeave = last('p1', 'lobby');
  assert.equal(afterLeave.countdown, null);
  assert.deepEqual(afterLeave.players.map(p => p.id), ['p1', 'p2', 'p4']);
  assert.ok(afterLeave.players.every(p => !p.ready));

  for (const id of ['p1', 'p2', 'p4']) say(id, { t: 'ready', value: true });
  const final = last('p1', 'lobby').countdown;
  assert.ok(final);
  advance(4999);
  assert.equal(last('p1', 'started'), undefined);
  advance(1);
  say('p4', { t: 'ready', value: false });
  assert.deepEqual(last('p1', 'lobby').countdown, final);
  advance(3500);
  for (const id of ['p1', 'p2', 'p4']) {
    assert.equal(last(id, 'started').mode, 'hub');
  }
  assert.equal(host.rooms.get('SYNC').world.players.size, 3);
  host.stop();
});

test('a lone 2.7 host starts alone through the shared countdown', () => {
  const clock = clockHarness();
  const { host, receive, say, last, advance } = clock;
  receive('p1', 'open');
  say('p1', { t: 'join', room: 'SOLO', name: 'Solo', lobbyVersion: 27 });
  assert.equal(last('p1', 'lobby').maxPlayers, 4);
  say('p1', { t: 'ready', value: true });
  assert.equal(last('p1', 'lobby').countdown, null, 'a lone player stays in the lobby');
  say('p1', { t: 'start' });
  assert.deepEqual(last('p1', 'lobby').countdown, { endsAt: clock.now + 5000, launchAt: clock.now + 8500 });
  advance(8500);
  assert.equal(last('p1', 'started').mode, 'coop');
  host.stop();
});

test('Hometown shares four independent positions, including late arrivals, without starting combat', () => {
  const {host,receive,say,last,tick}=harness();
  const peers=['p1','p2','p3','p4'];
  for(const id of peers){
    receive(id,'open');
    say(id,{t:'join',room:'TOWN',name:id,hometown:true});
    if(id==='p2') say('p1',{t:'start'});
    tick(2);
  }
  const before=last('p1','snap').players;
  assert.equal(new Set(before.map(p=>p.x+','+p.z)).size,4);
  peers.forEach((id,i)=>say(id,{t:'input',moveX:[0,-1,1,0][i],moveZ:[1,0,0,-1][i],attack:true}));
  tick(40);
  const after=last('p1','snap').players;
  for(const [i,id] of peers.entries()){
    const snap=last(id,'snap');
    assert.equal(last(id,'started').mode,'hub');
    assert.equal(snap.waveState,'idle');
    assert.deepEqual(snap.enemies,[]);
    assert.deepEqual(snap.players,after);
    assert.equal(after[i].swing,0);
    assert.ok(Math.hypot(after[i].x-before[i].x,after[i].z-before[i].z)>5);
  }
  say('p3',{t:'leave'});
  tick(2);
  for(const id of ['p1','p2','p4']) assert.equal(last(id,'snap').players.length,3);
  host.stop();
});

test('four heroes share both lobby and hometown portal departure times',()=>{
  const clock=clockHarness();
  const {receive,say,last,advance,host}=clock;
  const peers=['p1','p2','p3','p4'], rigs=['classic','auric','sentinel','scout'];
  peers.forEach((id,i)=>{
    receive(id,'open');
    say(id,{t:'join',name:id,room:'TOWN',hometown:true,lobbyVersion:27,portalSync:true,loadout:rigs[i]});
  });
  function check(mode){
    const start=clock.now;
    for(const peer of peers){
      const m=last(peer,'lobby');
      assert.equal(m.mode,mode);
      assert.deepEqual(m.players.map(p=>p.loadout),rigs);
      assert.ok(m.players.every(p=>p.ready));
      assert.deepEqual(m.countdown,{endsAt:start+5000,launchAt:start+8500});
    }
    advance(8499);
    for(const peer of peers)assert.notEqual(last(peer,'started')?.mode,mode);
    advance(1);
    for(const peer of peers)assert.equal(last(peer,'started').mode,mode);
  }
  for(const peer of peers)say(peer,{t:'ready',value:true});
  check('hub');
  for(const action of ['join','ready'])for(const peer of peers)say(peer,{t:'portal',action});
  say('p1',{t:'portal',action:'launch'});
  check('coop');
  host.stop();
});
test('LAN host synchronizes skies and rejects guest overrides',()=>{
  const {host,receive,say,last}=harness();
  try{
    for(const id of ['p1','b','c','d']){
      receive(id,'open');
      say(id,{t:'join',room:'SKYS',name:id,hometown:true});
    }
    say('p1',{t:'start'});
    const settings={weather:'Storm',hour:22,length:60,intensity:90,playing:false};
    say('b',{t:'skies',settings});
    assert.ok(!last('p1','skies'));
    say('p1',{t:'skies',settings});
    const plan=last('p1','skies').skies;
    for(const id of ['b','c','d'])assert.deepEqual(last(id,'skies').skies,plan);
    say('d',{t:'leave'});
    receive('e','open');say('e',{t:'join',room:'SKYS',name:'late',hometown:true});
    assert.deepEqual(last('e','started').skies,plan);
  }finally{host.stop();}
});

test('LAN guest can challenge a single roaming boss and the full party shares the result',()=>{
 const {host,receive,say,last,tick}=harness();
 try{
  const ids=['p1','b','c','d'];
  for(const id of ids){
   receive(id,'open');say(id,{t:'join',name:id,room:'HUNT',hometown:true});
  }
  say('p1',{t:'start'});
  say('c',{t:'input',hunt:0});tick(4);
  assert.equal(last('b','snap').hunt.phase,'hunting');
  for(const id of ids)say(id,{t:'input',attack:true});
  for(let i=0;i<100;i++){
   tick(2);
   const snap=last('p1','snap');
   for(const id of ids.slice(1))assert.deepEqual(last(id,'snap').hunt,snap.hunt);
   if(snap.hunt.phase==='victory')break;
  }
  const s=last('p1','snap');
  assert.ok(s.players.every(p=>p.swing>0));
  assert.equal(s.hunt.phase,'victory');
  assert.equal(s.hunt.hp,0);
  tick(130);
  assert.equal(last('c','snap').hunt.type,1);
 }finally{host.stop()}
});
test('phone host preserves readiness and carries the renamed player into battle',()=>{
  const {receive,say,last,host}=harness();
  const ids=['p1','p2','p3','p4'];
  for(const id of ids){receive(id,'open');say(id,{t:'join',room:'TEST',name:id})}
  say('p3',{t:'ready',value:true});
  say('p3',{t:'rename',id:'p1',name:'Ari'});
  for(const id of ids){
    const players=last(id,'lobby').players;
    assert.deepEqual(players.map(p=>p.name),['p1','p2','Ari','p4']);
    assert.equal(players[2].ready,true);
  }
  say('p1',{t:'start'});
  assert.equal(host.rooms.get('TEST').world.players.get('p3').name,'Ari');
  host.stop();
});
