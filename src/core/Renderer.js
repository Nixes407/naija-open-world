import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import assets from './AssetManager.js';

/**
 * Renderer.js
 * ---------------------------------------------------------------------------
 * Owns everything that draws: the WebGL renderer, the perspective camera, the
 * scene graph, the hemisphere sky, the Lagos soil ground plane and the
 * lighting rig (sun + sky dome light + moonlight).
 *
 * The scene reacts to the time of day through `updateEnvironment()`, which is
 * fed a plain environment state object produced by `world/TimeSystem.js` - so
 * this class never needs to know *how* time is measured.
 */

/** Ground plane covers 1,400m x 1,400m across all 4 Lagos regions. */
export const WORLD_SIZE = 1400;

/** Metres covered by one ground texture tile (the texture repeats 25x). */
const GROUND_TILE_METRES = 20;

/* -------------------------------------------------------------------------- */
/* Lagos colour palette                                                        */
/* -------------------------------------------------------------------------- */

/** Nigerian soil / laterite road colour (spec). */
export const SOIL_COLOR = 0xc2956c;
/** Danfo yellow - also the player capsule colour (spec). */
export const DANFO_YELLOW = 0xffd700;

const COLORS = {
  daySkyTop: 0x87ceeb, // bright Lagos blue-white (spec)
  daySkyHorizon: 0xdcecf6,
  nightSkyTop: 0x0a0a2e, // deep blue night (spec)
  nightSkyHorizon: 0x161d4d,
  sunset: 0xff5a24, // harmattan orange/red sunset
  sunHigh: 0xfff4e2,
  sunLow: 0xff7a33,
  moon: 0x8fa8e0,
  stars: 0xfff8e7,
  /** Light bounced off the soil - the hemisphere light's ground colour. */
  soilBounce: SOIL_COLOR,
  /** At night the soil only reflects a cold moonlit blue. */
  nightBounce: 0x1b2140,
};

/* -------------------------------------------------------------------------- */
/* Sky dome shader                                                             */
/* -------------------------------------------------------------------------- */

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vDirection;

  void main() {
    vDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunsetColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDirection;
  uniform float uTwilight;
  uniform float uSunVisibility;
  uniform float uNightness;
  uniform float uHasSkyTex;
  uniform sampler2D uDaySky;
  uniform sampler2D uSunsetSky;
  uniform sampler2D uNightSky;

  varying vec3 vDirection;

  vec2 dirToEquirect(vec3 d) {
    float u = atan(d.z, d.x) / (2.0 * 3.14159265) + 0.5;
    float v = asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5;
    return vec2(u, v);
  }

  void main() {
    vec3 dir = normalize(vDirection);

    // Fallback procedural sky gradient
    float blend = smoothstep(-0.05, 0.45, dir.y);
    vec3 sky = mix(uHorizonColor, uTopColor, blend);
    float sunDot = max(dot(dir, uSunDirection), 0.0);
    float horizonBand = 1.0 - smoothstep(0.0, 0.4, abs(dir.y));
    float glow = pow(sunDot, 3.0) * horizonBand * uTwilight;
    sky = mix(sky, uSunsetColor, clamp(glow * 0.85, 0.0, 0.85));

    // Real Poly Haven 360-degree Photographic Lagos Skies (Day / Sunset / Night!)
    if (uHasSkyTex > 0.5) {
      vec2 uv = dirToEquirect(dir);
      vec3 dayCol    = texture2D(uDaySky, uv).rgb;
      vec3 sunsetCol = texture2D(uSunsetSky, uv).rgb;
      vec3 nightCol  = texture2D(uNightSky, uv).rgb;
      vec3 photoSky  = mix(dayCol, sunsetCol, clamp(uTwilight * 1.15, 0.0, 1.0));
      photoSky       = mix(photoSky, nightCol, clamp(uNightness, 0.0, 1.0));
      // Blend softly into atmospheric horizon fog right at the skyline
      float horizonHaze = 1.0 - smoothstep(-0.02, 0.14, dir.y);
      photoSky = mix(photoSky, uHorizonColor, horizonHaze * 0.45);
      sky = mix(sky, photoSky, 0.92);
    }

    // Crisp Lagos sun halo + disc.
    sky += uSunColor * pow(sunDot, 90.0) * 0.25 * uSunVisibility;
    sky += uSunColor * smoothstep(0.99935, 0.99975, sunDot) * 2.6 * uSunVisibility;

    gl_FragColor = vec4(sky, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/* -------------------------------------------------------------------------- */

export class Renderer {
  /**
   * Async factory that boots **Native WebGPU (`three/webgpu`)** automatically on
   * modern Chrome/Edge/Android/iOS/Safari browsers, falling back seamlessly to
   * WebGL2 on older browsers or headless environments.
   *
   * @param {HTMLCanvasElement} canvas
   * @returns {Promise<Renderer>}
   */
  static async create(canvas) {
    const isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    // Note: Mobile Android Chrome WebGPU (`three/webgpu` 0.186) currently exhibits
    // silent blank-swapchain failures when mixing interleaved Meshopt SkinnedMeshes,
    // dynamic CanvasTextures, and equirectangular skies on Adreno/Mali GPUs.
    // Default to battle-tested WebGL2 PBR + Poly Haven HDRI PMREM across all devices
    // so zero players ever see a blank screen, while keeping `?webgpu` opt-in ready!
    const wantWebGPU = typeof location !== 'undefined' && new URLSearchParams(location.search).has('webgpu');

    if (wantWebGPU && typeof navigator !== 'undefined' && navigator.gpu) {
      try {
        const adapter = await Promise.race([
          navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }),
          new Promise((resolve) => setTimeout(() => resolve(null), 2200)),
        ]);
        if (adapter) {
          const { WebGPURenderer } = await import('three/webgpu');
          const gpuRenderer = new WebGPURenderer({
            canvas,
            antialias: !isMobile,
            powerPreference: 'high-performance',
            alpha: false,
          });
          await gpuRenderer.init();
          if (gpuRenderer.backend?.isWebGPUBackend) {
            console.info('[NaijaOpenWorld] Native WebGPU Renderer initialized (?webgpu)!');
            return new Renderer(canvas, { externalRenderer: gpuRenderer, isWebGPU: true });
          }
          gpuRenderer.dispose?.();
        }
      } catch (err) {
        console.warn('[NaijaOpenWorld] WebGPU init fallback to WebGL2:', err?.message || err);
      }
      // If a partial WebGPU context touched the canvas, swap in a fresh canvas for WebGL2
      if (canvas.parentElement) {
        const fresh = document.createElement('canvas');
        fresh.id = canvas.id || 'game-canvas';
        fresh.className = canvas.className;
        canvas.parentElement.replaceChild(fresh, canvas);
        canvas = fresh;
      }
    }

    return new Renderer(canvas, { externalRenderer: null, isWebGPU: false });
  }

  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{ externalRenderer?: any, isWebGPU?: boolean }} [opts]
   */
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    canvas.id = 'game-canvas';

    this.isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.isWebGPU = Boolean(opts.isWebGPU && opts.externalRenderer);
    this.backendName = this.isWebGPU ? 'WebGPU' : 'WebGL2';

    /* ---------------------- Native WebGPU / WebGL2 renderer ------------------- */
    this.webgl = opts.externalRenderer || new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isMobile,
      powerPreference: 'high-performance',
      stencil: false,
      alpha: false,
    });
    this.pixelRatioScale = this.isMobile ? 0.72 : 1;
    this.qualityTier = this.isMobile ? 1 : 0;
    this.quality = this.isMobile ? 'medium' : 'high';
    this.webgl.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.35 : 2));
    this.webgl.shadowMap.enabled = true;
    this.webgl.shadowMap.type = this.isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.webgl.outputColorSpace = THREE.SRGBColorSpace;
    // ACES Filmic tone mapping + sunlit daylight exposure gives PBR asphalt,
    // architectural facades, glass towers, video billboards, and Danfo paint crisp pop.
    this.webgl.toneMapping = THREE.ACESFilmicToneMapping;
    this.webgl.toneMappingExposure = 1.26;

    /* --------------------------------- Scene --------------------------------- */
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(COLORS.daySkyHorizon, this.isMobile ? 120 : 155, this.isMobile ? 440 : 680);

    // Real Poly Haven 360° Sky IBL Environment (WebGL2 uses PMREM; WebGPU binds equirectangular directly!)
    this._pmrem = null;
    this._envRT = null;
    this._iblTexture = null;
    if (!this.isWebGPU) {
      this._pmrem = new THREE.PMREMGenerator(this.webgl);
      this._pmrem.compileEquirectangularShader();
      this._envRT = this._pmrem.fromScene(new RoomEnvironment(), 0.04);
      this._iblTexture = this._envRT.texture;
      this.scene.environment = this._iblTexture;
    }
    this.scene.environmentIntensity = this.isMobile ? 0.85 : 1.18;

    // Active Universal Adaptive Graphics profile state (read every frame by updateEnvironment & resize)
    this._gfx = {
      tier: this.isMobile ? 'MEDIUM' : 'HIGH',
      resolutionScale: this.isMobile ? 0.96 : 1.0,
      shadowsEnabled: true,
      shadowMapSize: this.isMobile ? 1024 : 2048,
      shadowExtent: this.isMobile ? 42 : 60,
      shadowUpdateEveryN: this.isMobile ? 2 : 1,
      shadowRadius: this.isMobile ? 1.5 : 2.5,
      anisotropy: this.isMobile ? 4 : 8,
      useEnvIBL: true,
      envIntensityScale: this.isMobile ? 0.85 : 1.15,
      hemiBounceLift: 1.0,
      fogNear: this.isMobile ? 65 : 85,
      fogFar: this.isMobile ? 270 : 420,
      cameraFar: 4000,
      starsEnabled: true,
    };
    this._shadowFrameCounter = 0;

    /* --------------------------------- Camera -------------------------------- */
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 4000);
    this.camera.position.set(0, 6, 10);
    this.camera.lookAt(0, 1.5, 0);

    /* ---------------------------------- Sky ---------------------------------- */
    const blankTex = new THREE.DataTexture(new Uint8Array([135, 206, 235, 255]), 1, 1);
    blankTex.needsUpdate = true;

    this._skyTextures = { day: null, sunset: null, night: null };
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color(COLORS.nightSkyTop) },
      uHorizonColor: { value: new THREE.Color(COLORS.nightSkyHorizon) },
      uSunsetColor: { value: new THREE.Color(COLORS.sunset) },
      uSunColor: { value: new THREE.Color(COLORS.sunHigh) },
      uSunDirection: { value: new THREE.Vector3(0, 1, 0) },
      uTwilight: { value: 0 },
      uSunVisibility: { value: 0 },
      uNightness: { value: 0 },
      uHasSkyTex: { value: 0 },
      uDaySky: { value: blankTex },
      uSunsetSky: { value: blankTex },
      uNightSky: { value: blankTex },
    };

    // Asynchronously load the 3 lightweight Poly Haven 360° Lagos sky panoramas
    this._loadPolyHavenSkies();

    const skyGeometry = new THREE.SphereGeometry(1800, 32, 20);
    const skyMaterial = this.isWebGPU
      ? new THREE.MeshBasicMaterial({
          color: COLORS.daySkyTop,
          side: THREE.BackSide,
          depthWrite: false,
          fog: false,
        })
      : new THREE.ShaderMaterial({
          uniforms: this.skyUniforms,
          vertexShader: SKY_VERTEX_SHADER,
          fragmentShader: SKY_FRAGMENT_SHADER,
          side: THREE.BackSide,
          depthWrite: false,
          fog: false,
        });

    this.sky = new THREE.Mesh(skyGeometry, skyMaterial);
    this.sky.name = 'Sky';
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);

    /* --------------------------------- Stars --------------------------------- */
    this.stars = this._createStars(1200);
    this.scene.add(this.stars);

    /* -------------------------------- Ground --------------------------------- */
    this.ground = this._createGround();
    this.scene.add(this.ground);
    this.scene.add(this._createWorldBoundary());

    /* -------------------------------- Lighting ------------------------------- */
    this.hemiLight = new THREE.HemisphereLight(COLORS.daySkyTop, SOIL_COLOR, 0.8);
    this.hemiLight.position.set(0, 60, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(COLORS.sunHigh, 2.4);
    this.sunLight.castShadow = true;
    const initShadowSize = this.isMobile ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(initShadowSize, initShadowSize);
    this.sunLight.shadow.camera.near = 0.5;
    this.sunLight.shadow.camera.far = 360;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.04;
    // Balanced frustum around the player keeps building & vehicle shadows crisp.
    const shadowExtent = this.isMobile ? 42 : 60;
    this.sunLight.shadow.camera.left = -shadowExtent;
    this.sunLight.shadow.camera.right = shadowExtent;
    this.sunLight.shadow.camera.top = shadowExtent;
    this.sunLight.shadow.camera.bottom = -shadowExtent;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Soft blue fill so the world stays readable after sundown.
    this.moonLight = new THREE.DirectionalLight(COLORS.moon, 0);
    this.scene.add(this.moonLight);
    this.scene.add(this.moonLight.target);

    /* --------------------------------- Scratch -------------------------------- */
    this._sunDir = new THREE.Vector3(0, 1, 0);
    this._topColor = new THREE.Color();
    this._horizonColor = new THREE.Color();
    this._sunColor = new THREE.Color();
    this._fogColor = new THREE.Color();
    this._hemiColor = new THREE.Color();
    this._tmpColor = new THREE.Color();

    this.resize();
  }

  /* ------------------------------------------------------------------------ */
  /* Construction helpers                                                      */
  /* ------------------------------------------------------------------------ */

  _loadPolyHavenSkies() {
    const loader = new THREE.TextureLoader();
    let loaded = 0;
    const onTex = (uniformKey, slotKey, url, applyEnv = false) => {
      loader.load(url, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        this.skyUniforms[uniformKey].value = tex;
        this._skyTextures[slotKey] = tex;
        loaded++;
        if (applyEnv) {
          if (this.isWebGPU) {
            this._iblTexture = tex;
            this.scene.environment = this._gfx.useEnvIBL ? tex : null;
            this.scene.environmentIntensity = this._gfx.useEnvIBL ? this._gfx.envIntensityScale : 0;
            if (this.sky?.material?.isMeshBasicMaterial) {
              this.sky.material.map = tex;
              this.sky.material.color.setHex(0xffffff);
              this.sky.material.needsUpdate = true;
            }
          } else if (this._pmrem) {
            const prevRT = this._envRT;
            this._envRT = this._pmrem.fromEquirectangular(tex);
            this._iblTexture = this._envRT.texture;
            this.scene.environment = this._gfx.useEnvIBL ? this._iblTexture : null;
            this.scene.environmentIntensity = this._gfx.useEnvIBL ? this._gfx.envIntensityScale : 0;
            prevRT?.dispose();
          }
        }
        if (loaded >= 3) {
          this.skyUniforms.uHasSkyTex.value = 1;
        }
      });
    };
    onTex('uDaySky',    'day',    '/assets/sky/lagos_day.jpg',    true);
    onTex('uSunsetSky', 'sunset', '/assets/sky/lagos_sunset.jpg', false);
    onTex('uNightSky',  'night',  '/assets/sky/lagos_night.jpg',  false);
  }

  /**
   * Cheap canvas-painted soil texture: laterite base colour + grain + a faint
   * 5m ground grid so movement is readable on an otherwise uniform plane.
   * No external assets, everything is drawn procedurally.
   */
  _createGroundTexture(size = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const rand = mulberry32(0x5eed);

    // Base: Nigerian soil / dusty road brown.
    ctx.fillStyle = `#${SOIL_COLOR.toString(16).padStart(6, '0')}`;
    ctx.fillRect(0, 0, size, size);

    // Large patchy stains (dry earth, patches of laterite).
    for (let i = 0; i < 60; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 8 + rand() * 46;
      const dark = rand() > 0.45;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = dark
        ? `rgba(122, 82, 48, ${0.03 + rand() * 0.07})`
        : `rgba(232, 200, 160, ${0.03 + rand() * 0.06})`;
      ctx.fill();
    }

    // Fine grain: subtle, so the plane reads as smooth sunbaked earth rather
    // than static when the camera moves.
    for (let i = 0; i < 11000; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.4 + rand() * 1.4;
      const light = rand() > 0.5;
      ctx.fillStyle = light
        ? `rgba(255, 236, 205, ${0.015 + rand() * 0.05})`
        : `rgba(88, 58, 32, ${0.015 + rand() * 0.06})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Faint 5m grid (each tile repeats every GROUND_TILE_METRES metres).
    const gridStep = size / 4;
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(96, 64, 34, 0.16)';
    for (let i = 0; i <= 4; i += 1) {
      const p = Math.min(i * gridStep, size - 0.5) + 0.5;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(WORLD_SIZE / GROUND_TILE_METRES, WORLD_SIZE / GROUND_TILE_METRES);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(this.webgl.capabilities.getMaxAnisotropy(), 8);
    texture.needsUpdate = true;
    return texture;
  }

  /**
   * Lush tropical Lagos ground plane (deep coastal greenery + warm earth flecks),
   * ending cleanly at the Lagos Lagoon seawall (z = 432) so the reflective Lagos
   * Lagoon water, yacht jetties, speedboats & Lekki-Ikoyi Link Bridge shine cleanly!
   */
  _createGround() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Deep tropical West African coastal grass base (matches real Lagos drone footage!)
    ctx.fillStyle = '#3f6335';
    ctx.fillRect(0, 0, size, size);

    const rng = mulberry32(0x1A605);
    // Broad organic lush foliage & sun-dappled lawn variations
    for (let i = 0; i < 160; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 18 + rng() * 54;
      const tone = rng();
      ctx.fillStyle =
        tone < 0.35 ? 'rgba(46, 82, 38, 0.32)' :
        tone < 0.72 ? 'rgba(84, 118, 62, 0.28)' :
                      'rgba(116, 102, 74, 0.16)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 2400; i++) {
      const x = rng() * size;
      const y = rng() * size;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(30,58,26,0.22)' : 'rgba(105,142,76,0.18)';
      ctx.fillRect(x, y, 2, 3);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(95, 78);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(this.webgl?.capabilities?.getMaxAnisotropy?.() || 4, 8);

    // Stop land strictly at Lagos Lagoon shoreline (z = 432) so the southern water is 100% real Lagoon!
    const shoreZ = 432;
    const northZ = -WORLD_SIZE / 2;
    const landDepth = shoreZ - northZ;
    const geometry = new THREE.PlaneGeometry(WORLD_SIZE, landDepth, 1, 1);
    const material = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.94,
      metalness: 0.0,
    });

    const ground = new THREE.Mesh(geometry, material);
    ground.name = 'Ground';
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0, (northZ + shoreZ) / 2);
    ground.receiveShadow = true;
    return ground;
  }

  /** Thin outline marking the edge of the playable 500m x 500m area. */
  _createWorldBoundary() {
    const h = WORLD_SIZE / 2 - 0.5;
    const points = [
      new THREE.Vector3(-h, 0.02, -h),
      new THREE.Vector3(h, 0.02, -h),
      new THREE.Vector3(h, 0.02, h),
      new THREE.Vector3(-h, 0.02, h),
    ];
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color: 0x8a6a45,
      transparent: true,
      opacity: 0.65,
      fog: true,
    });
    const boundary = new THREE.LineLoop(geometry, material);
    boundary.name = 'WorldBoundary';
    return boundary;
  }

  /** Star dome that fades in after sunset. */
  _createStars(count) {
    const positions = new Float32Array(count * 3);
    const rand = mulberry32(0xA11CE);
    for (let i = 0; i < count; i += 1) {
      // Uniform-ish distribution on the upper half of a sphere.
      const theta = rand() * Math.PI * 2;
      const y = 0.04 + rand() * 0.96;
      const r = Math.sqrt(1 - y * y);
      const radius = 1500;
      positions[i * 3 + 0] = Math.cos(theta) * r * radius;
      positions[i * 3 + 1] = y * radius;
      positions[i * 3 + 2] = Math.sin(theta) * r * radius;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const material = new THREE.PointsMaterial({
      color: COLORS.stars,
      size: 2.2,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });

    const stars = new THREE.Points(geometry, material);
    stars.name = 'Stars';
    stars.frustumCulled = false;
    stars.renderOrder = 0;
    return stars;
  }

  /* ------------------------------------------------------------------------ */
  /* Per-frame environment                                                     */
  /* ------------------------------------------------------------------------ */

  /**
   * Drive sky, fog, sun, stars and shadows from the current time of day.
   *
   * @param {object} env                     environment state from TimeSystem
   * @param {THREE.Vector3} env.sunDirection normalized direction *towards* the sun
   * @param {number} env.elevation           -1 (below) .. 1 (overhead)
   * @param {number} env.daylight            0 at night .. 1 in full day
   * @param {number} env.twilight            0 .. 1 at sunrise/sunset peak
   * @param {number} env.nightness           1 - daylight
   * @param {THREE.Vector3} focus            point the shadows should follow (player)
   */
  updateEnvironment(env, focus) {
    const day = env.daylight;
    const twilight = env.twilight;

    this._sunDir.copy(env.sunDirection);

    /* ------------------------------- Sky colours ------------------------------ */
    this._topColor.setHex(COLORS.nightSkyTop).lerp(this._tmpColor.setHex(COLORS.daySkyTop), day);
    this._horizonColor.setHex(COLORS.nightSkyHorizon).lerp(this._tmpColor.setHex(COLORS.daySkyHorizon), day);

    // Sunrise / sunset wash: strong at the horizon, subtle at the zenith.
    const sunset = this._tmpColor.setHex(COLORS.sunset);
    this._horizonColor.lerp(sunset, twilight * 0.6);
    this._topColor.lerp(sunset, twilight * 0.14);

    this.skyUniforms.uTopColor.value.copy(this._topColor);
    this.skyUniforms.uHorizonColor.value.copy(this._horizonColor);
    this.skyUniforms.uSunDirection.value.copy(this._sunDir);
    this.skyUniforms.uTwilight.value = twilight;
    this.skyUniforms.uSunVisibility.value = smoothstep(-0.06, 0.04, env.elevation);

    /* ---------------------------------- Fog ---------------------------------- */
    const fog = this.scene.fog;
    this._fogColor.copy(this._horizonColor).lerp(this._tmpColor.setHex(COLORS.nightSkyTop), env.nightness * 0.35);
    fog.color.copy(this._fogColor);
    // Atmospheric Lagos tropical haze — driven by active graphics profile.
    fog.near = this._gfx.fogNear;
    fog.far = this._gfx.fogFar;

    // Drive NEPA-powered streetlamps, glowing shop signs & lit apartment windows.
    assets.updateNightLighting(smoothstep(0.18, 0.72, env.nightness + twilight * 0.45));

    /* --------------------------------- Sun light ------------------------------ */
    // Warm, low sun near the horizon; crisp white when high.
    const warmth = 1 - THREE.MathUtils.clamp(env.elevation / 0.32, 0, 1);
    this._sunColor.setHex(COLORS.sunHigh).lerp(this._tmpColor.setHex(COLORS.sunLow), warmth);
    this.sunLight.color.copy(this._sunColor);
    // The sun fades through civil twilight rather than switching off at the
    // horizon, so sunset stays warm and bright instead of going grey.
    this.sunLight.intensity = 2.8 * smoothstep(-0.28, 0.12, env.elevation);

    // Keep the shadow frustum centred on the player at a fixed distance.
    this.sunLight.position.copy(focus).addScaledVector(this._sunDir, 140);
    this.sunLight.target.position.copy(focus);
    this.sunLight.target.updateMatrixWorld();
    if (this._gfx.shadowsEnabled) {
      this.sunLight.shadow.camera.updateProjectionMatrix();
    }

    // Sky dome bounce light. At dawn and dusk the sun is level with the soil so
    // the directional light barely reaches it (NdotL ~ 0); the warm glow around
    // the horizon is what actually lights Lagos at those hours. The hemisphere
    // light therefore leans towards the horizon colour and swells with the
    // twilight instead of tracking the (dark) zenith.
    this._hemiColor
      .copy(this._topColor)
      .lerp(this._horizonColor, 0.4 + 0.45 * twilight);
    const hemiGain = 1 + 0.9 * twilight;
    this.hemiLight.color.copy(this._hemiColor).multiplyScalar(hemiGain);
    this.hemiLight.groundColor
      .setHex(COLORS.soilBounce)
      .lerp(this._tmpColor.setHex(COLORS.nightBounce), env.nightness);
    const mobileLift = this.isMobile ? 0.42 : 0.16;
    this.hemiLight.intensity = (0.36 + mobileLift + 0.72 * day + 0.88 * twilight) * (this._gfx.hemiBounceLift || 1.0);

    /* -------------------------------- Moonlight ------------------------------- */
    this.moonLight.color.setHex(COLORS.moon);
    this.moonLight.intensity = 0.38 * env.nightness;
    this.moonLight.position.copy(focus).addScaledVector(this._sunDir, -120).setY(90);
    this.moonLight.target.position.copy(focus);
    this.moonLight.target.updateMatrixWorld();

    /* --------------------------------- Stars --------------------------------- */
    // Stars only come out once the sun is properly below the horizon (respecting profile toggle).
    this.stars.material.opacity = THREE.MathUtils.clamp((-env.elevation - 0.02) * 3.2, 0, 1);
    this.stars.visible = Boolean(this._gfx.starsEnabled) && this.stars.material.opacity > 0.01;

    this.skyUniforms.uNightness.value = env.nightness;
    this.scene.environment = this._gfx.useEnvIBL ? this._iblTexture : null;
    this.scene.environmentIntensity = this._gfx.useEnvIBL
      ? (this._gfx.envIntensityScale * (0.34 + 0.66 * (1 - env.nightness)))
      : 0;

    // WebGPU sky dome texture switching (Day / Sunset / Night) without GLSL ShaderMaterial
    if (this.isWebGPU && this.sky?.material?.isMeshBasicMaterial) {
      const targetTex = env.nightness > 0.62
        ? this._skyTextures.night
        : (twilight > 0.35 ? this._skyTextures.sunset : this._skyTextures.day);
      if (targetTex && this.sky.material.map !== targetTex) {
        this.sky.material.map = targetTex;
        this.sky.material.color.setHex(0xffffff);
        this.sky.material.needsUpdate = true;
      } else if (!targetTex) {
        this.sky.material.color.copy(this._topColor);
      }
    }

    /* ------------------------------- Sky follows ------------------------------ */
    this.sky.position.copy(focus);
  }

  getDrawCalls() {
    const info = this.webgl?.info?.render;
    return info ? (info.drawCalls ?? info.calls ?? 0) : 0;
  }

  /* ------------------------------------------------------------------------ */
  /* Rendering                                                                 */
  /* ------------------------------------------------------------------------ */

  /** Match the drawing buffer to the canvas CSS size. */
  resize() {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;

    const scale = this._gfx?.resolutionScale ?? 1;
    this.webgl.setPixelRatio(scale);
    this.webgl.setSize(width, height, false);

    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
  }

  /**
   * Sets exact effective pixel ratio / render scale (called by MainGameGraphicsManager
   * for both fixed profile scales and smooth Dynamic Resolution Scaling).
   */
  setResolutionScale(scale) {
    const clamped = THREE.MathUtils.clamp(Number(scale) || 1, 0.5, 2.0);
    if (this._gfx) this._gfx.resolutionScale = clamped;
    this.pixelRatioScale = clamped;
    this.resize();
    return clamped;
  }

  /** Returns the actual GPU drawing-buffer dimensions in physical pixels. */
  getBackingResolution() {
    const dom = this.webgl?.domElement;
    if (dom) {
      return { width: dom.width || 0, height: dom.height || 0 };
    }
    const size = new THREE.Vector2();
    this.webgl?.getDrawingBufferSize?.(size);
    return { width: Math.round(size.x), height: Math.round(size.y) };
  }

  /**
   * Advances throttled shadow-map cadence before render().
   * On MEDIUM (shadowUpdateEveryN = 2), renders shadows at 30Hz (half GPU cost).
   * On HIGH (shadowUpdateEveryN = 1), renders shadows every frame.
   * On LOW (shadowsEnabled = false), skips shadow pass entirely.
   */
  prepareFrameShadows() {
    if (!this.webgl?.shadowMap) return;
    if (!this._gfx.shadowsEnabled) {
      this.webgl.shadowMap.enabled = false;
      return;
    }
    const n = this._gfx.shadowUpdateEveryN || 1;
    if (n <= 1) {
      this.webgl.shadowMap.autoUpdate = true;
      return;
    }
    this.webgl.shadowMap.autoUpdate = false;
    this._shadowFrameCounter = (this._shadowFrameCounter + 1) % n;
    if (this._shadowFrameCounter === 0) {
      this.webgl.shadowMap.needsUpdate = true;
    }
  }

  /**
   * Applies a complete Universal Adaptive Graphics profile (LOW / MEDIUM / HIGH)
   * directly to the main game's WebGL2/WebGPU renderer, shadows, IBL, textures,
   * fog, camera range, and starfield.
   */
  applyGraphicsProfile(profile, resolutionScale = null) {
    if (!profile) return;

    const nextShadowsEnabled = Boolean(profile.shadowsEnabled);
    const targetScale = resolutionScale !== null ? resolutionScale : profile.drsStartScale;

    this._gfx = {
      tier: profile.id,
      resolutionScale: targetScale,
      shadowsEnabled: nextShadowsEnabled,
      shadowMapSize: profile.shadowMapSize || 1024,
      shadowExtent: profile.shadowExtent || 0,
      shadowUpdateEveryN: profile.shadowUpdateEveryN ?? 1,
      shadowRadius: profile.shadowRadius ?? 1.5,
      anisotropy: profile.anisotropy || 1,
      useEnvIBL: Boolean(profile.useEnvIBL),
      envIntensityScale: profile.envIntensityScale ?? 1.0,
      hemiBounceLift: profile.hemiBounceLift ?? 1.0,
      fogNear: profile.fogNear ?? 74,
      fogFar: profile.fogFar ?? 335,
      cameraFar: Math.max(2200, profile.cameraFar || 3200),
      starsEnabled: Boolean(profile.starsEnabled),
    };

    this.quality = String(profile.id || 'medium').toLowerCase();
    this.qualityTier = profile.id === 'HIGH' ? 0 : (profile.id === 'MEDIUM' ? 1 : 2);

    // 1. Resolution & Pixel Ratio
    this.setResolutionScale(targetScale);

    // 2. Shadow Quality, Distance & Cadence
    if (this.webgl.shadowMap) {
      this.webgl.shadowMap.enabled = nextShadowsEnabled;
    }
    this.sunLight.castShadow = nextShadowsEnabled;
    if (nextShadowsEnabled) {
      const ext = this._gfx.shadowExtent || 46;
      this.sunLight.shadow.camera.left = -ext;
      this.sunLight.shadow.camera.right = ext;
      this.sunLight.shadow.camera.top = ext;
      this.sunLight.shadow.camera.bottom = -ext;
      this.sunLight.shadow.camera.updateProjectionMatrix();
      this.sunLight.shadow.radius = this._gfx.shadowRadius;

      if (this.sunLight.shadow.mapSize.width !== this._gfx.shadowMapSize) {
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
        this.sunLight.shadow.mapSize.set(this._gfx.shadowMapSize, this._gfx.shadowMapSize);
      }
      if (this.webgl.shadowMap) {
        this.webgl.shadowMap.autoUpdate = this._gfx.shadowUpdateEveryN <= 1;
        this.webgl.shadowMap.needsUpdate = true;
      }
      this._shadowFrameCounter = 0;
    } else if (this.webgl.shadowMap) {
      this.webgl.shadowMap.autoUpdate = false;
      this.webgl.shadowMap.needsUpdate = false;
    }

    // 3. Camera Far & Fog Range
    if (this.camera.far !== this._gfx.cameraFar) {
      this.camera.far = this._gfx.cameraFar;
      this.camera.updateProjectionMatrix();
    }
    if (this.scene.fog) {
      this.scene.fog.near = this._gfx.fogNear;
      this.scene.fog.far = this._gfx.fogFar;
    }

    // 4. Environment IBL Reflections
    this.scene.environment = this._gfx.useEnvIBL ? this._iblTexture : null;
    this.scene.environmentIntensity = this._gfx.useEnvIBL ? this._gfx.envIntensityScale : 0;

    // 5. Texture Anisotropic Filtering (Three.js WebGLPrograms automatically handles
    //    shadowMap & environment shader program caching without forcing m.needsUpdate = true!)
    const maxHwAniso = this.webgl?.capabilities?.getMaxAnisotropy?.() || 1;
    const targetAniso = Math.max(1, Math.min(this._gfx.anisotropy, maxHwAniso));
    const seenTextures = new Set();

    this.scene.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        for (const texKey of ['map', 'normalMap', 'roughnessMap']) {
          const tex = m[texKey];
          if (tex && tex.isTexture && !seenTextures.has(tex)) {
            seenTextures.add(tex);
            if (tex.anisotropy !== targetAniso) {
              tex.anisotropy = targetAniso;
              if (tex.image) tex.needsUpdate = true;
            }
          }
        }
      }
    });

    // 6. Stars visibility gate
    if (!this._gfx.starsEnabled && this.stars) {
      this.stars.visible = false;
    }
  }

  /** Live diagnostic snapshot of actual GPU/Three.js renderer settings. */
  getGraphicsDiagnostics() {
    const backing = this.getBackingResolution();
    return {
      tier: this._gfx.tier,
      pixelRatio: this.webgl.getPixelRatio(),
      backingWidth: backing.width,
      backingHeight: backing.height,
      shadowsEnabled: Boolean(this.webgl.shadowMap?.enabled && this.sunLight.castShadow),
      shadowMapSize: this.sunLight.shadow.mapSize.width,
      shadowExtent: Math.abs(this.sunLight.shadow.camera.right),
      shadowUpdateEveryN: this._gfx.shadowUpdateEveryN,
      anisotropy: this._gfx.anisotropy,
      useEnvIBL: Boolean(this.scene.environment),
      environmentIntensity: Number((this.scene.environmentIntensity || 0).toFixed(2)),
      fogNear: this.scene.fog?.near ?? 0,
      fogFar: this.scene.fog?.far ?? 0,
      cameraFar: this.camera.far,
      starsEnabled: Boolean(this._gfx.starsEnabled),
    };
  }

  render() {
    this.webgl.render(this.scene, this.camera);
  }

  /* ------------------------------------------------------------------------ */
  /* Adaptive quality (keeps the frame budget when the GPU is weak)            */
  /* ------------------------------------------------------------------------ */

  /**
   * Quality tiers, best first. `scale` multiplies the device pixel ratio,
   * `shadowMapSize` is the sun shadow resolution (0 disables shadows).
   */
  static QUALITY_TIERS = [
    { name: 'high', pixelRatioScale: 1, shadowMapSize: 2048 },
    { name: 'medium', pixelRatioScale: 0.85, shadowMapSize: 1024 },
    { name: 'low', pixelRatioScale: 0.65, shadowMapSize: 0 },
  ];

  /** Move one tier down (or up) when the framerate drifts off target. */
  setQualityTier(index) {
    const clamped = THREE.MathUtils.clamp(index, 0, Renderer.QUALITY_TIERS.length - 1);
    if (clamped === this.qualityTier) return this.qualityTier;

    this.qualityTier = clamped;
    const tier = Renderer.QUALITY_TIERS[clamped];
    this.quality = tier.name;

    if (tier.shadowMapSize === 0) {
      this.webgl.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    } else {
      this.webgl.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      if (this.sunLight.shadow.mapSize.width !== tier.shadowMapSize) {
        this.sunLight.shadow.mapSize.set(tier.shadowMapSize, tier.shadowMapSize);
        // Force three.js to allocate a new depth target.
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    this.pixelRatioScale = tier.pixelRatioScale;
    this.resize();
    return this.qualityTier;
  }

  dispose() {
    this.groundTexture?.dispose();
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    this.stars.geometry.dispose();
    this.stars.material.dispose();
    this.webgl.dispose();
  }
}

/* -------------------------------------------------------------------------- */
/* Small shared helpers                                                        */
/* -------------------------------------------------------------------------- */

/** Deterministic PRNG so the procedural ground looks the same every run. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}
