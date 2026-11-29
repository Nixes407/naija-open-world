import * as CANNON from 'cannon-es';
import { LAGOS_MAP_CONFIG, LANDMARK_POSITIONS } from './LagosRegions.js';

/**
 * CollisionSystem.js
 * ---------------------------------------------------------------------------
 * Accurate solid CANNON-ES physics colliders for the expanded 1,300m Lagos:
 *   - Every building, mansion, estate wall, borehole, NNPC pump & pylon
 *     from WorldBuilder.buildingData
 *   - Every roadside stall & bus stop shelter from StreetFurniture.colliders
 *   - Every parked vehicle (oriented Danfo, BRT, SUV, Sedan, Taxi, Police,
 *     Keke Napep, Okada) from AmbientDetails.parkedVehicles
 *   - Every landmark (National Theatre full circular plaza + drum, NECOM
 *     House podium + tower, Lekki-Ikoyi Bridge piers, Pedestrian Bridge posts)
 *   - Southern Marina waterfront seawall & outer Lagos map boundaries
 */
export default class CollisionSystem {
  constructor(world) {
    this._world  = world;
    this._bodies = [];
    this._estateGateBodies = [];
    /** Exact solid boxes used for anti-tunneling post-step capsule resolution! */
    this._solidBoxes = [];
    this._estateGateBoxes = [];
  }

  _addBox(cx, cy, cz, hw, hh, hd, rotY = 0, { isGate = false } = {}) {
    const shape = new CANNON.Box(new CANNON.Vec3(hw, hh, hd));
    const body  = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.STATIC,
      material: new CANNON.Material({ friction: 0.25, restitution: 0.0 }),
    });
    body.addShape(shape);
    body.position.set(cx, cy, cz);
    if (rotY) body.quaternion.setFromEuler(0, rotY, 0);
    this._world.addBody(body);
    this._bodies.push(body);
    // Only add ground-level reachable obstacles (bottom <= 2.4m) to player anti-tunneling list
    if (cy - hh <= 2.4) {
      const rec = { cx, cz, hw, hd, cos: Math.cos(-rotY), sin: Math.sin(-rotY), rotY };
      if (isGate) this._estateGateBoxes.push(rec);
      else this._solidBoxes.push(rec);
    }
    return body;
  }

  _addCylinder(cx, cy, cz, radius, height) {
    const shape = new CANNON.Cylinder(radius, radius, height, 14);
    const body  = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.STATIC,
    });
    body.addShape(shape);
    body.position.set(cx, cy, cz);
    this._world.addBody(body);
    this._bodies.push(body);
    return body;
  }

  buildCityColliders(options = {}, buildingData = []) {
    if (Array.isArray(buildingData) && buildingData.length > 0) {
      for (const b of buildingData) {
        this._addBox(b.x, b.h / 2, b.z, b.w / 2, b.h / 2, b.d / 2);
      }
    }

    // Southern Marina seawall boundary so player stays on land above Lagos Lagoon
    const shoreZ = LAGOS_MAP_CONFIG.shoreZ;
    this._addBox(0, 3, shoreZ + 0.5, 700, 6, 2.0);
  }

  /** Solid colliders for every market stall, bus stop & generator from StreetFurniture. */
  buildFurnitureColliders(items = []) {
    for (const item of items) {
      this._addBox(item.x, item.h / 2, item.z, item.w / 2, item.h / 2, item.d / 2, item.rotY || 0);
    }
  }

  /** Removable solid physics gates at Banana Island Security Gatehouses. */
  buildEstateGateBlockers(blockers = []) {
    for (const g of blockers) {
      const body = this._addBox(g.x, g.h / 2, g.z, g.w / 2, g.h / 2, g.d / 2, g.rotY || 0, { isGate: true });
      this._estateGateBodies.push(body);
    }
  }

  /** Removes Banana Island gate physics blockers once security clears the player! */
  unlockBananaIslandGates() {
    if (this._estateGateBodies.length === 0) return;
    for (const b of this._estateGateBodies) {
      this._world.removeBody(b);
      const idx = this._bodies.indexOf(b);
      if (idx !== -1) this._bodies.splice(idx, 1);
    }
    this._estateGateBodies = [];
    this._estateGateBoxes = [];
  }

  /** Oriented solid colliders for every parked Lagos vehicle. */
  buildVehicleColliders(vehicles = []) {
    const dimsByType = {
      danfo:  [1.22, 1.25, 2.38],
      brt:    [1.30, 1.65, 2.72],
      suv:    [1.20, 1.15, 2.30],
      sedan:  [1.12, 1.05, 2.08],
      taxi:   [1.15, 1.15, 2.15],
      police: [1.15, 1.10, 2.22],
      keke:   [0.72, 0.92, 1.22],
      okada:  [0.36, 0.62, 0.88],
    };

    for (const v of vehicles) {
      if (!v || !v.position) continue;
      const type = v.userData?.type || 'sedan';
      const [hw, hh, hd] = dimsByType[type] || dimsByType.sedan;
      const body = this._addBox(v.position.x, hh, v.position.z, hw, hh, hd, v.rotation.y || 0);
      if (v.userData) v.userData.colliderBody = body;
    }
  }

  /** Exact solid colliders for all 4 Lagos Landmarks (none blocking any road!). */
  buildLandmarkColliders(options = {}) {
    const ox = options.cityOffsetX || 0;
    const oz = options.cityOffsetZ || 0;
    const { necomHouse, nationalTheatre, lekkiBridge, pedestrianBridge } = LANDMARK_POSITIONS;

    // 1. NECOM House (full podium + core shaft)
    this._addBox(ox + necomHouse.x, 4,  oz + necomHouse.z, 14.5, 4,  14.5);
    this._addBox(ox + necomHouse.x, 60, oz + necomHouse.z, 9.5,  60, 9.5);

    // 2. National Theatre (full 35m circular stepped granite plaza + inner drum — impossible to walk through!)
    this._addCylinder(ox + nationalTheatre.x, 12, oz + nationalTheatre.z, 34.5, 24);
    // Inscribed solid box reinforcement so capsule never slips between cylinder faces
    this._addBox(ox + nationalTheatre.x, 12, oz + nationalTheatre.z, 26, 12, 26);

    // 3. Lekki-Ikoyi Link Bridge (deck + lagoon piers)
    this._addBox(ox + lekkiBridge.x, 14, oz + lekkiBridge.z, 7.5, 0.8, 110);
    for (const pz of [-90, -45, 45, 90]) {
      this._addBox(ox + lekkiBridge.x, 7, oz + lekkiBridge.z + pz, 5.5, 7, 1.8);
    }

    // 4. Overhead Pedestrian Bridge support columns on sidewalks (x = +-9.2m)
    this._addBox(ox + pedestrianBridge.x - 9.2, 3, oz + pedestrianBridge.z, 0.6, 3, 1.5);
    this._addBox(ox + pedestrianBridge.x + 9.2, 3, oz + pedestrianBridge.z, 0.6, 3, 1.5);
  }

  buildWorldBoundaries(mapRadius = 635) {
    const wallH = 40;
    const wallT = 3;
    const r = mapRadius;
    this._addBox(0,  wallH / 2, -r, r + wallT, wallH / 2, wallT);
    this._addBox(0,  wallH / 2,  r, r + wallT, wallH / 2, wallT);
    this._addBox( r, wallH / 2,  0, wallT, wallH / 2, r + wallT);
    this._addBox(-r, wallH / 2,  0, wallT, wallH / 2, r + wallT);
  }

  /**
   * Anti-tunneling post-step capsule push-out against every registered solid
   * building, compound fence, bank compound, Buka counter, billboard pole &
   * parked vehicle. Guarantees the player NEVER runs through any wall even
   * while sprinting at low mobile FPS!
   */
  resolvePlayerCapsule(playerBody, radius = 0.42) {
    if (!playerBody) return;
    let px = playerBody.position.x;
    let pz = playerBody.position.z;
    let pushed = false;

    const lists = [this._solidBoxes, this._estateGateBoxes];
    for (const list of lists) {
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        const dx = px - b.cx;
        const dz = pz - b.cz;
        const maxR = b.hw + b.hd + radius + 1.0;
        if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) continue;

        // Transform into box-local space (handles oriented vehicles/stalls/gates)
        const lx = b.rotY ? dx * b.cos - dz * b.sin : dx;
        const lz = b.rotY ? dx * b.sin + dz * b.cos : dz;

        const ex = b.hw + radius;
        const ez = b.hd + radius;
        if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
          const penX = ex - Math.abs(lx);
          const penZ = ez - Math.abs(lz);
          let nlx = lx;
          let nlz = lz;
          if (penX < penZ) {
            nlx = lx >= 0 ? ex : -ex;
          } else {
            nlz = lz >= 0 ? ez : -ez;
          }
          // Rotate back to world space
          if (b.rotY) {
            const c = Math.cos(b.rotY);
            const s = Math.sin(b.rotY);
            px = b.cx + nlx * c - nlz * s;
            pz = b.cz + nlx * s + nlz * c;
          } else {
            px = b.cx + nlx;
            pz = b.cz + nlz;
          }
          pushed = true;
        }
      }
    }

    if (pushed) {
      playerBody.position.x = px;
      playerBody.position.z = pz;
    }
  }

  dispose() {
    this._bodies.forEach((b) => this._world.removeBody(b));
    this._bodies = [];
    this._solidBoxes = [];
    this._estateGateBoxes = [];
  }
}
