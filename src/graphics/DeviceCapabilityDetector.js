/**
 * DeviceCapabilityDetector.js — Honest Multi-Signal Hardware & Graphics Capability Probing
 * ---------------------------------------------------------------------------
 * Inspects real browser and WebGL capabilities WITHOUT relying exclusively on
 * user-agent strings or device names, and WITHOUT fabricating missing values.
 *
 * Unavailable or privacy-restricted browser values are explicitly stored as `null`
 * (never `0`), and `restrictedFields` records every hidden capability so both
 * the scoring engine (conservative fallback) and the Diagnostics UI stay truthful.
 *
 * Also supports explicit, clearly-flagged QA simulation overrides (`simulationPreset`:
 * 'low' | 'mid' | 'high' | 'restricted') for automated verification across device tiers.
 */

const SOFTWARE_RENDERER_RE = /swiftshader|llvmpipe|softpipe|software|microsoft basic render|mesa offscreen|angle.*warp/i;

function safeGetParam(gl, pname) {
  try {
    const v = gl.getParameter(pname);
    return v === undefined ? null : v;
  } catch {
    return null;
  }
}

function detectFormFactor() {
  if (typeof window === 'undefined') return { formFactor: 'desktop', isTouchCapable: false, isMobileLike: false };
  const hasCoarse = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const maxTouch = typeof navigator !== 'undefined' && typeof navigator.maxTouchPoints === 'number'
    ? navigator.maxTouchPoints
    : 0;
  const isTouchCapable = hasCoarse || maxTouch > 0 || 'ontouchstart' in window;
  const minDim = Math.min(window.innerWidth || 0, window.innerHeight || 0);
  const maxDim = Math.max(window.innerWidth || 0, window.innerHeight || 0);

  let formFactor = 'desktop';
  if (isTouchCapable) {
    if (minDim <= 560 && maxDim <= 960) formFactor = 'phone';
    else if (minDim <= 1024) formFactor = 'tablet';
  }
  const isMobileLike = formFactor === 'phone' || formFactor === 'tablet';
  return { formFactor, isTouchCapable, isMobileLike };
}

/**
 * Inspects real browser + active WebGL context capabilities.
 * @param {THREE.WebGLRenderer|null} renderer
 * @param {object} [options]
 * @param {'low'|'mid'|'high'|'restricted'|null} [options.simulationPreset=null]
 */
export function detectDeviceCapabilities(renderer = null, options = {}) {
  const sim = options.simulationPreset ? String(options.simulationPreset).toLowerCase() : null;
  const form = detectFormFactor();

  let gl = null;
  try {
    gl = renderer?.getContext?.() || null;
  } catch {
    gl = null;
  }

  let webglVersion = 'Unavailable';
  if (gl) {
    if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
      webglVersion = 'WebGL2';
    } else {
      webglVersion = 'WebGL1';
    }
  }

  // Hardware concurrency & device memory — null when hidden (never fabricated!)
  const cpuCores = typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency > 0
    ? navigator.hardwareConcurrency
    : null;
  const deviceMemoryGB = typeof navigator !== 'undefined' && typeof navigator.deviceMemory === 'number' && navigator.deviceMemory > 0
    ? navigator.deviceMemory
    : null;

  // GPU vendor & renderer
  let gpuVendor = null;
  let gpuRenderer = null;
  let unmaskedAvailable = false;
  if (gl) {
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const uv = gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL);
        const ur = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
        if (uv && typeof uv === 'string') { gpuVendor = uv; unmaskedAvailable = true; }
        if (ur && typeof ur === 'string') { gpuRenderer = ur; unmaskedAvailable = true; }
      }
    } catch { /* privacy restricted */ }

    if (!gpuVendor) {
      const v = safeGetParam(gl, gl.VENDOR);
      if (typeof v === 'string' && v.trim()) gpuVendor = v.trim();
    }
    if (!gpuRenderer) {
      const r = safeGetParam(gl, gl.RENDERER);
      if (typeof r === 'string' && r.trim()) gpuRenderer = r.trim();
    }
  }

  // GL limits
  const maxTextureSize = gl ? safeGetParam(gl, gl.MAX_TEXTURE_SIZE) : null;
  const maxRenderbufferSize = gl ? safeGetParam(gl, gl.MAX_RENDERBUFFER_SIZE) : null;
  const rawVp = gl ? safeGetParam(gl, gl.MAX_VIEWPORT_DIMS) : null;
  const maxViewportDims = rawVp && rawVp.length >= 2 ? [Number(rawVp[0]), Number(rawVp[1])] : null;
  const maxTextureUnits = gl ? safeGetParam(gl, gl.MAX_TEXTURE_IMAGE_UNITS) : null;

  // Extensions
  let supportedExtensions = [];
  let maxAnisotropy = null;
  const extFlags = {
    anisotropic: false,
    floatTextures: false,
    colorBufferFloat: false,
    instancing: webglVersion === 'WebGL2',
    vao: webglVersion === 'WebGL2',
    compressedEtc2: false,
    compressedAstc: false,
    compressedS3tc: false,
    timerQuery: false,
  };

  if (gl) {
    try {
      supportedExtensions = gl.getSupportedExtensions() || [];
    } catch {
      supportedExtensions = [];
    }
    const extSet = new Set(supportedExtensions);
    const anisoExt =
      gl.getExtension('EXT_texture_filter_anisotropic') ||
      gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic') ||
      gl.getExtension('MOZ_EXT_texture_filter_anisotropic');
    if (anisoExt) {
      extFlags.anisotropic = true;
      const maxA = safeGetParam(gl, anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
      if (typeof maxA === 'number' && maxA >= 1) maxAnisotropy = maxA;
    }
    extFlags.floatTextures = webglVersion === 'WebGL2' || extSet.has('OES_texture_float');
    extFlags.colorBufferFloat = extSet.has('EXT_color_buffer_float') || extSet.has('EXT_color_buffer_half_float');
    extFlags.instancing = webglVersion === 'WebGL2' || extSet.has('ANGLE_instanced_arrays');
    extFlags.vao = webglVersion === 'WebGL2' || extSet.has('OES_vertex_array_object');
    extFlags.compressedEtc2 = extSet.has('WEBGL_compressed_texture_etc');
    extFlags.compressedAstc = extSet.has('WEBGL_compressed_texture_astc');
    extFlags.compressedS3tc = extSet.has('WEBGL_compressed_texture_s3tc');
    extFlags.timerQuery = extSet.has('EXT_disjoint_timer_query_webgl2') || extSet.has('EXT_disjoint_timer_query');
  }

  const dpr = typeof window !== 'undefined' && typeof window.devicePixelRatio === 'number'
    ? Number(window.devicePixelRatio.toFixed(2))
    : 1;
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 0;
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 0;
  const screenWidth = typeof screen !== 'undefined' && screen.width ? screen.width : null;
  const screenHeight = typeof screen !== 'undefined' && screen.height ? screen.height : null;

  const caps = {
    simulated: false,
    simulationPreset: null,
    cpuCores,
    deviceMemoryGB,
    webglVersion,
    gpuVendor,
    gpuRenderer,
    unmaskedAvailable,
    isSoftwareRenderer: Boolean(gpuRenderer && SOFTWARE_RENDERER_RE.test(gpuRenderer)),
    maxTextureSize: typeof maxTextureSize === 'number' ? maxTextureSize : null,
    maxRenderbufferSize: typeof maxRenderbufferSize === 'number' ? maxRenderbufferSize : null,
    maxViewportDims,
    maxTextureUnits: typeof maxTextureUnits === 'number' ? maxTextureUnits : null,
    maxAnisotropy,
    extensionCount: supportedExtensions.length,
    extensions: extFlags,
    devicePixelRatio: dpr,
    viewportWidth,
    viewportHeight,
    screenWidth,
    screenHeight,
    effectivePixels: Math.round(viewportWidth * dpr * viewportHeight * dpr),
    formFactor: form.formFactor,
    isTouchCapable: form.isTouchCapable,
    isMobileLike: form.isMobileLike,
    restrictedFields: [],
    hardwareInfoRestricted: false,
  };

  // Explicit QA simulation presets (clearly marked simulated: true!)
  if (sim === 'low') {
    Object.assign(caps, {
      simulated: true,
      simulationPreset: 'low',
      cpuCores: 4,
      deviceMemoryGB: 2,
      webglVersion: 'WebGL2',
      gpuVendor: 'Simulated Entry Mobile GPU',
      gpuRenderer: 'Simulated Entry-Level Mobile GPU (QA)',
      isSoftwareRenderer: false,
      maxTextureSize: 4096,
      maxRenderbufferSize: 4096,
      maxViewportDims: [4096, 4096],
      maxTextureUnits: 16,
      maxAnisotropy: 2,
      formFactor: 'phone',
      isTouchCapable: true,
      isMobileLike: true,
    });
  } else if (sim === 'mid') {
    Object.assign(caps, {
      simulated: true,
      simulationPreset: 'mid',
      cpuCores: 8,
      deviceMemoryGB: 6,
      webglVersion: 'WebGL2',
      gpuVendor: 'Simulated Mid-Range GPU',
      gpuRenderer: 'Simulated Mid-Range Mobile/Tablet GPU (QA)',
      isSoftwareRenderer: false,
      maxTextureSize: 8192,
      maxRenderbufferSize: 8192,
      maxViewportDims: [8192, 8192],
      maxTextureUnits: 16,
      maxAnisotropy: 8,
      formFactor: 'phone',
      isTouchCapable: true,
      isMobileLike: true,
    });
  } else if (sim === 'high') {
    Object.assign(caps, {
      simulated: true,
      simulationPreset: 'high',
      cpuCores: 12,
      deviceMemoryGB: 16,
      webglVersion: 'WebGL2',
      gpuVendor: 'Simulated High-Capability GPU',
      gpuRenderer: 'Simulated Flagship / Desktop GPU (QA)',
      isSoftwareRenderer: false,
      maxTextureSize: 16384,
      maxRenderbufferSize: 16384,
      maxViewportDims: [16384, 16384],
      maxTextureUnits: 32,
      maxAnisotropy: 16,
      formFactor: 'desktop',
      isTouchCapable: false,
      isMobileLike: false,
    });
  } else if (sim === 'restricted') {
    Object.assign(caps, {
      simulated: true,
      simulationPreset: 'restricted',
      cpuCores: null,
      deviceMemoryGB: null,
      gpuVendor: null,
      gpuRenderer: null,
      unmaskedAvailable: false,
      isSoftwareRenderer: false,
      maxTextureSize: null,
      maxRenderbufferSize: null,
      maxViewportDims: null,
      maxAnisotropy: null,
    });
  }

  // Truthfully record any unavailable / restricted hardware telemetry fields
  const restricted = [];
  if (caps.cpuCores === null) restricted.push('cpuCores');
  if (caps.deviceMemoryGB === null) restricted.push('deviceMemoryGB');
  if (!caps.gpuRenderer) restricted.push('gpuRenderer');
  if (caps.maxTextureSize === null) restricted.push('maxTextureSize');
  if (caps.maxViewportDims === null) restricted.push('maxViewportDims');
  caps.restrictedFields = restricted;
  caps.hardwareInfoRestricted = restricted.length > 0;

  return caps;
}

/**
 * Computes a transparent, multi-signal static hardware capability assessment.
 * Uses conservative fallback whenever browser hardware signals are restricted
 * or software rendering is detected.
 */
export function evaluateStaticCapabilities(caps) {
  const reasons = [];
  let knownSignals = 0;
  let score = 0;
  const maxPossible = 100;

  // 1. WebGL generation (weight 20)
  if (caps.webglVersion === 'WebGL2') {
    score += 20;
    knownSignals++;
  } else if (caps.webglVersion === 'WebGL1') {
    score += 6;
    knownSignals++;
    reasons.push('WebGL1 context (no WebGL2)');
  } else {
    reasons.push('WebGL context unavailable');
  }

  // 2. CPU hardware concurrency (weight 20; conservative 8/20 if restricted)
  if (caps.cpuCores !== null) {
    knownSignals++;
    if (caps.cpuCores >= 10) score += 20;
    else if (caps.cpuCores >= 8) score += 16;
    else if (caps.cpuCores >= 6) score += 12;
    else if (caps.cpuCores >= 4) score += 7;
    else score += 2;
  } else {
    score += 8;
    reasons.push('CPU core count restricted');
  }

  // 3. Exposed Device Memory (weight 22; conservative 8/22 if restricted)
  if (caps.deviceMemoryGB !== null) {
    knownSignals++;
    if (caps.deviceMemoryGB >= 8) score += 22;
    else if (caps.deviceMemoryGB >= 6) score += 15;
    else if (caps.deviceMemoryGB >= 4) score += 9;
    else score += 2;
  } else {
    score += 8;
    reasons.push('Device memory not exposed');
  }

  // 4. Max Texture & Renderbuffer Limits (weight 18; conservative 7/18 if restricted)
  if (caps.maxTextureSize !== null) {
    knownSignals++;
    if (caps.maxTextureSize >= 16384) score += 18;
    else if (caps.maxTextureSize >= 8192) score += 12;
    else if (caps.maxTextureSize >= 4096) score += 6;
    else score += 1;
  } else {
    score += 7;
    reasons.push('Texture limits restricted');
  }

  // 5. Graphics Extensions & Anisotropy (weight 10; conservative 4/10 if restricted)
  if (caps.maxAnisotropy !== null) {
    knownSignals++;
    let extScore = 0;
    if (caps.maxAnisotropy >= 8) extScore += 5;
    else if (caps.maxAnisotropy >= 4) extScore += 3;
    else extScore += 1;
    if (caps.extensions?.instancing) extScore += 2;
    if (caps.extensions?.floatTextures) extScore += 2;
    if (caps.extensions?.colorBufferFloat) extScore += 1;
    score += Math.min(10, extScore);
  } else {
    score += 4;
  }

  // 6. Viewport / Pixel Load & Form Factor (weight 10)
  if (!caps.isMobileLike) {
    score += 10;
  } else if (caps.formFactor === 'tablet') {
    score += 6;
  } else {
    // High-DPR phone displays have heavy fillrate load -> conservative weighting
    score += caps.effectivePixels > 2200000 ? 3 : 5;
  }

  // Normalized 0..100 score — restricted telemetry never inflates score!
  let normalizedScore = Math.round((score / maxPossible) * 100);
  const restrictedCount = caps.restrictedFields?.length || 0;
  if (restrictedCount >= 3) {
    normalizedScore = Math.min(52, normalizedScore);
  }

  const confidence = knownSignals >= 4 && !caps.hardwareInfoRestricted
    ? 'high'
    : restrictedCount >= 3 || knownSignals < 2
      ? 'conservative'
      : 'medium';

  // Hard conservative guardrails
  if (caps.isSoftwareRenderer) {
    reasons.push('Software WebGL rasterizer detected -> conservative LOW');
    return {
      staticScore: Math.min(25, normalizedScore),
      confidence: 'high',
      suggestedTier: 'LOW',
      conservativeFallback: true,
      reasons,
    };
  }

  if (caps.deviceMemoryGB !== null && caps.deviceMemoryGB <= 3) {
    reasons.push(`Low exposed RAM (${caps.deviceMemoryGB} GB) -> LOW`);
    return {
      staticScore: Math.min(34, normalizedScore),
      confidence,
      suggestedTier: 'LOW',
      conservativeFallback: false,
      reasons,
    };
  }

  // If critical hardware fields are hidden, cap initial static recommendation conservatively
  let suggestedTier = 'LOW';
  let conservativeFallback = false;
  if (confidence === 'conservative') {
    suggestedTier = 'LOW';
    conservativeFallback = true;
    reasons.push('Restricted hardware telemetry -> conservative LOW initial fallback');
  } else if (normalizedScore >= 76 && !caps.hardwareInfoRestricted) {
    suggestedTier = 'HIGH';
  } else if (normalizedScore >= 48) {
    suggestedTier = 'MEDIUM';
  } else {
    suggestedTier = 'LOW';
  }

  return {
    staticScore: normalizedScore,
    confidence,
    suggestedTier,
    conservativeFallback,
    reasons,
  };
}
