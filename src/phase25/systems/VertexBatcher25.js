import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * VertexBatcher25.js (Phase 2.5 — Advanced Android Draw-Call & Material Batching)
 * ---------------------------------------------------------------------------
 * Goes beyond single-material merging by ALSO collapsing untextured opaque
 * solid-color PBR materials into shared vertex-colored material tiers
 * (`matte`, `satin`, `metallic`)!
 *
 * Result:
 *  - Multi-part sculpted wheels (tyre + sidewall + rim + hub + 5 alloy spokes
 *    + brake rotor) bake into ONE single draw call per wheel!
 *  - Market produce basins, tomatoes, onions, yams, plantains, crates, stools,
 *    iron railings, generator canopies & car trims collapse from ~120+ draw
 *    calls into just 3 shared vertex-colored draw calls!
 *  - Textured PBR meshes (plaster, asphalt, corrugated iron, signs, murals)
 *    still merge cleanly per exact material instance.
 */

const SHARED_VC_MATS = {
  matte: null,
  satin: null,
  metallic: null,
};

export function getSharedVertexColorMaterials() {
  if (!SHARED_VC_MATS.matte) {
    SHARED_VC_MATS.matte = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.05,
      name: 'vc_pbr_matte',
    });
    SHARED_VC_MATS.satin = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.26,
      name: 'vc_pbr_satin',
    });
    SHARED_VC_MATS.metallic = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.34,
      metalness: 0.72,
      name: 'vc_pbr_metallic',
    });
  }
  return SHARED_VC_MATS;
}

function isSimpleSolidStandardMat(m) {
  if (!m || !m.isMeshStandardMaterial) return false;
  if (m.map || m.normalMap || m.roughnessMap || m.metalnessMap || m.emissiveMap || m.alphaMap) return false;
  if (m.transparent || m.vertexColors) return false;
  if (m.side === THREE.DoubleSide) return false;
  if (m.emissive && m.emissiveIntensity > 0.05 && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.05) return false;
  if (m.userData?.noVertexBake) return false;
  return true;
}

function pickVertexColorTier(m) {
  const vc = getSharedVertexColorMaterials();
  if ((m.metalness ?? 0) >= 0.55) return vc.metallic;
  if ((m.roughness ?? 0.8) <= 0.58) return vc.satin;
  return vc.matte;
}

function normalizeGeometry(geom, relMatrix, bakeColor = null) {
  let clone = geom.index ? geom.toNonIndexed() : geom.clone();
  clone.applyMatrix4(relMatrix);

  if (!clone.attributes.normal) clone.computeVertexNormals();
  const count = clone.attributes.position.count;
  if (!clone.attributes.uv) {
    clone.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }

  for (const attr of Object.keys(clone.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv' && !(bakeColor && attr === 'color')) {
      clone.deleteAttribute(attr);
    }
  }

  if (bakeColor) {
    const colors = new Float32Array(count * 3);
    const r = bakeColor.r;
    const g = bakeColor.g;
    const b = bakeColor.b;
    for (let i = 0; i < count; i++) {
      const o = i * 3;
      colors[o] = r;
      colors[o + 1] = g;
      colors[o + 2] = b;
    }
    clone.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  } else if (clone.attributes.color) {
    clone.deleteAttribute('color');
  }

  clone.clearGroups();
  return clone;
}

/**
 * Merges static meshes inside `rootGroup`:
 *  - Solid untextured opaque PBR meshes bake their color into vertex attributes
 *    and merge into 3 shared PBR tiers (`vc_pbr_matte`, `vc_pbr_satin`, `vc_pbr_metallic`).
 *  - Textured/transparent/emissive meshes merge per exact material reference.
 *  - Preserves shadow-casting split so non-shadow tiny trim never forces an
 *    entire merged bucket into the shadow pass!
 */
export function batchStaticMeshes25(rootGroup, {
  allowVertexColorBake = true,
  castShadowDefault = true,
  receiveShadowDefault = true,
  splitByShadowCaster = true,
} = {}) {
  rootGroup.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(rootGroup.matrixWorld).invert();

  const buckets = new Map(); // bucketKey -> { mat, geometries, castShadow, receiveShadow }
  const toRemove = [];

  rootGroup.traverse((obj) => {
    if (!obj.isMesh || obj.isSkinnedMesh || obj.isInstancedMesh) return;
    if (obj.userData?.noBatch) return;
    let p = obj.parent;
    while (p && p !== rootGroup) {
      if (p.userData?.noBatch || p.isLOD) return;
      p = p.parent;
    }
    if (Array.isArray(obj.material) || !obj.material || !obj.geometry) return;
    if (!obj.geometry.attributes?.position) return;

    const bake = allowVertexColorBake && isSimpleSolidStandardMat(obj.material);
    const targetMat = bake ? pickVertexColorTier(obj.material) : obj.material;
    const casts = !!(obj.castShadow && castShadowDefault);
    const key = splitByShadowCaster ? `${targetMat.uuid}_${casts ? 'S' : 'N'}` : targetMat.uuid;

    const relMatrix = new THREE.Matrix4().multiplyMatrices(rootInv, obj.matrixWorld);
    const normalized = normalizeGeometry(obj.geometry, relMatrix, bake ? obj.material.color : null);

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { mat: targetMat, geometries: [], castShadow: casts, receiveShadow: false };
      buckets.set(key, bucket);
    }
    bucket.geometries.push(normalized);
    if (obj.receiveShadow) bucket.receiveShadow = true;
    toRemove.push({ mesh: obj, key });
  });

  const mergedKeys = new Set();
  const newMeshes = [];

  for (const [key, bucket] of buckets.entries()) {
    if (bucket.geometries.length < 2) {
      bucket.geometries.forEach((g) => g.dispose());
      continue;
    }
    const merged = mergeGeometries(bucket.geometries, false);
    bucket.geometries.forEach((g) => g.dispose());
    if (!merged) continue;

    const mesh = new THREE.Mesh(merged, bucket.mat);
    mesh.castShadow = bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow && receiveShadowDefault;
    mesh.name = `batched25_${bucket.mat.name || key.slice(0, 8)}`;
    newMeshes.push(mesh);
    mergedKeys.add(key);
  }

  for (const entry of toRemove) {
    if (!mergedKeys.has(entry.key)) continue;
    entry.mesh.parent?.remove(entry.mesh);
  }
  for (const m of newMeshes) {
    rootGroup.add(m);
  }

  return newMeshes.length;
}

/**
 * Bake a multi-mesh group (such as a detailed 7-part automotive wheel!) into ONE
 * single vertex-colored BufferGeometry + Material so it renders in 1 draw call.
 */
export function bakeSingleMesh(partsGroup, targetMaterial = null) {
  partsGroup.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(partsGroup.matrixWorld).invert();
  const geos = [];
  partsGroup.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry?.attributes?.position) return;
    const rel = new THREE.Matrix4().multiplyMatrices(inv, obj.matrixWorld);
    const col = obj.material?.color || new THREE.Color(0xffffff);
    geos.push(normalizeGeometry(obj.geometry, rel, col));
  });
  if (geos.length === 0) return null;
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  if (!merged) return null;
  const mat = targetMaterial || getSharedVertexColorMaterials().satin;
  return new THREE.Mesh(merged, mat);
}
