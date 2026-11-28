import * as THREE from 'three';
import assets from '../core/AssetManager.js';

/**
 * MissionSystem.js
 * ---------------------------------------------------------------------------
 * NPC-Driven, Stat-Gated Lagos Jobs & Hustles (True Open-World RPG/GTA Flow!):
 *
 *   - Jobs & Hustles can ONLY be started by physically visiting & speaking to
 *     specific rigged 3D Lagos NPC Bosses in their home districts AND meeting
 *     their minimum stat requirements (Credit Score, Street Cred, Reputation,
 *     Education, Energy)!
 *   - Spawns 4 animated Quaternius 3D Quest-Giver NPCs with glowing ground
 *     interaction rings + live proximity "🗣️ Talk to [NPC] (E)" prompt.
 *   - "💼 Contacts" directory lets you inspect every NPC's location & stat
 *     requirements and set a GPS beacon to visit them — ZERO remote auto-accept!
 */

export const LAGOS_MISSIONS = [
  {
    id: 'mile12_supply',
    icon: '🍅',
    title: 'Mile 12 Supply Hustle',
    subtitle: 'Mile 12 → Oshodi Motor Park',
    npc: {
      name: 'Baba Rasheed',
      role: 'Mile 12 Market Chairman',
      gender: 'male',
      outfitColor: '#00695c',
      skinColor: '#4f2d18',
      district: 'Mile 12 Market',
      x: 262, z: -170,
      greeting: 'Ah, my pikin! Tomatoes & yam crates full ground here. If you get strength, carry this manifest reach Oshodi Motor Park sharp-sharp!',
      rejectedLine: 'You too tired my guy! Go chop Jollof or Suya at Mama Put to boost your Energy first before I give you load.',
    },
    requirements: [
      { type: 'stat', key: 'energy', min: 20, label: 'Energy ≥ 20' },
    ],
    dropoff: { name: 'Oshodi Motor Park', x: 136, z: -136 },
    rewardMoney: 25000,
    rewardCredit: 15,
    rewardStats: [{ key: 'streetCred', amount: 12, label: '+12 Street Cred' }],
  },
  {
    id: 'cv_express',
    icon: '📱',
    title: 'Computer Village Express',
    subtitle: 'Ikeja → Yaba Tejuosho',
    npc: {
      name: 'Emeka "TechBoss"',
      role: 'Otigba St Gadgets Dealer',
      gender: 'male',
      outfitColor: '#1565c0',
      skinColor: '#6b3e22',
      district: 'Computer Village (Ikeja)',
      x: -62, z: -264,
      greeting: 'Boss man! I get sealed UK-used iPhone 16 Pro & MacBook for my Tejuosho client. Your Credit & Street Cred check out — handle am!',
      rejectedLine: 'Abeg, this parcel na ₦2.5M phone stock! Build your Street Cred, Education & Credit Score (deposit at GTBank ATM or hustle Mile 12 first!).',
    },
    requirements: [
      { type: 'stat',   key: 'streetCred',  min: 10,  label: 'Street Cred ≥ 10' },
      { type: 'stat',   key: 'education',   min: 25,  label: 'Education ≥ 25' },
      { type: 'credit', key: 'creditScore', min: 620, label: 'Credit Score ≥ 620' },
    ],
    dropoff: { name: 'Tejuosho Market (Yaba)', x: -68, z: -68 },
    rewardMoney: 35000,
    rewardCredit: 20,
    rewardStats: [
      { key: 'streetCred', amount: 10, label: '+10 Street Cred' },
      { key: 'education',  amount: 6,  label: '+6 Education' },
    ],
  },
  {
    id: 'balogun_ankara',
    icon: '🛍️',
    title: 'Balogun Ankara VIP Run',
    subtitle: 'Balogun Market → Lekki Phase 1',
    npc: {
      name: 'Alhaja Sadiat',
      role: 'Balogun Lace & Ankara Madam',
      gender: 'female',
      outfitColor: '#ad1457',
      skinColor: '#5c341d',
      district: 'Balogun Market (Lagos Island)',
      x: -262, z: 102,
      greeting: 'Welcome dear! My Lekki Phase 1 boutique customer needs these original Hollandis Ankara bales before sunset. Take care of my goods o!',
      rejectedLine: 'Ah no o, I only trust well-known couriers with high Credit & Reputation. Hustle in Mile 12 or Computer Village and bank your cash first!',
    },
    requirements: [
      { type: 'stat',   key: 'streetCred',  min: 20,  label: 'Street Cred ≥ 20' },
      { type: 'stat',   key: 'reputation',  min: 20,  label: 'Reputation ≥ 20' },
      { type: 'credit', key: 'creditScore', min: 650, label: 'Credit Score ≥ 650' },
    ],
    dropoff: { name: 'Lekki Phase 1 Boutique', x: -68, z: 136 },
    rewardMoney: 60000,
    rewardCredit: 25,
    rewardStats: [
      { key: 'reputation', amount: 14, label: '+14 Reputation' },
      { key: 'streetCred', amount: 8,  label: '+8 Street Cred' },
    ],
  },
  {
    id: 'vi_executive',
    icon: '👑',
    title: 'VI Executive Courier',
    subtitle: 'Victoria Island → Banana Island Gate',
    npc: {
      name: 'Chief Adeyemi',
      role: 'Oil & Gas Managing Director',
      gender: 'male',
      outfitColor: '#1b263b',
      skinColor: '#4a2b16',
      district: 'Victoria Island Skyline',
      x: -196, z: 204,
      greeting: 'Impressive credentials! Deliver these confidential boardroom contracts to my Banana Island Gate Concierge — you will be richly rewarded.',
      rejectedLine: 'My executive errands require serious Credit standing (680+), solid Education, and proven Lagos Reputation. Come back when your profile matches!',
    },
    requirements: [
      { type: 'stat',   key: 'reputation',  min: 35,  label: 'Reputation ≥ 35' },
      { type: 'stat',   key: 'education',   min: 45,  label: 'Education ≥ 45' },
      { type: 'credit', key: 'creditScore', min: 680, label: 'Credit Score ≥ 680' },
    ],
    dropoff: { name: 'Banana Island North Gatehouse', x: 68, z: -4 },
    rewardMoney: 110000,
    rewardCredit: 35,
    rewardStats: [
      { key: 'reputation', amount: 22, label: '+22 VIP Rep' },
    ],
  },
];

export default class MissionSystem {
  constructor(scene, player, playerState, { onNotify } = {}) {
    this.scene = scene;
    this.player = player;
    this.playerState = playerState;
    this.onNotify = onNotify || (() => {});

    this.activeMission = null; // { mission }
    this.trackedNpc = null;    // mission object when tracking a Quest NPC to go talk to
    this.completedIds = new Set();
    this._npcEntries = [];
    this._nearNpc = null;
    this._modalOpen = false;
    this._pulseT = 0;

    this._npcGroup = new THREE.Group();
    this._npcGroup.name = 'lagos_quest_giver_npcs';
    scene.add(this._npcGroup);

    this._beacon = this._buildBeaconMesh();
    this._beacon.visible = false;
    scene.add(this._beacon);

    this._spawnQuestNpcs();
    this._buildUI();
  }

  _buildBeaconMesh() {
    const g = new THREE.Group();
    g.name = 'mission_waypoint_beacon';

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.4, 0.18, 8, 28),
      new THREE.MeshStandardMaterial({
        color: '#FFD700', emissive: '#FFC107', emissiveIntensity: 1.8, roughness: 0.25,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.22;
    g.add(ring);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.9, 55, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#FFD700', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false,
      })
    );
    beam.position.y = 27.5;
    g.add(beam);

    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.65, 0),
      new THREE.MeshStandardMaterial({
        color: '#FFF176', emissive: '#FFD600', emissiveIntensity: 2.0, roughness: 0.2,
      })
    );
    diamond.position.y = 2.6;
    g.add(diamond);

    g.userData = { ring, diamond };
    return g;
  }

  _spawnQuestNpcs() {
    for (const mission of LAGOS_MISSIONS) {
      const cfg = mission.npc;
      const anchor = new THREE.Group();
      anchor.position.set(cfg.x, 0.02, cfg.z);

      // Glowing green/gold ground ring marking a Talkable Quest NPC!
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(1.15, 0.08, 6, 20),
        new THREE.MeshStandardMaterial({
          color: '#00e676', emissive: '#00c853', emissiveIntensity: 1.5, roughness: 0.3,
        })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.12;
      anchor.add(halo);

      // Floating gold Quest icon diamond overhead
      const marker = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.26, 0),
        new THREE.MeshStandardMaterial({
          color: '#FFD700', emissive: '#FFC107', emissiveIntensity: 1.8, roughness: 0.2,
        })
      );
      marker.position.y = 2.45;
      anchor.add(marker);

      this._npcGroup.add(anchor);
      const entry = { mission, anchor, halo, marker, mixer: null };
      this._npcEntries.push(entry);

      // Load REAL animated Quaternius Male or Female 3D character for this NPC Boss!
      assets.loadRiggedHuman(cfg.gender).then(({ scene: model, animations }) => {
        if (!anchor.parent) return;
        const box = new THREE.Box3().setFromObject(model);
        const rawH = Math.max(0.5, box.max.y - box.min.y);
        const targetH = cfg.gender === 'female' ? 1.68 : 1.78;
        model.scale.setScalar(targetH / rawH);
        model.position.y = -box.min.y * (targetH / rawH);

        const outfitCol = new THREE.Color(cfg.outfitColor);
        const skinCol = new THREE.Color(cfg.skinColor);
        model.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = false;
          o.receiveShadow = true;
          const nm = (o.name || '').toLowerCase();
          if (nm.includes('eye')) return;
          const mat = o.material ? o.material.clone() : new THREE.MeshStandardMaterial();
          if (cfg.gender === 'female' && nm.includes('superhero')) {
            mat.color = new THREE.Color('#ffffff').lerp(outfitCol, 0.42);
          } else {
            mat.color = nm.includes('head') ? skinCol : outfitCol;
          }
          mat.roughness = 0.68;
          o.material = mat;
        });

        anchor.add(model);
        const mixer = new THREE.AnimationMixer(model);
        const idleClip =
          animations.find((c) => /idle_loop|idle$/i.test(c.name)) ||
          animations.find((c) => /idle/i.test(c.name)) ||
          animations[0];
        if (idleClip) mixer.clipAction(idleClip).play();
        entry.mixer = mixer;
      }).catch(() => {});
    }
  }

  evaluateRequirements(mission) {
    const details = [];
    let allMet = true;
    for (const req of mission.requirements) {
      const current = req.type === 'credit'
        ? (this.playerState?.creditScore ?? 620)
        : (this.playerState?.getStat?.(req.key) ?? 0);
      const met = current >= req.min;
      if (!met) allMet = false;
      details.push({ ...req, current: Math.round(current), met });
    }
    return { allMet, details };
  }

  _buildUI() {
    if (typeof document === 'undefined') return;

    // 1. Compact "💼 Contacts" HUD button (shows NPC bosses & requirements — NO remote accept!)
    const btn = document.createElement('button');
    btn.id = 'lagos-hustle-btn';
    btn.type = 'button';
    btn.textContent = '💼 Jobs & NPCs';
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
      this.openDirectoryModal();
    });
    document.body.appendChild(btn);
    this._btn = btn;

    // 2. Proximity "🗣️ Talk to [NPC] (E)" Interactive Action Button!
    const talkBtn = document.createElement('button');
    talkBtn.id = 'lagos-talk-npc-btn';
    talkBtn.type = 'button';
    Object.assign(talkBtn.style, {
      position: 'fixed',
      bottom: '132px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '1950',
      display: 'none',
      padding: '10px 18px',
      borderRadius: '999px',
      border: '2px solid #00e676',
      background: 'rgba(8, 26, 18, 0.94)',
      color: '#ffffff',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '13px',
      fontWeight: '800',
      cursor: 'pointer',
      boxShadow: '0 8px 26px rgba(0, 230, 118, 0.35)',
    });
    talkBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this._nearNpc) this.openNpcDialogue(this._nearNpc.mission);
    });
    document.body.appendChild(talkBtn);
    this._talkBtn = talkBtn;

    // 3. Live Objective / GPS Tracker Pill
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
      maxWidth: 'min(350px, 88vw)',
      boxShadow: '0 6px 20px rgba(0,0,0,0.45)',
      pointerEvents: 'none',
    });
    document.body.appendChild(tracker);
    this._tracker = tracker;

    // 4. Toast Banner
    const toast = document.createElement('div');
    toast.id = 'lagos-mission-toast';
    Object.assign(toast.style, {
      position: 'fixed',
      top: '168px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '2150',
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

    // 5. Shared Modal Container (NPC Dialogue OR Contacts Directory)
    const modal = document.createElement('div');
    modal.id = 'lagos-mission-modal';
    Object.assign(modal.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2600',
      display: 'none',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(4, 8, 18, 0.74)',
      backdropFilter: 'blur(6px)',
      padding: '14px',
    });
    modal.addEventListener('click', (e) => {
      if (e.target === modal) this.closeModal();
    });
    document.body.appendChild(modal);
    this._modal = modal;

    window.addEventListener('keydown', (e) => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if ((e.key === 'e' || e.key === 'E') && this._nearNpc && !this._modalOpen) {
        this.openNpcDialogue(this._nearNpc.mission);
      } else if (e.key === 'j' || e.key === 'J') {
        if (this._modalOpen) this.closeModal();
        else this.openDirectoryModal();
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
    }, 3600);
  }

  /** Called ONLY after physically speaking to the Quest NPC and passing all stat checks! */
  acceptFromNpc(missionId) {
    const m = LAGOS_MISSIONS.find((x) => x.id === missionId);
    if (!m) return { ok: false, reason: 'Unknown hustle' };

    const check = this.evaluateRequirements(m);
    if (!check.allMet) {
      return { ok: false, reason: m.npc.rejectedLine, details: check.details };
    }

    this.trackedNpc = null;
    this.activeMission = { mission: m };
    this._placeBeacon(m.dropoff.x, m.dropoff.z);
    if (this._tracker) this._tracker.style.display = 'block';
    this.closeModal();
    this.showToast(`${m.icon} Accepted from ${m.npc.name}! Deliver to ${m.dropoff.name}!`);
    return { ok: true, mission: m };
  }

  trackNpc(missionId) {
    const m = LAGOS_MISSIONS.find((x) => x.id === missionId);
    if (!m) return;
    this.trackedNpc = m;
    this._placeBeacon(m.npc.x, m.npc.z);
    if (this._tracker) this._tracker.style.display = 'block';
    this.closeModal();
    this.showToast(`📍 GPS set to ${m.npc.name} at ${m.npc.district} — Go speak to them!`);
  }

  cancelMission() {
    this.activeMission = null;
    this.trackedNpc = null;
    this._beacon.visible = false;
    if (this._tracker) this._tracker.style.display = 'none';
    this.showToast('💼 Active hustle cleared.');
  }

  _placeBeacon(x, z) {
    this._beacon.position.set(x, 0.04, z);
    this._beacon.visible = true;
  }

  openNpcDialogue(mission) {
    if (!this._modal) return;
    this._modalOpen = true;
    if (document.pointerLockElement) document.exitPointerLock?.();

    const { allMet, details } = this.evaluateRequirements(mission);
    const isActive = this.activeMission?.mission.id === mission.id;

    this._modal.innerHTML = '';
    const card = document.createElement('div');
    Object.assign(card.style, {
      width: 'min(480px, 95vw)',
      borderRadius: '14px',
      border: `2px solid ${allMet ? '#00e676' : '#ff9800'}`,
      background: 'rgba(11, 16, 28, 0.97)',
      color: '#f8fafc',
      padding: '16px',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      boxShadow: '0 16px 46px rgba(0,0,0,0.65)',
    });

    const reqHtml = details.map((d) => `
      <div style="display:flex;justify-content:space-between;padding:4px 8px;border-radius:6px;background:${d.met ? 'rgba(0,230,118,0.14)' : 'rgba(255,82,82,0.16)'};font-size:11.5px">
        <span>${d.met ? '✅' : '🔒'} ${d.label}</span>
        <b style="color:${d.met ? '#69f0ae' : '#ff8a80'}">You: ${d.current}</b>
      </div>
    `).join('');

    const statsLine = mission.rewardStats.map((s) => s.label).join(' · ');
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
        <div>
          <div style="font-size:15px;font-weight:900;color:#FFD700">🗣️ ${mission.npc.name}</div>
          <div style="font-size:11px;color:#9eb0cc">${mission.npc.role} · ${mission.npc.district}</div>
        </div>
        <button id="npc-close-btn" type="button" style="background:rgba(255,255,255,0.1);border:none;color:#fff;border-radius:8px;padding:6px 10px;font-weight:800;cursor:pointer">✕</button>
      </div>
      <div style="margin:12px 0;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,0.05);border-left:3px solid #FFD700;font-size:12.5px;line-height:1.45;font-style:italic">
        "${allMet ? mission.npc.greeting : mission.npc.rejectedLine}"
      </div>
      <div style="font-size:12px;font-weight:800;color:#FFD700;margin-bottom:6px">${mission.icon} ${mission.title} (${mission.subtitle})</div>
      <div style="font-size:11.5px;color:#69f0ae;margin-bottom:10px">
        💰 Pays <b>₦${mission.rewardMoney.toLocaleString()}</b> · +${mission.rewardCredit} Credit Score · ${statsLine}
      </div>
      <div style="font-size:11px;font-weight:700;color:#dce6f7;margin-bottom:5px">Minimum Stat Requirements:</div>
      <div style="display:flex;flex-direction:column;gap:5px;margin-bottom:14px">${reqHtml}</div>
      <div style="display:flex;gap:8px;justify-content:flex-end">
        <button id="npc-leave-btn" type="button" style="padding:8px 14px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:transparent;color:#dce6f7;font-weight:700;cursor:pointer">Leave</button>
        ${isActive
          ? `<button id="npc-cancel-btn" type="button" style="padding:8px 14px;border-radius:8px;border:none;background:#d32f2f;color:#fff;font-weight:800;cursor:pointer">Cancel Active Hustle</button>`
          : `<button id="npc-accept-btn" type="button" ${allMet ? '' : 'disabled'} style="padding:8px 16px;border-radius:8px;border:none;background:${allMet ? '#008751' : '#37474f'};color:${allMet ? '#fff' : '#90a4ae'};font-weight:800;cursor:${allMet ? 'pointer' : 'not-allowed'}">
              ${allMet ? '🤝 Accept Hustle' : '🔒 Stats Too Low'}
            </button>`
        }
      </div>
    `;

    this._modal.appendChild(card);
    this._modal.style.display = 'flex';
    card.querySelector('#npc-close-btn')?.addEventListener('click', () => this.closeModal());
    card.querySelector('#npc-leave-btn')?.addEventListener('click', () => this.closeModal());
    card.querySelector('#npc-cancel-btn')?.addEventListener('click', () => {
      this.cancelMission();
      this.closeModal();
    });
    card.querySelector('#npc-accept-btn')?.addEventListener('click', () => {
      if (allMet) this.acceptFromNpc(mission.id);
    });
  }

  openDirectoryModal() {
    if (!this._modal) return;
    this._modalOpen = true;
    if (document.pointerLockElement) document.exitPointerLock?.();

    const credit = this.playerState?.creditScore ?? 620;
    const cred = Math.round(this.playerState?.getStat?.('streetCred') ?? 0);
    const rep = Math.round(this.playerState?.getStat?.('reputation') ?? 0);
    const edu = Math.round(this.playerState?.getStat?.('education') ?? 0);

    this._modal.innerHTML = '';
    const card = document.createElement('div');
    Object.assign(card.style, {
      width: 'min(560px, 95vw)',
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

    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <div>
          <div style="font-size:15px;font-weight:900;color:#FFD700">💼 LAGOS NPC CONTACTS & HUSTLES</div>
          <div style="font-size:11px;color:#9eb0cc">Visit & speak to these Lagos NPCs in person once you meet their stat requirements!</div>
        </div>
        <button id="dir-close-btn" type="button" style="background:rgba(255,255,255,0.1);border:none;color:#fff;border-radius:8px;padding:6px 10px;font-weight:800;cursor:pointer">✕</button>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;padding:7px 9px;border-radius:8px;background:rgba(255,255,255,0.05);font-size:11px">
        <span>🏦 Credit Score: <b style="color:#FFD700">${credit}</b></span>
        <span>🔥 Street Cred: <b>${cred}</b></span>
        <span>⭐ Rep: <b>${rep}</b></span>
        <span>🎓 Edu: <b>${edu}</b></span>
      </div>
    `;

    const list = document.createElement('div');
    Object.assign(list.style, { display: 'flex', flexDirection: 'column', gap: '8px' });

    for (const m of LAGOS_MISSIONS) {
      const { allMet, details } = this.evaluateRequirements(m);
      const isActive = this.activeMission?.mission.id === m.id;
      const done = this.completedIds.has(m.id);
      const reqSummary = details.map((d) => `${d.met ? '✅' : '🔒'} ${d.label}`).join(' · ');

      const row = document.createElement('div');
      Object.assign(row.style, {
        borderRadius: '10px',
        padding: '10px 12px',
        border: isActive ? '2px solid #FFD700' : `1px solid ${allMet ? 'rgba(0,230,118,0.4)' : 'rgba(255,255,255,0.14)'}`,
        background: 'rgba(255,255,255,0.04)',
      });
      row.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div style="font-size:13px;font-weight:800">${m.icon} ${m.title} ${done ? '✅' : ''}</div>
          <div style="font-size:12px;font-weight:800;color:#69f0ae">₦${m.rewardMoney.toLocaleString()}</div>
        </div>
        <div style="font-size:11px;color:#FFD700;margin-top:2px">🗣️ Meet <b>${m.npc.name}</b> at ${m.npc.district}</div>
        <div style="font-size:10.5px;color:#b8c7df;margin:5px 0 8px">${reqSummary}</div>
        <div style="display:flex;gap:8px;align-items:center">
          <button data-track="${m.id}" type="button" style="padding:6px 12px;border-radius:8px;border:none;background:#1565c0;color:#fff;font-weight:800;font-size:11px;cursor:pointer">
            📍 Track ${m.npc.name}
          </button>
          <span style="font-size:10.5px;color:${allMet ? '#69f0ae' : '#ffb74d'}">
            ${isActive ? '⚡ Active Delivery!' : (allMet ? 'Ready — Go talk to them!' : 'Raise stats first')}
          </span>
        </div>
      `;
      row.querySelector('button[data-track]')?.addEventListener('click', () => this.trackNpc(m.id));
      list.appendChild(row);
    }

    card.appendChild(list);
    this._modal.appendChild(card);
    this._modal.style.display = 'flex';
    card.querySelector('#dir-close-btn')?.addEventListener('click', () => this.closeModal());
  }

  closeModal() {
    this._modalOpen = false;
    if (this._modal) this._modal.style.display = 'none';
  }

  update(dt, playerPos) {
    const safeDt = Math.min(dt, 0.05);
    this._pulseT += safeDt;

    // 1. Animate Quest NPCs & detect proximity for "🗣️ Talk to [NPC]" button!
    let closest = null;
    let closestDist = 9.0;
    for (const entry of this._npcEntries) {
      if (entry.mixer) entry.mixer.update(safeDt);
      entry.marker.rotation.y += safeDt * 2.0;
      entry.marker.position.y = 2.45 + Math.sin(this._pulseT * 3.0) * 0.16;

      if (playerPos) {
        const d = Math.hypot(playerPos.x - entry.mission.npc.x, playerPos.z - entry.mission.npc.z);
        if (d < 22) {
          // Politely face the approaching player!
          entry.anchor.rotation.y = Math.atan2(playerPos.x - entry.mission.npc.x, playerPos.z - entry.mission.npc.z);
        }
        if (d < closestDist) {
          closestDist = d;
          closest = entry;
        }
      }
    }
    this._nearNpc = closest;
    if (this._talkBtn) {
      if (closest && !this._modalOpen) {
        this._talkBtn.textContent = `🗣️ Talk to ${closest.mission.npc.name} (${closest.mission.icon}) [E]`;
        this._talkBtn.style.display = 'block';
      } else {
        this._talkBtn.style.display = 'none';
      }
    }

    // 2. Animate Active Beacon & Check Drop-Off Completion / Tracked NPC Arrival!
    if (this._beacon.visible) {
      const { ring, diamond } = this._beacon.userData;
      if (diamond) {
        diamond.rotation.y += safeDt * 2.2;
        diamond.position.y = 2.6 + Math.sin(this._pulseT * 3.0) * 0.35;
      }
      if (ring) {
        const s = 1 + Math.sin(this._pulseT * 4.0) * 0.1;
        ring.scale.set(s, s, 1);
      }
    }

    if (!playerPos) return;

    if (this.activeMission) {
      const m = this.activeMission.mission;
      const dist = Math.hypot(playerPos.x - m.dropoff.x, playerPos.z - m.dropoff.z);
      if (this._tracker) {
        this._tracker.innerHTML = `<b style="color:#FFD700">${m.icon} DELIVER:</b> ${m.dropoff.name} · <b>${Math.round(dist)}m</b>`;
      }
      if (dist <= 12.5) {
        this.playerState?.earn?.(m.rewardMoney);
        this.playerState?.modCreditScore?.(m.rewardCredit);
        for (const rs of m.rewardStats) {
          const cur = this.playerState?.getStat?.(rs.key) ?? 0;
          this.playerState?.setStat?.(rs.key, Math.min(100, cur + rs.amount));
        }
        this.completedIds.add(m.id);
        this.activeMission = null;
        this._beacon.visible = false;
        if (this._tracker) this._tracker.style.display = 'none';
        this.showToast(
          `🎉 HUSTLE COMPLETE! +₦${m.rewardMoney.toLocaleString()} · +${m.rewardCredit} Credit Score!`
        );
        this.onNotify(m);
      }
    } else if (this.trackedNpc) {
      const m = this.trackedNpc;
      const dist = Math.hypot(playerPos.x - m.npc.x, playerPos.z - m.npc.z);
      if (this._tracker) {
        this._tracker.innerHTML = `<b style="color:#69f0ae">📍 MEET NPC:</b> ${m.npc.name} (${m.npc.district}) · <b>${Math.round(dist)}m</b>`;
      }
      if (dist <= 9.0) {
        this.trackedNpc = null;
        this._beacon.visible = false;
        if (this._tracker) this._tracker.style.display = 'none';
      }
    }
  }
}
