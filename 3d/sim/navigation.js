'use strict';
// Half-pace occupancy grid. A reverse search is shared by every pursuer of
// the same hero; rebuild only when that hero changes cells.
function createNavigation(solids, radius=76) {
  const half=radius*2, width=half*2+1, size=width*width;
  const blocked=new Uint8Array(size), queue=new Int32Array(size);
  const index=(x,z)=>Math.round(x*2)+half+(Math.round(z*2)+half)*width;
  const xOf=i=>(i%width-half)/2, zOf=i=>(Math.floor(i/width)-half)/2;
  for(let i=0;i<size;i++)if(xOf(i)**2+zOf(i)**2>(radius-1)**2)blocked[i]=1;
  for(const c of solids){
    const pond=c.crossing;
    const hx=(pond?.rx??c.hx??c.r)+.84,hz=(pond?.rz??c.hz??c.r)+.84;
    for(let x=Math.ceil((c.x-hx)*2)/2;x<=c.x+hx;x+=.5){
      if(Math.abs(x)>=radius || (pond && Math.abs(x-pond.bridge.x)<pond.bridge.half-.25))continue;
      for(let z=Math.ceil((c.z-hz)*2)/2;z<=c.z+hz;z+=.5){
        if(Math.abs(z)>=radius)continue;
        if(c.hx!==undefined||((x-c.x)/hx)**2+((z-c.z)/hz)**2<=1)blocked[index(x,z)]=1;
      }
    }
  }
  const free=(x,z)=>Math.abs(x)<radius&&Math.abs(z)<radius&&!blocked[index(x,z)];
  const neighbors=[1,-1,width,-width];
  function flood(start,route){
    route.fill(-1);
    queue[0]=start;route[start]=start;
    let end=1;
    for(let n=0;n<end;n++){
      const i=queue[n];
      for(const step of neighbors){
        const j=i+step;
        if(blocked[j]||route[j]!==-1)continue;
        route[j]=i;queue[end++]=j;
      }
    }
  }
  // Never spawn inside a sealed courtyard or behind an impassable fence.
  const connected=new Int32Array(size);
  flood(index(0,0),connected);
  const reachable=(x,z)=>free(x,z)&&connected[index(x,z)]>=0;
  function nearest(x,z){
    if(reachable(x,z))return index(x,z);
    let best=index(0,0),distance=Infinity;
    for(let i=0;i<size;i++){
      if(connected[i]<0)continue;
      const d=(xOf(i)-x)**2+(zOf(i)-z)**2;
      if(d<distance){distance=d;best=i;}
    }
    return best;
  }
  function place(p){
    if(reachable(p.x,p.z))return;
    const i=nearest(p.x,p.z);p.x=xOf(i);p.z=zOf(i);
  }
  function clear(a,b){
    const dx=b.x-a.x,dz=b.z-a.z,n=Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))*5);
    for(let i=1;i<=n;i++)if(!free(a.x+dx*i/n,a.z+dz*i/n))return false;
    return true;
  }
  const fields=new WeakMap();
  function steer(p,target,direct,visible=clear(p,target)){
    if(visible)return direct;
    let field=fields.get(target);
    if(!field){
      field={route:new Int32Array(size),goal:-1};
      fields.set(target,field);
    }
    const goal=index(target.x,target.z);
    if(field.goal!==goal){
      field.goal=goal;
      flood(nearest(target.x,target.z),field.route);
    }
    let i=index(p.x,p.z),next=field.route[i];
    if(next<0||next===i)return direct;
    // Smooth the staircase without cutting through corners.
    for(let k=0;k<8;k++){
      i=field.route[next];
      if(i===next||!clear(p,{x:xOf(i),z:zOf(i)}))break;
      next=i;
    }
    return Math.atan2(xOf(next)-p.x,zOf(next)-p.z);
  }
  function move(p,dx,dz){
    const n=Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))*5);
    for(let i=0;i<n;i++){
      if(reachable(p.x+dx/n,p.z))p.x+=dx/n;
      if(reachable(p.x,p.z+dz/n))p.z+=dz/n;
    }
  }
  // A cell is wider than two of the largest ground-enemy radii plus padding.
  const stride=Math.ceil(radius/2)+4, heads=new Array(stride*stride);
  const bucket=p=>Math.floor((p.x+radius)/4)+1+(Math.floor((p.z+radius)/4)+1)*stride;
  function crowd(actors){
    heads.fill(null);
    for(const p of actors){
      if(p.dead||p.boss)continue;
      const cell=bucket(p);
      p.pushX=p.pushZ=0;
      for(let row=-1;row<=1;row++)for(let col=-1;col<=1;col++){
        for(let q=heads[cell+row*stride+col];q;q=q.neighbor){
          const dx=p.x-q.x,dz=p.z-q.z,limit=p.r+q.r+.4;
          const squared=dx*dx+dz*dz;
          if(squared>=limit*limit)continue;
          const d=Math.sqrt(squared);
          const weight=Math.min(1,(limit-d)*1.4);
          const x=d?dx/d*weight:1,z=d?dz/d*weight:0;
          p.pushX+=x;p.pushZ+=z;q.pushX-=x;q.pushZ-=z;
        }
      }
      p.neighbor=heads[cell];heads[cell]=p;
    }
    for(const p of actors)if(!p.boss)p.neighbor=null;
  }
  return {move,place,clear,steer,reachable,crowd};
}
if(typeof module!=='undefined')module.exports=createNavigation;
