/**
 * Phase25HUD.js (Phase 2.5 — Real-Device Mobile Diagnostic UI & Responsive Touch HUD)
 * ---------------------------------------------------------------------------
 * Designed for real Android smartphones in BOTH portrait and landscape modes,
 * plus desktop review:
 *  - Collapsible Real-Device Mobile Diagnostic Panel displaying ONLY real
 *    browser & Three.js metrics (never fabricated GPU memory values).
 *  - Quality Preset switcher (LOW / MEDIUM / HIGH — highlights active preset
 *    and never forces HIGH as Android default).
 *  - Lighting Mood toggle (Lagos Midday / Harmattan Sunset).
 *  - Camera Tour selector (5 Districts + 5 Hero Close-Up Inspections).
 *  - Responsive touch virtual joystick + right-side touch-look pad on touch
 *    screens (adapts cleanly to portrait AND landscape viewports!).
 */

export default class Phase25HUD {
  constructor(callbacks) {
    this.cb = callbacks;
    this.diagExpanded = true;
    this.controlsOpen = false;
    this.el = {};
    this._buildDOM();
    this._bindEvents();
  }

  _buildDOM() {
    const root = document.createElement('div');
    root.id = 'p25-hud-root';
    root.innerHTML = `
      <style>
        #p25-hud-root {
          position: fixed; inset: 0; pointer-events: none; z-index: 20;
          font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          color: #f8fafc; user-select: none; -webkit-user-select: none;
        }
        .p25-top-bar {
          position: absolute; top: max(8px, env(safe-area-inset-top)); left: 8px; right: 8px;
          display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;
        }
        .p25-pill {
          pointer-events: auto;
          background: rgba(11, 18, 28, 0.84);
          border: 1px solid rgba(148, 163, 184, 0.28);
          backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
          border-radius: 10px; padding: 7px 10px;
          box-shadow: 0 6px 20px rgba(0,0,0,0.38);
        }
        .p25-brand-title {
          font-size: 12px; font-weight: 800; letter-spacing: 0.04em; color: #facc15;
          display: flex; align-items: center; gap: 6px;
        }
        .p25-brand-sub { font-size: 10px; color: #cbd5e1; margin-top: 2px; }
        .p25-badge {
          display: inline-block; font-size: 9px; font-weight: 800; padding: 2px 5px;
          border-radius: 5px; background: #15803d; color: #ecfdf5; letter-spacing: 0.04em;
        }
        .p25-badge.warn { background: #b45309; color: #fef3c7; }

        .p25-diag {
          pointer-events: auto;
          background: rgba(9, 14, 22, 0.88);
          border: 1px solid rgba(56, 189, 248, 0.34);
          border-radius: 10px; padding: 8px 10px;
          width: 268px; max-width: calc(100vw - 16px);
          font-size: 11px; line-height: 1.38;
          box-shadow: 0 8px 24px rgba(0,0,0,0.45);
        }
        .p25-diag.collapsed .p25-diag-body { display: none; }
        .p25-diag-hdr {
          display: flex; align-items: center; justify-content: space-between;
          font-weight: 800; font-size: 11px; color: #38bdf8; cursor: pointer;
        }
        .p25-diag-grid {
          display: grid; grid-template-columns: 1fr 1fr; gap: 3px 10px; margin-top: 6px;
        }
        .p25-row { display: flex; justify-content: space-between; gap: 6px; }
        .p25-k { color: #94a3b8; font-size: 10px; white-space: nowrap; }
        .p25-v { color: #f8fafc; font-weight: 700; font-variant-numeric: tabular-nums; font-size: 10.5px; white-space: nowrap; }
        .p25-v.good { color: #4ade80; }
        .p25-v.mid { color: #facc15; }
        .p25-v.hot { color: #f87171; }
        .p25-diag-meta {
          margin-top: 5px; padding-top: 5px; border-top: 1px solid rgba(148,163,184,0.2);
          font-size: 9.5px; color: #cbd5e1; word-break: break-word;
        }

        .p25-toolbar {
          position: absolute; bottom: max(10px, env(safe-area-inset-bottom)); left: 50%;
          transform: translateX(-50%);
          pointer-events: auto;
          display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px;
          background: rgba(11, 18, 28, 0.86);
          border: 1px solid rgba(148, 163, 184, 0.28);
          border-radius: 12px; padding: 6px 8px;
          max-width: calc(100vw - 16px);
          box-shadow: 0 8px 24px rgba(0,0,0,0.44);
        }
        .p25-btn {
          background: rgba(30, 41, 59, 0.9); color: #e2e8f0;
          border: 1px solid rgba(148, 163, 184, 0.3);
          border-radius: 7px; padding: 5px 9px; font-size: 11px; font-weight: 700;
          cursor: pointer; transition: all 0.14s ease; white-space: nowrap;
        }
        .p25-btn:hover { background: rgba(51, 65, 85, 0.95); }
        .p25-btn.active { background: #15803d; border-color: #4ade80; color: #ffffff; }
        .p25-btn.sunset.active { background: #c2410c; border-color: #fb923c; color: #ffffff; }
        .p25-select {
          background: rgba(15, 23, 42, 0.96); color: #f8fafc;
          border: 1px solid rgba(148, 163, 184, 0.35);
          border-radius: 7px; padding: 5px 8px; font-size: 11px; font-weight: 700;
          max-width: 170px;
        }

        /* Mobile Touch Joystick (bottom-left) — visible on coarse pointer / small screens */
        #p25-touch-stick {
          position: absolute; left: 16px; bottom: 82px;
          width: 102px; height: 102px; border-radius: 50%;
          background: rgba(15, 23, 42, 0.45);
          border: 2px solid rgba(250, 204, 21, 0.55);
          pointer-events: auto; display: none; touch-action: none;
        }
        #p25-touch-knob {
          position: absolute; left: 50%; top: 50%; width: 42px; height: 42px;
          margin: -21px 0 0 -21px; border-radius: 50%;
          background: rgba(250, 204, 21, 0.85); box-shadow: 0 2px 10px rgba(0,0,0,0.45);
        }
        #p25-touch-look {
          position: absolute; right: 14px; bottom: 82px;
          width: 118px; height: 92px; border-radius: 12px;
          background: rgba(15, 23, 42, 0.32);
          border: 1px dashed rgba(148, 163, 184, 0.45);
          pointer-events: auto; display: none; touch-action: none;
          align-items: center; justify-content: center; font-size: 10px;
          color: rgba(226, 232, 240, 0.8); font-weight: 700;
        }

        /* Portrait Smartphone layout (narrow width) */
        @media (max-width: 520px) {
          .p25-top-bar { flex-direction: column; align-items: stretch; gap: 6px; }
          .p25-diag { width: 100%; font-size: 10px; padding: 6px 8px; }
          .p25-brand-sub { display: none; }
          .p25-toolbar { width: calc(100vw - 14px); bottom: 6px; gap: 4px; padding: 5px 6px; }
          .p25-btn { padding: 4px 7px; font-size: 10px; }
          .p25-select { font-size: 10px; max-width: 132px; padding: 4px 5px; }
          #p25-touch-stick { display: block; bottom: 96px; width: 88px; height: 88px; }
          #p25-touch-look { display: flex; bottom: 96px; width: 104px; height: 80px; }
        }
        /* Landscape Smartphone layout (short height) */
        @media (max-height: 460px) and (max-width: 960px) {
          .p25-brand-sub { display: none; }
          .p25-diag { width: 280px; font-size: 9.5px; padding: 5px 8px; }
          .p25-diag-meta { display: none; }
          .p25-toolbar { bottom: 4px; padding: 4px 6px; gap: 4px; }
          .p25-btn { padding: 3px 6px; font-size: 10px; }
          #p25-touch-stick { display: block; bottom: 52px; left: 10px; width: 80px; height: 80px; }
          #p25-touch-look { display: flex; bottom: 52px; right: 10px; width: 96px; height: 72px; }
        }
      </style>

      <div class="p25-top-bar">
        <div class="p25-pill">
          <div class="p25-brand-title">
            NAIJA OPEN WORLD · PHASE 2.5
            <span id="p25-renderer-badge" class="p25-badge">WebGL2</span>
          </div>
          <div class="p25-brand-sub">Visual Polish, Realism Refinement &amp; Android Performance Lab · WASD/Arrows + Drag</div>
        </div>

        <div id="p25-diag-panel" class="p25-diag">
          <div id="p25-diag-toggle" class="p25-diag-hdr">
            <span>MOBILE DIAGNOSTICS</span>
            <span id="p25-diag-summary">-- FPS · -- draws</span>
          </div>
          <div class="p25-diag-body">
            <div class="p25-diag-grid">
              <div class="p25-row"><span class="p25-k">FPS (1%L)</span><span id="d-fps" class="p25-v">--</span></div>
              <div class="p25-row"><span class="p25-k">Frame/CPU</span><span id="d-ms" class="p25-v">--</span></div>
              <div class="p25-row"><span class="p25-k">Draw Calls</span><span id="d-draws" class="p25-v">--</span></div>
              <div class="p25-row"><span class="p25-k">Triangles</span><span id="d-tris" class="p25-v">--</span></div>
              <div class="p25-row"><span class="p25-k">Geos / Tex</span><span id="d-res" class="p25-v">--</span></div>
              <div class="p25-row"><span class="p25-k">Preset</span><span id="d-preset" class="p25-v">--</span></div>
              <div class="p25-row"><span class="p25-k">Vehicles</span><span id="d-veh" class="p25-v">--</span></div>
              <div class="p25-row"><span class="p25-k">NPCs Vis</span><span id="d-npc" class="p25-v">--</span></div>
              <div class="p25-row"><span class="p25-k">LOD0/1/2</span><span id="d-lod" class="p25-v">--</span></div>
              <div class="p25-row"><span class="p25-k">Traffic Sig</span><span id="d-sig" class="p25-v">--</span></div>
            </div>
            <div id="d-hw-meta" class="p25-diag-meta">Probing real browser hardware APIs…</div>
          </div>
        </div>
      </div>

      <div id="p25-touch-stick"><div id="p25-touch-knob"></div></div>
      <div id="p25-touch-look">DRAG TO LOOK</div>

      <div class="p25-toolbar">
        <select id="p25-cam-select" class="p25-select" aria-label="Camera View">
          <option value="ojuelegba">1. Ojuelegba Flyover Hub</option>
          <option value="mushin">2. Mushin Market Area</option>
          <option value="yaba">3. Yaba Crosswalk &amp; Strip</option>
          <option value="commercial">4. Commercial High Street</option>
          <option value="backstreet">5. Backstreet Compounds</option>
          <option value="danfo">Close-Up: Danfo Bus</option>
          <option value="keke">Close-Up: Keke Napep</option>
          <option value="okada">Close-Up: Okada + Rider</option>
          <option value="npc">Close-Up: Lagos Pedestrians</option>
          <option value="building">Close-Up: Building Detail</option>
        </select>

        <button id="p25-q-low" class="p25-btn" data-q="LOW">LOW</button>
        <button id="p25-q-med" class="p25-btn" data-q="MEDIUM">MED</button>
        <button id="p25-q-high" class="p25-btn" data-q="HIGH">HIGH</button>

        <button id="p25-mood-day" class="p25-btn active">DAY</button>
        <button id="p25-mood-sunset" class="p25-btn sunset">SUNSET</button>
        <button id="p25-diag-btn" class="p25-btn active">STATS</button>
      </div>
    `;
    document.body.appendChild(root);

    this.el = {
      root,
      rendererBadge: root.querySelector('#p25-renderer-badge'),
      diagPanel: root.querySelector('#p25-diag-panel'),
      diagToggle: root.querySelector('#p25-diag-toggle'),
      diagSummary: root.querySelector('#p25-diag-summary'),
      diagBtn: root.querySelector('#p25-diag-btn'),
      camSelect: root.querySelector('#p25-cam-select'),
      qBtns: {
        LOW: root.querySelector('#p25-q-low'),
        MEDIUM: root.querySelector('#p25-q-med'),
        HIGH: root.querySelector('#p25-q-high'),
      },
      dayBtn: root.querySelector('#p25-mood-day'),
      sunsetBtn: root.querySelector('#p25-mood-sunset'),
      stick: root.querySelector('#p25-touch-stick'),
      knob: root.querySelector('#p25-touch-knob'),
      lookPad: root.querySelector('#p25-touch-look'),
      dFps: root.querySelector('#d-fps'),
      dMs: root.querySelector('#d-ms'),
      dDraws: root.querySelector('#d-draws'),
      dTris: root.querySelector('#d-tris'),
      dRes: root.querySelector('#d-res'),
      dPreset: root.querySelector('#d-preset'),
      dVeh: root.querySelector('#d-veh'),
      dNpc: root.querySelector('#d-npc'),
      dLod: root.querySelector('#d-lod'),
      dSig: root.querySelector('#d-sig'),
      dHwMeta: root.querySelector('#d-hw-meta'),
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
    this.el.dayBtn.addEventListener('click', () => this.cb.onSelectMood?.('day'));
    this.el.sunsetBtn.addEventListener('click', () => this.cb.onSelectMood?.('sunset'));

    // Touch Virtual Joystick (move)
    let stickOrigin = null;
    this.el.stick.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const r = this.el.stick.getBoundingClientRect();
      stickOrigin = { x: r.left + r.width / 2, y: r.top + r.height / 2, maxR: r.width * 0.36 };
    }, { passive: false });
    this.el.stick.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (!stickOrigin || !e.touches[0]) return;
      const dx = e.touches[0].clientX - stickOrigin.x;
      const dy = e.touches[0].clientY - stickOrigin.y;
      const dist = Math.hypot(dx, dy) || 1;
      const clamped = Math.min(dist, stickOrigin.maxR);
      const nx = (dx / dist) * (clamped / stickOrigin.maxR);
      const ny = (dy / dist) * (clamped / stickOrigin.maxR);
      this.el.knob.style.transform = `translate(${nx * stickOrigin.maxR}px, ${ny * stickOrigin.maxR}px)`;
      this.cb.onTouchMove?.(nx, ny);
    }, { passive: false });
    const resetStick = () => {
      stickOrigin = null;
      this.el.knob.style.transform = 'translate(0px, 0px)';
      this.cb.onTouchMove?.(0, 0);
    };
    this.el.stick.addEventListener('touchend', resetStick);
    this.el.stick.addEventListener('touchcancel', resetStick);

    // Touch Look Pad (yaw/pitch)
    let lastLook = null;
    this.el.lookPad.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (e.touches[0]) lastLook = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: false });
    this.el.lookPad.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (!lastLook || !e.touches[0]) return;
      const dx = e.touches[0].clientX - lastLook.x;
      const dy = e.touches[0].clientY - lastLook.y;
      lastLook = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      this.cb.onTouchLook?.(dx, dy);
    }, { passive: false });
    this.el.lookPad.addEventListener('touchend', () => { lastLook = null; });
  }

  setActiveQuality(presetKey) {
    for (const [k, btn] of Object.entries(this.el.qBtns)) {
      btn.classList.toggle('active', k === presetKey);
    }
  }

  setActiveMood(moodKey) {
    this.el.dayBtn.classList.toggle('active', moodKey === 'day');
    this.el.sunsetBtn.classList.toggle('active', moodKey === 'sunset');
  }

  setActiveView(viewId) {
    if (this.el.camSelect) this.el.camSelect.value = viewId;
  }

  updateDiagnostics(snap, trafficSignal, rendererAudit) {
    this.el.rendererBadge.textContent = snap.backend || snap.renderer || 'WebGL2';
    this.el.rendererBadge.classList.toggle('warn', !!rendererAudit?.fallbackTriggered);

    this.el.diagSummary.textContent = `${snap.fps} FPS · ${snap.drawCalls} draws`;
    this.el.dFps.textContent = `${snap.fps} (${snap.low1PctFps})`;
    this.el.dFps.className = `p25-v ${snap.fps >= 45 ? 'good' : snap.fps >= 25 ? 'mid' : 'hot'}`;
    this.el.dMs.textContent = `${snap.frameMs} / ${snap.cpuMs ?? 0}ms`;
    this.el.dDraws.textContent = `${snap.drawCalls}`;
    this.el.dDraws.className = `p25-v ${snap.drawCalls <= 170 ? 'good' : snap.drawCalls <= 300 ? 'mid' : 'hot'}`;
    this.el.dTris.textContent = snap.triangles >= 1000
      ? `${(snap.triangles / 1000).toFixed(1)}k`
      : `${snap.triangles}`;
    this.el.dRes.textContent = `${snap.geometries} / ${snap.textures}`;
    this.el.dPreset.textContent = snap.quality || snap.preset;
    this.el.dVeh.textContent = `${snap.activeVehicles}`;
    this.el.dNpc.textContent = `${snap.visibleNPCs} / ${snap.totalNPCs}`;
    this.el.dLod.textContent = `${snap.lod0}/${snap.lod1}/${snap.lod2}`;
    this.el.dSig.textContent = trafficSignal
      ? `EW:${trafficSignal.ewPhase} ${trafficSignal.crosswalkWalk ? 'WALK' : ''}`
      : 'N/A';

    const heapStr = snap.jsHeapUsedMB !== null
      ? `JS Heap: ${snap.jsHeapUsedMB}/${snap.jsHeapLimitMB} MB`
      : 'JS Heap: N/A (browser API hidden)';
    const ramStr = snap.deviceMemoryGB !== null ? `${snap.deviceMemoryGB}GB RAM` : 'RAM: N/A';
    const gpuStr = snap.gpuRenderer ? snap.gpuRenderer.slice(0, 44) : 'GPU string hidden';
    const auditLine = rendererAudit?.status || snap.backend;

    this.el.dHwMeta.textContent =
      `${snap.viewport} · DPR ${snap.dpr} (${snap.orientation}) · ${ramStr} · ${snap.cpuCores || '?'}C | ` +
      `${heapStr} | GPU Mem: Not exposed by Web API | ${gpuStr} | ${auditLine}`;
  }

  dispose() {
    this.el.root?.remove();
  }
}
