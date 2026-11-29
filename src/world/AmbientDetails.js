import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import assets from '../core/AssetManager.js';
import { mulberry32 } from '../core/Renderer.js';
import { getRegionForCell, LAGOS_MAP_CONFIG } from './LagosRegions.js';

/**
 * AmbientDetails.js (4-Region 1,300m Lagos Vegetation & Authentic Fleet)
 * ---------------------------------------------------------------------------
 * Real-world tropical Lagos vegetation & region-authentic parked vehicles:
 *   - ALL sculpted Coconut Palm Trees rendered in just 2 InstancedMesh calls
 *   - ALL multi-branched Mango / Shade Trees rendered in just 2 InstancedMesh calls
 *   - Curated region-authentic Kenney CC0 GLB vehicles + batched Keke Napep
 *     & Okada motorcycles:
 *       • RURAL (Epe/Ibeju):        Dense wild palms & mango groves, Okadas & battered Danfo
 *       • GHETTO (Ajegunle/Mushin): Sparse palms, Danfos, Keke Napeps, Okadas, Yellow Cabs
 *                                   + full Oshodi Motor Park bay (r=4, c=7)
 *       • FIRST CLASS (Lekki/VI):   Avenue palms, Lekki SUVs, Sedans, Blue BRT, NPF cruisers
 *       • CELEBRITIES (Banana Isl): Grand manicured Royal Palm rows, executive SUVs & sports coupes
 */
export default class AmbientDetails {
  constructor(scene) {
    this.scene  = scene;
    this._group = new THREE.Group();
    this._group.name = 'ambient';
    scene.add(this._group);

    this.parkedVehicles = [];
    this._mats = null;
  }

  _initMaterials() {
    if (this._mats) return this._mats;

    const barkMat = assets.createPBRMaterial('wood', {
      color: '#6e533c', repeatX: 1, repeatY: 3, roughness: 0.94, normalScale: 0.85, cacheKey: 'lagos_tree_bark',
    });
    const palmTrunkMat = assets.createPBRMaterial('wood', {
      color: '#846b51', repeatX: 1, repeatY: 5, roughness: 0.9, normalScale: 0.85, cacheKey: 'lagos_palm_trunk',
    });
    const frondMat = new THREE.MeshStandardMaterial({
      color: '#2e6b2a', roughness: 0.72, metalness: 0.02, side: THREE.DoubleSide,
    });
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#2b6626', roughness: 0.84 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: '#191b1e', roughness: 0.9 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#ced5dc', roughness: 0.22, metalness: 0.88 });
    const glassMat  = new THREE.MeshStandardMaterial({ color: '#9ec5d8', roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.55 });
    const blackMat  = new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.65 });
    const danfoYellow = new THREE.MeshStandardMaterial({ color: '#F5B800', roughness: 0.42, metalness: 0.25 });
    const okadaPaintMats = ['#C62828', '#1565C0', '#1E1E1E', '#2E7D32'].map((c) =>
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.5 })
    );

    const headlightMat = new THREE.MeshStandardMaterial({
      color: '#fffce8', emissive: '#ffe9a6', emissiveIntensity: 0, roughness: 0.2,
    });
    assets.registerNepaMaterial(headlightMat, { maxIntensity: 1.6, generatorBacked: true });

    this._mats = {
      barkMat, palmTrunkMat, frondMat, canopyMat,
      rubberMat, chromeMat, glassMat, blackMat,
      danfoYellow, okadaPaintMats, headlightMat,
    };
    return this._mats;
  }

  _buildInstancedPalms(transforms) {
    if (transforms.length === 0) return;
    const M = this._mats;
    const height = 8.4;

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.22, height * 0.35, 0.12),
      new THREE.Vector3(0.55, height * 0.72, 0.26),
      new THREE.Vector3(0.75, height, 0.35),
    ]);
    const trunkGeo = new THREE.TubeGeometry(curve, 10, 0.21, 7, false);
    const pos = trunkGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = Math.max(0, Math.min(1, pos.getY(i) / height));
      const center = curve.getPoint(t);
      const scale = 1.24 - t * 0.60;
      pos.setX(i, center.x + (pos.getX(i) - center.x) * scale);
      pos.setZ(i, center.z + (pos.getZ(i) - center.z) * scale);
    }
    trunkGeo.computeVertexNormals();

    const baseFrond = new THREE.PlaneGeometry(0.84, 3.0, 2, 5);
    const fPos = baseFrond.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const fy = fPos.getY(i) + 1.5;
      const t = fy / 3.0;
      const fx = fPos.getX(i);
      fPos.setX(i, fx * Math.sin(t * Math.PI * 0.92));
      fPos.setY(i, fy);
      fPos.setZ(i, -Math.pow(t, 1.8) * 1.15 - Math.abs(fx) * 0.24);
    }
    baseFrond.computeVertexNormals();

    const frondParts = [];
    const crownOffset = new THREE.Matrix4().makeTranslation(0.75, height - 0.05, 0.35);
    for (let f = 0; f < 10; f++) {
      const angle = (f / 10) * Math.PI * 2;
      const tier = f % 2 === 0 ? 0.56 : 0.96;
      const e = new THREE.Euler(tier, angle, 0, 'YXZ');
      const m = new THREE.Matrix4().makeRotationFromEuler(e);
      m.premultiply(crownOffset);
      const g = baseFrond.toNonIndexed();
      g.applyMatrix4(m);
      frondParts.push(g);
    }
    baseFrond.dispose();
    const mergedFronds = mergeGeometries(frondParts, false);
    for (const g of frondParts) g.dispose();

    const trunkInst = new THREE.InstancedMesh(trunkGeo, M.palmTrunkMat, transforms.length);
    const frondInst = new THREE.InstancedMesh(mergedFronds, M.frondMat, transforms.length);
    trunkInst.receiveShadow = true;

    const mat4 = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < transforms.length; i++) {
      const t = transforms[i];
      quat.setFromAxisAngle(up, t.rotY);
      mat4.compose(new THREE.Vector3(t.x, t.y ?? 0.09, t.z), quat, new THREE.Vector3(t.scale, t.scale, t.scale));
      trunkInst.setMatrixAt(i, mat4);
      frondInst.setMatrixAt(i, mat4);
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    frondInst.instanceMatrix.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    frondInst.computeBoundingSphere();
    this._group.add(trunkInst, frondInst);
  }

  _buildInstancedShadeTrees(transforms) {
    if (transforms.length === 0) return;
    const M = this._mats;
    const trunkH = 3.1;

    const woodParts = [];
    const mainTrunk = new THREE.CylinderGeometry(0.20, 0.34, trunkH, 7).toNonIndexed();
    mainTrunk.translate(0, trunkH / 2, 0);
    woodParts.push(mainTrunk);

    const leafParts = [];
    const branches = [
      { ax: 0.45, az: 0.35, len: 1.9, r: 1.45 },
      { ax: -0.42, az: 0.38, len: 1.8, r: 1.38 },
      { ax: 0.32, az: -0.45, len: 1.85, r: 1.42 },
      { ax: -0.35, az: -0.36, len: 1.7, r: 1.32 },
    ];
    for (const b of branches) {
      const limb = new THREE.CylinderGeometry(0.08, 0.16, b.len, 6).toNonIndexed();
      const lm = new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(b.az, 0, -b.ax))
        .setPosition(b.ax * 0.9, trunkH + b.len * 0.36, b.az * 0.9);
      limb.applyMatrix4(lm);
      woodParts.push(limb);

      const puff = new THREE.DodecahedronGeometry(b.r, 1);
      puff.scale(1.15, 0.78, 1.1);
      puff.translate(b.ax * 2.1, trunkH + b.len * 0.72, b.az * 2.1);
      leafParts.push(puff);
    }

    const crownCap = new THREE.DodecahedronGeometry(1.55, 1);
    crownCap.scale(1.25, 0.75, 1.2);
    crownCap.translate(0, trunkH + 2.05, 0);
    leafParts.push(crownCap);

    const mergedWood = mergeGeometries(woodParts, false);
    const mergedLeaves = mergeGeometries(leafParts, false);
    for (const g of woodParts) g.dispose();
    for (const g of leafParts) g.dispose();

    const woodInst = new THREE.InstancedMesh(mergedWood, M.barkMat, transforms.length);
    const leafInst = new THREE.InstancedMesh(mergedLeaves, M.canopyMat, transforms.length);
    woodInst.receiveShadow = true;
    leafInst.receiveShadow = true;

    const mat4 = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < transforms.length; i++) {
      const t = transforms[i];
      quat.setFromAxisAngle(up, t.rotY);
      mat4.compose(new THREE.Vector3(t.x, t.y ?? 0.04, t.z), quat, new THREE.Vector3(t.scale, t.scale, t.scale));
      woodInst.setMatrixAt(i, mat4);
      leafInst.setMatrixAt(i, mat4);
    }
    woodInst.instanceMatrix.needsUpdate = true;
    leafInst.instanceMatrix.needsUpdate = true;
    woodInst.computeBoundingSphere();
    leafInst.computeBoundingSphere();
    this._group.add(woodInst, leafInst);
  }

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
    assets.loadVehicle(modelName, variant).then((car) => {
      car.scale.setScalar(scale);
      const box = new THREE.Box3().setFromObject(car);
      car.position.y -= box.min.y;
      holder.add(car);

      if (meta.type === 'danfo') {
        const M = this._mats;
        const size = new THREE.Vector3();
        box.getSize(size);
        const w = size.x, h = size.y, l = size.z;

        const stripeGroup = new THREE.Group();
        for (const side of [-1, 1]) {
          for (const sy of [h * 0.42, h * 0.50]) {
            const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, l * 0.82), M.blackMat);
            stripe.position.set(side * (w / 2 + 0.01), sy, 0);
            stripeGroup.add(stripe);
          }
        }
        const rack = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.12, l * 0.55), M.blackMat);
        rack.position.set(0, h + 0.06, -l * 0.06);
        stripeGroup.add(rack);
        assets.batchStaticGroup(stripeGroup, { quadrants: false });
        holder.add(stripeGroup);
      }
    }).catch(() => {});

    return holder;
  }

  _makeKekeNapep(x, z, rotY) {
    const M = this._mats;
    const g = new THREE.Group();

    const tub = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.58, 2.25), M.danfoYellow);
    tub.position.set(0, 0.56, 0);
    g.add(tub);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.78, 0.62), M.danfoYellow);
    nose.position.set(0, 0.68, 1.18);
    nose.rotation.x = -0.18;
    g.add(nose);

    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 8), M.headlightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 0.72, 1.52);
    g.add(lamp);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.56, 0.06), M.glassMat);
    glass.position.set(0, 1.28, 1.02);
    glass.rotation.x = -0.22;
    g.add(glass);

    const canopyGeo = new THREE.CylinderGeometry(0.70, 0.70, 2.1, 10, 1, false, -Math.PI / 2, Math.PI);
    canopyGeo.rotateZ(Math.PI / 2);
    canopyGeo.rotateY(Math.PI / 2);
    const canopy = new THREE.Mesh(canopyGeo, M.blackMat);
    canopy.scale.set(1.0, 0.52, 1.0);
    canopy.position.set(0, 1.55, -0.05);
    g.add(canopy);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 2.08), M.danfoYellow);
    stripe.position.set(0, 1.56, -0.05);
    g.add(stripe);

    const pillarGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.85, 5);
    for (const [px, pz] of [[-0.62, 0.88], [0.62, 0.88], [-0.62, -0.98], [0.62, -0.98]]) {
      const p = new THREE.Mesh(pillarGeo, M.blackMat);
      p.position.set(px, 1.18, pz);
      g.add(p);
    }

    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.42, 0.5), M.blackMat);
    seat.position.set(0, 0.65, -0.68);
    g.add(seat);

    const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.16, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[0, 1.22], [-0.64, -0.82], [0.64, -0.82]]) {
      const tire = new THREE.Mesh(wheelGeo, M.rubberMat);
      tire.position.set(wx, 0.24, wz);
      g.add(tire);
    }

    assets.batchStaticGroup(g, { quadrants: false });
    g.position.set(x, 0.03, z);
    g.rotation.y = rotY;
    g.userData = { isVehicle: true, type: 'keke', label: 'Keke Napep' };
    this._group.add(g);
    this.parkedVehicles.push(g);
    return g;
  }

  _makeOkada(x, z, rotY, rand) {
    const M = this._mats;
    const g = new THREE.Group();
    const paintMat = M.okadaPaintMats[Math.floor(rand() * M.okadaPaintMats.length)];

    const tireGeo = new THREE.TorusGeometry(0.28, 0.075, 6, 12);
    tireGeo.rotateY(Math.PI / 2);
    for (const wz of [-0.68, 0.68]) {
      const tire = new THREE.Mesh(tireGeo, M.rubberMat);
      tire.position.set(0, 0.34, wz);
      g.add(tire);
    }

    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.42), M.chromeMat);
    engine.position.set(0, 0.44, 0.04);
    g.add(engine);

    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.56), paintMat);
    tank.position.set(0, 0.78, 0.24);
    tank.rotation.x = 0.15;
    g.add(tank);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.72), M.blackMat);
    seat.position.set(0, 0.74, -0.34);
    g.add(seat);

    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.68, 6), M.chromeMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.98, 0.44);
    g.add(bar);

    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.12, 8), M.headlightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 0.86, 0.64);
    g.add(lamp);

    assets.batchStaticGroup(g, { quadrants: false });
    g.position.set(x, 0.03, z);
    g.rotation.y = rotY;
    g.userData = { isVehicle: true, type: 'okada', label: 'Okada' };
    this._group.add(g);
    this.parkedVehicles.push(g);
    return g;
  }

  build(options = {}) {
    const {
      gridCols  = LAGOS_MAP_CONFIG.gridCols,
      gridRows  = LAGOS_MAP_CONFIG.gridRows,
      blockSize = LAGOS_MAP_CONFIG.blockSize,
      roadWidth = LAGOS_MAP_CONFIG.roadWidth,
      excludeZones = [],
      buildingData = [],
    } = options;

    this._initMaterials();
    const rand = mulberry32(0x7A17E05);
    const step = blockSize + roadWidth;
    const offX = -(gridCols - 1) * step / 2;
    const offZ = -(gridRows - 1) * step / 2;
    const halfB = blockSize / 2;

    const palmTransforms  = [];
    const shadeTransforms = [];

    const isTreeClear = (tx, tz) => {
      // Never overlap any billboard, gantry, Buka, or keep-out zone!
      for (let i = 0; i < excludeZones.length; i++) {
        const z = excludeZones[i];
        if (Math.hypot(tx - z.x, tz - z.z) < (z.r || 8.5)) return false;
      }
      // Never grow through a building wall!
      for (let i = 0; i < buildingData.length; i++) {
        const b = buildingData[i];
        if (Math.abs(tx - b.x) < (b.w || 6) / 2 + 1.6 && Math.abs(tz - b.z) < (b.d || 6) / 2 + 1.6) {
          return false;
        }
      }
      return true;
    };

    // 1. Region-Authentic Tropical Vegetation (4 draw calls total!)
    for (let r = 0; r < gridRows; r++) {
      for (let c = 0; c < gridCols; c++) {
        // Reserve full 52m x 52m Bank Compound plots cleanly!
        if ((r === 2 && c === 4) || (r === 7 && c === 4) || (r === 9 && c === 2)) continue;
        const cx = offX + c * step;
        const cz = offZ + r * step;
        const reg = getRegionForCell(r, c, gridRows, gridCols);

        if (reg.tierId === 'rural') {
          for (let i = 0; i < 3; i++) {
            palmTransforms.push({
              x: cx + (rand() - 0.5) * 44, y: 0, z: cz + (rand() - 0.5) * 44,
              rotY: rand() * Math.PI * 2, scale: 0.8 + rand() * 0.45,
            });
          }
          for (let i = 0; i < 3; i++) {
            shadeTransforms.push({
              x: cx + (rand() - 0.5) * 42, y: 0, z: cz + (rand() - 0.5) * 42,
              rotY: rand() * Math.PI * 2, scale: 0.85 + rand() * 0.55,
            });
          }
        } else if (reg.tierId === 'celebrities') {
          // Sculpted Royal Palm boulevards lining Banana Island estates
          for (const ox of [-18, -6, 6, 18]) {
            palmTransforms.push({
              x: cx + ox, y: 0.09, z: cz + halfB - 1.5,
              rotY: ox * 0.35, scale: 1.02,
            });
          }
          shadeTransforms.push({ x: cx + 15, y: 0.05, z: cz + 14, rotY: rand() * 6, scale: 0.92 });
        } else if (reg.tierId === 'first_class') {
          for (const ox of [-16, 16]) {
            palmTransforms.push({
              x: cx + ox, y: 0.02, z: cz + halfB - 1.5,
              rotY: rand() * Math.PI * 2, scale: 0.92 + rand() * 0.18,
            });
          }
          // Lush tropical Lagos Mango/Almond shade canopy weaving between compounds & avenues!
          for (const [tx, tz] of [[-22.5, -22.5], [22.5, 22.5], [0, 0], [-22.5, 0], [22.5, -22.5]]) {
            if (rand() < 0.72) {
              shadeTransforms.push({
                x: cx + tx + (rand() - 0.5) * 2.5,
                y: 0.02,
                z: cz + tz + (rand() - 0.5) * 2.5,
                rotY: rand() * Math.PI * 2,
                scale: 0.82 + rand() * 0.42,
              });
            }
          }
        } else if (reg.tierId === 'ghetto') {
          if (rand() < 0.55) {
            palmTransforms.push({
              x: cx + halfB - 2.2, y: 0.02, z: cz - halfB + 2.2,
              rotY: rand() * Math.PI * 2, scale: 0.85 + rand() * 0.2,
            });
          }
          // Authentic Mainland compound trees (mango/pawpaw/almond shade trees tucked between houses!)
          for (const [tx, tz] of [[-22.5, 0], [22.5, 0], [0, -22.5]]) {
            if (rand() < 0.55) {
              shadeTransforms.push({
                x: cx + tx, y: 0.02, z: cz + tz,
                rotY: rand() * Math.PI * 2, scale: 0.78 + rand() * 0.35,
              });
            }
          }
        }
      }
    }

    // Marina coastal coconut palms & lush waterfront shade trees along Lagos Lagoon seawall (z = 426)
    for (let x = -400; x <= 400; x += 22) {
      palmTransforms.push({
        x, y: 0.02, z: LAGOS_MAP_CONFIG.shoreZ - 6,
        rotY: rand() * Math.PI * 2, scale: 0.95 + rand() * 0.25,
      });
      if (Math.abs(x) % 44 < 22) {
        shadeTransforms.push({
          x: x + 10, y: 0.02, z: LAGOS_MAP_CONFIG.shoreZ - 9,
          rotY: rand() * Math.PI * 2, scale: 0.95 + rand() * 0.32,
        });
      }
    }

    const cleanPalms = palmTransforms.filter((t) => isTreeClear(t.x, t.z));
    const cleanShade = shadeTransforms.filter((t) => isTreeClear(t.x, t.z));
    this.treePositions = [...cleanPalms, ...cleanShade].map((t) => ({ x: t.x, z: t.z }));

    this._buildInstancedPalms(cleanPalms);
    this._buildInstancedShadeTrees(cleanShade);

    // 2. Hero Vehicles inside Oshodi Motor Park (Ghetto r=4, c=7)
    const parkX = offX + 7 * step;
    const parkZ = offZ + 4 * step;
    this._spawnGLBVehicle('van', 'danfo', parkX - 7.5, parkZ + 5, 0, { type: 'danfo', label: 'Danfo Bus', scale: 1.66 });
    this._spawnGLBVehicle('van', 'danfo', parkX - 1.5, parkZ + 5, 0, { type: 'danfo', label: 'Danfo Bus', scale: 1.66 });
    this._spawnGLBVehicle('delivery', 'brt', parkX + 5.5, parkZ + 4, 0, { type: 'brt', label: 'Lagos BRT', scale: 1.72 });
    this._makeKekeNapep(parkX - 8.5, parkZ - 6, Math.PI / 2);
    this._makeKekeNapep(parkX - 3.5, parkZ - 6, Math.PI / 2);
    this._makeOkada(parkX + 8.0, parkZ - 6, -Math.PI / 4, rand);

    // 3. Curated Region-Authentic Roadside Vehicles across all 4 Regions!
    //    Curbside lane sits cleanly at cz + halfB + 3.0 = cz + 30.0 (on the 14m road!)
    for (let r = 0; r < gridRows; r += 2) {
      for (let c = 0; c < gridCols; c += 2) {
        const cx = offX + c * step;
        const cz = offZ + r * step;
        const reg = getRegionForCell(r, c, gridRows, gridCols);
        const vx = cx + (rand() - 0.5) * 18;
        const vz = cz + halfB + 3.0;
        const rotY = rand() < 0.5 ? Math.PI / 2 : -Math.PI / 2;

        if (reg.tierId === 'rural') {
          if (rand() < 0.72) this._makeOkada(vx, vz, rotY, rand);
          else this._spawnGLBVehicle('van', 'danfo', vx, vz, rotY, { type: 'danfo', label: 'Rural Danfo', scale: 1.65 });
        } else if (reg.tierId === 'ghetto') {
          const p = rand();
          if (p < 0.34)      this._spawnGLBVehicle('van', 'danfo', vx, vz, rotY, { type: 'danfo', label: 'Danfo Bus', scale: 1.66 });
          else if (p < 0.62) this._makeKekeNapep(vx, vz, rotY);
          else if (p < 0.82) this._makeOkada(vx, vz, rotY, rand);
          else               this._spawnGLBVehicle('taxi', 'lagos_taxi', vx, vz, rotY, { type: 'taxi', label: 'Lagos Taxi', scale: 1.56 });
        } else if (reg.tierId === 'first_class') {
          const p = rand();
          if (p < 0.45)      this._spawnGLBVehicle('suv-luxury', 'lekki_suv', vx, vz, rotY, { type: 'suv', label: 'Lekki SUV', scale: 1.62 });
          else if (p < 0.78) this._spawnGLBVehicle('sedan', 'lagos_sedan', vx, vz, rotY, { type: 'sedan', label: 'VI Sedan', scale: 1.56 });
          else if (p < 0.90) this._spawnGLBVehicle('delivery', 'brt', vx, vz, rotY, { type: 'brt', label: 'Lagos BRT', scale: 1.72 });
          else               this._spawnGLBVehicle('police', 'npf', vx, vz, rotY, { type: 'police', label: 'NPF Patrol', scale: 1.58 });
        } else {
          // CELEBRITIES (Banana Island / Ikoyi): Executive luxury SUVs & sports sedans ONLY!
          if (rand() < 0.65) {
            this._spawnGLBVehicle('suv-luxury', 'lekki_suv', vx, vz, rotY, { type: 'suv', label: 'Executive SUV', scale: 1.64 });
          } else {
            this._spawnGLBVehicle('sedan-sports', 'lagos_sedan', vx, vz, rotY, { type: 'sedan', label: 'Luxury Coupe', scale: 1.58 });
          }
        }
      }
    }

    return this._group;
  }

  dispose() {
    this.scene.remove(this._group);
    this.parkedVehicles = [];
  }
}
