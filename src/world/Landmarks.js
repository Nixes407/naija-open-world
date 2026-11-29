import * as THREE from 'three';
import assets from '../core/AssetManager.js';
import { LANDMARK_POSITIONS } from './LagosRegions.js';

/**
 * Landmarks.js
 * ---------------------------------------------------------------------------
 * Sculpted, PBR-textured Lagos architectural icons:
 *   1. NECOM House (Marina) — fluted concrete solar-fins + reflective glass
 *      curtain wall + spire with glowing red aviation beacon
 *   2. National Theatre (Iganmu) — sculpted LatheGeometry flared cap dome with
 *      24 radial structural ribs + colonnaded circular plaza
 *   3. Lekki-Ikoyi Link Bridge — sweeping curved concrete cable-stayed arch
 *      pylon, fanned steel suspension cables, asphalt deck & night bridge lamps
 *   4. Lagos Overhead Pedestrian Bridge (Oshodi/Mainland) — steel truss walkway
 *      spanning the central avenue with iconic green "LAGOS STATE" banner
 */
export default class Landmarks {
  constructor(scene) {
    this.scene  = scene;
    this._group = new THREE.Group();
    this._group.name = 'landmarks';
    scene.add(this._group);
  }

  /* ------------------------------------------------------------------------ */
  /* 1. NECOM House — 32-storey Lagos Marina icon                             */
  /* ------------------------------------------------------------------------ */

  _buildNECOMHouse(x, z) {
    const group = new THREE.Group();

    const concreteMat = assets.createPBRMaterial('concrete_wall', {
      color: '#d8d4ca',
      repeatX: 4,
      repeatY: 16,
      roughness: 0.78,
      metalness: 0.05,
      normalScale: 0.6,
      cacheKey: 'necom_concrete',
    });

    const towerTex = assets.getGlassTowerTextures();
    const glassMat = new THREE.MeshStandardMaterial({
      map: towerTex.map,
      emissiveMap: towerTex.emissiveMap,
      emissive: new THREE.Color('#ffe0a0'),
      emissiveIntensity: 0,
      roughness: 0.16,
      metalness: 0.68,
    });
    assets.registerNepaMaterial(glassMat, { maxIntensity: 1.15, generatorBacked: true });

    const steelMat = new THREE.MeshStandardMaterial({
      color: '#46505a',
      roughness: 0.4,
      metalness: 0.78,
    });

    // Multi-tiered podium base
    const pod = new THREE.Mesh(new THREE.BoxGeometry(28, 8, 28), concreteMat);
    pod.position.y = 4;
    pod.castShadow = true;
    pod.receiveShadow = true;
    group.add(pod);

    const podGlass = new THREE.Mesh(new THREE.BoxGeometry(28.2, 4.2, 28.2), glassMat);
    podGlass.position.y = 4.2;
    group.add(podGlass);

    // Core reflective glass shaft
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(17.2, 112, 17.2), glassMat);
    shaft.position.y = 64;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    group.add(shaft);

    // Signature vertical concrete brise-soleil fins around all 4 facades
    const finGeo = new THREE.BoxGeometry(0.95, 114, 1.4);
    for (let i = -3; i <= 3; i++) {
      const offset = i * 2.4;
      for (const s of [-1, 1]) {
        const fZ = new THREE.Mesh(finGeo, concreteMat);
        fZ.position.set(offset, 65, s * 9.0);
        group.add(fZ);

        const fX = new THREE.Mesh(new THREE.BoxGeometry(1.4, 114, 0.95), concreteMat);
        fX.position.set(s * 9.0, 65, offset);
        group.add(fX);
      }
    }

    // Horizontal mechanical floor bands
    for (let y = 24; y <= 116; y += 23) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(19.6, 1.6, 19.6), concreteMat);
      band.position.y = y;
      group.add(band);
    }

    // Crown observation ring + communications mast + red beacon
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 9.2, 7, 16), concreteMat);
    crown.position.y = 123.5;
    group.add(crown);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.9, 26, 10), steelMat);
    mast.position.y = 139;
    group.add(mast);

    const beaconMat = new THREE.MeshStandardMaterial({
      color: '#ff1744',
      emissive: '#ff1744',
      emissiveIntensity: 2.5,
    });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 10), beaconMat);
    beacon.position.y = 152.3;
    group.add(beacon);

    group.position.set(x, 0, z);
    group.name = 'NECOMHouse';
    return group;
  }

  /* ------------------------------------------------------------------------ */
  /* 2. National Arts Theatre (Iganmu) — Sculpted Lathe Dome + Radial Ribs    */
  /* ------------------------------------------------------------------------ */

  _buildNationalTheatre(x, z) {
    const group = new THREE.Group();

    const travertineMat = assets.createPBRMaterial('concrete_wall', {
      color: '#d9c6a3',
      repeatX: 12,
      repeatY: 4,
      roughness: 0.82,
      normalScale: 0.65,
      cacheKey: 'theatre_travertine',
    });

    const bronzeMat = new THREE.MeshStandardMaterial({
      color: '#7a5a33',
      roughness: 0.48,
      metalness: 0.55,
    });

    const glassMat = new THREE.MeshStandardMaterial({
      color: '#1b3447',
      emissive: '#ffd584',
      emissiveIntensity: 0,
      roughness: 0.2,
      metalness: 0.65,
    });
    assets.registerNepaMaterial(glassMat, { maxIntensity: 0.85, generatorBacked: true });

    // Stepped circular granite plinth & plaza
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(33, 35, 2.2, 40), travertineMat);
    plaza.position.y = 1.1;
    plaza.receiveShadow = true;
    group.add(plaza);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(28.5, 30, 5.5, 40), travertineMat);
    base.position.y = 4.8;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Sculpted iconic flared military-cap profile via LatheGeometry
    const profile = [
      new THREE.Vector2(17.5, 7.5),
      new THREE.Vector2(18.5, 14.0),
      new THREE.Vector2(21.0, 20.0),
      new THREE.Vector2(26.5, 27.5),
      new THREE.Vector2(31.0, 31.5), // flared brim
      new THREE.Vector2(29.5, 33.2),
      new THREE.Vector2(20.0, 35.8),
      new THREE.Vector2(10.0, 37.5),
      new THREE.Vector2(0.1,  38.2),
    ];
    const capGeo = new THREE.LatheGeometry(profile, 36);
    const cap = new THREE.Mesh(capGeo, travertineMat);
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);

    // Recessed glass gallery band around the lower drum
    const glassRing = new THREE.Mesh(new THREE.CylinderGeometry(18.9, 18.2, 6.0, 36), glassMat);
    glassRing.position.y = 11.2;
    group.add(glassRing);

    // 24 vertical structural fluted ribs around the flared crown
    const ribCount = 24;
    for (let i = 0; i < ribCount; i++) {
      const a = (i / ribCount) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.75, 25, 2.4), bronzeMat);
      rib.position.set(Math.sin(a) * 23.5, 20.5, Math.cos(a) * 23.5);
      rib.rotation.y = a;
      rib.rotation.x = -0.38;
      rib.castShadow = true;
      group.add(rib);
    }

    // Colonnade entrance pillars around base perimeter
    const pillarGeo = new THREE.CylinderGeometry(0.45, 0.52, 7.5, 10);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const pillar = new THREE.Mesh(pillarGeo, travertineMat);
      pillar.position.set(Math.sin(a) * 28.0, 6.0, Math.cos(a) * 28.0);
      pillar.castShadow = true;
      group.add(pillar);
    }

    group.position.set(x, 0, z);
    group.name = 'NationalTheatre';
    return group;
  }

  /* ------------------------------------------------------------------------ */
  /* 3. Lekki-Ikoyi Link Bridge — Iconic Curved Cable-Stayed Arch             */
  /* ------------------------------------------------------------------------ */

  _buildLekkiBridge(x, z) {
    const group = new THREE.Group();
    const deckLen = 220;
    const deckW = 14.5;

    const concreteMat = assets.createPBRMaterial('concrete_wall', {
      color: '#e6e3dc',
      repeatX: 12,
      repeatY: 2,
      roughness: 0.76,
      normalScale: 0.5,
      cacheKey: 'lekki_bridge_concrete',
    });

    const asphaltMat = assets.createPBRMaterial('asphalt', {
      color: '#5a5f66',
      repeatX: 22,
      repeatY: 2,
      roughness: 0.85,
      cacheKey: 'lekki_bridge_asphalt',
    });

    const cableMat = new THREE.MeshStandardMaterial({
      color: '#d2d8de',
      roughness: 0.35,
      metalness: 0.82,
    });

    const railMat = new THREE.MeshStandardMaterial({
      color: '#7a828a',
      roughness: 0.45,
      metalness: 0.72,
    });

    const bridgeGlowMat = new THREE.MeshStandardMaterial({
      color: '#fff6d6',
      emissive: '#ffcf66',
      emissiveIntensity: 0,
      roughness: 0.2,
    });
    assets.registerNepaMaterial(bridgeGlowMat, { maxIntensity: 2.2, generatorBacked: true });

    // Concrete box-girder deck + asphalt roadway
    const deck = new THREE.Mesh(new THREE.BoxGeometry(deckLen, 1.5, deckW), concreteMat);
    deck.position.y = 14;
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);

    const road = new THREE.Mesh(new THREE.PlaneGeometry(deckLen - 2, deckW - 2.2), asphaltMat);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 14.78;
    road.receiveShadow = true;
    group.add(road);

    // Side guardrails + median barrier
    for (const rz of [-deckW / 2 + 0.35, 0, deckW / 2 - 0.35]) {
      const barrier = new THREE.Mesh(
        new THREE.BoxGeometry(deckLen, rz === 0 ? 0.85 : 1.1, 0.4),
        rz === 0 ? concreteMat : railMat
      );
      barrier.position.set(0, 15.25, rz);
      group.add(barrier);
    }

    // Iconic Lekki-Ikoyi sweeping concrete arch pylon (rising to y = 66m at center)
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, -deckW / 2 - 3.5),
      new THREE.Vector3(0, 22, -deckW / 2 - 2.0),
      new THREE.Vector3(0, 46, -deckW * 0.28),
      new THREE.Vector3(0, 62, 0),
      new THREE.Vector3(0, 46, deckW * 0.28),
      new THREE.Vector3(0, 22, deckW / 2 + 2.0),
      new THREE.Vector3(0, 0, deckW / 2 + 3.5),
    ]);
    const archGeo = new THREE.TubeGeometry(archCurve, 44, 1.65, 12, false);
    const archMesh = new THREE.Mesh(archGeo, concreteMat);
    archMesh.castShadow = true;
    group.add(archMesh);

    // Upper central pylon mast rising above arch apex (signature Lekki-Ikoyi silhouette)
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.85, 22, 12), concreteMat);
    spire.position.set(0, 71, 0);
    spire.castShadow = true;
    group.add(spire);

    // Fanned steel stay-cables anchoring from the upper mast to both bridge sides
    const anchorTopY = 78;
    for (let i = 1; i <= 9; i++) {
      const spanX = i * 9.8;
      const topY = anchorTopY - (i - 1) * 2.2;
      for (const sideX of [-1, 1]) {
        const start = new THREE.Vector3(0, topY, 0);
        const end = new THREE.Vector3(sideX * spanX, 14.9, 0);
        const dir = new THREE.Vector3().subVectors(end, start);
        const len = dir.length();
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, len, 6), cableMat);
        cable.position.copy(start).addScaledVector(dir, 0.5);
        cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        group.add(cable);
      }
    }

    // Bridge concrete support piers descending into the lagoon
    for (const px of [-90, -45, 45, 90]) {
      for (const pz of [-4.2, 4.2]) {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 15, 12), concreteMat);
        pier.position.set(px, 6.8, pz);
        pier.castShadow = true;
        group.add(pier);
      }
    }

    // Glowing bridge deck lamps along both sides
    for (let lx = -96; lx <= 96; lx += 16) {
      for (const lz of [-deckW / 2 + 0.5, deckW / 2 - 0.5]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.2, 6), railMat);
        post.position.set(lx, 17.4, lz);
        group.add(post);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.22, 0.35), bridgeGlowMat);
        bulb.position.set(lx, 19.9, lz * 0.9);
        group.add(bulb);
      }
    }

    group.position.set(x, 0, z);
    group.rotation.y = Math.PI / 2;
    group.name = 'LekkiBridge';
    return group;
  }

  /* ------------------------------------------------------------------------ */
  /* 4. Lagos Steel Overhead Pedestrian Bridge (Oshodi/Ikorodu Rd icon!)      */
  /* ------------------------------------------------------------------------ */

  _buildPedestrianBridge(x, z) {
    const group = new THREE.Group();
    // Spans cleanly over the 14m wide central Lagos expressway!
    // Columns stand strictly ON the sidewalks at x = +-9.2m (clear of road!)
    const span = 19.6;
    const h = 5.8;

    const steelMat = new THREE.MeshStandardMaterial({
      color: '#2c3e50',
      roughness: 0.45,
      metalness: 0.72,
    });
    const deckMat = assets.createPBRMaterial('concrete_wall', {
      color: '#9b958a',
      repeatX: 4,
      repeatY: 1,
      roughness: 0.9,
      cacheKey: 'ped_bridge_deck',
    });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 0.45, 2.8), deckMat);
    deck.position.y = h;
    deck.castShadow = true;
    group.add(deck);

    for (const rz of [-1.35, 1.35]) {
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(span, 0.14, 0.14), steelMat);
      topBar.position.set(0, h + 1.35, rz);
      group.add(topBar);
      for (let tx = -span / 2; tx <= span / 2; tx += 1.8) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.35, 0.1), steelMat);
        strut.position.set(tx, h + 0.7, rz);
        group.add(strut);
      }
    }

    // Columns safely outside the 14m road (at x = +-9.2m)
    for (const sx of [-9.2, 9.2]) {
      for (const sz of [-1.1, 1.1]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, h, 8), steelMat);
        col.position.set(sx, h / 2, sz);
        group.add(col);
      }
    }

    const bannerTex = assets.createSignBoardTexture(
      'LAGOS STATE — EKO O NI BAJE',
      'USE THE PEDESTRIAN BRIDGE  •  DRIVE SAFELY  •  LASTMA',
      '#006837', '#FFFFFF', '#FFD700'
    );
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      emissiveMap: bannerTex,
      emissive: '#ffffff',
      emissiveIntensity: 0,
      roughness: 0.45,
    });
    assets.registerNepaMaterial(bannerMat, { maxIntensity: 0.75, generatorBacked: false });
    for (const bz of [-1.46, 1.46]) {
      const sign = new THREE.Mesh(new THREE.BoxGeometry(12.5, 1.35, 0.1), bannerMat);
      sign.position.set(0, h + 0.7, bz);
      sign.rotation.y = bz > 0 ? 0 : Math.PI;
      group.add(sign);
    }

    group.position.set(x, 0, z);
    group.name = 'PedestrianBridge';
    return group;
  }

  /* ------------------------------------------------------------------------ */
  /* 5. Civic Towers / Ozumba Mbadiwe Waterfront Spire (Victoria Island!)     */
  /*    Signature dark-emerald glass tower topped with stepped white spire    */
  /*    overlooking the Lagos Lagoon (authentic VI waterfront silhouette!)    */
  /* ------------------------------------------------------------------------ */

  _buildCivicWaterfrontTower(x, z) {
    const group = new THREE.Group();
    const towerTex = assets.getGlassTowerTextures();
    const emeraldGlass = new THREE.MeshStandardMaterial({
      map: towerTex.map,
      emissiveMap: towerTex.emissiveMap,
      color: '#2c7a6b',
      emissive: '#ffdca0',
      emissiveIntensity: 0,
      roughness: 0.14,
      metalness: 0.78,
      envMapIntensity: 1.5,
    });
    assets.registerNepaMaterial(emeraldGlass, { maxIntensity: 0.95, generatorBacked: true });

    const whiteClad = assets.createPBRMaterial('concrete_wall', {
      color: '#f2f4f7', repeatX: 3, repeatY: 6, roughness: 0.45, normalScale: 0.25, cacheKey: 'civic_white_clad',
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#d8e0e6', roughness: 0.4, metalness: 0.35 });

    // Waterfront podium terrace + concrete base pier
    const podium = new THREE.Mesh(new THREE.BoxGeometry(30, 8.5, 24), whiteClad);
    podium.position.y = 4.25;
    podium.castShadow = true;
    podium.receiveShadow = true;
    group.add(podium);
    const podGlass = new THREE.Mesh(new THREE.BoxGeometry(30.3, 4.4, 24.3), emeraldGlass);
    podGlass.position.y = 4.6;
    group.add(podGlass);

    // Deep emerald-green architectural glass curtain shaft + horizontal spandrel floor bands!
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(22, 54, 18), emeraldGlass);
    shaft.position.y = 35.5;
    shaft.castShadow = true;
    group.add(shaft);
    for (let fy = 15; fy <= 59; fy += 5.5) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(22.5, 0.45, 18.5), trimMat);
      band.position.y = fy;
      group.add(band);
    }

    // Signature stepped white architectural crown + tapered spire (iconic Ozumba Mbadiwe landmark!)
    const crown1 = new THREE.Mesh(new THREE.BoxGeometry(15, 5.5, 13), whiteClad);
    crown1.position.y = 65.2;
    group.add(crown1);
    const crown2 = new THREE.Mesh(new THREE.BoxGeometry(9.5, 5.0, 8.5), whiteClad);
    crown2.position.y = 70.5;
    group.add(crown2);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.4, 24, 4), whiteClad);
    spire.rotation.y = Math.PI / 4;
    spire.position.y = 85.0;
    group.add(spire);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 10, 6), whiteClad);
    mast.position.y = 101.5;
    group.add(mast);

    // Ground-floor double glass lobby entrance doors on Civic Towers podium!
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.6, 0.35), trimMat);
    doorFrame.position.set(0, 1.8, -12.1);
    group.add(doorFrame);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 0.42), emeraldGlass);
    doorGlass.position.set(0, 1.65, -12.14);
    group.add(doorGlass);

    group.position.set(x, 0, z);
    group.name = 'CivicWaterfrontTower';
    return group;
  }

  /* ------------------------------------------------------------------------ */
  /* 7. Cathedral Church of Christ & Marina Banking Skyline (Lagos Island!)   */
  /*    Iconic white Gothic-revival Cathedral + UBA/Marina dark glass tower   */
  /*    with signature red circular rooftop bank logo!                        */
  /* ------------------------------------------------------------------------ */

  _buildMarinaCathedralComplex(x, z) {
    const group = new THREE.Group();
    const whiteGothic = assets.createPBRMaterial('concrete_wall', {
      color: '#f4f6f8', repeatX: 4, repeatY: 3, roughness: 0.58, normalScale: 0.35, cacheKey: 'marina_cathedral_white',
    });
    const darkRoof = new THREE.MeshStandardMaterial({ color: '#27313d', roughness: 0.65 });
    const glassArch = new THREE.MeshStandardMaterial({ color: '#1b354b', roughness: 0.2, metalness: 0.7 });
    const woodDoor = new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.72 });
    const redLogoMat = new THREE.MeshStandardMaterial({
      color: '#d32f2f', emissive: '#ef4444', emissiveIntensity: 0.55, roughness: 0.3,
    });
    const towerTex = assets.getGlassTowerTextures();
    const bankGlass = new THREE.MeshStandardMaterial({
      map: towerTex.map, emissiveMap: towerTex.emissiveMap, emissive: '#ffe0a0', emissiveIntensity: 0,
      roughness: 0.15, metalness: 0.75,
    });
    assets.registerNepaMaterial(bankGlass, { maxIntensity: 1.0, generatorBacked: true });

    // A. Cathedral Nave + Steep Gothic Roof + Pointed Side Buttress Gables
    const nave = new THREE.Mesh(new THREE.BoxGeometry(22, 13, 13), whiteGothic);
    nave.position.set(-10, 6.5, 4);
    nave.castShadow = true;
    group.add(nave);

    const roofShape = new THREE.Shape();
    roofShape.moveTo(-6.8, 0);
    roofShape.lineTo(0, 6.5);
    roofShape.lineTo(6.8, 0);
    roofShape.closePath();
    const naveRoofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 22.4, bevelEnabled: false });
    naveRoofGeo.rotateY(Math.PI / 2);
    naveRoofGeo.translate(-21.2, 13, 4);
    group.add(new THREE.Mesh(naveRoofGeo, darkRoof));

    // Signature Gothic Clock / Bell Tower with 4 Corner Pinnacles!
    const bellTower = new THREE.Mesh(new THREE.BoxGeometry(7.2, 26, 7.2), whiteGothic);
    bellTower.position.set(-22.5, 13, 4);
    bellTower.castShadow = true;
    group.add(bellTower);
    for (const px of [-3.1, 3.1]) {
      for (const pz of [-3.1, 3.1]) {
        const pin = new THREE.Mesh(new THREE.ConeGeometry(0.65, 4.2, 4), whiteGothic);
        pin.position.set(-22.5 + px, 28.0, 4 + pz);
        group.add(pin);
      }
    }
    // Arched stained windows & grand Gothic oak entrance doors
    for (let wi = -1; wi <= 1; wi++) {
      const aw = new THREE.Mesh(new THREE.BoxGeometry(2.4, 5.2, 13.4), glassArch);
      aw.position.set(-10 + wi * 5.6, 6.2, 4);
      group.add(aw);
    }
    const cathDoor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.2, 0.35), woodDoor);
    cathDoor.position.set(-22.5, 2.1, 7.65);
    group.add(cathDoor);

    // B. Adjacent Marina Banking High-Rise (UBA / First Bank style with Red Circular Rooftop Logo!)
    const bankTower = new THREE.Mesh(new THREE.BoxGeometry(22, 42, 16), bankGlass);
    bankTower.position.set(16, 21, -8);
    bankTower.castShadow = true;
    group.add(bankTower);
    for (const sx of [-11.2, 11.2]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(2.6, 43, 16.4), whiteGothic);
      col.position.set(16 + sx, 21.5, -8);
      group.add(col);
    }
    // Iconic red circular rooftop bank logo disc on steel pedestal!
    const logoPole = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 4.0, 8), whiteGothic);
    logoPole.position.set(16, 44, -8);
    group.add(logoPole);
    const logoDisc = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.7, 18), redLogoMat);
    logoDisc.rotation.x = Math.PI / 2;
    logoDisc.position.set(16, 47.6, -8);
    group.add(logoDisc);

    // Ground-floor double glass entrance doors on Marina Bank Tower
    const bDoor = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.2, 0.35), glassArch);
    bDoor.position.set(16, 1.6, 0.15);
    group.add(bDoor);

    group.position.set(x, 0, z);
    group.name = 'MarinaCathedralComplex';
    return group;
  }

  /* ------------------------------------------------------------------------ */
  /* 6. Ikoyi / VI Twin Lagoon High-Rises & Terracotta Waterfront Complex     */
  /* ------------------------------------------------------------------------ */

  _buildIkoyiWaterfrontSkyline(x, z) {
    const group = new THREE.Group();
    const towerTex = assets.getGlassTowerTextures();
    const glassMat = new THREE.MeshStandardMaterial({
      map: towerTex.map,
      emissiveMap: towerTex.emissiveMap,
      emissive: '#ffe2aa',
      emissiveIntensity: 0,
      roughness: 0.14,
      metalness: 0.78,
    });
    assets.registerNepaMaterial(glassMat, { maxIntensity: 1.0, generatorBacked: true });

    const creamMat = assets.createPBRMaterial('concrete_wall', {
      color: '#ebe4d8', repeatX: 3, repeatY: 8, roughness: 0.65, normalScale: 0.35, cacheKey: 'ikoyi_cream_clad',
    });
    const brickMat = assets.createPBRMaterial('concrete_wall', {
      color: '#7d2f2b', repeatX: 3, repeatY: 3, roughness: 0.72, normalScale: 0.45, cacheKey: 'ikoyi_terracotta_wall',
    });

    // Twin sleek Ikoyi residential high-rises overlooking the Lagoon!
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(15, 72, 15), glassMat);
    t1.position.set(-16, 36, -6);
    t1.castShadow = true;
    group.add(t1);

    const t2 = new THREE.Mesh(new THREE.BoxGeometry(16, 80, 14), creamMat);
    t2.position.set(6, 40, -10);
    t2.castShadow = true;
    group.add(t2);
    const t2Glass = new THREE.Mesh(new THREE.BoxGeometry(16.3, 76, 10), glassMat);
    t2Glass.position.set(6, 39, -10);
    group.add(t2Glass);

    // Flagship terracotta-red & cream waterfront complex in front
    const front = new THREE.Mesh(new THREE.BoxGeometry(28, 22, 18), brickMat);
    front.position.set(-4, 11, 18);
    front.castShadow = true;
    group.add(front);
    for (const wx of [-12, 0, 12]) {
      const bay = new THREE.Mesh(new THREE.BoxGeometry(4.6, 23, 18.6), creamMat);
      bay.position.set(-4 + wx, 11.5, 18);
      group.add(bay);
    }

    group.position.set(x, 0, z);
    group.name = 'IkoyiWaterfrontSkyline';
    return group;
  }

  build(options = {}) {
    const { cityOffsetX = 0, cityOffsetZ = 0 } = options;

    // All landmarks are placed >= 35m CLEAR of every road & city block!
    const { necomHouse, nationalTheatre, lekkiBridge, pedestrianBridge } = LANDMARK_POSITIONS;
    this._group.add(this._buildNECOMHouse(cityOffsetX + necomHouse.x, cityOffsetZ + necomHouse.z));
    this._group.add(this._buildNationalTheatre(cityOffsetX + nationalTheatre.x, cityOffsetZ + nationalTheatre.z));
    this._group.add(this._buildLekkiBridge(cityOffsetX + lekkiBridge.x, cityOffsetZ + lekkiBridge.z));
    this._group.add(this._buildPedestrianBridge(cityOffsetX + pedestrianBridge.x, cityOffsetZ + pedestrianBridge.z));
    // Authentic Lagos Lagoon Waterfront Landmarks sitting cleanly ON the Victoria Island / Ikoyi / Marina shoreline!
    this._group.add(this._buildCivicWaterfrontTower(cityOffsetX - 165, cityOffsetZ + 414));
    this._group.add(this._buildIkoyiWaterfrontSkyline(cityOffsetX + 185, cityOffsetZ + 414));
    this._group.add(this._buildMarinaCathedralComplex(cityOffsetX - 335, cityOffsetZ + 414));

    assets.batchStaticGroup(this._group, { quadrants: false });
    return this._group;
  }

  dispose() {
    this.scene.remove(this._group);
  }
}
