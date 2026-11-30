/**
 * PerformanceMonitor25.js (Phase 2.5 — Honest Real-Device Android Diagnostic Telemetry)
 * ---------------------------------------------------------------------------
 * Collects live rendering & hardware metrics using ONLY verified browser APIs.
 * Never fabricates GPU VRAM or GPU frame-time numbers when the browser hides them.
 */
export default class PerformanceMonitor25 {
  constructor() {
    this.startTime = performance.now();
    this.loadTimeMs = 0;
    this._frames = 0;
    this._lastWindowAt = performance.now();
    this._fpsSamples = [];
    this._frameMsSamples = [];

    this.gpuHardware = {
      vendor: 'Unavailable',
      renderer: 'Unavailable',
      timerQuerySupported: false,
    };

    this.metrics = {
      backend: 'WebGL2',
      webgpuStatus: 'Not requested (WebGL2 default)',
      quality: 'MEDIUM',
      fps: 0,
      avgFps: 0,
      low1PctFps: 0,
      frameMs: 0,
      avgFrameMs: 0,
      drawCalls: 0,
      triangles: 0,
      geometries: 0,
      textures: 0,
      activeVehicles: 0,
      culledVehicles: 0,
      totalVehicles: 0,
      visibleNPCs: 0,
      animatedNPCs: 0,
      totalNPCs: 0,
      lod0: 0,
      lod1: 0,
      lod2: 0,
      loadTimeMs: 0,
      // Real browser memory & device specs (null when not exposed — never invented!)
      jsHeapUsedMB: null,
      jsHeapTotalMB: null,
      jsHeapLimitMB: null,
      deviceMemoryGB: typeof navigator !== 'undefined' && navigator.deviceMemory ? navigator.deviceMemory : null,
      cpuCores: typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : null,
      gpuMemoryExposed: false,
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      dpr: Number((window.devicePixelRatio || 1).toFixed(2)),
      orientation: window.innerWidth >= window.innerHeight ? 'Landscape' : 'Portrait',
    };
  }

  probeWebGLHardware(renderer) {
    try {
      const gl = renderer?.getContext?.();
      if (!gl) return;
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        this.gpuHardware.vendor = gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || 'Unknown';
        this.gpuHardware.renderer = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || 'Unknown';
      } else {
        this.gpuHardware.vendor = gl.getParameter(gl.VENDOR) || 'Restricted';
        this.gpuHardware.renderer = gl.getParameter(gl.RENDERER) || 'Restricted';
      }
      this.gpuHardware.timerQuerySupported = !!gl.getExtension('EXT_disjoint_timer_query_webgl2');
    } catch {
      // Leave honest 'Unavailable' fallback
    }
  }

  markLoaded() {
    this.loadTimeMs = Math.round(performance.now() - this.startTime);
    this.metrics.loadTimeMs = this.loadTimeMs;
  }

  recordFrame(renderer, frameMs, extras = {}) {
    this._frames++;
    this._frameMsSamples.push(frameMs);
    if (this._frameMsSamples.length > 60) this._frameMsSamples.shift();

    const now = performance.now();
    if (now - this._lastWindowAt >= 400) {
      const curFps = Math.round((this._frames * 1000) / (now - this._lastWindowAt));
      this._fpsSamples.push(curFps);
      if (this._fpsSamples.length > 30) this._fpsSamples.shift();
      this.metrics.fps = curFps;
      this.metrics.avgFps = Math.round(
        this._fpsSamples.reduce((a, b) => a + b, 0) / this._fpsSamples.length
      );
      const sorted = [...this._fpsSamples].sort((a, b) => a - b);
      this.metrics.low1PctFps = sorted[0] ?? curFps;
      this._frames = 0;
      this._lastWindowAt = now;
    }

    const avgMs = this._frameMsSamples.reduce((a, b) => a + b, 0) / this._frameMsSamples.length;
    if (this._fpsSamples.length === 0 && avgMs > 0) {
      const est = Math.min(120, Math.max(1, Math.round(1000 / avgMs)));
      this.metrics.fps = est;
      this.metrics.avgFps = est;
      this.metrics.low1PctFps = est;
    }

    // Honest Chromium JS heap readout (null on browsers that do not expose performance.memory)
    let jsHeapUsedMB = null;
    let jsHeapTotalMB = null;
    let jsHeapLimitMB = null;
    if (typeof performance !== 'undefined' && performance.memory) {
      jsHeapUsedMB = Number((performance.memory.usedJSHeapSize / 1048576).toFixed(1));
      jsHeapTotalMB = Number((performance.memory.totalJSHeapSize / 1048576).toFixed(1));
      jsHeapLimitMB = Number((performance.memory.jsHeapSizeLimit / 1048576).toFixed(0));
    }

    const info = renderer?.info;
    this.metrics = {
      ...this.metrics,
      frameMs: Number(frameMs.toFixed(2)),
      avgFrameMs: Number(avgMs.toFixed(2)),
      drawCalls: info?.render?.calls ?? 0,
      triangles: info?.render?.triangles ?? 0,
      geometries: info?.memory?.geometries ?? 0,
      textures: info?.memory?.textures ?? 0,
      loadTimeMs: this.loadTimeMs,
      jsHeapUsedMB,
      jsHeapTotalMB,
      jsHeapLimitMB,
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      dpr: Number((window.devicePixelRatio || 1).toFixed(2)),
      orientation: window.innerWidth >= window.innerHeight ? 'Landscape' : 'Portrait',
      gpuVendor: this.gpuHardware.vendor,
      gpuRenderer: this.gpuHardware.renderer,
      gpuTimerQuerySupported: this.gpuHardware.timerQuerySupported,
      ...extras,
    };
  }

  getSnapshot() {
    return { ...this.metrics };
  }
}
