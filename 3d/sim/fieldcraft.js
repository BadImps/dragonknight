'use strict';
// Shared between solo, the LAN host and the Node room server.
(function(root){
  const sites=[
    {name:'Timber',verb:'Chopping',x:-3.25,z:-14},
    {name:'Ore',verb:'Mining',x:0,z:-15},
    {name:'Herbs',verb:'Picking',x:3.25,z:-14},
    {name:'Forge',verb:'Forging',x:0,z:-3.2}
  ];
  // Reachable work yard immediately outside Lina's shop on Merchants' Rise.
  const yard=sites.map((site,i)=>({...site,x:[23,37,39,30][i],z:[190,188,194,187.8][i]}));
  const sitesFor=nav=>nav?.capital?yard:sites;
  const recipes=[
    ['Iron hatchet',[2,2,0],'Double timber yield'],
    ['Miner’s pick',[2,2,0],'Double ore yield'],
    ['Healing tonic',[0,0,2],'Store in pack'],
    ['Watch shield',[2,3,1],'Complete the commission']
  ];
  function create(saved){
    const count=x=>Number.isSafeInteger(x)&&x>0?x:0;
    return {items:[0,1,2].map(i=>count(saved?.items?.[i])),
      made:recipes.map((_,i)=>count(saved?.made?.[i])),until:[0,0,0],events:[],serial:0};
  }
  function can(pack,i){
    return !!recipes[i] && (i===2||!pack.made[i]) && recipes[i][1].every((n,k)=>pack.items[k]>=n);
  }
  function notify(w,p,text){
    const f=w.field;
    f.events.push({id:++f.serial,name:p.name,text,end:w.time+4});
    if(f.events.length>4)f.events.shift();
  }
  function request(w,p,id){
    if(!Number.isInteger(id)||id<0||id>6||p.offline||p.downed||p.job)return;
    const f=w.field;
    if(id<3){
      if(f.until[id]>w.time||[...w.players.values()].some(q=>q.job?.id===id))return;
    }else if(!can(f,id-3))return;
    const s=sitesFor(w.navigation)[Math.min(3,id)];
    if(w.navigation?.capital&&Math.hypot(p.x-s.x,p.z-s.z)>22)return;
    const goal={x:s.x,z:s.z+1.25};
    if(id>=3){
      const slot=(p.slot||0)%4;
      goal.x+=[-.85,.85,-1.65,1.65][slot];
      if(slot>=2)goal.z-=1.3;
    }
    w.navigation?.place(goal);
    p.job={id,goal,expires:w.time+35,finish:0};
  }
  function step(w,p,dt){
    const j=p.job;
    if(!j)return;
    if(p.offline||p.downed||w.time>j.expires||p.input?.moveX||p.input?.moveZ){delete p.job;return;}
    const {id,goal}=j,s=sitesFor(w.navigation)[Math.min(id,3)],f=w.field;
    const dx=goal.x-p.x,dz=goal.z-p.z,d=Math.hypot(dx,dz);
    if(d>.24){
      j.finish=0;
      const angle=Math.atan2(dx,dz);
      p.facing=w.navigation?w.navigation.steer(p,goal,angle):angle;
      const stride=Math.min(d,dt*6.5),x=Math.sin(p.facing)*stride,z=Math.cos(p.facing)*stride;
      if(w.navigation)w.navigation.move(p,x,z);
      else {p.x+=x;p.z+=z;}
      return;
    }
    p.facing=Math.atan2(s.x-p.x,s.z-p.z);
    if(!j.finish)j.finish=w.time+(id<3?1.65:2.35);
    if(w.time<j.finish)return;
    delete p.job;
    if(id<3){
      const qty=id<2&&f.made[id]?4:2;
      f.items[id]+=qty;f.until[id]=w.time+6;
      notify(w,p,'+'+qty+' '+s.name);
    }else{
      const i=id-3;
      // Recheck on completion. Another smith may have spent the same stack.
      if(!can(f,i)){notify(w,p,'Recipe no longer available');return;}
      recipes[i][1].forEach((n,k)=>f.items[k]-=n);
      f.made[i]++;
      notify(w,p,'Crafted '+recipes[i][0]);
    }
  }
  function snapshot(f,time){
    return {...f,items:f.items.slice(),made:f.made.slice(),until:f.until.slice(),events:f.events.filter(e=>e.end>time)};
  }
  const api={sites,sitesFor,recipes,create,request,step,can,snapshot};
  if(typeof module!=='undefined')module.exports=api;
  else root.Fieldcraft=api;
})(globalThis);
