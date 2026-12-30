'use strict';
/* ============================================================
   GameMaps — six self-contained open battlefields.
   build() returns { root, colliders, pond, palette, update, dispose }.
   Each map owns its ground, buildings, props, water, grass and light palette.

   Visuals use the CC0 Quaternius set in models/world (see SOURCES.md).
   Core scenery has procedural fallbacks. Optional decorations can be
   omitted when their models are missing.
   ============================================================ */
window.GameMaps = (() => {
  const TAU = Math.PI * 2;
  const MAPS = [
    {
      id: 'highland', name: 'Highland Q', blurb: 'Windswept green heights',
      kind: 'grass', fog: 0xc5d8dc, fogNear: 23, fogFar: 112,
      sun: 0xffce87, sunI: 1.12, hemiSky: 0xb6d8ff, hemiGround: 0x586557, hemiI: 0.82,
      exposure: 0.98, loading: 'RAISING HIGHLAND Q…',
      base: '#4f9c34', alt: '#58a838', road: '#d8b878', roadEdge: '#b09a58', court: '#414f50',
      wall: 0xb9ad8e, roof: 0x7a4a2a, peak: [0x66786a, 0x8b9883], leaf: [0x344c41, 0x405d4a, 0x56715a],
      water: 0x347c7b, grassColor: 0x55813b, grassSpacing: 0.95, extraGrass: 27000, buildings: 29, trees: 175, style: 'cottage',
      lanes: [26, -30], laneHalf: 1.9, wallHeight: 3.2,
      enemies: ['goblin', 'soldier', 'thornBoar', 'brute'], boss: 'dragon',
      swatch: 'linear-gradient(160deg,#9fc46b,#2f5b46)'
    },
    {
      id: 'forge', name: 'Forged', blurb: 'Ironworks of fire and ash',
      kind: 'ember', fog: 0x3b1c18, fogNear: 32, fogFar: 108,
      sun: 0xff8a4a, sunI: 1.2, hemiSky: 0xff8a62, hemiGround: 0x2a0d08, hemiI: 0.5,
      exposure: 1.0, loading: 'FORGING THE IRONWORKS…',
      base: '#321b16', alt: '#3d1e17', road: '#7a4630', roadEdge: '#4a271b', court: '#2b1a16',
      wall: 0x4a403c, roof: 0x6e160d, peak: [0x2b1d1b, 0x4a2a22], leaf: [0x2a1a16, 0x3a221a, 0x4a2b1e],
      water: 0xff5a12, grassColor: 0x6b3a20, grassSpacing: 2, extraGrass: 9000, buildings: 30, trees: 52, style: 'foundry',
      lanes: [27, -27], laneHalf: 2.4, wallHeight: 5.4,
      enemies: ['fireWolf', 'orc', 'fireGolem', 'greaterBrute'], boss: 'wyrm',
      swatch: 'linear-gradient(160deg,#ff9a45,#5a1206)'
    },
    {
      id: 'desert', name: 'Desert Lands', blurb: 'Sun-baked dunes and lost temples',
      kind: 'sand', fog: 0xe4c99a, fogNear: 46, fogFar: 140,
      sun: 0xfff0c0, sunI: 0.9, hemiSky: 0xffe7b8, hemiGround: 0x8a6a38, hemiI: 0.42,
      exposure: 0.9, loading: 'CROSSING THE DESERT LANDS…',
      base: '#cfa85c', alt: '#dab970', road: '#a97f45', roadEdge: '#8a6634', court: '#98764a',
      wall: 0xc9a66b, roof: 0x9c7542, peak: [0xc9a878, 0xe0c493], leaf: [0x4c7a45, 0x5f8c4c, 0x6f9a55],
      water: 0x3a98b8, grassColor: 0x9a9448, grassSpacing: 2, extraGrass: 9000, buildings: 25, trees: 76, style: 'adobe',
      lanes: [28, -25], laneHalf: 1.8, edgeWeather: 'sandstorm',
      enemies: ['goblin', 'orc', 'sunScorpion', 'brute'], boss: 'sandKing',
      swatch: 'linear-gradient(160deg,#f6dca2,#9a6b2e)'
    },
    {
      id: 'stormwall', name: 'Stormwall City', blurb: 'Rain-slick streets and sea walls',
      kind: 'city', fog: 0x8a9bab, fogNear: 38, fogFar: 122,
      sun: 0xc8d8e8, sunI: 0.92, hemiSky: 0xbcd2e6, hemiGround: 0x3e4a58, hemiI: 0.58,
      exposure: 0.92, loading: 'BUILDING STORMWALL CITY…',
      base: '#5d6a72', alt: '#68757d', road: '#88939a', roadEdge: '#69747c', court: '#4e5c66',
      wall: 0x8c9aa3, roof: 0x4a6072, peak: [0x5b6b78, 0x778893], leaf: [0x3a5c52, 0x476c60, 0x547a6c],
      water: 0x3a7fa8, grassColor: 0x5a7a64, grassSpacing: 1.65, extraGrass: 9000, buildings: 42, trees: 95, style: 'city',
      lanes: [22, -21, 45], laneHalf: 2.4, wallHeight: 8.4,
      enemies: ['soldier', 'orc', 'tideCrab', 'brute'], boss: 'storm',
      swatch: 'linear-gradient(160deg,#c4d6e4,#3b5265)'
    },
    {
      id: 'winterfell', name: 'WinterFell', blurb: 'Snow-bound ruins of the old north',
      kind: 'snow', fog: 0xc4d8e8, fogNear: 40, fogFar: 125,
      sun: 0xd8ecff, sunI: 0.88, hemiSky: 0xdcefff, hemiGround: 0x4a5a6a, hemiI: 0.5,
      exposure: 0.86, loading: 'FREEZING WINTERFELL…',
      base: '#aecbdc', alt: '#c8dee9', road: '#d8e8ef', roadEdge: '#97b3c4', court: '#9fbdcd',
      wall: 0xc4d3dc, roof: 0xe8f4ff, peak: [0x9cb6c8, 0xc0d3e0], leaf: [0x8fb4c4, 0xb5d2dd, 0xd8e9ef],
      water: 0x7fc2e2, grassColor: 0xc9e2ee, grassSpacing: 1.12, extraGrass: 25000, buildings: 24, style: 'winter',
      trees: 320, roads: false, lanes: [24, -30], laneHalf: 1.35, edgeWeather: 'blizzard',
      enemies: ['wolf', 'bear', 'alphaWolf', 'iceStag'], boss: 'ice',
      swatch: 'linear-gradient(160deg,#ffffff,#5f9cc4)'
    },
    {
      id: 'castleville', name: 'Castleville', blurb: 'Gothic village beneath the dark keep',
      kind: 'gothic', fog: 0x6a6270, fogNear: 34, fogFar: 118,
      sun: 0xc9b8d8, sunI: 0.9, hemiSky: 0xb0a6c8, hemiGround: 0x342a3a, hemiI: 0.55,
      exposure: 0.9, loading: 'AWAKENING CASTLEVILLE…',
      base: '#5a5058', alt: '#645a64', road: '#8a8088', roadEdge: '#645c66', court: '#49424e',
      wall: 0x7e7484, roof: 0x3a2e42, peak: [0x4c4454, 0x6b6272], leaf: [0x374a40, 0x455a4c, 0x546858],
      water: 0x4a4a78, grassColor: 0x59664c, grassSpacing: 1.12, extraGrass: 21000, buildings: 36, trees: 160, style: 'gothic',
      lanes: [25, -24], laneHalf: 2.1, wallHeight: 7.2,
      enemies: ['duskBat', 'soldier', 'brute', 'orc'], boss: 'black',
      swatch: 'linear-gradient(160deg,#b9a7c6,#2b2135)'
    }
  ];

  /* Per-battlefield material tints, washes and ink colours for the authored
     set. tint multiplies the baked palette; wash blends it toward the tint so
     snow can frost the pines and Castleville can mute its foliage. */
  const ART = {
    highland: { tint: 0xd8c8b0, outline: 0x191a12, mountain: 0xc2d2c2, rock: 0xe0d6bc, leaf: 0x2f5f46,
      washBuild: 0.07, washStone: 0.14, washLeaf: 0.38, washMountain: 0.12,
      shadeBuild: 0.9, shadeStone: 0.86, shadeLeaf: 0.62, shadeMountain: 0.86 },
    forge: { tint: 0xa0877c, outline: 0x0f0a08, mountain: 0x8a655a, rock: 0x4a3a36, leaf: null,
      washBuild: 0.34, washStone: 0.6, washLeaf: 0, washMountain: 0.3,
      shadeBuild: 1, shadeStone: 1, shadeLeaf: 1, shadeMountain: 0.9 },
    desert: { tint: 0xf0d6a2, outline: 0x3a2a14, mountain: 0xd0a86a, rock: 0xd8bc8a, leaf: 0x86a04e,
      washBuild: 0.25, washStone: 0.35, washLeaf: 0.4, washMountain: 0.6,
      shadeBuild: 0.76, shadeStone: 0.82, shadeLeaf: 0.8, shadeMountain: 0.62 },
    stormwall: { tint: 0xd0dce2, outline: 0x111a22, mountain: 0xa8b8c4, rock: 0x6a7a86, leaf: 0x6a8272,
      washBuild: 0.34, washStone: 0.55, washLeaf: 0.4, washMountain: 0.38,
      shadeBuild: 0.62, shadeStone: 0.7, shadeLeaf: 0.72, shadeMountain: 0.78 },
    winterfell: { tint: 0xd8ebf6, outline: 0x1e2a36, mountain: 0xd8e9f2, rock: 0xb8ccd8, leaf: 0x7fa0b0,
      washBuild: 0.45, washStone: 0.55, washLeaf: 0.45, washMountain: 0.6,
      shadeBuild: 0.74, shadeStone: 0.82, shadeLeaf: 0.88, shadeMountain: 0.8 },
    castleville: { tint: 0xb0a0bc, outline: 0x120c16, mountain: 0x8c7e96, rock: 0x6a6070, leaf: 0x4e5c48,
      washBuild: 0.32, washStone: 0.5, washLeaf: 0.5, washMountain: 0.3,
      shadeBuild: 0.52, shadeStone: 0.66, shadeLeaf: 0.62, shadeMountain: 0.78 },
  };

  function art(id) { return ART[id] || ART.highland; }
  function assets() { return window.GameMapAssets || null; }
  function assetsReady() {
    const A = assets();
    return !!(A && A.ready);
  }
  function assetInfo(key) {
    const A = assets();
    return A && A.ready ? A.info(key) : null;
  }
  /* Scale an authored prop to a world height, optionally capping its
     footprint so a wide model cannot swallow a neighbouring collider. */
  function assetScale(key, height, maxRadius) {
    const info = assetInfo(key);
    if (!info) return 0;
    let s = height / info.height;
    if (maxRadius) s = Math.min(s, maxRadius / Math.max(0.001, info.radius));
    return Math.max(0.05, s);
  }
  function pushGroup(groups, key, item) {
    let list = groups.get(key);
    if (!list) { list = []; groups.set(key, list); }
    list.push(item);
  }
  function placeAsset(root, key, items, options) {
    const A = assets();
    if (!A || !A.ready || !A.has(key) || !items || !items.length) return false;
    A.place(root, key, items, options);
    return true;
  }
  function placeGroups(root, groups, optionsFor) {
    let placed = 0;
    for (const [key, items] of groups) {
      const options = optionsFor ? optionsFor(key) : undefined;
      if (placeAsset(root, key, items, options)) placed += items.length;
    }
    return placed;
  }

  function tex(canvas) {
    const t = new THREE.CanvasTexture(canvas);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return t;
  }

  function roadClearance(m, x, z, hx = 0, hz = 0) {
    const main = m.roads === false ? Infinity : Math.min(Math.abs(x)-hx, Math.abs(z)-hz) - (m.kind === 'grass' ? 3.65 : 7.3);
    return m.lanes.reduce((distance, lane) =>
      Math.min(distance, Math.min(Math.abs(x - lane)-hx, Math.abs(z - lane)-hz) - m.laneHalf - .45), main);
  }

  function paintLanes(g, m, arenaR) {
    g.save();
    g.beginPath();
    g.arc(0, 0, arenaR, 0, TAU);
    g.clip();
    if(m.kind==='grass'){
      Vale.lanes(g,m,arenaR);
      g.restore();
      return;
    }
    for (const [color, half] of [[m.roadEdge, m.laneHalf + 0.45], [m.road, m.laneHalf]]) {
      g.fillStyle = color;
      for (const lane of m.lanes) {
        g.fillRect(-arenaR, lane - half, 2 * arenaR, 2 * half);
        g.fillRect(lane - half, -arenaR, 2 * half, 2 * arenaR);
      }
    }
    if (m.kind === 'city' || m.kind === 'gothic') {
      // Staggered joints distinguish the paved side streets from bare ground.
      g.strokeStyle = '#25263138';
      g.lineWidth = 0.12;
      for (const lane of m.lanes) {
        for (let p = -arenaR; p < arenaR; p += 2) {
          if (roadClearance(m, p, p) < 0.25) continue;
          g.beginPath();
          g.moveTo(p, lane - m.laneHalf);
          g.lineTo(p, lane + m.laneHalf);
          g.moveTo(lane - m.laneHalf, p);
          g.lineTo(lane + m.laneHalf, p);
          g.stroke();
        }
      }
    }
    g.restore();
  }

  /* painted ground per biome */
  function groundTexture(m, arenaR, rng) {
    const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    const w2c = x => (x / 172 + 0.5) * S, z2c = z => (z / 172 + 0.5) * S;
    g.fillStyle = m.base; g.fillRect(0, 0, S, S);
    // Broad overlapping washes rather than a checkerboard beneath the grass.
    for (let i = 0; i < 520; i++) {
      const x = rng() * S, y = rng() * S, r = 15 + rng() * 64;
      const wash = g.createRadialGradient(x, y, 0, x, y, r);
      wash.addColorStop(0, i % 3 ? m.alt : '#10203624'); wash.addColorStop(1, m.base + '00');
      g.fillStyle = wash; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 4200; i++) {
      g.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.07)';
      g.fillRect(rng() * S, rng() * S, 2.5, 2.5);
    }
    if (m.kind === 'ember') {
      g.strokeStyle = 'rgba(255,95,20,0.4)'; g.lineCap = 'round';
      for (let i = 0; i < 90; i++) {
        g.lineWidth = 0.5 + rng() * 1.4;
        let x = rng() * S, y = rng() * S;
        g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 4; k++) { x += (rng() - 0.5) * 18; y += (rng() - 0.5) * 18; g.lineTo(x, y); }
        g.stroke();
      }
    } else if (m.kind === 'snow') {
      for (let i = 0; i < 180; i++) {
        g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.4)' : 'rgba(120,170,200,0.25)';
        g.beginPath(); g.ellipse(rng() * S, rng() * S, 8 + rng() * 34, 3 + rng() * 12, rng() * TAU, 0, TAU); g.fill();
      }
    } else if (m.kind === 'sand') {
      for (let i = 0; i < 150; i++) {
        g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(120,80,30,0.12)';
        g.beginPath(); g.ellipse(rng() * S, rng() * S, 18 + rng() * 60, 3 + rng() * 9, rng() * 0.6, 0, TAU); g.fill();
      }
    } else if (m.kind === 'city' || m.kind === 'gothic') {
      for (let x = 0; x < S; x += 26) { g.strokeStyle = 'rgba(0,0,0,0.14)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke(); }
      for (let y = 0; y < S; y += 26) { g.strokeStyle = 'rgba(0,0,0,0.14)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
    } else {
      for (let i = 0; i < 1900; i++) {
        const x = rng() * S, y = rng() * S, r = 1 + rng() * 6;
        const p = g.createRadialGradient(x, y, 0, x, y, r);
        p.addColorStop(0, i % 2 ? '#89975d77' : '#294a436e');
        p.addColorStop(1, '#53624900');
        g.fillStyle = p; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
    g.save();
    g.translate(S / 2, S / 2);
    g.scale(S / 172, S / 172);
    paintLanes(g, m, arenaR);
    g.restore();
    const half = 5.5;
    if (m.roads !== false) {
      g.fillStyle = m.roadEdge;
      g.fillRect(0, z2c(-half - 1.8), S, z2c(half + 1.8) - z2c(-half - 1.8));
      g.fillRect(w2c(-half - 1.8), 0, w2c(half + 1.8) - w2c(-half - 1.8), S);
      g.fillStyle = m.road;
      g.fillRect(0, z2c(-half), S, z2c(half) - z2c(-half));
      g.fillRect(w2c(-half), 0, w2c(half) - w2c(-half), S);
    }
    g.fillStyle = m.court; g.beginPath(); g.arc(S / 2, S / 2, 9.25 / 172 * S, 0, TAU); g.fill();
    for (let ring = 0; ring < 6; ring++) {
      const inner = (0.15 + ring * 1.5) / 172 * S, outer = inner + 1.44 / 172 * S, n = 8 + ring * 6;
      for (let i = 0; i < n; i++) {
        const a = (i + (ring % 2) * 0.5) * TAU / n, b = a + TAU / n;
        g.fillStyle = m.roadEdge;
        g.beginPath(); g.arc(S / 2, S / 2, outer, a + 0.007, b - 0.007);
        g.arc(S / 2, S / 2, inner, b - 0.007, a + 0.007, true); g.closePath(); g.fill();
      }
    }
    for (const r of [3.3, 7.9, 8.85, arenaR]) {
      g.strokeStyle = r === arenaR ? m.roadEdge : (m.kind === 'snow' ? '#ffffff' : '#c3a771');
      g.lineWidth = r === arenaR ? 22 : 2.5;
      g.beginPath(); g.arc(S / 2, S / 2, r / 172 * S, 0, TAU); g.stroke();
    }
    for (let i = 0; i < 8; i++) {
      g.save(); g.translate(S / 2, S / 2); g.rotate(i * Math.PI / 4);
      for (const side of [-1, 1]) {
        g.fillStyle = side < 0 ? (m.kind === 'snow' ? '#ffffff' : '#d0b776') : '#566969';
        g.beginPath(); g.moveTo(0, -6.5 / 172 * S);
        g.lineTo(side * 0.7 / 172 * S, -1.45 / 172 * S);
        g.lineTo(0, -0.65 / 172 * S); g.closePath(); g.fill();
      }
      g.restore();
    }
    const px = w2c(46), pz = z2c(-34), prx = 24 / 172 * S, prz = 15 / 172 * S;
    const shore = m.kind === 'ember' ? '#7a2c12' : m.kind === 'snow' ? '#dcecf6'
      : m.kind === 'city' ? '#7d8c94' : m.kind === 'gothic' ? '#5d5564' : '#d8c290';
    g.fillStyle = shore;
    g.beginPath(); g.ellipse(px, pz, prx + 10, prz + 10, 0, 0, TAU); g.fill();
    return tex(c);
  }

  // Shared occupancy check: every prop asks before claiming a spot, so
  // buildings, trees and landmarks can never stack on top of each other.
  function fits(colliders, x, z, r, keepOut) {
    if (Math.hypot(x, z) < (keepOut || 12) + r) return false;
    for (const c of colliders) {
      if (c.hx !== undefined) {
        if (Math.abs(x-c.x) < c.hx+r+.6 && Math.abs(z-c.z) < c.hz+r+.6) return false;
      } else if (Math.hypot(x - c.x, z - c.z) < c.r + r + 1.2) return false;
    }
    return true;
  }

  function instances(root, geometry, material, items, cast) {
    if (!items.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    const tmp = new THREE.Object3D();
    items.forEach((it, i) => {
      tmp.position.set(it.x, it.y, it.z);
      tmp.scale.set(it.w, it.h, it.d);
      tmp.rotation.set(0, it.az || 0, it.tilt || 0, 'YXZ');
      tmp.updateMatrix();
      mesh.setMatrixAt(i, tmp.matrix);
      if (it.color !== undefined) mesh.setColorAt(i, new THREE.Color(it.color));
    });
    mesh.castShadow = !!cast; mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }

  function addMountains(root, rng, colors, m) {
    const a = art(m.id);
    if (assetsReady() && (assetInfo('mountainGroup') || assetInfo('mountainSingle'))) {
      const groups = new Map();
      for (let i = 0; i < 34; i++) {
        const angle = rng() * TAU, r = 92 + rng() * 12, h = 4 + rng() * 4;
        const key = assetInfo('mountainSingle') ? 'mountainSingle' : 'mountainGroup';
        const s = assetScale(key, h, 15);
        if (s) pushGroup(groups, key, { x: Math.cos(angle) * r, z: Math.sin(angle) * r, s, rot: rng() * TAU });
      }
      for (let i = 0; i < 22; i++) {
        const angle = rng() * TAU, r = 103 + rng() * 21, h = 8 + rng() * 7;
        const key = assetInfo('mountainGroup') ? 'mountainGroup' : 'mountainSingle';
        const s = assetScale(key, h, 24);
        if (s) pushGroup(groups, key, { x: Math.cos(angle) * r, z: Math.sin(angle) * r, s, rot: rng() * TAU });
      }
      if (groups.size) {
        placeGroups(root, groups, () => ({
          outline: true, outlineColor: a.outline, tint: a.mountain, wash: a.washMountain,
          shade: a.shadeMountain, shadow: false, variation: 0.08
        }));
        return;
      }
    }
    const items = [];
    for (let i = 0; i < 76; i++) {
      const angle = rng() * TAU, r = 82 + rng() * 27, h = 7 + rng() * 18;
      items.push({ x: Math.cos(angle) * r, y: h * 0.15, z: Math.sin(angle) * r,
        w: 7 + rng() * 9, h, d: 8 + rng() * 10, az: angle, color: colors[i % 2] });
    }
    instances(root, new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), items, false);
  }

  function addRuins(root, colliders, rng, stone, accent, m) {
    const a = art(m && m.id);
    const useAssets = assetsReady() && !!assetInfo('column');
    const columns = [], debris = [], items = [];
    for (const [cx, cz, az] of [[-10, -10, 0], [11, -10, 0.48], [-11, 10, -0.45]]) {
      for (const s of [-1, 1]) {
        const x = cx + s * 2.55 * Math.cos(az), z = cz - s * 2.55 * Math.sin(az);
        if (useAssets) {
          columns.push({ x, z, h: 3.85, rot: az });
          debris.push({ x: x + (s > 0 ? 0.85 : -0.85), z: z + 0.7, h: 0.9, rot: az + 1.1 });
        } else {
          items.push({ x, y: 0.23, z, w: 1.65, h: 0.46, d: 1.8, az, color: stone });
          for (let k = 0; k < 4; k++) items.push({ x, y: 0.87 + k * 0.83, z,
            w: k % 2 ? 1.04 : 1.16, h: 0.8, d: 1.2, az, color: stone });
          items.push({ x, y: 3.84, z, w: 1.52, h: 0.32, d: 1.48, az, color: accent });
        }
        colliders.push({ x, z, r: 0.75 });
      }
      // the broken arch ring stays in both paths — it reads as the ruin's crown
      for (let i = 0; i < 11; i++) {
        if (cx > 0 && i > 3 && i < 9) continue;
        const angle = (i + 0.5) * Math.PI / 11;
        items.push({ x: cx + 2.55 * Math.cos(angle) * Math.cos(az), y: 3.98 + 2.55 * Math.sin(angle),
          z: cz - 2.55 * Math.cos(angle) * Math.sin(az), w: .73, h: i === 5 ? 1.0 : .71, d: i === 5 ? 1.22 : 1.02,
          az, tilt: angle - Math.PI / 2,
          color: new THREE.Color(i === 5 ? accent : stone).convertSRGBToLinear().multiplyScalar(.72 + (i % 3) * .065) });
      }
    }
    if (useAssets) {
      placeAsset(root, 'column', columns, { outline: true, outlineColor: a.outline, tint: a.rock || a.tint, wash: a.washStone, shade: a.shadeStone });
      placeAsset(root, 'columnBroken', debris, { outline: true, outlineColor: a.outline, tint: a.rock || a.tint, wash: a.washStone, shade: a.shadeStone });
    }
    if (items.length) {
      // Taper each voussoir toward the arch centre, instead of rotating boxes
      // around the vertical axis and leaving gaps under the crown.
      const wedge = new THREE.BoxGeometry(1, 1, 1);
      const pos = wedge.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) * (1 + pos.getY(i) * .26));
      wedge.computeVertexNormals();
      instances(root, wedge,
        new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), items, true);
    }
  }

  /* Authored low-poly buildings, laid out by the original procedural pass so
     collider positions and roads do not move. */
  // Target ridge heights estimated from door proportions (hero height 2.05).
  // The second number is the doorway's lateral offset as a fraction of width.
  const homes = {
    house1: [10, 0], house3: [8.2, 0], house4: [4.25, 0], inn: [9.4, 0],
    blacksmith: [9.4, .12], sawmill: [9.6, -.2], desertHouse: [6.1, -.245],
    city1: [4.5, 0], city2: [5.9, 0], city3: [10, 0], city4: [11, -.12],
  };
  const streets = {
    cottage: ['inn','house1','blacksmith','house3','house4','sawmill','house1'],
    foundry: ['blacksmith','house3','sawmill','house4','house3'],
    adobe: ['desertHouse'],
    city: ['city4','city2','city3','city1','city2'],
    winter: ['inn','house1','house3','house4','house1'],
    gothic: ['house3','house1','inn','house4','house3'],
  };

  function local(lot, across, forward) {
    return { x: lot.x + across*lot.cos + forward*lot.sin,
      z: lot.z - across*lot.sin + forward*lot.cos };
  }

  function lotBox(lot, across, forward, width, depth) {
    const horizontal = lot.sin === 0;
    return { ...local(lot, across, forward), hx: (horizontal ? width : depth)/2,
      hz: (horizontal ? depth : width)/2 };
  }

  function findLot(key, w, d, m, arenaR, occupied, rng) {
    const city = m.kind === 'city';
    const half = w/2 + (city ? 1.25 : 1.9);
    const back = d/2 + 1.2, front = d/2 + (city ? 2.9 : 3.9);
    const lanes = m.roads === false ? m.lanes : [...m.lanes, 0];
    for (let i = 0; i < 160; i++) {
      const lane = lanes[Math.floor(rng()*lanes.length)];
      const curb = lane ? m.laneHalf+.45 : m.kind === 'grass' ? 3.65 : 7.3;
      const side = rng() < .5 ? 1 : -1, along = (rng()*2-1)*(arenaR-6);
      const verge = city ? 1.1 : 1.45 + rng()*.85;
      const across = lane + side*(curb+verge+front);
      const horizontal = rng() < .5;
      const lot = { key, w, d, half, back, front, verge,
        x: horizontal ? along : across, z: horizontal ? across : along,
        sin: horizontal ? 0 : -side, cos: horizontal ? -side : 0,
        az: horizontal ? (side > 0 ? Math.PI : 0) : -side*Math.PI/2 };
      const b = lotBox(lot, 0, (front-back)/2, 2*half, front+back);
      if (roadClearance(m,b.x,b.z,b.hx,b.hz) < .85 ||
          Math.hypot(Math.abs(b.x)+b.hx,Math.abs(b.z)+b.hz) > arenaR-(m.wallHeight ? 3 : 7) ||
          Math.hypot(Math.max(0,Math.abs(b.x)-b.hx),Math.max(0,Math.abs(b.z)-b.hz)) < 15) continue;
      // Reserve the approach too, so a tree or another yard cannot block the gate.
      const bounds = lotBox(lot,0,(front+verge-back)/2,2*half,front+verge+back);
      if (occupied.some(c => {
        const dx = Math.abs(c.x-bounds.x)-bounds.hx, dz = Math.abs(c.z-bounds.z)-bounds.hz;
        return c.hx !== undefined ? dx < c.hx+1.5 && dz < c.hz+1.5 :
          Math.hypot(Math.max(0,dx),Math.max(0,dz)) < c.r+1.5;
      })) continue;
      occupied.push(bounds);
      return lot;
    }
  }

  function enclosePlots(root, plots, solids, groundTex, m) {
    const parts = [], g = groundTex.image.getContext('2d');
    const masonry = ['city','sand','gothic'].includes(m.kind);
    const timber = m.kind === 'ember' ? 0x37292a : m.kind === 'snow' ? 0x544844 : 0x75452a;
    const rail = masonry ? (m.kind === 'sand' ? 0xa05e34 : 0x273042) : timber;
    const cap = m.kind === 'snow' ? 0xe8f7ff : masonry ? m.wall : 0xc99556;
    const dye = hex => new THREE.Color(hex).convertSRGBToLinear();
    g.save();
    const scale = groundTex.image.width / 172;
    g.setTransform(scale,0,0,scale,86*scale,86*scale);
    for (const lot of plots) {
      const { half, front, back, door, az, verge, d } = lot;
      const box = (u,v,y,w,h,depth,color) => parts.push({
        ...local(lot,u,v), y,w,h,d:depth,az,color:dye(color)
      });
      const post = (u,v,gate) => {
        const size = gate ? .35 : .21, h = gate ? 1.43 : 1.16;
        box(u,v,h/2,size,h,size,masonry ? m.wall : timber);
        box(u,v,h,size+.09,.11,size+.09,cap);
        if (gate) box(u,v,h-.19,size+.03,.09,size+.03,0xe8ac50);
      };
      const run = (u,v,length,side) => {
        const w = side ? .13 : length, depth = side ? length : .13;
        solids.push(lotBox(lot,u,v,w+.08,depth+.08));
        box(u,v,masonry ? .28 : .38,w,masonry ? .56 : .18,depth,masonry ? m.wall : rail);
        box(u,v,.89,w,.16,depth,rail);
        const count = Math.ceil(length/2.45);
        for (let i=1; i<count; i++) {
          const offset = length*(i/count-.5);
          post(u+(side ? 0 : offset),v+(side ? offset : 0),false);
        }
      };
      // Inset a coloured panel into the left gatepost, within its existing cap.
      const crest = {grass:0x20644f,ember:0x9d3825,sand:0x127074,city:0x285178,
        snow:0x386577,gothic:0x692e58}[m.kind];
      const left = door-1.75;
      box(left,front,1.69,.27,.66,.25,timber);
      box(left,front+.14,1.69,.42,.56,.09,crest);
      box(left,front,2.05,.5,.12,.46,cap);
      for(const y of [1.46,1.92]) box(left,front+.2,y,.42,.054,.045,0xeabd68);
      box(left,front+.2,1.69,.094,.26,.04,0xffdb86);
      box(left,front+.23,1.69,.23,.074,.04,0xffdb86);
      run(0,-back,2*half,false);
      for (const sign of [-1,1]) {
        const edge = sign*half, gate = door+sign*1.75;
        run(edge,(front-back)/2,front+back,true);
        run((edge+gate)/2,front,Math.abs(edge-gate),false);
        post(edge,-back,false); post(edge,front,false); post(gate,front,true);
      }
      // Bake paths in the same local frame as the gate and doorway.
      g.save(); g.translate(lot.x,lot.z); g.rotate(-az);
      if(m.kind==='grass'){
        const shade=g.createRadialGradient(0,0,0,0,0,half);
        shade.addColorStop(0,'#4d3824b0'); shade.addColorStop(1,'#aa864000');
        g.fillStyle=shade; g.fillRect(-half,-back,2*half,front+back);
        for(const s of [-1,1]){
          g.fillStyle='#463e2945';
          g.fillRect(s*half-.17,-back,.34,front+back);
          g.beginPath();g.ellipse(door+s*1.75,front,.54,.47,0,0,TAU);g.fill();
        }
      }else{
        g.fillStyle = masonry ? '#302c2e28' : '#c1a37136';
        g.fillRect(-half,-back,2*half,front+back);
      }
      const start = Math.max(0,d/2-2.2);
      const length = front+verge-start;
      g.fillStyle = '#372b2288';
      g.fillRect(door-1.24,start,2.48,length);
      const n = Math.ceil(length/.85), step = length/n;
      for (let i=0; i<n; i++) {
        g.fillStyle = m.kind === 'grass' ? (i%2 ? '#a89c79' : '#928464') : i%2 ? m.road : m.roadEdge;
        if(m.kind==='grass'){
          const split=i%2 ? .78 : 1.46;
          g.fillRect(door-1.14,start+i*step,split-.045,step-.07);
          g.fillRect(door-1.14+split+.035,start+i*step,2.245-split,step-.07);
        }else g.fillRect(door-1.14,start+i*step,2.28,step-.07);
      }
      g.restore();
    }
    g.restore();
    const fences = instances(root,new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({roughness:.93}),parts,true);
    if (fences) fences.name = 'courtyard-fences';
  }

  function addBuildings(root, colliders, rng, m, arenaR, groundTex) {
    const walls = [], roofs = [], gables = [], windows = [], doors = [], chimneys = [];
    const groups = new Map();
    const a = art(m.id);
    const style = m.style;
    const plots = root.userData.plots = [];
    const solids = root.userData.solids = [];
    const choices = streets[style];
    for (let i = 0; i < m.buildings; i++) {
      const key = choices[i % choices.length];
      const info = assetInfo(key);
      const s = info ? homes[key][0]*(.98+rng()*.07)/info.height : 1;
      const w = info ? info.width*s : 6, d = info ? info.depth*s : 6;
      const lot = findLot(key,w,d,m,arenaR,colliders,rng);
      if (!lot) continue;
      const { x,z,az } = lot;
      lot.door = info ? homes[key][1]*w : 0;
      plots.push(lot);
      solids.push(lotBox(lot,0,0,w*.91,d*.91));
      if (info) {
        pushGroup(groups, key, { x, z, s, rot: az });
        continue;
      }
      const h = style === 'city' ? 8 : style === 'adobe' ? 4 : 5.4;
      walls.push({ x, y: h / 2, z, w, h, d, az, color: m.wall });
      // flat adobe roof or a proper two-slope gable
      if (style === 'adobe') {
        roofs.push({ x, y: h + 0.18, z, w: w * 0.72, h: 0.36, d: d * 0.72, az: az + Math.PI / 4, color: m.roof });
      } else {
        const rise = style === 'city' || style === 'gothic' ? 1.9 : 1.35;
        for (const side of [-1, 1]) {
          gables.push({
            x: x + Math.cos(az) * side * w * 0.22,
            y: h + rise * 0.5,
            z: z - Math.sin(az) * side * w * 0.22,
            w: w * 0.62, h: 0.2, d: d * 0.9,
            az, tilt: side * 0.62, color: m.roof
          });
        }
      }
      // front-facing windows and door
      const fx = x + Math.sin(az) * (d / 2 + 0.03), fz = z + Math.cos(az) * (d / 2 + 0.03);
      doors.push({ x: fx, y: 0.95, z: fz, w: 0.9, h: 1.9, d: 0.12, az, color: 0x2a2018 });
      const rows = style === 'city' ? 3 : style === 'gothic' ? 2 : 1;
      for (let row = 0; row < rows; row++) {
        for (const side of [-1, 1]) {
          windows.push({ x: fx + Math.cos(az) * side * w * 0.26,
            y: 1.6 + row * (h / (rows + 0.5)), z: fz - Math.sin(az) * side * w * 0.26,
            w: 0.44, h: 0.62, d: 0.1, az,
            color: style === 'foundry' ? 0xff8a30 : style === 'city' ? 0xffe2a0 : 0xf5dba0 });
        }
      }
      if (style === 'foundry' || style === 'city' || style === 'gothic') {
        chimneys.push({ x: x - Math.sin(az) * w * 0.3, y: h + 1.0, z: z - Math.cos(az) * d * 0.3,
          w: 0.55, h: 2.2, d: 0.55, color: m.wall });
      }
    }
    const mill = {x:-40,z:36,az:Math.PI,sin:0,cos:-1,half:6,front:6,back:5,door:0,d:4,verge:1.65};
    enclosePlots(root, m.kind === 'grass' ? [...plots,mill] : plots, solids, groundTex, m);
    placeGroups(root, groups, () => ({
      outline: true, outlineColor: a.outline, tint: a.tint, wash: a.washBuild, shade: a.shadeBuild
    }));
    instances(root, new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.88, flatShading: true }), walls, true);
    instances(root, new THREE.ConeGeometry(1, 1, 4),
      new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }), roofs, true);
    instances(root, new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }), gables, true);
    instances(root, new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.28 }), windows, false);
    instances(root, new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.9 }), doors, true);
    instances(root, new THREE.CylinderGeometry(0.8, 1, 1, 6),
      new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), chimneys, true);
  }

  /* iconic structures that make each area recognisable */
  function addSignature(root, colliders, rng, m) {
    const group = new THREE.Group();
    const a = art(m.id);
    const stone = new THREE.MeshStandardMaterial({ color: m.wall, roughness: 0.88, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: m.roof, roughness: 0.75, flatShading: true });
    const add = (geo, mat, x, y, z, cast) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z); mesh.castShadow = !!cast; mesh.receiveShadow = true;
      group.add(mesh); return mesh;
    };
    const opts = { outline: true, outlineColor: a.outline, tint: a.tint, wash: a.washBuild, shade: a.shadeBuild };

    if (m.id === 'highland') {
      // windmill and a fenced mill yard on the western rise
      const mill = placeAsset(root, 'windmill', [{ x: -40, z: 36, h: 11, rot: Math.PI }], opts);
      if (!mill) {
        add(new THREE.CylinderGeometry(1.7, 2.4, 9, 8), stone, -40, 4.5, 36, true);
        add(new THREE.ConeGeometry(2.4, 2.6, 8), dark, -40, 10.2, 36, true);
        const hub = new THREE.Group(); hub.position.set(-40, 9.2, 34.4);
        for (let i = 0; i < 4; i++) {
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7.4, 0.22), dark);
          blade.position.y = 3.5; blade.rotation.z = i * Math.PI / 2;
          blade.position.applyAxisAngle(new THREE.Vector3(0, 0, 1), i * Math.PI / 2);
          hub.add(blade);
        }
        group.add(hub);
      } else {
        placeAsset(root, 'cart', [{ x: -44, z: 32, h: 1.6, rot: 1.2 }], { outline: false });
      }
      colliders.push({ x: -40, z: 36, r: 2.6 });
    } else if (m.id === 'forge') {
      // lava fountains and iron girders around a working mine
      const lava = new THREE.MeshStandardMaterial({ color: 0xff5a12, emissive: 0xff3a00, emissiveIntensity: 1.5, roughness: 0.4 });
      for (const [x, z] of [[-35, 19], [35, -15], [18, 34], [-18, -35]]) {
        add(new THREE.CylinderGeometry(2.2, 2.8, 0.6, 8), dark, x, 0.3, z, true);
        add(new THREE.ConeGeometry(1.5, 3.2, 6), lava, x, 1.9, z, false);
        colliders.push({ x, z, r: 2.6 });
      }
      for (const [x, z] of [[-38, 10], [40, 10], [10, -40]]) {
        const girder = add(new THREE.BoxGeometry(0.6, 12, 0.6), dark, x, 6, z, true);
        girder.rotation.z = 0.12;
        colliders.push({x,z,r:1});
      }
      // The authored mine entrance faces local +z, toward the camera.
      if (!placeAsset(root, 'mine', [{ x: 38, z: 44, h: 7.6, rot: 0.08 }], opts)) {
        const rock = add(new THREE.DodecahedronGeometry(3.3, 0), stone, 38, 2, 44, true);
        rock.scale.y = 1.25;
      }
      colliders.push({ x: 38, z: 44, r: 4.2 }, {x:35,z:50,r:1});
      placeAsset(root, 'cart', [{ x: 35, z: 50, h: 1.55, rot: 1.35 }], { outline: false });
      placeAsset(root, 'bonfire', [
        { x: 10, z: 14, h: 0.9 }, { x: -14, z: -12, h: 0.9 }
      ], { outline: false });
    } else if (m.id === 'desert') {
      // lost temple and wayside shrine, plus the original obelisks and dunes
      const gold = new THREE.MeshStandardMaterial({ color: 0xd8b26a, roughness: 0.8, flatShading: true });
      const obelisks = [[-35, 18, 8], [37, 36, 10], [-34, -17, 7], [20, -38, 9], [42, 11, 8]];
      const temple = placeAsset(root, 'temple', [{ x: -35, z: 18, h: 7.8, rot: 0 }], opts);
      const shrine = placeAsset(root, 'shrine', [{ x: 37, z: 36, h: 6, rot: Math.PI }], opts);
      for (const [x, z, h] of obelisks) {
        if ((x === -35 && temple) || (x === 37 && shrine)) {
          colliders.push({ x, z, r: x === -35 ? 4.7 : 2.3 });
          continue;
        }
        add(new THREE.CylinderGeometry(0.5, 1.4, h, 4), gold, x, h / 2, z, true);
        add(new THREE.ConeGeometry(0.9, 1.6, 4), gold, x, h + 0.7, z, true);
        colliders.push({ x, z, r: 1.5 });
      }
      const palms = [
        { x: -42, z: 13, h: 7.5, rot: 0.4 }, { x: -16, z: 12, h: 6.4, rot: 2.1 },
        { x: 35, z: 19, h: 7.0, rot: 1.2 }, { x: 22, z: 35, h: 6.3, rot: 3.4 }
      ];
      placeAsset(root, 'palm', palms, { tint: a.leaf, wash: a.washLeaf, shade: a.shadeLeaf, outline: true, outlineColor: a.outline });
      for (const {x,z} of palms) colliders.push({x,z,r:.65});
      const dune = new THREE.MeshStandardMaterial({ color: 0xc9a86e, roughness: 1, flatShading: true });
      for (let i = 0; i < 12; i++) {
        const angle = rng() * TAU, r = 30 + rng() * 40;
        const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
        if (roadClearance(m,x,z)<7 || !fits(colliders,x,z,7,18) || Math.hypot(x-46,z+34)<26 || Math.hypot(x-18,z-18)<18) continue;
        const mound = add(new THREE.IcosahedronGeometry(1, 0), dune, x, -0.7, z, false);
        mound.scale.set(5 + rng() * 2, 1.4 + rng(), 5 + rng() * 2);
        colliders.push({x,z,r:5});
      }
    } else if (m.id === 'stormwall') {
      // Harbour and clock tower; the sea wall wraps the playable edge.
      const tower = placeAsset(root, 'largeTower', [{ x: 30, z: -47, h: 18, rot: 0 }], opts);
      if (!tower) {
        add(new THREE.CylinderGeometry(2.4, 3, 18, 8), stone, 30, 9, -47, true);
        add(new THREE.ConeGeometry(3.2, 5, 8), dark, 30, 20, -47, true);
      }
      // A recessed dial below the roof cornice, with a projecting case.
      const dial=document.createElement('canvas');
      dial.width=dial.height=256;
      const face=dial.getContext('2d');
      face.translate(128,128);
      for(const [r,color] of [[128,'#302836'],[119,'#dca851'],[111,'#382938'],[103,'#ffe6a2']]){
        face.fillStyle=color;face.beginPath();face.arc(0,0,r,0,TAU);face.fill();
      }
      face.fillStyle='#382938';
      for(let i=0;i<12;i++){
        face.fillRect(-5,-98,10,i%3?16:25);
        face.rotate(TAU/12);
      }
      face.rotate(-TAU/6);face.fillRect(-8,-59,16,67);
      face.rotate(TAU/3);face.fillRect(-6,-79,12,87);
      const clock = new THREE.Mesh(new THREE.CircleGeometry(1.36, 24),
        new THREE.MeshBasicMaterial({map:tex(dial)}));
      const depth=tower?assetInfo('largeTower').depth*9/assetInfo('largeTower').height:3;
      clock.position.set(30,12.1,-47+depth+.08); group.add(clock);
      const casing=add(new THREE.CylinderGeometry(1.38,1.38,1.2,24),dark,30,12.1,clock.position.z-.61,false);
      casing.rotation.x=Math.PI/2;
      colliders.push({ x: 30, z: -47, r: 2.2 }, {x:15,z:15,r:2.4});
      // the pond doubles as Stormwall's harbour
      placeAsset(root, 'dock', [{ x: 33, z: -27, s: 0.3, rot: 0, y: 0.35 }], { outline: false });
      placeAsset(root, 'vikingBoat', [{ x: 55, z: -33, s: 1.95, rot: 0.9, y: 0.05 }], { outline: false });
      placeAsset(root, 'bellTower', [{ x: 15, z: 15, h: 9.5, rot: 0 }], opts);
    } else if (m.id === 'winterfell') {
      // crystal spires and a frozen arch
      const ice = new THREE.MeshPhysicalMaterial({ color: 0xbfe6f5, roughness: 0.18, metalness: 0.05,
        transparent: true, opacity: 0.86, clearcoat: 0.7 });
      const crystalSites = [[-38, 16, 7], [34, 34, 9], [-36, -22, 8], [16, -40, 6]];
      for (const [x, z, h] of crystalSites) {
        const crystals = [];
        for (let i = 0; i < 3; i++) {
          const angle = i * TAU / 3 + 0.4;
          const key = i === 1 ? 'crystal1' : i === 2 ? 'crystal5' : 'crystal3';
          const info = assetInfo(key);
          if (!info) break;
          const target = h * (0.55 + i * 0.16);
          crystals.push({ key, item: {
            x: x + Math.cos(angle) * 0.9, z: z + Math.sin(angle) * 0.9,
            s: Math.min(target / info.height, 5.5), rot: angle
          } });
        }
        if (crystals.length) {
          for (const c of crystals) {
            placeAsset(root, c.key, [c.item], { outline: true, outlineColor: a.outline, tint: 0xd8f0ff, wash: 0.25 });
          }
        } else {
          add(new THREE.ConeGeometry(1.8, h, 6), ice, x, h / 2, z, false);
        }
        colliders.push({ x, z, r: 3.1 });
      }
      const frozen = new THREE.MeshStandardMaterial({ color: 0x7c9cb2, roughness: 0.5, metalness: 0.05 });
      for (const s of [-1, 1]) {
        add(new THREE.BoxGeometry(1.8, 5, 1.8), frozen, s * 2.7, 2.5, 30, true);
        colliders.push({ x:s*2.7,z:30,r:1 }, {x:s*5.1,z:30,r:1.2});
      }
      add(new THREE.BoxGeometry(7.6, 1.3, 1.9), frozen, 0, 5.6, 30, true);
      placeAsset(root, 'crystal3', [
        { x: -5.1, z: 30, h: 3.4, rot: 0.3 }, { x: 5.1, z: 30, h: 3.4, rot: -0.3 }
      ], { outline: true, outlineColor: a.outline, tint: 0xd8f0ff, wash: 0.25 });
      placeAsset(root, 'bonfire', [{ x: 9, z: 10, h: 0.9 }], { outline: false });
    } else if (m.id === 'castleville') {
      // cathedral spires, banners and an iron gate
      const spire = new THREE.MeshStandardMaterial({ color: 0x3a2e42, roughness: 0.7, flatShading: true });
      const spires = [[-33, 17, 11], [35, 16, 12], [-15, -36, 10], [15, -36, 11]];
      for (let i = 0; i < spires.length; i++) {
        const [x, z, h] = spires[i];
        const key = i % 2 === 0 ? 'largeTower' : 'watchtower';
        if (!placeAsset(root, key, [{ x, z, h, rot: Math.atan2(-x, -z) }], opts)) {
          add(new THREE.BoxGeometry(3.4, h, 3.4), stone, x, h / 2, z, true);
          add(new THREE.ConeGeometry(2.4, 5, 4), spire, x, h + 2.4, z, true);
        } else if (key === 'watchtower') {
          const info = assetInfo(key);
          const wr = info ? info.radius * (h / info.height) : 2.2;
          const roof = add(new THREE.ConeGeometry(wr * 1.4, h * 0.3, 4), dark, x, h + h * 0.15 - 0.15, z, true);
          roof.rotation.y = Math.PI / 4;
        }
        colliders.push({ x, z, r: key === 'watchtower' ? 3.7 : 1.8 });
      }
      placeAsset(root, 'banner', [
        { x: -33, z: 19, h: 2.4, rot: 0.2 }, { x: 35, z: 20, h: 2.4, rot: -0.2 }
      ], { outline: false });
      const iron = new THREE.MeshStandardMaterial({ color: 0x1e1a22, roughness: 0.5, metalness: 0.5 });
      for (let i = -3; i <= 3; i++) {
        const bar = add(new THREE.BoxGeometry(0.22, 1.4, 0.22), iron, i * 2.7, 5.75, 16.8, true);
        bar.rotation.z = 0.02 * i;
      }
      add(new THREE.BoxGeometry(19, 0.55, 0.8), iron, 0, 5.4, 16.8, true);
      const gateTowers = placeAsset(root, 'watchtower', [
        { x: -9.6, z: 16.8, h: 6.4, rot: 0 }, { x: 9.6, z: 16.8, h: 6.4, rot: 0 }
      ], opts);
      /* Pyramid roofs turn the watchtower posts into gate towers. */
      for (const s of [-1, 1]) {
        if (!gateTowers) add(new THREE.BoxGeometry(2.8, 6.4, 2.8), stone, s * 9.6, 3.2, 16.8, true);
        const roof = add(new THREE.ConeGeometry(2.17, 1.92, 4), dark, s * 9.6, 7.21, 16.8, true);
        roof.rotation.y = Math.PI / 4;
      }
      colliders.push({ x: -9.6, z: 16.8, r: 1.5 }, { x: 9.6, z: 16.8, r: 1.5 });
      placeAsset(root, 'brand', [
        { x: -9.6, z: 14.5, h: 2.4, rot: 0.2 }, { x: 9.6, z: 14.5, h: 2.4, rot: -0.2 }
      ], { outline: false });
      placeAsset(root, 'columnBroken', [
        { x: -16, z: 12, h: 1.0, rot: 0.8 }, { x: 15, z: -15, h: 1.1, rot: 2.2 }
      ], { tint: a.tint, wash: a.washStone, shade: a.shadeStone, outline: true, outlineColor: a.outline });
    }
    root.add(group);
  }

  function addTrees(root, colliders, rng, m, arenaR, pond) {
    const trunks = [], leaves = [];
    const groups = new Map();
    const a = art(m.id);
    const kind = m.kind;
    const keys = kind === 'snow' ? ['pine','fir','pine','pine','birch','pine','pine','pine'] : kind === 'sand' ? ['palm','dates']
      : kind === 'grass' ? ['tree1','tree2','tree3','oak']
      : kind === 'gothic' ? ['snag','tree2','tree4','oak']
      : kind === 'ember' ? ['pine', 'tree3'] : ['tree1', 'tree2', 'tree3', 'tree4'];
    const limit = arenaR - (m.wallHeight ? 5 : 7);
    for (let i = 0; i < m.trees; i++) {
      const s = 0.72 + rng() * 0.93;
      const radius = 0.55 * s;
      let x = 0, z = 0, placed = false;
      for (let attempt = 0; attempt < 8; attempt++) {
        x = (rng() * 2 - 1) * limit; z = (rng() * 2 - 1) * limit;
        if (Math.hypot(x, z) > limit || roadClearance(m, x, z) < 2.7 ||
            Math.hypot(x - pond.x, z - pond.z) < pond.rx + 3) continue;
        if (!fits(colliders, x, z, radius+.8, 15)) continue;
        placed = true; break;
      }
      if (!placed) continue;
      const key = keys[i % keys.length];
      const info = assetInfo(key);
      if (info) {
        const target = kind === 'snow' ? (4.6 + s * 2.2) : kind === 'ember' ? (2 + s * 1.8) : (3.7 + s * 2.3);
        const crownLimit = 2*(roadClearance(m,x,z)-.2)/Math.hypot(info.width,info.depth);
        const scale = Math.min(target / info.height, 24, crownLimit);
        pushGroup(groups, key, { x, z, s: scale, rot: rng() * TAU });
      } else {
        trunks.push({ x, y: 0.85 * s, z, w: 0.32 * s, h: 1.7 * s, d: 0.32 * s,
          color: kind === 'snow' ? 0x8fa3ad : 0x544238 });
        if (kind !== 'ember') {
          for (let k = 0; k < 3; k++) leaves.push({ x, y: (2.3 + k * 0.98) * s, z,
            w: (1.7 - k * 0.35) * s, h: 2.6 * s, d: (1.7 - k * 0.35) * s,
            az: k * 0.34, color: m.leaf[k] });
        }
      }
      colliders.push({ x, z, r: 0.38 * s });
    }
    placeGroups(root, groups, () => ({
      outline: true, outlineColor: a.outline, tint: a.leaf ?? 0x513a2b,
      wash: kind === 'ember' ? 0.85 : a.washLeaf, shade: a.shadeLeaf
    }));
    instances(root, new THREE.CylinderGeometry(0.72, 1, 1, 7),
      new THREE.MeshStandardMaterial({ roughness: 0.92, flatShading: true }), trunks, true);
    instances(root, new THREE.ConeGeometry(1, 1, 8),
      new THREE.MeshStandardMaterial({ roughness: 0.88, flatShading: true }), leaves, true);
  }

  function addRocks(root, colliders, rng, color, m) {
    const items = [];
    const groups = new Map();
    const a = art(m && m.id);
    const keys = ['rock1', 'rock2', 'rock3'];
    for (let i = 0; i < 14; i++) {
      const s = 0.5 + rng() * 0.9;
      for (let attempt = 0; attempt < 8; attempt++) {
        const angle = rng() * TAU, r = 26 + rng() * 40;
        const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
        if (roadClearance(m, x, z) < s*1.42 + 0.35) continue;
        if (!fits(colliders, x, z, s, 14)) continue;
        const info = assetInfo(keys[i % keys.length]);
        if (info) {
          const h = 0.8 + s * 1.4;
          pushGroup(groups, keys[i % keys.length], {
            x, z, s: Math.min(h / info.height, s/info.radius), rot: rng() * TAU
          });
        } else {
          items.push({ x, y: 0.3, z, w: s, h: s, d: s, az: rng() * TAU, color });
        }
        colliders.push({x,z,r:s});
        break;
      }
    }
    placeGroups(root, groups, () => ({
      outline: true, outlineColor: a.outline, tint: a.rock, wash: a.washStone, shade: a.shadeStone, shadow: true
    }));
    instances(root, new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), items, true);
  }

  function addKeep(root, colliders, x, z, m) {
    const a = art(m.id);
    const opts = { outline: true, outlineColor: a.outline, tint: a.tint, wash: a.washBuild, shade: a.shadeBuild };
    if (assetsReady() && assetInfo('largeTower') && assetInfo('watchtower')) {
      placeAsset(root, 'largeTower', [{ x, z, h: 13, rot: 0.1 }], opts);
      const towers = [];
      for (const [dx, dz] of [[-5.4, -5.4], [5.4, -5.4], [-5.4, 5.4], [5.4, 5.4]]) {
        towers.push({ x: x + dx, z: z + dz, h: 7.2, rot: Math.atan2(dx, dz) });
      }
      placeAsset(root, 'watchtower', towers, opts);
      const walls = [
        { x, z: z - 5.4, h: 4.2, rot: 0 },
        { x, z: z + 5.4, h: 4.2, rot: 0 },
        { x: x - 5.4, z, h: 4.2, rot: Math.PI / 2 },
        { x: x + 5.4, z, h: 4.2, rot: Math.PI / 2 },
      ];
      const segment = assetInfo('wall');
      if (segment) {
        // Span the interval between the corner towers without scaling up the height.
        for (const item of walls) item.sx = 9.1*segment.height/(segment.width*item.h);
        placeAsset(root, 'wall', walls, opts);
      }
      placeAsset(root, 'banner', [{ x: x + 3.4, z: z + 6.2, h: 3.2, rot: 0.1 }],
        { outline: false });
      colliders.push({ x, z, r: 9.5 });
      return;
    }
    const keep = new THREE.Group();
    const wall = new THREE.MeshStandardMaterial({ color: m.wall, roughness: 0.86, flatShading: true });
    const roof = new THREE.MeshStandardMaterial({ color: m.roof, roughness: 0.6, flatShading: true });
    const body = new THREE.Mesh(new THREE.BoxGeometry(10, 8, 10), wall);
    body.position.y = 4; body.castShadow = true; keep.add(body);
    for (const [tx, tz] of [[-7.4, -7.4], [7.4, -7.4], [-7.4, 7.4], [7.4, 7.4]]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.1, 10, 8), wall);
      tower.position.set(tx, 5, tz); tower.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.5, 3.4, 8), roof);
      cap.position.set(tx, 11.4, tz); cap.castShadow = true;
      keep.add(tower, cap);
    }
    const banner = new THREE.Mesh(new THREE.BoxGeometry(1.3, 4.4, 0.3,2,10,1),
      new THREE.MeshStandardMaterial({ color: m.kind === 'ember' ? 0xff6a2a : 0xffd76a,
        emissive: m.kind === 'ember' ? 0x8a2200 : 0x553300, emissiveIntensity: 0.7 }));
    banner.name='keep-banner';
    banner.position.set(0, 9.2, 5.1); keep.add(banner);
    keep.position.set(x, 0, z);
    root.add(keep);
    colliders.push({ x, z, r: 9.5 });
  }

  function addPool(root, x, z, rx, rz, color, glow) {
    const mat = new THREE.MeshStandardMaterial({
      color, roughness: 0.23, metalness: 0.36, emissive: glow, emissiveIntensity: 0.35
    });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0,rx + .5,96,38), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.y = rz / (rx + 0.5);
    mesh.name = 'lake';
    mesh.receiveShadow = true;
    mesh.position.set(x, 0.05, z);
    root.add(mesh);
    return { x, z, rx: rx + 0.5, rz };
  }

  /* Village life: carts, wells, market stalls, barrels, fences and fires.
     These are decoration only; they never add colliders or change pathing. */
  function scatterProps(root, colliders, rng, key, count, minR, maxR, height, options) {
    const info = assetInfo(key);
    if (!info) return;
    const items = [];
    const spacing = height * Math.hypot(info.width,info.depth) / (2*info.height) * 1.1;
    for (let i = 0; i < count; i++) {
      for (let attempt = 0; attempt < 30; attempt++) {
        const angle = rng() * TAU, r = minR + rng() * (maxR - minR);
        const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
        if (roadClearance(root.userData.palette, x, z) < spacing + .3) continue;
        if (Math.hypot(x - 46, z + 34) < 20) continue;
        if (!fits(colliders, x, z, spacing, 12)) continue;
        colliders.push({ x, z, r: spacing });
        items.push({ x, z, h: height * (0.9 + rng() * 0.2), rot: rng() * TAU });
        break;
      }
    }
    if (items.length) placeAsset(root, key, items, options);
  }

  function addVillageLife(root, m) {
    const a = art(m.id);
    const groups = new Map();
    // Dress the wider side of each gate; never scatter cargo across public paths.
    root.userData.plots.forEach((lot,i) => {
      const sign = lot.door > 0 ? -1 : 1;
      const add = (key,h,u,v,turn=0) => {
        const info = assetInfo(key);
        if (!info) return;
        const w = (turn ? info.depth : info.width)*h/info.height;
        const d = (turn ? info.width : info.depth)*h/info.height;
        if (Math.abs(u)+w/2 > lot.half-.24 || Math.abs(u-lot.door)-w/2 < 1.82 ||
            v-d/2 < lot.d/2+.1 || v+d/2 > lot.front-.2) return;
        pushGroup(groups,key,{...local(lot,u,v),h,rot:lot.az+turn});
        if (h > 1.25) root.userData.solids.push(lotBox(lot,u,v,w,d));
      };
      const mid = (lot.d/2+lot.front)/2;
      const side = sign*(lot.half-1.65);
      if (lot.key === 'inn') add('well',2.85,side,mid);
      else if (/blacksmith|sawmill/.test(lot.key)) add('cart',1.65,side,mid,Math.PI/2);
      else if (lot.key === 'desertHouse' && i%3 === 0) add('market',2.72,side,mid,Math.PI/2);
      else if (lot.key === 'city4') add('trade',2.5,side,mid,Math.PI/2);
      else if (m.kind === 'grass' || m.kind === 'snow') {
        add('bush2',.79,sign*(lot.half-1.24),mid);
        if (m.kind === 'grass') for (let k=0;k<4;k++)
          add('flower1',.5,sign*(lot.half-.7-k*.48),lot.front-.68);
      } else add(i%2 ? 'barrel':'crate',.92,sign*(lot.half-.94),mid);
      add(m.kind === 'gothic' || m.kind === 'snow' ? 'torch' : 'barrel',
        m.kind === 'gothic' || m.kind === 'snow' ? 2.1 : .93,-sign*(lot.half-.93),mid);
    });
    placeGroups(root,groups,key => key === 'bush2' ? {outline:false,tint:a.leaf,wash:a.washLeaf,shade:a.shadeLeaf} : {outline:false});
  }

  /* Campfires marking the arena ring: warm points of light that make the
     court read as a built place from the default camera. Decoration only. */
  function addArenaLights(root, m) {
    const items = [];
    for (const x of [-1,1]) for (const z of [-1,1]) {
      const offset = m.kind === 'grass' ? 5.4 : 8.6;
      items.push({ x:x*offset,z:z*(m.kind === 'grass' ? 10 : 13.1),h:.8,rot:x });
    }
    placeAsset(root, 'bonfire', items, { outline: false });
  }

  /* Low ground cover: bushes, flowers, cacti, frost crystals. */
  function addGroundCover(root, colliders, rng, m) {
    const a = art(m.id);
    const opts = { outline: false, tint: a.leaf, wash: a.washLeaf, shade: a.shadeLeaf };
    if (m.kind === 'grass' || m.kind === 'gothic') {
      scatterProps(root, colliders, rng, 'bush1', 16, 14, 50, 0.95, opts);
      scatterProps(root, colliders, rng, 'bush2', 14, 14, 50, 0.85, opts);
      scatterProps(root, colliders, rng, 'bush3', 12, 14, 50, 0.9, opts);
      if (m.kind === 'grass') {
        scatterProps(root, colliders, rng, 'flower1', 95, 14, 68, 0.57, { outline: false, shadow: false });
        scatterProps(root, colliders, rng, 'flower2', 78, 14, 68, 0.68, { outline: false, shadow: false });
      }
    } else if (m.kind === 'sand') {
      scatterProps(root, colliders, rng, 'cactus1', 22, 14, 52, 1.15, opts);
      scatterProps(root, colliders, rng, 'cactus2', 14, 14, 52, 1.4, opts);
      scatterProps(root, colliders, rng, 'palm', 4, 22, 44, 6.2, { tint: a.leaf, wash: a.washLeaf, shade: a.shadeLeaf, outline: true, outlineColor: a.outline });
    } else if (m.kind === 'snow') {
      scatterProps(root, colliders, rng, 'crystal3', 14, 14, 52, 1.8, { outline: true, outlineColor: a.outline, tint: 0xd8f0ff, wash: 0.25 });
      scatterProps(root, colliders, rng, 'bush2', 10, 16, 52, 0.8, opts);
    } else if (m.kind === 'city') {
      scatterProps(root, colliders, rng, 'bush1', 10, 16, 52, 0.9, opts);
      scatterProps(root, colliders, rng, 'bush3', 8, 16, 52, 0.85, opts);
    } else if (m.kind === 'ember') {
      scatterProps(root, colliders, rng, 'bush3', 8, 16, 50, 0.7, { outline: false, tint: 0x6a4a3a });
    }
  }

  /* grass that sways in the wind and parts around the moving player */
  function addGrass(root, m, rng, arenaR, colliders, pond) {
    const geometry = new THREE.BufferGeometry();
    const positions = [], indices = [];
    for (let i = 0; i < 3; i++) {
      const angle = i * TAU / 3;
      const x = Math.cos(angle), z = Math.sin(angle);
      const spread = 0.13 + i * 0.045;
      const height = 0.58 + i * 0.14;
      const start = positions.length / 3;
      positions.push(-z * 0.08, 0, x * 0.08, z * 0.08, 0, -x * 0.08,
        x * spread - z * 0.055, height * 0.55, z * spread + x * 0.055,
        x * spread + z * 0.055, height * 0.55, z * spread - x * 0.055,
        x * spread * 2.2, height, z * spread * 2.2);
      indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2, start + 2, start + 3, start + 4);
    }
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mat = new THREE.MeshToonMaterial({
      color: new THREE.Color(m.grassColor).convertSRGBToLinear(),
      gradientMap: window.Toon ? window.Toon.init() : null, side: THREE.DoubleSide
    });
    const player = { value: new THREE.Vector3(999, 0, 999) };
    const clock = { value: 0 };
    const wind = { value: 0 };
    mat.onBeforeCompile = shader => {
      shader.uniforms.uPlayer = player;
      shader.uniforms.uTime = clock;
      shader.uniforms.uWind = wind;
      shader.vertexShader = 'uniform vec3 uPlayer;\nuniform float uTime, uWind;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 gp = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          #ifdef USE_INSTANCING_COLOR
            float edge = smoothstep(0., .85, transformed.y);
            float meadow = .5 + .5*sin(gp.x*.82 + sin(gp.z*.66)*2.);
            vColor.rgb *= mix(vec3(.42,.57,.65),vec3(1.6,1.38,.94),edge)*(.73+.55*meadow);
          #endif
          vec2 away = gp.xz - uPlayer.xz;
          float part = 1.0 - smoothstep(0.1, 2.9, length(away));
          float gust = sin(uTime * 2.5 + dot(gp.xz, vec2(0.44, 0.31)));
          vec2 bend = normalize(away + vec2(0.0001)) * part * 1.45
            + vec2(0.7, 0.35) * (0.23 + gust * 0.24) * (1. + .85*uWind);
          // Wind and player displacement are in world axes; each tuft is rotated.
          vec2 localBend = vec2(dot(bend, normalize(instanceMatrix[0].xz)),
            dot(bend, normalize(instanceMatrix[2].xz)));
          transformed.xz += localBend * transformed.y * transformed.y;
          transformed.y *= 1.0 - part * 0.42;
        #endif
      `);
    };
    const tiles = new Map();
    const anchors = [];
    const spacing = m.grassSpacing * (m.kind === 'grass' ? .88 : 1);
    const tileSize = 24;
    const tints = [0xd2d0ae, 0xffffff, 0xb7c9b0];
    const canPlant = (x, z) => {
      const distance = Math.hypot(x, z);
      if (distance < 11.1 || distance > arenaR - 1 || roadClearance(m, x, z) < 0.65) return false;
      const pondX = (x - pond.x) / (pond.rx + 0.45);
      const pondZ = (z - pond.z) / (pond.rz + 0.45);
      if (pondX * pondX + pondZ * pondZ < 1) return false;
      return !colliders.some(c => c.hx !== undefined ?
        Math.abs(x-c.x)<c.hx+.2 && Math.abs(z-c.z)<c.hz+.2 :
        (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + 0.2) ** 2);
    };
    if(window.LivingGrass?.style(m.kind,0,0)){
      geometry.dispose();mat.dispose();
      return window.LivingGrass.install(root,m.kind,canPlant);
    }
    const plant = (x, z) => {
      const patch = Math.sin(x * 0.45 + z * 0.14) * Math.cos(z * 0.42);
      const s = 0.55 + rng() * 0.6 + Math.max(0, patch) * 0.25;
      const key = `${Math.floor(x / tileSize)},${Math.floor(z / tileSize)}`;
      pushGroup(tiles, key, { x, y: 0, z, w: s, h: s, d: s, az: rng() * TAU,
        color: tints[Math.floor(rng() * tints.length)] });
    };
    // Fill roughly 89% of plantable cells. Jitter the tufts to hide the grid.
    for (let row = -arenaR + spacing / 2; row < arenaR; row += spacing) {
      for (let col = -arenaR + spacing / 2; col < arenaR; col += spacing) {
        if (rng() >= 0.89) continue;
        const x = col + (rng() - 0.5) * spacing * 0.85;
        const z = row + (rng() - 0.5) * spacing * 0.85;
        if (!canPlant(x, z)) continue;
        anchors.push({ x, z });
        plant(x, z);
      }
    }
    // Spread the extra tufts evenly around the existing grass patches.
    for (let i = 0; anchors.length && i < m.extraGrass; i++) {
      const anchor = anchors[Math.floor(i * anchors.length / m.extraGrass)];
      let x = anchor.x, z = anchor.z;
      for (let attempt = 0; attempt < 4; attempt++) {
        const candidateX = anchor.x + (rng() - 0.5) * spacing;
        const candidateZ = anchor.z + (rng() - 0.5) * spacing;
        if (!canPlant(candidateX, candidateZ)) continue;
        x = candidateX;
        z = candidateZ;
        break;
      }
      plant(x, z);
    }
    const group = new THREE.Group();
    group.name = 'moving-grass';
    // Prefix LOD must thin the whole tile rather than remove rows at one end.
    const shuffle=mulberry32Like(()=>.38651);
    for (const items of tiles.values()) {
      for(let i=items.length-1;i>0;i--){
        const j=Math.floor(shuffle()*(i+1));
        const tmp=items[i];items[i]=items[j];items[j]=tmp;
      }
      const tileGeometry = geometry.clone();
      const tileX = Math.floor(items[0].x / tileSize) * tileSize;
      const tileZ = Math.floor(items[0].z / tileSize) * tileSize;
      // Three r128 culls against geometry bounds, so include instance positions and animated tips.
      const pad = 3;
      const bounds = new THREE.Box3(
        new THREE.Vector3(tileX - pad, 0, tileZ - pad),
        new THREE.Vector3(tileX + tileSize + pad, pad, tileZ + tileSize + pad)
      );
      tileGeometry.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
      const mesh = instances(group, tileGeometry, mat, items, false);
      mesh.frustumCulled = true;
    }
    geometry.dispose();
    if (tiles.size) root.add(group);
    else mat.dispose();
    return (time, px, pz) => {
      clock.value = time;
      wind.value = root.userData.gust || 0;
      player.value.set(px, 0, pz);
    };
  }

  /* drifting snowfall that follows the player around the arena */
  function addSnow(root, m, rng) {
    if (m.kind !== 'snow' || window.GameClimate) return () => {};
    const N = 1200;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3), speeds = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = rng() * 100 - 50;
      pos[i * 3 + 1] = rng() * 34;
      pos[i * 3 + 2] = rng() * 100 - 50;
      speeds[i] = 1.3 + rng() * 2.4;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.4, 'rgba(255,255,255,0.8)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    const sprite = new THREE.CanvasTexture(c);
    sprite.encoding = THREE.sRGBEncoding;
    const mat = new THREE.PointsMaterial({
      color: 0xffffff, size: 0.45, map: sprite,
      transparent: true, opacity: 0.95, depthWrite: false, sizeAttenuation: true
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    root.add(points);
    let last = 0;
    return (time, px, pz) => {
      const dt = Math.min(0.05, Math.max(0, time - last)); last = time;
      const arr = geo.attributes.position.array;
      const wind = Math.sin(time * 0.35) * 0.5;
      for (let i = 0; i < N; i++) {
        const j = i * 3;
        arr[j] += (0.35 + wind) * dt;
        arr[j + 1] -= speeds[i] * dt;
        arr[j + 2] += Math.sin(time * 0.7 + i) * 0.12 * dt;
        if (arr[j + 1] < 0.1) {
          arr[j + 1] = 30 + rng() * 8;
          arr[j] = px + rng() * 90 - 45;
          arr[j + 2] = pz + rng() * 90 - 45;
        }
        if (arr[j] < px - 50) arr[j] += 100; else if (arr[j] > px + 50) arr[j] -= 100;
        if (arr[j + 2] < pz - 50) arr[j + 2] += 100; else if (arr[j + 2] > pz + 50) arr[j + 2] -= 100;
      }
      geo.attributes.position.needsUpdate = true;
    };
  }

  function addBoundaryWall(root, m, arenaR) {
    const group = new THREE.Group();
    group.name = 'boundary-wall';
    const masonry = [];
    const h = m.wallHeight;
    const radius = arenaR + 2.8;
    const count = 64;
    const step = TAU / count;
    const span = 2 * radius * Math.tan(step / 2);
    const stone = new THREE.Color(m.wall).convertSRGBToLinear().multiplyScalar(.78);
    const trim = stone.clone().multiplyScalar(m.kind === 'ember' ? 0.65 : 1.26);
    for (let i = 0; i < count; i++) {
      const az = i * step;
      const x = Math.sin(az) * radius, z = Math.cos(az) * radius;
      masonry.push({ x, y: h / 2, z, w: span + 0.22, h, d: 2.5, az,
        color: stone.clone().multiplyScalar(0.88 + (i % 5) * 0.055) });
      masonry.push({ x, y: h, z, w: span + 0.24, h: 0.44, d: 3.04, az, color: trim });
      if (i % 8 === 0) {
        masonry.push({ x, y: h * 0.61, z, w: 4.2, h: h * 1.22, d: 4.1, az, color: trim });
      }
      for (const side of [-1, 1]) {
        const offset = side * span * 0.26;
        masonry.push({ x: x + Math.cos(az) * offset, y: h + 0.65, z: z - Math.sin(az) * offset,
          w: span * 0.24, h: 1.05, d: 1.4, az, color: stone });
      }
    }
    const blocks = instances(group, new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.93 }), masonry, false);
    blocks.name = 'rampart';
    root.add(group);
  }

  function addBoundaryStorm(root, m, arenaR) {
    const snow = m.edgeWeather === 'blizzard';
    const group = new THREE.Group();
    group.name = 'boundary-' + m.edgeWeather;
    const clock = { value: 0 };
    const ambient = { value: 1 };
    for (const [offset, height, strength] of [[-5, 10, 0.33], [1, 15, 0.65], [7, 20, 0.88]]) {
      const radius = arenaR + offset;
      const material = new THREE.ShaderMaterial({
        uniforms: {
          uTime: clock,
          uAmbient: ambient,
          uStrength: { value: strength },
          uPhase: { value: offset * 0.71 },
          uWind: { value: snow ? 2.1 : 1.35 },
          uLow: { value: new THREE.Color(snow ? 0x769db4 : 0xa16935) },
          uHigh: { value: new THREE.Color(snow ? 0xf2faff : 0xf2c380) }
        },
        vertexShader: `
          varying vec3 vStorm;
          void main() {
            vStorm = vec3(position.x, uv.y, position.z);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform float uTime, uStrength, uPhase, uWind, uAmbient;
          uniform vec3 uLow, uHigh;
          varying vec3 vStorm;
          void main() {
            float yaw = atan(vStorm.z, vStorm.x);
            float y = vStorm.y;
            float wind = uTime * uWind;
            float billow = sin(yaw * 17.0 - wind + y * 9.0 + uPhase)
              * cos(yaw * 29.0 + y * 21.0 - wind * 1.6);
            float ripples = sin(yaw * 46.0 + y * 57.0 - wind * 3.0 + uPhase);
            float streak = pow(max(0.0, ripples), 9.0) *
              smoothstep(0.14, 0.92, sin(yaw * 101.0 - wind * 6.0 + uPhase));
            float edge = 1.0 - smoothstep(0.47, 1.0, y);
            float alpha = edge * uStrength * (0.58 + billow * 0.25 + streak * 0.26);
            vec3 stormColor=mix(uLow, uHigh, clamp(0.62 + billow * 0.28 + streak, 0.0, 1.0));
            gl_FragColor = vec4(stormColor*mix(vec3(.15,.22,.39),vec3(1.),uAmbient), alpha);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
          }`,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const layer = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 96, 1, true), material);
      layer.position.y = height / 2 - 0.12;
      layer.renderOrder = 1;
      group.add(layer);
    }
    root.add(group);
    return time => {
      clock.value = time;
      ambient.value = root.userData.skyLight ?? 1;
    };
  }

  function build(scene, id, arenaR, rng, town = false) {
    if(town && id==='stormwall' && window.CapitalWorld)return CapitalWorld.build(scene);
    const m = MAPS.find(x => x.id === id) || MAPS[0];
    const root = new THREE.Group();
    root.userData.palette = m;
    const colliders = [];
    const styleRng = mulberry32Like(rng);

    const groundTex = m.kind === 'grass' ? Vale.floor(arenaR, rng, g => paintLanes(g, m, arenaR))
      : groundTexture(m, arenaR, rng);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(172, 172),
      new THREE.MeshStandardMaterial({ map: groundTex, roughness: m.kind === 'snow' ? 0.62 : 0.95 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; root.add(ground);

    // Fixed landmarks claim their space first; everything random checks it.
    addRuins(root, colliders, styleRng,
      m.kind === 'ember' ? 0x4a3a36 : m.wall, m.roof, m);
    addKeep(root, colliders, -45, -44, m);
    addSignature(root, colliders, styleRng, m);
    addArenaLights(root, m);
    const pond = addPool(root, 46, -34, 17.5, 11, m.water,
      m.kind === 'ember' ? 0xff3a00 : m.kind === 'snow' ? 0x224a66 : 0x06222a);
    const shore = { x: pond.x, z: pond.z, r: Math.max(pond.rx, pond.rz) - 1.3 };
    colliders.push(shore);
    const firstPlot = colliders.length;
    for (const [x,z,hx,hz] of window.Districts?.sites[m.id] || []) colliders.push({x,z,hx,hz});
    if (m.kind === 'grass') colliders.push({x:-40,z:35,hx:6.3,hz:6.4});
    addBuildings(root, colliders, styleRng, m, arenaR, groundTex);
    const plotCount = colliders.length-firstPlot;
    addTrees(root, colliders, styleRng, m, arenaR, pond);
    addMountains(root, styleRng, m.peak, m);
    addRocks(root, colliders, styleRng, m.kind === 'ember' ? 0x2e2320 : m.wall, m);
    // Reserve decorative footprints separately so they don't change combat pathing.
    const dressing = colliders.slice();
    addVillageLife(root,m);
    const updateDistrict = window.Districts?.build(root,m,pond,root.userData.solids);
    if (pond.bridge) shore.crossing = pond;
    colliders.splice(firstPlot,plotCount,...root.userData.solids);
    addGroundCover(root, dressing, styleRng, m);
    // Phase 3: living settlements — villagers, livestock and wildlife.
    const villagers = window.GameVillagers?.install(root, m, { town, colliders, pond, arenaR, plots: root.userData.plots, solids: root.userData.solids });
    if (m.wallHeight) addBoundaryWall(root, m, arenaR);
    if (window.Toon) window.Toon.applyToObject(root);
    const banner=root.getObjectByName('keep-banner');
    if(banner)window.WorldVisuals?.cloth(banner.material,4.4,2.2);
    const updateArt = window.WorldArt?.install(root, m, mulberry32Like(styleRng), ground, root.getObjectByName('lake'));
    // Independent scatter stream: changing detail density never moves a tree or NPC.
    if (window.WorldArt?.borders) {
      const detailRng = mulberry32Like(() => .742891);
      const beds = [];
      for (let i=0; i<620 && beds.length<88; i++) {
        const x=detailRng()*142-71, z=detailRng()*142-71;
        if (Math.hypot(x,z)>71 || roadClearance(m,x,z)<1.65 ||
            !fits(dressing,x,z,1.55,15) || beds.some(b=>Math.hypot(x-b.x,z-b.z)<3.4)) continue;
        beds.push({x,z});
      }
      window.WorldArt.borders(root,m,groundTex,beds,detailRng);
    }
    window.WorldVisuals?.ground(groundTex,colliders,m.id);
    const millSails = root.getObjectByName('mill-sails');
    // Custom GPU effects must keep their own materials through map assembly.
    const updateGrass = addGrass(root, m, styleRng, arenaR, dressing, pond);
    const updateSnow = addSnow(root, m, styleRng);
    const updateStorm = m.edgeWeather ? addBoundaryStorm(root, m, arenaR) : null;

    scene.add(root);
    return { id: m.id, name: m.name, root, colliders, pond, palette: m, villagers,
      setThreat: on => { villagers?.setThreat?.(on); },
      update: (time, px, pz) => {
        villagers?.update?.(time);
        if (updateDistrict) updateDistrict(time);
        if (updateArt) updateArt(time);
        updateGrass(time, px, pz); updateSnow(time, px, pz);
        if (updateStorm) updateStorm(time);
        if (millSails) millSails.rotation.z = time * 0.4;
      } };
  }

  function mulberry32Like(rng) {
    // derive a second deterministic stream from the first so layouts are stable
    let seed = Math.floor(rng() * 0xffffffff);
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function dispose(map, scene) {
    if (!map) return;
    scene.remove(map.root);
    const mats = new Set(), texs = new Set();
    map.root.traverse(o => {
      if (!o.isMesh && !o.isPoints && !o.isLine) return;
      if (o.isSkinnedMesh) o.skeleton.dispose();
      if (o.isInstancedMesh) o.dispose(); // release the instance buffers as well as geometry
      if (o.geometry) o.geometry.dispose();
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const mat of list) {
        mats.add(mat);
        for (const key of ['map', 'normalMap', 'emissiveMap', 'roughnessMap']) if (mat[key]) texs.add(mat[key]);
      }
    });
    mats.forEach(mat => mat.dispose());
    texs.forEach(t => t.dispose());
  }

  return { MAPS, build, dispose };
})();
