import * as THREE from 'three';
import assets from '../../core/AssetManager.js';
import {
  batchStaticMeshes26,
  bakeSingleMesh26,
  remapAtlasUVs,
  prepareMobileLambertTwins,
} from '../systems/VertexBatcher26.js';

/**
 * NigerianVehicleSystem26.js (Phase 2.6 — Instanced Wheels/Shadows + Zero-GC Smart Traffic)
 * ---------------------------------------------------------------------------
 * Preserves ALL 22 Lagos vehicles across all 8 sculpted beveled silhouettes
 * (Danfo, Keke Napep, Okada + rider, LAMATA BRT, Sedan, SUV, Truck, Lagos RRS
 * Patrol Pickup) AND all traffic AI (following distance, Yaba traffic light
 * braking, Yaba turn loop, live brake lights & strobes) while slashing vehicle
 * draw calls by ~70% on Android:
 *
 *  1. 4 `THREE.InstancedMesh` Wheel Pools (`std`, `large`, `small`, `moto`):
 *     ALL 80 spinning spoked wheels across the entire city render in 4 draw
 *     calls total (instead of 32–80 separate wheel draws!).
 *  2. 1 `THREE.InstancedMesh` Contact Shadow Pool for all vehicles on LOW.
 *  3. 1 Shared Vehicle Plate & Route-Board Texture Atlas (4 textures -> 1!).
 *  4. Paired single-mesh brake lights per vehicle (2 draws -> 1!).
 *  5. Zero `MeshPhysicalMaterial` on LOW (uses crisp standard glazing twin!)
 *     + pre-allocated scratch Matrix4/Vector3/Quaternion -> ZERO GC spikes!
 */

function makeExtrudedProfile(points2D, width, bevelSize = 0.08, bevelSegments = 2) {
  const shape = new THREE.Shape();
  points2D.forEach(([z, y], idx) => {
    if (idx === 0) shape.moveTo(z, y);
    else shape.lineTo(z, y);
  });
  shape.closePath();

  const innerDepth = Math.max(0.05, width - bevelSize * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize: bevelSize * 0.85,
    bevelSegments,
    curveSegments: 6,
  });
  geo.translate(0, 0, -innerDepth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function makeContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(48, 48, 10, 48, 48, 45);
  g.addColorStop(0.0, 'rgba(8, 10, 14, 0.72)');
  g.addColorStop(0.65, 'rgba(8, 10, 14, 0.42)');
  g.addColorStop(1.0, 'rgba(8, 10, 14, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 96, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeVehicleDecalAtlasTexture() {
  // 4 stacked strips in 512x512 (each 512x128):
  // 0: Commercial Plate (KJA-482XY)
  // 1: Private Plate (LND-904AB)
  // 2: Danfo Route (YABA · OJUELEGBA · OSHODI)
  // 3: BRT Route (LAMATA BRT · OSHODI — CMS)
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  const drawPlate = (oy, code, fg) => {
    ctx.fillStyle = '#f5f5f2';
    ctx.fillRect(0, oy, 512, 128);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, oy + 6, 500, 116);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(10, oy + 10, 492, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LAGOS · CENTRE OF EXCELLENCE', 256, oy + 32);
    ctx.fillStyle = fg;
    ctx.font = '900 54px Inter, Arial, sans-serif';
    ctx.fillText(code, 256, oy + 102);
  };
  drawPlate(0, 'KJA-482XY', '#b91c1c');
  drawPlate(128, 'LND-904AB', '#1e3a8a');

  // Row 2: Danfo Route
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 256, 512, 128);
  ctx.fillStyle = '#facc15';
  ctx.font = '900 32px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('YABA · OJUELEGBA · OSHODI', 256, 332);

  // Row 3: BRT Route
  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(0, 384, 512, 128);
  ctx.fillStyle = '#fde047';
  ctx.font = '900 32px Inter, Arial, sans-serif';
  ctx.fillText('LAMATA BRT · OSHODI — CMS', 256, 460);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeDecalBoxGeo(w, h, d, rowIdx) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const pad = 0.008;
  const v1 = 1.0 - (rowIdx * 128) / 512 - pad;
  const v0 = 1.0 - ((rowIdx + 1) * 128) / 512 + pad;
  return remapAtlasUVs(geo, pad, v0, 1.0 - pad, v1);
}

function buildBakedWheelGeometry(radius = 0.36, width = 0.22, spokes = 5) {
  const g = new THREE.Group();
  const add = (geo, hex) => g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: hex })));

  const tyre = new THREE.CylinderGeometry(radius, radius, width, 14);
  tyre.rotateZ(Math.PI / 2);
  add(tyre, '#191b1f');

  const side = new THREE.CylinderGeometry(radius * 0.74, radius * 0.74, width + 0.015, 12);
  side.rotateZ(Math.PI / 2);
  add(side, '#272b30');

  const rim = new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.022, 10);
  rim.rotateZ(Math.PI / 2);
  add(rim, '#c1c9d2');

  for (let s = 0; s < spokes; s++) {
    const ang = (s / spokes) * Math.PI * 2;
    const sp = new THREE.BoxGeometry(width + 0.032, radius * 0.54, radius * 0.125);
    sp.rotateX(ang);
    sp.translate(0, Math.sin(ang) * radius * 0.22, Math.cos(ang) * radius * 0.22);
    add(sp, '#d8dfe8');
  }

  const hub = new THREE.CylinderGeometry(radius * 0.16, radius * 0.16, width + 0.038, 7);
  hub.rotateZ(Math.PI / 2);
  add(hub, '#eef2f6');

  const bakedMesh = bakeSingleMesh26(g);
  g.traverse((c) => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
  return bakedMesh.geometry;
}

function makePairedLampGeo(w, h, d, halfSpreadX) {
  // Merges Left + Right brake lamps into 1 single BufferGeometry (1 draw call instead of 2!)
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const left = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  left.position.x = -halfSpreadX;
  const right = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  right.position.x = halfSpreadX;
  g.add(left, right);
  const baked = bakeSingleMesh26(g, m);
  g.traverse((c) => { if (c.isMesh) c.geometry.dispose(); });
  m.dispose();
  return baked.geometry;
}

export default class NigerianVehicleSystem26 {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'phase26_nigerian_vehicles';
    scene.add(this.group);

    this.vehicles = [];
    this.heroShowcase = {};
    this._ownedDisposables = [];
    this._activeCount = 0;
    this._strobeClock = 0;
    this._preset = null;

    // Zero-allocation pre-allocated scratch math objects!
    this._frustum = new THREE.Frustum();
    this._projMatrix = new THREE.Matrix4();
    this._tmpVec = new THREE.Vector3();
    this._tmpPos = new THREE.Vector3();
    this._tmpScale = new THREE.Vector3(1, 1, 1);
    this._tmpQuat = new THREE.Quaternion();
    this._tmpQuatSpin = new THREE.Quaternion();
    this._tmpMat = new THREE.Matrix4();
    this._xAxis = new THREE.Vector3(1, 0, 0);
    this._yAxis = new THREE.Vector3(0, 1, 0);
    this._flatQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    this._zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  }

  async build() {
    this._initSharedAssets();

    const fleetSpecs = [
      // EASTBOUND LANES
      { type: 'danfo', lane: 'east_slow', x: -16, z: 5.3, speed: 6.4, heroKey: 'danfo' },
      { type: 'keke', lane: 'east_slow', x: -3, z: 5.5, speed: 5.2, heroKey: 'keke' },
      { type: 'okada', lane: 'east_fast', x: 5, z: 2.6, speed: 8.6, heroKey: 'okada' },
      { type: 'brt', lane: 'east_fast', x: 24, z: 2.8, speed: 7.1, heroKey: 'brt' },
      { type: 'sedan', lane: 'east_fast', x: -46, z: 2.5, speed: 8.8 },
      { type: 'suv', lane: 'east_slow', x: 48, z: 5.2, speed: 7.4 },
      { type: 'truck', lane: 'east_slow', x: -66, z: 5.4, speed: 5.6 },

      // WESTBOUND LANES
      { type: 'danfo', lane: 'west_slow', x: 14, z: -5.3, speed: 6.2 },
      { type: 'keke', lane: 'west_slow', x: 40, z: -5.5, speed: 5.0 },
      { type: 'security', lane: 'west_fast', x: -4, z: -2.6, speed: 8.4, heroKey: 'security' },
      { type: 'suv', lane: 'west_fast', x: 34, z: -2.6, speed: 8.1, heroKey: 'suv' },
      { type: 'sedan', lane: 'west_fast', x: -40, z: -2.6, speed: 8.5 },
      { type: 'okada', lane: 'west_slow', x: -15, z: -5.3, speed: 7.9 },
      { type: 'brt', lane: 'west_slow', x: 64, z: -5.2, speed: 6.9 },

      // YABA CROSSROAD LANES
      { type: 'keke', lane: 'north', x: -17.8, z: 26, speed: 5.4 },
      { type: 'sedan', lane: 'south', x: -22.2, z: -28, speed: 7.2 },
      { type: 'okada', lane: 'north', x: -17.8, z: -38, speed: 7.8 },
      { type: 'danfo', lane: 'south', x: -22.2, z: 34, speed: 6.2 },

      // OJUELEGBA FLYOVER UPPER DECK
      { type: 'danfo', lane: 'bridge_nb', x: 2.3, z: 10, y: 6.34, speed: 8.8 },
      { type: 'suv', lane: 'bridge_sb', x: -2.3, z: -10, y: 6.34, speed: 9.4 },
      { type: 'truck', lane: 'bridge_nb', x: 2.3, z: -26, y: 6.34, speed: 7.5 },

      // SMOOTH TURNING LANE
      { type: 'sedan', lane: 'turn_loop', x: -17.8, z: 16, speed: 5.8 },
    ];

    // Count wheel instances per pool first so InstancedMesh sizes are exact!
    const wheelBuckets = { std: [], large: [], small: [], moto: [] };

    fleetSpecs.forEach((spec, idx) => {
      const built = this._createVehicleInstance(spec.type, idx);
      const yBase = spec.y || 0;
      built.root.position.set(spec.x, yBase, spec.z);

      let dir = 0;
      if (spec.lane.startsWith('east')) dir = Math.PI / 2;
      else if (spec.lane.startsWith('west')) dir = -Math.PI / 2;
      else if (spec.lane === 'north' || spec.lane === 'bridge_nb') dir = Math.PI;
      else if (spec.lane === 'south' || spec.lane === 'bridge_sb') dir = 0;
      built.root.rotation.y = dir;

      this.group.add(built.root);
      const record = {
        ...spec,
        idx,
        yBase,
        wheelSpin: 0,
        currentSpeed: spec.speed,
        targetSpeed: spec.speed,
        braking: false,
        turnProgress: 0,
        turnState: 'approach_n',
        visible: true,
        enabled: true,
        ...built,
      };
      this.vehicles.push(record);
      if (spec.heroKey) this.heroShowcase[spec.heroKey] = record;

      for (const wp of built.wheelSpecs) {
        const instIdx = wheelBuckets[wp.pool].length;
        wp.instIdx = instIdx;
        wheelBuckets[wp.pool].push({ vehicle: record, spec: wp });
      }
    });

    // Create 4 InstancedMesh Wheel Pools (ALL ~80 wheels -> 4 draw calls total!)
    this._wheelPools = {};
    const geoMap = {
      std: this._wheelGeoStandard,
      large: this._wheelGeoLarge,
      small: this._wheelGeoSmall,
      moto: this._wheelGeoMoto,
    };
    for (const [poolKey, entries] of Object.entries(wheelBuckets)) {
      const im = new THREE.InstancedMesh(geoMap[poolKey], this._wheelMat, Math.max(1, entries.length));
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false; // Pool spans road corridor
      im.castShadow = false;
      im.name = `phase26_wheels_${poolKey}`;
      this.group.add(im);
      this._wheelPools[poolKey] = { mesh: im, entries };
    }

    // Create 1 InstancedMesh Contact Shadow Pool for ALL 22 vehicles (1 draw call total on LOW!)
    this._contactPool = new THREE.InstancedMesh(this._contactGeo, this._contactMat, this.vehicles.length);
    this._contactPool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._contactPool.frustumCulled = false;
    this._contactPool.visible = false;
    this._contactPool.name = 'phase26_vehicle_contact_shadows';
    this.group.add(this._contactPool);

    prepareMobileLambertTwins(this.group, this._ownedDisposables);
    this._activeCount = this.vehicles.length;
  }

  _initSharedAssets() {
    this._wheelGeoStandard = buildBakedWheelGeometry(0.36, 0.22, 5);
    this._wheelGeoLarge = buildBakedWheelGeometry(0.45, 0.27, 6);
    this._wheelGeoSmall = buildBakedWheelGeometry(0.24, 0.15, 4);
    this._wheelGeoMoto = buildBakedWheelGeometry(0.33, 0.11, 6);

    this._wheelMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.56,
      metalness: 0.28,
      name: 'wheels_vc26',
    });

    // TWO glazing materials: fast standard/lambert for LOW (zero MeshPhysicalMaterial!) & clearcoat for MED/HIGH
    this._glassMatLow = new THREE.MeshLambertMaterial({
      color: '#1b3144',
      transparent: true,
      opacity: 0.86,
      name: 'glass_low26',
    });
    this._glassMatHigh = new THREE.MeshPhysicalMaterial({
      color: '#112130',
      roughness: 0.08,
      metalness: 0.48,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.84,
      name: 'glass_pbr26',
    });
    this._glassMeshes = [];

    this._headlightMat = new THREE.MeshBasicMaterial({ color: '#fff8db' });
    this._taillightIdleMat = new THREE.MeshBasicMaterial({ color: '#b91c1c' });
    this._taillightBrakeMat = new THREE.MeshBasicMaterial({ color: '#ff2b2b' });
    this._indicatorMat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });
    this._strobeRedMat = new THREE.MeshBasicMaterial({ color: '#ff2222' });
    this._strobeBlueMat = new THREE.MeshBasicMaterial({ color: '#1d4ed8' });

    this._contactTex = makeContactShadowTexture();
    this._contactGeo = new THREE.PlaneGeometry(1, 1);
    this._contactMat = new THREE.MeshBasicMaterial({
      map: this._contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.80,
    });

    this._decalAtlasTex = makeVehicleDecalAtlasTexture();
    this._decalAtlasMat = new THREE.MeshStandardMaterial({ map: this._decalAtlasTex, roughness: 0.46, name: 'veh_decal_atlas26' });

    this._ownedDisposables.push(
      this._wheelGeoStandard, this._wheelGeoLarge, this._wheelGeoSmall, this._wheelGeoMoto,
      this._wheelMat, this._glassMatLow, this._glassMatHigh,
      this._headlightMat, this._taillightIdleMat, this._taillightBrakeMat,
      this._indicatorMat, this._strobeRedMat, this._strobeBlueMat,
      this._contactTex, this._contactGeo, this._contactMat,
      this._decalAtlasTex, this._decalAtlasMat
    );
  }

  _makePaint(hex, roughness = 0.28, metalness = 0.32) {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
    this._ownedDisposables.push(m);
    return m;
  }

  _createVehicleInstance(type, idx) {
    const root = new THREE.Group();
    root.name = `phase26_veh_${type}_${idx}`;
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const wheelSpecs = [];
    let brakeMesh = null;
    let halfLen = 2.25;
    let shadowW = 2.4;
    let shadowL = 4.8;

    const addWheelSpec = (x, y, z, pool = 'std') => wheelSpecs.push({ x, y, z, pool, instIdx: 0 });
    const addPart = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = cast;
      m.receiveShadow = true;
      bodyGroup.add(m);
      return m;
    };
    const addGlass = (geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      const m = addPart(geo, this._glassMatHigh, x, y, z, rx, ry, rz, false);
      m.userData.keepPBR = true;
      return m;
    };
    const addWheelWell = (ax, az, r = 0.41, w = 0.26) => {
      const well = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 10), wheelWellMat);
      well.rotation.z = Math.PI / 2;
      well.position.set(ax, r - 0.04, az);
      bodyGroup.add(well);
    };

    const trimDark = this._makePaint('#1a1d22', 0.72, 0.24);
    const wheelWellMat = this._makePaint('#0e1013', 0.95, 0.05);
    const chrome = this._makePaint('#dce2eb', 0.18, 0.88);
    const seatDark = this._makePaint('#2c2420', 0.88, 0.04);

    if (type === 'danfo') {
      halfLen = 2.48; shadowW = 2.35; shadowL = 5.2;
      const yellow = this._makePaint('#f1bc0e', 0.28, 0.22);
      const stripe = this._makePaint('#15171b', 0.62, 0.10);

      addPart(makeExtrudedProfile([
        [-2.32, 0.36], [2.34, 0.36], [2.38, 0.56], [2.36, 1.15],
        [2.18, 1.32], [1.84, 1.98], [1.62, 2.14], [-2.06, 2.14],
        [-2.26, 2.02], [-2.35, 1.24], [-2.35, 0.52],
      ], 1.92, 0.08, 2), yellow);

      for (const [ax, az] of [[-0.84, 1.46], [0.84, 1.46], [-0.84, -1.40], [0.84, -1.40]]) addWheelWell(ax, az);
      for (const sy of [0.90, 1.07]) {
        addPart(new THREE.BoxGeometry(1.98, 0.072, 4.62), stripe, 0, sy, 0, 0, 0, 0, false);
        addPart(new THREE.BoxGeometry(1.76, 0.072, 4.88), stripe, 0, sy, 0, 0, 0, 0, false);
      }

      addGlass(new THREE.BoxGeometry(1.72, 0.66, 0.06), 0, 1.66, 2.09, -0.44);
      addGlass(new THREE.BoxGeometry(1.68, 0.58, 0.06), 0, 1.66, -2.38, 0.14);
      for (const sx of [-0.97, 0.97]) {
        for (const wz of [-1.42, -0.18, 1.02]) addGlass(new THREE.BoxGeometry(0.05, 0.56, 1.06), sx, 1.64, wz);
      }

      addPart(new THREE.BoxGeometry(2.02, 0.20, 0.24), trimDark, 0, 0.42, 2.44, 0, 0, 0, false);
      addPart(new THREE.BoxGeometry(2.02, 0.20, 0.22), trimDark, 0, 0.42, -2.42, 0, 0, 0, false);
      addPart(new THREE.BoxGeometry(1.56, 0.24, 0.08), trimDark, 0, 0.76, 2.45, 0, 0, 0, false);
      addPart(new THREE.BoxGeometry(1.58, 0.12, 2.55), trimDark, 0, 2.25, -0.25, 0, 0, 0, false);
      addPart(makeDecalBoxGeo(1.48, 0.22, 0.06, 2), this._decalAtlasMat, 0, 2.04, 1.90, -0.15, 0, 0, false);
      addPart(makeDecalBoxGeo(0.48, 0.17, 0.04, 0), this._decalAtlasMat, 0, 0.56, 2.48, 0, 0, 0, false);
      addPart(makeDecalBoxGeo(0.48, 0.17, 0.04, 0), this._decalAtlasMat, 0, 0.58, -2.47, 0, Math.PI, 0, false);

      for (const sx of [-0.66, 0.66]) {
        addPart(new THREE.BoxGeometry(0.32, 0.20, 0.08), chrome, sx, 0.76, 2.46, 0, 0, 0, false);
        addPart(new THREE.BoxGeometry(0.25, 0.14, 0.085), this._headlightMat, sx, 0.76, 2.47, 0, 0, 0, false);
        addPart(new THREE.BoxGeometry(0.14, 0.10, 0.08), this._indicatorMat, sx * 1.22, 0.58, 2.45, 0, 0, 0, false);
        addPart(new THREE.BoxGeometry(0.14, 0.24, 0.06), trimDark, sx * 1.62, 1.48, 1.98, 0, 0, 0, false);
      }
      brakeMesh = new THREE.Mesh(makePairedLampGeo(0.20, 0.36, 0.08, 0.78), this._taillightIdleMat);
      brakeMesh.position.set(0, 0.86, -2.44);
      root.add(brakeMesh);

      for (const sx of [-0.94, 0.94]) {
        for (const wz of [-1.40, 1.46]) addWheelSpec(sx, 0.36, wz, 'std');
      }
    } else if (type === 'keke') {
      halfLen = 1.46; shadowW = 1.65; shadowL = 2.95;
      const yellow = this._makePaint('#f4c214', 0.26, 0.24);
      const canopy = this._makePaint('#1d2127', 0.88, 0.04);

      addPart(makeExtrudedProfile([
        [-1.34, 0.28], [0.95, 0.28], [1.32, 0.44], [1.34, 0.82],
        [1.14, 1.04], [0.76, 1.06], [0.64, 0.52], [-0.95, 0.52],
        [-1.34, 0.94], [-1.36, 0.52],
      ], 1.24, 0.06, 2), yellow);

      addPart(makeExtrudedProfile([
        [-1.30, 1.66], [0.68, 1.72], [0.96, 1.62], [0.96, 1.76],
        [0.58, 1.86], [-1.18, 1.84], [-1.34, 1.70],
      ], 1.26, 0.04, 2), canopy);
      addPart(new THREE.BoxGeometry(1.24, 0.78, 0.09), canopy, 0, 1.30, -1.26, 0, 0, 0, false);

      addPart(new THREE.BoxGeometry(0.44, 0.42, 0.40), seatDark, 0, 0.76, 0.28, 0, 0, 0, false);
      addPart(new THREE.BoxGeometry(1.06, 0.52, 0.46), seatDark, 0, 0.88, -0.78, 0, 0, 0, false);
      addGlass(new THREE.BoxGeometry(1.06, 0.64, 0.05), 0, 1.34, 1.06, -0.26);
      for (const sx of [-0.58, 0.58]) {
        for (const pz of [-1.20, -0.20, 0.86]) {
          addPart(new THREE.CylinderGeometry(0.025, 0.025, 0.92, 5), trimDark, sx, 1.30, pz, 0, 0, 0, false);
        }
      }
      addPart(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 10), chrome, 0, 0.78, 1.39, Math.PI / 2, 0, 0, false);
      addPart(new THREE.CylinderGeometry(0.10, 0.10, 0.08, 10), this._headlightMat, 0, 0.78, 1.40, Math.PI / 2, 0, 0, false);
      addPart(makeDecalBoxGeo(0.40, 0.14, 0.04, 0), this._decalAtlasMat, 0, 0.46, 1.40, 0, 0, 0, false);
      addPart(makeDecalBoxGeo(0.40, 0.14, 0.04, 0), this._decalAtlasMat, 0, 0.52, -1.42, 0, Math.PI, 0, false);

      brakeMesh = new THREE.Mesh(makePairedLampGeo(0.18, 0.12, 0.06, 0.46), this._taillightIdleMat);
      brakeMesh.position.set(0, 0.66, -1.43);
      root.add(brakeMesh);

      addWheelSpec(0, 0.24, 1.06, 'small');
      addWheelSpec(-0.66, 0.24, -0.82, 'small');
      addWheelSpec(0.66, 0.24, -0.82, 'small');
    } else if (type === 'okada') {
      halfLen = 1.15; shadowW = 1.0; shadowL = 2.2;
      const bikeCol = this._makePaint(idx % 2 === 0 ? '#dc2626' : '#1d4ed8', 0.24, 0.42);
      const vestHiVis = this._makePaint('#bef264', 0.72, 0.05);
      const skin = this._makePaint('#5c3824', 0.78, 0.04);
      const jeans = this._makePaint('#1e293b', 0.88, 0.02);

      addPart(new THREE.BoxGeometry(0.24, 0.32, 0.92), trimDark, 0, 0.54, -0.02);
      addPart(new THREE.CapsuleGeometry(0.15, 0.34, 5, 8), bikeCol, 0, 0.83, 0.20, Math.PI / 2 - 0.12);
      addPart(new THREE.CapsuleGeometry(0.12, 0.44, 4, 7), seatDark, 0, 0.78, -0.34, Math.PI / 2);
      for (const sx of [-0.09, 0.09]) {
        addPart(new THREE.CylinderGeometry(0.024, 0.022, 0.78, 5), chrome, sx, 0.66, 0.62, -0.34, 0, 0, false);
      }
      addPart(new THREE.TorusGeometry(0.35, 0.045, 5, 10, Math.PI * 0.6), bikeCol, 0, 0.36, 0.72, 0, Math.PI / 2, 0.45, false);
      addPart(new THREE.TorusGeometry(0.35, 0.045, 5, 10, Math.PI * 0.55), bikeCol, 0, 0.36, -0.70, 0, Math.PI / 2, 0.75, false);
      addPart(new THREE.CylinderGeometry(0.042, 0.042, 0.92, 6), chrome, 0.20, 0.38, -0.35, Math.PI / 2, 0, 0, false);
      addPart(new THREE.CylinderGeometry(0.024, 0.024, 0.76, 5), chrome, 0, 1.03, 0.52, 0, 0, Math.PI / 2, false);
      addPart(new THREE.CylinderGeometry(0.09, 0.09, 0.09, 8), this._headlightMat, 0, 0.92, 0.73, Math.PI / 2, 0, 0, false);

      addPart(new THREE.CapsuleGeometry(0.18, 0.30, 5, 8), vestHiVis, 0, 1.15, -0.15, 0.28);
      addPart(new THREE.SphereGeometry(0.16, 9, 7), bikeCol, 0, 1.54, -0.02);
      addPart(new THREE.CylinderGeometry(0.155, 0.155, 0.08, 8, 1, false, -0.9, 1.8), trimDark, 0, 1.53, 0.02, 0, 0, 0, false);
      for (const sx of [-0.19, 0.19]) {
        addPart(new THREE.CapsuleGeometry(0.068, 0.34, 4, 7), jeans, sx, 0.72, -0.10, -0.52, 0, 0, false);
        addPart(new THREE.CapsuleGeometry(0.052, 0.34, 4, 7), skin, sx * 1.12, 1.16, 0.18, -1.12, 0, 0, false);
      }

      brakeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.05), this._taillightIdleMat);
      brakeMesh.position.set(0, 0.78, -0.88);
      root.add(brakeMesh);

      addWheelSpec(0, 0.33, 0.72, 'moto');
      addWheelSpec(0, 0.33, -0.70, 'moto');
    } else if (type === 'brt') {
      halfLen = 5.0; shadowW = 3.0; shadowL = 10.4;
      const brtBlue = this._makePaint('#1458ad', 0.28, 0.28);
      const brtWhite = this._makePaint('#eef2f6', 0.34, 0.14);
      const stripeYellow = this._makePaint('#facc15', 0.42, 0.12);

      addPart(makeExtrudedProfile([
        [-4.82, 0.44], [4.80, 0.44], [4.88, 0.74], [4.85, 2.75],
        [4.62, 3.06], [-4.68, 3.06], [-4.86, 2.86], [-4.88, 0.64],
      ], 2.48, 0.09, 2), brtBlue);
      addPart(new THREE.BoxGeometry(2.54, 0.56, 9.52), brtWhite, 0, 2.82, -0.02, 0, 0, 0, false);
      addPart(new THREE.BoxGeometry(2.55, 0.16, 9.64), stripeYellow, 0, 1.56, 0, 0, 0, 0, false);
      addPart(new THREE.BoxGeometry(1.70, 0.30, 4.10), brtWhite, 0, 3.24, -0.5, 0, 0, 0, false);
      addGlass(new THREE.BoxGeometry(2.54, 1.06, 9.15), 0, 2.18, 0.06);
      addGlass(new THREE.BoxGeometry(2.30, 1.24, 0.06), 0, 2.10, 4.94, -0.06);
      addPart(makeDecalBoxGeo(2.12, 0.34, 0.06, 3), this._decalAtlasMat, 0, 2.86, 4.92, 0, 0, 0, false);
      for (const sx of [-0.90, 0.90]) {
        addPart(new THREE.BoxGeometry(0.34, 0.20, 0.07), this._headlightMat, sx, 0.90, 4.94, 0, 0, 0, false);
      }
      brakeMesh = new THREE.Mesh(makePairedLampGeo(0.28, 0.44, 0.07, 0.90), this._taillightIdleMat);
      brakeMesh.position.set(0, 1.12, -4.94);
      root.add(brakeMesh);

      for (const sx of [-1.22, 1.22]) {
        for (const wz of [-3.1, 3.2]) addWheelSpec(sx, 0.45, wz, 'large');
      }
    } else if (type === 'suv') {
      halfLen = 2.46; shadowW = 2.3; shadowL = 5.1;
      const colors = ['#1d382f', '#e2e8f0', '#1e293b', '#681a26'];
      const paint = this._makePaint(colors[idx % colors.length], 0.20, 0.56);

      addPart(makeExtrudedProfile([
        [-2.30, 0.40], [2.32, 0.40], [2.38, 0.66], [2.30, 1.16],
        [1.42, 1.24], [0.84, 1.88], [-1.96, 1.88], [-2.28, 1.62],
        [-2.34, 1.06], [-2.34, 0.56],
      ], 1.94, 0.08, 2), paint);
      for (const [ax, az] of [[-0.86, 1.48], [0.86, 1.48], [-0.86, -1.44], [0.86, -1.44]]) addWheelWell(ax, az, 0.43);

      addGlass(new THREE.BoxGeometry(1.66, 0.64, 0.06), 0, 1.56, 1.18, -0.58);
      addGlass(new THREE.BoxGeometry(1.64, 0.54, 0.06), 0, 1.54, -2.28, 0.36);
      addGlass(new THREE.BoxGeometry(1.98, 0.50, 2.52), 0, 1.56, -0.44);
      addPart(new THREE.BoxGeometry(1.22, 0.34, 0.08), chrome, 0, 0.88, 2.44, 0, 0, 0, false);
      addPart(makeDecalBoxGeo(0.46, 0.16, 0.04, 1), this._decalAtlasMat, 0, 0.58, 2.45, 0, 0, 0, false);
      for (const sx of [-1.02, 1.02]) {
        addPart(new THREE.BoxGeometry(0.12, 0.08, 2.45), chrome, sx, 0.44, 0, 0, 0, 0, false);
        addPart(new THREE.BoxGeometry(0.06, 0.08, 2.45), chrome, sx * 0.72, 1.98, -0.45, 0, 0, 0, false);
      }
      for (const sx of [-0.72, 0.72]) addPart(new THREE.BoxGeometry(0.32, 0.16, 0.07), this._headlightMat, sx, 0.90, 2.44, 0, 0, 0, false);
      brakeMesh = new THREE.Mesh(makePairedLampGeo(0.34, 0.24, 0.07, 0.72), this._taillightIdleMat);
      brakeMesh.position.set(0, 0.98, -2.42);
      root.add(brakeMesh);

      for (const sx of [-0.96, 0.96]) {
        for (const wz of [-1.44, 1.48]) addWheelSpec(sx, 0.38, wz, 'std');
      }
    } else if (type === 'truck') {
      halfLen = 3.28; shadowW = 2.6; shadowL = 6.9;
      const cabMat = this._makePaint('#1d4ed8', 0.30, 0.32);
      const boxMat = this._makePaint('#e8e4dc', 0.58, 0.14);

      addPart(makeExtrudedProfile([
        [1.18, 0.48], [3.08, 0.48], [3.14, 0.74], [3.10, 1.45],
        [2.86, 2.26], [1.22, 2.26],
      ], 2.12, 0.07, 2), cabMat);
      addPart(new THREE.BoxGeometry(2.38, 2.32, 4.42), boxMat, 0, 1.88, -0.96);
      addPart(new THREE.BoxGeometry(2.12, 0.36, 6.20), trimDark, 0, 0.58, 0);
      addGlass(new THREE.BoxGeometry(1.94, 0.72, 0.06), 0, 1.82, 3.06, -0.22);
      addPart(makeDecalBoxGeo(0.48, 0.16, 0.04, 0), this._decalAtlasMat, 0, 0.64, 3.20, 0, 0, 0, false);
      for (const sx of [-0.82, 0.82]) addPart(new THREE.BoxGeometry(0.28, 0.18, 0.07), this._headlightMat, sx, 0.90, 3.20, 0, 0, 0, false);
      brakeMesh = new THREE.Mesh(makePairedLampGeo(0.30, 0.18, 0.07, 0.82), this._taillightIdleMat);
      brakeMesh.position.set(0, 0.66, -3.20);
      root.add(brakeMesh);

      for (const sx of [-1.06, 1.06]) {
        for (const wz of [-1.85, 2.08]) addWheelSpec(sx, 0.45, wz, 'large');
      }
    } else if (type === 'security') {
      halfLen = 2.52; shadowW = 2.35; shadowL = 5.3;
      const rrsNavy = this._makePaint('#102342', 0.24, 0.42);
      const stripeW = this._makePaint('#f8fafc', 0.36, 0.14);

      addPart(makeExtrudedProfile([
        [-2.38, 0.42], [2.36, 0.42], [2.42, 0.66], [2.34, 1.14],
        [1.46, 1.22], [1.02, 1.84], [-0.46, 1.84], [-0.58, 1.18],
        [-2.38, 1.18], [-2.42, 0.56],
      ], 1.94, 0.07, 2), rrsNavy);
      for (const [ax, az] of [[-0.86, 1.54], [0.86, 1.54], [-0.86, -1.50], [0.86, -1.50]]) addWheelWell(ax, az, 0.43);

      addPart(new THREE.BoxGeometry(2.00, 0.15, 4.76), stripeW, 0, 0.88, 0, 0, 0, 0, false);
      addGlass(new THREE.BoxGeometry(1.66, 0.58, 0.06), 0, 1.52, 1.28, -0.48);
      addGlass(new THREE.BoxGeometry(1.98, 0.48, 1.38), 0, 1.52, 0.28);
      addPart(new THREE.BoxGeometry(1.48, 0.44, 0.14), chrome, 0, 0.84, 2.52, 0, 0, 0, false);
      addPart(new THREE.BoxGeometry(1.68, 0.62, 0.12), chrome, 0, 1.48, -0.76, 0, 0, 0, false);
      addPart(makeDecalBoxGeo(0.46, 0.16, 0.04, 0), this._decalAtlasMat, 0, 0.56, 2.50, 0, 0, 0, false);

      const sRed = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.15, 0.24), this._strobeRedMat);
      sRed.position.set(-0.34, 1.98, 0.34);
      root.add(sRed);
      const sBlue = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.15, 0.24), this._strobeBlueMat);
      sBlue.position.set(0.34, 1.98, 0.34);
      root.add(sBlue);

      for (const sx of [-0.72, 0.72]) addPart(new THREE.BoxGeometry(0.32, 0.16, 0.07), this._headlightMat, sx, 0.90, 2.48, 0, 0, 0, false);
      brakeMesh = new THREE.Mesh(makePairedLampGeo(0.24, 0.30, 0.07, 0.72), this._taillightIdleMat);
      brakeMesh.position.set(0, 0.90, -2.48);
      root.add(brakeMesh);

      for (const sx of [-0.96, 0.96]) {
        for (const wz of [-1.50, 1.54]) addWheelSpec(sx, 0.38, wz, 'std');
      }
    } else {
      halfLen = 2.34; shadowW = 2.15; shadowL = 4.8;
      const colors = ['#a1abb5', '#1e3a8a', '#681a26', '#262d36', '#ad9d82'];
      const paint = this._makePaint(colors[idx % colors.length], 0.19, 0.62);

      addPart(makeExtrudedProfile([
        [-2.20, 0.34], [2.22, 0.34], [2.26, 0.56], [2.16, 0.94],
        [1.26, 1.04], [0.64, 1.52], [-0.92, 1.52], [-1.58, 1.06],
        [-2.20, 1.00], [-2.24, 0.52],
      ], 1.84, 0.07, 2), paint);
      for (const [ax, az] of [[-0.82, 1.38], [0.82, 1.38], [-0.82, -1.36], [0.82, -1.36]]) addWheelWell(ax, az, 0.40);

      addGlass(new THREE.BoxGeometry(1.52, 0.56, 0.05), 0, 1.28, 0.98, -0.78);
      addGlass(new THREE.BoxGeometry(1.50, 0.54, 0.05), 0, 1.28, -1.26, 0.74);
      addGlass(new THREE.BoxGeometry(1.88, 0.42, 1.86), 0, 1.28, -0.14);
      addPart(new THREE.BoxGeometry(1.06, 0.20, 0.07), trimDark, 0, 0.72, 2.31, 0, 0, 0, false);
      addPart(makeDecalBoxGeo(0.46, 0.16, 0.04, 1), this._decalAtlasMat, 0, 0.50, 2.32, 0, 0, 0, false);
      for (const sx of [-0.66, 0.66]) addPart(new THREE.BoxGeometry(0.30, 0.14, 0.07), this._headlightMat, sx, 0.74, 2.31, 0, 0, 0, false);
      brakeMesh = new THREE.Mesh(makePairedLampGeo(0.36, 0.16, 0.07, 0.66), this._taillightIdleMat);
      brakeMesh.position.set(0, 0.80, -2.30);
      root.add(brakeMesh);

      for (const sx of [-0.88, 0.88]) {
        for (const wz of [-1.36, 1.38]) addWheelSpec(sx, 0.36, wz, 'std');
      }
    }

    // Batch vehicle chassis cleanly (glazing meshes get grouped into 1 glass mesh per vehicle!)
    batchStaticMeshes26(bodyGroup, { splitByShadowCaster: false, allowVertexColorBake: true });

    // Record merged glass meshes so LOW switches cleanly to MeshLambertMaterial (zero MeshPhysicalMaterial!)
    bodyGroup.traverse((c) => {
      if (c.isMesh && c.material === this._glassMatHigh) {
        c.userData.keepPBR = true;
        this._glassMeshes.push(c);
      }
    });

    return { root, wheelSpecs, brakeMesh, shadowW, shadowL, halfLen };
  }

  applyQualityPreset(preset) {
    this._preset = preset;
    const glassTarget = preset.clearcoatEnabled ? this._glassMatHigh : this._glassMatLow;
    for (let i = 0; i < this._glassMeshes.length; i++) {
      this._glassMeshes[i].material = glassTarget;
    }

    const cap = preset.maxTrafficVehicles ?? 14;
    let active = 0;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      v.enabled = i < cap;
      v.root.visible = v.enabled;
      v.visible = v.enabled;
      if (v.enabled) active++;
    }
    this._contactPool.visible = !!preset.contactShadows;
    this._activeCount = active;
  }

  setMood(moodKey) {
    this._headlightMat.color.setHex(moodKey === 'sunset' ? 0xfffbeb : 0xf4ecd0);
  }

  update(dt, camera, trafficSignal = null) {
    const safeDt = dt < 0.05 ? dt : 0.05;

    this._strobeClock += safeDt;
    const redOn = (Math.floor(this._strobeClock * 5) & 1) === 0;
    this._strobeRedMat.color.setHex(redOn ? 0xff2222 : 0x5c1010);
    this._strobeBlueMat.color.setHex(redOn ? 0x10285c : 0x3b82f6);

    this._projMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._projMatrix);
    const cullDistSq = (this._preset?.vehicleCullDistance || 96) ** 2;
    const showShadows = !!this._preset?.contactShadows;

    const ewStop = trafficSignal && (trafficSignal.ewPhase === 'RED' || trafficSignal.ewPhase === 'AMBER');
    const nsStop = trafficSignal && (trafficSignal.nsPhase === 'RED' || trafficSignal.nsPhase === 'AMBER');

    let visibleActive = 0;
    const len = this.vehicles.length;

    for (let i = 0; i < len; i++) {
      const v = this.vehicles[i];
      if (!v.enabled) {
        if (showShadows) this._contactPool.setMatrixAt(i, this._zeroMat);
        continue;
      }

      let desired = v.speed;
      const px = v.root.position.x;
      const pz = v.root.position.z;

      if (v.lane.startsWith('east') && ewStop) {
        const d = -25.2 - (px + v.halfLen);
        if (d > -0.5 && d < 11.0) desired = d <= 1.2 ? 0 : Math.min(desired, d * 0.7);
      } else if (v.lane.startsWith('west') && ewStop) {
        const d = (px - v.halfLen) - (-11.2);
        if (d > -0.5 && d < 11.0) desired = d <= 1.2 ? 0 : Math.min(desired, d * 0.7);
      } else if (v.lane === 'north' && nsStop) {
        const d = (pz - v.halfLen) - 10.2;
        if (d > -0.5 && d < 10.0) desired = d <= 1.2 ? 0 : Math.min(desired, d * 0.7);
      } else if (v.lane === 'south' && nsStop) {
        const d = -10.2 - (pz + v.halfLen);
        if (d > -0.5 && d < 10.0) desired = d <= 1.2 ? 0 : Math.min(desired, d * 0.7);
      }

      // Following-distance spacing (plain indexed loop -> 0 iterator overhead!)
      for (let j = 0; j < len; j++) {
        if (j === i) continue;
        const other = this.vehicles[j];
        if (!other.enabled || other.lane !== v.lane) continue;
        let gap = 999;
        if (v.lane.startsWith('east')) gap = (other.root.position.x - other.halfLen) - (px + v.halfLen);
        else if (v.lane.startsWith('west')) gap = (px - v.halfLen) - (other.root.position.x + other.halfLen);
        else if (v.lane === 'north' || v.lane === 'bridge_nb') gap = (pz - v.halfLen) - (other.root.position.z + other.halfLen);
        else if (v.lane === 'south' || v.lane === 'bridge_sb') gap = (other.root.position.z - other.halfLen) - (pz + v.halfLen);

        if (gap > -1.0 && gap < 9.5) {
          if (gap < 3.6) desired = 0;
          else desired = Math.min(desired, other.currentSpeed * ((gap - 3.0) / 6.5));
        }
      }

      const accel = desired < v.currentSpeed ? 9.5 : 4.2;
      const blend = accel * safeDt;
      v.currentSpeed += (desired - v.currentSpeed) * (blend < 1 ? blend : 1);
      if (v.currentSpeed < 0.05 && desired === 0) v.currentSpeed = 0;

      const isBraking = v.currentSpeed < v.speed * 0.55;
      if (isBraking !== v.braking && v.brakeMesh) {
        v.braking = isBraking;
        v.brakeMesh.material = isBraking ? this._taillightBrakeMat : this._taillightIdleMat;
      }

      const step = v.currentSpeed * safeDt;
      if (v.lane.startsWith('east')) {
        v.root.position.x += step;
        if (v.root.position.x > 82) v.root.position.x = -82;
      } else if (v.lane.startsWith('west')) {
        v.root.position.x -= step;
        if (v.root.position.x < -82) v.root.position.x = 82;
      } else if (v.lane === 'north') {
        v.root.position.z -= step;
        if (v.root.position.z < -68) v.root.position.z = 66;
      } else if (v.lane === 'south') {
        v.root.position.z += step;
        if (v.root.position.z > 66) v.root.position.z = -68;
      } else if (v.lane === 'bridge_nb') {
        v.root.position.z -= step;
        if (v.root.position.z < -44) v.root.position.z = 44;
      } else if (v.lane === 'bridge_sb') {
        v.root.position.z += step;
        if (v.root.position.z > 44) v.root.position.z = -44;
      } else if (v.lane === 'turn_loop') {
        this._advanceTurnVehicle(v, step);
      }

      this._tmpVec.copy(v.root.position);
      const distSq = this._tmpVec.distanceToSquared(camera.position);
      // Tight frustum culling (small 9m near-grace so close bumper never disappears!)
      const inView = distSq < 81 || (distSq < cullDistSq && this._frustum.containsPoint(this._tmpVec));
      v.visible = inView;
      v.root.visible = inView;

      if (inView) {
        visibleActive++;
        v.wheelSpin += step / 0.36;
        if (showShadows) {
          this._tmpPos.set(v.root.position.x, v.root.position.y + 0.026, v.root.position.z);
          this._tmpQuat.setFromAxisAngle(this._yAxis, v.root.rotation.y).multiply(this._flatQuat);
          this._tmpScale.set(v.shadowW, v.shadowL, 1);
          this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
          this._contactPool.setMatrixAt(i, this._tmpMat);
        }
      } else if (showShadows) {
        this._contactPool.setMatrixAt(i, this._zeroMat);
      }
    }

    if (showShadows) this._contactPool.instanceMatrix.needsUpdate = true;

    // Update all 4 InstancedMesh Wheel Pools (ZERO per-frame object allocation!)
    this._tmpScale.set(1, 1, 1);
    for (const poolKey in this._wheelPools) {
      const pool = this._wheelPools[poolKey];
      const entries = pool.entries;
      for (let k = 0; k < entries.length; k++) {
        const e = entries[k];
        const v = e.vehicle;
        if (!v.enabled || !v.visible) {
          pool.mesh.setMatrixAt(k, this._zeroMat);
          continue;
        }
        const yaw = v.root.rotation.y;
        const cosY = Math.cos(yaw);
        const sinY = Math.sin(yaw);
        const lx = e.spec.x;
        const lz = e.spec.z;
        this._tmpPos.set(
          v.root.position.x + lx * cosY + lz * sinY,
          v.root.position.y + e.spec.y,
          v.root.position.z - lx * sinY + lz * cosY
        );
        this._tmpQuat.setFromAxisAngle(this._yAxis, yaw);
        this._tmpQuatSpin.setFromAxisAngle(this._xAxis, v.wheelSpin);
        this._tmpQuat.multiply(this._tmpQuatSpin);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
        pool.mesh.setMatrixAt(k, this._tmpMat);
      }
      pool.mesh.instanceMatrix.needsUpdate = true;
    }

    this._activeCount = visibleActive;
  }

  _advanceTurnVehicle(v, step) {
    const p = v.root.position;
    if (v.turnState === 'approach_n') {
      p.z -= step;
      v.root.rotation.y = Math.PI;
      if (p.z <= 11.2) { v.turnState = 'curve_e'; v.turnProgress = 0; }
    } else if (v.turnState === 'curve_e') {
      const R = 5.9;
      v.turnProgress += step / (Math.PI * 0.5 * R);
      const t = v.turnProgress < 1 ? v.turnProgress : 1;
      const ang = t * (Math.PI / 2);
      p.x = -11.9 - Math.cos(ang) * R;
      p.z = 11.2 - Math.sin(ang) * R;
      v.root.rotation.y = Math.PI - ang;
      if (t >= 1) v.turnState = 'cruise_e';
    } else {
      p.x += step;
      v.root.rotation.y = Math.PI / 2;
      if (p.x > 76) { p.set(-17.8, 0, 56); v.turnState = 'approach_n'; }
    }
  }

  getActiveCount() { return this._activeCount; }

  dispose() {
    for (const d of this._ownedDisposables) d.dispose?.();
    assets.disposeObject3D(this.group, { disposeSharedTextures: false });
    this.scene.remove(this.group);
  }
}
