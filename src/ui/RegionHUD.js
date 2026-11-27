import { getRegionAt, REGION_LIST } from '../world/LagosRegions.js';

/**
 * RegionHUD.js
 * ---------------------------------------------------------------------------
 * Compact live Region status pill + tappable 4-Region Lagos Guide & Fast
 * Travel modal (press `M` or tap the Region badge on mobile/desktop).
 *
 * Updates live as the player crosses between:
 *   - Rural Region       (Epe / Ibeju Outskirts — NW)
 *   - Ghetto Region      (Ajegunle / Mushin — NE)
 *   - First Class Region (Lekki Phase 1 / Victoria Island — SW)
 *   - Celebrities Region (Banana Island / Old Ikoyi — SE)
 */

const QUADRANT_BY_ID = {
  rural:       'NW · Mainland Outskirts',
  ghetto:      'NE · Mainland Core',
  first_class: 'SW · Lekki / VI',
  celebrities: 'SE · Island Waterfront',
};

export default class RegionHUD {
  constructor(player) {
    this._player = player;
    this._currentId = null;
    this._modalOpen = false;
    this._pill = null;
    this._modal = null;
    this._build();
  }

  _build() {
    // 1. Compact live Region badge pill (top-center, safely below fullscreen chip)
    const pill = document.createElement('button');
    pill.id = 'lagos-region-pill';
    pill.type = 'button';
    Object.assign(pill.style, {
      position: 'fixed',
      top: '46px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '1600',
      display: 'none',
      alignItems: 'center',
      gap: '7px',
      padding: '5px 11px',
      borderRadius: '999px',
      border: '1px solid rgba(255,215,0,0.45)',
      background: 'rgba(10, 14, 24, 0.84)',
      color: '#ffffff',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '11px',
      fontWeight: '600',
      letterSpacing: '0.2px',
      cursor: 'pointer',
      pointerEvents: 'auto',
      boxShadow: '0 4px 14px rgba(0,0,0,0.45)',
      whiteSpace: 'nowrap',
      maxWidth: '92vw',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      backdropFilter: 'blur(6px)',
    });
    pill.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleModal();
    });
    pill.addEventListener('touchstart', (e) => {
      e.stopPropagation();
    }, { passive: true });
    document.body.appendChild(pill);
    this._pill = pill;

    // 2. Full 4-Region Lagos Map & Fast-Travel Guide modal
    const modal = document.createElement('div');
    modal.id = 'lagos-region-modal';
    Object.assign(modal.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '5000',
      display: 'none',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(4, 8, 16, 0.84)',
      backdropFilter: 'blur(6px)',
      padding: '12px',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      color: '#f2f4f8',
    });

    const card = document.createElement('div');
    Object.assign(card.style, {
      width: 'min(860px, 96vw)',
      maxHeight: '90vh',
      overflowY: 'auto',
      borderRadius: '14px',
      border: '1px solid rgba(255,215,0,0.35)',
      background: 'linear-gradient(180deg, #101829 0%, #0b111e 100%)',
      padding: '16px',
      boxShadow: '0 16px 48px rgba(0,0,0,0.7)',
    });

    const header = document.createElement('div');
    Object.assign(header.style, {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: '12px',
      gap: '8px',
    });
    header.innerHTML = `
      <div>
        <div style="font-size:16px;font-weight:800;color:#FFD700">LAGOS 4 REGIONS · 1.3 KM OPEN WORLD</div>
        <div style="font-size:11px;color:#9eb0cc">Authentic Lagos zones — tap any Region to Fast Travel & explore</div>
      </div>
    `;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '✕ Close';
    Object.assign(closeBtn.style, {
      padding: '6px 12px',
      borderRadius: '8px',
      border: '1px solid rgba(255,255,255,0.22)',
      background: 'rgba(255,255,255,0.08)',
      color: '#fff',
      fontWeight: '700',
      fontSize: '12px',
      cursor: 'pointer',
    });
    closeBtn.addEventListener('click', () => this.closeModal());
    header.appendChild(closeBtn);
    card.appendChild(header);

    const grid = document.createElement('div');
    Object.assign(grid.style, {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
      gap: '10px',
    });

    for (const reg of REGION_LIST) {
      const color = reg.accentColor || reg.badgeColor || '#FFD700';
      const quad  = QUADRANT_BY_ID[reg.id] || reg.id.toUpperCase();

      const box = document.createElement('div');
      Object.assign(box.style, {
        borderRadius: '11px',
        border: `1px solid ${color}66`,
        background: 'rgba(255,255,255,0.04)',
        padding: '11px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
      });

      box.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
          <span style="font-size:13px;font-weight:800;color:${color}">${reg.tier}</span>
          <span style="font-size:10px;padding:2px 7px;border-radius:999px;background:${color}28;color:${color};font-weight:700">${quad}</span>
        </div>
        <div style="font-size:11.5px;font-weight:700;color:#dce6f7">${reg.name}</div>
        <div style="font-size:10.5px;line-height:1.45;color:#b4c3db">
          <div><b>⚡ NEPA:</b> ${reg.power.band} (${reg.power.hoursPerDay} · ${reg.power.disco})</div>
          <div><b>💧 Water:</b> ${reg.water.summary}</div>
          <div><b>🛣️ Roads:</b> ${reg.roads.maintained}</div>
          <div><b>🏠 Rent:</b> ${reg.housing.rentDisplay} · Buy: ${reg.housing.buyDisplay}</div>
          <div style="opacity:0.85;font-size:10px">${reg.housing.paymentStyle}</div>
          <div><b>🗣️ NPCs:</b> ${reg.npcs.behavior}</div>
        </div>
      `;

      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.textContent = `Travel to ${reg.tier} →`;
      Object.assign(goBtn.style, {
        marginTop: 'auto',
        padding: '7px 10px',
        borderRadius: '8px',
        border: 'none',
        background: color,
        color: '#0b101b',
        fontWeight: '800',
        fontSize: '11.5px',
        cursor: 'pointer',
      });
      goBtn.addEventListener('click', () => {
        if (this._player) {
          this._player.setPosition(reg.spawn.x, 0.25, reg.spawn.z);
          this._player.cameraYaw = reg.spawn.yaw;
        }
        this.closeModal();
        this.update(true);
      });
      box.appendChild(goBtn);
      grid.appendChild(box);
    }

    card.appendChild(grid);
    modal.appendChild(card);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) this.closeModal();
    });
    document.body.appendChild(modal);
    this._modal = modal;

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyM') this.toggleModal();
      if (e.code === 'Escape' && this._modalOpen) this.closeModal();
    });
  }

  show() {
    if (this._pill) this._pill.style.display = 'flex';
    this.update(true);
  }

  openModal() {
    this._modalOpen = true;
    if (this._modal) this._modal.style.display = 'flex';
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  closeModal() {
    this._modalOpen = false;
    if (this._modal) this._modal.style.display = 'none';
  }

  toggleModal() {
    if (this._modalOpen) this.closeModal();
    else this.openModal();
  }

  /** Called periodically from the frame loop; returns current region metadata. */
  update(force = false) {
    const pos = this._player?.body?.position || { x: 0, z: 0 };
    const reg = getRegionAt(pos.x, pos.z);
    if (!force && reg.id === this._currentId) return reg;
    this._currentId = reg.id;

    const color = reg.accentColor || reg.badgeColor || '#FFD700';
    if (this._pill) {
      this._pill.style.borderColor = `${color}aa`;
      this._pill.innerHTML = `
        <span style="width:8px;height:8px;border-radius:50%;background:${color};display:inline-block;flex-shrink:0"></span>
        <span><b>${reg.shortLabel}</b></span>
        <span style="opacity:0.78">| ⚡ ${reg.power.band}</span>
        <span style="padding:1px 6px;border-radius:6px;background:rgba(255,215,0,0.18);color:#FFD700;font-size:10px">REGIONS ▾</span>
      `;
    }
    return reg;
  }
}
