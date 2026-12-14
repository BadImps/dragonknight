# Character Forge → Forge Index verification

Request: change the Character Forge page into two sub-categories, **Hero's
Index** and **Enemy's Index**, each providing detailed information for every
character.

## What changed

- `3d/game.js`
  - `LOADOUTS` entries gained hero metadata (`heroName`, `className`, `level`,
    `zone`, `mapId`, `title`, `blurb`): Aeloria/Knight, Tharok/Reaver,
    Sylvara/Rogue, Vexmourn/Archer, Zephyrax/Mage, plus class/blurb for the
    three remaining Forge skins (Obsidian Wyrm, Dawn Paladin, Silver Crest).
  - `ENEMY_TYPES` entries gained `role`/`blurb`.
  - New `DRAGON_TYPES` table (Ash/Inferno/Ice dragon stats); `spawnDragon`
    now reads it — values identical to the former ternaries
    (620/1150/1320 HP etc.).
  - New pure `buildForgeIndex(loadouts, enemyTypes, dragonTypes, maps)`
    returning `{ heroes: 8, enemies: 9 }` with model file, weapon label, rig
    clips, stats and found-in battlefields derived from `GameMaps.MAPS`
    palettes. Exposed as `window.__dk3forge.INDEX`.
  - `window.__dk3.showForge()` now opens the Forge Index screen when the
    menu router is available (legacy `#menu` overlay remains as fallback).
- `3d/ui/forge.js` (new): Forge Index screen in the main-menu theme — tab
  bar **Hero's Index** / **Enemy's Index**, character list, detailed record
  panel (summary rows), Back to the main menu. Selecting a hero equips its
  loadout via `__dk3forge.setLoadout`, as the old Forge strip did.
- `3d/ui/state.js`: `SCREENS.FORGE`; `3d/ui/main.js`: registers the screen.
- `3d/ui/menu.css`: `.forge-card`/tabs/list/detail styles. The card is a
  definite `100dvh - 40px` border-box sheet so the detail cap resolves and
  the list can never paint over Back.
- Cache versions bumped: `game.js?v=32`, `ui/main.js?v=5`, `ui/menu.css?v=6`.
- `tests/forge-index.test.cjs` (8 tests) added.

Captures: `preview/forge-index-heroes.jpg` (Vexmourn detail),
`preview/forge-index-enemies.jpg` (Undead Sentinel detail).

## Evidence

- `node --test tests/*.test.cjs` — **31/31 pass** (23 pre-existing + 8 new:
  hero/enemy index contents, Vexmourn/Zephyrax details, no skeleton hero
  models, skeleton enemies present with `Skeleton_Minion.glb` /
  `Skeleton_Warrior.glb`, found-in palettes, dragon-stat parity with
  `spawnDragon`, tab/screen wiring).
- `node --check 3d/game.js` OK; ES-module parse OK for `forge.js`/`main.js`/
  `state.js` (`vm.SourceTextModule`).
- Browser (in-app, via `mobile.html` 390px phone frame, iframe 390×833):
  - Character Forge opens **Forge Index**; tabs read exactly "Hero's Index"
    (aria-selected) and "Enemy's Index"; 8 hero items, 9 enemy items.
  - Vexmourn → Archer, Level 60, "The Unseen Arrow", WinterFell,
    `Rogue.glb (rogue)`, Crossbow, `2H_Ranged_Shoot` / `2H_Ranged_Aiming`,
    Equipped badge, `getLoadout().id === 'scout'`.
  - Bone Scout → `Skeleton_Minion.glb`, HP 26, found in Highland Q,
    Desert Lands, Castleville. Inferno Dragon → Boss · Wave 10, HP 1150.
    Undead Sentinel → `Skeleton_Warrior.glb` (screenshot).
  - No overlap: detail bottom ≤ list top, list bottom ≤ Back top, Back and
    card inside the 833px viewport in both tabs (two earlier overlap bugs —
    content-box padding overflow and indefinite-height percentage cap —
    were found by screenshot and fixed).
  - Back returns to the main menu; **0 console errors** throughout.
  - Regression: `mobile.html?launch=1&loadout=scout&map=winterfell` still
    launches into play (screen `play`, loadout `scout`, map `winterfell`,
    enemies spawning, 0 console errors).

## Not claimed

No physical-device or cross-browser certification; verification used the
desktop in-app Chromium at the 390px phone frame.
