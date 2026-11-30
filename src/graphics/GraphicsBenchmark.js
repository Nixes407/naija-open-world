/**
 * GraphicsBenchmark.js — Lightweight Non-Blocking Lagos Scene Benchmark
 * ---------------------------------------------------------------------------
 * Measures real rendering performance using the ALREADY-LOADED Lagos Mainland
 * scene (Ojuelegba Underbridge, instanced vehicles, rigged + proxy NPCs, roads
 * and buildings) across a short non-blocking rAF window (~10 measured frames,
 * ~180–350ms on normal devices, hard-capped at 900ms on slow/software devices)
 * so it NEVER freezes the app or creates a long loading delay.
 *
 * Combines measured scene frame-time with static hardware capabilities to pick
 * the initial RECOMMENDED profile (LOW, MEDIUM, or HIGH) conservatively.
 */

const SIMULATED_BENCH_TIMINGS = Object.freeze({
  low: { medianMs: 42.5, p95Ms: 56.0, avgMs: 44.2, cpuAvgMs: 2.1, label: 'Simulated Entry-Level Device' },
  mid: { medianMs: 22.8, p95Ms: 31.4, avgMs: 23.6, cpuAvgMs: 1.4, label: 'Simulated Mid-Range Device' },
  high: { medianMs: 13.4, p95Ms: 17.8, avgMs: 13.9, cpuAvgMs: 0.9, label: 'Simulated High-Capability Device' },
  restricted: { medianMs: 24.5, p95Ms: 33.8, avgMs: 25.4, cpuAvgMs: 1.5, label: 'Simulated Restricted-API Device' },
});

function sortNumbers(arr) {
  return [...arr].sort((a, b) => a - b);
}

/**
 * Runs a brief, non-blocking live-scene benchmark over `measureFrames` frames.
 *
 * @param {object} ctx
 * @param {Function} ctx.stepAndRender - (dtSec) => { cpuMs, drawCalls, triangles }
 * @param {number} [ctx.warmupFrames=2]
 * @param {number} [ctx.measureFrames=10]
 * @param {number} [ctx.maxDurationMs=900] - hard cap so slow devices never stall!
 * @param {string|null} [ctx.simulationPreset=null] - optional QA simulation preset
 * @param {Function|null} [ctx.onProgress=null]
 */
export async function runLagosSceneBenchmark({
  stepAndRender,
  warmupFrames = 2,
  measureFrames = 10,
  maxDurationMs = 750,
  simulationPreset = null,
  onProgress = null,
}) {
  const simKey = simulationPreset ? String(simulationPreset).toLowerCase() : null;
  const startedAt = performance.now();

  const frameSamples = [];
  const cpuSamples = [];
  let lastDrawCalls = 0;
  let lastTriangles = 0;

  await new Promise((resolve) => {
    let totalFrames = 0;
    let effectiveWarmup = warmupFrames;
    let lastTs = performance.now();

    const step = () => {
      const ts = performance.now();
      const elapsed = Math.max(0.5, ts - lastTs);
      lastTs = ts;
      const dt = Math.min(0.05, Math.max(0.004, elapsed / 1000));

      const frameStart = performance.now();
      const frameInfo = stepAndRender(dt) || {};
      const renderWallMs = performance.now() - frameStart;
      lastDrawCalls = frameInfo.drawCalls ?? lastDrawCalls;
      lastTriangles = frameInfo.triangles ?? lastTriangles;

      totalFrames++;
      const wallElapsed = performance.now() - startedAt;

      // On severely constrained / software GPUs, avoid multi-frame GPU queue stalls
      if (totalFrames === 1 && (elapsed > 150 || renderWallMs > 150 || wallElapsed > 250)) {
        effectiveWarmup = 1;
      }

      if (totalFrames > effectiveWarmup || (totalFrames >= 2 && wallElapsed >= maxDurationMs)) {
        frameSamples.push(Math.max(elapsed, renderWallMs));
        cpuSamples.push(frameInfo.cpuMs ?? 0);
      }

      const progress = Math.min(1, Math.max(frameSamples.length / measureFrames, wallElapsed / maxDurationMs));
      onProgress?.(progress);

      if (
        frameSamples.length >= measureFrames ||
        (frameSamples.length >= 2 && wallElapsed >= maxDurationMs) ||
        (frameSamples.length >= 1 && wallElapsed >= maxDurationMs)
      ) {
        resolve();
        return;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  const durationMs = Math.round(performance.now() - startedAt);
  const sorted = sortNumbers(frameSamples.length ? frameSamples : [33.3]);
  const liveMedianMs = Number(sorted[Math.floor(sorted.length * 0.5)].toFixed(1));
  const liveP95Ms = Number(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))].toFixed(1));
  const liveAvgMs = Number((sorted.reduce((a, b) => a + b, 0) / sorted.length).toFixed(1));
  const liveCpuAvgMs = cpuSamples.length
    ? Number((cpuSamples.reduce((a, b) => a + b, 0) / cpuSamples.length).toFixed(2))
    : 0;

  if (simKey && SIMULATED_BENCH_TIMINGS[simKey]) {
    const sim = SIMULATED_BENCH_TIMINGS[simKey];
    return {
      source: 'simulated-device-benchmark',
      simulated: true,
      simulationPreset: simKey,
      framesMeasured: frameSamples.length,
      durationMs,
      medianMs: sim.medianMs,
      p95Ms: sim.p95Ms,
      avgMs: sim.avgMs,
      estimatedFps: Math.round(1000 / Math.max(sim.medianMs, 1)),
      cpuAvgMs: sim.cpuAvgMs,
      drawCalls: lastDrawCalls,
      triangles: lastTriangles,
      rawHostMedianMs: liveMedianMs,
    };
  }

  return {
    source: 'live-lagos-scene-benchmark',
    simulated: false,
    simulationPreset: null,
    framesMeasured: frameSamples.length,
    durationMs,
    medianMs: liveMedianMs,
    p95Ms: liveP95Ms,
    avgMs: liveAvgMs,
    estimatedFps: Math.min(120, Math.max(1, Math.round(1000 / Math.max(liveMedianMs, 1)))),
    cpuAvgMs: liveCpuAvgMs,
    drawCalls: lastDrawCalls,
    triangles: lastTriangles,
  };
}

/**
 * Combines real Lagos scene benchmark results with static hardware capability
 * evaluation to choose the safest initial RECOMMENDED profile.
 */
export function evaluateRecommendedTier(capabilities, staticEval, benchResult) {
  const reasons = [...(staticEval?.reasons || [])];
  const medianMs = benchResult?.medianMs ?? 33.3;
  const p95Ms = benchResult?.p95Ms ?? 45.0;
  const staticScore = staticEval?.staticScore ?? 35;

  // Software WebGL (unless explicitly running a QA simulation override) always stays LOW
  if (capabilities.isSoftwareRenderer && !capabilities.simulated) {
    reasons.push(`Software WebGL rasterizer (${medianMs}ms median) -> LOW`);
    return { tier: 'LOW', reasons, basis: 'software-guard' };
  }

  // Real benchmark timings carry primary weight, bounded by static hardware caps
  let benchTier = 'LOW';
  if (medianMs <= 18.5 && p95Ms <= 25.0) benchTier = 'HIGH';
  else if (medianMs <= 29.0 && p95Ms <= 40.0) benchTier = 'MEDIUM';
  else benchTier = 'LOW';

  reasons.push(`Lagos scene benchmark: ${medianMs}ms median / ${p95Ms}ms P95 (~${benchResult.estimatedFps} FPS) -> ${benchTier}`);

  let finalTier = benchTier;

  // Conservative guardrails when hardware telemetry is restricted or entry-level
  if (capabilities.deviceMemoryGB !== null && capabilities.deviceMemoryGB <= 3 && finalTier !== 'LOW') {
    finalTier = 'LOW';
    reasons.push(`Capped to LOW due to ${capabilities.deviceMemoryGB} GB device memory`);
  } else if (capabilities.hardwareInfoRestricted && finalTier === 'HIGH') {
    finalTier = 'MEDIUM';
    reasons.push('Capped to MEDIUM conservatively because browser hardware telemetry is restricted');
  } else if (finalTier === 'HIGH' && staticScore < 65) {
    finalTier = 'MEDIUM';
    reasons.push(`Static hardware score (${staticScore}/100) moderated HIGH -> MEDIUM`);
  } else if (finalTier === 'MEDIUM' && staticScore < 32) {
    finalTier = 'LOW';
    reasons.push(`Static hardware score (${staticScore}/100) moderated MEDIUM -> LOW`);
  }

  return {
    tier: finalTier,
    benchTier,
    staticTier: staticEval?.suggestedTier || 'LOW',
    reasons,
    basis: benchResult.simulated ? 'simulated-benchmark+capabilities' : 'live-benchmark+capabilities',
  };
}
