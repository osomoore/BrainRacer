# Horse sandbox assets

Both models are distributed under CC0 1.0 and can be used, modified, and redistributed without attribution. Keep this file with the binaries as provenance.

## Quaternius / Poly Pizza horse

- Source: [Poly Pizza model page](https://poly.pizza/m/qvTrSG9pZF)
- Creator: Quaternius
- License shown on the source page: Public Domain (CC0 1.0)
- Local file: `quaternius.glb`
- Downloaded from the model's Poly Pizza static GLB preview URL: `https://static.poly.pizza/d37dbc87-ca61-4b2c-a2da-d2f0c4240bef.glb`
- Source page labels the model Animated and advertises FBX/GLTF formats.
- GLB v2; 2,182 triangles; 68 nodes; 8 PBR materials.
- Raw mesh orientation: Z-up; the model faces −Y (front leg IK target nodes are at negative Y; hind leg targets are positive Y). Raw bounds are approximately X ±0.0070, Y −0.0345..+0.0222, Z −0.0001..+0.0481; the GLB scene transforms the source to Y-up and +Z-forward.
- Skeleton is rooted at `AnimalArmature`; includes named neck, head, ear, front/rear leg and tail bones, along with IK/pole-target helper nodes.
- Animation clips (26): `Attack_Headbutt`, `Attack_Kick`, `Death`, `Eating`, `Gallop_Jump`, `Gallop`, `Idle_HitReact_Left`, `Idle_HitReact_Right`, `Jump_toIdle`, `Walk`, `Idle_Headlow`, `Idle_2`, `Idle`, `AnimalArmature|Attack_Headbutt`, `AnimalArmature|Attack_Kick`, `AnimalArmature|Death`, `AnimalArmature|Eating`, `AnimalArmature|Gallop`, `AnimalArmature|Gallop_Jump`, `AnimalArmature|Idle`, `AnimalArmature|Idle_2`, `AnimalArmature|Idle_Headlow`, `AnimalArmature|Idle_HitReact_Left`, `AnimalArmature|Idle_HitReact_Right`, `AnimalArmature|Jump_toIdle`, `AnimalArmature|Walk`.
- PBR base color factors (linear RGBA): Main `(0.1568, 0.0713, 0.0256, 1)`, Hair `(0.0317, 0.0317, 0.0317, 1)`, Main_Dark `(0.0885, 0.0419, 0.0165, 1)`, Muzzle `(0.0376, 0.0275, 0.0154, 1)`, Hooves `(0.1178, 0.1054, 0.0872, 1)`, Main_Light `(0.2611, 0.1163, 0.0402, 1)`, Eye_Black `(0.0072, 0.0072, 0.0072, 1)`, Eye_White `(0.3895, 0.3895, 0.3895, 1)`.

## KernelCAD horse

- Source: [KernelCAD catalog horse](https://kernelcad.com/catalog/characters/horse/)
- License shown on the source page: CC0 1.0 (the page links to [Creative Commons CC0](https://creativecommons.org/publicdomain/zero/1.0/)).
- Local file: `kernelcad.glb`
- Downloaded using the source page's “Download GLB · Default” link (default preset).
- GLB v2; 620 triangles (also stated by the catalog); one material named `kernelcad-palette`; no baked animation clips.
- The source describes it as a rigged model with 11 pivots. Actual GLB includes the named pivot nodes `pivot:neck-raise`, `pivot:poll`, `pivot:tail-swish`, plus `pivot:front-left-hip`, `pivot:front-left-knee`, `pivot:front-right-hip`, `pivot:front-right-knee`, `pivot:back-left-hip`, `pivot:back-left-knee`, `pivot:back-right-hip`, and `pivot:back-right-knee`. It is poseable, but the GLB has no animation clips.
- Raw mesh orientation: Z-up; forward is −Y. Mesh bounds confirm the face/head/forelock at negative Y, tail at positive Y, front legs at negative Y and hind legs at positive Y. Bounds are X −277..277 mm, Y −1620..1054 mm, Z −1..2111 mm. The GLB scene transforms the source to Y-up and +Z-forward and scales millimetres to metres (catalog dimensions approximately 0.554 × 2.111 × 2.674 m).
- The GLB has a single palette material with no constant base color factor; its color data is provided through the mesh attributes. Published default knobs: coat `#8a5a34`, mane/tail `#2e221a`, hooves `#3a3330`, saddle `#5a3020`, face blaze `#f2efe8`; saddle and blaze default to enabled. Catalog also provides white, black, and palomino presets.

Technical values above were inspected directly from the local GLB JSON chunks and compared with the vendor catalog pages. Triangle counts count indexed triangle primitives.
