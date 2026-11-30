/**
 * DynamicResolution261.js (Phase 2.6.1 — Fast-Drop / Smooth-Recover Asymmetric DRS)
 * ---------------------------------------------------------------------------
 * Upgraded from Phase 2.6 based on real Android testing:
 *  - Phase 2.6 stepped down too slowly (1.6s cooldown × -0.06 -> >6s to respond
 *    when entering heavy Ojuelegba traffic).
 *  - Phase 2.6.1 uses asymmetric hysteresis:
 *      * FAST PROTECTIVE DROP: triggers after just 8 consecutive over-budget
 *        frames (700ms cooldown) with a proportional drop step (-0.08 normal,
 *        -0.12 if severe >1.5x over budget) to catch GPU spikes BEFORE FPS
 *        crashes into the 20s!
 *      * PATIENT SMOOTH RECOVERY: requires 48 comfortable under-budget frames
 *        and 3.2s cooldown (+0.04 step) so scale NEVER oscillates/flickers.
 *  - Always called BEFORE `renderer.render()` so backing-buffer resizes NEVER
 *    produce a black frame flash!
 *  - Zero per-frame heap allocations (`Float32Array(24)` ring buffer).
 */

const DRS_RING = 24;

export default class DynamicResolution261 {
  constructor(renderer) {
    this.renderer = renderer;
    this.enabled = true;
    this.currentScale = 0.90;
    this.minScale = 0.62;
    this.maxScale = 1.10;
    this.nativeDpr = Math.min(window.devicePixelRatio || 1, 2.5);

    this._ring = new Float32Array(DRS_RING);
    this._idx = 0;
    this._count = 0;
    this._lastAdjustAt = 0;
    this._overStreak = 0;
    this._underStreak = 0;
    this._stepCount = 0;
    this._backingW = window.innerWidth;
    this._backingH = window.innerHeight;
  }

  configureForPreset(preset) {
    this.nativeDpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.minScale = preset.drsMinScale;
    this.maxScale = Math.min(preset.drsMaxScale, this.nativeDpr);
    this.currentScale = Math.max(this.minScale, Math.min(preset.drsStartScale, this.maxScale));
    this._resetWindow();
    this.applyScale();
  }

  setEnabled(flag) {
    this.enabled = !!flag;
    this._resetWindow();
  }

  _resetWindow() {
    this._idx = 0;
    this._count = 0;
    this._overStreak = 0;
    this._underStreak = 0;
    this._lastAdjustAt = performance.now();
  }

  applyScale() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(this.currentScale);
    this.renderer.setSize(w, h, false);
    this._backingW = Math.round(w * this.currentScale);
    this._backingH = Math.round(h * this.currentScale);
  }

  update(rawFrameMs, fpsCap = 0) {
    if (!this.enabled) return false;
    if (rawFrameMs <= 0 || rawFrameMs > 2500) return false;

    this._ring[this._idx] = rawFrameMs;
    this._idx = (this._idx + 1) % DRS_RING;
    if (this._count < DRS_RING) this._count++;
    if (this._count < 8) return false;

    // Average recent 12 frames for crisp reaction without single-frame twitch
    const sampleN = this._count < 12 ? this._count : 12;
    let sum = 0;
    for (let i = 0; i < sampleN; i++) {
      const p = (this._idx - 1 - i + DRS_RING) % DRS_RING;
      sum += this._ring[p];
    }
    const avgMs = sum / sampleN;

    // Target budget: 16.7ms for Auto 60Hz (drop > 20.5ms), 33.3ms for Steady 30Hz (drop > 36.5ms)
    const targetMs = fpsCap === 30 ? 33.3 : 17.2;
    const highThreshold = fpsCap === 30 ? 36.5 : 20.5;
    const severeThreshold = fpsCap === 30 ? 45.0 : 28.0;
    const lowThreshold = targetMs * 0.74;

    const now = performance.now();
    if (avgMs > highThreshold) {
      this._overStreak++;
      this._underStreak = 0;
      if (this._overStreak >= 8 && now - this._lastAdjustAt >= 700 && this.currentScale > this.minScale + 0.005) {
        const dropStep = avgMs > severeThreshold ? 0.12 : 0.08;
        this.currentScale = Math.max(this.minScale, Number((this.currentScale - dropStep).toFixed(2)));
        this._overStreak = 0;
        this._lastAdjustAt = now;
        this._stepCount++;
        this.applyScale();
        return true;
      }
    } else if (avgMs < lowThreshold) {
      this._underStreak++;
      this._overStreak = 0;
      if (this._underStreak >= 48 && now - this._lastAdjustAt >= 3200 && this.currentScale < this.maxScale - 0.005) {
        this.currentScale = Math.min(this.maxScale, Number((this.currentScale + 0.04).toFixed(2)));
        this._underStreak = 0;
        this._lastAdjustAt = now;
        this._stepCount++;
        this.applyScale();
        return true;
      }
    } else {
      this._overStreak = 0;
      this._underStreak = 0;
    }
    return false;
  }

  getBackingWidth() { return this._backingW; }
  getBackingHeight() { return this._backingH; }
  getStepCount() { return this._stepCount; }
}
