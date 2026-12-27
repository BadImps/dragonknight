'use strict';
// The lobby shares the game's renderer and loaded models. Its orthographic
// pass keeps the feet, light rings and nameplates aligned on every screen.
window.LobbyStage = (() => {
  const T = THREE;
  const weapons = {classic:['1H_Sword','Badge_Shield'], auric:['2H_Axe'], auricf:['Knife','Knife_Offhand'], scout:['2H_Crossbow'], sentinel:['2H_Staff']};
  const rigs = {classic:'knight', auric:'barbarian', auricf:'rogueHooded', scout:'rogue', sentinel:'mage'};
  const classes = {classic:'Knight', auric:'Reaver', auricf:'Rogue', scout:'Archer', sentinel:'Mage'};
  const hours = {Morning:8.8, Day:14, Sunset:17.45, Night:22};
  const weather = ['Local','Clear','Rain','Snow','Embers'];
  function selectedMap(hero) {
    let chosen;
    try { chosen = sessionStorage.getItem('dk3_campaign_map'); } catch {}
    const checkpoint = window.WorldState?.read()?.map;
    const progress = GameProgress.read();
    return [chosen,checkpoint,hero?.map,'highland'].find(id => id && GameProgress.isUnlocked(progress,id));
  }

  function lightMap(renderer,ready=false){
   const field=document.createElement('canvas');field.width=field.height=512;
   const g=field.getContext('2d');
   g.translate(256,256);
   const grad=g.createRadialGradient(0,0,0,0,0,255);
   for(const [p,c] of [[0,'#ffeb9bb0'],[.42,'#ffd27977'],[.72,'#ffc46355'],[.85,'#ffb94c24'],[1,'#ffbd3c00']])grad.addColorStop(p,c);
   if(ready){
   const emerald=g.createRadialGradient(0,0,0,0,0,255);
   for(const [p,c] of [[0,'#76ffccd0'],[.6,'#02ed85c9'],[.74,'#44ff9bef'],[.8,'#29ffa496'],[1,'#0bde8700']])emerald.addColorStop(p,c);
   g.fillStyle=emerald;
 }else g.fillStyle=grad;
 g.fillRect(-256,-256,512,512);
   g.strokeStyle=ready?'#baffdd':'#fff1c2fc';g.lineWidth=ready?9:5;
   for(const r of [184,196]){g.beginPath();g.arc(0,0,r,0,2*Math.PI);g.stroke()}
   for(let i=0;i<24;i++){g.rotate(Math.PI/12);g.fillStyle=ready?'#c8ffdf':'#fff0b8';g.beginPath();g.moveTo(0,179);g.lineTo(5,164);g.lineTo(0,i%3?157:139);g.lineTo(-5,164);g.closePath();g.fill()}
   const shadow=g.createRadialGradient(0,0,0,0,0,143);shadow.addColorStop(0,'#180d19ef');shadow.addColorStop(.63,'#241320aa');shadow.addColorStop(1,'#1c111900');g.fillStyle=shadow;g.fillRect(-160,-160,320,320);
   const texture=new T.CanvasTexture(field);texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return texture;
  }
  function fireTexture(){
   const image=document.createElement('canvas');image.width=image.height=128;
   const c=image.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64);
   for(const [r,color] of [[0,'#fffad6'],[.11,'#ffb935cc'],[.32,'#ff6c2466'],[1,'#fd5e0000']])g.addColorStop(r,color);
   c.fillStyle=g;c.fillRect(0,0,128,128);return new T.CanvasTexture(image);
  }
  function contactShadow(){
    const image=document.createElement('canvas');image.width=image.height=128;
    const c=image.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64);
    for(const [r,color] of [[0,'#000000b8'],[.55,'#00000059'],[1,'#00000000']])g.addColorStop(r,color);
    c.fillStyle=g;c.fillRect(0,0,128,128);return new T.CanvasTexture(image);
  }

  function create(home,{renderer,scene,sun,models,getWorld,hostTime},inspect) {
    const layout=home.querySelector('.lobby-layout'), names=home.querySelector('.lobby-stage-names');
    const stage=new T.Scene(), stageCam=new T.OrthographicCamera(-1,1,1,-1,.1,8000);
    stageCam.position.set(0,3000*Math.sin(.24),3000*Math.cos(.24));
    stageCam.lookAt(0,0,0);
    const cam=new T.PerspectiveCamera(46,2,.08,320);
    const budget=GameBudget.create(renderer,scene,cam,sun,'explorer');
    const fill=new T.HemisphereLight(0xfff1e0,0xac8498,1.02),key=new T.DirectionalLight(0xffe4b9,1.17),rim=new T.DirectionalLight(0x9eceff,1);
    key.position.set(-3,5,4);rim.position.set(4,3,-2);stage.add(fill,key,rim);
    const glow=lightMap(renderer), lamps=[], actorsById=new Map();
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const effects=hostTime?LobbyEffects.create(layout,stage,stageCam,actorsById,hostTime,reduced):null;
    const green=effects?lightMap(renderer,true):null;
    const state={team:[],time:'Sunset',weather:'Local'};
    let W,H,portrait,world,clock=0,spin=0,lift=0,visible=false,gesture=null,frame=0,previous=0,lastMapId,lastWorldTry=0;
    const tall=()=>portrait;
    try {
      const prefs=JSON.parse(localStorage.getItem('dk3_lobby'));
      if(Object.hasOwn(hours,prefs?.time))state.time=prefs.time;
      if(weather.includes(prefs?.weather))state.weather=prefs.weather;
    } catch {}
    function atmosphere(time,sky) {
      state.time=time;state.weather=sky;
      try { localStorage.setItem('dk3_lobby',JSON.stringify({time,weather:sky})); } catch {}
      renderer.shadowMap.needsUpdate=true;
    }
    function resize(){
      const w=home.clientWidth,h=home.clientHeight;
      if(!w||!h||!visible)return;
      portrait=h>w;
      W=portrait?410:1100;H=portrait?820:550;
      effects?.resize(W,H);
      const scale=Math.min(w/W,h/H);
      layout.style.transform='translate(-50%,-50%) scale('+scale+')';
      layout.classList.toggle('tall',portrait);
      const viewWidth=w/scale,viewHeight=h/scale;
      Object.assign(stageCam,{left:-viewWidth/2,right:viewWidth/2,top:viewHeight/2,bottom:-viewHeight/2});
      stageCam.updateProjectionMatrix();
      cam.aspect=w/h;
      cam.fov=2*Math.atan(Math.tan((portrait?59:46)*Math.PI/360)*viewHeight/H)*180/Math.PI;
      cam.updateProjectionMatrix();
      budget.resize(w,h);
      positionTeam(false);
      lift=cameraLift();
    }
    function hero(player) {
      const {id,loadout}=player;
      const data=models[rigs[loadout]] || models.knight;
      if(!data)throw Error('Missing hero model');
      const root=T.SkeletonUtils.clone(data.scene);
      root.traverse(o=>{
        if(/^handslot[._]?[lr]$/i.test(o.name)){
          for(const item of [...o.children])if(!item.isBone&&!(weapons[loadout]||weapons.classic).includes(item.name))o.remove(item);
        }
        if(o.isMesh){
          o.material=o.material.clone();
          if(loadout==='auricf'&&o.material.map)o.material.map=Toon.blackUniform(o.material.map);
        }
      });
      const box=new T.Box3().setFromObject(root);
      root.scale.setScalar(1/(box.max.y-box.min.y));
      root.position.y=-new T.Box3().setFromObject(root).min.y;
      Toon.applyToObject(root);
      dressHero(root,player.look);
      Equipment.paint(root,player);
      Toon.addOutlines(root,.011);
      const group=new T.Group(),disc=new T.Mesh(new T.PlaneGeometry(1.22,1.22),new T.MeshBasicMaterial({map:glow,transparent:true,depthWrite:false}));
      disc.rotation.x=-Math.PI/2;disc.position.y=-.003;
      // soft contact shadow under the hero so it sits on the ground instead of floating
      const contact=new T.Mesh(new T.PlaneGeometry(1.6,1.6),new T.MeshBasicMaterial({map:contactShadow(),transparent:true,depthWrite:false}));
      contact.rotation.x=-Math.PI/2;contact.position.y=-.006;
      group.add(root,contact,disc);
      const mixer=new T.AnimationMixer(root);
      const clip=name=>mixer.clipAction(data.animations.find(a=>a.name===name));
      const idle=clip('Idle'),walk=clip('Walking_A'),cheer=clip('Cheer');
      idle.play();mixer.update(.15+actorsById.size*.16);
      const label=document.createElement('button');
      label.className='hero-tag';label.dataset.player=id;label.dataset.loadout=loadout;
      label.onclick=()=>inspect(id);
      names.append(label);stage.add(group);
      const actor={id,root,disc,contact,group,mixer,idle,walk,cheer,label,turn:0};
      effects?.prepare(actor);
      return actor;
    }
    function drop(a){
      stage.remove(a.group);a.label.remove();a.mixer.stopAllAction();a.mixer.uncacheRoot(a.root);
      a.group.traverse(o=>{
        if(o.isMesh)o.material.dispose();
        if(o.isSkinnedMesh)o.skeleton.dispose();
        if(o.name==='WarbandPortrait')o.geometry.dispose();
      });
      a.disc.geometry.dispose();
      a.contact?.geometry.dispose();
    }
    function formation(index){
     const count=state.team.length;
     if(count>4){
       const cols=tall()?(count<=8?2:3):Math.ceil(count/2);
       const rows=Math.ceil(count/cols), row=Math.floor(index/cols);
       const n=Math.min(cols,count-row*cols);
       const x=W/2+(index%cols-(n-1)/2)*(tall()?266:760)/cols;
       const line=(tall()?472:300)/rows;
       return [x,(tall()?590:383)-row*line,Math.min(line-(tall()?44:42),(tall()?245:700)/cols)];
     }
     if(tall()){
      if(count===1)return [205,551,288];
      if(count===2)return [137+136*index,551,172];
      if(count===3)return [[205,568,135],[142,335,119],[268,335,119]][index];
      return [140+130*(index%2),index<2?568:335,index<2?135:119];
     }
     const width=[0,0,265,222,185][count];
     return [550+(index-(count-1)/2)*width,effects?364:369,[0,249,235,213,183][count]];
    }
    function positionTeam(animate){
      state.team.forEach((id,i)=>{
        const a=actorsById.get(id);
        const [x,y,h]=formation(i);
        a.x=x;a.y=y;a.h=h;
        if(!animate||a.px==null){a.px=x;a.py=y;a.ph=h}
      });
    }
    function ensureWorld(mapId){
      if(!mapId||world?.id===mapId) return;
      disposeLights();
      try { world=getWorld(mapId); spin=0; }
      catch (error) { world=null; console.error('LobbyStage: world build failed', error); }
      if(world&&!world.root.getObjectByName('LobbyLights')){
        const lights=new T.Group();lights.name='LobbyLights';world.root.add(lights);
        buildLights(lights);
        world.villagers?.addPatrols();
        world.villagers?.patrols.forEach((walker,i)=>{
          const dir=i?-1:1,z=i?-7:-4.4;
          walker.route=[{x:-5*dir,z,yaw:dir*1.57,act:'home'},{x:5*dir,z,yaw:-dir*1.57,dwell:1.5}];
          Object.assign(walker,{home:walker.route[0],x:(i?-.4:-2.7)*dir,z,yaw:dir*1.57,from:0,to:1,dir:1,state:'walk'});
        });
      }
    }
    function update(players,mapId,room){
      // Network ids, not names or classes, identify the individual rigs.
      const next=players.map(p=>p.id);
      for(const [id,a] of actorsById)if(!next.includes(id)){drop(a);actorsById.delete(id)}
      state.team=next;
      layout.classList.toggle('crowd',next.length>4);
      layout.classList.toggle('packed',next.length>8);
      for(const p of players){
        let a=actorsById.get(p.id);
        const signature=JSON.stringify([p.loadout,p.look,p.finish,p.bag]);
        if(a?.signature!==signature){
          if(a)drop(a);
          a=hero(p);a.signature=signature;actorsById.set(p.id,a);
          if(!p.self&&!reduced)arrive(a);
        }
        a.label.classList.toggle('is-ready',!!p.ready);
        a.disc.material.map=p.ready&&green?green:glow;
        const name=document.createElement('strong'),detail=document.createElement('small');
        name.textContent=p.name;detail.textContent=p.status;
        a.label.classList.toggle('mine',p.self);
        a.label.classList.toggle('leader',!!p.host);
        a.label.title=p.name+' · '+p.status;
        a.label.replaceChildren(name,detail);
        a.solo=(room?.mode==='solo');
        a.label.hidden=a.solo;
      }
      lastMapId = mapId;
      ensureWorld(mapId);
      if(room?.countdown)gesture=null;
      effects?.update(players,room);
      positionTeam(!reduced);
    }
    function arrive(a){
     a.start=clock;a.until=0;a.walk.reset().play();a.idle.stop();a.cheer.stop();
     a.label.hidden=true;
    }
    function drawTeam(dt){
     effects?.begin();
     const blend=1-Math.exp(-9*dt);
     for(const a of actorsById.values()){
      a.px+=(a.x-a.px)*blend;a.py+=(a.y-a.py)*blend;a.ph+=(a.h-a.ph)*blend;
      let x=a.px,y=a.py,h=a.ph,angle=(W/2-x)*.0009+a.turn;
      if(a.start!=null){
       const t=Math.min(1,(clock-a.start)/1.6);
       x+=(1-t)*(a.x>W/2?1:-1)*a.ph*.48;y-=(1-t)*a.ph*.68;
       h*=.52+.48*t;angle+=(a.x>W/2?-.32:.32)*(1-t);
       if(t===1){a.start=null;a.walk.fadeOut(.18);a.idle.reset().fadeIn(.18).play();a.label.hidden=!!a.solo}
      }
      if(effects)({x,y,h,angle}=effects.place(a,state.team.indexOf(a.id),x,y,h,angle));
      const base=H/2-y;
      a.group.position.set(x-W/2,0,-base/Math.sin(.24));
      a.group.scale.setScalar(h);
      a.root.rotation.y=angle;
      const gap=effects&&state.team.length<=4?(tall()?15:20):Math.max(9,h*.073);
      a.label.style.left=x+'px';a.label.style.top=(y+gap)+'px';
      a.mixer.update(effects?.departing ? 0 : dt);
      effects?.animate(a,x,y,h);
     }
     try { renderer.render(stage,stageCam); } finally { effects?.end(); }
    }
    function disposeLights(){
      for(const lamp of lamps) lamp.aura.material.dispose();
      lamps[0]?.aura.material.map.dispose();
      lamps.length=0;
    }
    function buildLights(lights){
     const wood=new T.MeshStandardMaterial({color:0x412332}),metal=new T.MeshStandardMaterial({color:0xb47731,metalness:.35}),flare=fireTexture();
     for(const side of [-1,1]){
      const holder=new T.Group();holder.position.set(side*3.5,0,-1.2);
      for(const [y,r,b,len,mat] of [[.8,.07,.11,1.6,wood],[.2,.16,.2,.4,metal],[1.57,.29,.14,.3,metal],[1.72,.31,.31,.07,wood]]){
       const mesh=new T.Mesh(new T.CylinderGeometry(r,b,len,8),mat);mesh.position.y=y;holder.add(mesh)
      }
      const fire=new T.Mesh(new T.OctahedronGeometry(.21),new T.MeshBasicMaterial({color:0xffbb37}));fire.position.y=1.95;
      const aura=new T.Sprite(new T.SpriteMaterial({map:flare,blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
      aura.position.set(0,1.98,.1);aura.scale.setScalar(2.6);
      const light=new T.PointLight(0xff8c3a,1,5);light.position.y=1.9;
      holder.add(fire,aura,light);lights.add(holder);lamps.push({fire,aura,light,holder,side});
     }
    }
    function cameraLift(){
      return tall() ? (state.team.length>=3 ? 1 : 0) : (state.team.length>4 ? .8 : 0);
    }
    function drawWorld(dt){
     const hour=hours[state.time]+(reduced?0:.14*Math.sin(clock*.023));
     world.climate.update(clock,hour,state.weather==='Local'?'Auto':state.weather);
     const pan=reduced?0:.22*Math.sin(clock*.14);
     const high=cameraLift();
     lift=dt===0?high:lift+(high-lift)*(1-Math.exp(-6*dt));
     cam.position.set(pan+spin,2.05+lift*1.75,(tall()?6.45:5.8));
     cam.lookAt(0,(tall()?1.05:1.29)-lift*.99,-5);
     const night=state.time==='Night';
     fill.intensity=night ? .74 : 1.02;
     key.intensity=night ? .93 : 1.17;
     rim.intensity=night ? 1.34 : 1;
     for(const [i,lamp] of lamps.entries()){
      lamp.holder.position.x=lamp.side*(tall()?1.2+.45*lift:3.5);
      lamp.holder.position.z=tall()?-1.6:-1.2;
      const intensity=1+.1*Math.sin(clock*12+i)+.13*Math.sin(clock*6-i);
      lamp.fire.scale.set(.9,intensity*1.8,.9);lamp.fire.rotation.z=.13*Math.cos(clock*9+i);
      lamp.aura.scale.setScalar(intensity*2.6);lamp.light.intensity=intensity*1.8;
     }
     world.update(clock,cam.position.x,cam.position.z);budget.prepare(world,Math.min(dt,.023));
     // Hide combat-only objects for this pass, without changing their game state.
     const hidden=scene.children.filter(o=>o.visible&&o!==world.root&&!o.isLight&&o!==sun.target);
     for(const o of hidden)o.visible=false;
     try {renderer.render(scene,cam)} finally {for(const o of hidden)o.visible=true}
    }
    function draw(now){
      if(!visible)return;
      frame=requestAnimationFrame(draw);
      if((!W||!H) && visible) resize();
      if(!W||!H||document.hidden||now-previous<1000/32)return;
      const dt=Math.min((now-previous)/1000,.12);previous=now;clock+=dt;
      if(!world && lastMapId && now-lastWorldTry > 2000){
        lastWorldTry = now;
        ensureWorld(lastMapId);
      }
      try {
        if(world) drawWorld(dt);
        else {
          renderer.setClearColor(0x140d19,1);
          renderer.clear();
        }
      } catch (error) {
        console.error('LobbyStage: world draw failed', error);
        world=null;
        try { renderer.setClearColor(0x140d19,1); renderer.clear(); } catch {}
      }
      renderer.autoClear=false;
      renderer.clearDepth();
      try { drawTeam(dt); } catch (error) { console.error('LobbyStage: team draw failed', error); }
      finally { renderer.autoClear=true; }
    }
    function setVisible(value){
      if(visible===value)return;
      visible=value;
      if(value){window.__dk3RendererOwner='menu'; resize();previous=performance.now();frame=requestAnimationFrame(draw)}
      else {if(window.__dk3RendererOwner==='menu') window.__dk3RendererOwner='game'; cancelAnimationFrame(frame);gesture=null;}
    }
    const observer=new ResizeObserver(resize);
    observer.observe(home);
    window.addEventListener('resize', resize);
    const point=e=>{
      const bounds=layout.getBoundingClientRect();
      return [(e.clientX-bounds.left)*W/bounds.width,(e.clientY-bounds.top)*H/bounds.height];
    };
    layout.onpointerdown=e=>{
      if(e.target.closest('button')||gesture||layout.dataset.phase!=='lobby')return;
      const [x,y]=point(e);
      const a=[...actorsById.values()].find(a=>Math.abs(x-a.px)<.43*a.ph&&y<a.py+5&&y>a.py-a.ph);
      gesture={id:e.pointerId,x,start:x,a,turn:a?.turn||0,pan:spin};layout.setPointerCapture(e.pointerId);
    };
    layout.onpointermove=e=>{
      if(gesture?.id!==e.pointerId)return;
      const [x]=point(e);gesture.x=x;
      if(gesture.a)gesture.a.turn=gesture.turn+(x-gesture.start)*.016;
      else spin=T.MathUtils.clamp(gesture.pan+(gesture.start-x)*.009,-3,3);
    };
    layout.onpointerup=e=>{
      if(gesture?.id!==e.pointerId)return;
      if(gesture.a&&Math.abs(gesture.x-gesture.start)<5)inspect(gesture.a.id);
      gesture=null;
    };
    layout.onpointercancel=()=>gesture=null;
    return {update,setVisible,atmosphere,state,emote:effects?.emote,dispose(){
      setVisible(false);observer.disconnect();
      window.removeEventListener('resize', resize);
      for(const a of actorsById.values())drop(a);
      actorsById.clear();glow.dispose();green?.dispose();effects?.dispose();
      disposeLights();
      layout.onpointerdown=layout.onpointerup=layout.onpointermove=layout.onpointercancel=null;
    }};
  }
  return {create,classes,selectedMap,hours,weather};
})();
