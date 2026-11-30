import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import assets from '../../core/AssetManager.js';
import { QUALITY_PRESETS_25, detectAndroidPreset25 } from '../systems/QualityPresets25.js';

/**
 * Phase25Renderer.js (Phase 2.5 — Audited WebGL2 + Verified WebGPU Fallback + Lagos PBR Sky)
 * ---------------------------------------------------------------------------
 * Fixes every WebGPU & lighting edge case uncovered in our Phase 2 audit:
 *
 *  1. Verified WebGPU Probe (`?webgpu`): checks `navigator.gpu`, rejects slow
 *     software-only fallback adapters by default, tests `requestDevice()`,
 *     records real `adapter.info`, avoids legacy WebGL `PMREMGenerator`
 *     (`ShaderMaterial` incompatibility fixed!), and automatically falls back
 *     to `WebGL2` on any error or when `?forceFallback=1` is passed.
 *  2. Honest `rendererAudit` telemetry exposed to Mobile Diagnostic Mode —
 *     never claims WebGPU is active unless actually verified.
 *  3. Pure Lagos Harmattan Sunset Sky Dome at sunset (using Poly Haven
 *     `sunset_jhbcentral` for rich golden PBR reflections while replacing the
 *     Johannesburg background tower with an authentic dusty Lagos sunset sky!).
 *  4. Real `LOW` shadow-pass elimination (contact shadows take over) for a
 *     dramatic Android GPU draw-call & fillrate win.
 */

const MOODS_25 = {
  day: {
    id: 'day',
    label: 'Lagos Midday Sun',
    hdriId: 'kloofendal_48d_partly_cloudy_puresky',
    sunColor: 0xfff4df,
    sunIntensity: 2.6,
    sunPos: [52, 70, 36],
    hemiSky: 0xd6ebfc,
    hemiGround: 0x735c49,
    hemiIntensity: 0.68,
    fogColor: 0xcfdce6,
    exposure: 1.05,
    bgBlur: 0.02,
  },
  sunset: {
    id: 'sunset',
    label: 'Lagos Harmattan Sunset',
    hdriId: 'sunset_jhbcentral',
    sunColor: 0xff9347,
    sunIntensity: 2.35,
    sunPos: [-66, 17, 30],
    hemiSky: 0xd48e6a,
    hemiGround: 0x3f2d24,
    hemiIntensity: 0.62,
    fogColor: 0xa16c55,
    exposure: 1.14,
    bgBlur: 0.02,
  },
};

function createHarmattanSunsetSkyTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Authentic dusty Lagos Harmattan sunset gradient (deep tropical twilight zenith -> golden coral horizon)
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

  // Soft warm glowing sunset sun halo on the western horizon
  const sunG = ctx.createRadialGradient(142, 138, 4, 142, 138, 92);
  sunG.addColorStop(0.0, 'rgba(255, 246, 204, 0.95)');
  sunG.addColorStop(0.22, 'rgba(255, 188, 94, 0.62)');
  sunG.addColorStop(0.6, 'rgba(235, 118, 62, 0.22)');
  sunG.addColorStop(1.0, 'rgba(235, 118, 62, 0.0)');
  ctx.fillStyle = sunG;
  ctx.fillRect(40, 40, 210, 190);

  // Wispy Lagos coastal evening clouds catching golden underside light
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

export default class Phase25Renderer {
  static async create(canvas, initialQuality = null) {
    const presetKey = initialQuality || detectAndroidPreset25();
    const preset = QUALITY_PRESETS_25[presetKey] || QUALITY_PRESETS_25.MEDIUM;

    const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
    const wantWebGPU = params.has('webgpu');
    const forceFallback = params.has('forceFallback');
    const allowSoftwareWebGPU = params.has('allowSoftwareWebGPU');

    const audit = {
      webgpuRequested: wantWebGPU,
      navigatorGpuPresent: typeof navigator !== 'undefined' && 'gpu' in navigator,
      adapterAvailable: false,
      isFallbackAdapter: null,
      adapterInfo: null,
      fallbackTriggered: false,
      status: 'WebGL2 Default (Android-stable)',
      activeBackend: 'WebGL2',
    };

    let renderer = null;
    let backend = 'WebGL2';

    if (wantWebGPU) {
      if (forceFallback) {
        audit.fallbackTriggered = true;
        audit.status = 'Forced fallback test -> WebGL2 active';
      } else if (!audit.navigatorGpuPresent) {
        audit.fallbackTriggered = true;
        audit.status = 'navigator.gpu unavailable -> fell back to WebGL2';
      } else {
        try {
          const adapter = await Promise.race([
            navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }),
            new Promise((r) => setTimeout(() => r(null), 2000)),
          ]);
          if (!adapter) {
            audit.fallbackTriggered = true;
            audit.status = 'WebGPU adapter null -> fell back to WebGL2';
          } else {
            audit.adapterAvailable = true;
            audit.isFallbackAdapter = !!adapter.isFallbackAdapter;
            try {
              const info = adapter.info || (adapter.requestAdapterInfo ? await adapter.requestAdapterInfo() : null);
              if (info) {
                audit.adapterInfo = {
                  vendor: info.vendor || 'unknown',
                  architecture: info.architecture || 'unknown',
                  device: info.device || 'unknown',
                };
              }
            } catch { /* optional */ }

            if (adapter.isFallbackAdapter && !allowSoftwareWebGPU) {
              audit.fallbackTriggered = true;
              audit.status = 'WebGPU software-only adapter rejected -> fell back to WebGL2';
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
                audit.status = 'WebGPURenderer did not activate WebGPU backend -> fell back to WebGL2';
              }
            }
          }
        } catch (err) {
          audit.fallbackTriggered = true;
          audit.status = `WebGPU init error (${err?.message || 'unknown'}) -> fell back to WebGL2`;
        }
      }
    }

    if (!renderer) {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: preset.antialias,
        powerPreference: 'high-performance',
        stencil: false,
      });
      backend = 'WebGL2';
      audit.activeBackend = 'WebGL2';
    }

    return new Phase25Renderer(canvas, renderer, backend, presetKey, audit);
  }

  constructor(canvas, renderer, backend, presetKey, rendererAudit) {
    this.canvas = canvas;
    this.renderer = renderer;
    this.backend = backend;
    this.rendererAudit = rendererAudit;
    this.qualityKey = presetKey;
    this.preset = QUALITY_PRESETS_25[presetKey] || QUALITY_PRESETS_25.MEDIUM;
    this.mood = 'day';

    this._sunsetSkyTex = createHarmattanSunsetSkyTexture();
    this._rawHdriCache = new Map();
    this._rgbeLoader = new HDRLoader();

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = MOODS_25.day.exposure;
    if (this.renderer.shadowMap) {
      this.renderer.shadowMap.enabled = this.preset.shadowsEnabled;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
    }

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(MOODS_25.day.fogColor, this.preset.fogDensity);

    this.camera = new THREE.PerspectiveCamera(
      52,
      window.innerWidth / window.innerHeight,
      0.2,
      this.preset.drawDistance
    );

    // Primary Lagos Directional Sun
    this.sunLight = new THREE.DirectionalLight(MOODS_25.day.sunColor, MOODS_25.day.sunIntensity);
    this.sunLight.position.set(...MOODS_25.day.sunPos);
    this.sunLight.castShadow = this.preset.shadowsEnabled;
    this.sunLight.shadow.mapSize.set(this.preset.shadowMapSize, this.preset.shadowMapSize);
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 200;
    const span = 68;
    this.sunLight.shadow.camera.left = -span;
    this.sunLight.shadow.camera.right = span;
    this.sunLight.shadow.camera.top = span;
    this.sunLight.shadow.camera.bottom = -span;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.032;
    this.sunLight.shadow.radius = this.preset.shadowRadius;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Humid coastal Lagos sky + warm laterite ground bounce
    this.hemiLight = new THREE.HemisphereLight(
      MOODS_25.day.hemiSky,
      MOODS_25.day.hemiGround,
      MOODS_25.day.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    // Warm underbridge fill light (switches on at golden hour sunset)
    this.underbridgeFill = new THREE.PointLight(0xffb86c, 0.0, 32, 1.7);
    this.underbridgeFill.position.set(0, 4.6, 0);
    this.scene.add(this.underbridgeFill);

    this._applySize();
    this._onResize = () => this._applySize();
    window.addEventListener('resize', this._onResize);
  }

  _applySize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.preset.pixelRatioCap));
    this.renderer.setSize(w, h, false);
  }

  async _loadHdriForActiveBackend(hdriId) {
    // WebGPU path MUST NOT call legacy WebGL THREE.PMREMGenerator (causes ShaderMaterial NodeBuilder error!)
    if (this.backend === 'WebGPU') {
      if (this._rawHdriCache.has(hdriId)) return this._rawHdriCache.get(hdriId);
      const manifest = await assets.loadPolyHavenManifest();
      const entry = manifest.assets?.[hdriId];
      const url = entry?.files?.[0]?.path || `/assets/polyhaven/hdris/${hdriId}/${hdriId}_1k.hdr`;
      const tex = await this._rgbeLoader.loadAsync(url);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      this._rawHdriCache.set(hdriId, tex);
      return tex;
    }

    // WebGL2 path reuses cached Phase 1 PMREM cube-env cleanly
    const bundle = await assets.loadPolyHavenHDRI(hdriId, this.renderer);
    return bundle.envMap;
  }

  async setLightingMood(moodKey = 'day') {
    const cfg = MOODS_25[moodKey] || MOODS_25.day;
    this.mood = cfg.id;

    try {
      const envTex = await this._loadHdriForActiveBackend(cfg.hdriId);
      this.scene.environment = envTex;
      // On sunset, keep golden Poly Haven IBL reflections while displaying our pure Lagos Harmattan sky!
      this.scene.background = cfg.id === 'sunset' ? this._sunsetSkyTex : envTex;
      this.scene.backgroundBlurriness = cfg.id === 'sunset' ? 0.0 : cfg.bgBlur;
      this.scene.environmentIntensity = this.preset.envMapIntensity;
    } catch (err) {
      console.warn('[Phase25Renderer] HDRI load fallback:', err?.message);
      this.scene.background = cfg.id === 'sunset' ? this._sunsetSkyTex : new THREE.Color(cfg.fogColor);
    }

    this.sunLight.color.setHex(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;
    this.sunLight.position.set(...cfg.sunPos);
    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;
    this.renderer.toneMappingExposure = cfg.exposure;
    this.scene.fog.color.setHex(cfg.fogColor);
    this.scene.fog.density = this.preset.fogDensity;
    this.underbridgeFill.intensity = cfg.id === 'sunset' ? 16.0 : 0.0;
    return cfg;
  }

  applyQualityPreset(presetKey) {
    const next = QUALITY_PRESETS_25[presetKey];
    if (!next) return this.preset;
    this.qualityKey = next.id;
    this.preset = next;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, next.pixelRatioCap));
    if (this.renderer.shadowMap) {
      this.renderer.shadowMap.enabled = next.shadowsEnabled;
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
    this.scene.fog.density = next.fogDensity;
    this.scene.environmentIntensity = next.envMapIntensity;

    this.scene.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        for (const k of ['map', 'normalMap', 'roughnessMap']) {
          if (m[k]) {
            m[k].anisotropy = next.anisotropy;
            m[k].needsUpdate = true;
          }
        }
      }
    });

    return next;
  }

  updateShadowFocus(targetPos) {
    if (!this.sunLight.castShadow) return;
    const moodCfg = MOODS_25[this.mood] || MOODS_25.day;
    const tx = Math.round(targetPos.x / 4) * 4;
    const tz = Math.round(targetPos.z / 4) * 4;
    this.sunLight.target.position.set(tx, 0, tz);
    this.sunLight.position.set(
      tx + moodCfg.sunPos[0],
      moodCfg.sunPos[1],
      tz + moodCfg.sunPos[2]
    );
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this._sunsetSkyTex?.dispose();
    for (const tex of this._rawHdriCache.values()) tex.dispose?.();
    this._rawHdriCache.clear();
    this.sunLight.shadow.map?.dispose();
    this.renderer.dispose();
  }
}
