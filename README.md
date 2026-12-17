# Dragonknight — Slay Armies & Dragons

A knight fights waves of monsters and two dragon bosses. Mobile-first, static
page, two editions:

## Android APK (offline)

Build from `android/` with `gradle assembleRelease` (Android SDK API 36,
JDK 17 and Gradle 8.14.3). Output:
`android/build/outputs/apk/release/dragonknight-android-release.apk`. The bundled game
and models work without a server or internet connection. The release variant
uses the Android **debug signing key** for direct installation; it is **not**
signed or configured for Play Store distribution. Campaign progress is stored
only on the device and is lost if its app data is cleared or the app is removed.

Quit / Exit closes the Android app; a browser tab cannot close itself. Select
Portrait or Landscape on New Game; the APK remembers the choice. The menu
previews a randomly chosen battlefield with a slowly orbiting camera, even if
that battlefield is not yet unlocked for play.

### Campaign

Clear **all 10 waves** of each stage to open the next map. Gold earned in any
match is kept in the campaign wallet when the match ends (win or defeat), and
the next map opens when the cumulative bank meets its threshold:

| Stage | Map | Cumulative gold required |
| --- | --- | ---: |
| 1 | Highland Q | 0 |
| 2 | Forged | 1500 |
| 3 | Desert Lands | 2350 |
| 4 | Stormwall City | 3200 |
| 5 | WinterFell | 4050 |
| 6 | Castleville | 4900 |

Replay a completed stage if more gold is needed. Choose an unlocked map on the
character-selection page; heroes are not locked to their home maps. The
**Battlefield** tile opens `3d/battlefield.html`: a card for each of the six
maps with a live 3D preview, terrain/weather/enemy details and the exact gold
and stage requirement for locked lands. Enemy
roster ranks arrive on waves 1, 2, 4 and 7; dragons spawn on waves 5 and 10.
Enemy health, damage and speed compound from wave 1 by 1% per wave on Easy,
1.5% on Normal or 5% on Hard, in addition to the difficulty's base health
and damage modifiers. Hard-mode dragons shake for 0.65s before dashing toward
your position, with a random 2–7 second interval between dashes.

Accounts, PvP and cross-device co-op are **not implemented** in the offline
APK. They need identity, session synchronization, matchmaking and a network
service; local campaign gold is not a secure multiplayer currency.

## Co-op server (prototype)

The authoritative multiplayer foundation lives in `3d/sim/coop.js` (headless
simulation shared by Node and the browser) and `server/` (WebSocket room
server):

    cd server
    npm ci
    npm start          # ws://localhost:8787/ws, GET /health

Players join an invite-code room. The default mode is the **social hub**:
a peaceful shared battlefield for up to 12 knights, with late join/leave and
chat. The host can switch to the **co-op arena**, where the server simulates
waves at 20 Hz and broadcasts snapshots at 10 Hz. Only validated input is
accepted; enemies, damage, rewards and wave state are server-owned. Tests:

    node --test tests/coop-sim.test.cjs
    node --test server/test/room.test.cjs

The online client is `3d/online.html` (opened from the main menu's
**Co-op Online** button): a lobby (server, name, invite code, map, difficulty,
ready/start) and a 3D arena that renders server snapshots with interpolation,
remote heroes, enemy models, health bars and the existing HUD language. Open it
in a browser at `http://127.0.0.1:8123/3d/online.html`.

In the Android app, open **Co-op Online → Nearby games** while the PC server
is running. With both phones and the PC on the same Wi-Fi, enter your room
code (leave it blank to create a room), then tap the PC server's name. Each
phone must select the same server. To let others join without a code, check
**List my new room on this server** before creating it. Open rooms appear under
the server name or via **Browse rooms** for a manual address.

In a running hub, tap **Co-op portal** to form or join a party of up to three.
The party leader picks the map and difficulty. Everyone taps **Ready**, then
the leader taps **Enter arena**. Changing the destination resets readiness.
Knights outside the party stay in the hub.

Stand beside a fallen teammate for two seconds to revive them in place. Without
aid they return to the center after eight seconds. Victory shows kills, damage
and revives. On connection loss, keep the game open: it automatically tries to
reclaim the same hero for 30 seconds. Leaving intentionally releases the seat.

The server announces `_dragonknight._tcp` via mDNS (UDP 5353) and listens for
game connections on TCP 8787 by default. Allow Node.js on the PC's private
network if Windows Firewall asks. Guest or isolated Wi-Fi can block discovery
or connections; **Connect by server address** remains available. To run the
server without announcing it, set `DK_LAN_DISCOVERY=0` before starting it.

For a manual connection, enter your PC's LAN address in the lobby, e.g.
`ws://192.168.86.112:8787/ws` (in an emulator, `ws://10.0.2.2:8787/ws`). The
prototype permits cleartext `ws://` for LAN play; use `wss://` for any public
server. Touch controls (joystick, attack, potion) and WASD/Space/Q on desktop
drive the same input intents. In the hub, the chat panel sends messages to
everyone in the room and the HUD shows the knight count instead of waves.

## Offline world explorer — `world/index.html`
Open the file directly in a browser for a self-contained tour of all six maps.
It includes Three.js and the world models. No installation or server is needed.

## 2D — `index.html`
GBA 3/4 top-down view, canvas-drawn shaded sprites, tile world with camera.
Single self-contained file — open it directly, works offline.

## 3D — `3d/`
### Character-selection entry
Open `http://127.0.0.1:8123/character-select.html` for character selection.
It follows the in-game menu's theme and format: the same purple radial backdrop,
centred rounded card, Georgia display title, gold eyebrow, muted copy and
red/gold button styles. It has no realms, factions or character creation/deletion.
The card contains the animated stage, the five-character roster, Enter World,
Back and the secondary Shop/AddOns/Menu/Quit links. **Back returns to the
previous page** (`history.back()`, falling back to `mobile.html` if there is no
history). The card uses the same 540px width, 20px/12px root padding, 34px/30px
(24px/20px on phones) card padding and 18px radius as the homepage; it caps its
height to the viewport so the roster scrolls instead of the page. On desktop
(`min-width:700px`) it is drawn inside the same 390×844 rounded phone frame as
`mobile.html`, so the welcome page and selection page have the same width and
scale side by side. The stage renders the same five cel-shaded hero GLBs as the
game (Knight, Barbarian, Rogue_Hooded, Rogue and Mage); the Skeleton_Minion and
Skeleton_Warrior GLBs are now enemy-only.
**Enter World launches an actual match** through `mobile.html`, carrying the
selected appearance, weapon and starting map into the game and bypassing the
old menu. Vexmourn is the Archer (Rogue model, 2H_Crossbow, 2H_Ranged_Shoot) and
Zephyrax is the Mage (Mage model, 2H_Staff, Spellcast_Shoot). The remaining three
heroes and their Forge appearances keep their existing loadouts.
The roster's sample levels are presentation labels; matches still start at
level 1 under the existing progression rules.

Serve the project over HTTP: this screen now uses local files under `3d/lib/`,
`3d/models/fantasy/`, `3d/toon.js` and `3d/character-preview.js`. It is no longer
an independent double-click/offline HTML demo. Typography now uses the menu's
system Georgia/Trebuchet stacks, so no font files are embedded.
The existing `/3d/` and `/mobile.html` routes without a launch request still
use the original menu.

### Original menu
Starts with a modular **Main Menu** (`3d/ui/`). **New Game** asks for
player name, difficulty, orientation, sound and music; its **Select A Character** button
opens the character-selection screen above, with **Back** stacked directly over
it. Class and weapon come from the selected character; you can choose any
unlocked starting map. Every stage has 10 waves. Difficulty scales enemy
HP/damage and starting potions, and the remaining choices are carried through
selection into the match. A selector launch is consumed once, so reloading the
game returns to the menu instead of silently skipping New Game. The Forge is
a **Forge Index** with two sub-categories —
**Hero's Index** (only the five selectable heroes, with class, level, title,
home battlefield, weapon and live combat stats: movement speed, attack hit,
defence, range, attack interval and health; tapping a hero equips it) and
**Enemy's Index** (every enemy and dragon boss with role, weapon, the
battlefields it haunts and its health/speed/damage/XP/gold). Neither tab
exposes model filenames, loadout IDs or animation clip names. Its records are
built from the same loadout/enemy tables the game spawns (`buildForgeIndex` in
`3d/game.js`), so the index cannot drift from the roster. Each detail also
shows the actual equipped/spawned 3D model in a slow continuous rotation
(stationary when reduced motion is requested); the skeleton models
appear there as the Bone Scout and Undead Sentinel enemies only. Quit / Exit
closes the Android app (in browsers it asks you to close the tab).

Three.js r128 (vendored locally) with a **cel-shaded / toon** art style — stepped
gradient lighting, flat colours, posterised sky and ink outlines on the hero and
dragon bosses (`3d/toon.js`) — over rigged, stylised fantasy CC0 characters,
a ruined stone courtyard, follow camera, waves, and two animated dragon bosses.
**Touch first** — the on-screen controls and touch joystick are the primary
input, and mouse/pen drags on the canvas drive the same joystick. Desktop
number keys 1-5 cast the current hero's ability. Needs a local server because the
character models load over HTTP:

    python -m http.server 8123     (run from this folder)
    http://127.0.0.1:8123/3d/          (desktop)
    http://127.0.0.1:8123/mobile.html   (mobile entry page)
    http://192.168.86.90:8123/mobile.html  (phone, same Wi-Fi)

If the firewall blocks Python or the page will not load, copy `3d/` to the phone
and serve it with any static-server app.

### Controls
- Move: left-thumb virtual joystick — light push walks, full push runs
- Attack ⚔ · Dash » · Potion ✚ · Ability ✦: on-screen buttons (visual opacity is reduced; the touch targets stay full-size)
- Ability: tap ✦, or press keys 1-5 on desktop (the key must match the current hero)
- Pause ❚❚: top-right; opens **Resume**, **Options** (sound effects, screen
  shake) and **Return to Menu**. Escape also pauses/resumes on desktop.

### Hero abilities
Each of the five selectable heroes has one special ability; tap ✦ (or press
its key 1-5 on desktop) while it is the current hero:
- **Aeloria (1) Divine Shield** — a visible bubble appears around you; you
  take no damage for 10s. Enemies touching the bubble take 10% of your
  attack hit.
- **Tharok (2) Stone Berserker** — you grow 8% bigger and turn stone grey
  for 15s: received damage × 0.5, move speed × 0.05, attack interval × 1.15
  and attack hit × 1.15.
- **Sylvara (3) Vanish** — you fade to 3% opacity for 12s: enemies stand
  still and cannot attack, and you regain 2 health per second. Attacking an
  enemy breaks stealth with a doubled hit; defence drops to 3% for 4 seconds.
- **Vexmourn (4) Hunter & Prey** — summons two grey wolves (5% faster than
  before) that attack nearby enemies for 8s (30 damage each); each kill
  restores 2 health to you.
- **Zephyrax (5) Life Barrier** — a visible bubble around you for 10s:
  enemies touching it take 5 damage per second and restore 5 health to you
  per second. Enemy damage heals you instead of hurting you.

Each ability ends after its duration and goes on cooldown (30s, 45s, 40s,
45s, 45s respectively).

The in-game HUD uses one CSS grid row for health/XP, wave/score/gold and pause,
so those tiles cannot overlap at narrow widths. Under 940px the boss bar moves
below the top row (clear of the action buttons) and the wave banner drops to the
middle. Portrait widths down to 320px and landscape 844×390 were measured with
no HUD tile overlaps.

### Characters
The active heroes use **KayKit Adventurers**: armoured knight, hooded rogue,
barbarian, crossbow archer and mage. Skeleton Minion and Skeleton Warrior remain
in the game as humanoid enemy models, not selectable heroes. The three legacy
Obsidian Wyrm, Dawn Paladin and Silver Crest variants remain in the game data
but are omitted from the Forge Index. Sylvara now wears a black uniform and
uses the Rogue_Hooded model's authored Knife and Knife_Offhand with its
dual-wield attack clip. The five heroes have distinct combat profiles used
by the game. The archer and mage selection stage loops a combat-ready
aim/raise pose; Vexmourn fires a travelling arrow-like bolt and Zephyrax fires
an expanding cone of flame. Both hit enemies at range, while melee heroes
still use the slash arc.

Authored walking/running clips crossfade with joystick strength. Weapon-specific
one-shot attacks restart correctly, with damage delayed until the swing.
Humanoid enemies pause for a telegraphed swing rather than inflicting contact
damage; hit reactions and death clips blend out or finish before disposal.
Weapons keep their authored hand-slot transforms, with unused variants removed
from each instance. Skeletons use the knight's sword on the shared rig.

Original GLBs are in `3d/models/fantasy/` with source/licence records. Seven files
total about 28 MB before HTTP compression (five heroes and two enemy skeletons);
this is not a phone FPS benchmark. Archer/mage captures are in
`preview/archer-showcase.png` and `preview/mage-showcase.png`; the verification
record is `docs/archer-mage-verification.md`.
Previous models remain untouched in `3d/models/` and `3d/models/legacy/`.

### Battlefields (six open areas)
Pick an area on the menu: **Highland Q**, **Forged**, **Desert Lands**,
**Stormwall City**, **WinterFell** and **Castleville**. WinterFell is a dense
snow forest with drifting snowfall, narrow trails, and a blizzard at the
boundary. Enemies come at you through the trees, and
its wildlife is grey wolves and bears, with the **Ice Dragon** as its
wave 5/10 boss. Each area is a self-contained
arena in `3d/maps.js` with its own painted ground, crossing roads, compass
court, water, lighting palette, fog and backdrop mountains, plus instanced
buildings (walls, gabled roofs, lit windows, doors, chimneys), broken arcades,
trees, rocks and signature landmarks — a windmill, lava fountains, obelisks,
a clock tower and sea wall, ice spires, or gothic spires and an iron gate.
Buildings, trees, rocks and landmarks are authored CC0 Quaternius GLBs
(`3d/models/world/`, see its `SOURCES.md`), baked into one vertex-coloured
toon body and instanced per batch, with inverted-hull ink outlines. Each biome
washes those vertex colours toward its own tint and shades them afterwards, so
Highland canopies stay deep green, WinterFell pines frost over and Castleville
foliage stays muted. If a GLB fails to load, core scenery falls back to
procedural geometry and optional decorations can be skipped.
Buildings line side streets, with groves and clusters of grass between them.
Grass bends with the wind and **parts as the player walks through it**.
Desert Lands ends in a sandstorm; Highland Q, Forged, Stormwall City, and
Castleville have perimeter walls. Procedurally scattered scenery checks the map's occupied
spaces before placement. Each area has its own enemy roster and boss type, so waves and
the wave-5/10 dragons change with the battlefield. Switching areas disposes
the old map completely before building the new one.

### Dragons and wildlife
All three bosses use rigged, flying Quaternius dragon GLBs: Ash and Ice share
a model with distinct palettes; Inferno uses the larger Dragon Evolved rig.
Grey Wolf and the larger, stronger Alpha Grey Wolf share Quaternius' animated
wolf rig. Blight Warrior uses an armed Quaternius orc; Mutant Weaver and the
larger Greater Mutant Weaver share a rigged monster. Bear uses a CC0 grizzly
bear GLB with a gentle breathing sway; it has no authored gait or attack
clips. The previous procedural creature/dragon builders remain as fallbacks if
a replacement file cannot load. Source and mirror URLs are recorded in
`3d/models/fantasy/creatures/SOURCES.md`.

- **Ash Dragon** — wave 5, 620 base HP
- **Inferno Dragon** — wave 10, 1150 base HP
- **Ice Dragon** — WinterFell boss, 1320 base HP

The standalone Dragon Bestiary page was removed; inspect the bosses in the
Forge Index's Enemy tab.

## Model credits (all CC0 — public domain)
- **Active**: Kay Lousberg / KayKit, "Adventurers Character Pack" and "Skeletons
  Character Pack". Official source links and original licences:
  [`3d/models/fantasy/SOURCES.md`](3d/models/fantasy/SOURCES.md).
- The following Quaternius assets are retained but no longer loaded:
- **Matt / Sam / Shaun / Lis** — Quaternius, "Zombie Apocalypse Kit" (20 clips), via Cinevva CDN
- **Character Soldier** — Quaternius, "Toon Shooter Kit" (17 clips), via Cinevva CDN
- **Soldier** — Quaternius, "Ultimate Animated Characters" (24 clips), via Cinevva CDN
- Legacy (unused, `3d/models/legacy/`): Kay Lousberg "Character Pack: Adventurers"; Quaternius "Ultimate Animated Characters"

Files: `3d/models/*.glb`; engine and helpers: `3d/lib/` (Three.js r128,
GLTFLoader, SkeletonUtils, BufferGeometryUtils — MIT). Game design, code,
textures, dragons and HUD: built locally.

### Character regression checks
Run `node --test tests/characters.test.cjs` (no package installation needed).
`tests/characters.browser.js` exercises the loaded game: Forge variants,
walking/running, repeated attacks, enemy swings, player hit timing, deaths and
all six maps. `tests/hud.browser.js` checks pause/resume, frozen simulation,
Options toggles and Return to Menu. Run either file's contents in the `/3d/`
dev console; both change gameplay state, so reload afterwards. Physical-device
performance is not measured.

## Structure
- `index.html` — 2D edition (self-contained)
- `3d/index.html` — 3D edition shell + HUD
- `3d/ui/` — integrated Main Menu, settings and confirmation modules
- `3d/game.js` — 3D game logic, scene/lighting, boss AI, Forge preview factory
- `3d/toon.js` — cel-shaded material conversion + ink outlines
- `3d/dragon.js` — procedural dragon factory + sky texture
- `3d/vale.js` — courtyard ground texture helper
- `3d/maps.js` — six battlefield maps, buildings, grass, palettes
- `3d/map-assets.js` — Quaternius GLB loader, toon baking, biome wash/shade, instancing, ink outlines
- `3d/models/world/` — 55 authored CC0 battlefield GLBs and `SOURCES.md`
- `3d/creatures.js` — procedural wolf and bear creature fallbacks
- `3d/models/legacy/` — previous low-poly character GLBs (backup)
- `preview/knights.html` — knight-model vector previews (Auric Lion / Obsidian Wyrm / Celestial Paladin)
