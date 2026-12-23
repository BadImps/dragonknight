'use strict';
/* Run-only mid-battle boons offered between waves. Shared by the game and Node tests. */
(function (root) {
  const CATALOG = Object.freeze([
    { id: 'tempo', name: 'Tempest Edge', rarity: 'rare', max: 3, icon: '⚡', desc: '+18% attack speed' },
    { id: 'slayer', name: 'Giant Slayer', rarity: 'epic', max: 3, icon: '🐉', desc: '+22% damage vs elites & dragons' },
    { id: 'bloodlust', name: 'Bloodlust', rarity: 'rare', max: 3, icon: '❤', desc: 'Restore 5% max HP per kill' },
    { id: 'chain', name: 'Chain Spark', rarity: 'epic', max: 3, icon: '✦', desc: '30% chance hits arc lightning nearby' },
    { id: 'keen', name: 'Keen Eye', rarity: 'common', max: 3, icon: '◎', desc: '+10% crit chance & +20% crit dmg' },
    { id: 'fleet', name: 'Fleetfoot', rarity: 'common', max: 3, icon: '»', desc: '+12% move speed & −20% dash CD' },
    { id: 'iron', name: 'Iron Skin', rarity: 'common', max: 3, icon: '🛡', desc: '+8% defence & +25 max HP now' },
    { id: 'fortune', name: "Fortune's Favor", rarity: 'rare', max: 3, icon: '★', desc: '+30% gold & +25% XP from kills' },
    { id: 'ember', name: 'Searing Strikes', rarity: 'rare', max: 3, icon: '🔥', desc: 'Hits burn enemies for bonus dmg' },
    { id: 'frost', name: 'Frostbite', rarity: 'common', max: 3, icon: '❄', desc: 'Hits slow enemies by 35% for 1.5s' },
    { id: 'flask', name: 'Second Flask', rarity: 'epic', max: 2, icon: '✚', desc: '+1 max flask, refill & full heal' },
    { id: 'storm', name: 'Storm Charge', rarity: 'rare', max: 3, icon: '◈', desc: '+50% ultimate charge & −20% ability CD' },
  ]);
  const BY_ID = Object.freeze(Object.fromEntries(CATALOG.map(b => [b.id, b])));
  const shouldOffer = (wave, mode) => {
    if (mode === 'rush' || mode === 'raid' || mode === 'daily') return false;
    if (wave === 2 || wave === 4 || wave === 6 || wave === 8) return true;
    return mode === 'endless' && wave > 10 && wave % 3 === 0;
  };
  function roll(owned = {}, count = 3, random = Math.random) {
    const pool = CATALOG.filter(b => (owned[b.id] || 0) < b.max);
    const out = [];
    const available = pool.slice();
    while (out.length < count && available.length > 0) {
      const idx = Math.min(available.length - 1, Math.floor(random() * available.length));
      out.push(available.splice(idx, 1)[0]);
    }
    return out;
  }
  function pick(owned, id) {
    const def = BY_ID[id];
    if (!def) return null;
    const rank = (owned?.[id] || 0);
    if (rank >= def.max) return null;
    return { ...owned, [id]: rank + 1 };
  }
  function summary(owned = {}) {
    const r = id => owned[id] || 0;
    return {
      attackInterval: Math.pow(0.82, r('tempo')),
      bossMult: 1 + 0.22 * r('slayer'),
      lifestealPct: 0.05 * r('bloodlust'),
      chainChance: r('chain') ? Math.min(0.85, 0.30 + 0.18 * (r('chain') - 1)) : 0,
      chainDmg: 0.45 + 0.15 * Math.max(0, r('chain') - 1),
      critChance: 0.10 * r('keen'),
      critMult: 0.20 * r('keen'),
      moveSpeed: 1 + 0.12 * r('fleet'),
      dashCd: Math.pow(0.8, r('fleet')),
      defence: 0.08 * r('iron'),
      goldMult: 1 + 0.30 * r('fortune'),
      xpMult: 1 + 0.25 * r('fortune'),
      burnDmg: 4 * r('ember'),
      slowSec: r('frost') ? 1.5 + 0.5 * (r('frost') - 1) : 0,
      chargeMult: 1 + 0.50 * r('storm'),
      abilityCd: Math.pow(0.8, r('storm')),
      count: Object.values(owned).reduce((a, b) => a + (Number(b) || 0), 0),
    };
  }
  const api = { CATALOG, BY_ID, shouldOffer, roll, pick, summary };
  root.Boons = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
