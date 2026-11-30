/**
 * QualityPresets.js (Phase 2A — Android Mobile Performance Presets)
 * ---------------------------------------------------------------------------
 * Targets Android phones ONLY (LOW: entry-level Mali/Adreno, MEDIUM: mid-range,
 * HIGH: flagship Android). Dynamically tunes render resolution, shadow maps,
 * draw distance, LOD distances, NPC density, traffic count, texture anisotropy,
 * and lighting quality without reloading the page.
 */

export const QUALITY_PRESETS = {
  LOW: {
    id: 'LOW',
    label: 'LOW (Entry Android)',
    pixelRatioCap: 1.0,
    antialias: false,
    shadowsEnabled: true,
    shadowMapSize: 512,
    shadowRadius: 1.5,
    drawDistance: 135,
    fogDensity: 0.0062,
    lodBias: 0.65,
    anisotropy: 1,
    envMapIntensity: 0.78,
    maxVisibleNPCs: 6,
    npcCullDistance: 42,
    trafficRatio: 0.5,
    maxTrafficVehicles: 8,
    enableUnderbridgeDetails: false,
  },
  MEDIUM: {
    id: 'MEDIUM',
    label: 'MEDIUM (Mid Android)',
    pixelRatioCap: 1.5,
    antialias: true,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    shadowRadius: 2.2,
    drawDistance: 210,
    fogDensity: 0.0046,
    lodBias: 1.0,
    anisotropy: 2,
    envMapIntensity: 0.92,
    maxVisibleNPCs: 12,
    npcCullDistance: 62,
    trafficRatio: 0.8,
    maxTrafficVehicles: 13,
    enableUnderbridgeDetails: true,
  },
  HIGH: {
    id: 'HIGH',
    label: 'HIGH (Flagship Android)',
    pixelRatioCap: 2.0,
    antialias: true,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    shadowRadius: 3.0,
    drawDistance: 300,
    fogDensity: 0.0036,
    lodBias: 1.35,
    anisotropy: 4,
    envMapIntensity: 1.05,
    maxVisibleNPCs: 18,
    npcCullDistance: 85,
    trafficRatio: 1.0,
    maxTrafficVehicles: 18,
    enableUnderbridgeDetails: true,
  },
};

export function detectDefaultAndroidPreset() {
  if (typeof window === 'undefined') return 'MEDIUM';
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  if (isTouch && (cores <= 4 || mem <= 3)) return 'LOW';
  if (isTouch) return 'MEDIUM';
  return 'MEDIUM';
}
