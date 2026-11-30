import {
  fetchPolyHavenJSON,
  setCorsAndCacheHeaders,
  LAGOS_SEARCH_PRESETS,
  normalizeAssetRecord,
} from './_client.js';

/**
 * Vercel Serverless Function: GET /api/polyhaven/assets
 * ---------------------------------------------------------------------------
 * Queries official Poly Haven Public API (`GET https://api.polyhaven.com/assets`)
 * with User-Agent `NaijaOpenWorld/1.0`, server-side caching, and Lagos urban
 * discovery filtering & ranking.
 *
 * Query params:
 *   t         = hdris | textures | models | all (default: all)
 *   c         = Poly Haven category filter (optional)
 *   q         = free-text search across name, tags, category, description
 *   preset    = lagos_urban | lagos_island | ikeja | victoria_island (optional)
 *   maxPoly   = integer polygon cap for mobile-friendly models (optional)
 *   limit     = page size (default 36, max 100)
 *   offset    = pagination offset (default 0)
 *   includeCategories = 1 (also returns live Poly Haven category counts)
 */
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const qObj = req.query || {};
    const typeParam = String(qObj.t || qObj.type || 'all').toLowerCase();
    const catParam = qObj.c ? String(qObj.c).trim() : '';
    const queryStr = String(qObj.q || '').trim().toLowerCase();
    const presetKey = String(qObj.preset || '').trim().toLowerCase();
    const maxPoly = qObj.maxPoly ? Math.max(0, Number(qObj.maxPoly)) : null;
    const limit = Math.min(100, Math.max(1, Number(qObj.limit) || 36));
    const offset = Math.max(0, Number(qObj.offset) || 0);
    const includeCategories = String(qObj.includeCategories || '') === '1';

    const params = new URLSearchParams();
    if (['hdris', 'textures', 'models'].includes(typeParam)) params.set('t', typeParam);
    if (catParam) params.set('c', catParam);
    const qs = params.toString();
    const upstreamPath = `/assets${qs ? `?${qs}` : ''}`;

    const { data: rawAssets, cached } = await fetchPolyHavenJSON(upstreamPath, { ttlMs: 600_000 });

    let categories = null;
    if (includeCategories) {
      const catTarget = ['hdris', 'textures', 'models'].includes(typeParam) ? typeParam : 'textures';
      const { data: cData } = await fetchPolyHavenJSON(`/categories/${catTarget}`, { ttlMs: 3_600_000 });
      categories = cData;
    }

    const preset = LAGOS_SEARCH_PRESETS[presetKey] || null;
    const searchTerms = queryStr ? queryStr.split(/\s+/).filter(Boolean) : [];

    const scored = [];
    for (const [id, raw] of Object.entries(rawAssets || {})) {
      const rec = normalizeAssetRecord(id, raw);

      if (maxPoly && rec.type === 'model' && rec.polycount && rec.polycount > maxPoly) {
        continue;
      }

      const haystack = `${rec.id} ${rec.name} ${rec.category} ${rec.categories.join(' ')} ${rec.tags.join(' ')} ${rec.description}`.toLowerCase();

      // Free-text query filter (all terms must match)
      if (searchTerms.length > 0) {
        const allMatch = searchTerms.every((term) => haystack.includes(term));
        if (!allMatch) continue;
      }

      let score = Math.log10((rec.downloadCount || 1) + 10);
      if (preset) {
        if (preset.exclude.some((ex) => haystack.includes(ex))) continue;
        let hits = 0;
        for (const kw of preset.keywords) {
          if (haystack.includes(kw)) hits += 1;
        }
        if (hits === 0) continue;
        score += hits * 4.5;
        if (rec.type === 'model' && rec.polycount && rec.polycount <= 12000) score += 2.5;
        if (rec.hasLods) score += 1.2;
      }

      scored.push({ rec, score });
    }

    scored.sort((a, b) => b.score - a.score);
    const total = scored.length;
    const items = scored.slice(offset, offset + limit).map((s) => ({
      ...s.rec,
      relevanceScore: Number(s.score.toFixed(2)),
    }));

    setCorsAndCacheHeaders(res, 1800);
    return res.status(200).json({
      credit: 'Powered by Poly Haven',
      creditUrl: 'https://polyhaven.com',
      license: 'CC0',
      cached,
      query: { type: typeParam, category: catParam || null, q: queryStr || null, preset: presetKey || null, maxPoly },
      total,
      limit,
      offset,
      categories,
      items,
    });
  } catch (err) {
    const code = err.statusCode || 502;
    return res.status(code).json({
      error: err.message || 'Failed to query Poly Haven API',
      credit: 'Powered by Poly Haven',
    });
  }
}
