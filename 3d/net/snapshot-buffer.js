'use strict';
/* ============================================================
   NetBuffer — snapshot interpolation for the co-op client.
   Keeps the newest snapshots, renders a little in the past and
   interpolates positions so remote motion stays smooth at 10 Hz.
   Pure: no DOM, no timers, no network.
   ============================================================ */
(function (root) {
  const TAU = Math.PI * 2;

  function createBuffer(options) {
    options = options || {};
    const delay = Number.isFinite(options.delay) ? options.delay : 100; // ms
    const max = Number.isFinite(options.max) ? options.max : 30;
    let snapshots = [];

    function push(snapshot) {
      if (!snapshot || !Number.isFinite(snapshot.time)) return;
      snapshots.push(snapshot);
      snapshots.sort((a, b) => a.time - b.time);
      while (snapshots.length > max) snapshots.shift();
    }

    const lerp = (a, b, t) => a + (b - a) * t;
    function lerpAngle(a, b, t) {
      let delta = b - a;
      while (delta > Math.PI) delta -= TAU;
      while (delta < -Math.PI) delta += TAU;
      return a + delta * t;
    }
    function mergeList(previous, next, t) {
      const before = new Map((previous || []).map(entity => [entity.id, entity]));
      return (next || []).map(entity => {
        const from = before.get(entity.id) || entity;
        return {
          ...entity,
          x: lerp(from.x, entity.x, t),
          z: lerp(from.z, entity.z, t),
          facing: lerpAngle(from.facing || 0, entity.facing || 0, t),
        };
      });
    }

    function sample() {
      if (!snapshots.length) return null;
      const latest = snapshots[snapshots.length - 1];
      if (latest.won) return latest;
      const target = latest.time - delay / 1000;
      let a = snapshots[0], b = snapshots[0];
      if (target >= latest.time) {
        a = b = latest;
      } else if (target > snapshots[0].time) {
        for (let i = 1; i < snapshots.length; i++) {
          if (snapshots[i].time >= target) {
            a = snapshots[i - 1];
            b = snapshots[i];
            break;
          }
        }
      }
      const span = b.time - a.time;
      const t = span > 0 ? Math.min(1, Math.max(0, (target - a.time) / span)) : 1;
      return {
        time: target,
        mapId: b.mapId,
        difficulty: b.difficulty,
        wave: b.wave,
        waveState: b.waveState,
        score: b.score,
        gold: b.gold,
        won: !!b.won,
        players: mergeList(a.players, b.players, t),
        enemies: mergeList(a.enemies, b.enemies, t),
        fireballs: mergeList(a.fireballs, b.fireballs, t),
      };
    }

    return { push, sample, clear: () => { snapshots = []; }, size: () => snapshots.length };
  }

  const api = { createBuffer };
  root.NetBuffer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
