'use strict';
// All points of interest are derived from the loaded solo battlefield.
const Expedition = (() => {
  let locals=[], caches=[], nearby=null, quest=null, rested=false;
  const distance = p => Math.hypot(player.x-p.x,player.z-p.z);
  const names=['Vale','Nell','Ada','Rowan','Iona','Teo','Lina','Soren','Bea','Ash','Pip','Kira','Rye','Nia'];
  function build(map,doors) {
    nearby=null;caches=[];
    if(map.capital){locals=[];quest=null;return}
    const town=map.villagers;
    town?.addPatrols?.();
    const people=[...(town?.patrols||[]),...(town?.people||[])];
    locals=people.map((person,i)=>({
      person,name:names[i%names.length],job:person.role.split('-')[0],
      get x(){return person.x;},get z(){return person.z;}
    }));
    const plots=map.root.userData.plots||[];
    for (const kind of ['guild','house']) {
      const choices=[];
      plots.forEach((lot,plot)=>{
        if(!Number.isFinite(lot.door)||doors.some(d=>d.plot===plot))return;
        const x=lot.x+lot.door*lot.cos+(lot.d/2+.62)*lot.sin;
        const z=lot.z-lot.door*lot.sin+(lot.d/2+.62)*lot.cos;
        if(Math.hypot(x,z)<73)choices.push({x,z,yaw:Math.atan2(lot.sin,lot.cos),plot,kind});
      });
      choices.sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z));
      const door=choices[0];
      if(!door)continue;
      door.name=GameInteriors.shop(kind).name;
      door.prompt='Enter '+door.name;doors.push(door);
    }
    // Leave roads and approaches clear, with walking room on every side.
    for(let i=0;i<1500 && caches.length<3;i++){
      const angle=i*2.4,r=23+i%38,x=Math.cos(angle)*r,z=Math.sin(angle)*r;
      if(inPond(x,z)||Math.min(Math.abs(x),Math.abs(z))<9||
         map.palette.lanes.some(l=>Math.min(Math.abs(x-l),Math.abs(z-l))<4)||
         caches.some(c=>Math.hypot(x-c.x,z-c.z)<(i<360?24:14))||
         map.colliders.some(c=>Math.abs(c.x-x)<3 && c.z>z && c.z<z+7)||
         doors.some(d=>Math.hypot(x-d.x,z-d.z)<6)||
         map.colliders.some(c=>Math.hypot(x-c.x,z-c.z)<(c.r||Math.hypot(c.hx,c.hz)||0)+2.6))continue;
      const chest=new THREE.Group();
      chest.position.set(x,0,z);
      const parts=[],piece=new THREE.Object3D();
      function box(a,b,c,w,h,d,color,tilt=0){
        piece.position.set(a,b,c);piece.scale.set(w,h,d);piece.rotation.z=tilt;piece.updateMatrix();
        parts.push([piece.matrix.clone(),new THREE.Color(color).convertSRGBToLinear()]);
      }
      box(0,.39,0,1.58,.74,1.04,0x361d28);
      for(let n=0;n<3;n++){
        box(0,.17+n*.2,0,1.62,.17,1.08,n===1?0x9d4320:0xc25c29);
        box(0,.82+n*.14,0,1.6,.15,1.06-n*.21,0x873427);
      }
      for(const dx of [-.62,.62]){
        box(dx,.41,0,.16,.79,1.14,0xe69338);
        for(let n=0;n<3;n++)box(dx,.83+n*.14,0,.17,.16,1.1-n*.21,0xffbd54);
        for(const y of [.21,.63])box(dx,y,.585,.075,.075,.04,0xffdf83);
      }
      box(0,.74,0,1.68,.075,1.11,0x351c27);
      box(0,.7,.59,.33,.33,.08,0xffca66,Math.PI/4);
      box(0,.7,.65,.19,.19,.06,0x39c9cb,Math.PI/4);
      const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshToonMaterial({gradientMap:Toon.init()}),parts.length);
      parts.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
      mesh.castShadow=true;mesh.receiveShadow=true;chest.add(mesh);
      map.root.add(chest);caches.push({x,z,chest});
    }
  }
  function reset() {
    rested=false;nearby=null;speaker=null;
    const saved=state.hero?.contracts?.[selectedMap];
    quest=saved?{start:-saved.count,done:saved.done}:null;
    for(const c of caches)c.chest.visible=true;
  }
  function saveQuest(){
    if(!state.hero||!quest)return;
    (state.hero.contracts ||= {})[selectedMap]={count:Math.min(8,state.kills-quest.start),done:!!quest.done};
    Warband.save(state.hero);
  }
  function prompt(limit=2.7){
    nearby=null;
    for(const p of locals)if(p.person.anchor.visible && distance(p)<limit && (!nearby||distance(p)<distance(nearby)))nearby=p;
    for(const c of caches)if(c.chest.visible && distance(c)<2.5)nearby=c;
    return nearby ? nearby.chest?'Open treasure':'Talk to '+nearby.name : '';
  }
  let speaker=null,until=0;
  const bubble=document.getElementById('speech');
  function say(p,text){
    speaker=p;until=state.time+4.5;
    bubble.textContent=text;
  }
  function conversation(name,p){
    speaker=null;bubble.hidden=true;
    const body=journalPanel(name);
    journal.classList.add('conversation');
    journal.addEventListener('close',()=>journal.classList.remove('conversation'),{once:true});
    point.set(p.x,2.5,p.z).project(camera);
    journal.style.setProperty('--speaker-x',`${50*(1+point.x)}vw`);
    journal.style.setProperty('--speaker-y',`${50*(1-point.y)}vh`);
    return body;
  }
  function contract(name,p) {
    const count=quest?state.kills-quest.start:0;
    if(quest?.done)return say(p,'The road is safe. You have our thanks.');
    if(quest&&count<8)return say(p,`Road watch: ${count}/8. Return to Vale or the hall after ${8-count} more.`);
    const body=conversation(name,p);
    if(!quest){
      journalText(body,'Accept Roadwatch from Home → Quests.');
    }else journalButton(body,'Claim reward · 60 gold and rare gear',()=>{
      const error=QuestBook.claim(state.hero,selectedMap,'road');
      if(error){journalText(body,error);return}
      quest.done=true;state.wallet=GameProgress.read();journal.close();
    });
  }
  function talk(room) {
    if(state.town&&!room&&nearby?.person)return TownLife.talk(nearby.person);
    const keeper=room&&{x:room.origin.x,z:room.origin.z-5.65,room};
    if(room?.kind==='guild') {contract(room.shop.keeper,keeper);return true;}
    if(room?.kind==='house'){
      if(rested){say(keeper,'Come back after the next battle. I need to gather more herbs.');return true;}
      const body=conversation(room.shop.keeper,keeper);
      journalText(body,rested?'“Come back after the next battle. I need to gather more herbs.”':'“These leaves grow near the river. One cup will mend those wounds.”');
      if(!rested)journalButton(body,'Drink healing tea · Free',()=>{rested=true;player.hp=player.maxHp;journal.close();});
      return true;
    }
    if(room || !nearby || distance(nearby)>2.8)return false;
    if(nearby.chest){
      if(!nearby.chest.visible)return false;
      nearby.chest.visible=false;awardRunGold(25);
      Wilds.cache();
      FieldFX.breakChest(nearby);
      window.DailyRewards?.record('chests',1);
      awardGear(Equipment.roll(false),nearby.x,nearby.z);AudioSys.coin();
      addFloater(nearby.x,2,nearby.z,'+25g','#ffcf71',17);
      nearby=null;return true;
    }
    const title=nearby.name+' · '+nearby.job;
    if(nearby.job==='Guard')contract(title,nearby);
    else if(nearby.job==='Merchant'){
      if(player.potions>=player.maxPotions||state.gold<16){
        say(nearby,player.potions>=player.maxPotions?'Your flask belt is full. Come back when you need more.':'A healing flask costs 16 gold. I’ll keep one for you.');
        return true;
      }
      const body=conversation(title,nearby);
      journalText(body,'“Last flask from the market. Sixteen gold and it’s yours.”');
      journalButton(body,'Buy potion · 16g',()=>{
        state.gold-=16;player.potions++;AudioSys.coin();journal.close();
      }).disabled=state.gold<16||player.potions>=player.maxPotions;
    }else{
      const lines=['Brass-bound chests are hidden beyond the roads.','Fen at Lantern House can patch you up.','Ask Vale about road watch. The wardens pay well.'];
      nearby.line=((nearby.line??-1)+1)%lines.length;
      say(nearby,lines[nearby.line]);
    }
    return true;
  }
  const labels=[],point=new THREE.Vector3();
  function markers(){
    if(speaker&&(state.time>=until||distance(speaker)>9||speaker.room!== (interior.active||undefined)||speaker.person?.anchor.visible===false))speaker=null;
    bubble.hidden=!speaker||state.screen!=='play'||!!state.intro;
    if(!bubble.hidden){
      point.set(speaker.x,2.9,speaker.z).project(camera);
      bubble.style.left=`${50*(1+point.x)}%`;
      bubble.style.top=`${50*(1-point.y)}%`;
    }
    let used=0;
    function place(p,y,text,kind,hp,sub){
      point.set(p.x,y,p.z).project(camera);
      if(Math.abs(point.x)>1 || Math.abs(point.y)>1 || Math.abs(point.z)>1)return;
      let el=labels[used++];
      if(!el){
        el=document.createElement('div');
        el.innerHTML='<span></span><small class="npc-role"></small><i></i>';
        document.body.append(el);labels.push(el);
      }
      el.hidden=false;el.className='world-mark '+kind;
      if(el.firstChild.textContent!==text)el.firstChild.textContent=text;
      const role=el.children[1];
      if(role){role.hidden=!sub;if(sub&&role.textContent!==sub)role.textContent=sub;}
      el.lastChild.hidden=hp===undefined;
      if(hp!==undefined)el.lastChild.style.transform=`scaleX(${hp})`;
      el.style.transform=`translate(${(point.x+1)*innerWidth/2}px,${(1-point.y)*innerHeight/2}px) translate(-50%,-100%)`;
    }
    if(state.screen==='play'){
      if(interior.active){
        const room=interior.active;
        const rJob={merchant:'Merchant',smithy:'Blacksmith',tavern:'Innkeeper',guild:'Guildmaster'}[room.kind]||'';
        place({x:room.origin.x,z:room.origin.z-5.65},2.4,(room.kind==='guild'&&quest&&!quest.done&&state.kills-quest.start>=8?'! ':'')+room.shop.keeper,'ally',undefined,rJob?`<${rJob}>`:'');
      }else{
        if(!state.town)for(const p of locals)if(p.person.anchor.visible && distance(p)<13){
          const icon=p.job!=='Guard'||quest?.done?'':!quest?'':state.kills-quest.start>=8?'? ':'';
          place(p,2.25,icon+p.name,'ally',undefined,p.job?`<${p.job}>`:'');
        }
        for(const d of interior.doors)if(distance(d)<10 && d!==interior.nearDoor)place(d,3.3,(d.kind==='guild'&&quest&&!quest.done&&state.kills-quest.start>=8?'! ':'')+d.name,'door');
        for(const e of enemies)if(used<20 && !e.dead&&!e.boss&&!e.dummy&&ENEMY_TYPES[e.type] && distance(e)<16 && (e.veteran||e.hp<e.maxHp))
          place(e,ENEMY_TYPES[e.type].height*(e.char?.wrap.scale.y||1)+.55,e.veteran?(e.elite?'Elite · ':'')+e.name:'',e.veteran?'elite':'enemy',e.hp/e.maxHp);
      }
    }
    for(let i=used;i<labels.length;i++)labels[i].hidden=true;
  }
  return {build,reset,prompt,talk,markers,saveQuest,get locals(){return locals;},get quest(){return quest;},get caches(){return caches;}};
})();
