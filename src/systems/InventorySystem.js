import * as THREE from 'three';

/**
 * InventorySystem.js
 * ---------------------------------------------------------------------------
 * Realistic Clothing-Pocket & Wearable-Bag Inventory System for Naija Open World.
 *
 * Core Realism Rule:
 *   - Wearing clothes ONLY gives you the exact number of real pockets in that
 *     outfit (e.g. Starter Tee & Shorts = 2 pockets, Jeans = 4, Cargo = 6).
 *   - To carry more items, the player MUST buy & equip a wearable bag
 *     (Crossbody Sling +4, Lagos Backpack +8, Ghana-Must-Go Heavy Duffel +14),
 *     which also renders physically in 3D on the player character!
 */

export const OUTFIT_CATALOG = {
  street_tee: {
    id: 'street_tee',
    name: 'Street Tee & Shorts',
    pockets: 2,
    pocketDesc: '2 side shorts pockets',
    price: 0,
  },
  ankara_fit: {
    id: 'ankara_fit',
    name: 'Hollandis Ankara Native',
    pockets: 3,
    pocketDesc: '2 trouser + 1 chest pocket',
    price: 24000,
  },
  casual_jeans: {
    id: 'casual_jeans',
    name: 'Ikeja Denim Jeans & Polo',
    pockets: 4,
    pocketDesc: '2 front + 2 back jeans pockets',
    price: 11000,
  },
  vi_suit: {
    id: 'vi_suit',
    name: 'Executive VI Bespoke Suit',
    pockets: 5,
    pocketDesc: '2 trouser + 2 jacket + 1 inner pocket',
    price: 65000,
  },
  cargo_hustler: {
    id: 'cargo_hustler',
    name: 'Oshodi Cargo Pants & Jacket',
    pockets: 6,
    pocketDesc: '2 hip + 2 cargo thigh + 2 jacket pockets',
    price: 16500,
  },
};

export const BAG_CATALOG = {
  none: {
    id: 'none',
    name: 'No Bag (Pockets Only)',
    extraSlots: 0,
    price: 0,
    desc: 'Rely only on the pockets in your clothes.',
  },
  sling_bag: {
    id: 'sling_bag',
    name: 'Crossbody Street Sling',
    extraSlots: 4,
    price: 8500,
    desc: '+4 inventory slots · Sleek nylon shoulder sling.',
    color: '#1f2937',
    accent: '#FFD700',
  },
  backpack: {
    id: 'backpack',
    name: 'Lagos Tech Backpack',
    extraSlots: 8,
    price: 18000,
    desc: '+8 inventory slots · Padded everyday hustle backpack.',
    color: '#0f3d2e',
    accent: '#34d399',
  },
  ghana_must_go: {
    id: 'ghana_must_go',
    name: 'Heavy Duffel / Ghana-Must-Go',
    extraSlots: 14,
    price: 35000,
    desc: '+14 inventory slots · Massive Lagos market carry pack.',
    color: '#1d4ed8',
    accent: '#ef4444',
  },
};

export const STARTER_ITEMS = [
  {
    id: 'pure_water',
    name: 'Cold Pure Water',
    category: 'food',
    desc: '+10 Energy · +8 Hunger',
    effects: { energy: 10, hunger: 8 },
  },
];

export default class InventorySystem {
  constructor(playerState, player, { onToast } = {}) {
    this.playerState = playerState;
    this.player = player;
    this.onToast = onToast || (() => {});

    this._outfitId = 'street_tee';
    this._ownedOutfits = ['street_tee'];
    this._bagId = 'none';
    this._ownedBags = ['none'];
    this._items = STARTER_ITEMS.map((it) => ({ ...it, uid: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` }));

    this._bagMeshGroup = null;
    this._modal = null;
    this._open = false;
    this._listeners = [];

    this._syncFromState();
    this._buildUI();
    this._bindEvents();
  }

  onChange(fn) {
    this._listeners.push(fn);
  }

  _emit() {
    this._syncToState();
    for (const fn of this._listeners) fn(this.getCapacity());
    if (this._open) this._renderUI();
  }

  _syncFromState() {
    if (!this.playerState) return;
    const saved = this.playerState.get?.('inventoryData');
    if (saved && typeof saved === 'object') {
      if (saved.outfitId && OUTFIT_CATALOG[saved.outfitId]) this._outfitId = saved.outfitId;
      if (Array.isArray(saved.ownedOutfits)) this._ownedOutfits = Array.from(new Set(['street_tee', ...saved.ownedOutfits]));
      if (saved.bagId && BAG_CATALOG[saved.bagId]) this._bagId = saved.bagId;
      if (Array.isArray(saved.ownedBags)) this._ownedBags = Array.from(new Set(['none', ...saved.ownedBags]));
      if (Array.isArray(saved.items)) this._items = saved.items;
    }
    this._update3DBagVisual();
  }

  _syncToState() {
    if (!this.playerState?._data) return;
    this.playerState.set('inventoryData', {
      outfitId: this._outfitId,
      ownedOutfits: this._ownedOutfits,
      bagId: this._bagId,
      ownedBags: this._ownedBags,
      items: this._items,
    });
  }

  getOutfit() {
    return OUTFIT_CATALOG[this._outfitId] || OUTFIT_CATALOG.street_tee;
  }

  getBag() {
    return BAG_CATALOG[this._bagId] || BAG_CATALOG.none;
  }

  getCapacity() {
    const outfit = this.getOutfit();
    const bag = this.getBag();
    const pocketSlots = outfit.pockets;
    const bagSlots = bag.extraSlots;
    const totalSlots = pocketSlots + bagSlots;
    const usedSlots = this._items.length;
    return {
      outfit,
      bag,
      pocketSlots,
      bagSlots,
      totalSlots,
      usedSlots,
      freeSlots: Math.max(0, totalSlots - usedSlots),
    };
  }

  hasOutfit(outfitId) {
    return this._ownedOutfits.includes(outfitId);
  }

  hasBag(bagId) {
    return this._ownedBags.includes(bagId);
  }

  unlockAndEquipOutfit(outfitId) {
    const outfit = OUTFIT_CATALOG[outfitId];
    if (!outfit) return false;
    if (!this._ownedOutfits.includes(outfitId)) this._ownedOutfits.push(outfitId);
    const capIfSwitched = outfit.pockets + this.getBag().extraSlots;
    if (this._items.length > capIfSwitched) {
      this.onToast(`Owned ${outfit.name}! Drop ${this._items.length - capIfSwitched} item(s) first to wear it (${outfit.pockets} pockets).`);
      this._emit();
      return true;
    }
    this._outfitId = outfitId;
    this._emit();
    return true;
  }

  equipOutfit(outfitId) {
    if (!this._ownedOutfits.includes(outfitId)) return false;
    const outfit = OUTFIT_CATALOG[outfitId];
    const nextTotal = outfit.pockets + this.getBag().extraSlots;
    if (this._items.length > nextTotal) {
      this.onToast(`Cannot switch to ${outfit.name} (${outfit.pockets} pockets) while holding ${this._items.length} items. Drop or use items first!`);
      return false;
    }
    this._outfitId = outfitId;
    this.onToast(`Wearing ${outfit.name} (${outfit.pockets} pockets).`);
    this._emit();
    return true;
  }

  unlockAndEquipBag(bagId) {
    const bag = BAG_CATALOG[bagId];
    if (!bag) return false;
    if (!this._ownedBags.includes(bagId)) this._ownedBags.push(bagId);
    this._bagId = bagId;
    this._update3DBagVisual();
    this._emit();
    return true;
  }

  equipBag(bagId) {
    if (!this._ownedBags.includes(bagId)) return false;
    const bag = BAG_CATALOG[bagId];
    const nextTotal = this.getOutfit().pockets + bag.extraSlots;
    if (this._items.length > nextTotal) {
      this.onToast(`Cannot switch to ${bag.name} (max ${nextTotal} slots) while carrying ${this._items.length} items! Use or drop items first.`);
      return false;
    }
    this._bagId = bagId;
    this._update3DBagVisual();
    this.onToast(bag.extraSlots > 0
      ? `Carrying ${bag.name} (+${bag.extraSlots} extra slots)!`
      : `Removed bag — using clothes pockets only (${this.getOutfit().pockets} slots).`);
    this._emit();
    return true;
  }

  /**
   * Attempt to place an item into the player's Pockets / Bag.
   * Strictly enforces realistic pocket & bag capacity!
   */
  addItem(item) {
    const cap = this.getCapacity();
    if (cap.usedSlots >= cap.totalSlots) {
      const hint = cap.bagSlots === 0
        ? `Pockets full (${cap.usedSlots}/${cap.totalSlots})! Use/drop an item or buy a Bag at any Lagos Shop.`
        : `Pockets & ${cap.bag.name} full (${cap.usedSlots}/${cap.totalSlots})! Use or drop an item first.`;
      this.onToast(hint);
      return { ok: false, reason: hint };
    }
    this._items.push({
      ...item,
      uid: `it_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    });
    this._emit();
    return { ok: true };
  }

  useItem(uid) {
    const idx = this._items.findIndex((i) => i.uid === uid);
    if (idx < 0) return false;
    const item = this._items[idx];
    if (item.effects && this.playerState) {
      for (const [k, v] of Object.entries(item.effects)) {
        this.playerState.modStat(k, v);
      }
    }
    this._items.splice(idx, 1);
    this.onToast(`Used ${item.name} (${item.desc || 'Effect applied'})`);
    this._emit();
    return true;
  }

  dropItem(uid) {
    const idx = this._items.findIndex((i) => i.uid === uid);
    if (idx < 0) return false;
    const [removed] = this._items.splice(idx, 1);
    this.onToast(`Dropped ${removed.name} to free space.`);
    this._emit();
    return true;
  }

  /** Attach or remove a visible 3D Sling Bag / Backpack / Ghana-Must-Go Duffel on the player! */
  _update3DBagVisual() {
    if (!this.player?.mesh) return;
    if (this._bagMeshGroup) {
      this._bagMeshGroup.parent?.remove(this._bagMeshGroup);
      this._bagMeshGroup = null;
    }
    if (this._bagId === 'none') return;

    const bag = this.getBag();
    const g = new THREE.Group();
    g.name = 'player_carried_bag';

    const mainMat = new THREE.MeshStandardMaterial({
      color: bag.color || '#1f2937',
      roughness: 0.72,
      metalness: 0.08,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: bag.accent || '#FFD700',
      roughness: 0.5,
      metalness: 0.25,
    });

    if (this._bagId === 'sling_bag') {
      // Sleek crossbody street sling resting on hip/back
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.11), mainMat);
      pouch.position.set(0.20, 1.04, -0.14);
      pouch.rotation.z = -0.25;
      g.add(pouch);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.56, 0.28), trimMat);
      strap.position.set(0.04, 1.24, 0.0);
      strap.rotation.z = 0.58;
      g.add(strap);
    } else if (this._bagId === 'backpack') {
      // Realistic padded backpack on upper back
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.17), mainMat);
      body.position.set(0, 1.24, -0.22);
      g.add(body);
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.20, 0.06), trimMat);
      pocket.position.set(0, 1.15, -0.32);
      g.add(pocket);
      for (const sx of [-0.12, 0.12]) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.40, 0.24), mainMat);
        st.position.set(sx, 1.28, -0.04);
        g.add(st);
      }
    } else if (this._bagId === 'ghana_must_go') {
      // Iconic Nigerian woven checkered Ghana-Must-Go heavy duffel pack!
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.50, 0.24), mainMat);
      body.position.set(0, 1.26, -0.25);
      g.add(body);
      const stripe1 = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.07, 0.25), trimMat);
      stripe1.position.set(0, 1.36, -0.25);
      g.add(stripe1);
      const stripe2 = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.07, 0.25), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }));
      stripe2.position.set(0, 1.16, -0.25);
      g.add(stripe2);
    }

    this.player.mesh.add(g);
    this._bagMeshGroup = g;
  }

  _bindEvents() {
    if (this.playerState) {
      this.playerState.on('init', () => this._syncFromState());
    }
    window.addEventListener('keydown', (e) => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.code === 'KeyI') this.toggle();
      if (e.code === 'Escape' && this._open) this.close();
    });
  }

  _buildUI() {
    const modal = document.createElement('div');
    modal.id = 'lagos-inventory-modal';
    Object.assign(modal.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '4650',
      display: 'none',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(5, 9, 18, 0.86)',
      backdropFilter: 'blur(8px)',
      padding: '14px',
      fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif",
      color: '#f8fafc',
    });
    modal.addEventListener('click', (e) => {
      if (e.target === modal) this.close();
    });
    document.body.appendChild(modal);
    this._modal = modal;
  }

  open() {
    if (!this._modal) return;
    this._open = true;
    this._modal.style.display = 'flex';
    this._renderUI();
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  close() {
    this._open = false;
    if (this._modal) this._modal.style.display = 'none';
  }

  toggle() {
    if (this._open) this.close();
    else this.open();
  }

  isOpen() {
    return this._open;
  }

  _renderUI() {
    if (!this._modal) return;
    const cap = this.getCapacity();
    const pocketItems = this._items.slice(0, cap.pocketSlots);
    const bagItems = this._items.slice(cap.pocketSlots);

    const renderSlotGrid = (count, items, emptyLabel, accent) => {
      let html = '';
      for (let i = 0; i < count; i++) {
        const it = items[i];
        if (it) {
          html += `
            <div style="padding:8px 10px;border-radius:7px;background:rgba(255,255,255,0.07);border:1px solid ${accent};display:flex;justify-content:space-between;align-items:center;gap:8px">
              <div style="min-width:0">
                <div style="font-weight:800;font-size:12px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${it.name}</div>
                <div style="font-size:10px;color:#94a3b8">${it.desc || 'Carry item'}</div>
              </div>
              <div style="display:flex;gap:4px;flex-shrink:0">
                ${it.effects ? `<button data-use="${it.uid}" style="padding:4px 8px;border:none;border-radius:4px;background:#22c55e;color:#05140a;font-size:10px;font-weight:900;cursor:pointer">USE</button>` : ''}
                <button data-drop="${it.uid}" style="padding:4px 7px;border:1px solid rgba(248,113,113,0.5);border-radius:4px;background:rgba(239,68,68,0.16);color:#fca5a5;font-size:10px;font-weight:800;cursor:pointer">DROP</button>
              </div>
            </div>`;
        } else {
          html += `
            <div style="padding:9px 10px;border-radius:7px;background:rgba(255,255,255,0.02);border:1px dashed rgba(255,255,255,0.14);color:#64748b;font-size:11px;font-weight:700">
              ${emptyLabel} #${i + 1} — Empty
            </div>`;
        }
      }
      return html;
    };

    const outfitButtons = this._ownedOutfits.map((oid) => {
      const o = OUTFIT_CATALOG[oid];
      const active = oid === this._outfitId;
      return `<button data-outfit="${oid}" style="padding:5px 9px;border-radius:6px;border:1px solid ${active ? '#FFD700' : 'rgba(255,255,255,0.16)'};background:${active ? 'rgba(255,215,0,0.2)' : 'rgba(255,255,255,0.05)'};color:${active ? '#FFD700' : '#e2e8f0'};font-size:10.5px;font-weight:800;cursor:pointer">${o.name} (${o.pockets}P)</button>`;
    }).join('');

    const bagButtons = this._ownedBags.map((bid) => {
      const b = BAG_CATALOG[bid];
      const active = bid === this._bagId;
      return `<button data-bag="${bid}" style="padding:5px 9px;border-radius:6px;border:1px solid ${active ? '#4ade80' : 'rgba(255,255,255,0.16)'};background:${active ? 'rgba(34,197,94,0.2)' : 'rgba(255,255,255,0.05)'};color:${active ? '#4ade80' : '#e2e8f0'};font-size:10.5px;font-weight:800;cursor:pointer">${b.name}${b.extraSlots ? ` (+${b.extraSlots})` : ''}</button>`;
    }).join('');

    this._modal.innerHTML = `
      <div style="width:min(640px,96vw);max-height:88vh;overflow:auto;background:#0b1322;border:1px solid rgba(255,215,0,0.45);border-radius:12px;padding:16px;box-shadow:0 24px 70px rgba(0,0,0,0.85)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;border-bottom:1px solid rgba(255,255,255,0.1);padding-bottom:10px">
          <div>
            <div style="font-size:15px;font-weight:900;letter-spacing:0.08em;color:#FFD700">INVENTORY · POCKETS &amp; CARRIED BAG</div>
            <div style="font-size:11px;color:#94a3b8">Total Space: <b style="color:#fff">${cap.usedSlots} / ${cap.totalSlots} slots</b> (${cap.pocketSlots} cloth pockets + ${cap.bagSlots} bag slots)</div>
          </div>
          <button id="inv-close-btn" type="button" style="padding:5px 11px;border:none;border-radius:6px;background:#FFD700;color:#090d16;font-weight:900;cursor:pointer">✕</button>
        </div>

        <div style="margin-bottom:12px">
          <div style="font-size:11px;font-weight:900;letter-spacing:0.06em;color:#38bdf8;margin-bottom:6px">
            CLOTHING POCKETS · ${cap.outfit.name.toUpperCase()} (${pocketItems.length}/${cap.pocketSlots} — ${cap.outfit.pocketDesc})
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:7px">
            ${renderSlotGrid(cap.pocketSlots, pocketItems, 'Pocket', 'rgba(56,189,248,0.45)')}
          </div>
        </div>

        <div style="margin-bottom:12px">
          <div style="font-size:11px;font-weight:900;letter-spacing:0.06em;color:#4ade80;margin-bottom:6px">
            CARRIED BAG · ${cap.bag.name.toUpperCase()} (${bagItems.length}/${cap.bagSlots})
          </div>
          ${cap.bagSlots > 0
            ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:7px">${renderSlotGrid(cap.bagSlots, bagItems, 'Bag Slot', 'rgba(74,222,128,0.45)')}</div>`
            : `<div style="padding:10px 12px;border-radius:8px;background:rgba(255,215,0,0.07);border:1px dashed rgba(255,215,0,0.35);font-size:11.5px;color:#e2e8f0">
                 You are only wearing clothes right now (<b>${cap.pocketSlots} pocket slots</b>). Visit <b>Yaba Tech Shop</b> or <b>Balogun Style Shop</b> to buy a <b>Crossbody Sling (+4)</b>, <b>Tech Backpack (+8)</b>, or <b>Ghana-Must-Go Duffel (+14)</b>!
               </div>`}
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;border-top:1px solid rgba(255,255,255,0.1);padding-top:10px">
          <div>
            <div style="font-size:10px;font-weight:900;color:#94a3b8;margin-bottom:5px">OWNED CLOTHES (POCKET CAPACITY)</div>
            <div style="display:flex;flex-wrap:wrap;gap:5px">${outfitButtons}</div>
          </div>
          <div>
            <div style="font-size:10px;font-weight:900;color:#94a3b8;margin-bottom:5px">OWNED BAGS (CARRIED ON BACK/SIDE)</div>
            <div style="display:flex;flex-wrap:wrap;gap:5px">${bagButtons}</div>
          </div>
        </div>
      </div>
    `;

    this._modal.querySelector('#inv-close-btn')?.addEventListener('click', () => this.close());
    this._modal.querySelectorAll('[data-use]').forEach((b) =>
      b.addEventListener('click', () => this.useItem(b.dataset.use))
    );
    this._modal.querySelectorAll('[data-drop]').forEach((b) =>
      b.addEventListener('click', () => this.dropItem(b.dataset.drop))
    );
    this._modal.querySelectorAll('[data-outfit]').forEach((b) =>
      b.addEventListener('click', () => this.equipOutfit(b.dataset.outfit))
    );
    this._modal.querySelectorAll('[data-bag]').forEach((b) =>
      b.addEventListener('click', () => this.equipBag(b.dataset.bag))
    );
  }
}
