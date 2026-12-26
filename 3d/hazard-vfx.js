'use strict';
/* Bespoke procedural visuals and animations for every world & elite hazard.
 * Pure THREE helpers + testable profile/bolt-path builders.
 */
(function (root) {
  const PROFILES = Object.freeze({
    lightning: { color: 0x62e5ff, core: 0xffffff, flash: 'rgba(185, 240, 255, 0.42)', shake: 0.34, light: 8.5, height: 28 },
    lava:      { color: 0xff6121, core: 0xffe46b, flash: 'rgba(255, 130, 50, 0.22)',  shake: 0.28, light: 5.5, height: 7.5 },
    meteor:    { color: 0xff7a2b, core: 0xfff099, flash: 'rgba(255, 150, 70, 0.26)',  shake: 0.32, light: 6.0, height: 22 },
    briar:     { color: 0x76df4d, core: 0xd9ff80, flash: '',                          shake: 0.16, light: 2.2, height: 3.4 },
    quicksand: { color: 0xe6aa49, core: 0xffdf9b, flash: '',                          shake: 0.14, light: 1.6, height: 2.8 },
    ice:       { color: 0x7be8ff, core: 0xffffff, flash: 'rgba(190, 245, 255, 0.22)', shake: 0.24, light: 4.5, height: 4.8 },
    soul:      { color: 0xc96dff, core: 0xf7d1ff, flash: 'rgba(195, 110, 255, 0.16)', shake: 0.15, light: 3.6, height: 6.2 },
    water:     { color: 0x3ad0ff, core: 0xe6fcff, flash: '',                          shake: 0.20, light: 3.0, height: 5.0 },
    venom:     { color: 0x9dff36, core: 0xeaff9c, flash: '',                          shake: 0.12, light: 2.4, height: 2.4 },
  });

  function resolveStyle(kind = '') {
    const s = String(kind);
    if (/Lightning/i.test(s)) return 'lightning';
    if (/Ashfall|Inferno/i.test(s)) return 'meteor';
    if (/Lava|Molten/i.test(s)) return 'lava';
    if (/Briar/i.test(s)) return 'briar';
    if (/Quicksand/i.test(s)) return 'quicksand';
    if (/Ice|Frost/i.test(s)) return 'ice';
    if (/Soul/i.test(s)) return 'soul';
    if (/Tidal/i.test(s)) return 'water';
    if (/Venom|Blight/i.test(s)) return 'venom';
    return 'lava';
  }

  // Deterministic/jittered sky-to-ground bolt path (list of [x, y, z] points).
  function boltPath(height = 28, segments = 12, spread = 1.65, random = Math.random) {
    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const y = height * (1 - t);
      const envelope = Math.sin(Math.PI * t);
      const x = i === 0 || i === segments ? 0 : (random() * 2 - 1) * spread * (0.45 + envelope);
      const z = i === 0 || i === segments ? 0 : (random() * 2 - 1) * spread * (0.45 + envelope);
      pts.push([x, y, z]);
    }
    return pts;
  }

  // Only create Three.js runtime resources when THREE exists (browser).
  function createRuntime(THREE) {
    const textures = new Map();
    const nb3Cache = new Map();
    const texLoader = THREE.TextureLoader ? new THREE.TextureLoader() : null;
    function nb3Tex(file, repeatV = false) {
      const key = file + (repeatV ? ':rv' : '');
      if (nb3Cache.has(key)) return nb3Cache.get(key);
      if (!texLoader) return null;
      const t = texLoader.load('ui/lobby-assets/' + file + '?v=1');
      if (repeatV) { t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; }
      nb3Cache.set(key, t);
      return t;
    }
    const shared = {
      ringGeo: new THREE.RingGeometry(0.84, 1.0, 48).rotateX(-Math.PI / 2),
      thinRingGeo: new THREE.RingGeometry(0.92, 1.0, 48).rotateX(-Math.PI / 2),
      discGeo: new THREE.CircleGeometry(1.0, 40).rotateX(-Math.PI / 2),
      cylGeo: new THREE.CylinderGeometry(1, 1, 1, 6, 1, true),
      unitCyl: new THREE.CylinderGeometry(1, 1, 1, 6, 1),
      coneGeo: new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0),
      rockGeo: new THREE.IcosahedronGeometry(1, 0),
      boxGeo: new THREE.BoxGeometry(1, 1, 1),
      planeGeo: new THREE.PlaneGeometry(1, 1),
      upPlaneGeo: new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0),
      flatPlaneGeo: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    };
    const up = new THREE.Vector3(0, 1, 0);
    const tmpA = new THREE.Vector3();
    const tmpB = new THREE.Vector3();
    const tmpDir = new THREE.Vector3();
    const stamp = new THREE.Object3D();

    function canvasTex(key, drawFn) {
      if (textures.has(key)) return textures.get(key);
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const ctx = c.getContext('2d');
      drawFn(ctx, 256);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      textures.set(key, tex);
      return tex;
    }

    function decalTexture(style) {
      return canvasTex('decal-' + style, (ctx, S) => {
        const cx = S / 2, cy = S / 2;
        ctx.clearRect(0, 0, S, S);
        if (style === 'lightning') {
          const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, cx);
          g.addColorStop(0, 'rgba(20, 26, 36, 0.92)');
          g.addColorStop(0.55, 'rgba(15, 22, 30, 0.5)');
          g.addColorStop(1, 'rgba(15, 22, 30, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, S, S);
          ctx.strokeStyle = 'rgba(130, 240, 255, 0.95)';
          ctx.lineWidth = 3;
          for (let i = 0; i < 8; i++) {
            let a = (i / 8) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            let r = 0;
            while (r < cx * 0.92) {
              r += 16 + Math.random() * 14;
              a += (Math.random() - 0.5) * 0.45;
              ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
            }
            ctx.stroke();
          }
        } else if (style === 'lava' || style === 'meteor') {
          const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, cx);
          g.addColorStop(0, 'rgba(255, 232, 110, 0.96)');
          g.addColorStop(0.32, 'rgba(255, 100, 28, 0.85)');
          g.addColorStop(0.68, 'rgba(60, 20, 14, 0.65)');
          g.addColorStop(1, 'rgba(30, 10, 8, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, S, S);
          ctx.strokeStyle = 'rgba(255, 230, 120, 0.9)';
          ctx.lineWidth = 3.5;
          for (let i = 0; i < 9; i++) {
            let a = (i / 9) * Math.PI * 2 + 0.1;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            for (let s = 1; s <= 5; s++) {
              a += (Math.random() - 0.5) * 0.35;
              ctx.lineTo(cx + Math.cos(a) * (s * 22), cy + Math.sin(a) * (s * 22));
            }
            ctx.stroke();
          }
        } else if (style === 'quicksand') {
          const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, cx);
          g.addColorStop(0, 'rgba(72, 38, 12, 0.95)');
          g.addColorStop(0.45, 'rgba(158, 102, 42, 0.82)');
          g.addColorStop(0.85, 'rgba(214, 164, 82, 0.42)');
          g.addColorStop(1, 'rgba(214, 164, 82, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, S, S);
          ctx.lineWidth = 6;
          for (let arm = 0; arm < 5; arm++) {
            ctx.strokeStyle = arm % 2 ? 'rgba(255, 224, 148, 0.6)' : 'rgba(92, 48, 14, 0.72)';
            ctx.beginPath();
            for (let t = 0; t < 38; t++) {
              const frac = t / 38;
              const ang = arm * (Math.PI * 2 / 5) + frac * Math.PI * 3.1;
              const rad = frac * cx * 0.94;
              const x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad;
              if (t === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
        } else if (style === 'ice') {
          const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, cx);
          g.addColorStop(0, 'rgba(225, 252, 255, 0.9)');
          g.addColorStop(0.55, 'rgba(105, 215, 255, 0.55)');
          g.addColorStop(1, 'rgba(105, 215, 255, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, S, S);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
          ctx.lineWidth = 3;
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            const r1 = 38 + (i % 2) * 14;
            const mx = cx + Math.cos(a) * r1, my = cy + Math.sin(a) * r1;
            ctx.lineTo(mx, my);
            ctx.lineTo(cx + Math.cos(a + 0.14) * (cx * 0.9), cy + Math.sin(a + 0.14) * (cx * 0.9));
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(mx, my);
            ctx.lineTo(cx + Math.cos(a - 0.34) * (cx * 0.72), cy + Math.sin(a - 0.34) * (cx * 0.72));
            ctx.stroke();
          }
        } else if (style === 'soul') {
          ctx.strokeStyle = 'rgba(222, 130, 255, 0.92)';
          ctx.lineWidth = 6;
          ctx.beginPath(); ctx.arc(cx, cy, cx * 0.86, 0, Math.PI * 2); ctx.stroke();
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(cx, cy, cx * 0.62, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            const x = cx + Math.cos(a) * cx * 0.82, y = cy + Math.sin(a) * cx * 0.82;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.closePath(); ctx.stroke();
          ctx.beginPath();
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
            const x = cx + Math.cos(a) * cx * 0.62, y = cy + Math.sin(a) * cx * 0.62;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.closePath(); ctx.stroke();
          const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, cx * 0.7);
          g.addColorStop(0, 'rgba(180, 75, 255, 0.68)');
          g.addColorStop(1, 'rgba(100, 25, 160, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, S, S);
        } else if (style === 'briar') {
          const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, cx);
          g.addColorStop(0, 'rgba(42, 68, 22, 0.88)');
          g.addColorStop(0.6, 'rgba(58, 96, 30, 0.5)');
          g.addColorStop(1, 'rgba(58, 96, 30, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, S, S);
          ctx.strokeStyle = 'rgba(130, 220, 75, 0.9)';
          ctx.lineWidth = 4;
          for (let i = 0; i < 8; i++) {
            let a = (i / 8) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(a) * cx * 0.94, cy + Math.sin(a) * cx * 0.94);
            for (let s = 1; s <= 4; s++) {
              a += Math.sin(s + i) * 0.16;
              const rad = cx * (0.94 - s * 0.21);
              ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
            }
            ctx.stroke();
          }
        } else if (style === 'water') {
          const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, cx);
          g.addColorStop(0, 'rgba(230, 252, 255, 0.85)');
          g.addColorStop(0.45, 'rgba(45, 195, 245, 0.65)');
          g.addColorStop(0.82, 'rgba(16, 120, 175, 0.45)');
          g.addColorStop(1, 'rgba(16, 120, 175, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, S, S);
          ctx.strokeStyle = 'rgba(235, 252, 255, 0.78)';
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(cx, cy, cx * 0.56, 0, Math.PI * 2); ctx.stroke();
        } else {
          // venom
          const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, cx);
          g.addColorStop(0, 'rgba(225, 255, 115, 0.9)');
          g.addColorStop(0.5, 'rgba(120, 225, 42, 0.75)');
          g.addColorStop(0.85, 'rgba(48, 108, 18, 0.45)');
          g.addColorStop(1, 'rgba(48, 108, 18, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, S, S);
          ctx.fillStyle = 'rgba(235, 255, 165, 0.65)';
          for (let i = 0; i < 9; i++) {
            const a = i * 2.1, r = 18 + (i % 3) * 28;
            ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 7 + (i % 3) * 4, 0, Math.PI * 2); ctx.fill();
          }
        }
      });
    }

    function basicMat(color, opacity, additive = false, map = null) {
      return new THREE.MeshBasicMaterial({
        color,
        map,
        transparent: true,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
    }
    function makeScrollBeamMat(tex, color, opacity, speed = -2.2) {
      if (tex && THREE.ShaderMaterial) {
        return new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: tex },
            uColor: { value: new THREE.Color(color) },
            uOpacity: { value: opacity },
            uTime: { value: 0 },
            uSpeed: { value: speed },
          },
          vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
          fragmentShader: `uniform sampler2D uMap; uniform vec3 uColor; uniform float uOpacity; uniform float uTime; uniform float uSpeed; varying vec2 vUv;
            void main(){
              vec2 uv = vec2(vUv.x, fract(vUv.y + uTime * uSpeed));
              float v = texture2D(uMap, uv).r;
              float ends = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.80, vUv.y);
              vec3 c = mix(uColor, vec3(1.0, 0.99, 0.94), smoothstep(0.55, 0.95, v));
              gl_FragColor = vec4(c, v * ends * uOpacity);
            }`,
          transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
        });
      }
      return basicMat(color, opacity, true, tex);
    }
    // Recolors painterly NB3 plume luminance cleanly into seafoam water or toxic acid plumes
    function makeLuminancePlumeMat(tex, outerHex, coreHex, opacity) {
      if (tex && THREE.ShaderMaterial) {
        return new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: tex },
            uOuter: { value: new THREE.Color(outerHex) },
            uCore: { value: new THREE.Color(coreHex) },
            uOpacity: { value: opacity },
          },
          vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
          fragmentShader: `uniform sampler2D uMap; uniform vec3 uOuter; uniform vec3 uCore; uniform float uOpacity; varying vec2 vUv;
            void main(){
              vec3 s = texture2D(uMap, vUv).rgb;
              float lum = max(s.r, max(s.g, s.b));
              vec3 c = mix(uOuter, uCore, smoothstep(0.28, 0.88, lum));
              gl_FragColor = vec4(c, lum * uOpacity);
            }`,
          transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
        });
      }
      return basicMat(outerHex, opacity, true, tex);
    }
    function setMatOp(mat, op, timeVal) {
      if (!mat) return;
      if (mat.uniforms?.uOpacity) mat.uniforms.uOpacity.value = op;
      else mat.opacity = op;
      if (timeVal !== undefined && mat.uniforms?.uTime) mat.uniforms.uTime.value = timeVal;
    }
    function makeCrossGroup(geo, mat) {
      const cg = new THREE.Group();
      const a = new THREE.Mesh(geo, mat), b = new THREE.Mesh(geo, mat);
      b.rotation.y = Math.PI / 2;
      cg.add(a, b);
      cg.userData.mat = mat;
      return cg;
    }

    function placeSeg(mesh, a, b, radius) {
      tmpA.set(a[0], a[1], a[2]);
      tmpB.set(b[0], b[1], b[2]);
      tmpDir.subVectors(tmpB, tmpA);
      const len = tmpDir.length();
      if (len < 0.001) { mesh.visible = false; return; }
      mesh.visible = true;
      mesh.position.copy(tmpA).add(tmpB).multiplyScalar(0.5);
      mesh.scale.set(radius, len, radius);
      mesh.quaternion.setFromUnitVectors(up, tmpDir.normalize());
    }

    function buildBoltRig(g, height, segments, color, coreColor, trunkRadius) {
      const trunk = [], outer = [], forks = [];
      const coreMat = basicMat(coreColor, 1, true);
      const glowMat = basicMat(color, 0.72, true);
      for (let i = 0; i < segments; i++) {
        const c = new THREE.Mesh(shared.unitCyl, coreMat);
        const o = new THREE.Mesh(shared.unitCyl, glowMat);
        c.visible = o.visible = false;
        g.add(c, o);
        trunk.push(c); outer.push(o);
      }
      for (let f = 0; f < 4; f++) {
        const segs = [];
        for (let s = 0; s < 3; s++) {
          const m = new THREE.Mesh(shared.unitCyl, glowMat);
          m.visible = false;
          g.add(m);
          segs.push(m);
        }
        forks.push(segs);
      }
      function update(intensity, jitter = true) {
        const pts = boltPath(height, segments, 1.85, jitter ? Math.random : () => 0.5);
        for (let i = 0; i < segments; i++) {
          const r = trunkRadius * (0.65 + 0.55 * (i / segments)) * (0.6 + 0.6 * intensity);
          placeSeg(trunk[i], pts[i], pts[i + 1], r * 0.52);
          placeSeg(outer[i], pts[i], pts[i + 1], r * 1.45);
        }
        for (let f = 0; f < forks.length; f++) {
          const startIdx = Math.min(segments - 2, 2 + Math.floor(f * (segments - 4) / forks.length));
          let cur = pts[startIdx];
          const dirA = (f * 1.7 + Math.random() * 0.9);
          for (let s = 0; s < forks[f].length; s++) {
            const nxt = [
              cur[0] + Math.cos(dirA) * (1.2 + Math.random() * 0.9),
              Math.max(0.1, cur[1] - (2.0 + Math.random() * 1.4)),
              cur[2] + Math.sin(dirA) * (1.2 + Math.random() * 0.9),
            ];
            placeSeg(forks[f][s], cur, nxt, trunkRadius * (0.46 - s * 0.1) * (0.5 + 0.6 * intensity));
            cur = nxt;
          }
        }
        coreMat.opacity = Math.min(1, intensity * 1.25);
        glowMat.opacity = Math.min(0.85, intensity * 0.78);
      }
      function hide() {
        for (const m of [...trunk, ...outer]) m.visible = false;
        for (const segs of forks) for (const m of segs) m.visible = false;
      }
      return { update, hide, mats: [coreMat, glowMat] };
    }

    function create(x, z, r, delay, kind, colorOverride, life) {
      const style = resolveStyle(kind);
      const prof = PROFILES[style];
      const baseColor = colorOverride ?? prof.color;
      const g = new THREE.Group();
      g.position.set(x, 0.06, z);
      const mats = [];
      const trackMat = m => { mats.push(m); return m; };

      // 1. Crisp telegraph outer ring + filling warning disc + shockwave ring
      const outerRing = new THREE.Mesh(shared.ringGeo, trackMat(basicMat(baseColor, 0.85, true)));
      outerRing.scale.setScalar(r);
      const fillDisc = new THREE.Mesh(shared.discGeo, trackMat(basicMat(baseColor, 0.22, true)));
      fillDisc.scale.setScalar(0.01);
      const waveRing = new THREE.Mesh(shared.thinRingGeo, trackMat(basicMat(prof.core, 0, true)));
      waveRing.position.y = 0.08;
      waveRing.scale.setScalar(0.1);
      const decal = new THREE.Mesh(shared.discGeo, trackMat(basicMat(0xffffff, 0, false, decalTexture(style))));
      decal.position.y = 0.03;
      decal.scale.setScalar(r * 1.05);
      g.add(outerRing, fillDisc, waveRing, decal);

      // 2. Style-specific active hero geometry (NB3 painterly VFX sprites + scrolling shaders)
      let bolt = null, floorArcs = null, column = null, coreCol = null, meteor = null;
      let particles = null, pData = [], spires = null, sData = [];
      let nb3Sprites = [], nb3Vortex = null, nb3Flash = null;
      const beamTex = nb3Tex('vfx-energy-beam.webp', true);
      const flameTex = nb3Tex('vfx-flame-plume.webp');
      const iceTex = nb3Tex('vfx-ice-crystal.webp');
      const briarTex = nb3Tex('vfx-thorn-briar.webp');
      const orbTex = nb3Tex('vfx-magic-orb.webp');
      const runeTex = nb3Tex('vfx-rune-decal.webp');

      if (style === 'lightning') {
        bolt = buildBoltRig(g, prof.height, 12, baseColor, prof.core, 0.24);
        mats.push(...bolt.mats);
        if (beamTex) {
          nb3Flash = makeCrossGroup(shared.upPlaneGeo, trackMat(makeScrollBeamMat(beamTex, 0x86eeff, 0, -5.5)));
          nb3Flash.visible = false;
          g.add(nb3Flash);
        }
        if (orbTex) {
          nb3Vortex = new THREE.Mesh(shared.flatPlaneGeo, trackMat(basicMat(0x7aeaff, 0, true, orbTex)));
          nb3Vortex.position.y = 0.08;
          nb3Vortex.scale.setScalar(r * 1.15);
          g.add(nb3Vortex);
        }
        floorArcs = [];
        const arcMat = trackMat(basicMat(prof.core, 0, true));
        for (let i = 0; i < 6; i++) {
          const seg = new THREE.Mesh(shared.unitCyl, arcMat);
          seg.visible = false;
          g.add(seg);
          floorArcs.push(seg);
        }
        particles = new THREE.InstancedMesh(shared.boxGeo, trackMat(basicMat(prof.core, 0.9, true)), 18);
        particles.frustumCulled = false;
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2 + Math.random() * 0.3;
          pData.push({ a, speed: 3.5 + Math.random() * 5.5, vy: 2.2 + Math.random() * 5.2, size: 0.1 + Math.random() * 0.09 });
        }
        g.add(particles);
      } else if (style === 'lava' || style === 'meteor') {
        // Scrolling NB3 magma beam core + painterly crossed NB3 roaring flame plumes + molten crater vortex
        if (beamTex) {
          column = makeCrossGroup(shared.upPlaneGeo, trackMat(makeScrollBeamMat(beamTex, 0xff5a18, 0, -2.8)));
          coreCol = makeCrossGroup(shared.upPlaneGeo, trackMat(makeScrollBeamMat(beamTex, 0xfff0a4, 0, -4.2)));
        } else {
          column = new THREE.Mesh(shared.cylGeo, trackMat(basicMat(0xff420e, 0, true)));
          coreCol = new THREE.Mesh(shared.cylGeo, trackMat(basicMat(0xfff09e, 0, true)));
        }
        column.position.y = 0.05; coreCol.position.y = 0.05;
        column.visible = coreCol.visible = false;
        g.add(column, coreCol);
        if (orbTex) {
          nb3Vortex = new THREE.Mesh(shared.flatPlaneGeo, trackMat(basicMat(0xff8424, 0, true, orbTex)));
          nb3Vortex.position.y = 0.07;
          nb3Vortex.scale.setScalar(r * 1.12);
          g.add(nb3Vortex);
        }
        if (flameTex) {
          const flMat = trackMat(basicMat(0xffb466, 0, true, flameTex));
          const countPlumes = 7;
          for (let i = 0; i < countPlumes; i++) {
            const center = i === 0;
            const a = ((i - 1) / (countPlumes - 1)) * Math.PI * 2 + Math.random() * 0.25;
            const rad = center ? 0 : r * (0.34 + Math.random() * 0.26);
            const cg = makeCrossGroup(shared.upPlaneGeo, flMat);
            cg.position.set(Math.cos(a) * rad, 0.05, Math.sin(a) * rad);
            cg.rotation.y = a;
            cg.visible = false;
            g.add(cg);
            nb3Sprites.push({ g: cg, mat: flMat, w: center ? r * 1.55 : r * (0.78 + Math.random() * 0.25), h: center ? 6.4 : 3.6 + Math.random() * 2.2, phase: Math.random() * Math.PI * 2 });
          }
        }
        if (style === 'meteor') {
          meteor = new THREE.Group();
          const rock = new THREE.Mesh(shared.rockGeo, trackMat(new THREE.MeshStandardMaterial({ color: 0x3b1810, emissive: 0xff5a14, emissiveIntensity: 1.2, roughness: 0.75, flatShading: true })));
          rock.scale.setScalar(r * 0.34);
          meteor.add(rock);
          if (beamTex) {
            const streak = makeCrossGroup(shared.upPlaneGeo, trackMat(makeScrollBeamMat(beamTex, 0xff8228, 0.96, -3.5)));
            streak.scale.set(r * 0.9, 9.5, r * 0.9);
            streak.rotation.z = -0.24; streak.rotation.x = 0.24;
            meteor.add(streak);
          }
          if (orbTex) {
            const halo = makeCrossGroup(shared.planeGeo, trackMat(basicMat(0xffb04a, 0.92, true, orbTex)));
            halo.scale.setScalar(r * 1.25);
            meteor.add(halo);
          }
          meteor.position.set(2.5, prof.height, -2.5);
          g.add(meteor);
        }
        // Keep dense spray of 42 flying molten droplets & incandescent sparks
        const pCount = 42;
        particles = new THREE.InstancedMesh(shared.rockGeo, trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96 })), pCount);
        particles.frustumCulled = false;
        const mCols = [0xfff4a8, 0xffbe42, 0xff6818, 0xd92608];
        for (let i = 0; i < pCount; i++) {
          const a = (i / pCount) * Math.PI * 2 + Math.random() * 0.45;
          particles.setColorAt(i, new THREE.Color(mCols[i % mCols.length]));
          const small = i % 3 !== 0;
          pData.push({
            a,
            speed: (small ? 3.2 : 2.0) + Math.random() * 6.0,
            vy: (small ? 6.8 : 4.8) + Math.random() * 7.8,
            size: small ? (0.065 + Math.random() * 0.075) : (0.12 + Math.random() * 0.13),
            phase: Math.random() * 0.72
          });
        }
        if (particles.instanceColor) particles.instanceColor.needsUpdate = true;
        g.add(particles);
      } else if (style === 'briar') {
        if (briarTex) {
          const bMat = trackMat(basicMat(0xdcffb0, 0, true, briarTex));
          for (let i = 0; i < 7; i++) {
            const center = i === 0;
            const a = ((i - 1) / 6) * Math.PI * 2 + 0.25;
            const rad = center ? 0 : r * 0.56;
            const cg = makeCrossGroup(shared.upPlaneGeo, bMat);
            cg.position.set(Math.cos(a) * rad, 0.04, Math.sin(a) * rad);
            cg.rotation.y = a;
            cg.visible = false;
            g.add(cg);
            nb3Sprites.push({ g: cg, mat: bMat, w: center ? r * 1.45 : r * 0.95, h: center ? 4.4 : 3.2 + (i % 2) * 0.65, delay: center ? 0 : (i % 3) * 0.035 });
          }
        }
        if (orbTex) {
          nb3Vortex = new THREE.Mesh(shared.flatPlaneGeo, trackMat(basicMat(0x76df4d, 0, true, orbTex)));
          nb3Vortex.position.y = 0.07; nb3Vortex.scale.setScalar(r * 1.05); g.add(nb3Vortex);
        }
        particles = new THREE.InstancedMesh(shared.boxGeo, trackMat(new THREE.MeshBasicMaterial({ color: 0xbef55c })), 14);
        particles.frustumCulled = false;
        for (let i = 0; i < 14; i++) {
          pData.push({ a: Math.random() * Math.PI * 2, speed: 1.5 + Math.random() * 2.5, vy: 2.2 + Math.random() * 3.0, size: 0.16 });
        }
        g.add(particles);
      } else if (style === 'quicksand') {
        if (orbTex) {
          nb3Vortex = new THREE.Mesh(shared.flatPlaneGeo, trackMat(basicMat(0xf0b24a, 0, true, orbTex)));
          nb3Vortex.position.y = 0.08; nb3Vortex.scale.setScalar(r * 1.12); g.add(nb3Vortex);
          const funnelMat = trackMat(makeLuminancePlumeMat(flameTex || orbTex, 0x9c6020, 0xffe09c, 0));
          column = makeCrossGroup(shared.upPlaneGeo, funnelMat);
          column.position.y = 0.05; column.visible = false; g.add(column);
        } else {
          column = new THREE.Mesh(shared.cylGeo, trackMat(basicMat(baseColor, 0, false)));
          column.visible = false; g.add(column);
        }
        particles = new THREE.InstancedMesh(shared.rockGeo, trackMat(basicMat(prof.core, 0.78, false)), 22);
        particles.frustumCulled = false;
        for (let i = 0; i < 22; i++) {
          pData.push({ a: (i / 22) * Math.PI * 2, rad: r * (0.25 + 0.72 * (i / 22)), h: (i / 22) * 2.6, size: 0.14 + Math.random() * 0.12 });
        }
        g.add(particles);
      } else if (style === 'ice') {
        if (iceTex) {
          const iMat = trackMat(basicMat(0xe8fbff, 0, true, iceTex));
          for (let i = 0; i < 6; i++) {
            const center = i === 0;
            const a = ((i - 1) / 5) * Math.PI * 2 + 0.2;
            const rad = center ? 0 : r * 0.54;
            const cg = makeCrossGroup(shared.upPlaneGeo, iMat);
            cg.position.set(Math.cos(a) * rad, 0.04, Math.sin(a) * rad);
            cg.rotation.y = a;
            cg.visible = false;
            g.add(cg);
            nb3Sprites.push({ g: cg, mat: iMat, w: center ? r * 1.55 : r * 1.0, h: center ? 5.2 : 3.4 + (i % 2) * 0.75, delay: center ? 0 : 0.05 });
          }
        }
        if (orbTex) {
          nb3Vortex = new THREE.Mesh(shared.flatPlaneGeo, trackMat(basicMat(0x7be8ff, 0, true, orbTex)));
          nb3Vortex.position.y = 0.08; nb3Vortex.scale.setScalar(r * 1.1); g.add(nb3Vortex);
        }
        particles = new THREE.InstancedMesh(shared.rockGeo, trackMat(basicMat(0xffffff, 0.92, true)), 18);
        particles.frustumCulled = false;
        for (let i = 0; i < 18; i++) {
          pData.push({ a: (i / 18) * Math.PI * 2 + Math.random() * 0.3, speed: 2.8 + Math.random() * 4.5, vy: 3.4 + Math.random() * 4.6, size: 0.11 + Math.random() * 0.09 });
        }
        g.add(particles);
      } else if (style === 'soul') {
        if (beamTex) {
          column = makeCrossGroup(shared.upPlaneGeo, trackMat(makeScrollBeamMat(beamTex, 0xb854ff, 0, 2.0)));
          coreCol = makeCrossGroup(shared.upPlaneGeo, trackMat(makeScrollBeamMat(beamTex, 0xf7d1ff, 0, 3.2)));
        } else {
          column = new THREE.Mesh(shared.cylGeo, trackMat(basicMat(baseColor, 0, true)));
          coreCol = new THREE.Mesh(shared.cylGeo, trackMat(basicMat(prof.core, 0, true)));
        }
        column.visible = coreCol.visible = false;
        g.add(column, coreCol);
        if (runeTex) {
          nb3Vortex = new THREE.Mesh(shared.flatPlaneGeo, trackMat(basicMat(0xd67aff, 0, true, runeTex)));
          nb3Vortex.position.y = 0.09; nb3Vortex.scale.setScalar(r * 1.12); g.add(nb3Vortex);
        }
        if (orbTex) {
          const sMat = trackMat(basicMat(0xe59cff, 0, true, orbTex));
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            const cg = makeCrossGroup(shared.planeGeo, sMat);
            cg.visible = false;
            g.add(cg);
            nb3Sprites.push({ g: cg, mat: sMat, a, rad: r * (0.35 + (i % 2) * 0.25), h: 1.4 + i * 0.65, w: 1.5 });
          }
        }
        particles = new THREE.InstancedMesh(shared.rockGeo, trackMat(basicMat(prof.core, 0.9, true)), 16);
        particles.frustumCulled = false;
        for (let i = 0; i < 16; i++) {
          pData.push({ a: (i / 16) * Math.PI * 2, rad: r * (0.35 + 0.6 * Math.random()), h: Math.random() * 3.8, size: 0.12 + Math.random() * 0.08 });
        }
        g.add(particles);
      } else if (style === 'water') {
        if (beamTex) {
          column = makeCrossGroup(shared.upPlaneGeo, trackMat(makeScrollBeamMat(beamTex, 0x4ae0ff, 0, -3.2)));
        } else {
          column = new THREE.Mesh(shared.cylGeo, trackMat(basicMat(baseColor, 0, true)));
        }
        column.visible = false;
        g.add(column);
        if (flameTex) {
          const wMat = trackMat(makeLuminancePlumeMat(flameTex, 0x16a8e8, 0xe8fcff, 0));
          for (let i = 0; i < 5; i++) {
            const center = i === 0;
            const a = ((i - 1) / 4) * Math.PI * 2;
            const rad = center ? 0 : r * 0.35;
            const cg = makeCrossGroup(shared.upPlaneGeo, wMat);
            cg.position.set(Math.cos(a) * rad, 0.05, Math.sin(a) * rad);
            cg.rotation.y = a; cg.visible = false; g.add(cg);
            nb3Sprites.push({ g: cg, mat: wMat, w: center ? r * 1.45 : r * 0.9, h: center ? 6.2 : 4.1, phase: i * 1.3 });
          }
        }
        if (orbTex) {
          nb3Vortex = new THREE.Mesh(shared.flatPlaneGeo, trackMat(basicMat(0x74ecff, 0, true, orbTex)));
          nb3Vortex.position.y = 0.08; nb3Vortex.scale.setScalar(r * 1.15); g.add(nb3Vortex);
        }
        particles = new THREE.InstancedMesh(shared.rockGeo, trackMat(basicMat(prof.core, 0.85, true)), 20);
        particles.frustumCulled = false;
        for (let i = 0; i < 20; i++) {
          pData.push({ a: (i / 20) * Math.PI * 2, speed: 2.4 + Math.random() * 4.0, vy: 4.5 + Math.random() * 5.0, size: 0.14 + Math.random() * 0.11 });
        }
        g.add(particles);
      } else {
        // venom
        if (orbTex) {
          nb3Vortex = new THREE.Mesh(shared.flatPlaneGeo, trackMat(basicMat(0x88ff36, 0, true, orbTex)));
          nb3Vortex.position.y = 0.08; nb3Vortex.scale.setScalar(r * 1.12); g.add(nb3Vortex);
        }
        if (flameTex) {
          const vMat = trackMat(makeLuminancePlumeMat(flameTex, 0x2fb822, 0xd8ff66, 0));
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + 0.4;
            const rad = r * 0.36;
            const cg = makeCrossGroup(shared.upPlaneGeo, vMat);
            cg.position.set(Math.cos(a) * rad, 0.06, Math.sin(a) * rad);
            cg.rotation.y = a; cg.visible = false; g.add(cg);
            nb3Sprites.push({ g: cg, mat: vMat, w: r * 0.78, h: 2.4, phase: i * 1.6 });
          }
        }
        particles = new THREE.InstancedMesh(shared.rockGeo, trackMat(basicMat(prof.color, 0.88, false)), 18);
        particles.frustumCulled = false;
        for (let i = 0; i < 18; i++) {
          pData.push({ a: (i / 18) * Math.PI * 2, rad: r * Math.sqrt(Math.random()) * 0.88, phase: Math.random(), size: 0.14 + Math.random() * 0.18 });
        }
        g.add(particles);
      }

      if (particles) particles.count = 0;
      if (spires) spires.count = 0;

      const obj = {
        style, prof, group: g, mats,
        r, windup: Math.max(0.05, delay), totalLife: Math.max(0.25, life),
        burstDone: false, boltClock: 0, elapsed: 0,
        update(a, reduceMotion, time) {
          const active = a.delay <= 0;
          if (!active) {
            const charge = Math.max(0, Math.min(1, 1 - a.delay / this.windup));
            const pulse = a.delay < 0.28 && !reduceMotion ? (Math.sin(time * 42) > 0 ? 1 : 0.45) : 1;
            outerRing.visible = fillDisc.visible = true;
            outerRing.material.opacity = (0.52 + 0.48 * charge) * pulse;
            outerRing.scale.setScalar(r * (1.03 - 0.03 * charge));
            fillDisc.scale.setScalar(Math.max(0.02, r * charge));
            fillDisc.material.opacity = (0.14 + 0.28 * charge) * pulse;
            decal.material.opacity = (style === 'soul' || style === 'quicksand' || style === 'briar' ? 0.52 : 0.36) * charge;
            if (style === 'quicksand' || style === 'soul') {
              decal.rotation.y = (reduceMotion ? 0 : time * (style === 'quicksand' ? 2.6 : 1.1));
            }
            if (meteor) {
              meteor.visible = true;
              const rem = 1 - charge;
              meteor.position.set(rem * 5, 0.7 + rem * prof.height, -rem * 5);
              meteor.rotation.set(time * 4, time * 3, 0);
            }
            if (style === 'lightning' && !reduceMotion && Math.random() < 0.42 && floorArcs) {
              const arc = floorArcs[Math.floor(Math.random() * floorArcs.length)];
              const ang = Math.random() * Math.PI * 2;
              placeSeg(arc, [Math.cos(ang) * r, 0.14, Math.sin(ang) * r],
                [Math.cos(ang + 0.6) * r * 0.4, 0.22, Math.sin(ang + 0.6) * r * 0.4], 0.05);
              arc.material.opacity = 0.75 * charge;
            }
            return;
          }

          // Active impact phase!
          const t = Math.max(0, this.totalLife - a.life);
          const frac = Math.min(1, t / this.totalLife);
          const fade = Math.max(0, Math.min(1, a.life / Math.min(0.45, this.totalLife * 0.55)));
          const snap = Math.min(1, t / 0.11);
          const easeOut = 1 - Math.pow(1 - Math.min(1, t / 0.25), 3);

          fillDisc.visible = false;
          outerRing.material.opacity = 0.45 * fade;
          if (meteor) meteor.visible = false;
          waveRing.visible = t < 0.55;
          if (waveRing.visible) {
            const wf = Math.min(1, t / 0.5);
            waveRing.scale.setScalar(r * (0.35 + wf * 1.15));
            waveRing.material.opacity = (1 - wf) * 0.92;
          }
          decal.material.opacity = Math.min(0.92, (style === 'lightning' ? 0.78 : 0.92) * fade);
          if (style === 'quicksand' || style === 'soul') {
            decal.rotation.y = reduceMotion ? 0 : time * (style === 'quicksand' ? 6.5 : 2.8);
          }

          if (style === 'lightning' && bolt) {
            const boltLife = Math.max(0, 1 - t / Math.min(0.42, this.totalLife));
            if (boltLife > 0.02) {
              if (!reduceMotion && t >= this.boltClock) {
                this.boltClock = t + 0.045;
                bolt.update(boltLife, true);
              } else if (reduceMotion && !this.burstDone) {
                bolt.update(boltLife, false);
              }
              if (nb3Flash) {
                nb3Flash.visible = true;
                nb3Flash.scale.set(r * 1.15 * boltLife, prof.height, r * 1.15 * boltLife);
                setMatOp(nb3Flash.userData.mat, 0.92 * boltLife, time);
              }
              if (nb3Vortex) {
                nb3Vortex.material.opacity = 0.92 * boltLife;
                nb3Vortex.rotation.y = time * 4.2;
              }
              floorArcs.forEach((arc, i) => {
                const ang = (i / floorArcs.length) * Math.PI * 2 + (reduceMotion ? 0 : t * 8);
                placeSeg(arc, [0, 0.16, 0], [Math.cos(ang) * r * (0.65 + 0.35 * boltLife), 0.18, Math.sin(ang) * r * (0.65 + 0.35 * boltLife)], 0.07 * boltLife);
                arc.material.opacity = boltLife * 0.95;
              });
            } else {
              bolt.hide();
              if (nb3Flash) nb3Flash.visible = false;
              if (nb3Vortex) nb3Vortex.material.opacity = 0;
              floorArcs.forEach(m => { m.visible = false; });
            }
            particles.count = pData.length;
            particles.material.opacity = Math.max(0, 1 - t / 0.5);
            pData.forEach((p, i) => {
              const d = p.speed * t;
              const y = Math.max(0.05, p.vy * t - 9.5 * t * t);
              stamp.position.set(Math.cos(p.a) * d, y, Math.sin(p.a) * d);
              stamp.rotation.set(t * 9, p.a, t * 7);
              stamp.scale.setScalar(p.size * Math.max(0.01, 1 - t / 0.55));
              stamp.updateMatrix();
              particles.setMatrixAt(i, stamp.matrix);
            });
            particles.instanceMatrix.needsUpdate = true;
          } else if ((style === 'lava' || style === 'meteor') && column) {
            const sustain = Math.min(1, snap) * fade;
            const flicker = reduceMotion ? 1 : 0.86 + 0.2 * Math.sin(time * 30) + 0.08 * Math.cos(time * 19);
            const h = (style === 'meteor' ? 6.2 : 8.4) * easeOut * fade * flicker;
            column.visible = coreCol.visible = h > 0.1;
            const colIsGroup = !!column.userData?.mat;
            if (colIsGroup) {
              column.position.y = 0.05; coreCol.position.y = 0.05;
              column.scale.set(r * 1.15 * flicker, Math.max(0.1, h), r * 1.15 * flicker);
              coreCol.scale.set(r * 0.58, Math.max(0.1, h * 0.96), r * 0.58);
              setMatOp(column.userData.mat, 0.92 * sustain, time);
              setMatOp(coreCol.userData.mat, 0.98 * sustain, time);
            } else {
              column.position.y = h * 0.5;
              column.scale.set(r * 0.64 * flicker, Math.max(0.1, h), r * 0.64 * flicker);
              column.material.opacity = 0.76 * sustain;
              coreCol.position.y = h * 0.45;
              coreCol.scale.set(r * 0.32, Math.max(0.1, h * 0.94), r * 0.32);
              coreCol.material.opacity = 0.94 * sustain;
            }
            if (nb3Vortex) {
              nb3Vortex.material.opacity = 0.85 * sustain;
              nb3Vortex.rotation.y = reduceMotion ? 0 : time * 1.8;
            }
            for (const sp of nb3Sprites) {
              sp.g.visible = sustain > 0.02;
              const fl = reduceMotion ? 1 : 0.82 + 0.28 * Math.sin(time * 22 + sp.phase);
              sp.g.scale.set(sp.w * (0.85 + 0.2 * fl) * fade, Math.max(0.05, sp.h * easeOut * fade * fl), sp.w * (0.85 + 0.2 * fl) * fade);
              setMatOp(sp.mat, 0.94 * sustain);
            }
            particles.material.opacity = Math.min(1, sustain * 1.15);
            particles.count = pData.length;
            pData.forEach((p, i) => {
              const lt = this.totalLife > 1.2 ? ((t + p.phase) % 0.95) : t;
              const d = p.speed * lt;
              const y = Math.max(0.05, p.vy * lt - 11.2 * lt * lt);
              stamp.position.set(Math.cos(p.a) * d, y, Math.sin(p.a) * d);
              stamp.rotation.set(lt * 10 + i, p.a, lt * 8);
              stamp.scale.setScalar(p.size * Math.max(0.04, fade * (1.05 - lt * 0.55)));
              stamp.updateMatrix();
              particles.setMatrixAt(i, stamp.matrix);
            });
            particles.instanceMatrix.needsUpdate = true;
          } else if (style === 'briar') {
            if (nb3Vortex) { nb3Vortex.material.opacity = 0.72 * fade; nb3Vortex.rotation.y = reduceMotion ? 0 : time * 1.2; }
            for (const sp of nb3Sprites) {
              const lt = Math.max(0, t - (sp.delay || 0));
              const pop = Math.min(1, lt / 0.14);
              const bounce = pop < 1 ? pop * (1.18 - 0.18 * pop) : 1;
              const sc = Math.max(0.01, bounce * fade);
              sp.g.visible = sc > 0.02;
              sp.g.scale.set(sp.w * sc, sp.h * sc, sp.w * sc);
              setMatOp(sp.mat, 0.96 * fade);
            }
            particles.count = pData.length;
            pData.forEach((p, i) => {
              const d = r * 0.35 + p.speed * t;
              const y = Math.max(0.1, p.vy * t - 4.2 * t * t);
              stamp.position.set(Math.cos(p.a + t) * d, y, Math.sin(p.a + t) * d);
              stamp.rotation.set(t * 7, p.a, t * 5);
              stamp.scale.set(p.size * fade, p.size * 0.35 * fade, p.size * 1.4 * fade);
              stamp.updateMatrix();
              particles.setMatrixAt(i, stamp.matrix);
            });
            particles.instanceMatrix.needsUpdate = true;
          } else if (style === 'quicksand' && column) {
            column.visible = true;
            const funnelH = 2.5 * easeOut * fade;
            if (column.userData?.mat) {
              column.position.y = 0.05;
              column.scale.set(r * 1.35, Math.max(0.1, funnelH), r * 1.35);
              column.rotation.y = reduceMotion ? 0 : time * 3.2;
              setMatOp(column.userData.mat, 0.72 * fade);
            } else {
              column.position.y = funnelH * 0.45;
              column.scale.set(r * 0.85, Math.max(0.1, funnelH), r * 0.85);
              column.material.opacity = 0.28 * fade;
            }
            if (nb3Vortex) { nb3Vortex.material.opacity = 0.92 * fade; nb3Vortex.rotation.y = reduceMotion ? 0 : time * 4.5; }
            particles.count = pData.length;
            particles.material.opacity = 0.82 * fade;
            pData.forEach((p, i) => {
              const ang = p.a + (reduceMotion ? 0 : time * (5.2 - (i / pData.length) * 2.2));
              const rad = p.rad * (0.65 + 0.35 * Math.sin(time * 3 + i));
              const y = ((p.h + (reduceMotion ? 0 : t * 1.6)) % 2.6) * fade;
              stamp.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
              stamp.rotation.set(0, ang, 0);
              stamp.scale.setScalar(p.size * fade);
              stamp.updateMatrix();
              particles.setMatrixAt(i, stamp.matrix);
            });
            particles.instanceMatrix.needsUpdate = true;
          } else if (style === 'ice') {
            if (nb3Vortex) { nb3Vortex.material.opacity = 0.82 * fade; nb3Vortex.rotation.y = reduceMotion ? 0 : -time * 1.6; }
            for (const sp of nb3Sprites) {
              const lt = Math.max(0, t - (sp.delay || 0));
              const pop = Math.min(1, lt / 0.12);
              const sc = Math.max(0.01, pop * fade);
              sp.g.visible = sc > 0.02;
              sp.g.scale.set(sp.w * sc, sp.h * sc, sp.w * sc);
              setMatOp(sp.mat, 0.96 * fade);
            }
            particles.count = pData.length;
            particles.material.opacity = Math.max(0, 1 - t / 0.65);
            pData.forEach((p, i) => {
              const d = p.speed * t;
              const y = Math.max(0.06, p.vy * t - 8.5 * t * t);
              stamp.position.set(Math.cos(p.a) * d, y, Math.sin(p.a) * d);
              stamp.rotation.set(t * 10, p.a, t * 8);
              stamp.scale.setScalar(p.size * Math.max(0.02, fade));
              stamp.updateMatrix();
              particles.setMatrixAt(i, stamp.matrix);
            });
            particles.instanceMatrix.needsUpdate = true;
          } else if (style === 'soul' && column) {
            const h = prof.height * 1.25 * easeOut * fade;
            column.visible = coreCol.visible = h > 0.1;
            if (column.userData?.mat) {
              column.position.y = 0.05; coreCol.position.y = 0.05;
              column.scale.set(r * 1.18, Math.max(0.1, h), r * 1.18);
              coreCol.scale.set(r * 0.56, Math.max(0.1, h * 0.98), r * 0.56);
              setMatOp(column.userData.mat, 0.92 * fade, time);
              setMatOp(coreCol.userData.mat, 0.96 * fade, time);
            } else {
              column.position.y = h * 0.5; column.scale.set(r * 0.64, Math.max(0.1, h), r * 0.64); column.material.opacity = 0.42 * fade;
              coreCol.position.y = h * 0.5; coreCol.scale.set(r * 0.28, Math.max(0.1, h * 0.96), r * 0.28); coreCol.material.opacity = 0.72 * fade;
            }
            if (nb3Vortex) { nb3Vortex.material.opacity = 0.92 * fade; nb3Vortex.rotation.y = reduceMotion ? 0 : -time * 1.4; }
            for (const sp of nb3Sprites) {
              sp.g.visible = fade > 0.02;
              const ang = sp.a + (reduceMotion ? 0 : time * 2.6);
              const u = ((sp.h * 0.25 + t * 1.1) % 1);
              sp.g.position.set(Math.cos(ang) * sp.rad * (1 - u * 0.65), 0.5 + u * 4.5, Math.sin(ang) * sp.rad * (1 - u * 0.65));
              sp.g.scale.setScalar(sp.w * (1 - u * 0.4) * fade);
              setMatOp(sp.mat, 0.88 * fade);
            }
            particles.count = pData.length;
            particles.material.opacity = 0.88 * fade;
            pData.forEach((p, i) => {
              const ang = p.a + (reduceMotion ? 0 : time * 4.5);
              const u = (p.h * 0.3 + t * 1.9) % 1;
              const rad = p.rad * (1 - u * 0.78);
              stamp.position.set(Math.cos(ang) * rad, 0.2 + u * 5.0 * fade, Math.sin(ang) * rad);
              stamp.rotation.set(0, ang, 0);
              stamp.scale.setScalar(p.size * (1 - u * 0.55) * fade);
              stamp.updateMatrix();
              particles.setMatrixAt(i, stamp.matrix);
            });
            particles.instanceMatrix.needsUpdate = true;
          } else if (style === 'water' && column) {
            const h = prof.height * 1.25 * Math.sin(Math.min(1, t / this.totalLife) * Math.PI);
            column.visible = h > 0.1;
            if (column.userData?.mat) {
              column.position.y = 0.05;
              column.scale.set(r * 1.05, Math.max(0.1, h), r * 1.05);
              setMatOp(column.userData.mat, 0.94 * fade, time);
            } else {
              column.position.y = h * 0.5; column.scale.set(r * 0.52, Math.max(0.1, h), r * 0.52); column.material.opacity = 0.58 * fade;
            }
            if (nb3Vortex) { nb3Vortex.material.opacity = 0.9 * fade; nb3Vortex.rotation.y = reduceMotion ? 0 : time * 3.2; }
            for (const sp of nb3Sprites) {
              sp.g.visible = h > 0.1;
              const fl = reduceMotion ? 1 : 0.86 + 0.22 * Math.sin(time * 18 + sp.phase);
              sp.g.scale.set(sp.w * fade, Math.max(0.05, sp.h * (h / (prof.height * 1.25)) * fl), sp.w * fade);
              setMatOp(sp.mat, 0.92 * fade);
            }
            particles.count = pData.length;
            particles.material.opacity = 0.85 * fade;
            pData.forEach((p, i) => {
              const d = p.speed * t;
              const y = Math.max(0.06, p.vy * t - 9.8 * t * t);
              stamp.position.set(Math.cos(p.a) * d, y, Math.sin(p.a) * d);
              stamp.scale.setScalar(p.size * Math.max(0.05, fade));
              stamp.updateMatrix();
              particles.setMatrixAt(i, stamp.matrix);
            });
            particles.instanceMatrix.needsUpdate = true;
          } else if (particles) {
            // venom bubbling caustic acid pool + toxic plumes
            if (nb3Vortex) { nb3Vortex.material.opacity = 0.92 * fade; nb3Vortex.rotation.y = reduceMotion ? 0 : time * 2.2; }
            for (const sp of nb3Sprites) {
              sp.g.visible = fade > 0.02;
              const fl = reduceMotion ? 1 : 0.78 + 0.3 * Math.sin(time * 12 + sp.phase);
              sp.g.scale.set(sp.w * fade, sp.h * easeOut * fade * fl, sp.w * fade);
              setMatOp(sp.mat, 0.82 * fade);
            }
            particles.count = pData.length;
            particles.material.opacity = 0.88 * fade;
            pData.forEach((p, i) => {
              const cyc = (t * 2.1 + p.phase) % 1;
              stamp.position.set(Math.cos(p.a) * p.rad, 0.08 + cyc * 1.15, Math.sin(p.a) * p.rad);
              stamp.scale.setScalar(p.size * Math.sin(cyc * Math.PI) * fade);
              stamp.updateMatrix();
              particles.setMatrixAt(i, stamp.matrix);
            });
            particles.instanceMatrix.needsUpdate = true;
          }
          this.burstDone = true;
        },
        dispose() {
          for (const m of mats) m.dispose();
          if (particles?.dispose) particles.dispose();
          if (spires?.dispose) spires.dispose();
        },
      };
      return obj;
    }

    // Harmless background sky lightning for stormy Stormwall City ambience.
    function createAmbientBolt(x, z) {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const rig = buildBoltRig(g, 42, 12, 0x7aeaff, 0xffffff, 0.38);
      rig.update(1, true);
      return {
        group: g,
        life: 0.34,
        total: 0.34,
        tick: 0,
        update(dt) {
          this.life -= dt;
          if (this.life <= 0) return false;
          const intensity = Math.pow(this.life / this.total, 0.65);
          if ((this.tick -= dt) <= 0) {
            this.tick = 0.05;
            rig.update(intensity, true);
          }
          return true;
        },
        dispose() { rig.mats.forEach(m => m.dispose()); },
      };
    }

    return { create, createAmbientBolt };
  }

  const api = { PROFILES, resolveStyle, boltPath, createRuntime };
  root.HazardVFX = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
