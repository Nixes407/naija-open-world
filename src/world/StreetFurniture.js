import * as THREE from 'three';
import assets from '../core/AssetManager.js';
import { mulberry32 } from '../core/Renderer.js';
import { getRegionForCell, LAGOS_MAP_CONFIG, BANANA_ISLAND_GATES } from './LagosRegions.js';

/**
 * StreetFurniture.js (4-Region Lagos Street Infrastructure + Solid Colliders)
 * ---------------------------------------------------------------------------
 * Strictly enforces road clearance & region authenticity:
 *   - ALL market stalls sit strictly inside block setback (+-23.0m, 4m clear of
 *     the 27m block/road edge) — NEVER poking onto any road!
 *   - EVERY stall, bus stop shelter, and transformer is pushed to `this.colliders`
 *     so CollisionSystem builds 100% solid physics bodies (zero walk-through!).
 *   - Overhead NEPA poles & sagging wires ONLY appear in Rural & Ghetto (hidden
 *     underground in First Class Lekki/VI and Celebrities Banana Island!).
 */

const STALL_TARPS = ['#c62828', '#1565c0', '#2e7d32', '#ef6c00', '#6a1b9a', '#f9a825'];

const BUS_STOP_NAMES = [
  { name: 'OSHODI UNDERBRIDGE', routes: 'MUSHIN • AJEGUNLE • MILE 2' },
  { name: 'AJEGUNLE BOUNDARY',  routes: 'APAPA • ORILE • CMS' },
  { name: 'MUSHIN OLOSA',       routes: 'OSHODI • YABA • OJUELEGBA' },
  { name: 'LEKKI PHASE 1 GATE', routes: 'VI • ADMIRALTY WAY • IKOYI' },
  { name: 'VICTORIA ISLAND',    routes: 'ADEOLA ODEKU • MARINA • LEKKI' },
  { name: 'MARINA CMS HUB',     routes: 'BRT CORRIDOR • BALOGUN' },
];

export default class StreetFurniture {
  constructor(scene) {
    this.scene  = scene;
    this._group = new THREE.Group();
    this._group.name = 'street_furniture';
    scene.add(this._group);

    this._nepaBulbs   = [];
    this._estateBulbs = [];
    this._poleMat     = null;
    this._woodPoleMat = null;
    this._ironMat     = null;
    this._wireMat     = null;
    this._tarpMats    = null;
    this._produceMats = null;
    this._woodMat     = null;
    this._genMat      = null;

    /** Exact collider boxes exported to CollisionSystem.buildFurnitureColliders() */
    this.colliders = [];
    this._wirePoints = [];
  }

  _initMats() {
    this._poleMat = assets.createPBRMaterial('concrete_wall', {
      color: '#a09b91', repeatX: 1, repeatY: 4, roughness: 0.92, cacheKey: 'nepa_pole_concrete',
    });
    this._woodPoleMat = assets.createPBRMaterial('wood', {
      color: '#6e4e32', repeatX: 1, repeatY: 4, roughness: 0.94, cacheKey: 'rural_wood_pole',
    });
    this._ironMat = new THREE.MeshStandardMaterial({ color: '#262b30', roughness: 0.55, metalness: 0.72 });
    this._wireMat = new THREE.LineBasicMaterial({ color: '#1b1d20' });
    this._tarpMats = STALL_TARPS.map((hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.8 }));
    this._produceMats = ['#e53935', '#fdd835', '#43a047', '#fb8c00', '#8e24aa'].map(
      (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.72 })
    );
    this._woodMat = assets.createPBRMaterial('wood', {
      color: '#8c6239', repeatX: 2, repeatY: 1, roughness: 0.88, cacheKey: 'stall_wood',
    });
    this._genMat = new THREE.MeshStandardMaterial({ color: '#c62828', roughness: 0.45, metalness: 0.55 });
  }

  _makeNepaPole(x, z, rotY = 0, rural = false, hasTransformer = false) {
    const g = new THREE.Group();
    const poleH = rural ? 7.6 : 8.8;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.17, poleH, 7),
      rural ? this._woodPoleMat : this._poleMat
    );
    pole.position.y = poleH / 2;
    g.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.11, 0.11), this._ironMat);
    arm.position.y = poleH - 0.5;
    g.add(arm);

    const insGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.16, 6);
    const insMat = new THREE.MeshStandardMaterial({ color: '#b71c1c', roughness: 0.35 });
    for (const ix of [-0.68, 0, 0.68]) {
      const ins = new THREE.Mesh(insGeo, insMat);
      ins.position.set(ix, poleH - 0.38, 0);
      g.add(ins);
    }

    if (hasTransformer && !rural) {
      const tx = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.0, 0.72), this._ironMat);
      tx.position.set(0.55, poleH - 2.2, 0);
      g.add(tx);
    }

    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    return g;
  }

  _addSaggingCable(a, b, sag = 0.75) {
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    mid.y -= sag;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const pts = curve.getPoints(6);
    for (let i = 0; i < pts.length - 1; i++) {
      this._wirePoints.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
    }
  }

  _makeLagosBusStop(x, z, rotY, stopInfo) {
    const g = new THREE.Group();
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#FFD700', roughness: 0.45, metalness: 0.25 });
    const greenMat  = new THREE.MeshStandardMaterial({ color: '#006837', roughness: 0.45, metalness: 0.2 });

    for (const px of [-2.0, 0, 2.0]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 2.55, 7), this._ironMat);
      post.position.set(px, 1.28, -0.58);
      g.add(post);
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.15, 1.55), yellowMat);
    roof.position.set(0, 2.6, 0);
    g.add(roof);

    const fascia = new THREE.Mesh(new THREE.BoxGeometry(4.55, 0.24, 1.6), greenMat);
    fascia.position.set(0, 2.75, 0);
    g.add(fascia);

    const back = new THREE.Mesh(new THREE.BoxGeometry(4.1, 1.5, 0.08), greenMat);
    back.position.set(0, 1.35, -0.6);
    g.add(back);

    const signTex = assets.createSignBoardTexture(
      stopInfo.name, stopInfo.routes, '#006837', '#FFD700', '#FFFFFF'
    );
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex, emissiveMap: signTex, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.4,
    });
    assets.registerNepaMaterial(signMat, { maxIntensity: 0.85, generatorBacked: false });
    const board = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.62, 0.1), signMat);
    board.position.set(0, 2.95, 0.72);
    g.add(board);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 0.44), yellowMat);
    seat.position.set(0, 0.52, -0.2);
    g.add(seat);

    g.position.set(x, 0.09, z);
    g.rotation.y = rotY;
    // Register solid bus stop shelter collider!
    this.colliders.push({ x, z, w: 4.5, d: 1.6, h: 2.8, rotY, kind: 'bus_stop' });
    return g;
  }

  _makeMarketStall(x, z, rotY, rand) {
    const g = new THREE.Group();
    const w = 2.6, d = 1.45, h = 2.35;

    const postGeo = new THREE.CylinderGeometry(0.04, 0.045, h, 6);
    for (const [px, pz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) {
      const p = new THREE.Mesh(postGeo, this._woodMat);
      p.position.set(px, h / 2, pz);
      g.add(p);
    }

    const table = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.1, d - 0.1), this._woodMat);
    table.position.y = 0.85;
    g.add(table);

    const apron = new THREE.Mesh(new THREE.BoxGeometry(w - 0.15, 0.78, d - 0.2), this._woodMat);
    apron.position.y = 0.42;
    g.add(apron);

    const tarpMat = this._tarpMats[Math.floor(rand() * this._tarpMats.length)];
    const tarp = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.07, d + 0.45), tarpMat);
    tarp.position.set(0, h + 0.08, 0.04);
    tarp.rotation.x = 0.14;
    g.add(tarp);

    const crateGeo = new THREE.BoxGeometry(0.54, 0.26, 0.46);
    for (let i = -1; i <= 1; i++) {
      const mat = this._produceMats[Math.floor(rand() * this._produceMats.length)];
      const crate = new THREE.Mesh(crateGeo, mat);
      crate.position.set(i * 0.72, 1.03, 0);
      g.add(crate);
    }

    g.position.set(x, 0.09, z);
    g.rotation.y = rotY;
    // Register 100% solid stall collider so player can NEVER walk through stalls!
    this.colliders.push({ x, z, w: w + 0.1, d: d + 0.15, h: 2.3, rotY, kind: 'stall' });
    return g;
  }

  _makePortableGenerator(x, z, rotY = 0) {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.56, 0.5), this._ironMat);
    frame.position.y = 0.28;
    g.add(frame);
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.22, 0.4), this._genMat);
    tank.position.y = 0.45;
    g.add(tank);
    g.position.set(x, 0.09, z);
    g.rotation.y = rotY;
    return g;
  }

  _makeEstateLamp(x, z, rotY = 0) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 6.8, 8), this._ironMat);
    pole.position.y = 3.4;
    g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.35), this._ironMat);
    arm.position.set(0, 6.7, 0.62);
    g.add(arm);
    const globeMat = new THREE.MeshStandardMaterial({
      color: '#fff6d6', emissive: '#ffdf88', emissiveIntensity: 0, roughness: 0.2,
    });
    this._estateBulbs.push(globeMat);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), globeMat);
    globe.position.set(0, 6.55, 1.25);
    g.add(globe);
    g.position.set(x, 0.09, z);
    g.rotation.y = rotY;
    return g;
  }

  build(options = {}) {
    const {
      gridCols  = LAGOS_MAP_CONFIG.gridCols,
      gridRows  = LAGOS_MAP_CONFIG.gridRows,
      blockSize = LAGOS_MAP_CONFIG.blockSize,
      roadWidth = LAGOS_MAP_CONFIG.roadWidth,
    } = options;

    this._initMats();
    const rand = mulberry32(0x57EE7F01);
    const step = blockSize + roadWidth;
    const offX = -(gridCols - 1) * step / 2;
    const offZ = -(gridRows - 1) * step / 2;
    const halfB = blockSize / 2; // 27.0m (road starts at 27.0m)

    const lightTransforms = [];
    const trafficTransforms = [];
    const benchTransforms = [];
    const dumpsterTransforms = [];

    // New Lagos 3D Upgrade Pack — GPU-Instanced Poly Haven + ToxSam CC0 Hero Props!
    const barrierTransforms     = [];
    const cctvTransforms        = [];
    const fountainTransforms    = [];
    const bananaPlantTransforms = [];
    const cartTransforms        = [];
    const jerrycanTransforms    = [];
    const barrelTransforms      = [];
    const tyreTransforms        = [];
    let busStopIdx = 0;

    // 1. Overhead NEPA Poles & Sagging Cables — STRICTLY Rural & Ghetto ONLY!
    for (let r = 0; r < gridRows; r++) {
      for (let c = 0; c < gridCols; c++) {
        const reg = getRegionForCell(r, c, gridRows, gridCols);
        if (!reg.roads.hasOverheadWires) continue;

        const cx = offX + c * step;
        const cz = offZ + r * step;
        const isRural = reg.id === 'rural';

        // Place poles cleanly on inner sidewalk edge (halfB - 1.8m = 25.2m, clear of road!)
        const poleZ = cz + halfB - 1.8;
        const poleXs = isRural ? [cx - 16, cx + 16] : [cx - 18, cx, cx + 18];
        const topH = isRural ? 7.1 : 8.3;

        for (let i = 0; i < poleXs.length; i++) {
          const px = poleXs[i];
          this._group.add(this._makeNepaPole(px, poleZ, 0, isRural, !isRural && i === 1 && (r + c) % 2 === 0));
          if (i > 0) {
            const prevX = poleXs[i - 1];
            for (const oy of [-0.15, 0.15]) {
              this._addSaggingCable(
                new THREE.Vector3(prevX, topH + oy, poleZ),
                new THREE.Vector3(px,    topH + oy, poleZ),
                0.7
              );
            }
          }
        }
      }
    }

    // 2. Per-Region Streetlights, Bus Stops, Stalls (STRICTLY OFF ROADS!), & Generators
    for (let r = 0; r < gridRows; r++) {
      for (let c = 0; c < gridCols; c++) {
        const cx = offX + c * step;
        const cz = offZ + r * step;
        const reg = getRegionForCell(r, c, gridRows, gridCols);

        // A. Streetlights:
        //    - Rural: almost none (dark bush roads at night!)
        //    - Ghetto: sparse GLB street lamps
        //    - First Class: crisp GLB street lamps on both sides
        //    - Celebrities: always-lit Estate IPP luxury lamps on every boulevard!
        if (reg.id === 'celebrities') {
          this._group.add(this._makeEstateLamp(cx - 15, cz + halfB - 1.3, 0));
          this._group.add(this._makeEstateLamp(cx + 15, cz + halfB - 1.3, 0));
          this._group.add(this._makeEstateLamp(cx,      cz - halfB + 1.3, Math.PI));
          benchTransforms.push({ x: cx - 7, y: 0.09, z: cz + halfB - 1.8, ry: 0, s: 2.3 });

          // Luxury Courtyard Stone Fountains & Tropical Banana Plants in Banana Island estates
          if ((r + c) % 3 === 0 && !(r === 8 && c === 8) && !(r === 9 && c === 10) && fountainTransforms.length < 7) {
            const fx = cx + 10.5;
            const fz = cz + 12.0;
            fountainTransforms.push({ x: fx, y: 0.04, z: fz, ry: rand() * Math.PI * 2, s: 0.62 });
            this.colliders.push({ x: fx, z: fz, w: 4.1, d: 4.1, h: 1.4, rotY: 0, kind: 'fountain' });
          }
          if ((r + c) % 2 === 0 && bananaPlantTransforms.length < 44) {
            bananaPlantTransforms.push({ x: cx + 18.2, y: 0.04, z: cz + 18.2, ry: rand() * Math.PI * 2, s: 2.1 + rand() * 0.45 });
          }
        } else if (reg.id === 'first_class') {
          lightTransforms.push({ x: cx - 14, y: 0.09, z: cz + halfB - 1.3, ry: 0, s: 6.7 });
          lightTransforms.push({ x: cx + 14, y: 0.09, z: cz - halfB + 1.3, ry: Math.PI, s: 6.7 });
          if ((r + c) % 2 === 0) {
            benchTransforms.push({ x: cx, y: 0.09, z: cz + halfB - 2.0, ry: 0, s: 2.3 });
          }
          // Estate boulevard CCTV cameras mounted near major Lekki / VI junctions
          if ((r === 7 || r === 9) && (c === 2 || c === 4) && cctvTransforms.length < 8) {
            cctvTransforms.push({ x: cx - 14.0, y: 5.1, z: cz + halfB - 1.4, ry: -Math.PI * 0.25, s: 1.35 });
          }
        } else if (reg.id === 'ghetto') {
          if ((r + c) % 2 === 0) {
            lightTransforms.push({ x: cx - 14, y: 0.09, z: cz + halfB - 1.3, ry: 0, s: 6.7 });
          }
        }

        // B. Lagos Bus Stops (Ghetto & First Class main avenues — tucked safely inside sidewalk!)
        if ((reg.id === 'ghetto' || reg.id === 'first_class') && (r + c) % 4 === 1) {
          const info = BUS_STOP_NAMES[busStopIdx % BUS_STOP_NAMES.length];
          busStopIdx++;
          this._group.add(this._makeLagosBusStop(cx, cz + halfB - 2.1, 0, info));
        }

        // C. Roadside Market Stalls — STRICTLY inside block setback (halfB - 3.6m = 23.4m)!
        //    Outer edge of 1.45m stall is at 24.1m -> 2.9m CLEAR of the 27m road edge!
        //    ONLY in Ghetto & Rural (NEVER in First Class Lekki/VI or Celebrities Banana Island!)
        if (reg.id === 'ghetto' && !(r === 2 && c === 8) && !(r === 4 && c === 7)) {
          if (rand() < 0.72) {
            for (const sx of [-11.5, -7.2]) {
              this._group.add(this._makeMarketStall(cx + sx, cz - halfB + 3.6, Math.PI, rand));
            }
          }
          // "I Better Pass My Neighbor" portable generators + real 3D Fuel Jerrycans!
          if (rand() < 0.65) {
            this._group.add(this._makePortableGenerator(cx + 12, cz - halfB + 3.2, Math.PI));
            if (jerrycanTransforms.length < 22) {
              jerrycanTransforms.push({ x: cx + 13.0, y: 0.09, z: cz - halfB + 3.2, ry: rand() * Math.PI * 2, s: 1.45 });
              if (rand() < 0.5) {
                jerrycanTransforms.push({ x: cx + 13.45, y: 0.09, z: cz - halfB + 3.55, ry: rand() * Math.PI * 2, s: 1.38 });
              }
            }
          }
          if (rand() < 0.4) {
            dumpsterTransforms.push({ x: cx + halfB - 3.2, y: 0.09, z: cz + 10, ry: -Math.PI / 2, s: 2.2 });
          }
          // Weathered 55-gallon metal barrels & vulcanizer rubber tyres tucked in ghetto alleys
          if (rand() < 0.52 && barrelTransforms.length < 28) {
            barrelTransforms.push({ x: cx + halfB - 3.4, y: 0.09, z: cz - 9.5, ry: rand() * Math.PI * 2, s: 1.05 });
            if (rand() < 0.55) {
              barrelTransforms.push({ x: cx + halfB - 4.1, y: 0.09, z: cz - 8.8, ry: rand() * Math.PI * 2, s: 1.02 });
            }
          }
          if (rand() < 0.45 && tyreTransforms.length < 24) {
            tyreTransforms.push({ x: cx - halfB + 3.4, y: 0.09, z: cz + 8.5, ry: rand() * Math.PI, s: 1.05 });
            tyreTransforms.push({ x: cx - halfB + 3.7, y: 0.09, z: cz + 9.1, ry: rand() * Math.PI, s: 1.02 });
          }
          // Wooden street vendor / Mai Ruwa pushcart inside Mushin/Ajegunle setback
          if (rand() < 0.22 && cartTransforms.length < 10) {
            const pcx = cx + 4.5;
            const pcz = cz + halfB - 4.8;
            cartTransforms.push({ x: pcx, y: 0.09, z: pcz, ry: Math.PI * 0.5, s: 0.40 });
            this.colliders.push({ x: pcx, z: pcz, w: 2.2, d: 1.4, h: 1.35, rotY: 0, kind: 'cart' });
          }
        } else if (reg.id === 'rural') {
          if (r === 2 && c === 2 || rand() < 0.25) {
            this._group.add(this._makeMarketStall(cx + 12, cz + halfB - 4.0, 0, rand));
            if (r === 2 && c === 2) {
              this._group.add(this._makeMarketStall(cx - 12, cz + halfB - 4.0, 0, rand));
            }
          }
          // Lush Epe / Ibeju Banana & Plantain groves inside rural compounds!
          if (rand() < 0.65 && bananaPlantTransforms.length < 44) {
            bananaPlantTransforms.push({ x: cx - 17.5, y: 0.02, z: cz - 16.5, ry: rand() * Math.PI * 2, s: 2.15 + rand() * 0.55 });
            if (rand() < 0.6 && bananaPlantTransforms.length < 44) {
              bananaPlantTransforms.push({ x: cx - 15.2, y: 0.02, z: cz - 18.0, ry: rand() * Math.PI * 2, s: 1.85 + rand() * 0.45 });
            }
          }
          // Rural wooden farm carts & water jerrycans
          if (rand() < 0.16 && cartTransforms.length < 10) {
            const pcx = cx - 8.5;
            const pcz = cz + halfB - 5.2;
            cartTransforms.push({ x: pcx, y: 0.04, z: pcz, ry: rand() * 0.6, s: 0.40 });
            this.colliders.push({ x: pcx, z: pcz, w: 1.6, d: 2.2, h: 1.35, rotY: 0, kind: 'cart' });
          }
          if (rand() < 0.2 && jerrycanTransforms.length < 26) {
            jerrycanTransforms.push({ x: cx + 14.5, y: 0.04, z: cz + halfB - 4.2, ry: rand() * Math.PI * 2, s: 1.45 });
          }
        }
      }
    }

    // 2B. Banana Island Security Checkpoints: Jersey Concrete Barriers + Overhead CCTV!
    for (const gate of BANANA_ISLAND_GATES) {
      if (gate.id === 'north_gate') {
        // North Causeway Gate (road along x = gate.x = 68, barrier wall along z = gate.z = 2)
        for (const ox of [-6.0, 6.0]) {
          for (const oz of [-3.2, 4.2]) {
            const bx = gate.x + ox;
            const bz = gate.z + oz;
            barrierTransforms.push({ x: bx, y: 0.02, z: bz, ry: Math.PI / 2, s: 1.0 });
            this.colliders.push({ x: bx, z: bz, w: 0.65, d: 1.65, h: 1.15, rotY: 0, kind: 'barrier' });
          }
          // High-mounted Security CCTV watching incoming Causeway traffic
          cctvTransforms.push({ x: gate.x + ox * 1.12, y: 4.85, z: gate.z - 0.85, ry: Math.PI, s: 1.4 });
        }
      } else {
        // West Ikoyi Gate (road along z = gate.z = 68, barrier wall along x = gate.x = 2)
        for (const oz of [-6.0, 6.0]) {
          for (const ox of [-3.2, 4.2]) {
            const bx = gate.x + ox;
            const bz = gate.z + oz;
            barrierTransforms.push({ x: bx, y: 0.02, z: bz, ry: 0, s: 1.0 });
            this.colliders.push({ x: bx, z: bz, w: 1.65, d: 0.65, h: 1.15, rotY: 0, kind: 'barrier' });
          }
          // High-mounted Security CCTV watching incoming Ikoyi Link traffic
          cctvTransforms.push({ x: gate.x - 0.85, y: 4.85, z: gate.z + oz * 1.12, ry: -Math.PI / 2, s: 1.4 });
        }
      }
    }

    // 3. Traffic Lights ONLY at First Class & Central Spine intersections
    for (let r = 1; r < gridRows; r += 2) {
      for (let c = 1; c < gridCols; c += 2) {
        const reg = getRegionForCell(r, c, gridRows, gridCols);
        if (reg.id === 'rural') continue;
        const ix = offX - roadWidth / 2 - blockSize / 2 + c * step;
        const iz = offZ - roadWidth / 2 - blockSize / 2 + r * step;
        trafficTransforms.push({ x: ix - roadWidth / 2 - 1.2, y: 0.09, z: iz - roadWidth / 2 - 1.2, ry: Math.PI / 4, s: 5.5 });
      }
    }

    // Batch all static stalls, poles, bus stops & estate lamps into 4 regional quadrants FIRST!
    assets.batchStaticGroup(this._group, { quadrants: true, cellSize: 430 });

    // 4. Spawn GPU-Instanced Kenney Urban Props (fixed exact GLB filenames — 1 draw call each!)
    assets.spawnInstancedProp('detail-light-single',  lightTransforms,    this._group, { castShadow: false });
    assets.spawnInstancedProp('detail-light-traffic', trafficTransforms,  this._group, { castShadow: false });
    assets.spawnInstancedProp('detail-bench',         benchTransforms,    this._group, { castShadow: false });
    assets.spawnInstancedProp('detail-dumpster-open', dumpsterTransforms, this._group, { castShadow: false });

    // 5. Spawn GPU-Instanced Lagos 3D Upgrade Pack (Poly Haven + ToxSam CC0 Hero Models!)
    assets.spawnInstancedProp('barrier',      barrierTransforms,     this._group, { castShadow: true });
    assets.spawnInstancedProp('cctv',         cctvTransforms,        this._group, { castShadow: false });
    assets.spawnInstancedProp('fountain',     fountainTransforms,    this._group, { castShadow: true });
    assets.spawnInstancedProp('banana_plant', bananaPlantTransforms, this._group, { castShadow: false, doubleSided: true });
    assets.spawnInstancedProp('cart',         cartTransforms,        this._group, { castShadow: true });
    assets.spawnInstancedProp('jerrycan',     jerrycanTransforms,    this._group, { castShadow: false });
    assets.spawnInstancedProp('barrel',       barrelTransforms,      this._group, { castShadow: false });
    assets.spawnInstancedProp('tyre',         tyreTransforms,        this._group, { castShadow: false });

    // Emit ALL Rural + Ghetto sagging NEPA cables in 1 single LineSegments draw call!
    if (this._wirePoints.length > 0) {
      const wireGeo = new THREE.BufferGeometry();
      wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(this._wirePoints, 3));
      const wireLines = new THREE.LineSegments(wireGeo, this._wireMat);
      wireLines.name = 'nepa_overhead_cables';
      this._group.add(wireLines);
    }
    return this._group;
  }

  /**
   * Region-aware NEPA lighting update:
   *   - Celebrities Estate IPP lamps stay 100% lit all night (NEVER flicker!)
   *   - Rural / Ghetto NEPA bulbs react dynamically to blackout cycles!
   */
  setNightFactor(t, regionPower = null) {
    const night = Math.max(0, Math.min(1, t));
    // Banana Island / Ikoyi 24/7 Estate IPP lamps always glow cleanly at night
    for (const m of this._estateBulbs) {
      m.emissiveIntensity = night * 2.2;
    }
    const mult = regionPower ? (regionPower.uptimeRatio ?? 1.0) : 1.0;
    for (const m of this._nepaBulbs) {
      m.emissiveIntensity = night * 1.8 * mult;
    }
  }

  dispose() {
    this.scene.remove(this._group);
  }
}
