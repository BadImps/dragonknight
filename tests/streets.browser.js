// Run in a loaded 3D game, with the authored assets ready.
(() => {
  const original = currentMap.id;
  const report = {};
  try {
    for (const m of GameMaps.MAPS) {
      setMap(m.id);
      const {root, colliders} = currentMap;
      const plots = root.userData.plots;
      const check = (ok, what) => {
        if (!ok) throw Error(`${m.id}: ${what}`);
      };
      check(plots.length && root.getObjectByName('courtyard-fences'), 'no fenced plots');
      check(root.getObjectByName('district-'+m.id), 'missing local landmark');
      const animals={highland:['cow','donkey'],stormwall:['horse'],winterfell:['deer','stag']};
      for(const key of animals[m.id] || []){
        const rig=root.getObjectByName('animal-'+key);
        check(rig && Number.isFinite(rig.scale.x) && rig.scale.x>0,'invalid '+key);
        const bones=[];
        rig.traverse(o=>{if(o.isBone) bones.push(o)});
        const before=bones.map(b=>b.quaternion.clone());
        for(let i=0;i<7;i++) currentMap.update(1+i*.08,0,0);
        check(bones.some((b,i)=>b.quaternion.angleTo(before[i])>.001),key+' not animated');
      }
      if (m.id === 'stormwall') {
        const {bridge,z,rz} = currentMap.pond;
        check(bridge && bridge.half > 1.15, 'missing bridge clearance');
        for(let v=z-rz-2;v<=z+rz+2;v+=.25) {
          check(!colliders.some(c=>!c.crossing && (c.hx === undefined ?
            Math.hypot(bridge.x-c.x,v-c.z)<c.r+.863 :
            Math.abs(bridge.x-c.x)<c.hx+.863 && Math.abs(v-c.z)<c.hz+.863)), 'blocked bridge');
        }
      }
      const streets = m.lanes.map(lane => [lane,m.laneHalf+.45]);
      if (m.roads !== false) streets.push([0,m.kind === 'grass' ? 3.65 : 5.5]);
      const mat = new THREE.Matrix4(), box = new THREE.Box3();
      root.traverse(o => {
        if (!o.isInstancedMesh || o.userData.isInk) return;
        const key = o.userData.assetKey || o.name;
        if (!/^(courtyard-fences|house\d|city\d|inn|blacksmith|sawmill|desertHouse|watchtower|largeTower|bellTower|wall|windmill|mine|temple|shrine|market|well|cart|crate|barrel|bonfire|torch|crystal\d|cactus\d|rock\d|stable|dates|snag|oak|fir|birch|brand|hearth|trade|orchard|hay|wheat|maize|vines)$/.test(key)) return;
        o.geometry.computeBoundingBox();
        for (let i=0; i<o.count; i++) {
          o.getMatrixAt(i,mat);
          box.copy(o.geometry.boundingBox).applyMatrix4(mat);
          for (const [lane,r] of streets) for (const axis of ['x','z']) {
            check(box.max[axis] <= lane-r || box.min[axis] >= lane+r,
              `${key} #${i} on ${axis}=${lane}`);
          }
        }
      });
      for (const lot of plots) {
        for (let v=lot.front+lot.verge; v>=lot.d/2+1; v-=.25) {
          const x = lot.x+lot.door*lot.cos+v*lot.sin;
          const z = lot.z-lot.door*lot.sin+v*lot.cos;
          check(!colliders.some(c => c.hx === undefined ?
            Math.hypot(x-c.x,z-c.z)<c.r+.863 :
            Math.abs(x-c.x)<c.hx+.863 && Math.abs(z-c.z)<c.hz+.863),
          `blocked approach to ${lot.key} at ${lot.x},${lot.z}`);
        }
      }
      report[m.id] = plots.length;
    }
  } finally { setMap(original); }
  return report;
})();
