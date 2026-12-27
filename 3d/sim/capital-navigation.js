'use strict';
// Shared by the solo client and both authoritative co-op hosts.
(function(root){
  const layout=typeof module!=='undefined'&&module.exports?require('./capital-layout.js'):root.CapitalLayout;
  const minX=-275,maxX=275,minZ=-430,maxZ=430,cell=16,pad=.86;
  // Only the stop ID crosses the network. The host resolves a safe landing
  // point for each player, facing the residents just up the street.
  const stops=[
    {id:'gate',prompt:'Sun Gate',x:0,z:425},
    {id:'market',prompt:'Merchants’ Rise',x:-30,z:260},
    {id:'forge',prompt:'Lina’s forge',x:30,z:192},
    {id:'gardens',prompt:'Crown Gardens',x:0,z:5},
    {id:'west',prompt:'West bridge',x:-41,z:2},
    {id:'east',prompt:'East bridge',x:41,z:2},
    {id:'court',prompt:'High Court',x:0,z:-210},
    {id:'citadel',prompt:'Royal Citadel',x:0,z:-336}
  ];
  function travel(p,id){
    const stop=stops.find(s=>s.id===id);
    if(!stop)return false;
    const slot=p.slot;
    const x=stop.x+(Number.isInteger(slot)?[-1.8,1.8,-.6,.6][slot%4]:0);
    const z=stop.z+(Number.isInteger(slot)?Math.floor(slot/4)*1.35:0);
    if(!reachable(x,z))return false;
    p.x=x;p.z=z;p.facing=Math.PI;
    return true
  }
  const bins=new Map(),key=(x,z)=>Math.floor(x/cell)+','+Math.floor(z/cell);
  // The approved art replaces the old keep with a central palace and two wings.
  // Include their foundations and spires in the shared collision map.
  const palace=[{x:0,z:-370,hx:21,hz:16.5}];
  for(const side of [-1,1]){
    palace.push({x:side*49,z:-368,hx:26.5,hz:22.5});
    for(const u of [24,74,103,136]){
      const r=u===74?5:3.5;
      palace.push({x:side*u,z:-341,hx:r,hz:r})
    }
  }
  for(const c of layout.solids.concat(palace)){
    for(let x=Math.floor((c.x-c.hx-pad)/cell);x<=Math.floor((c.x+c.hx+pad)/cell);x++)
      for(let z=Math.floor((c.z-c.hz-pad)/cell);z<=Math.floor((c.z+c.hz+pad)/cell);z++){
        const k=x+','+z;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(c)
      }
  }
  function reachable(x,z){
    if(!Number.isFinite(x)||!Number.isFinite(z)||x<minX||x>maxX||z<minZ||z>maxZ)return false;
    return !(bins.get(key(x,z))||[]).some(c=>Math.abs(x-c.x)<c.hx+pad&&Math.abs(z-c.z)<c.hz+pad)
  }
  function place(p){
    if(reachable(p.x,p.z))return;
    const x=Number.isFinite(p.x)?Math.max(minX,Math.min(maxX,p.x)):0;
    const z=Number.isFinite(p.z)?Math.max(minZ,Math.min(maxZ,p.z)):0;
    for(let r=0;r<=48;r+=.75)for(let i=0;i<16;i++){
      const a=i*Math.PI/8,u=x+Math.cos(a)*r,v=z+Math.sin(a)*r;
      if(reachable(u,v)){p.x=u;p.z=v;return}
    }
    p.x=0;p.z=0
  }
  function move(p,dx,dz){
    const n=Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/.35);
    for(let i=0;i<n;i++){
      if(reachable(p.x+dx/n,p.z))p.x+=dx/n;
      if(reachable(p.x,p.z+dz/n))p.z+=dz/n
    }
  }
  function clear(a,b){
    const dx=b.x-a.x,dz=b.z-a.z,n=Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/.35);
    for(let i=1;i<=n;i++)if(!reachable(a.x+dx*i/n,a.z+dz*i/n))return false;
    return reachable(a.x,a.z)
  }
  function steer(p,target,direct){
    if(clear(p,target))return direct;
    for(const delta of [Math.PI/4,-Math.PI/4,Math.PI/2,-Math.PI/2]){
      const a=direct+delta;
      if(reachable(p.x+Math.sin(a)*1.5,p.z+Math.cos(a)*1.5))return a
    }
    return direct
  }
  function height(x,z){
    const u=Math.max(0,Math.min(layout.nx-.000001,(x-layout.x0)/layout.step));
    const v=Math.max(0,Math.min(layout.nz-.000001,(z-layout.z0)/layout.step));
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*(layout.nx+1)+i,w=layout.nx+1,h=layout.heights;
    const ground=(a+b<=1?h[k]*(1-a-b)+h[k+1]*a+h[k+w]*b:
      h[k+w+1]*(a+b-1)+h[k+w]*(1-a)+h[k+1]*(1-b))/100;
    // The stone avenue and the five pairs of bridges sit above the soil.
    if(Math.abs(x)<=10&&z>=-390&&z<=402)return ground+.085;
    if(Math.abs(Math.abs(x)-54)<9.5&&[0,216,361.5].some(v=>Math.abs(Math.abs(z)-v)<5.05))return ground+.35;
    return ground
  }
  const api={capital:true,stops,travel,reachable,place,move,clear,steer,height,crowd(){}};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.CapitalNavigation=api;
})(globalThis);
