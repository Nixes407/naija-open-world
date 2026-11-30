/**
 * StatsHUD.js — Authentic GTA V / GTA 6 Top-Right Money, 5-Star Wanted Meter,
 * Compact Time/FPS/ADS/FS/Menu Strip, Bottom-Right Speedometer, Desktop
 * Contextual Action + Phone/Bag/Fight Quick Bar & Advertiser Rate-Card Modal!
 * ---------------------------------------------------------------------------
 * Region/Band notifications intentionally omitted from HUD — players open the
 * interactive Lagos GPS Map (M / tap Radar) to check their current region/town.
 */

export default class StatsHUD {
  constructor(playerState) {
    this._state = playerState;
    this._el = null;
    this._bottomRight = null;
    this._adModal = null;
    this._els = {};
    this._lastMoney = null;
    this._wantedLevel = 0;
    this._actionKey = '';
    this._handlers = {};
    this._isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this._build();
    this._buildAdRateModal();
    this._bindState();
  }

  setHandlers({ onFullscreen, onPhone, onBag, onFight, onAct, onGraphics } = {}) {
    this._handlers = { onFullscreen, onPhone, onBag, onFight, onAct, onGraphics };
  }

  setGraphicsBadge(label, isAuto = false) {
    if (!this._els.gfxBtn) return;
    this._els.gfxBtn.textContent = label || 'GFX';
    this._els.gfxBtn.style.borderColor = isAuto
      ? 'rgba(52, 211, 153, 0.58)'
      : 'rgba(251, 191, 36, 0.58)';
    this._els.gfxBtn.style.color = isAuto ? '#6ee7b7' : '#fcd34d';
  }

  _build() {
    // ── TOP-RIGHT GTA CLUSTER (Wanted Stars + Cash + Bank + Ultra-Clean Strip) ──
    const el = document.createElement('div');
    el.id = 'stats-hud';
    Object.assign(el.style, {
      position: 'fixed',
      top: this._isMobile ? '10px' : '16px',
      right: this._isMobile ? '10px' : '18px',
      display: 'none',
      flexDirection: 'column',
      alignItems: 'flex-end',
      gap: '3px',
      zIndex: '1600',
      pointerEvents: 'none',
      userSelect: 'none',
      fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif",
    });
    this._el = el;

    // 1. GTA 5-Star Wanted Row
    const starsRow = document.createElement('div');
    starsRow.id = 'gta-wanted-stars';
    Object.assign(starsRow.style, {
      display: 'flex',
      gap: '3px',
      fontSize: this._isMobile ? '13px' : '17px',
      lineHeight: '1',
      textShadow: '0 2px 5px rgba(0,0,0,0.85)',
    });
    this._starEls = [];
    for (let i = 0; i < 5; i++) {
      const st = document.createElement('span');
      st.textContent = '★';
      st.style.color = 'rgba(255,255,255,0.22)';
      this._starEls.push(st);
      starsRow.appendChild(st);
    }
    el.appendChild(starsRow);

    // 2. Iconic GTA Cash Display (Bold Emerald Green with crisp black outline)
    const cashWrap = document.createElement('div');
    Object.assign(cashWrap.style, {
      position: 'relative',
      display: 'flex',
      alignItems: 'baseline',
      gap: '6px',
    });

    const cashEl = document.createElement('div');
    cashEl.id = 'hud-money-text';
    Object.assign(cashEl.style, {
      color: '#4ade80',
      fontSize: this._isMobile ? '21px' : '28px',
      fontWeight: '900',
      letterSpacing: '0.02em',
      lineHeight: '1.05',
      fontVariantNumeric: 'tabular-nums',
      textShadow:
        '-1.5px -1.5px 0 #07120c, 1.5px -1.5px 0 #07120c, -1.5px 1.5px 0 #07120c, 1.5px 1.5px 0 #07120c, 0 4px 12px rgba(0,0,0,0.75)',
    });
    cashEl.textContent = '₦50,000';
    this._els.money = cashEl;
    cashWrap.appendChild(cashEl);

    const deltaEl = document.createElement('div');
    Object.assign(deltaEl.style, {
      fontSize: '13px',
      fontWeight: '900',
      opacity: '0',
      transition: 'opacity 0.35s ease, transform 0.35s ease',
      textShadow: '0 2px 6px rgba(0,0,0,0.85)',
    });
    this._els.moneyDelta = deltaEl;
    cashWrap.appendChild(deltaEl);
    el.appendChild(cashWrap);

    // 3. Bank Balance Sub-Line (GTA Sky Blue)
    const bankEl = document.createElement('div');
    Object.assign(bankEl.style, {
      color: '#60a5fa',
      fontSize: this._isMobile ? '10.5px' : '12.5px',
      fontWeight: '800',
      letterSpacing: '0.03em',
      fontVariantNumeric: 'tabular-nums',
      textShadow: '0 2px 6px rgba(0,0,0,0.9)',
      marginTop: '-2px',
    });
    bankEl.textContent = 'BANK ₦0';
    this._els.bank = bankEl;
    el.appendChild(bankEl);

    // 4. Compact Single-Line Utility Bar (Time · FPS · ADS · FS · Menu — ZERO Region/Band clutter!)
    const strip = document.createElement('div');
    Object.assign(strip.style, {
      marginTop: '3px',
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      padding: '4px 8px',
      borderRadius: '4px',
      background: 'rgba(8, 13, 24, 0.78)',
      border: '1px solid rgba(255, 255, 255, 0.14)',
      backdropFilter: 'blur(6px)',
      fontSize: this._isMobile ? '9.5px' : '10.5px',
      fontWeight: '700',
      color: '#e2e8f0',
      pointerEvents: 'auto',
      boxShadow: '0 4px 14px rgba(0,0,0,0.45)',
    });

    const timeEl = document.createElement('span');
    timeEl.id = 'gta-hud-time';
    timeEl.style.cssText = 'color:#FFD700;font-variant-numeric:tabular-nums;font-weight:900';
    timeEl.textContent = '10:30 AM';
    this._els.time = timeEl;
    strip.appendChild(timeEl);

    const fpsEl = document.createElement('span');
    fpsEl.id = 'gta-hud-fps';
    fpsEl.style.cssText = 'color:#94a3b8;font-variant-numeric:tabular-nums;font-size:9.5px';
    fpsEl.textContent = '60 FPS';
    this._els.fps = fpsEl;
    strip.appendChild(fpsEl);

    const mkStripBtn = (text, styleExtra, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      Object.assign(b.style, {
        padding: '1px 6px',
        borderRadius: '3px',
        border: '1px solid rgba(255,255,255,0.22)',
        background: 'rgba(255,255,255,0.08)',
        color: '#ffffff',
        fontSize: '9px',
        fontWeight: '900',
        cursor: 'pointer',
        ...styleExtra,
      });
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        onClick();
      });
      return b;
    };

    const gfxBtn = mkStripBtn('GFX', {
      borderColor: 'rgba(52, 211, 153, 0.55)',
      background: 'rgba(16, 185, 129, 0.16)',
      color: '#6ee7b7',
    }, () => {
      if (this._handlers.onGraphics) this._handlers.onGraphics();
      else window.dispatchEvent(new CustomEvent('naija:openGraphicsSettings'));
    });
    gfxBtn.id = 'gta-hud-gfx-btn';
    gfxBtn.title = 'Graphics Settings (G)';
    this._els.gfxBtn = gfxBtn;
    strip.appendChild(gfxBtn);

    strip.appendChild(mkStripBtn('ADS', {
      borderColor: 'rgba(255, 215, 0, 0.5)',
      background: 'rgba(255, 215, 0, 0.16)',
      color: '#FFD700',
    }, () => this.openAdModal()));

    strip.appendChild(mkStripBtn('FS', {
      borderColor: 'rgba(56, 189, 248, 0.45)',
      color: '#38bdf8',
    }, () => this._handlers.onFullscreen?.()));

    strip.appendChild(mkStripBtn('≡', {
      width: '20px',
      padding: '1px 0',
      fontSize: '12px',
    }, () => window.dispatchEvent(new CustomEvent('naija:togglePause'))));

    el.appendChild(strip);
    document.body.appendChild(el);

    // ── BOTTOM-RIGHT CLUSTER: Speedometer (driving) + Desktop Contextual Action & Utility Dock ──
    const br = document.createElement('div');
    br.id = 'gta-bottom-right';
    Object.assign(br.style, {
      position: 'fixed',
      right: '18px',
      bottom: '18px',
      display: 'none',
      flexDirection: 'column',
      alignItems: 'flex-end',
      gap: '7px',
      zIndex: '1550',
      pointerEvents: 'none',
      userSelect: 'none',
      fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif",
    });
    this._bottomRight = br;

    // Digital GTA Speedometer (shows ONLY while driving!)
    const speedo = document.createElement('div');
    speedo.id = 'gta-speedometer';
    Object.assign(speedo.style, {
      display: 'none',
      padding: '8px 14px',
      borderRadius: '6px',
      background: 'rgba(8, 12, 22, 0.84)',
      borderRight: '3px solid #FFD700',
      backdropFilter: 'blur(6px)',
      textAlign: 'right',
      boxShadow: '0 6px 20px rgba(0,0,0,0.55)',
    });
    speedo.innerHTML = `
      <div style="font-size:26px;font-weight:900;color:#ffffff;line-height:1;font-variant-numeric:tabular-nums">
        <span id="gta-spd-val">0</span> <span style="font-size:11px;color:#FFD700;letter-spacing:0.08em">KM/H</span>
      </div>
      <div id="gta-spd-car" style="font-size:10px;font-weight:700;color:#94a3b8;letter-spacing:0.06em;margin-top:2px">LAGOS CRUISER · WAZOBIA 95.1 FM</div>
    `;
    this._els.speedo = speedo;
    this._els.spdVal = speedo.querySelector('#gta-spd-val');
    this._els.spdCar = speedo.querySelector('#gta-spd-car');
    br.appendChild(speedo);

    // Desktop Action & Quick Dock (hidden on touch mobile because MobileControls owns touch buttons!)
    if (!this._isMobile) {
      // Dynamic Contextual Action Button (replaces all floating center prompts!)
      const actBtn = document.createElement('button');
      actBtn.id = 'desktop-context-act';
      actBtn.type = 'button';
      Object.assign(actBtn.style, {
        display: 'none',
        padding: '8px 16px',
        borderRadius: '8px',
        border: '2px solid #ffffff',
        background: 'linear-gradient(145deg, #16a34a, #22c55e)',
        color: '#ffffff',
        fontSize: '12px',
        fontWeight: '900',
        letterSpacing: '0.06em',
        cursor: 'pointer',
        pointerEvents: 'auto',
        boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
      });
      actBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._handlers.onAct?.();
      });
      this._els.desktopAct = actBtn;
      br.appendChild(actBtn);

      // Compact Phone / Bag / Fight Quick Bar
      const quickBar = document.createElement('div');
      Object.assign(quickBar.style, {
        display: 'flex',
        gap: '6px',
        pointerEvents: 'auto',
      });
      const mkQuick = (id, label, border, color, fn) => {
        const b = document.createElement('button');
        b.id = id;
        b.type = 'button';
        b.textContent = label;
        Object.assign(b.style, {
          padding: '5px 10px',
          borderRadius: '6px',
          border: `1.5px solid ${border}`,
          background: 'rgba(9, 15, 28, 0.84)',
          backdropFilter: 'blur(6px)',
          color,
          fontSize: '10.5px',
          fontWeight: '900',
          letterSpacing: '0.04em',
          cursor: 'pointer',
        });
        b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
        return b;
      };
      this._els.deskPhone = mkQuick('desk-phone-btn', 'PHONE [P]', 'rgba(56,189,248,0.6)', '#38bdf8', () => this._handlers.onPhone?.());
      this._els.deskBag   = mkQuick('desk-bag-btn',   'BAG 1/2 [I]', 'rgba(251,191,36,0.6)', '#fbbf24', () => this._handlers.onBag?.());
      this._els.deskFight = mkQuick('desk-fight-btn', 'FIGHT [Q]', 'rgba(248,113,113,0.6)', '#f87171', () => this._handlers.onFight?.());
      quickBar.appendChild(this._els.deskPhone);
      quickBar.appendChild(this._els.deskBag);
      quickBar.appendChild(this._els.deskFight);
      br.appendChild(quickBar);

      // Minimal 1-line movement guide
      const keys = document.createElement('div');
      Object.assign(keys.style, {
        padding: '4px 10px',
        borderRadius: '4px',
        background: 'rgba(8, 12, 20, 0.65)',
        border: '1px solid rgba(255,255,255,0.1)',
        color: 'rgba(226, 232, 240, 0.8)',
        fontSize: '10px',
        fontWeight: '600',
        letterSpacing: '0.03em',
      });
      keys.innerHTML =
        '<b style="color:#FFD700">WASD</b> Move · <b style="color:#FFD700">SHIFT</b> Run · <b style="color:#FFD700">SPACE</b> Jump · <b style="color:#FFD700">E</b> Act · <b style="color:#FFD700">Q</b> Fight · <b style="color:#FFD700">P</b> Phone · <b style="color:#FFD700">I</b> Bag · <b style="color:#FFD700">M</b> Map';
      br.appendChild(keys);
    }

    document.body.appendChild(br);
  }

  setActionContext(ctx) {
    const btn = this._els.desktopAct;
    if (!btn) return;
    const key = ctx ? `${ctx.kind}:${ctx.label}:${ctx.sub || ''}` : 'idle';
    if (this._actionKey === key) return;
    this._actionKey = key;

    if (!ctx) {
      btn.style.display = 'none';
      return;
    }
    btn.style.display = 'block';
    btn.style.background = ctx.color || 'linear-gradient(145deg, #eab308, #f59e0b)';
    btn.style.color = ctx.fg || '#090d16';
    btn.style.borderColor = ctx.border || '#ffffff';
    btn.textContent = ctx.sub ? `[E] ${ctx.label} · ${ctx.sub}` : `[E] ${ctx.label}`;
  }

  updateBagCounter(used, total) {
    if (this._els.deskBag) this._els.deskBag.textContent = `BAG ${used}/${total} [I]`;
  }

  /** Hide PHONE button on desktop HUD for Village Champion until they buy a smartphone! */
  setPhoneVisible(hasPhone, phoneObj = null) {
    if (!this._els.deskPhone) return;
    this._els.deskPhone.style.display = hasPhone ? 'inline-block' : 'none';
    if (hasPhone && phoneObj) {
      this._els.deskPhone.textContent = phoneObj.os === 'ios' ? 'iPHONE [P]' : 'ANDROID [P]';
    } else {
      this._els.deskPhone.textContent = 'PHONE [P]';
    }
  }

  _buildAdRateModal() {
    const modal = document.createElement('div');
    modal.id = 'gta-ad-rates-modal';
    Object.assign(modal.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '4650',
      display: 'none',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(4, 8, 16, 0.86)',
      backdropFilter: 'blur(8px)',
      padding: '16px',
      fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif",
      color: '#f8fafc',
    });

    modal.innerHTML = `
      <div style="width:min(540px,95vw);background:#0c1424;border:1px solid rgba(255,215,0,0.5);border-radius:12px;padding:18px;box-shadow:0 24px 64px rgba(0,0,0,0.8)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <div>
            <div style="font-size:15px;font-weight:900;letter-spacing:0.08em;color:#FFD700">NAIJA OPEN WORLD · IN-GAME AD PACKAGES</div>
            <div style="font-size:11px;color:#94a3b8">Live dynamic Lagos billboards synced via Supabase · Reach active players in real time</div>
          </div>
          <button id="ad-modal-close" type="button" style="padding:5px 10px;border:none;border-radius:6px;background:#FFD700;color:#090d16;font-weight:900;cursor:pointer">✕</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:9px">
          <div style="padding:11px 12px;border-radius:8px;background:rgba(255,255,255,0.05);border-left:4px solid #38bdf8">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;font-weight:900;font-size:13px">
              <span>SMALL ROADSIDE BILLBOARD (12 Street Spots)</span>
              <span style="color:#FFD700;white-space:nowrap">₦50,000 / 4 Days</span>
            </div>
            <div style="font-size:11px;color:#cbd5e1;margin-top:3px">Eye-level pedestrian &amp; Danfo route exposure across Yaba, Oshodi, Ikeja, Lekki &amp; VI.</div>
          </div>
          <div style="padding:11px 12px;border-radius:8px;background:rgba(255,255,255,0.05);border-left:4px solid #f59e0b">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;font-weight:900;font-size:13px">
              <span>LARGE HIGHWAY BILLBOARD (10 Prime Monopoles)</span>
              <span style="color:#FFD700;white-space:nowrap">₦150,000 / 1 Week</span>
            </div>
            <div style="font-size:11px;color:#cbd5e1;margin-top:3px">Towering double-sided floodlit expressway billboards visible across major Lagos avenues.</div>
          </div>
          <div style="padding:11px 12px;border-radius:8px;background:rgba(16,185,129,0.12);border:1px solid rgba(52,211,153,0.45);border-left:4px solid #10b981">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;font-weight:900;font-size:13px">
              <span>LARGE DIGITAL VIDEO BILLBOARD (6 Prime LED Screens)</span>
              <span style="color:#4ade80;white-space:nowrap">₦300,000 / 10 Days</span>
            </div>
            <div style="font-size:11px;color:#cbd5e1;margin-top:3px">Full-motion commercial video ad loop at Central Yaba, Oshodi Interchange, Ikeja CV, Lekki &amp; VI.</div>
          </div>
        </div>
      </div>
    `;
    modal.querySelector('#ad-modal-close')?.addEventListener('click', () => this.closeAdModal());
    modal.addEventListener('click', (e) => { if (e.target === modal) this.closeAdModal(); });
    document.body.appendChild(modal);
    this._adModal = modal;
  }

  openAdModal() {
    if (this._adModal) this._adModal.style.display = 'flex';
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  closeAdModal() {
    if (this._adModal) this._adModal.style.display = 'none';
  }

  _bindState() {
    if (!this._state) return;
    this._state.on('init', () => {
      this.show();
      this.refresh();
    });
    this._state.on('money', () => this._updateMoney());
    this._state.on('stat', () => this.refresh());
  }

  setEngineInfo() {
    // Clean minimal HUD without redundant backend text badge
  }

  setTelemetry({ timeText, fps, wantedLevel = 0, drivingSpeedKmh = null, vehicleLabel = '' } = {}) {
    if (timeText && this._els.time) this._els.time.textContent = timeText;
    if (typeof fps === 'number' && this._els.fps) this._els.fps.textContent = `${Math.round(fps)} FPS`;

    this._wantedLevel = Math.max(0, Math.min(5, Math.floor(wantedLevel || 0)));
    const flash = Math.floor(performance.now() / 240) % 2 === 0;
    for (let i = 0; i < this._starEls.length; i++) {
      if (i < this._wantedLevel) {
        this._starEls[i].style.color = flash ? '#facc15' : '#60a5fa';
      } else {
        this._starEls[i].style.color = 'rgba(255,255,255,0.20)';
      }
    }

    if (this._els.speedo) {
      if (drivingSpeedKmh !== null && drivingSpeedKmh !== undefined) {
        this._els.speedo.style.display = 'block';
        if (this._els.spdVal) this._els.spdVal.textContent = String(Math.round(Math.abs(drivingSpeedKmh)));
        if (this._els.spdCar) this._els.spdCar.textContent = `${(vehicleLabel || 'LAGOS CRUISER').toUpperCase()} · WAZOBIA 95.1 FM`;
      } else {
        this._els.speedo.style.display = 'none';
      }
    }
  }

  refresh() {
    if (!this._state?._data) return;
    this._updateMoney();
  }

  _updateMoney() {
    if (!this._state) return;
    const cur = this._state.get('money') ?? 0;
    const bank = this._state.get('bankBalance') ?? 0;
    if (this._els.money) this._els.money.textContent = this._state.moneyFormatted;
    if (this._els.bank) this._els.bank.textContent = `BANK ₦${Number(bank).toLocaleString()}`;

    if (this._lastMoney !== null && cur !== this._lastMoney && this._els.moneyDelta) {
      const diff = cur - this._lastMoney;
      const d = this._els.moneyDelta;
      d.textContent = `${diff > 0 ? '+' : '-'}₦${Math.abs(diff).toLocaleString()}`;
      d.style.color = diff > 0 ? '#4ade80' : '#f87171';
      d.style.opacity = '1';
      d.style.transform = 'translateY(0)';
      clearTimeout(this._deltaTimer);
      this._deltaTimer = setTimeout(() => {
        d.style.opacity = '0';
        d.style.transform = 'translateY(-10px)';
      }, 1500);
    }
    this._lastMoney = cur;
  }

  updatePower() {}

  tick() {
    if (!this._state?._data) return;
    this._tickCount = (this._tickCount ?? 0) + 1;
    if (this._tickCount % 600 === 0) {
      this._state.modStat('hunger', -1);
      this._state.modStat('energy', -0.5);
      this._state.modStat('thirst', -1.5);
      this.refresh();
    }
  }

  show() {
    if (this._el) this._el.style.display = 'flex';
    if (this._bottomRight) this._bottomRight.style.display = 'flex';
  }

  hide() {
    if (this._el) this._el.style.display = 'none';
    if (this._bottomRight) this._bottomRight.style.display = 'none';
  }

  destroy() {
    this._el?.remove();
    this._bottomRight?.remove();
    this._adModal?.remove();
  }
}
