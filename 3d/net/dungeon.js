'use strict';
// One instanced stone vault, relit for each chamber. Its edge matches the simulation.
window.buildVault = function(scene,id) {
  const root=new THREE.Group(), dummy=new THREE.Object3D();
  const blocks=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshToonMaterial({gradientMap:Toon.init()}),600);
  let count=0;
  function brick(x,y,z,w,h,d,angle,color){
    dummy.position.set(x,y,z);dummy.rotation.y=angle;dummy.scale.set(w,h,d);dummy.updateMatrix();
    blocks.setMatrixAt(count,dummy.matrix);blocks.setColorAt(count++,new THREE.Color(color).convertSRGBToLinear());
  }
  for(let i=-9;i<=9;i++)for(let j=-9;j<=9;j++){
    if(Math.hypot(i,j)<9)brick(i*2,-.24,j*2,1.97,.48,1.97,0,[0x524557,0x56495c,0x4a4054,0x5c5165][Math.abs(i*17+j*11+i*j)%4]);
  }
  const glow=new THREE.MeshBasicMaterial({color:0xff9657});
  const gem=new THREE.OctahedronGeometry(.48);
  for(let row=0;row<4;row++)for(let i=0;i<40;i++){
    const a=(i+(row%2)*.5)*Math.PI/20,s=Math.sin(a),c=Math.cos(a);
    if(c>.15 && row>0)continue;
    brick(s*16.55,.55+row*1.1,c*16.55,2.56,1.06,1,a,row===3?0x85624d:0x443946);
    if(row===0 && i%4===0){
      brick(s*16.3,2,c*16.3,1.4,4,1.5,a,0x373444);
      brick(s*16.3,4,c*16.3,1.7,.5,1.7,a,0xb08755);
      const flame=new THREE.Mesh(gem,glow);flame.scale.y=1.7;flame.position.set(s*16.3,5,c*16.3);root.add(flame);
    }
  }
  // Inlaid sun compass and broken concentric brass tracks.
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16,s=Math.sin(a),c=Math.cos(a);
    const long=i%4===0;
    brick(s*4.65,.008,c*4.65,long?.32:.15,.014,long?1.9:.65,a,0xe7b572);
    brick(s*11.55,.008,c*11.55,.28,.014,.6,a,0xe7b572);
    if(long){
      brick(s*8,.009,c*8,1.25,.016,1.25,a+Math.PI/4,0xd6a467);
      brick(s*8,.02,c*8,.98,.012,.98,a+Math.PI/4,0x282337);
      brick(s*8,.03,c*8,.48,.012,.48,a+Math.PI/4,0xf4bd6b);
      brick(s*1.8,.01,c*1.8,.24,.017,3.5,a,0xc99664);
    }
  }
  blocks.count=count;blocks.receiveShadow=true;root.add(blocks);
  for(const radius of [4,12,15.8]){
    const rune=new THREE.Mesh(new THREE.RingGeometry(radius-.09,radius,48),glow);
    rune.rotation.x=-Math.PI/2;rune.position.y=.02;root.add(rune);
  }
  scene.add(root);scene.background=new THREE.Color(0x170e20);
  return {id,root,palette:GameMaps.MAPS.find(m=>m.id===id),update(time){
    glow.color.setHex([0xff824b,0x50eaff,0xe27aff][this.chamber-1]||0xff824b);
    glow.color.multiplyScalar(.8+.15*Math.sin(time*3));
  }};
};
