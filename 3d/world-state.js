'use strict';
// Local persistence for the open-world checkpoint and explored regions.
window.WorldState = (() => {
  const KEY = 'dk3_world_state_v1';
  function coordinate(value,axis,key,map) {
    const capital=key.startsWith('dk3_town_300_')&&map==='stormwall';
    const limit=capital?(axis==='x'?275:430):72;
    return Math.max(-limit,Math.min(limit,value));
  }
  function read(key = KEY) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || 'null');
      if (!value || typeof value.map !== 'string' || !Number.isFinite(value.x) || !Number.isFinite(value.z)) return null;
      return {
        map: value.map,
        x: coordinate(value.x,'x',key,value.map),
        z: coordinate(value.z,'z',key,value.map),
        facing: Number.isFinite(value.facing) ? value.facing : Math.PI,
        heroId: typeof value.heroId === 'string' ? value.heroId : '',
        visited: Array.isArray(value.visited) ? [...new Set(value.visited.filter(id => typeof id === 'string'))] : [],
        savedAt: Number.isFinite(value.savedAt) ? value.savedAt : 0,
      };
    } catch { return null; }
  }
  function save(checkpoint, key = KEY) {
    if (!checkpoint || typeof checkpoint.map !== 'string' || !Number.isFinite(checkpoint.x) || !Number.isFinite(checkpoint.z)) return false;
    const previous = read(key);
    const visited = [...new Set([...(previous?.visited || []), ...(checkpoint.visited || []), checkpoint.map])];
    const value = {
      map: checkpoint.map,
      x: coordinate(checkpoint.x,'x',key,checkpoint.map),
      z: coordinate(checkpoint.z,'z',key,checkpoint.map),
      facing: Number.isFinite(checkpoint.facing) ? checkpoint.facing : Math.PI,
      heroId: typeof checkpoint.heroId === 'string' ? checkpoint.heroId : '',
      visited,
      savedAt: Date.now(),
    };
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  }
  function restore(map, navigation, key = KEY) {
    const saved = read(key);
    if (!saved || (map && saved.map !== map)) return null;
    const position = { x: saved.x, z: saved.z };
    navigation?.place(position);
    return { ...saved, x: position.x, z: position.z };
  }
  function clear() { try { localStorage.removeItem(KEY); return true; } catch { return false; } }
  return { KEY, read, save, restore, clear };
})();
