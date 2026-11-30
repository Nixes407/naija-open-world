/**
 * api/polyhaven/_client.js
 * ---------------------------------------------------------------------------
 * Server-side Poly Haven Public API client for Vercel Functions & Vite dev.
 *
 * - Official API: https://api.polyhaven.com (NO API key required, CC0 assets)
 * - Identifies app via required custom User-Agent: NaijaOpenWorld/1.0
 * - Enforces AbortController timeouts, structured errors, and in-memory + CDN
 *   response caching so upstream rate limits are always respected.
 */

export const POLYHAVEN_API_BASE = 'https://api.polyhaven.com';
export const POLYHAVEN_USER_AGENT = 'NaijaOpenWorld/1.0 (+https://naija-open-world.vercel.app)';
const DEFAULT_TIMEOUT_MS = 12000;

// Lightweight per-instance TTL cache (pairs with Vercel Edge s-maxage headers)
const _cache = new Map();

export function getCached(key) {
  const entry = _cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    _cache.delete(key);
    return null;
  }
  return entry.data;
}

export function setCached(key, data, ttlMs = 300_000) {
  if (_cache.size > 200) {
    const oldest = _cache.keys().next().value;
    if (oldest) _cache.delete(oldest);
  }
  _cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

export function isValidAssetId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{2,96}$/.test(id);
}

/**
 * Fetch JSON from official Poly Haven Public API with User-Agent, timeout & cache.
 */
export async function fetchPolyHavenJSON(path, { ttlMs = 300_000, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const url = `${POLYHAVEN_API_BASE}${path}`;
  const cached = getCached(url);
  if (cached) return { data: cached, cached: true, url };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': POLYHAVEN_USER_AGENT,
        'Accept': 'application/json',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      const err = new Error(`Poly Haven API HTTP ${res.status} for ${path}`);
      err.statusCode = res.status === 404 ? 404 : 502;
      throw err;
    }

    const data = await res.json();
    setCached(url, data, ttlMs);
    return { data, cached: false, url };
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error(`Poly Haven API timed out after ${timeoutMs}ms for ${path}`);
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function setCorsAndCacheHeaders(res, sMaxAge = 3600) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', `public, max-age=300, s-maxage=${sMaxAge}, stale-while-revalidate=86400`);
  res.setHeader('X-Powered-By-Assets', 'Poly Haven (CC0)');
}

/**
 * Nigerian urban scoring profile used by asset discovery endpoints & CLI.
 * Prioritizes concrete, asphalt, roads, weathered/modern walls, corrugated/tile
 * roofing, metal, wood, glass/tiles, tropical vegetation, street props & outdoor skies.
 */
export const LAGOS_SEARCH_PRESETS = {
  lagos_urban: {
    label: 'Lagos Urban General',
    keywords: [
      'concrete', 'asphalt', 'road', 'tarmac', 'pavement', 'plaster', 'stucco', 'brick',
      'corrugated', 'roof', 'zinc', 'metal', 'rust', 'wood', 'plank', 'glass', 'tile',
      'marble', 'paver', 'palm', 'banana', 'tropical', 'plant', 'bush', 'tree', 'grass',
      'street', 'urban', 'alley', 'bench', 'lamp', 'trash', 'bin', 'barrel', 'crate',
      'barrier', 'cone', 'bollard', 'sign', 'wire', 'cable', 'pipe', 'air', 'generator',
      'pallet', 'bucket', 'jerry', 'tire', 'tyre', 'cart', 'stall', 'market', 'shop',
      'sky', 'sun', 'sunset', 'twilight', 'city', 'harbour', 'port', 'coastal', 'night',
    ],
    exclude: ['snow', 'ice', 'winter', 'glacier', 'christmas', 'medieval', 'castle', 'viking', 'moon', 'space', 'alien', 'dungeon', 'skull'],
  },
  lagos_island: {
    label: 'Lagos Island (Balogun / Marina / Old Lagos)',
    keywords: [
      'weathered', 'plaster', 'stucco', 'corrugated', 'rust', 'asphalt', 'damaged', 'road',
      'concrete', 'brick', 'market', 'crate', 'barrel', 'pallet', 'sack', 'cart', 'bucket',
      'trash', 'dumpster', 'alley', 'cable', 'lamp', 'sign', 'shutter', 'zinc', 'urban', 'city',
    ],
    exclude: ['snow', 'ice', 'winter', 'medieval', 'moon', 'christmas'],
  },
  ikeja: {
    label: 'Ikeja (Commercial Hubs, Tech Plazas & Residential)',
    keywords: [
      'concrete', 'asphalt', 'road', 'paver', 'interlock', 'plaster', 'tile', 'roof',
      'metal', 'wood', 'bench', 'lamp', 'barrier', 'power', 'electric', 'air', 'cctv',
      'shop', 'store', 'office', 'chair', 'table', 'plant', 'tree', 'urban', 'midday', 'sunset',
    ],
    exclude: ['snow', 'ice', 'winter', 'medieval', 'moon', 'christmas'],
  },
  victoria_island: {
    label: 'Victoria Island / Lekki / Banana Island (Waterfront & Luxury)',
    keywords: [
      'marble', 'granite', 'travertine', 'stone', 'paver', 'tile', 'wood', 'teak', 'deck',
      'clean', 'concrete', 'plaster', 'glass', 'metal', 'steel', 'palm', 'potted', 'plant',
      'tropical', 'fountain', 'bench', 'bollard', 'lamp', 'coastal', 'harbour', 'sky', 'sunset', 'night',
    ],
    exclude: ['snow', 'ice', 'winter', 'medieval', 'moon', 'ruin', 'rotten'],
  },
};

const TYPE_MAP = { 0: 'hdri', 1: 'texture', 2: 'model' };

export function normalizeAssetRecord(id, raw) {
  return {
    id,
    name: raw.name || id,
    type: TYPE_MAP[raw.type] || 'unknown',
    typeCode: raw.type,
    description: raw.description || '',
    category: raw.category || '',
    categories: Array.isArray(raw.categories) ? raw.categories : [],
    tags: Array.isArray(raw.tags) ? raw.tags.map((t) => String(t).trim()).filter(Boolean) : [],
    attributes: raw.attributes || null,
    thumbnailUrl: raw.thumbnail_url || `https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=256&height=256&format=webp`,
    maxResolution: raw.max_resolution || null,
    dimensionsMm: raw.dimensions || null,
    polycount: typeof raw.polycount === 'number' ? raw.polycount : null,
    hasLods: Boolean(raw.lods),
    downloadCount: raw.download_count || 0,
    authors: raw.authors || {},
    datePublished: raw.date_published || null,
    license: 'CC0',
    source: 'Poly Haven',
    sourceUrl: `https://polyhaven.com/a/${id}`,
  };
}

/**
 * Inspect Poly Haven `/files/{asset_id}` payload for Three.js + Android mobile compatibility.
 * Never picks 8K/16K/24K defaults — prioritizes 1K & 2K JPG/HDR/glTF assets.
 */
export function analyzePolyHavenFiles(assetId, filesJson, infoJson = null) {
  const topKeys = Object.keys(filesJson || {});
  const typeCode = infoJson?.type ?? (filesJson?.hdri ? 0 : (filesJson?.fbx || filesJson?.usd ? 2 : 1));
  const assetType = TYPE_MAP[typeCode] || 'unknown';

  const result = {
    assetId,
    assetType,
    availableFormats: topKeys,
    threeJsCompatible: false,
    mobileRecommended: true,
    conversionRequired: false,
    conversionNotes: [],
    recommendedResolution: '1k',
    downloadPlan: [],
    totalEstimatedBytes: 0,
    totalEstimatedMB: 0,
  };

  if (assetType === 'model') {
    // Check gltf (Poly Haven serves .gltf + .bin + textures/* in `include`, NOT single-file .glb!)
    const gltfRes = filesJson?.gltf ? Object.keys(filesJson.gltf) : [];
    const pickRes = gltfRes.includes('1k') ? '1k' : (gltfRes.includes('2k') ? '2k' : gltfRes[0] || null);
    const gltfEntry = pickRes ? filesJson.gltf[pickRes]?.gltf : null;

    if (gltfEntry?.url) {
      result.threeJsCompatible = true;
      result.recommendedResolution = pickRes;
      result.conversionRequired = true;
      result.conversionNotes.push(
        'Poly Haven distributes models as multi-file .gltf + .bin + external textures (not single-file .glb). ' +
        'Loads natively in Three.js GLTFLoader with preserved relative paths, or pack into a single Meshopt .glb via gltf-transform for 1-request mobile delivery.'
      );

      const polycount = infoJson?.polycount ?? null;
      if (polycount && polycount > 15000) {
        result.conversionNotes.push(
          `High polycount (${polycount.toLocaleString()} tris). Recommend LOD0/LOD1 mesh simplification (<4,000 tris for mid-range Android props) before production instancing.`
        );
        if (polycount > 45000) result.mobileRecommended = false;
      }

      const plan = [
        { role: 'gltf', relativePath: `${assetId}_${pickRes}.gltf`, url: gltfEntry.url, size: gltfEntry.size || 0, md5: gltfEntry.md5 || null },
      ];
      let totalBytes = gltfEntry.size || 0;
      const deps = gltfEntry.include || {};
      for (const [relPath, dep] of Object.entries(deps)) {
        plan.push({
          role: relPath.endsWith('.bin') ? 'buffer' : 'texture',
          relativePath: relPath,
          url: dep.url,
          size: dep.size || 0,
          md5: dep.md5 || null,
        });
        totalBytes += dep.size || 0;
      }
      result.downloadPlan = plan;
      result.totalEstimatedBytes = totalBytes;
      result.totalEstimatedMB = Number((totalBytes / (1024 * 1024)).toFixed(2));
    } else {
      result.threeJsCompatible = false;
      result.mobileRecommended = false;
      result.conversionRequired = true;
      result.conversionNotes.push('No glTF export published; requires Blender/FBX-to-GLB conversion before Three.js runtime use.');
    }
  } else if (assetType === 'texture') {
    // Prefer 1K JPG PBR channels: Diffuse + nor_gl + arm (packed AO/Rough/Metal) or Rough
    const mapSpec = [
      { key: 'Diffuse', role: 'diff', required: true },
      { key: 'nor_gl',  role: 'nor',  required: true },
      { key: 'arm',     role: 'arm',  required: false },
      { key: 'Rough',   role: 'rough', required: false },
    ];
    let totalBytes = 0;
    const plan = [];
    for (const m of mapSpec) {
      const channel = filesJson?.[m.key];
      if (!channel) continue;
      // If ARM is available we still note Rough as optional; pick 1k jpg first, fallback 2k jpg or png
      const resKey = channel['1k'] ? '1k' : (channel['2k'] ? '2k' : null);
      if (!resKey) continue;
      const fmt = channel[resKey].jpg ? 'jpg' : (channel[resKey].png ? 'png' : null);
      if (!fmt) continue;
      const entry = channel[resKey][fmt];
      if (!entry?.url) continue;
      // Avoid downloading both arm and rough unless requested (prefer rough for compatibility with existing AssetManager _diff/_nor/_rough convention!)
      if (m.role === 'arm' && filesJson?.Rough?.[resKey]?.jpg) continue;
      plan.push({
        role: m.role,
        resolution: resKey,
        format: fmt,
        relativePath: `${assetId}_${m.role}.${fmt}`,
        url: entry.url,
        size: entry.size || 0,
        md5: entry.md5 || null,
      });
      totalBytes += entry.size || 0;
    }
    result.threeJsCompatible = plan.some((p) => p.role === 'diff');
    result.recommendedResolution = '1k';
    result.conversionRequired = false;
    result.conversionNotes.push(
      'Direct Three.js PBR compatibility (Diffuse + OpenGL Normal + Roughness/ARM JPG at 1K). Optional: downscale to 512px or transcode to KTX2/ETC1S for Android VRAM savings.'
    );
    result.downloadPlan = plan;
    result.totalEstimatedBytes = totalBytes;
    result.totalEstimatedMB = Number((totalBytes / (1024 * 1024)).toFixed(2));
  } else if (assetType === 'hdri') {
    const h1k = filesJson?.hdri?.['1k']?.hdr;
    const h2k = filesJson?.hdri?.['2k']?.hdr;
    const picked = h1k || h2k;
    const resKey = h1k ? '1k' : '2k';
    const plan = [];
    let totalBytes = 0;
    if (picked?.url) {
      plan.push({
        role: 'hdri',
        resolution: resKey,
        format: 'hdr',
        relativePath: `${assetId}_${resKey}.hdr`,
        url: picked.url,
        size: picked.size || 0,
        md5: picked.md5 || null,
      });
      totalBytes += picked.size || 0;
      result.threeJsCompatible = true;
      result.recommendedResolution = resKey;
      result.conversionNotes.push(
        `Direct Three.js RGBELoader + PMREMGenerator compatibility (${resKey.toUpperCase()} Radiance .hdr). ` +
        'Avoid raw tonemapped JPG (often 20-35 MB); resize to 1024x512 JPG if using as background skybox texture on Android.'
      );
    }
    if (filesJson?.tonemapped?.url) {
      result.tonemappedRawBytes = filesJson.tonemapped.size || 0;
      result.tonemappedUrl = filesJson.tonemapped.url;
    }
    result.downloadPlan = plan;
    result.totalEstimatedBytes = totalBytes;
    result.totalEstimatedMB = Number((totalBytes / (1024 * 1024)).toFixed(2));
  }

  return result;
}
