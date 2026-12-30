'use strict';
const Lodge=(()=>{
  const C=Chronicle;
  const ultId=()=>({obsidian:'classic',celestial:'classic',crest:'classic'})[getLoadout().id]||getLoadout().id;
  const activeSpec=()=>C.specOf(state.hero||ultId());
  const canUseUltimate=()=>state.upSpentWave!==state.wave&&!!state.hero&&C.hasUltimate(state.hero,Warband.rank(state.hero.xp).level);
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
    state.upSpentWave=null;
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
    const ready = canUseUltimate() && state.charge>=100 && state.screen==='play' && !interior.active && !state.intro;
    const pct = canUseUltimate()?clamp(state.charge||0,0,100):0;
    if(state.town){
      const meter=$('practiceUP');
      if(meter){
        meter.hidden=!canUseUltimate();
        if(meter.value!==pct)meter.value=pct;
      }
    }
    if(fill){
      fill.style.width = pct + '%';
      fill.parentElement?.classList.toggle('up-spent',state.upSpentWave===state.wave);
    }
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
    if(!canUseUltimate()){state.charge=0;return;}
    const mult=window.Boons&&state.runBoons?Boons.summary(state.runBoons).chargeMult:1;
    state.charge=Math.min(100,state.charge+points*mult);
  }
  let _runeTex = null, _riposteTex = null;
  const _nb3Tex = {};
  function getVfxTex(key, file, repeatV = false){
    if(_nb3Tex[key] || typeof THREE==='undefined' || !THREE.TextureLoader) return _nb3Tex[key] || null;
    const t = new THREE.TextureLoader().load('ui/lobby-assets/' + file + '?v=1');
    if(repeatV){ t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; }
    _nb3Tex[key] = t;
    return t;
  }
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
  function makeScrollBeamMat(tex, color, opacity=0.95, scrollSpeed=-1.6){
    if(tex && THREE.ShaderMaterial){
      return new THREE.ShaderMaterial({
        uniforms:{
          uMap:{value:tex},
          uColor:{value:new THREE.Color(color)},
          uOpacity:{value:opacity},
          uTime:{value:0},
          uSpeed:{value:scrollSpeed}
        },
        vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader:`uniform sampler2D uMap; uniform vec3 uColor; uniform float uOpacity; uniform float uTime; uniform float uSpeed;
          varying vec2 vUv;
          void main(){
            vec2 uv = vec2(vUv.x, fract(vUv.y + uTime * uSpeed));
            float val = texture2D(uMap, uv).r;
            float fadeEnds = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.80, vUv.y);
            vec3 col = mix(uColor, vec3(1.0, 0.99, 0.94), smoothstep(0.55, 0.95, val));
            gl_FragColor = vec4(col, val * fadeEnds * uOpacity);
          }`,
        transparent:true, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending
      });
    }
    return new THREE.MeshBasicMaterial({map:tex||null,color,transparent:true,opacity,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending});
  }
  function setObjOpacity(obj, op){
    obj.traverse(o=>{
      if(!o.isMesh || !o.material) return;
      if(o.material.uniforms?.uOpacity) o.material.uniforms.uOpacity.value = op;
      else o.material.opacity = op;
    });
  }
  function tickObjTime(obj, dt){
    obj.traverse(o=>{
      if(o.isMesh && o.material?.uniforms?.uTime) o.material.uniforms.uTime.value += dt;
    });
  }
  function disposeObj(obj){
    obj.parent?.remove(obj);
    const geos=new Set(), mats=new Set();
    obj.traverse(o=>{
      if(!o.isMesh) return;
      if(o.geometry) geos.add(o.geometry);
      if(o.material) mats.add(o.material);
    });
    geos.forEach(g=>g.dispose?.());
    mats.forEach(m=>m.dispose?.());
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
    const layer=state.town?new THREE.Group():scene;
    if(state.town){
      layer.position.y=combatGround(x,z);
      currentMap.root.add(layer);
    }
    const beamTex=getVfxTex('beam','vfx-energy-beam.webp',true);
    const flameTex=getVfxTex('flame','vfx-flame-plume.webp',false);
    const slashTex=getVfxTex('slash','vfx-slash-arc.webp',false);
    const orbTex=getVfxTex('orb','vfx-magic-orb.webp',false);
    const rTex=getRuneTex();
    const makeRing=(inner,outer,color,opacity,y=0.08)=>{ const m=new THREE.Mesh(new THREE.RingGeometry(inner,outer,64), new THREE.MeshBasicMaterial({color,transparent:true,opacity,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending})); m.rotation.x=-Math.PI/2; m.position.set(x,y,z); m.renderOrder=43; layer.add(m); return m; };
    const makeCrossBeam=(w,h,color,opacity=0.95,speed=-1.6,yOff=0)=>{
      const g=new THREE.Group();
      const geo=new THREE.PlaneGeometry(w,h);
      const mat=makeScrollBeamMat(beamTex,color,opacity,speed);
      const p1=new THREE.Mesh(geo,mat), p2=new THREE.Mesh(geo,mat);
      p2.rotation.y=Math.PI/2;
      g.add(p1,p2); g.position.y=yOff; g.renderOrder=50;
      return g;
    };
    const makeFlamePlume=(w,h,color,opacity=0.95)=>{
      const g=new THREE.Group();
      const geo=new THREE.PlaneGeometry(w,h); geo.translate(0,h*0.5,0);
      const mat=new THREE.MeshBasicMaterial({map:flameTex,color,transparent:true,opacity,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending});
      const p1=new THREE.Mesh(geo,mat), p2=new THREE.Mesh(geo,mat);
      p2.rotation.y=Math.PI/2;
      g.add(p1,p2); g.renderOrder=50;
      return g;
    };
    const makeSlash=(w,h,color,opacity=0.95)=>{
      const mat=new THREE.MeshBasicMaterial({map:slashTex,color,transparent:true,opacity,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending});
      const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);
      m.renderOrder=52;
      return m;
    };
    const makeOrb=(size,color,opacity=0.92)=>{
      const mat=new THREE.MeshBasicMaterial({map:orbTex,color,transparent:true,opacity,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending});
      const m=new THREE.Mesh(new THREE.PlaneGeometry(size,size),mat);
      m.renderOrder=51;
      return m;
    };
    const anim=[];
    const pushAnim=(mesh,life,fn)=>anim.push({mesh,life,max:life,fn});
    if(rTex){
      const runeSize=Math.min(radius*1.35, 22);
      const rune=new THREE.Mesh(
        new THREE.PlaneGeometry(runeSize,runeSize),
        new THREE.MeshBasicMaterial({map:rTex,color:specColor,transparent:true,opacity:0.92,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending})
      );
      rune.rotation.x=-Math.PI/2;
      rune.position.set(x,0.16,z);
      rune.renderOrder=42;
      layer.add(rune);
      const spinDir=(id==='darkknight'||id==='nightblade'||id==='venomblade')?-1:1;
      pushAnim(rune,7.2,(t,p)=>{
        const grow=p<0.07 ? 0.45+0.55*(p/0.07) : 1.0+p*0.06;
        rune.scale.setScalar(grow);
        rune.rotation.z=p*0.65*spinDir;
        const fade=p<0.08 ? p/0.08 : Math.pow(Math.max(0,1-(p-0.08)/0.92),1.45);
        rune.material.opacity=0.92*fade;
      });
    }
    const faceCam=(m)=>{ if(typeof camera!=='undefined') m.quaternion.copy(camera.quaternion); };
    const run=()=>{ let alive=false; for(const a of anim){ a.life-=0.016; const t=Math.max(0,a.life/a.max); tickObjTime(a.mesh,0.016); a.fn(t,1-t); if(a.life>0) alive=true; else disposeObj(a.mesh); } if(alive) requestAnimationFrame(run); else if(layer!==scene)layer.removeFromParent(); };

    if(id==='paladin'||id==='classic'){
      // Dawnfall: NB3 scrolling golden cathedral beam + radiant halo burst + rising holy motes
      const ring=makeRing(0.7,1.4,specColor,0.92); const ring2=makeRing(0.4,0.85,0xfff8d6,0.85,0.12);
      const pillar=makeCrossBeam(4.6,12.5,0xffdc72,0.98,-2.1,6.0);
      pillar.position.set(x,6.0,z); layer.add(pillar);
      const coreBeam=makeCrossBeam(2.1,13.0,0xffffff,0.95,-3.0,6.2);
      coreBeam.position.set(x,6.2,z); layer.add(coreBeam);
      const flare=makeOrb(6.8,0xffe48a,0.95); flare.position.set(x,1.9,z); layer.add(flare);
      const motes=[]; for(let i=0;i<8;i++){ const a=(i/8)*Math.PI*2, r=1.8+Math.random()*radius*0.35; const mo=makeOrb(1.6+Math.random()*0.9,i%2?0xfff2b0:0xffd36a,0.88); mo.position.set(x+Math.cos(a)*r,0.8+Math.random()*1.5,z+Math.sin(a)*r); layer.add(mo); motes.push({m:mo,a,r}); }
      pushAnim(ring,0.75,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.88); ring.material.opacity=0.88*t; });
      pushAnim(ring2,0.55,(t,p)=>{ ring2.scale.setScalar(1+p*radius*0.52); ring2.material.opacity=0.78*t; });
      pushAnim(pillar,0.82,(t,p)=>{ pillar.scale.set(1+p*0.45,1+p*0.18,1+p*0.45); pillar.rotation.y+=0.03; setObjOpacity(pillar,0.98*Math.pow(t,0.7)); });
      pushAnim(coreBeam,0.72,(t,p)=>{ coreBeam.scale.set(1-p*0.35,1.05,1-p*0.35); setObjOpacity(coreBeam,0.95*t); });
      pushAnim(flare,0.6,(t,p)=>{ faceCam(flare); flare.scale.setScalar(0.7+p*0.9); flare.material.opacity=0.95*t; });
      for(const mo of motes) pushAnim(mo.m,0.78,(t,p)=>{ faceCam(mo.m); mo.m.position.y+=0.07; mo.m.scale.setScalar(0.8+p*0.5); mo.m.material.opacity=0.88*t; });
      burst(x,1.2,z,0xfff0a8,28,9); burst(x,2.2,z,0xffd36a,18,7);
    } else if(id==='darkknight'){
      // Soulreaver: 8 NB3 scrolling void-violet soul pillars + siphoning soul vortices curving inward
      const ring=makeRing(0.7,1.5,0xc94bff,0.95); const ring2=makeRing(0.4,0.95,0x450b66,0.85,0.12);
      const pillars=[]; for(let i=0;i<8;i++){ const a=(i/8)*Math.PI*2; const r=2.6+Math.random()*radius*0.42; const pm=makeCrossBeam(1.85,9.5,i%2?0xd15bff:0x8c2bff,0.92,2.2,4.6); pm.position.set(x+Math.cos(a)*r,4.6,z+Math.sin(a)*r); layer.add(pm); pillars.push(pm); }
      const souls=[]; for(let i=0;i<10;i++){ const a=(i/10)*Math.PI*2; const r=2.5+Math.random()*radius*0.45; const sm=makeOrb(1.8+Math.random()*0.9,i%2?0xe59cff:0x9b3bff,0.9); sm.position.set(x+Math.cos(a)*r,1.2+Math.random()*1.8,z+Math.sin(a)*r); layer.add(sm); souls.push({m:sm,a,r,y:sm.position.y}); }
      pushAnim(ring,0.75,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.88); ring.material.opacity=0.9*t; });
      pushAnim(ring2,0.6,(t,p)=>{ ring2.scale.setScalar(1+p*radius*0.58); ring2.material.opacity=0.75*t; });
      for(const pm of pillars) pushAnim(pm,0.75,(t,p)=>{ pm.scale.set(1+p*0.35,1+p*0.25,1+p*0.35); pm.rotation.y-=0.04; setObjOpacity(pm,0.92*t); });
      for(const s of souls) pushAnim(s.m,0.72,(t,p)=>{ faceCam(s.m); const rr=s.r*(1-p*0.82); const aa=s.a+p*2.6; s.m.position.set(x+Math.cos(aa)*rr,s.y*(1-p*0.3)+0.6,z+Math.sin(aa)*rr); s.m.material.opacity=0.9*t; });
      burst(x,1.3,z,0xc94bff,28,10); burst(x,2.0,z,0x3f0a5c,20,7);
    } else if(id==='warlord'||id==='auric'){
      // Earthsplitter: Glowing magma-cracked earth shards + erupting NB3 flame fissures + radial shockwave slashes
      const ring=makeRing(0.8,1.8,0xff8a3d,0.95); const ring2=makeRing(0.5,1.0,0xffd08a,0.85,0.1);
      const shards=[]; for(let i=0;i<16;i++){ const m=new THREE.Mesh(new THREE.DodecahedronGeometry(0.45+Math.random()*0.38,0), new THREE.MeshStandardMaterial({color:0x4a2c1c,emissive:i%2?0xff6a1a:0xffb04a,emissiveIntensity:0.85,roughness:0.75})); const a=(i/16)*Math.PI*2+Math.random()*0.2; const r=1.4+Math.random()*radius*0.42; m.position.set(x+Math.cos(a)*r,0.2,z+Math.sin(a)*r); m.rotation.set(Math.random(),Math.random(),Math.random()); layer.add(m); shards.push({m,a,r}); }
      const plumes=[]; for(let i=0;i<10;i++){ const a=(i/10)*Math.PI*2; const r=1.8+Math.random()*radius*0.38; const fp=makeFlamePlume(2.1,3.8+Math.random()*1.8,i%2?0xffa04a:0xff6a24,0.9); fp.position.set(x+Math.cos(a)*r,0.05,z+Math.sin(a)*r); layer.add(fp); plumes.push(fp); }
      const slashes=[]; for(let i=0;i<4;i++){ const a=(i/4)*Math.PI*2; const sl=makeSlash(5.5,5.5,0xffb454,0.88); sl.rotation.x=-Math.PI/2; sl.rotation.z=a; sl.position.set(x+Math.cos(a)*2.2,0.55,z+Math.sin(a)*2.2); layer.add(sl); slashes.push({m:sl,a}); }
      pushAnim(ring,0.8,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.85); ring.material.opacity=0.9*t; });
      pushAnim(ring2,0.55,(t,p)=>{ ring2.scale.setScalar(1+p*radius*0.55); ring2.material.opacity=0.75*t; });
      for(const s of shards) pushAnim(s.m,0.82,(t,p)=>{ s.m.position.y=Math.sin(p*Math.PI)*(2.0+s.r*0.14); s.m.material.emissiveIntensity=0.9*t; s.m.rotation.x+=0.09; s.m.rotation.z+=0.06; });
      for(const fp of plumes) pushAnim(fp,0.68,(t,p)=>{ fp.scale.set(0.8+p*0.45,0.6+Math.sin(p*Math.PI)*0.8,0.8+p*0.45); setObjOpacity(fp,0.9*t); });
      for(const s of slashes) pushAnim(s.m,0.55,(t,p)=>{ s.m.scale.setScalar(0.8+p*1.1); s.m.material.opacity=0.88*t; });
      burst(x,0.8,z,0xffa04a,30,10); burst(x,1.4,z,0x9a6238,18,6);
    } else if(id==='berserker'){
      // Bloodrage: 16 crossed NB3 painterly roaring flame plumes + spinning crimson fury slash arcs
      const ring=makeRing(0.8,2.0,0xff3a1f,0.95); const ring2=makeRing(0.4,1.2,0xffb14a,0.88,0.12);
      const flames=[]; for(let i=0;i<14;i++){ const a=(i/14)*Math.PI*2; const r=1.6+Math.random()*radius*0.46; const fp=makeFlamePlume(2.4+Math.random()*0.9,4.2+Math.random()*2.4,i%2?0xff5428:0xffb84a,0.96); fp.position.set(x+Math.cos(a)*r,0.05,z+Math.sin(a)*r); layer.add(fp); flames.push(fp); }
      const slashes=[]; for(let i=0;i<6;i++){ const a=(i/6)*Math.PI*2; const sl=makeSlash(4.8,4.8,i%2?0xff4422:0xffc24d,0.92); sl.position.set(x+Math.cos(a)*2.4,1.5+Math.random()*0.9,z+Math.sin(a)*2.4); sl.rotation.set(0.55,a,0.4); layer.add(sl); slashes.push({m:sl,a}); }
      pushAnim(ring,0.68,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.92); ring.material.opacity=0.95*t; });
      pushAnim(ring2,0.52,(t,p)=>{ ring2.scale.setScalar(1+p*radius*0.64); ring2.material.opacity=0.82*t; });
      for(const fm of flames) pushAnim(fm,0.68,(t,p)=>{ fm.scale.set(0.85+p*0.4,0.7+p*0.65,0.85+p*0.4); fm.rotation.y+=0.03; setObjOpacity(fm,0.96*t); });
      for(const s of slashes) pushAnim(s.m,0.55,(t,p)=>{ s.m.rotation.y=s.a+p*3.4; s.m.scale.setScalar(0.8+p*0.85); s.m.material.opacity=0.92*t; });
      burst(x,1.2,z,0xff5c38,32,12); burst(x,2.0,z,0xffb14a,22,8);
    } else if(id==='nightblade'||id==='auricf'){
      // Execution: 12 crisscrossing giant NB3 crescent phantom slashes + central violet shadow vortex
      const ring=makeRing(0.5,1.0,0xb388ff,0.92); const ring2=makeRing(0.3,0.7,0x451878,0.78,0.1);
      const core=makeOrb(5.8,0xb388ff,0.92); core.position.set(x,1.6,z); layer.add(core);
      const slashes=[]; for(let i=0;i<12;i++){ const sl=makeSlash(4.6+Math.random()*2.2,4.6+Math.random()*2.2,i%2?0xdcc4ff:0x8e42ff,0.96); const a=(i/12)*Math.PI*2; const r=1.4+Math.random()*Math.max(2.2,radius*0.34); sl.position.set(x+Math.cos(a)*r,1.2+Math.random()*1.8,z+Math.sin(a)*r); sl.rotation.set(Math.random()*1.4-0.7,a+Math.random()*0.6,Math.random()*Math.PI); layer.add(sl); slashes.push(sl); }
      pushAnim(ring,0.48,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.78); ring.material.opacity=0.88*t; });
      pushAnim(ring2,0.38,(t,p)=>{ ring2.scale.setScalar(1+p*radius*0.48); ring2.material.opacity=0.68*t; });
      pushAnim(core,0.5,(t,p)=>{ faceCam(core); core.scale.setScalar(0.6+p*1.1); core.material.opacity=0.9*t; });
      for(const m of slashes) pushAnim(m,0.44,(t,p)=>{ m.material.opacity=0.96*t; m.scale.setScalar(0.75+p*0.85); m.rotation.z+=0.07; });
      burst(x,1.4,z,0xb388ff,26,11); burst(x,1.0,z,0x4a1f7a,14,7);
    } else if(id==='venomblade'){
      // Plague Burst: Rising NB3 caustic toxic vortex clouds + erupting venom geyser plumes
      const ring=makeRing(0.7,1.4,0x5df28f,0.92); const cloud=makeRing(1.0,2.3,0x1d7a42,0.72,0.15);
      const orbs=[]; for(let i=0;i<18;i++){ const a=Math.random()*Math.PI*2; const r=1.0+Math.random()*radius*0.58; const om=makeOrb(2.2+Math.random()*1.8,i%2?0x5df28f:0xa8ff54,0.88); om.position.set(x+Math.cos(a)*r,0.8+Math.random()*1.4,z+Math.sin(a)*r); layer.add(om); orbs.push(om); }
      const plumes=[]; for(let i=0;i<8;i++){ const a=(i/8)*Math.PI*2; const r=2.0+Math.random()*radius*0.35; const fp=makeFlamePlume(2.0,3.6+Math.random()*1.5,i%2?0x4ee882:0x9aff4d,0.82); fp.position.set(x+Math.cos(a)*r,0.05,z+Math.sin(a)*r); layer.add(fp); plumes.push(fp); }
      pushAnim(ring,0.78,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.88); ring.material.opacity=0.9*t; });
      pushAnim(cloud,0.92,(t,p)=>{ cloud.scale.setScalar(1+p*radius*0.55); cloud.material.opacity=0.68*t; });
      for(const om of orbs) pushAnim(om,0.78,(t,p)=>{ faceCam(om); om.position.y+=0.05; om.scale.setScalar(0.8+p*0.75); om.material.opacity=0.88*t; });
      for(const fp of plumes) pushAnim(fp,0.72,(t,p)=>{ fp.scale.set(0.85+p*0.4,0.7+p*0.55,0.85+p*0.4); setObjOpacity(fp,0.82*t); });
      burst(x,1.1,z,0x5df28f,26,9); burst(x,1.6,z,0x9aff66,18,6);
    } else if(id==='beastmaster'||id==='scout'){
      // Arrow Storm: 22 sleek frosted NB3 energy-beam arrow streaks + icy frostburst flares on impact
      const ring=makeRing(0.8,1.5,0x7dd3fc,0.88);
      const bolts=[]; for(let i=0;i<22;i++){ const a=Math.random()*Math.PI*2; const r=0.8+Math.random()*radius*0.62; const b=makeCrossBeam(0.75,4.2,i%2?0xdff7ff:0x52ccff,0.95,-3.6,0); b.position.set(x+Math.cos(a)*r,8+Math.random()*3.5,z+Math.sin(a)*r); b.rotation.z=(Math.random()-0.5)*0.15; layer.add(b); bolts.push({m:b,r,a}); }
      const bursts=[]; for(let i=0;i<10;i++){ const a=(i/10)*Math.PI*2; const r=1.4+Math.random()*radius*0.48; const fb=makeOrb(2.2+Math.random()*1.1,i%2?0xbef4ff:0x5cc8ff,0.9); fb.position.set(x+Math.cos(a)*r,0.65,z+Math.sin(a)*r); layer.add(fb); bursts.push(fb); }
      pushAnim(ring,0.75,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.88); ring.material.opacity=0.8*t; });
      for(const b of bolts) pushAnim(b.m,0.58,(t,p)=>{ b.m.position.y=8.5-p*9.5; setObjOpacity(b.m,0.95*t); if(p>0.85) burst(b.m.position.x,0.4,b.m.position.z,0x9fe8ff,2,2); });
      for(const fb of bursts) pushAnim(fb,0.68,(t,p)=>{ faceCam(fb); fb.scale.setScalar(0.5+p*0.95); fb.material.opacity=0.9*t; });
      burst(x,1.0,z,0xb8efff,20,7);
    } else if(id==='sharpshooter'){
      // Piercing Volley: 8 blazing golden NB3 horizontal rail-beams + muzzle slash arcs + deadeye sunburst
      const ring=makeRing(0.5,1.1,0xffe066,0.92);
      const core=makeOrb(5.2,0xfff2a8,0.95); core.position.set(x,1.6,z); layer.add(core);
      const beams=[]; for(let i=0;i<8;i++){ const a=(i/8)*Math.PI*2; const bm=makeCrossBeam(1.25,radius*0.72,i%2?0xfff6b8:0xffd84d,0.96,-4.2,0); bm.rotation.z=Math.PI/2; bm.rotation.y=a; bm.position.set(x+Math.cos(a)*radius*0.34,1.55,z-Math.sin(a)*radius*0.34); layer.add(bm); beams.push(bm); }
      const slashes=[]; for(let i=0;i<8;i++){ const a=(i/8)*Math.PI*2; const sl=makeSlash(3.2,3.2,0xffe478,0.9); sl.position.set(x+Math.cos(a)*2.6,1.55,z-Math.sin(a)*2.6); sl.rotation.y=a+Math.PI/2; layer.add(sl); slashes.push({m:sl,a}); }
      pushAnim(ring,0.55,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.68); ring.material.opacity=0.88*t; });
      pushAnim(core,0.48,(t,p)=>{ faceCam(core); core.scale.setScalar(0.7+p*0.9); core.material.opacity=0.95*t; });
      for(const bm of beams) pushAnim(bm,0.5,(t,p)=>{ bm.scale.set(1-p*0.45,1+p*0.2,1-p*0.45); setObjOpacity(bm,0.96*t); });
      for(const s of slashes) pushAnim(s.m,0.46,(t,p)=>{ s.m.scale.setScalar(0.8+p*0.95); s.m.material.opacity=0.9*t; });
      burst(x,1.6,z,0xffe066,24,12);
    } else if(id==='archmage'||id==='sentinel'){
      // Starfall: 10 celestial mint-cyan NB3 scrolling starlight beams + swirling arcane star vortices
      const ring=makeRing(0.7,1.3,0x7ef2c6,0.92); const sigil=makeRing(1.5,1.8,0xd4fff2,0.8,0.1);
      const beams=[]; for(let i=0;i<10;i++){ const a=(i/10)*Math.PI*2+Math.random()*0.25; const r=1.4+Math.random()*radius*0.5; const bm=makeCrossBeam(1.65,9.5,i%2?0x9fffe0:0x4ce0ff,0.94,-2.6,0); bm.position.set(x+Math.cos(a)*r,7.5,z+Math.sin(a)*r); layer.add(bm); beams.push(bm); }
      const stars=[]; for(let i=0;i<12;i++){ const a=(i/12)*Math.PI*2; const r=1.2+Math.random()*radius*0.52; const st=makeOrb(2.5+Math.random()*1.2,i%2?0x7ef2c6:0x8be4ff,0.95); st.position.set(x+Math.cos(a)*r,1.1+Math.random()*2.8,z+Math.sin(a)*r); layer.add(st); stars.push(st); }
      pushAnim(ring,0.82,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.88); ring.material.opacity=0.85*t; });
      pushAnim(sigil,0.9,(t,p)=>{ sigil.scale.setScalar(1+p*0.45); sigil.material.opacity=0.75*t; sigil.rotation.z+=0.03; });
      for(const bm of beams) pushAnim(bm,0.72,(t,p)=>{ bm.position.y=7.5-p*5.5; bm.scale.set(1-p*0.35,1,1-p*0.35); setObjOpacity(bm,0.94*t); });
      for(const st of stars) pushAnim(st,0.78,(t,p)=>{ faceCam(st); st.scale.setScalar(0.65+p*0.85); st.material.opacity=0.95*t; });
      burst(x,1.5,z,0x8ff5d8,24,8); burst(x,2.5,z,0xd8fff3,14,5);
    } else if(id==='pyromancer'){
      // Meteor Storm: 12 descending flaming meteors with NB3 energy streaks + roaring NB3 impact flame plumes
      const ring=makeRing(0.9,1.8,0xff7b3a,0.95); const ring2=makeRing(1.2,2.0,0xffd07a,0.85,0.14);
      const meteors=[]; for(let i=0;i<10;i++){ const a=(i/10)*Math.PI*2+Math.random()*0.25; const r=1.4+Math.random()*radius*0.5; const mg=new THREE.Group(); const streak=makeCrossBeam(1.85,8.2,i%2?0xff7b3a:0xffc04a,0.95,-3.2,0); const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(0.55,0), new THREE.MeshStandardMaterial({color:0x3a1810,emissive:0xff5a14,emissiveIntensity:1.15,roughness:0.75,flatShading:true})); rock.position.y=-3.2; const glow=makeOrb(2.2,0xffa63d,0.95); glow.position.y=-3.2; mg.add(streak,rock,glow); mg.userData.glow=glow; mg.position.set(x+Math.cos(a)*r,10+Math.random()*3.5,z+Math.sin(a)*r); mg.rotation.z=0.22; layer.add(mg); meteors.push(mg); }
      const plumes=[]; for(let i=0;i<10;i++){ const a=(i/10)*Math.PI*2; const r=1.5+Math.random()*radius*0.48; const fp=makeFlamePlume(2.6,4.8+Math.random()*2.0,i%2?0xff6a24:0xffbd4a,0.94); fp.position.set(x+Math.cos(a)*r,0.05,z+Math.sin(a)*r); layer.add(fp); plumes.push(fp); }
      pushAnim(ring,0.85,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.88); ring.material.opacity=0.92*t; });
      pushAnim(ring2,0.7,(t,p)=>{ ring2.scale.setScalar(1+p*radius*0.6); ring2.material.opacity=0.8*t; });
      for(const mm of meteors) pushAnim(mm,0.68,(t,p)=>{ mm.position.y=11-p*11; mm.position.x-=0.08; if(mm.userData.glow) faceCam(mm.userData.glow); setObjOpacity(mm,0.95*t); if(p>0.85) burst(mm.position.x,0.6,mm.position.z,0xff7b3a,3,4); });
      for(const fp of plumes) pushAnim(fp,0.78,(t,p)=>{ fp.scale.set(0.75+p*0.65,0.6+p*0.75,0.75+p*0.65); setObjOpacity(fp,0.94*t); });
      burst(x,1.5,z,0xff7b3a,30,10); burst(x,2.5,z,0xffd07a,18,7);
    }
    requestAnimationFrame(run);
  }

  function applyUltStatus(specId, e, power) {
    if (!e || e.dead) return;
    if (specId === 'paladin') {
      e.staggered = Math.max(e.staggered || 0, e.boss ? 1.0 : 1.5);
      e.attackCd = Math.max(e.attackCd || 0, e.staggered);
    } else if (specId === 'darkknight') {
      e.exposed = Math.max(e.exposed || 0, 5);
    } else if (specId === 'warlord') {
      e.staggered = Math.max(e.staggered || 0, e.boss ? 1.2 : 1.8);
      e.attackCd = Math.max(e.attackCd || 0, e.staggered);
    } else if (specId === 'berserker') {
      e.burn = { dmg: Math.max(8, Math.round(power * 0.14)), ticks: 3, next: 1 };
    } else if (specId === 'nightblade') {
      e.exposed = Math.max(e.exposed || 0, 5);
    } else if (specId === 'venomblade') {
      e.chilled = Math.max(e.chilled || 0, player.level >= 5 ? 4.5 : 3.5);
      e.burn = { dmg: Math.max(10, Math.round(power * 0.16)), ticks: 4, next: 1 };
    } else if (specId === 'beastmaster') {
      e.chilled = Math.max(e.chilled || 0, 5);
      e.staggered = Math.max(e.staggered || 0, e.boss ? 0.6 : 0.9);
      e.attackCd = Math.max(e.attackCd || 0, e.staggered);
    } else if (specId === 'sharpshooter') {
      e.staggered = Math.max(e.staggered || 0, e.boss ? 1.0 : 1.5);
      e.attackCd = Math.max(e.attackCd || 0, e.staggered);
      e.exposed = Math.max(e.exposed || 0, 4);
    } else if (specId === 'archmage') {
      e.chilled = Math.max(e.chilled || 0, 4.5);
    } else if (specId === 'pyromancer') {
      e.burn = { dmg: Math.max(10, Math.round(power * 0.18)), ticks: 4, next: 1 };
    }
  }

  function ultimate(){
    if(!canUseUltimate())return;
    if(state.charge<100||state.screen!=='play'||interior.active||state.intro)return;
    const spec=activeSpec(), specId=spec.id;
    // Lock before applying damage: hits from the Ultra also award charge.
    state.upSpentWave=state.wave;
    state.charge=0;
    hud();
    const cx = player.x, cz = player.z;
    const radius={paladin:16,darkknight:16,warlord:18,berserker:18,nightblade:18,venomblade:19,beastmaster:26,sharpshooter:28,archmage:22,pyromancer:22}[specId]||16;
    const targets=enemies.filter(e=>!e.dead&&Math.hypot(e.x-cx,e.z-cz)<radius);
    // Toned-down defensive windows so Ultras never make heroes invincible
    if(specId==='paladin')player.invuln=Math.max(player.invuln||0,player.level>=5?1.8:1.2);
    if(player.level>=25)player.invuln=Math.max(player.invuln||0,1.0);
    if(specId==='warlord')player.hp=Math.min(player.maxHp,player.hp+(player.level>=5?.16:.10)*player.maxHp);
    if(specId==='berserker')player.frenzy=Math.max(player.frenzy||0,player.level>=5?4.5:3.0);
    if(specId==='archmage'){if(ability)endAbility();abilityCd=0;}
    ultVfx(specId, radius);
    for(let i=0;i<6;i++)globalThis.WorldVisuals?.impact(player,i*Math.PI/3,spec.hex||0xffd36a,false);
    if(typeof combat!=='undefined'&&combat?.decal){
      combat.decal(cx, cz, Math.min(radius*0.62, 10.5), spec.hex||0xffd36a, 7.2, specId);
    }
    // Medium-rate damage (cut ~50% from the old burst scaling)
    const ultScale=state.build?.mastery?3.8:player.level>=5?2.8:2.0;
    const power=(currentStats().attackDamage+5*(player.level-1))*ultScale;
    const multMap={paladin:1.05,darkknight:1.1,warlord:1.15,berserker:1.15,nightblade:1.1,venomblade:1.05,beastmaster:1.0,sharpshooter:1.2,archmage:1.15,pyromancer:1.25};
    const forceMap={paladin:2.0,darkknight:1.8,warlord:2.6,berserker:2.2,nightblade:1.8,venomblade:1.6,beastmaster:1.8,sharpshooter:2.6,archmage:2.0,pyromancer:2.2};
    let totalDealt=0;
    for(const e of targets){
      const mult=specId==='nightblade'&&e.hp<.5*e.maxHp?1.5:(multMap[specId]||1.1);
      const force=forceMap[specId]||2.0;
      const dealt=power*mult;
      totalDealt+=dealt;
      damageEnemy(e,dealt,angleTo(cx,cz,e.x,e.z),force);
      burst(e.x,2,e.z,spec.hex||0xffc067,10,6);
    }
    const practice=state.town;
    // Delayed 1.0s zone check: foes who remain inside the blast radius receive the Ultra's status effect!
    setTimeout(() => {
      if (practice || state.screen !== 'play' || state.town) return;
      for (const e of enemies) {
        if (!e.dead && Math.hypot(e.x - cx, e.z - cz) < radius) {
          applyUltStatus(specId, e, power);
          burst(e.x, 1.8, e.z, spec.hex || 0xffd36a, 8, 5);
        }
      }
    }, 1000);
    if(specId==='darkknight'&&totalDealt>0){
      const heal=Math.min(Math.round(player.maxHp*0.30),Math.round(totalDealt*(player.level>=5?.12:.08)));
      player.hp=Math.min(player.maxHp,player.hp+heal);
      say('+'+heal+' HP','#c94bff');
    }
    state.charge=0;
    state.hitstop=Math.max(state.hitstop||0,.055);
    if(typeof fovKick==='function') fovKick(6.0);
    yell(spec.ultName+'!!!');
    AudioSys.levelUp();shake(specId==='warlord'||specId==='berserker'||specId==='pyromancer'?0.48:0.38);hud();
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
    const specialized=specs.some(sp=>sp.id===h?.spec);
    const b=panel((specialized?spec.name:C.baseClassNames[h?.loadout])+' path · Lv '+level);
    if(!h)return journalText(b,'Enter the world with a saved hero to train.');
    const specGrid=journalText(b,'','div');
    specGrid.className='lodge-grid';
    for(const sp of specs){
      const price=C.specPrice(h,sp.id,Warband.rank(h.xp).level);
      const label=sp.id===h.spec?'Active':price===10000?'Switch · 10,000g + 100 shards':'Lv 10 · 1,000g';
      row(specGrid,sp.name+' · '+label,()=>{
        if(price===null||price===10000&&(h.shards||0)<100)return;
        if(price&&!window.confirm('Confirm '+label+'?'))return;
        buy(d=>{
          if(C.specPrice(d,sp.id,Warband.rank(d.xp).level)!==price||price===10000&&(d.shards||0)<100||!C.setSpec(d,sp.id))return null;
          if(price===10000)d.shards-=100;
          return price;
        },skills);
      },sp.id===h.spec||price===null);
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
      if(key==='class'&&!specialized){journalText(b,'Specialization · Lv 10 · 1,000g');continue;}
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
      if(state.runLoot)state.runLoot.shards+=dropped;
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
