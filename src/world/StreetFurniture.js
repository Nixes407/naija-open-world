import * as THREE from 'three';
import assets from '../core/AssetManager.js';
import { mulberry32 } from '../core/Renderer.js';

/**
 * StreetFurniture.js (Mobile-Optimized Instanced & Batched Edition)
 * ---------------------------------------------------------------------------
 * Real-world Lagos roadside infrastructure rendered in ~25 total draw calls:
 *   - Concrete NEPA utility poles, cross-arms, insulators, pole transformers
 *     & catenary sagging power cables (merged into 1 LineSegments call!)
 *   - Kenney CC0 sculpted streetlights (detail-light-single.glb) & intersection
 *     traffic signals (detail-light-traffic.glb) stamped via InstancedMesh!
 *   - Authentic Lagos Bus Stop shelters ("OSHODI", "OJUELEGBA", "CMS / MARINA",
 *     "LEKKI PHASE 1", "IKEJA UNDER-BRIDGE", "YABA TECH")
 *   - Roadside market stalls, portable generators & instanced GLB benches/skips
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
  }

  _initMaterials() {
    if (this._mats) return this._mats;

    const poleMat = assets.createPBRMaterial('concrete_wall', {
      color: '#9c968b',
      repeatX: 1,
      repeatY: 4,
      roughness: 0.92,
      normalScale: 0.65,
      cacheKey: 'nepa_pole_concrete',
    });

    const woodMat = assets.createPBRMaterial('wood', {
      color: '#7c5a3a',
      repeatX: 1,
      repeatY: 2,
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

    const busGlassMat = new THREE.MeshStandardMaterial({
      color: '#a8d5e5',
      roughness: 0.15,
      transparent: true,
      opacity: 0.45,
    });

    const busRoofMat = assets.createPBRMaterial('zinc_roof', {
      color: '#1b5e20',
      repeatX: 2,
      repeatY: 1,
      roughness: 0.55,
      metalness: 0.35,
      cacheKey: 'lagos_busstop_roof',
    });

    const busSignMats = LAGOS_BUS_STOPS.map((stop) => {
      const tex = assets.createSignBoardTexture(stop.name, stop.sub, '#006837', '#FFFFFF', '#FFD700');
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: '#ffffff',
        emissiveIntensity: 0,
        roughness: 0.4,
      });
      assets.registerNepaMaterial(mat, { maxIntensity: 0.85, generatorBacked: false });
      return mat;
    });

    const cableMat = new THREE.LineBasicMaterial({ color: '#1b1d20' });
    const genRedMat = new THREE.MeshStandardMaterial({ color: '#b71c1c', roughness: 0.48, metalness: 0.35 });
    const genYellowMat = new THREE.MeshStandardMaterial({ color: '#f9a825', roughness: 0.45, metalness: 0.35 });

    const canopyMats = ['#d32f2f', '#1565c0', '#2e7d32', '#ef6c00', '#f9a825', '#6a1b9a'].map((c) =>
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.78, side: THREE.DoubleSide })
    );

    const produceMats = ['#e53935', '#ffb300', '#43a047', '#f4511e', '#f5e6c8'].map((c) =>
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.82 })
    );

    this._mats = {
      poleMat, woodMat, ironMat, transformerMat, insulatorMat,
      lampGlowMat, busGlassMat, busRoofMat, busSignMats,
      cableMat, genRedMat, genYellowMat, canopyMats, produceMats,
    };
    return this._mats;
  }

  _makeNepaPole(x, z, withTransformer = false) {
    const M = this._mats;
    const g = new THREE.Group();
    const h = 8.4;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, h, 7), M.poleMat);
    pole.position.y = h / 2;
    g.add(pole);

    for (const cy of [h - 0.55, h - 1.3]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.11, 0.12), M.ironMat);
      arm.position.y = cy;
      g.add(arm);

      for (const ix of [-0.85, 0, 0.85]) {
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.18, 6), M.insulatorMat);
        ins.position.set(ix, cy + 0.14, 0);
        g.add(ins);
      }
    }

    if (withTransformer) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.15, 10), M.transformerMat);
      drum.position.set(0.55, h - 2.6, 0);
      g.add(drum);
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.25), M.ironMat);
      bracket.position.set(0.25, h - 2.3, 0);
      g.add(bracket);
    }

    g.position.set(x, 0.14, z);
    return g;
  }

  _makePowerCableSpan(p1, p2) {
    const g = new THREE.Group();
    const M = this._mats;
    for (const off of [-0.65, 0.65]) {
      const a = new THREE.Vector3(p1.x + off, 7.85, p1.z);
      const b = new THREE.Vector3(p2.x + off, 7.85, p2.z);
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      mid.y -= 1.15;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(6));
      g.add(new THREE.Line(geo, M.cableMat));
    }
    return g;
  }

  _makeBusStop(x, z, rotY, stopIndex) {
    const M = this._mats;
    const g = new THREE.Group();

    const pad = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 1.85), M.poleMat);
    pad.position.y = 0.06;
    pad.receiveShadow = true;
    g.add(pad);

    for (const px of [-1.95, 0, 1.95]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.75, 6), M.ironMat);
      post.position.set(px, 1.4, -0.75);
      g.add(post);
    }

    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(3.85, 1.85, 0.06), M.busGlassMat);
    backGlass.position.set(0, 1.45, -0.75);
    g.add(backGlass);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.12, 2.15), M.busRoofMat);
    roof.position.set(0, 2.82, -0.05);
    roof.rotation.x = 0.1;
    roof.castShadow = true;
    g.add(roof);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.09, 0.48), M.woodMat);
    bench.position.set(0, 0.56, -0.45);
    g.add(bench);

    const signMat = M.busSignMats[stopIndex % M.busSignMats.length];
    const sign = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.65, 0.1), signMat);
    sign.position.set(0, 2.86, 1.0);
    g.add(sign);

    g.position.set(x, 0.14, z);
    g.rotation.y = rotY;
    return g;
  }

  _makeMarketStall(x, z, rotY, rand) {
    const M = this._mats;
    const g = new THREE.Group();

    const postGeo = new THREE.CylinderGeometry(0.05, 0.06, 2.35, 6);
    for (const [px, pz] of [[-1.35, -0.85], [1.35, -0.85], [-1.35, 0.85], [1.35, 0.85]]) {
      const p = new THREE.Mesh(postGeo, M.woodMat);
      p.position.set(px, 1.18, pz);
      g.add(p);
    }

    const canopyMat = M.canopyMats[Math.floor(rand() * M.canopyMats.length)];
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.06, 2.15), canopyMat);
    canopy.position.set(0, 2.36, 0);
    canopy.rotation.x = 0.16;
    g.add(canopy);

    const table = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.09, 0.95), M.woodMat);
    table.position.set(0, 0.92, 0.15);
    g.add(table);

    for (let i = 0; i < 4; i++) {
      const itemMat = M.produceMats[Math.floor(rand() * M.produceMats.length)];
      const crate = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.24, 8), itemMat);
      crate.position.set(-0.9 + i * 0.6, 1.08, 0.15 + (rand() - 0.5) * 0.2);
      g.add(crate);
    }

    g.position.set(x, 0.14, z);
    g.rotation.y = rotY;
    return g;
  }

  _makePortableGenerator(x, z, rotY, rand) {
    const M = this._mats;
    const g = new THREE.Group();
    const bodyMat = rand() < 0.55 ? M.genRedMat : M.genYellowMat;

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.48), M.ironMat);
    frame.position.y = 0.28;
    g.add(frame);

    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.42), bodyMat);
    tank.position.y = 0.52;
    g.add(tank);

    g.position.set(x, 0.14, z);
    g.rotation.y = rotY;
    return g;
  }

  _composeMatrix(x, y, z, rotY) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
    return m;
  }

  build(options = {}) {
    const {
      gridCols  = 8,
      gridRows  = 8,
      blockSize = 40,
      roadWidth = 10,
    } = options;

    this._initMaterials();
    const M = this._mats;
    const rand = mulberry32(0x57EE7F01);
    const step = blockSize + roadWidth;
    const offX = -(gridCols - 1) * step / 2;
    const offZ = -(gridRows - 1) * step / 2;
    const halfB = blockSize / 2;
    const verge = halfB - 0.85;

    const lampMatrices = [];
    const trafficMatrices = [];
    const benchMatrices = [];
    const dumpsterMatrices = [];

    let busIdx = 0;

    for (let r = 0; r < gridRows; r++) {
      for (let c = 0; c < gridCols; c++) {
        const cx = offX + c * step;
        const cz = offZ + r * step;
        const isIsland = r >= gridRows - 2;

        // 1. NEPA poles + catenary cables along mainland avenues
        if (!isIsland) {
          const pNorth = new THREE.Vector3(cx - verge + 0.3, 0, cz - verge + 0.3);
          const pSouth = new THREE.Vector3(cx - verge + 0.3, 0, cz + verge - 0.3);
          this._group.add(this._makeNepaPole(pNorth.x, pNorth.z, (r + c) % 4 === 0));
          this._group.add(this._makeNepaPole(pSouth.x, pSouth.z, false));
          this._group.add(this._makePowerCableSpan(pNorth, pSouth));

          if (r < gridRows - 3) {
            const pNext = new THREE.Vector3(cx - verge + 0.3, 0, cz + step - verge + 0.3);
            this._group.add(this._makePowerCableSpan(pSouth, pNext));
          }
        }

        // 2. Streetlights (GLB stamped via InstancedMesh + NEPA-reactive sodium bulbs!)
        for (const [lx, lz, rot] of [
          [cx - verge, cz, -Math.PI / 2],
          [cx + verge, cz, Math.PI / 2],
        ]) {
          lampMatrices.push(this._composeMatrix(lx, 0.14, lz, rot));
          const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.26), M.lampGlowMat);
          bulb.position.set(lx + Math.sin(rot) * 1.38, 6.36, lz + Math.cos(rot) * 1.38);
          bulb.rotation.y = rot;
          this._group.add(bulb);
        }

        // 3. Intersection Traffic Lights (InstancedMesh!)
        if (r % 2 === 1 && c % 2 === 1) {
          trafficMatrices.push(this._composeMatrix(cx + verge - 0.2, 0.14, cz + verge - 0.2, Math.PI / 4));
          trafficMatrices.push(this._composeMatrix(cx - verge + 0.2, 0.14, cz - verge + 0.2, -3 * Math.PI / 4));
        }

        // 4. Lagos Bus Stop Shelters
        if ((r + c) % 3 === 0 && !(r === 2 && c === 4) && !(r === 4 && c === 3)) {
          this._group.add(this._makeBusStop(cx, cz - verge + 0.7, Math.PI, busIdx++));
        }

        // 5. Mainland Roadside Market Stalls & Portable Generators
        if (!isIsland && !(r === 2 && c === 4) && !(r === 4 && c === 3)) {
          if (rand() < 0.65) {
            this._group.add(this._makeMarketStall(cx + (rand() - 0.5) * 14, cz + verge - 0.9, 0, rand));
          }
          if (rand() < 0.65) {
            this._group.add(this._makePortableGenerator(cx - 12 + rand() * 24, cz - verge + 1.3, 0, rand));
          }
        }

        // 6. Instanced GLB Benches & Waste Skips
        if (isIsland || (r + c) % 4 === 1) {
          benchMatrices.push(this._composeMatrix(cx + 8, 0.14, cz + verge - 0.5, 0));
        }
        if ((r + c) % 3 === 2) {
          dumpsterMatrices.push(this._composeMatrix(cx + verge - 0.85, 0.14, cz - 11, -Math.PI / 2));
        }
      }
    }

    // Batch ALL static poles, cables, bus stops, stalls, bulbs & generators into ~18 draw calls!
    assets.batchStaticGroup(this._group, { quadrants: false });

    // Load EACH GLB prop ONCE and stamp across all blocks via InstancedMesh (~6 draw calls total!)
    assets.spawnInstancedProp('detail-light-single', lampMatrices, { scale: 6.7, castShadow: false })
      .then((g) => this._group.add(g)).catch(() => {});
    assets.spawnInstancedProp('detail-light-traffic', trafficMatrices, { scale: 5.5, castShadow: false })
      .then((g) => this._group.add(g)).catch(() => {});
    assets.spawnInstancedProp('detail-bench', benchMatrices, { scale: 2.35, castShadow: false })
      .then((g) => this._group.add(g)).catch(() => {});
    assets.spawnInstancedProp('detail-dumpster-open', dumpsterMatrices, { scale: 2.25, castShadow: false })
      .then((g) => this._group.add(g)).catch(() => {});

    return this._group;
  }

  dispose() {
    this.scene.remove(this._group);
  }
}
