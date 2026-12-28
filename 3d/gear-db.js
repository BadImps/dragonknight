'use strict';
/* Dragonknight Special Gear, Armor Sets & Weapon Database
 * 5 Heroes × (60 Armor Pieces [12 Sets × 5 Slots] + 30 Weapons [5 per Rarity × 6 Tiers])
 * = 300 Unique Armor Pieces + 150 Unique Weapons + 60 Unique Set Bonus Definitions
 */
(function (root) {
  const ARMOR_SLOTS = [1, 3, 4, 6, 7]; // Armour, Helm, Boots, Gloves, Cloak
  const SLOT_NAMES = { 0: 'Weapon', 1: 'Cuirass', 3: 'Helm', 4: 'Boots', 6: 'Gloves', 7: 'Cloak' };
  const TIERS = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic'];
  const TIER_HUES = ['#ffffff', '#228b22', '#1e66ff', '#7b2cbf', '#ffd040', '#dc143c'];
  const TIER_MULT = [1.0, 1.6, 2.5, 3.8, 6.5, 11.0];

  const ELEMENTS = {
    ember:   { label: 'Ember',   color: '#ff6a24', bonus2: '+12% Fire Damage',           bonus3: 'Hits ignite foes (12% Burn)',        bonus5: 'Ember Nova every 6th hit' },
    frost:   { label: 'Frost',   color: '#6ce8ff', bonus2: '+12% Frost Damage',          bonus3: 'Chill slows foes by 28%',            bonus5: 'Shatter frozen foes for +60% crit' },
    storm:   { label: 'Storm',   color: '#42efff', bonus2: '+12% Lightning Damage',      bonus3: '18% chance to chain lightning',      bonus5: 'Overload Bolt strikes nearest elite' },
    arcane:  { label: 'Arcane',  color: '#d975ff', bonus2: '+10% Ability Damage',        bonus3: '−12% Ability Cooldown',              bonus5: 'Arcane Echo doubles every 4th cast' },
    sand:    { label: 'Sand',    color: '#ffc24a', bonus2: '+10% Dodge & Move Speed',    bonus3: 'Dashes blind nearby foes 1.5s',      bonus5: 'Mirage Vortex damages pursuers' },
    shadow:  { label: 'Shadow',  color: '#ff174e', bonus2: '+10% Crit Damage',           bonus3: '2% Lifesteal on critical hits',      bonus5: 'Shadow Rift cleaves below 40% HP' },
    dawn:    { label: 'Dawn',    color: '#ffe07a', bonus2: '+10% Defence & Max HP',      bonus3: 'Parry emits healing pulse (5% HP)',  bonus5: 'Aegis prevents lethal blow (90s CD)' },
    earth:   { label: 'Earth',   color: '#b99a74', bonus2: '+14% Stagger Power',         bonus3: 'Heavy hits crack armor (+10% dmg)',  bonus5: 'Fault Shockwave on stagger break' },
    tide:    { label: 'Tide',    color: '#34d1ff', bonus2: '+10% Attack Speed',          bonus3: 'Hits splash nearby foes (25% dmg)',  bonus5: 'Tidal Surge knocks back & heals 6%' },
    venom:   { label: 'Venom',   color: '#7dff4a', bonus2: '+12% Damage vs Poisoned',    bonus3: 'Attacks apply stacking Venom DoT',   bonus5: 'Blight Burst spreads venom on kill' },
    blood:   { label: 'Blood',   color: '#dc143c', bonus2: '+4% Lifesteal',              bonus3: '+20% Damage while below 60% HP',     bonus5: 'Crimson Frenzy (+35% AS on kill)' },
    gale:    { label: 'Gale',    color: '#a8ffdf', bonus2: '+12% Move & Dash Speed',     bonus3: 'Moving charges +25% next strike',    bonus5: 'Cyclone Trail pulls small foes' },
  };

  // Physical 3D visual palettes per element/theme (INDEPENDENT of rarity tooltip colors!)
  const ELEMENT_VISUALS = {
    ember:  { armor: 0x3b2622, accent: 0x8f381c, emissive: 0xff5a18, emInt: 0.28 },
    frost:  { armor: 0xb8d4e8, accent: 0x4b7fa8, emissive: 0x6ce8ff, emInt: 0.22 },
    storm:  { armor: 0x2c4268, accent: 0x5c8ab8, emissive: 0x42efff, emInt: 0.26 },
    arcane: { armor: 0x3d2e5c, accent: 0x8b62c4, emissive: 0xd975ff, emInt: 0.25 },
    sand:   { armor: 0xc9a36a, accent: 0x8a5b24, emissive: 0xffb840, emInt: 0.16 },
    shadow: { armor: 0x17141f, accent: 0x3b314c, emissive: 0x6b2a82, emInt: 0.24 },
    dawn:   { armor: 0xf4eee0, accent: 0xd9a838, emissive: 0xffe07a, emInt: 0.20 },
    earth:  { armor: 0x6b5d4d, accent: 0x4a3e32, emissive: 0x8c765a, emInt: 0.08 },
    tide:   { armor: 0x28566e, accent: 0x4ea3bd, emissive: 0x34d1ff, emInt: 0.20 },
    venom:  { armor: 0x2f422b, accent: 0x5c7a3e, emissive: 0x7dff4a, emInt: 0.22 },
    blood:  { armor: 0x3d1a22, accent: 0x7a2333, emissive: 0xdc143c, emInt: 0.26 },
    gale:   { armor: 0xc8d9d2, accent: 0x668f82, emissive: 0xa8ffdf, emInt: 0.18 },
  };
  // Map weaponType + tier to real standalone CC0 KayKit GLBs in 3d/models/weapons/
  function weaponModelFor(weaponType, tier, elKey) {
    const dark = elKey === 'shadow' || elKey === 'blood' || elKey === 'venom' || tier >= 5;
    if (weaponType === '1H Sword & Shield') return { main: dark ? 'models/weapons/Skeleton_Blade.glb' : 'models/weapons/sword_1handed.glb', off: tier >= 4 ? 'models/weapons/shield_spikes_color.glb' : tier >= 2 ? 'models/weapons/shield_square_color.glb' : tier >= 1 ? 'models/weapons/shield_badge_color.glb' : 'models/weapons/shield_round.glb' };
    if (weaponType === 'Broadsword') return { main: dark ? 'models/weapons/sword_2handed_color.glb' : 'models/weapons/sword_2handed.glb', off: null };
    if (weaponType === '1H Weapon') return { main: dark ? 'models/weapons/Skeleton_Blade.glb' : 'models/weapons/axe_1handed.glb', off: null };
    if (weaponType === '2H Weapon') return { main: 'models/weapons/axe_2handed.glb', off: null };
    if (weaponType === 'Dual 1H Weapons') return { main: dark ? 'models/weapons/Skeleton_Axe.glb' : 'models/weapons/axe_1handed.glb', off: 'models/weapons/axe_1handed.glb' };
    if (weaponType === 'Dual 2H Weapons') return { main: 'models/weapons/axe_2handed.glb', off: 'models/weapons/axe_2handed.glb' };
    if (weaponType === 'Daggers') return { main: 'models/weapons/dagger.glb', off: 'models/weapons/dagger.glb' };
    if (weaponType === 'Crossbow') return { main: dark ? 'models/weapons/Skeleton_Crossbow.glb' : (tier >= 2 ? 'models/weapons/crossbow_2handed.glb' : 'models/weapons/crossbow_1handed.glb'), off: dark ? 'models/weapons/Skeleton_Quiver.glb' : 'models/weapons/quiver.glb' };
    if (weaponType === 'Shortbow' || weaponType === 'Longbow') return { main: tier >= 2 ? 'models/weapons/crossbow_2handed.glb' : 'models/weapons/crossbow_1handed.glb', off: 'models/weapons/quiver.glb' };
    if (weaponType === 'Wand') return { main: 'models/weapons/wand.glb', off: tier >= 3 ? 'models/weapons/spellbook_open.glb' : 'models/weapons/spellbook_closed.glb' };
    if (weaponType === 'Staff') return { main: dark ? 'models/weapons/Skeleton_Staff.glb' : 'models/weapons/staff.glb', off: tier >= 4 ? 'models/weapons/spellbook_open.glb' : null };
    return { main: 'models/weapons/sword_1handed.glb', off: null };
  }
  // Visual & animation hooks attached automatically to Legendary (tier 4) and Mythic (tier 5) gear
  const VFX_BY_ELEMENT = {
    ember:   { aura: 'ember-aura',   trail: 'flame-slash',     animEffect: 'rising-embers' },
    frost:   { aura: 'frost-mist',   trail: 'glacial-arc',     animEffect: 'ice-crystal-orbit' },
    storm:   { aura: 'storm-static', trail: 'lightning-arc',   animEffect: 'arc-crackles' },
    arcane:  { aura: 'arcane-halo',  trail: 'runic-sweep',     animEffect: 'floating-rune-ring' },
    sand:    { aura: 'dune-swirl',   trail: 'sand-crescent',   animEffect: 'sand-vortex-hem' },
    shadow:  { aura: 'void-shroud',  trail: 'crimson-rift',    animEffect: 'shadow-afterimage' },
    dawn:    { aura: 'radiant-glow', trail: 'sunburst-wave',   animEffect: 'golden-wing-pulse' },
    earth:   { aura: 'stone-ward',   trail: 'quake-cleave',    animEffect: 'orbiting-shards' },
    tide:    { aura: 'tidal-mist',   trail: 'aqua-crest',      animEffect: 'water-spiral' },
    venom:   { aura: 'blight-fumes', trail: 'venom-streak',    animEffect: 'dripping-toxin' },
    blood:   { aura: 'crimson-haze', trail: 'blood-arc',       animEffect: 'pulse-heart-aura' },
    gale:    { aura: 'wind-ribbon',  trail: 'tempest-streak',  animEffect: 'feather-gust' },
  };

  // Hero definitions: strict armor class, 12 unique armor sets (2 per rarity tier), and 30 weapon templates (5 per tier)
  const HERO_SPECS = {
    classic: {
      name: 'Knight',
      armorClass: 'Plate',
      sets: [
        { name: 'Iron Oath',       tier: 0, el: 'earth',  stat: 'DEF +18' },
        { name: 'Squire Bastion',  tier: 0, el: 'dawn',   stat: 'HP +45' },
        { name: 'Briarplate',      tier: 1, el: 'venom',  stat: 'DEF +32 · Thorns' },
        { name: 'Galeward',        tier: 1, el: 'gale',   stat: 'DEF +28 · +6% MS' },
        { name: 'Cobalt Aegis',    tier: 2, el: 'tide',   stat: 'DEF +48 · +8% Guard' },
        { name: 'Frostcrest',      tier: 2, el: 'frost',  stat: 'DEF +52 · Chill' },
        { name: 'Runeforged',      tier: 3, el: 'arcane', stat: 'DEF +78 · −8% CD' },
        { name: 'Stormbreaker',    tier: 3, el: 'storm',  stat: 'DEF +82 · Chain' },
        { name: 'Dunecrown Plate', tier: 4, el: 'sand',   stat: 'DEF +140 · +14% Crit' },
        { name: 'Solar Paladin',   tier: 4, el: 'dawn',   stat: 'DEF +155 · +180 HP' },
        { name: 'Ashwing Dread',   tier: 5, el: 'ember',  stat: 'DEF +255 · +26% DMG' },
        { name: 'Nightfall Sovereign', tier: 5, el: 'shadow', stat: 'DEF +280 · +32% Crit DMG' },
      ],
      weapons: [
        ['Iron Gladius', '1H Sword & Shield', 'paladin', 'dawn'], ['Worn Broadblade', 'Broadsword', 'darkknight', 'earth'],
        ['Recruit Saber', '1H Sword & Shield', 'paladin', 'gale'], ['Chipped Greatsword', 'Broadsword', 'darkknight', 'ember'],
        ['Squire Blade', '1H Sword & Shield', 'paladin', 'dawn'],
        ['Tempered Longsword', '1H Sword & Shield', 'paladin', 'tide'], ['Ironclad Broadsword', 'Broadsword', 'darkknight', 'earth'],
        ['Mossgate Edge', '1H Sword & Shield', 'paladin', 'venom'], ['Forgeburn Claymore', 'Broadsword', 'darkknight', 'ember'],
        ['Galesilver Blade', '1H Sword & Shield', 'paladin', 'gale'],
        ['Cobalt Crusader', '1H Sword & Shield', 'paladin', 'tide'], ['Glacier Broadsword', 'Broadsword', 'darkknight', 'frost'],
        ['Stormwatch Blade', '1H Sword & Shield', 'paladin', 'storm'], ['Runic Zweihander', 'Broadsword', 'darkknight', 'arcane'],
        ['Sunspire Shieldblade', '1H Sword & Shield', 'paladin', 'dawn'],
        ['Violet Oathkeeper', '1H Sword & Shield', 'paladin', 'arcane'], ['Dreadknight Broadsword', 'Broadsword', 'darkknight', 'shadow'],
        ['Tempest Bastard', 'Broadsword', 'darkknight', 'storm'], ['Rimeguard Sabre', '1H Sword & Shield', 'paladin', 'frost'],
        ['Embercrest Blade', '1H Sword & Shield', 'paladin', 'ember'],
        ['Dawnfall Aegis', '1H Sword & Shield', 'paladin', 'dawn'], ['Inferno Broadsword', 'Broadsword', 'darkknight', 'ember'],
        ['Sandking Scimitar', '1H Sword & Shield', 'paladin', 'sand'], ['Runewing Greatsword', 'Broadsword', 'darkknight', 'arcane'],
        ['Rimefang Vanguard', '1H Sword & Shield', 'paladin', 'frost'],
        ['Crimson Sunblade', '1H Sword & Shield', 'paladin', 'blood'], ['Abyssal Executioner', 'Broadsword', 'darkknight', 'shadow'],
        ['Mythic Stormcall', '1H Sword & Shield', 'paladin', 'storm'], ['Sovereign Ashblade', 'Broadsword', 'darkknight', 'ember'],
        ['Eternity Dawnbreaker', '1H Sword & Shield', 'paladin', 'dawn'],
      ],
    },
    auric: {
      name: 'Barbarian',
      armorClass: 'Leather',
      sets: [
        { name: 'Rawhide Raider',  tier: 0, el: 'earth',  stat: 'HP +50' },
        { name: 'Dustborn Pelt',   tier: 0, el: 'sand',   stat: 'DMG +10' },
        { name: 'Wolfclaw Hide',   tier: 1, el: 'gale',   stat: 'AS +8% · DMG +18' },
        { name: 'Briarstalker',    tier: 1, el: 'venom',  stat: 'DMG +22 · Venom' },
        { name: 'Tidebreaker Hide',tier: 2, el: 'tide',   stat: 'HP +110 · Splash' },
        { name: 'Frosthide',       tier: 2, el: 'frost',  stat: 'DMG +42 · Chill' },
        { name: 'Thunderhide',     tier: 3, el: 'storm',  stat: 'DMG +68 · Chain' },
        { name: 'Bloodreaver',     tier: 3, el: 'blood',  stat: 'Lifesteal +5%' },
        { name: 'Emberbeast',      tier: 4, el: 'ember',  stat: 'DMG +145 · Burn' },
        { name: 'Titan Warplate',  tier: 4, el: 'earth',  stat: 'Stagger +32%' },
        { name: 'Crimson Berserker', tier: 5, el: 'blood', stat: 'DMG +285 · Frenzy' },
        { name: 'Nightfang Warlord', tier: 5, el: 'shadow', stat: 'DMG +265 · +35% Crit' },
      ],
      weapons: [
        ['Chipped Hatchet', '1H Weapon', 'warlord', 'earth'], ['Crude Cleaver', '2H Weapon', 'warlord', 'ember'],
        ['Dual Flint Axes', 'Dual 1H Weapons', 'warlord', 'sand'], ['Iron Twinsaws', 'Dual 2H Weapons', 'berserker', 'earth'],
        ['Woodcutter Maul', '2H Weapon', 'warlord', 'earth'],
        ['Viking Broadaxe', '1H Weapon', 'warlord', 'tide'], ['Oaksplitter', '2H Weapon', 'warlord', 'earth'],
        ['Dual Wolf Axes', 'Dual 1H Weapons', 'warlord', 'gale'], ['Twin Iron Greataxes', 'Dual 2H Weapons', 'berserker', 'ember'],
        ['Venom Hatchet', '1H Weapon', 'warlord', 'venom'],
        ['Glacier Battleaxe', '1H Weapon', 'warlord', 'frost'], ['Tidecrest Halberd', '2H Weapon', 'warlord', 'tide'],
        ['Dual Storm Axes', 'Dual 1H Weapons', 'warlord', 'storm'], ['Frostborn Twinblades', 'Dual 2H Weapons', 'berserker', 'frost'],
        ['Sandstone Cleaver', '2H Weapon', 'warlord', 'sand'],
        ['Violet Goreaxe', '2H Weapon', 'warlord', 'arcane'], ['Bloodfang Duals', 'Dual 1H Weapons', 'warlord', 'blood'],
        ['Thunderclap Greataxes', 'Dual 2H Weapons', 'berserker', 'storm'], ['Emberclaw Axe', '1H Weapon', 'warlord', 'ember'],
        ['Shadowrend Maul', '2H Weapon', 'warlord', 'shadow'],
        ['Titan Embercleaver', '2H Weapon', 'warlord', 'ember'], ['Rimefang Twin-Axes', 'Dual 2H Weapons', 'berserker', 'frost'],
        ['Dunecrown Duals', 'Dual 1H Weapons', 'warlord', 'sand'], ['Stormcall Greatmaul', '2H Weapon', 'warlord', 'storm'],
        ['Dawnbreaker Axe', '1H Weapon', 'warlord', 'dawn'],
        ['Mythic Bloodreaper', 'Dual 2H Weapons', 'berserker', 'blood'], ['Ashdragon Worldbreaker', '2H Weapon', 'warlord', 'ember'],
        ['Nightfall Twin-Cleavers', 'Dual 2H Weapons', 'berserker', 'shadow'], ['Crimson Earthshatter', 'Dual 1H Weapons', 'warlord', 'earth'],
        ['Sovereign Stormrend', '2H Weapon', 'warlord', 'storm'],
      ],
    },
    auricf: {
      name: 'Rogue',
      armorClass: 'Leather',
      sets: [
        { name: 'Alleyway Wraps',  tier: 0, el: 'gale',   stat: 'MS +6%' },
        { name: 'Dusk Leather',    tier: 0, el: 'shadow', stat: 'Crit +4%' },
        { name: 'Viperweave',      tier: 1, el: 'venom',  stat: 'Venom +12%' },
        { name: 'Sandfoot Garb',   tier: 1, el: 'sand',   stat: 'Dodge +8%' },
        { name: 'Cobalt Phantom',  tier: 2, el: 'tide',   stat: 'AS +14% · Crit' },
        { name: 'Frostveil',       tier: 2, el: 'frost',  stat: 'Crit +10% · Chill' },
        { name: 'Shadowweave',     tier: 3, el: 'shadow', stat: 'Crit DMG +24%' },
        { name: 'Arcane Trickster',tier: 3, el: 'arcane', stat: '−14% CD · Crit' },
        { name: 'Duneshadow',      tier: 4, el: 'sand',   stat: 'Dodge +20% · Blind' },
        { name: 'Nightblade Silk', tier: 4, el: 'shadow', stat: 'Crit +22% · Lifesteal' },
        { name: 'Crimson Viper',   tier: 5, el: 'venom',  stat: 'DMG +270 · Lethal DoT' },
        { name: 'Abyssal Eclipse', tier: 5, el: 'blood',  stat: 'Crit DMG +65% · Rift' },
      ],
      weapons: [
        ['Rusty Shiv', 'Daggers', 'assassin', 'earth'], ['Street Knives', 'Daggers', 'assassin', 'gale'],
        ['Twin Dirk', 'Daggers', 'assassin', 'shadow'], ['Notched Shortsword', '1H Weapon', 'nightblade', 'earth'],
        ['Apprentice Fang', 'Daggers', 'assassin', 'venom'],
        ['Steel Stilettos', 'Daggers', 'assassin', 'gale'], ['Poisoned Kris', 'Daggers', 'assassin', 'venom'],
        ['Hunter Blade', '1H Weapon', 'nightblade', 'sand'], ['Dusk Fang', 'Daggers', 'assassin', 'shadow'],
        ['Tidecut Knife', 'Daggers', 'assassin', 'tide'],
        ['Cobalt Twinfangs', 'Daggers', 'assassin', 'tide'], ['Frostbite Shivs', 'Daggers', 'assassin', 'frost'],
        ['Stormedge Rapier', '1H Weapon', 'nightblade', 'storm'], ['Venomspike Daggers', 'Daggers', 'assassin', 'venom'],
        ['Sandviper Blades', 'Daggers', 'assassin', 'sand'],
        ['Violet Shadowblades', 'Daggers', 'assassin', 'shadow'], ['Arcane Cutlass', '1H Weapon', 'nightblade', 'arcane'],
        ['Bloodkiss Twinfangs', 'Daggers', 'assassin', 'blood'], ['Glacier Dirks', 'Daggers', 'assassin', 'frost'],
        ['Emberthorn Knives', 'Daggers', 'assassin', 'ember'],
        ['Nightfang Twinblades', 'Daggers', 'assassin', 'shadow'], ['Dunecrown Scimitar', '1H Weapon', 'nightblade', 'sand'],
        ['Rimefang Stilettos', 'Daggers', 'assassin', 'frost'], ['Stormcall Saber', '1H Weapon', 'nightblade', 'storm'],
        ['Dawnedge Daggers', 'Daggers', 'assassin', 'dawn'],
        ['Mythic Crimson Fangs', 'Daggers', 'assassin', 'blood'], ['Abyssal Nightblade', '1H Weapon', 'nightblade', 'shadow'],
        ['Sovereign Venomkiss', 'Daggers', 'assassin', 'venom'], ['Ashwing Rippers', 'Daggers', 'assassin', 'ember'],
        ['Voidstep Eternity', '1H Weapon', 'nightblade', 'arcane'],
      ],
    },
    scout: {
      name: 'Archer',
      armorClass: 'Cloth',
      sets: [
        { name: 'Scout Tunic',     tier: 0, el: 'gale',   stat: 'MS +5%' },
        { name: 'Woven Stalker',   tier: 0, el: 'sand',   stat: 'DMG +9' },
        { name: 'Greenwood Vest',  tier: 1, el: 'venom',  stat: 'Crit +6% · Poison' },
        { name: 'Gale Strider',    tier: 1, el: 'gale',   stat: 'AS +10% · MS +6%' },
        { name: 'Cobalt Marksman', tier: 2, el: 'tide',   stat: 'Reach +14% · AS' },
        { name: 'Frostquiver',     tier: 2, el: 'frost',  stat: 'Slow +24% · Crit' },
        { name: 'Stormtracker',    tier: 3, el: 'storm',  stat: 'Chain Lightning' },
        { name: 'Emberfletch',     tier: 3, el: 'ember',  stat: 'Burn Arrows' },
        { name: 'Beastmaster Mantle', tier: 4, el: 'sand', stat: 'Pets +40% DMG' },
        { name: 'Sunhawk Deadeye', tier: 4, el: 'dawn',   stat: 'Crit DMG +45%' },
        { name: 'Crimson Tempest', tier: 5, el: 'storm',  stat: 'AS +38% · Overload' },
        { name: 'Mythic Nighthunter', tier: 5, el: 'shadow', stat: 'DMG +275 · Pierce' },
      ],
      weapons: [
        ['Light Crossbow', 'Crossbow', 'beastmaster', 'earth'], ['Short Training Bow', 'Shortbow', 'sharpshooter', 'gale'],
        ['Yew Longbow', 'Longbow', 'sharpshooter', 'earth'], ['Iron Repeater', 'Crossbow', 'beastmaster', 'sand'],
        ['Hunting Shortbow', 'Shortbow', 'sharpshooter', 'venom'],
        ['Ranger Crossbow', 'Crossbow', 'beastmaster', 'gale'], ['Briar Shortbow', 'Shortbow', 'sharpshooter', 'venom'],
        ['Stout Longbow', 'Longbow', 'sharpshooter', 'earth'], ['Ash Repeater', 'Crossbow', 'beastmaster', 'ember'],
        ['Windstring Bow', 'Shortbow', 'sharpshooter', 'gale'],
        ['Cobalt Arbalest', 'Crossbow', 'beastmaster', 'tide'], ['Glacier Longbow', 'Longbow', 'sharpshooter', 'frost'],
        ['Stormbolt Shortbow', 'Shortbow', 'sharpshooter', 'storm'], ['Venomstring Crossbow', 'Crossbow', 'beastmaster', 'venom'],
        ['Sandwind Longbow', 'Longbow', 'sharpshooter', 'sand'],
        ['Violet Arbalest', 'Crossbow', 'beastmaster', 'arcane'], ['Emberfang Longbow', 'Longbow', 'sharpshooter', 'ember'],
        ['Shadowstring Shortbow', 'Shortbow', 'sharpshooter', 'shadow'], ['Tidecall Crossbow', 'Crossbow', 'beastmaster', 'tide'],
        ['Bloodthorn Longbow', 'Longbow', 'sharpshooter', 'blood'],
        ['Wyrmpiercer Crossbow', 'Crossbow', 'beastmaster', 'ember'], ['Tempest Longbow', 'Longbow', 'sharpshooter', 'storm'],
        ['Rimefang Arbalest', 'Crossbow', 'beastmaster', 'frost'], ['Dunecrown Shortbow', 'Shortbow', 'sharpshooter', 'sand'],
        ['Dawnstring Longbow', 'Longbow', 'sharpshooter', 'dawn'],
        ['Mythic Stormhawk', 'Longbow', 'sharpshooter', 'storm'], ['Crimson Beastfang', 'Crossbow', 'beastmaster', 'blood'],
        ['Abyssal Deadeye', 'Longbow', 'sharpshooter', 'shadow'], ['Sovereign Galebow', 'Shortbow', 'sharpshooter', 'gale'],
        ['Eternity Ashbolt', 'Crossbow', 'beastmaster', 'ember'],
      ],
    },
    sentinel: {
      name: 'Mage',
      armorClass: 'Cloth',
      sets: [
        { name: 'Novice Robes',    tier: 0, el: 'arcane', stat: 'CD −4%' },
        { name: 'Apprentice Silk', tier: 0, el: 'ember',  stat: 'DMG +10' },
        { name: 'Tideweave Vest',  tier: 1, el: 'tide',   stat: 'DMG +20 · Splash' },
        { name: 'Stormcloth',      tier: 1, el: 'storm',  stat: 'Chain +10%' },
        { name: 'Cobalt Magister', tier: 2, el: 'frost',  stat: 'Chill +28% · DMG' },
        { name: 'Emberweaver',     tier: 2, el: 'ember',  stat: 'Burn +16% · CD' },
        { name: 'Archmage Raiment',tier: 3, el: 'arcane', stat: 'CD −18% · DMG' },
        { name: 'Tempest Mantle',  tier: 3, el: 'storm',  stat: 'Overload +22%' },
        { name: 'Runewing Regalia',tier: 4, el: 'arcane', stat: 'Echo Cast · +150 DMG' },
        { name: 'Rimeheart Vest',  tier: 4, el: 'frost',  stat: 'Shatter +65% Crit' },
        { name: 'Crimson Astral',  tier: 5, el: 'blood',  stat: 'Spell Lifesteal +6%' },
        { name: 'Sovereign Abyss', tier: 5, el: 'shadow', stat: 'DMG +310 · Rift Cast' },
      ],
      weapons: [
        ['Oak Wand', 'Wand', 'archmage', 'earth'], ['Apprentice Staff', 'Staff', 'archmage', 'arcane'],
        ['Twig of Sparks', 'Wand', 'archmage', 'storm'], ['Frostpine Staff', 'Staff', 'archmage', 'frost'],
        ['Ember Wand', 'Wand', 'archmage', 'ember'],
        ['Rune Wand', 'Wand', 'archmage', 'arcane'], ['Tidewood Staff', 'Staff', 'archmage', 'tide'],
        ['Briar Wand', 'Wand', 'archmage', 'venom'], ['Galebranch Staff', 'Staff', 'archmage', 'gale'],
        ['Sunfire Wand', 'Wand', 'archmage', 'ember'],
        ['Sapphire Focus Staff', 'Staff', 'archmage', 'frost'], ['Cobalt Stormwand', 'Wand', 'archmage', 'storm'],
        ['Sandglass Staff', 'Staff', 'archmage', 'sand'], ['Glacier Wand', 'Wand', 'archmage', 'frost'],
        ['Tidecaller Staff', 'Staff', 'archmage', 'tide'],
        ['Archmage Staff', 'Staff', 'archmage', 'arcane'], ['Shadowheart Wand', 'Wand', 'archmage', 'shadow'],
        ['Pyroclasm Staff', 'Staff', 'archmage', 'ember'], ['Tempest Wand', 'Wand', 'archmage', 'storm'],
        ['Bloodrune Staff', 'Staff', 'archmage', 'blood'],
        ['Celestial Dragonstaff', 'Staff', 'archmage', 'arcane'], ['Inferno Phoenix Wand', 'Wand', 'archmage', 'ember'],
        ['Rimefang Greatstaff', 'Staff', 'archmage', 'frost'], ['Stormcall Scepter', 'Wand', 'archmage', 'storm'],
        ['Dunecrown Staff', 'Staff', 'archmage', 'sand'],
        ['Mythic Voidstar', 'Staff', 'archmage', 'shadow'], ['Crimson Dawnwand', 'Wand', 'archmage', 'blood'],
        ['Sovereign Astralstaff', 'Staff', 'archmage', 'arcane'], ['Ashwing Cataclysm', 'Staff', 'archmage', 'ember'],
        ['Eternity Frostcrown', 'Wand', 'archmage', 'frost'],
      ],
    },
  };

  function buildDatabase() {
    const sets = {};
    const armor = {};
    const weapons = {};
    for (const [heroId, spec] of Object.entries(HERO_SPECS)) {
      sets[heroId] = [];
      armor[heroId] = [];
      weapons[heroId] = [];

      // 12 named sets × 5 armor slots = 60 unique armor pieces per hero (ALL tiers have unique set bonuses & independent 3D visuals!)
      spec.sets.forEach((s, si) => {
        const setId = `${heroId}_set_${si}`;
        const el = ELEMENTS[s.el];
        const mult = TIER_MULT[s.tier];
        const vfx = s.tier >= 4 ? VFX_BY_ELEMENT[s.el] : null;
        const visual = ELEMENT_VISUALS[s.el] || ELEMENT_VISUALS.earth;
        const bonuses = {
          2: `${el.bonus2} (${s.stat.split('·')[0].trim()})`,
          3: el.bonus3,
          5: `${s.name} Mastery: ${el.bonus5}`,
        };
        sets[heroId].push({
          id: setId,
          name: s.name,
          heroId,
          armorClass: spec.armorClass,
          tier: s.tier,
          tierName: TIERS[s.tier],
          color: TIER_HUES[s.tier], // Tooltip/UI rarity color ONLY
          visual,                   // Independent physical 3D armor color
          element: s.el,
          elementLabel: el.label,
          stat: s.stat,
          bonuses,
          vfx,
        });
        for (const slot of ARMOR_SLOTS) {
          armor[heroId].push({
            id: `${setId}_slot_${slot}`,
            setId,
            setName: s.name,
            name: `${s.name} ${SLOT_NAMES[slot]}`,
            heroId,
            slot,
            armorClass: spec.armorClass,
            tier: s.tier,
            tierName: TIERS[s.tier],
            color: TIER_HUES[s.tier], // Tooltip/UI rarity color ONLY
            visual,                   // Independent physical 3D armor color
            element: s.el,
            power: Math.round((slot === 1 ? 18 : 10) * mult),
            uniqueStat: s.stat,
            bonuses,
            vfx,
          });
        }
      });

      // 30 unique weapons per hero (5 per tier × 6 rarity tiers), mapped to real CC0 KayKit weapon GLBs
      spec.weapons.forEach(([wName, weaponType, reqSpec, elKey], wi) => {
        const tier = Math.min(5, Math.floor(wi / 5));
        const mult = TIER_MULT[tier];
        const el = ELEMENTS[elKey];
        const vfx = tier >= 4 ? VFX_BY_ELEMENT[elKey] : null;
        const visual = ELEMENT_VISUALS[elKey] || ELEMENT_VISUALS.earth;
        const model = weaponModelFor(weaponType, tier, elKey);
        weapons[heroId].push({
          id: `${heroId}_wep_${wi}`,
          name: wName,
          heroId,
          slot: 0,
          weaponType,
          spec: reqSpec,
          tier,
          tierName: TIERS[tier],
          color: TIER_HUES[tier], // Tooltip/UI rarity color ONLY
          visual,                 // Independent physical 3D weapon color
          model,                  // { main: 'models/weapons/*.glb', off: 'models/weapons/*.glb' | null }
          element: elKey,
          elementLabel: el.label,
          damage: Math.round(14 * mult + (wi % 5) * Math.max(1, tier)),
          bonus: tier >= 4 ? el.bonus5 : tier >= 2 ? el.bonus3 : el.bonus2,
          vfx,
        });
      });
    }
    return { sets, armor, weapons };
  }

  const DB = buildDatabase();

  function evaluateSetBonuses(hero) {
    const counts = {};
    for (const item of hero?.bag || []) {
      if (item.worn && item.setId) counts[item.setId] = (counts[item.setId] || 0) + 1;
    }
    const active = [];
    const heroSets = DB.sets[hero?.loadout] || [];
    for (const [setId, count] of Object.entries(counts)) {
      const def = heroSets.find(s => s.id === setId);
      if (!def) continue;
      const unlocked = [];
      if (count >= 2) unlocked.push({ pieces: 2, text: def.bonuses[2] });
      if (count >= 3) unlocked.push({ pieces: 3, text: def.bonuses[3] });
      if (count >= 5) unlocked.push({ pieces: 5, text: def.bonuses[5] });
      if (unlocked.length) active.push({ setId, name: def.name, count, color: def.color, element: def.element, unlocked, vfx: count >= 5 ? def.vfx : null });
    }
    return active;
  }

  function rollSetPiece(hero, tier, random = Math.random) {
    const pool = (DB.armor[hero?.loadout] || []).filter(i => i.tier === tier);
    return pool.length ? { ...pool[Math.floor(random() * pool.length) % pool.length] } : null;
  }

  function rollWeapon(hero, tier, allowedTypes, random = Math.random) {
    let pool = (DB.weapons[hero?.loadout] || []).filter(i => i.tier === tier);
    if (allowedTypes && allowedTypes.length) {
      const filtered = pool.filter(i => allowedTypes.includes(i.weaponType));
      if (filtered.length) pool = filtered;
    }
    return pool.length ? { ...pool[Math.floor(random() * pool.length) % pool.length] } : null;
  }

  const api = {
    TIERS, TIER_HUES, TIER_MULT, ELEMENTS, ELEMENT_VISUALS, VFX_BY_ELEMENT, weaponModelFor,
    sets: DB.sets, armor: DB.armor, weapons: DB.weapons,
    evaluateSetBonuses, rollSetPiece, rollWeapon,
  };
  root.GearDB = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
