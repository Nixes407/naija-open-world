# Optimization 2 — waterfront static batching

## Scope
Only `src/world/WaterSystem.js` changes at runtime. No graphics profile, renderer, AssetManager, NPC, physics, vehicle, pedestrian, mission, economy, road, world-layout or LOD implementation changes. Test scripts/results are isolated under waterfront-specific paths.

Baseline is production build of parent commit `a0dc19b`. A copy was built before editing WaterSystem. Comparisons use the same renderer, material setup, camera, viewport, clock, wave offset and profile for each pair. Main draw submissions exclude shadow-pass submissions. They count the waterfront only, not the entire game.

## Audit: the original 173 meshes / 2,472 triangles
| Pieces | Meshes / full-view main draws | Triangles |
|---|---:|---:|
| Alternating white/black concrete barriers | 134 (67 of each) | 1,608 |
| Two jetties' concrete/metal pilings | 18 | 432 |
| Moored speedboat parts | 6 | 72 |
| Jetty decks | 2 | 24 |
| Oil-rig parts | 9 | 312 |
| Lagoon surface | 1 | 8 |
| Textured seawall | 1 | 12 |
| Textured promenade | 1 | 2 |
| Transparent shoreline foam | 1 | 2 |
| **Total** | **173** | **2,472** |

There are 15 materials and 7 referenced textures. Only the 134 opaque boxes and 18 opaque piling cylinders are selected for merging. Their vertex attributes are position, normal and UV; no vertex-color, skin, morph, per-object animation or interaction state is discarded.

The lagoon owns the live normal-map offset and profile-controlled material. Foam is transparent and must retain sorting/depth behavior. Boats stay separate even though currently moored, preserving future object-level animation. Decks, long textured surfaces and the rig are also untouched rather than indiscriminately flattening the entire group.

## Implementation
- Reuse `AssetManager.batchStaticGroup`, without changing the shared batcher or creating another graphics system.
- Barriers: detached identity staging group, grouped by existing material UUID and shadow flags in **64m spatial cells**. 134 meshes become 28 local batches. Existing black/white materials are reused, not cloned.
- Pilings: one detached identity group per jetty. Nine cylinders sharing material and shadow flags become one batch per jetty: 18 meshes become 2.
- Detached staging prevents accidental ancestor transforms from being baked twice when the result is attached to the waterfront root.
- Existing batcher preserves the selected primitives' positions, normals and UVs and computes finite bounding spheres. Explicitly compute bounding boxes as well. Barrier bounds span at most approximately **65.8m** in X (cell plus original mesh extent); piling bounds are approximately **14.82m × 2.2m × 16.48m**.
- Keep all other 21 waterfront meshes independent. Water shader/material, textures, wave clock/update, IBL/reflection configuration, transparency, positions/dimensions, shadow settings and graphics-profile path remain unchanged.
- Shared batcher disposes replaced source geometries and temporary merge geometries during build; no per-frame merge/bounds rebuild is added.

## Matched before/after results
### Whole-waterfront overview
Camera `(0,100,850)` looking at `(0,0,432)`. Same result in all four modes, both tested viewports:

| Metric | Before | After | Change |
|---|---:|---:|---:|
| Waterfront main draw calls | 173 | **51** | **-122 (-70.5%)** |
| Submitted triangles | 2,472 | **2,472** | unchanged |
| Meshes / unique geometries | 173 / 173 | **51 / 51** | -122 / -122 |
| Materials | 15 | **15** | unchanged |
| Referenced textures | 7 | **7** | unchanged |
| Geometry attribute/index array bytes | 161,584 | **219,232** | **+57,648 bytes (+56.3 KiB)** |

Array bytes are CPU-side geometry accounting, not a measured driver/GPU memory allocation. Existing merge helper expands selected indexed primitives to non-indexed geometry. This deliberately trades a small absolute geometry-buffer increase for 122 fewer mesh objects/draw submissions. Shader, texture and material counts do not increase.

### Partial camera views — LOW shown; counts match other modes
| View | Mobile calls before→after | Mobile triangles before→after | Desktop calls before→after | Desktop triangles before→after |
|---|---:|---:|---:|---:|
| Overview | 173→51 | 2,472→2,472 | 173→51 | 2,472→2,472 |
| Approaching shore | 34→22 | 588→756 | 31→19 | 552→624 |
| Near / looking along shore | 84→23 | 1,092→1,092 | 84→23 | 1,092→1,092 |
| Turned away | 4→4 | 24→24 | 4→4 | 24→24 |
| West waterfront | 165→49 | 2,376→2,436 | 164→49 | 2,364→2,436 |

**Explicit trade-off:** a visible batch can submit small amounts of geometry that individual meshes would have culled. The approach sample adds 168 triangles on mobile / 72 on desktop; the west sample adds 60 / 72. This is not mesh simplification, nor a claim of lower triangle submissions in every view. Small chunks limit that trade-off; none approaches the previous 800m barrier strip width.

Frustum culling remains active on every merged mesh: overview sees all 30 new batches, approach sees six, near sees fifteen, and facing away sees zero. The four unchanged broad-surface submissions in the away view existed before; no oversized replacement waterfront-wide batch was introduced.

## Appearance and water behavior
- **24/24 before/after PNG pairs are byte-identical**, covering LOW/MEDIUM/HIGH/RECOMMENDED, mobile+desktop, and approach/near/west cameras. Hashes for every pair are recorded in `image-comparisons.json`; representative pairs are included. These controlled renders isolate waterfront+sky/lights in browser memory, not by modifying game content.
- Full-waterfront canonical triangle fingerprints match, including transformed positions rounded to 0.1mm, normals/UVs to 1e-6, material properties/texture metadata and cast/receive flags. Hash: `cd2245ca2840602773d6ff1c8c7cd0dd73df553a823637e01c58a30f8e3b497f`.
- The selected primitives have no vertex-color attributes. Their material colors and assignments are preserved; transparent foam is never merged.
- LOW: waves disabled, normal scale .14, roughness .28. MEDIUM: waves active, .42 / .16. HIGH: waves active, .62 / .11. RECOMMENDED selected LOW in the software-rendered test and uses the existing active tier. Normal-map animation changed offset only when intended, identically before/after.
- Existing IBL remains governed by the unmodified main renderer/profile. Images exercise the unchanged water/lighting/reflection material path, not a new reflection technique.
- Visual inspection of representative HIGH desktop and LOW mobile images found retained shoreline, water, promenade and distant rig. Images are isolated waterfront checks, not screenshots purporting to show the full city or physical-phone results.

## Gameplay and regression gates
- **20/20 unit tests passed**: 8 waterfront tests plus all 12 existing NPC budget tests. Checks include counts, material identity/color split, retained independent meshes, all merged vertices contained by finite bounds, profile behavior, and frustum rejection.
- **52/52 A/B checks on each viewport** (104 total), covering fixed camera matching, geometry/material/UV/normal equivalence, water behavior, draw-count reduction, bounds, memory bound and PNG equality. Forty before/after matched view configurations were rendered across four modes and two viewports.
- **64/64 existing NPC integration checks mobile + 64/64 desktop**, with no page errors. All quest/economy interaction checks, animation resumption and profile budgets remain passing. No NPC implementation or old NPC test source changed.
- Waterfront collision regression: same **1,244 static bodies/shapes** and exactly matching player-physics trajectories rounded to 1e-6 at X=0, -90, +95, each for 180 fixed steps. Each approach stops at Z≈430.173334, before crossing the existing seawall blocker. Physics code and interaction colliders were not modified.
- Existing `/graphics-test.html` and `/phase261-test.html` production-build boot/canvas regressions passed with no page errors.
- Production build and git whitespace checks passed; final build log accompanies this report.

## Reproduction
From repository root (Node, dependencies, Chromium runtime libraries required):
```
npm run build
node --test tests/waterfront-batching.test.mjs tests/npc-visibility-budget.test.mjs
node scripts/qa-waterfront.mjs BASELINE_DIST /tmp/water-before-mobile
node scripts/qa-waterfront.mjs dist /tmp/water-after-mobile
node scripts/qa-waterfront-compare.mjs /tmp/water-before-mobile /tmp/water-after-mobile
# Repeat the two rendering commands with --desktop and separate output folders.
node scripts/qa-waterfront-collision.mjs BASELINE_DIST dist
```
Build baseline `a0dc19b` in a separate worktree. Existing NPC/browser regression scripts can be run with their output redirected/copied outside old report folders to avoid overwriting the Optimization 1 evidence.

## Limitations and deployment gate
- Counts and image comparisons were measured using Chromium/SwiftShader, not physical Mali-G52 profiling. No physical-device FPS, GPU-time, thermal or battery improvement is claimed.
- Reduced draw submissions do not imply a 70.5% whole-game FPS improvement. Other world/CPU costs remain, and partial views have the explicitly reported small triangle increase.
- The 56.3 KiB buffer increase and temporary build-time merging are measurable costs. Actual phone driver/process memory and merge-time impact remain unmeasured.
- No new occlusion, LOD, physics or other optimization is included. Existing independent water-surface bounds and behavior are deliberately unchanged.
- Implementation/tests are committed before production deployment. Final deployment ID, commit and live-smoke status are supplied in the final report only after all gates pass.
