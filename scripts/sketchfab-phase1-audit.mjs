#!/usr/bin/env node
/**
 * scripts/sketchfab-phase1-audit.mjs
 * ---------------------------------------------------------------------------
 * Individually verifies licence, creator attribution, downloadable status, and
 * third-party trademark / IP review notes for the 10 Phase 1 approved Sketchfab
 * models via live Sketchfab Data API v3 (`GET /v3/models/{uid}`).
 *
 * Strictly:
 *  - Performs ZERO downloads (SKETCHFAB_DOWNLOAD_APPROVED=false).
 *  - Requests ZERO personal API tokens.
 *  - Only admits verified CC0 or CC BY models (keeps Free Standard excluded/pending).
 *  - Records results in public/assets/sketchfab/manifest.json (strictly separate
 *    from public/assets/polyhaven/manifest.json).
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  fetchSketchfabJSON,
  getSketchfabLicenseCatalog,
  normalizeSketchfabModel,
  SKETCHFAB_DOWNLOAD_ENABLED,
} from '../api/sketchfab/_client.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'public/assets/sketchfab/manifest.json');

const PHASE1_SKETCHFAB_APPROVED = [
  {
    uid: '41b71827dcc94339b627fb79d9a7adb7',
    category: 'vehicles',
    role: 'Lagos Danfo Bus',
    ipTrademarkCheck: 'REVIEW REQUIRED: Inspect Volkswagen T3 front grille badge & commercial stickers/text on textures; de-badge/replace with fictional Lagos graphics before release.',
    optimizationPlan: 'Decimate 40.9k → ~12k–15k faces + LOD1 (~4k), resize textures to 1K/512px, pack Meshopt GLB.',
  },
  {
    uid: 'a066fa74844c43878f7174d3ade85773',
    category: 'vehicles',
    role: '2005 Toyota Hiace',
    ipTrademarkCheck: 'TRADEMARK FLAG: "Toyota" / "Hiace" are third-party vehicle trademarks; model may include Toyota front emblem & Japanese signage. Must strip brand emblems/badges & use fictional Lagos brand/livery before commercial use.',
    optimizationPlan: 'Already mobile-lean (8,348 faces, ~0.60 MB); de-badge texture & generate LOD1 (~2.8k faces) + Meshopt GLB.',
  },
  {
    uid: 'c7c87455ad014b3f9fc8c9fb2d164a61',
    category: 'vehicles',
    role: 'Low Poly Autorickshaw (Keke Napep)',
    ipTrademarkCheck: 'REVIEW REQUIRED: Check front cowl/plate for Bajaj or regional logos; apply generic yellow/black Lagos Keke livery.',
    optimizationPlan: 'Mobile-ready geometry (4,800 faces); optimize texture to 512px + LOD1 (~1.8k) + Meshopt GLB.',
  },
  {
    uid: 'cd34fcf7d3e94368ac1364c97841af2e',
    category: 'characters',
    role: 'Senegalese Casamance Male & Female',
    ipTrademarkCheck: 'LOW TRADEMARK RISK: Inspect clothing textures for any hidden brand marks; confirm cultural authenticity & clean rig retargeting.',
    optimizationPlan: 'Lean geometry (7,225 faces, 4 animations); raw GLB is 16.43 MB due to oversized textures — compress textures to 512px + Meshopt GLB.',
  },
  {
    uid: 'f83cb67bcbc04018aed6ce3bbca11106',
    category: 'characters',
    role: 'Security Guard',
    ipTrademarkCheck: 'REVIEW REQUIRED: Inspect uniform shoulder patch/badge textures to ensure no real-world police/security company trademarks; replace with fictional Lagos estate security patch.',
    optimizationPlan: '8,540 faces (PBR metalness, 7 mats); merge materials/atlas & compress textures to 512px + Meshopt GLB.',
  },
  {
    uid: '146a0eac61174258a5e4409ad6533b6e',
    category: 'street_props',
    role: 'Low poly generator',
    ipTrademarkCheck: 'TRADEMARK FLAG: Preview texture visibly displays "CATERPILLER" (brand-adjacent to Caterpillar®). Must repaint/remove decal texture to generic fictional Lagos generator branding before commercial use.',
    optimizationPlan: 'Very lean geometry (1,640 faces); repaint decal + 512px texture + LOD1 (~600 faces) + Meshopt GLB.',
  },
  {
    uid: '52c926f621ff4d61a2fb66a9160b3c91',
    category: 'street_props',
    role: 'Plastic Water Tank (500 Lts)',
    ipTrademarkCheck: 'REVIEW REQUIRED: Inspect embossed tank text/logo on black cylinder; ensure generic "500L" / fictional Lagos tank marking.',
    optimizationPlan: 'Already ultra-lean (3,263 faces, 0.15 MB); add LOD1 (~1k) + instancing for rooftop/compound water tanks.',
  },
  {
    uid: '882bfc1b677f48eb82d6dc9f7516c299',
    category: 'street_props',
    role: 'Rusty Kiosk 01',
    ipTrademarkCheck: 'REVIEW REQUIRED: Inspect weathered metal signage/graffiti on textures; replace with authentic fictional Lagos POS/recharge signboard.',
    optimizationPlan: 'Ultra-low geometry (289 faces); raw GLB is 5.81 MB from high-res textures — resize to 512px + Meshopt GLB.',
  },
  {
    uid: '8db89d219a60466da1995316d83af100',
    category: 'street_props',
    role: 'Traffic Light',
    ipTrademarkCheck: 'LOW TRADEMARK RISK: Standard municipal traffic signal silhouette; verify no proprietary brand decals.',
    optimizationPlan: 'Already ultra-lean (4,128 faces, 0.21 MB); wire shared emissive R/Y/G materials + LOD1 + instancing.',
  },
  {
    uid: 'afff4fd9e05549f6b1d5668b9eb36af7',
    category: 'architecture',
    role: 'Edificio multifamiliar',
    ipTrademarkCheck: 'LOW TRADEMARK RISK: Generic multi-storey concrete apartment facade; verify no real-world shop logos on ground floor.',
    optimizationPlan: 'Ultra-lean geometry (1,303 faces, 2.11 MB); compress facade atlas to 1K + Meshopt GLB.',
  },
];

const licCatalog = await getSketchfabLicenseCatalog();
const manifest = {
  schemaVersion: 1,
  phase: 'Phase 1',
  source: 'sketchfab',
  sourceName: 'Sketchfab Data API v3',
  sourceUrl: 'https://sketchfab.com',
  attributionPolicy: 'Strictly separate attribution registry from Poly Haven. Only individually verified CC0 and CC BY models admitted in Phase 1; Free Standard kept pending; third-party trademark/IP clearance required prior to commercial release.',
  downloadWorkflowApproved: SKETCHFAB_DOWNLOAD_ENABLED,
  downloadAuthFlow: 'OAuth 2.0 Authorization Code (/api/sketchfab/oauth/authorize → /callback; disabled while SKETCHFAB_DOWNLOAD_APPROVED=false)',
  generatedAt: new Date().toISOString(),
  assets: {},
};

let ccByCount = 0;
let cc0Count = 0;
let rejectedCount = 0;

for (const entry of PHASE1_SKETCHFAB_APPROVED) {
  const { data: raw } = await fetchSketchfabJSON(`/models/${entry.uid}`, { ttlMs: 0 });
  const model = normalizeSketchfabModel(raw, licCatalog, { verifiedFromDetail: true });

  // Strict Phase 1B policy: prioritize CC0 & CC BY ONLY (Free Standard stays pending!)
  const slug = model.license.slug;
  const passesPhase1License = (slug === 'cc0' || slug === 'by') && model.isDownloadable && !model.isProtected && !model.license.isPaid;

  if (!passesPhase1License) {
    rejectedCount++;
    console.warn(`  [SKIPPED] ${entry.uid} (${model.name}) failed strict CC0/CC-BY Phase 1 gate: slug=${slug}`);
    continue;
  }
  if (slug === 'by') ccByCount++;
  if (slug === 'cc0') cc0Count++;

  manifest.assets[entry.uid] = {
    uid: model.uid,
    name: model.name,
    category: entry.category,
    role: entry.role,
    source: 'sketchfab',
    status: 'approved_pending_oauth_acquisition',
    downloaded: false,
    localFiles: [],
    creatorUsername: model.creator.username,
    creatorDisplayName: model.creator.displayName,
    creatorProfileUrl: model.creator.profileUrl,
    modelUrl: model.viewerUrl,
    embedUrl: model.embedUrl,
    thumbnailUrl: model.thumbnailUrl,
    licenseSlug: model.license.slug,
    licenseLabel: model.license.label,
    licenseFullName: model.license.fullName,
    licenseUrl: model.license.url,
    attributionRequired: model.license.attributionRequired,
    attributionText: model.license.attributionText,
    commercialAllowed: model.license.commercialAllowed,
    downloadableStatus: model.isDownloadable,
    ipTrademarkCheck: entry.ipTrademarkCheck,
    geometrySpecs: {
      faceCount: model.faceCount,
      vertexCount: model.vertexCount,
      animationCount: model.animationCount,
      materialCount: model.materialCount,
      textureCount: model.textureCount,
      pbrType: model.pbrType,
    },
    optimizationPlan: entry.optimizationPlan,
    licenseVerifiedAt: new Date().toISOString(),
  };

  console.log(
    `  ✓ VERIFIED [${slug.toUpperCase()}] ${entry.uid} | ${model.name} by @${model.creator.username} | ` +
    `${model.faceCount}f / anim:${model.animationCount} | IP: ${entry.ipTrademarkCheck.slice(0, 48)}...`
  );
  await new Promise((r) => setTimeout(r, 150));
}

fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
console.log(`\n[Sketchfab Phase 1 Audit Complete] CC BY=${ccByCount}, CC0=${cc0Count}, Rejected=${rejectedCount}, Downloaded=0 (OAuth2 gate locked).`);
console.log(`Updated separate registry: ${MANIFEST_PATH}`);
