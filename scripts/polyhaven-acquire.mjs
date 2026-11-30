#!/usr/bin/env node
/**
 * scripts/polyhaven-acquire.mjs
 * ---------------------------------------------------------------------------
 * Curated Poly Haven Asset Discovery, Validation & Local Acquisition CLI
 * for Naija Open World.
 *
 * Remember: Vercel Function filesystems are ephemeral — approved assets MUST
 * be downloaded, validated, optimized, and committed/hosted statically under
 * `public/assets/polyhaven/` and registered in `manifest.json` so gameplay
 * NEVER downloads assets from the live API every session!
 *
 * Usage:
 *   node scripts/polyhaven-acquire.mjs discover --preset lagos_urban --type models --maxPoly 15000 --limit 25
 *   node scripts/polyhaven-acquire.mjs inspect <asset_id>
 *   node scripts/polyhaven-acquire.mjs acquire <asset_id> [--res 1k|2k] [--district ikeja|lagos_island|victoria_island]
 *   node scripts/polyhaven-acquire.mjs verify
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  fetchPolyHavenJSON,
  LAGOS_SEARCH_PRESETS,
  normalizeAssetRecord,
  analyzePolyHavenFiles,
  POLYHAVEN_USER_AGENT,
} from '../api/polyhaven/_client.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PH_PUBLIC_DIR = path.join(ROOT, 'public/assets/polyhaven');
const MANIFEST_PATH = path.join(PH_PUBLIC_DIR, 'manifest.json');

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) { args[k] = next; i++; }
      else args[k] = true;
    } else {
      args._.push(a);
    }
  }
  return args;
}

function readManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    return {
      schemaVersion: 1,
      credit: 'Powered by Poly Haven',
      creditUrl: 'https://polyhaven.com',
      license: 'CC0',
      updatedAt: new Date().toISOString(),
      assets: {},
    };
  }
  return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
}

function writeManifest(manifest) {
  fs.mkdirSync(PH_PUBLIC_DIR, { recursive: true });
  manifest.updatedAt = new Date().toISOString();
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');
}

async function downloadFileVerified(url, destPath, expectedMd5 = null) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const res = await fetch(url, {
    headers: { 'User-Agent': POLYHAVEN_USER_AGENT },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const actualMd5 = crypto.createHash('md5').update(buf).digest('hex');
  if (expectedMd5 && actualMd5 !== expectedMd5) {
    throw new Error(`MD5 mismatch for ${path.basename(destPath)}: expected ${expectedMd5}, got ${actualMd5}`);
  }
  fs.writeFileSync(destPath, buf);
  return { bytes: buf.length, md5: actualMd5 };
}

function validateDownloadedGltf(gltfPath) {
  const raw = JSON.parse(fs.readFileSync(gltfPath, 'utf8'));
  const dir = path.dirname(gltfPath);
  const meshes = raw.meshes || [];
  let primitiveCount = 0;
  let estimatedTriangles = 0;

  for (const m of meshes) {
    for (const p of (m.primitives || [])) {
      primitiveCount++;
      const accIdx = p.indices ?? p.attributes?.POSITION;
      if (typeof accIdx === 'number' && raw.accessors?.[accIdx]) {
        const cnt = raw.accessors[accIdx].count || 0;
        estimatedTriangles += Math.round(cnt / 3);
      }
    }
  }

  const missingDeps = [];
  for (const b of (raw.buffers || [])) {
    if (b.uri && !b.uri.startsWith('data:') && !fs.existsSync(path.join(dir, b.uri))) {
      missingDeps.push(b.uri);
    }
  }
  for (const im of (raw.images || [])) {
    if (im.uri && !im.uri.startsWith('data:') && !fs.existsSync(path.join(dir, im.uri))) {
      missingDeps.push(im.uri);
    }
  }

  return {
    valid: missingDeps.length === 0 && meshes.length > 0,
    meshCount: meshes.length,
    primitiveCount,
    estimatedTriangles,
    materialCount: (raw.materials || []).length,
    textureCount: (raw.images || []).length,
    animationCount: (raw.animations || []).length,
    missingDependencies: missingDeps,
  };
}

async function cmdDiscover(args) {
  const type = args.type || 'all';
  const presetKey = args.preset || 'lagos_urban';
  const maxPoly = args.maxPoly ? Number(args.maxPoly) : null;
  const limit = Number(args.limit) || 20;
  const q = (args.q || '').toLowerCase();

  const qs = ['hdris', 'textures', 'models'].includes(type) ? `?t=${type}` : '';
  const { data } = await fetchPolyHavenJSON(`/assets${qs}`);
  const preset = LAGOS_SEARCH_PRESETS[presetKey] || null;
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];

  const list = [];
  for (const [id, raw] of Object.entries(data)) {
    const rec = normalizeAssetRecord(id, raw);
    if (maxPoly && rec.type === 'model' && rec.polycount && rec.polycount > maxPoly) continue;
    const hay = `${rec.id} ${rec.name} ${rec.category} ${rec.tags.join(' ')} ${rec.description}`.toLowerCase();
    if (terms.length && !terms.every((t) => hay.includes(t))) continue;
    let score = Math.log10((rec.downloadCount || 1) + 10);
    if (preset) {
      if (preset.exclude.some((ex) => hay.includes(ex))) continue;
      let hits = 0;
      for (const kw of preset.keywords) if (hay.includes(kw)) hits++;
      if (hits === 0) continue;
      score += hits * 4.5;
    }
    list.push({ rec, score });
  }
  list.sort((a, b) => b.score - a.score);
  console.log(`Found ${list.length} matching Poly Haven assets (type=${type}, preset=${presetKey}). Showing top ${limit}:\n`);
  for (const { rec, score } of list.slice(0, limit)) {
    const polyStr = rec.polycount ? `${rec.polycount.toLocaleString()} tris` : (rec.maxResolution ? `${rec.maxResolution.join('x')}` : '-');
    console.log(`- [${rec.type.toUpperCase()}] ${rec.id.padEnd(32)} | ${rec.name} | ${polyStr} | LOD:${rec.hasLods ? 'Y' : 'N'} | score:${score.toFixed(1)}`);
  }
}

async function cmdInspect(assetId) {
  if (!assetId) throw new Error('Usage: inspect <asset_id>');
  const [{ data: info }, { data: files }] = await Promise.all([
    fetchPolyHavenJSON(`/info/${encodeURIComponent(assetId)}`),
    fetchPolyHavenJSON(`/files/${encodeURIComponent(assetId)}`),
  ]);
  const rec = normalizeAssetRecord(assetId, info);
  const analysis = analyzePolyHavenFiles(assetId, files, info);
  console.log(JSON.stringify({ metadata: rec, validation: analysis }, null, 2));
}

async function cmdAcquire(assetId, args) {
  if (!assetId) throw new Error('Usage: acquire <asset_id> [--res 1k|2k] [--district lagos_island|ikeja|victoria_island]');
  const [{ data: info }, { data: files }] = await Promise.all([
    fetchPolyHavenJSON(`/info/${encodeURIComponent(assetId)}`),
    fetchPolyHavenJSON(`/files/${encodeURIComponent(assetId)}`),
  ]);
  const rec = normalizeAssetRecord(assetId, info);
  const analysis = analyzePolyHavenFiles(assetId, files, info);

  if (!analysis.threeJsCompatible || analysis.downloadPlan.length === 0) {
    throw new Error(`Asset "${assetId}" is NOT directly Three.js compatible. Notes: ${analysis.conversionNotes.join(' ')}`);
  }

  const folderType = rec.type === 'model' ? 'models' : (rec.type === 'hdri' ? 'hdris' : 'textures');
  const assetDir = path.join(PH_PUBLIC_DIR, folderType, assetId);
  const downloaded = [];
  let totalBytes = 0;

  console.log(`[PolyHaven Acquire] Downloading ${analysis.downloadPlan.length} files for ${assetId} (${analysis.totalEstimatedMB} MB est.)...`);
  for (const item of analysis.downloadPlan) {
    const dest = path.join(assetDir, item.relativePath);
    const res = await downloadFileVerified(item.url, dest, item.md5);
    totalBytes += res.bytes;
    downloaded.push({
      role: item.role,
      path: `/assets/polyhaven/${folderType}/${assetId}/${item.relativePath}`,
      bytes: res.bytes,
      md5: res.md5,
    });
    console.log(`  OK ${item.relativePath} (${(res.bytes / 1024).toFixed(1)} KB, md5 verified)`);
  }

  let gltfValidation = null;
  if (rec.type === 'model') {
    const gltfItem = analysis.downloadPlan.find((p) => p.role === 'gltf');
    if (gltfItem) {
      gltfValidation = validateDownloadedGltf(path.join(assetDir, gltfItem.relativePath));
      if (!gltfValidation.valid) {
        throw new Error(`glTF validation failed for ${assetId}: ${JSON.stringify(gltfValidation)}`);
      }
      console.log(`  VALIDATED glTF: ${gltfValidation.meshCount} meshes, ${gltfValidation.estimatedTriangles} tris, ${gltfValidation.materialCount} mats, ${gltfValidation.textureCount} textures.`);
    }
  }

  const manifest = readManifest();
  manifest.assets[assetId] = {
    id: assetId,
    name: rec.name,
    type: rec.type,
    district: args.district || 'lagos_urban',
    category: rec.category,
    tags: rec.tags,
    authors: rec.authors,
    license: 'CC0',
    source: 'Poly Haven',
    sourceUrl: rec.sourceUrl,
    resolution: analysis.recommendedResolution,
    polycount: rec.polycount,
    hasLods: rec.hasLods,
    totalBytes,
    files: downloaded,
    gltfValidation,
    conversionNotes: analysis.conversionNotes,
    acquiredAt: new Date().toISOString(),
  };
  writeManifest(manifest);
  console.log(`[PolyHaven Acquire] Registered "${assetId}" in public/assets/polyhaven/manifest.json (${(totalBytes / 1024).toFixed(1)} KB total).`);
}

function cmdVerify() {
  const manifest = readManifest();
  const entries = Object.values(manifest.assets || {});
  console.log(`[PolyHaven Verify] ${entries.length} local approved assets registered.`);
  let missing = 0;
  for (const a of entries) {
    for (const f of (a.files || [])) {
      const diskPath = path.join(ROOT, 'public', f.path);
      if (!fs.existsSync(diskPath)) {
        console.error(`  MISSING: ${f.path}`);
        missing++;
      }
    }
  }
  if (missing === 0) console.log('[PolyHaven Verify] All manifest files present on disk!');
  else process.exit(1);
}

const args = parseArgs(process.argv.slice(2));
const cmd = args._[0] || 'verify';

try {
  if (cmd === 'discover') await cmdDiscover(args);
  else if (cmd === 'inspect') await cmdInspect(args._[1]);
  else if (cmd === 'acquire') await cmdAcquire(args._[1], args);
  else if (cmd === 'verify') cmdVerify();
  else console.log('Commands: discover | inspect <id> | acquire <id> | verify');
} catch (err) {
  console.error('[PolyHaven CLI Error]', err.message || err);
  process.exit(1);
}
