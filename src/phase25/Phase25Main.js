import * as THREE from 'three';
import Phase25Renderer from './lighting/Phase25Renderer.js';
import MainlandRoadSystem25 from './environment/MainlandRoadSystem25.js';
import NigerianBuildingSystem25 from './buildings/NigerianBuildingSystem25.js';
import MainlandStreetProps25 from './environment/MainlandStreetProps25.js';
import NigerianVehicleSystem25 from './vehicles/NigerianVehicleSystem25.js';
import NigerianNPCSystem25 from './npcs/NigerianNPCSystem25.js';
import PerformanceMonitor25 from './systems/PerformanceMonitor25.js';
import Phase25HUD from './ui/Phase25HUD.js';

/**
 * Phase25Main.js — Isolated Entry Controller for `/phase25-test.html`
 * ---------------------------------------------------------------------------
 * Orchestrates Phase 2.5 Visual Polish, Realism Refinement & Android
 * Performance Optimization without modifying `/`, `/phase1-test.html`, or
 * `/phase2-test.html`.
 */

const CAMERA_VIEWS_25 = {
  ojuelegba: { pos: [-20.8, 4.6, 12.2], target: [6.0, 2.8, -3.5] },
  mushin: { pos: [17.5, 4.4, 10.6], target: [31.0, 2.2, 18.8] },
  yaba: { pos: [-30.0, 4.6, 11.4], target: [-15.0, 2.8, -14.0] },
  commercial: { pos: [46.0, 5.2, 10.8], target: [16.0, 3.4, -18.0] },
  backstreet: { pos: [-16.0, 4.4, -39.5], target: [-41.0, 3.0, -52.5] },
  building: { pos: [-48.5, 5.4, -6.2], target: [-49.0, 5.6, -21.0] },
};

class Phase25App {
  constructor() {
    this.canvas = document.getElementById('phase25-canvas');
    this.loadingEl = document.getElementById('phase25-loading');
    this.loadingText = document.getElementById('phase25-loading-text');

    this.keys = new Set();
    this.touchMove = { x: 0, y: 0 };
    this.yaw = 0;
    this.pitch = -0.1;
    this.cameraTarget = new THREE.Vector3();
    this.isDragging = false;
    this.lastPointer = { x: 0, y: 0 };
    this.activeView = 'ojuelegba';
    this.followHeroKey = null;
    this.rafId = null;
    this.disposed = false;
    this.ready = false;
    this.lastTime = performance.now();
    this.hudTick = 0;
  }

  _setStatus(msg) {
    if (this.loadingText) this.loadingText.textContent = msg;
  }

  async init() {
    this._setStatus('Probing WebGL2 / WebGPU & Android quality tier…');
    this.core = await Phase25Renderer.create(this.canvas);
    this.scene = this.core.scene;
    this.camera = this.core.camera;

    this.perf = new PerformanceMonitor25();
    this.perf.probeWebGLHardware(this.core.renderer);

    this._setStatus('Loading Lagos PBR sky & Harmattan HDRI…');
    await this.core.setLightingMood('day');

    this._setStatus('Building Ojuelegba roads, drainage, crosswalk & flyover…');
    this.roads = new MainlandRoadSystem25(this.scene);
    await this.roads.build();

    this._setStatus('Building 19 Nigerian buildings with 4-quadrant batched LODs…');
    this.buildings = new NigerianBuildingSystem25(this.scene);
    await this.buildings.build();

    this._setStatus('Building Mushin market, NEPA infrastructure & live traffic lights…');
    this.props = new MainlandStreetProps25(this.scene);
    await this.props.build();

    this._setStatus('Spawning 8 Nigerian vehicle types with 1-draw-call spoked wheels…');
    this.vehicles = new NigerianVehicleSystem25(this.scene);
    await this.vehicles.build();

    this._setStatus('Rigging 18 Lagos pedestrians with Ankara/Adire outfits & street AI…');
    this.npcs = new NigerianNPCSystem25(this.scene);
    await this.npcs.build();

    this.hud = new Phase25HUD({
      onSelectView: (id) => this.setCameraView(id),
      onSelectQuality: (q) => this.setQuality(q),
      onSelectMood: (m) => this.setMood(m),
      onTouchMove: (x, y) => { this.touchMove.x = x; this.touchMove.y = y; this.followHeroKey = null; },
      onTouchLook: (dx, dy) => { this._applyLookDelta(dx, dy); this.followHeroKey = null; },
    });

    // Apply initial auto-detected quality tier cleanly (LOW or MEDIUM on Android; never HIGH default!)
    this.setQuality(this.core.qualityKey);
    this.setCameraView('ojuelegba');
    this._bindInput();

    this.ready = true;
    this.perf.markLoaded();
    if (this.loadingEl) this.loadingEl.style.display = 'none';

    // Expose honest programmatic inspection API for verification scripts
    window.__phase25 = {
      isReady: () => this.ready,
      getStats: () => ({
        ...this.perf.getSnapshot(),
        trafficSignal: { ...this.props.trafficSignal },
        rendererAudit: { ...this.core.rendererAudit },
        activeView: this.activeView,
        mood: this.core.mood,
      }),
      setQuality: (q) => this.setQuality(q),
      setMood: (m) => this.setMood(m),
      setView: (v) => this.setCameraView(v),
      setCameraPose: (pos, target) => {
        this.followHeroKey = null;
        this.camera.position.set(...pos);
        this.camera.lookAt(...target);
        this._syncAnglesFromCamera();
      },
      setTrafficPhase: (phase) => {
        // Allows deterministic crosswalk / red-light verification
        this.props._signalTimer = phase === 'RED' ? 15.0 : phase === 'AMBER' ? 12.0 : 2.0;
        this.props.update(0.016, this.camera);
      },
      simulateTouchMove: (x, y) => { this.touchMove.x = x; this.touchMove.y = y; this.followHeroKey = null; },
      stepFrames: (n = 3) => {
        for (let i = 0; i < n; i++) this._tick(0.033);
      },
      runDisposalTest: () => {
        const before = this.core.renderer.info?.memory?.geometries || 0;
        const tempGroup = new THREE.Group();
        const mats = [];
        for (let i = 0; i < 12; i++) {
          const g = new THREE.BoxGeometry(1, 1, 1);
          const m = new THREE.MeshStandardMaterial({ color: 0xffaa00 });
          mats.push(m);
          tempGroup.add(new THREE.Mesh(g, m));
        }
        this.scene.add(tempGroup);
        this.core.render();
        const peak = this.core.renderer.info?.memory?.geometries || 0;
        tempGroup.traverse((c) => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
        this.scene.remove(tempGroup);
        this.core.render();
        const after = this.core.renderer.info?.memory?.geometries || 0;
        return { before, peak, after, leaked: after - before };
      },
    };

    this.lastTime = performance.now();
    this._loop();
  }

  setQuality(presetKey) {
    const preset = this.core.applyQualityPreset(presetKey);
    this.buildings.applyQualityPreset(preset);
    this.props.applyQualityPreset(preset);
    this.vehicles.applyQualityPreset(preset);
    this.npcs.applyQualityPreset(preset);
    this.hud.setActiveQuality(preset.id);
    return preset;
  }

  async setMood(moodKey) {
    await this.core.setLightingMood(moodKey);
    this.props.setMood(moodKey);
    this.vehicles.setMood(moodKey);
    this.hud.setActiveMood(moodKey);
  }

  setCameraView(viewId) {
    this.activeView = viewId;
    this.hud.setActiveView(viewId);

    if (['danfo', 'keke', 'okada', 'npc'].includes(viewId)) {
      this.followHeroKey = viewId;
      this._updateHeroFollowCamera();
      return;
    }

    this.followHeroKey = null;
    const preset = CAMERA_VIEWS_25[viewId] || CAMERA_VIEWS_25.ojuelegba;
    this.camera.position.set(...preset.pos);
    this.camera.lookAt(...preset.target);
    this._syncAnglesFromCamera();
  }

  _updateHeroFollowCamera() {
    if (!this.followHeroKey) return;
    if (this.followHeroKey === 'npc' && this.npcs.heroNpc) {
      const p = this.npcs.heroNpc.root.position;
      this.camera.position.set(p.x + 2.8, p.y + 1.75, p.z + 3.2);
      this.camera.lookAt(p.x, p.y + 1.15, p.z);
      this._syncAnglesFromCamera();
      return;
    }
    const veh = this.vehicles.heroShowcase[this.followHeroKey];
    if (!veh) return;
    const p = veh.root.position;
    const dist = this.followHeroKey === 'danfo' ? 5.6 : this.followHeroKey === 'keke' ? 4.1 : 3.6;
    const h = this.followHeroKey === 'danfo' ? 2.15 : 1.75;
    this.camera.position.set(p.x + dist * 0.72, p.y + h, p.z + dist * 0.76);
    this.camera.lookAt(p.x, p.y + 1.0, p.z);
    this._syncAnglesFromCamera();
  }

  _syncAnglesFromCamera() {
    const euler = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.yaw = euler.y;
    this.pitch = euler.x;
  }

  _applyLookDelta(dx, dy) {
    this.yaw -= dx * 0.0045;
    this.pitch = Math.max(-1.15, Math.min(0.85, this.pitch - dy * 0.004));
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  _bindInput() {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        this.followHeroKey = null;
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      this.isDragging = true;
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.isDragging || e.pointerType === 'touch') return;
      this.followHeroKey = null;
      this._applyLookDelta(e.clientX - this.lastPointer.x, e.clientY - this.lastPointer.y);
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
    });
    window.addEventListener('pointerup', () => { this.isDragging = false; });

    window.addEventListener('pagehide', () => this.dispose());
  }

  _updateMovement(dt) {
    let fwd = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;

    // Combine touch joystick input
    fwd -= this.touchMove.y;
    strafe += this.touchMove.x;

    if (Math.abs(fwd) < 0.02 && Math.abs(strafe) < 0.02) return;

    const speed = (this.keys.has('ShiftLeft') ? 22 : 11.5) * dt;
    const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);

    this.camera.position.addScaledVector(forward, fwd * speed);
    this.camera.position.addScaledVector(right, strafe * speed);
    this.camera.position.y = Math.max(1.6, Math.min(34, this.camera.position.y));
    this.camera.position.x = Math.max(-76, Math.min(76, this.camera.position.x));
    this.camera.position.z = Math.max(-64, Math.min(54, this.camera.position.z));
  }

  _tick(dt) {
    const cpuStart = performance.now();

    this._updateMovement(dt);
    this.props.update(dt, this.camera);
    this.vehicles.update(dt, this.camera, this.props.trafficSignal);
    this.npcs.update(dt, this.camera, this.props.trafficSignal);
    if (this.followHeroKey) this._updateHeroFollowCamera();
    const lodCounts = this.buildings.update(this.camera);
    this.core.updateShadowFocus(this.camera.position);

    const cpuMs = performance.now() - cpuStart;
    this.core.render();

    const frameMs = Math.max(dt * 1000, cpuMs);
    this.perf.recordFrame(this.core.renderer, frameMs, {
      backend: this.core.backend,
      renderer: this.core.backend,
      cpuMs: Number(cpuMs.toFixed(2)),
      activeVehicles: this.vehicles.getActiveCount(),
      visibleNPCs: this.npcs.getVisibleCount(),
      totalNPCs: this.npcs.getTotalCount(),
      quality: this.core.qualityKey,
      preset: this.core.qualityKey,
      lod0: lodCounts.lod0,
      lod1: lodCounts.lod1,
      lod2: lodCounts.lod2,
    });

    this.hudTick += dt;
    if (this.hudTick >= 0.25) {
      this.hudTick = 0;
      this.hud.updateDiagnostics(
        this.perf.getSnapshot(),
        this.props.trafficSignal,
        this.core.rendererAudit
      );
    }
  }

  _loop() {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(() => this._loop());
    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;
    this._tick(dt);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.hud?.dispose();
    this.npcs?.dispose();
    this.vehicles?.dispose();
    this.props?.dispose();
    this.buildings?.dispose();
    this.roads?.dispose();
    this.core?.dispose();
  }
}

const app = new Phase25App();
app.init().catch((err) => {
  console.error('[Phase25] Fatal init error:', err);
  const el = document.getElementById('phase25-loading-text');
  if (el) el.textContent = `Init error: ${err?.message || err}`;
});
