// Global, single-source-of-truth menu state (integrated into the 3D game).
export const SCREENS = Object.freeze({ MENU: 'menu', SETTINGS: 'settings', GAME: 'game', FORGE: 'forge' });

const DEFAULT_CONFIG = Object.freeze({
  difficulty: 'Normal',
  orientation: 'Landscape',
  playerName: 'Knight',
  characterClass: 'Warrior',
  mapSize: 'Medium',
  sound: true,
  music: true,
  soundVolume: 1,
  musicVolume: 0.4,
  touchSensitivity: 1.5,
});

export const GameState = {
  screen: SCREENS.MENU,
  config: { ...DEFAULT_CONFIG },
  lastMatch: null,
  matchCount: 0,
};

export function updateConfig(patch) {
  GameState.config = { ...GameState.config, ...patch };
  return GameState.config;
}

export function defaultConfig() {
  return { ...DEFAULT_CONFIG };
}

export function startMatch() {
  GameState.matchCount += 1;
  GameState.lastMatch = { ...GameState.config, startedAt: new Date().toISOString() };
  GameState.screen = SCREENS.GAME;
  return GameState.lastMatch;
}

export function resetToMenu() {
  GameState.config = defaultConfig();
  GameState.lastMatch = null;
  GameState.screen = SCREENS.MENU;
  return GameState;
}
