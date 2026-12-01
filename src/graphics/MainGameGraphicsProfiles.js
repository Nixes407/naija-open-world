/**
 * MainGameGraphicsProfiles.js — Real Main-Game Graphics Profiles for Naija Open World (/)
 * ---------------------------------------------------------------------------
 * Defines independent LOW, MEDIUM, and HIGH profiles wired directly to the
 * actual Lagos Open World renderer, shadows, IBL reflections, texture filtering,
 * fog/draw distance, water shaders, dynamic video billboards, traffic culling,
 * and rigged NPC crowd budgets — without ever removing iconic Lagos buildings,
 * districts, vehicles, missions, or controls.
 */

export const MAIN_GAME_MODE_META = Object.freeze({
  RECOMMENDED: {
    id: 'RECOMMENDED',
    label: 'RECOMMENDED',
    shortLabel: 'AUTO',
    description: 'Detects your device hardware, benchmarks the Lagos world briefly, and adapts smoothly during gameplay.',
    summary: 'Auto-tuned tier · Smooth adaptation · Protected frame pacing',
  },
  LOW: {
    id: 'LOW',
    label: 'LOW',
    shortLabel: 'LOW',
    description: 'Maximizes smoothness and reduces battery/heat on entry-level Android phones and integrated GPUs while keeping the full Lagos city intact.',
    summary: 'Reduced render scale · Shadows off · 1× textures · Compact fog & crowd budget',
  },
  MEDIUM: {
    id: 'MEDIUM',
    label: 'MEDIUM',
    shortLabel: 'MED',
    description: 'Balanced visual quality and stable performance for mid-range phones, tablets, and laptops.',
    summary: 'Native scale · 1024px 30Hz shadows · IBL reflections · 4× textures · Balanced crowds',
  },
  HIGH: {
    id: 'HIGH',
    label: 'HIGH',
    shortLabel: 'HIGH',
    description: 'Full visual fidelity with crisp high-resolution shadows, rich reflections, sharp textures, and extended Lagos draw distance.',
    summary: 'Crisp high scale · 2048px 60Hz shadows · Full IBL & waves · 8× textures · Full city range',
  },
});

/**
 * Builds independent LOW, MEDIUM, and HIGH profiles tuned for the active device
 * form factor (mobile vs desktop) and real WebGL hardware limits.
 *
 * @param {object} [deviceCtx]
 * @param {boolean} [deviceCtx.isMobileLike=false]
 * @param {number}  [deviceCtx.maxAnisotropy=4]
 * @param {number}  [deviceCtx.maxTextureSize=4096]
 * @param {number}  [deviceCtx.nativeDpr=1]
 */
export function createMainGameProfiles(deviceCtx = {}) {
  const mobile = Boolean(deviceCtx.isMobileLike);
  const hwMaxAniso = typeof deviceCtx.maxAnisotropy === 'number' && deviceCtx.maxAnisotropy >= 1
    ? deviceCtx.maxAnisotropy
    : 1;
  const hwMaxTex = typeof deviceCtx.maxTextureSize === 'number' && deviceCtx.maxTextureSize >= 1024
    ? deviceCtx.maxTextureSize
    : 2048;
  const nativeDpr = typeof deviceCtx.nativeDpr === 'number' && deviceCtx.nativeDpr >= 1
    ? deviceCtx.nativeDpr
    : 1;

  const capAniso = (desired) => Math.max(1, Math.min(desired, hwMaxAniso));
  const capShadow = (desired) => Math.min(desired, hwMaxTex >= 4096 ? desired : 1024);

  const highLockedDesktop = nativeDpr > 1.05 ? Math.min(1.50, nativeDpr) : 1.15;
  const highMaxDesktop = nativeDpr > 1.05 ? Math.min(1.60, nativeDpr) : 1.25;
  const highLockedMobile = Math.min(1.40, Math.max(1.15, nativeDpr));
  const highMaxMobile = Math.min(1.50, Math.max(1.20, nativeDpr));

  return {
    LOW: {
      id: 'LOW',
      label: 'LOW',
      // 1. Rendering Resolution & Pixel Ratio (applied via Renderer.setResolutionScale)
      drsStartScale: mobile ? 0.78 : 0.75,
      drsMinScale: 0.60,
      drsMaxScale: 0.88,
      nativeLockedScale: mobile ? 0.78 : 0.75,
      // 2. Shadow Quality & Distance
      shadowsEnabled: false,
      shadowMapSize: 512,
      shadowExtent: 0,
      shadowUpdateEveryN: 0,
      shadowRadius: 1.0,
      // 3. Texture Quality & Anisotropic Filtering
      textureTier: 'Performance (1×)',
      anisotropy: capAniso(1),
      // 4. Effects, IBL Reflections, Water & Dynamic Billboards
      useEnvIBL: false,
      envIntensityScale: 0.0,
      hemiBounceLift: 1.16, // keeps Lagos vivid and readable with IBL disabled
      waterWavesEnabled: false,
      waterNormalScale: 0.14,
      waterRoughness: 0.28,
      starsEnabled: false,
      billboardVideoIntervalSec: 0.25, // 4 FPS canvas redraws
      // 5. LOD, Fog, Camera Far & Street Density Budgets
      cameraFar: 2400, // safely keeps 1800m sky dome intact
      fogNear: 52,
      fogFar: 225,
      vehicleCullDistance: 115,
      npcCullDistance: 65,
      maxVisibleNPCs: 6,
      npcNearAnimationDistance: 18,
      npcMidAnimationDistance: 35,
      npcMidAnimationIntervalSec: 1 / 30,
      npcFarAnimationIntervalSec: 0.05,
      npcAnimIntervalSec: 0.05, // 20 Hz skeletal update
    },

    MEDIUM: {
      id: 'MEDIUM',
      label: 'MEDIUM',
      // 1. Rendering Resolution & Pixel Ratio
      drsStartScale: mobile ? 0.96 : 1.00,
      drsMinScale: 0.72,
      drsMaxScale: mobile ? 1.12 : 1.08,
      nativeLockedScale: mobile ? 0.96 : 1.00,
      // 2. Shadow Quality & Distance
      shadowsEnabled: true,
      shadowMapSize: capShadow(1024),
      shadowExtent: 46,
      shadowUpdateEveryN: 2, // 30Hz shadow pass cuts GPU shadow cost in half
      shadowRadius: 1.6,
      // 3. Texture Quality & Anisotropic Filtering
      textureTier: 'Balanced (4×)',
      anisotropy: capAniso(4),
      // 4. Effects, IBL Reflections, Water & Dynamic Billboards
      useEnvIBL: true,
      envIntensityScale: 0.82,
      hemiBounceLift: 1.0,
      waterWavesEnabled: true,
      waterNormalScale: 0.42,
      waterRoughness: 0.16,
      starsEnabled: true,
      billboardVideoIntervalSec: 0.125, // 8 FPS canvas redraws
      // 5. LOD, Fog, Camera Far & Street Density Budgets
      cameraFar: 3200,
      fogNear: 74,
      fogFar: 335,
      vehicleCullDistance: 195,
      npcCullDistance: 110,
      maxVisibleNPCs: 10,
      npcNearAnimationDistance: 18,
      npcMidAnimationDistance: 35,
      npcMidAnimationIntervalSec: 1 / 30,
      npcFarAnimationIntervalSec: 1 / 30,
      npcAnimIntervalSec: 0.033, // 30 Hz skeletal update
    },

    HIGH: {
      id: 'HIGH',
      label: 'HIGH',
      // 1. Rendering Resolution & Pixel Ratio
      drsStartScale: mobile ? highLockedMobile : highLockedDesktop,
      drsMinScale: mobile ? 0.86 : 0.88,
      drsMaxScale: mobile ? highMaxMobile : highMaxDesktop,
      nativeLockedScale: mobile ? highLockedMobile : highLockedDesktop,
      // 2. Shadow Quality & Distance
      shadowsEnabled: true,
      shadowMapSize: capShadow(2048),
      shadowExtent: 68,
      shadowUpdateEveryN: 1, // Full every-frame crisp shadows
      shadowRadius: 2.5,
      // 3. Texture Quality & Anisotropic Filtering
      textureTier: 'High (8×)',
      anisotropy: capAniso(8),
      // 4. Effects, IBL Reflections, Water & Dynamic Billboards
      useEnvIBL: true,
      envIntensityScale: 1.15,
      hemiBounceLift: 1.0,
      waterWavesEnabled: true,
      waterNormalScale: 0.62,
      waterRoughness: 0.11,
      starsEnabled: true,
      billboardVideoIntervalSec: 0.085, // 12 FPS canvas redraws
      // 5. LOD, Fog, Camera Far & Street Density Budgets
      cameraFar: 4000,
      fogNear: 95,
      fogFar: 480,
      vehicleCullDistance: 310,
      npcCullDistance: 175,
      maxVisibleNPCs: 14,
      npcNearAnimationDistance: 18,
      npcMidAnimationDistance: 35,
      npcMidAnimationIntervalSec: 0,
      npcFarAnimationIntervalSec: 0,
      npcAnimIntervalSec: 0.0, // Every frame skeletal update
    },
  };
}
