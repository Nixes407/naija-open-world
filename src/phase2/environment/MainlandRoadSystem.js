import * as THREE from 'three';
import assets from '../../core/AssetManager.js';
import { batchStaticMeshes } from '../systems/GeometryBatcher.js';

/**
 * MainlandRoadSystem.js (Phase 2B — Lagos Mainland Roads, Drainage & Ojuelegba Flyover)
 * ---------------------------------------------------------------------------
 * Builds an unmistakable Lagos Mainland streetscape inspired directly by
 * Ojuelegba Bridge / Underbridge, Yaba, Oshodi & Mushin reference photos:
 *
 *  - Cracked Nigerian tarmac carriageway using Phase 1 Poly Haven `asphalt_04`
 *    (1024px PBR) with weathered tar patches, potholes & reflective puddles.
 *  - Central yellow/black painted concrete median kerb & faded lane lines.
 *  - Open concrete drainage gutters with periodic concrete entrance slabs &
 *    iron grates along both sides of the arterial street.
 *  - Nigerian interlocking pedestrian sidewalks using Phase 1 Poly Haven
 *    `herringbone_concrete_tile_03`.
 *  - Narrower worn residential/backstreet cross-roads with dusty laterite verges.
 *  - Iconic Ojuelegba Concrete Flyover Bridge spanning overhead at y=5.85m on
 *    massive tapered concrete piers painted with Lagos civic murals & hazard
 *    stripes (inspired by Ojuelegba Underbridge reference).
 */

function makeLagosMuralTexture(labelTop = 'CLEANER LAGOS', labelSub = 'OJUELEGBA · MAINLAND') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Weathered Lagos civic green upper band
  const grad = ctx.createLinearGradient(0, 0, 0, 410);
  grad.addColorStop(0, '#4f8f2f');
  grad.addColorStop(0.65, '#3b7422');
  grad.addColorStop(1, '#2a5618');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 410);

  // Warm yellow sun arc motif behind civic text
  ctx.fillStyle = '#e8b923';
  ctx.beginPath();
  ctx.arc(256, 215, 118, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#2d5c1a';
  ctx.beginPath();
  ctx.arc(256, 215, 92, 0, Math.PI * 2);
  ctx.fill();

  // Civic lettering
  ctx.fillStyle = '#f8f5dc';
  ctx.font = '900 44px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(labelTop, 256, 206);
  ctx.fillStyle = '#ffd54f';
  ctx.font = 'bold 24px Inter, Arial, sans-serif';
  ctx.fillText(labelSub, 256, 245);

  // Subtle rainwater concrete streaks & soot weathering
  ctx.fillStyle = 'rgba(22, 18, 14, 0.16)';
  for (let i = 0; i < 28; i++) {
    const sx = (i * 19 + 7) % 512;
    const sw = 4 + (i % 7) * 2;
    ctx.fillRect(sx, 0, sw, 410);
  }

  // Bottom yellow & black diagonal hazard curb band (authentic Ojuelegba pier base!)
  ctx.fillStyle = '#e5b517';
  ctx.fillRect(0, 410, 512, 102);
  ctx.fillStyle = '#1b1d1f';
  for (let x = -120; x < 640; x += 56) {
    ctx.beginPath();
    ctx.moveTo(x, 512);
    ctx.lineTo(x + 28, 512);
    ctx.lineTo(x + 64, 410);
    ctx.lineTo(x + 36, 410);
    ctx.closePath();
    ctx.fill();
  }

  // Lower splash grime from road gutter
  const grime = ctx.createLinearGradient(0, 430, 0, 512);
  grime.addColorStop(0, 'rgba(38,30,22,0)');
  grime.addColorStop(1, 'rgba(32,26,20,0.68)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 430, 512, 82);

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
    ctx.fillStyle = i % 2 === 0 ? '#dfb31a' : '#25282c';
    ctx.fillRect(i * 64, 0, 64, 64);
  }
  ctx.fillStyle = 'rgba(45,38,30,0.28)';
  ctx.fillRect(0, 42, 256, 22);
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
  // Worn faded Lagos white lane dashes
  ctx.fillStyle = 'rgba(232, 228, 212, 0.72)';
  ctx.fillRect(36, 54, 175, 16);
  ctx.fillRect(290, 54, 175, 16);
  // Tyre smudge scuffs
  ctx.fillStyle = 'rgba(20, 20, 22, 0.25)';
  ctx.fillRect(90, 54, 34, 16);
  ctx.fillRect(350, 54, 42, 16);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(22, 1);
  return tex;
}

export default class MainlandRoadSystem {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'phase2_mainland_roads_and_flyover';
    scene.add(this.group);
    this._ownedDisposables = [];
  }

  async build() {
    // Reuse Phase 1 Poly Haven 1024px shared PBR materials + existing local laterite/concrete PBR
    const [asphaltMain, asphaltDeck, sidewalkMat] = await Promise.all([
      assets.createPolyHavenPBRMaterial('asphalt_04', { repeatX: 28, repeatY: 3.4, roughness: 0.88, metalness: 0.03 }),
      assets.createPolyHavenPBRMaterial('asphalt_04', { repeatX: 2.2, repeatY: 22, roughness: 0.87, metalness: 0.03 }),
      assets.createPolyHavenPBRMaterial('herringbone_concrete_tile_03', { repeatX: 34, repeatY: 1.8, roughness: 0.88, metalness: 0.02 }),
    ]);
    // Authentic dark weathered Nigerian tarmac tint (higher contrast with yellow Danfos & markings!)
    asphaltMain.color.set('#55595f');
    asphaltDeck.color.set('#63676d');
    sidewalkMat.color.set('#bcb6aa');

    const lateriteMat = assets.createPBRMaterial('laterite_road', { repeatX: 26, repeatY: 26, roughness: 0.96, tint: '#b89472' });
    const backstreetMat = assets.createPBRMaterial('road_damaged', { repeatX: 2.2, repeatY: 18, roughness: 0.94, tint: '#9a958d' });
    const concreteMat = assets.createPBRMaterial('concrete_wall', { repeatX: 3, repeatY: 2, roughness: 0.90, tint: '#c5bfb5' });
    const concreteDarkMat = assets.createPBRMaterial('concrete_wall', { repeatX: 2, repeatY: 2, roughness: 0.93, tint: '#7d7a74' });
    const gutterWaterMat = new THREE.MeshStandardMaterial({ color: '#272c26', roughness: 0.22, metalness: 0.15 });
    const potholeMat = new THREE.MeshStandardMaterial({ color: '#2c2b29', roughness: 0.96, metalness: 0.0 });
    const puddleMat = new THREE.MeshStandardMaterial({ color: '#393e40', roughness: 0.09, metalness: 0.28, transparent: true, opacity: 0.72 });
    const grateMat = new THREE.MeshStandardMaterial({ color: '#3b3c3d', roughness: 0.72, metalness: 0.65 });
    const medianTex = makeMedianStripeTexture();
    const medianMat = new THREE.MeshStandardMaterial({ map: medianTex, roughness: 0.85 });
    const laneTex = makeAsphaltMarkingTexture();
    const laneMat = new THREE.MeshStandardMaterial({ map: laneTex, transparent: true, depthWrite: false, roughness: 0.9 });
    const muralTex1 = makeLagosMuralTexture('CLEANER LAGOS', 'OJUELEGBA · YABA');
    const muralTex2 = makeLagosMuralTexture('LAGOS MAINLAND', 'DRIVE SAFE · NO ONE-WAY');
    const muralMat1 = new THREE.MeshStandardMaterial({ map: muralTex1, roughness: 0.84 });
    const muralMat2 = new THREE.MeshStandardMaterial({ map: muralTex2, roughness: 0.84 });

    this._ownedDisposables.push(
      lateriteMat, backstreetMat, concreteMat, concreteDarkMat,
      gutterWaterMat, potholeMat, puddleMat, grateMat,
      medianTex, medianMat, laneTex, laneMat, muralTex1, muralTex2, muralMat1, muralMat2
    );

    // 1. Dusty Lagos Mainland Earth Base (y = -0.05)
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), lateriteMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    this.group.add(ground);

    // 2. Main Arterial East-West Highway (Ojuelegba / Western Ave Corridor: z = -8.2..+8.2)
    const mainRoad = new THREE.Mesh(new THREE.PlaneGeometry(176, 16.4), asphaltMain);
    mainRoad.rotation.x = -Math.PI / 2;
    mainRoad.position.y = 0.0;
    mainRoad.receiveShadow = true;
    this.group.add(mainRoad);

    // Painted faded lane dashes for both carriageways
    for (const lz of [-4.1, 4.1]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(170, 0.85), laneMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, 0.015, lz);
      this.group.add(strip);
    }

    // Yellow/black painted Ojuelegba central road median (with junction gap at x=-26..-14)
    const medianSegments = [
      { x1: -84, x2: -28 },
      { x1: -12, x2: 84 },
    ];
    for (const seg of medianSegments) {
      const len = seg.x2 - seg.x1;
      const med = new THREE.Mesh(new THREE.BoxGeometry(len, 0.24, 0.56), medianMat);
      med.position.set((seg.x1 + seg.x2) / 2, 0.12, 0);
      med.castShadow = true;
      med.receiveShadow = true;
      this.group.add(med);
    }

    // 3. Secondary Cross-Road (North-South Yaba Residential / Backstreet Connector: x = -25..-15)
    const crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 146), backstreetMat);
    crossRoad.rotation.x = -Math.PI / 2;
    crossRoad.position.set(-20, 0.008, 0);
    crossRoad.receiveShadow = true;
    this.group.add(crossRoad);

    // Urban Backstreet Lane behind Commercial Row (z = -46..-39, x = -72..+66)
    const backLane = new THREE.Mesh(new THREE.PlaneGeometry(138, 6.8), backstreetMat);
    backLane.rotation.x = -Math.PI / 2;
    backLane.position.set(-3, 0.006, -42.5);
    backLane.receiveShadow = true;
    this.group.add(backLane);

    // Market Lane branching into Mushin Market (x = +34..+41, z = +8..+54)
    const marketLane = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 46), backstreetMat);
    marketLane.rotation.x = -Math.PI / 2;
    marketLane.position.set(37.5, 0.007, 31);
    marketLane.receiveShadow = true;
    this.group.add(marketLane);

    // 4. Open Concrete Drainage Gutters + Sidewalk Kerbs + Interlocking Walkways (z = ±8.5..±13.5)
    for (const side of [-1, 1]) {
      const gutterZ = side * 8.95;
      const kerbZ = side * 8.38;
      const walkZ = side * 11.45;

      // Split segments around the cross-road (x = -25..-15) and market lane (side=+1, x=34..41)
      const spans = side === -1
        ? [[-84, -25.4], [-14.6, 84]]
        : [[-84, -25.4], [-14.6, 33.8], [41.2, 84]];

      for (const [x1, x2] of spans) {
        const len = x2 - x1;
        const cx = (x1 + x2) / 2;

        // Road-edge kerb lip
        const kerb = new THREE.Mesh(new THREE.BoxGeometry(len, 0.16, 0.24), concreteDarkMat);
        kerb.position.set(cx, 0.08, kerbZ);
        kerb.receiveShadow = true;
        this.group.add(kerb);

        // Open concrete drainage channel bed & walls
        const trench = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.82), gutterWaterMat);
        trench.rotation.x = -Math.PI / 2;
        trench.position.set(cx, -0.02, gutterZ);
        this.group.add(trench);

        const outerWall = new THREE.Mesh(new THREE.BoxGeometry(len, 0.18, 0.18), concreteMat);
        outerWall.position.set(cx, 0.09, side * 9.42);
        this.group.add(outerWall);

        // Raised interlocking Nigerian sidewalk (Phase 1 herringbone_concrete_tile_03)
        const walk = new THREE.Mesh(new THREE.BoxGeometry(len, 0.16, 3.9), sidewalkMat);
        walk.position.set(cx, 0.08, walkZ);
        walk.receiveShadow = true;
        this.group.add(walk);

        // Periodic concrete driveway slabs & steel drainage grates across the open gutter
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

    // 5. Realistic Road Weathering: Tar Patches, Potholes & Underbridge Rain Puddles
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

    // Damp reflective puddles under Ojuelegba bridge & near open gutter (matching ojuelegba_under.jpg!)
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

    // 6. ICONIC OJUELEGBA CONCRETE FLYOVER BRIDGE & PAINTED UNDERBRIDGE PIERS
    this._buildOjuelegbaFlyover(asphaltDeck, concreteMat, concreteDarkMat, muralMat1, muralMat2);

    // Collapse static road/kerb/gutter/bridge sub-meshes by shared material for Android speed
    batchStaticMeshes(this.group);
  }

  _buildOjuelegbaFlyover(asphaltDeck, concreteMat, concreteDarkMat, muralMat1, muralMat2) {
    const bridgeGroup = new THREE.Group();
    bridgeGroup.name = 'ojuelegba_flyover_bridge';

    const deckY = 5.85;
    const deckW = 10.6;
    const flatSpanLen = 96; // z = -48..+48

    // Main reinforced concrete box-girder viaduct deck
    const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.92, flatSpanLen), concreteDarkMat);
    deckSlab.position.set(0, deckY, 0);
    deckSlab.castShadow = true;
    deckSlab.receiveShadow = true;
    bridgeGroup.add(deckSlab);

    // Asphalt driving surface atop the flyover
    const topRoad = new THREE.Mesh(new THREE.PlaneGeometry(deckW - 1.1, flatSpanLen), asphaltDeck);
    topRoad.rotation.x = -Math.PI / 2;
    topRoad.position.set(0, deckY + 0.47, 0);
    topRoad.receiveShadow = true;
    bridgeGroup.add(topRoad);

    // Left & right concrete bridge parapet guardrails
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.95, flatSpanLen), concreteMat);
      rail.position.set(sx * (deckW / 2 - 0.21), deckY + 0.90, 0);
      rail.castShadow = true;
      rail.receiveShadow = true;
      bridgeGroup.add(rail);
    }

    // Underside transverse concrete beams (visible from Ojuelegba underbridge!)
    for (let bz = -42; bz <= 42; bz += 12) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(deckW - 0.6, 0.55, 0.72), concreteDarkMat);
      beam.position.set(0, deckY - 0.65, bz);
      beam.castShadow = true;
      bridgeGroup.add(beam);
    }

    // Sloped North & South Concrete Approach Ramps (z = ±48..±82)
    const rampLen = 34;
    const rampAngle = Math.atan2(deckY, rampLen);
    for (const dir of [-1, 1]) {
      const rampGroup = new THREE.Group();
      rampGroup.position.set(0, deckY / 2, dir * (flatSpanLen / 2 + rampLen / 2 - 0.8));
      rampGroup.rotation.x = dir * rampAngle;

      const rSlab = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.85, Math.hypot(rampLen, deckY)), concreteDarkMat);
      rSlab.castShadow = true;
      rSlab.receiveShadow = true;
      rampGroup.add(rSlab);

      const rSurface = new THREE.Mesh(new THREE.PlaneGeometry(deckW - 1.1, Math.hypot(rampLen, deckY)), asphaltDeck);
      rSurface.rotation.x = -Math.PI / 2;
      rSurface.position.y = 0.44;
      rampGroup.add(rSurface);

      for (const sx of [-1, 1]) {
        const rr = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.88, Math.hypot(rampLen, deckY)), concreteMat);
        rr.position.set(sx * (deckW / 2 - 0.2), 0.82, 0);
        rampGroup.add(rr);
      }
      bridgeGroup.add(rampGroup);
    }

    // Massive Tapered Ojuelegba Concrete Piers with Lagos Civic Murals!
    // Placed cleanly clear of the z = -8.2..+8.2 highway lanes
    const pierZPositions = [-40, -26, -13.5, 13.5, 26, 40];
    pierZPositions.forEach((pz, idx) => {
      const pierG = new THREE.Group();
      pierG.position.set(0, 0, pz);

      const isMuralPier = Math.abs(pz) <= 27;
      const shaftMat = isMuralPier ? (idx % 2 === 0 ? muralMat1 : muralMat2) : concreteMat;

      // Wide concrete footing plinth
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.45, 2.4), concreteDarkMat);
      plinth.position.y = 0.22;
      plinth.receiveShadow = true;
      pierG.add(plinth);

      // Tapered concrete shaft (narrow base -> wider hammerhead top)
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(3.7, deckY - 1.4, 1.85), shaftMat);
      shaft.position.y = 0.45 + (deckY - 1.4) / 2;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      pierG.add(shaft);

      // Hammerhead concrete pier cap supporting the flyover deck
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
