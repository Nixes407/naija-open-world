import * as THREE from 'three';
import assets from '../../core/AssetManager.js';
import {
  bakeSingleMesh261,
  bakeSingleGeometry261,
  prepareMobileLambertTwins261,
} from '../systems/VertexBatcher261.js';

/**
 * NigerianNPCSystem261.js (Phase 2.6.1 — 2-Draw-Call Rigged NPCs + Instanced Far Pedestrian Proxy Pool)
 * ---------------------------------------------------------------------------
 * Fixes the #2 real-Android heavy-scene draw-call explosion discovered during
 * Phase 2.6 forensic profiling (`9–16 draw calls` and `14,318 skinned tris` per
 * multi-material Quaternius character, plus `Array.isArray(mat)` bypassing
 * Mobile Lambert shading on LOW!):
 *
 *  1. Single-Material Vertex-Colored Skinned Body (`1 DRAW CALL` instead of 4!):
 *     Maps every vertex of the Quaternius rig to its dominant bone region
 *     (Skin / Ankara-modulated Shirt / Trousers / Shoes) and bakes rich per-vertex
 *     colors directly -> 1 single material compatible with fast `MeshLambertMaterial`
 *     on Android LOW!
 *  2. 1-Draw-Call Baked 3D Head Decor (`bakeSingleMesh261`):
 *     Collapses Gele + Gold Band + Hair / Guard Cap / Lagos Street Hawker tray
 *     (osuka pad + steel tray + Gala + Coke/Fanta + Pure Water) from 3–9 draws
 *     into ONE single baked mesh mounted on `headBone`!
 *  3. Distance-Gated Facial Detail: Eyes & Eyebrows (`1,752` skinned tris, 2 draws)
 *     only activate within `11–16m` close-up range!
 *  4. 3-Draw-Call Instanced Low-Poly Lagos Pedestrian Proxy Pool:
 *     Visible NPCs beyond `22m` (LOW) / `32m` (MED) / `38m` (HIGH) smoothly swap
 *     (with ±3m hysteresis!) to a matching stylized low-poly proxy (`~150 tris`)
 *     inside shared `InstancedMesh` pools -> ALL 18 Lagos citizens stay active
 *     at < 20% of Phase 2.6's NPC draw calls and skinned triangles!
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

/**
 * Single-Material Vertex-Color Styler for Quaternius Rigged Humans:
 * Collapses 4 multi-material body groups + 3-9 head/hawker meshes into 2 draws total!
 */
function styleHumanRig261(model, cfg, sharedBodyMat, sharedHeadMat) {
  const skinCol = new THREE.Color(cfg.skin || SKIN_TONES[0]);
  const shirtCol = new THREE.Color(cfg.top || '#1d4ed8');
  const accentCol = new THREE.Color(cfg.accent || '#facc15');
  const pantsCol = new THREE.Color(cfg.bot || '#1f2937');
  const shoeCol = new THREE.Color('#1a1817');
  const isAnkara = cfg.style === 'ankara';

  let headBone = null;
  const detailMeshes = [];

  model.traverse((obj) => {
    if (obj.isBone && (obj.name === 'Head' || obj.name.toLowerCase() === 'head')) {
      headBone = obj;
    }
    if (!obj.isMesh) return;
    obj.castShadow = false;
    obj.receiveShadow = true;
    obj.frustumCulled = false;

    const nm = (obj.name || '').toLowerCase();
    if (nm.includes('eye') || nm === 'face.001') {
      // Gate tiny high-poly eyes/eyebrows (1,752 tris, 2 draws) to close-up distance only!
      detailMeshes.push(obj);
      if (nm.includes('eyebrow') || nm === 'face.001') {
        obj.material = new THREE.MeshLambertMaterial({ color: '#141110' });
      } else {
        const origMap = obj.material?.map || null;
        obj.material = new THREE.MeshLambertMaterial({ map: origMap, color: '#ffffff' });
      }
      obj.visible = false;
      return;
    }

    if (obj.isSkinnedMesh && obj.geometry?.attributes?.position && obj.skeleton?.bones?.length) {
      const geom = obj.geometry.clone();
      geom.clearGroups();
      const pos = geom.attributes.position;
      const skinIdx = geom.attributes.skinIndex;
      const skinWgt = geom.attributes.skinWeight;
      const bones = obj.skeleton.bones;

      const boneToGroup = bones.map((b) => {
        const bn = (b.name || '').toLowerCase();
        if (bn.includes('foot') || bn.includes('ball')) return 3;
        if (bn.includes('pelvis') || bn.includes('thigh') || bn.includes('calf')) return 2;
        if (bn.includes('spine') || bn.includes('clavicle') || bn.includes('upperarm') || bn.includes('shoulder')) return 1;
        return 0;
      });

      const vCount = pos.count;
      const colors = new Float32Array(vCount * 3);
      const tmp = new THREE.Color();

      for (let vi = 0; vi < vCount; vi++) {
        let s0 = 0; let s1 = 0; let s2 = 0; let s3 = 0;
        for (let k = 0; k < 4; k++) {
          const w = skinWgt.getComponent(vi, k);
          if (w <= 0) continue;
          const g = boneToGroup[skinIdx.getComponent(vi, k)] ?? 0;
          if (g === 0) s0 += w;
          else if (g === 1) s1 += w;
          else if (g === 2) s2 += w;
          else s3 += w;
        }
        let best = 0; let bestS = s0;
        if (s1 > bestS) { best = 1; bestS = s1; }
        if (s2 > bestS) { best = 2; bestS = s2; }
        if (s3 > bestS) { best = 3; }

        if (best === 0) {
          tmp.copy(skinCol);
        } else if (best === 1) {
          if (isAnkara) {
            // Subtle Ankara diamond stripe pattern baked cleanly into vertex colors!
            const vx = pos.getX(vi);
            const vy = pos.getY(vi);
            const band = Math.sin(vy * 36.0) * Math.cos(vx * 32.0);
            tmp.copy(band > 0.38 ? accentCol : shirtCol);
          } else {
            tmp.copy(shirtCol);
          }
        } else if (best === 2) {
          tmp.copy(pantsCol);
        } else {
          tmp.copy(shoeCol);
        }
        colors[vi * 3] = tmp.r;
        colors[vi * 3 + 1] = tmp.g;
        colors[vi * 3 + 2] = tmp.b;
      }

      geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      obj.geometry = geom;
      // 1 single vertex-colored material -> 1 DRAW CALL + Mobile Lambert twin on LOW!
      obj.material = sharedBodyMat;
    } else {
      obj.material = sharedBodyMat;
    }
  });

  // Build 1-draw-call baked 3D Head Decor (Hair / Gele / Guard Cap / Lagos Street Hawker Tray!)
  if (headBone) {
    const rawDecor = new THREE.Group();
    const isFemale = cfg.gender === 'female';
    const add = (geo, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: hex }));
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.scale.set(sx, sy, sz);
      rawDecor.add(m);
    };

    if (cfg.gele) {
      const gCol = cfg.hat || cfg.top || '#b71c1c';
      add(new THREE.TorusGeometry(0.108, 0.04, 7, 12), gCol, 0, 0.155, -0.012, Math.PI / 2 - 0.16);
      add(new THREE.CylinderGeometry(0.145, 0.102, 0.10, 10), gCol, 0, 0.20, -0.02, -0.14);
      add(new THREE.TorusGeometry(0.112, 0.01, 5, 12), '#d4af37', 0, 0.145, -0.008, Math.PI / 2 - 0.16);
    } else if (cfg.hat) {
      add(new THREE.SphereGeometry(0.114, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52), cfg.hat, 0, 0.128, -0.005);
      add(new THREE.BoxGeometry(0.16, 0.018, 0.10), cfg.hat, 0, 0.132, 0.115, 0.12);
    } else if (isFemale) {
      add(new THREE.SphereGeometry(0.112, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56), '#141110', 0, 0.122, -0.008);
      add(new THREE.CylinderGeometry(0.112, 0.125, 0.25, 8, 1, true, Math.PI * 0.25, Math.PI * 1.5), '#141110', 0, 0.01, -0.018);
    } else {
      add(new THREE.SphereGeometry(0.109, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52), '#141110', 0, 0.126, -0.006, 0, 0, 0, 1.02, 1.08, 1.04);
    }

    if (cfg.hawker) {
      add(new THREE.TorusGeometry(0.085, 0.024, 6, 10), '#c62828', 0, 0.215, -0.005, Math.PI / 2);
      add(new THREE.BoxGeometry(0.52, 0.032, 0.36), '#cfd8dc', 0, 0.245, -0.005);
      add(new THREE.BoxGeometry(0.52, 0.055, 0.018), '#cfd8dc', 0, 0.27, -0.175);
      add(new THREE.BoxGeometry(0.52, 0.055, 0.018), '#cfd8dc', 0, 0.27, 0.165);
      for (let g = 0; g < 3; g++) add(new THREE.BoxGeometry(0.11, 0.045, 0.09), '#ffca28', -0.15 + g * 0.14, 0.285, 0.07);
      for (let b = 0; b < 4; b++) add(new THREE.CylinderGeometry(0.024, 0.026, 0.14, 6), b % 2 === 0 ? '#d32f2f' : '#ff6f00', -0.16 + b * 0.105, 0.33, -0.07);
      for (let w = 0; w < 2; w++) add(new THREE.BoxGeometry(0.10, 0.05, 0.09), '#81d4fa', 0.14, 0.285 + w * 0.048, 0.06);
    }

    const bakedDecor = bakeSingleMesh261(rawDecor, sharedHeadMat);
    rawDecor.traverse((c) => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
    if (bakedDecor) {
      bakedDecor.name = 'npc261_baked_head_decor';
      bakedDecor.castShadow = false;
      bakedDecor.receiveShadow = true;
      headBone.add(bakedDecor);
    }
  }

  return detailMeshes;
}

function buildLowPolyProxyGeometries() {
  // 3 lightweight instanced geometries (~140 tris total!) preserving skin, shirt & pants color per NPC!
  const mk = (parts) => {
    const g = new THREE.Group();
    for (const [geo, x, y, z] of parts) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      m.position.set(x, y, z);
      g.add(m);
    }
    const baked = bakeSingleGeometry261(g, { bakeVertexColors: false });
    g.traverse((c) => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
    return baked;
  };

  const skinGeo = mk([
    [new THREE.SphereGeometry(0.13, 7, 5), 0, 1.56, 0],
    [new THREE.BoxGeometry(0.11, 0.36, 0.11), -0.26, 1.02, 0],
    [new THREE.BoxGeometry(0.11, 0.36, 0.11), 0.26, 1.02, 0],
  ]);
  const shirtGeo = mk([
    [new THREE.BoxGeometry(0.42, 0.56, 0.24), 0, 1.14, 0],
    [new THREE.CylinderGeometry(0.145, 0.13, 0.09, 7), 0, 1.66, 0], // subtle hair/gele crown
  ]);
  const pantsGeo = mk([
    [new THREE.BoxGeometry(0.16, 0.82, 0.18), -0.11, 0.44, 0],
    [new THREE.BoxGeometry(0.16, 0.82, 0.18), 0.11, 0.44, 0],
  ]);
  return { skinGeo, shirtGeo, pantsGeo };
}

export default class NigerianNPCSystem261 {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'phase261_nigerian_npcs';
    scene.add(this.group);

    this.npcs = [];
    this.heroNpc = null;
    this._ownedDisposables = [];
    this._visibleCount = 0;
    this._riggedCount = 0;
    this._proxyCount = 0;
    this._preset = null;
    this._schedTimer = 99;
    this._frameTick = 0;

    // Zero-GC scratch objects
    this._scoreEntries = [];
    this._frustum = new THREE.Frustum();
    this._projMatrix = new THREE.Matrix4();
    this._tmpSphere = new THREE.Sphere(new THREE.Vector3(), 1.35);
    this._tmpPos = new THREE.Vector3();
    this._tmpScale = new THREE.Vector3(1, 1, 1);
    this._tmpShadowScale = new THREE.Vector3(0.95, 0.95, 1);
    this._tmpQuat = new THREE.Quaternion();
    this._yAxis = new THREE.Vector3(0, 1, 0);
    this._flatQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    this._tmpMat = new THREE.Matrix4();
    this._tmpColor = new THREE.Color();
    this._zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  }

  async build() {
    const sharedBodyMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.04,
      name: 'npc261_skinned_vc',
    });
    const sharedHeadMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.62,
      metalness: 0.12,
      name: 'npc261_head_vc',
    });
    const shadowTex = makeNpcShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.74 });
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    this._ownedDisposables.push(sharedBodyMat, sharedHeadMat, shadowTex, shadowMat, shadowGeo);

    const roster = [
      // Ojuelegba Underbridge & Bus Stop Hub
      { name: 'Chidi (Commuter)', gender: 'male', role: 'sidewalk_stroll', x: -7.0, z: 11.2, xMin: -24, xMax: 16, dir: 1, top: '#e2e8f0', bot: '#1e293b', skin: SKIN_TONES[0], style: 'streetwear', hero: true },
      { name: 'Mama Sade (Hawker)', gender: 'female', role: 'sidewalk_stroll', x: 5.5, z: 11.0, xMin: -12, xMax: 28, dir: -1, top: '#c2410c', bot: '#1e3a8a', skin: SKIN_TONES[2], style: 'ankara', accent: '#facc15', gele: true, hawker: true },
      { name: 'Tunde (Bus Waiter)', gender: 'male', role: 'bus_waiter', x: 7.4, z: -11.4, faceRot: 0, top: '#1d4ed8', bot: '#1f2937', skin: SKIN_TONES[1], style: 'streetwear' },
      { name: 'Amina (Bus Waiter)', gender: 'female', role: 'bus_waiter', x: 9.2, z: -11.4, faceRot: -0.2, top: '#7e22ce', bot: '#1e293b', skin: SKIN_TONES[4], style: 'ankara', accent: '#fde047', gele: true },
      { name: 'Officer Musa (Patrol)', gender: 'male', role: 'shop_browser', x: -5.5, z: -11.4, faceRot: 0.15, top: '#111827', bot: '#0f172a', skin: SKIN_TONES[3], style: 'uniform', hat: '#0f172a' },

      // Yaba Signalized Zebra Crosswalk
      { name: 'Ngozi (Crosswalk)', gender: 'female', role: 'safe_crosswalk', x: -13.0, z: 10.6, side: 1, top: '#15803d', bot: '#7c2d12', skin: SKIN_TONES[5], style: 'ankara', accent: '#facc15', gele: true },
      { name: 'Bola (Crosswalk)', gender: 'male', role: 'safe_crosswalk', x: -12.2, z: -10.6, side: -1, top: '#b91c1c', bot: '#1f2937', skin: SKIN_TONES[1], style: 'streetwear' },

      // Yaba Commercial Strip
      { name: 'Femi (Yaba Tech)', gender: 'male', role: 'sidewalk_stroll', x: -34, z: -11.4, xMin: -62, xMax: -26, dir: 1, top: '#f8fafc', bot: '#0f172a', skin: SKIN_TONES[0], style: 'streetwear' },
      { name: 'Kemi (Pharmacy)', gender: 'female', role: 'shop_browser', x: -58, z: -14.2, faceRot: Math.PI, top: '#0f766e', bot: '#1e293b', skin: SKIN_TONES[2], style: 'ankara', accent: '#fde047' },
      { name: 'Guard Yusuf', gender: 'male', role: 'shop_browser', x: -46, z: -14.0, faceRot: Math.PI, top: '#1e3a5f', bot: '#0f172a', skin: SKIN_TONES[3], style: 'uniform', hat: '#1d4ed8' },
      { name: 'Ada (Yaba Walk)', gender: 'female', role: 'sidewalk_stroll', x: -42, z: 11.4, xMin: -64, xMax: -26, dir: 1, top: '#be123c', bot: '#1e40af', skin: SKIN_TONES[4], style: 'ankara', accent: '#facc15', gele: true },

      // Mushin Market
      { name: 'Iya Risi (Tomato Stall)', gender: 'female', role: 'market_vendor', x: 25.0, z: 14.9, faceRot: Math.PI, top: '#ca8a04', bot: '#7c2d12', skin: SKIN_TONES[1], style: 'ankara', accent: '#dc2626', gele: true },
      { name: 'Alhaji Garba (Provisions)', gender: 'male', role: 'market_vendor', x: 29.8, z: 15.0, faceRot: Math.PI, top: '#047857', bot: '#292524', skin: SKIN_TONES[3], style: 'streetwear' },
      { name: 'Folake (Market Buyer)', gender: 'female', role: 'sidewalk_stroll', x: 33.0, z: 11.5, xMin: 16, xMax: 58, dir: -1, top: '#db2777', bot: '#312e81', skin: SKIN_TONES[0], style: 'ankara', accent: '#fde047', gele: true },
      { name: 'Seyi (Market Stall)', gender: 'female', role: 'market_vendor', x: 43.0, z: 15.0, faceRot: Math.PI, top: '#ea580c', bot: '#1e3a8a', skin: SKIN_TONES[5], style: 'ankara', accent: '#facc15', gele: true },

      // Commercial East & Backstreet Compounds
      { name: 'Olu (Commercial Walk)', gender: 'male', role: 'sidewalk_stroll', x: 44, z: -11.4, xMin: 18, xMax: 66, dir: -1, top: '#2563eb', bot: '#111827', skin: SKIN_TONES[2], style: 'streetwear' },
      { name: 'Chinyere (Backstreet)', gender: 'female', role: 'sidewalk_stroll', x: -34, z: -41.5, xMin: -54, xMax: -18, dir: 1, top: '#16a34a', bot: '#1e293b', skin: SKIN_TONES[4], style: 'ankara', accent: '#fef08a', gele: true },
      { name: 'Musa (Compound Gate)', gender: 'male', role: 'shop_browser', x: 18.5, z: -43.5, faceRot: 0, top: '#1e3a5f', bot: '#0f172a', skin: SKIN_TONES[1], style: 'uniform', hat: '#1d4ed8' },
    ];

    for (let idx = 0; idx < roster.length; idx++) {
      const cfg = roster[idx];
      const container = new THREE.Group();
      container.name = `phase261_npc_${idx}_${cfg.name.split(' ')[0]}`;
      container.position.set(cfg.x, 0.14, cfg.z);

      let mixer = null;
      let idleAction = null;
      let walkAction = null;
      let detailMeshes = [];

      try {
        const loaded = await assets.loadRiggedHuman(cfg.gender || 'male');
        const rig = loaded.scene;
        detailMeshes = styleHumanRig261(rig, cfg, sharedBodyMat, sharedHeadMat);
        rig.scale.setScalar(cfg.gender === 'female' ? 0.97 : 1.02);
        container.add(rig);

        mixer = new THREE.AnimationMixer(rig);
        const idleClip = sanitizeClip(pickAnimClip(loaded.animations, 'idle'));
        const walkClip = sanitizeClip(pickAnimClip(loaded.animations, 'walk'));
        if (idleClip) { idleAction = mixer.clipAction(idleClip); idleAction.play(); }
        if (walkClip) {
          walkAction = mixer.clipAction(walkClip);
          walkAction.play();
          walkAction.setEffectiveWeight(cfg.role === 'sidewalk_stroll' ? 1 : 0);
        }
        if (idleAction) idleAction.setEffectiveWeight(cfg.role === 'sidewalk_stroll' ? 0 : 1);
        mixer.update((idx * 0.43) % 3.0);
      } catch (err) {
        console.warn(`[NigerianNPCSystem261] Rig load failed for ${cfg.name}:`, err?.message);
      }

      const npc = {
        idx,
        ...cfg,
        root: container,
        detailMeshes,
        mixer,
        idleAction,
        walkAction,
        isMoving: cfg.role === 'sidewalk_stroll',
        walkSpeed: 1.28 + (idx % 4) * 0.14,
        state: cfg.role === 'sidewalk_stroll' ? 'walking' : 'idle',
        stateTimer: 2.0 + (idx % 5) * 1.4,
        lookPhase: idx * 1.1,
        crossTargetZ: cfg.side ? -cfg.side * 10.6 : 10.6,
        renderMode: 'rig', // 'rig' | 'proxy' | 'culled'
        eyesShown: false,
        lastDistSq: 100,
      };

      if (cfg.faceRot !== undefined) container.rotation.y = cfg.faceRot;
      else if (cfg.dir !== undefined) container.rotation.y = cfg.dir > 0 ? Math.PI / 2 : -Math.PI / 2;

      this.group.add(container);
      this.npcs.push(npc);
      this._scoreEntries.push({ npc, score: 0, dSq: 0, inView: false });
      if (cfg.hero) this.heroNpc = npc;
    }

    // 3-Draw-Call Instanced Low-Poly Lagos Pedestrian Proxy Pool (for visible NPCs > 22-38m!)
    const proxyGeos = buildLowPolyProxyGeometries();
    const proxyMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.80, metalness: 0.04, name: 'npc261_proxy_mat' });
    this._proxySkin = new THREE.InstancedMesh(proxyGeos.skinGeo, proxyMat, this.npcs.length);
    this._proxyShirt = new THREE.InstancedMesh(proxyGeos.shirtGeo, proxyMat, this.npcs.length);
    this._proxyPants = new THREE.InstancedMesh(proxyGeos.pantsGeo, proxyMat, this.npcs.length);
    for (const pm of [this._proxySkin, this._proxyShirt, this._proxyPants]) {
      pm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      pm.frustumCulled = false;
      this.group.add(pm);
    }
    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      this._tmpColor.set(npc.skin || SKIN_TONES[0]);
      this._proxySkin.setColorAt(i, this._tmpColor);
      this._tmpColor.set(npc.top || '#1d4ed8');
      this._proxyShirt.setColorAt(i, this._tmpColor);
      this._tmpColor.set(npc.bot || '#1f2937');
      this._proxyPants.setColorAt(i, this._tmpColor);
    }
    if (this._proxySkin.instanceColor) this._proxySkin.instanceColor.needsUpdate = true;
    if (this._proxyShirt.instanceColor) this._proxyShirt.instanceColor.needsUpdate = true;
    if (this._proxyPants.instanceColor) this._proxyPants.instanceColor.needsUpdate = true;

    // 1-Draw-Call Instanced NPC Contact Shadow Pool
    this._shadowPool = new THREE.InstancedMesh(shadowGeo, shadowMat, this.npcs.length);
    this._shadowPool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._shadowPool.frustumCulled = false;
    this._shadowPool.name = 'phase261_npc_contact_shadows';
    this.group.add(this._shadowPool);

    this._ownedDisposables.push(proxyGeos.skinGeo, proxyGeos.shirtGeo, proxyGeos.pantsGeo, proxyMat);
    prepareMobileLambertTwins261(this.group, this._ownedDisposables);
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

  forceReschedule() {
    this._schedTimer = 99;
  }

  update(dt, camera, trafficSignal = null) {
    const safeDt = dt < 0.05 ? dt : 0.05;
    this._frameTick = (this._frameTick + 1) & 3;

    const maxVis = this._preset?.maxVisibleNPCs ?? 8;
    const maxRigs = this._preset?.maxFullRigNPCs ?? 4;
    const rigDist = this._preset?.npcFullRigDist ?? 22;
    const rigEnterSq = (rigDist - 2.5) ** 2;
    const rigExitSq = (rigDist + 2.5) ** 2;
    const eyeDistSq = (this._preset?.npcEyeDetailDist ?? 11) ** 2;
    const cullDistSq = (this._preset?.npcCullDistance ?? 58) ** 2;
    const nearAnimSq = (this._preset?.npcNearAnimDist ?? 14) ** 2;
    const midAnimSq = (this._preset?.npcMidAnimDist ?? 24) ** 2;
    const n = this.npcs.length;

    // 1. Zero-GC Strict Frustum + Hysteresis Rig/Proxy Scheduler (every 0.30s)
    this._schedTimer += safeDt;
    if (this._schedTimer >= 0.30) {
      this._schedTimer = 0;
      this._projMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      this._frustum.setFromProjectionMatrix(this._projMatrix);

      for (let i = 0; i < n; i++) {
        const entry = this._scoreEntries[i];
        const npc = entry.npc;
        const p = npc.root.position;
        this._tmpSphere.center.set(p.x, p.y + 0.95, p.z);
        const dSq = this._tmpSphere.center.distanceToSquared(camera.position);
        npc.lastDistSq = dSq;
        const inView = dSq < 16 || (dSq <= cullDistSq && this._frustum.intersectsSphere(this._tmpSphere));
        entry.dSq = dSq;
        entry.inView = inView;
        entry.score = inView ? dSq : 1e9 + dSq;
      }

      // In-place insertion sort (0 GC!)
      const arr = this._scoreEntries;
      for (let i = 1; i < n; i++) {
        const cur = arr[i];
        let j = i - 1;
        while (j >= 0 && arr[j].score > cur.score) {
          arr[j + 1] = arr[j];
          j--;
        }
        arr[j + 1] = cur;
      }

      let visCount = 0;
      let rigCount = 0;
      let proxyCount = 0;

      for (let i = 0; i < n; i++) {
        const e = arr[i];
        const npc = e.npc;
        if (!e.inView || visCount >= maxVis) {
          npc.renderMode = 'culled';
          npc.root.visible = false;
          continue;
        }
        visCount++;

        // Hysteresis rig <-> proxy switch prevents popping during camera movement!
        const wantsRig = npc.renderMode === 'rig' ? (e.dSq <= rigExitSq) : (e.dSq <= rigEnterSq);
        if (wantsRig && rigCount < maxRigs) {
          npc.renderMode = 'rig';
          npc.root.visible = true;
          rigCount++;

          const showEyes = e.dSq <= eyeDistSq;
          if (showEyes !== npc.eyesShown) {
            npc.eyesShown = showEyes;
            for (let k = 0; k < npc.detailMeshes.length; k++) {
              npc.detailMeshes[k].visible = showEyes;
            }
          }
        } else {
          npc.renderMode = 'proxy';
          npc.root.visible = false;
          proxyCount++;
        }
      }

      this._visibleCount = visCount;
      this._riggedCount = rigCount;
      this._proxyCount = proxyCount;
    }

    // 2. Behavior + Interleaved Animation + Proxy/Shadow InstancedMesh Updates
    const walkSignal = !!trafficSignal?.crosswalkWalk;

    for (let i = 0; i < n; i++) {
      const npc = this.npcs[i];
      if (npc.renderMode === 'rig') {
        this._stepBehavior(npc, safeDt, walkSignal);

        if (npc.mixer) {
          const dSq = npc.lastDistSq;
          if (dSq <= nearAnimSq) {
            npc.mixer.update(safeDt);
          } else if (dSq <= midAnimSq) {
            if ((npc.idx & 1) === (this._frameTick & 1)) npc.mixer.update(safeDt * 2.0);
          } else {
            if ((npc.idx & 3) === this._frameTick) npc.mixer.update(safeDt * 4.0);
          }
        }

        // Hide proxy instance, show contact shadow
        this._proxySkin.setMatrixAt(i, this._zeroMat);
        this._proxyShirt.setMatrixAt(i, this._zeroMat);
        this._proxyPants.setMatrixAt(i, this._zeroMat);

        const p = npc.root.position;
        this._tmpPos.set(p.x, p.y + 0.025, p.z);
        this._tmpMat.compose(this._tmpPos, this._flatQuat, this._tmpShadowScale);
        this._shadowPool.setMatrixAt(i, this._tmpMat);
      } else if (npc.renderMode === 'proxy') {
        // Distant visible citizen -> 150-tri instanced proxy with smooth walking bob (0 skinning cost!)
        if ((npc.idx & 1) === (this._frameTick & 1)) {
          this._stepBehavior(npc, safeDt * 2.0, walkSignal);
        }
        const p = npc.root.position;
        const bob = npc.isMoving ? Math.abs(Math.sin(npc.lookPhase * 6.0)) * 0.055 : 0;
        this._tmpPos.set(p.x, p.y + bob, p.z);
        this._tmpQuat.setFromAxisAngle(this._yAxis, npc.root.rotation.y);
        const s = npc.gender === 'female' ? 0.96 : 1.02;
        this._tmpScale.set(s, s, s);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
        this._proxySkin.setMatrixAt(i, this._tmpMat);
        this._proxyShirt.setMatrixAt(i, this._tmpMat);
        this._proxyPants.setMatrixAt(i, this._tmpMat);

        this._tmpPos.set(p.x, p.y + 0.025, p.z);
        this._tmpMat.compose(this._tmpPos, this._flatQuat, this._tmpShadowScale);
        this._shadowPool.setMatrixAt(i, this._tmpMat);
      } else {
        if ((npc.idx & 3) === this._frameTick) {
          this._stepBehavior(npc, safeDt * 4.0, walkSignal);
        }
        this._proxySkin.setMatrixAt(i, this._zeroMat);
        this._proxyShirt.setMatrixAt(i, this._zeroMat);
        this._proxyPants.setMatrixAt(i, this._zeroMat);
        this._shadowPool.setMatrixAt(i, this._zeroMat);
      }
    }

    this._proxySkin.instanceMatrix.needsUpdate = true;
    this._proxyShirt.instanceMatrix.needsUpdate = true;
    this._proxyPants.instanceMatrix.needsUpdate = true;
    this._shadowPool.instanceMatrix.needsUpdate = true;
  }

  _stepBehavior(npc, dt, crosswalkWalk) {
    const p = npc.root.position;
    npc.stateTimer -= dt;
    npc.lookPhase += dt;

    if (npc.role === 'sidewalk_stroll') {
      if (npc.state === 'walking') {
        p.x += npc.dir * npc.walkSpeed * dt;
        const targetYaw = npc.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        const b = 6 * dt;
        npc.root.rotation.y += (targetYaw - npc.root.rotation.y) * (b < 1 ? b : 1);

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

  getVisibleCount() { return this._visibleCount; }
  getRiggedCount() { return this._riggedCount; }
  getProxyCount() { return this._proxyCount; }
  getTotalCount() { return this.npcs.length; }

  dispose() {
    for (const npc of this.npcs) npc.mixer?.stopAllAction();
    for (const d of this._ownedDisposables) d.dispose?.();
    assets.disposeObject3D(this.group, { disposeSharedTextures: false });
    this.scene.remove(this.group);
  }
}
