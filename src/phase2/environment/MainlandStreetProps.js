import * as THREE from 'three';
import assets from '../../core/AssetManager.js';
import { batchStaticMeshes } from '../systems/GeometryBatcher.js';

/**
 * MainlandStreetProps.js (Phase 2B — Lagos Street Details, Mushin Market, NEPA & Furniture)
 * ---------------------------------------------------------------------------
 * Populates all 5 Lagos Mainland zones with authentic street-level realism
 * drawn directly from the reference photographs:
 *
 *  - NEPA / EKEDC concrete utility poles + cross-arms + parabolic sagging overhead cables
 *  - Fenced EKEDC street transformer ("DANGER 415V")
 *  - Roadside yellow/red Nigerian generators + diesel shop gensets
 *  - Mushin/Oshodi market stalls: colorful striped umbrellas, wooden produce tables,
 *    basins of tomatoes/onions/yams/plantains, stacked plastic crates & vendor stools
 *  - Ojuelegba Underbridge wooden pushcarts with spoked wheels
 *  - POS & Transfer kiosks, Lagos Bus Stop shelter, animated Traffic Lights
 *  - Streetlight masts on highway & flyover deck
 *  - Phase 1 Poly Haven `potted_plant_04` (GPU InstancedMesh preserving GLTF node transforms!)
 *  - Tropical Lagos coconut palm trees in residential compounds & street verges
 */

function makeStripedUmbrellaTex(colors) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  const n = colors.length;
  const sw = 256 / (n * 2);
  for (let i = 0; i < n * 2; i++) {
    ctx.fillStyle = colors[i % n];
    ctx.fillRect(i * sw, 0, Math.ceil(sw), 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function makeBusStopSignTex() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0f3d7a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#f5c518';
  ctx.fillRect(0, 96, 512, 32);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('OJUELEGBA BUS STOP', 256, 52);
  ctx.font = 'bold 20px Inter, Arial, sans-serif';
  ctx.fillStyle = '#d7e8ff';
  ctx.fillText('YABA · OSHODI · IKEJA · CMS', 256, 84);
  ctx.fillStyle = '#14181e';
  ctx.font = '900 18px Inter, Arial, sans-serif';
  ctx.fillText('LAGOS MAINLAND TRANSIT CORRIDOR', 256, 118);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePOSSignTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 256, 44);
  ctx.fillStyle = '#facc15';
  ctx.font = '900 28px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('POS HERE', 128, 32);
  ctx.fillStyle = '#111827';
  ctx.font = '900 22px Inter, Arial, sans-serif';
  ctx.fillText('WITHDRAWAL', 128, 78);
  ctx.font = 'bold 18px Inter, Arial, sans-serif';
  ctx.fillText('TRANSFER · AIRTIME', 128, 108);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default class MainlandStreetProps {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'phase2_mainland_street_props';
    scene.add(this.group);

    this.trafficLights = [];
    this.streetLampBulbs = [];
    this.lodNodes = [];
    this._ownedDisposables = [];
    this._lightTimer = 0;
  }

  async build() {
    const woodMat = assets.createPBRMaterial('wood', { repeatX: 1.5, repeatY: 1.5, roughness: 0.88, tint: '#9e7750' });
    const zincMat = assets.createPBRMaterial('rusty_zinc', { repeatX: 2, repeatY: 2, roughness: 0.72, tint: '#9a7158' });
    const concreteMat = assets.createPBRMaterial('concrete_wall', { repeatX: 1, repeatY: 3, roughness: 0.92, tint: '#b6b1a8' });

    const mats = {
      wood: woodMat,
      zinc: zincMat,
      concrete: concreteMat,
      ironDark: new THREE.MeshStandardMaterial({ color: '#22262b', roughness: 0.56, metalness: 0.72 }),
      galvSteel: new THREE.MeshStandardMaterial({ color: '#8f98a1', roughness: 0.45, metalness: 0.68 }),
      cableBlack: new THREE.MeshStandardMaterial({ color: '#141517', roughness: 0.8 }),
      ceramicWhite: new THREE.MeshStandardMaterial({ color: '#d8d5cc', roughness: 0.35 }),
      genYellow: new THREE.MeshStandardMaterial({ color: '#e2a814', roughness: 0.46, metalness: 0.32 }),
      genRed: new THREE.MeshStandardMaterial({ color: '#b9261f', roughness: 0.48, metalness: 0.3 }),
      crateRed: new THREE.MeshStandardMaterial({ color: '#c42424', roughness: 0.62 }),
      crateBlue: new THREE.MeshStandardMaterial({ color: '#1c4da1', roughness: 0.62 }),
      crateGreen: new THREE.MeshStandardMaterial({ color: '#19753c', roughness: 0.62 }),
      basinSilver: new THREE.MeshStandardMaterial({ color: '#b4bcc4', roughness: 0.34, metalness: 0.78 }),
      tomatoRed: new THREE.MeshStandardMaterial({ color: '#c8281e', roughness: 0.55 }),
      onionPurple: new THREE.MeshStandardMaterial({ color: '#7a2542', roughness: 0.65 }),
      yamBrown: new THREE.MeshStandardMaterial({ color: '#6b472a', roughness: 0.88 }),
      plantainGreen: new THREE.MeshStandardMaterial({ color: '#4d7c24', roughness: 0.68 }),
      orangeFruit: new THREE.MeshStandardMaterial({ color: '#df7b14', roughness: 0.55 }),
      plasticWhite: new THREE.MeshStandardMaterial({ color: '#e2e4e6', roughness: 0.52 }),
      palmTrunk: new THREE.MeshStandardMaterial({ color: '#6f5a44', roughness: 0.92 }),
      palmLeaf: new THREE.MeshStandardMaterial({ color: '#2f6327', roughness: 0.74, side: THREE.DoubleSide }),
      busShelterBlue: new THREE.MeshStandardMaterial({ color: '#13427a', roughness: 0.45, metalness: 0.4 }),
      busGlass: new THREE.MeshStandardMaterial({ color: '#88b3d1', roughness: 0.16, metalness: 0.25, transparent: true, opacity: 0.45 }),
      transformerGrey: new THREE.MeshStandardMaterial({ color: '#5b636b', roughness: 0.58, metalness: 0.6 }),
      dangerRed: new THREE.MeshStandardMaterial({ color: '#d42020', roughness: 0.5 }),
      lampGlow: new THREE.MeshStandardMaterial({ color: '#fff3cc', emissive: '#ffcf70', emissiveIntensity: 0.35, roughness: 0.3 }),
      tyreRubber: new THREE.MeshStandardMaterial({ color: '#1e1f21', roughness: 0.90 }),
    };

    const umbrellaColors = [
      ['#d62828', '#f8f9fa'],
      ['#f7b801', '#1d4ed8'],
      ['#15803d', '#facc15'],
      ['#dc2626', '#facc15', '#2563eb', '#16a34a'],
      ['#7c3aed', '#f8fafc'],
    ];
    const umbrellaMats = umbrellaColors.map((cols) => {
      const t = makeStripedUmbrellaTex(cols);
      const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.76, side: THREE.DoubleSide });
      this._ownedDisposables.push(t, m);
      return m;
    });

    const busSignTex = makeBusStopSignTex();
    const busSignMat = new THREE.MeshStandardMaterial({ map: busSignTex, roughness: 0.5 });
    const posSignTex = makePOSSignTex();
    const posSignMat = new THREE.MeshStandardMaterial({ map: posSignTex, roughness: 0.55 });
    this._ownedDisposables.push(busSignTex, busSignMat, posSignTex, posSignMat);

    Object.values(mats).forEach((m) => this._ownedDisposables.push(m));

    // 1. NEPA / EKEDC Concrete Utility Poles + Sagging Overhead Black Power Cables
    this._buildNEPAPowerLines(mats);

    // 2. Fenced EKEDC Street Transformer + Backstreet Roadside Generators
    this._buildEKEDCTransformer(mats, -12.5, -37.0);
    this._buildRoadsideGenerator(mats, -41.5, -13.8, 0.2, true);
    this._buildRoadsideGenerator(mats, 12.2, -13.8, 0.0, false);
    this._buildRoadsideGenerator(mats, 46.5, -13.8, -0.15, true);
    this._buildRoadsideGenerator(mats, -26.5, -38.8, Math.PI / 2, false);
    this._buildRoadsideGenerator(mats, -45.0, 14.2, Math.PI, true);

    // 3. MUSHIN / OSHODI VIBRANT MARKET CLUSTER (Zone D: x = +12..+66, z = +11.5..+31)
    this._buildMushinMarket(mats, umbrellaMats);

    // 4. OJUELEGBA UNDERBRIDGE WOODEN PUSHCARTS (matching ojuelegba_under.jpg!)
    const pushcarts = [
      [-6.2, -16.8, 0.06], [-6.2, -19.2, -0.04], [-6.2, -21.6, 0.05],
      [6.1, 15.8, Math.PI + 0.05], [6.1, 18.2, Math.PI - 0.06],
    ];
    for (const [cx, cz, ry] of pushcarts) {
      this._buildWoodenPushcart(mats, cx, cz, ry);
    }

    // 5. LAGOS BUS STOP SHELTER + POS KIOSKS + TRAFFIC LIGHTS + STREETLIGHTS
    this._buildBusStopShelter(mats, busSignMat, 22.0, -11.8, 0);
    this._buildPOSKiosk(mats, umbrellaMats[1], posSignMat, -28.5, -11.6, 0);
    this._buildPOSKiosk(mats, umbrellaMats[2], posSignMat, 10.6, 11.4, Math.PI);
    this._buildPOSKiosk(mats, umbrellaMats[0], posSignMat, -31.0, 12.0, Math.PI);

    this._buildTrafficLight(mats, -25.8, -9.2, 0);
    this._buildTrafficLight(mats, -14.2, 9.2, Math.PI);
    this._buildStreetLights(mats);

    // 6. TROPICAL LAGOS COCONUT PALMS & COMPOUND GREENERY (Residential & Street Verges)
    const palms = [
      [-44, 15.5, 1.05], [-61, 15.2, 0.92], [-27.5, 29.0, 1.12],
      [-44, 34.5, 0.96], [-62, 33.0, 1.08], [-27.5, 47.0, 1.0],
      [-68, -14.2, 0.95], [68, -14.2, 1.02], [44, -36.5, 0.98],
      [-45, -47.0, 1.06], [11.5, -46.5, 0.94],
    ];
    for (const [px, pz, sc] of palms) {
      this._buildCoconutPalm(mats, px, pz, sc);
    }

    // 7. BACKSTREET CLUTTER: Roadside Waste Bins, Concrete Blocks & Tyre Stacks
    this._buildBackstreetClutter(mats);

    // 8. PHASE 1 POLY HAVEN GPU INSTANCED `potted_plant_04` + `utility_box_01` LODs
    await this._buildPhase1PolyHavenProps();

    // 9. Collapse static street props (NEPA poles, wires, Mushin stalls, palms, pushcarts) into Android-fast batches!
    batchStaticMeshes(this.group);
  }

  _buildNEPAPowerLines(mats) {
    // Line 1: Along Commercial North Sidewalk (z = -12.6)
    const northPoles = [-68, -48, -28, -9.5, 11.5, 31, 51, 70].map((x) => new THREE.Vector3(x, 0, -12.7));
    // Line 2: Along South Residential & Market Edge (z = +12.7)
    const southPoles = [-68, -48, -28, -9.5, 11.5, 31, 51, 70].map((x) => new THREE.Vector3(x, 0, 12.7));
    // Line 3: Along Yaba Cross Street (x = -26.2)
    const crossPoles = [12.7, 29, 46, 62].map((z) => new THREE.Vector3(-26.2, 0, z));
    // Line 4: Backstreet Lane (z = -38.8)
    const backPoles = [-58, -38, -12, 14, 38, 60].map((x) => new THREE.Vector3(x, 0, -38.8));

    const drawRun = (pts, orientAxis = 'x') => {
      pts.forEach((p) => {
        const poleG = new THREE.Group();
        poleG.position.copy(p);
        // Tapered reinforced concrete Nigerian NEPA pole
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, 8.6, 8), mats.concrete);
        mast.position.y = 4.3;
        mast.castShadow = true;
        poleG.add(mast);

        // Dual steel cross-arms with ceramic insulators
        for (const cy of [7.95, 7.25]) {
          const arm = new THREE.Mesh(new THREE.BoxGeometry(orientAxis === 'x' ? 0.10 : 1.7, 0.10, orientAxis === 'x' ? 1.7 : 0.10), mats.ironDark);
          arm.position.y = cy;
          poleG.add(arm);
          for (const off of [-0.72, 0, 0.72]) {
            const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 6), mats.ceramicWhite);
            ins.position.set(orientAxis === 'x' ? 0 : off, cy + 0.10, orientAxis === 'x' ? off : 0);
            poleG.add(ins);
          }
        }
        this.group.add(poleG);
      });

      // Sagging black overhead power cable bundles connecting consecutive poles!
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        // Skip cables passing straight through the flyover concrete slab (route underneath/over cleanly)
        const crossesBridge = Math.min(a.x, b.x) < -5 && Math.max(a.x, b.x) > 5;
        const wireHeights = crossesBridge ? [8.15, 7.95] : [8.05, 7.35, 6.85];
        const lateralOffsets = crossesBridge ? [-0.65, 0.65] : [-0.68, 0.68, 0.18];

        wireHeights.forEach((wy, wi) => {
          const lat = lateralOffsets[wi];
          const p0 = new THREE.Vector3(a.x + (orientAxis === 'z' ? lat : 0), wy, a.z + (orientAxis === 'x' ? lat : 0));
          const p2 = new THREE.Vector3(b.x + (orientAxis === 'z' ? lat : 0), wy, b.z + (orientAxis === 'x' ? lat : 0));
          const mid = p0.clone().lerp(p2, 0.5);
          mid.y -= crossesBridge ? 0.35 : (0.78 + wi * 0.18);

          const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
          const tubeGeo = new THREE.TubeGeometry(curve, 12, 0.022, 4, false);
          this._ownedDisposables.push(tubeGeo);
          const wire = new THREE.Mesh(tubeGeo, mats.cableBlack);
          this.group.add(wire);
        });
      }
    };

    drawRun(northPoles, 'x');
    drawRun(southPoles, 'x');
    drawRun(crossPoles, 'z');
    drawRun(backPoles, 'x');
  }

  _buildEKEDCTransformer(mats, x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.25, 2.8), mats.concrete);
    slab.position.y = 0.125;
    g.add(slab);
    const core = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.65, 1.25), mats.transformerGrey);
    core.position.y = 1.08;
    core.castShadow = true;
    g.add(core);
    // Cooling radiator fins
    for (let i = -3; i <= 3; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.35, 1.48), mats.ironDark);
      fin.position.set(i * 0.22, 1.05, 0);
      g.add(fin);
    }
    // 3 High-voltage porcelain bushings on top
    for (const bx of [-0.46, 0, 0.46]) {
      const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.52, 8), mats.ceramicWhite);
      bush.position.set(bx, 2.15, 0);
      g.add(bush);
    }
    // Perimeter steel cage posts + danger plaque
    for (const sx of [-1.55, 1.55]) {
      for (const sz of [-1.25, 1.25]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.1, 0.07), mats.ironDark);
        p.position.set(sx, 1.15, sz);
        g.add(p);
      }
    }
    const danger = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.36, 0.04), mats.dangerRed);
    danger.position.set(0, 1.45, 1.26);
    g.add(danger);
    this.group.add(g);
  }

  _buildRoadsideGenerator(mats, x, z, rotY = 0, isLargeSoundproof = true) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    if (isLargeSoundproof) {
      // Classic yellow Nigerian 15-30kVA shop soundproof diesel generator canopy
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.16, 0.95), mats.ironDark);
      base.position.y = 0.08;
      g.add(base);
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.82, 1.02, 0.86), mats.genYellow);
      body.position.y = 0.67;
      body.castShadow = true;
      g.add(body);
      const vents = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.54, 0.90), mats.ironDark);
      vents.position.set(-0.42, 0.72, 0);
      g.add(vents);
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 6), mats.ironDark);
      exhaust.position.set(0.68, 1.38, 0);
      g.add(exhaust);
    } else {
      // Classic red open-frame Nigerian shop generator
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.64, 0.60), mats.genRed);
      frame.position.y = 0.42;
      frame.castShadow = true;
      g.add(frame);
      const engine = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.46, 0.46), mats.ironDark);
      engine.position.set(0.05, 0.36, 0.02);
      g.add(engine);
      const tank = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.14, 0.54), mats.genYellow);
      tank.position.y = 0.78;
      g.add(tank);
    }
    this.group.add(g);
  }

  _buildMushinMarket(mats, umbrellaMats) {
    // Market stalls densely clustered along Mushin Market frontage & Market Lane (Zone D)
    const stallPlacements = [
      // Row along main Mushin roadside frontage (z = +11.8..+13.8)
      { x: 14.5, z: 12.2, rotY: Math.PI, produce: 'tomato', umb: 0 },
      { x: 19.2, z: 12.6, rotY: Math.PI + 0.1, produce: 'onion', umb: 1 },
      { x: 24.0, z: 12.0, rotY: Math.PI - 0.08, produce: 'yam', umb: 3 },
      { x: 28.8, z: 12.5, rotY: Math.PI + 0.06, produce: 'plantain', umb: 2 },
      { x: 44.5, z: 12.3, rotY: Math.PI - 0.1, produce: 'orange', umb: 3 },
      { x: 49.5, z: 12.6, rotY: Math.PI + 0.05, produce: 'tomato', umb: 0 },
      { x: 54.8, z: 12.2, rotY: Math.PI, produce: 'onion', umb: 4 },
      { x: 60.0, z: 12.5, rotY: Math.PI - 0.07, produce: 'yam', umb: 1 },
      // Dense inner Mushin market corridor flanking Market Lane (z = +24..+32)
      { x: 15.5, z: 26.8, rotY: 0.1, produce: 'plantain', umb: 2 },
      { x: 20.8, z: 27.4, rotY: -0.05, produce: 'tomato', umb: 3 },
      { x: 26.4, z: 26.6, rotY: 0.08, produce: 'orange', umb: 0 },
      { x: 31.5, z: 27.2, rotY: -0.25, produce: 'yam', umb: 1 },
      { x: 43.2, z: 26.8, rotY: 0.22, produce: 'onion', umb: 3 },
      { x: 48.6, z: 27.4, rotY: 0.0, produce: 'tomato', umb: 2 },
      { x: 54.0, z: 26.9, rotY: -0.08, produce: 'plantain', umb: 4 },
      { x: 59.5, z: 27.5, rotY: 0.06, produce: 'orange', umb: 0 },
    ];

    const produceMap = {
      tomato: mats.tomatoRed,
      onion: mats.onionPurple,
      yam: mats.yamBrown,
      plantain: mats.plantainGreen,
      orange: mats.orangeFruit,
    };

    stallPlacements.forEach((st, idx) => {
      const g = new THREE.Group();
      g.position.set(st.x, 0.14, st.z);
      g.rotation.y = st.rotY;

      // Wooden Lagos market produce table
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.08, 1.15), mats.wood);
      top.position.y = 0.82;
      top.castShadow = true;
      top.receiveShadow = true;
      g.add(top);

      for (const lx of [-1.05, 1.05]) {
        for (const lz of [-0.46, 0.46]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.82, 0.08), mats.wood);
          leg.position.set(lx, 0.41, lz);
          g.add(leg);
        }
      }

      // 3 Metal/woven produce basins mounded with tomatoes, onions, yams or plantains
      const pMat = produceMap[st.produce] || mats.tomatoRed;
      for (const bx of [-0.72, 0, 0.72]) {
        const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.22, 0.18, 10), mats.basinSilver);
        basin.position.set(bx, 0.94, 0.05);
        g.add(basin);
        const mound = new THREE.Mesh(new THREE.SphereGeometry(0.27, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), pMat);
        mound.position.set(bx, 0.98, 0.05);
        g.add(mound);
      }

      // Tall tilted colorful Nigerian striped market umbrella!
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 2.65, 6), mats.ironDark);
      pole.position.set(0.25, 1.32, -0.45);
      pole.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.08;
      g.add(pole);

      const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.62, 10, 1, true), umbrellaMats[st.umb % umbrellaMats.length]);
      canopy.position.set(0.25 + (idx % 2 === 0 ? -0.1 : 0.1), 2.55, -0.42);
      canopy.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.08;
      canopy.castShadow = true;
      g.add(canopy);

      // Stacked plastic drink/produce crates & plastic vendor stool next to stall
      const crateMat = idx % 3 === 0 ? mats.crateRed : idx % 3 === 1 ? mats.crateBlue : mats.crateGreen;
      const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.36), crateMat);
      crate1.position.set(-1.38, 0.16, 0.12);
      crate1.castShadow = true;
      g.add(crate1);
      if (idx % 2 === 0) {
        const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.36), mats.crateRed);
        crate2.position.set(-1.38, 0.48, 0.10);
        crate2.rotation.y = 0.14;
        g.add(crate2);
      }

      // White plastic market stool behind table
      const stoolTop = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.38), mats.plasticWhite);
      stoolTop.position.set(0.1, 0.46, -0.82);
      g.add(stoolTop);
      const stoolBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.21, 0.45, 6), mats.plasticWhite);
      stoolBase.position.set(0.1, 0.22, -0.82);
      g.add(stoolBase);

      this.group.add(g);
    });
  }

  _buildWoodenPushcart(mats, x, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    // Flat wooden tray bed (signature Lagos Ojuelegba cargo handcart)
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.10, 0.96), mats.wood);
    bed.position.y = 0.62;
    bed.castShadow = true;
    g.add(bed);
    // Wooden side slats
    for (const sz of [-0.46, 0.46]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.24, 0.05), mats.wood);
      slat.position.set(0, 0.78, sz);
      g.add(slat);
    }
    // Dual push handles extending forward
    for (const sz of [-0.36, 0.36]) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 0.06), mats.wood);
      handle.position.set(1.20, 0.68, sz);
      g.add(handle);
      // Large bicycle-style handcart wheels
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 8, 16), mats.tyreRubber);
      wheel.position.set(-0.1, 0.39, sz * 1.48);
      g.add(wheel);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), mats.galvSteel);
      hub.rotation.x = Math.PI / 2;
      hub.position.set(-0.1, 0.39, sz * 1.48);
      g.add(hub);
    }
    // Rest kickstand leg
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.60, 0.72), mats.ironDark);
    stand.position.set(0.65, 0.30, 0);
    g.add(stand);
    this.group.add(g);
  }

  _buildBusStopShelter(mats, busSignMat, x, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0.16, z);
    g.rotation.y = rotY;

    // Blue steel shelter posts
    for (const sx of [-2.4, 0, 2.4]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.65, 0.12), mats.busShelterBlue);
      post.position.set(sx, 1.32, -0.78);
      post.castShadow = true;
      g.add(post);
    }
    // Back tinted glass screen + roof canopy
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(4.7, 2.0, 0.06), mats.busGlass);
    backGlass.position.set(0, 1.35, -0.78);
    g.add(backGlass);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.12, 1.95), mats.busShelterBlue);
    roof.position.set(0, 2.68, 0.05);
    roof.rotation.x = 0.08;
    roof.castShadow = true;
    g.add(roof);

    // "OJUELEGBA BUS STOP" fascia signboard
    const sign = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.62, 0.12), busSignMat);
    sign.position.set(0, 2.95, 0.95);
    g.add(sign);

    // Waiting bench
    const bench = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 0.44), mats.galvSteel);
    bench.position.set(0, 0.48, -0.45);
    g.add(bench);
    this.group.add(g);
  }

  _buildPOSKiosk(mats, umbrellaMat, posSignMat, x, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0.16, z);
    g.rotation.y = rotY;

    const table = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.78, 0.65), mats.wood);
    table.position.y = 0.39;
    table.castShadow = true;
    g.add(table);

    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.56, 0.06), posSignMat);
    sign.position.set(0, 0.42, 0.35);
    g.add(sign);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 2.35, 6), mats.ironDark);
    pole.position.set(0, 1.18, -0.2);
    g.add(pole);

    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.32, 0.46, 8, 1, true), umbrellaMat);
    canopy.position.set(0, 2.32, -0.2);
    canopy.castShadow = true;
    g.add(canopy);
    this.group.add(g);
  }

  _buildTrafficLight(mats, x, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.2, 8), mats.ironDark);
    mast.position.y = 2.6;
    mast.castShadow = true;
    g.add(mast);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 2.4), mats.ironDark);
    arm.position.set(0, 5.05, 1.1);
    g.add(arm);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.98, 0.28), mats.ironDark);
    head.position.set(0, 4.75, 2.15);
    g.add(head);

    const redMat = new THREE.MeshStandardMaterial({ color: '#450a0a', emissive: '#ef4444', emissiveIntensity: 1.4 });
    const ambMat = new THREE.MeshStandardMaterial({ color: '#451a03', emissive: '#f59e0b', emissiveIntensity: 0.0 });
    const grnMat = new THREE.MeshStandardMaterial({ color: '#052e16', emissive: '#22c55e', emissiveIntensity: 0.0 });
    this._ownedDisposables.push(redMat, ambMat, grnMat);

    const bulbGeo = new THREE.CircleGeometry(0.10, 10);
    this._ownedDisposables.push(bulbGeo);
    const bulbs = [
      { mat: redMat, y: 5.02 },
      { mat: ambMat, y: 4.75 },
      { mat: grnMat, y: 4.48 },
    ].map(({ mat, y }) => {
      const m = new THREE.Mesh(bulbGeo, mat);
      m.position.set(0, y, 2.30);
      m.userData.noBatch = true;
      g.add(m);
      return mat;
    });

    this.trafficLights.push({ red: bulbs[0], amber: bulbs[1], green: bulbs[2] });
    this.group.add(g);
  }

  _buildStreetLights(mats) {
    // Streetlight masts on the Ojuelegba Flyover deck + main arterial median
    const flyoverLamps = [-36, -18, 0, 18, 36];
    for (const lz of flyoverLamps) {
      const g = new THREE.Group();
      g.position.set(4.85, 6.32, lz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 5.2, 6), mats.galvSteel);
      pole.position.y = 2.6;
      g.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.07, 0.07), mats.galvSteel);
      arm.position.set(-0.65, 5.1, 0);
      g.add(arm);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.22), mats.lampGlow);
      bulb.position.set(-1.25, 5.02, 0);
      bulb.userData.noBatch = true;
      g.add(bulb);
      this.streetLampBulbs.push(bulb);
      this.group.add(g);
    }

    // Arterial road median double-arm streetlights
    const medianLamps = [-60, -38, 22, 46, 68];
    for (const lx of medianLamps) {
      const g = new THREE.Group();
      g.position.set(lx, 0.24, 0);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.10, 6.8, 6), mats.galvSteel);
      pole.position.y = 3.4;
      g.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.8), mats.galvSteel);
      arm.position.set(0, 6.72, 0);
      g.add(arm);
      for (const sz of [-1.25, 1.25]) {
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.42), mats.lampGlow);
        bulb.position.set(0, 6.64, sz);
        bulb.userData.noBatch = true;
        g.add(bulb);
        this.streetLampBulbs.push(bulb);
      }
      this.group.add(g);
    }
  }

  _buildCoconutPalm(mats, x, z, scale = 1.0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);

    // Slightly curved segmented tropical coconut trunk
    let curY = 0;
    let curX = 0;
    for (let i = 0; i < 6; i++) {
      const segH = 1.15;
      const rBot = 0.22 - i * 0.018;
      const rTop = 0.20 - i * 0.018;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH, 7), mats.palmTrunk);
      seg.position.set(curX, curY + segH / 2, 0);
      seg.rotation.z = -0.04 * (i + 1);
      seg.castShadow = true;
      g.add(seg);
      curX += Math.sin(0.04 * (i + 1)) * segH;
      curY += segH - 0.04;
    }

    // Crown of 8 arched palm fronds
    const crown = new THREE.Group();
    crown.position.set(curX, curY, 0);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + (x * 0.3);
      const frondG = new THREE.Group();
      frondG.rotation.y = ang;
      const blade1 = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 2.1), mats.palmLeaf);
      blade1.position.set(0, 0.28, 0.95);
      blade1.rotation.x = Math.PI * 0.38;
      frondG.add(blade1);
      const blade2 = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 1.75), mats.palmLeaf);
      blade2.position.set(0, -0.32, 2.55);
      blade2.rotation.x = Math.PI * 0.62;
      frondG.add(blade2);
      crown.add(frondG);
    }
    g.add(crown);
    this.group.add(g);
  }

  _buildBackstreetClutter(mats) {
    // Stacked hollow sandcrete blocks (ubiquitous Lagos construction & backstreet clutter!)
    const blockStacks = [[-28.5, -36.5], [14.5, -37.2], [-42.0, 29.0]];
    for (const [bx, bz] of blockStacks) {
      for (let i = 0; i < 4; i++) {
        const blk = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.22), mats.concrete);
        blk.position.set(bx + (i % 2) * 0.48, 0.11 + Math.floor(i / 2) * 0.22, bz);
        blk.castShadow = true;
        this.group.add(blk);
      }
    }

    // Vulcanizer roadside tyre stacks (classic Lagos roadside sight!)
    const tyreSpots = [[-13.2, -26.5], [32.5, 13.8], [-30.0, -45.5]];
    for (const [tx, tz] of tyreSpots) {
      for (let t = 0; t < 3; t++) {
        const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.10, 8, 12), mats.tyreRubber);
        tyre.rotation.x = Math.PI / 2;
        tyre.position.set(tx, 0.10 + t * 0.19, tz);
        tyre.castShadow = true;
        this.group.add(tyre);
      }
    }

    // LAWMA green/yellow street waste bins along sidewalks (clear of parked cars & doorways)
    const binSpots = [[-41.5, -12.6], [15.5, -12.4], [48, -12.4], [-29.2, 12.6], [28, 12.2]];
    for (const [bx, bz] of binSpots) {
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.78, 10), mats.crateGreen);
      bin.position.set(bx, 0.54, bz);
      bin.castShadow = true;
      this.group.add(bin);
    }
  }

  /**
   * Reuse Phase 1 Poly Haven `potted_plant_04` via GPU InstancedMesh (preserving GLTF sub-mesh
   * node world transforms!) + `utility_box_01` LODs along utility corridors.
   */
  async _buildPhase1PolyHavenProps() {
    // 1. GPU Instanced Phase 1 `potted_plant_04` outside Yaba Heritage houses & Ikeja Plaza!
    const plantTemplate = await assets.loadPolyHavenModel('potted_plant_04', { lod: 0 }).catch(() => null);
    if (plantTemplate) {
      plantTemplate.updateMatrixWorld(true);
      const placements = [
        [-31.0, 0.16, 14.8, 2.6],
        [-41.0, 0.16, 14.8, 2.6],
        [-43.2, 0.16, -13.6, 2.5],
        [-50.8, 0.16, -13.6, 2.5],
        [49.0, 0.16, -13.6, 2.6],
        [57.0, 0.16, -13.6, 2.6],
        [-27.8, 0.16, 51.0, 2.5],
        [-27.8, 0.16, 57.0, 2.5],
      ];

      const subMeshes = [];
      plantTemplate.traverse((c) => {
        if (c.isMesh) subMeshes.push(c);
      });

      const dummy = new THREE.Object3D();
      const instMatrix = new THREE.Matrix4();

      for (const srcMesh of subMeshes) {
        const im = new THREE.InstancedMesh(srcMesh.geometry, srcMesh.material, placements.length);
        im.castShadow = true;
        im.receiveShadow = true;
        placements.forEach(([x, y, z, s], i) => {
          dummy.position.set(x, y, z);
          dummy.rotation.set(0, i * 0.9, 0);
          dummy.scale.setScalar(s);
          dummy.updateMatrix();
          // CRITICAL: pre-multiply srcMesh.matrixWorld so GLTF node scales/offsets stay exact!
          instMatrix.multiplyMatrices(dummy.matrix, srcMesh.matrixWorld);
          im.setMatrixAt(i, instMatrix);
        });
        im.instanceMatrix.needsUpdate = true;
        this.group.add(im);
      }
    }

    // 2. Real Phase 1 Poly Haven `utility_box_01` LOD props on street corners
    const utilSpots = [
      [-14.2, 0.16, -12.8, 0],
      [-26.0, 0.16, 13.0, Math.PI],
      [35.0, 0.16, -38.8, 0],
    ];
    for (const [ux, uy, uz, ry] of utilSpots) {
      const lod = await assets.loadPolyHavenLODModel('utility_box_01', { lodDistance: 28 }).catch(() => null);
      if (lod) {
        lod.position.set(ux, uy, uz);
        lod.rotation.y = ry;
        this.group.add(lod);
        this.lodNodes.push(lod);
      }
    }
  }

  setSunsetLighting(isSunset) {
    for (const bulb of this.streetLampBulbs) {
      if (bulb.material) {
        bulb.material.emissiveIntensity = isSunset ? 2.4 : 0.25;
      }
    }
  }

  update(dt, camera) {
    // Cycle Lagos traffic light phases (Green -> Amber -> Red)
    this._lightTimer = (this._lightTimer + dt) % 12;
    const isGreen = this._lightTimer < 5.5;
    const isAmber = this._lightTimer >= 5.5 && this._lightTimer < 7.2;
    const isRed = this._lightTimer >= 7.2;

    for (const tl of this.trafficLights) {
      tl.green.emissiveIntensity = isGreen ? 1.8 : 0.05;
      tl.amber.emissiveIntensity = isAmber ? 1.8 : 0.05;
      tl.red.emissiveIntensity = isRed ? 1.8 : 0.05;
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
