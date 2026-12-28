'use strict';
// Keep the approved grass silhouettes and wind in one shared solo / LAN renderer.
window.LivingGrass=(()=>{
 function style(kind,x,z){
   if(kind==='capital'||kind==='city')return 1;
   if(kind==='autumn'||(kind==='grass'&&Math.abs(x+44)<15&&Math.abs(z-25)<23))return 3;
   return kind==='grass'||kind==='forest'?2:0;
 }
 function install(root,kind,canPlant){
 const T=THREE,capital=kind==='capital',swell={value:0};
 const speed={value:1},hero={value:new T.Vector2()},light={value:1};
 let seed;
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const mat=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{uTime:swell,wind:speed,hero,light},vertexShader:`
 uniform float uTime,wind,light;uniform vec2 hero;attribute vec3 tint;varying vec3 col;
 void main(){
 vec3 w=(instanceMatrix*vec4(position,1.)).xyz;
 vec2 a=instanceMatrix[3].xz;
 float t=uTime*1.8;
 float s=sin(dot(a,vec2(.67,.33))-t)+.45*sin(a.y*1.63-t*1.4)+.25*sin(a.x*3.+t);
 vec2 delta=w.xz-hero;
 float bend=1.-smoothstep(.23,1.05,length(delta));
 w.xz+=position.y*(vec2(.19,.076)*wind*s*(.3+position.y)+bend*normalize(delta+.0001)*.6);
 w.y-=position.y*.38*bend;
 float shade=.89+.13*sin(a.x*.66+a.y*.22)+.08*cos(a.y*1.9)+.06*s*wind;
 col=tint*shade*(.28+light*.72);
 gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
 }`,fragmentShader:`varying vec3 col;void main(){gl_FragColor=vec4(col,1.);
 #include <encodings_fragment>
 }`});

 function shape(mode){
 seed=31;
 const points=[],colors=[],g=new T.BufferGeometry();
 function tri(a,b,c,i,j=i,k=j){points.push(...a,...b,...c);colors.push(...i,...j,...k)}
 for(let i=0;i<16;i++){
 const x=rand()*.64-.32,z=rand()*.64-.32,a=i*2.4,r=.024+rand()*.025,dx=r*Math.cos(a),dz=r*Math.sin(a);
 const h=[0,.24,.49,.85][mode]*(.55+rand()*.65),lean=h*(.25+rand()*.4);
 const base=[.042,.102,.023],mid=[null,[.108,.36,.065],[.16,.375,.048],[.41,.355,.074]][mode];
 const tip=[null,[.48,.79,.156],[.67,.83,.171],[1,.74,.22]][mode];
 const l=[x-dx,0,z-dz],b=[x+dx,0,z+dz],c=[x+lean*.29-dx*.69,h*.59,z-dz*.69],d=[c[0]+dx*1.38,c[1],c[2]+dz*1.38],e=[x+lean,h,z+dz*2];
 tri(l,b,c,base,base,mid);tri(c,b,d,mid,base,mid);tri(c,d,e,mid,mid,tip);
 if(mode===3&&i%4===0){const u=[e[0]+.04,h+.09,e[2]],v=[u[0]+.04,h+.18,e[2]];tri(e,[u[0]-.045,u[1],u[2]],v,[1,.68,.22]);tri(e,[u[0]+.045,u[1],u[2]],v,[1,.86,.42])}
 }
 g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setAttribute('tint',new T.Float32BufferAttribute(colors,3));

 return g;
 }
 const obj=new T.Object3D();
 function batch(geometry,material,capacity,name){
   const mesh=new T.InstancedMesh(geometry,material,capacity);
   mesh.userData.dynamic=true;mesh.name=name;mesh.frustumCulled=false;mesh.count=0;
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(mesh);return mesh;
 }
 const modes=kind==='grass'?[2,3]:[style(kind,0,0)];
 const grasses=[];
 for(const mode of modes)grasses[mode]=batch(shape(mode),mat,5200,['','Royal lawn','Wildflowers','Golden rye'][mode]);
 const flowers=grasses[2]?[0xfff6cd,0xffb118,0xb69aff,0xff7892].map(color=>
   batch(new T.OctahedronGeometry(1),new T.MeshLambertMaterial({color}),512,'Meadow blooms')):[];
 const batches=grasses.filter(Boolean).concat(flowers);
 // Cache deterministic eight-metre cells. Only generate ground samples on entry.
 const tiles=new Map();
 function tile(i,j){
   const key=i+','+j;
   if(tiles.has(key))return tiles.get(key);
   const rows=[];
   for(let a=i*16;a<i*16+16;a++)for(let b=j*16;b<j*16+16;b++){
     seed=Math.imul(a,73856093)^Math.imul(b,19349663);rand();
     const x=a*.5+rand()*.46,z=b*.5+rand()*.46;
     let y=0;
     if(capital){
       if(Math.abs(x)>253||Math.abs(z)>392||Math.abs(x)<10.65||Math.abs(Math.abs(x)-54)<11||
          Math.abs(Math.abs(x)-144)<7||Math.abs(z-Math.round(z/108)*108)<7||!CapitalNavigation.reachable(x,z))continue;
       y=CapitalNavigation.height(x,z);
       if(Math.abs(CapitalNavigation.height(x+.45,z)-y)>.26||Math.abs(CapitalNavigation.height(x,z+.45)-y)>.26)continue;
     }else if(!canPlant(x,z))continue;
     const mode=style(kind,x,z),patch=Math.sin(x*.93+z*.25)+Math.sin(z*1.51)+Math.cos(x*.56-z*.73);
     const scale=(.94+.16*patch)*(.66+rand()*.65);
     rows.push({x,y,z,mode,scale,rotation:rand()*6.28,rank:rand(),
       flower:mode===2&&patch>.38&&rand()<.42?Math.floor(rand()*4):-1});
   }
   if(tiles.size>=81)tiles.delete(tiles.keys().next().value);
   tiles.set(key,rows);return rows;
 }
 let ox=Infinity,oz=Infinity,last;
 return (time,px,pz)=>{
   swell.value=time;hero.value.set(px,pz);light.value=root.userData.skyLight??1;
   speed.value=1+(root.userData.gust||0);
   const tier=root.userData.renderTier||0;
   if(!Number.isFinite(px)||!Number.isFinite(pz)||!Number.isFinite(time))return;
   if(Math.abs(px-ox)<1.6&&Math.abs(pz-oz)<1.6&&last===tier)return;
   ox=Math.round(px);oz=Math.round(pz);last=tier;
   const range=tier>2?12:tier===2?16:20;
   for(const m of batches)m.count=0;
   for(let i=Math.floor((ox-range)/8);i<=Math.floor((ox+range)/8);i++)
   for(let j=Math.floor((oz-range)/8);j<=Math.floor((oz+range)/8);j++)
   for(const t of tile(i,j)){
     const d=Math.hypot(t.x-ox,t.z-oz);
     if(d>=range||t.rank<Math.max(0,(d-range*.5)/range*1.46))continue;
     const scale=t.scale*Math.min(1,(range-d)*.4),m=grasses[t.mode];
     obj.position.set(t.x,t.y-.034,t.z);obj.rotation.y=t.rotation;obj.scale.set(1,scale,1);obj.updateMatrix();
     m.setMatrixAt(m.count++,obj.matrix);
     if(t.flower>=0){
       const f=flowers[t.flower];
       if(f.count>=512)continue;
       obj.position.set(t.x,t.y+scale*.42,t.z);obj.scale.set(.081,.055,.085);obj.updateMatrix();
       f.setMatrixAt(f.count++,obj.matrix);
     }
   }
   for(const m of batches){m.visible=m.count>0;m.instanceMatrix.needsUpdate=true}
 };
 }
 return {style,install};
})();
