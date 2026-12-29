const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
function load() {
  const storage = new Map();
  const ctx=vm.createContext({window:{},localStorage:{
    getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)
  }});
  for(const file of ['progression','warband','equipment'])
    vm.runInContext(fs.readFileSync(require.resolve('../3d/'+file+'.js'),'utf8'),ctx);
  return ctx.window;
}
test('rename charges the quoted price once per hero and keeps XP',()=>{
  const {Warband:w,GameProgress:g}=load();
  const hero={id:'a',loadout:'classic',name:'Ari',xp:109};
  w.save(hero);w.save({...hero,id:'b'});w.select('a');
  g.save({coins:30000});
  assert.equal(w.rename('a',' Ari ',10000),null);
  assert.equal(w.rename('a','\u200b',10000),null);
  assert.equal(w.rename('a','Eli',10000).xp,109);
  assert.equal(w.rename('a','Free',10000),null);
  assert.equal(g.read().coins,20000);
  assert.equal(w.renamePrice(w.list().find(h=>h.id==='b')),10000);
  assert.equal(w.rename('a','Kai',20000).name,'Kai');
  assert.equal(g.read().coins,0);
  assert.equal(w.rename('a','Extra',30000),null);
  assert.equal(w.renamePrice(w.list()[0]),30000);
});
test('campaign balances and equipment stay with their selected hero',()=>{
  const {Warband:w,GameProgress:g}=load();
  w.save({id:'a',loadout:'classic',name:'A',shards:12,bag:[{slot:1}]});
  w.select('a');g.save({coins:5000});
  w.save({id:'b',loadout:'scout',name:'B',shards:0,bag:[]});
  w.select('b');
  assert.equal(g.read().coins,0);
  assert.equal(g.isUnlocked(g.read(),'forge'),false);
  g.save(g.addCoins(g.read(),3000));
  assert.equal(g.isUnlocked(g.read(),'forge'),true);
  w.select('a');
  assert.equal(g.read().coins,5000);
  assert.equal(w.selected().shards,12);
  assert.equal(w.selected().bag.length,1);
});
test('names do not identify slots; XP and custom style survive other hero deletion',()=>{
  const {Warband:w}=load();
  const hero={id:'1',loadout:'classic',name:'Mira',xp:52,look:{style:3,hair:-1}};
  w.save(hero);w.save({...hero,id:'2',xp:0});w.remove('2');
  const [saved]=w.list();
  assert.equal(saved.look.style,3);
  assert.equal(saved.look.hair,0);
  assert.equal(w.rank(saved.xp).level,2);
  assert.equal(w.rank(saved.xp).xp,12);
  assert.equal(w.rank(109).level,3);
});
test('selection tracks the exact saved hero across edits and deletion',()=>{
  const {Warband:w}=load();
  w.save({id:'one',name:'Mira',loadout:'classic',map:'highland'});
  w.save({id:'two',name:'Mira',loadout:'classic',map:'forge'});
  assert.equal(w.select('one'),true);
  assert.equal(w.selected().id,'one');
  w.save({...w.selected(),map:'desert',look:{style:2}});
  assert.equal(w.selected().map,'desert');
  assert.equal(w.selected().look.style,2);
  assert.equal(w.select('missing'),false);
  assert.equal(w.selected().id,'one');
  w.remove('one');
  assert.equal(w.selected().id,'two');
});
test('automatic gear, swaps, capacity and guaranteed dragon rarity',()=>{
  const {Equipment:g}=load();
  const hero={};
  for(let i=0;i<g.CAPACITY;i++){
    const rolls=[.99,.30,.99];
    assert.ok(g.collect(hero,g.roll(i>0,()=>rolls.shift())));
  }
  assert.equal(g.collect(hero,g.roll()),false);
  assert.equal(g.equipped(hero,2).tier,0);
  g.equip(hero,hero.bag[1]);
  assert.equal(g.equipped(hero,2).tier,2);
  assert.equal(hero.bag.filter(i=>i.worn).length,1);
  assert.equal(g.unequip(hero,hero.bag[1]),true);
  assert.equal(g.equipped(hero,2),undefined);
  assert.equal(hero.bag.filter(i=>i.worn).length,0);
  assert.equal(g.unequip(hero,hero.bag[1]),false);
});
test('all eight gear slots drop and only equipped gear modifies combat',()=>{
  const {Equipment:g,Warband:w}=load();
  const hero={id:'h',name:'Sable',loadout:'classic'};
  for(let slot=0;slot<8;slot++){
    const rolls=[.01,(slot+.5)/8,.5];
    const item=g.roll(false,()=>rolls.shift());
    assert.equal(item.slot,slot);
    g.collect(hero,item);
  }
  w.save(hero);
  const [saved]=w.list();
  assert.deepEqual([3,4,5,6,7].map(i=>g.factor(saved,i)),[.8,1.1,.85,.9,.85]);
  g.collect(saved,{slot:4,tier:0,element:2});
  assert.equal(g.factor(saved,4),1.1);
  g.equip(saved,saved.bag.at(-1));
  assert.equal(g.factor(saved,4),1.02);
  assert.equal(g.resonance(saved),3);
});
test('dragon trophies keep their bonus through save and reload; quests remain regular rare drops',()=>{
  const {Equipment:g,Warband:w}=load();
  const hero={id:'h',name:'Mira',loadout:'classic'};
  const quest=g.roll(true,()=>.99);
  assert.equal(g.trophy(quest),'');
  for(const dragon of ['dragon','wyrm','ice'])g.collect(hero,g.roll(dragon,()=>.99));
  w.save(hero);
  const [saved]=w.list();
  assert.equal(new Set(saved.bag.map(g.title)).size,3);
  for(const item of saved.bag)assert.equal(g.power(item),g.power(quest)+1);
});
test('enemy loot is limited to elites and dragons with the exact tier chances',()=>{
  const {Equipment:g}=load();
  for(let i=0;i<1000;i++){
    assert.deepEqual(g.enemyDrop('goblin',()=>i/1000),null);
  }
  const elite=[.0089,.0149,.0179].map(r=>g.enemyDrop('elite',()=>r));
  assert.deepEqual(elite.map(i=>i?.tier),[0,2,3]);
  assert.equal(g.enemyDrop('elite',()=>.018),null);
  assert.equal(g.enemyDrop('dragon',()=>.019).tier,3);
  assert.equal(g.enemyDrop('dragon',()=>.02).tier,4);
  assert.equal(g.enemyDrop('dragon',()=>.022),null);
  assert.equal(g.trophy(g.enemyDrop('dragon',()=>0)),'Ashwing');
  assert.equal(g.trophy(g.enemyDrop('ice',()=>0)),'Rimefang');
  assert.equal(g.enemyDrop('ice',()=>.001).source,'ice');
});
test('combatDrop guarantees dragon trophies, raises elite drops, and enforces pity',()=>{
  const {Equipment:g}=load();
  const hero={};
  assert.equal(g.combatDrop('elite',hero,()=>0,2),null);
  const ash=g.combatDrop('dragon',hero,()=>.99);
  assert.equal(ash.source,'dragon');
  assert.ok(ash.tier>=2);
  assert.equal(g.combatDrop('wyrm',hero,()=>.18).tier,4);
  assert.equal(g.combatDrop('ice',hero,()=>.5).tier,3);
  assert.equal(hero.lootPity,0);
  hero.lootPity=0;
  for(let i=0;i<35;i++)assert.equal(g.combatDrop('goblin',hero,()=>.99),null);
  assert.equal(hero.lootPity,35);
  const pityDrop=g.combatDrop('goblin',hero,()=>.99);
  assert.ok(pityDrop&&pityDrop.tier>=0);
  assert.equal(hero.lootPity,0);
  assert.ok(g.combatDrop('elite',hero,()=>.09));
  assert.equal(g.combatDrop('elite',hero,()=>.10),null);
});
