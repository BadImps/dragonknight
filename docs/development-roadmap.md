# Dragonknight development roadmap

This roadmap returns to the six major improvement tracks: homepage, multiplayer, character progression, combat, world, and game quality. The numbered releases are delivery milestones within those tracks.

| Track | Focus | Status |
| --- | --- | --- |
| 1 | Homepage and navigation | Core shipped; social and convenience follow-ups planned |
| 2 | Multiplayer | Core four-player lobby and synchronization shipped; social and shared-world features planned |
| 3 | Character progression | Equipment and customization shipped; deeper progression planned |
| 4 | Combat | 2.9 enemy and boss pass shipped; advanced combat features planned |
| 5 | World | 3.0 persistent world work in progress |
| 6 | Game quality | Touch customization and automatic performance scaling shipped; graphics options, cloud recovery, and audio upgrades planned |

## Player engagement priorities

Use these phases to prioritize work across the six tracks. Each phase starts with a small playable feature that can be tested independently.

1. **First session.** Give a new hero one goal in the first battle. Make hits easier to read, reveal the first earned item, and guide the player through equipping it. Check whether a newcomer can finish without help.
2. **Reasons to return.** Award an achievement and an equippable title for the first milestone. Add a weekly Tower of Trials challenge with a visible reward and saved progress.
3. **Dragon Bond.** Let players earn an egg, hatch a companion and unlock its first ability. Expand growth through young, adult and ancient stages after testing the hatchling experience.
4. **Shared goals.** Start with a guild objective that counts each member’s contribution once. Build toward cooperative bosses and rotating world events.

### Review between phases

Compare each phase with the previous build using tutorial completion among new players, the last step reached before an early exit, and the share of new players who return the next day. Record the build, observation period, sample size and missing data. Use playtest observations when metrics are unavailable. Prioritize fixing the largest observed obstacle before expanding the next phase.

## Release sequence

| Version | Milestone | Status |
| --- | --- | --- |
| 2.6 | Live homepage and improved navigation | Complete |
| 2.7 | Multiplayer synchronization and party system | Complete in 2.7.0 |
| 2.8 | Visible equipment and character customization | Complete |
| 2.9 | Combat and boss overhaul | Complete |
| 3.0 | Persistent hometown and open-world exploration | In progress |
| 3.1 | Pets, mounts, and advanced progression | Planned |

## 1. Homepage and navigation

**Core shipped:** rebuilt homepage, live selected hero, hero inspection, map selection, quest categories, weather and time presentation, and direct routes to the main activities.

**Follow-ups:**

- Show a selected battlefield with its villagers, weather, and time in the home scene.
- Add friend presence and direct invites from the homepage.
- Surface daily rewards and quest updates clearly.
- Keep inventory, skills, and upgrades within quick reach.

## 2. Multiplayer

**Core shipped:** four-player co-op lobby, synchronized hero presence, emotes, ready effects, and start countdown.

**Follow-ups:**

- Show each player's actual armour, weapons, hairstyle, colours, level, and title in the lobby.
- Add direct friend invites and online/offline indicators.
- Recover the room when the host disconnects.
- Add co-op bosses with mechanics designed for multiple players.
- Add equipment trading and shared dungeon exploration.

## 3. Character progression

**Core shipped:** hero levels and XP, Forge and equipment flow, visible gear, and character appearance options.

**Follow-ups:**

- Add class-specific skill trees and more meaningful upgrade choices.
- Expand ultimate transformations.
- Add visible legendary armour sets.
- Add pets and mounts with clear gameplay roles.
- Add prestige, titles, and achievements after the main progression loop is established.

## 4. Combat

**Core shipped in 2.9:** larger enemy replacements and animations, elite abilities, distinct dragon projectiles, and directional boss attack tells.

**Follow-ups:**

- Add lock-on targeting and weapon-specific attack combinations.
- Add perfect dodges with brief slow motion and block counterattacks.
- Expand bosses with distinct transformation phases.
- Add elemental weaknesses and resistances.
- Improve enemy formations and coordinated attacks.
- Add cinematic finishing moves where they fit the mobile combat pace.

## 5. World

### 3.0 — Persistent hometown and open-world exploration · In progress

**Started:** locally saved safe map checkpoints, player position and facing, visited-region tracking, restoration on world entry, and a live 3D HTML preview using the actual game maps.

**Next work:**

- Establish a recognizable permanent hometown where players gather between battles.
- Give the hub visible paths to quests, Forge, Armory, and social play.
- Add enterable homes, castles, and guild spaces.
- Give named NPCs simple schedules and quests.
- Add hidden caves, treasure chambers, and landmarks worth revisiting.
- Connect exploration rewards to quests, gear, and hero progression.
- Check navigation and performance in portrait and landscape HTML previews.

**Later world features:** resource gathering, wandering world bosses, and dynamic events such as village invasions.

### 3.1 — Pets, mounts, and advanced progression · Planned

- Add pets and mounts as progression features with useful roles.
- Connect them to the persistent world and long-term rewards.

## 6. Game quality

**Already available:** customizable touch-control side, placement, size, and opacity per orientation; automatic render scaling that responds to device capability and frame rate; local campaign and hero saves; local 3.0 checkpoints.

**Remaining work:**

- Add user-selectable graphics presets and frame-rate caps alongside automatic scaling.
- Add cloud saves, conflict handling, and recovery from interrupted or corrupted saves.
- Improve sound effects and add regional music.
- Keep lower-end phones responsive through the existing adaptive renderer and further device-specific tuning.

## Recommended immediate focus

Continue 3.0 with the persistent hometown hub and landmark loop. The checkpoint system is a foundation; the next major visible step is an explorable hub that connects social play, quests, Forge, and Armory. For game quality, graphics presets and frame-rate caps are the next contained upgrade.

Keep emulator testing out of the workflow and use HTML previews for visual review unless the user changes that instruction.
