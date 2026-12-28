// Shared by the menu, solo world and co-op, which load in separate documents.
window.GamePreferences = (() => {
  const volume = (value, fallback = 1) => (typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback);
  const sensitivity = (value, fallback = 1.5) => (typeof value === 'number' && Number.isFinite(value) ? Math.min(2.5, Math.max(0.5, value)) : fallback);
  function read() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem('dk3_options')); } catch {}
    return {
      difficulty: ['Easy', 'Hard'].includes(saved?.difficulty) ? saved.difficulty : 'Normal',
      sound: saved?.sound !== false,
      music: saved?.music !== false,
      soundVolume: volume(saved?.soundVolume),
      musicVolume: volume(saved?.musicVolume, 0.4),
      touchSensitivity: sensitivity(saved?.touchSensitivity, 1.5),
      autoAttack: saved?.autoAttack === true,
      autoAim: saved?.autoAim === true,
      damageNumbers: saved?.damageNumbers !== false,
      haptics: saved?.haptics === true,
      monitor: saved?.monitor === true,
      ownNameplate: saved?.ownNameplate !== false,
      otherNameplates: saved?.otherNameplates !== false,
    };
  }
  function save({ difficulty, sound, music, soundVolume, musicVolume, touchSensitivity, ownNameplate, otherNameplates, autoAttack, autoAim, damageNumbers, haptics, monitor }) {
    try {
      localStorage.setItem('dk3_options', JSON.stringify({
        difficulty, sound, music,
        soundVolume: volume(soundVolume), musicVolume: volume(musicVolume),
        touchSensitivity: sensitivity(touchSensitivity, 1.5),
        ownNameplate, otherNameplates, autoAttack, autoAim, damageNumbers, haptics, monitor,
      }));
    } catch {}
  }
  function targetAngle(hero,enemies,range,aim,clear){
    let angle=null,best=Infinity;
    for(const e of enemies){
      if(e.dead || e.hp<=0)continue;
      const dx=e.x-hero.x,dz=e.z-hero.z,d=Math.hypot(dx,dz);
      if(d>range+(e.r||0) || d>=best)continue;
      const bearing=Math.atan2(dx,dz);
      if(!aim && Math.cos(bearing-hero.facing)<Math.cos(1.45))continue;
      if(clear && !clear(e,hero))continue;
      best=d;angle=bearing;
    }
    return angle;
  }
  return { read, save, volume, sensitivity, targetAngle };
})();
