'use strict';
/* ============================================================
   CreatureFactory — low-poly animals with hand-animated gaits.
   Returns the same shape as makeCharacter so the enemy AI can
   drive them without special cases.
   ============================================================ */
window.CreatureFactory = (() => {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  function part(geo, mat, parent, pos, scale) {
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(pos);
    if (scale) m.scale.set(scale.x, scale.y, scale.z);
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  function create(type) {
    const bear = type === 'bear';
    const root = new THREE.Group();
    const wrap = new THREE.Group();
    wrap.add(root);
    const mats = [];
    let furMat = new THREE.MeshStandardMaterial({ color: bear ? 0xf1f6f8 : 0xeaf2f6, roughness: 0.94, flatShading: true });
    const shadeMat = new THREE.MeshStandardMaterial({ color: bear ? 0xd3e2e9 : 0xc8dce6, roughness: 0.95, flatShading: true });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c262c, roughness: 0.7 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x6ad8ff });
    mats.push(furMat, shadeMat, darkMat, eyeMat);

    const scale = bear ? 1.0 : 0.68;
    const bodyY = bear ? 1.05 : 0.74;
    const body = part(new THREE.SphereGeometry(1, 14, 10), furMat, root, V3(0, bodyY, 0),
      V3(bear ? 0.86 : 0.58, bear ? 0.63 : 0.42, bear ? 1.25 : 0.92));

    // head + muzzle
    const head = new THREE.Group();
    head.position.set(0, bodyY + (bear ? 0.52 : 0.38), bear ? 1.05 : 0.78);
    root.add(head);
    part(new THREE.SphereGeometry(1, 12, 9), furMat, head, V3(0, 0, 0),
      V3(bear ? 0.52 : 0.36, bear ? 0.46 : 0.32, bear ? 0.5 : 0.38));
    part(new THREE.SphereGeometry(1, 10, 8), shadeMat, head, V3(0, -0.15, bear ? 0.42 : 0.32),
      V3(bear ? 0.3 : 0.21, bear ? 0.22 : 0.15, bear ? 0.35 : 0.26));
    part(new THREE.SphereGeometry(0.09, 8, 6), darkMat, head, V3(0, -0.11, bear ? 0.74 : 0.56));
    for (const s of [-1, 1]) {
      part(new THREE.SphereGeometry(0.085, 8, 6), eyeMat, head, V3(s * (bear ? 0.25 : 0.18), 0.1, bear ? 0.38 : 0.3));
      part(new THREE.ConeGeometry(bear ? 0.18 : 0.14, bear ? 0.3 : 0.26, 6), furMat, head,
        V3(s * (bear ? 0.36 : 0.25), bear ? 0.42 : 0.3, -0.04));
    }

    // tail
    const tail = part(new THREE.SphereGeometry(1, 10, 8), furMat, root,
      V3(0, bodyY + 0.08, bear ? -1.28 : -1.0),
      V3(bear ? 0.22 : 0.14, bear ? 0.22 : 0.14, bear ? 0.36 : 0.5));

    // four animated legs
    const legs = [];
    const lx = bear ? 0.56 : 0.38, lz = bear ? 0.82 : 0.62;
    for (const s of [-1, 1]) {
      for (const f of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(s * lx, bodyY - 0.15, f * lz);
        root.add(pivot);
        part(new THREE.CylinderGeometry(bear ? 0.19 : 0.11, bear ? 0.22 : 0.13, bodyY - 0.1, 7),
          furMat, pivot, V3(0, -(bodyY - 0.1) / 2, 0));
        part(new THREE.SphereGeometry(1, 8, 6), shadeMat, pivot,
          V3(0, -(bodyY - 0.08), 0.08), V3(bear ? 0.26 : 0.15, 0.1, bear ? 0.32 : 0.2));
        legs.push({ pivot, phase: (s * f > 0 ? 0 : Math.PI) });
      }
    }
    root.scale.setScalar(scale);
    if (window.Toon) {
      window.Toon.applyToObject(root);
      furMat = window.Toon.toonMaterial(furMat);
    }

    let t = 0, flash = 0, dead = false, fall = 0;
    function update(dt) {
      dt = Math.min(dt || 0, 0.1);
      t += dt;
      if (flash > 0) {
        flash -= dt;
        const on = flash > 0;
        furMat.emissive.setHex(on ? 0x664444 : 0x000000);
      }
      if (dead) {
        fall = Math.min(1, fall + dt * 2.4);
        root.rotation.z = fall * 1.35;
        root.position.y = -fall * 0.25;
        return;
      }
      const gait = Math.sin(t * (bear ? 5.2 : 8.2));
      for (const leg of legs) leg.pivot.rotation.x = Math.sin(t * (bear ? 5.2 : 8.2) + leg.phase) * (bear ? 0.38 : 0.55);
      body.position.y = bodyY + Math.abs(gait) * 0.035;
      head.rotation.y = Math.sin(t * 1.6) * 0.12;
      tail.rotation.y = Math.sin(t * 3.2) * 0.22;
    }
    function hurt() { flash = 0.12; }
    function die() { dead = true; }
    function dispose() {
      root.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
      mats.forEach(m => m.dispose());
    }
    return { wrap, root, mixer: null, actions: {}, update, hurt, die, dispose };
  }
  return { create };
})();
