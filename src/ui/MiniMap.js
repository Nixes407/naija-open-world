import { LAGOS_ECONOMY_SPOTS } from '../systems/EconomySystem.js';
import { getRegionAt, LAGOS_MAP_CONFIG, REGION_LIST } from '../world/LagosRegions.js';

/**
 * MiniMap.js — GTA V / GTA 6 Tactical Radar + Integrated Life Bars + Full-Screen Interactive GPS Map
 * ---------------------------------------------------------------------------
 *   - Iconic GTA Rectangular Radar (bottom-left on desktop; top-left on mobile
 *     so the touch thumbstick stays 100% unobstructed!)
 *   - Rotates smoothly with player's camera heading (`player.cameraYaw`)
 *   - Real 68m Lagos road grid, Lagoon coastline, building footprints & blips:
 *       $ Green  = Bank HQ Compounds (GTBank / Access / Zenith)
 *       ● Orange = Mama Put Bukas & Suya Spots
 *       ■ Cyan   = Shops
 *       ▶ Pink   = Giant LED Video Ad Billboards
 *       ★ Gold   = Waypoint / Landmarks
 *   - Glued seamlessly underneath the Radar frame:
 *       GTA Segmented Life Bars (HEALTH green | ENERGY blue | HUNGER gold + SANITY violet)
 *   - Click/Tap Radar or press `M` to open the Full-Screen Interactive Lagos GPS Map
 *     where you can click anywhere to drop a live GPS Waypoint Pin!
 */

const LANDMARK_BLIPS = [
  { x: 220,  z:   0, label: 'NECOM House',      short: 'N', color: '#38bdf8' },
  { x: -220, z:   0, label: 'National Theatre', short: 'T', color: '#fb923c' },
  { x: 0,    z: 220, label: 'Lekki Link Bridge',short: 'B', color: '#4ade80' },
  { x: 68,   z:  10, label: 'Banana Isl. Gate', short: 'G', color: '#facc15' },
];

export default class MiniMap {
  constructor(player, worldBuilder, options = {}) {
    this._player       = player;
    this._worldBuilder = worldBuilder;
    this._playerState  = options.playerState || null;
    this._billboards   = options.billboards || [];
    this._isMobile     = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    this._w = this._isMobile ? 148 : 210;
    this._h = this._isMobile ? 96  : 132;
    this._scale = this._isMobile ? 0.56 : 0.72; // world meters -> radar px

    this._el        = null;
    this._canvas    = null;
    this._ctx       = null;
    this._bars      = {};
    this._wantedLevel = 0;
    this._waypoint  = null; // { x, z, label }
    this._fullMapEl = null;
    this._fullCanvas = null;
    this._fullOpen  = false;

    this._buildRadar();
    this._buildFullMap();
    this._bindEvents();
  }

  setBillboards(list = []) {
    this._billboards = list;
  }

  setPlayerState(ps) {
    this._playerState = ps;
    if (!ps) return;
    ps.on('init', () => { this.show(); this.refreshBars(); });
    ps.on('stat', () => this.refreshBars());
  }

  setWantedLevel(level = 0) {
    this._wantedLevel = Math.max(0, Math.min(5, Math.floor(level)));
  }

  setWaypoint(x, z, label = 'GPS Waypoint') {
    this._waypoint = { x, z, label };
    this._updateWaypointHud();
  }

  clearWaypoint() {
    this._waypoint = null;
    this._updateWaypointHud();
  }

  _buildRadar() {
    const el = document.createElement('div');
    el.id = 'mini-map';
    Object.assign(el.style, {
      position: 'fixed',
      left: this._isMobile ? '10px' : '18px',
      bottom: this._isMobile ? 'auto' : '18px',
      top: this._isMobile ? '10px' : 'auto',
      width: `${this._w}px`,
      zIndex: '1550',
      userSelect: 'none',
      pointerEvents: 'auto',
      display: 'none',
      fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif",
      filter: 'drop-shadow(0 8px 20px rgba(0,0,0,0.65))',
    });
    this._el = el;

    // ── Radar Frame (GTA V sharp dark border) ─────────────────────────────
    const frame = document.createElement('div');
    frame.id = 'gta-radar-frame';
    Object.assign(frame.style, {
      position: 'relative',
      width: `${this._w}px`,
      height: `${this._h}px`,
      background: '#09111d',
      border: '2px solid rgba(15, 23, 36, 0.96)',
      outline: '1px solid rgba(255, 255, 255, 0.18)',
      borderRadius: '3px 3px 0 0',
      overflow: 'hidden',
      cursor: 'pointer',
    });
    frame.title = 'Click or press M for Full Lagos GPS Map';
    frame.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleFullMap();
    });
    this._frame = frame;

    const canvas = document.createElement('canvas');
    canvas.id = 'mini-map-canvas';
    canvas.width = this._w;
    canvas.height = this._h;
    Object.assign(canvas.style, {
      display: 'block',
      width: `${this._w}px`,
      height: `${this._h}px`,
    });
    this._canvas = canvas;
    this._ctx = canvas.getContext('2d');
    frame.appendChild(canvas);

    // Subtle top-right GPS / Expand badge inside radar
    const gpsBadge = document.createElement('div');
    gpsBadge.id = 'gta-radar-gps';
    Object.assign(gpsBadge.style, {
      position: 'absolute',
      top: '4px',
      right: '5px',
      padding: '1px 5px',
      borderRadius: '2px',
      background: 'rgba(8, 12, 20, 0.78)',
      border: '1px solid rgba(255, 215, 0, 0.35)',
      color: '#ffd700',
      fontSize: '9px',
      fontWeight: '800',
      letterSpacing: '0.06em',
      pointerEvents: 'none',
    });
    gpsBadge.textContent = this._isMobile ? 'MAP' : 'M · MAP';
    this._gpsBadge = gpsBadge;
    frame.appendChild(gpsBadge);

    // Waypoint distance strip inside bottom-right of radar
    const wpChip = document.createElement('div');
    Object.assign(wpChip.style, {
      position: 'absolute',
      bottom: '4px',
      right: '5px',
      padding: '1px 5px',
      borderRadius: '2px',
      background: 'rgba(126, 34, 206, 0.90)',
      color: '#ffffff',
      fontSize: '9px',
      fontWeight: '800',
      display: 'none',
      pointerEvents: 'none',
    });
    this._wpChip = wpChip;
    frame.appendChild(wpChip);

    el.appendChild(frame);

    // ── INTEGRATED GTA V SEGMENTED LIFE BARS RIGHT UNDER RADAR! ───────────
    const barDock = document.createElement('div');
    Object.assign(barDock.style, {
      background: 'rgba(10, 14, 22, 0.94)',
      border: '2px solid rgba(15, 23, 36, 0.96)',
      borderTop: 'none',
      outline: '1px solid rgba(255, 255, 255, 0.14)',
      borderRadius: '0 0 3px 3px',
      padding: '3px 3px 4px',
      display: 'flex',
      flexDirection: 'column',
      gap: '3px',
    });

    // Row 1: HEALTH (50% Green) | ENERGY (25% Cyan-Blue) | HUNGER (25% Gold)
    const primaryRow = document.createElement('div');
    Object.assign(primaryRow.style, {
      display: 'grid',
      gridTemplateColumns: '2fr 1fr 1fr',
      gap: '3px',
      height: '8px',
    });

    const mkBar = (key, fillColor, bgColor, title) => {
      const track = document.createElement('div');
      track.title = title;
      Object.assign(track.style, {
        position: 'relative',
        background: bgColor,
        borderRadius: '1px',
        overflow: 'hidden',
        height: '100%',
      });
      const fill = document.createElement('div');
      Object.assign(fill.style, {
        width: '100%',
        height: '100%',
        background: fillColor,
        transition: 'width 0.28s ease',
      });
      track.appendChild(fill);
      this._bars[key] = fill;
      return track;
    };

    primaryRow.appendChild(mkBar('health', 'linear-gradient(90deg, #16a34a, #4ade80)', 'rgba(22, 163, 74, 0.25)', 'Health'));
    primaryRow.appendChild(mkBar('energy', 'linear-gradient(90deg, #0284c7, #38bdf8)', 'rgba(2, 132, 199, 0.25)', 'Energy / Stamina'));
    primaryRow.appendChild(mkBar('hunger', 'linear-gradient(90deg, #d97706, #fbbf24)', 'rgba(217, 119, 6, 0.25)', 'Hunger / Food'));
    barDock.appendChild(primaryRow);

    // Row 2: SANITY slim bar + crisp numeric legend
    const secRow = document.createElement('div');
    Object.assign(secRow.style, {
      display: 'flex',
      alignItems: 'center',
      gap: '5px',
    });
    const sanityTrack = document.createElement('div');
    Object.assign(sanityTrack.style, {
      flex: '1',
      height: '4px',
      background: 'rgba(168, 85, 247, 0.22)',
      borderRadius: '1px',
      overflow: 'hidden',
    });
    const sanityFill = document.createElement('div');
    Object.assign(sanityFill.style, {
      width: '100%',
      height: '100%',
      background: 'linear-gradient(90deg, #9333ea, #c084fc)',
      transition: 'width 0.28s ease',
    });
    sanityTrack.appendChild(sanityFill);
    this._bars.sanity = sanityFill;
    secRow.appendChild(sanityTrack);

    const nums = document.createElement('div');
    Object.assign(nums.style, {
      fontSize: '8.5px',
      fontWeight: '800',
      letterSpacing: '0.04em',
      color: 'rgba(226, 232, 240, 0.85)',
      fontVariantNumeric: 'tabular-nums',
      whiteSpace: 'nowrap',
    });
    nums.textContent = 'HP 100 · EN 100';
    this._statLabel = nums;
    secRow.appendChild(nums);

    barDock.appendChild(secRow);
    el.appendChild(barDock);

    document.body.appendChild(el);
  }

  _buildFullMap() {
    const overlay = document.createElement('div');
    overlay.id = 'gta-full-map-overlay';
    Object.assign(overlay.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '4500',
      display: 'none',
      background: 'rgba(5, 9, 18, 0.92)',
      backdropFilter: 'blur(10px)',
      color: '#f8fafc',
      fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif",
      padding: '16px',
      alignItems: 'center',
      justifyContent: 'center',
    });

    const card = document.createElement('div');
    Object.assign(card.style, {
      width: 'min(920px, 96vw)',
      maxHeight: '92vh',
      background: '#0b1220',
      border: '1px solid rgba(255, 215, 0, 0.45)',
      borderRadius: '12px',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column',
      boxShadow: '0 24px 70px rgba(0,0,0,0.85)',
    });

    // Header bar
    const head = document.createElement('div');
    Object.assign(head.style, {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '12px 16px',
      background: 'linear-gradient(90deg, #0f172a, #172554)',
      borderBottom: '1px solid rgba(255,215,0,0.28)',
    });
    head.innerHTML = `
      <div>
        <div style="font-size:15px;font-weight:900;letter-spacing:0.12em;color:#FFD700">LAGOS GPS TACTICAL MAP</div>
        <div id="gta-map-region-line" style="font-size:11.5px;color:#4ade80;font-weight:800;margin-top:2px">CURRENT TOWN: LAGOS</div>
        <div style="font-size:10.5px;color:#94a3b8">Click anywhere on the map to set a GPS Waypoint · Press M or ESC to close</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <button id="gta-map-clear-wp" type="button" style="padding:6px 10px;border-radius:6px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.08);color:#fff;font-size:11px;font-weight:700;cursor:pointer">Clear GPS</button>
        <button id="gta-map-close" type="button" style="padding:6px 12px;border-radius:6px;border:none;background:#FFD700;color:#090d16;font-size:12px;font-weight:900;cursor:pointer">✕ CLOSE</button>
      </div>
    `;
    this._regionLine = head.querySelector('#gta-map-region-line');
    card.appendChild(head);

    // Body: Map Canvas + Quick Waypoint Legend Sidebar
    const body = document.createElement('div');
    Object.assign(body.style, {
      display: 'grid',
      gridTemplateColumns: 'minmax(0, 1fr) 230px',
      gap: '12px',
      padding: '12px',
      overflow: 'auto',
    });

    const mapWrap = document.createElement('div');
    Object.assign(mapWrap.style, {
      position: 'relative',
      background: '#07101c',
      borderRadius: '8px',
      border: '1px solid rgba(255,255,255,0.12)',
      overflow: 'hidden',
      aspectRatio: '1 / 1',
      maxHeight: '72vh',
      margin: '0 auto',
      width: '100%',
      maxWidth: '560px',
    });

    const fCanvas = document.createElement('canvas');
    fCanvas.width = 560;
    fCanvas.height = 560;
    Object.assign(fCanvas.style, {
      width: '100%',
      height: '100%',
      display: 'block',
      cursor: 'crosshair',
    });
    fCanvas.addEventListener('click', (e) => {
      const rect = fCanvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      // Full map spans -460 .. +460 (920m)
      const wx = Math.round((nx - 0.5) * 920);
      const wz = Math.round((ny - 0.5) * 920);
      this.setWaypoint(wx, wz, `GPS (${wx}, ${wz})`);
      this._drawFullMap();
    });
    this._fullCanvas = fCanvas;
    mapWrap.appendChild(fCanvas);
    body.appendChild(mapWrap);

    // Right Legend & Quick GPS Destinations
    const side = document.createElement('div');
    Object.assign(side.style, {
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      fontSize: '11.5px',
    });

    const legend = document.createElement('div');
    legend.innerHTML = `
      <div style="font-size:11px;font-weight:900;letter-spacing:0.1em;color:#94a3b8;margin-bottom:6px">MAP LEGEND</div>
      <div style="display:flex;flex-direction:column;gap:5px">
        <div><span style="display:inline-block;width:12px;text-align:center;color:#22c55e;font-weight:900">$</span> Bank HQ Compound (GTBank/Access/Zenith)</div>
        <div><span style="display:inline-block;width:12px;text-align:center;color:#f97316;font-weight:900">●</span> Mama Put Buka &amp; Suya</div>
        <div><span style="display:inline-block;width:12px;text-align:center;color:#38bdf8;font-weight:900">■</span> Lagos Shops &amp; Tech Hub</div>
        <div><span style="display:inline-block;width:12px;text-align:center;color:#e879f9;font-weight:900">▶</span> Live Video Ad Billboards</div>
        <div><span style="display:inline-block;width:12px;text-align:center;color:#a855f7;font-weight:900">◆</span> Active GPS Waypoint</div>
      </div>
    `;
    side.appendChild(legend);

    const quickTitle = document.createElement('div');
    quickTitle.style.cssText = 'font-size:11px;font-weight:900;letter-spacing:0.1em;color:#FFD700;margin-top:6px';
    quickTitle.textContent = 'SET INSTANT GPS ROUTE';
    side.appendChild(quickTitle);

    const quickList = [
      { label: '$ GTBank Ikeja HQ',    x: -102, z: -216 },
      { label: '$ Access Bank Lekki',  x: -102, z:  124 },
      { label: '$ Zenith Bank VI HQ',  x: -238, z:  260 },
      { label: '● Oshodi Mama Put',    x:  122, z: -122 },
      { label: '▶ Yaba Video Billboard', x: -18, z: -22 },
      { label: '★ Banana Island Gate', x:   68, z:   10 },
    ];
    for (const q of quickList) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = q.label;
      Object.assign(btn.style, {
        textAlign: 'left',
        padding: '7px 9px',
        borderRadius: '6px',
        border: '1px solid rgba(255,255,255,0.14)',
        background: 'rgba(255,255,255,0.05)',
        color: '#f1f5f9',
        fontSize: '11.5px',
        fontWeight: '700',
        cursor: 'pointer',
      });
      btn.addEventListener('click', () => {
        this.setWaypoint(q.x, q.z, q.label);
        this._drawFullMap();
      });
      side.appendChild(btn);
    }

    body.appendChild(side);
    card.appendChild(body);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
    this._fullMapEl = overlay;

    head.querySelector('#gta-map-close')?.addEventListener('click', () => this.closeFullMap());
    head.querySelector('#gta-map-clear-wp')?.addEventListener('click', () => {
      this.clearWaypoint();
      this._drawFullMap();
    });
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) this.closeFullMap();
    });
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.code === 'KeyM') {
        this.toggleFullMap();
      } else if (e.code === 'Escape' && this._fullOpen) {
        this.closeFullMap();
      }
    });
  }

  toggleFullMap() {
    if (this._fullOpen) this.closeFullMap();
    else this.openFullMap();
  }

  openFullMap() {
    if (!this._fullMapEl) return;
    this._fullOpen = true;
    this._fullMapEl.style.display = 'flex';
    this._drawFullMap();
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  closeFullMap() {
    this._fullOpen = false;
    if (this._fullMapEl) this._fullMapEl.style.display = 'none';
  }

  refreshBars() {
    if (!this._playerState?._data) return;
    const hp = Math.round(this._playerState.getStat('health'));
    const en = Math.round(this._playerState.getStat('energy'));
    const hu = Math.round(this._playerState.getStat('hunger'));
    const sa = Math.round(this._playerState.getStat('sanity'));

    if (this._bars.health) {
      this._bars.health.style.width = `${hp}%`;
      this._bars.health.style.background = hp <= 25
        ? 'linear-gradient(90deg, #b91c1c, #ef4444)'
        : 'linear-gradient(90deg, #16a34a, #4ade80)';
    }
    if (this._bars.energy) this._bars.energy.style.width = `${en}%`;
    if (this._bars.hunger) this._bars.hunger.style.width = `${hu}%`;
    if (this._bars.sanity) this._bars.sanity.style.width = `${sa}%`;
    if (this._statLabel) this._statLabel.textContent = `HP ${hp} · EN ${en}`;
  }

  _updateWaypointHud() {
    if (!this._wpChip) return;
    if (!this._waypoint) {
      this._wpChip.style.display = 'none';
      return;
    }
    this._wpChip.style.display = 'block';
  }

  tick() {
    if (!this._ctx || !this._player) return;
    if (this._el.style.display === 'none') return;
    this._drawRadar();
    if (this._fullOpen) this._drawFullMap();
  }

  _drawRadar() {
    const ctx = this._ctx;
    const W = this._w;
    const H = this._h;
    const cx = W / 2;
    const cy = H * 0.56; // classic GTA offset slightly lower so you see farther ahead!
    const sc = this._scale;

    const pPos = this._player.body ? this._player.body.position : { x: 0, z: 0 };
    const yaw = this._player.cameraYaw || 0;

    // 1. Tactical Dark Land Backdrop
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#182230';
    ctx.fillRect(0, 0, W, H);

    // 2. World-rotated layer (roads, Lagoon water, buildings, GPS route)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(yaw);

    // Lagos Lagoon coastal ocean water (z > shoreZ = 426)
    const waterY = (LAGOS_MAP_CONFIG.shoreZ - pPos.z) * sc;
    if (waterY < H + 80) {
      ctx.fillStyle = '#0c3559';
      ctx.fillRect(-W * 1.5, waterY, W * 3, H * 2.5);
    }

    // Real 68m Lagos Road Grid!
    const step = LAGOS_MAP_CONFIG.blockSize + LAGOS_MAP_CONFIG.roadWidth; // 68m
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(5, LAGOS_MAP_CONFIG.roadWidth * sc);
    for (let k = -6; k <= 6; k++) {
      const worldCoord = k * step;
      const sx = (worldCoord - pPos.x) * sc;
      const sy = (worldCoord - pPos.z) * sc;
      if (Math.abs(sx) < W * 1.4) {
        ctx.beginPath();
        ctx.moveTo(sx, -H * 1.4);
        ctx.lineTo(sx, H * 1.4);
        ctx.stroke();
      }
      if (Math.abs(sy) < H * 1.4) {
        ctx.beginPath();
        ctx.moveTo(-W * 1.4, sy);
        ctx.lineTo(W * 1.4, sy);
        ctx.stroke();
      }
    }

    // Central Spine Expressway highlight (x = 0 and z = 0)
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = Math.max(7, 16 * sc);
    const spX = -pPos.x * sc;
    const spZ = -pPos.z * sc;
    ctx.beginPath(); ctx.moveTo(spX, -H * 1.4); ctx.lineTo(spX, H * 1.4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-W * 1.4, spZ); ctx.lineTo(W * 1.4, spZ); ctx.stroke();

    // Building footprints in crisp GTA slate
    if (this._worldBuilder?.buildingData) {
      const blds = this._worldBuilder.buildingData;
      const maxD = Math.max(W, H) / sc + 20;
      ctx.fillStyle = 'rgba(100, 116, 139, 0.52)';
      for (let i = 0; i < blds.length; i++) {
        const b = blds[i];
        const dx = b.x - pPos.x;
        const dz = b.z - pPos.z;
        if (Math.abs(dx) > maxD || Math.abs(dz) > maxD) continue;
        const bw = Math.max(2, (b.w || 6) * sc);
        const bd = Math.max(2, (b.d || 6) * sc);
        ctx.fillRect(dx * sc - bw / 2, dz * sc - bd / 2, bw, bd);
      }
    }

    // Purple GTA GPS Route Line to Active Waypoint!
    if (this._waypoint) {
      const wx = (this._waypoint.x - pPos.x) * sc;
      const wz = (this._waypoint.z - pPos.z) * sc;
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(wx, 0);
      ctx.lineTo(wx, wz);
      ctx.stroke();

      const distM = Math.round(Math.hypot(this._waypoint.x - pPos.x, this._waypoint.z - pPos.z));
      if (this._wpChip) this._wpChip.textContent = `GPS ${distM}m`;
    }

    ctx.restore();

    // 3. Helper to project world (x, z) -> upright screen coordinates on radar
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const toRadar = (wx, wz) => {
      const dx = (wx - pPos.x) * sc;
      const dz = (wz - pPos.z) * sc;
      return {
        x: cx + dx * cosY - dz * sinY,
        y: cy + dx * sinY + dz * cosY,
      };
    };

    // Draw Economy Blips (Banks $, Bukas ●, Shops ■)
    for (const s of LAGOS_ECONOMY_SPOTS) {
      const pt = toRadar(s.x, s.z);
      if (pt.x < -8 || pt.x > W + 8 || pt.y < -8 || pt.y > H + 8) continue;
      if (s.kind === 'atm') {
        ctx.fillStyle = '#15803d';
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 9px Arial, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('$', pt.x, pt.y + 0.5);
      } else if (s.kind === 'food') {
        ctx.fillStyle = '#f97316';
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#090d16'; ctx.lineWidth = 1.2; ctx.stroke();
      } else {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(pt.x - 3.5, pt.y - 3.5, 7, 7);
      }
    }

    // Draw Video Billboard Blips (Magenta ▶)
    for (const bb of this._billboards) {
      if (bb.tier !== 'video') continue;
      const pt = toRadar(bb.x, bb.z);
      if (pt.x < 4 || pt.x > W - 4 || pt.y < 4 || pt.y > H - 4) continue;
      ctx.fillStyle = '#e879f9';
      ctx.beginPath();
      ctx.moveTo(pt.x - 3, pt.y - 3.5);
      ctx.lineTo(pt.x + 4, pt.y);
      ctx.lineTo(pt.x - 3, pt.y + 3.5);
      ctx.closePath();
      ctx.fill();
    }

    // Draw Active Waypoint Pin (clamped cleanly to radar border when far!)
    if (this._waypoint) {
      const pt = toRadar(this._waypoint.x, this._waypoint.z);
      const px = Math.max(8, Math.min(W - 8, pt.x));
      const py = Math.max(8, Math.min(H - 8, pt.y));
      ctx.fillStyle = '#c084fc';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, py - 6); ctx.lineTo(px + 5, py); ctx.lineTo(px, py + 6); ctx.lineTo(px - 5, py);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }

    // Rotating North ("N") indicator pinned along the radar perimeter!
    const nRad = Math.min(cx, cy) - 9;
    const nx = cx - Math.sin(yaw) * nRad;
    const ny = cy - Math.cos(yaw) * nRad;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(Math.max(9, Math.min(W - 9, nx)), Math.max(9, Math.min(H - 9, ny)), 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 9px Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', Math.max(9, Math.min(W - 9, nx)), Math.max(9, Math.min(H - 9, ny)) + 0.5);

    // 4. Iconic Crisp White/Gold Player Directional Arrow (always centered!)
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx + 6, cy + 6);
    ctx.lineTo(cx, cy + 2.5);
    ctx.lineTo(cx - 6, cy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 5. Police Red/Blue Flashing Radar Border when Wanted >= 1!
    if (this._wantedLevel > 0) {
      const flashBlue = Math.floor(performance.now() / 220) % 2 === 0;
      ctx.strokeStyle = flashBlue ? 'rgba(59, 130, 246, 0.92)' : 'rgba(239, 68, 68, 0.92)';
      ctx.lineWidth = 5;
      ctx.strokeRect(2.5, 2.5, W - 5, H - 5);
    }
  }

  _drawFullMap() {
    if (!this._fullCanvas) return;
    // Update live current town/region banner inside the Map!
    if (this._regionLine) {
      const pPos0 = this._player?.body ? this._player.body.position : { x: 0, z: 0 };
      const curReg = getRegionAt(pPos0.x, pPos0.z);
      if (curReg) {
        this._regionLine.textContent = `YOU ARE IN: ${curReg.name.toUpperCase()} (${curReg.tier.toUpperCase()})`;
      }
    }
    const ctx = this._fullCanvas.getContext('2d');
    const S = 560;
    const sc = S / 920; // -460..+460m -> 0..560px
    const toPx = (x, z) => ({ x: S / 2 + x * sc, y: S / 2 + z * sc });

    ctx.fillStyle = '#0d1726';
    ctx.fillRect(0, 0, S, S);

    // Lagoon water
    const waterY = toPx(0, LAGOS_MAP_CONFIG.shoreZ).y;
    ctx.fillStyle = '#0a2e52';
    ctx.fillRect(0, waterY, S, S - waterY);

    // 68m Road Grid
    const step = LAGOS_MAP_CONFIG.blockSize + LAGOS_MAP_CONFIG.roadWidth;
    ctx.strokeStyle = '#263548';
    ctx.lineWidth = 4;
    for (let k = -6; k <= 6; k++) {
      const p = toPx(k * step, k * step);
      ctx.beginPath(); ctx.moveTo(p.x, 0); ctx.lineTo(p.x, S); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p.y); ctx.lineTo(S, p.y); ctx.stroke();
    }

    // Buildings
    if (this._worldBuilder?.buildingData) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.38)';
      for (const b of this._worldBuilder.buildingData) {
        const p = toPx(b.x, b.z);
        const bw = Math.max(2, (b.w || 6) * sc);
        const bd = Math.max(2, (b.d || 6) * sc);
        ctx.fillRect(p.x - bw / 2, p.y - bd / 2, bw, bd);
      }
    }

    // District Names (crisp short labels so adjacent districts never overlap!)
    const SHORT_NAMES = {
      epe: 'EPE',
      alaba: 'ALABA',
      ikeja: 'IKEJA',
      yaba: 'YABA',
      oshodi: 'OSHODI',
      mile12: 'MILE 12',
      lagos_island: 'LAGOS ISLAND',
      vi: 'VICTORIA ISLAND',
      lekki: 'LEKKI',
      banana_island: 'BANANA ISLAND',
    };
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = '900 10px Arial, sans-serif';
    ctx.textAlign = 'center';
    for (const reg of REGION_LIST) {
      if (reg && reg.spawn) {
        const p = toPx(reg.spawn.x, reg.spawn.z);
        const label = SHORT_NAMES[reg.id] || String(reg.shortName || reg.id || '').toUpperCase();
        if (label) {
          ctx.fillStyle = 'rgba(7, 13, 24, 0.72)';
          const tw = ctx.measureText(label).width + 8;
          ctx.fillRect(p.x - tw / 2, p.y - 22, tw, 13);
          ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
          ctx.fillText(label, p.x, p.y - 12);
        }
      }
    }

    // Economy Blips (Banks $, Bukas, Shops)
    for (const s of LAGOS_ECONOMY_SPOTS) {
      const p = toPx(s.x, s.z);
      if (s.kind === 'atm') {
        ctx.fillStyle = '#16a34a';
        ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = '900 11px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('$', p.x, p.y + 0.5);
      } else if (s.kind === 'food') {
        ctx.fillStyle = '#f97316';
        ctx.beginPath(); ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(p.x - 4, p.y - 4, 8, 8);
      }
    }

    // Video Billboard Blips
    for (const bb of this._billboards) {
      if (bb.tier !== 'video') continue;
      const p = toPx(bb.x, bb.z);
      ctx.fillStyle = '#e879f9';
      ctx.beginPath();
      ctx.moveTo(p.x - 4, p.y - 4.5); ctx.lineTo(p.x + 5, p.y); ctx.lineTo(p.x - 4, p.y + 4.5);
      ctx.closePath(); ctx.fill();
    }

    // Active Waypoint + Route from Player
    const pPos = this._player?.body ? this._player.body.position : { x: 0, z: 0 };
    const pp = toPx(pPos.x, pPos.z);

    if (this._waypoint) {
      const wp = toPx(this._waypoint.x, this._waypoint.z);
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pp.x, pp.y); ctx.lineTo(wp.x, pp.y); ctx.lineTo(wp.x, wp.y);
      ctx.stroke();

      ctx.fillStyle = '#c084fc';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wp.x, wp.y - 8); ctx.lineTo(wp.x + 7, wp.y); ctx.lineTo(wp.x, wp.y + 8); ctx.lineTo(wp.x - 7, wp.y);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    // Player Marker
    ctx.fillStyle = '#FFD700';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(pp.x, pp.y, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  show() {
    if (this._el) this._el.style.display = 'block';
    this.refreshBars();
  }

  hide() {
    if (this._el) this._el.style.display = 'none';
  }

  toggle() {
    if (!this._el) return;
    if (this._el.style.display === 'none') this.show();
    else this.hide();
  }

  destroy() {
    this._el?.remove();
    this._fullMapEl?.remove();
  }
}
