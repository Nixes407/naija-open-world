import * as THREE from 'three';
import assets from '../../core/AssetManager.js';
import { batchStaticMeshes25 } from '../systems/VertexBatcher25.js';

/**
 * MainlandRoadSystem25.js (Phase 2.5 — Refined Lagos Mainland Roads, Drainage, Crosswalk & Flyover)
 * ---------------------------------------------------------------------------
 * Incremental upgrade over Phase 2:
 *  - Painted weathered Lagos zebra crosswalk at the Yaba signalized junction
 *    (synced with safe pedestrian road-crossing AI in NigerianNPCSystem25).
 *  - Deeper open concrete drainage gutters with curb storm-inlet lips, bridge
 *    slabs & cast-iron grates.
 *  - Reinforced Ojuelegba concrete flyover with expansion-joint bands,
 *    drip ledges, rainwater weathering streaks & civic Lagos murals.
 *  - Vertex-color + per-material static batching (`batchStaticMeshes25`)
 *    cutting road/flyover draw calls to ~12 total for Android phones.
 */

function makeLagosMuralTexture(labelTop = 'CLEANER LAGOS', labelSub = 'OJUELEGBA · MAINLAND') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 410);
  grad.addColorStop(0, '#49852b');
  grad.addColorStop(0.65, '#356a1e');
  grad.addColorStop(1, '#244b15');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 410);

  // Concrete top water-drip staining from bridge deck above
  const topGrime = ctx.createLinearGradient(0, 0, 0, 68);
  topGrime.addColorStop(0, 'rgba(26,24,20,0.55)');
  topGrime.addColorStop(1, 'rgba(26,24,20,0)');
  ctx.fillStyle = topGrime;
  ctx.fillRect(0, 0, 512, 68);

  // Civic golden emblem ring
  ctx.fillStyle = '#e5b51f';
  ctx.beginPath();
  ctx.arc(256, 212, 114, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#285217';
  ctx.beginPath();
  ctx.arc(256, 212, 88, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f8f4dc';
  ctx.font = '900 42px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(labelTop, 256, 204);
  ctx.fillStyle = '#ffd54f';
  ctx.font = 'bold 23px Inter, Arial, sans-serif';
  ctx.fillText(labelSub, 256, 242);

  // Subtle vertical rainwater concrete streaks
  ctx.fillStyle = 'rgba(20, 18, 14, 0.14)';
  for (let i = 0; i < 32; i++) {
    const sx = (i * 17 + 9) % 512;
    ctx.fillRect(sx, 0, 3 + (i % 6) * 2, 410);
  }

  // Authentic Ojuelegba yellow & black diagonal hazard curb base
  ctx.fillStyle = '#e2b216';
  ctx.fillRect(0, 410, 512, 102);
  ctx.fillStyle = '#191b1e';
  for (let x = -120; x < 640; x += 56) {
    ctx.beginPath();
    ctx.moveTo(x, 512);
    ctx.lineTo(x + 28, 512);
    ctx.lineTo(x + 64, 410);
    ctx.lineTo(x + 36, 410);
    ctx.closePath();
    ctx.fill();
  }

  const grime = ctx.createLinearGradient(0, 434, 0, 512);
  grime.addColorStop(0, 'rgba(38,30,22,0)');
  grime.addColorStop(1, 'rgba(28,22,18,0.72)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 434, 512, 78);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeMedianStripeTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#dfb31a' : '#23262a';
    ctx.fillRect(i * 64, 0, 64, 64);
  }
  ctx.fillStyle = 'rgba(42,35,28,0.34)';
  ctx.fillRect(0, 40, 256, 24);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 1);
  return tex;
}

function makeAsphaltMarkingTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = 'rgba(235, 230, 214, 0.74)';
  ctx.fillRect(36, 54, 175, 16);
  ctx.fillRect(290, 54, 175, 16);
  ctx.fillStyle = 'rgba(20, 20, 22, 0.28)';
  ctx.fillRect(92, 54, 34, 16);
  ctx.fillRect(352, 54, 42, 16);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(22, 1);
  return tex;
}

function makeZebraCrosswalkTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 512);
  for (let y = 14; y < 498; y += 44) {
    ctx.fillStyle = 'rgba(236, 232, 218, 0.78)';
    ctx.fillRect(10, y, 108, 24);
    // Tyre wear streaks across crosswalk stripes
    ctx.fillStyle = 'rgba(28, 30, 32, 0.24)';
    ctx.fillRect(24, y, 22, 24);
    ctx.fillRect(78, y, 22, 24);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default class MainlandRoadSystem25 {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'phase25_mainland_roads_and_flyover';
    scene.add(this.group);
    this._ownedDisposables = [];
  }

  async build() {
    const [asphaltMain, asphaltDeck, sidewalkMat] = await Promise.all([
      assets.createPolyHavenPBRMaterial('asphalt_04', { repeatX: 28, repeatY: 3.4, roughness: 0.87, metalness: 0.03 }),
      assets.createPolyHavenPBRMaterial('asphalt_04', { repeatX: 2.2, repeatY: 22, roughness: 0.86, metalness: 0.03 }),
      assets.createPolyHavenPBRMaterial('herringbone_concrete_tile_03', { repeatX: 34, repeatY: 1.8, roughness: 0.88, metalness: 0.02 }),
    ]);
    asphaltMain.color.set('#50545b');
    asphaltDeck.color.set('#60646b');
    sidewalkMat.color.set('#bab4a7');

    const lateriteMat = assets.createPBRMaterial('laterite_road', { repeatX: 26, repeatY: 26, roughness: 0.96, tint: '#b48f6c' });
    const backstreetMat = assets.createPBRMaterial('road_damaged', { repeatX: 2.2, repeatY: 18, roughness: 0.94, tint: '#928d85' });
    const concreteMat = assets.createPBRMaterial('concrete_wall', { repeatX: 3, repeatY: 2, roughness: 0.90, tint: '#c5bfb5' });
    const concreteDarkMat = assets.createPBRMaterial('concrete_wall', { repeatX: 2, repeatY: 2, roughness: 0.93, tint: '#797670' });
    const gutterWaterMat = new THREE.MeshStandardMaterial({ color: '#242923', roughness: 0.18, metalness: 0.18 });
    const potholeMat = new THREE.MeshStandardMaterial({ color: '#2a2a28', roughness: 0.96 });
    const puddleMat = new THREE.MeshStandardMaterial({ color: '#1b2026', roughness: 0.05, metalness: 0.55, transparent: true, opacity: 0.46 });
    const grateMat = new THREE.MeshStandardMaterial({ color: '#35373a', roughness: 0.68, metalness: 0.68 });
    const expansionJointMat = new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.88 });

    const medianTex = makeMedianStripeTexture();
    const medianMat = new THREE.MeshStandardMaterial({ map: medianTex, roughness: 0.85 });
    const laneTex = makeAsphaltMarkingTexture();
    const laneMat = new THREE.MeshStandardMaterial({ map: laneTex, transparent: true, depthWrite: false, roughness: 0.9 });
    const zebraTex = makeZebraCrosswalkTexture();
    const zebraMat = new THREE.MeshStandardMaterial({ map: zebraTex, transparent: true, depthWrite: false, roughness: 0.88 });
    const muralTex1 = makeLagosMuralTexture('CLEANER LAGOS', 'OJUELEGBA · YABA');
    const muralTex2 = makeLagosMuralTexture('LAGOS MAINLAND', 'DRIVE SAFE · NO ONE-WAY');
    const muralMat1 = new THREE.MeshStandardMaterial({ map: muralTex1, roughness: 0.84 });
    const muralMat2 = new THREE.MeshStandardMaterial({ map: muralTex2, roughness: 0.84 });

    this._ownedDisposables.push(
      lateriteMat, backstreetMat, concreteMat, concreteDarkMat,
      gutterWaterMat, potholeMat, puddleMat, grateMat, expansionJointMat,
      medianTex, medianMat, laneTex, laneMat, zebraTex, zebraMat,
      muralTex1, muralTex2, muralMat1, muralMat2
    );

    // 1. Dusty Lagos Mainland Laterite Earth Base
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), lateriteMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    this.group.add(ground);

    // 2. Main Arterial East-West Highway (z = -8.2..+8.2)
    const mainRoad = new THREE.Mesh(new THREE.PlaneGeometry(176, 16.4), asphaltMain);
    mainRoad.rotation.x = -Math.PI / 2;
    mainRoad.receiveShadow = true;
    this.group.add(mainRoad);

    // Dashed lane lines
    for (const lz of [-4.1, 4.1]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(170, 0.85), laneMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, 0.015, lz);
      this.group.add(strip);
    }

    // Weathered painted Lagos Zebra Crosswalk at the Yaba signalized junction (x = -13.0)
    const zebra = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 15.6), zebraMat);
    zebra.rotation.x = -Math.PI / 2;
    zebra.position.set(-13.0, 0.018, 0);
    this.group.add(zebra);

    // Yellow/black Ojuelegba central road median
    for (const seg of [{ x1: -84, x2: -28 }, { x1: -10.8, x2: 84 }]) {
      const len = seg.x2 - seg.x1;
      const med = new THREE.Mesh(new THREE.BoxGeometry(len, 0.24, 0.56), medianMat);
      med.position.set((seg.x1 + seg.x2) / 2, 0.12, 0);
      med.castShadow = false;
      med.receiveShadow = true;
      this.group.add(med);
    }

    // 3. Secondary Cross-Road + Urban Backstreet + Market Lane
    const crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 146), backstreetMat);
    crossRoad.rotation.x = -Math.PI / 2;
    crossRoad.position.set(-20, 0.008, 0);
    crossRoad.receiveShadow = true;
    this.group.add(crossRoad);

    const backLane = new THREE.Mesh(new THREE.PlaneGeometry(138, 6.8), backstreetMat);
    backLane.rotation.x = -Math.PI / 2;
    backLane.position.set(-3, 0.006, -42.5);
    backLane.receiveShadow = true;
    this.group.add(backLane);

    const marketLane = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 46), backstreetMat);
    marketLane.rotation.x = -Math.PI / 2;
    marketLane.position.set(37.5, 0.007, 31);
    marketLane.receiveShadow = true;
    this.group.add(marketLane);

    // 4. Open Concrete Drainage Gutters + Curb Storm Lips + Interlocking Walkways
    for (const side of [-1, 1]) {
      const gutterZ = side * 8.95;
      const kerbZ = side * 8.38;
      const walkZ = side * 11.45;
      const spans = side === -1
        ? [[-84, -25.4], [-14.6, 84]]
        : [[-84, -25.4], [-14.6, 33.8], [41.2, 84]];

      for (const [x1, x2] of spans) {
        const len = x2 - x1;
        const cx = (x1 + x2) / 2;

        const kerb = new THREE.Mesh(new THREE.BoxGeometry(len, 0.17, 0.24), concreteDarkMat);
        kerb.position.set(cx, 0.085, kerbZ);
        kerb.receiveShadow = true;
        this.group.add(kerb);

        const trench = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.82), gutterWaterMat);
        trench.rotation.x = -Math.PI / 2;
        trench.position.set(cx, -0.02, gutterZ);
        this.group.add(trench);

        const outerWall = new THREE.Mesh(new THREE.BoxGeometry(len, 0.19, 0.18), concreteMat);
        outerWall.position.set(cx, 0.095, side * 9.42);
        this.group.add(outerWall);

        const walk = new THREE.Mesh(new THREE.BoxGeometry(len, 0.16, 3.9), sidewalkMat);
        walk.position.set(cx, 0.08, walkZ);
        walk.receiveShadow = true;
        this.group.add(walk);

        for (let sx = x1 + 4; sx < x2 - 3; sx += 11.5) {
          const isGrate = Math.abs(Math.round(sx)) % 2 === 0;
          const slab = new THREE.Mesh(
            new THREE.BoxGeometry(isGrate ? 1.45 : 2.35, 0.07, 0.96),
            isGrate ? grateMat : concreteMat
          );
          slab.position.set(sx, 0.14, gutterZ);
          slab.receiveShadow = true;
          this.group.add(slab);
        }
      }
    }

    // 5. Road Weathering: Tar Repair Strips, Potholes & Reflective Underbridge Puddles
    const potholes = [
      [-46, 2.8, 1.8, 1.1], [-32, -5.2, 2.2, 1.3], [-10, 6.2, 2.6, 1.4],
      [14, -3.1, 1.9, 1.2], [29, 5.5, 2.4, 1.5], [52, -6.0, 2.1, 1.1],
      [-21, 22, 1.7, 1.3], [-19, -27, 2.0, 1.2], [8, -42, 2.3, 1.4],
    ];
    for (const [px, pz, pw, pd] of potholes) {
      const patch = new THREE.Mesh(new THREE.CircleGeometry(pw * 0.5, 10), potholeMat);
      patch.rotation.x = -Math.PI / 2;
      patch.scale.set(1.0, pd / pw, 1);
      patch.position.set(px, 0.012, pz);
      this.group.add(patch);
    }

    const puddles = [
      [-1.5, 6.4, 3.6, 1.9], [4.2, -6.1, 2.9, 1.5], [1.8, 1.6, 2.4, 1.2],
      [-23.5, 16.2, 2.1, 1.1], [24.0, 7.2, 2.8, 1.3],
    ];
    for (const [px, pz, pw, pd] of puddles) {
      const pud = new THREE.Mesh(new THREE.CircleGeometry(pw * 0.5, 14), puddleMat);
      pud.rotation.x = -Math.PI / 2;
      pud.scale.set(1.0, pd / pw, 1);
      pud.position.set(px, 0.016, pz);
      this.group.add(pud);
    }

    // 6. Refined Ojuelegba Concrete Flyover with Expansion Joints & Civic Murals
    this._buildOjuelegbaFlyover(asphaltDeck, concreteMat, concreteDarkMat, muralMat1, muralMat2, expansionJointMat);

    // Collapse static road/kerb/gutter/bridge geometry cleanly for Android speed!
    batchStaticMeshes25(this.group);
  }

  _buildOjuelegbaFlyover(asphaltDeck, concreteMat, concreteDarkMat, muralMat1, muralMat2, jointMat) {
    const bridgeGroup = new THREE.Group();
    const deckY = 5.85;
    const deckW = 10.6;
    const flatSpanLen = 96;

    const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.92, flatSpanLen), concreteDarkMat);
    deckSlab.position.set(0, deckY, 0);
    deckSlab.castShadow = true;
    deckSlab.receiveShadow = true;
    bridgeGroup.add(deckSlab);

    // Concrete deck side fascia overhang + rainwater drip lip
    for (const sx of [-1, 1]) {
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, flatSpanLen), concreteMat);
      fascia.position.set(sx * (deckW / 2 + 0.06), deckY + 0.36, 0);
      bridgeGroup.add(fascia);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.95, flatSpanLen), concreteMat);
      rail.position.set(sx * (deckW / 2 - 0.21), deckY + 0.92, 0);
      rail.castShadow = true;
      rail.receiveShadow = true;
      bridgeGroup.add(rail);
    }

    const topRoad = new THREE.Mesh(new THREE.PlaneGeometry(deckW - 1.1, flatSpanLen), asphaltDeck);
    topRoad.rotation.x = -Math.PI / 2;
    topRoad.position.set(0, deckY + 0.47, 0);
    topRoad.receiveShadow = true;
    bridgeGroup.add(topRoad);

    // Transverse concrete box-girders + expansion joints
    for (let bz = -42; bz <= 42; bz += 12) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(deckW - 0.6, 0.56, 0.72), concreteDarkMat);
      beam.position.set(0, deckY - 0.65, bz);
      beam.castShadow = false;
      bridgeGroup.add(beam);
      const joint = new THREE.Mesh(new THREE.BoxGeometry(deckW + 0.28, 0.96, 0.12), jointMat);
      joint.position.set(0, deckY + 0.02, bz);
      bridgeGroup.add(joint);
    }

    // Approach ramps
    const rampLen = 34;
    const rampAngle = Math.atan2(deckY, rampLen);
    for (const dir of [-1, 1]) {
      const rampGroup = new THREE.Group();
      rampGroup.position.set(0, deckY / 2, dir * (flatSpanLen / 2 + rampLen / 2 - 0.8));
      rampGroup.rotation.x = dir * rampAngle;

      const hypot = Math.hypot(rampLen, deckY);
      const rSlab = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.85, hypot), concreteDarkMat);
      rSlab.castShadow = true;
      rSlab.receiveShadow = true;
      rampGroup.add(rSlab);

      const rSurface = new THREE.Mesh(new THREE.PlaneGeometry(deckW - 1.1, hypot), asphaltDeck);
      rSurface.rotation.x = -Math.PI / 2;
      rSurface.position.y = 0.44;
      rampGroup.add(rSurface);

      for (const sx of [-1, 1]) {
        const rr = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.88, hypot), concreteMat);
        rr.position.set(sx * (deckW / 2 - 0.2), 0.82, 0);
        rampGroup.add(rr);
      }
      bridgeGroup.add(rampGroup);
    }

    // Tapered Civic-Mural Piers
    [-40, -26, -13.5, 13.5, 26, 40].forEach((pz, idx) => {
      const pierG = new THREE.Group();
      pierG.position.set(0, 0, pz);
      const isMuralPier = Math.abs(pz) <= 27;
      const shaftMat = isMuralPier ? (idx % 2 === 0 ? muralMat1 : muralMat2) : concreteMat;

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.45, 2.4), concreteDarkMat);
      plinth.position.y = 0.22;
      plinth.receiveShadow = true;
      pierG.add(plinth);

      const shaft = new THREE.Mesh(new THREE.BoxGeometry(3.7, deckY - 1.4, 1.85), shaftMat);
      shaft.position.y = 0.45 + (deckY - 1.4) / 2;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      pierG.add(shaft);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(deckW - 0.8, 0.95, 2.3), concreteMat);
      cap.position.y = deckY - 0.85;
      cap.castShadow = true;
      cap.receiveShadow = true;
      pierG.add(cap);

      bridgeGroup.add(pierG);
    });

    this.group.add(bridgeGroup);
  }

  dispose() {
    for (const d of this._ownedDisposables) d.dispose?.();
    assets.disposeObject3D(this.group, { disposeSharedTextures: false });
    this.scene.remove(this.group);
  }
}
