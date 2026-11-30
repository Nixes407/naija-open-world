/**
 * GraphicsSettingsUI.js — Professional In-Game Graphics Settings Menu,
 * Optional Expandable Diagnostics Panel, Performance Warning Banner & Touch HUD
 * ---------------------------------------------------------------------------
 * Features:
 *  - Clean Graphics Settings modal with RECOMMENDED, LOW, MEDIUM, HIGH cards,
 *    active badges, descriptions, feature tags, DRS toggle, Re-run Benchmark,
 *    and Restore Recommended actions.
 *  - Optional expandable Diagnostics panel displaying all hardware & live
 *    telemetry fields while clearly distinguishing "Unavailable" from 0!
 *  - Non-intrusive warning banner when a manually selected HIGH/MEDIUM profile
 *    cannot keep up, letting the player choose without ever silently overriding.
 *  - Full Android Portrait & Landscape touch support (joystick + drag-to-look).
 */

import { GRAPHICS_MODES, GRAPHICS_MODE_ORDER } from './GraphicsProfiles.js';

const UI_CSS = `
.ugfx-root {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 30;
  font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  color: #f8fafc;
  user-select: none;
  -webkit-user-select: none;
  touch-action: none;
}

.ugfx-topbar {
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

.ugfx-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  pointer-events: auto;
}

.ugfx-brand {
  background: rgba(8, 16, 28, 0.86);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid rgba(52, 211, 153, 0.45);
  border-radius: 10px;
  padding: 5px 10px;
  display: flex;
  align-items: center;
  gap: 7px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.36);
}
.ugfx-dot {
  width: 8px; height: 8px; border-radius: 50%;
  background: #34d399;
  box-shadow: 0 0 8px #34d399;
}
.ugfx-brand-title { font-weight: 800; font-size: 11px; letter-spacing: 0.4px; }
.ugfx-brand-sub { font-size: 10px; color: #94a3b8; }

.ugfx-btn {
  appearance: none;
  border: 1px solid rgba(148, 163, 184, 0.30);
  background: rgba(15, 23, 42, 0.84);
  color: #e2e8f0;
  border-radius: 9px;
  padding: 6px 11px;
  min-height: 38px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.2px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  text-decoration: none;
  transition: background 0.14s, border-color 0.14s, transform 0.08s;
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}
.ugfx-btn:active { transform: scale(0.96); }
.ugfx-btn.primary {
  background: rgba(16, 185, 129, 0.96);
  border-color: #6ee7b7;
  color: #022c22;
}
.ugfx-btn.active {
  background: rgba(6, 36, 28, 0.92);
  border-color: #34d399;
  color: #ecfdf5;
  box-shadow: 0 3px 12px rgba(0, 0, 0, 0.36);
}
.ugfx-btn.warn {
  background: rgba(234, 179, 8, 0.94);
  border-color: #fef08a;
  color: #1c1917;
}

.ugfx-mode-pill {
  background: rgba(6, 36, 28, 0.92);
  border: 1px solid #34d399;
  color: #ecfdf5;
  border-radius: 9px;
  padding: 6px 11px;
  min-height: 38px;
  font-size: 11px;
  font-weight: 800;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  box-shadow: 0 3px 12px rgba(0, 0, 0, 0.36);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}

/* ── Expandable Diagnostics Panel ── */
.ugfx-diag {
  position: absolute;
  top: max(54px, calc(env(safe-area-inset-top) + 48px));
  right: max(8px, env(safe-area-inset-right));
  width: min(378px, calc(100vw - 16px));
  background: rgba(8, 15, 26, 0.92);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid rgba(52, 211, 153, 0.34);
  border-radius: 12px;
  padding: 8px 11px;
  pointer-events: auto;
  box-shadow: 0 8px 26px rgba(0, 0, 0, 0.48);
  font-size: 11px;
  line-height: 1.35;
}
.ugfx-diag.collapsed .ugfx-diag-body { display: none; }
.ugfx-diag-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
}
.ugfx-fps {
  font-size: 15px;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  color: #34d399;
}
.ugfx-fps.mid { color: #facc15; }
.ugfx-fps.low { color: #f87171; }
.ugfx-chip {
  background: rgba(30, 41, 59, 0.92);
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 6px;
  padding: 2px 6px;
  font-size: 10px;
  font-weight: 700;
  color: #cbd5e1;
  white-space: nowrap;
}
.ugfx-chip.emerald {
  background: rgba(6, 78, 59, 0.85);
  border-color: rgba(52, 211, 153, 0.55);
  color: #a7f3d0;
}
.ugfx-diag-body {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(148, 163, 184, 0.18);
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px 10px;
  font-variant-numeric: tabular-nums;
}
.ugfx-kv { display: flex; justify-content: space-between; gap: 6px; min-width: 0; }
.ugfx-kv.full { grid-column: 1 / -1; }
.ugfx-k { color: #94a3b8; white-space: nowrap; }
.ugfx-v { font-weight: 700; color: #f1f5f9; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ugfx-v.muted { color: #94a3b8; font-weight: 600; font-style: italic; }
.ugfx-diag-foot {
  grid-column: 1 / -1;
  margin-top: 4px;
  padding-top: 5px;
  border-top: 1px dashed rgba(148, 163, 184, 0.18);
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 10px;
  color: #94a3b8;
}
.ugfx-diag-note {
  grid-column: 1 / -1;
  display: none;
  margin-top: 3px;
  padding: 5px 7px;
  border-radius: 7px;
  background: rgba(120, 53, 15, 0.38);
  border: 1px solid rgba(251, 191, 36, 0.42);
  color: #fde68a;
  font-size: 10px;
  line-height: 1.35;
}
.ugfx-diag-note.visible { display: block; }
.ugfx-diag-note.kept {
  background: rgba(15, 23, 42, 0.72);
  border-color: rgba(148, 163, 184, 0.30);
  color: #cbd5e1;
}

/* ── Performance Warning Banner (Manual Mode) ── */
.ugfx-warn-banner {
  position: absolute;
  z-index: 42;
  top: max(56px, calc(env(safe-area-inset-top) + 50px));
  left: max(8px, env(safe-area-inset-left));
  width: min(392px, calc(100vw - 16px));
  background: rgba(69, 26, 3, 0.96);
  border: 1.5px solid rgba(251, 191, 36, 0.88);
  border-radius: 12px;
  padding: 10px 12px;
  pointer-events: auto;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.58);
  display: none;
  flex-direction: column;
  gap: 8px;
}
.ugfx-warn-banner.visible { display: flex; }
.ugfx-warn-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.ugfx-warn-title { font-size: 12px; font-weight: 800; color: #fef08a; }
.ugfx-warn-sim {
  display: none;
  background: rgba(251, 191, 36, 0.18);
  border: 1px solid rgba(251, 191, 36, 0.65);
  color: #fde68a;
  border-radius: 999px;
  padding: 1px 7px;
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.2px;
}
.ugfx-warn-sim.visible { display: inline-block; }
.ugfx-warn-msg { font-size: 11px; color: #fef3c7; line-height: 1.42; }
.ugfx-warn-why {
  font-size: 10px;
  color: #fde68a;
  background: rgba(0, 0, 0, 0.25);
  border-radius: 7px;
  padding: 5px 7px;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}
.ugfx-warn-actions { display: flex; flex-wrap: wrap; gap: 6px; }

/* ── Graphics Settings Modal ── */
.ugfx-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: rgba(3, 8, 18, 0.72);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  display: none;
  align-items: center;
  justify-content: center;
  padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
  pointer-events: auto;
}
.ugfx-modal-backdrop.open { display: flex; }

.ugfx-modal {
  width: min(640px, 100%);
  max-height: min(90vh, 720px);
  background: linear-gradient(180deg, #0d1828 0%, #09111e 100%);
  border: 1px solid rgba(52, 211, 153, 0.35);
  border-radius: 16px;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  touch-action: pan-y;
}

.ugfx-modal-head {
  padding: 14px 16px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.18);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.ugfx-modal-title { font-size: 15px; font-weight: 900; letter-spacing: 0.2px; }
.ugfx-modal-sub { font-size: 11px; color: #94a3b8; margin-top: 2px; }

.ugfx-modal-body {
  padding: 14px 16px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  touch-action: pan-y;
}

.ugfx-mode-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.ugfx-card {
  text-align: left;
  background: rgba(15, 23, 42, 0.85);
  border: 1.5px solid rgba(148, 163, 184, 0.24);
  border-radius: 12px;
  padding: 11px 12px;
  color: #f8fafc;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: border-color 0.14s, background 0.14s, transform 0.08s;
}
.ugfx-card:hover { border-color: rgba(52, 211, 153, 0.55); }
.ugfx-card:active { transform: scale(0.985); }
.ugfx-card.selected {
  background: rgba(6, 78, 59, 0.36);
  border-color: #34d399;
  box-shadow: 0 0 0 1px rgba(52, 211, 153, 0.35), 0 8px 20px rgba(6, 78, 59, 0.28);
}
.ugfx-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.ugfx-card-title { font-size: 13px; font-weight: 900; letter-spacing: 0.3px; }
.ugfx-selected-badge {
  display: none;
  background: #10b981;
  color: #022c22;
  border-radius: 999px;
  padding: 2px 8px;
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 0.3px;
}
.ugfx-card.selected .ugfx-selected-badge { display: inline-block; }
.ugfx-card-desc { font-size: 11.5px; color: #cbd5e1; line-height: 1.38; }
.ugfx-card-summary { font-size: 10.5px; color: #6ee7b7; font-weight: 700; }

.ugfx-controls-box {
  background: rgba(15, 23, 42, 0.65);
  border: 1px solid rgba(148, 163, 184, 0.20);
  border-radius: 12px;
  padding: 11px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ugfx-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.ugfx-toggle-label { font-size: 12px; font-weight: 800; color: #f1f5f9; }
.ugfx-toggle-hint { font-size: 11px; color: #94a3b8; margin-top: 2px; }

.ugfx-device-strip {
  background: rgba(8, 15, 26, 0.80);
  border: 1px solid rgba(148, 163, 184, 0.18);
  border-radius: 10px;
  padding: 9px 11px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px 12px;
  font-size: 11px;
}

.ugfx-modal-foot {
  padding: 11px 16px;
  border-top: 1px solid rgba(148, 163, 184, 0.16);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background: rgba(6, 12, 22, 0.72);
}

/* ── Bottom District Bar & Touch Controls ── */
.ugfx-bottombar {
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
  background: rgba(10, 18, 28, 0.80);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid rgba(148, 163, 184, 0.24);
  border-radius: 12px;
  pointer-events: auto;
  scrollbar-width: none;
}
.ugfx-bottombar::-webkit-scrollbar { display: none; }
.ugfx-bottombar .ugfx-btn { white-space: nowrap; min-height: 36px; padding: 6px 10px; }

.ugfx-joy-zone {
  position: absolute;
  left: max(14px, env(safe-area-inset-left));
  bottom: max(64px, calc(env(safe-area-inset-bottom) + 58px));
  width: 110px; height: 110px; border-radius: 50%;
  background: rgba(15, 23, 42, 0.34);
  border: 2px solid rgba(255, 255, 255, 0.22);
  pointer-events: auto; touch-action: none;
  display: flex; align-items: center; justify-content: center;
}
.ugfx-joy-knob {
  width: 44px; height: 44px; border-radius: 50%;
  background: rgba(52, 211, 153, 0.80);
  border: 2px solid #ecfdf5;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
  pointer-events: none;
}
.ugfx-look-zone {
  position: absolute;
  right: max(12px, env(safe-area-inset-right));
  bottom: max(64px, calc(env(safe-area-inset-bottom) + 58px));
  width: min(44vw, 210px); height: 118px; border-radius: 16px;
  background: rgba(15, 23, 42, 0.14);
  border: 1px dashed rgba(255, 255, 255, 0.16);
  pointer-events: auto; touch-action: none;
  display: flex; align-items: flex-end; justify-content: flex-end;
  padding: 6px 9px; font-size: 10px; color: rgba(226, 232, 240, 0.58);
}

.ugfx-desktop-hint {
  position: absolute;
  left: max(10px, env(safe-area-inset-left));
  bottom: max(60px, calc(env(safe-area-inset-bottom) + 54px));
  background: rgba(10, 18, 28, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.20);
  border-radius: 8px;
  padding: 5px 9px;
  font-size: 10px;
  color: #cbd5e1;
}

@media (max-width: 640px) {
  .ugfx-brand-sub { display: none; }
  .ugfx-mode-grid { grid-template-columns: 1fr; }
  .ugfx-device-strip { grid-template-columns: 1fr; }
  .ugfx-diag {
    top: max(102px, calc(env(safe-area-inset-top) + 96px));
    left: max(8px, env(safe-area-inset-left));
    right: max(8px, env(safe-area-inset-right));
    width: auto;
    font-size: 10.5px;
  }
  .ugfx-warn-banner {
    top: auto;
    bottom: max(192px, calc(env(safe-area-inset-bottom) + 188px));
    left: max(8px, env(safe-area-inset-left));
    right: max(8px, env(safe-area-inset-right));
    width: auto;
  }
}
@media (max-height: 460px) and (orientation: landscape) {
  .ugfx-joy-zone { width: 90px; height: 90px; bottom: 54px; }
  .ugfx-joy-knob { width: 36px; height: 36px; }
  .ugfx-look-zone { height: 92px; bottom: 54px; width: 168px; }
  .ugfx-diag { top: 48px; width: 370px; left: auto; right: 8px; font-size: 10.5px; }
  .ugfx-modal { max-height: 94vh; }
  .ugfx-modal-head { padding: 9px 14px; }
  .ugfx-modal-body { padding: 10px 14px; gap: 8px; }
  .ugfx-modal-foot { padding: 8px 14px; }
  .ugfx-mode-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
  .ugfx-card { padding: 8px 10px; gap: 4px; }
  .ugfx-card-desc { font-size: 10.5px; line-height: 1.3; }
}
`;

function fmtOrUnavailable(val, suffix = '') {
  if (val === null || val === undefined || val === '') return { text: 'Unavailable', muted: true };
  return { text: `${val}${suffix}`, muted: false };
}

export default class GraphicsSettingsUI {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)').matches);

    this.touchMove = { x: 0, y: 0 };
    this.touchLookDelta = { x: 0, y: 0 };
    this._modalOpen = false;
    this._diagExpanded = true;
    this._hudClock = 0;

    this._styleEl = document.createElement('style');
    this._styleEl.textContent = UI_CSS;
    document.head.appendChild(this._styleEl);

    this.root = document.createElement('div');
    this.root.className = 'ugfx-root';
    document.body.appendChild(this.root);

    this._buildDOM();
    this._bindTouchControls();
  }

  _buildDOM() {
    const cardsHTML = GRAPHICS_MODE_ORDER.map((id) => {
      const info = GRAPHICS_MODES[id];
      return `
        <button type="button" class="ugfx-card" data-gfx-mode="${id}" aria-pressed="false">
          <div class="ugfx-card-head">
            <span class="ugfx-card-title">${info.label}</span>
            <span class="ugfx-selected-badge">ACTIVE</span>
          </div>
          <div class="ugfx-card-desc">${info.description}</div>
          <div class="ugfx-card-summary">${info.summary}</div>
        </button>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="ugfx-topbar">
        <div class="ugfx-row">
          <div class="ugfx-brand">
            <span class="ugfx-dot"></span>
            <div>
              <div class="ugfx-brand-title">NAIJA OPEN WORLD · GRAPHICS</div>
              <div class="ugfx-brand-sub">Universal Adaptive Graphics Lab</div>
            </div>
          </div>
          <a href="/phase261-test.html" class="ugfx-btn" title="Open Phase 2.6.1 Lab">2.6.1</a>
        </div>

        <div class="ugfx-row">
          <button type="button" class="ugfx-mode-pill" id="ugfx-open-settings" title="Open Graphics Settings (G)">
            <span>⚙ Graphics:</span>
            <span id="ugfx-pill-mode">RECOMMENDED</span>
          </button>
          <button type="button" class="ugfx-btn" id="ugfx-mood-btn">Day</button>
          <button type="button" class="ugfx-btn active" id="ugfx-diag-btn" title="Expand/Collapse Diagnostics (H)">Diagnostics</button>
        </div>
      </div>

      <!-- Manual Performance Warning Banner -->
      <div class="ugfx-warn-banner" id="ugfx-warn-banner" role="alert">
        <div class="ugfx-warn-head">
          <div class="ugfx-warn-title">Performance Notice</div>
          <span class="ugfx-warn-sim" id="ugfx-warn-sim">Simulated QA Load</span>
        </div>
        <div class="ugfx-warn-msg" id="ugfx-warn-msg"></div>
        <div class="ugfx-warn-why" id="ugfx-warn-why"></div>
        <div class="ugfx-warn-actions">
          <button type="button" class="ugfx-btn primary" id="ugfx-warn-rec">Use Recommended</button>
          <button type="button" class="ugfx-btn" id="ugfx-warn-lower">Switch to Lower Tier</button>
          <button type="button" class="ugfx-btn" id="ugfx-warn-keep">Keep Current</button>
        </div>
      </div>

      <!-- Optional Expandable Diagnostics Panel -->
      <div class="ugfx-diag" id="ugfx-diag">
        <div class="ugfx-diag-head" id="ugfx-diag-head">
          <div style="display:flex;align-items:center;gap:7px;">
            <span class="ugfx-fps" id="ugfx-fps">-- FPS</span>
            <span class="ugfx-chip" id="ugfx-low1">1%: --</span>
          </div>
          <div style="display:flex;align-items:center;gap:5px;">
            <span class="ugfx-chip emerald" id="ugfx-mode-chip">REC · --</span>
            <span class="ugfx-chip" id="ugfx-drs-chip">DRS ON</span>
          </div>
        </div>

        <div class="ugfx-diag-body">
          <div class="ugfx-kv"><span class="ugfx-k">Mode</span><span class="ugfx-v" id="ugfx-d-mode">--</span></div>
          <div class="ugfx-kv"><span class="ugfx-k">Detected</span><span class="ugfx-v" id="ugfx-d-tier">--</span></div>
          <div class="ugfx-kv"><span class="ugfx-k">WebGL</span><span class="ugfx-v" id="ugfx-d-webgl">--</span></div>
          <div class="ugfx-kv"><span class="ugfx-k">Memory</span><span class="ugfx-v" id="ugfx-d-mem">--</span></div>
          <div class="ugfx-kv full"><span class="ugfx-k">Renderer</span><span class="ugfx-v" id="ugfx-d-renderer">--</span></div>
          <div class="ugfx-kv"><span class="ugfx-k">Frame (50/95)</span><span class="ugfx-v" id="ugfx-d-ft">--</span></div>
          <div class="ugfx-kv"><span class="ugfx-k">Max / Source</span><span class="ugfx-v" id="ugfx-d-src">--</span></div>
          <div class="ugfx-kv"><span class="ugfx-k">Frame Jitter</span><span class="ugfx-v" id="ugfx-d-jit">--</span></div>
          <div class="ugfx-kv"><span class="ugfx-k">CPU Update</span><span class="ugfx-v" id="ugfx-d-cpu">--</span></div>
          <div class="ugfx-kv"><span class="ugfx-k">Draw Calls</span><span class="ugfx-v" id="ugfx-d-draws">--</span></div>
          <div class="ugfx-kv"><span class="ugfx-k">Triangles</span><span class="ugfx-v" id="ugfx-d-tris">--</span></div>
          <div class="ugfx-kv"><span class="ugfx-k">Internal Res</span><span class="ugfx-v" id="ugfx-d-res">--</span></div>
          <div class="ugfx-kv"><span class="ugfx-k">DRS Status</span><span class="ugfx-v" id="ugfx-d-drs">--</span></div>
          <div class="ugfx-kv"><span class="ugfx-k">Traffic / NPCs</span><span class="ugfx-v" id="ugfx-d-ent">--</span></div>
          <div class="ugfx-kv"><span class="ugfx-k">Rigged / Proxy</span><span class="ugfx-v" id="ugfx-d-rig">--</span></div>
          <div class="ugfx-kv full"><span class="ugfx-k">Warn Policy</span><span class="ugfx-v" id="ugfx-d-gate">--</span></div>
          <div class="ugfx-diag-note" id="ugfx-d-warn-note"></div>
          <div class="ugfx-diag-foot">
            <span id="ugfx-d-adapt">Status: Monitoring</span>
            <span id="ugfx-d-storage">Saved locally</span>
          </div>
        </div>
      </div>

      <!-- In-Game Graphics Settings Modal -->
      <div class="ugfx-modal-backdrop" id="ugfx-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="ugfx-modal-title">
        <div class="ugfx-modal">
          <div class="ugfx-modal-head">
            <div>
              <div class="ugfx-modal-title" id="ugfx-modal-title">Graphics Settings</div>
              <div class="ugfx-modal-sub" id="ugfx-modal-sub">Choose a quality profile or let Naija Open World tune settings automatically.</div>
            </div>
            <button type="button" class="ugfx-btn" id="ugfx-close-settings">Done</button>
          </div>

          <div class="ugfx-modal-body">
            <div class="ugfx-mode-grid" id="ugfx-mode-grid">
              ${cardsHTML}
            </div>

            <div class="ugfx-controls-box">
              <div class="ugfx-toggle-row">
                <div>
                  <div class="ugfx-toggle-label">Dynamic Resolution Scaling (DRS)</div>
                  <div class="ugfx-toggle-hint">Smoothly adjusts internal render resolution to protect frame pacing during heavy Lagos traffic.</div>
                </div>
                <button type="button" class="ugfx-btn primary" id="ugfx-drs-toggle">ON</button>
              </div>
            </div>

            <div class="ugfx-device-strip">
              <div class="ugfx-kv"><span class="ugfx-k">Detected Tier</span><span class="ugfx-v" id="ugfx-m-tier">--</span></div>
              <div class="ugfx-kv"><span class="ugfx-k">Active Profile</span><span class="ugfx-v" id="ugfx-m-active">--</span></div>
              <div class="ugfx-kv"><span class="ugfx-k">CPU / RAM</span><span class="ugfx-v" id="ugfx-m-hw">--</span></div>
              <div class="ugfx-kv"><span class="ugfx-k">Benchmark</span><span class="ugfx-v" id="ugfx-m-bench">--</span></div>
            </div>
          </div>

          <div class="ugfx-modal-foot">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="ugfx-btn" id="ugfx-restore-rec">Restore Recommended</button>
              <button type="button" class="ugfx-btn" id="ugfx-rerun-bench">Re-run Benchmark</button>
            </div>
            <span class="ugfx-chip" id="ugfx-m-storage">Preferences saved locally</span>
          </div>
        </div>
      </div>

      <!-- District Switcher Bar -->
      <div class="ugfx-bottombar" id="ugfx-districts">
        <button type="button" class="ugfx-btn active" data-loc="ojuelegba">Ojuelegba</button>
        <button type="button" class="ugfx-btn" data-loc="yaba">Yaba</button>
        <button type="button" class="ugfx-btn" data-loc="mushin">Mushin Market</button>
        <button type="button" class="ugfx-btn" data-loc="commercial">Commercial</button>
        <button type="button" class="ugfx-btn" data-loc="backstreet">Backstreet</button>
      </div>

      ${
        this.isTouchDevice
          ? `<div class="ugfx-joy-zone" id="ugfx-joy"><div class="ugfx-joy-knob" id="ugfx-joy-knob"></div></div>
             <div class="ugfx-look-zone" id="ugfx-look">DRAG TO LOOK</div>`
          : `<div class="ugfx-desktop-hint">WASD move · Drag look · G Graphics Settings · H Diagnostics · 1-5 Districts</div>`
      }
    `;

    const q = (s) => this.root.querySelector(s);
    this._els = {
      pillMode: q('#ugfx-pill-mode'),
      moodBtn: q('#ugfx-mood-btn'),
      diagBtn: q('#ugfx-diag-btn'),
      diag: q('#ugfx-diag'),
      fps: q('#ugfx-fps'),
      low1: q('#ugfx-low1'),
      modeChip: q('#ugfx-mode-chip'),
      drsChip: q('#ugfx-drs-chip'),
      dMode: q('#ugfx-d-mode'),
      dTier: q('#ugfx-d-tier'),
      dWebgl: q('#ugfx-d-webgl'),
      dMem: q('#ugfx-d-mem'),
      dRenderer: q('#ugfx-d-renderer'),
      dFt: q('#ugfx-d-ft'),
      dSrc: q('#ugfx-d-src'),
      dJit: q('#ugfx-d-jit'),
      dCpu: q('#ugfx-d-cpu'),
      dDraws: q('#ugfx-d-draws'),
      dTris: q('#ugfx-d-tris'),
      dRes: q('#ugfx-d-res'),
      dDrs: q('#ugfx-d-drs'),
      dEnt: q('#ugfx-d-ent'),
      dRig: q('#ugfx-d-rig'),
      dGate: q('#ugfx-d-gate'),
      dWarnNote: q('#ugfx-d-warn-note'),
      dAdapt: q('#ugfx-d-adapt'),
      dStorage: q('#ugfx-d-storage'),
      modalBackdrop: q('#ugfx-modal-backdrop'),
      modalSub: q('#ugfx-modal-sub'),
      drsToggle: q('#ugfx-drs-toggle'),
      mTier: q('#ugfx-m-tier'),
      mActive: q('#ugfx-m-active'),
      mHw: q('#ugfx-m-hw'),
      mBench: q('#ugfx-m-bench'),
      mStorage: q('#ugfx-m-storage'),
      warnBanner: q('#ugfx-warn-banner'),
      warnSim: q('#ugfx-warn-sim'),
      warnMsg: q('#ugfx-warn-msg'),
      warnWhy: q('#ugfx-warn-why'),
      warnLower: q('#ugfx-warn-lower'),
    };

    q('#ugfx-open-settings').addEventListener('click', () => this.setModalOpen(true));
    q('#ugfx-close-settings').addEventListener('click', () => this.setModalOpen(false));
    this._els.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this._els.modalBackdrop) this.setModalOpen(false);
    });

    this.root.querySelectorAll('[data-gfx-mode]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onSelectMode?.(btn.dataset.gfxMode));
    });
    this._els.drsToggle.addEventListener('click', () => this.cb.onToggleDRS?.());
    q('#ugfx-restore-rec').addEventListener('click', () => this.cb.onRestoreRecommended?.());
    q('#ugfx-rerun-bench').addEventListener('click', () => this.cb.onRerunBenchmark?.());

    this._els.moodBtn.addEventListener('click', () => this.cb.onToggleMood?.());
    const toggleDiag = () => this.setDiagnosticsExpanded(!this._diagExpanded, true);
    this._els.diagBtn.addEventListener('click', toggleDiag);
    q('#ugfx-diag-head').addEventListener('click', toggleDiag);

    q('#ugfx-warn-rec').addEventListener('click', () => this.cb.onRestoreRecommended?.());
    q('#ugfx-warn-lower').addEventListener('click', () => {
      if (this._warnSuggestedTier) this.cb.onSelectMode?.(this._warnSuggestedTier);
    });
    q('#ugfx-warn-keep').addEventListener('click', () => {
      this.showWarning(null);
      this.cb.onDismissWarning?.();
    });

    this.root.querySelectorAll('[data-loc]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onDistrictChange?.(btn.dataset.loc));
    });
  }

  _bindTouchControls() {
    if (!this.isTouchDevice) return;
    const joy = this.root.querySelector('#ugfx-joy');
    const knob = this.root.querySelector('#ugfx-joy-knob');
    const look = this.root.querySelector('#ugfx-look');
    if (!joy || !knob || !look) return;

    let joyId = null;
    let joyCx = 0; let joyCy = 0;
    const maxR = 36;

    const updateJoy = (cx, cy) => {
      let dx = cx - joyCx;
      let dy = cy - joyCy;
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

  setModalOpen(open) {
    this._modalOpen = Boolean(open);
    this._els.modalBackdrop.classList.toggle('open', this._modalOpen);
  }

  isModalOpen() {
    return this._modalOpen;
  }

  setDiagnosticsExpanded(expanded, notify = false) {
    this._diagExpanded = Boolean(expanded);
    this._els.diag.classList.toggle('collapsed', !this._diagExpanded);
    this._els.diagBtn.classList.toggle('active', this._diagExpanded);
    if (notify) this.cb.onDiagnosticsToggle?.(this._diagExpanded);
  }

  setActiveDistrict(locKey) {
    this.root.querySelectorAll('[data-loc]').forEach((b) => {
      b.classList.toggle('active', b.dataset.loc === locKey);
    });
  }

  setMoodLabel(mood) {
    this._els.moodBtn.textContent = mood === 'sunset' ? 'Sunset' : 'Day';
    this._els.moodBtn.classList.toggle('warn', mood === 'sunset');
  }

  showWarning(warning) {
    if (!warning) {
      this._els.warnBanner.classList.remove('visible');
      this._els.warnSim.classList.remove('visible');
      this._warnSuggestedTier = null;
      return;
    }
    this._warnSuggestedTier = warning.suggestedTier;
    this._els.warnSim.classList.toggle('visible', Boolean(warning.simulated));
    this._els.warnMsg.textContent =
      `Your manual ${warning.currentTier} setting has NOT been changed. ${warning.reason} Choose an option below:`;
    this._els.warnWhy.textContent =
      `Why: ${warning.diagnosticSummary || warning.reason}`;
    this._els.warnLower.textContent = `Switch to Lower Tier (${warning.suggestedTier})`;
    this._els.warnBanner.classList.add('visible');
  }

  _updateWarningDiagnostics(state) {
    const el = this._els.dWarnNote;
    const gateEl = this._els.dGate;
    const active = state.warning;
    const adapt = state.perf?.adaptation || {};
    const policy = state.warningPolicy?.tiers?.[state.activeTier] || null;
    const cdMs = adapt.warningCooldownRemainingMs || 0;
    const baseCdSec = Math.round((state.warningPolicy?.cooldownMs || 180000) / 1000);

    if (gateEl) {
      if (state.selectedMode === 'RECOMMENDED') {
        gateEl.textContent = 'Auto-adaptation enabled';
      } else if (!policy) {
        gateEl.textContent = 'Disabled on manual LOW';
      } else if (active) {
        gateEl.textContent = `Notice active (>=${policy.p50ThresholdMs}ms / ${(policy.holdDurationMs / 1000).toFixed(0)}s)`;
      } else if (adapt.warningSuppressedForTier === state.selectedMode) {
        gateEl.textContent = cdMs > 0
          ? `Suppressed (${state.selectedMode} kept · ${Math.min(baseCdSec, Math.ceil(cdMs / 1000))}s cd)`
          : `Suppressed (${state.selectedMode} kept)`;
      } else if (cdMs > 0) {
        gateEl.textContent = `Cooldown ${Math.min(baseCdSec, Math.ceil(cdMs / 1000))}s / ${baseCdSec}s`;
      } else {
        gateEl.textContent = `>=${policy.p50ThresholdMs}ms for ${(policy.holdDurationMs / 1000).toFixed(0)}s (cd ${baseCdSec}s)`;
      }
    }

    if (!el) return;
    if (active) {
      el.textContent = `Notice (${active.simulated ? 'Simulated QA' : 'Live'}): ${active.diagnosticSummary}`;
      el.classList.add('visible');
      el.classList.remove('kept');
    } else if (adapt.warningSuppressedForTier && state.selectedMode === adapt.warningSuppressedForTier) {
      const cdSec = Math.min(baseCdSec, Math.ceil(cdMs / 1000));
      const whyPart = adapt.lastWarningDetail ? ` · last: P50 ${adapt.lastWarningDetail.measuredP50Ms}ms` : '';
      el.textContent = `Kept ${adapt.warningSuppressedForTier}: warning suppressed${cdSec > 0 ? ` (cooldown ${cdSec}s)` : ''}${whyPart}`;
      el.classList.add('visible', 'kept');
    } else if (cdMs > 0 && state.selectedMode !== 'RECOMMENDED') {
      const cdSec = Math.min(baseCdSec, Math.ceil(cdMs / 1000));
      el.textContent = `Manual ${state.activeTier} locked · warning cooldown ${cdSec}s`;
      el.classList.add('visible', 'kept');
    } else {
      el.classList.remove('visible', 'kept');
      el.textContent = '';
    }
  }

  _setVal(el, text, muted = false) {
    el.textContent = text;
    el.classList.toggle('muted', Boolean(muted));
  }

  syncGraphicsState(state) {
    const mode = state.selectedMode;
    const tier = state.activeTier;
    const caps = state.capabilities;

    // Top pill & modal cards
    this._els.pillMode.textContent = mode === 'RECOMMENDED' ? `AUTO (${tier})` : mode;
    this.root.querySelectorAll('[data-gfx-mode]').forEach((card) => {
      const sel = card.dataset.gfxMode === mode;
      card.classList.toggle('selected', sel);
      card.setAttribute('aria-pressed', String(sel));
    });

    this._els.drsToggle.textContent = state.drsEnabled ? 'ON' : 'OFF';
    this._els.drsToggle.classList.toggle('primary', state.drsEnabled);

    const simTag = caps.simulated ? ' (Simulated)' : '';
    this._els.mTier.textContent = `${state.detectedTier}${simTag}`;
    this._els.mActive.textContent = mode === 'RECOMMENDED' ? `${tier} (Adaptive)` : `${tier} (Manual Locked)`;

    const cpuStr = caps.cpuCores !== null ? `${caps.cpuCores}c` : 'CPU N/A';
    const ramStr = caps.deviceMemoryGB !== null ? `${caps.deviceMemoryGB} GB` : 'RAM Unavailable';
    this._els.mHw.textContent = `${cpuStr} · ${ramStr}`;

    if (state.benchmark) {
      this._els.mBench.textContent = `${state.benchmark.medianMs}ms (~${state.benchmark.estimatedFps} FPS)`;
    } else {
      this._els.mBench.textContent = state.isBenchmarking ? 'Running…' : 'Not run yet';
    }

    const storageTxt = state.storageAvailable
      ? (state.restoredFromStorage ? 'Restored from local storage' : 'Saved locally')
      : 'Session only (storage unavailable)';
    this._els.mStorage.textContent = storageTxt;
    this._els.dStorage.textContent = state.storageAvailable ? 'Prefs: Saved' : 'Prefs: Session only';

    // Static hardware fields in Diagnostics Panel (distinguishing Unavailable vs 0!)
    this._els.modeChip.textContent = mode === 'RECOMMENDED' ? `AUTO · ${tier}` : `MANUAL · ${tier}`;
    this._els.drsChip.textContent = state.drsEnabled
      ? `DRS ${(state.perf.drsScale || 1).toFixed(2)}x`
      : 'DRS OFF';

    const simShort = caps.simulated ? ' (Sim)' : '';
    this._els.dMode.textContent = mode === 'RECOMMENDED' ? `AUTO · ${tier}` : `${mode} (Manual)`;
    this._els.dTier.textContent = `${state.detectedTier}${simShort}`;

    const webglF = fmtOrUnavailable(caps.webglVersion === 'Unavailable' ? null : caps.webglVersion);
    this._setVal(this._els.dWebgl, webglF.text, webglF.muted);

    const memF = fmtOrUnavailable(caps.deviceMemoryGB, ' GB');
    this._setVal(this._els.dMem, memF.text, memF.muted);

    const renStr = caps.gpuRenderer || caps.gpuVendor || null;
    const renF = fmtOrUnavailable(renStr);
    this._setVal(this._els.dRenderer, renF.text, renF.muted);

    this.showWarning(state.warning || null);
    if (state.perf?.samples > 0) {
      this._renderMetrics(state);
    } else {
      this._updateWarningDiagnostics(state);
    }
  }

  _renderMetrics(state) {
    const p = state.perf;
    const avgFps = p.avgFps || p.fps || 0;
    this._els.fps.textContent = `${avgFps} FPS`;
    this._els.fps.classList.toggle('mid', avgFps >= 28 && avgFps < 48);
    this._els.fps.classList.toggle('low', avgFps < 28);

    this._els.low1.textContent = `1%: ${p.low1PctFps || 0}`;
    this._els.drsChip.textContent = state.drsEnabled ? `DRS ${p.drsScale.toFixed(2)}x` : `LOCK ${p.drsScale.toFixed(2)}x`;

    const fmtMs = (v) => (v >= 100 ? v.toFixed(0) : v.toFixed(1));
    this._els.dFt.textContent = `${fmtMs(p.p50Ms)}/${fmtMs(p.p95Ms)}ms`;
    const srcLabel = p.simulatedMetrics ? 'Sim QA' : 'Live';
    this._els.dSrc.textContent = `${fmtMs(p.maxMs)}ms · ${srcLabel}`;
    this._els.dJit.textContent = `±${fmtMs(p.jitterMs)} ms`;
    this._els.dCpu.textContent = `${p.avgCpuMs.toFixed(1)} ms`;
    this._els.dDraws.textContent = `${p.drawCalls} (pk ${p.peakDrawCalls})`;
    this._els.dTris.textContent = p.triangles >= 1000 ? `${(p.triangles / 1000).toFixed(1)}k` : `${p.triangles}`;
    this._els.dRes.textContent = `${p.backingWidth}×${p.backingHeight}`;
    this._els.dDrs.textContent = state.drsEnabled ? `ON (${p.drsScale.toFixed(2)}x)` : 'OFF (Locked)';
    this._els.dEnt.textContent = `${p.activeVehicles}v / ${p.visibleNPCs}n`;
    this._els.dRig.textContent = `${p.riggedNPCs}r / ${p.proxyNPCs}p`;
    this._els.dAdapt.textContent = `Status: ${p.adaptation?.status || 'Monitoring'}`;
    this._updateWarningDiagnostics(state);
  }

  updateLiveMetrics(state, dt) {
    this._hudClock += dt;
    if (this._hudClock < 0.25) return;
    this._hudClock = 0;
    this._renderMetrics(state);
  }

  dispose() {
    this.root.remove();
    this._styleEl.remove();
  }
}
