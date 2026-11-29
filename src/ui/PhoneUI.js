/**
 * PhoneUI.js — Sleek GTA V-Style Naija Smartphone!
 * ---------------------------------------------------------------------------
 * Replaces cluttered top-screen buttons with a clean smartphone app hub
 * triggered by the on-screen PHONE button or pressing `P` on desktop.
 */

export default class PhoneUI {
  constructor({
    playerState,
    regionHUD,
    missionSystem,
    drivingSystem,
    miniMap,
    inventorySystem,
    statsHUD,
    cloudSave,
    getDistrictName,
    getTimeText,
    onToast,
  } = {}) {
    this._ps = playerState;
    this._regionHUD = regionHUD;
    this._missionSystem = missionSystem;
    this._drivingSystem = drivingSystem;
    this._miniMap = miniMap;
    this._inventory = inventorySystem;
    this._statsHUD = statsHUD;
    this._cloudSave = cloudSave;
    this._getDistrictName = getDistrictName || (() => 'Lagos');
    this._getTimeText = getTimeText || (() => '10:30 AM');
    this._onToast = onToast || (() => {});

    this._el = null;
    this._open = false;
    this._build();
    this._bindKeys();
  }

  _build() {
    const wrap = document.createElement('div');
    wrap.id = 'gta-naija-phone';
    Object.assign(wrap.style, {
      position: 'fixed',
      right: '16px',
      bottom: '16px',
      width: '248px',
      borderRadius: '24px',
      background: 'linear-gradient(180deg, #0b1220 0%, #111c33 100%)',
      border: '3px solid #334155',
      boxShadow: '0 22px 60px rgba(0,0,0,0.85), inset 0 0 0 1px rgba(255,255,255,0.12)',
      zIndex: '4600',
      display: 'none',
      flexDirection: 'column',
      overflow: 'hidden',
      fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif",
      color: '#f8fafc',
      userSelect: 'none',
    });
    this._el = wrap;
    document.body.appendChild(wrap);
  }

  _bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.code === 'KeyP') this.toggle();
      if (e.code === 'Escape' && this._open) this.close();
    });
  }

  open() {
    if (!this._el) return;
    this._open = true;
    this._el.style.display = 'flex';
    this._render();
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  close() {
    this._open = false;
    if (this._el) this._el.style.display = 'none';
  }

  toggle() {
    if (this._open) this.close();
    else this.open();
  }

  isOpen() {
    return this._open;
  }

  _render() {
    if (!this._el) return;
    const cash = this._ps?.moneyFormatted || '₦50,000';
    const bank = `₦${Number(this._ps?.get?.('bankBalance') || 0).toLocaleString()}`;
    const cap = this._inventory?.getCapacity?.();
    const invSummary = cap ? `${cap.usedSlots}/${cap.totalSlots}` : '0/2';

    const apps = [
      { id: 'rides',  label: 'RIDES',   sub: 'Bolt · Okada', bg: '#16a34a', fg: '#ffffff' },
      { id: 'jobs',   label: 'JOBS',    sub: 'NPC Contacts', bg: '#eab308', fg: '#090d16' },
      { id: 'cars',   label: 'GARAGE',  sub: 'My Vehicles',  bg: '#0284c7', fg: '#ffffff' },
      { id: 'map',    label: 'GPS MAP', sub: 'Regions',      bg: '#7c3aed', fg: '#ffffff' },
      { id: 'bag',    label: 'POCKETS', sub: `${invSummary} Slots`, bg: '#ea580c', fg: '#ffffff' },
      { id: 'ads',    label: 'AD RATE', sub: 'Billboards',   bg: '#db2777', fg: '#ffffff' },
    ];

    this._el.innerHTML = `
      <div style="padding:8px 14px 6px;display:flex;justify-content:space-between;align-items:center;font-size:10px;font-weight:800;color:#94a3b8;background:rgba(0,0,0,0.35)">
        <span>${this._getTimeText()} · 5G</span>
        <span style="width:42px;height:5px;border-radius:99px;background:#1e293b;display:inline-block"></span>
        <button id="phone-close" type="button" style="border:none;background:none;color:#f87171;font-weight:900;font-size:13px;cursor:pointer;padding:0">✕</button>
      </div>

      <div style="padding:10px 14px 8px;background:linear-gradient(135deg, rgba(16,185,129,0.16), rgba(59,130,246,0.14));border-bottom:1px solid rgba(255,255,255,0.08)">
        <div style="font-size:9.5px;font-weight:800;letter-spacing:0.08em;color:#94a3b8">NAIJA SMARTPHONE</div>
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:3px">
          <span style="font-size:16px;font-weight:900;color:#4ade80">${cash}</span>
          <span style="font-size:10px;font-weight:800;color:#60a5fa">BANK ${bank}</span>
        </div>
      </div>

      <div style="padding:12px;display:grid;grid-template-columns:repeat(2,1fr);gap:8px">
        ${apps.map((a) => `
          <button data-app="${a.id}" type="button" style="padding:10px 8px;border:none;border-radius:12px;background:${a.bg};color:${a.fg};text-align:left;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.35)">
            <div style="font-size:11.5px;font-weight:900;letter-spacing:0.04em">${a.label}</div>
            <div style="font-size:9.5px;opacity:0.86;font-weight:700;margin-top:2px">${a.sub}</div>
          </button>
        `).join('')}
      </div>

      <div style="padding:0 12px 12px;display:flex;gap:6px">
        <button id="phone-cloud-save" type="button" style="flex:1;padding:7px;border-radius:8px;border:1px solid rgba(56,189,248,0.45);background:rgba(14,165,233,0.16);color:#38bdf8;font-size:10.5px;font-weight:900;cursor:pointer">CLOUD SAVE</button>
        <button id="phone-pause" type="button" style="padding:7px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.07);color:#e2e8f0;font-size:10.5px;font-weight:800;cursor:pointer">MENU</button>
      </div>
    `;

    this._el.querySelector('#phone-close')?.addEventListener('click', () => this.close());
    this._el.querySelector('#phone-pause')?.addEventListener('click', () => {
      this.close();
      window.dispatchEvent(new CustomEvent('naija:togglePause'));
    });
    this._el.querySelector('#phone-cloud-save')?.addEventListener('click', async () => {
      if (!this._cloudSave || !this._ps) return;
      await this._cloudSave.saveToCloud(this._ps, {
        playerName: this._ps.get?.('character')?.name || 'Lagos Hustler',
        district: this._getDistrictName(),
      });
      this._onToast('Progress saved to Supabase Cloud!');
    });

    this._el.querySelectorAll('[data-app]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const app = btn.dataset.app;
        this.close();
        if (app === 'rides') this._regionHUD?.openModal?.();
        else if (app === 'jobs') this._missionSystem?.openBoard?.();
        else if (app === 'cars') this._drivingSystem?.openGarageModal?.();
        else if (app === 'map') this._miniMap?.openFullMap?.();
        else if (app === 'bag') this._inventory?.open?.();
        else if (app === 'ads') this._statsHUD?.openAdModal?.();
      });
    });
  }
}
