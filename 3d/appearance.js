'use strict';
// Work on cloned character materials only. Atlas UVs are shared across the five rigs.
window.dressHero = function dressHero(root, look) {
  if (!look) return;
  const { gender, style, hair, skin, armor } = Warband.appearance(look);
  const dye = hex => new THREE.Color(hex).convertSRGBToLinear();
  const complexion = dye(Warband.colors.skin[skin] || '#ffd1a2');
  const cloth = dye(Warband.colors.armor[armor] || '#ffffff');
  const feminine=gender===1;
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
  const mesh = buildPortrait({style,hair,feminine,complexion});
  sculpt.add(mesh);
  return mesh;
};

function buildPortrait({style,hair,feminine,complexion}) {
  const dye = hex => new THREE.Color(hex).convertSRGBToLinear();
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
  part(complexion,0,1.68,.045,feminine?.455:.49,.47,.46);
  if(!feminine)part(complexion,0,1.43,.11,.365,.235,.31);
  else part(dye('#af5758'),0,1.445,.45,.062,.014,.018);
  part(locks,0,1.85,-.05,.54,style===4?.345:.41,.51);
  for (const side of [-1,1]) {
    part(complexion,side*.46,1.6,.02,.09,.12,.09);
    part(dark,side*.18,1.61,.47,.039,.078,.027);
    part(locks,side*.19,1.76,.45,.105,feminine?.016:.029,.03,side*.16);
    if(feminine)part(dark,side*.218,1.668,.468,.045,.012,.015,side*.44);
    if(style===5||style===8){
      part(locks,side*.445,1.58,-.03,.127,.38,.345,side*.07);
      if(style===8)for(let j=0;j<4;j++)
        part(locks,side*(.43+.045*Math.sin(j*2)),1.42-j*.145,-.225,.152,.205,.205,side*.24);
    }
    part(locks,side*.425,1.84,.18,.115,.24,.18,side*.18);
    if (style === 3) for (let i=0; i<5; i++)
      part(i===3 ? dye('#f9b84c') : locks,side*(.48+i*.016),1.66-i*.13,-.085,.113,.13,.121);
  }
  if (style === 2) {
    part(dye('#e6ab42'),0,2.2,-.14,.19,.105,.18);
    part(locks,0,2.33,-.15,.265,.216,.245);
  }
  if(style===5||style===8)part(locks,0,1.53,-.35,.495,style===5?.33:.62,.24);
  if(style===6){
    part(dye('#f5ba55'),0,1.94,-.535,.16,.15,.12);
    for(let j=0;j<5;j++)part(locks,0,1.98-j*.165,-.66-j*.035,.185-j*.018,.215,.165);
  }
  if(style===7)for(let j=0;j<12;j++){
    const a=j*Math.PI/6;
    part(locks,.426*Math.cos(a),1.985+.05*Math.cos(3*a),.405*Math.sin(a),.18,.19,.18);
  }
  if(style===4)for(let j=-2;j<=2;j++)part(locks,j*.159,1.99-.035*Math.abs(j),.294,.146,.121,.139);
  if(style!==4&&style!==7)for (let i=0; i<3; i++) part(locks,(i-1)*.205,1.99+.025*i,.345,.248,.142,.19,
    style===1 ? .55 : (i-1)*.38);
  const geometry = THREE.BufferGeometryUtils.mergeBufferGeometries(parts);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, Toon.toonMaterial(new THREE.MeshStandardMaterial({vertexColors:true})));
  mesh.name = 'WarbandPortrait';
  mesh.castShadow = true;
  return mesh;
};
