'use strict';
// Shared controls for the solo menu and the connected room.
window.LobbyHome = (() => {
  const icon = name => '<i>' + LobbyIcons[name] + '</i>';
  const menuIcon = name => '<i class="nb3-ico"><img src="ui/lobby-assets/menu-icons/' + name + '.webp?v=1" alt="" draggable="false"></i>';
  const tile = (id, image, label) => '<button id="'+id+'">'+icon(image)+label+'</button>';
  const modelFiles = Object.freeze({
    classic:'Knight.glb', obsidian:'Knight.glb', celestial:'Knight.glb', crest:'Knight.glb',
    auric:'Barbarian.glb', auricf:'Rogue_Hooded.glb', scout:'Rogue.glb', sentinel:'Mage.glb'
  });
  const emotes = () => [
    ['wave','hand','Wave'],['dance','music-2','Dance'],
    ['salute','shield-check','Salute'],['cheer','party-popper','Cheer']
  ].map(([kind,image,label])=>'<button data-emote="'+kind+'">'+icon(image)+label+'</button>').join('');
  function markup(online=false) {
    return `<div class="lobby-home">
      <div class="lobby-layout${online?' co-op':''}" data-phase="lobby">
        <canvas class="lobby-fx" aria-hidden="true"></canvas><div class="lobby-counter" role="status" hidden><small></small><strong></strong></div>
        <div class="lobby-stage-names" aria-label="Heroes"></div>
        <div class="top">
          <button class="profile surface" id="home-profile"><img id="home-portrait" alt=""><span><b id="home-name"></b><small id="home-level"></small>${online?'<span class="lobby-track"><em id="party-xp"></em></span>':''}</span></button>
          <div class="logo"><img src="ui/lobby-assets/dragonknight-wordmark-wide.webp" alt="Dragonknight"></div>
          <div class="wallet">
          <button class="surface" id="home-rewards" aria-label="Convert gold">${icon('coins')}<b id="home-coins"></b></button>
          <button class="surface" id="home-gems" aria-label="Convert shards">${icon('gem')}<b id="home-shards"></b></button>
          <button class="settings-icon" id="btn-options" aria-label="Settings" title="Settings">${menuIcon('settings')}</button>
          </div>
        </div>
        <button id="home-status"></button>
        <nav class="left">
          <button id="btn-new">${menuIcon('heroes')}My Heroes</button>
          <button id="btn-skills">${menuIcon('skills')}Skill Tree<span class="new skills-new" hidden>0</span></button>
          <button id="btn-armory">${menuIcon('armory')}Armory<span class="new armory-new" hidden>0</span></button>
        </nav>
        <nav class="right">
          <button id="btn-coop">${menuIcon('party')}Party<span id="home-count" hidden>+</span></button>
          <button id="btn-quests">${menuIcon('quests')}Quests<span class="new" hidden></span></button>
          <button id="btn-guild">${menuIcon('guild')}<span>My Guild</span></button>
        </nav>
        <div class="bottom">
          ${online?'<div class="surface emotes"><button id="emote-self" aria-label="Inspect your hero"><img alt=""><span></span></button>'+emotes()+'</div>':''}
          <button class="surface rank" id="home-inspect"><span><b id="home-rank"></b><small id="home-progress"></small></span><span class="lobby-track"><em id="home-xp"></em></span></button>
          <div class="map-split">
            <button class="surface map map-part" id="home-battlefield">${menuIcon('campaign')}<span><small class="part-kicker">Map</small><b id="home-map"></b></span></button>
            <button class="surface map mode-part" id="home-mode"><i class="nb3-ico"><img id="home-mode-icon" src="ui/lobby-assets/mode-icons/campaign.webp?v=1" alt="" draggable="false"></i><span><small class="part-kicker">Mode</small><b id="home-mission"></b></span></button>
          </div>
          ${online?'<button class="lobby-play" id="readyBtn"></button><button class="lobby-play hidden" id="startBtn"></button>':
            '<button class="lobby-play" id="btn-continue">'+menuIcon('play')+'Enter World</button>'}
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
    home.addEventListener?.('contextmenu', e => e.preventDefault());
    home.addEventListener?.('selectstart', e => {
      if (!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '') && !e.target?.isContentEditable) e.preventDefault();
    });
    const $=id=>home.querySelector('#'+id);
    const dialog=home.querySelector('dialog'), body=home.querySelector('.home-body');
    let roster=[],mapId;
    const stage=LobbyStage.create(home,{hostTime:()=>performance.now(),...context},id=>inspect(roster.find(p=>p.id===id)));
    const online=!!actions.changeHero;
    $('home-close').onclick=()=>dialog.close();
    if(online){
      $('emote-self').onclick=()=>inspect(roster.find(p=>p.self));
      for(const b of home.querySelectorAll('[data-emote]')){
        b.onclick=()=>actions.emote(b.dataset.emote);
      }
    }
    function panel(title){
      document.querySelectorAll('.inv-popup').forEach(n=>n.remove());
      home.querySelectorAll('.home-head-cal').forEach(n=>n.remove());
      const closeEl=$('home-close');
      if(closeEl) closeEl.onclick=()=>dialog.close();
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
      const hero=p.self?Warband.selected():p;
      if(hero){openArmory(hero,!p.self);return;}
      panel(p.name);
      line(LobbyStage.classes[p.loadout]+' · Level '+(p.level||1));
      line(p.status);
      for(const item of p.bag||[])if(item.worn){
        const row=document.createElement('div');body.append(row);RelicArt.describe(row,p,item);
      }
      if(p.self){
        button('Armory',armory);
        button('My Heroes',()=>{dialog.close();$('btn-new').click()});
      }
    }
    function biography(){
      const hero=Warband.selected();
      if(!hero){$('btn-new').click();return}
      const rank=Warband.rank(hero.xp),cost=Warband.renamePrice(hero),gold=GameProgress.read().coins;
      const fmt=n=>n.toLocaleString('en-US');
      panel('Hero biography');
      const bio=document.createElement('section');
      bio.className='hero-bio';
      bio.innerHTML='<img alt=""><div><strong></strong><p></p><progress aria-label="Level progress"></progress><small></small></div>';
      const avatar=hero.avatar?.startsWith('data:image/')?hero.avatar:'portraits/'+(hero.avatar?.startsWith('portraits/')?hero.avatar.slice(10,-5):hero.loadout)+'.webp';
      bio.querySelector('img').src=avatar;
      bio.querySelector('strong').textContent=hero.name;
      bio.querySelector('p').textContent=LobbyStage.classes[hero.loadout]+' · Level '+rank.level;
      const bar=bio.querySelector('progress');bar.max=rank.xpNext;bar.value=rank.xp;
      bio.querySelector('small').textContent=rank.xp+' / '+rank.xpNext+' XP';
      body.append(bio);
      const backdrop=document.createElement('style');backdrop.textContent='.hero-bio img{object-fit:cover;border-radius:16px;width:92px;height:92px}.portrait-edit{flex:none;display:block;padding:0;border:0;background:none;cursor:pointer;border-radius:16px}.portrait-edit:focus-visible{outline:2px solid #ffd88e;outline-offset:3px}.avatar-choices{display:flex;gap:8px;align-items:center;flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;padding-bottom:4px;margin:10px 0}.avatar-choices button{padding:3px;border:1px solid #936c61;border-radius:11px;background:#2b2034}.avatar-choices button[aria-pressed=true]{border:2px solid #ffd88e}.avatar-choices img{width:48px;height:48px;object-fit:cover;border-radius:8px}';body.append(backdrop);
      const faces=document.createElement('div');faces.className='avatar-choices';
      faces.setAttribute('aria-label','Choose a hero portrait');
      for(const [name,src] of [['Knight','classic'],['Reaver','auric'],['Rogue','auricf'],['Archer','scout'],['Mage','sentinel'],
        ['Knight crest','classes/knight'],['Reaver crest','classes/reaver'],['Rogue crest','classes/rogue'],['Archer crest','classes/archer'],['Mage crest','classes/mage'],
        ['Wolf','wolf'],['Dragon','dragon'],['Stag','stag'],['Bat','bat'],['Crab','crab'],
        ['Scorpion','scorpion'],['Golem','golem'],['Phoenix','phoenix'],['Storm','storm'],['Boar','boar']]){
        const b=document.createElement('button');b.type='button';b.title=name;b.setAttribute('aria-label',name+' portrait');
        b.innerHTML='<img alt="" src="portraits/'+src+'.webp">';
        const url='portraits/'+src+'.webp';b.setAttribute('aria-pressed',String(avatar===url));
        b.onclick=()=>{hero.avatar='portraits/'+src+'.webp';if(!Warband.save(hero))return line('Could not save portrait.');changed(hero)};faces.append(b);
      }
      const sigil=document.createElement('button');sigil.type='button';sigil.title='Warden';sigil.setAttribute('aria-label','Warden portrait');
      const art=document.createElement('canvas');art.width=128;art.height=128;const ctx=art.getContext('2d');
      const glow=ctx.createRadialGradient(42,34,3,64,64,86);glow.addColorStop(0,'#ffe0a0');glow.addColorStop(.55,'#bd8050');glow.addColorStop(1,'#352238');ctx.fillStyle=glow;ctx.fillRect(0,0,128,128);
      ctx.strokeStyle='#ffe6ae';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(64,20);ctx.lineTo(104,34);ctx.lineTo(100,80);ctx.lineTo(64,108);ctx.lineTo(28,80);ctx.lineTo(24,34);ctx.closePath();ctx.stroke();
      ctx.fillStyle='#fff2d5';ctx.font='bold 48px serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('W',64,62);
      const wardenImage=art.toDataURL('image/png');sigil.append(art);sigil.setAttribute('aria-pressed',String(hero.avatar===wardenImage));
      sigil.onclick=()=>{hero.avatar=wardenImage;if(!Warband.save(hero))return line('Could not save portrait.');changed(hero)};faces.append(sigil);
      // The portrait itself is the edit/add control: an existing custom
      // portrait reopens in the crop editor, otherwise the file picker adds one.
      const file=document.createElement('input');file.type='file';file.accept='image/*';file.hidden=true;
      file.setAttribute('aria-label','Choose a custom portrait from your device');
      file.onchange=()=>{const f=file.files?.[0];if(!f)return;
        const reader=new FileReader();reader.onload=()=>openPortraitCrop(String(reader.result));reader.readAsDataURL(f)};
      const portrait=bio.querySelector('img');
      const editPortrait=document.createElement('button');editPortrait.type='button';editPortrait.className='portrait-edit';
      editPortrait.setAttribute('aria-label','Edit or add portrait');
      portrait.replaceWith(editPortrait);editPortrait.append(portrait);
      editPortrait.onclick=()=>{if(hero.avatar?.startsWith('data:image/'))openPortraitCrop(hero.avatar);else file.click()};
      body.append(faces,file);
      function openPortraitCrop(source){
        const image=new Image();image.onload=()=>{
          const overlay=document.createElement('section');overlay.className='portrait-crop-overlay';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','Crop hero portrait');
          const card=document.createElement('div');card.className='portrait-crop-card';overlay.append(card);
          const title=document.createElement('strong');title.textContent='Crop portrait';card.append(title);
          const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;canvas.className='portrait-crop-canvas';canvas.tabIndex=0;
          canvas.setAttribute('aria-label','Portrait crop. Drag, pinch or scroll to zoom and pan. Use arrow keys to pan and plus or minus to zoom.');card.append(canvas);
          const zoomLabel=document.createElement('label');zoomLabel.className='portrait-crop-zoom';zoomLabel.textContent='Zoom';
          const zoom=document.createElement('input');zoom.type='range';zoom.min='1';zoom.max='3';zoom.step='.01';zoom.value='1';zoom.setAttribute('aria-label','Zoom');zoomLabel.append(zoom);card.append(zoomLabel);
          const actions=document.createElement('div');actions.className='portrait-crop-actions';card.append(actions);
          const swap=document.createElement('button');swap.type='button';swap.textContent='Choose another';
          const swapFile=document.createElement('input');swapFile.type='file';swapFile.accept='image/*';swapFile.hidden=true;
          swapFile.setAttribute('aria-label','Choose another portrait image');
          swap.onclick=()=>swapFile.click();
          swapFile.onchange=()=>{const f=swapFile.files?.[0];if(!f)return;
            const reader=new FileReader();reader.onload=()=>{overlay.remove();openPortraitCrop(String(reader.result))};reader.readAsDataURL(f)};
          const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel';
          const use=document.createElement('button');use.type='button';use.textContent='Use portrait';use.className='crop-confirm';actions.append(swap,swapFile,cancel,use);
          const context=canvas.getContext('2d');
          const pointers=new Map();
          let dx=0,dy=0,drag=null,pinch=null,zoomValue=1;
          const clampZoom=value=>Math.max(1,Math.min(3,Number.isFinite(value)?value:1));
          const geometry=z=>{
            const scale=Math.max(canvas.width/image.naturalWidth,canvas.height/image.naturalHeight)*z;
            return {w:image.naturalWidth*scale,h:image.naturalHeight*scale};
          };
          const clampPan=()=>{
            const {w,h}=geometry(zoomValue);
            const lx=Math.max(0,(w-canvas.width)/2),ly=Math.max(0,(h-canvas.height)/2);
            dx=Math.max(-lx,Math.min(lx,dx));dy=Math.max(-ly,Math.min(ly,dy));
          };
          const draw=()=>{
            clampPan();
            const {w,h}=geometry(zoomValue);
            context.clearRect(0,0,canvas.width,canvas.height);
            context.drawImage(image,(canvas.width-w)/2+dx,(canvas.height-h)/2+dy,w,h);
            zoom.value=String(zoomValue);
          };
          const canvasPoint=(clientX,clientY)=>{
            const rect=canvas.getBoundingClientRect();
            if(!rect.width||!rect.height)return {x:canvas.width/2,y:canvas.height/2};
            return {x:(clientX-rect.left)*canvas.width/rect.width,y:(clientY-rect.top)*canvas.height/rect.height};
          };
          const zoomAt=(next,anchor)=>{
            const value=clampZoom(next);
            if(value===zoomValue)return;
            const point=anchor||{x:canvas.width/2,y:canvas.height/2};
            const before=geometry(zoomValue),after=geometry(value);
            const left=(canvas.width-before.w)/2+dx,top=(canvas.height-before.h)/2+dy;
            const u=before.w?Math.max(0,Math.min(1,(point.x-left)/before.w)):.5;
            const v=before.h?Math.max(0,Math.min(1,(point.y-top)/before.h)):.5;
            zoomValue=value;
            dx=point.x-u*after.w-(canvas.width-after.w)/2;
            dy=point.y-v*after.h-(canvas.height-after.h)/2;
            draw();
          };
          canvas.addEventListener('wheel',event=>{
            event.preventDefault();
            const factor=Math.exp(-event.deltaY*(event.deltaMode===1?.045:.0016));
            zoomAt(zoomValue*factor,canvasPoint(event.clientX,event.clientY));
          },{passive:false});
          canvas.addEventListener('pointerdown',event=>{
            if(event.pointerType==='mouse'&&event.button!==0)return;
            event.preventDefault();
            pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
            try{canvas.setPointerCapture(event.pointerId)}catch{}
            if(pointers.size===1){
              drag={id:event.pointerId,x:event.clientX,y:event.clientY,dx,dy};
              pinch=null;
            }else if(pointers.size===2){
              const [a,b]=[...pointers.values()];
              drag=null;
              pinch={ids:new Set(pointers.keys()),distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),cx:(a.x+b.x)/2,cy:(a.y+b.y)/2};
            }
          });
          canvas.addEventListener('pointermove',event=>{
            if(!pointers.has(event.pointerId))return;
            event.preventDefault();
            pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
            const rect=canvas.getBoundingClientRect();
            if(pointers.size>=2&&pinch){
              const active=[...pointers.entries()].filter(([id])=>pinch.ids.has(id)).map(([,point])=>point);
              if(active.length>=2){
                const [a,b]=active;
                const distance=Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
                const cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;
                if(rect.width&&rect.height){
                  dx+=(cx-pinch.cx)*canvas.width/rect.width;
                  dy+=(cy-pinch.cy)*canvas.height/rect.height;
                }
                zoomAt(zoomValue*distance/pinch.distance,canvasPoint(cx,cy));
                draw();
                pinch.distance=distance;pinch.cx=cx;pinch.cy=cy;
              }
              return;
            }
            if(!drag||drag.id!==event.pointerId)return;
            dx=drag.dx+(event.clientX-drag.x)*(rect.width?canvas.width/rect.width:1);
            dy=drag.dy+(event.clientY-drag.y)*(rect.height?canvas.height/rect.height:1);
            draw();
          });
          const endPointer=event=>{
            pointers.delete(event.pointerId);
            if(pinch){
              if(pointers.size<2){
                pinch=null;
                const left=[...pointers.entries()][0];
                drag=left?{id:left[0],x:left[1].x,y:left[1].y,dx,dy}:null;
              }
            }else if(drag?.id===event.pointerId)drag=null;
          };
          canvas.addEventListener('pointerup',endPointer);
          canvas.addEventListener('pointercancel',endPointer);
          canvas.addEventListener('lostpointercapture',endPointer);
          canvas.addEventListener('keydown',event=>{
            const step=event.shiftKey?48:18;
            if(event.key==='+'||event.key==='='){event.preventDefault();zoomAt(zoomValue+(event.shiftKey?.5:.15))}
            else if(event.key==='-'||event.key==='_'){event.preventDefault();zoomAt(zoomValue-.15)}
            else if(event.key==='ArrowLeft'){event.preventDefault();dx-=step;draw()}
            else if(event.key==='ArrowRight'){event.preventDefault();dx+=step;draw()}
            else if(event.key==='ArrowUp'){event.preventDefault();dy-=step;draw()}
            else if(event.key==='ArrowDown'){event.preventDefault();dy+=step;draw()}
          });
          zoom.oninput=()=>zoomAt(Number(zoom.value));
          draw();dialog.append(overlay);
          cancel.onclick=()=>overlay.remove();use.onclick=()=>{const avatar=canvas.toDataURL('image/jpeg',.82);hero.avatar=avatar;overlay.remove();if(Warband.save(hero))changed(hero);else line('Could not save portrait.');};
          cancel.focus();
        };image.onerror=()=>line('Could not open that image. Choose a JPG, PNG or WebP portrait.');image.src=source;
      }
      const fields=document.createElement('section');
      fields.className='bio-fields';fields.tabIndex=0;
      fields.setAttribute('aria-label','Hero details and equipment');
      const worn=(hero.bag||[]).filter(i=>i.worn);
      for(const [symbol,label,value] of [
        ['swords','Battlefield',$('home-map').textContent],
        ['shield-user','Total experience',fmt(hero.xp||0)+' XP'],
        ['sparkles','Skill points',(() => { const b=window.Chronicle?Chronicle.budget(hero,rank.level):{attributes:0,talents:0}; const tot=b.attributes+b.talents; return tot>0?tot+' available':'0 available'; })()],
        ['coins','Gold',fmt(gold)],['gem','Shards',fmt(hero.shards||0)],
        ['backpack','Equipped',worn.length+' / 8'],
        ['scroll-text','Name changes',fmt(hero.renameCount||0)]
      ]){
        const row=document.createElement('div');
        row.innerHTML=icon(symbol)+'<span>'+label+'</span><b></b>';
        row.querySelector('b').textContent=value;
        if(label==='Skill points'){
          const go=document.createElement('button');
          go.type='button';go.className='bio-skills-btn';go.textContent='Open';
          go.onclick=skills;row.append(go);
        }
        fields.append(row);
      }
      for(const item of worn){
        const row=document.createElement('div');
        RelicArt.describe(row,hero,item);fields.append(row);
      }
      body.append(fields);
      const form=document.createElement('form');form.className='hero-rename';
      form.innerHTML='<input aria-label="New hero name" placeholder="New name" required maxlength="18" autocomplete="off"><button class="done" type="submit"></button><small role="status"></small>';
      const field=form.querySelector('input'),submit=form.querySelector('button'),message=form.querySelector('small');
      submit.textContent='Rename';
      const price=document.createElement('small');
      price.className='bio-price';
      price.innerHTML=icon('coins')+fmt(cost)+' gold · +10,000 per rename';
      form.prepend(price);
      const gear=button('',armory);gear.className='bio-gear';gear.type='button';gear.innerHTML=icon('backpack')+'Armory';
      form.append(gear);
      submit.disabled=gold<cost;
      if(gold<cost)message.textContent='Earn '+fmt(cost-gold)+' more gold to rename this hero.';
      else if(online)message.textContent='Your party will see your new name.';
      form.onsubmit=e=>{
        e.preventDefault();
        const name=field.value.trim();
        if(!name||name===hero.name){message.textContent='Enter a different name.';return}
        const updated=Warband.rename(hero.id,name,cost);
        if(!updated){message.textContent='Rename failed. Check the name and your gold balance.';return}
        Warband.select(updated.id);
        const sent=!online||actions.rename(updated.name);
        if(!online)actions.refresh();
        $('home-name').textContent=updated.name;
        $('home-coins').textContent=fmt(GameProgress.read().coins);
        biography();
        if(!sent)body.querySelector('[role=status]').textContent='Name saved. Rejoin to update the disconnected party.';
      };
      body.append(form);
    }
    function changed(hero){
      dialog.close();
      if(online)actions.changeHero(hero);
      else actions.refresh();
    }
    function currency(kind){
      const hero=Warband.selected(),wallet=GameProgress.read();
      panel(kind==='gold'?'Convert gold':'Convert shards');
      const rate=document.createElement('p');
      rate.textContent=kind==='gold'?'200 gold converts to 1 shard.':'1 shard converts to 100 gold.';body.append(rate);
      const balance=document.createElement('p');body.append(balance);
      const form=document.createElement('form');form.className='currency-convert';
      const input=document.createElement('input');input.type='number';input.min=kind==='gold'?'200':'1';input.step=kind==='gold'?'200':'1';input.value=input.min;input.setAttribute('aria-label','Amount to convert');
      const result=document.createElement('output');
      const submit=document.createElement('button');submit.className='done';submit.textContent='Convert';form.append(input,result,submit);body.append(form);
      const styles=document.createElement('style');styles.textContent='.currency-convert{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center}.currency-convert input{min-width:0;padding:10px;background:#24192b;color:#fff1d8;border:1px solid #a77d58;border-radius:9px}.currency-convert output{grid-column:1/-1;color:#f3cc8d}.currency-convert button{grid-column:1/-1}';body.append(styles);
      const refresh=()=>{balance.textContent=kind==='gold'?wallet.coins.toLocaleString()+' gold · '+(hero?.shards||0)+' shards':(hero?.shards||0)+' shards · '+wallet.coins.toLocaleString()+' gold';result.textContent=' Receive '+(kind==='gold'?Math.floor((Number(input.value)||0)/200)+' shards':(Number(input.value)||0)*100+' gold');};
      input.oninput=refresh;refresh();
      form.onsubmit=e=>{e.preventDefault();const n=Number(input.value);if(!Number.isSafeInteger(n)||n<=0)return;
        if(kind==='gold'){if(n%200||n>wallet.coins)return line('Choose a multiple of 200 gold within your balance.');wallet.coins-=n;hero.shards=(hero.shards||0)+n/200;}
        else{if(n>(hero.shards||0)||n*100>Number.MAX_SAFE_INTEGER-wallet.coins)return line('Not enough shards or the gold balance would be too large.');hero.shards-=n;wallet.coins+=n*100;}
        if(!GameProgress.save(wallet))return line('Could not save this conversion.');
        if(!Warband.save(hero)){if(kind==='gold'){wallet.coins+=n;hero.shards-=n/200;}else{wallet.coins-=n*100;hero.shards+=n;}GameProgress.save(wallet);return line('Could not save this conversion.');}
        changed(hero);
      };
    }
    function legacyArmory(hero){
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
    function openArmory(hero,readOnly=false){
      if(!hero)return;
      if(readOnly)hero={...hero,bag:(hero.bag||[]).filter(item=>item.worn)};
      panel(readOnly?hero.name+"'s Armory":'Armory');
      const spec={
        name:hero.name,
        className:LobbyStage.classes[hero.loadout]||'Knight',
        model:modelFiles[hero.loadout]||'Knight.glb',
        tint:hero.loadout==='auricf'?'#17171c':undefined,
        weapon:({auric:'greataxe',auricf:'dual-knives',scout:'crossbow',sentinel:'staff'}[hero.loadout]||'sword')
      };
      if(!window.Armory?.mount||!window.CharacterPreview||!document.getElementById('modelStage')){
        legacyArmory(hero); return;
      }
      window.Armory.mount(body,hero,spec,{
        readOnly,
        restore:readOnly?()=>{const local=Warband.selected();if(local)CharacterPreview.select({...local,name:local.name,bag:local.bag});}:undefined,
        onSeen(unseen){
          const count = Math.max(0, unseen||0);
          home.querySelectorAll('.armory-new').forEach(dot=>{
            dot.hidden = !(count>0);
            dot.textContent = count>99 ? '99+' : String(count);
          });
        },
        onChange(){
          if(online)actions.changeHero(hero);
          else actions.refresh();
        },
        sell:online?undefined:()=>{
          const progress=GameProgress.addCoins(GameProgress.read(),10);
          return GameProgress.save(progress);
        }
      });
    }
    function armory(){
      const me=roster.find(p=>p.self);
      openArmory(Warband.selected()||{name:me?.name||'Knight',loadout:me?.loadout||'classic',look:me?.look,xp:0,bag:[]});
    }
    function inventoryPage(){
      const hero=Warband.selected();
      panel('Inventory');
      if(!hero){ line('Select a hero first.'); button('My Heroes', () => { dialog.close(); $('btn-new').click(); }); return; }
      let newCount = Math.max(0, hero.unseenGear||0);
      // Mark newest bag items (by count) so they show "new" indicators.
      const bag = hero.bag||[];
      const newIds = new Set();
      for(let i=bag.length-1; i>=0 && newIds.size<newCount; i--){ newIds.add(bag[i]); }
      const updateInvBadge = ()=>{
        const unseen = Math.max(0, hero.unseenGear||0);
        home.querySelectorAll('.armory-new').forEach(dot=>{ dot.hidden = !(unseen>0); dot.textContent = unseen>99 ? '99+' : String(unseen); });
      };
      const wrap=document.createElement('div');
      wrap.className='inv-page';
      wrap.innerHTML='<div class="inv-detail" id="invDetail"><p class="inv-empty">Select an item to inspect.</p></div><div class="inv-list" id="invList"></div>';
      body.append(wrap);
      const list=wrap.querySelector('#invList');
      const detail=wrap.querySelector('#invDetail');
      const getSetDefs = ()=>{
        const SET_RULES = {
          Cinder:     { bonus3: '18% Fire Damage. Hits may ignite enemies.' },
          Glacier:    { bonus3: '18% Frost Damage. Hits may chill enemies.' },
          Tempest:    { bonus3: '18% Storm Damage. Hits may shock enemies.' },
          Briarheart: { bonus3: '18% on Hit. Adds 6 Earth Damage.' }
        };
        const PIECES = [
          { slot:1, key:'Ward',  label:'Ward'  },
          { slot:3, key:'Crown', label:'Crown' },
          { slot:6, key:'Grasp', label:'Grasp' }
        ];
        const titles = ['Oath','Ward','Signet','Crown','Stride','Heart','Grasp','Mantle'];
        const elementNames = ['Cinder','Glacier','Tempest'];
        const setNameFor = (it)=>{
          if(!it) return null;
          if(it.set || it.setName) return String(it.set || it.setName);
          const name = String(it.name||'');
          for(const k of Object.keys(SET_RULES)) if(name.toLowerCase().includes(k.toLowerCase())) return k;
          if(Number.isInteger(it.element) && elementNames[it.element]) return elementNames[it.element];
          return null;
        };
        const eligible = (it)=>{
          if(!it) return false;
          if((it.tier??0) < 1) return false; // green+ only
          const slotName = titles[it.slot] || String(it.slot||it.type||'');
          return PIECES.some(p=>p.key.toLowerCase()===String(slotName).toLowerCase() || p.slot===it.slot);
        };
        const defs = [];
        for(const setName of Object.keys(SET_RULES)){
          const rule = SET_RULES[setName];
          const pieces = PIECES.map(p=>{
            const ownedItem = bag.find(it => eligible(it) && setNameFor(it)===setName && (it.slot===p.slot || String(titles[it.slot]||'').toLowerCase()===p.key.toLowerCase()));
            return { name: setName + ' ' + p.label, owned: !!ownedItem, worn: !!ownedItem?.worn };
          });
          defs.push({ name:setName, pieces, bonuses:[{need:3, text: rule.bonus3}] });
        }
        return defs;
      };
      const renderSetBlock = (setNameForItem)=>{
        const defs = getSetDefs();
        const def = setNameForItem ? defs.find(d=>d.name===setNameForItem) : (defs[0] || null);
        if(!def) return null;
        const ownedCount = def.pieces.filter(p=>p.owned).length;
        const box=document.createElement('div'); box.className='inv-set wow-set';
        const title=document.createElement('div'); title.className='wow-set-name'; title.textContent = def.name + ' ('+ownedCount+'/'+def.pieces.length+')';
        box.append(title);
        const ul=document.createElement('div'); ul.className='wow-set-pieces';
        def.pieces.forEach(p=>{
          const row=document.createElement('div');
          row.className='wow-set-piece'+(p.owned?' owned':' missing');
          row.textContent = p.name;
          ul.append(row);
        });
        box.append(ul);
        if(def.bonuses && def.bonuses.length){
          const sep=document.createElement('div'); sep.className='wow-set-sep'; box.append(sep);
          def.bonuses.forEach(b=>{
            const line=document.createElement('div');
            const active = ownedCount >= (b.need||1);
            line.className='wow-set-bonus'+(active?' active':' inactive');
            line.textContent = 'Set Bonus ('+(b.need||'')+'): '+b.text;
            box.append(line);
          });
        } else {
          const sep=document.createElement('div'); sep.className='wow-set-sep'; box.append(sep);
          const line=document.createElement('div'); line.className='wow-set-bonus '+(ownedCount>=2?'active':'inactive');
          line.textContent = 'Set Bonus: Equip matching pieces to unlock.';
          box.append(line);
        }
        return box;
      };

      const renderDetail=(item, opts={})=>{
        detail.innerHTML='';
        if(!item){ detail.innerHTML='<p class="inv-empty">Select an item to inspect.</p>'; }
        else {
          if(window.RelicArt && typeof RelicArt.describe==='function'){
            const art=document.createElement('div'); art.className='inv-art'; detail.append(art);
            try{ RelicArt.describe(art, hero, item); }catch{}
          }
          const displayName = item.name || (window.Equipment?.name ? window.Equipment.name(hero,item) : null) || (window.Equipment?.title ? window.Equipment.title(item) : null) || 'Unknown item';
          const name=document.createElement('strong'); name.textContent=displayName;
          const slotNames = (window.Equipment?.slots) || ['Weapon','Armour','Ring','Helm','Boots','Amulet','Gloves','Cloak'];
          const typeName = (typeof item.slot==='number' ? slotNames[item.slot] : (item.slot||item.type)) || 'Item';
          const meta=document.createElement('p'); meta.className='inv-meta'; meta.textContent=[typeName, item.rarity?('Rarity '+item.rarity):null, item.level?('Lv '+item.level):null, item.worn?'Equipped':'In bag', (item.tier!=null && window.Equipment?.tiers)?window.Equipment.tiers[item.tier]:null].filter(Boolean).join(' · ');
          const stats=document.createElement('div'); stats.className='inv-stats';
          const statLines=[];
          if(window.Equipment?.describe) statLines.push(window.Equipment.describe(item));
          if(item.power) statLines.push('Power +'+item.power);
          if(item.defence) statLines.push('Defence +'+item.defence);
          if(item.hp) statLines.push('HP +'+item.hp);
          if(item.speed) statLines.push('Speed +'+item.speed);
          if(item.crit) statLines.push('Crit +'+item.crit+'%');
          if(window.Equipment?.bonusLines){ const b=window.Equipment.bonusLines(item); b.forEach(x=>statLines.push(x)); }
          if(item.description) statLines.push(item.description);
          if(!statLines.length) statLines.push('No extra stats.');
          stats.innerHTML=statLines.map(s=>'<div>'+String(s).replace(/</g,'&lt;')+'</div>').join('');
          detail.append(name,meta,stats);
          // WoW-style set bonus block in item detail/tooltip (green+ and Ward/Crown/Grasp only)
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
          if(setEligible(item)){
            const sn = setNameForItem(item);
            if(sn){
              const setBlock = renderSetBlock(sn);
              if(setBlock) detail.append(setBlock);
            }
          }
        }
      };
      const controls=document.createElement('div');
      controls.className='inv-controls';
      controls.innerHTML = '<input id="invSearch" class="inv-search" type="search" placeholder="Search items..." aria-label="Search items"><select id="invFilter" class="inv-filter" aria-label="Filter items"><option value="all">All items</option><option value="weapon">Weapons</option><option value="armor">Armor</option><option value="helm">Helms / Crowns</option><option value="gloves">Gloves / Grasps</option><option value="boots">Boots</option><option value="signet">Signets / Rings</option><option value="amulet">Amulets</option><option value="cloak">Cloaks</option></select>';
      list.append(controls);
      const grid=document.createElement('div');
      grid.className='inv-grid';
      list.append(grid);

      const slotNamesList = (window.Equipment?.slots) || ['Weapon','Armour','Ring','Helm','Boots','Amulet','Gloves','Cloak'];
      const slotKey = (slot)=> ({0:'weapon',1:'armor',2:'signet',3:'helm',4:'boots',5:'amulet',6:'gloves',7:'cloak'})[slot] || 'other';
      const getName = (item)=> (item.name || (window.Equipment?.name ? window.Equipment.name(hero,item) : null) || (window.Equipment?.title ? window.Equipment.title(item) : null) || 'Item').trim();
      const matchesFilter = (item, filter)=>{
        if(!filter || filter==='all') return true;
        const k = slotKey(item.slot);
        if(filter==='armor') return [1,3,4,6,7].includes(item.slot);
        if(filter==='weapon') return item.slot===0;
        return k===filter;
      };

      const renderGrid = ()=>{
        grid.innerHTML='';
        const q = (controls.querySelector('#invSearch')?.value || '').trim().toLowerCase();
        const filter = controls.querySelector('#invFilter')?.value || 'all';
        const items = bag.map((item, idx)=>({item, idx})).reverse().filter(({item})=>{
          if(!matchesFilter(item, filter)) return false;
          if(!q) return true;
          const name=getName(item).toLowerCase();
          const type=(slotNamesList[item.slot]||'').toLowerCase();
          return name.includes(q) || type.includes(q);
        });
        if(!items.length){
          const empty=document.createElement('p'); empty.className='inv-empty'; empty.textContent=bag.length ? 'No items match your search/filter.' : 'Inventory is empty. Loot drops from battles will appear here.';
          grid.append(empty);
          return;
        }
        items.forEach(({item})=>{
          const b=document.createElement('button');
          b.type='button';
          b.className='inv-slot'+(item.worn?' worn':'')+(newIds.has(item)?' is-new':'')+' tier-'+(item.tier??0);
          b.style.setProperty('--item-hue', (window.Equipment?.hues?.[item.tier]||'#d3d3d3'));
          const label = getName(item);
          b.title=label;
          b.innerHTML='<span class="inv-slot-icon"></span><span class="inv-slot-name"></span>'+(newIds.has(item)?'<i class="inv-new-dot" aria-label="New"></i>':'');
          const iconHost = b.querySelector('.inv-slot-icon');
          if(window.RelicArt && typeof window.RelicArt === 'function'){
            try { const art = window.RelicArt(hero,item); art.classList.add('inv-slot-art'); iconHost.replaceChildren(art); }
            catch { iconHost.textContent = (label[0]||'?').toUpperCase(); }
          } else {
            iconHost.textContent = (label[0]||'?').toUpperCase();
          }
          b.querySelector('.inv-slot-name').textContent = label;
          b.onclick=()=>{
            list.querySelectorAll('.inv-slot.active').forEach(n=>n.classList.remove('active'));
            b.classList.add('active');
            renderDetail(item);
            if(newIds.has(item)){
              newIds.delete(item);
              b.classList.remove('is-new');
              b.querySelector('.inv-new-dot')?.remove();
              hero.unseenGear = Math.max(0, (hero.unseenGear||0) - 1);
              Warband.save(hero);
              updateInvBadge();
            }
          };
          grid.append(b);
        });
      };

      controls.querySelector('#invSearch').addEventListener('input', ()=>{ renderGrid(); const first=grid.querySelector('.inv-slot'); if(first) first.click(); else renderDetail(null); });
      controls.querySelector('#invFilter').addEventListener('change', ()=>{ renderGrid(); const first=grid.querySelector('.inv-slot'); if(first) first.click(); else renderDetail(null); });
      renderGrid();
      const first=list.querySelector('.inv-slot');
      if(first) first.click(); else { renderDetail(null); }
      button('Open Armory', armory).className='forge-link';
    }
    function forge(){
      panel('Forge');
      const hero=Warband.selected(), wallet=GameProgress.read();
      const workshop=document.createElement('div');
      workshop.className='forge-workshop';
      workshop.innerHTML='<div class="forge-wallet"><span>'+icon('coins')+wallet.coins.toLocaleString()+' gold</span><span>'+icon('gem')+(hero?.shards||0)+' shards</span></div><section>'+icon('anvil')+'<strong>Temper equipment</strong><p></p></section>';
      body.append(workshop);
      const equipped=hero?.bag?.filter(i=>i.worn)||[];
      workshop.querySelector('p').textContent=equipped.length?'Tap an item to inspect it. Hold for actions.':'Equip an item in the Armory to upgrade it here.';
      if(!equipped.length)button('Open Armory',armory).className='forge-link';
      else {
        const rack=document.createElement('div');rack.className='forge-rack';
        const detail=document.createElement('div');detail.className='arm-detail forge-detail';
        const menu=document.createElement('div');menu.className='arm-menu';menu.hidden=true;menu.setAttribute('role','menu');menu.setAttribute('aria-label','Forge item actions');
        workshop.append(rack,detail,menu);
        let selected=equipped[0];
        const costOf=item=>50*((item.upgrade||0)+1),maxOf=item=>(item.upgrade||0)>=15;
        const temper=item=>{
          if(maxOf(item))return;
          const index=hero.bag.indexOf(item);
          const saved=Chronicle.commit(hero,GameProgress.read(),h=>Chronicle.craft(h,index,'temper'),Warband.save,GameProgress);
          if(saved)changed(hero);else line('Unable to temper equipment.');
        };
        const hideMenu=()=>{menu.hidden=true};
        const showMenu=(item,x,y)=>{
          menu.replaceChildren();
          const add=(label,run,disabled)=>{
            const b=document.createElement('button');b.type='button';b.className='arm-menu-item';b.textContent=label;b.disabled=disabled;
            b.onclick=()=>{hideMenu();run()};b.setAttribute('role','menuitem');menu.append(b);
          };
          add('Inspect',()=>{selected=item;render()});
          add(maxOf(item)?'Fully tempered':`Temper · ${costOf(item)} gold + 1 shard`,()=>temper(item),maxOf(item)||wallet.coins<costOf(item)||!hero.shards);
          menu.hidden=false;
          const box=menu.getBoundingClientRect();
          menu.style.left=Math.max(8,Math.min(innerWidth-box.width-8,x))+'px';
          menu.style.top=Math.max(8,Math.min(innerHeight-box.height-8,y))+'px';
        };
        const bind=(tile,item)=>{
          let timer=0,start=null;
          const stop=()=>{clearTimeout(timer);timer=0;start=null};
          tile.addEventListener('pointerdown',event=>{
            if(event.pointerType==='mouse'&&event.button!==0)return;
            start={x:event.clientX,y:event.clientY};clearTimeout(timer);
            timer=setTimeout(()=>{timer=0;tile.dataset.held='1';showMenu(item,event.clientX,event.clientY);try{navigator.vibrate?.(12)}catch{}},520);
          });
          tile.addEventListener('pointermove',event=>{if(start&&Math.hypot(event.clientX-start.x,event.clientY-start.y)>14)stop()});
          for(const type of ['pointerup','pointercancel','pointerleave'])tile.addEventListener(type,stop);
          tile.addEventListener('click',event=>{
            if(tile.dataset.held){delete tile.dataset.held;event.preventDefault();return}
            stop();hideMenu();selected=item;render();
          });
          tile.addEventListener('contextmenu',event=>{event.preventDefault();stop();showMenu(item,event.clientX,event.clientY)});
        };
        const render=()=>{
          rack.replaceChildren();
          for(const item of equipped){
            const tile=document.createElement('button');tile.type='button';tile.className='arm-tile';
            tile.setAttribute('aria-pressed',String(item===selected));
            tile.setAttribute('aria-label',Equipment.title(item)+', '+Equipment.name(hero,item)+', '+Equipment.describe(item));
            tile.append(RelicArt(hero,item));
            const name=document.createElement('small');name.className='arm-tile-name';
            name.textContent=Equipment.kind(hero,item)+(item.upgrade?' +'+item.upgrade:'');
            tile.append(name);bind(tile,item);rack.append(tile);
          }
          const item=selected,max=maxOf(item),cost=costOf(item);
          detail.replaceChildren();
          const line=document.createElement('div');line.className='arm-line';line.append(RelicArt(hero,item));
          const copy=document.createElement('div');
          const title=document.createElement('strong');title.className='arm-title';title.textContent=Equipment.title(item);title.style.color=Equipment.hues[item.tier];
          const kind=document.createElement('div');kind.className='arm-kind';kind.textContent=Equipment.name(hero,item);
          const bonus=document.createElement('div');bonus.className='arm-bonus';bonus.textContent=Equipment.describe(item);
          copy.append(title,kind,bonus);line.append(copy);detail.append(line);
          const temperButton=document.createElement('button');temperButton.type='button';temperButton.className='pick-main';
          temperButton.textContent=max?'Fully tempered':`Temper · ${cost} gold + 1 shard`;
          temperButton.disabled=max||wallet.coins<cost||!hero.shards;
          temperButton.onclick=()=>temper(item);
          detail.append(temperButton);
        };
        render();
      }
      if(actions.index){
        const link=button('',()=>{dialog.close();actions.index()});
        link.className='forge-link forge-primary';
        link.innerHTML=icon('scroll-text')+'Hero and enemy index'+icon('chevron-right');
      }
    }
    function questNotices(h,map){
      const fresh={daily:false,road:false,bounties:false};
      if(!h)return fresh;
      const key='dk3_seen_quests_'+h.id;
      let seen={};
      try{seen=JSON.parse(localStorage.getItem(key)||'{}');}catch{}
      const entries=QuestBook.catalog?.(h,map)||[];
      const groups={
        daily:entries.filter(q=>q.id==='daily'&&q.state==='available'),
        road:entries.filter(q=>q.id!=='daily'&&q.state==='available'),
        bounties:window.DailyRewards?DailyRewards.listBounties().filter(q=>!q.claimed):[]
      };
      const signatures={};
      for(const id of Object.keys(groups)){
        signatures[id]=groups[id].map(q=>q.id+':'+(q.day||Chronicle.day())).sort().join('|');
        fresh[id]=!!signatures[id]&&seen[id]!==signatures[id];
      }
      return {...fresh,mark(id){
        if(!signatures[id])return;
        seen[id]=signatures[id];
        try{localStorage.setItem(key,JSON.stringify(seen));}catch{}
      }};
    }
    function quests(tab='active',showCalendar=false){
      if(tab===0)tab='active';
      else if(tab===1)tab='daily';
      else if(tab===2)tab='road';
      const h=Warband.selected(),w=GameProgress.read(),q=h?.contracts?.[mapId],stage=w.shieldStage||0;
      const goJournal=()=>{ quests('active',false); };
      if(showCalendar && window.DailyRewards && h){
        panel('Daily Rewards');
        // Closing the Calendar takes you straight to the original Quest page!
        const closeBtn=$('home-close');
        if(closeBtn) closeBtn.onclick=goJournal;
        const streak=DailyRewards.streakStatus();
        const dState=DailyRewards.read();
        const now=new Date();
        const yr=now.getFullYear(),mo=now.getMonth(),todayDate=now.getDate();
        const firstDow=new Date(yr,mo,1).getDay();
        const daysInMonth=new Date(yr,mo+1,0).getDate();
        const monthName=now.toLocaleString(undefined,{month:'long',year:'numeric'});
        const chestOpenImg=`<img class="cal-chest is-open" src="ui/lobby-assets/calendar/chest-open.webp?v=1" alt="" draggable="false">`;
        const chestClosedImg=`<img class="cal-chest is-closed" src="ui/lobby-assets/calendar/chest-closed.webp?v=1" alt="" draggable="false">`;
        const chestLockedImg=`<img class="cal-chest is-locked" src="ui/lobby-assets/calendar/chest-locked.webp?v=1" alt="" draggable="false">`;
        const dailyBox=document.createElement('section');
        dailyBox.className='daily-hub daily-calendar-wrap';
        dailyBox.innerHTML=`<div class="daily-head"><strong>${monthName} · Daily Rewards</strong><small>${streak.claimedToday?'Chest opened today · Streak Day '+streak.currentDay:'Tap today’s chest to open'}</small></div><div class="cal-weekdays"><span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div><div class="cal-grid"></div><div class="cal-tooltip" role="status" aria-live="polite" hidden></div>`;
        const calTip=dailyBox.querySelector('.cal-tooltip');
        const showTip=(text,kind='info',anchor=null)=>{
          calTip.textContent=text;
          calTip.className='cal-tooltip is-'+kind;
          calTip.hidden=false;
          if(anchor){
            const boxR=dailyBox.getBoundingClientRect();
            const cellR=anchor.getBoundingClientRect();
            const tipW=calTip.offsetWidth||160;
            const tipH=calTip.offsetHeight||32;
            const centerX=(cellR.left-boxR.left)+cellR.width/2;
            const placeLeft=centerX>boxR.width*0.58;
            let left=placeLeft?(cellR.left-boxR.left-tipW-8):(cellR.right-boxR.left+8);
            left=Math.max(6,Math.min(boxR.width-tipW-6,left));
            let top=(cellR.top-boxR.top)+(cellR.height-tipH)/2;
            top=Math.max(6,Math.min(boxR.height-tipH-6,top));
            calTip.style.left=Math.round(left)+'px';
            calTip.style.top=Math.round(top)+'px';
          }
        };
        dailyBox.addEventListener('click',ev=>{
          if(!ev.target.closest('.cal-cell'))calTip.hidden=true;
        });
        const calGrid=dailyBox.querySelector('.cal-grid');
        for(let e=0;e<firstDow;e++){
          const pad=document.createElement('div');pad.className='cal-cell cal-empty';calGrid.append(pad);
        }
        const doClaim=(btnEl)=>{
          const res=DailyRewards.claimStreak(h);
          if(!res.ok){showTip(res.error,'missed',btnEl);return;}
          home.querySelectorAll('.home-head-cal .quest-notice-dot').forEach(n=>n.remove());
          if(!online)actions.refresh?.();
          quests(tab,true);
        };
        for(let dayNum=1;dayNum<=daysInMonth;dayNum++){
          const key=`${yr}-${String(mo+1).padStart(2,'0')}-${String(dayNum).padStart(2,'0')}`;
          const isClaimed=DailyRewards.isDateClaimed?DailyRewards.isDateClaimed(key,dState):(dayNum===todayDate&&streak.claimedToday);
          const isToday=dayNum===todayDate;
          const isPast=dayNum<todayDate;
          const isMissed=isPast&&!isClaimed;
          const cls='cal-cell'+(isClaimed?' is-claimed':isMissed?' is-missed':isToday?' is-today':' is-upcoming');
          const cell=document.createElement(isMissed?'div':'button');
          if(!isMissed){
            cell.type='button';
            if(isClaimed){
              const rLabel=isToday?streak.reward.label:'Daily reward received';
              cell.setAttribute('aria-label',`Day ${dayNum} opened: ${rLabel}`);
              cell.onclick=()=>showTip(`Day ${dayNum} · Opened: ${rLabel}`,'claimed',cell);
            }else if(isToday){
              cell.setAttribute('aria-label',`Open Day ${dayNum} chest: ${streak.reward.label}`);
              cell.onclick=()=>doClaim(cell);
            }else{
              const diff=dayNum-todayDate;
              const msg=`Open in ${diff} day(s)`;
              cell.setAttribute('aria-label',`Day ${dayNum}: ${msg}`);
              cell.onclick=()=>showTip(`Day ${dayNum} · ${msg}`,'upcoming',cell);
            }
          }
          cell.className=cls;
          cell.innerHTML=`<span class="cal-num">${dayNum}</span>${isClaimed?chestOpenImg:isMissed?chestLockedImg:chestClosedImg}`;
          calGrid.append(cell);
        }
        body.append(dailyBox);
        return;
      }

      panel('Quests');
      if(window.DailyRewards && h){
        const closeEl=$('home-close');
        if(closeEl && closeEl.parentElement){
          const calIconBtn=document.createElement('button');
          calIconBtn.type='button';
          calIconBtn.className='home-head-cal';
          calIconBtn.setAttribute('aria-label','Daily Reward Calendar');
          calIconBtn.title='Daily Reward Calendar';
          calIconBtn.innerHTML='<img class="home-cal-ico" src="ui/lobby-assets/calendar/calendar-icon.webp?v=1" alt="" draggable="false">';
          calIconBtn.onclick=()=>quests(tab,true);
          const todayLocalKey=DailyRewards.dateKey?DailyRewards.dateKey():'';
          const chestOpenedToday=DailyRewards.streakStatus().claimedToday||(todayLocalKey&&DailyRewards.isDateClaimed?.(todayLocalKey));
          if(!chestOpenedToday){
            const dot=document.createElement('span');dot.className='quest-notice-dot';
            dot.setAttribute('aria-label','Chest available');calIconBtn.append(dot);
          }
          closeEl.parentElement.insertBefore(calIconBtn, closeEl);
        }
      }
      const ready=QuestBook.ready(h,mapId,w);
      const capitalJobs=window.CapitalErrands?.catalog(w)||[];
      const capitalReady=capitalJobs.some(job=>job.state==='turn-in');
      const bounties=window.DailyRewards?DailyRewards.listBounties():[];
      const bountyReady=bounties.some(b=>b.ready);
      const notices=questNotices(h,mapId);
      notices.mark?.(tab);
      const remaining=questNotices(h,mapId);
      const questDot=$('btn-quests')?.querySelector('.new');
      const qTodayKey=window.DailyRewards?.dateKey?DailyRewards.dateKey():'';
      const qChestAvail=!!window.DailyRewards&&!(DailyRewards.streakStatus().claimedToday||(qTodayKey&&DailyRewards.isDateClaimed?.(qTodayKey)));
      if(questDot)questDot.hidden=!(qChestAvail||
        ready.length||bountyReady||remaining.daily||remaining.road||remaining.bounties);

      const qShell=document.createElement('div');
      qShell.className='quest-journal-shell';

      // Top bar: Active Quests (default page) + 3 dedicated tabs (Daily Dungeon, Roadwatch, Bounties)
      const topBar=document.createElement('nav');
      topBar.className='quest-top-tabs';
      const tabDefs=[
        ['active','scroll-text','Active Quests',ready.length>0||bountyReady],
        ['daily','swords','Daily Dungeon',ready.includes('daily')||notices.daily],
        ['road','shield-check','Roadwatch',ready.includes('road')||ready.includes('shield')||capitalReady||notices.road],
        ['bounties','sparkles','Bounties',bountyReady||notices.bounties],
      ];
      for(const [id,sym,label,hasReady] of tabDefs){
        const b=document.createElement('button');
        b.type='button';
        b.className='quest-tab-btn'+(tab===id?' is-active':'');
        b.innerHTML=icon(sym)+'<span class="quest-tab-label">'+label+'</span>';
        const bountyCount=id==='bounties'?bounties.filter(b=>b.ready).length:0;
        if(bountyCount){
          const badge=document.createElement('span');badge.className='quest-tab-count';
          badge.textContent=String(bountyCount);
          badge.setAttribute('aria-label',bountyCount+' bounties ready to claim');
          b.querySelector('.quest-tab-label').append(badge);
        }else if(hasReady&&id!=='bounties'){
          const badge=document.createElement('span');badge.className='quest-tab-notice';
          badge.setAttribute('aria-label','Quest update');
          b.querySelector('.quest-tab-label').append(badge);
        }
        b.setAttribute('aria-pressed',String(tab===id));
        b.onclick=()=>quests(id,false);
        topBar.append(b);
      }

      const list=document.createElement('section');
      list.className='journal-list quest-journal-content';
      qShell.append(topBar,list);
      body.append(qShell);

      function makeCard(title,status,info,label,run,progress,openByDefault=false){
        const d=document.createElement('details');d.className='quest-card';
        // With the Capital requests the Roadwatch list can be longer than
        // the screen. Only expand the contract the player selects.
        if(openByDefault&&tab!=='road')d.open=true;
        d.addEventListener('toggle',()=>{
          if(!d.open||!d.isConnected||tab!=='road')return;
          for(const other of d.parentElement.querySelectorAll('details[open]')){
            if(other!==d)other.open=false;
          }
          d.scrollIntoView({block:'nearest'});
        });
        d.innerHTML='<summary><span><strong></strong><small></small></span></summary><p></p>';
        d.querySelector('strong').textContent=title;
        d.querySelector('small').textContent=status;
        d.querySelector('p').textContent=info;
        if(progress){
          const bar=document.createElement('progress');
          bar.max=progress[1];bar.value=progress[0];bar.setAttribute('aria-label',title);
          d.querySelector('summary span').append(bar);
        }
        if(label){
          const b=document.createElement('button');b.type='button';b.textContent=label;
          if(label==='Turn in'||label==='Claim')b.className='done';
          b.onclick=()=>{
            const error=run();
            if(error){d.querySelector('p').textContent=error;return}
            if(!dialog.open)return;
            if(!online)actions.refresh();
            quests(tab,false);
          };
          d.append(b);
        }
        return d;
      }

      let questColumns;
      function makeTwoCols(leftTitle,leftSub,rightTitle,rightSub){
        const groups=document.createElement('div');
        groups.className='quest-groups quest-two-cols';
        groups.innerHTML=`<section class="pending-request-group"><h3>${leftTitle}</h3><small>${leftSub}</small><div class="quest-col-list"></div></section><section class="available-request-group"><h3>${rightTitle}</h3><small>${rightSub}</small><div class="quest-col-list"></div></section>`;
        list.append(groups);
        questColumns=[groups.children[0].querySelector('.quest-col-list'), groups.children[1].querySelector('.quest-col-list')];
        return questColumns;
      }

      function addEmpty(container,msg){
        if(!container.childElementCount){
          const p=document.createElement('p');
          p.className='quest-empty-msg';
          p.textContent=msg;
          container.append(p);
        }
      }

      if(!h){
        list.append(makeCard('Choose a hero','Hero required','Select a saved hero from home to track quests.','',()=>{},null,true));
        return;
      }

      const todayDay=Chronicle.day();
      const dailyPending=ready.includes('daily');
      const dailyCollected=h.daily===todayDay;
      const dailyInProgress=!dailyPending && !dailyCollected && (h.dailyAccepted===todayDay || h.dailyRun?.day===todayDay);
      const dailyCount=dailyPending||dailyCollected?3:(h.dailyRun?.day===todayDay?Math.min(3,h.dailyRun.count):0);

      const roadDone=!!q?.done;
      const roadReady=ready.includes('road');
      const roadActive=!!q && !roadDone;

      const shieldActive=stage>=1 && stage<=3;
      const shieldReady=stage===3;
      function addCapitalRequests(active,available){
        for(const job of capitalJobs){
          const open=job.state==='available',complete=job.state==='complete',turnIn=job.state==='turn-in';
          const container=open||complete?available:active;
          if(!container)continue;
          const locked=open&&!GameProgress.isUnlocked(w,'stormwall');
          const status=locked?'Unlock Stormwall City':open?'Eastern Royal Capital · '+job.reward+' gold':
            complete?'Collected · '+job.reward+' gold':job.value+' / 2 · '+job.progress;
          const card=makeCard(job.title,status,
            job.description+(open?' Visit Stormwall City → Hometown.':' Reward · '+job.reward+' gold.'),
            turnIn?'Turn in':open&&!locked?'Accept quest':'',
            ()=>turnIn?QuestBook.claim(h,mapId,job.id):CapitalErrands.accept(job.id),
            open?null:[job.value,job.max]);
          card.dataset.capitalQuest=job.id;
          container.append(card);
        }
      }

      if(tab==='active'){
        // First page: ALL active quests & their progress!
        const sec=document.createElement('section');
        sec.className='quest-active-overview';
        sec.innerHTML='<h3>Active Quests &amp; Progress</h3><small></small><div class="quest-col-list"></div>';
        sec.querySelector('small').textContent='All quests currently underway for '+h.name;
        const wrapList=sec.querySelector('.quest-col-list');
        list.append(sec);

        for(const [roadMap,contract] of Object.entries(h.contracts||{})){
          if(!contract||contract.done)continue;
          const mapName=GameMaps.MAPS.find(m=>m.id===roadMap)?.name||roadMap;
          const complete=(contract.count||0)>=8;
          wrapList.append(makeCard(
            'Roadwatch · '+mapName,
            complete?'Ready to turn in':(contract.count||0)+' / 8 defeated',
            'Defeat eight enemies on this battlefield in solo play for 60 gold and rare gear.',
            complete?'Turn in':'',
            ()=>QuestBook.claim(h,roadMap,'road'),
            [Math.min(8,contract.count||0),8],true
          ));
        }
        if(dailyPending || dailyInProgress){
          wrapList.append(makeCard(
            'Daily Dungeon',
            dailyPending?'Ready to turn in':dailyCount+' / 3 chambers',
            'Clear three chambers in one solo run for 500 gold.',
            dailyPending?'Turn in':'',
            ()=>QuestBook.claim(h,mapId,'daily'),
            [dailyCount,3],true
          ));
        }
        if(shieldActive){
          wrapList.append(makeCard(
            'A shield for the watch',
            ['Available','0 / 2 · Find the merchant','1 / 2 · Find Vale','Ready to turn in','Collected'][stage],
            'Collect a leather strap from the plaza merchant and a buckle from Vale for 25 gold.',
            shieldReady?'Turn in':'',
            ()=>QuestBook.claim(h,mapId,'shield'),
            [Math.max(0,Math.min(2,stage-1)),2],true
          ));
        }
        addCapitalRequests(wrapList);
        for(const bItem of bounties){
          if(!bItem.claimed){
            wrapList.append(makeCard(
              'Bounty · '+bItem.title,
              bItem.ready?'Ready to claim':`${bItem.value} / ${bItem.goal}`,
              `Reward: ${bItem.coins}g + ${bItem.shards} shard${bItem.shards>1?'s':''}.`,
              bItem.ready?'Claim':'',
              ()=>{ const res=DailyRewards.claimBounty(bItem.id,h); return res.ok?'':res.error; },
              [bItem.value,bItem.goal],false
            ));
          }
        }
        addEmpty(wrapList,'No active quests yet — accept one in the Daily Dungeon or Roadwatch tabs above.');
      }else if(tab==='daily'){
        // Daily Dungeon tab: Left = Active Daily Dungeon Quests, Right = Available Daily Dungeon Quests
        const [activeCol, availCol]=makeTwoCols(
          'Active Daily Dungeon Quests','In progress & ready to turn in',
          'Available Daily Dungeon Quests','Today’s dungeon offers'
        );
        if(dailyPending || dailyInProgress){
          activeCol.append(makeCard(
            'Daily Dungeon',
            dailyPending?'Ready to turn in':dailyCount+' / 3 chambers',
            'Clear three chambers in one solo run for 500 gold. The roster changes daily.',
            dailyPending?'Turn in':'',
            ()=>QuestBook.claim(h,mapId,'daily'),
            [dailyCount,3],true
          ));
        }else if(!dailyCollected){
          availCol.append(makeCard(
            'Daily Dungeon',
            'Available today',
            'Clear three chambers in one solo run for 500 gold. Select the dungeon and enter from home.',
            !online?'Select dungeon':'',
            ()=>{ h.mode='daily'; if(!Warband.save(h))return 'Could not save dungeon.'; changed(Warband.selected()); },
            [0,3],true
          ));
        }else{
          availCol.append(makeCard(
            'Daily Dungeon',
            'Collected today',
            'You already cleared today’s dungeon! Check back tomorrow for a new roster.',
            '',()=>{},[3,3],false
          ));
        }
        addEmpty(activeCol,'No active Daily Dungeon quests. Select today’s dungeon on the right.');
        addEmpty(availCol,'Today’s Daily Dungeon is already active on the left.');
      }else if(tab==='road'){
        // Roadwatch tab: Left = Active Roadwatch Quests, Right = Available Roadwatch Quests
        const [activeCol, availCol]=makeTwoCols(
          'Active Roadwatch Quests','Accepted contracts & progress',
          'Available Roadwatch Quests','Open contracts to accept'
        );
        if(roadActive){
          activeCol.append(makeCard(
            'Keep the road clear · '+$('home-map').textContent,
            roadReady?'Ready to turn in':(q.count||0)+' / 8 defeated',
            'Defeat eight enemies on this battlefield in solo play. Earn 60 gold and rare gear.',
            roadReady?'Turn in':'',
            ()=>QuestBook.claim(h,mapId,'road'),
            [q.count||0,8],true
          ));
        }else if(!roadDone){
          availCol.append(makeCard(
            'Keep the road clear · '+$('home-map').textContent,
            'Available',
            'Defeat eight enemies on this battlefield in solo play. Earn 60 gold and rare gear.',
            'Accept quest',
            ()=>{ (h.contracts ||= {})[mapId]={count:0,done:false}; if(!Warband.save(h))return 'Could not save contract.'; },
            [0,8],true
          ));
        }else{
          availCol.append(makeCard(
            'Keep the road clear · '+$('home-map').textContent,
            'Collected',
            'Roadwatch contract completed on this battlefield.',
            '',()=>{},[8,8],false
          ));
        }
        if(shieldActive){
          activeCol.append(makeCard(
            'A shield for the watch',
            ['Available','0 / 2 · Find the merchant','1 / 2 · Find Vale','Ready to turn in','Collected'][stage],
            'Collect a leather strap from the plaza merchant and a buckle from Vale for 25 gold.',
            shieldReady?'Turn in':'',
            ()=>QuestBook.claim(h,mapId,'shield'),
            [Math.max(0,Math.min(2,stage-1)),2],true
          ));
        }else if(stage===0){
          availCol.append(makeCard(
            'A shield for the watch',
            'Available',
            'Collect a leather strap from the plaza merchant and a buckle from Vale for 25 gold.',
            'Accept quest',
            ()=>GameProgress.save({...w,shieldStage:1})?'':'Could not save errand.',
            [0,2],true
          ));
        }
        addCapitalRequests(activeCol,availCol);
        addEmpty(activeCol,'No active Roadwatch quests. Choose an available contract.');
        addEmpty(availCol,'All available Roadwatch quests are currently active or completed.');
      }else{
        // Bounties tab: Today's Bounties
        const bWrap=document.createElement('section');
        bWrap.className='bounty-list quest-bounties-panel';
        bWrap.innerHTML='<h3>Today’s Bounties</h3><small>Rotating daily goals — earn extra gold &amp; dragon shards</small>';
        for(const bItem of bounties){
          const row=document.createElement('div');row.className='bounty-row'+(bItem.claimed?' claimed':'');
          row.innerHTML=`<span><b></b><small></small><progress max="${bItem.goal}" value="${bItem.value}"></progress></span>`;
          row.querySelector('b').textContent=bItem.title;
          row.querySelector('small').textContent=`${bItem.value}/${bItem.goal} · ${bItem.coins}g + ${bItem.shards} shard${bItem.shards>1?'s':''}`;
          if(bItem.ready){
            const cb=document.createElement('button');cb.type='button';cb.className='done';cb.textContent='Claim';
            cb.onclick=()=>{
              const res=DailyRewards.claimBounty(bItem.id,h);
              if(!res.ok){cb.textContent=res.error;return;}
              if(!online)actions.refresh?.();
              quests('bounties',false);
            };
            row.append(cb);
          }else if(bItem.claimed){
            const done=document.createElement('em');done.textContent='Done';row.append(done);
          }
          bWrap.append(row);
        }
        list.append(bWrap);
      }
      if(questColumns){
        const [details,available]=questColumns;
        const questKey=card=>card.dataset.capitalQuest||
          (card.querySelector('strong').textContent==='Daily Dungeon'?'daily':
           card.querySelector('strong').textContent.startsWith('Keep the road clear')?'road':'shield');
        const catalog=QuestBook.catalog(h,mapId);
        const cards=[...details.querySelectorAll('details'),...available.querySelectorAll('details')]
          .filter(card=>catalog.some(q=>q.id===questKey(card)));
        details.parentElement.querySelector('h3').textContent='Quest Details';
        details.parentElement.querySelector('small').textContent='Selected quest';
        available.parentElement.querySelector('h3').textContent=tab==='daily'?'Daily Dungeon Quests':'Roadwatch Quests';
        details.replaceChildren();
        available.replaceChildren();
        function select(card,button){
          for(const b of available.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===button));
          details.replaceChildren();
          const title=document.createElement('h4');title.textContent=card.querySelector('strong').textContent;
          const status=document.createElement('small');status.textContent=card.querySelector('summary small').textContent;
          const desc=card.querySelector('p');
          const rewards=document.createElement('section');rewards.className='quest-rewards';
          const name=title.textContent;
          const job=capitalJobs.find(j=>j.id===card.dataset.capitalQuest);
          const key=questKey(card);
          const reward=QuestBook.rewardFor(key,mapId,h);
          const objective=document.createElement('h5');objective.textContent='Objectives';
          const rewardHead=document.createElement('h5');rewardHead.textContent='Rewards';
          const currency=document.createElement('p');
          currency.textContent=reward.xp+' EXP · '+reward.gold+' gold';
          rewards.append(rewardHead,currency);
          if(reward.item){
            const itemBtn=document.createElement('button');itemBtn.type='button';itemBtn.className='quest-item-reward';
            itemBtn.append(RelicArt(h,reward.item));
            const caption=document.createElement('span');caption.textContent=Equipment.name(h,reward.item);itemBtn.append(caption);
            itemBtn.onclick=()=>{
              const popup=document.createElement('dialog');popup.className='quest-item-popup';
              const content=document.createElement('div');RelicArt.detail(content,h,reward.item);
              const close=document.createElement('button');close.type='button';close.textContent='Close';
              close.onclick=()=>popup.close();popup.onclose=()=>popup.remove();
              popup.append(content,close);document.body.append(popup);popup.showModal();
            };
            rewards.append(itemBtn);
          }
          details.append(title,status,desc,objective,status.cloneNode(true),rewards);
          const offer=QuestBook.catalog(h,mapId).find(q=>q.id===key);
          if(offer?.state==='available'||offer?.state==='accepted'){
            const isAccepted=offer.state==='accepted';
            const controls=document.createElement('div');controls.className='quest-actions quest-actions-three';
            const acceptBtn=document.createElement('button');acceptBtn.type='button';
            acceptBtn.dataset.questAction='accept';
            acceptBtn.textContent=isAccepted?'Quest Accepted':'Accept Quest';
            acceptBtn.disabled=isAccepted;
            if(isAccepted) acceptBtn.classList.add('is-accepted');
            else acceptBtn.classList.add('done');
            acceptBtn.onclick=()=>{
              const error=QuestBook.accept(h,key,mapId);
              if(error){status.textContent=error;return;}
              if(!online)actions.refresh();
              quests(tab,false);
            };
            const abandonBtn=document.createElement('button');abandonBtn.type='button';
            abandonBtn.dataset.questAction='abandon';
            abandonBtn.textContent='Abandon Quest';
            abandonBtn.disabled=!isAccepted;
            if(isAccepted) abandonBtn.classList.add('is-abandon');
            abandonBtn.onclick=()=>{
              const error=QuestBook.abandon(h,key,mapId);
              if(error){status.textContent=error;return;}
              if(!online)actions.refresh();
              quests(tab,false);
            };
            const denyBtn=document.createElement('button');denyBtn.type='button';
            denyBtn.dataset.questAction='deny';
            denyBtn.textContent='Deny Quest';
            denyBtn.disabled=isAccepted;
            denyBtn.onclick=()=>{
              const error=QuestBook.decline(h,key,mapId);
              if(error){status.textContent=error;return;}
              if(!online)actions.refresh();
              quests(tab,false);
            };
            controls.append(acceptBtn,abandonBtn,denyBtn);
            details.append(controls);
          }else{
            const action=card.querySelector('button');
            if(action)details.append(action);
          }
        }
        for(const card of cards){
          const key=questKey(card);
          const offer=catalog.find(q=>q.id===key);
          const accepted=offer?.state==='accepted'||offer?.state==='turn-in';
          const b=document.createElement('button');b.type='button';
          b.className='quest-list-choice'+(accepted?' is-accepted':'');
          const titleSpan=document.createElement('span');
          titleSpan.className='quest-choice-title';
          titleSpan.textContent=card.querySelector('strong').textContent;
          b.append(titleSpan);
          if(accepted){
            const tick=document.createElement('span');
            tick.className='quest-accepted-tick';
            tick.setAttribute('aria-label','Accepted');
            tick.textContent='✓';
            b.append(tick);
          }
          b.onclick=()=>select(card,b);
          available.append(b);
          if(available.children.length===1)select(card,b);
        }
        if(!cards.length)addEmpty(available,'No quests available.');
      }
    }
    function settings(){
      panel('Settings');
      const shell=document.createElement('section');
      shell.className='lobby-settings-shell';

      const actCard=document.createElement('div');
      actCard.className='lobby-settings-card';
      const actTitle=document.createElement('h3');
      actTitle.textContent='Game & System';
      actCard.append(actTitle);
      const actGrid=document.createElement('div');
      actGrid.className='lobby-settings-actions';
      function addAction(text,fn,cls=''){
        const b=document.createElement('button');
        b.type='button';b.textContent=text;
        if(cls)b.className=cls;
        b.onclick=fn;actGrid.append(b);return b;
      }
      if(actions.options)addAction('Game options',()=>{dialog.close();actions.options();});
      if(!online)addAction('Check for updates',()=>{
        if(window.DragonknightNative?.checkForUpdates){document.getElementById('updateStatus').textContent='Checking the latest GitHub release…';document.getElementById('checkUpdatesBtn').click();}
        else window.open('https://github.com/BadImps/dragonknight/releases/latest','_blank','noopener');
      });
      if(online)addAction('Room settings',()=>{dialog.close();actions.party();});
      if(actions.quit)addAction('Quit game',()=>{dialog.close();actions.quit();},'danger');
      actCard.append(actGrid);

      const foot=document.createElement('div');
      foot.className='inline-picker-actions lobby-settings-foot';
      const doneBtn=document.createElement('button');
      doneBtn.type='button';doneBtn.className='done';doneBtn.textContent='Done';
      doneBtn.onclick=()=>dialog.close();
      foot.append(doneBtn);

      shell.append(actCard,foot);
      body.append(shell);
    }
    function guildChanged(){
      const tile=$('btn-guild');
      let badge=tile.querySelector('.new');
      if(!badge){badge=document.createElement('span');badge.className='new';badge.textContent='1';tile.append(badge);}
      badge.hidden=!actions.guildState()?.invite;
      if(dialog.open && body.querySelector('.online-guild'))onlineGuild();
    }
    function onlineGuild(){
      panel('My Guild');
      const page=document.createElement('section');page.className='guild-page online-guild';body.append(page);
      const state=actions.guildState(),send=actions.guildAction;
      function add(tag,text){const el=document.createElement(tag);el.textContent=text;page.append(el);return el;}
      function action(label,fn){const b=add('button',label);b.onclick=fn;return b;}
      if(!state)add('p','Waiting for guild support from this host.');
      else if(state.group){
        const g=state.group;
        add('h3',g.name+' · '+g.members.length+' / 10');
        const list=add('ul','');
        g.members.forEach((name,i)=>list.append(add('li',name+(i?' · Member':' · Guild Master'))));
        if(g.leader && g.members.length<10){
          add('h3','Invite from party');
          const targets=roster.filter(p=>!p.self && state.eligible.includes(p.id));
          if(!targets.length)add('p','No eligible players in this room.');
          for(const p of targets)action('Invite '+p.name,()=>send('invite',{id:p.id}));
        }
        const leaveOnline=action('Leave Guild',()=>{
          leaveOnline.disabled=true;
          if(g.members.length===1)add('p','Leaving will disband your guild.');
          else if(g.leader)add('p',g.members[1]+' will become Guild Master.');
          action('Confirm Leave',()=>send('leave'));action('Cancel',onlineGuild);
        });
      }else if(state.invite){
        add('h3','Invitation from '+state.invite);
        action('Accept Invitation',()=>send('accept',{name:state.invite}));
        action('Decline',()=>send('decline'));
      }else{
        add('p','Create an online guild or wait for an invitation from your party.');
        const input=add('input','');input.placeholder='Guild name';input.maxLength=24;input.setAttribute('aria-label','Guild name');
        action('Create Guild',()=>send('create',{name:input.value}));
      }
      if(state?.error)add('p',state.error).setAttribute('role','status');
      button('Done',()=>dialog.close()).className='done';
    }
    function guild(){
      if(actions.guildState){actions.guildAction('refresh');return onlineGuild();}
      panel('My Guild');
      const hero=Warband.selected();
      if(!hero){line('Create a hero to join a guild.');button('My Heroes',()=>{$('btn-new').click()});return;}
      const g=GuildBook.forHero(hero.id);
      const section=document.createElement('section');section.className='guild-page';body.append(section);
      const message=document.createElement('p');message.setAttribute('role','status');section.append(message);
      function run(result){if(result){message.textContent=result;return;}guild();}
      function addButton(label,fn,parent=section){
        const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;parent.append(b);return b;
      }
      if(!g){
        message.textContent='Create a guild for your saved heroes on this device.';
        const form=document.createElement('form'),label=document.createElement('label'),input=document.createElement('input');
        label.textContent='Guild name';input.required=true;input.minLength=3;input.maxLength=24;input.placeholder='Enter guild name';
        label.append(input);form.append(label);const submit=document.createElement('button');submit.type='submit';submit.textContent='Create Guild';form.append(submit);
        form.onsubmit=e=>{e.preventDefault();run(GuildBook.create(hero.id,input.value));};section.append(form);
      }else{
        message.textContent=g.name+' · '+g.members.length+' / 10 members';
        const heading=document.createElement('h3');heading.textContent='Guild roster';section.append(heading);
        const list=document.createElement('ul');section.append(list);
        const heroes=Warband.list();
        for(const id of g.members){
          const row=document.createElement('li');row.textContent=(heroes.find(h=>h.id===id)?.name||'Unavailable hero')+(id===g.leader?' · Guild Master':' · Member');list.append(row);
        }
        if(hero.id===g.leader && g.members.length<10){
          const available=heroes.filter(h=>!GuildBook.forHero(h.id));
          if(available.length){
            const label=document.createElement('label'),select=document.createElement('select');label.textContent='Invite a saved hero';
            for(const h of available){const option=document.createElement('option');option.value=h.id;option.textContent=h.name;select.append(option);}
            label.append(select);section.append(label);addButton('Invite Hero',()=>run(GuildBook.invite(hero.id,select.value)));
          }
        }
        const leave=addButton('Leave Guild',()=>{
          leave.hidden=true;const confirm=document.createElement('div');section.append(confirm);
          const prompt=document.createElement('p');prompt.textContent='Leave this guild? Leadership passes to the next member if needed.';confirm.append(prompt);
          addButton('Confirm Leave',()=>run(GuildBook.leave(hero.id)),confirm);
          addButton('Cancel',()=>{confirm.remove();leave.hidden=false;},confirm);
        });
      }
      button('Done',()=>dialog.close()).className='done';
    }
    $('btn-guild').onclick=guild;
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
    else $('btn-new').onclick=heroes;
    $('btn-coop').onclick=online?actions.party:partyInfo;
    $('home-battlefield').onclick=()=>online?actions.map?.():openMapPicker();
    const modeBtn=$('home-mode');
    if(modeBtn) modeBtn.onclick=()=>online?(actions.mode?.()||actions.map?.()):openModePicker();
    $('btn-armory').onclick=armory;
    function skills(viewSpec,viewPage='wheel',selectedKey='ult',forcePicker=false){
      const hero=Warband.selected();
      if(!hero){
        panel('Skills & Attributes');
        line('Create or select a saved hero to spend attribute and skill points.');
        button('My Heroes',()=>{dialog.close();$('btn-new').click();}).className='done';
        return;
      }
      const activeClass=Chronicle.classes[hero.loadout]?hero.loadout:'classic';
      const specList=Chronicle.classSpecs(activeClass);
      const baseNames=Chronicle.baseClassNames||{classic:'Knight',auric:'Reaver',auricf:'Rogue',scout:'Archer',sentinel:'Mage'};
      const baseName=baseNames[activeClass]||'Knight';
      const rank=Warband.rank(hero.xp), level=rank.level;
      const free=Chronicle.budget(hero,level);
      const hasValidSpec=specList.some(s=>s.id===hero.spec);

      const syncLobby=()=>{
        if(!online)actions.refresh?.();
        else {
          const cur=Warband.selected();
          const b=cur?Chronicle.budget(cur,Warband.rank(cur.xp).level):{attributes:0,talents:0};
          const pts=b.attributes+b.talents;
          const skDot=home.querySelector('.skills-new');
          if(skDot){skDot.hidden=!(pts>0);skDot.textContent=pts>99?'99+':String(pts);}
          $('home-profile').classList.toggle('has-points',pts>0);
        }
      };

      const specCostHtml=price=>'<span class="cost-chip cost-gold">'+icon('coins')+'<b>'+(price===10000?'10,000g':'1,000g')+'</b></span>'+(price===10000?'<span class="cost-chip cost-shard">'+icon('gem')+'<b>100 shards</b></span>':'');
      const applySpecSwitch=(specId,statusEl,confirmed)=>{
        const latest=Warband.selected();
        if(!latest||latest.id!==hero.id)return;
        const price=Chronicle.specPrice(latest,specId,Warband.rank(latest.xp).level);
        if(price===null||price!==confirmed)return;
        if(price===10000&&(latest.shards||0)<100)return;
        const draft=JSON.parse(JSON.stringify(latest));
        if(price===10000)draft.shards-=100;
        if(!Chronicle.setSpec(draft,specId))return;
        const curWallet=GameProgress.read();
        const nextWallet=price?GameProgress.spend(curWallet,price):curWallet;
        if(!nextWallet||!GameProgress.save(nextWallet)){
          if(statusEl)statusEl.textContent='Could not save gold for specialization switch.';
          return;
        }
        if(!Warband.save(draft)){
          GameProgress.save(curWallet);
          if(statusEl)statusEl.textContent='Could not save specialization switch.';
          return;
        }
        syncLobby();
        skills(specId,'wheel','ult',false);
      };
      const chooseSpec=(specId,statusEl)=>{
        const latest=Warband.selected();
        if(!latest)return;
        if(latest.spec===specId)return skills(specId,'wheel','ult',false);
        const price=Chronicle.specPrice(latest,specId,Warband.rank(latest.xp).level);
        if(price===null||GameProgress.read().coins<price||(price===10000&&(latest.shards||0)<100)){
          statusEl.textContent=price===10000?'Switching requires 10,000 gold and 100 shards.':'Unlock at level 10 for 1,000 gold.';
          return;
        }
        if(!price)return applySpecSwitch(specId,statusEl,0);
        const targetSpec=specList.find(s=>s.id===specId);
        dialog.querySelectorAll?.('.spec-confirm-overlay').forEach(n=>n.remove?.());
        const overlay=document.createElement('section');
        overlay.className='spec-confirm-overlay';
        overlay.setAttribute('role','dialog');
        overlay.setAttribute('aria-modal','true');
        overlay.setAttribute('aria-label','Confirm specialization switch');
        const card=document.createElement('div');
        card.className='spec-confirm-card';
        const heading=document.createElement('strong');
        heading.textContent=(price===10000?'Switch to ':'Unlock ')+(targetSpec?.name||specId)+'?';
        const msg=document.createElement('p');
        msg.innerHTML='Confirm the specialization '+(price===10000?'switch':'unlock')+' for '+specCostHtml(price)+'?';
        const actions=document.createElement('div');
        actions.className='spec-confirm-actions';
        const cancelBtn=document.createElement('button');
        cancelBtn.type='button';
        cancelBtn.dataset.cancelSpec=specId;
        cancelBtn.textContent='No';
        const closePopup=()=>{if(overlay.remove)overlay.remove();else if(dialog.children){const i=dialog.children.indexOf(overlay);if(i>=0)dialog.children.splice(i,1);}};cancelBtn.onclick=closePopup;
        const confirmBtn=document.createElement('button');
        confirmBtn.type='button';
        confirmBtn.className='done';
        confirmBtn.dataset.confirmSpec=specId;
        confirmBtn.textContent='Yes';
        confirmBtn.onclick=()=>{closePopup();applySpecSwitch(specId,statusEl,price);};
        actions.append(cancelBtn,confirmBtn);
        card.append(heading,msg,actions);
        overlay.append(card);
        dialog.append(overlay);
      };

      // First-time WoW-style Specialization Selection screen (big 2-card collage).
      if(forcePicker||!hasValidSpec){
        panel('Choose '+baseName+' Specialization');
        const pickerWrap=document.createElement('section');
        pickerWrap.className='skills-panel spec-picker-panel';
        const pickerStatus=document.createElement('p');
        pickerStatus.className='skills-status';pickerStatus.setAttribute('role','status');
        const sub=document.createElement('p');
        sub.className='spec-picker-sub';
        sub.textContent=hero.name+' · Level '+level+' '+baseName+' — Lv 10 · 1,000g per path.';
        const grid=document.createElement('div');
        grid.className='spec-picker';
        for(const sp of specList){
          const isCurrent=hasValidSpec&&hero.spec===sp.id;
          const card=document.createElement('button');
          card.type='button';
          card.className='spec-choice'+(isCurrent?' is-active':'');
          card.dataset.chooseSpec=sp.id;
          card.style.setProperty('--spec-color',sp.color);
          const bgImg=document.createElement('img');
          bgImg.className='spec-choice-bg';
          bgImg.src='ui/lobby-assets/specs/'+sp.id+'.webp?v=2';
          bgImg.alt='';
          bgImg.setAttribute('aria-hidden','true');
          const art=document.createElement('div');
          art.className='spec-choice-art';
          art.setAttribute('aria-hidden','true');
          const info=document.createElement('div');
          info.className='spec-choice-info';
          const title=document.createElement('h3');title.textContent=sp.name;
          const role=document.createElement('div');role.className='spec-choice-role';role.textContent=sp.role;
          const ult=document.createElement('p');ult.className='spec-choice-ult';
          ult.textContent='UP: '+sp.ultName+' — '+sp.ultDesc;
          const tal=document.createElement('span');tal.className='spec-choice-talent';
          tal.textContent=sp.talent[0]+' · '+sp.talent[1];
          const cta=document.createElement('span');cta.className='spec-choice-cta';
          cta.textContent=isCurrent?'Active':Chronicle.specPrice(hero,sp.id,level)===10000?'Switch · 10,000g + 100 shards':'Lv 10 · 1,000g';
          info.append(title,role,ult,tal,cta);
          card.append(bgImg,art,info);
          card.disabled=(!isCurrent&&Chronicle.specPrice(hero,sp.id,level)===null);
          card.onclick=()=>chooseSpec(sp.id,pickerStatus);
          grid.append(card);
        }
        pickerWrap.append(sub,pickerStatus,grid);
        body.append(pickerWrap);
        return;
      }

      const heroSpec=Chronicle.specOf(hero);
      const activeSpec=specList.find(s=>s.id===viewSpec)||heroSpec;
      const activePage=['attributes','build'].includes(viewPage)?viewPage:'wheel';
      const bonuses=Chronicle.bonuses(hero,level);
      const wallet=GameProgress.read();
      panel((hasValidSpec?activeSpec.name:baseName)+' · Talent Tree');

      const wrap=document.createElement('section');
      wrap.className='skills-panel';
      wrap.style.setProperty('--spec-color',activeSpec.color);
      const specBg=document.createElement('img');
      specBg.className='skills-spec-bg';
      specBg.src='ui/lobby-assets/specs/'+activeSpec.id+'.webp?v=2';
      specBg.alt='';specBg.setAttribute('aria-hidden','true');
      wrap.append(specBg);
      const status=document.createElement('p');
      status.className='skills-status';status.setAttribute('role','status');

      const learn=(key,keepPage=activePage,keepKey=selectedKey)=>{
        const latest=Warband.selected();
        if(!latest)return;
        const draft=JSON.parse(JSON.stringify(latest));
        if(!Chronicle.train(draft,Warband.rank(draft.xp).level,key)){
          status.textContent='No matching points available or rank is already maxed.';
          return;
        }
        if(!Warband.save(draft)){
          status.textContent='Could not save hero points.';
          return;
        }
        syncLobby();
        skills(activeSpec.id,keepPage,keepKey,false);
      };

      const makeSpecBar=()=>{
        const specBar=document.createElement('div');
        specBar.className='skills-spec-bar';
        specBar.setAttribute('role','tablist');
        specBar.setAttribute('aria-label',baseName+' specializations');
        for(const sp of specList){
          const sb=document.createElement('button');
          sb.type='button';
          const isCurrent=hasValidSpec&&sp.id===activeSpec.id;
          sb.className='spec-card'+(isCurrent?' is-active':'');
          sb.dataset.specTab=sp.id;
          sb.style.setProperty('--spec-color',sp.color);
          sb.setAttribute('role','tab');
          sb.setAttribute('aria-pressed',String(isCurrent));
          sb.innerHTML='<span class="spec-icon"><img class="spec-icon-img" src="ui/lobby-assets/specs/icon-'+sp.id+'.webp?v=4" alt=""></span><span class="spec-meta"><b>'+sp.name+'</b><small>'+sp.role+' · '+sp.ultName+'</small></span><em>'+(isCurrent?'Active':Chronicle.specPrice(hero,sp.id,level)===10000?'10,000g + 100 shards':'Lv 10 · 1,000g')+'</em>';
          sb.onclick=()=>{
            if(hasValidSpec&&sp.id===heroSpec.id){skills(sp.id,activePage,selectedKey,false);return;}
            chooseSpec(sp.id,inspector.querySelector('.insp-desc')||status);
          };
          specBar.append(sb);
        }
        return specBar;
      };

      // Top bar: current hero class badge + 3 zero-scroll page tabs (no other classes shown!)
      const topBar=document.createElement('div');
      topBar.className='skills-topbar';

      const switchPage=nextPage=>{
        wheelPage.hidden=nextPage!=='wheel';
        attrsPage.hidden=nextPage!=='attributes';
        buildPage.hidden=nextPage!=='build';
        for(const btn of pageTabs.querySelectorAll('button')){
          btn.setAttribute('aria-pressed',String(btn.dataset.skillsPage===nextPage));
        }
      };
      const pageTabs=document.createElement('div');
      pageTabs.className='skills-page-tabs';
      pageTabs.setAttribute('role','tablist');
      pageTabs.setAttribute('aria-label','Skill tree pages');
      for(const [pid,label,badge] of [
        ['wheel','Talent Wheel',free.talents>0?free.talents:0],
        ['build','Build & Set',0]
      ]){
        const pb=document.createElement('button');
        pb.type='button';pb.className='page-tab';
        pb.dataset.skillsPage=pid;
        pb.setAttribute('role','tab');
        pb.setAttribute('aria-pressed',String(activePage===pid));
        pb.innerHTML='<span>'+label+'</span>'+(badge>0?'<b>'+badge+'</b>':'');
        pb.onclick=()=>switchPage(pid);
        pageTabs.append(pb);
      }
      topBar.append(pageTabs);
      wrap.append(topBar);

      // Define all 10 wheel nodes (1 center + 3 inner trainable + 6 outer milestones)
      const nodeDefs=[
        {
          key:'ult',ring:'center',r:0,deg:0,
          icon:activeSpec.icon||'star',label:activeSpec.ultName,short:activeSpec.ultName,
          pill:'Lv 1',desc:activeSpec.ultDesc,
          stateCls:level>=1?'node-active':'node-locked',
          stateLabel:level>=1?'Active':'Lv 1',trainable:false
        },
        ...([
          ['class',activeSpec.talent[0],activeSpec.talent[1],activeSpec.icon||'star',-90],
          ['power',activeSpec.power[0],activeSpec.power[1],'flame',150],
          ['ward',activeSpec.ward[0],activeSpec.ward[1],'shield',30]
        ].map(([k,t,d,ic,deg])=>{
          const n=hero.talents?.[k]||0;
          const maxed=n>=5;
          const locked=k==='class'&&!hasValidSpec;
          const canTrain=!locked&&free.talents>0&&!maxed;
          return {
            key:k,talent:k,ring:'inner',r:25.5,deg:deg+30,
            icon:ic,label:locked?'Specialization':t,short:locked?'Specialization':t,
            pill:n+'/5',desc:locked?'Choose Spec at level 10 to unlock a path for 1,000 gold.':d,
            stateCls:canTrain?'node-trainable':n>0?'node-active':'node-locked',
            stateLabel:locked?'Locked':maxed?'Maxed':canTrain?'Trainable (+1)':'No skill pts',
            trainable:canTrain
          };
        })),
        ...([
          ['fullUlt','Full '+activeSpec.ultName,'Full UP','Boosted AoE power & full status effect duration.','sparkles',5,-90],
          ['lv10','Second Wind','2nd Wind','Perfect dodge restores 5% HP.','heart',10,30],
          ['lv15','Reprisal','Reprisal','Parries chill nearby attackers for 3s.','zap',15,150],
          ['lv20','Overcharge','Overcharge','Double UP (Ultimate Power) charge gained from hits.','flame',20,-30],
          ['lv25','Sanctuary','Sanctuary','Casting your UP shields you for 2s.','shield',25,90],
          ['lv30',(hasValidSpec?activeSpec.name:baseName)+' Mastery','Mastery','+15% damage and max UP scaling (8×).','crown',30,210]
        ].map(([k,t,sh,d,ic,lv,deg])=>{
          const active=level>=lv;
          return {
            key:k,ring:'outer',r:41.5,deg,lv,
            icon:ic,label:t,short:sh,
            pill:'Lv '+lv,desc:d,
            stateCls:active?'node-active':'node-locked',
            stateLabel:active?'Active':'Unlocks at Lv '+lv,
            trainable:false
          };
        }))
      ];
      let currentKey=nodeDefs.some(n=>n.key===selectedKey)?selectedKey:'ult';

      // Page 1: Exact-fit Circular Talent Wheel
      const wheelPage=document.createElement('div');
      wheelPage.className='skills-page-wheel';
      wheelPage.hidden=activePage!=='wheel';

      const stageWrap=document.createElement('div');
      stageWrap.className='wheel-stage';
      const wheel=document.createElement('div');
      wheel.className='talent-wheel';
      wheel.style.setProperty('--spec-color',activeSpec.color);

      const bg=document.createElement('div');
      bg.className='wheel-bg';
      bg.setAttribute('aria-hidden','true');

      const spokeSvgWrap=document.createElement('div');
      spokeSvgWrap.className='wheel-svg-wrap';
      const svgPt=(r,deg)=>{
        const rad=deg*Math.PI/180;
        return [+(200+r*Math.cos(rad)).toFixed(2),+(200+r*Math.sin(rad)).toFixed(2)];
      };
      const innerActive=level>=5;
      const lines=[];
      for(const node of nodeDefs.filter(n=>n.ring==='inner')){
        const [x2,y2]=svgPt(node.r*4,node.deg);
        lines.push('<line x1="200" y1="200" x2="'+x2+'" y2="'+y2+'" class="wheel-spoke'+(hero.talents?.[node.key]?' active':'')+'"/>');
        for(const child of nodeDefs.filter(n=>n.ring==='outer'&&Math.abs(n.deg-node.deg)===30)){
          const [x,y]=svgPt(child.r*4,child.deg);
          lines.push('<line x1="'+x2+'" y1="'+y2+'" x2="'+x+'" y2="'+y+'" class="wheel-spoke'+(level>=child.lv?' active':'')+'"/>');
        }
      }
      lines.push('<circle cx="200" cy="200" r="102" class="wheel-ring'+(innerActive?' active':'')+'"/>');
      lines.push('<circle cx="200" cy="200" r="166" class="wheel-ring'+(level>=30?' active':'')+'"/>');
      lines.push('<circle cx="200" cy="200" r="50" class="wheel-ring'+(level>=1?' active':'')+'"/>');
      spokeSvgWrap.innerHTML='<svg class="wheel-svg" viewBox="0 0 400 400" aria-hidden="true">'+lines.join('')+'</svg>';
      wheel.append(bg,spokeSvgWrap);

      const sidebar=document.createElement('aside');
      sidebar.className='wheel-sidebar';

      const miniHead=document.createElement('div');
      miniHead.className='skills-head wheel-head';
      const mhWho=document.createElement('div');
      const mhName=document.createElement('strong');mhName.textContent=hero.name;
      const mhSub=document.createElement('small');mhSub.textContent='Lv '+level+' · '+activeSpec.name;
      mhWho.append(mhName,mhSub);
      const mhBadges=document.createElement('div');mhBadges.className='skills-badges';
      mhBadges.innerHTML='<span>'+free.attributes+' attr</span><span>'+free.talents+' skill</span>';
      miniHead.append(mhWho,mhBadges);

      const wheelSpecBar=makeSpecBar();
      wheelSpecBar.classList.add('wheel-spec-bar');

      const nodeArtMap={
        ult:'icon-'+activeSpec.id,
        class:'icon-'+activeSpec.id,
        fullUlt:'icon-'+activeSpec.id,
        power:'icon-node-offense',
        ward:'icon-node-defense',
        lv10:'icon-node-second-wind',
        lv15:'icon-node-reprisal',
        lv20:'icon-node-overcharge',
        lv25:'icon-node-defense',
        lv30:'icon-node-mastery'
      };
      const inspector=document.createElement('div');
      inspector.className='wheel-inspector';
      const renderInspector=key=>{
        currentKey=key;
        const nd=nodeDefs.find(n=>n.key===key)||nodeDefs[0];
        for(const btn of wheel.querySelectorAll('button')){
          if(btn.dataset.wheelNode){
            const sel=btn.dataset.wheelNode===key;
            btn.classList.toggle('is-selected',sel);
            btn.setAttribute('aria-pressed',String(sel));
          }
        }
        inspector.replaceChildren();
        const inspTop=document.createElement('div');inspTop.className='insp-top';
        const inspFrame=document.createElement('span');inspFrame.className='node-frame '+nd.stateCls;
        const inspArt=nodeArtMap[nd.key];
        inspFrame.innerHTML=(inspArt?'<img class="spec-icon-img" src="ui/lobby-assets/specs/'+inspArt+'.webp?v=4" alt="">':icon(nd.icon));
        const badge=document.createElement('span');badge.className='detail-rank';badge.textContent=nd.pill;
        const inspMeta=document.createElement('div');inspMeta.className='insp-meta';
        const inspTitle=document.createElement('b');inspTitle.textContent=nd.label;
        const inspState=document.createElement('small');inspState.textContent=nd.stateLabel;
        inspMeta.append(inspTitle,inspState);
        inspTop.append(inspFrame,inspMeta,badge);
        const inspDesc=document.createElement('p');inspDesc.className='insp-desc';inspDesc.textContent=nd.desc;
        inspector.append(inspTop,inspDesc);
        if(nd.trainable){
          const tb=document.createElement('button');
          tb.type='button';tb.className='done insp-train-btn';
          tb.textContent='Spend +1 skill point';
          tb.onclick=()=>learn(nd.talent,'wheel',nd.key);
          inspector.append(tb);
        }
      };

      for(const nd of nodeDefs){
        const rad=nd.deg*Math.PI/180;
        const lx=(50+nd.r*Math.cos(rad)).toFixed(3);
        const ty=(50+nd.r*Math.sin(rad)).toFixed(3);
        const b=document.createElement('button');
        b.type='button';
        b.className='wheel-node node-'+nd.ring+' '+nd.stateCls+(nd.key===currentKey?' is-selected':'');
        b.dataset.wheelNode=nd.key;
        if(nd.talent)b.dataset.talent=nd.talent;
        b.setAttribute('aria-pressed',String(nd.key===currentKey));
        if(nd.ring==='inner')b.setAttribute('aria-disabled',String(!nd.trainable));
        b.setAttribute('aria-label',nd.label+' ('+nd.pill+'): '+nd.desc);
        b.style.left=lx+'%';
        b.style.top=ty+'%';
        const artKey=nodeArtMap[nd.key];
        const glyph=artKey?'<img class="wn-img" src="ui/lobby-assets/specs/'+artKey+'.webp?v=4" alt="">':icon(nd.icon);
        b.innerHTML='<span class="wn-circle'+(artKey?' is-painted':'')+'">'+glyph+'<span class="rank-pill">'+nd.pill+'</span></span><span class="wn-label sr-only" style="position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0">'+nd.short+'</span>';
        b.onclick=()=>{
          if(nd.trainable){
            learn(nd.talent,'wheel',nd.key);
            return;
          }
          renderInspector(nd.key);
        };
        wheel.append(b);
      }

      const wheelActions=document.createElement('div');
      wheelActions.className='wheel-actions';
      const toAttrs=document.createElement('button');
      toAttrs.type='button';toAttrs.className='wheel-page-link';
      toAttrs.textContent='Attributes';
      toAttrs.onclick=()=>switchPage('attributes');
      const openPickerBtn=document.createElement('button');
      openPickerBtn.type='button';openPickerBtn.className='wheel-spec-btn';
      openPickerBtn.textContent='Spec';
      openPickerBtn.onclick=()=>skills(activeSpec.id,'wheel',currentKey,true);
      const done1=document.createElement('button');
      done1.type='button';done1.className='done';done1.textContent='Done';
      done1.onclick=()=>dialog.close();
      wheelActions.append(toAttrs,openPickerBtn,done1);

      sidebar.append(miniHead,wheelSpecBar,inspector,wheelActions);
      renderInspector(currentKey);
      stageWrap.append(wheel);
      wheelPage.append(stageWrap,sidebar);

      // Page 2: Attributes
      const attrsPage=document.createElement('div');
      attrsPage.className='skills-page-attrs';
      attrsPage.hidden=activePage!=='attributes';

      const head2=document.createElement('div');head2.className='skills-head';
      const who2=document.createElement('div');
      const who2Name=document.createElement('strong');who2Name.textContent=hero.name;
      const who2Sub=document.createElement('small');who2Sub.textContent='Level '+level+' · '+activeSpec.name;
      who2.append(who2Name,who2Sub);
      const badges2=document.createElement('div');badges2.className='skills-badges';
      badges2.innerHTML='<span>'+free.attributes+' attr pt'+(free.attributes===1?'':'s')+'</span><span>'+free.talents+' skill pt'+(free.talents===1?'':'s')+'</span>';
      head2.append(who2,badges2);
      attrsPage.append(head2);

      const attrSec=document.createElement('div');attrSec.className='skills-section';
      attrSec.innerHTML='<h3>Attributes <span>'+free.attributes+' available · 1 per level after Lv 1</span></h3>';
      const attrTable=document.createElement('div');attrTable.className='attr-table';
      for(const [key,title,desc,cap,artFile] of [
        ['strength','Strength','+2 DMG',0,'icon-node-strength'],
        ['vitality','Vitality','+12 HP',0,'icon-node-vitality'],
        ['agility','Agility','+2% SPD',25,'icon-node-agility'],
        ['focus','Intelligence','−2% CD',25,'icon-node-intelligence']
      ]){
        const n=hero.attributes?.[key]||0;
        const maxed=cap>0&&n>=cap;
        const b=document.createElement('button');
        b.type='button';b.className='attr-cell';
        b.dataset.stat=key;
        b.disabled=!free.attributes||maxed;
        b.innerHTML='<span class="node-frame is-painted"><img class="spec-icon-img" src="ui/lobby-assets/specs/'+artFile+'.webp?v=4" alt=""><span class="rank-pill">'+(cap?n+'/'+cap:n)+'</span></span><b>'+title+'</b><small>'+desc+'</small>';
        b.onclick=()=>learn(key,'attributes',currentKey);
        attrTable.append(b);
      }
      attrSec.append(attrTable);attrsPage.append(attrSec);

      const spentAny=Object.values(hero.attributes||{}).some(n=>n>0)||Object.values(hero.talents||{}).some(n=>n>0);
      const actionsRow=document.createElement('div');actionsRow.className='skills-actions';
      const backBtn=document.createElement('button');backBtn.type='button';backBtn.textContent='← Wheel';
      backBtn.onclick=()=>switchPage('wheel');
      const retrain=document.createElement('button');retrain.type='button';
      retrain.textContent='Retrain · 250g';
      retrain.disabled=wallet.coins<250||!spentAny;
      retrain.onclick=()=>{
        const latest=Warband.selected();
        if(!latest)return;
        const next=Chronicle.commit(latest,GameProgress.read(),d=>{d.attributes={};d.talents={};if(d.specTalents)d.specTalents[activeSpec.id]={};return 250;},Warband.save,GameProgress);
        if(!next){status.textContent='Need 250 gold to retrain points.';return;}
        syncLobby();
        skills(activeSpec.id,'attributes',currentKey,false);
      };
      const done2=document.createElement('button');done2.type='button';done2.className='done';done2.textContent='Done';
      done2.onclick=()=>dialog.close();
      actionsRow.append(backBtn,retrain,done2);
      attrsPage.append(status,actionsRow);

      // Page 3: Build & Set
      const buildPage=document.createElement('div');
      buildPage.className='skills-page-build';
      buildPage.hidden=activePage!=='build';

      const head3=document.createElement('div');head3.className='skills-head';
      const who3=document.createElement('div');
      const who3Name=document.createElement('strong');who3Name.textContent=hero.name;
      const who3Sub=document.createElement('small');who3Sub.textContent='Level '+level+' · '+activeSpec.name;
      who3.append(who3Name,who3Sub);
      const badges3=document.createElement('div');badges3.className='skills-badges';
      badges3.innerHTML='<span>'+free.attributes+' attr pt'+(free.attributes===1?'':'s')+'</span><span>'+free.talents+' skill pt'+(free.talents===1?'':'s')+'</span>';
      head3.append(who3,badges3);
      buildPage.append(head3);

      const summaryGrid=document.createElement('div');
      summaryGrid.className='attrs-summary-grid';

      const ultCard=document.createElement('div');
      ultCard.className='summary-card';
      const ultHead=document.createElement('div');ultHead.className='summary-title';
      ultHead.innerHTML='<img class="spec-icon-img" src="ui/lobby-assets/specs/icon-'+activeSpec.id+'.webp?v=4" alt=""><b>'+activeSpec.name+' · '+activeSpec.ultName+'</b>';
      const ultP=document.createElement('p');ultP.textContent=activeSpec.ultDesc;
      ultCard.append(ultHead,ultP);

      const statCard=document.createElement('div');
      statCard.className='summary-card';
      const rows=[
        ['Bonus HP','+'+bonuses.hp],
        ['Bonus DMG','+'+bonuses.damage],
        ['Damage Mult',Math.round(bonuses.multiplier*100)+'%'],
        ['Defence','+'+Math.round(bonuses.defence*100)+'%'],
        ['Move Speed',Math.round(bonuses.speed*100)+'%'],
        ['Crit Bonus','+'+Math.round(bonuses.crit*100)+'%'],
        ['Cooldown',Math.round(bonuses.cooldown*100)+'%']
      ];
      if(bonuses.lifesteal>0)rows.push(['Lifesteal',Math.round(bonuses.lifesteal*100)+'%']);
      if(bonuses.burn>0)rows.push(['Burn DMG','+'+bonuses.burn+'/s']);
      statCard.innerHTML='<div class="summary-title"><img class="spec-icon-img" src="ui/lobby-assets/specs/icon-node-build-bonuses.webp?v=4" alt=""><b>Active Build Bonuses</b></div><div class="bonus-pills">'+rows.map(([k,v])=>'<span><small>'+k+'</small><b>'+v+'</b></span>').join('')+'</div>';

      const setCard=document.createElement('div');
      setCard.className='summary-card'+(bonuses.set?' is-active':'');
      setCard.innerHTML='<div class="summary-title"><img class="spec-icon-img" src="ui/lobby-assets/specs/icon-node-elemental-set.webp?v=4" alt=""><b>Elemental Set (3 pc)</b><em>'+(bonuses.set?'Active':'Inactive')+'</em></div><p>Equip 3 matching legendary items of one element for +20% damage.</p>';

      summaryGrid.append(ultCard,statCard,setCard);
      buildPage.append(summaryGrid);

      const actionsRow3=document.createElement('div');actionsRow3.className='skills-actions';
      const back3=document.createElement('button');back3.type='button';back3.textContent='← Wheel';
      back3.onclick=()=>switchPage('wheel');
      const toAttrs3=document.createElement('button');toAttrs3.type='button';toAttrs3.textContent='Attributes';
      toAttrs3.onclick=()=>switchPage('attributes');
      const done3=document.createElement('button');done3.type='button';done3.className='done';done3.textContent='Done';
      done3.onclick=()=>dialog.close();
      actionsRow3.append(back3,toAttrs3,done3);
      buildPage.append(actionsRow3);

      wrap.append(wheelPage,attrsPage,buildPage);
      body.append(wrap);
    }
    $('btn-skills').onclick=()=>skills();
    $('btn-quests').onclick=()=>quests();
    $('home-rewards').onclick=()=>currency('gold');
    $('home-gems').onclick=()=>currency('shards');
    $('btn-options').onclick=settings;
    $('home-status').onclick=online?actions.party:actions.town;
    $('home-profile').onclick=$('home-inspect').onclick=biography;
    function update(players,id,room){
      roster=players;mapId=id;
      if(actions.guildState && actions.guildState()?.invite && !$('btn-guild').querySelector('.new'))guildChanged();
      const me=players.find(p=>p.self);
      const hero=Warband.selected(),rank=Warband.rank(hero?.xp);
      const role=(hero?.spec&&window.Chronicle?.specOf?Chronicle.specOf(hero||me.loadout).name:null)||LobbyStage.classes[me.loadout]||'Knight';
      const map=GameMaps.MAPS.find(m=>m.id===id);
      $('home-portrait').src=me.avatar?.startsWith('data:image/')?me.avatar:'portraits/'+(me.avatar?.startsWith('portraits/')?me.avatar.slice(10,-5):me.loadout)+'.webp';
      $('home-name').textContent=me.name;
      $('home-level').textContent=LobbyStage.classes[me.loadout]||role||'Knight';
      $('home-rank').textContent=role+' · Level '+rank.level;
      $('home-progress').textContent=rank.xp+' / '+rank.xpNext+' XP';
      $('home-xp').style.width=rank.xp/rank.xpNext*100+'%';
      const amount=n=>n<100000?n.toLocaleString():Intl.NumberFormat('en',{notation:'compact'}).format(n);
      $('home-coins').textContent=amount(GameProgress.read().coins);
      $('home-shards').textContent=amount(hero?.shards||0);
      $('home-map').textContent=map.name;
      const modeId=(!room && hero?.mode && window.Chronicle?.modes?.[hero.mode]) ? hero.mode : 'campaign';
      const modeImg=$('home-mode-icon');
      if(modeImg) modeImg.src='ui/lobby-assets/mode-icons/'+modeId+'.webp?v=1';
      $('home-mission').textContent=room?((room.mode==='hub'?'Hometown':'Arena')+' · '+room.difficulty):
        (window.Chronicle?.modes?.[modeId]?.[0]||'Campaign');
      $('home-status').textContent=room?'Room '+room.room+' · '+players.length+' / '+room.maxPlayers+' connected':'Visit Hometown  ›';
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

      const notices=questNotices(hero,id);
      const uTodayKey=window.DailyRewards?.dateKey?DailyRewards.dateKey():'';
      const chest=!!window.DailyRewards&&!(DailyRewards.streakStatus().claimedToday||(uTodayKey&&DailyRewards.isDateClaimed?.(uTodayKey)));
      const questReady=QuestBook.ready(hero,id).length+(window.DailyRewards?DailyRewards.readyCount():0);
      const questDot=$('btn-quests').querySelector('.new');
      if(questDot){
        const count=window.DailyRewards?DailyRewards.listBounties().filter(b=>b.ready).length:0;
        questDot.hidden=!(chest||questReady||notices.daily||notices.road||notices.bounties);
        questDot.textContent=count?String(count):'';
        questDot.classList.toggle('quest-count',count>0);
        questDot.setAttribute('aria-label',count+' bounties ready');
      }
      const armDot=home.querySelector('.armory-new');
      const unseen = hero?.unseenGear||0;
      if(armDot){ armDot.hidden = !(unseen>0); armDot.textContent = unseen>99 ? '99+' : String(unseen); }
      const skillBudget=hero&&window.Chronicle?Chronicle.budget(hero,rank.level):{attributes:0,talents:0};
      const totalPoints=skillBudget.attributes+skillBudget.talents;
      const hasPoints=totalPoints>0;
      const skDot=home.querySelector('.skills-new');
      if(skDot){ skDot.hidden = !hasPoints; skDot.textContent = totalPoints>99 ? '99+' : String(totalPoints); }
      $('home-profile').classList.toggle('has-points',hasPoints);
      stage.setVisible(true);
      stage.update(players,id,room || {mode:"solo"});
    }
    function openMapPicker(){
      const hero=Warband.selected();
      const prog=GameProgress.read();
      const stages=GameProgress.STAGES||[];
      let chosen=(()=>{try{return sessionStorage.getItem('dk3_campaign_map')}catch{return null}})()||hero?.map||mapId||'highland';
      if(!GameProgress.isUnlocked(prog,chosen)) chosen=hero?.map||'highland';
      panel('Choose Battlefield');
      const wrap=document.createElement('section');
      wrap.className='inline-picker-shell';
      const grid=document.createElement('div');
      grid.className='inline-picker-grid map-picker-grid';
      const status=document.createElement('p');
      status.className='skills-status';status.setAttribute('role','status');
      const maps=GameMaps?.MAPS||[];
      const buttons=[];
      const refreshSel=()=>{
        for(const {btn,id} of buttons) btn.setAttribute('aria-pressed',String(id===chosen));
      };
      for(const m of maps){
        const open=GameProgress.isUnlocked(prog,m.id);
        const st=stages.find(x=>x.id===m.id);
        const b=document.createElement('button');
        b.type='button';
        b.className='mode-tile inline-map-tile'+(open?'':' is-locked');
        b.dataset.mapChoice=m.id;
        b.disabled=!open;
        const req=!open&&st?'Requires <span class="map-gold-cost">'+icon('coins')+st.coins.toLocaleString()+'</span>':'Unlocked';
        b.innerHTML='<span class="mode-icon"><img src="ui/lobby-assets/menu-icons/campaign.webp?v=1" alt="" draggable="false"></span><span class="mode-meta"><strong>'+m.name+'</strong><small>'+(open?'Ready · 10-wave arena':req)+'</small></span>';
        b.onclick=()=>{chosen=m.id;refreshSel();status.textContent='';};
        buttons.push({btn:b,id:m.id});
        grid.append(b);
      }
      refreshSel();
      const foot=document.createElement('div');
      foot.className='inline-picker-actions';
      const backBtn=document.createElement('button');
      backBtn.type='button';backBtn.textContent='Back';
      backBtn.onclick=()=>dialog.close();
      const acceptBtn=document.createElement('button');
      acceptBtn.type='button';acceptBtn.className='done';acceptBtn.dataset.acceptMap='1';acceptBtn.textContent='Accept';
      acceptBtn.onclick=()=>{
        if(!GameProgress.isUnlocked(prog,chosen))return;
        if(hero){
          const draft=JSON.parse(JSON.stringify(hero));
          draft.map=chosen;
          if(!Warband.save(draft)){status.textContent='Could not save battlefield.';return;}
        }
        try{sessionStorage.setItem('dk3_campaign_map',chosen);}catch{}
        dialog.close();
        if(!online)actions.refresh?.();
      };
      foot.append(backBtn,acceptBtn);
      wrap.append(grid,status,foot);
      body.append(wrap);
    }
    function openModePicker(){
      const hero=Warband.selected();
      const modes=window.Chronicle?.modes||{};
      let chosen=(hero?.mode&&Object.hasOwn(modes,hero.mode))?hero.mode:'campaign';
      panel('Choose Battle Mode');
      const wrap=document.createElement('section');
      wrap.className='inline-picker-shell';
      const grid=document.createElement('div');
      grid.className='inline-picker-grid mode-picker-grid';
      const status=document.createElement('p');
      status.className='skills-status';status.setAttribute('role','status');
      const buttons=[];
      const refreshSel=()=>{
        for(const {btn,id} of buttons) btn.setAttribute('aria-pressed',String(id===chosen));
      };
      for(const [id,[name,desc]] of Object.entries(modes)){
        const b=document.createElement('button');
        b.type='button';
        b.className='mode-tile';
        b.dataset.modeChoice=id;
        b.innerHTML='<span class="mode-icon"><img src="ui/lobby-assets/mode-icons/'+id+'.webp?v=1" alt="" draggable="false"></span><span class="mode-meta"><strong>'+name+'</strong><small>'+desc+'</small></span>';
        b.onclick=()=>{chosen=id;refreshSel();status.textContent='';};
        buttons.push({btn:b,id});
        grid.append(b);
      }
      refreshSel();
      const foot=document.createElement('div');
      foot.className='inline-picker-actions';
      const backBtn=document.createElement('button');
      backBtn.type='button';backBtn.textContent='Back';
      backBtn.onclick=()=>dialog.close();
      const acceptBtn=document.createElement('button');
      acceptBtn.type='button';acceptBtn.className='done';acceptBtn.dataset.acceptMode='1';acceptBtn.textContent='Accept';
      acceptBtn.onclick=()=>{
        if(hero){
          const draft=JSON.parse(JSON.stringify(hero));
          draft.mode=chosen;
          if(!Warband.save(draft)){status.textContent='Could not save battle mode.';return;}
        }
        dialog.close();
        if(!online)actions.refresh?.();
      };
      foot.append(backBtn,acceptBtn);
      wrap.append(grid,status,foot);
      body.append(wrap);
    }
    function createHeroModal(){
      const classes=[
        ['classic','Knight','Sword & Shield · Balanced'],
        ['auric','Reaver','Greataxe · Heavy Melee'],
        ['auricf','Rogue','Dual Knives · Swift Crit'],
        ['scout','Archer','Crossbow · Ranged & Wolves'],
        ['sentinel','Mage','Staff · Arcane & Fire']
      ];
      const names=['Alden','Lyra','Thorn','Vexra','Cael','Mira','Dorian','Kira','Soren','Nyra'];
      let chosen='classic';
      panel('Create New Hero');
      const wrap=document.createElement('section');
      wrap.className='inline-picker-shell create-hero-shell';
      const grid=document.createElement('div');
      grid.className='create-hero-classes';
      const classBtns=[];
      const refreshCls=()=>{for(const {btn,id} of classBtns)btn.setAttribute('aria-pressed',String(id===chosen));};
      for(const [id,label,role] of classes){
        const b=document.createElement('button');
        b.type='button';
        b.className='mode-tile create-class-tile';
        b.dataset.heroClass=id;
        b.innerHTML='<span class="mode-icon"><img class="class-portrait-ico" src="portraits/'+id+'.webp" alt="" draggable="false"></span><span class="mode-meta"><strong>'+label+'</strong><small>'+role+'</small></span>';
        b.onclick=()=>{chosen=id;refreshCls();};
        classBtns.push({btn:b,id});
        grid.append(b);
      }
      refreshCls();
      const nameRow=document.createElement('div');
      nameRow.className='create-hero-name-row';
      const input=document.createElement('input');
      input.type='text';input.maxLength=18;input.placeholder='Enter hero name...';
      input.setAttribute('aria-label','Hero name');
      const randBtn=document.createElement('button');
      randBtn.type='button';randBtn.textContent='Random';
      randBtn.onclick=()=>{input.value=names[Math.floor(Math.random()*names.length)];};
      nameRow.append(input,randBtn);
      const status=document.createElement('p');
      status.className='skills-status';status.setAttribute('role','status');
      const foot=document.createElement('div');
      foot.className='inline-picker-actions';
      const backBtn=document.createElement('button');
      backBtn.type='button';backBtn.textContent='Back';
      backBtn.onclick=heroes;
      const createBtn=document.createElement('button');
      createBtn.type='button';createBtn.className='done';createBtn.textContent='Create Hero';
      createBtn.onclick=()=>{
        const nm=(input.value||'').trim();
        if(!nm){status.textContent='Please enter a hero name.';return;}
        const newHero={
          id:'h_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,6),
          name:nm,loadout:chosen,xp:0,shards:0,bag:[],mode:'campaign',
          map:(()=>{try{return sessionStorage.getItem('dk3_campaign_map')}catch{return null}})()||'highland',
          look:{armor:0,skin:0,hair:0}
        };
        if(!Warband.save(newHero)){status.textContent='Could not save hero. Check device storage.';return;}
        Warband.select(newHero.id);
        dialog.close();
        if(!online)actions.refresh?.();
      };
      foot.append(backBtn,createBtn);
      wrap.append(grid,nameRow,status,foot);
      body.append(wrap);
      input.focus?.();
    }
    function customizeHeroModal(h){
      const latest=(Warband.list?.()||[]).find(x=>x.id===h.id)||h;
      const armorNames=['Original','Ruby','Sapphire','Jade','Amethyst','Gold'];
      const armorSwatches=['#8f8f96','#b8322a','#2c6eb8','#2c9660','#7d42b8','#d4a64a'];
      const portraits=[['Knight','classic'],['Reaver','auric'],['Rogue','auricf'],['Archer','scout'],['Mage','sentinel'],['Wolf','wolf'],['Dragon','dragon'],['Stag','stag'],['Phoenix','phoenix'],['Storm','storm']];
      let chosenArmor=Number(latest.look?.armor)||0;
      let chosenAvatar=latest.avatar||'portraits/'+latest.loadout+'.webp';
      panel('Customize '+(latest.name||'Hero'));
      const wrap=document.createElement('section');
      wrap.className='inline-picker-shell customize-hero-shell';

      const nameRow=document.createElement('div');
      nameRow.className='create-hero-name-row';
      const nameInput=document.createElement('input');
      nameInput.type='text';nameInput.maxLength=18;nameInput.value=latest.name||'';
      nameInput.placeholder='Hero name...';nameInput.setAttribute('aria-label','Hero name');
      nameRow.append(nameInput);

      const dyeLabel=document.createElement('div');
      dyeLabel.className='customize-label';dyeLabel.textContent='Armour Colour';
      const dyeRow=document.createElement('div');
      dyeRow.className='customize-swatch-row';
      const dyeBtns=[];
      const refreshDye=()=>{for(const {btn,idx} of dyeBtns)btn.setAttribute('aria-pressed',String(idx===chosenArmor));};
      armorNames.forEach((nm,idx)=>{
        const b=document.createElement('button');
        b.type='button';b.className='dye-chip';b.title=nm;
        b.innerHTML='<i style="background:'+armorSwatches[idx]+'"></i><span>'+nm+'</span>';
        b.onclick=()=>{chosenArmor=idx;refreshDye();};
        dyeBtns.push({btn:b,idx});dyeRow.append(b);
      });
      refreshDye();

      const faceLabel=document.createElement('div');
      faceLabel.className='customize-label';faceLabel.textContent='Portrait';
      const faceRow=document.createElement('div');
      faceRow.className='avatar-choices';
      const faceBtns=[];
      const refreshFace=()=>{for(const {btn,url} of faceBtns)btn.setAttribute('aria-pressed',String(chosenAvatar===url));};
      for(const [nm,src] of portraits){
        const url='portraits/'+src+'.webp';
        const b=document.createElement('button');
        b.type='button';b.title=nm;
        b.innerHTML='<img src="'+url+'" alt="'+nm+'" draggable="false">';
        b.onclick=()=>{chosenAvatar=url;refreshFace();};
        faceBtns.push({btn:b,url});faceRow.append(b);
      }
      refreshFace();

      const status=document.createElement('p');
      status.className='skills-status';status.setAttribute('role','status');
      const foot=document.createElement('div');
      foot.className='inline-picker-actions';
      const backBtn=document.createElement('button');
      backBtn.type='button';backBtn.textContent='Back';
      backBtn.onclick=heroes;
      const saveBtn=document.createElement('button');
      saveBtn.type='button';saveBtn.className='done';saveBtn.textContent='Save Changes';
      saveBtn.onclick=()=>{
        const draft=JSON.parse(JSON.stringify(latest));
        const nm=(nameInput.value||'').trim();
        if(nm) draft.name=nm;
        draft.look={...(draft.look||{}),armor:chosenArmor};
        draft.avatar=chosenAvatar;
        if(!Warband.save(draft)){status.textContent='Could not save hero customization.';return;}
        if(Warband.selected?.()?.id===draft.id) Warband.select(draft.id);
        if(!online)actions.refresh?.();
        heroes();
      };
      foot.append(backBtn,saveBtn);
      wrap.append(nameRow,dyeLabel,dyeRow,faceLabel,faceRow,status,foot);
      body.append(wrap);
    }
    function openHeroActions(h){
      dialog.querySelectorAll?.('.hero-action-overlay').forEach(n=>n.remove?.());
      const overlay=document.createElement('section');
      overlay.className='spec-confirm-overlay hero-action-overlay';
      overlay.setAttribute('role','dialog');
      overlay.setAttribute('aria-modal','true');
      overlay.setAttribute('aria-label','Hero options');
      const closeOv=()=>{if(overlay.remove)overlay.remove();else if(dialog.children){const i=dialog.children.indexOf(overlay);if(i>=0)dialog.children.splice(i,1);}};
      const card=document.createElement('div');
      card.className='spec-confirm-card hero-action-card';
      const heading=document.createElement('strong');
      heading.textContent=h.name||'Hero';
      const sub=document.createElement('p');
      sub.textContent=(LobbyStage.classes[h.loadout]||'Knight')+' · Level '+Warband.rank(h.xp).level;
      const btns=document.createElement('div');
      btns.className='hero-action-buttons';

      const custBtn=document.createElement('button');
      custBtn.type='button';custBtn.className='done';
      custBtn.dataset.heroAction='customize';
      custBtn.textContent='Customize Hero';
      custBtn.onclick=()=>{closeOv();customizeHeroModal(h);};

      const delBtn=document.createElement('button');
      delBtn.type='button';delBtn.className='danger';
      delBtn.dataset.heroAction='delete';
      delBtn.textContent='Delete Hero';
      delBtn.onclick=()=>{
        const list=Warband.list?.()||[];
        if(list.length<=1){
          sub.textContent='You must keep at least one hero.';
          return;
        }
        Warband.remove(h.id);
        const rem=Warband.list?.()||[];
        if(rem.length && Warband.selected?.()?.id===h.id) Warband.select(rem[0].id);
        else if(rem.length && !Warband.selected?.()) Warband.select(rem[0].id);
        closeOv();
        if(!online)actions.refresh?.();
        heroes();
      };

      const cancelBtn=document.createElement('button');
      cancelBtn.type='button';
      cancelBtn.dataset.heroAction='cancel';
      cancelBtn.textContent='Cancel';
      cancelBtn.onclick=closeOv;

      btns.append(custBtn,delBtn,cancelBtn);
      card.append(heading,sub,btns);
      overlay.append(card);
      overlay.addEventListener?.('click',e=>{if(e.target===overlay)closeOv();});
      dialog.append(overlay);
    }
    function heroes(){
      panel('My Heroes');
      const wrap=document.createElement('section');
      wrap.className='inline-picker-shell heroes-list-shell';
      const hint=document.createElement('small');
      hint.className='heroes-hint';
      hint.textContent='Long-press a hero to customize or delete.';
      const saved=typeof Warband!=='undefined'&&Warband.list?Warband.list():[];
      const curId=Warband.selected?.()?.id;
      const grid=document.createElement('div');
      grid.className='inline-picker-grid heroes-grid';
      if(!saved.length) line('No heroes yet. Create one to begin your journey.');
      for(const h of saved){
        const lvl=typeof Warband!=='undefined'&&Warband.rank?Warband.rank(h.xp).level:1;
        const cls=LobbyStage.classes[h.loadout]||'Knight';
        const av=h.avatar?.startsWith('data:image/')?h.avatar:'portraits/'+(h.avatar?.startsWith('portraits/')?h.avatar.slice(10,-5):h.loadout)+'.webp';
        const b=document.createElement('button');
        b.type='button';
        b.className='mode-tile hero-slot-tile';
        b.setAttribute('aria-pressed',String(h.id===curId));
        b.innerHTML='<span class="mode-icon"><img class="class-portrait-ico" src="'+av+'" alt="" draggable="false"></span><span class="mode-meta"><strong>'+(h.name||'Hero')+'</strong><small>'+cls+' · Level '+lvl+'</small></span>';
        let lpTimer=null, lpFired=false;
        const clearLp=()=>{if(lpTimer){clearTimeout(lpTimer);lpTimer=null;}};
        b.addEventListener?.('pointerdown',()=>{
          lpFired=false;clearLp();
          lpTimer=setTimeout(()=>{lpFired=true;openHeroActions(h);},480);
        });
        b.addEventListener?.('pointerup',clearLp);
        b.addEventListener?.('pointercancel',clearLp);
        b.addEventListener?.('pointerleave',clearLp);
        b.addEventListener?.('contextmenu',e=>{e.preventDefault();clearLp();lpFired=true;openHeroActions(h);});
        b.onclick=()=>{
          if(lpFired){lpFired=false;return;}
          if(!Warband.select(h.id))return line('Could not select hero.');
          try {sessionStorage.removeItem('dk3_campaign_map')}catch{}
          changed(Warband.selected()||h);
        };
        grid.append(b);
      }
      const foot=document.createElement('div');
      foot.className='inline-picker-actions';
      const doneBtn=document.createElement('button');
      doneBtn.type='button';doneBtn.textContent='Back';
      doneBtn.onclick=()=>dialog.close();
      const newBtn=document.createElement('button');
      newBtn.type='button';newBtn.className='done';newBtn.textContent='Create New Hero';
      newBtn.onclick=()=>createHeroModal();
      foot.append(doneBtn,newBtn);
      wrap.append(hint,grid,foot);
      body.append(wrap);
    }
    function partyInfo(){
      panel('Party');
      line('Play with friends in co-op. Host a room or join with a code.');
      button('Open Party Mode',()=>{ dialog.close(); if(actions.openParty) return actions.openParty(); location.assign(new URL('online.html', location.href).href); }).className='done';
      button('Done',()=>dialog.close());
    }
    let pending=null;
    function cancelEntry(){
      if(!pending)return;
      clearTimeout(pending.timer);
      pending.layout.inert=false;
      pending.cancel.remove();
      document.removeEventListener('keydown',escapeEntry);
      pending=null;
      stage.update(roster,mapId,{mode:'solo'});
    }
    function escapeEntry(e){
      if(e.key==='Escape'){e.preventDefault();cancelEntry()}
    }
    function enterPortal(town,launch){
      if(pending||online)return;
      LobbyEffects.unlock();
      const layout=home.querySelector('.lobby-layout');
      const cancel=document.createElement('button');
      cancel.className='portal-cancel';
      cancel.textContent='Cancel';
      cancel.onclick=cancelEntry;
      home.append(cancel);
      layout.inert=true;
      cancel.focus();
      document.addEventListener('keydown',escapeEntry);
      const endsAt=performance.now()+3000;
      stage.update(roster,mapId,{mode:'solo',town,countdown:{endsAt}});
      pending={layout,cancel,timer:setTimeout(()=>{
        cancelEntry();
        launch();
      },6500)};
    }
    return {guildChanged,update,enterPortal,openArmory:armory,openSkills:()=>skills(),openQuests:()=>quests(0),openHeroes:heroes,openCreateHero:createHeroModal,openMap:openMapPicker,openMode:openModePicker,openParty:partyInfo,emote:stage.emote,hide(){cancelEntry();dialog.close();stage.setVisible(false)},dispose(){dialog.close();stage.dispose()}};
  }
  return {markup,mount};
})();
