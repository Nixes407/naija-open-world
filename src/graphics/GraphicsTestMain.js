import * as THREE from 'three';
import Phase261Renderer from '../phase261/lighting/Phase261Renderer.js';
import MainlandRoadSystem261 from '../phase261/environment/MainlandRoadSystem261.js';
import NigerianBuildingSystem261 from '../phase261/buildings/NigerianBuildingSystem261.js';
import MainlandStreetProps261 from '../phase261/environment/MainlandStreetProps261.js';
import NigerianVehicleSystem261 from '../phase261/vehicles/NigerianVehicleSystem261.js';
import NigerianNPCSystem261 from '../phase261/npcs/NigerianNPCSystem261.js';
import UniversalGraphicsManager from './UniversalGraphicsManager.js';
import GraphicsSettingsUI from './GraphicsSettingsUI.js';

/**
 * GraphicsTestMain.js — Isolated `/graphics-test.html` Verification Harness
 * ---------------------------------------------------------------------------
 * Reuses Phase 2.6.1's Lagos Mainland renderer, roads, 19 buildings, 22
 * GPU-instanced vehicles (8 archetypes), 18 rigged+proxy NPCs, and street props
 * under the permanent Universal Adaptive Graphics System (`src/graphics/`).
 *
 * Does NOT modify the live game (`/`) or overwrite any previous phase lab.
 */

const DISTRICTS = {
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

class UniversalGraphicsTestApp {
  constructor() {
    this.container = document.getElementById('canvas-host') || document.body;
    this.statusEl = document.getElementById('ugfx-boot-status');
    this.bootOverlay = document.getElementById('ugfx-boot');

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
  }

  _setBoot(msg) {
    if (this.statusEl) this.statusEl.textContent = msg;
  }

  _stepSingleFrame(dt) {
    const cpuStart = performance.now();
    this._updateCamera(dt);
    const bLod = this.buildings.update(this.core.camera);
    this.props.update(dt, this.core.camera);
    this.vehicles.update(dt, this.core.camera, this.props.trafficSignal);
    this.npcs.update(dt, this.core.camera, this.props.trafficSignal);
    this.core.updateShadowFocus(this.cameraPos);
    const cpuMs = performance.now() - cpuStart;
    this.core.render();
    const info = this.core.renderer.info?.render;
    return {
      cpuMs,
      bLod,
      drawCalls: info?.calls ?? 0,
      triangles: info?.triangles ?? 0,
    };
  }

  async init() {
    const params = new URLSearchParams(window.location.search);
    const urlMode = params.get('mode') || params.get('quality') || null;
    const urlDrs = params.has('drs') ? !(params.get('drs') === '0' || params.get('drs') === 'off') : null;
    const simPreset = params.get('sim') || null;
    const initialMood = params.get('mood') === 'sunset' ? 'sunset' : 'day';
    const initialDistrict = DISTRICTS[params.get('loc')] ? params.get('loc') : 'ojuelegba';
    const openSettings = params.get('openSettings') === '1';

    this._setBoot('Initializing WebGL2 renderer & capability probe…');
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'display:block;width:100%;height:100%;';
    this.container.appendChild(this.canvas);

    // Reuse Phase 2.6.1 renderer core cleanly (single Three.js engine!)
    this.core = await Phase261Renderer.create(this.canvas, 'LOW');

    this._setBoot('Loading Lagos Mainland roads & Ojuelegba flyover…');
    this.roads = new MainlandRoadSystem261(this.core.scene);
    await this.roads.build();

    this._setBoot('Loading 19 Lagos Mainland buildings…');
    this.buildings = new NigerianBuildingSystem261(this.core.scene);
    await this.buildings.build();

    this._setBoot('Loading street props, traffic signals & Poly Haven LODs…');
    this.props = new MainlandStreetProps261(this.core.scene);
    await this.props.build();

    this._setBoot('Loading GPU-instanced 22-vehicle Lagos fleet…');
    this.vehicles = new NigerianVehicleSystem261(this.core.scene);
    await this.vehicles.build();

    this._setBoot('Loading Quaternius NPCs & instanced proxy pool…');
    this.npcs = new NigerianNPCSystem261(this.core.scene);
    await this.npcs.build();

    // Position camera at representative heavy Lagos view before prewarm + benchmark
    this.teleportDistrict(initialDistrict);

    this._setBoot('Pre-warming shaders & VBOs…');
    this.core.prewarmScene();

    // Create unified Graphics Settings + Diagnostics UI
    this.ui = new GraphicsSettingsUI({
      onSelectMode: (mode) => this.graphics.setMode(mode, { stepAndRender: (dt) => this._stepSingleFrame(dt) }),
      onToggleDRS: () => this.graphics.setDRSEnabled(!this.graphics.drsEnabled),
      onRestoreRecommended: () => this.graphics.restoreRecommended((dt) => this._stepSingleFrame(dt)),
      onRerunBenchmark: () => this.graphics.runBenchmarkAndRecommend((dt) => this._stepSingleFrame(dt)),
      onDiagnosticsToggle: (exp) => this.graphics.setDiagnosticsExpanded(exp),
      onDismissWarning: () => this.graphics.dismissWarning(),
      onDistrictChange: (loc) => this.teleportDistrict(loc),
      onToggleMood: () => this.toggleMood(),
    });

    // Create Permanent Universal Adaptive Graphics Manager
    this.graphics = new UniversalGraphicsManager({
      rendererCore: this.core,
      systems: {
        buildings: this.buildings,
        props: this.props,
        vehicles: this.vehicles,
        npcs: this.npcs,
      },
      simulationPreset: simPreset,
      callbacks: {
        onChange: (snap) => this.ui.syncGraphicsState(snap),
        onWarning: (warn) => this.ui.showWarning(warn),
        onBenchmarkProgress: (_p, msg) => this._setBoot(msg),
      },
    });

    const saved = this.graphics.getSavedPreferences();
    this.ui.setDiagnosticsExpanded(saved.restoredFromStorage ? saved.diagnosticsExpanded : true, false);

    // Initialize graphics system (runs brief Lagos benchmark automatically when in RECOMMENDED!)
    await this.graphics.initialize({
      stepAndRender: (dt) => this._stepSingleFrame(dt),
      urlMode,
      urlDrs,
    });

    await this.setMood(initialMood);
    this.ui.syncGraphicsState(this.graphics.getStateSnapshot());
    if (openSettings) this.ui.setModalOpen(true);

    this._bindInputs();
    this._exposeTestAPI();

    if (this.bootOverlay) {
      this.bootOverlay.style.opacity = '0';
      setTimeout(() => this.bootOverlay?.remove(), 260);
    }

    this._lastNow = performance.now();
    this._tick(this._lastNow);
  }

  async setMood(moodKey) {
    this.currentMood = moodKey === 'sunset' ? 'sunset' : 'day';
    await this.core.setLightingMood(this.currentMood);
    this.props?.setMood(this.currentMood);
    this.vehicles?.setMood(this.currentMood);
    this.ui?.setMoodLabel(this.currentMood);
  }

  toggleMood() {
    this.setMood(this.currentMood === 'day' ? 'sunset' : 'day');
  }

  teleportDistrict(locKey) {
    const d = DISTRICTS[locKey] || DISTRICTS.ojuelegba;
    this.currentDistrict = locKey;
    this.cameraPos.set(d.pos[0], d.pos[1], d.pos[2]);
    this.core.camera.position.copy(this.cameraPos);
    this.core.camera.lookAt(d.lookAt[0], d.lookAt[1], d.lookAt[2]);
    const euler = new THREE.Euler().setFromQuaternion(this.core.camera.quaternion, 'YXZ');
    this.yaw = euler.y;
    this.pitch = euler.x;
    this.ui?.setActiveDistrict(locKey);
    this.npcs?.forceReschedule();
    this.graphics?.monitor.resetWindow(false);
  }

  _bindInputs() {
    this._onKeyDown = (e) => {
      const k = e.key.toLowerCase();
      if (k === 'escape' && this.ui?.isModalOpen()) {
        this.ui.setModalOpen(false);
        return;
      }
      if (k === 'g') {
        this.ui?.setModalOpen(!this.ui.isModalOpen());
        return;
      }
      if (k === 'h') {
        this.ui?.setDiagnosticsExpanded(!this.ui._diagExpanded, true);
        return;
      }
      if (this.ui?.isModalOpen()) return;
      this.keys.add(k);
      if (k === '1') this.teleportDistrict('ojuelegba');
      else if (k === '2') this.teleportDistrict('yaba');
      else if (k === '3') this.teleportDistrict('mushin');
      else if (k === '4') this.teleportDistrict('commercial');
      else if (k === '5') this.teleportDistrict('backstreet');
      else if (k === 'm') this.toggleMood();
    };
    this._onKeyUp = (e) => this.keys.delete(e.key.toLowerCase());

    this._onPointerDown = (e) => {
      if (e.pointerType === 'touch' || this.ui?.isModalOpen()) return;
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
    const touchLook = this.ui ? this.ui.consumeLookDelta() : { dx: 0, dy: 0 };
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

    if (this.ui) {
      fwdIn += this.ui.touchMove.y;
      rightIn += this.ui.touchMove.x;
    }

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
    cam.position.copy(this.cameraPos);
  }

  _tick = (now) => {
    if (this._disposed) return;
    this._rafId = requestAnimationFrame(this._tick);

    const rawFrameMs = Math.max(0.1, now - this._lastNow);
    const dt = Math.min(0.05, Math.max(0.001, rawFrameMs / 1000));
    this._lastNow = now;

    if (this.graphics._isBenchmarking) return;

    const cpuStart = performance.now();
    this._updateCamera(dt);
    const bLod = this.buildings.update(this.core.camera);
    this.props.update(dt, this.core.camera);
    this.vehicles.update(dt, this.core.camera, this.props.trafficSignal);
    this.npcs.update(dt, this.core.camera, this.props.trafficSignal);
    this.core.updateShadowFocus(this.cameraPos);
    const cpuUpdateMs = performance.now() - cpuStart;

    if (this._warmupFrames >= 2) {
      this.graphics.preRender(rawFrameMs);
    }
    this.core.render();

    if (this._warmupFrames < 2) {
      this._warmupFrames++;
    } else {
      this.graphics.postRender({ rawFrameMs, cpuUpdateMs, bLod });
      this.ui.updateLiveMetrics(this.graphics.getStateSnapshot(), dt);
    }
  };

  _exposeTestAPI() {
    window.__GRAPHICS_TEST__ = {
      getState: () => this.graphics.getStateSnapshot(),
      setMode: (mode, rerunBenchmark = false) =>
        this.graphics.setMode(mode, { stepAndRender: (dt) => this._stepSingleFrame(dt), rerunBenchmark }),
      restoreRecommended: () =>
        this.graphics.restoreRecommended((dt) => this._stepSingleFrame(dt)),
      rerunBenchmark: () =>
        this.graphics.runBenchmarkAndRecommend((dt) => this._stepSingleFrame(dt)),
      setDRS: (on) => this.graphics.setDRSEnabled(on),
      openSettings: (open) => this.ui.setModalOpen(open),
      setDiagnosticsExpanded: (exp) => this.ui.setDiagnosticsExpanded(exp, true),
      setDistrict: (loc) => this.teleportDistrict(loc),
      setMood: (m) => this.setMood(m),
      clearSavedPreferences: () => this.graphics.store.clear(),
      getSavedPreferences: () => this.graphics.store.load(),
      dismissWarning: (nowOffsetMs = 0) => this.graphics.dismissWarning(nowOffsetMs),
      simulateAdaptation: (frameMs, durationMs, nowOffsetMs = 0, options = {}) =>
        this.graphics.runAdaptationSimulationStep(frameMs, durationMs, nowOffsetMs, options),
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
    this.ui?.dispose();
    this.core?.dispose();
    this.canvas?.remove();
  }
}

const app = new UniversalGraphicsTestApp();
app.init().catch((err) => {
  console.error('[UniversalGraphicsTestApp] Fatal error:', err);
  const el = document.getElementById('ugfx-boot-status');
  if (el) el.textContent = `Init Error: ${err?.message || err}`;
});
