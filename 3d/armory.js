'use strict';
window.Armory = (() => {
  const gear=Equipment;
  const effects=['Adds 6 fire damage.','Chills the target for 1.6 seconds.','Adds 3 damage and 60% more knockback.'];
  const slotOrder=[3,1,6,4,5,7,2,0];
  function node(parent,tag,cls,text){
    const el=document.createElement(tag);
    el.className=cls;
    if(text!=null)el.textContent=text;
    parent.append(el);
    return el;
  }
  function button(parent,cls,label,click){
    const el=node(parent,'button',cls,label);
    el.type='button';el.onclick=click;
    return el;
  }
  function mount(body,hero,spec,options){
    const dialog=body.closest('dialog');
    dialog.classList.add('inspecting');
    const bag=hero.bag ||= [];
    const stage=document.getElementById('modelStage');
    const home=stage.parentNode, next=stage.nextSibling;
    const sheet=node(body,'div','armory');
    if(options.readOnly)sheet.classList.add('read-only');
    const left=node(sheet,'div','arm-hero');
    const rank=Warband.rank(hero.xp);
    node(left,'strong','arm-name',hero.name);
    node(left,'div','arm-sub',`Level ${rank.level} ${spec.className} · ${rank.xp} / ${rank.xpNext} XP`);
    const frame=node(left,'div','arm-frame');
    const first=node(frame,'div','arm-slots');
    frame.append(stage);
    const last=node(frame,'div','arm-slots');
    const summary=node(left,'div','arm-summary');
    const right=node(sheet,'div','arm-pack');
    const detail=node(right,'div','arm-detail');
    detail.setAttribute('aria-live','polite');
    const heading=node(right,'div','arm-head');
    const grid=node(right,'div','arm-grid');
    const guide=node(right,'details','arm-salvage-guide');
    node(guide,'summary','','Salvage returns');
    const table=node(guide,'table','');
    table.innerHTML='<thead><tr><th>Item</th><th>Common · Uncommon · Rare</th><th>Epic</th><th>Legendary</th></tr></thead><tbody><tr><th>Helm · Armor · Weapon</th><td>2 shards</td><td>3 shards</td><td>15 shards · 2,000 gold</td></tr><tr><th>Gloves</th><td>1 shard</td><td>3 shards</td><td>15 shards · 2,000 gold</td></tr><tr><th>Other gear</th><td>1 shard</td><td>2 shards</td><td>15 shards · 2,000 gold</td></tr></tbody>';
    guide.append(table);
    const status=node(right,'div','arm-status');
    status.setAttribute('role','status');
    const sorted=()=>bag.filter(i=>!i.worn).sort((a,b)=>b.tier-a.tier);
    let selected=sorted()[0]||gear.equipped(hero,0)||bag[0];
    let empty=0;
    function choose(item,slot){
      selected=item;empty=slot;
      showDetail();
      for(const el of sheet.querySelectorAll('[data-slot]')){
        el.setAttribute('aria-pressed',selected?el.item===selected:Number(el.dataset.slot)===empty && !el.item);
      }
    }
    function tile(parent,slot,item){
      const el=button(parent,'arm-tile','',()=>choose(item,slot));
      el.dataset.slot=slot;el.item=item;
      const label=item?`${gear.title(item)}, ${gear.name(hero,item)}, ${gear.describe(item)}${item.worn?', equipped':''}`:`Empty ${gear.slots[slot]}`;
      el.title=label;el.setAttribute('aria-label',label);
      const art=RelicArt(hero,item||{slot,tier:0,element:1});
      if(!item)el.classList.add('vacant');
      el.append(art);
      if(parent!==grid)node(el,'small','',gear.slots[slot]);
      else if(gear.power(item)>gear.bonus(hero,slot))node(el,'b','arm-up','↑');
    }
    function change(item,action){
      if(options.readOnly)return;
      if(item.worn||!bag.includes(item))return;
      const previous=gear.equipped(hero,item.slot);
      const index=bag.indexOf(item);
      const remove=action!=='equip';
      const quote=action==='salvage'?Equipment.salvageQuote(item):null;
      const wallet=quote?GameProgress.read():null,shards=hero.shards||0;
      if(quote){
        if(wallet.coins<quote.cost){status.textContent='Not enough gold to salvage this item.';return;}
        hero.shards=shards+quote.shards;
        if(quote.cost&&!GameProgress.save({...wallet,coins:wallet.coins-quote.cost})){
          hero.shards=shards;status.textContent='Could not save gold. Salvage cancelled.';return;
        }
      }
      if(remove)bag.splice(index,1);
      else gear.equip(hero,item);
      if(!Warband.save(hero)){
        if(remove)bag.splice(index,0,item);
        if(quote){hero.shards=shards;GameProgress.save(wallet);}
        else {item.worn=false;if(previous)previous.worn=true;}
        status.textContent='Could not save. Free up device storage and try again.';
        return;
      }
      if(remove){
        if(action==='salvage'){
          status.textContent=`Salvaged for ${quote.shards} shards${quote.cost?' · '+quote.cost.toLocaleString()+' gold paid':''}.`;
          options.onChange();draw();showDetail();return;
        }
        if(action==='sell' && options.sell()===false){
          bag.splice(index,0,item);
          status.textContent=Warband.save(hero)?'Could not bank gold. Sale cancelled.':'Storage error. Could not restore the item.';
          return;
        }
        selected=previous||sorted()[0]||bag[0];
      }else if(CharacterPreview.model)gear.paint(CharacterPreview.model.root,hero);
      options.onChange();
      draw();
      status.textContent=action==='sell'?'Sold for 10 gold.':action==='discard'?'Item discarded.':`${gear.title(item)} equipped.`;
    }
    function showDetail(){
      detail.replaceChildren();status.textContent='';
      if(!selected){
        node(detail,'strong','arm-title',gear.slots[empty]+' · Empty');
        node(detail,'div','arm-copy','Elites can drop Common, Rare or Epic gear. Dragons can drop Epic or Legendary trophies. Your first piece in each slot equips automatically.');
        return;
      }
      const item=selected, old=gear.equipped(hero,item.slot);
      const line=node(detail,'div','arm-line');
      line.append(RelicArt(hero,item));
      const text=node(line,'div','');
      const title=node(text,'strong','arm-title',gear.title(item));
      title.style.color=gear.hues[item.tier];
      node(text,'div','arm-kind',gear.name(hero,item));
      node(text,'div','arm-bonus',gear.describe(item));
      if(gear.trophy(item)){
        const dragon={dragon:'Ash',wyrm:'Inferno',ice:'Ice'}[item.source];
        node(detail,'div','arm-compare',`${dragon} Dragon trophy · +1 ${item.slot?'percentage point':'damage'} included`);
      }
      if(!item.worn && old){
        const diff=gear.power(item)-gear.power(old);
        const comparison=diff>0?'Upgrade':diff<0?'Downgrade':'Equal power';
        node(detail,'div','arm-compare',`${comparison} · Wearing ${gear.title(old)} (${gear.describe(old)})`);
      }
      if(item.slot<3){
        const trial=item.worn?hero:{bag:bag.filter(i=>i!==old&&i!==item).concat({...item,worn:true})};
        const weapon=gear.equipped(trial,0);
        const effect=weapon?`${gear.elements[weapon.element]} ${gear.resonance(trial)}/3 · ${gear.procPercent(trial)}% on hit. ${effects[weapon.element]}`:'Match your weapon, armour and ring to boost enchantments.';
        node(detail,'div','arm-copy',(item.worn?'':'If equipped: ')+effect);
      }
      if(item.worn)node(detail,'div','arm-worn','Equipped');
      else {
        const actions=node(detail,'div','arm-actions');
        button(actions,'pick-main','Equip',()=>change(item,'equip'));
        const quote=Equipment.salvageQuote(item);
        button(actions,'salvage-item',`Salvage · ${quote.shards} shards${quote.cost?' · '+quote.cost.toLocaleString()+' gold':''}`,()=>{
          actions.replaceChildren();node(actions,'p','arm-compare',`Salvage ${gear.name(hero,item)} for ${quote.shards} shards${quote.cost?' and pay '+quote.cost.toLocaleString()+' gold':''}?`);
          button(actions,'','Cancel',showDetail);button(actions,'remove-save','Confirm salvage',()=>change(item,'salvage'));
        },GameProgress.read().coins<quote.cost);
        const confirm=(copy,label,action)=>{
          actions.replaceChildren();
          node(actions,'div','arm-compare',copy);
          button(actions,'','Cancel',showDetail);
          button(actions,'remove-save',label,()=>change(item,action));
        };
        if(options.sell)button(actions,'','Sell · 10 gold',()=>
          confirm(`Sell ${gear.title(item)} for 10 gold?`,'Confirm sale','sell'));
        button(actions,'','Discard',()=>
          confirm(`Discard ${gear.title(item)}? It will be lost.`,'Confirm discard','discard'));
      }
    }
    function draw(){
      first.replaceChildren();last.replaceChildren();grid.replaceChildren();
      slotOrder.forEach((slot,i)=>tile(i<4?first:last,slot,gear.equipped(hero,slot)));
      const spare=sorted();
      heading.textContent=options.readOnly?'Equipped gear':`Backpack · ${spare.length} spare · ${bag.length}/24 total`;
      if(!options.readOnly){
        for(const item of spare)tile(grid,item.slot,item);
        if(!spare.length)node(grid,'span','arm-empty','No spare gear. Tap a slot to inspect it.');
      }
      summary.replaceChildren();
      const stats=options.stats?.()||[['Damage','+'+gear.bonus(hero,0)],['Defence','+'+gear.bonus(hero,1)+'%'],['Critical','+'+gear.bonus(hero,2)+'%']];
      for(const [label,value] of stats){
        const cell=node(summary,'span','',label);
        node(cell,'b','',value);
      }
      choose(selected,empty);
    }
    draw();
    CharacterPreview.select({...spec,look:hero.look,bag,name:hero.name});
    CharacterPreview.setPaused(false);
    function release(){
      dialog.removeEventListener('close',release);
      home.insertBefore(stage,next);
      sheet.remove();
      dialog.classList.remove('inspecting');
      if(options.restore)options.restore();
      else CharacterPreview.setPaused(true);
    }
    dialog.addEventListener('close',release);
    return release;
  }
  let toast,timer;
  function pickup(hero,item){
    if(!toast)toast=node(document.body,'div','loot-notice');
    toast.replaceChildren(RelicArt(hero,item));
    const text=node(toast,'div','');
    node(text,'strong','',gear.trophy(item)?gear.title(item):gear.name(hero,item)).style.color=gear.hues[item.tier];
    node(text,'small','',`${gear.describe(item)} · ${item.worn?'Equipped':'Collected'}`);
    toast.hidden=false;clearTimeout(timer);
    timer=setTimeout(()=>toast.hidden=true,2400);
  }
  return {mount,pickup};
})();
