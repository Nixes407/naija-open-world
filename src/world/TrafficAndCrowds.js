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
    this._elapsed = 0;
    this._chatterEl = null;
    this._chatterTimer = 0;
    this._lastChatterIdx = -1;
    this._buildChatterPill();
  }

  _buildChatterPill() {
    if (typeof document === 'undefined') return;
    const el = document.createElement('div');
    el.id = 'lagos-street-vibe';
    Object.assign(el.style, {
      position: 'fixed',
      left: '14px',
      bottom: '84px',
      zIndex: '1700',
      maxWidth: 'min(340px, 78vw)',
      padding: '8px 12px',
      borderRadius: '10px',
      border: '1px solid rgba(255, 215, 0, 0.4)',
      background: 'rgba(10, 14, 24, 0.82)',
      color: '#f8fafc',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '12px',
      lineHeight: '1.35',
      boxShadow: '0 6px 20px rgba(0,0,0,0.45)',
      pointerEvents: 'none',
      opacity: '0',
      transition: 'opacity 0.35s ease',
    });
    document.body.appendChild(el);
    this._chatterEl = el;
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
        const shirtCol = new THREE.Color(isLastma ? '#F9A825' : clothHex);
        const skinCol = new THREE.Color(skinHex);

        model.traverse((obj) => {
          if (!obj.isMesh) return;
          obj.castShadow = false; // Zero shadow map spike for mobile 60fps!
          obj.receiveShadow = true;
          const nm = (obj.name || '').toLowerCase();
          if (nm.includes('eye')) return;
          const mat = obj.material ? obj.material.clone() : new THREE.MeshStandardMaterial();
          if (isFemale && nm.includes('superhero')) {
            // Preserve crisp baked Nigerian Ankara blouse + Indigo jeans + warm melanin skin!
            mat.color = new THREE.Color('#ffffff').lerp(shirtCol, 0.08);
          } else {
            mat.color = nm.includes('head') ? skinCol : shirtCol;
          }
          mat.roughness = 0.72;
          obj.material = mat;
        });

        wrapper.add(model);

        // Optional Lagos Gele / Gala-Pure-Water Head Tray accessory on hawker slots!
        let tray = null;
        if (i === 2 || i === 5 || i === 9) {
          tray = new THREE.Mesh(
            new THREE.CylinderGeometry(0.28, 0.24, 0.14, 10),
            new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#FFD600' : '#29B6F6', roughness: 0.45 })
          );
          tray.position.set(0, targetH + 0.08, 0);
          wrapper.add(tray);
        }

        const mixer = new THREE.AnimationMixer(model);
        const walkClip =
          animations.find((c) => /walk_loop|walk$/i.test(c.name)) ||
          animations.find((c) => /walk/i.test(c.name)) ||
          animations[0];
        const idleClip =
          animations.find((c) => /idle_loop|idle$/i.test(c.name)) ||
          animations.find((c) => /idle/i.test(c.name)) ||
          walkClip;

        const walkAction = walkClip ? mixer.clipAction(walkClip) : null;
        const idleAction = idleClip ? mixer.clipAction(idleClip) : null;
        if (walkAction) {
          walkAction.timeScale = 0.88 + (i % 4) * 0.09;
          walkAction.play();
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

    // ── 2. Generate 88 Real Lagos Sidewalk & Market Pedestrian Anchors ───
    //    (Served live by our 14 genuine rigged Quaternius 3D human NPCs!)
    for (const zone of MARKET_ZONES) {
      for (let i = 0; i < zone.count; i++) {
        const angle = rand() * Math.PI * 2;
        const dist = 7 + rand() * zone.radius;
        const bx = zone.cx + Math.cos(angle) * dist;
        const bz = zone.cz + Math.sin(angle) * dist;
        const isLastma = (zone.kind === 'corporate' && i === 0) || (zone.kind === 'goslow' && i === 0);
        const walkAngle = rand() * Math.PI * 2;

        this._pedAnchors.push({
          baseX: bx,
          baseZ: bz,
          x: bx,
          z: bz,
          dirX: Math.cos(walkAngle),
          dirZ: Math.sin(walkAngle),
          yaw: Math.atan2(Math.cos(walkAngle), Math.sin(walkAngle)),
          range: isLastma ? 0.4 : (7 + rand() * 14),
          speed: isLastma ? 0.3 : (1.1 + rand() * 0.8),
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

        // Distance-cull far vehicles so invisible traffic costs ZERO GPU draw calls!
        const cullSq = IS_MOBILE ? 175 * 175 : 290 * 290;
        const d2 = (playerPos.x - cx) ** 2 + (playerPos.z - cz) ** 2;
        car.group.visible = d2 < cullSq;
      }
    }

    // 2. Stream & Animate Real Rigged 3D Human NPCs around the player!
    if (this._npcReady) {
      this._poolSyncTimer -= safeDt;
      if (this._poolSyncTimer <= 0) {
        this._poolSyncTimer = 0.85;
        this._reassignPoolToNearest(playerPos);
      }

      const npcCullSq = IS_MOBILE ? 95 * 95 : 160 * 160;
      for (let i = 0; i < this._npcPool.length; i++) {
        const npc = this._npcPool[i];
        const a = npc.anchor;
        if (!a) continue;

        if (!a.isLastma) {
          const freq = a.speed / Math.max(2, a.range);
          const wave = Math.sin(this._elapsed * freq + a.phase);
          const dirSign = Math.cos(this._elapsed * freq + a.phase) >= 0 ? 1 : -1;
          a.x = a.baseX + a.dirX * wave * a.range;
          a.z = a.baseZ + a.dirZ * wave * a.range;
          a.yaw = Math.atan2(a.dirX * dirSign, a.dirZ * dirSign);
        } else {
          a.yaw = Math.atan2(playerPos.x - a.baseX, playerPos.z - a.baseZ);
        }

        const nd2 = (playerPos.x - a.x) ** 2 + (playerPos.z - a.z) ** 2;
        const visible = nd2 < npcCullSq;
        npc.wrapper.visible = visible;
        npc.wrapper.position.set(a.x, 0.02, a.z);
        npc.wrapper.rotation.y = a.yaw;
        if (visible) npc.mixer.update(safeDt);
      }
    }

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
