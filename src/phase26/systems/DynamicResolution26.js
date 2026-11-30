/**
 * DynamicResolution26.js (Phase 2.6 — Hysteresis Dynamic Resolution Scaling for Android)
 * ---------------------------------------------------------------------------
 * Smoothly adapts the WebGL2 backing framebuffer resolution (`setPixelRatio`)
 * to protect frame-time consistency during heavy Lagos traffic / Ojuelegba
 * overdraw views — WITHOUT per-frame oscillation or GC spikes:
 *
 *  - Zero heap allocations per frame (uses fixed Float32Array(32) ring buffer).
 *  - Only steps scale down after sustained over-budget frames (`cooldown >= 1.6s`)
 *    and only steps back up after sustained comfortable headroom (`cooldown >= 2.8s`).
 *  - Respects user-selected FPS target (`60 FPS` -> 16.7ms budget, `30 FPS` -> 33.3ms).
 */

export default class DynamicResolution26 {
  constructor(renderer) {
    this.renderer = renderer;
    this.enabled = true;
    this.currentScale = 0.78;
    this.minScale = 0.60;
    this.maxScale = 0.92;
    this.nativeDpr = Math.min(window.devicePixelRatio || 1, 2.5);

    this._ring = new Float32Array(32);
    this._idx = 0;
    this._count = 0;
    this._lastAdjustAt = 0;
    this._overStreak = 0;
    this._underStreak = 0;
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

  update(frameMs, fpsCap = 0) {
    if (!this.enabled) return false;
    // Ignore software-rasterizer single huge frame spikes (>250ms) during tab switch
    if (frameMs <= 0 || frameMs > 250) return false;

    this._ring[this._idx] = frameMs;
    this._idx = (this._idx + 1) & 31;
    if (this._count < 32) this._count++;
    if (this._count < 16) return false;

    // Fast average without allocating any arrays
    let sum = 0;
    for (let i = 0; i < this._count; i++) sum += this._ring[i];
    const avgMs = sum / this._count;

    // Target budget: 16.7ms for 60Hz, 33.3ms for Steady 30Hz
    const targetMs = fpsCap === 30 ? 33.3 : 17.5;
    const highThreshold = targetMs * 1.18; // e.g. >20.6ms at 60Hz, >39.3ms at 30Hz
    const lowThreshold = targetMs * 0.72;  // e.g. <12.6ms at 60Hz, <24.0ms at 30Hz

    const now = performance.now();
    if (avgMs > highThreshold) {
      this._overStreak++;
      this._underStreak = 0;
      if (this._overStreak >= 18 && now - this._lastAdjustAt >= 1600 && this.currentScale > this.minScale + 0.005) {
        this.currentScale = Math.max(this.minScale, Number((this.currentScale - 0.06).toFixed(2)));
        this._overStreak = 0;
        this._lastAdjustAt = now;
        this.applyScale();
        return true;
      }
    } else if (avgMs < lowThreshold) {
      this._underStreak++;
      this._overStreak = 0;
      if (this._underStreak >= 42 && now - this._lastAdjustAt >= 2800 && this.currentScale < this.maxScale - 0.005) {
        this.currentScale = Math.min(this.maxScale, Number((this.currentScale + 0.05).toFixed(2)));
        this._underStreak = 0;
        this._lastAdjustAt = now;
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
}
