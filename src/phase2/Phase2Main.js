import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import Phase2Renderer from './lighting/Phase2Renderer.js';
import { QUALITY_PRESETS, detectDefaultAndroidPreset } from './systems/QualityPresets.js';
import PerformanceMonitor from './systems/PerformanceMonitor.js';
import MainlandRoadSystem from './environment/MainlandRoadSystem.js';
import NigerianBuildingSystem from './buildings/NigerianBuildingSystem.js';
import MainlandStreetProps from './environment/MainlandStreetProps.js';
import NigerianVehicleSystem from './vehicles/NigerianVehicleSystem.js';
import NigerianNPCSystem from './npcs/NigerianNPCSystem.js';
import Phase2HUD, { DISTRICT_VIEWS, INSPECTOR_CATALOG } from './ui/Phase2HUD.js';
import assets from '../core/AssetManager.js';

/**
 * Phase2Main.js (Phase 2E — Isolated Lagos Mainland Realism Test Environment)
 * ---------------------------------------------------------------------------
 * Integrates Stage 2A (Graphics/HDRI/Presets) + 2B (Lagos Mainland Roads,
 * Ojuelegba Flyover, 6-Archetype Buildings, Mushin Market & Street Props) +
 * 2C (Vehicles & Live Traffic) + 2D (Rigged & Animated Nigerian NPCs) +
 * 2E (Android Touch Controls, Model Inspector & Performance Telemetry).
 *
 * Completely isolated at `/phase2-test.html` — does NOT touch live `/` gameplay!
 */

class Phase2LagosMainlandApp {
  constructor() {
    this.container = document.getElementById('phase2-canvas-wrap');
    this.canvas = document.createElement('canvas');
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.display = 'block';
    this.container.appendChild(this.canvas);

    this.presetKey = detectDefaultAndroidPreset(); // 'LOW' | 'MEDIUM' | 'HIGH'
    this.lightingMode = 'day';
    this.paused = false;
    this.ready = false;

    this.inspecting = false;
    this.inspectStage = new THREE.Group();
    this.inspectStage.name = 'phase2_model_inspector_stage';
    this.inspectStage.visible = false;
    this._inspectObject = null;
    this._inspectMixer = null;

    this._keys = {};
    this._lastTime = performance.now();
    this._hudAccum = 0;

    this.perf = new PerformanceMonitor();
    this.hud = new Phase2HUD({
      onSelectPreset: (id) => this.applyPreset(id),
      onSelectLighting: (mode) => this.applyLighting(mode),
      onSelectView: (v) => this.goToView(v),
      onInspectModel: (item) => this.openInspectorItem(item),
      onExitInspector: () => this.exitInspector(),
    });
  }

  async init() {
    // 1. Stage 2A — Android-Safe WebGL2 PBR Renderer (+ opt-in WebGPU) + Poly Haven HDRI
    this.hud.setLoadingStage('Stage 2A: Initializing WebGL2 PBR Renderer & Poly Haven HDRI…');
    this.gfx = await Phase2Renderer.create(this.canvas, this.presetKey);
    this.scene = this.gfx.scene;
    this.camera = this.gfx.camera;
    this.scene.add(this.inspectStage);

    await this.gfx.setLightingMood('day');
    this.hud.setBackendBadge(`${this.gfx.backend} PBR`);
    this.hud.setActivePresetButton(this.presetKey.toLowerCase());

    // Orbit + Touch Camera Controls (Android single-finger look, pinch zoom, joystick walk!)
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 145;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    // 2. Stage 2B — Lagos Mainland Roads, Drainage, Ojuelegba Flyover, Buildings & Props
    this.hud.setLoadingStage('Stage 2B: Constructing Ojuelegba Flyover, Roads & Drainage…');
    this.roads = new MainlandRoadSystem(this.scene);
    await this.roads.build();

    this.hud.setLoadingStage('Stage 2B: Constructing 6-Archetype Lagos Mainland Buildings…');
    this.buildings = new NigerianBuildingSystem(this.scene);
    await this.buildings.init();
    this.buildings.populateLagosMainlandDistrict();

    this.hud.setLoadingStage('Stage 2B: Populating Mushin Market, NEPA Poles & Street Details…');
    this.props = new MainlandStreetProps(this.scene);
    await this.props.build();

    // 3. Stage 2C — Realistic Nigerian Vehicles & Live Traffic
    this.hud.setLoadingStage('Stage 2C: Spawning Danfo, Keke Napep, Okada, BRT & Traffic…');
    this.vehicles = new NigerianVehicleSystem(this.scene);
    this.vehicles.populateTraffic();

    // 4. Stage 2D — Rigged & Animated Nigerian Population
    this.hud.setLoadingStage('Stage 2D: Rigging & Animating Nigerian Mainland NPCs…');
    this.npcs = new NigerianNPCSystem(this.scene);
    await this.npcs.populate();

    // 5. Build Model Inspector turntable floor
    this._buildInspectorTurntable();

    // Apply initial preset & hero Ojuelegba opening camera
    this.applyPreset(this.presetKey);
    this.goToView(DISTRICT_VIEWS[0]);

    // Keyboard exploration listeners (WASD / Arrow keys for desktop testing)
    window.addEventListener('keydown', (e) => { this._keys[e.code] = true; });
    window.addEventListener('keyup', (e) => { this._keys[e.code] = false; });

    this.perf.markLoaded();
    this.ready = true;
    this.hud.hideLoading();

    // Expose clean verification & diagnostic API
    this._exposeLabAPI();

    // Render frame 0 immediately & begin animation loop
    this.renderFrame(0.016);
    this._loop();
  }

  _buildInspectorTurntable() {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(8.5, 9.0, 0.35, 32),
      new THREE.MeshStandardMaterial({ color: '#2b323b', roughness: 0.78, metalness: 0.15 })
    );
    pad.position.y = -0.175;
    pad.receiveShadow = true;
    this.inspectStage.add(pad);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(8.1, 8.45, 36),
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    this.inspectStage.add(ring);
  }

  applyPreset(rawId) {
    const key = String(rawId || 'MEDIUM').toUpperCase();
    const p = QUALITY_PRESETS[key] || QUALITY_PRESETS.MEDIUM;
    this.presetKey = p.id;
    this.gfx.applyQualityPreset(p.id);
    this.buildings?.applyLodBias(p.lodBias);
    this.vehicles?.applyDensity(p.maxTrafficVehicles);
    this.vehicles?.applyLodBias(p.lodBias);
    this.npcs?.applyPresetLimits(p.maxVisibleNPCs, p.npcCullDistance);
    this.hud.setActivePresetButton(p.id.toLowerCase());
  }

  async applyLighting(mode) {
    this.lightingMode = mode === 'sunset' ? 'sunset' : 'day';
    await this.gfx.setLightingMood(this.lightingMode);
    this.props?.setSunsetLighting(this.lightingMode === 'sunset');
    this.hud.setActiveLightingButton(this.lightingMode);
  }

  goToView(view) {
    if (!view) return;
    if (this.inspecting) this.exitInspector();
    this.camera.position.set(view.pos[0], view.pos[1], view.pos[2]);
    this.controls.target.set(view.target[0], view.target[1], view.target[2]);
    this.controls.update();
  }

  setCamera(px, py, pz, tx, ty, tz) {
    this.camera.position.set(px, py, pz);
    this.controls.target.set(tx, ty, tz);
    this.controls.update();
  }

  _setCityVisible(visible) {
    this.roads.group.visible = visible;
    this.buildings.group.visible = visible;
    this.props.group.visible = visible;
    this.vehicles.group.visible = visible;
    this.npcs.group.visible = visible;
  }

  _clearInspectObject() {
    if (this._inspectMixer) {
      this._inspectMixer.stopAllAction();
      this._inspectMixer = null;
    }
    if (this._inspectObject) {
      assets.disposeObject3D(this._inspectObject, { disposeSharedTextures: false });
      this.inspectStage.remove(this._inspectObject);
      this._inspectObject = null;
    }
  }

  async openInspectorItem(item) {
    this.inspecting = true;
    this._setCityVisible(false);
    this.inspectStage.visible = true;
    this._clearInspectObject();

    const [kind, key] = item.id.split(':');
    let obj = null;

    if (kind === 'veh') {
      obj = this.vehicles.buildVehicle(key, { withRider: true });
    } else if (kind === 'bld') {
      const tmp = new NigerianBuildingSystem(this.inspectStage);
      tmp._mats = this.buildings._mats;
      tmp._phTemplates = this.buildings._phTemplates;
      obj = tmp.createBuilding({
        archetype: key,
        x: 0,
        z: 0,
        width: key === 'mushinShopRow' ? 14 : 12,
        depth: 9.2,
        floors: key === 'surulereApartment' ? 3 : 2,
        wallMatKey: key === 'yabaHeritage' ? 'plasterCream' : 'plasterYellow',
        roofMatKey: key === 'yabaHeritage' ? 'roofTerracotta' : 'roofZinc',
        label: 'OLUWOLE HOUSE',
      });
      this.inspectStage.remove(tmp.group);
      this.inspectStage.add(obj);
    } else if (kind === 'npc') {
      const specs = {
        trader:    { role: 'Market Trader', gender: 'female', mode: 'idle', top: '#c2410c', bot: '#1e3a8a', skin: '#5c361e', ankara: true, gele: true },
        conductor: { role: 'Danfo Conductor', gender: 'male', mode: 'idle', top: '#b91c1c', bot: '#1f2937', skin: '#4a2b18' },
        hawker:    { role: 'Street Hawker', gender: 'female', mode: 'walk', top: '#eab308', bot: '#7c2d12', skin: '#6d4126', ankara: true, hawker: true },
        police:    { role: 'Patrol Officer', gender: 'male', mode: 'idle', top: '#111827', bot: '#111827', skin: '#3e2313', roleTag: 'police' },
        guard:     { role: 'Security Guard', gender: 'male', mode: 'idle', top: '#1e3a5f', bot: '#0f172a', skin: '#5c361e', roleTag: 'guard' },
      };
      const built = await this.npcs.createRiggedNPC(specs[key] || specs.trader);
      obj = built.root;
      this._inspectMixer = built.mixer;
      this._inspectMixer.update(0.1);
    }

    if (obj) {
      if (obj.parent !== this.inspectStage) this.inspectStage.add(obj);
      this._inspectObject = obj;

      obj.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(obj);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      bb.getSize(size);
      bb.getCenter(center);

      let tris = 0;
      let meshes = 0;
      obj.traverse((c) => {
        if (c.isMesh && c.geometry) {
          meshes++;
          const idx = c.geometry.index;
          tris += idx ? idx.count / 3 : (c.geometry.attributes.position?.count || 0) / 3;
        }
      });

      const radius = Math.max(size.x, size.y, size.z) * 0.85;
      const dist = Math.max(2.6, radius * 2.15);
      this.camera.position.set(
        center.x + dist * 0.72,
        center.y + Math.max(1.1, size.y * 0.42),
        center.z + dist * 0.88
      );
      this.controls.target.set(center.x, center.y, center.z);
      this.controls.update();

      this.hud.setInspectMeta(
        `<b>${item.label}</b><br/>Dimensions: ${size.x.toFixed(1)}m × ${size.y.toFixed(1)}m × ${size.z.toFixed(1)}m<br/>Meshes: ${meshes} · Est. Tris: ${Math.round(tris).toLocaleString()}`
      );
    }
  }

  exitInspector() {
    this.inspecting = false;
    this._clearInspectObject();
    this.inspectStage.visible = false;
    this._setCityVisible(true);
    this.goToView(DISTRICT_VIEWS[0]);
  }

  _updateMovement(dt) {
    let moveX = this.hud.joystick.x;
    let moveZ = this.hud.joystick.y;

    if (this._keys['KeyW'] || this._keys['ArrowUp']) moveZ -= 1;
    if (this._keys['KeyS'] || this._keys['ArrowDown']) moveZ += 1;
    if (this._keys['KeyA'] || this._keys['ArrowLeft']) moveX -= 1;
    if (this._keys['KeyD'] || this._keys['ArrowRight']) moveX += 1;

    if (Math.abs(moveX) < 0.04 && Math.abs(moveZ) < 0.04) return;

    const speed = 18 * dt;
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

    const delta = new THREE.Vector3()
      .addScaledVector(forward, -moveZ * speed)
      .addScaledVector(right, moveX * speed);

    this.camera.position.add(delta);
    this.controls.target.add(delta);
    this.camera.position.x = THREE.MathUtils.clamp(this.camera.position.x, -85, 85);
    this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z, -75, 75);
    this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -80, 80);
    this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -70, 70);
  }

  _formatHudSnapshot() {
    const m = this.perf.getSnapshot();
    return {
      preset: m.quality,
      backend: m.backend,
      fps: m.fps,
      avgFps: m.avgFps,
      frameMs: m.frameMs,
      drawCalls: m.drawCalls,
      triangles: m.triangles,
      geometries: m.geometries,
      textures: m.textures,
      activeVehicles: m.visibleVehicles,
      visibleNPCs: m.visibleNPCs,
      totalNPCs: m.totalNPCs,
      lod0: m.activeLodCounts?.lod0 ?? 0,
      lod1: m.activeLodCounts?.lod1 ?? 0,
      lod2: m.activeLodCounts?.lod2 ?? 0,
      loadTimeMs: m.loadTimeMs,
    };
  }

  renderFrame(dt = 0.016) {
    const t0 = performance.now();
    this._updateMovement(dt);
    this.controls.update();

    let lodCounts = { lod0: 0, lod1: 0, lod2: 0 };

    if (this.inspecting) {
      if (this._inspectObject) {
        this._inspectObject.rotation.y += dt * 0.25;
        if (this._inspectObject.isLOD) this._inspectObject.update(this.camera);
      }
      if (this._inspectMixer) this._inspectMixer.update(dt);
    } else {
      lodCounts = this.buildings.updateLODs(this.camera);
      this.props.update(dt, this.camera);
      this.vehicles.update(dt, this.camera);
      this.npcs.update(dt, this.camera);
    }

    this.gfx.updateShadowFocus(this.controls.target);
    this.gfx.render();

    const cpuMs = performance.now() - t0;
    this.perf.recordFrame(this.gfx.renderer, cpuMs, {
      quality: this.presetKey,
      backend: this.gfx.backend,
      visibleVehicles: this.inspecting ? (this._inspectObject ? 1 : 0) : this.vehicles.getActiveCount(),
      totalVehicles: this.vehicles.movingVehicles.length + this.vehicles.parkedVehicles.length,
      visibleNPCs: this.inspecting ? (this._inspectMixer ? 1 : 0) : this.npcs.visibleCount,
      totalNPCs: this.npcs.npcs.length,
      activeLodCounts: lodCounts,
    });

    this._hudAccum += dt;
    if (this.paused || this._hudAccum >= 0.22) {
      this._hudAccum = 0;
      this.hud.updateStats(this._formatHudSnapshot());
    }
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    if (this.paused) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTime) / 1000));
    this._lastTime = now;
    this.renderFrame(dt);
  }

  _exposeLabAPI() {
    window.__PHASE2_LAB__ = {
      isReady: () => this.ready,
      setPaused: (v) => { this.paused = !!v; },
      renderFrame: (dt = 0.016) => this.renderFrame(dt),
      setPreset: (id) => { this.applyPreset(id); this.renderFrame(0.016); return this._formatHudSnapshot(); },
      setLighting: async (mode) => { await this.applyLighting(mode); this.renderFrame(0.016); return this.lightingMode; },
      setView: (viewId) => {
        const v = DISTRICT_VIEWS.find((d) => d.id === viewId);
        if (v) {
          this.hud.setActiveViewButton(v.id);
          this.goToView(v);
          this.renderFrame(0.016);
        }
        return v || null;
      },
      setCamera: (px, py, pz, tx, ty, tz) => {
        this.setCamera(px, py, pz, tx, ty, tz);
        this.renderFrame(0.016);
      },
      inspectModel: async (itemId) => {
        const item = INSPECTOR_CATALOG.find((c) => c.id === itemId);
        if (!item) return null;
        this.hud._setInspectorOpen(true);
        this.hud._highlightInspectBtn(item.id);
        await this.openInspectorItem(item);
        this.renderFrame(0.016);
        return this._formatHudSnapshot();
      },
      exitInspector: () => {
        this.hud._setInspectorOpen(false);
        this.exitInspector();
        this.renderFrame(0.016);
      },
      getStats: () => ({
        ...this._formatHudSnapshot(),
        lighting: this.lightingMode,
        inspecting: this.inspecting,
        buildingCount: this.buildings.buildingRegistry.length,
        vehicleTotal: this.vehicles.movingVehicles.length + this.vehicles.parkedVehicles.length,
      }),
      testMemoryDisposal: () => {
        const before = this.gfx.renderer.info.memory.geometries;
        const tempDanfo = this.vehicles.buildVehicle('danfo');
        this.scene.add(tempDanfo);
        this.gfx.render();
        const peak = this.gfx.renderer.info.memory.geometries;
        assets.disposeObject3D(tempDanfo, { disposeSharedTextures: false });
        this.scene.remove(tempDanfo);
        this.gfx.render();
        const after = this.gfx.renderer.info.memory.geometries;
        return { before, peak, after, leaked: Math.max(0, after - before) };
      },
    };
  }
}

const app = new Phase2LagosMainlandApp();
app.init().catch((err) => {
  console.error('[Phase2Lab] Fatal boot error:', err);
  const el = document.getElementById('p2-load-stage');
  if (el) el.textContent = `Boot error: ${err.message}`;
});
