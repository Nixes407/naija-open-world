import {
  fetchSketchfabJSON,
  getSketchfabLicenseCatalog,
  getSketchfabCategories,
  LAGOS_SKETCHFAB_PRESETS,
  SKETCHFAB_PRESET_GROUPS,
  normalizeSketchfabModel,
  sendJSON,
} from './_client.js';

/**
 * Vercel Serverless Function: GET /api/sketchfab/search
 *
 * Public Sketchfab Data API v3 model discovery with mandatory licence validation,
 * Lagos presets, quality filtering, cursor pagination, caching, and rate-limit safety.
 *
 * Query params:
 *  - q              : Free-text search query
 *  - preset         : Lagos preset id (e.g. minibus, three_wheeler, electricity_generator...)
 *  - category       : Sketchfab category slug (cars-vehicles, architecture, people...)
 *  - downloadable   : 'true' (default) | 'false'
 *  - commercialOnly : 'true' (default) | 'false' (excludes NC, Editorial, Paid, NoDerivs, Unverified)
 *  - includeShareAlike : 'true' | 'false' (default 'false')
 *  - license        : Optional single Sketchfab license slug (cc0 | by | by-sa | free-st...)
 *  - glbOnly        : 'true' | 'false' (default 'true' when downloadable=true)
 *  - animated       : 'true' | 'false'
 *  - pbrOnly        : 'true' | 'false'
 *  - hasTextures    : 'true' | 'false'
 *  - maxFaces       : Optional integer ceiling (e.g. 15000, 40000, 100000)
 *  - sortBy         : relevance (default) | -likeCount | -viewCount | -publishedAt
 *  - cursor         : Sketchfab cursor string for next/prev page
 *  - count          : Page size (1..24, default 24)
 *  - includeMeta    : '1' to return presets + official categories + licenses
 */
export default async function handler(req, res) {
  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJSON(res, 405, { error: 'Method Not Allowed' }, 'no-store');
  }

  try {
    const qObj = req.query || {};
    const presetKey = qObj.preset ? String(qObj.preset).trim().toLowerCase() : null;
    const preset = presetKey && LAGOS_SKETCHFAB_PRESETS[presetKey] ? LAGOS_SKETCHFAB_PRESETS[presetKey] : null;

    const rawQ = qObj.q ? String(qObj.q).trim() : '';
    const effectiveQ = rawQ || (preset ? preset.queries[0] : '');

    const downloadable = qObj.downloadable === undefined ? true : String(qObj.downloadable) !== 'false';
    const commercialOnly = qObj.commercialOnly === undefined ? true : String(qObj.commercialOnly) !== 'false';
    const includeShareAlike = String(qObj.includeShareAlike || 'false') === 'true';
    const glbOnly = qObj.glbOnly === undefined ? false : String(qObj.glbOnly) === 'true';
    const animated = String(qObj.animated || 'false') === 'true' || Boolean(preset?.animatedOnly);
    const pbrOnly = String(qObj.pbrOnly || 'false') === 'true';
    const hasTextures = String(qObj.hasTextures || 'false') === 'true';
    const licenseFilter = qObj.license ? String(qObj.license).trim().toLowerCase() : null;
    const category = qObj.category ? String(qObj.category).trim().toLowerCase() : (preset?.category || null);
    const maxFaces = qObj.maxFaces !== undefined && qObj.maxFaces !== ''
      ? Math.max(0, Number(qObj.maxFaces) || 0)
      : null;
    const sortBy = qObj.sortBy ? String(qObj.sortBy).trim() : 'relevance';
    const cursor = qObj.cursor ? String(qObj.cursor).trim() : null;
    const count = Math.min(24, Math.max(1, Number(qObj.count) || 24));
    const includeMeta = String(qObj.includeMeta || '') === '1';

    // Build Sketchfab Data API v3 query helper so presets automatically fall back to secondary queries if primary yields 0 hits
    const buildParams = (queryText) => {
      const p = new URLSearchParams();
      p.set('type', 'models');
      p.set('count', String(count));
      if (queryText) p.set('q', queryText);
      if (downloadable) p.set('downloadable', 'true');
      if (category) p.set('categories', category);
      if (animated) p.set('animated', 'true');
      if (pbrOnly) p.set('pbr_type', 'true');
      if (maxFaces && maxFaces > 0) p.set('max_face_count', String(maxFaces));
      if (licenseFilter) p.set('license', licenseFilter);
      if (cursor) p.set('cursor', cursor);
      const validSorts = new Set(['relevance', '-likeCount', '-viewCount', '-publishedAt', 'likeCount', 'viewCount', 'publishedAt']);
      if (validSorts.has(sortBy) && sortBy !== 'relevance') p.set('sort_by', sortBy);
      return p;
    };

    const [licenseCatalog, categories] = await Promise.all([
      getSketchfabLicenseCatalog(),
      includeMeta ? getSketchfabCategories() : Promise.resolve(null),
    ]);

    const queryQueue = (!rawQ && preset && !cursor) ? preset.queries : [effectiveQ];
    let usedQuery = queryQueue[0] || '';
    let searchRes = await fetchSketchfabJSON(`/search?${buildParams(usedQuery).toString()}`, { ttlMs: 300000 });
    if ((searchRes.data?.results?.length || 0) === 0 && queryQueue.length > 1) {
      for (let qi = 1; qi < queryQueue.length; qi++) {
        usedQuery = queryQueue[qi];
        searchRes = await fetchSketchfabJSON(`/search?${buildParams(usedQuery).toString()}`, { ttlMs: 300000 });
        if ((searchRes.data?.results?.length || 0) > 0) break;
      }
    }

    const rawResults = searchRes.data?.results || [];
    const normalized = rawResults.map((m) => normalizeSketchfabModel(m, licenseCatalog, { verifiedFromDetail: false }));

    // Apply strict post-filtering (commercial licence compliance, GLB/glTF, textures, mobile scoring)
    const excludedCounts = {
      nonCommercialOrUnverified: 0,
      noGltfOrGlb: 0,
      noTextures: 0,
      exceedsMaxFaces: 0,
    };

    const filtered = [];
    for (const item of normalized) {
      if (commercialOnly) {
        const allowed = includeShareAlike
          ? (item.license.commercialAllowed && !item.license.noDerivsRestriction)
          : item.license.commercialSafeForPipeline;
        if (!allowed) {
          excludedCounts.nonCommercialOrUnverified++;
          continue;
        }
      }
      if (glbOnly && !item.mobile.glbAvailable && !item.mobile.gltfAvailable) {
        excludedCounts.noGltfOrGlb++;
        continue;
      }
      if (hasTextures && item.hasTextures === false) {
        excludedCounts.noTextures++;
        continue;
      }
      if (maxFaces && maxFaces > 0 && item.faceCount != null && item.faceCount > maxFaces) {
        excludedCounts.exceedsMaxFaces++;
        continue;
      }
      filtered.push(item);
    }

    // Prioritize Android mobile readiness & licence safety rather than raw popularity alone
    if (sortBy === 'relevance') {
      filtered.sort((a, b) => {
        const aBoost = (a.mobile.score * 0.65) + (a.license.tier === 'cc0' ? 14 : a.license.tier === 'cc-by' ? 10 : 6);
        const bBoost = (b.mobile.score * 0.65) + (b.license.tier === 'cc0' ? 14 : b.license.tier === 'cc-by' ? 10 : 6);
        return bBoost - aBoost;
      });
    }

    return sendJSON(res, 200, {
      source: 'sketchfab',
      attribution: '3D Models discovered via Sketchfab Data API v3 (per-model creator attribution required)',
      attributionUrl: 'https://sketchfab.com',
      cached: searchRes.cached,
      query: {
        q: usedQuery,
        preset: preset ? preset.id : null,
        presetLabel: preset ? preset.label : null,
        presetNotes: preset ? preset.notes : null,
        category,
        downloadable,
        commercialOnly,
        includeShareAlike,
        license: licenseFilter,
        glbOnly,
        animated,
        pbrOnly,
        hasTextures,
        maxFaces,
        sortBy,
        count,
      },
      pagination: {
        cursors: searchRes.data?.cursors || { next: null, previous: null },
        hasNext: Boolean(searchRes.data?.cursors?.next),
        hasPrevious: Boolean(searchRes.data?.cursors?.previous),
      },
      upstreamCount: rawResults.length,
      filteredCount: filtered.length,
      excludedCounts,
      items: filtered,
      meta: includeMeta
        ? {
            presetGroups: SKETCHFAB_PRESET_GROUPS,
            presets: Object.values(LAGOS_SKETCHFAB_PRESETS),
            categories,
            licenses: licenseCatalog.list,
          }
        : null,
    });
  } catch (err) {
    const status = err?.status || 502;
    if (err?.retryAfter) res.setHeader('Retry-After', String(err.retryAfter));
    return sendJSON(res, status, {
      error: 'Sketchfab search failed',
      message: err?.message || 'Unknown upstream error',
      retryAfter: err?.retryAfter || null,
    }, 'no-store');
  }
}
