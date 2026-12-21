function auraOnly(e,title,light){
 const T=THREE,root=e.char.root,pivot=root.parent.parent,group=new T.Group();
 const material=new T.MeshBasicMaterial({color:light,transparent:true,opacity:.82,depthWrite:false});
 const geometry=new T.OctahedronGeometry(1),particles=[];
 pivot.add(group);
 for(let i=0;i<24;i++){const m=new T.Mesh(geometry,material);group.add(m);particles.push(m)}
 let clock=0,fall=0;e.design=title+' Aura';
 return {tick(dt,pose){
  clock+=state.reduceMotion?0:dt;if(pose==='Death')fall+=dt;
  particles.forEach((m,i)=>{const a=i*2.4+clock*(e.type==='duskBat'?1.3:e.type==='fireWolf'?1.7:.65),u=(i*.618+clock*(e.type==='fireWolf'?.72:.48))%1;let x=Math.cos(a)*.37,y=.08+u*.72,z=Math.sin(a)*.37,s=.016+.012*Math.sin(a*2);
   if(e.type==='fireWolf'){x*=.5;y=.18+u*.56;z=.24-u*.67;s=.026}
   if(e.type==='thornBoar'){y=.12+u*.54;z-=u*.36;s=.025}
   if(e.type==='iceStag'){y=.72-u;s=.025}
   if(e.type==='duskBat'){x*=1.3;y=.08+.13*Math.sin(a*3);z=-u*.48;s=.014}
   if(e.type==='orc'){x*=.75;y=.12+u*.55;z*=.7;s=.023}
   m.position.set(x,y,z);m.scale.setScalar(s*Math.max(0,1-fall*2));});
 },dispose(){pivot.remove(group);geometry.dispose();material.dispose()}};
}
// Preview-only fittings, measured in local body heights around the animation pivot.
function eliteArt(e,auraOnly){
 const T=THREE,id=e.type,ch=e.char,pivot=ch.root.parent.parent;
 const [title,base,rim,light]={
  fireWolf:['Cinderfang',0x281d32,0xd86629,0xff5312],
  thornBoar:['Briarback',0x174637,0xc49245,0xbaff45],
  fireGolem:['Furnace',0x322b40,0xb66532,0xffad19],
  sunScorpion:['Sun Pharaoh',0x103e59,0xf9be38,0xffe161],
  tideCrab:['Reefguard',0x11536c,0xff785a,0x44ffef],
  iceStag:['Frostwarden',0x163577,0xc2eaff,0x65eeff],
  duskBat:['Nightveil',0x311344,0xc785ed,0xff48ea],
  orc:['Plagueguard',0x30372c,0xba8b50,0x83ff39]
 }[id];
 e.design=title;
 if(['iceStag','duskBat','orc','fireWolf','thornBoar'].includes(id))return auraOnly(e,title,light);
 const gear=new T.Group(),materials=[],geometry=new Set();
 pivot.add(gear);
 gear.scale.setScalar(ENEMY_TYPES[id].height/ch.wrap.children[0].scale.x);
 if(id==='thornBoar')gear.position.y=.018;
 const color=n=>new T.Color(n).convertSRGBToLinear();
 const metal=n=>new T.MeshStandardMaterial({color:color(n),roughness:.37,metalness:.24,emissive:color(n).multiplyScalar(.22)});
 const steel=metal(base),gold=metal(rim),gem=new T.MeshBasicMaterial({color:color(light)});
 materials.push(steel,gold,gem);
 const oct=new T.OctahedronGeometry(1),facet=new T.DodecahedronGeometry(1),horn=new T.ConeGeometry(1,1,6).translate(0,.5,0);
 function piece(shape,mat,x,y,z,w,h,d,roll=0,pitch=0){
   geometry.add(shape);
   const m=new T.Mesh(shape,mat);m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.set(pitch,0,roll);gear.add(m);return m;
 }
 const jewel=(x,y,z,r)=>piece(oct,gem,x,y,z,r,r*1.35,r);
 const spike=(x,y,z,r,h,roll,pitch,mat=gold)=>piece(horn,mat,x,y,z,r,h,r,roll,pitch);
 // Layered curved barding with raised metal edging and set stones.
 function band(y,z,w,h,d){
   for(const [mat,k] of [[gold,1],[steel,.82]]){
     const shell=new T.CylinderGeometry(w,w*1.06,d*k,12,1,true,-1.77,3.54);
     shell.rotateX(-Math.PI/2);
     mat.side=T.DoubleSide;
     piece(shell,mat,0,y,z,1,h/w*(k===1?1:1.06),1);
   }
   for(const s of [-1,1]){
     piece(oct,gold,s*w*.98,y+.025,z,.045,.113,d*.51);
     jewel(s*(w+.024),y+.025,z,.044);
   }
 }
 function guard(x,y,z,w,h,d){
   piece(facet,gold,x,y,z,w,h,d);
   piece(facet,steel,x,y+h*.15,z,w*1.025,h*.97,d*1.025);
   piece(oct,gold,x,y,z+d,.42*w,.78*h,.04);
   jewel(x,y,z+d+.029,w*.23);
 }
 const sides=[-1,1];
 if(id==='fireWolf'){
   band(.20,.235,.274,.337,.245);band(.21,.01,.239,.29,.16);
   for(const s of sides)for(let i=0;i<3;i++)
     spike(s*.17,.42-i*.024,.29-i*.14,.057,.26-i*.036,-s*.43,-.7,i===0?gold:gem);
 }else if(id==='thornBoar'){
   for(let i=0;i<4;i++){
     band(.14,.28-i*.22,.33-i*.012,.39-i*.035,.207);
     for(const s of sides)spike(s*.15,.44-i*.032,.27-i*.22,.071,.32-i*.04,-s*.49,-.51,i%2?gold:gem);
   }
 }else if(id==='fireGolem'||id==='orc'){
   const big=id==='fireGolem';
   for(const s of sides){
     const w=big?.201:s===1?.155:.117,x=s*(big?.346:.224),y=big?.224:.266;
     guard(x,y,0,w,w*.8,w);
     for(let i=-1;i<=1;i++)spike(x+s*i*w*.58,y+w*.55,0,w*.27,w*(1.24-.36*Math.abs(i)),-s*(.36+i*.32),0,i?gold:gem);
   }
   const z=big?.218:.16;
   piece(oct,gold,0,.12,z,.157,.186,.055);
   piece(oct,steel,0,.12,z+.03,.132,.151,.052);
   jewel(0,.12,z+.08,.069);
 }else if(id==='sunScorpion'){
   band(-.29,.04,.222,.202,.265);
   for(const s of sides)for(let i=0;i<4;i++)
     piece(oct,i%2?gold:steel,s*(.14+i*.055),-.15-i*.025,.04,.073,.038,.235-i*.028,-s*.25);
   piece(new T.TorusGeometry(.143,.018,6,24),gold,0,-.012,.105,1,1,1);
   jewel(0,-.012,.105,.085);
 }else if(id==='tideCrab'){
   for(let i=-2;i<=2;i++){
     const x=i*.171,y=.445-i*i*.031;
     guard(x,y,-.02,.148,.091,.26);
     spike(x,y+.046,-.115,.068,.29-.04*Math.abs(i),-i*.32,-.42,i%2?gold:gem);
   }
 }else if(id==='iceStag'){
   band(-.062,.097,.184,.231,.136);band(-.07,-.035,.169,.203,.105);
   for(const s of sides){
     guard(.151*s,-.085,.16,.081,.152,.101);
     for(let i=0;i<3;i++)piece(oct,i===1?gold:gem,s*(.138+i*.034),.103-i*.036,.055-i*.067,.038,.18-i*.027,.043,-s*.42,-.52);
   }
 }else{
   guard(0,.072,.055,.154,.094,.116);
   for(const s of sides){
     spike(s*.092,.122,.08,.032,.147,-s*.49,-.35);
     for(let i=0;i<3;i++)piece(oct,i%2?gold:steel,s*(.13+i*.044),.084-i*.009,.012-i*.044,.087,.033,.129,-s*.19,-.34);
   }
 }
 if(id==='orc'||id==='thornBoar'){
   let spine;
   ch.root.traverse(b=>{if(b.isBone && (id==='orc'?b.name==='Spine02':/Spine_2$/.test(b.name)))spine=b});
   if(spine)spine.attach(gear);
 }
 const motes=[];
 for(let i=0;i<24;i++){
   const m=piece(oct,i%4?gem:gold,0,0,0,1,1,1);
   if(id==='tideCrab')m.geometry=new T.TorusGeometry(1,.15,4,10);
   geometry.add(m.geometry);motes.push(m);
 }
 let disposed=false;
 const dispose=()=>{if(disposed)return;disposed=true;gear.parent?.remove(gear);geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());};
 const modelDispose=ch.dispose;
 ch.dispose=()=>{dispose();modelDispose?.();};
 let clock=0,fall=0;
 return {tick(dt,pose){
   clock+=state.reduceMotion?0:dt;
   if(pose==='Death')fall+=dt;
   const boost=pose==='Attack'?1.45:1;
   gem.color.copy(color(light)).multiplyScalar(.85+.25*Math.sin(clock*5));
   motes.forEach((m,i)=>{
     const u=(i*.618+clock*(id==='fireWolf'?1.17:.55))%1,a=i*2.4+clock;
     let x=Math.cos(a)*.48,y=u-.4,z=Math.sin(a)*.48,r=.018,h=1;
     switch(id){
       case 'fireWolf':x*=.45;y=.45+.35*u;z=.3-u*.94;h=2.7;break;
       case 'thornBoar':y=.13+.46*u;z-=u*.5;h=1.85;break;
       case 'fireGolem':x*=1.23;y=.21+.54*u;h=2.3;break;
       case 'sunScorpion':x=.58*Math.cos(a);z=.58*Math.sin(a);y=-.36+.064*Math.sin(a*4);break;
       case 'tideCrab':x*=1.38;y=.2+u*.71;r=.032;break;
       case 'iceStag':y=.71-u;h=1.52;break;
       case 'duskBat':x*=.91;y=.11*Math.sin(a*3);z=-u*.59;r=.011;break;
       case 'orc':y=.14+.46*u;x*=.74;z*=.58;break;
     }
     const k=r*boost*Math.sin(u*Math.PI)*Math.max(0,1-fall*2);
     m.position.set(x,y,z);m.scale.set(k,k*h,k);m.rotation.set(a,.3,a*.44);
   });
 },dispose};
}
window.EliteArt={create(e){
 const known=['fireWolf','thornBoar','fireGolem','sunScorpion','tideCrab','iceStag','duskBat','orc'];
 return known.includes(e.type)&&e.char?.imported?eliteArt(e,auraOnly):null;
}};

