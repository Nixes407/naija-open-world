/**
 * Phase26HUD.js (Phase 2.6 — Zero-Thrash Mobile Diagnostics HUD & Multi-Touch Controls)
 * ---------------------------------------------------------------------------
 * Engineered specifically for real Android devices in Portrait AND Landscape:
 *  - ZERO `backdrop-filter: blur()` on mobile viewports (avoids expensive
 *    full-screen compositor readback passes on Chrome Android!).
 *  - Dirty-checked DOM writes throttled to 500ms: skips untouched nodes to
 *    eliminate layout/style recalculation spikes during gameplay.
 *  - Full Frame-Pacing Telemetry: Avg FPS, 1% Low FPS, P50/P95/Max ms, Jitter,
 *    CPU update ms, Draw Calls, Triangles, Geos/Tex, DRS scale & backing res,
 *    Vehicles, NPCs, LOD0/1/2, startup Prewarm ms, and honest real browser APIs.
 *  - Frame Pacer (`AUTO` / `30 LOCK`) and `DRS` toggles live on-screen.
 *  - Independent multi-touch ID tracking for simultaneous left-thumb joystick
 *    movement + right-thumb camera look!
 */

export default class Phase26HUD {
  constructor(callbacks) {
    this.cb = callbacks;
    this.diagExpanded = true;
    this.el = {};
    this._cache = Object.create(null);
    this._buildDOM();
    this._bindEvents();
  }

  _setText(key, node, value) {
    if (!node || this._cache[key] === value) return;
    this._cache[key] = value;
    node.textContent = value;
  }

  _setClass(key, node, cls) {
    if (!node || this._cache[key] === cls) return;
    this._cache[key] = cls;
    node.className = cls;
  }

  _buildDOM() {
    const root = document.createElement('div');
    root.id = 'p26-hud-root';
    root.innerHTML = `
      <style>
        #p26-hud-root {
          position: fixed; inset: 0; pointer-events: none; z-index: 20;
          font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          color: #f8fafc; user-select: none; -webkit-user-select: none;
        }
        .p26-top-bar {
          position: absolute; top: max(8px, env(safe-area-inset-top)); left: 8px; right: 8px;
          display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;
        }
        .p26-pill {
          pointer-events: auto;
          background: rgba(10, 16, 26, 0.90);
          border: 1px solid rgba(148, 163, 184, 0.28);
          border-radius: 10px; padding: 7px 10px;
          box-shadow: 0 4px 14px rgba(0,0,0,0.34);
        }
        .p26-brand-title {
          font-size: 12px; font-weight: 800; letter-spacing: 0.04em; color: #facc15;
          display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
        }
        .p26-brand-sub { font-size: 10px; color: #cbd5e1; margin-top: 2px; }
        .p26-badge {
          display: inline-block; font-size: 9px; font-weight: 800; padding: 2px 5px;
          border-radius: 5px; background: #15803d; color: #ecfdf5; letter-spacing: 0.04em;
        }
        .p26-badge.warn { background: #b45309; color: #fef3c7; }
        .p26-badge.pace { background: #0369a1; color: #e0f2fe; }

        .p26-diag {
          pointer-events: auto;
          background: rgba(9, 14, 22, 0.92);
          border: 1px solid rgba(56, 189, 248, 0.36);
          border-radius: 10px; padding: 7px 10px;
          width: 288px; max-width: calc(100vw - 16px);
          font-size: 10.5px; line-height: 1.36;
          box-shadow: 0 6px 18px rgba(0,0,0,0.42);
        }
        .p26-diag.collapsed .p26-diag-body { display: none; }
        .p26-diag-hdr {
          display: flex; align-items: center; justify-content: space-between;
          font-weight: 800; font-size: 10.5px; color: #38bdf8; cursor: pointer;
        }
        .p26-diag-grid {
          display: grid; grid-template-columns: 1fr 1fr; gap: 3px 10px; margin-top: 6px;
        }
        .p26-row { display: flex; justify-content: space-between; gap: 6px; }
        .p26-k { color: #94a3b8; font-size: 9.8px; white-space: nowrap; }
        .p26-v { color: #f8fafc; font-weight: 700; font-variant-numeric: tabular-nums; font-size: 10px; white-space: nowrap; }
        .p26-v.good { color: #4ade80; }
        .p26-v.mid { color: #facc15; }
        .p26-v.hot { color: #f87171; }
        .p26-diag-meta {
          margin-top: 5px; padding-top: 5px; border-top: 1px solid rgba(148,163,184,0.2);
          font-size: 9.2px; color: #cbd5e1; word-break: break-word;
        }

        .p26-toolbar {
          position: absolute; bottom: max(8px, env(safe-area-inset-bottom)); left: 50%;
          transform: translateX(-50%);
          pointer-events: auto;
          display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 5px;
          background: rgba(10, 16, 26, 0.92);
          border: 1px solid rgba(148, 163, 184, 0.28);
          border-radius: 12px; padding: 6px 8px;
          max-width: calc(100vw - 14px);
          box-shadow: 0 6px 18px rgba(0,0,0,0.42);
        }
        .p26-btn {
          background: rgba(30, 41, 59, 0.94); color: #e2e8f0;
          border: 1px solid rgba(148, 163, 184, 0.30);
          border-radius: 7px; padding: 5px 8px; font-size: 10.5px; font-weight: 700;
          cursor: pointer; white-space: nowrap;
        }
        .p26-btn.active { background: #15803d; border-color: #4ade80; color: #ffffff; }
        .p26-btn.pace.active { background: #0369a1; border-color: #38bdf8; color: #ffffff; }
        .p26-btn.sunset.active { background: #c2410c; border-color: #fb923c; color: #ffffff; }
        .p26-select {
          background: rgba(15, 23, 42, 0.96); color: #f8fafc;
          border: 1px solid rgba(148, 163, 184, 0.35);
          border-radius: 7px; padding: 5px 7px; font-size: 10.5px; font-weight: 700;
          max-width: 165px;
        }

        /* Responsive Multi-Touch Controls */
        #p26-touch-stick {
          position: absolute; left: 14px; bottom: 86px;
          width: 98px; height: 98px; border-radius: 50%;
          background: rgba(15, 23, 42, 0.48);
          border: 2px solid rgba(250, 204, 21, 0.58);
          pointer-events: auto; display: none; touch-action: none;
        }
        #p26-touch-knob {
          position: absolute; left: 50%; top: 50%; width: 40px; height: 40px;
          margin: -20px 0 0 -20px; border-radius: 50%;
          background: rgba(250, 204, 21, 0.88);
          will-change: transform;
        }
        #p26-touch-look {
          position: absolute; right: 14px; bottom: 86px;
          width: 112px; height: 86px; border-radius: 12px;
          background: rgba(15, 23, 42, 0.34);
          border: 1px dashed rgba(148, 163, 184, 0.48);
          pointer-events: auto; display: none; touch-action: none;
          align-items: center; justify-content: center; font-size: 10px;
          color: rgba(226, 232, 240, 0.85); font-weight: 700;
        }

        /* Portrait Smartphone layout */
        @media (max-width: 540px) {
          .p26-top-bar { flex-direction: column; align-items: stretch; gap: 5px; }
          .p26-diag { width: 100%; font-size: 9.8px; padding: 6px 8px; }
          .p26-brand-sub { display: none; }
          .p26-toolbar { width: calc(100vw - 12px); bottom: 6px; gap: 4px; padding: 5px 5px; }
          .p26-btn { padding: 4px 6px; font-size: 9.8px; }
          .p26-select { font-size: 9.8px; max-width: 126px; padding: 4px 5px; }
          #p26-touch-stick { display: block; bottom: 104px; width: 86px; height: 86px; }
          #p26-touch-look { display: flex; bottom: 104px; width: 102px; height: 78px; }
        }
        /* Landscape Smartphone layout */
        @media (max-height: 460px) and (max-width: 960px) {
          .p26-brand-sub { display: none; }
          .p26-pill { padding: 5px 8px; }
          .p26-diag { width: 332px; font-size: 9.4px; padding: 5px 8px; }
          .p26-diag-meta { display: none; }
          .p26-toolbar { bottom: 4px; padding: 4px 6px; gap: 4px; }
          .p26-btn { padding: 3px 6px; font-size: 9.6px; }
          .p26-select { font-size: 9.6px; max-width: 138px; padding: 3px 5px; }
          #p26-touch-stick { display: block; bottom: 50px; left: 10px; width: 78px; height: 78px; }
          #p26-touch-look { display: flex; bottom: 50px; right: 10px; width: 92px; height: 70px; }
        }
      </style>

      <div class="p26-top-bar">
        <div class="p26-pill">
          <div class="p26-brand-title">
            NAIJA OPEN WORLD · PHASE 2.6
            <span id="p26-renderer-badge" class="p26-badge">WebGL2</span>
            <span id="p26-pace-badge" class="p26-badge pace">AUTO 60</span>
          </div>
          <div class="p26-brand-sub">Android Performance Stabilization · DRS · Zero-Stall Prewarm · WASD + Drag</div>
        </div>

        <div id="p26-diag-panel" class="p26-diag">
          <div id="p26-diag-toggle" class="p26-diag-hdr">
            <span>PHASE 2.6 STATS</span>
            <span id="p26-diag-summary">-- FPS · -- dc</span>
          </div>
          <div class="p26-diag-body">
            <div class="p26-diag-grid">
              <div class="p26-row"><span class="p26-k">Avg (1%L)</span><span id="d26-fps" class="p26-v">--</span></div>
              <div class="p26-row"><span class="p26-k">P50/P95/Max</span><span id="d26-pct" class="p26-v">--</span></div>
              <div class="p26-row"><span class="p26-k">Jitter / CPU</span><span id="d26-jit" class="p26-v">--</span></div>
              <div class="p26-row"><span class="p26-k">DRS / Buf</span><span id="d26-drs" class="p26-v">--</span></div>
              <div class="p26-row"><span class="p26-k">Draw Calls</span><span id="d26-draws" class="p26-v">--</span></div>
              <div class="p26-row"><span class="p26-k">Triangles</span><span id="d26-tris" class="p26-v">--</span></div>
              <div class="p26-row"><span class="p26-k">Geos / Tex</span><span id="d26-res" class="p26-v">--</span></div>
              <div class="p26-row"><span class="p26-k">Preset</span><span id="d26-preset" class="p26-v">--</span></div>
              <div class="p26-row"><span class="p26-k">Veh / NPCs</span><span id="d26-ent" class="p26-v">--</span></div>
              <div class="p26-row"><span class="p26-k">LOD / Sig</span><span id="d26-lod" class="p26-v">--</span></div>
            </div>
            <div id="d26-hw-meta" class="p26-diag-meta">Probing real browser hardware APIs…</div>
          </div>
        </div>
      </div>

      <div id="p26-touch-stick"><div id="p26-touch-knob"></div></div>
      <div id="p26-touch-look">DRAG TO LOOK</div>

      <div class="p26-toolbar">
        <select id="p26-cam-select" class="p26-select" aria-label="Camera View">
          <option value="ojuelegba">1. Ojuelegba Flyover</option>
          <option value="mushin">2. Mushin Market</option>
          <option value="yaba">3. Yaba Crosswalk</option>
          <option value="commercial">4. Commercial Strip</option>
          <option value="backstreet">5. Backstreet Gate</option>
          <option value="danfo">Close: Danfo Bus</option>
          <option value="keke">Close: Keke Napep</option>
          <option value="okada">Close: Okada Rider</option>
          <option value="npc">Close: Pedestrians</option>
          <option value="building">Close: Building</option>
        </select>

        <button id="p26-q-low" class="p26-btn" data-q="LOW">LOW</button>
        <button id="p26-q-med" class="p26-btn" data-q="MEDIUM">MED</button>
        <button id="p26-q-high" class="p26-btn" data-q="HIGH">HIGH</button>

        <button id="p26-fps-toggle" class="p26-btn pace">AUTO 60</button>
        <button id="p26-drs-toggle" class="p26-btn active">DRS ON</button>

        <button id="p26-mood-day" class="p26-btn active">DAY</button>
        <button id="p26-mood-sunset" class="p26-btn sunset">SUNSET</button>
        <button id="p26-diag-btn" class="p26-btn active">STATS</button>
      </div>
    `;
    document.body.appendChild(root);

    this.el = {
      root,
      rendererBadge: root.querySelector('#p26-renderer-badge'),
      paceBadge: root.querySelector('#p26-pace-badge'),
      diagPanel: root.querySelector('#p26-diag-panel'),
      diagToggle: root.querySelector('#p26-diag-toggle'),
      diagSummary: root.querySelector('#p26-diag-summary'),
      diagBtn: root.querySelector('#p26-diag-btn'),
      camSelect: root.querySelector('#p26-cam-select'),
      qBtns: {
        LOW: root.querySelector('#p26-q-low'),
        MEDIUM: root.querySelector('#p26-q-med'),
        HIGH: root.querySelector('#p26-q-high'),
      },
      fpsBtn: root.querySelector('#p26-fps-toggle'),
      drsBtn: root.querySelector('#p26-drs-toggle'),
      dayBtn: root.querySelector('#p26-mood-day'),
      sunsetBtn: root.querySelector('#p26-mood-sunset'),
      stick: root.querySelector('#p26-touch-stick'),
      knob: root.querySelector('#p26-touch-knob'),
      lookPad: root.querySelector('#p26-touch-look'),
      dFps: root.querySelector('#d26-fps'),
      dPct: root.querySelector('#d26-pct'),
      dJit: root.querySelector('#d26-jit'),
      dDrs: root.querySelector('#d26-drs'),
      dDraws: root.querySelector('#d26-draws'),
      dTris: root.querySelector('#d26-tris'),
      dRes: root.querySelector('#d26-res'),
      dPreset: root.querySelector('#d26-preset'),
      dEnt: root.querySelector('#d26-ent'),
      dLod: root.querySelector('#d26-lod'),
      dHwMeta: root.querySelector('#d26-hw-meta'),
    };
  }

  _bindEvents() {
    const toggleDiag = () => {
      this.diagExpanded = !this.diagExpanded;
      this.el.diagPanel.classList.toggle('collapsed', !this.diagExpanded);
      this.el.diagBtn.classList.toggle('active', this.diagExpanded);
    };
    this.el.diagToggle.addEventListener('click', toggleDiag);
    this.el.diagBtn.addEventListener('click', toggleDiag);

    this.el.camSelect.addEventListener('change', (e) => this.cb.onSelectView?.(e.target.value));
    for (const [k, btn] of Object.entries(this.el.qBtns)) {
      btn.addEventListener('click', () => this.cb.onSelectQuality?.(k));
    }
    this.el.fpsBtn.addEventListener('click', () => this.cb.onToggleFpsCap?.());
    this.el.drsBtn.addEventListener('click', () => this.cb.onToggleDrs?.());
    this.el.dayBtn.addEventListener('click', () => this.cb.onSelectMood?.('day'));
    this.el.sunsetBtn.addEventListener('click', () => this.cb.onSelectMood?.('sunset'));

    // Independent Multi-Touch ID Tracking (Move + Look simultaneously on Android!)
    let stickTouchId = null;
    let stickOrigin = null;

    this.el.stick.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (stickTouchId !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      stickTouchId = t.identifier;
      const r = this.el.stick.getBoundingClientRect();
      stickOrigin = { x: r.left + r.width / 2, y: r.top + r.height / 2, maxR: r.width * 0.36 };
    }, { passive: false });

    this.el.stick.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (stickTouchId === null || !stickOrigin) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier !== stickTouchId) continue;
        const dx = t.clientX - stickOrigin.x;
        const dy = t.clientY - stickOrigin.y;
        const dist = Math.hypot(dx, dy) || 1;
        const clamped = Math.min(dist, stickOrigin.maxR);
        const nx = (dx / dist) * (clamped / stickOrigin.maxR);
        const ny = (dy / dist) * (clamped / stickOrigin.maxR);
        this.el.knob.style.transform = `translate3d(${(nx * stickOrigin.maxR).toFixed(1)}px, ${(ny * stickOrigin.maxR).toFixed(1)}px, 0)`;
        this.cb.onTouchMove?.(nx, ny);
        break;
      }
    }, { passive: false });

    const endStick = (e) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === stickTouchId) {
          stickTouchId = null;
          stickOrigin = null;
          this.el.knob.style.transform = 'translate3d(0px, 0px, 0)';
          this.cb.onTouchMove?.(0, 0);
          break;
        }
      }
    };
    this.el.stick.addEventListener('touchend', endStick);
    this.el.stick.addEventListener('touchcancel', endStick);

    let lookTouchId = null;
    let lastLookX = 0;
    let lastLookY = 0;

    this.el.lookPad.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (lookTouchId !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      lookTouchId = t.identifier;
      lastLookX = t.clientX;
      lastLookY = t.clientY;
    }, { passive: false });

    this.el.lookPad.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (lookTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier !== lookTouchId) continue;
        const dx = t.clientX - lastLookX;
        const dy = t.clientY - lastLookY;
        lastLookX = t.clientX;
        lastLookY = t.clientY;
        this.cb.onTouchLook?.(dx, dy);
        break;
      }
    }, { passive: false });

    const endLook = (e) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === lookTouchId) {
          lookTouchId = null;
          break;
        }
      }
    };
    this.el.lookPad.addEventListener('touchend', endLook);
    this.el.lookPad.addEventListener('touchcancel', endLook);
  }

  setActiveQuality(presetKey) {
    for (const [k, btn] of Object.entries(this.el.qBtns)) {
      btn.classList.toggle('active', k === presetKey);
    }
  }

  setFpsCap(cap) {
    const is30 = cap === 30;
    this.el.fpsBtn.textContent = is30 ? '30 LOCK' : 'AUTO 60';
    this.el.fpsBtn.classList.toggle('active', is30);
    this.el.paceBadge.textContent = is30 ? 'STEADY 30' : 'AUTO 60';
  }

  setDrsEnabled(enabled) {
    this.el.drsBtn.textContent = enabled ? 'DRS ON' : 'DRS OFF';
    this.el.drsBtn.classList.toggle('active', !!enabled);
  }

  setActiveMood(moodKey) {
    this.el.dayBtn.classList.toggle('active', moodKey === 'day');
    this.el.sunsetBtn.classList.toggle('active', moodKey === 'sunset');
  }

  setActiveView(viewId) {
    if (this.el.camSelect) this.el.camSelect.value = viewId;
  }

  updateDiagnostics(m, trafficSignal, rendererAudit) {
    this._setText('badge', this.el.rendererBadge, m.backend || 'WebGL2');
    this.el.rendererBadge.classList.toggle('warn', !!rendererAudit?.fallbackTriggered);

    this._setText('sum', this.el.diagSummary, `${m.avgFps} FPS (1%L ${m.low1PctFps}) · ${m.drawCalls} dc`);

    const fpsTarget = m.fpsCap === 30 ? 27 : 45;
    const fpsWarn = m.fpsCap === 30 ? 22 : 28;
    const fpsTier = m.low1PctFps >= fpsTarget ? 'good' : m.low1PctFps >= fpsWarn ? 'mid' : 'hot';
    this._setText('fps', this.el.dFps, `${m.avgFps} (${m.low1PctFps})`);
    this._setClass('fpsC', this.el.dFps, `p26-v ${fpsTier}`);

    const fmtMs = (v) => (v >= 100 ? String(Math.round(v)) : String(v));
    this._setText('pct', this.el.dPct, `${fmtMs(m.p50Ms)}/${fmtMs(m.p95Ms)}/${fmtMs(m.maxMs)}`);
    this._setText('jit', this.el.dJit, `±${m.jitterMs} / ${m.avgCpuMs}ms`);
    this._setText('drs', this.el.dDrs, `${m.drsScale.toFixed(2)}x · ${m.backingRes}`);

    const drawTier = m.drawCalls <= 115 ? 'good' : m.drawCalls <= 200 ? 'mid' : 'hot';
    this._setText('dc', this.el.dDraws, `${m.drawCalls}`);
    this._setClass('dcC', this.el.dDraws, `p26-v ${drawTier}`);

    const triStr = m.triangles >= 1000 ? `${(m.triangles / 1000).toFixed(1)}k` : `${m.triangles}`;
    this._setText('tri', this.el.dTris, triStr);
    this._setText('res', this.el.dRes, `${m.geometries} / ${m.textures}`);
    this._setText('pre', this.el.dPreset, m.quality);
    this._setText('ent', this.el.dEnt, `${m.activeVehicles}v · ${m.visibleNPCs}/${m.totalNPCs}n`);

    const sigShort = trafficSignal ? trafficSignal.ewPhase[0] + (trafficSignal.crosswalkWalk ? 'W' : '') : '-';
    this._setText('lod', this.el.dLod, `${m.lod0}/${m.lod1}/${m.lod2} · ${sigShort}`);

    const heapStr = m.jsHeapUsedMB !== null
      ? `Heap ${m.jsHeapUsedMB}/${m.jsHeapLimitMB}MB`
      : 'Heap N/A';
    const ramStr = m.deviceMemoryGB !== null ? `${m.deviceMemoryGB}GB` : 'RAM N/A';
    const gpuStr = m.gpuRenderer
      ? (m.gpuRenderer.length > 36 ? `${m.gpuRenderer.slice(0, 35)}…` : m.gpuRenderer)
      : 'GPU hidden';
    const metaStr =
      `${m.viewport} DPR${m.dpr} (${m.orientation}) · ${ramStr}/${m.cpuCores || '?'}C · Prewarm ${m.prewarmMs}ms | ` +
      `${heapStr} | GPU Mem: Not exposed by Web API | ${gpuStr}`;
    this._setText('meta', this.el.dHwMeta, metaStr);
  }

  dispose() {
    this.el.root?.remove();
  }
}
