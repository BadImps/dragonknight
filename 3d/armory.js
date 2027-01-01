'use strict';
window.Armory = (() => {
  const portraits=document.currentScript?.src.replace(/[^/]+$/, '') || '';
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
  const shortName=(hero,item)=>item?`${gear.elements[item.element]} ${gear.kind(hero,item)}${item.upgrade?' +'+item.upgrade:''}`:'';
  function mount(body,hero,spec,options){
    const dialog=body.closest('dialog');
    dialog.classList.add('inspecting');
    const bag=hero.bag ||= [];
    // unseen indicators (clear per-item when viewed/selected)
    let newCount = Math.max(0, hero.unseenGear||0);
    const newIds = new Set();
    for(let i=bag.length-1; i>=0 && newIds.size<newCount; i--){ if(!bag[i].worn) newIds.add(bag[i]); }
    const markSeen = (item)=>{
      if(!item || !newIds.has(item)) return;
      newIds.delete(item);
      hero.unseenGear = Math.max(0, (hero.unseenGear||0) - 1);
      Warband.save(hero);
      options.onSeen?.(hero.unseenGear);
    };
    const reconcileUnseen = (spareLen)=>{
      const cur = Math.max(0, hero.unseenGear||0);
      const clamped = Math.min(cur, Math.max(0, spareLen));
      if (clamped !== cur) {
        hero.unseenGear = clamped;
        Warband.save(hero);
        options.onSeen?.(clamped);
      }
    };
    const stage=document.getElementById('modelStage');
    const home=stage.parentNode, next=stage.nextSibling;
    const sheet=node(body,'div','armory');
    if(options.readOnly)sheet.classList.add('read-only');
    const left=node(sheet,'div','arm-hero');
    const rank=Warband.rank(hero.xp);
    const identity=node(left,'div','arm-identity');
    const crest=node(identity,'img','arm-crest');
    const role=({classic:'knight',auric:'reaver',auricf:'rogue',scout:'archer',sentinel:'mage'})[hero.loadout] || spec.className?.toLowerCase() || 'knight';
    crest.src=portraits+'portraits/classes/'+role+'.webp';
    crest.alt='';
    const title=node(identity,'div','arm-identity-text');
    node(title,'strong','arm-name',hero.name);
    node(title,'div','arm-sub',`Level ${rank.level} ${spec.className || role[0].toUpperCase()+role.slice(1)} · ${rank.xp} / ${rank.xpNext} XP`);
    const frame=node(left,'div','arm-frame');
    const first=node(frame,'div','arm-slots');
    frame.append(stage);
    const last=node(frame,'div','arm-slots');
    const summary=node(left,'div','arm-summary');
    const right=node(sheet,'div','arm-pack');
    const heading=node(right,'div','arm-head');
    const controls=node(right,'div','inv-controls arm-controls');
    controls.innerHTML = '<input id="armSearch" class="inv-search" type="search" placeholder="Search items..." aria-label="Search items"><select id="armFilter" class="inv-filter" aria-label="Filter items"><option value="all">All items</option><option value="weapon">Weapons</option><option value="armor">Armor</option><option value="helm">Helms / Crowns</option><option value="gloves">Gloves / Grasps</option><option value="boots">Boots</option><option value="signet">Signets / Rings</option><option value="amulet">Amulets</option><option value="cloak">Cloaks</option></select><button type="button" id="armJunk" class="arm-bulk-btn ghost" title="Select every unworn Common and Uncommon item">Select Common &amp; Uncommon</button>';
    dialog.querySelectorAll?.('.arm-bulk').forEach(n=>n.remove());
    const bulkBar=node(dialog,'div','arm-bulk hidden');
    bulkBar.innerHTML = '<span class="arm-bulk-count">0 selected</span><div class="arm-bulk-actions"><button type="button" class="arm-bulk-btn" data-bulk="sell-gold">Sell for gold</button><button type="button" class="arm-bulk-btn" data-bulk="sell-shards">Sell for shards</button><button type="button" class="arm-bulk-btn danger" data-bulk="discard">Discard</button><button type="button" class="arm-bulk-btn ghost" data-bulk="cancel">Cancel</button></div>';
    const grid=node(right,'div','arm-grid');
    const status=node(right,'div','arm-status');
    status.setAttribute('role','status');
    let selectMode=false;
    const selectedItems=new Set();
    const slotNamesList = (gear.slots) || ['Weapon','Armour','Ring','Helm','Boots','Amulet','Gloves','Cloak'];
    const getItemName = (item)=> (item.name || (gear.name ? gear.name(hero,item) : null) || (gear.title ? gear.title(item) : null) || 'Item').trim();
    const matchesFilter = (item, filter)=>{
      if(!filter || filter==='all') return true;
      if(filter==='armor') return [1,3,4,6,7].includes(item.slot);
      if(filter==='weapon') return item.slot===0;
      const key = ({0:'weapon',1:'armor',2:'signet',3:'helm',4:'boots',5:'amulet',6:'gloves',7:'cloak'})[item.slot] || 'other';
      return key===filter;
    };
    const syncBulk = ()=>{
      bulkBar.classList.toggle('hidden', !selectMode);
      bulkBar.querySelector('.arm-bulk-count').textContent = selectedItems.size + ' selected';
      sheet.classList.toggle('select-mode', selectMode);
    };
    const exitSelectMode = ()=>{ selectMode=false; selectedItems.clear(); syncBulk(); draw(); };
    bulkBar.addEventListener('click', (e)=>{
      const btn=e.target.closest('[data-bulk]'); if(!btn) return;
      const action=btn.dataset.bulk;
      if(action==='cancel'){ exitSelectMode(); status.textContent='Selection cancelled.'; return; }
      if(!selectedItems.size){ status.textContent='Select at least one item.'; return; }
      bulkAction(action);
    });
    controls.querySelector('#armJunk')?.addEventListener('click', ()=>{
      if(options.readOnly) return;
      const junk=bag.filter(it=>!it.worn && (it.tier||0)<=1);
      if(!junk.length){ status.textContent='No unworn Common or Uncommon items.'; return; }
      selectMode=true; selectedItems.clear(); junk.forEach(it=>selectedItems.add(it));
      syncBulk(); draw();
      status.textContent=`${junk.length} Common & Uncommon item(s) selected. Choose Sell or Salvage.`;
    });
    controls.querySelector('#armSearch').addEventListener('input', ()=>draw());
    controls.querySelector('#armFilter').addEventListener('change', ()=>draw());
    // WoW-style item card: it floats beside the pressed tile instead of
    // holding a permanent row above the inventory.
    const detail=node(dialog,'div','arm-detail arm-tooltip');
    detail.hidden=true;detail.setAttribute('aria-live','polite');
    const menu=node(dialog,'div','arm-menu');
    menu.hidden=true;menu.setAttribute('role','menu');menu.setAttribute('aria-label','Item actions');
    const improves=item=>gear.power(item)>gear.bonus(hero,item.slot);
    function sorted(){
      // Preserve newest-first order within each group without moving saved items.
      const upgrades=[],others=[];
      for(let i=bag.length-1;i>=0;i--){
        const item=bag[i];
        if(!item.worn)(improves(item)?upgrades:others).push(item);
      }
      return upgrades.concat(others);
    }
    let selected=sorted()[0]||gear.equipped(hero,0)||bag[0];
    let empty=0, anchor=null, menuAnchor=null;
    function syncPressed(){
      for(const el of sheet.querySelectorAll('[data-slot]')){
        el.setAttribute('aria-pressed',selected?el.item===selected:String(Number(el.dataset.slot)===empty&&!el.item));
        el.setAttribute('aria-expanded',String(!menu.hidden&&el===menuAnchor));
      }
    }
    function choose(item,slot,anchorEl){
      selected=item;empty=slot;
      syncPressed();
      if(anchorEl)showDetail(anchorEl);
    }
    function place(el){
      if(!el||!el.isConnected)return;
      const r=el.getBoundingClientRect(), size=detail.getBoundingClientRect();
      const left=Math.max(8,Math.min(innerWidth-size.width-8,r.left+r.width/2-size.width/2));
      let top=r.top-size.height-10;
      if(top<8)top=Math.min(innerHeight-size.height-8,r.bottom+10);
      top=Math.max(8,top);
      detail.style.left=left+'px';detail.style.top=top+'px';
    }
    function showDetail(el){
      anchor=el;
      detail.replaceChildren();
      if(!selected){
        node(detail,'strong','arm-title',gear.slots[empty]+' · Empty');
        node(detail,'div','arm-copy','Dragons always drop trophy gear. Elites drop gear often, and a pity counter guarantees steady finds even on tough waves. Your first piece in each slot equips automatically.');
      } else {
        const item=selected, old=gear.equipped(hero,item.slot);
        const line=node(detail,'div','arm-line');
        line.append(RelicArt(hero,item));
        const text=node(line,'div','');
        const title=node(text,'strong','arm-title',gear.title(item));
        title.style.color=gear.hues[item.tier];
        node(text,'div','arm-kind',gear.name(hero,item));
        node(text,'div','arm-bonus',gear.describe(item));
        const affixLines = (gear.bonusLines ? gear.bonusLines(item) : (item.affixes||[]).map(a=>a.text));
        if(affixLines && affixLines.length){
          const al = node(detail,'div','arm-affixes');
          affixLines.forEach(line => node(al,'div','arm-affix', line));
        }
        if(gear.trophy(item)){
          const dragon={dragon:'Ash',wyrm:'Inferno',ice:'Ice',arcane:'Arcane',ash:'Ash',sandKing:'Sand King',storm:'Storm',black:'Black'}[item.source];
          node(detail,'div','arm-compare',`${dragon} Dragon trophy · +1 ${item.slot?'percentage point':'damage'} included`);
        }
        if(!item.worn && old){
          const diff=gear.power(item)-gear.power(old);
          const comparison=diff>0?'Upgrade':diff<0?'Downgrade':'Equal power';
          const cmp=node(detail,'div','arm-compare',`${comparison} · Wearing ${gear.title(old)} (${gear.describe(old)})`);
          if(diff){
            const pct=gear.power(old)?Math.round(diff/Math.abs(gear.power(old))*100):0;
            const d=node(cmp,'strong','arm-delta '+(diff>0?'up':'down'),` ${diff>0?'▲ +':'▼ '}${Math.round(diff*10)/10}${pct?` (${pct>0?'+':''}${pct}%)`:''}`);
            d.style.color=diff>0?'#6dff8f':'#ff6d6d';
          }
        }
        if(item.slot<3){
          const trial=item.worn?hero:{bag:bag.filter(i=>i!==old&&i!==item).concat({...item,worn:true})};
          const weapon=gear.equipped(trial,0);
          const effect=weapon?`${gear.elements[weapon.element]} ${gear.resonance(trial)}/3 · ${gear.procPercent(trial)}% on hit. ${effects[weapon.element]}`:'Match your weapon, armour and ring to boost enchantments.';
          node(detail,'div','arm-copy',(item.worn?'':'If equipped: ')+effect);
        }
        // Set bonus (WoW-style): green+ and Ward/Crown/Grasp only
        const titlesBySlot = ['Oath','Ward','Signet','Crown','Stride','Heart','Grasp','Mantle'];
        const elementNames = ['Cinder','Glacier','Tempest'];
        const setEligible = (it)=> (it?.tier??0) >= 1 && ['Ward','Crown','Grasp'].includes(titlesBySlot[it?.slot] || '');
        const setNameForItem = (it)=>{
          if(!it) return null;
          if(it.set || it.setName) return String(it.set || it.setName);
          const nm = String(it.name||'');
          for(const k of ['Cinder','Glacier','Tempest','Briarheart']) if(nm.toLowerCase().includes(k.toLowerCase())) return k;
          if(Number.isInteger(it.element) && elementNames[it.element]) return elementNames[it.element];
          return null;
        };
        const sn = setEligible(item) ? setNameForItem(item) : null;
        if(sn){
          const SET_RULES = { Cinder:{bonus3:'18% Fire Damage. Hits may ignite enemies.'}, Glacier:{bonus3:'18% Frost Damage. Hits may chill enemies.'}, Tempest:{bonus3:'18% Storm Damage. Hits may shock enemies.'}, Briarheart:{bonus3:'18% on Hit. Adds 6 Earth Damage.'} };
          const PIECES = [{slot:1,label:'Ward (Armour)'},{slot:3,label:'Crown (Helm)'},{slot:6,label:'Grasp (Gloves)'}];
          const bagAll = (hero.bag||[]).slice();
          const pieces = PIECES.map(p=>{
            const ownedItem = bagAll.find(it => setEligible(it) && setNameForItem(it)===sn && it.slot===p.slot);
            return { name: sn+' '+p.label, owned: !!ownedItem };
          });
          const owned = pieces.filter(p=>p.owned).length;
          const wrap=node(detail,'div','arm-set wow-set');
          node(wrap,'div','wow-set-name', sn+' ('+owned+'/'+pieces.length+')');
          const list=node(wrap,'div','wow-set-pieces');
          pieces.forEach(p=>{ node(list,'div','wow-set-piece '+(p.owned?'owned':'missing'), p.name); });
          node(wrap,'div','wow-set-sep','');
          node(wrap,'div','wow-set-bonus '+(owned>=3?'active':'inactive'), 'Set Bonus (3): '+((SET_RULES[sn]||{}).bonus3||'Unique set bonus.'));
        }
        if(item.setId && window.GearDB){
          const def=(GearDB.sets[hero.loadout]||[]).find(s=>s.id===item.setId);
          const act=GearDB.evaluateSetBonuses(hero).find(s=>s.setId===item.setId);
          if(def){
            const have=act?act.count:0, box=node(detail,'div','arm-set wow-set');
            node(box,'div','wow-set-name',`${def.name} (${have}/5 worn)`);
            [2,3,5].forEach(n=>node(box,'div','wow-set-bonus '+(have>=n?'active':'inactive'),`(${n}) ${def.bonuses[n]}`));
          }
        }
        if(item.worn)node(detail,'div','arm-worn','Equipped');
      }
      if(!options.readOnly)node(detail,'div','arm-hint','Tap again to close · Hold an item for actions');
      detail.hidden=false;
      place(el);
    }
    function hideDetail(){detail.hidden=true;anchor=null}
    function hideMenu(){
      menu.hidden=true;
      for(const el of sheet.querySelectorAll('[data-held]'))delete el.dataset.held;
      if(menuAnchor){menuAnchor.setAttribute('aria-expanded','false');menuAnchor=null}
    }
    function openMenu(item,slot,el,x,y){
      hideMenu();hideDetail();
      menuAnchor=el;menu.replaceChildren();
      const add=(label,run,cls)=>{
        const b=button(menu,'arm-menu-item'+(cls?' '+cls:''),label,()=>{hideMenu();run()});
        b.setAttribute('role','menuitem');
        return b;
      };
      add('Inspect',()=>{ if(item) markSeen(item); choose(item,slot,el); });
      if(item&&!item.worn&&!options.readOnly){
        add(selectMode ? 'Select / Deselect' : 'Select', ()=>{
          if(!selectMode){ selectMode=true; selectedItems.clear(); }
          if(selectedItems.has(item)) selectedItems.delete(item); else selectedItems.add(item);
          markSeen(item);
          syncBulk(); draw();
        });
      }
      if(item&&item.worn&&!options.readOnly)add('Unequip',()=>unequip(item));
      if(item&&!options.readOnly){
        if(!item.worn)add('Equip',()=>change(item,'equip'));
        const quote=Equipment.salvageQuote(item);
        add(`Salvage · ${quote.shards} shards${quote.cost?' · '+quote.cost.toLocaleString()+' gold':''}`,()=>{
          ask(`Salvage ${gear.name(hero,item)} for ${quote.shards} shards${quote.cost?' and pay '+quote.cost.toLocaleString()+' gold':''}?`,'Confirm salvage',()=>change(item,'salvage'));
        },'danger');
        if(options.sell)add('Sell · 10 gold',()=>{
          ask(`Sell ${gear.title(item)} for 10 gold?`,'Confirm sale',()=>change(item,'sell'));
        });
        add('Discard',()=>{
          ask(`Discard ${gear.title(item)}? It will be lost.`,'Confirm discard',()=>change(item,'discard'));
        },'danger');
      }
      if(el){el.dataset.held='1';el.setAttribute('aria-expanded','true')}
      menu.hidden=false;
      const box=menu.getBoundingClientRect();
      menu.style.left=Math.max(8,Math.min(innerWidth-box.width-8,x))+'px';
      menu.style.top=Math.max(8,Math.min(innerHeight-box.height-8,y))+'px';
      menu.querySelector('button')?.focus({preventScroll:true});
    }
    function ask(copy,label,run){
      menu.replaceChildren();
      node(menu,'p','arm-compare',copy);
      const row=node(menu,'div','arm-confirm');
      button(row,'','Cancel',hideMenu);
      button(row,'remove-save',label,()=>{hideMenu();run()});
    }
    function bind(el,item,slot){
      let timer=0,start=null;
      const stop=()=>{clearTimeout(timer);timer=0;start=null};
      el.addEventListener('pointerdown',event=>{
        if(event.pointerType==='mouse'&&event.button!==0)return;
        start={x:event.clientX,y:event.clientY};
        clearTimeout(timer);
        timer=setTimeout(()=>{
          timer=0;
          openMenu(item,slot,el,event.clientX,event.clientY);
          try{navigator.vibrate?.(12)}catch{}
        },520);
      });
      el.addEventListener('pointermove',event=>{
        if(start&&Math.hypot(event.clientX-start.x,event.clientY-start.y)>14)stop();
      });
      for(const type of ['pointerup','pointercancel','pointerleave'])el.addEventListener(type,stop);
      el.addEventListener('click',event=>{
        if(el.dataset.held){delete el.dataset.held;event.preventDefault();return}
        stop();hideMenu();
        if(selectMode && item && !item.worn){
          if(selectedItems.has(item)) selectedItems.delete(item); else selectedItems.add(item);
          markSeen(item);
          syncBulk(); draw();
          return;
        }
        if(item){ markSeen(item); el.querySelector('.arm-new-dot')?.remove(); }
        if(!detail.hidden&&anchor===el)hideDetail();
        else choose(item,slot,el);
      });
      el.addEventListener('contextmenu',event=>{
        event.preventDefault();stop();
        openMenu(item,slot,el,event.clientX,event.clientY);
      });
      el.addEventListener('keydown',event=>{
        if(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')){
          event.preventDefault();
          const r=el.getBoundingClientRect();
          openMenu(item,slot,el,r.left+r.width/2,r.top+r.height/2);
        }else if(event.key==='Escape'){ if(selectMode) exitSelectMode(); else { hideMenu();hideDetail(); } }
      });
    }
    function tile(parent,slot,item){
      const el=node(parent,'button','arm-tile');
      el.type='button';el.dataset.slot=slot;el.item=item;
      const label=item?`${gear.title(item)}, ${gear.name(hero,item)}, ${gear.describe(item)}${item.worn?', equipped':''}`:`Empty ${gear.slots[slot]}`;
      el.title=label;el.setAttribute('aria-label',label);
      const art=RelicArt(hero,item||{slot,tier:0,element:1});
      if(!item)el.classList.add('vacant');
      el.append(art);
      node(el,'small','arm-tile-name',item?shortName(hero,item):gear.slots[slot]);
      if(parent===grid&&item&&improves(item))node(el,'b','arm-up','▲');
      if(parent===grid && item && newIds.has(item)) node(el,'i','inv-new-dot arm-new-dot','');
      if(parent===grid && item && selectMode){
        el.classList.add('selectable');
        const cb=node(el,'span','arm-check'+(selectedItems.has(item)?' checked':''));
        cb.setAttribute('aria-hidden','true');
        if(selectedItems.has(item)) el.classList.add('is-selected');
      }
      bind(el,item,slot);
    }
    function change(item,action){
      if(options.readOnly)return;
      if(!bag.includes(item))return;
      if(action==='equip'&&item.worn)return;
      const previous=gear.equipped(hero,item.slot);
      const wasWorn=!!item.worn;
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
      markSeen(item);
      if(remove){ item.worn=false; bag.splice(index,1); }
      else gear.equip(hero,item);
      if(!Warband.save(hero)){
        if(remove){ item.worn=wasWorn; bag.splice(index,0,item); }
        if(quote){hero.shards=shards;GameProgress.save(wallet);}
        else {item.worn=false;if(previous)previous.worn=true;}
        status.textContent='Could not save. Free up device storage and try again.';
        return;
      }
      if(remove){
        if(action==='salvage'){
          options.onChange();draw();
          status.textContent=`Salvaged for ${quote.shards} shards${quote.cost?' · '+quote.cost.toLocaleString()+' gold paid':''}.`;
          return;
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
    function bulkAction(action){
      if(options.readOnly) return;
      const items = Array.from(selectedItems).filter(it=>it && !it.worn && bag.includes(it));
      if(!items.length){ status.textContent='No valid items selected.'; return; }
      if(action==='sell-gold'){
        let removed=0;
        for(const item of items.slice()){
          const index=bag.indexOf(item);
          if(index<0 || item.worn) continue;
          markSeen(item);
          bag.splice(index,1);
          if(options.sell && options.sell()===false){ bag.splice(index,0,item); status.textContent='Could not sell an item. Stopped.'; break; }
          removed++;
        }
        if(!removed){ draw(); return; }
        if(!Warband.save(hero)){ status.textContent='Could not save changes. Free up device storage and try again.'; draw(); return; }
        selectedItems.clear(); selectMode=false; syncBulk(); options.onChange?.(); draw();
        status.textContent = `Sold ${removed} item(s) for ${removed*10} gold.`;
        return;
      }
      if(action==='sell-shards'){
        let totalCost=0, totalShards=0;
        const quotes = items.map(item=>({item, quote:Equipment.salvageQuote(item)}));
        quotes.forEach(({quote})=>{ totalCost += (quote.cost||0); totalShards += (quote.shards||0); });
        const wallet=GameProgress.read();
        if((wallet.coins||0) < totalCost){ status.textContent='Not enough gold to salvage selected items.'; return; }
        const prevShards = hero.shards||0;
        const prevBag = bag.slice();
        hero.shards = prevShards + totalShards;
        if(totalCost && !GameProgress.save({...wallet, coins: (wallet.coins||0) - totalCost})){
          hero.shards = prevShards; status.textContent='Could not save gold. Salvage cancelled.'; return;
        }
        for(const {item} of quotes){ const idx=bag.indexOf(item); if(idx>=0 && !item.worn){ markSeen(item); bag.splice(idx,1); } }
        if(!Warband.save(hero)){
          hero.bag.splice(0, hero.bag.length, ...prevBag);
          hero.shards = prevShards;
          if(totalCost) GameProgress.save(wallet);
          status.textContent='Could not save. Salvage cancelled.'; draw(); return;
        }
        const removed = prevBag.length - bag.length;
        selectedItems.clear(); selectMode=false; syncBulk(); options.onChange?.(); draw();
        status.textContent = `Salvaged ${removed} item(s) for ${totalShards} shards${totalCost? ' (-'+totalCost.toLocaleString()+' gold)':''}.`;
        return;
      }
      // discard
      const prevBag = bag.slice();
      for(const item of items){ const idx=bag.indexOf(item); if(idx>=0 && !item.worn){ markSeen(item); bag.splice(idx,1); } }
      const removed = prevBag.length - bag.length;
      if(!removed){ draw(); return; }
      if(!Warband.save(hero)){
        hero.bag.splice(0, hero.bag.length, ...prevBag);
        status.textContent='Could not save. Discard cancelled.'; draw(); return;
      }
      selectedItems.clear(); selectMode=false; syncBulk(); options.onChange?.(); draw();
      status.textContent = `Discarded ${removed} item(s).`;
    }
    function unequip(item){
      if(options.readOnly||!gear.unequip(hero,item))return;
      if(!Warband.save(hero)){
        item.worn=true;
        status.textContent='Could not save. Free up device storage and try again.';
        return;
      }
      if(CharacterPreview.model)gear.paint(CharacterPreview.model.root,hero);
      options.onChange();
      draw();
      status.textContent=`${gear.title(item)} unequipped.`;
    }
    function draw(){
      first.replaceChildren();last.replaceChildren();grid.replaceChildren();
      slotOrder.forEach((slot,i)=>tile(i<4?first:last,slot,gear.equipped(hero,slot)));
      const spareAll=sorted();
      const q=(controls.querySelector('#armSearch')?.value||'').trim().toLowerCase();
      const filter=controls.querySelector('#armFilter')?.value||'all';
      const spare = spareAll.filter(item=>{
        if(!matchesFilter(item,filter)) return false;
        if(!q) return true;
        const name=getItemName(item).toLowerCase();
        const type=(slotNamesList[item.slot]||'').toLowerCase();
        return name.includes(q) || type.includes(q);
      });
      heading.replaceChildren();
      reconcileUnseen(spareAll.length);
      node(heading,'strong','',options.readOnly?'Equipped gear':'Backpack');
      if(!options.readOnly)node(heading,'span','arm-capacity',`${spareAll.length} spare · ${bag.length} / ${gear.CAPACITY}`);
      if(!options.readOnly){
        for(const item of spare)tile(grid,item.slot,item);
        if(!spare.length)node(grid,'span','arm-empty', spareAll.length ? 'No items match your search/filter.' : 'No spare gear. Tap a slot to inspect it.');
      }
      syncBulk();
            summary.replaceChildren();
      const stats=options.stats?.()||[['Damage','+'+gear.bonus(hero,0)],['Defence','+'+gear.bonus(hero,1)+'%'],['Critical','+'+gear.bonus(hero,2)+'%']];
      for(const [label,value] of stats){
        const cell=node(summary,'span','',label);
        node(cell,'b','',value);
      }
      syncPressed();
      if(!detail.hidden){
        if(anchor&&anchor.isConnected)place(anchor);
        else hideDetail();
      }
    }
    function dismiss(event){
      if(detail.contains(event.target)||menu.contains(event.target)||event.target.closest?.('.arm-tile'))return;
      hideDetail();hideMenu();
    }
    sheet.addEventListener('pointerdown',dismiss);
    dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){hideDetail();hideMenu()}});
    draw();
    CharacterPreview.select({...spec,loadout:hero.loadout,look:hero.look,bag,name:hero.name});
    CharacterPreview.setPaused(false);
    function realign(){
      if(!detail.hidden)place(anchor);
      if(!menu.hidden)hideMenu();
    }
    window.addEventListener?.('resize',realign);
    function release(){
      window.removeEventListener?.('resize',realign);
      dialog.removeEventListener('close',release);
      reconcileUnseen(sorted().length);
      if (!options.readOnly && (hero.unseenGear||0) > 0) {
        hero.unseenGear = 0;
        Warband.save(hero);
        options.onSeen?.(0);
      }
      hideMenu();hideDetail();menu.remove();detail.remove();bulkBar.remove();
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
