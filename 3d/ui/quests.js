'use strict';
window.QuestBook=(()=>{
  function ready(h,map,w=GameProgress.read()){
    const q=h?.contracts?.[map];
    const result=[q?.count>=8&&!q.done&&'road',h?.dailyPending?.length&&'daily',w.shieldStage===3&&'shield'].filter(Boolean);
    for(const job of window.CapitalErrands?.jobs||[]){
      if(w.capital?.[job.id]===job.readyAt)result.push(job.id);
    }
    return result;
  }
  const rewards={road:60,daily:500,shield:25};
  const rotationMs=72*60*60*1000;
  const offerKey=(key,map)=>key==='road'?'road:'+map:key;
  function available(h,key,map,now=Date.now()){
    return !(h?.questDeclines?.[offerKey(key,map)]>now);
  }
  function decline(h,key,map,now=Date.now()){
    const offer=catalog(h,map).find(q=>q.id===key);
    if(!offer||offer.state!=='available')return 'Only available quests can be declined.';
    const draft=structuredClone(h);
    (draft.questDeclines||={})[offerKey(key,map)]=now+rotationMs;
    if(!Warband.save(draft))return 'Could not save quest preferences.';
    Object.assign(h,draft);
    return '';
  }
  function accept(h,key,map){
    if(!available(h,key,map))return 'This offer is rotating.';
    if(window.CapitalErrands?.find(key))return CapitalErrands.accept(key);
    const draft=structuredClone(h),w=GameProgress.read();
    const offer=catalog(h,map,w).find(q=>q.id===key);
    if(offer?.state!=='available')return 'This quest is no longer available.';
    if(key==='road'){
      (draft.contracts||={})[map]={count:0,done:false,questItem:rewardFor(key,map,h).item};
    }else if(key==='daily'){
      draft.dailyAccepted=Chronicle.day();
      draft.mode='daily';
    }else if(key==='shield'){
      return GameProgress.save({...w,shieldStage:1})?'':'Could not save quest.';
    }else return 'Unknown quest.';
    if(!Warband.save(draft))return 'Could not save quest.';
    Object.assign(h,draft);
    return '';
  }
  function abandon(h,key,map){
    if(window.CapitalErrands?.find(key))return CapitalErrands.abandon(key);
    const draft=structuredClone(h),w=GameProgress.read();
    const offer=catalog(h,map,w).find(q=>q.id===key);
    if(!offer||offer.state!=='accepted')return 'Only accepted quests can be abandoned.';
    if(key==='road'){
      if(draft.contracts) delete draft.contracts[map];
    }else if(key==='daily'){
      delete draft.dailyAccepted;
      if(draft.dailyRun?.day===Chronicle.day()) delete draft.dailyRun;
    }else if(key==='shield'){
      return GameProgress.save({...w,shieldStage:0})?'':'Could not abandon quest.';
    }else return 'Unknown quest.';
    if(!Warband.save(draft))return 'Could not abandon quest.';
    Object.assign(h,draft);
    return '';
  }
  function rewardFor(key,map,h){
    const job=window.CapitalErrands?.find(key);
    if(job)return {xp:job.reward*2,gold:job.reward,item:null};
    if(!(key in rewards))return null;
    let seed=2166136261;
    for(const c of map)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
    seed=(seed+Math.floor(Date.now()/rotationMs))>>>0;
    const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    return {xp:({road:100,daily:250,shield:50})[key],gold:rewards[key],
      item:key==='road'?(h?.contracts?.[map]?.questItem||Equipment.roll(true,random)):null};
  }
  const catalog=(h,map,w=GameProgress.read())=>{
    const q=h?.contracts?.[map],today=Chronicle.day();
    return [
      {id:'road',category:'Roadwatch',title:'Keep the road clear',progress:q?.done?'Complete':`${Math.min(8,q?.count||0)} / 8 defeated`,value:Math.min(8,q?.count||0),max:8,state:q?.done?'complete':q?.count>=8?'turn-in':q?'accepted':'available',reward:rewards.road+' gold'},
      {id:'daily',category:'Daily Dungeon',title:'Clear the Daily Dungeon',progress:h?.daily===today?'Collected':`${Math.min(3,h?.dailyRun?.day===today?h.dailyRun.count:0)} / 3 chambers`,value:h?.daily===today?3:Math.min(3,h?.dailyRun?.day===today?h.dailyRun.count:0),max:3,state:h?.dailyPending?.length?'turn-in':h?.daily===today?'complete':(h?.dailyAccepted===today||h?.dailyRun?.day===today)?'accepted':'available',reward:rewards.daily+' gold'},
      {id:'shield',category:'Available Quests',title:'A shield for the watch',progress:['Available','Find the merchant','Find Vale','Turn in','Complete'][w.shieldStage||0],value:Math.min(2,Math.max(0,(w.shieldStage||0)-1)),max:2,state:w.shieldStage===3?'turn-in':w.shieldStage>=4?'complete':w.shieldStage?'accepted':'available',reward:rewards.shield+' gold'}
    ].concat((window.CapitalErrands?.catalog(w)||[]).map(q=>({...q,reward:q.reward+' gold'})))
      .filter(q=>q.state!=='available'||available(h,q.id,map));
  };
  function claim(h,map,key){
    if(window.CapitalErrands?.find(key))return CapitalErrands.claim(key);
    const w=GameProgress.read();
    if(!ready(h,map,w).includes(key))return 'No reward available.';
    const reward=rewardFor(key,map,h);
    const next=GameProgress.addCoins(w,reward.gold);
    const draft=structuredClone(h);
    draft.xp=(draft.xp||0)+reward.xp;
    if(key==='shield')next.shieldStage=4;
    if(key==='road'){
      if(!Equipment.collect(draft,reward.item))return 'Make room in your bag first.';
      draft.contracts[map].done=true;
    }
    if(key==='daily')draft.daily=draft.dailyPending.shift();
    if(!GameProgress.save(next))return 'Could not save gold.';
    if(!Warband.save(draft)){GameProgress.save(w);return 'Could not save hero.'}
    if(h)Object.assign(h,draft);
    return '';
  }
  function results(state,map,host){
    document.getElementById('quest-claim')?.remove();
    const b=document.createElement('button');b.id='quest-claim';
    function update(){
      const key=ready(state.hero,map)[0];
      if(!key){b.remove();return}
      const job=window.CapitalErrands?.find(key);
      b.textContent='Turn in · '+(job?.title||({road:'Roadwatch',daily:'Daily Dungeon',shield:'Watch shield'})[key])+' +'+(job?.reward||rewards[key])+' gold';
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
  return {ready,claim,results,catalog,rewardFor,accept,abandon,decline,available};
})();
