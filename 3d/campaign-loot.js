'use strict';
// Only solo campaign drops are at risk. A run tag survives the journal's JSON copies.
window.CampaignLoot=(()=>{
  const rates=[75,50,25,22,19,16,13,10,7,4];
  function begin(state){
    const h=state.hero;
    if(state.town||state.mode!=='campaign')return null;
    return {id:Date.now()+'-'+Math.random(),heroId:h?.id,
      start:{gold:state.gold,shards:h?.shards||0,xp:h?.xp||0},gold:0,shards:0,xp:0};
  }
  function settle(state,win,bank,saveHero,random=Math.random){
    const run=state.runLoot,h=state.hero;
    state.runLoot=null;
    if(!run||run.heroId!==h?.id||state.town||state.mode!=='campaign')return null;
    const bag=h?.bag||[];
    const drops=bag.filter(item=>item.campaignRun===run.id);
    if(win){
      for(const item of drops)delete item.campaignRun;
      return null;
    }
    const rate=rates[Math.min(rates.length,Math.max(1,state.wave))-1];
    // Cap losses at unspent earnings. Never draw below a starting balance.
    const loss=(key,total)=>Math.min(Math.round(run[key]*rate/100),Math.max(0,total-run.start[key]));
    const gold=loss('gold',state.gold),xp=loss('xp',h?.xp||0),shards=loss('shards',h?.shards||0);
    // Round the fractional drop stochastically, then sample without replacement.
    const weight=drops.length*rate;
    const items=Math.floor(weight/100)+(random()*100<weight%100?1:0);
    const removed=new Set();
    while(removed.size<items){
      const index=Math.floor(random()*drops.length);
      removed.add(drops[index]);
      drops[index]=drops.at(-1);drops.pop();
    }
    const wallet=bank.spend(state.wallet,gold);
    if(!wallet||(gold&&!bank.save(wallet)))return {failed:true};
    if(h){
      const next={...h,xp:(h.xp||0)-xp,shards:(h.shards||0)-shards,
        bag:bag.filter(i=>!removed.has(i)).map(i=>{
          if(i.campaignRun!==run.id)return i;
          const copy={...i};delete copy.campaignRun;return copy;
        }),
        unseenGear:Math.max(0,(h.unseenGear||0)-items)};
      if(!saveHero(next)){
        if(gold)bank.save(state.wallet);
        return {failed:true};
      }
      Object.assign(h,next);
    }
    state.wallet=wallet;
    return {rate,gold,xp,shards,items};
  }
  return {begin,settle};
})();
