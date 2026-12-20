// Evaluate in the loaded game or standalone explorer. Advance only civilian time.
(() => {
  const explorer = typeof currentMap === 'undefined';
  const select = id => {
    if (!explorer) { setMap(id); return currentMap; }
    $('realm').selectedIndex = GameMaps.MAPS.findIndex(m => m.id === id);
    build(true);
    return map;
  };
  const initial = explorer ? map.id : currentMap.id;
  const results = {};
  try {
    for (const {id} of GameMaps.MAPS) {
      const world = select(id);
      const {root, villagers, colliders} = world;
      const check = (ok, message) => { if (!ok) throw Error(`${id}: ${message}`); };
      const workers = villagers.report.people;
      const residents = root.children.filter(o => o.name.startsWith('villager-resident-'));
      const herd = root.children.filter(o => o.name.startsWith('animal-'));
      const starts = herd.map(o => o.position.clone());
      const moved = new Set(), visits = new Set();
      const homes = residents.map(o=>o.position.clone());
      const at = (o,p) => Math.hypot(o.position.x-p.x,o.position.z-p.z) < .05;
      const staff = workers.map(w => root.getObjectByName('villager-'+w.role));
      check(workers.length && residents.length >= 3, 'missing people');
      check(workers.every(w => !w.snapped && w.refuge), 'missing shelter or displaced worker');
      check(new Set(workers.map(w=>w.refuge)).size === workers.length,'shared shelter');
      let tick = 0, min = Infinity;
      function advance(seconds) {
        for (let frame=0; frame<seconds*10; frame++) {
          villagers.update(1000 + tick++/10);
          for (const o of staff) {
            const {x,z} = o.position;
            check(!colliders.some(c => c.hx === undefined ?
              Math.hypot(x-c.x,z-c.z)<c.r+.26 :
              Math.abs(x-c.x)<c.hx+.26 && Math.abs(z-c.z)<c.hz+.26), o.name+' crossed a fixture');
          }
          herd.forEach((a,i) => {
            if (a.position.distanceTo(starts[i])>.5) moved.add(a);
            for (let j=0;j<i;j++) min = Math.min(min,a.position.distanceTo(herd[j].position));
          });
          for (let i=0; i+1<residents.length; i+=2) {
            const a=residents[i], b=residents[i+1];
            if (a.visible && b.visible && Math.abs(a.position.distanceTo(b.position)-1.65)<.01 &&
                Math.cos(a.rotation.y-b.rotation.y)<-.98) {
              if (at(a,homes[i])) visits.add(i);
              if (at(b,homes[i+1])) visits.add(i+1);
            }
          }
        }
      }
      advance(6);
      world.setThreat(true); advance(2);
      world.setThreat(false); advance(1);
      world.setThreat(true); advance(60);
      check(residents.every(o=>!o.visible),'resident stayed outside');
      check(staff.every((o,i)=>at(o,workers[i].refuge)), 'worker missed doorway');
      world.setThreat(false); advance(180);
      check(staff.every((o,i)=>at(o,workers[i])), 'worker missed work station');
      check(visits.size === 2*Math.floor(residents.length/2),'missed reciprocal visit');
      check(moved.size === herd.length && min>1.7, 'stationary or overlapping animals');
      results[id] = {workers:workers.length, hosts:visits.size, animals:moved.size, separation:isFinite(min)?min.toFixed(2):null};
    }
  } finally { select(initial); }
  return results;
})();
