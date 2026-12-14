# World map prop models

All 55 battlefield props are Quaternius low-poly GLBs, released **CC0 1.0**
(public domain): https://creativecommons.org/publicdomain/zero/1.0/
Creator: [Quaternius](https://quaternius.com).

They were downloaded from the
[trebeljahr/quaternius-showcase](https://github.com/trebeljahr/quaternius-showcase)
conversion mirror, which republishes the original packs as GLBs under
`public/glb/<pack>/<file>`. Mirror base:
`https://github.com/trebeljahr/quaternius-showcase/blob/main/public/glb/`

Installed files were byte-identical to the staged mirror downloads; no geometry
was edited. `map-assets.js` merges each GLB into one vertex-coloured toon body
(plus an unlit glow shell for windows/fire/lava) at load time, then scales,
tints, washes and shades it per battlefield at runtime.

## `nature/`

| Local file | Source file | Pack |
| --- | --- | --- |
| `Tree1.glb` | `Tree1.glb` | `simple_nature_pack` |
| `Tree2.glb` | `Tree2.glb` | `simple_nature_pack` |
| `Tree3.glb` | `Tree3.glb` | `simple_nature_pack` |
| `Tree4.glb` | `Tree4.glb` | `simple_nature_pack` |
| `Bush1.glb` | `Bush1.glb` | `simple_nature_pack` |
| `Bush2.glb` | `Bush2.glb` | `simple_nature_pack` |
| `Bush3.glb` | `Bush3.glb` | `simple_nature_pack` |
| `Rock1.glb` | `Rock1.glb` | `simple_nature_pack` |
| `Rock2.glb` | `Rock2.glb` | `simple_nature_pack` |
| `Rock3.glb` | `Rock3.glb` | `simple_nature_pack` |
| `Flower1.glb` | `Flower_1.glb` | `crops_pack` |
| `Flower2.glb` | `Flower_2.glb` | `crops_pack` |
| `Cactus1.glb` | `Cactus_1.glb` | `crops_pack` |
| `Cactus2.glb` | `Cactus_2.glb` | `crops_pack` |
| `PalmTree.glb` | `PalmTree_4.glb` | `crops_pack` |
| `PineTree.glb` | `Resource_PineTree.glb` | `real_time_strategy_pack` |
| `MountainGroup.glb` | `Mountain_Group_1.glb` | `real_time_strategy_pack` |
| `MountainSingle.glb` | `Mountain_Single.glb` | `real_time_strategy_pack` |

## `village/`

| Local file | Source file | Pack |
| --- | --- | --- |
| `House1.glb` | `House_1.glb` | `medieval_village_pack` |
| `House2.glb` | `House_2.glb` | `medieval_village_pack` |
| `House3.glb` | `House_3.glb` | `medieval_village_pack` |
| `House4.glb` | `House_4.glb` | `medieval_village_pack` |
| `Inn.glb` | `Inn.glb` | `medieval_village_pack` |
| `Well.glb` | `Well.glb` | `medieval_village_pack` |
| `MarketStand.glb` | `MarketStand_1.glb` | `medieval_village_pack` |
| `Blacksmith.glb` | `Blacksmith.glb` | `medieval_village_pack` |
| `Sawmill.glb` | `Sawmill.glb` | `medieval_village_pack` |
| `Fence.glb` | `Fence.glb` | `medieval_village_pack` |
| `Cart.glb` | `Cart.glb` | `medieval_village_pack` |
| `Barrel.glb` | `Barrel.glb` | `medieval_village_pack` |
| `Crate.glb` | `Crate.glb` | `medieval_village_pack` |
| `Bonfire.glb` | `Bonfire_Lit.glb` | `medieval_village_pack` |
| `Windmill.glb` | `Windmill_FirstAge.glb` | `real_time_strategy_pack` |

## `city/`

| Local file | Source file | Pack |
| --- | --- | --- |
| `Building1.glb` | `1Story_GableRoof_Mat.glb` | `buildings_pack_3` |
| `Building2.glb` | `2Story_Mat.glb` | `buildings_pack_3` |
| `Building3.glb` | `3Story_Slim_Mat.glb` | `buildings_pack_3` |
| `Building4.glb` | `4Story_Wide_2Doors_Mat.glb` | `buildings_pack_3` |
| `BellTower.glb` | `Bell_Tower.glb` | `medieval_village_pack` |

## `castle/`

| Local file | Source file | Pack |
| --- | --- | --- |
| `LargeTower.glb` | `LargeSimpleTower.glb` | `modular_medieval_buildings_pack` |
| `Watchtower.glb` | `Watchtower.glb` | `modular_medieval_buildings_pack` |
| `Wall.glb` | `Wall.glb` | `modular_medieval_buildings_pack` |
| `WindowGothic.glb` | `WindowGothic.glb` | `modular_medieval_buildings_pack` |
| `Banner.glb` | `Banner.glb` | `modular_medieval_buildings_pack` |
| `Column.glb` | `Column.glb` | `modular_dungeon_pack` |
| `ColumnBroken.glb` | `Column_Broken.glb` | `modular_dungeon_pack` |
| `Torch.glb` | `Torch.glb` | `modular_dungeon_pack` |

## `desert/`, `storm/`, `winter/`, `forge/`

| Local file | Source file | Pack |
| --- | --- | --- |
| `desert/Temple.glb` | `Temple_FirstAge_Level1.glb` | `real_time_strategy_pack` |
| `desert/Shrine.glb` | `Temple_SecondAge_Level1.glb` | `real_time_strategy_pack` |
| `desert/HouseA.glb` | `Houses_SecondAge_2_Level2.glb` | `real_time_strategy_pack` |
| `storm/Dock.glb` | `Dock_Long.glb` | `cute_fish_pack` |
| `storm/VikingBoat.glb` | `Viking_boat.glb` | `ships_pack` |
| `winter/Crystal1.glb` | `Crystal1.glb` | `rpg_items_pack` |
| `winter/Crystal3.glb` | `Crystal3.glb` | `rpg_items_pack` |
| `winter/Crystal5.glb` | `Crystal5.glb` | `rpg_items_pack` |
| `forge/Mine.glb` | `Mine.glb` | `real_time_strategy_pack` |

If a file fails to load, `maps.js` uses procedural scenery for core
structures and skips optional decorations where needed.
