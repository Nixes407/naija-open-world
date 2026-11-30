import * as THREE from 'three';
import assets from '../../core/AssetManager.js';
import { batchStaticMeshes } from '../systems/GeometryBatcher.js';

/**
 * NigerianBuildingSystem.js (Phase 2B — Reusable Modular Lagos Mainland Architecture)
 * ---------------------------------------------------------------------------
 * Constructs realistic, non-repeating Nigerian Mainland buildings inspired by
 * Yaba, Ojuelegba, Surulere, Mushin, Oshodi, and Ikeja visual references:
 *
 *  6 distinct sculpted archetypes (NEVER flat textured cubes):
 *    1. `yabaHeritage`      — Afro-Brazilian/Yaba 2-storey gabled plaster house
 *                             with pilasters, upstairs iron balcony & burglary bars.
 *    2. `mainlandShopPlaza` — 2–3 storey mixed commercial/residential block with
 *                             ground-floor shop arcades, real Phase 1 Poly Haven
 *                             clean `rollershutter_door`, Nigerian fascia signboards,
 *                             upper balconies, AC units & corrugated zinc roof.
 *    3. `surulereApartment` — 3–4 storey Lagos residential block of flats with
 *                             stacked cantilevered balconies, staircase tower,
 *                             rooftop steel-frame black GP water tank & satellite dish.
 *    4. `ikejaPlaza`        — 3-storey Computer Village / Ikeja commercial complex
 *                             combining Phase 1 `concrete_tile_facade` & retail bays.
 *    5. `mushinShopRow`     — 1-storey dense Mushin roadside market shop strip with
 *                             deep sloped rusty corrugated zinc eaves & steel posts.
 *    6. `compoundBungalow`  — Gated Lagos concrete perimeter wall + sliding steel
 *                             security gate + gatehouse + pitched-roof compound house.
 *
 * Every building is returned as a 3-tier `THREE.LOD` (LOD0 full detail, LOD1
 * mid shell, LOD2 far silhouette) sharing cached PBR materials for Android speed.
 */

function makeWindowCanvasTexture(variant = 'burglary') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Outer painted concrete window surround
  ctx.fillStyle = variant === 'modern' ? '#2c3640' : '#d7d1c5';
  ctx.fillRect(0, 0, 256, 256);

  // Deep shaded interior window pane
  const g = ctx.createLinearGradient(18, 18, 238, 238);
  if (variant === 'modern') {
    g.addColorStop(0, '#1e3a4c');
    g.addColorStop(0.5, '#132533');
    g.addColorStop(1, '#264457');
  } else {
    g.addColorStop(0, '#2a343b');
    g.addColorStop(0.5, '#182026');
    g.addColorStop(1, '#313d45');
  }
  ctx.fillStyle = g;
  ctx.fillRect(18, 18, 220, 220);

  // Subtle curtain/room depth silhouette
  ctx.fillStyle = 'rgba(215, 195, 160, 0.14)';
  ctx.fillRect(24, 24, 64, 208);
  ctx.fillRect(168, 24, 64, 208);

  // Aluminium/wood casement mullions
  ctx.fillStyle = variant === 'modern' ? '#495866' : '#e6e2d8';
  ctx.fillRect(123, 18, 10, 220);
  ctx.fillRect(18, 122, 220, 10);

  // Signature Nigerian horizontal iron burglary bars / louvres
  if (variant === 'burglary') {
    ctx.fillStyle = '#1d2228';
    for (let y = 38; y < 235; y += 26) {
      ctx.fillRect(18, y, 220, 4);
    }
    ctx.fillRect(72, 18, 4, 220);
    ctx.fillRect(180, 18, 4, 220);
  }

  // Subtle top rain-streak weathering under lintel
  const streak = ctx.createLinearGradient(0, 18, 0, 62);
  streak.addColorStop(0, 'rgba(0,0,0,0.45)');
  streak.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = streak;
  ctx.fillRect(18, 18, 220, 44);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeHouseNameplateTexture(text) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#efe6ce';
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = '#3b2c1a';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 502, 86);
  ctx.fillStyle = '#201810';
  ctx.font = '900 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default class NigerianBuildingSystem {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'phase2_nigerian_buildings';
    scene.add(this.group);

    this.lodNodes = [];
    this.buildingRegistry = [];
    this._mats = null;
    this._phTemplates = {};
    this._ownedDisposables = [];
    this._signIdx = 0;
  }

  async init() {
    // Load shared Phase 1 Poly Haven PBR textures + existing weathered local PBR textures
    const [yellowPlaster, corrugatedIron, tileFacade] = await Promise.all([
      assets.createPolyHavenPBRMaterial('yellow_plaster_02', { repeatX: 2.8, repeatY: 2.0, roughness: 0.90 }),
      assets.createPolyHavenPBRMaterial('corrugated_iron', { repeatX: 3.5, repeatY: 2.2, roughness: 0.56, metalness: 0.54 }),
      assets.createPolyHavenPBRMaterial('concrete_tile_facade', { repeatX: 2.6, repeatY: 2.6, roughness: 0.80, metalness: 0.05 }),
    ]);

    const winBurglaryTex = makeWindowCanvasTexture('burglary');
    const winModernTex = makeWindowCanvasTexture('modern');
    this._ownedDisposables.push(winBurglaryTex, winModernTex);

    // Authentic Lagos Mainland painted plaster palette built on Phase 1 Poly Haven `yellow_plaster_02`
    // (real 1024px weathered plaster normal + roughness detail — NO exposed medieval red brick!)
    const mkPaintedLagosPlaster = (hexColor, roughness = 0.90) => {
      const m = new THREE.MeshStandardMaterial({
        color: new THREE.Color(hexColor),
        normalMap: yellowPlaster.normalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: yellowPlaster.roughnessMap,
        roughness,
        metalness: 0.02,
      });
      this._ownedDisposables.push(m);
      return m;
    };

    const mkLocalTex = (baseKey, tint, rx = 2.4, ry = 2.0) => {
      const m = assets.createPBRMaterial(baseKey, { repeatX: rx, repeatY: ry, roughness: 0.90, tint });
      this._ownedDisposables.push(m);
      return m;
    };

    this._mats = {
      // Wall palette directly matched to Ojuelegba, Yaba, Mushin & Local Lagos Street photos
      plasterYellow: yellowPlaster,
      plasterCream: mkPaintedLagosPlaster('#ebe0c5', 0.89),
      plasterOchre: mkPaintedLagosPlaster('#d9b46e', 0.90),
      plasterPeach: mkPaintedLagosPlaster('#dfa98b', 0.90),
      plasterSage: mkPaintedLagosPlaster('#9fb299', 0.91),
      plasterTeal: mkPaintedLagosPlaster('#569499', 0.89),
      plasterGrey: mkLocalTex('concrete_wall', '#b5b0a6'),
      concreteTrim: mkLocalTex('concrete_wall', '#ddd8cd', 2, 1),
      concreteDark: mkLocalTex('concrete_wall', '#706e68', 2, 1),
      tileFacade,
      roofZinc: corrugatedIron,
      roofRusty: mkLocalTex('rusty_zinc', '#98674c', 3.2, 2.2),
      roofTerracotta: mkLocalTex('rusty_zinc', '#a85334', 3.4, 2.2),
      metalShutterFallback: mkLocalTex('metal_shutter', '#8c949c', 1.4, 1.4),
      windowBurglary: new THREE.MeshStandardMaterial({ map: winBurglaryTex, roughness: 0.35, metalness: 0.25 }),
      windowModern: new THREE.MeshStandardMaterial({ map: winModernTex, roughness: 0.16, metalness: 0.55 }),
      ironDark: new THREE.MeshStandardMaterial({ color: '#202429', roughness: 0.55, metalness: 0.72 }),
      gateBlue: new THREE.MeshStandardMaterial({ color: '#1d4d6b', roughness: 0.52, metalness: 0.58 }),
      gateGreen: new THREE.MeshStandardMaterial({ color: '#1f5737', roughness: 0.52, metalness: 0.55 }),
      gpTankBlack: new THREE.MeshStandardMaterial({ color: '#1a1d21', roughness: 0.42, metalness: 0.12 }),
      gpTankBlue: new THREE.MeshStandardMaterial({ color: '#134e8c', roughness: 0.38, metalness: 0.12 }),
      acWhite: new THREE.MeshStandardMaterial({ color: '#d7d5ce', roughness: 0.65, metalness: 0.2 }),
      dishGrey: new THREE.MeshStandardMaterial({ color: '#c4c7cb', roughness: 0.48, metalness: 0.4 }),
      shopInterior: new THREE.MeshStandardMaterial({ color: '#1a1816', roughness: 0.96 }),
      awningGreen: new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.78 }),
      awningRed: new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.78 }),
      awningBlue: new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.78 }),
    };

    this._ownedDisposables.push(
      this._mats.windowBurglary, this._mats.windowModern, this._mats.ironDark,
      this._mats.gateBlue, this._mats.gateGreen, this._mats.gpTankBlack,
      this._mats.gpTankBlue, this._mats.acWhite, this._mats.dishGrey,
      this._mats.shopInterior, this._mats.awningGreen, this._mats.awningRed, this._mats.awningBlue
    );

    // Preload clean Phase 1 Poly Haven models (reusing already-acquired Meshopt GLBs!)
    const [shutterRaw, utilRaw, lightRaw] = await Promise.all([
      assets.loadPolyHavenModel('rollershutter_door', { lod: 0 }).catch(() => null),
      assets.loadPolyHavenModel('utility_box_01', { lod: 0 }).catch(() => null),
      assets.loadPolyHavenModel('security_light', { lod: 0 }).catch(() => null),
    ]);

    // CRITICAL: Keep ONLY the clean metallic `rollershutter_door` mesh (strip the European graffiti sibling!)
    if (shutterRaw) {
      const cleanShutter = new THREE.Group();
      shutterRaw.updateMatrixWorld(true);
      shutterRaw.traverse((c) => {
        const nm = (c.name || '').toLowerCase();
        if (nm.includes('graffiti')) return;
        if (c.isMesh && !(c.parent?.name || '').toLowerCase().includes('graffiti')) {
          const clone = c.clone();
          clone.geometry = c.geometry;
          clone.position.set(0, 0, 0);
          clone.rotation.set(0, 0, 0);
          clone.scale.set(1, 1, 1);
          cleanShutter.add(clone);
        }
      });
      // Center cleanly on X/Z with bottom at y=0
      const bb = new THREE.Box3().setFromObject(cleanShutter);
      const center = new THREE.Vector3();
      bb.getCenter(center);
      cleanShutter.children.forEach((ch) => {
        ch.position.set(-center.x, -bb.min.y, -center.z);
      });
      this._phTemplates.cleanShutter = cleanShutter;
    }
    this._phTemplates.utilityBox = utilRaw;
    this._phTemplates.securityLight = lightRaw;
  }

  _nextShopSignMat() {
    const mat = assets.getShopSignMaterial(this._signIdx);
    this._signIdx++;
    return mat;
  }

  _addRooftopTank(parent, x, y, z, blue = false) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    // Welded angle-iron Nigerian overhead water tank stand
    const standH = 1.35;
    for (const sx of [-0.52, 0.52]) {
      for (const sz of [-0.52, 0.52]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, standH, 0.07), this._mats.ironDark);
        leg.position.set(sx, standH / 2, sz);
        g.add(leg);
      }
    }
    const plat = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.08, 1.24), this._mats.ironDark);
    plat.position.y = standH;
    g.add(plat);

    // Ribbed black/blue cylindrical GP plastic water tank
    const tankMat = blue ? this._mats.gpTankBlue : this._mats.gpTankBlack;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.56, 1.32, 14), tankMat);
    body.position.y = standH + 0.70;
    body.castShadow = true;
    g.add(body);
    // Horizontal structural ribs
    for (const ry of [0.35, 0.72, 1.08]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.555, 0.025, 6, 14), tankMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.y = standH + ry;
      g.add(rib);
    }
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.10, 10), tankMat);
    lid.position.y = standH + 1.40;
    g.add(lid);
    parent.add(g);
  }

  _addSatelliteDish(parent, x, y, z, rotY = 0.6) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 6), this._mats.ironDark);
    pole.position.y = 0.37;
    g.add(pole);
    const dish = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.36),
      this._mats.dishGrey
    );
    dish.position.set(0, 0.72, 0.14);
    dish.rotation.x = -Math.PI * 0.68;
    g.add(dish);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.44), this._mats.ironDark);
    arm.position.set(0, 0.74, 0.30);
    g.add(arm);
    parent.add(g);
  }

  _addACUnit(parent, x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.32), this._mats.acWhite);
    box.castShadow = true;
    g.add(box);
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 10), this._mats.ironDark);
    fan.rotation.x = Math.PI / 2;
    fan.position.set(-0.12, 0, 0.16);
    g.add(fan);
    // Steel L-brackets
    for (const bx of [-0.28, 0.28]) {
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.30), this._mats.ironDark);
      br.position.set(bx, -0.34, 0);
      g.add(br);
    }
    parent.add(g);
  }

  _addBalcony(parent, x, y, z, width = 3.2, depth = 1.15) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, depth), this._mats.concreteTrim);
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);

    // Concrete half-wall + Nigerian black iron balcony railing
    const lowWall = new THREE.Mesh(new THREE.BoxGeometry(width, 0.38, 0.12), this._mats.concreteTrim);
    lowWall.position.set(0, 0.28, depth / 2 - 0.06);
    g.add(lowWall);

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.05, 0.05), this._mats.ironDark);
    topRail.position.set(0, 1.02, depth / 2 - 0.06);
    g.add(topRail);

    const posts = Math.max(4, Math.round(width / 0.42));
    for (let i = 0; i <= posts; i++) {
      const px = -width / 2 + 0.08 + (i / posts) * (width - 0.16);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.56, 0.03), this._mats.ironDark);
      bar.position.set(px, 0.74, depth / 2 - 0.06);
      g.add(bar);
    }
    for (const sx of [-1, 1]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, depth), this._mats.ironDark);
      sideRail.position.set(sx * (width / 2 - 0.04), 1.02, 0);
      g.add(sideRail);
    }
    parent.add(g);
  }

  _addFramedWindow(parent, x, y, z, w = 1.45, h = 1.45, modern = false) {
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      modern ? this._mats.windowModern : this._mats.windowBurglary
    );
    pane.position.set(x, y, z + 0.04);
    parent.add(pane);

    // Concrete lintel & projecting rain drip sill
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.14, 0.20), this._mats.concreteTrim);
    lintel.position.set(x, y + h / 2 + 0.06, z + 0.08);
    parent.add(lintel);

    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.20, 0.10, 0.22), this._mats.concreteTrim);
    sill.position.set(x, y - h / 2 - 0.04, z + 0.09);
    parent.add(sill);
  }

  _addShopShutter(parent, x, y, z, width = 2.35, height = 2.35, useRealPolyHaven = true) {
    if (useRealPolyHaven && this._phTemplates.cleanShutter) {
      const clone = this._phTemplates.cleanShutter.clone(true);
      const bb = new THREE.Box3().setFromObject(clone);
      const sz = new THREE.Vector3();
      bb.getSize(sz);
      clone.scale.set(
        width / (sz.x || 1.5),
        height / (sz.y || 2.4),
        0.55
      );
      clone.position.set(x, y, z + 0.05);
      parent.add(clone);
    } else {
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.10), this._mats.metalShutterFallback);
      shutter.position.set(x, y + height / 2, z + 0.04);
      parent.add(shutter);
    }
  }

  _addPitchedRoof(parent, w, d, baseY, peakH, roofMat) {
    const roofG = new THREE.Group();
    roofG.position.y = baseY;
    const halfD = (d + 0.9) / 2;
    const slopeLen = Math.hypot(halfD, peakH);
    const angle = Math.atan2(peakH, halfD);

    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w + 1.0, 0.12, slopeLen + 0.15), roofMat);
      panel.position.set(0, peakH / 2, side * (halfD / 2));
      panel.rotation.x = side * angle;
      panel.castShadow = true;
      panel.receiveShadow = true;
      roofG.add(panel);
    }
    // Concrete gable triangle fill walls (left & right ends)
    const shape = new THREE.Shape();
    shape.moveTo(-d / 2, 0);
    shape.lineTo(d / 2, 0);
    shape.lineTo(0, peakH);
    shape.closePath();
    const gableGeo = new THREE.ShapeGeometry(shape);
    this._ownedDisposables.push(gableGeo);
    for (const sx of [-1, 1]) {
      const gWall = new THREE.Mesh(gableGeo, this._mats.concreteTrim);
      gWall.rotation.y = sx === 1 ? Math.PI / 2 : -Math.PI / 2;
      gWall.position.set(sx * (w / 2 - 0.02), 0, 0);
      roofG.add(gWall);
    }
    // Ridge flashing cap
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(w + 1.06, 0.14, 0.24), this._mats.concreteDark);
    ridge.position.y = peakH + 0.04;
    roofG.add(ridge);
    parent.add(roofG);
  }

  /**
   * Build any of the 6 authentic Lagos Mainland archetypes wrapped in a 3-tier THREE.LOD!
   */
  createBuilding({
    archetype = 'mainlandShopPlaza',
    x = 0,
    z = 0,
    rotY = 0,
    width = 12,
    depth = 9.5,
    floors = 3,
    wallMatKey = 'plasterYellow',
    roofMatKey = 'roofZinc',
    label = null,
    addPolyHavenProps = true,
  } = {}) {
    const lod = new THREE.LOD();
    lod.position.set(x, 0, z);
    lod.rotation.y = rotY;

    const wallMat = this._mats[wallMatKey] || this._mats.plasterYellow;
    const roofMat = this._mats[roofMatKey] || this._mats.roofZinc;
    const floorH = archetype === 'mushinShopRow' ? 3.2 : 3.15;
    const totalH = archetype === 'yabaHeritage'
      ? 6.6
      : archetype === 'compoundBungalow'
        ? 3.8
        : floors * floorH;

    // ── LOD0: FULL SCULPTED ARCHITECTURAL DETAIL (< 48m) ───────────────────
    const lod0 = new THREE.Group();
    if (archetype === 'yabaHeritage') {
      this._buildYabaHeritageLOD0(lod0, width, depth, wallMat, roofMat, label || 'OLUWOLE HOUSE');
    } else if (archetype === 'mainlandShopPlaza') {
      this._buildMainlandShopPlazaLOD0(lod0, width, depth, floors, floorH, wallMat, roofMat, addPolyHavenProps);
    } else if (archetype === 'surulereApartment') {
      this._buildSurulereApartmentLOD0(lod0, width, depth, floors, floorH, wallMat, roofMat);
    } else if (archetype === 'ikejaPlaza') {
      this._buildIkejaPlazaLOD0(lod0, width, depth, floors, floorH, addPolyHavenProps);
    } else if (archetype === 'mushinShopRow') {
      this._buildMushinShopRowLOD0(lod0, width, depth, wallMat, roofMat);
    } else if (archetype === 'compoundBungalow') {
      this._buildCompoundBungalowLOD0(lod0, width, depth, wallMat, roofMat);
    }

    // ── LOD1: SIMPLIFIED MID-DISTANCE SHELL (85m – 155m) — keeps pitched roof & floor trim! ──
    const lod1 = new THREE.Group();
    const midBody = new THREE.Mesh(new THREE.BoxGeometry(width, totalH, depth), wallMat);
    midBody.position.y = totalH / 2;
    midBody.castShadow = false;
    midBody.receiveShadow = true;
    lod1.add(midBody);
    this._addPitchedRoof(lod1, width, depth, totalH, 1.5, roofMat);
    const midBand = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.32, depth + 0.16), this._mats.concreteTrim);
    midBand.position.set(0, 3.2, 0);
    lod1.add(midBand);

    // ── LOD2: ULTRA-LEAN FAR SILHOUETTE (> 155m) ───────────────────────────
    const lod2 = new THREE.Group();
    const farBox = new THREE.Mesh(new THREE.BoxGeometry(width, totalH + 0.8, depth), wallMat);
    farBox.position.y = (totalH + 0.8) / 2;
    lod2.add(farBox);

    // Collapse modular architectural parts per material into fast Android batched meshes!
    batchStaticMeshes(lod0);
    batchStaticMeshes(lod1);

    lod.addLevel(lod0, 0);
    lod.addLevel(lod1, 85);
    lod.addLevel(lod2, 155);
    lod.userData = { archetype, width, depth, totalH, baseLod1: 85, baseLod2: 155 };

    this.group.add(lod);
    this.lodNodes.push(lod);
    this.buildingRegistry.push({ archetype, x, z, width, depth, floors, lod });
    return lod;
  }

  /** Archetype 1: Inspired directly by yaba_arch.jpg ("Oluwole House") */
  _buildYabaHeritageLOD0(g, w, d, wallMat, roofMat, houseName) {
    const h = 6.5;
    // Raised concrete plinth & steps
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.42, d + 0.6), this._mats.concreteDark);
    plinth.position.y = 0.21;
    plinth.receiveShadow = true;
    g.add(plinth);

    // Main 2-storey plastered body
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = 0.42 + h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Signature crisp white vertical Afro-Brazilian/colonial corner pilasters + mid stringcourse
    for (const sx of [-1, 0.08, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.42, h + 0.1, 0.26), this._mats.concreteTrim);
      pil.position.set(sx * (w / 2 - 0.16), 0.42 + h / 2, d / 2 + 0.06);
      g.add(pil);
    }
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.26, d + 0.35), this._mats.concreteTrim);
    cornice.position.y = 3.65;
    g.add(cornice);

    // Upper left recessed veranda balcony with ornate black ironwork railing (like yaba_arch.jpg!)
    this._addBalcony(g, -w * 0.22, 3.72, d / 2 + 0.42, w * 0.46, 0.96);

    // Ground & upper windows with Nigerian burglary bars
    this._addFramedWindow(g, -w * 0.28, 2.05, d / 2, 1.55, 1.55, false);
    this._addFramedWindow(g, w * 0.26, 2.05, d / 2, 1.85, 1.55, false);
    this._addFramedWindow(g, -w * 0.24, 5.15, d / 2, 1.65, 1.55, false);
    this._addFramedWindow(g, w * 0.26, 5.15, d / 2, 1.80, 1.60, false);

    // Classic nameplate plaque ("OLUWOLE HOUSE" / "YABA VILLA")
    const plateTex = makeHouseNameplateTexture(houseName);
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.72 });
    this._ownedDisposables.push(plateTex, plateMat);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.56, 0.08), plateMat);
    plate.position.set(w * 0.25, 3.82, d / 2 + 0.14);
    g.add(plate);

    // Terracotta pitched roof + front right pediment gable (exact silhouette of yaba_arch.jpg!)
    this._addPitchedRoof(g, w, d, 0.42 + h, 2.25, roofMat);

    const gableShape = new THREE.Shape();
    gableShape.moveTo(-w * 0.26, 0);
    gableShape.lineTo(w * 0.26, 0);
    gableShape.lineTo(0, 1.95);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.45, bevelEnabled: false });
    this._ownedDisposables.push(gableGeo);
    const frontGable = new THREE.Mesh(gableGeo, wallMat);
    frontGable.position.set(w * 0.24, 0.42 + h, d / 2 - 0.18);
    g.add(frontGable);

    // Gable roof trim edges
    for (const s of [-1, 1]) {
      const barge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.34, 0.16, 0.65), this._mats.concreteDark);
      barge.position.set(w * 0.24 + s * w * 0.135, 0.42 + h + 1.0, d / 2 + 0.08);
      barge.rotation.z = -s * 0.62;
      g.add(barge);
    }

    this._addACUnit(g, -w / 2 - 0.16, 4.9, 1.0);
    this._addSatelliteDish(g, -w * 0.32, 0.42 + h + 0.4, -d * 0.25, 0.5);
  }

  /** Archetype 2: Mixed Commercial & Residential Mainland Shop Plaza (Ojuelegba / Mushin / Yaba) */
  _buildMainlandShopPlazaLOD0(g, w, d, floors, floorH, wallMat, roofMat, addPolyHavenProps) {
    const totalH = floors * floorH;
    const arcadeDepth = 1.65;

    // Ground floor recessed commercial shop wall + concrete sidewalk colonnade pillars
    const groundBack = new THREE.Mesh(
      new THREE.BoxGeometry(w, floorH, d - arcadeDepth),
      wallMat
    );
    groundBack.position.set(0, floorH / 2, -arcadeDepth / 2);
    groundBack.castShadow = true;
    groundBack.receiveShadow = true;
    g.add(groundBack);

    // Sidewalk step-up slab under shop arcade
    const step = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.20, d + 0.2), this._mats.concreteDark);
    step.position.y = 0.10;
    step.receiveShadow = true;
    g.add(step);

    // Front concrete arcade columns
    const shopCount = Math.max(2, Math.floor(w / 3.8));
    for (let i = 0; i <= shopCount; i++) {
      const px = -w / 2 + 0.24 + (i / shopCount) * (w - 0.48);
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, floorH, 0.42), this._mats.concreteTrim);
      col.position.set(px, floorH / 2, d / 2 - 0.21);
      col.castShadow = true;
      g.add(col);
    }

    // Shop bay roller shutters (real Phase 1 clean Poly Haven `rollershutter_door`!) + Nigerian fascia signboards
    const bayW = (w - 0.6) / shopCount;
    for (let i = 0; i < shopCount; i++) {
      const bx = -w / 2 + 0.3 + (i + 0.5) * bayW;
      this._addShopShutter(g, bx, 0.20, d / 2 - arcadeDepth, Math.min(2.6, bayW - 0.55), 2.38, addPolyHavenProps && i % 2 === 0);

      // Painted Nigerian commercial signboard mounted on arcade fascia beam
      const signMat = this._nextShopSignMat();
      const sign = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.22, 0.88, 0.14), signMat);
      sign.position.set(bx, floorH + 0.12, d / 2 + 0.10);
      sign.castShadow = true;
      g.add(sign);
    }

    // Upper residential/office floors overhanging the ground-floor veranda
    if (floors > 1) {
      const upperH = (floors - 1) * floorH;
      const upperBody = new THREE.Mesh(new THREE.BoxGeometry(w, upperH, d), wallMat);
      upperBody.position.set(0, floorH + upperH / 2, 0);
      upperBody.castShadow = true;
      upperBody.receiveShadow = true;
      g.add(upperBody);

      for (let f = 1; f < floors; f++) {
        const fy = f * floorH;
        // Concrete floor slab band
        const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.22, d + 0.24), this._mats.concreteTrim);
        band.position.y = fy;
        g.add(band);

        // Alternate recessed balconies & framed burglary-bar windows across bays
        for (let i = 0; i < shopCount; i++) {
          const bx = -w / 2 + 0.3 + (i + 0.5) * bayW;
          if ((i + f) % 2 === 0) {
            this._addBalcony(g, bx, fy + 0.08, d / 2 + 0.52, Math.min(3.1, bayW - 0.3), 1.05);
            this._addFramedWindow(g, bx, fy + 1.65, d / 2, 1.35, 1.50, false);
          } else {
            this._addFramedWindow(g, bx, fy + 1.65, d / 2, 1.55, 1.40, false);
            if (f === 1) this._addACUnit(g, bx + 0.85, fy + 0.72, d / 2 + 0.18);
          }
        }
      }
    }

    // Real Phase 1 Poly Haven `security_light` + `utility_box_01` mounted on exterior!
    if (addPolyHavenProps && this._phTemplates.securityLight) {
      const lamp = this._phTemplates.securityLight.clone(true);
      lamp.scale.setScalar(1.15);
      lamp.position.set(0, floorH + 0.72, d / 2 + 0.18);
      g.add(lamp);
    }
    if (addPolyHavenProps && this._phTemplates.utilityBox) {
      const ubox = this._phTemplates.utilityBox.clone(true);
      ubox.scale.setScalar(1.0);
      ubox.position.set(w / 2 + 0.22, 1.35, d / 2 - 1.4);
      ubox.rotation.y = Math.PI / 2;
      g.add(ubox);
    }

    // Pitched weathered corrugated zinc roof + rooftop water tank & satellite dish
    this._addPitchedRoof(g, w, d, totalH, 1.85, roofMat);
    this._addRooftopTank(g, -w * 0.32, totalH + 0.1, -d * 0.25, false);
    this._addSatelliteDish(g, w * 0.34, totalH + 0.2, d * 0.15, -0.7);
  }

  /** Archetype 3: 3–4 Storey Surulere / Yaba Concrete Residential Apartment Block */
  _buildSurulereApartmentLOD0(g, w, d, floors, floorH, wallMat, roofMat) {
    const totalH = floors * floorH;
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.36, d + 0.3), this._mats.concreteDark);
    base.position.y = 0.18;
    base.receiveShadow = true;
    g.add(base);

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, totalH, d), wallMat);
    body.position.y = 0.36 + totalH / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Central projecting vertical staircase core with stacked ventilation windows (classic Lagos flats!)
    const stairW = 2.6;
    const stairTower = new THREE.Mesh(new THREE.BoxGeometry(stairW, totalH + 1.4, 1.15), this._mats.concreteTrim);
    stairTower.position.set(0, 0.36 + (totalH + 1.4) / 2, d / 2 + 0.42);
    stairTower.castShadow = true;
    g.add(stairTower);

    // Entrance canopy & metal gate door at ground floor of staircase
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 1.5), this._mats.concreteDark);
    canopy.position.set(0, 2.85, d / 2 + 1.35);
    g.add(canopy);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.35, 0.12), this._mats.gateBlue);
    door.position.set(0, 1.54, d / 2 + 1.0);
    g.add(door);

    // Stacked cantilevered balconies flanking the central stair core on both left & right wings
    for (let f = 0; f < floors; f++) {
      const fy = 0.36 + f * floorH;
      if (f > 0) {
        this._addBalcony(g, -w * 0.31, fy + 0.05, d / 2 + 0.56, w * 0.34, 1.12);
        this._addBalcony(g, w * 0.31, fy + 0.05, d / 2 + 0.56, w * 0.34, 1.12);
        this._addFramedWindow(g, 0, fy + 1.6, d / 2 + 1.0, 1.25, 1.55, false);
      }
      this._addFramedWindow(g, -w * 0.31, fy + 1.65, d / 2, 1.65, 1.45, false);
      this._addFramedWindow(g, w * 0.31, fy + 1.65, d / 2, 1.65, 1.45, false);
      if (f >= 1 && f <= 2) {
        this._addACUnit(g, -w * 0.44, fy + 0.85, d / 2 + 0.18);
        this._addACUnit(g, w * 0.44, fy + 0.85, d / 2 + 0.18);
      }
    }

    // Parapet concrete roof deck + dual overhead GP plastic water tanks + satellite dishes
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.85, d + 0.3), this._mats.concreteTrim);
    parapet.position.y = 0.36 + totalH + 0.42;
    g.add(parapet);
    this._addPitchedRoof(g, w - 0.5, d - 0.5, 0.36 + totalH + 0.25, 1.35, roofMat);

    this._addRooftopTank(g, -w * 0.28, 0.36 + totalH + 0.78, -d * 0.15, false);
    this._addRooftopTank(g, w * 0.28, 0.36 + totalH + 0.78, -d * 0.15, true);
    this._addSatelliteDish(g, 0, 0.36 + totalH + 1.75, d / 2 + 0.35, 0.35);
  }

  /** Archetype 4: Computer Village / Ikeja Commercial Plaza (uses Phase 1 `concrete_tile_facade`) */
  _buildIkejaPlazaLOD0(g, w, d, floors, floorH, addPolyHavenProps) {
    const totalH = floors * floorH;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, totalH, d), this._mats.tileFacade);
    body.position.y = totalH / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Concrete horizontal cornice bands & vertical frame pilasters
    for (let f = 1; f <= floors; f++) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.28, d + 0.3), this._mats.concreteTrim);
      band.position.y = f * floorH;
      g.add(band);
    }

    const bays = Math.max(3, Math.floor(w / 3.5));
    const bayW = (w - 0.8) / bays;
    for (let i = 0; i < bays; i++) {
      const bx = -w / 2 + 0.4 + (i + 0.5) * bayW;
      // Ground floor retail storefront (shutter + dark glass entrance)
      if (i === 1) {
        const glass = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.35, 2.5, 0.15), this._mats.windowModern);
        glass.position.set(bx, 1.35, d / 2 + 0.04);
        g.add(glass);
      } else {
        this._addShopShutter(g, bx, 0.10, d / 2, Math.min(2.5, bayW - 0.4), 2.45, addPolyHavenProps && i === 0);
      }

      // Colorful Nigerian tech/retail signboard + fabric awning
      const signMat = this._nextShopSignMat();
      const sign = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.2, 0.85, 0.16), signMat);
      sign.position.set(bx, floorH + 0.18, d / 2 + 0.14);
      g.add(sign);

      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(bayW - 0.15, 0.08, 1.15),
        i % 2 === 0 ? this._mats.awningBlue : this._mats.awningRed
      );
      awning.position.set(bx, 2.75, d / 2 + 0.56);
      awning.rotation.x = 0.28;
      g.add(awning);

      // Upper office modern glazed windows + AC units
      for (let f = 1; f < floors; f++) {
        this._addFramedWindow(g, bx, f * floorH + 1.65, d / 2, bayW - 0.75, 1.55, true);
      }
      this._addACUnit(g, bx + 0.75, floorH + 0.65, d / 2 + 0.18);
    }

    // Rooftop parapet & billboard frame
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.9, d + 0.35), this._mats.concreteDark);
    parapet.position.y = totalH + 0.45;
    g.add(parapet);
    this._addRooftopTank(g, -w * 0.32, totalH + 0.85, -d * 0.2, false);
  }

  /** Archetype 5: Mushin / Oshodi 1-Storey Dense Roadside Market Shop Row */
  _buildMushinShopRowLOD0(g, w, d, wallMat, roofMat) {
    const h = 3.15;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.28, d + 1.8), this._mats.concreteDark);
    plinth.position.set(0, 0.14, 0.65);
    plinth.receiveShadow = true;
    g.add(plinth);

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = 0.28 + h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Deep sloped rusted zinc market awning overhanging sidewalk by 2.2m!
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.9, 0.12, d + 3.0), roofMat);
    roof.position.set(0, h + 0.52, 1.05);
    roof.rotation.x = 0.18;
    roof.castShadow = true;
    roof.receiveShadow = true;
    g.add(roof);

    // Steel/timber roof support posts along the front overhang
    const bays = Math.max(3, Math.floor(w / 3.4));
    const bayW = w / bays;
    for (let i = 0; i <= bays; i++) {
      const px = -w / 2 + i * bayW;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, h - 0.1, 6), this._mats.ironDark);
      post.position.set(px, 0.28 + (h - 0.1) / 2, d / 2 + 1.75);
      post.castShadow = true;
      g.add(post);
    }

    for (let i = 0; i < bays; i++) {
      const bx = -w / 2 + (i + 0.5) * bayW;
      // Alternate open dark market shop doorway & closed corrugated shutter
      if (i % 2 === 0) {
        const opening = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.65, 2.35, 0.14), this._mats.shopInterior);
        opening.position.set(bx, 1.45, d / 2 + 0.02);
        g.add(opening);
        // Half-rolled metal shutter hood above doorway
        const hood = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.55, 0.42, 0.26), this._mats.metalShutterFallback);
        hood.position.set(bx, 2.75, d / 2 + 0.08);
        g.add(hood);
      } else {
        this._addShopShutter(g, bx, 0.28, d / 2, Math.min(2.4, bayW - 0.55), 2.4, i === 1);
      }

      const signMat = this._nextShopSignMat();
      const sign = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.28, 0.68, 0.10), signMat);
      sign.position.set(bx, h + 0.18, d / 2 + 1.92);
      g.add(sign);
    }
  }

  /** Archetype 6: Gated Lagos Residential Compound (Perimeter Block Wall + Steel Gate + Bungalow) */
  _buildCompoundBungalowLOD0(g, w, d, wallMat, roofMat) {
    const wallH = 2.35;
    const fenceMat = this._mats.plasterGrey;

    // Front perimeter wall split for a 4.2m sliding steel security gate
    const leftLen = (w - 4.2) / 2;
    for (const sx of [-1, 1]) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(leftLen, wallH, 0.28), fenceMat);
      seg.position.set(sx * (2.1 + leftLen / 2), wallH / 2, d / 2);
      seg.castShadow = true;
      seg.receiveShadow = true;
      g.add(seg);

      // Gate concrete pier with cap
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.46, wallH + 0.35, 0.46), this._mats.concreteTrim);
      pier.position.set(sx * 2.15, (wallH + 0.35) / 2, d / 2);
      g.add(pier);
    }

    // Side & back perimeter walls
    for (const sx of [-1, 1]) {
      const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.26, wallH, d), fenceMat);
      sideW.position.set(sx * (w / 2), wallH / 2, 0);
      sideW.castShadow = true;
      g.add(sideW);
    }

    // Sliding corrugated steel Nigerian compound security gate
    const gate = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.25, 0.12), this._mats.gateGreen);
    gate.position.set(0, 1.15, d / 2);
    gate.castShadow = true;
    g.add(gate);

    // Small security gatehouse tucked right inside left pier
    const guardHouse = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.75, 2.4), wallMat);
    guardHouse.position.set(-w / 2 + 1.5, 1.38, d / 2 - 1.5);
    guardHouse.castShadow = true;
    g.add(guardHouse);
    const ghRoof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 2.8), roofMat);
    ghRoof.position.set(-w / 2 + 1.5, 2.86, d / 2 - 1.5);
    ghRoof.rotation.x = 0.14;
    g.add(ghRoof);

    // Main compound bungalow set back inside perimeter wall
    const bw = w - 2.6;
    const bd = d * 0.56;
    const bh = 3.55;
    const house = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), wallMat);
    house.position.set(0.4, bh / 2, -d * 0.14);
    house.castShadow = true;
    house.receiveShadow = true;
    g.add(house);

    this._addFramedWindow(g, -bw * 0.26 + 0.4, 1.85, -d * 0.14 + bd / 2, 1.6, 1.4, false);
    this._addFramedWindow(g, bw * 0.26 + 0.4, 1.85, -d * 0.14 + bd / 2, 1.6, 1.4, false);
    this._addPitchedRoof(g, bw, bd, bh, 1.9, roofMat);

    // Elevated steel GP water tank tower visible over the compound fence (signature Lagos skyline!)
    this._addRooftopTank(g, w / 2 - 1.4, 2.4, -d * 0.25, false);
    const tallStand = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.4, 1.1), this._mats.ironDark);
    tallStand.position.set(w / 2 - 1.4, 1.2, -d * 0.25);
    g.add(tallStand);
  }

  /**
   * Populate all 5 interconnected Lagos Mainland zones around the roads & Ojuelegba bridge!
   */
  populateLagosMainlandDistrict() {
    // ── ZONE B: COMMERCIAL STREET (North side of Main Arterial, z = -19..-23, facing South +Z) ──
    this.createBuilding({ archetype: 'mainlandShopPlaza', x: -64, z: -19.5, rotY: 0, width: 14, depth: 9.5, floors: 3, wallMatKey: 'plasterYellow', roofMatKey: 'roofZinc' });
    this.createBuilding({ archetype: 'ikejaPlaza',        x: -47, z: -19.5, rotY: 0, width: 14, depth: 10,  floors: 3, wallMatKey: 'tileFacade',    roofMatKey: 'roofZinc' });
    this.createBuilding({ archetype: 'mainlandShopPlaza', x: -33, z: -19.5, rotY: 0, width: 11, depth: 9,   floors: 2, wallMatKey: 'plasterPeach',  roofMatKey: 'roofRusty' });
    // East of Ojuelegba flyover (x = +14..+74)
    this.createBuilding({ archetype: 'mainlandShopPlaza', x:  18, z: -19.5, rotY: 0, width: 14, depth: 9.5, floors: 3, wallMatKey: 'plasterOchre',  roofMatKey: 'roofRusty' });
    this.createBuilding({ archetype: 'surulereApartment', x:  35, z: -20.5, rotY: 0, width: 15, depth: 10.5,floors: 4, wallMatKey: 'plasterYellow', roofMatKey: 'roofZinc' });
    this.createBuilding({ archetype: 'ikejaPlaza',        x:  53, z: -19.5, rotY: 0, width: 15, depth: 10,  floors: 3, wallMatKey: 'tileFacade',    roofMatKey: 'roofZinc' });
    this.createBuilding({ archetype: 'mainlandShopPlaza', x:  70, z: -19.5, rotY: 0, width: 13, depth: 9.5, floors: 2, wallMatKey: 'plasterCream',  roofMatKey: 'roofTerracotta' });

    // ── ZONE A: YABA / SURULERE RESIDENTIAL NEIGHBOURHOOD (South-West, x = -72..-27, z = +19..+54) ──
    // Signature Yaba Heritage House right along the main residential frontage (facing North -Z toward street!)
    this.createBuilding({ archetype: 'yabaHeritage',      x: -36, z: 20.5, rotY: Math.PI, width: 12.5, depth: 9.5, floors: 2, wallMatKey: 'plasterCream',  roofMatKey: 'roofTerracotta', label: 'OLUWOLE HOUSE' });
    this.createBuilding({ archetype: 'surulereApartment', x: -53, z: 21.0, rotY: Math.PI, width: 14.5, depth: 10.5,floors: 3, wallMatKey: 'plasterTeal',   roofMatKey: 'roofZinc' });
    this.createBuilding({ archetype: 'compoundBungalow',  x: -70, z: 22.0, rotY: Math.PI, width: 14.5, depth: 13.0,floors: 1, wallMatKey: 'plasterPeach',  roofMatKey: 'roofTerracotta' });
    // Second residential row deeper inside Yaba/Surulere (facing the cross-street & compound lane)
    this.createBuilding({ archetype: 'surulereApartment', x: -34, z: 38.0, rotY: Math.PI / 2, width: 14, depth: 10, floors: 3, wallMatKey: 'plasterYellow', roofMatKey: 'roofRusty' });
    this.createBuilding({ archetype: 'compoundBungalow',  x: -54, z: 40.0, rotY: Math.PI,     width: 15, depth: 13, floors: 1, wallMatKey: 'plasterSage',   roofMatKey: 'roofZinc' });
    this.createBuilding({ archetype: 'yabaHeritage',      x: -34, z: 54.0, rotY: Math.PI / 2, width: 12, depth: 9,  floors: 2, wallMatKey: 'plasterOchre',  roofMatKey: 'roofTerracotta', label: 'YABA VILLA' });

    // ── ZONE D: MUSHIN / OSHODI MARKET ENVIRONMENT (South-East, x = +12..+74, z = +18..+52) ──
    this.createBuilding({ archetype: 'mushinShopRow',     x:  21, z: 18.8, rotY: Math.PI, width: 16, depth: 7.5, floors: 1, wallMatKey: 'plasterOchre',  roofMatKey: 'roofRusty' });
    this.createBuilding({ archetype: 'mushinShopRow',     x:  53, z: 18.8, rotY: Math.PI, width: 17, depth: 7.5, floors: 1, wallMatKey: 'plasterYellow', roofMatKey: 'roofZinc' });
    this.createBuilding({ archetype: 'mainlandShopPlaza', x:  22, z: 38.5, rotY: Math.PI, width: 15, depth: 9.5, floors: 3, wallMatKey: 'plasterSage',   roofMatKey: 'roofRusty' });
    this.createBuilding({ archetype: 'mainlandShopPlaza', x:  55, z: 38.5, rotY: Math.PI, width: 16, depth: 9.5, floors: 2, wallMatKey: 'plasterPeach',  roofMatKey: 'roofRusty' });

    // ── ZONE E: URBAN BACKSTREETS (North behind Commercial Street, z = -54..-34) ──
    this.createBuilding({ archetype: 'surulereApartment', x: -56, z: -53.5, rotY: 0, width: 15, depth: 10, floors: 3, wallMatKey: 'plasterGrey',   roofMatKey: 'roofRusty' });
    this.createBuilding({ archetype: 'compoundBungalow',  x: -36, z: -54.5, rotY: 0, width: 14, depth: 12, floors: 1, wallMatKey: 'plasterOchre',  roofMatKey: 'roofZinc' });
    this.createBuilding({ archetype: 'surulereApartment', x:  22, z: -53.5, rotY: 0, width: 15, depth: 10, floors: 4, wallMatKey: 'plasterTeal',   roofMatKey: 'roofRusty' });
    this.createBuilding({ archetype: 'mainlandShopPlaza', x:  44, z: -53.5, rotY: 0, width: 15, depth: 9.5,floors: 2, wallMatKey: 'plasterCream',  roofMatKey: 'roofZinc' });

    // ── SURROUNDING MAINLAND HORIZON CONTINUITY RING (eliminates bare edges in backstreet/aerial views!) ──
    const horizonGroup = new THREE.Group();
    const horizonSpecs = [
      [-86, -42, 16, 10, 9.5, 'plasterCream', 'roofRusty'],
      [-86,  42, 16, 11, 10.0, 'plasterYellow', 'roofZinc'],
      [ 86, -42, 16, 10, 9.5, 'plasterPeach', 'roofRusty'],
      [ 86,  38, 16, 10, 8.5, 'plasterOchre', 'roofTerracotta'],
      [-64, -76, 20, 11, 10.5, 'plasterSage', 'roofRusty'],
      [-26, -78, 18, 10, 9.5, 'plasterCream', 'roofZinc'],
      [ 36, -78, 22, 11, 11.0, 'plasterOchre', 'roofRusty'],
      [ 66, -74, 18, 10, 9.0, 'plasterTeal', 'roofZinc'],
      [-64,  68, 20, 11, 9.5, 'plasterPeach', 'roofTerracotta'],
      [ 36,  66, 20, 11, 10.0, 'plasterYellow', 'roofRusty'],
      [ 66,  64, 18, 10, 8.5, 'plasterCream', 'roofZinc'],
    ];
    for (const [hx, hz, hw, hd, hh, wm, rm] of horizonSpecs) {
      const hUnit = new THREE.Group();
      hUnit.position.set(hx, 0, hz);
      const b = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), this._mats[wm] || this._mats.plasterCream);
      b.position.set(0, hh / 2, 0);
      hUnit.add(b);
      this._addPitchedRoof(hUnit, hw, hd, hh, 1.5, this._mats[rm] || this._mats.roofRusty);
      horizonGroup.add(hUnit);
    }
    batchStaticMeshes(horizonGroup, { castShadowDefault: false, receiveShadowDefault: true });
    this.group.add(horizonGroup);
  }

  applyLodBias(lodBias = 1.0) {
    for (const lod of this.lodNodes) {
      if (lod.levels[1]) lod.levels[1].distance = (lod.userData.baseLod1 || 48) * lodBias;
      if (lod.levels[2]) lod.levels[2].distance = (lod.userData.baseLod2 || 110) * lodBias;
    }
  }

  updateLODs(camera) {
    const counts = { lod0: 0, lod1: 0, lod2: 0 };
    for (const lod of this.lodNodes) {
      lod.update(camera);
      const lvl = lod.getCurrentLevel();
      if (lvl === 0) counts.lod0++;
      else if (lvl === 1) counts.lod1++;
      else counts.lod2++;
    }
    return counts;
  }

  dispose() {
    for (const d of this._ownedDisposables) d.dispose?.();
    assets.disposeObject3D(this.group, { disposeSharedTextures: false });
    this.scene.remove(this.group);
  }
}
