/**
 * UniversalGraphicsManager.js — Permanent Unified Adaptive Graphics Orchestrator
 * ---------------------------------------------------------------------------
 * Single source of truth connecting:
 *  - DeviceCapabilityDetector (real WebGL/hardware capability probing)
 *  - GraphicsProfiles (independent LOW / MEDIUM / HIGH configs)
 *  - GraphicsBenchmark (brief, non-blocking Lagos scene benchmark)
 *  - GraphicsPreferencesStore (safe localStorage persistence)
 *  - AdaptivePerformanceController (zero-GC sustained frame-time adaptation)
 *  - Existing Phase 2.6.1 rendering & world subsystems (NO duplicate engines!)
 *
 * Guarantees:
 *  1. Manual LOW/MEDIUM/HIGH selections are STRICTLY respected (never silently
 *     overridden); DRS applies only when enabled by the player.
 *  2. RECOMMENDED runs device detection + brief Lagos scene benchmark, picks
 *     the optimal starting tier, and adapts gradually with hysteresis & cooldowns.
 */

import {
  GRAPHICS_MODES,
  createGraphicsProfiles,
  normalizeGraphicsMode,
  normalizeQualityTier,
} from './GraphicsProfiles.js';
import { detectDeviceCapabilities, evaluateStaticCapabilities } from './DeviceCapabilityDetector.js';
import { runLagosSceneBenchmark, evaluateRecommendedTier } from './GraphicsBenchmark.js';
import GraphicsPreferencesStore from './GraphicsPreferencesStore.js';
import AdaptivePerformanceController from './AdaptivePerformanceController.js';
import { applyMaterialTier261 } from '../phase261/systems/VertexBatcher261.js';

export default class UniversalGraphicsManager {
  constructor({ rendererCore, systems, simulationPreset = null, callbacks = {} }) {
    this.core = rendererCore;
    this.systems = systems || {}; // { buildings, props, vehicles, npcs }
    this.callbacks = callbacks;
    this.simulationPreset = simulationPreset;

    this.store = new GraphicsPreferencesStore();
    this.monitor = new AdaptivePerformanceController();

    this.capabilities = detectDeviceCapabilities(this.core.renderer, {
      simulationPreset: this.simulationPreset,
    });
    this.staticEval = evaluateStaticCapabilities(this.capabilities);
    this.profiles = createGraphicsProfiles({
      isMobileLike: this.capabilities.isMobileLike,
      maxAnisotropy: this.capabilities.maxAnisotropy ?? 1,
      maxTextureSize: this.capabilities.maxTextureSize ?? 2048,
    });

    this.selectedMode = 'RECOMMENDED';
    this.activeTier = this.staticEval.suggestedTier;
    this.detectedTier = this.staticEval.suggestedTier;
    this.activeProfile = this.profiles[this.activeTier];
    this.drsEnabled = true;
    this.benchmarkResult = null;
    this.recommendationDetails = null;
    this.activeWarning = null;
    this._isBenchmarking = false;
    this._initialized = false;
  }

  /**
   * Initializes preferences (or URL override), applies an initial profile, and
   * runs the lightweight Lagos scene benchmark when in RECOMMENDED mode.
   */
  async initialize({ stepAndRender, urlMode = null, urlDrs = null } = {}) {
    const saved = this.store.load();

    this.selectedMode = urlMode ? normalizeGraphicsMode(urlMode) : saved.mode;
    this.drsEnabled = urlDrs !== null ? Boolean(urlDrs) : saved.drsEnabled;
    this.restoredFromStorage = saved.restoredFromStorage && !urlMode;

    // Restore persisted "Keep Current" suppression & cooldown across page reloads
    if (this.selectedMode !== 'RECOMMENDED' && !urlMode) {
      this.monitor.restoreWarningSuppression({
        dismissedWarningTier: saved.dismissedWarningTier,
        lastWarningDismissedAt: saved.lastWarningDismissedAt,
      });
    }

    if (this.selectedMode === 'RECOMMENDED') {
      // Apply neutral MEDIUM reference briefly during the ~200-350ms Lagos benchmark
      // (or LOW on restricted/software devices so even entry phones stay smooth!)
      const benchRefTier = (this.capabilities.isSoftwareRenderer && !this.capabilities.simulated)
        ? 'LOW'
        : 'MEDIUM';
      await this._applyTierProfile(benchRefTier, { drsOverride: false, resetPerf: true });

      if (typeof stepAndRender === 'function') {
        await this.runBenchmarkAndRecommend(stepAndRender, { persist: true });
      } else {
        this.detectedTier = this.staticEval.suggestedTier;
        await this._applyTierProfile(this.detectedTier, { resetPerf: true });
        this.store.save({ mode: 'RECOMMENDED', drsEnabled: this.drsEnabled, lastDetectedTier: this.detectedTier });
      }
    } else {
      // Respect player's manual selection immediately!
      this.detectedTier = saved.lastDetectedTier || this.staticEval.suggestedTier;
      await this._applyTierProfile(this.selectedMode, { resetPerf: true });
      if (urlMode || urlDrs !== null) {
        this.store.save({ mode: this.selectedMode, drsEnabled: this.drsEnabled });
      }
    }

    this._initialized = true;
    this._emitState();
    return this.getStateSnapshot();
  }

  async runBenchmarkAndRecommend(stepAndRender, { persist = true } = {}) {
    if (this._isBenchmarking) return this.benchmarkResult;
    this._isBenchmarking = true;
    this.callbacks.onBenchmarkProgress?.(0, 'Running Lagos scene check…');

    const bench = await runLagosSceneBenchmark({
      stepAndRender,
      warmupFrames: 2,
      measureFrames: 10,
      maxDurationMs: 750,
      simulationPreset: this.simulationPreset,
      onProgress: (p) => this.callbacks.onBenchmarkProgress?.(p, `Benchmarking Lagos scene (${Math.round(p * 100)}%)…`),
    });

    this.benchmarkResult = bench;
    this.recommendationDetails = evaluateRecommendedTier(this.capabilities, this.staticEval, bench);
    this.detectedTier = this.recommendationDetails.tier;
    this._isBenchmarking = false;

    if (this.selectedMode === 'RECOMMENDED') {
      await this._applyTierProfile(this.detectedTier, { resetPerf: true });
    }
    if (persist) {
      this.store.save({
        mode: this.selectedMode,
        drsEnabled: this.drsEnabled,
        lastDetectedTier: this.detectedTier,
      });
    }
    this.callbacks.onBenchmarkProgress?.(1, 'Benchmark complete');
    this._emitState();
    return bench;
  }

  /**
   * Player-initiated graphics mode change (RECOMMENDED, LOW, MEDIUM, or HIGH).
   * Manual picks immediately lock automatic tier switching and persist locally.
   */
  async setMode(rawMode, { stepAndRender = null, rerunBenchmark = false } = {}) {
    const prevMode = this.selectedMode;
    const nextMode = normalizeGraphicsMode(rawMode);
    this.selectedMode = nextMode;
    this.activeWarning = null;
    this.callbacks.onWarning?.(null);

    if (nextMode === 'RECOMMENDED') {
      this.monitor.resetManualWarningState();
      if ((rerunBenchmark || !this.benchmarkResult) && typeof stepAndRender === 'function') {
        await this.runBenchmarkAndRecommend(stepAndRender, { persist: true });
      } else {
        await this._applyTierProfile(this.detectedTier, { resetPerf: true });
        this.store.save({
          mode: 'RECOMMENDED',
          drsEnabled: this.drsEnabled,
          lastDetectedTier: this.detectedTier,
          dismissedWarningTier: null,
          lastWarningDismissedAt: null,
        });
      }
    } else {
      // Strictly apply player's manual profile & persist without ever silently overriding!
      if (prevMode !== nextMode) {
        this.monitor.onManualModeSelected(nextMode);
      }
      await this._applyTierProfile(nextMode, { resetPerf: true });
      this.store.save({
        mode: nextMode,
        drsEnabled: this.drsEnabled,
        dismissedWarningTier: prevMode !== nextMode ? null : undefined,
      });
    }

    this._emitState();
    return this.getStateSnapshot();
  }

  async restoreRecommended(stepAndRender = null) {
    this.drsEnabled = true;
    this.monitor.resetManualWarningState();
    this.store.restoreRecommended();
    return this.setMode('RECOMMENDED', { stepAndRender, rerunBenchmark: Boolean(stepAndRender) });
  }

  setDRSEnabled(flag) {
    this.drsEnabled = Boolean(flag);
    this._applyDRSPolicy(this.activeProfile);
    this.store.save({ drsEnabled: this.drsEnabled });
    this._emitState();
    return this.drsEnabled;
  }

  setDiagnosticsExpanded(expanded) {
    this.store.save({ diagnosticsExpanded: Boolean(expanded) });
  }

  getSavedPreferences() {
    return this.store.load();
  }

  /**
   * "Keep Current" handler: preserves the player's selected manual graphics tier,
   * suppresses repeating the same warning for this tier, and enforces the 180s
   * warning cooldown (persisted locally so reloads don't immediately re-nag).
   */
  dismissWarning(nowMsOffset = 0) {
    const keptTier = this.selectedMode !== 'RECOMMENDED' ? this.activeTier : null;
    this.activeWarning = null;
    if (keptTier) {
      this.monitor.dismissManualWarning(keptTier, performance.now() + nowMsOffset);
      this.store.save({
        mode: this.selectedMode,
        drsEnabled: this.drsEnabled,
        dismissedWarningTier: keptTier,
        lastWarningDismissedAt: Date.now(),
      });
    }
    this.callbacks.onWarning?.(null);
    this._emitState();
    return this.getStateSnapshot();
  }

  /**
   * Applies an independent LOW / MEDIUM / HIGH profile to the existing
   * Phase 2.6.1 renderer and world systems without duplicating engines.
   */
  async _applyTierProfile(rawTier, { drsOverride = null, resetPerf = true } = {}) {
    const tier = normalizeQualityTier(rawTier);
    const profile = this.profiles[tier];
    this.activeTier = tier;
    this.activeProfile = profile;

    // 1. Configure shared Phase261Renderer cleanly with this profile
    this.core.qualityKey = profile.id;
    this.core.preset = profile;

    this._applyDRSPolicy(profile, drsOverride);

    if (this.core.renderer.shadowMap) {
      this.core.renderer.shadowMap.enabled = profile.shadowsEnabled;
      this.core.renderer.shadowMap.autoUpdate = false;
      this.core.renderer.shadowMap.needsUpdate = profile.shadowsEnabled;
    }
    this.core.sunLight.castShadow = profile.shadowsEnabled;
    if (profile.shadowsEnabled && this.core.sunLight.shadow.mapSize.width !== profile.shadowMapSize) {
      this.core.sunLight.shadow.map?.dispose();
      this.core.sunLight.shadow.map = null;
      this.core.sunLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
    }
    this.core.sunLight.shadow.radius = profile.shadowRadius;
    this.core.camera.far = profile.drawDistance;
    this.core.camera.updateProjectionMatrix();

    // 2. Apply PBR vs Mobile Lambert material complexity tier
    applyMaterialTier261(this.core.scene, profile.fastMobileMaterials);

    // 3. Apply Anisotropic Filtering across all textured meshes
    this.core.scene.traverse((obj) => {
      if (!obj.isMesh || !obj.material || Array.isArray(obj.material)) return;
      const m = obj.material;
      if (m.map && m.map.anisotropy !== profile.anisotropy) {
        m.map.anisotropy = profile.anisotropy;
        m.map.needsUpdate = true;
      }
    });

    // 4. Refresh lighting & IBL for active mood
    await this.core.setLightingMood(this.core.mood);

    // 5. Propagate profile to existing world, building, prop, vehicle & NPC systems
    this.systems.buildings?.applyQualityPreset(profile);
    this.systems.props?.applyQualityPreset(profile);
    this.systems.vehicles?.applyQualityPreset(profile);
    this.systems.npcs?.applyQualityPreset(profile);

    if (resetPerf) {
      this.monitor.resetWindow(true);
    }
    return profile;
  }

  _applyDRSPolicy(profile, drsOverride = null) {
    const drs = this.core.drs;
    const allowDrs = drsOverride !== null ? Boolean(drsOverride) : this.drsEnabled;
    drs.configureForPreset(profile);
    drs.setEnabled(allowDrs);
    if (!allowDrs) {
      // Lock strictly to profile's native scale (capped by hardware DPR)
      const locked = Math.min(profile.nativeLockedScale, drs.nativeDpr);
      drs.currentScale = Number(locked.toFixed(2));
      drs.applyScale();
    }
  }

  /**
   * Called once per frame BEFORE `core.render()` (for safe DRS scaling) and
   * AFTER `core.render()` (for accurate frame-time & draw-call recording).
   */
  preRender(rawFrameMs) {
    if (this._isBenchmarking) return;
    if (this.drsEnabled) {
      this.core.drs.update(rawFrameMs, this.activeProfile.defaultFpsCap || 0);
    }
  }

  postRender({ rawFrameMs, cpuUpdateMs, bLod }) {
    if (this._isBenchmarking) return;

    const drs = this.core.drs;
    this.monitor.recordFrame(
      this.core.renderer,
      rawFrameMs,
      cpuUpdateMs,
      this.systems.vehicles?.getActiveCount() ?? 0,
      this.systems.npcs?.getVisibleCount() ?? 0,
      this.systems.npcs?.getRiggedCount() ?? 0,
      this.systems.npcs?.getProxyCount() ?? 0,
      bLod?.occluded ?? 0,
      drs.currentScale,
      drs.getStepCount(),
      drs.getBackingWidth(),
      drs.getBackingHeight()
    );

    const drsAtFloor = drs.currentScale <= drs.minScale + 0.01;
    const directive = this.monitor.evaluateAdaptation({
      mode: this.selectedMode,
      currentTier: this.activeTier,
      dtMs: rawFrameMs,
      drsEnabled: this.drsEnabled,
      drsAtFloor,
    });

    if (directive.action === 'adapt' && this.selectedMode === 'RECOMMENDED') {
      // Apply gradual 1-tier change asynchronously without blocking render loop
      this._applyTierProfile(directive.nextTier, { resetPerf: false }).then(() => {
        this.store.save({ lastDetectedTier: directive.nextTier });
        this._emitState();
      });
    } else if (directive.action === 'warn_manual') {
      this.activeWarning = directive;
      this.callbacks.onWarning?.(directive);
      this._emitState();
    }
  }

  /**
   * Explicit QA test hook to verify adaptation, recovery, manual-lock safety,
   * tier-specific warning thresholds, cooldowns, and anti-oscillation behavior.
   * Tags injected frames as 'simulated-qa-load' so diagnostics remain truthful.
   */
  async runAdaptationSimulationStep(frameMs, durationMs, nowMsOffset = 0, options = {}) {
    const directive = this.monitor.simulateSustainedFrameTime(frameMs, durationMs, {
      mode: this.selectedMode,
      currentTier: this.activeTier,
      drsEnabled: this.drsEnabled,
      drsAtFloor: true,
      nowMs: performance.now() + nowMsOffset,
      spikeP95Ms: options.spikeP95Ms ?? null,
    });

    if (directive.action === 'adapt' && this.selectedMode === 'RECOMMENDED') {
      await this._applyTierProfile(directive.nextTier, { resetPerf: false });
      this._emitState();
    } else if (directive.action === 'warn_manual') {
      this.activeWarning = directive;
      this.callbacks.onWarning?.(directive);
      this._emitState();
    }
    return {
      directive,
      activeTier: this.activeTier,
      selectedMode: this.selectedMode,
      warning: this.activeWarning,
      perf: this.monitor.getSnapshot(),
    };
  }

  _emitState() {
    this.callbacks.onChange?.(this.getStateSnapshot());
  }

  getStateSnapshot() {
    const perf = this.monitor.getSnapshot();
    const caps = this.capabilities;
    return {
      selectedMode: this.selectedMode,
      modeInfo: GRAPHICS_MODES[this.selectedMode],
      activeTier: this.activeTier,
      detectedTier: this.detectedTier,
      activeProfile: { ...this.activeProfile },
      drsEnabled: this.drsEnabled,
      isBenchmarking: this._isBenchmarking,
      storageAvailable: this.store.storageAvailable,
      restoredFromStorage: Boolean(this.restoredFromStorage),
      capabilities: caps,
      staticEval: this.staticEval,
      benchmark: this.benchmarkResult,
      recommendation: this.recommendationDetails,
      warning: this.activeWarning,
      warningPolicy: this.monitor.getWarningPolicy(),
      perf,
      viewportW: window.innerWidth,
      viewportH: window.innerHeight,
    };
  }
}
