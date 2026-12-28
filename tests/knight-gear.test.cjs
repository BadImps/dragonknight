const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dir=path.join(__dirname,'../3d');
test('Knight equipment resolves to all 42 matching rig kits by specialization and tier',()=>{
  const env={URL,document:{currentScript:{src:'https://example.org/3d/knight-gear.js'}}};
  env.window=env;
  for(const file of ['equipment','gear-db','knight-gear']){
    vm.runInNewContext(fs.readFileSync(path.join(dir,file+'.js'),'utf8'),env);
  }
  const keys=new Set();
  for(const spec of ['paladin','darkknight']){
    const hero={loadout:'classic',spec};
    for(let tier=0;tier<6;tier++)for(let element=0;element<3;element++){
      for(const slot of [0,1]){
        const key=env.KnightGear.design(hero,{slot,tier,element});
        keys.add(key);
        const file=fs.readFileSync(path.join(dir,'models','knight',key+'.glb'));
        assert.equal(file.readUInt32LE(8),file.length);
        const gltf=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)));
        assert.ok(gltf.nodes.every(n=>n.extras.item===key));
        if(slot===0)assert.equal(gltf.nodes.some(n=>n.extras.anchor==='shield'),spec==='paladin');
        else assert.equal(gltf.nodes.length,15);
      }
    }
  }
  assert.equal(keys.size,42);
});
