const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function setup(){
 const data=new Map(),ctx=vm.createContext({structuredClone,localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}});
 ctx.window=ctx;
 for(const f of ['progression','warband','equipment','chronicle','ui/quests'])vm.runInContext(fs.readFileSync(__dirname+'/../3d/'+f+'.js','utf8'),ctx);
 const hero={id:'1',name:'Ari',loadout:'classic',bag:[],contracts:{highland:{count:8,done:false}},dailyPending:[23]};
 ctx.Warband.save(hero);
 ctx.GameProgress.save({...ctx.GameProgress.read(),shieldStage:3});
 return ctx;
}
test('declined offers rotate after 72 hours and accepted road loot stays fixed',()=>{
 const {QuestBook:q,Warband:w}=setup();
 const hero=w.selected(),now=Date.now();
 hero.contracts={};w.save(hero);
 assert.equal(q.decline(hero,'road','highland',now),'');
 assert.equal(q.available(w.selected(),'road','highland',now+72*3600000-1),false);
 assert.equal(q.available(w.selected(),'road','highland',now+72*3600000),true);
 assert.equal(q.catalog(w.selected(),'highland').some(x=>x.id==='road'),false);
 const fresh=w.selected();fresh.questDeclines={};fresh.contracts={};w.save(fresh);
 const item=q.rewardFor('road','highland',fresh).item;
 assert.equal(q.accept(fresh,'road','highland'),'');
 assert.equal(JSON.stringify(w.selected().contracts.highland.questItem),JSON.stringify(item));
 assert.ok(q.decline(fresh,'road','highland'));
});
test('turn-ins persist across reload and pay once',()=>{
 const {QuestBook:q,Warband:w,GameProgress:g}=setup(),start=g.read().coins;
 for(const key of ['shield','daily','road']){
  assert.equal(q.claim(w.selected(),'highland',key),'');
  assert.ok(q.claim(w.selected(),'highland',key));
 }
 assert.equal(g.read().coins,start+585);
 assert.equal(w.selected().xp,400);
 assert.equal(q.rewardFor('road','highland').item.slot,w.selected().bag[0].slot);
 assert.equal(w.selected().bag[0].tier,q.rewardFor('road','highland',w.selected()).item.tier);
 assert.equal(w.selected().daily,23);
 assert.equal(g.read().shieldStage,4);
});
test('accepted quests can be abandoned and dailyAccepted tracks accepted state',()=>{
 const {QuestBook:q,Warband:w,GameProgress:g,Chronicle:c}=setup();
 const hero=w.selected();
 hero.contracts={};hero.dailyPending=[];w.save(hero);
 assert.equal(q.accept(hero,'road','highland'),'');
 assert.equal(q.catalog(w.selected(),'highland').find(x=>x.id==='road').state,'accepted');
 assert.equal(q.abandon(hero,'road','highland'),'');
 assert.equal(q.catalog(w.selected(),'highland').find(x=>x.id==='road').state,'available');
 assert.equal(q.accept(hero,'daily','highland'),'');
 assert.equal(w.selected().dailyAccepted,c.day());
 assert.equal(q.catalog(w.selected(),'highland').find(x=>x.id==='daily').state,'accepted');
 assert.equal(q.abandon(hero,'daily','highland'),'');
 assert.equal(q.catalog(w.selected(),'highland').find(x=>x.id==='daily').state,'available');
});
test('full bag and failed hero save leave Roadwatch claimable',()=>{
 const {QuestBook:q,Warband:w,GameProgress:g,Equipment:e}=setup(),start=g.read().coins;
 const hero=w.selected();hero.bag=Array(e.CAPACITY).fill({});
 assert.ok(q.claim(hero,'highland','road'));
 w.save=()=>false;
 assert.ok(q.claim(w.selected(),'highland','road'));
 assert.equal(g.read().coins,start);
 assert.equal(w.selected().contracts.highland.done,false);
});
