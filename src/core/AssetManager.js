import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const IS_MOBILE = typeof window !== 'undefined' &&
  ('ontouchstart' in window || navigator.maxTouchPoints > 0);

/**
 * AssetManager.js
 * ---------------------------------------------------------------------------
 * Centralized PBR texture, procedural Lagos signage/atlas, and CC0 GLB model
 * manager for Naija Open World.
 *
 * - Loads Poly Haven CC0 512px PBR textures (Diffuse + Normal + Roughness)
 * - Loads & caches Quaternius CC0 rigged character + animations (Meshopt GLB)
 * - Loads & caches Kenney CC0 vehicles & urban props (upgraded to PBR)
 * - Generates high-resolution Lagos shop signboards, window grids, curtain
 *   walls, roll-up shutters, and Ankara / Lagos clothing textures
 * - Tracks NEPA-powered emissive materials so city lights & windows respond
 *   to both day/night transitions and NEPA blackouts
 */

const PBR_SETS = [
  'asphalt', 'zinc_roof', 'concrete_wall', 'pavers', 'soil', 'wood',
  'rusty_zinc', 'weathered_plaster', 'marble',
  'laterite_road', 'road_damaged', 'mossy_plaster',
  'metal_shutter', 'interlock_pavers', 'luxury_stone',
];

export const LAGOS_SHOP_SIGNS = [
  { title: 'MAMA PUT BUKA', subtitle: 'AMALA • JOLLOF • EWEDU • POUNDED YAM', bg: '#B71C1C', fg: '#FFD54F', accent: '#FFF8E1' },
  { title: 'POS & TRANSFER', subtitle: 'WITHDRAWAL • DEPOSIT • AIRTIME • DATA', bg: '#0D47A1', fg: '#FFFFFF', accent: '#FFCA28' },
  { title: 'ROYAL CUTS SALON', subtitle: 'FADE • WAVES • BARBING • HAIRDRESSING', bg: '#1B5E20', fg: '#FFFFFF', accent: '#A5D6A7' },
  { title: 'ALABA TECH HUB', subtitle: 'PHONES • LAPTOPS • REPAIRS • CHARGERS', bg: '#263238', fg: '#4FC3F7', accent: '#FFFFFF' },
  { title: 'BET9JA AGENT', subtitle: 'SPORTS BETTING • VIRTUALS • INSTANT PAY', bg: '#00695C', fg: '#FFEB3B', accent: '#FFFFFF' },
  { title: 'GREENLIFE PHARMACY', subtitle: 'CHEMIST • PRESCRIPTIONS • FIRST AID', bg: '#FFFFFF', fg: '#1B5E20', accent: '#E53935' },
  { title: 'COLD ROOM & WATER', subtitle: 'PURE WATER • ICE BLOCKS • MINERALS', bg: '#0277BD', fg: '#FFFFFF', accent: '#81D4FA' },
  { title: 'CHINEDU PROVISIONS', subtitle: 'INDOMIE • GALA • LACASERA • SUPERMARKET', bg: '#E65100', fg: '#FFFFFF', accent: '#FFE082' },
  { title: 'OSHODI TEXTILES', subtitle: 'ANKARA • LACE • ATIKU • TAILORING', bg: '#6A1B9A', fg: '#FFD700', accent: '#F3E5F5' },
  { title: 'MAMA NKECHI SUYA', subtitle: 'SPICY BEEF SUYA • KILISHI • MASA', bg: '#4E342E', fg: '#FFAB40', accent: '#FFF3E0' },
  { title: 'GEN & SOLAR SHOP', subtitle: 'GENERATORS • INVERTERS • BATTERIES', bg: '#37474F', fg: '#FFD740', accent: '#CFD8DC' },
  { title: 'CHARGING SPOT', subtitle: 'PHONE CHARGING ₦100 • POWER BANK', bg: '#1A237E', fg: '#69F0AE', accent: '#FFFFFF' },
];

class AssetManager {
  constructor() {
    this.texLoader = new THREE.TextureLoader();
    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);

    this._pbrCache = new Map();
    this._materialCache = new Map();
    this._gltfCache = new Map();
    this._signTexCache = new Map();
    this._clothTexCache = new Map();
    this._windowTexCache = null;
    this._towerTexCache = null;
    this._shutterTexCache = null;
    this._vehiclePaintCache = new Map();
    this._nepaMaterials = [];
    this._nepaPowerOn = true;
    this._nightFactor = 0;
    this._polyHavenManifest = null;
    this._polyHavenMatCache = new Map();
    this._polyHavenHdriCache = new Map();
    this.rgbeLoader = new RGBELoader();
  }

  /* ------------------------------------------------------------------------ */
  /* Curated Poly Haven Local Manifest Registry (CC0 — Powered by Poly Haven) */
  /* ------------------------------------------------------------------------ */

  /**
   * Load locally approved Poly Haven assets from `/assets/polyhaven/manifest.json`.
   * Never downloads assets from the live API during gameplay — only reads persisted
   * local assets previously validated & acquired via `scripts/polyhaven-acquire.mjs`.
   */
  async loadPolyHavenManifest() {
    if (this._polyHavenManifest) return this._polyHavenManifest;
    try {
      const res = await fetch('/assets/polyhaven/manifest.json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this._polyHavenManifest = await res.json();
    } catch {
      this._polyHavenManifest = { credit: 'Powered by Poly Haven', license: 'CC0', assets: {} };
    }
    return this._polyHavenManifest;
  }

  getPolyHavenAssetMetadata(assetId) {
    return this._polyHavenManifest?.assets?.[assetId] || null;
  }

  /**
   * Load a locally approved Poly Haven model (Meshopt GLB) with LOD0 + simplified LOD1.
   * Shares decoded GPU materials between LOD0 and LOD1 to keep Android VRAM lean.
   */
  async loadPolyHavenModel(assetId, { lod = 0, castShadow = false, receiveShadow = true } = {}) {
    const manifest = await this.loadPolyHavenManifest();
    const meta = manifest?.assets?.[assetId];
    if (!meta || meta.type !== 'model') {
      throw new Error(`Poly Haven model "${assetId}" is not registered in local manifest.json`);
    }
    const targetPath =
      (lod === 1 && meta.lods?.lod1?.path) ||
      meta.lods?.lod0?.path ||
      (meta.files || []).find((f) => f.role === 'glb' || f.role === 'gltf')?.path;
    if (!targetPath) {
      throw new Error(`Poly Haven model "${assetId}" has no local glTF/GLB entry`);
    }
    const gltf = await this._loadGLTF(targetPath);
    const clone = gltf.scene.clone(true);
    clone.traverse((c) => {
      if (!c.isMesh) return;
      c.castShadow = castShadow;
      c.receiveShadow = receiveShadow;
      if (c.material?.map) c.material.map.colorSpace = THREE.SRGBColorSpace;
    });
    clone.userData.polyHaven = {
      id: assetId,
      name: meta.name,
      authors: meta.authors,
      license: 'CC0',
      lod,
      animationsCount: gltf.animations?.length || 0,
    };
    return clone;
  }

  /**
   * Build a Three.js THREE.LOD node combining LOD0 (near) and simplified LOD1 (far).
   * Reuses decoded materials from LOD0 on LOD1 so GPU texture memory is never duplicated.
   */
  async loadPolyHavenLODModel(assetId, { lodDistance = 26, castShadow = false, receiveShadow = true } = {}) {
    const manifest = await this.loadPolyHavenManifest();
    const meta = manifest?.assets?.[assetId];
    const lod0 = await this.loadPolyHavenModel(assetId, { lod: 0, castShadow, receiveShadow });
    const lodObj = new THREE.LOD();
    lodObj.addLevel(lod0, 0);

    if (meta?.lods?.lod1?.path) {
      const lod1 = await this.loadPolyHavenModel(assetId, { lod: 1, castShadow: false, receiveShadow });
      // Share LOD0 materials onto LOD1 meshes to avoid duplicate GPU texture uploads
      const lod0Mats = [];
      lod0.traverse((c) => { if (c.isMesh && c.material) lod0Mats.push(c.material); });
      let mIdx = 0;
      lod1.traverse((c) => {
        if (!c.isMesh) return;
        if (lod0Mats[mIdx]) {
          c.material = lod0Mats[mIdx];
        }
        mIdx++;
      });
      lodObj.addLevel(lod1, lodDistance);
    }

    lodObj.userData.polyHaven = lod0.userData.polyHaven;
    return lodObj;
  }

  /**
   * Create (and cache/share) a PBR MeshStandardMaterial from a locally approved
   * Poly Haven texture entry so repeated surfaces reuse GPU textures.
   */
  async createPolyHavenPBRMaterial(assetId, { repeatX = 1, repeatY = 1, roughness = 0.88, metalness = 0.0 } = {}) {
    const cacheKey = `${assetId}|${repeatX}|${repeatY}|${roughness}|${metalness}`;
    if (this._polyHavenMatCache.has(cacheKey)) {
      return this._polyHavenMatCache.get(cacheKey);
    }
    const manifest = await this.loadPolyHavenManifest();
    const meta = manifest?.assets?.[assetId];
    if (!meta || meta.type !== 'texture') {
      throw new Error(`Poly Haven texture "${assetId}" is not registered in local manifest.json`);
    }
    const byRole = Object.fromEntries((meta.files || []).map((f) => [f.role, f.path]));
    const load = (p, srgb) => {
      if (!p) return null;
      const t = this.texLoader.load(p);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeatX, repeatY);
      t.anisotropy = IS_MOBILE ? 2 : 4;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const mat = new THREE.MeshStandardMaterial({
      map: load(byRole.diff, true),
      normalMap: load(byRole.nor, false),
      roughnessMap: load(byRole.rough || byRole.arm, false),
      roughness,
      metalness,
    });
    mat.userData.polyHaven = { id: assetId, name: meta.name, authors: meta.authors, license: 'CC0' };
    this._polyHavenMatCache.set(cacheKey, mat);
    return mat;
  }

  /**
   * Load a locally approved Poly Haven 1K .hdr into a PMREM environment map
   * and immediately dispose intermediate equirectangular GPU resources.
   */
  async loadPolyHavenHDRI(assetId, renderer) {
    if (this._polyHavenHdriCache.has(assetId)) {
      return this._polyHavenHdriCache.get(assetId);
    }
    const manifest = await this.loadPolyHavenManifest();
    const meta = manifest?.assets?.[assetId];
    if (!meta || meta.type !== 'hdri') {
      throw new Error(`Poly Haven HDRI "${assetId}" is not registered in local manifest.json`);
    }
    const hdrPath = (meta.files || []).find((f) => f.role === 'hdri')?.path;
    if (!hdrPath) throw new Error(`Missing .hdr path for "${assetId}"`);

    const equirect = await this.rgbeLoader.loadAsync(hdrPath);
    equirect.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromEquirectangular(equirect);
    equirect.dispose();
    pmrem.dispose();

    const bundle = { envMap: envRT.texture, renderTarget: envRT, meta };
    this._polyHavenHdriCache.set(assetId, bundle);
    return bundle;
  }

  /**
   * Memory-conscious disposal helper for temporary or scene-swapped 3D objects.
   */
  disposeObject3D(root, { disposeSharedTextures = false } = {}) {
    if (!root) return;
    root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (disposeSharedTextures) {
            for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
              if (m[key]) m[key].dispose();
            }
          }
          m.dispose();
        }
      }
    });
  }

  /* ------------------------------------------------------------------------ */
  /* Poly Haven CC0 PBR texture sets                                          */
  /* ------------------------------------------------------------------------ */

  getPBRSet(name) {
    if (!PBR_SETS.includes(name)) {
      throw new Error(`Unknown PBR texture set: ${name}`);
    }
    if (this._pbrCache.has(name)) return this._pbrCache.get(name);

    const loadTex = (suffix, isSRGB) => {
      const tex = this.texLoader.load(`/assets/textures/${name}_${suffix}.jpg`);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = IS_MOBILE ? 2 : 4;
      if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const set = {
      map: loadTex('diff', true),
      normalMap: loadTex('nor', false),
      roughnessMap: loadTex('rough', false),
    };
    this._pbrCache.set(name, set);
    return set;
  }

  /**
   * Create a cached PBR MeshStandardMaterial using a Poly Haven texture set.
   */
  createPBRMaterial(setName, {
    color = '#ffffff',
    repeatX = 1,
    repeatY = 1,
    roughness = 0.88,
    metalness = 0.0,
    normalScale = 0.75,
    side = THREE.FrontSide,
    cacheKey = null,
  } = {}) {
    const key = cacheKey || `${setName}|${color}|${repeatX}x${repeatY}|r${roughness}|m${metalness}|n${normalScale}|s${side}`;
    if (this._materialCache.has(key)) return this._materialCache.get(key);

    const base = this.getPBRSet(setName);
    const cloneWithRepeat = (tex) => {
      if (repeatX === 1 && repeatY === 1) return tex;
      const t = tex.clone();
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeatX, repeatY);
      t.needsUpdate = true;
      return t;
    };

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      map: cloneWithRepeat(base.map),
      normalMap: cloneWithRepeat(base.normalMap),
      normalScale: new THREE.Vector2(normalScale, normalScale),
      roughnessMap: cloneWithRepeat(base.roughnessMap),
      roughness,
      metalness,
      side,
    });
    this._materialCache.set(key, mat);
    return mat;
  }

  /* ------------------------------------------------------------------------ */
  /* NEPA dynamic night/power lighting registry                               */
  /* ------------------------------------------------------------------------ */

  registerNepaMaterial(material, { maxIntensity = 1.1, minIntensity = 0, generatorBacked = false } = {}) {
    const entry = { material, maxIntensity, minIntensity, generatorBacked };
    this._nepaMaterials.push(entry);
    this._applyNepaToEntry(entry);
    return material;
  }

  _applyNepaToEntry(entry) {
    const powered = this._nepaPowerOn || entry.generatorBacked;
    const base = entry.minIntensity || 0;
    const strength = powered ? base + (entry.maxIntensity - base) * this._nightFactor : 0;
    entry.material.emissiveIntensity = strength;
  }

  setNepaPower(isOn) {
    this._nepaPowerOn = Boolean(isOn);
    for (const entry of this._nepaMaterials) {
      this._applyNepaToEntry(entry);
    }
  }

  get nepaPowerOn() {
    return this._nepaPowerOn;
  }

  updateNightLighting(nightFactor) {
    const clamped = Math.max(0, Math.min(1, nightFactor));
    if (Math.abs(clamped - this._nightFactor) < 0.01) return;
    this._nightFactor = clamped;
    for (const entry of this._nepaMaterials) {
      this._applyNepaToEntry(entry);
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Procedural high-res Lagos architectural & signage textures               */
  /* ------------------------------------------------------------------------ */

  getLagosWindowTextures() {
    if (this._windowTexCache) return this._windowTexCache;

    // Crisp recessed Nigerian sliding glass window with burglar-proof iron bars
    const w = 256, h = 256;
    const diffC = document.createElement('canvas');
    diffC.width = w; diffC.height = h;
    const ctx = diffC.getContext('2d');

    const emisC = document.createElement('canvas');
    emisC.width = w; emisC.height = h;
    const ectx = emisC.getContext('2d');

    // Outer concrete surround
    ctx.fillStyle = '#c8bca6';
    ctx.fillRect(0, 0, w, h);

    // Outer aluminum frame
    ctx.fillStyle = '#2d333b';
    ctx.fillRect(14, 14, w - 28, h - 28);

    // Reflective dark glass panes (two sliding halves)
    const grad = ctx.createLinearGradient(22, 22, w - 22, h - 22);
    grad.addColorStop(0, '#1c3042');
    grad.addColorStop(0.45, '#2b4a62');
    grad.addColorStop(1, '#101d29');
    ctx.fillStyle = grad;
    ctx.fillRect(22, 22, w - 44, h - 44);

    // Subtle interior curtain hint
    ctx.fillStyle = 'rgba(220, 195, 155, 0.16)';
    ctx.fillRect(26, 26, 48, h - 52);
    ctx.fillRect(w - 74, 26, 48, h - 52);

    // Center sliding aluminum mullion
    ctx.fillStyle = '#39424d';
    ctx.fillRect(w / 2 - 4, 20, 8, h - 40);

    // Burglar-proof wrought iron bars (iconic Lagos detail)
    ctx.strokeStyle = '#181c20';
    ctx.lineWidth = 4;
    for (let y = 52; y < h - 30; y += 36) {
      ctx.beginPath();
      ctx.moveTo(22, y);
      ctx.lineTo(w - 22, y);
      ctx.stroke();
    }
    for (let x = 58; x < w - 30; x += 46) {
      ctx.beginPath();
      ctx.moveTo(x, 22);
      ctx.lineTo(x, h - 22);
      ctx.stroke();
    }

    // Bottom concrete sill highlight
    ctx.fillStyle = '#dfd5c3';
    ctx.fillRect(6, h - 18, w - 12, 14);

    // Emissive warm bulb glow inside window (masked behind bars)
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, w, h);
    const eGrad = ectx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.45);
    eGrad.addColorStop(0, '#ffdf9e');
    eGrad.addColorStop(0.7, '#d99840');
    eGrad.addColorStop(1, '#4a2b0a');
    ectx.fillStyle = eGrad;
    ectx.fillRect(24, 24, w - 48, h - 48);
    // Dark bars silhouetted against lit room
    ectx.fillStyle = '#000000';
    ectx.fillRect(w / 2 - 4, 20, 8, h - 40);
    ectx.strokeStyle = '#000000';
    ectx.lineWidth = 4;
    for (let y = 52; y < h - 30; y += 36) {
      ectx.beginPath(); ectx.moveTo(22, y); ectx.lineTo(w - 22, y); ectx.stroke();
    }

    const map = new THREE.CanvasTexture(diffC);
    map.colorSpace = THREE.SRGBColorSpace;
    const emissiveMap = new THREE.CanvasTexture(emisC);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;

    this._windowTexCache = { map, emissiveMap };
    return this._windowTexCache;
  }

  getGlassTowerTextures() {
    if (this._towerTexCache) return this._towerTexCache;

    const w = 512, h = 512;
    const diffC = document.createElement('canvas');
    diffC.width = w; diffC.height = h;
    const ctx = diffC.getContext('2d');

    const emisC = document.createElement('canvas');
    emisC.width = w; emisC.height = h;
    const ectx = emisC.getContext('2d');

    // Deep Victoria Island / Lekki curtain-wall base
    ctx.fillStyle = '#142636';
    ctx.fillRect(0, 0, w, h);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, w, h);

    const cols = 8, rows = 8;
    const cw = w / cols, ch = h / rows;

    // Seeded pseudo-random for consistent office window patterns
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let r = 0; r < rows; r++) {
      // Floor concrete spandrel band
      ctx.fillStyle = '#263848';
      ctx.fillRect(0, r * ch, w, ch * 0.28);

      for (let c = 0; c < cols; c++) {
        const x = c * cw + 4;
        const y = r * ch + ch * 0.30;
        const pw = cw - 8;
        const ph = ch * 0.66;

        // Sky-tinted glass pane gradient
        const g = ctx.createLinearGradient(x, y, x, y + ph);
        const shade = 0.85 + rand() * 0.3;
        g.addColorStop(0, `rgb(${Math.round(46 * shade)}, ${Math.round(92 * shade)}, ${Math.round(126 * shade)})`);
        g.addColorStop(1, `rgb(${Math.round(24 * shade)}, ${Math.round(52 * shade)}, ${Math.round(74 * shade)})`);
        ctx.fillStyle = g;
        ctx.fillRect(x, y, pw, ph);

        // Specular diagonal glass sheen
        ctx.fillStyle = 'rgba(200, 235, 255, 0.08)';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + pw * 0.6, y);
        ctx.lineTo(x, y + ph * 0.6);
        ctx.closePath();
        ctx.fill();

        // ~45% of office panes glow warmly or cool-white at night
        if (rand() < 0.48) {
          ectx.fillStyle = rand() < 0.7 ? '#ffe3a8' : '#b8e2ff';
          ectx.fillRect(x + 2, y + 2, pw - 4, ph - 4);
        }
      }
    }

    // Crisp aluminum vertical & horizontal mullions
    ctx.fillStyle = '#4c5c6b';
    for (let c = 0; c <= cols; c++) ctx.fillRect(c * cw - 2, 0, 4, h);
    for (let r = 0; r <= rows; r++) ctx.fillRect(0, r * ch - 2, w, 4);

    const map = new THREE.CanvasTexture(diffC);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;

    const emissiveMap = new THREE.CanvasTexture(emisC);
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.RepeatWrapping;
    emissiveMap.colorSpace = THREE.SRGBColorSpace;

    this._towerTexCache = { map, emissiveMap };
    return this._towerTexCache;
  }

  getShopShutterTexture() {
    if (this._shutterTexCache) return this._shutterTexCache;
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#3a424a';
    ctx.fillRect(0, 0, 256, 256);

    for (let y = 0; y < 256; y += 12) {
      ctx.fillStyle = '#4d5761';
      ctx.fillRect(0, y, 256, 5);
      ctx.fillStyle = '#252b31';
      ctx.fillRect(0, y + 5, 256, 3);
      ctx.fillStyle = '#3e4750';
      ctx.fillRect(0, y + 8, 256, 4);
    }
    // Subtle weathering & padlock bar at bottom
    ctx.fillStyle = 'rgba(92, 58, 33, 0.18)';
    ctx.fillRect(0, 210, 256, 46);
    ctx.fillStyle = '#1b2025';
    ctx.fillRect(0, 240, 256, 16);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    this._shutterTexCache = tex;
    return tex;
  }

  getShopSignMaterial(index) {
    const def = LAGOS_SHOP_SIGNS[index % LAGOS_SHOP_SIGNS.length];
    const key = `sign_${index % LAGOS_SHOP_SIGNS.length}`;
    if (this._signTexCache.has(key)) return this._signTexCache.get(key);

    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const ctx = c.getContext('2d');

    // Background with subtle gradient & metallic border
    ctx.fillStyle = def.bg;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = def.accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 502, 118);

    // Side accent stripe
    ctx.fillStyle = def.accent;
    ctx.fillRect(10, 10, 14, 108);
    ctx.fillRect(488, 10, 14, 108);

    // Bold Nigerian shop title
    ctx.fillStyle = def.fg;
    ctx.font = 'bold 42px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(def.title, 256, 48);

    // Subtitle
    ctx.fillStyle = def.accent;
    ctx.font = 'bold 18px Arial, Helvetica, sans-serif';
    ctx.fillText(def.subtitle, 256, 94);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0,
      roughness: 0.45,
      metalness: 0.1,
    });
    this.registerNepaMaterial(mat, { maxIntensity: 0.75, generatorBacked: index % 3 === 0 });
    this._signTexCache.set(key, mat);
    return mat;
  }

  createSignBoardTexture(title, subtitle, bg = '#006400', fg = '#FFFFFF', accent = '#FFD700') {
    // Strip surrogate-pair emojis so 3D Canvas signs never render missing-glyph tofu boxes []
    const clean = (str) => String(str || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '').replace(/\s+/g, ' ').trim();
    const t = clean(title);
    const s = clean(subtitle);
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 502, 118);
    ctx.fillStyle = fg;
    ctx.font = 'bold 38px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t, 256, 46);
    ctx.fillStyle = accent;
    ctx.font = 'bold 19px Arial, sans-serif';
    ctx.fillText(s, 256, 92);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  /* ------------------------------------------------------------------------ */
  /* Character fabric textures (Ankara, Suit, Streetwear, Agbada, Denim)      */
  /* ------------------------------------------------------------------------ */

  getClothTexture(style = 'streetwear', primaryColor = '#1e3a5f', accentColor = '#ffd700') {
    const key = `${style}|${primaryColor}|${accentColor}`;
    if (this._clothTexCache.has(key)) return this._clothTexCache.get(key);

    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = primaryColor;
    ctx.fillRect(0, 0, 256, 256);

    if (style === 'ankara') {
      // Vibrant geometric Nigerian Ankara wax-print pattern
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 4;
      for (let y = 0; y < 256; y += 32) {
        for (let x = 0; x < 256; x += 32) {
          ctx.beginPath();
          ctx.arc(x + 16, y + 16, 11, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = (x + y) % 64 === 0 ? '#E53935' : '#00C853';
          ctx.beginPath();
          ctx.moveTo(x + 16, y + 6);
          ctx.lineTo(x + 24, y + 16);
          ctx.lineTo(x + 16, y + 26);
          ctx.lineTo(x + 8, y + 16);
          ctx.closePath();
          ctx.fill();
        }
      }
    } else if (style === 'agbada') {
      // Subtle embroidered traditional vertical stripes + woven sheen
      ctx.fillStyle = 'rgba(255, 215, 0, 0.22)';
      for (let x = 0; x < 256; x += 24) {
        ctx.fillRect(x, 0, 4, 256);
      }
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 2;
      for (let y = 0; y < 256; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(256, y);
        ctx.stroke();
      }
    } else if (style === 'suit' || style === 'designer') {
      // Fine tailored weave / subtle pinstripe
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      for (let x = 0; x < 256; x += 12) ctx.fillRect(x, 0, 1, 256);
    } else {
      // Subtle cotton/denim micro-weave
      ctx.fillStyle = 'rgba(0,0,0,0.07)';
      for (let y = 0; y < 256; y += 4) ctx.fillRect(0, y, 256, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      for (let x = 0; x < 256; x += 4) ctx.fillRect(x, 0, 1, 256);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    this._clothTexCache.set(key, tex);
    return tex;
  }

  /* ------------------------------------------------------------------------ */
  /* GLB Loaders (Character, Vehicles, Props)                                 */
  /* ------------------------------------------------------------------------ */

  async _loadGLTF(url) {
    if (this._gltfCache.has(url)) return this._gltfCache.get(url);
    const promise = Promise.resolve(MeshoptDecoder.ready).then(() => (
      new Promise((resolve, reject) => {
        this.gltfLoader.load(url, resolve, undefined, reject);
      })
    ));
    this._gltfCache.set(url, promise);
    return promise;
  }

  /**
   * Load the Quaternius CC0 rigged humanoid + animation clips.
   * Supports both 'male' (character.glb) and 'female' (character_female.glb) —
   * exact 65-bone match across all 23 animations!
   */
  async loadRiggedHuman(gender = 'male') {
    const modelPath = gender === 'female'
      ? '/assets/models/character/character_female.glb'
      : '/assets/models/character/character.glb';
    const [charGltf, animGltf] = await Promise.all([
      this._loadGLTF(modelPath),
      this._loadGLTF('/assets/models/character/animations.glb'),
    ]);
    const scene = SkeletonUtils.clone(charGltf.scene);
    scene.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;
      }
    });
    return {
      scene,
      animations: animGltf.animations || [],
    };
  }

  /**
   * Opt-in only for stationary quest/vendor idle rigs. The generic loader keeps
   * frustumCulled=false because a bind-pose geometry sphere is unsafe for skinning.
   * Sample the actual root-motion-filtered clip AFTER styling, including hats/hair,
   * and pad the envelope. No per-frame CPU vertex/bounds recomputation is needed.
   * Call again if this NPC is ever assigned a different animation clip.
   */
  prepareNPCIdleCulling(model, mixer, clip) {
    const meshes = [];
    model.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const envelopes = new Map(meshes.map((o) => [o, new THREE.Box3()]));
    const full = new THREE.Box3();
    const inverse = new THREE.Matrix4();
    const box = new THREE.Box3();
    const savedTime = mixer.time;
    const samples = clip ? 32 : 1;
    for (let i = 0; i <= samples; i++) {
      mixer.setTime(clip ? clip.duration * i / samples : 0);
      model.parent?.updateWorldMatrix(true, false);
      // SkinnedMesh.updateMatrixWorld updates bindMatrixInverse; the generic
      // updateWorldMatrix path does not, and would produce world-sized bounds.
      model.updateMatrixWorld(true);
      inverse.copy(model.matrixWorld).invert();
      for (const o of meshes) {
        if (o.isSkinnedMesh) {
          o.computeBoundingBox(); // Uses current deformed vertices, NOT bind-pose geometry.
          box.copy(o.boundingBox);
          envelopes.get(o).union(box);
        } else {
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          box.copy(o.geometry.boundingBox);
        }
        box.applyMatrix4(o.matrixWorld).applyMatrix4(inverse);
        full.union(box);
      }
    }
    // Sampling is not an analytic extrema proof: use a generous 20% diagonal
    // safety margin. QA samples independent timestamps across the entire clip.
    for (const o of meshes) {
      if (o.isSkinnedMesh) {
        const envelope = envelopes.get(o);
        const pad = envelope.getSize(new THREE.Vector3()).length() * 0.20;
        envelope.expandByScalar(Math.max(0.01, pad));
        o.boundingBox = envelope;
        o.boundingSphere = envelope.getBoundingSphere(new THREE.Sphere());
      }
      o.frustumCulled = true;
    }
    full.expandByScalar(Math.max(0.01, full.getSize(new THREE.Vector3()).length() * 0.20));
    model.userData.npcCullSphere = full.getBoundingSphere(new THREE.Sphere());
    model.userData.npcIdleClip = clip;
    mixer.setTime(savedTime);
    model.updateMatrixWorld(true);
    return model.userData.npcCullSphere;
  }

  /**
   * Style ANY rigged Quaternius human (male or female) with bone-accurate
   * natural melanin skin (face/neck/arms/hands), modest Nigerian clothing
   * (Ankara/Polo/Uniform shirt + Trousers/Skirt + Shoes), realistic 3D hair
   * mounted on the Head bone, and optional Lagos Hawker tray or Gele/Guard cap!
   */
  styleHumanRig(model, {
    gender = 'male',
    skinColor = '#5c341d',
    shirtColor = '#1565c0',
    shirtStyle = 'streetwear',
    accentColor = '#ffd700',
    pantsColor = '#1c2a3a',
    shoeColor = '#1e1e22',
    hairStyle = null,
    hairColor = '#141110',
    hatColor = null,
    isGele = false,
    isHawker = false,
    castShadow = false,
  } = {}) {
    const isFemale = gender === 'female';
    const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.68, metalness: 0.02 });
    const shirtTex = this.getClothTexture(shirtStyle, shirtColor, accentColor);
    const shirtMat = new THREE.MeshStandardMaterial({ map: shirtTex, color: '#ffffff', roughness: 0.78, metalness: 0.04 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.86, metalness: 0.02 });
    const shoesMat = new THREE.MeshStandardMaterial({ color: shoeColor, roughness: 0.62, metalness: 0.08 });
    const hairMat  = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.88, metalness: 0.02 });

    let headBone = null;

    model.traverse((obj) => {
      if (obj.isBone && (obj.name === 'Head' || obj.name.toLowerCase() === 'head')) {
        headBone = obj;
      }
      if (!obj.isMesh) return;
      obj.castShadow = castShadow;
      obj.receiveShadow = true;
      obj.frustumCulled = false;

      const nm = (obj.name || '').toLowerCase();
      if (nm.includes('eye') && !nm.includes('eyebrow')) {
        const origMap = obj.material?.map || null;
        obj.material = new THREE.MeshStandardMaterial({ map: origMap, roughness: 0.25, metalness: 0.05 });
        return;
      }
      if (nm.includes('eyebrow') || nm === 'face.001') {
        obj.material = hairMat;
        return;
      }

      if (obj.isSkinnedMesh && obj.geometry?.getIndex() && obj.skeleton?.bones?.length) {
        // Bone-accurate clothing partition: Head/Neck/Forearms/Hands = Skin,
        // Chest/Shoulders/UpperArms = Shirt, Pelvis/Thighs/Calves = Trousers, Feet = Shoes!
        const geom = obj.geometry.clone();
        const index = geom.getIndex();
        const skinIdx = geom.getAttribute('skinIndex');
        const skinWgt = geom.getAttribute('skinWeight');
        const bones = obj.skeleton.bones;

        const boneToGroup = bones.map((b) => {
          const bn = (b.name || '').toLowerCase();
          if (bn.includes('foot') || bn.includes('ball')) return 3;
          if (bn.includes('pelvis') || bn.includes('thigh') || bn.includes('calf')) return 2;
          if (
            bn.includes('spine') ||
            bn.includes('clavicle') ||
            bn.includes('upperarm') ||
            bn.includes('shoulder')
          ) return 1;
          return 0; // head, neck, lowerarm, hand -> natural human skin!
        });

        const buckets = [[], [], [], []];
        const triCount = index.count / 3;
        for (let t = 0; t < triCount; t++) {
          const i0 = index.getX(t * 3);
          const i1 = index.getX(t * 3 + 1);
          const i2 = index.getX(t * 3 + 2);
          const scores = [0, 0, 0, 0];
          for (const vi of [i0, i1, i2]) {
            for (let k = 0; k < 4; k++) {
              const w = skinWgt.getComponent(vi, k);
              if (w <= 0) continue;
              const bi = skinIdx.getComponent(vi, k);
              const g = boneToGroup[bi] ?? 0;
              scores[g] += w;
            }
          }
          let best = 0;
          if (scores[1] > scores[best]) best = 1;
          if (scores[2] > scores[best]) best = 2;
          if (scores[3] > scores[best]) best = 3;
          buckets[best].push(i0, i1, i2);
        }

        const newIdx = new Uint32Array(index.count);
        geom.clearGroups();
        let offset = 0;
        for (let g = 0; g < 4; g++) {
          const arr = buckets[g];
          if (arr.length === 0) continue;
          newIdx.set(arr, offset);
          geom.addGroup(offset, arr.length, g);
          offset += arr.length;
        }
        geom.setIndex(new THREE.BufferAttribute(newIdx, 1));
        obj.geometry = geom;
        obj.material = [skinMat, shirtMat, pantsMat, shoesMat];
      } else {
        obj.material = skinMat;
      }
    });

    // Attach realistic 3D hair, Nigerian Gele, Guard Cap & authentic Lagos Hawker Tray to the Head bone!
    if (headBone) {
      const decor = new THREE.Group();
      decor.name = 'npc_head_decor';
      const chosenHair = hairStyle || (isFemale ? 'braids' : 'fade');

      if (isGele) {
        const gMat = new THREE.MeshStandardMaterial({ color: hatColor || '#b71c1c', roughness: 0.48, metalness: 0.22 });
        const goldBand = new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.35, metalness: 0.55 });
        const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.04, 8, 14), gMat);
        wrap.rotation.x = Math.PI / 2 - 0.16;
        wrap.position.set(0, 0.155, -0.012);
        decor.add(wrap);
        const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.102, 0.10, 12), gMat);
        fan.position.set(0, 0.20, -0.02);
        fan.rotation.x = -0.14;
        decor.add(fan);
        const trim = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.01, 6, 14), goldBand);
        trim.rotation.x = Math.PI / 2 - 0.16;
        trim.position.set(0, 0.145, -0.008);
        decor.add(trim);
      } else if (hatColor) {
        // Security Guard / LASTMA Cap + brim visor
        const capMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.55 });
        const crown = new THREE.Mesh(new THREE.SphereGeometry(0.114, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), capMat);
        crown.position.set(0, 0.128, -0.005);
        decor.add(crown);
        const brim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.10), capMat);
        brim.position.set(0, 0.132, 0.115);
        brim.rotation.x = 0.12;
        decor.add(brim);
      } else if (chosenHair === 'afro') {
        const afro = new THREE.Mesh(new THREE.DodecahedronGeometry(isFemale ? 0.148 : 0.138, 1), hairMat);
        afro.position.set(0, 0.145, -0.015);
        afro.scale.set(1.06, 0.96, 1.05);
        decor.add(afro);
      } else if (chosenHair === 'braids' || chosenHair === 'wig') {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.112, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
        cap.position.set(0, 0.122, -0.008);
        decor.add(cap);
        const curtain = new THREE.Mesh(
          new THREE.CylinderGeometry(0.112, 0.125, 0.25, 10, 1, true, Math.PI * 0.25, Math.PI * 1.5),
          hairMat
        );
        curtain.position.set(0, 0.01, -0.018);
        decor.add(curtain);
      } else {
        // Crisp Nigerian male fade / low-cut hairline
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.109, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
        cap.position.set(0, 0.126, -0.006);
        cap.scale.set(1.02, 1.08, 1.04);
        decor.add(cap);
      }

      // Authentic Lagos Street Hawker Showcase Tray (cloth osuka pad + stainless tray + Gala packs, soda bottles & Pure Water!)
      if (isHawker) {
        const trayG = new THREE.Group();
        const padMat   = new THREE.MeshStandardMaterial({ color: '#c62828', roughness: 0.85 });
        const steelMat = new THREE.MeshStandardMaterial({ color: '#cfd8dc', roughness: 0.3, metalness: 0.72 });
        const galaMat  = new THREE.MeshStandardMaterial({ color: '#ffca28', roughness: 0.45 });
        const cokeMat  = new THREE.MeshStandardMaterial({ color: '#d32f2f', roughness: 0.25 });
        const fantaMat = new THREE.MeshStandardMaterial({ color: '#ff6f00', roughness: 0.25 });
        const waterMat = new THREE.MeshStandardMaterial({ color: '#81d4fa', roughness: 0.18 });

        // Rolled cloth head pad (osuka) sitting directly on head
        const pad = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.024, 6, 12), padMat);
        pad.rotation.x = Math.PI / 2;
        pad.position.set(0, 0.215, -0.005);
        trayG.add(pad);

        // Wide rectangular hawker tray + raised rim
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.032, 0.36), steelMat);
        base.position.set(0, 0.245, -0.005);
        trayG.add(base);
        for (const rz of [-0.175, 0.165]) {
          const rim = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.055, 0.018), steelMat);
          rim.position.set(0, 0.27, rz);
          trayG.add(rim);
        }
        // Visible goods: 3 Gala sausage packs + 4 cold soda bottles + 3 Pure Water sachets!
        for (let g = 0; g < 3; g++) {
          const pack = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.09), galaMat);
          pack.position.set(-0.15 + g * 0.14, 0.285, 0.07);
          trayG.add(pack);
        }
        for (let b = 0; b < 4; b++) {
          const bot = new THREE.Mesh(
            new THREE.CylinderGeometry(0.024, 0.026, 0.14, 6),
            b % 2 === 0 ? cokeMat : fantaMat
          );
          bot.position.set(-0.16 + b * 0.105, 0.33, -0.07);
          trayG.add(bot);
        }
        for (let w = 0; w < 2; w++) {
          const pw = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.05, 0.09), waterMat);
          pw.position.set(0.14, 0.285 + w * 0.048, 0.06);
          trayG.add(pw);
        }
        this.batchStaticGroup(trayG, { quadrants: false });
        decor.add(trayG);
      }

      headBone.add(decor);
    }
    return model;
  }

  /**
   * Load a Kenney CC0 vehicle GLB and optionally apply a custom Lagos paint
   * colormap (e.g. 'danfo', 'npf', 'brt', 'black', 'white', 'silver', 'burgundy').
   */
  async loadVehicle(modelName, paintVariant = null) {
    const gltf = await this._loadGLTF(`/assets/models/vehicles/${modelName}.glb`);
    const clone = gltf.scene.clone(true);

    let paintTex = null;
    if (paintVariant) {
      paintTex = await this._getVehiclePaintTexture(paintVariant);
    }

    // Reuse cached PBR glossy automotive materials & merge all static sub-meshes
    // per car so every vehicle renders in ~1-2 draw calls instead of 10-14!
    if (!this._vehMatCache) this._vehMatCache = new Map();
    const matKey = `${modelName}|${paintVariant || 'default'}`;
    let mats = this._vehMatCache.get(matKey);
    if (!mats) {
      let fallbackMap = null;
      clone.traverse((c) => {
        if (!fallbackMap && c.isMesh && c.material?.map) fallbackMap = c.material.map;
      });
      const tex = paintTex || fallbackMap || null;
      mats = {
        body: new THREE.MeshStandardMaterial({
          map: tex,
          color: new THREE.Color('#ffffff'),
          roughness: 0.21,
          metalness: 0.44,
        }),
        wheel: new THREE.MeshStandardMaterial({
          map: tex,
          color: new THREE.Color('#ffffff'),
          roughness: 0.84,
          metalness: 0.14,
        }),
      };
      this._vehMatCache.set(matKey, mats);
    }

    clone.traverse((child) => {
      if (!child.isMesh) return;
      const isWheel = child.name.includes('wheel');
      child.castShadow = !isWheel && !IS_MOBILE;
      child.receiveShadow = !isWheel;
      child.material = isWheel ? mats.wheel : mats.body;
    });

    // Merge all static body & wheel meshes inside the vehicle GLB into 1-2 batched draw calls!
    this.batchStaticGroup(clone, { quadrants: false });

    return clone;
  }

  async _getVehiclePaintTexture(variant) {
    if (this._vehiclePaintCache.has(variant)) return this._vehiclePaintCache.get(variant);

    // Load original Kenney colormap and re-tint the body paint swatches while
    // preserving black tires, dark glass, white headlights, red taillights, chrome.
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.crossOrigin = 'anonymous';
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = '/assets/models/vehicles/Textures/colormap.png';
    });

    const paletteMap = {
      danfo:    '#F5B800', // Iconic Lagos Danfo Yellow
      brt:      '#0277BD', // Lagos BRT Sky Blue
      npf:      '#14213D', // Nigeria Police Force Dark Navy
      black:    '#1C1E22', // Lekki Matte/Gloss Black SUV
      white:    '#E8ECEF', // Pearl White Prado/Camry
      silver:   '#9EA7B0', // Metallic Silver Sedan
      burgundy: '#6E1423', // Deep Wine Red SUV
      forest:   '#1E4631', // Deep Emerald Sedan
    };
    const hex = paletteMap[variant];
    if (!hex) return null;

    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);

    const imgData = ctx.getImageData(0, 0, c.width, c.height);
    const d = imgData.data;
    const target = new THREE.Color(hex);
    const tr = Math.round(target.r * 255);
    const tg = Math.round(target.g * 255);
    const tb = Math.round(target.b * 255);

    // Kenney car colormap is an 8x4 swatch grid; body paint swatches are vivid
    // saturated hues (orange, blue, green, purple, pink, yellow, beige) while
    // dark greys/blacks (tires/glass), pure white (headlights), and bottom-row
    // red (taillights) stay untouched!
    const cellW = c.width / 8;
    const cellH = c.height / 4;
    for (let y = 0; y < c.height; y++) {
      const row = Math.floor(y / cellH);
      for (let x = 0; x < c.width; x++) {
        const col = Math.floor(x / cellW);
        // Preserve dark tire/trim swatches (row 2 cols 1..5), white headlights (row 2 col 6, row 3 col 0),
        // red taillights (row 3 col 2), amber turn signals (row 3 col 1 & 6), black void (row 0 cols 3..7).
        const keep =
          (row === 0 && col >= 3) ||
          (row === 2 && col >= 1 && col <= 6) ||
          (row === 3 && (col === 0 || col === 1 || col === 2 || col === 6));
        if (keep) continue;

        const idx = (y * c.width + x) * 4;
        // Preserve subtle vertical/horizontal shading gradient inside each swatch
        const luma = (0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2]) / 255;
        const shade = 0.72 + luma * 0.42;
        d[idx]     = Math.min(255, Math.round(tr * shade));
        d[idx + 1] = Math.min(255, Math.round(tg * shade));
        d[idx + 2] = Math.min(255, Math.round(tb * shade));
      }
    }
    ctx.putImageData(imgData, 0, 0);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false; // glTF textures have flipY=false
    this._vehiclePaintCache.set(variant, tex);
    return tex;
  }

  /**
   * Load a CC0 prop GLB (Kenney, Poly Haven, or ToxSam/Polygonal Mind).
   * Preserves real PBR MeshStandardMaterial maps (normal, roughness, alpha),
   * while upgrading KHR_materials_unlit MeshBasicMaterial to MeshStandardMaterial.
   */
  async loadProp(modelName, { roughness = 0.72, metalness = 0.25, doubleSided = false } = {}) {
    const gltf = await this._loadGLTF(`/assets/models/props/${modelName}.glb`);
    const clone = gltf.scene.clone(true);

    clone.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      const src = child.material;
      if (!src) return;

      if (src.isMeshStandardMaterial || src.isMeshPhysicalMaterial) {
        const mat = src.clone();
        if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
        if (doubleSided) mat.side = THREE.DoubleSide;
        if (mat.transparent) mat.alphaTest = 0.35;
        child.material = mat;
      } else {
        const std = new THREE.MeshStandardMaterial({
          color: src.color ? src.color.clone() : new THREE.Color('#ffffff'),
          map: src.map || null,
          roughness,
          metalness,
          side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
        });
        if (std.map) std.map.colorSpace = THREE.SRGBColorSpace;
        child.material = std;
      }
    });
    return clone;
  }

  /* ------------------------------------------------------------------------ */
  /* High-Performance Static Geometry Batcher & GLB Instancer (Mobile 60fps!) */
  /* ------------------------------------------------------------------------ */

  /**
   * Normalize a geometry for safe BufferGeometryUtils.mergeGeometries():
   * converts indexed -> non-indexed, keeps ONLY (position, normal, uv),
   * and bakes the provided world matrix directly into vertices.
   */
  _prepGeometryForMerge(rawGeo, worldMatrix) {
    const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();

    // Ensure position/normal/uv are plain Float32BufferAttributes (handles quantized GLBs)
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
        continue;
      }
      const attr = g.attributes[key];
      if (attr.isInterleavedBufferAttribute || !(attr.array instanceof Float32Array)) {
        const itemSize = attr.itemSize;
        const arr = new Float32Array(attr.count * itemSize);
        for (let i = 0; i < attr.count; i++) {
          arr[i * itemSize] = attr.getX(i);
          if (itemSize > 1) arr[i * itemSize + 1] = attr.getY(i);
          if (itemSize > 2) arr[i * itemSize + 2] = attr.getZ(i);
        }
        g.setAttribute(key, new THREE.BufferAttribute(arr, itemSize));
      }
    }

    g.applyMatrix4(worldMatrix);

    const count = g.attributes.position.count;
    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return g;
  }

  /**
   * Collapse thousands of static child meshes inside `group` into minimal
   * merged draw calls grouped by (material, castShadow, optional spatial cell).
   * Also merges all THREE.Line children into ONE single THREE.LineSegments.
   * Preserves any children marked with `userData.skipBatch = true`.
   */
  batchStaticGroup(group, { quadrants = true, cellSize = 180 } = {}) {
    group.updateMatrixWorld(true);

    const meshBuckets = new Map();
    const lineBuckets = new Map();
    const keepNodes = [];
    const oldGeos = new Set();
    const tmpPos = new THREE.Vector3();

    group.traverse((obj) => {
      if (obj === group) return;
      // Check if an ancestor asked to skip batching
      let p = obj;
      while (p && p !== group) {
        if (p.userData?.skipBatch) {
          if (p === obj) keepNodes.push(obj);
          return;
        }
        p = p.parent;
      }

      if (obj.isInstancedMesh || obj.isSkinnedMesh) {
        keepNodes.push(obj);
        return;
      }

      if (obj.isMesh && obj.geometry && obj.material && !Array.isArray(obj.material)) {
        const prepped = this._prepGeometryForMerge(obj.geometry, obj.matrixWorld);
        oldGeos.add(obj.geometry);

        let qKey = '0,0';
        if (quadrants) {
          tmpPos.setFromMatrixPosition(obj.matrixWorld);
          qKey = `${Math.floor(tmpPos.x / cellSize)},${Math.floor(tmpPos.z / cellSize)}`;
        }
        const cast = obj.castShadow ? 1 : 0;
        const recv = obj.receiveShadow ? 1 : 0;
        const key = `${obj.material.uuid}|${cast}|${recv}|${qKey}`;

        let bucket = meshBuckets.get(key);
        if (!bucket) {
          bucket = { material: obj.material, castShadow: !!cast, receiveShadow: !!recv, geos: [] };
          meshBuckets.set(key, bucket);
        }
        bucket.geos.push(prepped);
      } else if (obj.isLine && !obj.isLineSegments && obj.geometry && obj.material) {
        const posAttr = obj.geometry.attributes.position;
        if (posAttr && posAttr.count >= 2) {
          let bucket = lineBuckets.get(obj.material.uuid);
          if (!bucket) {
            bucket = { material: obj.material, verts: [] };
            lineBuckets.set(obj.material.uuid, bucket);
          }
          const a = new THREE.Vector3();
          const b = new THREE.Vector3();
          for (let i = 0; i < posAttr.count - 1; i++) {
            a.fromBufferAttribute(posAttr, i).applyMatrix4(obj.matrixWorld);
            b.fromBufferAttribute(posAttr, i + 1).applyMatrix4(obj.matrixWorld);
            bucket.verts.push(a.x, a.y, a.z, b.x, b.y, b.z);
          }
          oldGeos.add(obj.geometry);
        }
      }
    });

    // Preserve skipped nodes' world transforms before clearing group
    for (const node of keepNodes) {
      node.updateMatrixWorld(true);
      group.attach(node);
    }

    // Remove all non-preserved children
    for (let i = group.children.length - 1; i >= 0; i--) {
      const child = group.children[i];
      if (!keepNodes.includes(child)) {
        group.remove(child);
      }
    }

    // Dispose raw unmerged geometries
    for (const g of oldGeos) g.dispose();

    // Emit one merged Mesh per bucket
    for (const bucket of meshBuckets.values()) {
      const merged = mergeGeometries(bucket.geos, false);
      for (const g of bucket.geos) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, bucket.material);
      mesh.castShadow = bucket.castShadow;
      mesh.receiveShadow = bucket.receiveShadow;
      group.add(mesh);
    }

    // Emit one merged LineSegments per line material
    for (const bucket of lineBuckets.values()) {
      if (bucket.verts.length === 0) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.verts, 3));
      geo.computeBoundingSphere();
      const segs = new THREE.LineSegments(geo, bucket.material);
      group.add(segs);
    }

    return group;
  }

  /**
   * Stamp a loaded GLB prop across many world transforms using InstancedMesh
   * (1 draw call per unique sub-mesh regardless of instance count!).
   * Accepts either THREE.Matrix4[] or plain { x, y, z, rx, ry, rz, s }[] items,
   * and an optional parentGroup to auto-attach when loaded.
   */
  async spawnInstancedProp(modelName, items, parentOrOpts = {}, maybeOpts = null) {
    if (!items || items.length === 0) return new THREE.Group();

    let parentGroup = null;
    let opts = {};
    if (parentOrOpts && parentOrOpts.isObject3D) {
      parentGroup = parentOrOpts;
      opts = maybeOpts || {};
    } else {
      opts = parentOrOpts || {};
    }

    const {
      scale = 1,
      castShadow = false,
      receiveShadow = true,
      roughness = 0.72,
      metalness = 0.25,
      doubleSided = false,
      alignBottom = true,
    } = opts;

    try {
      // Stagger async GLB decodes & GPU uploads on mobile/desktop (1 prop every ~35ms)
      // so initial loading NEVER causes main-thread frame freezes!
      const prevTask = this._propLoadChain || Promise.resolve();
      const myTurn = prevTask.then(() => new Promise((r) => setTimeout(r, 28)));
      this._propLoadChain = myTurn.catch(() => {});
      await myTurn;

      const model = await this.loadProp(modelName, { roughness, metalness, doubleSided });
      model.scale.setScalar(scale);
      model.updateMatrixWorld(true);

      if (alignBottom) {
        const box = new THREE.Box3().setFromObject(model);
        if (Number.isFinite(box.min.y)) {
          model.position.y -= box.min.y;
          model.updateMatrixWorld(true);
        }
      }

      // Convert plain transform descriptors { x, y, z, rx, ry, rz, s } to Matrix4
      const dummy = new THREE.Object3D();
      const matrices = items.map((it) => {
        if (it && it.isMatrix4) return it;
        dummy.position.set(it.x || 0, it.y || 0, it.z || 0);
        dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
        const s = it.s ?? 1;
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        return dummy.matrix.clone();
      });

      const byMat = new Map();
      model.traverse((obj) => {
        if (!obj.isMesh || !obj.geometry || !obj.material) return;
        const prepped = this._prepGeometryForMerge(obj.geometry, obj.matrixWorld);
        let entry = byMat.get(obj.material.uuid);
        if (!entry) {
          entry = { material: obj.material, geos: [] };
          byMat.set(obj.material.uuid, entry);
        }
        entry.geos.push(prepped);
      });

      const out = new THREE.Group();
      out.name = `inst_${modelName}`;
      out.userData.skipBatch = true;
      for (const entry of byMat.values()) {
        const merged = mergeGeometries(entry.geos, false);
        for (const g of entry.geos) g.dispose();
        if (!merged) continue;
        const inst = new THREE.InstancedMesh(merged, entry.material, matrices.length);
        inst.castShadow = castShadow;
        inst.receiveShadow = receiveShadow;
        for (let i = 0; i < matrices.length; i++) {
          inst.setMatrixAt(i, matrices[i]);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        out.add(inst);
      }

      if (parentGroup) parentGroup.add(out);
      return out;
    } catch {
      return new THREE.Group();
    }
  }
}

export const assets = new AssetManager();
export default assets;
