/**
 * Phase261HUD.js — Phase 2.6.1 Mobile-First Heavy-Scene Diagnostics & Touch Controls
 * ---------------------------------------------------------------------------
 * Preserves the exact touch-friendly Android UI from Phase 2.6 (thumb joystick,
 * right drag-look pad, 44px touch targets, safe-area insets) and upgrades the
 * collapsible telemetry overlay with Phase 2.6.1 heavy-scene diagnostics:
 *   - Draws + Peak Draws
 *   - NPCs split (Rigged / Instanced Proxies)
 *   - Occluded Clusters & DRS Step Count
 *   - Honest Browser Memory / GPU Telemetry
 */

const HUD_CSS_261 = `
.p261-hud {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 20;
  font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  color: #f8fafc;
  user-select: none;
  -webkit-user-select: none;
  touch-action: none;
}

.p261-topbar {
  position: absolute;
  top: max(8px, env(safe-area-inset-top));
  left: max(8px, env(safe-area-inset-left));
  right: max(8px, env(safe-area-inset-right));
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.p261-pill-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  pointer-events: auto;
}

.p261-brand {
  background: rgba(10, 18, 28, 0.84);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid rgba(52, 211, 153, 0.45);
  border-radius: 10px;
  padding: 5px 9px;
  display: flex;
  align-items: center;
  gap: 6px;
  box-shadow: 0 4px 14px rgba(0,0,0,0.34);
}
.p261-brand-dot {
  width: 8px; height: 8px; border-radius: 50%;
  background: #34d399;
  box-shadow: 0 0 8px #34d399;
}
.p261-brand-title { font-weight: 800; font-size: 11px; letter-spacing: 0.4px; }
.p261-brand-sub { font-size: 10px; color: #94a3b8; }

.p261-btn {
  appearance: none;
  border: 1px solid rgba(148, 163, 184, 0.30);
  background: rgba(15, 23, 42, 0.82);
  color: #e2e8f0;
  border-radius: 9px;
  padding: 6px 10px;
  min-height: 36px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.2px;
  cursor: pointer;
  transition: background 0.14s, border-color 0.14s, transform 0.08s;
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}
.p261-btn:active { transform: scale(0.95); }
.p261-btn.active {
  background: rgba(16, 185, 129, 0.90);
  border-color: #6ee7b7;
  color: #022c22;
}
.p261-btn.warn {
  background: rgba(234, 179, 8, 0.88);
  border-color: #fef08a;
  color: #1c1917;
}
.p261-btn.icon-only { padding: 6px 9px; }

.p261-diag {
  position: absolute;
  top: max(52px, calc(env(safe-area-inset-top) + 46px));
  right: max(8px, env(safe-area-inset-right));
  width: min(334px, calc(100vw - 16px));
  background: rgba(8, 15, 26, 0.88);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid rgba(52, 211, 153, 0.30);
  border-radius: 12px;
  padding: 8px 10px;
  pointer-events: auto;
  box-shadow: 0 8px 24px rgba(0,0,0,0.44);
  font-size: 11px;
  line-height: 1.35;
}
.p261-diag.collapsed .p261-diag-body { display: none; }
.p261-diag-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
}
.p261-fps-big {
  font-size: 15px;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  color: #34d399;
}
.p261-fps-big.mid { color: #facc15; }
.p261-fps-big.low { color: #f87171; }
.p261-head-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  font-variant-numeric: tabular-nums;
}
.p261-chip {
  background: rgba(30, 41, 59, 0.9);
  border: 1px solid rgba(148, 163, 184, 0.25);
  border-radius: 6px;
  padding: 2px 6px;
  font-size: 10px;
  font-weight: 700;
  color: #cbd5e1;
}
.p261-diag-body {
  margin-top: 7px;
  padding-top: 7px;
  border-top: 1px solid rgba(148, 163, 184, 0.18);
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px 10px;
  font-variant-numeric: tabular-nums;
}
.p261-kv { display: flex; justify-content: space-between; gap: 4px; }
.p261-k { color: #94a3b8; }
.p261-v { font-weight: 700; color: #f1f5f9; text-align: right; white-space: nowrap; }
.p261-diag-foot {
  grid-column: 1 / -1;
  margin-top: 3px;
  padding-top: 4px;
  border-top: 1px dashed rgba(148, 163, 184, 0.18);
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  color: #94a3b8;
}

.p261-bottombar {
  position: absolute;
  bottom: max(10px, env(safe-area-inset-bottom));
  left: 50%;
  transform: translateX(-50%);
  max-width: calc(100vw - 16px);
  display: flex;
  align-items: center;
  gap: 5px;
  overflow-x: auto;
  padding: 4px 6px;
  background: rgba(10, 18, 28, 0.78);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid rgba(148, 163, 184, 0.24);
  border-radius: 12px;
  pointer-events: auto;
  scrollbar-width: none;
}
.p261-bottombar::-webkit-scrollbar { display: none; }
.p261-bottombar .p261-btn { white-space: nowrap; min-height: 36px; padding: 6px 10px; }

.p261-joy-zone {
  position: absolute;
  left: max(14px, env(safe-area-inset-left));
  bottom: max(64px, calc(env(safe-area-inset-bottom) + 58px));
  width: 112px;
  height: 112px;
  border-radius: 50%;
  background: rgba(15, 23, 42, 0.34);
  border: 2px solid rgba(255, 255, 255, 0.22);
  pointer-events: auto;
  touch-action: none;
  display: flex;
  align-items: center;
  justify-content: center;
}
.p261-joy-knob {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: rgba(52, 211, 153, 0.78);
  border: 2px solid #ecfdf5;
  box-shadow: 0 4px 12px rgba(0,0,0,0.45);
  transform: translate(0px, 0px);
  pointer-events: none;
}
.p261-look-zone {
  position: absolute;
  right: max(12px, env(safe-area-inset-right));
  bottom: max(64px, calc(env(safe-area-inset-bottom) + 58px));
  width: min(44vw, 220px);
  height: 124px;
  border-radius: 16px;
  background: rgba(15, 23, 42, 0.14);
  border: 1px dashed rgba(255, 255, 255, 0.16);
  pointer-events: auto;
  touch-action: none;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  padding: 6px 9px;
  font-size: 10px;
  color: rgba(226, 232, 240, 0.55);
}

.p261-desktop-hint {
  position: absolute;
  left: max(10px, env(safe-area-inset-left));
  bottom: max(60px, calc(env(safe-area-inset-bottom) + 54px));
  background: rgba(10, 18, 28, 0.68);
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 8px;
  padding: 5px 9px;
  font-size: 10px;
  color: #cbd5e1;
}

@media (max-width: 720px) {
  .p261-brand-sub { display: none; }
  .p261-btn { min-height: 38px; padding: 5px 8px; font-size: 11px; }
  .p261-diag { top: max(58px, calc(env(safe-area-inset-top) + 52px)); width: min(334px, calc(100vw - 16px)); }
}
@media (max-width: 560px) {
  .p261-diag {
    top: max(100px, calc(env(safe-area-inset-top) + 94px));
    left: max(8px, env(safe-area-inset-left));
    right: max(8px, env(safe-area-inset-right));
    width: auto;
    font-size: 10.5px;
  }
}
@media (max-height: 460px) and (orientation: landscape) {
  .p261-joy-zone { width: 92px; height: 92px; bottom: 54px; }
  .p261-joy-knob { width: 38px; height: 38px; }
  .p261-look-zone { height: 96px; bottom: 54px; width: 170px; }
  .p261-diag { top: 46px; width: 336px; left: auto; right: 8px; font-size: 10.5px; }
}
`;

export default class Phase261HUD {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)').matches);

    this.touchMove = { x: 0, y: 0 };
    this.touchLookDelta = { x: 0, y: 0 };

    this._styleEl = document.createElement('style');
    this._styleEl.textContent = HUD_CSS_261;
    document.head.appendChild(this._styleEl);

    this.root = document.createElement('div');
    this.root.className = 'p261-hud';
    document.body.appendChild(this.root);

    this._buildDOM();
    this._bindTouchControls();
    this._updateClock = 0;
  }

  _buildDOM() {
    this.root.innerHTML = `
      <div class="p261-topbar">
        <div class="p261-pill-row">
          <div class="p261-brand">
            <span class="p261-brand-dot"></span>
            <div>
              <div class="p261-brand-title">LAGOS · PHASE 2.6.1</div>
              <div class="p261-brand-sub">Heavy Scene Optimization</div>
            </div>
          </div>
          <a href="/phase26-test.html" class="p261-btn" style="text-decoration:none;display:inline-flex;align-items:center;" title="Compare with Phase 2.6">2.6</a>
        </div>

        <div class="p261-pill-row">
          <button class="p261-btn" data-q="LOW">LOW</button>
          <button class="p261-btn" data-q="MEDIUM">MED</button>
          <button class="p261-btn" data-q="HIGH">HIGH</button>
          <button class="p261-btn active" id="p261-drs-btn">DRS ON</button>
          <button class="p261-btn" id="p261-mood-btn">Day</button>
          <button class="p261-btn icon-only" id="p261-diag-toggle" title="Toggle Telemetry">HUD</button>
        </div>
      </div>

      <div class="p261-diag" id="p261-diag">
        <div class="p261-diag-head" id="p261-diag-head">
          <div class="p261-head-summary">
            <span class="p261-fps-big" id="p261-fps">-- FPS</span>
            <span class="p261-chip" id="p261-1p">1%: --</span>
          </div>
          <div class="p261-head-summary">
            <span class="p261-chip" id="p261-drs-chip">1.00x</span>
            <span class="p261-chip" id="p261-q-chip">LOW</span>
          </div>
        </div>
        <div class="p261-diag-body">
          <div class="p261-kv"><span class="p261-k">P50/P95/Max</span><span class="p261-v" id="p261-ft">--</span></div>
          <div class="p261-kv"><span class="p261-k">CPU Update</span><span class="p261-v" id="p261-cpu">-- ms</span></div>
          <div class="p261-kv"><span class="p261-k">Draws (Pk)</span><span class="p261-v" id="p261-draws">--</span></div>
          <div class="p261-kv"><span class="p261-k">Triangles</span><span class="p261-v" id="p261-tris">--</span></div>
          <div class="p261-kv"><span class="p261-k">Veh / NPC</span><span class="p261-v" id="p261-ent">--</span></div>
          <div class="p261-kv"><span class="p261-k">Rig / Prx</span><span class="p261-v" id="p261-rig">--</span></div>
          <div class="p261-kv"><span class="p261-k">Geos / Tex</span><span class="p261-v" id="p261-res">--</span></div>
          <div class="p261-kv"><span class="p261-k">Occ / DRS#</span><span class="p261-v" id="p261-occ">--</span></div>
          <div class="p261-kv"><span class="p261-k">JS Heap</span><span class="p261-v" id="p261-mem">--</span></div>
          <div class="p261-kv"><span class="p261-k">Backend</span><span class="p261-v" id="p261-gpu">--</span></div>
          <div class="p261-diag-foot">
            <span id="p261-viewport">--</span>
            <span id="p261-renderer-lbl">WebGL2</span>
          </div>
        </div>
      </div>

      <div class="p261-bottombar" id="p261-districts">
        <button class="p261-btn active" data-loc="ojuelegba">Ojuelegba</button>
        <button class="p261-btn" data-loc="yaba">Yaba</button>
        <button class="p261-btn" data-loc="mushin">Mushin Market</button>
        <button class="p261-btn" data-loc="commercial">Commercial</button>
        <button class="p261-btn" data-loc="backstreet">Backstreet</button>
      </div>

      ${
        this.isTouchDevice
          ? `<div class="p261-joy-zone" id="p261-joy"><div class="p261-joy-knob" id="p261-joy-knob"></div></div>
             <div class="p261-look-zone" id="p261-look">DRAG TO LOOK</div>`
          : `<div class="p261-desktop-hint">WASD move · Drag to look · 1-5 districts · Q quality · R DRS · H HUD</div>`
      }
    `;

    this._els = {
      diag: this.root.querySelector('#p261-diag'),
      fps: this.root.querySelector('#p261-fps'),
      low1: this.root.querySelector('#p261-1p'),
      drsChip: this.root.querySelector('#p261-drs-chip'),
      qChip: this.root.querySelector('#p261-q-chip'),
      ft: this.root.querySelector('#p261-ft'),
      cpu: this.root.querySelector('#p261-cpu'),
      draws: this.root.querySelector('#p261-draws'),
      tris: this.root.querySelector('#p261-tris'),
      ent: this.root.querySelector('#p261-ent'),
      rig: this.root.querySelector('#p261-rig'),
      res: this.root.querySelector('#p261-res'),
      occ: this.root.querySelector('#p261-occ'),
      mem: this.root.querySelector('#p261-mem'),
      gpu: this.root.querySelector('#p261-gpu'),
      viewport: this.root.querySelector('#p261-viewport'),
      rendererLbl: this.root.querySelector('#p261-renderer-lbl'),
      drsBtn: this.root.querySelector('#p261-drs-btn'),
      moodBtn: this.root.querySelector('#p261-mood-btn'),
    };

    this.root.querySelectorAll('[data-q]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onQualityChange?.(btn.dataset.q));
    });
    this.root.querySelectorAll('[data-loc]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onDistrictChange?.(btn.dataset.loc));
    });
    this._els.drsBtn.addEventListener('click', () => this.cb.onToggleDRS?.());
    this._els.moodBtn.addEventListener('click', () => this.cb.onToggleMood?.());
    const toggleDiag = () => this._els.diag.classList.toggle('collapsed');
    this.root.querySelector('#p261-diag-toggle').addEventListener('click', toggleDiag);
    this.root.querySelector('#p261-diag-head').addEventListener('click', toggleDiag);
  }

  _bindTouchControls() {
    if (!this.isTouchDevice) return;
    const joy = this.root.querySelector('#p261-joy');
    const knob = this.root.querySelector('#p261-joy-knob');
    const look = this.root.querySelector('#p261-look');
    if (!joy || !knob || !look) return;

    let joyId = null;
    let joyCx = 0; let joyCy = 0;
    const maxR = 38;

    const updateJoy = (clientX, clientY) => {
      let dx = clientX - joyCx;
      let dy = clientY - joyCy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.touchMove.x = dx / maxR;
      this.touchMove.y = -dy / maxR;
    };

    joy.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      joyId = e.pointerId;
      joy.setPointerCapture?.(e.pointerId);
      const r = joy.getBoundingClientRect();
      joyCx = r.left + r.width / 2;
      joyCy = r.top + r.height / 2;
      updateJoy(e.clientX, e.clientY);
    });
    joy.addEventListener('pointermove', (e) => {
      if (e.pointerId !== joyId) return;
      e.preventDefault();
      updateJoy(e.clientX, e.clientY);
    });
    const endJoy = (e) => {
      if (e.pointerId !== joyId) return;
      joyId = null;
      knob.style.transform = 'translate(0px, 0px)';
      this.touchMove.x = 0;
      this.touchMove.y = 0;
    };
    joy.addEventListener('pointerup', endJoy);
    joy.addEventListener('pointercancel', endJoy);

    let lookId = null;
    let lastX = 0; let lastY = 0;
    look.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      lookId = e.pointerId;
      look.setPointerCapture?.(e.pointerId);
      lastX = e.clientX;
      lastY = e.clientY;
    });
    look.addEventListener('pointermove', (e) => {
      if (e.pointerId !== lookId) return;
      e.preventDefault();
      this.touchLookDelta.x += e.clientX - lastX;
      this.touchLookDelta.y += e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
    });
    const endLook = (e) => { if (e.pointerId === lookId) lookId = null; };
    look.addEventListener('pointerup', endLook);
    look.addEventListener('pointercancel', endLook);
  }

  consumeLookDelta() {
    const dx = this.touchLookDelta.x;
    const dy = this.touchLookDelta.y;
    this.touchLookDelta.x = 0;
    this.touchLookDelta.y = 0;
    return { dx, dy };
  }

  setActiveQuality(id) {
    this.root.querySelectorAll('[data-q]').forEach((b) => b.classList.toggle('active', b.dataset.q === id));
    this._els.qChip.textContent = id === 'MEDIUM' ? 'MED' : id;
  }

  setActiveDistrict(locKey) {
    this.root.querySelectorAll('[data-loc]').forEach((b) => b.classList.toggle('active', b.dataset.loc === locKey));
  }

  setDRSState(enabled) {
    this._els.drsBtn.textContent = enabled ? 'DRS ON' : 'DRS OFF';
    this._els.drsBtn.classList.toggle('active', enabled);
  }

  setMoodLabel(mood) {
    this._els.moodBtn.textContent = mood === 'sunset' ? 'Sunset' : 'Day';
    this._els.moodBtn.classList.toggle('warn', mood === 'sunset');
  }

  setCollapsed(collapsed) {
    this._els.diag.classList.toggle('collapsed', !!collapsed);
  }

  updateMetrics(snap, dt) {
    this._updateClock += dt;
    if (this._updateClock < 0.25) return;
    this._updateClock = 0;

    const avgFps = snap.avgFps || snap.fps || 0;
    const fpsEl = this._els.fps;
    fpsEl.textContent = `${avgFps} FPS`;
    fpsEl.classList.toggle('mid', avgFps >= 28 && avgFps < 48);
    fpsEl.classList.toggle('low', avgFps < 28);

    this._els.low1.textContent = `1%: ${snap.low1PctFps || 0}`;
    this._els.drsChip.textContent = `${(snap.drsScale || 1).toFixed(2)}x`;
    const fmtMs = (v) => (v >= 100 ? v.toFixed(0) : v.toFixed(1));
    this._els.ft.textContent = `${fmtMs(snap.p50Ms)}/${fmtMs(snap.p95Ms)}/${fmtMs(snap.maxMs)}`;
    this._els.cpu.textContent = `${snap.avgCpuMs.toFixed(1)} ms`;
    this._els.draws.textContent = `${snap.drawCalls} (${snap.peakDrawCalls})`;
    this._els.tris.textContent = snap.triangles >= 1000 ? `${(snap.triangles / 1000).toFixed(1)}k` : `${snap.triangles}`;
    this._els.ent.textContent = `${snap.activeVehicles}v / ${snap.visibleNPCs}n`;
    this._els.rig.textContent = `${snap.riggedNPCs}r / ${snap.proxyNPCs}p`;
    this._els.res.textContent = `${snap.geometries} / ${snap.textures}`;
    this._els.occ.textContent = `${snap.occludedQuadrants} / ${snap.drsSteps}`;
    this._els.mem.textContent = snap.jsHeapUsedMB != null ? `${snap.jsHeapUsedMB} MB` : 'N/A';
    const vShort = snap.gpuVendor && snap.gpuVendor !== 'Unavailable' ? snap.gpuVendor.replace(/\s*\(.*/, '').slice(0, 12) : snap.backend;
    this._els.gpu.textContent = vShort;
    this._els.viewport.textContent = `${snap.viewport} · ${snap.backingRes}`;
    this._els.rendererLbl.textContent = `${snap.backend} · ${snap.quality}`;
  }

  dispose() {
    this.root.remove();
    this._styleEl.remove();
  }
}
