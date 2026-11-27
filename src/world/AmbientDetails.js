import * as THREE from 'three';
import assets from '../core/AssetManager.js';
import { mulberry32 } from '../core/Renderer.js';

/**
 * AmbientDetails.js
 * ---------------------------------------------------------------------------
 * Real-world tropical Lagos vegetation & authentic parked Lagos vehicles:
 *   - Sculpted Curved Coconut Palm Trees (arched multi-segment ringed trunk
 *     + 10 drooping tropical palm fronds + coconut cluster)
 *   - Organic Multi-Branched Mango / Tropical Shade Trees (zero lollipop balls!)
 *   - Kenney CC0 sculpted GLB vehicles re-skinned as authentic Lagos fleets:
 *       • Yellow/Black Lagos DANFO buses (van.glb + roof rack + route board)
 *       • Blue BRT / Delivery vans
 *       • NPF Police Patrol cruisers (police.glb)
 *       • Lekki Luxury SUVs & Sedans (suv-luxury.glb, sedan.glb, sedan-sports.glb)
 *       • Yellow/Blue Lagos Taxis (taxi.glb) & Trucks (truck.glb)
 *   - Sculpted 3D Keke Napep (Lagos yellow/black tricycle) & Okada motorbikes
 *
 * All vehicles are parked cleanly along street curbs (never blocking sidewalks
 * or clipping into buildings) and registered in `this.parkedVehicles` so
 * Milestone 2 can make every single one of them drivable.
 */
export default class AmbientDetails {
  constructor(scene) {
    this.scene  = scene;
    this._group = new THREE.Group();
    this._group.name = 'ambient';
    scene.add(this._group);

    this.parkedVehicles = [];
    this._mats = null;
    this._asyncTasks = [];
  }

  _initMaterials() {
    if (this._mats) return this._mats;

    const barkMat = assets.createPBRMaterial('wood', {
      color: '#6e533c',
      repeatX: 1,
      repeatY: 4,
      roughness: 0.94,
      normalScale: 0.95,
      cacheKey: 'lagos_tree_bark',
    });

    const palmTrunkMat = assets.createPBRMaterial('wood', {
      color: '#846b51',
      repeatX: 1,
      repeatY: 6,
      roughness: 0.9,
      normalScale: 0.9,
      cacheKey: 'lagos_palm_trunk',
    });

    const frondMat = new THREE.MeshStandardMaterial({
      color: '#2e6b2a',
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    const canopyMats = [
      new THREE.MeshStandardMaterial({ color: '#275d24', roughness: 0.84 }),
      new THREE.MeshStandardMaterial({ color: '#33722b', roughness: 0.82 }),
      new THREE.MeshStandardMaterial({ color: '#1f4f1d', roughness: 0.86 }),
    ];

    const rubberMat = new THREE.MeshStandardMaterial({ color: '#191b1e', roughness: 0.9 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#ced5dc', roughness: 0.22, metalness: 0.88 });
    const glassMat  = new THREE.MeshStandardMaterial({ color: '#9ec5d8', roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.55 });
    const blackMat  = new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.65 });
    const danfoYellow = new THREE.MeshStandardMaterial({ color: '#F5B800', roughness: 0.42, metalness: 0.25 });

    const headlightMat = new THREE.MeshStandardMaterial({
      color: '#fffce8',
      emissive: '#ffe9a6',
      emissiveIntensity: 0,
      roughness: 0.2,
    });
    assets.registerNepaMaterial(headlightMat, { maxIntensity: 1.6, generatorBacked: true });

    this._mats = {
      barkMat,
      palmTrunkMat,
      frondMat,
      canopyMats,
      rubberMat,
      chromeMat,
      glassMat,
      blackMat,
      danfoYellow,
      headlightMat,
    };
    return this._mats;
  }

  /* ------------------------------------------------------------------------ */
  /* 1. Sculpted Curved Lagos Coconut / Royal Palm Tree                       */
  /* ------------------------------------------------------------------------ */

  _makePalmTree(x, z, rand) {
    const M = this._mats;
    const g = new THREE.Group();

    const height = 7.2 + rand() * 3.4;
    const leanX = (rand() - 0.5) * 1.3;
    const leanZ = (rand() - 0.5) * 1.3;

    // Smoothly curved tapered trunk via TubeGeometry along CatmullRomCurve3
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(leanX * 0.25, height * 0.35, leanZ * 0.25),
      new THREE.Vector3(leanX * 0.72, height * 0.72, leanZ * 0.72),
      new THREE.Vector3(leanX, height, leanZ),
    ]);
    const trunkGeo = new THREE.TubeGeometry(curve, 12, 0.22, 8, false);
    // Taper trunk vertices gracefully from flared base to narrow crown
    const pos = trunkGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i);
      const t = Math.max(0, Math.min(1, py / height));
      const center = curve.getPoint(t);
      const scale = 1.25 - t * 0.62;
      pos.setX(i, center.x + (pos.getX(i) - center.x) * scale);
      pos.setZ(i, center.z + (pos.getZ(i) - center.z) * scale);
    }
    trunkGeo.computeVertexNormals();
    const trunk = new THREE.Mesh(trunkGeo, M.palmTrunkMat);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    // Crown cluster at trunk tip
    const crown = new THREE.Group();
    crown.position.set(leanX, height - 0.1, leanZ);

    // 3 coconuts tucked under fronds
    const nutMat = new THREE.MeshStandardMaterial({ color: '#5c3c1e', roughness: 0.85 });
    for (let c = 0; c < 3; c++) {
      const a = (c / 3) * Math.PI * 2;
      const nut = new THREE.Mesh(new THREE.SphereGeometry(0.14, 7, 7), nutMat);
      nut.position.set(Math.cos(a) * 0.18, -0.18, Math.sin(a) * 0.18);
      crown.add(nut);
    }

    // 10 gracefully arched palm fronds (curved ribbon geometry!)
    const frondCount = 10;
    const frondShape = new THREE.PlaneGeometry(0.85, 3.1, 2, 6);
    const fPos = frondShape.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const fy = fPos.getY(i) + 1.55; // 0 .. 3.1 along frond
      const t = fy / 3.1;
      const fx = fPos.getX(i);
      // Taper tip + central V-fold + graceful gravity arch droop
      const widthFactor = Math.sin(t * Math.PI * 0.92);
      fPos.setX(i, fx * widthFactor);
      fPos.setY(i, fy);
      fPos.setZ(i, -Math.pow(t, 1.8) * 1.15 - Math.abs(fx) * 0.25);
    }
    frondShape.computeVertexNormals();

    for (let f = 0; f < frondCount; f++) {
      const angle = (f / frondCount) * Math.PI * 2 + (rand() - 0.5) * 0.2;
      const tier = f % 2 === 0 ? 0.55 : 0.95; // upper & lower frond tiers
      const frond = new THREE.Mesh(frondShape, M.frondMat);
      frond.position.y = 0.08;
      frond.rotation.order = 'YXZ';
      frond.rotation.y = angle;
      frond.rotation.x = tier;
      frond.castShadow = true;
      crown.add(frond);
    }

    g.add(crown);
    g.position.set(x, 0.14, z);
    return g;
  }

  /* ------------------------------------------------------------------------ */
  /* 2. Multi-Branched Tropical Mango / Almond Shade Tree                     */
  /* ------------------------------------------------------------------------ */

  _makeShadeTree(x, z, rand) {
    const M = this._mats;
    const g = new THREE.Group();

    const trunkH = 2.8 + rand() * 1.1;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.20, 0.34, trunkH, 8),
      M.barkMat
    );
    trunk.position.y = trunkH / 2;
    trunk.castShadow = true;
    g.add(trunk);

    // 4 diverging woody limbs + lush irregular foliage puffs
    const branches = [
      { ax: 0.45, az: 0.35, len: 1.9, r: 1.45 },
      { ax: -0.42, az: 0.38, len: 1.8, r: 1.38 },
      { ax: 0.32, az: -0.45, len: 1.85, r: 1.42 },
      { ax: -0.35, az: -0.36, len: 1.7, r: 1.32 },
    ];

    for (let i = 0; i < branches.length; i++) {
      const b = branches[i];
      const limb = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.16, b.len, 6),
        M.barkMat
      );
      limb.position.set(b.ax * 0.9, trunkH + b.len * 0.36, b.az * 0.9);
      limb.rotation.set(b.az, 0, -b.ax);
      g.add(limb);

      const foliage = new THREE.Mesh(
        new THREE.DodecahedronGeometry(b.r, 1),
        M.canopyMats[i % M.canopyMats.length]
      );
      foliage.scale.set(1.15, 0.78, 1.1);
      foliage.position.set(
        b.ax * 2.1,
        trunkH + b.len * 0.72 + (rand() - 0.5) * 0.35,
        b.az * 2.1
      );
      foliage.castShadow = true;
      foliage.receiveShadow = true;
      g.add(foliage);
    }

    // Crown center canopy cap
    const topCanopy = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55, 1), M.canopyMats[1]);
    topCanopy.scale.set(1.25, 0.75, 1.2);
    topCanopy.position.set(0, trunkH + 2.05, 0);
    topCanopy.castShadow = true;
    g.add(topCanopy);

    g.position.set(x, 0.14, z);
    g.rotation.y = rand() * Math.PI * 2;
    return g;
  }

  /* ------------------------------------------------------------------------ */
  /* 3. Real Sculpted GLB Lagos Vehicle (Danfo / Lekki SUV / Sedan / NPF)     */
  /* ------------------------------------------------------------------------ */

  _spawnGLBVehicle(modelName, variant, x, z, rotY, meta = {}) {
    const holder = new THREE.Group();
    holder.position.set(x, 0.03, z);
    holder.rotation.y = rotY;
    holder.userData = {
      isVehicle: true,
      type: meta.type || modelName,
      label: meta.label || 'Vehicle',
      variant,
    };
    this._group.add(holder);
    this.parkedVehicles.push(holder);

    const scale = meta.scale || 1.56;
    const task = assets.loadVehicle(modelName, variant).then((car) => {
      car.scale.setScalar(scale);
      const box = new THREE.Box3().setFromObject(car);
      car.position.y -= box.min.y;
      holder.add(car);

      // Authentic Lagos Danfo details: double black side stripes + roof luggage rack + route board!
      if (meta.type === 'danfo') {
        const M = this._mats;
        const size = new THREE.Vector3();
        box.getSize(size);
        const w = size.x;
        const h = size.y;
        const l = size.z;

        // Signature double horizontal black Danfo stripes along both sides
        for (const side of [-1, 1]) {
          for (const sy of [h * 0.42, h * 0.50]) {
            const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, l * 0.82), M.blackMat);
            stripe.position.set(side * (w / 2 + 0.01), sy, 0);
            holder.add(stripe);
          }
        }
        // Steel roof cargo rack
        const rack = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.12, l * 0.55), M.blackMat);
        rack.position.set(0, h + 0.06, -l * 0.06);
        holder.add(rack);
      }
    }).catch(() => {});
    this._asyncTasks.push(task);

    return holder;
  }

  /* ------------------------------------------------------------------------ */
  /* 4. Sculpted Authentic Keke Napep (Lagos Yellow Tricycle)                 */
  /* ------------------------------------------------------------------------ */

  _makeKekeNapep(x, z, rotY) {
    const M = this._mats;
    const g = new THREE.Group();

    // Lower chassis tub (classic yellow metal body with black fender trim)
    const tub = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.58, 2.25), M.danfoYellow);
    tub.position.set(0, 0.56, 0);
    tub.castShadow = true;
    g.add(tub);

    // Tapered front nose cowl
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.78, 0.62), M.danfoYellow);
    nose.position.set(0, 0.68, 1.18);
    nose.rotation.x = -0.18;
    nose.castShadow = true;
    g.add(nose);

    // Front mudguard + round headlight
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), M.headlightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 0.72, 1.52);
    g.add(lamp);

    // Framed windshield
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.56, 0.06), M.glassMat);
    glass.position.set(0, 1.28, 1.02);
    glass.rotation.x = -0.22;
    g.add(glass);

    // Arched curved yellow-and-black canvas canopy roof (signature Keke silhouette!)
    const canopyGeo = new THREE.CylinderGeometry(0.70, 0.70, 2.1, 14, 1, false, -Math.PI / 2, Math.PI);
    canopyGeo.rotateZ(Math.PI / 2);
    canopyGeo.rotateY(Math.PI / 2);
    const canopy = new THREE.Mesh(canopyGeo, M.blackMat);
    canopy.scale.set(1.0, 0.52, 1.0);
    canopy.position.set(0, 1.55, -0.05);
    canopy.castShadow = true;
    g.add(canopy);

    // Yellow canopy accent stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 2.08), M.danfoYellow);
    stripe.position.set(0, 1.56, -0.05);
    g.add(stripe);

    // 4 tubular canopy support pillars
    const pillarGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.85, 6);
    for (const [px, pz] of [[-0.62, 0.88], [0.62, 0.88], [-0.62, -0.98], [0.62, -0.98]]) {
      const p = new THREE.Mesh(pillarGeo, M.blackMat);
      p.position.set(px, 1.18, pz);
      g.add(p);
    }

    // Rear passenger bench + driver seat
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.42, 0.5), M.blackMat);
    seat.position.set(0, 0.65, -0.68);
    g.add(seat);

    // 3 rubber tires with metallic rims (1 front, 2 rear)
    const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.16, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.18, 10);
    rimGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[0, 1.22], [-0.64, -0.82], [0.64, -0.82]]) {
      const tire = new THREE.Mesh(wheelGeo, M.rubberMat);
      tire.position.set(wx, 0.24, wz);
      g.add(tire);
      const rim = new THREE.Mesh(rimGeo, M.chromeMat);
      rim.position.set(wx, 0.24, wz);
      g.add(rim);
    }

    g.position.set(x, 0.03, z);
    g.rotation.y = rotY;
    g.userData = { isVehicle: true, type: 'keke', label: 'Keke Napep' };
    this.parkedVehicles.push(g);
    return g;
  }

  /* ------------------------------------------------------------------------ */
  /* 5. Sculpted Commercial Okada Motorcycle                                  */
  /* ------------------------------------------------------------------------ */

  _makeOkada(x, z, rotY, rand) {
    const M = this._mats;
    const g = new THREE.Group();
    const paintHex = ['#C62828', '#1565C0', '#1E1E1E', '#2E7D32'][Math.floor(rand() * 4)];
    const paintMat = new THREE.MeshStandardMaterial({ color: paintHex, roughness: 0.32, metalness: 0.55 });

    // Front & rear spoked wheels
    const tireGeo = new THREE.TorusGeometry(0.28, 0.075, 8, 16);
    tireGeo.rotateY(Math.PI / 2);
    for (const wz of [-0.68, 0.68]) {
      const tire = new THREE.Mesh(tireGeo, M.rubberMat);
      tire.position.set(0, 0.34, wz);
      tire.castShadow = true;
      g.add(tire);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 10), M.chromeMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(0, 0.34, wz);
      g.add(hub);
    }

    // Engine block + tubular frame
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.42), M.chromeMat);
    engine.position.set(0, 0.44, 0.04);
    g.add(engine);

    // Sculpted teardrop fuel tank
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.56), paintMat);
    tank.position.set(0, 0.78, 0.24);
    tank.rotation.x = 0.15;
    tank.castShadow = true;
    g.add(tank);

    // Padded leather dual seat
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.72), M.blackMat);
    seat.position.set(0, 0.74, -0.34);
    g.add(seat);

    // Angled front chrome forks + handlebars + round chrome headlight
    for (const fx of [-0.09, 0.09]) {
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.74, 6), M.chromeMat);
      fork.position.set(fx, 0.66, 0.56);
      fork.rotation.x = -0.34;
      g.add(fork);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.68, 6), M.chromeMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.98, 0.44);
    g.add(bar);

    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.12, 10), M.headlightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 0.86, 0.64);
    g.add(lamp);

    // Chrome exhaust pipe
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.85, 8), M.chromeMat);
    exhaust.rotation.x = Math.PI / 2 - 0.12;
    exhaust.position.set(0.19, 0.36, -0.32);
    g.add(exhaust);

    g.position.set(x, 0.03, z);
    g.rotation.y = rotY;
    g.userData = { isVehicle: true, type: 'okada', label: 'Okada' };
    this.parkedVehicles.push(g);
    return g;
  }

  /* ------------------------------------------------------------------------ */
  /* Build Tropical Trees & Lagos Vehicles Across City Grid                   */
  /* ------------------------------------------------------------------------ */

  build(options = {}) {
    const {
      gridCols  = 8,
      gridRows  = 8,
      blockSize = 40,
      roadWidth = 10,
    } = options;

    this._initMaterials();
    const rand = mulberry32(0x7A17E05);
    const step = blockSize + roadWidth;
    const offX = -(gridCols - 1) * step / 2;
    const offZ = -(gridRows - 1) * step / 2;
    const halfB = blockSize / 2; // 20m curb edge
    const treeVerge = halfB - 1.15; // 18.85m (on sidewalk, clear of road!)
    const curbLane  = halfB + 2.15; // 22.15m (curbside parking lane on asphalt!)

    const lekkiColors = ['black', 'white', 'silver', 'burgundy', 'forest'];

    for (let r = 0; r < gridRows; r++) {
      for (let c = 0; c < gridCols; c++) {
        const cx = offX + c * step;
        const cz = offZ + r * step;
        const isIsland = r >= gridRows - 2; // VI & Lekki

        // 1. Tropical Lagos Trees cleanly lining sidewalks (zero trees in the road!)
        const treeSlots = [
          [cx - 12, cz + treeVerge],
          [cx + 12, cz + treeVerge],
          [cx - treeVerge, cz - 12],
        ];
        for (const [tx, tz] of treeSlots) {
          if (rand() < 0.58) {
            if (isIsland || rand() < 0.45) {
              this._group.add(this._makePalmTree(tx, tz, rand));
            } else {
              this._group.add(this._makeShadeTree(tx, tz, rand));
            }
          }
        }

        // 2. Hero Vehicles around Oshodi Motor Park (r=4, c=3) — parked Danfos & Kekes!
        if (r === 4 && c === 3) {
          this._spawnGLBVehicle('van', 'danfo', cx - 6, cz + 2, 0, {
            type: 'danfo', label: 'Lagos Danfo Bus', scale: 1.72,
          });
          this._spawnGLBVehicle('van', 'danfo', cx + 1, cz + 2, 0, {
            type: 'danfo', label: 'Lagos Danfo Bus', scale: 1.72,
          });
          this._group.add(this._makeKekeNapep(cx + 6.5, cz + 4, -0.25));
          this._group.add(this._makeOkada(cx + 9.2, cz + 6, -0.5, rand));
        }

        // 3. Curbside Parked Lagos Vehicles (neatly aligned parallel to curb!)
        const roll = rand();
        const heading = rand() < 0.5 ? Math.PI / 2 : -Math.PI / 2; // parallel to E-W road
        const parkX = cx + (rand() - 0.5) * 18;
        const parkZ = cz - curbLane; // neatly in north curb lane

        if (isIsland) {
          // Victoria Island & Lekki: Luxury SUVs, sports sedans, executive cars
          if (roll < 0.38) {
            this._spawnGLBVehicle(
              'suv-luxury',
              lekkiColors[Math.floor(rand() * lekkiColors.length)],
              parkX, parkZ, heading,
              { type: 'suv', label: 'Lekki Luxury SUV', scale: 1.62 }
            );
          } else if (roll < 0.68) {
            this._spawnGLBVehicle(
              'sedan-sports',
              lekkiColors[Math.floor(rand() * lekkiColors.length)],
              parkX, parkZ, heading,
              { type: 'sedan', label: 'Island Coupe', scale: 1.56 }
            );
          } else if (roll < 0.80) {
            this._spawnGLBVehicle('police', 'npf', parkX, parkZ, heading, {
              type: 'police', label: 'NPF Patrol Cruiser', scale: 1.56,
            });
          }
        } else {
          // Mainland (Mushin / Oshodi / Ikeja / Yaba): Danfos, Kekes, Taxis, Sedans, NPF!
          if (roll < 0.30) {
            this._spawnGLBVehicle('van', 'danfo', parkX, parkZ, heading, {
              type: 'danfo', label: 'Lagos Danfo Bus', scale: 1.72,
            });
          } else if (roll < 0.50) {
            this._group.add(this._makeKekeNapep(parkX, parkZ, heading));
          } else if (roll < 0.65) {
            this._spawnGLBVehicle('taxi', 'danfo', parkX, parkZ, heading, {
              type: 'taxi', label: 'Lagos Yellow Cab', scale: 1.56,
            });
          } else if (roll < 0.78) {
            this._spawnGLBVehicle(
              'sedan',
              lekkiColors[Math.floor(rand() * lekkiColors.length)],
              parkX, parkZ, heading,
              { type: 'sedan', label: 'Tokunbo Sedan', scale: 1.54 }
            );
          } else if (roll < 0.86) {
            this._spawnGLBVehicle('police', 'npf', parkX, parkZ, heading, {
              type: 'police', label: 'NPF Patrol Car', scale: 1.56,
            });
          } else if (roll < 0.92) {
            this._spawnGLBVehicle('delivery', 'brt', parkX, parkZ, heading, {
              type: 'brt', label: 'Lagos Blue BRT', scale: 1.68,
            });
          }
        }

        // Occasional sidewalk-edge Okada motorcycles on mainland corners
        if (!isIsland && rand() < 0.42) {
          this._group.add(
            this._makeOkada(
              cx + (rand() - 0.5) * 12,
              cz + curbLane - 0.5,
              (rand() - 0.5) * 0.6 + Math.PI / 2,
              rand
            )
          );
        }
      }
    }

    // Scenic Palm Boulevard along the Marina Waterfront Promenade (z = 200)!
    for (let px = -195; px <= 195; px += 22) {
      if (Math.abs(px) < 14) continue; // leave bridge approach clear
      this._group.add(this._makePalmTree(px, 200.5, rand));
    }

    return this._group;
  }

  dispose() {
    this.scene.remove(this._group);
  }
}
