import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * GeometryBatcher.js (Phase 2 — Android Draw-Call Optimization Utility)
 * ---------------------------------------------------------------------------
 * Merges static `THREE.Mesh` children inside a container group by shared
 * material instance, collapsing dozens/hundreds of modular architectural or
 * prop sub-parts into single batched draw calls while keeping shadows &
 * materials identical.
 *
 * Skips SkinnedMeshes, InstancedMeshes, LOD containers, and any node with
 * `userData.noBatch === true` (such as spinning wheels, traffic lights, or
 * animated lightbars).
 */
export function batchStaticMeshes(rootGroup, { castShadowDefault = true, receiveShadowDefault = true } = {}) {
  rootGroup.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(rootGroup.matrixWorld).invert();

  const buckets = new Map(); // material -> { geometries: [], castShadow, receiveShadow }
  const toRemove = [];

  rootGroup.traverse((obj) => {
    if (!obj.isMesh || obj.isSkinnedMesh || obj.isInstancedMesh) return;
    if (obj.userData?.noBatch) return;
    // Skip if any ancestor is marked noBatch or is an inner LOD/Instanced container
    let p = obj.parent;
    while (p && p !== rootGroup) {
      if (p.userData?.noBatch || p.isLOD) return;
      p = p.parent;
    }
    if (Array.isArray(obj.material) || !obj.material || !obj.geometry) return;

    const geom = obj.geometry;
    if (!geom.attributes?.position) return;

    // Normalize into non-indexed geometry with matching position/normal/uv attributes
    let clone = geom.index ? geom.toNonIndexed() : geom.clone();
    const relMatrix = new THREE.Matrix4().multiplyMatrices(rootInv, obj.matrixWorld);
    clone.applyMatrix4(relMatrix);

    if (!clone.attributes.normal) clone.computeVertexNormals();
    const posCount = clone.attributes.position.count;
    if (!clone.attributes.uv) {
      clone.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posCount * 2), 2));
    }

    // Keep strictly the canonical 3 attributes so mergeGeometries never rejects mismatches
    for (const attrName of Object.keys(clone.attributes)) {
      if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
        clone.deleteAttribute(attrName);
      }
    }
    clone.clearGroups();

    let bucket = buckets.get(obj.material);
    if (!bucket) {
      bucket = { geometries: [], castShadow: false, receiveShadow: false };
      buckets.set(obj.material, bucket);
    }
    bucket.geometries.push(clone);
    if (obj.castShadow) bucket.castShadow = true;
    if (obj.receiveShadow) bucket.receiveShadow = true;
    toRemove.push(obj);
  });

  // Only batch materials that actually have 2+ meshes (avoids unnecessary geometry clones)
  const mergedMeshes = [];
  const actuallyRemoved = new Set();

  for (const [mat, bucket] of buckets.entries()) {
    if (bucket.geometries.length < 2) {
      bucket.geometries.forEach((g) => g.dispose());
      continue;
    }
    const merged = mergeGeometries(bucket.geometries, false);
    bucket.geometries.forEach((g) => g.dispose());
    if (!merged) continue;

    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = bucket.castShadow && castShadowDefault;
    mesh.receiveShadow = bucket.receiveShadow && receiveShadowDefault;
    mesh.name = `batched_${mat.name || mat.uuid.slice(0, 6)}`;
    mergedMeshes.push(mesh);
    actuallyRemoved.add(mat);
  }

  for (const oldMesh of toRemove) {
    if (!actuallyRemoved.has(oldMesh.material)) continue;
    oldMesh.parent?.remove(oldMesh);
  }
  for (const m of mergedMeshes) {
    rootGroup.add(m);
  }

  return mergedMeshes.length;
}
