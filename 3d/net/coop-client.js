'use strict';
/* ============================================================
   CoopClient — thin WebSocket client for the Dragonknight
   co-op room server. Transport-agnostic: pass any WebSocket
   constructor (browser WebSocket, Node's global WebSocket, or
   the ws package) so the same code runs in the APK and tests.
   ============================================================ */
(function (root) {
  function createClient(options) {
    options = options || {};
    const WS = options.WebSocket || root.WebSocket;
    const client = {
      url: options.url || '',
      ws: null, id: null, room: null, hostId: null,
      seed: null, mapId: null, difficulty: null, mode: null, started: false,
      handlers: new Map(),
    };
    // Keep deadlines in host time. The midpoint of the fastest recent
    // round trip avoids assuming that phones have matching wall clocks.
    let offset, best = Infinity, lastSample = 0;
    const localTime = () => globalThis.performance?.now() ?? Date.now();
    client.hostTime = () => offset == null ? Date.now() : localTime() + offset;
    function calibrate(message) {
      if(message.t==='snap' && localTime()-lastSample>10000){
        lastSample=localTime();
        client.ping(lastSample);
      }
      if (!Number.isFinite(message.serverTime)) return;
      const received = localTime();
      if (message.t === 'lobby' || message.t==='started') {
        if (offset == null || Math.abs(client.hostTime() - message.serverTime) > 2000) {
          offset = message.serverTime - received;
          best = Infinity;
        }
        if (message.t==='started' || received - lastSample >= 5000 || best === Infinity || message.countdown) {
          lastSample = received;
          client.ping(received);
        }
      } else if (message.t === 'pong' && message.time === lastSample) {
        const rtt = received - lastSample;
        if (rtt >= 0 && rtt < 1500 && rtt <= best + 20) {
          best = rtt;
          offset = message.serverTime + rtt / 2 - received;
        }
      }
    }
    const emit = (type, payload) => {
      for (const handler of client.handlers.get(type) || []) handler(payload);
    };

    client.on = (type, handler) => {
      if (!client.handlers.has(type)) client.handlers.set(type, []);
      client.handlers.get(type).push(handler);
      return client;
    };
    client.off = (type, handler) => {
      const list = client.handlers.get(type);
      if (list) client.handlers.set(type, list.filter(fn => fn !== handler));
      return client;
    };

    // Only a running session can be resumed. Keep the single-use token in
    // memory and retry the original endpoint, never a newly discovered host.
    let token, retry, deadline, watchdog;
    function disconnected() {
      clearTimeout(watchdog);
      client.started = false;
      if (!token) return emit('close');
      if (!deadline) {
        emit('reconnecting');
        deadline = setTimeout(() => {
          client.close();
          emit('close');
        }, 30000);
      }
      retry = setTimeout(() => client.connect().catch(() => {}), 1000);
    }
    function watch(ws) {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => {
        if (client.ws !== ws) return;
        client.ws = null;
        ws.close();
        disconnected();
      }, 6000);
    }

    client.connect = url => new Promise((resolve, reject) => {
      if (url) client.url = url;
      if (!WS) return reject(new Error('WebSocket is not available'));
      let settled = false;
      const ws = new WS(client.url);
      client.ws = ws;
      ws.onopen = () => {
        if (client.ws !== ws) return;
        settled = true;
        if (deadline) send({ t: 'resume', room: client.room, token });
        else emit('open');
        resolve(client);
      };
      ws.onerror = () => {
        if (client.ws === ws && !deadline) emit('error', { message: 'Cannot reach the co-op server' });
        if (!settled) { settled = true; reject(new Error('Cannot reach the co-op server')); }
      };
      ws.onclose = () => {
        if (!settled) reject(new Error('Connection closed'));
        if (client.ws !== ws) return;
        client.ws = null;
        if (!client.started && !deadline) token = null;
        disconnected();
      };
      ws.onmessage = event => {
        if (client.ws !== ws) return;
        let message;
        try { message = JSON.parse(String(event.data)); } catch (error) { return; }
        if (!message || typeof message.t !== 'string') return;
        calibrate(message);
        if (message.t === 'joined') {
          token = message.token;
          if (client.room && client.room !== message.room) {
            clearTimeout(watchdog);
            client.started = false;
          }
          client.id = message.id;
          client.room = message.room;
          client.hostId = message.hostId;
        } else if (message.t === 'host') {
          client.hostId = message.hostId;
        } else if (message.t === 'lobby') {
          client.hostId = message.hostId;
          client.mapId = message.mapId;
          client.difficulty = message.difficulty;
          client.mode = message.mode;
        } else if (message.t === 'started') {
          clearTimeout(deadline);
          deadline = null;
          client.seed = message.seed;
          client.mapId = message.mapId;
          client.difficulty = message.difficulty;
          client.mode = message.mode;
          client.started = true;
          if (token) watch(ws);
        } else if (message.t === 'snap' && token) {
          watch(ws);
        } else if (message.t === 'error' && deadline) {
          client.close();
          emit('close');
          return;
        }
        emit(message.t, message);
        emit('message', message);
      };
    });

    const send = message => {
      if (client.ws && client.ws.readyState === 1) {
        client.ws.send(JSON.stringify(message));
        return true;
      }
      return false;
    };

    const presetPortrait = value => typeof value === 'string' && /^portraits\/(?:(?:classic|auric|auricf|scout|sentinel|wolf|dragon|stag|bat|crab|scorpion|golem|phoenix|storm|boar)|classes\/(?:knight|reaver|rogue|archer|mage))\.webp$/.test(value);
    const costume = ({loadout, look, finish, level, bag, avatar, showHelmet}) => ({
      loadout, look, finish, level, showHelmet:showHelmet===true,
      bag: bag?.filter(i => i.worn && (i.slot === 0 || i.slot === 1 || i.slot === 3))
        .map(({slot, tier, element, upgrade}) => ({slot, worn:true, tier, element, upgrade})),
      ...(presetPortrait(avatar) ? {avatar} : {}),
    });
    const AVATAR_CHUNK = 3000, AVATAR_LIMIT = 7200, AVATAR_CHUNKS = 3;
    client.rename = name => send({ t: 'rename', name });
    client.hero = data => send({ t: 'hero', ...costume(data) });
    client.join = (data = {}) => send({ t: 'join', portalSync: data.portalSync, hometown: data.hometown, lobbyVersion: data.lobbyVersion, room: data.room, name: data.name, mapId:data.mapId, ...costume(data),
      listed: data.listed, fromList: data.fromList, reconnect: data.reconnect });
    // Custom portrait data URLs travel in small ordered chunks; each frame
    // stays far below the 4096-byte relay limit.
    client.avatar = value => {
      if (typeof value !== 'string' || !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
      if (!value.length || value.length > AVATAR_LIMIT) return false;
      const total = Math.ceil(value.length / AVATAR_CHUNK);
      if (total > AVATAR_CHUNKS) return false;
      let sent = true;
      for (let index = 0; index < total; index++) {
        sent = send({ t: 'avatar', index, total, data: value.slice(index * AVATAR_CHUNK, (index + 1) * AVATAR_CHUNK) }) && sent;
      }
      return sent;
    };
    client.rooms = () => send({ t: 'rooms' });
    client.portal = (action, mapId, difficulty, activity) => send({ t: 'portal', action, mapId, difficulty, activity });
    client.social = (action,target,offer) => send({ t:'social',action,target,offer });
    client.configure = (mapId, difficulty, mode) => send({ t: 'configure', mapId, difficulty, mode });
    client.chat = (text,party=false) => send({ t: 'chat', text,party });
    client.ready = value => send({ t: 'ready', value });
    client.guild = (action,data={})=>send({t:"guild",action,...data});
    client.emote = kind => send({ t: 'emote', kind });
    client.start = () => send({ t: 'start' });
    client.setSkies = settings => send({t:'skies',settings});
    client.sendInput = input => send({ t: 'input', ...input });
    client.ping = time => send({ t: 'ping', time });
    client.leave = () => {
      clearTimeout(retry);
      clearTimeout(deadline);
      clearTimeout(watchdog);
      deadline = token = null;
      client.started = false;
      return send({ t: 'leave' });
    };
    client.close = () => {
      if (client.room || deadline) client.leave();
      if (client.ws) client.ws.close();
      client.ws = null;
    };
    client.isHost = () => !!client.id && client.id === client.hostId;

    return client;
  }

  const api = { createClient };
  root.CoopClient = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
