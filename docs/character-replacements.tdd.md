# Fantasy characters and animation — verification

## Scope
Replace the active modern humanoids with cohesive CC0 fantasy models; preserve
toon shading and portrait touch play; improve walk/run, melee and death playback.
Journeys derived from the user's replacement-model/animation request.

## Evidence
- RED: `node --test tests/characters.test.cjs`: 6 tests executed, all failed
  on the previous implementation. Failures covered missing walking/death mapping,
  unrelated fallback clips, non-restarting attacks, ignored playback speed,
  duplicate equipment and disabled toon skinning.
- GREEN: same command: 7 passed, 0 failed. The seventh test checks embedded
  textures, rigs and expected clips in all five downloaded GLBs.
- Syntax: `node --check 3d/game.js`: exit 0.
- Browser: executed `tests/characters.browser.js` in the loaded `/3d/` page:
  **108 assertions passed**, including all Forge loadouts and all six maps,
  joystick walking/running, one-shot restart, four enemy swing/damage cases,
  delayed single-hit player attacks and progressing death mixers.
- Additional browser smoke: rendered all three procedural dragons; created,
  updated and killed wolf and bear instances. Console: no errors.
- Portrait wrapper: `/mobile.html` loaded the updated knight at **390 × 791**
  CSS pixels. Captured actual gameplay and the model comparison.
- Model comparison: `preview/fantasy-replacements.jpg` is an actual Three.js
  render of the replacements, not concept art. Comparison scene: 49 draw calls,
  26,560 triangles; this is not a gameplay or device-performance benchmark.
- This directory is not a Git repository, so no checkpoint commits were made.

## Guarantees and test targets
| Guarantee | Test |
|---|---|
| Authored walk/run/attack/death clips are chosen | Node rig tests + browser Forge checks |
| One-shot attacks can replay, locomotion is not reset every frame | Node AnimationMixer tests |
| One weapon, authored grip, no stacked alternatives | Node hand-slot equipment test |
| Skinned surfaces and outlines deform | Node material tests + browser skinning checks |
| Enemies telegraph and complete melee attacks | Browser four-role swing/damage checks |
| Player damage occurs once during the swing | Browser delayed-hit checks |
| Death mixers progress before cleanup | Browser death checks |
| Maps remain renderable | Browser six-map checks |

## Limits
No whole-project coverage percentage is claimed: Node tests evaluate targeted
functions from the classic script, while browser tests exercise the live game.
No physical phone FPS, long-session memory stress or full-wave balance test.
Five source GLBs add about 20 MB before HTTP compression. The archer and mage
update adds two more Adventure GLBs (seven total, about 28 MB); the two skeleton
GLBs stay in the download because they remain enemy models. Some Forge variants
share a base knight with different tints/equipment; they are not six unique meshes.
Dragons, animals and world geometry were not replaced in this task.

## Self-review
Accuracy 4/5: automated and rendered evidence above; no physical-device run.
Completeness 4/5: requested humanoids and motions applied; initial asset size
still needs mobile download optimisation. Clarity 4/5: source/licence records
and test instructions included; classic-script test extraction is less clear
than importing standalone modules. Actionability 4/5: static-server play works;
HTTP serving remains required. Conciseness 4/5: changes reuse the existing game
and renderer, but original unused assets remain intentionally preserved.
Overall: 4.0/5. Highest-value follow-up: measure real-phone loading/FPS before
optimising animation payloads. User agreement with the artistic choice remains
subjective; the rendered preview makes that choice inspectable.
