const test=require('node:test'),assert=require('node:assert/strict');
const window={};
require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../3d/campaign-loot.js'),'utf8'),{window});
const loot=window.CampaignLoot;
const bank={spend:(w,c)=>({...w,coins:w.coins-c}),save:()=>true};
function start(wave,mode='campaign',town=false){
  const state={mode,town,wave,wallet:{coins:700},get gold(){return this.wallet.coins},
    hero:{id:'a',shards:30,xp:99,bag:[{name:'old',worn:true}]}};
  state.runLoot=loot.begin(state);
  if(state.runLoot){
    Object.assign(state.runLoot,{gold:100,shards:100,xp:100});
    state.wallet.coins+=100;state.hero.shards+=100;state.hero.xp+=100;
    for(let i=0;i<4;i++)state.hero.bag.push({name:i,campaignRun:state.runLoot.id});
  }
  return state;
}
test('campaign death scales through ten waves and settles only once',()=>{
  [75,50,25,22,19,16,13,10,7,4].forEach((rate,i)=>{
    const s=start(i+1);
    const loss=loot.settle(s,false,bank,()=>true,()=>.99);
    assert.equal(loss.rate,rate);
    assert.equal(s.gold,800-rate);assert.equal(s.hero.xp,199-rate);assert.equal(s.hero.shards,130-rate);
    assert.equal(s.hero.bag.length,5-Math.floor(4*rate/100));
    assert.equal(s.hero.bag[0].name,'old');
    assert.ok(s.hero.bag.every(item=>!item.campaignRun));
    assert.equal(loot.settle(s,false,bank,()=>true),null);
  });
});
test('fractional gear loss is weighted and spending cannot expose earlier balances',()=>{
  for(const roll of [.74,.75]){
    const s=start(1);
    s.hero.bag=s.hero.bag.slice(0,2);s.wallet.coins=705;s.hero.shards=25;
    const loss=loot.settle(s,false,bank,()=>true,()=>roll);
    assert.equal(loss.items,roll<.75?1:0);
    assert.equal(s.gold,700);assert.equal(s.hero.shards,25);
  }
});
test('victory, hometown and other modes are exempt',()=>{
  for(const s of [start(10),start(1,'campaign',true),...['daily','raid','endless','nightmare','rush'].map(m=>start(1,m))]){
    const gold=s.gold,items=s.hero.bag.length;
    assert.equal(loot.settle(s,s.wave===10,bank,()=>true),null);
    assert.equal(s.gold,gold);assert.equal(s.hero.bag.length,items);
  }
});
test('failed hero persistence restores the wallet and leaves inventory intact',()=>{
  const s=start(1),writes=[];
  assert.ok(loot.settle(s,false,{...bank,save:w=>!!writes.push(w.coins)},()=>false).failed);
  assert.deepEqual(writes,[725,800]);assert.equal(s.hero.bag.length,5);assert.equal(s.hero.xp,199);
});
