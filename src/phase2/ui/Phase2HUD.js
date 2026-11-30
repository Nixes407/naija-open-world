/**
 * Phase2HUD.js (Phase 2E — Responsive Android Touch UI, District Views, Presets & Model Inspector)
 * ---------------------------------------------------------------------------
 * Mobile-first overlay designed cleanly for Android portrait & landscape screens
 * plus desktop inspection:
 *  - Day / Sunset lighting toggle (Phase 1 Poly Haven 1K HDRIs)
 *  - Android LOW / MEDIUM / HIGH Graphics Preset switcher
 *  - 6 Lagos Mainland district camera views + Free-Roam Walk/Touch Joystick
 *  - Individual Model Inspector (Vehicles, Buildings, Rigged NPCs, Poly Haven Props)
 *  - Real-time Performance Monitor HUD (FPS, Draw Calls, Triangles, Memory, LODs)
 *  - Visible Poly Haven CC0 attribution credit
 */

export const DISTRICT_VIEWS = [
  { id: 'ojuelegba',   label: 'Ojuelegba Bridge',  pos: [-15.2, 4.5, 14.8],   target: [6.0, 2.6, -2.0] },
  { id: 'mushin',      label: 'Mushin Market',     pos: [9.0, 3.6, 8.2],      target: [28.0, 1.8, 15.6] },
  { id: 'yaba',        label: 'Yaba Residential',  pos: [-23.5, 4.1, 6.2],    target: [-40.5, 3.2, 21.5] },
  { id: 'commercial',  label: 'Commercial Street', pos: [34.0, 4.4, -3.5],    target: [14.0, 3.0, -16.0] },
  { id: 'backstreet',  label: 'Urban Backstreet',  pos: [-29.0, 3.8, -42.5],  target: [-6.0, 2.2, -39.0] },
  { id: 'aerial',      label: 'Aerial District',   pos: [-46.0, 34.0, 46.0],  target: [4.0, 2.0, -4.0] },
];

export const INSPECTOR_CATALOG = [
  { id: 'veh:danfo',         cat: 'Vehicles',  label: 'Hero Danfo Minibus' },
  { id: 'veh:keke',          cat: 'Vehicles',  label: 'Keke Napep (3-Wheeler)' },
  { id: 'veh:okada',         cat: 'Vehicles',  label: 'Okada Motorcycle + Rider' },
  { id: 'veh:brt',           cat: 'Vehicles',  label: 'Lagos BRT Mass-Transit Bus' },
  { id: 'veh:sedan',         cat: 'Vehicles',  label: 'Private Lagos Sedan' },
  { id: 'veh:suv',           cat: 'Vehicles',  label: 'Urban Lagos SUV' },
  { id: 'veh:truck',         cat: 'Vehicles',  label: 'Delivery Box Truck' },
  { id: 'veh:police',        cat: 'Vehicles',  label: 'Security Patrol Pickup' },
  { id: 'bld:yabaHeritage',  cat: 'Buildings', label: 'Yaba Heritage House' },
  { id: 'bld:mainlandShopPlaza', cat: 'Buildings', label: 'Mainland Shop Plaza' },
  { id: 'bld:surulereApartment', cat: 'Buildings', label: 'Surulere Apartment Block' },
  { id: 'bld:ikejaPlaza',    cat: 'Buildings', label: 'Ikeja Commercial Plaza' },
  { id: 'bld:mushinShopRow', cat: 'Buildings', label: 'Mushin Market Shop Row' },
  { id: 'bld:compoundBungalow', cat: 'Buildings', label: 'Gated Residential Compound' },
  { id: 'npc:trader',        cat: 'NPCs',      label: 'Market Trader (Ankara + Gele)' },
  { id: 'npc:conductor',     cat: 'NPCs',      label: 'Danfo Bus Conductor' },
  { id: 'npc:hawker',        cat: 'NPCs',      label: 'Street Hawker (Head Tray)' },
  { id: 'npc:police',        cat: 'NPCs',      label: 'Patrol Police Officer' },
  { id: 'npc:guard',         cat: 'NPCs',      label: 'Compound Security Guard' },
];

export default class Phase2HUD {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.joystick = { x: 0, y: 0, active: false };
    this._statsOpen = true;
    this._inspectorOpen = false;
    this._activePreset = 'medium';
    this._activeLighting = 'day';
    this._activeView = 'ojuelegba';
    this._activeInspectItem = null;

    this._injectStyles();
    this._buildDOM();
  }

  _injectStyles() {
    const style = document.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
      html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #14181e; font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #f8fafc; user-select: none; touch-action: none; }
      #phase2-canvas-wrap { position: fixed; inset: 0; width: 100%; height: 100%; }
      #p2-topbar { position: fixed; top: 8px; left: 8px; right: 8px; z-index: 20; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; pointer-events: none; }
      .p2-pill-group { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; background: rgba(15, 23, 42, 0.78); backdrop-filter: blur(8px); border: 1px solid rgba(148, 163, 184, 0.28); border-radius: 10px; padding: 5px 8px; pointer-events: auto; }
      .p2-title { font-weight: 800; font-size: 12px; letter-spacing: 0.02em; color: #facc15; margin-right: 4px; }
      .p2-badge { font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 999px; background: rgba(34, 197, 94, 0.22); color: #86efac; border: 1px solid rgba(34, 197, 94, 0.4); }
      .p2-btn { appearance: none; border: 1px solid rgba(148, 163, 184, 0.3); background: rgba(30, 41, 59, 0.85); color: #e2e8f0; font-size: 11px; font-weight: 700; padding: 5px 8px; border-radius: 7px; cursor: pointer; transition: background 0.15s, border-color 0.15s; white-space: nowrap; }
      .p2-btn:hover { background: rgba(51, 65, 85, 0.95); }
      .p2-btn.active { background: #eab308; color: #0f172a; border-color: #fde047; }
      .p2-btn.danger { background: rgba(185, 28, 28, 0.85); border-color: rgba(248, 113, 113, 0.5); color: #fff; }
      .p2-link { text-decoration: none; font-size: 10px; font-weight: 700; color: #93c5fd; padding: 4px 6px; border-radius: 6px; border: 1px solid rgba(147, 197, 253, 0.3); }

      #p2-stats { position: fixed; top: 56px; right: 8px; z-index: 18; width: 215px; background: rgba(15, 23, 42, 0.82); backdrop-filter: blur(8px); border: 1px solid rgba(148, 163, 184, 0.28); border-radius: 10px; padding: 8px 10px; font-size: 11px; line-height: 1.48; pointer-events: auto; }
      #p2-stats.hidden { display: none; }
      .p2-stat-row { display: flex; justify-content: space-between; gap: 6px; border-bottom: 1px solid rgba(148, 163, 184, 0.12); padding: 1.5px 0; }
      .p2-stat-row:last-child { border-bottom: none; }
      .p2-stat-k { color: #94a3b8; }
      .p2-stat-v { font-weight: 700; font-variant-numeric: tabular-nums; color: #f8fafc; }

      #p2-views { position: fixed; bottom: 30px; left: 50%; transform: translateX(-50%); z-index: 18; max-width: calc(100vw - 16px); display: flex; gap: 4px; overflow-x: auto; background: rgba(15, 23, 42, 0.80); backdrop-filter: blur(8px); border: 1px solid rgba(148, 163, 184, 0.28); border-radius: 10px; padding: 5px 7px; scrollbar-width: none; }
      #p2-views::-webkit-scrollbar { display: none; }

      #p2-inspector { position: fixed; top: 56px; left: 8px; bottom: 76px; z-index: 19; width: 245px; max-width: 72vw; display: flex; flex-direction: column; background: rgba(15, 23, 42, 0.90); backdrop-filter: blur(10px); border: 1px solid rgba(250, 204, 21, 0.42); border-radius: 12px; padding: 10px; overflow: hidden; }
      #p2-inspector.hidden { display: none; }
      .p2-insp-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
      .p2-insp-list { overflow-y: auto; flex: 1; display: flex; flex-direction: column; gap: 4px; padding-right: 2px; }
      .p2-insp-cat { font-size: 10px; font-weight: 800; text-transform: uppercase; color: #facc15; margin-top: 6px; letter-spacing: 0.06em; }
      .p2-insp-item { text-align: left; width: 100%; }
      .p2-insp-meta { margin-top: 8px; padding-top: 6px; border-top: 1px solid rgba(148, 163, 184, 0.25); font-size: 10px; color: #cbd5e1; line-height: 1.4; }

      #p2-joystick-zone { position: fixed; bottom: 82px; left: 16px; z-index: 17; width: 92px; height: 92px; border-radius: 50%; background: rgba(15, 23, 42, 0.45); border: 2px solid rgba(250, 204, 21, 0.45); display: flex; align-items: center; justify-content: center; touch-action: none; }
      #p2-joystick-knob { width: 38px; height: 38px; border-radius: 50%; background: rgba(250, 204, 21, 0.85); box-shadow: 0 2px 10px rgba(0,0,0,0.4); transform: translate(0px, 0px); pointer-events: none; }

      #p2-credit { position: fixed; bottom: 6px; left: 50%; transform: translateX(-50%); z-index: 16; font-size: 10px; color: rgba(226, 232, 240, 0.85); background: rgba(15, 23, 42, 0.65); padding: 2px 10px; border-radius: 999px; white-space: nowrap; max-width: 96vw; overflow: hidden; text-overflow: ellipsis; pointer-events: none; }

      #p2-loading { position: fixed; inset: 0; z-index: 50; display: flex; flex-direction: column; align-items: center; justify-content: center; background: #0f172a; color: #f8fafc; gap: 10px; transition: opacity 0.3s; }
      #p2-loading.done { opacity: 0; pointer-events: none; }
      .p2-spinner { width: 34px; height: 34px; border: 3px solid rgba(250, 204, 21, 0.25); border-top-color: #facc15; border-radius: 50%; animation: p2spin 0.8s linear infinite; }
      @keyframes p2spin { to { transform: rotate(360deg); } }

      @media (max-width: 640px) {
        #p2-stats { width: 176px; font-size: 10px; top: 144px; }
        #p2-inspector { top: 144px; width: 220px; }
        .p2-btn { font-size: 10px; padding: 5px 7px; }
      }
    `;
    document.head.appendChild(style);
  }

  _buildDOM() {
    // Loading overlay
    this.loadingEl = document.createElement('div');
    this.loadingEl.id = 'p2-loading';
    this.loadingEl.innerHTML = `
      <div class="p2-spinner"></div>
      <div style="font-weight:800;font-size:15px;color:#facc15;">Loading Lagos Mainland Phase 2 Lab…</div>
      <div id="p2-load-stage" style="font-size:12px;color:#94a3b8;">Initializing Android WebGL2 PBR Renderer &amp; Poly Haven HDRIs</div>
    `;
    document.body.appendChild(this.loadingEl);

    // Top Bar
    const top = document.createElement('div');
    top.id = 'p2-topbar';
    top.innerHTML = `
      <div class="p2-pill-group">
        <span class="p2-title">LAGOS MAINLAND · PHASE 2 LAB</span>
        <span id="p2-backend-badge" class="p2-badge">WebGL2 PBR</span>
        <a class="p2-link" href="/" title="Live game untouched">Live /</a>
        <a class="p2-link" href="/phase1-test.html" title="Phase 1 Asset Lab">Phase 1</a>
      </div>
      <div class="p2-pill-group">
        <button class="p2-btn active" data-light="day">Day</button>
        <button class="p2-btn" data-light="sunset">Sunset</button>
        <span style="width:1px;height:16px;background:rgba(148,163,184,0.3);margin:0 2px;"></span>
        <button class="p2-btn" data-preset="low">LOW</button>
        <button class="p2-btn active" data-preset="medium">MED</button>
        <button class="p2-btn" data-preset="high">HIGH</button>
        <span style="width:1px;height:16px;background:rgba(148,163,184,0.3);margin:0 2px;"></span>
        <button id="p2-btn-inspector" class="p2-btn">Model Inspector</button>
        <button id="p2-btn-stats" class="p2-btn active">Stats</button>
      </div>
    `;
    document.body.appendChild(top);

    // Performance Monitor HUD
    this.statsEl = document.createElement('div');
    this.statsEl.id = 'p2-stats';
    this.statsEl.innerHTML = `<div style="font-weight:800;color:#facc15;margin-bottom:4px;">Android Performance Telemetry</div><div id="p2-stats-body">Measuring…</div>`;
    document.body.appendChild(this.statsEl);

    // District Camera Views Strip
    const viewsBar = document.createElement('div');
    viewsBar.id = 'p2-views';
    DISTRICT_VIEWS.forEach((v) => {
      const btn = document.createElement('button');
      btn.className = `p2-btn${v.id === this._activeView ? ' active' : ''}`;
      btn.dataset.view = v.id;
      btn.textContent = v.label;
      btn.addEventListener('click', () => {
        this._setInspectorOpen(false);
        this.setActiveViewButton(v.id);
        this.cb.onSelectView?.(v);
      });
      viewsBar.appendChild(btn);
    });
    document.body.appendChild(viewsBar);

    // Individual Model Inspector Panel
    this.inspectorEl = document.createElement('div');
    this.inspectorEl.id = 'p2-inspector';
    this.inspectorEl.className = 'hidden';
    const head = document.createElement('div');
    head.className = 'p2-insp-head';
    head.innerHTML = `
      <span style="font-weight:800;font-size:12px;color:#facc15;">3D Model Inspector</span>
      <button id="p2-insp-exit" class="p2-btn danger">Exit to City</button>
    `;
    this.inspectorEl.appendChild(head);

    const list = document.createElement('div');
    list.className = 'p2-insp-list';
    let lastCat = '';
    for (const item of INSPECTOR_CATALOG) {
      if (item.cat !== lastCat) {
        const cEl = document.createElement('div');
        cEl.className = 'p2-insp-cat';
        cEl.textContent = item.cat;
        list.appendChild(cEl);
        lastCat = item.cat;
      }
      const b = document.createElement('button');
      b.className = 'p2-btn p2-insp-item';
      b.dataset.inspect = item.id;
      b.textContent = item.label;
      b.addEventListener('click', () => {
        this._highlightInspectBtn(item.id);
        this.cb.onInspectModel?.(item);
      });
      list.appendChild(b);
    }
    this.inspectorEl.appendChild(list);

    this.inspectMetaEl = document.createElement('div');
    this.inspectMetaEl.className = 'p2-insp-meta';
    this.inspectMetaEl.textContent = 'Select any vehicle, building, or Nigerian NPC above to inspect isolated in 360°.';
    this.inspectorEl.appendChild(this.inspectMetaEl);
    document.body.appendChild(this.inspectorEl);

    // Touch Virtual Movement Joystick (bottom-left)
    const joyZone = document.createElement('div');
    joyZone.id = 'p2-joystick-zone';
    joyZone.title = 'Drag to move camera across Lagos Mainland';
    const knob = document.createElement('div');
    knob.id = 'p2-joystick-knob';
    joyZone.appendChild(knob);
    document.body.appendChild(joyZone);
    this._bindJoystick(joyZone, knob);

    // Poly Haven Attribution Footer
    const credit = document.createElement('div');
    credit.id = 'p2-credit';
    credit.textContent = 'Powered by Poly Haven (CC0 HDRIs, PBR Textures & Props) · Rigged Characters by Quaternius (CC0) · Isolated Phase 2 Test Environment';
    document.body.appendChild(credit);

    // Wire Top Bar Buttons
    top.querySelectorAll('[data-light]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.light;
        this.setActiveLightingButton(mode);
        this.cb.onSelectLighting?.(mode);
      });
    });

    top.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.preset;
        this.setActivePresetButton(preset);
        this.cb.onSelectPreset?.(preset);
      });
    });

    document.getElementById('p2-btn-stats').addEventListener('click', () => {
      this._statsOpen = !this._statsOpen;
      this.statsEl.classList.toggle('hidden', !this._statsOpen);
      document.getElementById('p2-btn-stats').classList.toggle('active', this._statsOpen);
    });

    document.getElementById('p2-btn-inspector').addEventListener('click', () => {
      const next = !this._inspectorOpen;
      this._setInspectorOpen(next);
      if (next) {
        this._highlightInspectBtn(INSPECTOR_CATALOG[0].id);
        this.cb.onInspectModel?.(INSPECTOR_CATALOG[0]);
      } else {
        this.cb.onExitInspector?.();
      }
    });

    document.getElementById('p2-insp-exit').addEventListener('click', () => {
      this._setInspectorOpen(false);
      this.cb.onExitInspector?.();
    });
  }

  _bindJoystick(zone, knob) {
    const maxR = 30;
    let pointerId = null;

    const updateFromClient = (cx, cy) => {
      const r = zone.getBoundingClientRect();
      const dx = cx - (r.left + r.width / 2);
      const dy = cy - (r.top + r.height / 2);
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxR);
      const ang = Math.atan2(dy, dx);
      const nx = dist > 2 ? (Math.cos(ang) * clamped) / maxR : 0;
      const ny = dist > 2 ? (Math.sin(ang) * clamped) / maxR : 0;
      this.joystick.x = nx;
      this.joystick.y = ny;
      knob.style.transform = `translate(${nx * maxR}px, ${ny * maxR}px)`;
    };

    const reset = () => {
      pointerId = null;
      this.joystick.active = false;
      this.joystick.x = 0;
      this.joystick.y = 0;
      knob.style.transform = 'translate(0px, 0px)';
    };

    zone.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      pointerId = e.pointerId;
      zone.setPointerCapture(pointerId);
      this.joystick.active = true;
      updateFromClient(e.clientX, e.clientY);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pointerId) return;
      e.stopPropagation();
      updateFromClient(e.clientX, e.clientY);
    });
    zone.addEventListener('pointerup', (e) => { if (e.pointerId === pointerId) reset(); });
    zone.addEventListener('pointercancel', (e) => { if (e.pointerId === pointerId) reset(); });
  }

  _setInspectorOpen(open) {
    this._inspectorOpen = open;
    this.inspectorEl.classList.toggle('hidden', !open);
    document.getElementById('p2-btn-inspector').classList.toggle('active', open);
  }

  _highlightInspectBtn(id) {
    this._activeInspectItem = id;
    this.inspectorEl.querySelectorAll('[data-inspect]').forEach((b) => {
      b.classList.toggle('active', b.dataset.inspect === id);
    });
  }

  setActivePresetButton(preset) {
    this._activePreset = preset;
    document.querySelectorAll('[data-preset]').forEach((b) => {
      b.classList.toggle('active', b.dataset.preset === preset);
    });
  }

  setActiveLightingButton(mode) {
    this._activeLighting = mode;
    document.querySelectorAll('[data-light]').forEach((b) => {
      b.classList.toggle('active', b.dataset.light === mode);
    });
  }

  setActiveViewButton(viewId) {
    this._activeView = viewId;
    document.querySelectorAll('[data-view]').forEach((b) => {
      b.classList.toggle('active', b.dataset.view === viewId);
    });
  }

  setBackendBadge(label) {
    const el = document.getElementById('p2-backend-badge');
    if (el) el.textContent = label;
  }

  setLoadingStage(text) {
    const el = document.getElementById('p2-load-stage');
    if (el) el.textContent = text;
  }

  hideLoading() {
    this.loadingEl.classList.add('done');
  }

  setInspectMeta(html) {
    this.inspectMetaEl.innerHTML = html;
  }

  updateStats(s) {
    if (!this._statsOpen) return;
    const body = document.getElementById('p2-stats-body');
    if (!body) return;
    const rows = [
      ['Preset', `${s.preset.toUpperCase()} (${s.backend})`],
      ['FPS / CPU', `${s.fps} fps · ${s.frameMs} ms`],
      ['Draw Calls', `${s.drawCalls}`],
      ['Triangles', `${s.triangles.toLocaleString()}`],
      ['GPU Geo/Tex', `${s.geometries} / ${s.textures}`],
      ['Vehicles', `${s.activeVehicles} active`],
      ['NPCs Visible', `${s.visibleNPCs} / ${s.totalNPCs}`],
      ['Bldg LOD0/1/2', `${s.lod0} / ${s.lod1} / ${s.lod2}`],
      ['Load Time', `${s.loadTimeMs} ms`],
    ];
    body.innerHTML = rows
      .map(([k, v]) => `<div class="p2-stat-row"><span class="p2-stat-k">${k}</span><span class="p2-stat-v">${v}</span></div>`)
      .join('');
  }
}
