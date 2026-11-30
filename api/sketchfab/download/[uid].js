import { SKETCHFAB_DOWNLOAD_ENABLED, sendJSON } from '../_client.js';

/**
 * Vercel Serverless Function: GET /api/sketchfab/download/{uid}
 *
 * Phase 6 — Download API Gate:
 * Intentionally DISABLED until the user explicitly approves the Sketchfab OAuth2
 * authentication flow, commercial licence verification workflow, and curated shortlist.
 *
 * Never bypasses Sketchfab authentication or download restrictions.
 */
export default async function handler(req, res) {
  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJSON(res, 405, { error: 'Method Not Allowed' }, 'no-store');
  }

  const uid = String(req.query?.uid || '').trim();
  return sendJSON(res, 403, {
    source: 'sketchfab',
    uid: uid || null,
    downloadEnabled: SKETCHFAB_DOWNLOAD_ENABLED,
    status: 'disabled_pending_approval',
    message:
      'Sketchfab Download API is intentionally disabled pending user approval of the OAuth2 authentication and commercial licensing workflow. No automatic downloading is performed.',
    requiredWorkflow: {
      oauthAuthorizeUrl: 'https://sketchfab.com/oauth2/authorize/',
      oauthTokenUrl: 'https://sketchfab.com/oauth2/token/',
      grantType: 'authorization_code (server-side; Client Secret stored only in Vercel env vars)',
      downloadEndpoint: `GET https://api.sketchfab.com/v3/models/${uid || '{UID}'}/download`,
      authHeader: 'Authorization: Bearer <USER_OAUTH_ACCESS_TOKEN>',
      archiveFormats: ['glb', 'gltf (ZIP)', 'usdz'],
      presignedUrlExpirySeconds: 300,
      mandatoryGates: [
        '1. User authenticates via Sketchfab OAuth2 (never bypass auth or embed private secrets in client code).',
        '2. Model detail verified via GET /v3/models/{uid} confirming isDownloadable=true & commercial-safe license (CC0, CC BY, or Free Standard).',
        '3. Downloaded offline into persistent project storage (public/assets/sketchfab/), optimized for Android mobile, and attribution recorded in public/assets/sketchfab/manifest.json.',
      ],
    },
  }, 'no-store');
}
