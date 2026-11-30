import * as THREE from 'three';
import assets from '../../core/AssetManager.js';

/**
 * NigerianNPCSystem.js (Phase 2D — Realistic Rigged & Animated Nigerian Population)
 * ---------------------------------------------------------------------------
 * Spawns diverse, authentically dressed Nigerian Mainland residents using the
 * local CC0 rigged Quaternius 3D male & female characters + skeletal Walk/Idle
 * animations (`AssetManager.loadRiggedHuman` & `styleHumanRig`):
 *
 *  Roles represented across the 5 Lagos Mainland districts:
 *   - Market Traders & Female Ankara Vendors (Mushin Market tables + Gele headties)
 *   - Street Hawkers (head-carrying produce tray along Ojuelegba / Bus Stop)
 *   - Danfo Bus Conductor (by OJUELEGBA BUS STOP loading yellow Danfo)
 *   - Security Guard (outside Yaba compound & Ikeja Commercial Plaza)
 *   - Patrol Police Officer (by Ojuelegba Underbridge security vehicle)
 *   - Office Workers, Shop Owners, Students & Commuters walking interlocking sidewalks
 *
 * Android Performance Safeguards:
 *   - Explicit per-NPC frustum + distance culling (overrides SkinnedMesh frustumCulled
 *     blind spot by toggling root.visible AND skipping AnimationMixer updates off-screen!)
 *   - Scalable active pool count tied directly to QualityPresets (LOW:6, MED:12, HIGH:18)
 */

const SKIN_TONES = ['#4a2b18', '#5c361e', '#6d4126', '#3e2313', '#7a4b2d'];

const NPC_ROSTER = [
  // 1–6 (Core Priority — always active even on Android LOW preset!)
  { role: 'Danfo Conductor', gender: 'male',   mode: 'idle',  x: 19.6,  z: -9.8,  rotY:  0.4,  top: '#b91c1c', bot: '#1f2937', skin: SKIN_TONES[0], scale: 1.02 },
  { role: 'Market Trader',   gender: 'female', mode: 'idle',  x: 19.2,  z: 13.7,  rotY:  Math.PI, top: '#c2410c', bot: '#1e3a8a', skin: SKIN_TONES[1], ankara: true, gele: true, scale: 0.98 },
  { role: 'Patrol Officer',  gender: 'male',   mode: 'idle',  x: 10.2,  z: -14.2, rotY: -0.45, top: '#111827', bot: '#111827', skin: SKIN_TONES[3], roleTag: 'police', scale: 1.04 },
  { role: 'Office Worker',   gender: 'male',   mode: 'walk',  path: [[-56, -10.8], [-27, -10.8]], speed: 1.42, top: '#e2e8f0', bot: '#1e293b', skin: SKIN_TONES[2], scale: 1.01 },
  { role: 'Market Trader',   gender: 'female', mode: 'idle',  x: 24.0,  z: 13.2,  rotY:  Math.PI - 0.1, top: '#15803d', bot: '#b45309', skin: SKIN_TONES[0], ankara: true, gele: true, scale: 0.97 },
  { role: 'Street Hawker',   gender: 'female', mode: 'walk',  path: [[8, -10.6], [42, -10.6]], speed: 1.28, top: '#eab308', bot: '#7c2d12', skin: SKIN_TONES[4], ankara: true, hawker: true, scale: 0.96 },

  // 7–12 (Active on Android MEDIUM & HIGH presets)
  { role: 'Security Guard',  gender: 'male',   mode: 'idle',  x: -44.2, z: -13.2, rotY:  0.1,  top: '#1e3a5f', bot: '#0f172a', skin: SKIN_TONES[1], roleTag: 'guard', scale: 1.03 },
  { role: 'Student',         gender: 'female', mode: 'walk',  path: [[-52, 10.8], [-28, 10.8]], speed: 1.38, top: '#7c3aed', bot: '#1e293b', skin: SKIN_TONES[2], scale: 0.96 },
  { role: 'Shop Owner',      gender: 'male',   mode: 'idle',  x: -33.2, z: -12.6, rotY:  0.0,  top: '#0f766e', bot: '#292524', skin: SKIN_TONES[0], scale: 1.0 },
  { role: 'Market Trader',   gender: 'female', mode: 'idle',  x: 49.5,  z: 13.7,  rotY:  Math.PI + 0.1, top: '#be123c', bot: '#1e40af', skin: SKIN_TONES[3], ankara: true, gele: true, scale: 0.98 },
  { role: 'Commuter',        gender: 'male',   mode: 'walk',  path: [[14, 10.6], [56, 10.6]], speed: 1.46, top: '#2563eb', bot: '#1f2937', skin: SKIN_TONES[4], scale: 1.02 },
  { role: 'POS Agent',       gender: 'female', mode: 'idle',  x: -28.5, z: -12.3, rotY:  0.0,  top: '#ca8a04', bot: '#1f2937', skin: SKIN_TONES[1], scale: 0.95 },

  // 13–18 (Full bustling Lagos Mainland density on Android HIGH preset)
  { role: 'Market Buyer',    gender: 'female', mode: 'walk',  path: [[16, 25.4], [58, 25.4]], speed: 1.24, top: '#db2777', bot: '#312e81', skin: SKIN_TONES[2], ankara: true, gele: true, scale: 0.97 },
  { role: 'Office Worker',   gender: 'female', mode: 'walk',  path: [[-10, -10.8], [32, -10.8]], speed: 1.36, top: '#f8fafc', bot: '#0f172a', skin: SKIN_TONES[0], scale: 0.98 },
  { role: 'Resident',        gender: 'male',   mode: 'walk',  path: [[-24.2, 16], [-24.2, 52]], speed: 1.32, top: '#166534', bot: '#334155', skin: SKIN_TONES[3], scale: 1.01 },
  { role: 'Market Trader',   gender: 'male',   mode: 'idle',  x: 20.8,  z: 28.5,  rotY:  0.1,  top: '#b45309', bot: '#1c1917', skin: SKIN_TONES[1], scale: 1.0 },
  { role: 'Student',         gender: 'male',   mode: 'walk',  path: [[-66, -10.9], [-30, -10.9]], speed: 1.48, top: '#dc2626', bot: '#111827', skin: SKIN_TONES[4], scale: 1.02 },
  { role: 'Security Guard',  gender: 'male',   mode: 'idle',  x: -67.8, z: 14.8,  rotY:  Math.PI, top: '#1e3a5f', bot: '#0f172a', skin: SKIN_TONES[0], roleTag: 'guard', scale: 1.03 },
];

export default class NigerianNPCSystem {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'phase2_nigerian_npcs';
    scene.add(this.group);

    this.npcs = [];
    this.maxActivePool = 12;
    this.cullDistance = 75;
    this.visibleCount = 0;

    this._frustum = new THREE.Frustum();
    this._projScreen = new THREE.Matrix4();
    this._tempSphere = new THREE.Sphere(new THREE.Vector3(), 1.6);
  }

  /**
   * Build one rigged & styled Nigerian NPC (used both for the live city & Model Inspector).
   */
  async createRiggedNPC(spec) {
    const loaded = await assets.loadRiggedHuman(spec.gender || 'male');
    const root = loaded.scene;

    const shirtStyle = spec.ankara
      ? 'ankara'
      : spec.roleTag === 'police' || spec.roleTag === 'guard'
        ? 'uniform'
        : 'streetwear';

    assets.styleHumanRig(root, {
      gender: spec.gender || 'male',
      skinColor: spec.skin || SKIN_TONES[0],
      shirtColor: spec.top || '#1d4ed8',
      shirtStyle,
      accentColor: spec.ankara ? '#facc15' : '#e2e8f0',
      pantsColor: spec.bot || '#1f2937',
      hairColor: '#12100e',
      shoeColor: '#1a1817',
      hatColor: spec.roleTag === 'police' ? '#0f172a' : spec.roleTag === 'guard' ? '#1d4ed8' : null,
      isGele: !!spec.gele,
      isHawker: !!spec.hawker,
      castShadow: true,
    });

    root.scale.setScalar(spec.scale || 1.0);

    const mixer = new THREE.AnimationMixer(root);
    const clips = Array.isArray(loaded.animations) ? loaded.animations : [];
    const stripRoot = (clip) => {
      if (!clip) return null;
      const cloned = clip.clone();
      cloned.tracks = cloned.tracks.filter((t) => !/^(root|hips|pelvis)\.position$/i.test(t.name));
      return cloned;
    };
    const rawWalk =
      clips.find((c) => /^walk_loop$|^walk$/i.test(c.name)) ||
      clips.find((c) => /walk/i.test(c.name) && !/crouch/i.test(c.name)) ||
      clips[0] || null;
    const rawIdle =
      clips.find((c) => /^idle_loop$|^idle$/i.test(c.name)) ||
      clips.find((c) => /idle/i.test(c.name) && !/crouch|swim|spell|sit|prone/i.test(c.name)) ||
      rawWalk;
    const walkClip = stripRoot(rawWalk);
    const idleClip = stripRoot(rawIdle);
    const walkAction = walkClip ? mixer.clipAction(walkClip) : null;
    const idleAction = idleClip ? mixer.clipAction(idleClip) : null;

    if (spec.mode === 'walk' && walkAction) {
      walkAction.time = Math.random() * 1.4;
      walkAction.timeScale = 0.92 + Math.random() * 0.18;
      walkAction.play();
    } else if (idleAction) {
      idleAction.time = Math.random() * 2.0;
      idleAction.play();
    } else if (walkAction) {
      walkAction.play();
    }

    return { root, mixer, walkAction, idleAction, spec };
  }

  async populate() {
    for (let i = 0; i < NPC_ROSTER.length; i++) {
      const spec = NPC_ROSTER[i];
      try {
        const npc = await this.createRiggedNPC(spec);
        npc.index = i;
        npc.t = (i * 0.27) % 1;
        npc.dir = i % 2 === 0 ? 1 : -1;
        npc.pauseTimer = 0;

        if (spec.mode === 'walk' && spec.path) {
          const [p0, p1] = spec.path;
          npc.start = new THREE.Vector3(p0[0], 0.16, p0[1]);
          npc.end = new THREE.Vector3(p1[0], 0.16, p1[1]);
          npc.pathLen = Math.max(1, npc.start.distanceTo(npc.end));
          npc.root.position.lerpVectors(npc.start, npc.end, npc.t);
          const heading = Math.atan2(
            (npc.end.x - npc.start.x) * npc.dir,
            (npc.end.z - npc.start.z) * npc.dir
          );
          npc.root.rotation.y = heading;
        } else {
          npc.root.position.set(spec.x, 0.16, spec.z);
          npc.root.rotation.y = spec.rotY || 0;
        }

        // Advance one tiny tick so skeletal pose snaps out of T-pose immediately on Frame 0!
        npc.mixer.update(0.05);
        this.group.add(npc.root);
        this.npcs.push(npc);
      } catch (err) {
        console.warn(`[NigerianNPCSystem] Skipped NPC ${spec.role}:`, err);
      }
    }
    this.applyPresetLimits(this.maxActivePool, this.cullDistance);
  }

  applyPresetLimits(maxNPCs = 12, cullDist = 75) {
    this.maxActivePool = maxNPCs;
    this.cullDistance = cullDist;
    this.npcs.forEach((n, idx) => {
      n.enabledInPreset = idx < maxNPCs;
      if (!n.enabledInPreset) n.root.visible = false;
    });
  }

  update(dt, camera) {
    if (!camera || this.npcs.length === 0) return;

    camera.updateMatrixWorld();
    this._projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._projScreen);

    const camPos = camera.position;
    const maxDistSq = this.cullDistance * this.cullDistance;
    let visible = 0;

    for (const npc of this.npcs) {
      if (!npc.enabledInPreset) {
        npc.root.visible = false;
        continue;
      }

      // Advance sidewalk patrol position cleanly even when temporarily off-screen
      if (npc.spec.mode === 'walk' && npc.start && npc.end) {
        if (npc.pauseTimer > 0) {
          npc.pauseTimer -= dt;
          if (npc.pauseTimer <= 0 && npc.walkAction && npc.idleAction) {
            npc.idleAction.fadeOut(0.25);
            npc.walkAction.reset().fadeIn(0.25).play();
          }
        } else {
          const step = ((npc.spec.speed || 1.35) * dt) / npc.pathLen;
          npc.t += step * npc.dir;
          if (npc.t >= 1) {
            npc.t = 1;
            npc.dir = -1;
            npc.pauseTimer = 1.4;
            if (npc.walkAction && npc.idleAction) {
              npc.walkAction.fadeOut(0.25);
              npc.idleAction.reset().fadeIn(0.25).play();
            }
          } else if (npc.t <= 0) {
            npc.t = 0;
            npc.dir = 1;
            npc.pauseTimer = 1.4;
            if (npc.walkAction && npc.idleAction) {
              npc.walkAction.fadeOut(0.25);
              npc.idleAction.reset().fadeIn(0.25).play();
            }
          }
          npc.root.position.lerpVectors(npc.start, npc.end, npc.t);
          const targetYaw = Math.atan2(
            (npc.end.x - npc.start.x) * npc.dir,
            (npc.end.z - npc.start.z) * npc.dir
          );
          // Smooth turning interpolation
          let diff = targetYaw - npc.root.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          npc.root.rotation.y += diff * Math.min(1, dt * 6);
        }
      }

      // Explicit distance + frustum visibility culling for Android GPU/CPU efficiency
      const dx = npc.root.position.x - camPos.x;
      const dz = npc.root.position.z - camPos.z;
      const distSq = dx * dx + dz * dz;

      if (distSq > maxDistSq) {
        npc.root.visible = false;
        continue;
      }

      this._tempSphere.center.set(npc.root.position.x, npc.root.position.y + 0.95, npc.root.position.z);
      const inFrustum = this._frustum.intersectsSphere(this._tempSphere);
      npc.root.visible = inFrustum;

      if (inFrustum) {
        visible++;
        npc.mixer.update(dt);
      }
    }

    this.visibleCount = visible;
  }

  dispose() {
    for (const npc of this.npcs) {
      npc.mixer?.stopAllAction();
    }
    assets.disposeObject3D(this.group, { disposeSharedTextures: false });
    this.scene.remove(this.group);
    this.npcs = [];
  }
}
