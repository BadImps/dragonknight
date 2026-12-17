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
      kind: 'grass', fog: 0xa8bdc6, fogNear: 52, fogFar: 145,
      sun: 0xffd9a0, sunI: 1.08, hemiSky: 0xbfd9ff, hemiGround: 0x4a5b3a, hemiI: 0.72,
      exposure: 0.98, loading: 'RAISING HIGHLAND Q…',
      base: '#4f9c34', alt: '#58a838', road: '#d8b878', roadEdge: '#b09a58', court: '#414f50',
      wall: 0xb9ad8e, roof: 0x7a4a2a, peak: [0x66786a, 0x8b9883], leaf: [0x344c41, 0x405d4a, 0x56715a],
      water: 0x347c7b, grassColor: 0x55813b, grassSpacing: 0.95, extraGrass: 27000, buildings: 29, trees: 175, style: 'cottage',
      lanes: [26, -30], laneHalf: 1.9, wallHeight: 3.2,
      enemies: ['goblin', 'soldier', 'orc', 'brute'], boss: 'dragon',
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
      enemies: ['soldier', 'orc', 'brute', 'greaterBrute'], boss: 'wyrm',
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
      enemies: ['goblin', 'orc', 'brute', 'goblin'], boss: 'dragon',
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
      lanes: [21, -21, 45, -45], laneHalf: 2.4, wallHeight: 8.4,
      enemies: ['soldier', 'brute', 'orc', 'soldier'], boss: 'wyrm',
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
      enemies: ['wolf', 'bear', 'alphaWolf', 'bear'], boss: 'ice',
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
      lanes: [23, -24, -47], laneHalf: 2.1, wallHeight: 7.2,
      enemies: ['goblin', 'soldier', 'brute', 'orc'], boss: 'wyrm',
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

  function roadClearance(m, x, z) {
    const main = m.roads === false ? Infinity : Math.min(Math.abs(x), Math.abs(z)) - (m.kind === 'grass' ? 3.65 : 5.5);
    return m.lanes.reduce((distance, lane) =>
      Math.min(distance, Math.min(Math.abs(x - lane), Math.abs(z - lane)) - m.laneHalf), main);
  }

  function paintLanes(g, m, arenaR) {
    g.save();
    g.beginPath();
    g.arc(0, 0, arenaR, 0, TAU);
    g.clip();
    const roadside = m.kind === 'grass' ? '#766c4b' : m.roadEdge;
    const surface = m.kind === 'grass' ? '#9b8860' : m.road;
    for (const [color, half] of [[roadside, m.laneHalf + 0.45], [surface, m.laneHalf]]) {
      g.fillStyle = color;
      for (const lane of m.lanes) {
        g.fillRect(-arenaR, lane - half, 2 * arenaR, 2 * half);
        g.fillRect(lane - half, -arenaR, 2 * half, 2 * arenaR);
      }
    }
    if (m.kind === 'grass' || m.kind === 'city' || m.kind === 'gothic') {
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
      if (Math.hypot(x - c.x, z - c.z) < c.r + r + 1.2) return false;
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
  function addBuildings(root, colliders, rng, m, arenaR, pond) {
    const walls = [], roofs = [], gables = [], windows = [], doors = [], chimneys = [];
    const groups = new Map();
    const a = art(m.id);
    const style = m.style;
    for (let i = 0; i < m.buildings; i++) {
      const w = (3.6 + rng() * 2.6) * (style === 'adobe' ? 1.3 : 1);
      const d = (3.6 + rng() * 2.6) * (style === 'adobe' ? 1.3 : 1);
      const radius = Math.max(w, d) * 0.62;
      let x = 0, z = 0, az = 0, placed = false;
      for (let attempt = 0; attempt < 32; attempt++) {
        const lane = m.lanes[Math.floor(rng() * m.lanes.length)];
        const side = rng() < 0.5 ? -1 : 1;
        const along = (rng() * 2 - 1) * (arenaR - 8);
        const across = lane + side * (m.laneHalf + radius + 1.8 + rng() * 2);
        const horizontal = rng() < 0.5;
        x = horizontal ? along : across;
        z = horizontal ? across : along;
        if (Math.hypot(x, z) + radius > arenaR - (m.wallHeight ? 5 : 10)) continue;
        if (roadClearance(m, x, z) < radius + 0.75) continue;
        if (Math.hypot(x - pond.x, z - pond.z) < pond.rx + radius + 3) continue;
        if (!fits(colliders, x, z, radius, 14)) continue;          // no stacked buildings
        az = horizontal ? (side > 0 ? Math.PI : 0) : -side * Math.PI / 2;
        placed = true; break;
      }
      if (!placed) continue;
      const tall = style === 'city' ? 1.5 + rng() * 1.4 : style === 'gothic' ? 1.2 + rng() : 0.85 + rng() * 0.5;
      const h = (3.2 + rng() * 2.2) * tall;
      colliders.push({ x, z, r: radius });

      let key = null;
      if (style === 'cottage') {
        key = ['inn', 'sawmill', 'blacksmith', 'house1', 'house2', 'house3', 'house4'][i % 7];
      } else if (style === 'foundry') {
        key = ['blacksmith', 'sawmill', 'mine', 'watchtower'][i % 4];
      } else if (style === 'adobe') {
        key = i % 5 === 0 ? 'shrine' : 'desertHouse';
      } else if (style === 'city') {
        key = i === 2 ? 'bellTower' : (w > 5.3 ? 'city4' : h > 7.5 ? 'city3' : i % 2 ? 'city2' : 'city1');
      } else {
        key = ['house1', 'house2', 'house3', 'house4', 'inn'][i % 5];
      }
      const info = assetInfo(key);
      if (info) {
        const targetH = Math.max(2.8, h * (style === 'city' ? 1.05 : 1));
        const maxR = radius + 0.4;
        let s = Math.min(targetH / info.height, maxR / Math.max(0.001, info.radius));
        s = Math.max(0.25, Math.min(s, 2.8));
        pushGroup(groups, key, { x, z, s, rot: az });
        continue;
      }

      walls.push({ x, y: h / 2, z, w, h, d, az, color: m.wall });
      // flat adobe roof or a proper two-slope gable
      if (style === 'adobe') {
        roofs.push({ x, y: h + 0.18, z, w: w * 0.86, h: 0.36, d: d * 0.86, az: az + Math.PI / 4, color: m.roof });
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
            color: style === 'forge' ? 0xff8a30 : style === 'city' ? 0xffe2a0 : 0xf5dba0 });
        }
      }
      if (style === 'forge' || style === 'city' || style === 'gothic') {
        chimneys.push({ x: x - Math.sin(az) * w * 0.3, y: h + 1.0, z: z - Math.cos(az) * d * 0.3,
          w: 0.55, h: 2.2, d: 0.55, color: m.wall });
      }
    }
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
      const mill = placeAsset(root, 'windmill', [{ x: -32, z: 30, h: 11, rot: 0.15 }], opts);
      if (!mill) {
        add(new THREE.CylinderGeometry(1.7, 2.4, 9, 8), stone, -32, 4.5, 30, true);
        add(new THREE.ConeGeometry(2.4, 2.6, 8), dark, -32, 10.2, 30, true);
        const hub = new THREE.Group(); hub.position.set(-32, 9.2, 31.6);
        for (let i = 0; i < 4; i++) {
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7.4, 0.22), dark);
          blade.position.y = 3.5; blade.rotation.z = i * Math.PI / 2;
          blade.position.applyAxisAngle(new THREE.Vector3(0, 0, 1), i * Math.PI / 2);
          hub.add(blade);
        }
        group.add(hub);
      } else {
        placeAsset(root, 'fence', [
          { x: -38.4, z: 25.4, h: 1.0, rot: 0.1 }, { x: -25.6, z: 25.4, h: 1.0, rot: -0.1 },
          { x: -38.4, z: 34.2, h: 1.0, rot: 0.1 }, { x: -25.6, z: 34.2, h: 1.0, rot: -0.1 },
        ], { outline: false });
        placeAsset(root, 'cart', [{ x: -26.6, z: 29.5, h: 1.15, rot: 1.2 }], { outline: false });
      }
      colliders.push({ x: -32, z: 30, r: 3.3 });
    } else if (m.id === 'forge') {
      // lava fountains and iron girders around a working mine
      const lava = new THREE.MeshStandardMaterial({ color: 0xff5a12, emissive: 0xff3a00, emissiveIntensity: 1.5, roughness: 0.4 });
      for (const [x, z] of [[-26, 22], [30, -18], [18, 34], [-18, -30]]) {
        add(new THREE.CylinderGeometry(2.2, 2.8, 0.6, 8), dark, x, 0.3, z, true);
        add(new THREE.ConeGeometry(1.5, 3.2, 6), lava, x, 1.9, z, false);
        colliders.push({ x, z, r: 2.6 });
      }
      for (const [x, z] of [[-38, 8], [40, 10], [8, -40]]) {
        const girder = add(new THREE.BoxGeometry(0.6, 12, 0.6), dark, x, 6, z, true);
        girder.rotation.z = 0.12;
      }
      // The authored mine entrance faces local +z, toward the camera.
      if (!placeAsset(root, 'mine', [{ x: 34, z: 44, h: 7.6, rot: 0.08 }], opts)) {
        const rock = add(new THREE.DodecahedronGeometry(3.3, 0), stone, 34, 2, 44, true);
        rock.scale.y = 1.25;
      }
      colliders.push({ x: 34, z: 44, r: 3.3 });
      placeAsset(root, 'cart', [{ x: 30.6, z: 50.2, h: 1.25, rot: 1.35 }], { outline: false });
      placeAsset(root, 'bonfire', [
        { x: 10, z: 14, h: 0.9 }, { x: -14, z: -12, h: 0.9 }
      ], { outline: false });
    } else if (m.id === 'desert') {
      // lost temple and wayside shrine, plus the original obelisks and dunes
      const gold = new THREE.MeshStandardMaterial({ color: 0xd8b26a, roughness: 0.8, flatShading: true });
      const obelisks = [[-24, 18, 8], [28, 26, 10], [-34, -22, 7], [20, -38, 9], [42, 4, 8]];
      const temple = placeAsset(root, 'temple', [{ x: -24, z: 18, h: 6.2, rot: 0.35 }], opts);
      const shrine = placeAsset(root, 'shrine', [{ x: 28, z: 26, h: 4.6, rot: -0.4 }], opts);
      for (const [x, z, h] of obelisks) {
        if ((x === -24 && z === 18 && temple) || (x === 28 && z === 26 && shrine)) {
          colliders.push({ x, z, r: 3.6 });
          continue;
        }
        add(new THREE.CylinderGeometry(0.5, 1.4, h, 4), gold, x, h / 2, z, true);
        add(new THREE.ConeGeometry(0.9, 1.6, 4), gold, x, h + 0.7, z, true);
        colliders.push({ x, z, r: 1.5 });
      }
      placeAsset(root, 'palm', [
        { x: -33, z: 13, h: 7.5, rot: 0.4 }, { x: -16, z: 12, h: 6.4, rot: 2.1 },
        { x: 35, z: 19, h: 7.0, rot: 1.2 }, { x: 22, z: 33, h: 6.3, rot: 3.4 }
      ], { tint: a.leaf, wash: a.washLeaf, shade: a.shadeLeaf, outline: true, outlineColor: a.outline });
      const dune = new THREE.MeshStandardMaterial({ color: 0xc9a86e, roughness: 1, flatShading: true });
      const duneSites = [[-24, 18], [28, 26], [-34, -22], [20, -38], [42, 4]];
      for (let i = 0; i < 12; i++) {
        const angle = rng() * TAU, r = 30 + rng() * 40;
        const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
        if (duneSites.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 14)) continue;
        const mound = add(new THREE.IcosahedronGeometry(1, 0), dune, x, -0.7, z, false);
        mound.scale.set(7 + rng() * 6, 1.4 + rng() * 1.2, 6 + rng() * 6);
      }
    } else if (m.id === 'stormwall') {
      // Harbour and clock tower; the sea wall wraps the playable edge.
      const tower = placeAsset(root, 'largeTower', [{ x: 26, z: -44, h: 18, rot: 0.15 }], opts);
      if (!tower) {
        add(new THREE.CylinderGeometry(2.4, 3, 18, 8), stone, 26, 9, -44, true);
        add(new THREE.ConeGeometry(3.2, 5, 8), dark, 26, 20, -44, true);
      }
      const clock = new THREE.Mesh(new THREE.CircleGeometry(1.5, 16),
        new THREE.MeshStandardMaterial({ color: 0xffe7a8, emissive: 0x886622, emissiveIntensity: 0.6 }));
      clock.position.set(26, 14.5, -40.9); group.add(clock);
      colliders.push({ x: 26, z: -44, r: 3.2 });
      // the pond doubles as Stormwall's harbour
      placeAsset(root, 'dock', [{ x: 33, z: -27, s: 0.3, rot: 0, y: 0.35 }], { outline: false });
      placeAsset(root, 'vikingBoat', [{ x: 41, z: -33, s: 0.6, rot: 0.9, y: 0.05 }], { outline: false });
      placeAsset(root, 'bellTower', [{ x: 16, z: 16, h: 9.5, rot: -0.35 }], opts);
    } else if (m.id === 'winterfell') {
      // crystal spires and a frozen arch
      const ice = new THREE.MeshPhysicalMaterial({ color: 0xbfe6f5, roughness: 0.18, metalness: 0.05,
        transparent: true, opacity: 0.86, clearcoat: 0.7 });
      const crystalSites = [[-28, 16, 7], [26, 30, 9], [-36, -30, 8], [16, -40, 6]];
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
        colliders.push({ x, z, r: 2.1 });
      }
      const frozen = new THREE.MeshStandardMaterial({ color: 0x7c9cb2, roughness: 0.5, metalness: 0.05 });
      for (const s of [-1, 1]) add(new THREE.BoxGeometry(1.8, 5, 1.8), frozen, s * 2.7, 2.5, 26, true);
      add(new THREE.BoxGeometry(7.6, 1.3, 1.9), frozen, 0, 5.6, 26, true);
      placeAsset(root, 'crystal3', [
        { x: -5.1, z: 24.7, h: 3.4, rot: 0.3 }, { x: 5.1, z: 24.7, h: 3.4, rot: -0.3 }
      ], { outline: true, outlineColor: a.outline, tint: 0xd8f0ff, wash: 0.25 });
      placeAsset(root, 'bonfire', [{ x: 9, z: 10, h: 0.9 }], { outline: false });
    } else if (m.id === 'castleville') {
      // cathedral spires, banners and an iron gate
      const spire = new THREE.MeshStandardMaterial({ color: 0x3a2e42, roughness: 0.7, flatShading: true });
      const spires = [[-30, 20, 11], [30, 22, 12], [-22, -34, 10], [24, -36, 11]];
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
        colliders.push({ x, z, r: 2.4 });
      }
      placeAsset(root, 'banner', [
        { x: -29.4, z: 22.2, h: 2.4, rot: 0.2 }, { x: 29.4, z: 24.2, h: 2.4, rot: -0.2 }
      ], { outline: false });
      const iron = new THREE.MeshStandardMaterial({ color: 0x1e1a22, roughness: 0.5, metalness: 0.5 });
      for (let i = -3; i <= 3; i++) {
        const bar = add(new THREE.BoxGeometry(0.22, 4.2, 0.22), iron, i * 0.9, 2.1, 16, true);
        bar.rotation.z = 0.02 * i;
      }
      add(new THREE.BoxGeometry(6.6, 0.35, 0.4), iron, 0, 4.3, 16, true);
      const gateTowers = placeAsset(root, 'watchtower', [
        { x: -6.1, z: 16.8, h: 6.4, rot: 0.1 }, { x: 6.1, z: 16.8, h: 6.4, rot: -0.1 }
      ], opts);
      /* Pyramid roofs turn the watchtower posts into gate towers. */
      for (const s of [-1, 1]) {
        if (!gateTowers) add(new THREE.BoxGeometry(2.8, 6.4, 2.8), stone, s * 6.1, 3.2, 16.8, true);
        const roof = add(new THREE.ConeGeometry(2.17, 1.92, 4), dark, s * 6.1, 7.21, 16.8, true);
        roof.rotation.y = Math.PI / 4;
      }
      colliders.push({ x: -6.1, z: 16.8, r: 1.5 }, { x: 6.1, z: 16.8, r: 1.5 });
      placeAsset(root, 'torch', [
        { x: -3.9, z: 15.6, h: 2.4, rot: 0.2 }, { x: 3.9, z: 15.6, h: 2.4, rot: -0.2 }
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
    const keys = kind === 'snow' ? ['pine'] : kind === 'sand' ? ['palm']
      : kind === 'ember' ? ['pine', 'tree3'] : ['tree1', 'tree2', 'tree3', 'tree4'];
    const limit = arenaR - (m.wallHeight ? 5 : 7);
    for (let i = 0; i < m.trees; i++) {
      const s = 0.72 + rng() * 0.93;
      const radius = 0.55 * s;
      let x = 0, z = 0, placed = false;
      for (let attempt = 0; attempt < 8; attempt++) {
        x = (rng() * 2 - 1) * limit; z = (rng() * 2 - 1) * limit;
        if (Math.hypot(x, z) > limit || roadClearance(m, x, z) < 2.1 ||
            Math.hypot(x - pond.x, z - pond.z) < pond.rx + 3) continue;
        if (!fits(colliders, x, z, radius, 13)) continue;
        placed = true; break;
      }
      if (!placed) continue;
      const key = keys[i % keys.length];
      const info = assetInfo(key);
      if (info) {
        const target = kind === 'snow' ? (4.6 + s * 2.2) : kind === 'ember' ? (2 + s * 1.8) : (3.7 + s * 2.3);
        const scale = Math.min(target / info.height, 24);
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
        if (roadClearance(m, x, z) < s + 0.4) continue;
        if (!fits(colliders, x, z, s, 14)) continue;
        const info = assetInfo(keys[i % keys.length]);
        if (info) {
          const h = 0.8 + s * 1.4;
          pushGroup(groups, keys[i % keys.length], {
            x, z, s: Math.min(h / info.height, 1.4), rot: rng() * TAU
          });
        } else {
          items.push({ x, y: 0.3, z, w: s, h: s, d: s, az: rng() * TAU, color });
        }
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
      placeAsset(root, 'wall', walls, opts);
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
    const banner = new THREE.Mesh(new THREE.BoxGeometry(1.3, 4.4, 0.3),
      new THREE.MeshStandardMaterial({ color: m.kind === 'ember' ? 0xff6a2a : 0xffd76a,
        emissive: m.kind === 'ember' ? 0x8a2200 : 0x553300, emissiveIntensity: 0.7 }));
    banner.position.set(0, 9.2, 5.1); keep.add(banner);
    keep.position.set(x, 0, z);
    root.add(keep);
    colliders.push({ x, z, r: 9.5 });
  }

  function addPool(root, x, z, rx, rz, color, glow) {
    const mat = new THREE.MeshStandardMaterial({
      color, roughness: 0.23, metalness: 0.36, emissive: glow, emissiveIntensity: 0.35
    });
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(rx + 0.5, 32), mat);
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
    const spacing = height * info.radius / info.height * 1.12;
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

  function addVillageLife(root, colliders, rng, m) {
    const a = art(m.id);
    const small = { outline: true, outlineColor: a.outline };
    const fire = { tint: null, outline: false };
    if (m.kind === 'grass' || m.kind === 'gothic') {
      scatterProps(root, colliders, rng, 'well', 1, 13, 19, 1.35, small);
      scatterProps(root, colliders, rng, 'market', 1, 13, 21, 1.85, small);
      scatterProps(root, colliders, rng, 'cart', 2, 14, 28, 1.1, small);
      scatterProps(root, colliders, rng, 'barrel', m.kind === 'gothic' ? 8 : 6, 13, 34, 0.68, small);
      scatterProps(root, colliders, rng, 'crate', m.kind === 'gothic' ? 8 : 6, 13, 34, 0.58, small);
      scatterProps(root, colliders, rng, 'fence', 8, 18, 44, 0.95, small);
      scatterProps(root, colliders, rng, 'bonfire', m.kind === 'gothic' ? 2 : 1, 14, 24, 0.8, fire);
      if (m.kind === 'gothic') scatterProps(root, colliders, rng, 'torch', 6, 12, 26, 2.2, fire);
    } else if (m.kind === 'city') {
      scatterProps(root, colliders, rng, 'market', 3, 12, 26, 1.9, small);
      scatterProps(root, colliders, rng, 'barrel', 10, 12, 36, 0.68, small);
      scatterProps(root, colliders, rng, 'crate', 10, 12, 36, 0.58, small);
      scatterProps(root, colliders, rng, 'cart', 3, 14, 30, 1.1, small);
      scatterProps(root, colliders, rng, 'bonfire', 1, 13, 22, 0.8, fire);
    } else if (m.kind === 'sand') {
      scatterProps(root, colliders, rng, 'market', 1, 13, 20, 1.8, small);
      scatterProps(root, colliders, rng, 'barrel', 4, 14, 34, 0.68, small);
      scatterProps(root, colliders, rng, 'crate', 4, 14, 34, 0.58, small);
      scatterProps(root, colliders, rng, 'cart', 2, 15, 32, 1.1, small);
    } else if (m.kind === 'snow') {
      scatterProps(root, colliders, rng, 'bonfire', 2, 13, 24, 0.85, fire);
      scatterProps(root, colliders, rng, 'barrel', 5, 13, 34, 0.68, small);
      scatterProps(root, colliders, rng, 'crate', 5, 13, 34, 0.58, small);
      scatterProps(root, colliders, rng, 'columnBroken', 5, 14, 42, 1.15, small);
      scatterProps(root, colliders, rng, 'torch', 4, 13, 26, 2.2, fire);
    } else if (m.kind === 'ember') {
      scatterProps(root, colliders, rng, 'crate', 10, 12, 36, 0.58, small);
      scatterProps(root, colliders, rng, 'barrel', 10, 12, 36, 0.68, small);
      scatterProps(root, colliders, rng, 'cart', 3, 14, 30, 1.1, small);
      scatterProps(root, colliders, rng, 'bonfire', 3, 13, 26, 0.85, fire);
      scatterProps(root, colliders, rng, 'torch', 5, 13, 28, 2.2, fire);
    }
  }

  /* Campfires marking the arena ring: warm points of light that make the
     court read as a built place from the default camera. Decoration only. */
  function addArenaLights(root, m) {
    const items = [];
    const count = m.kind === 'sand' || m.kind === 'city' ? 6 : 8;
    for (let i = 0; i < count; i++) {
      const angle = (i + 0.5) * TAU / count;
      items.push({
        x: Math.cos(angle) * 11.2, z: Math.sin(angle) * 11.2,
        h: 0.9 + (i % 3) * 0.08, rot: -angle + Math.PI,
      });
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
    mat.onBeforeCompile = shader => {
      shader.uniforms.uPlayer = player;
      shader.uniforms.uTime = clock;
      shader.vertexShader = 'uniform vec3 uPlayer;\nuniform float uTime;\n' + shader.vertexShader;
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
            + vec2(0.7, 0.35) * (0.23 + gust * 0.24);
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
    const spacing = m.grassSpacing;
    const tileSize = 24;
    const tints = [0xd2d0ae, 0xffffff, 0xb7c9b0];
    const canPlant = (x, z) => {
      const distance = Math.hypot(x, z);
      if (distance < 11.1 || distance > arenaR - 1 || roadClearance(m, x, z) < 0.65) return false;
      const pondX = (x - pond.x) / (pond.rx + 0.45);
      const pondZ = (z - pond.z) / (pond.rz + 0.45);
      if (pondX * pondX + pondZ * pondZ < 1) return false;
      return !colliders.some(c => (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + 0.2) ** 2);
    };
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
    for (const items of tiles.values()) {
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
      player.value.set(px, 0, pz);
    };
  }

  /* drifting snowfall that follows the player around the arena */
  function addSnow(root, m, rng) {
    if (m.kind !== 'snow') return () => {};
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
    for (const [offset, height, strength] of [[-5, 10, 0.33], [1, 15, 0.65], [7, 20, 0.88]]) {
      const radius = arenaR + offset;
      const material = new THREE.ShaderMaterial({
        uniforms: {
          uTime: clock,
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
          uniform float uTime, uStrength, uPhase, uWind;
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
            gl_FragColor = vec4(mix(uLow, uHigh, clamp(0.62 + billow * 0.28 + streak, 0.0, 1.0)), alpha);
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
    return time => { clock.value = time; };
  }

  function build(scene, id, arenaR, rng) {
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
    addKeep(root, colliders, -52, -48, m);
    addSignature(root, colliders, styleRng, m);
    addArenaLights(root, m);
    const pond = addPool(root, 46, -34, 17.5, 11, m.water,
      m.kind === 'ember' ? 0xff3a00 : m.kind === 'snow' ? 0x224a66 : 0x06222a);
    colliders.push({ x: pond.x, z: pond.z, r: Math.max(pond.rx, pond.rz) - 1.3 });
    addBuildings(root, colliders, styleRng, m, arenaR, pond);
    addTrees(root, colliders, styleRng, m, arenaR, pond);
    addMountains(root, styleRng, m.peak, m);
    addRocks(root, colliders, styleRng, m.kind === 'ember' ? 0x2e2320 : m.wall, m);
    // Reserve decorative footprints separately so they don't change combat pathing.
    const dressing = colliders.slice();
    addVillageLife(root, dressing, styleRng, m);
    addGroundCover(root, dressing, styleRng, m);
    if (m.wallHeight) addBoundaryWall(root, m, arenaR);
    if (window.Toon) window.Toon.applyToObject(root);
    const updateArt = window.WorldArt?.install(root, m, mulberry32Like(styleRng), ground, root.getObjectByName('lake'));
    const millSails = root.getObjectByName('mill-sails');
    // Custom GPU effects must keep their own materials through map assembly.
    const updateGrass = addGrass(root, m, styleRng, arenaR, dressing, pond);
    const updateSnow = addSnow(root, m, styleRng);
    const updateStorm = m.edgeWeather ? addBoundaryStorm(root, m, arenaR) : null;

    scene.add(root);
    return { id: m.id, name: m.name, root, colliders, pond, palette: m,
      update: (time, px, pz) => {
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
