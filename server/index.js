'use strict';
/* ============================================================
   Dragonknight co-op room server.
   Authoritative simulation, invite-code rooms, validated input.
   ws://host:PORT/ws   ·   GET /health
   ============================================================ */
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { WebSocketServer, WebSocket } = require('ws');
const Sim = require('../3d/sim/coop.js');
const { appearance, receiveAvatar, changeHero, renameHero, createLobbySync } = require('../3d/net/host.js');
const createNavigation = require('../3d/sim/navigation.js');
const solids = require('./battlefield-solids.json');
const navigation = new Map();

const TICK_MS = 50;              // 20 Hz authoritative simulation
const TICK_DT = TICK_MS / 1000;
const SNAPSHOT_EVERY = 2;        // 10 Hz state broadcasts
const MAX_PLAYERS = 3;          // co-op arena
const MAX_HUB_PLAYERS = 12;     // social hub
const MAX_MESSAGE = 4096;        // bytes, enforced by ws
const MAX_MESSAGES_PER_SECOND = 60;

let mapsCache = null;
function loadMaps() {
  if (!mapsCache) {
    if (typeof window === 'undefined') global.window = globalThis;
    try { require('../3d/maps.js'); } catch (error) { /* fall back below */ }
    mapsCache = (global.window.GameMaps && global.window.GameMaps.MAPS) || [{
      id: 'highland', enemies: ['goblin', 'soldier', 'orc', 'brute'], boss: 'dragon',
    }];
  }
  return mapsCache;
}
const mapFor = id => loadMaps().find(map => map.id === id) || loadMaps()[0];

const send = (ws, message) => {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
};
const cleanName = name => String(name == null ? '' : name)
  .replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 18) || 'Knight';
const newCode = rooms => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from(crypto.randomBytes(4), byte => alphabet[byte % alphabet.length]).join('');
  } while (rooms.has(code));
  return code;
};

class Room {
  constructor(code, hub, listed = false) {
    this.code = code;
    this.hub = hub;
    this.clients = new Map();
    this.listed = listed;
    this.party = new Set();
    this.destination = null;
    this.hostId = null;
    this.mapId = 'highland';
    this.difficulty = 'Normal';
    this.mode = 'hub';
    this.started = false;
    this.world = null;
    this.timer = null;
    this.tickCount = 0;
    this.sync = createLobbySync(this, globalThis);
  }

  broadcast(message) {
    const text = JSON.stringify(message);
    for (const client of this.clients.values()) {
      if (client.ws.readyState === WebSocket.OPEN) client.ws.send(text);
    }
  }

  lobby() {
    this.broadcast({
      t: 'lobby', room: this.code, hostId: this.hostId, ...this.sync.snapshot(),
      mapId: this.mapId, difficulty: this.difficulty, mode: this.mode, started: this.started,
      maxPlayers: this.mode === 'hub' ? MAX_HUB_PLAYERS : this.arenaCapacity,
      players: [...this.clients.values()].map(client => ({
        id: client.id, name: client.name, ready: client.ready, ...appearance(client), emote: this.sync.activeEmote(client),
      })),
    });
  }

  get arenaCapacity() { return this.sync.enabled ? 4 : MAX_PLAYERS; }

  get listing() {
    const capacity = this.mode === 'hub' ? MAX_HUB_PLAYERS : this.arenaCapacity;
    if (!this.listed || this.clients.size >= capacity || (this.started && this.mode === 'coop')) return null;
    return { room: this.code, mode: this.mode, mapId: this.mapId, difficulty: this.difficulty,
      count: this.clients.size, capacity };
  }

  welcome(client, resumed = false) {
    if (client.reconnect) client.token = crypto.randomBytes(24).toString('hex');
    send(client.ws, { t: 'joined', id: client.id, room: this.code, hostId: this.hostId, token: client.token, resumed });
    if (!this.started) return this.lobby();
    send(client.ws, {
      t: 'started', appearances: [...this.clients.values()].map(p=>({id:p.id,...appearance(p)})), mode: this.mode, serverTime:Date.now(), skies:this.world.skies, mapId: this.mapId, difficulty: this.difficulty,
      activity: this.world.activity,
      seed: this.world.seed, tickRate: 1000 / TICK_MS, late: true, resumed,
    });
    if (this.mode === 'hub') {
      // Late arrivals need the existing outfits and vice versa, once per join.
      this.broadcast({t:'appearance',players:[...this.clients.values()].map(p=>({id:p.id,...appearance(p)}))});
      this.portalState();
    }
  }

  join(client, data) {
    const hub = this.mode === 'hub';
    if (this.started && !hub) return 'Match already started';
    if (this.clients.size >= (hub ? MAX_HUB_PLAYERS : this.arenaCapacity)) return 'Room is full';
    this.sync.join(client, data);
    client.name = cleanName(data.name);
    Object.assign(client, appearance(data));
    client.avatarParts = null;
    client.ready = false;
    client.reconnect = data.reconnect === true;
    client.token = null;
    client.room = this;
    this.clients.set(client.id, client);
    if (!this.hostId) {
      this.hostId = client.id;
      if (typeof data.mapId==='string' && mapFor(data.mapId)?.id===data.mapId) this.mapId=data.mapId;
    }
    if (this.started && this.world) {
      // The hub stays open: late arrivals slip into the running world.
      Sim.addPlayer(this.world, { id: client.id, name: client.name, loadout: client.loadout });
    }
    this.welcome(client);
    return null;
  }

  disconnect(client) {
    if (!client.token || !this.started) return this.leave(client.id);
    Sim.applyInput(this.world, client.id, {});
    const player = this.world.players.get(client.id);
    player.offline = true;
    player.aid = 0;
    client.expiry = setTimeout(() => this.leave(client.id), this.hub.reserveMs);
    if (this.party.delete(client)) this.portalState();
  }

  resume(client, token) {
    if (!this.started || typeof token !== 'string' || !token) return false;
    const prior = [...this.clients.values()].find(member => member.token === token);
    if (!prior) return false;
    // A broken Wi-Fi connection can still appear open on the server.
    clearTimeout(prior.expiry);
    prior.room = null;
    prior.ws.terminate();
    this.party.delete(prior);
    prior.avatarParts = null;
    Object.assign(client, { id: prior.id, room: this, name: prior.name, portalSync:prior.portalSync, ...appearance(prior), avatarParts: null, reconnect: true });
    this.clients.set(client.id, client);
    this.world.players.get(client.id).offline = false;
    this.welcome(client, true);
    return true;
  }

  portalState() {
    if (!this.party.size) this.destination = null;
    this.broadcast({ t: 'portal', capacity: this.arenaCapacity, ...(this.destination || { mapId: this.mapId, difficulty: this.difficulty }),
      players: [...this.party].map(p => ({ id: p.id, name: p.name, ready: p.ready, loadout: p.loadout, avatar: appearance(p).avatar })) });
  }

  portal(client, message) {
    const fail = message => send(client.ws, { t: 'error', message });
    if (!this.started || this.mode !== 'hub') return fail('Enter a social hub first');
    const leader = this.party.values().next().value;
    switch (message.action) {
      case 'join':
        if (this.party.size >= this.arenaCapacity) return fail('The portal party is full');
        if (!leader) this.destination = { mapId: this.mapId, difficulty: this.difficulty };
        this.party.add(client);
        client.ready = false;
        break;
      case 'leave':
        this.party.delete(client);
        break;
      case 'ready':
        if (!this.party.has(client)) return fail('Join the party first');
        client.ready = !client.ready;
        break;
      case 'configure':
        if (leader !== client) return fail('Only the party leader can change the portal');
        if (mapFor(message.mapId).id !== message.mapId ||
            typeof message.difficulty !== 'string' || !Object.hasOwn(Sim.DIFFICULTY, message.difficulty)) {
          return fail('Choose a battlefield and difficulty');
        }
        this.destination = { mapId: message.mapId, difficulty: message.difficulty,
          activity: ['dungeon','raid'].includes(message.activity) ? message.activity : 'arena' };
        for (const member of this.party) member.ready = false;
        break;
      case 'launch': {
        if (leader !== client) return fail('Only the party leader can launch');
        const party = [...this.party];
        if (party.some(c => !c.ready || c.ws.readyState !== WebSocket.OPEN)) return fail('Waiting for the party');
        const arena = new Room(newCode(this.hub.rooms), this.hub);
        Object.assign(arena, this.destination, { mode: 'coop' });
        this.hub.rooms.set(arena.code, arena);
        this.party.clear();
        for (const member of party) {
          this.leave(member.id);
          arena.join(member, { ...member, lobbyVersion: this.sync.enabled ? 27 : undefined });
        }
        arena.sync.launchParty(leader);
        break;
      }
      default: return fail('Unknown portal action');
    }
    this.portalState();
  }

  leave(id) {
    const client = this.clients.get(id);
    if (!client) return;
    clearTimeout(client.expiry);
    client.room = null;
    this.clients.delete(id);
    this.sync.rosterChanged();
    if (this.party.delete(client)) this.portalState();
    if (this.world) Sim.removePlayer(this.world, id);
    if (this.hostId === id) this.hostId = this.clients.keys().next().value || null;
    if (this.clients.size === 0) {
      this.stop();
      this.hub.rooms.delete(this.code);
      return;
    }
    this.broadcast({ t: 'left', id });
    if (this.hostId) this.broadcast({ t: 'host', hostId: this.hostId });
    if (!this.started) this.lobby();
  }

  configure(client, message) {
    if (client.id !== this.hostId || this.started || this.sync.departing()) return;
    const before = [this.mapId, this.difficulty, this.mode];
    if (!this.started) {
      if (typeof message.mapId === 'string' && mapFor(message.mapId).id === message.mapId) {
        this.mapId = message.mapId;
      }
      if (message.mode === 'coop' && this.clients.size > this.arenaCapacity) {
        this.lobby();
        return send(client.ws, { t: 'error', message: 'The arena allows up to ' + this.arenaCapacity + ' players. Use the hub portal to form a party.' });
      }
      if (typeof message.difficulty === 'string' && Object.hasOwn(Sim.DIFFICULTY, message.difficulty)) this.difficulty = message.difficulty;
      if (message.mode === 'hub' || message.mode === 'coop') this.mode = message.mode;
      if (this.sync.enabled && (before[0] !== this.mapId || before[1] !== this.difficulty || before[2] !== this.mode)) this.sync.cancel(true);
    }
    this.lobby();
  }

  ready(client, value) {
    this.sync.ready(client, value);
  }

  start(client) {
    if (client.id !== this.hostId) return send(client.ws, { t: 'error', message: 'Only the host can start' });
    if (this.started) return;
    const seed = crypto.randomBytes(4).readUInt32LE(0) || 1;
    this.world = Sim.createWorld({ town: this.mode === 'hub', map: mapFor(this.mapId), difficulty: this.difficulty, seed, activity:this.activity });
    // Terrain is fixed to the exported layout; encounters retain the room seed.
    if(!this.world.navigation?.capital && this.world.activity!=='dungeon' && solids[this.mapId]){
      if(!navigation.has(this.mapId))navigation.set(this.mapId,createNavigation(solids[this.mapId]));
      this.world.navigation=navigation.get(this.mapId);
    }
    for (const member of this.clients.values()) {
      Sim.addPlayer(this.world, { id: member.id, name: member.name, loadout: member.loadout });
    }
    // The hub is a peaceful shared space: no waves, late join allowed.
    if (this.mode === 'coop') Sim.startRun(this.world);
    this.started = true;
    this.tickCount = 0;
    this.broadcast({
      t: 'started', appearances: [...this.clients.values()].map(p=>({id:p.id,...appearance(p)})), mode: this.mode, serverTime:Date.now(), skies:this.world.skies, seed, mapId: this.mapId, difficulty: this.difficulty,
      activity: this.world.activity,
      tickRate: 1000 / TICK_MS,
    });
    this.timer = setInterval(() => this.tick(), TICK_MS);
    if (this.mode === 'hub') this.portalState();
  }

  input(client, message) {
    if (!this.started || !this.world) return;
    Sim.applyInput(this.world, client.id, message);
  }

  social(client,{action,target,offer}) {
    const now=Date.now();
    if(!this.started || !this.world || now-(client.lastSocial||0)<350)return;
    client.lastSocial=now;
    const other=this.clients.get(target);
    if(!other || other===client || other.expiry)return;
    const a=this.world.players.get(client.id), b=this.world.players.get(target);
    if(!a||!b)return;
    const outgoing={t:'social',action,id:client.id,name:client.name};
    if(action==='invite' && this.mode==='hub' && this.party.has(client)){
      send(other.ws,outgoing);
    }else if(action==='trade' && this.mode==='coop' && this.world.activity!=='arena'){
      const id=crypto.randomUUID();
      client.offer={id,target,from:a.relic,to:b.relic,until:now+30000};
      send(other.ws,{...outgoing,offer:id,from:a.relic,to:b.relic});
    }else if(action==='accept' && this.mode==='coop'){
      const pending=other.offer;
      if(!pending || pending.target!==client.id || pending.id!==offer || pending.until<now ||
        pending.from!==b.relic || pending.to!==a.relic)return send(client.ws,{t:'error',message:'Trade expired'});
      [a.relic,b.relic]=[b.relic,a.relic];
      other.offer=client.offer=null;
      for(const member of [other,client])send(member.ws,{t:'social',action:'swapped'});
    }
  }

  chat(client, message) {
    const now = Date.now();
    if (client.lastChat && now - client.lastChat < 400) return; // simple anti-spam
    client.lastChat = now;
    const text = String(message.text == null ? '' : message.text)
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .trim()
      .slice(0, 140);
    if (!text) return;
    const line={ t: 'chat', id: client.id, name: client.name, text };
    if(message.party && this.mode==='hub'){
      if(!this.party.has(client))return send(client.ws,{t:'error',message:'Join a portal party first'});
      for(const member of this.party)send(member.ws,{...line,party:true});
    }else this.broadcast(line);
  }

  tick() {
    if (!this.world || [...this.clients.values()].every(c => c.expiry)) return;
    Sim.step(this.world, TICK_DT);
    this.tickCount++;
    if (this.tickCount % SNAPSHOT_EVERY === 0) this.broadcast({ t: 'snap', ...Sim.snapshot(this.world) });
  }

  stop() {
    this.sync.cancel();
    for (const client of this.clients.values()) clearTimeout(client.expiry);
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.started = false;
    this.world = null;
  }
}

function createGameServer(options = {}) {
  const file=options.guildFile;
  const guild=require('../3d/net/host.js').createGuildService((p,m)=>send(p.ws,m),
    file && fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):[],groups=>{
      if(!file)return;
      fs.writeFileSync(file+'.tmp',JSON.stringify(groups),{mode:0o600});
      fs.renameSync(file+'.tmp',file);
    });
  const rooms = new Map();
  const hub = { rooms, reserveMs: options.reserveMs ?? 30000 };
  const apkPath = options.apkPath || path.join(__dirname, '..', 'android', 'build', 'outputs', 'apk', 'release', 'dragonknight-android-release.apk');
  const buildFile = path.join(__dirname, '..', 'android', 'build.gradle');
  let apkCache = null;

  function apkInfo() {
    const stat = fs.statSync(apkPath);
    if (!apkCache || apkCache.path !== apkPath || apkCache.mtime !== stat.mtimeMs) {
      apkCache = {
        path: apkPath, mtime: stat.mtimeMs, size: stat.size,
        sha256: crypto.createHash('sha256').update(fs.readFileSync(apkPath)).digest('hex'),
      };
    }
    return apkCache;
  }
  function readVersion() {
    try {
      const text = fs.readFileSync(buildFile, 'utf8');
      const code = Number((text.match(/versionCode\s+(\d+)/) || [])[1]) || 0;
      const name = (text.match(/versionName\s+'([^']+)'/) || [])[1] || '0.0.0';
      return { versionCode: code, versionName: name };
    } catch (error) {
      return { versionCode: 0, versionName: '0.0.0' };
    }
  }

  const httpServer = http.createServer((req, res) => {
    const url = req.url || '/';
    if (url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
      return;
    }
    if (url === '/update.json') {
      const version = readVersion();
      let apk = null;
      try { apk = apkInfo(); } catch (error) { /* no APK built yet */ }
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({
        versionCode: version.versionCode, versionName: version.versionName,
        apk: apk ? 'Dragonknight.apk' : null,
        size: apk ? apk.size : 0, sha256: apk ? apk.sha256 : '',
        notes: 'Dragonknight Android release',
      }));
      return;
    }
    if (url === '/Dragonknight.apk') {
      let apk;
      try { apk = apkInfo(); } catch (error) {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('APK not built yet');
        return;
      }
      res.writeHead(200, {
        'content-type': 'application/vnd.android.package-archive',
        'content-length': apk.size,
      });
      fs.createReadStream(apkPath).pipe(res);
      return;
    }
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('Dragonknight co-op server\n');
  });
  const wss = new WebSocketServer({ server: httpServer, path: '/ws', maxPayload: MAX_MESSAGE });

  // Wi-Fi can disappear without a TCP close. Bound stale sessions so the
  // normal disconnect/reservation path also runs for silent drops.
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      if (ws.awaitingPong) ws.terminate();
      else { ws.awaitingPong = true; ws.ping(); }
    }
  }, 6000);
  heartbeat.unref();
  wss.once('close', () => clearInterval(heartbeat));
  wss.on('connection', ws => {
    ws.on('pong', () => { ws.awaitingPong = false; });
    const client = {
      id: crypto.randomBytes(4).toString('hex'), ws, room: null,
      windowStart: Date.now(), count: 0,
    };
    const allowed = () => {
      const now = Date.now();
      if (now - client.windowStart > 1000) { client.windowStart = now; client.count = 0; }
      return ++client.count <= MAX_MESSAGES_PER_SECOND;
    };
    ws.on('message', raw => {
      if (!allowed()) return;
      let message;
      try { message = JSON.parse(String(raw)); }
      catch (error) { return send(ws, { t: 'error', message: 'Invalid message' }); }
      if (!message || typeof message !== 'object' || typeof message.t !== 'string') return;
      handle(client, message, hub);
    });
    ws.on('close', () => { if (client.room) client.room.disconnect(client); });
    ws.on('error', () => {});
  });

  function handle(client, message, hub) {
    switch (message.t) {
      case 'rooms': {
        const rooms = [];
        for (const room of hub.rooms.values()) {
          const listing = room.listing;
          if (listing) rooms.push(listing);
          if (rooms.length === 24) break;
        }
        return send(client.ws, { t: 'rooms', rooms });
      }
      case 'skies': return Sim.skies.apply(client.room,client,message.settings,Date.now());
      case 'portal': return client.room?.portal(client, message);
      case 'resume':
        if (client.room || !hub.rooms.get(message.room)?.resume(client, message.token)) {
          send(client.ws, { t: 'error', message: 'Rejoin expired. Join another room.' });
        }
        return;
      case 'join': {
        if (client.room) return send(client.ws, { t: 'error', message: 'Already in a room' });
        let code = typeof message.room === 'string' ? message.room.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) : '';
        if (!code) code = newCode(hub.rooms);
        let room = hub.rooms.get(code);
        if (message.fromList && !room?.listing) return send(client.ws, { t: 'error', message: 'Room unavailable. Refresh the list.' });
        if (!room) { room = new Room(code, hub, message.listed === true); hub.rooms.set(code, room); }
        const error = room.join(client, message);
        if (error) send(client.ws, { t: 'error', message: error });
        return;
      }
      case 'rename': return renameHero(client, message.name);
      case 'hero': return changeHero(client, message);
      case 'avatar': if (client.room) receiveAvatar(client.room, client, message); return;
      case 'configure': if (client.room) client.room.configure(client, message); return;
      case 'guild': return guild(client,message);
      case 'emote': return client.room?.sync.emote(client, message.kind);
      case 'ready': if (client.room) client.room.ready(client, message.value); return;
      case 'start': return client.room?.sync.requestStart(client);
      case 'input': if (client.room) client.room.input(client, message); return;
      case 'chat': if (client.room) client.room.chat(client, message); return;
      case 'social': return client.room?.social(client,message);
      case 'leave':
        if (client.room) { client.room.leave(client.id); client.room = null; }
        return;
      case 'ping': send(client.ws, { t: 'pong', time: Number(message.time) || 0, serverTime: Date.now() }); return;
      default: send(client.ws, { t: 'error', message: 'Unknown message' });
    }
  }

  function listen(port = 8787, host = '0.0.0.0') {
    return new Promise((resolve, reject) => {
      httpServer.once('error', reject);
      httpServer.listen(port, host, () => resolve(httpServer.address().port));
    });
  }

  function close() {
    for (const room of rooms.values()) room.stop();
    rooms.clear();
    return new Promise(resolve => {
      wss.close(() => {
        if (!httpServer.listening) return resolve();
        httpServer.close(() => resolve());
      });
    });
  }

  return { httpServer, wss, rooms, listen, close };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 8787;
  const server = createGameServer({guildFile:process.env.DK_GUILD_FILE || path.join(require('node:os').homedir(),'.dragonknight-guilds.json')});
  server.listen(port).then(actual => {
    console.log('Dragonknight co-op server on ws://localhost:' + actual + '/ws');
    if (process.env.DK_LAN_DISCOVERY === '0') return;
    const { Bonjour } = require('bonjour-service');
    const name = `Dragonknight on ${require('node:os').hostname().slice(0, 35)} (${actual})`;
    const warn = error => console.warn('Nearby discovery unavailable:', error.message);
    const bonjour = new Bonjour({}, warn);
    const service = bonjour.publish({ name, type: 'dragonknight', port: actual, txt: { protocol: '1' } });
    service.on('error', warn);
    service.on('up', () => console.log('Nearby discovery: ' + name));

    function shutdown() {
      const timeout = setTimeout(() => process.exit(0), 1000);
      bonjour.unpublishAll(() => {
        clearTimeout(timeout);
        bonjour.destroy();
        process.exit(0);
      });
    }
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  });
}

module.exports = { createGameServer, Room };
