'use strict';
// Ground pigment, masonry and vegetation are baked or instanced once.
window.Vale = (() => {
  // Texture detail uses its own stream so changing the brush count never moves a house.
  function brush(seed) {
    return () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296);
  }
  function dab(g,x,z,w,h,color,angle=0) {
    g.fillStyle=color;
    g.beginPath(); g.ellipse(x,z,w,h,angle,0,Math.PI*2); g.fill();
  }
  function lanes(g,m,radius) {
    const rand=brush(781), half=m.laneHalf;
    const roads=[];
    for(const lane of m.lanes) for(const vertical of [false,true]){
      const points=[];
      for(let i=-radius;i<=radius;i+=.5){
        const drift=.16*Math.sin(i*.34+lane)+.11*Math.sin(i*.72);
        points.push([i,drift,.14*Math.sin(i*.89)+rand()*.21]);
      }
      roads.push({lane,vertical,points});
    }
    // Paint each layer across all streets before the next, keeping junctions open.
    for(const [width,color] of [[.7,'#99834f48'],[.39,'#89734270'],[.12,'#88633e'],[-.12,'#a97f51'],[-.4,'#b58d5e']]){
      for(const {lane,vertical,points} of roads){
        g.save();
        if(vertical) g.transform(0,1,1,0,0,0);
        g.translate(0,lane);
        g.beginPath();
        for(const [x,d,t] of points) g.lineTo(x,d+half+width+t);
        for(let j=points.length-1;j>=0;j--){
          const [x,d,t]=points[j];
          g.lineTo(x,d-half-width-t*.7);
        }
        g.closePath(); g.fillStyle=color; g.fill(); g.restore();
      }
    }
    for(const {lane,vertical,points} of roads){
      g.save();
      if(vertical) g.transform(0,1,1,0,0,0);
      g.translate(0,lane);
      for(const [x,d,t] of points){
        const crossing=m.lanes.some(l=>Math.abs(x-l)<2.6);
        if(!crossing){
          dab(g,x,d,.55+rand(),.15+rand()*.32,'#79723942');
          for(const s of [-1,1]){
            const edge=d+s*(half+t);
            dab(g,x,edge+s*.26,.23+rand()*.45,.08+rand()*.26,'#63804485');
            for(let i=0;i<4;i++){
              const u=x+rand()*.5,v=edge+s*(rand()*.94-.53),r=.035+rand()*.105;
              dab(g,u,v+.06,r*1.4,r*.8,'#533f2c9e');
              dab(g,u,v,r*1.27,r*.77,i%2?'#c1ad80':'#998862',rand()-.5);
            }
          }
        }
        for(const s of [-1,1]){
          const rut=d*.72+s*(.89+.05*Math.sin(x*.62));
          const wear=.55+.45*Math.sin(x*.67+lane+s);
          dab(g,x,rut,.74,.34,'#d9ba8025');
          dab(g,x,rut,.42+wear*.22,.11+rand()*.06,crossing?'#75472b28':wear>.3?'#75472b59':'#75472b24');
          dab(g,x,rut+.17,.41,.055,'#ffe3a725');
        }
        for(let i=0;i<9;i++) dab(g,x+rand()*.5,d+(rand()-.5)*3.7,.04+rand()*.09,.045,i%2?'#65462848':'#ffdf9960');
      }
      g.restore();
    }
  }

  function bank(g){
    const rand=brush(974);
    g.save(); g.translate(46,-34); g.scale(1,11/18);
    for(const [r,color] of [[21.4,'#60863b62'],[20.5,'#86934caa'],[19.6,'#b39663'],[18.75,'#806a50']]){
      g.beginPath();
      for(let i=0;i<200;i++){
        const a=i*Math.PI/100;
        const radius=r+.42*Math.sin(9*a)+.22*Math.sin(19*a)+.2*rand();
        g.lineTo(Math.cos(a)*radius,Math.sin(a)*radius);
      }
      g.closePath();g.fillStyle=color;g.fill();
    }
    for(let i=0;i<1300;i++){
      const a=rand()*Math.PI*2,r=18+rand()*2.8;
      dab(g,r*Math.cos(a),r*Math.sin(a),.06+rand()*.19,.075,i%2?'#e3ce9380':'#52493673',a+1.57);
    }
    g.restore();
  }

  function floor(radius, random, paintSideRoads) {
    const size = window.DKCompactPreview ? 1024 : 2048, span = 172;
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d');
    g.scale(size / span, size / span); g.translate(span / 2, span / 2);
    g.fillStyle = '#456d47'; g.fillRect(-86,-86,172,172);
    for (let i=0; i<1900; i++) {
      const x=random()*172-86, z=random()*172-86, r=1+random()*6;
      const patch=g.createRadialGradient(x,z,0,x,z,r);
      patch.addColorStop(0,i%2?'#afc45288':'#153d4088'); patch.addColorStop(1,'#53624900');
      g.fillStyle=patch; g.fillRect(x-r,z-r,r*2,r*2);
    }
    // The old pilgrim road. Staggered, chipped flagstones on dark mortar.
    const stones=['#85857b','#788179','#929087','#8a8e85','#777c76'];
    function road() {
      const edge=brush(129);
      for(const s of [-1,1]) for(let x=-76;x<76;x+=.28){
        if(Math.abs(x)<9) continue;
        dab(g,x,s*3.65,.65,.25+edge()*.55,'#9270444b');
        dab(g,x,s*3.68,.42,.1+edge()*.26,'#50473273');
      }
      g.fillStyle='#586059';g.fillRect(-86,-3.65,172,7.3);
      for(let row=0;row<6;row++) for(let j=-43;j<44;j++){
        const x=j*2+(row%2)*1.0,y=-3.55+row*1.18,k=.08+random()*.22;
        g.fillStyle=stones[Math.floor(random()*stones.length)];
        g.beginPath();g.moveTo(x+k,y);g.lineTo(x+1.91,y+.04);g.lineTo(x+1.93,y+.91);
        g.lineTo(x+1.75,y+1.08);g.lineTo(x+.05,y+1.08);g.closePath();g.fill();
        g.strokeStyle='#c0b89a88';g.lineWidth=.07;g.beginPath();g.moveTo(x+k,y+.08);g.lineTo(x+1.85,y+.11);g.stroke();
      }
    }
    if(paintSideRoads)paintSideRoads(g);
    road();g.save();g.rotate(Math.PI/2);road();g.restore();
    // Sun court: concentric voussoirs, bronze inlay and eight compass points.
    g.fillStyle='#414f50';g.beginPath();g.arc(0,0,9.25,0,2*Math.PI);g.fill();
    for(let ring=0;ring<6;ring++){
      const inner=.15+ring*1.5,outer=inner+1.44,n=8+ring*6;
      for(let i=0;i<n;i++){
        const a=(i+(ring%2)*.5)*2*Math.PI/n,b=a+2*Math.PI/n;
        g.fillStyle=stones[Math.floor(random()*stones.length)];
        g.beginPath();g.arc(0,0,outer,a+.007,b-.007);g.arc(0,0,inner,b-.007,a+.007,true);g.closePath();g.fill();
      }
    }
    for(const r of [3.3,7.9,8.85,radius]){
      g.strokeStyle=r===radius?'#9c9470':'#c3a771';g.lineWidth=r===radius?.5:.13;
      g.beginPath();g.arc(0,0,r,0,2*Math.PI);g.stroke();
    }
    for(let i=0;i<8;i++){
      g.save();g.rotate(i*Math.PI/4);
      for(const side of [-1,1]){
        g.fillStyle=side<0?'#d0b776':'#566969';g.beginPath();g.moveTo(0,-6.5);
        g.lineTo(side*.7,-1.45);g.lineTo(0,-.65);g.closePath();g.fill();
      }
      g.restore();
    }
    for(let i=0;i<32000;i++){
      g.fillStyle=i%3?'#1f333120':'#ece0b832';g.fillRect(random()*172-86,random()*172-86,.08+random()*.16,.1);
    }
    bank(g);
    const tex=new THREE.CanvasTexture(c);tex.encoding=THREE.sRGBEncoding;tex.anisotropy=4;return tex;
  }
  function landmarks(scene,colliders,random){
    const batches=new Map(), tmp=new THREE.Object3D();
    const geo={stone:new THREE.BoxGeometry(1,1,1),peak:new THREE.IcosahedronGeometry(1,0),
      trunk:new THREE.CylinderGeometry(.72,1,1,7),pine:new THREE.ConeGeometry(1,1,8)};
    function put(key,x,y,z,w,h,d,color,az=0,tilt=0){
      tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.set(0,az,tilt,'YXZ');tmp.updateMatrix();
      if(!batches.has(key)) batches.set(key,[]); batches.get(key).push([tmp.matrix.clone(),color]);
    }
    // A broken arcade frames the court; keep the center and road crossings open.
    for(const [cx,cz,az] of [[-10,-10,0],[11,-10,.48],[-11,10,-.45]]){
      function block(x,y,w,h,d,col,tilt=0){put('stone',cx+x*Math.cos(az),y,cz-x*Math.sin(az),w,h,d,col,az,tilt);}
      for(const s of [-1,1]){
        block(s*2.55,.23,1.65,.46,1.8,0x696e69);
        for(let k=0;k<4;k++)block(s*2.55,.87+k*.83,k%2?1.04:1.16,.8,1.2,k%2?0x95978b:0x7c847b);
        block(s*2.55,3.84,1.52,.32,1.48,0xb0a88e);
        colliders.push({x:cx+s*2.55*Math.cos(az),z:cz-s*2.55*Math.sin(az),r:.75});
      }
      for(let i=0;i<11;i++){
        const a=(i+.5)*Math.PI/11;
        if(cx>0 && i>3 && i<9)continue;
        block(2.55*Math.cos(a),3.98+2.55*Math.sin(a),.81,.69,1.12,i===5?0xc0af87:0x939487,a-Math.PI/2);
      }
    }
    for(let i=0;i<76;i++){
      const a=random()*Math.PI*2,r=82+random()*27,h=7+random()*18;
      put('peak',Math.cos(a)*r,h*.15,Math.sin(a)*r,7+random()*9,h,8+random()*10,i%2?0x586b6d:0x737c79,a);
    }
    for(let i=0;i<110;i++){
      const x=random()*152-76,z=random()*152-76,s=.72+random()*.93;
      if(Math.hypot(x,z)<17||Math.abs(x)<5||Math.abs(z)<5||Math.hypot(x-46,z+34)<21||Math.hypot(x+52,z+48)<14)continue;
      put('trunk',x,.85*s,z,.32*s,1.7*s,.32*s,0x544238);
      for(let k=0;k<3;k++)put('pine',x,(2.3+k*.98)*s,z,(1.7-k*.35)*s,2.6*s,(1.7-k*.35)*s,[0x344c41,0x405d4a,0x56715a][k],k*.34);
      colliders.push({x,z,r:.38*s});
    }
    for(const [key,items] of batches){
      const mesh=new THREE.InstancedMesh(geo[key],new THREE.MeshStandardMaterial({roughness:.91,flatShading:true}),items.length);
      items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new THREE.Color(color));});
      mesh.castShadow=key!=='peak';mesh.receiveShadow=true;scene.add(mesh);
    }
  }
  return {floor,landmarks,lanes};
})();
