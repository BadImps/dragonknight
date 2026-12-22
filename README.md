# Dragonknight — Slay Armies & Dragons

A mobile-first game about surviving waves of monsters and fighting dragons.

## Adventures preview (2.4)

Choose a mode next to the gold balance on character selection. **Campaign**
alone records ten-wave battlefield clears. Endless repeats the ten-wave roster
with increasing difficulty. Boss rush pits you against three dragons. Dragon
raid adds reinforcements at 75% and 50% health. Nightmare doubles kill gold.
Daily dungeon rotates at midnight UTC and pays 500 gold per hero on the
first victory of the day. Challenge runs keep XP, gear and wallet earnings.

- **Pause → Skills & attributes:** spend one attribute point per level after
  level 1 and one skill point every five levels. Charge the level 5 ultimate
  with hits, timed guards (B) and dodges. Tap its meter or press U to cast.
  Level 30 unlocks mastery and wings.
- **Pause → Blacksmith:** strike crystals, defeat wardens or dismantle spare
  gear for shards. Temper to +15, socket a gem, craft a regional relic or
  browse the merchant. Three worn legendary pieces of the same element
  grant +20% damage.
- **Pause → Adventures:** change modes, view this device's monthly best
  scores and claim the 150-kill season reward. Open all three hidden
  chests in a run, defeat the keeper, then interact to visit the vault.
- **Co-op:** use the portal and select Dragon raid. Run the matching
  server version for the two reinforcement groups and enraged spread shot.
  Hero builds and seasonal scores are local to solo play.
- **Live homepage (2.6):** The selected battlefield is the lobby backdrop.
  Drag a hero to rotate it, tap to inspect, or use Settings for lobby weather
  and time of day. Party opens multiplayer. Once connected, Party shows room
  details, host settings and Leave. Use My Heroes to switch saved characters
  without leaving the room. A change clears your ready status. Use matching
  clients and host for equipment and appearance updates.
- **Co-op lobby (2.7):** Every connected player sees every hero, including outfit
  and hero changes made in the room. Tap a hero to inspect their class, level,
  ready state and worn gear. Wave, Dance, Salute and Cheer play for everyone;
  emotes are locked while the launch countdown runs. When every connected
  player is ready, green rings mark them and the host starts a shared five-second
  countdown. Heroes walk into the portal, and the match begins for all screens.
  Any player can cancel before zero, and leaving, switching heroes or changing
  room settings stops the countdown and clears ready states. Solo hosts can
  ready up and **Start alone**. Up to four players share a 2.7 arena. Use 2.7
  clients and host together; a legacy room keeps the old explicit Start until a
  2.7 client joins.
- **Equipment and customization (2.8):** Customize a saved hero's hairstyle,
  hair colour, skin tone and armour colour from character selection. Open
  **Equipment & inspect** to equip or review gear. Worn helmets and capes show
  on supported hero rigs, and elemental finishes reflect equipped weapon,
  armour and cloak in character previews, the hub and the game.
- **Combat and bosses (2.9):** Regular enemies use their simple
  close-range attack. Elites and dragons use telegraphed signature abilities.
  Elite art follows the approved variants: plated golem, scorpion and crab;
  orbiting elemental motes around the larger wolf, boar, stag, bat and orc.
  Each dragon boss has a distinct projectile silhouette, and the focused beam
  previews its danger lane on the ground.
- **Persistent world (3.0 work in progress):** Safe map checkpoints remember
  the hero's last position and facing and track visited regions across sessions.
  The homepage returns to the saved region when the hero enters the world.
- **Phone hosting (2.6+):** connect up to four phones to the same Wi-Fi
  or hotspot. In Co-op, tap **Host on this phone**. The lobby displays a
  four-character code and the host IP. Guests enter the code and select
  the host in **Nearby games**, or enter its IP and tap **Join phone by code**.
  For one-tap public joining, check **Show my room code in nearby listings**
  before hosting. Wait for each player to appear before starting the arena.
  Use Social hub for late arrivals and portal expeditions.
  Keep the host app open in the foreground. Guests can reconnect for 30
  seconds during a match. Leaving the host ends the session. Discovery uses
  DNS-SD; manual IP works without multicast if the network permits direct
  device connections on TCP port 8787. The Node server remains available
  for desktop and permanent rooms.

## Android APK (offline)

Build from `android/` with `gradle assembleRelease` (Android SDK API 36,
JDK 17 and Gradle 8.14.3). Output:
`android/build/outputs/apk/release/dragonknight-android-release.apk`. The bundled game
and models work without a server or internet connection. Campaign progress is stored
only on the device and is lost if its app data is cleared or the app is removed.

### Release signing

Every published APK must be signed with the **same** certificate, otherwise
Android rejects in-place updates (`INSTALL_FAILED_UPDATE_INCOMPATIBLE`) and a
fresh install is required. Create one release keystore and keep it out of git:

```bash
keytool -genkeypair -v -keystore android/release.jks -alias dragonknight \
  -keyalg RSA -keysize 4096 -validity 10000
```

Create `android/keystore.properties` (ignored by git):

```properties
storeFile=release.jks
storePassword=...
keyAlias=dragonknight
keyPassword=...
```

Alternatively set `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`. When no signing material is
configured, local release builds fall back to the debug keystore with a warning
and **must not be published**. `-PrequireReleaseSigning` makes that a hard error.

GitHub Actions reads these repository secrets:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | `base64 -w0 android/release.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | keystore password |
| `ANDROID_KEY_ALIAS` | key alias |
| `ANDROID_KEY_PASSWORD` | key password |
| `ANDROID_CERT_SHA256` | `apksigner verify --print-certs` SHA-256 of the release certificate |

The workflow fails if signing is missing or the built APK's signer does not
match `ANDROID_CERT_SHA256`. The `-Ppreview` build intentionally keeps using
the local debug key and is not affected by the release keystore.

**One-time migration:** releases up to v3.1.2 were signed with a different
ephemeral debug key on each CI run, so the first release using the stable key
cannot update over them. Uninstall once, then install the new APK; updates from
that release onward install in place. The in-app updater detects a signer
mismatch and explains this instead of handing Android an APK it will reject.

Quit / Exit closes the Android app; a browser tab cannot close itself. Select
Portrait or Landscape in Options; the APK remembers the choice. The menu
previews a randomly chosen battlefield with a slowly orbiting camera, even if
that battlefield is not yet unlocked for play.

### Private Android preview

In PowerShell 7 run `./tools/build-preview.ps1` with JDK 17, `ANDROID_HOME`
and SDK build tools 36.0.0. The separate `-Ppreview` build uses the local
debug key and verifies the package ID, signer continuity, signature, size and
bundled source files before replacing `Dragonknight-Preview.apk`. The app ID
ends in `.preview`; its data is separate from production and it does not use
the production updater. Keep the same debug key for upgrades.

The stable copy is in the private project Files view. For a resumable transfer,
`node tools/serve-preview.cjs` serves a snapshot on `127.0.0.1:8199` for six
hours. Append the printed secret path to your HTTPS tunnel origin. Anyone with
that link can fetch this APK until shutdown. Restart for a new build or token.

In solo play, Options lets you switch damage numbers, combat vibration and
the performance meter on or off. The meter reports frame rate, drawing buffer
dimensions and render calls. For a ten-minute Android sample, open the preview,
connect one authorized ADB device, and run
`./tools/profile-preview.ps1 | Export-Csv -NoTypeInformation profile.csv`.
Compare runs on the same battlefield with the same brightness and charging
state. Battery temperature is reported in tenths of a degree Celsius; blanks
mean a metric was unavailable. App PSS excludes separate WebView processes.

Matching a weapon's element with the armour or ring (or both) raises its enchantment
chance from 18% to 24% or 32%. Inventory shows the active bonus.

### Campaign

Clear **all 10 waves** of each stage and meet the lifetime gold target to open
the next map. The HUD shows your campaign bag. Gold is saved as it is earned,
including co-op party rewards. Spending gold never reverses unlock progress.

| Stage | Map | Cumulative gold required |
| --- | --- | ---: |
| 1 | Highland Q | 0 |
| 2 | Forged | 3000 |
| 3 | Desert Lands | 6500 |
| 4 | Stormwall City | 10500 |
| 5 | WinterFell | 15000 |
| 6 | Castleville | 20000 |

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

Solo play needs no network. Co-op needs a reachable room server. The campaign
wallet, hero saves and inventory stay on this device.

## Co-op server (prototype)

The authoritative multiplayer foundation lives in `3d/sim/coop.js` (headless
simulation shared by Node and the browser) and `server/` (WebSocket room
server):

    cd server
    npm ci
    npm start          # ws://localhost:8787/ws, GET /health

In the hub, form a portal party, then open **Friends** to invite another
knight. Friends are local display-name bookmarks, not authenticated accounts.
Switch **Hub** to **Party** for private messages, or wave and cheer from
Friends. The leader can select the standard arena, **Embervault** (three
encounters in a sealed vault) or **Dragon raid** (a party-scaled dragon
that calls reinforcements at half health). Everyone must ready up.

In the vault and raid, each player carries a relic: Fang adds 4 damage,
Ward reduces incoming damage by 20%, and Wing adds 15% movement speed.
Offer a swap in Friends. Only the intended recipient can accept within
30 seconds. Relics expire with the expedition. Run the matching updated
server to use these modes.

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

In a running hub, tap **Co-op portal** to form or join a party of up to four
(three for pre-2.7 rooms). The party leader picks the map and difficulty.
Everyone taps **Ready**, then the leader taps **Enter arena**. Changing the
destination resets readiness. Knights outside the party stay in the hub.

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

The game and explorer share an eight-minute day starting at 15:30. In the
explorer, **Scene → Day cycle** pauses time or speeds it up. Dragging the time
slider holds the chosen hour. **Atmosphere → Local weather** follows the
region's forecast; choose a specific effect to override it. Clouds and
weather keep moving when the hour is held. In solo play, pausing freezes the
environment. Co-op uses the room's simulation time for the forecast and sky.

Highland has passing showers, Forged has ember gusts, Desert Lands has dust,
Stormwall has coastal rain, WinterFell has drifting snow and Castleville has
mist. The desert sandstorm and northern blizzard still mark the perimeter.
After editing the shared game scripts or explorer sources, developers can
rebuild the single file with `python tools/explorer/build.py`.

Choose **Landmark** in the explorer to visit each new district. In the game,
look for the farm north of Highland's mill, the furnaces beside the Forged
mine, the striped bazaar southeast of the Desert court, and the lantern bridge
on Stormwall's eastern avenue. WinterFell has two smoking log lodges, and
Castleville's memorial garden sits west of the gate. The buildings, animals
and merchandise are scenery. The bridge is walkable in solo play and the
explorer. `3d/districts.js` builds the scenes from instanced geometry.

Look for the Highland scarecrow, brass gears on the foundry, pennants above
the bazaar, Stormwall’s striped beacon, stag carvings on the winter lodges and
the rose wheel over the memorial walk. These details use original geometry.
The low plants and mineral clusters share one mesh per map, with soil washes
painted into the ground texture. They do not block movement.

### Dawnblade and battlefield art
The game ships baked geometry and a single 256×256 texture with four grayscale
channels. To regenerate them from the project root:

- `blender -b -P tools/forge.py -- INPUT` (Blender 4.5 LTS) builds the original
  Dawnblade and adapts `flag-banner-long.obj` from Kenney's [Castle Kit 2.0](https://github.com/Evolis-Work/kenney-castle-kit/tree/83e2f3c1cb8e88cac430f7098006d8c5ae36f126) (CC0).
- `python tools/grain.py INPUT` (Pillow) uses [Poly Haven](https://polyhaven.com/textures)
  CC0 1K diffuse JPGs named `leafy_grass.jpg`, `rock_face.jpg`,
  `old_sandstone_02.jpg` and `oak_wood_planks.jpg` in the input directory.

The offline melee combos and forward dodge use the existing KayKit rig clips.

## 2D — `index.html`
GBA 3/4 top-down view, canvas-drawn shaded sprites, tile world with camera.
Single self-contained file — open it directly, works offline.

## 3D — `3d/`
### Character-selection entry
Open `http://127.0.0.1:8123/character-select.html` for character selection.
The Emberglass selector supports named heroes, hairstyles, hair colour, skin
tone and armour dye. Drag the preview to rotate and use the zoom controls.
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
**Continue Game** shows each hero's saved name and level from XP. Change name
costs 10,000 gold the first time, then 10,000 more per change on that hero.
Each keeps its appearance, XP, equipment,
discoveries, Road Watch contracts and last battlefield. Each fight starts at
wave 1. Deleting a hero removes that hero's record, not campaign unlocks.

Serve the project over HTTP: this screen now uses local files under `3d/lib/`,
`3d/models/fantasy/`, `3d/toon.js` and `3d/character-preview.js`. It is no longer
an independent double-click/offline HTML demo. The Android preview packages
these files locally.
The existing `/3d/` and `/mobile.html` routes without a launch request still
use the original menu.

### Original menu
Starts with a modular **Main Menu** (`3d/ui/`). **New Game** opens character
selection directly. Enter a name (up to 18 characters) to enable **Enter World**.
Your name floats above your hero. **Options** remembers difficulty, orientation,
sound, music and separate visibility switches for your own and other players’
nameplates. The pause **Options** panel repeats sound, music, screen shake,
both nameplate switches and the **Orientation** selector (Portrait / Landscape)
for Android, writing the same saved preference.
Class and weapon come from the selected character; you can choose any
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
- Tap the shield or press **B** for a 0.38-second block. A successful block
  shortens the cooldown from 2.2 seconds to 0.7 seconds. Dash rolls through
  attacks. From wave 3, watch for elites with ranged fireballs.
- Tap the minimap in the top-right corner (or press **M**) to inspect the map;
  the small wave count sits directly beneath it. The pause glyph is embedded in
  the minimap’s lower rim, and the score is shown at the top of the pause
  dialog rather than in a HUD tile. The minimap is north-up by default; the
  atlas button toggles **heading up**, which smoothly rotates the minimap to
  your facing, keeps the N marker on the rim and remembers the choice
  (`dk3_minimap`). The full atlas map stays north-up. Approach doors to unlock
  local travel. Changing battlefield banks run gold and restarts at wave 1.
- Off-screen enemies appear as round count badges along the screen edge, one per
  45° direction, each with an outward arrow. Badges slide along the edge to stay
  clear of the top bar, minimap and wave pill, joystick, action buttons,
  interaction prompt and boss bar. Their opacity ramps from 5% for the furthest
  direction up to 50% for the closest, based on the nearest enemy in each
  direction.
- Find Vale or Wardens’ Hall for Road Watch. Defeat eight enemies after
  accepting and return for 60 gold and rare-or-better gear. Visit Lantern
  House for free healing once per run. Nearby chests appear on the map.
- Ordinary resident lines appear in a short speech bubble anchored above them
  for a few seconds; talking again reuses one bubble instead of stacking more.
  Conversations with choices (Road Watch, healing tea, shop counters) pause the
  fight and open the same anchored bubble with their buttons. NPC prompts take
  priority over a nearby door prompt so residents stay reachable.
- **My heroes → Inspect** or **Pause → Inventory & Inspect** opens a rotatable
  hero with eight slots. Tap gear to see its art, rarity, element and bonus.
  Weapons, armour and rings improve damage, defence and critical chance.
  Boots boost movement, gloves shorten attack intervals, and helms, amulets
  and cloaks reduce guard, ability and dash cooldowns respectively.
  The first drop per slot equips automatically. Select a spare item to discard
  it or sell it for 10 gold. Sales go straight to the campaign bag.
  A full 100-item bag converts loot to 10 gold.
  Only elites and dragons drop gear. Per kill, elites have a 0.9% Common (grey),
  0.6% Rare (blue) and 0.3% Epic (purple) chance. Dragons have a 2% Epic and
  0.2% Legendary chance. Dragon trophies add one extra point to their stat.
- Attack ⚔ · Dash » · Potion ✚ · Ability ✦: on-screen buttons (visual opacity is reduced; the touch targets stay full-size)
- Ability: tap ✦, or press keys 1-5 on desktop (the key must match the current hero)
- Interact / enter shops: E or Enter on desktop, or the ⇥ button on touch; the
  prompt appears near a shop door or a shop counter
- Pause ❚❚: top-right; opens **Resume**, **Options** (sound effects, screen
  shake) and **Return to Menu**. Escape also pauses/resumes on desktop.

### Interface
The game UI follows the **Emberglass** direction: deep-plum frosted cards with
18px corners, cream pill bars, ember-to-rose fills for health and primary
actions, lilac for experience and ability accents, and the Segoe UI family in
place of the old serif/gold medallions. It covers the battle HUD, touch
controls, pause card, shop counter, main menu and Forge Index; the co-op page
uses the same palette. Five alternative directions are drafted in
[`preview/gui-looks.html`](preview/gui-looks.html).

Button opacity over the battlefield is cosmetic (the touch targets stay full
size), and the HUD accent still changes with the selected hero.

### Adaptive rendering
Solo play adds foreground cutaways, contact shadows, doorway lighting,
snow and sand tracks, shoreline splashes and chest fragments. Turning off
screen shake also skips cinematic camera moves and roll rotation.

Solo, co-op, battlefield previews and the standalone explorer share
`3d/render-budget.js`. It filters static scenery by camera view and fog depth,
retains nearby shadow casters, and thins distant grass. Sustained slow frames
reduce drawing resolution and grass density; recovery takes several stable
seconds per step. Touch targets and the HUD stay at native CSS size.

In 12 matched 900 × 520 browser views (arena center and x=-39, z=14 on
each battlefield, shadows refreshed), Three.js reported 1,777,826 triangles
and 913 draw calls in total, down from 7,346,112 and 1,456. These are scene
submission counts, not measured phone frame rates.

### Enemies, elites and navigation
Solo and co-op share one navigation grid (`3d/sim/navigation.js`):
half-pace cells with 0.84 clearance around colliders, bridge crossings kept
open, the arena edge blocked and sealed regions excluded from spawn points.
Melee enemies and bosses path around buildings, fences and water instead of
walking through them, and need line of sight to strike or cast. Co-op uses the
exported six-map colliders in `server/battlefield-solids.json`.

Waves add 65% more ordinary reinforcements and keep the dragon last: wave 1
opens with 5 enemies, wave 5 has 13 and wave 10 has 10. From wave 3 the second
spawn is an elite with 2.1× health (minimum 150×wave scaling), 1.5× damage
(minimum 16), 2× gold/XP and a 13% larger model. Greater Mutant Weaver (310 HP,
32 damage) and Alpha Grey Wolf (165 HP, 20 damage) are veterans, as are elites.
All veterans get a minimum health floor tied to your attack hit (4× for elites,
3.5× for the other two) so a single strike cannot erase them, and hit flashes
do not cancel their attacks.

### Combat cues
Sword cuts leave a blue arc, axe strikes send out an amber ground ring and
paired knives leave crossing violet trails. Bolts and spellfire have distinct
trails. Watch for a red arc during an enemy swing and chevrons in front of
a charging dragon. On Hard, the broad lane and shrinking ring show the
dragon's locked dash path and its timing. Move sideways to clear the lane.

`3d/combat-fx.js` batches the cues, hit sparks and projectile trails into
one draw call. Solo effects pause with the game. Turning screen shake off
also reduces recoil and sparks while keeping warnings visible. Co-op swings
use the server's attack count and strike direction.

### Interiors & shops
Every battlefield has three enterable shops. Look for the hanging sign over a
street door and the prompt **Enter …**; step inside with E / Enter (or the ⇥
button on touch). Walk back out through the doorway, or use the doorway
prompt, to return to the fight. Keepers are cel-shaded toon models with tapered
robes, hoods or hair, collars, gold brooches and ink outlines; vault bricks,
resident patrol packs and treasure chests use the same stepped toon shading.

- **The Gilded Hearth (tavern)** refills potions, serves a hot meal (35% of
  your health) and offers a full rest.
- **The Ember Forge (smithy)** sells whetstones (+10% attack damage, twice),
  an iron bracer (+4% damage resistance, twice) and potions.
- **The Wayfarer's Market (merchant)** sells cheaper potions, an extra flask
  (twice, raising the potion cap up to 5) and a swift charm (+6% move speed,
  twice).

Purchases spend gold from the campaign bag; boons last only until the run
ends. While you are inside, the current wave waits outside: spawning, enemy
movement, projectiles and pickups pause and nothing can hurt you. Rooms are
built lazily per battlefield and disposed when the map changes. Interiors and
shops are part of the solo campaign; co-op remains the shared battlefield, and
the standalone explorer stays a world viewer.

### Charged attacks (solo)
Tap Attack for a normal strike, or drag and release early to aim it, including
during charged-attack recovery. Hold for **3 seconds** until the orange ring
turns gold. Drag your attacking finger or mouse to steer the ground arrow,
or leave it still to use your hero's facing. Release to cast. The lavender
ring counts down **10 seconds**; normal attacks still work during recovery.
One pace is one world unit. Each cast hits each target in its path once.

| Hero | Charged attack | Effect |
| --- | --- | --- |
| Aeloria | Shield Bash | Dash 4 paces, deal 40 damage and knock enemies back. |
| Tharok | Cleave Storm | Spin forward 4 paces, dealing 40 damage. |
| Sylvara | Rupture | Throw a knife 5 paces for 10 damage, then bleed for 5 damage each second for 3 seconds. |
| Vexmourn | Focused Shot | Shoot 4 paces for 30 damage. Targets take 5% more damage for 4 seconds. |
| Zephyrax | Pyroblast | Launch an expanding fireball for 30 damage over 14 paces. Normal fireballs stay dragon-shot sized. |

### Hero abilities
Each of the five selectable heroes has one special ability; tap ✦ (or press
its key 1-5 on desktop) while it is the current hero:
- **Aeloria (1) Divine Shield** — a visible bubble appears around you; you
  take no damage for 10s. Enemies touching the bubble take 10% of your
  attack hit.
- **Tharok (2) Stone Berserker** — you grow 8% bigger and turn stone grey
  for 15s: received damage × 0.5, attack interval × 1.15 and attack hit × 1.15.
  Movement speed is unchanged.
- **Sylvara (3) Vanish** — you fade to 3% opacity for 12s: enemies stand
  still and cannot attack, and you regain 2 health per second. Attacking an
  enemy breaks stealth with a doubled hit; defence drops to 3% for 4 seconds.
- **Vexmourn (4) Hunter & Prey** — summons two grey wolves for 8s. They
  follow him, idle at rest and hunt enemies within 8 paces (30 damage each); each kill
  restores 2 health to you.
- **Zephyrax (5) Life Barrier** — a visible bubble around you for 10s:
  enemies touching it take 5 damage per second and restore 5 health to you
  per second. Enemy damage heals you instead of hurting you.

Each ability ends after its duration and goes on cooldown (30s, 45s, 40s,
45s, 45s respectively).

The in-game HUD keeps a compact, non-stretched stack for health/XP and
potions/gold (up to 236px and narrower on short or narrow screens), with no
score tile; the score appears at the top of the pause dialog. Gold sits inside
the potions bar tile, right-aligned beside the flask dots; compact tiles keep a
five-potion row and large gold amounts inside it. The minimap is anchored in
the very top-right corner with a faint 5%-opacity pause glyph on its lower rim
(no button tile) and the small wave pill directly underneath; the boss bar and threat
badges keep clear of the corner. Under 940px the boss bar moves
below the top row and the wave banner drops to the middle. Touch targets share
`--key`/`--side`/`--foot` and minimap size `--mm` variables: short landscape
screens shrink the minimap, lift the joystick and tuck the interaction prompt
left of the minimap so they stay apart. Inside interiors the minimap hides and
a compact pause glyph remains reachable. Portrait 320×568 and 390×844, and
landscape 480×320, 568×320, 640×360 and 844×390 were measured with no HUD or
control overlaps, with and without an interaction prompt.

Phases 8–14 highlights (customization, inventory, interiors, dragon
introduction, atlas, Embervault and WinterFell) are collected in
[`preview/phases-8-14.jpg`](preview/phases-8-14.jpg), with the refinement pass
(landscape menu, pause orientation, NPC bubbles, minimap rotation and threat
badges) in [`preview/refinements.jpg`](preview/refinements.jpg).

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
Settlements are alive: neighbours take turns visiting and chatting at each
other's doorways, farmers hoe
the crop fields, blacksmiths hammer at anvils by the forge, merchants work the
market stalls, livestock grazes fenced pastures and wildlife wanders the
forests. When a wave starts, residents run home and vanish while workers flee
along precomputed paths to separate doorways and cower; when the battle calms
they retrace their routes. Grazing animals reserve space along their paths.
Villagers are three CC0 Quaternius humanoid rigs posed
procedurally in `3d/villagers.js` (see `3d/models/world/SOURCES.md`), and
`preview/villagers.jpg` shows them in-game.
Desert Lands ends in a sandstorm; Highland Q, Forged, Stormwall City, and
Castleville have perimeter walls. Procedurally scattered scenery checks the map's occupied
spaces before placement. Each area has its own enemy roster and boss type, so waves and
the wave-5/10 dragons change with the battlefield. Switching areas disposes
the old map completely before building the new one.

### Dragons and wildlife
The seven animated models in `3d/regional.js` are exclusive to their home maps:
Thorn Boar (Highland Q), Fire Wolf and Fire Golem (Forged), Sun Scorpion
(Desert Lands), Tide Crab (Stormwall City), Glacier Stag (WinterFell) and Dusk
Bat (Castleville). Solo, co-op and the Forge share original rigged Blender
models. The Forge cycles between idle, movement and attack poses. Procedural
models remain available if loading fails. Editable files are in `art/creatures/`.
To regenerate both `.blend` and `.glb` files with Blender 4.5, run
`blender -b -t 2 --python-exit-code 1 -P tools/forge_creatures.py`.
This overwrites the generated files, so save hand edits separately.
Wave elites are 50% larger than their ordinary counterparts.

All three bosses use rigged, flying Quaternius dragon GLBs: Ash and Ice share
a model with distinct palettes; Inferno uses the larger Dragon Evolved rig.
Grey Wolf and the larger, stronger Alpha Grey Wolf share Quaternius' animated
wolf rig. Blight Warrior uses an armed Quaternius orc; Mutant Weaver and the
larger Greater Mutant Weaver share a rigged monster. Bear uses a CC0 grizzly
bear GLB with a gentle breathing sway; it has no authored gait or attack
clips. The previous procedural creature/dragon builders remain as fallbacks if
a replacement file cannot load. Source and mirror URLs are recorded in
`3d/models/fantasy/creatures/SOURCES.md`.

- **Ash Dragon** — wave 5, 806 base HP
- **Inferno Dragon** — wave 10, 1495 base HP
- **Ice Dragon** — WinterFell boss, 1716 base HP

Each fireball fills 10% of the focus bar beneath dragon health. On the tenth,
the dragon stops and locks its aim. Move sideways during the 0.9-second warning:
the beam hits once for 800 damage before defences, then focus resets.

The standalone Dragon Bestiary page was removed; inspect the bosses in the
Forge Index's Enemy tab.

## Model credits (all CC0 — public domain)
- **Active**: Kay Lousberg / KayKit, "Adventurers Character Pack" and "Skeletons
  Character Pack". Official source links and original licences:
  [`3d/models/fantasy/SOURCES.md`](3d/models/fantasy/SOURCES.md). The three
  living-settlement people are CC0 Quaternius character rigs, converted
  locally to vertex-coloured skinned GLBs; see
  [`3d/models/world/SOURCES.md`](3d/models/world/SOURCES.md).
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
- `3d/villagers.js` — living settlements: villagers, workers, livestock, wildlife and combat reactions
- `3d/interiors.js` — enterable shop rooms, door discovery, shop catalogues and purchases
- `3d/render-budget.js` — shared adaptive resolution, instance culling and grass LOD
- `3d/map-assets.js` — GLB loader, toon baking, biome wash/shade, instancing, ink outlines, skinned people loading
- `3d/models/world/` — 78 CC0 battlefield GLBs including animated animals, crops, seasonal trees and fire props, plus 3 CC0 Quaternius humanoid rigs in `living/people/`. See `SOURCES.md`.
- `3d/creatures.js` — procedural wolf and bear creature fallbacks
- `3d/models/legacy/` — previous low-poly character GLBs (backup)
- `preview/knights.html` — knight-model vector previews (Auric Lion / Obsidian Wyrm / Celestial Paladin)
