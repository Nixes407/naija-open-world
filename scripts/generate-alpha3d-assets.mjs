#!/usr/bin/env node
/**
 * scripts/generate-alpha3d-assets.mjs
 * ---------------------------------------------------------------------------
 * Local CLI pipeline for generating custom Lagos 3D GLB assets via Alpha3D
 * (`POST https://api.alpha3d.io/v1/jobs`).
 *
 * Reads `ASSET_GEN_API_KEY` from gitignored `.env.local` or process.env —
 * NEVER hardcodes or commits credentials.
 *
 * Usage:
 *   node scripts/generate-alpha3d-assets.mjs
 */

import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const ENV_PATH = path.join(ROOT, '.env.local');
const OUT_DIR = path.join(ROOT, 'public/assets/models/custom');

function readApiKey() {
  if (process.env.ASSET_GEN_API_KEY) return process.env.ASSET_GEN_API_KEY.trim();
  if (fs.existsSync(ENV_PATH)) {
    const raw = fs.readFileSync(ENV_PATH, 'utf8');
    const m = raw.match(/^ASSET_GEN_API_KEY=(.+)$/m);
    if (m) return m[1].trim().replace(/^['"]|['"]$/g, '');
  }
  return '';
}

const LAGOS_PROMPTS = [
  {
    slug: 'lagos_danfo_bus',
    prompt:
      'Realistic Lagos Nigeria yellow Danfo Volkswagen T3 minibus with two black horizontal side stripes, weathered chrome bumpers, roof rack, game-ready low-poly PBR 3D asset',
  },
  {
    slug: 'lagos_keke_napep',
    prompt:
      'Realistic Nigerian yellow and black Keke Napep Bajaj RE three-wheeler auto rickshaw taxi with black canvas canopy roof, game-ready PBR 3D vehicle',
  },
  {
    slug: 'lagos_suya_grill',
    prompt:
      'Authentic Nigerian roadside Suya charcoal metal drum grill stand with glowing embers, skewered spiced beef meat, sliced onions and wooden tray, game-ready PBR prop',
  },
  {
    slug: 'lagos_buka_jollof_table',
    prompt:
      'Nigerian Mama Put street food wooden counter stocked with three shiny aluminum cooking pots filled with red Jollof rice and stew plus red and blue cooler flasks, game-ready PBR prop',
  },
];

const API_BASE = process.env.ALPHA3D_BASE_URL || 'https://api.alpha3d.io/v1';

async function generateOne(apiKey, item) {
  console.log(`→ Submitting Alpha3D job: ${item.slug}...`);
  const createRes = await fetch(`${API_BASE}/jobs`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      type: 'text_to_3d',
      prompt: item.prompt,
      advance_control: false,
    }),
  });
  if (!createRes.ok) {
    throw new Error(`HTTP ${createRes.status}: ${await createRes.text()}`);
  }
  const job = await createRes.json();
  const jobId = job.id || job.job_id;
  console.log(`  Job created: ${jobId}. Polling...`);

  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const pollRes = await fetch(`${API_BASE}/jobs/${jobId}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    const status = await pollRes.json();
    console.log(`  [${i + 1}] status=${status.status}`);
    if (status.status === 'succeeded' || status.status === 'completed') {
      const dlRes = await fetch(`${API_BASE}/jobs/${jobId}/download?format=glb`, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!dlRes.ok) throw new Error(`Download failed: HTTP ${dlRes.status}`);
      const buf = Buffer.from(await dlRes.arrayBuffer());
      fs.mkdirSync(OUT_DIR, { recursive: true });
      const outPath = path.join(OUT_DIR, `${item.slug}.glb`);
      fs.writeFileSync(outPath, buf);
      console.log(`  ✅ Saved ${outPath} (${(buf.length / 1024).toFixed(1)} KB)`);
      return;
    }
    if (status.status === 'failed') {
      throw new Error(`Alpha3D job failed: ${JSON.stringify(status)}`);
    }
  }
  throw new Error('Timed out waiting for Alpha3D job');
}

async function main() {
  const apiKey = readApiKey();
  if (!apiKey) {
    console.error('❌ Missing ASSET_GEN_API_KEY in .env.local or environment.');
    process.exit(1);
  }
  for (const item of LAGOS_PROMPTS) {
    try {
      await generateOne(apiKey, item);
    } catch (err) {
      console.error(`❌ ${item.slug} failed:`, err.message);
    }
  }
}

main();
