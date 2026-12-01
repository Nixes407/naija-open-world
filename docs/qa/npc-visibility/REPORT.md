# Optimization 1: quest and economy NPC visibility/animation

## Scope and implementation
Only quest/vendor character presentation is optimized. All 4 quest NPCs and 12 economy NPCs are retained, at their original positions, with original models, archetypes, materials, animations, dialogue and interactions. Buildings, roads, world design, vehicles, physics, ambient crowd logic and unrelated rendering are unchanged.

Runtime files:
- `src/graphics/NPCVisibilityBudget.js`: reusable per-system consumer of the existing graphics profile (not a tier-selection/graphics-management system). Distance + padded world-sphere/frustum relevance; 8m distance exit hysteresis; near-18m animation safety zone; no hidden-time catchup; immediate first-visible-frame mixer refresh; counters.
- `src/core/AssetManager.js`: opt-in `prepareNPCIdleCulling`, invoked only for quest/vendor rigs after styling and selecting/filtering the existing idle clip. Samples 33 poses (32 intervals), builds conservative deformed per-SkinnedMesh box/sphere envelopes, includes hair/hats in a model envelope, pads envelopes by 20% of diagonal. Enables per-mesh frustum culling only for these rigs. The generic loader retains its previous flags for player/crowd rigs, avoiding changes to walk/jump/combat bounds.
- `src/systems/MissionSystem.js`: register styled NPC models/mixers, gate skeleton and decorative-marker animation, expose real counters. Quest marker objects remain available; positions, mission availability, proximity checks, tracking, dialogue and requirements are unchanged. Nearby facing behavior remains active and is counted as an AI/facing update.
- `src/systems/EconomySystem.js`: register each vendor/guard model/mixer, apply the same presentation policy; retain every shop/ATM/food proximity test and interaction. Register static rigs even if no animation clip is supplied.
- `src/graphics/MainGameGraphicsProfiles.js`: add animation cadence parameters only; reuse existing `npcCullDistance` (65/110/175m). Existing resolution, shadows, fog, IBL, traffic and ambient crowd parameters are unchanged.
- `src/graphics/MainGameGraphicsManager.js`: forward active profile to missions/economy alongside its existing consumers. RECOMMENDED uses its current active tier.
- `src/main.js`: wire camera and those system references.

### Why the original culling flag was unsafe to flip globally
Bind-pose geometry bounds do not follow skinned deformation, and hats/hair can be bone-attached. Simply enabling frustum culling risks disappearing limbs/characters. The scoped implementation computes bounds for the actual stationary idle clip and accessories. It also calls `SkinnedMesh.updateMatrixWorld` during sampling to update bindMatrixInverse: generic updateWorldMatrix alone does not invoke that skinning override and produced invalid oversized bounds during initial QA. That issue was fixed before final tests.

Sampling is conservative, not an analytic extrema proof. Independent timestamps were tested. If these NPCs later receive different clips or dynamically changed accessories, bounds must be rebuilt. Other actors' walk/combat animation bounds are outside this task.

## Profile behavior
Distances are horizontal from the player; padded full-character spheres drive view tests. Exit hysteresis adds 8m to the distance of a previously relevant character. A close actor within 18m stays animation-ready even behind the camera, while per-mesh frustum culling can still avoid its draw. This intentional small safety budget prevents obvious freezing during fast turns/interactions.

| Active tier | Enter distance | <=18m | 18–35m visible | >35m visible | Irrelevant |
|---|---:|---|---|---|---|
| LOW | 65m | Every game update | <=30Hz | <=20Hz | No mixer update, model hidden |
| MEDIUM | 110m | Every game update | <=30Hz | <=30Hz | No mixer update, model hidden |
| HIGH | 175m | Every game update | Every game update | Every game update | No mixer update, model hidden |
| RECOMMENDED | Current active tier | Current tier | Current tier | Current tier | Current tier |

Cadences are simulation-update caps, not promises of real 30/60 FPS. At 60 deterministic updates/second, LOW 5m/30m/50m measured 60/30/20 mixer calls per second; MEDIUM 50m measured 30; HIGH 50m measured 60. Hidden accumulation is discarded, so returning characters do not attempt minutes of catchup or jump animation phase.

## Controlled before/after evidence
Baseline: production build of `d387f9b`, copied outside the repository before any source change. After: final production build of this change. Mobile/touch viewport 844x390, DPR 2, LOW, DRS off, same fixed player/camera for each pair. Waited for all 16 target NPCs plus all 8 mobile crowd-pool models before sampling. Stopped autonomous RAF, explicitly updated both NPC systems and rendered a controlled frame, with per-material-group `onBeforeRender` draw/triangle accounting. Counted mixer calls across 120 subsequent 1/60s system updates. Static camera avoids comparing different views or animation time-dependent free-running frames.

**These are workload counts, not physical Mali-G52 FPS measurements.** Original diagnosis's 113 draws/~235k triangles came from a different free-running view. The new baseline is intentionally remeasured, not substituted into that old view.

### Scene A — Oshodi road-facing
Player `(136,0.2,-136)`; camera `(136,3,-130)` looking at `(136,1,-145)`.

| Metric | Before | After |
|---|---:|---:|
| Quest NPC-group draw calls | 24 | 0 |
| Economy NPC-group draw calls | 72 | 0 |
| Combined draw calls | 96 | 0 |
| Combined triangle submissions | 232,798 | 0 |
| Loaded target NPCs | 16 | 16 |
| Quest mixers receiving updates | 4 | 0 |
| Economy mixers receiving updates | 12 | 1 |
| Mixer calls / 120 simulation ticks | 1,920 | 120 |
| After-policy relevant / culled | — | 1 / 15 |

One nearby economy character intentionally retains animation inside the near safety radius, but is outside this camera's actual per-mesh render frustum. Thus “relevant” is not synonymous with “drawn on screen.” Preliminary pre-bounds-correction runs reported zero mixers; the table above supersedes those with the final implementation's 1 near-safe mixer.

### Scene B — nearby Oshodi vendor-facing
Player `(122,0.2,-124)`; camera `(122,2,-121)` looking at `(121.85,1,-126.72)`.

| Metric | Before | After |
|---|---:|---:|
| Quest NPC-group draw calls | 27 | 2 (retained quest marker geometry) |
| Economy NPC-group draw calls | 75 | 9 |
| Combined draw calls | 102 | 11 |
| Combined triangle submissions | 233,666 | 15,748 |
| Loaded target NPCs | 16 | 16 |
| Mixers receiving updates | 16 | 1 |
| Mixer calls / 120 simulation ticks | 1,920 | 120 |
| After-policy relevant / culled | — | 1 / 15 |

Vendor-facing reduction: **89.2% fewer target-group draw calls, 93.3% fewer target-group triangle submissions, 93.75% fewer mixer calls**. These are not whole-game percentages or FPS gains. Quest markers are intentionally not deleted/hidden by model visibility, so some marker draws remain.

### AI / proximity processing
These NPCs have no locomotion AI. Quest-givers retain face-player behavior within 22m; none were in that range in either fixed scene, so quest AI/facing updates were 0. Economy actors are stationary vendors/guards: 0 locomotion AI updates. All 4 quest and all 9 economy-location proximity checks remain enabled every system update before and after; they are lightweight and needed to keep mission/economy interactions responsive regardless of visibility. This change does not claim to stop all CPU work for invisible actors or optimize ambient crowd AI.

## Verification results
- `node --test tests/npc-visibility-budget.test.mjs`: **12/12 passed**. Includes frustum-edge sphere retention, near-camera safety, distance hysteresis, live profile transitions, cadence, pause/resume and counter semantics.
- Production browser integration: **64/64 checks on mobile-sized touch viewport and 64/64 on desktop viewport**, no page errors. See JSON files for exact individual checks; counts are taken from the final recorded result, not a hand-merged list.
- Validated LOW/MEDIUM/HIGH/RECOMMENDED forwarding; tier-specific distances; real mixer cadence; entering/leaving view and distance; immediate animation resume without accumulated hidden time.
- Independent skinning bounds check across all 16 characters at 67 non-training clip timestamps: **9,015,721 vertex visits**, zero box/sphere containment violations; all target character meshes frustum-enabled. This is coverage of the existing idle clips, not arbitrary future animations.
- All four quest prompts/dialogues/markers, all nine food/shop/bank location prompts/menus tested. No remote mission acceptance or interaction-rule changes introduced. Full multi-stage mission playthroughs and purchases/cloud writes were not performed.
- `/graphics-test.html` and `/phase261-test.html`: production-build regression boot/canvas checks passed, HTTP 200 and no page errors.
- Production build and git whitespace checks passed. Final build output recorded separately; no isolated test page modified.
- Nearby quest NPC screenshots inspected on both viewports; models and markers retained. Screenshots are controlled-camera checks, not physical-device captures.

## Reproduce
From repository root after installing dependencies and Chromium runtime libraries:
```
npm run build
node --test tests/npc-visibility-budget.test.mjs
node scripts/qa-npc-visibility.mjs
node scripts/qa-npc-visibility.mjs --desktop
node scripts/qa-npc-regression.mjs
node scripts/qa-npc-measure.mjs dist /tmp/npc-after.json
node scripts/qa-npc-measure.mjs dist /tmp/npc-after-vendor.json --vendor
```
The baseline production directory was retained at `/home/user/optimization1/baseline` for the same measurement script. To reproduce elsewhere, build parent commit `d387f9b` in a separate worktree; do not overwrite the current tree.

## Limitations / deployment gate
- No physical Mali-G52 FPS, thermal, battery, or GPU timing claim. Reduced submitted work is established, not a guaranteed phone frame rate.
- No building occlusion test: visibility is distance plus conservative frustum. Actors behind buildings but inside the viewing volume may still animate/render.
- Animated envelopes are precomputed once per NPC during loading, adding startup CPU work; no per-frame deformed-vertex bounds recomputation is added. Actual phone loading-time impact remains unmeasured.
- Other NPC systems, waterfront, world LOD, physics and material cleanup remain untouched.
- Production deployment is allowed only after all gates above pass. See final response for exact commit and deployment state; this report is committed with implementation, before deployment.
