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

    // Track the host's actual simulation rate. A nominal 50 ms host timer
    // can take 60+ ms on phones and on Windows.
    let received, rate = 1, playhead, lastFrame;
    function push(snapshot, receivedMs) {
      if (!snapshot || !Number.isFinite(snapshot.time)) return;
      const newest = snapshots[snapshots.length - 1];
      if (Number.isFinite(receivedMs) && (!newest || snapshot.time > newest.time)) {
        if (newest && received !== undefined) {
          const interval = (receivedMs - received) / 1000;
          const step = snapshot.time - newest.time;
          if (interval > .04 && interval < .3 && step < .3) {
            const ratio = Math.max(.65, Math.min(1.12, step / interval));
            rate += (ratio - rate) * .12;
          }
        }
        received = receivedMs;
      }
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
        // A fast-travel arrival is a cut. Interpolation would fly through walls.
        if(from.trip!==entity.trip)return {...entity};
        return {
          ...entity,
          ...(Number.isFinite(entity.y)?{y:lerp(from.y??entity.y,entity.y,t)}:{}),
          x: lerp(from.x, entity.x, t),
          z: lerp(from.z, entity.z, t),
          facing: lerpAngle(from.facing || 0, entity.facing || 0, t),
        };
      });
    }

    function sample(frameMs) {
      if (!snapshots.length) return null;
      const latest = snapshots[snapshots.length - 1];
      if (latest.won) return latest;
      let target = latest.time - delay / 1000;
      if (received !== undefined && Number.isFinite(frameMs)) {
        const goal = target + Math.max(0, frameMs - received) * .001 * rate;
        const dt = (frameMs - lastFrame) * .001;
        if (lastFrame === undefined || dt > .5 || goal - playhead > .45) {
          playhead = Math.min(latest.time, goal);
        } else if (dt > 0) {
          // Ease timing errors out over many frames instead of jumping at
          // packet boundaries. Leave a reserve for the next late packet.
          const error = goal - (playhead + dt * rate);
          const speed = rate + Math.max(-.1, Math.min(.1, error * 3));
          const reserve = Math.min(1, (latest.time - playhead) / .028);
          playhead = Math.min(latest.time, playhead + dt * speed * reserve);
        }
        lastFrame = frameMs;
        target = playhead;
      }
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
        ...(b.hunt?{hunt:{...mergeList(a.hunt?[a.hunt]:[],[b.hunt],t)[0],
          shots:mergeList(a.hunt?.shots,b.hunt.shots,t)}}:{}),
        ...(b.event?{event:{...b.event,units:mergeList(a.event?.units,b.event.units,t)}}:{}),
        ...(b.field?{field:b.field}:{}),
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

    return { push, sample, clear: () => { snapshots = []; received = playhead = lastFrame = undefined; rate = 1; }, size: () => snapshots.length };
  }

  const api = { createBuffer };
  root.NetBuffer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
