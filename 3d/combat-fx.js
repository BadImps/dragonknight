'use strict';
// Presentation only. The simulation owns strike timing, damage and dash targets.
window.CombatFX = (() => {
  const ice = 0x55deff, fire = 0xff6026, gold = 0xffc14a;
  const TAU = 2*Math.PI;
  const SPEC_HEX = {
    paladin: 0xffd36a, classic: 0xffd36a,
    darkknight: 0xc94bff,
    warlord: 0xff9a3c, auric: 0xff9a3c,
    berserker: 0xff5c38,
    nightblade: 0xb388ff, auricf: 0xb388ff,
    venomblade: 0x5df28f,
    beastmaster: 0x7dd3fc, scout: 0x7dd3fc,
    sharpshooter: 0xffe066,
    archmage: 0x7ef2c6, sentinel: 0x7ef2c6,
    pyromancer: 0xff7b3a,
  };
  const specHex = id => SPEC_HEX[id] || gold;
  const dragonColors={dragon:0xd975ff,wyrm:0xff6a24,sandKing:0xffc24a,storm:0x42efff,ice,black:0xff174e};
  const element = type => dragonColors[type] ?? fire;

  function create(scene, camera) {
    // A single dynamic triangle batch. Reserve space for telegraphs by drawing
    // them first; under heavy load it is the decorative sparks that drop out.
    const capacity = 12288;
    const geo = new THREE.BufferGeometry();
    const xyz = new THREE.BufferAttribute(new Float32Array(capacity*3),3);
    const rgba = new THREE.BufferAttribute(new Uint8Array(capacity*4),4,true);
    const halo = new THREE.BufferAttribute(new Int8Array(capacity*2),2);
    geo.setAttribute('halo',halo.setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('position',xyz.setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('tint',rgba.setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.Mesh(geo,new THREE.ShaderMaterial({
      side:THREE.DoubleSide, transparent:true, depthWrite:false,
      vertexShader:`attribute vec4 tint; attribute vec2 halo; varying vec4 ink; varying vec2 offset;
        void main(){ink=tint;offset=halo;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec4 ink; varying vec2 offset;
        void main(){float f=max(0.,1.-dot(offset,offset));gl_FragColor=vec4(ink.rgb,ink.a*f*f*f);}`
    }));
    mesh.name='combat-strokes';
    mesh.frustumCulled=false;
    mesh.renderOrder=50;
    mesh.visible=false;
    scene.add(mesh);
    const right=new THREE.Vector3(), up=new THREE.Vector3();
    const scratch=Array.from({length:12},()=>new THREE.Vector3());
    const sparks=[], events=[], decals=[], flashes=new Map();
    let count=0, reduced=false;
    function vertex(p,c,a){
      xyz.setXYZ(count,p.x,p.y,p.z);
      halo.setXY(count,0,0);
      rgba.setXYZW(count++,c>>>16,(c>>8)&255,c&255,255*a);
    }
    function quad(a,b,c,d,color,alpha,end=alpha){
      if(count+6>capacity)return;
      vertex(a,color,alpha);vertex(b,color,alpha);vertex(c,color,end);
      vertex(a,color,alpha);vertex(c,color,end);vertex(d,color,end);
    }
    function ring(x,y,z,r,width,color,alpha){
      const [a,b,c,d]=scratch;
      const inner=Math.max(0,r-width);
      a.set(x,y,z+inner); b.set(x,y,z+r);
      for(let i=1;i<=36;i++){
        const u=Math.sin(i*TAU/36),v=Math.cos(i*TAU/36);
        c.set(x+r*u,y,z+r*v);d.set(x+inner*u,y,z+inner*v);
        quad(a,b,c,d,color,alpha);a.copy(d);b.copy(c);
      }
    }
    // Tapered billboards are built in the camera plane, even for head-on hits.
    function flare(x,y,z,r,angle,color,alpha,aspect){
      const [a,b,c,d,u,v]=scratch;
      const s=Math.sin(angle),t=Math.cos(angle);
      u.copy(right).multiplyScalar(t*r).addScaledVector(up,s*r);
      v.copy(up).multiplyScalar(t*r*aspect).addScaledVector(right,-s*r*aspect);
      a.set(x,y,z).add(u);b.set(x,y,z).add(v);
      c.set(x,y,z).sub(u);d.set(x,y,z).sub(v);
      quad(a,b,c,d,color,alpha);
    }
    // Soft light in the existing triangle batch, without a full-screen bloom pass.
    function glow(x,y,z,r,color,alpha){
      if(reduced||count+6>capacity)return;
      const [a,b,c,d]=scratch;
      a.set(x,y,z).addScaledVector(right,-r).addScaledVector(up,-r);
      b.copy(a).addScaledVector(right,2*r);
      c.copy(b).addScaledVector(up,2*r);
      d.copy(a).addScaledVector(up,2*r);
      const base=count;
      quad(a,b,c,d,color,alpha);
      halo.setXY(base,-1,-1);halo.setXY(base+1,1,-1);halo.setXY(base+2,1,1);
      halo.setXY(base+3,-1,-1);halo.setXY(base+4,1,1);halo.setXY(base+5,-1,1);
    }
    function burst(x,y,z,color,n=10,speed=7){
      const total=reduced?Math.min(3,n):n;
      for(let i=0;i<total && sparks.length<144;i++){
        const a=TAU*(i+Math.random()*.6)/total, s=speed*(.35+.65*Math.random());
        sparks.push({x,y,z,vx:Math.cos(a)*s,vz:Math.sin(a)*s,vy:1+Math.random()*4,
          life:.22+Math.random()*.28,color:i%4?color:0xfffadc,angle:a});
      }
    }
    function emit(event){
      if(events.length===32) events.shift();
      event.age=0;
      events.push(event);
    }
    function impact(x,y,z,color=gold,large=false){
      emit({x,y,z,color,duration:large?.48:.22,large});
      burst(x,y,z,color,large?32:9,large?10:6);
    }
    function strike(x,z,facing,range,weapon,combo=0,tint=null){
      const heavy=weapon==='greataxe'||weapon==='greatsword';
      const dual=weapon==='dual-knives';
      const color=tint||(dual?0xcb87ff:heavy?0xff9237:0x52e6ff);
      emit({x,z,facing,range,dual,heavy,combo,color,duration:heavy?.31:dual?.18:.24});
      if(heavy)ringEvent(x+Math.sin(facing)*range*.75,z+Math.cos(facing)*range*.75,color);
    }
    // Persistent fading ground scar/rune left by heavy AoE ultimates.
    function decal(x,z,radius,color=gold,duration=7,kind='scorch'){
      if(decals.length>=12) decals.shift();
      decals.push({x,z,r:Math.max(1.5,radius),color,age:0,duration:Math.max(1,duration),kind});
    }
    function drawDecals(dt){
      const [a,b,c,d]=scratch;
      for(let i=decals.length-1;i>=0;i--){
        const dc=decals[i];
        dc.age+=dt;
        const t=dc.age/dc.duration;
        if(t>=1){decals.splice(i,1);continue}
        const fade=t<.12 ? t/.12 : Math.pow(1-(t-.12)/.88,1.5);
        const r=dc.r*(t<.08 ? .65+.35*(t/.08) : 1);
        // Outer etched ring + subtle inner runic ring
        ring(dc.x,.14,dc.z,r,.24,dc.color,.42*fade);
        ring(dc.x,.14,dc.z,r*.68,.11,0xfff2cc,.26*fade);
        // 8 radial fissure/rune spokes radiating from center
        const segs=8;
        const rot=dc.kind==='archmage'||dc.kind==='darkknight'||dc.kind==='paladin' ? dc.age*.09 : 0;
        for(let s=0;s<segs;s++){
          const ang=rot+(s/segs)*TAU;
          const u=Math.sin(ang),v=Math.cos(ang);
          const inner=r*.24, outer=r*.96, w=.11;
          a.set(dc.x+u*inner-v*w,.13,dc.z+v*inner+u*w);
          b.set(dc.x+u*inner+v*w,.13,dc.z+v*inner-u*w);
          c.set(dc.x+u*outer+v*w*.35,.13,dc.z+v*outer-u*w*.35);
          d.set(dc.x+u*outer-v*w*.35,.13,dc.z+v*outer+u*w*.35);
          quad(a,b,c,d,s%2?dc.color:0xfff6dc,.22*fade,.04*fade);
        }
        // Soft center pool glow on ground plane
        const pr=r*.55;
        a.set(dc.x-pr,.12,dc.z-pr);b.set(dc.x+pr,.12,dc.z-pr);
        c.set(dc.x+pr,.12,dc.z+pr);d.set(dc.x-pr,.12,dc.z+pr);
        const base=count;
        quad(a,b,c,d,dc.color,.26*fade);
        if(count===base+6){
          halo.setXY(base,-1,-1);halo.setXY(base+1,1,-1);halo.setXY(base+2,1,1);
          halo.setXY(base+3,-1,-1);halo.setXY(base+4,1,1);halo.setXY(base+5,-1,1);
        }
      }
    }
    // Persistent ground/body cues for burning, chilled, exposed, and bleeding foes.
    function afflictions(e,time=0){
      const r=Math.max(.75,(e.r||.8)*1.18);
      const y=e.boss?2.4:1.5;
      if(e.burn){
        const pulse=.55+.25*Math.sin(time*11+(e.x||0));
        ring(e.x,.18,e.z,r,.09,0xff6a24,pulse*.8);
        if(!reduced){
          const a=time*4.2+(e.z||0);
          flare(e.x+Math.cos(a)*r*.65,y*.55+((time*2.2)%1)*.9,e.z+Math.sin(a)*r*.65,.28,a,0xffa13d,.85,.45);
          flare(e.x+Math.cos(a+Math.PI)*r*.55,y*.35+(((time*2.2)+.5)%1)*.85,e.z+Math.sin(a+Math.PI)*r*.55,.22,a,0xffe48a,.75,.5);
        }
      }
      if(e.chilled>0){
        const pulse=.6+.2*Math.sin(time*5+(e.z||0));
        ring(e.x,.17,e.z,r*1.06,.11,0x5eeaff,pulse*.78);
        if(!reduced){
          const a=-time*2.1+(e.x||0);
          flare(e.x+Math.cos(a)*r*.85,y*.65,e.z+Math.sin(a)*r*.85,.32,.78,0xc4f8ff,.82,.4);
          flare(e.x+Math.cos(a+Math.PI)*r*.85,y*.65,e.z+Math.sin(a+Math.PI)*r*.85,.28,-.78,0x5eeaff,.78,.4);
        }
      }
      if(e.exposed>0){
        const pulse=.5+.3*Math.sin(time*8+(e.x||0));
        ring(e.x,.2,e.z,r*1.16,.08,0xd07aff,pulse*.85);
        flare(e.x,y+1.15,e.z,.36,Math.PI/4,0xe3a8ff,.85,.55);
      }
      if(e.bleed && !reduced){
        const a=time*3.2+(e.x||0);
        flare(e.x+Math.sin(a)*r*.4,y*.6-((time*1.6)%1)*.65,e.z+Math.cos(a)*r*.4,.2,.3,0xff476f,.72,.35);
      }
    }
    function ringEvent(x,z,color){
      emit({x,z,color,duration:.32,ground:true});
    }
    function cut(e,t,side){
      const [a,b,c,d]=scratch;
      const fade=Math.min(1,(1-t)*1.65);
      const head=reduced?1:Math.min(1,.38+t*2.1);
      const tail=reduced?0:Math.max(0,(t-.28)*1.28);
      for(let layer=0;layer<3;layer++){
        for(let i=0;i<=24;i++){
          const f=tail+(head-tail)*i/24;
          const angle=e.facing+side*(f-.5)*(e.dual?1.98:2.46);
          const u=Math.sin(angle),v=Math.cos(angle);
          const curve=Math.sin(Math.PI*i/24);
          const r=e.range*(.65+.27*Math.sin(f*Math.PI))*(layer===2?.77:1);
          const w=curve*(layer===0?(e.heavy?.94:e.dual?.44:.72):layer===1?.16:.066);
          const y=1.28+(f-.5)*(e.combo===1?1.25:.46)+(e.dual?side*.26:0);
          c.set(e.x+u*r,y,e.z+v*r);d.set(e.x+u*(r-w),y-.2*w,e.z+v*(r-w));
          if(i)quad(a,b,c,d,layer===1?0xfffee9:e.color,fade*(layer===0?.69:1));
          a.copy(d);b.copy(c);
        }
      }
    }
    function flash(root,color,duration){
      root.traverse(o=>{
        const mat=o.material;
        if(!o.isMesh||!mat?.emissive)return;
        let f=flashes.get(mat);
        if(!f){
          f={base:mat.emissive.clone(),peak:new THREE.Color()};
          flashes.set(mat,f);
        }
        f.peak.setHex(color);f.life=f.duration=duration;
      });
    }
    function windup(e,player){
      const a=e.miniboss?e.attackAngle:Math.atan2(player.x-e.x,player.z-e.z);
      const r=e.r+player.r+.9, fill=1-e.strikeTime/(e.windup||.26);
      const move=e.special;
      if(move){
        if(move.radius){
          ring(move.x,.18,move.z,move.radius,.18,move.color,.95);
          ring(move.x,.17,move.z,move.radius*fill,move.radius,move.color,.22);
        }else{
          const [p,q,b,c]=scratch;
          for(const offset of move.shots){
            const u=Math.sin(a+offset),v=Math.cos(a+offset),len=move.range+5;
            p.set(e.x-.4*v,.19,e.z+.4*u);q.set(e.x+.4*v,.19,e.z-.4*u);
            b.copy(q);b.x+=len*u;b.z+=len*v;
            c.copy(p);c.x+=len*u;c.z+=len*v;
            quad(p,q,b,c,move.color,.22+.45*fill);
          }
        }
        return;
      }
      const [p,q,b,c]=scratch;
      for(let i=0;i<=16;i++){
        const angle=a+(i/16-.5)*(e.miniboss?1.64:1.35), u=Math.sin(angle), v=Math.cos(angle);
        b.set(e.x+r*u,.19,e.z+r*v);
        c.set(e.x+(r-.14)*u,.19,e.z+(r-.14)*v);
        if(i)quad(p,q,b,c,0xff4535,.48+.5*fill);
        p.copy(c);q.copy(b);
      }
    }
    const head=new THREE.Vector3();
    function dragon(e,player){
      const dash=e.dash, color=element(e.type);
      if(e.focusPhase==='charge'||e.focusPhase==='beam'){
        const u=Math.sin(e.beamAngle),v=Math.cos(e.beamAngle),length=GameProgress.beam.length;
        const [a,b,c,d]=scratch, half=GameProgress.beam.radius;
        const progress=e.focusPhase==='beam'?1:1-Math.max(0,e.focusTimer)/.9;
        a.set(e.x-v*half,.2,e.z+u*half);
        b.set(e.x+v*half,.2,e.z-u*half);
        c.set(e.x+u*length+v*half,.2,e.z+v*length-u*half);
        d.set(e.x+u*length-v*half,.2,e.z+v*length+u*half);
        quad(a,b,c,d,color,e.focusPhase==='beam'?.35:.1+.18*progress);
        for(const side of [-1,1]){
          const w=side*half;
          a.set(e.x+v*w,.22,e.z-u*w);
          b.set(e.x+v*(w-side*.12),.22,e.z-u*(w-side*.12));
          c.set(e.x+u*length+v*(w-side*.12),.22,e.z+v*length-u*(w-side*.12));
          d.set(e.x+u*length+v*w,.22,e.z+v*length-u*w);
          quad(a,b,c,d,color,.72);
        }
        const beat=.5+.5*Math.sin((.9-e.focusTimer)*Math.PI*10);
        for(let i=1;i<=8;i++){
          const t=length*i/9,w=.18+.3*beat;
          a.set(e.x+u*t-v*w,.23,e.z+v*t+u*w);
          b.set(e.x+u*t+v*w,.23,e.z+v*t-u*w);
          c.set(e.x+u*(t+.23)+v*w,.23,e.z+v*(t+.23)-u*w);
          d.set(e.x+u*(t+.23)-v*w,.23,e.z+v*(t+.23)+u*w);
          quad(a,b,c,d,0xfff0c4,.24+.56*beat);
        }
        return;
      }
      if(dash && dash.phase!=='waiting'){
        const dx=dash.targetX-e.x,dz=dash.targetZ-e.z;
        const distance=Math.hypot(dx,dz);
        const length=Math.min(distance,Math.max(24,e.speed*5)*(dash.phase==='warning'?.35:dash.time));
        const u=dx/(distance||1),v=dz/(distance||1);
        const x=e.x+u*length,z=e.z+v*length;
        const [a,b,c,d]=scratch, r=e.r, y=.21;
        const progress=dash.phase==='warning'?1-dash.time/.65:1;
        for(const s of [-1,1]){
          const edge=s*r;
          a.set(e.x+v*edge,y,e.z-u*edge);b.set(e.x,y,e.z);
          c.set(x,y,z);d.set(x+v*edge,y,z-u*edge);
          quad(a,b,c,d,color,.12,.31);
          b.copy(a);c.copy(d);
          b.x-=s*v*.12;b.z+=s*u*.12;c.x-=s*v*.12;c.z+=s*u*.12;
          quad(a,b,c,d,color,.85);
        }
        ring(x,y,z,r,.16,color,.94);
        ring(x,y,z,r*(1-progress),.09,0xfff3dc,.9);
        return;
      }
      const dx=player.x-e.x,dz=player.z-e.z, dist=Math.hypot(dx,dz);
      if(e.canShoot===false||e.fireCd>.55||dist>=40)return;
      const charge=1-Math.max(0,e.fireCd)/.55;
      const u=dx/(dist||1),v=dz/(dist||1);
      if(e.rig.head)e.rig.head.getWorldPosition(head);
      else head.set(e.x+2*u,3.2,e.z+2*v);
      const reach=e.type==='wyrm'?2.05:1.64;
      const x=head.x+u*reach,z=head.z+v*reach,y=head.y-.38;
      const radius=.41+.84*charge;
      glow(x,y,z,radius*2.65,color,.68);
      flare(x,y,z,radius*1.4,.32,color,.72,.47);
      flare(x,y,z,radius,1.9,color,.85,.45);
      flare(x,y,z,radius*.68,.32,0xffffdc,1,.65);
      for(let i=0;i<7;i++){
        const angle=i*TAU/7, d=2.2-1.35*charge;
        flare(x+Math.cos(angle)*d,y+Math.sin(angle)*d,z,.17,angle,color,.9,.45);
      }
      // Project the launch direction onto the floor even if the boss faces
      // away from the camera and its body occludes the charging mouth.
      const [a,b,c,d]=scratch;
      const end=Math.min(dist,36);
      for(const side of [-1,1]){
        const w=side*.54;
        a.set(e.x+w*v,.19,e.z-w*u);b.set(e.x,.19,e.z);
        c.set(e.x+end*u,.19,e.z+end*v);d.set(c.x+w*v,.19,c.z-w*u);
        quad(a,b,c,d,color,.09,.12+.23*charge);
      }
      ring(player.x,.21,player.z,.76+(1-charge)*1.28,.09,color,.42+.52*charge);
      for(let i=0;i<3;i++){
        const distance=2.7+i*1.35, cx=e.x+u*distance,cz=e.z+v*distance;
        for(const s of [-1,1]){
          a.set(cx+s*v*.57,.2,cz-s*u*.57);b.copy(a);
          c.set(cx+.6*u,.2,cz+.6*v);d.copy(c);
          b.x-=u*.22;b.z-=v*.22;c.x-=u*.22;c.z-=v*.22;
          quad(a,b,c,d,color,.54+.45*charge);
        }
      }
    }
    function aim(player,angle,range,progress){
      const u=Math.sin(angle),v=Math.cos(angle), color=progress>=1?0xfff5bd:0xff984e;
      const [a,b,c,d]=scratch;
      function point(p,t,w){
        return p.set(player.x+u*t+v*w,.38,player.z+v*t-u*w);
      }
      // Clip the whole indicator to the viewport, never its head alone.
      const start=scratch[4].set(player.x,.38,player.z).applyMatrix4(camera.matrixWorldInverse);
      const end=scratch[5].set(player.x+u*range,.38,player.z+v*range).applyMatrix4(camera.matrixWorldInverse);
      const projection=camera.projectionMatrix.elements;
      let tip=range;
      for(const sign of [-1,1]){
        for(const axis of ['x','y']){
          const scale=sign*projection[axis==='x'?0:5];
          const near=start[axis]*scale+.86*start.z, far=end[axis]*scale+.86*end.z;
          if(near<0 && far>0)tip=Math.min(tip, range*near/(near-far));
        }
      }
      {
        const ink=color, pad=0, w=.14;
        quad(point(a,1.25,-w),point(b,1.25,w),point(c,tip-.35,w),point(d,tip-.35,-w),ink,.2);
        for(const sign of [-1,1]){
          quad(point(a,tip-1.3-pad,sign*(.96+pad)),point(b,tip-.86+pad,sign*(.96+pad)),
            point(c,tip+pad,0),point(d,tip-.5-pad,0),ink,.2);
        }
      }
      ring(player.x,.2,player.z,1.28,.1,color,.5+.5*progress);
    }
    function trail(p){
      const arrow=p.kind==='crossbow'||p.kind==='knife', staff=p.kind==='staff';
      const u=p.mesh?.userData||{};
      const cu=p.mesh?.children?.[0]?.userData||{};
      const hasCustom3D=!!(u.orbParts||u.shardParts||u.starParts||u.tipFlare||u.spinArc||cu.orbParts||cu.starParts||cu.shardParts);
      const isAsh=p.kind==='wyrm';
      const color=p.color??(isAsh?0x2d2428:p.kind==='knife'?0xff5487:arrow?ice:staff?gold:element(p.kind));
      // Upgraded 3D projectiles (Ash smoke orb, Inferno/Fire orb, Ice shards, Arcane twin stars)
      // carry their own custom shaders, trails, and embers — only draw a clean floor ring beneath them
      // so legacy triangle wedges and front-blocking X-flares never cover up the real 3D model.
      if(hasCustom3D){
        if(p.owner==='enemy'||(!staff&&!arrow)){
          ring(p.x,.2,p.z,p.r*1.08,.11,isAsh?0x3a2e32:color,isAsh?.72:.86);
          ring(p.x,.19,p.z,p.r*1.48,.05,isAsh?0xff8a30:0xfff3cc,.42);
        }
        return;
      }
      const speed=Math.hypot(p.vx,p.vz)||1, dx=p.vx/speed,dz=p.vz/speed;
      const y=p.mesh.position.y, r=arrow?.18:p.r*.88;
      const length=Math.min(arrow?5.2:4.2,p.travelled);
      const [a,b,c,d]=scratch;
      for(let j=0;j<3;j++){
        const w=r*(j===0?1.25:.36),off=j===2?r*.72:0;
        a.set(p.x+dz*w,y+off,p.z-dx*w);b.set(p.x-dz*w,y+off,p.z+dx*w);
        c.set(p.x-dx*length,y+off,p.z-dz*length);
        d.copy(c);
        quad(a,b,c,d,j===1?0xfffbe3:color,j===0?.84:1,0);
      }
      if(arrow){
        glow(p.x,y,p.z,r*4.2,color,.46);
        flare(p.x,y,p.z,r*2.4,.5,0xffffff,.85,.32);
      }else{
        const front=scratch[6].set(p.x,y,p.z).addScaledVector(scratch[7].set(0,0,1)
          .applyQuaternion(camera.quaternion),r*1.25);
        glow(front.x,front.y,front.z,r*4.1,color,.72);
        flare(front.x,front.y,front.z,r*2.1,.48,color,.85,.58);
        flare(front.x,front.y,front.z,r*1.5,-.48,0xfffdda,1,.34);
        for(let i=0;i<8;i++){
          const f=(i/8+p.travelled*.24)%1, offset=Math.sin(i*2.4+p.travelled*.8)*r*(1.1+f);
          flare(p.x-dx*length*f+dz*offset,y+Math.cos(i*2.4)*r*.9,p.z-dz*length*f-dx*offset,
            r*(1-f)*.72,.78,i%2?color:0xfff6d0,.95,.48);
        }
        ring(p.x,.2,p.z,p.r*1.08,.11,color,.88);
        ring(p.x,.19,p.z,p.r*1.48,.05,0xfff3cc,.42);
      }
    }
    function update(dt,quiet=false){
      reduced=quiet;count=0;
      right.set(1,0,0).applyQuaternion(camera.quaternion);
      up.set(0,1,0).applyQuaternion(camera.quaternion);
      for(const [mat,f] of flashes){
        f.life-=dt;
        mat.emissive.copy(f.base).lerp(f.peak,Math.max(0,f.life/f.duration)*(quiet?.19:.64));
        if(f.life<=0)flashes.delete(mat);
      }
    }
    function finish(dt){
      drawDecals(dt);
      for(let i=events.length-1;i>=0;i--){
        const e=events[i], t=e.age/e.duration;
        if(t>=1){events.splice(i,1);continue}
        e.age+=dt;
        if(e.range){
          cut(e,t,!e.dual&&e.combo===1?-1:1);
          if(e.dual)cut(e,t,-1);
        }else{
          const r=(e.large?2.2:1)*(1-t)*(reduced?.5:1);
          if(!e.ground){
            glow(e.x,e.y,e.z,r*1.9,e.color,.55*(1-t));
            flare(e.x,e.y,e.z,r*1.42,.72,e.color,.98,.19);
            flare(e.x,e.y,e.z,r,-.86,0xfffce0,1,.18);
            flare(e.x,e.y,e.z,r*.43,0,0xffffff,1,.81);
          }
          if(e.large||e.ground)ring(e.x,.21,e.z,.5+Math.sqrt(t)*(e.large?5:1.8),.23*(1-t),e.color,1-t);
        }
      }
      for(let i=sparks.length-1;i>=0;i--){
        const p=sparks[i];
        p.life-=dt;
        if(p.life<=0||p.y<0){sparks.splice(i,1);continue}
        p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt;p.vy-=14*dt;
        flare(p.x,p.y,p.z,p.life*.78,p.angle,p.color,Math.min(1,p.life*5),.22);
      }
      mesh.visible=count>0;
      geo.setDrawRange(0,count);
      if(count){
        xyz.updateRange.count=count*3;rgba.updateRange.count=count*4;
        xyz.needsUpdate=rgba.needsUpdate=true;
        halo.updateRange.count=count*2;
        halo.needsUpdate=true;
      }
    }
    function clear(){
      for(const [mat,f] of flashes)mat.emissive.copy(f.base);
      flashes.clear();sparks.length=events.length=decals.length=0;
      mesh.visible=false;geo.setDrawRange(0,0);
    }
    return {burst,impact,strike,decal,afflictions,flash,windup,dragon,aim,trail,update,finish,clear};
  }
  return {create,element,specHex};
})();
