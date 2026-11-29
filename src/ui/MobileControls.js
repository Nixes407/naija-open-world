export default class MobileControls {
  constructor() {
    this.active = 'ontouchstart' in window ||
                  navigator.maxTouchPoints > 0;

    // Internal state
    this._moveX    = 0;
    this._moveY    = 0;
    this._lookDX   = 0;
    this._lookDY   = 0;
    this._jump     = false;
    this._sprint   = false;
    this._interact = false;
    this._fight    = false;
    this._context  = 'default';
    this._actionKey = '';

    // Callbacks registered by main.js
    this._onAct   = null;
    this._onFight = null;
    this._onPhone = null;
    this._onBag   = null;

    // Touch tracking
    this._joystickTouchId = null;
    this._lookTouchId     = null;
    this._lookLastX       = 0;
    this._lookLastY       = 0;

    if (!this.active) return;
    this._buildUI();
    this._attachEvents();
  }

  setHandlers({ onAct, onFight, onPhone, onBag } = {}) {
    if (onAct) this._onAct = onAct;
    if (onFight) this._onFight = onFight;
    if (onPhone) this._onPhone = onPhone;
    if (onBag) this._onBag = onBag;
  }

  _buildUI() {
    this.root = document.createElement('div');
    this.root.id = 'mobile-controls';
    Object.assign(this.root.style, {
      position:      'fixed',
      inset:         '0',
      zIndex:        '1560',
      pointerEvents: 'none',
      touchAction:   'none',
      userSelect:    'none',
    });
    document.body.appendChild(this.root);

    // ── Left GTA Touch Joystick (Translucent Glassmorphism) ──
    this.joystickOuter = document.createElement('div');
    Object.assign(this.joystickOuter.style, {
      position:       'fixed',
      bottom:         '18px',
      left:           '18px',
      width:          '92px',
      height:         '92px',
      borderRadius:   '50%',
      border:         '2px solid rgba(255,215,0,0.45)',
      background:     'rgba(8,14,24,0.52)',
      backdropFilter: 'blur(6px)',
      boxShadow:      '0 8px 24px rgba(0,0,0,0.45), inset 0 0 12px rgba(255,215,0,0.08)',
      pointerEvents:  'auto',
      touchAction:    'none',
      userSelect:     'none',
      zIndex:         '10',
    });

    this.joystickKnob = document.createElement('div');
    Object.assign(this.joystickKnob.style, {
      position:      'absolute',
      top:           '50%',
      left:          '50%',
      width:         '40px',
      height:        '40px',
      borderRadius:  '50%',
      background:    'radial-gradient(circle at 35% 35%, #ffe066, #d97706)',
      border:        '2px solid rgba(255,255,255,0.8)',
      boxShadow:     '0 4px 12px rgba(0,0,0,0.55)',
      transform:     'translate(-50%, -50%)',
      transition:    'transform 0.08s ease',
      pointerEvents: 'none',
    });
    this.joystickOuter.appendChild(this.joystickKnob);

    this._buildLookZone();
    this.root.appendChild(this.joystickOuter);
    this._buildButtons();
    this._buildUtilityDock();
  }

  _buildButtons() {
    // Clean 4-button GTA combat & movement thumb arc (ZERO overlap on any landscape phone!)
    const btns = [
      {
        id: 'btnA', label: 'ACT', sub: '',
        bg: 'rgba(12,18,30,0.72)', fg: '#e2e8f0', border: 'rgba(255,215,0,0.42)',
        bottom: '20px', right: '18px', size: '64px',
      },
      {
        id: 'btnFight', label: 'FIGHT', sub: '',
        bg: 'rgba(24,10,16,0.76)', fg: '#f87171', border: 'rgba(248,113,113,0.72)',
        bottom: '22px', right: '94px', size: '56px',
      },
      {
        id: 'btnB', label: 'JUMP', sub: '',
        bg: 'rgba(10,16,28,0.68)', fg: '#ffffff', border: 'rgba(56,189,248,0.65)',
        bottom: '94px', right: '24px', size: '54px',
      },
      {
        id: 'btnC', label: 'RUN', sub: '',
        bg: 'rgba(10,16,28,0.68)', fg: '#4ade80', border: 'rgba(74,222,128,0.65)',
        bottom: '88px', right: '92px', size: '52px',
      },
    ];

    this.buttons = {};
    btns.forEach((cfg) => {
      const btn = document.createElement('div');
      Object.assign(btn.style, {
        position:       'fixed',
        bottom:         cfg.bottom,
        right:          cfg.right,
        width:          cfg.size,
        height:         cfg.size,
        borderRadius:   '50%',
        background:     cfg.bg,
        border:         `2px solid ${cfg.border}`,
        backdropFilter: 'blur(6px)',
        display:        'flex',
        flexDirection:  'column',
        alignItems:     'center',
        justifyContent: 'center',
        fontSize:       '11px',
        fontWeight:     '900',
        letterSpacing:  '0.04em',
        fontFamily:     "'Segoe UI', system-ui, sans-serif",
        color:          cfg.fg,
        pointerEvents:  'auto',
        touchAction:    'none',
        userSelect:     'none',
        cursor:         'pointer',
        zIndex:         '10',
        boxShadow:      '0 6px 18px rgba(0,0,0,0.55)',
        transition:     'transform 0.08s ease, background 0.18s ease, border-color 0.18s ease',
        textAlign:      'center',
        lineHeight:     '1.1',
        padding:        '3px',
      });
      btn.innerHTML = `<span>${cfg.label}</span>`;
      btn.dataset.btnId = cfg.id;

      const firePress = () => {
        if (cfg.id === 'btnA') {
          this._interact = true;
          this._onAct?.();
        } else if (cfg.id === 'btnFight') {
          this._fight = true;
          this._onFight?.();
        } else if (cfg.id === 'btnB') {
          this._jump = true;
        } else if (cfg.id === 'btnC') {
          this._sprint = true;
        }
      };

      btn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        btn.style.transform = 'scale(0.88)';
        firePress();
      }, { passive: false });

      btn.addEventListener('touchend', (e) => {
        e.preventDefault();
        btn.style.transform = 'scale(1)';
        if (cfg.id === 'btnC') this._sprint = false;
      }, { passive: false });

      btn.addEventListener('touchcancel', () => {
        btn.style.transform = 'scale(1)';
        if (cfg.id === 'btnC') this._sprint = false;
      });

      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        firePress();
        if (cfg.id === 'btnC') setTimeout(() => { this._sprint = false; }, 16);
      });

      this.buttons[cfg.id] = btn;
      this.root.appendChild(btn);
    });
  }

  /** Clean PHONE & BAG quick dock positioned right below the top-left Radar (well above Joystick!) */
  _buildUtilityDock() {
    const dock = document.createElement('div');
    dock.id = 'mobile-utility-dock';
    Object.assign(dock.style, {
      position:      'fixed',
      left:          '10px',
      top:           '140px',
      display:       'flex',
      gap:           '6px',
      zIndex:        '12',
      pointerEvents: 'auto',
    });

    const mkPill = (id, text, border, color, handler) => {
      const b = document.createElement('button');
      b.id = id;
      b.type = 'button';
      b.textContent = text;
      Object.assign(b.style, {
        padding:        '6px 10px',
        borderRadius:   '7px',
        border:         `1.5px solid ${border}`,
        background:     'rgba(9, 15, 28, 0.84)',
        backdropFilter: 'blur(6px)',
        color,
        fontFamily:     "'Segoe UI', system-ui, sans-serif",
        fontSize:       '10.5px',
        fontWeight:     '900',
        letterSpacing:  '0.05em',
        cursor:         'pointer',
        touchAction:    'manipulation',
        boxShadow:      '0 4px 12px rgba(0,0,0,0.45)',
      });
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        handler();
      });
      b.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
      return b;
    };

    this.phoneBtn = mkPill('mobile-phone-btn', 'PHONE', 'rgba(56,189,248,0.65)', '#38bdf8', () => this._onPhone?.());
    this.bagBtn   = mkPill('mobile-bag-btn',   'BAG 1/2', 'rgba(251,191,36,0.65)', '#fbbf24', () => this._onBag?.());

    dock.appendChild(this.phoneBtn);
    dock.appendChild(this.bagBtn);
    this.root.appendChild(dock);
  }

  /** Dynamically transforms the ACT button based on what the player is near (NPC, Bank, Buka, Shop, House, Car)! */
  setActionContext(ctx) {
    if (!this.active || !this.buttons?.btnA) return;
    const key = ctx ? `${ctx.kind}:${ctx.label}:${ctx.sub || ''}` : 'idle';
    if (this._actionKey === key) return;
    this._actionKey = key;

    const btn = this.buttons.btnA;
    if (ctx) {
      btn.style.background  = ctx.color || 'linear-gradient(145deg, #eab308, #f59e0b)';
      btn.style.color       = ctx.fg || '#090d16';
      btn.style.borderColor = ctx.border || '#ffffff';
      btn.style.boxShadow   = '0 0 22px rgba(255,215,0,0.45), 0 6px 18px rgba(0,0,0,0.55)';
      btn.innerHTML = ctx.sub
        ? `<span style="font-size:11.5px;font-weight:900">${ctx.label}</span><span style="font-size:8px;opacity:0.9;margin-top:2px;max-width:54px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${ctx.sub}</span>`
        : `<span style="font-size:12px;font-weight:900">${ctx.label}</span>`;
    } else {
      btn.style.background  = 'rgba(12,18,30,0.72)';
      btn.style.color       = 'rgba(226,232,240,0.75)';
      btn.style.borderColor = 'rgba(255,215,0,0.38)';
      btn.style.boxShadow   = '0 6px 18px rgba(0,0,0,0.5)';
      btn.innerHTML = '<span>ACT</span>';
    }
  }

  updateBagCounter(used, total) {
    if (this.bagBtn) this.bagBtn.textContent = `BAG ${used}/${total}`;
  }

  /** Hide PHONE tab for Village Champion until they buy a smartphone! */
  setPhoneVisible(hasPhone, phoneObj = null) {
    if (!this.phoneBtn) return;
    this.phoneBtn.style.display = hasPhone ? 'inline-block' : 'none';
    if (hasPhone && phoneObj) {
      this.phoneBtn.textContent = phoneObj.os === 'ios' ? 'iPHONE' : 'ANDROID';
    } else {
      this.phoneBtn.textContent = 'PHONE';
    }
  }

  _buildLookZone() {
    this.lookZone = document.createElement('div');
    Object.assign(this.lookZone.style, {
      position:      'fixed',
      top:           '0',
      left:          '0',
      width:         '100%',
      height:        '100%',
      zIndex:        '1',
      pointerEvents: 'none',
      touchAction:   'none',
      userSelect:    'none',
      background:    'transparent',
    });

    this.lookZone.addEventListener('touchstart', (e) => {
      for (const t of e.changedTouches) {
        if (this._lookTouchId === null && t.identifier !== this._joystickTouchId) {
          this._lookTouchId = t.identifier;
          this._lookLastX   = t.clientX;
          this._lookLastY   = t.clientY;
        }
      }
    }, { passive: true });

    this.lookZone.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this._lookTouchId) {
          e.preventDefault();
          this._lookDX += (t.clientX - this._lookLastX);
          this._lookDY += (t.clientY - this._lookLastY);
          this._lookLastX = t.clientX;
          this._lookLastY = t.clientY;
        }
      }
    }, { passive: false });

    const endLook = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this._lookTouchId) this._lookTouchId = null;
      }
    };
    this.lookZone.addEventListener('touchend', endLook, { passive: true });
    this.lookZone.addEventListener('touchcancel', endLook, { passive: true });
    this.root.appendChild(this.lookZone);
  }

  updateTimeDisplay() {
    // Removed duplicate mobile time chip — time lives cleanly in top-right GTA strip!
  }

  _attachEvents() {
    this.joystickOuter.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      this._joystickTouchId = t.identifier;
      this._updateJoystick(t);
    }, { passive: false });

    document.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this._joystickTouchId) {
          e.preventDefault();
          this._updateJoystick(t);
        }
      }
    }, { passive: false });

    const endJoy = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this._joystickTouchId) {
          this._joystickTouchId = null;
          this._moveX = 0;
          this._moveY = 0;
          this.joystickKnob.style.transform = 'translate(-50%, -50%)';
        }
      }
    };
    document.addEventListener('touchend', endJoy, { passive: true });
    document.addEventListener('touchcancel', endJoy, { passive: true });
  }

  _updateJoystick(touch) {
    const rect = this.joystickOuter.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = touch.clientX - cx;
    let dy = touch.clientY - cy;

    const maxTravel = 32;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > maxTravel) {
      dx = (dx / dist) * maxTravel;
      dy = (dy / dist) * maxTravel;
    }

    this._moveX = dx / maxTravel;
    this._moveY = dy / maxTravel;
    this.joystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }

  getMobileInput() {
    const out = {
      moveX:          this._moveX,
      moveY:          this._moveY,
      lookDeltaX:     this._lookDX,
      lookDeltaY:     this._lookDY,
      jump:           this._jump,
      sprint:         this._sprint,
      interact:       this._interact,
      fight:          this._fight,
      currentContext: this._context,
    };
    this._lookDX   = 0;
    this._lookDY   = 0;
    this._jump     = false;
    this._interact = false;
    this._fight    = false;
    return out;
  }

  enable() {
    if (!this.active) return;
    if (this.lookZone) this.lookZone.style.pointerEvents = 'auto';
  }

  disable() {
    if (!this.active) return;
    if (this.lookZone) this.lookZone.style.pointerEvents = 'none';
  }

  setContext() {}

  isActive() {
    return this.active;
  }
}
