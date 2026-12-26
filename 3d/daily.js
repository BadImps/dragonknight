'use strict';
/* Daily login streak and rotating bounties. Stored safely in localStorage. */
(function (root) {
  const KEY = 'dk3_daily_v1';
  const STREAK = Object.freeze([
    { day: 1, label: '150 gold', coins: 150, shards: 0, tier: null },
    { day: 2, label: '3 shards', coins: 0, shards: 3, tier: null },
    { day: 3, label: '300 gold', coins: 300, shards: 0, tier: null },
    { day: 4, label: 'Rare gear', coins: 100, shards: 0, tier: 2 },
    { day: 5, label: '5 shards', coins: 0, shards: 5, tier: null },
    { day: 6, label: '500 gold', coins: 500, shards: 0, tier: null },
    { day: 7, label: 'Epic gear · 10 shards · 500g', coins: 500, shards: 10, tier: 3 },
  ]);
  const POOL = Object.freeze([
    { id: 'slay', title: 'Slay 20 monsters', goal: 20, coins: 120, shards: 1 },
    { id: 'elites', title: 'Defeat 2 elites', goal: 2, coins: 180, shards: 2 },
    { id: 'parry', title: 'Land 3 timed blocks', goal: 3, coins: 200, shards: 2 },
    { id: 'combo', title: 'Reach a 10+ kill streak', goal: 10, coins: 180, shards: 2, peak: true },
    { id: 'chests', title: 'Open 2 treasure chests', goal: 2, coins: 150, shards: 1 },
    { id: 'wave5', title: 'Reach wave 5 in a run', goal: 5, coins: 220, shards: 2, peak: true },
    { id: 'boss', title: 'Slay a dragon boss', goal: 1, coins: 300, shards: 3 },
    { id: 'boons', title: 'Claim 3 battle boons', goal: 3, coins: 160, shards: 1 },
  ]);
  const today = () => Math.floor(Date.now() / 86400000);
  const dateKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  function pickBounties(day) {
    const out = [];
    let seed = ((day * 2654435761) >>> 0);
    const pool = POOL.slice();
    while (out.length < 3 && pool.length) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const idx = seed % pool.length;
      out.push(pool.splice(idx, 1)[0].id);
    }
    return out;
  }
  function normalize(raw, day = today()) {
    const streak = Number.isInteger(raw?.streak) && raw.streak >= 0 && raw.streak <= 7 ? raw.streak : 0;
    const lastClaim = Number.isInteger(raw?.lastClaim) ? raw.lastClaim : -1;
    const sameDay = raw?.bountyDay === day && Array.isArray(raw?.bounties) && raw.bounties.length === 3;
    const bounties = sameDay ? raw.bounties.slice() : pickBounties(day);
    const progress = sameDay && raw?.progress && typeof raw.progress === 'object' ? { ...raw.progress } : {};
    const claimed = sameDay && Array.isArray(raw?.claimed) ? raw.claimed.slice() : [];
    const claimedDates = Array.isArray(raw?.claimedDates)
      ? Array.from(new Set(raw.claimedDates.filter(k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k)))).slice(-90)
      : [];
    return { streak, lastClaim, bountyDay: day, bounties, progress, claimed, claimedDates };
  }
  function read(day = today()) {
    try { return normalize(JSON.parse(localStorage.getItem(KEY)), day); }
    catch { return normalize(null, day); }
  }
  function write(state) {
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
    catch { return false; }
  }
  function streakStatus(state = read(), day = today()) {
    const claimedToday = state.lastClaim === day;
    const nextDay = claimedToday
      ? state.streak
      : (state.lastClaim === day - 1 ? (state.streak % 7) + 1 : 1);
    return {
      claimedToday,
      currentDay: nextDay,
      reward: STREAK[nextDay - 1],
      canClaim: !claimedToday,
    };
  }
  function claimStreak(hero, progressApi = root.GameProgress, warbandApi = root.Warband, equipApi = root.Equipment, day = today()) {
    const state = read(day);
    const info = streakStatus(state, day);
    if (!info.canClaim) return { ok: false, error: 'Already claimed today.' };
    if (info.reward.tier !== null && !hero) return { ok: false, error: 'Select a saved hero first.' };
    const reward = info.reward;
    const beforeWallet = progressApi.read();
    let draft = hero ? structuredClone(hero) : null;
    if (draft && reward.shards) draft.shards = (draft.shards || 0) + reward.shards;
    if (draft && reward.tier !== null) {
      const item = { slot: (day * 3 + info.currentDay) % 8, tier: reward.tier, element: day % 3 };
      if (!equipApi.collect(draft, item)) return { ok: false, error: 'Make room in your bag first.' };
      draft.unseenGear = (draft.unseenGear || 0) + 1;
    }
    const afterWallet = reward.coins ? progressApi.addCoins(beforeWallet, reward.coins) : beforeWallet;
    if (reward.coins && !progressApi.save(afterWallet)) return { ok: false, error: 'Could not save gold.' };
    if (draft && !warbandApi.save(draft)) {
      if (reward.coins) progressApi.save(beforeWallet);
      return { ok: false, error: 'Could not save hero.' };
    }
    if (hero && draft) Object.assign(hero, draft);
    state.lastClaim = day;
    state.streak = info.currentDay;
    const tk = dateKey();
    if (!state.claimedDates.includes(tk)) state.claimedDates.push(tk);
    write(state);
    return { ok: true, reward, day: info.currentDay };
  }
  function listBounties(day = today()) {
    const state = read(day);
    return state.bounties.map(id => {
      const def = POOL.find(p => p.id === id);
      if (!def) return null;
      const value = Math.min(def.goal, Math.max(0, Number(state.progress[id]) || 0));
      const claimed = state.claimed.includes(id);
      const ready = !claimed && value >= def.goal;
      return { ...def, value, claimed, ready };
    }).filter(Boolean);
  }
  function record(id, amount = 1, day = today()) {
    const state = read(day);
    if (!state.bounties.includes(id)) return false;
    const def = POOL.find(p => p.id === id);
    if (!def || state.claimed.includes(id)) return false;
    const prev = Number(state.progress[id]) || 0;
    const next = Math.min(def.goal, def.peak ? Math.max(prev, amount) : prev + amount);
    if (next === prev) return false;
    state.progress[id] = next;
    return write(state);
  }
  function claimBounty(id, hero, progressApi = root.GameProgress, warbandApi = root.Warband, day = today()) {
    const state = read(day);
    const def = POOL.find(p => p.id === id);
    if (!def || !state.bounties.includes(id)) return { ok: false, error: 'Bounty not active today.' };
    if (state.claimed.includes(id)) return { ok: false, error: 'Already claimed.' };
    if ((Number(state.progress[id]) || 0) < def.goal) return { ok: false, error: 'Bounty not complete yet.' };
    const beforeWallet = progressApi.read();
    const afterWallet = progressApi.addCoins(beforeWallet, def.coins);
    if (!progressApi.save(afterWallet)) return { ok: false, error: 'Could not save gold.' };
    if (hero && def.shards) {
      const draft = structuredClone(hero);
      draft.shards = (draft.shards || 0) + def.shards;
      if (!warbandApi.save(draft)) {
        progressApi.save(beforeWallet);
        return { ok: false, error: 'Could not save shards.' };
      }
      Object.assign(hero, draft);
    }
    state.claimed.push(id);
    write(state);
    return { ok: true, def };
  }
  function readyCount(day = today()) {
    const state = read(day);
    const streak = streakStatus(state, day).canClaim ? 1 : 0;
    const bounties = listBounties(day).filter(b => b.ready).length;
    return streak + bounties;
  }
  function isDateClaimed(key, state = read()) {
    return Array.isArray(state.claimedDates) && state.claimedDates.includes(key);
  }
  const api = { KEY, STREAK, POOL, today, dateKey, isDateClaimed, read, normalize, pickBounties, streakStatus, claimStreak, listBounties, record, claimBounty, readyCount };
  root.DailyRewards = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
