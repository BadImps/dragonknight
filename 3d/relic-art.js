'use strict';
// Small, self-contained illustrations. Only the light, gems and cloth change
// with the element; the frame always communicates rarity.
window.RelicArt = (() => {
  const iconBase=document.currentScript?.src?.replace(/[^/]+$/, '') || '';
  const path=(d,fill='steel',width=2)=>`<path d="${d}" fill="${fill.startsWith('#')||fill==='currentColor'||fill==='none'?fill:`url(#relic-${fill})`}" stroke-width="${width}"/>`;
  const gold=d=>path(d,'gold');
  const dark=d=>path(d,'#282039');
  const sheen=d=>path(d,'#fff6d8',0);
  const jewel=(x,y,s=1)=>`<g transform="translate(${x} ${y}) scale(${s})">
    ${gold('M0 -15 12 -2 0 15 -12 -2Z')}${path('M0 -11 8 -2 0 11 -8 -2Z','currentColor',1)}
    ${path('M0 -10 1 0 -7 -2Z','#fff',0)}${path('M1 0 7 -2 0 10Z','#330d4988',0)}</g>`;
  const tilt=(art,angle=43)=>`<g transform="rotate(${angle} 50 50)">${art}</g>`;
  const hilt=dark('M45 52H55V98H45Z')+gold('M44 73 56 69V74L44 78ZM44 84 56 80V85L44 89ZM50 92 58 98 50 106 42 98Z');
  const sword=hilt+path('M39 59 41 8 50 -8 59 8 61 59 50 70Z')+
    sheen('M41 57 43 9 50 -5 49 49Z')+dark('M50 20 54 49 50 56 46 49Z')+
    gold('M18 44 43 54 50 48 57 54 82 44 76 58 55 65 50 73 45 65 24 58Z')+jewel(50,60,.82);
  const boot=path('M19 17H52L47 64 55 72Q74 74 71 86H13L16 61Z')+
    dark('M15 52 46 45 48 62 31 70 14 65Z')+gold('M13 12H58L54 27 20 34Z M13 81H72V89H13Z')+
    path('M18 38 46 30 44 50 23 58Z')+jewel(32,27,.62);
  const dagger=tilt(dark('M46 56H54V96H46Z')+gold('M44 76 56 72V77L44 81ZM32 52 50 47 68 52 64 60 50 64 36 60Z')+
    path('M42 54 45 14 50 0 55 14 58 54 50 63Z')+sheen('M44 52 46 15 50 3 49 47Z')+jewel(50,57,.58),40);
  const axe1h=tilt(dark('M46 12H54V96H46Z')+gold('M44 86 56 82V90L44 94ZM44 26 56 22V28L44 32Z')+
    path('M54 14 82 6Q80 28 92 48L62 56Q60 36 54 34Z')+sheen('M79 10Q78 28 88 45L68 50 74 28Z')+jewel(50,24,.72),35);
  const bow=tilt(`<path d="M56 6Q8 50 56 94" fill="none" stroke="#ffdf95" stroke-width="2.5"/>`+
    path('M56 5Q22 24 22 50T56 95L62 90Q32 72 32 50T62 10Z','gold',2)+
    dark('M21 41H33V59H21Z')+path('M18 50H84L72 41 94 50 72 59 84 50Z','steel',2)+jewel(27,50,.65),0);
  const shieldArt=dark('M18 14 50 4 82 14Q82 62 50 92Q18 62 18 14Z')+
    path('M24 19 50 11 76 19Q75 58 50 83Q25 58 24 19Z')+
    gold('M16 12 50 2 84 12Q84 64 50 95Q16 64 16 12Z M50 12V82M24 44H76','none',4)+
    jewel(50,44,1.35);
  const wandArt=tilt(dark('M46 34H54V98H46Z')+gold('M44 92 56 88V96L44 100ZM43 32 57 28 50 42Z')+
    gold('M50 -4 57 12 74 16 58 24 52 40 46 24 30 16 47 12Z')+jewel(50,18,1.05),42);
  const broadsword=tilt(dark('M43 56H57V100H43Z')+gold('M41 78 59 73V79L41 84ZM50 94 60 100 50 108 40 100Z')+
    path('M34 58 37 4 50 -10 63 4 66 58 50 72Z')+sheen('M37 56 40 6 50 -6 49 48Z')+
    dark('M50 10 56 46 50 56 44 46Z')+
    gold('M12 42 40 54 50 46 60 54 88 42 80 60 57 68 50 76 43 68 20 60Z')+jewel(50,60,.95),42);
  const illustrations={
    Sword:tilt(sword),
    Broadsword:broadsword,
    '1H Sword & Shield':`<g transform="translate(-8 6) scale(.86)">${tilt(sword,35)}</g><g transform="translate(26 12) scale(.70)">${shieldArt}</g>`,
    '1H Weapon':axe1h,
    '2H Weapon':tilt(hilt+dark('M46 8H54V75H46Z')+
      path('M45 18 15 5Q18 20 2 41L26 59Q26 40 45 39Z M55 18 85 5Q82 20 98 41L74 59Q74 40 55 39Z')+
      sheen('M16 9Q19 21 5 41L23 54 13 39ZM85 9 87 39 77 54 95 41Z')+
      gold('M50 -5 60 10 57 20 79 15 69 32 58 39 50 52 42 39 31 32 21 15 43 20 40 10Z')+jewel(50,25,1.2),35),
    'Dual 1H Weapons':`<g transform="translate(6 10) scale(.80)">${tilt(axe1h,-28)}${tilt(axe1h,28)}</g>`,
    'Dual 2H Weapons':`<g transform="translate(4 10) scale(.80)">${tilt(broadsword,-26)}${tilt(broadsword,26)}</g>`,
    Greataxe:tilt(hilt+dark('M46 8H54V75H46Z')+
      path('M45 18 15 5Q18 20 2 41L26 59Q26 40 45 39Z M55 18 85 5Q82 20 98 41L74 59Q74 40 55 39Z')+
      sheen('M16 9Q19 21 5 41L23 54 13 39ZM85 9 87 39 77 54 95 41Z')+
      gold('M50 -5 60 10 57 20 79 15 69 32 58 39 50 52 42 39 31 32 21 15 43 20 40 10Z')+jewel(50,25,1.2),35),
    Daggers:`<g transform="translate(10 12) scale(.80)">${tilt(dagger,-38)}${tilt(dagger,38)}</g>`,
    'Twin knives':`<g transform="translate(9 14) scale(.78)">${tilt(sword,-41)}${tilt(sword,41)}</g>`,
    Shortbow:`<g transform="translate(10 10) scale(.82)">${bow}</g>`,
    Longbow:bow,
    Crossbow:tilt(`<path d="M4 20 50 70 96 20" fill="none" stroke="#ffdf95" stroke-width="3"/>`+
      dark('M41 19H59L55 103H39L46 78Z')+gold('M3 11 14 30 50 37 86 30 97 11 94 37 52 54 6 37Z')+
      path('M49 67V10L39 15 51 -5 61 15 53 10V67Z')+jewel(50,49,1.05)+gold('M39 85H56V93H39Z'),38),
    Wand:wandArt,
    Shield:shieldArt,
    Staff:tilt(dark('M45 24H55V105H45Z')+gold('M43 101 57 94 50 109ZM43 67 56 60V68L43 75ZM43 45 56 38V46L43 53Z')+
      gold('M47 38Q14 13 34 -6L38 16 50 24 62 16 66 -6Q86 13 53 38Z')+jewel(50,9,1.42)+jewel(50,32,.55)),
    Armour:dark('M23 11 50 22 77 11 84 45 72 86 50 94 28 86 16 45Z')+
      path('M10 21 31 9 50 32 69 9 90 21 96 47 75 42 71 59 50 72 29 59 25 42 4 47Z')+
      gold('M26 9 50 22 74 9 63 33 50 48 37 33Z M5 33 27 24 24 36 3 46ZM95 33 73 24 76 36 97 46Z')+
      path('M27 58 50 69 73 58 70 73 50 83 30 73Z')+gold('M28 76 50 84 72 76 70 86 50 95 30 86Z')+jewel(50,45,1.2),
    Ring:tilt(`<ellipse cx="50" cy="59" rx="30" ry="34" fill="none" stroke="#472539" stroke-width="18"/>
      <ellipse cx="50" cy="59" rx="30" ry="34" fill="none" stroke="url(#relic-gold)" stroke-width="13"/>`+
      gold('M12 32 50 8 88 32 75 51 50 39 25 51Z')+jewel(50,27,1.75)+jewel(23,40,.46)+jewel(77,40,.46),31),
    Helm:path('M16 43Q16 9 50 9T84 43L79 80 53 93 50 72 47 93 21 80Z')+
      gold('M30 39 5 12 10 41 32 61ZM70 39 95 12 90 41 68 61Z')+
      dark('M19 39 50 50 81 39 70 60 55 63 50 83 45 63 30 60Z')+
      path('M24 45 44 52 41 56 29 53Z M76 45 56 52 59 56 71 53Z','currentColor',0)+
      gold('M50 3 58 24 80 31 55 46 50 65 45 46 20 31 42 24Z')+jewel(50,29,.85),
    Boots:`<g transform="translate(37 -1) scale(.78)">${boot}</g><g transform="translate(-7 12) scale(.92)">${boot}</g>`,
    Amulet:`<path d="M10 4Q17 41 50 53Q83 41 90 4" fill="none" stroke="#e6a44a" stroke-width="8" stroke-dasharray="5 2"/>`+
      gold('M50 29 63 45 89 36 78 58 67 61 50 95 33 61 22 58 11 36 37 45Z')+
      dark('M50 38 73 54 50 88 27 54Z')+jewel(50,60,1.55)+jewel(50,37,.48),
    Gloves:tilt(path('M19 50 14 16 28 12 33 38 32 6 46 5 49 34 52 5 66 7 64 36 72 14 85 20 77 61 66 76 26 76 4 44 12 36Z')+
      gold('M16 29 79 23 78 35 19 40Z')+dark('M20 43 52 34 76 41 63 73 34 72Z')+
      path('M19 67 73 67 82 95 14 95Z')+gold('M17 64 75 64 74 76 17 76Z')+jewel(49,52,1.25),24),
    Cloak:dark('M28 24Q44 -13 69 15L80 43 94 87 44 95 5 77Z')+
      path('M28 23 48 36 69 15Q71 56 91 84L54 75 32 90 8 77Q32 50 28 23Z','currentColor')+
      path('M45 36 32 88 8 77ZM55 40 68 26 85 79 69 69Z','#310d3999',0)+
      gold('M26 17 49 29 73 12 71 26 47 45 25 29Z M7 71 31 83 53 68 91 78 94 88 55 78 32 94 4 79Z')+jewel(48,34)
  };
  const sheet=document.createElementNS('http://www.w3.org/2000/svg','svg');
  sheet.setAttribute('width',0);sheet.setAttribute('height',0);sheet.style.position='absolute';
  const gradient=(id,colors)=>`<linearGradient id="relic-${id}" x2="85%" y2="65%">${colors.map((c,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const id=name=>'art-'+String(name||'Sword').replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'');
  function resolveKey(hero,item){
    if(item && item.slot>0 && Equipment.slots[item.slot]){
      const slotName=Equipment.slots[item.slot];
      if(illustrations[slotName])return slotName;
    }
    const raw=String(item?.weaponType || Equipment.kind(hero,item) || 'Sword').replace(/^(Plate|Leather|Cloth)\s+/i,'').trim();
    if(illustrations[raw])return raw;
    if(/shield/i.test(raw))return '1H Sword & Shield';
    if(/broadsword/i.test(raw))return 'Broadsword';
    if(/dual.*2h/i.test(raw))return 'Dual 2H Weapons';
    if(/dual/i.test(raw))return 'Dual 1H Weapons';
    if(/2h/i.test(raw))return '2H Weapon';
    if(/dagger|knife|knives/i.test(raw))return 'Daggers';
    if(/shortbow/i.test(raw))return 'Shortbow';
    if(/crossbow/i.test(raw))return 'Crossbow';
    if(/longbow|bow/i.test(raw))return 'Longbow';
    if(/wand/i.test(raw))return 'Wand';
    if(/staff/i.test(raw))return 'Staff';
    if(/axe/i.test(raw))return '1H Weapon';
    return 'Sword';
  }
  sheet.innerHTML=`<defs>${gradient('steel',['#233254','#90a9cf','#fffbed','#7286aa','#303154','#adbddd'])}
    ${gradient('gold',['#783411','#ffcb5e','#fff4b5','#d58a2a','#814217','#ffd979'])}
    ${Object.entries(illustrations).map(([name,art])=>`<symbol id="${id(name)}" viewBox="0 0 100 100"><g stroke="#1c1122" stroke-linejoin="round">${art}</g></symbol>`).join('')}</defs>`;
  document.body.append(sheet);
  return (hero,item)=>{
    const icon=document.createElement('span');
    icon.className='relic-art';
    icon.setAttribute('aria-hidden','true');
    icon.style.setProperty('--spark',Equipment.sparks[item.element]);
    icon.style.setProperty('--rarity',Equipment.hues[item.tier]);
    const fullName = String((item?.name || '') + ' ' + (item?.setName || '')).toLowerCase();
    if (/dawnfall/.test(fullName)) {
      icon.innerHTML = `<img src="${iconBase}ui/lobby-assets/item-icons/dawnfall-aegis.webp?v=1" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:8px;display:block">`;
      icon.classList.add(item?.tier === 5 ? 'is-mythic' : 'is-legendary');
      return icon;
    }
    icon.innerHTML=`<svg viewBox="0 0 100 100"><use href="#${id(resolveKey(hero,item))}"/></svg>`;
    if(Equipment.trophy(item)){
      icon.querySelector('svg').insertAdjacentHTML('beforeend',
        `<g stroke="#21111c" stroke-linejoin="round">${gold('M3 3 14 10 21 4 28 10 39 3 34 22 27 25 21 36 15 25 8 22Z')}
        ${dark('M9 13 18 16 17 20 12 19Z M33 13 24 16 25 20 30 19Z')}</g>`);
    }
    // Unique bespoke Legendary (tier 4) & Mythic (tier 5) crest overlays & elemental backdrops
    const tier = item?.tier ?? 0;
    if (tier >= 4) {
      const svg = icon.querySelector('svg');
      const label = String((item.setName || '') + ' ' + (item.name || '') + ' ' + (item.source || '')).toLowerCase();
      let bgOverlay = '', fgOverlay = '';
      if (/solar|dawn/.test(label)) {
        bgOverlay = `<circle cx="50" cy="50" r="44" fill="none" stroke="#ffd040" stroke-width="2.4" stroke-dasharray="6 4" opacity=".9"/>
          <path d="M50 2 55 18 50 14 45 18Z M98 50 82 55 86 50 82 45Z M50 98 45 82 50 86 55 82Z M2 50 18 45 14 50 18 55Z" fill="#ffe88a" stroke="#5a3800" stroke-width="1"/>`;
        fgOverlay = `<path d="M12 18Q18 6 30 10L24 22ZM88 18Q82 6 70 10L76 22Z" fill="#ffd040" stroke="#3a2200" stroke-width="1.4"/>`;
      } else if (/dune|sand/.test(label)) {
        bgOverlay = `<path d="M14 78Q50 98 86 78Q50 88 14 78Z" fill="#ffc24a" opacity=".7"/>
          <circle cx="50" cy="50" r="42" fill="none" stroke="#ffbe42" stroke-width="2" stroke-dasharray="10 5"/>`;
        fgOverlay = `<path d="M26 16 32 4 40 14 50 2 60 14 68 4 74 16Z" fill="#ffc24a" stroke="#4a2c00" stroke-width="1.5"/>`;
      } else if (/ashwing|inferno|ember|wyrm|ash/.test(label)) {
        bgOverlay = `<path d="M50 6Q88 18 92 54Q72 90 50 94Q28 90 8 54Q12 18 50 6Z" fill="#ff4b18" opacity=".20" stroke="#ff6a24" stroke-width="2"/>`;
        fgOverlay = `<path d="M14 26Q4 12 18 4Q14 18 28 20Z M86 26Q96 12 82 4Q86 18 72 20Z" fill="#ff5722" stroke="#1f0804" stroke-width="1.6"/>`;
      } else if (/nightfall|abyss|shadow|black|dread|void/.test(label)) {
        bgOverlay = `<polygon points="50,4 88,24 88,76 50,96 12,76 12,24" fill="#180d22" fill-opacity=".35" stroke="#dc143c" stroke-width="2.2"/>`;
        fgOverlay = `<path d="M22 16 30 4 40 14 50 1 60 14 70 4 78 16Z" fill="#261430" stroke="#ff174e" stroke-width="1.6"/>
          <path d="M40 8 50 2 60 8 50 14Z" fill="#ff174e"/>`;
      } else if (/rime|frost|ice|glacier/.test(label)) {
        bgOverlay = `<polygon points="50,4 90,50 50,96 10,50" fill="#6ce8ff" fill-opacity=".16" stroke="#8beeff" stroke-width="2"/>`;
        fgOverlay = `<path d="M50 3 54 14 65 10 58 20 50 18 42 20 35 10 46 14Z" fill="#c2f4ff" stroke="#18527a" stroke-width="1.2"/>`;
      } else if (/storm|tempest|lightning/.test(label)) {
        bgOverlay = `<circle cx="50" cy="50" r="43" fill="none" stroke="#42efff" stroke-width="2.2" stroke-dasharray="8 6"/>`;
        fgOverlay = `<path d="M16 14 26 24 20 26 30 38" fill="none" stroke="#8ef7ff" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M84 14 74 24 80 26 70 38" fill="none" stroke="#8ef7ff" stroke-width="2.4" stroke-linecap="round"/>`;
      } else if (/rune|arcane|astral/.test(label)) {
        bgOverlay = `<circle cx="50" cy="50" r="43" fill="none" stroke="#d975ff" stroke-width="2" stroke-dasharray="3 4"/>
          <circle cx="50" cy="50" r="37" fill="none" stroke="#a047ff" stroke-width="1.2" opacity=".75"/>`;
        fgOverlay = `<path d="M50 2 53 10 61 13 53 16 50 24 47 16 39 13 47 10Z" fill="#f0b8ff" stroke="#4a146b" stroke-width="1"/>`;
      } else if (tier === 5) {
        bgOverlay = `<polygon points="50,4 90,26 90,74 50,96 10,74 10,26" fill="none" stroke="#dc143c" stroke-width="2.4"/>`;
        fgOverlay = `<path d="M32 14 40 4 50 12 60 4 68 14Z" fill="#dc143c" stroke="#2a040c" stroke-width="1.4"/>`;
      } else {
        bgOverlay = `<circle cx="50" cy="50" r="43" fill="none" stroke="#ffd040" stroke-width="2.2" stroke-dasharray="7 4"/>`;
        fgOverlay = `<path d="M50 2 54 12 64 14 54 18 50 28 46 18 36 14 46 12Z" fill="#ffe680" stroke="#5a3800" stroke-width="1"/>`;
      }
      svg.insertAdjacentHTML('afterbegin', `<g class="relic-tier-bg">${bgOverlay}</g>`);
      svg.insertAdjacentHTML('beforeend', `<g class="relic-tier-fg">${fgOverlay}</g>`);
      icon.classList.add(tier === 5 ? 'is-mythic' : 'is-legendary');
    }
    return icon;
  };
})();
RelicArt.describe=(row,hero,item,action='')=>{
  row.classList.add('gear-offer');
  const text=document.createElement('span'),title=document.createElement('strong'),stats=document.createElement('small');
  title.textContent=Equipment.name(hero,item);
  title.style.color=Equipment.hues[item.tier];
  stats.textContent=Equipment.describe(item)+(action?' · '+action:'');
  text.append(title,stats);
  row.replaceChildren(RelicArt(hero,item),text);
};
RelicArt.detail=(row,hero,item)=>{
  const heading=document.createElement('div');RelicArt.describe(heading,hero,item);
  const meta=document.createElement('p');meta.className='inv-meta';
  meta.textContent=Equipment.tiers[item.tier]+' · '+Equipment.slots[item.slot];
  const stats=document.createElement('div');stats.className='inv-stats';
  for(const text of [Equipment.describe(item),...Equipment.bonusLines(item)]){
    const line=document.createElement('div');line.textContent=text;stats.append(line);
  }
  row.replaceChildren(heading,meta,stats);
};
RelicArt.shop=id=>{
  const shapes={
    timber:'<path fill="#b77749" d="M6 27 30 6l13 14-24 22Z"/><circle cx="13" cy="34" r="9" fill="#795039"/><path d="m15 26 18-15M10 34h6"/>',
    ore:'<path fill="#76b9df" d="m5 30 8-17 13-8 16 12 1 16-19 10Z"/><path d="m13 13 12 9 17-5M25 22l-1 21"/>',
    herbs:'<path fill="#579b71" d="M24 35Q4 34 5 12q19 1 19 23Zm0-8Q20 6 42 4q0 19-18 23Z"/><path d="m21 43 4-18"/>',
    hatchet:'<path stroke-width="6" d="M8 41 35 7"/><path fill="#91aacb" d="M14 6q12 8 24 8l-9 13Q18 21 5 20Z"/>',
    pick:'<path stroke-width="6" d="M8 41 35 7"/><path fill="#9caac3" d="M7 6Q39 5 43 39L27 20Z"/>',
    shield:'<path fill="#547cb2" d="M6 10 24 5l18 5q1 24-18 33Q5 34 6 10Z"/><path d="M24 7v33M8 18h32"/>',
    potion:'<path fill="#ec586a" d="M17 5h14v13a14 14 0 1 1-14 0Z"/><path d="M15 9h18M24 24v12m-6-6h12"/>',
    flask:'<path fill="#5caac9" d="M17 6h14v11l9 16q3 8-5 8H13q-8 0-5-8l9-16Z"/><path d="M15 11h18M13 29h22M24 21v6m-3-3h6"/>',
    meal:'<path fill="#bc6742" d="M5 24h38q-4 17-19 17T5 24Z"/><path d="M15 18q-5-5 0-10m10 10q-5-5 0-10m10 10q-5-5 0-10"/>',
    rest:'<path fill="#b291ee" d="M37 33A19 19 0 0 1 20 5a19 19 0 1 0 17 28Z"/><path d="M34 7v12m-6-6h12"/>',
    whetstone:'<path fill="#889bbe" d="m5 31 26-21 12 7v9L17 44 5 38Z"/><path d="m5 31 12 5 26-19M12 6v10m-5-5h10"/>',
    bracer:'<path fill="#818dac" d="m6 13 29-7 7 30-26 6Z"/><path d="m9 20 27-7M14 35l26-6M21 17l4 15"/>',
    charm:'<path d="M6 6q18 27 36 0"/><path fill="#5bcda7" d="m24 16 11 12-11 15-11-15Z"/>'
  };
  return '<svg class="shop-art" aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="#ffe1a3" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">'+shapes[id]+'</svg>';
};
