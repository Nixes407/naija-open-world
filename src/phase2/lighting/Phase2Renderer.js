import * as THREE from 'three';
import assets from '../../core/AssetManager.js';
import { QUALITY_PRESETS, detectDefaultAndroidPreset } from '../systems/QualityPresets.js';

/**
 * Phase2Renderer.js (Phase 2A — Graphics & Lighting Foundation)
 * ---------------------------------------------------------------------------
 * Physically-based renderer tailored specifically for realistic Lagos Mainland
 * daylight & harmattan sunset on Android browsers:
 *
 *  - Stable WebGL2 PBR default (avoids confirmed Android Chrome WebGPU blank-
 *    swapchain issue on Adreno/Mali with Meshopt SkinnedMeshes), with safe
 *    opt-in `?webgpu` probe & automatic WebGL2 fallback.
 *  - Real Poly Haven 1K HDRI PMREM environment lighting (reuses Phase 1 files:
 *    `kloofendal_48d_partly_cloudy_puresky` for midday & `sunset_jhbcentral`
 *    for golden-hour sunset — ZERO duplicate downloads!).
 *  - Calibrated ACESFilmic tone mapping, humid Lagos atmospheric fog, soft
 *    directional sun shadows with tuned bias/normalBias, warm laterite ground
 *    bounce hemisphere fill, and dynamic LOW/MEDIUM/HIGH quality scaling.
 */

const LIGHTING_MOODS = {
  day: {
    id: 'day',
    label: 'Lagos Midday Sun',
    hdriId: 'kloofendal_48d_partly_cloudy_puresky',
    sunColor: 0xfff3db,
    sunIntensity: 2.55,
    sunPos: [48, 68, 34],
    hemiSky: 0xd4e8fa,
    hemiGround: 0x6e5947, // Warm Lagos laterite/concrete ground bounce
    hemiIntensity: 0.62,
    fogColor: 0xcfdbe4,   // Humid coastal Lagos midday haze
    exposure: 1.04,
    bgBlur: 0.025,
    streetLightIntensity: 0.0,
  },
  sunset: {
    id: 'sunset',
    label: 'Lagos Harmattan Sunset',
    hdriId: 'sunset_jhbcentral',
    sunColor: 0xff934d,
    sunIntensity: 2.15,
    sunPos: [-64, 19, 32],
    hemiSky: 0xc98c72,
    hemiGround: 0x3b2c25,
    hemiIntensity: 0.55,
    fogColor: 0x8b675b,   // Warm dusty Lagos golden-hour haze
    exposure: 1.12,
    bgBlur: 0.03,
    streetLightIntensity: 1.4,
  },
};

export default class Phase2Renderer {
  static async create(canvas, initialQuality = null) {
    const presetKey = initialQuality || detectDefaultAndroidPreset();
    const preset = QUALITY_PRESETS[presetKey] || QUALITY_PRESETS.MEDIUM;

    // Safe WebGPU opt-in check (?webgpu); WebGL2 remains proven Android default
    const wantWebGPU = typeof location !== 'undefined' && new URLSearchParams(location.search).has('webgpu');
    let webglRenderer = null;
    let backend = 'WebGL2';

    if (wantWebGPU && typeof navigator !== 'undefined' && navigator.gpu) {
      try {
        const adapter = await Promise.race([
          navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }),
          new Promise((r) => setTimeout(() => r(null), 1800)),
        ]);
        if (adapter) {
          const { WebGPURenderer } = await import('three/webgpu');
          const gpu = new WebGPURenderer({
            canvas,
            antialias: preset.antialias,
            powerPreference: 'high-performance',
          });
          await gpu.init();
          if (gpu.backend?.isWebGPUBackend) {
            webglRenderer = gpu;
            backend = 'WebGPU';
          } else {
            gpu.dispose?.();
          }
        }
      } catch (err) {
        console.warn('[Phase2Renderer] WebGPU probe fell back cleanly to WebGL2:', err?.message);
      }
    }

    if (!webglRenderer) {
      webglRenderer = new THREE.WebGLRenderer({
        canvas,
        antialias: preset.antialias,
        powerPreference: 'high-performance',
        stencil: false,
      });
    }

    return new Phase2Renderer(canvas, webglRenderer, backend, presetKey);
  }

  constructor(canvas, renderer, backend, presetKey) {
    this.canvas = canvas;
    this.renderer = renderer;
    this.backend = backend;
    this.qualityKey = presetKey;
    this.preset = QUALITY_PRESETS[presetKey] || QUALITY_PRESETS.MEDIUM;
    this.mood = 'day';
    this._emissiveNightMaterials = [];

    // Physically based color & tone mapping
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = LIGHTING_MOODS.day.exposure;
    this.renderer.shadowMap.enabled = this.preset.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(LIGHTING_MOODS.day.fogColor, this.preset.fogDensity);

    this.camera = new THREE.PerspectiveCamera(
      52,
      window.innerWidth / window.innerHeight,
      0.18,
      this.preset.drawDistance
    );

    // Primary Lagos Directional Sun with clean PCF shadow frustum
    this.sunLight = new THREE.DirectionalLight(LIGHTING_MOODS.day.sunColor, LIGHTING_MOODS.day.sunIntensity);
    this.sunLight.position.set(...LIGHTING_MOODS.day.sunPos);
    this.sunLight.castShadow = this.preset.shadowsEnabled;
    this.sunLight.shadow.mapSize.set(this.preset.shadowMapSize, this.preset.shadowMapSize);
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 210;
    const span = 72;
    this.sunLight.shadow.camera.left = -span;
    this.sunLight.shadow.camera.right = span;
    this.sunLight.shadow.camera.top = span;
    this.sunLight.shadow.camera.bottom = -span;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.032;
    this.sunLight.shadow.radius = this.preset.shadowRadius;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle humid sky + laterite earth bounce fill
    this.hemiLight = new THREE.HemisphereLight(
      LIGHTING_MOODS.day.hemiSky,
      LIGHTING_MOODS.day.hemiGround,
      LIGHTING_MOODS.day.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    // Underbridge soft ambient bounce fill (prevents pitch-black Ojuelegba underbridge shadows)
    this.underbridgeFill = new THREE.PointLight(0xffcf94, 0.0, 28, 1.8);
    this.underbridgeFill.position.set(0, 4.4, 0);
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

  registerNightEmissive(mat, peakIntensity = 1.6) {
    this._emissiveNightMaterials.push({ mat, peakIntensity });
  }

  async setLightingMood(moodKey = 'day') {
    const cfg = LIGHTING_MOODS[moodKey] || LIGHTING_MOODS.day;
    this.mood = cfg.id;

    try {
      const bundle = await assets.loadPolyHavenHDRI(cfg.hdriId, this.renderer);
      this.scene.environment = bundle.envMap;
      this.scene.background = bundle.envMap;
      this.scene.backgroundBlurriness = cfg.bgBlur;
      this.scene.environmentIntensity = this.preset.envMapIntensity;
      // Rotate sunset_jhbcentral sky so pure golden Harmattan clouds sit behind Ojuelegba (no distant high-rise!)
      if (this.scene.backgroundRotation) {
        this.scene.backgroundRotation.set(0, cfg.id === 'sunset' ? 2.55 : 0.0, 0);
      }
    } catch (err) {
      console.warn('[Phase2Renderer] HDRI load fallback:', err?.message);
      this.scene.background = new THREE.Color(cfg.fogColor);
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

    // Warm streetlights & shop lamps switch on naturally at sunset!
    this.underbridgeFill.intensity = cfg.id === 'sunset' ? 14.0 : 0.0;
    for (const entry of this._emissiveNightMaterials) {
      entry.mat.emissiveIntensity = cfg.id === 'sunset' ? entry.peakIntensity : 0.08;
    }
    return cfg;
  }

  applyQualityPreset(presetKey) {
    const next = QUALITY_PRESETS[presetKey];
    if (!next) return this.preset;
    this.qualityKey = next.id;
    this.preset = next;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, next.pixelRatioCap));
    this.renderer.shadowMap.enabled = next.shadowsEnabled;
    this.sunLight.castShadow = next.shadowsEnabled;
    if (this.sunLight.shadow.mapSize.width !== next.shadowMapSize) {
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
      this.sunLight.shadow.mapSize.set(next.shadowMapSize, next.shadowMapSize);
    }
    this.sunLight.shadow.radius = next.shadowRadius;
    this.camera.far = next.drawDistance;
    this.camera.updateProjectionMatrix();
    this.scene.fog.density = next.fogDensity;
    this.scene.environmentIntensity = next.envMapIntensity;

    // Update texture anisotropy on active scene materials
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

  /** Center sun shadow camera around the viewer so shadows stay crisp across the whole district */
  updateShadowFocus(targetPos) {
    const moodCfg = LIGHTING_MOODS[this.mood] || LIGHTING_MOODS.day;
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
    this.sunLight.shadow.map?.dispose();
    this.renderer.dispose();
  }
}
