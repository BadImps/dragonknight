'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const src=require('node:fs').readFileSync(require.resolve('../3d/game.js'),'utf8');

test('Fault Slam warns for three seconds and cools down for seven even during enrage',()=>{
  const moves=src.slice(src.indexOf('const MINI_MOVES'),src.indexOf('function makeWaveGeo'));
  const tick=src.slice(src.indexOf('function updateMiniboss'),src.indexOf('function fireFireball'));
  for(const timedRage of [false,true]){
    let impacts=0;
    const update=vm.runInNewContext(moves+tick+';updateMiniboss',{
      player:{r:1},AudioSys:{bossWarn(){}},addFloater(){},releaseSpecial(){impacts++}
    });
    const e={type:'stoneTroll',timedRage,specialCd:0,attackCd:0,orbCd:20,rushCd:20,attackTime:0,r:2,char:{}};
    update(e,0,2,0,true);
    for(let frame=1;frame<96;frame++)update(e,1/32,2,0,true);
    assert.equal(impacts,0);
    update(e,1/32,2,0,true);
    assert.equal(impacts,1);
    assert.equal(e.specialCd,7);
  }
});
