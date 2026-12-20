'use strict';
// Save-safe rules used by character selection, the pause journal and solo combat.
window.Chronicle=(()=>{
  const modes={
    campaign:['Campaign','Clear ten waves to advance to the next battlefield.'],
    endless:['Endless','Survive escalating waves. Dragons return every fifth wave.'],
    rush:['Boss rush','Defeat Ash, Inferno and Ice in succession with one life.'],
    raid:['Dragon raid','Fight a fortified dragon and two waves of reinforcements.'],
    daily:['Daily dungeon','Three chambers, a rotating roster and a daily victory bounty.'],
    nightmare:['Nightmare','Ten brutal waves, one potion, stronger enemies and double kill gold.']
  };
  const classes={
    classic:['Paladin','Dawnfall','Smite nearby enemies and gain 4 seconds of immunity.','Bulwark','+2% defence per rank'],
    auric:['Warlord','Earthsplitter','Crush enemies within 12 m and restore 30% health.','Cleaver','+0.35 m melee reach per rank'],
    auricf:['Nightblade','Execution','Strike the nearest 5 enemies, doubling damage below half health.','Ambush','+4% critical chance per rank'],
    scout:['Beastmaster','Arrow storm','Hit all enemies within 25 m and chill them for 5 seconds.','Hawkeye','+8% attack speed per rank'],
    sentinel:['Archmage','Starfall','Blast enemies within 16 m and reset ability cooldown.','Conduit','−8% ability cooldown per rank']
  };
  const lands={
    highland:['Briar snare','Briarheart','thornBoar',0x95dc54,1],
    forge:['Lava vent','Furnace','fireGolem',0xff5a22,0],
    desert:['Quicksand','Sunstone','sunScorpion',0xffbc3e,2],
    stormwall:['Lightning','Tempest','tideCrab',0x5fcaff,2],
    winterfell:['Ice fracture','Glacier','iceStag',0x94ffff,1],
    castleville:['Soul drain','Nightfall','duskBat',0xc574ff,0]
  };
  const day=()=>Math.floor(Date.now()/86400000);
  const limit=mode=>({endless:Infinity,rush:3,raid:1,daily:3})[mode]??10;
  const stage=w=>1+(w-1)%10;
  function roster(mode,w,types,boss,date,normal){
    if(mode==='rush')return [['dragon','wyrm','ice'][w-1]];
    if(mode==='raid')return [boss,...types.slice(0,2)];
    if(mode==='daily'){
      const offset=(date+w)%types.length;
      return normal([2,4,5][w-1],types.slice(offset).concat(types.slice(0,offset)),boss);
    }
    return normal(stage(w),types,boss);
  }
  function budget(hero,level){
    const attrs=hero.attributes||{};
    const talents=hero.talents||{};
    const spent=values=>Object.values(values).reduce((sum,n)=>sum+n,0);
    return {attributes:Math.max(0,level-1-spent(attrs)),talents:Math.max(0,Math.floor(level/5)-spent(talents))};
  }
  function train(hero,level,key){
    const attr=['strength','agility','focus','vitality'].includes(key);
    const group=attr?'attributes':'talents';
    if(!attr&&!['class','power','ward'].includes(key))return false;
    if(!budget(hero,level)[group])return false;
    const values=hero[group]||={};
    if(!attr && values[key]>=5)return false;
    values[key]=(values[key]||0)+1;
    return true;
  }
  // Quotes and mutations share one implementation. Work on a draft until both saves succeed.
  function craft(hero,index,action,element){
    const item=hero.bag?.[index];
    if(!item)return null;
    const rank=item.upgrade||0;
    const shards=hero.shards||0;
    if(action==='salvage'&&!item.worn){
      hero.bag.splice(index,1);
      hero.shards=shards+item.tier+1+rank;
      return 0;
    }
    if(action==='temper'&&rank<15&&shards>=1){
      hero.shards=shards-1;
      item.upgrade=rank+1;
      return 50*(rank+1);
    }
    if(action==='socket'&&[0,1,2].includes(element)&&item.gem!==element&&shards>=3){
      hero.shards=shards-3;
      item.gem=element;
      return 250;
    }
    return null;
  }
  function commit(hero,wallet,change,saveHero,bank){
    const draft=JSON.parse(JSON.stringify(hero));
    const cost=change(draft);
    if(!Number.isSafeInteger(cost)||cost<0)return null;
    const next=bank.spend(wallet,cost);
    if(!next || (cost&&!bank.save(next)))return null;
    if(!saveHero(draft)){
      if(cost)bank.save(wallet);
      return null;
    }
    Object.assign(hero,draft);
    return next;
  }
  function relic(map,slot,tier=2){
    const land=lands[map];
    return {slot,tier,element:land[4],region:land[1]};
  }
  function bonuses(hero,level){
    const a=hero?.attributes||{}, t=hero?.talents||{}, rank=t.class||0;
    const worn=(hero?.bag||[]).filter(i=>i.worn);
    const gems=[0,1,2].map(n=>worn.filter(i=>i.gem===n).length);
    const set=[0,1,2].some(n=>worn.filter(i=>i.tier===4&&i.element===n).length>=3);
    const mastery=level>=30;
    return {
      hp:(a.vitality||0)*12+gems[1]*15,
      damage:(a.strength||0)*2+gems[0]*4,
      multiplier:1+(t.power||0)*.05+(set?.2:0)+(mastery?.15:0),
      defence:(t.ward||0)*.02+(hero?.loadout==='classic'?rank*.02:0),
      speed:1+Math.min(.5,(a.agility||0)*.02),
      reach:hero?.loadout==='auric'?rank*.35:0,
      crit:hero?.loadout==='auricf'?rank*.04:0,
      interval:hero?.loadout==='scout'?1-rank*.08:1,
      cooldown:Math.max(.35,1-(a.focus||0)*.02-gems[2]*.04-(hero?.loadout==='sentinel'?rank*.08:0)),
      set,mastery
    };
  }
  return {modes,classes,lands,day,limit,stage,roster,budget,train,craft,commit,relic,bonuses};
})();
