'use strict';
// One count per occupied 45° direction, tucked onto the nearest clear screen-edge spot.
const Threats=(()=>{
  const counts=new Uint16Array(8), nearest=new Float32Array(8), point=new THREE.Vector3();
  const blockers=['hud','compassWrap','btnPause','compass','waveText','joyBase','joyNub','btnAttack','btnDash','btnGuard','btnPotion','btnAbility','btnInteract','interactPrompt','bossWrap'];
  const SIZE=26, GAP=4, RADIUS=SIZE/2, PAD=RADIUS+GAP;
  const nodes=Array.from(counts,(_,i)=>{
    const el=document.createElement('div');
    el.className='threat';el.hidden=true;
    el.style.setProperty('--direction',`${i*45}deg`);
    document.body.append(el);
    return el;
  });
  const safe={t:0,r:0,b:0,l:0};
  let safeProbe=null,safeKey='',safeReady=false;
  function readSafe(){
    const key=innerWidth+'x'+innerHeight;
    if(safeReady&&key===safeKey)return safe;
    safeKey=key;safeReady=true;
    if(safeProbe){
      const cs=getComputedStyle(safeProbe);
      safe.t=parseFloat(cs.paddingTop)||0;safe.r=parseFloat(cs.paddingRight)||0;
      safe.b=parseFloat(cs.paddingBottom)||0;safe.l=parseFloat(cs.paddingLeft)||0;
    }
    return safe;
  }
  function ensureProbe(){
    if(safeProbe||!document.body)return;
    safeProbe=document.createElement('div');
    safeProbe.style.cssText='position:fixed;inset:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.append(safeProbe);
  }
  function readBlockers(){
    const list=[];
    for(const id of blockers){
      const el=document.getElementById(id);
      if(!el||el.hidden||el.classList.contains('hidden'))continue;
      const r=el.getBoundingClientRect();
      if(r.width<2||r.height<2)continue;
      const cs=getComputedStyle(el);
      if(cs.visibility==='hidden'||cs.display==='none'||cs.opacity==='0')continue;
      list.push(r);
    }
    return list;
  }
  const EDGE=21; // radius 13 + 8px direction arrow, so the arrow tip lands on the edge
  function edges(W,H,safe){
    const mx=Math.max(EDGE,safe.l+EDGE),my=Math.max(EDGE,safe.t+EDGE);
    const mr=W-Math.max(EDGE,safe.r+EDGE),mb=H-Math.max(EDGE,safe.b+EDGE);
    const pts=[],step=30;
    const cols=Math.max(2,Math.round((mr-mx)/step)+1);
    for(let i=0;i<cols;i++){
      const x=Math.round(mx+(mr-mx)*i/(cols-1));pts.push([x,my],[x,mb]);
    }
    const rows=Math.max(2,Math.round((mb-my)/step)+1);
    for(let i=1;i<rows-1;i++){
      const y=Math.round(my+(mb-my)*i/(rows-1));pts.push([mx,y],[mr,y]);
    }
    return {pts,mx,my,mr,mb};
  }
  function blocked(x,y,rects,pad,placed,gap){
    for(const r of rects)if(x>r.left-pad&&x<r.right+pad&&y>r.top-pad&&y<r.bottom+pad)return true;
    for(let i=0;i<placed.length;i++){
      const p=placed[i];
      if(Math.abs(x-p[0])<gap&&Math.abs(y-p[1])<gap)return true;
    }
    return false;
  }
  function pick(i,W,H,safe,pts,rects,placed){
    const cx=W/2,cy=H/2,theta=i*Math.PI/4;
    const dx=Math.sin(theta),dy=-Math.cos(theta);
    let t=Infinity;
    if(dx>0)t=Math.min(t,(W-Math.max(EDGE,safe.r+EDGE)-cx)/dx);
    else if(dx<0)t=Math.min(t,(Math.max(EDGE,safe.l+EDGE)-cx)/dx);
    if(dy>0)t=Math.min(t,(H-Math.max(EDGE,safe.b+EDGE)-cy)/dy);
    else if(dy<0)t=Math.min(t,(Math.max(EDGE,safe.t+EDGE)-cy)/dy);
    if(!isFinite(t))t=0;
    const ix=cx+dx*t,iy=cy+dy*t;
    let best=null,bestScore=Infinity;
    for(const [x,y] of pts){
      if(blocked(x,y,rects,PAD,placed,SIZE+GAP))continue;
      const phi=Math.atan2(x-cx,-(y-cy));
      let d=Math.abs(phi-theta);if(d>Math.PI)d=Math.PI*2-d;
      const score=d*100+Math.hypot(x-ix,y-iy)*.05;
      if(score<bestScore){bestScore=score;best=[x,y];}
    }
    if(best)return best;
    // Crowded edge: keep clear of HUD controls first, then of other indicators.
    let fallback=null,fallbackScore=Infinity;
    for(const [x,y] of pts){
      if(blocked(x,y,rects,RADIUS,placed,0))continue;
      let overlaps=0;
      for(const p of placed)if(Math.abs(x-p[0])<SIZE||Math.abs(y-p[1])<SIZE)overlaps++;
      const phi=Math.atan2(x-cx,-(y-cy));
      let d=Math.abs(phi-theta);if(d>Math.PI)d=Math.PI*2-d;
      const score=overlaps*1000+d*100;
      if(score<fallbackScore){fallbackScore=score;fallback=[x,y];}
    }
    return fallback||[Math.round(ix),Math.round(iy)];
  }
  // Closest direction reads at 50% opacity, the furthest fades to 5%.
  const OPACITY_NEAR=.5, OPACITY_FAR=.05;
  let next=0;
  function update(camera,enemies,active,origin){
    const now=performance.now();
    if(active&&now<next)return;
    next=active?now+90:0;
    counts.fill(0);nearest.fill(Infinity);
    const ox=origin?origin.x:camera.position.x, oz=origin?origin.z:camera.position.z-16;
    if(active)for(const e of enemies){
      if(e.dead||e.hp<=0)continue;
      point.set(e.x,e.boss?3:1,e.z).project(camera);
      if(Math.abs(point.x)<=1&&Math.abs(point.y)<=1&&Math.abs(point.z)<=1)continue;
      const sign=point.z>1?-1:1;
      const angle=Math.atan2(point.x*sign,point.y*sign);
      const bucket=(Math.round(angle*4/Math.PI)+8)%8;
      counts[bucket]++;
      const d=Math.hypot(e.x-ox,e.z-oz);
      if(d<nearest[bucket])nearest[bucket]=d;
    }
    let minD=Infinity,maxD=-Infinity;
    for(let i=0;i<8;i++)if(counts[i]){
      if(nearest[i]<minD)minD=nearest[i];
      if(nearest[i]>maxD)maxD=nearest[i];
    }
    const span=maxD-minD;
    ensureProbe();
    const W=innerWidth,H=innerHeight,safe=readSafe();
    const rects=active?readBlockers():[];
    const grid=active?edges(W,H,safe):null;
    const placed=[];
    const order=Array.from(counts.keys()).filter(i=>counts[i]).sort((a,b)=>counts[b]-counts[a]||a-b);
    const spots={};
    if(active)for(const i of order){
      const spot=pick(i,W,H,safe,grid.pts,rects,placed);
      placed.push(spot);spots[i]=spot;
    }
    nodes.forEach((el,i)=>{
      el.hidden=!counts[i];if(el.hidden)return;
      const spot=spots[i];
      el.style.left=spot[0]+'px';
      el.style.top=spot[1]+'px';
      // Linear ramp from furthest (5%) to closest (50%); a lone direction is the closest.
      const near=span>.001?(maxD-nearest[i])/span:1;
      el.style.opacity=(OPACITY_FAR+(OPACITY_NEAR-OPACITY_FAR)*near).toFixed(3);
      if(el.textContent!==String(counts[i]))el.textContent=counts[i];
    });
  }
  return {update};
})();
