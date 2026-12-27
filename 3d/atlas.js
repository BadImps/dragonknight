'use strict';
const Atlas = (() => {
  const button=document.getElementById('compass'),wrap=document.getElementById('compassWrap'),mini=button.firstElementChild;
  const terrain=document.createElement('canvas');
  terrain.width=terrain.height=512;
  let next=0,headingUp=false,rotation=0;
  try{headingUp=localStorage.getItem('dk3_minimap')==='heading';}catch{}
  function build(map) {
    const ctx=terrain.getContext('2d');
    const ground=map.root.children.find(o=>o.geometry?.parameters?.width===172 && o.material?.map);
    ctx.fillStyle='#332538';ctx.fillRect(0,0,512,512);
    if(ground)ctx.drawImage(ground.material.map.image,0,0,512,512);
    ctx.save();ctx.translate(256,256);ctx.scale(512/172,512/172);
    ctx.fillStyle='#24172a77';ctx.fillRect(-86,-86,172,172);
    for(const lot of map.root.userData.plots||[]){
      ctx.save();ctx.translate(lot.x,lot.z);ctx.rotate(-Math.atan2(lot.sin,lot.cos));
      ctx.fillStyle='#6d4736';ctx.strokeStyle='#f6c692';ctx.lineWidth=.45;
      ctx.fillRect(-lot.w/2,-lot.d/2,lot.w,lot.d);ctx.strokeRect(-lot.w/2,-lot.d/2,lot.w,lot.d);ctx.restore();
    }
    ctx.restore();next=0;rotation=0;
  }
  const symbol={tavern:'?',merchant:'$',smithy:'?',guild:'!',house:'+'};
  const key=d=>selectedMap+':'+d.kind;
  const visited=d=>state.hero?.visited?.includes(key(d));
  let tracked=null;
  function trackedDoor(){ return interior.doors.find(d=>key(d)===tracked) || null; }
  function draw(canvas,full) {
    const ctx=canvas.getContext('2d'),size=canvas.width,mid=size/2;
    const center=full?{x:0,z:0}:player;
    // The battle camera faces north. Keep map and screen aligned by default.
    const angle=full||!headingUp?0:rotation;
    const scale=mid/(full?78:35);
    ctx.clearRect(0,0,size,size);
    ctx.save();ctx.translate(mid,mid);
    ctx.beginPath();ctx.arc(0,0,mid-1,0,Math.PI*2);ctx.clip();
    ctx.fillStyle='#1a0b18';ctx.fillRect(-mid,-mid,size,size);
    ctx.save();ctx.rotate(angle);ctx.scale(scale,scale);ctx.translate(-center.x,-center.z);
    ctx.drawImage(terrain,-86,-86,172,172);ctx.restore();
    function mark(p,color,text,r,edge=false){
      const dx=p.x-center.x,dz=p.z-center.z;
      let x=(dx*Math.cos(angle)-dz*Math.sin(angle))*scale;
      let y=(dz*Math.cos(angle)+dx*Math.sin(angle))*scale;
      const length=Math.hypot(x,y);
      const limit=mid-r-(full?28:21);
      let clamped=false;
      if(length>limit){
        if(!edge)return {x,y,clamped:false,offscreen:true};
        if(length>0.001){ x*=limit/length; y*=limit/length; }
        clamped=true;
      }
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
      ctx.lineWidth=2;ctx.strokeStyle='#291122';ctx.stroke();
      if(text){
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`bold ${r*1.5}px Segoe UI, sans-serif`;
        ctx.fillStyle='#2a1226';ctx.fillText(text,x,y+1);
      }
      return {x,y,clamped,offscreen:false};
    }
    function pointDir(p,color){
      const dx=p.x-center.x,dz=p.z-center.z;
      let x=(dx*Math.cos(angle)-dz*Math.sin(angle))*scale;
      let y=(dz*Math.cos(angle)+dx*Math.sin(angle))*scale;
      const len=Math.hypot(x,y)||1;
      const r=mid-(full?18:10);
      if(len <= r-10) return;
      const ux=x/len, uy=y/len;
      const px=ux*r, py=uy*r;
      const size=full?11:8;
      ctx.save();
      ctx.translate(px,py);
      ctx.rotate(Math.atan2(uy,ux));
      ctx.beginPath();
      ctx.moveTo(size,0); ctx.lineTo(-size*0.8,-size*0.7); ctx.lineTo(-size*0.35,0); ctx.lineTo(-size*0.8,size*0.7); ctx.closePath();
      ctx.fillStyle=color; ctx.strokeStyle='#291122'; ctx.lineWidth=2; ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    for(const e of enemies)if(!e.dead)mark(e,'#ff646f','',e.boss?10:5);
    for(const d of interior.doors){
      const isTracked = tracked===key(d);
      mark(d, isTracked ? '#7ef4ff' : (visited(d)?'#ffb670':'#f6e6dc'), symbol[d.kind], full?17:13, true);
      if(isTracked && visited(d)) pointDir(d, '#7ef4ff');
    }
    for(const npc of Expedition.locals)if(npc.job==='Guard'&&npc.person.anchor.visible&&Expedition.quest&&!Expedition.quest.done)mark(npc,'#ffdd53','!',14,true);
    for(const c of Expedition.caches)if(c.chest.visible&&Math.hypot(player.x-c.x,player.z-c.z)<12)mark(c,'#ffd25b','?',11);
    ctx.save();ctx.rotate(angle);ctx.translate((player.x-center.x)*scale,(player.z-center.z)*scale);ctx.rotate(-player.facing);
    ctx.beginPath();ctx.moveTo(0,16);ctx.lineTo(-10,-10);ctx.lineTo(0,-5);ctx.lineTo(10,-10);ctx.closePath();
    ctx.fillStyle='#85ffec';ctx.strokeStyle='#150717';ctx.lineWidth=3;ctx.fill();ctx.stroke();ctx.restore();
    const nf=full?24:17,nr=mid-(full?16:11);
    ctx.fillStyle='#fff3e7';ctx.strokeStyle='#241322';ctx.lineWidth=4;
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`bold ${nf}px Segoe UI`;
    const nx=Math.sin(angle)*nr,ny=-Math.cos(angle)*nr;
    ctx.strokeText('N',nx,ny);ctx.fillText('N',nx,ny);
    ctx.restore();
  }
  function tick(time){
    const hide=state.screen!=='play'||!!interior.active||state.intro>0;
    wrap.hidden=state.screen!=='play'||state.intro>0;
    button.hidden=hide;
    if(hide||time<next)return;
    next=time+65;
    const delta=player.facing-Math.PI-rotation;
    rotation+=Math.atan2(Math.sin(delta),Math.cos(delta))*(state.reduceMotion?1:.55);
    if(state.hero){
      for(const d of interior.doors)if(!visited(d)&&Math.hypot(player.x-d.x,player.z-d.z)<5){
        (state.hero.visited ||= []).push(key(d));Warband.save(state.hero);
        addFloater(player.x,5.5,player.z,'Found '+d.name,'#ffde92',14);
      }
    }
    draw(mini,false);
  }
  function open(){
    if(state.screen!=='play'||interior.active||state.intro)return;
    const body=journalPanel(currentMap.name+' - World map');
    journal.classList.add('atlas');
    const canvas=document.createElement('canvas');canvas.width=canvas.height=640;body.append(canvas);draw(canvas,true);
    const section=journalText(body,'','div');
    const mode=()=>headingUp?'Minimap: heading up':'Minimap: north up';
    const toggle=journalButton(section,mode(),()=>{
      headingUp=!headingUp;toggle.textContent=mode();rotation=player.facing-Math.PI;
      try{localStorage.setItem('dk3_minimap',headingUp?'heading':'north');}catch{}
    });
    const quest=Expedition.quest;
    journalText(section,quest?quest.done?'Road watch complete':`Road watch - ${Math.min(8,state.kills-quest.start)}/8 - Report to the guard or guild`:'Accept Roadwatch from Home > Quests.');
    journalText(section,'Select a building to track it. A direction marker will point to it on the minimap. Visit a doorway to discover it.');
    if(tracked){
      const t=trackedDoor();
      journalButton(section,'Stop tracking'+(t?' '+t.name:''),()=>{ tracked=null; journal.close(); });
    }
    for(const d of interior.doors){
      const isTracked = tracked===key(d);
      const b=journalButton(section,(isTracked?'* ':'')+symbol[d.kind]+' '+d.name+(isTracked?' (tracking)':''),()=>{
        if(!visited(d))return;
        tracked = isTracked ? null : key(d);
        journal.close();
      });
      b.disabled=!visited(d);
      if(isTracked) b.style.borderColor='#7ef4ff';
    }
  }
  button.onclick=open;
  document.getElementById('journal').addEventListener('close',()=>journal.classList.remove('atlas'));
  return {tick,open,build};
})();
