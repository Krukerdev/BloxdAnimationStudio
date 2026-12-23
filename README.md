# Bloxd Studio Plus 5.2

A local, browser-based Bloxd animation **and filmmaking** studio. Version 5.2 improves production aspect/resolution settings, preview composition guides, film transitions and the integrated portable Thumbnail Studio while retaining the existing 3D animation, multiscene film editor, local audiovisual export and scripting API 5.0. See [the v5.2 implementation report](V5.2-REPORT.md) for tested scope and limitations.

**Working-branch review build — not merged, published or deployed.** The public website below does not automatically include these changes.

## New in 5.2 — production formats and Thumbnail Studio

- **Project format:** landscape 16:9, portrait 9:16, square 1:1, ultrawide 21:9 and custom output dimensions, with Full HD, 4K, portrait 4K and other presets. Settings are saved in the existing project film record and mirrored into the default export size until an independent export size is selected.
- **Composition guides:** center, thirds and safe-area guides are visible only in the Video Editor preview. They are never drawn into the export. Changing aspect preserves camera keys; inspect the composition and manually adjust camera keyframes where required.
- **Thumbnail Studio:** editable image/text/shape layers; layer reorder, duplicate, rename, hide and lock; transform, typography, outlines/shadow, non-destructive image masks, basic image adjustments, canvas sizing/background, local and portable `.bthumb.json` save/open, PNG and adjustable-quality JPEG export.
- **Film transitions:** functional zoom, slide and flash transitions augment cuts, dissolves, black/white fades and wipes.
- **Version/data compatibility:** older v5 film projects infer their aspect from stored pixel dimensions. Existing project files remain JSON-compatible and no scene camera keys are rewritten.
- **Scope:** graph editor, independent multi-camera system, auto camera reframing, advanced selection/paint and thumbnail projects embedded into the main production remain unimplemented. Read [the update report](V5.2-REPORT.md) and [Thumbnail Studio guide](THUMBNAIL-STUDIO.md) for full details.

### Blockbench export

**Export → Blockbench model** saves the environment as a native, editable `.bbmodel` file with its textures inside: terrain, buildings, trees, water, prefabs, imported schematics, custom textures, placed objects and posed characters. Open it with **File › Open Model** in Blockbench 5 and add your own animated characters. Lights, particles, skybox and camera are not geometry and stay in the studio. See [the Blockbench export guide](BLOCKBENCH-EXPORT.md) for options, limits and test results.

## New in 5.0 — from scenes to a finished film

- **Scenes:** create, rename, duplicate, confirmed delete, reorder, preview and thumbnail independent scenes. Scene animation, appearance, world, assets, settings and Code Editor source save together in one version-5 project; old scene projects migrate safely.
- **Video Editor:** real animated scene clips, reusable source trims, split/move/duplicate/delete, multiselection, snapping, track moves/order/mute/solo, track-local insert/ripple, undo/redo, zoom/scroll and frame transport. Source edits update every reuse; shortened sources hold their last frame rather than silently changing cuts.
- **Sound and picture:** local music/dialogue/SFX with waveforms, source trim, volume and fades; local video/image layers; microphone capture where supported. **New film video imports are picture only: import their sound separately.**
- **Titles and effects:** editable titles/subtitles/credits and shapes; actual dissolves, black/white fades and wipes; opacity, brightness, contrast, saturation, exposure, tint and blur in preview and export.
- **Export film:** genuine feature-detected MP4/H.264 or WebM, native frame timestamps plus a real-time fallback, stereo mix, aspect/resolution/FPS/bitrate controls, progress, cancel and retained results. Preview quality is separate from final resolution. High-resolution options remain hardware-dependent.
- **Code API 5.0:** expanded scene, appearance/skin/armor, prop/light, material, part-pose, camera, group and settings APIs; registered-method completion, indent formatting and located errors. The interpreter remains restricted; film edits are outside it. Deterministic generation supports more scene data but is **not lossless project serialization**.
- **Local resource bounds:** one borrowed studio renderer for film, two source runtimes, bounded frame/media/audio caches and chunked offline audio mixing. No cloud rendering, external editor, paid API or key.
- **Honest mob status:** original geometry and the public BloxdTools Mobs/Skin Poses pages were re-investigated. No verified, redistribution-cleared living-creature rig binary was obtained. No fake animals or guessed rigs were added.

**Start:** open `START-HERE.html`, or run `npm ci && npm start` for the modular app. Author three shots in **Animation Studio / Scenes**, then arrange them in **Video Editor**. Save the editable project JSON before exporting the finished film.

- [Filmmaking guide, shortcuts, limits and source-update policy](FILMMAKING.md)
- [Implementation, measured export tests and remaining limitations](FILMMAKING-REPORT.md)
- [Actual scripting API and scene-to-code limitations](CODE-EDITOR.md)
- [Authentic mob/source/license audit](MOBS.md)

The built-in **Project → Changelog** lists 5.2 as in progress on this review branch. The public GitHub Pages site is not updated by this branch; no publish or deploy occurred.

## 4.3 — timeline repair, camera visibility, multi-object editing and scene-to-code

*Built on the 4.2 workspace; this update is on the working branch.*

- **Timeline repair & panel control:** the track area is a protected flex region — the toolbar always stays visible above a ruler and editable lanes, at every window size. Drag the divider on the timeline's top edge to change its height (double-click resets to the default), or press the **˅ / ˄** button in the timeline toolbar to collapse just the track area while keeping the transport visible. The chosen height and collapsed state persist in the browser and travel inside saved projects; an unusable stored height is clamped back to an editable minimum.
- **Built-in Changelog:** Project menu → **Changelog…** (also in Help). Every update from 2.1 to the current build is recorded with dates, versions, categories and release/development status, with search and category filters. Maintainers must add an entry for every future update — see the changelog policy in the [Modify / rebuild](#modify--rebuild) section below.
- **Camera modes made obvious:** the viewport toolbar shows **First-person camera / Scene view (camera object)** with an active-mode highlight, plus a **Focus camera** button (also `Shift+F`). In Scene View the animation camera is a cyan, distance-scaled camera body with a lens ring, a forward arrow (viewing direction), an up arrow (orientation) and a frustum of the real camera. The Camera inspector offers separate **Camera object** and **Frustum** show/hide toggles. Clicking the body or **Edit camera** attaches the existing transform handles to the animation camera; moving the editor camera never moves the animation camera; scrubbing/playback moves the visible object.
- **Multi-object selection:** Ctrl/Shift-click scene objects to add or remove them, Shift-drag from empty space for a rectangle selection, or use the outliner's select-all button (`Ctrl+Shift+A`) / `Escape` to clear. Selected groups get outlines and a shared transform pivot: move preserves spacing, rotate turns every object around the group centre, scale scales the arrangement uniformly without deforming members. Group moves are one undoable step, and **Apply pose/transform** keys the whole group at the playhead as one action. Single-object behavior is unchanged.
- **Generate Code From Scene:** the Code Editor toolbar has **Generate code from scene** and **Download** buttons. It deterministically converts the actual scene into an editable script for the local scripting API — terrain fill runs, objects with exact ids/transforms, pose/object/camera/sun keys, lighting — with no AI and no network. In that release, features the API could not express (trees, imports, attachments, armor, held items, Hold easing, skybox, …) are listed honestly as "Not scriptable" instead of being faked. Generate twice from an unchanged scene and the output is byte-identical. **API 5.0 now supports trees/props, attachments, armor, held transforms and Hold; see CODE-EDITOR.md for the current limitations.**

## 4.2 — save, camera workspace and long timelines

- **Save Project** downloads an editable `.bloxd.json`, not a video. **Save as / download copy** names a new copy. The header shows unsaved changes; loading a different project or closing the tab warns before discarding edits.
- Project format **v3** preserves old v1/v2 data and additionally stores independent editor navigation, camera guide preferences, timeline zoom/scroll/Follow, part selection, live-preset speed and imported-clip playback state. All pose/camera keys, easing, detached joints, terrain and embedded art remain editable.
- A validated, atomic **15-second browser recovery** snapshot is available from Project → Restore autosave. It does not clear the unsaved indicator. Download JSON for a portable backup; browser storage can be unavailable or cleared.
- The viewport **camera mode selector** switches between **First-person camera** and **Camera object / Scene view**. Scene view has its own navigation camera. Click the cyan animation-camera body (or **Edit camera**) to move/rotate it using the existing handles, then **Key camera**. The Camera inspector can hide its body/frustum guides. Guides use a bounded preview depth to avoid clutter.
- **N / compass** toggles fly mode for the current viewport camera: WASD, Space/E up, Q/C down, Shift faster, drag to look. Click the viewport to activate it. Releasing keys, focus loss or typing stops movement immediately. In scene view these keys move the editor camera, not the animation camera; use Edit camera to change the latter.
- Scrubbing always evaluates the animation camera alongside every actor, even outside the Camera inspector. Camera keys interpolate position, orientation and FOV; explicit Hold keys cut rather than travel. **Exports always render the animation camera**, never scene-view navigation.
- The timeline now has a real horizontal scrollbar, **− / + / slider / Fit**, wheel scrolling and Ctrl/Cmd+wheel zoom. Zoom anchors around the visible playhead (or viewport centre). **Follow** keeps the playing head onscreen and can be disabled. Duration supports **2–7,200 seconds**; the default remains eight seconds. Keys beyond a shortened duration remain saved. Ruler labels and dense key tracks are viewport-limited.
- **Authentic mobs remain blocked:** no verified anatomical mob rig was available from the inspected sources. No invented mobs were added. See [MOBS.md](MOBS.md) and `assets/mob-audit.json` for the 59-type audit, including the genuine but unrigged `67.glb`.

Build with `npm run build`; test with the local server running (`npm start`), then `npm run test:upgrade`. `npm run test:mobs` reproduces the offline asset audit. See `UPGRADE-REPORT.md` for implementation/testing details. These branch changes have **not** been deployed to the public site below.

## 🌐 Live website

**Play it in your browser (free, hosted on GitHub Pages): https://krukerdev.github.io/BloxdAnimationStudio/**

The site is hosted **free on GitHub Pages**, served directly from the `main` branch: the repository root *is* the website (`index.html` + `lib/` + `vendor/` + `assets/`). Every push to `main` republishes it automatically.

**Hosting setup** (one time, in the GitHub web UI): *Settings → Pages → Build and deployment → Source: “Deploy from a branch” → Branch: `main`, folder: `/ (root)` → Save.* The included `.nojekyll` file makes Pages serve the files as-is (no Jekyll processing), which is required because some asset filenames start with `_`.

<details>
<summary>Optional: deploy with GitHub Actions instead (click to expand)</summary>

If you prefer CI-based deployment, add this file as `.github/workflows/deploy.yml`, then set *Settings → Pages → Source: “GitHub Actions”*:

```yaml
name: Deploy website to GitHub Pages
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: false
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/configure-pages@v5
      - name: Stage site files
        run: |
          mkdir -p _site_stage
          rsync -a --exclude='.git' --exclude='.github' --exclude='node_modules' \
            --exclude='tests' --exclude='tools' --exclude='*.tgz' \
            --exclude='package-lock.json' --exclude='_site_stage' ./ _site_stage/
      - uses: actions/upload-pages-artifact@v3
        with:
          path: _site_stage
  deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    needs: build
    steps:
      - uses: actions/deploy-pages@v4
        id: deployment
```

</details>

## Retained pre-5.0 features: water, terrain, animation and assembly

- **Realistic water.** Water is now a single welded, full-block surface per pond with an animated shader: scrolling wave normals, depth-based color absorption (turquoise shallows → deep blue), Fresnel sky reflection at grazing angles, sun glints and shoreline foam. Waves follow the timeline during playback and explicit timestamps during video export, so renders stay deterministic. Placed water blocks use the same surface.
- **Bigger builds.** The placement limit is raised from ±50 to ±400 blocks from the center, the camera far plane from 180 to 4,000 units, orbit distance to 600, shadows cover ±70, and fog starts at 160 instead of 30 — distant blocks no longer fade out or vanish. Voxel batches also no longer frustum-cull incorrectly, so off-center builds stay visible from every angle.
- **Bloxd schematic import.** *Import schematic* (or drop a `.json` / `.schem` / `.vf` file) parses tolerant schematic formats — block maps (`"x,y,z": "name"`), block lists (`{x,y,z,name}`), paletted lists (Sponge-style `palette` + `state` index) and studio project worlds — resolves names against the public asset library, places the build on the terrain with Undo/Redo, and reports unmapped block types.
- **Binary `.bloxdschem` import.** `.bloxdschem` — the binary format Bloxd itself uses, and the format both the Bloxd Map Editor and VoxelForge/Blockstudio encode — is decoded byte-for-byte and verified against VoxelForge's own `encodeSchematic` in `tests/voxelforge-codec-smoke.mjs` (including its header-origin handling and empty-chunk padding). Any file with a Bloxd extension is tried as binary first, even without the four-zero magic header, and failed imports now report the decoder's actual error instead of a generic message. Layout: the zero-byte header, zigzag-varint name/origin/sizes, group-count chunk layout (including the negative-count writer variant), length-prefixed RLE payloads of unsigned-varint `(run, blockId)` pairs over 32³ chunks, and multi-part `_x…_z…` filename offsets. Numeric Bloxd ids are mapped onto the studio catalog through each block's `gameId`; unmapped ids are reported in the import toast.
- **Phone mode, rethought.** Choose *Phone* at the start gate (or the device button in the header) and every menu becomes a **dedicated full screen**: the asset library, inspector and timeline each take 100 % of the display with a big ✕ close button, the dock stays reachable as a tab bar, lists and keying use all the room, dialogs and inputs are sized for fingers (16 px fields stop iOS zoom), and focused fields scroll clear of the virtual keyboard. Picking a block, build, item or brush automatically steps the panel away so the scene owns the screen while you place it. Desktop mode is untouched.
- **Ghost placement previews.** Importing a schematic no longer dumps it at the camera target: a translucent ghost of the whole build follows your cursor, snapped to the terrain surface. Left-click commits it, right-click or Esc cancels. Placing an item or source model from the library works the same way — a 45 %-opacity ghost of the actual asset trails the cursor until you click to set it down. Like the VoxelForge ghost system it is based on, the preview reacts to its destination: overlapping blocks tint the ghost red and a status chip reports exactly how many cells would be replaced, the **mouse wheel lifts or lowers** the ghost, and **R rotates** builds in 90° steps.
- **Terrain brushes.** The **⛰ Terrain** button (or `T`) in the Blocks library opens the sculpting panel, ported from VoxelForge's `bloxd-terrain-brush`: **Raise, Lower, Flatten, Smooth, Erode, Terrace, Cliff, Road, Beach, River, Snow cover, Biome paint and Vegetation** brushes with radius, strength and falloff (smooth/linear/hard) controls plus six biome palettes (temperate, tropical, arid, alpine, volcanic, alien) that choose the surface/subsurface/stone/road/vegetation materials. Left-drag paints the brush along the terrain (right-drag still turns the camera), a ring shows the brush footprint, and every stroke is a single Undo step.
- **Builds library (922 prefabs).** A new **Builds** tab in the asset dock carries the open Bloxd Map Editor asset pack: 315 houses, 385 rocks, 217 trees and 5 stands, embedded as a 0.66 MB gzip+base64 module (`lib/prefab-data.js`, regenerated with `node tools/build-prefabs.mjs <schems-dir>`). Each entry is a real `.bloxdschem` payload; clicking one decodes it and drops it into the world through the same ghost-preview flow, with group filtering, search and pagination.
- **One-click animation suite.** The Pose panel now **bakes real keyframes**: *Walk, Run, Wave, Jump, Dance and Spin* clips drop synced pose + movement keys from the playhead, following the character's facing and the terrain height. A **pose clipboard** (Copy / Paste / Mirror) moves poses between keys and characters — Mirror swaps left ↔ right, handy for fixing a wave or tool-holding pose. **Onion skin** is on by default, showing translucent ghosts of the pose keys before and after the playhead (toggle it off next to *Joints*). The **＋ Path** button lets you click a route on the ground and bakes a constant-speed walk that turns at corners with steps synced to distance (Enter bakes, Esc cancels). In the timeline toolbar, per-key **easing** (Smooth, Linear, Ease in, Ease out, In & out, Hold) works on character and camera keys, and **● Auto** keys every edit at the playhead so you can animate by performing. The Camera tab adds **Follow selected**, which keys your current camera view to track the selected player or object across the whole clip. Everything is one Undo step and works in phone mode too (`lib/anim-clips.js`, covered by `tests/anim-clips-smoke.mjs`).
- **More clips, sequences & crowd choreography.** The bake grid doubles to **14 clips**: Punch, Kick, Backflip (a real aerial flip — full rotation, air arc, landing drift), Sneak, Death, Cheer, Clap and Swim join the originals, and a compact **Options** row tunes any bake (duration, speed, walking **Backwards**). Tick **All chars** and the same clip — or the same walk path — bakes across every character in the scene with an adjustable stagger: instant group dances and squad walks. **＋ Chain** queues clips into a sequence (*Walk → Wave → Dance*) and bakes them end to end as real keys, each clip continuing from exactly where the previous stopped. Still one Undo step each, phone mode included (tests now at 267 assertions).
- **FX tab: particles, PNG billboards & lens distortion.** A new **FX** dock tab carries five GPU particle emitters — Fire, Smoke, Rain, Snow and Sparkle — placed like any other object, movable, scalable and keyable, and simulated entirely from the timeline clock so scrubbing and video exports stay frame-exact. **Import image** (or just drag a PNG/JPG/WebP into the scene) drops it as a double-sided 3D panel about 2.2 blocks tall that can be moved, keyed and duplicated; images embed themselves in the project file, and any imported image can become the particle sprite through the **Particle sprite** picker. In the Camera tab, **Lens distortion** keys a warp amount (0–100 %) that widens the lens with a subtle swaying roll — distant things read as even further away — and it shows *only while the clip plays or records*, never while editing (`lib/fx.js`, covered by `tests/fx-smoke.mjs`, 79 assertions).
- **Procedural worlds, custom textures & Shorts/TikTok video formats.** The ⛰ Terrain panel now **generates whole worlds**: pick a style (Mountains with snow-capped peaks, Islands, Canyon & river, Rolling hills), a size up to **160×160** (~130k blocks), a free-text seed with a 🎲 dice button, the brush panel's biome palette (volcanic worlds get lava seas, alien worlds get glass water), plus **Trees** and **Cliff vines** toggles — ivy hangs down cliff faces with tufts peeking over the rim, and canyon rivers carve through the plateau. Generation runs in milliseconds, re-grounds placed objects onto the new surface, flies the camera back to frame the fresh landscape, and is **one Undo step** back to your old terrain (`lib/terrain-gen.js`, covered by `tests/terrain-gen-smoke.mjs`, 30 assertions). The 🎨 **Texture** button in the Blocks library gives any plain cube block **your own PNG/JPG/WebP** — every placed copy updates instantly — and ✕ Reset restores the original art. In the Light tab, 🖼 **Skybox image** replaces the flat sky color with any picture (2:1 equirectangular panoramas wrap seamlessly). Both embed into the project file, survive save/load and are Undoable. Video export resolutions now include **vertical 9:16** sizes (540×960 / 720×1280 / 1080×1920) ready for **YouTube Shorts & TikTok**, and **square 1:1** sizes (720×720 / 1080×1080) for feeds, beside the classic 16:9 options — the preview player adapts to any shape. The project block limit rises from 50,000 to **250,000** so generated worlds can be saved.
- **Armor, nine landscapes & 500-block worlds.** The character inspector's *Equipment* section now dresses Bob in **armor**: four slots (Helmet, Chest, Legs, Boots) × five materials (**Leather, Iron, Gold, Diamond, Netherite**), rendered as metal-shaded plates parented to the pose joints — armor follows every walk, wave, backflip and mirror for free, persists in the project file and is one Undo step per slot (`lib/armor.js`, covered by `tests/armor-smoke.mjs`, 23 assertions). World generation grows from four styles to **nine**: join Mountains, Islands, Canyon & river and Rolling hills with a seed-jittered **Volcano** (bare-rock cone, caldera bowl and a crater lake — lava in the volcanic biome), stepped **Mesas & plateaus** with sheer cliff bands, wind-stretched **Sand dunes** with oasis hollows, karst **Stone pillars** rising out of lake valleys (dripping with vines), and a **Crater field** of impact bowls with raised rims that flood into lakes. World size now goes **96 → 500**: the maximum footprint builds ~730,000 blocks in about three seconds total, thins its subsoil automatically, pulls the reveal camera back with a wider lens, and saves/loads fine — the project block limit rises to **1,500,000** and the coordinate window to ±260.
- **Render distance (big-world performance).** The Light tab's *Render* section gains a **Render distance** slider — **default 125 blocks, adjustable 20–500**: blocks, water and items further than that from the camera are **not drawn at all**. Culling happens on the GPU inside every world material's vertex shader (one shared uniform, `lib/render-dist.js`), so it costs **zero CPU time per frame** — no chunk rebuilds, no buffer churn — and distant geometry is discarded before rasterization. Distance fog now fades out exactly where the cull cuts, so nothing visibly pops, and generating a world larger than the current distance automatically raises it to fit (Undo restores both). The setting lives in the light state, so it saves with the project and round-trips through load (`tests/render-dist-smoke.mjs`, 22 assertions).
- **Blended multi-biome worlds.** *Generate a world* gains a **Mix with** selector: pick any second biome and the generator paints **big noise-driven regions of both palettes into one world** — grass meets sand, pine forests give way to palms, lava lakes sit beside water lakes. Borders are not hard lines: a smoothstep'd region noise plus a **2×2 patch dither** creates a mosaic transition zone that reads like a natural biome edge instead of TV static, and every column's surface/subsurface/stone/beach/water/snow — plus its trees (cacti in the arid pockets, palms in the tropical ones) and cliff vines — comes from that column's own biome. Region scale adapts to world size so even a 96 world shows a readable blend and a 500 world gets several continents' worth. Blends are deterministic per seed, work with all nine landscape styles, ride the same one-Undo-step flow, and are covered by 12 new assertions (`tests/terrain-gen-smoke.mjs` now at 67).
- **Import, cut & assemble video clips (montage).** The Export dialog gains a **Video clips** panel: **Import video…** takes your own **MP4 / WebM / MOV** files (up to 24 clips, 400 MB each, several at once) and lists them as rows — each with a **▶ preview** of the kept piece, **Start/End seconds** (that is the cut: trim the middle out, keep an intro, shorten a outro), the kept length, **▲▼ reorder** and **✕ remove**. **🎞 Render assembly** concatenates the kept pieces **back-to-back into one new video** using the format / resolution / fps you already picked (vertical 9:16 for Shorts works too): clips are seeked frame by frame into a dedicated canvas for exact cuts, scaled with your **Fit** choice (Contain · bars, Cover · crop, Stretch), and each clip's **sound is decoded, trimmed with the video and mixed into the output** (toggle off with *Clip sound*). The result flows through the normal **Video ready → Download** panel, the existing progress bar and Cancel button abort an assembly, and clips stay session-only so saved projects never bloat. Assembly needs the frame-accurate encoder (current Chrome / Edge) and caps at 10 minutes (`lib/video-editor.js`, covered by `tests/video-editor-smoke.mjs`, 50 assertions).
- **Cinematic build — a zone that constructs itself.** The Blocks library gains a **🎬 Zone** button (or `Z`): left-drag a box over the world and every solid cell inside it is selected (the vertical extent is read from the blocks themselves, so terrain, houses and floating platforms all work; blocks you already lifted out of the terrain are picked up again, and water stays in the welded world mesh). Type exact **From / To** corners for precision. Then choose a **build order** — *Bottom-up layers, Top-down layers, Centre out, Random shimmer* — an **arrival style** (*Pop in place, Rise from below, Drop from above, Spin in*), an **ease**, a **start time**, a **length** and a **layer gap**, and press **🎬 Build it cinematically**. Every selected cell is lifted into its own editable block record carrying a two-key track (hidden at 0 s → on its cell at its moment), so during playback the structure assembles itself layer by layer, each layer rippling out from the middle. Optionally a four-key cinematic camera runs over the same window. It is one Undo step, survives save/load, shows in onion skin and exports to video exactly like any other keyed object, and re-baking the same zone simply rewrites the keys (`lib/cinematic-build.js`, covered by `tests/cinematic-build-smoke.mjs`, 88 assertions). A zone is capped at 2,000 blocks so the timeline stays editable.

## Open it locally

Double-click **START-HERE.html** in Chrome, Edge or another modern desktop WebGL browser. The separately generated **Bloxd-Studio-5.2.html** and **Bloxd-Studio.html** are identical after `npm run build`. Manual editing assets/libraries are embedded; no install, account, CDN or internet connection is needed for the editor itself.

The live preview also works. The embedded file viewer may block downloads: **download the HTML and open it in a browser to export or save projects**. Idle autosave recovery is local to the current browser/origin; download a project JSON before closing for a portable backup.

## New in 4.0: the expanded game library

- **Blocks:** 1,309 base names (including the 1,179 published Code API roots), with **4,032** orientation/placement/state entries.
- **Items:** all **1,044** published item names plus **66** newer live entries. **1,098** have published usable visuals; 12 internal caught-NPC/brainrot entries are clearly disabled. Blocks can also be placed/held as inventory objects.
- **Models:** **1,674** static source models, including all 1,382 original default-pack GLBs.
- **Textures:** browse/download **3,588 PNG images**, comprising all **2,074 unchanged original-pack PNGs**, newer public images, model-image extractions and labeled equipment tints.
- The ZIP includes the complete public default pack: **3,486 original PNG/GLB/JPEG files**, including all **30 skybox faces**. Skybox files are supplied separately, not as a new background selector.

Use text search, group filters and the page arrows. **States / internal** shows advanced variants; search also reveals matching internal/state names. **Coverage** explains what is included and unavailable. The `temp` block and 12 internal items have no published graphic; no fake replacement is advertised as original.

See **ASSET-LIBRARY.md**, **ASSET-CATALOG.csv** and **ASSET-COVERAGE.json** for the exact scope and sources. This is the complete public default-pack collection and the catalog that could be verified—not every private cosmetic, skin or future asset.

## Fixed in 3.1: video downloads and direct motion

**Video:** use **Export → Render video**, wait for **Video ready**, then click **Download MP4 / WebM** underneath the player. This is a real, user-clicked download—not a delayed automatic download that can be silently blocked. The finished clip stays in the tab for preview and repeated downloading. Render again after editing the scene; the ready clip is the last completed export.

**Motion:** the editor calculates the transition between saved positions, scales and orientations. Rotation now uses the **shortest quaternion path**, independent of which way you dragged or how many extra turns the angle value contains. For example, 355° → 5° is a 10° turn, and 0° → 270° takes the direct −90° route. Multi-axis and body-part poses use the same method. Explicitly saved intermediate keys remain intentional waypoints.

If you really want revolutions, select **Motion between saved poses → Full spins** for that object. Then 0° → 720° produces two turns. On a player, this setting covers its root, body-part and held-item keys together. The choice is undoable and saved with the project. Old projects without the setting now use shortest-path rotation by default; no authored keys are deleted.

## Local scripting and command plans

Open the Code Editor to paste a script created externally, validate it and apply editable scene data. See [CODE-EDITOR.md](CODE-EDITOR.md) for the supported API, examples, update/replace behavior and limitations. No API key is required.

## Quick controls

| What you want | What to click |
|---|---|
| Run an externally generated script | **Code Editor → paste → Validate → Run** |
| Add blocks | **Blocks → choose a texture → Place**, then click a block face |
| Remove blocks | **Remove**, then ordinary left-click; right-click in Place mode also erases |
| Rotate one block | **Select**, click the block, then **Rotate selected** or **E** |
| Rotate the player | Select Bob in the scene list → **Whole player** → Rotate |
| Pose an arm, head or leg | Click the visible body part, or choose a part in **Pose rig** |
| Rotate the held pickaxe | **Held item**, then drag a colored ring or type XYZ angles |
| Put a separate tool in the scene | **Tools → Place item → choose an item** |
| Equip a player | Select Bob → **Tools → Equip player → choose an item** |
| Make the edit move | Set **Time**, edit, click **Apply pose / transform**, then **From start** |
| Watch a zone build itself | **Blocks → 🎬 Zone**, drag a box, set the time, press **🎬 Build it cinematically** |
| Hear/export sound | **Export → Sound track → MP3 audio** |
| Export the moving picture | **Export → Render video → Download** |
| Take the world to Blockbench | **Export → Blockbench model** → `.bbmodel` |
| See what changed between updates | **Project menu → Changelog…** |
| See the animation camera in the scene | Camera mode → **Scene view (camera object)**, then **Focus camera** (`Shift+F`) |
| Move several objects together | Ctrl/Shift-click objects (or Shift-drag a box), then use the handles; **Escape** clears |
| Turn the scene into code | **Code Editor → Generate code from scene** |

Rotation has exact XYZ angle fields, **+90°** buttons and optional **15° snap**. Selecting a terrain block converts that one instanced cell into an independent, centered block without duplicating it. That conversion, block placement/removal, transforms and animation-key edits support Undo/Redo.

Body parts rotate at fixed joint pivots; use **Whole player** to move or scale the character. A held item can move, rotate and scale independently. Deleting a selected held item clears the hand, not the player. Choose Whole player before deleting the character itself.

### Reliable keyframing in 2.1

For example, to rotate a block over three seconds:
1. Select the block.
2. Type **3.00** into the timeline's **Time** field.
3. Rotate it (for example, Y = 90°).
4. Click **Apply transform**.
5. Click **From start** to preview the complete motion.

Its original pose is automatically saved at **0 seconds**, so the result actually animates instead of holding a single later key for the whole clip. You can also **rotate first, then choose the time**: the amber pending-edit indicator means your changes are kept, not wiped out by scrubbing. Only edited channels are carried; other animated positions, body parts and held-item channels continue to sample at the chosen time.

**Revert edit** cancels a pending change without deleting existing keys. Apply is undoable as one action, including an automatically added starting key. Play, From start, video recording and Save project also apply pending edits at their chosen times, so they are not silently lost. Raw project data preserves pending edits as well.

Normal Play resumes from the playhead. **From start** rewinds before playing, so a key at 3 seconds is not previewed only from its already-finished pose. Your editing view stays put while choosing key times; playback restores the animated camera, and the Camera inspector still previews camera keys.

If an older saved project contains only a later key, its original pre-edit pose was never stored. Applying another key now adds a safe 0-second key from that track's earliest saved pose; it does not invent the missing original. You can explicitly edit and apply a new pose at Time = 0 to choose a different start.

### Shortcuts

All shortcuts can be changed in **Project menu → Keyboard shortcuts** (or Help → Keyboard shortcuts). There you can change, remove, add or restore any binding. Conflicts ask you to Replace or Cancel, and your choices are saved in this browser. These are the defaults:

- **V** Select; **B** Place blocks; **X** Remove blocks; **G** drag-fill; **Z** cinematic build zone; **T** terrain brushes.
- **W / E / R** move / rotate / scale. **F** focus selection. **Alt+A** select all body parts.
- Drag to orbit; right-drag to pan; scroll to zoom.
- **Space** adds a keyframe for the selected character, body parts or object at the playhead. You can switch Space to play/pause, or to nothing, in settings. **P** play/pause; **Home / End** jump to the start or end; **H** clean view.
- **N** navigation (fly) mode:
  - **W A S D** move relative to the view; **Space / E** up; **Q / C** down; hold **Shift** to go faster. Drag to look around.
  - Down is not on Ctrl by default because browsers reserve Ctrl+W, which closes the tab. You can bind Ctrl to Fly down in settings.
  - **Shift+K** keys the camera, including its pitch.
- **Ctrl+Z / Ctrl+Shift+Z** Undo / Redo; **Ctrl+S** downloads the project JSON.
- Timeline keys:
  - Click a key to select it; **Ctrl-click** toggles a key; **Shift-click** selects a range; **Shift-drag** draws a selection box; **Ctrl+A** selects all; **Esc** clears the selection.
  - **Ctrl+C / Ctrl+V** copy keys and paste them at the playhead, keeping their timing and easing. **Ctrl+D** duplicates the selected keys, or the selected object when no key is selected.
  - Drag any selected key to move the whole group. **Delete** removes the selected keys, or otherwise the selected object.
- No shortcut fires while you type in a field, the Code Editor or any dialog.

### Body parts, drag-fill and mobs

- **Parts panel:** selecting a character opens a small diagram (draggable and collapsible) of its rig's real parts: head, torso, arms, elbows, hips and knees.
  - Click a part, or Ctrl/Shift-click to select several, then use the W/E/R gizmo. Moving and scaling parts are stored in the pose keys (`pose.move`, `pose.scale`).
  - **Detach** frees a part from its parent joint without rebuilding the rig. Its keys are converted so the animation looks the same, and **Reattach** reverses it. Detached parts are saved with the project. Older projects load unchanged.
- **Drag-fill (G):** drag over a face to fill a grid-snapped rectangle; the label shows the size and block count.
  - Use the panel or the mouse wheel to set layers and Shift+wheel to raise or lower the fill. **Esc** cancels. Fills are limited to 4,096 blocks and 64 per side.
  - Floors, walls and ceilings follow the face you start on, or you can force a plane. Each fill is one Undo step. A plain click still places a single block.
- **Mobs:** not included. No authentic Bloxd mob models could be verified; see [MOBS.md](MOBS.md).

## What changed about the tools?

The original 32-equipment selection keeps its source PNGs on thin pixel-extruded meshes. The expanded library uses original-textured sprites and decoded source-model geometry, depending on the asset. Opaque pixels form the silhouette; transparent pixels are holes, not a rectangle. Nearest-neighbor filtering and unlit, non-tone-mapped face materials preserve the PNG colors. The five gold textures are included explicitly, not substituted with iron icons.

Select a tool or Bob to see the **Applied texture** preview and download the PNG. **Shade tools with scene lighting** is optional; original colors are the default. The sword/axe display stands are separate selectable blocks, not part of the tool pivots.

Original source GLBs remain unchanged in `assets/default-pack/models/`; the old small sample remains under `assets/models/` for compatibility. The Models tab exposes source geometry, while selected inventory tools retain the thinner PNG-derived display. Bob is still a reference-based classic-skin recreation, not a verified game extraction.

## Animation and cameras

- Every character has an independent pose track. Keys store its root transform, all ten joint rotations, body lift and held-item transform.
- Separate blocks, tools, trees, lamps and imported models have their own transform tracks. Select an object to reveal its keys.
- Rotation defaults to the shortest orientation-to-orientation path. **Full spins** is an explicit per-object option for intentional revolutions. Positions/scales interpolate directly between their saved endpoints with smooth timing; mouse gestures are not replayed.
- Scrubbing previews all tracks, while pending edits are preserved until applied or reverted. Apply stores the edited channels together with the rest of the sampled pose/transform at that time.
- Click a key to preview it; drag to retime; use the timeline trash button to delete it. Applying or dragging onto the same moment replaces the key instead of creating duplicate timestamps. Closely spaced keys (including adjacent 30 fps frames) stay separate. Clear track buttons support Undo.
- **Animate preset** provides idle/walk/wave/mining/jump motion. Existing pose keys take precedence during playback; clear that track to use the procedural preset throughout.
- Orbit/pan to a view and click **Key camera**. Keys store position, target and field of view. Smooth mode uses an arc-length-sampled spline; linear mode is also available.
- Duration is 2–60 seconds. Keys beyond a shortened end remain saved. Non-looping playback holds on the final frame.
- In **Light**, drag the sun pad or adjust direction, intensity, color, shadows and fog. The camera and lighting features from version 1 are retained.

## MP3, sound and video

**MP3 is audio only. It cannot contain moving images.** The Export dialog keeps MP3 and video separate.

Choose a sound source:
1. **Built-in mining + footsteps:** original synthesized demo effects, repeated every eight seconds for longer clips. These are not copied Bloxd sounds and are not automatically inferred from your edits/movements.
2. **Imported audio:** load a local, browser-decodable MP3, WAV, OGG or supported M4A (up to 15 MB). Set volume, the start time within the scene, and optional looping. Without looping, the remainder after the audio ends is silent. The audio is embedded in the saved project.
3. **Silence:** an explicit silent track.

**Preview sound** plays the whole track; **Stop sound** stops it. **Sound on timeline** enables sound during animation preview. Export produces real **128 kbps, 44.1 kHz, mono MP3**, synthesized/decoded/resampled and encoded locally. Imported stereo audio is mixed to mono. A few tens of milliseconds of MP3 encoder padding are normal. The separately provided `Maple-Clearing-Soundtrack.mp3` is the built-in eight-second demo track, not a video.

**Video:** real MP4 (H.264, with AAC audio when supported) or WebM (VP9/VP8 + optional Opus sound). **Auto** selects a compatible combination; it never renames WebM bytes to `.mp4` or silently drops requested audio. Some browsers, including the tested Linux Chromium, lack AAC encoding: use WebM for sound, or uncheck Include sound for a silent MP4.

Choose 360p / 540p / 720p / 1080p and 24 or 30 fps. Modern browsers use local WebCodecs to render the whole timeline **frame by frame with explicit timestamps**. Rendering may take longer than the clip, but the video is not stretched by that wait. Normal codec padding can add a few milliseconds (the tested Opus/WebM files add 20 ms). Loop is exported once. Imported clips and live character presets are sampled deterministically, not recorded from your mouse gestures.

The export panel shows actual frame progress, cancellation and a retained video player/download link. Export restores the editor's scene, view and playhead afterward; failed/cancelled work does not replace the last good file. PNG and video omit editor controls, selection rings, handles, path overlays and joint markers.

If WebCodecs is unavailable, the editor uses a clearly labeled real-time compatibility capture, then re-muxes the packets into a valid, seekable file. This fallback is hardware-dependent and can have lower frame rate / timing variation; keep the tab visible. It no longer uses the old WebM duration patch that could produce container warnings.

**Embedded previews can still forbid downloads at the platform level.** The app cannot override its parent iframe's sandbox. Use the live app in its own tab or open the downloaded HTML in a full Chrome/Edge browser. Save your current project before refreshing or switching versions.

## Bring your own models

Imports: self-contained, uncompressed **GLB** with textures/optional animation; **OBJ** geometry; **STL**; **PLY** meshes. Imports stay in your browser. The first embedded GLB animation can be previewed.

Limits: 20 MB per model; 1.5 million vertices. Draco/KTX/meshopt compression and external OBJ/MTL textures are not supported. There is no automatic humanoid rigging for arbitrary imports. Bob is the built-in poseable character; the recreated neutral rig and atlas are included as `assets/bob-classic-rig.glb` and `assets/bob-classic-skin.png`. You can load a standard 64×64 skin PNG.

Optional voxel conversion uses uniform cubes and works best on closed meshes. Fine details/open surfaces may disappear; Undo restores the original mesh.

**Download selected GLB** exports the selected whole object, held item or body-part hierarchy in its current pose. It does **not** export the editor's full timeline. Keep the project JSON for editable animation data.

## Project compatibility and assets

Version 4.0 saves blocks, object keys, held-item transforms, rotation-path settings, embedded audio, scene titles and optional pending edits. Old block IDs are retained through aliases. Projects using newly added assets need this expanded editor to reopen correctly. It retains the version-2 project format with an editor-version marker. Generated scenes need no key or internet to reopen. Version 1 projects can also be opened; legacy tool stands are separated into editable blocks during conversion. Project-file limit: 40 MB, 50,000 terrain cells and 1,000 scene objects.

The full public default pack and expanded live/catalog mappings are included. Exact counts and the 13 unavailable/internal entries are documented in ASSET-LIBRARY.md. The Bob atlas/rig is still a separate reference-based recreation. See `CREDITS.md` and `assets/manifest.json` for exact provenance and rights notices. This is an unofficial fan-made editor.

## Modify / rebuild

<a id="modify--rebuild"></a>

The repository root **is** the website. Run the modular app with Python 3:

```sh
python3 -m http.server 8000 --bind 0.0.0.0
```

Open `http://localhost:8000`. To rebuild the standalone file using Node 20+:

```sh
npm ci
npm run build
```

Key source files:
- `app.js`: scene editing, scoped selection, timeline, history, recording and persistence.
- `lib/assets.js`: source textures, source-model/procedural geometry, lazy materials and previews; `lib/asset-data.js`: locally compressed complete asset bank.
- `assets/catalog.json`, `assets/catalog-sources/`: source-aware catalog and normalized provenance.
- `tools/build-asset-library.py`: reproducible public asset-bank builder (Pillow / NumPy / DracoPy needed only for rebuilding).
- `lib/character.js`: recreated Bob rig; `lib/world.js`: instanced terrain/props.
- `lib/tracks.js`, `lib/interpolation.js`: keyframe sampling and shortest-path quaternion interpolation.
- `lib/bbmodel-format.js`, `lib/bbmodel-voxels.js`, `lib/bbmodel-export.js`, `lib/bbmodel-dialog.js`: Blockbench `.bbmodel` writer, block meshing and folders, scene conversion, and the export dialog.
- `lib/video-export.js`: capability detection, exact-timestamp frame rendering, real-time fallback and container muxing.
- `lib/key-edit.js`: per-channel pending edits, key snapshots and draft validation.
- `lib/ai-commands.js`: command schema, planner instructions, safe compiler and offline example.
- `lib/ai-panel.js`: local command-plan validation and review.
- `lib/ai-panel.js`: key entry, prompt UI, command review and apply workflow.
- `lib/audio.js`: local effects, audio import/mixing/preview and MP3 encoding.
- `lib/importers.js`: model loaders and voxel conversion.
- `index.html`, `style.css`: editor UI.
- `vendor/`: local libraries, full licenses and lamejs's complete upstream source archive.

The LGPL MP3 library is replaceable. Its only local changes are an attribution comment and ESM export. Extract `vendor/lamejs-1.2.1-source.tgz`, modify or replace `vendor/lamejs.js`, and run `npm run build` to relink the standalone editor. The full application source is included; no restriction is imposed on reverse engineering for debugging modifications to the LGPL library.

For the complete current regression matrix, run `npm run test:all` with the server running; this includes the maintained older suites, new film/API tests, a standalone rebuild and offline checks. It writes per-suite logs and JSON under ignored `tests/results/`. `npm run test:filmmaking` runs the focused filmmaking/API acceptance. For regression tests, install Chromium with `npx playwright install --with-deps chromium`, start the server above, then run `npm test`. Run `npm run build && npm run test:offline` for file/offline/sandbox checks. `npm run test:video` uses `ffprobe` / `ffmpeg` (QA only) to decode and inspect the actual video downloads. See `FILMMAKING-REPORT.md` for current results (`TESTED.md` also retains historical reports). `FFMPEG_PATH` / `FFPROBE_PATH` can name QA binaries; optional npm installer packages are detected before falling back to system tools. They are not runtime app dependencies.

### Changelog policy (required for every update)

The studio ships a built-in changelog (Project menu → **Changelog…**, also in Help). Its data lives in **`lib/changelog-data.js`** and is rendered by `lib/changelog.js`.

**Every future feature update or bug-fix update MUST add an entry to `CHANGELOG` in `lib/changelog-data.js` as part of the same development task** — do not wait to be asked. Rules:

1. Insert the new entry at the **top** of the array (reverse chronological order).
2. Use the current `package.json` version as `version`, and the real completion/merge date (ISO `YYYY-MM-DD`) from git history or the merged report — never an invented date.
3. Set `status` to `'release'` (merged/published), `'development'` (built on a branch, shipped inside a later release) or `'in progress'` (the current working branch, not yet merged; flip it to `'release'` when it merges).
4. Group the concrete changes under `sections` with categories such as New Features, Improvements, Bug Fixes, Performance, Asset Library, Animation, Camera, Timeline or Code Editor. Only record work that actually exists in the code.
5. When the update is merged, keep the entry and update its `status`/`note` rather than deleting it.

### Script authoring workflow

**AI Prompt Builder** in the studio header creates a complete brief for an external AI chat, without an account, key or network request. The **Code Editor → Error Inspector** lists detected errors and warnings, links located errors to their source and copies debugging reports. Try **Clearing with a stone house** in the Example library for inclusive block fills and manual editing. The dock’s **Tour** button offers three restartable walkthroughs. See the [local scripting reference](CODE-EDITOR.md) for exact commands and terrain update/replace behavior.

For browser QA on CPU-only machines, start `npm start` in another terminal and run `STUDIO_TEST_DPR=0.5 npm test` or `STUDIO_TEST_DPR=0.5 npm run test:offline`. This reduces the test browser’s device pixel density; the CSS viewport, assertions and requested video export resolution do not change.
