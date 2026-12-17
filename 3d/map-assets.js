'use strict';
/* ============================================================
   GameMapAssets — authored cel-shaded battlefield props.

   The six maps are procedural at heart. This module adds the
   hand-authored Quaternius low-poly set (CC0) that replaces the
   old boxes/cones with real trees, houses, landmarks and props.

   Every GLB is:
     - baked to one vertex-coloured geometry per prop (one draw call),
     - normalised to stand on y = 0 with its feet at the origin,
     - converted to MeshToonMaterial (project cel style),
     - placed through InstancedMesh so 100 trees cost one call,
     - optionally given an inverted-hull ink outline.

   If a file cannot be loaded the maps fall back to their
   procedural geometry; gameplay is never blocked by art.
   ============================================================ */
window.GameMapAssets = (() => {
  const BASE = 'models/world/';
  const MANIFEST = {
    // woodland + ground cover
    tree1: 'nature/Tree1.glb',
    tree2: 'nature/Tree2.glb',
    tree3: 'nature/Tree3.glb',
    tree4: 'nature/Tree4.glb',
    bush1: 'nature/Bush1.glb',
    bush2: 'nature/Bush2.glb',
    bush3: 'nature/Bush3.glb',
    rock1: 'nature/Rock1.glb',
    rock2: 'nature/Rock2.glb',
    rock3: 'nature/Rock3.glb',
    flower1: 'nature/Flower1.glb',
    flower2: 'nature/Flower2.glb',
    cactus1: 'nature/Cactus1.glb',
    cactus2: 'nature/Cactus2.glb',
    palm: 'nature/PalmTree.glb',
    pine: 'nature/PineTree.glb',
    mountainGroup: 'nature/MountainGroup.glb',
    mountainSingle: 'nature/MountainSingle.glb',
    // villages + village trades
    house1: 'village/House1.glb',
    house2: 'village/House2.glb',
    house3: 'village/House3.glb',
    house4: 'village/House4.glb',
    inn: 'village/Inn.glb',
    well: 'village/Well.glb',
    market: 'village/MarketStand.glb',
    blacksmith: 'village/Blacksmith.glb',
    sawmill: 'village/Sawmill.glb',
    fence: 'village/Fence.glb',
    cart: 'village/Cart.glb',
    barrel: 'village/Barrel.glb',
    crate: 'village/Crate.glb',
    bonfire: 'village/Bonfire.glb',
    windmill: 'village/Windmill.glb',
    // city
    city1: 'city/Building1.glb',
    city2: 'city/Building2.glb',
    city3: 'city/Building3.glb',
    city4: 'city/Building4.glb',
    bellTower: 'city/BellTower.glb',
    // castle
    largeTower: 'castle/LargeTower.glb',
    watchtower: 'castle/Watchtower.glb',
    wall: 'castle/Wall.glb',
    gothicWindow: 'castle/WindowGothic.glb',
    banner: 'castle/Banner.glb',
    column: 'castle/Column.glb',
    columnBroken: 'castle/ColumnBroken.glb',
    torch: 'castle/Torch.glb',
    // desert
    temple: 'desert/Temple.glb',
    shrine: 'desert/Shrine.glb',
    desertHouse: 'desert/HouseA.glb',
    // stormwall waterfront
    dock: 'storm/Dock.glb',
    vikingBoat: 'storm/VikingBoat.glb',
    // winterfell
    crystal1: 'winter/Crystal1.glb',
    crystal3: 'winter/Crystal3.glb',
    crystal5: 'winter/Crystal5.glb',
    // forge
    mine: 'forge/Mine.glb',
  };

  const assets = new Map();
  let loader = null;
  let loadPromise = null;
  let ready = false;

  const WHITE = new THREE.Color(0xffffff);

  function isGlowMaterial(mat, name) {
    if (/window|fire|flame|lava|glow/i.test(name)) return true;
    if (mat.emissive && (mat.emissive.r + mat.emissive.g + mat.emissive.b) > 0.15) return true;
    return false;
  }

  function glowColor(name) {
    if (/window/i.test(name)) return new THREE.Color(0xffc266);
    if (/fire|flame|lava/i.test(name)) return new THREE.Color(0xff7a24);
    return new THREE.Color(0xffd27a);
  }

  /* Bake a material's flat colour (and any authored vertex colours) into
     the geometry so every prop can be drawn as a single mesh. */
  function colorize(geometry, material) {
    const pos = geometry.getAttribute('position');
    if (!pos) return;
    const source = material && material.color ? material.color.clone() : WHITE.clone();
    // The original material groups survive here, before batching. Preserve
    // contrast between terracotta shingles, lime plaster and dark beams.
    const name = material?.name || '';
    if (/RoofTiles_Red/i.test(name)) source.setRGB(.47, .085, .039);
    else if (/RoofTiles/i.test(name)) source.setRGB(.048, .16, .22);
    else if (/Plaster/i.test(name)) source.setRGB(.69, .53, .32);
    else if (/Fabric/i.test(name)) source.setRGB(.92, .74, .43);
    else if (/Leaves/i.test(name)) source.setRGB(.17, .44, .068);
    const masonry = /Wood|Plaster|Stone|Roof|Rock/i.test(name);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    const span = Math.max(.001, box.max.y - box.min.y);
    const authored = geometry.getAttribute('color');
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      let r = source.r, g = source.g, b = source.b;
      if (authored) {
        r *= authored.getX(i); g *= authored.getY(i); b *= authored.getZ(i);
      }
      const height = (pos.getY(i) - box.min.y) / span;
      const grain = Math.sin((pos.getX(i) * 72 + pos.getZ(i) * 113 + pos.getY(i) * 47) / span);
      const wash = masonry ? .75 + .32 * height + grain * .085 : .74 + .38 * height;
      colors[i * 3] = r * wash; colors[i * 3 + 1] = g * wash; colors[i * 3 + 2] = b * wash;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  /* Blend the baked vertex colours toward a biome tint. A plain multiply can
     only darken a hue (bright green stays green), so a wash is what lets snow
     frost the pines and Castleville mute its foliage. */
  function washGeometry(geometry, target, amount) {
    const attr = geometry.getAttribute('color');
    if (!attr || !amount) return;
    const a = Math.max(0, Math.min(1, amount));
    for (let i = 0; i < attr.count; i++) {
      attr.setXYZ(i,
        attr.getX(i) + (target.r - attr.getX(i)) * a,
        attr.getY(i) + (target.g - attr.getY(i)) * a,
        attr.getZ(i) + (target.b - attr.getZ(i)) * a);
    }
    attr.needsUpdate = true;
  }

  /* Keep the attributes that matter for a static cel prop. Textures are
     not used by this pack, so UVs and tangents only bloat the merge. */
  function cleanGeometry(source, matrix) {
    const geo = source.clone();
    if (matrix) geo.applyMatrix4(matrix);
    for (const name of Object.keys(geo.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'color') geo.deleteAttribute(name);
    }
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    return geo;
  }

  // The source leaves are split at every flat face. Weld only their normals
  // so the toon ramp follows each crown without softening angular branches.
  function softenLeaves(geometry) {
    const { position, normal } = geometry.attributes;
    const totals = new Map(), normals = [];
    for (let i = 0; i < position.count; i++) {
      const key = [position.getX(i), position.getY(i), position.getZ(i)]
        .map(x => Math.round(x * 10000)).join(',');
      if (!totals.has(key)) totals.set(key, new THREE.Vector3());
      const sum = totals.get(key);
      sum.x += normal.getX(i); sum.y += normal.getY(i); sum.z += normal.getZ(i);
      normals.push(sum);
    }
    for (const sum of totals.values()) sum.normalize();
    normals.forEach((n, i) => normal.setXYZ(i, n.x, n.y, n.z));
  }

  /* Expand a geometry along its normals for the inverted-hull outline. */
  function hullGeometry(geo, thickness) {
    const hull = geo.clone();
    const pos = hull.getAttribute('position');
    const nor = hull.getAttribute('normal');
    if (!pos || !nor) return hull;
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i,
        pos.getX(i) + nor.getX(i) * thickness,
        pos.getY(i) + nor.getY(i) * thickness,
        pos.getZ(i) + nor.getZ(i) * thickness);
    }
    pos.needsUpdate = true;
    hull.computeBoundingSphere();
    return hull;
  }

  function toonBody() {
    const mat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      vertexColors: true,
      gradientMap: window.Toon ? window.Toon.init() : null,
      fog: true,
    });
    return mat;
  }

  function glowBody() {
    return new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      fog: true,
    });
  }

  /* Bake a loaded GLB into one vertex-coloured body plus an unlit glow
     shell for windows, fire and lava. */
  function prepare(gltf) {
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const body = [];
    const glow = [];
    root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (Array.isArray(o.material)) return;
      const name = (o.material && o.material.name) || '';
      const geo = cleanGeometry(o.geometry, o.matrixWorld);
      if (/^Leaves$/i.test(name)) softenLeaves(geo);
      if (isGlowMaterial(o.material || {}, name)) {
        const base = glowColor(name);
        const pos = geo.getAttribute('position');
        if (!pos) { geo.dispose(); return; }
        const colors = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
          colors[i * 3] = base.r; colors[i * 3 + 1] = base.g; colors[i * 3 + 2] = base.b;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        glow.push(geo);
      } else {
        colorize(geo, o.material);
        body.push(geo);
      }
    });
    if (!body.length && !glow.length) return null;

    const utils = window.THREE.BufferGeometryUtils;
    const merge = list => {
      if (!list.length) return null;
      if (list.length === 1) return list[0];
      const merged = utils.mergeBufferGeometries(list, false);
      for (const g of list) if (g !== merged) g.dispose();
      return merged;
    };

    const bodyGeo = merge(body);
    const glowGeo = merge(glow);

    // One origin and one scale for the whole prop: feet on the ground,
    // centred on its footprint so collision radii are predictable.
    const box = new THREE.Box3();
    const tmp = new THREE.Box3();
    for (const geo of [bodyGeo, glowGeo]) {
      if (!geo) continue;
      geo.computeBoundingBox();
      tmp.copy(geo.boundingBox);
      box.union(tmp);
    }
    const centerX = (box.min.x + box.max.x) / 2;
    const centerZ = (box.min.z + box.max.z) / 2;
    for (const geo of [bodyGeo, glowGeo]) {
      if (geo) geo.translate(-centerX, -box.min.y, -centerZ);
    }
    const height = Math.max(0.001, box.max.y - box.min.y);
    const radius = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
    const ink = height * 0.005;

    const parts = [];
    if (bodyGeo) {
      const material = toonBody();
      parts.push({ geometry: bodyGeo, material, hull: hullGeometry(bodyGeo, ink), glow: false });
    }
    if (glowGeo) {
      parts.push({ geometry: glowGeo, material: glowBody(), hull: null, glow: true });
    }
    return { parts, height, radius };
  }

  function loadOne(key, path) {
    return new Promise(resolve => {
      loader.load(BASE + path + '?v=1', gltf => {
        try {
          const asset = prepare(gltf);
          if (asset) assets.set(key, asset);
        } catch (error) {
          console.warn('Map asset failed: ' + path, error);
        }
        resolve();
      }, undefined, error => {
        console.warn('Map asset unavailable: ' + path, error);
        resolve();
      });
    });
  }

  function preload() {
    if (loadPromise) return loadPromise;
    if (typeof THREE === 'undefined' || !THREE.GLTFLoader) {
      ready = true;
      loadPromise = Promise.resolve();
      return loadPromise;
    }
    loader = new THREE.GLTFLoader();
    loadPromise = Promise.all(Object.entries(MANIFEST).map(([key, path]) => loadOne(key, path)))
      .then(() => { ready = true; });
    return loadPromise;
  }

  function has(key) {
    return assets.has(key);
  }

  function info(key) {
    return assets.get(key) || null;
  }

  /* Place a batch of one asset. items: { x, z, y?, h?, s?, rot?, sx?, sy?, sz?, color? }.
     h is the desired world height; s is a direct uniform scale.
     options: { tint, wash, shade, outline, outlineColor, shadow, variation }. */
  function place(root, key, items, options) {
    const asset = assets.get(key);
    if (!asset || !items || !items.length) return null;
    const opt = options || {};
    const tint = opt.tint ? new THREE.Color(opt.tint).convertSRGBToLinear() : null;
    const variation = opt.variation !== undefined ? opt.variation : 0.045;
    const group = new THREE.Group();
    group.name = 'map-asset-' + key;
    group.userData.assetKey = key;
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();

    const writeMatrices = mesh => {
      items.forEach((item, i) => {
        const s = item.s !== undefined ? item.s
          : item.h !== undefined ? item.h / asset.height : 1;
        pos.set(item.x, item.y || 0, item.z);
        q.setFromAxisAngle(up, item.rot || 0);
        scale.set(s * (item.sx || 1), s * (item.sy || 1), s * (item.sz || 1));
        matrix.compose(pos, q, scale);
        mesh.setMatrixAt(i, matrix);
        if (variation || item.color !== undefined) {
          color.set(item.color !== undefined ? item.color : 0xffffff);
          if (variation) {
            const n = Math.sin(i * 12.9898 + key.length * 78.233) * 43758.5453;
            const noise = n - Math.floor(n);
            color.offsetHSL(0, 0, noise * variation * 2 - variation);
          }
          mesh.setColorAt(i, color);
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };

    for (const part of asset.parts) {
      const geometry = part.geometry.clone();
      const material = part.material.clone();
      if (tint && !part.glow) {
        if (opt.wash) washGeometry(geometry, tint, opt.wash);
        else if (material.color) material.color.multiply(tint);
      }
      // Adjust brightness independently of the tint and leave glow unlit.
      if (opt.shade !== undefined && !part.glow) material.color.multiplyScalar(opt.shade);
      material.vertexColors = true;
      material.needsUpdate = true;
      const mesh = new THREE.InstancedMesh(geometry, material, items.length);
      mesh.castShadow = opt.shadow !== false && !part.glow;
      mesh.receiveShadow = !part.glow;
      mesh.userData.assetKey = key;
      writeMatrices(mesh);
      group.add(mesh);

      if (opt.outline && part.hull) {
        const hull = new THREE.InstancedMesh(part.hull.clone(),
          new THREE.MeshBasicMaterial({
            color: opt.outlineColor !== undefined ? opt.outlineColor : 0x16131c,
            side: THREE.BackSide, fog: true, depthWrite: true,
          }), items.length);
        hull.castShadow = false; hull.receiveShadow = false;
        hull.userData.isInk = true;
        items.forEach((item, i) => {
          const s = item.s !== undefined ? item.s
            : item.h !== undefined ? item.h / asset.height : 1;
          pos.set(item.x, item.y || 0, item.z);
          q.setFromAxisAngle(up, item.rot || 0);
          scale.set(s * (item.sx || 1), s * (item.sy || 1), s * (item.sz || 1));
          matrix.compose(pos, q, scale);
          hull.setMatrixAt(i, matrix);
        });
        hull.instanceMatrix.needsUpdate = true;
        group.add(hull);
      }
    }
    root.add(group);
    return group;
  }

  function dispose() {
    for (const asset of assets.values()) {
      for (const part of asset.parts) {
        part.geometry.dispose();
        part.material.dispose();
        if (part.hull) part.hull.dispose();
      }
    }
    assets.clear();
    loadPromise = null;
    ready = false;
  }

  return {
    MANIFEST, preload, has, info, place, dispose,
    get ready() { return ready; },
    get count() { return assets.size; },
  };
})();
