const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
function setup(){
  const storage=new Map();
  const ctx=vm.createContext({window:{},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
  for(const file of ['warband','guild-book']){
    vm.runInContext(fs.readFileSync(require.resolve('../3d/'+file+'.js'),'utf8'),ctx);
    ctx[file==='warband'?'Warband':'GuildBook']=ctx.window[file==='warband'?'Warband':'GuildBook'];
  }
  const {Warband:w,GuildBook:g}=ctx.window;
  for(const id of ['a','b','c'])w.save({id,name:id,loadout:'classic'});
  return {w,g};
}
test('guild creation, invitations and leadership transfer persist',()=>{
  const {g}=setup();
  assert.ok(g.create('a','x'));
  assert.equal(g.create('a','Iron Guard'),'');
  assert.ok(g.create('b','iron guard'));
  assert.equal(g.invite('a','b'),'');
  assert.ok(g.invite('b','c'));
  assert.equal(g.leave('a'),'');
  assert.equal(g.forHero('b').leader,'b');
  assert.equal(g.leave('b'),'');
  assert.equal(g.forHero('b'),null);
});
test('deleted heroes are removed from rosters',()=>{
  const {w,g}=setup();
  g.create('a','Iron Guard');g.invite('a','b');w.remove('a');
  assert.equal(g.forHero('b').leader,'b');
  assert.equal(g.forHero('a'),null);
});
