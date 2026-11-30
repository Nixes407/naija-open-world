/**
 * PerformanceMonitor.js (Phase 2A)
 * ---------------------------------------------------------------------------
 * Tracks live FPS, rolling average FPS, CPU frame submit time, draw calls,
 * rendered triangles, GPU geometry/texture allocations, visible NPCs, visible
 * vehicles, and initial load latency for acceptance testing.
 */
export default class PerformanceMonitor {
  constructor() {
    this.startTime = performance.now();
    this.loadTimeMs = 0;
    this._frames = 0;
    this._lastWindowAt = performance.now();
    this._fpsHistory = [];
    this.currentFps = 0;
    this.avgFps = 0;
    this.lastFrameMs = 0;
    this.metrics = {
      backend: 'WebGL2',
      quality: 'MEDIUM',
      fps: 0,
      avgFps: 0,
      frameMs: 0,
      drawCalls: 0,
      triangles: 0,
      geometries: 0,
      textures: 0,
      visibleNPCs: 0,
      totalNPCs: 0,
      visibleVehicles: 0,
      totalVehicles: 0,
      activeLodCounts: { lod0: 0, lod1: 0, lod2: 0 },
      loadTimeMs: 0,
    };
  }

  markLoaded() {
    this.loadTimeMs = Math.round(performance.now() - this.startTime);
    this.metrics.loadTimeMs = this.loadTimeMs;
  }

  recordFrame(renderer, frameMs, extras = {}) {
    this.lastFrameMs = frameMs;
    this._frames++;
    const now = performance.now();
    if (now - this._lastWindowAt >= 450) {
      this.currentFps = Math.round((this._frames * 1000) / (now - this._lastWindowAt));
      this._fpsHistory.push(this.currentFps);
      if (this._fpsHistory.length > 20) this._fpsHistory.shift();
      this.avgFps = Math.round(
        this._fpsHistory.reduce((a, b) => a + b, 0) / this._fpsHistory.length
      );
      this._frames = 0;
      this._lastWindowAt = now;
    }

    const info = renderer?.info;
    this.metrics = {
      ...this.metrics,
      fps: this.currentFps,
      avgFps: this.avgFps || this.currentFps,
      frameMs: Number(frameMs.toFixed(2)),
      drawCalls: info?.render?.calls ?? 0,
      triangles: info?.render?.triangles ?? 0,
      geometries: info?.memory?.geometries ?? 0,
      textures: info?.memory?.textures ?? 0,
      loadTimeMs: this.loadTimeMs,
      ...extras,
    };
  }

  getSnapshot() {
    return { ...this.metrics };
  }
}
