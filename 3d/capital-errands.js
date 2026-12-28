'use strict';
// Quest starts live in the home journal. Residents only advance or finish
// accepted errands. Re-read the campaign before every action, including claims.
window.CapitalErrands=(()=>{
  const jobs=[
    {id:'seal',title:'The missing seal',reward:90,receiver:'mara',readyAt:3,
      description:'Follow a trail of blue wax from the Sun Gate to Merchants’ Rise. Return the lost seal to Mara.',
      steps:[
        {who:'mara',hint:'Speak to Mara at the Sun Gate',action:'Examine the wax',text:'The impression has a split crown. Pip carried the last sealed letter down from the market.'},
        {who:'pip',hint:'Find Pip at Merchants’ Rise',action:'Recover the seal',text:'Here it is, caught in the lining of my bag. Please get it back to Mara.'}
      ],thanks:'The seal fits. Now the night watch can tell a real order from a forgery.'},
    {id:'canals',title:'Water for the roses',reward:125,receiver:'iona',readyAt:4,
      description:'Walk to the centre of both bridges beside Crown Gardens to check the water levels. Report to Iona.',
      thanks:'Both gauges are steady. I can open the garden sluices before the roses wilt.'},
    {id:'remedy',title:'A remedy for the court',reward:160,receiver:'soren',readyAt:3,
      description:'Bring two herbs to Ada at High Court. Carry her medicine to Soren at the Royal Citadel.',
      steps:[
        {who:'ada',hint:'Give Ada two herbs at High Court',action:'Give 2 herbs',text:'I can brew the medicine with two herbs. Lark at Merchants’ Rise and Nell in Crown Gardens sell them.'},
        {who:'soren',hint:'Deliver the medicine to Soren at the Royal Citadel',action:'Deliver the medicine',text:'I recognise Ada’s seal. Let me sign for the delivery.'}
      ],thanks:'The infirmary has enough medicine to last the week. You have the court’s thanks.'}
  ];
  const find=id=>jobs.find(q=>q.id===id);
  const stage=(w,q)=>w.capital?.[q.id]||0;
  function catalog(w){
    return jobs.map(q=>{
      const n=stage(w,q),receiver=CapitalLife.byId.get(q.receiver);
      const state=!n?'available':n>q.readyAt?'complete':n===q.readyAt?'turn-in':'accepted';
      const value=n>=q.readyAt?2:n>=2?1:0;
      let progress='Available';
      if(state==='complete')progress='Collected';
      if(state==='turn-in')progress='Turn in to '+receiver.name+' or at home';
      if(state==='accepted')progress=q.steps?q.steps[n-1].hint:
        n===1?'Check both garden bridges':n===2?'Check the east bridge':'Check the west bridge';
      const who=state==='turn-in'?q.receiver:state==='accepted'?q.steps?.[n-1].who:null;
      return {...q,category:'Roadwatch',state,value,max:2,progress,who,
        action:state==='accepted'?q.steps?.[n-1]:null,step:n};
    });
  }
  function store(w,id,step){
    return GameProgress.save({...w,capital:{...w.capital,[id]:step}})?'':'Could not save progress. Try again.';
  }
  function accept(id){
    const w=GameProgress.read(),q=find(id);
    if(!q||stage(w,q))return 'This request is no longer available.';
    if(!GameProgress.isUnlocked(w,'stormwall'))return 'Unlock Stormwall City to accept this request.';
    return store(w,id,1);
  }
  function abandon(id){
    const w=GameProgress.read(),q=find(id);
    const n=q&&stage(w,q);
    if(!n||n>=q.readyAt)return 'Only accepted quests can be abandoned.';
    const cap={...(w.capital||{})};
    delete cap[id];
    return GameProgress.save({...w,capital:cap})?'':'Could not abandon quest.';
  }
  function advance(id,who){
    const w=GameProgress.read(),q=find(id);
    const n=q&&stage(w,q),step=q?.steps?.[n-1];
    if(!step||step.who!==who)return 'This step is no longer available.';
    if(id==='remedy'&&n===1){
      if(!(w.herbs>=2))return 'You need two herbs. Visit Nell in Crown Gardens or Lark at Merchants’ Rise.';
      w.herbs-=2;
    }
    return store(w,id,n+1);
  }
  // Progress is a two-bit mask plus one, so the two bridges can be visited
  // in either order. Landing at a travel stop does not count as a visit.
  function inspectBridge(me){
    if(!(Math.abs(me.z)<=3&&Math.abs(Math.abs(me.x)-54)<=3))return null;
    const w=GameProgress.read(),n=w.capital?.canals,bit=me.x<0?1:2;
    if(!n||n>=4||((n-1)&bit))return null;
    const next=1+((n-1)|bit);
    const error=store(w,'canals',next);
    return {error,text:error||((bit===1?'West':'East')+' gauge checked · '+
      (next===4?'Return to Iona in Crown Gardens':bit===1?'Check the east bridge':'Check the west bridge'))};
  }
  function claim(id){
    const w=GameProgress.read(),q=find(id);
    if(!q||stage(w,q)!==q.readyAt)return 'No reward available.';
    const hero=Warband.selected();
    if(!hero)return 'Select a hero to claim this reward.';
    const original=JSON.parse(JSON.stringify(hero));
    const draft=JSON.parse(JSON.stringify(hero));
    draft.xp=(draft.xp||0)+q.reward*2;
    if(!Warband.save(draft))return 'Could not save experience.';
    const error=store(GameProgress.addCoins(w,q.reward),id,q.readyAt+1);
    if(error)Warband.save(original);
    return error;
  }

  // A merchant sells herbs to the account. Equipment is delivered to the
  // visiting hero's bag and uses the same Stormwall stats as battlefield gear.
  const stock={
    herbs:[{id:'herb',label:'Buy 1 herb',cost:4},{id:'bundle',label:'Buy 5 herbs',cost:18},
      {id:'sell',label:'Sell 1 herb',cost:-3}],
    forge:[{id:'blade',slot:0,cost:420},{id:'coat',slot:1,cost:380}],
    jewels:[{id:'ring',slot:2,cost:300},{id:'amulet',slot:5,cost:320}]
  };
  const gear=offer=>Chronicle.relic('stormwall',offer.slot,2);
  function trade(hero,shop,id){
    const offer=stock[shop]?.find(o=>o.id===id);
    if(!offer)return 'Item unavailable.';
    const w=GameProgress.read(),herbs=w.herbs||0;
    if(offer.cost<0){
      if(!herbs)return 'You have no herbs to sell.';
      if(!Number.isSafeInteger(w.coins-offer.cost))return 'Your purse is full.';
      return GameProgress.save({...w,herbs:herbs-1,coins:w.coins-offer.cost})?'':'Could not save sale.';
    }
    const next=GameProgress.spend(w,offer.cost);
    if(!next)return 'Not enough gold.';
    if(shop==='herbs'){
      next.herbs=herbs+(id==='bundle'?5:1);
      if(!Number.isSafeInteger(next.herbs))return 'Your herb pouch is full.';
      return GameProgress.save(next)?'':'Could not save purchase.';
    }
    const draft=Warband.list().find(h=>h.id===hero?.id);
    if(!draft)return 'Select a saved hero before buying gear.';
    if(!Equipment.collect(draft,gear(offer)))return 'Make room in your bag first.';
    if(!GameProgress.save(next))return 'Could not save gold.';
    if(!Warband.save(draft)){
      return GameProgress.save(w)?'Could not save your gear. Your gold was returned.':'Could not restore gold. Check storage.';
    }
    hero.bag=draft.bag;
    return '';
  }
  return {jobs,find,catalog,accept,abandon,advance,inspectBridge,claim,stock,gear,trade};
})();
