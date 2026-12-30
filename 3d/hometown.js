'use strict';
// Shared framing for solo and network play. Never move another player's camera.
window.Hometown = (() => {
  const bar = document.createElement('nav');
  bar.id='townTools';
  bar.setAttribute('aria-label','Hometown');
  const style=document.createElement('style');
  style.textContent=`
    body.hometown:not(.capital-practice) :is(#topBar,.tbtn:not(#btnInteract),#ultimate){display:none!important}
    body.capital-practice #topBar{display:flex!important}
    body.capital-practice #townTools{visibility:hidden!important;pointer-events:none!important}
    body.capital-practice #townTools #practiceUP{visibility:visible;position:fixed;top:max(84px,calc(env(safe-area-inset-top) + 70px));left:50%;transform:translateX(-50%)}
    body.capital-practice #townTools{
      top:max(78px,calc(env(safe-area-inset-top) + 64px));bottom:auto;left:50%;right:auto;transform:translateX(-50%);
      width:min(350px,calc(100vw - 208px));max-width:none;justify-content:center;align-items:center
    }
    #practiceUP{position:absolute;top:calc(100% + 4px);width:140px;height:6px;accent-color:var(--ult-color);pointer-events:none}
    body.capital-practice #townTools select{flex:1;min-width:90px}
    @media(max-width:530px){
      body.capital-practice #townTools{top:max(74px,calc(env(safe-area-inset-top) + 60px));left:68px;transform:none;width:calc(100vw - 170px);gap:3px}
      body.capital-practice #townTools select{order:-1;flex-basis:100%}
      body.capital-practice #townTools :is(button,select){font-size:11px;min-height:32px;padding:4px}
    }
    body.hometown:not(.capital-practice) #btnPause{position:fixed;left:max(18px,env(safe-area-inset-left));top:max(14px,env(safe-area-inset-top));transform:none;width:42px;height:42px;opacity:1;color:#ffe3a9;background:#291d30ed;border:1px solid #d5a96a;border-radius:50%}
    #townTools{position:fixed;z-index:6;right:max(16px,env(safe-area-inset-right));bottom:calc(112px + env(safe-area-inset-bottom));display:flex;gap:6px}
    body.hometown:not(.capital-practice) #townTools{bottom:max(18px,env(safe-area-inset-bottom));flex-wrap:wrap;justify-content:flex-end;max-width:54vw}
    .move-right #townTools,.move-right #touch #portalBtn{left:max(16px,env(safe-area-inset-left));right:auto}
    .move-right #townTools{justify-content:flex-start}
    #townTools :is(button,select){font:bold 12px system-ui;color:#ffe3a9;background:#291d30ed;border:1px solid #d5a96a;border-radius:14px;min-height:38px;padding:6px 10px;max-width:100%;box-shadow:0 3px 8px #170c2477;cursor:pointer}
    #townTools[hidden],body:not(.hometown):not(:has(#chat)) #townTools,body:has(#pauseScreen:not(.hidden)) #townTools{display:none}
    #labels .player.distant{background:#201729e8;color:#ffdf97;padding:4px 8px;border-radius:12px}
    #labels .player.distant .bar{display:none}
  `;
  document.head.append(style);
  let wide=false, shared=false, focus;
  const cycle=HighlandSkies;
  let plan=cycle.create(0),network=null,now=0,angle=0,view='Gameplay';
  const panel=document.createElement('dialog');
  panel.id='highlandSkies';
  panel.setAttribute('aria-label','Highland Skies');
  panel.innerHTML=`
    <strong>Highland Skies</strong><p></p>
    <label>Camera<select id="skyView"><option>Gameplay</option><option>Scenic</option><option>Orbit</option></select></label>
    <fieldset>
      <label>Weather<select id="skyKind"></select></label>
      <label>Intensity<input type="range" id="skyIntensity" min="0" max="100"></label>
      <label>Day length<select id="skyRate"></select></label>
      <label>Time <output></output><input type="range" id="skyHour" min="0" max="1439"></label>
      <div id="skyPresets"></div>
      <label><input type="checkbox" id="skyRun"> Run day/night cycle</label>
    </fieldset>
    <div><button id="skyCancel">Close</button><button id="skyApply">Apply</button></div>`;
  document.body.append(panel);
  style.textContent+=`
    #highlandSkies{margin:auto;padding:18px;box-sizing:border-box;width:min(370px,94vw);max-height:90dvh;overflow:auto;background:linear-gradient(145deg,#412e46,#191326);border:1px solid #d5a96a;border-radius:18px;color:#ffe6b6;font:14px system-ui;pointer-events:auto}
    #highlandSkies:not([open]){display:none!important}
    #highlandSkies::backdrop{background:#100b1ca1}
    #highlandSkies strong{font:bold 21px Georgia}
    #highlandSkies fieldset{margin:0;padding:0;border:none;min-width:0}
    #highlandSkies :is(label,div){display:flex;gap:5px;align-items:center;margin:9px 0;justify-content:space-between;flex-wrap:wrap}
    #highlandSkies :is(button,select){border:1px solid #b88857;background:#312038;color:#ffe2b0;border-radius:10px;padding:8px;font:bold 13px system-ui;cursor:pointer}
    #highlandSkies input{accent-color:#ffa958}
    #highlandSkies #skyApply{background:#ffcf80;color:#331d25}
    #highlandSkies label:last-child{justify-content:flex-start}
    @media(orientation:portrait){body:has(#chat) #townTools{flex-direction:column;align-items:flex-end;max-width:35vw}body.move-right:has(#chat) #townTools{align-items:flex-start}}
    #townTools #skyClock{font-variant-numeric:tabular-nums;color:#ffda8e}
    @media(orientation:portrait){body:has(#townTools) #chat.collapsed{top:max(75px,env(safe-area-inset-top));bottom:auto}}
    @media(orientation:landscape){body:has(#chat) #townTools{max-width:30vw;flex-wrap:wrap}}
    @media(max-height:480px){#highlandSkies{width:min(680px,96vw);padding:10px 16px}#highlandSkies fieldset{display:grid;grid-template-columns:1fr 1fr;gap:0 16px}#highlandSkies :is(label,div,p){margin:4px 0}}
  `;
  const find=id=>panel.querySelector('#sky'+id);
  const clock=document.createElement('button');
  clock.id='skyClock';clock.textContent='Skies';clock.title='Highland Skies';
  const fmt=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
  const hour=find('Hour'),kind=find('Kind'),rate=find('Rate'),run=find('Run'),power=find('Intensity');
  for(const k of cycle.kinds)kind.add(new Option(k,k));
  for(const n of cycle.lengths)rate.add(new Option(n/60+' min',n));
  let scrubbed=false;
  hour.oninput=()=>{scrubbed=true;run.checked=false;panel.querySelector('output').value=fmt(+hour.value)};
  for(const [name,m] of [['Dawn',378],['Noon',720],['Sunset',1062],['Night',1320]]){
    const b=document.createElement('button');b.textContent=name;
    b.onclick=()=>{hour.value=m;hour.oninput()};find('Presets').append(b);
  }
  function editable(){return !network || (network.id===network.hostId && !!network.skyPlan)}
  clock.onclick=()=>{
    const current=cycle.sample(plan,now);
    kind.value=plan.weather;power.value=plan.intensity;rate.value=plan.length;
    hour.value=Math.floor(current.hour*60);hour.oninput();scrubbed=false;run.checked=plan.playing;
    find('View').value=view;
    panel.querySelector('fieldset').disabled=!editable();
    panel.querySelector('p').textContent=!network?'Solo · Local weather':editable()?'Host · Changes apply to everyone':'The host controls the sky. Your camera is personal.';
    panel.showModal();
  };
  find('Cancel').onclick=()=>panel.close();
  find('Apply').onclick=()=>{
    view=find('View').value;
    if(editable()&&!panel.querySelector('fieldset').disabled){
      const settings={weather:kind.value,length:+rate.value,playing:run.checked,intensity:+power.value};
      if(scrubbed)settings.hour=+hour.value/60;
      if(network)network.setSkies(settings);
      else plan=cycle.change(plan,settings,now)||plan;
    }
    panel.close();
  };
  function updateClimate(climate,time,client){
    if(!climate)return;
    if(client)plan=client.skyPlan||cycle.create(0);
    now=client?.skyPlan?client.hostTime():Math.max(0,time)*1000;
    const sky=cycle.sample(plan,now);
    angle=sky.elapsed*.12;
    climate.update(sky.elapsed,sky.hour,sky.kind,sky.elapsed,sky.strength);
    const text=fmt(Math.floor(sky.hour*60))+' · '+sky.kind;
    if(clock.textContent!==text)clock.textContent=text;
    return {...sky,plan,now};
  }
  function close(){window.HuntUI?.close();window.WatchUI?.close();panel.close();network=null;view="Gameplay";FieldUI.close();TownLife.close();bar.remove();bar.replaceChildren();wide=false}
  function open(doors,travel,client,capital=false){
    close();
    network=client||null;plan=client?.skyPlan||cycle.create(0);now=0;
    bar.append(clock);
    bar.hidden=false;
    shared=!doors;
    focus=null;
    if(doors&&!capital){
      const places=capital?CapitalNavigation.stops:[{prompt:'Town square',x:0,z:0},...doors.filter((d,i)=>doors.findIndex(k=>k.kind===d.kind)===i)];
      const select=document.createElement('select');
      select.setAttribute('aria-label','Travel around town');
      select.add(new Option(capital?'Districts…':'Travel…',''));
      places.forEach((p,i)=>select.add(new Option(p.prompt.replace(/^Enter /,''),i)));
      select.onchange=()=>{
        if(select.value!=='')travel(places[Number(select.value)]);
        select.value='';select.blur();
      };
      bar.append(select);
    }
    const zoom=document.createElement('button');
    zoom.textContent='Wide view';
    zoom.onclick=()=>{view='Gameplay';wide=!wide;zoom.textContent=wide?'Close view':'Wide view';zoom.blur()};
    if(!capital)bar.append(zoom);
    if(capital && !client && document.body.classList.contains('capital-practice')){
      const meter=document.createElement('progress');
      meter.id='practiceUP';meter.max=100;meter.value=0;
      meter.setAttribute('aria-label','Ultra Power');
      bar.append(meter);
    }
    document.body.append(bar);
  }
  function highlight(stops){
    const options=bar.querySelector('select')?.options;
    if(!options)return;
    CapitalNavigation.stops.forEach((s,i)=>{
      if(options[i+1])options[i+1].text=(stops.has(s.id)?'◆ ':'')+(i+1)+' · '+s.prompt;
    });
  }
  function follow(camera,hero,dt,capital=false){
    if(capital){
      const y=CapitalNavigation.height(hero.x,hero.z);
      // Both sides of Crown Gardens must fit in a slim phone viewport.
      // Party members arrive in staggered rows, so allow for their offsets.
      const framing=Math.min(24,Math.max(9,(shared?10.1:8.9)/camera.aspect));
      const d=framing*(wide?1.4:1);
      const a=view==='Orbit'?angle:0;
      const lift=Math.max(0,framing-10)*.26;
      camera.position.set(hero.x+Math.sin(a)*d,y+(view==='Gameplay'?(wide?8:5.2)+lift:4.1),hero.z+Math.cos(a)*d);
      camera.lookAt(hero.x,y+1.7,hero.z-(view==='Gameplay'?3:0));
      return;
    }
    const r=(wide?17:shared?10:8.8)*Math.max(1,.8/camera.aspect);
    let x=hero.x,z=hero.z;
    if(shared){
      // Frame the group on arrival, then follow at a constant response rate.
      if(!focus) focus={x:0,z:0,originX:x,originZ:z,following:Math.hypot(x,z)>3};
      if(Math.hypot(x-focus.originX,z-focus.originZ)>.04) focus.following=true;
      if(focus.following){
        const blend=Math.hypot(x-focus.x,z-focus.z)>8?1:1-Math.exp(-12*dt);
        focus.x+=(x-focus.x)*blend;
        focus.z+=(z-focus.z)*blend;
      }
      x=focus.x;z=focus.z;
    }
    if(view!=='Gameplay'){
      const a=view==='Orbit'?angle:0;
      const d=(camera.aspect<1?(shared?17.5:12):9)*(wide?1.3:1);
      camera.position.set(x+d*Math.sin(a),camera.aspect<1?4.7:3.75,z+d*Math.cos(a));
      camera.lookAt(x,2.55,z);
      return;
    }
    camera.position.set(x,r*.72,z+r);
    camera.lookAt(x,1.05,shared?z:z-1);
  }
  function guide(el,hero,me,camera,ground=0){
    const v=new THREE.Vector3(hero.x,ground+2.5,hero.z).project(camera);
    const far=hero!==me && (v.z>1 || v.z< -1 || Math.abs(v.x)>.86 || Math.abs(v.y)>.85);
    el.classList.toggle('distant',far);
    if(!far)return;
    const dx=hero.x-me.x,dz=hero.z-me.z;
    const a=Math.atan2(dz,dx);
    const arrow='→↘↓↙←↖↑↗'[(Math.round(a*4/Math.PI)+8)%8];
    const scale=Math.min(Math.max(50,innerWidth/2-76)/Math.abs(dx),Math.max(45,innerHeight/2-88)/Math.abs(dz));
    el.style.display='';
    el.style.transform='translate(-50%,-50%) translate('+(innerWidth/2+scale*dx)+'px,'+(innerHeight/2+scale*dz)+'px)';
    const label=el.querySelector('span');
    const text=arrow+' '+hero.name+' · '+Math.round(Math.hypot(dx,dz))+'m';
    if(label.textContent!==text)label.textContent=text;
  }
  return {open,close,follow,guide,highlight,bar,updateClimate,
    setWide(value){wide=!!value;return wide},isWide(){return wide},
    get busy(){return panel.open}};
})();
