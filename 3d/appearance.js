'use strict';
// Work on cloned character materials only. Atlas UVs are shared across the five rigs.
window.dressHero = function dressHero(root, look) {
  if (!look) return;
  const { style, hair, skin, armor } = Warband.appearance(look);
  const dye = hex => new THREE.Color(hex).convertSRGBToLinear();
  const complexion = dye(Warband.colors.skin[skin] || '#ffd1a2');
  const cloth = dye(Warband.colors.armor[armor] || '#ffffff');
  let head;
  root.traverse(o => {
    if (!o.isMesh) return;
    if (/_Head/.test(o.name)) head = o;
    if (style && /_(Helmet|Hat|Head)/.test(o.name)) o.visible = false;
    if ((!armor && !skin) || !o.material.map || !/_(Body|Arm|Leg|Hat|Helmet|Head)/.test(o.name)) return;
    const mat = o.material, original = mat.onBeforeCompile;
    const dyeArmor = armor && !/_Head$/.test(o.name);
    mat.customProgramCacheKey = () => `warband:${!!skin}:${!!dyeArmor}`;
    mat.onBeforeCompile = shader => {
      original.call(mat, shader);
      shader.uniforms.complexion = { value: complexion };
      shader.uniforms.armorTint = { value: cloth };
      shader.fragmentShader = 'uniform vec3 complexion, armorTint;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>', `#include <color_fragment>
        float shade = dot(diffuseColor.rgb, vec3(.3,.55,.15));
        if (vUv.x < .125 && vUv.y < .25) {
          ${skin ? 'diffuseColor.rgb = complexion * (.4 + shade);' : ''}
        } else {
          ${dyeArmor ? 'diffuseColor.rgb = armorTint * (.18 + 1.6 * shade);' : ''}
        }`);
    };
  });
  if (!style || !head?.skeleton) return;
  const bone = head.skeleton.getBoneByName('head');
  if (!bone) return;
  // Express the sculpt in the rig's rest space, then follow the animated head.
  const sculpt = new THREE.Group();
  sculpt.applyMatrix4(head.skeleton.boneInverses[head.skeleton.bones.indexOf(bone)]);
  bone.add(sculpt);
  const locks = dye(Warband.colors.hair[hair]), dark = dye('#26172a');
  const parts = [];
  function part(color, x, y, z, w, h, depth, tilt = 0) {
    const g = new THREE.SphereGeometry(1, 10, 7).toNonIndexed();
    g.scale(w,h,depth); g.rotateZ(tilt); g.translate(x,y,z);
    const rgb = new Float32Array(g.attributes.position.count * 3);
    for (let i=0; i<rgb.length; i+=3) color.toArray(rgb,i);
    g.setAttribute('color', new THREE.BufferAttribute(rgb,3));
    parts.push(g);
  }
  part(complexion,0,1.68,.045,.49,.47,.46);
  part(locks,0,1.85,-.05,.54,.41,.51);
  for (const side of [-1,1]) {
    part(complexion,side*.46,1.6,.02,.09,.12,.09);
    part(dark,side*.18,1.61,.47,.039,.078,.027);
    part(locks,side*.19,1.76,.45,.105,.024,.03,side*.16);
    part(locks,side*.425,1.84,.18,.115,.24,.18,side*.18);
    if (style === 3) for (let i=0; i<5; i++)
      part(i===3 ? dye('#f9b84c') : locks,side*(.48+i*.016),1.66-i*.13,-.085,.113,.13,.121);
  }
  if (style === 2) {
    part(dye('#e6ab42'),0,2.2,-.14,.19,.105,.18);
    part(locks,0,2.33,-.15,.265,.216,.245);
  }
  for (let i=0; i<3; i++) part(locks,(i-1)*.205,1.99+.025*i,.345,.248,.142,.19,
    style===1 ? .55 : (i-1)*.38);
  const geometry = THREE.BufferGeometryUtils.mergeBufferGeometries(parts);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, Toon.toonMaterial(new THREE.MeshStandardMaterial({vertexColors:true})));
  mesh.name = 'WarbandPortrait';
  mesh.castShadow = true;
  sculpt.add(mesh);
  return mesh;
};
