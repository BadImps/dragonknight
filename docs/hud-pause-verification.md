# Gameplay HUD and pause menu

## Changes
- The HUD's top tiles (`#hud`, `#statsPanel`, new `#btnPause`) are now children of
  one fixed CSS grid (`#topBar`, `minmax(0,1fr) auto auto`) instead of three
  independently positioned fixed elements. `#hpWrap` is border-box and can
  shrink, so health/XP, stats and pause never collide.
- Under 940px the boss bar moves beneath the top row (previously it covered the
  attack/dash/potion buttons on narrow screens); the wave banner moves to 50%.
- New pause button (top-right, 44px target) and pause overlay:
  **Resume**, **Options** (sound effects, screen shake), **Return to Menu**.
- Pausing freezes the game clock, enemy logic, corpses and particles; rendering
  continues. Escape pauses/resumes.
- Return to Menu disposes live enemies/projectiles and reopens the integrated
  main menu. Screen-shake option is honoured by `shake()`.

## Evidence
- Browser geometry at 390×833, 320×568, 360×640 and 844×390: no overlaps among
  health, potions, stats, pause, attack, dash, potion or boss bar. The original
  390px measurement found a 24px health/stats overlap, fixed by border-box on
  the HP panel.
- `tests/hud.browser.js`: **11/11 checks passed** (pause opens, clock and enemies
  freeze, Options opens, sound and shake toggles, Done, resume, clock resumes,
  Return to Menu).
- Existing gameplay suite `tests/characters.browser.js`: **148 assertions passed**
  with no failures after the HUD changes.
- `node --test tests/*.test.cjs`: 16 passed, 0 failed.
- Pause card with **Options open** measured at 320×568, 360×640, 390×844 and
  844×390: the card stays inside the viewport at every size and does not need
  its own scrollbar. Width is capped at `min(360px, 100vw - 20px)`, height at
  `100dvh - 16px`, with safe-area padding; a `max-height:500px` rule compacts
  spacing and buttons on short landscape phones.
- Visual review of pause, Options and live HUD captures at portrait phone size.

## Limits
No physical-phone FPS or cross-browser certification is claimed. Notch/safe-area
values use `env()` but were not measured on real hardware. The pause overlay is
not a native modal dialog; focus is moved into it but is not fully trapped.
