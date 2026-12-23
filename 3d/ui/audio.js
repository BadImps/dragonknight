// Menu UI ticks. Gameplay audio is handled by the original AudioSys.
let ctx = null;
function context() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  return ctx;
}
export const Audio = {
  play(kind = 'click', volume) {
    const cfg = (window.GameState && window.GameState.config) || {};
    if (cfg.sound === false) return;
    const level = typeof volume === 'number' ? volume
      : typeof cfg.soundVolume === 'number' ? cfg.soundVolume : 1;
    if (level <= 0) return;
    const ac = context();
    if (!ac) return;
    const osc = ac.createOscillator(), gain = ac.createGain();
    osc.type = kind === 'start' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(kind === 'start' ? 520 : 330, ac.currentTime);
    osc.frequency.exponentialRampToValueAtTime(kind === 'start' ? 880 : 420, ac.currentTime + 0.12);
    gain.gain.setValueAtTime(0.05 * level, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.16);
    osc.connect(gain).connect(ac.destination);
    osc.start(); osc.stop(ac.currentTime + 0.17);
  },
};
