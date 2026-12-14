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
  constructor(code, hub) {
    this.code = code;
    this.hub = hub;
    this.clients = new Map();
    this.hostId = null;
    this.mapId = 'highland';
    this.difficulty = 'Normal';
    this.mode = 'hub';
    this.started = false;
    this.world = null;
    this.timer = null;
    this.tickCount = 0;
  }

  broadcast(message) {
    const text = JSON.stringify(message);
    for (const client of this.clients.values()) {
      if (client.ws.readyState === WebSocket.OPEN) client.ws.send(text);
    }
  }

  lobby() {
    this.broadcast({
      t: 'lobby', room: this.code, hostId: this.hostId,
      mapId: this.mapId, difficulty: this.difficulty, mode: this.mode, started: this.started,
      maxPlayers: this.mode === 'hub' ? MAX_HUB_PLAYERS : MAX_PLAYERS,
      players: [...this.clients.values()].map(client => ({
        id: client.id, name: client.name, ready: client.ready, loadout: client.loadout,
      })),
    });
  }

  join(client, data) {
    const hub = this.mode === 'hub';
    if (this.started && !hub) return 'Match already started';
    if (this.clients.size >= (hub ? MAX_HUB_PLAYERS : MAX_PLAYERS)) return 'Room is full';
    client.name = cleanName(data.name);
    client.loadout = typeof data.loadout === 'string' ? data.loadout.slice(0, 24) : 'classic';
    client.ready = false;
    client.room = this;
    this.clients.set(client.id, client);
    if (!this.hostId) this.hostId = client.id;
    send(client.ws, { t: 'joined', id: client.id, room: this.code, hostId: this.hostId });
    if (this.started && this.world) {
      // The hub stays open: late arrivals slip into the running world.
      Sim.addPlayer(this.world, { id: client.id, name: client.name, loadout: client.loadout });
      send(client.ws, {
        t: 'started', mode: this.mode, mapId: this.mapId, difficulty: this.difficulty,
        seed: this.world.seed, tickRate: 1000 / TICK_MS, late: true,
      });
    } else {
      this.lobby();
    }
    return null;
  }

  leave(id) {
    const client = this.clients.get(id);
    if (!client) return;
    this.clients.delete(id);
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
    if (client.id !== this.hostId) return;
    if (!this.started) {
      if (typeof message.mapId === 'string' && mapFor(message.mapId).id === message.mapId) {
        this.mapId = message.mapId;
      }
      if (Sim.DIFFICULTY[message.difficulty]) this.difficulty = message.difficulty;
      if (message.mode === 'hub' || message.mode === 'coop') this.mode = message.mode;
    }
    this.lobby();
  }

  ready(client) {
    if (this.started) return;
    client.ready = !client.ready;
    this.lobby();
  }

  start(client) {
    if (client.id !== this.hostId) return send(client.ws, { t: 'error', message: 'Only the host can start' });
    if (this.started) return;
    const seed = crypto.randomBytes(4).readUInt32LE(0) || 1;
    this.world = Sim.createWorld({ map: mapFor(this.mapId), difficulty: this.difficulty, seed });
    for (const member of this.clients.values()) {
      Sim.addPlayer(this.world, { id: member.id, name: member.name, loadout: member.loadout });
    }
    // The hub is a peaceful shared space: no waves, late join allowed.
    if (this.mode === 'coop') Sim.startRun(this.world);
    this.started = true;
    this.tickCount = 0;
    this.broadcast({
      t: 'started', mode: this.mode, seed, mapId: this.mapId, difficulty: this.difficulty,
      tickRate: 1000 / TICK_MS,
    });
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  input(client, message) {
    if (!this.started || !this.world) return;
    Sim.applyInput(this.world, client.id, message);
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
    this.broadcast({ t: 'chat', id: client.id, name: client.name, text });
  }

  tick() {
    if (!this.world) return;
    Sim.step(this.world, TICK_DT);
    this.tickCount++;
    if (this.tickCount % SNAPSHOT_EVERY === 0) this.broadcast({ t: 'snap', ...Sim.snapshot(this.world) });
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.started = false;
    this.world = null;
  }
}

function createGameServer(options = {}) {
  const rooms = new Map();
  const hub = { rooms };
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

  wss.on('connection', ws => {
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
    ws.on('close', () => { if (client.room) client.room.leave(client.id); client.room = null; });
    ws.on('error', () => {});
  });

  function handle(client, message, hub) {
    switch (message.t) {
      case 'join': {
        if (client.room) return send(client.ws, { t: 'error', message: 'Already in a room' });
        let code = String(message.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
        if (!code) code = newCode(hub.rooms);
        let room = hub.rooms.get(code);
        if (!room) { room = new Room(code, hub); hub.rooms.set(code, room); }
        const error = room.join(client, message);
        if (error) send(client.ws, { t: 'error', message: error });
        return;
      }
      case 'configure': if (client.room) client.room.configure(client, message); return;
      case 'ready': if (client.room) client.room.ready(client); return;
      case 'start': if (client.room) client.room.start(client); return;
      case 'input': if (client.room) client.room.input(client, message); return;
      case 'chat': if (client.room) client.room.chat(client, message); return;
      case 'leave':
        if (client.room) { client.room.leave(client.id); client.room = null; }
        return;
      case 'ping': send(client.ws, { t: 'pong', time: Number(message.time) || 0 }); return;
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
  const server = createGameServer();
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
