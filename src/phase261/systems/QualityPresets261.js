/**
 * QualityPresets261.js (Phase 2.6.1 — Heavy-Scene Android Stabilization Presets)
 * ---------------------------------------------------------------------------
 * Engineered directly from real Android hardware recordings of Phase 2.6
 * (LOW: 60 FPS light -> 27 FPS heavy, 20-51 FPS 1% lows; HIGH: ~40 FPS -> 9 FPS
 * 1% lows at 263 draw calls / 21 vehicles):
 *
 *  - LOW (Android Heavy-Scene Stable Default):
 *      * Asymmetric DRS: starts 0.90x, reacts fast down to 0.62x under heavy
 *        Ojuelegba overdraw, recovers gently up to 1.10x in light streets.
 *      * Fast Lambert shading + zero PMREM IBL + zero directional shadow pass.
 *      * 1-draw-call InstancedMesh vehicle shadows & NPC shadows.
 *      * ALL 8 vehicle archetypes & up to 14 active vehicles rendered via
 *        InstancedMesh pools (~14 draws total even with heavy traffic!).
 *      * Full rigged Quaternius NPCs within 24m (2 draws each) + 1-draw-call
 *        instanced low-poly Lagos pedestrian proxies beyond 24m (all 18 stay alive!).
 *
 *  - MEDIUM (Balanced Android):
 *      * DRS 0.70x..1.15x (start 0.95x), 1024px shadows updated at 30Hz
 *        (every 2nd frame -> halves shadow-pass GPU spikes!).
 *      * Full PBR + PMREM IBL, up to 18 active vehicles, 34m full-rig NPC radius.
 *
 *  - HIGH (Flagship Android / Desktop — 1% Low Protected!):
 *      * On Android: caps shadow map at 1024px (avoids 2048px tile-RAM stalls)
 *        with 30Hz throttled shadow updates + DRS 0.80x..1.35x (start 1.15x).
 *      * On Desktop: 2048px shadows + DRS 1.0x..1.75x (start 1.35x).
 *      * ALL 22 vehicles active in ~15 instanced draw calls!
 */

function isAndroidOrMobileUA() {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  return /android|iphone|ipad|mobile/i.test(ua) || (isTouch && Math.min(window.innerWidth, window.innerHeight) <= 560);
}

export function buildQualityPresets261() {
  const mobile = isAndroidOrMobileUA();
  return {
    LOW: {
      id: 'LOW',
      label: 'LOW (Android Steady)',
      drsStartScale: 0.90,
      drsMinScale: 0.62,
      drsMaxScale: 1.10,
      antialias: false,
      fastMobileMaterials: true,
      useEnvIBL: false,
      shadowsEnabled: false,
      shadowUpdateEveryN: 2,
      contactShadows: true,
      shadowMapSize: 512,
      shadowRadius: 1.0,
      drawDistance: 135,
      fogDensity: 0.0054,
      lodBias: 0.76,
      anisotropy: 1,
      envMapIntensity: 0.0,
      clearcoatEnabled: false,
      maxVisibleNPCs: 8,         // Full street life via near-rig + far-proxy split!
      maxFullRigNPCs: 4,         // Max simultaneous full SkinnedMesh rigs on LOW
      npcFullRigDist: 22,        // Rigged Quaternius within 22m, instanced proxy beyond!
      npcEyeDetailDist: 11,      // Eyes/Eyebrows only within 11m
      npcCullDistance: 58,
      npcNearAnimDist: 14,       // 60 Hz
      npcMidAnimDist: 24,        // 30 Hz staggered
      maxTrafficVehicles: 14,    // More traffic than P2.6 LOW (10) at 1/5th the draw calls!
      vehicleCullDistance: 86,
      propCullDistance: 44,
      propLod1Dist: 14,
      defaultFpsCap: 0,
    },
    MEDIUM: {
      id: 'MEDIUM',
      label: 'MEDIUM (Balanced)',
      drsStartScale: 0.95,
      drsMinScale: 0.70,
      drsMaxScale: 1.15,
      antialias: !mobile,
      fastMobileMaterials: false,
      useEnvIBL: true,
      shadowsEnabled: true,
      shadowUpdateEveryN: 2,     // 30 Hz directional shadows -> prevents frame-time spikes!
      contactShadows: false,
      shadowMapSize: 1024,
      shadowRadius: 1.5,
      drawDistance: 205,
      fogDensity: 0.0044,
      lodBias: 0.96,
      anisotropy: 2,
      envMapIntensity: 0.92,
      clearcoatEnabled: false,
      maxVisibleNPCs: 12,
      maxFullRigNPCs: 6,
      npcFullRigDist: 32,
      npcEyeDetailDist: 14,
      npcCullDistance: 76,
      npcNearAnimDist: 20,
      npcMidAnimDist: 36,
      maxTrafficVehicles: 18,
      vehicleCullDistance: 118,
      propCullDistance: 68,
      propLod1Dist: 20,
      defaultFpsCap: 0,
    },
    HIGH: {
      id: 'HIGH',
      label: mobile ? 'HIGH (Android Guarded)' : 'HIGH (Desktop)',
      drsStartScale: mobile ? 1.15 : 1.35,
      drsMinScale: mobile ? 0.80 : 1.00,
      drsMaxScale: mobile ? 1.35 : 1.75,
      antialias: true,
      fastMobileMaterials: false,
      useEnvIBL: true,
      shadowsEnabled: true,
      shadowUpdateEveryN: mobile ? 2 : 1, // 30Hz shadow cadence on Android kills 9 FPS 1% low spikes!
      contactShadows: false,
      shadowMapSize: mobile ? 1024 : 2048,
      shadowRadius: mobile ? 1.8 : 2.4,
      drawDistance: 280,
      fogDensity: 0.0035,
      lodBias: mobile ? 1.08 : 1.28,
      anisotropy: mobile ? 2 : 4,
      envMapIntensity: 1.02,
      clearcoatEnabled: !mobile,
      maxVisibleNPCs: 16,
      maxFullRigNPCs: mobile ? 8 : 14,
      npcFullRigDist: mobile ? 38 : 55,
      npcEyeDetailDist: 16,
      npcCullDistance: 96,
      npcNearAnimDist: 28,
      npcMidAnimDist: 52,
      maxTrafficVehicles: 22,    // ALL 22 vehicles rendered in ~15 instanced draw calls!
      vehicleCullDistance: 165,
      propCullDistance: 95,
      propLod1Dist: 26,
      defaultFpsCap: 0,
    },
  };
}

export const QUALITY_PRESETS_261 = buildQualityPresets261();

export function detectAndroidPreset261() {
  if (typeof window === 'undefined') return 'MEDIUM';
  const mobile = isAndroidOrMobileUA();
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  if (mobile) {
    if (cores >= 8 && mem >= 8) return 'MEDIUM';
    return 'LOW';
  }
  return 'MEDIUM';
}
