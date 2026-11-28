import * as THREE from 'three';

/**
 * MissionSystem.js
 * ---------------------------------------------------------------------------
 * Interactive GTA-style Lagos Hustle & Delivery Missions across all 10
 * authentic Lagos districts!
 *
 *   - Players tap "💼 Hustle" (or press J) to accept real Lagos side-hustles
 *     (Computer Village Express, Balogun Ankara VIP Run, Mile 12 Supply Run,
 *     Victoria Island Executive Courier).
 *   - Spawns a glowing 3D gold GTA-style waypoint beacon pillar & rotating
 *     ground ring at the active Pickup / Drop-off location!
 *   - Works seamlessly whether walking or riding a booked Okada / Danfo /
 *     Bolt / Uber — earning real Naira (₦), Street Cred & VIP Reputation
 *     toward unlocking Banana Island!
 */

export const LAGOS_MISSIONS = [
  {
    id: 'cv_express',
    icon: '📱',
    title: 'Computer Village Express',
    subtitle: 'Ikeja → Yaba Tejuosho',
    description: 'Pick up a sealed UK-used iPhone 16 Pro parcel at Computer Village and rush it to a tech client in Yaba Tejuosho.',
    pickup:  { name: 'Computer Village (Ikeja)', x:  -68, z: -272 },
    dropoff: { name: 'Tejuosho Market (Yaba)',   x:  -68, z:  -68 },
    rewardMoney: 30000,
    rewardStat: { key: 'streetCred', amount: 8, label: '+8 Street Cred' },
  },
  {
    id: 'balogun_ankara',
    icon: '🛍️',
    title: 'Balogun Ankara VIP Run',
    subtitle: 'Lagos Island → Lekki Phase 1',
    description: 'Collect luxury Hollandis Ankara & Swiss Lace bales from Balogun Madam and deliver to a Lekki Phase 1 boutique.',
    pickup:  { name: 'Balogun Market (Lagos Island)', x: -272, z:  102 },
    dropoff: { name: 'Lekki Phase 1 Boutique',        x:  -68, z:  136 },
    rewardMoney: 55000,
    rewardStat: { key: 'reputation', amount: 12, label: '+12 Reputation' },
  },
  {
    id: 'mile12_supply',
    icon: '🍅',
    title: 'Mile 12 Supply Hustle',
    subtitle: 'Mile 12 → Oshodi Motor Park',
    description: 'Help a Mile 12 wholesale food trader move fresh Jos tomato crates safely through Oshodi Go-Slow.',
    pickup:  { name: 'Mile 12 Food Market', x: 272, z: -170 },
    dropoff: { name: 'Oshodi Motor Park',   x: 136, z: -136 },
    rewardMoney: 25000,
    rewardStat: { key: 'streetCred', amount: 10, label: '+10 Street Cred' },
  },
  {
    id: 'vi_executive',
    icon: '👑',
    title: 'VI Executive Courier',
    subtitle: 'Victoria Island → Banana Island Gate',
    description: 'Deliver urgent legal & oil-and-gas contracts from a VI Glass Tower straight to the Banana Island VIP Gate Concierge.',
    pickup:  { name: 'Victoria Island Skyscraper',     x: -204, z: 204 },
    dropoff: { name: 'Banana Island North Gatehouse',  x:   68, z:  -4 },
    rewardMoney: 95000,
    rewardStat: { key: 'reputation', amount: 20, label: '+20 VIP Rep' },
  },
];

export default class MissionSystem {
  constructor(scene, player, playerState, { onNotify } = {}) {
    this.scene = scene;
    this.player = player;
    this.playerState = playerState;
    this.onNotify = onNotify || (() => {});

    this.activeMission = null; // { mission, stage: 'pickup' | 'dropoff' }
    this.completedIds = new Set();
    this._modalOpen = false;
    this._pulseT = 0;

    // 3D GTA-style Glowing Gold Waypoint Pillar + Ground Ring
    this._beacon = this._buildBeaconMesh();
    this._beacon.visible = false;
    scene.add(this._beacon);

    this._btn = null;
    this._tracker = null;
    this._modal = null;
    this._toast = null;
    this._toastTimer = null;
    this._buildUI();
  }

  _buildBeaconMesh() {
    const g = new THREE.Group();
    g.name = 'mission_waypoint_beacon';

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.4, 0.18, 8, 28),
      new THREE.MeshStandardMaterial({
        color: '#FFD700',
        emissive: '#FFC107',
        emissiveIntensity: 1.8,
        roughness: 0.25,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.22;
    g.add(ring);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.9, 55, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#FFD700',
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.y = 27.5;
    g.add(beam);

    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.65, 0),
      new THREE.MeshStandardMaterial({
        color: '#FFF176',
        emissive: '#FFD600',
        emissiveIntensity: 2.0,
        roughness: 0.2,
      })
    );
    diamond.position.y = 2.6;
    g.add(diamond);

    g.userData = { ring, diamond };
    return g;
  }

  _buildUI() {
    if (typeof document === 'undefined') return;

    // 1. Compact "💼 Hustle" action button (cleanly positioned below top-right HUD)
    const btn = document.createElement('button');
    btn.id = 'lagos-hustle-btn';
    btn.type = 'button';
    btn.textContent = '💼 Hustle';
    Object.assign(btn.style, {
      position: 'fixed',
      top: '90px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '1850',
      padding: '5px 13px',
      borderRadius: '999px',
      border: '1px solid rgba(255, 215, 0, 0.55)',
      background: 'rgba(12, 18, 30, 0.84)',
      color: '#FFD700',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '11.5px',
      fontWeight: '800',
      cursor: 'pointer',
      boxShadow: '0 4px 14px rgba(0,0,0,0.4)',
    });
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleModal();
    });
    document.body.appendChild(btn);
    this._btn = btn;

    // 2. Live Active Mission Objective Pill
    const tracker = document.createElement('div');
    tracker.id = 'lagos-mission-tracker';
    Object.assign(tracker.style, {
      position: 'fixed',
      top: '124px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '1840',
      display: 'none',
      padding: '6px 12px',
      borderRadius: '10px',
      border: '1px solid rgba(255, 215, 0, 0.5)',
      background: 'rgba(10, 14, 24, 0.88)',
      color: '#f8fafc',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '11.5px',
      textAlign: 'center',
      maxWidth: 'min(340px, 86vw)',
      boxShadow: '0 6px 20px rgba(0,0,0,0.45)',
      pointerEvents: 'none',
    });
    document.body.appendChild(tracker);
    this._tracker = tracker;

    // 3. Mission Complete / Stage Toast
    const toast = document.createElement('div');
    toast.id = 'lagos-mission-toast';
    Object.assign(toast.style, {
      position: 'fixed',
      top: '168px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '2100',
      padding: '10px 16px',
      borderRadius: '12px',
      border: '1px solid #FFD700',
      background: 'rgba(8, 22, 16, 0.94)',
      color: '#fff',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '12.5px',
      fontWeight: '700',
      textAlign: 'center',
      opacity: '0',
      pointerEvents: 'none',
      transition: 'opacity 0.3s ease',
      boxShadow: '0 8px 28px rgba(0,0,0,0.55)',
    });
    document.body.appendChild(toast);
    this._toast = toast;

    // 4. Mission Board Modal
    const modal = document.createElement('div');
    modal.id = 'lagos-mission-modal';
    Object.assign(modal.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2600',
      display: 'none',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(4, 8, 18, 0.72)',
      backdropFilter: 'blur(6px)',
      padding: '14px',
    });
    modal.addEventListener('click', (e) => {
      if (e.target === modal) this.closeModal();
    });
    document.body.appendChild(modal);
    this._modal = modal;

    window.addEventListener('keydown', (e) => {
      if (e.key === 'j' || e.key === 'J') {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea') return;
        this.toggleModal();
      } else if (e.key === 'Escape' && this._modalOpen) {
        this.closeModal();
      }
    });
  }

  showToast(text) {
    if (!this._toast) return;
    this._toast.textContent = text;
    this._toast.style.opacity = '1';
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      if (this._toast) this._toast.style.opacity = '0';
    }, 3400);
  }

  startMission(missionId) {
    const m = LAGOS_MISSIONS.find((x) => x.id === missionId);
    if (!m) return false;
    this.activeMission = { mission: m, stage: 'pickup' };
    this._placeBeacon(m.pickup.x, m.pickup.z);
    if (this._tracker) this._tracker.style.display = 'block';
    this.closeModal();
    this.showToast(`${m.icon} Started: ${m.title} — Head to ${m.pickup.name}!`);
    this._syncTracker(0);
    return true;
  }

  cancelMission() {
    if (!this.activeMission) return;
    this.activeMission = null;
    this._beacon.visible = false;
    if (this._tracker) this._tracker.style.display = 'none';
    this.showToast('💼 Hustle cancelled.');
  }

  _placeBeacon(x, z) {
    this._beacon.position.set(x, 0.04, z);
    this._beacon.visible = true;
  }

  _renderModal() {
    if (!this._modal) return;
    this._modal.innerHTML = '';
    const card = document.createElement('div');
    Object.assign(card.style, {
      width: 'min(540px, 95vw)',
      maxHeight: '84vh',
      overflowY: 'auto',
      borderRadius: '14px',
      border: '1px solid rgba(255, 215, 0, 0.45)',
      background: 'rgba(11, 16, 28, 0.96)',
      color: '#f8fafc',
      padding: '14px 16px',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      boxShadow: '0 14px 44px rgba(0,0,0,0.6)',
    });

    const header = document.createElement('div');
    header.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <div>
          <div style="font-size:15px;font-weight:900;color:#FFD700">💼 LAGOS HUSTLE BOARD</div>
          <div style="font-size:11px;color:#9eb0cc">Complete real Lagos deliveries on foot or by Okada/Danfo/Bolt/Uber to earn Naira & VIP Rep!</div>
        </div>
        <button id="hustle-close-btn" type="button" style="background:rgba(255,255,255,0.1);border:none;color:#fff;border-radius:8px;padding:6px 10px;font-weight:800;cursor:pointer">✕</button>
      </div>
    `;
    card.appendChild(header);

    const list = document.createElement('div');
    Object.assign(list.style, { display: 'flex', flexDirection: 'column', gap: '9px' });

    for (const m of LAGOS_MISSIONS) {
      const isActive = this.activeMission?.mission.id === m.id;
      const done = this.completedIds.has(m.id);
      const row = document.createElement('div');
      Object.assign(row.style, {
        borderRadius: '10px',
        padding: '10px 12px',
        border: isActive ? '2px solid #FFD700' : '1px solid rgba(255,255,255,0.14)',
        background: isActive ? 'rgba(255, 215, 0, 0.12)' : 'rgba(255,255,255,0.04)',
      });
      row.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <div style="font-size:13px;font-weight:800;color:#fff">${m.icon} ${m.title} ${done ? '✅' : ''}</div>
          <div style="font-size:12px;font-weight:800;color:#4caf50">₦${m.rewardMoney.toLocaleString()}</div>
        </div>
        <div style="font-size:11px;color:#FFD700;margin-top:2px">${m.subtitle} · ${m.rewardStat.label}</div>
        <div style="font-size:11px;color:#b8c7df;margin:5px 0 8px">${m.description}</div>
        <div style="display:flex;gap:8px">
          <button data-mission="${m.id}" type="button" style="
            padding:6px 12px;border-radius:8px;border:none;font-weight:800;font-size:11.5px;cursor:pointer;
            background:${isActive ? '#d32f2f' : '#008751'};color:#fff;
          ">${isActive ? 'Cancel Active Hustle' : (done ? 'Replay Hustle' : 'Accept Hustle')}</button>
        </div>
      `;
      const actionBtn = row.querySelector('button[data-mission]');
      actionBtn.addEventListener('click', () => {
        if (isActive) {
          this.cancelMission();
          this._renderModal();
        } else {
          this.startMission(m.id);
        }
      });
      list.appendChild(row);
    }

    card.appendChild(list);
    this._modal.appendChild(card);
    card.querySelector('#hustle-close-btn')?.addEventListener('click', () => this.closeModal());
  }

  toggleModal() {
    if (this._modalOpen) this.closeModal();
    else this.openModal();
  }

  openModal() {
    this._modalOpen = true;
    if (document.pointerLockElement) document.exitPointerLock?.();
    this._renderModal();
    if (this._modal) this._modal.style.display = 'flex';
  }

  closeModal() {
    this._modalOpen = false;
    if (this._modal) this._modal.style.display = 'none';
  }

  _syncTracker(dist) {
    if (!this._tracker || !this.activeMission) return;
    const { mission, stage } = this.activeMission;
    const target = stage === 'pickup' ? mission.pickup : mission.dropoff;
    const tag = stage === 'pickup' ? '📦 PICKUP' : '🏁 DROP-OFF';
    this._tracker.innerHTML = `<b style="color:#FFD700">${mission.icon} ${tag}:</b> ${target.name} · <b>${Math.round(dist)}m</b>`;
  }

  update(dt, playerPos) {
    if (!this.activeMission || !playerPos) return;
    this._pulseT += dt;

    // Spin floating GTA gold diamond & pulse beacon ring
    const { ring, diamond } = this._beacon.userData;
    if (diamond) {
      diamond.rotation.y += dt * 2.2;
      diamond.position.y = 2.6 + Math.sin(this._pulseT * 3.0) * 0.35;
    }
    if (ring) {
      const s = 1 + Math.sin(this._pulseT * 4.0) * 0.1;
      ring.scale.set(s, s, 1);
    }

    const { mission, stage } = this.activeMission;
    const target = stage === 'pickup' ? mission.pickup : mission.dropoff;
    const dist = Math.hypot(playerPos.x - target.x, playerPos.z - target.z);
    this._syncTracker(dist);

    // Trigger generous 12m radius so riding right past on Okada/Uber/Danfo or walking up completes smoothly!
    if (dist <= 12.0) {
      if (stage === 'pickup') {
        this.activeMission.stage = 'dropoff';
        this._placeBeacon(mission.dropoff.x, mission.dropoff.z);
        this.showToast(`✅ Picked up! Now deliver to ${mission.dropoff.name}!`);
      } else {
        // MISSION COMPLETE — Pay real Naira + Reputation / Street Cred!
        this.playerState?.earn?.(mission.rewardMoney);
        if (mission.rewardStat && this.playerState?.getStat && this.playerState?.setStat) {
          const cur = this.playerState.getStat(mission.rewardStat.key) ?? 0;
          this.playerState.setStat(mission.rewardStat.key, Math.min(100, cur + mission.rewardStat.amount));
        }
        this.completedIds.add(mission.id);
        this.activeMission = null;
        this._beacon.visible = false;
        if (this._tracker) this._tracker.style.display = 'none';
        this.showToast(
          `🎉 HUSTLE COMPLETE! +₦${mission.rewardMoney.toLocaleString()} & ${mission.rewardStat.label}`
        );
        this.onNotify(mission);
      }
    }
  }
}
