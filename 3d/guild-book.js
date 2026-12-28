'use strict';
// Local guilds share the saved hero roster on this device.
window.GuildBook=(()=>{
  const key='dk3_guilds_v1';
  function read(){
    try{
      const stored=JSON.parse(localStorage.getItem(key)||'[]');
      const ids=new Set(Warband.list().map(h=>h.id));
      return (Array.isArray(stored)?stored:[]).filter(g=>g&&typeof g.name==='string'&&Array.isArray(g.members))
        .map(g=>{const members=g.members.filter(id=>ids.has(id));return {...g,members,leader:members.includes(g.leader)?g.leader:members[0]};})
        .filter(g=>g.members.length);
    }catch{return [];}
  }
  function save(guilds){
    try{localStorage.setItem(key,JSON.stringify(guilds));return true;}catch{return false;}
  }
  function forHero(id){return read().find(g=>g.members.includes(id))||null;}
  function create(id,name){
    name=String(name).trim();
    if(!Warband.list().some(h=>h.id===id)||forHero(id))return 'This hero already belongs to a guild.';
    if(name.length<3||name.length>24)return 'Enter a guild name from 3 to 24 characters.';
    const guilds=read();
    if(guilds.some(g=>g.name.toLowerCase()===name.toLowerCase()))return 'That guild name is already in use.';
    return save([...guilds,{name,leader:id,members:[id]}])?'':'Could not save guild.';
  }
  function invite(leader,id){
    const guilds=read(),g=guilds.find(x=>x.leader===leader);
    if(!g||!Warband.list().some(h=>h.id===id)||forHero(id))return 'This hero cannot join.';
    if(g.members.length>=10)return 'Guild is full.';
    g.members.push(id);
    return save(guilds)?'':'Could not save guild.';
  }
  function leave(id){
    const guilds=read(),g=guilds.find(x=>x.members.includes(id));
    if(!g)return 'No guild found.';
    g.members=g.members.filter(m=>m!==id);
    if(!g.members.length)guilds.splice(guilds.indexOf(g),1);
    else if(g.leader===id)g.leader=g.members[0];
    return save(guilds)?'':'Could not save guild.';
  }
  return {read,forHero,create,invite,leave};
})();
