import * as THREE from 'three';
import assets, { LAGOS_SHOP_SIGNS } from '../core/AssetManager.js';
import { mulberry32 } from '../core/Renderer.js';

/**
 * WorldBuilder.js
 * ---------------------------------------------------------------------------
 * Builds a realistic, district-zoned Lagos cityscape with multi-part PBR
 * Nigerian architecture — zero flat untextured boxes:
 *
 *   - Mushin (NW):       2-3 storey mainland buildings, corrugated zinc pitched
 *                        roofs, ground-floor shops (Mama Put, POS, Salon, Bet9ja),
 *                        recessed balconies with iron railings, GeePee water tanks
 *   - Ikeja / Yaba (NE): Commercial tech plazas, Computer Village vibe, NNPC
 *                        Mega Filling Station with lit canopy & fuel pumps
 *   - Oshodi / Surulere: Dense mixed-use avenues + open Oshodi Motor Park hub
 *                        with community borehole standpipe
 *   - VI / Lekki (S):    Reflective glass curtain-wall skyscrapers + luxury
 *                        Lekki duplexes with paver courtyards facing the Lagoon
 */

const MAINLAND_WALL_COLORS = [
  '#E8D8BE', // warm Lagos cream plaster
  '#DFC7A2', // dusty sand
  '#D2A981', // weathered ochre/terracotta
  '#D6CEBF', // weathered concrete beige
  '#C9D6C5', // faded Lagos mint plaster
  '#CBD6DF', // pale dusty blue plaster
  '#E4C5A3', // warm peach plaster
  '#C4B59E', // aged cement
];

const LEKKI_WALL_COLORS = [
  '#EFECE6', // crisp off-white stucco
  '#D9D5CC', // architectural light grey
  '#E6DEC8', // warm sandstone
  '#C7C4BE', // modern charcoal-cream accent
];

const ZINC_ROOF_COLORS = [
  '#7D2B1F', // classic Nigerian rusted/red oxide zinc
  '#8C4227', // terracotta iron sheet
  '#4F585E', // weathered galvanized grey zinc
  '#35523D', // deep green long-span aluminum
  '#5A3926', // aged brown zinc
];

export default class WorldBuilder {
  constructor(scene) {
    this.scene  = scene;
    this._group = new THREE.Group();
    this._group.name = 'city';
    scene.add(this._group);

    /**
     * Exact building footprints for CollisionSystem and MiniMap:
     *   { x, z, w, d, h, district, kind }
     */
    this.buildingData = [];
    this.districts = [];
    this._cityConfig = null;
    this._mats = null;
  }

  _initSharedMaterials() {
    if (this._mats) return this._mats;

    const winTex = assets.getLagosWindowTextures();
    const winMat = new THREE.MeshStandardMaterial({
      map: winTex.map,
      emissiveMap: winTex.emissiveMap,
      emissive: new THREE.Color('#ffcf7a'),
      emissiveIntensity: 0,
      roughness: 0.25,
      metalness: 0.35,
    });
    assets.registerNepaMaterial(winMat, { maxIntensity: 1.05, generatorBacked: false });

    const winMatGen = winMat.clone();
    assets.registerNepaMaterial(winMatGen, { maxIntensity: 0.95, generatorBacked: true });

    const towerTex = assets.getGlassTowerTextures();
    const towerMat = new THREE.MeshStandardMaterial({
      map: towerTex.map,
      emissiveMap: towerTex.emissiveMap,
      emissive: new THREE.Color('#ffe0a6'),
      emissiveIntensity: 0,
      roughness: 0.14,
      metalness: 0.65,
    });
    assets.registerNepaMaterial(towerMat, { maxIntensity: 1.0, generatorBacked: true });

    const shutterTex = assets.getShopShutterTexture();
    const shutterMat = new THREE.MeshStandardMaterial({
      map: shutterTex,
      roughness: 0.58,
      metalness: 0.45,
    });

    const ironMat = new THREE.MeshStandardMaterial({
      color: '#1e2226',
      roughness: 0.55,
      metalness: 0.72,
    });

    const tankBlackMat = new THREE.MeshStandardMaterial({
      color: '#161a1f',
      roughness: 0.35,
      metalness: 0.15,
    });

    const acWhiteMat = new THREE.MeshStandardMaterial({
      color: '#d8d6ce',
      roughness: 0.55,
      metalness: 0.2,
    });

    const concreteTrimMat = assets.createPBRMaterial('concrete_wall', {
      color: '#b7afa0',
      repeatX: 2,
      repeatY: 1,
      roughness: 0.92,
      normalScale: 0.65,
      cacheKey: 'lagos_concrete_trim',
    });

    const courtyardPaverMat = assets.createPBRMaterial('pavers', {
      color: '#a89a84',
      repeatX: 6,
      repeatY: 6,
      roughness: 0.92,
      normalScale: 0.75,
      cacheKey: 'lagos_courtyard_pavers',
    });

    const awningColors = ['#b71c1c', '#1565c0', '#2e7d32', '#ef6c00', '#6a1b9a', '#00695c'];
    const awningMats = awningColors.map((hex) => new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.78,
      metalness: 0.05,
    }));

    this._mats = {
      winMat,
      winMatGen,
      towerMat,
      shutterMat,
      ironMat,
      tankBlackMat,
      acWhiteMat,
      concreteTrimMat,
      courtyardPaverMat,
      awningMats,
    };
    return this._mats;
  }

  /** Return district info for a grid cell (r=0 north .. r=7 south lagoon). */
  _districtForCell(r, c, gridRows, gridCols) {
    if (r >= gridRows - 2) {
      return c >= gridCols / 2 ? 'Lekki' : 'Victoria Island';
    }
    if (r <= 2) {
      return c < gridCols / 2 ? 'Mushin' : 'Ikeja';
    }
    return c < gridCols / 2 ? 'Oshodi' : 'Yaba';
  }

  /** Lookup district name from world X, Z coordinates. */
  getDistrictAt(x, z) {
    if (!this._cityConfig) return 'Lagos';
    if (z > 195) return 'Lagos Lagoon';
    const { gridCols, gridRows, blockSize, roadWidth } = this._cityConfig;
    const step = blockSize + roadWidth;
    const offX = -(gridCols - 1) * step / 2;
    const offZ = -(gridRows - 1) * step / 2;
    const c = Math.max(0, Math.min(gridCols - 1, Math.round((x - offX) / step)));
    const r = Math.max(0, Math.min(gridRows - 1, Math.round((z - offZ) / step)));
    return this._districtForCell(r, c, gridRows, gridCols);
  }

  /* ------------------------------------------------------------------------ */
  /* Reusable architectural sub-assemblies (GeePee tank, AC unit, Roof)       */
  /* ------------------------------------------------------------------------ */

  _addGeePeeTank(parent, x, y, z, onStanchion = true) {
    const M = this._mats;
    const g = new THREE.Group();

    let baseY = 0;
    if (onStanchion) {
      const standH = 2.4;
      const legGeo = new THREE.CylinderGeometry(0.05, 0.06, standH, 6);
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

    // Ribbed black cylindrical GeePee tank + top lid
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 1.45, 14), M.tankBlackMat);
    body.position.y = baseY + 0.72;
    body.castShadow = true;
    g.add(body);

    const ringGeo = new THREE.TorusGeometry(0.70, 0.035, 6, 16);
    ringGeo.rotateX(Math.PI / 2);
    for (const ry of [0.38, 0.75, 1.12]) {
      const ring = new THREE.Mesh(ringGeo, M.tankBlackMat);
      ring.position.y = baseY + ry;
      g.add(ring);
    }

    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.12, 10), M.tankBlackMat);
    lid.position.y = baseY + 1.5;
    g.add(lid);

    g.position.set(x, y, z);
    parent.add(g);
  }

  _addACUnit(parent, x, y, z, rotY = 0) {
    const M = this._mats;
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.52, 0.30), M.acWhiteMat);
    g.add(box);
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 12), M.ironMat);
    fan.rotation.x = Math.PI / 2;
    fan.position.set(-0.12, 0, 0.15);
    g.add(fan);
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    parent.add(g);
  }

  _addPitchedZincRoof(parent, w, d, h, roofColor) {
    const roofMat = assets.createPBRMaterial('zinc_roof', {
      color: roofColor,
      repeatX: Math.max(2, Math.round(w / 3)),
      repeatY: Math.max(2, Math.round(d / 3)),
      roughness: 0.62,
      metalness: 0.42,
      normalScale: 0.95,
    });

    const overhang = 0.65;
    const rw = w + overhang * 2;
    const rd = d + overhang * 2;
    const ridgeH = Math.min(2.6, Math.max(1.3, Math.min(w, d) * 0.2));

    // Pitched hipped/gabled prism via 4-sided pyramid stretched cleanly over footprint
    const shape = new THREE.Shape();
    shape.moveTo(-rd / 2, 0);
    shape.lineTo(0, ridgeH);
    shape.lineTo(rd / 2, 0);
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: rw,
      bevelEnabled: false,
    });
    extrudeGeo.rotateY(Math.PI / 2);
    extrudeGeo.translate(-rw / 2, h, 0);

    const roofMesh = new THREE.Mesh(extrudeGeo, roofMat);
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    parent.add(roofMesh);

    // Concrete/wood fascia eave trim around roofline
    const eave = new THREE.Mesh(
      new THREE.BoxGeometry(rw + 0.1, 0.22, rd + 0.1),
      this._mats.concreteTrimMat
    );
    eave.position.y = h - 0.05;
    parent.add(eave);
  }

  /* ------------------------------------------------------------------------ */
  /* 1. Authentic Mainland Lagos Storey Building (Mushin / Oshodi / Yaba)     */
  /* ------------------------------------------------------------------------ */

  _makeMainlandBuilding(x, z, w, d, floors, rand, signIndex, district) {
    const M = this._mats;
    const floorH = 3.2;
    const h = floors * floorH;
    const group = new THREE.Group();

    const wallColor = MAINLAND_WALL_COLORS[Math.floor(rand() * MAINLAND_WALL_COLORS.length)];
    const roofColor = ZINC_ROOF_COLORS[Math.floor(rand() * ZINC_ROOF_COLORS.length)];

    const wallMat = assets.createPBRMaterial('concrete_wall', {
      color: wallColor,
      repeatX: Math.max(1, Math.round(w / 4)),
      repeatY: Math.max(1, Math.round(h / 4)),
      roughness: 0.90,
      metalness: 0.02,
      normalScale: 0.85,
    });

    // Concrete plinth foundation
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.3, 0.35, d + 0.3),
      M.concreteTrimMat
    );
    plinth.position.y = 0.175;
    plinth.receiveShadow = true;
    group.add(plinth);

    // Main weathered plastered wall core
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    wall.position.y = h / 2;
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    // Floor slab concrete string-courses (gives authentic multi-storey depth)
    for (let f = 1; f < floors; f++) {
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.24, 0.22, d + 0.24),
        M.concreteTrimMat
      );
      slab.position.y = f * floorH;
      group.add(slab);
    }

    // Corner concrete pilasters (structural columns at all 4 corners)
    const pilasterGeo = new THREE.BoxGeometry(0.45, h, 0.45);
    for (const [px, pz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) {
      const pil = new THREE.Mesh(pilasterGeo, M.concreteTrimMat);
      pil.position.set(px, h / 2, pz);
      group.add(pil);
    }

    // ── Ground-floor Lagos roadside shops (front & back faces) ──
    const shopCount = Math.max(1, Math.floor((w - 1.5) / 4.2));
    const shopSpan = (w - 1.4) / shopCount;
    const faces = [
      { zSign: 1, rotY: 0 },
      { zSign: -1, rotY: Math.PI },
    ];

    for (let fi = 0; fi < faces.length; fi++) {
      const { zSign, rotY } = faces[fi];
      const faceZ = zSign * (d / 2);

      // Ground-floor shop shutters + glowing Nigerian signboards + sloped awnings
      for (let s = 0; s < shopCount; s++) {
        const sx = -w / 2 + 0.7 + shopSpan * (s + 0.5);
        const sw = Math.min(3.2, shopSpan - 0.5);

        // Metal roll-up shutter door
        const shutter = new THREE.Mesh(
          new THREE.BoxGeometry(sw, 2.25, 0.12),
          M.shutterMat
        );
        shutter.position.set(sx, 1.25, faceZ + zSign * 0.04);
        group.add(shutter);

        // Authentic Nigerian shop fascia signboard above shutter
        const signMat = assets.getShopSignMaterial(signIndex + s + fi * 3);
        const sign = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.25, 0.68, 0.12), signMat);
        sign.position.set(sx, 2.72, faceZ + zSign * 0.14);
        sign.rotation.y = rotY;
        group.add(sign);

        // Colored metal/fabric shop veranda canopy/awning
        if (rand() < 0.75) {
          const awMat = M.awningMats[(signIndex + s) % M.awningMats.length];
          const awning = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.3, 0.08, 1.15), awMat);
          awning.position.set(sx, 2.34, faceZ + zSign * 0.56);
          awning.rotation.x = zSign * 0.22;
          awning.castShadow = true;
          group.add(awning);
        }
      }

      // Upper-floor balconies + burglar-proof windows + AC units
      const winCount = Math.max(2, Math.floor((w - 1.2) / 3.0));
      const winMat = rand() < 0.35 ? M.winMatGen : M.winMat;

      for (let f = 1; f < floors; f++) {
        const fy = f * floorH;

        // Protruding concrete balcony with wrought-iron balustrade on front face
        if (fi === 0 && w >= 7) {
          const balcW = w * 0.68;
          const balcD = 1.05;
          const deck = new THREE.Mesh(
            new THREE.BoxGeometry(balcW, 0.16, balcD),
            M.concreteTrimMat
          );
          deck.position.set(0, fy + 0.08, faceZ + zSign * (balcD / 2));
          deck.castShadow = true;
          group.add(deck);

          // Top handrail + bottom bar + vertical iron bars
          const railZ = faceZ + zSign * (balcD - 0.08);
          const topRail = new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.07, 0.07), M.ironMat);
          topRail.position.set(0, fy + 1.05, railZ);
          group.add(topRail);

          const postStep = 0.7;
          const nPosts = Math.floor(balcW / postStep);
          const postGeo = new THREE.BoxGeometry(0.04, 0.96, 0.04);
          for (let p = 0; p <= nPosts; p++) {
            const px = -balcW / 2 + (balcW * p) / Math.max(1, nPosts);
            const post = new THREE.Mesh(postGeo, M.ironMat);
            post.position.set(px, fy + 0.56, railZ);
            group.add(post);
          }
        }

        // Burglar-proof windows along upper storey
        for (let wi = 0; wi < winCount; wi++) {
          const wx = -w / 2 + 1.3 + ((w - 2.6) * wi) / Math.max(1, winCount - 1);
          const win = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.45, 0.1), winMat);
          win.position.set(wx, fy + 1.65, faceZ + zSign * 0.05);
          win.rotation.y = rotY;
          group.add(win);

          if (wi === 0 && rand() < 0.55) {
            this._addACUnit(group, wx + 0.95, fy + 1.3, faceZ + zSign * 0.18, rotY);
          }
        }
      }
    }

    // Side-face windows (so buildings look complete from every angle!)
    const sideWinCount = Math.max(1, Math.floor((d - 2) / 3.4));
    for (const xSign of [-1, 1]) {
      for (let f = 1; f < floors; f++) {
        for (let wi = 0; wi < sideWinCount; wi++) {
          const wz = -d / 2 + 1.6 + ((d - 3.2) * wi) / Math.max(1, sideWinCount - 1);
          const win = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.35, 0.1), M.winMat);
          win.position.set(xSign * (w / 2 + 0.04), f * floorH + 1.65, wz);
          win.rotation.y = xSign > 0 ? Math.PI / 2 : -Math.PI / 2;
          group.add(win);
        }
      }
    }

    // Pitched corrugated zinc roof (or flat concrete parapet roof on commercial blocks)
    if (floors <= 3 || rand() < 0.65) {
      this._addPitchedZincRoof(group, w, d, h, roofColor);
    } else {
      // Concrete parapet + rooftop GeePee tank
      const parapet = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.3, 0.75, d + 0.3),
        M.concreteTrimMat
      );
      parapet.position.y = h + 0.35;
      group.add(parapet);
      this._addGeePeeTank(group, w * 0.22, h + 0.1, -d * 0.18, false);
    }

    // Ground-side GeePee tank on metal stanchion for residential buildings
    if (rand() < 0.42 && w > 7) {
      this._addGeePeeTank(group, w / 2 + 0.95, 0, -d / 2 + 1.2, true);
    }

    group.position.set(x, 0, z);
    this.buildingData.push({ x, z, w, d, h, district, kind: 'mainland' });
    return group;
  }

  /* ------------------------------------------------------------------------ */
  /* 2. Victoria Island / Lekki Glass Skyscraper Tower                        */
  /* ------------------------------------------------------------------------ */

  _makeGlassTower(x, z, w, d, floors, rand, district) {
    const M = this._mats;
    const floorH = 3.5;
    const h = floors * floorH;
    const group = new THREE.Group();

    // Stone/concrete podium lobby (2 storeys)
    const podH = 6.2;
    const podMat = assets.createPBRMaterial('concrete_wall', {
      color: '#cfd4d8',
      repeatX: 3,
      repeatY: 2,
      roughness: 0.75,
      metalness: 0.08,
      normalScale: 0.5,
      cacheKey: 'lagos_vi_podium',
    });
    const podium = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, podH, d + 1.4), podMat);
    podium.position.y = podH / 2;
    podium.castShadow = true;
    podium.receiveShadow = true;
    group.add(podium);

    // Glass entrance canopy
    const canopyMat = new THREE.MeshStandardMaterial({
      color: '#203a4f',
      roughness: 0.15,
      metalness: 0.75,
    });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 0.22, 2.2), canopyMat);
    canopy.position.set(0, 3.8, (d + 1.4) / 2 + 1.0);
    group.add(canopy);

    // Reflective glass curtain-wall shaft
    const shaftH = h - podH;
    const towerMat = M.towerMat.clone();
    towerMat.map = M.towerMat.map.clone();
    towerMat.map.repeat.set(Math.max(1, Math.round(w / 10)), Math.max(1, Math.round(shaftH / 12)));
    towerMat.map.needsUpdate = true;
    towerMat.emissiveMap = M.towerMat.emissiveMap.clone();
    towerMat.emissiveMap.repeat.copy(towerMat.map.repeat);
    towerMat.emissiveMap.needsUpdate = true;
    assets.registerNepaMaterial(towerMat, { maxIntensity: 1.05, generatorBacked: true });

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(w, shaftH, d), towerMat);
    shaft.position.y = podH + shaftH / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    group.add(shaft);

    // Architectural metallic vertical corner fins + crown parapet
    const finGeo = new THREE.BoxGeometry(0.65, h + 1.2, 0.65);
    for (const [fx, fz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) {
      const fin = new THREE.Mesh(finGeo, podMat);
      fin.position.set(fx, (h + 1.2) / 2, fz);
      group.add(fin);
    }

    const crown = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 1.3, d + 0.5), podMat);
    crown.position.y = h + 0.65;
    group.add(crown);

    // Rooftop mechanical penthouse + telecom spire
    const mech = new THREE.Mesh(new THREE.BoxGeometry(w * 0.45, 2.6, d * 0.45), podMat);
    mech.position.y = h + 2.4;
    group.add(mech);

    if (floors >= 8) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 8, 8), M.ironMat);
      spire.position.y = h + 7.5;
      group.add(spire);
      const beaconMat = new THREE.MeshStandardMaterial({
        color: '#ff1744',
        emissive: '#ff1744',
        emissiveIntensity: 1.8,
      });
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), beaconMat);
      beacon.position.y = h + 11.6;
      group.add(beacon);
    }

    group.position.set(x, 0, z);
    this.buildingData.push({ x, z, w: w + 1.4, d: d + 1.4, h, district, kind: 'tower' });
    return group;
  }

  /* ------------------------------------------------------------------------ */
  /* 3. Lekki Modern Duplex                                                   */
  /* ------------------------------------------------------------------------ */

  _makeLekkiDuplex(x, z, w, d, rand, district) {
    const M = this._mats;
    const h = 7.4;
    const group = new THREE.Group();
    const wallColor = LEKKI_WALL_COLORS[Math.floor(rand() * LEKKI_WALL_COLORS.length)];
    const wallMat = assets.createPBRMaterial('concrete_wall', {
      color: wallColor,
      repeatX: 2,
      repeatY: 2,
      roughness: 0.78,
      normalScale: 0.45,
    });

    // Main two-storey house volume
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Cantilevered upper floor balcony box + dark glass balustrade
    const upperBox = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 3.3, 1.4), wallMat);
    upperBox.position.set(-w * 0.14, 5.4, d / 2 + 0.6);
    upperBox.castShadow = true;
    group.add(upperBox);

    const glassRail = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.36, 1.0, 0.08),
      new THREE.MeshStandardMaterial({ color: '#1b3549', roughness: 0.15, metalness: 0.7, transparent: true, opacity: 0.8 })
    );
    glassRail.position.set(w * 0.3, 4.35, d / 2 + 1.0);
    group.add(glassRail);

    // Wide modern windows
    for (const wx of [-w * 0.25, w * 0.25]) {
      for (const wy of [1.8, 5.4]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.6, 0.1), M.winMatGen);
        win.position.set(wx, wy, d / 2 + 0.06);
        group.add(win);
      }
    }

    // Modern dark slate pitched roof
    this._addPitchedZincRoof(group, w, d, h, '#303940');

    // Perimeter low-front estate fence with dark iron security gate (leaving gap!)
    const wallH = 2.0;
    const gateW = 3.8;
    const sideW = Math.max(1, (w + 3 - gateW) / 2);
    for (const s of [-1, 1]) {
      const fWall = new THREE.Mesh(new THREE.BoxGeometry(sideW, wallH, 0.28), wallMat);
      fWall.position.set(s * (gateW / 2 + sideW / 2), wallH / 2, d / 2 + 2.2);
      fWall.castShadow = true;
      group.add(fWall);
    }
    const gate = new THREE.Mesh(new THREE.BoxGeometry(gateW, wallH + 0.15, 0.12), M.ironMat);
    gate.position.set(0, wallH / 2, d / 2 + 2.2);
    group.add(gate);

    this._addGeePeeTank(group, w / 2 + 0.9, 0, -d / 2 + 1.2, true);

    group.position.set(x, 0, z);
    this.buildingData.push({ x, z, w, d, h, district, kind: 'duplex' });
    return group;
  }

  /* ------------------------------------------------------------------------ */
  /* 4. Iconic NNPC Mega Filling Station (Ikeja/Mainland Corner)              */
  /* ------------------------------------------------------------------------ */

  _makeFillingStationBlock(cx, cz, blockSize, district) {
    const M = this._mats;
    const group = new THREE.Group();

    // Concrete forecourt pad
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(blockSize - 4.4, blockSize - 4.4),
      M.courtyardPaverMat
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.03;
    pad.receiveShadow = true;
    group.add(pad);

    // Glowing NNPC green-and-yellow canopy
    const canopyGroup = new THREE.Group();
    const canopyGreen = new THREE.MeshStandardMaterial({ color: '#006837', roughness: 0.4, metalness: 0.25 });
    const canopyYellow = new THREE.MeshStandardMaterial({
      color: '#FFD700',
      emissive: '#ffbf00',
      emissiveIntensity: 0,
      roughness: 0.35,
    });
    assets.registerNepaMaterial(canopyYellow, { maxIntensity: 0.85, generatorBacked: true });

    const roof = new THREE.Mesh(new THREE.BoxGeometry(18, 1.1, 11), canopyGreen);
    roof.position.y = 5.4;
    roof.castShadow = true;
    canopyGroup.add(roof);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.38, 11.2), canopyYellow);
    trim.position.y = 5.05;
    canopyGroup.add(trim);

    // NNPC fascia sign on front & back of canopy
    const nnpcTex = assets.createSignBoardTexture(
      'NNPC MEGA STATION',
      'PMS ₦980  •  AGO ₦1,150  •  24/7 FUEL',
      '#006837', '#FFFFFF', '#FFD700'
    );
    const nnpcSignMat = new THREE.MeshStandardMaterial({
      map: nnpcTex,
      emissiveMap: nnpcTex,
      emissive: '#ffffff',
      emissiveIntensity: 0,
      roughness: 0.35,
    });
    assets.registerNepaMaterial(nnpcSignMat, { maxIntensity: 0.8, generatorBacked: true });
    for (const zs of [-1, 1]) {
      const sign = new THREE.Mesh(new THREE.BoxGeometry(10, 1.0, 0.14), nnpcSignMat);
      sign.position.set(0, 5.45, zs * 5.56);
      sign.rotation.y = zs > 0 ? 0 : Math.PI;
      canopyGroup.add(sign);
    }

    // 4 steel support columns + fuel pump islands
    const colGeo = new THREE.BoxGeometry(0.55, 5.0, 0.55);
    const pumpBodyMat = new THREE.MeshStandardMaterial({ color: '#006837', roughness: 0.4, metalness: 0.3 });
    const pumpScreenMat = new THREE.MeshStandardMaterial({
      color: '#111111',
      emissive: '#4caf50',
      emissiveIntensity: 0.6,
    });

    for (const px of [-5.2, 5.2]) {
      for (const pz of [-2.4, 2.4]) {
        const col = new THREE.Mesh(colGeo, M.acWhiteMat);
        col.position.set(px, 2.5, pz);
        col.castShadow = true;
        canopyGroup.add(col);
      }
      // Concrete pump island + 2 fuel dispensers
      const island = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 6.2), M.concreteTrimMat);
      island.position.set(px, 0.11, 0);
      canopyGroup.add(island);

      for (const pz of [-1.1, 1.1]) {
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.65, 0.45), pumpBodyMat);
        pump.position.set(px, 1.02, pz);
        pump.castShadow = true;
        canopyGroup.add(pump);
        const screen = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.32, 0.3), pumpScreenMat);
        screen.position.set(px, 1.45, pz);
        canopyGroup.add(screen);
      }
    }
    canopyGroup.position.set(0, 0, 4.5);
    group.add(canopyGroup);

    // Station mini-mart / lube bay building at back of plot
    const martW = 16, martD = 7, martH = 4.2;
    const martWall = assets.createPBRMaterial('concrete_wall', {
      color: '#ece9e1',
      repeatX: 3,
      repeatY: 1,
      roughness: 0.85,
    });
    const mart = new THREE.Mesh(new THREE.BoxGeometry(martW, martH, martD), martWall);
    mart.position.set(0, martH / 2, -9.5);
    mart.castShadow = true;
    mart.receiveShadow = true;
    group.add(mart);

    const martTrim = new THREE.Mesh(new THREE.BoxGeometry(martW + 0.3, 0.55, martD + 0.3), canopyGreen);
    martTrim.position.set(0, martH + 0.2, -9.5);
    group.add(martTrim);

    const martGlass = new THREE.Mesh(new THREE.BoxGeometry(8, 2.6, 0.12), M.winMatGen);
    martGlass.position.set(0, 1.6, -9.5 + martD / 2 + 0.05);
    group.add(martGlass);

    // Tall price totem pylon on street corner
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.8, 9.5, 0.55), canopyGreen);
    pylon.position.set(-13.5, 4.75, 12.5);
    pylon.castShadow = true;
    group.add(pylon);
    const pylonSign = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.4, 0.62), canopyYellow);
    pylonSign.position.set(-13.5, 7.6, 12.5);
    group.add(pylonSign);

    group.position.set(cx, 0, cz);
    this.buildingData.push({
      x: cx, z: cz - 9.5, w: martW, d: martD, h: martH, district, kind: 'station',
    });
    return group;
  }

  /* ------------------------------------------------------------------------ */
  /* 5. Oshodi Motor Park & Community Borehole Hub                            */
  /* ------------------------------------------------------------------------ */

  _makeMotorParkBlock(cx, cz, blockSize, district) {
    const M = this._mats;
    const group = new THREE.Group();

    const parkAsphalt = assets.createPBRMaterial('asphalt', {
      color: '#5a5d62',
      repeatX: 6,
      repeatY: 6,
      roughness: 0.92,
      cacheKey: 'lagos_motor_park_asphalt',
    });
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(blockSize - 4.4, blockSize - 4.4),
      parkAsphalt
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.03;
    pad.receiveShadow = true;
    group.add(pad);

    // Overhead entrance gantry sign: OSHODI MOTOR PARK
    const gantryTex = assets.createSignBoardTexture(
      'OSHODI MOTOR PARK',
      'DANFO • KEKE • OKADA — CMS • LEKKI • IKEJA • MUSHIN',
      '#1B5E20', '#FFD700', '#FFFFFF'
    );
    const gantryMat = new THREE.MeshStandardMaterial({
      map: gantryTex,
      emissiveMap: gantryTex,
      emissive: '#ffffff',
      emissiveIntensity: 0,
      roughness: 0.4,
    });
    assets.registerNepaMaterial(gantryMat, { maxIntensity: 0.85, generatorBacked: true });

    for (const px of [-6.5, 6.5]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 5.2, 8), M.ironMat);
      post.position.set(px, 2.6, 14.5);
      post.castShadow = true;
      group.add(post);
    }
    const board = new THREE.Mesh(new THREE.BoxGeometry(13.6, 1.5, 0.24), gantryMat);
    board.position.set(0, 4.9, 14.5);
    group.add(board);

    // 2 covered passenger waiting shelters
    const zincMat = assets.createPBRMaterial('zinc_roof', {
      color: '#7D2B1F',
      repeatX: 4,
      repeatY: 2,
      roughness: 0.65,
      metalness: 0.35,
    });
    for (const sx of [-11, 11]) {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.16, 14), zincMat);
      roof.position.set(sx, 3.1, -2);
      roof.castShadow = true;
      group.add(roof);
      for (const pz of [-7.5, -2, 3.5]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.1, 8), M.ironMat);
        post.position.set(sx, 1.55, pz);
        group.add(post);
      }
    }

    // Community Borehole Water Station (two elevated GeePee tanks + tap wall + yellow 25L kegs!)
    const boreGroup = new THREE.Group();
    this._addGeePeeTank(boreGroup, -1.1, 0, 0, true);
    this._addGeePeeTank(boreGroup, 1.1, 0, 0, true);

    const tapWall = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.5, 0.45), M.concreteTrimMat);
    tapWall.position.set(0, 0.75, 1.35);
    tapWall.castShadow = true;
    boreGroup.add(tapWall);

    // 3 metallic brass/steel taps + concrete drain trough
    for (const tx of [-1.0, 0, 1.0]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.35, 6), M.ironMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(tx, 0.95, 1.7);
      boreGroup.add(pipe);
    }

    // Waiting yellow 25L Lagos water kegs queued at the borehole!
    const kegMat = new THREE.MeshStandardMaterial({ color: '#FBC02D', roughness: 0.42, metalness: 0.05 });
    const capMat = new THREE.MeshStandardMaterial({ color: '#D32F2F', roughness: 0.5 });
    for (const [kx, kz, kr] of [[-1.0, 2.2, 0.2], [-0.2, 2.4, -0.4], [0.85, 2.15, 0.5], [1.5, 2.5, 0.1]]) {
      const keg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.24), kegMat);
      body.position.y = 0.23;
      body.castShadow = true;
      keg.add(body);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 8), capMat);
      cap.position.set(0.06, 0.50, 0);
      keg.add(cap);
      keg.position.set(kx, 0, kz);
      keg.rotation.y = kr;
      boreGroup.add(keg);
    }

    const boreTex = assets.createSignBoardTexture(
      'COMMUNITY BOREHOLE',
      'FETCH WATER ₦50 / 25L KEG  •  MAI RUWA AVAILABLE',
      '#0277BD', '#FFFFFF', '#FFD700'
    );
    const boreSign = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.85, 0.12),
      new THREE.MeshStandardMaterial({ map: boreTex, roughness: 0.45 })
    );
    boreSign.position.set(0, 2.1, 1.38);
    boreGroup.add(boreSign);

    boreGroup.position.set(0, 0, -12.5);
    group.add(boreGroup);

    group.position.set(cx, 0, cz);
    this.buildingData.push({
      x: cx, z: cz - 12.5, w: 4.0, d: 3.0, h: 4.0, district, kind: 'borehole',
    });
    return group;
  }

  /* ------------------------------------------------------------------------ */
  /* Build Full Lagos City Grid                                               */
  /* ------------------------------------------------------------------------ */

  build(options = {}) {
    const {
      gridCols  = 8,
      gridRows  = 8,
      blockSize = 40,
      roadWidth = 10,
    } = options;

    this._cityConfig = { gridCols, gridRows, blockSize, roadWidth };
    this._initSharedMaterials();

    const rand = mulberry32(0x4A11A01);
    const step = blockSize + roadWidth;
    const offX = -(gridCols - 1) * step / 2;
    const offZ = -(gridRows - 1) * step / 2;

    let signCounter = 0;

    for (let r = 0; r < gridRows; r++) {
      for (let c = 0; c < gridCols; c++) {
        const cx = offX + c * step;
        const cz = offZ + r * step;
        const district = this._districtForCell(r, c, gridRows, gridCols);
        this.districts.push({ r, c, cx, cz, district });

        // Special Hero Functional Blocks!
        if (r === 2 && c === 4) {
          this._group.add(this._makeFillingStationBlock(cx, cz, blockSize, district));
          continue;
        }
        if (r === 4 && c === 3) {
          this._group.add(this._makeMotorParkBlock(cx, cz, blockSize, district));
          continue;
        }

        // Paved concrete/interlocking inner block courtyard pad
        const pad = new THREE.Mesh(
          new THREE.PlaneGeometry(blockSize - 4.4, blockSize - 4.4),
          this._mats.courtyardPaverMat
        );
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(cx, 0.024, cz);
        pad.receiveShadow = true;
        this._group.add(pad);

        // Victoria Island & Lekki (South waterfront rows)
        if (district === 'Victoria Island' || district === 'Lekki') {
          if (district === 'Victoria Island' || (r === gridRows - 1 && c % 2 === 0)) {
            // 1-2 Glass Skyscraper Towers per block
            const w = 13 + rand() * 5;
            const d = 13 + rand() * 5;
            const floors = 6 + Math.floor(rand() * 7); // 6..12 storeys
            this._group.add(this._makeGlassTower(cx - 4 + rand() * 8, cz - 2 + rand() * 4, w, d, floors, rand, district));
          } else {
            // 2 Lekki Modern Duplexes with paved compounds
            for (const dx of [-8.5, 8.5]) {
              const w = 10.5 + rand() * 2.2;
              const d = 11.0 + rand() * 2.5;
              this._group.add(this._makeLekkiDuplex(cx + dx, cz - 1.5 + rand() * 3, w, d, rand, district));
            }
          }
          continue;
        }

        // Mainland Blocks (Mushin / Oshodi / Ikeja / Yaba): 2x2 realistic Lagos buildings
        const subOffsets = [
          [-8.8, -8.8],
          [8.8, -8.8],
          [-8.8, 8.8],
          [8.8, 8.8],
        ];
        for (const [ox, oz] of subOffsets) {
          // Leave occasional open market/compound courtyard (~15% chance)
          if (rand() < 0.14) continue;
          const w = 10.5 + rand() * 3.8;
          const d = 10.0 + rand() * 3.6;
          const maxFloors = district === 'Ikeja' || district === 'Yaba' ? 5 : 3;
          const floors = 2 + Math.floor(rand() * (maxFloors - 1));
          const b = this._makeMainlandBuilding(
            cx + ox + (rand() - 0.5) * 1.4,
            cz + oz + (rand() - 0.5) * 1.4,
            w, d, floors, rand, signCounter, district
          );
          signCounter += 2;
          this._group.add(b);
        }
      }
    }

    return this._group;
  }

  dispose() {
    this.scene.remove(this._group);
  }
}
