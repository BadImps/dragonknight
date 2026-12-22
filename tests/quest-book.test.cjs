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
test('turn-ins persist across reload and pay once',()=>{
 const {QuestBook:q,Warband:w,GameProgress:g}=setup(),start=g.read().coins;
 for(const key of ['shield','daily','road']){
  assert.equal(q.claim(w.selected(),'highland',key),'');
  assert.ok(q.claim(w.selected(),'highland',key));
 }
 assert.equal(g.read().coins,start+585);
 assert.equal(w.selected().bag[0].tier,2);
 assert.equal(w.selected().daily,23);
 assert.equal(g.read().shieldStage,4);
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
