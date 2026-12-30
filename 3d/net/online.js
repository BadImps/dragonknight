'use strict';
/* ============================================================
   Online co-op client: lobby, input, snapshot interpolation and
   the 3D arena. The server is authoritative; this file only
   renders its snapshots and sends input intents.
   ============================================================ */
(() => {
  const $ = id => document.getElementById(id);
  const Sim = window.GameSim;
  const Buffer = window.NetBuffer;
  const CoopClient = window.CoopClient;

  $('roomPanel').innerHTML=LobbyHome.markup(true);
  const tools=$('room-tools');
  document.addEventListener('pointerdown', LobbyEffects.unlock, {once:true});
  $('room-close').onclick=$('room-done').onclick=()=>tools.close();
  const ui = {
    lobby: $('lobby'), joinPanel: $('joinPanel'), roomPanel: $('roomPanel'),
    serverUrl: $('serverUrl'), playerName: $('playerName'), roomCode: $('roomCode'),
    joinBtn: $('joinBtn'), lobbyStatus: $('lobbyStatus'), roomCodeLabel: $('roomCodeLabel'),
    mapSelect: $('mapSelect'), difficultySelect: $('difficultySelect'), modeSelect: $('modeSelect'),
    chat: $('chat'), chatLog: $('chatLog'), chatForm: $('chatForm'), chatInput: $('chatInput'), hubLeave: $('hubLeave'),
    lobbyPlayers: $('lobbyPlayers'), readyBtn: $('readyBtn'), startBtn: $('startBtn'),
    leaveBtn: $('leaveBtn'), backBtn: $('backBtn'),
    hud: $('hud'), playerHud: $('playerHud'), waveText: $('waveText'), goldText: $('goldText'),
    bossWrap: $('bossWrap'), bossName: $('bossName'), bossFill: $('bossFill'), focusFill: $('focusFill'),
    banner: $('banner'), labels: $('labels'), touch: $('touch'),
    joy: $('joy'), nub: $('nub'), btnAttack: $('btnAttack'), btnPotion: $('btnPotion'),
    potionCount: $('potionCount'), end: $('end'), endBtn: $('endBtn'),
    toast: $('toast'), loading: $('loading'),
  };

  /* ---------------- storage & small helpers ---------------- */
  const read = key => { try { return localStorage.getItem(key); } catch (e) { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch (e) {} };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const mulberry32 = seed => {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  let toastTimer = 0;
  function showToast(message) {
    ui.toast.textContent = message;
    ui.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 3000);
  }
  function setStatus(message, bad) {
    $('menu-hint').textContent = bad ? message : '';
    ui.lobbyStatus.textContent = message || '';
    ui.lobbyStatus.classList.toggle('bad', !!bad);
  }

  /* ---------------- lobby ---------------- */
  function defaultServerUrl() {
    const saved = read('dk3_server_url');
    if (saved) return saved;
    const host = location.hostname;
    if (host === 'appassets.androidplatform.net') return '';
    if (host && host !== 'localhost' && host !== '127.0.0.1') return 'ws://' + host + ':8787/ws';
    return 'ws://127.0.0.1:8787/ws';
  }
  ui.serverUrl.value = defaultServerUrl();
  ui.playerName.value = Warband.selected()?.name || read('dk3_player_name') || 'Knight';
  const nameplates = GamePreferences.read();
  for (const map of GameMaps.MAPS) {
    const option = document.createElement('option');
    option.value = map.id;
    option.textContent = map.name;
    ui.mapSelect.append(option);
  }

  let client = null;
  function syncGuild(c,hero=Warband.selected()){
    const slot='dk3_online_guild_'+c.guildServer+'_'+(hero?.id||'guest');
    let key=read(slot);
    if(!key){
      key=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
      write(slot,key);
    }
    c.guild('sync',{key});
  }
  let roomStage = null, lastLobby = null;
  const heroData = hero => ({
    loadout:hero?.loadout || read('dk3_loadout') || 'classic',
    look:hero?.look, finish:hero?.finish, bag:hero?.bag, level:Warband.rank(hero?.xp).level,
    avatar:hero?.avatar
  });
  const AVATAR_THUMBNAIL_MAX=6000;
  let avatarTicket=0, avatarCache=null;
  function portraitFor(player){
    const role=['classic','auric','auricf','scout','sentinel'].includes(player?.loadout)?player.loadout:'classic';
    return player?.avatar?.startsWith('data:image/')?player.avatar:player?.avatar?.startsWith('portraits/')?player.avatar:'portraits/'+role+'.webp';
  }
  // Full-resolution saved portraits stay on the device. A square JPEG
  // thumbnail is shrunk until its data URL fits the shared roster budget.
  function avatarThumbnail(value){
    if(typeof value!=='string'||!value.startsWith('data:image/'))return Promise.resolve(null);
    if(avatarCache?.source===value)return avatarCache.promise;
    const promise=new Promise(resolve=>{
      const image=new Image();
      image.onload=()=>{
        const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;
        if(!width||!height)return resolve(null);
        const edge=Math.min(width,height),sx=(width-edge)/2,sy=(height-edge)/2;
        for(const [size,quality] of [[112,.78],[104,.72],[96,.68],[88,.62],[80,.56],[72,.5],[64,.45],[56,.4],[48,.35],[40,.3]]){
          try{
            const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
            const context=canvas.getContext('2d');
            if(!context)return resolve(null);
            context.drawImage(image,sx,sy,edge,edge,0,0,size,size);
            const url=canvas.toDataURL('image/jpeg',quality);
            if(url.length<=AVATAR_THUMBNAIL_MAX)return resolve(url);
          }catch{return resolve(null)}
        }
        resolve(null);
      };
      image.onerror=()=>resolve(null);
      image.src=value;
    });
    avatarCache={source:value,promise};
    return promise;
  }
  function sendPortrait(c,hero){
    const ticket=++avatarTicket;
    avatarThumbnail(hero?.avatar).then(url=>{
      if(!url||c!==client||ticket!==avatarTicket)return;
      c.avatar(url);
    });
  }
  function hideLobby() {
    tools.close();
    roomStage?.dispose();
    roomStage=null;
    lastLobby=null;
    ui.lobby.classList.remove('joined');
    ui.roomPanel.classList.add('hidden');
  }
  let buffer = null;
  let inMatch = false, ended = false, lastWave = 0, bannerUntil = 0, matchMode = 'coop';
  let creditedGold=0, bagGold=0;
  let activity='arena', partyChat=false;
  const friends=new Set();
  try {for(const name of JSON.parse(read('dk3_friends')||'[]'))friends.add(name);}catch{}
  function socialButton(row,label,fn){
    const button=document.createElement('button');
    button.className='btn';button.textContent=label;button.onclick=fn;row.append(button);
  }
  function company(){
    resetControls();
    const box=$('companyPlayers'), players=buffer?.sample()?.players||[];
    box.replaceChildren();
    const summary=document.createElement('p');summary.className='hint';
    const relics=activity!=='arena';
    summary.textContent=relics?`Your relic: ${players.find(p=>p.id===client.id)?.relic}. Fang +4 damage · Wing +15% speed · Ward −20% damage taken. Trades last this expedition.`:
      'Friends are saved by display name on this device. Form a portal party before inviting a knight in this hub.';
    box.append(summary);
    for(const p of players){
      if(p.id===client.id||p.offline)continue;
      const row=document.createElement('p'),label=document.createElement('strong');
      label.textContent=p.name+(relics?' · '+p.relic:'');row.append(label);box.append(row);
      socialButton(row,friends.has(p.name)?'Remove friend':'Add friend',()=>{
        if(friends.has(p.name))friends.delete(p.name);else friends.add(p.name);
        write('dk3_friends',JSON.stringify([...friends]));company();
      });
      if(matchMode==='hub'||relics)socialButton(row,relics?'Offer swap':'Invite',()=>{
        client.social(relics?'trade':'invite',p.id);
        $('socialNotice').textContent='Request sent to '+p.name;
      });
    }
    for(const name of friends)if(!players.some(p=>p.name===name&&!p.offline)){
      const row=document.createElement('p');row.textContent=name+' · Away';box.append(row);
      socialButton(row,'Remove',()=>{friends.delete(name);write('dk3_friends',JSON.stringify([...friends]));company();});
    }
    if(!$('company').open){
      $('company').showModal();
      $('companyList').scrollTop=0;
    }
    $('friends').textContent='Friends';
  }
  $('friends').onclick=company;
  $('companyClose').onclick=()=>$('company').close();
  $('chatToggle').onclick=()=>{ui.chat.classList.toggle('collapsed');$('chatToggle').textContent='Chat';};
  $('scope').onclick=()=>{
    if(matchMode!=='hub')return;
    partyChat=!partyChat;ui.chat.classList.toggle('scope',partyChat);
    $('scope').textContent=partyChat?'Party':'Hub';
  };
  for(const [id,text] of [['waveEmote','👋 waves'],['cheerEmote','⚔ cheers!']]){
    $(id).onclick=()=>{client.chat(text,partyChat);$('company').close();};
  }
  let inputTimer = 0, sequence = 0;
  const nearbyBridge = window.DragonknightNative;
  let nearbyTimer = 0;
  const nearbyButtons = new Map();
  const probes = new Map();
  // WebView can refuse insecure WebSockets from its HTTPS asset origin.
  // Only private IPv4 game endpoints use the Android socket bridge.
  class LanSocket {
    constructor(url){
      this.readyState=0;
      this.id=nearbyBridge.lanConnect(url);
      if(!this.id)throw Error('Check the host IP address and try again.');
      this.timer=setInterval(()=>{
        const [state,...messages]=JSON.parse(nearbyBridge.lanPoll(this.id));
        if(state===1&&!this.readyState){
          this.readyState=1;
          this.onopen?.();
        }
        for(const data of messages)this.onmessage?.({data});
        if(state===3)this.close();
      },30);
    }
    send(text){nearbyBridge.lanSend(this.id,text);}
    close(){
      if(this.readyState===3)return;
      clearInterval(this.timer);
      this.readyState=3;
      nearbyBridge.lanClose(this.id);
      queueMicrotask(()=>this.onclose?.());
    }
  }
  function connectTo(url){
    const local=nearbyBridge?.lanConnect&&/^ws:\/\/(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(url);
    return CoopClient.createClient({url,WebSocket:local?LanSocket:WebSocket});
  }

  function browseRooms(url, output, nearby) {
    probes.get(output)?.();
    output.textContent = 'Looking for rooms…';
    const probe = connectTo(url);
    const timer = setTimeout(() => finish('Room list unavailable.'), 4500);
    function finish(status) {
      if (probes.get(output) !== finish) return;
      clearTimeout(timer);
      probes.delete(output);
      probe.close();
      output.textContent = status || '';
    }
    probes.set(output, finish);
    probe.on('rooms', message => {
      const rooms = Array.isArray(message.rooms) ? message.rooms.slice(0, 24) : [];
      finish(rooms.length ? '' : 'No open rooms listed.');
      for (const room of rooms) {
        if (!room || !/^[A-Z0-9]{4}$/.test(room.room)) continue;
        const map = GameMaps.MAPS.find(m => m.id === room.mapId);
        if (!map) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn wide room-option';
        button.textContent = `${map.name} · ${room.mode === 'hub' ? 'Hometown' : 'Co-op arena'} · ${room.count}/${room.capacity}`;
        const detail = document.createElement('small');
        detail.textContent = `Join ${room.room} · ${room.difficulty}`;
        button.append(detail);
        button.onclick = () => joinRoom(nearby ? url : null, room.room);
        output.append(button);
      }
    });
    probe.on('error', () => finish('Room list unavailable.'));
    probe.connect().then(() => probe.rooms()).catch(() => finish('Cannot reach this server.'));
  }
  $('browseBtn').onclick = () => browseRooms(ui.serverUrl.value.trim(), $('manualResults'), false);
  ui.serverUrl.oninput = () => {
    probes.get($('manualResults'))?.();
    $('manualResults').replaceChildren();
  };

  function stopNearbyScan(cancelProbes = true) {
    clearInterval(nearbyTimer);
    if (cancelProbes) for (const finish of probes.values()) finish();
    nearbyTimer = 0;
    if (nearbyBridge?.stopNearbyGames) nearbyBridge.stopNearbyGames();
  }

  function scanNearby() {
    stopNearbyScan();
    nearbyBridge.scanNearbyGames();
    nearbyButtons.clear();
    $('nearbyList').replaceChildren();
    $('nearbyStatus').textContent = 'Looking for Dragonknight servers on your Wi-Fi…';
    $('nearbyRefresh').disabled = true;
    const deadline = performance.now() + 8500;
    nearbyTimer = setInterval(() => {
      const games = JSON.parse(nearbyBridge.nearbyGames());
      const seen = new Set();
      for (const { name, url } of games) {
        seen.add(url);
        if (nearbyButtons.has(url)) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn primary wide';
        button.textContent = `${name} · Join with code`;
        button.onclick = () => joinRoom(url);
        const results = document.createElement('div');
        results.className = 'room-results hint';
        $('nearbyList').append(button, results);
        browseRooms(url, results, true);
        nearbyButtons.set(url, button);
      }
      for (const [url, button] of nearbyButtons) {
        if (!seen.has(url)) {
          const results = button.nextElementSibling;
          probes.get(results)?.();
          results.remove(); button.remove(); nearbyButtons.delete(url);
        }
      }
      const finished = performance.now() >= deadline;
      if (seen.size) $('nearbyStatus').textContent = 'Enter the code above and choose a host, or tap a listed room.';
      if (finished) {
        stopNearbyScan(false);
        $('nearbyRefresh').disabled = false;
        if (!seen.size) $('nearbyStatus').textContent = 'No games found. Enter the IP address and code shown on the host phone.';
      }
    }, 400);
  }

  if (nearbyBridge?.scanNearbyGames) {
    $('nearby').classList.remove('hidden');

    $('nearbyRefresh').onclick = scanNearby;
    addEventListener('pagehide', stopNearbyScan);
    addEventListener('pageshow', () => {
      if (!ui.joinPanel.classList.contains('hidden')) scanNearby();
    });
  }

  /* ---------------- host this group on this phone ---------------- */
  let host = null, hostTimer = 0, localSocket=null, joinTimer=0;
  const hostBridge = nearbyBridge;
  // The owner participates through the same protocol without a loopback connection.
  class OwnerSocket {
    constructor(){
      localSocket=this;
      this.readyState=0;
      queueMicrotask(()=>{
        if(localSocket!==this)return;
        host.receive({peer:'owner',kind:'open'});
        this.readyState=1;
        this.onopen?.();
      });
    }
    send(text){host?.receive({peer:'owner',kind:'text',text});}
    close(){this.readyState=3;localSocket=null;}
  }
  function newRoomCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from(crypto.getRandomValues(new Uint8Array(4)),n=>alphabet[n%alphabet.length]).join('');
  }
  function hostStatusText(status) {
    const ip=status.address;
    return ip && ip!=='127.0.0.1' ? `Host IP: ${ip} · Share this IP and the room code. Up to 4 players.`
      : 'No LAN address detected. Connect to Wi-Fi or enable your hotspot before hosting.';
  }
  function startHosting() {
    if (host || ui.joinBtn.disabled || !hostBridge?.hostGame) return;
    stopNearbyScan();
    if (!hostBridge.hostGame()) return setStatus('The host port is busy. Stop any other server and retry.', true);
    host = CoopHost.create({
      sim: Sim, maps: GameMaps.MAPS, owner:'owner',
      transport: {
        send(peer,data){
          if(peer!=='owner')return hostBridge.sendHost(peer,data);
          const socket=localSocket;
          queueMicrotask(()=>{if(socket?.readyState===1)socket.onmessage?.({data});});
        },
        close: peer => hostBridge.closeHostPeer(peer),
      },
    });
    $('hostAddress').textContent=hostStatusText(JSON.parse(hostBridge.hostStatus()));
    $('hostAddress').hidden=false;
    ui.leaveBtn.textContent='Stop hosting';
    hostTimer = setInterval(() => {
      if (!host) return;
      let events = [];
      try { events = JSON.parse(hostBridge.pollHost() || '[]'); } catch (e) {}
      for (const event of events) host.receive(event);
    }, 30);
    ui.roomCode.value = newRoomCode();
    joinRoom('owner');
  }
  function stopHosting() {
    clearTimeout(joinTimer);
    clearInterval(hostTimer); hostTimer = 0;
    if (client) { const current = client; client = null; current.close(); }
    host?.stop(); host = null;
    hostBridge?.stopHosting();
    hideLobby();
    ui.joinPanel.classList.remove('hidden');
    ui.joinBtn.disabled = false;
    $('hostAddress').hidden=true;
    ui.leaveBtn.textContent='Leave room';
    ui.roomCode.value='';
    setStatus('');
  }
  if (hostBridge?.hostGame) {
    $('hostPanel').classList.remove('hidden');
    $('hostBtn').onclick = startHosting;
    $('joinPhone').onclick=()=>{
      const ip=$('hostIp').value.trim();
      if(ip){
        if(!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)||ip.split('.').some(n=>Number(n)>255))
          return setStatus('Enter the IP shown on the host, for example 192.168.1.5.',true);
        return joinRoom(`ws://${ip}:8787/ws`);
      }
      if(nearbyButtons.size===1)return nearbyButtons.values().next().value.click();
      setStatus('Choose a nearby phone or enter its IP address.',true);
    };
  }
  const profile=Warband.selected(),role=profile?.loadout||'classic';
  $('partyFace').src=profile?.avatar?.startsWith('data:image/')?profile.avatar:profile?.avatar?.startsWith('portraits/')?profile.avatar:'portraits/'+role+'.webp';
  $('partyClass').textContent=LobbyStage.classes[role]+' · Level '+Warband.rank(profile?.xp).level;
  document.querySelector('[data-emblem]').innerHTML=LobbyIcons['users-round'];
  const methods=[
    ['nearby','Nearby','users-round'],['hostPanel','Phone','shield-user'],['manualServer','Server','swords']
  ].filter(([id])=>!$(id).classList.contains('hidden'));
  function selectMethod(selected){
    for(const [id] of methods){
      $(id).hidden=id!==selected;
      $('tab-'+id).setAttribute('aria-pressed',String(id===selected));
    }
  }
  for(const [id,title,symbol] of methods){
    const tab=document.createElement('button');
    tab.id='tab-'+id;tab.innerHTML=LobbyIcons[symbol]+title;
    tab.onclick=()=>selectMethod(id);
    $('partyMethods').append(tab);
  }
  $('partyMethods').hidden=methods.length===1;
  selectMethod(methods[0][0]);
  addEventListener('pagehide',()=>{if(host)stopHosting();else client?.close();});

  function wireClient(c) {
    c.on('open', () => setStatus('Connected'));
    c.on('guild',state=>{
      if(c!==client)return;
      c.guildState=state;
      roomStage?.guildChanged?.();
    });
    c.on('joined', message => {
      syncGuild(c);
      clearTimeout(joinTimer);
      stopNearbyScan();
      ui.joinPanel.classList.add('hidden');
      if (!inMatch) ui.roomPanel.classList.remove('hidden');
      ui.roomCodeLabel.textContent = 'ROOM ' + message.room;
      ui.lobby.scrollTop=0;
      ui.joinBtn.disabled = false;
      setStatus('');
    });
    c.on('lobby', message => {
      if(c!==client)return;
      if(inMatch){
        // A portal transfer emits intermediate rosters as each seat joins.
        // Only switch scenes once the complete party has its shared deadline.
        if(matchMode!=='hub'||message.mode!=='coop'||!message.countdown)return;
        inMatch=false;
        clearInterval(inputTimer);
        resetControls();
        buffer=null;
        Hometown.close();
        $('portal').close();
        $('company').close();
        for(const panel of [ui.hud,ui.touch,ui.chat])panel.classList.add('hidden');
        clearMatchScene();
        ui.lobby.classList.remove('hidden');
      }
      lastLobby=message;
      if(message.countdown)prepareEncounter(message);
      Promise.all([modelsReady,mapAssetsReady]).then(()=>{
        if(c===client&&!inMatch&&lastLobby===message)renderLobby(message);
      }).catch(error=>{console.error(error);ui.leaveBtn.click();setStatus('Could not load the room. Please try again.',true)});
    });
    c.on('emote', event => {
      if (c!==client || inMatch || !lastLobby || lastLobby.countdown) return;
      const player=lastLobby.players.find(p=>p.id===event.id);
      if (!player) return;
      player.emote={kind:event.kind,at:event.at};
      roomStage?.emote(event.id,player.emote);
    });
    c.on('appearance', message => {
      if (c===client && inMatch) setMatchLooks(message.players);
    });
    c.on('skies',message=>{if(c===client)c.skyPlan=message.skies;});
    c.on('started', message => {
      if(c!==client)return;
      c.skyPlan=message.skies;
      beginMatch(message);
    });
    c.on('snap', message => {
      if(!buffer || client!==c)return;
      buffer.push(message, performance.now());
      if(nameplates.autoAttack && matchMode==='coop'){
        const self=message.players.find(p=>p.id===c.id);
        c.autoUntil=self?.hp>0 && GamePreferences.targetAngle(self,message.enemies,4.2,true)!==null
          ? performance.now()+200 : 0;
      }
      // Snapshots contain the party total, including rewards seen before a reconnect.
      if(inMatch && matchMode==='coop' && Number.isSafeInteger(message.gold)
        && message.gold>creditedGold && message.gold<=100000){
        const wallet=GameProgress.addCoins(GameProgress.read(),message.gold-creditedGold);
        if(GameProgress.save(wallet)){
          creditedGold=message.gold;
          bagGold=wallet.coins;
        }
      }
    });
    c.on('chat', message => addChat(message));
    c.on('social',m=>{
      const box=$('incoming');box.replaceChildren();
      const note=m.action==='swapped'?'Relics exchanged':m.action==='invite'?`${m.name} invites you to the portal party`:
        `${m.name} offers ${m.from} for your ${m.to} · 30s`;
      showToast(note);$('socialNotice').textContent=note;
      if(m.action==='swapped'){if($('company').open)company();return;}
      $('friends').textContent='Friends •';
      socialButton(box,m.action==='invite'?'Join party':'Accept swap',()=>{
        if(m.action==='invite')client.portal('join');else client.social('accept',m.id,m.offer);
        box.replaceChildren();$('company').close();
        if(m.action==='invite')openPortal();
      });
      socialButton(box,'Decline',()=>{box.replaceChildren();$('socialNotice').textContent='';});
    });
    c.on('portal', renderPortal);
    c.on('error', message => {
      clearTimeout(joinTimer);
      if($('company').open)$('socialNotice').textContent=message.message;
      if ($('portal').open) $('partyHint').textContent = message.message;
      else if (inMatch) showToast(message.message);
      else setStatus(message.message, true);
      ui.joinBtn.disabled = false;
    });
    c.on('reconnecting', () => {
      resetControls();
      $('portal').close();
      $('connection').textContent = 'Reconnecting… Your spot is held for 30 seconds.';
      $('connection').classList.remove('hidden');
    });
    c.on('close', () => {
      if (ended || c!==client) return;
      clearTimeout(joinTimer);
      $('connection').classList.add('hidden');
      if(!c.room&&!inMatch){
        ui.joinBtn.disabled=false;
        setStatus('Cannot reach the host. Check the IP address and shared Wi-Fi, then try again.',true);
        return;
      }
      if (inMatch) {
        Hometown.close();
        ui.touch.classList.add('hidden');
        ui.chat.classList.add('hidden');
        $('portal').close();
        ui.end.classList.remove('hidden');
        ui.end.querySelector('h1').textContent = 'Disconnected';
        $('victoryStats').textContent = 'Could not rejoin. Check your Wi-Fi and try again.';
        clearInterval(inputTimer);
        ended = true;
      } else {
        ui.leaveBtn.click();
        setStatus('Disconnected from the server', true);
      }
    });
  }

  function renderLobby(message) {
    const me=message.players.find(p=>p.id===client.id);
    if(!me)return;
    ui.lobby.classList.add('joined');
    ui.roomPanel.classList.remove('hidden');
    setStatus('');
    if(!roomStage){
      if(!renderer)initRenderer();
      roomStage=LobbyHome.mount(ui.roomPanel,{renderer,scene,sun,models,hostTime:client.hostTime,getWorld(id){
        if(currentMap)GameMaps.dispose(currentMap,scene);
        currentMap=GameMaps.build(scene,id,Sim.ARENA_R,mulberry32(0xc0ffee));
        applyPalette(currentMap.palette);
        GameClimate.install(currentMap,scene,sun,hemi,renderer);
        return currentMap;
      }},{
        party:()=>tools.showModal(),map:()=>tools.showModal(),
        rename(name){
          ui.playerName.value=name;
          return client.rename(name);
        },
        guildState:()=>client.guildState,
        guildAction:(action,data)=>client.guild(action,data),
        emote:kind=>client.emote(kind),
        changeHero:hero=>{client.hero(heroData(hero));client.guildState=null;syncGuild(client,hero);sendPortrait(client,hero);}
      });
    }
    const roster=message.players.map(player=>{
      const self=player.id===client.id;
      const status=player.ready?(self?'You · Ready':'Ready'):(self?'You':message.players.length>8?'Here':'Waiting');
      return {...player,self,host:player.id===message.hostId,status:'Lv. '+(player.level||1)+' · '+status};
    });
    if(message.countdown)tools.close();
    roomStage.update(roster,message.mapId,message);
    ui.lobbyPlayers.replaceChildren(...message.players.map(player => {
      const item = document.createElement('li');
      const face=document.createElement('img'),label=document.createElement('span');
      face.src=portraitFor(player);face.alt='';
      label.textContent=player.name+(player.id===message.hostId?' · Host':'');
      const status=document.createElement('small');
      item.classList.toggle('is-ready',!!player.ready);
      status.textContent='Lv. '+(player.level||1)+' · '+(player.ready?'Ready':'Waiting');
      label.append(status);item.append(face,label);
      return item;
    }));
    ui.mapSelect.value = message.mapId;
    ui.difficultySelect.value = message.difficulty;
    ui.modeSelect.value = message.mode || 'hub';
    const host = client && client.id === message.hostId;
    const modern=message.lobbyVersion===27, counting=!!message.countdown;
    const solo=message.players.length===1;
    const showStart=host && me.ready && !counting && (!modern || solo);
    ui.readyBtn.classList.toggle('hidden',showStart);
    ui.startBtn.classList.toggle('hidden',!showStart);
    ui.readyBtn.classList.toggle('cancel-ready',me.ready);
    ui.readyBtn.textContent=counting?'Cancel':me.ready?'Unready':'Ready up';
    ui.startBtn.textContent=modern?'Start alone':message.mode==='hub'?'Enter hometown':'Start match';
    if(!modern)setStatus('Update the host to 2.7 for emotes and countdown.',true);
    ui.mapSelect.disabled = !host;
    ui.difficultySelect.disabled = !host;
    ui.modeSelect.disabled = !host;
  }

  function joinRoom(nearbyUrl, listing) {
    if (ui.joinBtn.disabled) return;
    const url = nearbyUrl || ui.serverUrl.value.trim();
    const code=listing || ui.roomCode.value.trim().toUpperCase();
    if(nearbyUrl&&!/^[A-Z0-9]{4}$/.test(code)){
      ui.roomCode.focus();
      return setStatus('Enter the four-character room code from the host phone.',true);
    }
    if (!url) return setStatus('Enter the server address', true);
    write('dk3_player_name', ui.playerName.value.trim());
    if (client) client.close();
    const c=client=url==='owner'?CoopClient.createClient({url,WebSocket:OwnerSocket}):connectTo(url);
    c.guildServer=url;
    wireClient(client);
    ui.joinBtn.disabled = true;
    setStatus('Connecting…');
    joinTimer=setTimeout(()=>{
      if(client!==c||c.room)return;
      c.close();
      if(host)stopHosting();
      ui.joinBtn.disabled=false;
      setStatus('Connection timed out. Check the host IP and shared Wi-Fi or hotspot.',true);
    },9000);
    c.connect().then(() => {
      if(client!==c)return;
      // Discovered addresses are session-only; they must not change the OTA source.
      if (!nearbyUrl&&!nearbyBridge?.lanConnect) write('dk3_server_url', url);
      const selected=Warband.selected();
      c.join({
        portalSync:true, hometown:true, lobbyVersion:27, room: code,
        fromList: !!listing, listed: $('listed').checked, reconnect: url!=='owner',
        name: ui.playerName.value.trim(),
        ...heroData(selected),
        mapId:LobbyStage.selectedMap(selected),
      });
      sendPortrait(c,selected);
    }).catch(error => {
      if(client!==c)return;
      clearTimeout(joinTimer);
      if(host)stopHosting();
      ui.joinBtn.disabled = false;
      setStatus(error.message, true);
    });
  }
  ui.joinBtn.onclick = () => joinRoom();
  ui.roomCode.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    if (!$('manualServer').hidden) joinRoom();
    else $('joinPhone').click();
  });
  ui.mapSelect.onchange = () => {
    client?.configure(ui.mapSelect.value,ui.difficultySelect.value,ui.modeSelect.value);
    tools.close();
  };
  ui.difficultySelect.onchange = () => client && client.configure(ui.mapSelect.value, ui.difficultySelect.value, ui.modeSelect.value);
  ui.modeSelect.onchange = () => client && client.configure(ui.mapSelect.value, ui.difficultySelect.value, ui.modeSelect.value);
  ui.chatForm.onsubmit = event => {
    event.preventDefault();
    const text = ui.chatInput.value.trim();
    if (!text || !client) return;
    client.chat(text,partyChat);
    ui.chatInput.value = '';
  };
  ui.hubLeave.onclick = $('leaveArena').onclick = ui.endBtn.onclick = () => {
    if(host)stopHosting();else client?.close();
    location.reload();
  };
  ui.readyBtn.onclick = () => {
    const me=lastLobby?.players.find(p=>p.id===client?.id);
    if(me)client.ready(!me.ready);
  };
  ui.startBtn.onclick = () => client && client.start();
  ui.leaveBtn.onclick = () => {
    if(host)stopHosting();
    if (client) client.close();
    client = null;
    hideLobby();
    if(currentMap && !inMatch){GameMaps.dispose(currentMap,scene);currentMap=null;}
    ui.joinPanel.classList.remove('hidden');
    ui.joinBtn.disabled = false;
    setStatus('');
    if (nearbyBridge?.scanNearbyGames) scanNearby();
  };
  ui.backBtn.onclick = () => {
    if(host)stopHosting();else if(client){const current=client;client=null;current.close();}
    hideLobby();
    if(currentMap&&!inMatch){GameMaps.dispose(currentMap,scene);currentMap=null;}
    ui.lobby.classList.add('hidden');
    if(window.__dk3menu)window.__dk3menu.show();else location.assign('index.html');
  };

  function statRow(label, value) {
    const row = document.createElement('li');
    const stat = document.createElement('strong');
    stat.textContent = value;
    row.append(document.createTextNode(label), stat);
    return row;
  }

  for (const option of ui.mapSelect.options) $('portalMap').append(option.cloneNode(true));
  for (const option of ui.difficultySelect.options) $('portalDifficulty').append(option.cloneNode(true));
  function openPortal(){
    resetControls();
    $('portal').showModal();
    $('portalList').scrollTop=0;
  }
  $('portalBtn').onclick=openPortal;
  $('portalClose').onclick = () => $('portal').close();
  for (const action of ['Join', 'Leave', 'Ready', 'Launch']) {
    $('party' + action).onclick = () => client.portal(action.toLowerCase());
  }
  $('activity').onchange = $('portalMap').onchange = $('portalDifficulty').onchange = () =>
    client.portal('configure', $('portalMap').value, $('portalDifficulty').value,$('activity').value);

  function renderPortal({ players, difficulty, mapId,activity='arena',capacity=3 }) {
    $('activity').value=activity;
    $('partyLaunch').textContent=activity==='raid'?'Start raid':activity==='dungeon'?'Enter Embervault':'Enter arena';
    const me = players.find(p => p.id === client.id);
    const leader = players[0]?.id === client.id;
    $('partyCount').textContent = `${players.length} / ${capacity} · ${players.length ? 'Party' : 'Form party'}`;
    $('partyHint').textContent = players.length
      ? `${leader?'You lead':players[0].name+' leads'}. Everyone must ready up before entering.`
      : `Choose a battlefield with up to ${capacity-1} other knights. The rest stay in the hub.`;
    $('portalMap').value = mapId;
    $('portalDifficulty').value = difficulty;
    $('activity').disabled = $('portalMap').disabled = $('portalDifficulty').disabled = !leader;
    $('partyList').replaceChildren(...players.map(p => {
      const row=document.createElement('li'),who=document.createElement('span');
      const face=document.createElement('img');face.src=portraitFor(p);face.alt='';face.className='party-face';
      const name=document.createElement('span');name.textContent=p.name + (p === me && p.name !== 'You' ? ' · you' : '');
      who.append(face,name);
      const status=document.createElement('strong');status.textContent=p.ready?'Ready':'Waiting';
      row.append(who,status);return row;
    }));
    $('partyJoin').classList.toggle('hidden', !!me);
    $('partyJoin').disabled = players.length >= capacity;
    $('partyJoin').textContent = players.length >= capacity ? 'Party full' : players.length ? 'Join party' : 'Form party';
    $('partyReady').classList.toggle('hidden', !me);
    $('partyReady').textContent = me?.ready ? 'Cancel ready' : 'Ready';
    $('partyLeave').classList.toggle('hidden', !me);
    $('partyLaunch').classList.toggle('hidden', !leader);
    $('partyLaunch').disabled = !players.every(p => p.ready);
  }

  function addChat(message) {
    const line = document.createElement('p');
    const name = document.createElement('strong');
    name.textContent = (message.party?'[Party] ':'')+message.name + ': ';
    if(ui.chat.classList.contains('collapsed'))$('chatToggle').textContent='Chat •';
    line.append(name, document.createTextNode(message.text));
    ui.chatLog.append(line);
    while (ui.chatLog.children.length > 60) ui.chatLog.firstChild.remove();
    ui.chatLog.scrollTop = ui.chatLog.scrollHeight;
  }

  /* ---------------- three.js scene ---------------- */
  let renderer, scene, camera, hemi, sun, sky, currentMap = null, lastTs = 0;
  let combat, budget;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let matchLooks = new Map();
  function setMatchLooks(players) {
    // Compare once per roster change, never serialize equipment on every frame.
    matchLooks = new Map(players.map(p=>[p.id,{
      ...p, signature:JSON.stringify([p.loadout,p.look,p.finish,p.bag])
    }]));
  }
  const playerEntries = new Map(), enemyEntries = new Map(), labelEls = new Map();

  function initRenderer() {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.domElement.className = 'webgl';
    document.body.prepend(renderer.domElement);
    Toon.init();

    scene = new THREE.Scene();
    sky = window.GameClimate ? null : DragonFactory.makeSkyTexture();
    scene.background = sky;
    scene.fog = new THREE.Fog(0xb99a85, 44, 130);
    camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.5, 220);
    combat = CombatFX.create(scene,camera);
    camera.position.set(0, 21, 16);
    camera.lookAt(0, 0.6, 0);

    hemi = new THREE.HemisphereLight(0xc6e0fa, 0x575042, 0.55);
    scene.add(hemi);
    sun = new THREE.DirectionalLight(0xffddab, 1.4);
    sun.position.set(28, 42, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -34; sun.shadow.camera.right = 34;
    sun.shadow.camera.top = 34; sun.shadow.camera.bottom = -34;
    sun.shadow.camera.near = 5; sun.shadow.camera.far = 110;
    sun.shadow.bias = -0.0006;
    scene.add(sun);
    scene.add(sun.target);
    budget=GameBudget.create(renderer,scene,camera,sun);
    budget.resize(innerWidth,innerHeight);

    addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      budget.resize(innerWidth,innerHeight);
    });
    requestAnimationFrame(loop);
  }

  function applyPalette(palette) {
    if (!palette) return;
    scene.background = palette.edgeWeather ? new THREE.Color(palette.fog) : sky;
    scene.fog.color.setHex(palette.fog);
    scene.fog.near = palette.fogNear; scene.fog.far = palette.fogFar;
    hemi.color.setHex(palette.hemiSky); hemi.groundColor.setHex(palette.hemiGround);
    hemi.intensity = palette.hemiI * 0.8;
    sun.color.setHex(palette.sun); sun.intensity = palette.sunI * 1.15;
    renderer.toneMappingExposure = palette.exposure;
  }

  function makeGate() {
    // A rotating ring of inlaid light over the compass, visible from above.
    const gate = new THREE.Group();
    const material = new THREE.MeshBasicMaterial({ color: 0x63ffe1, transparent: true,
      opacity: .88, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.12, 2.2, 64), material);
    ring.rotation.x = -Math.PI / 2;
    gate.add(ring);
    const crystal = new THREE.OctahedronGeometry(.18);
    for (let i = 0; i < 8; i++) {
      const gem = new THREE.Mesh(crystal, material);
      gem.position.set(2.16 * Math.cos(i * Math.PI / 4), .18, 2.16 * Math.sin(i * Math.PI / 4));
      gem.scale.y = 2;
      gate.add(gem);
    }
    gate.position.y = .15;
    if(currentMap.capital){
      gate.position.z=421;
      gate.position.y=CapitalNavigation.height(0,421)+.15;
    }
    currentMap.root.add(gate);
    return gate;
  }
  let gate = null;
  function clearMatchScene() {
    combat.clear();
    syncFireballs([]);
    if (currentMap) { GameMaps.dispose(currentMap, scene); currentMap = null; }
    for (const entry of playerEntries.values()) removeEntry(entry);
    for (const entry of enemyEntries.values()) removeEntry(entry);
    playerEntries.clear(); enemyEntries.clear();
    for (const el of labelEls.values()) el.remove();
    labelEls.clear();
  }
  function initArena(mapId, seed) {
    if (!renderer) initRenderer();
    clearMatchScene();
    currentMap = activity==='dungeon'?buildVault(scene,mapId):GameMaps.build(scene, mapId, Sim.ARENA_R, mulberry32(0xc0ffee),matchMode==='hub');
    if(matchMode==='hub'){
      TownLife.open(currentMap,null,Warband.selected());
      FieldUI.open(currentMap,null,id=>sendInput(id));
    }
    const world=host?.rooms.get(client.room)?.world;
    if(world&&activity!=='dungeon')world.navigation=currentMap.navigation||createNavigation(currentMap.colliders);
    gate = matchMode === 'hub' ? makeGate() : null;
    applyPalette(currentMap.palette);
    if(activity!=='dungeon')window.GameClimate?.install(currentMap,scene,sun,hemi,renderer);
    else scene.background=new THREE.Color(0x170e20);
    camera.position.set(0, 21, 16);
    camera.lookAt(0, 0.6, 0);
  }

  function loop(ts) {
    requestAnimationFrame(loop);
    const elapsed=(ts-lastTs)/1000 || 0;
    const dt = Math.min(elapsed, 0.05);
    lastTs = ts;
    if (inMatch && buffer && currentMap) updateMatch(dt);
    if (renderer && inMatch && currentMap) {
      budget.prepare(currentMap,elapsed);
      WorldVisuals.render(renderer,scene,camera,currentMap,budget,ts/1000,motion.matches,false);
    }
  }

  /* ---------------- models & animation ---------------- */
  const loader = new THREE.GLTFLoader();
  const MODEL_FILES = {
    knight: 'models/fantasy/Knight.glb',
    barbarian: 'models/fantasy/Barbarian.glb',
    rogueHooded: 'models/fantasy/Rogue_Hooded.glb',
    rogue: 'models/fantasy/Rogue.glb',
    mage: 'models/fantasy/Mage.glb',
    grunt: 'models/fantasy/Skeleton_Minion.glb',
    soldier: 'models/fantasy/Skeleton_Warrior.glb',
    orc: 'models/fantasy/creatures/OrcWarrior.glb',
    brute: 'models/fantasy/creatures/Monster.glb',
    wolf: 'models/fantasy/creatures/Wolf.glb',
    bear: 'models/fantasy/creatures/Bear.glb',
    dragon: 'models/fantasy/creatures/Dragon.glb',
    dragonEvolved: 'models/fantasy/creatures/DragonEvolved.glb',
  };
  const models = {};
  const loadGLB = url => new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
  const modelsReady = Promise.all(Object.entries(MODEL_FILES).map(([key, file]) =>
    loadGLB(file).then(gltf => { models[key] = gltf; })
      .catch(() => console.warn('Could not load ' + file))));
  function prepareEncounter(message){
    if(message.mode==='hub'&&message.mapId==='stormwall')return null;
    return Regional.preload(loadGLB);
  }
  const mapAssetsReady = window.GameMapAssets
    ? window.GameMapAssets.preload().catch(() => null) : Promise.resolve(null);
  Promise.all([modelsReady, mapAssetsReady]).then(() => ui.loading.classList.add('hidden'));

  const ENEMY_VISUAL = {
    goblin: { model: 'grunt', height: 1.55, tint: '#c8f0a0' },
    soldier: { model: 'soldier', height: 1.9 },
    orc: { model: 'orc', height: 2.1, tint: '#96ba9a' },
    brute: { model: 'brute', height: 2.35, tint: '#bac8dc' },
    greaterBrute: { model: 'brute', height: 2.35 * 1.5, tint: '#a5b4d6' },
    wolf: { model: 'wolf', height: 1.15, tint: '#aeb2b8' },
    alphaWolf: { model: 'wolf', height: 1.15 * 1.5, tint: '#8c939d' },
    bear: { model: 'bear', height: 2.05 },
    dragon: { model: 'dragon', height: 6, tint: '#a047ff', glow: 0xd975ff },
    wyrm: { model: 'dragon', height: 7, tint: '#483031', glow: 0xff6a24 },
    sandKing: { model: 'dragon', height: 6, tint: '#ffac36', glow: 0xffc24a },
    storm: { model: 'dragon', height: 7, tint: '#1659be', glow: 0x42efff },
    ice: { model: 'dragon', height: 6, tint: '#ffffff', glow: 0x6ce8ff },
    black: { model: 'dragon', height: 7, tint: '#110d1b', glow: 0xff174e },
  };
  const PLAYER_MODELS = { classic: 'knight', auric: 'barbarian', auricf: 'rogueHooded', scout: 'rogue', sentinel: 'mage' };
  const PLAYER_WEAPONS = { classic: ['1H_Sword', 'Badge_Shield'], auric: ['2H_Axe'], auricf: ['Knife', 'Knife_Offhand'], scout: ['2H_Crossbow'], sentinel: ['2H_Staff'] };

  function normHeight(object, targetHeight) {
    const box = new THREE.Box3().setFromObject(object);
    const height = box.max.y - box.min.y;
    if (!height) return;
    object.scale.setScalar(targetHeight / height);
    const scaled = new THREE.Box3().setFromObject(object);
    object.position.y -= scaled.min.y;
  }
  function pickClip(actions, patterns) {
    const names = Object.keys(actions);
    for (const pattern of patterns) {
      const found = names.find(name => pattern.test(name));
      if (found) return found;
    }
    return null;
  }
  function makeEntry(gltf, height, tint) {
    const root = THREE.SkeletonUtils.clone(gltf.scene);
    root.traverse(object => {
      if (!object.isMesh) return;
      object.castShadow = true;
      if (object.material) {
        object.material = object.material.clone();
        if (tint && object.material.color) object.material.color.multiply(new THREE.Color(tint));
      }
    });
    normHeight(root, height);
    Toon.applyToObject(root);
    const wrap = new THREE.Group();
    wrap.add(root);
    scene.add(wrap);
    const mixer = new THREE.AnimationMixer(root);
    const actions = {};
    for (const clip of gltf.animations) actions[clip.name] = mixer.clipAction(clip);
    return {
      wrap, root, mixer, actions, current: null, lastX: 0, lastZ: 0,
      anim: {
        idle: pickClip(actions, [/^idle$/i, /flying_idle/i, /idle/i]),
        run: pickClip(actions, [/running_a/i, /^run/i, /gallop/i, /walk/i]),
        attack: pickClip(actions, [/melee_attack/i, /weapon/i, /punch/i, /attack/i]),
      },
    };
  }
  function play(entry, name, fade = 0.2) {
    const next = entry.actions[name];
    if (!next || entry.current === name) return;
    for (const [key, action] of Object.entries(entry.actions)) {
      if (key !== name && action.isRunning()) action.fadeOut(fade);
    }
    next.reset().fadeIn(fade).play();
    entry.current = name;
  }
  function removeEntry(entry) {
    if(entry.dispose){entry.dispose();return;}
    entry.beam?.material.dispose();
    window.KnightGear?.release(entry.root);
    entry.uniformMap?.dispose();
    scene.remove(entry.wrap);
    entry.mixer.stopAllAction();
    entry.mixer.uncacheRoot(entry.root);
    entry.root.traverse(o=>{
      if(o.name==='WarbandPortrait')o.geometry.dispose();
      if(o.isSkinnedMesh)o.skeleton.dispose();
      if(o.isMesh)o.material.dispose();
    });
  }

  /* ---------------- snapshot rendering ---------------- */
  function syncPlayers(state, dt) {
    const seen = new Set();
    for (const player of state.players) {
      seen.add(player.id);
      let entry = playerEntries.get(player.id);
      const cosmetic=matchLooks.get(player.id);
      if(entry && (entry.loadout!==player.loadout || entry.signature!==cosmetic?.signature)){
        removeEntry(entry);
        playerEntries.delete(player.id);
        entry=null;
      }
      if (!entry) {
        const model = models[PLAYER_MODELS[player.loadout] || 'knight'];
        if (!model) continue;
        entry = makeEntry(model, 2.05, null);
        entry.root.traverse(slot => {
          if (!/^handslot[._]?[lr]$/i.test(slot.name)) return;
          for (const child of [...slot.children]) {
            if (!child.isBone && !(PLAYER_WEAPONS[player.loadout] || PLAYER_WEAPONS.classic).includes(child.name)) slot.remove(child);
          }
        });
        entry.loadout=player.loadout;
        entry.signature=cosmetic?.signature;
        if(player.loadout==='auricf'){
          entry.root.traverse(o=>{
            if(!o.isMesh||!o.material.map)return;
            entry.uniformMap ||= Toon.blackUniform(o.material.map);
            if(entry.uniformMap)o.material.map=entry.uniformMap;
          });
        }
        if(cosmetic?.loadout===player.loadout){
          dressHero(entry.root,cosmetic.look);
          Equipment.paint(entry.root,cosmetic);
        }
        playerEntries.set(player.id, entry);
      }
      // Measure speed instead of distance per frame. Bridge brief packet gaps.
      const distance = Math.hypot(player.x - entry.lastX, player.z - entry.lastZ);
      entry.stride = entry.stride !== undefined && distance > .15 * dt
        ? .11 : Math.max(0, (entry.stride || 0) - dt);
      const moving = entry.stride > 0 && !player.offline && !player.downed;
      entry.lastX = player.x; entry.lastZ = player.z;
      entry.wrap.position.set(player.x, currentMap.capital?CapitalNavigation.height(player.x,player.z):0, player.z);
      entry.wrap.rotation.z = player.downed ? Math.PI / 2 : 0;
      if (player.downed) entry.wrap.position.y += .45;
      // Use the server's counter, not the held button or the render rate.
      // The first snapshot after joining establishes a baseline.
      if(!player.downed && player.swing>entry.swing){
        entry.swingTime=.36;
        combat.strike(player.x,player.z,player.strikeFacing,Sim.HERO.range,'sword',player.swing%3);
      }
      entry.swing=player.swing;
      entry.swingTime=player.downed?0:Math.max(0,(entry.swingTime||0)-dt);
      entry.wrap.rotation.y = entry.swingTime ? player.strikeFacing : player.facing;
      if(player.hp<entry.hp) combat.impact(player.x,1.4,player.z,0xff4657);
      entry.hp=player.hp;
      play(entry, (entry.swingTime || player.job?.finish) && entry.anim.attack ? entry.anim.attack : moving ? entry.anim.run : entry.anim.idle, .08);
      entry.mixer.update(dt);
    }
    for (const [id, entry] of playerEntries) {
      if (!seen.has(id)) { removeEntry(entry); playerEntries.delete(id); }
    }
  }

  const shots=new Map();
  const shotGeometries={
    dragon:new THREE.DodecahedronGeometry(.48,1),
    wyrm:new THREE.IcosahedronGeometry(.52,1),
    ice:new THREE.OctahedronGeometry(.5,1),
  };
  const beam=GameProgress.beam;
  const beamGeometry=new THREE.CylinderGeometry(beam.radius,beam.radius,beam.length,16)
    .rotateX(Math.PI/2).translate(0,2.2,beam.length/2);
  function syncFireballs(list,dt=0){
    const seen=new Set();
    for(const shot of list){
      seen.add(shot.id);
      let mesh=shots.get(shot.id);
      if(!mesh){
        mesh=new THREE.Mesh(shotGeometries[shot.type]||shotGeometries.dragon,
          new THREE.MeshBasicMaterial({color:CombatFX.element(shot.type)}));
        shots.set(shot.id,mesh);
        scene.add(mesh);
      }
      mesh.position.set(shot.x,1.5,shot.z);
      mesh.rotation.x+=dt*(shot.type==='ice'?2.8:4.1);
      mesh.rotation.y+=dt*(shot.type==='wyrm'?3.6:2.2);
    }
    for(const [id,mesh] of shots){
      if(seen.has(id))continue;
      scene.remove(mesh);
      mesh.material.dispose();
      shots.delete(id);
    }
  }
  function syncEnemies(state, dt) {
    syncFireballs(state.fireballs||[],dt);
    const observer=state.players.find(p=>p.id===client?.id);
    const seen = new Set();
    for (const enemy of state.enemies) {
      seen.add(enemy.id);
      let entry = enemyEntries.get(enemy.id);
      if (!entry && Regional.files[enemy.type]) {
        entry=Regional.create(enemy.type);
        scene.add(entry.wrap);
        enemyEntries.set(enemy.id,entry);
      }
      if (!entry) {
        const visual = ENEMY_VISUAL[enemy.type] || ENEMY_VISUAL.goblin;
        const gltf = models[visual.model];
        if (!gltf) continue;
        entry = makeEntry(gltf, visual.height, visual.tint);
        if(visual.glow)entry.root.traverse(o=>{
          if(!o.isMesh || !o.material?.emissive)return;
          o.material.color.set(visual.tint);
          o.material.emissive.setHex(visual.glow);
          o.material.emissiveIntensity=.09;
        });
        enemyEntries.set(enemy.id, entry);
      }
      const dx = enemy.x - entry.lastX, dz = enemy.z - entry.lastZ;
      const moving = Math.hypot(dx, dz) > .15 * dt;
      if(enemy.boss && enemy.focusPhase){
        entry.wrap.rotation.y=enemy.facing;
        if(!entry.beam){
          entry.beam=new THREE.Mesh(beamGeometry,new THREE.MeshBasicMaterial({
            color:CombatFX.element(enemy.type),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending
          }));
          entry.wrap.add(entry.beam);
        }
        entry.beam.visible=enemy.focusPhase!=='idle';
        entry.beam.material.opacity=enemy.focusPhase==='beam'?.9:.16;
        if(!entry.beamLane){
          entry.beamLane=new THREE.Mesh(new THREE.PlaneGeometry(beam.length,beam.radius*2),
            new THREE.MeshBasicMaterial({color:CombatFX.element(enemy.type),transparent:true,depthWrite:false,side:THREE.DoubleSide}));
          entry.beamLane.rotation.set(-Math.PI/2,-Math.PI/2,0);
          entry.beamLane.position.set(0,.22,beam.length/2);
          entry.wrap.add(entry.beamLane);
        }
        entry.beamLane.visible=enemy.focusPhase==='charge';
        entry.beamLane.material.opacity=.1+.12*(.5+.5*Math.sin(state.time*9));
      }else if (moving) entry.wrap.rotation.y = Math.atan2(dx, dz);
      entry.lastX = enemy.x; entry.lastZ = enemy.z;
      entry.wrap.position.set(enemy.x, 0, enemy.z);
      if(enemy.hp<entry.hp){
        combat.flash(entry.root,0xffdda6,.14);
        const angle=observer?Math.atan2(enemy.x-observer.x,enemy.z-observer.z):0;
        WorldVisuals.impact(enemy,angle,enemy.boss?CombatFX.element(enemy.type):0xffcb58,enemy.boss);
        combat.impact(enemy.x,enemy.boss?2.5:1.25,enemy.z,enemy.boss?CombatFX.element(enemy.type):0xffcb58);
        entry.recoil=.14;
      }
      entry.hp=enemy.hp;
      entry.recoil=Math.max(0,(entry.recoil||0)-dt);
      entry.wrap.rotation.order='YXZ';
      entry.wrap.rotation.x=motion.matches||entry.beam?.visible?0:-.18*Math.sin(Math.PI*entry.recoil/.14);
      if(entry.update){
        const reach=(Regional.stats[enemy.type]?.r??.95)+Sim.HERO.radius+.35;
        const touching=state.players.some(p=>!p.offline && !p.downed && Math.hypot(p.x-enemy.x,p.z-enemy.z)<=reach);
        entry.update(dt,state.time,touching?'Attack':moving?'Walk':'Idle');
        continue;
      }
      play(entry, moving ? entry.anim.run : entry.anim.idle);
      entry.mixer.update(dt);
    }
    for (const [id, entry] of enemyEntries) {
      if (!seen.has(id)) {
        if(entry.die){
          if(entry.fallTime===undefined){entry.die();entry.fallTime=0;}
          entry.update(dt,state.time);
          if((entry.fallTime+=dt)<1.1)continue;
        }
        combat.impact(entry.lastX,1.4,entry.lastZ,0xffbd51);
        removeEntry(entry); enemyEntries.delete(id);
      }
    }
  }

  function labelFor(key, kind) {
    let el = labelEls.get(key);
    if (!el) {
      el = document.createElement('div');
      el.className = 'label ' + kind;
      el.innerHTML = '<span></span><div class="bar"><i></i></div>';
      ui.labels.append(el);
      labelEls.set(key, el);
    }
    return el;
  }
  function positionLabel(el, x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera);
    if (v.z > 1 || v.z < -1) { el.style.display = 'none'; return; }
    el.style.display = '';
    el.style.transform = 'translate(-50%,-50%) translate('
      + ((v.x * 0.5 + 0.5) * window.innerWidth) + 'px,'
      + ((-v.y * 0.5 + 0.5) * window.innerHeight) + 'px)';
  }
  function syncLabels(state) {
    const me=matchMode==='hub' && state.players.find(p=>p.id===client.id);
    const seen = new Set();
    for (const player of state.players) {
      if (!(player.id === client.id ? nameplates.ownNameplate : nameplates.otherNameplates)) continue;
      const key = 'p' + player.id;
      seen.add(key);
      const el = labelFor(key, 'player');
      const status = player.offline ? ' · Reconnecting' : !player.downed ? '' :
        player.aid ? ` · Reviving ${Math.round(player.aid * 100)}%` : ` · Down ${Math.ceil(player.reviveTimer || 0)}s`;
      const name = el.querySelector('span');
      if (!el.classList.contains('distant') && name.textContent !== player.name + status)
        name.textContent = player.name + status;
      el.querySelector('i').style.width = clamp((player.aid || player.hp / player.maxHp) * 100, 0, 100) + '%';
      const ground=currentMap.capital?CapitalNavigation.height(player.x,player.z):0;
      positionLabel(el, player.x, ground+2.5, player.z);
      if(me) Hometown.guide(el,player,me,camera,ground);
    }
    for (const enemy of state.enemies) {
      if (enemy.boss) continue; // The top HUD already tracks dragon health.
      const key = 'e' + enemy.id;
      seen.add(key);
      const el = labelFor(key, 'enemy');
      el.querySelector('i').style.width = clamp(enemy.hp / enemy.maxHp * 100, 0, 100) + '%';
      const height=Regional.stats[enemy.type]?.height || ENEMY_VISUAL[enemy.type]?.height;
      positionLabel(el, enemy.x, (height || 1.55)+.55, enemy.z);
    }
    for (const [key, el] of labelEls) {
      if (!seen.has(key)) { el.remove(); labelEls.delete(key); }
    }
  }

  function updateHud(state) {
    const team = matchMode === 'hub' ? state.players.filter(player => player.id === client.id) : state.players;
    ui.playerHud.replaceChildren(...team.map(player => {
      const row = document.createElement('div');
      row.className = 'hud-player'
        + (client && player.id === client.id ? ' me' : '')
        + (player.downed ? ' down' : '');
      const name = document.createElement('span');
      name.textContent = player.name;
      const mini = document.createElement('div');
      mini.className = 'mini';
      const fill = document.createElement('i');
      fill.style.width = clamp(player.hp / player.maxHp * 100, 0, 100) + '%';
      mini.append(fill);
      row.append(name, mini);
      return row;
    }));
    ui.waveText.textContent = matchMode === 'hub'
      ? 'Hometown · ' + state.players.length + (state.players.length === 1 ? ' knight' : ' knights')
      : activity==='dungeon'?'Vault '+state.wave+' / 3':activity==='raid'?'Dragon raid':'WAVE ' + state.wave + ' / ' + Sim.MAX_WAVE;
    ui.goldText.textContent = matchMode === 'hub' ? 'Room ' + client.room : 'Gold ' + bagGold;
    const boss = matchMode === 'hub' ? null : state.enemies.find(enemy => enemy.boss);
    ui.bossWrap.classList.toggle('hidden', !boss);
    if (boss) {
      ui.bossName.textContent = ((Sim.ENEMY_STATS[boss.type] || {}).name || 'Dragon').toUpperCase();
      ui.bossFill.style.width = clamp(boss.hp / boss.maxHp * 100, 0, 100) + '%';
      ui.focusFill.style.width=((boss.focus||0)*100)+'%';
      if(boss.focusPhase==='charge')ui.bossName.textContent='BEAM INCOMING';
      else if(boss.timedRage)ui.bossName.textContent+=' · ENRAGED';
    }
    if (matchMode !== 'hub' && state.wave !== lastWave && state.wave > 0) {
      lastWave = state.wave;
      currentMap.chamber=state.wave;
      ui.banner.textContent = activity==='dungeon'?'Vault '+state.wave:activity==='raid'?'Raid':'WAVE ' + state.wave;
      ui.banner.classList.remove('hidden');
      bannerUntil = performance.now() + 1700;
    }
    if (bannerUntil && performance.now() > bannerUntil) {
      ui.banner.classList.add('hidden');
      bannerUntil = 0;
    }
    const me = state.players.find(player => client && player.id === client.id);
    if (me) ui.potionCount.textContent = '×' + me.potions;
    const fallen = state.players.find(p => p.downed && !p.offline && p !== me);
    const hint = me?.downed ? `Returning in ${Math.ceil(me.reviveTimer || 0)}s` : fallen ?
      (fallen.aid ? `Reviving ${fallen.name} · ${Math.round(fallen.aid * 100)}%` : `Stand by ${fallen.name} for 2s to revive`) : '';
    if ($('aidHint').textContent !== hint) {
      $('aidHint').textContent = hint;
      $('aidHint').classList.toggle('hidden', !hint);
    }
  }

  function followCamera(state, dt) {
    const me = state.players.find(player => client && player.id === client.id) || state.players[0];
    if (!me) return;
    if (gate) {
      gate.rotation.y = lastTs * .0004;
      gate.position.y = (currentMap.capital?CapitalNavigation.height(0,421):0) + .18 + Math.sin(lastTs * .002) * .08;
    }
    if(matchMode==='hub'){
      Hometown.follow(camera,me,dt,!!currentMap.capital);
      if(!currentMap.capital)HuntUI.follow(camera,me,state.hunt);
    }
    else {
      camera.position.lerp(new THREE.Vector3(me.x, 21, me.z + 16), 1 - Math.pow(0.0015, dt));
      camera.lookAt(me.x, 0.6, me.z);
    }
    const ground=currentMap.capital?CapitalNavigation.height(me.x,me.z):0;
    sun.target.position.set(me.x, ground, me.z);
    sun.position.set(me.x + 26, ground+40, me.z + 16);
    const sky=Hometown.updateClimate(currentMap.climate,state.time,client);
    currentMap.update(matchMode==='hub'?Math.max(0,state.time):lastTs*.001, me.x, me.z,sky);
    if(matchMode==='hub'){
      TownLife.draw(camera,me,me.id===client.id&&!me.offline,state.players);
      FieldUI.draw(camera,me,me.id===client.id,state);
    }
    if(matchMode==='hub'&&!currentMap.capital){
      WatchUI.draw(scene,state.event,me,state.time,dt,me.id===client.id,state.hunt);
      HuntUI.draw(scene,state.hunt,me,me.id===client.id,dt,models,makeEntry,removeEntry,combat);
    }
  }

  let lastHud = -Infinity;
  function updateMatch(dt) {
    const state = buffer.sample(lastTs);
    if (!state) return;
    currentMap?.setThreat?.(matchMode !== 'hub' && (state.waveState === 'spawning' || state.waveState === 'fighting'));
    syncPlayers(state, dt);
    syncEnemies(state, dt);
    if (matchMode !== 'hub' || lastTs - lastHud >= 200) {
      updateHud(state);
      lastHud = lastTs;
    }
    followCamera(state, dt);
    camera.updateMatrixWorld();
    syncLabels(state);
    Threats.update(camera,state.enemies,!state.won&&matchMode==='coop',state.players.find(p=>client&&p.id===client.id)||state.players[0]);
    combat.update(dt,motion.matches);
    combat.finish(dt);
    if (state.won && !ended) {
      ui.chat.classList.add('hidden');$('company').close();
      ended = true;
      ui.toast.classList.remove('show');
      $('victoryStats').textContent = `${state.wave} waves · ${state.score} points · ${state.gold} gold`;
      $('highlights').replaceChildren(...state.players.map(p =>
        statRow(p.name, `${p.kills} kills · ${p.damageDealt || 0} damage · ${p.revives || 0} revives`)));
      clearInterval(inputTimer);
      ui.touch.classList.add('hidden');
      ui.end.classList.remove('hidden');
    }
  }

  /* ---------------- match lifecycle ---------------- */
  function beginMatch(message) {
    if(message.appearances || lastLobby) setMatchLooks(message.appearances || lastLobby.players);
    else if(!message.resumed) matchLooks.clear();
    hideLobby();
    activity=message.activity||'arena';
    $('company').close();$('incoming').replaceChildren();$('socialNotice').textContent='';
    $('connection').classList.add('hidden');
    $('portal').close();
    if (message.resumed && currentMap && inMatch && matchMode === message.mode && currentMap.id === message.mapId) {
      buffer.clear();
      showToast('Rejoined room ' + client.room);
      return;
    }
    resetControls();
    inMatch = true;
    ended = false;
    lastWave = 0;
    matchMode = message.mode === 'hub' ? 'hub' : 'coop';
    creditedGold=0;
    bagGold=GameProgress.read().coins;
    buffer = Buffer.createBuffer({ delay: 155 });
    ui.lobby.classList.add('hidden');
    ui.hud.classList.remove('hidden');
    ui.touch.classList.remove('hidden');
    ui.chat.classList.remove('hidden');
    ui.chat.classList.add('collapsed');
    Hometown.close();
    if(matchMode==='hub') Hometown.open(null,stop=>{
      resetControls();
      client.sendInput({seq:++sequence,capitalStop:stop.id});
    },client,message.mapId==='stormwall');
    partyChat=matchMode!=='hub';$('scope').textContent=partyChat?'Party':'Hub';
    ui.hubLeave.classList.toggle('hidden',partyChat);
    $('portalBtn').classList.toggle('hidden', matchMode !== 'hub');
    $('leaveArena').classList.toggle('hidden', matchMode === 'hub');
    ui.btnAttack.classList.toggle('hidden', matchMode === 'hub');
    ui.btnPotion.classList.toggle('hidden', matchMode === 'hub');
    ui.chatLog.replaceChildren();
    ui.end.classList.add('hidden');
    ui.banner.classList.add('hidden');
    const entering=buffer;
    Promise.all([modelsReady, mapAssetsReady, prepareEncounter(message)]).then(() => {
      if(!inMatch||buffer!==entering)return;
      initArena(message.mapId, message.seed);
      clearInterval(inputTimer);
      inputTimer = setInterval(sendInput, 50);
    }).catch(error => showToast('Could not load the arena: ' + error.message));
  }

  function sendInput(fieldAction) {
    if (!client || !client.started) return;
    const move = Hometown.busy || TownLife.busy || FieldUI.busy || Number.isInteger(fieldAction) ? {x:0,z:0} : moveVector();
    client.sendInput({
      seq: ++sequence, fieldAction, hunt: matchMode==='hub'?HuntUI.challenge():undefined,
      resident:TownLife.resident,
      moveX: move.x, moveZ: move.z,
      attack: matchMode==='hub' ? !document.querySelector("dialog[open]") && WatchUI.attacking() : input.attack ||
        (matchMode==='coop' && client.autoUntil>performance.now() && !document.hidden && !document.querySelector('dialog[open]')), potion: input.potion,
    });
    input.potion = false;
  }

  /* ---------------- input ---------------- */
  const input = { joyX: 0, joyZ: 0, attack: false, potion: false };
  const keys = new Set();
  function resetControls() {
    keys.clear();
    joyReset();
    input.attack = input.potion = false;
    ui.btnAttack.classList.remove('pressed');
  }
  addEventListener('blur', resetControls);
  function moveVector() {
    let x = input.joyX, z = input.joyZ;
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;
    if (keys.has('w') || keys.has('arrowup')) z -= 1;
    if (keys.has('s') || keys.has('arrowdown')) z += 1;
    const length = Math.hypot(x, z);
    if (length > 1) { x /= length; z /= length; }
    return { x, z };
  }
  addEventListener('keydown', event => {
    if (!inMatch || ended || $('portal').open || $('company').open || event.target.closest('input,select')) return;
    if (event.key === ' ' && event.target.closest('button')) return;
    const key = event.key.toLowerCase();
    if(key==='e'&&!event.repeat&&currentMap?.capital&&!TownLife.busy){TownLife.talkNearest();return;}
    keys.add(key);
    if (event.key === ' ') { input.attack = true; event.preventDefault(); }
    if (key === 'q') input.potion = true;
  });
  addEventListener('keyup', event => {
    const key = event.key.toLowerCase();
    keys.delete(key);
    if (event.key === ' ') input.attack = false;
  });

  let joyPointer = null;
  function joyMove(event) {
    const rect = ui.joy.getBoundingClientRect();
    const radius = rect.width / 2;
    let dx = event.clientX - (rect.left + radius);
    let dz = event.clientY - (rect.top + radius);
    const length = Math.hypot(dx, dz);
    if (length > radius) { dx = dx / length * radius; dz = dz / length * radius; }
    ui.nub.style.transform = 'translate(' + dx + 'px,' + dz + 'px)';
    const sens = typeof GamePreferences !== 'undefined' ? (GamePreferences.read().touchSensitivity ?? 1.5) : 1;
    let jx = (dx / radius) * sens, jz = (dz / radius) * sens;
    const jlen = Math.hypot(jx, jz);
    if (jlen > 1) { jx /= jlen; jz /= jlen; }
    input.joyX = jx;
    input.joyZ = jz;
  }
  function joyReset() {
    joyPointer = null;
    input.joyX = input.joyZ = 0;
    ui.nub.style.transform = 'translate(0,0)';
  }
  ui.joy.addEventListener('pointerdown', event => {
    joyPointer = event.pointerId;
    ui.joy.setPointerCapture(event.pointerId);
    joyMove(event);
    event.preventDefault();
  });
  ui.joy.addEventListener('pointermove', event => { if (event.pointerId === joyPointer) joyMove(event); });
  ui.joy.addEventListener('pointerup', event => { if (event.pointerId === joyPointer) joyReset(); });
  ui.joy.addEventListener('pointercancel', joyReset);
  ui.btnAttack.addEventListener('pointerdown', event => {
    input.attack = true;
    ui.btnAttack.classList.add('pressed');
    event.preventDefault();
  });
  addEventListener('pointerup', () => {
    input.attack = false;
    ui.btnAttack.classList.remove('pressed');
  });
  ui.btnPotion.addEventListener('pointerdown', event => {
    input.potion = true;
    event.preventDefault();
  });
})();
