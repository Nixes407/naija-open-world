#!/usr/bin/env node
/**
 * scripts/sketchfab-curate.mjs
 * ---------------------------------------------------------------------------
 * Offline discovery, detail inspection & licence validation CLI for Sketchfab
 * Data API v3 — strictly separated from scripts/polyhaven-acquire.mjs.
 *
 * Commands:
 *   node scripts/sketchfab-curate.mjs discover [--preset minibus] [--q "..."] [--max-faces 40000] [--animated] [--all-licenses]
 *   node scripts/sketchfab-curate.mjs inspect <uid>
 *   node scripts/sketchfab-curate.mjs verify
 *   node scripts/sketchfab-curate.mjs download <uid>   (LOCKED until OAuth2 & shortlist approval)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  fetchSketchfabJSON,
  getSketchfabLicenseCatalog,
  LAGOS_SKETCHFAB_PRESETS,
  normalizeSketchfabModel,
  SKETCHFAB_DOWNLOAD_ENABLED,
} from '../api/sketchfab/_client.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'public/assets/sketchfab/manifest.json');

const [, , cmd, ...args] = process.argv;

function getFlag(name, fallback = null) {
  const idx = args.indexOf(`--${name}`);
  if (idx === -1) return fallback;
  return args[idx + 1] ?? true;
}
function hasFlag(name) {
  return args.includes(`--${name}`);
}

async function cmdDiscover() {
  const presetId = getFlag('preset', null);
  const preset = presetId ? LAGOS_SKETCHFAB_PRESETS[presetId] : null;
  if (presetId && !preset) {
    console.error(`Unknown preset "${presetId}". Available:\n  ${Object.keys(LAGOS_SKETCHFAB_PRESETS).join(', ')}`);
    process.exit(1);
  }
  const q = getFlag('q', preset?.queries?.[0] || 'danfo bus');
  const maxFaces = Number(getFlag('max-faces', preset?.defaultMaxFaces || 40000));
  const animated = hasFlag('animated') || Boolean(preset?.animatedOnly);
  const allLicenses = hasFlag('all-licenses');

  const params = new URLSearchParams({
    type: 'models',
    q,
    downloadable: 'true',
    count: '24',
  });
  if (preset?.category) params.set('categories', preset.category);
  if (animated) params.set('animated', 'true');
  if (maxFaces > 0) params.set('max_face_count', String(maxFaces));

  const [res, licCat] = await Promise.all([
    fetchSketchfabJSON(`/search?${params.toString()}`, { ttlMs: 0 }),
    getSketchfabLicenseCatalog(),
  ]);

  const items = (res.data?.results || [])
    .map((r) => normalizeSketchfabModel(r, licCat))
    .filter((m) => (allLicenses ? true : m.license.commercialSafeForPipeline));

  console.log(`\n[Sketchfab Discover] query="${q}" maxFaces<=${maxFaces} -> ${items.length}/${res.data?.results?.length || 0} commercial-safe models:\n`);
  for (const m of items.slice(0, 15)) {
    const sizeStr = m.mobile.estimatedSizeMB != null ? `${m.mobile.estimatedSizeMB}MB` : '?MB';
    console.log(
      `  ${m.uid} | ${String(m.faceCount ?? '?').padStart(7)} faces | ${sizeStr.padStart(7)} | ` +
      `anim:${m.animationCount} | ${(m.license.slug || 'unver').padEnd(7)} | ${m.mobile.tier.padEnd(18)} | ${m.name} — by ${m.creator.username}`
    );
  }
}

async function cmdInspect() {
  const uid = args[0];
  if (!uid) {
    console.error('Usage: node scripts/sketchfab-curate.mjs inspect <uid>');
    process.exit(1);
  }
  const [detailRes, licCat] = await Promise.all([
    fetchSketchfabJSON(`/models/${encodeURIComponent(uid)}`, { ttlMs: 0 }),
    getSketchfabLicenseCatalog(),
  ]);
  const model = normalizeSketchfabModel(detailRes.data, licCat, { verifiedFromDetail: true });
  console.log(JSON.stringify({
    uid: model.uid,
    name: model.name,
    creator: model.creator,
    viewerUrl: model.viewerUrl,
    isDownloadable: model.isDownloadable,
    faceCount: model.faceCount,
    vertexCount: model.vertexCount,
    animationCount: model.animationCount,
    pbrType: model.pbrType,
    textureCount: model.textureCount,
    materialCount: model.materialCount,
    license: model.license,
    mobile: model.mobile,
  }, null, 2));
}

async function cmdVerify() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    console.error('Missing public/assets/sketchfab/manifest.json');
    process.exit(1);
  }
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const entries = Object.values(manifest.assets || {});
  console.log(`[Sketchfab Verify] ${entries.length} approved local models registered (downloadWorkflowApproved=${manifest.downloadWorkflowApproved}).`);
  let bad = 0;
  for (const e of entries) {
    if (!e.uid || !e.creatorUsername || !e.licenseSlug || !e.commercialAllowed || !e.attributionText) {
      console.error(`  INVALID ATTRIBUTION RECORD: ${e.uid || 'unknown'}`);
      bad++;
    }
  }
  if (bad > 0) process.exit(1);
  console.log('[Sketchfab Verify] Attribution schema valid & strictly separated from Poly Haven.');
}

function cmdDownload() {
  console.error(
    `[Sketchfab Download LOCKED] SKETCHFAB_DOWNLOAD_APPROVED=${SKETCHFAB_DOWNLOAD_ENABLED}.\n` +
    'Phase 6 Gate: Sketchfab model downloading requires:\n' +
    '  1. User approval of OAuth 2.0 Authorization Code flow & shortlisted models.\n' +
    '  2. Valid Sketchfab Bearer OAuth2 token (never bypassed, never exposed to browser).\n' +
    '  3. Verified commercial licence (CC0 / CC BY / Free Standard) recorded in public/assets/sketchfab/manifest.json.'
  );
  process.exit(2);
}

switch (cmd) {
  case 'discover': await cmdDiscover(); break;
  case 'inspect': await cmdInspect(); break;
  case 'verify': await cmdVerify(); break;
  case 'download': cmdDownload(); break;
  default:
    console.log('Usage: node scripts/sketchfab-curate.mjs <discover|inspect|verify|download>');
}
