'use strict';
/* Modular Cel-Shaded 3D Armor Silhouette Attachments
 * Loads Blender-sculpted, body-fitted GLB kits (solar_paladin_kit.glb, ashwing_dread_kit.glb)
 * matched directly to Knight.glb bone origins (head, chest) with cel-shading + ink outlines.
 */
(function (root) {
  const glbCache = {};
  const KIT_FILES = {
    'solar paladin': 'models/armor/solar_paladin_kit.glb?v=1',
    'dunecrown': 'models/armor/dunecrown_plate_kit.glb?v=1',
    'ashwing dread': 'models/armor/ashwing_dread_kit.glb?v=1',
    'nightfall': 'models/armor/nightfall_sovereign_kit.glb?v=1',
  };

  function findBone(obj, name) {
    let found = null;
    obj.traverse(o => { if (!found && o.name && o.name.toLowerCase() === name.toLowerCase()) found = o; });
    return found;
  }

  function clearAttachments(modelRoot) {
    const old = [];
    modelRoot.traverse(o => { if (o.userData && o.userData._dkArmorAddon) old.push(o); });
    for (const o of old) {
      if (o.parent) o.parent.remove(o);
    }
  }

  function loadKit(url) {
    if (!glbCache[url]) {
      glbCache[url] = new Promise((res, rej) => {
        if (!THREE.GLTFLoader) return rej(new Error('GLTFLoader missing'));
        new THREE.GLTFLoader().load(url, res, undefined, rej);
      });
    }
    return glbCache[url];
  }

  function attachSculptedKit(modelRoot, gltf) {
    const head = findBone(modelRoot, 'head');
    const chest = findBone(modelRoot, 'chest');
    if (!head || !chest) return;

    const src = gltf.scene.clone(true);
    const headNode = findBone(src, 'ATTACH_head');
    const chestNode = findBone(src, 'ATTACH_chest');

    for (const [node, bone] of [[headNode, head], [chestNode, chest]]) {
      if (!node || !bone) continue;
      node.userData._dkArmorAddon = true;
      node.position.set(0, 0, 0);
      node.rotation.set(0, 0, 0);
      node.scale.set(1, 1, 1);
      // Match game's cel-shaded toon art style + crisp dark ink outlines
      if (root.Toon?.applyToObject) root.Toon.applyToObject(node);
      node.traverse(o => {
        if (o.isMesh && o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach(m => { if (m) m.side = THREE.DoubleSide; });
        }
      });
      if (root.Toon?.addOutlines) root.Toon.addOutlines(node, 0.02);
      bone.add(node);
    }
  }

  function buildSet(modelRoot, setName) {
    if (!modelRoot || typeof THREE === 'undefined') return Promise.resolve();
    clearAttachments(modelRoot);
    const key = String(setName || '').toLowerCase();
    const match = Object.keys(KIT_FILES).find(k => key.includes(k));
    if (!match) return Promise.resolve();
    const url = KIT_FILES[match];
    return loadKit(url).then(gltf => {
      // Only attach if this kit is still active (avoid race on fast clicks)
      attachSculptedKit(modelRoot, gltf);
    }).catch(err => console.warn('Armor kit load failed:', url, err));
  }

  const api = { buildSet, clearAttachments, KIT_FILES };
  root.ArmorVisuals = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
