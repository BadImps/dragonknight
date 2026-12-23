'use strict';
const Lodge=(()=>{
  const C=Chronicle;
  const path=()=>C.classes[state.hero?.loadout||getLoadout().id]||C.classes.classic;
  const say=(text,color='#ffda85')=>addFloater(player.x,3,player.z,text,color,17);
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
    const btn=$('ultimate');
    btn.hidden=state.town || state.screen!=='play' || !!interior.active || !!state.intro;
    if(btn.hidden)return;
    btn.disabled=state.charge<100;
    const label=btn.disabled?'Ult '+Math.floor(state.charge)+'%':path()[1];
    if(btn.textContent!==label)btn.textContent=label;
    btn.title=(player.level<5?'Starter ':'')+path()[2]+' (U)';
  }
  function charge(points){
    const mult=window.Boons&&state.runBoons?Boons.summary(state.runBoons).chargeMult:1;
    state.charge=Math.min(100,state.charge+points*mult);
  }
  function ultimate(){
    if(state.town||state.charge<100||state.screen!=='play'||interior.active||state.intro)return;
    const id=getLoadout().id;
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
    const ultScale=state.build?.mastery?6:player.level>=5?4:2.5;
    const power=(currentStats().attackDamage+5*(player.level-1))*ultScale;
    for(const e of targets){
      if(id==='scout')e.chilled=5;
      const mult=id==='auricf'&&e.hp<.5*e.maxHp?2:id==='auric'?1.3:1;
      damageEnemy(e,power*mult,angleTo(player.x,player.z,e.x,e.z),2);
      burst(e.x,2,e.z,0xffc067,8,5);
    }
    state.charge=0;
    state.hitstop=Math.max(state.hitstop||0,.045);
    say(path()[1]+'!');AudioSys.levelUp();shake(.38);hud();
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
    const h=state.hero, data=path(), level=player.level;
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
    journalText(b,`Wear 3 legendary items of one element: +20% damage · ${state.build.set?'Active':'Inactive'}`);
    row(b,'Retrain all points · 250 gold',()=>buy(d=>{d.attributes={};d.talents={};return 250;},skills),state.gold<250||(!h.attributes&&!h.talents));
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
