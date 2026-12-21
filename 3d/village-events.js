'use strict';
window.WatchUI=(()=>{
  const banner=document.createElement('div'),strike=document.createElement('button');
  banner.id='watchEvent';strike.id='watchStrike';strike.textContent='Strike';
  banner.innerHTML='<strong></strong><div></div><progress max="100"></progress>';
  const style=document.createElement('style');
  style.textContent=`
  #watchEvent,#watchStrike{position:fixed;z-index:7;border:1px solid #cb9b65;background:#211529e8;color:#ffe1a4;text-align:center;font:bold 12px system-ui;box-shadow:0 3px 9px #170c2455}
  #watchEvent{top:calc(68px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);border-radius:13px;padding:6px 12px;pointer-events:none;white-space:nowrap}
  #watchEvent strong{font: bold 13px Georgia,serif;text-transform:uppercase}
  #watchEvent progress{display:block;width:100%;height:6px;accent-color:#ffb44a;margin-top:3px}
  #watchStrike{right:max(14px,env(safe-area-inset-right));top:43%;border-radius:50%;width:64px;height:64px;background:radial-gradient(#bc503c,#642339);touch-action:none;cursor:pointer}
  .move-right #watchStrike{right:auto;left:max(14px,env(safe-area-inset-left))}
  #watchStrike:active{filter:brightness(1.5)}
  @media(orientation:landscape){#watchEvent{top:calc(8px + env(safe-area-inset-top))}}
  @media(max-height:420px){#watchStrike{top:27%;width:54px;height:54px}}
  `;
  document.head.append(style);
  let solo,held=false,key=false,until=0,group,crystal,gems=[],previousHP=100;
  const models=new Map();
  function release(){held=key=false;until=0}
  strike.onpointerdown=e=>{strike.setPointerCapture(e.pointerId);held=true;until=performance.now()+120};
  strike.onlostpointercapture=()=>held=false;
  addEventListener('keydown',e=>{
    if(!strike.hidden&&strike.isConnected&&e.code==='Space'&&!e.target.closest?.('input,textarea,button,dialog')){
      key=true;e.preventDefault();
    }
  });
  addEventListener('keyup',e=>{if(e.code==='Space')key=false});
  addEventListener('blur',release);
  function attacking(){
    return strike.isConnected&&!strike.hidden&&(held||key||performance.now()<until);
  }
  function close(){
    release();solo=null;banner.remove();strike.remove();
    for(const m of models.values())m.dispose();
    models.clear();
    if(group){
      group.removeFromParent?.();group.parent?.remove(group);
      for(const obj of group.children){obj.geometry.dispose();obj.material.dispose()}
    }
    group=null;gems=[];previousHP=100;
  }
  function open(scene){
    group=new THREE.Group();scene.add(group);
    function jewel(size,color){
      const m=new THREE.Mesh(new THREE.OctahedronGeometry(size),new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.65}));
      m.scale.y=1.65;group.add(m);return m;
    }
    crystal=jewel(.58,0x42e8ff);
    for(let i=0;i<8;i++){
      const m=jewel(.29,0xffae27),a=i*Math.PI/4;
      m.position.set(Math.sin(a)*4,1,Math.cos(a)*4);gems.push(m);
    }
    document.body.append(banner,strike);
  }
  function draw(scene,e,me,time,dt,active,hunt){
    if(!e){if(group)close();return}
    if(!group)open(scene);
    const busy=hunt&&hunt.phase!=='roaming';
    group.visible=active&&!busy;banner.hidden=!active||!!busy;
    if(busy){
      strike.hidden=!active||hunt.phase!=='hunting';
      if(strike.hidden)release();
      return;
    }
    const fest=e.kind==='festival',live=e.phase==='active',warning=e.phase==='warning';
    const distance=Math.hypot(me.x,me.z);
    strike.hidden=!active||!live||fest||distance>12;
    if(strike.hidden)release();
    const title={invasion:'Village invasion',rush:'Boar rush',festival:'Stag festival'}[e.kind];
    banner.children[0].textContent=title+(live&&!fest?' · Wave '+e.wave+'/2':'');
    const info=warning?'Gather at the square':!live?(e.phase==='saved'?(fest?'Festival complete':'Village saved'):'Event lost'):
      distance>10?'Square · '+Math.round(distance)+' m':fest?e.score+'/8 lights':'Crystal '+e.hp+'% · '+e.score+' defeated';
    banner.children[1].textContent=info+' · '+Math.ceil(e.left)+'s';
    banner.children[2].value=fest?e.score*12.5:e.hp;
    crystal.visible=!fest;crystal.position.y=1.55+.15*Math.sin(time*3);crystal.rotation.y=time;
    if(previousHP>e.hp)crystal.material.emissive.setHex(0xff3210);
    else crystal.material.emissive.copy(crystal.material.color);
    previousHP=e.hp;
    gems.forEach((g,i)=>{g.visible=fest&&live&&!!(e.lights&(1<<i));g.rotation.y=time*2;g.position.y=.9+.23*Math.sin(time*3+i)});
    const units=fest&&!warning?[{id:'stag',type:'iceStag',x:0,z:0,facing:0,action:'Idle'}]:e.units;
    const seen=new Set();
    for(const u of units){
      seen.add(u.id);
      let m=models.get(u.id);
      if(!m){m=Regional.create(u.type);models.set(u.id,m);group.add(m.wrap)}
      m.wrap.position.set(u.x,0,u.z);m.wrap.rotation.y=u.facing;
      if(u.action==='Death'&&!m.fallen){m.die();m.fallen=true}
      m.update(dt,time,u.action);
    }
    for(const [id,m] of models)if(!seen.has(id)){m.dispose();models.delete(id)}
  }
  function tick(player,dt,active){
    if(!solo)solo=VillageEvents.create();
    const p={id:0,x:player.x,z:player.z,job:player.job,swing:0,input:{attack:active&&attacking()}};
    if(active)VillageEvents.step(solo,[p],dt);
    return p.swing?p.strikeFacing:null;
  }
  return {close,draw,tick,attacking,get solo(){return solo}};
})();
