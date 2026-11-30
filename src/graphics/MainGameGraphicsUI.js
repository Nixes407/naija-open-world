/**
 * MainGameGraphicsUI.js — In-Game Graphics Settings Modal & Performance Notice
 * ---------------------------------------------------------------------------
 * Responsive, touch-friendly Graphics Settings UI integrated cleanly into the
 * main Naija Open World game (/) across Android phones (portrait & landscape)
 * and desktop displays.
 *
 * Features:
 *  - Four clear modes: RECOMMENDED, LOW, MEDIUM, HIGH
 *  - Real-time readout of applied main-game rendering parameters
 *  - Dynamic Resolution Scaling (DRS) toggle, Restore Recommended, Re-run Check
 *  - Expandable Diagnostics section + optional compact HUD Diagnostics badge
 *  - Non-intrusive 3-action Performance Notice for sustained manual stress
 *    ("Use Recommended", "Switch to Lower Tier", "Keep Current")
 *  - Truthful live vs simulated QA telemetry attribution
 */

import { GRAPHICS_MODE_ORDER } from './GraphicsProfiles.js';
import { MAIN_GAME_MODE_META } from './MainGameGraphicsProfiles.js';

const STYLE_ID = 'naija-main-gfx-ui-styles';

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    #naija-graphics-modal {
      position: fixed;
      inset: 0;
      z-index: 15000;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 12px;
      background: rgba(5, 9, 18, 0.78);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      font-family: 'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
      color: #f1f5f9;
      box-sizing: border-box;
      touch-action: manipulation;
    }
    #naija-graphics-modal.open {
      display: flex;
    }
    .ngfx-dialog {
      width: 100%;
      max-width: 540px;
      max-height: 92vh;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      border-radius: 16px;
      background: linear-gradient(160deg, rgba(11, 18, 32, 0.97), rgba(15, 23, 42, 0.98));
      border: 1px solid rgba(56, 189, 248, 0.28);
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.05) inset;
      padding: 16px;
      box-sizing: border-box;
    }
    .ngfx-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 10px;
    }
    .ngfx-title-wrap {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .ngfx-title {
      font-size: 16px;
      font-weight: 900;
      letter-spacing: 0.03em;
      color: #f8fafc;
      display: flex;
      align-items: center;
      gap: 7px;
    }
    .ngfx-subtitle {
      font-size: 11px;
      color: #94a3b8;
      line-height: 1.35;
    }
    .ngfx-close {
      width: 32px;
      height: 32px;
      border-radius: 9px;
      border: 1px solid rgba(255, 255, 255, 0.18);
      background: rgba(255, 255, 255, 0.07);
      color: #e2e8f0;
      font-size: 16px;
      font-weight: 800;
      cursor: pointer;
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .ngfx-close:hover { background: rgba(255, 255, 255, 0.16); }

    .ngfx-status-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px 10px;
      padding: 8px 10px;
      margin-bottom: 11px;
      border-radius: 10px;
      background: rgba(16, 185, 129, 0.10);
      border: 1px solid rgba(52, 211, 153, 0.28);
      font-size: 11px;
    }
    .ngfx-status-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }
    .ngfx-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.04em;
      background: rgba(255, 255, 255, 0.09);
      color: #e2e8f0;
      border: 1px solid rgba(255, 255, 255, 0.14);
      white-space: nowrap;
    }
    .ngfx-pill.green { background: rgba(16, 185, 129, 0.22); color: #6ee7b7; border-color: rgba(52, 211, 153, 0.45); }
    .ngfx-pill.blue  { background: rgba(56, 189, 248, 0.18); color: #7dd3fc; border-color: rgba(56, 189, 248, 0.42); }
    .ngfx-pill.amber { background: rgba(245, 158, 11, 0.22); color: #fcd34d; border-color: rgba(251, 191, 36, 0.48); }

    .ngfx-modes-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
      margin-bottom: 11px;
    }
    .ngfx-mode-btn {
      text-align: left;
      padding: 10px 11px;
      border-radius: 11px;
      border: 1.5px solid rgba(255, 255, 255, 0.13);
      background: rgba(255, 255, 255, 0.04);
      color: #f1f5f9;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 4px;
      transition: border-color 0.15s ease, background 0.15s ease, transform 0.1s ease;
      font-family: inherit;
    }
    .ngfx-mode-btn:hover {
      background: rgba(255, 255, 255, 0.08);
      border-color: rgba(255, 255, 255, 0.28);
    }
    .ngfx-mode-btn:active { transform: scale(0.985); }
    .ngfx-mode-btn.active {
      background: linear-gradient(145deg, rgba(0, 135, 81, 0.28), rgba(14, 165, 233, 0.14));
      border-color: #34d399;
      box-shadow: 0 0 0 1px rgba(52, 211, 153, 0.35), 0 8px 20px rgba(0, 0, 0, 0.32);
    }
    .ngfx-mode-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .ngfx-mode-name {
      font-size: 12.5px;
      font-weight: 900;
      letter-spacing: 0.04em;
      color: #ffffff;
    }
    .ngfx-mode-tag {
      font-size: 9px;
      font-weight: 800;
      padding: 1px 6px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.10);
      color: #cbd5e1;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .ngfx-mode-btn.active .ngfx-mode-tag {
      background: #10b981;
      color: #022c22;
    }
    .ngfx-mode-desc {
      font-size: 10.5px;
      color: #94a3b8;
      line-height: 1.32;
    }

    .ngfx-effects-box {
      padding: 9px 11px;
      border-radius: 10px;
      background: rgba(2, 6, 23, 0.55);
      border: 1px solid rgba(255, 255, 255, 0.09);
      margin-bottom: 11px;
    }
    .ngfx-section-label {
      font-size: 9.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #64748b;
      margin-bottom: 6px;
    }
    .ngfx-kv-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 5px 10px;
      font-size: 11px;
    }
    .ngfx-kv {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 6px;
      min-width: 0;
    }
    .ngfx-kv span:first-child { color: #94a3b8; white-space: nowrap; }
    .ngfx-kv strong {
      color: #e2e8f0;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      text-align: right;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .ngfx-controls-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 9px 10px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.09);
      margin-bottom: 10px;
    }
    .ngfx-toggle {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-size: 11.5px;
      font-weight: 700;
      color: #e2e8f0;
      cursor: pointer;
      user-select: none;
    }
    .ngfx-toggle input {
      width: 15px;
      height: 15px;
      accent-color: #10b981;
      cursor: pointer;
    }

    .ngfx-actions-row {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
      margin-bottom: 10px;
    }
    .ngfx-action-btn {
      flex: 1 1 130px;
      padding: 8px 10px;
      border-radius: 9px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: rgba(255, 255, 255, 0.07);
      color: #f1f5f9;
      font-size: 11px;
      font-weight: 800;
      cursor: pointer;
      font-family: inherit;
    }
    .ngfx-action-btn:hover { background: rgba(255, 255, 255, 0.14); }
    .ngfx-action-btn.primary {
      background: linear-gradient(135deg, #008751, #10b981);
      border-color: rgba(110, 231, 183, 0.5);
      color: #022c22;
    }

    .ngfx-diag-toggle {
      width: 100%;
      padding: 8px 10px;
      border-radius: 9px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(2, 6, 23, 0.55);
      color: #cbd5e1;
      font-size: 11px;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: space-between;
      cursor: pointer;
      font-family: inherit;
    }
    .ngfx-diag-body {
      margin-top: 8px;
      padding: 9px 10px;
      border-radius: 10px;
      background: rgba(2, 6, 23, 0.72);
      border: 1px solid rgba(56, 189, 248, 0.18);
      display: none;
      flex-direction: column;
      gap: 7px;
      font-size: 10.5px;
    }
    .ngfx-diag-body.expanded { display: flex; }
    .ngfx-why-box {
      padding: 7px 8px;
      border-radius: 8px;
      background: rgba(245, 158, 11, 0.10);
      border: 1px solid rgba(251, 191, 36, 0.25);
      color: #fde68a;
      font-size: 10px;
      line-height: 1.4;
      display: none;
    }
    .ngfx-why-box.visible { display: block; }

    /* Non-intrusive Performance Notice Banner */
    #naija-gfx-warning-banner {
      position: fixed;
      left: 50%;
      bottom: 48px;
      transform: translateX(-50%);
      z-index: 1700;
      width: min(460px, calc(100vw - 24px));
      padding: 11px 13px;
      border-radius: 12px;
      background: rgba(15, 23, 42, 0.94);
      border: 1.5px solid rgba(251, 191, 36, 0.55);
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.65);
      backdrop-filter: blur(8px);
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: #f8fafc;
      display: none;
      flex-direction: column;
      gap: 8px;
      pointer-events: auto;
      box-sizing: border-box;
    }
    #naija-gfx-warning-banner.visible { display: flex; }
    .ngfx-warn-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
      font-weight: 900;
      color: #fcd34d;
    }
    .ngfx-warn-msg {
      font-size: 11px;
      color: #e2e8f0;
      line-height: 1.4;
    }
    .ngfx-warn-btns {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .ngfx-warn-btns button {
      flex: 1 1 110px;
      padding: 6px 9px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.2);
      background: rgba(255, 255, 255, 0.08);
      color: #f8fafc;
      font-size: 10.5px;
      font-weight: 800;
      cursor: pointer;
      font-family: inherit;
    }
    .ngfx-warn-btns button.rec {
      background: #10b981;
      border-color: #34d399;
      color: #022c22;
    }
    .ngfx-warn-btns button.lower {
      background: rgba(245, 158, 11, 0.22);
      border-color: rgba(251, 191, 36, 0.55);
      color: #fde68a;
    }

    /* Optional Compact Live HUD Diagnostics Chip */
    #naija-gfx-hud-diag {
      position: fixed;
      top: 10px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 1650;
      display: none;
      align-items: center;
      gap: 8px;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(8, 13, 24, 0.80);
      border: 1px solid rgba(56, 189, 248, 0.34);
      backdrop-filter: blur(6px);
      font-family: 'Segoe UI', system-ui, monospace;
      font-size: 10px;
      font-weight: 800;
      color: #e2e8f0;
      pointer-events: none;
      white-space: nowrap;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45);
    }
    #naija-gfx-hud-diag.visible { display: flex; }

    @media (max-width: 440px) {
      .ngfx-dialog { padding: 12px; border-radius: 13px; }
      .ngfx-modes-grid { grid-template-columns: 1fr; gap: 7px; }
      .ngfx-kv-grid { grid-template-columns: 1fr; }
      #naija-gfx-warning-banner { bottom: 10px; padding: 9px 10px; }
    }
    @media (max-height: 460px) {
      #naija-graphics-modal { padding: 6px; }
      .ngfx-dialog { max-height: 96vh; padding: 10px 12px; }
      .ngfx-mode-btn { padding: 7px 9px; }
      #naija-gfx-warning-banner {
        top: 8px;
        bottom: auto;
        width: min(420px, calc(100vw - 24px));
        padding: 8px 10px;
      }
    }
  `;
  document.head.appendChild(style);
}

export default class MainGameGraphicsUI {
  constructor({
    onSelectMode,
    onToggleDRS,
    onRestoreRecommended,
    onRerunBenchmark,
    onDismissWarning,
    onToggleDiagnostics,
    initialDiagnosticsExpanded = false,
  } = {}) {
    this.handlers = {
      onSelectMode,
      onToggleDRS,
      onRestoreRecommended,
      onRerunBenchmark,
      onDismissWarning,
      onToggleDiagnostics,
    };
    this._open = false;
    this._diagExpanded = Boolean(initialDiagnosticsExpanded);
    this._hudDiagVisible = false;
    this._lastState = null;

    injectStyles();
    this._buildModal();
    this._buildWarningBanner();
    this._buildHudDiagChip();
  }

  _buildModal() {
    const backdrop = document.createElement('div');
    backdrop.id = 'naija-graphics-modal';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', 'Graphics Settings');

    const modeCardsHtml = GRAPHICS_MODE_ORDER.map((modeId) => {
      const m = MAIN_GAME_MODE_META[modeId];
      return `
        <button type="button" class="ngfx-mode-btn" data-gfx-mode="${modeId}" id="naija-gfx-btn-${modeId.toLowerCase()}">
          <div class="ngfx-mode-top">
            <span class="ngfx-mode-name">${m.label}</span>
            <span class="ngfx-mode-tag" data-mode-tag="${modeId}">${m.shortLabel}</span>
          </div>
          <div class="ngfx-mode-desc">${m.summary}</div>
        </button>
      `;
    }).join('');

    backdrop.innerHTML = `
      <div class="ngfx-dialog" id="naija-graphics-dialog">
        <div class="ngfx-header">
          <div class="ngfx-title-wrap">
            <div class="ngfx-title">⚙ Graphics Settings</div>
            <div class="ngfx-subtitle">Real-time rendering quality for Naija Open World (saved automatically)</div>
          </div>
          <button type="button" class="ngfx-close" id="naija-gfx-close" aria-label="Close Graphics Settings">✕</button>
        </div>

        <div class="ngfx-status-bar">
          <div class="ngfx-status-pills">
            <span class="ngfx-pill green" id="ngfx-pill-mode">MODE: RECOMMENDED</span>
            <span class="ngfx-pill blue" id="ngfx-pill-tier">ACTIVE: MEDIUM</span>
            <span class="ngfx-pill" id="ngfx-pill-detected">DETECTED: MEDIUM</span>
          </div>
          <span class="ngfx-pill" id="ngfx-pill-source">Live Device</span>
        </div>

        <div class="ngfx-modes-grid" role="radiogroup" aria-label="Graphics Quality Mode">
          ${modeCardsHtml}
        </div>

        <div class="ngfx-effects-box">
          <div class="ngfx-section-label">Active Main-Game Rendering Settings</div>
          <div class="ngfx-kv-grid">
            <div class="ngfx-kv"><span>Resolution</span><strong id="ngfx-eff-res">--</strong></div>
            <div class="ngfx-kv"><span>Shadows</span><strong id="ngfx-eff-shadows">--</strong></div>
            <div class="ngfx-kv"><span>Textures</span><strong id="ngfx-eff-tex">--</strong></div>
            <div class="ngfx-kv"><span>Reflections</span><strong id="ngfx-eff-ibl">--</strong></div>
            <div class="ngfx-kv"><span>View &amp; Fog</span><strong id="ngfx-eff-fog">--</strong></div>
            <div class="ngfx-kv"><span>Traffic &amp; NPCs</span><strong id="ngfx-eff-crowd">--</strong></div>
          </div>
        </div>

        <div class="ngfx-controls-row">
          <label class="ngfx-toggle">
            <input type="checkbox" id="ngfx-toggle-drs" checked />
            <span>Dynamic Resolution (DRS)</span>
          </label>
          <label class="ngfx-toggle">
            <input type="checkbox" id="ngfx-toggle-hud" />
            <span>Compact HUD Diagnostics</span>
          </label>
        </div>

        <div class="ngfx-actions-row">
          <button type="button" class="ngfx-action-btn primary" id="ngfx-btn-restore">Restore Recommended</button>
          <button type="button" class="ngfx-action-btn" id="ngfx-btn-bench">Re-run Scene Check</button>
        </div>

        <button type="button" class="ngfx-diag-toggle" id="ngfx-diag-toggle" aria-expanded="${this._diagExpanded}">
          <span>Performance &amp; Device Diagnostics</span>
          <span id="ngfx-diag-caret">${this._diagExpanded ? '▴' : '▾'}</span>
        </button>

        <div class="ngfx-diag-body ${this._diagExpanded ? 'expanded' : ''}" id="ngfx-diag-body">
          <div class="ngfx-kv-grid">
            <div class="ngfx-kv"><span>FPS / Avg Frame</span><strong id="ngfx-diag-fps">--</strong></div>
            <div class="ngfx-kv"><span>P95 Frame Time</span><strong id="ngfx-diag-p95">--</strong></div>
            <div class="ngfx-kv"><span>Draw Calls / Tris</span><strong id="ngfx-diag-draws">--</strong></div>
            <div class="ngfx-kv"><span>DRS Scale / Steps</span><strong id="ngfx-diag-drs">--</strong></div>
            <div class="ngfx-kv"><span>Device Profile</span><strong id="ngfx-diag-dev">--</strong></div>
            <div class="ngfx-kv"><span>Preferences</span><strong id="ngfx-diag-store">--</strong></div>
          </div>
          <div class="ngfx-kv"><span>GPU Renderer</span><strong id="ngfx-diag-gpu" style="max-width:70%">--</strong></div>
          <div class="ngfx-kv"><span>Warning Status</span><strong id="ngfx-diag-warn-status">Normal</strong></div>
          <div class="ngfx-why-box" id="ngfx-diag-why"></div>
        </div>
      </div>
    `;

    // Prevent clicks/touches inside modal from leaking into game canvas or mobile touch look zone
    backdrop.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target === backdrop) this.close();
    });
    backdrop.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    backdrop.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true });

    const dialog = backdrop.querySelector('#naija-graphics-dialog');
    dialog.addEventListener('click', (e) => e.stopPropagation());

    backdrop.querySelector('#naija-gfx-close').addEventListener('click', () => this.close());

    backdrop.querySelectorAll('[data-gfx-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.handlers.onSelectMode?.(btn.dataset.gfxMode);
      });
    });

    const drsInput = backdrop.querySelector('#ngfx-toggle-drs');
    drsInput.addEventListener('change', () => {
      this.handlers.onToggleDRS?.(drsInput.checked);
    });

    const hudInput = backdrop.querySelector('#ngfx-toggle-hud');
    hudInput.addEventListener('change', () => {
      this._hudDiagVisible = hudInput.checked;
      this._hudDiagEl.classList.toggle('visible', this._hudDiagVisible);
    });

    backdrop.querySelector('#ngfx-btn-restore').addEventListener('click', () => {
      this.handlers.onRestoreRecommended?.();
    });

    backdrop.querySelector('#ngfx-btn-bench').addEventListener('click', () => {
      this.handlers.onRerunBenchmark?.();
    });

    backdrop.querySelector('#ngfx-diag-toggle').addEventListener('click', () => {
      this._diagExpanded = !this._diagExpanded;
      this._syncDiagExpanded();
      this.handlers.onToggleDiagnostics?.(this._diagExpanded);
    });

    document.body.appendChild(backdrop);
    this._modal = backdrop;
    this._els = {
      pillMode: backdrop.querySelector('#ngfx-pill-mode'),
      pillTier: backdrop.querySelector('#ngfx-pill-tier'),
      pillDetected: backdrop.querySelector('#ngfx-pill-detected'),
      pillSource: backdrop.querySelector('#ngfx-pill-source'),
      effRes: backdrop.querySelector('#ngfx-eff-res'),
      effShadows: backdrop.querySelector('#ngfx-eff-shadows'),
      effTex: backdrop.querySelector('#ngfx-eff-tex'),
      effIbl: backdrop.querySelector('#ngfx-eff-ibl'),
      effFog: backdrop.querySelector('#ngfx-eff-fog'),
      effCrowd: backdrop.querySelector('#ngfx-eff-crowd'),
      toggleDrs: drsInput,
      toggleHud: hudInput,
      diagToggle: backdrop.querySelector('#ngfx-diag-toggle'),
      diagCaret: backdrop.querySelector('#ngfx-diag-caret'),
      diagBody: backdrop.querySelector('#ngfx-diag-body'),
      diagFps: backdrop.querySelector('#ngfx-diag-fps'),
      diagP95: backdrop.querySelector('#ngfx-diag-p95'),
      diagDraws: backdrop.querySelector('#ngfx-diag-draws'),
      diagDrs: backdrop.querySelector('#ngfx-diag-drs'),
      diagDev: backdrop.querySelector('#ngfx-diag-dev'),
      diagStore: backdrop.querySelector('#ngfx-diag-store'),
      diagGpu: backdrop.querySelector('#ngfx-diag-gpu'),
      diagWarnStatus: backdrop.querySelector('#ngfx-diag-warn-status'),
      diagWhy: backdrop.querySelector('#ngfx-diag-why'),
      modeBtns: Array.from(backdrop.querySelectorAll('[data-gfx-mode]')),
    };
  }

  _buildWarningBanner() {
    const el = document.createElement('div');
    el.id = 'naija-gfx-warning-banner';
    el.setAttribute('role', 'status');
    el.innerHTML = `
      <div class="ngfx-warn-head">
        <span id="naija-gfx-warn-title">Performance Notice</span>
        <span class="ngfx-pill amber" id="naija-gfx-warn-source">Live Device</span>
      </div>
      <div class="ngfx-warn-msg" id="naija-gfx-warn-msg"></div>
      <div class="ngfx-warn-btns">
        <button type="button" class="rec" id="naija-gfx-warn-rec">Use Recommended</button>
        <button type="button" class="lower" id="naija-gfx-warn-lower">Switch to MEDIUM</button>
        <button type="button" id="naija-gfx-warn-keep">Keep Current</button>
      </div>
    `;

    el.addEventListener('click', (e) => e.stopPropagation());
    el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

    el.querySelector('#naija-gfx-warn-rec').addEventListener('click', () => {
      this.handlers.onRestoreRecommended?.();
    });
    el.querySelector('#naija-gfx-warn-lower').addEventListener('click', () => {
      const suggested = this._lastState?.warning?.suggestedTier || 'MEDIUM';
      this.handlers.onSelectMode?.(suggested);
    });
    el.querySelector('#naija-gfx-warn-keep').addEventListener('click', () => {
      this.handlers.onDismissWarning?.();
    });

    document.body.appendChild(el);
    this._warnEl = el;
    this._warnTitle = el.querySelector('#naija-gfx-warn-title');
    this._warnSource = el.querySelector('#naija-gfx-warn-source');
    this._warnMsg = el.querySelector('#naija-gfx-warn-msg');
    this._warnLowerBtn = el.querySelector('#naija-gfx-warn-lower');
  }

  _buildHudDiagChip() {
    const chip = document.createElement('div');
    chip.id = 'naija-gfx-hud-diag';
    chip.textContent = 'GFX: AUTO · MED';
    document.body.appendChild(chip);
    this._hudDiagEl = chip;
  }

  _syncDiagExpanded() {
    this._els.diagBody.classList.toggle('expanded', this._diagExpanded);
    this._els.diagCaret.textContent = this._diagExpanded ? '▴' : '▾';
    this._els.diagToggle.setAttribute('aria-expanded', String(this._diagExpanded));
  }

  isOpen() {
    return this._open;
  }

  open() {
    this._open = true;
    this._modal.classList.add('open');
    if (document.pointerLockElement) document.exitPointerLock?.();
    if (this._lastState) this.syncState(this._lastState);
  }

  close() {
    this._open = false;
    this._modal.classList.remove('open');
  }

  toggle() {
    if (this._open) this.close();
    else this.open();
  }

  syncState(state) {
    if (!state) return;
    this._lastState = state;
    const p = state.activeProfile || {};
    const perf = state.perf || {};
    const isSimulated = perf.measurementSource === 'simulated-qa-load';

    // Top status pills
    this._els.pillMode.textContent = `MODE: ${state.selectedMode}`;
    this._els.pillTier.textContent = `ACTIVE: ${state.activeTier}`;
    this._els.pillDetected.textContent = `DETECTED: ${state.detectedTier}`;
    this._els.pillSource.textContent = isSimulated ? 'Simulated QA Load' : 'Live Device';
    this._els.pillSource.className = `ngfx-pill ${isSimulated ? 'amber' : 'blue'}`;

    // Mode card active state
    for (const btn of this._els.modeBtns) {
      const modeId = btn.dataset.gfxMode;
      const isSelected = modeId === state.selectedMode;
      btn.classList.toggle('active', isSelected);
      btn.setAttribute('aria-checked', String(isSelected));
      const tag = btn.querySelector(`[data-mode-tag="${modeId}"]`);
      if (tag) {
        if (modeId === 'RECOMMENDED') {
          tag.textContent = isSelected ? `AUTO · ${state.activeTier}` : 'AUTO';
        } else {
          tag.textContent = isSelected ? 'ACTIVE' : MAIN_GAME_MODE_META[modeId].shortLabel;
        }
      }
    }

    // Real applied main-game rendering parameters
    const bw = state.backingWidth || 0;
    const bh = state.backingHeight || 0;
    const scaleStr = `${Number(state.drsScale || 1).toFixed(2)}×`;
    this._els.effRes.textContent = bw > 0 ? `${bw}×${bh} (${scaleStr})` : scaleStr;
    this._els.effShadows.textContent = p.shadowsEnabled
      ? `${p.shadowMapSize}px · ±${p.shadowExtent}m (${p.shadowUpdateEveryN > 1 ? '30Hz' : '60Hz'})`
      : 'OFF (Fast)';
    this._els.effTex.textContent = `${p.anisotropy || 1}× Aniso`;
    this._els.effIbl.textContent = p.useEnvIBL
      ? `IBL + Waves (${Math.round(1 / (p.billboardVideoIntervalSec || 0.125))}fps)`
      : 'Fast Lit · Flat Water';
    this._els.effFog.textContent = `Fog ${p.fogNear}–${p.fogFar}m`;
    this._els.effCrowd.textContent = `Cars ${p.vehicleCullDistance}m · ${p.maxVisibleNPCs} NPCs`;

    // Toggles
    this._els.toggleDrs.checked = Boolean(state.drsEnabled);

    // Diagnostics readout (always updated immediately on state sync!)
    this._renderDiagnostics(state, isSimulated);

    // Warning banner
    this._renderWarning(state, isSimulated);

    // Compact HUD diagnostics chip
    if (this._hudDiagVisible) {
      const fpsStr = perf.samples > 0 ? `${perf.avgFps} FPS` : '-- FPS';
      const srcTag = isSimulated ? ' [SIM QA]' : '';
      this._hudDiagEl.textContent =
        `GFX ${state.selectedMode === 'RECOMMENDED' ? `AUTO·${state.activeTier}` : state.activeTier} | ${fpsStr} | ${bw}×${bh} (${scaleStr}) | Shd ${p.shadowsEnabled ? p.shadowMapSize : 'OFF'}${srcTag}`;
    }
  }

  _renderDiagnostics(state, isSimulated) {
    const perf = state.perf || {};
    const caps = state.capabilities || {};

    if (perf.samples > 0) {
      const fMs = Number(isSimulated ? (perf.p50Ms || perf.frameMs || 0) : (perf.frameMs || perf.p50Ms || 0)).toFixed(1);
      const p95 = Number(perf.p95Ms || 0).toFixed(1);
      this._els.diagFps.textContent = `${Math.round(perf.avgFps || perf.fps || 0)} FPS · ${fMs}ms`;
      this._els.diagP95.textContent = `${p95}ms`;
    } else {
      this._els.diagFps.textContent = 'Measuring…';
      this._els.diagP95.textContent = '--';
    }
    this._els.diagDraws.textContent = `${perf.drawCalls || 0} calls · ${Math.round((perf.triangles || 0) / 1000)}k tris`;
    this._els.diagDrs.textContent = `${Number(state.drsScale || 1).toFixed(2)}× (${state.drsStepCount || 0} steps)`;
    const formLabel = caps.formFactor
      ? caps.formFactor.charAt(0).toUpperCase() + caps.formFactor.slice(1)
      : (caps.isMobileLike ? 'Mobile' : 'Desktop');
    const coreMem = [
      caps.cpuCores ? `${caps.cpuCores}c` : null,
      caps.deviceMemoryGB ? `${caps.deviceMemoryGB}GB` : null,
    ].filter(Boolean).join('/');
    this._els.diagDev.textContent = coreMem ? `${formLabel} · ${coreMem}` : formLabel;
    this._els.diagStore.textContent = state.storageAvailable
      ? (state.restoredFromStorage ? 'Restored' : 'Saved')
      : 'Session Only';
    this._els.diagGpu.textContent = caps.gpuRenderer || caps.webglVersion || 'WebGL';

    const adapt = perf.adaptation || {};
    const dismissed = adapt.warningSuppressedForTier || null;
    const cooldownSec = Math.ceil((adapt.warningCooldownRemainingMs || 0) / 1000);
    if (state.warning) {
      this._els.diagWarnStatus.textContent = isSimulated ? 'Triggered (Simulated QA)' : 'Active (Severe Strain)';
    } else if (dismissed && dismissed === state.activeTier && state.selectedMode !== 'RECOMMENDED') {
      this._els.diagWarnStatus.textContent = `Kept ${dismissed} (Suppressed)`;
    } else if (cooldownSec > 0) {
      this._els.diagWarnStatus.textContent = `Cooldown (${cooldownSec}s)`;
    } else {
      this._els.diagWarnStatus.textContent = state.selectedMode === 'RECOMMENDED'
        ? 'Auto-Adapting'
        : `Locked ${state.activeTier}`;
    }

    const whyText = state.warning?.reason
      || (dismissed && dismissed === state.activeTier && state.selectedMode !== 'RECOMMENDED'
        ? `Manual ${dismissed} kept by player. Performance notices remain suppressed until you change graphics mode or restore RECOMMENDED.`
        : '');
    if (whyText) {
      this._els.diagWhy.textContent = `Why: ${whyText}`;
      this._els.diagWhy.classList.add('visible');
    } else {
      this._els.diagWhy.classList.remove('visible');
    }
  }

  _renderWarning(state, isSimulated) {
    const warn = state.warning;
    if (!warn) {
      this._warnEl.classList.remove('visible');
      return;
    }

    this._warnTitle.textContent = `Performance Notice (${state.activeTier} Mode)`;
    this._warnSource.textContent = isSimulated ? 'Simulated QA Load' : 'Live Device';
    this._warnMsg.textContent = warn.message || 'Sustained heavy load detected for your current manual graphics setting.';
    const lowerTier = warn.suggestedTier || (state.activeTier === 'HIGH' ? 'MEDIUM' : 'LOW');
    this._warnLowerBtn.textContent = `Switch to ${lowerTier}`;
    this._warnEl.classList.add('visible');
  }

  destroy() {
    this._modal?.remove();
    this._warnEl?.remove();
    this._hudDiagEl?.remove();
  }
}
