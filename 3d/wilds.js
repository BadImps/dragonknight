'use strict';
// Battlefield effects run on the gameplay clock. A single group owns the transient art.
const Wilds=(()=>{
  const group=new THREE.Group();
  const ring=new THREE.RingGeometry(.88,1,36);
  const shard=new THREE.ConeGeometry(1,1,5).translate(0,.5,0);
  const droplet=new THREE.IcosahedronGeometry(1,0);
  const stamp=new THREE.Object3D();
  // One draw call per hazard. The outer row marks the actual damage radius.
  function animateZone(a){
    const {art,kind,r}=a;
    const fire=/Lava|Molten|Inferno|Ashfall/.test(kind);
    const ice=/Frost|Ice/.test(kind),sand=kind==='Quicksand'||kind==='Dune eruption',bolt=kind==='Lightning'||kind==='Chain lightning';
    const time=state.reduceMotion?0:state.time;
    const active=a.delay<=0,charge=active?1:1-a.delay/a.windup;
    const power=active?Math.min(1,a.life*6):.08+.22*charge;
    art.material.opacity=active?.94:.5+.36*charge;
    for(let i=0;i<art.count;i++){
      const edge=i<24,k=i-24;
      const angle=edge?i*Math.PI/12:k*2.4+(sand||kind==='Soul drain'?time*2:0);
      const u=(time*(fire?1.8:.85)+i*.618)%1;
      const radius=edge?r*.97:r*.84*Math.sqrt((k%24)/24);
      let x=Math.cos(angle)*radius,z=Math.sin(angle)*radius,y=0;
      let w=edge?r*.032:r*.083,h=edge?.11:power*(.9+.85*Math.sin(i)**2);
      let lean=edge?.55:0;
      if(!edge){
        if(fire){
          h*=1.5-u;w*=1.65-u;
          y=power*u*.45;lean=.24*Math.sin(time*8+i);
          if(k>=24){w=.045;h=.16;y=power*u*2.4;}
        }else if(bolt && k>=24){
          x=.25*Math.sin(k*1.7);z=.14*Math.cos(k);y=(k-24)*.34*power;
          h=.68*power;w=.13;lean=.51*Math.sin(k);
        }else if(sand){h=.16;w=.14;y=power*.55*radius/r;lean=1.3;}
        else if(ice||kind==='Briar snare'){lean=(ice?.36:-.68)*radius/r;h*=1.35;}
        else if(kind==='Tidal crush'){y=power*Math.sin(Math.PI*u);lean=-.7;h*=.8;}
        else {y=power*u*1.8;w*=1-u*.7;h=w*(kind==='Soul drain'?3:1);}
      }
      stamp.position.set(x,y,z);
      stamp.rotation.set(0,-angle,lean,'YXZ');
      stamp.scale.set(w,h,edge?r*.095:w);
      stamp.updateMatrix();art.setMatrixAt(i,stamp.matrix);
    }
    art.instanceMatrix.needsUpdate=true;
  }
  const spike=new THREE.OctahedronGeometry(1);
  const zones=[],props=[],marks=[],trail=[],ambientBolts=[];
  let vfx=null,ambientClock=6,_hazardRuneTex=null;
  function getHazardRuneTex(){
    if(_hazardRuneTex || typeof THREE==='undefined' || !THREE.TextureLoader) return _hazardRuneTex;
    _hazardRuneTex=new THREE.TextureLoader().load('ui/lobby-assets/vfx-rune-decal.webp?v=1');
    return _hazardRuneTex;
  }
  function spawnHazardRune(x,z,r,delay,color,life){
    const tex=getHazardRuneTex();
    if(!tex) return;
    const mat=new THREE.MeshBasicMaterial({map:tex,color,transparent:true,opacity:0.4,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending});
    const m=new THREE.Mesh(new THREE.PlaneGeometry(r*2.25,r*2.25),mat);
    m.rotation.x=-Math.PI/2;
    m.position.set(x,0.13,z);
    m.renderOrder=30;
    group.add(m);
    const total=Math.max(0.5,delay+life+0.6);
    let age=0;
    const tick=()=>{
      age+=0.016;
      const inWindup=age<delay;
      const p=inWindup?age/Math.max(0.05,delay):Math.min(1,(age-delay)/Math.max(0.1,life+0.6));
      if(inWindup){
        m.scale.setScalar(0.55+0.45*p);
        m.rotation.z+=0.018;
        mat.opacity=0.22+0.5*p;
      }else{
        m.scale.setScalar(1.0+p*0.08);
        m.rotation.z+=0.008;
        mat.opacity=Math.max(0,0.92*(1-p*p));
      }
      if(age<total && m.parent===group) requestAnimationFrame(tick);
      else { group.remove(m); m.geometry?.dispose?.(); mat.dispose(); }
    };
    requestAnimationFrame(tick);
  }
  const light=new THREE.PointLight(0xff7733,0,18);
  function getVFX(){
    if(!vfx && typeof HazardVFX!=='undefined') vfx=HazardVFX.createRuntime(THREE);
    return vfx;
  }
  // The cloak and ascension feathers live with the hero, not the shared GLB.
  function dress(){
    const ch=player.character;
    if(!ch.regalia){
      const cape=new THREE.Mesh(new THREE.PlaneGeometry(1,1,4,6),
        new THREE.MeshToonMaterial({side:THREE.DoubleSide}));
      cape.castShadow=true;
      const wings=[-1,1].map(sign=>{
        const wing=new THREE.Group();
        wing.position.set(sign*.22,1.35,-.34);
        for(let i=0;i<4;i++){
          const feather=new THREE.Mesh(spike,new THREE.MeshBasicMaterial({
            color:i%2?0xffdf85:0xfff5ca,transparent:true,opacity:.83
          }));
          feather.scale.set(.15,.88-i*.09,.065);
          feather.position.set(sign*(.62+i*.075),.59-i*.29,0);
          feather.rotation.z=-sign*(.72+i*.29);
          wing.add(feather);
        }
        ch.wrap.add(wing);
        return wing;
      });
      ch.wrap.add(cape);
      ch.regalia={cape,wings,original:ch.root.getObjectByName('Knight_Cape')};
      const dispose=ch.dispose;
      ch.dispose=()=>{
        cape.geometry.dispose();cape.material.dispose();
        wings.forEach(w=>w.children.forEach(m=>m.material.dispose()));
        dispose();
      };
    }
    const {cape,wings,original}=ch.regalia;
    const cloak=Equipment.equipped(state.hero,7);
    cape.visible=!!cloak;
    if(original)original.visible=!cloak;
    if(cloak)cape.material.color.set(Equipment.sparks[cloak.element]).convertSRGBToLinear();
    for(const wing of wings)wing.visible=state.build.mastery;
    animateDress();
  }
  function animateDress(){
    const gear=player.character.regalia;
    if(!gear)return;
    const {cape,wings}=gear;
    const t=state.reduceMotion?0:state.time;
    const moving=player.moving&&!state.reduceMotion;
    if(cape.visible){
      const pos=cape.geometry.attributes.position;
      for(let i=0;i<pos.count;i++){
        const v=Math.floor(i/5)/6,u=(i%5)/4-.5;
        const wind=Math.sin(t*6-4*v+u*2)*.09;
        pos.setXYZ(i,u*(.8+.36*v),1.48-v*(moving?.9:1.19),
          -.27-v*((moving?.85:.3)+wind)+.06*Math.cos(u*12));
      }
      pos.needsUpdate=true;cape.geometry.computeVertexNormals();
    }
    wings.forEach((wing,i)=>wing.rotation.y=(i?1:-1)*(.36+.23*Math.sin(t*4)));
  }
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const land=()=>Chronicle.lands[selectedMap];
  function mesh(geometry,color,opacity=1){
    const m=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
      color,transparent:opacity<1,opacity,depthWrite:opacity===1,side:THREE.DoubleSide
    }));
    group.add(m);
    return m;
  }
  function release(m){
    group.remove(m);
    if(m.isInstancedMesh)m.dispose?.();
    m.material.dispose();
  }
  function clear(){
    group.remove(light);
    for(const mark of marks)mark.art?.dispose();
    for(const z of zones){if(z.fx){group.remove(z.fx.group);z.fx.dispose();}}
    for(const b of ambientBolts){group.remove(b.group);b.dispose();}
    for(const m of [...group.children])release(m);
    group.parent?.remove(group);
    zones.length=props.length=marks.length=trail.length=ambientBolts.length=0;
    light.intensity=0;
  }
  function reset(){
    clear();
    ambientClock=5+Math.random()*4;
    scene.add(group);group.add(light);
    state.field={next:12,poison:0,tick:0,slow:0,freeze:0,found:0,night:false,trail:0};
    // Ground shard crystals removed: shards now drop directly from defeated enemies.
  }
  function smash(){
    // Kept as a no-op for caller compatibility; shards now drop on enemy kills.
  }
  function mark(e){
    const art=window.EliteArt?.create(e);
    if(art){marks.push({e,art});return;}
    const auraOnly=new Set(['fireWolf','thornBoar','iceStag','duskBat','orc','blightWarrior']).has(e.type);
    const colors={fireWolf:0xff713c,thornBoar:0xbaff45,iceStag:0x65eeff,duskBat:0xff48ea,
      orc:0x83ff39,blightWarrior:0x83ff39,fireGolem:0xffad19,sunScorpion:0xffe161,tideCrab:0x44ffef};
    const color=e.warden?0xff4064:(colors[e.type]||0xffbe46);
    const halo=auraOnly?null:mesh(ring,color,.86);
    if(halo){halo.rotation.x=-Math.PI/2;halo.scale.setScalar(e.r*1.52);}
    const crest=auraOnly?null:mesh(spike,color);
    if(crest)crest.scale.set(.16,.3,.16);
    const plates=[];
    if(!auraOnly)for(const sign of [-1,1]){
      const plate=mesh(spike,e.warden?0xa01c45:(e.type==='fireGolem'?0x713b35:e.type==='sunScorpion'?0x78602b:e.type==='tideCrab'?0x276475:0x95632c));
      plate.scale.set(.32,.44,.37);plate.rotation.z=-sign*.5;plates.push(plate);
    }
    const motes=[];
    if(auraOnly)for(let i=0;i<14;i++){
      const mote=mesh(spike,color,.88);mote.scale.setScalar(.035+(i%3)*.012);motes.push(mote);
    }
    marks.push({e,halo,crest,plates,motes});
  }
  function zone(x,z,r,delay,kind,amount,color,life=.32){
    if(zones.length>=24)return;
    const runtime=getVFX();
    if(runtime){
      const fx=runtime.create(x,z,r,delay,kind,color,life);
      const a={x,z,r,delay,windup:delay,kind,amount,color,life,fx};
      group.add(fx.group);zones.push(a);
      fx.update(a,state.reduceMotion,state.time);
      spawnHazardRune(x,z,r,delay,color,life);
      AudioSys.hazardWarn?.(kind);
      return;
    }
    const bubbles=/Venom|Soul|Quicksand/.test(kind);
    const art=new THREE.InstancedMesh(bubbles?droplet:shard,
      new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide}),64);
    art.frustumCulled=false;
    art.position.set(x,.1,z);
    const hot=/Lava|Molten|Inferno|Ashfall/.test(kind);
    for(let i=0;i<art.count;i++){
      const tint=new THREE.Color(color);
      if(i%3===0)tint.lerp(new THREE.Color(hot?0xffdc36:0xffffff),.67);
      if(i%3===1)tint.multiplyScalar(.54);
      art.setColorAt(i,tint.convertSRGBToLinear());
    }
    const a={x,z,r,delay,windup:delay,kind,amount,color,life,art};
    group.add(art);zones.push(a);animateZone(a);
    spawnHazardRune(x,z,r,delay,color,life);
  }
  function apply(zone){
    const f=state.field;
    const old=player.hp;
    damagePlayer(zone.amount);
    if(player.hp>=old || state.screen!=='play')return;
    const kind=zone.kind;
    if(kind==='Venom'){f.poison=3;f.tick=1;}
    if(kind==='Blight burst'){f.poison=2;f.tick=1;f.slow=.7;}
    if(kind==='Ice fracture'||kind==='Frost'){f.freeze=.65;f.slow=2;}
    if(kind==='Briar snare'||kind==='Quicksand'||kind==='Tidal crush')f.slow=2.4;
    if(kind==='Soul drain')for(const e of enemies){
      if(!e.dead&&distance(e,zone)<10)e.hp=Math.min(e.maxHp,e.hp+Math.round(zone.amount*.55));
    }
    addFloater(player.x,3,player.z,kind,'#ffb4be',15);
  }
  function tick(dt){
    const f=state.field;
    f.slow=Math.max(0,f.slow-dt);f.freeze=Math.max(0,f.freeze-dt);
    if(f.poison>0 && (f.tick-=dt)<=0){
      f.tick=1;f.poison--;damagePlayer(4+player.level);
      if(state.screen!=='play')return;
    }
    const hour=(15.5+state.time/20)%24;
    f.night=hour>=20||hour<6;
    if(state.waveState==='fighting'&&state.time>=f.next){
      const [kind,,,color]=land();
      f.next=state.time+(state.mode==='nightmare'?7:14);
      const r=kind==='Lightning'?2.6:kind==='Quicksand'?4.2:3.2;
      const dur={Lightning:.72,'Lava vent':3,'Briar snare':1.4,Quicksand:2.2,'Ice fracture':1.25,'Soul drain':1.55}[kind]||.85;
      zone(player.x,player.z,r,1.55,kind,9+player.level*2,color,dur);
      addFloater(player.x,3,player.z,kind+'!','#ffe39e',16);
    }
    // Harmless background sky lightning for Stormwall City ambience.
    if(selectedMap==='stormwall' && !state.reduceMotion){
      ambientClock-=dt;
      if(ambientClock<=0){
        ambientClock=5.5+Math.random()*6.5;
        const runtime=getVFX();
        if(runtime && ambientBolts.length<2){
          const a=Math.random()*Math.PI*2, dist=34+Math.random()*18;
          const b=runtime.createAmbientBolt(player.x+Math.cos(a)*dist,player.z+Math.sin(a)*dist);
          group.add(b.group);ambientBolts.push(b);
          window.hazardFlash?.('rgba(185, 238, 255, 0.16)');
        }
      }
      for(let i=ambientBolts.length-1;i>=0;i--){
        if(!ambientBolts[i].update(dt)){
          group.remove(ambientBolts[i].group);ambientBolts[i].dispose();ambientBolts.splice(i,1);
        }
      }
    }
    light.intensity=0;
    for(let i=zones.length-1;i>=0;i--){
      const a=zones[i];
      if(a.delay>0){
        a.delay-=dt;
        if(a.fx)a.fx.update(a,state.reduceMotion,state.time);else animateZone(a);
        if(a.delay<=0){
          burst(a.x,.3,a.z,a.color,a.fx?14:10,a.fx?7:5);
          AudioSys.hazardHit?.(a.kind);
          if(a.fx){
            const prof=a.fx.prof;
            shake(prof.shake);
            if(prof.flash)window.hazardFlash?.(prof.flash);
            if(!state.reduceMotion){
              light.position.set(a.x,3.2,a.z);light.color.setHex(a.color);light.intensity=prof.light;
            }
          }
        }
        continue;
      }
      if(a.fx)a.fx.update(a,state.reduceMotion,state.time);else animateZone(a);
      if(!state.reduceMotion && !light.intensity){
        light.position.set(a.x,1.5,a.z);light.color.setHex(a.color);light.intensity=a.fx?a.fx.prof.light*.35:1.35;
      }
      if(!a.hit && distance(a,player)<a.r && ability?.id!=='auricf'){
        a.hit=true;apply(a);
        if(state.screen!=='play')return;
      }
      if((a.life-=dt)<=0){
        if(a.fx){group.remove(a.fx.group);a.fx.dispose();}else release(a.art);
        zones.splice(i,1);
      }
    }
    for(let i=marks.length-1;i>=0;i--){
      const {e,halo,crest,plates,motes,art}=marks[i];
      if(e.dead){
        art?.dispose();
        [halo,crest,...plates,...motes].filter(Boolean).forEach(release);marks.splice(i,1);continue;
      }
      if(art){art.tick(dt,e.castUntil>state.time?'Attack':'Idle');continue;}
      const h=(ENEMY_TYPES[e.type]?.height||2)*e.char.wrap.scale.y;
      if(halo)halo.position.set(e.x,.1,e.z);
      if(crest){crest.position.set(e.x,h+.22,e.z);if(!state.reduceMotion)crest.rotation.y=state.time*2;}
      plates.forEach((p,k)=>{
        const shift=(k?1:-1)*e.r*.83;
        p.position.set(e.x+Math.cos(e.char.wrap.rotation.y)*shift,h*.56,e.z-Math.sin(e.char.wrap.rotation.y)*shift);
      });
      motes.forEach((m,k)=>{
        const phase=state.reduceMotion?0:state.time*(e.type==='fireWolf'?1.65:e.type==='duskBat'?1.2:.68);
        const angle=phase+k*Math.PI*2/motes.length;
        const rise=(k/motes.length+(state.reduceMotion?0:state.time*.17))%1;
        const radius=e.r*(e.type==='duskBat'?.5:.62);
        m.position.set(e.x+Math.cos(angle)*radius,h*(.2+rise*.62),e.z+Math.sin(angle)*radius);
        m.rotation.set(angle,phase,-angle*.7);
      });
    }
    // Follow the attack arc with short-lived elemental sparks.
    if(!state.reduceMotion && player.attackAnim>0 && state.time>=f.trail){
      f.trail=state.time+.045;
      const angle=player.facing+clamp(player.attackAnim*6-1.25,-1.2,1.2);
      const color=Equipment.sparks[Equipment.equipped(state.hero,0)?.element]||'#ffcb82';
      const m=mesh(spike,color,.83);
      m.position.set(player.x+Math.sin(angle)*2,1.25,player.z+Math.cos(angle)*2);
      m.scale.set(.08,.08,.54);m.rotation.y=angle+Math.PI/2;trail.push(m);
    }
    for(let i=trail.length-1;i>=0;i--){
      if((trail[i].material.opacity-=dt*4)<=0){release(trail[i]);trail.splice(i,1);}
    }
  }
  function enemy(e,dt,d,sight){
    if(e.type==='fireWolf')return;
    // Only elites and bosses use their telegraphed battlefield abilities.
    // Regular enemies keep the readable close-range attack.
    if(!e.elite&&!e.boss)return;
    if(e.boss){
      const fraction=e.hp/e.maxHp;
      if(state.mode==='raid' && !e.reinforced && fraction<.75){
        e.reinforced=true;state.spawnQueue.push(...currentMap.palette.enemies);
      }
      if(!e.enraged && fraction<=.5){
        e.enraged=true;e.damage*=1.2;e.speed*=1.15;
        e.name+=' · Enraged';
        if(state.mode==='raid')state.spawnQueue.push(...currentMap.palette.enemies);
        burst(e.x,2,e.z,CombatFX.element(e.type),26,8);
        AudioSys.roar();
      }
      if(!e.enraged||e.focusPhase!=='idle')return;
    }
    if(!sight || d>(e.boss?32:12) || state.time<(e.specialAt??=state.time+1.2))return;
    e.specialAt=state.time+(e.warden?3:e.boss?5:7);
    const amount=Math.max(5,Math.round(e.damage*(e.boss?.38:.8)));
    const cast=(kind,r,delay,color,life,x=player.x,z=player.z)=>zone(x,z,r,delay,kind,amount,color,life);
    if(Regional.stats[e.type]||e.type==='orc')e.castUntil=state.time+.72;
    switch(e.type){
      case 'thornBoar':
        e.chargeUntil=state.time+.7;cast('Briar snare',2.45,.8,0xc2e358);break;
      case 'fireGolem':cast('Molten slam',4,1.4,0xff632b,1,e.x,e.z);break;
      case 'sunScorpion':cast('Venom',2.6,1,0xbaff43);break;
      case 'tideCrab':cast('Tidal crush',3,1.2,0x40cdea);break;
      case 'iceStag':case 'ice':cast('Frost',3,1.2,0x8feaff);break;
      case 'duskBat':cast('Soul drain',2.5,1,0xdf6dff);break;
      case 'orc':cast('Blight burst',2.8,.95,0x83ff39);break;
      case 'dragon':cast('Arcane pulse',3.3,1.35,0xd975ff,1);break;
      case 'sandKing':cast('Dune eruption',3.6,1.35,0xffc24a,2);break;
      case 'storm':
        for(let i=-1;i<=1;i++)cast('Chain lightning',2.1,1.05+.2*(i+1),0x42efff,.6,player.x,player.z+i*4);
        break;
      case 'black':cast('Shadow rift',3.7,1.5,0xff174e,2);break;
      case 'wyrm':
        for(let i=-1;i<=1;i++)cast('Ashfall',2.4,1.25,0xff5a21,1,player.x+i*4,player.z);
        break;
    }
  }
  function cache(){
    if(++state.field.found!==3)return;
    const e=spawnEnemy(land()[2],true);
    e.secret=true;e.name='Vault keeper · '+land()[1];e.maxHp=e.hp*=1.4;
    addFloater(player.x,3.5,player.z,'The vault keeper awakens!','#ffcb76',19);
  }
  function vault(){
    if(!state.field?.key || interior.active || state.screen!=='play')return;
    if(!enterInterior({kind:'vault'}))return;
    state.field.key=false;
    const room=interior.active;
    room.shop={name:land()[1]+' vault',keeper:'Treasure keeper',items:[]};
    if(!room.treasure){
      room.treasure=new THREE.Group();
      room.root.add(room.treasure);
      for(let i=0;i<18;i++){
        const gem=new THREE.Mesh(new THREE.OctahedronGeometry(.3),new THREE.MeshToonMaterial({color:i%3?0xffbb48:land()[3]}));
        gem.position.set((i%6-2.5)*.63,1.6+Math.sin(i)*.2,room.counter.z-1.6-Math.floor(i/6)*.6);
        room.treasure.add(gem);
      }
    }
    room.treasure.visible=true;
  }
  return {tick,enemy,clear,reset,mark,smash,cache,vault,dress,animateDress};
})();
