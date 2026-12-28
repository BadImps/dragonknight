'use strict';
/* ============================================================
   Villagers — living settlement layer.
   Civilians use an analytic FK / two-bone IK rig (the Three.js
   people are static skinned T-poses without clips); livestock
   and wildlife are animated GLB roamers. Everything is
   deterministic per map and no-ops when assets are absent.
   ============================================================ */
window.GameVillagers = (() => {
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function rngFrom(seed) {
    let s = (seed >>> 0) || 1;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  const ORDER = ['Root', 'Hips', 'Abdomen', 'Torso', 'Chest', 'Neck', 'Head',
    'ShoulderL', 'UpperArmL', 'LowerArmL', 'HandL',
    'ShoulderR', 'UpperArmR', 'LowerArmR', 'HandR',
    'UpperLegL', 'LowerLegL', 'FootL', 'UpperLegR', 'LowerLegR', 'FootR'];
  const SIDES = [['L', 1], ['R', -1]];

  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }

  /* Shortest-arc rotation taking unit vector `from` onto unit vector `to`. */
  function shortestArc(from, to, out) {
    const d = clamp(from.x * to.x + from.y * to.y + from.z * to.z, -1, 1);
    if (d > 0.999999) return out.set(0, 0, 0, 1);
    if (d < -0.999999) {
      // Opposite vectors: any perpendicular axis works.
      let ax = Math.abs(from.x) < 0.9 ? 1 : 0;
      let ay = Math.abs(from.x) < 0.9 ? 0 : 1;
      let cx = from.y * 0 - from.z * ay, cy = from.z * ax - from.x * 0, cz = from.x * ay - from.y * ax;
      const len = Math.hypot(cx, cy, cz) || 1;
      return out.set(cx / len, cy / len, cz / len, 0);
    }
    const cx = from.y * to.z - from.z * to.y;
    const cy = from.z * to.x - from.x * to.z;
    const cz = from.x * to.y - from.y * to.x;
    return out.set(cx, cy, cz, 1 + d).normalize();
  }

  /* Bind-time rest data derived from the live skeleton (see map-assets.js).
     Cached per rest table so all clones of one person type share it. */
  const BINDS = new WeakMap();
  function bindInfo(rest) {
    let B = BINDS.get(rest);
    if (B) return B;
    const bones = rest.bones;
    B = {
      order: ORDER.filter(n => bones[n]),
      parent: {}, restQuat: {}, invRestQuat: {}, restPos: {}, yDir: {}, localQuat: {},
      armU: {}, armL: {}, legU: {}, legL: {}, footRest: {}, reach: {},
      armReachU: {}, armReachL: {},
    };
    for (const n of ORDER) {
      const b = bones[n];
      if (!b) continue;
      B.parent[n] = b.parent && bones[b.parent] ? b.parent : null;
      B.restQuat[n] = b.quat.clone();
      B.invRestQuat[n] = b.quat.clone().invert();
      B.restPos[n] = b.pos.clone();
      B.yDir[n] = b.yDir.clone();
      B.localQuat[n] = b.localQuat.clone();
    }
    for (const [s] of SIDES) {
      B.armU[s] = dist(bones[`LowerArm${s}`].pos, bones[`UpperArm${s}`].pos);
      B.armL[s] = dist(bones[`Hand${s}`].pos, bones[`LowerArm${s}`].pos);
      B.legU[s] = dist(bones[`LowerLeg${s}`].pos, bones[`UpperLeg${s}`].pos);
      B.legL[s] = dist(bones[`Foot${s}`].pos, bones[`LowerLeg${s}`].pos);
      B.footRest[s] = bones[`Foot${s}`].pos.clone();
      B.reach[s] = B.armU[s] + B.armL[s];
    }
    BINDS.set(rest, B);
    return B;
  }

  /* ---------------- pose object ---------------- */
  function newPose() {
    return {
      hipsX: 0, hipsY: 0, hipsZ: 0, hipsPitch: 0, hipsYaw: 0, hipsRoll: 0,
      lean: 0, twist: 0, side: 0, headPitch: 0, headYaw: 0,
      footL: [0.015, 0, 0], footR: [-0.015, 0, 0], footPitchL: 0, footPitchR: 0,
      armL: [0.135, -0.36, 0.05], armR: [-0.135, -0.36, 0.05],
      poleL: [0.65, -0.1, -0.85], poleR: [-0.65, -0.1, -0.85],
      legPoleL: [0.06, 0.25, 1], legPoleR: [-0.06, 0.25, 1],
    };
  }
  function resetPose(p) {
    p.hipsX = 0; p.hipsY = -0.022; p.hipsZ = 0;
    p.hipsPitch = 0; p.hipsYaw = 0; p.hipsRoll = 0;
    p.lean = 0; p.twist = 0; p.side = 0; p.headPitch = 0; p.headYaw = 0;
    p.footL[0] = 0.015; p.footL[1] = 0; p.footL[2] = 0;
    p.footR[0] = -0.015; p.footR[1] = 0; p.footR[2] = 0;
    p.footPitchL = 0; p.footPitchR = 0;
    p.armL[0] = 0.135; p.armL[1] = -0.36; p.armL[2] = 0.05;
    p.armR[0] = -0.135; p.armR[1] = -0.36; p.armR[2] = 0.05;
    p.poleL[0] = 0.65; p.poleL[1] = -0.1; p.poleL[2] = -0.85;
    p.poleR[0] = -0.65; p.poleR[1] = -0.1; p.poleR[2] = -0.85;
    p.legPoleL[0] = 0.06; p.legPoleL[1] = 0.25; p.legPoleL[2] = 1;
    p.legPoleR[0] = -0.06; p.legPoleR[1] = 0.25; p.legPoleR[2] = 1;
    return p;
  }

  /* ---------------- analytic rig ---------------- */
  const tmp = {
    q1: null, q2: null, q3: null, q4: null, q5: null,
    v1: null, v2: null, v3: null, v4: null, v5: null, v6: null,
    e: null, ax: null, t: null, perp: null, elbow: null,
  };
  let tmpReady = false;
  function initTmp() {
    if (tmpReady) return;
    tmpReady = true;
    for (const k of ['q1', 'q2', 'q3', 'q4', 'q5']) tmp[k] = new THREE.Quaternion();
    for (const k of ['v1', 'v2', 'v3', 'v4', 'v5', 'v6']) tmp[k] = new THREE.Vector3();
    tmp.e = new THREE.Euler();
    tmp.ax = new THREE.Vector3();
    tmp.t = new THREE.Vector3();
    tmp.perp = new THREE.Vector3();
    tmp.elbow = new THREE.Vector3();
  }

  function makeRig(limb) {
    const B = bindInfo(limb.rest);
    const rig = {
      limb, B, Q: {}, P: {}, pose: newPose(),
      rest: limb.rest, bones: limb.bones, scale: limb.scale, anchor: limb.anchor, model: limb.model,
    };
    rig.has = {};
    for (const n of ORDER) {
      rig.Q[n] = new THREE.Quaternion();
      rig.P[n] = new THREE.Vector3();
      if (limb.bones[n]) rig.has[n] = true;
    }
    return rig;
  }

  /* Two-bone IK: returns the mid joint in `out`, filling `tmp.ax`/`tmp.t` with
     the clamped target. Works in character-local metres. */
  function twoBone(A, target, pole, l1, l2, out) {
    const ax = tmp.ax.copy(target).sub(A);
    let d = ax.length();
    if (d < 1e-5) { ax.set(0, -1, 0); d = 1e-5; }
    const maxD = l1 + l2 - 0.004, minD = Math.abs(l1 - l2) + 0.02;
    const cd = clamp(d, minD, maxD);
    ax.multiplyScalar(1 / d);
    // clamped target along the same ray
    const T = tmp.t.copy(A).addScaledVector(ax, cd);
    const a = (l1 * l1 - l2 * l2 + cd * cd) / (2 * cd);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const perp = tmp.perp.copy(pole).addScaledVector(ax, -pole.dot(ax));
    if (perp.lengthSq() < 1e-6) {
      perp.set(0, 1, 0).addScaledVector(ax, -ax.y);
      if (perp.lengthSq() < 1e-6) perp.set(1, 0, 0).addScaledVector(ax, -ax.x);
    }
    perp.normalize();
    out.copy(A).addScaledVector(ax, a).addScaledVector(perp, h);
    return T;
  }

  /* Apply a pose. pose fields are character-local metres / radians. */
  function applyPose(rig, pose) {
    const B = rig.B, Q = rig.Q, P = rig.P, rest = rig.rest, has = rig.has;
    const qa = tmp.q1, qb = tmp.q2, qc = tmp.q3;
    const eu = tmp.e;

    // Set the character-space orientation of `name` from its parent's posed quat.
    function follow(name, parent, rx, ry, rz) {
      if (!has[name]) return;
      const pq = (parent && Q[parent]) ? Q[parent] : Q.Root;
      qa.copy(pq).multiply(B.localQuat[name]);
      if (rx || ry || rz) {
        eu.set(rx || 0, ry || 0, rz || 0, 'YXZ');
        qc.setFromEuler(eu);
        qa.multiply(qc);
      }
      Q[name].copy(qa);
    }
    // Character-space position from the parent's posed offset.
    function fkPos(name, parent) {
      if (!has[name]) return;
      const pq = (parent && Q[parent]) ? Q[parent] : Q.Root;
      const pp = (parent && P[parent]) ? P[parent] : P.Root;
      qb.copy(pq).multiply(B.invRestQuat[parent]);
      const v = tmp.v1.copy(B.restPos[name]).sub(B.restPos[parent]).applyQuaternion(qb);
      P[name].copy(pp).add(v);
    }
    // Aim a limb bone so its rest +Y direction points along `dir`.
    function aim(name, dir) {
      shortestArc(tmp.v6.copy(B.yDir[name]), dir, qb);
      Q[name].copy(qb).multiply(B.restQuat[name]);
    }

    // Root stays at its rest orientation (child of the armature).
    Q.Root.copy(B.restQuat.Root);
    P.Root.copy(B.restPos.Root);

    // Hips: pelvis rotation is applied in character space over the rest tilt.
    eu.set(pose.hipsPitch, pose.hipsYaw, pose.hipsRoll, 'YXZ');
    qa.setFromEuler(eu);
    Q.Hips.copy(B.restQuat.Hips).premultiply(qa);
    P.Hips.copy(B.restPos.Hips);
    P.Hips.x += pose.hipsX; P.Hips.y += pose.hipsY; P.Hips.z += pose.hipsZ;

    // Spine chain: distribute lean / twist / side through Abdomen→Chest.
    if (has.Abdomen) { follow('Abdomen', 'Hips', pose.lean * 0.30, pose.twist * 0.25, pose.side * 0.35); fkPos('Abdomen', 'Hips'); }
    if (has.Torso) { follow('Torso', 'Abdomen', pose.lean * 0.35, pose.twist * 0.35, pose.side * 0.35); fkPos('Torso', 'Abdomen'); }
    if (has.Chest) { follow('Chest', 'Torso', pose.lean * 0.35, pose.twist * 0.40, pose.side * 0.30); fkPos('Chest', 'Torso'); }
    if (has.Neck) { follow('Neck', 'Chest', pose.headPitch * 0.35, pose.headYaw * 0.4, 0); fkPos('Neck', 'Chest'); }
    if (has.Head) { follow('Head', 'Neck', pose.headPitch * 0.65, pose.headYaw * 0.6, 0); fkPos('Head', 'Neck'); }

    for (const [s] of SIDES) {
      const sh = 'Shoulder' + s, ua = 'UpperArm' + s, la = 'LowerArm' + s, hd = 'Hand' + s;
      if (has[sh]) { follow(sh, 'Chest', 0, 0, 0); fkPos(sh, 'Chest'); }
      if (has[ua]) { follow(ua, sh, 0, 0, 0); fkPos(ua, sh); }
    }
    for (const [s] of SIDES) {
      const ul = 'UpperLeg' + s, ll = 'LowerLeg' + s;
      if (!has[ul]) continue;
      const up = B.parent[ul] || 'Root';
      follow(ul, up, 0, 0, 0);
      fkPos(ul, up);
      if (!has[ll]) continue;
      follow(ll, ul, 0, 0, 0);
      fkPos(ll, ul);
    }

    // Arms: analytic two-bone IK toward hand targets relative to the shoulder.
    for (const [s] of SIDES) {
      const ua = 'UpperArm' + s, la = 'LowerArm' + s, hd = 'Hand' + s;
      if (!has[ua] || !has[la] || !has[hd]) continue;
      const off = s === 'L' ? pose.armL : pose.armR;
      const pole = s === 'L' ? pose.poleL : pose.poleR;
      const A = tmp.v2.copy(P[ua]);
      const target = tmp.v3.set(A.x + off[0], A.y + off[1], A.z + off[2]);
      const T = twoBone(A, target, tmp.v4.set(pole[0], pole[1], pole[2]), B.armU[s], B.armL[s], tmp.elbow);
      P[la].copy(tmp.elbow);
      P[hd].copy(T);
      aim(ua, tmp.v5.copy(tmp.elbow).sub(A).normalize());
      aim(la, tmp.v5.copy(T).sub(tmp.elbow).normalize());
      // Hand follows the forearm with a relaxed wrist.
      Q[hd].copy(Q[la]).multiply(B.localQuat[hd]);
    }

    // Legs: two-bone IK toward the rest foot position plus stride offsets.
    for (const [s] of SIDES) {
      const ul = 'UpperLeg' + s, ll = 'LowerLeg' + s, ft = 'Foot' + s;
      if (!has[ul] || !has[ll] || !has[ft]) continue;
      const off = s === 'L' ? pose.footL : pose.footR;
      const pole = s === 'L' ? pose.legPoleL : pose.legPoleR;
      const A = tmp.v2.copy(P[ul]);
      const fr = B.footRest[s];
      // The leg root in the skeleton may hang off Hips or (woman) directly
      // off Root. Target the foot in the same space the model root shift
      // uses: rest foot + stride, minus the root shift, plus whatever
      // offset P already inherited for the leg's parent bone.
      const up = B.parent[ul] || 'Root';
      const hx = P[up].x - B.restPos[up].x - pose.hipsX;
      const hy = P[up].y - B.restPos[up].y - pose.hipsY;
      const hz = P[up].z - B.restPos[up].z - pose.hipsZ;
      const target = tmp.v3.set(fr.x + off[0] + hx, fr.y + off[1] + hy, fr.z + off[2] + hz);
      const T = twoBone(A, target, tmp.v4.set(pole[0], pole[1], pole[2]), B.legU[s], B.legL[s], tmp.elbow);
      P[ll].copy(tmp.elbow);
      P[ft].copy(T);
      aim(ul, tmp.v5.copy(tmp.elbow).sub(A).normalize());
      aim(ll, tmp.v5.copy(T).sub(tmp.elbow).normalize());
      // Planted feet stay flat; pose pitch rocks heel/toe.
      qa.setFromAxisAngle(tmp.v6.set(1, 0, 0), s === 'L' ? pose.footPitchL : pose.footPitchR);
      Q[ft].copy(B.restQuat[ft]).premultiply(qa);
    }

    // Write local bone quaternions top-down.
    for (const name of B.order) {
      if (name === 'Root') continue;
      const bone = rig.bones[name];
      if (!bone) continue;
      const par = B.parent[name];
      const parentQ = par && Q[par] ? Q[par] : Q.Root;
      qb.copy(parentQ).invert().multiply(Q[name]);
      bone.quaternion.copy(qb);
    }

    // Whole-body offset (bob / sway / surge) in anchor metres.
    const sc = rig.scale;
    rig.model.position.set(pose.hipsX * sc, pose.hipsY * sc, pose.hipsZ * sc);
  }


  /* ---------------- pose library ---------------- */
  function poseWalk(p, v, run) {
    resetPose(p);
    const A = run ? 0.30 : 0.235, lift = run ? 0.20 : 0.095;
    const ph = v.phase, c = Math.cos(ph), s = Math.sin(ph);
    p.hipsY = (run ? -0.085 : -0.05) + (run ? 0.028 : 0.016) * Math.cos(2 * ph);
    p.hipsX = (run ? 0.018 : 0.022) * s;
    p.hipsYaw = -(run ? 0.16 : 0.11) * c;
    p.hipsRoll = (run ? 0.05 : 0.035) * s;
    p.lean = run ? 0.26 : 0.07;
    p.twist = (run ? 0.24 : 0.15) * c;
    p.side = -(run ? 0.04 : 0.025) * s;
    p.headPitch = run ? -0.10 : 0.03;
    p.headYaw = -(run ? 0.12 : 0.09) * c;
    p.footL[0] = 0.012; p.footL[1] = lift * Math.max(0, -s); p.footL[2] = A * c;
    p.footR[0] = -0.012; p.footR[1] = lift * Math.max(0, s); p.footR[2] = -A * c;
    p.footPitchL = -0.22 * c + (run ? 0.15 * Math.max(0, -s) : 0);
    p.footPitchR = 0.22 * c + (run ? 0.15 * Math.max(0, s) : 0);
    const armA = run ? 0.20 : 0.125;
    p.armL[0] = 0.135; p.armL[1] = (run ? -0.25 : -0.355) + (run ? 0.10 : 0.045) * Math.max(0, -c);
    p.armL[2] = 0.06 - armA * c;
    p.armR[0] = -0.135; p.armR[1] = (run ? -0.25 : -0.355) + (run ? 0.10 : 0.045) * Math.max(0, c);
    p.armR[2] = 0.06 + armA * c;
    p.poleL[0] = 0.55; p.poleL[2] = -0.9;
    p.poleR[0] = -0.55; p.poleR[2] = -0.9;
    return p;
  }

  function poseIdle(p, v, t, gesture) {
    resetPose(p);
    const sd = v.seed, b = Math.sin(t * 1.5 + sd);
    p.hipsY = -0.024 - 0.004 * b;
    p.hipsX = 0.016 * Math.sin(t * 0.42 + sd);
    p.hipsRoll = -0.02 * Math.sin(t * 0.42 + sd);
    p.lean = 0.045 + 0.015 * b;
    p.twist = 0.05 * Math.sin(t * 0.3 + sd * 1.3);
    p.side = 0.03 * Math.sin(t * 0.42 + sd);
    p.headYaw = 0.38 * Math.sin(t * 0.26 + sd * 1.7) * (0.6 + 0.4 * Math.sin(t * 0.11 + sd));
    p.headPitch = 0.05 + 0.04 * Math.sin(t * 0.37 + sd);
    p.footL[0] = 0.02; p.footR[0] = -0.02;
    p.armL[0] = 0.135 + 0.008 * b; p.armL[1] = -0.36 + 0.008 * b; p.armL[2] = 0.05 + 0.02 * Math.sin(t * 0.6 + sd);
    p.armR[0] = -0.135 - 0.008 * b; p.armR[1] = -0.36 - 0.008 * b; p.armR[2] = 0.05 + 0.02 * Math.sin(t * 0.6 + sd + 1.1);
    if (gesture) {
      const raw = Math.sin(t * 0.85 + sd * 0.7), g = raw > 0 ? Math.min(1, raw * 2.4) : 0;
      if (g > 0) {
        p.armR[0] = lerp(p.armR[0], -0.21 + 0.04 * Math.sin(t * 6.4), g);
        p.armR[1] = lerp(p.armR[1], -0.10 + 0.02 * Math.sin(t * 5.1), g);
        p.armR[2] = lerp(p.armR[2], 0.27, g);
        p.poleR[0] = lerp(p.poleR[0], -0.9, g); p.poleR[1] = lerp(p.poleR[1], -0.3, g); p.poleR[2] = lerp(p.poleR[2], -0.25, g);
        p.twist -= 0.16 * g; p.headYaw -= 0.18 * g;
      }
    }
    return p;
  }

  function poseHoe(p, v, t) {
    resetPose(p);
    const w = t * TAU / 2.2 + v.seed, s = 0.5 - 0.5 * Math.cos(w);
    p.hipsY = -0.05 - 0.03 * s;
    p.hipsYaw = -0.12 + 0.06 * s;
    p.lean = 0.20 + 0.24 * s;
    p.twist = -0.18 + 0.10 * s;
    p.side = 0.03 * Math.sin(t * 0.7);
    p.headPitch = 0.30 + 0.08 * s; p.headYaw = 0.06 * Math.sin(t * 0.5 + v.seed);
    p.footL[0] = 0.07; p.footL[2] = 0.09; p.footR[0] = -0.06; p.footR[2] = -0.10;
    p.armL[0] = -0.05; p.armL[1] = lerp(0.02, -0.16, s); p.armL[2] = lerp(0.17, 0.32, s);
    p.armR[0] = 0.04; p.armR[1] = lerp(-0.02, -0.30, s); p.armR[2] = lerp(0.14, 0.33, s);
    p.poleL[0] = 0.85; p.poleL[1] = -0.15; p.poleL[2] = -0.45;
    p.poleR[0] = -0.85; p.poleR[1] = -0.15; p.poleR[2] = -0.45;
    return p;
  }

  function poseHammer(p, v, t) {
    resetPose(p);
    const w = t * TAU / 0.78 + v.seed, raw = 0.5 - 0.5 * Math.cos(w), s = raw * raw * (3 - 2 * raw);
    p.hipsY = -0.05 - 0.02 * s;
    p.hipsYaw = 0.10 - 0.08 * s;
    p.lean = 0.24 + 0.14 * s;
    p.twist = 0.10 - 0.12 * s;
    p.side = -0.02;
    p.headPitch = 0.34; p.headYaw = -0.06;
    p.footL[0] = 0.06; p.footL[2] = 0.10; p.footR[0] = -0.05; p.footR[2] = -0.10;
    p.armR[0] = lerp(-0.22, -0.05, s); p.armR[1] = lerp(0.12, -0.33, s); p.armR[2] = lerp(0.08, 0.35, s);
    p.poleR[0] = lerp(-0.95, -0.45, s); p.poleR[1] = lerp(0.12, -0.35, s); p.poleR[2] = lerp(-0.25, -0.82, s);
    p.armL[0] = 0.07; p.armL[1] = -0.27 + 0.015 * Math.sin(w * 2); p.armL[2] = 0.31;
    p.poleL[0] = 0.75; p.poleL[1] = -0.25; p.poleL[2] = -0.6;
    return p;
  }

  function poseChop(p, v, t) {
    resetPose(p);
    const w = t * TAU / 1.15 + v.seed, raw = 0.5 - 0.5 * Math.cos(w), s = raw * raw * (3 - 2 * raw);
    p.hipsY = -0.05 - 0.03 * s;
    p.hipsYaw = 0.14 - 0.14 * s;
    p.lean = 0.12 + 0.36 * s;
    p.twist = 0.16 - 0.20 * s;
    p.headPitch = 0.20 + 0.20 * s;
    p.footL[0] = 0.07; p.footL[2] = 0.10; p.footR[0] = -0.07; p.footR[2] = -0.10;
    p.armR[0] = lerp(-0.05, -0.02, s); p.armR[1] = lerp(0.21, -0.28, s); p.armR[2] = lerp(0.06, 0.34, s);
    p.armL[0] = lerp(0.02, 0.04, s); p.armL[1] = lerp(0.20, -0.20, s); p.armL[2] = lerp(0.10, 0.33, s);
    p.poleR[0] = lerp(-0.9, -0.45, s); p.poleR[1] = 0.05; p.poleR[2] = lerp(0.1, -0.85, s);
    p.poleL[0] = lerp(0.9, 0.45, s); p.poleL[1] = 0.05; p.poleL[2] = lerp(0.1, -0.85, s);
    return p;
  }

  function poseSweep(p, v, t) {
    resetPose(p);
    const w = t * TAU / 1.7 + v.seed, s = Math.sin(w), c = Math.cos(w);
    p.hipsY = -0.045 - 0.015 * c;
    p.hipsX = 0.02 * s;
    p.lean = 0.22 + 0.05 * s;
    p.twist = 0.22 * s;
    p.side = 0.06 * s;
    p.headPitch = 0.28; p.headYaw = -0.15 * s;
    p.footL[0] = 0.05; p.footL[2] = 0.06; p.footR[0] = -0.05; p.footR[2] = -0.06;
    p.armR[0] = 0.02 - 0.17 * s; p.armR[1] = -0.30 + 0.03 * c; p.armR[2] = 0.28;
    p.armL[0] = -0.04 - 0.17 * s; p.armL[1] = -0.17 + 0.03 * c; p.armL[2] = 0.26;
    p.poleR[0] = -0.8; p.poleR[1] = -0.2; p.poleR[2] = -0.55;
    p.poleL[0] = 0.8; p.poleL[1] = -0.2; p.poleL[2] = -0.55;
    return p;
  }

  function poseVend(p, v, t) {
    resetPose(p);
    const raw = Math.sin(t * 1.05 + v.seed), g = raw > 0 ? Math.min(1, raw * 2.2) : 0;
    p.hipsY = -0.022;
    p.hipsX = 0.018 * Math.sin(t * 0.5 + v.seed);
    p.lean = 0.05 - 0.02 * g;
    p.twist = 0.10 - 0.22 * g;
    p.side = 0.03 * Math.sin(t * 0.5 + v.seed);
    p.headPitch = 0.04 - 0.05 * g;
    p.headYaw = 0.32 * Math.sin(t * 0.33 + v.seed * 2) - 0.15 * g;
    p.armL[0] = 0.14; p.armL[1] = -0.35 + 0.012 * Math.sin(t * 1.6 + v.seed); p.armL[2] = 0.09;
    p.poleL[0] = 0.55; p.poleL[1] = -0.2; p.poleL[2] = -0.9;
    p.armR[0] = lerp(-0.135, -0.22, g) + 0.035 * Math.sin(t * 6.2) * g;
    p.armR[1] = lerp(-0.355, -0.10, g);
    p.armR[2] = lerp(0.05, 0.28, g);
    p.poleR[0] = lerp(-0.65, -0.9, g); p.poleR[1] = lerp(-0.1, -0.3, g); p.poleR[2] = lerp(-0.85, -0.25, g);
    return p;
  }

  function poseGuard(p, v, t) {
    resetPose(p);
    p.hipsY = -0.02;
    p.hipsX = 0.012 * Math.sin(t * 0.35 + v.seed);
    p.lean = 0.03;
    p.twist = 0.06 * Math.sin(t * 0.22 + v.seed);
    p.side = 0.02 * Math.sin(t * 0.35 + v.seed);
    p.headYaw = 0.55 * Math.sin(t * 0.24 + v.seed * 2);
    p.headPitch = 0.02;
    p.footL[0] = 0.05; p.footR[0] = -0.05;
    p.armL[0] = 0.10; p.armL[1] = -0.25; p.armL[2] = 0.15;
    p.armR[0] = -0.10; p.armR[1] = -0.26; p.armR[2] = 0.16;
    p.poleL[0] = 0.85; p.poleL[1] = -0.15; p.poleL[2] = -0.5;
    p.poleR[0] = -0.85; p.poleR[1] = -0.15; p.poleR[2] = -0.5;
    return p;
  }

  function poseCower(p, v, t) {
    resetPose(p);
    const shiver = Math.sin(t * 11 + v.seed) * 0.008;
    p.hipsY = -0.30 + shiver;
    p.hipsX = 0.01 * Math.sin(t * 2.1 + v.seed);
    p.hipsPitch = 0.15;
    p.lean = 0.52 + 0.03 * Math.sin(t * 2.6 + v.seed);
    p.side = 0.04 * Math.sin(t * 0.9 + v.seed);
    p.headPitch = 0.42;
    p.headYaw = 0.35 * Math.sin(t * 1.6 + v.seed) * (0.5 + 0.5 * Math.sin(t * 0.7));
    p.footL[0] = 0.03; p.footR[0] = -0.03;
    p.footL[2] = 0.01; p.footR[2] = -0.01;
    p.armL[0] = 0.10; p.armL[1] = -0.02 + shiver; p.armL[2] = 0.22;
    p.armR[0] = -0.10; p.armR[1] = 0.0 - shiver; p.armR[2] = 0.23;
    p.poleL[0] = 0.9; p.poleL[1] = -0.3; p.poleL[2] = 0.2;
    p.poleR[0] = -0.9; p.poleR[1] = -0.3; p.poleR[2] = 0.2;
    return p;
  }

  const WORK_POSE = { hoe: poseHoe, hammer: poseHammer, chop: poseChop, sweep: poseSweep, vend: poseVend, guard: poseGuard };

  /* ---------------- settlement plans (world coordinates) ---------------- */
  const PLAN = {
    highland: {
      seed: 0x51a1,
      staff: [
        { id: 'farmer-west', work: 'hoe', model: 'farmer', height: 1.8, tool: 'hoe', x: -50.45, z: 15.2, yaw: -Math.PI / 2 },
        { id: 'farmer-south', work: 'hoe', model: 'farmer', height: 1.85, tool: 'hoe', x: -53.7, z: 22.15, yaw: Math.PI },
      ],
      residents: 4,
      animals: [
        { key: 'cow', height: 1.58, radius: 0.6, base: 0.5, region: { x: -43.4, z: 19.5, hx: 5.2, hz: 1.1 }, start: { x: -47.6, z: 19.4, yaw: 1.2 } },
        { key: 'cow', height: 1.76, radius: 0.6, base: 0.46, region: { x: -43.4, z: 19.5, hx: 5.2, hz: 1.1 }, start: { x: -43.4, z: 19.9, yaw: -1.05 } },
        { key: 'donkey', height: 1.55, radius: 0.5, base: 0.62, region: { x: -43.4, z: 19.5, hx: 5.2, hz: 1.1 }, start: { x: -38.9, z: 19.45, yaw: 1.9 } },
      ],
    },
    forge: {
      seed: 0x51a2,
      staff: [
        { id: 'smith-west', work: 'hammer', model: 'townsman', height: 1.86, tool: 'hammer', x: 44.4, z: 47.2, yaw: 0, anvil: true },
        { id: 'smith-east', work: 'hammer', model: 'townsman', height: 1.8, tool: 'hammer', x: 47.7, z: 47.15, yaw: 0, anvil: true },
      ],
      residents: 3,
      animals: [],
    },
    desert: {
      seed: 0x51a3,
      staff: [
        { id: 'merchant-north', work: 'vend', model: 'woman', height: 1.68, x: 24.75, z: 21.15, yaw: Math.atan2(-2.75, -0.15) },
        { id: 'merchant-south', work: 'vend', model: 'townsman', height: 1.8, x: 11.25, z: 14.85, yaw: Math.atan2(2.75, 0.15) },
      ],
      residents: 3,
      animals: [],
    },
    stormwall: {
      seed: 0x51a4,
      staff: [
        { id: 'harbour-merchant', work: 'vend', model: 'townsman', height: 1.8, x: 55.15, z: -15, yaw: -Math.PI / 2 },
      ],
      residents: 4,
      animals: [
        // Kept north of the hay bales (x 53.4..56.6, z -13.5..-12.3) and the
        // quay lantern so the horse never wades through props.
        { key: 'horse', height: 2.4, radius: 0.7, base: 0.85, region: { x: 51.9, z: -10.4, hx: 2.9, hz: 1.25 }, start: { x: 50.3, z: -10.3, yaw: 0.12 } },
      ],
    },
    winterfell: {
      seed: 0x51a5,
      staff: [
        { id: 'woodcutter', work: 'chop', model: 'townsman', height: 1.84, tool: 'axe', x: -19.4, z: 41.3, yaw: Math.PI },
      ],
      residents: 4,
      animals: [
        { key: 'deer', height: 1.55, radius: 0.5, base: 0.82, region: { x: -9.35, z: 42.3, hx: 2.05, hz: 3.7 }, start: { x: -9.4, z: 42.5, yaw: -0.85 } },
        { key: 'stag', height: 2.35, radius: 0.55, base: 0.7, region: { x: -9.35, z: 42.3, hx: 2.05, hz: 3.7 }, start: { x: -9.2, z: 40.2, yaw: 0.45 } },
      ],
    },
    castleville: {
      seed: 0x51a6,
      staff: [
        { id: 'groundskeeper', work: 'sweep', model: 'townsman', height: 1.8, tool: 'broom', x: -46.5, z: 13.5, yaw: 0.15 },
        { id: 'memorial-watcher', work: 'guard', model: 'townsman', height: 1.86, x: -48.0, z: 19.4, yaw: Math.PI },
      ],
      residents: 3,
      animals: [],
    },
  };

  /* ---------------- original-geometry hand tools ---------------- */
  function makeTool(type, mats) {
    const g = new THREE.Group();
    const mesh = (geo, mat, x, y, z, rx) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x || 0, y || 0, z || 0);
      if (rx) m.rotation.x = rx;
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
      return m;
    };
    if (type === 'hammer') {
      mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.4, 6), mats.wood, 0, 0.14, 0);
      mesh(new THREE.BoxGeometry(0.08, 0.085, 0.2), mats.iron, 0, 0.33, 0);
    } else if (type === 'hoe') {
      mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.0, 6), mats.wood, 0, 0.33, 0);
      mesh(new THREE.BoxGeometry(0.045, 0.24, 0.13), mats.iron, 0, 0.83, 0.05, 0.55);
    } else if (type === 'axe') {
      mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.62, 6), mats.wood, 0, 0.24, 0);
      mesh(new THREE.BoxGeometry(0.065, 0.21, 0.17), mats.iron, 0, 0.50, 0.05, 0.18);
    } else if (type === 'broom') {
      mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.95, 6), mats.wood, 0, 0.32, 0);
      mesh(new THREE.BoxGeometry(0.24, 0.16, 0.07), mats.straw, 0, 0.86, 0);
    }
    return g;
  }

  function attachGear(anchor,merchant){
    const pack=new THREE.Mesh(merchant?new THREE.BoxGeometry(.62,.72,.34):new THREE.CylinderGeometry(.44,.44,.11,8),
      new THREE.MeshToonMaterial({color:merchant?0x915634:0x476991,gradientMap:window.Toon?.init()}));
    if(!merchant)pack.rotation.x=Math.PI/2;
    const clasp=new THREE.Mesh(merchant?new THREE.BoxGeometry(.16,.16,.05):new THREE.OctahedronGeometry(.15),
      new THREE.MeshToonMaterial({color:0xffbd59,gradientMap:window.Toon?.init()}));
    if(merchant)clasp.position.z=-.19;
    else{
      clasp.position.y=-.075;
      const rim=new THREE.Mesh(new THREE.TorusGeometry(.404,.035,5,10),clasp.material);
      rim.rotation.x=Math.PI/2;rim.position.y=-.06;pack.add(rim);
    }
    pack.add(clasp);
    pack.position.set(0,1.12,-.28);anchor.add(pack);
  }

  function placeAnvils(root,anvils){
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x30353f, roughness: 0.52, metalness: 0.3 });
    const group = new THREE.Group();
    group.name = 'foundry-anvils';
    const geos = [
      [new THREE.BoxGeometry(0.48, 0.42, 0.4), 0, 0.21, 0],
      [new THREE.BoxGeometry(0.22, 0.28, 0.22), 0, 0.56, 0],
      [new THREE.BoxGeometry(0.78, 0.16, 0.32), 0, 0.78, 0],
      [new THREE.BoxGeometry(0.16, 0.09, 0.15), 0.45, 0.79, 0],
    ];
    for (const a of anvils) {
      const one = new THREE.Group();
      for (const [geo, x, y, z] of geos) {
        const mesh = new THREE.Mesh(geo, ironMat);
        mesh.position.set(x, y, z);
        mesh.castShadow = true; mesh.receiveShadow = true;
        one.add(mesh);
      }
      one.position.set(a.x, a.y||0, a.z);
      group.add(one);
    }
    root.add(group);
  }

  // Capital actors reuse the settlement rigs and poses. Only animate nearby
  // skeletons. Logical positions still advance across all five terraces.
  function installCapital(root) {
    initTmp();
    const schedule=CapitalLife.timeline(),people=[];
    const mats={
      wood:new THREE.MeshStandardMaterial({color:0x7a4a2a,roughness:.85}),
      iron:new THREE.MeshStandardMaterial({color:0x3a4048,roughness:.5,metalness:.35}),
      straw:new THREE.MeshStandardMaterial({color:0xc9a65a,roughness:.9})
    };
    CapitalLife.residents.forEach((spec,index)=>{
      const height=spec.watch?1.94:spec.model==='woman'?1.73:1.82;
      // A missing costume must not remove a quest contact on just one device.
      const limb=GameMapAssets.person(spec.model,height)||
        GameMapAssets.person('townsman',height)||GameMapAssets.person('woman',height)||
        GameMapAssets.person('farmer',height);
      if(!limb)return;
      const anchor=limb.anchor;
      anchor.name='capital-'+spec.id;anchor.visible=false;root.add(anchor);
      const tool=spec.tool?makeTool(spec.tool,mats):null;
      if(tool)anchor.add(tool);
      if(spec.watch||spec.id==='pip')attachGear(anchor,!spec.watch);
      if(spec.work==='hammer'){
        const {x,z}=spec.points.at(-1);
        placeAnvils(root,[{x,z:z+.8,y:CapitalNavigation.height(x,z+.8)}]);
      }
      people.push({anchor,rig:makeRig(limb),role:spec.id,spec,index,height,tool,
        seed:spec.seed,clock:0,phase:0,poseAt:-1,x:spec.points[0].x,z:spec.points[0].z});
    });
    function update(sky,x,z){
      if(!sky)return;
      const poses=schedule(sky.plan,sky.now),time=sky.elapsed;
      const far=root.userData.renderTier>2?45:72;
      for(const v of people){
        const pos=poses[v.index],spec=v.spec;
        v.x=pos.x;v.z=pos.z;v.y=CapitalNavigation.height(v.x,v.z);
        v.yaw=pos.yaw;v.status=CapitalLife.activity(spec,sky);
        const working=v.status==='At work'||spec.watch||(v.status==='On rounds'&&spec.tool==='broom');
        v.state=pos.walking?'walk':working?'work':'idle';
        v.anchor.position.set(v.x,v.y,v.z);
        const d2=(x-v.x)**2+(z-v.z)**2;
        if(d2>far*far){v.anchor.visible=false;continue;}
        const wasVisible=v.anchor.visible;
        v.anchor.visible=true;
        const turn=pos.yaw-v.anchor.rotation.y;
        v.anchor.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*
          (wasVisible?Math.min(1,Math.max(0,time-v.clock)*10):1);
        v.clock=time;
        if(wasVisible&&d2>20*20&&time-v.poseAt<.1)continue;
        v.poseAt=time;
        const p=v.rig.pose;
        if(pos.walking){
          const run=pos.speed>2.45;
          v.phase=time*TAU*(run?2.15:1.45)+v.seed;
          poseWalk(p,v,run);
        }else if(v.state==='work'&&WORK_POSE[spec.work])WORK_POSE[spec.work](p,v,time);
        else poseIdle(p,v,time,v.status==='On rounds');
        applyPose(v.rig,p);
        if(v.tool){
          v.tool.visible=v.state==='work';
          if(v.tool.visible){
            v.tool.position.copy(v.rig.P.HandR).multiplyScalar(v.rig.scale);
            v.tool.quaternion.copy(v.rig.Q.HandR);
          }
        }
      }
    }
    return {people,update,get peopleCount(){return people.length}};
  }

  /* ---------------- install ---------------- */
  function install(root, m, opts) {
    const A = window.GameMapAssets;
    if (!A || !THREE || !THREE.SkeletonUtils || !A.person || !A.roamer || !root) return null;
    const plan = PLAN[m && m.id];
    if (!plan) return null;
    initTmp();
    opts = opts || {};
    const colliders = opts.colliders || [];
    const pond = opts.pond || null;
    const arenaR = opts.arenaR || 76;
    const plots = opts.plots || root.userData.plots || [];
    const rng = rngFrom(plan.seed);
    const report = { people: [], workers: 0, residents: 0, animals: [], tools: 0, anvils: 0 };
    // Soft obstacles that are not gameplay colliders (hay bales and the like).
    const avoid = [];
    if (m.id === 'highland') {
      for (const x of [-36.7, -35.9]) avoid.push({ x, z: 20.7, r: 0.72 });
    } else if (m.id === 'stormwall') {
      for (const x of [54,55,56]) avoid.push({ x, z: -12.9, r: 0.55 });
    }
    // Include work fixtures before choosing any paths, including the smiths' exits.
    for (const spec of plan.staff) {
      if (spec.anvil && A.hasPerson(spec.model)) colliders.push({ x: spec.x, z: spec.z + 0.8, r: 0.3 });
    }

    function clearPoint(x, z, margin) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
      if (Math.hypot(x, z) > arenaR - 2.2) return false;
      if (pond && pond.rx) {
        const ex = (x - pond.x) / (pond.rx + margin), ez = (z - pond.z) / (pond.rz + margin);
        if (ex * ex + ez * ez < 1) return false;
      }
      for (let i = 0; i < avoid.length; i++) {
        const a = avoid[i];
        if (Math.hypot(x - a.x, z - a.z) < a.r + margin) return false;
      }
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (c.hx !== undefined) {
          if (Math.abs(x - c.x) < c.hx + margin && Math.abs(z - c.z) < c.hz + margin) return false;
        } else if (c.r !== undefined) {
          const dx = x - c.x, dz = z - c.z, rr = c.r + margin;
          if (dx * dx + dz * dz < rr * rr) return false;
        }
      }
      return true;
    }
    function clearSegment(x1, z1, x2, z2, margin) {
      const d = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.ceil(d / 0.3));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        if (!clearPoint(lerp(x1, x2, t), lerp(z1, z2, t), margin)) return false;
      }
      return true;
    }
    function snapClear(x, z, margin) {
      if (clearPoint(x, z, margin)) return { x, z, ok: true };
      for (const r of [0.35, 0.7, 1.05, 1.4, 1.8, 2.2, 2.8]) {
        for (let k = 0; k < 16; k++) {
          const a = k * TAU / 16, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
          if (clearPoint(px, pz, margin)) return { x: px, z: pz, ok: false };
        }
      }
      return { x, z, ok: false };
    }

    /* ---- resident routes: door → gate → street edge → shoulder stroll ---- */
    function makeRoutes() {
      const routes = [];
      for (let i = 0; i < plots.length; i++) {
        const lot = plots[i];
        if (!lot || !Number.isFinite(lot.front) || !Number.isFinite(lot.half) || !Number.isFinite(lot.cos)) continue;
        const P = (u, v) => ({ x: lot.x + u * lot.cos + v * lot.sin, z: lot.z - u * lot.sin + v * lot.cos });
        const door = P(lot.door, lot.d / 2 + 0.62);
        const gate = P(lot.door, lot.front - 0.25);
        const edge = P(lot.door, lot.front + lot.verge + 0.25);
        const yawOut = Math.atan2(lot.sin, lot.cos);
        if (!clearPoint(door.x, door.z, 0.34) || !clearPoint(gate.x, gate.z, 0.34) || !clearPoint(edge.x, edge.z, 0.34)) continue;
        if (!clearSegment(door.x, door.z, gate.x, gate.z, 0.32) || !clearSegment(gate.x, gate.z, edge.x, edge.z, 0.32)) continue;
        if (Math.abs(gate.x - edge.x) + Math.abs(gate.z - edge.z) < 0.4) continue;
        const laneYaw = Math.atan2(lot.cos, -lot.sin); // along the local +u axis (the street direction)
        let best = null;
        for (const sd of [-1, 1]) {
          let last = edge, len = 0;
          for (let k = 1; k <= 24; k++) {
            const cand = P(lot.door + sd * k * 0.5, lot.front + lot.verge + 0.25);
            if (Math.hypot(cand.x, cand.z) > arenaR - 3.6) break;
            if (!clearPoint(cand.x, cand.z, 0.34) || !clearSegment(last.x, last.z, cand.x, cand.z, 0.32)) break;
            last = cand; len = k * 0.5;
          }
          if (!best || len > best.len) best = { len, x: last.x, z: last.z, sd };
        }
        const route = [
          { x: door.x, z: door.z, yaw: yawOut, dwell: 0, act: 'home' },
          { x: gate.x, z: gate.z, yaw: yawOut, dwell: 0.7, act: 'look' },
          { x: edge.x, z: edge.z, yaw: best.sd > 0 ? laneYaw : laneYaw + Math.PI, dwell: 2.4, act: 'talk' },
        ];
        if (best.len >= 1.5) {
          route.push({ x: best.x, z: best.z, yaw: best.sd > 0 ? laneYaw : laneYaw + Math.PI, dwell: 2.8, act: 'look' });
        }
        routes.push({ lot, route, span: Math.hypot(best.x - edge.x, best.z - edge.z), index: i });
      }
      return routes;
    }
    function pickResidents(routes, count) {
      const pool = routes.slice();
      const picked = [];
      while (pool.length && picked.length < count) {
        let best = Infinity, first = 0, second = 1;
        for (let i=0; i<pool.length; i++) for (let j=i+1; j<pool.length; j++) {
          const a = pool[i].route[2], b = pool[j].route[2];
          const gap = distance(a,b);
          if (gap >= best) continue;
          const score = gap + (visible(a,b) ? 0 : 30);
          if (score < best) { best = score; first = i; second = j; }
        }
        picked.push(pool.splice(first,1)[0]);
        if (pool.length && picked.length < count) picked.push(pool.splice(second-1,1)[0]);
      }
      return picked;
    }
    // Search only at map creation. Cache free space on a half-metre lattice,
    // then remove unnecessary bends with swept clearance checks.
    const side = Math.ceil(arenaR * 4) + 1;
    let cells = new Int8Array(side * side), queue = new Int32Array(cells.length), parent = new Int32Array(cells.length);
    const cell = p => Math.round((p.z + arenaR) * 2) * side + Math.round((p.x + arenaR) * 2);
    const point = i => ({ x: (i % side) / 2 - arenaR, z: Math.floor(i / side) / 2 - arenaR });
    const visible = (a,b) => clearSegment(a.x,a.z,b.x,b.z,.32);
    function pathTo(start, goals) {
      if (!goals.length) return null;
      if (goals.length === 1 && visible(start,goals[0])) return [start,goals[0]];
      const ends = new Map(goals.map(g => [cell(g), g]));
      const first = cell(start);
      parent.fill(-1);
      parent[first] = first;
      queue[0] = first;
      let tail = 1;
      const steps = [1,-1,side,-side];
      // Narrow work aisles can sit between grid lines. Connect the exact
      // start to nearby visible cells instead of snapping through a fixture.
      for (let u=-3; u<=3; u++) for (let v=-3; v<=3; v++) {
        const j = first + u + v*side, p = point(j);
        if (j === first || !clearPoint(p.x,p.z,.39) || !visible(start,p)) continue;
        parent[j] = first;
        queue[tail++] = j;
      }
      for (let head = 0; head < tail; head++) {
        const i = queue[head];
        if (ends.has(i)) {
          const goal = ends.get(i), reverse = [goal];
          for (let j = i; j !== first; j = parent[j]) reverse.push(point(j));
          const path = [start];
          while (reverse.length) {
            const last = path[path.length-1];
            let k = reverse.length-1;
            if (!visible(last,reverse[k])) return null;
            while (k > 0 && visible(last,reverse[k-1])) k--;
            path.push(reverse[k]);
            reverse.length = k;
          }
          return path;
        }
        for (const step of steps) {
          const j = i + step;
          if (parent[j] !== -1) continue;
          if (!cells[j]) {
            const p = point(j);
            cells[j] = clearPoint(p.x,p.z,.39) ? 1 : -1;
          }
          if (cells[j] < 0 || (i === first && !visible(start,point(j)))) continue;
          parent[j] = i;
          queue[tail++] = j;
        }
      }
      return null;
    }

    const routes = makeRoutes();
    const people = [], animals = [], anvils = [];
    const toolMats = {
      wood: new THREE.MeshStandardMaterial({ color: 0x7a4a2a, roughness: 0.85 }),
      iron: new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.5, metalness: 0.35 }),
      straw: new THREE.MeshStandardMaterial({ color: 0xc9a65a, roughness: 0.9 }),
    };
    const modelFor = () => {
      const r = rng();
      return r < 0.36 ? 'farmer' : r < 0.68 ? 'townsman' : 'woman';
    };
    const heightFor = key => key === 'woman' ? 1.63 + rng() * 0.1 : key === 'farmer' ? 1.74 + rng() * 0.12 : 1.76 + rng() * 0.12;

    /* ---- residents ---- */
    const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
    const homes = pickResidents(routes, plan.residents || 0);
    for (const ri of homes) {
      const model = modelFor();
      const limb = A.person(model, heightFor(model));
      if (!limb) continue;
      const rig = makeRig(limb);
      const anchor = limb.anchor;
      anchor.name = 'villager-resident-' + report.residents;
      root.add(anchor);
      const v = {
        kind: 'resident', role: 'resident', model, rig, anchor, tool: null,
        route: ri.route, from: 0, dir: 1, to: 1, state: 'hidden', visible: false,
        x: ri.route[0].x, z: ri.route[0].z, yaw: ri.route[0].yaw, lookYaw: ri.route[0].yaw,
        timer: 0.6 + rng() * 3.2, phase: 0, clock: 0, seed: rng() * TAU, rng: rngFrom(Math.floor(rng() * 1e9) + 7),
        home: ri.route[0], front: ri.route.slice(0,3),
      };
      anchor.position.set(v.x, 0, v.z);
      anchor.rotation.y = v.yaw;
      anchor.visible = false;
      people.push(v);
      report.residents++;
    }

    const patrols=[];
    function addPatrols(){
      if(patrols.length)return;
      for(const [i,role] of ['Guard','Merchant'].entries()){
        const route=opts.town ? (i ?
          [{x:-6,z:3},{x:-6,z:-5},{x:1,z:-6}] :
          [{x:3,z:-4},{x:4,z:0},{x:3,z:4}]) : homes[i]?.route;
        if(!route || route.length<2)continue;
        const limb=A.person(i?'woman':'townsman',i?1.75:1.95);
        if(!limb)continue;
        const anchor=limb.anchor;
        const v={role,route,patrol:true,anchor,rig:makeRig(limb),rng:rngFrom(78+i),home:route[0],clock:0,
          x:route[1].x,z:route[1].z,yaw:route[0].yaw,phase:0,seed:i,dir:1,from:1,to:1,state:'walk'};
        anchor.position.set(v.x,0,v.z);
        attachGear(anchor,!!i);
        root.add(anchor);patrols.push(v);
      }
    }
    // Pair neighbours. The visitor stops short of the threshold while the
    // host steps outside. On the next visit they swap roles.
    const visits = [];
    const neighbours = people.slice();
    function visitRoute(a,b) {
      const street = pathTo(a.front[2],[b.front[2]]);
      if (!street) return null;
      const door = b.home;
      const stop = { x: door.x + Math.sin(door.yaw)*1.65, z: door.z + Math.cos(door.yaw)*1.65,
        yaw: door.yaw + Math.PI, act: 'visit', dwell: 4 };
      return [...a.front, ...street.slice(1,-1).map(p => ({...p, act:'pass'})), b.front[2], b.front[1], stop];
    }
    while (neighbours.length) {
      const guest = neighbours.shift(), edge = guest.front[2];
      const near = (a,b) => distance(edge,a.front[2])-distance(edge,b.front[2]);
      const host = neighbours.shift();
      if (!host) {
        const other = routes.filter(r=>!homes.includes(r)).map(r=>({front:r.route,home:r.route[0]})).sort(near)[0];
        if (other) guest.route = visitRoute(guest,other) || guest.route;
        break;
      }
      const out = visitRoute(guest,host), back = visitRoute(host,guest);
      if (!out || !back) continue;
      const pair = { guest, host, out, back, active:false, chat:0 };
      guest.pair = host.pair = pair;
      visits.push(pair);
    }
    report.pairs = visits.length;
    function updateVisit(pair,dt) {
      const {guest,host} = pair;
      if (threat) {
        pair.chat = 0;
        return;
      }
      if (guest.state === 'hidden' && host.state === 'hidden') {
        if (pair.active) {
          pair.active = false;
          pair.guest = host; pair.host = guest;
          [pair.out,pair.back] = [pair.back,pair.out];
          return;
        }
        if (guest.timer > 0 || host.timer > 0) return;
        pair.active = true;
        guest.route = pair.out;
        host.state = 'waiting';
        host.yaw = host.home.yaw;
        host.lookYaw = host.home.yaw;
        host.visible = true;
      }
      if (guest.state !== 'idle' || guest.from !== guest.route.length-1) return;
      pair.chat += dt;
      guest.timer = 5;
      if (pair.chat >= 4.4) {
        pair.chat = 0;
        guest.timer = 0;
        host.state = 'hidden'; host.visible = host.anchor.visible = false;
        host.timer = 3;
      }
    }

    /* ---- staff at districts ---- */
    const shelters = routes.map(r=>r.route[0]);
    const staff = opts.town ? [
      {id:'smith-plaza',work:'hammer',model:'townsman',height:1.86,tool:'hammer',x:0,z:-4,yaw:0,anvil:true},
      {id:'merchant-plaza',work:'vend',model:'woman',height:1.75,x:-4,z:-3,yaw:0},
      {id:'woodcutter-plaza',work:'chop',model:'townsman',height:1.8,tool:'axe',x:-7,z:6,yaw:1},
      ...plan.staff
    ] : plan.staff;
    for (const spec of staff || []) {
      const limb = A.person(spec.model, spec.height);
      if (!limb) continue;
      const rig = makeRig(limb);
      const anchor = limb.anchor;
      anchor.name = 'villager-' + spec.id;
      root.add(anchor);
      let tool = null;
      if (spec.tool) {
        tool = makeTool(spec.tool, toolMats);
        tool.name = 'villager-tool-' + spec.id;
        anchor.add(tool);
        report.tools++;
      }
      const pos = snapClear(spec.x, spec.z, 0.42);
      const escape = pathTo(pos,shelters);
      const refuge = escape && escape[escape.length-1];
      if (refuge) shelters.splice(shelters.indexOf(refuge),1);
      const v = {
        kind: 'worker', role: spec.id, work: spec.work, model: spec.model, rig, anchor, tool,
        x: pos.x, z: pos.z, yaw: spec.yaw, workPos: { x: pos.x, z: pos.z, yaw: spec.yaw }, refuge,
        state: 'work', visible: true, pendingFlee: false, reactTimer: 0, escape, leg: 0,
        phase: 0, clock: 0, seed: rng() * TAU, rng: rngFrom(Math.floor(rng() * 1e9) + 11),
        anvil: spec.anvil ? { x: spec.x, z: spec.z + 0.8 } : null,
      };
      anchor.position.set(v.x, 0, v.z);
      anchor.rotation.y = v.yaw;
      people.push(v);
      anvils.push(v.anvil);
      report.workers++;
      report.people.push({ role: spec.id, model: spec.model, x: pos.x, z: pos.z, snapped: !pos.ok, hasRefuge: !!refuge, refuge });
    }
    cells = queue = parent = null;

    /* ---- original foundry anvils ---- */
    report.anvils=anvils.filter(Boolean).length;
    if(report.anvils)placeAnvils(root,anvils.filter(Boolean));

    /* ---- roaming livestock and wildlife ---- */
    function inRegion(reg, x, z) {
      if (reg.r !== undefined) return Math.hypot(x - reg.x, z - reg.z) <= reg.r;
      return Math.abs(x - reg.x) <= reg.hx && Math.abs(z - reg.z) <= reg.hz;
    }
    for (let i = 0; i < (plan.animals || []).length; i++) {
      const spec = plan.animals[i];
      const rig = A.roamer(spec.key, spec.height);
      if (!rig) { report.animals.push({ key: spec.key, ok: false }); continue; }
      const anchor = rig.anchor;
      anchor.position.set(spec.start.x, 0, spec.start.z);
      anchor.rotation.y = spec.start.yaw || 0;
      root.add(anchor);
      rig.play('idle', 0);
      const a = {
        rig, anchor, key: spec.key, spec, x: spec.start.x, z: spec.start.z, yaw: spec.start.yaw || 0,
        radius: spec.radius || 0.55, moving: false, target: null, timer: 1.2 + i * 1.4,
        panic: false, calmClip: i % 2 ? 'eat' : 'low', rng: rngFrom(0x9e37 + i * 7919),
      };
      animals.push(a);
      report.animals.push({ key: spec.key, ok: true, x: a.x, z: a.z });
    }

    /* ---------------- runtime behaviour ---------------- */
    function turnTo(v, yaw, dt, rate) {
      let d = yaw - v.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      v.yaw += d * Math.min(1, rate * dt);
    }
    function moveTo(v, tx, tz, speed, dt) {
      const dx = tx - v.x, dz = tz - v.z, dist = Math.hypot(dx, dz);
      if (dist < 1e-4) return 0;
      const step = Math.min(dist, speed * dt);
      v.x += dx / dist * step; v.z += dz / dist * step;
      turnTo(v, Math.atan2(dx, dz), dt, 8);
      return dist - step;
    }

    function updateResident(v, dt, alarm) {
      const route = v.route, n = route.length;
      if (v.state === 'hidden') {
        v.timer = Math.max(0, v.timer - dt);
        if (v.anchor.visible) v.anchor.visible = false;
        if (v.timer <= 0 && !alarm && (!v.pair || (v.pair.active && v.pair.guest === v && v.pair.host.state === 'waiting'))) {
          v.visible = true; v.dir = 1; v.from = 0; v.to = Math.min(1, n - 1); v.state = 'walk';
          v.yaw = v.home.yaw;
        } else return;
      } else if (v.state === 'walk' || v.state === 'flee') {
        const run = v.state === 'flee';
        const node = route[v.to];
        if (!node) { v.state = 'flee'; v.to = 0; return; }
        const left = moveTo(v, node.x, node.z, run ? 3.3 : 1.35, dt);
        v.phase += dt * TAU * (run ? 2.15 : 1.45);
        if (left <= 0.05) {
          const arrived = v.to;
          v.from = arrived;
          v.x = node.x; v.z = node.z;
          if (run) {
            if (arrived === 0) {
              v.state = 'hidden'; v.visible = false; v.anchor.visible = false;
              v.timer = alarm ? 0.5 : 0.5 + v.rng() * 1.2;
              return;
            }
            if (alarm || v.pair) {
              v.to = arrived - 1; v.dir = -1;
            } else {
              const nd = route[arrived];
              v.state = 'idle'; v.timer = 0.6 + v.rng() * 0.8; v.lookYaw = nd.yaw;
              v.dir = arrived >= n - 1 ? -1 : 1;
            }
            return;
          }
          if (node.act === 'home') {
            if(v.patrol){v.dir=1;v.to=1;return;}
            v.state = 'hidden'; v.visible = false; v.anchor.visible = false;
            v.timer = 5 + v.rng() * 5;
            return;
          }
          if (arrived >= n - 1) v.dir = -1;
          if (node.act === 'pass' || (v.pair && node.act !== 'visit')) {
            v.to = arrived + v.dir;
          } else {
            v.state = 'idle'; v.timer = node.dwell * (0.7 + v.rng() * 0.6); v.lookYaw = node.yaw;
          }
        }
      } else if (v.state === 'idle') {
        if (alarm) {
          if (v.from > 0) { v.state = 'flee'; v.to = v.from - 1; v.dir = -1; }
          else { v.state = 'hidden'; v.visible = false; v.anchor.visible = false; v.timer = 0.5; return; }
        } else {
          v.timer -= dt;
          turnTo(v, v.lookYaw, dt, 3.5);
          if (v.timer <= 0) {
            let next = v.from + v.dir;
            if (next < 0 || next >= n) { v.dir = -v.dir; next = v.from + v.dir; }
            v.to = clamp(next, 0, n - 1);
            v.state = 'walk';
          }
        }
      }
      const p = v.rig.pose;
      if (v.state === 'idle' || v.state === 'waiting') {
        const chat = v.pair?.chat || 0;
        const speaking = chat > 0 && (chat < 2.2) === (v.state === 'waiting');
        poseIdle(p, v, v.clock, false);
        if (chat) {
          turnTo(v,v.lookYaw,dt,5);
          const beat = Math.sin(Math.PI * (chat % 2.2) / 2.2);
          p.headYaw *= .15;
          p.headPitch += (speaking ? .045 : .12) * Math.sin(chat*6) * beat;
          if (speaking) {
            p.armR[1] += .27 * beat;
            p.armR[2] += .25 * beat;
            p.twist -= .12 * beat;
          }
        } else if (v.state === 'waiting') turnTo(v,v.home.yaw,dt,4);
      }
      else poseWalk(p, v, v.state === 'flee');
      applyPose(v.rig, p);
      v.visible = true;
      v.anchor.visible = true;
      v.anchor.position.set(v.x, 0, v.z);
      v.anchor.rotation.y = v.yaw;
    }

    function updateWorker(v, dt, alarm) {
      if (v.pendingFlee) {
        if (!alarm) v.pendingFlee = false;
        else {
          v.reactTimer -= dt;
          if (v.reactTimer <= 0) {
            v.pendingFlee = false;
            v.state = v.refuge ? 'flee' : 'cower';
          }
        }
      }
      const p = v.rig.pose;
      if (v.state === 'work') {
        v.x = v.workPos.x; v.z = v.workPos.z;
        turnTo(v, v.workPos.yaw, dt, 4);
        const wf = WORK_POSE[v.work] || poseIdle;
        wf(p, v, v.clock);
      } else if (v.state === 'flee' || v.state === 'return') {
        // leg always identifies the lower endpoint, even on mid-leg reversals.
        const run = v.state === 'flee';
        const goal = v.escape[v.leg + (run ? 1 : 0)];
        const left = moveTo(v, goal.x, goal.z, run ? 3.3 : 1.45, dt);
        v.phase += dt * TAU * (run ? 2.15 : 1.45);
        poseWalk(p, v, run);
        if (left <= .05) {
          v.x = goal.x; v.z = goal.z;
          if (run && v.leg === v.escape.length-2) v.state = 'cower';
          else if (!run && !v.leg) v.state = 'work';
          else v.leg += run ? 1 : -1;
        }
      } else if (v.state === 'cower') {
        turnTo(v, v.refuge ? v.refuge.yaw : v.workPos.yaw, dt, 3);
        poseCower(p, v, v.clock);
      }
      applyPose(v.rig, p);
      v.anchor.visible = true;
      v.anchor.position.set(v.x, 0, v.z);
      v.anchor.rotation.y = v.yaw;
      if (v.tool) {
        const show = v.state === 'work';
        v.tool.visible = show;
        if (show) {
          // P already lives in the shifted-by-model-root space, so it maps
          // straight to anchor metres without re-adding model.position.
          const hp = v.rig.P[v.toolHand || 'HandR'], sc = v.rig.scale;
          v.tool.position.set(hp.x * sc, hp.y * sc, hp.z * sc);
          v.tool.quaternion.copy(v.rig.Q[v.toolHand || 'HandR']);
        }
      }
    }

    // Reserve the entire remaining path, not just the destination. Only
    // evaluated when an animal chooses a new grazing spot.
    function herdClear(a,x,z) {
      const n = Math.ceil(Math.hypot(x-a.x,z-a.z)/.25);
      for (const b of animals) {
        if (b === a) continue;
        const end = b.moving ? b.target : b;
        const dx = end.x-b.x, dz = end.z-b.z, len2 = dx*dx+dz*dz;
        for (let i=0; i<=n; i++) {
          const u = lerp(a.x,x,i/n)-b.x, v = lerp(a.z,z,i/n)-b.z;
          const t = len2 ? clamp((u*dx+v*dz)/len2,0,1) : 0;
          if (Math.hypot(u-t*dx,v-t*dz) < a.radius+b.radius+.75) return false;
        }
      }
      return true;
    }
    function pickDest(a) {
      const reg = a.spec.region, r = a.rng;
      for (let i = 0; i < 30; i++) {
        let x, z;
        if (reg.r !== undefined) {
          const ang = r() * TAU, rad = Math.sqrt(r()) * reg.r;
          x = reg.x + Math.cos(ang) * rad; z = reg.z + Math.sin(ang) * rad;
        } else {
          x = reg.x + (r() * 2 - 1) * reg.hx; z = reg.z + (r() * 2 - 1) * reg.hz;
        }
        if (!inRegion(reg, x, z)) continue;
        if (Math.hypot(x - a.x, z - a.z) < 1.1) continue;
        if (!herdClear(a,x,z) || !clearPoint(x, z, a.radius)) continue;
        if (!clearSegment(a.x, a.z, x, z, a.radius)) continue;
        return { x, z };
      }
      return null;
    }

    function updateRoamer(a, dt, alarm) {
      if (a.panic !== alarm) {
        a.panic = alarm;
        if (alarm) { if (!a.moving) a.timer = Math.min(a.timer, 0.12); }
        else a.timer = Math.min(a.timer, 0.6 + a.rng() * 1.2);
      }
      let moving = a.moving;
      if (a.moving) {
        const speed = a.spec.base * (a.panic ? 2.9 : 1);
        const dx = a.target.x - a.x, dz = a.target.z - a.z, dist = Math.hypot(dx, dz);
        const step = Math.min(dist, speed * dt);
        if (dist > 1e-4) {
          a.x += dx / dist * step; a.z += dz / dist * step;
          turnTo(a, Math.atan2(dx, dz), dt, a.panic ? 5 : 2.6);
        }
        if (dist - step <= 0.06) {
          a.moving = false; moving = false;
          a.timer = a.panic ? 0.25 + a.rng() * 0.45 : 2.2 + a.rng() * 4.2;
          const r = a.rng();
          a.calmClip = r < 0.55 ? 'eat' : r < 0.82 ? 'low' : 'idle';
        }
      } else {
        a.timer -= dt;
        if (a.timer <= 0) {
          const d = pickDest(a);
          if (d) { a.target = d; a.moving = true; moving = true; }
          else a.timer = 0.7 + a.rng() * 1.1;
        }
      }
      const clip = moving ? (a.panic ? 'gallop' : 'walk') : (a.panic ? 'idle' : a.calmClip);
      a.rig.play(clip, 0.25);
      const actions = a.rig.actions;
      if (!actions.gallop && actions.walk) actions.walk.setEffectiveTimeScale(a.panic ? 1.8 : 1);
      a.anchor.position.set(a.x, 0, a.z);
      a.anchor.rotation.y = a.yaw;
      a.rig.mixer.update(dt);
    }

    function setThreat(on) {
      on = !!on;
      if (on === threat) return;
      threat = on;
      for (const v of people) {
        if (v.kind === 'resident') {
          if (on) {
            if (v.state === 'hidden') { /* stay indoors */ }
            else if (v.state === 'waiting') {
              v.state = 'hidden'; v.visible = v.anchor.visible = false; v.timer = .5;
            } else if (v.state === 'idle') {
              if (v.from > 0) { v.state = 'flee'; v.to = v.from - 1; v.dir = -1; }
              else { v.state = 'hidden'; v.visible = false; v.anchor.visible = false; v.timer = 0.5; }
            } else if (v.state === 'walk') {
              v.state = 'flee';
              v.to = Math.min(v.from,v.to); v.dir = -1;
            }
          } else {
            if (v.state === 'hidden') v.timer = Math.min(v.timer, 0.4 + v.rng() * 1.9);
          }
        } else if (on) {
          if (v.state === 'work') { v.pendingFlee = true; v.reactTimer = 0.08 + v.rng() * 0.55; }
          else if (v.state === 'return') v.state = v.refuge ? 'flee' : 'cower';
        } else {
          v.pendingFlee = false;
          if (v.state === 'cower' || v.state === 'flee') v.state = v.escape ? 'return' : 'work';
        }
      }
    }

    // Sample a round trip directly at the room playhead. No per-device timers
    // or accumulated movement, including after late joins and backgrounding.
    function townWalker(v,time) {
      if (!v.trip) {
        const nodes=v.route.concat(v.route.slice(0,-1).reverse());
        let length=0;
        const legs=[];
        for(let i=1;i<nodes.length;i++){
          const a=nodes[i-1],b=nodes[i],dx=b.x-a.x,dz=b.z-a.z;
          const duration=Math.hypot(dx,dz)/1.35;
          if(!duration)continue;
          legs.push({a,dx,dz,duration,start:length,yaw:Math.atan2(dx,dz)});
          length+=duration;
          if(i===v.route.length-1)length+=3;
        }
        v.trip={legs,period:length+2};
      }
      const {legs,period}=v.trip;
      if(!legs.length)return;
      const t=(time+v.seed*2)%period;
      let leg=legs[0];
      for(const next of legs){if(next.start>t)break;leg=next;}
      const f=Math.min(1,(t-leg.start)/leg.duration);
      v.x=leg.a.x+leg.dx*f;v.z=leg.a.z+leg.dz*f;
      v.yaw=leg.yaw;v.clock=time;v.phase=time*TAU*1.45+v.seed;
      v.state=f<1?'walk':'idle';
      if(f<1)poseWalk(v.rig.pose,v,false);
      else poseIdle(v.rig.pose,v,time,false);
      applyPose(v.rig,v.rig.pose);
      v.visible=v.anchor.visible=true;
      v.anchor.position.set(v.x,0,v.z);
      v.anchor.rotation.y=v.yaw;
    }

    let threat = false, lastTime = null;
    function update(time) {
      const dt = lastTime === null ? 0.016 : clamp(time - lastTime, 0, 0.1);
      lastTime = time;
      if (dt <= 0) return;
      if(opts.town){
        for(const v of patrols)townWalker(v,time);
        for(const v of people){
          if(v.kind==='resident')townWalker(v,time);
          else {v.clock=time;updateWorker(v,dt,false);}
        }
        for(const a of animals)updateRoamer(a,dt,false);
        return;
      }
      for (const pair of visits) updateVisit(pair,dt);
      for(const v of patrols){v.clock+=dt;updateResident(v,dt,false);}
      for (const v of people) {
        v.clock += dt;
        if (v.kind === 'resident') updateResident(v, dt, threat);
        else updateWorker(v, dt, threat);
      }
      for (const a of animals) updateRoamer(a, dt, threat);
    }

    return {
      setThreat, update, report, people, patrols, addPatrols,
      get threat() { return threat; },
      get peopleCount() { return people.length; },
      get animalCount() { return animals.length; },
    };
  }

  return { install, installCapital };
})();
