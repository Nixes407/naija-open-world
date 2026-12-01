import * as THREE from 'three';
import OrientationGuard from './ui/OrientationGuard.js';
import MobileControls from './ui/MobileControls.js';
import FullscreenManager from './ui/FullscreenManager.js';
import WorldBuilder from './world/WorldBuilder.js';
import RoadNetwork  from './world/RoadNetwork.js';
import WaterSystem from './world/WaterSystem.js';
import Landmarks  from './world/Landmarks.js';
import StreetFurniture from './world/StreetFurniture.js';
import AmbientDetails  from './world/AmbientDetails.js';
import TrafficAndCrowds from './world/TrafficAndCrowds.js';
import buildLagosBillboards from './world/LagosBillboards.js';
import CollisionSystem from './world/CollisionSystem.js';
import { Renderer } from './core/Renderer.js';
import { InputManager } from './core/InputManager.js';
import { CharacterController } from './player/CharacterController.js';
import { TimeSystem } from './world/TimeSystem.js';
import assets from './core/AssetManager.js';
import CharacterCreator from './ui/CharacterCreator.js';
import PlayerState from './systems/PlayerState.js';
import cloudSave from './systems/CloudSaveService.js';
import StatsHUD from './ui/StatsHUD.js';
import MiniMap from './ui/MiniMap.js';
import RegionHUD from './ui/RegionHUD.js';
import TransportSystem from './systems/TransportSystem.js';
import MissionSystem from './systems/MissionSystem.js';
import EconomySystem, { LAGOS_ECONOMY_SPOTS } from './systems/EconomySystem.js';
import HousingSystem from './systems/HousingSystem.js';
import DrivingAndPoliceSystem from './systems/DrivingAndPoliceSystem.js';
import InventorySystem from './systems/InventorySystem.js';
import PhoneUI from './ui/PhoneUI.js';
import PolyHavenBrowserModal from './ui/PolyHavenBrowserModal.js';
import polyHavenClient from './systems/PolyHavenClient.js';
import sketchfabClient from './systems/SketchfabClient.js';
import unifiedAssetRegistry from './systems/UnifiedAssetRegistry.js';
import { getPhoneById } from './systems/PhoneCatalog.js';
import MainGameGraphicsManager from './graphics/MainGameGraphicsManager.js';
import MainGameGraphicsUI from './graphics/MainGameGraphicsUI.js';
import {
  hasBananaIslandAccess,
  LAGOS_MAP_CONFIG,
  LAGOS_REGIONS,
} from './world/LagosRegions.js';

/**
 * main.js
 * ---------------------------------------------------------------------------
 * Naija Open World - Sprint 1 entry point.
 *
 * Wires the four systems together and runs the frame loop in a fixed order:
 *   time -> input/player physics -> camera -> environment -> render -> HUD
 */

/* -------------------------------------------------------------------------- */
/* DOM                                                                         */
/* -------------------------------------------------------------------------- */

const canvas = document.getElementById('game-canvas');
const overlay = document.getElementById('overlay');
const hudTime = document.getElementById('hud-time');

// Hide desktop clock on mobile -
// MobileControls time chip takes over
if ('ontouchstart' in window ||
     navigator.maxTouchPoints > 0) {
  const desktopClock = hudTime;
  if (desktopClock) {
    desktopClock.style.display = 'none';
    // Mobile uses the compact time chip instead of the larger desktop clock.
    const desktopClockPanel = desktopClock.closest('#hud-clock');
    if (desktopClockPanel) desktopClockPanel.style.display = 'none';
  }
}

const hudPhase = document.getElementById('hud-phase');
// The legacy desktop-clock day span from index.html. This lookup runs at
// module load, before StatsHUD constructs its compact day element.
const hudDay = document.getElementById('hud-day-legacy');
const hudFps = document.getElementById('hud-fps');
const hudStats = document.getElementById('hud-stats');

/* -------------------------------------------------------------------------- */
/* Systems (wrapped in async bootstrap for 100% ES2020 + Safari compatibility) */
/* -------------------------------------------------------------------------- */

async function startEngine() {
// Native WebGPU-First Renderer (`three/webgpu` when supported, seamless WebGL2 fallback!)
const renderer = await Renderer.create(canvas);
const input = new InputManager(renderer.canvas);
const time = new TimeSystem({ startHour: 10.5, timeScale: 1 });
const mobileControls = new MobileControls();
const player = new CharacterController({
  renderer, input, mobileControls,
});
const orientationGuard = new OrientationGuard();
orientationGuard.startListening();

// Self-contained: builds its own top-centre toggle button and listens for
// fullscreenchange to keep the icon in sync. It also receives the
// orientationGuard so it can request the landscape lock the moment the page
// actually enters fullscreen - lock() only succeeds from fullscreen, which is
// what makes Android auto-rotate work.
const fullscreen = new FullscreenManager(
  orientationGuard
);

// ── Build expanded 4-Region 1,300m Lagos city (12x12 blocks) ──
const CITY_CONFIG = {
  gridCols:  LAGOS_MAP_CONFIG.gridCols,
  gridRows:  LAGOS_MAP_CONFIG.gridRows,
  blockSize: LAGOS_MAP_CONFIG.blockSize,
  roadWidth: LAGOS_MAP_CONFIG.roadWidth,
};

const worldBuilder = new WorldBuilder(
  renderer.scene
);
worldBuilder.build(CITY_CONFIG);

const roadNetwork = new RoadNetwork(
  renderer.scene,
  player.world
);
roadNetwork.build(CITY_CONFIG);

// ── Lagos Lagoon (cleanly south of 12x12 city at z = 432) ──
const waterSystem = new WaterSystem(renderer.scene);
waterSystem.build({
  width:  1400,
  length: 420,
  x:      0,
});

// ── Hero landmarks (all >= 35m clear of roads & blocks) ──
const landmarks = new Landmarks(renderer.scene);
landmarks.build({
  cityOffsetX: 0,
  cityOffsetZ: 0,
});

const streetFurniture = new StreetFurniture(
  renderer.scene
);
streetFurniture.build(CITY_CONFIG);

// ── 3-Tier Commercial Billboard Network + Live Animated VIDEO Ad Screens! ──
// Built BEFORE AmbientDetails so every billboard is mathematically verified clear
// of all buildings/roads/Bank Compounds, AND trees automatically avoid billboards!
const lagosBillboards = buildLagosBillboards(renderer.scene, {
  buildingData: worldBuilder.buildingData,
  economySpots: LAGOS_ECONOMY_SPOTS,
});

const ambientDetails = new AmbientDetails(
  renderer.scene
);
ambientDetails.build({
  ...CITY_CONFIG,
  excludeZones: [
    ...(lagosBillboards.userData?.keepOutZones || []),
    ...LAGOS_ECONOMY_SPOTS.map((s) => ({ x: s.x, z: s.z, r: s.kind === 'atm' ? 25 : 7.5 })),
  ],
  buildingData: worldBuilder.buildingData,
});

// ── Live Lagos Traffic Hold-Ups ("Go-Slow") + 88 Sidewalk Crowds, Hawkers & LASTMA! ──
const trafficAndCrowds = new TrafficAndCrowds(
  renderer.scene
);
trafficAndCrowds.build();

// ── Collision system ──
// Solid colliders for every building, mansion wall, market stall, bus stop,
// borehole, parked vehicle, landmark, Lagoon seawall, and outer map border.
const collisionSystem = new CollisionSystem(
  player.world
);
collisionSystem.buildCityColliders(
  CITY_CONFIG,
  worldBuilder.buildingData
);
collisionSystem.buildEstateGateBlockers(
  worldBuilder.estateGateBlockers
);
collisionSystem.buildFurnitureColliders(
  streetFurniture.colliders
);
collisionSystem.buildVehicleColliders(
  ambientDetails.parkedVehicles
);
collisionSystem.buildLandmarkColliders({
  cityOffsetX: 0,
  cityOffsetZ: 0,
});
collisionSystem.buildWorldBoundaries(635);

const playerState = new PlayerState();
const statsHUD = new StatsHUD(playerState);
statsHUD.setEngineInfo(renderer.backendName);

const miniMap = new MiniMap(player, worldBuilder, {
  playerState,
  billboards: lagosBillboards.userData?.placedBillboards || [],
});
miniMap.setPlayerState(playerState);

const transportSystem = new TransportSystem({
  scene: renderer.scene,
  player,
  playerState,
  renderer,
  trafficAndCrowds,
});
const regionHUD = new RegionHUD(player, {
  playerState,
  transportSystem,
  onUnlockBananaIsland: () => collisionSystem.unlockBananaIslandGates(),
});
const missionSystem = new MissionSystem(renderer.scene, player, playerState);
const economySystem = new EconomySystem(renderer.scene, playerState, {
  camera: renderer.camera,
  onToast: (msg) => missionSystem.showToast(msg),
  getDistrictName: () => worldBuilder.getDistrictAt(player.position.x, player.position.z),
});
// Register 100% solid physics colliders for all Bank HQ Compounds, Bukas, Shops & Billboards!
collisionSystem.buildFurnitureColliders(economySystem.colliders);
collisionSystem.buildFurnitureColliders(lagosBillboards.userData?.colliders || []);

// Feed ALL solid world colliders into TrafficAndCrowds so ZERO NPCs EVER walk through buildings!
trafficAndCrowds.setObstacles(collisionSystem._solidBoxes);
const housingSystem = new HousingSystem(renderer.scene, playerState, {
  onToast: (msg) => missionSystem.showToast(msg),
  onOpenWardrobe: async () => {
    const creator = new CharacterCreator();
    const res = await creator.open();
    if (res && player) player.applyAppearance(res);
  },
});
const drivingSystem = new DrivingAndPoliceSystem({
  scene: renderer.scene,
  player,
  playerState,
  renderer,
  worldBuilder,
  trafficAndCrowds,
  transportSystem,
  onToast: (msg) => missionSystem.showToast(msg),
});

// ── Realistic Clothing-Pocket & Wearable-Bag Inventory System ──
const inventorySystem = new InventorySystem(playerState, player, {
  onToast: (msg) => missionSystem.showToast(msg),
});
economySystem.setInventory(inventorySystem);
const syncBagBadge = () => {
  const cap = inventorySystem.getCapacity();
  mobileControls.updateBagCounter(cap.usedSlots, cap.totalSlots);
  statsHUD.updateBagCounter(cap.usedSlots, cap.totalSlots);
};
inventorySystem.onChange(syncBagBadge);
syncBagBadge();

// Hide PHONE tab for Village Champion until they buy their first smartphone;
// update label to iPHONE / ANDROID dynamically when buying or swapping phones!
const syncPhoneHud = () => {
  const hasPhone = Boolean(playerState?.hasPhone);
  const phoneObj = hasPhone ? getPhoneById(playerState.phoneModelId) : null;
  mobileControls.setPhoneVisible(hasPhone, phoneObj);
  statsHUD.setPhoneVisible(hasPhone, phoneObj);
};
playerState.on('init', () => { syncPhoneHud(); syncBagBadge(); });
playerState.on('phone', () => syncPhoneHud());
syncPhoneHud();

// ── Sleek GTA V-Style Naija Smartphone Hub (Rides, Jobs, Cars, Map, Bag, Ad Rates) ──
const phoneUI = new PhoneUI({
  playerState,
  regionHUD,
  missionSystem,
  drivingSystem,
  miniMap,
  inventorySystem,
  statsHUD,
  cloudSave,
  getDistrictName: () => worldBuilder.getDistrictAt(player.position.x, player.position.z),
  getTimeText: () => time.formatTime(),
  onToast: (msg) => missionSystem.showToast(msg),
});

// ── Unified Contextual ACT Resolver (Dynamic ACT button + Desktop [E]) ──
let activeInteraction = null;
function resolveActiveInteraction() {
  const candidates = [
    drivingSystem.getNearbyPrompt(),
    missionSystem.getNearbyPrompt(),
    economySystem.getNearbyPrompt(),
    housingSystem.getNearbyPrompt(),
  ].filter(Boolean);
  candidates.sort((a, b) => (a.dist ?? 99) - (b.dist ?? 99));
  activeInteraction = candidates[0] || null;
  mobileControls.setActionContext(activeInteraction);
  statsHUD.setActionContext(activeInteraction);
}

function triggerContextualAct() {
  if (activeInteraction?.trigger) {
    activeInteraction.trigger();
  }
}

// ── Combat / Fight Action (3D Punch Combo + Street Brawl Detection) ──
let lastFightToastAt = 0;
function triggerFightAction() {
  if (drivingSystem.isDriving() || transportSystem.isRiding()) return;
  if (!player.triggerFight()) return;
  if (playerState?.get?.('name')) {
    playerState.modStat('energy', -2);
    miniMap.refreshBars();
  }
  // Check if player swung within melee range of a pedestrian or parked car
  const p = player.position;
  let hitSomeone = false;
  for (const npc of (trafficAndCrowds._npcPool || [])) {
    if (!npc.anchor || !npc.wrapper.visible) continue;
    if (Math.hypot(p.x - npc.anchor.x, p.z - npc.anchor.z) < 2.6) {
      // Knock pedestrian back & reverse their walk!
      npc.anchor.dirX = -npc.anchor.dirX;
      npc.anchor.dirZ = -npc.anchor.dirZ;
      hitSomeone = true;
      break;
    }
  }
  if (hitSomeone) {
    drivingSystem.addWantedStar('Lagos Street Fight Reported!');
  } else if (performance.now() - lastFightToastAt > 2500) {
    lastFightToastAt = performance.now();
  }
}

mobileControls.setHandlers({
  onAct: () => triggerContextualAct(),
  onFight: () => triggerFightAction(),
  onPhone: () => phoneUI.toggle(),
  onBag: () => inventorySystem.toggle(),
});

// ── Universal Adaptive Graphics System (Main Game Integration) ──────────────
const _gfxParams = new URLSearchParams(window.location.search);
const _urlGfxMode = _gfxParams.get('gfx');
const _urlGfxDrs = _gfxParams.has('drs') ? _gfxParams.get('drs') !== '0' : null;
const _urlDeviceSim = _gfxParams.get('device') || null;

let hasCreatedCharacter = false;
let creatorOpen = false;
let graphicsUI = null;

function stepAndRenderForBenchmark() {
  const env = time.environment();
  renderer.updateEnvironment(env, player.position);
  trafficAndCrowds.update(0.016, player.position, null);
  waterSystem.update();
  renderer.prepareFrameShadows?.();
  renderer.render();
}

const graphicsManager = new MainGameGraphicsManager({
  renderer,
  systems: {
    traffic: trafficAndCrowds,
    missions: missionSystem,
    economy: economySystem,
    water: waterSystem,
    billboards: lagosBillboards,
  },
  simulationPreset: _urlDeviceSim,
  isGameplayActive: () => hasCreatedCharacter && !creatorOpen && !(graphicsUI && graphicsUI.isOpen()),
  callbacks: {
    onChange: (state) => {
      graphicsUI?.syncState(state);
      const isAuto = state.selectedMode === 'RECOMMENDED';
      const shortTier = state.activeTier === 'MEDIUM' ? 'MED' : state.activeTier;
      statsHUD.setGraphicsBadge(isAuto ? `AUTO·${shortTier}` : `GFX:${shortTier}`, isAuto);
    },
    onWarning: () => {
      graphicsUI?.syncState(graphicsManager.getStateSnapshot());
    },
  },
});

const savedGfxPrefs = graphicsManager.getSavedPreferences();
graphicsUI = new MainGameGraphicsUI({
  initialDiagnosticsExpanded: Boolean(savedGfxPrefs.diagnosticsExpanded),
  onSelectMode: (mode) => {
    graphicsManager.setMode(mode, { stepAndRender: stepAndRenderForBenchmark });
  },
  onToggleDRS: (enabled) => {
    graphicsManager.setDRSEnabled(enabled);
  },
  onRestoreRecommended: () => {
    graphicsManager.restoreRecommended(stepAndRenderForBenchmark);
  },
  onRerunBenchmark: () => {
    graphicsManager.runBenchmarkAndRecommend(stepAndRenderForBenchmark, { persist: true });
  },
  onDismissWarning: () => {
    graphicsManager.dismissWarning();
  },
  onToggleDiagnostics: (expanded) => {
    graphicsManager.setDiagnosticsExpanded(expanded);
  },
});

window.addEventListener('naija:openGraphicsSettings', () => graphicsUI.open());
const overlayGraphicsBtn = document.getElementById('overlay-graphics-btn');
if (overlayGraphicsBtn) {
  overlayGraphicsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    graphicsUI.open();
  });
  overlayGraphicsBtn.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
}

statsHUD.setHandlers({
  onFullscreen: () => fullscreen.toggle(),
  onPhone: () => phoneUI.toggle(),
  onBag: () => inventorySystem.toggle(),
  onFight: () => triggerFightAction(),
  onAct: () => triggerContextualAct(),
  onGraphics: () => graphicsUI.open(),
});

window.addEventListener('keydown', (e) => {
  const tag = (document.activeElement?.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea') return;
  if (e.code === 'KeyE') triggerContextualAct();
  else if (e.code === 'KeyQ') triggerFightAction();
  else if (e.code === 'KeyG' && !creatorOpen) graphicsUI.toggle();
});

// Debug handle from the browser console:
const settingsCreditsModal = new PolyHavenBrowserModal();
assets.loadPolyHavenManifest();

window.Naija = {
  renderer, input, time, player, mobileControls,
  worldBuilder, ambientDetails, streetFurniture, trafficAndCrowds, lagosBillboards, assets,
  playerState, cloudSave, statsHUD, miniMap, regionHUD, transportSystem,
  missionSystem, economySystem, housingSystem, drivingSystem, inventorySystem, phoneUI,
  graphics: graphicsManager,
  graphicsUI,
  polyHaven: polyHavenClient,
  sketchfab: sketchfabClient,
  assetRegistry: unifiedAssetRegistry,
  settingsCreditsModal,
  triggerContextualAct, triggerFightAction,
  regions: LAGOS_REGIONS,
};

/* -------------------------------------------------------------------------- */
/* Resize                                                                      */
/* -------------------------------------------------------------------------- */

window.addEventListener('resize', () => renderer.resize());
window.addEventListener('orientationchange', () => renderer.resize());

// Keep minimap visibility available to UI shortcuts.
window.addEventListener('naija:toggleMap',
  () => miniMap.toggle()
);

/* -------------------------------------------------------------------------- */
/* Pointer lock / start overlay                                                */
/* -------------------------------------------------------------------------- */

const DISTRICT_SPAWNS = {
  // Mapped onto wide 14m roads inside each real Lagos District!
  Epe:          LAGOS_REGIONS.epe.spawn,
  Alaba:        LAGOS_REGIONS.alaba.spawn,
  Ikeja:        LAGOS_REGIONS.ikeja.spawn,
  Yaba:         LAGOS_REGIONS.yaba.spawn,
  Mushin:       LAGOS_REGIONS.oshodi.spawn,
  Oshodi:       LAGOS_REGIONS.oshodi.spawn,
  Ajegunle:     LAGOS_REGIONS.oshodi.spawn,
  Mile12:       LAGOS_REGIONS.mile12.spawn,
  Balogun:      LAGOS_REGIONS.lagos_island.spawn,
  VI:           LAGOS_REGIONS.vi.spawn,
  Lekki:        LAGOS_REGIONS.lekki.spawn,
  BananaIsland: LAGOS_REGIONS.banana_island.spawn,
};

async function startPlaying() {
  if (graphicsUI.isOpen()) return;
  overlay.classList.add('hidden');

  // Already created character: clicking canvas/overlay simply re-locks pointer!
  if (hasCreatedCharacter) {
    mobileControls.enable();
    input.requestPointerLock();
    return;
  }
  if (creatorOpen) return;
  creatorOpen = true;

  // Open character creator BEFORE enabling full-screen mobile look zone
  const creator = new CharacterCreator();
  const charResult = await creator.open();
  creatorOpen = false;
  hasCreatedCharacter = true;
  mobileControls.enable();

  // Initialize player state, MiniMap & live 4-Region Lagos HUD
  playerState.init(charResult);
  if (hasBananaIslandAccess(playerState)) {
    collisionSystem.unlockBananaIslandGates();
  }
  miniMap.show();

  // Apply real rigged 3D character appearance (skin, Nigerian outfit, hair, accessories)
  if (player && charResult) {
    player.applyAppearance(charResult);
    const startArea = charResult.origin?.startArea || 'Oshodi';
    const spawn = DISTRICT_SPAWNS[startArea] || DISTRICT_SPAWNS.Oshodi;
    player.setPosition(spawn.x, 0.2, spawn.z);
    player.cameraYaw = spawn.yaw;
  }

  // Show RegionHUD AFTER player spawns in their origin region so the initial 2s banner matches!
  regionHUD.show();

  // Apply photo to HUD avatar if uploaded
  if (charResult?.photoURL) {
    const av = document.getElementById('hud-avatar');
    if (av) {
      av.innerHTML = `<img src="${charResult.photoURL}" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`;
    }
  }

  input.requestPointerLock();

  console.log(
    '✅ Character:', charResult.name,
    '| Origin:', charResult.origin.name,
    '| District:', charResult.origin.startArea,
    '| Money: ₦' + charResult.origin.startMoney.toLocaleString()
  );
}

overlay.addEventListener('click', startPlaying);
canvas.addEventListener('click', () => {
  if (graphicsUI.isOpen()) return;
  if (hasCreatedCharacter) {
    input.requestPointerLock();
  } else {
    startPlaying();
  }
});

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if (locked) {
    overlay.classList.add('hidden');
  } else if (!graphicsUI.isOpen()) {
    overlay.classList.remove('hidden');
  }
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'Escape') {
    if (graphicsUI.isOpen()) {
      graphicsUI.close();
    } else {
      overlay.classList.remove('hidden');
    }
  }
  if (event.code === 'KeyR' && !graphicsUI.isOpen()) player.respawn(0, 0);
  if (event.code === 'KeyT' && !graphicsUI.isOpen()) {
    console.info(`[Naija] Time speed x${time.cycleTimeScale()}`);
  }
});

/* -------------------------------------------------------------------------- */
/* HUD                                                                         */
/* -------------------------------------------------------------------------- */

const FPS_SAMPLE_SECONDS = 0.5;
let fpsAccumulator = 0;
let fpsFrames = 0;
let hudAccumulator = 0;

const quality = {
  smoothedFps: 60,
};

/**
 * Tracks smoothed FPS for the compact GTA HUD readout.
 * Actual graphics quality & adaptation are owned exclusively by
 * MainGameGraphicsManager so manual modes (LOW/MEDIUM/HIGH) are never
 * silently overridden and RECOMMENDED adapts safely with hysteresis.
 */
function updateFps(dt) {
  fpsAccumulator += dt;
  fpsFrames += 1;
  if (fpsAccumulator < FPS_SAMPLE_SECONDS) return;

  const fps = fpsFrames / fpsAccumulator;
  fpsAccumulator = 0;
  fpsFrames = 0;

  quality.smoothedFps = quality.smoothedFps * 0.5 + fps * 0.5;
}

function updateClockHud(dt) {
  hudAccumulator += dt;
  if (hudAccumulator < 0.25) return; // ~4 updates a second is plenty
  hudAccumulator = 0;

  hudTime.textContent = time.formatTime();
  hudPhase.textContent = time.phase;
  hudDay.textContent = `Day ${time.day}`;
  const calls = renderer.getDrawCalls();
  const gfxLabel = graphicsManager.selectedMode === 'RECOMMENDED'
    ? `AUTO (${graphicsManager.activeTier})`
    : graphicsManager.activeTier;
  hudStats.innerHTML = `<b>${Math.round(quality.smoothedFps)}</b> fps &middot; ${calls} draws &middot; ${gfxLabel}`;

  const activeDistrict = worldBuilder.getDistrictAt(player.position.x, player.position.z);
  const wanted = drivingSystem.wantedStars || 0;
  const drvVeh = drivingSystem.isDriving() ? drivingSystem._activeVehicle : null;
  statsHUD.setTelemetry({
    timeText: time.formatTime(),
    districtName: activeDistrict || 'Lagos',
    fps: quality.smoothedFps,
    wantedLevel: wanted,
    drivingSpeedKmh: drvVeh ? Math.abs(drvVeh.speed || 0) * 3.6 : null,
    vehicleLabel: drvVeh?.label || '',
  });
  miniMap.setWantedLevel(wanted);
}

/* -------------------------------------------------------------------------- */
/* Frame loop                                                                  */
/* -------------------------------------------------------------------------- */

let lastTime = 0;
let cloudSyncAccum = 0;

function frame(now) {
  requestAnimationFrame(frame);

  // Measure real wall-clock frame interval safely without a frame-1 startup spike.
  const frameNow = performance.now();
  const rawFrameMs = lastTime > 0 ? Math.max(0.5, frameNow - lastTime) : 16.67;
  const dt = Math.min(rawFrameMs / 1000, 0.1);
  lastTime = frameNow;
  const cpuStart = performance.now();

  // 1. World clock.
  time.update(dt);
  const env = time.environment();

  // 2. Player OR Active Booked Lagos Ride OR Player-Driven Vehicle!
  if (transportSystem.isRiding()) {
    transportSystem.update(dt);
  } else if (drivingSystem.isDriving()) {
    drivingSystem.update(dt);
  } else {
    player.update(dt, env);
    collisionSystem.resolvePlayerCapsule(player.body, 0.42);
    player.position.x = player.body.position.x;
    player.position.z = player.body.position.z;
    player.mesh.position.x = player.position.x;
    player.mesh.position.z = player.position.z;
    drivingSystem.update(dt);
  }

  // 3. Sky, fog, sun, stars, shadows, Banana Island boom barriers & region-aware NEPA lighting
  const bananaUnlocked = hasBananaIslandAccess(playerState);
  if (bananaUnlocked) collisionSystem.unlockBananaIslandGates();
  worldBuilder.updateGateAnimations(dt, bananaUnlocked);

  const activeRegion = regionHUD.update(false, dt);
  renderer.updateEnvironment(env, player.position);
  streetFurniture.setNightFactor(env.nightFactor ?? 0, activeRegion?.power);

  const activePlayerVehPos =
    transportSystem.getActiveVehiclePosition() || drivingSystem.getActiveVehiclePosition();
  trafficAndCrowds.update(dt, player.position, activePlayerVehPos);
  lagosBillboards.userData?.update?.(dt);
  missionSystem.update(dt, player.position);
  economySystem.update(player.position, dt);
  housingSystem.update(player.position);
  resolveActiveInteraction();

  // Silent background Supabase Cloud Auto-Sync every 45s once character is active
  if (hasCreatedCharacter) {
    cloudSyncAccum += dt;
    if (cloudSyncAccum >= 45) {
      cloudSyncAccum = 0;
      cloudSave.saveToCloud(playerState, {
        playerName: playerState.get?.('character')?.name || 'Lagos Hustler',
        district: activeRegion?.name || 'Lagos',
      });
    }
  }

  waterSystem.update();

  const cpuUpdateMs = performance.now() - cpuStart;

  // 4. Universal Adaptive Graphics pre-render (safe DRS + shadow cadence) -> Draw -> post-render.
  graphicsManager.preRender(rawFrameMs);
  renderer.render();
  graphicsManager.postRender({ rawFrameMs, cpuUpdateMs });

  // 5. Mobile overlay: mirror the world clock into the on-screen time chip.
  //    TimeSystem exposes formatTime() (e.g. "06:32 AM") - there is no
  //    getTimeString() on TimeSystem.
  if (mobileControls.isActive()) {
    const timeStr = time.formatTime?.() ?? '';
    mobileControls.updateTimeDisplay(timeStr);
  }

  // 6. HUD + per-frame input bookkeeping.
  updateFps(dt);
  updateClockHud(dt);
  input.endFrame();
  statsHUD.tick();
  miniMap.tick();
}

/* -------------------------------------------------------------------------- */
/* Boot                                                                        */
/* -------------------------------------------------------------------------- */

async function boot() {
  renderer.resize();
  renderer.updateEnvironment(time.environment(), player.position);

  hudTime.textContent = time.formatTime();
  hudPhase.textContent = time.phase;
  hudDay.textContent = `Day ${time.day}`;

  await graphicsManager.initialize({
    stepAndRender: stepAndRenderForBenchmark,
    urlMode: _urlGfxMode,
    urlDrs: _urlGfxDrs,
  });

  lastTime = performance.now();
  renderer.canvas.focus();
  requestAnimationFrame(frame);

  console.info(
    `%cNaija Open World%c Lagos engine ready (${renderer.backendName} · GFX ${graphicsManager.selectedMode}/${graphicsManager.activeTier}). Click the world to capture the mouse.`,
    'color:#FFD700;font-weight:bold',
    'color:inherit',
  );
}

boot();
} // end startEngine()

startEngine().catch((err) => {
  console.error('[Naija Open World] Engine failed to boot:', err);
});
