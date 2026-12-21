'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const nav=require('../3d/sim/navigation.js');
const field=require('../3d/sim/fieldcraft.js');
test('solo Fieldcraft menu, gather, craft and reopen with saved inventory',()=>{
  // Exercise actual UI handlers with a minimal document, independent of WebGL.
  class Element {
    children=[];style={};open=false;
    append(child){this.children.push(child);}
    replaceChildren(){this.children=[];}
    showModal(){this.open=true;}
    close(){this.open=false;}
    remove(){}
    blur(){}
  }
  const body=new Element(),bar=new Element(),storage=new Map();
  const context={window:{},document:{body,head:new Element(),createElement:()=>new Element()},
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    THREE:{Group:class{userData={};position={set(){}};scale={setScalar(){}};},
      Vector3:class{set(){return this;}project(){this.z=2;}}},
    Hometown:{bar},TownLife:{busy:false},GameMapAssets:{place(){}},Fieldcraft:field};
  vm.runInNewContext(fs.readFileSync(require.resolve('../3d/fieldcraft.js'),'utf8'),context);
  const ui=context.window.FieldUI,hero={x:0,z:0},map={root:{add(){}},navigation:nav(require('../server/battlefield-solids.json').highland)};
  const desk=body.children.find(c=>c.id==='fieldDesk');
  function open(){ui.open(map,hero);ui.draw(null,hero,true);}
  function menu(){bar.children.at(-1).onclick();assert.ok(desk.open);}
  function choose(name){
    menu();const b=desk.children.find(c=>c.textContent?.startsWith(name));
    assert.ok(b&&!b.disabled);b.onclick();
    for(let i=0;i<150;i++)ui.tick(.05,hero,false,false);
    assert.equal(hero.job,undefined);
  }
  open();choose('Pick herbs');choose('Healing tonic');choose('Mine ore');
  ui.close();open();menu();
  assert.ok(desk.children.some(b=>b.textContent==='Healing tonic · Owned × 1'));
  assert.ok(desk.children.some(b=>b.textContent.includes('2 Ore  ·  0 Herbs')));
});
