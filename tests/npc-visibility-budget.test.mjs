import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import NPCVisibilityBudget from '../src/graphics/NPCVisibilityBudget.js';
import { createMainGameProfiles } from '../src/graphics/MainGameGraphicsProfiles.js';

function fixture(tier = 'LOW') {
  const camera = new THREE.PerspectiveCamera(60, 2, 0.1, 1000);
  camera.position.set(0, 1, 0);
  camera.lookAt(0, 1, -10);
  const model = new THREE.Group();
  model.userData.npcCullSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.5);
  let updates = 0, elapsed = 0;
  const mixer = { update(dt) { updates++; elapsed += dt; } };
  const budget = new NPCVisibilityBudget(camera);
  budget.setGraphicsProfile(createMainGameProfiles()[tier]);
  budget.add(model, mixer);
  const player = new THREE.Vector3();
  const tick = (count = 1) => { for (let i = 0; i < count; i++) budget.update(1 / 60, player); };
  return { camera, model, budget, player, tick, calls: () => updates, elapsed: () => elapsed };
}

for (const [tier, distance, expected] of [
  ['LOW', 5, 120], ['LOW', 30, 60], ['LOW', 50, 40],
  ['MEDIUM', 5, 120], ['MEDIUM', 50, 60], ['HIGH', 50, 120],
]) test(`${tier} animation budget at ${distance}m`, () => {
  const f = fixture(tier); f.model.position.z = -distance; f.tick();
  const before = f.calls(); f.tick(120);
  assert.equal(f.calls() - before, expected);
});

test('far/offscreen mixers stop and return without hidden-time catchup', () => {
  const f = fixture(); f.model.position.z = -30; f.tick();
  f.model.position.z = 30; const before = f.elapsed(); f.tick(600);
  assert.equal(f.model.visible, false); assert.equal(f.elapsed(), before);
  f.model.position.z = -30; f.tick();
  assert.equal(f.model.visible, true);
  assert.ok(f.elapsed() - before > 0 && f.elapsed() - before < 0.02);
});

test('nearby characters remain animation-ready behind camera', () => {
  const f = fixture(); f.model.position.z = 5; f.tick(120);
  assert.equal(f.calls(), 120);
});

test('distance hysteresis prevents boundary flicker', () => {
  const f = fixture();
  for (const [distance, visible] of [[64, true], [70, true], [75, false], [70, false], [64, true]]) {
    f.model.position.z = -distance; f.tick(); assert.equal(f.model.visible, visible);
  }
});

test('live profile changes restore distant actors', () => {
  const f = fixture(); f.model.position.z = -100; f.tick();
  assert.equal(f.model.visible, false);
  f.budget.setGraphicsProfile(createMainGameProfiles().MEDIUM); f.tick();
  assert.equal(f.model.visible, true);
});

test('sphere crossing view edge is retained', () => {
  const f = fixture(); f.camera.aspect = 1; f.camera.updateProjectionMatrix();
  f.model.position.set(18, 0, -30); f.tick(); assert.equal(f.model.visible, true);
  f.model.position.x = 30; f.tick(); assert.equal(f.model.visible, false);
});

test('stats expose real mixer updates separately from relevance', () => {
  const f = fixture(); f.model.position.z = -50; f.tick(); f.tick();
  const stats = f.budget.getStats();
  assert.equal(stats.totalNPCs, 1); assert.equal(stats.activeMixers, 1);
  assert.equal(stats.animationUpdates, 0);
  f.model.position.z = -500; f.tick();
  assert.equal(f.budget.getStats().culledNPCs, 1);
});
