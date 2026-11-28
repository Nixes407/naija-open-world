import {
  BANANA_ISLAND_GATES,
  BANANA_ISLAND_PASS_COST,
  getRegionAt,
  hasBananaIslandAccess,
  LAGOS_REGIONS,
  LAGOS_TRANSPORT_MODES,
  REGION_LIST,
} from '../world/LagosRegions.js';

/**
 * RegionHUD.js
 * ---------------------------------------------------------------------------
 * 1. GTA-style 2-SECOND REGION ENTRY NOTIFICATION POPUP:
 *    Any time the player crosses into a new Lagos Region (walking or riding),
 *    a crisp Region Banner slides in and disappears automatically after 2 secs!
 *
 * 2. ZERO TELEPORTING — LAGOS TRANSPORT & REGIONS HUB (tap pill or press M):
 *    - Tab 1: Book Real Lagos Transport (Okada, Danfo Bus, Bolt, Uber Comfort)
 *      with real 2026 Lagos fares, LASG Okada Ban enforcement, and Banana Island
 *      Security Gate Pass checks.
 *    - Tab 2: Read-only 4-Region Lagos Guide (architecture, water, NEPA, rent,
 *      NPCs, access requirements).
 *
 * 3. LIVE BANANA ISLAND MANNED SECURITY GATEHOUSE CHECKPOINT:
 *    Approaching a Banana Island security gate without clearance opens an
 *    interactive Security Guard popup to verify VIP Rep ≥ 80 or buy a ₦150K
 *    24hr Host Concierge Access Pass — unlocking the physical boom barriers!
 */

const QUADRANT_BY_ID = {
  epe:           'Epe Div · NW Outskirts',
  alaba:         'Badagry Div · West Market',
  ikeja:         'Ikeja Div · State Capital',
  yaba:          'Mainland · Tech & Tejuosho',
  oshodi:        'Ikeja Div · Mainland Core',
  mile12:        'Ikorodu Div · NE Food Hub',
  lagos_island:  'Lagos Island · Balogun CBD',
  vi:            'Eti-Osa · Corporate Skyline',
  lekki:         'Eti-Osa · First-Class Hub',
  banana_island: 'Eti-Osa · Restricted Enclave',
};

export default class RegionHUD {
  constructor(player, { playerState, transportSystem, onUnlockBananaIsland } = {}) {
    this._player = player;
    this._playerState = playerState || null;
    this._transport = transportSystem || null;
    this._onUnlockBananaIsland = onUnlockBananaIsland || (() => {});

    this._currentId = null;
    this._modalOpen = false;
    this._activeTab = 'ride';
    this._selectedDest = 'lekki';
    this._toastTimer = null;
    this._gatePromptCooldown = 0;
    this._gateModalOpen = false;

    this._pill = null;
    this._toast = null;
    this._modal = null;
    this._modalBody = null;
    this._gateModal = null;
    this._build();
  }

  _build() {
    // 1. Compact live Region status pill (top-center, below fullscreen toggle)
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
      background: 'rgba(10, 14, 24, 0.86)',
      color: '#ffffff',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '11px',
      fontWeight: '600',
      cursor: 'pointer',
      pointerEvents: 'auto',
      boxShadow: '0 4px 14px rgba(0,0,0,0.45)',
      whiteSpace: 'nowrap',
      maxWidth: '94vw',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      backdropFilter: 'blur(6px)',
    });
    pill.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleModal();
    });
    pill.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    document.body.appendChild(pill);
    this._pill = pill;

    // 2. 2-Second Region Entry Notification Popup Toast!
    const toast = document.createElement('div');
    toast.id = 'lagos-region-toast';
    Object.assign(toast.style, {
      position: 'fixed',
      top: '86px',
      left: '50%',
      transform: 'translate(-50%, -12px)',
      zIndex: '2500',
      display: 'none',
      flexDirection: 'column',
      alignItems: 'center',
      textAlign: 'center',
      gap: '2px',
      padding: '10px 20px',
      borderRadius: '12px',
      border: '1.5px solid #FFD700',
      background: 'linear-gradient(180deg, rgba(12,18,32,0.94) 0%, rgba(8,12,22,0.92) 100%)',
      color: '#ffffff',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      boxShadow: '0 10px 30px rgba(0,0,0,0.65)',
      pointerEvents: 'none',
      opacity: '0',
      transition: 'opacity 0.25s ease, transform 0.25s ease',
      minWidth: '220px',
      maxWidth: '90vw',
    });
    document.body.appendChild(toast);
    this._toast = toast;

    // 3. Lagos Transport Booking & 4-Region Rules Modal (NO TELEPORTING!)
    const modal = document.createElement('div');
    modal.id = 'lagos-region-modal';
    Object.assign(modal.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '5000',
      display: 'none',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(4, 8, 16, 0.85)',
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
      flexWrap: 'wrap',
    });
    header.innerHTML = `
      <div>
        <div style="font-size:16px;font-weight:800;color:#FFD700">LAGOS TRANSPORT &amp; REGIONS</div>
        <div style="font-size:11px;color:#9eb0cc">No teleporting — walk or book Okada, Danfo, Bolt or Uber across Lagos</div>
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

    // Tab bar: Book Ride vs Region Rules
    const tabBar = document.createElement('div');
    Object.assign(tabBar.style, { display: 'flex', gap: '8px', marginBottom: '12px' });
    this._tabRideBtn = this._makeTabBtn('🚕 Book Uber / Bolt / Bus / Okada', 'ride');
    this._tabInfoBtn = this._makeTabBtn('🗺️ Lagos Regions & Gate Rules', 'info');
    tabBar.appendChild(this._tabRideBtn);
    tabBar.appendChild(this._tabInfoBtn);
    card.appendChild(tabBar);

    const body = document.createElement('div');
    card.appendChild(body);
    this._modalBody = body;

    modal.appendChild(card);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) this.closeModal();
    });
    document.body.appendChild(modal);
    this._modal = modal;

    // 4. Interactive Banana Island Security Gatehouse Guard Popup
    const gateModal = document.createElement('div');
    gateModal.id = 'banana-island-gate-modal';
    Object.assign(gateModal.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '5200',
      display: 'none',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(4, 8, 16, 0.80)',
      backdropFilter: 'blur(5px)',
      padding: '14px',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      color: '#f2f4f8',
    });
    document.body.appendChild(gateModal);
    this._gateModal = gateModal;

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyM') this.toggleModal();
      if (e.code === 'Escape') {
        if (this._modalOpen) this.closeModal();
        if (this._gateModalOpen) this.closeGateModal();
      }
    });
  }

  _makeTabBtn(label, tabId) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    Object.assign(b.style, {
      flex: '1',
      padding: '8px 10px',
      borderRadius: '9px',
      border: '1px solid rgba(255,215,0,0.35)',
      background: 'rgba(255,255,255,0.06)',
      color: '#dce6f7',
      fontWeight: '700',
      fontSize: '12px',
      cursor: 'pointer',
    });
    b.addEventListener('click', () => {
      this._activeTab = tabId;
      this._renderModalContent();
    });
    return b;
  }

  /** Shows the crisp GTA-style Region Entry Banner for exactly 2 seconds (2000ms)! */
  showRegionBanner(reg, customSubtitle = null) {
    if (!this._toast || !reg) return;
    const color = reg.accentColor || reg.badgeColor || '#FFD700';
    const sub = customSubtitle || `⚡ ${reg.power.band} (${reg.power.hoursPerDay})  •  ${reg.access.badge}`;
    this._toast.style.borderColor = color;
    this._toast.innerHTML = `
      <div style="font-size:10px;letter-spacing:1.6px;font-weight:700;color:#9eb0cc;text-transform:uppercase">ENTERING REGION</div>
      <div style="font-size:18px;font-weight:900;color:${color};letter-spacing:0.4px">${reg.tier.toUpperCase()}</div>
      <div style="font-size:12px;font-weight:700;color:#f5f7fb">${reg.name}</div>
      <div style="font-size:10.5px;color:#b8c7de;margin-top:2px">${sub}</div>
    `;
    this._toast.style.display = 'flex';
    // Trigger smooth fade-in
    requestAnimationFrame(() => {
      if (!this._toast) return;
      this._toast.style.opacity = '1';
      this._toast.style.transform = 'translate(-50%, 0px)';
    });

    if (this._toastTimer) clearTimeout(this._toastTimer);
    // Disappear cleanly after 2 seconds (2000ms)!
    this._toastTimer = setTimeout(() => {
      if (!this._toast) return;
      this._toast.style.opacity = '0';
      this._toast.style.transform = 'translate(-50%, -12px)';
      setTimeout(() => {
        if (this._toast && this._toast.style.opacity === '0') {
          this._toast.style.display = 'none';
        }
      }, 260);
    }, 2000);
  }

  _renderModalContent() {
    if (!this._modalBody) return;
    const isRide = this._activeTab === 'ride';
    this._tabRideBtn.style.background = isRide ? '#FFD700' : 'rgba(255,255,255,0.06)';
    this._tabRideBtn.style.color      = isRide ? '#0b101b' : '#dce6f7';
    this._tabInfoBtn.style.background = !isRide ? '#FFD700' : 'rgba(255,255,255,0.06)';
    this._tabInfoBtn.style.color      = !isRide ? '#0b101b' : '#dce6f7';

    if (isRide) this._renderRideBookingTab();
    else this._renderRegionsGuideTab();
  }

  _renderRideBookingTab() {
    const pos = this._player?.body?.position || { x: 0, z: 0 };
    const curReg = getRegionAt(pos.x, pos.z);
    if (this._selectedDest === curReg.id) {
      const alt = REGION_LIST.find((r) => r.id !== curReg.id);
      if (alt) this._selectedDest = alt.id;
    }

    const wallet = this._playerState?.money ?? 0;
    const hasPass = hasBananaIslandAccess(this._playerState);

    this._modalBody.innerHTML = '';

    // Wallet & Current Location bar
    const statusBar = document.createElement('div');
    Object.assign(statusBar.style, {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: '8px',
      padding: '8px 11px',
      borderRadius: '10px',
      background: 'rgba(255,255,255,0.05)',
      marginBottom: '12px',
      fontSize: '11.5px',
    });
    statusBar.innerHTML = `
      <div>📍 Currently in: <b style="color:${curReg.accentColor}">${curReg.shortLabel}</b></div>
      <div>💰 Wallet: <b style="color:#4caf50">₦${Math.round(wallet).toLocaleString()}</b>
        &nbsp;·&nbsp; Banana Island Pass: <b style="color:${hasPass ? '#4caf50' : '#ff8a65'}">${hasPass ? '✅ CLEARED' : '🔒 LOCKED'}</b>
      </div>
    `;
    this._modalBody.appendChild(statusBar);

    // Step 1: Pick Destination District (All 10 Real Lagos Districts!)
    const destTitle = document.createElement('div');
    destTitle.textContent = '1. Select Destination across Lagos (10 Districts · 5 IBILE Divisions):';
    Object.assign(destTitle.style, { fontSize: '12px', fontWeight: '700', color: '#FFD700', marginBottom: '7px' });
    this._modalBody.appendChild(destTitle);

    const destRow = document.createElement('div');
    Object.assign(destRow.style, {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
      gap: '6px',
      marginBottom: '12px',
    });

    for (const reg of REGION_LIST) {
      const active = this._selectedDest === reg.id;
      const isHere = curReg.id === reg.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      Object.assign(btn.style, {
        textAlign: 'left',
        padding: '7px 9px',
        borderRadius: '9px',
        border: active ? `2px solid ${reg.accentColor}` : '1px solid rgba(255,255,255,0.14)',
        background: active ? `${reg.badgeColor}44` : 'rgba(255,255,255,0.04)',
        color: '#fff',
        cursor: 'pointer',
      });
      const jamTag = reg.trafficJamLevel >= 0.85 ? ' · 🚦 Go-Slow' : '';
      btn.innerHTML = `
        <div style="font-size:11.5px;font-weight:800;color:${reg.accentColor}">${reg.name} ${isHere ? '(Here)' : ''}</div>
        <div style="font-size:9.5px;color:#dce6f7">${reg.tier}${jamTag}</div>
        <div style="font-size:9px;color:#9eb0cc;margin-top:2px">${reg.access.badge}</div>
      `;
      btn.addEventListener('click', () => {
        this._selectedDest = reg.id;
        this._renderRideBookingTab();
      });
      destRow.appendChild(btn);
    }
    this._modalBody.appendChild(destRow);

    // Step 2: Pick Transport Mode (Okada / Danfo / Bolt / Uber)
    const modeTitle = document.createElement('div');
    modeTitle.textContent = '2. Choose Transport (drives live on Lagos roads — NO teleporting):';
    Object.assign(modeTitle.style, { fontSize: '12px', fontWeight: '700', color: '#FFD700', marginBottom: '7px' });
    this._modalBody.appendChild(modeTitle);

    const modeGrid = document.createElement('div');
    Object.assign(modeGrid.style, {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
      gap: '9px',
    });

    for (const mode of LAGOS_TRANSPORT_MODES) {
      const est = this._transport
        ? this._transport.estimateRide(mode.id, this._selectedDest)
        : { allowed: false, reason: 'Transport unavailable', fare: mode.baseFare, distance: 300, etaSec: 12 };

      const card = document.createElement('div');
      Object.assign(card.style, {
        borderRadius: '10px',
        border: est.allowed ? '1px solid rgba(76,175,80,0.45)' : '1px solid rgba(255,100,100,0.35)',
        background: 'rgba(255,255,255,0.04)',
        padding: '10px 11px',
        display: 'flex',
        flexDirection: 'column',
        gap: '5px',
      });

      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span style="font-size:13.5px;font-weight:800">${mode.icon} ${mode.name}</span>
          <span style="font-size:12.5px;font-weight:800;color:#FFD700">₦${(est.fare ?? 0).toLocaleString()}</span>
        </div>
        <div style="font-size:10.5px;color:#b4c3db">${mode.tagline}</div>
        <div style="font-size:10.5px;color:#8fa6c9">🛣️ ~${est.distance}m road trip · ⏱️ ~${est.etaSec}s drive</div>
      `;

      if (!est.allowed) {
        const warn = document.createElement('div');
        warn.textContent = `⛔ ${est.reason}`;
        Object.assign(warn.style, {
          fontSize: '10.5px',
          color: '#ffab91',
          background: 'rgba(211,47,47,0.18)',
          padding: '6px 8px',
          borderRadius: '7px',
          marginTop: 'auto',
        });
        card.appendChild(warn);

        // If blocked ONLY by Banana Island Security Gate, offer quick Security Pass purchase right here!
        if (est.blockedBy === 'security_gate') {
          const passBtn = document.createElement('button');
          passBtn.type = 'button';
          passBtn.textContent = `🔑 Buy Banana Island Gate Pass (₦${BANANA_ISLAND_PASS_COST.toLocaleString()})`;
          Object.assign(passBtn.style, {
            padding: '7px 10px',
            borderRadius: '8px',
            border: 'none',
            background: '#FFE082',
            color: '#0b101b',
            fontWeight: '800',
            fontSize: '11px',
            cursor: 'pointer',
          });
          passBtn.addEventListener('click', () => {
            if (this._tryPurchaseBananaIslandPass()) {
              this._renderRideBookingTab();
            }
          });
          card.appendChild(passBtn);
        }
      } else {
        const goBtn = document.createElement('button');
        goBtn.type = 'button';
        goBtn.textContent = `Book ${mode.name} (₦${est.fare.toLocaleString()}) →`;
        Object.assign(goBtn.style, {
          marginTop: 'auto',
          padding: '8px 10px',
          borderRadius: '8px',
          border: 'none',
          background: '#4caf50',
          color: '#08120a',
          fontWeight: '800',
          fontSize: '11.5px',
          cursor: 'pointer',
        });
        goBtn.addEventListener('click', () => {
          const res = this._transport?.bookRide(mode.id, this._selectedDest);
          if (res?.ok) this.closeModal();
        });
        card.appendChild(goBtn);
      }

      modeGrid.appendChild(card);
    }

    this._modalBody.appendChild(modeGrid);
  }

  _renderRegionsGuideTab() {
    this._modalBody.innerHTML = '';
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
          <span style="font-size:13px;font-weight:800;color:${color}">${reg.name}</span>
          <span style="font-size:10px;padding:2px 7px;border-radius:999px;background:${color}28;color:${color};font-weight:700">${reg.access.badge}</span>
        </div>
        <div style="font-size:11px;font-weight:700;color:#dce6f7">${reg.tier} <span style="opacity:0.68;font-weight:500">· ${reg.division || quad}</span></div>
        <div style="font-size:10.5px;line-height:1.45;color:#b4c3db">
          <div><b>🏪 Market:</b> ${reg.market?.name || 'Local Shops'} — ${reg.market?.specialty || ''}</div>
          <div><b>🚦 Traffic & Crowds:</b> ${reg.trafficJamLevel >= 0.85 ? 'Heavy Go-Slow Hold-Ups' : reg.trafficJamLevel >= 0.55 ? 'Busy Rush-Hour Traffic' : 'Calm / Smooth'} · Crowd ${Math.round((reg.crowdDensity || 0.5) * 100)}%</div>
          <div><b>🚧 Entry Rule:</b> ${reg.access.requirement}</div>
          <div><b>⚡ NEPA:</b> ${reg.power.band} (${reg.power.hoursPerDay} · ${reg.power.disco})</div>
          <div><b>💧 Water:</b> ${reg.water.summary}</div>
          <div><b>🏠 Rent:</b> ${reg.housing.rentDisplay} · Buy: ${reg.housing.buyDisplay}</div>
        </div>
      `;
      grid.appendChild(box);
    }
    this._modalBody.appendChild(grid);
  }

  _tryPurchaseBananaIslandPass() {
    if (!this._playerState) return false;
    if (hasBananaIslandAccess(this._playerState)) return true;
    if (!this._playerState.canAfford(BANANA_ISLAND_PASS_COST)) {
      this.showRegionBanner(LAGOS_REGIONS.celebrities, `Need ₦${BANANA_ISLAND_PASS_COST.toLocaleString()} for Host Concierge Pass!`);
      return false;
    }
    this._playerState.spend(BANANA_ISLAND_PASS_COST);
    this._playerState.set('bananaIslandPass', true);
    this._onUnlockBananaIsland();
    this.showRegionBanner(LAGOS_REGIONS.celebrities, '✅ Banana Island Security Cleared — Boom Barriers Opening!');
    return true;
  }

  /** Interactive Security Guard checkpoint popup when walking up to a Banana Island Gate! */
  openGateModal(gate) {
    if (this._gateModalOpen || !this._gateModal) return;
    this._gateModalOpen = true;
    if (document.pointerLockElement) document.exitPointerLock?.();

    const wallet = this._playerState?.money ?? 0;
    const rep = this._playerState?.getStat?.('reputation') ?? 0;
    const canBuy = wallet >= BANANA_ISLAND_PASS_COST;

    this._gateModal.innerHTML = `
      <div style="width:min(420px, 94vw);border-radius:14px;border:1.5px solid #FFE082;background:#0e1628;padding:18px;box-shadow:0 16px 44px rgba(0,0,0,0.8)">
        <div style="font-size:14px;font-weight:900;color:#FFE082;margin-bottom:4px">🔒 ${gate.label.toUpperCase()}</div>
        <div style="font-size:12px;color:#dce6f7;line-height:1.5;margin-bottom:12px">
          <b>Estate Security Officer:</b> "Good day! Banana Island is a strictly gated residential enclave.
          No Danfos, no Okadas, and no unverified visitors. Show your Resident ID, VIP Reputation (≥ 80),
          or obtain a verified Host Concierge Access Code."
        </div>
        <div style="font-size:11px;color:#9eb0cc;background:rgba(255,255,255,0.05);padding:8px 10px;border-radius:8px;margin-bottom:12px">
          Your Reputation: <b>${rep} / 80</b> &nbsp;·&nbsp; Wallet: <b style="color:#4caf50">₦${Math.round(wallet).toLocaleString()}</b>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button id="gate-buy-pass" type="button" style="
            flex:1;padding:9px 12px;border-radius:9px;border:none;
            background:${canBuy ? '#FFE082' : '#4a5568'};color:#0b101b;font-weight:800;font-size:12px;cursor:${canBuy ? 'pointer' : 'not-allowed'}
          ">🔑 Pay ₦${BANANA_ISLAND_PASS_COST.toLocaleString()} Gate Pass</button>
          <button id="gate-turn-back" type="button" style="
            padding:9px 14px;border-radius:9px;border:1px solid rgba(255,255,255,0.22);
            background:rgba(255,255,255,0.08);color:#fff;font-weight:700;font-size:12px;cursor:pointer
          ">Turn Back</button>
        </div>
      </div>
    `;
    this._gateModal.style.display = 'flex';

    this._gateModal.querySelector('#gate-buy-pass')?.addEventListener('click', () => {
      if (this._tryPurchaseBananaIslandPass()) {
        this.closeGateModal();
      }
    });
    this._gateModal.querySelector('#gate-turn-back')?.addEventListener('click', () => {
      this.closeGateModal();
    });
  }

  closeGateModal() {
    this._gateModalOpen = false;
    this._gatePromptCooldown = 4.5; // don't re-trigger immediately while backing away
    if (this._gateModal) this._gateModal.style.display = 'none';
  }

  show() {
    if (this._pill) this._pill.style.display = 'flex';
    this.update(true, 0);
  }

  openModal(tab = 'ride') {
    this._activeTab = tab;
    this._modalOpen = true;
    this._renderModalContent();
    if (this._modal) this._modal.style.display = 'flex';
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  closeModal() {
    this._modalOpen = false;
    if (this._modal) this._modal.style.display = 'none';
  }

  toggleModal() {
    if (this._modalOpen) this.closeModal();
    else this.openModal('ride');
  }

  /**
   * Called each frame:
   *   - Detects crossing into a NEW Lagos Region -> pops the 2-second Banner!
   *   - Detects walking up to a locked Banana Island Security Gatehouse -> prompts Guard Check!
   */
  update(force = false, dt = 0.016) {
    const pos = this._player?.body?.position || { x: 0, z: 0 };
    const reg = getRegionAt(pos.x, pos.z);

    // Check proximity to locked Banana Island Security Gatehouses (when on foot)
    if (this._gatePromptCooldown > 0) this._gatePromptCooldown -= dt;
    if (
      this._playerState &&
      !this._transport?.isRiding() &&
      !hasBananaIslandAccess(this._playerState) &&
      !this._gateModalOpen &&
      !this._modalOpen &&
      this._gatePromptCooldown <= 0
    ) {
      for (const gate of BANANA_ISLAND_GATES) {
        if (Math.hypot(pos.x - gate.x, pos.z - gate.z) < 10.5) {
          this.openGateModal(gate);
          break;
        }
      }
    }

    const regionChanged = this._currentId !== null && reg.id !== this._currentId;
    if (!force && !regionChanged) return reg;
    this._currentId = reg.id;

    // Pop up the 2-second Region Entry notification banner whenever player enters a region!
    if (regionChanged || force) {
      this.showRegionBanner(reg);
    }

    const color = reg.accentColor || reg.badgeColor || '#FFD700';
    if (this._pill) {
      this._pill.style.borderColor = `${color}aa`;
      this._pill.innerHTML = `
        <span style="width:8px;height:8px;border-radius:50%;background:${color};display:inline-block;flex-shrink:0"></span>
        <span><b>${reg.shortLabel}</b></span>
        <span style="opacity:0.78">| ⚡ ${reg.power.band}</span>
        <span style="padding:1px 6px;border-radius:6px;background:rgba(255,215,0,0.22);color:#FFD700;font-size:10px">🚕 RIDE / MAP</span>
      `;
    }
    return reg;
  }
}
