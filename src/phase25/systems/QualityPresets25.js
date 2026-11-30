/**
 * QualityPresets25.js (Phase 2.5 — Calibrated Android LOW / MEDIUM / HIGH Presets)
 * ---------------------------------------------------------------------------
 * Designed specifically for Android mobile GPUs (Adreno / Mali / PowerVR) so
 * LOW, MEDIUM, and HIGH produce clear, measurable GPU + CPU performance tiers:
 *
 *  - LOW (Entry Android):    No expensive shadow pass (crisp contact shadows
 *                            instead!), DPR <= 1.0, tighter LOD/vehicle/NPC
 *                            budgets, zero clearcoat shaders -> maximum FPS.
 *  - MEDIUM (Mid Android):   Balanced 1024px PCF shadows, DPR <= 1.4, clearcoat
 *                            car glazing, 12 nearby NPCs, 14 moving vehicles.
 *  - HIGH (Flagship Android):Full 2048px PCF shadows, DPR <= 2.0, extended draw
 *                            distance, all 18 NPCs & 18 moving vehicles.
 *
 * Default auto-detection NEVER picks HIGH on Android devices.
 */

export const QUALITY_PRESETS_25 = {
  LOW: {
    id: 'LOW',
    label: 'LOW (Entry Android)',
    pixelRatioCap: 1.0,
    antialias: false,
    shadowsEnabled: false,      // Eliminates entire shadow render pass on entry Android!
    contactShadows: true,       // Ultra-cheap grounded dark discs under vehicles & NPCs
    shadowMapSize: 512,
    shadowRadius: 1.2,
    drawDistance: 135,
    fogDensity: 0.0058,
    lodBias: 0.72,
    anisotropy: 1,
    envMapIntensity: 0.80,
    clearcoatEnabled: false,
    maxVisibleNPCs: 8,          // Dynamic nearest-in-frustum (always visible around player!)
    npcCullDistance: 58,
    npcFullAnimDist: 20,
    maxTrafficVehicles: 10,
    vehicleCullDistance: 78,
  },
  MEDIUM: {
    id: 'MEDIUM',
    label: 'MEDIUM (Mid Android)',
    pixelRatioCap: 1.4,
    antialias: true,
    shadowsEnabled: true,
    contactShadows: false,
    shadowMapSize: 1024,
    shadowRadius: 2.0,
    drawDistance: 215,
    fogDensity: 0.0044,
    lodBias: 1.0,
    anisotropy: 2,
    envMapIntensity: 0.95,
    clearcoatEnabled: true,
    maxVisibleNPCs: 12,
    npcCullDistance: 74,
    npcFullAnimDist: 28,
    maxTrafficVehicles: 14,
    vehicleCullDistance: 118,
  },
  HIGH: {
    id: 'HIGH',
    label: 'HIGH (Flagship Android)',
    pixelRatioCap: 2.0,
    antialias: true,
    shadowsEnabled: true,
    contactShadows: false,
    shadowMapSize: 2048,
    shadowRadius: 2.8,
    drawDistance: 310,
    fogDensity: 0.0034,
    lodBias: 1.35,
    anisotropy: 4,
    envMapIntensity: 1.06,
    clearcoatEnabled: true,
    maxVisibleNPCs: 18,
    npcCullDistance: 96,
    npcFullAnimDist: 42,
    maxTrafficVehicles: 18,
    vehicleCullDistance: 170,
  },
};

export function detectAndroidPreset25() {
  if (typeof window === 'undefined') return 'MEDIUM';
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const isAndroid = /android/i.test(navigator.userAgent || '');
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;

  // Never default to HIGH on Android devices
  if ((isAndroid || isTouch) && (cores <= 4 || mem <= 3)) return 'LOW';
  if (isAndroid || isTouch) return 'MEDIUM';
  return 'MEDIUM';
}
