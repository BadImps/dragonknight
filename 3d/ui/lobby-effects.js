'use strict';
// Synchronized co-op lobby effects. Motion is sampled against the host's
// timeline, even after a resize, backgrounding the app or a slow frame.
window.LobbyEffects = (() => {
 const T=THREE,V=T.Vector3;
 const movements={wave:['Wave',2.5],dance:['Dance',3.8],salute:['Salute',2.5],cheer:['Cheer',2.6]};
 const tau=2*Math.PI, clamp=n=>Math.min(1,Math.max(0,n)),smooth=n=>clamp(n)**2*(3-2*clamp(n));
 let sound, resuming=null, pending=[];
 const AudioCtor=()=>window.AudioContext||window.webkitAudioContext;
 const soundOn=()=>typeof GamePreferences==='undefined'||GamePreferences.read().sound;
  const soundLevel=()=>{try{const v=GamePreferences.read().soundVolume;return typeof v==='number'?v:1}catch(e){return 1}};
 const gestures=['pointerdown','keydown','touchstart'];
 let gestureBound=false;
 function bindGestures(){
  if(gestureBound||typeof document==='undefined')return;
  gestureBound=true;
  for(const type of gestures)document.addEventListener(type,gesture,{capture:true,passive:true});
 }
 // Keep the gesture listener for the lifetime of the page so a context that
 // Android backgrounds or interrupts can be resumed by the next tap.
 function gesture(){if(!sound||sound.state!=='running'||pending.length)unlock()}
 function play(notes,duration=.27,start=sound.currentTime){
  notes.forEach((frequency,i)=>{
   const t=start+i*.085, osc=sound.createOscillator(), gain=sound.createGain();
   osc.frequency.value=frequency;
   gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(Math.max(.0002,.05*soundLevel()),t+.017);
   gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
   osc.connect(gain).connect(sound.destination);osc.start(t);osc.stop(t+duration+.03);
  });
 }
 function flush(){
  if(!pending.length)return;
  if(!soundOn()){pending=[];return}
  if(!sound||sound.state!=='running')return;
  const queued=pending;pending=[];
  let at=sound.currentTime;
  for(const item of queued){
   play(item.notes,item.duration,at);
   at+=Math.min(item.duration,.35)+.05;
  }
 }
 function unlock(){
  const AC=AudioCtor();
  if(!AC||!soundOn())return;
  try {
   if(!sound){
    sound=new AC();
    if(sound.addEventListener)sound.addEventListener('statechange',flush);
   }
   if(sound.state==='running'){flush();return}
   if(sound.state==='closed')return;
   if(!resuming){
    let result;
    try{result=sound.resume()}catch{return}
    resuming=Promise.resolve(result).catch(()=>{}).then(()=>{
     resuming=null;
     flush();
    });
   }
  } catch {}
 }
 function chime(notes,duration=.27){
  if(!soundOn()||!AudioCtor())return;
  if(!sound||sound.state!=='running'){
   unlock();
   if(pending.length>=4)pending.shift();
   pending.push({notes,duration});
   return;
  }
  play(notes,duration);
 }
 bindGestures();

 function create(layout,stage,camera,actors,hostTime,reduced) {
  const fx=layout.querySelector('.lobby-fx').getContext('2d');
  const gate=document.createElement('canvas').getContext('2d');
  const texture=new T.CanvasTexture(gate.canvas);
  texture.generateMipmaps=false;texture.minFilter=T.LinearFilter;texture.encoding=T.sRGBEncoding;
  const plane=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}));
  plane.quaternion.copy(camera.quaternion);
  plane.position.copy(camera.position).multiplyScalar(-.83);
  plane.visible=false;plane.renderOrder=-100;stage.add(plane);
  const counter=layout.querySelector('.lobby-counter'),digits=counter.querySelector('strong');
  const controls=[...layout.querySelectorAll('[data-emote]')];
  let W,H,simClock=0,phase='lobby',deadline=null,lastTick=0,travel=0,point=null,own=null;
  const tall=()=>H>W;
  const restore=[];
  function resize(w,h){
   W=w;H=h;plane.scale.set(W,H,1);
   for(const ctx of [gate,fx]){
    ctx.canvas.width=W;ctx.canvas.height=H;
   }
  }

  function prepare(a){
   a.bones={};a.held=[];a.restY=a.root.position.y;a.flash=-10;a.lastEmote=-Infinity;
   a.root.traverse(o=>{
    if(o.isBone)a.bones[o.name.toLowerCase().replace(/[^a-z]/g,'')]=o;
    if(/^handslot[._]?[lr]$/i.test(o.name))for(const item of o.children)if(!item.isBone)a.held.push(item);
   });
   return a;
  }
  // Use the current idle pose as a base. Aim each segment in the character's
  // local frame, retaining the rig's original limb lengths and skinned mesh.
  function pose(a,restore){
   const type=a.emote;
   if(!type)return;
   const t=Math.max(0,simClock-a.from),remaining=movements[type][1]-t;
   if(remaining<=0){finishEmote(a);return}
   if(type==='cheer')return;
   const weight=smooth(t/.26)*smooth(remaining/.28);
   for(const obj of a.held)obj.visible=false;
   const rootQ=a.root.getWorldQuaternion(new T.Quaternion());
   const save=b=>{const q=b.quaternion.clone();restore.push(()=>b.quaternion.copy(q))};
   function aim(key,child,x,y,z){
    const bone=a.bones[key],end=a.bones[child];
    if(!bone||!end)return;
    save(bone);
    const q=bone.parent.getWorldQuaternion(new T.Quaternion()).invert();
    const goal=new V(x,y,z).normalize().applyQuaternion(rootQ).applyQuaternion(q);
    const old=end.position.clone().normalize().applyQuaternion(bone.quaternion);
    const delta=new T.Quaternion().setFromUnitVectors(old,goal);
    bone.quaternion.slerp(delta.multiply(bone.quaternion),weight);
   }
   function lean(name,x,y,z){
    const b=a.bones[name];if(!b)return;
    save(b);const q=b.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(rootQ);
    const step=new T.Quaternion().setFromEuler(new T.Euler(x*weight,y*weight,z*weight));
    b.quaternion.premultiply(q.clone().multiply(step).multiply(q.invert()));
   }
   function arm(side,upper,lower){
    aim('upperarm'+side,'lowerarm'+side,...upper);
    aim('lowerarm'+side,'wrist'+side,...lower);
    aim('wrist'+side,'hand'+side,...lower);
   }
   if(type==='wave'){
    const wobble=Math.sin(10*t);
    lean('chest',0,-.07,.085);lean('head',.04,.1,.11*Math.sin(5*t));
    arm('r',[-1,.28,.26],[-.32+.47*wobble,1,.47]);
   }else if(type==='salute'){
    lean('chest',-.09,0,0);lean('head',.14+.09*Math.sin(3*t),-.07,0);
    arm('r',[-.96,.6,.78],[.33,.91,.58]);
    arm('l',[.22,-1,0],[-.12,-1,.3]);
   }else{
    const s=Math.sin(t*7),c=Math.cos(t*7);
    a.root.position.y=a.restY+.033*weight*(1-Math.cos(14*t));
    lean('chest',.03,.37*c,.25*s);lean('head',.13*Math.sin(14*t),-.2*c,-.15*s);
    arm('r',[-1,.7*s,.16],[-.28,.32+1.2*s,.76]);
    arm('l',[1,-.7*s,.16],[.28,.32-1.2*s,.76]);
    lean('upperlegr',-.48*Math.max(s,0),0,-.26*Math.max(s,0));
    lean('lowerlegr',.68*Math.max(s,0),0,0);
    lean('upperlegl',.48*Math.min(s,0),0,-.26*Math.min(s,0));
    lean('lowerlegl',-.68*Math.min(s,0),0,0);
   }
  }
  function lineRing(c,x,y,r,ry,color,stroke,start=0,end=tau){
   c.strokeStyle=color;c.lineWidth=stroke;c.beginPath();c.ellipse(x,y,r,ry,0,start,end);c.stroke();
  }
  function glint(c,x,y,r,col){
   c.fillStyle=col;c.beginPath();c.moveTo(x,y-r);c.lineTo(x+.21*r,y-.18*r);c.lineTo(x+.82*r,y);c.lineTo(x+.18*r,y+.18*r);c.lineTo(x,y+r);c.lineTo(x-.18*r,y+.18*r);c.lineTo(x-.82*r,y);c.lineTo(x-.21*r,y-.18*r);c.fill();
  }
  function readyFX(a,x,y,h,t){
   const burst=simClock-a.flash;
   const r=h*.48;
   fx.save();
   fx.shadowColor='#00ff99';fx.shadowBlur=13;
   for(let i=0;i<3;i++){
    const rad=t*1.2+tau*i/3;
    lineRing(fx,x,y,r,r*.238,'#d4ffed',2.8,rad,rad+1.25);
   }
   if(burst<.85){
    const u=burst/.85;
    fx.globalAlpha=1-u;
    lineRing(fx,x,y,r*(1+.44*u),r*.24*(1+.44*u),'#48ffb8',5-3*u);
    const rays=fx.createLinearGradient(x,y,x,y-h);
    rays.addColorStop(0,'#00ffb086');rays.addColorStop(1,'#00ffae00');fx.fillStyle=rays;
    fx.fillRect(x-r,y-h,r*2,h);
   }
   fx.restore();
   fx.save();fx.shadowColor='#00ffa1';fx.shadowBlur=7;
   for(let i=0;i<13;i++){
    const u=(t*(.44+.09*(i%5))+i*.423)%1,side=i%2?1:-1;
    fx.globalAlpha=Math.sin(u*Math.PI)*.96;
    glint(fx,x+side*h*(.26+.18*Math.sin(i*43+u*.65)),y-h*(.04+u*.51),2.2+1.8*(i%3)/2,'#a0ffca');
   }
   fx.restore();
  }
  function flair(a,x,y,h){
   if(!a.emote)return;
   const type=a.emote,t=simClock-a.from,life=smooth(t/.15)*smooth((movements[type][1]-t)/.24);
   const color={wave:'#ffdc8f',dance:'#f8baff',salute:'#86e4ff',cheer:'#ffbb6a'}[type];
   const w=tall()?62:83,hh=tall()?23:29;
   const y0=y-.97*h-(tall()?16:22)+Math.cos(5*t)*2;
   fx.save();fx.globalAlpha=life;fx.translate(x,y0);fx.scale(.86+.14*life,.86+.14*life);
   fx.fillStyle='#251c35f5';fx.lineWidth=1.6;fx.strokeStyle=color;
   fx.beginPath();if(fx.roundRect)fx.roundRect(-w/2,-hh/2,w,hh,hh*.5);else fx.rect(-w/2,-hh/2,w,hh);fx.fill();fx.stroke();
   fx.fillStyle=color;fx.textAlign='center';fx.textBaseline='middle';fx.font='700 '+(tall()?13:16)+'px LobbyUI,sans-serif';
   fx.fillText(movements[type][0],0,0);
   fx.restore();
   for(let j=0;j<8;j++){
    const u=(t*.85+j*.523)%1;
    const px=x+(j%2?1:-1)*h*(.23+.17*Math.sin(j*63+u*2)),py=y-h*(.6+u*.42);
    fx.save();fx.globalAlpha=life*Math.sin(u*Math.PI);fx.fillStyle=color;
    if(type==='dance'){fx.font='bold '+Math.round(h*.145)+'px Georgia';fx.fillText(j%3?'♪':'♫',px,py)}
    else if(type==='cheer'){fx.translate(px,py);fx.rotate(t*6+j);fx.fillStyle=['#fdd369','#fa9dd8','#9fefdf','#b9a8ff'][j%4];fx.fillRect(-2,-4,4,8)}
    else glint(fx,px,py,4+j%4,color);
    fx.restore();
   }
  }
  function portal(t,travel){
   const cx=W/2,cy=tall()?307:219,r=tall()?119:139;
   const enter=smooth(t/1.15);
   gate.save();gate.fillStyle='rgba(17,8,46,'+(.51*enter)+')';gate.fillRect(0,0,W,H);
   gate.translate(cx,cy);gate.scale(enter+.01,enter+.01);
   const g=gate.createRadialGradient(0,0,0,0,0,r*1.56);
   for(const [k,col] of [[0,'#161746'],[.31,'#1e255e'],[.46,'#167b9c'],[.54,'#22e9d3'],[.56,'#f1ffc8'],[.61,'#4986f0be'],[.74,'#6034df63'],[1,'#6330ff00']])g.addColorStop(k,col);
   gate.fillStyle=g;gate.fillRect(-r*2,-r*2,r*4,r*4);
   gate.lineCap='round';
   for(let j=0;j<22;j++){
    const a=j*2.4+t*(.8+j*.06),radius=(.13+.033*j)*r;
    lineRing(gate,0,0,radius,radius,j%2?'#76fff43a':'#a4adff4a',j%4+1,a,a+1.7);
   }
   gate.shadowColor='#75fff7';gate.shadowBlur=9;
   for(const f of [.89,.96,1.05])lineRing(gate,0,0,r*f,r*f,f===.89?'#b7ffff':'#ffe0a5',f===.89?3:1.5);
   gate.rotate(t*.28);
   for(let j=0;j<48;j++){
    gate.rotate(tau/48);
    if(j%4===0)glint(gate,0,r,8,'#ffe1a1');
    else{gate.fillStyle='#fff2c7';gate.fillRect(-1,r*.978,2,5)}
   }
   gate.restore();
   for(let j=0;j<75;j++){
    const p=(t*.41+j*.618)%1,theta=2*j+t*.7;
    const d=r*(.18+p*1.38);
    gate.globalAlpha=enter*Math.sin(p*Math.PI);
    glint(gate,cx+Math.sin(theta)*d,cy+Math.cos(theta)*d,2+j%4,'#bbffff');
   }
   gate.globalAlpha=1;
   if(phase==='countdown'){
    const yy=tall()?106:66,rr=tall()?39:47;
    fx.save();fx.fillStyle='#251933ed';fx.shadowBlur=16;fx.shadowColor='#070713';
    fx.beginPath();fx.arc(cx,yy,rr+4,0,tau);fx.fill();fx.shadowBlur=0;
    lineRing(fx,cx,yy,rr,rr,'#5a4851',4);
    lineRing(fx,cx,yy,rr,rr,'#ffdb83',4,-Math.PI/2,-Math.PI/2+tau*clamp(1-t/(solo?3:5)));
    fx.restore();
   }
   if(travel>2.45){
    fx.fillStyle='rgba(198,255,255,'+(.68*Math.sin(Math.PI*clamp((travel-2.45)/1.05)))+')';fx.fillRect(0,0,W,H);
   }
   return {x:cx,y:cy};
  }
  

  function finishEmote(a){
   if(a.emote==='cheer'){a.cheer.stop();a.idle.reset().play()}
   a.emote=null;
   delete a.label.dataset.emote;
   for(const obj of a.held)obj.visible=true;
   a.root.position.y=a.restY;
  }
  function stopArrival(a){
   if(a.start==null)return;
   a.start=null;a.label.hidden=false;
   a.walk.stop();a.idle.reset().play();
  }
  function emote(id,event){
   const a=actors.get(id);
   if(!a||deadline||!event||!Object.hasOwn(movements,event.kind)||!Number.isFinite(event.at))return;
   if(event.at<=a.lastEmote||hostTime()-event.at>=movements[event.kind][1]*1000)return;
   stopArrival(a);finishEmote(a);
   a.lastEmote=event.at;a.emote=event.kind;a.from=event.at/1000;
   a.label.dataset.emote=movements[a.emote][0];
   if(a.emote==='cheer'){
    a.idle.stop();a.cheer.reset().setLoop(T.LoopRepeat,Infinity).play();
   }
   chime({wave:[659,880],dance:[330,494,659,494,740],salute:[392,523,784],cheer:[523,659,784,1046]}[a.emote]);
  }
  let solo=false;
  function update(players,room){
   solo=room.mode==="solo";
   own=players.find(p=>p.self)?.id;
   const next=room.countdown?.endsAt ?? null;
   if(next!==deadline){
    deadline=next;lastTick=0;
    layout.dataset.deadline=deadline||'';
    for(const a of actors.values()){
     stopArrival(a);finishEmote(a);a.turn=0;
     a.walk.stop();a.idle.reset().play();a.group.visible=true;a.disc.visible=true;
    }
    phase=deadline?'countdown':'lobby';layout.dataset.phase=phase;
    if(!deadline){counter.hidden=true;plane.visible=false;chime([392,294]);}
   }
   counter.querySelector('small').textContent=solo?(room.town?'Hometown opens in':'Entering world in'):room.mode==='hub'?'Hub opens in':'Expedition begins in';
   let ping=false;
   for(const p of players){
    const a=actors.get(p.id);
    if(p.ready&&!a.ready){
     stopArrival(a);a.flash=hostTime()/1000;ping=true;
    }
    a.ready=p.ready;
    if(p.emote)emote(p.id,p.emote);
   }
   if(ping&&!deadline)chime([392,523,659]);
  }
  function begin(){
   simClock=hostTime()/1000;
   fx.clearRect(0,0,W,H);
   for(const b of controls)b.classList.toggle('active',actors.get(own)?.emote===b.dataset.emote);
   if(!deadline)return;
   const remaining=deadline/1000-simClock;
   if(remaining>0&&phase==='countdown'){
    const n=Math.min(5,Math.ceil(remaining));
    if(lastTick!==n){
     lastTick=n;counter.hidden=false;digits.textContent=n;
     if(!reduced)digits.animate([{transform:'scale(1.5)',opacity:.4},{transform:'scale(1)'}],{duration:290,easing:'ease-out'});
     chime(n===1?[880,1108]:[523+(5-n)*55],.46);
    }
   }else if(phase!=='depart'){
    phase='depart';layout.dataset.phase=phase;counter.hidden=true;
    for(const a of actors.values()){a.idle.stop();a.walk.reset().play()}
    chime([262,392,523,659,784,1046],1.15);
   }
   travel=Math.max(0,-remaining);
   gate.clearRect(0,0,W,H);
   point=portal(Math.max(0,(solo?3:5)-remaining),travel);
   plane.visible=true;texture.needsUpdate=true;
  }
  function place(a,i,x,y,h,angle){
   if(phase!=='depart')return {x,y,h,angle};
   // Each client samples the same instant, including after a dropped frame.
   const u=clamp(travel/2.24),move=smooth((u-.09)/.91);
   a.walk.time=travel%a.walk.getClip().duration;
   a.disc.visible=false;a.group.visible=u<.974;
   angle+=(Math.PI-angle+Math.atan2(x-W/2,315)*(1-move))*smooth(u/.23);
   // Keep separate lanes while the party converges on the portal.
   const lane=solo?0:tall()?(i%2?1:-1)*23:(i-(actors.size-1)/2)*Math.min(26,110/actors.size);
   x+=(point.x+lane-x)*move;
   y+=(point.y+5-y)*move;
   return {x,y,h:h*(1-.99*move),angle};
  }
  function animate(a,x,y,h){
   if(phase==='depart')return;
   if(a.ready)readyFX(a,x,y,h,reduced?1:simClock);
   if(!a.emote)return;
   if(a.emote==='cheer')a.cheer.time=Math.max(0,simClock-a.from)%a.cheer.getClip().duration;
   pose(a,restore);
   if(actors.size<=4)flair(a,x,y,h);
  }
  function end(){
   for(const reset of restore)reset();
   restore.length=0;
  }
  function dispose(){
   stage.remove(plane);plane.geometry.dispose();texture.dispose();plane.material.dispose();
   counter.hidden=true;layout.dataset.phase='lobby';delete layout.dataset.deadline;
   fx.clearRect(0,0,W,H);
   for(const b of controls)b.classList.remove('active');
  }
  return {resize,prepare,update,emote,begin,place,animate,end,dispose,get departing(){return phase==="depart"}};
 }
 return {create,unlock};
})();
