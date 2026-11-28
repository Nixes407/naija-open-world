# Saved Open-Source 3D Asset APIs & Repositories

Permanent reference of verified **CC0 1.0 (Public Domain)** 3D asset APIs and repositories saved for **Naija Open World**.

---

## 1. Poly Haven Public REST API (CC0)
- **Base API:** `https://api.polyhaven.com/`
- **Endpoints:**
  - List textures (873+): `https://api.polyhaven.com/assets?type=textures`
  - List 3D models (522+): `https://api.polyhaven.com/assets?type=models`
  - List HDRIs (999+): `https://api.polyhaven.com/assets?type=hdris`
  - Asset download URLs: `https://api.polyhaven.com/files/<slug>`
- **License:** CC0 1.0 Universal (commercial & non-commercial, no attribution required).

### Best Poly Haven PBR Textures for Lagos (512×512 mobile-optimized)
| Slug | Best Lagos Region Use |
| :--- | :--- |
| `red_laterite_soil_stones` | **Rural (Epe / Ibeju)** — authentic red laterite unpaved dirt roads & village terrain |
| `road_damaged` / `worn_asphalt` | **Ghetto (Ajegunle / Mushin)** — cracked, patched mainland streets |
| `worn_mossy_plasterwall` | **Ghetto (Ajegunle / Mushin)** — humid, damp Lagos tenement facades |
| `rusty_metal_shutter` / `painted_metal_shutter` | **Ghetto & Mainland Shops** — realistic corrugated roll-up shop shutters |
| `interlocking_concrete_pavers` | **First Class (Lekki Phase 1 / VI)** — Nigerian interlocking estate driveways |
| `precast_concrete_wall` / `cracked_concrete_wall` | **Mainland & Outskirts** — raw sandcrete/concrete compound fences & uncompleted plots |
| `stone_pavers` / `patio_tiles` | **Celebrities (Banana Island / Ikoyi)** — luxury travertine walkways & pool decks |
| *(Already integrated)* `rusty_corrugated_iron`, `damaged_plaster`, `marble_01`, `asphalt_02`, `corrugated_iron`, `concrete_pavers_02`, `coast_sand_01`, `wood_planks_dirt` | Currently live in `public/assets/textures/` |

### Best Poly Haven 3D Models for Lagos (GLTF — downsample textures to 256–512px before bundling)
| Slug | Raw 1K Size | Best Lagos Use (InstancedMesh) |
| :--- | :---: | :--- |
| `Barrel_01` / `Barrel_02` | ~677 KB | Ghetto water/fuel storage drums & roadside mechanic spots |
| `security_camera_01` | ~1.7 MB | Banana Island Gatehouses & Lekki gated estate perimeters |
| `street_lamp_01` | ~2.1 MB | Upscale Ikoyi / Banana Island boulevard lighting |
| `old_tyre` | ~2.2 MB | Ajegunle/Mushin vulcanizer shops, gutters & rooftop roof-weights |
| `plastic_jerrycan` / `metal_jerrycan` | ~2.4 MB | Authentic 25L water kegs at boreholes & petrol station queues |
| `bananas` | ~2.4 MB | Epe village & Mushin roadside plantain/banana stalls |
| `power_box_01` | ~2.7 MB | Street-corner NEPA feeder pillars & estate distribution boxes |
| `plastic_crate_01` | ~3.1 MB | Market stalls, Buka cold-drink crates & Oshodi hawker stands |
| `concrete_road_barrier` | ~3.7 MB | Banana Island security checkpoints & LASTMA roadblocks |
| `metal_trash_can` | ~4.9 MB | Street-side urban waste bins |
| `exterior_aircon_unit` | ~7.5 MB | Wall-mounted AC condensers on Lekki duplexes & VI offices |
| `modular_wooden_pier` | ~7.7 MB | Lagos Lagoon / Makoko / Epe wooden waterfront jetties |

### Best Poly Haven Sky HDRIs for Lagos Lighting / Reflections
- `kloofendal_48d_partly_cloudy_puresky` — bright tropical midday sky & glass tower reflections
- `belfast_sunset_puresky` / `the_sky_is_on_fire` — warm Harmattan orange-gold Lagos dusk
- `rogland_clear_night` / `dikhololo_night` — clear deep Lagos night sky

---

## 2. ToxSam Open-Source 3D Assets Registry (CC0)
- **Repository:** `https://github.com/toxsam/open-source-3D-assets`
- **Catalog JSON:** `https://raw.githubusercontent.com/ToxSam/open-source-3d-assets/main/data/projects.json`
- **Model Storage Base:** `https://raw.githubusercontent.com/ToxSam/cc0-models-Polygonal-Mind/main/projects/`
- **Scale:** 18 Polygonal Mind collections, **991+ CC0 GLB models** ready for Three.js `GLTFLoader`.

### Best ToxSam Collections & GLBs for Lagos (optimize embedded textures for mobile!)
| Collection | Best Models | Raw GLB Size | Best Lagos Region Use |
| :--- | :--- | :---: | :--- |
| `pm-ca-world` | `Column_01`, `Column_Base_01`, `Light_Streetlight_01`, `Bench_01–03`, `Pot_01–02` | 478 KB – 2.6 MB | **Celebrities (Banana Island)** — classical mansion portico columns, estate lamps & planters |
| `pm-momuspark` | `Str_Fountain_01_Art`, `Bench_01_Art`, `Fence_01_Art`, `Tree_01_Art–04` | 1.2 MB | **Celebrities & First Class** — grand estate courtyard fountains & landscaped parks |
| `pm-medieval-fair` | `Cart`, `Booth_Food01`, `Booth_Food02`, `Barrel`, `Fair_Flags_Line` | 914 KB – 3.9 MB | **Rural (Epe) & Ghetto (Mushin)** — street vendor pushcarts (Mai Ruwa / fruit carts) & food stalls |
| `pm-avatar-show` | `Banana_Plant`, `Pot_Plant`, `Sofa`, `Arm_Chair`, `Table_Round_01` | ~4.0 MB | **Rural & Banana Island** — tropical banana plants & mansion poolside patio furniture |
| `pm-transit` | `Train_01_Art`, `Train_Track_01`, `Tower_Station_Sign_Art` | ~2.4 MB | **Future Milestone** — Lagos Blue Line / Red Line Metro rail system |
| `pm-avatar-garden` | `PalmTree02`, `PalmTree03`, `Bush01–09`, `Bridge01` | ~13.8 MB *(needs heavy texture compression before mobile use)* | Tropical hero palm landmarks & bushes |

---

## Mobile Optimization Rule (Mandatory Before Adding Assets)
1. **PBR Textures:** Resize every Diffuse / Normal / Roughness map to `512×512` JPEG (quality 80–82, ~30–60 KB/file) and register in `src/core/AssetManager.js` (`PBR_SETS`).
2. **3D Models (GLB/GLTF):** Repack / resize embedded textures to `256px`–`512px` JPEG so each bundled model stays **≤ 300–500 KB**, and render repeated props via **`assets.spawnInstancedProp()` (`THREE.InstancedMesh`)** so hundreds of instances cost **1 draw call**.
