import * as THREE from 'three';
import assets from '../core/AssetManager.js';

/**
 * HousingSystem.js (Feature #2)
 * ---------------------------------------------------------------------------
 * Real Estate & Safehouses across Lagos!
 *
 *   - 4 physical Lagos homes (Oshodi Face-Me-I-Face-You Room, Yaba Self-Contain,
 *     Lekki Phase 1 Duplex, Banana Island Waterfront Mansion) marked with 3D
 *     "🏠 FOR RENT / SALE" real estate signboards & glowing entrance pads.
 *   - Walk up to Rent or Buy a home, then enter anytime to Sleep (100% Energy,
 *     Health & Sanity), Study (+Education), Open Wardrobe (Character Creator),
 *     or Save Progress!
 */

export const LAGOS_PROPERTIES = [
  {
    id: 'oshodi_room',
    name: 'Oshodi Face-Me-I-Face-You Room',
    district: 'Oshodi / Mushin',
    x: 146, z: -124,
    rentPrice: 35000,
    buyPrice: 180000,
    repBonus: 4,
    studyBonus: 0,
    color: '#e67e22',
    desc: 'Affordable mainland room with shared courtyard & borehole access. Restores 100% Energy & Sanity.',
  },
  {
    id: 'yaba_flat',
    name: 'Yaba Modern Self-Contain Flat',
    district: 'Yaba / Surulere',
    x: -58, z: -84,
    rentPrice: 120000,
    buyPrice: 650000,
    repBonus: 10,
    studyBonus: 6,
    color: '#5c6bc0',
    desc: 'Clean self-contained flat near Yaba Tech Hub with fiber Wi-Fi study desk (+6 Education on rest!).',
  },
  {
    id: 'lekki_duplex',
    name: 'Lekki Phase 1 Smart Duplex',
    district: 'Lekki Phase 1',
    x: -58, z: 152,
    rentPrice: 450000,
    buyPrice: 2500000,
    repBonus: 18,
    studyBonus: 8,
    color: '#1e88e5',
    desc: '24/7 Mikano generator power, rooftop lounge & gated compound (+18 Reputation + full restore!).',
  },
  {
    id: 'banana_mansion',
    name: 'Banana Island Waterfront Mansion',
    district: 'Banana Island Estate',
    x: 144, z: 144,
    rentPrice: 0,
    buyPrice: 12000000,
    repBonus: 35,
    studyBonus: 10,
    color: '#f1c40f',
    desc: 'Ultimate billionaire marble estate with private swimming pool & permanent VIP clearance!',
  },
];

export default class HousingSystem {
  constructor(scene, playerState, { onOpenWardrobe, onToast } = {}) {
    this.scene = scene;
    this.playerState = playerState;
    this.onOpenWardrobe = onOpenWardrobe || (() => {});
    this.onToast = onToast || (() => {});

    this._group = new THREE.Group();
    this._group.name = 'lagos_real_estate_markers';
    scene.add(this._group);

    this._nearProp = null;
    this._modalOpen = false;
    this._buildMarkers();
    this._buildUI();
  }

  _buildMarkers() {
    const postMat = new THREE.MeshStandardMaterial({ color: '#263238', roughness: 0.5, metalness: 0.65 });
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#ffd700', emissive: '#ffab00', emissiveIntensity: 1.5, roughness: 0.3,
    });

    for (const p of LAGOS_PROPERTIES) {
      const g = new THREE.Group();
      g.position.set(p.x, 0.02, p.z);

      // 3D Real Estate "FOR SALE / RENT" Signpost
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.5, 6), postMat);
      post.position.y = 1.25;
      g.add(post);

      const priceLabel = p.rentPrice > 0
        ? `RENT ₦${(p.rentPrice / 1000)}K • BUY ₦${p.buyPrice >= 1e6 ? (p.buyPrice / 1e6).toFixed(1) + 'M' : (p.buyPrice / 1000) + 'K'}`
        : `BUY ₦${(p.buyPrice / 1e6).toFixed(0)}M VIP ESTATE`;
      const tex = assets.createSignBoardTexture('🏠 LAGOS REAL ESTATE', priceLabel, p.color, '#FFFFFF', '#FFD700');
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.9, 0.1),
        new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.35 })
      );
      board.position.set(0, 2.35, 0);
      g.add(board);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.08, 6, 20), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.1;
      g.add(ring);

      this._group.add(g);
    }
  }

  _buildUI() {
    if (typeof document === 'undefined') return;

    const btn = document.createElement('button');
    btn.id = 'lagos-housing-prompt';
    btn.type = 'button';
    Object.assign(btn.style, {
      position: 'fixed',
      bottom: '226px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '1930',
      display: 'none',
      padding: '9px 17px',
      borderRadius: '999px',
      border: '2px solid #FFD700',
      background: 'rgba(24, 18, 6, 0.94)',
      color: '#FFD700',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '12.5px',
      fontWeight: '800',
      cursor: 'pointer',
      boxShadow: '0 8px 24px rgba(255, 215, 0, 0.3)',
    });
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this._nearProp) this.openPropertyModal(this._nearProp);
    });
    document.body.appendChild(btn);
    this._promptBtn = btn;

    const modal = document.createElement('div');
    modal.id = 'lagos-housing-modal';
    Object.assign(modal.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2630',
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

  hasAccess(propId) {
    const owned = this.playerState?.get?.('ownedHomes') || [];
    return owned.includes(propId) || this.playerState?.get?.('housing') === propId;
  }

  acquireProperty(prop, mode = 'rent') {
    const price = mode === 'buy' ? prop.buyPrice : prop.rentPrice;
    if (!price || !this.playerState?.canAfford(price)) {
      this.onToast(`❌ Need ₦${price.toLocaleString()} cash to ${mode} ${prop.name}!`);
      return false;
    }
    this.playerState.spend(price);
    const owned = [...(this.playerState.get('ownedHomes') || [])];
    if (!owned.includes(prop.id)) owned.push(prop.id);
    this.playerState.set('ownedHomes', owned);
    this.playerState.set('housing', prop.id);
    this.playerState.modStat('reputation', prop.repBonus);
    this.playerState.modCreditScore(mode === 'buy' ? 35 : 15);
    if (prop.id === 'banana_mansion') this.playerState.set('bananaIslandPass', true);
    this.playerState.saveLocal();
    this.onToast(`🎉 Welcome Home! You ${mode === 'buy' ? 'BOUGHT' : 'RENTED'} ${prop.name} (+${prop.repBonus} Rep)!`);
    return true;
  }

  restAtHome(prop) {
    if (!this.playerState) return;
    this.playerState.setStat('energy', 100);
    this.playerState.setStat('health', 100);
    this.playerState.setStat('sanity', 100);
    if (prop.studyBonus) this.playerState.modStat('education', prop.studyBonus);
    this.playerState.saveLocal();
    this.onToast(
      `😴 Slept & Saved at ${prop.name}! Health, Energy & Sanity 100%${prop.studyBonus ? ` · +${prop.studyBonus} Education` : ''}!`
    );
    this.closeModal();
  }

  openPropertyModal(prop) {
    if (!this._modal) return;
    this._modalOpen = true;
    if (document.pointerLockElement) document.exitPointerLock?.();

    const owned = this.hasAccess(prop.id);
    const cash = Math.round(this.playerState?.money ?? 0);

    this._modal.innerHTML = '';
    const card = document.createElement('div');
    Object.assign(card.style, {
      width: 'min(470px, 95vw)',
      borderRadius: '14px',
      border: `2px solid ${prop.color}`,
      background: 'rgba(11, 16, 28, 0.97)',
      color: '#f8fafc',
      padding: '16px',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      boxShadow: '0 16px 46px rgba(0,0,0,0.65)',
    });

    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <div>
          <div style="font-size:15px;font-weight:900;color:#FFD700">🏠 ${prop.name}</div>
          <div style="font-size:11px;color:#9eb0cc">${prop.district} · Wallet: ₦${cash.toLocaleString()}</div>
        </div>
        <button id="home-close" type="button" style="background:rgba(255,255,255,0.1);border:none;color:#fff;border-radius:8px;padding:6px 10px;font-weight:800;cursor:pointer">✕</button>
      </div>
      <div style="font-size:12px;color:#dce6f7;line-height:1.45;margin-bottom:14px">${prop.desc}</div>
      <div id="home-actions" style="display:flex;flex-direction:column;gap:8px"></div>
    `;

    const actions = card.querySelector('#home-actions');
    if (owned) {
      actions.innerHTML = `
        <button id="home-sleep" type="button" style="padding:10px;border-radius:9px;border:none;background:#008751;color:#fff;font-weight:800;cursor:pointer">
          😴 Sleep, Restore Stats 100% & Save Game ${prop.studyBonus ? `(+${prop.studyBonus} Edu)` : ''}
        </button>
        <button id="home-wardrobe" type="button" style="padding:10px;border-radius:9px;border:1px solid #FFD700;background:rgba(255,215,0,0.14);color:#FFD700;font-weight:800;cursor:pointer">
          👕 Open Safehouse Wardrobe (Change Look & Outfit)
        </button>
      `;
      actions.querySelector('#home-sleep')?.addEventListener('click', () => this.restAtHome(prop));
      actions.querySelector('#home-wardrobe')?.addEventListener('click', () => {
        this.closeModal();
        this.onOpenWardrobe();
      });
    } else {
      if (prop.rentPrice > 0) {
        const rentBtn = document.createElement('button');
        rentBtn.type = 'button';
        rentBtn.textContent = `🔑 Rent Apartment — ₦${prop.rentPrice.toLocaleString()} (+${prop.repBonus} Rep)`;
        Object.assign(rentBtn.style, {
          padding: '10px', borderRadius: '9px', border: 'none', background: '#1565c0', color: '#fff', fontWeight: '800', cursor: 'pointer',
        });
        rentBtn.addEventListener('click', () => {
          if (this.acquireProperty(prop, 'rent')) this.openPropertyModal(prop);
        });
        actions.appendChild(rentBtn);
      }
      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.textContent = `🏡 Buy Property Outright — ₦${prop.buyPrice.toLocaleString()} (+35 Credit)`;
      Object.assign(buyBtn.style, {
        padding: '10px', borderRadius: '9px', border: 'none', background: '#008751', color: '#fff', fontWeight: '800', cursor: 'pointer',
      });
      buyBtn.addEventListener('click', () => {
        if (this.acquireProperty(prop, 'buy')) this.openPropertyModal(prop);
      });
      actions.appendChild(buyBtn);
    }

    this._modal.appendChild(card);
    this._modal.style.display = 'flex';
    card.querySelector('#home-close')?.addEventListener('click', () => this.closeModal());
  }

  closeModal() {
    this._modalOpen = false;
    if (this._modal) this._modal.style.display = 'none';
  }

  update(playerPos) {
    if (!playerPos) return;
    let best = null;
    let bestD = 9.0;
    for (const p of LAGOS_PROPERTIES) {
      const d = Math.hypot(playerPos.x - p.x, playerPos.z - p.z);
      if (d < bestD) { bestD = d; best = p; }
    }
    this._nearProp = best;
    if (this._promptBtn) {
      if (best && !this._modalOpen) {
        const owned = this.hasAccess(best.id);
        this._promptBtn.textContent = owned ? `🏠 Enter Safehouse: ${best.name}` : `🏠 Rent / Buy: ${best.name}`;
        this._promptBtn.style.display = 'block';
      } else {
        this._promptBtn.style.display = 'none';
      }
    }
  }
}
