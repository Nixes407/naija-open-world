import * as THREE from 'three';
import Phase26Renderer from './lighting/Phase26Renderer.js';
import MainlandRoadSystem26 from './environment/MainlandRoadSystem26.js';
import NigerianBuildingSystem26 from './buildings/NigerianBuildingSystem26.js';
import MainlandStreetProps26 from './environment/MainlandStreetProps26.js';
import NigerianVehicleSystem26 from './vehicles/NigerianVehicleSystem26.js';
import NigerianNPCSystem26 from './npcs/NigerianNPCSystem26.js';
import PerformanceMonitor26 from './systems/PerformanceMonitor26.js';
import Phase26HUD from './ui/Phase26HUD.js';

/**
 * Phase26Main.js — Isolated Entry Controller for `/phase26-test.html`
 * ---------------------------------------------------------------------------
 * Orchestrates Phase 2.6 Android Performance Stabilization without modifying
 * `/`, `/phase1-test.html`, `/phase2-test.html`, or `/phase25-test.html`:
 *
 *  - Full Startup GPU Pre-Warm (`prewarmScene()`) eliminates mid-gameplay
 *    shader compile & lazy texture upload 1% low freezes!
 *  - Zero-GC render loop (pre-allocated scratch vectors/euler, flat numeric
 *    telemetry recording, 500ms dirty-checked HUD updates).
 *  - Smooth Frame Pacer (`AUTO 60` native vs `30 LOCK` steady 33.3ms cadence).
 *  - Hysteresis Dynamic Resolution Scaling (DRS) with live on/off toggle.
 *  - Supports canvas touch-drag camera look + left virtual joystick simultaneously.
 */

const CAMERA_VIEWS_26 = {
  ojuelegba: { pos: [-20.8, 4.6, 12.2], target: [6.0, 2.8, -3.5] },
  mushin: { pos: [17.5, 4.4, 10.6], target: [31.0, 2.2, 18.8] },
  yaba: { pos: [-30.0, 4.6, 11.4], target: [-15.0, 2.8, -14.0] },
  commercial: { pos: [46.0, 5.2, 10.8], target: [16.0, 3.4, -18.0] },
  backstreet: { pos: [-16.0, 4.4, -39.5], target: [-41.0, 3.0, -52.5] },
  building: { pos: [-48.5, 5.4, -6.2], target: [-49.0, 5.6, -21.0] },
};

class Phase26App {
  constructor() {
    this.canvas = document.getElementById('phase26-canvas');
    this.loadingEl = document.getElementById('phase26-loading');
    this.loadingText = document.getElementById('phase26-loading-text');

    this.keys = new Set();
    this.touchMove = { x: 0, y: 0 };
    this.yaw = 0;
    this.pitch = -0.1;
    this.isDragging = false;
    this.lastPointer = { x: 0, y: 0 };
    this._canvasTouchId = null;
    this._canvasTouchLastX = 0;
    this._canvasTouchLastY = 0;

    // Zero-GC pre-allocated movement & orientation scratch math!
    this._fwdVec = new THREE.Vector3();
    this._rightVec = new THREE.Vector3();
    this._upAxis = new THREE.Vector3(0, 1, 0);
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');

    this.activeView = 'ojuelegba';
    this.followHeroKey = null;
    this.fpsCap = 0; // 0 = Auto native (60Hz), 30 = Steady 30 FPS Lock
    this._lastPresentAt = performance.now();
    this.rafId = null;
    this.disposed = false;
    this.ready = false;
    this.hudTick = 0;
  }

  _setStatus(msg) {
    if (this.loadingText) this.loadingText.textContent = msg;
  }

  async init() {
    const params = new URLSearchParams(location.search);
    const forcedQuality = params.get('quality')?.toUpperCase();
    const validForced = ['LOW', 'MEDIUM', 'HIGH'].includes(forcedQuality) ? forcedQuality : null;

    this._setStatus('Probing WebGL2 / WebGPU & Android stabilization preset…');
    this.core = await Phase26Renderer.create(this.canvas, validForced);
    this.scene = this.core.scene;
    this.camera = this.core.camera;

    if (params.get('fps') === '30') this.fpsCap = 30;
    if (params.get('drs') === '0') this.core.drs.setEnabled(false);

    this.perf = new PerformanceMonitor26();
    this.perf.probeWebGLHardware(this.core.renderer);

    this._setStatus('Building Ojuelegba roads, drainage, crosswalk & flyover…');
    this.roads = new MainlandRoadSystem26(this.scene);
    await this.roads.build();

    this._setStatus('Building 19 atlased Lagos buildings with Mobile Lambert twins…');
    this.buildings = new NigerianBuildingSystem26(this.scene);
    await this.buildings.build();

    this._setStatus('Building Mushin market, NEPA poles & live Yaba traffic lights…');
    this.props = new MainlandStreetProps26(this.scene);
    await this.props.build();

    this._setStatus('Spawning 22 Nigerian vehicles with 4 InstancedMesh wheel pools…');
    this.vehicles = new NigerianVehicleSystem26(this.scene);
    await this.vehicles.build();

    this._setStatus('Rigging 18 Lagos pedestrians with strict frustum 3-tier AI…');
    this.npcs = new NigerianNPCSystem26(this.scene);
    await this.npcs.build();

    this.hud = new Phase26HUD({
      onSelectView: (id) => this.setCameraView(id),
      onSelectQuality: (q) => this.setQuality(q),
      onSelectMood: (m) => this.setMood(m),
      onToggleFpsCap: () => this.setFpsCap(this.fpsCap === 30 ? 0 : 30),
      onToggleDrs: () => this.setDrsEnabled(!this.core.drs.enabled),
      onTouchMove: (x, y) => { this.touchMove.x = x; this.touchMove.y = y; this.followHeroKey = null; },
      onTouchLook: (dx, dy) => { this._applyLookDelta(dx, dy); this.followHeroKey = null; },
    });

    this.hud.setFpsCap(this.fpsCap);
    this.hud.setDrsEnabled(this.core.drs.enabled);

    await this.setQuality(this.core.qualityKey);
    this.setCameraView('ojuelegba');

    // Run 1 world update BEFORE prewarm so InstancedMesh wheel/shadow buffers have valid matrices
    this.props.update(0.016, this.camera);
    this.vehicles.update(0.016, this.camera, this.props.trafficSignal);
    this.npcs.update(0.016, this.camera, this.props.trafficSignal);
    this.buildings.update(this.camera);

    this._setStatus('Pre-warming GPU shaders, textures & LOD geometry buffers…');
    const prewarmMs = this.core.prewarmScene();

    // Immediately settle visibility for the starting camera pose
    this.npcs.forceReschedule();
    this.vehicles.update(0.016, this.camera, this.props.trafficSignal);
    this.npcs.update(0.016, this.camera, this.props.trafficSignal);
    this.buildings.update(this.camera);

    this._bindInput();
    this.ready = true;
    this.perf.markLoaded(prewarmMs);
    if (this.loadingEl) this.loadingEl.style.display = 'none';

    // Expose honest programmatic verification API for headless & real-device QA
    window.__phase26 = {
      isReady: () => this.ready,
      getStats: () => ({
        ...this.perf.getSnapshot(),
        drsEnabled: this.core.drs.enabled,
        trafficSignal: { ...this.props.trafficSignal },
        rendererAudit: { ...this.core.rendererAudit },
        activeView: this.activeView,
        mood: this.core.mood,
      }),
      setQuality: (q) => this.setQuality(q),
      setMood: (m) => this.setMood(m),
      setView: (v) => this.setCameraView(v),
      setFpsCap: (cap) => this.setFpsCap(cap),
      setDrsEnabled: (flag) => this.setDrsEnabled(flag),
      resetPerfWindow: () => this.perf.resetFrameWindow(),
      setCameraPose: (pos, target) => {
        this.followHeroKey = null;
        this.camera.position.set(...pos);
        this.camera.lookAt(...target);
        this._syncAnglesFromCamera();
        this.npcs.forceReschedule();
      },
      setTrafficPhase: (phase) => {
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
        for (let i = 0; i < 12; i++) {
          const g = new THREE.BoxGeometry(1, 1, 1);
          const m = new THREE.MeshLambertMaterial({ color: 0xffaa00 });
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

    this._lastPresentAt = performance.now();
    this._loop();
  }

  async setQuality(presetKey) {
    const preset = await this.core.applyQualityPreset(presetKey);
    this.buildings.applyQualityPreset(preset);
    this.props.applyQualityPreset(preset);
    this.vehicles.applyQualityPreset(preset);
    this.npcs.applyQualityPreset(preset);
    this.hud.setActiveQuality(preset.id);
    if (this.ready) {
      // Prewarm newly switched material tier so preset switching never hitches gameplay!
      this.core.prewarmScene();
      this.npcs.forceReschedule();
      this.perf.resetFrameWindow();
    }
    return preset;
  }

  setFpsCap(cap) {
    this.fpsCap = cap === 30 ? 30 : 0;
    this.hud.setFpsCap(this.fpsCap);
    this.perf.resetFrameWindow();
  }

  setDrsEnabled(enabled) {
    this.core.drs.setEnabled(enabled);
    if (!enabled) {
      this.core.drs.currentScale = Math.min(this.core.preset.drsStartScale, this.core.drs.nativeDpr);
      this.core.drs.applyScale();
    }
    this.hud.setDrsEnabled(this.core.drs.enabled);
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
      this.npcs.forceReschedule();
      return;
    }

    this.followHeroKey = null;
    const preset = CAMERA_VIEWS_26[viewId] || CAMERA_VIEWS_26.ojuelegba;
    this.camera.position.set(...preset.pos);
    this.camera.lookAt(...preset.target);
    this._syncAnglesFromCamera();
    this.npcs.forceReschedule();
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
    this._euler.setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.yaw = this._euler.y;
    this.pitch = this._euler.x;
  }

  _applyLookDelta(dx, dy) {
    this.yaw -= dx * 0.0046;
    this.pitch = Math.max(-1.15, Math.min(0.85, this.pitch - dy * 0.0041));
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

    // Mouse look on desktop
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

    // Direct touch-drag on 3D canvas for natural Android camera rotation!
    this.canvas.addEventListener('touchstart', (e) => {
      if (this._canvasTouchId !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      this._canvasTouchId = t.identifier;
      this._canvasTouchLastX = t.clientX;
      this._canvasTouchLastY = t.clientY;
    }, { passive: true });
    this.canvas.addEventListener('touchmove', (e) => {
      if (this._canvasTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier !== this._canvasTouchId) continue;
        this.followHeroKey = null;
        this._applyLookDelta(t.clientX - this._canvasTouchLastX, t.clientY - this._canvasTouchLastY);
        this._canvasTouchLastX = t.clientX;
        this._canvasTouchLastY = t.clientY;
        break;
      }
    }, { passive: true });
    const endCanvasTouch = (e) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this._canvasTouchId) {
          this._canvasTouchId = null;
          break;
        }
      }
    };
    this.canvas.addEventListener('touchend', endCanvasTouch);
    this.canvas.addEventListener('touchcancel', endCanvasTouch);

    window.addEventListener('pagehide', () => this.dispose());
  }

  _updateMovement(dt) {
    let fwd = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;

    fwd -= this.touchMove.y;
    strafe += this.touchMove.x;

    if (Math.abs(fwd) < 0.02 && Math.abs(strafe) < 0.02) return;

    const speed = (this.keys.has('ShiftLeft') ? 22 : 11.5) * dt;
    // Zero-GC pre-allocated direction vectors!
    this._fwdVec.set(0, 0, -1).applyAxisAngle(this._upAxis, this.yaw);
    this._rightVec.set(1, 0, 0).applyAxisAngle(this._upAxis, this.yaw);

    this.camera.position.addScaledVector(this._fwdVec, fwd * speed);
    this.camera.position.addScaledVector(this._rightVec, strafe * speed);
    this.camera.position.y = Math.max(1.6, Math.min(34, this.camera.position.y));
    this.camera.position.x = Math.max(-76, Math.min(76, this.camera.position.x));
    this.camera.position.z = Math.max(-64, Math.min(54, this.camera.position.z));
  }

  _tick(dt, rawFrameMs = null) {
    const frameMs = rawFrameMs !== null ? rawFrameMs : dt * 1000;
    // Update DRS BEFORE rendering so any backing-buffer resize renders immediately (zero black flash frames!)
    this.core.drs.update(frameMs, this.fpsCap);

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

    // Zero-GC flat numeric telemetry recording (uses unclamped real wall-clock frameMs!)
    this.perf.recordFrame(
      this.core.renderer,
      frameMs,
      cpuMs,
      this.vehicles.getActiveCount(),
      this.npcs.getVisibleCount(),
      this.npcs.getTotalCount(),
      lodCounts.lod0,
      lodCounts.lod1,
      lodCounts.lod2,
      this.core.drs.currentScale,
      this.core.drs.getBackingWidth(),
      this.core.drs.getBackingHeight(),
      this.fpsCap,
      this.core.qualityKey,
      this.core.backend
    );

    // Throttled 500ms dirty-checked DOM update (prevents UI reflow hitches on Android!)
    this.hudTick += dt;
    if (this.hudTick >= 0.50) {
      this.hudTick = 0;
      this.hud.updateDiagnostics(
        this.perf.metrics,
        this.props.trafficSignal,
        this.core.rendererAudit
      );
    }
  }

  _loop() {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(() => this._loop());

    const now = performance.now();
    const elapsedMs = now - this._lastPresentAt;

    // Optional Steady 30 FPS Frame Pacer (eliminates wild 24-60 FPS swing & thermal throttling!)
    if (this.fpsCap === 30 && elapsedMs < 32.8) {
      return;
    }

    this._lastPresentAt = now;
    const dt = Math.min(Math.max(elapsedMs / 1000, 0.001), 0.05);
    this._tick(dt, elapsedMs);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.perf?.dispose();
    this.hud?.dispose();
    this.npcs?.dispose();
    this.vehicles?.dispose();
    this.props?.dispose();
    this.buildings?.dispose();
    this.roads?.dispose();
    this.core?.dispose();
  }
}

const app = new Phase26App();
app.init().catch((err) => {
  console.error('[Phase26] Fatal init error:', err);
  const el = document.getElementById('phase26-loading-text');
  if (el) el.textContent = `Init error: ${err?.message || err}`;
});
