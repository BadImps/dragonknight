'use strict';
// Keep the original rig visible until every requested piece is ready.
window.KnightGear = (() => {
  const models = new URL('models/knight/',document.currentScript.src);
  const active = new WeakMap();
  const slot = a => a==='head'?3:a==='cape'?7:/foot|leg/.test(a)?4:
    /^(hand|lowerarm)/.test(a)?6:/^(blade|shield)$/.test(a)?0:1;
  function design(hero,item) {
    if(!item)return;
    const weapon=item.slot===0;
    const db=weapon?GearDB.weapons.classic:GearDB.sets.classic;
    const type=Equipment.allowedWeaponsFor(hero)[0];
    const choices=db.filter(x=>x.tier===item.tier && (!weapon||x.weaponType===type));
    if(!choices.length)return;
    const chosen=choices.find(x=>x.id===(weapon?item.id:item.setId)) ||
      choices[(Number(item.element)||0)%choices.length];
    return (weapon?'W':'S')+String(db.indexOf(chosen)).padStart(2,'0');
  }
  function release(root) {
    const old=active.get(root);
    if(!old)return;
    active.delete(root);
    for(const [o,v] of old.hidden){
      o.visible=v;
      if(o.userData.dkOutline)o.userData.dkOutline.visible=v;
    }
    for(const part of old.parts){
      part.parent?.remove(part);
      part.traverse(m=>{
        if(!m.isMesh)return;
        m.geometry.dispose();m.material.map?.dispose();m.material.dispose();
      });
    }
  }
  async function paint(root,hero){
    release(root);
    if(hero?.loadout!=='classic'||!root.getObjectByName('Knight_Body'))return;
    const selected={};
    for(const i of [0,1,3,4,6,7]){
      const key=design(hero,Equipment.equipped(hero,i));
      if(key)selected[i]=key;
    }
    const keys=[...new Set(Object.values(selected))];
    if(!keys.length)return;
    const state={hidden:[],parts:[]};
    active.set(root,state);
    try{
      const loader=new THREE.GLTFLoader();
      const files=await Promise.all(keys.map(key=>new Promise((ok,fail)=>
        loader.load(new URL(key+'.glb?v=1',models).href,ok,undefined,fail))));
      if(active.get(root)!==state)return;
      const bones={};
      root.traverse(o=>{bones[o.name.replace(/[^a-z]/gi,'').toLowerCase()]=o});
      for(const file of files)for(const part of [...file.scene.children]){
        const {anchor:a,item}=part.userData;
        if(selected[slot(a)]!==item)continue;
        const bone=bones[({blade:'handslotr',shield:'handslotl',cape:'chest'}[a]||a)];
        if(!bone)throw Error('Missing Knight joint '+a);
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
        });
        bone.add(part);state.parts.push(part);
      }
      root.traverse(o=>{
        if(!o.isMesh)return;
        const n=o.name;
        if((selected[0]&&/Sword|Shield/.test(n))||(selected[1]&&n==='Knight_Body')||
           (selected[3]&&/^(Knight_Head|Knight_Helmet|WarbandPortrait)$/.test(n))||
           (selected[4]&&/^Knight_Leg/.test(n))||(selected[7]&&n==='Knight_Cape')||
           (selected[1]&&selected[6]&&/^Knight_Arm/.test(n))){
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
