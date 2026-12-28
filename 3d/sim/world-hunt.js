'use strict';
(function(root){
  const rageAfter=(typeof module!=='undefined'?require('../progression.js'):root.GameProgress)?.rageAfter??45;
  const types=[
    {name:'Ash Dragon',skill:'Ember volley',height:4.2,color:0xff642b,count:1,speed:1},
    {name:'Inferno Wyrm',skill:'Inferno burst',height:5.1,color:0xe83462,count:3,speed:.8},
    {name:'Ice Dragon',skill:'Frost shards',height:4.4,color:0x6beaff,count:2,speed:1.25}
  ];
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  function create(round=0){
    return {round,type:round%3,x:0,z:-6,facing:0,age:0,phase:'roaming',hp:1000,life:100,
      target:null,aim:null,turn:0,cd:3,flare:0,shots:[],serial:0,cool:new Map(),away:0};
  }
  function fire(h,from,to,enemy,damage){
    h.shots.push({id:h.round+':'+(++h.serial),x:from.x,z:from.z,tx:to.x,tz:to.z,
      enemy,damage,age:0,duration:enemy?1.05/(h.age>=rageAfter?1.25:1):.32});
  }
  function step(h,players,dt){
    h.age+=dt;
    const team=players.filter(p=>!p.offline&&!p.downed);
    const kind=types[h.type];
    if(h.phase==='roaming'){
      const a=h.age*.34*kind.speed;
      const dx=11*Math.sin(a)-h.x,dz=-6+2.7*Math.sin(a*2)-h.z;
      h.x+=dx*dt*2.2;h.z+=dz*dt*2.2;
      face(h,Math.atan2(dx,dz),dt);
      const caller=team.find(p=>!p.job&&p.input.hunt===h.round&&distance(h,p)<=16);
      if(caller){
        h.phase='hunting';h.target=caller.id;h.age=0;
      }else if(h.age>=65)Object.assign(h,create(h.round+1));
      return;
    }
    if(h.phase!=='hunting'){
      if(h.age>=6)Object.assign(h,create(h.round+1));
      return;
    }
    const nearby=team.filter(p=>distance(h,p)<=22);
    const target=nearby.find(p=>p.id===h.target)||nearby[0];
    h.away=target?0:h.away+dt;
    h.flare=Math.max(0,h.flare-dt);
    if(target){
      h.target=target.id;
      const a=h.age*.34*kind.speed;
      h.x+=(target.x+4.6*Math.sin(a)-h.x)*dt*1.3;
      h.z+=(target.z-5.2+1.5*Math.cos(a)-h.z)*dt*1.3;
      const look=h.aim||target;
      face(h,Math.atan2(look.x-h.x,look.z-h.z),dt);
      for(const p of nearby){
        if(!p.input.attack||p.job||distance(h,p)>10||(h.cool.get(p.id)||0)>h.age)continue;
        p.strikeFacing=Math.atan2(h.x-p.x,h.z-p.z);p.swing++;
        h.cool.set(p.id,h.age+.58);
        fire(h,p,h,false,nearby.length===1?40:30);
      }
      h.cd-=dt*(h.age>=rageAfter?1.30:1);
      if(!h.aim&&h.cd<1.2){
        const victim=nearby[h.turn++%nearby.length];
        h.aim={id:victim.id,x:victim.x,z:victim.z};
      }
      if(h.cd<=0){
        for(let i=0;i<kind.count;i++){
          fire(h,h,{x:h.aim.x+[0,2.3,-2.3][i],z:h.aim.z},true,kind.count===1?15:8);
        }
        h.aim=null;h.flare=.52;h.cd=h.hp<=400?2.45:3.7;
      }
    }
    h.shots=h.shots.filter(s=>{
      s.age+=dt;
      if(!s.enemy){s.tx=h.x;s.tz=h.z}
      if(s.age<s.duration)return true;
      if(!s.enemy)h.hp=Math.max(0,h.hp-s.damage);
      else if(team.some(p=>Math.hypot(p.x-s.tx,p.z-s.tz)<1.85))h.life=Math.max(0,h.life-s.damage);
      return false;
    });
    if(!h.hp||!h.life||h.away>=6||h.age>=120){
      h.phase=h.hp?'retreated':'victory';h.age=0;h.aim=null;h.shots=[];h.flare=0;
    }
  }
  function face(h,angle,dt){
    const diff=angle-h.facing;
    h.facing+=Math.atan2(Math.sin(diff),Math.cos(diff))*Math.min(1,dt*4);
  }
  const round=v=>Math.round(v*100)/100;
  function snapshot(h){
    const {type,phase,hp,life,aim}=h;
    return {id:h.round,type,phase,hp,life,x:round(h.x),z:round(h.z),facing:round(h.facing),
      timedRage:phase==='hunting'&&h.age>=rageAfter,age:round(h.age),aim:aim?.id??null,flare:h.flare>0,
      shots:h.shots.map(s=>{
        const t=s.age/s.duration,y=types[type].height*.57;
        return {id:s.id,enemy:s.enemy,x:round(s.x+(s.tx-s.x)*t),z:round(s.z+(s.tz-s.z)*t),
          y:round((s.enemy?y+(1-y)*t:1+(y-1)*t)+Math.sin(Math.PI*t)*.75)};
      })};
  }
  const api={create,step,snapshot,types};
  if(typeof module!=='undefined')module.exports=api;else root.WorldHunt=api;
})(globalThis);
