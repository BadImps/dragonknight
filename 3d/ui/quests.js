'use strict';
window.QuestBook=(()=>{
  function ready(h,map,w=GameProgress.read()){
    const q=h?.contracts?.[map];
    return [q?.count>=8&&!q.done&&'road',h?.dailyPending?.length&&'daily',w.shieldStage===3&&'shield'].filter(Boolean);
  }
  const rewards={road:60,daily:500,shield:25};
  function claim(h,map,key){
    const w=GameProgress.read();
    if(!ready(h,map,w).includes(key))return 'No reward available.';
    const next=GameProgress.addCoins(w,rewards[key]);
    const draft=structuredClone(h);
    if(key==='shield')next.shieldStage=4;
    if(key==='road'){
      if(!Equipment.collect(draft,Chronicle.relic(map,Math.floor(Math.random()*8),2)))return 'Make room in your bag first.';
      draft.contracts[map].done=true;
    }
    if(key==='daily')draft.daily=draft.dailyPending.shift();
    if(!GameProgress.save(next))return 'Could not save gold.';
    if(key!=='shield'&&!Warband.save(draft)){GameProgress.save(w);return 'Could not save hero.'}
    if(h)Object.assign(h,draft);
    return '';
  }
  function results(state,map,host){
    document.getElementById('quest-claim')?.remove();
    const b=document.createElement('button');b.id='quest-claim';
    function update(){
      const key=ready(state.hero,map)[0];
      if(!key){b.remove();return}
      b.textContent='Turn in · '+({road:'Roadwatch',daily:'Daily Dungeon',shield:'Watch shield'})[key]+' +'+rewards[key]+' gold';
      b.onclick=()=>{
        const error=claim(state.hero,map,key);
        if(error){b.textContent=error;return}
        state.wallet=GameProgress.read();
        document.getElementById('statGold').textContent=state.wallet.coins;
        update();
      };
    }
    host.append(b);update();
  }
  return {ready,claim,results};
})();
