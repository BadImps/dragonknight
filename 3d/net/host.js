'use strict';
/* ============================================================
   Phone-hosted co-op rooms.
   The host's WebView owns the authoritative simulation; the
   native HostServer only relays WebSocket text frames.
   Protocol messages match server/index.js.
   ============================================================ */
(function (root) {
  const TICK_MS = 50;
  const TICK_DT = TICK_MS / 1000;
  const SNAPSHOT_EVERY = 2;
  const MAX_PLAYERS = 4;
  const MAX_HUB_PLAYERS = 4;
  const MAX_MESSAGES_PER_SECOND = 60;
  const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const AVATAR_CHUNK_LENGTH = 3000;
  const AVATAR_MAX_LENGTH = 7200;
  const AVATAR_MAX_CHUNKS = 3;
  const AVATAR_DATA = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
  const AVATAR_PRESET = /^portraits\/(?:(?:classic|auric|auricf|scout|sentinel|wolf|dragon|stag|bat|crab|scorpion|golem|phoenix|storm|boar)|classes\/(?:knight|reaver|rogue|archer|mage))\.webp$/;

  // Only public, bounded visual fields cross the wire. Inventory, saves and
  // combat statistics stay on the owner's device.
  function appearance(data) {
    const number = (n, max) => Number.isInteger(n) && n > 0 && n <= max ? n : 0;
    const loadout = ['classic','auric','auricf','scout','sentinel'].includes(data.loadout) ? data.loadout : 'classic';
    const look = {};
    for (const [key,max] of Object.entries({gender:1,style:8,skin:5,hair:9,armor:5})) look[key]=number(data.look?.[key],max);
    const bag = [];
    for (const slot of [0,1,3]) {
      const item = Array.isArray(data.bag) && data.bag.find(i => i?.slot === slot && i.worn === true);
      if (item) bag.push({slot, worn:true, tier:number(item.tier,5), element:number(item.element,2), upgrade:number(item.upgrade,15)});
    }
    const raw = typeof data.avatar === 'string' ? data.avatar : '';
    const avatar = raw.length <= AVATAR_MAX_LENGTH && AVATAR_DATA.test(raw) ? raw : AVATAR_PRESET.test(raw) ? raw : '';
    return {loadout, look, bag, showHelmet:data.showHelmet===true, finish:number(data.finish,3), level:number(data.level,1000) || 1, avatar:avatar || 'portraits/'+loadout+'.webp'};
  }

  // Custom portraits are downscaled on the client and sent in ordered chunks
  // so no single frame exceeds the relay limits. Only a complete, bounded image
  // replaces the current portrait.
  function receiveAvatar(room, client, message) {
    if (!room || !client || room.clients.get(client.id) !== client) return;
    if (room.started && room.mode !== 'hub') return;
    if (room.sync.departing()) return;
    const { index, total, data } = message;
    if (!Number.isInteger(index) || !Number.isInteger(total) || total < 1 || total > AVATAR_MAX_CHUNKS || index < 0 || index >= total) return;
    if (typeof data !== 'string' || !data.length || data.length > AVATAR_CHUNK_LENGTH) return;
    if (index === 0) client.avatarParts = { total, parts: [] };
    const parts = client.avatarParts;
    if (!parts || parts.total !== total || index !== parts.parts.length) return;
    parts.parts.push(data);
    const length = parts.parts.reduce((sum, part) => sum + part.length, 0);
    if (length > AVATAR_MAX_LENGTH) { client.avatarParts = null; return; }
    if (parts.parts.length < total) return;
    const avatar = parts.parts.join('');
    client.avatarParts = null;
    if (avatar.length > AVATAR_MAX_LENGTH || !AVATAR_DATA.test(avatar)) return;
    client.avatar = avatar;
    if (!room.started) room.lobby();
    else room.broadcast({ t: 'appearance', players: [...room.clients.values()].map(p => ({ id: p.id, ...appearance(p) })) });
    if (room.mode === 'hub' && typeof room.portalState === 'function') room.portalState();
  }

  // Only the sending connection can change its own lobby name.
  function renameHero(client, value) {
    const room=client.room;
    if(!room || room.started || room.clients.get(client.id)!==client || typeof value!=='string')return;
    const name=value.trim();
    if(!name || name.length>18 || name===client.name || /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f]/.test(name))return;
    client.name=name;
    room.lobby();
  }

  function changeHero(client, data) {
    const room = client.room;
    if (!room || room.started || room.sync.departing()) return;
    room.sync.cancel();
    Object.assign(client, appearance(data), {ready:false, emote:null});
    client.avatarParts = null;
    room.lobby();
  }

  // One room clock controls both the five-second countdown and the portal walk.
  // Phone and Node hosts share this implementation. Legacy rooms still accept
  // the original explicit host start until a 2.7 client joins.
  function createLobbySync(room, timers, now = Date.now) {
    let enabled = false, countdown = null, timeout = null;
    const allReady = () => room.clients.size > 0 && [...room.clients.values()].every(p => p.ready);
    const departing = () => !!countdown && now() >= countdown.endsAt;
    function cancel(resetAll = false) {
      if (timeout != null) timers.clearTimeout(timeout);
      timeout = null;
      countdown = null;
      if (resetAll) for (const p of room.clients.values()) p.ready = false;
    }
    function rosterChanged() {
      if (countdown) cancel(true);
    }
    function schedule() {
      if (countdown || room.started || !allReady()) return;
      const endsAt = now() + 5000;
      const token = countdown = { endsAt, launchAt: endsAt + 3500 };
      for (const p of room.clients.values()) p.emote = null;
      timeout = timers.setTimeout(() => {
        if (countdown !== token) return;
        cancel();
        const leader = room.clients.get(room.hostId);
        if (leader && !room.started && allReady()) room.start(leader);
      }, 8500);
    }
    function ready(player, value) {
      if (room.started || departing()) return;
      const next = typeof value === 'boolean' ? value : !player.ready;
      if (next === player.ready) return;
      player.ready = next;
      if (!next) cancel();
      if (enabled && room.clients.size > 1 && allReady()) schedule();
      room.lobby();
    }
    function requestStart(player) {
      if (!enabled) return room.start(player);
      if (room.started || player.id !== room.hostId || !allReady() || countdown) return;
      schedule();
      room.lobby();
    }
    const allowed = new Set(['wave', 'dance', 'salute', 'cheer']);
    function emote(player, kind) {
      if (!enabled || room.started || countdown || !allowed.has(kind)) return;
      const at = now();
      if (player.emote && at - player.emote.at < 320) return;
      player.emote = { kind, at };
      // The sender cannot nominate another player's id or provide a timestamp.
      room.broadcast({ t: 'emote', id: player.id, ...player.emote });
    }
    function join(player, data) {
      player.portalSync = data.portalSync === true;
      if (data.lobbyVersion === 27) enabled = true;
      player.emote = null;
      rosterChanged();
    }
    function launchParty(leader) {
      // Older clients cannot return to the lobby during a town transfer.
      if (!enabled || ![...room.clients.values()].every(p=>p.portalSync)) return room.start(leader);
      for (const member of room.clients.values()) member.ready = true;
      requestStart(leader);
      room.lobby();
    }
    function snapshot() {
      return enabled ? { lobbyVersion: 27, serverTime: now(), countdown } : {};
    }
    function activeEmote(p) {
      return p.emote && now() - p.emote.at < 3800 ? p.emote : undefined;
    }
    return { join, ready, emote, launchParty, snapshot, activeEmote, departing, requestStart, cancel, rosterChanged,
      get enabled() { return enabled; } };
  }

  // Identity is a private per-server hero token. Never send it in roster data.
  function createGuildService(deliver, initial=[], persist=()=>{}){
    let groups=initial;
    const groupOf=key=>groups.find(g=>g.members.some(m=>m.key===key));
    function notify(p,error=''){
      const g=groupOf(p.guildKey), invite=p.guildInvite;
      const pending=!g && invite && invite.until>Date.now() && groups.includes(invite.group)
        && invite.group.members[0].key===invite.leader;
      deliver(p,{t:'guild',error,group:g?{name:g.name,leader:g.members[0].key===p.guildKey,
        members:g.members.map(m=>m.name)}:null,invite:pending?invite.group.name:null,
        eligible:g && g.members[0].key===p.guildKey ? [...p.room.clients.values()]
          .filter(x=>x.guildKey && !groupOf(x.guildKey)).map(x=>x.id):[]});
    }
    return (p,msg)=>{
      const room=p.room;
      if(!room || room.clients.get(p.id)!==p)return;
      if(msg.action==='sync'){
        if(typeof msg.key!=='string' || !/^[a-f0-9]{32}$/.test(msg.key))return;
        if(p.guildKey!==msg.key)p.guildInvite=null;
        p.guildKey=msg.key;
      }
      if(!p.guildKey)return;
      const g=groupOf(p.guildKey), member={key:p.guildKey,name:p.name};
      const before=groups;
      switch(msg.action){
        case 'refresh':return notify(p);
        case 'sync':break;
        case 'create':{
          const name=typeof msg.name==='string'?msg.name.trim():'';
          if(g || name.length<3 || name.length>24 || groups.some(x=>x.name.toLowerCase()===name.toLowerCase()))
            return notify(p,'Choose a unique name of 3–24 characters.');
          groups=[...groups,{name,members:[member]}];break;
        }
        case 'invite':{
          const target=room.clients.get(msg.id);
          if(!g || g.members[0].key!==p.guildKey || !target?.guildKey || groupOf(target.guildKey) || g.members.length>=10)
            return notify(p,'Cannot invite this player.');
          if(target.guildInvite?.until>Date.now() && groups.includes(target.guildInvite.group))
            return notify(p,'This player has a pending invitation.');
          target.guildInvite={group:g,leader:p.guildKey,until:Date.now()+120000};
          notify(target);return notify(p,'Invitation sent.');
        }
        case 'decline':p.guildInvite=null;return notify(p);
        case 'accept':{
          const i=p.guildInvite;
          if(g || !i || i.until<=Date.now() || !groups.includes(i.group) || i.group.name!==msg.name ||
             i.group.members[0].key!==i.leader || i.group.members.length>=10)
            return notify(p,'Invitation expired or guild full.');
          groups=groups.map(x=>x===i.group?{...x,members:[...x.members,member]}:x);break;
        }
        case 'leave':
          if(!g)return notify(p);
          groups=groups.map(x=>x===g?{...x,members:x.members.filter(m=>m.key!==p.guildKey)}:x).filter(x=>x.members.length);break;
        default:return;
      }
      if(groups!==before){
        try{persist(groups);}catch{groups=before;return notify(p,'Guild could not be saved.');}
        p.guildInvite=null;
        for(const x of room.clients.values()){
          const i=x.guildInvite;
          if(i && before.includes(i.group))i.group=groups.find(y=>y.name===i.group.name);
        }
      }
      for(const x of room.clients.values())if(x.guildKey)notify(x);
    };
  }

  function create(options = {}) {
    const Sim = options.sim || root.GameSim;
    const maps = options.maps || root.GameMaps?.MAPS || [];
    const transport = options.transport;
    // WebView requires the Window receiver for its timer methods.
    const timers = options.timers || globalThis;
    const random = options.random || (() => root.crypto.getRandomValues(new Uint32Array(1))[0]/4294967296);
    if (!Sim || !transport) throw new Error('CoopHost needs a simulation and transport');

    const mapFor = id => maps.find(map => map.id === id) || maps[0];
    const cleanName = name => String(name == null ? '' : name)
      .replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 18) || 'Knight';
    const newCode = rooms => {
      let code;
      do {
        code = Array.from({ length: 4 }, () => CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)]).join('');
      } while (rooms.has(code));
      return code;
    };
    // A resumed player keeps their game id but speaks through a new socket.
    const send = (client, message) => {
      if (client && client.open) transport.send(client.peer || client.id, JSON.stringify(message));
    };
    const guild = createGuildService(send);
    const rooms = new Map();
    const hub = { rooms, reserveMs: options.reserveMs ?? 30000 };
    const peers = new Map();

    class Room {
      constructor(code, listed = false) {
        this.code = code;
        this.clients = new Map();
        this.listed = listed;
        this.party = new Set();
        this.destination = null;
        this.hostId = null;
        this.mapId = maps[0]?.id || 'highland';
        this.difficulty = 'Normal';
        this.mode = 'hub';
        this.activity = 'arena';
        this.started = false;
        this.world = null;
        this.timer = null;
        this.tickCount = 0;
        this.sync = createLobbySync(this, timers, options.now);
      }

      broadcast(message) {
        for (const client of this.clients.values()) send(client, message);
      }

      lobby() {
        this.broadcast({
          t: 'lobby', room: this.code, hostId: this.hostId, ...this.sync.snapshot(),
          mapId: this.mapId, difficulty: this.difficulty, mode: this.mode, started: this.started,
          maxPlayers: this.mode === 'hub' ? MAX_HUB_PLAYERS : MAX_PLAYERS,
          players: [...this.clients.values()].map(client => ({
            id: client.id, name: client.name, ready: client.ready, ...appearance(client), emote: this.sync.activeEmote(client),
          })),
        });
      }

      get listing() {
        const capacity = this.mode === 'hub' ? MAX_HUB_PLAYERS : MAX_PLAYERS;
        if (!this.listed || this.clients.size >= capacity || (this.started && this.mode === 'coop')) return null;
        return { room: this.code, mode: this.mode, mapId: this.mapId, difficulty: this.difficulty,
          count: this.clients.size, capacity };
      }

      welcome(client, resumed = false) {
        if (client.reconnect) client.token = Array.from({ length: 24 },
          () => CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)]).join('');
        send(client, { t: 'joined', id: client.id, room: this.code, hostId: this.hostId, token: client.token, resumed });
        if (!this.started) return this.lobby();
        send(client, {
          t: 'started', appearances: [...this.clients.values()].map(p=>({id:p.id,...appearance(p)})), mode: this.mode, serverTime:Date.now(), skies:this.world.skies, mapId: this.mapId, difficulty: this.difficulty,
          activity: this.world.activity, seed: this.world.seed,
          tickRate: 1000 / TICK_MS, late: true, resumed,
        });
        if (this.mode === 'hub') {
          // Late arrivals need the existing outfits and vice versa, once per join.
          this.broadcast({t:'appearance',players:[...this.clients.values()].map(p=>({id:p.id,...appearance(p)}))});
          this.portalState();
        }
      }

      join(client, data) {
        const hubMode = this.mode === 'hub';
        if (this.started && !hubMode) return 'Match already started';
        if (this.clients.size >= (hubMode ? MAX_HUB_PLAYERS : MAX_PLAYERS)) return 'Room is full';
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
          Sim.addPlayer(this.world, { id: client.id, name: client.name, loadout: client.loadout });
        }
        this.welcome(client);
        return null;
      }

      disconnect(client) {
        if (!client.token || !this.started) return this.leave(client.id);
        Sim.applyInput(this.world, client.id, {});
        const player = this.world.players.get(client.id);
        if (player) { player.offline = true; player.aid = 0; }
        client.expiry = timers.setTimeout(() => this.leave(client.id), hub.reserveMs);
        if (this.party.delete(client)) this.portalState();
      }

      resume(client, token) {
        if (!this.started || typeof token !== 'string' || !token) return false;
        const prior = [...this.clients.values()].find(member => member.token === token);
        if (!prior) return false;
        timers.clearTimeout(prior.expiry);
        prior.room = null;
        prior.open=false;
        transport.close(prior.peer);
        this.party.delete(prior);
        prior.avatarParts = null;
        Object.assign(client, { id: prior.id, room: this, name: prior.name, portalSync:prior.portalSync, ...appearance(prior), avatarParts: null, reconnect: true });
        this.clients.set(client.id, client);
        if (this.world.players.get(client.id)) this.world.players.get(client.id).offline = false;
        this.welcome(client, true);
        return true;
      }

      portalState() {
        if (!this.party.size) this.destination = null;
        this.broadcast({ t: 'portal', capacity:MAX_PLAYERS, ...(this.destination || { mapId: this.mapId, difficulty: this.difficulty }),
          players: [...this.party].map(p => ({ id: p.id, name: p.name, ready: p.ready, loadout: p.loadout, avatar: appearance(p).avatar })) });
      }

      portal(client, message) {
        const fail = text => send(client, { t: 'error', message: text });
        if (!this.started || this.mode !== 'hub') return fail('Enter a social hub first');
        const leader = this.party.values().next().value;
        switch (message.action) {
          case 'join':
            if (this.party.size >= MAX_PLAYERS) return fail('The portal party is full');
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
            if (!mapFor(message.mapId) || mapFor(message.mapId).id !== message.mapId ||
                typeof message.difficulty !== 'string' || !Object.hasOwn(Sim.DIFFICULTY, message.difficulty)) {
              return fail('Choose a battlefield and difficulty');
            }
            this.destination = { mapId: message.mapId, difficulty: message.difficulty,
              activity: ['dungeon', 'raid'].includes(message.activity) ? message.activity : 'arena' };
            for (const member of this.party) member.ready = false;
            break;
          case 'launch': {
            if (leader !== client) return fail('Only the party leader can launch');
            const party = [...this.party];
            if (party.some(c => !c.ready || !c.open)) return fail('Waiting for the party');
            const arena = new Room(newCode(rooms));
            Object.assign(arena, this.destination, { mode: 'coop' });
            rooms.set(arena.code, arena);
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
        timers.clearTimeout(client.expiry);
        client.room = null;
        this.clients.delete(id);
        this.sync.rosterChanged();
        if (this.party.delete(client)) this.portalState();
        if (this.world) Sim.removePlayer(this.world, id);
        if (this.hostId === id) this.hostId = this.clients.keys().next().value || null;
        if (this.clients.size === 0) {
          this.stop();
          rooms.delete(this.code);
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
          if (typeof message.mapId === 'string' && mapFor(message.mapId)?.id === message.mapId) this.mapId = message.mapId;
          if (message.mode === 'coop' && this.clients.size > MAX_PLAYERS) {
            this.lobby();
            return send(client, { t: 'error', message: 'The arena allows up to ' + MAX_PLAYERS + ' players. Use the hub portal to form a party.' });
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
        if (client.id !== this.hostId) return send(client, { t: 'error', message: 'Only the host can start' });
        if (this.started) return;
        const seed = Math.floor(random() * 0xffffffff) || 1;
        this.world = Sim.createWorld({ town: this.mode === 'hub', map: mapFor(this.mapId), difficulty: this.difficulty, seed, activity: this.activity });
        for (const member of this.clients.values()) {
          Sim.addPlayer(this.world, { id: member.id, name: member.name, loadout: member.loadout });
        }
        if (this.mode === 'coop') Sim.startRun(this.world);
        this.started = true;
        this.tickCount = 0;
        this.broadcast({ t: 'started', appearances: [...this.clients.values()].map(p=>({id:p.id,...appearance(p)})), mode: this.mode, serverTime:Date.now(), skies:this.world.skies, seed, mapId: this.mapId,
          difficulty: this.difficulty, activity: this.world.activity, tickRate: 1000 / TICK_MS });
        this.timer = timers.setInterval(() => this.tick(), TICK_MS);
        if (this.mode === 'hub') this.portalState();
      }

      input(client, message) {
        if (!this.started || !this.world) return;
        Sim.applyInput(this.world, client.id, message);
      }

      social(client, { action, target, offer }) {
        const now = Date.now();
        if (!this.started || !this.world || now - (client.lastSocial || 0) < 350) return;
        client.lastSocial = now;
        const other = this.clients.get(target);
        if (!other || other === client || other.expiry) return;
        const a = this.world.players.get(client.id), b = this.world.players.get(target);
        if (!a || !b) return;
        const outgoing = { t: 'social', action, id: client.id, name: client.name };
        if (action === 'invite' && this.mode === 'hub' && this.party.has(client)) {
          send(other, outgoing);
        } else if (action === 'trade' && this.mode === 'coop' && this.world.activity !== 'arena') {
          const id = `${now}-${Math.floor(random() * 1e6)}`;
          client.offer = { id, target, from: a.relic, to: b.relic, until: now + 30000 };
          send(other, { ...outgoing, offer: id, from: a.relic, to: b.relic });
        } else if (action === 'accept' && this.mode === 'coop') {
          const pending = other.offer;
          if (!pending || pending.target !== client.id || pending.id !== offer || pending.until < now ||
              pending.from !== b.relic || pending.to !== a.relic) return send(client, { t: 'error', message: 'Trade expired' });
          [a.relic, b.relic] = [b.relic, a.relic];
          other.offer = client.offer = null;
          for (const member of [other, client]) send(member, { t: 'social', action: 'swapped' });
        }
      }

      chat(client, message) {
        const now = Date.now();
        if (client.lastChat && now - client.lastChat < 400) return;
        client.lastChat = now;
        const text = String(message.text == null ? '' : message.text)
          .replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 140);
        if (!text) return;
        const line = { t: 'chat', id: client.id, name: client.name, text };
        if (message.party && this.mode === 'hub') {
          if (!this.party.has(client)) return send(client, { t: 'error', message: 'Join a portal party first' });
          for (const member of this.party) send(member, { ...line, party: true });
        } else this.broadcast(line);
      }

      tick() {
        if (!this.world || [...this.clients.values()].every(c => c.expiry)) return;
        Sim.step(this.world, TICK_DT);
        this.tickCount++;
        if (this.tickCount % SNAPSHOT_EVERY === 0) this.broadcast({ t: 'snap', ...Sim.snapshot(this.world) });
      }

      stop() {
        this.sync.cancel();
        for (const client of this.clients.values()) timers.clearTimeout(client.expiry);
        if (this.timer) timers.clearInterval(this.timer);
        this.timer = null;
        this.started = false;
        this.world = null;
      }
    }

    function allowed(client) {
      const now = Date.now();
      if (now - client.windowStart > 1000) { client.windowStart = now; client.count = 0; }
      return ++client.count <= MAX_MESSAGES_PER_SECOND;
    }

    function handle(client, message) {
      switch (message.t) {
        case 'rooms': {
          const list = [];
          for (const room of rooms.values()) {
            const listing = room.listing;
            if (listing) list.push(listing);
            if (list.length === 24) break;
          }
          return send(client, { t: 'rooms', rooms: list });
        }
        case 'skies': return Sim.skies.apply(client.room,client,message.settings,Date.now());
        case 'portal': return client.room?.portal(client, message);
        case 'resume':
          if (client.room || !rooms.get(message.room)?.resume(client, message.token)) {
            send(client, { t: 'error', message: 'Rejoin expired. Join another room.' });
          }
          return;
        case 'join': {
          if (client.room) return send(client, { t: 'error', message: 'Already in a room' });
          const owner=client.peer===options.owner;
          const code = typeof message.room === 'string' ? message.room.trim().toUpperCase() : '';
          if(!/^[A-Z0-9]{4}$/.test(code))return send(client,{t:'error',message:'Enter the four-character code shown on the host phone.'});
          let room = rooms.get(code);
          if(!room&&!owner)return send(client,{t:'error',message:'Room not found. Check the code and host phone.'});
          if (message.fromList && !room?.listing) return send(client, { t: 'error', message: 'Room unavailable. Refresh the list.' });
          if (!room) {
            room = new Room(code, message.listed === true);
            room.mode=message.hometown===true?'hub':'coop';
            rooms.set(code, room);
          }
          const error = room.join(client, message);
          if (error) send(client, { t: 'error', message: error });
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
        case 'social': return client.room?.social(client, message);
        case 'leave':
          if (client.room) { client.room.leave(client.id); client.room = null; }
          return;
        case 'ping': send(client, { t: 'pong', time: Number(message.time) || 0, serverTime: Date.now() }); return;
        default: send(client, { t: 'error', message: 'Unknown message' });
      }
    }

    /** Feed one native event: {peer, kind:'open'|'text'|'close', text}. */
    function receive(event) {
      if (!event || typeof event.peer !== 'string') return;
      if (event.kind === 'open') {
        if (peers.has(event.peer)) return;
        peers.set(event.peer, {
          id: event.peer, peer: event.peer, open: true, room: null,
          windowStart: Date.now(), count: 0,
        });
      } else if (event.kind === 'text') {
        const client = peers.get(event.peer);
        if (!client || !client.open || !allowed(client)) return;
        let message;
        try { message = JSON.parse(String(event.text)); }
        catch (error) { return send(client, { t: 'error', message: 'Invalid message' }); }
        if (!message || typeof message !== 'object' || typeof message.t !== 'string') return;
        handle(client, message);
      } else if (event.kind === 'close') {
        const client = peers.get(event.peer);
        if (!client) return;
        client.open = false;
        peers.delete(event.peer);
        if (client.room) client.room.disconnect(client);
      }
    }

    function stop() {
      for (const room of rooms.values()) room.stop();
      rooms.clear();
      peers.clear();
    }

    return { receive, stop, rooms, hub, Room };
  }

  const api = { createGuildService, create, appearance, receiveAvatar, changeHero, renameHero, createLobbySync };
  root.CoopHost = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
