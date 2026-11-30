import * as THREE from 'three';
import assets from '../../core/AssetManager.js';

/**
 * NigerianNPCSystem25.js (Phase 2.5 — Upgraded Rigged Lagos Citizens + Dynamic Priority AI)
 * ---------------------------------------------------------------------------
 * Incremental upgrade over Phase 2's `NigerianNPCSystem`:
 *  1. Preserves & elevates `assets.styleHumanRig()` so every single one of our
 *     18 rigged Quaternius humans has realistic West African melanin skin,
 *     readable facial proportions, natural dark hair, Ankara wax-print /
 *     corporate / uniform outfits, Gele headties, street hawker trays & caps.
 *  2. FIXES Android LOW `1/18` NPC visibility bug via Dynamic Nearest-In-Frustum
 *     Priority Scheduling (re-scored every 0.22s -> Android LOW consistently
 *     shows 6–8 lively Lagosians right in view without overloading CPU/GPU!).
 *  3. Staggered half-rate skeletal mixer updates for mid-distance NPCs.
 *  4. 5 Authentic Lagos Street Behaviors:
 *      - `sidewalk_stroll`: walks sidewalks, pauses naturally to glance around, turns & resumes
 *      - `safe_crosswalk`: waits at Yaba Zebra Crosswalk until `trafficSignal.crosswalkWalk`, then crosses safely!
 *      - `bus_waiter`: waits at Ojuelegba BRT/Danfo Bus Stop scanning down the road for oncoming buses
 *      - `market_vendor`: tends Mushin Market stalls with lively vendor posture
 *      - `shop_browser`: stands outside Yaba/Ojuelegba shopfronts & compound gates
 */

const SKIN_TONES = ['#4a2b18', '#5c361e', '#6d4126', '#3e2313', '#7a4b2d', '#54321c'];

function makeNpcShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 28);
  g.addColorStop(0.0, 'rgba(10, 12, 16, 0.56)');
  g.addColorStop(1.0, 'rgba(10, 12, 16, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function sanitizeClip(clip) {
  if (!clip) return null;
  const clean = clip.clone();
  clean.tracks = clean.tracks.filter((t) => !/^(root|hips|pelvis)\.position$/i.test(t.name));
  return clean;
}

function pickAnimClip(animations, kind) {
  const list = Array.isArray(animations) ? animations : [];
  if (kind === 'idle') {
    return (
      list.find((c) => /^idle_loop$|^idle$/i.test(c.name)) ||
      list.find((c) => /idle/i.test(c.name) && !/crouch|swim|spell|sit|prone|combat|aim/i.test(c.name)) ||
      list[0] || null
    );
  }
  return (
    list.find((c) => /^walk_loop$|^walk$/i.test(c.name)) ||
    list.find((c) => /walk/i.test(c.name) && !/crouch|swim|aim/i.test(c.name)) ||
    list.find((c) => /jog|run/i.test(c.name)) ||
    list[0] || null
  );
}

export default class NigerianNPCSystem25 {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'phase25_nigerian_npcs';
    scene.add(this.group);

    this.npcs = [];
    this.heroNpc = null;
    this._ownedDisposables = [];
    this._visibleCount = 0;
    this._preset = null;
    this._schedTimer = 0;
    this._frameParity = 0;

    this._frustum = new THREE.Frustum();
    this._projMatrix = new THREE.Matrix4();
    this._tmpPos = new THREE.Vector3();
  }

  async build() {
    const shadowTex = makeNpcShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.76,
    });
    const shadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
    this._ownedDisposables.push(shadowTex, shadowMat, shadowGeo);

    // 18 Diverse Lagos Mainland Citizens across all 5 districts & 5 street behaviors
    const roster = [
      // Ojuelegba Underbridge & Bus Stop Hub (dense close-up presence!)
      { name: 'Chidi (Commuter)', gender: 'male', role: 'sidewalk_stroll', x: -7.0, z: 11.2, xMin: -24, xMax: 16, dir: 1, top: '#e2e8f0', bot: '#1e293b', skin: SKIN_TONES[0], style: 'streetwear', hero: true },
      { name: 'Mama Sade (Hawker)', gender: 'female', role: 'sidewalk_stroll', x: 5.5, z: 11.0, xMin: -12, xMax: 28, dir: -1, top: '#c2410c', bot: '#1e3a8a', skin: SKIN_TONES[2], style: 'ankara', accent: '#facc15', gele: true, hawker: true },
      { name: 'Tunde (Bus Waiter)', gender: 'male', role: 'bus_waiter', x: 7.4, z: -11.4, faceRot: 0, top: '#1d4ed8', bot: '#1f2937', skin: SKIN_TONES[1], style: 'streetwear' },
      { name: 'Amina (Bus Waiter)', gender: 'female', role: 'bus_waiter', x: 9.2, z: -11.4, faceRot: -0.2, top: '#7e22ce', bot: '#1e293b', skin: SKIN_TONES[4], style: 'ankara', accent: '#fde047', gele: true },
      { name: 'Officer Musa (Patrol)', gender: 'male', role: 'shop_browser', x: -5.5, z: -11.4, faceRot: 0.15, top: '#111827', bot: '#0f172a', skin: SKIN_TONES[3], style: 'uniform', hat: '#0f172a' },

      // Yaba Signalized Zebra Crosswalk Pedestrians (obey real traffic signal!)
      { name: 'Ngozi (Crosswalk)', gender: 'female', role: 'safe_crosswalk', x: -13.0, z: 10.6, side: 1, top: '#15803d', bot: '#7c2d12', skin: SKIN_TONES[5], style: 'ankara', accent: '#facc15', gele: true },
      { name: 'Bola (Crosswalk)', gender: 'male', role: 'safe_crosswalk', x: -12.2, z: -10.6, side: -1, top: '#b91c1c', bot: '#1f2937', skin: SKIN_TONES[1], style: 'streetwear' },

      // Yaba Commercial Strip Shop Browsers & Strollers
      { name: 'Femi (Yaba Tech)', gender: 'male', role: 'sidewalk_stroll', x: -34, z: -11.4, xMin: -62, xMax: -26, dir: 1, top: '#f8fafc', bot: '#0f172a', skin: SKIN_TONES[0], style: 'streetwear' },
      { name: 'Kemi (Pharmacy)', gender: 'female', role: 'shop_browser', x: -58, z: -14.2, faceRot: Math.PI, top: '#0f766e', bot: '#1e293b', skin: SKIN_TONES[2], style: 'ankara', accent: '#fde047' },
      { name: 'Guard Yusuf', gender: 'male', role: 'shop_browser', x: -46, z: -14.0, faceRot: Math.PI, top: '#1e3a5f', bot: '#0f172a', skin: SKIN_TONES[3], style: 'uniform', hat: '#1d4ed8' },
      { name: 'Ada (Yaba Walk)', gender: 'female', role: 'sidewalk_stroll', x: -42, z: 11.4, xMin: -64, xMax: -26, dir: 1, top: '#be123c', bot: '#1e40af', skin: SKIN_TONES[4], style: 'ankara', accent: '#facc15', gele: true },

      // Mushin Market Vendors & Shoppers
      { name: 'Iya Risi (Tomato Stall)', gender: 'female', role: 'market_vendor', x: 25.0, z: 14.9, faceRot: Math.PI, top: '#ca8a04', bot: '#7c2d12', skin: SKIN_TONES[1], style: 'ankara', accent: '#dc2626', gele: true },
      { name: 'Alhaji Garba (Provisions)', gender: 'male', role: 'market_vendor', x: 29.8, z: 15.0, faceRot: Math.PI, top: '#047857', bot: '#292524', skin: SKIN_TONES[3], style: 'streetwear' },
      { name: 'Folake (Market Buyer)', gender: 'female', role: 'sidewalk_stroll', x: 33.0, z: 11.5, xMin: 16, xMax: 58, dir: -1, top: '#db2777', bot: '#312e81', skin: SKIN_TONES[0], style: 'ankara', accent: '#fde047', gele: true },
      { name: 'Seyi (Market Stall)', gender: 'female', role: 'market_vendor', x: 43.0, z: 15.0, faceRot: Math.PI, top: '#ea580c', bot: '#1e3a8a', skin: SKIN_TONES[5], style: 'ankara', accent: '#facc15', gele: true },

      // Commercial East & Backstreet Residential Citizens
      { name: 'Olu (Commercial Walk)', gender: 'male', role: 'sidewalk_stroll', x: 44, z: -11.4, xMin: 18, xMax: 66, dir: -1, top: '#2563eb', bot: '#111827', skin: SKIN_TONES[2], style: 'streetwear' },
      { name: 'Chinyere (Backstreet)', gender: 'female', role: 'sidewalk_stroll', x: -34, z: -41.5, xMin: -54, xMax: -18, dir: 1, top: '#16a34a', bot: '#1e293b', skin: SKIN_TONES[4], style: 'ankara', accent: '#fef08a', gele: true },
      { name: 'Musa (Compound Gate)', gender: 'male', role: 'shop_browser', x: 18.5, z: -43.5, faceRot: 0, top: '#1e3a5f', bot: '#0f172a', skin: SKIN_TONES[1], style: 'uniform', hat: '#1d4ed8' },
    ];

    for (let idx = 0; idx < roster.length; idx++) {
      const cfg = roster[idx];
      const container = new THREE.Group();
      container.name = `phase25_npc_${idx}_${cfg.name.split(' ')[0]}`;
      container.position.set(cfg.x, 0.14, cfg.z);

      let mixer = null;
      let idleAction = null;
      let walkAction = null;

      try {
        const loaded = await assets.loadRiggedHuman(cfg.gender || 'male');
        const rig = loaded.scene;
        assets.styleHumanRig(rig, {
          gender: cfg.gender || 'male',
          skinColor: cfg.skin || SKIN_TONES[0],
          shirtColor: cfg.top || '#1d4ed8',
          shirtStyle: cfg.style || 'streetwear',
          accentColor: cfg.accent || '#e2e8f0',
          pantsColor: cfg.bot || '#1f2937',
          hairColor: '#12100e',
          shoeColor: '#1a1817',
          hatColor: cfg.hat || null,
          isGele: !!cfg.gele,
          isHawker: !!cfg.hawker,
          castShadow: false, // huge mobile GPU win; contact shadow grounds every NPC!
        });
        rig.scale.setScalar(cfg.gender === 'female' ? 0.97 : 1.02);
        container.add(rig);

        mixer = new THREE.AnimationMixer(rig);
        const idleClip = sanitizeClip(pickAnimClip(loaded.animations, 'idle'));
        const walkClip = sanitizeClip(pickAnimClip(loaded.animations, 'walk'));
        if (idleClip) {
          idleAction = mixer.clipAction(idleClip);
          idleAction.play();
        }
        if (walkClip) {
          walkAction = mixer.clipAction(walkClip);
          walkAction.play();
          walkAction.setEffectiveWeight(cfg.role === 'sidewalk_stroll' ? 1 : 0);
        }
        if (idleAction) {
          idleAction.setEffectiveWeight(cfg.role === 'sidewalk_stroll' ? 0 : 1);
        }
        mixer.update((idx * 0.43) % 3.0);
      } catch (err) {
        console.warn(`[NigerianNPCSystem25] Rig load failed for ${cfg.name}:`, err?.message);
      }

      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.025;
      container.add(shadow);

      const npc = {
        idx,
        ...cfg,
        root: container,
        shadow,
        mixer,
        idleAction,
        walkAction,
        isMoving: cfg.role === 'sidewalk_stroll',
        walkSpeed: 1.28 + (idx % 4) * 0.14,
        state: cfg.role === 'sidewalk_stroll' ? 'walking' : 'idle',
        stateTimer: 2.0 + (idx % 5) * 1.4,
        lookPhase: idx * 1.1,
        crossTargetZ: cfg.side ? -cfg.side * 10.6 : 10.6,
        activePriority: true,
        lastDistSq: 100,
      };

      if (cfg.faceRot !== undefined) container.rotation.y = cfg.faceRot;
      else if (cfg.dir !== undefined) container.rotation.y = cfg.dir > 0 ? Math.PI / 2 : -Math.PI / 2;

      this.group.add(container);
      this.npcs.push(npc);
      if (cfg.hero) this.heroNpc = npc;
    }

    this._visibleCount = this.npcs.length;
  }

  _setMovingState(npc, shouldMove) {
    if (npc.isMoving === shouldMove) return;
    npc.isMoving = shouldMove;
    if (!npc.idleAction || !npc.walkAction) return;

    if (shouldMove) {
      npc.walkAction.enabled = true;
      npc.walkAction.setEffectiveWeight(1);
      npc.idleAction.crossFadeTo(npc.walkAction, 0.35, false);
    } else {
      npc.idleAction.enabled = true;
      npc.idleAction.setEffectiveWeight(1);
      npc.walkAction.crossFadeTo(npc.idleAction, 0.35, false);
    }
  }

  applyQualityPreset(preset) {
    this._preset = preset;
    this._schedTimer = 99;
  }

  update(dt, camera, trafficSignal = null) {
    const safeDt = Math.min(dt, 0.05);
    this._frameParity = (this._frameParity + 1) & 1;

    const maxVis = this._preset?.maxVisibleNPCs ?? 12;
    const cullDistSq = (this._preset?.npcCullDistance ?? 74) ** 2;
    const animNearDistSq = (this._preset?.npcFullAnimDist ?? 28) ** 2;

    // 1. Dynamic Nearest-In-Frustum Priority Scheduler (every 0.22s)
    //    Ensures Android LOW consistently displays 6–8 lively nearby NPCs instead of 1/18!
    this._schedTimer += safeDt;
    if (this._schedTimer >= 0.22) {
      this._schedTimer = 0;
      this._projMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      this._frustum.setFromProjectionMatrix(this._projMatrix);

      const scored = this.npcs.map((npc) => {
        this._tmpPos.copy(npc.root.position);
        this._tmpPos.y += 1.0;
        const dSq = this._tmpPos.distanceToSquared(camera.position);
        npc.lastDistSq = dSq;
        const inView = this._frustum.containsPoint(this._tmpPos);
        const score = (inView ? 0 : 140) + Math.sqrt(dSq);
        return { npc, score, dSq };
      });
      scored.sort((a, b) => a.score - b.score);

      let count = 0;
      for (const item of scored) {
        const allow = count < maxVis && (item.dSq < cullDistSq || item.dSq < 400);
        item.npc.activePriority = allow;
        item.npc.root.visible = allow;
        if (allow) count++;
      }
      this._visibleCount = count;
    }

    // 2. Street Behaviors & Staggered Half-Rate Distant Skeletal Updates
    const walkSignal = !!trafficSignal?.crosswalkWalk;

    for (const npc of this.npcs) {
      this._stepBehavior(npc, safeDt, walkSignal);

      if (!npc.activePriority || !npc.mixer) continue;
      if (npc.lastDistSq <= animNearDistSq) {
        npc.mixer.update(safeDt);
      } else if ((npc.idx & 1) === this._frameParity) {
        npc.mixer.update(safeDt * 2.0);
      }
    }
  }

  _stepBehavior(npc, dt, crosswalkWalk) {
    const p = npc.root.position;
    npc.stateTimer -= dt;
    npc.lookPhase += dt;

    if (npc.role === 'sidewalk_stroll') {
      if (npc.state === 'walking') {
        p.x += npc.dir * npc.walkSpeed * dt;
        const targetYaw = npc.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        npc.root.rotation.y += (targetYaw - npc.root.rotation.y) * Math.min(1, 6 * dt);

        if (p.x >= npc.xMax) { npc.dir = -1; npc.state = 'paused'; npc.stateTimer = 1.8; this._setMovingState(npc, false); }
        else if (p.x <= npc.xMin) { npc.dir = 1; npc.state = 'paused'; npc.stateTimer = 1.8; this._setMovingState(npc, false); }
        else if (npc.stateTimer <= 0) {
          npc.state = 'paused';
          npc.stateTimer = 2.4 + (npc.idx % 3) * 0.9;
          this._setMovingState(npc, false);
        }
      } else {
        npc.root.rotation.y += Math.sin(npc.lookPhase * 1.4) * 0.25 * dt;
        if (npc.stateTimer <= 0) {
          npc.state = 'walking';
          npc.stateTimer = 5.5 + (npc.idx % 4) * 2.2;
          this._setMovingState(npc, true);
        }
      }
    } else if (npc.role === 'safe_crosswalk') {
      if (npc.state === 'crossing') {
        const dirZ = npc.crossTargetZ > p.z ? 1 : -1;
        p.z += dirZ * (npc.walkSpeed * 1.15) * dt;
        npc.root.rotation.y = dirZ > 0 ? 0 : Math.PI;
        if ((dirZ > 0 && p.z >= npc.crossTargetZ) || (dirZ < 0 && p.z <= npc.crossTargetZ)) {
          p.z = npc.crossTargetZ;
          npc.side = -npc.side;
          npc.crossTargetZ = -npc.side * 10.6;
          npc.state = 'waiting_curb';
          npc.stateTimer = 4.0;
          this._setMovingState(npc, false);
        }
      } else {
        npc.root.rotation.y = (npc.side > 0 ? Math.PI : 0) + Math.sin(npc.lookPhase * 1.2) * 0.28;
        if (crosswalkWalk && npc.stateTimer <= 0) {
          npc.state = 'crossing';
          this._setMovingState(npc, true);
        }
      }
    } else if (npc.role === 'bus_waiter') {
      npc.root.rotation.y = (npc.faceRot || 0) + Math.sin(npc.lookPhase * 0.85) * 0.45;
      this._setMovingState(npc, false);
    } else if (npc.role === 'market_vendor') {
      npc.root.rotation.y = (npc.faceRot || Math.PI) + Math.sin(npc.lookPhase * 1.1) * 0.32;
      this._setMovingState(npc, false);
    } else {
      npc.root.rotation.y = (npc.faceRot || 0) + Math.sin(npc.lookPhase * 0.7) * 0.24;
      this._setMovingState(npc, false);
    }
  }

  getVisibleCount() {
    return this._visibleCount;
  }

  getTotalCount() {
    return this.npcs.length;
  }

  dispose() {
    for (const npc of this.npcs) npc.mixer?.stopAllAction();
    for (const d of this._ownedDisposables) d.dispose?.();
    assets.disposeObject3D(this.group, { disposeSharedTextures: false });
    this.scene.remove(this.group);
  }
}
