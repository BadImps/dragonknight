'use strict';
// Shared controls for the solo menu and the connected room.
window.LobbyHome = (() => {
  const icon = name => '<i>' + LobbyIcons[name] + '</i>';
  const tile = (id, image, label) => '<button id="'+id+'">'+icon(image)+label+'</button>';
  const emotes = () => [
    ['wave','hand','Wave'],['dance','music-2','Dance'],
    ['salute','shield-check','Salute'],['cheer','party-popper','Cheer']
  ].map(([kind,image,label])=>'<button data-emote="'+kind+'">'+icon(image)+label+'</button>').join('');
  function markup(online=false) {
    return `<div class="lobby-home">
      <div class="lobby-layout${online?' co-op':''}" data-phase="lobby">
        ${online?'<canvas class="lobby-fx" aria-hidden="true"></canvas><div class="lobby-counter" role="status" hidden><small></small><strong></strong></div>':''}
        <div class="lobby-stage-names" aria-label="Heroes"></div>
        <div class="top">
          <button class="profile surface" id="home-profile"><img id="home-portrait" alt=""><span><b id="home-name"></b><small id="home-level"></small>${online?'<span class="lobby-track"><em id="party-xp"></em></span>':''}</span></button>
          <div class="logo">Dragonknight</div>
          <div class="wallet">
            <button class="surface" id="home-rewards" aria-label="Gold and daily bounty">${icon('coins')}<b id="home-coins"></b></button>
            <button class="surface" id="home-gems" aria-label="Forge shards">${icon('gem')}<b id="home-shards"></b></button>
          </div>
        </div>
        <button id="home-status"></button>
        <nav class="left">
          ${tile('btn-new','shield-user','My Heroes')}
          ${tile('btn-armory','backpack','Armory')}
          ${tile('btn-forge','anvil','Forge')}
        </nav>
        <nav class="right">
          <button id="btn-coop">${icon('users-round')}Party<span id="home-count">+</span></button>
          <button id="btn-quests">${icon('scroll-text')}Quests<span class="new" hidden></span></button>
          ${tile('btn-options','settings','Settings')}
        </nav>
        <div class="bottom">
          ${online?'<div class="surface emotes"><button id="emote-self" aria-label="Inspect your hero"><img alt=""><span></span></button>'+emotes()+'</div>':''}
          <button class="surface rank" id="home-inspect"><span><b id="home-rank"></b><small id="home-progress"></small></span><span class="lobby-track"><em id="home-xp"></em></span></button>
          <button class="surface map" id="home-battlefield">${icon('trees')}<span><b id="home-map"></b><small id="home-mission"></small></span>${icon('chevron-right')}</button>
          ${online?'<button class="lobby-play" id="readyBtn"></button><button class="lobby-play hidden" id="startBtn"></button>':
            '<button class="lobby-play" id="btn-continue">'+icon('swords')+'Enter World</button>'}
        </div>
      </div>
      <p id="menu-hint" role="status"></p>
      <dialog class="home-dialog" aria-labelledby="home-heading">
        <div class="home-heading"><h2 id="home-heading"></h2><button id="home-close" aria-label="Close">✕</button></div>
        <div class="home-body"></div>
      </dialog>
    </div>`;
  }

  function mount(container,context,actions) {
    const home=container.querySelector('.lobby-home');
    const $=id=>home.querySelector('#'+id);
    const dialog=home.querySelector('dialog'), body=home.querySelector('.home-body');
    let roster=[],mapId;
    const stage=LobbyStage.create(home,context,id=>inspect(roster.find(p=>p.id===id)));
    const online=!!actions.changeHero;
    $('home-close').onclick=()=>dialog.close();
    if(online){
      $('emote-self').onclick=()=>inspect(roster.find(p=>p.self));
      for(const b of home.querySelectorAll('[data-emote]')){
        b.onclick=()=>actions.emote(b.dataset.emote);
      }
    }
    function panel(title){
      $('home-heading').textContent=title;
      body.replaceChildren();
      if(!dialog.open)dialog.showModal();
      dialog.scrollTop=0;
    }
    function line(text){
      const p=document.createElement('p');p.textContent=text;body.append(p);
    }
    function button(text,fn,disabled=false){
      const b=document.createElement('button');b.textContent=text;b.disabled=disabled;
      b.onclick=fn;body.append(b);return b;
    }
    function inspect(p){
      if(!p)return;
      panel(p.name);
      line(LobbyStage.classes[p.loadout]+' · Level '+(p.level||1));
      line(p.status);
      for(const item of p.bag||[])if(item.worn)line(Equipment.name(p,item));
      if(p.self){
        button('Armory',armory);
        button('My Heroes',()=>{dialog.close();$('btn-new').click()});
      }
    }
    function changed(hero){
      dialog.close();
      if(online)actions.changeHero(hero);
      else actions.refresh();
    }
    function armory(){
      const hero=Warband.selected();
      panel('Armory');
      if(!hero?.bag?.length)line('Defeat enemies or complete a road watch contract to collect equipment.');
      for(const item of hero?.bag||[]){
        button((item.worn?'Equipped · ':'Equip · ')+Equipment.name(hero,item)+' · '+Equipment.describe(item),()=>{
          Equipment.equip(hero,item);
          if(Warband.save(hero))changed(hero);
          else line('Could not save equipment.');
        },!!item.worn);
      }
      if(hero){
        line('Armour colour');
        const select=document.createElement('select');
        select.setAttribute('aria-label','Armour colour');
        ['Original','Ruby','Sapphire','Jade','Amethyst','Gold'].forEach((name,n)=>select.add(new Option(name,n)));
        select.value=hero.look.armor;
        select.onchange=()=>{
          hero.look.armor=Number(select.value);
          if(Warband.save(hero))changed(hero);
          else line('Could not save armour colour.');
        };
        body.append(select);
      }
    }
    function forge(){
      panel('Forge');
      const hero=Warband.selected(), wallet=GameProgress.read();
      line(wallet.coins.toLocaleString()+' gold · '+(hero?.shards||0)+' shards');
      const equipped=hero?.bag?.filter(i=>i.worn)||[];
      if(!equipped.length)line('Equip gear in the Armory to temper it here.');
      for(const item of equipped){
        const cost=50*((item.upgrade||0)+1),max=item.upgrade>=15;
        button(Equipment.name(hero,item)+(max?' · Fully tempered':' · Temper for '+cost+' gold + 1 shard'),()=>{
          const index=hero.bag.indexOf(item);
          const saved=Chronicle.commit(hero,GameProgress.read(),h=>Chronicle.craft(h,index,'temper'),Warband.save,GameProgress);
          if(saved)changed(hero);else line('Unable to temper equipment.');
        },max||wallet.coins<cost||!hero.shards);
      }
      if(actions.index)button('Open the hero and enemy index',()=>{dialog.close();actions.index()});
    }
    function quests(){
      const hero=Warband.selected(),q=hero?.contracts?.[mapId];
      panel('Quests');
      line('Road watch · '+$('home-map').textContent);
      line(q?.done?'Complete':!q?'Visit Vale or the guild hall to accept a contract for 60 gold and rare gear.':
        q.count>=8?'Return to Vale or the guild hall for your reward.':q.count+' / 8 enemies defeated');
      line('Daily dungeon · '+(hero?.daily===Chronicle.day()?'Bounty collected':'Win all three chambers for 500 gold.'));
      if(!online&&hero){
        for(const [mode,[name]] of Object.entries(Chronicle.modes)){
          button((mode===(hero.mode||'campaign')?'Selected · ':'Choose · ')+name,()=>{
            if(Warband.save({...hero,mode}))changed(hero);
            else line('Could not save adventure.');
          },mode===(hero.mode||'campaign'));
        }
      }else if(online)line('Contracts and dungeon bounties are earned in solo adventures.');
    }
    function settings(){
      panel('Lobby settings');
      function choice(text,values,current,fn){
        const label=document.createElement('label'),select=document.createElement('select');
        label.textContent=text;
        for(const value of values)select.add(new Option(value,value));
        select.value=current;select.onchange=()=>fn(select.value);
        label.append(select);body.append(label);
      }
      choice('Time of day',Object.keys(LobbyStage.hours),stage.state.time,v=>stage.atmosphere(v,stage.state.weather));
      choice('Weather',LobbyStage.weather,stage.state.weather,v=>stage.atmosphere(stage.state.time,v));
      if(actions.options)button('Game options',()=>{dialog.close();actions.options()});
      if(actions.quit)button('Quit game',()=>{dialog.close();actions.quit()});
      if(online)button('Room settings',()=>{dialog.close();actions.party()});
      button('Done',()=>dialog.close()).className='done';
    }
    if(online)$('btn-new').onclick=()=>{
      panel('My Heroes');
      const saved=Warband.list();
      if(!saved.length)line('Create a hero in the solo menu before joining a room to use saved heroes here.');
      for(const h of saved){
        button(h.name+' · '+LobbyStage.classes[h.loadout]+' · Level '+Warband.rank(h.xp).level,()=>{
          if(!Warband.select(h.id))return line('Could not select hero.');
          try {sessionStorage.removeItem('dk3_campaign_map')}catch{}
          changed(h);
        });
      }
    };
    $('btn-coop').onclick=actions.party;
    $('home-battlefield').onclick=actions.map;
    $('btn-armory').onclick=armory;
    $('btn-quests').onclick=$('home-rewards').onclick=quests;
    $('btn-forge').onclick=$('home-gems').onclick=forge;
    $('btn-options').onclick=$('home-status').onclick=settings;
    $('home-profile').onclick=$('home-inspect').onclick=()=>inspect(roster.find(p=>p.self));
    function update(players,id,room){
      roster=players;mapId=id;
      const me=players.find(p=>p.self);
      const hero=Warband.selected(),rank=Warband.rank(hero?.xp);
      const role=LobbyStage.classes[me.loadout]||'Knight';
      const map=GameMaps.MAPS.find(m=>m.id===id);
      $('home-portrait').src='portraits/'+me.loadout+'.webp';
      $('home-name').textContent=me.name;
      $('home-level').textContent='Level '+rank.level+' · '+role;
      $('home-rank').textContent=role+' · Level '+rank.level;
      $('home-progress').textContent=rank.xp+' / '+rank.xpNext+' XP';
      $('home-xp').style.width=rank.xp/rank.xpNext*100+'%';
      const amount=n=>n<100000?n.toLocaleString():Intl.NumberFormat('en',{notation:'compact'}).format(n);
      $('home-coins').textContent=amount(GameProgress.read().coins);
      $('home-shards').textContent=amount(hero?.shards||0);
      $('home-map').textContent=map.name;
      $('home-mission').textContent=room?((room.mode==='hub'?'Social hub':'Arena')+' · '+room.difficulty):
        ((hero?.mode&&hero.mode!=='campaign'?Chronicle.modes[hero.mode]?.[0]:'10 waves')+' · '+GamePreferences.read().difficulty);
      $('home-status').textContent=room?'Room '+room.room+' · '+players.length+' / '+room.maxPlayers+' connected':'Solo adventure';
      if(room){
        $('home-count').textContent=players.length+'/'+room.maxPlayers;
        const layout=home.querySelector('.lobby-layout');
        const modern=room.lobbyVersion===27;
        layout.classList.toggle('live-party',modern);
        $('emote-self').querySelector('img').src=$('home-portrait').src;
        $('emote-self').querySelector('span').textContent=me.name;
        $('party-xp').style.width=$('home-xp').style.width;
        $('home-profile').title=$('home-progress').textContent;
        if(modern){
          const badge=document.createElement('b');
          badge.textContent=players.filter(p=>p.ready).length+'/'+players.length+' ready';
          $('home-status').append(badge);
        }
        if(room.countdown)dialog.close();
        for(const b of layout.querySelectorAll('button')){
          if(b.id!=='readyBtn')b.disabled=!!room.countdown;
        }
      }
      const contract=hero?.contracts?.[id];
      home.querySelector('.new').hidden=online||!contract||contract.done||contract.count<8;
      stage.setVisible(true);
      stage.update(players,id,room);
    }
    return {update,emote:stage.emote,hide(){dialog.close();stage.setVisible(false)},dispose(){dialog.close();stage.dispose()}};
  }
  return {markup,mount};
})();
