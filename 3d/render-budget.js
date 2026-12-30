'use strict';
// Only presentation changes with load. Keep the simulation, collision geometry,
// input coordinates and HUD independent of the drawing-buffer resolution.
window.GameBudget = (() => {
  const scales = [1, .88, .76, .65, .56];

  function quality(initial) {
    let tier=initial, frames=0, seconds=0, recovery=0, dips=0;
    function reset() { tier=initial; frames=seconds=recovery=dips=0; }
    function sample(dt) {
      if (!(dt>0) || dt>.25) { reset(); return false; }
      frames++;
      seconds+=dt;
      if (seconds<.8) return false;
      const fps=frames/seconds;
      frames=seconds=0;
      const previous=tier;
      if (fps<55) {
        // One slow window can be a wave spawn or a shadow bake; only a sustained
        // dip (or a badly slow one) costs resolution, so the image doesn't flicker.
        dips++;
        recovery=0;
        if (dips>=2 || fps<26) {
          tier=Math.min(scales.length-1,tier+(fps<32?2:1));
          dips=0;
        }
      } else if (fps>58 && tier>0) {
        dips=0;
        if (++recovery>=4) { tier--; recovery=0; }
      } else { dips=0; recovery=0; }
      return previous!==tier;
    }
    return {sample,reset,get tier(){return tier},get scale(){return scales[tier]}};
  }

  // Three r128 doesn't cull individual instances. Cache immutable input buffers
  // only for static batches, keeping transforms paired with their original tint.
  function collect(root) {
    const batches=[], grass=[];
    const matrix=new THREE.Matrix4(), sphere=new THREE.Sphere();
    root.updateMatrixWorld(true);
    root.traverse(o=>{
      if(!o.isInstancedMesh || !o.count || o.userData?.dynamic) return;
      if(o.parent.name==='moving-grass'){grass.push(o);return}
      if(o.parent.name==='highland-air' || o.name==='chimney-smoke' ||
        o.name==='fire-glow' || o.name==='fire-sparks')return;
      const n=o.count, bounds=new Float32Array(n*4);
      if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();
      for(let i=0;i<n;i++){
        o.getMatrixAt(i,matrix);
        sphere.copy(o.geometry.boundingSphere).applyMatrix4(matrix.premultiply(o.matrixWorld));
        sphere.center.toArray(bounds,i*4);
        bounds[i*4+3]=sphere.radius+.65; // wind, cloth and expanded ink
      }
      const order=new Int32Array(n);
      for(let i=0;i<n;i++)order[i]=i;
      batches.push({o,bounds,order,source:o.instanceMatrix.array.slice(),
        colors:o.instanceColor?.array.slice()});
    });
    return {batches,grass};
  }

  function compact(batch,frustum,shadow,fullShadow,tier){
    const {o,bounds,order,source,colors}=batch;
    if(!o.visible)return;
    const matrices=o.instanceMatrix.array, tints=o.instanceColor?.array;
    let n=0,changed=0;
    const thin=o.name==='leaf-sprays'?tier:0;
    for(let i=0;i<order.length;i++){
      if(thin && i%7<thin)continue;
      const j=i*4, x=bounds[j], y=bounds[j+1], z=bounds[j+2], r=bounds[j+3];
      if(!(fullShadow && o.castShadow)){
        // Sweep a caster's bounding sphere down the light ray to ground level.
        // An off-camera tree can still shade the street in front of the hero.
        const drop=o.castShadow && shadow ? Math.max(0,y+r) : 0;
        let outside=false;
        for(let p=0;p<6;p++){
          const plane=frustum.planes[p], normal=plane.normal;
          const d=normal.x*x+normal.y*y+normal.z*z+plane.constant;
          if(d < -r && (!drop || d+drop*shadow.offset[p] < -r)){
            outside=true;break;
          }
        }
        if(outside)continue;
      }
      if(order[n]!==i){
        order[n]=i;
        for(let k=0;k<16;k++)matrices[n*16+k]=source[i*16+k];
        if(colors)for(let k=0;k<3;k++)tints[n*3+k]=colors[i*3+k];
        changed=n+1;
      }
      n++;
    }
    o.count=n;
    if(changed){
      o.instanceMatrix.updateRange.count=changed*16;
      o.instanceMatrix.needsUpdate=true;
      if(colors){
        o.instanceColor.updateRange.count=changed*3;
        o.instanceColor.needsUpdate=true;
      }
    }
  }

  function create(renderer,scene,camera,sun,mode='game'){
    const caps=renderer.capabilities;
    const low=!caps.isWebGL2 || caps.maxTextureSize<4096 || window.navigator?.deviceMemory<=4;
    const mobile = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const adaptive=quality(low?1:0);
    const explorer=mode==='explorer', preview=mode==='preview';
    const pixelLimit=low?1200000:explorer?(mobile?1500000:2300000):2000000;
    const frustum=new THREE.Frustum(), projection=new THREE.Matrix4();
    const slope=new THREE.Vector3(), shadow={offset:new Float32Array(6)};
    let width=1,height=1,active=null,backdrop,elapsed=0;
    renderer.shadowMap.autoUpdate=false;

    function resolution(){
      const dprCap = explorer && mobile ? 1.25 : 1.5;
      const ratio=Math.min(window.devicePixelRatio||1,dprCap,Math.sqrt(pixelLimit/(width*height)),
        caps.maxTextureSize/Math.max(width,height))*adaptive.scale;
      renderer.setDrawingBufferSize(width,height,ratio);
      // The menu shares the game's canvas, so every non-preview budget must
      // keep its CSS box in sync with the viewport after a resize.
      if(!preview){
        renderer.domElement.style.width=width+'px';
        renderer.domElement.style.height=height+'px';
      }
    }
    function resize(w,h){
      width=Math.max(1,w);height=Math.max(1,h);
      adaptive.reset();resolution();
      renderer.shadowMap.needsUpdate=true;
    }
    function restore(){
      adaptive.reset();
      // The explorer budget may have resized the shared renderer while the
      // menu was open; return to play at the current window size.
      if(!preview){width=Math.max(1,window.innerWidth||width);height=Math.max(1,window.innerHeight||height);}
      resolution();
      renderer.shadowMap.needsUpdate=true;
    }
    function prepare(map,dt){
      if(!map)return;
      if(map!==active){
        active=map;backdrop=collect(map.root);
        renderer.shadowMap.needsUpdate=true;
        adaptive.reset();
      }else if(dt>0 && !explorer && adaptive.sample(dt))resolution();
      const tier=adaptive.tier;
      const preset=window.WorldVisuals?.choice;
      const detail=Math.max(tier,preset==='Low'?3:preset==='Medium'?1:0);
      map.root.userData.renderTier=detail;
      // In the explorer the climate clock requests full shadow rebakes.
      // During play the light tracks the hero, so keep the near shadow live.
      elapsed+=dt;
      if(!explorer && (tier<2 || elapsed>=1/(tier===4?20:30)-.001))renderer.shadowMap.needsUpdate=true;
      if(renderer.shadowMap.needsUpdate)elapsed=0;
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      slope.subVectors(sun.target.position,sun.position);
      slope.divideScalar(Math.max(.1,-slope.y));
      for(let i=0;i<6;i++)shadow.offset[i]=frustum.planes[i].normal.dot(slope);
      // Three's linear fog uses view depth, not distance to the eye. Move
      // r128's far plane inward so wide landscape corners stay populated.
      const farPlane=frustum.planes[4];
      farPlane.constant-=Math.max(0,camera.far-(scene.fog?.far??camera.far));
      const bake=renderer.shadowMap.needsUpdate;
      for(const batch of backdrop.batches){
        compact(batch,frustum,bake?shadow:null,explorer&&bake,detail);
      }
      for(const o of backdrop.grass){
        const s=o.geometry.boundingSphere;
        const distance=s.center.distanceTo(camera.position);
        const fade=Math.min(1,Math.max(0,(distance-32)/48));
        const density=(1-.88*fade)*(1-detail*.135);
        o.count=farPlane.distanceToPoint(s.center)<-s.radius?0:Math.ceil(o.instanceMatrix.count*density);
      }
    }
    return {resize,prepare,restore,low,get tier(){return adaptive.tier}};
  }
  return {create,quality};
})();
