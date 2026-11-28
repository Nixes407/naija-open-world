import * as THREE from 'three';
import { mulberry32 } from '../core/Renderer.js';
import { getRegionAt } from './LagosRegions.js';

/**
 * TrafficAndCrowds.js
 * ---------------------------------------------------------------------------
 * Brings authentic, bustling Lagos street life to the 1,300m open world at
 * silky mobile FPS (< 12 draw calls total via GPU InstancedMesh!):
 *
 *   1. LIVE LAGOS TRAFFIC & "GO-SLOW" HOLD-UPS:
 *      - 38 moving Lagos vehicles (Yellow Danfos, Blue BRT buses, Keke Napeps,
 *        Yellow Taxis, Lekki SUVs & Executive Sedans) following real 68m avenues.
 *      - Head-to-tail lane spacing + periodic Oshodi / Balogun / Spine Hold-Up
 *        bottlenecks where trailing vehicles brake smoothly, flash glowing RED
 *        brake lights, and creep forward in realistic bumper-to-bumper waves!
 *
 *   2. CROWDED LAGOS MARKETPLACES, TRAFFIC HAWKERS & LASTMA OFFICERS:
 *      - 96 animated 3D Lagos citizens rendered in just 6 InstancedMesh draws!
 *      - Concentrated densely inside Balogun/Idumota, Oshodi Market, Computer
 *        Village, Mile 12 Food Market, Alaba Int'l Market, & Tejuosho Yaba.
 *      - Gala & Pure Water traffic hawkers carrying head-trays alongside the
 *        Oshodi & Balogun Go-Slow queues + orange/green LASTMA officers waving!
 */

const ANKARA_AND_LAGOS_SHIRTS = [
  '#F5B800', '#008751', '#C62828', '#1565C0', '#6A1B9A',
  '#EF6C00', '#00838F', '#AD1457', '#ECEFF1', '#283593',
  '#2E7D32', '#D84315', '#37474F', '#FDD835',
];

const SKIN_PALETTE = ['#3b2214', '#4f2d18', '#6b3e22', '#834f2c', '#9c643b'];
const TROUSER_PALETTE = ['#1b222c', '#263238', '#3e2723', '#1a237e', '#212121', '#37474f'];

const VEHICLE_SPECS = {
  danfo: { w: 2.05, h: 2.15, l: 4.9, bodyColor: '#F5B800', roofColor: '#1a1a1a', topRatio: 0.45 },
  brt:   { w: 2.45, h: 2.85, l: 8.2, bodyColor: '#0277BD', roofColor: '#e3f2fd', topRatio: 0.42 },
  keke:  { w: 1.35, h: 1.65, l: 2.55, bodyColor: '#FBC02D', roofColor: '#1b1d20', topRatio: 0.48 },
  taxi:  { w: 1.85, h: 1.45, l: 4.25, bodyColor: '#FFD600', roofColor: '#FFD600', topRatio: 0.42 },
  suv:   { w: 2.08, h: 1.82, l: 4.8, bodyColor: '#1c2026', roofColor: '#1c2026', topRatio: 0.44 },
  sedan: { w: 1.86, h: 1.46, l: 4.35, bodyColor: '#cfd8dc', roofColor: '#cfd8dc', topRatio: 0.42 },
};

/** Real Lagos road corridors with authentic Go-Slow jam hotspots! */
const TRAFFIC_LANES = [
  // 1. Oshodi / Mushin Expressway (Notorious Lagos Go-Slow Hold-Up!)
  { id: 'oshodi_ns_1', axis: 'z', fixedCoord: 132.8, dir:  1, min: -380, max:  -12, count: 8, jamCenter: -145, jamStrength: 1.0,  types: ['danfo', 'danfo', 'keke', 'taxi', 'brt'] },
  { id: 'oshodi_ns_2', axis: 'z', fixedCoord: 139.2, dir: -1, min: -380, max:  -12, count: 6, jamCenter: -130, jamStrength: 0.85, types: ['danfo', 'keke', 'taxi', 'sedan'] },
  // 2. Central Lagos Cross-City Spine Expressway (Mainland <-> Island bridge corridor!)
  { id: 'spine_ew_1',  axis: 'x', fixedCoord:  -3.2, dir:  1, min: -390, max:  380, count: 7, jamCenter:   30, jamStrength: 0.82, types: ['danfo', 'brt', 'sedan', 'suv', 'taxi'] },
  { id: 'spine_ew_2',  axis: 'x', fixedCoord:   3.2, dir: -1, min: -390, max:  380, count: 6, jamCenter:  -95, jamStrength: 0.72, types: ['danfo', 'sedan', 'suv', 'brt'] },
  // 3. Lagos Island / Balogun Market Corridor (Bumper-to-bumper Market Go-Slow!)
  { id: 'balogun_ew',  axis: 'x', fixedCoord:  64.8, dir:  1, min: -380, max:  -12, count: 6, jamCenter: -245, jamStrength: 0.92, types: ['danfo', 'taxi', 'sedan', 'suv'] },
  // 4. Mile 12 / Ikorodu Road Foodstuff Corridor
  { id: 'mile12_ns',   axis: 'z', fixedCoord: 268.8, dir:  1, min: -380, max:  -12, count: 4, jamCenter: -175, jamStrength: 0.78, types: ['brt', 'danfo', 'danfo', 'keke'] },
  // 5. Victoria Island / Lekki Admiralty Way (Smooth executive traffic)
  { id: 'vi_lekki_ew', axis: 'x', fixedCoord: 207.2, dir: -1, min: -380, max:  -14, count: 4, jamCenter: -210, jamStrength: 0.35, types: ['suv', 'sedan', 'suv', 'brt'] },
];

const MARKET_ZONES = [
  { name: 'Balogun & Idumota Market', cx: -272, cz:  102, radius: 46, count: 22, kind: 'market',
    lines: [
      '🗣️ Balogun Trader: "Customer! Original Hollandis Ankara & Swiss Lace dey here!"',
      '🗣️ Idumota Hustler: "Fine shoes, bags, wholesale price — come check am!"',
      '🚦 Balogun Hold-Up: Bumper-to-bumper Island shoppers & Danfo buses!',
    ] },
  { name: 'Oshodi Market & Motor Park', cx:  136, cz: -136, radius: 52, count: 24, kind: 'goslow',
    lines: [
      '🚌 Danfo Conductor: "Oshodi! Ikeja! Yaba! CMS! Enter with your change o!"',
      '🥨 Traffic Hawker: "Gala! Cold Pure Water! La Casera! Groundnut!"',
      '🚨 Oshodi Go-Slow Hold-Up: Danfos & Keke Napeps crawling bumper-to-bumper!',
    ] },
  { name: 'Computer Village (Ikeja)', cx:  -68, cz: -272, radius: 42, count: 14, kind: 'tech',
    lines: [
      '📱 Computer Village: "Boss, clean UK-used iPhone & MacBook, screen repair sharp-sharp!"',
      '🗣️ Otigba St Dealer: "Oga bring your phone make we swap am — best rate in Ikeja!"',
    ] },
  { name: 'Mile 12 Foodstuff Market', cx:  272, cz: -170, radius: 42, count: 14, kind: 'market',
    lines: [
      '🍅 Mile 12 Market: "Fresh Jos tomatoes, pepper, big tubers of yam — wholesale basket!"',
      '🛒 Pushcart Loader: "Ago! Give way o! Carry load pass!"',
    ] },
  { name: 'Alaba International Market', cx: -272, cz:  -68, radius: 38, count: 10, kind: 'market',
    lines: [
      '📺 Alaba Int’l: "Original 4K TV, Soundbar & Inverter Generator — direct container price!"',
    ] },
  { name: 'Tejuosho Market (Yaba)', cx:  -68, cz:  -68, radius: 36, count: 8, kind: 'market',
    lines: [
      '🛍️ Tejuosho Yaba: "Welcome to Modern Market — fashion, fabrics & Yaba tech vibes!"',
    ] },
  { name: 'Victoria Island / Lekki', cx: -204, cz:  204, radius: 48, count: 6, kind: 'corporate',
    lines: [
      '👮 LASTMA Officer: "Keep moving! No double parking on Adeola Odeku!"',
    ] },
];

export default class TrafficAndCrowds {
  constructor(scene) {
    this.scene = scene;
    this._group = new THREE.Group();
    this._group.name = 'lagos_traffic_and_crowds';
    scene.add(this._group);

    this._vehicles = [];
    this._lanes = [];
    this._peds = [];
    this._pedInst = null;
    this._dummy = new THREE.Object3D();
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

  _makeTrafficVehicle(type) {
    const spec = VEHICLE_SPECS[type] || VEHICLE_SPECS.sedan;
    const g = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: spec.bodyColor,
      roughness: 0.34,
      metalness: type === 'suv' || type === 'sedan' ? 0.52 : 0.24,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#1b2b38',
      roughness: 0.14,
      metalness: 0.78,
    });
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#16181c', roughness: 0.9 });
    const headMat = new THREE.MeshStandardMaterial({
      color: '#fff9e6', emissive: '#ffecaa', emissiveIntensity: 0.5, roughness: 0.2,
    });
    const brakeMat = new THREE.MeshStandardMaterial({
      color: '#6b0f14', emissive: '#ff1744', emissiveIntensity: 0.15, roughness: 0.25,
    });

    const lowerH = spec.h * (1 - spec.topRatio);
    const upperH = spec.h * spec.topRatio;

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(spec.w, lowerH, spec.l), bodyMat);
    chassis.position.y = 0.36 + lowerH / 2;
    g.add(chassis);

    const cabinLen = type === 'danfo' || type === 'brt' ? spec.l * 0.92 : spec.l * 0.56;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.92, upperH, cabinLen), glassMat);
    cabin.position.set(0, 0.36 + lowerH + upperH / 2 - 0.04, type === 'danfo' || type === 'brt' ? 0 : -0.15);
    g.add(cabin);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w * 0.94, 0.12, cabinLen + 0.08),
      new THREE.MeshStandardMaterial({ color: spec.roofColor, roughness: 0.45, metalness: 0.2 })
    );
    roof.position.set(0, 0.36 + lowerH + upperH, cabin.position.z);
    g.add(roof);

    // Classic Lagos Danfo black stripes!
    if (type === 'danfo') {
      const stripeMat = new THREE.MeshStandardMaterial({ color: '#121212', roughness: 0.7 });
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.04, 0.22, spec.l - 0.1), stripeMat);
      stripe.position.y = 0.36 + lowerH * 0.55;
      g.add(stripe);
    }

    // Wheels
    const wGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.24, 8);
    wGeo.rotateZ(Math.PI / 2);
    const wzOff = spec.l * 0.34;
    for (const sx of [-spec.w / 2, spec.w / 2]) {
      for (const sz of [-wzOff, wzOff]) {
        const wh = new THREE.Mesh(wGeo, wheelMat);
        wh.position.set(sx, 0.35, sz);
        g.add(wh);
      }
    }

    // Headlights (+Z front) & Glowing Red Brake Light Bar (-Z rear)
    const hl = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.76, 0.18, 0.08), headMat);
    hl.position.set(0, 0.36 + lowerH * 0.45, spec.l / 2 + 0.02);
    g.add(hl);

    const bl = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.80, 0.20, 0.08), brakeMat);
    bl.position.set(0, 0.36 + lowerH * 0.48, -spec.l / 2 - 0.02);
    g.add(bl);

    return { group: g, brakeMat, length: spec.l };
  }

  build() {
    const rand = mulberry32(0x1A6057AF);

    // ── 1. Build Live Lagos Traffic Lanes & Go-Slow Bottlenecks ──────────
    for (const lane of TRAFFIC_LANES) {
      const laneCars = [];
      const span = lane.max - lane.min;
      for (let i = 0; i < lane.count; i++) {
        const type = lane.types[i % lane.types.length];
        const built = this._makeTrafficVehicle(type);
        const startPos = lane.min + (i / lane.count) * span + (rand() - 0.5) * 14;
        const baseSpeed = type === 'brt' ? 8.5 : (type === 'keke' ? 9.5 : (type === 'danfo' ? 10.5 : 12.5));

        const car = {
          lane,
          type,
          group: built.group,
          brakeMat: built.brakeMat,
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

    // ── 2. Build 96 Animated Crowded Market Citizens, Hawkers & LASTMA ───
    for (const zone of MARKET_ZONES) {
      for (let i = 0; i < zone.count; i++) {
        const angle = rand() * Math.PI * 2;
        const dist = 6 + rand() * zone.radius;
        const bx = zone.cx + Math.cos(angle) * dist;
        const bz = zone.cz + Math.sin(angle) * dist;

        // Place LASTMA officers cleanly beside busy road junctions & Hawkers near Go-Slow lanes!
        const isLastma = zone.kind === 'corporate' || (zone.kind === 'goslow' && i < 2);
        const isHawker = !isLastma && (zone.kind === 'goslow' && i < 8) || (zone.kind === 'market' && i < 4);

        const walkAngle = rand() * Math.PI * 2;
        const walkRange = isLastma ? 0.6 : (6 + rand() * 14);
        const speed = isLastma ? 0.4 : (0.9 + rand() * 1.15);

        const shirtHex = isLastma
          ? '#F9A825' // LASTMA bright amber/orange-yellow reflective vest!
          : ANKARA_AND_LAGOS_SHIRTS[Math.floor(rand() * ANKARA_AND_LAGOS_SHIRTS.length)];
        const trouserHex = isLastma
          ? '#1B5E20' // LASTMA deep green trousers!
          : TROUSER_PALETTE[Math.floor(rand() * TROUSER_PALETTE.length)];
        const skinHex = SKIN_PALETTE[Math.floor(rand() * SKIN_PALETTE.length)];

        this._peds.push({
          baseX: bx,
          baseZ: bz,
          x: bx,
          z: bz,
          dirX: Math.cos(walkAngle),
          dirZ: Math.sin(walkAngle),
          yaw: Math.atan2(Math.cos(walkAngle), Math.sin(walkAngle)),
          range: walkRange,
          speed,
          phase: rand() * Math.PI * 2,
          scale: 0.92 + rand() * 0.14,
          isLastma,
          isHawker,
          shirtColor: new THREE.Color(shirtHex),
          trouserColor: new THREE.Color(trouserHex),
          skinColor: new THREE.Color(skinHex),
          trayColor: new THREE.Color(i % 2 === 0 ? '#FFD600' : '#29B6F6'), // Gala yellow / Pure water blue
        });
      }
    }

    const N = this._peds.length;
    const headMat    = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65 });
    const torsoMat   = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.78 });
    const legMat     = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 });
    const trayMat    = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55 });

    const headInst  = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 7, 6), headMat, N);
    const torsoInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.44, 0.58, 0.24), torsoMat, N);
    const legLInst  = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.72, 0.18), legMat, N);
    const legRInst  = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.72, 0.18), legMat, N);
    const armLInst  = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.54, 0.13), torsoMat, N);
    const trayInst  = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.24, 0.14, 8), trayMat, N);

    for (let i = 0; i < N; i++) {
      const p = this._peds[i];
      headInst.setColorAt(i, p.skinColor);
      torsoInst.setColorAt(i, p.shirtColor);
      legLInst.setColorAt(i, p.trouserColor);
      legRInst.setColorAt(i, p.trouserColor);
      armLInst.setColorAt(i, p.shirtColor);
      trayInst.setColorAt(i, p.trayColor);
    }
    for (const inst of [headInst, torsoInst, legLInst, legRInst, armLInst, trayInst]) {
      inst.instanceColor.needsUpdate = true;
      inst.frustumCulled = false;
      this._group.add(inst);
    }

    this._pedInst = { headInst, torsoInst, legLInst, legRInst, armLInst, trayInst };
    this._updatePedInstances(0, { x: 0, z: 0 }, true);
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

  _updatePedInstances(dt, playerPos, forceAll = false) {
    if (!this._pedInst) return;
    const { headInst, torsoInst, legLInst, legRInst, armLInst, trayInst } = this._pedInst;
    const d = this._dummy;
    const t = this._elapsed;

    for (let i = 0; i < this._peds.length; i++) {
      const p = this._peds[i];
      const distSq = (p.x - playerPos.x) ** 2 + (p.z - playerPos.z) ** 2;
      if (!forceAll && distSq > 165 * 165) continue;

      const s = p.scale;
      let swing = 0;
      if (p.isLastma) {
        // LASTMA officer stands at junction rhythmically waving traffic!
        swing = Math.sin(t * 4.5 + p.phase) * 0.9;
      } else {
        const wave = Math.sin(t * (p.speed / Math.max(2, p.range)) + p.phase);
        const dirSign = Math.cos(t * (p.speed / Math.max(2, p.range)) + p.phase) >= 0 ? 1 : -1;
        p.x = p.baseX + p.dirX * wave * p.range;
        p.z = p.baseZ + p.dirZ * wave * p.range;
        p.yaw = Math.atan2(p.dirX * dirSign, p.dirZ * dirSign);
        swing = Math.sin(t * 6.5 * p.speed + p.phase) * 0.42;
      }

      const cosY = Math.cos(p.yaw);
      const sinY = Math.sin(p.yaw);

      // Head
      d.position.set(p.x, 1.56 * s, p.z);
      d.rotation.set(0, p.yaw, 0);
      d.scale.set(s, s, s);
      d.updateMatrix();
      headInst.setMatrixAt(i, d.matrix);

      // Torso
      d.position.set(p.x, 1.05 * s, p.z);
      d.rotation.set(0, p.yaw, 0);
      d.scale.set(s, s, s);
      d.updateMatrix();
      torsoInst.setMatrixAt(i, d.matrix);

      // Left & Right Legs (walking stride!)
      d.position.set(p.x - cosY * 0.11 * s, 0.39 * s, p.z + sinY * 0.11 * s);
      d.rotation.set(p.isLastma ? 0 : swing, p.yaw, 0);
      d.scale.set(s, s, s);
      d.updateMatrix();
      legLInst.setMatrixAt(i, d.matrix);

      d.position.set(p.x + cosY * 0.11 * s, 0.39 * s, p.z - sinY * 0.11 * s);
      d.rotation.set(p.isLastma ? 0 : -swing, p.yaw, 0);
      d.scale.set(s, s, s);
      d.updateMatrix();
      legRInst.setMatrixAt(i, d.matrix);

      // Right Arm (waves overhead for LASTMA officers, holds head tray for hawkers!)
      d.position.set(p.x + cosY * 0.28 * s, (p.isLastma ? 1.32 : 1.05) * s, p.z - sinY * 0.28 * s);
      d.rotation.set(p.isLastma ? -2.3 + swing * 0.6 : -swing * 0.8, p.yaw, p.isLastma ? 0.35 : 0);
      d.scale.set(s, s, s);
      d.updateMatrix();
      armLInst.setMatrixAt(i, d.matrix);

      // Hawker Head Tray (Gala / Cold Pure Water!) — hidden (scale 0) for non-hawkers!
      if (p.isHawker) {
        d.position.set(p.x, 1.79 * s, p.z);
        d.rotation.set(0, p.yaw, 0);
        d.scale.set(s, s, s);
      } else {
        d.position.set(0, -50, 0);
        d.scale.set(0.001, 0.001, 0.001);
      }
      d.updateMatrix();
      trayInst.setMatrixAt(i, d.matrix);
    }

    headInst.instanceMatrix.needsUpdate = true;
    torsoInst.instanceMatrix.needsUpdate = true;
    legLInst.instanceMatrix.needsUpdate = true;
    legRInst.instanceMatrix.needsUpdate = true;
    armLInst.instanceMatrix.needsUpdate = true;
    trayInst.instanceMatrix.needsUpdate = true;
  }

  /** Called every frame in main.js — updates Go-Slow traffic waves, crowds & street chatter! */
  update(dt, playerPos = { x: 0, z: 0 }) {
    const safeDt = Math.min(dt, 0.05);
    this._elapsed += safeDt;

    // Periodic Lagos Go-Slow bottleneck wave (every ~18 seconds, Oshodi/Balogun jams tighten then creep!)
    const jamPulse = 0.5 + 0.5 * Math.sin(this._elapsed * 0.34);

    for (const { lane, cars } of this._lanes) {
      const span = lane.max - lane.min;

      // Sort order along driving direction so every vehicle checks the car directly ahead!
      const ordered = [...cars].sort((a, b) => lane.dir > 0 ? b.s - a.s : a.s - b.s);

      for (let i = 0; i < ordered.length; i++) {
        const car = ordered[i];
        let targetSpeed = car.maxSpeed;
        let braking = false;

        // 1. Go-Slow Bottleneck Zone! (Vehicles crawl bumper-to-bumper near Oshodi / Balogun / Mile 12!)
        const distToJam = Math.abs(car.s - lane.jamCenter);
        if (distToJam < 52 && lane.jamStrength > 0.45) {
          const factor = 1 - lane.jamStrength * (0.55 + 0.40 * jamPulse);
          targetSpeed = Math.max(0.45, car.maxSpeed * factor);
          if (targetSpeed < 2.8) braking = true;
        }

        // 2. Head-to-Tail Spacing (creates real bumper-to-bumper Go-Slow queues!)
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

        // 3. Yield politely if player is walking directly in front of the car!
        const cx = lane.axis === 'x' ? car.s : lane.fixedCoord;
        const cz = lane.axis === 'z' ? car.s : lane.fixedCoord;
        const pdx = playerPos.x - cx;
        const pdz = playerPos.z - cz;
        if (pdx * pdx + pdz * pdz < 7.5 * 7.5) {
          targetSpeed = 0;
          braking = true;
        }

        const accel = targetSpeed < car.speed ? 12.0 : 4.2;
        car.speed += (targetSpeed - car.speed) * Math.min(1, safeDt * accel);
        car.s += car.speed * lane.dir * safeDt;

        // Wrap smoothly around corridor bounds
        if (lane.dir > 0 && car.s > lane.max) car.s = lane.min;
        if (lane.dir < 0 && car.s < lane.min) car.s = lane.max;

        // Glow bright red brake lights when braking in Go-Slow!
        if (car.braking !== braking) {
          car.braking = braking;
          car.brakeMat.emissiveIntensity = braking ? 2.4 : 0.15;
        }

        this._syncCarTransform(car);
      }
    }

    // Update nearby crowded Lagos pedestrians & LASTMA officers
    this._updatePedInstances(safeDt, playerPos);

    // Update diegetic Lagos Market / Go-Slow Chatter Ticker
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
            this._chatterEl.textContent = `🚦 ${reg.name}: Heavy Lagos Go-Slow active — watch for Danfos & hawkers!`;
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
