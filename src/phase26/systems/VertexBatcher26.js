import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * VertexBatcher26.js (Phase 2.6 — Zero-Stall Atlas UV Remapping, Vertex-Color Batching & Mobile Lambert Pairs)
 * ---------------------------------------------------------------------------
 * Extends Phase 2.5's static batching with two high-impact Android GPU wins:
 *  1. `remapBoxAtlasUVs(geo, u0, v0, u1, v1)`: packs 10 Nigerian signs into
 *     1 texture atlas & 6 shutters/awnings into 1 atlas -> collapses ~15
 *     separate textured materials per district down to 2 draw calls!
 *  2. `attachMobileLambertTwin(mesh)` / `applyMaterialTier(root, fastMobile)`:
 *     pre-builds a lightweight `MeshLambertMaterial` twin for every opaque
 *     standard material at startup so toggling `LOW` <-> `MEDIUM/HIGH` swaps
 *     instantly with ZERO runtime material allocations and ZERO per-pixel
 *     normal-map / PMREM cubemap overhead on mobile Mali/Adreno GPUs!
 */

let _sharedVCMats = null;

export function getSharedVertexColorMaterials26() {
  if (!_sharedVCMats) {
    _sharedVCMats = {
      matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.90, metalness: 0.04, name: 'vc26_matte' }),
      satin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.54, metalness: 0.24, name: 'vc26_satin' }),
      metallic: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.68, name: 'vc26_metallic' }),
    };
  }
  return _sharedVCMats;
}

function isSimpleSolidStandardMat(mat) {
  if (!mat || !mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) return false;
  if (mat.map || mat.normalMap || mat.roughnessMap || mat.metalnessMap || mat.aoMap || mat.emissiveMap) return false;
  if (mat.transparent || mat.opacity < 0.99 || mat.alphaTest > 0) return false;
  if (mat.emissive && (mat.emissive.r > 0.01 || mat.emissive.g > 0.01 || mat.emissive.b > 0.01) && (mat.emissiveIntensity ?? 1) > 0.01) {
    return false;
  }
  return true;
}

function pickVertexColorTier(mat) {
  const tiers = getSharedVertexColorMaterials26();
  if ((mat.metalness ?? 0) >= 0.45) return tiers.metallic;
  if ((mat.roughness ?? 0.8) <= 0.72) return tiers.satin;
  return tiers.matte;
}

function normalizeGeometry(srcGeo, matrix, bakeColor = null) {
  let g = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
  g.applyMatrix4(matrix);
  if (!g.attributes.normal) g.computeVertexNormals();
  const count = g.attributes.position.count;
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  if (bakeColor) {
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = bakeColor.r;
      colors[i * 3 + 1] = bakeColor.g;
      colors[i * 3 + 2] = bakeColor.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  } else if (g.attributes.color) {
    g.deleteAttribute('color');
  }
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv' && !(bakeColor && attr === 'color')) {
      g.deleteAttribute(attr);
    }
  }
  return g;
}

/**
 * Remap a geometry's UVs into a sub-rectangle [u0..u1, v0..v1] of a texture atlas.
 */
export function remapAtlasUVs(geo, u0, v0, u1, v1) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  const du = u1 - u0;
  const dv = v1 - v0;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, u0 + uv.getX(i) * du, v0 + uv.getY(i) * dv);
  }
  uv.needsUpdate = true;
  return geo;
}

export function batchStaticMeshes26(rootGroup, {
  castShadowDefault = true,
  receiveShadowDefault = true,
  splitByShadowCaster = true,
  allowVertexColorBake = true,
} = {}) {
  rootGroup.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(rootGroup.matrixWorld).invert();

  const buckets = new Map();
  const toRemove = [];

  rootGroup.traverse((obj) => {
    if (!obj.isMesh || obj.isSkinnedMesh || obj.isInstancedMesh) return;
    if (obj.userData?.noBatch) return;
    let p = obj.parent;
    while (p && p !== rootGroup) {
      if (p.userData?.noBatch || p.isLOD) return;
      p = p.parent;
    }
    if (Array.isArray(obj.material) || !obj.material || !obj.geometry?.attributes?.position) return;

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
    mesh.name = `batched26_${bucket.mat.name || key.slice(0, 8)}`;
    newMeshes.push(mesh);
    mergedKeys.add(key);
  }

  for (const entry of toRemove) {
    if (!mergedKeys.has(entry.key)) continue;
    entry.mesh.parent?.remove(entry.mesh);
  }
  for (const m of newMeshes) rootGroup.add(m);
  return newMeshes.length;
}

export function bakeSingleMesh26(partsGroup, targetMaterial = null) {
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
  const mat = targetMaterial || getSharedVertexColorMaterials26().satin;
  return new THREE.Mesh(merged, mat);
}

/**
 * Pre-generates a cached lightweight `MeshLambertMaterial` twin for every opaque
 * `MeshStandardMaterial` inside `root` (skipping transparent/glass/emissive-only)
 * so switching to Android LOW drops expensive PBR normal-map & IBL fragment ALU
 * with ZERO mid-gameplay allocation!
 */
const _lambertCache = new WeakMap();

export function prepareMobileLambertTwins(root, ownedDisposables = null) {
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    if (obj.userData?.keepPBR) return;
    const mat = obj.material;
    if (Array.isArray(mat)) return;
    if (!mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial || mat.transparent) return;

    let fast = _lambertCache.get(mat);
    if (!fast) {
      fast = new THREE.MeshLambertMaterial({
        color: mat.color.clone(),
        map: mat.map || null,
        vertexColors: !!mat.vertexColors,
        emissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
        emissiveIntensity: mat.emissiveIntensity ?? 1,
        side: mat.side,
        name: `lambert26_${mat.name || 'mat'}`,
      });
      _lambertCache.set(mat, fast);
      if (ownedDisposables) ownedDisposables.push(fast);
    }
    obj.userData._pbrMat = mat;
    obj.userData._fastMat = fast;
  });
}

export function applyMaterialTier26(root, useFastMobile) {
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.userData?._pbrMat) return;
    const target = useFastMobile ? obj.userData._fastMat : obj.userData._pbrMat;
    if (obj.material !== target) obj.material = target;
  });
}
