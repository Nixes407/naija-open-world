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
const GHETTO_WALLS      = ['#D5BF9E', '#C3B198', '#B8A68C', '#AEB9AD', '#C8B0A0', '#BFC0B6'];
const FIRST_CLASS_WALLS = ['#F2EFE9', '#E4E0D8', '#ECE6D8', '#D8DCE0'];
const ZINC_ROOFS_RUSTED = ['#A8573B', '#8E4931', '#B56B45', '#7D422C'];
const ZINC_ROOFS_CLEAN  = ['#303940', '#274636', '#455159'];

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

    this.districts = [];
    this._cityConfig = null;
    this._mats = null;
  }

  _initSharedMaterials() {
    if (this._mats) return this._mats;

    // NEPA-dependent Mainland windows
    const winTex = assets.getLagosWindowTextures();
    const winMat = new THREE.MeshStandardMaterial({
      map: winTex.map,
      emissiveMap: winTex.emissiveMap,
      emissive: new THREE.Color('#ffcf7a'),
      emissiveIntensity: 0,
      roughness: 0.25,
      metalness: 0.35,
    });
    assets.registerNepaMaterial(winMat, { maxIntensity: 1.0, generatorBacked: false });

    const winMatPowered = winMat.clone();
    assets.registerNepaMaterial(winMatPowered, { maxIntensity: 1.05, generatorBacked: true });

    const towerTex = assets.getGlassTowerTextures();
    const towerMat = new THREE.MeshStandardMaterial({
      map: towerTex.map,
      emissiveMap: towerTex.emissiveMap,
      emissive: new THREE.Color('#ffe2aa'),
      emissiveIntensity: 0,
      roughness: 0.14,
      metalness: 0.62,
    });
    assets.registerNepaMaterial(towerMat, { maxIntensity: 1.05, generatorBacked: true });

    const mansionGlassMat = new THREE.MeshStandardMaterial({
      color: '#1b354b',
      emissive: '#ffdca0',
      emissiveIntensity: 0,
      roughness: 0.12,
      metalness: 0.72,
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
      color: '#c4bcae', repeatX: 7, repeatY: 7, roughness: 0.88, normalScale: 0.78, cacheKey: 'lagos_courtyard_interlock',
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
      winMat, winMatPowered, towerMat, mansionGlassMat, poolWaterMat,
      shutterMat, ironMat, darkCorridor, tankBlackMat, drumBlueMat, mikanoMat,
      acWhiteMat, marbleMat, charcoalAccentMat, woodSlatMat, goldTrimMat, woodMat,
      concreteTrimMat, blockGreyMat, courtyardPaverMat, luxuryDrivewayMat, luxuryLawnMat,
      farmSoilMat, lateritePlinthMat, cropGreenMat, kegMat, capMat,
      awningMats, kioskMats, viCanopyMat, beaconMat, glassRailMat, boreSignMat,
    };
    return this._mats;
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
      roughness: rusty ? 0.78 : 0.58,
      metalness: rusty ? 0.28 : 0.42,
      normalScale: rusty ? 1.05 : 0.85,
      cacheKey: `lagos_${pbrSet}_${roofColor}`,
    });
    const overhang = 0.75;
    const rw = w + overhang * 2;
    const rd = d + overhang * 2;
    const ridgeH = Math.min(2.6, Math.max(1.3, Math.min(w, d) * 0.2));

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

    const eave = new THREE.Mesh(new THREE.BoxGeometry(rw + 0.1, 0.2, rd + 0.1), this._mats.concreteTrimMat);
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
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 1.45, 9), M.tankBlackMat);
    body.position.y = baseY + 0.72;
    g.add(body);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.12, 8), M.tankBlackMat);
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

      const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.1), M.woodMat);
      door.position.set(0, 1.35, d / 2 + 0.04);
      house.add(door);
      for (const wx of [-w * 0.3, w * 0.3]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.1, 0.1), M.winMat);
        win.position.set(wx, 1.8, d / 2 + 0.05);
        house.add(win);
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

    // Authentic Face-Me-I-Face-You CENTRAL CORRIDOR ENTRYWAY (dark central hallway!)
    const corridorW = 2.05;
    const corridorH = 2.45;
    for (const zSign of [-1, 1]) {
      const opening = new THREE.Mesh(new THREE.BoxGeometry(corridorW, corridorH, 0.24), M.darkCorridor);
      opening.position.set(0, corridorH / 2 + 0.05, zSign * (d / 2 + 0.02));
      group.add(opening);

      // Painted lintel above corridor entrance
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(corridorW + 0.5, 0.24, 0.3), M.concreteTrimMat);
      lintel.position.set(0, corridorH + 0.16, zSign * (d / 2 + 0.06));
      group.add(lintel);
    }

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
          const win = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.4, 0.1), M.winMat);
          win.position.set(wx, fy + 1.6, faceZ + zSign * 0.05);
          win.rotation.y = rotY;
          group.add(win);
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
  /* 3. FIRST CLASS REGION (Lekki Phase 1 / VI) — Afro-Modernist & VI Towers  */
  /* ------------------------------------------------------------------------ */

  _makeFirstClassGlassTower(x, z, w, d, floors) {
    const M = this._mats;
    const h = floors * 3.6;
    const podH = 6.4;
    const group = new THREE.Group();

    const podium = new THREE.Mesh(new THREE.BoxGeometry(w + 1.6, podH, d + 1.6), M.marbleMat);
    podium.position.y = podH / 2;
    podium.castShadow = true;
    podium.receiveShadow = true;
    group.add(podium);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 0.22, 2.4), M.viCanopyMat);
    canopy.position.set(0, 3.8, (d + 1.6) / 2 + 1.1);
    group.add(canopy);

    const shaftH = h - podH;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(w, shaftH, d), M.towerMat);
    shaft.position.y = podH + shaftH / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    group.add(shaft);

    const finGeo = new THREE.BoxGeometry(0.65, h + 1.2, 0.65);
    for (const [fx, fz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) {
      const fin = new THREE.Mesh(finGeo, M.charcoalAccentMat);
      fin.position.set(fx, (h + 1.2) / 2, fz);
      group.add(fin);
    }

    const crown = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 1.4, d + 0.5), M.charcoalAccentMat);
    crown.position.y = h + 0.7;
    group.add(crown);

    if (floors >= 9) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 8, 7), M.ironMat);
      spire.position.y = h + 5.5;
      group.add(spire);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 6), M.beaconMat);
      beacon.position.y = h + 9.6;
      group.add(beacon);
    }

    group.position.set(x, 0, z);
    this.buildingData.push({ x, z, w: w + 1.6, d: d + 1.6, h, region: 'first_class', kind: 'tower' });
    return group;
  }

  _makeFirstClassDuplex(x, z, w, d, rand) {
    const M = this._mats;
    const h = 7.6;
    const group = new THREE.Group();
    const wallColor = FIRST_CLASS_WALLS[Math.floor(rand() * FIRST_CLASS_WALLS.length)];
    const roofColor = ZINC_ROOFS_CLEAN[Math.floor(rand() * ZINC_ROOFS_CLEAN.length)];
    const wallMat = assets.createPBRMaterial('concrete_wall', {
      color: wallColor, repeatX: 2, repeatY: 2, roughness: 0.74, normalScale: 0.35, cacheKey: `fc_wall_${wallColor}`,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Contemporary Lekki cantilevered upper box + warm wood-slat architectural panel!
    const upperBox = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 3.4, 1.5), M.charcoalAccentMat);
    upperBox.position.set(-w * 0.14, 5.5, d / 2 + 0.65);
    group.add(upperBox);

    const slatPanel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.30, 3.2, 0.18), M.woodSlatMat);
    slatPanel.position.set(w * 0.30, 5.5, d / 2 + 0.08);
    group.add(slatPanel);

    // Veined marble entry portico column
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.8, 0.65), M.marbleMat);
    pier.position.set(-w * 0.38, 1.9, d / 2 + 1.1);
    group.add(pier);

    const glassRail = new THREE.Mesh(new THREE.BoxGeometry(w * 0.36, 1.0, 0.08), M.glassRailMat);
    glassRail.position.set(w * 0.3, 4.35, d / 2 + 1.0);
    group.add(glassRail);

    for (const wx of [-w * 0.25, w * 0.25]) {
      for (const wy of [1.8, 5.4]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.6, 0.1), M.winMatPowered);
        win.position.set(wx, wy, d / 2 + 0.06);
        group.add(win);
      }
    }

    this._addPitchedRoof(group, w, d, h, roofColor, false);

    this._addGeePeeTank(group, w / 2 + 1.0, 0, -d / 2 + 1.4, true);
    const mikano = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.25, 1.1), M.mikanoMat);
    mikano.position.set(-w / 2 - 1.2, 0.62, -d / 2 + 1.5);
    group.add(mikano);

    const fWallH = 2.1;
    const gateW = 4.2;
    const sideW = Math.max(1.2, (w + 3.6 - gateW) / 2);
    for (const s of [-1, 1]) {
      const fw = new THREE.Mesh(new THREE.BoxGeometry(sideW, fWallH, 0.32), wallMat);
      fw.position.set(s * (gateW / 2 + sideW / 2), fWallH / 2, d / 2 + 3.2);
      group.add(fw);
    }
    const gate = new THREE.Mesh(new THREE.BoxGeometry(gateW, fWallH + 0.15, 0.12), M.ironMat);
    gate.position.set(0, fWallH / 2, d / 2 + 3.2);
    group.add(gate);

    group.position.set(x, 0, z);
    this.buildingData.push({ x, z, w: w + 1.0, d: d + 1.0, h, region: 'first_class', kind: 'duplex' });
    return group;
  }

  /* ------------------------------------------------------------------------ */
  /* 4. CELEBRITIES REGION (Banana Island / Ikoyi) — Marble Villas & Gates    */
  /* ------------------------------------------------------------------------ */

  _buildCelebrityMansionBlock(cx, cz, blockSize, rand) {
    const M = this._mats;
    const g = new THREE.Group();

    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(blockSize - 5.2, blockSize - 5.2), M.luxuryLawnMat);
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.y = 0.025;
    lawn.receiveShadow = true;
    g.add(lawn);

    const driveway = new THREE.Mesh(new THREE.PlaneGeometry(16, 22), M.luxuryDrivewayMat);
    driveway.rotation.x = -Math.PI / 2;
    driveway.position.set(0, 0.032, 12);
    g.add(driveway);

    const w = 26 + rand() * 5;
    const d = 16 + rand() * 3;
    const h = 10.6;
    const mz = -5.5;

    // Veined Poly Haven White Marble PBR Villa!
    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.marbleMat);
    mainBody.position.set(0, h / 2, mz);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    g.add(mainBody);

    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(w + 2.6, 0.65, d + 2.6), M.marbleMat);
    roofSlab.position.set(0, h + 0.3, mz);
    g.add(roofSlab);

    const goldCornice = new THREE.Mesh(new THREE.BoxGeometry(w + 2.7, 0.18, d + 2.7), M.goldTrimMat);
    goldCornice.position.set(0, h + 0.02, mz);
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

    for (const wy of [2.4, 6.2, 9.0]) {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 2.3, 0.14), M.mansionGlassMat);
      glass.position.set(0, wy, mz + d / 2 + 0.05);
      g.add(glass);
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

    // North perimeter (z = 2): leave a 14m doorway ONLY at x = 68 (54..82)
    addPerimeterSeg(2,  2, 60.5, 2);
    addPerimeterSeg(75.5, 2, 418, 2);

    // West perimeter (x = 2): leave a 14m doorway ONLY at z = 68 (54..82)
    addPerimeterSeg(2,  2, 2, 60.5);
    addPerimeterSeg(2, 75.5, 2, 425);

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

      // Security Guard Cabin tucked at right side of gate
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.7, 2.4), M.marbleMat);
      cabin.position.set(5.4, 1.35, 1.6);
      gg.add(cabin);
      const cabinWin = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.0, 2.5), M.mansionGlassMat);
      cabinWin.position.set(5.4, 1.85, 1.6);
      gg.add(cabinWin);

      // Visual Estate Security Guard standing on duty beside the boom pedestal
      const guardBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.25, 8), guardUniformMat);
      guardBody.position.set(4.1, 0.95, -0.4);
      gg.add(guardBody);
      const guardHead = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshStandardMaterial({ color: '#5c3a21' }));
      guardHead.position.set(4.1, 1.72, -0.4);
      gg.add(guardHead);

      // Boom Barrier Pedestal + Dynamic Pivoting Red/White Arm
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, 0.55), redMat);
      ped.position.set(6.0, 0.58, 0);
      gg.add(ped);

      const armPivot = new THREE.Group();
      armPivot.position.set(6.0, 1.05, 0);
      for (let i = 0; i < 8; i++) {
        const seg = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.12, 0.12), i % 2 === 0 ? redMat : whiteMat);
        seg.position.set(-0.75 - i * 1.45, 0, 0);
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

  /** Smoothly animates the Banana Island boom barriers open once the player has security clearance. */
  updateGateAnimations(dt, unlocked) {
    const targetZ = unlocked ? -1.32 : 0; // swings upward cleanly
    for (const arm of this.estateGateArms) {
      arm.rotation.z += (targetZ - arm.rotation.z) * Math.min(1, dt * 4.5);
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

        if (reg.id === 'rural') {
          this._group.add(this._buildRuralBlock(cx, cz, rand, r, c));
          continue;
        }

        if (reg.id === 'celebrities') {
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

        const pad = new THREE.Mesh(
          new THREE.PlaneGeometry(blockSize - 5.2, blockSize - 5.2),
          this._mats.courtyardPaverMat
        );
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(cx, 0.024, cz);
        pad.receiveShadow = true;
        this._group.add(pad);

        if (reg.id === 'first_class') {
          if (r >= gridRows - 2 || (c <= 2 && (r + c) % 2 === 0)) {
            const w = 16 + rand() * 5;
            const d = 16 + rand() * 5;
            const floors = 7 + Math.floor(rand() * 7);
            this._group.add(this._makeFirstClassGlassTower(cx, cz, w, d, floors));
          } else {
            for (const dx of [-11.5, 11.5]) {
              const w = 13 + rand() * 2.5;
              const d = 14 + rand() * 2.5;
              this._group.add(this._makeFirstClassDuplex(cx + dx, cz - 2, w, d, rand));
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
    return this._group;
  }

  dispose() {
    this.scene.remove(this._group);
    this.scene.remove(this._gateGroup);
  }
}
