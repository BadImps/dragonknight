'use strict';
const FieldFX = (() => {
  const dummy=new THREE.Object3D();
  let tracks,shadow,light,shards,broken,finish,steps=0,stride=0;
  const prints=[];
  // Dither only foreground scenery along the line from camera to hero.
  const focus={value:new THREE.Vector3(0,-1000,0)};
  function cutaway(o){
    if(!o.isInstancedMesh||(!o.userData.assetKey&&!o.userData.isInk))return;
    // Preserve the asset's wind, cloth and cel-lighting shader hooks.
    const previous=o.material.onBeforeCompile;
    const key=o.material.customProgramCacheKey();
    o.material.customProgramCacheKey=()=>key+'-cutaway';
    o.material.onBeforeCompile=shader=>{
      previous.call(o.material,shader);
      shader.uniforms.dkFocus=focus;
      shader.vertexShader='uniform vec3 dkFocus; varying vec3 dkSight;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        vec3 target=(viewMatrix*vec4(dkFocus,1.)).xyz;
        dkSight=vec3(mvPosition.xy-target.xy*mvPosition.z/min(-.1,target.z),mvPosition.z-target.z);`);
      shader.fragmentShader='varying vec3 dkSight;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        if(dkSight.z>.35 && dot(dkSight.xy,dkSight.xy)<5.){
          float coverage=smoothstep(1.2,2.23,length(dkSight.xy));
          if(coverage<=fract(dot(floor(gl_FragCoord.xy),vec2(.25,.625))))discard;
        }`);
    };
  }
  function build(map){
    map.root.traverse(cutaway);
    const sand=map.palette.kind==='sand';
    tracks=new THREE.InstancedMesh(new THREE.CircleGeometry(1,8),
      new THREE.MeshBasicMaterial({color:sand?0x713614:0x254565,transparent:true,opacity:.65,depthWrite:false}),32);
    tracks.frustumCulled=false;
    tracks.userData.dynamic=true;
    shadow=new THREE.InstancedMesh(new THREE.PlaneGeometry(2,2),
      new THREE.ShaderMaterial({
        transparent:true,depthWrite:false,
        vertexShader:`varying vec2 disk;
          void main(){disk=position.xy;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec2 disk;
          void main(){float f=max(0.,1.-dot(disk,disk));gl_FragColor=vec4(.085,.045,.13,.48*f*f);}`
      }),96);
    shadow.userData.dynamic=true;
    shadow.frustumCulled=false;
    shadow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    light=new THREE.PointLight(0xffba74,0,6,2);
    shards=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial(),18);
    for(let i=0;i<18;i++)shards.setColorAt(i,new THREE.Color(i%3?0x833922:0xffb447));
    shards.frustumCulled=false;
    shards.userData.dynamic=true;
    map.root.add(tracks,shadow,shards,light);
    reset();
  }
  function reset(){
    prints.length=steps=stride=tracks.count=shards.count=light.intensity=0;
    shadow.visible=false;broken=finish=null;
  }
  function breakChest(p){
    if(state.reduceMotion)return;
    broken={x:p.x,z:p.z,time:state.time};
    burst(p.x,.9,p.z,0xffba44,14,5);
  }
  function step(dx,dz){
    if(currentMap?.capital)return;
    stride+=Math.hypot(dx,dz);
    if(stride<.94)return;
    stride=0;
    const {x,z}=player,kind=currentMap.palette.kind;
    const pond=pondInfo;
    const edge=Math.hypot((x-pond.x)/pond.rx,(z-pond.z)/pond.rz);
    if(edge>0 && edge<1.13 && (!pond.bridge||Math.abs(x-pond.bridge.x)>pond.bridge.half)){
      if(!state.reduceMotion)burst(pond.x+(x-pond.x)/edge,.24,pond.z+(z-pond.z)/edge,kind==='ember'?0xff8822:0xbffaff,7,3);
    }else if((kind==='sand'||kind==='snow')&&Math.hypot(x,z)>7){
      const yaw=Math.atan2(dx,dz),side=steps++%2?.19:-.19;
      if(prints.length===32)prints.shift();
      prints.push({x:x-dx+Math.cos(yaw)*side,z:z-dz-Math.sin(yaw)*side,yaw,time:state.time});
    }
  }
  function end(win){
    finish={win,time:state.time,start:camera.position.clone()};
    ui.endScreen.classList.toggle('cinematic',!state.reduceMotion);
    ui.endScreen.classList.toggle('fallen',!win);
    if(state.reduceMotion)return;
    const ch=player.character;
    ch.wrap.rotation.set(0,0,0);
    playAction(ch,win?player.anim.idle:player.anim.death,{loop:win,restart:true});
    if(win)burst(player.x,1.7,player.z,0xffc674,32,8);
  }
  function contact(actor,r){
    if(shadow.count>=shadow.instanceMatrix.count)return;
    dummy.position.set(actor.x,(currentMap?.capital?CapitalNavigation.height(actor.x,actor.z):0)+.042,actor.z);
    dummy.rotation.set(-Math.PI/2,0,0);
    dummy.scale.set(r,r*.76,1);
    dummy.updateMatrix();
    shadow.setMatrixAt(shadow.count++,dummy.matrix);
  }
  function tick(dt){
    if(!tracks)return;
    const outdoor=state.screen!=='menu'&&!interior.active;
    focus.value.set(player.x,outdoor&&!state.intro?1:-1000,player.z);
    shadow.count=0;
    if(outdoor){
      if(ability?.id!=='auricf')contact(player,1.08);
      if(currentMap?.capital){
        for(const v of currentMap.villagers.people)if(v.anchor.visible)contact(v,.7);
      }
      for(const e of enemies)if(!e.dead)contact(e,e.boss?3.7:e.r*1.55);
    }
    shadow.visible=shadow.count>0;
    if(shadow.visible){
      shadow.instanceMatrix.updateRange.count=shadow.count*16;
      shadow.instanceMatrix.needsUpdate=true;
    }
    let intensity=0;
    if(outdoor)for(const door of interior.doors){
      const weight=1-Math.hypot(player.x-door.x,player.z-door.z)/6;
      if(weight>intensity){intensity=weight;light.position.set(door.x,2.6,door.z);}
    }
    light.intensity=intensity*1.7;
    while(prints.length&&state.time-prints[0].time>6)prints.shift();
    tracks.count=prints.length;
    for(const [i,p] of prints.entries()){
      const fade=Math.min(1,6-state.time+p.time);
      dummy.position.set(p.x,.034,p.z);
      dummy.rotation.set(-Math.PI/2,p.yaw,0,'YXZ');
      dummy.scale.set(.16*fade,.3*fade,1);
      dummy.updateMatrix();tracks.setMatrixAt(i,dummy.matrix);
    }
    if(tracks.count)tracks.instanceMatrix.needsUpdate=true;
    if(broken){
      const t=state.time-broken.time;
      shards.count=t<.8?18:0;
      if(!shards.count)broken=null;
      for(let i=0;i<shards.count;i++){
        const a=i*2.4,r=.3+t*(1+i%4);
        dummy.position.set(broken.x+Math.cos(a)*r,Math.max(.08,.48+t*(3+i%3)-9*t*t),broken.z+Math.sin(a)*r);
        dummy.rotation.set(a+t*5,a,t*8);
        dummy.scale.set(.55,.16,.11).multiplyScalar(1-t/.8);
        dummy.updateMatrix();shards.setMatrixAt(i,dummy.matrix);
      }
      shards.instanceMatrix.needsUpdate=true;
    }
    if(finish&&!state.reduceMotion&&['win','over'].includes(state.screen)){
      const t=Math.min(1,(state.time-finish.time)/1.6),ease=1-(1-t)**3;
      const {x,z}=player;
      camera.position.set(x+2,finish.win?3:5,z+6).lerp(finish.start,1-ease);
      camera.lookAt(x,.9,z);
      player.character.mixer.update(dt);
      if(finish.win){light.position.set(x,3,z+2);light.intensity=2.4;}
    }
  }
  return {build,reset,breakChest,step,end,tick};
})();
