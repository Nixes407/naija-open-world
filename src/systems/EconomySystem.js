import * as THREE from 'three';
import assets from '../core/AssetManager.js';

/**
 * EconomySystem.js (Feature #1)
 * ---------------------------------------------------------------------------
 * Interactive Lagos Street Food Bukas, Suya Spots, Shops & GTBank/Access ATMs!
 *
 *   - Spawns physical 3D roadside kiosks, glowing GTBank/Access ATM booths,
 *     and Lagos shop booths across Oshodi, Ikeja, Yaba, Balogun, Lekki & VI.
 *   - Walking near any booth pops up a clean interactive button ("🍲 Mama Put",
 *     "🏦 GTBank ATM", "🛍️ Lagos Shop") to buy Jollof/Suya/Pure Water, study
 *     for +Education, upgrade style for +Reputation, or Deposit/Withdraw Naira
 *     to boost your Credit Score!
 */

export const LAGOS_ECONOMY_SPOTS = [
  { id: 'buka_oshodi', kind: 'food', name: 'Mama Put Buka & Suya (Oshodi)', x:  128, z: -128, color: '#e65100', badge: '🍲 MAMA PUT BUKA' },
  { id: 'buka_yaba',   kind: 'food', name: 'Yaba Jollof & Suya Spot',       x:  -76, z:  -62, color: '#d84315', badge: '🍲 JOLLOF & SUYA' },
  { id: 'buka_lekki',  kind: 'food', name: 'Lekki Grill & Chapman Lounge',  x:  -60, z:  144, color: '#ad1457', badge: '🍹 LEKKI GRILL' },
  { id: 'atm_ikeja',   kind: 'atm',  name: 'GTBank 24/7 ATM (Ikeja)',       x:  -76, z: -264, color: '#ef6c00', badge: '🏦 GTBANK ATM' },
  { id: 'atm_lekki',   kind: 'atm',  name: 'Access Bank ATM (Lekki)',       x:  -76, z:  128, color: '#1565c0', badge: '🏦 ACCESS ATM' },
  { id: 'atm_vi',      kind: 'atm',  name: 'GTBank Executive ATM (VI)',     x: -196, z:  194, color: '#ef6c00', badge: '🏦 GTBANK VI' },
  { id: 'shop_yaba',   kind: 'shop', name: 'Yaba Tech Hub & Bookstore',     x:  -60, z:  -76, color: '#00695c', badge: '📚 YABA TECH SHOP' },
  { id: 'shop_balogun',kind: 'shop', name: 'Balogun Ankara & Style Shop',   x: -276, z:  110, color: '#6a1b9a', badge: '🛍️ BALOGUN STYLE' },
];

const FOOD_MENU = [
  { id: 'gala_water', icon: '🥨', name: 'Gala & Cold Pure Water',       price: 500,   effects: { energy: 16, health: 5 },  desc: '+16 Energy · +5 Health' },
  { id: 'suya',       icon: '🍢', name: 'Peppered Beef Suya + Onions',  price: 2500,  effects: { energy: 26, sanity: 15 }, desc: '+26 Energy · +15 Sanity' },
  { id: 'jollof',     icon: '🍛', name: 'Smoky Lagos Jollof & Chicken', price: 3500,  effects: { energy: 40, health: 28, sanity: 15 }, desc: '+40 Energy · +28 Health · +15 Sanity' },
  { id: 'chapman',    icon: '🍹', name: 'Lekki Special Grill & Chapman',price: 15000, effects: { energy: 65, health: 45, sanity: 40, reputation: 4 }, desc: 'Full Boost +4 Rep' },
];

const SHOP_MENU = [
  { id: 'clinic_pack', icon: '🩺', name: 'Lagos Pharmacy Wellness Pack',  price: 6000,  effects: { health: 60, energy: 45 }, credit: 0,  desc: '+60 Health · +45 Energy' },
  { id: 'tech_course', icon: '💻', name: 'Yaba Coding & Business Course', price: 12000, effects: { education: 15, sanity: -5 }, credit: 12, desc: '+15 Education · +12 Credit Score' },
  { id: 'ankara_fit',  icon: '🧥', name: 'Original Hollandis Ankara Fit', price: 24000, effects: { reputation: 14, streetCred: 8, sanity: 12 }, credit: 10, desc: '+14 Rep · +8 Street Cred · +10 Credit' },
  { id: 'vi_suit',     icon: '👔', name: 'Executive Tailor Bespoke Suit', price: 65000, effects: { reputation: 24, education: 5 }, credit: 20, desc: '+24 VIP Rep · +20 Credit Score' },
];

export default class EconomySystem {
  constructor(scene, playerState, { onToast } = {}) {
    this.scene = scene;
    this.playerState = playerState;
    this.onToast = onToast || (() => {});

    this._group = new THREE.Group();
    this._group.name = 'lagos_economy_booths';
    scene.add(this._group);

    this._nearSpot = null;
    this._modalOpen = false;
    this._build3DSpots();
    this._buildUI();
  }

  _build3DSpots() {
    const metalMat = new THREE.MeshStandardMaterial({ color: '#263238', roughness: 0.45, metalness: 0.6 });
    const screenMat = new THREE.MeshStandardMaterial({
      color: '#4fc3f7', emissive: '#29b6f6', emissiveIntensity: 1.4, roughness: 0.2,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#29b6f6', emissive: '#0288d1', emissiveIntensity: 1.4, roughness: 0.3,
    });

    for (const s of LAGOS_ECONOMY_SPOTS) {
      const g = new THREE.Group();
      g.position.set(s.x, 0.02, s.z);

      const brandMat = new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.45, metalness: 0.2 });

      if (s.kind === 'atm') {
        // Real 3D GTBank / Access Bank ATM Booth with glowing keypad screen!
        const booth = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.55, 1.3), brandMat);
        booth.position.y = 1.28;
        g.add(booth);
        const screen = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 0.08), screenMat);
        screen.position.set(0, 1.48, 0.65);
        g.add(screen);
        const keypad = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, 0.26), metalMat);
        keypad.position.set(0, 1.05, 0.72);
        g.add(keypad);
      } else {
        // Authentic 3D Lagos Buka Food Stall / Shop Kiosk with counter & canopy!
        const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.05, 1.6), brandMat);
        counter.position.y = 0.52;
        g.add(counter);
        for (const px of [-1.45, 1.45]) {
          for (const pz of [-0.68, 0.68]) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 5), metalMat);
            post.position.set(px, 1.25, pz);
            g.add(post);
          }
        }
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.24, 2.1), brandMat);
        canopy.position.y = 2.55;
        g.add(canopy);
      }

      // Signboard overhead
      const signTex = assets.createSignBoardTexture(s.badge, s.name.slice(0, 32).toUpperCase(), s.color, '#FFFFFF', '#FFD700');
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(s.kind === 'atm' ? 1.8 : 3.4, 0.52, 0.1),
        new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffffff', emissiveIntensity: 0.45, roughness: 0.35 })
      );
      sign.position.set(0, 2.95, 0.7);
      g.add(sign);

      // Glowing blue interactive zone ring
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.08, 6, 20), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.1, 1.3);
      g.add(ring);

      this._group.add(g);
    }
  }

  _buildUI() {
    if (typeof document === 'undefined') return;

    const btn = document.createElement('button');
    btn.id = 'lagos-economy-prompt';
    btn.type = 'button';
    Object.assign(btn.style, {
      position: 'fixed',
      bottom: '180px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '1940',
      display: 'none',
      padding: '9px 17px',
      borderRadius: '999px',
      border: '2px solid #29b6f6',
      background: 'rgba(10, 20, 36, 0.94)',
      color: '#ffffff',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '12.5px',
      fontWeight: '800',
      cursor: 'pointer',
      boxShadow: '0 8px 24px rgba(41, 182, 246, 0.35)',
    });
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this._nearSpot) this.openSpotModal(this._nearSpot);
    });
    document.body.appendChild(btn);
    this._promptBtn = btn;

    const modal = document.createElement('div');
    modal.id = 'lagos-economy-modal';
    Object.assign(modal.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2620',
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
  }

  buyItem(item) {
    if (!this.playerState?.canAfford(item.price)) {
      this.onToast(`❌ Insufficient cash! You need ₦${item.price.toLocaleString()}.`);
      return false;
    }
    this.playerState.spend(item.price);
    for (const [k, delta] of Object.entries(item.effects || {})) {
      this.playerState.modStat(k, delta);
    }
    if (item.credit) this.playerState.modCreditScore(item.credit);
    this.onToast(`✅ Bought ${item.name} (${item.desc})!`);
    return true;
  }

  openSpotModal(spot) {
    if (!this._modal) return;
    this._modalOpen = true;
    if (document.pointerLockElement) document.exitPointerLock?.();

    this._modal.innerHTML = '';
    const card = document.createElement('div');
    Object.assign(card.style, {
      width: 'min(490px, 95vw)',
      maxHeight: '84vh',
      overflowY: 'auto',
      borderRadius: '14px',
      border: `2px solid ${spot.color}`,
      background: 'rgba(11, 16, 28, 0.97)',
      color: '#f8fafc',
      padding: '15px 16px',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      boxShadow: '0 16px 46px rgba(0,0,0,0.65)',
    });

    const cash = Math.round(this.playerState?.money ?? 0);
    const bank = Math.round(this.playerState?.bankBalance ?? 0);
    const credit = this.playerState?.creditScore ?? 620;

    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <div>
          <div style="font-size:15px;font-weight:900;color:#FFD700">${spot.badge}</div>
          <div style="font-size:11px;color:#9eb0cc">${spot.name}</div>
        </div>
        <button id="eco-close" type="button" style="background:rgba(255,255,255,0.1);border:none;color:#fff;border-radius:8px;padding:6px 10px;font-weight:800;cursor:pointer">✕</button>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;padding:7px 10px;border-radius:8px;background:rgba(255,255,255,0.05);font-size:11.5px;margin-bottom:11px">
        <span>💵 Cash: <b style="color:#69f0ae">₦${cash.toLocaleString()}</b></span>
        <span>🏦 Bank: <b style="color:#4fc3f7">₦${bank.toLocaleString()}</b></span>
        <span>📊 Credit: <b style="color:#FFD700">${credit}</b></span>
      </div>
    `;

    if (spot.kind === 'atm') {
      const atmBox = document.createElement('div');
      Object.assign(atmBox.style, { display: 'flex', flexDirection: 'column', gap: '8px' });
      atmBox.innerHTML = `
        <div style="font-size:11.5px;color:#b8c7df">Depositing Naira builds your <b>Credit Score</b> (required by top Lagos NPC bosses!).</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <button data-dep="10000"  type="button" style="padding:9px;border-radius:8px;border:none;background:#008751;color:#fff;font-weight:800;cursor:pointer">Deposit ₦10,000</button>
          <button data-dep="50000"  type="button" style="padding:9px;border-radius:8px;border:none;background:#00695c;color:#fff;font-weight:800;cursor:pointer">Deposit ₦50,000</button>
          <button data-wd="10000"   type="button" style="padding:9px;border-radius:8px;border:none;background:#1565c0;color:#fff;font-weight:800;cursor:pointer">Withdraw ₦10,000</button>
          <button data-wd="50000"   type="button" style="padding:9px;border-radius:8px;border:none;background:#283593;color:#fff;font-weight:800;cursor:pointer">Withdraw ₦50,000</button>
        </div>
        <div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.12);font-size:11px;color:#9eb0cc">
          💾 Local Progress Auto-Saved! Export a backup Save Code anytime (0 MB server limit):
          <div style="display:flex;gap:8px;margin-top:6px">
            <button id="atm-export-save" type="button" style="padding:6px 10px;border-radius:7px;border:1px solid #FFD700;background:transparent;color:#FFD700;font-weight:700;font-size:11px;cursor:pointer">📋 Copy Save Code</button>
            <button id="atm-import-save" type="button" style="padding:6px 10px;border-radius:7px;border:1px solid #4fc3f7;background:transparent;color:#4fc3f7;font-weight:700;font-size:11px;cursor:pointer">📥 Import Save Code</button>
          </div>
        </div>
      `;
      atmBox.querySelectorAll('button[data-dep]').forEach((b) => {
        b.addEventListener('click', () => {
          const amt = Number(b.dataset.dep);
          if (this.playerState?.depositBank(amt)) {
            this.onToast(`🏦 Deposited ₦${amt.toLocaleString()}! Credit Score boosted -> ${this.playerState.creditScore}`);
            this.openSpotModal(spot);
          } else {
            this.onToast('❌ Not enough cash on hand!');
          }
        });
      });
      atmBox.querySelectorAll('button[data-wd]').forEach((b) => {
        b.addEventListener('click', () => {
          const amt = Number(b.dataset.wd);
          if (this.playerState?.withdrawBank(amt)) {
            this.onToast(`💵 Withdrew ₦${amt.toLocaleString()} from Bank!`);
            this.openSpotModal(spot);
          } else {
            this.onToast('❌ Not enough balance in Bank!');
          }
        });
      });
      atmBox.querySelector('#atm-export-save')?.addEventListener('click', () => {
        const code = this.playerState?.exportSaveCode?.() || '';
        if (code && navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(code).catch(() => {});
          this.onToast('📋 Save Code copied to clipboard!');
        }
      });
      atmBox.querySelector('#atm-import-save')?.addEventListener('click', () => {
        const code = typeof prompt === 'function' ? prompt('Paste your Naija Open World Save Code:') : '';
        if (code && this.playerState?.importSaveCode?.(code)) {
          this.onToast('✅ Save Code restored successfully!');
          this.openSpotModal(spot);
        }
      });
      card.appendChild(atmBox);
    } else {
      const items = spot.kind === 'food' ? FOOD_MENU : SHOP_MENU;
      const list = document.createElement('div');
      Object.assign(list.style, { display: 'flex', flexDirection: 'column', gap: '7px' });
      for (const item of items) {
        const row = document.createElement('div');
        Object.assign(row.style, {
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px',
          padding: '9px 10px', borderRadius: '9px', background: 'rgba(255,255,255,0.05)',
          border: '1px solid rgba(255,255,255,0.12)',
        });
        row.innerHTML = `
          <div>
            <div style="font-size:12.5px;font-weight:800">${item.icon} ${item.name}</div>
            <div style="font-size:10.5px;color:#9eb0cc">${item.desc}</div>
          </div>
          <button type="button" style="padding:7px 12px;border-radius:8px;border:none;background:#008751;color:#fff;font-weight:800;font-size:11.5px;cursor:pointer;white-space:nowrap">
            ₦${item.price.toLocaleString()}
          </button>
        `;
        row.querySelector('button').addEventListener('click', () => {
          if (this.buyItem(item)) this.openSpotModal(spot);
        });
        list.appendChild(row);
      }
      card.appendChild(list);
    }

    this._modal.appendChild(card);
    this._modal.style.display = 'flex';
    card.querySelector('#eco-close')?.addEventListener('click', () => this.closeModal());
  }

  closeModal() {
    this._modalOpen = false;
    if (this._modal) this._modal.style.display = 'none';
  }

  update(playerPos) {
    if (!playerPos) return;
    let best = null;
    let bestD = 8.5;
    for (const s of LAGOS_ECONOMY_SPOTS) {
      const d = Math.hypot(playerPos.x - s.x, playerPos.z - s.z);
      if (d < bestD) { bestD = d; best = s; }
    }
    this._nearSpot = best;
    if (this._promptBtn) {
      if (best && !this._modalOpen) {
        this._promptBtn.textContent = `${best.badge} — Open`;
        this._promptBtn.style.display = 'block';
      } else {
        this._promptBtn.style.display = 'none';
      }
    }
  }
}
