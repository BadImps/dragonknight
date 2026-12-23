'use strict';
window.Equipment = (() => {
  const CAPACITY = 100;
  const tiers = ['Common','Uncommon','Rare','Epic','Legendary'];
  const salvageQuote=item=>{
    const slot=String(slots[item?.slot]||'').toLowerCase();
    const type=['helm','armour','gloves','weapon'].includes(slot)?slot:'other';
    if(item?.tier===4)return {shards:15,cost:2000};
    if(item?.tier===3)return {shards:['helm','armour','gloves','weapon'].includes(type)?3:2,cost:0};
    return {shards:['helm','armour','weapon'].includes(type)?2:1,cost:0};
  };
  const hues = ['#d3d3d3','#7de6ab','#72caff','#ce9cff','#ffbd58'];
  const elements = ['Ember','Frost','Storm'];
  const sparks = ['#ff6228','#52dcff','#c078ff'];
  // The first three slot IDs are part of the saved game format.
  const slots = ['Weapon','Armour','Ring','Helm','Boots','Amulet','Gloves','Cloak'];
  const attributes = ['Damage','Defence','Critical chance','Guard cooldown','Move speed','Ability cooldown','Attack interval','Dash cooldown'];
  const values = [3,2,2,4,2,3,2,3];
  const cooldown = [3,5,6,7];
  const weapons = {classic:'Sword',auric:'Greataxe',auricf:'Twin knives',scout:'Crossbow',sentinel:'Staff'};
  const trophies = {dragon:'Ashwing',wyrm:'Inferno',ice:'Rimefang'};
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
  const kind = (hero,item) => item.slot ? slots[item.slot] : weapons[hero.loadout] || 'Sword';
  const name = (hero,item) => `${tiers[item.tier]} ${elements[item.element]} ${kind(hero,item)}`+
    (item.upgrade?' +'+item.upgrade:'')+(item.gem!=null?' · '+elements[item.gem]+' gem':'');
  const titles = ['Oath','Ward','Signet','Crown','Stride','Heart','Grasp','Mantle'];
  const title = item => item.region ? `${item.region} ${titles[item.slot]}` : trophy(item) ? `${trophy(item)} ${titles[item.slot]}` :
    ['Cinder','Glacier','Tempest'][item.element] + titles[item.slot].toLowerCase();
  function roll(boss,random=Math.random) {
    const r=random();
    const tier = r<.015 ? 4 : r<.085 ? 3 : r<.28 ? 2 : r<.62 ? 1 : 0;
    const item={slot:Math.floor(random()*slots.length),tier:boss ? Math.max(2,tier) : tier,element:Math.floor(random()*3)};
    if(Object.hasOwn(trophies,boss))item.source=boss;
    return item;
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
    return item;
  }
  // Rewarding combat loot with guaranteed dragon trophies, boosted elite odds,
  // and a pity counter so dry streaks never last an entire run.
  function combatDrop(source,hero,random=Math.random) {
    const dragon=Object.hasOwn(trophies,source);
    const r=random();
    if(dragon){
      const tier=source==='dragon'?(r<.07?4:r<.45?3:2):(r<.25?4:3);
      if(hero)hero.lootPity=0;
      return {slot:Math.floor(random()*slots.length),tier,element:Math.floor(random()*3),source};
    }
    const pity=hero&&Number.isInteger(hero.lootPity)?hero.lootPity:0;
    const isElite=source==='elite';
    const chance=isElite?.20:(pity>=18?1:pity>=10?.015+(pity-9)*.03:.015);
    if(random()>=chance){
      if(hero)hero.lootPity=pity+1;
      return null;
    }
    const tier=isElite
      ?(r<.10?3:r<.35?2:r<.70?1:0)
      :(pity>=18?(r<.15?2:r<.55?1:0):(r<.08?2:r<.35?1:0));
    if(hero)hero.lootPity=0;
    return {slot:Math.floor(random()*slots.length),tier,element:Math.floor(random()*3)};
  }
  function collect(hero,item) {
    const bag = hero.bag ||= [];
    if (bag.length >= CAPACITY) return false;
    bag.push({...item,worn:!equipped(hero,item.slot)});
    return true;
  }
  function equip(hero,item) {
    if (!hero.bag.includes(item)) return;
    const old=equipped(hero,item.slot);
    if(old)old.worn=false;
    item.worn=true;
  }
  function unequip(hero,item) {
    if (!hero?.bag?.includes(item) || !item.worn) return false;
    item.worn=false;
    return true;
  }
  function paint(root,hero) {
    const weapon=equipped(hero,0), armor=equipped(hero,1), helm=equipped(hero,3), cloak=equipped(hero,7);
    root.traverse(o=>{
      if(!o.isMesh)return;
      if(/_Helmet$/i.test(o.name))o.visible=!!helm&&!hero?.look?.style;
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
  }
  return { tiers,hues,elements,sparks,slots,power,equipped,bonus,factor,describe,kind,title,name,trophy,roll,enemyDrop,combatDrop,collect,equip,unequip,paint,resonance,procPercent,salvageQuote,CAPACITY };
})();
