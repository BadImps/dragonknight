'use strict';
// Display currency names with the same symbols used by the lobby wallet.
(()=>{
  if(!window.LobbyIcons?.coins||!window.LobbyIcons?.gem)return;
  const style=document.createElement('style');
  style.textContent='.currency-symbol{display:inline-flex;vertical-align:-.17em;width:1.08em;height:1.08em;align-items:center;justify-content:center}.currency-symbol svg{width:100%;height:100%}.currency-symbol.gold{color:#ffd16c}.currency-symbol.shards{color:#84e5e2}';
  document.head.append(style);
  function decorate(node){
    if(node.nodeType===3){
      if(!node.parentElement||node.parentElement.closest('script,style,svg,textarea,input,select,option,code,pre,.currency-symbol,.cost-chip,.map-gold-cost,[contenteditable]'))return;
      const value=node.nodeValue;
      const pattern=/\b(?:gold|(?:dragon\s+)?shards?)\b|(?<=\d)g\b/gi;
      if(!pattern.test(value))return;
      pattern.lastIndex=0;
      const fragment=document.createDocumentFragment();
      let pos=0;
      for(const match of value.matchAll(pattern)){
        fragment.append(value.slice(pos,match.index));
        const shard=/shard/i.test(match[0]),symbol=document.createElement('span');
        symbol.className='currency-symbol '+(shard?'shards':'gold');
        symbol.setAttribute('role','img');
        symbol.setAttribute('aria-label',shard?'Shards':'Gold');
        symbol.title=shard?'Shards':'Gold';
        symbol.innerHTML=LobbyIcons[shard?'gem':'coins'];
        fragment.append(symbol);
        pos=match.index+match[0].length;
      }
      fragment.append(value.slice(pos));node.replaceWith(fragment);
    }else if(node.nodeType===1&&!node.matches('script,style,svg,.currency-symbol')){
      for(const child of [...node.childNodes])decorate(child);
    }
  }
  decorate(document.body);
  new MutationObserver(records=>{
    for(const record of records){
      if(record.type==='characterData')decorate(record.target);
      else for(const node of record.addedNodes)decorate(node);
    }
  }).observe(document.body,{childList:true,subtree:true,characterData:true});
})();
