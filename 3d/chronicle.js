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
    classic:['Paladin','Dawnfall','Heavy 16 m holy AoE smite that staggers foes and grants 4s immunity.','Bulwark','+2% defence per rank'],
    auric:['Warlord','Earthsplitter','Massive 18 m quake that staggers foes and restores 30% health.','Cleaver','+0.35 m melee reach per rank'],
    auricf:['Nightblade','Execution','18 m shadow AoE slash (2× dmg below 50% HP) that exposes foes for 5s.','Ambush','+4% critical chance per rank'],
    scout:['Beastmaster','Arrow storm','Wide 26 m hail of arrows dealing heavy AoE damage and chilling foes for 6s.','Hawkeye','+8% attack speed per rank'],
    sentinel:['Archmage','Starfall','Heavy 22 m arcane AoE blast that chills foes for 4s and resets ability cooldown.','Conduit','−8% ability cooldown per rank']
  };
  const baseClassNames={classic:'Knight',auric:'Reaver',auricf:'Rogue',scout:'Archer',sentinel:'Mage'};
  const specs={
    classic:[
      {id:'paladin',name:'Paladin',role:'Holy Guardian',icon:'shield',color:'#ffd36a',hex:0xffd36a,ultName:'Dawnfall',ultDesc:'Heavy 16 m holy AoE smite that staggers foes and grants 4s immunity.',talent:['Bulwark','+2% defence per rank'],power:['Might','+5% DMG'],ward:['Aegis','+2% DEF']},
      {id:'darkknight',name:'Dark Knight',role:'Dread Reaver',icon:'skull',color:'#c94bff',hex:0xc94bff,ultName:'Soulreaver',ultDesc:'Heavy 16 m dark AoE nova that steals 35% damage as HP and exposes foes for 6s.',talent:['Soul Siphon','+3% lifesteal per rank'],power:['Dread Strike','+5% DMG'],ward:['Cursed Plate','+2% DEF']}
    ],
    auric:[
      {id:'warlord',name:'Warlord',role:'Battlefield Titan',icon:'swords',color:'#ffb347',hex:0xff9a3c,ultName:'Earthsplitter',ultDesc:'Massive 18 m quake dealing heavy AoE damage, staggering foes and restoring 30% HP.',talent:['Cleaver','+0.35 m melee reach per rank'],power:['Might','+5% DMG'],ward:['Aegis','+2% DEF']},
      {id:'berserker',name:'Berserker',role:'Unstoppable Fury',icon:'flame',color:'#ff5c38',hex:0xff5c38,ultName:'Bloodrage',ultDesc:'Heavy 18 m fiery AoE shockwave that ignites foes and grants 6s frenzy (+35% ATK SPD, +25% SPD).',talent:['Bloodlust','+7% attack speed per rank'],power:['Fury','+5% DMG'],ward:['Ironhide','+2% DEF']}
    ],
    auricf:[
      {id:'nightblade',name:'Nightblade',role:'Shadow Assassin',icon:'zap',color:'#b388ff',hex:0xb388ff,ultName:'Execution',ultDesc:'Heavy 18 m shadow AoE slash (2× dmg below 50% HP) that exposes foes for 5s.',talent:['Ambush','+4% critical chance per rank'],power:['Might','+5% DMG'],ward:['Aegis','+2% DEF']},
      {id:'venomblade',name:'Venomblade',role:'Plague Alchemist',icon:'droplet',color:'#5df28f',hex:0x5df28f,ultName:'Plague Burst',ultDesc:'Heavy 19 m venom AoE burst leaving strong poison burn (5s) and slowing foes for 5s.',talent:['Venom Edge','+4 poison burn DMG per rank'],power:['Lethality','+5% DMG'],ward:['Evasion','+2% DEF']}
    ],
    scout:[
      {id:'beastmaster',name:'Beastmaster',role:'Frost Hunter',icon:'star',color:'#7dd3fc',hex:0x7dd3fc,ultName:'Arrow storm',ultDesc:'Wide 26 m hail of arrows dealing heavy AoE damage and chilling all foes for 6s.',talent:['Hawkeye','+8% attack speed per rank'],power:['Might','+5% DMG'],ward:['Aegis','+2% DEF']},
      {id:'sharpshooter',name:'Sharpshooter',role:'Deadeye Marksman',icon:'crosshair',color:'#ffe066',hex:0xffe066,ultName:'Piercing Volley',ultDesc:'Heavy 28 m piercing AoE barrage that staggers and exposes every foe hit for 5s.',talent:['Deadeye','+5% crit & +0.6 m range per rank'],power:['Precision','+5% DMG'],ward:['Camouflage','+2% DEF']}
    ],
    sentinel:[
      {id:'archmage',name:'Archmage',role:'Arcane Savant',icon:'book-open',color:'#7ef2c6',hex:0x7ef2c6,ultName:'Starfall',ultDesc:'Heavy 22 m arcane AoE blast that chills foes for 4s and resets ability cooldown.',talent:['Conduit','−8% ability cooldown per rank'],power:['Might','+5% DMG'],ward:['Aegis','+2% DEF']},
      {id:'pyromancer',name:'Pyromancer',role:'Flame Weaver',icon:'flame',color:'#ff7b3a',hex:0xff7b3a,ultName:'Meteor Storm',ultDesc:'Massive 22 m meteor AoE barrage for 1.6× damage leaving heavy burn for 4s.',talent:['Wildfire','+5% DMG & +3 burn per rank'],power:['Ignite','+5% DMG'],ward:['Cinder Ward','+2% DEF']}
    ]
  };
  const classSpecs=loadout=>specs[loadout]||specs.classic;
  function specOf(heroOrLoadout,specId){
    const loadout=typeof heroOrLoadout==='string'?heroOrLoadout:heroOrLoadout?.loadout;
    const list=classSpecs(loadout);
    const wanted=specId||(typeof heroOrLoadout==='object'?heroOrLoadout?.spec:null);
    return list.find(s=>s.id===wanted)||list[0];
  }
  function specPrice(hero,id,level){
    const paths=classSpecs(hero.loadout);
    if(!paths.some(p=>p.id===id))return null;
    if(hero.spec===id)return 0;
    return level>=10?(paths.some(p=>p.id===hero.spec)?10000:1000):null;
  }
  function hasUltimate(hero,level){
    return !!hero&&level>=10&&classSpecs(hero.loadout).some(p=>p.id===hero.spec);
  }
  function setSpec(hero,specId){
    if(!hero)return false;
    const list=classSpecs(hero.loadout);
    const target=list.find(s=>s.id===specId);
    if(!target)return false;
    if(!list.some(p=>p.id===hero.spec)){
      hero.spec=target.id;
      return true;
    }
    const current=specOf(hero);
    if(current.id===target.id)return false;
    hero.specTalents||={};
    hero.specTalents[current.id]={...(hero.talents||{})};
    hero.talents={...(hero.specTalents[target.id]||{})};
    hero.spec=target.id;
    return true;
  }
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
  function roster(mode,w,types,boss,date,normal,miniboss=null){
    if(mode==='rush')return [['dragon','wyrm','ice'][w-1]];
    if(mode==='raid')return [boss,...types.slice(0,2),...types.slice(0,2)];
    if(mode==='daily'){
      const offset=(date+w)%types.length;
      return normal([2,4,5][w-1],types.slice(offset).concat(types.slice(0,offset)),boss,miniboss);
    }
    return normal(stage(w),types,boss,miniboss);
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
    if(key==='class'&&!classSpecs(hero.loadout).some(p=>p.id===hero.spec))return false;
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
    const spec=specOf(hero), specId=spec.id;
    const worn=(hero?.bag||[]).filter(i=>i.worn);
    const gems=[0,1,2].map(n=>worn.filter(i=>i.gem===n).length);
    const set=[0,1,2].some(n=>worn.filter(i=>i.tier===4&&i.element===n).length>=3);
    const mastery=level>=30;
    return {
      hp:(a.vitality||0)*12+gems[1]*15,
      damage:(a.strength||0)*2+gems[0]*4,
      multiplier:1+(t.power||0)*.05+(set?.2:0)+(mastery?.15:0)+(specId==='pyromancer'?rank*.05:0),
      defence:(t.ward||0)*.02+(specId==='paladin'?rank*.02:0),
      speed:1+Math.min(.5,(a.agility||0)*.02),
      reach:specId==='warlord'?rank*.35:specId==='sharpshooter'?rank*.6:0,
      crit:specId==='nightblade'?rank*.04:specId==='sharpshooter'?rank*.05:0,
      interval:specId==='beastmaster'?1-rank*.08:specId==='berserker'?1-rank*.07:1,
      cooldown:Math.max(.35,1-(a.focus||0)*.02-gems[2]*.04-(specId==='archmage'?rank*.08:0)),
      lifesteal:specId==='darkknight'?rank*.03:0,
      burn:specId==='venomblade'?rank*4:specId==='pyromancer'?rank*3:0,
      specId,
      set,mastery
    };
  }
  return {modes,classes,baseClassNames,specs,classSpecs,specOf,specPrice,hasUltimate,setSpec,lands,day,limit,stage,roster,budget,train,craft,commit,relic,bonuses};
})();
