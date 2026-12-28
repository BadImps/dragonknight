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
  const files={thornBoar:'WarBoar',fireWolf:'Hellhound',fireGolem:'LowPolyGolem',sunScorpion:'DesertScorpion',
    tideCrab:'CoconutCrab',iceStag:'SwampDeer',duskBat:'MintBat',orc:'OrcCook'};
  // WarBoar.glb has a centred rig but ground-relative mesh bounds.
  // Lowest skinned vertex at 1/32-cycle intervals, in units of model height.
  const boarLift={
    Idle:[0.5,0.49728,0.49465,0.49222,0.49073,0.48953,0.48864,0.48809,0.48791,0.48809,0.48864,0.48953,0.49073,0.49222,0.49465,0.49728,0.5,0.49817,0.49641,0.49478,0.49334,0.49216,0.49128,0.49074,0.49055,0.49074,0.49128,0.49216,0.49334,0.49478,0.49641,0.49817,0.5],
    Walk:[0.55588,0.57167,0.57224,0.56709,0.56856,0.61684,0.65005,0.59234,0.56728,0.561,0.55782,0.55588,0.5733,0.57084,0.56898,0.5762,0.65797,0.62742,0.58205,0.56141,0.56214,0.55503,0.56479,0.57303,0.56894,0.56593,0.59106,0.66543,0.60729,0.57403,0.55929,0.56123,0.55588],
    Attack:[0.5,0.51293,0.52252,0.52886,0.53243,0.53398,0.53431,0.53418,0.53407,0.53418,0.53431,0.53398,0.53243,0.52886,0.52252,0.51293,0.5,0.52131,0.54453,0.56381,0.57867,0.58941,0.59653,0.60056,0.60185,0.60056,0.59653,0.58941,0.57867,0.56381,0.54453,0.52131,0.5],
    Death:[0.5,0.5,0.52183,0.53135,0.53878,0.54414,0.54741,0.54881,0.54872,0.54658,0.54241,0.53623,0.52807,0.51795,0.50592,0.49201,0.47625,0.4587,0.43941,0.41842,0.3958,0.3716,0.34589,0.31872,0.29018,0.26034,0.22925,0.19702,0.1637,0.12939,0.09417,0.07804,0.06216],
  };
  const templates=new Map(),pending=new Map();
  // A Forge preview, the lobby countdown and the arena can request the
  // same rig. Share the work and retry failed downloads on the next visit.
  function preload(load,ids=Object.keys(files)){
    return Promise.all(ids.map(id=>{
      if(templates.has(id)||!Object.hasOwn(files,id))return;
      const file=files[id];
      if(!pending.has(id)){
        pending.set(id,Promise.resolve().then(()=>load('models/fantasy/creatures/'+file+'.glb'))
          .then(g=>templates.set(id,g))
          .catch(error=>console.warn('Using fallback for '+file,error))
          .finally(()=>pending.delete(id)));
      }
      return pending.get(id);
    }));
  }
  function instance(id){
    const source=templates.get(id);
    if(!source)return create(id==='orc'?'fireGolem':id);
    const file=files[id],root=THREE.SkeletonUtils.clone(source.scene);
    const g={animations:source.animations.slice()},v={},mixer=new THREE.AnimationMixer(root);
    const wrap=new THREE.Group(),size=new THREE.Group(),pivot=new THREE.Group(),offset=new THREE.Group();
    wrap.add(size);size.add(pivot);pivot.add(offset);offset.add(root);
    const box=new THREE.Box3().setFromObject(root),dim=box.getSize(new THREE.Vector3()),s=dim.y;
    offset.position.copy(box.getCenter(new THREE.Vector3())).negate();
    const scale=id==='duskBat'?3.7/dim.x:(stats[id]?.height||2.1)/s;
    size.scale.setScalar(scale);
    size.position.y=id==='duskBat'?1.65:s*scale/2;
    root.traverse(o=>{
      if(!o.isMesh)return;
      o.material=o.material.clone();
      o.castShadow=true;
      o.frustumCulled=false;
      if(!o.isSkinnedMesh)o.geometry=o.geometry.clone();
    });
    let action='',elapsed=0,dead=false,lastFrame=-1;
 if(file==='WarBoar'||file==='OrcCook'){
   const hog=file==='WarBoar';
   for(const mode of hog?['Idle','Attack','Death']:['Death']){
     const tracks=[],times=Array.from({length:31},(_,k)=>k/30);
     root.traverse(b=>{
       if(!b.isBone)return;
       const head=hog?/Head_0$/.test(b.name):b.name==='Head',tail=/Tail_0$/.test(b.name);
       if(!head&&!tail)return;
       const values=times.flatMap(t=>{
         const angle=mode==='Death'?.35*t:mode==='Attack'?.32*Math.sin(t*6.283):.065*Math.sin(t*6.283);
         return b.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(tail?0:1,tail?1:0,0),angle*(tail?3:1))).toArray();
       });
       tracks.push(new THREE.QuaternionKeyframeTrack(b.uuid+'.quaternion',times,values));
     });
     const clip=new THREE.AnimationClip(mode,1,tracks);clip.preview=true;g.animations.push(clip);
   }
 }

 if(file==='DesertScorpion'){
   const golem=file==='LowPolyGolem',mesh=root.getObjectByProperty('isMesh',true);
   const pos=mesh.geometry.attributes.position,base=pos.array.slice(),smooth=THREE.MathUtils.smoothstep;
   if(golem)mesh.material.onBeforeCompile=shader=>{
     shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
       vec3 c=diffuseColor.rgb;
       float moss=smoothstep(.01,.09,c.g-c.r);
       float heat=max(moss,smoothstep(.18,.65,c.r-c.b));
       diffuseColor.rgb=mix(c*vec3(.62,.46,.43),vec3(.96,.12,.015),heat);
       totalEmissiveRadiance+=vec3(.8,.1,.006)*heat;`);
   };
   v.deform=t=>{
     const beat=Math.sin(t*2*Math.PI),walk=action==='Walk',fall=action==='Death'?t:0;
     const hit=action==='Attack'?Math.sin(Math.PI*t)**8:0;
     for(let i=0;i<base.length;i+=3){
       const x=base[i],y=base[i+1],z=base[i+2],s=Math.sign(x),r=Math.abs(x);
       if(golem){
         const arm=smooth(r,.34,.59)*(1-smooth(y,.21,.59)),leg=(1-arm)*(1-smooth(y,-.67,-.15));
         const swing=arm*(.045*beat+1.38*hit+(walk?s*.43*beat:0))-leg*(walk?s*.47*beat:0);
         const cy=arm>.5?.35:-.17;
         pos.array[i]=x-s*.16*hit*arm;
         pos.array[i+1]=cy+(y-cy)*Math.cos(swing)+z*Math.sin(swing)-.32*fall*arm;
         pos.array[i+2]=z*Math.cos(swing)-(y-cy)*Math.sin(swing);
       }else{
         const tail=smooth(y,-.13,.2),claw=smooth(z,.24,.65)*(1-tail);
         const step=walk?Math.sin(t*6.283+z*12+s*1.57)*smooth(r,.31,.72)*(1-claw):0;
         const angle=tail*(.06*beat+.95*hit-.7*fall);
         pos.array[i]=x+s*(.06*step-.14*hit*claw);
         pos.array[i+1]=(y+.08)*Math.cos(angle)-(z+.61)*Math.sin(angle)-.08+.13*Math.max(0,step)+claw*(.04*beat-.2*fall);
         pos.array[i+2]=(z+.61)*Math.cos(angle)+(y+.08)*Math.sin(angle)-.61+.08*hit*claw;
       }
     }
     pos.needsUpdate=true;
   };
 }
 if(file==='SwampDeer'||file==='MintBat'){
   const bat=file==='MintBat',mesh=root.getObjectByProperty('isMesh',true);
   const pos=mesh.geometry.attributes.position,base=pos.array.slice(),smooth=THREE.MathUtils.smoothstep;
   const weights=[];
   for(let i=0;i<base.length;i+=3){
     const x=base[i],y=base[i+1],z=base[i+2];
     weights.push(bat?{wing:smooth(Math.abs(x),.08,.34)}:{
       neck:Math.max(smooth(y,.15,.35),smooth(z,.37,.55)),
       leg:1-smooth(y,-.53,-.18),phase:(x<0?Math.PI:0)+(z<-.23?Math.PI:0)
     });
   }
   mesh.material.customProgramCacheKey=()=>file;
   mesh.material.onBeforeCompile=shader=>{
     shader.vertexShader='varying float crest;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncrest=position.y;');
     shader.fragmentShader='varying float crest;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
       float lum=dot(diffuseColor.rgb,vec3(.42,.4,.18));
       ${bat?'diffuseColor.rgb=vec3(.87,.48,1.6)*lum+vec3(.022,.008,.047);':
       'float frost=smoothstep(.49,.65,crest);diffuseColor.rgb=vec3(.33,.93,1.65)*lum+vec3(.015,.04,.09);totalEmissiveRadiance+=frost*vec3(.17,.65,.95);'}`);
   };
   v.pose=t=>{
     const a=2*Math.PI*t,walk=action==='Walk',fall=action==='Death'?smooth(t,.05,.9):0;
     const hit=action==='Attack'?Math.sin(Math.PI*t)**6:0;
     for(let i=0;i<base.length;i+=3){
       const x=base[i],y=base[i+1],z=base[i+2],w=weights[i/3];
       if(bat){
         const bend=w.wing*((walk?.79:.48)*Math.sin(a*(walk?3:action==='Idle'?4:2)-Math.abs(x)*.85)*(1-fall)-fall*1.24+.38*hit);
         const r=Math.max(0,Math.abs(x)-.1);
         pos.array[i]=x+Math.sign(x)*(r*(Math.cos(bend)-1)-y*Math.sin(bend));
         pos.array[i+1]=y*Math.cos(bend)+r*Math.sin(bend);
         pos.array[i+2]=z-w.wing*(.17*hit+.3*fall);
       }else{
         const nod=w.neck*(.045*Math.sin(a)+1.04*hit+.61*fall),step=walk?w.leg:0;
         pos.array[i+1]=.12+(y-.12)*Math.cos(nod)-(z-.31)*Math.sin(nod)+step*.13*Math.max(0,Math.cos(a+w.phase))+fall*w.leg*.36;
         pos.array[i+2]=.31+(z-.31)*Math.cos(nod)+(y-.12)*Math.sin(nod)+step*.19*Math.sin(a+w.phase);
       }
     }
     pos.needsUpdate=true;
     pivot.rotation.x=bat?.53+.35*hit+.5*fall:0;
     pivot.rotation.z=fall*(bat?.38:1.54);
     pivot.position.set(0,bat?.075*Math.cos(a*(walk?3:4))*(1-fall)-.45*fall-.16*hit:.018*Math.sin(a*(walk?2:1))-.53*fall,hit*(bat?.57:.21));
   };
 }
 if(file==='Hellhound'){
   const mesh=root.getObjectByProperty('isMesh',true),pos=mesh.geometry.attributes.position;
   // Upgrade to molten obsidian hide, pulsing ember veins, and hot orange-gold rim lighting.
   const mat=mesh.material;
   mat.metalness=0.1;
   mat.roughness=.78;
   const heatUniform={value:1.0};
   mat.customProgramCacheKey=()=> 'hellhound-embers-v2';
   mat.onBeforeCompile=shader=>{
     shader.uniforms.uHeat=heatUniform;
     shader.vertexShader='varying vec3 vWolfN; varying vec3 vWolfV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWolfN=normalize(normalMatrix*objectNormal); vec4 wp=modelViewMatrix*vec4(transformed,1.0); vWolfV=normalize(-wp.xyz);');
     shader.fragmentShader='uniform float uHeat; varying vec3 vWolfN; varying vec3 vWolfV;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
       vec3 hide=diffuseColor.rgb;
       float ember=smoothstep(.02,.32,hide.r-max(hide.g,hide.b));
       float core=smoothstep(.28,.62,ember);
       float rim=pow(clamp(1.0-max(dot(normalize(vWolfN),normalize(vWolfV)),0.0),0.0,1.0),2.6);
       diffuseColor.rgb=mix(sqrt(hide)*vec3(.36,.22,.20),vec3(1.0,.36,.06),ember*.85);
       vec3 veinGlow=mix(vec3(1.0,.18,.01),vec3(1.0,.82,.26),core)*ember*1.45*uHeat;
       vec3 rimGlow=vec3(1.0,.34,.05)*rim*.65*uHeat;
       totalEmissiveRadiance+=hide*.18+veinGlow+rimGlow;`);
   };
   // Live 3D fiery mane, tail plume, glowing eyes, drifting embers & warm ground halo.
   const fwGroup=new THREE.Group();
   const flameGeo=new THREE.ConeGeometry(0.11,0.42,6).translate(0,0.2,0);
   const sparkGeo=new THREE.OctahedronGeometry(0.032);
   const eyeGeo=new THREE.SphereGeometry(0.032,6,6);
   const groundGeo=new THREE.RingGeometry(0.08,0.68,24);
   const flameMat=new THREE.MeshBasicMaterial({color:0xff6a1a,transparent:true,opacity:0.86,depthWrite:false,blending:THREE.AdditiveBlending});
   const coreMat=new THREE.MeshBasicMaterial({color:0xffdc66,transparent:true,opacity:0.9,depthWrite:false,blending:THREE.AdditiveBlending});
   const sparkMat=new THREE.MeshBasicMaterial({color:0xff9c2a,transparent:true,opacity:0.88,depthWrite:false,blending:THREE.AdditiveBlending});
   const groundMat=new THREE.MeshBasicMaterial({color:0xff4d12,transparent:true,opacity:0.28,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending});
   const mane=[];
   const spineZ=[0.38,0.24,0.10,-0.04,-0.18,-0.32,-0.46];
   const spineY=[0.36,0.34,0.29,0.26,0.24,0.22,0.20];
   spineZ.forEach((sz,idx)=>{
     const m=new THREE.Mesh(flameGeo,idx%2?coreMat:flameMat);
     m.position.set((idx%2?0.025:-0.025),spineY[idx],sz);
     m.rotation.x=-0.52-idx*0.04;
     fwGroup.add(m);
     mane.push({m,idx,baseY:spineY[idx],baseZ:sz});
   });
   const tailFlames=[];
   for(let i=0;i<3;i++){
     const tm=new THREE.Mesh(flameGeo,i===1?coreMat:flameMat);
     tm.position.set((i-1)*0.05,0.26-i*0.03,-0.68-i*0.09);
     tm.rotation.x=-1.05;
     fwGroup.add(tm);
     tailFlames.push({m:tm,i});
   }
   const eyes=[-1,1].map(side=>{
     const em=new THREE.Mesh(eyeGeo,coreMat);
     em.position.set(side*0.09,0.24,0.68);
     fwGroup.add(em);
     return em;
   });
   const embers=[];
   for(let i=0;i<12;i++){
     const sm=new THREE.Mesh(sparkGeo,i%3?sparkMat:coreMat);
     fwGroup.add(sm);
     embers.push({m:sm,phase:i*0.618,side:(i%2?1:-1)});
   }
   const gHalo=new THREE.Mesh(groundGeo,groundMat);
   gHalo.rotation.x=-Math.PI/2;
   gHalo.position.set(0,-0.34,0);
   fwGroup.add(gHalo);
   pivot.add(fwGroup);
   v.fireTick=(t,act,isDead)=>{
     const fall=isDead?Math.max(0,1-t*1.8):1;
     const atk=act==='Attack'?1.45:act==='Walk'?1.18:1.0;
     const now=performance.now()*0.001;
     heatUniform.value=(0.9+0.28*Math.sin(now*7.5))*atk*fall;
     for(const f of mane){
       const flicker=0.72+0.42*Math.sin(now*14+f.idx*1.7);
       const h=(0.68+0.32*(1-f.idx/mane.length))*flicker*atk*fall;
       f.m.scale.set(0.7+0.25*fall,Math.max(0.01,h),0.7+0.25*fall);
       f.m.rotation.z=Math.sin(now*11+f.idx)*0.22;
       f.m.position.y=f.baseY-0.06*(act==='Walk'?Math.sin(t*6.28):0);
     }
     for(const tf of tailFlames){
       const fl=0.78+0.45*Math.sin(now*16+tf.i*2.1);
       tf.m.scale.set(0.65*fall,Math.max(0.01,0.85*fl*atk*fall),0.65*fall);
       tf.m.rotation.z=Math.sin(now*12+tf.i)*0.28;
     }
     for(const em of eyes){em.scale.setScalar(Math.max(0.01,(0.85+0.25*Math.sin(now*9))*fall));}
     for(const eb of embers){
       const u=(eb.phase+now*0.95)%1;
       eb.m.position.set(eb.side*0.18*Math.sin(u*5+eb.phase),0.05+u*0.72,0.38-u*1.15);
       eb.m.scale.setScalar(Math.max(0.01,Math.sin(u*Math.PI)*1.15*atk*fall));
       eb.m.rotation.set(now*3+eb.phase,now*2,0);
     }
     gHalo.scale.setScalar(0.92+0.12*Math.sin(now*6.5));
     groundMat.opacity=0.26*atk*fall;
     flameMat.opacity=0.84*fall;
     coreMat.opacity=0.9*fall;
     sparkMat.opacity=0.86*fall;
   };
   v.fireDispose=()=>{
     pivot.remove(fwGroup);
     flameGeo.dispose();sparkGeo.dispose();eyeGeo.dispose();groundGeo.dispose();
     flameMat.dispose();coreMat.dispose();sparkMat.dispose();groundMat.dispose();
   };
   const base=pos.array.slice(),smooth=THREE.MathUtils.smoothstep;
   const weights=[];
   for(let i=0;i<base.length;i+=3){
     const [x,y,z]=base.subarray(i,i+3),front=z>-.15;
     const tail=(1-smooth(z,-.8,-.64))*(1-smooth(y,.12,.35));
     const head=smooth(z,.28,.64);
     const leg=(1-smooth(y,-.38,.16))*(1-tail)*(1-head);
     weights.push({tail,head,leg,phase:(x<0?Math.PI:0)+(front?0:Math.PI),chest:smooth(y,-.42,.15)*(1-head)});
   }
   v.deform=t=>{
     const angle=t*2*Math.PI,breath=Math.sin(angle),walk=action==='Walk',dead=action==='Death'?smooth(t,.04,.83):0;
     const bite=action==='Attack'?Math.exp(-105*(t-.52)**2)-.42*Math.exp(-85*(t-.27)**2):0;
     const stride=walk?.16:0;
     for(let i=0;i<base.length;i+=3){
       const {tail,head,leg,phase,chest}=weights[i/3],step=Math.sin(angle+phase),lift=Math.max(0,Math.cos(angle+phase));
       const x=base[i],y=base[i+1],z=base[i+2];
       const nod=head*(.054*breath+.32*bite+.46*dead),c=Math.cos(nod),s=Math.sin(nod);
       pos.array[i]=x*(1+.028*breath*chest)+tail*.115*Math.sin(angle-z*3)+leg*dead*.12*Math.sign(x);
       pos.array[i+1]=.24+(y-.24)*c-(z-.32)*s+leg*(stride*.62*lift+.37*dead)+chest*(.023*breath+.06*bite)+tail*.05*breath;
       pos.array[i+2]=.32+(z-.32)*c+(y-.24)*s+leg*(stride*step+.13*dead)+head*.12*bite;
     }
     pos.needsUpdate=true;
   };
 }
 if(file==='CoconutCrab'){
   const pos=root.getObjectByProperty('isMesh',true).geometry.attributes.position;
   const base=pos.array.slice(),smooth=THREE.MathUtils.smoothstep;
   v.crab=t=>{
     const beat=Math.sin(2*Math.PI*t),walk=action==='Walk',fall=action==='Death'?t:0;
     const strike=action==='Attack'?Math.sin(Math.PI*t)**8:0;
     for(let i=0;i<base.length;i+=3){
       const x=base[i],y=base[i+1],z=base[i+2],side=Math.sign(x),r=Math.abs(x);
       const claw=smooth(z,.16,.46)*smooth(r+z,.56,.84);
       const leg=smooth(r,.43,.79)*(1-smooth(z,.18,.31));
       const step=walk?Math.sin(2*Math.PI*t+side*1.57+z*12):0;
       pos.array[i]=x+side*(claw*(.035*beat-.19*strike-.1*fall)+leg*(.085*step-.15*fall));
       pos.array[i+1]=y+claw*(.05*beat+.17*strike-.22*fall)+leg*(.12*Math.max(0,step)+.2*fall);
       pos.array[i+2]=z+claw*(.18*strike-.14*fall);
     }
     pos.needsUpdate=true;
   };
 }

    function update(dt,time,next='Idle'){
      if(dead)next='Death';
      if(action!==next){
        action=next;elapsed=0;lastFrame=-1;
        mixer.stopAllAction();
        v.clip=g.animations.find(c=>c.name.toLowerCase()===action.toLowerCase());
        if(id==='orc' && action==='Death'){
          v.clip=g.animations.find(c=>c.name==='hurt').clone();
          v.clip.preview=true;
        }
        if(v.clip)mixer.clipAction(v.clip).reset().play();
      }
      elapsed+=dt;
      const phase=elapsed/({Idle:2.2,Walk:id==='fireWolf'?.55:.8,Attack:.72,Death:.94}[action]);
      const t=action==='Death'?Math.min(.9999,phase):phase%1;
      const frame=Math.floor(elapsed*30);
      if(frame===lastFrame)return;
      lastFrame=frame;
      pivot.rotation.set(0,0,0);pivot.position.set(0,0,0);
 if(v.clip)mixer.setTime((id==='orc'&&action==='Death'?Math.min(.52,t):t)*v.clip.duration);
 if(v.pose)v.pose(t);
 else if(v.deform){
   v.deform(t);
   const fall=action==='Death'?t:0;
   pivot.rotation.z=fall*(file==='LowPolyGolem'?1.53:.32);
   pivot.position.y=.025*Math.sin(t*6.283)-.15*fall;
   pivot.position.z=action==='Attack'?.18*Math.sin(t*Math.PI)**6:0;
   if(file==='Hellhound'){
     pivot.rotation.z=1.48*fall;
     pivot.position.y=action==='Walk'?.025*Math.abs(Math.sin(2*Math.PI*t)):-.31*fall;
     pivot.position.z=action==='Attack'?.32*Math.sin(t*Math.PI)**8:0;
     if(v.fireTick)v.fireTick(t,action,dead);
   }
 }else if(v.crab){
   v.crab(t);
   pivot.position.x=action==='Walk'?.095*Math.sin(2*Math.PI*t):0;
   pivot.position.y=action==='Death'?-.23*t:.018*Math.sin(2*Math.PI*t);
   pivot.rotation.x=action==='Death'?.4*t:0;
 }else if(!v.clip||v.clip.preview){
 const beat=Math.sin(t*2*Math.PI);
 if(action==='Death'){pivot.rotation.z=1.45*t;pivot.position.y=-.15*s*t}
 else if(action==='Attack'){pivot.position.z=.32*s*Math.sin(Math.PI*t)**6;pivot.rotation.x=.28*beat}
 else{pivot.position.y=s*Math.abs(beat)*(action==='Walk'?.055:.012);pivot.rotation.z=beat*(action==='Walk'?.06:.015)}
 }

      if(dead && id==='duskBat')pivot.position.y=-t*(size.position.y/scale-.19);
      if(dead && ['orc','thornBoar','fireGolem','iceStag','fireWolf'].includes(id))
        pivot.position.y=(dim.x-s)*.5*t;
      if(id==='thornBoar'){
        const samples=boarLift[action]||boarLift.Idle;
        const phaseIndex=t*32,i=Math.min(31,Math.floor(phaseIndex));
        pivot.position.y+=s*THREE.MathUtils.lerp(samples[i],samples[i+1],phaseIndex-i);
      }
    }
    update(0);
    return {wrap,root,actions:{},lastX:0,lastZ:0,update,die(){dead=true;update(0);},
      dispose(){
        if(v.fireDispose)v.fireDispose();
        wrap.parent?.remove(wrap);mixer.stopAllAction();mixer.uncacheRoot(root);
        root.traverse(o=>{if(o.isMesh){o.material.dispose();if(!o.isSkinnedMesh)o.geometry.dispose();o.skeleton?.dispose?.();}});
      }};
  }
  const api={stats,create:instance,preload,files};
  if(typeof module!=='undefined')module.exports=api;
  else root.Regional=api;
})(globalThis);
