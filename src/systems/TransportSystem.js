import * as THREE from 'three';
import assets from '../core/AssetManager.js';
import { buildLagosOkada } from '../world/OkadaBuilder.js';
import {
  BANANA_ISLAND_GATES,
  getRegionAt,
  hasBananaIslandAccess,
  LAGOS_MAP_CONFIG,
  LAGOS_REGIONS,
  LAGOS_TRANSPORT_MODES,
} from '../world/LagosRegions.js';

/**
 * TransportSystem.js
 * ---------------------------------------------------------------------------
 * Real-time Lagos transport booking & animated 3D road journeys (NO teleport!).
 * Supports:
 *   - 🏍️ Okada (Commercial Bike) — fast/cheap Mainland & Rural, BANNED in Lekki/VI/Banana Island
 *   - 🚌 Danfo Bus (Yellow Bus)  — affordable Lagos bus, BANNED from Banana Island gates
 *   - 🚗 Bolt Ride (AC Sedan)    — allowed citywide (requires Gate Pass for Banana Island)
 *   - 🚘 Uber Comfort (Exec SUV) — fastest luxury ride (requires Gate Pass for Banana Island)
 *
 * Routes follow true Lagos 68m-grid road centerlines so rides never clip through
 * buildings, and trips into Banana Island pass straight under the manned Causeway Gate!
 */

const STEP = LAGOS_MAP_CONFIG.step; // 68m
const ROAD_COORDS = [-408, -340, -272, -204, -136, -68, 0, 68, 136, 204, 272, 340, 408];

function nearestRoadCoord(v) {
  let best = ROAD_COORDS[0];
  let bestDist = Infinity;
  for (const r of ROAD_COORDS) {
    const d = Math.abs(v - r);
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return best;
}

export default class TransportSystem {
  constructor({ scene, player, playerState, renderer, trafficAndCrowds, onRideStateChange }) {
    this.scene = scene;
    this.player = player;
    this.playerState = playerState;
    this.renderer = renderer;
    this.trafficAndCrowds = trafficAndCrowds || null;
    this.onRideStateChange = onRideStateChange || (() => {});

    this.activeRide = null;
    this._vehicleGroup = null;
    this._hudEl = null;
    this._buildActiveRideHUD();
  }

  getActiveVehiclePosition() {
    if (!this.activeRide || !this._vehicleGroup) return null;
    return this._vehicleGroup.position;
  }

  _buildActiveRideHUD() {
    const el = document.createElement('div');
    el.id = 'lagos-active-ride-hud';
    Object.assign(el.style, {
      position: 'fixed',
      bottom: '22px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '2200',
      display: 'none',
      alignItems: 'center',
      gap: '12px',
      padding: '10px 14px',
      borderRadius: '14px',
      border: '1px solid rgba(255,215,0,0.55)',
      background: 'rgba(10, 15, 28, 0.92)',
      color: '#ffffff',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '12px',
      boxShadow: '0 10px 30px rgba(0,0,0,0.65)',
      backdropFilter: 'blur(8px)',
      maxWidth: '94vw',
      pointerEvents: 'auto',
    });
    document.body.appendChild(el);
    this._hudEl = el;
  }

  isRiding() {
    return Boolean(this.activeRide);
  }

  /** Build clean orthogonal road-centerline waypoints from current position to destination region. */
  buildRoute(startX, startZ, destRegionId) {
    const destReg = LAGOS_REGIONS[destRegionId];
    if (!destReg) return [];
    const tx = destReg.spawn.x;
    const tz = destReg.spawn.z;

    const sxRoad = nearestRoadCoord(startX);
    const szRoad = nearestRoadCoord(startZ);

    const pts = [new THREE.Vector3(startX, 0, startZ)];
    const pushIfFar = (x, z) => {
      const prev = pts[pts.length - 1];
      if (Math.hypot(prev.x - x, prev.z - z) > 1.5) {
        pts.push(new THREE.Vector3(x, 0, z));
      }
    };

    // Snap onto nearest road line safely
    if (Math.abs(startX - sxRoad) < Math.abs(startZ - szRoad)) {
      pushIfFar(sxRoad, startZ);
      pushIfFar(sxRoad, szRoad);
    } else {
      pushIfFar(startX, szRoad);
      pushIfFar(sxRoad, szRoad);
    }

    const startReg = getRegionAt(startX, startZ);
    const destIsBanana = destReg.id === 'banana_island' || destReg.tierId === 'celebrities';
    const startIsBanana = startReg.id === 'banana_island' || startReg.tierId === 'celebrities';
    const startIsSouthWest = startReg.id === 'lekki' || startReg.id === 'vi' || startReg.id === 'lagos_island';
    const destIsSouthWest = destReg.id === 'lekki' || destReg.id === 'vi' || destReg.id === 'lagos_island';

    // Special routing: Entering OR leaving Banana Island (SE) passes cleanly down the center
    // of the 14m road directly underneath the manned Causeway / Ikoyi Gatehouse boom arm!
    if (destIsBanana && !startIsBanana) {
      if (startIsSouthWest) {
        // From Lekki / VI / Lagos Island -> West Ikoyi Gate (x=8.4, z=68)
        pushIfFar(sxRoad, 68);
        pushIfFar(-12, 68);
        pushIfFar(8.4, 68);
        pushIfFar(68, 68);
        pushIfFar(tx, 68);
        pushIfFar(tx, tz);
      } else {
        // From Mainland (Epe, Alaba, Ikeja, Yaba, Oshodi, Mile 12) -> North Causeway Gate (x=68, z=8.4)
        pushIfFar(68, szRoad);
        pushIfFar(68, -12);
        pushIfFar(68, 8.4);
        pushIfFar(68, 68);
        pushIfFar(tx, 68);
        pushIfFar(tx, tz);
      }
    } else if (startIsBanana && !destIsBanana) {
      if (destIsSouthWest) {
        pushIfFar(sxRoad, 68);
        pushIfFar(8.4, 68);
        pushIfFar(tx, 68);
        pushIfFar(tx, tz);
      } else {
        pushIfFar(68, szRoad);
        pushIfFar(68, 8.4);
        pushIfFar(68, tz);
        pushIfFar(tx, tz);
      }
    } else {
      // Standard Lagos road-grid route along main x=0 / z=0 expressways (never cuts through Banana Island!)
      if (startReg.id !== destReg.id) {
        pushIfFar(0, szRoad);
        pushIfFar(0, tz);
        pushIfFar(tx, tz);
      } else {
        pushIfFar(tx, szRoad);
        pushIfFar(tx, tz);
      }
    }

    return pts;
  }

  _pathLength(pts) {
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      total += pts[i].distanceTo(pts[i - 1]);
    }
    return total;
  }

  /** Evaluate legality, fare (₦), ETA & restrictions for a ride request. */
  estimateRide(modeId, destRegionId) {
    const mode = LAGOS_TRANSPORT_MODES.find((m) => m.id === modeId);
    const dest = LAGOS_REGIONS[destRegionId];
    if (!mode || !dest) return { allowed: false, reason: 'Invalid route' };

    const pos = this.player?.body?.position || { x: 0, z: 0 };
    const startReg = getRegionAt(pos.x, pos.z);
    const waypoints = this.buildRoute(pos.x, pos.z, destRegionId);
    const distance = Math.max(60, Math.round(this._pathLength(waypoints)));
    const fare = Math.round((mode.baseFare + (distance / 100) * mode.farePer100m) / 50) * 50;
    const etaSec = Math.max(4, Math.round(distance / mode.speed));

    // Check 1: LASG Okada ban / Commercial Danfo ban
    if (!mode.allowedRegions.includes(dest.id)) {
      return { allowed: false, blockedBy: 'transport_ban', reason: mode.banReason, fare, distance, etaSec, mode, dest };
    }
    if (mode.id === 'okada' && !mode.allowedRegions.includes(startReg.id)) {
      return {
        allowed: false,
        blockedBy: 'transport_ban',
        reason: 'No Okadas operate on Lagos Island, VI, Lekki Phase 1, or Banana Island (LASG Ban)!',
        fare, distance, etaSec, mode, dest,
      };
    }

    // Check 2: Banana Island Security Gate Clearance
    if (dest.id === 'banana_island' && !hasBananaIslandAccess(this.playerState)) {
      return {
        allowed: false,
        blockedBy: 'security_gate',
        reason: 'Banana Island Security Gate Clearance required! Get a ₦150,000 Host Concierge Pass or reach VIP Rep ≥ 80.',
        fare, distance, etaSec, mode, dest,
      };
    }

    // Check 3: Wallet balance
    const canAfford = this.playerState?.canAfford ? this.playerState.canAfford(fare) : true;
    if (!canAfford) {
      return {
        allowed: false,
        blockedBy: 'insufficient_funds',
        reason: `Insufficient balance — you need ₦${fare.toLocaleString()} for ${mode.name}.`,
        fare, distance, etaSec, mode, dest,
      };
    }

    return { allowed: true, fare, distance, etaSec, waypoints, mode, dest };
  }

  _spawnRideVehicle(mode) {
    const holder = new THREE.Group();
    holder.name = 'active_ride_vehicle';
    this._rideWheels = [];

    const isBike = mode.vehicleType === 'okada';
    if (isBike) {
      // Real sculpted 3D Lagos Bajaj Boxer Okada Motorcycle + Helmeted Rider + Player Pillion!
      const okada = buildLagosOkada({
        color: '#c62828',
        includeRider: true,
        includePassenger: true,
      });
      this._rideWheels = okada.wheels;
      holder.add(okada.group);
      this.scene.add(holder);
      return holder;
    }

    // Immediate sleek placeholder chassis while Kenney GLB attaches (0ms visual delay!)
    const baseColor =
      mode.id === 'danfo' ? '#F5B800' :
      mode.id === 'bolt'  ? '#c0c8d0' : '#16191f';

    const fallback = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 1.4, 4.2),
      new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.4, metalness: 0.3 })
    );
    fallback.position.y = 0.85;
    holder.add(fallback);

    const modelMap = {
      danfo: ['van', 'danfo', 1.66],
      bolt:  ['sedan', 'silver', 1.58],
      uber:  ['suv-luxury', 'black', 1.64],
      sedan: ['sedan', 'silver', 1.58],
      suv:   ['suv-luxury', 'black', 1.64],
    };
    const [modelName, variant, scale] = modelMap[mode.vehicleType] || modelMap.sedan;
    assets.loadVehicle(modelName, variant).then((car) => {
      if (!holder.parent) return;
      holder.remove(fallback);
      car.scale.setScalar(scale);
      const box = new THREE.Box3().setFromObject(car);
      car.position.y -= box.min.y;
      holder.add(car);
    }).catch(() => {});

    this.scene.add(holder);
    return holder;
  }

  /** Book & launch a real-time animated 3D Lagos ride (deducts fare, NO teleport!). */
  bookRide(modeId, destRegionId) {
    if (this.activeRide) return { ok: false, reason: 'Already on a trip!' };
    const est = this.estimateRide(modeId, destRegionId);
    if (!est.allowed) return { ok: false, reason: est.reason, blockedBy: est.blockedBy };

    // Deduct real Naira fare!
    if (this.playerState?.spend) {
      this.playerState.spend(est.fare);
    }

    const driver = est.mode.driverNames[Math.floor(Math.random() * est.mode.driverNames.length)];
    const chatter = est.mode.chatter[Math.floor(Math.random() * est.mode.chatter.length)];

    this._vehicleGroup = this._spawnRideVehicle(est.mode);
    const startPt = est.waypoints[0];
    this._vehicleGroup.position.set(startPt.x, 0.04, startPt.z);

    // Board the vehicle (hide walking mesh while seated inside ride)
    if (this.player?.mesh) this.player.mesh.visible = false;
    if (this.player?.body) {
      this.player.body.velocity.set(0, 0, 0);
      this.player.body.collisionResponse = false;
    }

    this.activeRide = {
      mode: est.mode,
      dest: est.dest,
      fare: est.fare,
      driver,
      chatter,
      waypoints: est.waypoints,
      segIndex: 0,
      segProgress: 0,
      totalDist: est.distance,
      traveled: 0,
      heading: 0,
    };

    this._renderRideHUD();
    if (this._hudEl) this._hudEl.style.display = 'flex';
    this.onRideStateChange(true, this.activeRide);
    return { ok: true, ride: this.activeRide };
  }

  _renderRideHUD() {
    if (!this._hudEl || !this.activeRide) return;
    const r = this.activeRide;
    const rem = Math.max(0, Math.round(r.totalDist - r.traveled));
    this._hudEl.innerHTML = `
      <div style="font-size:22px;line-height:1">${r.mode.icon}</div>
      <div style="display:flex;flex-direction:column;gap:2px;min-width:160px">
        <div style="font-weight:800;color:#FFD700;font-size:12px">
          ${r.mode.name} · ${r.driver}
        </div>
        <div style="font-size:11px;color:#dce6f7">
          To <b>${r.dest.shortLabel}</b> · <span id="ride-rem-m">${rem}m</span> left · Paid ₦${r.fare.toLocaleString()}
        </div>
        <div style="font-size:10px;color:#9eb0cc;font-style:italic">"${r.chatter}"</div>
      </div>
      <button id="ride-drop-btn" type="button" style="
        padding:6px 10px;border-radius:8px;border:1px solid rgba(255,90,90,0.6);
        background:rgba(211,47,47,0.85);color:#fff;font-weight:700;font-size:11px;cursor:pointer;white-space:nowrap
      ">Drop Me Here</button>
    `;
    const dropBtn = this._hudEl.querySelector('#ride-drop-btn');
    if (dropBtn) {
      dropBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.finishRide(true);
      });
    }
  }

  finishRide(early = false) {
    if (!this.activeRide) return;
    const endPos = this._vehicleGroup
      ? this._vehicleGroup.position.clone()
      : this.activeRide.waypoints[this.activeRide.waypoints.length - 1].clone();

    if (this._vehicleGroup) {
      this.scene.remove(this._vehicleGroup);
      this._vehicleGroup = null;
    }

    // Disembark cleanly onto the road beside the vehicle!
    if (this.player?.body) {
      this.player.body.collisionResponse = true;
      this.player.setPosition(endPos.x, 0.25, endPos.z);
    }
    if (this.player?.mesh) this.player.mesh.visible = true;
    if (this._hudEl) this._hudEl.style.display = 'none';

    const finished = this.activeRide;
    this.activeRide = null;
    this.onRideStateChange(false, finished, early);
  }

  /** Step active 3D vehicle smoothly along Lagos road waypoints each frame. */
  update(dt) {
    if (!this.activeRide || !this._vehicleGroup) return;
    const r = this.activeRide;
    const safeDt = Math.min(dt, 0.05);

    // Slow down smoothly when approaching a Banana Island security gatehouse or inside a Lagos Go-Slow!
    const curPos = this._vehicleGroup.position;
    let speedMult = 1.0;
    let nearGate = false;
    for (const gate of BANANA_ISLAND_GATES) {
      if (Math.hypot(curPos.x - gate.x, curPos.z - gate.z) < 16) {
        speedMult = Math.min(speedMult, 0.42);
        nearGate = true;
      }
    }
    const curReg = getRegionAt(curPos.x, curPos.z);
    if (r.mode.id !== 'okada' && curReg.trafficJamLevel >= 0.85) {
      speedMult = Math.min(speedMult, 0.62); // Realistic Oshodi / Balogun Go-Slow slowdown (Okada weaves past!)
    }

    // REAL-TIME VEHICLE COLLISION AVOIDANCE & SMOOTH LANE OVERTAKING (ZERO clipping through cars!)
    const segA = r.waypoints[r.segIndex];
    const segB = r.waypoints[Math.min(r.segIndex + 1, r.waypoints.length - 1)];
    const segDx = segB.x - segA.x;
    const segDz = segB.z - segA.z;
    const segD = Math.max(0.01, Math.hypot(segDx, segDz));
    const fwdX = segDx / segD;
    const fwdZ = segDz / segD;
    const rightX = -fwdZ;
    const rightZ = fwdX;

    if (r.laneOffset === undefined) r.laneOffset = 0;
    let desiredOffset = 0;
    const isOkada = r.mode.vehicleType === 'okada';
    const clearWidth = isOkada ? 1.85 : 2.95;

    if (this.trafficAndCrowds?.getVehicleObstacles) {
      const obstacles = this.trafficAndCrowds.getVehicleObstacles();
      for (const obs of obstacles) {
        const dx = obs.x - curPos.x;
        const dz = obs.z - curPos.z;
        const fwdDist = dx * fwdX + dz * fwdZ;
        const latDist = dx * rightX + dz * rightZ;

        // Ignore cars behind us or far away
        if (fwdDist < -1.5 || fwdDist > 15.0) continue;

        if (Math.abs(latDist) < clearWidth) {
          // Vehicle ahead in our lane!
          if (!nearGate) {
            // Smoothly steer into the clear passing lane on the 14m wide avenue!
            const passSide = latDist >= 0 ? -1 : 1;
            desiredOffset = passSide * (isOkada ? 2.2 : 3.2);
          }
          if (fwdDist < (isOkada ? 4.4 : 6.4) && Math.abs(latDist) < (isOkada ? 1.45 : 2.35)) {
            // HARD BRAKE: Never pass through a vehicle directly on our bumper!
            speedMult = 0;
          } else if (fwdDist < 11.5) {
            speedMult = Math.min(speedMult, 0.45);
          }
        }
      }
    }
    // Keep strictly inside the 14m roadway (-3.6m .. +3.6m from centerline)
    const clampedDesired = nearGate ? 0 : Math.max(-3.5, Math.min(3.5, desiredOffset));
    r.laneOffset += (clampedDesired - r.laneOffset) * Math.min(1, safeDt * 4.5);

    let move = r.mode.speed * speedMult * safeDt;

    while (move > 0 && r.segIndex < r.waypoints.length - 1) {
      const a = r.waypoints[r.segIndex];
      const b = r.waypoints[r.segIndex + 1];
      const segLen = a.distanceTo(b);
      if (segLen < 0.05) {
        r.segIndex++;
        r.segProgress = 0;
        continue;
      }
      const remSeg = segLen - r.segProgress;
      if (move >= remSeg) {
        move -= remSeg;
        r.traveled += remSeg;
        r.segIndex++;
        r.segProgress = 0;
      } else {
        r.segProgress += move;
        r.traveled += move;
        move = 0;
      }
    }

    if (r.segIndex >= r.waypoints.length - 1) {
      const finalPt = r.waypoints[r.waypoints.length - 1];
      this._vehicleGroup.position.set(finalPt.x, 0.04, finalPt.z);
      this.finishRide(false);
      return;
    }

    const a = r.waypoints[r.segIndex];
    const b = r.waypoints[r.segIndex + 1];
    const segLen = Math.max(0.01, a.distanceTo(b));
    const t = Math.min(1, r.segProgress / segLen);
    const curX = a.x + (b.x - a.x) * t + rightX * r.laneOffset;
    const curZ = a.z + (b.z - a.z) * t + rightZ * r.laneOffset;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);

    this._vehicleGroup.position.set(curX, 0.04, curZ);
    this._vehicleGroup.rotation.y = yaw;

    // Spin spoked Okada wheels authentically proportional to forward speed!
    if (this._rideWheels?.length) {
      const spin = r.mode.speed * speedMult * safeDt * 2.8;
      for (const w of this._rideWheels) w.rotation.x += spin;
    }

    // Keep player physics body & camera smoothly tracking the moving vehicle!
    if (this.player?.body) {
      this.player.body.position.set(curX, 1.0, curZ);
      this.player.body.velocity.set(0, 0, 0);
      this.player.position.set(curX, 0.4, curZ);
      // Smoothly orient third-person follow camera behind vehicle
      const targetCamYaw = yaw + Math.PI;
      let diff = ((targetCamYaw - this.player.cameraYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      this.player.cameraYaw += diff * Math.min(1, safeDt * 3.5);
    }

    // Update camera directly while riding so user sees the entire Lagos journey!
    if (this.renderer?.camera) {
      const camYaw = this.player.cameraYaw;
      const dist = r.mode.vehicleType === 'okada' ? 5.2 : 8.5;
      const camX = curX + Math.sin(camYaw) * dist;
      const camZ = curZ + Math.cos(camYaw) * dist;
      this.renderer.camera.position.lerp(new THREE.Vector3(camX, 3.6, camZ), Math.min(1, safeDt * 7));
      this.renderer.camera.lookAt(curX, 1.4, curZ);
    }

    const remEl = this._hudEl?.querySelector('#ride-rem-m');
    if (remEl) {
      remEl.textContent = `${Math.max(0, Math.round(r.totalDist - r.traveled))}m`;
    }
  }
}
