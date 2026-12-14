# Forge roster and class combat update

The request was implemented in `3d/game.js`, `3d/ui/forge.js`,
`3d/character-preview.js`, `character-select.html` and `3d/toon.js`.
This supersedes the eight-entry UI description in
`docs/forge-index-verification.md`; legacy loadouts still exist for
compatibility, but only the five named playable heroes appear in the Index.

## User journeys and evidence

| Journey | Test/evidence |
| --- | --- |
| See only the five named heroes in the Forge | `tests/forge-combat.test.cjs`; browser Forge tab lists exactly five |
| Compare real class movement, hit damage, defence, range, cadence and health | `CLASS_STATS` drives `update`, `damagePlayer`, attacks and projectiles; `tests/forge-combat.test.cjs`; browser showed Vexmourn's numeric stats |
| Inspect enemy stats without internal asset or clip names | `3d/ui/forge.js` detail rows; `tests/forge-combat.test.cjs` |
| Choose a black-clad Sylvara carrying two knives | `Toon.blackUniform` recolours the green atlas while preserving face/painted detail; both the game and selector retain `Knife` and `Knife_Offhand`; browser selection screenshot and live-game inspect confirmed both |
| Fire a moving bolt or cone of flame instead of instant melee damage | `spawnHeroProjectile` and `updateHeroProjectiles`; unit collision test checks first-target bolt and once-per-enemy cone splash; browser verified a `crossbow` projectile and a `ConeGeometry` staff projectile in live matches |

## TDD record

- RED: `node --test tests/forge-combat.test.cjs` — five new tests failed
  before implementation (missing UI stats, five-hero filter, dual knives,
  projectile logic). The first test initially needed a vm context correction;
  the other RED failures directly exercised missing behavior.
- GREEN: `node --test tests/forge-combat.test.cjs` — all six tests pass,
  including a later added swept-collision test.
- Full suite and syntax checks: run before delivery; see response for result.

## Balancing and limits

`CLASS_STATS` are design values (world units/s, hit damage, incoming damage
reduction, strike range, cooldown, level-one HP). XP still increases damage
by five per level and health by 18. Difficulty multipliers and existing
enemy tables remain intact. Cone collision is a swept expanding radius in
XZ, not a physics-engine volume. The index shows base class stats and does
not predict level-up/difficulty-adjusted values. No physical-device test
is claimed.
