'use strict';
/* ============================================================
   DragonFactory — procedural 3D dragons (hand-built, no assets)
   Anatomical loft body, jointed wings with membrane, horned head,
   scuted belly, clawed legs and an articulated spiked tail.
   Faces +Z. Root sits on the ground.
   ============================================================ */
window.DragonFactory = (() => {
  const TAU = Math.PI * 2;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  /* ---------- procedural textures ---------- */
  function makeScaleTextures() {
    const S = 512, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, S, S);
    const sw = 42, sh = 33;
    for (let row = -1; row < S / sh + 1; row++) {
      const off = (row & 1) ? sw / 2 : 0;
      for (let i = -1; i < S / sw + 1; i++) {
        const x = i * sw + off, y = row * sh;
        const grd = g.createRadialGradient(x + sw * 0.5, y + sh * 0.32, 2, x + sw * 0.5, y + sh * 0.5, sw * 0.62);
        grd.addColorStop(0, '#c8c8c8');
        grd.addColorStop(0.5, '#a4a4a4');
        grd.addColorStop(1, '#6a6a6a');
        g.fillStyle = grd;
        g.beginPath();
        g.moveTo(x + 2, y + 2);
        g.quadraticCurveTo(x + sw * 0.5, y - 3, x + sw - 2, y + 2);
        g.quadraticCurveTo(x + sw * 0.86, y + sh * 0.7, x + sw * 0.5, y + sh - 2);
        g.quadraticCurveTo(x + sw * 0.14, y + sh * 0.7, x + 2, y + 2);
        g.closePath(); g.fill();
        g.strokeStyle = 'rgba(18,18,18,0.24)'; g.lineWidth = 1.2; g.stroke();
      }
    }
    for (let i = 0; i < 900; i++) {
      g.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.05) + ')';
      g.fillRect(Math.random() * S, Math.random() * S, 2, 2);
    }
    function make(srgb) {
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(2.8, 3.2); t.anisotropy = 4;
      if (srgb) t.encoding = THREE.sRGBEncoding;
      return t;
    }
    return { albedo: make(true), bump: make(false), canvas: c };
  }

  /* turn a grayscale height canvas into a tangent-space normal map */
  function normalFromCanvas(c, strength, repeatX, repeatY) {
    const W = c.width, H = c.height;
    const src = c.getContext('2d').getImageData(0, 0, W, H).data;
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const ctx = out.getContext('2d'), img = ctx.createImageData(W, H);
    const height = (x, y) => src[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const dx = (height(x + 1, y) - height(x - 1, y)) * strength;
        const dy = (height(x, y + 1) - height(x, y - 1)) * strength;
        const len = Math.sqrt(dx * dx + dy * dy + 1);
        const i = (y * W + x) * 4;
        img.data[i]     = (-dx / len * 0.5 + 0.5) * 255;
        img.data[i + 1] = (-dy / len * 0.5 + 0.5) * 255;
        img.data[i + 2] = (1 / len * 0.5 + 0.5) * 255;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(out);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY); t.anisotropy = 4;
    return t;
  }

  function makeBellyTexture() {
    const W = 256, H = 256, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#dedede'; g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 16) {
      const grd = g.createLinearGradient(0, y, 0, y + 16);
      grd.addColorStop(0, '#b8b8b8');
      grd.addColorStop(0.5, '#f2f2f2');
      grd.addColorStop(1, '#8a8a8a');
      g.fillStyle = grd; g.fillRect(0, y + 1, W, 14);
      g.fillStyle = 'rgba(40,30,20,0.5)'; g.fillRect(0, y + 15, W, 2);
    }
    g.fillStyle = 'rgba(35,25,15,0.24)';
    for (let x = 26; x < W; x += 52) g.fillRect(x, 0, 2, H);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1.6, 3.4); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return { map: t, canvas: c };
  }

  /* mottled leather with faint veins for the wing membranes */
  function makeWingTexture() {
    const S = 512, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 900; i++) {
      const r = 3 + Math.random() * 34;
      g.fillStyle = 'rgba(60,30,25,' + (0.015 + Math.random() * 0.05) + ')';
      g.beginPath(); g.ellipse(Math.random() * S, Math.random() * S, r, r * (0.4 + Math.random() * 0.6), Math.random() * TAU, 0, TAU); g.fill();
    }
    g.strokeStyle = 'rgba(30,10,12,0.22)'; g.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      g.lineWidth = 0.7 + Math.random() * 1.4;
      const v = (i + 0.5) / 9 * S;
      g.beginPath(); g.moveTo(S * 0.28, S * 0.68);
      g.quadraticCurveTo(S * 0.62, v + (Math.random() - 0.5) * S * 0.14, S, v);
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return t;
  }

  function makeMagmaTexture(ice) {
    const S = 512, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    function crack(x, y, a, len, w) {
      g.strokeStyle = ice ? '#7fd8ff' : '#ff7a12';
      g.shadowColor = ice ? '#c9f4ff' : '#ffb300'; g.shadowBlur = 14;
      g.lineWidth = w; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y);
      let cx = x, cy = y;
      const steps = Math.max(3, Math.floor(len / 16));
      for (let i = 0; i < steps; i++) {
        a += (Math.random() - 0.5) * 0.8;
        cx += Math.cos(a) * 16; cy += Math.sin(a) * 16;
        g.lineTo(cx, cy);
        if (Math.random() < 0.22 && w > 2.4) crack(cx, cy, a + (Math.random() - 0.5) * 1.6, len * 0.32, w * 0.45);
      }
      g.stroke();
      g.shadowBlur = 7; g.lineWidth = Math.max(1, w * 0.34);
      g.strokeStyle = ice ? '#ffffff' : '#ffe38a'; g.stroke();
      g.shadowBlur = 0;
    }
    for (let i = 0; i < 13; i++) crack(Math.random() * S, Math.random() * S, Math.random() * TAU, 110 + Math.random() * 150, 2.2 + Math.random() * 2.4);
    for (let i = 0; i < 40; i++) {
      const r = 1.2 + Math.random() * 2.6;
      const grd = g.createRadialGradient(0, 0, 0, 0, 0, r * 3);
      grd.addColorStop(0, ice ? 'rgba(220,250,255,0.9)' : 'rgba(255,220,120,0.9)');
      grd.addColorStop(0.45, ice ? 'rgba(120,200,255,0.55)' : 'rgba(255,120,20,0.55)');
      grd.addColorStop(1, ice ? 'rgba(80,160,255,0)' : 'rgba(255,70,0,0)');
      g.save(); g.translate(Math.random() * S, Math.random() * S);
      g.fillStyle = grd; g.beginPath(); g.arc(0, 0, r * 3, 0, TAU); g.fill(); g.restore();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2.6);
    return t;
  }

  /* ---------- baked geometry helpers ---------- */
  function linkGeo(a, b, r1, r2, seg) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dir.clone().normalize());
    const g = new THREE.CylinderGeometry(r2, r1, len, seg || 8, 1, false);
    g.applyMatrix4(new THREE.Matrix4().compose(a.clone().addScaledVector(dir, 0.5), q, V3(1, 1, 1)));
    return g;
  }
  function coneGeo(a, b, r, seg) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dir.clone().normalize());
    const g = new THREE.ConeGeometry(r, len, seg || 6, 1, false);
    g.applyMatrix4(new THREE.Matrix4().compose(a.clone().addScaledVector(dir, 0.5), q, V3(1, 1, 1)));
    return g;
  }
  function sphereGeo(p, rx, ry, rz, seg) {
    const g = new THREE.SphereGeometry(1, seg || 10, Math.max(5, Math.round((seg || 10) * 0.75)));
    g.scale(rx, ry, rz); g.translate(p.x, p.y, p.z);
    return g;
  }
  function boxGeo(p, w, h, d, rx, ry, rz) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)));
    g.translate(p.x, p.y, p.z);
    return g;
  }

  /* loft along Z: sections = [{z,y,rx,ry}] (ordered front→back or back→front) */
  function loftGeo(sections, radial) {
    const pos = [], uv = [], idx = [];
    radial = radial || 24;
    for (let s = 0; s < sections.length; s++) {
      const sec = sections[s];
      for (let i = 0; i <= radial; i++) {
        const t = i / radial, a = t * TAU;
        const sy = Math.sin(a), cy = Math.cos(a);
        const belly = cy < 0;
        const x = sy * sec.rx * (belly ? 1.04 : 0.97);
        const y = sec.y + cy * sec.ry * (belly ? 0.99 : 0.92);
        pos.push(x, y, sec.z);
        uv.push(t, s / (sections.length - 1));
      }
    }
    for (let s = 0; s < sections.length - 1; s++) {
      for (let i = 0; i < radial; i++) {
        const a = s * (radial + 1) + i, b = a + radial + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  /* belly plate ribbon that hugs the underside of the loft */
  function bellyGeo(sections, radial) {
    radial = radial || 7;
    const pos = [], uv = [], idx = [];
    for (let s = 0; s < sections.length; s++) {
      const sec = sections[s];
      for (let i = 0; i <= radial; i++) {
        const f = (i / radial) * 2 - 1;           // -1..1 across the belly
        const a = Math.PI + f * 0.62;            // around the bottom of the ring
        const x = Math.sin(a) * sec.rx * 1.055;
        const y = sec.y + Math.cos(a) * sec.ry * 1.01;
        pos.push(x, y + 0.015, sec.z);
        uv.push(i / radial, s / (sections.length - 1));
      }
    }
    for (let s = 0; s < sections.length - 1; s++) {
      for (let i = 0; i < radial; i++) {
        const a = s * (radial + 1) + i, b = a + radial + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  /* wing membrane: fan from wrist to finger tips, scalloped trailing edge */
  function membraneGeo(wrist, tips, anchor) {
    const pos = [], uv = [], col = [];
    const pts = tips.concat([anchor]);
    function shade(p) {
      const k = Math.min(1, p.distanceTo(wrist) / 6.6);
      const s = 0.72 - k * 0.30;
      return [s, s * 0.93, s * 0.88];
    }
    function tri(a, b, c) {
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      for (const p of [a, b, c]) {
        uv.push(Math.min(1, Math.abs(p.x) / 7.8), Math.max(0, Math.min(1, (p.z + 2.6) / 3.8)));
        const s = shade(p);
        col.push(s[0], s[1], s[2]);
      }
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const A = pts[i], B = pts[i + 1];
      const m1 = A.clone().lerp(B, 0.34); m1.lerp(wrist, 0.19); m1.y -= 0.16;
      const m2 = A.clone().lerp(B, 0.68); m2.lerp(wrist, 0.17); m2.y -= 0.22;
      tri(wrist, A, m1);
      tri(wrist, m1, m2);
      tri(wrist, m2, B);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }

  /* ---------- geometry bags → one mesh per material ---------- */
  function makeBag() {
    const items = [];
    return {
      add(mat, geo) { items.push([mat, geo]); },
      flush(parent) {
        const by = new Map();
        for (const [mat, geo] of items) {
          if (!by.has(mat)) by.set(mat, []);
          by.get(mat).push(geo);
        }
        for (const [mat, geos] of by) {
          const flat = geos.map(g => {
            if (g.index) { const n = g.toNonIndexed(); g.dispose(); return n; }
            return g;
          });
          for (const g of flat) {
            if (!g.getAttribute('uv')) {
              const n = g.getAttribute('position').count;
              g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
            }
          }
          const merged = THREE.BufferGeometryUtils.mergeBufferGeometries(flat, false);
          flat.forEach(g => g.dispose());
          if (!merged) continue;
          const mesh = new THREE.Mesh(merged, mat);
          mesh.castShadow = true; mesh.receiveShadow = true;
          parent.add(mesh);
        }
        items.length = 0;
      }
    };
  }

  /* ============================================================
     BODY PROFILE  (z: tail → neck)
     ============================================================ */
  const BODY = [
    { z: 3.05, y: 3.10, rx: 0.34, ry: 0.38 },  // neck top / head join
    { z: 2.70, y: 2.98, rx: 0.40, ry: 0.44 },
    { z: 2.30, y: 2.80, rx: 0.48, ry: 0.52 },
    { z: 1.85, y: 2.58, rx: 0.58, ry: 0.60 },
    { z: 1.35, y: 2.32, rx: 0.72, ry: 0.70 },
    { z: 0.80, y: 2.10, rx: 0.88, ry: 0.80 },
    { z: 0.25, y: 1.96, rx: 0.99, ry: 0.89 },
    { z: -0.40, y: 1.87, rx: 1.02, ry: 0.91 },
    { z: -1.05, y: 1.82, rx: 0.96, ry: 0.86 },
    { z: -1.70, y: 1.76, rx: 0.84, ry: 0.78 },
    { z: -2.30, y: 1.66, rx: 0.67, ry: 0.64 },
    { z: -2.62, y: 1.60, rx: 0.54, ry: 0.53 }
  ];
  const HEAD_SECTIONS = [
    { z: -0.58, y: 0.02, rx: 0.26, ry: 0.28 },
    { z: -0.30, y: 0.08, rx: 0.40, ry: 0.39 },
    { z: 0.02, y: 0.10, rx: 0.46, ry: 0.43 },
    { z: 0.30, y: 0.04, rx: 0.42, ry: 0.37 },
    { z: 0.55, y: -0.01, rx: 0.31, ry: 0.26 },
    { z: 0.90, y: -0.05, rx: 0.25, ry: 0.20 },
    { z: 1.24, y: -0.09, rx: 0.18, ry: 0.15 },
    { z: 1.48, y: -0.12, rx: 0.11, ry: 0.10 }
  ];
  const JAW_SECTIONS = [
    { z: -0.08, y: 0.00, rx: 0.30, ry: 0.16 },
    { z: 0.28, y: -0.02, rx: 0.27, ry: 0.14 },
    { z: 0.66, y: -0.04, rx: 0.21, ry: 0.12 },
    { z: 1.00, y: -0.06, rx: 0.15, ry: 0.10 },
    { z: 1.22, y: -0.07, rx: 0.09, ry: 0.07 }
  ];

  function bodyTop(z) {
    for (let i = 0; i < BODY.length - 1; i++) {
      const a = BODY[i], b = BODY[i + 1];
      if (z <= a.z && z >= b.z) {
        const t = (a.z - z) / (a.z - b.z);
        const y = a.y + (b.y - a.y) * t;
        const ry = a.ry + (b.ry - a.ry) * t;
        return y + ry * 0.9;
      }
    }
    return 2.1;
  }

  /* ============================================================
     BUILD
     ============================================================ */
  function create(kind) {
    const isWyrm = kind === 'wyrm', isIce = kind === 'ice';
    const group = new THREE.Group();

    const bodyCol = isIce ? 0x8ec4da : isWyrm ? 0x1d0a16 : 0x5f2317;
    const bellyCol = isIce ? 0xe4f3fa : isWyrm ? 0x4a2032 : 0xc79b66;
    const darkCol = isIce ? 0x2b5268 : isWyrm ? 0x0a0408 : 0x24100a;
    const wingCol = isIce ? 0x6a9fbe : isWyrm ? 0x3c0e2c : 0x4a140c;
    const hornCol = isIce ? 0xeaf8ff : isWyrm ? 0xd7c2e6 : 0xd8c7a2;

    const scale = makeScaleTextures();
    const scaleNormal = normalFromCanvas(scale.canvas, 2.2, 2.8, 3.2);
    const bellyTex = makeBellyTexture();
    const bellyNormal = normalFromCanvas(bellyTex.canvas, 1.6, 1.6, 3.4);
    const wingTex = makeWingTexture();
    const magmaTex = isWyrm ? makeMagmaTexture(false) : isIce ? makeMagmaTexture(true) : null;

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: bodyCol, roughness: 0.76, metalness: 0.07,
      map: scale.albedo, normalMap: scaleNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: scale.bump,
      clearcoat: 0.20, clearcoatRoughness: 0.62,
      emissiveMap: magmaTex || null,
      emissive: isWyrm ? 0xff6a18 : isIce ? 0x66c8ff : 0x000000,
      emissiveIntensity: isWyrm ? 1.1 : isIce ? 0.75 : 0,
      envMapIntensity: 0.85
    });
    const plateMat = new THREE.MeshPhysicalMaterial({
      color: isIce ? 0x5a8ba3 : isWyrm ? 0x120510 : 0x361209, roughness: 0.86, metalness: 0.02,
      normalMap: scaleNormal, normalScale: new THREE.Vector2(0.35, 0.35),
      clearcoat: 0.05, clearcoatRoughness: 0.8, envMapIntensity: 0.35
    });
    const bellyMat = new THREE.MeshPhysicalMaterial({
      color: bellyCol, roughness: 0.68, metalness: 0.03,
      map: bellyTex.map, normalMap: bellyNormal,
      normalScale: new THREE.Vector2(0.6, 0.6),
      clearcoat: 0.12, clearcoatRoughness: 0.75,
      envMapIntensity: 0.7
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: darkCol, roughness: 0.68, metalness: 0.1, envMapIntensity: 0.9 });
    const hornMat = new THREE.MeshStandardMaterial({ color: hornCol, roughness: 0.4, metalness: 0.06, envMapIntensity: 1.0 });
    const talonMat = new THREE.MeshStandardMaterial({ color: 0x15100c, roughness: 0.48, metalness: 0.18 });
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xf1e5c8, roughness: 0.35, metalness: 0.02 });
    const mouthMat = new THREE.MeshStandardMaterial({ color: 0x140303, roughness: 0.95 });
    const tongueMat = new THREE.MeshStandardMaterial({ color: isIce ? 0xa8d4e8 : isWyrm ? 0x8a2a4a : 0x9c4c52, roughness: 0.6 });
    const wingMat = new THREE.MeshStandardMaterial({
      color: wingCol, roughness: 0.88, metalness: 0.0,
      map: wingTex, side: THREE.DoubleSide, vertexColors: true,
      emissive: isWyrm ? 0x4a0a1e : isIce ? 0x1a4a66 : 0x1f0603,
      emissiveIntensity: isWyrm ? 0.85 : isIce ? 0.5 : 0.45,
      envMapIntensity: 0.45
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: isIce ? 0x7fe4ff : isWyrm ? 0xe21f78 : 0xd98712 });
    eyeMat.toneMapped = false;
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x080302 });
    pupilMat.toneMapped = false;
    const glowMat = new THREE.MeshBasicMaterial({
      color: isIce ? 0x9cecff : isWyrm ? 0xff3d9a : 0xffa32a,
      transparent: true, opacity: 0.28,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
    });

    const parts = { wingPivots: [], tailPivots: [], head: null, jaw: null, chest: null,
      glowMat: glowMat, bodyMat: bodyMat };

    /* ---- torso ---- */
    const bodyBag = makeBag();
    bodyBag.add(bodyMat, loftGeo(BODY, 26));
    bodyBag.add(bellyMat, bellyGeo(BODY.slice(0, 10), 8));

    /* dorsal blades along the spine — alternating tall and short */
    let spineIdx = 0;
    for (let z = 2.88; z > -2.45; z -= 0.33) {
      const top = bodyTop(z);
      const base = 0.16 + 0.20 * Math.max(0, 1 - Math.abs(z + 0.3) / 3.2);
      const h = base * (spineIdx++ % 2 ? 0.65 : 1.25);
      bodyBag.add(darkMat, coneGeo(V3(0, top - 0.05, z), V3(0, top + h, z - h * 0.55), 0.05 + h * 0.16, 5));
    }
    // overlapping flank scutes follow the body taper
    for (let i = 1; i < BODY.length - 1; i += 2) {
      const sec = BODY[i];
      for (const s of [-1, 1]) {
        bodyBag.add(plateMat, sphereGeo(V3(s * sec.rx * 0.94, sec.y - 0.04, sec.z), 0.06, 0.14, 0.17, 8));
      }
    }
    // neck frill and shoulder / hip osteoderms
    for (const z of [2.25, 2.55, 2.85]) {
      const top = bodyTop(z);
      for (const s of [-1, 1]) {
        bodyBag.add(darkMat, coneGeo(V3(s * 0.30, top - 0.18, z), V3(s * 0.66, top - 0.02, z - 0.34), 0.055, 4));
      }
    }
    for (const s of [-1, 1]) {
      bodyBag.add(bodyMat, sphereGeo(V3(s * 1.00, 1.62, -1.82), 0.26, 0.36, 0.46, 8));
      bodyBag.add(bodyMat, sphereGeo(V3(s * 0.78, 2.58, 0.58), 0.24, 0.16, 0.32, 8));
    }

    /* ---- legs ---- */
    function footClaws(x, y, z, spread, forward) {
      for (const t of [-1, 0, 1]) {
        const bx = x + t * spread;
        const toeEnd = V3(bx + t * 0.035, y - 0.02, z + forward * 0.30);
        bodyBag.add(bodyMat, linkGeo(V3(bx, y + 0.02, z), toeEnd, 0.062, 0.045, 6));
        bodyBag.add(talonMat, coneGeo(toeEnd, V3(bx + t * 0.02, 0.015, z + forward * 0.46), 0.045, 5));
      }
    }
    function leg(side, hip, knee, ankle, foot, r1, r2, r3, fwd) {
      bodyBag.add(bodyMat, linkGeo(hip, knee, r1, r2, 9));
      bodyBag.add(bodyMat, sphereGeo(knee, r2 * 1.05, r2 * 1.05, r2 * 1.1, 9));
      bodyBag.add(bodyMat, linkGeo(knee, ankle, r2, r3, 9));
      bodyBag.add(bodyMat, sphereGeo(ankle, r3 * 1.12, r3 * 1.05, r3 * 1.1, 8));
      bodyBag.add(darkMat, sphereGeo(foot, 0.23, 0.12, 0.30, 8));
      footClaws(foot.x, foot.y + 0.02, foot.z + fwd * 0.05, 0.15, fwd);
    }
    for (const s of [-1, 1]) {
      leg(s, V3(s * 0.76, 1.62, 0.62), V3(s * 1.10, 1.02, 0.80), V3(s * 1.05, 0.45, 0.98), V3(s * 1.03, 0.15, 1.10), 0.27, 0.20, 0.155, 1);
      bodyBag.add(bodyMat, sphereGeo(V3(s * 0.88, 1.48, -1.72), 0.38, 0.48, 0.55, 11));
      leg(s, V3(s * 0.92, 1.48, -1.72), V3(s * 1.24, 0.98, -1.46), V3(s * 1.14, 0.44, -1.74), V3(s * 1.11, 0.14, -1.56), 0.34, 0.22, 0.165, 1);
    }
    bodyBag.flush(group);

    /* ---- head ---- */
    const head = new THREE.Group();
    head.position.set(0, 3.28, 3.02);
    head.rotation.x = -0.04;
    head.scale.setScalar(1.28);
    const headBag = makeBag();
    headBag.add(bodyMat, loftGeo(HEAD_SECTIONS, 20));

    // mouth cavity + tongue
    headBag.add(mouthMat, boxGeo(V3(0, -0.10, 0.78), 0.36, 0.10, 1.05));
    headBag.add(tongueMat, boxGeo(V3(0, -0.145, 0.80), 0.22, 0.035, 0.88));
    // nostrils
    for (const s of [-1, 1]) headBag.add(darkMat, sphereGeo(V3(s * 0.075, 0.015, 1.44), 0.032, 0.026, 0.04, 6));
    // brow ridges
    for (const s of [-1, 1]) {
      headBag.add(bodyMat, linkGeo(V3(s * 0.12, 0.235, 0.02), V3(s * 0.40, 0.30, 0.12), 0.115, 0.055, 6));
      headBag.add(darkMat, sphereGeo(V3(s * 0.40, 0.13, 0.235), 0.10, 0.105, 0.105, 8));
    }
    // eyes with a soft additive halo
    for (const s of [-1, 1]) {
      headBag.add(glowMat, sphereGeo(V3(s * 0.462, 0.11, 0.255), 0.155, 0.15, 0.155, 10));
      headBag.add(eyeMat, sphereGeo(V3(s * 0.462, 0.11, 0.255), 0.088, 0.085, 0.095, 12));
      headBag.add(pupilMat, sphereGeo(V3(s * 0.545, 0.11, 0.262), 0.020, 0.055, 0.031, 6));
    }
    // main horns
    for (const s of [-1, 1]) {
      headBag.add(hornMat, linkGeo(V3(s * 0.23, 0.38, -0.30), V3(s * 0.46, 0.64, -0.68), 0.115, 0.068, 7));
      headBag.add(hornMat, sphereGeo(V3(s * 0.46, 0.64, -0.68), 0.068, 0.068, 0.068, 7));
      headBag.add(hornMat, coneGeo(V3(s * 0.46, 0.64, -0.68), V3(s * 0.56, 0.55, -1.14), 0.068, 6));
      // secondary horns / cheek spikes
      headBag.add(hornMat, linkGeo(V3(s * 0.34, 0.06, -0.22), V3(s * 0.60, 0.10, -0.62), 0.055, 0.026, 6));
      headBag.add(hornMat, coneGeo(V3(s * 0.30, -0.04, -0.06), V3(s * 0.52, -0.07, -0.40), 0.048, 5));
      // cheek armour plates
      headBag.add(plateMat, sphereGeo(V3(s * 0.33, -0.01, 0.05), 0.055, 0.12, 0.17, 8));
      headBag.add(plateMat, sphereGeo(V3(s * 0.28, 0.02, 0.40), 0.045, 0.09, 0.13, 8));
    }
    // crest plates
    for (let i = 0; i < 5; i++) {
      const z = -0.42 + i * 0.13;
      headBag.add(hornMat, coneGeo(V3(0, 0.36, z), V3(0, 0.56 + i * 0.018, z - 0.16), 0.05, 5));
    }
    // upper teeth
    const upperTeeth = [[0.20, 0.55, 0.085], [0.185, 0.82, 0.08], [0.155, 1.06, 0.07], [0.11, 1.28, 0.06]];
    for (const s of [-1, 1]) {
      for (const [x, z, len] of upperTeeth) {
        headBag.add(toothMat, coneGeo(V3(s * x, -0.12, z), V3(s * x, -0.12 - len, z + 0.02), 0.032, 5));
      }
    }
    headBag.flush(head);
    group.add(head);
    parts.head = head;

    /* jaw */
    const jaw = new THREE.Group();
    jaw.position.set(0, -0.17, 0.24);
    jaw.rotation.x = 0.075;
    const jawBag = makeBag();
    jawBag.add(bodyMat, loftGeo(JAW_SECTIONS, 14));
    const lowerTeeth = [[0.175, 0.34, 0.07], [0.145, 0.62, 0.06], [0.10, 0.86, 0.05]];
    for (const s of [-1, 1]) {
      for (const [x, z, len] of lowerTeeth) {
        jawBag.add(toothMat, coneGeo(V3(s * x, 0.07, z), V3(s * x, 0.07 + len, z - 0.01), 0.026, 5));
      }
    }
    jawBag.flush(jaw);
    head.add(jaw);
    parts.jaw = jaw;

    /* ---- wings ---- */
    function buildWing(side) {
      const s = side;
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.70, 2.58, 0.56);
      pivot.userData.side = s;
      const bag = makeBag();
      const wrist = V3(s * 3.0, 0.95, 0.10);
      const elbow = V3(s * 1.55, 0.66, -0.12);

      bag.add(bodyMat, sphereGeo(V3(0, 0, 0), 0.24, 0.26, 0.28, 9));
      bag.add(bodyMat, linkGeo(V3(0, 0, 0), elbow, 0.18, 0.135, 8));
      bag.add(bodyMat, sphereGeo(elbow, 0.15, 0.15, 0.15, 8));
      bag.add(bodyMat, linkGeo(elbow, wrist, 0.13, 0.09, 8));
      bag.add(darkMat, sphereGeo(wrist, 0.115, 0.115, 0.115, 8));
      // thumb claw
      bag.add(hornMat, coneGeo(wrist, V3(s * 3.30, 1.12, 0.44), 0.06, 5));

      const tips = [
        V3(s * 7.00, 1.30, 0.78),
        V3(s * 7.25, 0.66, -0.34),
        V3(s * 6.50, 0.02, -1.52),
        V3(s * 4.60, -0.38, -2.36)
      ];
      for (const tip of tips) {
        bag.add(darkMat, linkGeo(wrist, tip, 0.062, 0.018, 5));
      }
      const folds = [
        V3(s * 5.60, 0.92, -0.32),
        V3(s * 4.85, 0.22, -1.25),
        V3(s * 3.00, -0.30, -2.06)
      ];
      for (const fold of folds) {
        bag.add(darkMat, linkGeo(wrist, fold, 0.030, 0.012, 5));
      }
      // fine branching veins across the membrane
      for (let i = 0; i < folds.length; i++) {
        const from = folds[i], to = tips[i + 1] || tips[3];
        const mid = from.clone().lerp(to, 0.55); mid.y -= 0.08;
        bag.add(darkMat, linkGeo(from, mid, 0.014, 0.006, 4));
      }
      const anchor = V3(s * 1.15, -0.95, -1.78);
      // inner leading panel: closes the gap between the arm and the first finger
      bag.add(wingMat, membraneGeo(wrist, [V3(0, 0, 0)], tips[0]));
      bag.add(wingMat, membraneGeo(wrist, tips, anchor));
      bag.flush(pivot);
      group.add(pivot);
      parts.wingPivots.push(pivot);
    }
    buildWing(-1);
    buildWing(1);

    /* ---- tail (nested pivots for a travelling wave) ---- */
    const tailLens = [0.92, 0.88, 0.84, 0.80, 0.76, 0.72, 0.68, 0.64];
    const tailRads = [0.50, 0.45, 0.39, 0.33, 0.27, 0.21, 0.15, 0.09];
    for (let i = 0; i < tailLens.length; i++) {
      const pivot = new THREE.Group();
      if (i === 0) pivot.position.set(0, 1.58, -2.42);
      else pivot.position.set(0, 0, -tailLens[i - 1]);
      pivot.rotation.x = 0.025;
      const bag = makeBag();
      const r0 = tailRads[i];
      const r1 = i === tailLens.length - 1 ? 0.035 : tailRads[i + 1] * 1.12;
      const len = tailLens[i];
      bag.add(bodyMat, linkGeo(V3(0, 0, 0.06), V3(0, -0.015, -len), r0, r1, 10));
      bag.add(bodyMat, sphereGeo(V3(0, 0, 0), r0 * 1.02, r0 * 1.02, r0 * 1.02, 9));
      if (i < 6) bag.add(darkMat, coneGeo(V3(0, r0 * 0.72, -len * 0.45), V3(0, r0 * 0.72 + 0.14, -len * 0.72), 0.045, 4));
      if (i >= 2 && i <= 6) {
        for (const s of [-1, 1]) {
          bag.add(darkMat, coneGeo(V3(s * r0 * 0.72, 0, -len * 0.48), V3(s * (r0 + 0.16), 0.02, -len * 0.74), 0.035, 4));
        }
      }
      bag.flush(pivot);
      (i === 0 ? group : parts.tailPivots[i - 1]).add(pivot);
      parts.tailPivots.push(pivot);
    }
    // spade fin at the tail tip
    const spade = new THREE.Mesh(
      new THREE.BufferGeometry(),
      darkMat
    );
    {
      const p = [], idx = [];
      const w = 0.30, l = 0.92, th = 0.03;
      for (const s of [-1, 1]) {
        const base = p.length / 3;
        p.push(0, 0, 0, s * th, w, -l * 0.42, s * th, 0, -l, s * th, -w, -l * 0.42);
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
      spade.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      spade.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2));
      spade.geometry.setIndex(idx);
      spade.geometry.computeVertexNormals();
      spade.castShadow = true;
      spade.position.set(0, 0, -tailLens[tailLens.length - 1]);
      parts.tailPivots[parts.tailPivots.length - 1].add(spade);
    }

    /* ---- animation ---- */
    function update(dt, time) {
      const t = time !== undefined ? time : (performance.now() / 1000);
      const flap = Math.sin(t * 3.1) * 0.30;
      for (const p of parts.wingPivots) {
        const s = p.userData.side;
        p.rotation.z = s * (0.30 + flap);
        p.rotation.x = Math.sin(t * 3.1 + 0.7) * 0.05;
      }
      for (let i = 0; i < parts.tailPivots.length; i++) {
        const tp = parts.tailPivots[i];
        tp.rotation.y = Math.sin(t * 2.2 - i * 0.52) * (0.075 + i * 0.022);
        tp.rotation.x = 0.025 + Math.sin(t * 1.5 - i * 0.4) * 0.012;
      }
      if (parts.head) {
        parts.head.rotation.y = Math.sin(t * 1.15) * 0.10;
        parts.head.rotation.x = -0.04 + Math.sin(t * 1.7 + 0.9) * 0.035;
      }
      if (parts.jaw) parts.jaw.rotation.x = 0.07 + Math.max(0, Math.sin(t * 1.9)) * 0.045;
      if (parts.glowMat) parts.glowMat.opacity = 0.24 + Math.sin(t * 2.4) * 0.06;
      const liveMat = parts.bodyMat || bodyMat;
      if ((isWyrm || isIce) && liveMat.emissiveMap) {
        const base = isIce ? 0.75 : 1.05;
        liveMat.emissiveIntensity = base + Math.sin(t * 2.9) * 0.22 + Math.sin(t * 7.1) * 0.06;
      }
    }

    group.scale.setScalar(isIce ? 1.05 : isWyrm ? 1.12 : 0.92);
    group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    group.traverse(o => { if (o.isMesh && o.material.transparent) o.castShadow = false; });

    function dispose() {
      group.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
      const mats = new Set();
      group.traverse(o => { if (o.isMesh) mats.add(o.material); });
      mats.forEach(m => m.dispose());
      [scale.albedo, scale.bump, scaleNormal, bellyTex.map, bellyNormal, wingTex, magmaTex].forEach(t => t && t.dispose());
    }

    return { group, update, parts, bodyMat, dispose };
  }

  /* ---------- equirect ember-dusk sky for IBL ---------- */
  function makeSkyTexture() {
    const W = 2048, H = 1024, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#1c4581');
    grad.addColorStop(0.30, '#4c95cb');
    grad.addColorStop(0.46, '#a7d7df');
    grad.addColorStop(0.50, '#ffe2ae');
    grad.addColorStop(0.60, '#c48659');
    grad.addColorStop(0.67, '#6e4020');
    grad.addColorStop(1, '#120a07');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    const sun = g.createRadialGradient(W * .22, H * .43, 12, W * .22, H * .43, 270);
    sun.addColorStop(0, '#fff8dc');
    sun.addColorStop(0.18, '#ffd98a');
    sun.addColorStop(0.5, 'rgba(255,160,70,0.5)');
    sun.addColorStop(1, 'rgba(255,140,60,0)');
    g.fillStyle = sun; g.fillRect(0, 0, W, H);
    // Layer the cloud banks in paint passes and wrap them at the meridian.
    for (let i = 0; i < 32; i++) {
      const x = W * ((i * .618) % 1), y = H * (.28 + .21 * ((i * .37) % 1));
      const size = 21 + 15 * Math.sin(i * 91);
      for (const offset of [-W, 0, W]) {
        if (x + offset < -220 || x + offset > W + 220) continue;
        for (let k = 0; k < 3; k++) {
          g.fillStyle = ['#769ec590', '#ffedcfaf', '#fff9dfbb'][k];
          for (let j = -4; j <= 4; j++) {
            const r = size * (.9 + .27 * Math.cos(j * 87 + i)) * (1 - Math.abs(j) * .16);
            g.beginPath(); g.ellipse(x + offset + size * j, y - r - k * size * .21, r * 2, r, 0, 0, TAU); g.fill();
          }
        }
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  return { create, makeSkyTexture };
})();
