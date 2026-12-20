'use strict';
window.TouchLayout = (() => {
  const key='dk3_controls_v1';
  const byId=id=>document.getElementById(id);
  const opacity={Attack:35,Dash:25,Ability:50,Potion:25,Guard:100,Interact:100};
  const names=Object.keys(opacity).filter(name=>byId('btn'+name));
  const online=!!byId('joy');
  const limit=(n,min,max)=>Math.min(max,Math.max(min,n));
  const orientation=()=>innerWidth>innerHeight?'landscape':'portrait';
  const config={right:false,landscape:{},portrait:{}};
  try {
    const data=JSON.parse(localStorage.getItem(key));
    config.right=data?.right===true;
    for(const mode of ['portrait','landscape'])for(const name of names){
      const raw=data?.[mode]?.[name];
      if(!raw)continue;
      const item=config[mode][name]={};
      for(const field of ['x','y','size','opacity']){
        if(Number.isFinite(raw[field]))item[field]=raw[field];
      }
    }
  } catch {}

  const probe=document.createElement('div');
  probe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.append(probe);
  // Store centres relative to the action edge so switching hands mirrors every
  // custom placement, without mirroring the artwork or reversing movement.
  function positions(settings){
    const safe=getComputedStyle(probe);
    const edge=Math.max(12,parseFloat(settings.right?safe.paddingLeft:safe.paddingRight));
    const foot=Math.max(18,parseFloat(safe.paddingBottom));
    const top=Math.max(orientation()==='portrait'?innerHeight*.45:0,parseFloat(safe.paddingTop)+135);
    const unit=limit(Math.min(innerWidth,innerHeight)*.15,46,64);
    const items=settings[orientation()];
    return names.map(name=>{
      const item=items[name]||{};
      const style=getComputedStyle(byId('btn'+name));
      const col=Number(style.getPropertyValue('--col'))||0;
      const row=Number(style.getPropertyValue('--row'))||0;
      const base=unit*(name==='Attack'?1.94:1);
      const size=limit(item.size??100,Math.ceil(4400/base),160);
      const r=base*size/200;
      const x=limit(item.x==null?edge+col*unit+base/2:item.x*innerWidth,edge+r,.55*innerWidth-r);
      const y=limit(item.y==null?foot+row*unit+base/2:item.y*innerHeight,foot+r,innerHeight-top-r);
      return {name,r,size,x:settings.right?x:innerWidth-x,y:innerHeight-y,
        opacity:limit(item.opacity??opacity[name],5,100)};
    });
  }
  function conflict(buttons){
    for(const [i,a] of buttons.entries())for(const b of buttons.slice(i+1)){
      const gap=a.name==='Attack'||b.name==='Attack'?10:5;
      if(Math.hypot(a.x-b.x,a.y-b.y)<a.r+b.r+gap)return [a.name,b.name];
    }
  }
  function place(el,p){
    Object.assign(el.style,{left:p.x-p.r+'px',top:p.y-p.r+'px',right:'auto',bottom:'auto',
      width:p.r*2+'px',height:p.r*2+'px'});
  }
  function apply(){
    document.documentElement.classList.toggle('move-right',config.right);
    const items=config[orientation()];
    let buttons=positions(config);
    // A split-screen resize can invalidate an otherwise good saved layout.
    if(conflict(buttons))buttons=positions({...config,[orientation()]:{}});
    for(const p of buttons){
      const el=byId('btn'+p.name);
      if(online && !Object.keys(items).length){
        for(const prop of ['left','top','width','height','right','bottom'])el.style.removeProperty(prop);
      }else place(el,p);
      el.style.opacity=items[p.name]?.opacity==null?'':p.opacity/100;
    }
  }
  let dialog,draft,selected,drag;
  const previews={};
  function render(){
    const buttons=positions(draft);
    dialog.classList.toggle('mirrored',draft.right);
    byId('movementSide').value=draft.right?'right':'left';
    byId('actionChoice').value=selected;
    const pair=conflict(buttons);
    byId('saveLayout').disabled=!!pair;
    byId('layoutHint').textContent=pair?`Move ${pair.join(' and ')} apart.`:'Drag a button to move it.';
    for(const p of buttons){
      const button=previews[p.name];
      place(button,p);
      button.firstElementChild.style.opacity=p.opacity/100;
      button.setAttribute('aria-pressed',p.name===selected);
      button.classList.toggle('collision',!!pair?.includes(p.name));
      if(p.name!==selected)continue;
      for(const field of ['size','opacity']){
        const input=byId('layout-'+field);
        if(field==='size')input.min=Math.ceil(44*p.size/(2*p.r));
        input.value=p[field];
        input.nextElementSibling.textContent=p[field]+'%';
      }
    }
  }
  function edit(patch){
    const items=draft[orientation()];
    items[selected]={...items[selected],...patch};
    render();
  }
  function move(x,y){
    edit({x:(draft.right?x:innerWidth-x)/innerWidth,y:1-y/innerHeight});
  }
  function createEditor(){
    dialog=document.createElement('dialog');
    dialog.id='layoutEditor';
    dialog.setAttribute('aria-label','Customize controls');
    dialog.innerHTML=`
      <div class="move-zone" aria-hidden="true"><span>Move</span></div>
      <section>
        <label>Joystick<select id="movementSide">
          <option value="left">Left · Attack right</option><option value="right">Right · Attack left</option>
        </select></label>
        <label>Action<select id="actionChoice">${names.map(n=>`<option>${n}</option>`).join('')}</select></label>
        <label>Size<input id="layout-size" type="range" max="160"><output></output></label>
        <label>Opacity<input id="layout-opacity" type="range" min="5" max="100"><output></output></label>
        <div id="layoutHint" role="status"></div>
        <footer><button id="resetLayout">Reset</button><button id="cancelLayout">Cancel</button><button id="saveLayout">Save</button></footer>
      </section>`;
    document.body.append(dialog);
    dialog.onkeydown=e=>e.stopPropagation();
    dialog.onclose=()=>{drag=null;};
    byId('movementSide').onchange=e=>{draft.right=e.target.value==='right';render();};
    byId('actionChoice').onchange=e=>{selected=e.target.value;render();};
    for(const field of ['size','opacity']){
      byId('layout-'+field).oninput=e=>edit({[field]:e.target.valueAsNumber});
    }
    byId('cancelLayout').onclick=()=>dialog.close();
    byId('resetLayout').onclick=()=>{draft[orientation()]={};render();};
    byId('saveLayout').onclick=()=>{
      try { localStorage.setItem(key,JSON.stringify(draft)); }
      catch { byId('layoutHint').textContent='Could not save. Check device storage.';return; }
      Object.assign(config,draft);
      apply();
      dialog.close();
    };
    for(const name of names){
      const button=previews[name]=document.createElement('button');
      button.className='layout-target';
      button.setAttribute('aria-label',name);
      button.append(document.createElement('span'));
      dialog.append(button);
      button.onpointerdown=e=>{
        if(drag||e.button!==0)return;
        selected=name;
        const box=button.getBoundingClientRect();
        drag={id:e.pointerId,dx:box.x+box.width/2-e.clientX,dy:box.y+box.height/2-e.clientY};
        button.setPointerCapture(e.pointerId);
        render();
      };
      button.onpointermove=e=>{
        if(drag?.id!==e.pointerId)return;
        selected=name;
        move(e.clientX+drag.dx,e.clientY+drag.dy);
      };
      button.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null;};
      button.onclick=()=>{selected=name;render();};
      button.onkeydown=e=>{
        const step={ArrowLeft:[-4,0],ArrowRight:[4,0],ArrowUp:[0,-4],ArrowDown:[0,4]}[e.key];
        if(!step)return;
        e.preventDefault();
        selected=name;
        const box=button.getBoundingClientRect();
        move(box.x+box.width/2+step[0],box.y+box.height/2+step[1]);
      };
    }
  }
  function open(){
    if(!dialog)createEditor();
    draft=JSON.parse(JSON.stringify(config));
    selected='Attack';
    for(const name of names){
      const svg=byId('btn'+name).querySelector('svg').cloneNode(true);
      svg.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
      previews[name].firstElementChild.replaceChildren(svg);
    }
    dialog.showModal();
    render();
  }
  byId('editControls')?.addEventListener('click',open);
  addEventListener('resize',()=>{
    apply();
    if(dialog?.open){drag=null;render();}
  });
  apply();
  return {open,get moveRight(){return config.right;}};
})();
