# Archer and mage heroes — verification

## Request
Remove the skeleton models from Vexmourn and Zephyrax while keeping the
skeletons as enemies. Source replacements the same way as the earlier KayKit
characters: Vexmourn becomes an archer and Zephyrax becomes a mage.

## Model mapping
| Hero | Class | Model | Weapon | Attack clip |
|---|---|---|---|---|
| Vexmourn | Archer | `Rogue.glb` | `2H_Crossbow` | `2H_Ranged_Shoot` |
| Zephyrax | Mage | `Mage.glb` | `2H_Staff` | `Spellcast_Shoot` |
| Enemies | — | `Skeleton_Minion.glb`, `Skeleton_Warrior.glb` | Knight sword donation | `RIG_HUMAN` melee |

Both Adventure models come from the creator's repository, the same source and
method as Knight, Barbarian and Rogue_Hooded:

- https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0
- `addons/kaykit_character_pack_adventures/Characters/gltf/`
- CC0; licence text remains in `3d/models/fantasy/`.

The pack has crossbows, wands and staffs but no bow, so the archer uses the
authored two-handed crossbow. The skeletons were not deleted: `MODELS.grunt`
and `MODELS.soldier` still point at the Skeleton Minion and Skeleton Warrior,
and the existing enemy roster still spawns them.

## Presentation
- The character-selection stage keeps its animated stage. For crossbow and
  staff heroes it loops a bounded section of the authored combat clip
  (`2H_Ranged_Shoot` aim window, `Spellcast_Raise` hold window) so the weapon is
  readable instead of resting at the hero's side.
- Player strikes are weapon-aware: melee keeps the slash arc, the crossbow draws
  a bolt trail, and the staff draws a spell burst. Damage range and cadence are
  unchanged.
- Roster, card dimensions, Back behaviour, menu theme and portrait frame are
  unchanged.

## Evidence
- `node --test tests/*.test.cjs`: **23 passed, 0 failed**.
  - Roster test asserts Vexmourn is Archer/`Rogue.glb`/crossbow and Zephyrax is
    Mage/`Mage.glb`/staff, and that no hero uses a skeleton model.
  - Enemy test checks both skeleton GLBs remain loaded and assigned to
    `MODELS.soldier` / `MODELS.grunt`.
  - Equipment tests select `2H_Crossbow` and `2H_Staff` and remove the unused
    variants.
  - Stage test checks the crossbow/staff showcase loops use
    `THREE.AnimationUtils.subclip`.
- `node --check 3d/game.js` and `node --check 3d/character-preview.js`: exit 0.
- Browser, character selection at phone dimensions:
  - Vexmourn: stage `Rogue.glb`, title "The Unseen Arrow", meta
    "Level 60 Archer", state `ready`; crossbow aimed in the showcase loop.
  - Zephyrax: stage `Mage.glb`, title "Keeper of the Arcane", meta
    "Level 80 Mage", state `ready`; staff raised in the showcase loop.
  - Console: no errors.
- Browser, launched matches through `mobile.html`:
  - `?launch=1&loadout=scout&map=winterfell` resolved to the `scout` loadout
    (`model: rogue`, `weapon: crossbow`, `attack: 2H_Ranged_Shoot`); loading
    overlay cleared and the HUD rendered without overlap. Its idle action
    resolved to `2H_Ranged_Aiming`, so the crossbow is held up instead of
    hanging at the legs.
  - `?launch=1&loadout=sentinel&map=castleville` resolved to the `sentinel`
    loadout (`model: mage`, `weapon: staff`, `attack: Spellcast_Shoot`);
    loading overlay cleared and the HUD rendered without overlap.
  - Console: no errors in either launch.
- Rendered evidence: `preview/archer-showcase.png` and
  `preview/mage-showcase.png` are actual selection-stage captures, not concept
  art.

## Limits
- No physical-device FPS, gesture or cross-browser certification was run.
- The showcase loops a short authored section; it is a presentation pose, not a
  new animation created for this project.
- Gameplay idle for the archer uses the pack's authored `2H_Ranged_Aiming`
  clip (crossbow held up) instead of arms-down `Idle`; the mage keeps `Idle`
  and raises the staff during `Spellcast_Shoot`.
- The two added Adventure GLBs raise the local model payload from five to seven
  files (about 28 MB uncompressed); the skeleton files remain because they are
  still enemy assets.
