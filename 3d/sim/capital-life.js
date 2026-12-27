'use strict';
// The same host sky plan drives every client. No per-NPC network packets or
// frame-count timers are needed, even when a visitor joins a running room.
(function(root){
  const skies=typeof module!=='undefined'&&module.exports?require('./skies.js'):root.HighlandSkies;
  const residents=[];
  function add(id,name,title,model,work,route,line,options={}){
    const points=route.map(([x,z])=>({x,z}));
    let length=0;
    const legs=points.slice(1).map((b,i)=>{
      const a=points[i],dx=b.x-a.x,dz=b.z-a.z,start=length;
      length+=Math.hypot(dx,dz);
      return {a,dx,dz,start,end:length,yaw:Math.atan2(dx,dz)};
    });
    residents.push({id,name,title,model,work,points,legs,length,line,
      seed:residents.length*2.131,shift:[6,21],yaw:0,...options});
  }
  // First point is the resting place, last point is the work station.
  // Patrols and pedestrians cover the whole polyline in both directions.
  add('mara','Mara','Gate captain','woman','guard',[[3,420],[3,417.5]],
    'A wagon got through with a forged seal. I need the original back before the next caravan arrives.',
    {patrol:true,watch:true,ward:'gate'});
  add('bryn','Bryn','Porter','farmer','vend',[[-3,419],[-4,418]],
    'Keep to the blue banners. The main avenue climbs all the way to the citadel.',{ward:'gate'});
  add('tall','Tallis','Sentinel','townsman','guard',[[-6,406],[-6,391],[-3,387]],
    'The night watch takes the west arch. I can hear the falls from here.',{patrol:true,watch:true});
  add('bea','Bea','Baker','woman','vend',[[-25,370],[-16,375],[-6,375]],
    'The first batch goes to the gatehouse. The second never makes it past my children.',{shift:[5,15],patrol:true});
  add('pip','Pip','Courier','townsman','vend',[[-27,255],[-28,254.7]],
    'A scrap of blue wax stuck to my mailbag this morning. Mara will want to see it.',{ward:'market'});
  add('lark','Lark','Herbalist','woman','vend',[[-32,254.7],[-32,255.8]],
    'Fresh mint, two kinds of sage, and a little bitterleaf from the lower terraces.',{shop:'herbs',ward:'market'});
  add('otto','Otto','Carpenter','farmer','sweep',[[-24,250],[-19,245],[-16,238]],
    'The river swells overnight. I check the planks before the carts come out.',{patrol:true,shift:[5,17]});
  add('lina','Lina','Smith','townsman','hammer',[[27,187],[30,187]],
    'Storm steel holds an edge even in salt air. Try the balance before you buy.',{tool:'hammer',shop:'forge',ward:'forge'});
  add('rowan','Rowan','Apprentice','farmer','sweep',[[33,187],[35,190],[35,199]],
    'The smith lets me tend the coals once the morning orders are out.',{patrol:true,tool:'broom',shift:[7,18]});
  add('ern','Erin','Weaver','woman','vend',[[25,250],[15,245],[5,245]],
    'The banners turn almost black in the rain. That is how you know the dye has taken.',{patrol:true});
  add('dov','Dov','Sentry','townsman','guard',[[5,231],[5,207]],
    'The upper road belongs to the foot patrol after dark.',{patrol:true,watch:true});
  add('bran','Bran','Lamp keeper','farmer','idle',[[-4,198],[-4,215],[-8,218]],
    'My shift begins at dusk. Look for the lamps along the central avenue.',{patrol:true,shift:[18,6]});
  add('nell','Nell','Merchant','woman','vend',[[-5,-1],[-4,0]],
    'I keep a bundle of leather straps behind the herb chest for the city watch.',{shop:'herbs',ward:'gardens'});
  add('vale','Vale','Guard','townsman','guard',[[4,-4],[4,1]],
    'The watch checks every shield before the evening change of guard.',{patrol:true,watch:true,ward:'gardens'});
  add('iona','Iona','Gardener','farmer','idle',[[0,-4],[0,-2]],
    'The two canals water opposite halves of the garden. One failing would cost us the roses.',{ward:'gardens'});
  add('sela','Sela','Florist','woman','vend',[[-25,6],[-22,9],[-12,9]],
    'Take the western path past the fountain for the best view of the water.',{patrol:true});
  add('pax','Pax','Groundskeeper','townsman','sweep',[[25,7],[21,10],[14,10]],
    'The petals collect here every morning, no matter how late I sweep.',{patrol:true,tool:'broom'});
  for(const side of [-1,1]){
    const east=side===1;
    add(east?'teo':'mae',east?'Teo':'Mae','Lock keeper',east?'farmer':'woman','idle',
      [[side*40,-4],[side*42,-2]],
      'Stand in the middle of this bridge to read the water gauge. You can check the two canals in either order.',{ward:east?'east':'west'});
    add(east?'kian':'aria',east?'Kian':'Aria','Resident',east?'townsman':'woman','idle',
      [[side*78,228],[side*78,216],[side*64,216]],
      'There is a little market on the other side of the canal.',{patrol:true,shift:[8,19]});
    add(east?'rosa':'gil',east?'Rosa':'Gil','Archivist',east?'woman':'townsman','idle',
      [[side*68,-228],[side*68,-216],[side*64,-216]],
      'I bring a copy of every river survey to the court before supper.',{patrol:true,shift:[9,18]});
  }
  add('ada','Ada','Apothecary','woman','vend',[[-4,-217],[-3,-215]],
    'Two fresh herbs are enough to make one draught for the royal infirmary.',{ward:'court'});
  add('orel','Orel','Jeweller','townsman','vend',[[4,-217],[3,-215]],
    'The blue stones in my settings come from the old sluice beds.',{ward:'court',shop:'jewels'});
  add('fen','Fen','Scribe','farmer','idle',[[18,-237],[12,-237],[6,-232]],
    'The archives survived three floods. The trick is storing the ledgers upstairs.',{patrol:true,shift:[8,18]});
  add('esme','Esme','Lamplighter','woman','idle',[[-16,-197],[-10,-197],[-6,-204]],
    'When the council sits late, the upper lamps stay lit until dawn.',{patrol:true,shift:[17,6]});
  add('soren','Soren','Royal steward','townsman','idle',[[0,-345],[0,-342]],
    'Our infirmary is behind the gold doors. I sign for every delivery at the steps.',{ward:'citadel'});
  for(const side of [-1,1]){
    add(side===1?'kira':'alden',side===1?'Kira':'Alden','Crown guard',side===1?'woman':'townsman','guard',
      [[side*5,-347],[side*5,-338]],
      'Only the steward may break the seal on medicine bound for the court.',{patrol:true,watch:true});
  }
  const byId=new Map(residents.map(v=>[v.id,v]));
  function onDuty(v,hour){
    const [a,b]=v.shift;
    return v.watch||(a<b?hour>=a&&hour<b:hour>=a||hour<b);
  }
  function wet(sky){return ['Rain','Storm','Snow'].includes(sky.kind)&&sky.strength>.1}
  function activity(v,sky){
    if(v.watch)return 'On watch';
    if(!onDuty(v,sky.hour))return 'Off duty';
    if(wet(sky))return 'Taking cover';
    return v.patrol?'On rounds':'At work';
  }
  function goal(v,sky){
    if(!v.watch&&(!onDuty(v,sky.hour)||wet(sky)))return 0;
    if(!v.patrol)return v.length;
    const stride=v.watch?1.42:1.24,period=2*v.length+5;
    const t=(sky.elapsed*stride+v.seed*3.3)%period;
    return Math.max(0,Math.min(t,v.length,period-t-2));
  }
  // Replay a short window on a fixed host-time grid. A change in weather
  // sends people back along their actual route, without teleporting them.
  const step=.25;
  function timeline(){
    let lastPlan,lastTick,frames;
    return function sample(plan,now){
      const time=Math.max(0,(now-plan.origin)/1000),tick=Math.floor(time/step);
      if(lastPlan!==plan||lastTick!==tick){
        lastPlan=plan;lastTick=tick;
        const history=[];
        for(let i=Math.max(0,tick-88);i<=tick+1;i++)history.push(skies.sample(plan,plan.origin+i*step*1000));
        frames=residents.map(v=>{
          let d=goal(v,history[0]),prior=d;
          for(let i=1;i<history.length;i++){
            prior=d;
            const target=goal(v,history[i]);
            const limit=(wet(history[i])?2.9:2.2)*step;
            d+=Math.max(-limit,Math.min(limit,target-d));
          }
          return {prior,d};
        });
      }
      const f=time/step-tick;
      return residents.map((v,i)=>{
        const {prior,d}=frames[i],s=prior+(d-prior)*f,delta=d-prior;
        const leg=v.legs.find(l=>s<=l.end)||v.legs[v.legs.length-1];
        const t=(s-leg.start)/(leg.end-leg.start);
        return {x:leg.a.x+leg.dx*t,z:leg.a.z+leg.dz*t,walking:Math.abs(delta)>.001,
          yaw:Math.abs(delta)>.001?leg.yaw+(delta<0?Math.PI:0):v.yaw,speed:Math.abs(delta)/step};
      });
    };
  }
  const api={residents,byId,timeline,activity,onDuty,wet};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.CapitalLife=api;
})(globalThis);
