'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Sim = require('../3d/sim/coop.js');
const CoopHost = require('../3d/net/host.js');
const { createClient } = require('../3d/net/coop-client.js');

const MAPS = [{ id: 'highland', name: 'Highland', enemies: ['goblin', 'soldier'], boss: 'dragon' }];
const JPEG = 'data:image/jpeg;base64,';
const avatarOf = (length, char = 'A') => JPEG + char.repeat(length - JPEG.length);
const sendAvatar = (say, peer, url, chunk = 3000) => {
  const total = Math.ceil(url.length / chunk);
  for (let index = 0; index < total; index++) {
    say(peer, { t: 'avatar', index, total, data: url.slice(index * chunk, (index + 1) * chunk) });
  }
};

function harness() {
  const sent = [];
  const host = CoopHost.create({
    sim: Sim, maps: MAPS, owner: 'p1',
    transport: { send: (peer, text) => sent.push([peer, JSON.parse(text)]), close: () => {} },
  });
  const receive = (peer, kind, text) => host.receive({ peer, kind, text });
  const say = (peer, message) => receive(peer, 'text', JSON.stringify(message));
  const last = (peer, type) => sent.filter(([to, m]) => to === peer && m.t === type).at(-1)?.[1];
  const all = (peer, type) => sent.filter(([to, m]) => to === peer && m.t === type).map(([, m]) => m);
  return { host, sent, receive, say, last, all };
}

test('hero appearance accepts only bounded portrait data URLs and presets', () => {
  const { appearance } = CoopHost;
  assert.equal(appearance({ loadout: 'sentinel' }).avatar, 'portraits/sentinel.webp');
  assert.equal(appearance({ loadout: 'sentinel', avatar: 'classic' }).avatar, 'portraits/sentinel.webp');
  assert.equal(appearance({ loadout: 'scout', avatar: 'portraits/auric.webp' }).avatar, 'portraits/auric.webp');
  for (const name of ['wolf', 'dragon', 'stag', 'bat', 'crab', 'scorpion', 'golem', 'phoenix', 'storm', 'boar'])
    assert.equal(appearance({ loadout: 'scout', avatar: `portraits/${name}.webp` }).avatar, `portraits/${name}.webp`);
  for (const name of ['knight', 'reaver', 'rogue', 'archer', 'mage'])
    assert.equal(appearance({ loadout: 'scout', avatar: `portraits/classes/${name}.webp` }).avatar, `portraits/classes/${name}.webp`);
  assert.equal(appearance({ loadout: 'scout', avatar: 'portraits/../secret.webp' }).avatar, 'portraits/scout.webp');
  assert.equal(appearance({ loadout: 'scout', avatar: JPEG + 'A'.repeat(7200 - JPEG.length) }).avatar,
    JPEG + 'A'.repeat(7200 - JPEG.length));
  assert.equal(appearance({ loadout: 'scout', avatar: JPEG + 'A'.repeat(7201 - JPEG.length) }).avatar, 'portraits/scout.webp');
  for (const bad of ['data:image/svg+xml;base64,AAAA', 'data:image/png;base64,AA$A', 'data:image/png;base64,', 'https://example.com/a.png', 42]) {
    assert.equal(appearance({ loadout: 'scout', avatar: bad }).avatar, 'portraits/scout.webp');
  }
});

test('the co-op client chunks custom portraits under the relay frame limit', () => {
  const sent = [];
  const client = createClient({ url: 'ws://example', WebSocket: function () {} });
  client.ws = { readyState: 1, send: text => sent.push(text) };
  const url = avatarOf(7200);
  assert.equal(client.avatar(url), true);
  const messages = sent.map(text => JSON.parse(text));
  assert.equal(messages.length, 3);
  for (const [index, message] of messages.entries()) {
    assert.deepEqual({ t: message.t, index: message.index, total: message.total },
      { t: 'avatar', index, total: 3 });
    assert.ok(message.data.length <= 3000);
    assert.ok(Buffer.byteLength(sent[index], 'utf8') <= 4096);
  }
  assert.equal(messages.map(message => message.data).join(''), url);
  for (const bad of [avatarOf(7201), 'data:image/svg+xml;base64,AAAA', 'portraits/auric.webp', '', null]) {
    const before = sent.length;
    assert.equal(client.avatar(bad), false);
    assert.equal(sent.length, before);
  }
  // Presets travel in the hero/join frame, while full data URLs never do.
  const costume = { loadout: 'scout', look: {}, finish: 0, level: 3, bag: [], avatar: url };
  client.hero(costume);
  const hero = JSON.parse(sent.at(-1));
  assert.equal(hero.t, 'hero');
  assert.equal(Object.hasOwn(hero, 'avatar'), false);
  client.hero({ ...costume, avatar: 'portraits/auric.webp' });
  assert.equal(JSON.parse(sent.at(-1)).avatar, 'portraits/auric.webp');
  client.hero({ ...costume, avatar: 'portraits/wolf.webp' });
  assert.equal(JSON.parse(sent.at(-1)).avatar, 'portraits/wolf.webp');
  client.hero({ ...costume, avatar: 'portraits/classes/knight.webp' });
  assert.equal(JSON.parse(sent.at(-1)).avatar, 'portraits/classes/knight.webp');
  client.join({ name: 'Aria', room: 'TEST', ...costume });
  const join = JSON.parse(sent.at(-1));
  assert.equal(join.t, 'join');
  assert.equal(Object.hasOwn(join, 'avatar'), false);
});

test('phone hosts reassemble avatars, reset stale chunks and bound every message', () => {
  const { host, receive, say, last, all } = harness();
  try {
    for (const id of ['p1', 'p2']) {
      receive(id, 'open');
      say(id, { t: 'join', room: 'HUB1', name: id, hometown: true, loadout: 'auric' });
    }
    const defaultAvatar = 'portraits/auric.webp';
    const first = avatarOf(6000, 'A');

    // Partial, out-of-order, oversized or mistyped chunks never change the portrait.
    say('p2', { t: 'avatar', index: 0, total: 2, data: first.slice(0, 3000) });
    assert.equal(last('p1', 'lobby').players.find(p => p.id === 'p2').avatar, defaultAvatar);
    say('p2', { t: 'avatar', index: 2, total: 2, data: 'x' });
    say('p2', { t: 'avatar', index: 1, total: 2, data: 'x'.repeat(3001) });
    assert.equal(last('p1', 'lobby').players.find(p => p.id === 'p2').avatar, defaultAvatar);
    say('p2', { t: 'avatar', index: 1, total: 2, data: first.slice(3000) });
    assert.equal(last('p1', 'lobby').players.find(p => p.id === 'p2').avatar, first);

    say('p2', { t: 'avatar', index: 0, total: 4, data: 'x' });
    say('p2', { t: 'avatar', index: 0, total: 2, data: JPEG + 'B'.repeat(2999) });
    say('p2', { t: 'avatar', index: 1, total: 3, data: 'B' });
    say('p2', { t: 'avatar', index: 1, total: 2, data: 'B' });
    assert.equal(last('p1', 'lobby').players.find(p => p.id === 'p2').avatar, first,
      'malformed complete data URLs are ignored');

    // A new frame resets any sliver left from a cancelled upload.
    say('p2', { t: 'avatar', index: 0, total: 2, data: JPEG + 'C'.repeat(2999) });
    say('p2', { t: 'hero', loadout: 'scout' });
    assert.equal(last('p1', 'lobby').players.find(p => p.id === 'p2').avatar, 'portraits/scout.webp');
    say('p2', { t: 'avatar', index: 1, total: 2, data: 'C' });
    assert.equal(last('p1', 'lobby').players.find(p => p.id === 'p2').avatar, 'portraits/scout.webp');

    // Presets still update through the hero message.
    say('p2', { t: 'hero', loadout: 'auric', avatar: 'portraits/sentinel.webp' });
    assert.equal(last('p1', 'lobby').players.find(p => p.id === 'p2').avatar, 'portraits/sentinel.webp');

    // A started hub accepts the late custom portrait as an appearance update.
    const second = avatarOf(6020, 'D');
    say('p1', { t: 'start' });
    const appearancesBefore = all('p1', 'appearance').length;
    const lobbiesBefore = all('p1', 'lobby').length;
    sendAvatar(say, 'p2', second);
    assert.equal(all('p1', 'lobby').length, lobbiesBefore);
    const appearances = all('p1', 'appearance');
    assert.equal(appearances.length, appearancesBefore + 1);
    assert.equal(appearances.at(-1).players.find(p => p.id === 'p2').avatar, second);

    say('p2', { t: 'portal', action: 'join' });
    const portal = last('p1', 'portal');
    assert.equal(portal.players[0].avatar, second);
    assert.equal(portal.players[0].loadout, 'auric');
  } finally { host.stop(); }
});

test('started co-op rooms ignore avatar chunks and resume keeps the portrait', () => {
  const { host, receive, say, last, all } = harness();
  try {
    for (const id of ['p1', 'p2']) {
      receive(id, 'open');
      say(id, { t: 'join', room: 'ARENA', name: id });
    }
    say('p1', { t: 'start' });
    const lobbies = all('p1', 'lobby').length;
    sendAvatar(say, 'p2', avatarOf(3000, 'E'));
    assert.equal(all('p1', 'lobby').length, lobbies);
    assert.equal(all('p1', 'appearance').length, 0);

    const profile = avatarOf(3000, 'F');
    const second = harness();
    try {
      second.receive('p1', 'open');
      second.say('p1', { t: 'join', room: 'HOME', name: 'Host', hometown: true, reconnect: true, loadout: 'classic' });
      sendAvatar(second.say, 'p1', profile);
      second.say('p1', { t: 'start' });
      const token = second.last('p1', 'joined').token;
      second.receive('p1', 'close');
      second.receive('r2', 'open');
      second.say('r2', { t: 'resume', room: 'HOME', token });
      assert.equal(second.last('r2', 'joined').resumed, true);
      assert.equal(second.last('r2', 'started').appearances.find(p => p.id === 'p1').avatar, profile);
    } finally { second.host.stop(); }
  } finally { host.stop(); }
});
