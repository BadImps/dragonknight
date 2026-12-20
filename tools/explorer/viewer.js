// Hero first: original classic armour height, exploration capsule and speed in world units.
const HERO={height:2.05,radius:.41,eye:1.84,walk:3.8,sprint:7.6};
const $=id=>document.getElementById(id), T=THREE,V=T.Vector3,C=T.Color,clamp=T.MathUtils.clamp;
const view=$('view'),scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.065,350);
let renderer,map,budget,elapsed=0,mode=0,opening=0,focus=new V(),distance=25,zoom=25,
 yaw=0,pitch=0,heading=0,tilt=0,vy=0,feet=0,pace=0,keys={},inks=[];
const hemi=new T.HemisphereLight(),sun=new T.DirectionalLight(),target=sun.target;
scene.add(hemi,sun,target);
let hour=15.5,minute=-1;
function air(t){
 if(!map?.climate)return;
 map.climate.update(t,hour,$('weather').value);
 const next=Math.floor(hour*60);
 if(next===minute)return;
 minute=next;
 $('hour').value=String(Math.floor(next/60)).padStart(2,'0')+':'+String(next%60).padStart(2,'0');
 $('time').value=hour;
}
function light(){hour=+$('time').value;air(elapsed)}
const inkFactor={value:1};
function ink(){
 const n=+$('ink').value;inkFactor.value=n-1;
 $('widthOut').value=n.toFixed(2)+'×';for(const o of inks)o.visible=n>0;
}
function style(o){
 if(!o.isMesh)return;
 const mat=o.material;
 const wind=o.userData.wind?mat.onBeforeCompile:null;
 if(o.userData.isInk){
  inks.push(o);
  const w=o.geometry.userData.width;
   mat.onBeforeCompile=s=>{
    if(wind)wind.call(mat,s);
    s.uniforms.inkFactor=inkFactor;
    s.vertexShader='uniform float inkFactor;\n'+s.vertexShader.replace('#include <begin_vertex>',`vec3 transformed=position+normal*inkFactor*${w.toFixed(7)};`);
  };
  mat.customProgramCacheKey=()=>`ink${w}`;
  }else if(mat.isMeshToonMaterial&&o.userData.assetKey){
   mat.onBeforeCompile=s=>{
    if(wind)wind.call(mat,s);
   s.vertexShader='varying vec3 paintPos;\n'+s.vertexShader.replace('#include <project_vertex>',`
   paintPos=transformed;
   #ifdef USE_INSTANCING
    paintPos=(instanceMatrix*vec4(transformed,1.)).xyz;
   #endif
   #include <project_vertex>`);
   s.fragmentShader='varying vec3 paintPos;\n'+s.fragmentShader.replace('gl_FragColor = vec4( outgoingLight,',`
   float fleck=fract(sin(dot(floor(paintPos*vec3(9.,22.,9.)),vec3(1.79,7.71,4.13)))*137.3);
   outgoingLight*=.96+fleck*.08;
   outgoingLight=mix(vec3(dot(outgoingLight,vec3(.21,.72,.07))),outgoingLight,1.15);
   outgoingLight=max(vec3(0.),outgoingLight);
   #ifdef USE_INSTANCING
   outgoingLight*=mix(.64,1.,smoothstep(0.,.85,paintPos.y));
   #endif
   float rim=smoothstep(.66,.96,1.-abs(dot(normal,normalize(vViewPosition))));
   outgoingLight+=rim*(outgoingLight*.27+vec3(.026,.023,.014));
   gl_FragColor = vec4( outgoingLight,`);
  };
 }
}
// Rasterize the actual static triangles into 12.5 cm columns, with 16 height bands.
// Holes under arches remain passable; low edges can be stepped on or jumped over.
const field=new Uint16Array(1280*1280),index=(x,z)=>x+640+(z+640)*1280;
function bake(){
 field.fill(0);map.root.updateMatrixWorld(true);
 const matrix=new T.Matrix4(),a=new V(),b=new V(),c=new V(),l=new V(),r=new V();
 map.root.traverse(o=>{
    if(!o.isMesh||o.userData.isInk||o.name==='verge-plants'||/moving-grass|boundary-|highland-air|villager-tool-/.test(o.parent.name)||
   o.isSkinnedMesh||/flower|bush|mountain|wheat|maize|vines|plume/i.test(o.userData.assetKey)||['raven','chimney-smoke','fire-sparks','meadow-flowers'].includes(o.name)||o.geometry.type==='PlaneGeometry')return;
  const geo=o.geometry,attr=geo.attributes.position,idx=geo.index?.array;
  if(!geo.boundingBox)geo.computeBoundingBox();
  const box=new T.Box3();
  for(let i=0;i<(o.isInstancedMesh?o.count:1);i++){
   if(o.isInstancedMesh){o.getMatrixAt(i,matrix);matrix.premultiply(o.matrixWorld)}else matrix.copy(o.matrixWorld);
   box.copy(geo.boundingBox).applyMatrix4(matrix);
   if(box.min.y>4||box.max.y<.15)continue;
   for(let j=0;j<(idx?idx.length:attr.count);j+=3){
    a.fromBufferAttribute(attr,idx?idx[j]:j).applyMatrix4(matrix);
    b.fromBufferAttribute(attr,idx?idx[j+1]:j+1).applyMatrix4(matrix);
    c.fromBufferAttribute(attr,idx?idx[j+2]:j+2).applyMatrix4(matrix);
    if(Math.min(a.y,b.y,c.y)>4||Math.max(a.y,b.y,c.y)<.15)continue;
    const rows=Math.ceil(Math.max(a.distanceTo(b),a.distanceTo(c))*10);
    for(let k=0;k<=rows;k++){
     l.lerpVectors(a,b,k/(rows||1));r.lerpVectors(a,c,k/(rows||1));
     const n=Math.ceil(l.distanceTo(r)*10)||1;
     for(let q=0;q<=n;q++){
      const f=q/n,y=l.y+(r.y-l.y)*f;if(y<.14||y>=4)continue;
      const x=Math.floor((l.x+(r.x-l.x)*f)*8),z=Math.floor((l.z+(r.z-l.z)*f)*8);
      if(Math.abs(x)<640&&Math.abs(z)<640)field[index(x,z)]|=1<<Math.floor(y*4);
     }
    }
   }
  }
 });
}
function mask(x,z){
 const p=map.pond;
  const crossing=p.bridge&&Math.abs(x-p.bridge.x)<p.bridge.half;
  if(x*x+z*z>(76-HERO.radius)**2||(!crossing&&((x-p.x)/(p.rx+HERO.radius))**2+((z-p.z)/(p.rz+HERO.radius))**2<1))return 65535;
 let bits=0;
 for(let i=Math.floor(x*8)-4;i<=Math.floor(x*8)+4;i++)for(let j=Math.floor(z*8)-4;j<=Math.floor(z*8)+4;j++)
  if((i+.5-x*8)**2+(j+.5-z*8)**2<14)bits|=field[index(i,j)];
 return bits;
}
function occupancy(y){return ((1<<Math.ceil((y+HERO.height)*4))-1)&~((1<<Math.floor((y+.001)*4))-1)}
function step(dx,dz,dt){
 const p=camera.position;
 for(const [x,z] of [[dx,0],[0,dz]]){
  const bits=mask(p.x+x,p.z+z);
  if(bits&occupancy(feet)){
   if(vy!==0||feet>=1.75||bits&occupancy(feet+.25))continue;
   feet+=.25;
  }
  p.x+=x;p.z+=z;
 }
 const bits=mask(p.x,p.z);
 vy-=19*dt;let y=Math.max(0,feet+vy*dt);
 if(bits&occupancy(y)){
  y=vy<0?Math.ceil(y*4)/4:feet;vy=0;
 }
 feet=y;if(!feet)vy=0;
 p.y=feet+HERO.eye+Math.sin(pace)*.028;
}
function cull(delta=0){budget.prepare(map,delta)}
const landmarks=[[-49,2,15,17,.28,.42],[46,4,44,13,-.5,.24],[18,2,18,15,.12,.23],[41,5,-34,21,.76,.24],[-15,3,38,14,.24,.18],[-47,2.6,15,17,.12,.34]];
const buttons=[...$('modes').children];
function change(m){
 if(!map)return;
 opening=0;mode=m;vy=feet=pace=0;
 buttons.forEach((b,i)=>b.setAttribute('aria-pressed',m===i));
 $('hint').textContent=['Drag to orbit  ·  Scroll to zoom  ·  1–3 camera  ·  H hide',
 'WASD / arrows to move  ·  Drag to look  ·  Shift sprint  ·  Space jump',
 'WASD / arrows to fly  ·  Drag to look  ·  Q / E altitude  ·  Shift boost'][m];
 $('pad').hidden=!m;
 if(!m){
  const [x,y,z,r,h,t]=[landmarks[$('realm').selectedIndex],[0,2,0,26,.63,.48],[-45,5,-44,29,.8,.38],[46,1,-34,26,-.75,.4],[0,0,0,89,.05,1.34]][$('shot').selectedIndex];
  focus.set(x,y,z);distance=zoom=r;heading=yaw=h;tilt=pitch=-t;
 }else if(m===1){
  const p=camera.position;
  let found=false;
  for(let r=0;r<12&&!found;r+=.6)for(let a=0;a<6.28;a+=.45){
   const x=p.x+r*Math.cos(a),z=p.z+r*Math.sin(a);
   if(!mask(x,z)){p.set(x,HERO.eye,z);found=true;break}
  }
  if(!found)p.set(0,HERO.eye,0);
  heading=yaw=Math.atan2(p.x-focus.x,p.z-focus.z);pitch=tilt=0;
 }
}
function build(first=false){
 if(map)GameMaps.dispose(map,scene);
 const m=GameMaps.MAPS[$('realm').selectedIndex];
 map=GameMaps.build(scene,m.id,76,mulberry32(0xc0ffee));
 inks=[];map.root.traverse(style);bake();
  GameClimate.install(map,scene,sun,hemi,renderer,true);
 $('shot').selectedIndex=0;change(0);ink();light();
 opening=first&&!matchMedia('(prefers-reduced-motion:reduce)').matches?3.6:0;
}
function resize(){
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
 budget.resize(innerWidth,innerHeight);
}
function toggle(){ $('hud').hidden=!$('hud').hidden;$('show').hidden=!$('hud').hidden }
$('hide').onclick=$('show').onclick=toggle;
$('settings').onclick=()=>{$('panel').hidden=!$('panel').hidden;$('settings').setAttribute('aria-expanded',!$('panel').hidden)};
$('ink').oninput=ink;$('weather').onchange=()=>air(elapsed);
$('time').oninput=()=>{$('cycle').value='0';light()};
$('realm').onchange=()=>build();$('shot').onchange=()=>change(0);
buttons.forEach((b,i)=>b.onclick=()=>change(i));
function jump(){if(mode===1&&vy===0)vy=6.35}
onkeydown=e=>{
 if(!map)return;
 if(e.code==='KeyH'&&!e.repeat)toggle();
 if(e.code==='Escape'&&!$('panel').hidden)$('settings').click();
 if(e.target.matches('select,input')&&/Arrow|Space/.test(e.code))return;
 if(/^Digit[123]$/.test(e.code))change(+e.key-1);
 if(/Arrow|Space/.test(e.code))e.preventDefault();
 if(e.code==='Space'&&!e.repeat)jump();
 keys[e.code]=true;
};
onkeyup=e=>keys[e.code]=false;onblur=()=>keys={};
for(const b of $('pad').children){
 b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys[b.dataset.k]=true;if(b.dataset.k==='Space')jump()};
 b.onlostpointercapture=()=>keys[b.dataset.k]=false;
}
let drag=null;
view.onpointerdown=e=>{
 document.activeElement.blur();if(!$('panel').hidden)$('settings').click();
 if(drag)return;
 opening=0;view.setPointerCapture(e.pointerId);drag=e;
};
view.onlostpointercapture=()=>drag=null;
view.onpointermove=e=>{
 if(!drag||drag.pointerId!==e.pointerId)return;
 heading-=(e.clientX-drag.clientX)*.005;
 tilt=clamp(tilt-(e.clientY-drag.clientY)*.005,-1.53,mode?1.52:.68);drag=e;
};
view.onwheel=e=>{opening=0;zoom=clamp(zoom*Math.exp(e.deltaY*.001),3,103)};
const dir=new V(),move=new V(),side=new V(),up=new V(0,1,0);
function motion(dt){
 const blend=1-Math.exp(-16*dt);
 yaw+=(heading-yaw)*blend;pitch+=(tilt-pitch)*blend;distance+=(zoom-distance)*blend;
 opening=Math.max(0,opening-dt);
  const intro=(opening/3.6)**2,h=yaw+intro*.85,v=pitch-intro*.35;
 camera.rotation.set(v,h,0,'YXZ');camera.getWorldDirection(dir);
 const p=camera.position;
 if(mode===0){
  p.copy(focus).addScaledVector(dir,-(distance*(camera.aspect<.9?Math.min(1.65,.9/camera.aspect):1)+intro*25));p.y=Math.max(.42,p.y);
  camera.lookAt(focus);return;
 }
 const held=(...k)=>Number(k.some(code=>keys[code]));
 if(mode===1)dir.set(-Math.sin(h),0,-Math.cos(h));
 side.crossVectors(dir,up).normalize();
 move.copy(dir).multiplyScalar(held('KeyW','ArrowUp')-held('KeyS','ArrowDown'))
  .addScaledVector(side,held('KeyD','ArrowRight')-held('KeyA','ArrowLeft'));
 if(mode===2)move.y+=held('KeyE','Space')-held('KeyQ');
 move.normalize().multiplyScalar(dt*(held('ShiftLeft','ShiftRight')?HERO.sprint:HERO.walk));
 if(mode===2){p.addScaledVector(move,3);p.y=clamp(p.y,.32,105);if(Math.hypot(p.x,p.z)>105){const s=105/Math.hypot(p.x,p.z);p.x*=s;p.z*=s}}
 else{
  const count=Math.max(1,Math.ceil(move.length()/.09));
  for(let i=0;i<count;i++)step(move.x/count,move.z/count,dt/count);
  if(!feet)pace+=move.length()*2.2;
 }
}
let last=0;
function draw(now){
 const delta=Math.max(0,(now-last)/1000),dt=Math.min(.09,delta);last=now;elapsed+=dt;
 motion(dt);const p=camera.position;
  hour=(hour+dt*Number($('cycle').value)/20)%24;
  air(elapsed);map.update(elapsed,p.x,p.z);
 cull(delta);renderer.render(scene,camera);
 $('load').hidden=true;
 requestAnimationFrame(draw);
}
async function start(){
 renderer=new T.WebGLRenderer({canvas:view,antialias:true,powerPreference:'high-performance'});
 const caps=renderer.capabilities;
 if(!caps.isWebGL2&&!renderer.extensions.has('ANGLE_instanced_arrays'))throw Error('Instanced rendering is unavailable.');
 budget=GameBudget.create(renderer,scene,camera,sun,'explorer');
 renderer.outputEncoding=T.sRGBEncoding;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;
 sun.castShadow=true;sun.shadow.mapSize.setScalar(Math.min(caps.maxTextureSize,budget.low?1024:2048));
 Object.assign(sun.shadow.camera,{left:-84,right:84,top:84,bottom:-84,near:1,far:235});
 sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.0003;sun.shadow.normalBias=.045;
 resize();onresize=resize;
 GameMaps.MAPS.forEach(m=>$('realm').add(new Option(m.name,m.id)));
 await GameMapAssets.preload();
 // All decoded assets live in GameMapAssets for subsequent map switches.
 for(const path in models)delete models[path];
 build(true);last=performance.now();draw(last);
}
view.addEventListener('webglcontextrestored',()=>location.reload());
start().catch(e=>{
 console.error(e);$('hud').hidden=true;
 $('load').style.background='linear-gradient(#101c2966,#101c29ba),url(data:image/jpeg;base64,PREVIEW_DATA) center/cover';
 $('load').textContent='Highland Q · Still preview';
 const note=document.createElement('p');note.style.font='16px system-ui';note.textContent='Enable WebGL and hardware acceleration, then reload to explore in 3D.';
 $('load').append(note);
});
