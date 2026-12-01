/**
 * MainGameGraphicsManager.js — Universal Adaptive Graphics Orchestrator for Naija Open World (/)
 * ---------------------------------------------------------------------------
 * Integrates the permanent Universal Adaptive Graphics architecture directly
 * into the main game's existing Renderer, TrafficAndCrowds, WaterSystem, and
 * LagosBillboards without duplicating engines or altering gameplay systems.
 *
 * Reuses all permanent core graphics modules:
 *  - DeviceCapabilityDetector (real WebGL/hardware probing)
 *  - GraphicsPreferencesStore (persistent localStorage with safe fallback)
 *  - GraphicsBenchmark (brief, non-blocking Lagos scene benchmark)
 *  - AdaptivePerformanceController (zero-GC adaptation, hysteresis, cooldowns,
 *    tier-differentiated manual warnings & "Keep Current" suppression)
 */

import { normalizeGraphicsMode, normalizeQualityTier } from './GraphicsProfiles.js';
import { MAIN_GAME_MODE_META, createMainGameProfiles } from './MainGameGraphicsProfiles.js';
import { detectDeviceCapabilities, evaluateStaticCapabilities } from './DeviceCapabilityDetector.js';
import { runLagosSceneBenchmark, evaluateRecommendedTier } from './GraphicsBenchmark.js';
import GraphicsPreferencesStore from './GraphicsPreferencesStore.js';
import AdaptivePerformanceController from './AdaptivePerformanceController.js';

export default class MainGameGraphicsManager {
  constructor({ renderer, systems = {}, simulationPreset = null, callbacks = {}, isGameplayActive = null }) {
    this.renderer = renderer; // src/core/Renderer.js instance
    this.systems = systems; // { traffic, water, billboards, missions, economy }
    this.callbacks = callbacks;
    this.simulationPreset = simulationPreset;
    this.isGameplayActive = isGameplayActive;

    this.store = new GraphicsPreferencesStore();
    this.monitor = new AdaptivePerformanceController();

    this.capabilities = detectDeviceCapabilities(this.renderer.webgl, {
      simulationPreset: this.simulationPreset,
    });
    this.staticEval = evaluateStaticCapabilities(this.capabilities);
    this.profiles = createMainGameProfiles({
      isMobileLike: this.capabilities.isMobileLike,
      maxAnisotropy: this.capabilities.maxAnisotropy ?? 1,
      maxTextureSize: this.capabilities.maxTextureSize ?? 2048,
      nativeDpr: this.capabilities.dpr ?? (window.devicePixelRatio || 1),
    });

    this.selectedMode = 'RECOMMENDED';
    this.activeTier = this.staticEval.suggestedTier;
    this.detectedTier = this.staticEval.suggestedTier;
    this.activeProfile = this.profiles[this.activeTier];
    this.drsEnabled = true;

    // Built-in smooth DRS state (applied safely BEFORE renderer.render())
    this._drsScale = this.activeProfile.drsStartScale;
    this._drsMin = this.activeProfile.drsMinScale;
    this._drsMax = this.activeProfile.drsMaxScale;
    this._drsStepCount = 0;
    this._drsSmoothedMs = 16.67;
    this._drsLastStepAt = 0;
    this._drsCooldownMs = 1350;

    this.benchmarkResult = null;
    this.recommendationDetails = null;
    this.activeWarning = null;
    this._isBenchmarking = false;
    this._initialized = false;
    this._lastStateEmitAt = 0;
    this._applyCounter = 0;
  }

  /**
   * Loads saved player preferences (or optional URL override), applies the active
   * graphics profile to the real main-game renderer & world systems, and runs a
   * brief Lagos scene benchmark when in RECOMMENDED mode.
   */
  async initialize({ stepAndRender = null, urlMode = null, urlDrs = null } = {}) {
    const saved = this.store.load();

    this.selectedMode = urlMode ? normalizeGraphicsMode(urlMode) : saved.mode;
    this.drsEnabled = urlDrs !== null ? Boolean(urlDrs) : saved.drsEnabled;
    this.restoredFromStorage = saved.restoredFromStorage && !urlMode;

    // Restore persisted "Keep Current" suppression & cooldown across reloads
    if (this.selectedMode !== 'RECOMMENDED' && !urlMode) {
      this.monitor.restoreWarningSuppression({
        dismissedWarningTier: saved.dismissedWarningTier,
        lastWarningDismissedAt: saved.lastWarningDismissedAt,
      });
    }

    if (this.selectedMode === 'RECOMMENDED') {
      const benchRefTier = (this.capabilities.isSoftwareRenderer && !this.capabilities.simulated)
        ? 'LOW'
        : 'MEDIUM';
      this._applyTierProfile(benchRefTier, { drsOverride: false, resetPerf: true });

      if (typeof stepAndRender === 'function') {
        await this.runBenchmarkAndRecommend(stepAndRender, { persist: true });
      } else {
        this.detectedTier = this.staticEval.suggestedTier;
        this._applyTierProfile(this.detectedTier, { resetPerf: true });
        this.store.save({
          mode: 'RECOMMENDED',
          drsEnabled: this.drsEnabled,
          lastDetectedTier: this.detectedTier,
        });
      }
    } else {
      // Respect player's manual selection immediately — never silently override!
      this.detectedTier = saved.lastDetectedTier || this.staticEval.suggestedTier;
      this._applyTierProfile(this.selectedMode, { resetPerf: true });
      if (urlMode || urlDrs !== null) {
        this.store.save({ mode: this.selectedMode, drsEnabled: this.drsEnabled });
      }
    }

    this._initialized = true;
    this._emitState(true);
    return this.getStateSnapshot();
  }

  async runBenchmarkAndRecommend(stepAndRender, { persist = true } = {}) {
    if (this._isBenchmarking) return this.benchmarkResult;
    this._isBenchmarking = true;
    this.callbacks.onBenchmarkProgress?.(0, 'Checking Lagos scene performance…');

    const bench = await runLagosSceneBenchmark({
      stepAndRender,
      warmupFrames: 1,
      measureFrames: 6,
      maxDurationMs: 550,
      simulationPreset: this.simulationPreset,
      onProgress: (p) => this.callbacks.onBenchmarkProgress?.(p, `Checking device (${Math.round(p * 100)}%)…`),
    });

    this.benchmarkResult = bench;
    this.recommendationDetails = evaluateRecommendedTier(this.capabilities, this.staticEval, bench);
    this.detectedTier = this.recommendationDetails.tier;
    this._isBenchmarking = false;

    if (this.selectedMode === 'RECOMMENDED') {
      this._applyTierProfile(this.detectedTier, { resetPerf: true });
    }
    if (persist) {
      this.store.save({
        mode: this.selectedMode,
        drsEnabled: this.drsEnabled,
        lastDetectedTier: this.detectedTier,
      });
    }
    this.callbacks.onBenchmarkProgress?.(1, 'Scene check complete');
    this._emitState(true);
    return bench;
  }

  /**
   * Player-initiated graphics mode change (RECOMMENDED, LOW, MEDIUM, or HIGH).
   * Manual selections are strictly respected and persisted across reloads.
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
        this._applyTierProfile(this.detectedTier, { resetPerf: true });
        this.store.save({
          mode: 'RECOMMENDED',
          drsEnabled: this.drsEnabled,
          lastDetectedTier: this.detectedTier,
          dismissedWarningTier: null,
          lastWarningDismissedAt: null,
        });
      }
    } else {
      if (prevMode !== nextMode) {
        this.monitor.onManualModeSelected(nextMode);
      }
      this._applyTierProfile(nextMode, { resetPerf: true });
      this.store.save({
        mode: nextMode,
        drsEnabled: this.drsEnabled,
        dismissedWarningTier: prevMode !== nextMode ? null : undefined,
      });
    }

    this._emitState(true);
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
    this._emitState(true);
    return this.drsEnabled;
  }

  setDiagnosticsExpanded(expanded) {
    this.store.save({ diagnosticsExpanded: Boolean(expanded) });
  }

  getSavedPreferences() {
    return this.store.load();
  }

  /**
   * "Keep Current" handler: preserves the player's selected manual tier,
   * suppresses repeating the warning for that manual selection until the player
   * switches mode or restores RECOMMENDED, and persists across reloads.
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
    this._emitState(true);
    return this.getStateSnapshot();
  }

  /**
   * Applies an independent LOW / MEDIUM / HIGH graphics profile directly to the
   * actual main game's Renderer, TrafficAndCrowds, WaterSystem, and LagosBillboards.
   */
  _applyTierProfile(rawTier, { drsOverride = null, resetPerf = true } = {}) {
    const tier = normalizeQualityTier(rawTier);
    const profile = this.profiles[tier];
    this.activeTier = tier;
    this.activeProfile = profile;
    this._applyCounter += 1;

    // 1. Configure DRS & initial pixel ratio scale
    this._applyDRSPolicy(profile, drsOverride);

    // 2. Apply real rendering settings to main-game Renderer
    //    (shadows, shadow distance, texture anisotropy, IBL reflections, fog, camera far, stars)
    this.renderer.applyGraphicsProfile(profile, this._drsScale);

    // 3. Apply real world-system quality levers (without removing any Lagos features!)
    this.systems.traffic?.setGraphicsProfile?.(profile);
    this.systems.missions?.setGraphicsProfile?.(profile);
    this.systems.economy?.setGraphicsProfile?.(profile);
    this.systems.water?.setGraphicsProfile?.(profile);
    this.systems.billboards?.userData?.setQualityInterval?.(profile.billboardVideoIntervalSec);

    if (resetPerf) {
      this.monitor.resetWindow(true);
    }
    return profile;
  }

  _applyDRSPolicy(profile, drsOverride = null) {
    const allowDrs = drsOverride !== null ? Boolean(drsOverride) : this.drsEnabled;
    this._drsMin = profile.drsMinScale;
    this._drsMax = profile.drsMaxScale;
    this._drsSmoothedMs = 16.67;
    this._drsLastStepAt = performance.now();

    if (allowDrs) {
      this._drsScale = Number(profile.drsStartScale.toFixed(2));
    } else {
      this._drsScale = Number(profile.nativeLockedScale.toFixed(2));
    }
    this.renderer.setResolutionScale(this._drsScale);
  }

  _stepDRS(rawFrameMs) {
    if (!this.drsEnabled || this._isBenchmarking) return;
    if (!Number.isFinite(rawFrameMs) || rawFrameMs <= 0 || rawFrameMs > 180) return;

    this._drsSmoothedMs = this._drsSmoothedMs * 0.90 + rawFrameMs * 0.10;
    const now = performance.now();
    if (now - this._drsLastStepAt < this._drsCooldownMs) return;

    // Gentle hysteresis: step down above 23.5ms (~42 FPS), recover below 17.5ms (~57 FPS)
    const highWaterMs = this.capabilities.isMobileLike ? 26.0 : 22.5;
    const lowWaterMs = this.capabilities.isMobileLike ? 18.0 : 16.5;

    let nextScale = this._drsScale;
    if (this._drsSmoothedMs > highWaterMs && this._drsScale > this._drsMin + 0.005) {
      nextScale = Math.max(this._drsMin, Number((this._drsScale - 0.06).toFixed(2)));
    } else if (this._drsSmoothedMs < lowWaterMs && this._drsScale < this._drsMax - 0.005) {
      if (now - this._drsLastStepAt >= 2600) {
        nextScale = Math.min(this._drsMax, Number((this._drsScale + 0.05).toFixed(2)));
      }
    }

    if (Math.abs(nextScale - this._drsScale) >= 0.01) {
      this._drsScale = nextScale;
      this._drsStepCount += 1;
      this._drsLastStepAt = now;
      this.renderer.setResolutionScale(this._drsScale);
    }
  }

  /**
   * Call immediately BEFORE `renderer.render()` each frame:
   * - Updates DRS pixel ratio safely before WebGL draw
   * - Advances throttled shadow-map cadence (`shadowUpdateEveryN`)
   */
  preRender(rawFrameMs) {
    if (this._isBenchmarking) return;
    const active = typeof this.isGameplayActive === 'function' ? this.isGameplayActive() : true;
    if (active && this.drsEnabled) {
      this._stepDRS(rawFrameMs);
    }
    this.renderer.prepareFrameShadows?.();
  }

  /**
   * Call immediately AFTER `renderer.render()` each frame:
   * - Records live frame time & renderer stats into zero-GC ring buffer
   * - Evaluates gradual RECOMMENDED adaptation or severe manual warning
   */
  postRender({ rawFrameMs, cpuUpdateMs = 0 } = {}) {
    if (this._isBenchmarking) return;

    const backing = this.renderer.getBackingResolution?.() || { width: 0, height: 0 };
    const trafficStats = this.systems.traffic?.getGraphicsStats?.() || {
      visibleVehicles: 0,
      visibleNPCs: 0,
    };

    this.monitor.recordFrame(
      this.renderer.webgl,
      rawFrameMs,
      cpuUpdateMs,
      trafficStats.visibleVehicles,
      trafficStats.visibleNPCs,
      trafficStats.visibleNPCs,
      0,
      0,
      this._drsScale,
      this._drsStepCount,
      backing.width,
      backing.height
    );

    const active = typeof this.isGameplayActive === 'function' ? this.isGameplayActive() : true;
    if (!active) return;

    const drsAtFloor = this._drsScale <= this._drsMin + 0.015;
    const directive = this.monitor.evaluateAdaptation({
      mode: this.selectedMode,
      currentTier: this.activeTier,
      dtMs: rawFrameMs,
      drsEnabled: this.drsEnabled,
      drsAtFloor,
    });

    if (directive.action === 'adapt' && this.selectedMode === 'RECOMMENDED') {
      this._applyTierProfile(directive.nextTier, { resetPerf: false });
      this.store.save({ lastDetectedTier: directive.nextTier });
      this._emitState(true);
    } else if (directive.action === 'warn_manual') {
      this.activeWarning = directive;
      this.callbacks.onWarning?.(directive);
      this._emitState(true);
    } else {
      const now = performance.now();
      if (now - this._lastStateEmitAt >= 450) {
        this._emitState(false);
      }
    }
  }

  /**
   * Explicit QA test hook to verify adaptation, recovery, manual-lock safety,
   * tier-differentiated warning thresholds, cooldowns, and "Keep Current"
   * suppression deterministically — always tagged as 'simulated-qa-load'.
   */
  runAdaptationSimulationStep(frameMs, durationMs, nowMsOffset = 0, options = {}) {
    const directive = this.monitor.simulateSustainedFrameTime(frameMs, durationMs, {
      mode: this.selectedMode,
      currentTier: this.activeTier,
      drsEnabled: this.drsEnabled,
      drsAtFloor: true,
      nowMs: performance.now() + nowMsOffset,
      spikeP95Ms: options.spikeP95Ms ?? null,
    });

    if (directive.action === 'adapt' && this.selectedMode === 'RECOMMENDED') {
      this._applyTierProfile(directive.nextTier, { resetPerf: false });
      this.store.save({ lastDetectedTier: directive.nextTier });
      this._emitState(true);
    } else if (directive.action === 'warn_manual') {
      this.activeWarning = directive;
      this.callbacks.onWarning?.(directive);
      this._emitState(true);
    } else {
      this._emitState(true);
    }

    return {
      directive,
      activeTier: this.activeTier,
      selectedMode: this.selectedMode,
      warning: this.activeWarning,
      perf: this.monitor.getSnapshot(),
    };
  }

  _emitState(force = false) {
    const now = performance.now();
    if (!force && now - this._lastStateEmitAt < 350) return;
    this._lastStateEmitAt = now;
    this.callbacks.onChange?.(this.getStateSnapshot());
  }

  getStateSnapshot() {
    const perf = this.monitor.getSnapshot();
    const backing = this.renderer.getBackingResolution?.() || { width: 0, height: 0 };
    const rendererLive = this.renderer.getGraphicsDiagnostics?.() || {};
    const trafficStats = this.systems.traffic?.getGraphicsStats?.() || {};
    const waterStats = this.systems.water?.getGraphicsStats?.() || {};

    return {
      selectedMode: this.selectedMode,
      modeInfo: MAIN_GAME_MODE_META[this.selectedMode] || MAIN_GAME_MODE_META.RECOMMENDED,
      activeTier: this.activeTier,
      detectedTier: this.detectedTier,
      activeProfile: { ...this.activeProfile },
      drsEnabled: this.drsEnabled,
      drsScale: this._drsScale,
      drsStepCount: this._drsStepCount,
      backingWidth: backing.width,
      backingHeight: backing.height,
      rendererLive,
      trafficStats,
      waterStats,
      isBenchmarking: this._isBenchmarking,
      storageAvailable: this.store.storageAvailable,
      restoredFromStorage: Boolean(this.restoredFromStorage),
      capabilities: this.capabilities,
      staticEval: this.staticEval,
      benchmark: this.benchmarkResult,
      recommendation: this.recommendationDetails,
      warning: this.activeWarning,
      warningPolicy: this.monitor.getWarningPolicy(),
      perf,
      applyCounter: this._applyCounter,
      viewportW: window.innerWidth,
      viewportH: window.innerHeight,
    };
  }
}
