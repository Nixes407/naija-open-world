import * as THREE from 'three';
import Phase261Renderer from './lighting/Phase261Renderer.js';
import MainlandRoadSystem261 from './environment/MainlandRoadSystem261.js';
import NigerianBuildingSystem261 from './buildings/NigerianBuildingSystem261.js';
import MainlandStreetProps261 from './environment/MainlandStreetProps261.js';
import NigerianVehicleSystem261 from './vehicles/NigerianVehicleSystem261.js';
import NigerianNPCSystem261 from './npcs/NigerianNPCSystem261.js';
import PerformanceMonitor261 from './systems/PerformanceMonitor261.js';
import Phase261HUD from './ui/Phase261HUD.js';
import { QUALITY_PRESETS_261, detectAndroidPreset261 } from './systems/QualityPresets261.js';

/**
 * Phase261Main.js — Phase 2.6.1 Heavy Scene Optimization Test Environment
 * ---------------------------------------------------------------------------
 * Isolated `/phase261-test.html` entry point preserving ALL Lagos Mainland
 * districts, 19 buildings, 22 vehicles (8 archetypes), 18 Quaternius NPCs,
 * 4 CC0 Poly Haven street assets, working Yaba signals, and touch controls
 * while applying:
 *   - Full GPU-instanced 22-vehicle fleet (~15 draw calls max vs ~145 in 2.6)
 *   - 2-draw single-material vertex-colored NPCs + 3-draw instanced far proxy pool
 *   - North-Backstreet corridor occlusion + ±5m hysteresis building LOD
 *   - Spatially split street props + distance-culled Poly Haven LODs
 *   - Throttled 30Hz 1024px Android HIGH shadows + fast-drop asymmetric DRS
 */

const PRESET_ORDER = ['LOW', 'MEDIUM', 'HIGH'];

const DISTRICTS_261 = {
  ojuelegba: {
    name: 'Ojuelegba Underbridge',
    pos: [-20.8, 4.6, 12.2],
    lookAt: [6.0, 2.8, -3.5],
  },
  yaba: {
    name: 'Yaba Crossroads',
    pos: [-30.0, 4.6, 11.4],
    lookAt: [-15.0, 2.8, -14.0],
  },
  mushin: {
    name: 'Mushin Market',
    pos: [17.5, 4.4, 10.6],
    lookAt: [31.0, 2.2, 18.8],
  },
  commercial: {
    name: 'Commercial Strip',
    pos: [46.0, 5.2, 10.8],
    lookAt: [16.0, 3.4, -18.0],
  },
  backstreet: {
    name: 'Backstreet Compounds',
    pos: [-16.0, 4.4, -39.5],
    lookAt: [-41.0, 3.0, -52.5],
  },
};

function normalizePreset(raw) {
  if (!raw) return detectAndroidPreset261();
  const up = String(raw).toUpperCase();
  if (up === 'MED') return 'MEDIUM';
  return QUALITY_PRESETS_261[up] ? up : detectAndroidPreset261();
}

class Phase261App {
  constructor() {
    this.container = document.getElementById('canvas-host') || document.body;
    this.statusEl = document.getElementById('p261-boot-status');
    this.bootOverlay = document.getElementById('p261-boot');

    this.keys = new Set();
    this.isDragging = false;
    this.yaw = 0;
    this.pitch = 0;
    this.cameraPos = new THREE.Vector3();
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._moveVec = new THREE.Vector3();

    this.currentDistrict = 'ojuelegba';
    this.currentMood = 'day';
    this._disposed = false;
    this._rafId = 0;
    this._lastNow = 0;
    this._warmupFrames = 0;
    this._panOrbit = null;
  }

  _setBoot(msg) {
    if (this.statusEl) this.statusEl.textContent = msg;
  }

  async init() {
    const params = new URLSearchParams(window.location.search);
    const initialPresetId = normalizePreset(params.get('quality'));
    const initialMood = params.get('mood') === 'sunset' ? 'sunset' : 'day';
    const initialDistrict = DISTRICTS_261[params.get('loc')] ? params.get('loc') : 'ojuelegba';
    const startDrsOff = params.get('drs') === '0' || params.get('drs') === 'off';
    const hideHud = params.get('hud') === '0';

    this._setBoot('Initializing Phase 2.6.1 heavy-scene renderer…');
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'display:block;width:100%;height:100%;';
    this.container.appendChild(this.canvas);

    this.core = await Phase261Renderer.create(this.canvas, initialPresetId);

    this.perf = new PerformanceMonitor261();
    this.perf.probeWebGLHardware(this.core.renderer);

    this.hud = new Phase261HUD({
      onQualityChange: (q) => this.setQuality(q),
      onDistrictChange: (loc) => this.teleportDistrict(loc),
      onToggleDRS: () => this.toggleDRS(),
      onToggleMood: () => this.toggleMood(),
    });
    if (hideHud) this.hud.setCollapsed(true);

    this._setBoot('Building consolidated Lagos roads & Ojuelegba flyover…');
    this.roads = new MainlandRoadSystem261(this.core.scene);
    await this.roads.build();

    this._setBoot('Building occlusion-culled 19 Lagos buildings…');
    this.buildings = new NigerianBuildingSystem261(this.core.scene);
    await this.buildings.build();

    this._setBoot('Placing spatially-split street props & Poly Haven LODs…');
    this.props = new MainlandStreetProps261(this.core.scene);
    await this.props.build();

    this._setBoot('Instancing 22-vehicle Lagos fleet (8 archetypes)…');
    this.vehicles = new NigerianVehicleSystem261(this.core.scene);
    await this.vehicles.build();

    this._setBoot('Building 2-draw Quaternius NPCs & instanced far proxy pool…');
    this.npcs = new NigerianNPCSystem261(this.core.scene);
    await this.npcs.build();

    await this.setQuality(initialPresetId);
    await this.setMood(initialMood);
    if (startDrsOff) {
      this.core.drs.setEnabled(false);
      this.hud.setDRSState(false);
    }

    this.teleportDistrict(initialDistrict);

    this._setBoot('Pre-warming shaders & VBOs (zero-hitch startup)…');
    const prewarmMs = this.core.prewarmScene();
    this.perf.markLoaded(prewarmMs);

    this._bindInputs();
    this._exposeDebugAPI();

    if (this.bootOverlay) {
      this.bootOverlay.style.opacity = '0';
      setTimeout(() => this.bootOverlay?.remove(), 260);
    }

    this._lastNow = performance.now();
    this._tick(this._lastNow);
  }

  async setQuality(presetId) {
    const key = normalizePreset(presetId);
    const preset = await this.core.applyQualityPreset(key);
    this.buildings?.applyQualityPreset(preset);
    this.props?.applyQualityPreset(preset);
    this.vehicles?.applyQualityPreset(preset);
    this.npcs?.applyQualityPreset(preset);
    this.hud?.setActiveQuality(preset.id);
    this.perf?.resetFrameWindow();
    return preset;
  }

  toggleDRS() {
    const next = !this.core.drs.enabled;
    this.core.drs.setEnabled(next);
    this.hud.setDRSState(next);
    if (!next) {
      this.core.drs.currentScale = this.core.preset.drsStartScale;
      this.core.drs.applyScale();
    }
  }

  async setMood(moodKey) {
    this.currentMood = moodKey === 'sunset' ? 'sunset' : 'day';
    await this.core.setLightingMood(this.currentMood);
    this.props?.setMood(this.currentMood);
    this.vehicles?.setMood(this.currentMood);
    this.hud?.setMoodLabel(this.currentMood);
  }

  toggleMood() {
    this.setMood(this.currentMood === 'day' ? 'sunset' : 'day');
  }

  teleportDistrict(locKey) {
    const d = DISTRICTS_261[locKey] || DISTRICTS_261.ojuelegba;
    this.currentDistrict = locKey;
    this._panOrbit = null;
    this.cameraPos.set(d.pos[0], d.pos[1], d.pos[2]);
    this.core.camera.position.copy(this.cameraPos);
    this.core.camera.lookAt(d.lookAt[0], d.lookAt[1], d.lookAt[2]);

    const euler = new THREE.Euler().setFromQuaternion(this.core.camera.quaternion, 'YXZ');
    this.yaw = euler.y;
    this.pitch = euler.x;
    this.hud?.setActiveDistrict(locKey);
    this.npcs?.forceReschedule();
    this.perf?.resetFrameWindow();
  }

  _bindInputs() {
    this._onKeyDown = (e) => {
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === '1') this.teleportDistrict('ojuelegba');
      else if (k === '2') this.teleportDistrict('yaba');
      else if (k === '3') this.teleportDistrict('mushin');
      else if (k === '4') this.teleportDistrict('commercial');
      else if (k === '5') this.teleportDistrict('backstreet');
      else if (k === 'q') {
        const idx = PRESET_ORDER.indexOf(this.core.preset.id);
        this.setQuality(PRESET_ORDER[(idx + 1) % PRESET_ORDER.length]);
      } else if (k === 'r') this.toggleDRS();
      else if (k === 'm') this.toggleMood();
      else if (k === 'h') this.hud?._els.diag.classList.toggle('collapsed');
    };
    this._onKeyUp = (e) => this.keys.delete(e.key.toLowerCase());

    this._onPointerDown = (e) => {
      if (e.pointerType === 'touch') return;
      this.isDragging = true;
      this._lastMouseX = e.clientX;
      this._lastMouseY = e.clientY;
    };
    this._onPointerMove = (e) => {
      if (!this.isDragging || e.pointerType === 'touch') return;
      const dx = e.clientX - this._lastMouseX;
      const dy = e.clientY - this._lastMouseY;
      this._lastMouseX = e.clientX;
      this._lastMouseY = e.clientY;
      this.yaw -= dx * 0.0042;
      this.pitch = Math.max(-1.05, Math.min(0.85, this.pitch - dy * 0.0036));
    };
    this._onPointerUp = () => { this.isDragging = false; };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
  }

  _updateCamera(dt) {
    const cam = this.core.camera;

    if (this._panOrbit) {
      this._panOrbit.t += dt;
      const ang = this._panOrbit.startYaw + Math.sin(this._panOrbit.t * this._panOrbit.speed) * this._panOrbit.arc;
      this.yaw = ang;
      this.pitch = this._panOrbit.pitch;
      cam.rotation.order = 'YXZ';
      cam.rotation.y = this.yaw;
      cam.rotation.x = this.pitch;
      cam.rotation.z = 0;
      cam.position.copy(this.cameraPos);
      return;
    }

    const touchLook = this.hud.consumeLookDelta();
    if (touchLook.dx !== 0 || touchLook.dy !== 0) {
      this.yaw -= touchLook.dx * 0.0052;
      this.pitch = Math.max(-1.05, Math.min(0.85, this.pitch - touchLook.dy * 0.0044));
    }

    cam.rotation.order = 'YXZ';
    cam.rotation.y = this.yaw;
    cam.rotation.x = this.pitch;
    cam.rotation.z = 0;

    let fwdIn = 0;
    let rightIn = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) fwdIn += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) fwdIn -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) rightIn += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) rightIn -= 1;

    fwdIn += this.hud.touchMove.y;
    rightIn += this.hud.touchMove.x;

    if (Math.abs(fwdIn) > 0.02 || Math.abs(rightIn) > 0.02) {
      const speed = this.keys.has('shift') ? 22 : 12.5;
      this._forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
      this._right.crossVectors(this._forward, this._up).normalize();
      this._moveVec.set(0, 0, 0)
        .addScaledVector(this._forward, fwdIn)
        .addScaledVector(this._right, rightIn);
      if (this._moveVec.lengthSq() > 1) this._moveVec.normalize();
      this.cameraPos.addScaledVector(this._moveVec, speed * dt);
      this.cameraPos.x = Math.max(-82, Math.min(82, this.cameraPos.x));
      this.cameraPos.z = Math.max(-68, Math.min(68, this.cameraPos.z));
    }
    if (this.keys.has('e')) this.cameraPos.y = Math.min(28, this.cameraPos.y + 8 * dt);
    if (this.keys.has('c')) this.cameraPos.y = Math.max(1.8, this.cameraPos.y - 8 * dt);

    cam.position.copy(this.cameraPos);
  }

  _tick = (now) => {
    if (this._disposed) return;
    this._rafId = requestAnimationFrame(this._tick);

    const rawFrameMs = Math.max(0.1, now - this._lastNow);
    const dt = Math.min(0.05, Math.max(0.001, rawFrameMs / 1000));
    this._lastNow = now;

    const cpuStart = performance.now();
    this._updateCamera(dt);
    const bLod = this.buildings.update(this.core.camera);
    this.props.update(dt, this.core.camera);
    this.vehicles.update(dt, this.core.camera, this.props.trafficSignal);
    this.npcs.update(dt, this.core.camera, this.props.trafficSignal);
    this.core.updateShadowFocus(this.cameraPos);
    const cpuUpdateMs = performance.now() - cpuStart;

    // Update DRS BEFORE render so backing buffer resize never produces a black frame!
    if (this._warmupFrames >= 2) {
      this.core.drs.update(rawFrameMs, this.core.preset.defaultFpsCap || 0);
    }
    this.core.render();

    if (this._warmupFrames < 2) {
      this._warmupFrames++;
    } else {
      this.perf.recordFrame(
        this.core.renderer,
        rawFrameMs,
        cpuUpdateMs,
        this.vehicles.getActiveCount(),
        this.npcs.getVisibleCount(),
        this.npcs.getRiggedCount(),
        this.npcs.getProxyCount(),
        this.npcs.getTotalCount(),
        bLod.lod0,
        bLod.lod1,
        bLod.lod2,
        bLod.occluded,
        this.core.drs.currentScale,
        this.core.drs.getStepCount(),
        this.core.drs.getBackingWidth(),
        this.core.drs.getBackingHeight(),
        this.core.preset.defaultFpsCap || 0,
        this.core.preset.id,
        this.core.backend
      );
    }

    this.hud.updateMetrics(this.perf.getSnapshot(), dt);
  };

  _exposeDebugAPI() {
    window.__PHASE261__ = {
      setQuality: (q) => this.setQuality(q),
      setMood: (m) => this.setMood(m),
      setDistrict: (loc) => this.teleportDistrict(loc),
      setDRS: (on) => {
        this.core.drs.setEnabled(!!on);
        this.hud.setDRSState(!!on);
        if (!on) {
          this.core.drs.currentScale = this.core.preset.drsStartScale;
          this.core.drs.applyScale();
        }
      },
      setHUDCollapsed: (c) => this.hud.setCollapsed(!!c),
      startCameraPan: (arc = 0.85, speed = 1.4) => {
        this._panOrbit = { startYaw: this.yaw, pitch: this.pitch, arc, speed, t: 0 };
      },
      stopCameraPan: () => { this._panOrbit = null; },
      setCamera: (pos, lookAt) => {
        this._panOrbit = null;
        this.cameraPos.set(...pos);
        this.core.camera.position.copy(this.cameraPos);
        this.core.camera.lookAt(...lookAt);
        const euler = new THREE.Euler().setFromQuaternion(this.core.camera.quaternion, 'YXZ');
        this.yaw = euler.y;
        this.pitch = euler.x;
        this.npcs?.forceReschedule();
      },
      resetPerfWindow: () => this.perf?.resetFrameWindow(),
      focusHeroVehicle: (key = 'danfo') => {
        const v = this.vehicles.heroShowcase[key];
        if (!v) return false;
        const p = v.position;
        this._panOrbit = null;
        this.cameraPos.set(p.x - 5.2, p.y + 2.3, p.z + 5.6);
        this.core.camera.position.copy(this.cameraPos);
        this.core.camera.lookAt(p.x, p.y + 1.15, p.z);
        const euler = new THREE.Euler().setFromQuaternion(this.core.camera.quaternion, 'YXZ');
        this.yaw = euler.y;
        this.pitch = euler.x;
        return true;
      },
      getStats: () => ({
        ...this.perf.getSnapshot(),
        district: this.currentDistrict,
        mood: this.currentMood,
        drsEnabled: this.core.drs.enabled,
        rendererAudit: this.core.rendererAudit,
        buildingLODs: { ...this.buildings.lodCounts },
      }),
      dispose: () => this.dispose(),
    };
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    cancelAnimationFrame(this._rafId);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    this.roads?.dispose();
    this.buildings?.dispose();
    this.props?.dispose();
    this.vehicles?.dispose();
    this.npcs?.dispose();
    this.perf?.dispose();
    this.hud?.dispose();
    this.core?.dispose();
    this.canvas?.remove();
  }
}

const app = new Phase261App();
app.init().catch((err) => {
  console.error('[Phase261App] Fatal init error:', err);
  const el = document.getElementById('p261-boot-status');
  if (el) el.textContent = `Init Error: ${err?.message || err}`;
});
