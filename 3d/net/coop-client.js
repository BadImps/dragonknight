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

    client.connect = url => new Promise((resolve, reject) => {
      if (url) client.url = url;
      if (!WS) return reject(new Error('WebSocket is not available'));
      let settled = false;
      const ws = new WS(client.url);
      client.ws = ws;
      ws.onopen = () => { settled = true; emit('open'); resolve(client); };
      ws.onerror = () => {
        emit('error', { message: 'Cannot reach the co-op server' });
        if (!settled) { settled = true; reject(new Error('Cannot reach the co-op server')); }
      };
      ws.onclose = () => { client.started = false; emit('close'); };
      ws.onmessage = event => {
        let message;
        try { message = JSON.parse(String(event.data)); } catch (error) { return; }
        if (!message || typeof message.t !== 'string') return;
        if (message.t === 'joined') {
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
          client.seed = message.seed;
          client.mapId = message.mapId;
          client.difficulty = message.difficulty;
          client.mode = message.mode;
          client.started = true;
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

    client.join = data => send({ t: 'join', room: data && data.room, name: data && data.name, loadout: data && data.loadout });
    client.configure = (mapId, difficulty, mode) => send({ t: 'configure', mapId, difficulty, mode });
    client.chat = text => send({ t: 'chat', text });
    client.ready = () => send({ t: 'ready' });
    client.start = () => send({ t: 'start' });
    client.sendInput = input => send({ t: 'input', ...input });
    client.ping = time => send({ t: 'ping', time });
    client.leave = () => send({ t: 'leave' });
    client.close = () => { if (client.ws) client.ws.close(); client.ws = null; };
    client.isHost = () => !!client.id && client.id === client.hostId;

    return client;
  }

  const api = { createClient };
  root.CoopClient = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
