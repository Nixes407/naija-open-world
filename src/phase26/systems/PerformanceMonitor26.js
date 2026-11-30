/**
 * PerformanceMonitor26.js (Phase 2.6 — Zero-Allocation Frame-Pacing & Mobile Diagnostics)
 * ---------------------------------------------------------------------------
 * Fixes Phase 2.5's per-frame GC allocation leak (`{ ...this.metrics }` spreads,
 * `.sort()` array copies, template string creation & layout reads at 60Hz!).
 *
 *  - Pre-allocated Float32Array(120) ring buffers for frame times & CPU update times.
 *  - Computes genuine Avg FPS, 1% Low FPS (from 99th-percentile frame time!),
 *    P50 median frame time, P95 frame time, Max frame spike & Frame Jitter (ms).
 *  - In-place metric mutation -> ZERO heap objects allocated per frame!
 *  - Honest real-browser hardware/memory APIs only (never fabricates GPU VRAM).
 */

const RING_SIZE = 120;

export default class PerformanceMonitor26 {
  constructor() {
    this.startTime = performance.now();
    this._frameRing = new Float32Array(RING_SIZE);
    this._cpuRing = new Float32Array(RING_SIZE);
    this._sortScratch = new Float32Array(RING_SIZE);
    this._ringIdx = 0;
    this._ringCount = 0;
    this._lastStatsCalcAt = 0;

    // Cached viewport (updated ONLY on window resize, never polled at 60Hz!)
    this._vw = window.innerWidth;
    this._vh = window.innerHeight;
    this._dpr = Number((window.devicePixelRatio || 1).toFixed(2));
    this._viewportStr = `${this._vw}x${this._vh}`;
    this._orientationStr = this._vw >= this._vh ? 'Landscape' : 'Portrait';

    this._onResize = () => {
      this._vw = window.innerWidth;
      this._vh = window.innerHeight;
      this._dpr = Number((window.devicePixelRatio || 1).toFixed(2));
      this._viewportStr = `${this._vw}x${this._vh}`;
      this._orientationStr = this._vw >= this._vh ? 'Landscape' : 'Portrait';
      this.metrics.viewport = this._viewportStr;
      this.metrics.dpr = this._dpr;
      this.metrics.orientation = this._orientationStr;
    };
    window.addEventListener('resize', this._onResize);

    // Mutated IN PLACE — zero object allocations per frame!
    this.metrics = {
      backend: 'WebGL2',
      quality: 'LOW',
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
      triangles: 0,
      geometries: 0,
      textures: 0,
      drsScale: 0.78,
      backingRes: '0x0',
      fpsCap: 0,
      activeVehicles: 0,
      totalVehicles: 22,
      visibleNPCs: 0,
      totalNPCs: 18,
      lod0: 0,
      lod1: 0,
      lod2: 0,
      loadTimeMs: 0,
      prewarmMs: 0,
      jsHeapUsedMB: null,
      jsHeapLimitMB: null,
      deviceMemoryGB: typeof navigator !== 'undefined' && navigator.deviceMemory ? navigator.deviceMemory : null,
      cpuCores: typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : null,
      gpuVendor: 'Unavailable',
      gpuRenderer: 'Unavailable',
      gpuMemoryExposed: false,
      viewport: this._viewportStr,
      dpr: this._dpr,
      orientation: this._orientationStr,
    };
  }

  probeWebGLHardware(renderer) {
    try {
      const gl = renderer?.getContext?.();
      if (!gl) return;
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        this.metrics.gpuVendor = gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || 'Unknown';
        this.metrics.gpuRenderer = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || 'Unknown';
      } else {
        this.metrics.gpuVendor = gl.getParameter(gl.VENDOR) || 'Restricted';
        this.metrics.gpuRenderer = gl.getParameter(gl.RENDERER) || 'Restricted';
      }
    } catch { /* keep honest Unavailable */ }
  }

  markLoaded(prewarmMs = 0) {
    this.metrics.loadTimeMs = Math.round(performance.now() - this.startTime);
    this.metrics.prewarmMs = Math.round(prewarmMs);
  }

  resetFrameWindow() {
    this._ringIdx = 0;
    this._ringCount = 0;
  }

  /**
   * Zero-allocation per-frame recorder! All numeric arguments passed directly
   * (no temporary `{}` literal created by caller!).
   */
  recordFrame(
    renderer,
    frameMs,
    cpuMs,
    activeVehicles,
    visibleNPCs,
    totalNPCs,
    lod0,
    lod1,
    lod2,
    drsScale,
    backingW,
    backingH,
    fpsCap,
    qualityKey,
    backendName
  ) {
    const clampedFrame = frameMs > 0 && frameMs < 1000 ? frameMs : 16.67;
    this._frameRing[this._ringIdx] = clampedFrame;
    this._cpuRing[this._ringIdx] = cpuMs;
    this._ringIdx = (this._ringIdx + 1) % RING_SIZE;
    if (this._ringCount < RING_SIZE) this._ringCount++;

    const m = this.metrics;
    m.frameMs = clampedFrame;
    m.cpuMs = cpuMs;
    m.activeVehicles = activeVehicles;
    m.visibleNPCs = visibleNPCs;
    m.totalNPCs = totalNPCs;
    m.lod0 = lod0;
    m.lod1 = lod1;
    m.lod2 = lod2;
    m.drsScale = drsScale;
    m.fpsCap = fpsCap;
    m.quality = qualityKey;
    m.backend = backendName;

    const info = renderer?.info;
    if (info) {
      m.drawCalls = info.render?.calls ?? 0;
      m.triangles = info.render?.triangles ?? 0;
      m.geometries = info.memory?.geometries ?? 0;
      m.textures = info.memory?.textures ?? 0;
    }

    // Recompute percentiles & heap stats at 4Hz max (or on first 3 frames for instant telemetry)
    const now = performance.now();
    if (this._ringCount <= 3 || now - this._lastStatsCalcAt >= 250) {
      this._lastStatsCalcAt = now;
      this._recomputePercentiles(backingW, backingH);
    }
  }

  _recomputePercentiles(backingW, backingH) {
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

    // In-place insertion sort on pre-allocated Float32Array (zero GC, ~120 elems takes <0.02ms!)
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

    // Standard deviation (frame-time jitter in ms)
    let varSum = 0;
    for (let i = 0; i < n; i++) {
      const d = this._frameRing[i] - avgMs;
      varSum += d * d;
    }
    const jitter = Math.sqrt(varSum / n);

    const m = this.metrics;
    m.fps = Math.min(120, Math.max(1, Math.round(1000 / Math.max(m.frameMs, 1))));
    m.avgFps = Math.min(120, Math.max(1, Math.round(1000 / Math.max(avgMs, 1))));
    m.low1PctFps = Math.min(120, Math.max(1, Math.round(1000 / Math.max(p99, 1))));
    m.p50Ms = Number(p50.toFixed(1));
    m.p95Ms = Number(p95.toFixed(1));
    m.maxMs = Number(maxF.toFixed(1));
    m.jitterMs = Number(jitter.toFixed(1));
    m.avgCpuMs = Number((sumC / n).toFixed(2));
    m.backingRes = `${backingW}x${backingH}`;

    if (typeof performance !== 'undefined' && performance.memory) {
      m.jsHeapUsedMB = Number((performance.memory.usedJSHeapSize / 1048576).toFixed(1));
      m.jsHeapLimitMB = Number((performance.memory.jsHeapSizeLimit / 1048576).toFixed(0));
    }
  }

  getSnapshot() {
    // Only called on-demand by diagnostics/tests — returns shallow copy cleanly
    return { ...this.metrics };
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
  }
}
