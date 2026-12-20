// Shared by the menu, solo world and co-op, which load in separate documents.
window.GamePreferences = (() => {
  function read() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem('dk3_options')); } catch {}
    return {
      difficulty: ['Easy', 'Hard'].includes(saved?.difficulty) ? saved.difficulty : 'Normal',
      sound: saved?.sound !== false,
      music: saved?.music !== false,
      damageNumbers: saved?.damageNumbers !== false,
      haptics: saved?.haptics === true,
      monitor: saved?.monitor === true,
      ownNameplate: saved?.ownNameplate !== false,
      otherNameplates: saved?.otherNameplates !== false,
    };
  }
  function save({ difficulty, sound, music, ownNameplate, otherNameplates, damageNumbers, haptics, monitor }) {
    try {
      localStorage.setItem('dk3_options', JSON.stringify({ difficulty, sound, music, ownNameplate, otherNameplates, damageNumbers, haptics, monitor }));
    } catch {}
  }
  return { read, save };
})();
