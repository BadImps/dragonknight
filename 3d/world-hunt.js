'use strict';
window.HuntUI=(()=>{
  const panel=document.createElement('div'),button=document.createElement('button');
  panel.id='huntPanel';
  panel.innerHTML='<strong></strong><progress max="1000"></progress><span></span>';
  panel.append(button);
  const style=document.createElement('style');
  style.textContent=`
  #huntPanel{position:fixed;z-index:8;top:calc(68px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);text-align:center;color:#ffe0a5;font:bold 12px system-ui;white-space:nowrap}
  #huntPanel.active{padding:7px 14px;background:#221428ef;border:1px solid #c49b62;border-radius:12px;pointer-events:none}
  #huntPanel:not(.active)>:not(button),#huntPanel.active button{display:none}
  #huntPanel:not(.active){margin-top:61px}
  #huntPanel strong{font:bold 14px Georgia,serif}
  #huntPanel progress{display:block;accent-color:#f36347;height:9px;width:100%;margin:3px auto}
  #huntPanel button{font:bold 12px system-ui;color:#ffdfa4;border:1px solid #d0a367;border-radius:18px;padding:7px 12px;background:linear-gradient(#623044,#321a32);cursor:pointer}
  @media(orientation:landscape){#huntPanel{top:calc(8px + env(safe-area-inset-top))}}
  `;
  document.head.append(style);
  let solo,request,round,model,clip,remove,heldUntil=0;
  const shots=new Map();
  button.onclick=()=>{request=round;heldUntil=performance.now()+350;button.blur()};
  function challenge(){return performance.now()<heldUntil?request:undefined}
  function disposeShot(m){m.parent?.remove(m);m.geometry.dispose();m.material.dispose()}
  function clear(){
    if(model)remove(model);
    model=clip=null;
    for(const m of shots.values())disposeShot(m);
    shots.clear();
  }
  function close(){clear();solo=null;round=null;heldUntil=0;panel.remove()}
  function tick(player,dt,active){
    if(!solo)solo=WorldHunt.create();
    if(!active)return null;
    const p={id:0,x:player.x,z:player.z,job:player.job,swing:0,input:{hunt:challenge(),attack:WatchUI.attacking()}};
    WorldHunt.step(solo,[p],dt);
    return p.swing?p.strikeFacing:null;
  }
  function follow(camera,me,h){
    if(!h||h.phase==='roaming'||Math.hypot(me.x-h.x,me.z-h.z)>22)return;
    const x=(me.x+h.x)/2,z=(me.z+h.z)/2;
    const d=camera.aspect<1?Math.min(36,17+Math.abs(me.x-h.x)*1.85):Math.max(14,Math.abs(me.z-h.z)*1.7);
    camera.position.set(x,d*.52,z+d*.94);camera.lookAt(x,1.65,z);
  }
  function draw(scene,h,me,active,dt,models,make,dispose,combat){
    if(!h){if(model)close();return}
    if(!panel.isConnected)document.body.append(panel);
    const kind=WorldHunt.types[h.type],roam=h.phase==='roaming',dead=h.phase==='victory';
    const distance=Math.hypot(me.x-h.x,me.z-h.z);
    if(round!==h.id){clear();round=h.id}
    if(!model){
      const asset=h.type===1?models.dragonEvolved:models.dragonNew||models.dragon;
      if(!asset)return;
      model=make(asset,kind.height,h.type===2?'#82d4ff':null);
      if(!model.wrap.parent)scene.add(model.wrap);
      remove=dispose;
      model.root.traverse(o=>{
        if(!o.isMesh)return;
        if(h.type===2)o.material.color?.setRGB(.25,1.4,2.1);
        o.material.emissive?.setHex(h.type===2?0x03172e:0x0e0301);
      });
    }
    panel.hidden=!active;
    panel.classList.toggle('active',!roam);
    button.disabled=distance>16;
    button.textContent=(distance>16?'Approach ':'Challenge ')+kind.name+' · '+Math.round(distance)+' m';
    panel.children[0].textContent=kind.name+(h.timedRage?' · ENRAGED':'')+' · '+Math.ceil(h.hp/10)+'%';
    panel.children[1].value=h.hp;
    const warning=h.aim!=null?kind.skill+(h.aim===me.id?' · Dodge!':''):distance>10?'Move closer':h.hp<=400?'Frenzy':'In combat';
    panel.children[2].textContent=dead?'Boss defeated':h.phase==='retreated'?'Boss retreated':warning+' · Party '+h.life+'%';
    model.wrap.visible=active;
    model.wrap.position.set(h.x,dead?0:.35+.25*Math.sin(h.age*2),h.z);
    model.wrap.rotation.y=h.facing;
    const pattern=dead?/death/i:h.flare?/attack$|headbutt/i:/fast_flying|dragon_flying/i;
    const next=Object.values(model.actions).find(a=>pattern.test(a.getClip().name));
    if(next&&clip!==next){
      clip?.fadeOut(.14);clip=next;
      if(dead){clip.setLoop(THREE.LoopOnce,1);clip.clampWhenFinished=true}
      clip.reset().fadeIn(.14).play();
    }
    model.mixer.update(dt*((h.hp<=400||h.timedRage)&&!dead?1.35:1));
    const seen=new Set();
    for(const s of h.shots){
      seen.add(s.id);
      let m=shots.get(s.id);
      if(!m){
        m=new THREE.Mesh(new THREE.IcosahedronGeometry(s.enemy?.38:.16),new THREE.MeshBasicMaterial({color:s.enemy?kind.color:0xffdf81}));
        scene.add(m);shots.set(s.id,m);
      }
      m.visible=active;
      if(active&&m.userData.last){
        combat.trail({kind:s.enemy?(h.type===2?'ice':h.type===0?'wyrm':'fire'):'staff',mesh:m,x:s.x,z:s.z,vx:s.x-m.position.x,vz:s.z-m.position.z,r:.36,travelled:2});
      }
      m.position.set(s.x,s.y,s.z);m.userData.last=true;m.rotation.x+=dt*6;
    }
    for(const [id,m] of shots)if(!seen.has(id)){
      if(active)combat.impact(m.position.x,m.position.y,m.position.z,m.material.color.getHex(),true);
      disposeShot(m);shots.delete(id);
    }

  }
  return {close,tick,follow,draw,challenge,get solo(){return solo}};
})();
