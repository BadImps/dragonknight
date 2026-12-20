'use strict';
// The server reads the same roster as the clients. Geometry is built only on first sight.
(function(root){
  const stats={
    thornBoar:{name:'Thorn Boar',home:'highland',role:'Briar charger',weaponLabel:'Curved tusks',blurb:'A moss-backed boar that guards the highland mill trails.',height:1.6,r:.92,hp:76,speed:4.2,damage:12,xp:18,gold:9,tint:'#94ba56'},
    fireWolf:{name:'Fire Wolf',home:'forge',role:'Pack hunter',weaponLabel:'Ember fangs',blurb:'A lean furnace hound with a mane of burning coals.',height:1.6,r:.78,hp:43,speed:5.3,damage:8,xp:13,gold:6,tint:'#ff6729'},
    fireGolem:{name:'Fire Golem',home:'forge',role:'Furnace guard',weaponLabel:'Basalt fists',blurb:'A walking suit of volcanic stone built around a molten heart.',height:3,r:1.34,hp:196,speed:2.35,damage:24,xp:32,gold:18,tint:'#ff9832'},
    sunScorpion:{name:'Sun Scorpion',home:'desert',role:'Dune ambusher',weaponLabel:'Amber pincers',blurb:'The brass plates on its curled tail disappear against the dunes.',height:1.85,r:1.15,hp:116,speed:4,damage:17,xp:23,gold:13,tint:'#f2b654'},
    tideCrab:{name:'Tide Crab',home:'stormwall',role:'Harbour guardian',weaponLabel:'Coral claws',blurb:'A barnacle-armoured crab driven inland by the storm surge.',height:1.55,r:1.3,hp:175,speed:2.9,damage:21,xp:28,gold:16,tint:'#4dc7d6'},
    iceStag:{name:'Glacier Stag',home:'winterfell',role:'Frozen guardian',weaponLabel:'Crystal antlers',blurb:'Its branching antlers glow through the northern blizzard.',height:3,r:1.1,hp:235,speed:4.4,damage:26,xp:36,gold:21,tint:'#8ceaff'},
    duskBat:{name:'Dusk Bat',home:'castleville',role:'Belfry hunter',weaponLabel:'Fangs',blurb:'A winged hunter that nests beneath the dark keep’s spires.',height:1.95,r:.82,hp:58,speed:5.5,damage:11,xp:16,gold:8,tint:'#bc8aff'}
  };
  for(const [id,s] of Object.entries(stats))Object.assign(s,{model:id,creature:id,regional:true});
  const cache=new Map();
  function build(id){
    const groups=[[],[],[]]; // body and two opposing gait groups
    const ink=0x251f33, gold=0xffcf63, bone=0xffedbf, fire=0xff5420, frost=0x73ecff;
    function part(group,color,x,y,z,w,h,d,rot=0,tilt=0,spike=false){
      const shape=spike?new THREE.ConeGeometry(.5,1,5).toNonIndexed():new THREE.DodecahedronGeometry(.5);
      shape.scale(w,h,d).rotateX(tilt).rotateZ(rot).translate(x,y,z);
      const c=new THREE.Color(color).convertSRGBToLinear();
      const rgb=new THREE.Float32BufferAttribute(new Float32Array(shape.attributes.position.count*3),3);
      for(let i=0;i<rgb.count;i++)rgb.setXYZ(i,c.r,c.g,c.b);
      shape.setAttribute('color',rgb);
      groups[group].push(shape);
    }
    const spike=(...args)=>part(...args,true);
    const sides=[-1,1];
    if(id==='fireGolem'){
      part(0,ink,0,1.64,0,1.6,1.65,1.04);
      part(0,fire,0,1.9,.41,.89,.98,.48);
      part(0,gold,0,1.92,.61,.42,.6,.16);
      part(0,0x584052,0,2.58,0,.92,.8,.8);
      part(0,gold,0,2.62,.38,.68,.12,.09);
      for(const s of sides){
        const g=s<0?1:2;
        part(g,ink,s*.42,.55,0,.72,1.12,.78);
        part(g,0x644553,s*.42,.22,.15,.83,.5,1);
        part(0,0x50374a,s*.96,2.12,0,1.02,1.02,1);
        spike(0,fire,s*1.05,2.65,0,.52,.86,.49,-s*.4,0);
        part(3-g,fire,s*1.2,1.55,0,.57,.9,.58);
        part(3-g,ink,s*1.26,1.14,.14,.91,1.04,1);
        for(let k=-1;k<=1;k++)part(3-g,0xab4929,s*1.26+k*.22,1,.55,.23,.52,.26);
      }
    }else if(id==='sunScorpion'||id==='tideCrab'){
      const crab=id==='tideCrab', shell=crab?0x217f99:0xb9522e, edge=crab?0xff7454:gold;
      part(0,shell,0,.67,0,crab?2.1:1.16,.92,1.78);
      for(let i=-1;i<=1;i++)part(0,edge,i*.32,1.08,0,.19,.17,.85);
      for(const s of sides){
        for(let i=0;i<3;i++){
          const g=(i%2===0)===(s>0)?1:2;
          part(g,ink,s*.91,.5,i*.51,1.29,.24,.29,s*.19);
          spike(g,shell,s*1.52,.35,i*.51,.34,.87,.35,Math.PI+s*.48,0);
        }
        part(0,ink,s*.31,1,.62,.29,.46,.26);
        part(0,bone,s*.31,1.13,.72,.2,.2,.18);
        const arm=s===1?1:2;
        part(arm,shell,s*.89,.69,.92,.49,.56,1.26);
        part(arm,edge,s*1.05,.91,1.38,.79,.77,.89);
        for(const k of sides)spike(arm,edge,s*1.05+k*.21,.95,1.84,.34,.79,.37,-k*.17,1.57);
      }
      if(crab){
        for(const s of sides)spike(0,frost,s*.77,1.14,-.15,.49,.76,.42,-s*.43,0);
      }else{
        for(let i=0;i<7;i++)part(0,i%2?gold:shell,0,.75+Math.sin(i*.44)*1.16,-.58-Math.cos(i*.44)*.84,.42,.49,.51);
        spike(0,ink,0,1.16,.36,.36,.65,.4,0,2.65);
      }
    }else if(id==='duskBat'){
      part(0,ink,0,1.22,0,.72,1.02,.72);
      part(0,0x643575,0,1.58,.18,.81,.68,.63);
      for(const s of sides){
        spike(0,0xba6fff,s*.28,1.98,.12,.3,.65,.26,-s*.28,0);
        part(0,0xff546d,s*.17,1.62,.46,.21,.11,.11,s*.24);
        spike(0,bone,s*.12,1.32,.42,.09,.26,.09,Math.PI,0);
        const g=s>0?1:2;
        part(g,ink,s*.92,1.68,0,1.74,.2,.21,s*.28);
        for(let i=0;i<3;i++)spike(g,i%2?0x78329d:0x974abe,s*(.61+i*.47),1.24+i*.16,0,.93,1.19-i*.13,.23,Math.PI+s*.23,0);
      }
    }else{
      const stag=id==='iceStag', boar=id==='thornBoar';
      const hide=stag?0x4276a4:boar?0x65402c:0x482434, accent=stag?frost:boar?0x93b742:fire;
      const y=stag?1.32:.81, head=y+(stag?.72:boar?.03:.3);
      part(0,hide,0,y,0,boar?1.34:.9,boar?1.16:.94,2.03);
      part(0,hide,0,(y+head)/2,.76,.79,stag?1.43:1,.89,0,.4);
      part(0,hide,0,head,1.09,.83,.79,.85);
      part(0,boar?0xba7953:ink,0,head-.11,1.51,.56,.41,.59);
      for(const s of sides){
        for(const k of sides){
          const g=k===s?1:2;
          part(g,hide,s*.29,y*.55,k*.65,.34,y*1.13,.42);
          part(g,ink,s*.29,.12,k*.65+.06,.36,.26,.49);
        }
        part(0,stag?frost:gold,s*.25,head+.06,1.41,.14,.11,.12);
        spike(0,hide,s*.28,head+.39,.98,.32,.56,.37,-s*.22,-.2);
        if(stag){
          part(0,frost,s*.49,2.64,.9,.15,1.14,.19,-s*.55);
          for(let i=0;i<3;i++)spike(0,bone,s*(.44+i*.22),2.83+i*.13,.91,.16,.63,.2,-s*.14,0);
        }else if(boar)spike(0,bone,s*.36,head,1.48,.19,.72,.19,-s*.46,.2);
      }
      for(let i=0;i<6;i++)spike(0,i%2||boar||stag?accent:gold,0,y+.5,.75-i*.29,.45,.89-i*.08,.56,0,-.48);
      if(!boar)spike(0,accent,0,y+.2,-1.11,.41,1.04,.53,0,-.92);
    }
    const meshes=groups.map(parts=>THREE.BufferGeometryUtils.mergeBufferGeometries(parts));
    const box=new THREE.Box3();
    for(const geo of meshes){geo.computeBoundingBox();box.union(geo.boundingBox);}
    const scale=stats[id].height/box.max.y;
    for(const geo of meshes)geo.scale(scale,scale,scale);
    return meshes;
  }
  function create(id){
    if(!cache.has(id))cache.set(id,build(id));
    const wrap=new THREE.Group(), root=new THREE.Group();
    wrap.add(root);
    const mat=new THREE.MeshToonMaterial({vertexColors:true});
    const parts=cache.get(id).map(geo=>{
      const mesh=new THREE.Mesh(geo,mat);
      mesh.castShadow=true;
      root.add(mesh);
      return mesh;
    });
    let phase=0,fall=0;
    return {wrap,root,actions:{},lastX:0,lastZ:0,
      die(){fall=.001;},
      update(dt){
        phase+=dt*stats[id].speed*2.4;
        const step=Math.sin(phase);
        root.position.y=(id==='duskBat'?.15:.045)*(1+step);
        for(let i=1;i<=2;i++){
          const swing=(i===1?1:-1)*step;
          if(id==='duskBat')parts[i].rotation.z=swing*.46;
          else {parts[i].position.z=swing*.16;parts[i].position.y=Math.max(0,swing)*.12;}
        }
        if(fall){fall+=dt;root.scale.setScalar(Math.max(0,1-fall*1.6));}
      },
      dispose(){wrap.parent?.remove(wrap);mat.dispose();}
    };
  }
  const files={
    thornBoar:'ThornBoar',fireWolf:'FireWolf',fireGolem:'FireGolem',sunScorpion:'SunScorpion',
    tideCrab:'TideCrab',iceStag:'GlacierStag',duskBat:'DuskBat'
  };
  const templates=new Map();
  async function preload(load){
    await Promise.all(Object.entries(files).map(async ([id,file])=>{
      try{
        const {scene:model,animations}=await load('models/fantasy/creatures/'+file+'.glb');
        const clips=Object.fromEntries(animations.map(clip=>[clip.name,clip]));
        if(!clips.Idle || !clips.Walk || !clips.Attack || !clips.Death)throw Error('Incomplete rig');
        model.traverse(o=>{if(o.isMesh)o.castShadow=true;});
        Toon.applyToObject(model);
        const box=new THREE.Box3().setFromObject(model);
        const scale=stats[id].height/(box.max.y-box.min.y);
        model.scale.multiplyScalar(scale);
        model.position.y-=box.min.y*scale;
        if(id==='duskBat')model.position.y+=.46;
        templates.set(id,{model,clips});
      }catch(error){console.warn('Using fallback for '+file,error);}
    }));
  }
  function instance(id){
    if(!templates.has(id))return create(id);
    const {model,clips}=templates.get(id);
    const wrap=new THREE.Group(),root=THREE.SkeletonUtils.clone(model);
    wrap.add(root);
    // Hit flashes change emissive colours per instance.
    root.traverse(o=>{
      if(!o.isMesh)return;
      const shader=o.material.onBeforeCompile;
      o.material=o.material.clone();
      o.material.onBeforeCompile=shader;
    });
    const mixer=new THREE.AnimationMixer(root);
    let current=null;
    function play(name){
      const next=mixer.clipAction(clips[name]);
      if(current===next)return;
      if(current)current.fadeOut(.12);
      next.reset().fadeIn(.12).play();
      if(name==='Death'){
        next.setLoop(THREE.LoopOnce,1);
        next.clampWhenFinished=true;
      }
      current=next;
    }
    play('Idle');
    return {wrap,root,actions:{},lastX:0,lastZ:0,
      die(){play('Death');},
      update(dt,time,motion='Idle'){
        if(current.getClip()!==clips.Death)play(motion);
        mixer.update(dt);
      },
      dispose(){
        wrap.parent?.remove(wrap);
        mixer.stopAllAction();
        root.traverse(o=>{if(o.isMesh){o.material.dispose();o.skeleton?.dispose?.();}});
      }
    };
  }
  const api={stats,create:instance,preload,files};
  if(typeof module!=='undefined')module.exports=api;
  else root.Regional=api;
})(globalThis);
