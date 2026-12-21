'use strict';
window.TownLife=(()=>{
  const style=document.createElement('style');
  style.textContent=`
  .town-person{position:fixed;top:0;left:0;z-index:8;background:#28182bf2;color:#ffdf96;border:1px solid #edb969;border-radius:18px;padding:6px 9px;white-space:nowrap;font:bold 12px system-ui;cursor:pointer;box-shadow:0 3px 8px #14091477;pointer-events:auto;touch-action:manipulation}
  .town-person[hidden],#town-chat:not([open]){display:none!important}
  .town-person:hover{background:#603950}
  #town-chat{width:min(390px,92vw);margin:auto auto max(5vh,env(safe-area-inset-bottom));box-sizing:border-box;background:linear-gradient(135deg,#3d273c,#171322);border:1px solid #edbd79;border-radius:18px;padding:17px;color:#fff1d5;font:15px/1.45 system-ui;box-shadow:0 10px 35px #100814aa;pointer-events:auto}
  #town-chat::backdrop{background:#140d232b}
  #town-chat strong{color:#ffcf83;font:bold 19px Georgia}
  #town-chat p{margin:10px 0 14px}
  #town-chat button{background:#ffce83;color:#301a24;border:0;border-radius:9px;padding:10px;font:bold 14px system-ui;cursor:pointer;margin:3px}
  #town-chat button:last-child{background:#554051;color:white}
  `;
  document.head.append(style);
  const dialog=document.createElement('dialog');
  dialog.id='town-chat';
  dialog.setAttribute('aria-labelledby','town-speaker');
  document.body.append(dialog);
  const names=['Vale','Nell','Ada','Rowan','Iona','Teo','Lina','Soren','Bea','Ash','Pip','Kira','Rye','Nia','Fen','Kit','Alba'];
  const tasks=[null,'merchant-plaza','Guard','smith-plaza'];
  const lines=['The watch needs a new shield before sundown. Could you fetch a leather strap from the plaza merchant?',
    'A strap for the shield? Take this one. Ask Vale, the guard patrolling the east side of the square, to check the fit.',
    'Perfect length. Take my brass buckle too. The smith will know where to fit it.',
    'That buckle was the missing piece. The watch has its shield, and you’ve earned 25 gold.'];
  const actions=['Accept errand','Take strap','Take buckle','Claim 25 gold'];
  const hints=['Find the shield errand in Home → Quests.','Collect leather west of the plaza.','Visit Vale on the east side of the plaza.','Return to the plaza smith.','The watch has its shield.'];
  const point=new THREE.Vector3();
  let people=[],wallet,changed,hero;
  function close(){
    dialog.close();
    for(const p of people)p.button.remove();
    people=[];hero=null;changed=null;
  }
  function open(map,onChange){
    close();
    const town=map.villagers;
    if(!town)return;
    town.addPatrols();
    wallet=GameProgress.read();changed=onChange;
    people=[...town.patrols,...town.people].map((v,i)=>{
      const job=v.role.split('-')[0];
      const title=names[i%names.length]+' · '+job[0].toUpperCase()+job.slice(1);
      const button=document.createElement('button');
      button.className='town-person';button.hidden=true;
      button.onclick=()=>talk(v);
      document.body.append(button);
      return {v,button,title};
    });
  }
  function talk(v){
    const person=people.find(p=>p.v===v);
    if(!person||!hero||!v.anchor.visible)return false;
    wallet=GameProgress.read();
    const stage=wallet.shieldStage||0,herbs=wallet.herbs||0;
    dialog.replaceChildren();
    const title=document.createElement('strong'),line=document.createElement('p');
    title.id='town-speaker';title.textContent=person.title;dialog.append(title,line);
    function action(label,fn){
      const b=document.createElement('button');b.textContent=label;b.onclick=fn;dialog.append(b);
    }
    function commit(next){
      if(!next||!GameProgress.save(next)){line.textContent='Could not save this change. Please try again.';return;}
      wallet=next;changed?.(wallet);
      talk(v);
    }
    if(stage>0&&stage<4&&v.role===tasks[stage]){
      line.textContent=lines[stage];
      action(actions[stage],()=>{
        const now=GameProgress.read();
        if((now.shieldStage||0)!==stage)return talk(v);
        const next=stage===3?GameProgress.addCoins(now,25):now;
        commit({...next,shieldStage:stage+1});
      });
    }else if(/merchant/i.test(v.role)){
      line.textContent='Fresh herbs from the foothills. '+wallet.coins+' gold · '+herbs+(herbs===1?' herb. ':' herbs. ')+hints[stage];
      if(wallet.coins>=4)action('Buy herb · 4g',()=>{
        const now=GameProgress.read(),next=GameProgress.spend(now,4);
        if(next)commit({...next,herbs:(now.herbs||0)+1});
      });
      if(herbs)action('Sell herb · 3g',()=>{
        const now=GameProgress.read();
        if(now.herbs)commit({...now,coins:now.coins+3,herbs:now.herbs-1});
      });
    }else{
      const greeting={smith:'The forge is hot.',Guard:'I’m watching the market road.',farmer:'One more sunny day and the barley will be ready.',woodcutter:'These logs will keep the forge burning all night.'};
      line.textContent=(greeting[v.role.split('-')[0]]||'Welcome to town.')+' '+hints[stage]+(stage===4?'  •  '+wallet.coins+' gold':'');
    }
    action('Close',()=>dialog.close());
    if(!dialog.open)dialog.showModal();
    return true;
  }
  function draw(camera,me,active){
    hero=active?me:null;
    if(!active&&dialog.open)dialog.close();
    camera.updateMatrixWorld();
    const occupied=[];
    const target=tasks[wallet.shieldStage||0];
    const priority=people.find(p=>p.v.role===target);
    const ordered=priority?[priority,...people.filter(p=>p!==priority)]:people;
    const chat=document.getElementById('chat')?.getBoundingClientRect();
    for(const {v,button,title} of ordered){
      if(!active||!v.anchor.visible||Math.hypot(me.x-v.x,me.z-v.z)>9){
        button.hidden=true;continue;
      }
      point.set(v.x,2.25,v.z).project(camera);
      let x=(point.x+1)*innerWidth/2;
      let y=(1-point.y)*innerHeight/2;
      if(point.z>1||point.z< -1||x<0||x>innerWidth||y>innerHeight-45){button.hidden=true;continue;}
      x=Math.max(63,Math.min(innerWidth-63,x));
      if(chat && x<chat.right+62 && y>chat.top && y<chat.bottom+32)y=chat.bottom+32;
      y=Math.max(70,y);
      while(occupied.some(q=>Math.abs(x-q.x)<125&&Math.abs(y-q.y)<32))y+=32;
      if(y>innerHeight-40){button.hidden=true;continue;}
      occupied.push({x,y});
      const label=(tasks[wallet.shieldStage||0]===v.role?'◆ ':'')+title;
      if(button.textContent!==label)button.textContent=label;
      button.hidden=false;
      button.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-100%)';
    }
  }
  return {open,close,draw,talk,get busy(){return dialog.open}};
})();
