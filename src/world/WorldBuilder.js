import * as THREE from 'three';
import assets from '../core/AssetManager.js';
import { mulberry32 } from '../core/Renderer.js';
import {
  BANANA_ISLAND_GATES,
  getRegionForCell,
  getRegionAt,
  LAGOS_MAP_CONFIG,
} from './LagosRegions.js';

/**
 * WorldBuilder.js (4-Region Expanded 1,300m Lagos Cityscape + Authentic PBR)
 * ---------------------------------------------------------------------------
 * Builds 144 full 54m x 54m city blocks across 4 deeply distinct Lagos Regions
 * using real Poly Haven CC0 3D PBR texture sets (`weathered_plaster`,
 * `rusty_zinc`, `marble`, `concrete_wall`, `zinc_roof`, `pavers`, `wood`, `soil`):
 *
 *   1. RURAL (Epe / Ibeju, NW):
 *      Spaced 1-storey weathered-plaster bungalows on red laterite plinths,
 *      wide timber verandas, rusty corrugated zinc roofs, cassava/maize plots,
 *      village market gazebo, and shared hand-pump wells + yellow 25L kegs.
 *
 *   2. GHETTO (Ajegunle / Mushin, NE):
 *      Authentic 1-to-3 storey "Face-Me-I-Face-You" tenement compounds using
 *      peeling `weathered_plaster` PBR & oxidized `rusty_zinc` roofs weighted
 *      with concrete blocks, recessed central dark passageways flanked by
 *      tenant doors, exposed PVC drain pipes, communal water drums, roadside
 *      container kiosks & shop shutters, Oshodi Motor Park, NNPC Station, and
 *      street-corner commercial boreholes + 25L kegs.
 *
 *   3. FIRST CLASS (Lekki Phase 1 / VI, SW):
 *      Contemporary Afro-modernist gated 2-storey Lekki duplexes (cantilevered
 *      concrete boxes, wood-slat accent facades, veined marble piers, frameless
 *      glass railings, private compound GeePee tanks + green Mikano gens) and
 *      Victoria Island reflective glass skyscrapers.
 *
 *   4. CELEBRITIES (Banana Island / Ikoyi, SE):
 *      Billionaire waterfront villas wrapped in real veined `marble` PBR, gold
 *      cornices, monumental portico columns, emerald lawns, glowing turquoise
 *      swimming pools, 24/7 Estate IPP lights, AND a continuous security
 *      perimeter fence with 2 manned Banana Island Security Gatehouses &
 *      animated red-and-white Boom Barriers!
 */

const RURAL_WALLS       = ['#C99E74', '#D7B992', '#B98C63', '#C8BDA8'];
const GHETTO_WALLS      = ['#D98245', '#E4CEA4', '#C3B198', '#A6433A', '#B8CBBF', '#D4BEA0'];
const FIRST_CLASS_WALLS = ['#F6F7F9', '#F0E8D8', '#E3996D', '#EFE1B8', '#DCE4EC', '#D2E4DB'];
const ZINC_ROOFS_RUSTED = ['#A6372A', '#8F4930', '#5C646B', '#7E492B', '#2C5B42', '#B56B45'];
const ZINC_ROOFS_CLEAN  = ['#1E74B8', '#C4424E', '#2B343E', '#C45724', '#1C6848', '#D46072', '#278CC4'];

export default class WorldBuilder {
  constructor(scene) {
    this.scene  = scene;
    this._group = new THREE.Group();
    this._group.name = 'city';
    scene.add(this._group);

    // Separate dynamic group (NOT merged into static batch) for animated boom barriers!
    this._gateGroup = new THREE.Group();
    this._gateGroup.name = 'banana_island_gates';
    scene.add(this._gateGroup);

    /** Exact building/wall colliders: { x, z, w, d, h, region, kind } */
    this.buildingData = [];
    /** Removable solid physics boxes at the 2 Banana Island Gatehouses */
    this.estateGateBlockers = [];
    /** Animated red/white boom barrier pivots (rotated open when player clears security) */
    this.estateGateArms = [];
    /** AnimationMixers for real rigged 3D Banana Island Estate Security Guards */
    this._guardMixers = [];

    this.districts = [];
    this._cityConfig = null;
    this._mats = null;
  }

  _initSharedMaterials() {
    if (this._mats) return this._mats;

    // NEPA-dependent Mainland windows (subtle interior warmth in daylight -> bright warm glow at dusk/night!)
    const winTex = assets.getLagosWindowTextures();
    const winMat = new THREE.MeshStandardMaterial({
      map: winTex.map,
      emissiveMap: winTex.emissiveMap,
      emissive: new THREE.Color('#ffcf7a'),
      emissiveIntensity: 0.18,
      roughness: 0.18,
      metalness: 0.45,
      envMapIntensity: 1.25,
    });
    assets.registerNepaMaterial(winMat, { minIntensity: 0.16, maxIntensity: 1.15, generatorBacked: false });

    const winMatPowered = winMat.clone();
    assets.registerNepaMaterial(winMatPowered, { minIntensity: 0.22, maxIntensity: 1.25, generatorBacked: true });

    // Glowing Exterior Building Light Bulbs / Porch Lamps / Shop Security Bulbs!
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fff9e6',
      emissive: new THREE.Color('#ffd073'),
      emissiveIntensity: 0.65,
      roughness: 0.15,
      metalness: 0.05,
    });
    assets.registerNepaMaterial(bulbMat, { minIntensity: 0.55, maxIntensity: 2.5, generatorBacked: false });

    const bulbMatPowered = new THREE.MeshStandardMaterial({
      color: '#fffdf2',
      emissive: new THREE.Color('#ffe094'),
      emissiveIntensity: 0.85,
      roughness: 0.12,
      metalness: 0.05,
    });
    assets.registerNepaMaterial(bulbMatPowered, { minIntensity: 0.75, maxIntensity: 2.8, generatorBacked: true });

    const towerTex = assets.getGlassTowerTextures();
    const towerMat = new THREE.MeshStandardMaterial({
      map: towerTex.map,
      emissiveMap: towerTex.emissiveMap,
      emissive: new THREE.Color('#ffe2aa'),
      emissiveIntensity: 0,
      roughness: 0.09,
      metalness: 0.82,
      envMapIntensity: 1.55,
    });
    assets.registerNepaMaterial(towerMat, { maxIntensity: 1.05, generatorBacked: true });

    const mansionGlassMat = new THREE.MeshStandardMaterial({
      color: '#1b354b',
      emissive: '#ffdca0',
      emissiveIntensity: 0,
      roughness: 0.08,
      metalness: 0.85,
      envMapIntensity: 1.6,
    });
    assets.registerNepaMaterial(mansionGlassMat, { maxIntensity: 0.65, generatorBacked: true });

    const poolWaterMat = new THREE.MeshStandardMaterial({
      color: '#00b4d8',
      emissive: '#0096c7',
      emissiveIntensity: 0.35,
      roughness: 0.14,
      metalness: 0.15,
    });

    // Real Poly Haven CC0 Rusty Metal Roll-Up Shop Shutter PBR!
    const shutterMat = assets.createPBRMaterial('metal_shutter', {
      color: '#bfc5c8',
      repeatX: 1,
      repeatY: 1,
      roughness: 0.62,
      metalness: 0.45,
      normalScale: 0.9,
      cacheKey: 'lagos_metal_shutter',
    });

    // NEW Poly Haven CC0 Veined White Marble PBR!
    const marbleMat = assets.createPBRMaterial('marble', {
      color: '#f8f6f1',
      repeatX: 3,
      repeatY: 2,
      roughness: 0.32,
      metalness: 0.06,
      normalScale: 0.35,
      cacheKey: 'lagos_luxury_marble',
    });

    const charcoalAccentMat = assets.createPBRMaterial('concrete_wall', {
      color: '#2e3338',
      repeatX: 2,
      repeatY: 2,
      roughness: 0.78,
      normalScale: 0.45,
      cacheKey: 'lagos_charcoal_accent',
    });

    const woodSlatMat = assets.createPBRMaterial('wood', {
      color: '#9e6b3b',
      repeatX: 3,
      repeatY: 2,
      roughness: 0.75,
      normalScale: 0.7,
      cacheKey: 'lagos_lekki_wood_slat',
    });

    const ironMat      = new THREE.MeshStandardMaterial({ color: '#1e2226', roughness: 0.55, metalness: 0.72 });
    const darkCorridor = new THREE.MeshStandardMaterial({ color: '#131110', roughness: 0.96 });
    const tankBlackMat = new THREE.MeshStandardMaterial({ color: '#161a1f', roughness: 0.38, metalness: 0.15 });
    const drumBlueMat  = new THREE.MeshStandardMaterial({ color: '#1565c0', roughness: 0.45, metalness: 0.1 });
    const mikanoMat    = new THREE.MeshStandardMaterial({ color: '#1b5e20', roughness: 0.45, metalness: 0.4 });
    const acWhiteMat   = new THREE.MeshStandardMaterial({ color: '#d8d6ce', roughness: 0.55, metalness: 0.2 });
    const goldTrimMat  = new THREE.MeshStandardMaterial({ color: '#cfa648', roughness: 0.32, metalness: 0.78 });
    const woodMat      = assets.createPBRMaterial('wood', {
      color: '#7a5738', repeatX: 1, repeatY: 2, roughness: 0.9, cacheKey: 'wb_rural_wood',
    });
    const concreteTrimMat = assets.createPBRMaterial('concrete_wall', {
      color: '#b7afa0', repeatX: 2, repeatY: 1, roughness: 0.92, normalScale: 0.65, cacheKey: 'lagos_concrete_trim',
    });
    const blockGreyMat = assets.createPBRMaterial('concrete_wall', {
      color: '#888784', repeatX: 3, repeatY: 1, roughness: 0.95, normalScale: 0.85, cacheKey: 'lagos_sandcrete_block',
    });
    const courtyardPaverMat = assets.createPBRMaterial('interlock_pavers', {
      color: '#adb4bc', repeatX: 7, repeatY: 7, roughness: 0.86, normalScale: 0.72, cacheKey: 'lagos_courtyard_interlock',
    });
    const luxuryDrivewayMat = assets.createPBRMaterial('luxury_stone', {
      color: '#e5e0d4', repeatX: 5, repeatY: 6, roughness: 0.72, normalScale: 0.55, cacheKey: 'lagos_luxury_driveway',
    });
    const luxuryLawnMat = new THREE.MeshStandardMaterial({ color: '#3b7a37', roughness: 0.92 });
    const farmSoilMat = assets.createPBRMaterial('soil', {
      color: '#7a4f2c', repeatX: 4, repeatY: 4, roughness: 0.96, cacheKey: 'rural_farm_soil',
    });
    const lateritePlinthMat = assets.createPBRMaterial('laterite_road', {
      color: '#bc7546', repeatX: 2, repeatY: 1, roughness: 0.96, normalScale: 0.95, cacheKey: 'rural_laterite_plinth',
    });
    const cropGreenMat = new THREE.MeshStandardMaterial({ color: '#4c8c32', roughness: 0.88 });
    const kegMat       = new THREE.MeshStandardMaterial({ color: '#FBC02D', roughness: 0.42, metalness: 0.05 });
    const capMat       = new THREE.MeshStandardMaterial({ color: '#D32F2F', roughness: 0.5 });

    const awningMats = ['#b71c1c', '#1565c0', '#2e7d32', '#ef6c00', '#6a1b9a', '#00695c'].map((hex) =>
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.78, metalness: 0.05 })
    );
    const kioskMats = ['#1565c0', '#c62828', '#2e7d32', '#f9a825'].map((hex) =>
      assets.createPBRMaterial('rusty_zinc', {
        color: hex, repeatX: 2, repeatY: 1, roughness: 0.65, metalness: 0.35, cacheKey: `kiosk_zinc_${hex}`,
      })
    );

    const viCanopyMat = new THREE.MeshStandardMaterial({ color: '#203a4f', roughness: 0.2, metalness: 0.65 });
    const beaconMat   = new THREE.MeshStandardMaterial({ color: '#ff1744', emissive: '#ff1744', emissiveIntensity: 1.8 });
    const glassRailMat = new THREE.MeshStandardMaterial({
      color: '#1b3549', roughness: 0.18, metalness: 0.6, transparent: true, opacity: 0.78,
    });
    const boreSignTex = assets.createSignBoardTexture(
      'COMMUNITY BOREHOLE',
      'FETCH WATER ₦50 / 25L KEG  •  MAI RUWA',
      '#0277BD', '#FFFFFF', '#FFD700'
    );
    const boreSignMat = new THREE.MeshStandardMaterial({ map: boreSignTex, roughness: 0.45 });

    this._mats = {
      winMat, winMatPowered, bulbMat, bulbMatPowered, towerMat, mansionGlassMat, poolWaterMat,
      shutterMat, ironMat, darkCorridor, tankBlackMat, drumBlueMat, mikanoMat,
      acWhiteMat, marbleMat, charcoalAccentMat, woodSlatMat, goldTrimMat, woodMat,
      concreteTrimMat, blockGreyMat, courtyardPaverMat, luxuryDrivewayMat, luxuryLawnMat,
      farmSoilMat, lateritePlinthMat, cropGreenMat, kegMat, capMat,
      awningMats, kioskMats, viCanopyMat, beaconMat, glassRailMat, boreSignMat,
    };
    return this._mats;
  }

  /**
   * Real 3D PC-GTA Architectural Framed Window with protruding surround,
   * overhead concrete sun-hood lintel, sill, aluminum mullions & reflective glass!
   */
  _addFramedWindow(parent, x, y, z, rotY = 0, w = 1.45, h = 1.45, powered = false) {
    const M = this._mats;
    const wg = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, h + 0.20, 0.16), M.charcoalAccentMat);
    wg.add(frame);

    // Protruding concrete sun-hood lintel (signature Lagos architectural brow!)
    const hood = new THREE.Mesh(new THREE.BoxGeometry(w + 0.36, 0.14, 0.34), M.concreteTrimMat);
    hood.position.set(0, h / 2 + 0.10, 0.10);
    wg.add(hood);

    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.32, 0.12, 0.30), M.concreteTrimMat);
    sill.position.set(0, -h / 2 - 0.08, 0.08);
    wg.add(sill);

    const pane = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, 0.14),
      powered ? M.winMatPowered : M.winMat
    );
    pane.position.z = 0.03;
    wg.add(pane);

    // Crisp aluminum window cross-mullions (PC-GTA glass depth!)
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.18), M.charcoalAccentMat);
    vBar.position.z = 0.04;
    wg.add(vBar);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.18), M.charcoalAccentMat);
    hBar.position.set(0, 0.08, 0.04);
    wg.add(hBar);

    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    parent.add(wg);
  }

  /**
   * Real 3D Exterior Building Light Bulb / Wall Sconce / Shop Porch Lamp:
   * mounting plate, angled arm/hood, and warm glowing glass bulb globe!
   */
  _addWallLightBulb(parent, x, y, z, rotY = 0, powered = false, luxury = false) {
    const M = this._mats;
    const lg = new THREE.Group();

    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.22, 0.06),
      luxury ? M.goldTrimMat : M.ironMat
    );
    plate.position.set(0, 0, 0.03);
    lg.add(plate);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.28), luxury ? M.goldTrimMat : M.ironMat);
    arm.position.set(0, 0.04, 0.16);
    lg.add(arm);

    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(luxury ? 0.15 : 0.18, 0.12, 5),
      luxury ? M.goldTrimMat : M.ironMat
    );
    shade.position.set(0, 0.02, 0.28);
    lg.add(shade);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(luxury ? 0.115 : 0.105, 5, 4),
      powered ? M.bulbMatPowered : M.bulbMat
    );
    bulb.position.set(0, -0.07, 0.28);
    lg.add(bulb);

    lg.position.set(x, y, z);
    lg.rotation.y = rotY;
    parent.add(lg);
  }

  /**
   * Real 3D Building Entrance Door with surround frame, threshold step,
   * recessed door leaf/double doors, gleaming handle & overhead transom!
   * styles: 'wood' | 'steel' | 'glass_double' | 'luxury_double'
   */
  _addBuildingDoor(parent, x, y, z, rotY = 0, style = 'wood') {
    const M = this._mats;
    const dg = new THREE.Group();
    const isDouble = style === 'glass_double' || style === 'luxury_double';
    const dw = isDouble ? 2.6 : 1.2;
    const dh = isDouble ? 2.75 : 2.25;

    // Concrete entry threshold step
    const step = new THREE.Mesh(new THREE.BoxGeometry(dw + 0.45, 0.16, 0.55), M.concreteTrimMat);
    step.position.set(0, 0.08, 0.2);
    dg.add(step);

    // Outer 3D door frame jambs + header
    const frameMat = style === 'luxury_double' ? M.goldTrimMat : M.charcoalAccentMat;
    const header = new THREE.Mesh(new THREE.BoxGeometry(dw + 0.24, 0.18, 0.24), frameMat);
    header.position.set(0, dh + 0.09, 0.06);
    dg.add(header);
    for (const sx of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.14, dh, 0.22), frameMat);
      jamb.position.set(sx * (dw / 2 + 0.05), dh / 2, 0.05);
      dg.add(jamb);
    }

    // Recessed door leaf / leaves
    const leafMat =
      style === 'glass_double'  ? M.mansionGlassMat :
      style === 'luxury_double' ? M.woodSlatMat :
      style === 'steel'         ? M.ironMat : M.woodMat;

    if (isDouble) {
      const leafW = dw / 2 - 0.04;
      for (const sx of [-1, 1]) {
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, dh - 0.08, 0.10), leafMat);
        leaf.position.set(sx * (leafW / 2 + 0.02), dh / 2, 0.04);
        dg.add(leaf);

        // Tall architectural vertical pull-bar handle
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.58, 0.12), M.goldTrimMat);
        handle.position.set(sx * 0.14, 1.22, 0.12);
        dg.add(handle);
      }
      // Center seam bar
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.05, dh - 0.06, 0.12), frameMat);
      seam.position.set(0, dh / 2, 0.06);
      dg.add(seam);
    } else {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(dw - 0.06, dh - 0.08, 0.10), leafMat);
      leaf.position.set(0, dh / 2, 0.04);
      dg.add(leaf);

      // Decorative recessed panel trim & brass knob handle
      const trim = new THREE.Mesh(new THREE.BoxGeometry(dw - 0.34, dh * 0.38, 0.12), frameMat);
      trim.position.set(0, dh * 0.66, 0.045);
      dg.add(trim);
      const knob = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.12), M.goldTrimMat);
      knob.position.set(dw * 0.34, 1.08, 0.11);
      dg.add(knob);
    }

    // Small glazed transom fanlight above door!
    const transom = new THREE.Mesh(new THREE.BoxGeometry(dw - 0.1, 0.34, 0.12), M.winMatPowered);
    transom.position.set(0, dh + 0.34, 0.04);
    dg.add(transom);

    dg.position.set(x, y, z);
    dg.rotation.y = rotY;
    parent.add(dg);
  }

  getDistrictAt(x, z) {
    return getRegionAt(x, z).name;
  }

  /* ------------------------------------------------------------------------ */
  /* Shared Sub-Assemblies                                                    */
  /* ------------------------------------------------------------------------ */

  _addPitchedRoof(parent, w, d, h, roofColor, rusty = false) {
    const pbrSet = rusty ? 'rusty_zinc' : 'zinc_roof';
    const roofMat = assets.createPBRMaterial(pbrSet, {
      color: roofColor,
      repeatX: 3,
      repeatY: 3,
      roughness: rusty ? 0.76 : 0.48,
      metalness: rusty ? 0.28 : 0.36,
      normalScale: rusty ? 1.05 : 0.78,
      cacheKey: `lagos_${pbrSet}_${roofColor}`,
    });
    const overhang = 0.82;
    const rw = w + overhang * 2;
    const rd = d + overhang * 2;
    const ridgeH = Math.min(3.1, Math.max(1.6, Math.min(w, d) * 0.24));

    if (!rusty) {
      // Authentic 4-sided Nigerian long-span HIPPED roof (just like real Lagos estates & duplexes!)
      const hipGeo = new THREE.ConeGeometry(Math.SQRT1_2, ridgeH, 4);
      hipGeo.rotateY(Math.PI / 4);
      hipGeo.scale(rw, 1, rd);
      hipGeo.translate(0, h + ridgeH / 2, 0);
      const mesh = new THREE.Mesh(hipGeo, roofMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
    } else {
      const shape = new THREE.Shape();
      shape.moveTo(-rd / 2, 0);
      shape.lineTo(0, ridgeH);
      shape.lineTo(rd / 2, 0);
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, { depth: rw, bevelEnabled: false });
      geo.rotateY(Math.PI / 2);
      geo.translate(-rw / 2, h, 0);

      const mesh = new THREE.Mesh(geo, roofMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }

    const eave = new THREE.Mesh(new THREE.BoxGeometry(rw + 0.14, 0.24, rd + 0.14), this._mats.concreteTrimMat);
    eave.position.y = h - 0.04;
    parent.add(eave);

    // Authentic Lagos Ghetto detail: concrete blocks placed along rusty zinc eaves to fight windstorms!
    if (rusty) {
      for (const bx of [-w * 0.35, 0, w * 0.35]) {
        const blk = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.25), this._mats.blockGreyMat);
        blk.position.set(bx, h + 0.22, d / 2 + 0.35);
        parent.add(blk);
      }
    }
  }

  _addGeePeeTank(parent, x, y, z, onStanchion = true) {
    const M = this._mats;
    const g = new THREE.Group();
    let baseY = 0;
    if (onStanchion) {
      const standH = 2.4;
      const legGeo = new THREE.CylinderGeometry(0.05, 0.06, standH, 5);
      for (const [lx, lz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) {
        const leg = new THREE.Mesh(legGeo, M.ironMat);
        leg.position.set(lx, standH / 2, lz);
        g.add(leg);
      }
      const deck = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 1.4), M.ironMat);
      deck.position.y = standH;
      g.add(deck);
      baseY = standH + 0.05;
    }
    // Iconic Lagos Royal-Blue GeePee tanks (65%) & classic Black tanks (35%)!
    const useBlue = Math.abs(Math.round(x * 7 + z * 13)) % 3 !== 0;
    const tankMat = useBlue ? M.drumBlueMat : M.tankBlackMat;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 1.45, 9), tankMat);
    body.position.y = baseY + 0.72;
    g.add(body);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.12, 8), tankMat);
    lid.position.y = baseY + 1.5;
    g.add(lid);
    g.position.set(x, y, z);
    parent.add(g);
  }

  _addCommunityBorehole(parent, x, z, withTank = true) {
    const M = this._mats;
    const g = new THREE.Group();
    if (withTank) {
      this._addGeePeeTank(g, -0.95, 0, 0, true);
      this._addGeePeeTank(g,  0.95, 0, 0, true);
    } else {
      const well = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.92, 0.95, 10), M.blockGreyMat);
      well.position.y = 0.48;
      g.add(well);
      const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.4, 7), M.ironMat);
      pump.position.set(0.45, 0.85, 0);
      g.add(pump);
    }

    const tapWall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.45, 0.42), M.concreteTrimMat);
    tapWall.position.set(0, 0.72, 1.25);
    g.add(tapWall);

    const sign = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.78, 0.10), M.boreSignMat);
    sign.position.set(0, 1.95, 1.28);
    g.add(sign);

    for (const [kx, kz, kr] of [[-1.1, 2.0, 0.2], [-0.3, 2.2, -0.3], [0.6, 2.0, 0.5], [1.3, 2.3, 0.1]]) {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.24), M.kegMat);
      body.position.set(kx, 0.23, kz);
      body.rotation.y = kr;
      g.add(body);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 6), M.capMat);
      cap.position.set(kx, 0.50, kz);
      g.add(cap);
    }

    g.position.set(x, 0, z);
    parent.add(g);
  }

  /* ------------------------------------------------------------------------ */
  /* 1. RURAL REGION (Epe / Ibeju-Lekki) — Weathered Bungalows & Farmland     */
  /* ------------------------------------------------------------------------ */

  _buildRuralBlock(cx, cz, rand, r, c) {
    const M = this._mats;
    const g = new THREE.Group();

    if (r === 2 && c === 2) {
      this._addCommunityBorehole(g, 0, -6, false);
      this.buildingData.push({ x: cx, z: cz - 6, w: 4.0, d: 3.4, h: 2.5, region: 'rural', kind: 'well' });

      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(5.2, 2.2, 6),
        assets.createPBRMaterial('rusty_zinc', { color: '#A8573B', repeatX: 2, repeatY: 2, cacheKey: 'lagos_rusty_zinc_#A8573B' })
      );
      roof.position.set(0, 4.1, 9);
      g.add(roof);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 3.1, 6), M.woodMat);
        post.position.set(Math.cos(a) * 4.2, 1.55, 9 + Math.sin(a) * 4.2);
        g.add(post);
      }
      g.position.set(cx, 0, cz);
      return g;
    }

    const slots = [[-11.5, -10.5], [11.5, 10.5]];
    for (const [ox, oz] of slots) {
      if (rand() < 0.25) {
        const farm = new THREE.Mesh(new THREE.PlaneGeometry(18, 16), M.farmSoilMat);
        farm.rotation.x = -Math.PI / 2;
        farm.position.set(ox, 0.02, oz);
        farm.receiveShadow = true;
        g.add(farm);

        for (let row = -6; row <= 6; row += 3) {
          const ridge = new THREE.Mesh(new THREE.BoxGeometry(15, 0.45, 1.0), M.cropGreenMat);
          ridge.position.set(ox, 0.22, oz + row);
          g.add(ridge);
        }
        continue;
      }

      const w = 10.5 + rand() * 3.5;
      const d = 8.5 + rand() * 2.8;
      const h = 3.2;
      const wallColor = RURAL_WALLS[Math.floor(rand() * RURAL_WALLS.length)];
      const roofColor = ZINC_ROOFS_RUSTED[Math.floor(rand() * ZINC_ROOFS_RUSTED.length)];
      // Real Poly Haven weathered plaster PBR!
      const wallMat = assets.createPBRMaterial('weathered_plaster', {
        color: wallColor, repeatX: 2, repeatY: 1, roughness: 0.94, normalScale: 0.95, cacheKey: `rural_plaster_${wallColor}`,
      });

      const house = new THREE.Group();
      // Red laterite earth foundation plinth
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.35, d + 2.3), M.lateritePlinthMat);
      plinth.position.set(0, 0.17, 1.0);
      house.add(plinth);

      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      body.position.y = h / 2 + 0.2;
      body.castShadow = true;
      body.receiveShadow = true;
      house.add(body);

      for (const px of [-w / 2 + 0.5, 0, w / 2 - 0.5]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, h, 6), M.woodMat);
        post.position.set(px, h / 2 + 0.2, d / 2 + 1.85);
        house.add(post);
      }

      // Framed 3D front & rear timber compound doors!
      this._addBuildingDoor(house, 0, 0.2, d / 2 + 0.04, 0, 'wood');
      this._addBuildingDoor(house, 0, 0.2, -d / 2 - 0.04, Math.PI, 'wood');
      // Glowing veranda light bulb above front door!
      this._addWallLightBulb(house, 0, 2.95, d / 2 + 0.04, 0, false, false);
      // Crisp 3D framed windows on Front, Back & Side walls!
      for (const wx of [-w * 0.3, w * 0.3]) {
        this._addFramedWindow(house, wx, 1.85, d / 2 + 0.04, 0, 1.25, 1.15, false);
        this._addFramedWindow(house, wx, 1.85, -d / 2 - 0.04, Math.PI, 1.25, 1.15, false);
      }
      for (const sx of [-1, 1]) {
        this._addFramedWindow(house, sx * (w / 2 + 0.04), 1.85, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, 1.3, 1.15, false);
      }

      this._addPitchedRoof(house, w, d + 2.0, h + 0.2, roofColor, true);
      house.position.set(ox, 0, oz);
      g.add(house);

      this.buildingData.push({ x: cx + ox, z: cz + oz, w, d: d + 1.8, h, region: 'rural', kind: 'bungalow' });
    }

    if ((r + c) % 3 === 0) {
      this._addCommunityBorehole(g, -13, 13, false);
      this.buildingData.push({ x: cx - 13, z: cz + 13, w: 3.6, d: 3.0, h: 2.2, region: 'rural', kind: 'well' });
    }

    g.position.set(cx, 0, cz);
    return g;
  }

  /* ------------------------------------------------------------------------ */
  /* 2. GHETTO REGION (Ajegunle / Mushin) — Authentic Face-Me-I-Face-You!     */
  /* ------------------------------------------------------------------------ */

  _makeGhettoBuilding(x, z, w, d, floors, rand, signIndex) {
    const M = this._mats;
    const floorH = 3.15;
    const h = floors * floorH;
    const group = new THREE.Group();

    const wallColor = GHETTO_WALLS[Math.floor(rand() * GHETTO_WALLS.length)];
    const roofColor = ZINC_ROOFS_RUSTED[Math.floor(rand() * ZINC_ROOFS_RUSTED.length)];
    // Mix authentic Poly Haven damaged plaster & tropical damp mossy plaster PBR!
    const plasterSet = rand() < 0.45 ? 'mossy_plaster' : 'weathered_plaster';
    const wallMat = assets.createPBRMaterial(plasterSet, {
      color: wallColor, repeatX: 2, repeatY: floors, roughness: 0.95, normalScale: 1.05, cacheKey: `ghetto_${plasterSet}_${wallColor}`,
    });

    // Exposed damp grey sandcrete lower foundation skirt
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.72, d + 0.14), M.blockGreyMat);
    skirt.position.y = 0.36;
    group.add(skirt);

    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    wall.position.y = h / 2;
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    // Authentic Face-Me-I-Face-You CENTRAL CORRIDOR ENTRYWAY + Real Steel Security Gate Door + Side Compound Door!
    const corridorW = 2.05;
    const corridorH = 2.45;
    for (const zSign of [-1, 1]) {
      const opening = new THREE.Mesh(new THREE.BoxGeometry(corridorW, corridorH, 0.24), M.darkCorridor);
      opening.position.set(0, corridorH / 2 + 0.05, zSign * (d / 2 + 0.02));
      group.add(opening);

      // Visible iron/wooden compound entrance door set slightly ajar inside corridor frame!
      this._addBuildingDoor(group, 0, 0.04, zSign * (d / 2 + 0.05), zSign > 0 ? 0 : Math.PI, 'steel');

      // Painted lintel + glowing security light bulb above corridor entrance!
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(corridorW + 0.5, 0.24, 0.3), M.concreteTrimMat);
      lintel.position.set(0, corridorH + 0.16, zSign * (d / 2 + 0.06));
      group.add(lintel);
      this._addWallLightBulb(group, 0, corridorH + 0.72, zSign * (d / 2 + 0.05), zSign > 0 ? 0 : Math.PI, false, false);
    }
    this._addBuildingDoor(group, w / 2 + 0.05, 0.04, 0, Math.PI / 2, 'wood');

    // Exposed external PVC waste/rain drainpipe running vertically down front corner
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, h, 6), M.ironMat);
    pipe.position.set(-w / 2 + 0.25, h / 2, d / 2 + 0.12);
    group.add(pipe);

    // Communal blue plastic water storage drum outside compound corridor!
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.88, 9), M.drumBlueMat);
    drum.position.set(corridorW / 2 + 0.55, 0.44, d / 2 + 0.42);
    group.add(drum);

    for (let f = 1; f < floors; f++) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.2, d + 0.24), M.concreteTrimMat);
      slab.position.y = f * floorH;
      group.add(slab);
    }

    // Flanking ground-floor shops (leaving central Face-Me-I-Face-You passage clear!)
    for (let fi = 0; fi < 2; fi++) {
      const zSign = fi === 0 ? 1 : -1;
      const rotY = fi === 0 ? 0 : Math.PI;
      const faceZ = zSign * (d / 2);

      for (const side of [-1, 1]) {
        const sx = side * (w * 0.29);
        const sw = Math.max(2.2, w * 0.34);

        const shutter = new THREE.Mesh(new THREE.BoxGeometry(sw, 2.15, 0.12), M.shutterMat);
        shutter.position.set(sx, 1.18, faceZ + zSign * 0.05);
        group.add(shutter);

        const signMat = assets.getShopSignMaterial(signIndex + (side > 0 ? 1 : 0) + fi * 3);
        const sign = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.2, 0.64, 0.12), signMat);
        sign.position.set(sx, 2.64, faceZ + zSign * 0.12);
        sign.rotation.y = rotY;
        group.add(sign);

        if (rand() < 0.72) {
          const awMat = M.awningMats[(signIndex + (side > 0 ? 2 : 0)) % M.awningMats.length];
          const awning = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.22, 0.07, 1.05), awMat);
          awning.position.set(sx, 2.28, faceZ + zSign * 0.52);
          awning.rotation.x = zSign * 0.22;
          group.add(awning);
        }
      }

      // Upper-floor cramped corridor balconies + burglar-proof windows
      const winCount = Math.max(2, Math.floor((w - 1.2) / 3.1));
      for (let f = 1; f < floors; f++) {
        const fy = f * floorH;
        if (fi === 0 && w >= 8) {
          const balcW = w * 0.74;
          const balcD = 0.98;
          const deck = new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.14, balcD), M.concreteTrimMat);
          deck.position.set(0, fy + 0.07, faceZ + zSign * (balcD / 2));
          group.add(deck);

          const railZ = faceZ + zSign * (balcD - 0.08);
          const topRail = new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.06, 0.06), M.ironMat);
          topRail.position.set(0, fy + 1.0, railZ);
          group.add(topRail);
          const midRail = new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.04, 0.04), M.ironMat);
          midRail.position.set(0, fy + 0.52, railZ);
          group.add(midRail);
          for (let p = 0; p <= 4; p++) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.94, 0.04), M.ironMat);
            post.position.set(-balcW / 2 + (balcW * p) / 4, fy + 0.52, railZ);
            group.add(post);
          }
        }

        for (let wi = 0; wi < winCount; wi++) {
          const wx = -w / 2 + 1.3 + ((w - 2.6) * wi) / Math.max(1, winCount - 1);
          this._addFramedWindow(group, wx, fy + 1.6, faceZ + zSign * 0.05, rotY, 1.35, 1.42, false);
        }
        // 3D Projecting Concrete Floor String-Course Band + Wall-Mounted AC Unit!
        const belt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.16, 0.22), M.concreteTrimMat);
        belt.position.set(0, fy, faceZ + zSign * 0.08);
        group.add(belt);
        if (fi === 0 && rand() < 0.65) {
          const acBox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.50, 0.34), M.concreteTrimMat);
          acBox.position.set(w * 0.34, fy + 0.85, faceZ + zSign * 0.20);
          group.add(acBox);
          const acFan = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 8), M.ironMat);
          acFan.rotation.x = Math.PI / 2;
          acFan.position.set(w * 0.34 - 0.12, fy + 0.85, faceZ + zSign * 0.36);
          group.add(acFan);
        }
        // Veranda security bulb on upper floor front face!
        if (fi === 0) {
          this._addWallLightBulb(group, 0, fy + 2.55, faceZ + zSign * 0.05, rotY, false, false);
        }
      }
    }

    // Framed burglar-proof windows on BOTH SIDE WALLS (±X) so no wall is ever blank!
    const sideWinCount = Math.max(2, Math.floor((d - 1.5) / 3.4));
    for (const sx of [-1, 1]) {
      const sRotY = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      for (let f = 0; f < floors; f++) {
        const fy = f * floorH + 1.65;
        for (let wi = 0; wi < sideWinCount; wi++) {
          const wz = -d / 2 + 1.6 + ((d - 3.2) * wi) / Math.max(1, sideWinCount - 1);
          this._addFramedWindow(group, sx * (w / 2 + 0.05), fy, wz, sRotY, 1.25, 1.35, false);
        }
      }
    }

    // Authentic deeply rusted corrugated iron gable roof weighted with concrete blocks!
    this._addPitchedRoof(group, w, d, h, roofColor, true);

    // Optional attached corrugated container/kiosk shop bolted beside the compound!
    if (rand() < 0.38) {
      const kMat = M.kioskMats[Math.floor(rand() * M.kioskMats.length)];
      const kiosk = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.3, 2.8), kMat);
      kiosk.position.set(w / 2 + 1.25, 1.15, d / 2 - 1.5);
      group.add(kiosk);
    } else if (rand() < 0.38) {
      this._addGeePeeTank(group, w / 2 + 0.9, 0, -d / 2 + 1.2, true);
    }

    group.position.set(x, 0, z);
    this.buildingData.push({ x, z, w, d, h, region: 'ghetto', kind: 'face_me' });
    return group;
  }

  /* ------------------------------------------------------------------------ */
  /* 3. GTA V-STYLE LIFE-LIKE 3D SKYSCRAPERS, DUPLEXES & LAGOS MARKET PLAZAS  */
  /* ------------------------------------------------------------------------ */

  _makeFirstClassGlassTower(x, z, w, d, floors) {
    const M = this._mats;
    const h = floors * 3.75;
    const podH = 6.8;
    const group = new THREE.Group();

    // 1. Grand Double-Height Granite/Marble Podium + Colonnade Lobby Arcade!
    const podW = w + 2.6;
    const podD = d + 2.6;
    const podiumCore = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, podH, d + 0.6), M.mansionGlassMat);
    podiumCore.position.y = podH / 2;
    group.add(podiumCore);

    const podiumRoof = new THREE.Mesh(new THREE.BoxGeometry(podW, 0.9, podD), M.marbleMat);
    podiumRoof.position.y = podH - 0.45;
    podiumRoof.castShadow = true;
    podiumRoof.receiveShadow = true;
    group.add(podiumRoof);

    // Sculpted structural perimeter lobby columns around all 4 podium corners/sides
    const colGeo = new THREE.BoxGeometry(0.75, podH - 0.6, 0.75);
    for (const sx of [-podW / 2 + 0.5, 0, podW / 2 - 0.5]) {
      for (const sz of [-podD / 2 + 0.5, podD / 2 - 0.5]) {
        if (sx === 0 && sz > 0) continue; // keep grand main entrance wide open!
        const col = new THREE.Mesh(colGeo, M.marbleMat);
        col.position.set(sx, (podH - 0.6) / 2, sz);
        group.add(col);
      }
    }

    // Cantilevered steel-and-glass main entrance canopy + Double Automatic Glass Lobby Doors + glowing lobby bulbs!
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.28, 3.0), M.viCanopyMat);
    canopy.position.set(0, 4.1, podD / 2 + 1.35);
    group.add(canopy);
    // Crisp white marble lobby entrance surrounds + prominent Double Glass Lobby Doors on Front, Rear & Side!
    for (const zSign of [1, -1]) {
      const sur = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.5, 0.28), M.marbleMat);
      sur.position.set(0, 1.75, zSign * ((d + 0.6) / 2 + 0.08));
      group.add(sur);
      this._addBuildingDoor(group, 0, 0.04, zSign * ((d + 0.6) / 2 + 0.22), zSign > 0 ? 0 : Math.PI, 'glass_double');
    }
    this._addBuildingDoor(group, (w + 0.6) / 2 + 0.14, 0.04, 0, Math.PI / 2, 'glass_double');
    for (const bx of [-w * 0.22, 0, w * 0.22]) {
      const lobbyBulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), M.bulbMatPowered);
      lobbyBulb.position.set(bx, 3.88, podD / 2 + 1.55);
      group.add(lobbyBulb);
    }

    // 2. Stepped Multi-Tier Reflective Glass Tower Shaft (lower 65% + upper stepped setback 35%)!
    const lowerH = Math.max(8, (h - podH) * 0.66);
    const upperH = Math.max(5, (h - podH) - lowerH);

    const lowerShaft = new THREE.Mesh(new THREE.BoxGeometry(w, lowerH, d), M.towerMat);
    lowerShaft.position.y = podH + lowerH / 2;
    lowerShaft.castShadow = true;
    lowerShaft.receiveShadow = true;
    group.add(lowerShaft);

    const uw = w * 0.80;
    const ud = d * 0.80;
    const upperShaft = new THREE.Mesh(new THREE.BoxGeometry(uw, upperH, ud), M.towerMat);
    upperShaft.position.y = podH + lowerH + upperH / 2;
    upperShaft.castShadow = true;
    upperShaft.receiveShadow = true;
    group.add(upperShaft);

    // Setback sky-terrace ledge + glass safety parapet between lower & upper tiers
    const terraceLedge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.55, d + 0.7), M.charcoalAccentMat);
    terraceLedge.position.y = podH + lowerH;
    group.add(terraceLedge);

    // 3. Real 3D Architectural Vertical Mullion Fins & Horizontal Floor Spandrel Ledges!
    //    (Eliminates flat "2D box" look by casting crisp 3D shadows across glass facades!)
    const finGeo = new THREE.BoxGeometry(0.58, lowerH + 0.8, 0.58);
    const finXs = [-w / 2, -w * 0.18, w * 0.18, w / 2];
    const finZs = [-d / 2, d / 2];
    for (const fx of finXs) {
      for (const fz of finZs) {
        const fin = new THREE.Mesh(finGeo, M.charcoalAccentMat);
        fin.position.set(fx, podH + lowerH / 2, fz);
        group.add(fin);
      }
    }
    const sideFinGeo = new THREE.BoxGeometry(0.52, lowerH + 0.8, 0.52);
    for (const fx of [-w / 2, w / 2]) {
      for (const fz of [-d * 0.18, d * 0.18]) {
        const fin = new THREE.Mesh(sideFinGeo, M.charcoalAccentMat);
        fin.position.set(fx, podH + lowerH / 2, fz);
        group.add(fin);
      }
    }
    // Extruded horizontal spandrel bands every 3 floors
    const spandrelGeo = new THREE.BoxGeometry(w + 0.45, 0.34, d + 0.45);
    for (let fy = podH + 7.5; fy < podH + lowerH - 1.5; fy += 7.5) {
      const band = new THREE.Mesh(spandrelGeo, M.marbleMat);
      band.position.y = fy;
      group.add(band);
    }

    // 4. Rooftop Parapet Crown, Mechanical Penthouse, Helipad Pad & Aviation Spire!
    const crown = new THREE.Mesh(new THREE.BoxGeometry(uw + 0.7, 1.45, ud + 0.7), M.charcoalAccentMat);
    crown.position.y = h + 0.72;
    group.add(crown);

    const mechBox = new THREE.Mesh(new THREE.BoxGeometry(uw * 0.48, 2.4, ud * 0.42), M.concreteTrimMat);
    mechBox.position.set(-uw * 0.14, h + 2.4, -ud * 0.12);
    group.add(mechBox);

    if (floors >= 8) {
      const helipad = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.25, 14), M.charcoalAccentMat);
      helipad.position.set(uw * 0.16, h + 1.55, ud * 0.12);
      group.add(helipad);

      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.24, 9.5, 7), M.ironMat);
      spire.position.set(-uw * 0.14, h + 8.0, -ud * 0.12);
      group.add(spire);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 6), M.beaconMat);
      beacon.position.set(-uw * 0.14, h + 12.8, -ud * 0.12);
      group.add(beacon);
    }

    group.position.set(x, 0, z);
    this.buildingData.push({ x, z, w: podW, d: podD, h, region: 'first_class', kind: 'tower' });
    return group;
  }

  _makeFirstClassDuplex(x, z, w, d, rand) {
    const M = this._mats;
    const h = 7.8;
    const group = new THREE.Group();
    const wallColor = FIRST_CLASS_WALLS[Math.floor(rand() * FIRST_CLASS_WALLS.length)];
    const roofColor = ZINC_ROOFS_CLEAN[Math.floor(rand() * ZINC_ROOFS_CLEAN.length)];
    const wallMat = assets.createPBRMaterial('concrete_wall', {
      color: wallColor, repeatX: 2, repeatY: 2, roughness: 0.74, normalScale: 0.35, cacheKey: `fc_wall_${wallColor}`,
    });

    // Ground floor main mass + contrasting granite base plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.55, d + 0.5), M.charcoalAccentMat);
    plinth.position.y = 0.28;
    group.add(plinth);

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Mid-floor 3D projecting concrete cornice slab wrapping ALL 4 walls!
    const midSlab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.34, d + 0.7), M.marbleMat);
    midSlab.position.y = 3.85;
    group.add(midSlab);

    // Contemporary Lekki cantilevered upper box + warm wood-slat architectural louver panel!
    const upperBox = new THREE.Mesh(new THREE.BoxGeometry(w * 0.60, 3.55, 1.85), M.charcoalAccentMat);
    upperBox.position.set(-w * 0.16, 5.65, d / 2 + 0.8);
    upperBox.castShadow = true;
    group.add(upperBox);

    // 3D Recessed Panoramic Upper Window with dark aluminum mullions + overhanging brow slab!
    const winW = w * 0.44;
    const winH = 2.0;
    const winX = -w * 0.16;
    const winY = 5.65;
    const winZ = d / 2 + 1.70;
    const upperFrame = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.24, winH + 0.24, 0.22), M.ironMat);
    upperFrame.position.set(winX, winY, winZ - 0.04);
    group.add(upperFrame);
    const upperGlass = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.14), M.glassRailMat);
    upperGlass.position.set(winX, winY, winZ + 0.02);
    group.add(upperGlass);
    for (const mx of [-winW * 0.18, winW * 0.18]) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.09, winH + 0.06, 0.22), M.ironMat);
      mullion.position.set(winX + mx, winY, winZ + 0.04);
      group.add(mullion);
    }
    const brow = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.48, 0.16, 0.56), M.marbleMat);
    brow.position.set(winX, winY + winH / 2 + 0.16, winZ + 0.14);
    group.add(brow);

    const slatPanel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.30, 3.4, 0.22), M.woodSlatMat);
    slatPanel.position.set(w * 0.31, 5.65, d / 2 + 0.1);
    group.add(slatPanel);

    // Sculpted twin veined marble portico piers + GRAND DOUBLE LUXURY FRONT DOOR + side BQ door!
    for (const px of [-w * 0.38, -w * 0.04]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.62, 3.85, 0.62), M.marbleMat);
      pier.position.set(px, 1.92, d / 2 + 1.35);
      group.add(pier);
    }
    this._addBuildingDoor(group, -w * 0.21, 0.50, d / 2 + 0.04, 0, 'luxury_double');
    this._addBuildingDoor(group, w / 2 + 0.04, 0.50, -d * 0.2, Math.PI / 2, 'wood');

    const balSlab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.40, 0.24, 1.55), M.marbleMat);
    balSlab.position.set(w * 0.28, 3.92, d / 2 + 0.72);
    group.add(balSlab);

    const glassRail = new THREE.Mesh(new THREE.BoxGeometry(w * 0.38, 1.05, 0.09), M.glassRailMat);
    glassRail.position.set(w * 0.28, 4.55, d / 2 + 1.44);
    group.add(glassRail);

    // Real 3D framed windows with projecting sills on Front, Back & BOTH Sides!
    for (const zSign of [-1, 1]) {
      const rotY = zSign > 0 ? 0 : Math.PI;
      for (const wx of [-w * 0.25, w * 0.26]) {
        for (const wy of [1.9, 5.55]) {
          if (zSign === 1 && wy > 4 && wx < 0) continue; // covered by cantilevered box
          this._addFramedWindow(group, wx, wy, zSign * (d / 2 + 0.08), rotY, 2.1, 1.58, true);
        }
      }
    }
    for (const sx of [-1, 1]) {
      const sRot = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      for (const wz of [-d * 0.24, d * 0.24]) {
        for (const wy of [1.9, 5.55]) {
          this._addFramedWindow(group, sx * (w / 2 + 0.08), wy, wz, sRot, 1.8, 1.5, true);
        }
      }
    }
    // Glowing luxury wall sconces flanking portico, balcony & compound gate pillars!
    this._addWallLightBulb(group, -w * 0.38, 2.7, d / 2 + 1.65, 0, true, true);
    this._addWallLightBulb(group, -w * 0.04, 2.7, d / 2 + 1.65, 0, true, true);
    this._addWallLightBulb(group, w * 0.28, 6.6, d / 2 + 0.08, 0, true, true);
    for (const s of [-1, 1]) {
      const gateLamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), M.bulbMatPowered);
      gateLamp.position.set(s * 2.25, 2.38, d / 2 + 3.2);
      group.add(gateLamp);
    }

    // 50% Contemporary Lekki White-Cube Flat-Parapet Terrace (with rooftop glass balcony & potted greenery!)
    // 50% Classic Nigerian Colorful Hipped-Roof Duplex!
    if (rand() < 0.50) {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.55, 0.95, d + 0.55), M.marbleMat);
      parapet.position.y = h + 0.45;
      group.add(parapet);
      const topGlass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.92, 0.08), M.glassRailMat);
      topGlass.position.set(w * 0.12, h + 1.15, d / 2 + 0.18);
      group.add(topGlass);
      for (const px of [-w * 0.28, 0.2, w * 0.34]) {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), M.cropGreenMat);
        bush.position.set(px, h + 1.12, d / 2 - 0.15);
        group.add(bush);
      }
      for (let pi = -2; pi <= 2; pi++) {
        const sq = new THREE.Mesh(
          new THREE.PlaneGeometry(1.15, 1.15),
          pi % 2 === 0 ? M.marbleMat : M.charcoalAccentMat
        );
        sq.rotation.x = -Math.PI / 2;
        sq.position.set(pi * 1.18, 0.019, d / 2 + 4.15);
        group.add(sq);
      }
    } else {
      this._addPitchedRoof(group, w, d, h, roofColor, false);
    }
    this._addBuildingDoor(group, 0, 0.50, -d / 2 - 0.04, Math.PI, 'wood');

    this._addGeePeeTank(group, w / 2 + 1.0, 0, -d / 2 + 1.4, true);
    const mikano = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.25, 1.1), M.mikanoMat);
    mikano.position.set(-w / 2 - 1.2, 0.62, -d / 2 + 1.5);
    group.add(mikano);

    const fWallH = 2.1;
    const gateW = 4.2;
    const sideW = Math.max(1.2, (w + 3.6 - gateW) / 2);
    for (const s of [-1, 1]) {
      const fw = new THREE.Mesh(new THREE.BoxGeometry(sideW, fWallH, 0.34), wallMat);
      fw.position.set(s * (gateW / 2 + sideW / 2), fWallH / 2, d / 2 + 3.2);
      group.add(fw);
      // 3D Coping cap on top of compound wall + sculpted square gate pillar!
      const cap = new THREE.Mesh(new THREE.BoxGeometry(sideW + 0.1, 0.14, 0.46), M.marbleMat);
      cap.position.set(s * (gateW / 2 + sideW / 2), fWallH + 0.07, d / 2 + 3.2);
      group.add(cap);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.56, fWallH + 0.38, 0.56), M.marbleMat);
      pillar.position.set(s * (gateW / 2 + 0.14), (fWallH + 0.38) / 2, d / 2 + 3.2);
      group.add(pillar);
    }
    const gate = new THREE.Mesh(new THREE.BoxGeometry(gateW, fWallH + 0.15, 0.12), M.ironMat);
    gate.position.set(0, fWallH / 2, d / 2 + 3.2);
    group.add(gate);
    // Horizontal decorative steel louver slats on luxury compound gate!
    for (let gy = 0.45; gy <= fWallH - 0.2; gy += 0.42) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(gateW - 0.18, 0.06, 0.18), M.concreteTrimMat);
      slat.position.set(0, gy, d / 2 + 3.2);
      group.add(slat);
    }

    group.position.set(x, 0, z);
    this.buildingData.push({ x, z, w: w + 1.0, d: d + 1.0, h, region: 'first_class', kind: 'duplex' });
    this.buildingData.push({ x, z: z + d / 2 + 3.2, w: w + 3.6, d: 0.65, h: fWallH + 0.2, region: 'first_class', kind: 'duplex_wall' });
    return group;
  }

  /**
   * Authentic 3-to-4-Storey Lagos Residential Block of Flats (Surulere / Ikeja / Yaba / Lekki):
   * Warm cream, terracotta-orange, or crisp white plaster facade, recessed balcony arches,
   * burglar-proof windows, wall-mounted AC condenser units with brackets, blue GeePee water tank,
   * perimeter compound fence & colorful Nigerian long-span hipped metal roof!
   */
  _makeLagosApartmentBlock(x, z, w, d, floors, rand) {
    const M = this._mats;
    const group = new THREE.Group();
    const floorH = 3.25;
    const h = floors * floorH;
    const wallPalette = ['#EFE2C6', '#E4975C', '#F4F3EE', '#D8BFA4', '#D7E2D9', '#A83F36'];
    const wallColor = wallPalette[Math.floor(rand() * wallPalette.length)];
    const roofColor = ZINC_ROOFS_CLEAN[Math.floor(rand() * ZINC_ROOFS_CLEAN.length)];

    const wallMat = assets.createPBRMaterial('concrete_wall', {
      color: wallColor, repeatX: 2, repeatY: floors, roughness: 0.78, normalScale: 0.42,
      cacheKey: `lagos_apt_${wallColor}`,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Projecting floor slabs, recessed balconies & wall-mounted AC condensers (NEVER on ground!)
    for (let f = 1; f < floors; f++) {
      const fy = f * floorH;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.24, d + 0.5), M.concreteTrimMat);
      slab.position.y = fy;
      group.add(slab);

      // Front recessed balcony rail + pillars
      const balcW = w * 0.64;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.92, 0.14), M.concreteTrimMat);
      rail.position.set(0, fy + 0.52, d / 2 + 0.45);
      group.add(rail);
      for (const px of [-balcW / 2, 0, balcW / 2]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, floorH, 0.24), M.concreteTrimMat);
        col.position.set(px, fy + floorH / 2, d / 2 + 0.45);
        group.add(col);
      }

      // Properly wall-mounted outdoor AC condenser unit with steel bracket!
      if (rand() < 0.75) {
        const acSide = f % 2 === 0 ? 1 : -1;
        const acX = acSide * (w / 2 + 0.20);
        const acY = fy + 1.15;
        const acBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.52, 0.78), M.acWhiteMat);
        acBox.position.set(acX, acY, d * 0.15);
        group.add(acBox);
        const brk = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.06, 0.68), M.ironMat);
        brk.position.set(acX - acSide * 0.04, acY - 0.29, d * 0.15);
        group.add(brk);
      }
    }

    // Framed windows on all 4 facades + Prominent Ground-Floor Entry Doors (Front, Rear & Street Side!)
    this._addBuildingDoor(group, 0, 0.05, d / 2 + 0.06, 0, 'luxury_double');
    this._addBuildingDoor(group, 0, 0.05, -d / 2 - 0.06, Math.PI, 'wood');
    this._addBuildingDoor(group, w / 2 + 0.06, 0.05, 0, Math.PI / 2, 'steel');
    // Concrete entrance porch hood & warm security light above main apartment door
    const porchHood = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 1.35), M.concreteTrimMat);
    porchHood.position.set(0, 3.05, d / 2 + 0.65);
    group.add(porchHood);
    this._addWallLightBulb(group, 0, 2.85, d / 2 + 0.95, 0, true, false);
    for (let f = 0; f < floors; f++) {
      const fy = f * floorH + 1.65;
      for (const zSign of [-1, 1]) {
        const rotY = zSign > 0 ? 0 : Math.PI;
        for (const wx of [-w * 0.30, w * 0.30]) {
          this._addFramedWindow(group, wx, fy, zSign * (d / 2 + 0.06), rotY, 1.65, 1.45, true);
        }
      }
      for (const sx of [-1, 1]) {
        const sRot = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        for (const wz of [-d * 0.24, d * 0.24]) {
          this._addFramedWindow(group, sx * (w / 2 + 0.06), fy, wz, sRot, 1.5, 1.4, true);
        }
      }
    }

    this._addPitchedRoof(group, w, d, h, roofColor, false);
    this._addGeePeeTank(group, w / 2 + 0.9, 0, -d / 2 + 1.2, true);

    group.position.set(x, 0, z);
    this.buildingData.push({ x, z, w: w + 0.8, d: d + 0.8, h, region: 'first_class', kind: 'apartment' });
    return group;
  }

  /**
   * Modern Lagos Alucobond & Glass Commercial Plaza (Lekki Phase 1 / Ikeja GRA / VI):
   * Dark slate & white corporate facade accented with bold yellow & crimson geometric
   * cladding panels, reflective glass bays, and green landscaped forecourt (inspired
   * directly by modern Lagos commercial corridors!).
   */
  _makeLagosCommercialPlaza(cx, cz, rand) {
    const M = this._mats;
    const g = new THREE.Group();
    const w = 28;
    const d = 18;
    const h = 15.5;

    const whiteMat = assets.createPBRMaterial('concrete_wall', {
      color: '#f2f4f7', repeatX: 3, repeatY: 2, roughness: 0.52, normalScale: 0.25, cacheKey: 'lagos_plaza_white',
    });
    const yellowPanelMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.35, metalness: 0.32 });
    const redPanelMat    = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35, metalness: 0.32 });

    // Main slate-and-white corporate mass
    const core = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), whiteMat);
    core.position.set(0, h / 2, -4);
    core.castShadow = true;
    core.receiveShadow = true;
    g.add(core);

    // Dark charcoal alucobond side towers
    for (const sx of [-w / 2 + 3.2, w / 2 - 3.2]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(6.6, h + 1.2, d + 0.9), M.charcoalAccentMat);
      wing.position.set(sx, (h + 1.2) / 2, -4);
      wing.castShadow = true;
      g.add(wing);
    }

    // Bold modern Lagos yellow & crimson vertical alucobond accent cladding panels!
    const yBand = new THREE.Mesh(new THREE.BoxGeometry(10.5, h - 2.4, 0.35), yellowPanelMat);
    yBand.position.set(1.5, h / 2 + 0.4, -4 + d / 2 + 0.18);
    g.add(yBand);

    const rStripe = new THREE.Mesh(new THREE.BoxGeometry(2.6, h - 1.2, 0.42), redPanelMat);
    rStripe.position.set(-5.6, h / 2 + 0.3, -4 + d / 2 + 0.22);
    g.add(rStripe);

    // Reflective multi-storey corporate glass curtain windows on front & sides
    for (let f = 1; f < 4; f++) {
      const fy = f * 3.5 + 1.2;
      const band = new THREE.Mesh(new THREE.BoxGeometry(w - 1.6, 1.9, d + 0.5), M.towerMat);
      band.position.set(0, fy, -4);
      g.add(band);
    }

    // Ground-floor glass entrance canopy + Automatic Double Glass Lobby Doors (Front & Rear!) + forecourt paving
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(12, 0.35, 3.6), M.charcoalAccentMat);
    canopy.position.set(0, 3.8, -4 + d / 2 + 1.8);
    g.add(canopy);
    this._addBuildingDoor(g, 0, 0.04, -4 + d / 2 + 0.12, 0, 'glass_double');
    this._addBuildingDoor(g, 0, 0.04, -4 - d / 2 - 0.12, Math.PI, 'glass_double');
    this._addWallLightBulb(g, -2.2, 3.55, -4 + d / 2 + 1.6, 0, true, true);
    this._addWallLightBulb(g,  2.2, 3.55, -4 + d / 2 + 1.6, 0, true, true);

    const forecourtGeo = new THREE.PlaneGeometry(42, 18);
    forecourtGeo.rotateX(-Math.PI / 2);
    const forecourt = new THREE.Mesh(forecourtGeo, M.courtyardPaverMat);
    forecourt.position.set(0, 0.014, 12);
    forecourt.receiveShadow = true;
    g.add(forecourt);

    g.position.set(cx, 0, cz);
    this.buildingData.push({ x: cx, z: cz - 4, w: w + 1.2, d: d + 1.4, h: h + 1.5, region: 'first_class', kind: 'plaza' });
    return g;
  }

  /**
   * Authentic Multi-Storey Lagos Market Plaza Block (Balogun / Idumota,
   * Computer Village, Alaba Int'l Market, Mile 12 & Tejuosho Market):
   * 3–5 storey commercial shop buildings with 3D recessed balcony galleries,
   * iron balustrades, ground-floor colonnade arcades, metal roll-up shutters,
   * bold Lagos Market Archway Signage, and colorful umbrella market courtyards!
   */
  _makeMarketPlazaBlock(cx, cz, blockSize, reg, rand, signIndex) {
    const M = this._mats;
    const g = new THREE.Group();

    const pad = new THREE.Mesh(new THREE.PlaneGeometry(blockSize - 5.2, blockSize - 5.2), M.courtyardPaverMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(cx, 0.015, cz);
    pad.receiveShadow = true;
    g.add(pad);

    // 2 Multi-Storey Market Plaza Wings flanking a bustling central open-air umbrella lane!
    const isIdumota = reg.id === 'lagos_island';
    const isTech = reg.id === 'ikeja' || reg.id === 'yaba';
    const floors = isIdumota ? (4 + Math.floor(rand() * 2)) : (isTech ? 3 : (2 + Math.floor(rand() * 2)));
    const floorH = 3.25;
    const h = floors * floorH;
    const wingW = 34;
    const wingD = 12.5;
    const wallHex = isTech ? '#dcd7cc' : (isIdumota ? '#d4b88c' : '#c8b18a');
    const wallMat = assets.createPBRMaterial(isIdumota ? 'weathered_plaster' : 'concrete_wall', {
      color: wallHex, repeatX: 4, repeatY: floors, roughness: 0.88, normalScale: 0.72,
      cacheKey: `mkt_wall_${reg.id}_${wallHex}`,
    });

    for (const zSign of [-1, 1]) {
      const wz = cz + zSign * 14.2;
      const wg = new THREE.Group();

      // Core plaza structure
      const core = new THREE.Mesh(new THREE.BoxGeometry(wingW, h, wingD - 1.8), wallMat);
      core.position.y = h / 2;
      core.castShadow = true;
      core.receiveShadow = true;
      wg.add(core);

      // 3D Recessed Balcony Galleries + Iron Railings + Framed Windows + Corridor Bulbs on EVERY floor!
      const coreHalfD = (wingD - 1.8) / 2;
      for (let f = 1; f < floors; f++) {
        const fy = f * floorH;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(wingW + 0.6, 0.28, wingD + 0.6), M.concreteTrimMat);
        slab.position.y = fy;
        wg.add(slab);

        for (const fz of [-wingD / 2 - 0.15, wingD / 2 + 0.15]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.95, 0.08), M.ironMat);
          rail.position.set(0, fy + 0.62, fz);
          wg.add(rail);
        }

        // Real 3D Framed Upper-Floor Shop/Office Windows + Warm Veranda Bulbs on BOTH Front & Back!
        for (let wx = -wingW / 2 + 2.8; wx <= wingW / 2 - 2.8; wx += 4.6) {
          this._addFramedWindow(wg, wx, fy + 1.65, coreHalfD + 0.05, 0, 2.0, 1.55, isTech);
          this._addFramedWindow(wg, wx, fy + 1.65, -coreHalfD - 0.05, Math.PI, 2.0, 1.55, isTech);
        }
        for (const bx of [-wingW * 0.32, 0, wingW * 0.32]) {
          this._addWallLightBulb(wg, bx, fy + 2.75, coreHalfD + 0.06, 0, isTech, false);
          this._addWallLightBulb(wg, bx, fy + 2.75, -coreHalfD - 0.06, Math.PI, isTech, false);
        }
      }

      // Side Wall Framed Windows on Market Plaza ends (±X)!
      for (const sx of [-1, 1]) {
        const sRot = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        for (let f = 1; f < floors; f++) {
          for (const sz of [-2.4, 2.4]) {
            this._addFramedWindow(wg, sx * (wingW / 2 + 0.05), f * floorH + 1.65, sz, sRot, 1.8, 1.5, isTech);
          }
        }
      }

      // Ground-floor colonnade pillars + Poly Haven Rusty Metal Roll-Up Shop Shutters + Hanging Shop Bulbs!
      const colGeo = new THREE.BoxGeometry(0.42, floorH, 0.42);
      for (let px = -wingW / 2 + 1.0; px <= wingW / 2 - 1.0; px += 4.5) {
        for (const fz of [-wingD / 2, wingD / 2]) {
          const col = new THREE.Mesh(colGeo, M.concreteTrimMat);
          col.position.set(px, floorH / 2, fz);
          wg.add(col);
        }
      }

      for (let sx = -wingW / 2 + 3.2; sx <= wingW / 2 - 3.2; sx += 5.4) {
        const shutter = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.35, 0.14), M.shutterMat);
        shutter.position.set(sx, 1.25, -zSign * (wingD / 2 - 0.85));
        wg.add(shutter);

        // Glowing warm shop light bulb directly over each market stall shutter!
        this._addWallLightBulb(wg, sx, 2.55, -zSign * (wingD / 2 - 0.82), zSign > 0 ? Math.PI : 0, isTech, false);

        const shopSign = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.72, 0.14), assets.getShopSignMaterial(signIndex++));
        shopSign.position.set(sx, 2.85, -zSign * (wingD / 2 + 0.08));
        if (zSign > 0) shopSign.rotation.y = Math.PI;
        wg.add(shopSign);

        // Street-facing Market Plaza Shop Entrance Doors on the outer roadside wall!
        this._addBuildingDoor(wg, sx, 0.04, zSign * (coreHalfD + 0.04), zSign > 0 ? 0 : Math.PI, isTech ? 'glass_double' : 'steel');
        this._addWallLightBulb(wg, sx, 3.0, zSign * (coreHalfD + 0.06), zSign > 0 ? 0 : Math.PI, isTech, false);
      }

      // Roof parapet + corrugated overhang
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(wingW + 0.8, 0.95, wingD + 0.8), M.concreteTrimMat);
      parapet.position.y = h + 0.45;
      wg.add(parapet);

      wg.position.set(cx, 0, wz);
      g.add(wg);
      this.buildingData.push({ x: cx, z: wz, w: wingW + 0.6, d: wingD + 0.6, h, region: reg.id, kind: 'market_plaza' });
    }

    // Bustling Central Market Lane: Rows of Colorful Lagos Market Umbrellas!
    const umbrellaColors = ['#d32f2f', '#1565c0', '#2e7d32', '#f9a825', '#7b1fa2', '#ef6c00'];
    const poleGeo = new THREE.CylinderGeometry(0.05, 0.06, 2.5, 6);
    const coneGeo = new THREE.ConeGeometry(1.75, 0.65, 8);
    for (let ux = -14; ux <= 14; ux += 4.6) {
      for (const uz of [-3.6, 3.6]) {
        const uMat = M.awningMats[Math.abs(Math.floor(ux + uz + signIndex)) % M.awningMats.length];
        const pole = new THREE.Mesh(poleGeo, M.ironMat);
        pole.position.set(cx + ux, 1.25, cz + uz);
        g.add(pole);
        const top = new THREE.Mesh(coneGeo, uMat);
        top.position.set(cx + ux, 2.65, cz + uz);
        g.add(top);
      }
    }

    // Hero Named Lagos Market Overhead Archway Signboard on the avenue side!
    const marketName = reg.market?.name || reg.name;
    const bannerTex = assets.createSignBoardTexture(
      marketName.toUpperCase(),
      (reg.market?.specialty || 'LAGOS OPEN MARKET').slice(0, 44).toUpperCase(),
      reg.badgeColor || '#0D47A1', '#FFD700', '#FFFFFF'
    );
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTex, emissiveMap: bannerTex, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.4,
    });
    assets.registerNepaMaterial(bannerMat, { maxIntensity: 0.85, generatorBacked: true });

    for (const px of [-5.8, 5.8]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 0.45), M.ironMat);
      post.position.set(cx + px, 2.6, cz + 21.8);
      g.add(post);
    }
    const board = new THREE.Mesh(new THREE.BoxGeometry(12.4, 1.35, 0.24), bannerMat);
    board.position.set(cx, 4.75, cz + 21.8);
    g.add(board);

    return g;
  }

  /* ------------------------------------------------------------------------ */
  /* 4. CELEBRITIES REGION (Banana Island / Ikoyi) — Marble Villas & Gates    */
  /* ------------------------------------------------------------------------ */

  _buildCelebrityMansionBlock(cx, cz, blockSize, rand) {
    const M = this._mats;
    const g = new THREE.Group();

    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(blockSize - 5.4, blockSize - 5.4), M.luxuryLawnMat);
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.y = 0.012;
    lawn.receiveShadow = true;
    g.add(lawn);

    const driveway = new THREE.Mesh(new THREE.PlaneGeometry(16, 22), M.luxuryDrivewayMat);
    driveway.rotation.x = -Math.PI / 2;
    driveway.position.set(0, 0.020, 12);
    g.add(driveway);

    const w = 26 + rand() * 5;
    const d = 16 + rand() * 3;
    const h = 11.2;
    const mz = -5.5;

    // Multi-Tier Modernist Architectural Marble Villa (Cantilevered Sky Deck + Reflective Curtain Glass!)
    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.52, d), M.marbleMat);
    mainBody.position.set(0, h * 0.26, mz);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    g.add(mainBody);

    const upperWing = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, h * 0.48, d + 2.4), M.marbleMat);
    upperWing.position.set(0, h * 0.76, mz + 0.6);
    upperWing.castShadow = true;
    upperWing.receiveShadow = true;
    g.add(upperWing);

    // Cantilevered mid-level travertine sky-deck + glass balcony balustrade wrapping front!
    const midDeck = new THREE.Mesh(new THREE.BoxGeometry(w + 2.2, 0.42, d + 3.8), M.marbleMat);
    midDeck.position.set(0, h * 0.52, mz + 1.1);
    g.add(midDeck);
    const skyRail = new THREE.Mesh(new THREE.BoxGeometry(w + 1.8, 1.05, 0.1), M.glassRailMat);
    skyRail.position.set(0, h * 0.52 + 0.72, mz + d / 2 + 2.9);
    g.add(skyRail);

    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(w + 2.8, 0.68, d + 4.0), M.marbleMat);
    roofSlab.position.set(0, h + 0.3, mz + 0.6);
    g.add(roofSlab);

    const goldCornice = new THREE.Mesh(new THREE.BoxGeometry(w + 2.9, 0.20, d + 4.1), M.goldTrimMat);
    goldCornice.position.set(0, h + 0.02, mz + 0.6);
    g.add(goldCornice);

    const porticoRoof = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.55, 4.2), M.marbleMat);
    porticoRoof.position.set(0, 7.2, mz + d / 2 + 2.0);
    g.add(porticoRoof);
    const colGeo = new THREE.CylinderGeometry(0.32, 0.38, 7.2, 10);
    for (const px of [-3.8, -1.5, 1.5, 3.8]) {
      const col = new THREE.Mesh(colGeo, M.marbleMat);
      col.position.set(px, 3.6, mz + d / 2 + 3.5);
      g.add(col);
    }
    // Grand Banana Island Double Mahogany & Gold Front Entrance Doors + Rear Terrace Door!
    this._addBuildingDoor(g, 0, 0.06, mz + d / 2 + 0.08, 0, 'luxury_double');
    this._addBuildingDoor(g, 0, 0.06, mz - d / 2 - 0.08, Math.PI, 'glass_double');

    for (const wy of [2.4, 6.2, 9.0]) {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 2.3, 0.14), M.mansionGlassMat);
      glass.position.set(0, wy, mz + d / 2 + 0.05);
      g.add(glass);
      // Back facade curtain windows
      const backGlass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 2.1, 0.14), M.mansionGlassMat);
      backGlass.position.set(0, wy, mz - d / 2 - 0.05);
      g.add(backGlass);
    }
    // Framed architectural windows on BOTH Side walls (±X) of Banana Island Mansion!
    for (const sx of [-1, 1]) {
      const sRot = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      for (const wz of [-d * 0.25, d * 0.25]) {
        for (const wy of [2.4, 7.6]) {
          this._addFramedWindow(g, sx * (w / 2 + 0.06), wy, mz + wz, sRot, 2.4, 1.9, true);
        }
      }
    }
    // Warm golden luxury architectural wall sconces flanking portico, sky-deck & estate pillars!
    for (const lx of [-4.2, -1.6, 1.6, 4.2]) {
      this._addWallLightBulb(g, lx, 3.8, mz + d / 2 + 0.1, 0, true, true);
    }
    for (const lx of [-w * 0.38, w * 0.38]) {
      this._addWallLightBulb(g, lx, h * 0.52 + 2.2, mz + d / 2 + 0.65, 0, true, true);
    }

    const poolDeck = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.14, 6.2), M.marbleMat);
    poolDeck.position.set(-9.5, 0.07, 10.5);
    g.add(poolDeck);
    const poolWater = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 4.6), M.poolWaterMat);
    poolWater.rotation.x = -Math.PI / 2;
    poolWater.position.set(-9.5, 0.15, 10.5);
    g.add(poolWater);

    const wallH = 2.6;
    const edge = blockSize / 2 - 3.0;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(edge * 2, wallH, 0.4), M.marbleMat);
    backWall.position.set(0, wallH / 2, -edge);
    g.add(backWall);
    for (const sx of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, wallH, edge * 2), M.marbleMat);
      sideWall.position.set(sx * edge, wallH / 2, 0);
      g.add(sideWall);
    }
    const gateW = 6.5;
    const fSide = (edge * 2 - gateW) / 2;
    for (const sx of [-1, 1]) {
      const fw = new THREE.Mesh(new THREE.BoxGeometry(fSide, wallH, 0.4), M.marbleMat);
      fw.position.set(sx * (gateW / 2 + fSide / 2), wallH / 2, edge);
      g.add(fw);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.6, 0.95), M.marbleMat);
      pillar.position.set(sx * (gateW / 2 + 0.4), 1.8, edge);
      g.add(pillar);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.25, 1.1), M.goldTrimMat);
      cap.position.set(sx * (gateW / 2 + 0.4), 3.65, edge);
      g.add(cap);
      // Glowing warm estate gate pillar globe lamp!
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), M.bulbMatPowered);
      globe.position.set(sx * (gateW / 2 + 0.4), 4.02, edge);
      g.add(globe);
    }
    const gate = new THREE.Mesh(new THREE.BoxGeometry(gateW, 2.7, 0.15), M.ironMat);
    gate.position.set(0, 1.35, edge);
    g.add(gate);

    g.position.set(cx, 0, cz);
    this.buildingData.push({ x: cx, z: cz + mz, w: w + 1.0, d: d + 1.0, h, region: 'celebrities', kind: 'mansion' });
    this.buildingData.push({ x: cx, z: cz + edge, w: edge * 2, d: 0.6, h: wallH, region: 'celebrities', kind: 'estate_wall' });
    this.buildingData.push({ x: cx, z: cz - edge, w: edge * 2, d: 0.6, h: wallH, region: 'celebrities', kind: 'estate_wall' });
    this.buildingData.push({ x: cx - edge, z: cz, w: 0.6, d: edge * 2, h: wallH, region: 'celebrities', kind: 'estate_wall' });
    this.buildingData.push({ x: cx + edge, z: cz, w: 0.6, d: edge * 2, h: wallH, region: 'celebrities', kind: 'estate_wall' });
    return g;
  }

  /**
   * Builds the authentic Banana Island Estate Security Perimeter Fence +
   * 2 Manned Security Gatehouses (North Causeway Gate at x=68, z=2 &
   * West Ikoyi Gate at x=2, z=68) with animated red/white Boom Barriers!
   */
  _buildBananaIslandSecurityBoundary() {
    const M = this._mats;
    const wallH = 3.2;
    const railH = 0.7;

    // Helper to build a continuous marble security wall segment with iron anti-climb rail
    const addPerimeterSeg = (x1, z1, x2, z2) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 1) return;
      const cx = (x1 + x2) / 2;
      const cz = (z1 + z2) / 2;
      const isHoriz = Math.abs(dx) >= Math.abs(dz);
      const w = isHoriz ? len : 0.65;
      const d = isHoriz ? 0.65 : len;

      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), M.marbleMat);
      wall.position.set(cx, wallH / 2, cz);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this._group.add(wall);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(w, railH, d * 0.45), M.ironMat);
      rail.position.set(cx, wallH + railH / 2, cz);
      this._group.add(rail);

      this.buildingData.push({ x: cx, z: cz, w: w + 0.2, d: d + 0.2, h: wallH + railH, region: 'celebrities', kind: 'banana_perimeter' });
    };

    // North perimeter sits cleanly at z = 7.6 — 100% OUTSIDE the z ∈ [-7, +7] main highway!
    // Leaves a full unobstructed 14.4m road opening ONLY at x = 60.8..75.2 (North Causeway Gate at x=68)!
    addPerimeterSeg(7.6,  7.6, 60.8, 7.6);
    addPerimeterSeg(75.2, 7.6, 416,  7.6);

    // West perimeter sits cleanly at x = 7.6 — 100% OUTSIDE the x ∈ [-7, +7] spine highway!
    // Leaves a full unobstructed 14.4m road opening ONLY at z = 60.8..75.2 (West Ikoyi Gate at z=68)!
    addPerimeterSeg(7.6,  7.6, 7.6, 60.8);
    addPerimeterSeg(7.6, 75.2, 7.6, 422);

    // Build the 2 Manned Security Gatehouses + Animated Boom Barriers!
    const gantryTex = assets.createSignBoardTexture(
      'BANANA ISLAND ESTATE',
      'RESIDENTS & ACCESS CODE ONLY  •  NO DANFO / OKADA',
      '#101928', '#FFD700', '#FFFFFF'
    );
    const gantryMat = new THREE.MeshStandardMaterial({
      map: gantryTex, emissiveMap: gantryTex, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.35,
    });
    assets.registerNepaMaterial(gantryMat, { maxIntensity: 0.9, generatorBacked: true });

    const redMat   = new THREE.MeshStandardMaterial({ color: '#d32f2f', roughness: 0.35 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.35 });
    const guardUniformMat = new THREE.MeshStandardMaterial({ color: '#0d2b52', roughness: 0.7 });

    for (const gate of BANANA_ISLAND_GATES) {
      const gg = new THREE.Group();
      gg.position.set(gate.x, 0, gate.z);
      gg.rotation.y = gate.rotY;

      // Twin marble gatehouse pillars + overhead security arch
      for (const px of [-7.6, 7.6]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 6.2, 1.4), M.marbleMat);
        pillar.position.set(px, 3.1, 0);
        gg.add(pillar);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.3, 1.65), M.goldTrimMat);
        cap.position.set(px, 6.3, 0);
        gg.add(cap);
      }

      const archBeam = new THREE.Mesh(new THREE.BoxGeometry(16.8, 1.35, 1.3), M.marbleMat);
      archBeam.position.set(0, 5.8, 0);
      gg.add(archBeam);

      for (const sz of [-0.7, 0.7]) {
        const sign = new THREE.Mesh(new THREE.BoxGeometry(13.8, 1.1, 0.12), gantryMat);
        sign.position.set(0, 5.8, sz);
        sign.rotation.y = sz > 0 ? 0 : Math.PI;
        gg.add(sign);
      }

      // Security Guard Cabin tucked cleanly OUTSIDE the 14m roadway on the right sidewalk shoulder!
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.7, 2.4), M.marbleMat);
      cabin.position.set(8.6, 1.35, 1.4);
      gg.add(cabin);
      const cabinWin = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.0, 2.5), M.mansionGlassMat);
      cabinWin.position.set(8.6, 1.85, 1.4);
      gg.add(cabinWin);

      // REAL Rigged 3D Banana Island Estate Security Officer standing on duty beside the boom pedestal!
      const guardAnchor = new THREE.Group();
      guardAnchor.position.set(6.75, 0.02, -0.4);
      guardAnchor.rotation.y = Math.PI; // faces incoming road visitors!
      gg.add(guardAnchor);
      assets.loadRiggedHuman('male').then(({ scene: guardModel, animations }) => {
        if (!guardAnchor.parent) return;
        const gBox = new THREE.Box3().setFromObject(guardModel);
        const rawH = Math.max(0.5, gBox.max.y - gBox.min.y);
        const sc = 1.82 / rawH;
        guardModel.scale.setScalar(sc);
        guardModel.position.y = -gBox.min.y * sc;
        assets.styleHumanRig(guardModel, {
          gender: 'male',
          skinColor: '#5a321b',
          shirtColor: '#0c2344',
          shirtStyle: 'suit',
          accentColor: '#FFD700',
          pantsColor: '#0a1628',
          shoeColor: '#111111',
          hatColor: '#0c2344',
          castShadow: false,
        });

        guardAnchor.add(guardModel);
        const mixer = new THREE.AnimationMixer(guardModel);
        const rawIdle =
          animations.find((c) => /^idle_loop$|^idle$/i.test(c.name)) ||
          animations.find((c) => /idle/i.test(c.name) && !/crouch|swim|spell/i.test(c.name)) ||
          animations[0];
        if (rawIdle) {
          const clip = rawIdle.clone();
          clip.tracks = clip.tracks.filter((tr) => tr.name !== 'root.position');
          mixer.clipAction(clip).play();
        }
        this._guardMixers.push(mixer);
      }).catch(() => {});

      // Boom Barrier Pedestal + Dynamic Pivoting Red/White Arm
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, 0.55), redMat);
      ped.position.set(6.9, 0.58, 0);
      gg.add(ped);

      const armPivot = new THREE.Group();
      armPivot.position.set(6.9, 1.05, 0);
      for (let i = 0; i < 9; i++) {
        const seg = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.12, 0.12), i % 2 === 0 ? redMat : whiteMat);
        seg.position.set(-0.78 - i * 1.48, 0, 0);
        armPivot.add(seg);
      }
      gg.add(armPivot);
      this.estateGateArms.push(armPivot);
      this._gateGroup.add(gg);

      // Register removable solid physics blocker right across the 14m gate opening!
      this.estateGateBlockers.push({
        id: gate.id,
        x: gate.x,
        z: gate.z,
        w: 14.2,
        d: 1.4,
        h: 4.5,
        rotY: gate.rotY,
      });
    }
  }

  /** Smoothly animates the Banana Island boom barriers & live rigged Security Guards. */
  updateGateAnimations(dt, unlocked) {
    const targetZ = unlocked ? -1.32 : 0; // swings upward cleanly
    for (const arm of this.estateGateArms) {
      arm.rotation.z += (targetZ - arm.rotation.z) * Math.min(1, dt * 4.5);
    }
    if (this._guardMixers?.length) {
      const safeDt = Math.min(dt, 0.05);
      for (const m of this._guardMixers) m.update(safeDt);
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Hero Functional Blocks: NNPC Mega Filling Station & Oshodi Motor Park    */
  /* ------------------------------------------------------------------------ */

  _makeFillingStationBlock(cx, cz, blockSize) {
    const M = this._mats;
    const group = new THREE.Group();

    const pad = new THREE.Mesh(new THREE.PlaneGeometry(blockSize - 5.2, blockSize - 5.2), M.courtyardPaverMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.03;
    pad.receiveShadow = true;
    group.add(pad);

    const canopyGreen = new THREE.MeshStandardMaterial({ color: '#006837', roughness: 0.4, metalness: 0.25 });
    const canopyYellow = new THREE.MeshStandardMaterial({
      color: '#FFD700', emissive: '#ffbf00', emissiveIntensity: 0, roughness: 0.35,
    });
    assets.registerNepaMaterial(canopyYellow, { maxIntensity: 0.85, generatorBacked: true });

    const roof = new THREE.Mesh(new THREE.BoxGeometry(20, 1.1, 12), canopyGreen);
    roof.position.set(0, 5.5, 5);
    roof.castShadow = true;
    group.add(roof);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(20.2, 0.38, 12.2), canopyYellow);
    trim.position.set(0, 5.1, 5);
    group.add(trim);

    const nnpcTex = assets.createSignBoardTexture(
      'NNPC MEGA STATION', 'PMS ₦980  •  AGO ₦1,150  •  24/7 FUEL', '#006837', '#FFFFFF', '#FFD700'
    );
    const nnpcSignMat = new THREE.MeshStandardMaterial({
      map: nnpcTex, emissiveMap: nnpcTex, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.35,
    });
    assets.registerNepaMaterial(nnpcSignMat, { maxIntensity: 0.8, generatorBacked: true });
    for (const zs of [-1, 1]) {
      const sign = new THREE.Mesh(new THREE.BoxGeometry(11, 1.0, 0.14), nnpcSignMat);
      sign.position.set(0, 5.55, 5 + zs * 6.08);
      sign.rotation.y = zs > 0 ? 0 : Math.PI;
      group.add(sign);
    }

    const pumpScreenMat = new THREE.MeshStandardMaterial({ color: '#111111', emissive: '#4caf50', emissiveIntensity: 0.6 });
    for (const px of [-5.5, 5.5]) {
      for (const pz of [2.4, 7.6]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.1, 0.55), M.acWhiteMat);
        col.position.set(px, 2.55, pz);
        group.add(col);
      }
      const island = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.24, 6.8), M.concreteTrimMat);
      island.position.set(px, 0.12, 5);
      group.add(island);

      for (const pz of [3.7, 6.3]) {
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.65, 0.45), canopyGreen);
        pump.position.set(px, 1.02, pz);
        group.add(pump);
        const screen = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.32, 0.3), pumpScreenMat);
        screen.position.set(px, 1.45, pz);
        group.add(screen);
      }
      this.buildingData.push({ x: cx + px, z: cz + 5, w: 1.8, d: 6.8, h: 2.2, region: 'ghetto', kind: 'fuel_island' });
    }

    const martW = 18, martD = 8, martH = 4.4;
    const mart = new THREE.Mesh(
      new THREE.BoxGeometry(martW, martH, martD),
      assets.createPBRMaterial('concrete_wall', { color: '#ece9e1', repeatX: 3, repeatY: 1, cacheKey: 'nnpc_mart_wall' })
    );
    mart.position.set(0, martH / 2, -11.5);
    mart.castShadow = true;
    group.add(mart);

    const martTrim = new THREE.Mesh(new THREE.BoxGeometry(martW + 0.3, 0.55, martD + 0.3), canopyGreen);
    martTrim.position.set(0, martH + 0.2, -11.5);
    group.add(martTrim);

    // NNPC Convenience Mart Double Automatic Glass Entrance Doors + Front Display Windows!
    this._addBuildingDoor(group, 0, 0.04, -11.5 + martD / 2 + 0.08, 0, 'glass_double');
    for (const wx of [-5.2, 5.2]) {
      this._addFramedWindow(group, wx, 2.1, -11.5 + martD / 2 + 0.08, 0, 3.4, 2.0, true);
    }

    const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.9, 10, 0.6), canopyGreen);
    pylon.position.set(-17, 5, 16);
    group.add(pylon);
    this.buildingData.push({ x: cx - 17, z: cz + 16, w: 2.0, d: 0.8, h: 10, region: 'ghetto', kind: 'pylon' });

    group.position.set(cx, 0, cz);
    this.buildingData.push({ x: cx, z: cz - 11.5, w: martW, d: martD, h: martH, region: 'ghetto', kind: 'station' });
    return group;
  }

  _makeMotorParkBlock(cx, cz, blockSize) {
    const M = this._mats;
    const group = new THREE.Group();

    const parkAsphalt = assets.createPBRMaterial('asphalt', {
      color: '#5a5d62', repeatX: 6, repeatY: 6, roughness: 0.92, cacheKey: 'lagos_motor_park_asphalt',
    });
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(blockSize - 5.2, blockSize - 5.2), parkAsphalt);
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.03;
    pad.receiveShadow = true;
    group.add(pad);

    const gantryTex = assets.createSignBoardTexture(
      'OSHODI MOTOR PARK', 'DANFO • KEKE • OKADA — MUSHIN • LEKKI • EPE', '#1B5E20', '#FFD700', '#FFFFFF'
    );
    const gantryMat = new THREE.MeshStandardMaterial({
      map: gantryTex, emissiveMap: gantryTex, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.4,
    });
    assets.registerNepaMaterial(gantryMat, { maxIntensity: 0.85, generatorBacked: true });

    for (const px of [-7.5, 7.5]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 5.4, 7), M.ironMat);
      post.position.set(px, 2.7, 19);
      group.add(post);
      this.buildingData.push({ x: cx + px, z: cz + 19, w: 0.6, d: 0.6, h: 5.4, region: 'ghetto', kind: 'post' });
    }
    const board = new THREE.Mesh(new THREE.BoxGeometry(15.6, 1.6, 0.24), gantryMat);
    board.position.set(0, 5.0, 19);
    group.add(board);

    const zincMat = assets.createPBRMaterial('rusty_zinc', {
      color: '#A8573B', repeatX: 4, repeatY: 2, roughness: 0.72, metalness: 0.3, cacheKey: 'lagos_rusty_zinc_#A8573B',
    });
    for (const sx of [-15, 15]) {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.16, 16), zincMat);
      roof.position.set(sx, 3.2, -1);
      group.add(roof);
      for (const pz of [-7.5, -1, 5.5]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.2, 6), M.ironMat);
        post.position.set(sx, 1.6, pz);
        group.add(post);
      }
    }

    this._addCommunityBorehole(group, 0, -16, true);
    this.buildingData.push({ x: cx, z: cz - 16, w: 4.0, d: 3.4, h: 4.2, region: 'ghetto', kind: 'borehole' });

    group.position.set(cx, 0, cz);
    return group;
  }

  /* ------------------------------------------------------------------------ */
  /* Build Expanded 12x12 Four-Region Lagos World                             */
  /* ------------------------------------------------------------------------ */

  build(options = {}) {
    const {
      gridCols  = LAGOS_MAP_CONFIG.gridCols,
      gridRows  = LAGOS_MAP_CONFIG.gridRows,
      blockSize = LAGOS_MAP_CONFIG.blockSize,
      roadWidth = LAGOS_MAP_CONFIG.roadWidth,
    } = options;

    this._cityConfig = { gridCols, gridRows, blockSize, roadWidth };
    this._initSharedMaterials();

    const rand = mulberry32(0x4A11A09);
    const step = blockSize + roadWidth;
    const offX = -(gridCols - 1) * step / 2;
    const offZ = -(gridRows - 1) * step / 2;
    let signCounter = 0;

    for (let r = 0; r < gridRows; r++) {
      for (let c = 0; c < gridCols; c++) {
        const cx = offX + c * step;
        const cz = offZ + r * step;
        const reg = getRegionForCell(r, c, gridRows, gridCols);
        this.districts.push({ r, c, cx, cz, region: reg.id, district: reg.name });

        if (reg.tierId === 'rural') {
          this._group.add(this._buildRuralBlock(cx, cz, rand, r, c));
          continue;
        }

        if (reg.tierId === 'celebrities') {
          this._group.add(this._buildCelebrityMansionBlock(cx, cz, blockSize, rand));
          continue;
        }

        if (r === 2 && c === 8) {
          this._group.add(this._makeFillingStationBlock(cx, cz, blockSize));
          continue;
        }
        if (r === 4 && c === 7) {
          this._group.add(this._makeMotorParkBlock(cx, cz, blockSize));
          continue;
        }
        // Reserved full 52m x 52m commercial Bank Compound plots (GTBank Ikeja HQ, Access Bank Lekki HQ, Zenith Bank VI HQ)
        // Flush ground plane (y = 0.006m) so player feet NEVER sink inside Bank Compounds!
        if ((r === 2 && c === 4) || (r === 7 && c === 4) || (r === 9 && c === 2)) {
          const apronGeo = new THREE.PlaneGeometry(blockSize, blockSize);
          apronGeo.rotateX(-Math.PI / 2);
          const apron = new THREE.Mesh(apronGeo, this._mats.courtyardPaverMat);
          apron.position.set(cx, 0.006, cz);
          apron.receiveShadow = true;
          this._group.add(apron);
          continue;
        }

        // Iconic Named Lagos Mega-Market Plaza Blocks!
        // Balogun/Idumota (r=7,c=1), Computer Village (r=1,c=4), Tejuosho (r=4,c=4),
        // Alaba Int'l Market (r=4,c=1), Mile 12 Market (r=3,c=10)
        const isHeroMarket =
          (r === 7 && c === 1) ||
          (r === 1 && c === 4) ||
          (r === 4 && c === 4) ||
          (r === 4 && c === 1) ||
          (r === 3 && c === 10) ||
          (reg.id === 'lagos_island' && (r + c) % 2 === 0) ||
          (reg.id === 'mile12' && (r + c) % 3 === 0);
        if (isHeroMarket) {
          this._group.add(this._makeMarketPlazaBlock(cx, cz, blockSize, reg, rand, signCounter));
          signCounter += 8;
          continue;
        }

        const pad = new THREE.Mesh(
          new THREE.PlaneGeometry(blockSize - 5.4, blockSize - 5.4),
          this._mats.courtyardPaverMat
        );
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(cx, 0.015, cz);
        pad.receiveShadow = true;
        this._group.add(pad);

        // Victoria Island (GTA-style Stepped Glass Skyscraper District!)
        if (reg.id === 'vi' || (reg.id === 'lagos_island' && r === 8)) {
          const w = 17 + rand() * 5;
          const d = 17 + rand() * 5;
          const floors = 9 + Math.floor(rand() * 7);
          this._group.add(this._makeFirstClassGlassTower(cx, cz, w, d, floors));
          continue;
        }

        // Lekki Phase 1, Ikeja GRA, Yaba / Surulere — Dense Real-Lagos Duplexes, Blocks of Flats & Alucobond Plazas!
        if (reg.tierId === 'first_class') {
          if ((r + c) % 5 === 0) {
            const w = 17 + rand() * 4;
            const d = 17 + rand() * 4;
            const floors = 7 + Math.floor(rand() * 5);
            this._group.add(this._makeFirstClassGlassTower(cx, cz, w, d, floors));
          } else if ((r + c) % 5 === 3) {
            this._group.add(this._makeLagosCommercialPlaza(cx, cz, rand));
          } else {
            // Keep Buka / Shop / Player House spots 100% clear!
            const reservedSpots = [
              [-80, -58], [-56, 146], [-56, -78], [-282, 112], [-124, -206],
              [-58, -84], [-108, 128], [-200, 212],
            ];
            // Dense 2x2 real-Lagos residential block: vibrant colorful hipped roofs + 3-4 storey blocks of flats!
            const quadSlots = [
              [-11.8, -11.4],
              [ 11.8, -11.4],
              [-11.8,  10.2],
              [ 11.8,  10.2],
            ];
            for (let qi = 0; qi < quadSlots.length; qi++) {
              const [qx, qz] = quadSlots[qi];
              const bx = cx + qx, bz = cz + qz;
              if (reservedSpots.some(([rx, rz]) => Math.hypot(bx - rx, bz - rz) < 13.5)) continue;
              if (qi < 2 && rand() < 0.65) {
                const aw = 14.5 + rand() * 2.5;
                const ad = 12.5 + rand() * 2.2;
                const fl = 3 + Math.floor(rand() * 2);
                this._group.add(this._makeLagosApartmentBlock(bx, bz, aw, ad, fl, rand));
              } else {
                const w = 12.5 + rand() * 2.4;
                const d = 11.8 + rand() * 2.2;
                this._group.add(this._makeFirstClassDuplex(bx, bz, w, d, rand));
              }
            }
          }
          continue;
        }

        // GHETTO REGION (Ajegunle / Mushin): Mix of 1-storey & 2-3 storey Face-Me-I-Face-You tenements!
        const subOffsets = [
          [-11.5, -11.5],
          [ 11.5, -11.5],
          [-11.5,  11.5],
          [ 11.5,  11.5],
        ];
        for (const [ox, oz] of subOffsets) {
          if (rand() < 0.10) {
            const bhGroup = new THREE.Group();
            this._addCommunityBorehole(bhGroup, cx + ox, cz + oz, true);
            this._group.add(bhGroup);
            this.buildingData.push({ x: cx + ox, z: cz + oz, w: 4.0, d: 3.4, h: 4.2, region: 'ghetto', kind: 'borehole' });
            continue;
          }
          const w = 13.5 + rand() * 3.8;
          const d = 12.5 + rand() * 3.5;
          const floors = rand() < 0.35 ? 1 : (2 + Math.floor(rand() * 2));
          this._group.add(this._makeGhettoBuilding(
            cx + ox + (rand() - 0.5) * 1.4,
            cz + oz + (rand() - 0.5) * 1.4,
            w, d, floors, rand, signCounter
          ));
          signCounter += 2;
        }
      }
    }

    // Build Banana Island Estate Security Perimeter & Manned Gatehouses!
    this._buildBananaIslandSecurityBoundary();

    // Batch static meshes into 4 regional spatial quadrants (dynamic boom barriers stay in _gateGroup!)
    assets.batchStaticGroup(this._group, { quadrants: true, cellSize: 430 });
    // Skip shadow-casting on small window/trim/glow & flat ground detail batches to slash ShadowMap draw calls!
    const M = this._mats;
    const noShadowMats = new Set([
      M.winMat, M.winMatPowered, M.bulbMat, M.bulbMatPowered,
      M.glassRailMat, M.mansionGlassMat, M.goldTrimMat, M.poolWaterMat,
      M.courtyardPaverMat, M.luxuryDrivewayMat, M.luxuryLawnMat,
      M.farmSoilMat, M.lateritePlinthMat, M.cropGreenMat, M.kegMat, M.capMat,
      M.beaconMat, M.boreSignMat,
    ]);
    this._group.traverse((obj) => {
      if (obj.isMesh && noShadowMats.has(obj.material)) {
        obj.castShadow = false;
      }
    });
    return this._group;
  }

  dispose() {
    this.scene.remove(this._group);
    this.scene.remove(this._gateGroup);
  }
}
