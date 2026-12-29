'use strict';
window.Equipment = (() => {
  const CAPACITY = 100;
  const tiers = ['Common','Uncommon','Rare','Epic','Legendary','Mythic'];
  const salvageQuote=item=>{
    const slot=String(slots[item?.slot]||'').toLowerCase();
    const type=['helm','armour','gloves','weapon'].includes(slot)?slot:'other';
    if(item?.tier===5)return {shards:35,cost:5000};
    if(item?.tier===4)return {shards:15,cost:2000};
    if(item?.tier===3)return {shards:['helm','armour','gloves','weapon'].includes(type)?3:2,cost:0};
    return {shards:['helm','armour','weapon'].includes(type)?2:1,cost:0};
  };
  const hues = ['#ffffff','#228b22','#1e66ff','#7b2cbf','#ffd040','#dc143c'];
  // Strict armor restrictions per hero class
  const ARMOR_CLASS = {
    classic: 'Plate',
    auric: 'Leather',
    auricf: 'Leather',
    scout: 'Cloth',
    sentinel: 'Cloth',
  };
  const ARMOR_SLOTS = [1, 3, 4, 6, 7]; // Armour, Helm, Boots, Gloves, Cloak
  // Strict weapon restrictions per hero class & specialization
  const WEAPON_RULES = {
    classic: {
      default: ['1H Sword & Shield'],
      paladin: ['1H Sword & Shield'],
      darkknight: ['Broadsword'],
    },
    auric: {
      default: ['1H Weapon', '2H Weapon', 'Dual 1H Weapons'],
      warlord: ['1H Weapon', '2H Weapon', 'Dual 1H Weapons'],
      berserker: ['Dual 2H Weapons'],
    },
    auricf: {
      default: ['Daggers'],
      assassin: ['Daggers'],
      nightblade: ['Daggers', '1H Weapon'],
    },
    scout: {
      default: ['Crossbow'],
      beastmaster: ['Crossbow'],
      sharpshooter: ['Shortbow', 'Longbow'],
    },
    sentinel: {
      default: ['Wand', 'Staff'],
      archmage: ['Wand', 'Staff'],
      pyromancer: ['Wand', 'Staff'],
      frostmage: ['Wand', 'Staff'],
    },
  };
  const armorClassFor = hero => ARMOR_CLASS[hero?.loadout] || 'Plate';
  function allowedWeaponsFor(hero) {
    const cls = WEAPON_RULES[hero?.loadout] || WEAPON_RULES.classic;
    const spec = String(hero?.spec || '').toLowerCase();
    return cls[spec] || cls.default;
  }
  function stampLootRules(item, hero, random = Math.random) {
    if (!item || !hero) return item;
    if (ARMOR_SLOTS.includes(item.slot)) item.armorClass = armorClassFor(hero);
    if (item.slot === 0 && !item.weaponType) {
      const pool = allowedWeaponsFor(hero);
      item.weaponType = pool[Math.floor(random() * pool.length) % pool.length];
    }
    return item;
  }
  function canEquip(hero, item) {
    if (!hero || !item) return false;
    if (item.armorClass && ARMOR_SLOTS.includes(item.slot) && item.armorClass !== armorClassFor(hero)) return false;
    if (item.weaponType && item.slot === 0 && !allowedWeaponsFor(hero).includes(item.weaponType)) return false;
    return true;
  }
  const elements = ['Ember','Frost','Storm'];
  const sparks = ['#ff6228','#52dcff','#c078ff'];
  // The first three slot IDs are part of the saved game format.
  const slots = ['Weapon','Armour','Ring','Helm','Boots','Amulet','Gloves','Cloak'];
  const attributes = ['Damage','Defence','Critical chance','Guard cooldown','Move speed','Ability cooldown','Attack interval','Dash cooldown'];
  const values = [3,2,2,4,2,3,2,3];
  const cooldown = [3,5,6,7];
  const weapons = {classic:'Sword',auric:'Greataxe',auricf:'Twin knives',scout:'Crossbow',sentinel:'Staff'};
  const trophies = {dragon:'Ashwing',wyrm:'Inferno',ice:'Rimefang',arcane:'Runewing',ash:'Ashwing',sandKing:'Dunecrown',storm:'Stormcall',black:'Nightfall'};
  const trophy = item => Object.hasOwn(trophies,item.source) ? trophies[item.source] : '';
  const power = item => item ? (item.tier+1)*values[item.slot]+Number(!!trophy(item))+(item.upgrade||0) : 0;
  const equipped = (hero,slot) => hero?.bag?.find(i=>i.slot===slot && i.worn);
  const bonus = (hero,slot) => power(equipped(hero,slot));
  const factor = (hero,slot) => 1 + (cooldown.includes(slot) ? -1 : 1)*bonus(hero,slot)/100;
  // Matching armour and ring reinforce the equipped weapon's enchantment.
  function resonance(hero) {
    const weapon=equipped(hero,0);
    if(!weapon)return 0;
    return 1+Number(equipped(hero,1)?.element===weapon.element)
      +Number(equipped(hero,2)?.element===weapon.element);
  }
  const procPercent=hero=>[0,18,24,32][resonance(hero)];
  const describe = item => attributes[item.slot] + (cooldown.includes(item.slot)?' −':' +') + power(item)+(item.slot?'%':'');
  const kind = (hero,item) => item.slot
    ? ((item.armorClass ? item.armorClass + ' ' : '') + slots[item.slot])
    : (item.weaponType || weapons[hero.loadout] || 'Sword');
  const name = (hero,item) => `${tiers[item.tier]} ${elements[item.element]} ${kind(hero,item)}`+
    (item.upgrade?' +'+item.upgrade:'')+(item.gem!=null?' · '+elements[item.gem]+' gem':'');
  const titles = ['Oath','Ward','Signet','Crown','Stride','Heart','Grasp','Mantle'];
  const title = item => item.region ? `${item.region} ${titles[item.slot]}` : trophy(item) ? `${trophy(item)} ${titles[item.slot]}` :
    ['Cinder','Glacier','Tempest'][item.element] + titles[item.slot].toLowerCase();
  function hashSeed(str){
    let h=2166136261; const s=String(str||''); for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return h>>>0;
  }
  function seededRand(seed){ let x=seed||1; return ()=>{ x^=x<<13; x^=x>>>17; x^=x<<5; return ((x>>>0)%10000)/10000; }; }
  function pick(arr,rand){ return arr[Math.floor(rand()*arr.length) % arr.length]; }
  function pickMany(arr,n,rand){ const pool=arr.slice(); const out=[]; while(out.length<n && pool.length){ out.push(pool.splice(Math.floor(rand()*pool.length)%pool.length,1)[0]); } return out; }

  const MINOR_BY_SLOT = {
    2: [ // Signet / Ring
      '+3% Crit Chance',
      '+3% Cooldown Recovery',
      '+5% Gold Find',
      '+2% Attack Speed'
    ],
    5: [ // Amulet
      '+25 Max HP',
      '+3% Damage Reduction',
      '+5% Pickup Radius',
      '+3% Potion Effect'
    ],
    4: [ // Boots
      '+3% Move Speed',
      '+3% Dodge Chance',
      '+4% Dash Recovery',
      '+2% Damage Avoidance'
    ]
  };
  const WEAPON_MINOR = [
    '+2% Crit Chance',
    '+3% Attack Speed',
    '+2% Move Speed',
    '+15 Max HP',
    '+3% Gold Find'
  ];
  const WEAPON_MAJOR_BONUS = [
    'Lifesteal: Heal 2% on Hit',
    'Burning Edge: +8% Fire Damage',
    'Freezing Touch: +8% Frost Damage',
    'Storm Surge: +8% Lightning Damage',
    'Sunder: +10% Damage vs Elites',
    'Executioner: +12% Damage to Low HP Enemies'
  ];
  const WEAPON_MAJOR_STAT = [
    '+8 Damage',
    '+6% Crit Chance',
    '+5% Attack Speed',
    '+40 Max HP',
    '+4% Move Speed'
  ];

  function ensureAffixes(item){
    if(!item || item.affixes) return item;
    const slot = item.slot;
    const tier = item.tier ?? 0;
    const seed = hashSeed([slot,tier,item.element,item.source||'',item.upgrade||0,item.region||'',item.name||''].join('|'));
    const rand = seededRand(seed);
    const affixes = [];
    // Signets, Amulet and Boots: unique minor bonuses from blue and up
    if([2,4,5].includes(slot) && tier >= 2){
      const pool = MINOR_BY_SLOT[slot] || WEAPON_MINOR;
      affixes.push({type:'minor', text: pick(pool, rand)});
    }
    // Weapons: green 1 minor; blue 1 major bonus; purple 1 major stat + 1 major bonus; legendary 3 major stat + 2 major bonus
    if(slot === 0){
      if(tier === 1){
        affixes.push({type:'minor', text: pick(WEAPON_MINOR, rand)});
      } else if(tier === 2){
        affixes.push({type:'majorBonus', text: pick(WEAPON_MAJOR_BONUS, rand)});
      } else if(tier === 3){
        affixes.push({type:'majorStat', text: pick(WEAPON_MAJOR_STAT, rand)});
        affixes.push({type:'majorBonus', text: pick(WEAPON_MAJOR_BONUS, rand)});
      } else if(tier === 4){
        pickMany(WEAPON_MAJOR_STAT, 3, rand).forEach(t=>affixes.push({type:'majorStat', text:t}));
        pickMany(WEAPON_MAJOR_BONUS, 2, rand).forEach(t=>affixes.push({type:'majorBonus', text:t}));
      } else if(tier >= 5){
        pickMany(WEAPON_MAJOR_STAT, 4, rand).forEach(t=>affixes.push({type:'majorStat', text:t}));
        pickMany(WEAPON_MAJOR_BONUS, 3, rand).forEach(t=>affixes.push({type:'majorBonus', text:t}));
      }
    }
    item.affixes = affixes;
    return item;
  }
  function bonusLines(item){
    ensureAffixes(item);
    return (item?.affixes||[]).map(a=>a.text);
  }

  function roll(boss,random=Math.random) {
    const r=random();
    const tier = r<.015 ? 4 : r<.085 ? 3 : r<.28 ? 2 : r<.62 ? 1 : 0;
    const item={slot:Math.floor(random()*slots.length),tier:boss ? Math.max(2,tier) : tier,element:Math.floor(random()*3)};
    if(Object.hasOwn(trophies,boss))item.source=boss;
    return ensureAffixes(item);
  }
  // Enemy drops are much rarer than quest and chest rewards. One roll chooses
  // both whether a piece drops and its rarity; sources never overlap.
  function enemyDrop(source,random=Math.random) {
    const r=random();
    const dragon=Object.hasOwn(trophies,source);
    const tier = dragon ? (r<.02 ? 3 : r<.022 ? 4 : -1)
      : source==='elite' ? (r<.009 ? 0 : r<.015 ? 2 : r<.018 ? 3 : -1) : -1;
    if(tier<0)return null;
    const item={slot:Math.floor(random()*slots.length),tier,element:Math.floor(random()*3)};
    if(dragon)item.source=source;
    return ensureAffixes(item);
  }
  // Balanced combat loot: dragons guarantee 1 trophy drop, elites & normal foes
  // have tighter odds, and a per-wave cap (2 drops) prevents bag flooding.
  const MAX_DROPS_PER_WAVE = 2;
  function combatDrop(source,hero,random=Math.random,waveDrops=0) {
    const dragon=Object.hasOwn(trophies,source);
    const r=random();
    if(dragon){
      const tier=['dragon','arcane','sandKing'].includes(source)
        ?(r<.008?5:r<.058?4:r<.38?3:2)
        :(r<.025?5:r<.185?4:r<.70?3:2);
      if(hero)hero.lootPity=0;
      const item=stampLootRules({slot:Math.floor(random()*slots.length),tier,element:Math.floor(random()*3),source},hero,random);
      return ensureAffixes(item);
    }
    if(waveDrops>=MAX_DROPS_PER_WAVE)return null;
    const pity=hero&&Number.isInteger(hero.lootPity)?hero.lootPity:0;
    const isElite=source==='elite';
    const chance=isElite?.10:(pity>=35?1:pity>=22?.006+(pity-21)*.015:.006);
    if(random()>=chance){
      if(hero)hero.lootPity=pity+1;
      return null;
    }
    const tier=isElite
      ?(r<.004?5:r<.019?4:r<.079?3:r<.299?2:r<.649?1:0)
      :(pity>=35?(r<.10?2:r<.45?1:0):(r<.05?2:r<.28?1:0));
    if(hero)hero.lootPity=0;
    const item=stampLootRules({slot:Math.floor(random()*slots.length),tier,element:Math.floor(random()*3)},hero,random);
    return ensureAffixes(item);
  }
  function collect(hero,item) {
    const bag = hero.bag ||= [];
    if (bag.length >= CAPACITY) return false;
    const copy = stampLootRules({...item,worn:!equipped(hero,item.slot) && canEquip(hero,item)},hero);
    ensureAffixes(copy);
    bag.push(copy);
    return true;
  }
  function equip(hero,item) {
    if (!hero.bag.includes(item) || !canEquip(hero,item)) return false;
    const old=equipped(hero,item.slot);
    if(old)old.worn=false;
    item.worn=true;
    return true;
  }
  function unequip(hero,item) {
    if (!hero?.bag?.includes(item) || !item.worn) return false;
    item.worn=false;
    return true;
  }
  function paint(root,hero) {
    window.KnightGear?.release(root);
    const weapon=equipped(hero,0), armor=equipped(hero,1), helm=equipped(hero,3), cloak=equipped(hero,7);
    root.traverse(o=>{
      if(!o.isMesh)return;
      if(/_(Helmet|Hat)$/i.test(o.name))o.visible=hero?.showHelmet===true&&!!helm&&!hero?.look?.style;
      if(/_Cape$/i.test(o.name))o.visible=!!cloak;
      if(o.userData.dkOutline)o.userData.dkOutline.visible=o.visible;
      const materials=Array.isArray(o.material)?o.material:[o.material];
      if(!materials.some(m=>m?.emissive))return;
      const blade=/Sword|Axe|Crossbow|Knife|Staff|Dagger/i.test(o.name);
      const cape=/_Cape$/i.test(o.name), head=/_Helmet$/i.test(o.name);
      if(!blade&&!/_Arm|_Body|_Cape|_Leg|_Helmet/.test(o.name))return;
      const item=blade?weapon:cape?cloak:head?helm:armor;
      const finish=[null,'#ffc445','#58ecff','#c375ff'][hero?.finish];
      for(const material of materials){
        if(!material?.emissive)continue;
        material.emissive.set(finish||sparks[item?.element]||'#000000').convertSRGBToLinear();
        material.emissiveIntensity=(blade?.24:cape?.13:.07)*(1+(item?.tier||0)*.42+(item?.upgrade||0)*.045+(finish?1:0));
      }
    });
    window.KnightGear?.paint(root,hero);
  }
  return { tiers,hues,elements,sparks,slots,ARMOR_CLASS,WEAPON_RULES,MAX_DROPS_PER_WAVE,armorClassFor,allowedWeaponsFor,canEquip,stampLootRules,power,equipped,bonus,factor,describe,kind,title,name,trophy,roll,enemyDrop,combatDrop,collect,equip,unequip,paint,resonance,procPercent,salvageQuote,ensureAffixes,bonusLines,CAPACITY };
})();
