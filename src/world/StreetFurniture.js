import * as THREE from 'three';
import assets from '../core/AssetManager.js';
import { mulberry32 } from '../core/Renderer.js';

/**
 * StreetFurniture.js
 * ---------------------------------------------------------------------------
 * Real-world Lagos roadside infrastructure placed accurately along block
 * sidewalks (never blocking roadways or clipping into buildings):
 *   - Concrete/Timber NEPA utility poles + porcelain insulators + sagging
 *     catenary overhead cables + grey pole-mounted NEPA transformers
 *   - Kenney CC0 sculpted streetlights (detail-light-single.glb) with
 *     NEPA-reactive glowing sodium lamps & night light pools
 *   - Kenney CC0 intersection traffic lights (detail-light-traffic.glb)
 *   - Authentic Lagos Bus Stop shelters ("OSHODI", "OJUELEGBA", "CMS / MARINA",
 *     "LEKKI PHASE 1", "IKEJA UNDER-BRIDGE", "YABA TECH")
 *   - Vibrant roadside market stalls, colored vendor umbrellas, portable
 *     "I Better Pass My Neighbor" generators, and Kenney GLB benches & dumpsters
 */

const LAGOS_BUS_STOPS = [
  { name: 'OSHODI BUS STOP',     sub: 'BRT • DANFO • KEKE' },
  { name: 'OJUELEGBA',           sub: 'SURULERE • YABA • CMS' },
  { name: 'IKEJA UNDER-BRIDGE',  sub: 'COMPUTER VILLAGE • ALLEN' },
  { name: 'CMS / MARINA',        sub: 'VICTORIA ISLAND • FERRY' },
  { name: 'LEKKI PHASE 1',       sub: 'ADMIRALTY WAY • IKOYI' },
  { name: 'MUSHIN OLOOSA',       sub: 'IDIORO • LADIPO MARKET' },
  { name: 'YABA TECH STOP',      sub: 'TEJUOSHO • SABO MARKET' },
  { name: 'OBALENDE PARK',       sub: 'IKOYI • THIRD MAINLAND' },
];

export default class StreetFurniture {
  constructor(scene) {
    this.scene  = scene;
    this._group = new THREE.Group();
    this._group.name = 'street_furniture';
    scene.add(this._group);
    this._mats = null;
    this._asyncTasks = [];
  }

  _initMaterials() {
    if (this._mats) return this._mats;

    const poleMat = assets.createPBRMaterial('concrete_wall', {
      color: '#9c968b',
      repeatX: 1,
      repeatY: 5,
      roughness: 0.92,
      normalScale: 0.65,
      cacheKey: 'nepa_pole_concrete',
    });

    const woodMat = assets.createPBRMaterial('wood', {
      color: '#7c5a3a',
      repeatX: 1,
      repeatY: 3,
      roughness: 0.88,
      normalScale: 0.75,
      cacheKey: 'lagos_timber_prop',
    });

    const ironMat = new THREE.MeshStandardMaterial({
      color: '#23282d',
      roughness: 0.5,
      metalness: 0.75,
    });

    const transformerMat = new THREE.MeshStandardMaterial({
      color: '#636d74',
      roughness: 0.55,
      metalness: 0.55,
    });

    const insulatorMat = new THREE.MeshStandardMaterial({
      color: '#ebe7de',
      roughness: 0.25,
      metalness: 0.1,
    });

    const lampGlowMat = new THREE.MeshStandardMaterial({
      color: '#fff4cf',
      emissive: '#ffb84d',
      emissiveIntensity: 0,
      roughness: 0.2,
    });
    assets.registerNepaMaterial(lampGlowMat, { maxIntensity: 2.6, generatorBacked: false });

    const cableMat = new THREE.LineBasicMaterial({ color: '#1b1d20' });

    const genRedMat = new THREE.MeshStandardMaterial({ color: '#b71c1c', roughness: 0.48, metalness: 0.35 });
    const genYellowMat = new THREE.MeshStandardMaterial({ color: '#f9a825', roughness: 0.45, metalness: 0.35 });

    const canopyColors = ['#d32f2f', '#1565c0', '#2e7d32', '#ef6c00', '#f9a825', '#6a1b9a'];
    const canopyMats = canopyColors.map((c) => new THREE.MeshStandardMaterial({
      color: c,
      roughness: 0.78,
      side: THREE.DoubleSide,
    }));

    const produceColors = ['#e53935', '#ffb300', '#43a047', '#f4511e', '#f5e6c8', '#7b1fa2'];
    const produceMats = produceColors.map((c) => new THREE.MeshStandardMaterial({
      color: c,
      roughness: 0.82,
    }));

    this._mats = {
      poleMat,
      woodMat,
      ironMat,
      transformerMat,
      insulatorMat,
      lampGlowMat,
      cableMat,
      genRedMat,
      genYellowMat,
      canopyMats,
      produceMats,
    };
    return this._mats;
  }

  /* ------------------------------------------------------------------------ */
  /* NEPA Concrete Utility Pole + Optional Transformer                        */
  /* ------------------------------------------------------------------------ */

  _makeNepaPole(x, z, rotY = 0, withTransformer = false) {
    const M = this._mats;
    const g = new THREE.Group();

    const h = 8.4;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, h, 8), M.poleMat);
    pole.position.y = h / 2;
    pole.castShadow = true;
    g.add(pole);

    // Dual cross-arms + porcelain ceramic insulators
    for (const cy of [h - 0.55, h - 1.3]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.11, 0.12), M.ironMat);
      arm.position.y = cy;
      g.add(arm);

      for (const ix of [-0.85, 0, 0.85]) {
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.18, 8), M.insulatorMat);
        ins.position.set(ix, cy + 0.14, 0);
        g.add(ins);
      }
    }

    // Pole-mounted cylindrical NEPA distribution transformer
    if (withTransformer) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.15, 12), M.transformerMat);
      drum.position.set(0.55, h - 2.6, 0);
      drum.castShadow = true;
      g.add(drum);
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.25), M.ironMat);
      bracket.position.set(0.25, h - 2.3, 0);
      g.add(bracket);
    }

    g.position.set(x, 0.14, z);
    g.rotation.y = rotY;
    return g;
  }

  /** Realistic catenary sagging NEPA overhead power cables between two poles. */
  _makePowerCableSpan(p1, p2) {
    const g = new THREE.Group();
    const M = this._mats;
    for (const off of [-0.65, 0.65]) {
      const a = new THREE.Vector3(p1.x + off, 7.85, p1.z);
      const b = new THREE.Vector3(p2.x + off, 7.85, p2.z);
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      mid.y -= 1.15; // realistic cable sag!
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const pts = curve.getPoints(10);
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      g.add(new THREE.Line(geo, M.cableMat));
    }
    return g;
  }

  /* ------------------------------------------------------------------------ */
  /* Lagos Curved Gooseneck Streetlight (fallback + GLB swap!)                */
  /* ------------------------------------------------------------------------ */

  _makeStreetLightAnchor(x, z, rotY) {
    const M = this._mats;
    const g = new THREE.Group();
    g.position.set(x, 0.14, z);
    g.rotation.y = rotY;

    // Glowing sodium bulb mounted at arm tip (reacts to NEPA power state!)
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.26), M.lampGlowMat);
    bulb.position.set(0, 6.22, 1.38);
    g.add(bulb);

    // Load Kenney CC0 detail-light-single.glb asynchronously and slot in cleanly
    const task = assets.loadProp('detail-light-single').then((model) => {
      model.scale.setScalar(6.7);
      // Center bottom cleanly on sidewalk
      const box = new THREE.Box3().setFromObject(model);
      model.position.y -= box.min.y;
      g.add(model);
    }).catch(() => {
      // Curved gooseneck fallback if GLB fails
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 6.3, 8), M.ironMat);
      post.position.y = 3.15;
      post.castShadow = true;
      g.add(post);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.5, 6), M.ironMat);
      arm.rotation.x = Math.PI / 2;
      arm.position.set(0, 6.25, 0.72);
      g.add(arm);
    });
    this._asyncTasks.push(task);

    return g;
  }

  /* ------------------------------------------------------------------------ */
  /* Intersection Traffic Signal (Kenney CC0 detail-light-traffic.glb)        */
  /* ------------------------------------------------------------------------ */

  _makeTrafficLight(x, z, rotY) {
    const g = new THREE.Group();
    g.position.set(x, 0.14, z);
    g.rotation.y = rotY;

    const task = assets.loadProp('detail-light-traffic').then((model) => {
      model.scale.setScalar(5.5);
      const box = new THREE.Box3().setFromObject(model);
      model.position.y -= box.min.y;
      g.add(model);
    }).catch(() => {});
    this._asyncTasks.push(task);
    return g;
  }

  /* ------------------------------------------------------------------------ */
  /* Authentic Lagos BRT / Danfo Bus Stop Shelter                             */
  /* ------------------------------------------------------------------------ */

  _makeBusStop(x, z, rotY, stopIndex) {
    const M = this._mats;
    const g = new THREE.Group();
    const stop = LAGOS_BUS_STOPS[stopIndex % LAGOS_BUS_STOPS.length];

    const zincMat = assets.createPBRMaterial('zinc_roof', {
      color: '#1b5e20',
      repeatX: 2,
      repeatY: 1,
      roughness: 0.55,
      metalness: 0.35,
      cacheKey: 'lagos_busstop_roof',
    });

    // Concrete platform step
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.12, 1.85),
      M.poleMat
    );
    pad.position.y = 0.06;
    pad.receiveShadow = true;
    g.add(pad);

    // Steel uprights + back safety glass panel
    for (const px of [-1.95, 0, 1.95]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.75, 8), M.ironMat);
      post.position.set(px, 1.4, -0.75);
      post.castShadow = true;
      g.add(post);
    }

    const backGlass = new THREE.Mesh(
      new THREE.BoxGeometry(3.85, 1.85, 0.06),
      new THREE.MeshStandardMaterial({ color: '#a8d5e5', roughness: 0.15, transparent: true, opacity: 0.45 })
    );
    backGlass.position.set(0, 1.45, -0.75);
    g.add(backGlass);

    // Sloped cantilevered roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.12, 2.15), zincMat);
    roof.position.set(0, 2.82, -0.05);
    roof.rotation.x = 0.1;
    roof.castShadow = true;
    g.add(roof);

    // Wooden bench slats
    const bench = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.09, 0.48), M.woodMat);
    bench.position.set(0, 0.56, -0.45);
    g.add(bench);

    // Bold glowing Lagos destination signboard
    const signTex = assets.createSignBoardTexture(
      stop.name, stop.sub, '#006837', '#FFFFFF', '#FFD700'
    );
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: '#ffffff',
      emissiveIntensity: 0,
      roughness: 0.4,
    });
    assets.registerNepaMaterial(signMat, { maxIntensity: 0.85, generatorBacked: false });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.65, 0.1), signMat);
    sign.position.set(0, 2.86, 1.0);
    g.add(sign);

    g.position.set(x, 0.14, z);
    g.rotation.y = rotY;
    return g;
  }

  /* ------------------------------------------------------------------------ */
  /* Vibrant Lagos Roadside Market Stall + Produce + Umbrella                 */
  /* ------------------------------------------------------------------------ */

  _makeMarketStall(x, z, rotY, rand) {
    const M = this._mats;
    const g = new THREE.Group();

    // 4 timber uprights
    const postGeo = new THREE.CylinderGeometry(0.05, 0.06, 2.35, 6);
    for (const [px, pz] of [[-1.35, -0.85], [1.35, -0.85], [-1.35, 0.85], [1.35, 0.85]]) {
      const p = new THREE.Mesh(postGeo, M.woodMat);
      p.position.set(px, 1.18, pz);
      p.castShadow = true;
      g.add(p);
    }

    // Sloped colorful Lagos tarp canopy
    const canopyMat = M.canopyMats[Math.floor(rand() * M.canopyMats.length)];
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.06, 2.15), canopyMat);
    canopy.position.set(0, 2.36, 0);
    canopy.rotation.x = 0.16;
    canopy.castShadow = true;
    g.add(canopy);

    // Wooden market display table + goods crates/basins
    const table = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.09, 0.95), M.woodMat);
    table.position.set(0, 0.92, 0.15);
    g.add(table);

    for (let i = 0; i < 4; i++) {
      const itemMat = M.produceMats[Math.floor(rand() * M.produceMats.length)];
      const crate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.19, 0.24, 10),
        itemMat
      );
      crate.position.set(-0.9 + i * 0.6, 1.08, 0.15 + (rand() - 0.5) * 0.2);
      g.add(crate);
    }

    g.position.set(x, 0.14, z);
    g.rotation.y = rotY;
    return g;
  }

  /* ------------------------------------------------------------------------ */
  /* Portable "I Better Pass My Neighbor" Shopfront Generator                 */
  /* ------------------------------------------------------------------------ */

  _makePortableGenerator(x, z, rotY, rand) {
    const M = this._mats;
    const g = new THREE.Group();
    const bodyMat = rand() < 0.55 ? M.genRedMat : M.genYellowMat;

    // Steel tubular roll cage frame + fuel tank + engine block
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.48), M.ironMat);
    frame.position.y = 0.28;
    frame.castShadow = true;
    g.add(frame);

    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.42), bodyMat);
    tank.position.y = 0.52;
    g.add(tank);

    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 8), M.transformerMat);
    muffler.rotation.z = Math.PI / 2;
    muffler.position.set(0.32, 0.34, 0.15);
    g.add(muffler);

    g.position.set(x, 0.14, z);
    g.rotation.y = rotY;
    return g;
  }

  /* ------------------------------------------------------------------------ */
  /* GLB Sidewalk Props (Benches & Waste Skips)                               */
  /* ------------------------------------------------------------------------ */

  _addGLBProp(name, x, z, rotY, scale) {
    const holder = new THREE.Group();
    holder.position.set(x, 0.14, z);
    holder.rotation.y = rotY;
    this._group.add(holder);

    const task = assets.loadProp(name).then((model) => {
      model.scale.setScalar(scale);
      const box = new THREE.Box3().setFromObject(model);
      model.position.y -= box.min.y;
      holder.add(model);
    }).catch(() => {});
    this._asyncTasks.push(task);
  }

  /* ------------------------------------------------------------------------ */
  /* Build Street Furniture Across All Lagos Blocks                           */
  /* ------------------------------------------------------------------------ */

  build(options = {}) {
    const {
      gridCols  = 8,
      gridRows  = 8,
      blockSize = 40,
      roadWidth = 10,
    } = options;

    this._initMaterials();
    const rand = mulberry32(0x57EE7F01);
    const step = blockSize + roadWidth;
    const offX = -(gridCols - 1) * step / 2;
    const offZ = -(gridRows - 1) * step / 2;
    const halfB = blockSize / 2; // 20m (curb edge)
    const verge = halfB - 0.85;  // 19.15m (safely on raised sidewalk!)

    let busIdx = 0;

    for (let r = 0; r < gridRows; r++) {
      for (let c = 0; c < gridCols; c++) {
        const cx = offX + c * step;
        const cz = offZ + r * step;
        const isIsland = r >= gridRows - 2; // VI / Lekki

        // 1. NEPA concrete utility poles + overhead cables along mainland streets
        if (!isIsland) {
          const pNorth = new THREE.Vector3(cx - verge + 0.3, 0, cz - verge + 0.3);
          const pSouth = new THREE.Vector3(cx - verge + 0.3, 0, cz + verge - 0.3);
          this._group.add(this._makeNepaPole(pNorth.x, pNorth.z, 0, (r + c) % 4 === 0));
          this._group.add(this._makeNepaPole(pSouth.x, pSouth.z, 0, false));
          this._group.add(this._makePowerCableSpan(pNorth, pSouth));

          // Connect overhead line across street to next block south
          if (r < gridRows - 3) {
            const pNext = new THREE.Vector3(cx - verge + 0.3, 0, cz + step - verge + 0.3);
            this._group.add(this._makePowerCableSpan(pSouth, pNext));
          }
        }

        // 2. Curved Streetlights cleanly on east & west block sidewalks facing the road
        this._group.add(this._makeStreetLightAnchor(cx - verge, cz, -Math.PI / 2));
        this._group.add(this._makeStreetLightAnchor(cx + verge, cz, Math.PI / 2));

        // 3. Traffic Lights at major avenue intersections
        if (r % 2 === 1 && c % 2 === 1) {
          this._group.add(this._makeTrafficLight(cx + verge - 0.2, cz + verge - 0.2, Math.PI / 4));
          this._group.add(this._makeTrafficLight(cx - verge + 0.2, cz - verge + 0.2, -3 * Math.PI / 4));
        }

        // 4. Lagos Bus Stop Shelters cleanly tucked on north sidewalk
        if ((r + c) % 3 === 0 && !(r === 2 && c === 4) && !(r === 4 && c === 3)) {
          this._group.add(this._makeBusStop(cx, cz - verge + 0.7, Math.PI, busIdx++));
        }

        // 5. Mainland Roadside Market Stalls + Portable Generators (never inside buildings!)
        if (!isIsland && !(r === 2 && c === 4) && !(r === 4 && c === 3)) {
          if (rand() < 0.65) {
            this._group.add(this._makeMarketStall(cx + (rand() - 0.5) * 14, cz + verge - 0.9, 0, rand));
          }
          if (rand() < 0.7) {
            this._group.add(this._makePortableGenerator(cx - 12 + rand() * 24, cz - verge + 1.3, 0, rand));
          }
        }

        // 6. Real GLB Benches (VI/Lekki promenade + parks) & Waste Dumpsters
        if (isIsland || (r + c) % 4 === 1) {
          this._addGLBProp('detail-bench', cx + 8, cz + verge - 0.5, 0, 2.35);
        }
        if ((r + c) % 3 === 2) {
          this._addGLBProp('detail-dumpster-open', cx + verge - 0.85, cz - 11, -Math.PI / 2, 2.25);
        }
      }
    }

    return this._group;
  }

  dispose() {
    this.scene.remove(this._group);
  }
}
