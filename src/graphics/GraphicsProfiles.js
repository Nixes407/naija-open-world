/**
 * GraphicsProfiles.js — Permanent Universal Graphics Profiles for Naija Open World
 * ---------------------------------------------------------------------------
 * Defines the four player-facing graphics modes (RECOMMENDED, LOW, MEDIUM, HIGH)
 * and builds independent, complete LOW / MEDIUM / HIGH configurations tailored
 * to device form factor (phone, tablet, desktop) without removing iconic Lagos
 * architecture, roads, markets, traffic variety, or pedestrians at any tier.
 */

export const GRAPHICS_MODES = Object.freeze({
  RECOMMENDED: {
    id: 'RECOMMENDED',
    label: 'RECOMMENDED',
    shortLabel: 'AUTO',
    description: 'Automatically detects your device capabilities, runs a brief scene check, and adapts smoothly during gameplay.',
    summary: 'Auto-tuned tier · Smooth adaptation · Protected frame pacing',
  },
  LOW: {
    id: 'LOW',
    label: 'LOW',
    shortLabel: 'LOW',
    description: 'Prioritizes smooth performance and lower heat on entry-level and mid-range devices while keeping Lagos landmarks, traffic, and crowds intact.',
    summary: 'Fast shaders · Contact shadows · 14 vehicles · 8 NPCs',
  },
  MEDIUM: {
    id: 'MEDIUM',
    label: 'MEDIUM',
    shortLabel: 'MED',
    description: 'Balances crisp Lagos lighting, real-time shadows, and steady frame pacing for mid-range phones, tablets, and laptops.',
    summary: 'PBR + IBL · 1024px 30Hz shadows · 18 vehicles · 12 NPCs',
  },
  HIGH: {
    id: 'HIGH',
    label: 'HIGH',
    shortLabel: 'HIGH',
    description: 'Prioritizes visual fidelity, rich reflections, longer draw distance, and full Lagos street density on capable flagship devices and desktops.',
    summary: 'Full PBR · Crisp shadows · 22 vehicles · 16 NPCs',
  },
});

export const QUALITY_TIER_ORDER = Object.freeze(['LOW', 'MEDIUM', 'HIGH']);
export const GRAPHICS_MODE_ORDER = Object.freeze(['RECOMMENDED', 'LOW', 'MEDIUM', 'HIGH']);

export function normalizeGraphicsMode(raw) {
  if (!raw) return 'RECOMMENDED';
  const up = String(raw).trim().toUpperCase();
  if (up === 'AUTO' || up === 'RECOMMENDED') return 'RECOMMENDED';
  if (up === 'MED') return 'MEDIUM';
  if (up === 'LOW' || up === 'MEDIUM' || up === 'HIGH') return up;
  return 'RECOMMENDED';
}

export function normalizeQualityTier(raw) {
  const up = String(raw || '').trim().toUpperCase();
  if (up === 'MED') return 'MEDIUM';
  if (up === 'LOW' || up === 'MEDIUM' || up === 'HIGH') return up;
  return 'LOW';
}

/**
 * Builds independent LOW, MEDIUM, and HIGH quality profile objects compatible
 * with Phase 2.6.1 world, vehicle, NPC, prop, building, and renderer subsystems.
 *
 * @param {object} [deviceCtx]
 * @param {boolean} [deviceCtx.isMobileLike=false] - phone/tablet thermal & tile-RAM guard
 * @param {number}  [deviceCtx.maxAnisotropy=4] - real hardware anisotropy cap
 * @param {number}  [deviceCtx.maxTextureSize=4096] - real hardware texture limit
 */
export function createGraphicsProfiles(deviceCtx = {}) {
  const mobile = Boolean(deviceCtx.isMobileLike);
  const hwMaxAniso = typeof deviceCtx.maxAnisotropy === 'number' && deviceCtx.maxAnisotropy >= 1
    ? deviceCtx.maxAnisotropy
    : 1;
  const hwMaxTex = typeof deviceCtx.maxTextureSize === 'number' && deviceCtx.maxTextureSize >= 1024
    ? deviceCtx.maxTextureSize
    : 2048;

  const capAniso = (desired) => Math.max(1, Math.min(desired, hwMaxAniso));
  const capShadow = (desired) => Math.min(desired, hwMaxTex >= 4096 ? desired : 1024);

  return {
    LOW: {
      id: 'LOW',
      label: 'LOW',
      workloadTier: 'performance',
      // Resolution & DRS
      drsStartScale: mobile ? 0.85 : 0.90,
      drsMinScale: 0.62,
      drsMaxScale: 1.05,
      nativeLockedScale: mobile ? 0.85 : 0.95,
      // Shadows
      shadowsEnabled: false,
      shadowMapSize: 512,
      shadowUpdateEveryN: 0,
      shadowRadius: 1.0,
      contactShadows: true,
      // Textures & Filtering
      textureTier: '512-1k',
      anisotropy: capAniso(1),
      // Lighting, Materials & Post
      useEnvIBL: false,
      envMapIntensity: 0.0,
      fastMobileMaterials: true,
      materialMode: 'Lambert Fast',
      clearcoatEnabled: false,
      antialias: false,
      postProcessing: 'ACES Fast',
      underbridgeLightScale: 0.65,
      // Buildings & Draw Distance
      drawDistance: 140,
      fogDensity: 0.0053,
      lodBias: 0.78,
      // Vehicles & Traffic (all 8 Lagos archetypes preserved!)
      maxTrafficVehicles: 14,
      vehicleCullDistance: 88,
      vehicleDetail: 'Instanced Standard',
      // NPCs (near rigged + far instanced proxy pool)
      maxVisibleNPCs: 8,
      maxFullRigNPCs: 4,
      npcFullRigDist: 22,
      npcEyeDetailDist: 11,
      npcCullDistance: 58,
      npcNearAnimDist: 14,
      npcMidAnimDist: 24,
      // Street Props & Foliage
      propDensity: 'Essential',
      propCullDistance: 44,
      propLod1Dist: 14,
      defaultFpsCap: 0,
    },

    MEDIUM: {
      id: 'MEDIUM',
      label: 'MEDIUM',
      workloadTier: 'balanced',
      // Resolution & DRS
      drsStartScale: mobile ? 0.95 : 1.05,
      drsMinScale: 0.72,
      drsMaxScale: mobile ? 1.15 : 1.25,
      nativeLockedScale: mobile ? 0.95 : 1.05,
      // Shadows
      shadowsEnabled: true,
      shadowMapSize: capShadow(1024),
      shadowUpdateEveryN: 2, // 30Hz shadow updates smooth frame pacing
      shadowRadius: 1.5,
      contactShadows: false,
      // Textures & Filtering
      textureTier: '1k',
      anisotropy: capAniso(2),
      // Lighting, Materials & Post
      useEnvIBL: true,
      envMapIntensity: 0.92,
      fastMobileMaterials: false,
      materialMode: 'Standard PBR',
      clearcoatEnabled: false,
      antialias: !mobile,
      postProcessing: 'ACES + IBL',
      underbridgeLightScale: 0.95,
      // Buildings & Draw Distance
      drawDistance: 205,
      fogDensity: 0.0044,
      lodBias: 0.98,
      // Vehicles & Traffic
      maxTrafficVehicles: 18,
      vehicleCullDistance: 120,
      vehicleDetail: 'Instanced High',
      // NPCs
      maxVisibleNPCs: 12,
      maxFullRigNPCs: 6,
      npcFullRigDist: 32,
      npcEyeDetailDist: 14,
      npcCullDistance: 78,
      npcNearAnimDist: 20,
      npcMidAnimDist: 36,
      // Street Props & Foliage
      propDensity: 'Balanced',
      propCullDistance: 68,
      propLod1Dist: 20,
      defaultFpsCap: 0,
    },

    HIGH: {
      id: 'HIGH',
      label: 'HIGH',
      workloadTier: 'quality',
      // Resolution & DRS
      drsStartScale: mobile ? 1.15 : 1.35,
      drsMinScale: mobile ? 0.80 : 1.00,
      drsMaxScale: mobile ? 1.35 : 1.75,
      nativeLockedScale: mobile ? 1.15 : 1.35,
      // Shadows (guard Android tile RAM at 1024px @ 30Hz; full 2048px @ 60Hz on desktop)
      shadowsEnabled: true,
      shadowMapSize: capShadow(mobile ? 1024 : 2048),
      shadowUpdateEveryN: mobile ? 2 : 1,
      shadowRadius: mobile ? 1.8 : 2.4,
      contactShadows: false,
      // Textures & Filtering
      textureTier: mobile ? '1k-High' : '2k-Full',
      anisotropy: capAniso(mobile ? 2 : 4),
      // Lighting, Materials & Post
      useEnvIBL: true,
      envMapIntensity: 1.05,
      fastMobileMaterials: false,
      materialMode: 'Full PBR + IBL',
      clearcoatEnabled: !mobile,
      antialias: true,
      postProcessing: 'ACES Filmic Full',
      underbridgeLightScale: 1.15,
      // Buildings & Draw Distance
      drawDistance: 285,
      fogDensity: 0.0034,
      lodBias: mobile ? 1.10 : 1.28,
      // Vehicles & Traffic (ALL 22 Lagos vehicles!)
      maxTrafficVehicles: 22,
      vehicleCullDistance: 168,
      vehicleDetail: 'Instanced Max (22)',
      // NPCs (ALL 16 visible Lagos citizens!)
      maxVisibleNPCs: 16,
      maxFullRigNPCs: mobile ? 8 : 14,
      npcFullRigDist: mobile ? 38 : 56,
      npcEyeDetailDist: 16,
      npcCullDistance: 98,
      npcNearAnimDist: 28,
      npcMidAnimDist: 52,
      // Street Props & Foliage
      propDensity: 'Full',
      propCullDistance: 98,
      propLod1Dist: 26,
      defaultFpsCap: 0,
    },
  };
}
