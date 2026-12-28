'use strict';
window.FieldUI=(()=>{
  const F=Fieldcraft,saveKey='dk3_fieldcraft_302';
  const style=document.createElement('style');
  style.textContent=`
    #fieldDesk{margin:auto;padding:16px;width:min(380px,92vw);max-height:86dvh;overflow:auto;box-sizing:border-box;color:#ffe7c2;background:linear-gradient(145deg,#492f41,#1b1426);border:1px solid #ddb577;border-radius:20px;font:14px system-ui;pointer-events:auto}
    #fieldDesk::backdrop{background:#140e1ca8}
    #fieldDesk strong{font:700 20px Georgia;color:#ffdd96}
    #fieldDesk button,.fieldTag{background:#302135;color:#ffdfaa;border:1px solid #aa8054;border-radius:12px;padding:9px;font:bold 13px system-ui;cursor:pointer;pointer-events:auto}
    #fieldDesk button{display:block;margin:5px 0;width:100%;text-align:left}
    #fieldDesk small{display:block;font-weight:400;margin-top:3px}
    #fieldDesk button:disabled,.fieldTag:disabled{opacity:.65}
    #fieldDesk .primary{color:#211328;background:#ffce80;text-align:center}
    .fieldTag{position:fixed;top:0;left:0;z-index:7;white-space:nowrap;font-size:12px;padding:6px 9px}
    #fieldFeed{position:fixed;z-index:7;top:max(61px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);background:#241729e8;color:#ffe2aa;white-space:pre-line;text-align:center;border-radius:10px;font:bold 12px/1.45 system-ui;padding:5px 9px;pointer-events:none}
    #fieldFeed:empty,.fieldTag[hidden],#fieldDesk:not([open]){display:none!important}
    #townTools{flex-wrap:wrap;justify-content:flex-end;max-width:55vw}
  `;
  document.head.append(style);
  const desk=document.createElement('dialog'),feed=document.createElement('div');
  desk.id='fieldDesk';feed.id='fieldFeed';document.body.append(desk,feed);
  const point=new THREE.Vector3();
  let nodes=[],solo,pack,players=[],time=0,send,menu,signature='',active=false;
  function close(){
    if(solo)delete solo.hero.job;
    solo=pack=send=null;players=[];time=0;active=false;
    desk.close();menu?.remove();feed.textContent='';
    for(const n of nodes)n.tag.remove();
    nodes=[];
  }
  function button(parent,text,fn){
    const b=document.createElement('button');b.textContent=text;b.onclick=fn;parent.append(b);return b;
  }
  function open(map,hero,network){
    close();send=network;
    if(hero){
      let saved;
      try{saved=JSON.parse(localStorage.getItem(saveKey));}catch{}
      pack=F.create(saved);
      solo={hero,field:pack,time:0,players:new Map([[0,hero]]),navigation:map.navigation};
      players=[hero];
    }
    menu=map.capital?null:button(Hometown.bar,'Fieldcraft',openDesk);
    const keys=['tree1','rock2','flower1'];
    nodes=keys.map((key,i)=>{
      const site=F.sitesFor(map.navigation)[i],group=new THREE.Group();
      group.userData.fieldSite=true;
      group.position.set(site.x,map.capital?map.navigation.height(site.x,site.z):0,site.z);map.root.add(group);
      const place=(k,items)=>GameMapAssets.place(group,k,items);
      const h=[3.6,1.6,1.15][i];
      place(key,[{x:0,z:0,h}]);
      if(i===1)place('rock1',[{x:.7,z:.35,h:.7},{x:-.8,z:.3,h:.58}]);
      if(i===2){
        place('bush2',[{x:0,z:0,h:.95}]);
        place('flower2',[{x:.45,z:.2,h:1.3},{x:-.43,z:.1,h:1.15}]);
      }
      const tag=button(document.body,'',()=>choose(i));tag.className='fieldTag';tag.hidden=true;
      return {group,tag,h,site};
    });
  }
  function openDesk(){
    signature='';render();desk.showModal();menu?.blur();
  }
  function choose(id){
    desk.close();
    if(!active||!pack)return;
    if(solo)F.request(solo,solo.hero,id);
    else send(id);
  }
  function label(job){
    if(!job)return '';
    const name=job.id<3?F.sites[job.id].verb:F.recipes[job.id-3][0];
    return job.finish?(job.id<3?name:'Crafting '+name):'Heading to '+F.sites[Math.min(job.id,3)].name;
  }
  function availability(i){
    const owner=players.find(p=>p.job?.id===i);
    const wait=Math.ceil(pack.until[i]-time);
    return owner?owner.name||'You':wait>0?wait+'s':'';
  }
  let busy=false;
  function render(){
    if(!pack){desk.textContent='This room needs a 3.0.2 host.';button(desk,'Close',()=>desk.close());return;}
    const locks=nodes.map((_,i)=>availability(i));
    const key=[...pack.items,...pack.made,...locks,busy].join('|');
    if(key===signature)return;
    signature=key;const scroll=desk.scrollTop;
    desk.replaceChildren();
    const title=document.createElement('strong');title.textContent=solo?'Fieldcraft · My pack':'Fieldcraft · Shared pack';desk.append(title);
    const stock=document.createElement('p');stock.textContent=pack.items.map((n,i)=>n+' '+F.sites[i].name).join('  ·  ');desk.append(stock);
    ['Chop timber','Mine ore','Pick herbs'].forEach((text,i)=>{
      const b=button(desk,text+(locks[i]?' · '+locks[i]:''),()=>choose(i));
      if(window.RelicArt)b.insertAdjacentHTML('afterbegin',RelicArt.shop(['timber','ore','herbs'][i]));
      b.disabled=busy||!!locks[i];
    });
    const sub=document.createElement('p');sub.textContent='Lina’s forge · Choose a recipe to walk there and craft.';desk.append(sub);
    F.recipes.forEach(([name,cost,benefit],i)=>{
      const b=button(desk,name+(pack.made[i]?' · Owned × '+pack.made[i]:''),()=>choose(i+3));
      const details=document.createElement('small');
      details.textContent=cost.map((n,k)=>n?n+' '+(k===2&&n===1?'Herb':F.sites[k].name):'').filter(Boolean).join(' + ')+' · '+benefit;
      if(window.RelicArt)b.insertAdjacentHTML('afterbegin',RelicArt.shop(['hatchet','pick','potion','shield'][i]));
      b.append(details);b.disabled=busy||!F.can(pack,i);
    });
    button(desk,'Back to town',()=>desk.close()).className='primary';
    desk.scrollTop=scroll;
  }
  function tick(dt,hero,moving,inside){
    if(!solo)return;
    time=solo.time+=dt;
    if(moving||inside||TownLife.busy)delete hero.job;
    const serial=pack.serial;
    F.step(solo,hero,dt);
    if(pack.serial!==serial){
      try{localStorage.setItem(saveKey,JSON.stringify({items:pack.items,made:pack.made}));}
      catch{notifyFailure();}
    }
  }
  function notifyFailure(){feed.textContent='Pack could not be saved';}
  function draw(camera,hero,visible,state){
    if(state){time=state.time;players=state.players;pack=state.field;}
    active=visible;busy=!!hero.job;
    if(!visible&&desk.open)desk.close();
    if(desk.open)render();
    const lines=visible&&pack?players.filter(p=>p.job).map(p=>(p.name||'You')+' · '+label(p.job)):[];
    if(visible&&pack)for(const e of pack.events)if(e.end>time)lines.push((e.name||'You')+' · '+e.text);
    const text=lines.slice(0,4).join('\n');
    if(feed.textContent!==text)feed.textContent=text;
    nodes.forEach(({site,tag,group,h},i)=>{
      group.visible=!!pack;
      if(!pack){tag.hidden=true;return;}
      group.scale.setScalar(pack.until[i]>time ? .22 : 1);
      point.set(site.x,(group.position.y||0)+Math.max(2,h+.3),site.z).project(camera);
      tag.hidden=!visible||point.z>1||point.z< -1||Math.abs(point.x)>.93||Math.abs(point.y)>.8||Math.hypot(hero.x-site.x,hero.z-site.z)>10;
      if(tag.hidden)return;
      const lock=availability(i),str=site.name+(lock?' · '+lock:'');
      if(tag.textContent!==str)tag.textContent=str;
      tag.disabled=!!lock||busy;
      tag.style.transform='translate('+((1+point.x)*innerWidth/2)+'px,'+((1-point.y)*innerHeight/2)+'px) translate(-50%,-100%)';
    });
  }
  return {open,close,openDesk,tick,draw,label,get busy(){return desk.open}};
})();
