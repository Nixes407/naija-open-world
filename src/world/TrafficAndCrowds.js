import * as THREE from 'three';
import assets from '../core/AssetManager.js';
import { mulberry32 } from '../core/Renderer.js';
import { getRegionAt } from './LagosRegions.js';
import { buildLagosOkada } from './OkadaBuilder.js';

/**
 * TrafficAndCrowds.js
 * ---------------------------------------------------------------------------
 * Authentic Lagos living city — ZERO box-object NPCs and ZERO rectangle cars!
 *
 *   1. LIVE LAGOS TRAFFIC & "GO-SLOW" HOLD-UPS (Real 3D Vehicle Models):
 *      - Uses real Kenney 3D Car Kit GLBs (Danfo yellow van, Blue BRT bus,
 *        Yellow Taxi, Lekki SUV, Silver Sedan) + sculpted 3D Bajaj Okadas!
 *      - Head-to-tail bumper-to-bumper Go-Slow waves in Oshodi, Balogun,
 *        Mile 12, and the Central Spine with glowing red brake lights.
 *
 *   2. REAL RIGGED 3D HUMAN NPCS (Quaternius Male & Female Skeletal Rigs):
 *      - Dynamic GTA-style streaming pool of 14 genuine rigged skeletal 3D
 *        humans (7 Male character.glb + 7 Female character_female.glb)
 *        playing real Walk / Idle skeletal animations from animations.glb!
 *      - Automatically streams to the nearest bustling Lagos Market, Go-Slow
 *        corridor, or LASTMA junction around the player so every pedestrian
 *        you meet up close is a REAL animated 3D human character!
 */

const TRAFFIC_LANES = [
  // 1. Oshodi / Mushin Expressway (Notorious Lagos Go-Slow Hold-Up!)
  { id: 'oshodi_ns_1', axis: 'z', fixedCoord: 132.8, dir:  1, min: -380, max:  -12, count: 7, jamCenter: -145, jamStrength: 1.0,  types: ['danfo', 'okada', 'danfo', 'taxi', 'brt', 'okada', 'sedan'] },
  { id: 'oshodi_ns_2', axis: 'z', fixedCoord: 139.2, dir: -1, min: -380, max:  -12, count: 5, jamCenter: -130, jamStrength: 0.85, types: ['danfo', 'okada', 'taxi', 'sedan', 'danfo'] },
  // 2. Central Lagos Cross-City Spine Expressway (Mainland <-> Island bridge!)
  { id: 'spine_ew_1',  axis: 'x', fixedCoord:  -3.2, dir:  1, min: -390, max:  380, count: 6, jamCenter:   30, jamStrength: 0.82, types: ['danfo', 'brt', 'sedan', 'suv', 'taxi', 'danfo'] },
  { id: 'spine_ew_2',  axis: 'x', fixedCoord:   3.2, dir: -1, min: -390, max:  380, count: 5, jamCenter:  -95, jamStrength: 0.72, types: ['danfo', 'sedan', 'suv', 'brt', 'taxi'] },
  // 3. Lagos Island / Balogun Market Corridor (Bumper-to-bumper Island Go-Slow!)
  { id: 'balogun_ew',  axis: 'x', fixedCoord:  64.8, dir:  1, min: -380, max:  -12, count: 5, jamCenter: -245, jamStrength: 0.92, types: ['danfo', 'taxi', 'sedan', 'suv', 'danfo'] },
  // 4. Mile 12 / Ikorodu Road Foodstuff Corridor
  { id: 'mile12_ns',   axis: 'z', fixedCoord: 268.8, dir:  1, min: -380, max:  -12, count: 4, jamCenter: -175, jamStrength: 0.78, types: ['brt', 'danfo', 'okada', 'danfo'] },
  // 5. Victoria Island / Lekki Admiralty Way (Smooth executive traffic — NO Okadas!)
  { id: 'vi_lekki_ew', axis: 'x', fixedCoord: 207.2, dir: -1, min: -380, max:  -14, count: 4, jamCenter: -210, jamStrength: 0.35, types: ['suv', 'sedan', 'suv', 'brt'] },
];

const VEHICLE_GLB_SPEC = {
  danfo: { model: 'van',        variant: 'danfo',  scale: 1.66, length: 4.9, rearZ: -2.35, brakeY: 0.78, brakeW: 1.55 },
  brt:   { model: 'delivery',   variant: 'brt',    scale: 1.95, length: 6.4, rearZ: -3.05, brakeY: 0.88, brakeW: 1.85 },
  taxi:  { model: 'taxi',       variant: null,     scale: 1.58, length: 4.3, rearZ: -2.05, brakeY: 0.65, brakeW: 1.45 },
  sedan: { model: 'sedan',      variant: 'silver', scale: 1.58, length: 4.3, rearZ: -2.05, brakeY: 0.65, brakeW: 1.45 },
  suv:   { model: 'suv-luxury', variant: 'black',  scale: 1.64, length: 4.7, rearZ: -2.25, brakeY: 0.74, brakeW: 1.62 },
};

const MARKET_ZONES = [
  { name: 'Balogun & Idumota Market', cx: -272, cz:  102, radius: 44, count: 16, kind: 'market',
    lines: [
      '🗣️ Balogun Trader: "Customer! Original Hollandis Ankara & Swiss Lace dey here!"',
      '🗣️ Idumota Hustler: "Fine shoes, bags, wholesale price — come check am!"',
      '🚦 Balogun Hold-Up: Bumper-to-bumper Island shoppers & Danfo buses!',
    ] },
  { name: 'Oshodi Market & Motor Park', cx:  136, cz: -136, radius: 48, count: 16, kind: 'goslow',
    lines: [
      '🚌 Danfo Conductor: "Oshodi! Ikeja! Yaba! CMS! Enter with your change o!"',
      '🥨 Traffic Hawker: "Gala! Cold Pure Water! La Casera! Groundnut!"',
      '🚨 Oshodi Go-Slow Hold-Up: Danfos & Okadas crawling bumper-to-bumper!',
    ] },
  { name: 'Computer Village (Ikeja)', cx:  -68, cz: -272, radius: 40, count: 12, kind: 'tech',
    lines: [
      '📱 Computer Village: "Boss, clean UK-used iPhone & MacBook, screen repair sharp-sharp!"',
      '🗣️ Otigba St Dealer: "Oga bring your phone make we swap am — best rate in Ikeja!"',
    ] },
  { name: 'Mile 12 Foodstuff Market', cx:  272, cz: -170, radius: 40, count: 12, kind: 'market',
    lines: [
      '🍅 Mile 12 Market: "Fresh Jos tomatoes, pepper, big tubers of yam — wholesale basket!"',
      '🛒 Pushcart Loader: "Ago! Give way o! Carry load pass!"',
    ] },
  { name: 'Alaba International Market', cx: -272, cz:  -68, radius: 36, count: 8, kind: 'market',
    lines: [
      '📺 Alaba Int’l: "Original 4K TV, Soundbar & Inverter Generator — direct container price!"',
    ] },
  { name: 'Tejuosho Market (Yaba)', cx:  -68, cz:  -68, radius: 34, count: 8, kind: 'market',
    lines: [
      '🛍️ Tejuosho Yaba: "Welcome to Modern Market — fashion, fabrics & Yaba tech vibes!"',
    ] },
  { name: 'Victoria Island / Lekki', cx: -204, cz:  204, radius: 46, count: 8, kind: 'corporate',
    lines: [
      '👮 LASTMA Officer: "Keep moving! No double parking on Adeola Odeku!"',
    ] },
  { name: 'Lekki Phase 1 Hub', cx: -68, cz: 136, radius: 42, count: 8, kind: 'corporate',
    lines: [
      '🌴 Lekki Phase 1: "Smooth vibes on Admiralty Way — watch out for VIP SUVs!"',
    ] },
];

const NPC_OUTFIT_COLORS = [
  '#F5B800', '#008751', '#C62828', '#1565C0', '#6A1B9A',
  '#EF6C00', '#00838F', '#AD1457', '#263238', '#2E7D32',
];
const IS_MOBILE = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
const SKIN_TONES = ['#3b2214', '#4f2d18', '#6b3e22', '#834f2c', '#9c643b'];
const RIGGED_NPC_POOL_SIZE = IS_MOBILE ? 8 : 14; // Mobile-tuned genuine animated Quaternius 3D humans!

export default class TrafficAndCrowds {
  constructor(scene) {
    this.scene = scene;
    this._group = new THREE.Group();
    this._group.name = 'lagos_traffic_and_crowds';
    scene.add(this._group);

    this._vehicles = [];
    this._lanes = [];
    this._pedAnchors = [];
    this._npcPool = [];
    this._npcReady = false;
    this._poolSyncTimer = 0;
    this._obstacles = [];
    this._elapsed = 0;
    this._chatterEl = null;
    this._chatterTimer = 0;
    this._lastChatterIdx = -1;

    // Graphics-profile driven LOD & crowd budgets (preserves all Lagos lanes & markets!)
    this._vehicleCullDist = IS_MOBILE ? 175 : 290;
    this._npcCullDist = IS_MOBILE ? 95 : 160;
    this._maxVisibleNpcs = RIGGED_NPC_POOL_SIZE;
    this._npcAnimIntervalSec = 0;
    this._npcAnimAccum = 0;
    this._visibleVehicles = 0;
    this._visibleNpcs = 0;

    this._buildChatterPill();
  }

  /** Connects real Lagos traffic & rigged pedestrian budgets to active graphics profile. */
  setGraphicsProfile(profile) {
    if (!profile) return;
    if (typeof profile.vehicleCullDistance === 'number') {
      this._vehicleCullDist = Math.max(70, profile.vehicleCullDistance);
    }
    if (typeof profile.npcCullDistance === 'number') {
      this._npcCullDist = Math.max(40, profile.npcCullDistance);
    }
    if (typeof profile.maxVisibleNPCs === 'number') {
      this._maxVisibleNpcs = Math.max(4, Math.min(RIGGED_NPC_POOL_SIZE, profile.maxVisibleNPCs));
    }
    if (typeof profile.npcAnimIntervalSec === 'number') {
      this._npcAnimIntervalSec = Math.max(0, profile.npcAnimIntervalSec);
    }
  }

  getGraphicsStats() {
    return {
      vehicleCullDistance: this._vehicleCullDist,
      npcCullDistance: this._npcCullDist,
      maxVisibleNPCs: this._maxVisibleNpcs,
      npcAnimIntervalSec: this._npcAnimIntervalSec,
      visibleVehicles: this._visibleVehicles,
      visibleNPCs: this._visibleNpcs,
      totalVehicles: this._vehicles.length,
      totalNpcPool: this._npcPool.length,
    };
  }

  _buildChatterPill() {
    // Removed floating street chatter banner for an unobstructed GTA screen.
    this._chatterEl = null;
  }

  _makeTrafficVehicle(type, idx) {
    const holder = new THREE.Group();

    // Sculpted 3D Lagos Bajaj Boxer Okada Motorcycle + Helmeted Rider!
    if (type === 'okada') {
      const okColors = ['#c62828', '#1565c0', '#1c1e22', '#2e7d32'];
      const ok = buildLagosOkada({
        color: okColors[idx % okColors.length],
        includeRider: true,
        includePassenger: idx % 2 === 0,
      });
      holder.add(ok.group);
      return { group: holder, brakeMat: ok.brakeMat, length: 2.1, wheels: ok.wheels };
    }

    const spec = VEHICLE_GLB_SPEC[type] || VEHICLE_GLB_SPEC.sedan;
    const brakeMat = new THREE.MeshStandardMaterial({
      color: '#6b0f14',
      emissive: '#ff1744',
      emissiveIntensity: 0.18,
      roughness: 0.22,
    });

    // Dynamic glowing red brake light strip mounted cleanly on rear bumper (-Z)
    const brakeBar = new THREE.Mesh(new THREE.BoxGeometry(spec.brakeW, 0.16, 0.08), brakeMat);
    brakeBar.position.set(0, spec.brakeY, spec.rearZ);
    holder.add(brakeBar);

    // Attach real Kenney 3D Car Kit GLB asynchronously (staggered so frame rate never spikes!)
    const delayMs = (idx % 12) * 35;
    setTimeout(() => {
      if (!holder.parent) return;
      assets.loadVehicle(spec.model, spec.variant).then((car) => {
        if (!holder.parent) return;
        car.scale.setScalar(spec.scale);
        const box = new THREE.Box3().setFromObject(car);
        car.position.y -= box.min.y;
        car.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = false; // keeps mobile shadow budget silky fast!
            o.receiveShadow = true;
          }
        });
        holder.add(car);
      }).catch(() => {});
    }, delayMs);

    return { group: holder, brakeMat, length: spec.length, wheels: [] };
  }

  async _initRiggedNpcPool() {
    // Load real Quaternius Male & Female rigged humanoids + Walk/Idle animations!
    for (let i = 0; i < RIGGED_NPC_POOL_SIZE; i++) {
      const isFemale = i % 2 === 1;
      try {
        const { scene: model, animations } = await assets.loadRiggedHuman(isFemale ? 'female' : 'male');
        const wrapper = new THREE.Group();
        wrapper.name = `rigged_lagos_npc_${i}`;

        const box = new THREE.Box3().setFromObject(model);
        const rawH = Math.max(0.5, box.max.y - box.min.y);
        const targetH = isFemale ? 1.66 : 1.76;
        model.scale.setScalar(targetH / rawH);
        model.position.y = -box.min.y * (targetH / rawH);

        const skinHex = SKIN_TONES[i % SKIN_TONES.length];
        const clothHex = NPC_OUTFIT_COLORS[i % NPC_OUTFIT_COLORS.length];
        const isLastma = i === 0 || i === 7;
        const isHawker = i === 2 || i === 5 || i === 9;
        const styles = ['ankara', 'streetwear', 'agbada', 'suit'];
        const pantsPalette = ['#1c2838', '#232328', '#2f2722', '#172c40', '#2b2434'];

        assets.styleHumanRig(model, {
          gender: isFemale ? 'female' : 'male',
          skinColor: skinHex,
          shirtColor: isLastma ? '#F9A825' : clothHex,
          shirtStyle: isLastma ? 'streetwear' : styles[i % styles.length],
          accentColor: '#FFD700',
          pantsColor: isLastma ? '#4a1c1c' : pantsPalette[i % pantsPalette.length],
          shoeColor: i % 3 === 0 ? '#e8eaed' : '#1b1b1f',
          hairStyle: isFemale ? (i % 4 === 1 ? 'afro' : 'braids') : (i % 4 === 0 ? 'afro' : 'fade'),
          hatColor: isLastma ? '#7b1fa2' : null,
          isGele: isFemale && !isHawker && i % 4 === 3,
          isHawker,
          castShadow: false,
        });

        wrapper.add(model);
        let tray = null;

        const mixer = new THREE.AnimationMixer(model);
        const rawWalk =
          animations.find((c) => /^walk_loop$|^walk$/i.test(c.name)) ||
          animations.find((c) => /walk/i.test(c.name) && !/crouch/i.test(c.name)) ||
          animations[0];
        const rawIdle =
          animations.find((c) => /^idle_loop$|^idle$/i.test(c.name)) ||
          animations.find((c) => /idle/i.test(c.name) && !/crouch|swim|spell/i.test(c.name)) ||
          rawWalk;
        const stripRoot = (c) => {
          if (!c) return null;
          const cl = c.clone();
          cl.tracks = cl.tracks.filter((tr) => tr.name !== 'root.position');
          return cl;
        };
        const walkClip = stripRoot(rawWalk);
        const idleClip = stripRoot(rawIdle);

        const walkAction = walkClip ? mixer.clipAction(walkClip) : null;
        const idleAction = idleClip ? mixer.clipAction(idleClip) : null;
        if (walkAction) {
          walkAction.timeScale = 0.88 + (i % 4) * 0.09;
          walkAction.play();
          // Prime bone pose immediately so ZERO NPCs ever show a single T-pose frame!
          mixer.update(0.15 + i * 0.23);
        }

        wrapper.visible = false;
        this._group.add(wrapper);

        this._npcPool.push({
          wrapper,
          mixer,
          walkAction,
          idleAction,
          isLastma,
          isFemale,
          tray,
          anchor: null,
          activeAction: 'walk',
        });
      } catch {
        // Gracefully skip if running headless without GLB
      }
      // Yield briefly between clones so startup stays 100% stutter-free!
      await new Promise((r) => setTimeout(r, 18));
    }
    this._npcReady = true;
    this._reassignPoolToNearest({ x: 0, z: 0 });
  }

  _reassignPoolToNearest(playerPos) {
    if (!this._npcPool.length || !this._pedAnchors.length) return;

    // Pick the 14 closest bustling Lagos market/sidewalk anchors to the player!
    const sorted = this._pedAnchors
      .map((a) => ({ a, d2: (a.baseX - playerPos.x) ** 2 + (a.baseZ - playerPos.z) ** 2 }))
      .sort((u, v) => u.d2 - v.d2);

    const used = new Set();
    for (let i = 0; i < this._npcPool.length; i++) {
      const npc = this._npcPool[i];
      // Keep current anchor if it's still within 110m so NPCs never pop suddenly in front of you!
      if (npc.anchor) {
        const curD2 = (npc.anchor.x - playerPos.x) ** 2 + (npc.anchor.z - playerPos.z) ** 2;
        if (curD2 < 110 * 110 && !used.has(npc.anchor)) {
          used.add(npc.anchor);
          continue;
        }
      }
      // Assign closest unused anchor
      const pick = sorted.find((s) => !used.has(s.a));
      if (pick) {
        npc.anchor = pick.a;
        used.add(pick.a);
        npc.wrapper.visible = true;

        const wantIdle = pick.a.isLastma;
        if (wantIdle && npc.idleAction && npc.activeAction !== 'idle') {
          npc.walkAction?.stop();
          npc.idleAction.reset().play();
          npc.activeAction = 'idle';
        } else if (!wantIdle && npc.walkAction && npc.activeAction !== 'walk') {
          npc.idleAction?.stop();
          npc.walkAction.reset().play();
          npc.activeAction = 'walk';
        }
      }
    }
  }

  /**
   * Register exact static AABB colliders (buildings, duplex walls, Bank Compounds,
   * Bukas, billboards, poles) so NO pedestrian ever spawns in or walks through a wall!
   */
  setObstacles(solidBoxes = []) {
    this._obstacles = solidBoxes;
    // Re-validate existing anchors immediately against real building & compound walls!
    const valid = [];
    for (const a of this._pedAnchors) {
      if (!this._hitsObstacle(a.x, a.z, 0.95)) {
        valid.push(a);
        continue;
      }
      // Relocate cleanly onto the nearest unobstructed sidewalk point within 18m
      const fixed = this._findClearSidewalkPoint(a.x, a.z);
      if (fixed) {
        a.baseX = fixed.x;
        a.baseZ = fixed.z;
        a.x = fixed.x;
        a.z = fixed.z;
        a.dirX = fixed.dirX;
        a.dirZ = fixed.dirZ;
        a.yaw = Math.atan2(a.dirX, a.dirZ);
        valid.push(a);
      }
    }
    this._pedAnchors = valid;
  }

  _hitsObstacle(x, z, radius = 0.68) {
    const obs = this._obstacles;
    for (let i = 0; i < obs.length; i++) {
      const b = obs[i];
      const dx = x - b.cx;
      const dz = z - b.cz;
      const maxR = b.hw + b.hd + radius + 0.4;
      if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) continue;
      const lx = b.rotY ? dx * b.cos - dz * b.sin : dx;
      const lz = b.rotY ? dx * b.sin + dz * b.cos : dz;
      if (Math.abs(lx) < b.hw + radius && Math.abs(lz) < b.hd + radius) return true;
    }
    return false;
  }

  _findClearSidewalkPoint(cx, cz) {
    // Snap cleanly onto the nearest 68m Lagos street sidewalk strip (±8.4m off road center!)
    const step = 68;
    const nearRoadX = Math.round(cx / step) * step;
    const nearRoadZ = Math.round(cz / step) * step;
    const candidates = [
      { x: nearRoadX + 8.4, z: cz, dirX: 0, dirZ: 1 },
      { x: nearRoadX - 8.4, z: cz, dirX: 0, dirZ: -1 },
      { x: cx, z: nearRoadZ + 8.4, dirX: 1, dirZ: 0 },
      { x: cx, z: nearRoadZ - 8.4, dirX: -1, dirZ: 0 },
    ];
    for (const c of candidates) {
      for (let shift = 0; shift <= 18; shift += 3) {
        for (const sgn of shift === 0 ? [1] : [1, -1]) {
          const tx = c.x + c.dirX * shift * sgn;
          const tz = c.z + c.dirZ * shift * sgn;
          if (!this._hitsObstacle(tx, tz, 0.95)) {
            return { x: tx, z: tz, dirX: c.dirX, dirZ: c.dirZ };
          }
        }
      }
    }
    return null;
  }

  build() {
    const rand = mulberry32(0x1A6057AF);
    let vehIdx = 0;

    // ── 1. Build Live Lagos Traffic Lanes & Go-Slow Bottlenecks ──────────
    for (const lane of TRAFFIC_LANES) {
      const laneCars = [];
      const span = lane.max - lane.min;
      for (let i = 0; i < lane.count; i++) {
        const type = lane.types[i % lane.types.length];
        const built = this._makeTrafficVehicle(type, vehIdx++);
        const startPos = lane.min + (i / lane.count) * span + (rand() - 0.5) * 14;
        const baseSpeed =
          type === 'okada' ? 14.2 :
          type === 'brt'   ? 8.5  :
          type === 'danfo' ? 10.5 : 12.5;

        const car = {
          lane,
          type,
          group: built.group,
          brakeMat: built.brakeMat,
          wheels: built.wheels || [],
          length: built.length,
          s: startPos,
          speed: baseSpeed * 0.5,
          maxSpeed: baseSpeed,
          braking: false,
        };
        this._syncCarTransform(car);
        this._group.add(car.group);
        laneCars.push(car);
        this._vehicles.push(car);
      }
      this._lanes.push({ lane, cars: laneCars });
    }

    // ── 2. Generate 88 Real Lagos SIDEWALK Pedestrian Routes ────────────
    //    Aligned cleanly along the ±8.4m sidewalk corridors of the 68m road grid
    //    (NEVER spawning inside building interiors!).
    const step = 68;
    for (const zone of MARKET_ZONES) {
      const roadX = Math.round(zone.cx / step) * step;
      const roadZ = Math.round(zone.cz / step) * step;
      for (let i = 0; i < zone.count; i++) {
        const alongZ = i % 2 === 0;
        const side = (i % 4 < 2) ? 1 : -1;
        const offsetAlong = (rand() - 0.5) * zone.radius * 1.4;
        const bx = alongZ ? (roadX + side * 8.4) : (zone.cx + offsetAlong);
        const bz = alongZ ? (zone.cz + offsetAlong) : (roadZ + side * 8.4);
        const isLastma = (zone.kind === 'corporate' && i === 0) || (zone.kind === 'goslow' && i === 0);
        const dirSign = rand() < 0.5 ? 1 : -1;
        const dirX = alongZ ? 0 : dirSign;
        const dirZ = alongZ ? dirSign : 0;

        this._pedAnchors.push({
          baseX: bx,
          baseZ: bz,
          x: bx,
          z: bz,
          dirX,
          dirZ,
          yaw: Math.atan2(dirX, dirZ),
          range: isLastma ? 0.5 : (10 + rand() * 14),
          speed: isLastma ? 0.0 : (1.15 + rand() * 0.75),
          phase: rand() * Math.PI * 2,
          isLastma,
        });
      }
    }

    // Spawn genuine rigged 3D Male & Female human NPCs cleanly in background!
    this._initRiggedNpcPool();
    return this._group;
  }

  _syncCarTransform(car) {
    const lane = car.lane;
    if (lane.axis === 'z') {
      car.group.position.set(lane.fixedCoord, 0.03, car.s);
      car.group.rotation.y = lane.dir > 0 ? 0 : Math.PI;
    } else {
      car.group.position.set(car.s, 0.03, lane.fixedCoord);
      car.group.rotation.y = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
  }

  /** Live world positions of all moving traffic vehicles for ride/driving collision avoidance! */
  getVehicleObstacles() {
    return this._vehicles.map((c) => ({
      x: c.lane.axis === 'x' ? c.s : c.lane.fixedCoord,
      z: c.lane.axis === 'z' ? c.s : c.lane.fixedCoord,
      radius: c.type === 'okada' ? 1.15 : (c.length * 0.45),
      length: c.length,
      speed: c.speed,
      type: c.type,
    }));
  }

  /** Called every frame in main.js — updates Go-Slow traffic, real rigged NPCs & chatter! */
  update(dt, playerPos = { x: 0, z: 0 }, extraVehiclePos = null) {
    const safeDt = Math.min(dt, 0.05);
    this._elapsed += safeDt;

    const jamPulse = 0.5 + 0.5 * Math.sin(this._elapsed * 0.34);
    const vehicleCullSq = this._vehicleCullDist * this._vehicleCullDist;
    let visibleVehicles = 0;

    // 1. Update Live Lagos Vehicles & Go-Slow Queues
    for (const { lane, cars } of this._lanes) {
      const ordered = [...cars].sort((a, b) => lane.dir > 0 ? b.s - a.s : a.s - b.s);

      for (let i = 0; i < ordered.length; i++) {
        const car = ordered[i];
        let targetSpeed = car.maxSpeed;
        let braking = false;

        // Go-Slow Bottleneck Zone (Okadas weave slightly faster than Danfos & BRT!)
        const distToJam = Math.abs(car.s - lane.jamCenter);
        if (distToJam < 52 && lane.jamStrength > 0.45) {
          const okadaRelief = car.type === 'okada' ? 0.55 : 1.0;
          const factor = 1 - lane.jamStrength * okadaRelief * (0.55 + 0.40 * jamPulse);
          targetSpeed = Math.max(car.type === 'okada' ? 2.4 : 0.45, car.maxSpeed * factor);
          if (targetSpeed < 2.8) braking = true;
        }

        // Head-to-Tail Spacing
        if (i > 0) {
          const ahead = ordered[i - 1];
          const gap = (ahead.s - car.s) * lane.dir - (ahead.length * 0.5 + car.length * 0.5);
          if (gap > -4 && gap < 14) {
            if (gap < 3.6) {
              targetSpeed = 0;
              braking = true;
            } else {
              targetSpeed = Math.min(targetSpeed, ahead.speed * (gap / 10));
              if (gap < 7.5) braking = true;
            }
          }
        }

        // Yield politely if player OR player's Uber/Bolt/Danfo/car is directly ahead!
        const cx = lane.axis === 'x' ? car.s : lane.fixedCoord;
        const cz = lane.axis === 'z' ? car.s : lane.fixedCoord;
        if ((playerPos.x - cx) ** 2 + (playerPos.z - cz) ** 2 < 7.5 * 7.5) {
          targetSpeed = 0;
          braking = true;
        }
        if (extraVehiclePos) {
          const ex = extraVehiclePos.x - cx;
          const ez = extraVehiclePos.z - cz;
          const fwd = lane.axis === 'x' ? ex * lane.dir : ez * lane.dir;
          const lat = Math.abs(lane.axis === 'x' ? ez : ex);
          if (fwd > -1.0 && fwd < 11.5 && lat < 2.8) {
            targetSpeed = 0;
            braking = true;
          }
        }

        const accel = targetSpeed < car.speed ? 12.0 : 4.2;
        car.speed += (targetSpeed - car.speed) * Math.min(1, safeDt * accel);
        car.s += car.speed * lane.dir * safeDt;

        if (lane.dir > 0 && car.s > lane.max) car.s = lane.min;
        if (lane.dir < 0 && car.s < lane.min) car.s = lane.max;

        // Spin spoked wheels on Okada traffic bikes!
        if (car.wheels?.length) {
          const spin = car.speed * safeDt * 2.8;
          for (const w of car.wheels) w.rotation.x += spin;
        }

        if (car.braking !== braking) {
          car.braking = braking;
          car.brakeMat.emissiveIntensity = braking ? 2.4 : 0.18;
        }
        this._syncCarTransform(car);

        // Distance-cull far vehicles using active graphics profile budget!
        const d2 = (playerPos.x - cx) ** 2 + (playerPos.z - cz) ** 2;
        const vis = d2 < vehicleCullSq;
        car.group.visible = vis;
        if (vis) visibleVehicles += 1;
      }
    }
    this._visibleVehicles = visibleVehicles;

    // 2. Stream & Animate Real Rigged 3D Human NPCs around the player!
    let visibleNpcs = 0;
    if (this._npcReady) {
      this._poolSyncTimer -= safeDt;
      if (this._poolSyncTimer <= 0) {
        this._poolSyncTimer = 0.85;
        this._reassignPoolToNearest(playerPos);
      }

      const npcCullSq = this._npcCullDist * this._npcCullDist;
      let shouldStepAnim = true;
      let animStepDt = safeDt;
      if (this._npcAnimIntervalSec > 0) {
        this._npcAnimAccum += safeDt;
        if (this._npcAnimAccum >= this._npcAnimIntervalSec) {
          animStepDt = this._npcAnimAccum;
          this._npcAnimAccum = 0;
          shouldStepAnim = true;
        } else {
          shouldStepAnim = false;
        }
      }

      for (let i = 0; i < this._npcPool.length; i++) {
        const npc = this._npcPool[i];
        const a = npc.anchor;
        if (!a) continue;

        if (!a.isLastma) {
          const stepDist = a.speed * safeDt;
          const nx = a.x + a.dirX * stepDist;
          const nz = a.z + a.dirZ * stepDist;
          const distFromBase = Math.hypot(nx - a.baseX, nz - a.baseZ);

          // Real-time collision lookahead: NEVER step into ANY building, fence, Bank wall, Buka or pole!
          if (distFromBase > a.range || this._hitsObstacle(nx, nz, 0.72)) {
            a.dirX = -a.dirX;
            a.dirZ = -a.dirZ;
            const revX = a.x + a.dirX * stepDist;
            const revZ = a.z + a.dirZ * stepDist;
            if (!this._hitsObstacle(revX, revZ, 0.65)) {
              a.x = revX;
              a.z = revZ;
            }
          } else {
            a.x = nx;
            a.z = nz;
          }
          a.yaw = Math.atan2(a.dirX, a.dirZ);
        } else {
          a.yaw = Math.atan2(playerPos.x - a.baseX, playerPos.z - a.baseZ);
        }

        const nd2 = (playerPos.x - a.x) ** 2 + (playerPos.z - a.z) ** 2;
        const visible = i < this._maxVisibleNpcs && nd2 < npcCullSq;
        npc.wrapper.visible = visible;
        npc.wrapper.position.set(a.x, 0.02, a.z);
        npc.wrapper.rotation.y = a.yaw;
        if (visible) {
          visibleNpcs += 1;
          if (shouldStepAnim) npc.mixer.update(animStepDt);
        }
      }
    }
    this._visibleNpcs = visibleNpcs;

    // 3. Diegetic Lagos Market & Go-Slow Chatter Ticker
    if (this._chatterEl) {
      this._chatterTimer -= safeDt;
      if (this._chatterTimer <= 0) {
        this._chatterTimer = 6.5;
        let activeZone = null;
        for (const z of MARKET_ZONES) {
          if (Math.hypot(playerPos.x - z.cx, playerPos.z - z.cz) < z.radius + 32) {
            activeZone = z;
            break;
          }
        }
        if (activeZone) {
          this._lastChatterIdx = (this._lastChatterIdx + 1) % activeZone.lines.length;
          this._chatterEl.textContent = activeZone.lines[this._lastChatterIdx];
          this._chatterEl.style.opacity = '1';
        } else {
          const reg = getRegionAt(playerPos.x, playerPos.z);
          if (reg.trafficJamLevel >= 0.85) {
            this._chatterEl.textContent = `🚦 ${reg.name}: Heavy Lagos Go-Slow active — watch for Danfos & Okadas!`;
            this._chatterEl.style.opacity = '1';
          } else {
            this._chatterEl.style.opacity = '0';
          }
        }
      }
    }
  }

  dispose() {
    this.scene.remove(this._group);
    this._chatterEl?.remove();
  }
}
