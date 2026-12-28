'use strict';
// Each hero owns their XP, equipment and shards. Campaign wallets are keyed by hero ID.
window.Warband = (() => {
  const key = 'dk3_warband_v1';
  const selectedKey = 'dk3_selected_hero';
  const styles = ['Original', 'Sweep', 'Topknot', 'Braids', 'Crop', 'Bob', 'Ponytail', 'Curls', 'Long waves'];
  const colors = {
    hair: ['#492c27', '#221e30', '#b74925', '#e6ae52', '#ece4fe', '#6441a4', '#7d4632', '#db8a9b', '#258783', '#485e90'],
    skin: ['', '#ffdab2', '#e4a16b', '#ba744c', '#865035', '#573328'],
    armor: ['', '#ca4555', '#3572c9', '#248677', '#894cc2', '#efaf46']
  };
  function appearance(value = {}) {
    return Object.fromEntries(Object.entries({gender:['Male','Female'],style: styles, ...colors}).map(([k, choices]) =>
      [k, Number.isInteger(value?.[k]) && value[k]>=0 && value[k]<choices.length ? value[k] : 0]));
  }
  function list() {
    try {
      const slots = JSON.parse(localStorage.getItem(key));
      return slots.filter(s => s && typeof s.name === 'string' && typeof s.id === 'string'
        && ['classic','auric','auricf','scout','sentinel'].includes(s.loadout))
        .map(s => ({ ...s, look: appearance(s.look) }));
    } catch { return []; }
  }
  function write(slots) {
    try { localStorage.setItem(key, JSON.stringify(slots)); return true; }
    catch { return false; }
  }
  function save(hero) {
    return write([hero, ...list().filter(h => h.id !== hero.id)]);
  }
  function remove(id) { return write(list().filter(h => h.id !== id)); }
  function selected() {
    const heroes = list();
    try {
      const id = localStorage.getItem(selectedKey);
      const found = heroes.find(hero => hero.id === id);
      if (found) return found;
      const loadout = localStorage.getItem('dk3_loadout');
      const name = localStorage.getItem('dk3_player_name');
      return heroes.find(hero => hero.loadout === loadout && hero.name === name)
        || heroes.find(hero => hero.loadout === loadout) || heroes[0] || null;
    } catch { return heroes[0] || null; }
  }
  function select(id) {
    const hero = list().find(item => item.id === id);
    if (!hero) return false;
    try {
      localStorage.setItem(selectedKey, hero.id);
      localStorage.setItem('dk3_loadout', hero.loadout);
      localStorage.setItem('dk3_player_name', hero.name);
      return true;
    } catch { return false; }
  }
  function rank(total) {
    let level = 1, xpNext = 40, xp = Number.isSafeInteger(total) && total > 0 ? total : 0;
    while (xp >= xpNext) {
      xp -= xpNext;
      xpNext = Math.floor(xpNext * 1.35) + 15;
      level++;
    }
    return { level, xp, xpNext };
  }
  const renamePrice = hero => 10000 * (1 + (hero.renameCount || 0));
  function rename(id, value, quote) {
    const hero=list().find(h=>h.id===id);
    const name=value.replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2060-\u206f]/g,'').trim();
    if(!hero || !name || name.length>18 || name===hero.name || quote!==renamePrice(hero))return null;
    const wallet=window.GameProgress;
    const before=wallet.read(id), after=wallet.spend(before,quote);
    if(!after || !wallet.save(after,id))return null;
    const updated={...hero,name,renameCount:quote/10000};
    if(save(updated))return updated;
    wallet.save(before,id);
    return null;
  }
  return { list, save, remove, selected, select, rank, appearance, colors, styles, renamePrice, rename };
})();
