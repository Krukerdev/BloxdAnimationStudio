# Blockbench export

**Export → Blockbench model** turns the current scene into a native Blockbench project (`.bbmodel`, Generic Model). The file holds real geometry and all of its textures, so it works offline and on another computer. The export runs in the browser and never changes the scene.

## Use it

1. Press **Export**, then **Blockbench model**.
2. Name the model and choose what to export: the entire environment, the selected objects, or the selected block area (from the Zone tool).
3. Untick categories you do not need.
4. Press **Export .bbmodel**. In Blockbench, use **File › Open Model**.

| Block faces | Result | Blockbench |
|---|---|---|
| **Merged** (default) | Flat areas become large faces whose texture repeats once per block. Small files. | 5.1 or newer |
| **One per block side** | Every visible block side is its own face with its own UVs. Heavier, but each side can be edited or retextured alone. | 5.0 or newer |

In Blockbench 5.0 a merged file opens with the right shape, but that version does not repeat textures on merged faces. Blockbench 4 is not supported.

## What is in the file

- **Scale:** 16 Blockbench units per block. Axes and origin are the same as in the studio (Y up).
- **Folders:** `Terrain` by material, `Buildings › House 1 › Walls / Roof / Windows / Doors…`, `Vegetation › Trees › Maple tree 1`, `Water`, `Prefabs & schematics` by name, `Objects`, `Characters`. Large worlds are divided into named areas such as `Grass x-64 z32`; more than 120 trees are grouped by area.
- **Visible faces only.** Faces between solid blocks are left out. A building keeps its sides closed where it touches the ground, so it can be moved away.
- **Characters** keep their current pose and one folder per joint with the pivot in the joint, so they can be animated in Blockbench.
- **Textures** are embedded PNGs, including custom block textures and imported images. Tints and opacity are painted into the embedded copy.

## Limits

- **Water** is a still, see-through surface with a painted texture. Waves, reflections and refraction are a studio shader. Animated block textures (lava, portals) keep the frame that is showing.
- **Lights, particles, skybox, fog and camera** are not geometry and are not exported. The dialog lists lights and particles it left out.
- **Shading differs.** Blockbench has no sun, shadows or metallic reflections, so metal armour looks lighter there.
- **Animation is not exported.** Objects and characters keep the pose at the playhead.
- **Folder names are a best guess** for blocks placed by hand. Prefabs and schematics placed with this version keep their own name and cells.
- **Objects under an unevenly scaled parent** can be skewed, which Blockbench folders cannot express. The shape is kept, but that folder has no rotation of its own.
- **Very large worlds** open slowly in Blockbench. Export a block area, or leave categories out, if editing feels heavy.

## Tested

Each environment was exported through the dialog and opened with **File › Open Model** in Blockbench 5.2.4 (web build made from the official source, software-rendered Chromium). The same rays were then shot through the studio scene and the opened Blockbench model, from above and below, and distances and texture colours compared.

| Environment | Blocks | File | Faces | Rays that hit, both sides equal | Export |
|---|---:|---:|---:|---:|---:|
| Flat ground with 297 block types | 4,905 | 1.4 MB | 8,225 | 1,332 of 1,350 (2 colour differences) | 1.9 s |
| House: walls, windows, doors, stair roof, details | 1,459 | 206 KB | 1,488 | 976 of 1,350 | 0.7 s |
| Generated mountains | 57,605 | 4.9 MB | 35,078 | 298 of 390 | 1.7 s |
| Trees and plants (86 trees) | 13,354 | 2.3 MB | 16,678 | 436 of 750 (6 colour differences) | 1.5 s |
| Ponds, waterfall, lava | 7,073 | 43 KB | 231 | 952 of 1,050 (2 colour differences) | 0.4 s |
| Custom block textures, imported images | 532 | 21 KB | 60 | 1,164 of 1,350 | 0.5 s |
| Two imported schematics and a large house prefab | 22,909 | 6.9 MB | 44,600 | 417 of 900 | 0.7 s |
| Posed characters, tools, imported GLB, voxel model, rotated objects | 256 | 139 KB | 748 | 2,315 of 3,750 | 0.6 s |
| Large generated world (2,686 trees) | 338,715 | 31.1 MB | 219,309 | 61 of 90 | 3.9 s |

The remaining rays passed through empty space in both apps.

No ray missed a surface or hit one at a different distance (tolerance 0.02 block). The colour differences are animated texture frames and two kinds of glass sharing one plane. No texture failed to load, and the project data and undo history were the same before and after every export.

Also checked: files opened with the network off; three environments with one face per block side; the house, custom texture and object files in Blockbench 5.0.7 and 5.1.4; a keyframed shoulder on an exported character, saved by Blockbench and opened again.

Not tested: the installed Blockbench desktop app, and a computer with a real graphics card.

The automatic checks are `tests/bbmodel-unit.mjs` and `tests/bbmodel-browser.mjs` (part of `npm run test:all`). They do not start Blockbench.
