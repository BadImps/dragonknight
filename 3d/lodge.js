'use strict';
const Lodge=(()=>{
  const C=Chronicle;
  const ultId=()=>({obsidian:'classic',celestial:'classic',crest:'classic'})[getLoadout().id]||getLoadout().id;
  const path=()=>C.classes[state.hero?.loadout||getLoadout().id]||C.classes.classic;
  const ultColor=()=>({classic:'#ffd36a',auric:'#ffb347',auricf:'#b388ff',scout:'#7dd3fc',sentinel:'#7ef2c6'})[ultId()]||'#ffd36a';
  const say=(text,color='#ffda85')=>addFloater(player.x,3,player.z,text,color,17);
  const yell=(text)=>{ const msg=String(text||'').toUpperCase(); state.yell={text:msg,until:state.time+1.8,color:ultColor(),big:true}; const f=document.getElementById('ultFlash'); if(f){ f.textContent=msg; f.style.setProperty('--ult-color',ultColor()); f.classList.remove('show'); void f.offsetWidth; f.classList.add('show'); } };
  const season=()=>new Date().toISOString().slice(0,7);
  const modes=C.modes;
  function refresh(){
    const before=state.build?.hp||0;
    state.build=C.bonuses(state.hero,player.level);
    player.maxHp+=state.build.hp-before;
    player.hp=Math.max(1,Math.min(player.maxHp,player.hp+state.build.hp-before));
    if(state.hero)Equipment.paint(player.character.root,state.hero);
    Wilds.dress();
  }
  function reset(){
    state.build=null;
    state.charge=0;
    state.day=C.day();
    state.counter=0;
    refresh();
    hud();
  }
  function hud(){
    const guardBtn=$('btnGuard');
    const fill=$('ultFill');
    const color=ultColor();
    document.documentElement.style.setProperty('--ult-color', color);
    const ready = state.charge>=100 && !state.town && state.screen==='play' && !interior.active && !state.intro;
    const pct = clamp(state.charge||0,0,100);
    if(fill) fill.style.width = pct + '%';
    if(guardBtn){
      guardBtn.classList.toggle('ult-ready', !!ready);
      if(ready){
        guardBtn.disabled=false;
        guardBtn.setAttribute('aria-label','Ultimate: '+path()[1]);
        guardBtn.title = path()[1]+' (U)';
        if(guardBtn.dataset.mode !== 'ult'){
          guardBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2 13.8 7.2 19 9l-4.6 2.8L13 18l-3.2-4.2L5 12l4.8-2.2L12 2Z"/><path fill="none" stroke="currentColor" stroke-width="1.6" d="M12 5v2M12 17v2M5 12h2M17 12h2"/></svg><span style="position:absolute;bottom:4px;font:800 9px/1 system-ui;letter-spacing:.04em">ULT</span>';
          guardBtn.dataset.mode = 'ult';
        }
      } else {
        if(guardBtn.dataset.mode !== 'guard'){
          guardBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 2 4 5v7q0 6 8 10 8-4 8-10V5Z M8 12l3 3 5-6"/></svg>';
          guardBtn.dataset.mode = 'guard';
        }
        guardBtn.setAttribute('aria-label','Timed block');
        guardBtn.title = 'Block (B)';
      }
    }
    state.ultReady = !!ready;
  }
  function charge(points){
    const mult=window.Boons&&state.runBoons?Boons.summary(state.runBoons).chargeMult:1;
    state.charge=Math.min(100,state.charge+points*mult);
  }
  function ultVfx(id, radius){
    const col = ({classic:0xffd36a,auric:0xff9a3c,auricf:0xb388ff,scout:0x7dd3fc,sentinel:0x7ef2c6})[id]||0xffd36a;
    const x=player.x, z=player.z;
    const makeRing=(inner,outer,color,opacity,y=0.08)=>{ const m=new THREE.Mesh(new THREE.RingGeometry(inner,outer,64), new THREE.MeshBasicMaterial({color,transparent:true,opacity,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending})); m.rotation.x=-Math.PI/2; m.position.set(x,y,z); scene.add(m); return m; };
    const anim=[];
    const pushAnim=(mesh,life,fn)=>anim.push({mesh,life,max:life,fn});
    const run=()=>{ let alive=false; for(const a of anim){ a.life-=0.016; const t=Math.max(0,a.life/a.max); a.fn(t,1-t); if(a.life>0) alive=true; else { scene.remove(a.mesh); a.mesh.geometry?.dispose?.(); a.mesh.material?.dispose?.(); } } if(alive) requestAnimationFrame(run); };
    if(id==='classic'){
      const ring=makeRing(0.6,1.2,col,0.9); const ring2=makeRing(0.4,0.8,0xfff6c8,0.8,0.12);
      const pillar=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.8,8,24,1,true), new THREE.MeshBasicMaterial({color:0xfff2a8,transparent:true,opacity:0.25,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));
      pillar.position.set(x,4,z); scene.add(pillar);
      pushAnim(ring,0.7,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.9); ring.material.opacity=0.8*t; });
      pushAnim(ring2,0.5,(t,p)=>{ ring2.scale.setScalar(1+p*radius*0.5); ring2.material.opacity=0.7*t; });
      pushAnim(pillar,0.7,(t,p)=>{ pillar.scale.set(1+p*0.6,1+p*0.2,1+p*0.6); pillar.material.opacity=0.28*t; });
      burst(x,1.2,z,0xfff0a8,28,9); burst(x,2.2,z,0xffd36a,18,7);
    } else if(id==='auric'){
      const ring=makeRing(0.8,1.8,0xff8a3d,0.95); const ring2=makeRing(0.5,1.0,0xffd08a,0.8,0.1);
      const shards=[]; for(let i=0;i<18;i++){ const m=new THREE.Mesh(new THREE.BoxGeometry(.35,.8+Math.random()*1.2,.35), new THREE.MeshBasicMaterial({color:i%2?0x8a5a35:0xffb06a,transparent:true,opacity:0.9})); const a=Math.random()*Math.PI*2; const r=1+Math.random()*radius*0.45; m.position.set(x+Math.cos(a)*r,0,z+Math.sin(a)*r); m.rotation.set(Math.random(),Math.random(),Math.random()); scene.add(m); shards.push({m,a,r}); }
      pushAnim(ring,0.8,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.85); ring.material.opacity=0.9*t; });
      pushAnim(ring2,0.55,(t,p)=>{ ring2.scale.setScalar(1+p*radius*0.55); ring2.material.opacity=0.7*t; });
      for(const s of shards) pushAnim(s.m,0.8,(t,p)=>{ s.m.position.y = Math.sin(p*Math.PI)*(1.2+s.r*0.08); s.m.material.opacity=0.9*t; s.m.rotation.x+=0.08; });
      burst(x,0.8,z,0xffa04a,30,10); burst(x,1.4,z,0x9a6238,18,6);
    } else if(id==='auricf'){
      const ring=makeRing(0.5,1.0,0xb388ff,0.9); const ring2=makeRing(0.3,0.7,0x3b1a5a,0.7,0.1);
      const slashes=[]; for(let i=0;i<10;i++){ const m=new THREE.Mesh(new THREE.PlaneGeometry(0.35,2.8+Math.random()*2.2), new THREE.MeshBasicMaterial({color:i%2?0xd2b6ff:0x7a3cff,transparent:true,opacity:0.85,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending})); const a=(i/10)*Math.PI*2; const r=2+Math.random()*Math.max(2,radius*0.35); m.position.set(x+Math.cos(a)*r,1.2+Math.random()*1.6,z+Math.sin(a)*r); m.rotation.set(Math.random()*0.6,a,Math.random()*0.6-0.3); scene.add(m); slashes.push(m); }
      pushAnim(ring,0.45,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.75); ring.material.opacity=0.85*t; });
      pushAnim(ring2,0.35,(t,p)=>{ ring2.scale.setScalar(1+p*radius*0.45); ring2.material.opacity=0.6*t; });
      for(const m of slashes) pushAnim(m,0.35,(t,p)=>{ m.material.opacity=0.9*t; m.scale.y=1+p*0.8; m.position.y+=0.02; });
      burst(x,1.4,z,0xb388ff,26,11); burst(x,1.0,z,0x4a1f7a,14,7);
    } else if(id==='scout'){
      const ring=makeRing(0.8,1.4,0x7dd3fc,0.85);
      const bolts=[]; for(let i=0;i<22;i++){ const m=new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.03,2.4,6), new THREE.MeshBasicMaterial({color:i%2?0xd8f4ff:0x7dd3fc,transparent:true,opacity:0.9})); const a=Math.random()*Math.PI*2; const r=Math.random()*radius*0.9; m.position.set(x+Math.cos(a)*r,7+Math.random()*3,z+Math.sin(a)*r); m.rotation.x=Math.PI/2; m.rotation.z=a; scene.add(m); bolts.push({m,r,a}); }
      pushAnim(ring,0.7,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.95); ring.material.opacity=0.75*t; });
      for(const b of bolts) pushAnim(b.m,0.55,(t,p)=>{ b.m.position.y = 8 - p*9; b.m.material.opacity=0.9*t; if(p>0.85){ burst(b.m.position.x,0.4,b.m.position.z,0x9fe8ff,2,2); } });
      burst(x,1.0,z,0xb8efff,20,7);
    } else if(id==='sentinel'){
      const ring=makeRing(0.7,1.2,0x7ef2c6,0.9); const sigil=makeRing(1.5,1.7,0xcfffee,0.75,0.1);
      const beams=[]; for(let i=0;i<10;i++){ const m=new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.35,6,8), new THREE.MeshBasicMaterial({color:i%2?0x9fffe0:0x55d6b0,transparent:true,opacity:0.55,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending})); const a=Math.random()*Math.PI*2; const r=Math.random()*radius*0.8; m.position.set(x+Math.cos(a)*r,8,z+Math.sin(a)*r); scene.add(m); beams.push(m); }
      pushAnim(ring,0.8,(t,p)=>{ ring.scale.setScalar(1+p*radius*0.9); ring.material.opacity=0.8*t; });
      pushAnim(sigil,0.9,(t,p)=>{ sigil.scale.setScalar(1+p*0.4); sigil.material.opacity=0.7*t; sigil.rotation.z += 0.02; });
      for(const m of beams) pushAnim(m,0.65,(t,p)=>{ m.position.y = 8-p*8; m.material.opacity=0.55*t; m.scale.x = 1-p*0.5; m.scale.z = 1-p*0.5; });
      burst(x,1.5,z,0x8ff5d8,24,8); burst(x,2.5,z,0xd8fff3,14,5);
    }
    requestAnimationFrame(run);
  }

  function ultimate(){
    if(state.town||state.charge<100||state.screen!=='play'||interior.active||state.intro)return;
    const raw=getLoadout().id;
    const id = ({obsidian:'classic',celestial:'classic',crest:'classic'})[raw] || raw;
    state.charge=0;
    const radius={classic:10,auric:12,auricf:18,scout:25,sentinel:16}[id]||10;
    const targets=enemies.filter(e=>!e.dead&&Math.hypot(e.x-player.x,e.z-player.z)<radius);
    if(id==='classic')player.invuln=player.level>=5?4:2;
    if(player.level>=25)player.invuln=Math.max(2,player.invuln);
    if(id==='auric')player.hp=Math.min(player.maxHp,player.hp+(player.level>=5?.3:.18)*player.maxHp);
    if(id==='sentinel'){if(ability)endAbility();abilityCd=0;}
    if(id==='auricf'){
      const d=e=>Math.hypot(e.x-player.x,e.z-player.z);
      targets.sort((a,b)=>d(a)-d(b));targets.splice(5);
    }
    ultVfx(id, radius);
    const ultScale=state.build?.mastery?6:player.level>=5?4:2.5;
    const power=(currentStats().attackDamage+5*(player.level-1))*ultScale;
    for(const e of targets){
      if(id==='scout')e.chilled=5;
      const mult=id==='auricf'&&e.hp<.5*e.maxHp?2:id==='auric'?1.3:1;
      damageEnemy(e,power*mult,angleTo(player.x,player.z,e.x,e.z),2);
      burst(e.x,2,e.z,({classic:0xfff0a8,auric:0xffa04a,auricf:0xb388ff,scout:0x9fe8ff,sentinel:0x8ff5d8})[id]||0xffc067,10,6);
    }
    state.charge=0;
    state.hitstop=Math.max(state.hitstop||0,.06);
    yell(path()[1]+'!!!');
    AudioSys.levelUp();shake(id==='auric'?0.55:0.42);hud();
  }

  function counter(dodge){
    if(state.time<state.counter)return;
    state.counter=state.time+.7;
    charge(20);
    if(typeof dismissTip==='function')dismissTip('parry');
    if(dodge){
      say('Perfect dodge!','#9deaff');
      player.dashCd=.25;
      if(player.level>=10)player.hp=Math.min(player.maxHp,player.hp+Math.floor(player.maxHp*.05));
      return;
    }
    window.DailyRewards?.record('parry',1);
    player.riposte=2.5;
    state.hitstop=Math.max(state.hitstop||0,.055);
    state.slowMo=Math.max(state.slowMo||0,.25);
    AudioSys.parry?.();
    shake(.28);
    say('PARRY! RIPOSTE!','#86f3ff');
    burst(player.x,1.5,player.z,0x86f3ff,16,7);
    for(const e of enemies){
      if(!e.dead && Math.hypot(player.x-e.x,player.z-e.z)<5.5){
        if(player.level>=15)e.chilled=3;
        damageEnemy(e,currentStats().attackDamage+5*(player.level-1),angleTo(player.x,player.z,e.x,e.z),2.6);
      }
    }
  }
  function panel(title){
    const body=journalPanel(title);
    journal.scrollTop=0;
    body.className='lodge';
    return body;
  }
  function row(parent,label,action,disabled=false){
    const button=journalButton(parent,label,action);
    button.disabled=disabled;
    return button;
  }
  function buy(change,redraw){
    const wallet=C.commit(state.hero,state.wallet,change,Warband.save,GameProgress);
    if(!wallet){
      journalText($('journalBody'),'Could not complete that change. Check your materials, gold and storage.');
      return;
    }
    state.wallet=wallet;
    $('bagBtn').textContent='Inventory & Inspect · '+(state.hero.bag?.length||0);
    refresh();redraw();AudioSys.coin();
  }
  function skills(){
    const h=state.hero||Warband.selected();
    const level=state.hero&&state.screen!=='menu'?player.level:Warband.rank(h?.xp).level;
    const data=C.classes[h?.loadout||getLoadout().id]||C.classes.classic;
    const b=panel(data[0]+' path · Lv '+level);
    if(!h)return journalText(b,'Enter the world with a saved hero to train.');
    const free=C.budget(h,level);
    journalText(b,`${free.attributes} attribute points · 1 per level after level 1`);
    const grid=journalText(b,'','div');
    grid.className='lodge-grid';
    function learn(key){buy(draft=>C.train(draft,level,key)?0:null,skills);}
    for(const [key,title,desc] of [
      ['strength','Strength','+2 damage'],['vitality','Vitality','+12 HP'],
      ['agility','Agility','+2% speed'],['focus','Intelligence','−2% cooldown']
    ]){
      const n=h.attributes?.[key]||0;
      row(grid,`${title} ${n} · ${desc}`,()=>learn(key),!free.attributes||((key==='agility'||key==='focus')&&n>=25));
    }
    journalText(b,`${free.talents} skill points · 1 every five levels. Choose a branch to train.`);
    for(const [key,title,desc] of [['class',data[3],data[4]],['power','Might','+5% damage'],['ward','Aegis','+2% defence']]){
      const n=h.talents?.[key]||0;
      row(b,`${title} ${n}/5 · ${desc}`,()=>learn(key),!free.talents||n>=5);
    }
    journalText(b,`Lv 1 · Starter ${data[1]} unlocked early! Lv 5 upgrades it to full power — ${data[2]} Charge by hitting enemies, parrying or dodging. Tap the full meter or press U.`);
    for(const [lv,skill] of [[10,'Second wind · perfect dodges restore 5% HP'],[15,'Reprisal · parries chill attackers'],[20,'Overcharge · double charge from hits'],[25,'Sanctuary · casting an ultimate shields you for 2 seconds']])
      journalText(b,`Lv ${lv} · ${skill} · ${level>=lv?'Active':'Locked'}`);
    journalText(b,`Lv 30 · ${data[0]} — +15% damage and stronger ultimate. ${level>=30?'Active':'Locked'}`);
    journalText(b,`Wear 3 legendary items of one element: +20% damage · ${state.build?.set?'Active':'Inactive'}`);
    const gold=state.screen!=='menu'?state.gold:GameProgress.read().coins;
    row(b,'Retrain all points · 250 gold',()=>buy(d=>{d.attributes={};d.talents={};return 250;},skills),gold<250||(!h.attributes&&!h.talents));
  }
  function gearRow(parent,hero,item,action,click,disabled){
    const b=row(parent,'',click,disabled);
    RelicArt.describe(b,hero,item,action);
  }
  function smith(index){
    const h=state.hero;
    const b=panel('Blacksmith');
    if(!h)return journalText(b,'Enter the world with a saved hero to forge equipment.');
    const shards=h.shards||0;
    journalText(b,`${state.gold} gold · ${shards} shards · Strike crystals or dismantle spare gear for shards.`);
    const item=h.bag?.[index];
    if(item){
      const rank=item.upgrade||0, price=50*(rank+1);
      RelicArt.describe(journalText(b,'','div'),h,item,Equipment.title(item));
      const craft=(op,element)=>buy(d=>C.craft(d,index,op,element),()=>smith(op==='salvage'?undefined:index));
      row(b,rank===15?'Fully tempered · +15':`Temper to +${rank+1} · ${price} gold + 1 shard`,()=>craft('temper'),rank>=15||state.gold<price||!shards);
      journalText(b,'One socket · 250 gold + 3 shards. Replacing a gem destroys the old gem.');
      ['Ember · +4 damage','Frost · +15 HP','Storm · −4% cooldown'].forEach((text,n)=>{
        row(b,text,()=>craft('socket',n),item.gem===n||shards<3||state.gold<250);
      });
      if(!item.worn){
        const salvage=row(b,`Dismantle · +${item.tier+rank+1} shards`,()=>{
          salvage.textContent='Confirm permanent dismantle';
          salvage.onclick=()=>craft('salvage');
        });
      }
      row(b,'Back to equipment',()=>smith());return;
    }
    row(b,'Merchant · gear, crafting & cosmetics',merchant);
    if(!h.bag?.length)journalText(b,'No equipment yet. Find a chest or craft your first piece.');
    h.bag?.forEach((piece,i)=>gearRow(b,h,piece,piece.worn?'Equipped':'Inspect',()=>smith(i)));
  }
  function merchant(){
    const b=panel('Travelling merchant'), h=state.hero, day=C.day();
    journalText(b,`${state.gold} gold · ${h.shards||0} shards · Stock rotates at midnight UTC.`);
    const full=(h.bag?.length||0)>=Equipment.CAPACITY;
    if(full)journalText(b,'Bag full. Make room before crafting or purchasing.');
    for(let i=0;i<3;i++){
      const item={slot:(day+i*3)%8,element:(day+i)%3,tier:i+1};
      const price=[125,350,950][i];
      const sold=h.stock?.day===day && h.stock.items.includes(i);
      gearRow(b,h,item,sold?'Sold':price+' gold',()=>buy(d=>{
        if(d.stock?.day!==day)d.stock={day,items:[]};
        if(d.stock.items.includes(i)||!Equipment.collect(d,item))return null;
        d.stock.items.push(i);return price;
      },merchant),sold||full||state.gold<price);
    }
    journalText(b,`Craft a rare ${Chronicle.lands[selectedMap][1]} relic · 5 shards + 150 gold`);
    const grid=journalText(b,'','div');grid.className='lodge-grid';
    Equipment.slots.forEach((slot,i)=>gearRow(grid,h,C.relic(selectedMap,i),slot,()=>buy(d=>{
      if(!(d.shards>=5)||!Equipment.collect(d,C.relic(selectedMap,i)))return null;
      d.shards-=5;return 150;
    },merchant),full||state.gold<150||!(h.shards>=5)));
    journalText(b,'Weapon & armour finishes · permanent, cosmetic only');
    ['Original','Solar','Glacial','Void'].forEach((name,i)=>{
      const owned=!i||h.finishes?.includes(i);
      row(b,`${name} · ${owned?'Equip':'1,500 gold'}`,()=>buy(d=>{
        if(!owned)(d.finishes||=[]).push(i);
        d.finish=i;return owned?0:1500;
      },merchant),i===(h.finish||0)||(!owned&&state.gold<1500));
    });
    row(b,'Back to blacksmith',()=>smith());
  }
  function seasonStats(h){
    return h?.season?.id===season()?h.season:{id:season(),kills:0,claimed:false,records:{}};
  }
  function track(e){
    const h=state.hero;
    if(e.secret){
      state.field.key=true;
      say('Vault key · use Interact');
    }
    if(!h)return;
    h.season=seasonStats(h);
    h.season.kills++;
    if(e.warden||e.boss)h.shards=(h.shards||0)+2;
    if(e.warden){
      awardGear(C.relic(selectedMap,Math.floor(Math.random()*8),e.secret?3:2),e.x,e.z);
    }
  }
  function finish(win){
    const h=state.hero;
    if(!h)return '';
    h.season=seasonStats(h);
    const records=h.season.records;
    records[state.mode]=Math.max(state.score,records[state.mode]||0);
    if(win&&state.mode==='daily'&&h.daily!==state.day&&!h.dailyPending?.includes(state.day)){
      (h.dailyPending ||= []).push(state.day);
      h.dailyRun={day:state.day,count:3};
      return Warband.save(h)?' · Daily reward ready':' · Could not save bounty';
    }
    Warband.save(h);
    return '';
  }
  function adventures(){
    const b=panel('Adventures · '+modes[state.mode][0]);
    const h=state.hero, stats=seasonStats(h);
    journalText(b,`Season ${season()} · ${stats.kills} / 150 kills · ${state.field.found}/3 hidden chests. Find all three and defeat the keeper to enter the vault.`);
    if(h)row(b,stats.claimed?'Season reward claimed':'Claim season reward · 10 shards + legendary relic',()=>buy(d=>{
      const s=seasonStats(d);
      if(s.claimed||s.kills<150||!Equipment.collect(d,C.relic(selectedMap,0,4)))return null;
      s.claimed=true;d.season=s;d.shards=(d.shards||0)+10;return 0;
    },adventures),stats.claimed||stats.kills<150||(h.bag?.length||0)>=Equipment.CAPACITY);
    const board=Warband.list().map(hero=>[hero.name,seasonStats(hero).records[state.mode]||0]).sort((a,b)=>b[1]-a[1]);
    journalText(b,'Local leaderboard · best scores this month');
    for(const [i,[name,score]] of board.slice(0,5).entries())journalText(b,`${i+1}. ${name} · ${score}`);
    journalText(b,'Change mode to restart at wave 1. Your gold, equipment and experience are saved.');
    for(const [id,[title,desc]] of Object.entries(modes)){
      row(b,title,()=>{
        const confirm=panel(title);
        journalText(confirm,desc+' Starting a new run ends the current battle.');
        row(confirm,'Start '+title,()=>{
          journal.close();state.mode=id;startGame();snapCamera();
        });
        row(confirm,'Cancel',adventures);
      });
    }
    row(b,'Leave run for co-op portal',()=>{
      const confirm=panel('Co-op raid');
      journalText(confirm,'Leave the current battle and join a room. At the co-op portal choose Dragon raid.');
      row(confirm,'Open co-op',()=>location.assign('online.html'));
      row(confirm,'Cancel',adventures);
    });
  }
  return {reset,refresh,hud,ultimate,charge,counter,skills,smith,adventures,track,finish};
})();
if(typeof window!=='undefined')window.Lodge=Lodge;
