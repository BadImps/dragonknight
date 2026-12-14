# Forge preview, menu and creature update

This record supersedes the earlier Bestiary and procedural-only dragon
descriptions in historical verification notes.

## Behavior

- The Forge renders the selected hero or enemy with the same model and equipment
  factory as the game, turning at ~0.16 radians/second (~39 seconds per turn).
  Animation stops for reduced-motion users and the preview is disposed when
  leaving the Forge.
- The Dragon Bestiary entry point, page and runtime guide were removed. Dragons
  remain listed as bosses in the Forge's Enemy tab.
- Character selector generates a one-use ticket; the mobile wrapper consumes
  it before forwarding launch parameters. The parameters are also removed from
  both visible URLs. Even a reload of the original history URL cannot start
  another match; New Game leads to settings and selection.
- The Grey Wolf, Alpha Grey Wolf, Bear, Blight Warrior, Mutant Weaver,
  Greater Mutant Weaver and all three
  dragon variants use the new files documented in
  `3d/models/fantasy/creatures/SOURCES.md`. Ash and Ice share one flying rig
  with different palettes; Inferno uses Dragon Evolved. Bear is static source art
  with game-generated breathing sway rather than a claimed gait animation.

## Checks performed

- `node --test tests/*.test.cjs`: 67/67 passed.
- `node --check 3d/game.js` and module parse for Forge/menu/main: passed.
- Browser, portrait phone frame: New Game opened settings; Select A Character
  opened the five-hero selector; Enter World entered play. Refresh of that
  cleaned URL showed the menu, not a match.
- Browser: Forge displayed heroes, Mutant Weaver, Wolf, Bear and dragon variants
  in the 3D preview without console errors. WinterFell play spawned imported
  animated wolves and bears; a wave-five Ice Dragon spawned with the
  imported rig. No physical-device or prolonged combat balance test is claimed.
