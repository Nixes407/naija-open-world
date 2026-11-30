/**
 * Shared server-side client for the official Sketchfab Data API v3.
 *
 * Official docs:
 *  - Data API v3:   https://docs.sketchfab.com/data-api/v3/index.html
 *  - Download API:  https://sketchfab.com/developers/download-api
 *  - OAuth 2.0:     https://sketchfab.com/developers/oauth
 *
 * Security & Compliance rules:
 *  - Never expose private API tokens or OAuth client secrets to browser code.
 *  - Public discovery endpoints (/v3/search, /v3/models/{uid}, /v3/licenses, /v3/categories)
 *    operate without authentication.
 *  - Authenticated endpoints (/v3/models/{uid}/download, /v3/me) require a valid user
 *    OAuth2 Bearer token or server-side Sketchfab API token — never bypassed.
 *  - Download endpoint remains gated/disabled until user approval of OAuth2 + licensing workflow.
 */

export const SKETCHFAB_API_BASE = 'https://api.sketchfab.com/v3';
export const SKETCHFAB_USER_AGENT = 'NaijaOpenWorld/1.0 (https://github.com/Nixes407/naija-open-world)';
export const REQUEST_TIMEOUT_MS = 12000;
export const SKETCHFAB_DOWNLOAD_ENABLED = process.env.SKETCHFAB_DOWNLOAD_APPROVED === 'true';

const cacheStore = new Map();
let rateLimitResetAt = 0;

/**
 * Curated Lagos asset search presets (Phase 2).
 * Every preset maps to clean English + Nigerian search queries and category hints.
 * NOTE: Search results are NEVER assumed to be Nigerian solely from keywords;
 * every candidate must be visually inspected before approval.
 */
export const LAGOS_SKETCHFAB_PRESETS = {
  // ── VEHICLES ───────────────────────────────────────────────────────────────
  minibus: {
    id: 'minibus',
    group: 'vehicles',
    label: 'Minibus (Danfo / Hiace)',
    queries: ['toyota hiace', 'danfo bus', 'minibus'],
    category: 'cars-vehicles',
    defaultMaxFaces: 45000,
    notes: 'Inspect visually for yellow Danfo / Hiace commuter minibus proportions suitable for Lagos roads.',
  },
  city_bus: {
    id: 'city_bus',
    group: 'vehicles',
    label: 'City Bus (BRT)',
    queries: ['transit bus', 'city bus', 'lagos bus'],
    category: 'cars-vehicles',
    defaultMaxFaces: 60000,
    notes: 'Target clean single-deck commuter BRT bus silhouettes.',
  },
  three_wheeler: {
    id: 'three_wheeler',
    group: 'vehicles',
    label: 'Three-Wheeler (Keke Napep / Tuk-Tuk)',
    queries: ['auto rickshaw', 'tuk tuk', 'keke napep'],
    category: 'cars-vehicles',
    defaultMaxFaces: 40000,
    notes: 'Target Bajaj-style passenger tricycle (Keke Marwa / Keke Napep).',
  },
  motorcycle: {
    id: 'motorcycle',
    group: 'vehicles',
    label: 'Motorcycle (Okada)',
    queries: ['commuter motorcycle', 'motorcycle low poly', 'motorbike'],
    category: 'cars-vehicles',
    defaultMaxFaces: 30000,
    notes: 'Target upright commuter bikes (Bajaj Boxer / Honda CG125 style), not racing superbikes.',
  },
  sedan: {
    id: 'sedan',
    group: 'vehicles',
    label: 'Sedan (Everyday Lagos Car / Taxi)',
    queries: ['sedan car low poly', 'toyota corolla', 'taxi sedan'],
    category: 'cars-vehicles',
    defaultMaxFaces: 35000,
    notes: 'Target everyday Japanese/Korean commuter sedans common across Lagos.',
  },
  suv: {
    id: 'suv',
    group: 'vehicles',
    label: 'SUV (Victoria Island / Lekki)',
    queries: ['suv car low poly', 'modern suv', 'offroad suv'],
    category: 'cars-vehicles',
    defaultMaxFaces: 40000,
    notes: 'Target modern executive SUVs seen in Victoria Island, Ikoyi, and Lekki.',
  },
  police_vehicle: {
    id: 'police_vehicle',
    group: 'vehicles',
    label: 'Police Vehicle (NPF / RRS Patrol)',
    queries: ['police pickup', 'police suv', 'police car low poly'],
    category: 'cars-vehicles',
    defaultMaxFaces: 40000,
    notes: 'Target Hilux-style patrol pickups or patrol sedans for Nigerian Police / RRS livery.',
  },
  delivery_truck: {
    id: 'delivery_truck',
    group: 'vehicles',
    label: 'Delivery Truck (Market & Industrial)',
    queries: ['delivery truck', 'box truck low poly', 'cargo truck'],
    category: 'cars-vehicles',
    defaultMaxFaces: 45000,
    notes: 'Target medium cargo/box trucks for Apapa, Ikeja, and Balogun deliveries.',
  },

  // ── CHARACTERS ─────────────────────────────────────────────────────────────
  african_male: {
    id: 'african_male',
    group: 'characters',
    label: 'African Male Character',
    queries: ['african man character', 'black man low poly', 'african male'],
    category: 'characters-creatures',
    defaultMaxFaces: 35000,
    notes: 'Inspect visually for natural proportions, modern attire, and rig compatibility.',
  },
  african_female: {
    id: 'african_female',
    group: 'characters',
    label: 'African Female Character',
    queries: ['african woman character', 'black woman low poly', 'african female'],
    category: 'characters-creatures',
    defaultMaxFaces: 35000,
    notes: 'Inspect visually for realistic modern/traditional attire and clean rigging.',
  },
  pedestrian: {
    id: 'pedestrian',
    group: 'characters',
    label: 'Pedestrian (Urban NPC)',
    queries: ['pedestrian low poly', 'casual human rigged', 'city people low poly'],
    category: 'people',
    defaultMaxFaces: 25000,
    notes: 'Low-poly urban pedestrians suitable for crowd instancing on Android.',
  },
  street_vendor: {
    id: 'street_vendor',
    group: 'characters',
    label: 'Street Vendor / Hawker',
    queries: ['street vendor', 'market vendor', 'merchant character'],
    category: 'characters-creatures',
    defaultMaxFaces: 30000,
    notes: 'Inspect visually; avoid medieval fantasy merchants.',
  },
  police_officer: {
    id: 'police_officer',
    group: 'characters',
    label: 'Police Officer',
    queries: ['police officer low poly', 'policeman rigged', 'police character'],
    category: 'characters-creatures',
    defaultMaxFaces: 30000,
    notes: 'Inspect visually for modern dark-uniformed patrol officer silhouette.',
  },
  security_guard: {
    id: 'security_guard',
    group: 'characters',
    label: 'Security Guard (Estate / Bank)',
    queries: ['security guard', 'guard character low poly', 'watchman character'],
    category: 'characters-creatures',
    defaultMaxFaces: 30000,
    notes: 'For Lekki/VI estate gates, banks, and Ikeja plazas.',
  },
  rigged_human: {
    id: 'rigged_human',
    group: 'characters',
    label: 'Rigged Human (Base Mesh)',
    queries: ['rigged human low poly', 'rigged character casual', 'human base mesh rigged'],
    category: 'characters-creatures',
    defaultMaxFaces: 30000,
    notes: 'Check bone compatibility with existing animations.glb humanoid skeleton.',
  },
  animated_character: {
    id: 'animated_character',
    group: 'characters',
    label: 'Animated Character',
    queries: ['animated character walk', 'rigged human animated', 'african dance animation'],
    category: 'characters-creatures',
    animatedOnly: true,
    defaultMaxFaces: 30000,
    notes: 'Must have animationCount > 0 and clean GLB skinning.',
  },

  // ── ARCHITECTURE ───────────────────────────────────────────────────────────
  african_residential: {
    id: 'african_residential',
    group: 'architecture',
    label: 'African Residential Building',
    queries: ['african house', 'tropical concrete house', 'nigerian house'],
    category: 'architecture',
    defaultMaxFaces: 45000,
    notes: 'Inspect visually; filter out mud-hut stereotypes when targeting urban Lagos.',
  },
  apartment_building: {
    id: 'apartment_building',
    group: 'architecture',
    label: 'Apartment Building (Lagos Block)',
    queries: ['apartment building low poly', 'concrete apartment building', 'residential block'],
    category: 'architecture',
    defaultMaxFaces: 50000,
    notes: 'Target 2–5 storey balcony concrete flats typical of Surulere, Yaba, and Ikeja.',
  },
  commercial_building: {
    id: 'commercial_building',
    group: 'architecture',
    label: 'Commercial Building (Plaza)',
    queries: ['commercial building low poly', 'shopping plaza building', 'city building'],
    category: 'architecture',
    defaultMaxFaces: 50000,
    notes: 'Target multi-tenant ground-floor shop + upper-floor office plazas.',
  },
  market_building: {
    id: 'market_building',
    group: 'architecture',
    label: 'Market Building (Balogun / Computer Village)',
    queries: ['market building', 'street market', 'bazaar building'],
    category: 'architecture',
    defaultMaxFaces: 50000,
    notes: 'Inspect for corrugated roofs, dense open-front stalls, and signage fascia.',
  },
  shop_facade: {
    id: 'shop_facade',
    group: 'architecture',
    label: 'Shop Facade / Storefront',
    queries: ['shop facade', 'storefront low poly', 'corner shop'],
    category: 'architecture',
    defaultMaxFaces: 35000,
    notes: 'Roadside kiosks, electronics shops, pharmacies, and supermarkets.',
  },
  modern_office: {
    id: 'modern_office',
    group: 'architecture',
    label: 'Modern Office Building (VI / Eko Atlantic)',
    queries: ['modern office building', 'glass skyscraper low poly', 'corporate tower'],
    category: 'architecture',
    defaultMaxFaces: 55000,
    notes: 'Glass curtain-wall commercial towers for Victoria Island and Ikoyi.',
  },

  // ── STREET PROPS ───────────────────────────────────────────────────────────
  electricity_generator: {
    id: 'electricity_generator',
    group: 'street_props',
    label: 'Electricity Generator ("I Better Pass My Neighbour" / Diesel)',
    queries: ['portable generator', 'diesel generator', 'power generator'],
    category: null,
    defaultMaxFaces: 25000,
    notes: 'Iconic Lagos roadside & compound backup power units.',
  },
  water_tank: {
    id: 'water_tank',
    group: 'street_props',
    label: 'Water Tank (Overhead GP Tank)',
    queries: ['water tank plastic', 'overhead water tank', 'water storage tank'],
    category: null,
    defaultMaxFaces: 20000,
    notes: 'Target black/blue cylindrical overhead plastic tanks on steel towers.',
  },
  electricity_pole: {
    id: 'electricity_pole',
    group: 'street_props',
    label: 'Electricity Pole (NEPA / Transformer Pole)',
    queries: ['utility pole', 'electricity pole', 'power pole transformer'],
    category: null,
    defaultMaxFaces: 20000,
    notes: 'Concrete/wood overhead power poles with street transformers.',
  },
  roadside_kiosk: {
    id: 'roadside_kiosk',
    group: 'street_props',
    label: 'Roadside Kiosk / POS Booth',
    queries: ['kiosk booth', 'newsstand kiosk', 'street kiosk'],
    category: null,
    defaultMaxFaces: 25000,
    notes: 'Ideal for Lagos POS agents, recharge card kiosks, and newspaper stands.',
  },
  market_stall: {
    id: 'market_stall',
    group: 'street_props',
    label: 'Market Stall / Tent',
    queries: ['market stall', 'street stall canopy', 'fruit stall'],
    category: null,
    defaultMaxFaces: 25000,
    notes: 'Open-air canopy stalls for Balogun, Oshodi, and Mile 12 vibes.',
  },
  street_furniture: {
    id: 'street_furniture',
    group: 'street_props',
    label: 'Street Furniture (Bus Stop / Bench / Bollard)',
    queries: ['bus stop shelter', 'street props pack', 'city street furniture'],
    category: null,
    defaultMaxFaces: 25000,
    notes: 'BRT bus shelters, bollards, concrete barriers, street bins.',
  },
  traffic_signs: {
    id: 'traffic_signs',
    group: 'street_props',
    label: 'Traffic Signs & Signals',
    queries: ['traffic light low poly', 'road signs pack', 'traffic sign'],
    category: null,
    defaultMaxFaces: 20000,
    notes: 'Traffic lights, zebra-crossing signs, and directional highway gantries.',
  },
};

export const SKETCHFAB_PRESET_GROUPS = [
  { id: 'vehicles', label: 'Vehicles (8)' },
  { id: 'characters', label: 'Characters (8)' },
  { id: 'architecture', label: 'Architecture (6)' },
  { id: 'street_props', label: 'Street Props (7)' },
];

/**
 * Official Sketchfab License Classification Policy (Phase 4 — Mandatory).
 * Never assumes commercial usability unless verified against official slug/uid.
 */
const LICENSE_POLICY_BY_SLUG = {
  cc0: {
    tier: 'cc0',
    commercialAllowed: true,
    commercialSafeForPipeline: true,
    attributionRequired: false,
    shareAlikeRequired: false,
    noDerivsRestriction: false,
    summary: 'Public Domain (CC0). Commercial use & mobile optimization allowed; attribution preserved for audit.',
  },
  by: {
    tier: 'cc-by',
    commercialAllowed: true,
    commercialSafeForPipeline: true,
    attributionRequired: true,
    shareAlikeRequired: false,
    noDerivsRestriction: false,
    summary: 'CC Attribution (CC BY 4.0). Commercial use & mobile optimization allowed with mandatory creator credit.',
  },
  'free-st': {
    tier: 'free-standard',
    commercialAllowed: true,
    commercialSafeForPipeline: true,
    attributionRequired: true,
    shareAlikeRequired: false,
    noDerivsRestriction: false,
    summary: 'Sketchfab Free Standard. Commercial use & derivatives allowed under Sketchfab Standard terms; credit preserved.',
  },
  'by-sa': {
    tier: 'share-alike',
    commercialAllowed: true,
    commercialSafeForPipeline: false,
    attributionRequired: true,
    shareAlikeRequired: true,
    noDerivsRestriction: false,
    summary: 'CC BY-SA (ShareAlike). Commercial allowed, BUT modified versions must be released under CC BY-SA — excluded by default unless legal review approves.',
  },
  'by-nd': {
    tier: 'no-derivs',
    commercialAllowed: true,
    commercialSafeForPipeline: false,
    attributionRequired: true,
    shareAlikeRequired: false,
    noDerivsRestriction: true,
    summary: 'CC BY-ND (NoDerivs). Commercial allowed ONLY unmodified; decimation/retexturing prohibited — excluded from mobile pipeline.',
  },
  'by-nc': {
    tier: 'non-commercial',
    commercialAllowed: false,
    commercialSafeForPipeline: false,
    attributionRequired: true,
    shareAlikeRequired: false,
    noDerivsRestriction: false,
    summary: 'EXCLUDED: CC BY-NC prohibits commercial use.',
  },
  'by-nc-sa': {
    tier: 'non-commercial',
    commercialAllowed: false,
    commercialSafeForPipeline: false,
    attributionRequired: true,
    shareAlikeRequired: true,
    noDerivsRestriction: false,
    summary: 'EXCLUDED: CC BY-NC-SA prohibits commercial use.',
  },
  'by-nc-nd': {
    tier: 'non-commercial',
    commercialAllowed: false,
    commercialSafeForPipeline: false,
    attributionRequired: true,
    shareAlikeRequired: false,
    noDerivsRestriction: true,
    summary: 'EXCLUDED: CC BY-NC-ND prohibits commercial use & derivatives.',
  },
  ed: {
    tier: 'editorial',
    commercialAllowed: false,
    commercialSafeForPipeline: false,
    attributionRequired: true,
    shareAlikeRequired: false,
    noDerivsRestriction: false,
    summary: 'EXCLUDED: Editorial license is restricted to news/public-interest commentary, not commercial games.',
  },
  st: {
    tier: 'paid-standard',
    commercialAllowed: false,
    commercialSafeForPipeline: false,
    attributionRequired: true,
    shareAlikeRequired: false,
    noDerivsRestriction: false,
    summary: 'EXCLUDED: Paid Sketchfab Store Standard license (requires purchase; not a free commercial asset).',
  },
};

function getCache(key) {
  const hit = cacheStore.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    cacheStore.delete(key);
    return null;
  }
  return hit.data;
}

function setCache(key, data, ttlMs) {
  if (cacheStore.size > 250) {
    const firstKey = cacheStore.keys().next().value;
    cacheStore.delete(firstKey);
  }
  cacheStore.set(key, { data, expiresAt: Date.now() + ttlMs });
}

/**
 * Core server-side fetch to Sketchfab Data API v3 with timeout, caching, and 429 rate-limit handling.
 */
export async function fetchSketchfabJSON(path, { ttlMs = 300000, useServerAuth = false } = {}) {
  const url = path.startsWith('http') ? path : `${SKETCHFAB_API_BASE}${path}`;
  const cacheKey = `${useServerAuth ? 'auth:' : 'pub:'}${url}`;

  if (ttlMs > 0) {
    const cached = getCache(cacheKey);
    if (cached) return { data: cached, cached: true, rateLimit: null };
  }

  if (rateLimitResetAt > Date.now()) {
    const waitSec = Math.ceil((rateLimitResetAt - Date.now()) / 1000);
    const err = new Error(`Sketchfab API rate limit active. Retry after ${waitSec}s.`);
    err.status = 429;
    err.retryAfter = waitSec;
    throw err;
  }

  const headers = {
    'User-Agent': SKETCHFAB_USER_AGENT,
    Accept: 'application/json',
  };

  // Optional server-side OAuth2 Bearer token ONLY (personal API tokens are NOT used per Phase 1C policy)
  if (useServerAuth && process.env.SKETCHFAB_OAUTH_ACCESS_TOKEN) {
    headers.Authorization = `Bearer ${process.env.SKETCHFAB_OAUTH_ACCESS_TOKEN}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(url, { headers, signal: controller.signal });

    const retryAfterHeader = res.headers.get('retry-after');
    if (res.status === 429) {
      const waitSec = Number(retryAfterHeader) || 60;
      rateLimitResetAt = Date.now() + waitSec * 1000;
      const err = new Error(`Sketchfab API rate limit reached (HTTP 429). Retry in ${waitSec}s.`);
      err.status = 429;
      err.retryAfter = waitSec;
      throw err;
    }

    if (!res.ok) {
      let detail = res.statusText;
      try {
        const body = await res.json();
        detail = body?.detail || JSON.stringify(body);
      } catch { /* ignore */ }
      const err = new Error(`Sketchfab API HTTP ${res.status}: ${detail}`);
      err.status = res.status;
      throw err;
    }

    const data = await res.json();
    if (ttlMs > 0) setCache(cacheKey, data, ttlMs);
    return {
      data,
      cached: false,
      rateLimit: {
        retryAfter: retryAfterHeader || null,
        cacheControl: res.headers.get('cache-control') || null,
      },
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error(`Sketchfab API request timed out after ${REQUEST_TIMEOUT_MS}ms (${path})`);
      timeoutErr.status = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch and cache Sketchfab's official license catalog (/v3/licenses) mapped by both UID and slug.
 */
export async function getSketchfabLicenseCatalog() {
  const { data } = await fetchSketchfabJSON('/licenses', { ttlMs: 3600000 });
  const byUid = new Map();
  const bySlug = new Map();
  const byLabel = new Map();
  for (const lic of data?.results || []) {
    const uid = lic.uri?.split('/').filter(Boolean).pop();
    const enriched = { ...lic, uid };
    if (uid) byUid.set(uid, enriched);
    if (lic.slug) bySlug.set(lic.slug, enriched);
    if (lic.label) byLabel.set(lic.label.toLowerCase(), enriched);
  }
  return { list: data?.results || [], byUid, bySlug, byLabel };
}

export async function getSketchfabCategories() {
  const { data } = await fetchSketchfabJSON('/categories', { ttlMs: 3600000 });
  return (data?.results || []).map((c) => ({ slug: c.slug, name: c.name }));
}

/**
 * Normalize Sketchfab archives field (handles both standard object form and flavours array form).
 */
function parseArchiveEntry(entry) {
  if (!entry) return null;
  if (Array.isArray(entry)) {
    const first = entry.find((x) => x && typeof x.size === 'number') || entry[0];
    return first ? parseArchiveEntry(first) : null;
  }
  return {
    available: true,
    type: entry.type || null,
    sizeBytes: typeof entry.size === 'number' ? entry.size : null,
    sizeMB: typeof entry.size === 'number' ? Number((entry.size / (1024 * 1024)).toFixed(2)) : null,
    faceCount: entry.faceCount ?? null,
    vertexCount: entry.vertexCount ?? null,
    textureCount: entry.textureCount ?? null,
    textureMaxResolution: entry.textureMaxResolution ?? null,
  };
}

/**
 * Mandatory licence validation & attribution builder (Phase 4).
 */
export function validateSketchfabLicense(rawModel, licenseCatalog, { verifiedFromDetail = false } = {}) {
  const rawLic = rawModel?.license || null;
  let catalogEntry = null;

  if (rawLic?.slug && licenseCatalog?.bySlug?.has(rawLic.slug)) {
    catalogEntry = licenseCatalog.bySlug.get(rawLic.slug);
  } else if (rawLic?.uid && licenseCatalog?.byUid?.has(rawLic.uid)) {
    catalogEntry = licenseCatalog.byUid.get(rawLic.uid);
  } else if (rawLic?.uri) {
    const uid = rawLic.uri.split('/').filter(Boolean).pop();
    if (uid && licenseCatalog?.byUid?.has(uid)) catalogEntry = licenseCatalog.byUid.get(uid);
  } else if (rawLic?.label && licenseCatalog?.byLabel?.has(rawLic.label.toLowerCase())) {
    catalogEntry = licenseCatalog.byLabel.get(rawLic.label.toLowerCase());
  }

  const slug = rawLic?.slug || catalogEntry?.slug || null;
  const label = rawLic?.label || catalogEntry?.label || 'Unverified / No License';
  const fullName = rawLic?.fullName || catalogEntry?.fullName || label;
  const requirements = rawLic?.requirements || catalogEntry?.requirements || 'License could not be verified. Do not use commercially.';
  const url = rawLic?.url || catalogEntry?.url || null;

  const basePolicy = slug ? LICENSE_POLICY_BY_SLUG[slug] : null;
  const isProtected = rawModel?.isProtected === true;
  const isPaid = rawModel?.price != null && Number(rawModel.price) > 0;
  const isDownloadable = rawModel?.isDownloadable === true;

  // Never treat a model as commercially usable until license is actually identified and free/downloadable
  const verified = Boolean(slug && basePolicy);
  const commercialAllowed = Boolean(verified && basePolicy.commercialAllowed && !isPaid && !isProtected && isDownloadable);
  const commercialSafeForPipeline = Boolean(verified && basePolicy.commercialSafeForPipeline && !isPaid && !isProtected && isDownloadable);

  const creatorName = rawModel?.user?.displayName || rawModel?.user?.username || 'Unknown Creator';
  const creatorUsername = rawModel?.user?.username || null;
  const modelUrl = rawModel?.viewerUrl || `https://sketchfab.com/3d-models/${rawModel?.uid}`;

  const attributionText = slug === 'cc0'
    ? `"${rawModel?.name}" (${modelUrl}) by ${creatorName} — CC0 Public Domain (attribution recorded for auditing).`
    : `"${rawModel?.name}" (${modelUrl}) by ${creatorName} is licensed under ${fullName} (${url || label}).`;

  return {
    verified,
    verifiedFromDetail,
    slug,
    label,
    fullName,
    url,
    requirements,
    tier: basePolicy?.tier || 'unverified',
    commercialAllowed,
    commercialSafeForPipeline,
    attributionRequired: basePolicy ? basePolicy.attributionRequired : true,
    shareAlikeRequired: basePolicy?.shareAlikeRequired || false,
    noDerivsRestriction: basePolicy?.noDerivsRestriction || false,
    isPaid,
    isProtected,
    policySummary: !isDownloadable
      ? 'Not downloadable via Sketchfab Download API.'
      : isPaid
        ? 'Paid Store model (requires separate purchase).'
        : (basePolicy?.summary || 'Unverified license — excluded until verified via model detail.'),
    attributionText,
  };
}

/**
 * Assess Android mobile browser compatibility (Phase 3).
 */
export function assessSketchfabMobileCompatibility({ isDownloadable = false, faceCount, vertexCount, archives, textureCount, materialCount, pbrType, animationCount }) {
  const glb = archives?.glb || null;
  const gltf = archives?.gltf || null;
  const bestArchive = glb || gltf;
  const sizeMB = bestArchive?.sizeMB ?? null;
  const texMaxRes = bestArchive?.textureMaxResolution ?? null;
  const faces = typeof faceCount === 'number' ? faceCount : (bestArchive?.faceCount ?? null);

  const notes = [];
  let score = 100;

  if (!glb && !gltf) {
    if (isDownloadable) {
      notes.push('Downloadable via Sketchfab Download API (glTF/GLB archive size confirmed upon authorized download request).');
      score -= 8;
    } else {
      notes.push('Model is not downloadable via Sketchfab Download API.');
      score -= 60;
    }
  } else if (glb) {
    notes.push(`GLB available${sizeMB != null ? ` (${sizeMB} MB)` : ''}.`);
  } else {
    notes.push(`glTF ZIP available${sizeMB != null ? ` (${sizeMB} MB)` : ''}; pack to GLB for mobile.`);
    score -= 10;
  }

  if (faces == null) {
    notes.push('Polygon count unavailable — inspect model detail before approval.');
    score -= 20;
  } else if (faces <= 15000) {
    notes.push(`Low-poly (${faces.toLocaleString()} faces) — ideal for Android WebGL2.`);
  } else if (faces <= 40000) {
    notes.push(`Medium-poly (${faces.toLocaleString()} faces) — viable for hero vehicle/building; optional Meshopt/LOD pass.`);
    score -= 18;
  } else if (faces <= 100000) {
    notes.push(`High-poly (${faces.toLocaleString()} faces) — requires decimation to <=20k faces before Android use.`);
    score -= 42;
  } else {
    notes.push(`Very heavy (${faces.toLocaleString()} faces) — unsuitable raw for mobile; heavy retopology/decimation required.`);
    score -= 70;
  }

  if (sizeMB != null) {
    if (sizeMB > 25) {
      notes.push(`Archive size ${sizeMB} MB exceeds Android mobile budget — recompress textures to 512px–1K.`);
      score -= 30;
    } else if (sizeMB > 8) {
      notes.push(`Archive size ${sizeMB} MB — compress textures & apply Meshopt before shipping.`);
      score -= 14;
    }
  }

  if (texMaxRes != null && texMaxRes >= 4096) {
    notes.push(`Textures up to ${texMaxRes}px — downscale to 1024px/512px for Android GPU VRAM.`);
    score -= 15;
  }

  if (materialCount != null && materialCount > 12) {
    notes.push(`${materialCount} materials — merge/atlas to curb mobile draw calls.`);
    score -= 10;
  }

  if (pbrType) notes.push(`PBR workflow: ${pbrType}.`);
  if (animationCount > 0) notes.push(`${animationCount} embedded animation clip(s).`);

  score = Math.max(0, Math.min(100, score));
  const tier = (!glb && !gltf && !isDownloadable)
    ? 'incompatible'
    : score >= 70
      ? 'mobile-ready'
      : score >= 40
        ? 'needs-optimization'
        : 'heavy-retopo-required';

  return {
    score,
    tier,
    mobileFriendly: tier === 'mobile-ready',
    glbAvailable: Boolean(glb),
    gltfAvailable: Boolean(gltf),
    recommendedFormat: glb ? 'glb' : (gltf ? 'gltf' : (isDownloadable ? 'gltf/glb' : null)),
    estimatedSizeMB: sizeMB,
    textureMaxResolution: texMaxRes,
    notes,
  };
}

/**
 * Pick best medium-resolution thumbnail for fast card rendering without downloading giant images.
 */
function pickThumbnail(thumbnails) {
  const imgs = thumbnails?.images || [];
  if (!imgs.length) return null;
  const sorted = [...imgs].sort((a, b) => (a.width || 0) - (b.width || 0));
  const preferred = sorted.find((i) => i.width >= 400 && i.width <= 900) || sorted[sorted.length - 1];
  return preferred?.url || null;
}

/**
 * Normalize a Sketchfab model record (from /v3/search or /v3/models/{uid}) into a unified,
 * licence-verified, mobile-assessed object while keeping Sketchfab provenance intact.
 */
export function normalizeSketchfabModel(raw, licenseCatalog, { verifiedFromDetail = false } = {}) {
  const archives = {
    glb: parseArchiveEntry(raw?.archives?.glb),
    gltf: parseArchiveEntry(raw?.archives?.gltf),
    usdz: parseArchiveEntry(raw?.archives?.usdz),
    source: parseArchiveEntry(raw?.archives?.source),
  };

  const textureCount = raw?.textureCount ?? archives.glb?.textureCount ?? archives.gltf?.textureCount ?? null;
  const materialCount = raw?.materialCount ?? null;
  const faceCount = typeof raw?.faceCount === 'number' ? raw.faceCount : (archives.glb?.faceCount ?? archives.gltf?.faceCount ?? null);
  const vertexCount = typeof raw?.vertexCount === 'number' ? raw.vertexCount : (archives.glb?.vertexCount ?? archives.gltf?.vertexCount ?? null);
  const animationCount = typeof raw?.animationCount === 'number' ? raw.animationCount : 0;

  const license = validateSketchfabLicense(raw, licenseCatalog, { verifiedFromDetail });
  const mobile = assessSketchfabMobileCompatibility({
    isDownloadable: raw.isDownloadable === true,
    faceCount,
    vertexCount,
    archives,
    textureCount,
    materialCount,
    pbrType: raw?.pbrType || null,
    animationCount,
  });

  return {
    source: 'sketchfab',
    uid: raw.uid,
    id: raw.uid,
    name: raw.name || raw.uid,
    description: (raw.description || '').slice(0, 600),
    viewerUrl: raw.viewerUrl || `https://sketchfab.com/3d-models/${raw.uid}`,
    embedUrl: raw.embedUrl || `https://sketchfab.com/models/${raw.uid}/embed`,
    thumbnailUrl: pickThumbnail(raw.thumbnails),
    thumbnails: (raw.thumbnails?.images || []).map((t) => ({ url: t.url, width: t.width, height: t.height })),
    creator: {
      username: raw.user?.username || null,
      displayName: raw.user?.displayName || raw.user?.username || 'Unknown',
      profileUrl: raw.user?.profileUrl || (raw.user?.username ? `https://sketchfab.com/${raw.user.username}` : null),
      avatarUrl: raw.user?.avatar?.images?.[0]?.url || null,
    },
    isDownloadable: raw.isDownloadable === true,
    isProtected: raw.isProtected === true,
    price: raw.price ?? null,
    faceCount,
    vertexCount,
    animationCount,
    isAnimated: animationCount > 0,
    pbrType: raw.pbrType || null,
    hasPbr: Boolean(raw.pbrType),
    textureCount,
    hasTextures: textureCount != null ? textureCount > 0 : null,
    materialCount,
    categories: (raw.categories || []).map((c) => ({ slug: c.slug, name: c.name })),
    tags: (raw.tags || []).map((t) => t.name || t.slug).filter(Boolean).slice(0, 16),
    likeCount: raw.likeCount || 0,
    viewCount: raw.viewCount || 0,
    downloadCount: raw.downloadCount ?? null,
    publishedAt: raw.publishedAt || null,
    archives,
    license,
    mobile,
    downloadApiStatus: {
      enabled: SKETCHFAB_DOWNLOAD_ENABLED,
      requiresAuth: true,
      note: SKETCHFAB_DOWNLOAD_ENABLED
        ? 'Authorized download enabled.'
        : 'Download disabled pending OAuth2 authentication & shortlist approval.',
    },
  };
}

export function sendJSON(res, statusCode, payload, cacheControl = 'public, s-maxage=120, stale-while-revalidate=300') {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cacheControl);
  res.setHeader('X-Asset-Source', 'Sketchfab Data API v3');
  res.end(JSON.stringify(payload));
}
