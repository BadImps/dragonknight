const test=require('node:test');
const assert=require('node:assert/strict');
const createNavigation=require('../3d/sim/navigation.js');
const window={};
require('node:vm').runInNewContext(require('node:fs').readFileSync(
  require.resolve('../3d/equipment.js'),'utf8'),{window});

test('only worn pieces matching the current weapon boost enchantments',()=>{
  const gear=window.Equipment, hero={};
  assert.equal(gear.procPercent(hero),0);
  gear.collect(hero,{slot:0,element:0});
  gear.collect(hero,{slot:1,element:1});
  gear.collect(hero,{slot:1,element:0});
  assert.equal(gear.procPercent(hero),18);
  gear.collect(hero,{slot:2,element:0});
  assert.equal(gear.procPercent(hero),24);
  gear.equip(hero,hero.bag[2]);
  assert.equal(gear.procPercent(hero),32);
});

test('crowds separate across cell boundaries and resolve exact overlaps',()=>{
  const nav=createNavigation([],12);
  const a={x:-.2,z:0,r:.9}, b={x:.2,z:0,r:.9};
  nav.crowd([a,b,{...b,dead:true},{...a,boss:true}]);
  assert.ok(a.pushX<0 && a.pushX===-b.pushX);
  b.x=a.x;
  nav.crowd([a,b]);
  assert.ok(Math.abs(a.pushX)>0 && a.pushX===-b.pushX);
  nav.crowd([a]);
  assert.equal(a.pushX,0);
});
