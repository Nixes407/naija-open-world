import * as THREE from 'three';
import assets from '../core/AssetManager.js';
import { buildLagosOkada } from '../world/OkadaBuilder.js';
import { getRegionAt, hasBananaIslandAccess } from '../world/LagosRegions.js';

/**
 * DrivingAndPoliceSystem.js (Feature #3)
 * ---------------------------------------------------------------------------
 * 1. PLAYER-DRIVABLE LAGOS VEHICLES (Free Driving on Mobile & Desktop!):
 *    - Free starter street sedan parked near spawn + Buy & Summon your own
 *      Bajaj Okada, Yellow Danfo, Silver Sedan, or Lekki Luxury SUV!
 *    - Real-time WASD + Mobile touch Gas/Brake/Left/Right pedals + Exit btn.
 *    - Solid collision checks against buildings, Banana Island locked gates,
 *      AND live traffic vehicles (ZERO driving through cars!).
 *
 * 2. LASTMA & NIGERIA POLICE FORCE (NPF) WANTED SYSTEM (★ to ★★★):
 *    - Triggered by driving an Okada into LASG Island banned zones (VI/Lekki/
 *      Banana Island), ramming Lagos traffic cars, or speeding past junctions.
 *    - Flashing red/blue LASTMA/NPF alert bar with "Pay Fine" option or
 *      cooldown escape timer!
 */

export const DEALERSHIP_VEHICLES = [
  { id: 'my_okada', name: 'Bajaj Boxer 125 Okada',  icon: '🏍️', price: 180000,  type: 'okada', model: null,         variant: null,     scale: 1.0,  maxSpeed: 24, accel: 18, turnRate: 2.8 },
  { id: 'my_danfo', name: 'Yellow Lagos Danfo Bus', icon: '🚌', price: 650000,  type: 'danfo', model: 'van',        variant: 'danfo',  scale: 1.66, maxSpeed: 21, accel: 13, turnRate: 2.1 },
  { id: 'my_sedan', name: 'Lagos Executive Sedan',  icon: '🚗', price: 1400000, type: 'sedan', model: 'sedan',      variant: 'silver', scale: 1.58, maxSpeed: 28, accel: 17, turnRate: 2.4 },
  { id: 'my_suv',   name: 'Lekki VIP Luxury SUV',   icon: '🚙', price: 4200000, type: 'suv',   model: 'suv-luxury', variant: 'black',  scale: 1.64, maxSpeed: 31, accel: 19, turnRate: 2.3 },
];

export default class DrivingAndPoliceSystem {
  constructor({ scene, player, playerState, renderer, worldBuilder, trafficAndCrowds, transportSystem, onToast }) {
    this.scene = scene;
    this.player = player;
    this.playerState = playerState;
    this.renderer = renderer;
    this.worldBuilder = worldBuilder;
    this.trafficAndCrowds = trafficAndCrowds;
    this.transportSystem = transportSystem;
    this.onToast = onToast || (() => {});

    this._group = new THREE.Group();
    this._group.name = 'player_drivable_vehicles';
    scene.add(this._group);

    this.vehicles = [];
    this.activeVehicle = null;
    this._nearVehicle = null;
    this._modalOpen = false;

    // Input state (keyboard + mobile driving touch pedals!)
    this._keys = { fwd: false, rev: false, left: false, right: false, brake: false };

    // LASTMA / NPF Police Wanted System
    this.wantedStars = 0;
    this._wantedCooldown = 0;
    this._policeFlashT = 0;
    this._lastCrimeTime = -10000;

    this._spawnStarterVehicles();
    this._buildUI();
    this._bindKeyboard();
  }

  isDriving() {
    return Boolean(this.activeVehicle);
  }

  getActiveVehiclePosition() {
    return this.activeVehicle ? this.activeVehicle.group.position : null;
  }

  _spawnDrivableMesh(spec, x, z, yaw = 0) {
    const holder = new THREE.Group();
    holder.position.set(x, 0.04, z);
    holder.rotation.y = yaw;
    let wheels = [];

    if (spec.type === 'okada') {
      const ok = buildLagosOkada({ color: '#c62828', includeRider: true, includePassenger: false });
      wheels = ok.wheels;
      holder.add(ok.group);
    } else {
      const placeholder = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 1.3, 4.1),
        new THREE.MeshStandardMaterial({ color: spec.variant === 'danfo' ? '#F5B800' : '#9EA7B0', roughness: 0.4 })
      );
      placeholder.position.y = 0.72;
      holder.add(placeholder);

      assets.loadVehicle(spec.model, spec.variant).then((car) => {
        if (!holder.parent) return;
        holder.remove(placeholder);
        car.scale.setScalar(spec.scale);
        const box = new THREE.Box3().setFromObject(car);
        car.position.y -= box.min.y;
        car.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
        holder.add(car);
      }).catch(() => {});
    }

    this._group.add(holder);
    const v = {
      spec,
      group: holder,
      wheels,
      speed: 0,
      yaw,
      radius: spec.type === 'okada' ? 1.1 : 2.15,
    };
    this.vehicles.push(v);
    return v;
  }

  _spawnStarterVehicles() {
    // 1. Free Starter Street Sedan right on the central spine near spawn so you can drive immediately!
    this._spawnDrivableMesh(
      { ...DEALERSHIP_VEHICLES[2], id: 'starter_sedan', name: 'Street Lagos Sedan (Free Drive)' },
      6, -54, Math.PI
    );
    // 2. Free Test Okada parked beside Oshodi Motor Park!
    this._spawnDrivableMesh(
      { ...DEALERSHIP_VEHICLES[0], id: 'oshodi_okada', name: 'Oshodi Bajaj Okada (Free Drive)' },
      130, -132, 0
    );
  }

  enterVehicle(v) {
    if (!v || this.activeVehicle || this.transportSystem?.isRiding?.()) return false;
    this.activeVehicle = v;
    v.speed = 0;

    if (this.player?.mesh) this.player.mesh.visible = false;
    if (this.player?.body) {
      this.player.body.velocity.set(0, 0, 0);
      this.player.body.collisionResponse = false;
    }
    if (this._drivePad) this._drivePad.style.display = 'flex';
    if (this._enterBtn) this._enterBtn.style.display = 'none';
    this.onToast(`🔑 Driving ${v.spec.name}! WASD or touch pedals · F / Exit to hop out.`);
    return true;
  }

  exitVehicle() {
    if (!this.activeVehicle) return;
    const v = this.activeVehicle;
    v.speed = 0;
    const sideX = v.group.position.x + Math.cos(v.yaw) * 2.4;
    const sideZ = v.group.position.z - Math.sin(v.yaw) * 2.4;

    if (this.player?.body) {
      this.player.body.collisionResponse = true;
      this.player.setPosition(sideX, 0.25, sideZ);
    }
    if (this.player?.mesh) this.player.mesh.visible = true;

    this.activeVehicle = null;
    this._keys = { fwd: false, rev: false, left: false, right: false, brake: false };
    if (this._drivePad) this._drivePad.style.display = 'none';
  }

  addWantedStar(reason) {
    const now = performance.now();
    if (now - this._lastCrimeTime < 4500) return;
    this._lastCrimeTime = now;
    this.wantedStars = Math.min(3, this.wantedStars + 1);
    this._wantedCooldown = 22;
    this.playerState?.set?.('wantedStars', this.wantedStars);
    this._syncWantedHUD();
    this.onToast(`🚨 LASTMA / NPF ALERT (${'★'.repeat(this.wantedStars)}): ${reason}`);
  }

  payFine() {
    if (this.wantedStars <= 0) return false;
    const fine = this.wantedStars * 5000;
    if (!this.playerState?.canAfford(fine)) {
      this.onToast(`❌ Need ₦${fine.toLocaleString()} to settle LASTMA fine — keep driving to cool down!`);
      return false;
    }
    this.playerState.spend(fine);
    this.wantedStars = 0;
    this._wantedCooldown = 0;
    this.playerState.set('wantedStars', 0);
    this._syncWantedHUD();
    this.onToast(`👮 Paid ₦${fine.toLocaleString()} LASTMA / NPF fine — Wanted level cleared!`);
    return true;
  }

  buyAndSummon(spec) {
    const owned = [...(this.playerState?.get?.('ownedVehicles') || [])];
    const alreadyOwned = owned.includes(spec.id);
    if (!alreadyOwned) {
      if (!this.playerState?.canAfford(spec.price)) {
        this.onToast(`❌ Need ₦${spec.price.toLocaleString()} to buy ${spec.name}!`);
        return false;
      }
      this.playerState.spend(spec.price);
      owned.push(spec.id);
      this.playerState.set('ownedVehicles', owned);
      this.playerState.modStat('reputation', spec.price >= 1e6 ? 12 : 4);
      this.playerState.saveLocal();
    }

    // Summon cleanly 5m in front of the player!
    const px = this.player?.position?.x ?? 0;
    const pz = this.player?.position?.z ?? 0;
    const yaw = this.player?.cameraYaw ?? 0;
    const sx = px - Math.sin(yaw) * 5.0;
    const sz = pz - Math.cos(yaw) * 5.0;
    const existing = this.vehicles.find((v) => v.spec.id === spec.id);
    if (existing) {
      existing.group.position.set(sx, 0.04, sz);
      existing.yaw = yaw;
      existing.group.rotation.y = yaw;
    } else {
      this._spawnDrivableMesh(spec, sx, sz, yaw);
    }
    this.closeGarageModal();
    this.onToast(`🚗 ${spec.name} delivered right beside you — tap Enter Vehicle (F) to drive!`);
    return true;
  }

  _bindKeyboard() {
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', (e) => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      const k = e.key.toLowerCase();
      if (k === 'f') {
        if (this.activeVehicle) this.exitVehicle();
        else if (this._nearVehicle) this.enterVehicle(this._nearVehicle);
      }
      if (!this.activeVehicle) return;
      if (k === 'w' || k === 'arrowup') this._keys.fwd = true;
      if (k === 's' || k === 'arrowdown') this._keys.rev = true;
      if (k === 'a' || k === 'arrowleft') this._keys.left = true;
      if (k === 'd' || k === 'arrowright') this._keys.right = true;
      if (k === ' ') this._keys.brake = true;
    });
    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') this._keys.fwd = false;
      if (k === 's' || k === 'arrowdown') this._keys.rev = false;
      if (k === 'a' || k === 'arrowleft') this._keys.left = false;
      if (k === 'd' || k === 'arrowright') this._keys.right = false;
      if (k === ' ') this._keys.brake = false;
    });
  }

  _buildUI() {
    if (typeof document === 'undefined') return;

    // 1. Compact "🚗 Garage" Button (top-right side of Jobs pill)
    const gBtn = document.createElement('button');
    gBtn.id = 'lagos-garage-btn';
    gBtn.type = 'button';
    gBtn.textContent = '▸ Cars';
    Object.assign(gBtn.style, {
      position: 'fixed',
      top: '90px',
      left: 'calc(50% + 92px)',
      transform: 'translateX(-50%)',
      zIndex: '1850',
      padding: '5px 11px',
      borderRadius: '999px',
      border: '1px solid rgba(41, 182, 246, 0.55)',
      background: 'rgba(12, 18, 30, 0.84)',
      color: '#4fc3f7',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '11.5px',
      fontWeight: '800',
      cursor: 'pointer',
      boxShadow: '0 4px 14px rgba(0,0,0,0.4)',
    });
    gBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openGarageModal();
    });
    document.body.appendChild(gBtn);

    // 2. Proximity "🔑 Drive [Vehicle] (F)" Button
    const enterBtn = document.createElement('button');
    enterBtn.id = 'lagos-enter-car-btn';
    enterBtn.type = 'button';
    Object.assign(enterBtn.style, {
      position: 'fixed',
      bottom: '84px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '1960',
      display: 'none',
      padding: '9px 18px',
      borderRadius: '999px',
      border: '2px solid #FFD700',
      background: 'rgba(16, 22, 34, 0.94)',
      color: '#FFD700',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '12.5px',
      fontWeight: '800',
      cursor: 'pointer',
      boxShadow: '0 6px 22px rgba(0,0,0,0.5)',
    });
    enterBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this._nearVehicle) this.enterVehicle(this._nearVehicle);
    });
    document.body.appendChild(enterBtn);
    this._enterBtn = enterBtn;

    // 3. Dedicated Mobile/Touch Driving Controls Pad (shows ONLY while driving!)
    const pad = document.createElement('div');
    pad.id = 'lagos-drive-controls';
    Object.assign(pad.style, {
      position: 'fixed',
      left: '14px',
      right: '14px',
      bottom: '18px',
      zIndex: '2050',
      display: 'none',
      justifyContent: 'space-between',
      alignItems: 'flex-end',
      pointerEvents: 'none',
    });

    const mkPedal = (label, key, bg) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      Object.assign(b.style, {
        width: '64px', height: '56px', borderRadius: '14px',
        border: '1px solid rgba(255,255,255,0.35)', background: bg,
        color: '#fff', fontWeight: '900', fontSize: '15px',
        pointerEvents: 'auto', touchAction: 'none', userSelect: 'none',
      });
      const down = (ev) => { ev.preventDefault(); this._keys[key] = true; };
      const up   = (ev) => { ev.preventDefault(); this._keys[key] = false; };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', up);
      return b;
    };

    const leftGrp = document.createElement('div');
    Object.assign(leftGrp.style, { display: 'flex', gap: '8px' });
    leftGrp.appendChild(mkPedal('◀', 'left', 'rgba(15,23,42,0.82)'));
    leftGrp.appendChild(mkPedal('▶', 'right', 'rgba(15,23,42,0.82)'));

    const midGrp = document.createElement('div');
    Object.assign(midGrp.style, { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' });
    const speedBadge = document.createElement('div');
    speedBadge.id = 'lagos-drive-speed';
    speedBadge.textContent = '0 km/h';
    Object.assign(speedBadge.style, {
      padding: '4px 10px', borderRadius: '8px', background: 'rgba(10,14,24,0.85)',
      color: '#FFD700', fontWeight: '800', fontSize: '12px', fontFamily: 'monospace',
    });
    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.textContent = '🚪 Exit (F)';
    Object.assign(exitBtn.style, {
      padding: '7px 14px', borderRadius: '999px', border: '1px solid #ff5252',
      background: 'rgba(183,28,28,0.9)', color: '#fff', fontWeight: '800', fontSize: '11.5px',
      pointerEvents: 'auto', cursor: 'pointer',
    });
    exitBtn.addEventListener('click', () => this.exitVehicle());
    midGrp.appendChild(speedBadge);
    midGrp.appendChild(exitBtn);

    const rightGrp = document.createElement('div');
    Object.assign(rightGrp.style, { display: 'flex', gap: '8px' });
    rightGrp.appendChild(mkPedal('REV', 'rev', 'rgba(183,28,28,0.82)'));
    rightGrp.appendChild(mkPedal('GAS', 'fwd', 'rgba(0,135,81,0.88)'));

    pad.appendChild(leftGrp);
    pad.appendChild(midGrp);
    pad.appendChild(rightGrp);
    document.body.appendChild(pad);
    this._drivePad = pad;
    this._speedBadge = speedBadge;

    // 4. LASTMA / NPF Police Wanted Stars Banner
    const wHud = document.createElement('div');
    wHud.id = 'lagos-police-wanted';
    Object.assign(wHud.style, {
      position: 'fixed',
      top: '158px',
      right: '12px',
      zIndex: '2060',
      display: 'none',
      flexDirection: 'column',
      alignItems: 'flex-end',
      gap: '5px',
      padding: '8px 11px',
      borderRadius: '10px',
      border: '2px solid #ff1744',
      background: 'rgba(15, 10, 28, 0.92)',
      color: '#fff',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '12px',
      fontWeight: '800',
    });
    wHud.innerHTML = `
      <div id="wanted-stars-text" style="color:#FFD700;font-size:14px;letter-spacing:2px">★</div>
      <div style="font-size:10px;color:#90caf9">🚨 LASTMA / NPF PURSUIT</div>
      <button id="pay-fine-btn" type="button" style="padding:5px 10px;border-radius:7px;border:none;background:#008751;color:#fff;font-weight:800;font-size:11px;cursor:pointer">👮 Pay Fine</button>
    `;
    wHud.querySelector('#pay-fine-btn')?.addEventListener('click', () => this.payFine());
    document.body.appendChild(wHud);
    this._wantedHud = wHud;

    // 5. Lagos Dealership / Garage Modal
    const modal = document.createElement('div');
    modal.id = 'lagos-garage-modal';
    Object.assign(modal.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2640',
      display: 'none',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(4, 8, 18, 0.74)',
      backdropFilter: 'blur(6px)',
      padding: '14px',
    });
    modal.addEventListener('click', (e) => {
      if (e.target === modal) this.closeGarageModal();
    });
    document.body.appendChild(modal);
    this._modal = modal;
  }

  _syncWantedHUD() {
    if (!this._wantedHud) return;
    if (this.wantedStars <= 0) {
      this._wantedHud.style.display = 'none';
      return;
    }
    this._wantedHud.style.display = 'flex';
    const st = this._wantedHud.querySelector('#wanted-stars-text');
    if (st) st.textContent = '★'.repeat(this.wantedStars) + '☆'.repeat(3 - this.wantedStars);
    const btn = this._wantedHud.querySelector('#pay-fine-btn');
    if (btn) btn.textContent = `👮 Pay ₦${(this.wantedStars * 5000).toLocaleString()} Fine`;
  }

  openGarageModal() {
    if (!this._modal) return;
    this._modalOpen = true;
    if (document.pointerLockElement) document.exitPointerLock?.();

    const owned = this.playerState?.get?.('ownedVehicles') || [];
    const cash = Math.round(this.playerState?.money ?? 0);

    this._modal.innerHTML = '';
    const card = document.createElement('div');
    Object.assign(card.style, {
      width: 'min(500px, 95vw)',
      maxHeight: '84vh',
      overflowY: 'auto',
      borderRadius: '14px',
      border: '1px solid rgba(41, 182, 246, 0.5)',
      background: 'rgba(11, 16, 28, 0.97)',
      color: '#f8fafc',
      padding: '15px 16px',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      boxShadow: '0 16px 46px rgba(0,0,0,0.65)',
    });
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <div>
          <div style="font-size:15px;font-weight:900;color:#4fc3f7">🚗 LAGOS CAR DEALERSHIP & GARAGE</div>
          <div style="font-size:11px;color:#9eb0cc">Buy & summon your own Lagos ride — or walk up to any parked car & tap Drive (F)! Cash: <b>₦${cash.toLocaleString()}</b></div>
        </div>
        <button id="gar-close" type="button" style="background:rgba(255,255,255,0.1);border:none;color:#fff;border-radius:8px;padding:6px 10px;font-weight:800;cursor:pointer">✕</button>
      </div>
    `;

    const list = document.createElement('div');
    Object.assign(list.style, { display: 'flex', flexDirection: 'column', gap: '8px' });
    for (const v of DEALERSHIP_VEHICLES) {
      const isOwned = owned.includes(v.id);
      const row = document.createElement('div');
      Object.assign(row.style, {
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px',
        padding: '10px 12px', borderRadius: '10px', background: 'rgba(255,255,255,0.05)',
        border: isOwned ? '1px solid #00e676' : '1px solid rgba(255,255,255,0.12)',
      });
      row.innerHTML = `
        <div>
          <div style="font-size:13px;font-weight:800">${v.icon} ${v.name}</div>
          <div style="font-size:10.5px;color:#9eb0cc">Top Speed: ${Math.round(v.maxSpeed * 3.6)} km/h ${v.type === 'okada' ? '· ⚠️ Banned on Island (LASTMA!)' : ''}</div>
        </div>
        <button type="button" style="padding:7px 12px;border-radius:8px;border:none;background:${isOwned ? '#1565c0' : '#008751'};color:#fff;font-weight:800;font-size:11.5px;cursor:pointer;white-space:nowrap">
          ${isOwned ? '📍 Summon' : `₦${v.price.toLocaleString()}`}
        </button>
      `;
      row.querySelector('button').addEventListener('click', () => this.buyAndSummon(v));
      list.appendChild(row);
    }

    card.appendChild(list);
    this._modal.appendChild(card);
    this._modal.style.display = 'flex';
    card.querySelector('#gar-close')?.addEventListener('click', () => this.closeGarageModal());
  }

  closeGarageModal() {
    this._modalOpen = false;
    if (this._modal) this._modal.style.display = 'none';
  }

  _hitsCollider(nx, nz, radius) {
    // 1. World border bounds
    if (Math.abs(nx) > 610 || Math.abs(nz) > 610) return { hit: true, kind: 'border' };

    // 2. Buildings & perimeter walls
    if (this.worldBuilder?.buildingData) {
      for (const b of this.worldBuilder.buildingData) {
        if (Math.abs(nx - b.x) < b.w / 2 + radius && Math.abs(nz - b.z) < b.d / 2 + radius) {
          return { hit: true, kind: 'building' };
        }
      }
    }

    // 3. Locked Banana Island Gates
    if (!hasBananaIslandAccess(this.playerState) && this.worldBuilder?.estateGateBlockers) {
      for (const g of this.worldBuilder.estateGateBlockers) {
        const halfX = Math.abs(g.rotY) > 0.5 ? g.d / 2 : g.w / 2;
        const halfZ = Math.abs(g.rotY) > 0.5 ? g.w / 2 : g.d / 2;
        if (Math.abs(nx - g.x) < halfX + radius && Math.abs(nz - g.z) < halfZ + radius) {
          return { hit: true, kind: 'gate' };
        }
      }
    }

    // 4. Live Lagos Traffic Vehicles (ZERO driving through traffic cars!)
    if (this.trafficAndCrowds?.getVehicleObstacles) {
      for (const obs of this.trafficAndCrowds.getVehicleObstacles()) {
        const minDist = radius + obs.radius;
        if ((nx - obs.x) ** 2 + (nz - obs.z) ** 2 < minDist * minDist) {
          return { hit: true, kind: 'traffic' };
        }
      }
    }
    return { hit: false };
  }

  update(dt) {
    const safeDt = Math.min(dt, 0.05);

    // 1. Wanted Stars Police Siren Flash & Cooldown
    if (this.wantedStars > 0) {
      this._policeFlashT += safeDt * 6;
      if (this._wantedHud) {
        this._wantedHud.style.borderColor = Math.sin(this._policeFlashT) > 0 ? '#ff1744' : '#2979ff';
      }
      this._wantedCooldown -= safeDt;
      if (this._wantedCooldown <= 0) {
        this.wantedStars = Math.max(0, this.wantedStars - 1);
        this._wantedCooldown = this.wantedStars > 0 ? 18 : 0;
        this.playerState?.set?.('wantedStars', this.wantedStars);
        this._syncWantedHUD();
        if (this.wantedStars === 0) this.onToast('✅ Escaped LASTMA / NPF heat!');
      }
    }

    // 2. When walking on foot: check proximity to enter any drivable vehicle!
    if (!this.activeVehicle) {
      if (this.transportSystem?.isRiding?.()) {
        if (this._enterBtn) this._enterBtn.style.display = 'none';
        return;
      }
      const p = this.player?.position;
      let closest = null;
      let bestD = 5.5;
      if (p) {
        for (const v of this.vehicles) {
          const d = Math.hypot(p.x - v.group.position.x, p.z - v.group.position.z);
          if (d < bestD) { bestD = d; closest = v; }
        }
      }
      this._nearVehicle = closest;
      if (this._enterBtn) {
        if (closest && !this._modalOpen) {
          this._enterBtn.textContent = `🔑 Drive ${closest.spec.name} [F]`;
          this._enterBtn.style.display = 'block';
        } else {
          this._enterBtn.style.display = 'none';
        }
      }
      return;
    }

    // 3. Active Driving Physics & Camera Follow!
    const v = this.activeVehicle;
    const spec = v.spec;
    const throttle = (this._keys.fwd ? 1 : 0) - (this._keys.rev ? 1 : 0);
    const steer = (this._keys.left ? 1 : 0) - (this._keys.right ? 1 : 0);

    if (this._keys.brake) {
      v.speed *= Math.max(0, 1 - safeDt * 7.5);
    } else if (throttle !== 0) {
      v.speed += throttle * spec.accel * safeDt;
    } else {
      v.speed *= Math.max(0, 1 - safeDt * 2.2);
    }
    v.speed = Math.max(-spec.maxSpeed * 0.45, Math.min(spec.maxSpeed, v.speed));

    if (Math.abs(v.speed) > 0.35) {
      const dirSign = v.speed >= 0 ? 1 : -1;
      v.yaw += steer * spec.turnRate * dirSign * Math.min(1, Math.abs(v.speed) / 8) * safeDt;
    }

    const curX = v.group.position.x;
    const curZ = v.group.position.z;
    const nx = curX + Math.sin(v.yaw) * v.speed * safeDt;
    const nz = curZ + Math.cos(v.yaw) * v.speed * safeDt;

    const col = this._hitsCollider(nx, nz, v.radius);
    if (!col.hit) {
      v.group.position.set(nx, 0.04, nz);
    } else {
      if (col.kind === 'traffic' && Math.abs(v.speed) > 7.5) {
        this.addWantedStar('Hit Lagos Traffic Vehicle!');
      } else if (col.kind === 'gate') {
        this.onToast('🚧 Banana Island Security Gate Locked — Clearance Required!');
      }
      v.speed = -v.speed * 0.25;
    }
    v.group.rotation.y = v.yaw;

    // Spin Okada wheels smoothly
    if (v.wheels?.length) {
      for (const w of v.wheels) w.rotation.x += v.speed * safeDt * 2.8;
    }

    // Check LASG Okada Island Ban (VI / Lekki / Banana Island) -> triggers LASTMA Wanted Star!
    const reg = getRegionAt(v.group.position.x, v.group.position.z);
    if (spec.type === 'okada' && (reg.id === 'vi' || reg.id === 'lekki' || reg.id === 'banana_island')) {
      this.addWantedStar(`Okada Banned in ${reg.name} (LASG Taskforce)!`);
    }

    // Sync hidden player body & third-person chase camera behind driven car!
    if (this.player?.body) {
      this.player.body.position.set(v.group.position.x, 1.0, v.group.position.z);
      this.player.body.velocity.set(0, 0, 0);
      this.player.position.set(v.group.position.x, 0.4, v.group.position.z);
      this.player.cameraYaw = v.yaw + Math.PI;
    }
    if (this.renderer?.camera) {
      const dist = spec.type === 'okada' ? 5.6 : 8.6;
      const camX = v.group.position.x - Math.sin(v.yaw) * dist;
      const camZ = v.group.position.z - Math.cos(v.yaw) * dist;
      this.renderer.camera.position.lerp(new THREE.Vector3(camX, 3.8, camZ), Math.min(1, safeDt * 7.5));
      this.renderer.camera.lookAt(v.group.position.x, 1.4, v.group.position.z);
    }
    if (this._speedBadge) {
      this._speedBadge.textContent = `${Math.round(Math.abs(v.speed) * 3.6)} km/h`;
    }
  }
}
