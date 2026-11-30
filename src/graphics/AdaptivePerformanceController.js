/**
 * AdaptivePerformanceController.js — Zero-GC Sustained Frame-Time Monitor & Anti-Oscillation Adapter
 * ---------------------------------------------------------------------------
 * Monitors gameplay using stable frame-time percentiles (P50 / P95 / 1% Low)
 * in pre-allocated Float32Array(120) ring buffers (zero per-frame heap allocations!).
 *
 * Behavior by mode:
 *  - RECOMMENDED: enables gradual 1-tier adaptation (HIGH <-> MEDIUM <-> LOW)
 *    guarded by sustained duration thresholds, hysteresis, cooldowns, post-drop
 *    upgrade locks, and an anti-oscillation switch budget.
 *  - LOW / MEDIUM / HIGH (Manual): NEVER switches quality tier automatically!
 *    Emits a helpful warning when sustained frame times remain degraded so the
 *    player stays in full control.
 */

import { QUALITY_TIER_ORDER } from './GraphicsProfiles.js';

const RING_SIZE = 120;

export default class AdaptivePerformanceController {
  constructor(config = {}) {
    this.downgradeP50Ms = config.downgradeP50Ms ?? 31.0;     // sustained >31ms (~<32 FPS)
    this.downgradeP95Ms = config.downgradeP95Ms ?? 45.0;     // severe spikes
    this.downgradeHoldMs = config.downgradeHoldMs ?? 3500;   // must persist 3.5s

    this.upgradeP50Ms = config.upgradeP50Ms ?? 17.5;         // clean headroom (~>57 FPS)
    this.upgradeP95Ms = config.upgradeP95Ms ?? 24.5;
    this.upgradeHoldMs = config.upgradeHoldMs ?? 8000;       // must persist 8.0s

    this.cooldownMs = config.cooldownMs ?? 12000;            // 12s min gap between tier shifts
    this.postDowngradeLockMs = config.postDowngradeLockMs ?? 18000; // anti-oscillation lock
    this.maxSwitchesPerWindow = config.maxSwitchesPerWindow ?? 3;   // max 3 auto shifts / 2 min
    this.switchWindowMs = config.switchWindowMs ?? 120000;

    this.manualWarnP50Ms = config.manualWarnP50Ms ?? 38.0;   // warn manual HIGH/MED user
    this.manualWarnHoldMs = config.manualWarnHoldMs ?? 4500;

    // Pre-allocated typed ring buffers -> ZERO per-frame garbage collection!
    this._frameRing = new Float32Array(RING_SIZE);
    this._cpuRing = new Float32Array(RING_SIZE);
    this._sortScratch = new Float32Array(RING_SIZE);
    this._ringIdx = 0;
    this._ringCount = 0;
    this._lastCalcAt = 0;

    // Adaptation state
    this._degradedMs = 0;
    this._headroomMs = 0;
    this._manualWarnMs = 0;
    this._lastSwitchAt = 0;
    this._lastDowngradeAt = 0;
    this._switchTimestamps = [];
    this._manualWarningEmittedForTier = null;

    this.state = {
      status: 'Monitoring',
      oscillationLocked: false,
      autoSwitchCount: 0,
      lastAdaptationReason: null,
      cooldownRemainingMs: 0,
    };

    this.metrics = {
      fps: 0,
      avgFps: 0,
      low1PctFps: 0,
      frameMs: 0,
      p50Ms: 0,
      p95Ms: 0,
      maxMs: 0,
      jitterMs: 0,
      cpuMs: 0,
      avgCpuMs: 0,
      drawCalls: 0,
      peakDrawCalls: 0,
      triangles: 0,
      geometries: 0,
      textures: 0,
      jsHeapUsedMB: null,
      jsHeapLimitMB: null,
      activeVehicles: 0,
      visibleNPCs: 0,
      riggedNPCs: 0,
      proxyNPCs: 0,
      occludedQuadrants: 0,
      backingWidth: 0,
      backingHeight: 0,
      drsScale: 1.0,
      drsSteps: 0,
      samples: 0,
    };
  }

  resetWindow(clearAdaptationTimers = false) {
    this._ringIdx = 0;
    this._ringCount = 0;
    this.metrics.peakDrawCalls = 0;
    this.metrics.samples = 0;
    this._degradedMs = 0;
    this._headroomMs = 0;
    this._manualWarnMs = 0;
    if (clearAdaptationTimers) {
      this._manualWarningEmittedForTier = null;
      this.state.status = 'Monitoring';
    }
  }

  recordFrame(
    renderer,
    rawFrameMs,
    cpuMs,
    activeVehicles,
    visibleNPCs,
    riggedNPCs,
    proxyNPCs,
    occludedQuadrants,
    drsScale,
    drsSteps,
    backingW,
    backingH
  ) {
    const safeMs = rawFrameMs > 0 && rawFrameMs < 2500 ? rawFrameMs : 16.67;
    this._frameRing[this._ringIdx] = safeMs;
    this._cpuRing[this._ringIdx] = cpuMs;
    this._ringIdx = (this._ringIdx + 1) % RING_SIZE;
    if (this._ringCount < RING_SIZE) this._ringCount++;

    const m = this.metrics;
    m.frameMs = safeMs;
    m.cpuMs = cpuMs;
    m.activeVehicles = activeVehicles;
    m.visibleNPCs = visibleNPCs;
    m.riggedNPCs = riggedNPCs;
    m.proxyNPCs = proxyNPCs;
    m.occludedQuadrants = occludedQuadrants;
    m.drsScale = drsScale;
    m.drsSteps = drsSteps;
    m.backingWidth = backingW;
    m.backingHeight = backingH;
    m.samples = this._ringCount;

    const info = renderer?.info;
    if (info) {
      const dc = info.render?.calls ?? 0;
      m.drawCalls = dc;
      if (dc > m.peakDrawCalls) m.peakDrawCalls = dc;
      m.triangles = info.render?.triangles ?? 0;
      m.geometries = info.memory?.geometries ?? 0;
      m.textures = info.memory?.textures ?? 0;
    }

    const now = performance.now();
    if (this._ringCount <= 4 || now - this._lastCalcAt >= 250) {
      this._lastCalcAt = now;
      this._recomputeStats();
    }
  }

  _recomputeStats() {
    const n = this._ringCount;
    if (n === 0) return;

    let sumF = 0;
    let sumC = 0;
    let maxF = 0;
    for (let i = 0; i < n; i++) {
      const f = this._frameRing[i];
      this._sortScratch[i] = f;
      sumF += f;
      sumC += this._cpuRing[i];
      if (f > maxF) maxF = f;
    }

    // In-place insertion sort on pre-allocated Float32Array (zero GC!)
    const arr = this._sortScratch;
    for (let i = 1; i < n; i++) {
      const key = arr[i];
      let j = i - 1;
      while (j >= 0 && arr[j] > key) {
        arr[j + 1] = arr[j];
        j--;
      }
      arr[j + 1] = key;
    }

    const avgMs = sumF / n;
    const p50 = arr[Math.floor(n * 0.50)];
    const p95 = arr[Math.min(n - 1, Math.floor(n * 0.95))];
    const p99 = arr[Math.min(n - 1, Math.floor(n * 0.99))];

    let varSum = 0;
    for (let i = 0; i < n; i++) {
      const d = this._frameRing[i] - avgMs;
      varSum += d * d;
    }

    const m = this.metrics;
    m.fps = Math.min(120, Math.max(1, Math.round(1000 / Math.max(m.frameMs, 1))));
    m.avgFps = Math.min(120, Math.max(1, Math.round(1000 / Math.max(avgMs, 1))));
    m.low1PctFps = Math.min(120, Math.max(1, Math.round(1000 / Math.max(p99, 1))));
    m.p50Ms = Number(p50.toFixed(1));
    m.p95Ms = Number(p95.toFixed(1));
    m.maxMs = Number(maxF.toFixed(1));
    m.jitterMs = Number(Math.sqrt(varSum / n).toFixed(1));
    m.avgCpuMs = Number((sumC / n).toFixed(2));

    if (typeof performance !== 'undefined' && performance.memory) {
      m.jsHeapUsedMB = Number((performance.memory.usedJSHeapSize / 1048576).toFixed(1));
      m.jsHeapLimitMB = Number((performance.memory.jsHeapSizeLimit / 1048576).toFixed(0));
    }
  }

  /**
   * Evaluates sustained frame pacing and returns an explicit action directive:
   *  - `{ action: 'none' }`
   *  - `{ action: 'adapt', nextTier, direction, reason }` (ONLY when mode === 'RECOMMENDED')
   *  - `{ action: 'warn_manual', currentTier, suggestedTier, reason }` (ONLY when manual tier struggles)
   */
  evaluateAdaptation({ mode, currentTier, dtMs, drsEnabled, drsAtFloor, nowMs = performance.now() }) {
    if (this._ringCount < 16) {
      this.state.status = 'Warming up';
      return { action: 'none' };
    }

    const p50 = this.metrics.p50Ms;
    const p95 = this.metrics.p95Ms;
    const tierIdx = QUALITY_TIER_ORDER.indexOf(currentTier);

    // ── MANUAL MODE: Strictly NEVER switch tiers; only issue helpful warning if struggling ──
    if (mode !== 'RECOMMENDED') {
      this._degradedMs = 0;
      this._headroomMs = 0;
      this.state.status = `Manual (${currentTier} locked)`;
      this.state.cooldownRemainingMs = 0;

      if (tierIdx > 0 && p50 > this.manualWarnP50Ms) {
        this._manualWarnMs += dtMs;
        if (this._manualWarnMs >= this.manualWarnHoldMs && this._manualWarningEmittedForTier !== currentTier) {
          this._manualWarningEmittedForTier = currentTier;
          const lowerTier = QUALITY_TIER_ORDER[tierIdx - 1];
          return {
            action: 'warn_manual',
            currentTier,
            suggestedTier: lowerTier,
            reason: `Sustained frame time ${p50}ms (~${this.metrics.avgFps} FPS) on manual ${currentTier}.`,
          };
        }
      } else if (p50 < this.manualWarnP50Ms * 0.82) {
        this._manualWarnMs = Math.max(0, this._manualWarnMs - dtMs * 2);
      }
      return { action: 'none' };
    }

    // ── RECOMMENDED MODE: Gradual 1-tier adaptation with hysteresis + anti-oscillation ──
    // Prune expired switch history
    while (this._switchTimestamps.length && nowMs - this._switchTimestamps[0] > this.switchWindowMs) {
      this._switchTimestamps.shift();
    }

    const sinceSwitch = nowMs - this._lastSwitchAt;
    if (this._lastSwitchAt > 0 && sinceSwitch < this.cooldownMs) {
      this.state.cooldownRemainingMs = Math.round(this.cooldownMs - sinceSwitch);
      this.state.status = `Cooldown (${(this.state.cooldownRemainingMs / 1000).toFixed(0)}s)`;
      return { action: 'none' };
    }
    this.state.cooldownRemainingMs = 0;

    if (this._switchTimestamps.length >= this.maxSwitchesPerWindow) {
      this.state.oscillationLocked = true;
      this.state.status = 'Stabilized (anti-oscillation)';
      return { action: 'none' };
    }
    this.state.oscillationLocked = false;

    const isDegraded = p50 > this.downgradeP50Ms || p95 > this.downgradeP95Ms;
    const hasHeadroom = p50 < this.upgradeP50Ms && p95 < this.upgradeP95Ms;

    // 1. Sustained Degradation -> Step down gradually by 1 tier
    if (isDegraded && tierIdx > 0) {
      // If DRS is enabled and hasn't reached its floor yet, let DRS absorb brief spikes first (2x slower tier-drop hold)
      const paceFactor = drsEnabled && !drsAtFloor ? 0.5 : 1.0;
      this._degradedMs += dtMs * paceFactor;
      this._headroomMs = 0;
      this.state.status = `High load (${(this._degradedMs / 1000).toFixed(1)}s)`;

      if (this._degradedMs >= this.downgradeHoldMs) {
        const nextTier = QUALITY_TIER_ORDER[tierIdx - 1];
        this._degradedMs = 0;
        this._headroomMs = 0;
        this._lastSwitchAt = nowMs;
        this._lastDowngradeAt = nowMs;
        this._switchTimestamps.push(nowMs);
        this.state.autoSwitchCount++;
        const reason = `Sustained load (P50 ${p50}ms / P95 ${p95}ms) -> stepped down ${currentTier} → ${nextTier}`;
        this.state.lastAdaptationReason = reason;
        this.state.status = `Adapted → ${nextTier}`;
        return { action: 'adapt', direction: 'down', nextTier, reason };
      }
      return { action: 'none' };
    }

    // 2. Sustained Headroom -> Recover gradually by 1 tier (blocked during post-downgrade lock!)
    if (hasHeadroom && tierIdx < QUALITY_TIER_ORDER.length - 1) {
      const sinceDown = nowMs - this._lastDowngradeAt;
      if (this._lastDowngradeAt > 0 && sinceDown < this.postDowngradeLockMs) {
        this._headroomMs = 0;
        this.state.status = 'Hold (post-drop lock)';
        return { action: 'none' };
      }
      this._headroomMs += dtMs;
      this._degradedMs = 0;
      this.state.status = `Headroom (${(this._headroomMs / 1000).toFixed(1)}s)`;

      if (this._headroomMs >= this.upgradeHoldMs) {
        const nextTier = QUALITY_TIER_ORDER[tierIdx + 1];
        this._headroomMs = 0;
        this._degradedMs = 0;
        this._lastSwitchAt = nowMs;
        this._switchTimestamps.push(nowMs);
        this.state.autoSwitchCount++;
        const reason = `Sustained headroom (P50 ${p50}ms / P95 ${p95}ms) -> recovered ${currentTier} → ${nextTier}`;
        this.state.lastAdaptationReason = reason;
        this.state.status = `Recovered → ${nextTier}`;
        return { action: 'adapt', direction: 'up', nextTier, reason };
      }
      return { action: 'none' };
    }

    // Comfort zone — decay timers smoothly (hysteresis!)
    this._degradedMs = Math.max(0, this._degradedMs - dtMs * 1.5);
    this._headroomMs = Math.max(0, this._headroomMs - dtMs * 1.5);
    this.state.status = 'Steady';
    return { action: 'none' };
  }

  /**
   * Explicit QA verification helper to test sustained adaptation, recovery,
   * manual warning, and anti-oscillation logic deterministically.
   */
  simulateSustainedFrameTime(frameMs, durationMs, ctx) {
    // Inject a realistic frame count for `durationMs` so sustained recovery flushes stale ring samples
    const sampleCount = Math.min(RING_SIZE, Math.max(40, Math.round(durationMs / Math.max(frameMs, 8))));
    for (let i = 0; i < sampleCount; i++) {
      this._frameRing[this._ringIdx] = frameMs;
      this._cpuRing[this._ringIdx] = 1.2;
      this._ringIdx = (this._ringIdx + 1) % RING_SIZE;
      if (this._ringCount < RING_SIZE) this._ringCount++;
    }
    this._recomputeStats();
    return this.evaluateAdaptation({
      ...ctx,
      dtMs: durationMs,
    });
  }

  getSnapshot() {
    return {
      ...this.metrics,
      adaptation: { ...this.state },
    };
  }
}
