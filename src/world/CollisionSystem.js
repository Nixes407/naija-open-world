import * as CANNON from 'cannon-es';

export default class CollisionSystem {
  constructor(world) {
    // world = CANNON.World instance
    this._world  = world;
    this._bodies = [];
  }

  // ── Add a static box collider ─────────────
  _addBox(cx, cy, cz, hw, hh, hd) {
    const shape = new CANNON.Box(
      new CANNON.Vec3(hw, hh, hd)
    );
    const body  = new CANNON.Body({
      mass:     0,       // static
      type:     CANNON.Body.STATIC,
      material: new CANNON.Material({
        friction:    0.3,
        restitution: 0.0,
      }),
    });
    body.addShape(shape);
    body.position.set(cx, cy, cz);
    this._world.addBody(body);
    this._bodies.push(body);
    return body;
  }

  // ── Add a static cylinder collider ───────
  _addCylinder(cx, cy, cz, radius, height) {
    const shape = new CANNON.Cylinder(
      radius, radius, height, 8
    );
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

  // ── Generate colliders for city blocks ───
  /**
   * @param {object} options                      same CITY_CONFIG the world was built with
   * @param {Array<{x,z,w,d,h}>} [buildingData]   real footprints from
   *   WorldBuilder.buildingData. When present, one collider is created per
   *   actual building; otherwise the legacy per-block approximation is used.
   */
  buildCityColliders(options = {}, buildingData = null) {
    const {
      gridCols  = 8,
      gridRows  = 8,
      blockSize = 40,
      roadWidth = 10,
    } = options;

    const step = blockSize + roadWidth;
    const offX = -(gridCols - 1) * step / 2;
    const offZ = -(gridRows - 1) * step / 2;

    // ── Building colliders ──
    // Preferred path: WorldBuilder tells us exactly where it put every
    // building (and how big each one is), so collide with the real thing.
    const hasRealData =
      Array.isArray(buildingData) && buildingData.length > 0;

    if (hasRealData) {
      for (const b of buildingData) {
        this._addBox(
          b.x, b.h / 2, b.z,       // centre (walls grow up from y = 0)
          b.w / 2, b.h / 2, b.d / 2 // half-extents
        );
      }
    }

    for (let r = 0; r < gridRows; r++) {
      for (let c = 0; c < gridCols; c++) {
        const cx = offX + c * step;
        const cz = offZ + r * step;

        // Fallback (no buildingData): approximate the same grid WorldBuilder
        // uses - one oversized block collider per building slot. Only used
        // when the caller has no real footprint list.
        if (!hasRealData) {
          const cols   = Math.max(
            1, Math.floor((blockSize - 6) / 14)
          );
          const rows   = Math.max(
            1, Math.floor((blockSize - 6) / 14)
          );
          const usable = blockSize - 6;
          const cellW  = usable / cols;
          const cellD  = usable / rows;

          for (let br = 0; br < rows; br++) {
            for (let bc = 0; bc < cols; bc++) {
              const bx = cx - usable / 2 +
                         cellW * (bc + 0.5);
              const bz = cz - usable / 2 +
                         cellD * (br + 0.5);
              const bw = cellW * 0.75;
              const bd = cellD * 0.75;
              // Height: use a tall collider 
              // (40m covers all building heights)
              this._addBox(
                bx, 20, bz,  // cx, cy, cz
                bw / 2, 20, bd / 2 // half-extents
              );
            }
          }
        }

        // Note: Do NOT enclose entire city blocks with solid 4-side perimeter
        // walls — individual building footprints (registered above) already
        // collide accurately while keeping sidewalks & courtyards walkable!

        // Accurate sidewalk Bus Stop shelter colliders (matches StreetFurniture)
        const verge = blockSize / 2 - 0.85;
        if ((r + c) % 3 === 0 && !(r === 2 && c === 4) && !(r === 4 && c === 3)) {
          this._addBox(cx, 1.4, cz - verge + 0.7, 2.2, 1.4, 0.9);
        }

        // NNPC Mega Filling Station fuel pump islands (r=2, c=4)
        if (r === 2 && c === 4) {
          this._addBox(cx - 5.2, 1.2, cz + 4.5, 0.85, 1.2, 3.1);
          this._addBox(cx + 5.2, 1.2, cz + 4.5, 0.85, 1.2, 3.1);
          this._addBox(cx - 13.5, 2.5, cz + 12.5, 0.95, 2.5, 0.35);
        }
      }
    }

    // Southern Marina seawall boundary so player stays on land above Lagos Lagoon
    this._addBox(0, 2, 206, 360, 6, 1.8);
  }

  // ── Oriented solid colliders for every parked Lagos vehicle ──
  buildVehicleColliders(vehicles = []) {
    // Half-extents (width/2, height/2, length/2) in each vehicle's local frame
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
      const body = this._addBox(v.position.x, hh, v.position.z, hw, hh, hd);
      body.quaternion.setFromEuler(0, v.rotation.y || 0, 0);
      if (v.userData) v.userData.colliderBody = body;
    }
  }

  // ── Landmark colliders ────────────────────
  buildLandmarkColliders(options = {}) {
    const {
      cityOffsetX = 0,
      cityOffsetZ = 0,
    } = options;

    // NECOM House — east of city
    this._addBox(
      cityOffsetX + 220, 60,
      cityOffsetZ + 0,
      9, 60, 9
    );
    this._addBox(
      cityOffsetX + 220, 4,
      cityOffsetZ + 0,
      14, 4, 14
    );

    // National Theatre — west of city
    this._addCylinder(
      cityOffsetX - 220, 3,
      cityOffsetZ + 0,
      30, 6
    );
    this._addCylinder(
      cityOffsetX - 220, 16,
      cityOffsetZ + 0,
      18, 20
    );

    // Lekki Bridge — south of city
    this._addBox(
      cityOffsetX + 0, 14,
      cityOffsetZ + 220,
      7, 0.6, 100
    );
  }

  // ── World boundary walls ──────────────────
  // Invisible walls at map edges so player
  // cannot fall off the world
  buildWorldBoundaries(mapRadius = 250) {
    const wallH = 50;
    const wallT = 2;
    const r     = mapRadius;
    // North wall
    this._addBox(0, wallH / 2, -r,
      r + wallT, wallH / 2, wallT);
    // South wall
    this._addBox(0, wallH / 2, r,
      r + wallT, wallH / 2, wallT);
    // East wall
    this._addBox(r, wallH / 2, 0,
      wallT, wallH / 2, r + wallT);
    // West wall
    this._addBox(-r, wallH / 2, 0,
      wallT, wallH / 2, r + wallT);
  }

  // ── Remove all colliders ──────────────────
  dispose() {
    this._bodies.forEach(b =>
      this._world.removeBody(b)
    );
    this._bodies = [];
  }
}
