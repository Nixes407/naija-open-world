import {
  fetchSketchfabJSON,
  getSketchfabLicenseCatalog,
  normalizeSketchfabModel,
  sendJSON,
} from '../_client.js';

/**
 * Vercel Serverless Function: GET /api/sketchfab/models/{uid}
 *
 * Retrieves authoritative model details from Sketchfab Data API v3 (`GET /v3/models/{uid}`),
 * verifies the model's exact licence slug & commercial permissions, checks PBR / material /
 * texture counts, creator profile, polygon/vertex counts, animation count, and mobile readiness.
 */
export default async function handler(req, res) {
  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJSON(res, 405, { error: 'Method Not Allowed' }, 'no-store');
  }

  const uid = String(req.query?.uid || '').trim();
  if (!uid || !/^[a-f0-9]{32}$/i.test(uid)) {
    return sendJSON(res, 400, {
      error: 'Invalid Sketchfab model UID (expected 32-character hexadecimal UID)',
    }, 'no-store');
  }

  try {
    const [detailRes, licenseCatalog] = await Promise.all([
      fetchSketchfabJSON(`/models/${encodeURIComponent(uid)}`, { ttlMs: 300000 }),
      getSketchfabLicenseCatalog(),
    ]);

    // Also pull archive metadata via search-by-uid fallback if /models/{uid} omitted archives
    let rawModel = detailRes.data;
    if (!rawModel?.archives && rawModel?.isDownloadable) {
      try {
        const searchHint = await fetchSketchfabJSON(
          `/search?type=models&q=${encodeURIComponent(rawModel.name || uid)}&downloadable=true&count=12`,
          { ttlMs: 300000 }
        );
        const match = (searchHint.data?.results || []).find((m) => m.uid === uid);
        if (match?.archives) {
          rawModel = { ...rawModel, archives: match.archives };
        }
      } catch {
        // Non-fatal: continue with authoritative /models/{uid} payload
      }
    }

    const model = normalizeSketchfabModel(rawModel, licenseCatalog, { verifiedFromDetail: true });

    // Build mandatory Phase 4 licence audit record
    const licenceAuditRecord = {
      modelUid: model.uid,
      modelName: model.name,
      creatorUsername: model.creator.username,
      creatorDisplayName: model.creator.displayName,
      creatorProfileUrl: model.creator.profileUrl,
      modelUrl: model.viewerUrl,
      licenseSlug: model.license.slug,
      licenseType: model.license.fullName,
      licenseUrl: model.license.url,
      attributionRequired: model.license.attributionRequired,
      attributionText: model.license.attributionText,
      commercialUsageAllowed: model.license.commercialAllowed,
      commercialSafeForPipeline: model.license.commercialSafeForPipeline,
      downloadableStatus: model.isDownloadable,
      verifiedAt: new Date().toISOString(),
    };

    return sendJSON(res, 200, {
      source: 'sketchfab',
      cached: detailRes.cached,
      model,
      licenceAuditRecord,
      downloadAuthRequirements: {
        endpoint: `GET https://api.sketchfab.com/v3/models/${uid}/download`,
        authenticationRequired: true,
        supportedAuthMethods: ['OAuth 2.0 Authorization Code flow (/api/sketchfab/oauth/authorize → /callback)'],
        formatsReturned: ['gltf (ZIP: scene.gltf + scene.bin + textures/)', 'glb', 'usdz'],
        presignedLinkExpirySeconds: 300,
        downloadEnabled: model.downloadApiStatus.enabled,
      },
    });
  } catch (err) {
    const status = err?.status || 502;
    if (err?.retryAfter) res.setHeader('Retry-After', String(err.retryAfter));
    return sendJSON(res, status, {
      error: `Failed to inspect Sketchfab model "${uid}"`,
      message: err?.message || 'Unknown upstream error',
      retryAfter: err?.retryAfter || null,
    }, 'no-store');
  }
}
