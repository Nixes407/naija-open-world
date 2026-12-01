import * as THREE from 'three';

/** A per-system consumer of the existing graphics profile, not a tier selector.
 * Only presentation is culled: gameplay proximity/interaction checks remain live.
 * Bounds are the padded, clip-sampled envelopes prepared by AssetManager.
 */
export default class NPCVisibilityBudget {
  constructor(camera = null) {
    this.camera = camera;
    this.entries = [];
    this.profile = { npcCullDistance: 65, npcNearAnimationDistance: 18,
      npcMidAnimationDistance: 35, npcMidAnimationIntervalSec: 1 / 30,
      npcFarAnimationIntervalSec: 0.05 };
    this._frustum = new THREE.Frustum();
    this._matrix = new THREE.Matrix4();
    this._sphere = new THREE.Sphere();
    this.stats = { totalNPCs: 0, visibleNPCs: 0, culledNPCs: 0,
      activeMixers: 0, animationUpdates: 0, presentationUpdates: 0,
      proximityChecks: 0, aiUpdates: 0 };
  }

  setGraphicsProfile(profile) { this.profile = profile; }

  add(model, mixer) {
    const entry = { model, mixer, elapsed: 0, wasRelevant: false, relevant: false };
    this.entries.push(entry);
    return entry;
  }

  update(dt, playerPos) {
    const camera = this.camera;
    if (camera) {
      camera.updateWorldMatrix(true, false);
      this._matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      this._frustum.setFromProjectionMatrix(this._matrix, camera.coordinateSystem);
    }
    const p = this.profile;
    const near = p.npcNearAnimationDistance ?? 18;
    const mid = p.npcMidAnimationDistance ?? 35;
    const limit = p.npcCullDistance ?? 65;
    const s = this.stats;
    s.totalNPCs = this.entries.length;
    s.visibleNPCs = s.culledNPCs = s.activeMixers = s.animationUpdates = 0;
    s.presentationUpdates = 0;
    for (const e of this.entries) {
      e.model.updateWorldMatrix(true, false);
      this._sphere.copy(e.model.userData.npcCullSphere).applyMatrix4(e.model.matrixWorld);
      const dx = playerPos ? this._sphere.center.x - playerPos.x : 0;
      const dz = playerPos ? this._sphere.center.z - playerPos.z : 0;
      const d2 = dx * dx + dz * dz;
      // Hysteresis and a padded sphere prevent edge popping. Keep close NPCs
      // animation-ready even behind the camera; per-mesh frustum tests still apply.
      const range = limit + (e.wasRelevant ? 8 : 0);
      this._sphere.radius += 0.8;
      const relevant = d2 <= range * range &&
        (!camera || d2 <= near * near || this._frustum.intersectsSphere(this._sphere));
      e.relevant = relevant;
      e.model.visible = relevant;
      if (!relevant) {
        s.culledNPCs++;
        e.elapsed = 0; // Do not accumulate minutes of hidden animation catch-up.
        e.wasRelevant = false;
        continue;
      }
      s.visibleNPCs++;
      s.activeMixers += e.mixer ? 1 : 0;
      const interval = d2 <= near * near ? 0 : d2 <= mid * mid
        ? (p.npcMidAnimationIntervalSec ?? 1 / 30)
        : (p.npcFarAnimationIntervalSec ?? 0.05);
      e.elapsed += Math.max(0, dt);
      if (e.mixer && (!e.wasRelevant || interval === 0 || e.elapsed + 1e-8 >= interval)) {
        // First visible frame refreshes the skeleton immediately, with no hidden-time jump.
        e.mixer.update(e.elapsed);
        e.elapsed = 0;
        s.animationUpdates++;
      }
      e.wasRelevant = true;
    }
    return s;
  }

  getStats() { return { ...this.stats }; }
}
