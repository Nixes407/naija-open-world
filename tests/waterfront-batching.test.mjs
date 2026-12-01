import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import assets from '../src/core/AssetManager.js';
import WaterSystem from '../src/world/WaterSystem.js';
import { createMainGameProfiles } from '../src/graphics/MainGameGraphicsProfiles.js';

// Geometry-only fixture: no DOM/texture network required. Production textures,
// UVs and image fidelity are checked separately by the browser A/B harness.
function fixture() {
  class TestWater extends WaterSystem {
    _createWaterNormalTexture() { return new THREE.DataTexture(new Uint8Array([128,128,255,255]), 1, 1); }
  }
  const original = assets.createPBRMaterial;
  const pbr = new Map();
  assets.createPBRMaterial = (_set, options) => {
    if (!pbr.has(options.cacheKey)) pbr.set(options.cacheKey, new THREE.MeshStandardMaterial({ color: options.color, roughness: options.roughness }));
    return pbr.get(options.cacheKey);
  };
  const scene = new THREE.Scene(), water = new TestWater(scene);
  try { water.build(); } finally { assets.createPBRMaterial = original; }
  const meshes = [];
  water._group.traverse(o => { if (o.isMesh) meshes.push(o); });
  return { scene, water, meshes };
}

test('only static barriers and pilings are merged; all triangles/materials retained', () => {
  const { meshes, water } = fixture();
  assert.equal(meshes.length, 51);
  assert.equal(meshes.reduce((n,m) => n + (m.geometry.index?.count || m.geometry.attributes.position.count) / 3, 0), 2472);
  assert.equal(new Set(meshes.map(m => m.material)).size, 15);
  assert.equal(water._group.getObjectByName('waterfront_seawall_barriers').children.length, 28);
  assert.equal(meshes.filter(m => m.name.startsWith('waterfront_pilings_batch')).length, 2);
});

test('striped barriers reuse their original two materials and preserve both colors', () => {
  const { water } = fixture();
  const meshes = water._group.getObjectByName('waterfront_seawall_barriers').children;
  assert.equal(new Set(meshes.map(m => m.material)).size, 2);
  for (const color of ['f1f5f9', '1e293b']) {
    const selected = meshes.filter(m => m.material.color.getHexString() === color);
    assert.equal(selected.reduce((sum,m) => sum + m.geometry.attributes.position.count / 3, 0), 67 * 12);
  }
});

test('finite local bounds contain all merged vertices and stay spatially small', () => {
  const { meshes } = fixture(); let checked = 0;
  for (const m of meshes.filter(m => m.name.startsWith('waterfront_'))) {
    const g = m.geometry;
    assert.ok(m.frustumCulled && g.boundingBox && g.boundingSphere);
    assert.ok(Number.isFinite(g.boundingSphere.radius));
    const size = g.boundingBox.getSize(new THREE.Vector3());
    assert.ok(size.x < 66 && size.z < 17);
    const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p,i);
      assert.ok(g.boundingBox.containsPoint(v));
      assert.ok(v.distanceTo(g.boundingSphere.center) <= g.boundingSphere.radius + 1e-5);
      checked++;
    }
  }
  assert.ok(checked > 6000);
});

test('water, transparent foam, decks, boats and oil rig stay separate', () => {
  const { meshes, water } = fixture();
  const lagoon = water._group.getObjectByName('lagoon');
  assert.ok(lagoon.parent === water._group && lagoon.material === water._waterMat);
  assert.ok(lagoon.material.normalMap === water._normalTex);
  assert.equal(meshes.filter(m => m.material.transparent).length, 1);
  assert.equal(meshes.find(m => m.material.transparent).material.opacity, .35);
  assert.equal(meshes.filter(m => m.material.color.getHexString() === 'f8fafc').length, 4);
  assert.equal(meshes.filter(m => m.material.color.getHexString() === 'b91c1c').length, 2);
  assert.equal(meshes.filter(m => m.material.color.getHexString() === 'eef2f6').length, 2);
  assert.equal(meshes.filter(m => m.material.color.getHexString() === '64748b').length, 5);
});

for (const tier of ['LOW','MEDIUM','HIGH']) test(`${tier} water profile and animation path unchanged`, () => {
  const { water } = fixture(), profile = createMainGameProfiles()[tier];
  water._clock = { getElapsedTime: () => 10 };
  water.setGraphicsProfile(profile);
  water.update();
  assert.equal(water._waterMat.normalScale.x, profile.waterNormalScale);
  assert.equal(water._waterMat.roughness, profile.waterRoughness);
  assert.equal(water._normalTex.offset.x, tier === 'LOW' ? 0 : .25);
  assert.equal(water._normalTex.offset.y, tier === 'LOW' ? 0 : .18);
});

test('spatial batches are rejected as the camera approaches, retreats and turns away', () => {
  const { water, meshes } = fixture();
  water._group.updateMatrixWorld(true);
  const batches = meshes.filter(m => m.name.startsWith('waterfront_'));
  const camera = new THREE.PerspectiveCamera(60, 844 / 390, .1, 2400);
  const frustum = new THREE.Frustum(), matrix = new THREE.Matrix4();
  const counts = [];
  for (const [position, target] of [
    [[0,100,850],[0,0,432]], [[0,8,390],[0,0,480]],
    [[0,3,420],[95,0,455]], [[0,8,390],[0,8,250]],
  ]) {
    camera.position.set(...position); camera.lookAt(...target); camera.updateMatrixWorld(true);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    counts.push(batches.filter(m => frustum.intersectsObject(m)).length);
  }
  assert.equal(counts[0], 30);
  assert.ok(counts[1] > 0 && counts[1] < 30);
  assert.ok(counts[2] > 0 && counts[2] < 30);
  assert.equal(counts[3], 0);
});
