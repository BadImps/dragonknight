'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const window={};
for(const file of ['chronicle','equipment','progression']){
  vm.runInNewContext(fs.readFileSync(require.resolve(`../3d/${file}.js`),'utf8'),{window});
}
const {Chronicle:C,Equipment:gear,GameProgress:bank}=window;

test('each path unlocks at 10 and retains its own build',()=>{
  for(const loadout of Object.keys(C.specs)){
    const hero={loadout};
    const [a,b]=C.classSpecs(loadout);
    assert.equal(C.specPrice(hero,a.id,9),null);
    assert.equal(C.train(hero,5,'class'),false);
    assert.ok(C.train(hero,5,'power'));
    assert.equal(C.specPrice(hero,a.id,10),1000);
    assert.ok(C.setSpec(hero,a.id));
    assert.equal(C.hasUltimate(hero,9),false);
    assert.equal(C.hasUltimate(hero,10),true);
    assert.equal(C.hasUltimate({...hero,spec:undefined},30),false);
    assert.equal(hero.talents.power,1);
    assert.equal(C.specPrice(hero,b.id,10),10000);
    assert.ok(C.setSpec(hero,b.id));
    assert.equal(hero.talents.power,undefined);
    assert.equal(C.specPrice(hero,a.id,10),10000);
    assert.ok(C.setSpec(hero,a.id));
    assert.equal(hero.talents.power,1);
  }
});

test('existing heroes can spend earned points, never borrow future ranks',()=>{
  const hero={loadout:'auric',spec:C.classSpecs('auric')[0].id};
  assert.equal(C.train(hero,1,'strength'),false);
  assert.equal(C.train(hero,4,'class'),false);
  assert.ok(C.train(hero,5,'class'));
  assert.equal(C.train(hero,5,'ward'),false);
  assert.equal(C.bonuses(hero,5).reach,.35);
  for(let i=0;i<4;i++)assert.ok(C.train(hero,5,'vitality'));
  assert.equal(C.train(hero,5,'agility'),false);
  assert.equal(C.bonuses(hero,5).hp,48);
  assert.equal(C.bonuses(hero,29).mastery,false);
  assert.equal(C.bonuses(hero,30).mastery,true);
});

test('failed purchases leave gear, materials and lifetime earnings intact',()=>{
  const hero={shards:2,bag:[{slot:0,tier:1,worn:true}]};
  const wallet=bank.addCoins(null,100);
  let saved=wallet;
  const store={...bank,save:w=>{saved=w;return true;}};
  const upgrade=h=>C.craft(h,0,'temper');
  assert.equal(C.commit(hero,wallet,upgrade,()=>false,store),null);
  assert.equal(saved.coins,100);
  assert.equal(hero.shards,2);
  const paid=C.commit(hero,wallet,upgrade,()=>true,store);
  assert.equal(paid.coins,50);
  assert.equal(paid.earned,100);
  assert.equal(C.commit(hero,paid,upgrade,()=>true,store),null);
  assert.equal(hero.shards,1);
  assert.equal(gear.bonus(hero,0),7);
});

test('tempering caps at +15, worn gear is protected and sockets replace rather than stack',()=>{
  const hero={shards:21,bag:[{slot:0,tier:4,worn:true}]};
  for(let i=1;i<=15;i++)assert.equal(C.craft(hero,0,'temper'),i*50);
  assert.equal(C.craft(hero,0,'temper'),null);
  assert.equal(C.craft(hero,0,'salvage'),null);
  assert.equal(C.craft(hero,0,'socket',0),250);
  assert.equal(C.craft(hero,0,'socket',0),null);
  assert.equal(C.craft(hero,0,'socket',1),250);
  assert.equal(C.bonuses(hero,1).damage,0);
  assert.equal(C.bonuses(hero,1).hp,15);
  hero.bag[0].worn=false;
  assert.equal(C.craft(hero,0,'salvage'),0);
  assert.equal(hero.shards,20);
  assert.equal(hero.bag.length,0);
});

test('regional legendary bonuses require three equipped matching elements',()=>{
  const hero={};
  for(const slot of [0,1,1])gear.collect(hero,C.relic('forge',slot,4));
  assert.equal(C.bonuses(hero,1).set,false);
  gear.collect(hero,C.relic('forge',2,4));
  assert.equal(C.bonuses(hero,1).multiplier,1.2);
});

test('endless repeats bounded rosters, daily rotates and boss rush has no adds',()=>{
  const roster=(mode,w,date=0)=>C.roster(mode,w,['a','b','c','d'],'ice',date,bank.waveRoster);
  assert.deepEqual(roster('endless',101),roster('campaign',1));
  assert.equal(roster('endless',105).at(-1),'ice');
  assert.notDeepEqual(roster('daily',1),roster('daily',1,1));
  assert.equal(roster('daily',3).at(-1),'ice');
  assert.deepEqual([...roster('raid',1)],['ice','a','b','a','b']);
  assert.deepEqual([1,2,3].flatMap(w=>roster('rush',w)),['dragon','wyrm','ice']);
});

test('all five classes have two distinct specializations with dual-spec memory and signature bonuses',()=>{
  const classIds=Object.keys(C.classes);
  assert.deepEqual(classIds,['classic','auric','auricf','scout','sentinel']);
  for(const cid of classIds){
    const list=C.classSpecs(cid);
    assert.equal(list.length,2,`${cid} should have 2 specs`);
    assert.notEqual(list[0].id,list[1].id);
    assert.notEqual(list[0].ultName,list[1].ultName);
  }
  const knight={loadout:'classic',spec:'paladin'};
  assert.equal(C.specOf(knight).id,'paladin');
  assert.ok(C.train(knight,5,'class'));
  assert.equal(C.bonuses(knight,5).defence,.02);
  assert.equal(C.setSpec(knight,'darkknight'),true);
  assert.equal(knight.spec,'darkknight');
  assert.equal(C.bonuses(knight,5).defence,0);
  assert.equal(C.budget(knight,5).talents,1);
  assert.ok(C.train(knight,5,'class'));
  assert.equal(C.bonuses(knight,5).lifesteal,.03);
  assert.equal(C.setSpec(knight,'darkknight'),false);
  assert.equal(C.setSpec(knight,'pyromancer'),false);
  assert.equal(C.setSpec(knight,'paladin'),true);
  assert.equal(knight.talents.class,1);
  assert.equal(C.bonuses(knight,5).defence,.02);

  assert.equal(C.bonuses({loadout:'auric',spec:'berserker',talents:{class:2}},10).interval,0.86);
  assert.equal(C.bonuses({loadout:'auricf',spec:'venomblade',talents:{class:2}},10).burn,8);
  const sharp=C.bonuses({loadout:'scout',spec:'sharpshooter',talents:{class:2}},10);
  assert.equal(sharp.crit,.1);
  assert.equal(sharp.reach,1.2);
  const pyro=C.bonuses({loadout:'sentinel',spec:'pyromancer',talents:{class:2}},10);
  assert.equal(pyro.multiplier,1.1);
  assert.equal(pyro.burn,6);
});
