# Enemy and dragon replacement models

## Original regional creatures

ThornBoar, FireWolf, FireGolem, SunScorpion, TideCrab, GlacierStag and DuskBat
are original Dragonknight meshes, vertex colours, skeletons and actions made
with `tools/forge_creatures.py` in Blender 4.5. Editable scenes are in
`art/creatures/`. Each GLB has Idle, Walk, Attack and Death clips.

## Third-party assets

The following external assets are **CC0 1.0**:
https://creativecommons.org/publicdomain/zero/1.0/

| File | Creator / original asset | Downloaded GLB / conversion |
| --- | --- | --- |
| `Wolf.glb` | Quaternius, [Ultimate Animated Animal Pack](https://quaternius.com/packs/ultimateanimatedanimals.html), `glTF/Wolf.gltf` | [Quaternius showcase conversion](https://github.com/trebeljahr/quaternius-showcase/blob/main/public/glb/animals_pack/Wolf.glb) |
| `Orc.glb` | Quaternius, [Ultimate Monsters](https://quaternius.com/packs/ultimatemonsters.html), `Big/glTF/Orc.gltf` | [jevfire conversion](https://github.com/kikoncuo/jevfire/blob/main/web/public/assets/orc.glb) and [provenance](https://github.com/kikoncuo/jevfire/blob/main/web/ASSETS.md) |
| `Monster.glb` | Quaternius, [Ultimate Monsters](https://quaternius.com/packs/ultimatemonsters.html) | [Liminal conversion](https://github.com/yerdaulet-damir/liminal/blob/main/client/public/models/monster.glb) and [provenance](https://github.com/yerdaulet-damir/liminal/blob/main/ASSETS.md) |
| `Dragon.glb` | Quaternius, [Animated Monster Pack](https://quaternius.com/packs/animatedmonster.html), animated dragon | [Quaternius GLB conversion](https://huggingface.co/datasets/codepawl/quaternius-glb/blob/main/engine/animatedmonster__Dragon/animatedmonster__Dragon.glb) |
| `DragonEvolved.glb` | Quaternius, [Ultimate Monsters dragon evolved](https://poly.pizza/m/LlwD0QNUPj), uploaded by Quaternius | [Creator-uploaded Poly Pizza GLB](https://static.poly.pizza/90ed3740-d8c4-4910-88ce-ac2ed426022d.glb) |
| `PolarBear.glb` | 3D Assets, [polar bear (Arctic and Polar Animals)](https://3dassets.dev/assets/polar-tundra-and-alpine-fauna-polar-bear-5e6deeb2) | [Creator-hosted GLB](https://cdn.3dassets.dev/assets/6053/v1/model.glb) |
| `PolarBearDetailed.glb` | 3D Assets, [Polar Bear (Realistic Wild Animals HD)](https://3dassets.dev/assets/exotic-wildlife-hd-polar-bear-db2f86b3) | [Creator-hosted GLB](https://cdn.3dassets.dev/assets/30204/v1/model.glb) |
| `Bear.glb` | 3D Assets, [Grizzly bear (Realistic Wild Animals HD)](https://3dassets.dev/assets/exotic-wildlife-hd-grizzly-bear-0638d906) | [Creator-hosted GLB](https://cdn.3dassets.dev/assets/30206/v1/model.glb) |
| `OrcWarrior.glb` | Quaternius, [Orc with authored weapon](https://poly.pizza/m/5vO2YJsPEf), Ultimate Monsters | [Creator-uploaded GLB](https://static.poly.pizza/52a479b3-a635-4a23-92cb-6697eaa5eed5.glb) |
| `../../world/living/Stag.glb` | Quaternius, Ultimate Animated Animal Pack | [Showcase conversion](https://github.com/trebeljahr/quaternius-showcase/blob/main/public/glb/animals_pack/Stag.glb) |

Quaternius' public original Google Drive folders were inspected for the named
source assets, but individual files returned a temporary download quota error.
The listed conversions are mirrors with declared CC0 original provenance, not
creator-hosted downloads. The grizzly bear is creator-hosted but has **no rig or
animations**; its subtle sway is generated in the game. The original polar
bear and the older detailed polar bear are retained for reference, while the
grizzly bear and the separately-materialed, armed orc are the active models.
Ash and ice share one rigged dragon with separate material palettes; Inferno
uses the larger Dragon Evolved rig. Model geometry
is not edited; scaling, tint and toon shading happen at runtime. If a new GLB
cannot load, gameplay falls back to the previous procedural or KayKit model.
