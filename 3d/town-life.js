'use strict';
window.TownLife=(()=>{
  const style=document.createElement('style');
  style.textContent=`
  .town-person{position:fixed;top:0;left:0;z-index:16;background:none;border:0;padding:2px 4px;white-space:nowrap;text-align:center;color:#9ef2b8;font:700 14px/1.15 'Segoe UI',system-ui,sans-serif;text-shadow:0 1px 2px #100610,0 0 4px #100610,0 0 7px #100610;-webkit-text-stroke:2px #1f1120;paint-order:stroke fill;cursor:pointer;pointer-events:auto;touch-action:manipulation}
  .town-person .npc-role{display:block;font:600 11px/1.1 'Segoe UI',system-ui,sans-serif;color:#ffe29c;letter-spacing:.01em;-webkit-text-stroke:1.5px #1f1120;paint-order:stroke fill;margin-top:1px}
  .town-person[hidden],#town-chat:not([open]){display:none!important}
  .town-person:hover{filter:brightness(1.2)}
  #town-chat{width:min(390px,92vw);margin:auto auto max(5vh,env(safe-area-inset-bottom));box-sizing:border-box;background:linear-gradient(135deg,#3d273c,#171322);border:1px solid #edbd79;border-radius:18px;padding:17px;color:#fff1d5;font:15px/1.45 system-ui;box-shadow:0 10px 35px #100814aa;pointer-events:auto}
  #town-chat::backdrop{background:#140d232b}
  #town-chat strong{color:#ffcf83;font:bold 19px Georgia}
  #town-chat p{margin:10px 0 14px}
  #town-chat button{background:#ffce83;color:#301a24;border:0;border-radius:9px;padding:10px;font:bold 14px system-ui;cursor:pointer;margin:3px}
  #town-chat button:last-child{background:#554051;color:white}
  #town-chat.capital{margin:auto;width:min(410px,94vw);max-height:92dvh;overflow:auto;touch-action:pan-y;background:#241a26 url('ui/wow/wow-panel.webp') center/256px;border-radius:12px;border:2px solid #bf9055;padding:18px}
  #town-chat.capital::backdrop{background:#160e1c77}
  #town-chat.capital strong{display:block;color:#ffda86;font:700 21px LobbyDisplay,Georgia,serif}
  #town-chat.capital small{display:block;color:#e3c69c;margin-top:3px}
  #town-chat.capital p{font-size:14px;margin:10px 0;line-height:1.4}
  #town-chat.capital button{min-height:40px;touch-action:manipulation}
  #town-chat.capital .offer{display:flex;align-items:center;text-align:left;width:100%;margin:6px 0;padding:6px 10px;gap:10px;color:#ffda90;background:#160f17aa;border:1px solid #a87b45}
  #town-chat.capital .offer>span:not(.relic-art){flex:1;min-width:0}
  #town-chat.capital .offer>.relic-art{flex:0 0 36px;width:36px;height:36px}
  #town-chat.capital .offer small{font-weight:400;font-size:12px}
  #town-chat.capital .offer svg{height:32px;width:32px;flex:none}
  #town-chat.capital .offer:disabled{opacity:.65}
  #town-chat.capital .reply{color:#aaf1ce}
  #town-chat.capital .error{color:#ffb09d}
  #town-chat.capital .purse{padding-top:7px;border-top:1px solid #cca26566;font-size:13px;color:#ffda90}
  #town-chat.capital button:last-child{width:100%;margin:8px 0 0}
  .town-person[data-resident]{max-width:min(170px,46vw);overflow:hidden;text-overflow:ellipsis;min-height:28px}
  .town-person[data-target]{color:#fff2ba;filter:drop-shadow(0 0 6px #ffbe4a88)}
  #capital-note{position:fixed;left:50%;top:max(68px,12dvh);transform:translateX(-50%);z-index:9;max-width:65vw;padding:9px 15px;border:1px solid #edbd79;border-radius:14px;color:#ffe1a3;background:#26192cef;text-align:center;font:600 13px system-ui;pointer-events:none}
  @media(max-height:440px){#town-chat.capital{padding:10px 14px;font-size:13px}#town-chat.capital p{margin:6px 0;font-size:13px}#town-chat.capital button{min-height:36px}#town-chat.capital .offer{margin:4px 0;padding:4px 8px}}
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
  let people=[],wallet,changed,hero,capital,visitor,speaker,note,noteTimer,lastBridge;
  const shieldContacts=[null,'nell','vale','lina'];
  const targets=new Set(),districts=new Set();
  let speakerStatus;
  function refreshTargets(){
    targets.clear();districts.clear();
    if(!capital)return;
    for(const q of CapitalErrands.catalog(wallet))if(q.who)targets.add(q.who);
    if(shieldContacts[wallet.shieldStage])targets.add(shieldContacts[wallet.shieldStage]);
    for(const id of targets)districts.add(CapitalLife.byId.get(id).ward);
    const canals=wallet.capital?.canals;
    if(canals===1||canals===3)districts.add('west');
    if(canals===1||canals===2)districts.add('east');
    Hometown.highlight(districts);
  }
  function refreshWallet(){
    wallet=GameProgress.read();changed?.(wallet);refreshTargets();
  }
  function close(){
    dialog.close();
    for(const p of people)p.button.remove();
    clearTimeout(noteTimer);note?.remove();note=null;
    people=[];hero=null;changed=null;wallet=null;capital=null;visitor=null;speaker=null;lastBridge=0;
    targets.clear();districts.clear();
  }
  function open(map,onChange,selectedHero){
    close();
    const town=map.villagers;
    if(!town)return;
    town.addPatrols?.();
    capital=map.capital?map:null;
    visitor=selectedHero;
    dialog.classList.toggle('capital',!!capital);
    wallet=GameProgress.read();changed=onChange;
    refreshTargets();
    people=[...(town.patrols||[]),...town.people].map((v,i)=>{
      const job=v.role.split('-')[0];
      const npcName=v.spec?v.spec.name:names[i%names.length];
      const npcRole=v.spec?v.spec.title:job[0].toUpperCase()+job.slice(1);
      const title=npcName+' · '+npcRole;
      const button=document.createElement('button');
      button.className='town-person';button.hidden=true;
      if(capital)button.dataset.resident=v.role;
      button.onclick=()=>talk(v);
      document.body.append(button);
      return {v,button,title,npcName,npcRole};
    });
  }
  function near(v){
    return hero&&v.anchor.visible&&Math.hypot(hero.x-v.x,hero.z-v.z)<=(capital?11:9)&&
      (!capital||capital.navigation.clear(hero,v));
  }
  function talkNearest(){
    const closest=people.filter(p=>near(p.v)).sort((a,b)=>
      Math.hypot(hero.x-a.v.x,hero.z-a.v.z)-Math.hypot(hero.x-b.v.x,hero.z-b.v.z))[0];
    return !!closest&&talk(closest.v);
  }
  function talk(v,reply='',isError=false){
    const person=people.find(p=>p.v===v);
    if(!person||!near(v))return false;
    speaker=v;
    wallet=GameProgress.read();
    const stage=wallet.shieldStage||0,herbs=wallet.herbs||0;
    dialog.replaceChildren();
    const title=document.createElement('strong'),line=document.createElement('p');
    title.id='town-speaker';title.textContent=person.title;dialog.append(title,line);
    function action(label,fn){
      const b=document.createElement('button');b.textContent=label;b.onclick=fn;dialog.append(b);return b;
    }
    function commit(next){
      if(!next||!GameProgress.save(next)){line.textContent='Could not save this change. Please try again.';return;}
      wallet=next;changed?.(wallet);
      talk(v);
    }
    if(capital){
      const spec=v.spec,shop=spec.shop;
      speakerStatus=v.status;
      const detail=document.createElement('small');
      const district=CapitalNavigation.stops.find(s=>s.id===spec.ward);
      detail.textContent=[district?.prompt,v.status].filter(Boolean).join(' · ');
      title.after(detail);
      line.textContent=spec.line;
      if(!reply&&['mara','iona','ada'].includes(spec.id)&&
        CapitalErrands.jobs.some(q=>(q.steps?.[0].who||q.receiver)===spec.id&&!wallet.capital?.[q.id])){
        const hint=document.createElement('small');
        hint.textContent='Accept this request at Home → Quests → Roadwatch.';
        dialog.append(hint);
      }
      function finish(error,text){
        refreshWallet();
        talk(v,error||text,!!error);
      }
      if(reply){
        const feedback=document.createElement('p');feedback.setAttribute('role','status');
        feedback.className=isError?'error':'reply';feedback.textContent=reply;dialog.append(feedback);
      }
      if(v.role===shieldContacts[stage]){
        line.textContent=stage===3?'That buckle fits. The watch can use this shield tonight.':lines[stage];
        action(actions[stage],()=>{
          const now=GameProgress.read();
          if(now.shieldStage!==stage)return talk(v);
          if(stage===3)return finish(QuestBook.claim(visitor,'stormwall','shield'),'Shield delivered · +25 gold');
          finish(GameProgress.save({...now,shieldStage:stage+1})?'':'Could not save progress.',
            stage===1?'Strap collected · Find Vale in Crown Gardens.':'Buckle collected · Visit Lina’s forge or turn in at home.');
        });
      }
      for(const q of CapitalErrands.catalog(wallet)){
        if(q.who!==v.role)continue;
        if(q.state==='turn-in'){
          line.textContent=q.thanks;
          action('Turn in · '+q.title+' · +'+q.reward+' gold',()=>
            finish(QuestBook.claim(visitor,'stormwall',q.id),q.title+' · +'+q.reward+' gold'));
        }else{
          line.textContent=q.action.text;
          if(q.id==='remedy'&&v.role==='ada')line.textContent+=' You have '+herbs+' market herbs.';
          action(q.action.action,()=>{
            const error=CapitalErrands.advance(q.id,v.role);
            const next=CapitalErrands.catalog(GameProgress.read()).find(job=>job.id===q.id);
            finish(error,next.progress);
          });
        }
      }
      if(shop){
        if(shop==='forge')action('Gather & craft',()=>{dialog.close();FieldUI.openDesk();});
        const purse=document.createElement('p');purse.className='purse';
        purse.textContent=wallet.coins.toLocaleString()+' gold · '+herbs+(herbs===1?' herb':' herbs');
        dialog.append(purse);
        if(!CapitalLife.onDuty(spec,capital.sky.hour)){
          purse.textContent+=' · Shop opens at 06:00';
        }else for(const offer of CapitalErrands.stock[shop]){
          const item=offer.slot!==undefined?CapitalErrands.gear(offer):null;
          const name=item?Equipment.name(visitor||{},item):offer.label;
          const b=action('',()=>{
            if(!near(v)||!CapitalLife.onDuty(spec,capital.sky.hour)){talk(v);return;}
            finish(CapitalErrands.trade(visitor,shop,offer.id),item?name+' added to your bag.':
              offer.id==='sell'?'Herb sold · +3 gold':offer.id==='bundle'?'Five herbs added.':'One herb added.');
          });
          b.className='offer';b.dataset.offer=offer.id;
          b.disabled=wallet.coins<offer.cost||(!herbs&&offer.cost<0)||!!item&&!visitor;
          if(item)b.append(RelicArt(visitor||{},item));
          else b.insertAdjacentHTML('afterbegin',RelicArt.shop('herbs'));
          const text=document.createElement('span');text.textContent=name;
          if(item){
            const stats=document.createElement('small');stats.textContent=Equipment.describe(item);text.append(stats);
          }
          const price=document.createElement('b');price.textContent=(offer.cost<0?'+':'')+Math.abs(offer.cost)+'g';
          b.append(text,price);
        }
      }
    }else if(stage>0&&stage<4&&v.role===tasks[stage]){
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
  function draw(camera,me,active,party){
    if(!wallet||!people.length)return;
    hero=active?me:null;
    if(dialog.open&&(!active||(capital&&!near(speaker))))dialog.close();
    else if(dialog.open&&capital&&speaker.status!==speakerStatus)talk(speaker);
    if(capital&&active){
      const bridge=Math.abs(me.z)<=3&&Math.abs(Math.abs(me.x)-54)<=3?Math.sign(me.x):0;
      if(bridge&&bridge!==lastBridge){
        const result=CapitalErrands.inspectBridge(me);
        if(result){
          refreshWallet();
          if(!note){note=document.createElement('div');note.id='capital-note';note.setAttribute('role','status');}
          note.textContent=result.text;document.body.append(note);clearTimeout(noteTimer);
          noteTimer=setTimeout(()=>note?.remove(),4200);
        }
      }
      lastBridge=bridge;
    }
    camera.updateMatrixWorld();
    const occupied=[];
    const target=tasks[wallet.shieldStage||0];
    const priority=people.find(p=>p.v.role===target);
    const ordered=capital&&targets.size?[...people].sort((a,b)=>Number(targets.has(b.v.role))-Number(targets.has(a.v.role))):
      priority?[priority,...people.filter(p=>p!==priority)]:people;
    const chat=document.getElementById('chat')?.getBoundingClientRect();
    for(const {v,button,npcName,npcRole} of ordered){
      if(!active||!near(v)){
        button.hidden=true;continue;
      }
      point.set(v.x,(v.y||0)+(v.height||1.9)+.35,v.z).project(camera);
      let x=(point.x+1)*innerWidth/2;
      let y=(1-point.y)*innerHeight/2;
      if(capital&&chat)y-=32;
      const edge=capital&&v.spec.ward&&Math.abs(point.x)<=1.65;
      if(point.z>1||point.z< -1||(!edge&&(x<0||x>innerWidth))||y>innerHeight-45){button.hidden=true;continue;}
      const direction=x<0?'‹ ':x>innerWidth?'› ':'';
      const pad=capital?Math.min(87,innerWidth*.24):63;
      x=Math.max(pad,Math.min(innerWidth-pad,x));
      if(chat && x<chat.right+62 && y>chat.top && y<chat.bottom+32)y=chat.bottom+32;
      y=Math.max(70,y);
      while(occupied.some(q=>Math.abs(x-q.x)<2*pad&&Math.abs(y-q.y)<35))y+=35;
      if(y>innerHeight-40){button.hidden=true;continue;}
      occupied.push({x,y});
      const marked=capital?targets.has(v.role):tasks[wallet.shieldStage||0]===v.role;
      // Conversations don't reserve the resident. Other players may join
      // without interrupting a purchase or advancing anyone else's request.
      const talking=capital&&party?.filter(p=>p.id!==me.id&&!p.offline&&p.resident===v.role).length;
      const labelName=direction+(marked?'◆ ':'')+npcName;
      const labelRole=talking?`<${talking} talking>`:(npcRole?`<${npcRole}>`:'');
      const key=labelName+'|'+labelRole;
      if(capital)button.toggleAttribute('data-target',marked);
      if(button.dataset.plate!==key){
        button.dataset.plate=key;
        button.replaceChildren();
        const nameEl=document.createElement('span');
        nameEl.textContent=labelName;
        button.append(nameEl);
        if(labelRole){
          const roleEl=document.createElement('span');
          roleEl.className='npc-role';
          roleEl.textContent=labelRole;
          button.append(roleEl);
        }
      }
      button.hidden=false;
      button.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-100%)';
    }
  }
  return {open,close,draw,talk,talkNearest,targets,districts,
    get resident(){return capital&&dialog.open?speaker?.spec?.id:undefined},
    get busy(){return dialog.open}};
})();
