'use strict';
// Only the room host (or solo game) advances the village clock.
(function(root){
  function create(round=0){
    return {round,kind:['invasion','rush','festival'][round%3],phase:'warning',left:round?10:5,
      wave:0,hp:100,score:0,lights:255,units:[],cool:new Map()};
  }
  function wave(e,count){
    e.wave++;
    const n=(count===1?2:4)+e.wave-1;
    for(let i=0;i<n;i++){
      const angle=(i/(n-1)-.5)*2.65;
      const type=e.kind==='rush'||(e.wave===2&&i%2)?'thornBoar':'orc';
      e.units.push({id:e.round+'-'+e.wave+'-'+i,type,x:7*Math.sin(angle),z:-7*Math.cos(angle),
        facing:-angle,hp:type==='orc'?3:2,action:'Walk',cd:0});
    }
  }
  function step(e,players,dt){
    e.left-=dt;
    if(e.phase==='saved'||e.phase==='lost'){
      if(e.left<=0)Object.assign(e,create(e.round+1));
      return;
    }
    const active=players.filter(p=>!p.offline);
    const festival=e.kind==='festival';
    if(e.phase==='warning'){
      if(e.left>0)return;
      e.phase='active';e.left=35;
      if(!festival)wave(e,active.length);
    }
    if(festival){
      for(let i=0;i<8;i++){
        if(!(e.lights&(1<<i)))continue;
        const a=i*Math.PI/4;
        if(active.some(p=>Math.hypot(p.x-4*Math.sin(a),p.z-4*Math.cos(a))<1.15)){
          e.lights&=~(1<<i);e.score++;
        }
      }
    }else{
      for(const p of active){
        const cooldown=(e.cool.get(p.id)||0)-dt;
        e.cool.set(p.id,cooldown);
        if(cooldown>0||!p.input.attack||p.job)continue;
        let target,range=3.8;
        for(const u of e.units){
          const distance=Math.hypot(u.x-p.x,u.z-p.z);
          if(u.hp&&distance<=range){target=u;range=distance}
        }
        if(!target)continue;
        p.strikeFacing=Math.atan2(target.x-p.x,target.z-p.z);
        p.swing++;e.cool.set(p.id,.45);
        if(--target.hp===0){target.action='Death';target.cd=1.6;e.score++}
      }
      for(const u of e.units){
        u.cd-=dt;
        if(!u.hp)continue;
        const d=Math.hypot(u.x,u.z);
        if(d>2.651){
          const scale=Math.max(2.65,d-dt*(e.kind==='rush'?2.4:1.15))/d;
          u.x*=scale;u.z*=scale;
        }else if(u.cd<=0){
          u.action='Attack';u.cd=1.55;
          e.hp=Math.max(0,e.hp-(active.length>1?4:6));
        }
      }
      e.units=e.units.filter(u=>u.hp||u.cd>0);
      if(e.wave===1&&!e.units.some(u=>u.hp))wave(e,active.length);
    }
    const won=festival?!e.lights:e.wave===2&&!e.units.some(u=>u.hp);
    if(won||!e.hp||e.left<=0){
      e.phase=won?'saved':'lost';e.left=6;
      for(const u of e.units)if(u.hp)u.action='Idle';
    }
  }
  function snapshot(e){
    const {cool,units,left,...state}=e;
    return {...state,left:Math.ceil(left),units:units.map(({id,type,x,z,facing,action})=>
      ({id,type,x:+x.toFixed(3),z:+z.toFixed(3),facing,action}))};
  }
  const api={create,step,snapshot};
  if(typeof module!=='undefined')module.exports=api;
  else root.VillageEvents=api;
})(globalThis);
