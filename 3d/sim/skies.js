'use strict';
// All timestamps in a plan are host milliseconds. Sampling is independent
// of frame history, so a resumed client can jump straight to the live front.
(function(root){
  const fronts=['Clear','Wind','Rain','Storm','Mist','Clear','Snow','Embers'];
  const kinds=['Auto','Clear','Rain','Storm','Snow','Mist','Wind','Embers'];
  const lengths=[60,180,480];
  function create(now){
    return {origin:now,at:now,hour:16.5,playing:true,length:180,weather:'Auto',intensity:85,frontAt:now};
  }
  function sample(plan,now){
    if(now<plan.at&&plan.previous)return sample(plan.previous,now);
    const age=Math.max(0,(now-plan.at)/1000);
    const elapsed=Math.max(0,(now-plan.origin)/1000);
    const hour=(plan.hour+(plan.playing?age*24/plan.length:0))%24;
    const t=Math.max(0,(now-plan.frontAt)/1000);
    const auto=plan.weather==='Auto';
    const kind=auto?fronts[Math.floor(t/13)%fronts.length]:plan.weather;
    const edge=auto?Math.min(1,t%13,13-t%13):1;
    const strength=kind==='Clear'?0:plan.intensity*.01*edge*edge*(3-2*edge);
    return {hour,kind,strength,elapsed};
  }
  function change(plan,patch,at){
    if(!patch||typeof patch!=='object'||at<plan.at)return null;
    const {weather,length,intensity,hour,playing}=patch;
    if(!kinds.includes(weather)||!lengths.includes(length)||typeof playing!=='boolean'||
      !Number.isInteger(intensity)||intensity<0||intensity>100||
      (hour!==undefined&&(!Number.isFinite(hour)||hour<0||hour>=24)))return null;
    const {previous,...old}=plan;
    return {origin:plan.origin,at,hour:hour??sample(plan,at).hour,playing,length,weather,intensity,
      frontAt:weather===plan.weather?plan.frontAt:at,previous:old};
  }
  function apply(room,client,patch,now){
    if(!room?.started||client.id!==room.hostId||room.mode!=='hub'||!room.world?.skies||now<room.world.skies.at)return;
    const skies=change(room.world.skies,patch,now+400);
    if(!skies)return;
    room.world.skies=skies;
    room.broadcast({t:'skies',skies});
  }
  const api={create,sample,change,apply,kinds,lengths};
  if(typeof module!=='undefined')module.exports=api;
  else root.HighlandSkies=api;
})(globalThis);
