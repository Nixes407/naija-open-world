import * as THREE from 'three';
import assets from '../core/AssetManager.js';
import { LAGOS_MAP_CONFIG } from './LagosRegions.js';

/**
 * LagosBillboards.js
 * ---------------------------------------------------------------------------
 * 3-Tier Commercial In-Game Advertising Network + Live Animated VIDEO Screens
 * with Mathematical Zero-Overlap Placement (never clips Buildings, Trees,
 * Bank Compounds, or Road Lanes!) + Live Supabase `public.billboard_ads` Sync!
 *
 *   1. TIER 1 — SMALL ROADSIDE BILLBOARDS (12 street-level double-post boards):
 *        "Place your Ads for N50,000 for 4 Days"
 *   2. TIER 2 — LARGE MONOPOLE BILLBOARDS (10 tall steel highway billboards):
 *        "Place Your Ads For N150,000 for 1 week"
 *   3. TIER 3 — LARGE DIGITAL LED VIDEO BILLBOARDS (6 giant full-motion screens):
 *        Live animated commercial video playing directly on the 3D screen:
 *        "Expose Your Products and Services for N300,000 per 10 Days"
 *        (Also plays real sponsor MP4/WebM videos or image banners live from
 *         Supabase `public.billboard_ads` whenever a brand books a slot!)
 *   4. OVERHEAD FEDERAL EXPRESSWAY GANTRIES (4 green directional gantries)
 */

const SUPABASE_URL = 'https://xieeynxgxlocodsjfvav.supabase.co';
const SUPABASE_KEY = 'sb_publishable__KCTmkkTK_ezopBlg_IyzA_eTTyXWZd';

// ============================================================================
// CANDIDATE SPOTS (validated & auto-adjusted against EVERY building & road!)
// ============================================================================

// Tier 3: 6 GIANT DIGITAL LED VIDEO BILLBOARDS at prime Lagos junctions!
const VIDEO_BILLBOARD_SPOTS = [
  { id: 'video_central_yaba', x:  -18, z:  -22, yaw:  0.32, district: 'YABA CENTRAL SPINE' },
  { id: 'video_oshodi_hub',   x:  116, z:  -94, yaw:  Math.PI / 2, district: 'OSHODI INTERCHANGE' },
  { id: 'video_ikeja_cv',     x:  -52, z: -214, yaw:  0.0,  district: 'IKEJA COMPUTER VILLAGE' },
  { id: 'video_lekki_way',    x:  -52, z:  124, yaw:  0.0,  district: 'LEKKI ADMIRALTY WAY' },
  { id: 'video_vi_adeola',    x: -184, z:  182, yaw:  0.0,  district: 'VICTORIA ISLAND CBD' },
  { id: 'video_island_gate',  x:   18, z:   22, yaw: -0.35, district: 'LAGOS ISLAND APPROACH' },
];

// Tier 2: 10 LARGE HIGHWAY MONOPOLE BILLBOARDS ("Place Your Ads For N150,000 for 1 week")
const LARGE_BILLBOARD_SPOTS = [
  { id: 'large_spine_north',  x:   18, z:  -50, yaw: -0.42, theme: 0 },
  { id: 'large_yaba_west',    x:  -84, z:  -20, yaw:  Math.PI / 2, theme: 1 },
  { id: 'large_oshodi_south', x:  152, z: -168, yaw: -Math.PI / 2, theme: 2 },
  { id: 'large_oshodi_north', x:  118, z: -230, yaw:  Math.PI / 2, theme: 0 },
  { id: 'large_ikeja_west',   x:  -88, z: -292, yaw:  Math.PI / 2, theme: 1 },
  { id: 'large_balogun_main', x: -242, z:   84, yaw:  0.0,  theme: 2 },
  { id: 'large_balogun_west', x: -292, z:  124, yaw:  Math.PI / 2, theme: 0 },
  { id: 'large_vi_south',     x: -222, z:  288, yaw:  Math.PI / 2, theme: 1 },
  { id: 'large_lekki_east',   x:  -50, z:  160, yaw:  0.0,  theme: 2 },
  { id: 'large_mile12_exp',   x:  252, z: -152, yaw:  Math.PI / 2, theme: 0 },
];

// Tier 1: 12 SMALL ROADSIDE BILLBOARDS ("Place your Ads for N50,000 for 4 Days")
const SMALL_BILLBOARD_SPOTS = [
  { id: 'small_spawn_east',   x:  -14, z:   18, yaw:  0.0,         theme: 0 },
  { id: 'small_yaba_1',       x:  -54, z:  -52, yaw:  Math.PI / 2, theme: 1 },
  { id: 'small_yaba_2',       x:  -84, z:  -52, yaw: -Math.PI / 2, theme: 2 },
  { id: 'small_oshodi_1',     x:  114, z: -112, yaw:  Math.PI / 2, theme: 0 },
  { id: 'small_oshodi_2',     x:  150, z: -148, yaw: -Math.PI / 2, theme: 1 },
  { id: 'small_ikeja_1',      x:  -54, z: -256, yaw:  0.0,         theme: 2 },
  { id: 'small_ikeja_2',      x:  -84, z: -190, yaw:  Math.PI,     theme: 0 },
  { id: 'small_balogun_1',    x: -256, z:   88, yaw:  0.0,         theme: 1 },
  { id: 'small_vi_1',         x: -188, z:  156, yaw:  0.0,         theme: 2 },
  { id: 'small_lekki_1',      x:  -54, z:   86, yaw:  Math.PI / 2, theme: 0 },
  { id: 'small_mile12_1',     x:  258, z: -184, yaw:  Math.PI / 2, theme: 1 },
  { id: 'small_alaba_1',      x: -256, z:  -54, yaw:  0.0,         theme: 2 },
];

const OVERHEAD_GANTRIES = [
  { x:  -18, z:    0, axis: 'x', top: '<- IKEJA / YABA / OSHODI',     bot: 'VICTORIA ISLAND / LEKKI / BANANA ISLAND ->' },
  { x:    0, z:  -96, axis: 'z', top: 'IKEJA / COMPUTER VILLAGE',     bot: 'LAGOS ISLAND / BALOGUN / VICTORIA ISLAND' },
  { x:  136, z: -112, axis: 'z', top: 'OSHODI INTERCHANGE EXPRESS',   bot: '<- AIRPORT / IKEJA   |   MILE 12 ->' },
  { x: -168, z:  204, axis: 'x', top: 'VICTORIA ISLAND · ADEOLA ODEKU', bot: '<- EKO HOTEL / BAR BEACH   |   LEKKI ->' },
];

const SMALL_THEMES = [
  { bg: '#0b2545', accent: '#FFD700', pill: '#008751', fg: '#FFFFFF' },
  { bg: '#1b1033', accent: '#00E5FF', pill: '#E65100', fg: '#FFFFFF' },
  { bg: '#063b27', accent: '#FFCA28', pill: '#FFD700', fg: '#FFFFFF' },
];

const LARGE_THEMES = [
  { bg: '#0A192F', accent: '#FFD700', pill: '#008751', pillFg: '#FFFFFF', fg: '#FFFFFF' },
  { bg: '#8B0000', accent: '#FFE066', pill: '#FFD700', pillFg: '#111111', fg: '#FFFFFF' },
  { bg: '#004D40', accent: '#FFCA28', pill: '#FF6F00', pillFg: '#FFFFFF', fg: '#FFFFFF' },
];

// ============================================================================
// MATHEMATICAL ZERO-OVERLAP PLACEMENT ENGINE
// Checks EVERY building, Bank Compound, Buka, Shop, Road Lane & Existing Board!
// ============================================================================
function getRoadDistances(x, z) {
  const step = LAGOS_MAP_CONFIG.blockSize + LAGOS_MAP_CONFIG.roadWidth; // 68m
  const modX = Math.abs((((x % step) + step) % step));
  const distToRoadX = Math.min(modX, step - modX);
  const modZ = Math.abs((((z % step) + step) % step));
  const distToRoadZ = Math.min(modZ, step - modZ);
  return { distToRoadX, distToRoadZ };
}

function isOnRoadLane(x, z, halfW = 1.4) {
  const roadHalf = LAGOS_MAP_CONFIG.roadWidth / 2; // 7m
  const { distToRoadX, distToRoadZ } = getRoadDistances(x, z);
  return distToRoadX < roadHalf + halfW || distToRoadZ < roadHalf + halfW;
}

function isSpotClear(x, z, radius, buildingData, economySpots, placedList, bankPlots) {
  if (Math.abs(x) > 410 || Math.abs(z) > 410) return false;
  if (isOnRoadLane(x, z, Math.max(1.2, radius * 0.40))) return false;

  // HARD PUBLIC-SIDEWALK-ONLY CONSTRAINT:
  // Every billboard MUST stand strictly on the public outer curb/sidewalk strip
  // (7.8m .. 10.3m from a road centerline) — NEVER inside ANY residential or estate compound!
  const { distToRoadX, distToRoadZ } = getRoadDistances(x, z);
  const onPublicSidewalk =
    (distToRoadX >= 7.8 && distToRoadX <= 10.3) ||
    (distToRoadZ >= 7.8 && distToRoadZ <= 10.3);
  if (!onPublicSidewalk) return false;

  // Never inside Banana Island private celebrity residential compound zone (x > 8 && z > 8)
  if (x > 10 && z > 10) return false;

  // Never inside any of the 3 full Bank Compound blocks!
  for (const bp of bankPlots) {
    if (Math.abs(x - bp.x) < 28 + radius && Math.abs(z - bp.z) < 28 + radius) return false;
  }

  // Never overlapping or touching any WorldBuilder building / duplex compound wall!
  for (let i = 0; i < buildingData.length; i++) {
    const b = buildingData[i];
    const hw = (b.w || 6) / 2 + radius + 2.2;
    const hd = (b.d || 6) / 2 + radius + 2.2;
    if (Math.abs(x - b.x) < hw && Math.abs(z - b.z) < hd) return false;
  }

  // Never overlapping any Buka, Shop, or Bank spot
  for (const es of economySpots) {
    const buf = es.kind === 'atm' ? 27 + radius : 7.5 + radius;
    if (Math.hypot(x - es.x, z - es.z) < buf) return false;
  }

  // Keep clean visual spacing between billboards so they never clip each other!
  for (const p of placedList) {
    if (Math.hypot(x - p.x, z - p.z) < (p.r + radius + 6.5)) return false;
  }

  return true;
}

function resolveClearSpot(candX, candZ, radius, buildingData, economySpots, placedList, bankPlots) {
  if (isSpotClear(candX, candZ, radius, buildingData, economySpots, placedList, bankPlots)) {
    return { x: candX, z: candZ };
  }
  // Spiral search across clean roadside setback offsets (every 2.5m up to 34m radius)
  for (let ring = 1; ring <= 14; ring++) {
    const dist = ring * 2.5;
    const steps = 12 + ring * 2;
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      const tx = Math.round(candX + Math.cos(a) * dist);
      const tz = Math.round(candZ + Math.sin(a) * dist);
      if (isSpotClear(tx, tz, radius, buildingData, economySpots, placedList, bankPlots)) {
        return { x: tx, z: tz };
      }
    }
  }
  return null;
}

// ============================================================================
// CRISP CANVAS AD ARTWORK GENERATORS (TIER 1 SMALL & TIER 2 LARGE)
// ============================================================================
function makeSmallBillboardTexture(theme, overrideAd = null) {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 320;
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 768, 320);
  grad.addColorStop(0, theme.bg);
  grad.addColorStop(1, '#050b16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 320);

  // Sleek diagonal ad accent stripe
  ctx.fillStyle = 'rgba(255,215,0,0.08)';
  ctx.beginPath();
  ctx.moveTo(520, 0); ctx.lineTo(768, 0); ctx.lineTo(768, 320); ctx.lineTo(400, 320);
  ctx.closePath(); ctx.fill();

  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 752, 304);

  // Top Badge Pill
  ctx.fillStyle = theme.pill;
  ctx.fillRect(30, 26, 330, 52);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 26px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(overrideAd?.brand_name || 'SMALL BILLBOARD AD', 195, 52);

  // Price Badge top-right
  ctx.fillStyle = theme.accent;
  ctx.fillRect(548, 26, 190, 52);
  ctx.fillStyle = '#090d16';
  ctx.font = '900 28px Arial, sans-serif';
  ctx.fillText('N50,000', 643, 53);

  // Exact User Ad Copy!
  ctx.fillStyle = theme.fg;
  ctx.textAlign = 'center';
  ctx.font = '900 42px Arial, sans-serif';
  const mainLine = overrideAd?.headline || 'Place your Ads for N50,000';
  ctx.fillText(mainLine, 384, 158, 700);

  ctx.fillStyle = theme.accent;
  ctx.font = '900 36px Arial, sans-serif';
  const subLine = overrideAd?.subtext || 'for 4 Days  ·  BOOK THIS SPOT';
  ctx.fillText(subLine, 384, 224, 700);

  // Footer strip
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 21px Arial, sans-serif';
  ctx.fillText('NAIJA OPEN WORLD AD NETWORK · REACH LAGOS PLAYERS DAILY', 384, 278, 710);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeLargeBillboardTexture(theme, overrideAd = null) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 440;
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 1024, 440);
  grad.addColorStop(0, theme.bg);
  grad.addColorStop(1, '#070b14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 440);

  // Bold diagonal luxury shimmer
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.beginPath();
  ctx.moveTo(650, 0); ctx.lineTo(1024, 0); ctx.lineTo(1024, 440); ctx.lineTo(480, 440);
  ctx.closePath(); ctx.fill();

  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 14;
  ctx.strokeRect(12, 12, 1000, 416);

  // Brand / Package Pill
  ctx.fillStyle = theme.pill;
  ctx.fillRect(46, 38, 430, 74);
  ctx.fillStyle = theme.pillFg;
  ctx.font = '900 28px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(overrideAd?.brand_name || 'LARGE HIGHWAY BILLBOARD', 261, 76, 400);

  // Price Badge Top Right
  ctx.fillStyle = theme.accent;
  ctx.fillRect(688, 38, 290, 74);
  ctx.fillStyle = '#090d16';
  ctx.font = '900 32px Arial, sans-serif';
  ctx.fillText('N150,000 / WK', 833, 76, 264);

  // Main Headline — Exact User Copy!
  ctx.fillStyle = theme.fg;
  ctx.textAlign = 'left';
  ctx.font = '900 62px Arial, sans-serif';
  ctx.fillText(overrideAd?.headline || 'Place Your Ads For N150,000', 48, 212, 928);

  ctx.fillStyle = theme.accent;
  ctx.font = '900 54px Arial, sans-serif';
  ctx.fillText(overrideAd?.subtext || 'for 1 week  ·  PRIME LAGOS ROUTE', 48, 294, 928);

  // Bottom bar
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(48, 348, 928, 54);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText('HIGH-TRAFFIC EXPRESSWAY EXPOSURE  ·  ADVERTISE YOUR BRAND IN-GAME', 70, 376, 890);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ============================================================================
// TIER 3: LIVE FULL-MOTION ANIMATED LED VIDEO COMMERCIAL ENGINE!
// Renders a crisp kinetic 3-scene video ad loop right onto the 3D LED screen:
//   "Expose Your Products and Services for N300,000 per 10 Days"
// ============================================================================
function createAnimatedVideoBillboardScreen() {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  let elapsed = 0;
  let lastDraw = -1;

  function drawFrame(t) {
    const W = 768;
    const H = 384;
    const cycle = t % 12; // 12-second smooth looping commercial!

    // Animated deep-luxury emerald-to-midnight sweep background
    const hueShift = Math.sin(t * 0.7) * 18;
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#071426');
    bg.addColorStop(0.5, '#092d24');
    bg.addColorStop(1, '#180d2e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Moving golden diagonal LED light beams (video motion feel!)
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const bx = ((t * 115 + i * 240) % (W + 320)) - 160;
      const beam = ctx.createLinearGradient(bx, 0, bx + 110, H);
      beam.addColorStop(0, 'rgba(255,215,0,0)');
      beam.addColorStop(0.5, 'rgba(255,215,0,0.14)');
      beam.addColorStop(1, 'rgba(0,229,255,0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(bx, 0); ctx.lineTo(bx + 120, 0); ctx.lineTo(bx + 20, H); ctx.lineTo(bx - 100, H);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // Glowing LED Outer Frame
    ctx.strokeStyle = '#FFD700';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, W - 16, H - 16);

    // Top Broadcast Header Bar
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(14, 14, W - 28, 54);

    // Blinking Red LIVE VIDEO AD Indicator Dot!
    const blink = Math.sin(t * 6.5) > -0.2;
    ctx.fillStyle = blink ? '#FF1744' : '#7f0000';
    ctx.beginPath();
    ctx.arc(44, 41, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 21px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('LIVE VIDEO AD · PREMIUM LED', 64, 42, 460);

    // Price Pill Top-Right (pulsing gold!)
    const pulse = 1 + Math.sin(t * 4.5) * 0.03;
    ctx.save();
    ctx.translate(658, 41);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#FFD700';
    ctx.fillRect(-92, -19, 184, 38);
    ctx.fillStyle = '#090d16';
    ctx.font = '900 21px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N300,000 / 10D', 0, 1);
    ctx.restore();

    // Animated Scene Content (Smooth transitions across 3 commercial scenes!)
    const slideY = Math.sin(t * 2.2) * 3;
    ctx.textAlign = 'center';

    if (cycle < 5.5) {
      // SCENE 1: HERO MESSAGE (User's Exact Copy!)
      ctx.fillStyle = '#00E5FF';
      ctx.font = '900 24px Arial, sans-serif';
      ctx.fillText('LAGOS DIGITAL MEGA-SCREEN NETWORK', W / 2, 112);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 44px Arial, sans-serif';
      ctx.fillText('Expose Your Products', W / 2, 168 + slideY, 710);
      ctx.fillText('and Services', W / 2, 220 + slideY, 710);

      // Glowing Gold Price Bar
      ctx.fillStyle = '#FFD700';
      ctx.fillRect(94, 256, W - 188, 56);
      ctx.fillStyle = '#08111e';
      ctx.font = '900 34px Arial, sans-serif';
      ctx.fillText('for N300,000 per 10 Days', W / 2, 285, 560);
    } else if (cycle < 9.0) {
      // SCENE 2: ANIMATED PRODUCT CATEGORIES CAROUSEL!
      ctx.fillStyle = '#FFD700';
      ctx.font = '900 30px Arial, sans-serif';
      ctx.fillText('SHOW YOUR BRAND VIDEO TO EVERY PLAYER!', W / 2, 110, 710);

      const cards = [
        { title: 'TECH & PHONES', col: '#0288D1' },
        { title: 'FASHION & STYLE', col: '#C2185B' },
        { title: 'FOOD & DRINKS', col: '#E65100' },
        { title: 'REAL ESTATE', col: '#008751' },
      ];
      for (let i = 0; i < cards.length; i++) {
        const cx = 112 + i * 182;
        const bob = Math.sin(t * 4.0 + i * 1.1) * 7;
        ctx.fillStyle = cards[i].col;
        ctx.fillRect(cx - 78, 146 + bob, 156, 92);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.strokeRect(cx - 78, 146 + bob, 156, 92);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 18px Arial, sans-serif';
        ctx.fillText(cards[i].title, cx, 193 + bob, 144);
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 28px Arial, sans-serif';
      ctx.fillText('N300,000 per 10 Days  ·  FULL-MOTION VIDEO AD', W / 2, 286, 710);
    } else {
      // SCENE 3: DIRECT CALL TO ACTION FOR BRANDS & INVESTORS!
      ctx.fillStyle = '#00E676';
      ctx.font = '900 26px Arial, sans-serif';
      ctx.fillText('REAL PLAYERS  ·  REAL LAGOS VISIBILITY', W / 2, 114);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 40px Arial, sans-serif';
      ctx.fillText('Expose Your Products & Services', W / 2, 174 + slideY, 710);

      ctx.fillStyle = '#FFD700';
      ctx.font = '900 46px Arial, sans-serif';
      ctx.fillText('N300,000 per 10 Days', W / 2, 236 + slideY, 710);

      ctx.fillStyle = '#00E5FF';
      ctx.font = 'bold 23px Arial, sans-serif';
      ctx.fillText('SMALL: N50K/4D  ·  LARGE: N150K/WK  ·  VIDEO: N300K/10D', W / 2, 292, 710);
    }

    // Bottom Live Scrolling LED News/Ad Ticker!
    ctx.fillStyle = '#008751';
    ctx.fillRect(14, H - 52, W - 28, 38);
    const ticker = '   *  EXPOSE YOUR PRODUCTS AND SERVICES FOR N300,000 PER 10 DAYS   *   LARGE BILLBOARD N150,000 / 1 WEEK   *   SMALL BILLBOARD N50,000 / 4 DAYS   *   BOOK LIVE ON NAIJA OPEN WORLD   ';
    ctx.save();
    ctx.beginPath();
    ctx.rect(18, H - 52, W - 36, 38);
    ctx.clip();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 21px Arial, sans-serif';
    ctx.textAlign = 'left';
    const scrollX = -((t * 95) % 1480);
    ctx.fillText(ticker + ticker, scrollX, H - 32);
    ctx.restore();

    tex.needsUpdate = true;
  }

  // Draw initial hero frame immediately so even frame 1 looks sharp!
  drawFrame(0.8);
  let redrawIntervalSec = 0.085;

  return {
    canvas,
    texture: tex,
    setInterval(sec) {
      if (typeof sec === 'number' && Number.isFinite(sec)) {
        redrawIntervalSec = Math.max(0.05, Math.min(0.5, sec));
      }
    },
    getInterval() {
      return redrawIntervalSec;
    },
    update(dt) {
      elapsed += Math.min(dt || 0.016, 0.1);
      // Throttle canvas video redraw based on active graphics profile!
      if (elapsed - lastDraw >= redrawIntervalSec) {
        lastDraw = elapsed;
        drawFrame(elapsed);
      }
    },
  };
}

function makeGantryTexture(topText, botText) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#006837';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 12;
  ctx.strokeRect(10, 10, 1004, 236);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 44px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(topText, 512, 86, 960);

  ctx.fillStyle = '#FFE066';
  ctx.font = 'bold 32px Arial, sans-serif';
  ctx.fillText(botText, 512, 174, 960);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ============================================================================
// LIVE SUPABASE SPONSOR AD SYNC (Optional remote image / MP4 video overrides!)
// ============================================================================
async function syncLiveSponsorAds(slotMaterialMap) {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/billboard_ads?active=eq.true&select=slot_id,tier,brand_name,headline,subtext,media_type,media_url`,
      {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
        },
      }
    );
    if (!res.ok) return;
    const rows = await res.json();
    if (!Array.isArray(rows) || !rows.length) return;

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');

    for (const row of rows) {
      const target = slotMaterialMap.get(row.slot_id);
      if (!target) continue;

      if (row.media_type === 'video' && row.media_url && typeof document !== 'undefined') {
        const video = document.createElement('video');
        video.src = row.media_url;
        video.crossOrigin = 'anonymous';
        video.loop = true;
        video.muted = true;
        video.playsInline = true;
        video.autoplay = true;
        video.play().catch(() => {});
        const vtex = new THREE.VideoTexture(video);
        vtex.colorSpace = THREE.SRGBColorSpace;
        target.mat.map = vtex;
        target.mat.emissiveMap = vtex;
        target.mat.needsUpdate = true;
      } else if (row.media_type === 'image' && row.media_url) {
        loader.load(row.media_url, (imgTex) => {
          imgTex.colorSpace = THREE.SRGBColorSpace;
          target.mat.map = imgTex;
          target.mat.emissiveMap = imgTex;
          target.mat.needsUpdate = true;
        });
      } else if (row.headline) {
        const newTex = row.tier === 'small'
          ? makeSmallBillboardTexture(SMALL_THEMES[0], row)
          : makeLargeBillboardTexture(LARGE_THEMES[0], row);
        target.mat.map = newTex;
        target.mat.emissiveMap = newTex;
        target.mat.needsUpdate = true;
      }
    }
  } catch {
    // Offline or no custom ads yet — rate-card defaults stay visible!
  }
}

// ============================================================================
// MAIN BUILDER
// ============================================================================
export function buildLagosBillboards(scene, { buildingData = [], economySpots = [] } = {}) {
  const group = new THREE.Group();
  group.name = 'lagos_billboards_and_signboards';

  // Separate un-batched group for dynamic Video LED screens & slot-customizable faces
  const dynamicScreenGroup = new THREE.Group();
  dynamicScreenGroup.name = 'lagos_video_billboard_screens';

  const colliders = [];
  const keepOutZones = []; // Exported to AmbientDetails so NO tree ever overlaps a billboard!
  const placedBillboards = []; // Exported to MiniMap & overlap audit!
  const slotMaterialMap = new Map();

  // Bank compound full-block plots (r=2,c=4), (r=7,c=4), (r=9,c=2)
  const bankPlots = [
    { x: -102, z: -238 },
    { x: -102, z:  102 },
    { x: -238, z:  238 },
  ];

  const steelMat = new THREE.MeshStandardMaterial({ color: '#333b47', roughness: 0.42, metalness: 0.74 });
  const darkCabinetMat = new THREE.MeshStandardMaterial({ color: '#141922', roughness: 0.48, metalness: 0.62 });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.30, metalness: 0.80 });
  const floodLampMat = new THREE.MeshStandardMaterial({
    color: '#fffbe6',
    emissive: '#ffe9a8',
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: '#ff1744',
    emissive: '#ff1744',
    emissiveIntensity: 2.0,
    roughness: 0.25,
  });
  assets.registerNepaMaterial(floodLampMat, { maxIntensity: 1.45, generatorBacked: true });

  // Shared Live Animated Video Commercial Engine for all 6 Giant LED Video Screens!
  const videoEngine = createAnimatedVideoBillboardScreen();
  const baseVideoMat = new THREE.MeshStandardMaterial({
    map: videoEngine.texture,
    emissiveMap: videoEngine.texture,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.78,
    roughness: 0.22,
    metalness: 0.12,
  });

  // Cached Materials for Tier 2 Large Billboards & Tier 1 Small Billboards
  const largeMats = LARGE_THEMES.map((th) => {
    const tex = makeLargeBillboardTexture(th);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.42,
      roughness: 0.30,
      metalness: 0.08,
    });
    assets.registerNepaMaterial(mat, { maxIntensity: 0.55, generatorBacked: true });
    return mat;
  });

  const smallMats = SMALL_THEMES.map((th) => {
    const tex = makeSmallBillboardTexture(th);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.32,
      roughness: 0.32,
    });
    assets.registerNepaMaterial(mat, { maxIntensity: 0.45, generatorBacked: true });
    return mat;
  });

  // =========================================================================
  // 1. TIER 3 — 6 GIANT DIGITAL LED VIDEO BILLBOARDS (N300,000 / 10 Days)
  // =========================================================================
  const vidPoleGeo    = new THREE.CylinderGeometry(0.48, 0.62, 8.8, 10);
  const vidFootGeo    = new THREE.BoxGeometry(2.4, 0.85, 2.4);
  const vidCabinetGeo = new THREE.BoxGeometry(15.6, 7.6, 0.85);
  const vidTrimGeo    = new THREE.BoxGeometry(16.0, 0.28, 0.96);
  const vidScreenGeo  = new THREE.PlaneGeometry(14.8, 7.0);

  for (const sp of VIDEO_BILLBOARD_SPOTS) {
    const pos = resolveClearSpot(sp.x, sp.z, 3.2, buildingData, economySpots, keepOutZones, bankPlots);
    if (!pos) continue;

    const b = new THREE.Group();
    b.position.set(pos.x, 0, pos.z);
    b.rotation.y = sp.yaw;

    const foot = new THREE.Mesh(vidFootGeo, steelMat);
    foot.position.y = 0.42;
    b.add(foot);

    const pole = new THREE.Mesh(vidPoleGeo, steelMat);
    pole.position.y = 4.7;
    b.add(pole);

    const cabinet = new THREE.Mesh(vidCabinetGeo, darkCabinetMat);
    cabinet.position.y = 12.2;
    b.add(cabinet);

    for (const ty of [8.35, 16.05]) {
      const trim = new THREE.Mesh(vidTrimGeo, goldTrimMat);
      trim.position.y = ty;
      b.add(trim);
    }

    // Twin red LED aviation/premium beacons on top corners
    for (const bx of [-7.5, 7.5]) {
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), beaconMat);
      beacon.position.set(bx, 16.35, 0);
      b.add(beacon);
    }
    group.add(b);

    // Put the glowing animated Video Screen faces in dynamicScreenGroup so they update live!
    const scrHolder = new THREE.Group();
    scrHolder.position.set(pos.x, 12.2, pos.z);
    scrHolder.rotation.y = sp.yaw;
    const mat = baseVideoMat.clone();
    slotMaterialMap.set(sp.id, { mat, tier: 'video' });

    const frontFace = new THREE.Mesh(vidScreenGeo, mat);
    frontFace.position.set(0, 0, 0.45);
    scrHolder.add(frontFace);

    const backFace = new THREE.Mesh(vidScreenGeo, mat);
    backFace.position.set(0, 0, -0.45);
    backFace.rotation.y = Math.PI;
    scrHolder.add(backFace);

    dynamicScreenGroup.add(scrHolder);

    colliders.push({ x: pos.x, z: pos.z, w: 2.5, d: 2.5, h: 9.0, rotY: sp.yaw, kind: 'video_billboard_pole' });
    keepOutZones.push({ x: pos.x, z: pos.z, r: 9.0 });
    placedBillboards.push({ id: sp.id, tier: 'video', x: pos.x, z: pos.z, label: 'Video Ad (N300K/10D)' });
  }

  // =========================================================================
  // 2. TIER 2 — 10 LARGE HIGHWAY MONOPOLE BILLBOARDS (N150,000 / 1 Week)
  // =========================================================================
  const poleGeo      = new THREE.CylinderGeometry(0.40, 0.52, 8.4, 10);
  const footGeo      = new THREE.BoxGeometry(1.8, 0.7, 1.8);
  const boardBackGeo = new THREE.BoxGeometry(13.6, 5.7, 0.55);
  const faceGeo      = new THREE.PlaneGeometry(13.0, 5.2);
  const catwalkGeo   = new THREE.BoxGeometry(13.8, 0.14, 1.25);
  const lampArmGeo   = new THREE.BoxGeometry(0.12, 0.12, 1.35);
  const lampHeadGeo  = new THREE.BoxGeometry(0.65, 0.16, 0.28);

  for (const sp of LARGE_BILLBOARD_SPOTS) {
    const pos = resolveClearSpot(sp.x, sp.z, 2.8, buildingData, economySpots, keepOutZones, bankPlots);
    if (!pos) continue;

    const b = new THREE.Group();
    b.position.set(pos.x, 0, pos.z);
    b.rotation.y = sp.yaw;

    const foot = new THREE.Mesh(footGeo, steelMat);
    foot.position.y = 0.35;
    b.add(foot);

    const pole = new THREE.Mesh(poleGeo, steelMat);
    pole.position.y = 4.5;
    b.add(pole);

    const back = new THREE.Mesh(boardBackGeo, darkCabinetMat);
    back.position.y = 11.2;
    b.add(back);

    const adMat = largeMats[sp.theme % largeMats.length];
    slotMaterialMap.set(sp.id, { mat: adMat, tier: 'large' });

    const frontFace = new THREE.Mesh(faceGeo, adMat);
    frontFace.position.set(0, 11.2, 0.30);
    b.add(frontFace);

    const backFace = new THREE.Mesh(faceGeo, adMat);
    backFace.position.set(0, 11.2, -0.30);
    backFace.rotation.y = Math.PI;
    b.add(backFace);

    const cat = new THREE.Mesh(catwalkGeo, steelMat);
    cat.position.set(0, 8.2, 0);
    b.add(cat);

    for (const lx of [-4.0, 0, 4.0]) {
      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(lampArmGeo, steelMat);
        arm.position.set(lx, 14.25, side * 0.72);
        b.add(arm);
        const lamp = new THREE.Mesh(lampHeadGeo, floodLampMat);
        lamp.position.set(lx, 14.16, side * 1.35);
        b.add(lamp);
      }
    }

    group.add(b);
    colliders.push({ x: pos.x, z: pos.z, w: 1.9, d: 1.9, h: 9.0, rotY: sp.yaw, kind: 'billboard_pole' });
    keepOutZones.push({ x: pos.x, z: pos.z, r: 8.2 });
    placedBillboards.push({ id: sp.id, tier: 'large', x: pos.x, z: pos.z, label: 'Large Ad (N150K/Wk)' });
  }

  // =========================================================================
  // 3. TIER 1 — 12 SMALL ROADSIDE BILLBOARDS (N50,000 / 4 Days)
  // =========================================================================
  const pylonPostGeo = new THREE.CylinderGeometry(0.11, 0.13, 3.8, 8);
  const pylonBoxGeo  = new THREE.BoxGeometry(4.2, 1.75, 0.26);
  const pylonFaceGeo = new THREE.PlaneGeometry(4.02, 1.60);

  for (const s of SMALL_BILLBOARD_SPOTS) {
    const pos = resolveClearSpot(s.x, s.z, 2.2, buildingData, economySpots, keepOutZones, bankPlots);
    if (!pos) continue;

    const sg = new THREE.Group();
    sg.position.set(pos.x, 0, pos.z);
    sg.rotation.y = s.yaw;

    const p1 = new THREE.Mesh(pylonPostGeo, steelMat);
    p1.position.set(-1.55, 1.9, 0);
    sg.add(p1);
    const p2 = new THREE.Mesh(pylonPostGeo, steelMat);
    p2.position.set(1.55, 1.9, 0);
    sg.add(p2);

    const box = new THREE.Mesh(pylonBoxGeo, darkCabinetMat);
    box.position.set(0, 3.9, 0);
    sg.add(box);

    const smat = smallMats[s.theme % smallMats.length];
    slotMaterialMap.set(s.id, { mat: smat, tier: 'small' });

    const fa = new THREE.Mesh(pylonFaceGeo, smat);
    fa.position.set(0, 3.9, 0.145);
    sg.add(fa);
    const fb = new THREE.Mesh(pylonFaceGeo, smat);
    fb.position.set(0, 3.9, -0.145);
    fb.rotation.y = Math.PI;
    sg.add(fb);

    group.add(sg);
    colliders.push({ x: pos.x, z: pos.z, w: 3.5, d: 0.65, h: 4.5, rotY: s.yaw, kind: 'small_billboard' });
    keepOutZones.push({ x: pos.x, z: pos.z, r: 5.5 });
    placedBillboards.push({ id: s.id, tier: 'small', x: pos.x, z: pos.z, label: 'Small Ad (N50K/4D)' });
  }

  // =========================================================================
  // 4. OVERHEAD GREEN/WHITE LAGOS EXPRESSWAY DIRECTIONAL GANTRIES
  // =========================================================================
  const gantryLegGeo  = new THREE.CylinderGeometry(0.28, 0.34, 8.6, 8);
  const gantryBeamGeo = new THREE.BoxGeometry(19.2, 0.45, 0.55);
  const gantrySignGeo = new THREE.BoxGeometry(14.6, 2.5, 0.22);
  const gantryFaceGeo = new THREE.PlaneGeometry(14.3, 2.35);

  for (const g of OVERHEAD_GANTRIES) {
    const gg = new THREE.Group();
    gg.position.set(g.x, 0, g.z);
    gg.rotation.y = g.axis === 'x' ? Math.PI / 2 : 0;

    for (const sx of [-9.2, 9.2]) {
      const leg = new THREE.Mesh(gantryLegGeo, steelMat);
      leg.position.set(sx, 4.3, 0);
      gg.add(leg);
    }

    const truss = new THREE.Mesh(gantryBeamGeo, steelMat);
    truss.position.set(0, 8.35, 0);
    gg.add(truss);

    const signBox = new THREE.Mesh(gantrySignGeo, darkCabinetMat);
    signBox.position.set(0, 8.5, 0);
    gg.add(signBox);

    const gTex = makeGantryTexture(g.top, g.bot);
    const gMat = new THREE.MeshStandardMaterial({
      map: gTex,
      emissiveMap: gTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.28,
      roughness: 0.35,
    });

    const f1 = new THREE.Mesh(gantryFaceGeo, gMat);
    f1.position.set(0, 8.5, 0.13);
    gg.add(f1);
    const f2 = new THREE.Mesh(gantryFaceGeo, gMat);
    f2.position.set(0, 8.5, -0.13);
    f2.rotation.y = Math.PI;
    gg.add(f2);

    group.add(gg);
    for (const sx of [-9.2, 9.2]) {
      const lx = g.axis === 'x' ? g.x : g.x + sx;
      const lz = g.axis === 'x' ? g.z + sx : g.z;
      colliders.push({ x: lx, z: lz, w: 0.9, d: 0.9, h: 8.6, rotY: 0, kind: 'gantry_leg' });
      keepOutZones.push({ x: lx, z: lz, r: 5.0 });
    }
  }

  scene.add(group);
  scene.add(dynamicScreenGroup);
  assets.batchStaticGroup(group, { quadrants: false });

  // Kick off background live sponsor sync from Supabase `public.billboard_ads`
  syncLiveSponsorAds(slotMaterialMap);

  group.userData.colliders = colliders;
  group.userData.keepOutZones = keepOutZones;
  group.userData.placedBillboards = placedBillboards;
  group.userData.videoCanvas = videoEngine.canvas;
  group.userData.update = (dt) => videoEngine.update(dt);
  group.userData.setQualityInterval = (sec) => videoEngine.setInterval(sec);
  group.userData.getQualityInterval = () => videoEngine.getInterval();
  return group;
}

export default buildLagosBillboards;
