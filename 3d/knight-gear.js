'use strict';
// Keep the original rig visible until every requested piece is ready.
window.KnightGear = (() => {
  const models = new URL('models/knight/',document.currentScript.src);
  const warband=new URL('../warband/',models);
  const classes={auric:'Reaver',auricf:'Rogue',scout:'Archer',sentinel:'Mage'};
  const active = new WeakMap();
  const slot = a => a==='head'?3:a==='cape'?7:/foot|leg/.test(a)?4:
    /^(hand|lowerarm)/.test(a)?6:/^(blade|shield|left|right)$/.test(a)?0:1;
  function design(hero,item) {
    if(!item)return;
    const weapon=item.slot===0;
    const db=(weapon?GearDB.weapons:GearDB.sets)[hero.loadout];
    if(!db)return;
    const allowed=Equipment.allowedWeaponsFor(hero);
    const pool=weapon?db.filter(x=>allowed.includes(x.weaponType)&&
      (!allowed.includes(item.weaponType)||x.weaponType===item.weaponType)):db;
    const distance=Math.min(...pool.map(x=>Math.abs(x.tier-item.tier)));
    const choices=pool.filter(x=>Math.abs(x.tier-item.tier)===distance);
    if(!choices.length)return;
    const chosen=choices.find(x=>x.id===(weapon?item.id:item.setId)) ||
      choices[(Number(item.element)||0)%choices.length];
    if(classes[hero.loadout])return classes[hero.loadout]+(weapon?'W':'')+db.indexOf(chosen);
    return (weapon?'W':'S')+String(db.indexOf(chosen)).padStart(2,'0');
  }
  function grip(root,part,name,left,type,bones){
    // Inverse Idle hand-slot rotations shared by the four fantasy skeletons.
    part.quaternion.fromArray(left?[-.561891,-.561880,-.429291,.429276]:
      [-.536178,.536164,.461004,.460994]).normalize();
    part.rotateZ((left?-1:1)*({Rogue:.69,Reaver:.56,Mage:.52,Archer:.28}[name]));
    if(name==='Reaver'?!left:left)part.rotateY(Math.PI);
    if(type==='Crossbow')part.rotateX(1.21);
    if(type==='Longbow'||type==='Shortbow'){
      // Carry the lower limb forward and the string outside the legs.
      part.rotateZ(.54);
      part.rotateX(-1.22);
      part.rotateY(.63);
      part.scale.setScalar(.89);
    }
    const rest=part.quaternion.clone(),update=part.updateMatrixWorld;
    const local=new THREE.Matrix4(),axis=new THREE.Vector3(),pivot=new THREE.Vector3();
    const center=new THREE.Vector3(),target=new THREE.Vector3(),delta=new THREE.Quaternion(),inverse=new THREE.Quaternion();
    const box=new THREE.Box3();
    part.traverse(m=>{if(m.isMesh){m.geometry.computeBoundingBox();box.union(m.geometry.boundingBox)}});
    // Work in rig space after the mixer advances. Pivot around the palm, even on scaled avatars.
    part.updateMatrixWorld=function(force){
      local.copy(root.matrixWorld).invert().multiply(this.parent.matrixWorld);
      pivot.setFromMatrixPosition(local);
      inverse.setFromRotationMatrix(local.extractRotation(local));
      axis.set(0,1,0).applyQuaternion(rest).applyQuaternion(inverse);
      target.copy(axis);
      for(const joint of [bones.head,bones.chest]){
        if(!joint)continue;
        root.worldToLocal(joint.getWorldPosition(center)).sub(pivot);
        const t=THREE.MathUtils.clamp(center.dot(axis),box.min.y,box.max.y);
        if(Math.abs(t)<.12)continue;
        center.addScaledVector(axis,-t);
        const gap=(joint===bones.head?.42:.34)-center.length();
        if(gap>0)target.addScaledVector(center.normalize(),-gap/t);
      }
      target.normalize();
      const clearance=Math.max(0,pivot.y-.055);
      const y=THREE.MathUtils.clamp(target.y,-clearance/Math.max(.001,box.max.y),clearance/Math.max(.001,-box.min.y));
      if(y!==target.y){
        target.y=0;
        if(target.lengthSq()<.001)target.x=left?1:-1;
        target.setLength(Math.sqrt(1-y*y));target.y=y;
      }
      inverse.invert();
      delta.setFromUnitVectors(axis.applyQuaternion(inverse),target.applyQuaternion(inverse));
      this.quaternion.copy(delta).multiply(rest);
      update.call(this,force);
    };
  }
  function dispose(files){
    const images=new Set();
    for(const file of files)for(const part of file)part.traverse(m=>{
      if(!m.isMesh)return;
      m.geometry.dispose();
      const map=m.material.map;
      if(map){images.add(map.image);map.dispose()}
      m.material.dispose();
    });
    if(!THREE.Cache.enabled)for(const image of images)image?.close?.();
  }
  function release(root) {
    const old=active.get(root);
    if(!old)return;
    active.delete(root);
    for(const [o,v] of old.hidden){
      o.visible=v;
      if(o.userData.dkOutline)o.userData.dkOutline.visible=v;
    }
    for(const part of old.parts)part.parent?.remove(part);
    dispose(old.files);
  }
  async function paint(root,hero){
    release(root);
    const name=classes[hero?.loadout];
    const body={Reaver:'Barbarian',Mage:'Mage',Rogue:'Rogue',Archer:'Rogue'}[name]||'Knight';
    if((!name&&hero?.loadout!=='classic')||!root.getObjectByName(body+'_Body'))return;
    const selected={};
    // Slot 3 grants stats only. Leave the original head or custom portrait visible.
    for(const i of [0,1,4,6,7]){
      const key=design(hero,Equipment.equipped(hero,i));
      if(key)selected[i]=key;
    }
    const keys=[...new Set(Object.values(selected))];
    if(!keys.length)return;
    const state={hidden:[],parts:[],files:[]};
    active.set(root,state);
    try{
      const manager=new THREE.LoadingManager();
      // Shared exterior atlases use browser-cached images across outfit changes.
      manager.addHandler(/\.jpg$/i,new THREE.TextureLoader(manager));
      const loader=new THREE.GLTFLoader(manager);
      const results=await Promise.allSettled(keys.map(key=>new Promise((ok,fail)=>
        loader.load(new URL(key+'.glb?v=1',name?warband:models).href,ok,undefined,fail))));
      const files=results.filter(r=>r.status==='fulfilled').map(r=>[...r.value.scene.children]);
      if(active.get(root)!==state){dispose(files);return}
      state.files=files;
      if(files.length!==keys.length)throw results.find(r=>r.status==='rejected').reason;
      const bones={};
      root.traverse(o=>{bones[o.name.replace(/[^a-z]/gi,'').toLowerCase()]=o});
      for(const file of files)for(const part of file){
        const {anchor:a,item}=part.userData;
        const index=slot(a);
        // Each stock arm is one mesh, so fill uncovered joints from the adjacent slot.
        const fallback=name&&/arm|hand/.test(a)?selected[index===6?1:6]:null;
        if((selected[index]||fallback)!==item)continue;
        const bone=bones[({right:'handslotr',left:'handslotl',blade:'handslotr',shield:'handslotl',cape:'chest'}[a]||a)];
        if(!bone)throw Error('Missing gear joint '+a);
        if(a==='left'||a==='right'){
          const weapon=GearDB.weapons[hero.loadout][Number(item.split('W')[1])];
          grip(root,part,name,a==='left',weapon.weaponType,bones);
        }
        if(a==='shield')part.rotation.set(-.78,0,-Math.PI/2);
        if(a.startsWith('foot'))part.rotation.x=-2.375;
        part.traverse(m=>{
          if(!m.isMesh)return;
          const mat=m.material;
          mat.side=THREE.DoubleSide;
          if(mat.map){
            mat.bumpMap=mat.map;mat.bumpScale=.0035;mat.map.anisotropy=4;
            mat.emissiveMap=mat.map;mat.emissive.setHex(0xffffff);mat.emissiveIntensity=.23;
          }else if(mat.name.endsWith('_light')){
            mat.emissive.copy(mat.color);mat.emissiveIntensity=.83;
          }
          window.WorldVisuals?.gear(m,a,Equipment.equipped(hero,index)?.tier||0);
        });
        bone.add(part);state.parts.push(part);
      }
      root.traverse(o=>{
        if(!o.isMesh)return;
        const n=o.name;
        if((selected[0]&&/^(?:.*_Shield|Shield|Sword|1H_|2H_|Mug|Knife|Throwable|Spellbook)/.test(n))||
           (selected[1]&&n===body+'_Body')||
           (selected[4]&&n.startsWith(body+'_Leg'))||(selected[7]&&n===body+'_Cape')||
           ((selected[1]||selected[6])&&n.startsWith(body+'_Arm'))){
          state.hidden.push([o,o.visible]);o.visible=false;
          if(o.userData.dkOutline)o.userData.dkOutline.visible=false;
        }
      });
    }catch(err){
      if(active.get(root)===state)release(root);
      console.warn('Knight gear unavailable',err);
    }
  }
  return {paint,release,design};
})();
