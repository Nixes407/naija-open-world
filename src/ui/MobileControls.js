export default class MobileControls {
  constructor() {
    this.active = 'ontouchstart' in window ||
                  navigator.maxTouchPoints > 0;

    // Context definitions
    this._contexts = {
      default: {
        btnA: { label: '⚡ ACT',   color: '#FFD700' },
        btnB: { label: '↑ JUMP',  color: 'rgba(255,255,255,0.7)' },
        btnC: { label: '▶▶ RUN',  color: 'rgba(255,255,255,0.5)' },
      },
      nearNPC: {
        btnA: { label: '💬 TALK',   color: '#FFD700' },
        btnB: { label: '✕ CANCEL', color: 'rgba(255,255,255,0.7)' },
        btnC: { label: '▶▶ RUN',   color: 'rgba(255,255,255,0.5)' },
      },
      nearVehicle: {
        btnA: { label: '🚐 ENTER', color: '#FFD700' },
        btnB: { label: '↑ JUMP',  color: 'rgba(255,255,255,0.7)' },
        btnC: { label: '▶▶ RUN',  color: 'rgba(255,255,255,0.5)' },
      },
      driving: {
        btnA: { label: '🚪 EXIT',  color: '#FF4444' },
        btnB: { label: '📯 HORN',  color: 'rgba(255,255,255,0.7)' },
        btnC: { label: '🔄 BRAKE', color: 'rgba(255,165,0,0.8)' },
      },
      nearDoor: {
        btnA: { label: '🚪 ENTER', color: '#FFD700' },
        btnB: { label: '↑ JUMP',  color: 'rgba(255,255,255,0.7)' },
        btnC: { label: '▶▶ RUN',  color: 'rgba(255,255,255,0.5)' },
      },
      nearMarket: {
        btnA: { label: '🛒 BUY',  color: '#00CC66' },
        btnB: { label: '↑ JUMP', color: 'rgba(255,255,255,0.7)' },
        btnC: { label: '▶▶ RUN', color: 'rgba(255,255,255,0.5)' },
      },
    };

    // Timer IDs for cancelling stale context fades
    this._contextTimers = {};

    // Internal state
    this._moveX   = 0;
    this._moveY   = 0;
    this._lookDX  = 0;
    this._lookDY  = 0;
    this._jump    = false;
    this._sprint  = false;
    this._interact = false;
    this._context = 'default';

    // Touch tracking
    this._joystickTouchId = null;
    this._lookTouchId     = null;
    this._lookLastX       = 0;
    this._lookLastY       = 0;

    if (!this.active) return;
    this._buildUI();
    this._attachEvents();
  }

  // ── Build joystick UI ──────────────────────────
  _buildUI() {
    // Root overlay (covers full screen,
    // pointer-events:none so Three.js still
    // receives events in the middle)
    this.root = document.createElement('div');
    Object.assign(this.root.style, {
      position:      'fixed',
      top:           '0',
      left:          '0',
      width:         '100%',
      height:        '100%',
      pointerEvents: 'none',
      zIndex:        '1000',
      userSelect:    'none',
    });
    document.body.appendChild(this.root);

    // ── Left GTA Touch Joystick (Translucent Glassmorphism) ──
    this.joystickOuter = document.createElement('div');
    Object.assign(this.joystickOuter.style, {
      position:        'fixed',
      bottom:          '22px',
      left:            '22px',
      width:           '92px',
      height:          '92px',
      borderRadius:    '50%',
      border:          '2px solid rgba(255,215,0,0.45)',
      background:      'rgba(8,14,24,0.52)',
      backdropFilter:  'blur(6px)',
      boxShadow:       '0 8px 24px rgba(0,0,0,0.45), inset 0 0 12px rgba(255,215,0,0.08)',
      pointerEvents:   'auto',
      touchAction:     'none',
      userSelect:      'none',
    });

    this.joystickKnob = document.createElement('div');
    Object.assign(this.joystickKnob.style, {
      position:       'absolute',
      top:            '50%',
      left:           '50%',
      width:          '40px',
      height:         '40px',
      borderRadius:   '50%',
      background:     'radial-gradient(circle at 35% 35%, #ffe066, #d97706)',
      border:         '2px solid rgba(255,255,255,0.8)',
      boxShadow:      '0 4px 12px rgba(0,0,0,0.55)',
      transform:      'translate(-50%, -50%)',
      transition:     'transform 0.08s ease',
      pointerEvents:  'none',
    });

    this.joystickOuter.appendChild(this.joystickKnob);
    this.joystickOuter.style.zIndex = '10';
    // Build full-screen camera look zone BEHIND joystick & action buttons so
    // you can swipe ANYWHERE on screen while buttons & joystick stay crisp!
    this._buildLookZone();
    this.root.appendChild(this.joystickOuter);
    this._buildButtons();
    this._buildTopButtons();
  }

  _buildButtons() {
    // Button configs [id, label, color,
    //                 bottom, right]
    const btns = [
      { id:'btnA', label:'ACT',
        bg:'linear-gradient(145deg, rgba(255,215,0,0.92), rgba(217,119,6,0.92))', fg:'#090d16', border:'rgba(255,255,255,0.75)',
        bottom:'22px',  right:'20px', size:'64px' },
      { id:'btnB', label:'JUMP',
        bg:'rgba(10,16,28,0.68)', fg:'#ffffff', border:'rgba(56,189,248,0.65)',
        bottom:'96px',  right:'74px', size:'56px' },
      { id:'btnC', label:'RUN',
        bg:'rgba(10,16,28,0.68)', fg:'#4ade80', border:'rgba(74,222,128,0.65)',
        bottom:'24px',  right:'96px', size:'56px' },
    ];

    this.buttons = {};
    btns.forEach(cfg => {
      const btn = document.createElement('div');
      Object.assign(btn.style, {
        position:     'fixed',
        bottom:       cfg.bottom,
        right:        cfg.right,
        width:        cfg.size,
        height:       cfg.size,
        borderRadius: '50%',
        background:   cfg.bg,
        border:       `2px solid ${cfg.border}`,
        backdropFilter:'blur(6px)',
        display:      'flex',
        alignItems:   'center',
        justifyContent:'center',
        fontSize:     '11px',
        fontWeight:   '900',
        letterSpacing:'0.05em',
        fontFamily:   "'Segoe UI', system-ui, sans-serif",
        color:        cfg.fg,
        pointerEvents:'auto',
        touchAction:  'none',
        userSelect:   'none',
        cursor:       'pointer',
        zIndex:       '10',
        boxShadow:    '0 6px 18px rgba(0,0,0,0.55)',
        transition:   'opacity 0.16s ease, transform 0.08s ease, background 0.16s ease',
        textAlign:    'center',
        lineHeight:   '1.15',
        padding:      '4px',
      });
      btn.textContent = cfg.label;
      btn.dataset.btnId = cfg.id;

      // Press animation
      btn.addEventListener('touchstart', e => {
        e.preventDefault();
        btn.style.transform = 'scale(0.88)';
        btn.style.opacity   = '0.75';
        if (cfg.id === 'btnA') this._interact = true;
        if (cfg.id === 'btnB') this._jump     = true;
        if (cfg.id === 'btnC') this._sprint   = true;
      }, { passive: false });

      btn.addEventListener('touchend', e => {
        e.preventDefault();
        btn.style.transform = 'scale(1)';
        btn.style.opacity   = '1';
        if (cfg.id === 'btnC') this._sprint = false;
      }, { passive: false });

      // Mouse fallback so the buttons are testable on desktop / in device
      // emulation, and so touch devices that only synthesise click events
      // (some in-app webviews) still fire the action.
      btn.addEventListener('click', e => {
        e.preventDefault();
        if (cfg.id === 'btnA') this._interact = true;
        if (cfg.id === 'btnB') this._jump     = true;
        if (cfg.id === 'btnC') this._sprint   = true;
        // Auto-release sprint after 16ms on click
        if (cfg.id === 'btnC') {
          setTimeout(() => { this._sprint = false; }, 16);
        }
      });

      this.buttons[cfg.id] = btn;
      this.root.appendChild(btn);
    });
  }

  _buildLookZone() {
    this.lookZone = document.createElement('div');
    Object.assign(this.lookZone.style, {
      position:     'fixed',
      top:          '0',
      left:         '0',
      width:        '100%',
      height:       '100%',
      zIndex:       '1',
      // Starts DISABLED until main.js calls enable() after entering the world
      pointerEvents:'none',
      touchAction:  'none',
      userSelect:   'none',
      background:   'transparent',
    });

    this.lookZone.addEventListener('touchstart', e => {
      for (const t of e.changedTouches) {
        if (this._lookTouchId === null &&
            t.identifier !== this._joystickTouchId) {
          this._lookTouchId = t.identifier;
          this._lookLastX   = t.clientX;
          this._lookLastY   = t.clientY;
        }
      }
    }, { passive: true });

    this.lookZone.addEventListener('touchmove', e => {
      for (const t of e.changedTouches) {
        if (t.identifier === this._lookTouchId) {
          e.preventDefault();
          // Raw pixel deltas — CharacterController applies crisp 4-way sensitivity once!
          this._lookDX += (t.clientX - this._lookLastX);
          this._lookDY += (t.clientY - this._lookLastY);
          this._lookLastX = t.clientX;
          this._lookLastY = t.clientY;
        }
      }
    }, { passive: false });

    const endLook = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this._lookTouchId) {
          this._lookTouchId = null;
        }
      }
    };
    this.lookZone.addEventListener('touchend', endLook, { passive: true });
    this.lookZone.addEventListener('touchcancel', endLook, { passive: true });

    this.root.appendChild(this.lookZone);
  }

  _buildTopButtons() {
    this.timeChip = document.createElement('div');
    Object.assign(this.timeChip.style, {
      position:       'fixed',
      top:            '10px',
      right:          '125px',
      padding:        '4px 8px',
      borderRadius:   '20px',
      background:     'rgba(0,0,0,0.55)',
      border:         '1px solid rgba(255,255,255,0.25)',
      color:          '#FFD700',
      fontFamily:     'Arial, sans-serif',
      fontSize:       '11px',
      fontWeight:     'bold',
      pointerEvents:  'none',
      userSelect:     'none',
      zIndex:         '1001',
    });
    this.timeChip.textContent = '00:00 AM';
    this.root.appendChild(this.timeChip);
  }

  updateTimeDisplay(timeString) {
    if (this.timeChip) {
      this.timeChip.textContent = timeString;
    }
  }

  // ── Touch events ──────────────────────────────
  _attachEvents() {
    // Joystick touch
    this.joystickOuter.addEventListener('touchstart', e => {
      e.preventDefault();
      const t = e.changedTouches[0];
      this._joystickTouchId = t.identifier;
      this._updateJoystick(t);
    }, { passive: false });

    document.addEventListener('touchmove', e => {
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
          // Snap knob back to center
          this.joystickKnob.style.transform =
            'translate(-50%, -50%)';
        }
      }
    };
    document.addEventListener('touchend', endJoy, { passive: true });
    document.addEventListener('touchcancel', endJoy, { passive: true });
  }

  _updateJoystick(touch) {
    const rect =
      this.joystickOuter.getBoundingClientRect();
    const cx = rect.left + rect.width  / 2;
    const cy = rect.top  + rect.height / 2;
    let  dx = touch.clientX - cx;
    let  dy = touch.clientY - cy;

    const maxTravel = 32;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > maxTravel) {
      dx = (dx / dist) * maxTravel;
      dy = (dy / dist) * maxTravel;
    }

    this._moveX = dx / maxTravel;
    this._moveY = dy / maxTravel;

    // Move knob visually (override transition
    // during active drag)
    this.joystickKnob.style.transition = 'none';
    this.joystickKnob.style.transform  =
      `translate(calc(-50% + ${dx}px), ` +
      `calc(-50% + ${dy}px))`;
  }

  // ── Public API ────────────────────────────────
  getMobileInput() {
    const out = {
      moveX:          this._moveX,
      moveY:          this._moveY,
      lookDeltaX:     this._lookDX,
      lookDeltaY:     this._lookDY,
      jump:           this._jump,
      sprint:         this._sprint,
      interact:       this._interact,
      currentContext: this._context,
    };
    // Consume one-shot values
    this._lookDX   = 0;
    this._lookDY   = 0;
    this._jump     = false;
    this._interact = false;
    return out;
  }

  /**
   * Turn camera-look touch capture on. Called by main.js once the game has
   * actually started, so the invisible look zone cannot eat taps on the
   * start overlay. No-op on desktop, where the UI is never built.
   */
  enable() {
    if (!this.active) return;
    if (this.lookZone) {
      this.lookZone.style.pointerEvents = 'auto';
    }
  }

  /**
   * Turn camera-look touch capture off again (pause / back to the start
   * overlay) so taps fall through to the DOM underneath.
   */
  disable() {
    if (this.lookZone) {
      this.lookZone.style.pointerEvents = 'none';
    }
  }

  setContext(name) {
    if (!this.active) return;
    if (!this._contexts[name]) return;
    if (this._context === name) return;
    this._context = name;
    const cfg = this._contexts[name];
    Object.entries(cfg).forEach(([id, vals]) => {
      const btn = this.buttons?.[id];
      if (!btn) return;
      // Cancel any pending fade for this button
      if (this._contextTimers[id]) {
        clearTimeout(this._contextTimers[id]);
        this._contextTimers[id] = null;
      }
      // Fade out
      btn.style.opacity = '0';
      // Update after fade, store timer id
      this._contextTimers[id] = setTimeout(() => {
        this._contextTimers[id] = null;
        btn.textContent      = vals.label;
        btn.style.background = vals.color;
        btn.style.opacity    = '1';
      }, 200);
    });
  }

  isActive() {
    return this.active;
  }
}
