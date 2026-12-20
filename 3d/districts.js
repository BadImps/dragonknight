'use strict';
// World-space reservations include eaves and open courtyards. Only the
// individual walls, trees and fixtures below block the player's movement.
window.Districts = (() => {
  const sites = {
    highland: [[-46,15,12,8]],
    forge: [[46,42,5,10],[39,50,4,2]],
    desert: [[18,18,7.5,7],[46,-34,20,14]],
    stormwall: [[34,-12.6,8,5],[45,-34,3,15],[53,-13,4.8,4.8]],
    winterfell: [[-15,38,8,9],[10,-43,8,9]],
    castleville: [[-47,15,10,7]],
  };

  function build(root,m,pond,solids) {
    const batches = new Map(), smoke = [], lights = [];
    const wood = 0x693b28, oak = 0xb47240, iron = 0x293241, gold = 0xe6ad54;
    const stone = 0x797588, cream = 0xffebbc;
    const cube = new THREE.BoxGeometry();
    const orb = new THREE.IcosahedronGeometry(.5);
    const drum = new THREE.CylinderGeometry(.5,.5,1,10);
    const peak = new THREE.ConeGeometry(.5,1,6);
    const origin = new THREE.Object3D();
    let ox = 0, oz = 0;
    function at(x,z) { ox=x; oz=z; }
    const props=new Map(), mixers=[];
    const assets=window.GameMapAssets;
    function prop(key,x,z,h,rot=0,y=0) {
      if (!assets?.has(key)) return false;
      if (!props.has(key)) props.set(key,[]);
      props.get(key).push({x:ox+x,z:oz+z,h,rot,y});
      return true;
    }
    function animal(key,x,z,h,rot,action='Idle') {
      const mixer=assets?.animal(root,key,ox+x,oz+z,h,rot,action,mixers.length*.73);
      if (mixer) mixers.push(mixer);
      return !!mixer;
    }
    function part(geo,x,y,z,w,h,d,color,roll=0,yaw=0) {
      origin.position.set(ox+x,y,oz+z);
      origin.rotation.set(0,yaw,roll,'YXZ');
      origin.scale.set(w,h,d);
      origin.updateMatrix();
      if (!batches.has(geo)) batches.set(geo,[]);
      batches.get(geo).push([origin.matrix.clone(),new THREE.Color(color).convertSRGBToLinear()]);
    }
    const box = (...args) => part(cube,...args);
    const ball = (...args) => part(orb,...args);
    const round = (...args) => part(drum,...args);
    const cone = (...args) => part(peak,...args);
    const solid = (x,z,w,d) => solids.push({x:ox+x,z:oz+z,hx:w/2,hz:d/2});
    const chimney = (x,z,y) => smoke.push([ox+x,y,oz+z]);
    const glow = (x,y,z,w,h,d) => lights.push([ox+x,y,oz+z,w,h,d]);
    function lantern(x,z) {
      round(x,1.52,z,.16,3.04,.16,iron);
      round(x,.26,z,.48,.52,.48,stone);
      round(x,2.95,z,.62,.13,.62,gold);
      glow(x,3.34,z,.42,.72,.42);
      cone(x,3.93,z,.9,.55,.9,iron);
      ball(x,4.24,z,.2,.23,.2,gold);
      solid(x,z,.4,.4);
    }

    function farm() {
      at(-46,15);
      // A straw sentinel among the wheat, facing the southern approach.
      const x=-8.56;
      round(x,1.18,0,.14,2.36,.14,wood);
      box(x,2.12,0,2.34,.1,.1,wood);
      cone(x,1.91,0,1.06,1.28,.74,0x376886);
      ball(x,2.66,0,.68,.74,.65,0xe3ab62);
      for(const s of [-1,1]){
        box(x+s*.55,2.1,0,.8,.33,.34,0x376886,-s*.13);
        ball(x+s*.13,2.71,.29,.073,.095,.08,iron);
        for(let k=-1;k<=1;k++) box(x+s,2.08+k*.08,0,.33,.06,.08,gold,s*k*.21);
      }
      round(x,2.38,0,.63,.17,.63,0xbb3827);
      box(x+.44,2.27,.22,.59,.16,.08,0xbb3827,-.36);
      round(x,2.94,0,1.23,.1,1.23,gold);
      round(x,3.11,0,.69,.3,.69,0xc7873a);
      round(x,3.03,0,.72,.09,.72,wood);
      // Tall maize at the back, wheat and squash toward the lane.
      for(let i=0;i<6;i++) {
        const x=-10.8+i*1.12;
        box(x,.046,0,.98,.09,13,0x865032);
        if(assets?.has('wheat')){
          for(let j=0;j<6;j++) prop('maize',x,-6+j*.78,1.7+.15*Math.sin(i+j),i+j,.08);
          for(let j=0;j<25;j++) for(let k=-1;k<=1;k++)
            prop('wheat',x+k*.29+.06*Math.sin(j),-1.4+j*.24,1.12+.14*Math.sin(i*7+j+k),j+k,.08);
          for(let j=0;j<2;j++) prop('vines',x,5+j*1.1,.5,i*.35,.08);
          continue;
        }
        for(let j=0;j<23;j++){
          const z=-6+j*.55, h=.64+.15*Math.sin(i*13+j*7);
          box(x,h/2,z,.46,h,.39,0xa88832,.12);
          ball(x,h,z,.66,.48,.62,j%3 ? 0xf8c04f : 0xffdf82);
        }
      }
      if(prop('stable',7,-3,4.7)) solid(7,-3,8.7,6.1);
      for(const x of [-3, .55]) for(const z of [-5.7,-1.4]){
        solid(x,z,.52,.52);
        if(prop('orchard',x,z,5.1,x*.62)) continue;
        round(x,1.4,z,.45,2.8,.45,wood);
        for(const s of [-1,1]) ball(x+s*.71,3.35,z,2.95,2.85,3.55,s<0?0x587e30:0x81a638);
        ball(x,4.36,z,3.1,2.25,3.15,0x93b947);
        for(let j=0;j<12;j++){
          const a=j*Math.PI/6;
          ball(x+1.78*Math.cos(a),3.25+.32*Math.sin(a*3),z+1.33*Math.sin(a),.43,.45,.43,0xe63925);
        }
      }
      for(const z of [2,7]){
        for(let x=-4;x<=11;x+=2.5) box(x,.57,z,.2,1.14,.2,wood);
        for(const h of [.42,.9]) box(3.5,h,z,15,.16,.12,oak);
        solid(3.5,z,15,.18);
      }
      for(const x of [-4,11]){
        for(const h of [.42,.9]) box(x,h,4.5,.12,.16,5,oak);
        solid(x,4.5,.18,5);
      }
      for(const x of [9.3,10.1]) prop('hay',x,5.7,1.16);
      // Livestock roam the fenced pasture from villagers.js; keep clay stand-ins
      // only for builds without the animal rigs.
      if(assets?.has('cow') && assets?.has('donkey')) return;
      for(const [x,z,s] of [[-2,4,1],[1,5.4,-1],[4,3.7,1],[8,5,-1]]){
        ball(x,.85,z,1.7,1.27,1.08,0xfff5d8);
        ball(x+s*.76,.95,z,.69,.73,.66,0x423235);
        for(const u of [-1,1]) for(const v of [-1,1]){
          box(x+u*.44,.32,z+v*.26,.14,.64,.15,0x382a29);
          ball(x+s*.8,1.12,z+v*.37,.22,.16,.31,0x423235);
          ball(x+s*1.02,1.03,z+v*.18,.08,.08,.08,cream);
        }
      }
    }

    function foundry() {
      at(46,42);
      for(const z of [-5,2]){
        round(0,2,z,5,4,5,0x693c34);
        for(const h of [.25,2.65,3.89]) round(0,h,z,5.3,.32,5.3,iron);
        cone(0,5.45,z,5.05,3.3,5.05,0x9b5032);
        round(0,7.4,z,1.75,4,1.75,0x653930);
        for(const h of [6.4,8.75,9.4]) round(0,h,z,2.05,.27,2.05,iron);
        box(0,1.35,z+2.42,2.7,2.7,.55,iron);
        glow(0,1.19,z+2.72,2.13,2.05,.12);
        prop('hearth',0,z+2.97,1.62);
        for(let i=-2;i<=2;i++) box(i*.4,1.2,z+2.84,.11,2.2,.1,iron);
        chimney(0,z,9.6); solid(0,z,5,5.3);
        // Brass cog plates on the west-facing furnace walls.
        round(-2.49,2,z,2.32,.25,2.32,iron,Math.PI/2);
        round(-2.68,2,z,1.86,.19,1.86,oak,Math.PI/2);
        round(-2.79,2,z,1.41,.12,1.41,iron,Math.PI/2);
        for(let i=0;i<12;i++){
          const a=i*Math.PI/6;
          box(-2.69,2+Math.sin(a),z+Math.cos(a),.32,.24,.21,gold,-a,Math.PI/2);
          if(i<3) box(-2.87,2,z,1.62,.13,.11,oak,a*2,Math.PI/2);
        }
        round(-2.97,2,z,.54,.31,.54,gold,Math.PI/2);
      }
      for(let x=-11;x<=2;x+=.78) box(x,.045,8,.34,.09,2.3,wood);
      for(const z of [7.3,8.7]) box(-4.6,.12,z,13.55,.12,.14,0x8b8896);
      box(0,.055,5.45,1.5,.1,2.7,iron);
      glow(0,.115,5.45,1.14,.025,2.65);
    }

    function bazaar() {
      at(18,18);
      // Inlaid carpets running between the stalls.
      box(0,.016,0,14,.03,13,0x996342);
      for(let i=-3;i<=3;i++) for(let j=-3;j<=3;j++)
        box(i*2,.037,j*1.85,1.96,.035,1.81,(i+j)%2 ? 0xc5915d : 0xdba56b);
      box(0,.065,0,2.55,.03,13,0x902639);
      // Strings of glazed festival pennants above the shoppers' heads.
      for(const z of [-4.92,4.92]){
        for(const s of [-1,1]){
          round(s*2,3.84,z,.105,1.42,.105,wood);
          ball(s*2,4.6,z,.26,.32,.26,gold);
          box(s,4.29,z,2.06,.05,.05,wood,s*.2);
          for(let i=0;i<4;i++){
            const u=.24+i*.49;
            cone(s*u,3.96+u*.2,z,.46,.52,.08,[gold,0x118e90,cream,0xc23443][i],Math.PI);
          }
        }
      }
      for(const s of [-1,1]) box(s*1.1,.087,0,.095,.02,13,gold);
      for(let j=-4;j<=4;j++) {
        box(0,.091,j*1.42,.89,.02,.89,gold,0,Math.PI/4);
        box(0,.105,j*1.42,.57,.02,.57,0x186564,0,Math.PI/4);
      }
      for(const x of [-4,4]) for(const z of [-3,3]){
        const dye = (x*z>0) ? 0xad3242 : 0x087d83;
        for(const a of [-1,1]) for(const b of [-1,1]){
          round(x+a*2,1.58,z+b*1.92,.16,3.16,.16,wood);
          ball(x+a*2,3.24,z+b*1.92,.28,.38,.28,gold);
        }
        for(let i=-3;i<=3;i++){
          const color=i%2 ? dye : cream;
          for(const s of [-1,1]){
            box(x+s*1.16,3.48,z+i*.66,2.48,.09,.67,color,-s*.34);
            box(x+s*2.32,2.87,z+i*.66,.08,.42,.66,color);
            ball(x+s*2.32,2.69,z+i*.66,.11,.39,.66,color);
          }
        }
        box(x,1,z,3.7,.15,2.85,oak);
        box(x,.49,z,3.45,.96,2.65,dye);
        box(x,.78,z,3.51,.11,2.71,gold);
        for(let j=0;j<3;j++) for(let k=0;k<4;k++){
          const u=x+j-1,v=z+k*.6-.9;
          if(!prop(['pumpkin','apple','corn'][j],u,v,[.51,.39,.31][j],k*.12,1.08))
            ball(u,1.25,v,.69,.6,.61,[0xf4a531,0x95ae31,0xc64029][j]);
        }
        solid(x,z,4.15,4);
      }
      at(46,-34);
      // Keep palms on the sand, clear of the two crossing streets.
      const palms = [[-12,14.5],[-7,14],[5,14],[11,13],[-11,-11],[-5,-12]];
      palms.forEach(([x,z],i)=>prop(i%2?'palm':'dates',x,z,i%2?7:4.35,i*2.4));
      for(const [x,z] of palms) {
        ball(x,.05,z,3.8,.46,2.4,0x809944);
        solid(x,z,.55,.55);
      }
    }

    function lodge(x,z,snow) {
      at(x,z);
      const wall=snow ? 0x975438 : 0x50687c;
      solid(0,0,6.4,6.4);
      box(0,1.92,0,6.4,3.84,6.4,wall);
      for(let j=0;j<10;j++) box(0,.21+j*.39,0,6.58,.08,6.58,wood);
      for(const s of [-1,1]){
        for(const v of [-1,1]) box(s*3.18,2,v*3.18,.35,4,.35,wood);
        box(s*1.87,4.88,0,4.54,.32,7.75,wood,-s*.54);
        box(s*1.87,5.12,0,4.54,.28,7.8,snow ? 0xf1fbff : 0x28415a,-s*.54);
        for(const v of [-1,1]){
          box(s*2,2,v*3.32,1.34,1.54,.12,wood);
          glow(s*2,2,v*3.41,1.14,1.27,.09);
          box(s*2,2,v*3.48,.085,1.4,.09,wood);
          box(s*2,2,v*3.48,1.25,.085,.09,wood);
        }
      }
      for(let i=0;i<8;i++) box(0,3.95+i*.28,0,6.45-i*.79,.29,6.41,wall);
      box(0,1.31,3.34,1.8,2.62,.26,wood);
      for(const h of [.28,2.28]) box(0,h,3.49,1.78,.15,.09,iron);
      ball(.56,1.15,3.55,.19,.19,.19,gold);
      if(snow){
        // Cross-braced gable with a carved stag crest and split shutters.
        for(const s of [-1,1]){
          box(s*1.52,4.85,3.37,3.64,.18,.22,wood,-s*.54);
          box(s*1.44,3.83,3.35,3.2,.18,.19,wood);
          box(s*.47,4.69,3.58,.9,.105,.11,cream,s*.47);
          for(let i=0;i<3;i++)
            cone(s*(.4+.28*i),4.91+i*.13,3.58,.135,.66,.12,cream,-s*.25);
          for(const k of [-1,1]){
            box(s*2+k*.89,2,3.35,.39,1.49,.13,0x255564);
            for(const y of [1.5,2.5]) box(s*2+k*.89,y,3.43,.4,.08,.06,iron);
          }
        }
        box(0,4.38,3.46,.8,.8,.21,wood,Math.PI/4);
        ball(0,4.4,3.61,.49,.72,.38,cream);
        ball(0,4.22,3.79,.21,.18,.14,iron);
        box(1.8,5.7,-1.25,1,3.6,1,stone);
        box(1.8,7.56,-1.25,1.25,.28,1.25,0xf1fbff);
        chimney(1.8,-1.25,7.7);
        for(let i=-4;i<=4;i++){
          const length=.55+.2*Math.cos(i);
          cone(i*.77,6.08-Math.abs(i)*.46-length/2,3.78,.18,length,.18,0xcdeaff,Math.PI);
        }
        for(let i=0;i<6;i++) box(0,.045,3.94+i*.91,2.38,.085,.85,0x98a7ae);
        lantern(2.4,5.4);
        for(const dx of [-.4,.4]) for(let j=0;j<3;j++)
          round(-4.4+dx,.35+j*.69,1,.72,3.5,.72,oak,Math.PI/2,Math.PI/2);
        solid(-4.4,1,1.5,3.5);
        box(-4.4,2.11,1,1.68,.18,3.62,0xf1fbff);
      } else {
        box(0,1.65,-3.32,2.54,3.3,.19,wood);
        for(const h of [.35,2.85]) box(0,h,-3.45,2.54,.16,.1,iron);
        box(0,1.6,-3.44,.08,3.2,.1,iron);
        box(0,3.63,-3.81,3.1,.18,1.28,0x294057);
        box(0,.077,-4,3.2,.15,1.56,oak);
      }
    }

    function harbour() {
      for(const x of [30,38]) lodge(x,-13.65,false);
      at(53,-13);
      if(prop('cart',-2,-1.45,2.15)) solid(-2,-1.45,1.24,2.5);
      // Open-backed quay stall: clear service aisle on the east, facing the avenue.
      for(const x of [.85,3.05]) for(const z of [-3.64,-.36]){
        round(x,1.43,z,.14,2.86,.14,wood);
        solid(x,z,.16,.16);
      }
      for(let i=-3;i<=3;i++){
        const z=-2+i*.51, dye=i%2 ? 0xb6392d : cream;
        box(1.95,2.78,z,2.86,.09,.515,dye,.16);
        box(.55,2.39,z,.09,.36,.515,dye);
      }
      box(1.19,.48,-2,.76,.96,3.24,wood);
      box(1.19,.97,-2,.86,.1,3.3,oak);
      solid(1.19,-2,.86,3.3);
      for(let i=-2;i<=2;i++) prop(i<0?'apple':'corn',1.19,-2+i*.56,.34,0,1.02);
      for(const x of [1,2,3]) prop('hay',x,.1,1.4);
      lantern(3.6,3.5);
      at(34,-12.6);
      for(const x of [-7,0,7]) lantern(x,4.3);
      for(const x of [-6,-2,2,6]) for(let i=0;i<2;i++){
        box(x,.49+i*.96,3,.96,.95,.96,oak);
        box(x,.49+i*.96,3.5,1.24,.1,.08,wood,.76);
        if (!i) solid(x,3,1,1);
      }
      // Continue the eastern avenue across the water with a level deck.
      at(45,-34);
      // The beacon stands on a rock within the existing deep-water exclusion.
      const bx=-9,bz=-1;
      round(bx,.34,bz,5.6,.85,5.6,stone);
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5;
        ball(bx+2.51*Math.sin(a),.39,bz+2.51*Math.cos(a),1.73,1.2+.5*Math.cos(3*a),1.7,0x50566a);
      }
      for(let i=0;i<5;i++) round(bx,1.45+1.4*i,bz,3.65-.25*i,1.42,3.65-.25*i,i%2?0xb83632:cream);
      for(const i of [0,2,4]){
        const y=1.45+1.4*i, r=1.825-.125*i;
        for(const a of [0,Math.PI*.4,Math.PI*.8,Math.PI*1.2,Math.PI*1.6]){
          const dx=Math.sin(a),dz=Math.cos(a);
          box(bx+dx*r,y,bz+dz*r,.42,.86,.14,iron,0,a);
          box(bx+dx*(r+.08),y,bz+dz*(r+.08),.19,.56,.05,gold,0,a);
        }
      }
      round(bx,7.85,bz,3.96,.32,3.96,iron);
      round(bx,8.09,bz,2.41,.21,2.41,gold);
      glow(bx,8.99,bz,1.47,1.65,1.47);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6,dx=Math.sin(a),dz=Math.cos(a);
        round(bx+dx*1.83,8.39,bz+dz*1.83,.08,.87,.08,iron);
        box(bx+dx*1.77,8.82,bz+dz*1.77,1,.09,.09,iron,0,a);
        if(!(i%2)) round(bx+dx*1.1,9,bz+dz*1.1,.14,1.88,.14,iron);
      }
      round(bx,9.88,bz,2.85,.21,2.85,iron);
      cone(bx,10.67,bz,3.32,1.54,3.32,0xa53026);
      round(bx,11.47,bz,.12,1.35,.12,iron);
      ball(bx,12.17,bz,.32,.39,.32,gold);
      pond.bridge = {x:ox,half:2.25};
      for(let i=-20;i<=20;i++) box(0,.085,i*.6,5.05,.16,.595,i%2 ? oak : 0x97603f);
      for(const s of [-1,1]){
        box(s*2.4,1.1,0,.19,.19,23.9,wood);
        box(s*2.4,.55,0,.13,.12,23.9,wood);
        solid(s*2.4,0,.24,23.9);
        for(let z=-12;z<=12;z+=3){
          box(s*2.4,.63,z,.32,1.45,.32,wood);
          box(s*2.4,1.38,z,.4,.12,.4,gold);
          if(z%12===0) lantern(s*2.4,z);
        }
      }
    }

    const ravens=[];
    function memorial() {
      at(-47,15);
      // Original cut-paper silhouettes circling the memorial.
      const wings=new THREE.BufferGeometry();
      wings.setAttribute('position',new THREE.Float32BufferAttribute([
        0,0,.3, -.92,.12,-.16, -.43,0,-.25,
        0,0,.3, -.43,0,-.25, 0,0,-.19,
        0,0,.3, .92,.12,-.16, .43,0,-.25,
        0,0,.3, .43,0,-.25, 0,0,-.19,
        0,0,.54, -.14,0,-.48, .14,0,-.48
      ],3));
      const feathers=new THREE.MeshBasicMaterial({color:0x15131f,side:THREE.DoubleSide});
      for(let i=0;i<4;i++){
        const bird=new THREE.Mesh(wings,feathers);
        bird.name='raven';
        ravens.push(bird);
        root.add(bird);
      }
      for(const s of [-1,1]){
        box(s*8,.42,0,1.3,.85,12,0x264e3e);
        solid(s*8,0,1.3,12);
        for(let j=-5;j<=5;j++) {
          ball(s*8,.98,j,1.65,1.03,1.67,0x366048);
          ball(s*7.47,1.33,j,.45,.35,.42,j%2 ? 0xca608b : cream);
        }
        for(const x of [2.6,5.6]) for(const z of [-4,0,4]){
          box(s*x,.12,z,1.52,.24,2.52,stone);
          box(s*x,.84,z-.99,1.19,1.6,.33,0x514e60);
          ball(s*x,1.6,z-.99,1.27,.93,.35,0x514e60);
          box(s*x,1.16,z-.8,.13,.87,.09,cream);
          box(s*x,1.33,z-.8,.55,.12,.09,cream);
          solid(s*x,z-.99,1.2,.34);
        }
        // Winged guardians flanking the central garden walk.
        const x=s*3.55;
        box(x,1,6,1.7,2,1.65,stone);
        box(x,2,6,2,.28,2,0xa495a2);
        ball(x,2.93,6,1.47,2,1.36,iron);
        ball(x,3.68,6.45,1.41,1.26,1.13,stone);
        box(x,3.42,7,.87,.38,.49,iron);
        for(const t of [-1,1]){
          cone(x+t*.47,4.29,6.45,.4,.86,.41,stone,-t*.27);
          glow(x+t*.27,3.79,6.95,.15,.09,.14);
          for(let i=0;i<3;i++) cone(x+t*(.77+i*.31),3.4-i*.22,5.78,.81,2.53-i*.27,.46,stone,-t*.64);
        }
        solid(x,6,1.8,1.8);
      }
      for(let j=-5;j<=5;j++) box(0,.035,j*1.27,3,.07,1.21,j%2 ? 0x948590 : 0x827989);
      for(const s of [-1,1]) {
        lantern(s*1.86,-5.76);
        // Tracery spans the existing end lanterns, above the garden walk.
        box(s*1.86,2.4,-6.08,.32,4.8,.32,stone);
        cone(s*1.86,5.48,-6.08,.77,2.14,.77,iron);
        for(const h of [.44,3.95,4.67]) box(s*1.86,h,-6.08,.56,.23,.56,0xb8a89b);
        box(s*.93,5.82,-6.08,3.36,.29,.34,stone,-s*.98);
        box(s*.93,4.57,-6.08,2.02,.21,.39,iron);
        box(s*1.3,4.01,-6.08,1.59,.16,.21,iron,-s*.785);
        for(let j=-2;j<=2;j++) {
          cone(s*8,2.15,j*2.45,1.66,4.45,.96,0x193d39);
          cone(s*8,3.08,j*2.45,1.29,3.93,.8,0x295547);
        }
      }
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        box(.77*Math.sin(a),5.51+.77*Math.cos(a),-6.08,.43,.14,.24,gold,-a);
        if(i<6) box(0,5.51,-6.08,1.54,.08,.16,iron,a);
      }
      glow(0,5.51,-6.08,.44,.44,.28);
    }

    switch(m.kind){
      case 'grass': farm(); break;
      case 'ember': foundry(); break;
      case 'sand': bazaar(); break;
      case 'city': harbour(); break;
      case 'snow':
        lodge(-15,38,true);
        lodge(10,-43,true);
        break;
      case 'gothic': memorial(); break;
    }
    for(const [key,items] of props) assets.place(root,key,items,{shadow:key!=='wheat'});
    function batch(geo,items,material,name) {
      const mesh=new THREE.InstancedMesh(geo,material,items.length);
      mesh.name=name;
      mesh.castShadow=mesh.receiveShadow=!material.isMeshBasicMaterial;
      items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)});
      root.add(mesh);
      return mesh;
    }
    for(const [geo,items] of batches) batch(geo,items,new THREE.MeshStandardMaterial({roughness:.9}),'district-'+m.id);
    const matrix=new THREE.Matrix4();
    let lamps,clouds;
    if(lights.length) lamps=batch(new THREE.BoxGeometry(),lights.map(([x,y,z,w,h,d])=>
      [matrix.makeScale(w,h,d).setPosition(x,y,z).clone(),new THREE.Color(0xffb438)]),
      new THREE.MeshBasicMaterial(),'district-light');
    const plume=assets?.info('plume');
    if(smoke.length) {
      clouds=new THREE.InstancedMesh(plume ? plume.parts[0].geometry.clone() : orb,new THREE.MeshBasicMaterial({
        transparent:true,depthWrite:false,opacity:.34,color:m.kind==='snow'?0xe3e9ef:0x423644
      }),smoke.length*7);
      clouds.name='chimney-smoke';
      root.add(clouds);
    }
    let previous=0;
    return time=>{
      const delta=Math.max(0,Math.min(time-previous,.1));
      previous=time;
      for(const mixer of mixers) mixer.update(delta);
      ravens.forEach((bird,i)=>{
        const a=time*.46+i*1.61;
        bird.position.set(-47+7*Math.sin(a),7+i*.54+.44*Math.sin(a*3),15+7*Math.cos(a));
        bird.rotation.set(0,a+Math.PI/2,.28,'YXZ');
        bird.scale.y=1+3.2*Math.sin(time*7+i);
      });
      if(lamps && m.kind==='ember') lamps.material.color.setRGB(1,.45+.19*Math.sin(time*9),.12);
      if(!clouds) return;
      smoke.forEach(([x,y,z],i)=>{
        for(let j=0;j<7;j++){
          const phase=(time*.27+j/7+i*.31)%1;
          const size=(.6+phase*1.9)*Math.min(1,(1-phase)*5)/(plume ? plume.height*.52 : 1);
          clouds.setMatrixAt(i*7+j,matrix.makeScale(size,size*.85,size)
            .setPosition(x+phase*phase*(3+3*(root.userData.gust||0)),y+phase*6,z+.3*Math.sin(phase*8)));
        }
      });
      clouds.instanceMatrix.needsUpdate=true;
    };
  }
  return {build,sites};
})();
