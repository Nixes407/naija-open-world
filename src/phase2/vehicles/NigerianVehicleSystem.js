import * as THREE from 'three';
import assets from '../../core/AssetManager.js';
import { batchStaticMeshes } from '../systems/GeometryBatcher.js';

/**
 * NigerianVehicleSystem.js (Phase 2C — Smooth Automotive Lagos Vehicles & Live Traffic)
 * ---------------------------------------------------------------------------
 * Constructs realistic beveled-profile Nigerian Mainland vehicles (smooth
 * extruded side silhouettes, contoured hoods/noses, curved wheel arches,
 * recessed glazing, automotive satin-metallic paint, rotating lugged wheels,
 * authentic Lagos plates, ZERO unauthorized commercial trademarks):
 *
 *   1. `danfo`  — Yellow Lagos VW T3/T4-proportioned minibus with sloped nose,
 *                 chamfered roofline, dual black waist stripes, recessed sliding
 *                 windows, wiper blades, roof cargo rails & Lagos commercial plate.
 *   2. `keke`   — Curved-nose yellow/green 3-wheel Keke Napep tricycle with
 *                 contoured front apron & wheel mudguard, curved windscreen,
 *                 arched waterproof black canvas canopy, tubular frame & 3 wheels.
 *   3. `okada`  — Sculpted commuter motorcycle with curved fuel tank, chrome
 *                 exhaust, forks, spoked wheels & optional helmeted rider.
 *   4. `brt`    — Lagos blue/white BRT mass-transit bus with rounded front cap,
 *                 LED route header (`OSHODI · YABA · CMS`) & rooftop AC pod.
 *   5. `sedan`  — Smooth 3-box metallic Lagos saloon car (contoured hood, raked
 *                 windscreen, curved roofline, tapered boot, multi-spoke alloys).
 *   6. `suv`    — Smooth contoured 5-door urban SUV with roof rails & spare cover.
 *   7. `truck`  — Chamfered forward-control commercial delivery box truck.
 *   8. `police` — Contoured navy/white civic patrol pickup with roll-bar & lightbar.
 */

function makeExtrudedProfile(points2D, width, bevelSize = 0.08, bevelSegments = 3) {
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
    curveSegments: 8,
  });
  // Center extrusion along X, mapping Shape X -> World +Z (forward), Shape Y -> World +Y (up)
  geo.translate(0, 0, -innerDepth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function makePlateTex(text = 'KJA-418XY', commercial = true) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 90);
  ctx.fillStyle = '#15803d';
  ctx.font = 'bold 19px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LAGOS · CENTRE OF EXCELLENCE', 128, 26);
  ctx.fillStyle = commercial ? '#b91c1c' : '#1d4ed8';
  ctx.font = '900 40px monospace';
  ctx.fillText(text, 128, 74);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBRTHeaderTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0c1218';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#facc15';
  ctx.font = '900 24px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('OSHODI · YABA · CMS', 128, 40);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePatrolDecalTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#102a56';
  ctx.font = '900 26px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PATROL · 112', 128, 42);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default class NigerianVehicleSystem {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'phase2_nigerian_vehicles';
    scene.add(this.group);

    this.movingVehicles = [];
    this.parkedVehicles = [];
    this.policeLightbars = [];
    this.lodNodes = [];
    this._ownedDisposables = [];
    this._mats = null;
    this._sharedWheelGeos = null;
    this._time = 0;
  }

  initMaterials() {
    if (this._mats) return;
    const plateComm = makePlateTex('KJA-418XY', true);
    const platePriv = makePlateTex('LND-892AA', false);
    const brtHead = makeBRTHeaderTex();
    const patrolTex = makePatrolDecalTex();
    this._ownedDisposables.push(plateComm, platePriv, brtHead, patrolTex);

    const carPaint = (hex, roughness = 0.24, metalness = 0.42) =>
      new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });

    this._mats = {
      danfoYellow: carPaint('#f1bc0e', 0.28, 0.22),
      danfoStripe: new THREE.MeshStandardMaterial({ color: '#15171b', roughness: 0.62, metalness: 0.1 }),
      kekeYellow: carPaint('#f4c214', 0.26, 0.24),
      kekeGreen: carPaint('#166534', 0.36, 0.22),
      canvasRoof: new THREE.MeshStandardMaterial({ color: '#1e2228', roughness: 0.88, metalness: 0.04 }),
      seatVinyl: new THREE.MeshStandardMaterial({ color: '#2b2522', roughness: 0.78 }),
      okadaRed: carPaint('#b91c1c', 0.24, 0.42),
      okadaBlue: carPaint('#1d4ed8', 0.24, 0.42),
      brtBlue: carPaint('#1652a3', 0.28, 0.28),
      brtWhite: carPaint('#e9edf2', 0.32, 0.16),
      truckWhite: carPaint('#e2e5ea', 0.38, 0.14),
      truckCargo: new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.52, metalness: 0.24 }),
      policeNavy: carPaint('#122647', 0.26, 0.38),
      policeWhite: carPaint('#f1f5f9', 0.32, 0.16),
      sedanCharcoal: carPaint('#262d36', 0.19, 0.65),
      sedanSilver: carPaint('#a1abb5', 0.18, 0.72),
      sedanBurgundy: carPaint('#681a26', 0.20, 0.56),
      sedanChampagne: carPaint('#ad9d82', 0.22, 0.58),
      suvDarkGreen: carPaint('#1d382f', 0.22, 0.54),
      suvBlack: carPaint('#181c22', 0.18, 0.64),
      glassDark: new THREE.MeshStandardMaterial({ color: '#121d28', roughness: 0.08, metalness: 0.82 }),
      rubber: new THREE.MeshStandardMaterial({ color: '#181a1d', roughness: 0.90, metalness: 0.04 }),
      wheelWell: new THREE.MeshStandardMaterial({ color: '#0d0f12', roughness: 0.95 }),
      chrome: new THREE.MeshStandardMaterial({ color: '#d0d7df', roughness: 0.18, metalness: 0.90 }),
      rimSteel: new THREE.MeshStandardMaterial({ color: '#9aa3ac', roughness: 0.28, metalness: 0.78 }),
      grilleDark: new THREE.MeshStandardMaterial({ color: '#191c20', roughness: 0.68, metalness: 0.35 }),
      headlamp: new THREE.MeshStandardMaterial({ color: '#fff9e0', emissive: '#ffeaad', emissiveIntensity: 0.9, roughness: 0.12 }),
      amberLamp: new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 0.55, roughness: 0.22 }),
      taillamp: new THREE.MeshStandardMaterial({ color: '#b91c1c', emissive: '#dc2626', emissiveIntensity: 0.8, roughness: 0.22 }),
      plateComm: new THREE.MeshStandardMaterial({ map: plateComm, roughness: 0.45 }),
      platePriv: new THREE.MeshStandardMaterial({ map: platePriv, roughness: 0.45 }),
      brtHeader: new THREE.MeshStandardMaterial({ map: brtHead, emissive: '#facc15', emissiveMap: brtHead, emissiveIntensity: 0.45 }),
      patrolDecal: new THREE.MeshStandardMaterial({ map: patrolTex, roughness: 0.45 }),
      riderHelmet: carPaint('#e11d48', 0.25, 0.3),
      riderJacket: new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.82 }),
    };
    Object.values(this._mats).forEach((m) => this._ownedDisposables.push(m));

    // Sculpted automotive wheel geometries (beveled torus-edged tyres + deep alloy rims!)
    this._sharedWheelGeos = {
      tyreStd: new THREE.CylinderGeometry(0.35, 0.35, 0.24, 18),
      sidewallStd: new THREE.TorusGeometry(0.28, 0.075, 8, 18),
      rimStd: new THREE.CylinderGeometry(0.21, 0.21, 0.255, 14),
      hubStd: new THREE.CylinderGeometry(0.08, 0.08, 0.275, 10),
      tyreSmall: new THREE.CylinderGeometry(0.23, 0.23, 0.15, 16),
      rimSmall: new THREE.CylinderGeometry(0.13, 0.13, 0.165, 12),
      tyreLarge: new THREE.CylinderGeometry(0.47, 0.47, 0.29, 18),
      rimLarge: new THREE.CylinderGeometry(0.27, 0.27, 0.31, 14),
      tyreMoto: new THREE.TorusGeometry(0.29, 0.068, 10, 18),
    };
    this._sharedWheelGeos.tyreStd.rotateZ(Math.PI / 2);
    this._sharedWheelGeos.sidewallStd.rotateY(Math.PI / 2);
    this._sharedWheelGeos.rimStd.rotateZ(Math.PI / 2);
    this._sharedWheelGeos.hubStd.rotateZ(Math.PI / 2);
    this._sharedWheelGeos.tyreSmall.rotateZ(Math.PI / 2);
    this._sharedWheelGeos.rimSmall.rotateZ(Math.PI / 2);
    this._sharedWheelGeos.tyreLarge.rotateZ(Math.PI / 2);
    this._sharedWheelGeos.rimLarge.rotateZ(Math.PI / 2);
    this._sharedWheelGeos.tyreMoto.rotateY(Math.PI / 2);
    Object.values(this._sharedWheelGeos).forEach((g) => this._ownedDisposables.push(g));
  }

  _makeWheel(size = 'std') {
    const wg = new THREE.Group();
    wg.userData.noBatch = true; // Keep spinning wheels unmerged!
    if (size === 'moto') {
      const tyre = new THREE.Mesh(this._sharedWheelGeos.tyreMoto, this._mats.rubber);
      tyre.castShadow = true;
      wg.add(tyre);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 8), this._mats.chrome);
      hub.rotation.z = Math.PI / 2;
      wg.add(hub);
      for (let i = 0; i < 4; i++) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.50, 0.02), this._mats.rimSteel);
        sp.rotation.x = (i / 4) * Math.PI;
        wg.add(sp);
      }
      return wg;
    }
    const tGeo = size === 'small' ? this._sharedWheelGeos.tyreSmall
      : size === 'large' ? this._sharedWheelGeos.tyreLarge : this._sharedWheelGeos.tyreStd;
    const rGeo = size === 'small' ? this._sharedWheelGeos.rimSmall
      : size === 'large' ? this._sharedWheelGeos.rimLarge : this._sharedWheelGeos.rimStd;
    const tyre = new THREE.Mesh(tGeo, this._mats.rubber);
    tyre.castShadow = true;
    wg.add(tyre);
    if (size === 'std') {
      const sw = new THREE.Mesh(this._sharedWheelGeos.sidewallStd, this._mats.rubber);
      wg.add(sw);
      const hub = new THREE.Mesh(this._sharedWheelGeos.hubStd, this._mats.chrome);
      wg.add(hub);
    }
    const rim = new THREE.Mesh(rGeo, this._mats.rimSteel);
    wg.add(rim);
    // Crossed alloy spokes so wheel rotation reads clearly in motion!
    const spokeLen = size === 'small' ? 0.24 : size === 'large' ? 0.50 : 0.38;
    const spokeW = size === 'small' ? 0.175 : size === 'large' ? 0.32 : 0.27;
    for (let a = 0; a < 3; a++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(spokeW, 0.036, spokeLen), this._mats.grilleDark);
      sp.rotation.x = (a * Math.PI) / 3;
      wg.add(sp);
    }
    return wg;
  }

  buildVehicle(type = 'danfo', opts = {}) {
    this.initMaterials();
    const lod = new THREE.LOD();
    const wheels = [];
    const lod0 = new THREE.Group();
    const lod1 = new THREE.Group();

    if (type === 'danfo') this._buildDanfo(lod0, lod1, wheels);
    else if (type === 'keke') this._buildKeke(lod0, lod1, wheels);
    else if (type === 'okada') this._buildOkada(lod0, lod1, wheels, opts);
    else if (type === 'brt') this._buildBRT(lod0, lod1, wheels);
    else if (type === 'sedan') this._buildSedan(lod0, lod1, wheels, opts);
    else if (type === 'suv') this._buildSUV(lod0, lod1, wheels, opts);
    else if (type === 'truck') this._buildTruck(lod0, lod1, wheels);
    else if (type === 'police') this._buildPolicePickup(lod0, lod1, wheels);
    else this._buildSedan(lod0, lod1, wheels, opts);

    // Collapse static body/trim sub-meshes per material into ultra-fast Android batched draws
    // while keeping spinning `wheels` and flashing `policeLightbars` live (`userData.noBatch = true`)!
    batchStaticMeshes(lod0);
    batchStaticMeshes(lod1, { castShadowDefault: false, receiveShadowDefault: true });

    lod.addLevel(lod0, 0);
    lod.addLevel(lod1, 68);
    lod.userData = { type, wheels, baseLod1: 68 };
    return lod;
  }

  /** 1. HERO LAGOS DANFO MINIBUS (Smooth beveled VW T3/T4 automotive silhouette!) */
  _buildDanfo(g, lod1, wheels) {
    const W = 1.92;
    // Authentic smooth contoured van profile (Z = -2.35 rear to +2.35 front, Y = ground up)
    const bodyGeo = makeExtrudedProfile([
      [-2.32, 0.36],
      [ 2.34, 0.36],
      [ 2.38, 0.56],
      [ 2.36, 1.15], // Upper nose crease
      [ 2.18, 1.32], // Windshield cowl
      [ 1.84, 1.98], // Raked A-pillar top
      [ 1.62, 2.14], // Chamfered front roof brow
      [-2.06, 2.14], // Flat van roofline
      [-2.26, 2.02], // Rounded rear roof corner
      [-2.35, 1.24], // Slight rear tailgate taper
      [-2.35, 0.52],
    ], W, 0.09, 3);
    this._ownedDisposables.push(bodyGeo);
    const body = new THREE.Mesh(bodyGeo, this._mats.danfoYellow);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Dark recessed wheel-arch housings
    for (const [ax, az] of [[-0.84, 1.46], [0.84, 1.46], [-0.84, -1.40], [0.84, -1.40]]) {
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.28, 12), this._mats.wheelWell);
      arch.rotation.z = Math.PI / 2;
      arch.position.set(ax, 0.37, az);
      g.add(arch);
    }

    // SIGNATURE DUAL BLACK LAGOS DANFO WAIST STRIPES wrapping smoothly around beveled nose, sides & tail!
    for (const sy of [0.91, 1.07]) {
      const sideStrip = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.068, 4.62), this._mats.danfoStripe);
      sideStrip.position.set(0, sy, 0.0);
      g.add(sideStrip);
      const frontStrip = new THREE.Mesh(new THREE.BoxGeometry(W - 0.16, 0.068, 4.90), this._mats.danfoStripe);
      frontStrip.position.set(0, sy, 0.0);
      g.add(frontStrip);
    }

    // Contoured wrap-around black rubber bumpers (front & rear — clear of ExtrudeGeometry bevel!)
    const fBump = new THREE.Mesh(new THREE.BoxGeometry(W + 0.10, 0.20, 0.28), this._mats.rubber);
    fBump.position.set(0, 0.42, 2.44);
    g.add(fBump);
    const rBump = new THREE.Mesh(new THREE.BoxGeometry(W + 0.10, 0.20, 0.24), this._mats.rubber);
    rBump.position.set(0, 0.42, -2.42);
    g.add(rBump);

    // Recessed matte horizontal-slat nose grille (NO VW logo!), twin chrome-framed headlamps & amber turn lamps
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.60, 0.24, 0.08), this._mats.grilleDark);
    grille.position.set(0, 0.75, 2.46);
    g.add(grille);
    const lowerGrille = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.14, 0.07), this._mats.grilleDark);
    lowerGrille.position.set(0, 0.56, 2.46);
    g.add(lowerGrille);

    for (const sx of [-1, 1]) {
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.20, 0.08), this._mats.chrome);
      bezel.position.set(sx * 0.64, 0.75, 2.475);
      g.add(bezel);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.15, 0.085), this._mats.headlamp);
      hl.position.set(sx * 0.64, 0.75, 2.485);
      g.add(hl);
      const ind = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.08), this._mats.amberLamp);
      ind.position.set(sx * 0.80, 0.58, 2.46);
      g.add(ind);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.38, 0.08), this._mats.taillamp);
      tl.position.set(sx * 0.78, 0.86, -2.44);
      g.add(tl);
      // Realistic arm-mounted commercial van wing mirrors
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.03), this._mats.grilleDark);
      arm.position.set(sx * (W / 2 + 0.06), 1.46, 1.78);
      g.add(arm);
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.14), this._mats.rubber);
      mir.position.set(sx * (W / 2 + 0.14), 1.54, 1.76);
      g.add(mir);
    }

    // Smooth raked windshield + wiper blades + rear window + 3 segmented sliding side windows
    const wind = new THREE.Mesh(new THREE.BoxGeometry(W - 0.26, 0.66, 0.07), this._mats.glassDark);
    wind.position.set(0, 1.66, 2.11);
    wind.rotation.x = -0.46;
    g.add(wind);
    // Windshield wiper blades!
    for (const wx of [-0.36, 0.28]) {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.025), this._mats.grilleDark);
      wiper.position.set(wx, 1.40, 2.27);
      wiper.rotation.z = 0.22;
      g.add(wiper);
    }

    const rearW = new THREE.Mesh(new THREE.BoxGeometry(W - 0.34, 0.60, 0.07), this._mats.glassDark);
    rearW.position.set(0, 1.66, -2.39);
    rearW.rotation.x = 0.10;
    g.add(rearW);

    for (const sx of [-1, 1]) {
      for (const [wz, wl] of [[1.32, 0.92], [0.12, 1.24], [-1.32, 1.26]]) {
        const sw = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.60, wl), this._mats.glassDark);
        sw.position.set(sx * (W / 2 - 0.01), 1.62, wz);
        g.add(sw);
      }
      // Sliding door guide track & chrome door handles
      const track = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 1.45), this._mats.grilleDark);
      track.position.set(sx * (W / 2 + 0.01), 1.18, -0.82);
      g.add(track);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 0.14), this._mats.grilleDark);
      handle.position.set(sx * (W / 2 + 0.02), 1.12, 1.15);
      g.add(handle);
    }

    // Authentic tubular steel Lagos rooftop luggage rack
    for (const sx of [-0.74, 0.74]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.55, 6), this._mats.grilleDark);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(sx, 2.25, -0.45);
      g.add(rail);
    }
    for (const rz of [-1.65, -0.85, -0.05, 0.75]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.48, 6), this._mats.grilleDark);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, 2.24, rz);
      g.add(bar);
    }

    // Lagos commercial license plates (clear of bevel!)
    const fp = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.15), this._mats.plateComm);
    fp.position.set(0, 0.42, 2.59);
    g.add(fp);
    const rp = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.15), this._mats.plateComm);
    rp.rotation.y = Math.PI;
    rp.position.set(0, 0.62, -2.47);
    g.add(rp);

    // 4 Real Spinning Wheels
    for (const [wx, wz] of [[-0.86, 1.46], [0.86, 1.46], [-0.86, -1.40], [0.86, -1.40]]) {
      const w = this._makeWheel('std');
      w.position.set(wx, 0.35, wz);
      g.add(w);
      wheels.push(w);
    }

    // LOD1 simplified beveled van shell
    const l1 = new THREE.Mesh(bodyGeo, this._mats.danfoYellow);
    lod1.add(l1);
    const l1s = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.22, 4.6), this._mats.danfoStripe);
    l1s.position.y = 0.99;
    lod1.add(l1s);
  }

  /** 2. HERO KEKE NAPEP 3-WHEEL TRICYCLE (Smooth contoured Bajaj-proportioned silhouette!) */
  _buildKeke(g, lod1, wheels) {
    // Smooth contoured curved front cowling & lower passenger tub via ExtrudeGeometry!
    const frontCowlGeo = makeExtrudedProfile([
      [ 0.48, 0.32],
      [ 1.12, 0.36],
      [ 1.30, 0.66], // Curved tear-drop Keke nose
      [ 1.24, 1.04], // Dashboard brow
      [ 0.82, 1.12],
      [ 0.52, 0.94],
      [ 0.44, 0.42],
    ], 1.12, 0.08, 3);
    this._ownedDisposables.push(frontCowlGeo);
    const frontCowl = new THREE.Mesh(frontCowlGeo, this._mats.kekeYellow);
    frontCowl.castShadow = true;
    g.add(frontCowl);

    // Curved rear passenger tub & sculpted wheel-arch flanks
    const rearTubGeo = makeExtrudedProfile([
      [-1.18, 0.34],
      [ 0.56, 0.34],
      [ 0.56, 0.48],
      [-0.08, 0.54],
      [-0.24, 1.04], // Rear passenger side flank
      [-1.12, 1.08], // Rounded rear engine deck
      [-1.24, 0.84],
      [-1.24, 0.44],
    ], 1.28, 0.07, 3);
    this._ownedDisposables.push(rearTubGeo);
    const rearTub = new THREE.Mesh(rearTubGeo, this._mats.kekeYellow);
    rearTub.castShadow = true;
    rearTub.receiveShadow = true;
    g.add(rearTub);

    // Signature Lagos green side sill rocker accent
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.14, 1.72), this._mats.kekeGreen);
    sill.position.set(0, 0.38, -0.18);
    g.add(sill);

    // Padded vinyl driver saddle + rear 3-passenger upholstered bench + backrest
    const rearSeat = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.18, 0.52), this._mats.seatVinyl);
    rearSeat.position.set(0, 0.66, -0.66);
    g.add(rearSeat);
    const rearBack = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.52, 0.14), this._mats.seatVinyl);
    rearBack.position.set(0, 0.96, -0.94);
    rearBack.rotation.x = -0.16;
    g.add(rearBack);
    const driverSeat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.40), this._mats.seatVinyl);
    driverSeat.position.set(0, 0.64, 0.28);
    g.add(driverSeat);

    // Curved dark windscreen surround + recessed glass + wiper!
    const windFrame = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.56, 0.08), this._mats.grilleDark);
    windFrame.position.set(0, 1.34, 0.98);
    windFrame.rotation.x = -0.30;
    g.add(windFrame);
    const windGlass = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.42, 0.09), this._mats.glassDark);
    windGlass.position.set(0, 1.34, 0.99);
    windGlass.rotation.x = -0.30;
    g.add(windGlass);

    // Arched contoured waterproof black canvas canopy roof (NOT a flat box!)
    const canopyGeo = makeExtrudedProfile([
      [-1.18, 1.56],
      [-1.14, 1.74],
      [-0.55, 1.84],
      [ 0.35, 1.82],
      [ 0.90, 1.66],
      [ 0.92, 1.58],
      [ 0.32, 1.71],
      [-1.08, 1.65],
    ], 1.28, 0.05, 2);
    this._ownedDisposables.push(canopyGeo);
    const canopy = new THREE.Mesh(canopyGeo, this._mats.canvasRoof);
    canopy.castShadow = true;
    g.add(canopy);

    // Rear sloped waterproof canvas curtain + small oval rear window
    const rearCurtain = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.62, 0.07), this._mats.canvasRoof);
    rearCurtain.position.set(0, 1.36, -1.14);
    rearCurtain.rotation.x = 0.10;
    g.add(rearCurtain);

    // Tubular steel canopy pillars & side passenger grab rails
    for (const [px, pz] of [[-0.54, 0.84], [0.54, 0.84], [-0.58, -1.04], [0.58, -1.04]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 6), this._mats.grilleDark);
      post.position.set(px, 1.32, pz);
      g.add(post);
    }

    // Curved front wheel mudguard fender + twin chrome-bezel round headlamps + bumper bar
    const mudguard = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 12, 1, false, 0, Math.PI), this._mats.kekeYellow);
    mudguard.rotation.z = Math.PI / 2;
    mudguard.position.set(0, 0.27, 1.06);
    g.add(mudguard);
    const bumper = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.06, 6), this._mats.chrome);
    bumper.rotation.z = Math.PI / 2;
    bumper.position.set(0, 0.44, 1.38);
    g.add(bumper);

    for (const sx of [-0.34, 0.34]) {
      const bez = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.07, 12), this._mats.chrome);
      bez.rotation.x = Math.PI / 2;
      bez.position.set(sx, 0.72, 1.36);
      g.add(bez);
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.08, 12), this._mats.headlamp);
      hl.rotation.x = Math.PI / 2;
      hl.position.set(sx, 0.72, 1.38);
      g.add(hl);
    }
    const kekePlate = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.12), this._mats.plateComm);
    kekePlate.position.set(0, 0.54, 1.37);
    g.add(kekePlate);

    // AUTHENTIC 3-WHEEL CONFIGURATION: 1 central front fork wheel + 2 wide rear wheels!
    const fWheel = this._makeWheel('small');
    fWheel.position.set(0, 0.23, 1.06);
    g.add(fWheel);
    wheels.push(fWheel);

    for (const wx of [-0.62, 0.62]) {
      const rw = this._makeWheel('small');
      rw.position.set(wx, 0.23, -0.76);
      g.add(rw);
      wheels.push(rw);
    }

    const l1 = new THREE.Mesh(rearTubGeo, this._mats.kekeYellow);
    lod1.add(l1);
    const l1c = new THREE.Mesh(canopyGeo, this._mats.canvasRoof);
    lod1.add(l1c);
  }

  /** 3. HERO OKADA MOTORCYCLE + OPTIONAL RIDER */
  _buildOkada(g, lod1, wheels, opts = {}) {
    const paintMat = opts.blue ? this._mats.okadaBlue : this._mats.okadaRed;
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.44), this._mats.rimSteel);
    engine.position.set(0, 0.48, 0.02);
    g.add(engine);

    // Sculpted curved commuter fuel tank
    const tankGeo = makeExtrudedProfile([
      [-0.10, 0.74], [0.46, 0.78], [0.48, 0.94], [0.22, 1.00], [-0.08, 0.88],
    ], 0.32, 0.05, 2);
    this._ownedDisposables.push(tankGeo);
    const tank = new THREE.Mesh(tankGeo, paintMat);
    tank.castShadow = true;
    g.add(tank);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.72), this._mats.seatVinyl);
    seat.position.set(0, 0.79, -0.38);
    g.add(seat);
    const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.82, 8), this._mats.chrome);
    exh.rotation.x = Math.PI / 2 - 0.12;
    exh.position.set(0.20, 0.42, -0.36);
    g.add(exh);

    for (const sx of [-0.11, 0.11]) {
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.78, 6), this._mats.chrome);
      fork.position.set(sx, 0.64, 0.58);
      fork.rotation.x = -0.34;
      g.add(fork);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.74, 6), this._mats.grilleDark);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 1.02, 0.44);
    g.add(bar);
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.10, 12), this._mats.headlamp);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 0.92, 0.64);
    g.add(hl);
    const mud = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.42), paintMat);
    mud.position.set(0, 0.68, 0.66);
    g.add(mud);

    if (opts.withRider !== false) {
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.34, 6, 10), this._mats.riderJacket);
      torso.position.set(0, 1.16, -0.10);
      torso.rotation.x = 0.24;
      torso.castShadow = true;
      g.add(torso);
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), this._mats.riderHelmet);
      helm.position.set(0, 1.54, 0.02);
      g.add(helm);
      for (const sx of [-0.18, 0.18]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.36, 4, 8), this._mats.grilleDark);
        leg.position.set(sx, 0.64, -0.02);
        leg.rotation.x = -0.3;
        g.add(leg);
      }
    }

    for (const wz of [0.68, -0.64]) {
      const w = this._makeWheel('moto');
      w.position.set(0, 0.35, wz);
      g.add(w);
      wheels.push(w);
    }

    const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, 1.85), paintMat);
    l1.position.y = 0.75;
    lod1.add(l1);
  }

  /** 4. LAGOS BRT MASS-TRANSIT BUS */
  _buildBRT(g, lod1, wheels) {
    const W = 2.48;
    const lowerGeo = makeExtrudedProfile([
      [-4.65, 0.44], [4.65, 0.44], [4.72, 0.72], [4.68, 1.66], [-4.68, 1.66],
    ], W, 0.08, 2);
    const upperGeo = makeExtrudedProfile([
      [-4.66, 1.66], [4.66, 1.66], [4.54, 2.98], [4.26, 3.12], [-4.48, 3.12], [-4.66, 2.95],
    ], W - 0.06, 0.08, 2);
    this._ownedDisposables.push(lowerGeo, upperGeo);

    const lower = new THREE.Mesh(lowerGeo, this._mats.brtBlue);
    lower.castShadow = true;
    lower.receiveShadow = true;
    g.add(lower);

    const upper = new THREE.Mesh(upperGeo, this._mats.brtWhite);
    upper.castShadow = true;
    g.add(upper);

    for (const sx of [-1, 1]) {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.04, 8.65), this._mats.glassDark);
      glass.position.set(sx * (W / 2 - 0.02), 2.34, -0.05);
      g.add(glass);
    }
    const fWind = new THREE.Mesh(new THREE.BoxGeometry(W - 0.24, 1.24, 0.08), this._mats.glassDark);
    fWind.position.set(0, 2.26, 4.62);
    fWind.rotation.x = -0.09;
    g.add(fWind);
    const led = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.34), this._mats.brtHeader);
    led.position.set(0, 2.94, 4.60);
    g.add(led);

    const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.28, 3.4), this._mats.brtWhite);
    acPod.position.set(0, 3.24, 0.2);
    g.add(acPod);

    for (const sx of [-0.92, 0.92]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.06), this._mats.headlamp);
      hl.position.set(sx, 0.85, 4.72);
      g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.45, 0.06), this._mats.taillamp);
      tl.position.set(sx, 1.05, -4.68);
      g.add(tl);
    }

    for (const [wx, wz] of [[-1.12, 2.85], [1.12, 2.85], [-1.12, -2.55], [1.12, -2.55]]) {
      const w = this._makeWheel('large');
      w.position.set(wx, 0.47, wz);
      g.add(w);
      wheels.push(w);
    }

    const l1 = new THREE.Mesh(lowerGeo, this._mats.brtBlue);
    lod1.add(l1);
    const l1u = new THREE.Mesh(upperGeo, this._mats.brtWhite);
    lod1.add(l1u);
  }

  /** 5. SMOOTH AUTOMOTIVE PRIVATE LAGOS METALLIC SEDAN (inspired by yaba_arch.jpg!) */
  _buildSedan(g, lod1, wheels, opts = {}) {
    const colorKeys = ['sedanCharcoal', 'sedanSilver', 'sedanBurgundy', 'sedanChampagne'];
    const bodyMat = this._mats[opts.colorKey || colorKeys[0]] || this._mats.sedanCharcoal;
    const W = 1.82;

    // Real smooth beveled 3-box automotive sedan silhouette (sloped hood, raked windshield, curved roof, boot deck!)
    const bodyGeo = makeExtrudedProfile([
      [-2.20, 0.34],
      [ 2.22, 0.34],
      [ 2.28, 0.56],
      [ 2.20, 0.84], // Front nose drop
      [ 1.24, 0.98], // Sloped hood line
      [ 0.62, 1.46], // Raked A-pillar top
      [-0.78, 1.46], // Smooth roofline
      [-1.44, 1.02], // Fastback C-pillar
      [-2.14, 0.98], // Boot lid
      [-2.25, 0.82],
      [-2.25, 0.46],
    ], W, 0.11, 3);
    this._ownedDisposables.push(bodyGeo);

    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Wheel-arch dark housings
    for (const [ax, az] of [[-0.80, 1.38], [0.80, 1.38], [-0.80, -1.35], [0.80, -1.35]]) {
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.28, 12), this._mats.wheelWell);
      arch.rotation.z = Math.PI / 2;
      arch.position.set(ax, 0.36, az);
      g.add(arch);
    }

    // Flush raked windshield, rear glass & tapered side greenhouse windows (clear of bevel!)
    const fWind = new THREE.Mesh(new THREE.BoxGeometry(W - 0.32, 0.62, 0.06), this._mats.glassDark);
    fWind.position.set(0, 1.26, 1.01);
    fWind.rotation.x = -0.88;
    g.add(fWind);

    const rWind = new THREE.Mesh(new THREE.BoxGeometry(W - 0.34, 0.62, 0.06), this._mats.glassDark);
    rWind.position.set(0, 1.27, -1.19);
    rWind.rotation.x = 0.92;
    g.add(rWind);

    const sideWinGeo = makeExtrudedProfile([
      [-1.18, 1.03], [0.92, 1.03], [0.54, 1.38], [-0.72, 1.38],
    ], W + 0.04, 0.01, 1);
    this._ownedDisposables.push(sideWinGeo);
    const sideWin = new THREE.Mesh(sideWinGeo, this._mats.glassDark);
    g.add(sideWin);

    // Chrome-framed grille, sleek headlamps, tail lamps, side mirrors & private Lagos plate
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.20, 0.07), this._mats.grilleDark);
    grille.position.set(0, 0.64, 2.37);
    g.add(grille);
    for (const sx of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.08), this._mats.headlamp);
      hl.position.set(sx * 0.66, 0.70, 2.35);
      g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.15, 0.08), this._mats.taillamp);
      tl.position.set(sx * 0.66, 0.76, -2.35);
      g.add(tl);
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.12), bodyMat);
      mir.position.set(sx * (W / 2 + 0.04), 1.06, 0.72);
      g.add(mir);
    }
    const fp = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.14), this._mats.platePriv);
    fp.position.set(0, 0.44, 2.41);
    g.add(fp);

    for (const [wx, wz] of [[-0.84, 1.38], [0.84, 1.38], [-0.84, -1.35], [0.84, -1.35]]) {
      const w = this._makeWheel('std');
      w.position.set(wx, 0.35, wz);
      g.add(w);
      wheels.push(w);
    }

    const l1 = new THREE.Mesh(bodyGeo, bodyMat);
    lod1.add(l1);
  }

  /** 6. SMOOTH CONTEMPORARY LAGOS URBAN SUV */
  _buildSUV(g, lod1, wheels, opts = {}) {
    const bodyMat = opts.darkGreen ? this._mats.suvDarkGreen : this._mats.suvBlack;
    const W = 1.98;
    const bodyGeo = makeExtrudedProfile([
      [-2.34, 0.42],
      [ 2.34, 0.42],
      [ 2.40, 0.72],
      [ 2.30, 1.08], // High SUV hood nose
      [ 1.24, 1.18], // Windshield base
      [ 0.78, 1.82], // A-pillar
      [-2.04, 1.82], // Long SUV roof
      [-2.32, 1.48], // Tailgate glass angle
      [-2.38, 0.62],
    ], W, 0.11, 3);
    this._ownedDisposables.push(bodyGeo);

    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const sideWinGeo = makeExtrudedProfile([
      [-2.02, 1.18], [1.02, 1.18], [0.70, 1.72], [-1.96, 1.72],
    ], W + 0.02, 0.01, 1);
    this._ownedDisposables.push(sideWinGeo);
    g.add(new THREE.Mesh(sideWinGeo, this._mats.glassDark));

    const fw = new THREE.Mesh(new THREE.BoxGeometry(W - 0.30, 0.68, 0.06), this._mats.glassDark);
    fw.position.set(0, 1.50, 1.02);
    fw.rotation.x = -0.60;
    g.add(fw);

    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 2.45), this._mats.chrome);
      rail.position.set(sx * 0.74, 1.88, -0.62);
      g.add(rail);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.07), this._mats.headlamp);
      hl.position.set(sx * 0.70, 0.88, 2.38);
      g.add(hl);
    }

    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.24, 16), this._mats.rubber);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, 1.08, -2.44);
    g.add(spare);

    for (const [wx, wz] of [[-0.92, 1.48], [0.92, 1.48], [-0.92, -1.42], [0.92, -1.42]]) {
      const w = this._makeWheel('std');
      w.scale.setScalar(1.14);
      w.position.set(wx, 0.40, wz);
      g.add(w);
      wheels.push(w);
    }

    lod1.add(new THREE.Mesh(bodyGeo, bodyMat));
  }

  /** 7. COMMERCIAL LAGOS DELIVERY BOX TRUCK */
  _buildTruck(g, lod1, wheels) {
    const cabGeo = makeExtrudedProfile([
      [1.20, 0.56], [3.12, 0.56], [3.16, 1.28], [2.94, 2.24], [1.20, 2.28],
    ], 2.15, 0.08, 2);
    this._ownedDisposables.push(cabGeo);
    const cab = new THREE.Mesh(cabGeo, this._mats.truckWhite);
    cab.castShadow = true;
    g.add(cab);

    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.78, 0.06), this._mats.glassDark);
    wind.position.set(0, 1.76, 3.06);
    wind.rotation.x = -0.22;
    g.add(wind);

    const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.34, 2.30, 4.45), this._mats.truckCargo);
    cargo.position.set(0, 1.88, -1.16);
    cargo.castShadow = true;
    cargo.receiveShadow = true;
    g.add(cargo);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.36, 6.2), this._mats.grilleDark);
    chassis.position.set(0, 0.62, -0.15);
    g.add(chassis);

    for (const sx of [-0.76, 0.76]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.07), this._mats.headlamp);
      hl.position.set(sx, 0.92, 3.16);
      g.add(hl);
    }

    for (const [wx, wz] of [[-1.02, 2.10], [1.02, 2.10], [-1.02, -1.85], [1.02, -1.85]]) {
      const w = this._makeWheel('large');
      w.position.set(wx, 0.47, wz);
      g.add(w);
      wheels.push(w);
    }

    lod1.add(new THREE.Mesh(cabGeo, this._mats.truckWhite));
    const l1c = new THREE.Mesh(new THREE.BoxGeometry(2.34, 2.30, 4.45), this._mats.truckCargo);
    l1c.position.set(0, 1.88, -1.16);
    lod1.add(l1c);
  }

  /** 8. NIGERIAN SECURITY PATROL PICKUP */
  _buildPolicePickup(g, lod1, wheels) {
    const W = 1.94;
    const bodyGeo = makeExtrudedProfile([
      [-2.52, 0.42],
      [ 2.52, 0.42],
      [ 2.56, 0.78],
      [ 2.46, 1.12], // Front hood
      [ 1.48, 1.18], // Windshield base
      [ 1.06, 1.78], // Cab roof front
      [-0.56, 1.78], // Double-cab rear
      [-0.64, 1.16], // Pickup bed ledge
      [-2.52, 1.16],
    ], W, 0.09, 2);
    this._ownedDisposables.push(bodyGeo);
    const body = new THREE.Mesh(bodyGeo, this._mats.policeNavy);
    body.castShadow = true;
    g.add(body);

    const whiteBand = new THREE.Mesh(new THREE.BoxGeometry(W + 0.03, 0.22, 4.92), this._mats.policeWhite);
    whiteBand.position.y = 0.88;
    g.add(whiteBand);

    const wind = new THREE.Mesh(new THREE.BoxGeometry(W - 0.28, 0.60, 0.06), this._mats.glassDark);
    wind.position.set(0, 1.48, 1.28);
    wind.rotation.x = -0.58;
    g.add(wind);

    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(W + 0.02, 0.48, 1.46), this._mats.glassDark);
    sideWin.position.set(0, 1.46, 0.24);
    g.add(sideWin);

    for (const sx of [-0.88, 0.88]) {
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 6), this._mats.grilleDark);
      roll.position.set(sx, 1.50, -0.82);
      g.add(roll);
      const dec = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.28), this._mats.patrolDecal);
      dec.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      dec.position.set(sx * 1.10, 0.88, 0.45);
      g.add(dec);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.07), this._mats.headlamp);
      hl.position.set(sx * 0.74, 0.86, 2.54);
      g.add(hl);
    }
    const topRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.76, 6), this._mats.grilleDark);
    topRoll.rotation.z = Math.PI / 2;
    topRoll.position.set(0, 1.84, -0.82);
    g.add(topRoll);

    const redMat = new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#ef4444', emissiveIntensity: 1.8 });
    const blueMat = new THREE.MeshStandardMaterial({ color: '#2563eb', emissive: '#3b82f6', emissiveIntensity: 0.2 });
    this._ownedDisposables.push(redMat, blueMat);
    const barRed = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.22), redMat);
    barRed.position.set(-0.26, 1.86, 0.42);
    barRed.userData.noBatch = true;
    g.add(barRed);
    const barBlue = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.22), blueMat);
    barBlue.position.set(0.26, 1.86, 0.42);
    barBlue.userData.noBatch = true;
    g.add(barBlue);
    this.policeLightbars.push({ red: redMat, blue: blueMat });

    for (const [wx, wz] of [[-0.90, 1.56], [0.90, 1.56], [-0.90, -1.52], [0.90, -1.52]]) {
      const w = this._makeWheel('std');
      w.scale.setScalar(1.12);
      w.position.set(wx, 0.39, wz);
      g.add(w);
      wheels.push(w);
    }

    lod1.add(new THREE.Mesh(bodyGeo, this._mats.policeNavy));
  }

  populateTraffic() {
    this.initMaterials();

    const movingSpecs = [
      { type: 'danfo',  axis: 'x', dir:  1, pos: -58, lane:  2.3, speed: 7.4 },
      { type: 'keke',   axis: 'x', dir:  1, pos: -26, lane:  5.8, speed: 5.6 },
      { type: 'danfo',  axis: 'x', dir:  1, pos:  -2, lane:  2.3, speed: 7.2 },
      { type: 'sedan',  axis: 'x', dir:  1, pos:  22, lane:  5.8, speed: 8.6, opts: { colorKey: 'sedanSilver' } },
      { type: 'okada',  axis: 'x', dir:  1, pos:  44, lane:  4.2, speed: 9.2, opts: { blue: false } },
      { type: 'truck',  axis: 'x', dir:  1, pos:  62, lane:  5.8, speed: 5.4 },
      { type: 'brt',    axis: 'x', dir: -1, pos:  52, lane: -5.8, speed: 6.8 },
      { type: 'danfo',  axis: 'x', dir: -1, pos:  18, lane: -2.3, speed: 7.5 },
      { type: 'keke',   axis: 'x', dir: -1, pos:  -8, lane: -5.8, speed: 5.8 },
      { type: 'suv',    axis: 'x', dir: -1, pos: -34, lane: -2.3, speed: 8.8, opts: { darkGreen: true } },
      { type: 'okada',  axis: 'x', dir: -1, pos: -54, lane: -4.1, speed: 9.4, opts: { blue: true } },
      { type: 'sedan',  axis: 'x', dir: -1, pos:  74, lane: -2.3, speed: 8.2, opts: { colorKey: 'sedanBurgundy' } },
      { type: 'danfo',  axis: 'bridge', dir:  1, pos: -28, lane:  2.4, speed: 8.4 },
      { type: 'sedan',  axis: 'bridge', dir: -1, pos:  16, lane: -2.4, speed: 9.2, opts: { colorKey: 'sedanChampagne' } },
      { type: 'suv',    axis: 'bridge', dir:  1, pos:  24, lane:  2.4, speed: 8.8, opts: { darkGreen: false } },
      { type: 'police', axis: 'x',      dir:  1, pos: -76, lane:  2.3, speed: 7.8 },
    ];

    movingSpecs.forEach((spec, idx) => {
      const lod = this.buildVehicle(spec.type, spec.opts || {});
      lod.userData.priorityIndex = idx;
      this.group.add(lod);
      this.lodNodes.push(lod);
      this.movingVehicles.push({ lod, ...spec });
    });

    // Cleanly positioned parked Lagos vehicles (zero sidewalk/bin/pole overlap!)
    const parkedSpecs = [
      // Dark metallic sedan parked cleanly curbside right outside OLUWOLE HOUSE (yaba_arch.jpg!)
      { type: 'sedan',  x: -36.0, z:  6.7, rotY:  Math.PI / 2, opts: { colorKey: 'sedanCharcoal' } },
      // Yellow Danfo loading passengers at OJUELEGBA BUS STOP!
      { type: 'danfo',  x:  21.5, z: -7.0, rotY: -Math.PI / 2 },
      // 2 Keke Napeps queued cleanly on the Ojuelegba shoulder (clear of traffic light pole!)
      { type: 'keke',   x:  -9.0, z:  6.9, rotY:  Math.PI / 2 - 0.10 },
      { type: 'keke',   x: -12.4, z:  6.9, rotY:  Math.PI / 2 + 0.06 },
      // Okada riders waiting by commercial corner
      { type: 'okada',  x: -27.2, z: -10.2, rotY:  0.45, opts: { withRider: false, blue: false } },
      { type: 'okada',  x: -29.8, z:  10.3, rotY: -0.60, opts: { withRider: false, blue: true } },
      // Security patrol pickup stationed beside Ojuelegba underbridge pier
      { type: 'police', x:   8.4, z: -15.6, rotY:  0.18 },
      // Delivery box truck unloading near Mushin Market lane
      { type: 'truck',  x:  37.4, z:  21.5, rotY:  Math.PI },
      // Residential SUV parked along Yaba cross-street
      { type: 'suv',    x: -23.4, z:  35.5, rotY:  0, opts: { darkGreen: true } },
    ];

    for (const p of parkedSpecs) {
      const lod = this.buildVehicle(p.type, p.opts || {});
      lod.position.set(p.x, 0, p.z);
      lod.rotation.y = p.rotY;
      this.group.add(lod);
      this.lodNodes.push(lod);
      this.parkedVehicles.push(lod);
    }

    this.update(0.016, null);
  }

  applyDensity(maxTrafficCount = 14) {
    this.movingVehicles.forEach((v, i) => {
      v.lod.visible = i < maxTrafficCount;
    });
  }

  applyLodBias(lodBias = 1.0) {
    for (const lod of this.lodNodes) {
      if (lod.levels[1]) lod.levels[1].distance = (lod.userData.baseLod1 || 68) * lodBias;
    }
  }

  getActiveCount() {
    let n = this.parkedVehicles.length;
    for (const v of this.movingVehicles) if (v.lod.visible) n++;
    return n;
  }

  update(dt, camera) {
    this._time += dt;

    const flashRed = Math.floor(this._time * 6) % 2 === 0;
    for (const lb of this.policeLightbars) {
      lb.red.emissiveIntensity = flashRed ? 2.2 : 0.15;
      lb.blue.emissiveIntensity = flashRed ? 0.15 : 2.2;
    }

    for (const v of this.movingVehicles) {
      if (!v.lod.visible) continue;
      v.pos += v.dir * v.speed * dt;

      if (v.axis === 'x') {
        if (v.pos > 84) v.pos = -84;
        if (v.pos < -84) v.pos = 84;
        v.lod.position.set(v.pos, 0, v.lane);
        v.lod.rotation.set(0, v.dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      } else if (v.axis === 'bridge') {
        if (v.pos > 74) v.pos = -74;
        if (v.pos < -74) v.pos = 74;
        let y = 6.32;
        let pitch = 0;
        const absZ = Math.abs(v.pos);
        if (absZ > 48) {
          const t = Math.min(1, (absZ - 48) / 34);
          y = 6.32 * (1 - t);
          pitch = (v.pos > 0 ? 1 : -1) * v.dir * 0.17;
        }
        v.lod.position.set(v.lane, y, v.pos);
        v.lod.rotation.set(pitch, v.dir > 0 ? 0 : Math.PI, 0);
      }

      const wheelRot = (v.speed * dt) / 0.34;
      for (const w of v.lod.userData.wheels || []) {
        w.rotation.x += wheelRot;
      }
    }

    if (camera) {
      for (const lod of this.lodNodes) lod.update(camera);
    }
  }

  dispose() {
    for (const d of this._ownedDisposables) d.dispose?.();
    assets.disposeObject3D(this.group, { disposeSharedTextures: false });
    this.scene.remove(this.group);
  }
}
