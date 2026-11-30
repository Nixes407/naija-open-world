import {
  fetchPolyHavenJSON,
  setCorsAndCacheHeaders,
  isValidAssetId,
  normalizeAssetRecord,
} from '../_client.js';

/**
 * Vercel Serverless Function: GET /api/polyhaven/info/{id}
 * Proxies `GET https://api.polyhaven.com/info/{asset_id}` with User-Agent & caching.
 */
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const assetId = String(req.query?.id || '').trim();
  if (!isValidAssetId(assetId)) {
    return res.status(400).json({ error: 'Invalid or missing Poly Haven asset_id' });
  }

  try {
    const { data, cached } = await fetchPolyHavenJSON(`/info/${encodeURIComponent(assetId)}`, { ttlMs: 3_600_000 });
    setCorsAndCacheHeaders(res, 3600);
    return res.status(200).json({
      credit: 'Powered by Poly Haven',
      creditUrl: 'https://polyhaven.com',
      cached,
      asset: normalizeAssetRecord(assetId, data),
      raw: data,
    });
  } catch (err) {
    const code = err.statusCode || 502;
    return res.status(code).json({ error: err.message || 'Failed to fetch Poly Haven asset info' });
  }
}
