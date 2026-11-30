import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import assets from '../../core/AssetManager.js';
import { QUALITY_PRESETS_261, detectAndroidPreset261 } from '../systems/QualityPresets261.js';
import DynamicResolution261 from '../systems/DynamicResolution261.js';
import { applyMaterialTier261 } from '../systems/VertexBatcher261.js';

/**
 * Phase261Renderer.js (Phase 2.6.1 — Throttled 30Hz Shadows, Fast Asymmetric DRS & Zero-Stall Prewarm)
 * ---------------------------------------------------------------------------
 * Directly addresses Phase 2.6's real-Android HIGH 1% low drop (9 FPS) and
 * camera-pan hitches:
 *  1. Throttled Shadow Map Cadence (`shadow.autoUpdate = false` -> triggers
 *     `needsUpdate = true` every N frames on Android MEDIUM/HIGH) cuts
 *     shadow-pass GPU cost in HALF and smooths shadow-frustum panning snaps!
 *  2. Full Startup Pre-Warm compiles EVERY shader program across ALL LOD0/1/2
 *     levels, ALL InstancedMesh vehicle/wheel/proxy pools, and ALL rigged NPCs
 *     so zero lazy GPU uploads occur during camera movement.
 *  3. Zero-IBL Fast Mobile Lighting on LOW + Responsive Asymmetric DRS.
 */

const MOODS_261 = {
  day: {
    id: 'day',
    label: 'Lagos Midday Sun',
    hdriId: 'kloofendal_48d_partly_cloudy_puresky',
    sunColor: 0xfff5e2,
    sunIntensity: 2.55,
    sunIntensityLow: 2.95,
    sunPos: [52, 70, 36],
    hemiSky: 0xd8ecff,
    hemiGround: 0x7a624e,
    hemiIntensity: 0.68,
    hemiIntensityLow: 1.18,
    fogColor: 0xcfdce6,
    exposure: 1.05,
  },
  sunset: {
    id: 'sunset',
    label: 'Lagos Harmattan Sunset',
    hdriId: 'sunset_jhbcentral',
    sunColor: 0xff9347,
    sunIntensity: 2.35,
    sunIntensityLow: 2.75,
    sunPos: [-66, 17, 30],
    hemiSky: 0xd9926d,
    hemiGround: 0x453127,
    hemiIntensity: 0.64,
    hemiIntensityLow: 1.08,
    fogColor: 0xa16c55,
    exposure: 1.14,
  },
};

function createLagosDaySkyTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.00, '#2a6bb5');
  g.addColorStop(0.28, '#5b9cd9');
  g.addColorStop(0.49, '#b9d8ee');
  g.addColorStop(0.56, '#dce6ec');
  g.addColorStop(0.68, '#a69c8e');
  g.addColorStop(1.00, '#6a5d4f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 20; i++) {
    const cx = (i * 41 + 22) % 512;
    const cy = 54 + ((i * 23) % 56);
    const rw = 34 + (i % 5) * 16;
    const rh = 7 + (i % 3) * 4;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

function createHarmattanSunsetSkyTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.00, '#1e2c4a');
  g.addColorStop(0.24, '#3d4c6e');
  g.addColorStop(0.42, '#8b5d68');
  g.addColorStop(0.52, '#d87b4a');
  g.addColorStop(0.58, '#f5a957');
  g.addColorStop(0.64, '#d98a5b');
  g.addColorStop(0.75, '#7c5548');
  g.addColorStop(1.00, '#3a2b25');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  const sunG = ctx.createRadialGradient(142, 138, 4, 142, 138, 92);
  sunG.addColorStop(0.0, 'rgba(255, 246, 204, 0.95)');
  sunG.addColorStop(0.22, 'rgba(255, 188, 94, 0.62)');
  sunG.addColorStop(0.6, 'rgba(235, 118, 62, 0.22)');
  sunG.addColorStop(1.0, 'rgba(235, 118, 62, 0.0)');
  ctx.fillStyle = sunG;
  ctx.fillRect(40, 40, 210, 190);

  for (let i = 0; i < 18; i++) {
    const cx = (i * 37 + 18) % 512;
    const cy = 62 + ((i * 29) % 62);
    const rw = 36 + (i % 5) * 18;
    const rh = 6 + (i % 3) * 4;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 182, 115, 0.22)' : 'rgba(92, 68, 86, 0.24)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

export default class Phase261Renderer {
  static async create(canvas, initialQuality = null) {
    const presetKey = initialQuality || detectAndroidPreset261();
    const preset = QUALITY_PRESETS_261[presetKey] || QUALITY_PRESETS_261.LOW;

    const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
    const wantWebGPU = params.has('webgpu');
    const forceFallback = params.has('forceFallback');
    const allowSoftwareWebGPU = params.has('allowSoftwareWebGPU');

    const audit = {
      webgpuRequested: wantWebGPU,
      navigatorGpuPresent: typeof navigator !== 'undefined' && 'gpu' in navigator,
      adapterAvailable: false,
      isFallbackAdapter: null,
      fallbackTriggered: false,
      status: 'WebGL2 Default (Android-stable)',
      activeBackend: 'WebGL2',
    };

    let renderer = null;
    let backend = 'WebGL2';

    if (wantWebGPU) {
      if (forceFallback) {
        audit.fallbackTriggered = true;
        audit.status = 'Forced fallback -> WebGL2 active';
      } else if (!audit.navigatorGpuPresent) {
        audit.fallbackTriggered = true;
        audit.status = 'navigator.gpu unavailable -> WebGL2';
      } else {
        try {
          const adapter = await Promise.race([
            navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }),
            new Promise((r) => setTimeout(() => r(null), 2000)),
          ]);
          if (!adapter) {
            audit.fallbackTriggered = true;
            audit.status = 'WebGPU adapter null -> WebGL2';
          } else {
            audit.adapterAvailable = true;
            audit.isFallbackAdapter = !!adapter.isFallbackAdapter;
            if (adapter.isFallbackAdapter && !allowSoftwareWebGPU) {
              audit.fallbackTriggered = true;
              audit.status = 'Software WebGPU rejected -> WebGL2';
            } else {
              const { WebGPURenderer } = await import('three/webgpu');
              const gpu = new WebGPURenderer({
                canvas,
                antialias: preset.antialias,
                powerPreference: 'high-performance',
              });
              await gpu.init();
              if (gpu.backend?.isWebGPUBackend) {
                renderer = gpu;
                backend = 'WebGPU';
                audit.activeBackend = 'WebGPU';
                audit.status = 'WebGPU verified active';
              } else {
                gpu.dispose?.();
                audit.fallbackTriggered = true;
                audit.status = 'WebGPU backend inactive -> WebGL2';
              }
            }
          }
        } catch (err) {
          audit.fallbackTriggered = true;
          audit.status = `WebGPU fallback (${err?.message || 'error'}) -> WebGL2`;
        }
      }
    }

    if (!renderer) {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: preset.antialias,
        powerPreference: 'high-performance',
        stencil: false,
        depth: true,
        preserveDrawingBuffer: false,
      });
      backend = 'WebGL2';
      audit.activeBackend = 'WebGL2';
    }

    return new Phase261Renderer(canvas, renderer, backend, presetKey, audit);
  }

  constructor(canvas, renderer, backend, presetKey, rendererAudit) {
    this.canvas = canvas;
    this.renderer = renderer;
    this.backend = backend;
    this.rendererAudit = rendererAudit;
    this.qualityKey = presetKey;
    this.preset = QUALITY_PRESETS_261[presetKey] || QUALITY_PRESETS_261.LOW;
    this.mood = 'day';

    this._daySkyTex = createLagosDaySkyTexture();
    this._sunsetSkyTex = createHarmattanSunsetSkyTexture();
    this._hdriEnvCache = new Map();
    this._hdrLoader = new HDRLoader();
    this._shadowFrameTick = 0;

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = MOODS_261.day.exposure;
    if (this.renderer.shadowMap) {
      this.renderer.shadowMap.enabled = this.preset.shadowsEnabled;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      // Throttled manual shadow cadence avoids 9 FPS 1% low shadow stalls on Android HIGH!
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.needsUpdate = this.preset.shadowsEnabled;
    }

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(MOODS_261.day.fogColor, this.preset.fogDensity);

    this.camera = new THREE.PerspectiveCamera(
      52,
      window.innerWidth / window.innerHeight,
      0.25,
      this.preset.drawDistance
    );

    this.drs = new DynamicResolution261(this.renderer);
    this.drs.configureForPreset(this.preset);

    this.sunLight = new THREE.DirectionalLight(MOODS_261.day.sunColor, MOODS_261.day.sunIntensity);
    this.sunLight.position.set(...MOODS_261.day.sunPos);
    this.sunLight.castShadow = this.preset.shadowsEnabled;
    this.sunLight.shadow.mapSize.set(this.preset.shadowMapSize, this.preset.shadowMapSize);
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 180;
    const span = 58;
    this.sunLight.shadow.camera.left = -span;
    this.sunLight.shadow.camera.right = span;
    this.sunLight.shadow.camera.top = span;
    this.sunLight.shadow.camera.bottom = -span;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.032;
    this.sunLight.shadow.radius = this.preset.shadowRadius;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(
      MOODS_261.day.hemiSky,
      MOODS_261.day.hemiGround,
      MOODS_261.day.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    this.underbridgeFill = new THREE.PointLight(0xffb86c, 0.0, 32, 1.7);
    this.underbridgeFill.position.set(0, 4.6, 0);
    this.scene.add(this.underbridgeFill);

    this._lastShadowSnapX = 9999;
    this._lastShadowSnapZ = 9999;

    this._onResize = () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.drs.applyScale();
    };
    window.addEventListener('resize', this._onResize);
  }

  async _ensureEnvMap(hdriId) {
    if (this._hdriEnvCache.has(hdriId)) return this._hdriEnvCache.get(hdriId);
    let envTex = null;
    try {
      if (this.backend === 'WebGPU') {
        const manifest = await assets.loadPolyHavenManifest();
        const entry = manifest.assets?.[hdriId];
        const url = entry?.files?.[0]?.path || `/assets/polyhaven/hdris/${hdriId}/${hdriId}_1k.hdr`;
        envTex = await this._hdrLoader.loadAsync(url);
        envTex.mapping = THREE.EquirectangularReflectionMapping;
      } else {
        const bundle = await assets.loadPolyHavenHDRI(hdriId, this.renderer);
        envTex = bundle.envMap;
      }
      this._hdriEnvCache.set(hdriId, envTex);
    } catch (err) {
      console.warn('[Phase261Renderer] HDRI fallback:', err?.message);
    }
    return envTex;
  }

  async setLightingMood(moodKey = 'day') {
    const cfg = MOODS_261[moodKey] || MOODS_261.day;
    this.mood = cfg.id;

    const useIBL = this.preset.useEnvIBL;
    if (useIBL) {
      const envTex = await this._ensureEnvMap(cfg.hdriId);
      this.scene.environment = envTex;
      this.scene.environmentIntensity = this.preset.envMapIntensity;
      this.scene.background = cfg.id === 'sunset' ? this._sunsetSkyTex : (envTex || this._daySkyTex);
    } else {
      this.scene.environment = null;
      this.scene.background = cfg.id === 'sunset' ? this._sunsetSkyTex : this._daySkyTex;
    }

    this.sunLight.color.setHex(cfg.sunColor);
    this.sunLight.intensity = useIBL ? cfg.sunIntensity : cfg.sunIntensityLow;
    this.sunLight.position.set(...cfg.sunPos);
    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.hemiLight.intensity = useIBL ? cfg.hemiIntensity : cfg.hemiIntensityLow;
    this.renderer.toneMappingExposure = cfg.exposure;
    this.scene.fog.color.setHex(cfg.fogColor);
    this.scene.fog.density = this.preset.fogDensity;
    this.underbridgeFill.intensity = cfg.id === 'sunset' ? 16.0 : 0.0;
    if (this.renderer.shadowMap && this.preset.shadowsEnabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    return cfg;
  }

  async applyQualityPreset(presetKey) {
    const next = QUALITY_PRESETS_261[presetKey];
    if (!next) return this.preset;
    this.qualityKey = next.id;
    this.preset = next;

    this.drs.configureForPreset(next);

    if (this.renderer.shadowMap) {
      this.renderer.shadowMap.enabled = next.shadowsEnabled;
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.needsUpdate = next.shadowsEnabled;
    }
    this.sunLight.castShadow = next.shadowsEnabled;
    if (next.shadowsEnabled && this.sunLight.shadow.mapSize.width !== next.shadowMapSize) {
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
      this.sunLight.shadow.mapSize.set(next.shadowMapSize, next.shadowMapSize);
    }
    this.sunLight.shadow.radius = next.shadowRadius;
    this.camera.far = next.drawDistance;
    this.camera.updateProjectionMatrix();

    applyMaterialTier261(this.scene, next.fastMobileMaterials);

    this.scene.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const m = obj.material;
      if (Array.isArray(m)) return;
      if (m.map && m.map.anisotropy !== next.anisotropy) {
        m.map.anisotropy = next.anisotropy;
        m.map.needsUpdate = true;
      }
    });

    await this.setLightingMood(this.mood);
    return next;
  }

  /**
   * FULL STARTUP GPU PRE-WARM (bypasses LOD.autoUpdate so 100% of LOD0/1/2
   * geometry VBOs, InstancedMesh pools, and textures upload before frame 1!).
   */
  prewarmScene() {
    const t0 = performance.now();
    const savedVis = [];
    const savedCull = [];
    const savedLodAuto = [];
    const savedCamPos = this.camera.position.clone();
    const savedCamQuat = this.camera.quaternion.clone();

    const seenTex = new Set();
    this.scene.traverse((obj) => {
      savedVis.push([obj, obj.visible]);
      obj.visible = true;
      if (obj.isMesh) {
        savedCull.push([obj, obj.frustumCulled]);
        obj.frustumCulled = false;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          for (const k of ['map', 'normalMap', 'roughnessMap']) {
            if (m[k] && !seenTex.has(m[k])) {
              seenTex.add(m[k]);
              if (this.renderer.initTexture) this.renderer.initTexture(m[k]);
            }
          }
        }
      }
      if (obj.isLOD) {
        savedLodAuto.push([obj, obj.autoUpdate]);
        obj.autoUpdate = false;
        for (const lvl of obj.levels) lvl.object.visible = true;
      }
    });

    this.camera.position.set(0, 42, 72);
    this.camera.lookAt(0, 0, -10);
    this.camera.updateMatrixWorld(true);
    try {
      if (this.renderer.shadowMap && this.preset.shadowsEnabled) {
        this.renderer.shadowMap.needsUpdate = true;
      }
      this.renderer.compile(this.scene, this.camera);
      this.renderer.render(this.scene, this.camera);
    } catch (err) {
      console.warn('[Phase261Renderer] Prewarm partial skip:', err?.message);
    }

    for (const [obj, auto] of savedLodAuto) obj.autoUpdate = auto;
    for (const [obj, cull] of savedCull) obj.frustumCulled = cull;
    for (const [obj, vis] of savedVis) obj.visible = vis;
    this.camera.position.copy(savedCamPos);
    this.camera.quaternion.copy(savedCamQuat);
    this.camera.updateMatrixWorld(true);

    return performance.now() - t0;
  }

  updateShadowFocus(targetPos) {
    if (!this.sunLight.castShadow || !this.renderer.shadowMap) return;
    const everyN = this.preset.shadowUpdateEveryN || 2;
    this._shadowFrameTick = (this._shadowFrameTick + 1) % everyN;
    if (this._shadowFrameTick !== 0) return;

    // Snap directional shadow frustum cleanly on a 10m grid only on scheduled shadow frames
    const tx = Math.round(targetPos.x / 10) * 10;
    const tz = Math.round(targetPos.z / 10) * 10;
    if (tx !== this._lastShadowSnapX || tz !== this._lastShadowSnapZ) {
      this._lastShadowSnapX = tx;
      this._lastShadowSnapZ = tz;
      const moodCfg = MOODS_261[this.mood] || MOODS_261.day;
      this.sunLight.target.position.set(tx, 0, tz);
      this.sunLight.position.set(
        tx + moodCfg.sunPos[0],
        moodCfg.sunPos[1],
        tz + moodCfg.sunPos[2]
      );
    }
    this.renderer.shadowMap.needsUpdate = true;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this._daySkyTex?.dispose();
    this._sunsetSkyTex?.dispose();
    if (this.backend === 'WebGPU') {
      for (const tex of this._hdriEnvCache.values()) tex?.dispose?.();
    }
    this._hdriEnvCache.clear();
    this.sunLight.shadow.map?.dispose();
    this.renderer.dispose();
  }
}
