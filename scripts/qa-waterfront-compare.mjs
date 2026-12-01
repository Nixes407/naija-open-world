import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const [beforeDir,afterDir]=process.argv.slice(2);
const b=JSON.parse(fs.readFileSync(path.join(beforeDir,'results.json'))),a=JSON.parse(fs.readFileSync(path.join(afterDir,'results.json')));
const checks=[];
function check(name,fn){fn();checks.push({name,pass:true})}
check('same viewport',()=>assert.equal(a.viewport,b.viewport));
check('zero page errors',()=>assert.deepEqual(a.errors,[]));
check('waterfront geometry/UV/normals/material/flags equivalence',()=>assert.equal(a.inventory.canonicalHash,b.inventory.canonicalHash));
check('all triangles retained',()=>assert.equal(a.inventory.totalTriangles,b.inventory.totalTriangles));
check('same material and texture counts',()=>{assert.equal(a.inventory.materialCount,b.inventory.materialCount);assert.equal(a.inventory.textureCount,b.inventory.textureCount)});
check('full waterfront meshes 173 -> 51',()=>{assert.equal(b.inventory.meshCount,173);assert.equal(a.inventory.meshCount,51)});
check('geometry array growth under 64 KiB',()=>assert.ok(a.inventory.geometryBytes-b.inventory.geometryBytes<=65536));
check('small finite cullable barrier/piling bounds',()=>{for(const x of a.inventory.bounds.filter(x=>x.name.startsWith('waterfront_'))){assert.ok(x.frustumCulled&&x.finite);assert.ok(x.size[0]<66&&x.size[2]<17)}});
for(let i=0;i<b.results.length;i++){
 const x=b.results[i],y=a.results[i];
 check(`${x.mode}: water properties/animation/buffer unchanged`,()=>{assert.equal(y.mode,x.mode);assert.equal(y.activeTier,x.activeTier);assert.deepEqual(y.waterStats,x.waterStats);assert.deepEqual(y.surface,x.surface);assert.equal(y.wavesChanged,x.wavesChanged);assert.deepEqual(y.buffer,x.buffer)});
 for(let v=0;v<x.counts.length;v++){
  const old=x.counts[v],now=y.counts[v];
  check(`${x.mode}/${old.view}: matched camera and non-increasing draw calls`,()=>{assert.deepEqual(old.camera,now.camera);assert.deepEqual(old.target,now.target);assert.ok(now.calls<=old.calls)});
 }
 check(`${x.mode}: overview 173 -> 51 calls, same triangles`,()=>{assert.equal(y.counts[0].calls,51);assert.equal(x.counts[0].calls,173);assert.equal(y.counts[0].triangles,x.counts[0].triangles)});
 check(`${x.mode}: facing away rejects every new static batch`,()=>assert.equal(y.counts.find(v=>v.view==='away').objects.filter(n=>n.startsWith('waterfront_')).length,0));
 for(const view of ['approach','near','west'])check(`${x.mode}/${view}: PNG byte-identical`,()=>assert.ok(fs.readFileSync(path.join(beforeDir,`${x.mode}-${view}.png`)).equals(fs.readFileSync(path.join(afterDir,`${x.mode}-${view}.png`)))));
}
const result={checks,passed:checks.length,failed:0,geometryByteDelta:a.inventory.geometryBytes-b.inventory.geometryBytes};
fs.writeFileSync(path.join(afterDir,'comparison.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
