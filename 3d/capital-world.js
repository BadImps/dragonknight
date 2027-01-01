'use strict';
// All solo heroes share this city. Online Stormwall hubs use the same scene.
window.CapitalWorld=(()=>{
  const clock={value:0};
  const palette={kind:'grass',fog:0xbdd2e8,fogNear:72,fogFar:225,
    sun:0xffe0b0,sunI:1.48,hemiSky:0xfff1d2,hemiGround:0x6f678f,hemiI:.48,
    exposure:1,loading:'RAISING THE ROYAL CAPITAL…',lanes:[],laneHalf:2};
  function loadScene(signal){
    // Android strips .gz and serves the decompressed asset through AssetManager.
    const packaged=location.hostname==='appassets.androidplatform.net';
    const path='models/capital/capital-scene.json'+(packaged?'':'.gz');
    return fetch(path+'?v=3',{signal}).then(async response=>{
      if(!response.ok)throw Error(packaged?'The installed game is missing the city map.':'City map unavailable (HTTP '+response.status+').');
      if(packaged)return response.json();
      if(typeof DecompressionStream==='undefined')throw Error('Update Android System WebView to load the Capital');
      const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
      return new Response(stream).json()
    }).then(json=>new Promise((resolve,reject)=>{
      try{new THREE.ObjectLoader().parse(json,resolve)}catch(e){reject(e)}
    }))
  }
  function restoreEffects(root){
    const seen=new Set();
    root.traverse(o=>{
      if(!o.isMesh||!o.material||seen.has(o.material))return;
      const m=o.material;seen.add(m);
      if(m.vertexColors&&o.geometry.attributes.position.count===(CapitalLayout.nx+1)*(CapitalLayout.nz+1)){
        const baked={value:null},ready={value:0};
        const light=new THREE.TextureLoader().load('ui/capital-light.png?v=1',tex=>{
          tex.flipY=false;baked.value=tex;ready.value=1;
        });
        m.addEventListener('dispose',()=>light.dispose());
        m.customProgramCacheKey=()=> 'capital-baked-ground';
        m.onBeforeCompile=s=>{
          s.uniforms.capLight=baked;s.uniforms.capReady=ready;
          s.vertexShader='varying vec2 capGround;\n'+s.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\n capGround=(modelMatrix*vec4(position,1.)).xz;');
          s.fragmentShader=`varying vec2 capGround;uniform sampler2D capLight;uniform float capReady;
            float capHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
            float capNoise(vec2 p){
              vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
              return mix(mix(capHash(i),capHash(i+vec2(1,0)),f.x),
                mix(capHash(i+vec2(0,1)),capHash(i+1.),f.x),f.y);
            }
            `+s.fragmentShader.replace('#include <color_fragment>',`
            #include <color_fragment>
            if(capReady>.5)diffuseColor.rgb*=texture2D(capLight,capGround/vec2(576.,882.)+.5).rgb;
            float broad=capNoise(capGround*.047),fine=capNoise(capGround*.79);
            diffuseColor.rgb*=.86+.17*broad+.08*step(.42,fine)+.07*step(.76,fine);
          `);
        }
      }
      if(m.userData.dkCapitalWater&&window.WorldVisuals)WorldVisuals.water(m,'capital',true);
      else if(m.userData.dkCapitalWater)m.onBeforeCompile=s=>{
        s.uniforms.royalTime=clock;
        s.vertexShader='varying vec3 waterPoint;\n'+s.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n waterPoint=(modelMatrix*vec4(position,1.)).xyz;');
        s.fragmentShader='uniform float royalTime;varying vec3 waterPoint;\n'+s.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float wave=sin(waterPoint.z*1.8+waterPoint.x*.43+royalTime*1.5+
            sin(waterPoint.x*.8+royalTime*.7));
          diffuseColor.rgb=mix(diffuseColor.rgb*.94,vec3(.46,.83,.87),smoothstep(.78,.98,wave)*.28);
        `)
      };
      if(m.userData.dkCapitalWind)m.onBeforeCompile=s=>{
        s.uniforms.windTime=clock;
        s.vertexShader='uniform float windTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          transformed.x+=max(position.y,0.)*.025*sin(windTime*1.7+instanceMatrix[3].x*.4+position.z);
        `)
      }
    })
  }
  function prepareLOD(root){
    const jobs=[];
    root.traverse(mesh=>{
      const spec=mesh.userData.dkCapitalLOD;
      if(!mesh.isInstancedMesh||!spec)return;
      mesh.userData.dynamic=true; // GameBudget must leave these instance buffers alone.
      const matrices=mesh.instanceMatrix.array.slice();
      const colors=mesh.instanceColor?.array.slice();
      mesh.frustumCulled=false;
      jobs.push({mesh,spec,matrices,colors})
    });
    let last=-100,oldTier=-1,ox=Infinity,oz=Infinity;
    return (time,x,z,tier=1)=>{
      if(time-last<.35&&tier===oldTier&&(x-ox)**2+(z-oz)**2<16)return;
      last=time;oldTier=tier;ox=x;oz=z;
      const y=CapitalNavigation.height(x,z)+5;
      for(const {mesh,spec,matrices,colors} of jobs){
        const start=Array.isArray(spec.near)?spec.near[tier]:spec.near;
        const far=Array.isArray(spec.far)?spec.far[tier]:spec.far;
        // The export repeats the switch distance on close-detail meshes.
        // They cover [0, switch), where the distant proxy is hidden.
        const near=start===far?0:start;
        const out=mesh.instanceMatrix.array,co=mesh.instanceColor?.array;
        let n=0;
        for(let i=0;i<spec.centers.length;i++){
          const c=spec.centers[i],d=(c[0]-x)**2+(c[1]-y)**2+(c[2]-z)**2;
          if(d<near*near||d>=far*far)continue;
          out.set(matrices.subarray(i*16,i*16+16),n*16);
          if(colors&&co)co.set(colors.subarray(i*3,i*3+3),n*3);
          n++
        }
        mesh.count=n;mesh.visible=n>0;mesh.instanceMatrix.needsUpdate=true;
        if(co)mesh.instanceColor.needsUpdate=true
      }
    }
  }
  function build(scene){
    const root=new THREE.Group();root.userData.plots=[];root.userData.solids=CapitalLayout.solids;
    scene.add(root);
    const villagers=GameVillagers.installCapital(root);
    const grass=LivingGrass.install(root,'capital');
    const notice=document.createElement('div');
    const controller=new AbortController();
    root.addEventListener('removed',()=>{
      controller.abort();
      notice.remove();
    });
    notice.id='capital-loading';
    notice.setAttribute('role','status');
    notice.style.cssText='position:fixed;inset:0;z-index:1000;display:grid;place-content:center;gap:14px;text-align:center;background:linear-gradient(#190f0ad9,#100a08f2),url(ui/lobby-background.jpg) center/cover;color:#ffda8b;font:bold 20px Georgia,serif;padding:24px;text-shadow:0 2px 5px black';
    notice.textContent='Eastern Royal Capital';
    const detail=document.createElement('small');
    detail.textContent='Opening the city gates…';
    notice.append(detail);
    document.body.append(notice);
    let updateLOD=null,px=0,pz=425;
    loadScene(controller.signal).then(model=>{
      if(!root.parent){disposeObject(model);notice.remove();return}
      // Apply campaign cel-shading to city structures while preserving the
      // vertex-colored baked ground shader and animated water.
      const terrainMeshes = new Set();
      model.traverse(o=>{
        if(!o.isMesh)return;
        const m=o.material;
        const isGround=m&&m.vertexColors&&o.geometry?.attributes?.position?.count===(CapitalLayout.nx+1)*(CapitalLayout.nz+1);
        const isWater=m&&(m.userData?.dkCapitalWater||m.transparent||/water|river|lake|pond/i.test(o.name||''));
        if(isGround){
          terrainMeshes.add(o);
          o.receiveShadow=true;
          o.castShadow=false;
        } else if(!isWater && window.Toon?.toonMaterial){
          o.material=Toon.toonMaterial(m);
          if(o.material && /roof|wall|arch|gate|tower|facade|banner|awning/i.test(o.name||''))o.material.side=THREE.DoubleSide;
          o.castShadow=true;
          o.receiveShadow=true;
        } else if(!isWater && m?.isMeshBasicMaterial){
          o.material=new THREE.MeshLambertMaterial({color:m.color,map:m.map,vertexColors:m.vertexColors,side:THREE.DoubleSide});
          o.castShadow=true;
          o.receiveShadow=true;
        } else if(!isWater){
          o.castShadow=true;
          o.receiveShadow=true;
        }
      });
      // Keep the scene's lit stone, timber and plaster materials. The campaign
      // sun can shade them and cast shadows without flattening their texture.
      restoreEffects(model);root.add(model);updateLOD=prepareLOD(model);
      updateLOD(0,px,pz);notice.remove()
    }).catch(error=>{
      if(!root.parent){notice.remove();return}
      console.error('Capital load failed',error);notice.textContent='Could not load the Capital. '+error.message;
      const retry=document.createElement('button');retry.textContent='Return to game menu';
      retry.className='btn';
      retry.onclick=()=>{
        const back=document.getElementById('returnMenuBtn');
        if(window.__dk3?.returnToMenu&&back)back.click();
        else location.reload();
      };
      notice.append(retry);
    });
    return {id:'stormwall',name:'Eastern Royal Capital',capital:true,root,villagers,
      colliders:CapitalLayout.solids,palette,pond:null,navigation:CapitalNavigation,
      update(time,x,z,sky){
        px=x;pz=z;clock.value=sky?.elapsed??time;
        grass(clock.value,x,z);
        updateLOD?.(time,x,z,root.userData.renderTier>3?0:1);
        if(sky){this.sky=sky;villagers.update(sky,x,z)}
      }}
  }
  function disposeObject(root){
    root.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}});
  }
  return {build};
})();
