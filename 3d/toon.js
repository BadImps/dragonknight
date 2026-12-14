'use strict';
/* ============================================================
   Toon — cel-shaded material conversion for the whole game.
   Keeps textures/normal maps but swaps PBR lighting for stepped
   gradient lighting, plus optional inverted-hull ink outlines.
   ============================================================ */
window.Toon = (() => {
  let gradient = null;
  const converted = new WeakMap();

  function init() {
    if (gradient) return gradient;
    const steps = [52, 124, 196, 255];
    const data = new Uint8Array(steps.length * 4);
    steps.forEach((v, i) => { data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v; data[i * 4 + 3] = 255; });
    gradient = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
    gradient.magFilter = gradient.minFilter = THREE.NearestFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
    return gradient;
  }

  function toonMaterial(mat) {
    if (!mat || converted.has(mat)) return converted.get(mat);
    // Basic/unlit materials (eyes, glow, projectiles) stay unlit.
    if (mat.isMeshBasicMaterial || mat.isMeshToonMaterial) { converted.set(mat, mat); return mat; }
    const m = new THREE.MeshToonMaterial({
      color: mat.color ? mat.color.clone() : new THREE.Color(0xffffff),
      map: mat.map || null,
      gradientMap: init(),
      lightMap: mat.lightMap || null,
      aoMap: mat.aoMap || null,
      emissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
      emissiveIntensity: mat.emissiveIntensity !== undefined ? mat.emissiveIntensity : 1,
      emissiveMap: mat.emissiveMap || null,
      bumpMap: mat.bumpMap || null,
      bumpScale: mat.bumpScale !== undefined ? mat.bumpScale : 1,
      normalMap: mat.normalMap || null,
      normalScale: mat.normalScale ? mat.normalScale.clone() : new THREE.Vector2(1, 1),
      transparent: !!mat.transparent,
      opacity: mat.opacity !== undefined ? mat.opacity : 1,
      side: mat.side || THREE.FrontSide,
      depthWrite: mat.depthWrite !== false,
      vertexColors: !!mat.vertexColors,
      skinning: !!mat.skinning,
      morphTargets: !!mat.morphTargets,
      morphNormals: !!mat.morphNormals,
      alphaTest: mat.alphaTest || 0,
      fog: mat.fog !== false,
    });
    if (mat.userData && mat.userData.shader) m.userData.shader = mat.userData.shader;
    converted.set(mat, m);
    return m;
  }

  /* Recolour the Rogue_Hooded clothing texels, not the whole character:
     multiply-tinting a textured material barely changes saturated green,
     while removing the atlas also removes the face and painted details. */
  function blackUniform(map) {
    if (!map || !map.image) return null;
    const image = map.image;
    const canvas = document.createElement('canvas');
    canvas.width = image.width; canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = pixels.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (g > 45 && g > r * 1.17 && g > b * 1.08) {
        const shade = Math.max(12, Math.min(48, Math.round(g * 0.23)));
        d[i] = shade; d[i + 1] = shade + 1; d[i + 2] = shade + 5;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = map.encoding;
    tex.flipY = map.flipY;
    tex.wrapS = map.wrapS; tex.wrapT = map.wrapT;
    tex.repeat.copy(map.repeat);
    tex.magFilter = map.magFilter; tex.minFilter = map.minFilter;
    tex.needsUpdate = true;
    return tex;
  }

  /* Convert every material under a root to toon materials. */
  function applyToObject(root) {
    if (!root) return root;
    root.traverse(o => {
      if (!o.isMesh && !o.isSkinnedMesh) return;
      if (Array.isArray(o.material)) o.material = o.material.map(toonMaterial);
      else o.material = toonMaterial(o.material);
      if (o.isSkinnedMesh) {
        for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
          mat.skinning = true; mat.needsUpdate = true;
        }
      }
    });
    return root;
  }

  /* Inverted-hull outline. Skinned meshes share the original skeleton so
     the ink follows every animation. Used for the hero and dragon bosses. */
  function addOutlines(root, thickness) {
    const ink = new THREE.MeshBasicMaterial({
      color: 0x0a0810, side: THREE.BackSide, depthWrite: true, fog: true
    });
    const skinnedInk = ink.clone();
    skinnedInk.skinning = true;
    const t = thickness || 0.025;
    const outlines = [];
    const originals = [];
    root.traverse(o => { if (o.isMesh || o.isSkinnedMesh) originals.push(o); });
    for (const o of originals) {
      if (!o.geometry || !o.visible || (o.material && o.material.transparent)) continue;
      let shell;
      if (o.isSkinnedMesh) {
        shell = new THREE.SkinnedMesh(o.geometry, skinnedInk);
        shell.bind(o.skeleton, o.bindMatrix);
      } else {
        shell = new THREE.Mesh(o.geometry, ink);
      }
      shell.position.copy(o.position);
      shell.rotation.copy(o.rotation);
      shell.quaternion.copy(o.quaternion);
      shell.scale.copy(o.scale).multiplyScalar(1 + t);
      shell.renderOrder = -1;
      shell.castShadow = false;
      shell.receiveShadow = false;
      shell.userData.isInk = true;
      (o.parent || root).add(shell);
      outlines.push(shell);
    }
    return outlines;
  }

  return { init, toonMaterial, applyToObject, addOutlines, blackUniform, get gradient() { return gradient; } };
})();
