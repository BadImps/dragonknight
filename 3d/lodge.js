'use strict';
const Lodge=(()=>{
  const C=Chronicle;
  const ultId=()=>({obsidian:'classic',celestial:'classic',crest:'classic'})[getLoadout().id]||getLoadout().id;
  const activeSpec=()=>C.specOf(state.hero||ultId());
  const path=()=>C.classes[state.hero?.loadout||getLoadout().id]||C.classes.classic;
  const ultColor=()=>activeSpec().color||'#ffd36a';
  const say=(text,color='#ffda85')=>addFloater(player.x,3,player.z,text,color,17);
  const yell=(text)=>{ const msg=String(text||'').toUpperCase(); state.yell={text:msg,until:state.time+1.8,color:ultColor(),big:true}; const f=document.getElementById('ultFlash'); if(f){ f.textContent=msg; f.style.setProperty('--ult-color',ultColor()); f.classList.remove('show'); void f.offsetWidth; f.classList.add('show'); } };
  const season=()=>new Date().toISOString().slice(0,7);
  const modes=C.modes;
  function refresh(){
    const before=state.build?.hp||0;
    state.build=C.bonuses(state.hero,player.level);
    player.maxHp+=state.build.hp-before;
    player.hp=Math.max(1,Math.min(player.maxHp,player.hp+state.build.hp-before));
    if(state.hero)Equipment.paint(player.character.root,state.hero);
    Wilds.dress();
  }
  function reset(){
    state.build=null;
    state.charge=0;
    state.day=C.day();
    state.counter=0;
    refresh();
    hud();
  }
  function hud(){
    const guardBtn=$('btnGuard');
    const fill=$('ultFill');
    const color=ultColor();
    document.documentElement.style.setProperty('--ult-color', color);
    const ready = state.charge>=100 && !state.town && state.screen==='play' && !interior.active && !state.intro;
    const pct = clamp(state.charge||0,0,100);
    if(fill) fill.style.width = pct + '%';
    if(guardBtn){
      guardBtn.classList.toggle('ult-ready', !!ready);
      if(ready){
        guardBtn.disabled=false;
        guardBtn.setAttribute('aria-label','UP: '+activeSpec().ultName);
        guardBtn.title = activeSpec().ultName+' (U)';
        if(guardBtn.dataset.mode !== 'ult' || guardBtn.dataset.spec !== activeSpec().id){
          const sid = activeSpec().id;
          guardBtn.innerHTML = '<img class="ult-medallion" src="ui/lobby-assets/icon-btn-up.webp?v=1" alt=""><span class="ult-tag">UP</span>';
          guardBtn.dataset.mode = 'ult';
          guardBtn.dataset.spec = sid;
        }
      } else {
        if(guardBtn.dataset.mode !== 'guard'){
          guardBtn.innerHTML = '<img class="btn-medallion" src="ui/lobby-assets/icon-btn-guard.webp?v=1" alt="">';
          guardBtn.dataset.mode = 'guard';
          guardBtn.dataset.spec = '';
        }
        guardBtn.setAttribute('aria-label','Timed block');
        guardBtn.title = 'Block (B)';
      }
    }
    state.ultReady = !!ready;
  }
  function charge(points){
    const mult=window.Boons&&state.runBoons?Boons.summary(state.runBoons).chargeMult:1;
    state.charge=Math.min(100,state.charge+points*mult);
  }
  let _runeTex = null, _riposteTex = null;
  function getRuneTex(){
    if(_runeTex || typeof THREE==='undefined' || !THREE.TextureLoader) return _runeTex;
    _runeTex = new THREE.TextureLoader().load('ui/lobby-assets/vfx-rune-decal.webp?v=1');
    return _runeTex;
  }
  function getRiposteTex(){
    if(_riposteTex || typeof THREE==='undefined' || !THREE.TextureLoader) return _riposteTex;
    _riposteTex = new THREE.TextureLoader().load('ui/lobby-assets/vfx-riposte-flare.webp?v=1');
    return _riposteTex;
  }
  function flashRiposteVin(){
    if(typeof document==='undefined') return;
    const v=document.getElementById('riposteVin');
    if(!v) return;
    v.classList.remove('show'); void v.offsetWidth; v.classList.add('show');
  }
  function riposteFlareVfx(color=0x86f3ff, size=3.4){
    const tex=getRiposteTex();
    if(!tex || typeof scene==='undefined' || typeof camera==='undefined') return;
    const mat=new THREE.MeshBasicMaterial({map:tex,color,transparent:true,opacity:0.98,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending});
    const m=new THREE.Mesh(new THREE.PlaneGeometry(size,size),mat);
    m.position.set(player.x,1.55,player.z);
    m.renderOrder=60;
    scene.add(m);
    let life=0.38, max=0.38;
    const tick=()=>{
      life-=0.016;
      const p=1-Math.max(0,life/max);
      m.quaternion.copy(camera.quaternion);
      m.scale.setScalar(0.45+p*1.15);
      mat.opacity=Math.max(0,1-p*p);
      if(life>0) requestAnimationFrame(tick);
      else { scene.remove(m); m.geometry?.dispose?.(); mat.dispose?.(); }
    };
    requestAnimationFrame(tick);
  }
  function ultVfx(id, radius){
    const specColor = ({
      paladin:0xffd36a,classic:0xffd36a,
      darkknight:0xc94bff,
      warlord:0xff9a3c,auric:0xff9a3c,
      berserker:0xff5c38,
      nightblade:0xb388ff,auricf:0xb388ff,
      venomblade:0x5df28f,
      beastmaster:0x7dd3fc,scout:0x7dd3fc,
      sharpshooter:0xffe066,
      archmage:0x7ef2c6,sentinel:0x7ef2c6,
      pyromancer:0xff7b3a
    })[id]||0xffd36a;
    const x=player.x, z=player.z;
    const makeRing=(inner,outer,color,opacity,y=0.08)=>{ const m=new THREE.Mesh(new THREE.RingGeometry(inner,outer,64), new THREE.MeshBasicMaterial({color,transparent:true,opacity,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending})); m.rotation.x=-Math.PI/2; m.position.set(x,y,z); scene.add(m); return m; };
    const anim=[];
    const pushAnim=(mesh,life,fn)=>anim.push({mesh,life,max:life,fn});
    const rTex=getRuneTex();
    if(rTex){
      const runeSize=Math.min(radius*1.35, 22);
      const rune=new THREE.Mesh(
        new THREE.PlaneGeometry(runeSize,runeSize),
        new THREE.MeshBasicMaterial({map:rTex,color:specColor,transparent:true,opacity:0.92,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending})
      );
      rune.rotation.x=-Math.PI/2;
      rune.position.set(x,0.16,z);
      rune.renderOrder=42;
      scene.add(rune);
      const spinDir=(id==='darkknight'||id==='nightblade'||id==='venomblade')?-1:1;
      pushAnim(rune,7.2,(t,p)=>{
        const grow=p<0.07 ? 0.45+0.55*(p/0.07) : 1.0+p*0.06;
        rune.scale.setScalar(grow);
        rune.rotation.z=p*0.65*spinDir;
        const fade=p<0.08 ? p/0.08 : Math.pow(Math.max(0,1-(p-0.08)/0.92),1.45);
        rune.material.opacity=0.92*fade;
      });
    }
    const run=()=>{ let alive=false; for(const a of anim){ a.life-=0.016; const t=Math.max(0,a.life/a.max); a.fn(t,1-t); if(a.life>0) alive=true; else { scene.remove(a.mesh); a.mesh.geometry?.dispose?.(); a.mesh.material?.dispose?.(); } } if(alive) requestAnimationFrame(run); };
    if(id==='paladin'||id==='classic'){
      const ring=makeRing(0.6,1.2,specColor,0.9); const ring2=makeRing(0.4,0.8,0xfff6c8,0.8,0.12);
      const pillar=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.8,8,24,1,true), new THREE.MeshBasicMaterial({color:0xfff2a8,transparent:true,opacity:0.25,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));
      pillar.position.set(x,4,z); scene.add(pillar);
      pushAnim(ring,0.7,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.9); ring.material.opacity=0.8*t; });
      pushAnim(ring2,0.5,(t,p)=>{ ring2.scale.setScalar(1+p*radius*0.5); ring2.material.opacity=0.7*t; });
      pushAnim(pillar,0.7,(t,p)=>{ pillar.scale.set(1+p*0.6,1+p*0.2,1+p*0.6); pillar.material.opacity=0.28*t; });
      burst(x,1.2,z,0xfff0a8,28,9); burst(x,2.2,z,0xffd36a,18,7);
    } else if(id==='darkknight'){
      const ring=makeRing(0.7,1.5,0xc94bff,0.95); const ring2=makeRing(0.4,0.9,0x2e0842,0.85,0.12);
      const pillars=[]; for(let i=0;i<8;i++){ const a=(i/8)*Math.PI*2; const r=2.5+Math.random()*radius*0.45; const pMesh=new THREE.Mesh(new THREE.CylinderGeometry(0.35,0.8,7,10,1,true), new THREE.MeshBasicMaterial({color:i%2?0x9f2bff:0x3f0a5c,transparent:true,opacity:0.6,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending})); pMesh.position.set(x+Math.cos(a)*r,3.5,z+Math.sin(a)*r); scene.add(pMesh); pillars.push(pMesh); }
      pushAnim(ring,0.75,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.9); ring.material.opacity=0.9*t; });
      pushAnim(ring2,0.6,(t,p)=>{ ring2.scale.setScalar(1+p*radius*0.6); ring2.material.opacity=0.75*t; });
      for(const pm of pillars) pushAnim(pm,0.65,(t,p)=>{ pm.scale.set(1+p*0.5,1+p*0.35,1+p*0.5); pm.material.opacity=0.6*t; });
      burst(x,1.3,z,0xc94bff,28,10); burst(x,2.0,z,0x3f0a5c,20,7);
    } else if(id==='warlord'||id==='auric'){
      const ring=makeRing(0.8,1.8,0xff8a3d,0.95); const ring2=makeRing(0.5,1.0,0xffd08a,0.8,0.1);
      const shards=[]; for(let i=0;i<18;i++){ const m=new THREE.Mesh(new THREE.BoxGeometry(.35,.8+Math.random()*1.2,.35), new THREE.MeshBasicMaterial({color:i%2?0x8a5a35:0xffb06a,transparent:true,opacity:0.9})); const a=Math.random()*Math.PI*2; const r=1+Math.random()*radius*0.45; m.position.set(x+Math.cos(a)*r,0,z+Math.sin(a)*r); m.rotation.set(Math.random(),Math.random(),Math.random()); scene.add(m); shards.push({m,a,r}); }
      pushAnim(ring,0.8,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.85); ring.material.opacity=0.9*t; });
      pushAnim(ring2,0.55,(t,p)=>{ ring2.scale.setScalar(1+p*radius*0.55); ring2.material.opacity=0.7*t; });
      for(const s of shards) pushAnim(s.m,0.8,(t,p)=>{ s.m.position.y = Math.sin(p*Math.PI)*(1.2+s.r*0.08); s.m.material.opacity=0.9*t; s.m.rotation.x+=0.08; });
      burst(x,0.8,z,0xffa04a,30,10); burst(x,1.4,z,0x9a6238,18,6);
    } else if(id==='berserker'){
      const ring=makeRing(0.8,2.0,0xff3a1f,0.95); const ring2=makeRing(0.4,1.2,0xffb14a,0.85,0.12);
      const flames=[]; for(let i=0;i<16;i++){ const a=(i/16)*Math.PI*2; const r=1.5+Math.random()*radius*0.55; const fm=new THREE.Mesh(new THREE.ConeGeometry(0.45,2.2+Math.random()*1.8,7), new THREE.MeshBasicMaterial({color:i%2?0xff5c38:0xffb14a,transparent:true,opacity:0.85,blending:THREE.AdditiveBlending,depthWrite:false})); fm.position.set(x+Math.cos(a)*r,1.1,z+Math.sin(a)*r); scene.add(fm); flames.push(fm); }
      pushAnim(ring,0.65,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.95); ring.material.opacity=0.95*t; });
      pushAnim(ring2,0.5,(t,p)=>{ ring2.scale.setScalar(1+p*radius*0.65); ring2.material.opacity=0.8*t; });
      for(const fm of flames) pushAnim(fm,0.55,(t,p)=>{ fm.scale.y=1+p*0.9; fm.position.y=1.1+p*1.2; fm.material.opacity=0.85*t; });
      burst(x,1.2,z,0xff5c38,32,12); burst(x,2.0,z,0xffb14a,22,8);
    } else if(id==='nightblade'||id==='auricf'){
      const ring=makeRing(0.5,1.0,0xb388ff,0.9); const ring2=makeRing(0.3,0.7,0x3b1a5a,0.7,0.1);
      const slashes=[]; for(let i=0;i<10;i++){ const m=new THREE.Mesh(new THREE.PlaneGeometry(0.35,2.8+Math.random()*2.2), new THREE.MeshBasicMaterial({color:i%2?0xd2b6ff:0x7a3cff,transparent:true,opacity:0.85,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending})); const a=(i/10)*Math.PI*2; const r=2+Math.random()*Math.max(2,radius*0.35); m.position.set(x+Math.cos(a)*r,1.2+Math.random()*1.6,z+Math.sin(a)*r); m.rotation.set(Math.random()*0.6,a,Math.random()*0.6-0.3); scene.add(m); slashes.push(m); }
      pushAnim(ring,0.45,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.75); ring.material.opacity=0.85*t; });
      pushAnim(ring2,0.35,(t,p)=>{ ring2.scale.setScalar(1+p*radius*0.45); ring2.material.opacity=0.6*t; });
      for(const m of slashes) pushAnim(m,0.35,(t,p)=>{ m.material.opacity=0.9*t; m.scale.y=1+p*0.8; m.position.y+=0.02; });
      burst(x,1.4,z,0xb388ff,26,11); burst(x,1.0,z,0x4a1f7a,14,7);
    } else if(id==='venomblade'){
      const ring=makeRing(0.7,1.4,0x5df28f,0.9); const cloud=makeRing(1.0,2.2,0x1d6b3c,0.65,0.15);
      const orbs=[]; for(let i=0;i<18;i++){ const a=Math.random()*Math.PI*2; const r=1+Math.random()*radius*0.75; const om=new THREE.Mesh(new THREE.SphereGeometry(0.28+Math.random()*0.25,8,8), new THREE.MeshBasicMaterial({color:i%2?0x5df28f:0x9aff66,transparent:true,opacity:0.85,blending:THREE.AdditiveBlending,depthWrite:false})); om.position.set(x+Math.cos(a)*r,0.8+Math.random()*0.9,z+Math.sin(a)*r); scene.add(om); orbs.push(om); }
      pushAnim(ring,0.75,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.9); ring.material.opacity=0.9*t; });
      pushAnim(cloud,0.9,(t,p)=>{ cloud.scale.setScalar(1+p*radius*0.55); cloud.material.opacity=0.65*t; });
      for(const om of orbs) pushAnim(om,0.7,(t,p)=>{ om.position.y+=0.04; om.scale.setScalar(1+p*0.7); om.material.opacity=0.85*t; });
      burst(x,1.1,z,0x5df28f,26,9); burst(x,1.6,z,0x9aff66,18,6);
    } else if(id==='beastmaster'||id==='scout'){
      const ring=makeRing(0.8,1.4,0x7dd3fc,0.85);
      const bolts=[]; for(let i=0;i<22;i++){ const m=new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.03,2.4,6), new THREE.MeshBasicMaterial({color:i%2?0xd8f4ff:0x7dd3fc,transparent:true,opacity:0.9})); const a=Math.random()*Math.PI*2; const r=Math.random()*radius*0.9; m.position.set(x+Math.cos(a)*r,7+Math.random()*3,z+Math.sin(a)*r); m.rotation.x=Math.PI/2; m.rotation.z=a; scene.add(m); bolts.push({m,r,a}); }
      pushAnim(ring,0.7,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.95); ring.material.opacity=0.75*t; });
      for(const b of bolts) pushAnim(b.m,0.55,(t,p)=>{ b.m.position.y = 8 - p*9; b.m.material.opacity=0.9*t; if(p>0.85){ burst(b.m.position.x,0.4,b.m.position.z,0x9fe8ff,2,2); } });
      burst(x,1.0,z,0xb8efff,20,7);
    } else if(id==='sharpshooter'){
      const ring=makeRing(0.5,1.0,0xffe066,0.9);
      const beams=[]; for(let i=0;i<6;i++){ const a=(i/6)*Math.PI*2; const bm=new THREE.Mesh(new THREE.CylinderGeometry(0.08,0.18,radius*0.9,8), new THREE.MeshBasicMaterial({color:i%2?0xfff6b8:0xffe066,transparent:true,opacity:0.85,blending:THREE.AdditiveBlending,depthWrite:false})); bm.rotation.z=Math.PI/2; bm.rotation.y=a; bm.position.set(x+Math.cos(a)*radius*0.35,1.5,z-Math.sin(a)*radius*0.35); scene.add(bm); beams.push(bm); }
      pushAnim(ring,0.5,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.6); ring.material.opacity=0.85*t; });
      for(const bm of beams) pushAnim(bm,0.45,(t,p)=>{ bm.scale.x=1-p*0.6; bm.scale.z=1-p*0.6; bm.material.opacity=0.85*t; });
      burst(x,1.6,z,0xffe066,24,12);
    } else if(id==='archmage'||id==='sentinel'){
      const ring=makeRing(0.7,1.2,0x7ef2c6,0.9); const sigil=makeRing(1.5,1.7,0xcfffee,0.75,0.1);
      const beams=[]; for(let i=0;i<10;i++){ const m=new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.35,6,8), new THREE.MeshBasicMaterial({color:i%2?0x9fffe0:0x55d6b0,transparent:true,opacity:0.55,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending})); const a=Math.random()*Math.PI*2; const r=Math.random()*radius*0.8; m.position.set(x+Math.cos(a)*r,8,z+Math.sin(a)*r); scene.add(m); beams.push(m); }
      pushAnim(ring,0.8,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.9); ring.material.opacity=0.8*t; });
      pushAnim(sigil,0.9,(t,p)=>{ sigil.scale.setScalar(1+p*0.4); sigil.material.opacity=0.7*t; sigil.rotation.z += 0.02; });
      for(const m of beams) pushAnim(m,0.65,(t,p)=>{ m.position.y = 8-p*8; m.material.opacity=0.55*t; m.scale.x = 1-p*0.5; m.scale.z = 1-p*0.5; });
      burst(x,1.5,z,0x8ff5d8,24,8); burst(x,2.5,z,0xd8fff3,14,5);
    } else if(id==='pyromancer'){
      const ring=makeRing(0.9,1.8,0xff7b3a,0.95); const ring2=makeRing(1.2,2.0,0xffd07a,0.8,0.14);
      const meteors=[]; for(let i=0;i<12;i++){ const a=Math.random()*Math.PI*2; const r=Math.random()*radius*0.8; const mm=new THREE.Mesh(new THREE.CylinderGeometry(0.28,0.55,7,10), new THREE.MeshBasicMaterial({color:i%2?0xff7b3a:0xffb84d,transparent:true,opacity:0.85,blending:THREE.AdditiveBlending,depthWrite:false})); mm.position.set(x+Math.cos(a)*r,10+Math.random()*4,z+Math.sin(a)*r); scene.add(mm); meteors.push(mm); }
      pushAnim(ring,0.85,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.9); ring.material.opacity=0.9*t; });
      pushAnim(ring2,0.7,(t,p)=>{ ring2.scale.setScalar(1+p*radius*0.6); ring2.material.opacity=0.75*t; });
      for(const mm of meteors) pushAnim(mm,0.65,(t,p)=>{ mm.position.y=12-p*12; mm.material.opacity=0.9*t; if(p>0.85) burst(mm.position.x,0.6,mm.position.z,0xff7b3a,3,4); });
      burst(x,1.5,z,0xff7b3a,30,10); burst(x,2.5,z,0xffd07a,18,7);
    }
    requestAnimationFrame(run);
  }

  function ultimate(){
    if(state.town||state.charge<100||state.screen!=='play'||interior.active||state.intro)return;
    const spec=activeSpec(), specId=spec.id;
    state.charge=0;
    const radius={paladin:16,darkknight:16,warlord:18,berserker:18,nightblade:18,venomblade:19,beastmaster:26,sharpshooter:28,archmage:22,pyromancer:22}[specId]||16;
    const targets=enemies.filter(e=>!e.dead&&Math.hypot(e.x-player.x,e.z-player.z)<radius);
    if(specId==='paladin')player.invuln=player.level>=5?4:2;
    if(player.level>=25)player.invuln=Math.max(2,player.invuln);
    if(specId==='warlord')player.hp=Math.min(player.maxHp,player.hp+(player.level>=5?.3:.18)*player.maxHp);
    if(specId==='berserker')player.frenzy=Math.max(player.frenzy||0,player.level>=5?6:3.5);
    if(specId==='archmage'){if(ability)endAbility();abilityCd=0;}
    ultVfx(specId, radius);
    if(typeof combat!=='undefined'&&combat?.decal){
      combat.decal(player.x, player.z, Math.min(radius*0.62, 10.5), spec.hex||0xffd36a, 7.2, specId);
    }
    const ultScale=state.build?.mastery?8:player.level>=5?5.5:3.5;
    const power=(currentStats().attackDamage+5*(player.level-1))*ultScale;
    const multMap={paladin:1.25,darkknight:1.35,warlord:1.45,berserker:1.4,nightblade:1.3,venomblade:1.25,beastmaster:1.25,sharpshooter:1.5,archmage:1.45,pyromancer:1.6};
    const forceMap={paladin:2.6,darkknight:2.4,warlord:3.5,berserker:3.0,nightblade:2.4,venomblade:2.0,beastmaster:2.2,sharpshooter:3.8,archmage:2.6,pyromancer:3.0};
    let totalDealt=0;
    for(const e of targets){
      // Status effects applied across all enemies in the heavy AoE zone.
      if(specId==='paladin'){
        e.staggered=Math.max(e.staggered||0,e.boss?1.0:1.5);
        e.attackCd=Math.max(e.attackCd||0,e.staggered);
      }
      if(specId==='darkknight')e.exposed=Math.max(e.exposed||0,6);
      if(specId==='warlord'){
        e.staggered=Math.max(e.staggered||0,e.boss?1.2:2.0);
        e.attackCd=Math.max(e.attackCd||0,e.staggered);
      }
      if(specId==='berserker')e.burn={dmg:Math.max(10,Math.round(power*0.14)),ticks:3,next:1};
      if(specId==='nightblade')e.exposed=Math.max(e.exposed||0,5);
      if(specId==='venomblade'){
        e.chilled=Math.max(e.chilled||0,player.level>=5?5:3.5);
        e.burn={dmg:Math.max(12,Math.round(power*0.18)),ticks:5,next:1};
      }
      if(specId==='beastmaster')e.chilled=Math.max(e.chilled||0,6);
      if(specId==='sharpshooter'){
        e.staggered=Math.max(e.staggered||0,e.boss?1.1:1.8);
        e.attackCd=Math.max(e.attackCd||0,e.staggered);
        e.exposed=Math.max(e.exposed||0,5);
      }
      if(specId==='archmage')e.chilled=Math.max(e.chilled||0,4);
      if(specId==='pyromancer')e.burn={dmg:Math.max(14,Math.round(power*0.2)),ticks:4,next:1};
      const mult=specId==='nightblade'&&e.hp<.5*e.maxHp?2:(multMap[specId]||1.3);
      const force=forceMap[specId]||2.6;
      const dealt=power*mult;
      totalDealt+=dealt;
      damageEnemy(e,dealt,angleTo(player.x,player.z,e.x,e.z),force);
      burst(e.x,2,e.z,spec.hex||0xffc067,12,7);
    }
    if(specId==='darkknight'&&totalDealt>0){
      const heal=Math.round(totalDealt*(player.level>=5?.35:.2));
      player.hp=Math.min(player.maxHp,player.hp+heal);
      say('+'+heal+' HP','#c94bff');
    }
    state.charge=0;
    state.hitstop=Math.max(state.hitstop||0,.075);
    if(typeof fovKick==='function') fovKick(7.5);
    yell(spec.ultName+'!!!');
    AudioSys.levelUp();shake(specId==='warlord'||specId==='berserker'||specId==='pyromancer'?0.6:0.48);hud();
  }

  function counter(dodge){
    if(state.time<state.counter)return;
    state.counter=state.time+.7;
    charge(20);
    if(typeof dismissTip==='function')dismissTip('parry');
    if(dodge){
      say('Perfect dodge!','#9deaff');
      player.dashCd=.25;
      state.slowMo=Math.max(state.slowMo||0,.12);
      if(typeof fovKick==='function') fovKick(-3.2);
      flashRiposteVin();
      riposteFlareVfx(0x9deaff,2.6);
      AudioSys.parry?.();
      if(player.level>=10)player.hp=Math.min(player.maxHp,player.hp+Math.floor(player.maxHp*.05));
      return;
    }
    window.DailyRewards?.record('parry',1);
    state.runParries=(state.runParries||0)+1;
    player.riposte=2.5;
    state.hitstop=Math.max(state.hitstop||0,.055);
    state.slowMo=Math.max(state.slowMo||0,.25);
    if(typeof fovKick==='function') fovKick(-4.2);
    flashRiposteVin();
    riposteFlareVfx(0x86f3ff,3.8);
    AudioSys.parry?.();
    shake(.28);
    say('PARRY! RIPOSTE!','#86f3ff');
    burst(player.x,1.5,player.z,0x86f3ff,16,7);
    for(const e of enemies){
      if(!e.dead && Math.hypot(player.x-e.x,player.z-e.z)<5.5){
        if(player.level>=15)e.chilled=3;
        damageEnemy(e,currentStats().attackDamage+5*(player.level-1),angleTo(player.x,player.z,e.x,e.z),2.6);
      }
    }
  }
  function panel(title){
    const body=journalPanel(title);
    journal.scrollTop=0;
    body.className='lodge';
    return body;
  }
  function row(parent,label,action,disabled=false){
    const button=journalButton(parent,label,action);
    button.disabled=disabled;
    return button;
  }
  function buy(change,redraw){
    const wallet=C.commit(state.hero,state.wallet,change,Warband.save,GameProgress);
    if(!wallet){
      journalText($('journalBody'),'Could not complete that change. Check your materials, gold and storage.');
      return;
    }
    state.wallet=wallet;
    $('bagBtn').textContent='Inventory & Inspect · '+(state.hero.bag?.length||0);
    refresh();redraw();AudioSys.coin();
  }
  function skills(){
    const h=state.hero||Warband.selected();
    const level=state.hero&&state.screen!=='menu'?player.level:Warband.rank(h?.xp).level;
    const spec=C.specOf(h||getLoadout().id);
    const specs=C.classSpecs(h?.loadout||getLoadout().id);
    const b=panel(spec.name+' path · Lv '+level);
    if(!h)return journalText(b,'Enter the world with a saved hero to train.');
    const specGrid=journalText(b,'','div');
    specGrid.className='lodge-grid';
    for(const sp of specs){
      row(specGrid,`${sp.name}${sp.id===spec.id?' (Active)':''} · ${sp.ultName}`,()=>buy(d=>C.setSpec(d,sp.id)?0:null,skills),sp.id===spec.id);
    }
    const free=C.budget(h,level);
    journalText(b,`${free.attributes} attribute points · 1 per level after level 1`);
    const grid=journalText(b,'','div');
    grid.className='lodge-grid';
    function learn(key){buy(draft=>C.train(draft,level,key)?0:null,skills);}
    for(const [key,title,desc] of [
      ['strength','Strength','+2 damage'],['vitality','Vitality','+12 HP'],
      ['agility','Agility','+2% speed'],['focus','Intelligence','−2% cooldown']
    ]){
      const n=h.attributes?.[key]||0;
      row(grid,`${title} ${n} · ${desc}`,()=>learn(key),!free.attributes||((key==='agility'||key==='focus')&&n>=25));
    }
    journalText(b,`${free.talents} skill points · 1 every five levels. Choose a branch to train.`);
    for(const [key,title,desc] of [['class',spec.talent[0],spec.talent[1]],['power',spec.power[0],spec.power[1]],['ward',spec.ward[0],spec.ward[1]]]){
      const n=h.talents?.[key]||0;
      row(b,`${title} ${n}/5 · ${desc}`,()=>learn(key),!free.talents||n>=5);
    }
    journalText(b,`Lv 1 · Starter ${spec.ultName} unlocked early! Lv 5 upgrades it to full power — ${spec.ultDesc} Charge by hitting enemies, parrying or dodging. Tap the full meter or press U.`);
    for(const [lv,skill] of [[10,'Second wind · perfect dodges restore 5% HP'],[15,'Reprisal · parries chill attackers'],[20,'Overcharge · double charge from hits'],[25,'Sanctuary · casting UP shields you for 2 seconds']])
      journalText(b,`Lv ${lv} · ${skill} · ${level>=lv?'Active':'Locked'}`);
    journalText(b,`Lv 30 · ${spec.name} — +15% damage and stronger UP. ${level>=30?'Active':'Locked'}`);
    journalText(b,`Wear 3 legendary items of one element: +20% damage · ${state.build?.set?'Active':'Inactive'}`);
    const gold=state.screen!=='menu'?state.gold:GameProgress.read().coins;
    row(b,'Retrain all points · 250 gold',()=>buy(d=>{d.attributes={};d.talents={};if(d.specTalents)d.specTalents[spec.id]={};return 250;},skills),gold<250||(!h.attributes&&!h.talents));
  }
  function gearRow(parent,hero,item,action,click,disabled){
    const b=row(parent,'',click,disabled);
    RelicArt.describe(b,hero,item,action);
  }
  function smith(index){
    const h=state.hero;
    const b=panel('Blacksmith');
    if(!h)return journalText(b,'Enter the world with a saved hero to forge equipment.');
    const shards=h.shards||0;
    journalText(b,`${state.gold} gold · ${shards} shards · Defeat enemies or dismantle spare gear for shards.`);
    const item=h.bag?.[index];
    if(item){
      const rank=item.upgrade||0, price=50*(rank+1);
      RelicArt.describe(journalText(b,'','div'),h,item,Equipment.title(item));
      const craft=(op,element)=>buy(d=>C.craft(d,index,op,element),()=>smith(op==='salvage'?undefined:index));
      row(b,rank===15?'Fully tempered · +15':`Temper to +${rank+1} · ${price} gold + 1 shard`,()=>craft('temper'),rank>=15||state.gold<price||!shards);
      journalText(b,'One socket · 250 gold + 3 shards. Replacing a gem destroys the old gem.');
      ['Ember · +4 damage','Frost · +15 HP','Storm · −4% cooldown'].forEach((text,n)=>{
        row(b,text,()=>craft('socket',n),item.gem===n||shards<3||state.gold<250);
      });
      if(!item.worn){
        const salvage=row(b,`Dismantle · +${item.tier+rank+1} shards`,()=>{
          salvage.textContent='Confirm permanent dismantle';
          salvage.onclick=()=>craft('salvage');
        });
      }
      row(b,'Back to equipment',()=>smith());return;
    }
    row(b,'Merchant · gear, crafting & cosmetics',merchant);
    if(!h.bag?.length)journalText(b,'No equipment yet. Find a chest or craft your first piece.');
    h.bag?.forEach((piece,i)=>gearRow(b,h,piece,piece.worn?'Equipped':'Inspect',()=>smith(i)));
  }
  function merchant(){
    const b=panel('Travelling merchant'), h=state.hero, day=C.day();
    journalText(b,`${state.gold} gold · ${h.shards||0} shards · Stock rotates at midnight UTC.`);
    const full=(h.bag?.length||0)>=Equipment.CAPACITY;
    if(full)journalText(b,'Bag full. Make room before crafting or purchasing.');
    for(let i=0;i<3;i++){
      const item={slot:(day+i*3)%8,element:(day+i)%3,tier:i+1};
      const price=[125,350,950][i];
      const sold=h.stock?.day===day && h.stock.items.includes(i);
      gearRow(b,h,item,sold?'Sold':price+' gold',()=>buy(d=>{
        if(d.stock?.day!==day)d.stock={day,items:[]};
        if(d.stock.items.includes(i)||!Equipment.collect(d,item))return null;
        d.stock.items.push(i);return price;
      },merchant),sold||full||state.gold<price);
    }
    journalText(b,`Craft a rare ${Chronicle.lands[selectedMap][1]} relic · 5 shards + 150 gold`);
    const grid=journalText(b,'','div');grid.className='lodge-grid';
    Equipment.slots.forEach((slot,i)=>gearRow(grid,h,C.relic(selectedMap,i),slot,()=>buy(d=>{
      if(!(d.shards>=5)||!Equipment.collect(d,C.relic(selectedMap,i)))return null;
      d.shards-=5;return 150;
    },merchant),full||state.gold<150||!(h.shards>=5)));
    journalText(b,'Weapon & armour finishes · permanent, cosmetic only');
    ['Original','Solar','Glacial','Void'].forEach((name,i)=>{
      const owned=!i||h.finishes?.includes(i);
      row(b,`${name} · ${owned?'Equip':'1,500 gold'}`,()=>buy(d=>{
        if(!owned)(d.finishes||=[]).push(i);
        d.finish=i;return owned?0:1500;
      },merchant),i===(h.finish||0)||(!owned&&state.gold<1500));
    });
    row(b,'Back to blacksmith',()=>smith());
  }
  function seasonStats(h){
    return h?.season?.id===season()?h.season:{id:season(),kills:0,claimed:false,records:{}};
  }
  function rollShardDrop(e,rng=Math.random){
    if(e.boss)return rng()<0.90?2+Math.floor(rng()*3):0;
    if(e.elite||e.warden)return rng()<0.65?1:0;
    return rng()<0.25?1:0;
  }
  function track(e){
    const h=state.hero;
    if(e.secret){
      state.field.key=true;
      say('Vault key · use Interact');
    }
    if(!h)return;
    h.season=seasonStats(h);
    h.season.kills++;
    const dropped=rollShardDrop(e);
    if(dropped>0){
      h.shards=(h.shards||0)+dropped;
      addFloater(e.x,e.boss?3.1:2.2,e.z,`+${dropped} shard${dropped>1?'s':''}`,'#ffde95',e.boss?20:16);
      if(typeof burst==='function')burst(e.x,1.5,e.z,0xffde95,e.boss?18:8,e.boss?8:5);
    }
    if(e.warden){
      awardGear(C.relic(selectedMap,Math.floor(Math.random()*8),e.secret?3:2),e.x,e.z);
    }
  }
  function finish(win){
    const h=state.hero;
    if(!h)return '';
    h.season=seasonStats(h);
    const records=h.season.records;
    records[state.mode]=Math.max(state.score,records[state.mode]||0);
    if(win&&state.mode==='daily'&&h.daily!==state.day&&!h.dailyPending?.includes(state.day)){
      (h.dailyPending ||= []).push(state.day);
      h.dailyRun={day:state.day,count:3};
      return Warband.save(h)?' · Daily reward ready':' · Could not save bounty';
    }
    Warband.save(h);
    return '';
  }
  function adventures(){
    const b=panel('Adventures · '+modes[state.mode][0]);
    const h=state.hero, stats=seasonStats(h);
    journalText(b,`Season ${season()} · ${stats.kills} / 150 kills · ${state.field.found}/3 hidden chests. Find all three and defeat the keeper to enter the vault.`);
    if(h)row(b,stats.claimed?'Season reward claimed':'Claim season reward · 10 shards + legendary relic',()=>buy(d=>{
      const s=seasonStats(d);
      if(s.claimed||s.kills<150||!Equipment.collect(d,C.relic(selectedMap,0,4)))return null;
      s.claimed=true;d.season=s;d.shards=(d.shards||0)+10;return 0;
    },adventures),stats.claimed||stats.kills<150||(h.bag?.length||0)>=Equipment.CAPACITY);
    const board=Warband.list().map(hero=>[hero.name,seasonStats(hero).records[state.mode]||0]).sort((a,b)=>b[1]-a[1]);
    journalText(b,'Local leaderboard · best scores this month');
    for(const [i,[name,score]] of board.slice(0,5).entries())journalText(b,`${i+1}. ${name} · ${score}`);
    journalText(b,'Change mode to restart at wave 1. Your gold, equipment and experience are saved.');
    for(const [id,[title,desc]] of Object.entries(modes)){
      row(b,title,()=>{
        const confirm=panel(title);
        journalText(confirm,desc+' Starting a new run ends the current battle.');
        row(confirm,'Start '+title,()=>{
          journal.close();state.mode=id;startGame();snapCamera();
        });
        row(confirm,'Cancel',adventures);
      });
    }
    row(b,'Leave run for co-op portal',()=>{
      const confirm=panel('Co-op raid');
      journalText(confirm,'Leave the current battle and join a room. At the co-op portal choose Dragon raid.');
      row(confirm,'Open co-op',()=>location.assign('online.html'));
      row(confirm,'Cancel',adventures);
    });
  }
  return {reset,refresh,hud,ultimate,charge,counter,skills,smith,adventures,track,rollShardDrop,finish};
})();
if(typeof window!=='undefined')window.Lodge=Lodge;
