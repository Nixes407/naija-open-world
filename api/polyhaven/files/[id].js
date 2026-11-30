import {
  fetchPolyHavenJSON,
  setCorsAndCacheHeaders,
  isValidAssetId,
  analyzePolyHavenFiles,
} from '../_client.js';

/**
 * Vercel Serverless Function: GET /api/polyhaven/files/{id}
 * Proxies `GET https://api.polyhaven.com/files/{asset_id}` and appends mobile-safe
 * Three.js validation metadata (`naijaAnalysis`: 1K/2K plan, dependencies, conversion notes).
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
    const [{ data: filesData, cached }, infoRes] = await Promise.all([
      fetchPolyHavenJSON(`/files/${encodeURIComponent(assetId)}`, { ttlMs: 3_600_000 }),
      fetchPolyHavenJSON(`/info/${encodeURIComponent(assetId)}`, { ttlMs: 3_600_000 }).catch(() => ({ data: null })),
    ]);

    const analysis = analyzePolyHavenFiles(assetId, filesData, infoRes?.data || null);

    setCorsAndCacheHeaders(res, 3600);
    return res.status(200).json({
      credit: 'Powered by Poly Haven',
      creditUrl: 'https://polyhaven.com',
      cached,
      assetId,
      naijaAnalysis: analysis,
      files: filesData,
    });
  } catch (err) {
    const code = err.statusCode || 502;
    return res.status(code).json({ error: err.message || 'Failed to fetch Poly Haven asset files' });
  }
}
