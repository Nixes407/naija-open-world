#!/usr/bin/env node
/**
 * scripts/polyhaven-phase1-optimize.mjs
 * ---------------------------------------------------------------------------
 * Acquires the 11 user-approved Phase 1 Poly Haven CC0 assets from
 * https://api.polyhaven.com (MD5-verified), performs real Android mobile
 * optimization (Meshopt-compressed LOD0 + simplified LOD1 GLBs, resized
 * mobile textures), measures exact raw vs optimized byte sizes, and writes
 * public/assets/polyhaven/manifest.json.
 *
 * Strictly scoped to the 11 approved Phase 1 assets only.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, weld, quantize, meshopt, simplify } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import {
  fetchPolyHavenJSON,
  analyzePolyHavenFiles,
  POLYHAVEN_USER_AGENT,
} from '../api/polyhaven/_client.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_ROOT = path.join(ROOT, 'public/assets/polyhaven');
const RAW_STAGE = '/tmp/polyhaven_phase1_raw';
const MANIFEST_PATH = path.join(OUT_ROOT, 'manifest.json');

const PHASE1_APPROVED = {
  models: [
    { id: 'rollershutter_door', district: 'lagos_island_ikeja', role: 'Shopfront rolling shutter' },
    { id: 'utility_box_01', district: 'all_lagos', role: 'NEPA / EKEDC utility power box' },
    { id: 'security_light', district: 'all_lagos', role: 'Compound security floodlight' },
    { id: 'potted_plant_04', district: 'victoria_island', role: 'Plaza / terrace potted plant' },
  ],
  textures: [
    { id: 'asphalt_04', district: 'ikeja_lagos_island', role: 'Cracked Lagos tarmac road' },
    { id: 'corrugated_iron', district: 'lagos_island_ikeja', role: 'Weathered zinc roofing' },
    { id: 'yellow_plaster_02', district: 'lagos_island_ikeja', role: 'Ochre/yellow Lagos wall plaster' },
    { id: 'herringbone_concrete_tile_03', district: 'ikeja_victoria_island', role: 'Interlocking street pavers' },
    { id: 'concrete_tile_facade', district: 'victoria_island_ikeja', role: 'Modern office facade cladding' },
  ],
  hdris: [
    { id: 'kloofendal_48d_partly_cloudy_puresky', district: 'all_lagos', role: 'Midday tropical sun IBL' },
    { id: 'sunset_jhbcentral', district: 'all_lagos', role: 'Urban golden-hour sunset IBL' },
  ],
};

function md5File(p) {
  return crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex');
}

async function downloadVerified(url, destPath, expectedMd5 = null) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  if (fs.existsSync(destPath) && expectedMd5 && md5File(destPath) === expectedMd5) {
    return { bytes: fs.statSync(destPath).size, md5: expectedMd5, reused: true };
  }
  const res = await fetch(url, { headers: { 'User-Agent': POLYHAVEN_USER_AGENT } });
  if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const actualMd5 = crypto.createHash('md5').update(buf).digest('hex');
  if (expectedMd5 && actualMd5 !== expectedMd5) {
    throw new Error(`MD5 mismatch for ${path.basename(destPath)}: expected ${expectedMd5}, got ${actualMd5}`);
  }
  fs.writeFileSync(destPath, buf);
  return { bytes: buf.length, md5: actualMd5, reused: false };
}

function optimizeImagePillow(srcPath, destPath, maxDim = 512, quality = 82) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const py = `
from PIL import Image
im = Image.open(${JSON.stringify(srcPath)})
if im.mode not in ('RGB', 'L'):
    im = im.convert('RGB')
w, h = im.size
if max(w, h) > ${maxDim}:
    im = im.resize((min(w, ${maxDim}), min(h, ${maxDim})), Image.Resampling.LANCZOS)
im.save(${JSON.stringify(destPath)}, format='JPEG', quality=${quality}, optimize=True, progressive=True)
print(im.size[0], im.size[1])
`;
  const dims = execFileSync('python3', ['-c', py], { encoding: 'utf8' }).trim();
  return { bytes: fs.statSync(destPath).size, dims };
}

function countDocGeometry(doc) {
  let triangles = 0;
  let vertices = 0;
  let meshes = 0;
  let primitives = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    meshes++;
    for (const prim of mesh.listPrimitives()) {
      primitives++;
      const pos = prim.getAttribute('POSITION');
      const idx = prim.getIndices();
      if (pos) vertices += pos.getCount();
      if (idx) triangles += Math.floor(idx.getCount() / 3);
      else if (pos) triangles += Math.floor(pos.getCount() / 3);
    }
  }
  return {
    meshes,
    primitives,
    materials: doc.getRoot().listMaterials().length,
    textures: doc.getRoot().listTextures().length,
    animations: doc.getRoot().listAnimations().length,
    triangles,
    vertices,
  };
}

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

const manifest = {
  schemaVersion: 1,
  phase: 'Phase 1',
  credit: 'Powered by Poly Haven',
  creditUrl: 'https://polyhaven.com',
  license: 'CC0 Public Domain',
  generatedAt: new Date().toISOString(),
  assets: {},
};

const statsReport = {
  models: [],
  textures: [],
  hdris: [],
  totals: { rawBytes: 0, optimizedBytes: 0 },
};

// ── 1. MODELS (4) ──────────────────────────────────────────────────────────
for (const item of PHASE1_APPROVED.models) {
  console.log(`\n[MODEL] Processing ${item.id}...`);
  const [{ data: info }, { data: files }] = await Promise.all([
    fetchPolyHavenJSON(`/info/${item.id}`, { ttlMs: 0 }),
    fetchPolyHavenJSON(`/files/${item.id}`, { ttlMs: 0 }),
  ]);
  const analysis = analyzePolyHavenFiles(item.id, files, info);
  const stageDir = path.join(RAW_STAGE, 'models', item.id);
  fs.mkdirSync(stageDir, { recursive: true });

  let rawBytes = 0;
  let gltfRawPath = null;
  for (const f of analysis.downloadPlan) {
    const dest = path.join(stageDir, f.relativePath);
    const dl = await downloadVerified(f.url, dest, f.md5);
    rawBytes += dl.bytes;
    if (f.role === 'gltf') gltfRawPath = dest;
  }

  // Create resized mobile texture staging copy so gltf-transform packs 512px JPG textures cleanly
  const mobileStageDir = path.join(RAW_STAGE, 'models_512', item.id);
  fs.rmSync(mobileStageDir, { recursive: true, force: true });
  fs.cpSync(stageDir, mobileStageDir, { recursive: true });

  const texDir = path.join(mobileStageDir, 'textures');
  if (fs.existsSync(texDir)) {
    for (const fname of fs.readdirSync(texDir)) {
      const tp = path.join(texDir, fname);
      if (/\.(jpe?g|png)$/i.test(fname)) {
        // Keep alpha PNGs if any; convert opaque JPG/PNG maps to 512px optimized JPG/PNG
        if (/\.png$/i.test(fname)) {
          const pyPng = `
from PIL import Image
im = Image.open(${JSON.stringify(tp)})
if max(im.size) > 512:
    im = im.resize((512, 512), Image.Resampling.LANCZOS)
im.save(${JSON.stringify(tp)}, optimize=True)
`;
          execFileSync('python3', ['-c', pyPng]);
        } else {
          optimizeImagePillow(tp, tp, 512, 82);
        }
      }
    }
  }

  const outDir = path.join(OUT_ROOT, 'models', item.id);
  fs.mkdirSync(outDir, { recursive: true });

  // Build LOD0 (Meshopt-compressed GLB)
  const doc0 = await io.read(path.join(mobileStageDir, path.basename(gltfRawPath)));
  const rawStats = countDocGeometry(doc0);
  await doc0.transform(
    dedup(),
    prune(),
    weld({ tolerance: 0.0001 }),
    quantize(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' })
  );
  const lod0Path = path.join(outDir, `${item.id}_lod0.glb`);
  await io.write(lod0Path, doc0);
  const lod0Bytes = fs.statSync(lod0Path).size;
  const lod0Stats = countDocGeometry(doc0);

  // Build LOD1 (Simplified ~35% tris + Meshopt-compressed GLB for mobile distance LOD)
  const doc1 = await io.read(path.join(mobileStageDir, path.basename(gltfRawPath)));
  await doc1.transform(
    dedup(),
    prune(),
    weld({ tolerance: 0.0005 }),
    simplify({ simplifier: MeshoptSimplifier, ratio: 0.35, error: 0.015 }),
    quantize(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' })
  );
  const lod1Path = path.join(outDir, `${item.id}_lod1.glb`);
  await io.write(lod1Path, doc1);
  const lod1Bytes = fs.statSync(lod1Path).size;
  const lod1Stats = countDocGeometry(doc1);

  const optimizedTotal = lod0Bytes + lod1Bytes;
  statsReport.totals.rawBytes += rawBytes;
  statsReport.totals.optimizedBytes += optimizedTotal;

  const rec = {
    id: item.id,
    name: info.name,
    type: 'model',
    source: 'polyhaven',
    sourceUrl: `https://polyhaven.com/a/${item.id}`,
    license: 'CC0',
    authors: info.authors || {},
    district: item.district,
    role: item.role,
    resolution: '512px_mobile_meshopt_glb',
    rawSourceResolution: '1k_gltf',
    rawDownloadBytes: rawBytes,
    optimizedBytes: optimizedTotal,
    compressionRatioPct: Number(((1 - optimizedTotal / rawBytes) * 100).toFixed(1)),
    lods: {
      lod0: {
        path: `/assets/polyhaven/models/${item.id}/${item.id}_lod0.glb`,
        bytes: lod0Bytes,
        ...lod0Stats,
        meshoptCompressed: true,
      },
      lod1: {
        path: `/assets/polyhaven/models/${item.id}/${item.id}_lod1.glb`,
        bytes: lod1Bytes,
        ...lod1Stats,
        meshoptCompressed: true,
      },
    },
    files: [
      { role: 'glb', lod: 0, path: `/assets/polyhaven/models/${item.id}/${item.id}_lod0.glb`, bytes: lod0Bytes },
      { role: 'glb_lod1', lod: 1, path: `/assets/polyhaven/models/${item.id}/${item.id}_lod1.glb`, bytes: lod1Bytes },
    ],
    rawGeometry: rawStats,
    acquiredAt: new Date().toISOString(),
  };

  manifest.assets[item.id] = rec;
  statsReport.models.push(rec);
  console.log(
    `  ✓ ${item.id}: raw=${(rawBytes / 1048576).toFixed(2)} MB -> LOD0=${(lod0Bytes / 1024).toFixed(0)} KB (${lod0Stats.triangles} tris) + LOD1=${(lod1Bytes / 1024).toFixed(0)} KB (${lod1Stats.triangles} tris)`
  );
}

// ── 2. PBR TEXTURES (5) ────────────────────────────────────────────────────
for (const item of PHASE1_APPROVED.textures) {
  console.log(`\n[TEXTURE] Processing ${item.id}...`);
  const [{ data: info }, { data: files }] = await Promise.all([
    fetchPolyHavenJSON(`/info/${item.id}`, { ttlMs: 0 }),
    fetchPolyHavenJSON(`/files/${item.id}`, { ttlMs: 0 }),
  ]);
  const analysis = analyzePolyHavenFiles(item.id, files, info);
  const stageDir = path.join(RAW_STAGE, 'textures', item.id);
  const outDir = path.join(OUT_ROOT, 'textures', item.id);
  fs.mkdirSync(stageDir, { recursive: true });
  fs.mkdirSync(outDir, { recursive: true });

  let rawBytes = 0;
  let optBytes = 0;
  const outFiles = [];

  for (const f of analysis.downloadPlan) {
    const rawDest = path.join(stageDir, f.relativePath);
    const dl = await downloadVerified(f.url, rawDest, f.md5);
    rawBytes += dl.bytes;

    // Mobile-optimized 1024x1024 progressive JPG (q80 diffuse, q78 normal/rough) for sharp Lagos PBR at low mobile weight
    const optName = `${item.id}_${f.role}_1k.jpg`;
    const optDest = path.join(outDir, optName);
    const q = f.role === 'diff' ? 82 : 78;
    const opt = optimizeImagePillow(rawDest, optDest, 1024, q);
    optBytes += opt.bytes;
    outFiles.push({
      role: f.role,
      path: `/assets/polyhaven/textures/${item.id}/${optName}`,
      bytes: opt.bytes,
      dimensions: opt.dims,
      rawBytes: dl.bytes,
      sourceMd5: dl.md5,
    });
  }

  statsReport.totals.rawBytes += rawBytes;
  statsReport.totals.optimizedBytes += optBytes;

  const rec = {
    id: item.id,
    name: info.name,
    type: 'texture',
    source: 'polyhaven',
    sourceUrl: `https://polyhaven.com/a/${item.id}`,
    license: 'CC0',
    authors: info.authors || {},
    district: item.district,
    role: item.role,
    resolution: '1024x1024_mobile_jpg',
    rawDownloadBytes: rawBytes,
    optimizedBytes: optBytes,
    compressionRatioPct: Number(((1 - optBytes / rawBytes) * 100).toFixed(1)),
    files: outFiles,
    acquiredAt: new Date().toISOString(),
  };

  manifest.assets[item.id] = rec;
  statsReport.textures.push(rec);
  console.log(
    `  ✓ ${item.id}: raw=${(rawBytes / 1048576).toFixed(2)} MB -> opt=${(optBytes / 1024).toFixed(0)} KB (${outFiles.map((f) => `${f.role}:${(f.bytes / 1024).toFixed(0)}KB`).join(', ')})`
  );
}

// ── 3. HDRIs (2) ───────────────────────────────────────────────────────────
for (const item of PHASE1_APPROVED.hdris) {
  console.log(`\n[HDRI] Processing ${item.id}...`);
  const [{ data: info }, { data: files }] = await Promise.all([
    fetchPolyHavenJSON(`/info/${item.id}`, { ttlMs: 0 }),
    fetchPolyHavenJSON(`/files/${item.id}`, { ttlMs: 0 }),
  ]);
  const analysis = analyzePolyHavenFiles(item.id, files, info);
  const outDir = path.join(OUT_ROOT, 'hdris', item.id);
  fs.mkdirSync(outDir, { recursive: true });

  const f = analysis.downloadPlan[0];
  const outName = `${item.id}_1k.hdr`;
  const outDest = path.join(outDir, outName);
  const dl = await downloadVerified(f.url, outDest, f.md5);

  statsReport.totals.rawBytes += dl.bytes;
  statsReport.totals.optimizedBytes += dl.bytes;

  const rec = {
    id: item.id,
    name: info.name,
    type: 'hdri',
    source: 'polyhaven',
    sourceUrl: `https://polyhaven.com/a/${item.id}`,
    license: 'CC0',
    authors: info.authors || {},
    district: item.district,
    role: item.role,
    resolution: '1k_hdr',
    rawDownloadBytes: dl.bytes,
    optimizedBytes: dl.bytes,
    compressionRatioPct: 0,
    files: [
      {
        role: 'hdri',
        path: `/assets/polyhaven/hdris/${item.id}/${outName}`,
        bytes: dl.bytes,
        sourceMd5: dl.md5,
      },
    ],
    acquiredAt: new Date().toISOString(),
  };

  manifest.assets[item.id] = rec;
  statsReport.hdris.push(rec);
  console.log(`  ✓ ${item.id}: ${(dl.bytes / 1048576).toFixed(2)} MB (MD5 verified)`);
}

fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
fs.writeFileSync('/tmp/phase1_polyhaven_measurements.json', JSON.stringify(statsReport, null, 2));

console.log('\n=== PHASE 1 POLY HAVEN MEASURED TOTALS ===');
console.log(`Raw downloaded 1K total:       ${(statsReport.totals.rawBytes / 1048576).toFixed(2)} MB`);
console.log(`Optimized Android total:       ${(statsReport.totals.optimizedBytes / 1048576).toFixed(2)} MB`);
console.log(`Actual measured reduction:     ${((1 - statsReport.totals.optimizedBytes / statsReport.totals.rawBytes) * 100).toFixed(1)}%`);
console.log(`Manifest updated:              ${MANIFEST_PATH}`);
