import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import assets from '../core/AssetManager.js';

/**
 * Phase1AssetLab.js
 * ---------------------------------------------------------------------------
 * Isolated Three.js verification harness & Lagos street diorama for the 11
 * acquired & Android-optimized Phase 1 Poly Haven CC0 assets:
 *
 *  - 4 Meshopt GLB models with LOD0 + simplified LOD1 switching + instancing test
 *  - 5 shared 1024x1024 PBR texture materials (Diffuse + OpenGL Normal + Roughness)
 *  - 2 1K .hdr PMREM lighting environments (Midday + Golden Hour Sunset)
 *
 * Does NOT touch or modify live gameplay or existing world files.
 */

const PHASE1_MODELS = ['rollershutter_door', 'utility_box_01', 'security_light', 'potted_plant_04'];
const PHASE1_TEXTURES = ['asphalt_04', 'corrugated_iron', 'yellow_plaster_02', 'herringbone_concrete_tile_03', 'concrete_tile_facade'];
const PHASE1_HDRIS = ['kloofendal_48d_partly_cloudy_puresky', 'sunset_jhbcentral'];

const canvas = document.getElementById('lab-canvas');
const statsEl = document.getElementById('lab-stats');
const checklistEl = document.getElementById('lab-checklist');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 220);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const sun = new THREE.DirectionalLight(0xfff5dc, 2.2);
sun.position.set(16, 22, 14);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.near = 2;
sun.shadow.camera.far = 70;
const d = 16;
sun.shadow.camera.left = -d;
sun.shadow.camera.right = d;
sun.shadow.camera.top = d;
sun.shadow.camera.bottom = -d;
scene.add(sun);

const hemi = new THREE.HemisphereLight(0xcbe8ff, 0x3b352c, 0.55);
scene.add(hemi);

const verificationReport = {
  ready: false,
  activeHdri: null,
  activeCamera: 'diorama',
  models: {},
  textures: {},
  hdris: {},
  instancingTest: null,
  disposeTest: null,
  renderMetrics: null,
  errors: [],
};

const lodNodes = [];
let activeRoot = new THREE.Group();
scene.add(activeRoot);

const CAMERA_PRESETS = {
  diorama: { pos: [7.8, 4.4, 12.6], target: [-1.4, 1.85, -0.6] },
  models: { pos: [-1.2, 2.05, 9.6], target: [-1.2, 1.25, 3.2] },
  lod1: { pos: [0.0, 6.2, 34.0], target: [0.0, 1.5, 0.0] },
};

function setCameraPreset(name) {
  const p = CAMERA_PRESETS[name];
  if (!p) return;
  camera.position.set(...p.pos);
  controls.target.set(...p.target);
  controls.update();
  verificationReport.activeCamera = name;
  document.querySelectorAll('[data-cam]').forEach((b) => b.classList.toggle('active', b.dataset.cam === name));
}

async function applyHdri(hdriId) {
  const bundle = await assets.loadPolyHavenHDRI(hdriId, renderer);
  scene.environment = bundle.envMap;
  scene.background = bundle.envMap;
  scene.backgroundBlurriness = 0.04;
  if (hdriId === 'sunset_jhbcentral') {
    sun.color.setHex(0xff9b54);
    sun.intensity = 1.85;
    sun.position.set(-18, 9, 12);
    renderer.toneMappingExposure = 1.15;
  } else {
    sun.color.setHex(0xfff6e0);
    sun.intensity = 2.35;
    sun.position.set(16, 22, 14);
    renderer.toneMappingExposure = 1.05;
  }
  verificationReport.activeHdri = hdriId;
  document.querySelectorAll('[data-hdri]').forEach((b) => b.classList.toggle('active', b.dataset.hdri === hdriId));
}

function measureObject(obj) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  box.getSize(size);
  let meshes = 0;
  let tris = 0;
  let hasMap = false;
  let hasNormal = false;
  let hasRough = false;
  const matIds = new Set();
  obj.traverse((c) => {
    if (!c.isMesh) return;
    meshes++;
    const g = c.geometry;
    if (g.index) tris += Math.floor(g.index.count / 3);
    else if (g.attributes.position) tris += Math.floor(g.attributes.position.count / 3);
    const mats = Array.isArray(c.material) ? c.material : [c.material];
    for (const m of mats) {
      if (!m) continue;
      matIds.add(m.uuid);
      if (m.map) hasMap = true;
      if (m.normalMap) hasNormal = true;
      if (m.roughnessMap) hasRough = true;
    }
  });
  return {
    meshes,
    materials: matIds.size,
    triangles: tris,
    hasDiffuseMap: hasMap,
    hasNormalMap: hasNormal,
    hasRoughnessMap: hasRough,
    dimensionsMeters: [Number(size.x.toFixed(2)), Number(size.y.toFixed(2)), Number(size.z.toFixed(2))],
    animationsCount: obj.userData?.polyHaven?.animationsCount ?? 0,
  };
}

function makeLabelSprite(text, accent = '#38bdf8') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 68;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(10, 15, 28, 0.90)';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, c.width - 4, c.height - 4);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 21px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.25, 0.30, 1);
  return sp;
}

async function waitForTexturesLoaded(materials) {
  const promises = [];
  for (const m of materials) {
    for (const k of ['map', 'normalMap', 'roughnessMap']) {
      const tex = m[k];
      if (!tex || !tex.image) {
        if (tex) {
          promises.push(new Promise((resolve) => {
            const iv = setInterval(() => {
              if (tex.image && tex.image.complete) {
                clearInterval(iv);
                resolve();
              }
            }, 40);
            setTimeout(() => { clearInterval(iv); resolve(); }, 4000);
          }));
        }
      }
    }
  }
  await Promise.all(promises);
}

async function buildScene() {
  const manifest = await assets.loadPolyHavenManifest();

  // 1. Load & verify all 5 shared PBR materials
  const mats = {};
  const repeats = {
    asphalt_04: [5, 3],
    herringbone_concrete_tile_03: [6, 2],
    yellow_plaster_02: [3, 2],
    corrugated_iron: [4, 2],
    concrete_tile_facade: [3, 3],
  };
  const roughnesses = {
    asphalt_04: 0.92,
    herringbone_concrete_tile_03: 0.88,
    yellow_plaster_02: 0.9,
    corrugated_iron: 0.58,
    concrete_tile_facade: 0.82,
  };
  const metalnesses = {
    corrugated_iron: 0.55,
  };

  for (const id of PHASE1_TEXTURES) {
    const [rx, ry] = repeats[id];
    const m = await assets.createPolyHavenPBRMaterial(id, {
      repeatX: rx,
      repeatY: ry,
      roughness: roughnesses[id],
      metalness: metalnesses[id] || 0.0,
    });
    mats[id] = m;
    verificationReport.textures[id] = {
      ok: Boolean(m.map && m.normalMap && m.roughnessMap),
      sharedCacheHit: (await assets.createPolyHavenPBRMaterial(id, {
        repeatX: rx,
        repeatY: ry,
        roughness: roughnesses[id],
        metalness: metalnesses[id] || 0.0,
      })) === m,
      bytes: manifest.assets?.[id]?.optimizedBytes || 0,
    };
  }
  await waitForTexturesLoaded(Object.values(mats));

  // ── LAGOS STREET DIORAMA (uses all 5 Phase 1 PBR materials) ──
  // Roadway (asphalt_04)
  const road = new THREE.Mesh(new THREE.PlaneGeometry(24, 9), mats.asphalt_04);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, 5.5);
  road.receiveShadow = true;
  activeRoot.add(road);

  // Interlocking Sidewalk (herringbone_concrete_tile_03)
  const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(24, 0.16, 6.5), mats.herringbone_concrete_tile_03);
  sidewalk.position.set(0, 0.08, -2.0);
  sidewalk.receiveShadow = true;
  activeRoot.add(sidewalk);

  // Left Building: Lagos Island / Ikeja Commercial Shopfront (yellow_plaster_02 + corrugated_iron roof)
  const shopWall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.2, 4.4), mats.yellow_plaster_02);
  shopWall.position.set(-4.2, 2.26, -4.4);
  shopWall.castShadow = true;
  shopWall.receiveShadow = true;
  activeRoot.add(shopWall);

  const zincRoof = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.14, 5.4), mats.corrugated_iron);
  zincRoof.position.set(-4.2, 4.55, -4.1);
  zincRoof.rotation.x = 0.16;
  zincRoof.castShadow = true;
  activeRoot.add(zincRoof);

  // Right Building: Victoria Island Modern Office Wing (concrete_tile_facade)
  const viOffice = new THREE.Mesh(new THREE.BoxGeometry(7.4, 6.2, 4.8), mats.concrete_tile_facade);
  viOffice.position.set(4.5, 3.26, -4.6);
  viOffice.castShadow = true;
  viOffice.receiveShadow = true;
  activeRoot.add(viOffice);

  // ── 2. Load & verify all 4 Meshopt LOD models individually + integrated in diorama ──
  // Keep THREE.LOD root scale at (1,1,1) and scale inner levels so LOD world distances trigger accurately!
  const pedestalX = [-3.6, -1.2, 1.2, 3.6];
  const pedMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.2 });

  for (let i = 0; i < PHASE1_MODELS.length; i++) {
    const id = PHASE1_MODELS[i];
    const lodObj = await assets.loadPolyHavenLODModel(id, { lodDistance: 22, castShadow: true, receiveShadow: true });
    lodNodes.push(lodObj);

    const lod0Stats = measureObject(lodObj.levels[0].object);
    const lod1Stats = lodObj.levels[1] ? measureObject(lodObj.levels[1].object) : null;
    verificationReport.models[id] = {
      ok: lod0Stats.meshes > 0 && lod0Stats.triangles > 0 && lod0Stats.hasDiffuseMap,
      lod0: lod0Stats,
      lod1: lod1Stats,
      lodLevelCount: lodObj.levels.length,
      lod0Bytes: manifest.assets?.[id]?.lods?.lod0?.bytes || 0,
      lod1Bytes: manifest.assets?.[id]?.lods?.lod1?.bytes || 0,
    };

    // Standalone inspection pedestal along foreground (z = +3.2)
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.92, 0.22, 24), pedMat);
    ped.position.set(pedestalX[i], 0.11, 3.2);
    ped.receiveShadow = true;
    activeRoot.add(ped);

    const box = new THREE.Box3().setFromObject(lodObj.levels[0].object);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const targetSize = id === 'rollershutter_door' ? 1.85 : (id === 'potted_plant_04' ? 1.25 : 1.15);
    const scale = targetSize / maxDim;

    for (const lvl of lodObj.levels) {
      lvl.object.scale.setScalar(scale);
      lvl.object.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    }
    lodObj.position.set(pedestalX[i], 0.22, 3.2);
    activeRoot.add(lodObj);

    const lbl = makeLabelSprite(`${id} (${lod0Stats.triangles}→${lod1Stats?.triangles ?? '?'}t)`);
    lbl.position.set(pedestalX[i], 0.22 + size.y * scale + 0.36, 3.2);
    activeRoot.add(lbl);
  }

  // Also mount contextual copies on the Lagos buildings at true architectural scale
  const mountedShutter = await assets.loadPolyHavenLODModel('rollershutter_door', { lodDistance: 22, castShadow: true });
  mountedShutter.position.set(-4.2, 0.16, -2.14);
  for (const lvl of mountedShutter.levels) lvl.object.scale.setScalar(1.05);
  lodNodes.push(mountedShutter);
  activeRoot.add(mountedShutter);

  const mountedUtility = await assets.loadPolyHavenLODModel('utility_box_01', { lodDistance: 22, castShadow: true });
  mountedUtility.position.set(-1.35, 1.45, -2.16);
  for (const lvl of mountedUtility.levels) lvl.object.scale.setScalar(1.1);
  lodNodes.push(mountedUtility);
  activeRoot.add(mountedUtility);

  const mountedLight = await assets.loadPolyHavenLODModel('security_light', { lodDistance: 22, castShadow: true });
  mountedLight.position.set(-4.2, 3.65, -2.12);
  for (const lvl of mountedLight.levels) lvl.object.scale.setScalar(1.3);
  lodNodes.push(mountedLight);
  activeRoot.add(mountedLight);

  // ── 3. Android Instancing Test (8× LOD1 potted_plant_04 preserving GLTF child node transforms!) ──
  const plantSrc = await assets.loadPolyHavenModel('potted_plant_04', { lod: 1 });
  plantSrc.updateMatrixWorld(true);
  const instMeshes = [];
  plantSrc.traverse((c) => { if (c.isMesh) instMeshes.push(c); });
  const instancePositions = [
    [1.4, 0.16, -1.8], [3.0, 0.16, -1.8], [6.0, 0.16, -1.8], [7.6, 0.16, -1.8],
    [-8.4, 0.16, -1.8], [-6.8, 0.16, -1.8], [9.2, 0.16, -1.8], [10.6, 0.16, -1.8],
  ];
  let instDrawCalls = 0;
  const dummy = new THREE.Object3D();
  const finalMatrix = new THREE.Matrix4();
  for (const srcMesh of instMeshes) {
    const im = new THREE.InstancedMesh(srcMesh.geometry, srcMesh.material, instancePositions.length);
    im.castShadow = false; // Mobile optimization: foliage instances skip shadow-caster pass
    im.receiveShadow = true;
    instancePositions.forEach((p, idx) => {
      dummy.position.set(p[0], p[1], p[2]);
      dummy.rotation.set(0, idx * 0.9, 0);
      dummy.scale.setScalar(1.85);
      dummy.updateMatrix();
      finalMatrix.multiplyMatrices(dummy.matrix, srcMesh.matrixWorld);
      im.setMatrixAt(idx, finalMatrix);
    });
    im.instanceMatrix.needsUpdate = true;
    activeRoot.add(im);
    instDrawCalls++;
  }
  verificationReport.instancingTest = {
    model: 'potted_plant_04 (LOD1)',
    instances: instancePositions.length,
    drawCalls: instDrawCalls,
    ok: instDrawCalls > 0 && instDrawCalls <= 6,
  };

  // ── 4. Load & verify both 1K .hdr PMREM environments ──
  for (const hId of PHASE1_HDRIS) {
    const b = await assets.loadPolyHavenHDRI(hId, renderer);
    verificationReport.hdris[hId] = {
      ok: Boolean(b.envMap),
      bytes: manifest.assets?.[hId]?.optimizedBytes || 0,
    };
  }
  await applyHdri('kloofendal_48d_partly_cloudy_puresky');

  setCameraPreset('diorama');
  verificationReport.ready = true;
  renderChecklist();
}

function renderChecklist() {
  const rows = [];
  for (const [id, r] of Object.entries(verificationReport.models)) {
    rows.push(`<div class="chk-row"><span>Model: <b>${id}</b> (${r.lod0.triangles}→${r.lod1?.triangles}t)</span><span class="${r.ok ? 'ok' : 'fail'}">${r.ok ? 'PASS' : 'FAIL'}</span></div>`);
  }
  for (const [id, r] of Object.entries(verificationReport.textures)) {
    rows.push(`<div class="chk-row"><span>PBR: <b>${id}</b> (shared:${r.sharedCacheHit ? 'Y' : 'N'})</span><span class="${r.ok ? 'ok' : 'fail'}">${r.ok ? 'PASS' : 'FAIL'}</span></div>`);
  }
  for (const [id, r] of Object.entries(verificationReport.hdris)) {
    rows.push(`<div class="chk-row"><span>HDRI: <b>${id}</b></span><span class="${r.ok ? 'ok' : 'fail'}">${r.ok ? 'PASS' : 'FAIL'}</span></div>`);
  }
  if (verificationReport.instancingTest) {
    const it = verificationReport.instancingTest;
    rows.push(`<div class="chk-row"><span>Instancing: <b>${it.instances}× plants</b> (${it.drawCalls} calls)</span><span class="${it.ok ? 'ok' : 'fail'}">${it.ok ? 'PASS' : 'FAIL'}</span></div>`);
  }
  if (verificationReport.disposeTest) {
    const dt = verificationReport.disposeTest;
    rows.push(`<div class="chk-row"><span>Dispose Test: geom ${dt.geomsBefore}→${dt.geomsAfter}</span><span class="${dt.ok ? 'ok' : 'fail'}">${dt.ok ? 'PASS' : 'FAIL'}</span></div>`);
  }
  checklistEl.innerHTML = rows.join('');
}

async function runDisposeVerification() {
  const temp = await assets.loadPolyHavenModel('utility_box_01', { lod: 0 });
  const clonedGeo = [];
  temp.traverse((c) => {
    if (c.isMesh) {
      c.geometry = c.geometry.clone();
      clonedGeo.push(c.geometry);
    }
  });
  scene.add(temp);
  renderer.render(scene, camera);
  const geomsBefore = renderer.info.memory.geometries;
  scene.remove(temp);
  assets.disposeObject3D(temp, { disposeSharedTextures: false });
  renderer.render(scene, camera);
  const geomsAfter = renderer.info.memory.geometries;
  verificationReport.disposeTest = {
    geomsBefore,
    geomsAfter,
    freedGeometries: geomsBefore - geomsAfter,
    ok: geomsAfter < geomsBefore,
  };
  renderChecklist();
  return verificationReport.disposeTest;
}

// Wire buttons
document.querySelectorAll('[data-cam]').forEach((b) => {
  b.addEventListener('click', () => setCameraPreset(b.dataset.cam));
});
document.querySelectorAll('[data-hdri]').forEach((b) => {
  b.addEventListener('click', () => applyHdri(b.dataset.hdri));
});
document.getElementById('btn-dispose-test')?.addEventListener('click', () => runDisposeVerification());

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

let frameCount = 0;
let lastFpsAt = performance.now();
let fps = 60;
let lastFrameMs = 16.6;

let paused = false;
function renderFrame() {
  const t0 = performance.now();
  controls.update();
  for (const lod of lodNodes) lod.update(camera);
  renderer.render(scene, camera);
  lastFrameMs = performance.now() - t0;

  frameCount++;
  const now = performance.now();
  if (now - lastFpsAt >= 500) {
    fps = Math.round((frameCount * 1000) / (now - lastFpsAt));
    frameCount = 0;
    lastFpsAt = now;
  }

  const activeLodLevels = lodNodes.map((l) => l.getCurrentLevel());
  verificationReport.renderMetrics = {
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
    fps,
    frameMs: Number(lastFrameMs.toFixed(2)),
    activeLodLevels,
  };

  statsEl.innerHTML =
    `Draw Calls: <b>${renderer.info.render.calls}</b> · Triangles: <b>${renderer.info.render.triangles.toLocaleString()}</b><br>` +
    `GPU Mem: <b>${renderer.info.memory.geometries}</b> geoms · <b>${renderer.info.memory.textures}</b> tex · Active LODs: [${activeLodLevels.slice(0, 4).join(',')}]<br>` +
    `Perf: <b>${fps} FPS</b> (${lastFrameMs.toFixed(1)} ms/frame) · HDRI: <b>${verificationReport.activeHdri || '...'}</b>`;
}

function tick() {
  requestAnimationFrame(tick);
  if (!paused) renderFrame();
}

window.__PHASE1_LAB = {
  report: verificationReport,
  setCameraPreset: (n) => { setCameraPreset(n); renderFrame(); },
  applyHdri: async (h) => { await applyHdri(h); renderFrame(); },
  setPaused: (v) => { paused = Boolean(v); if (!paused) renderFrame(); },
  renderFrame,
  runDisposeVerification,
  getMetrics: () => verificationReport.renderMetrics,
};

buildScene()
  .then(() => runDisposeVerification())
  .catch((err) => {
    verificationReport.errors.push(err?.message || String(err));
    statsEl.textContent = `ERROR: ${err?.message || err}`;
  });

tick();
