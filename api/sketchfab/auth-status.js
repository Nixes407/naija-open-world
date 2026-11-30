import { SKETCHFAB_DOWNLOAD_ENABLED, sendJSON } from './_client.js';

/**
 * Vercel Serverless Function: GET /api/sketchfab/auth-status
 *
 * Safely reports whether Sketchfab OAuth2 / Download workflow has been configured
 * and approved on the server WITHOUT ever exposing tokens or secrets.
 */
export default async function handler(req, res) {
  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJSON(res, 405, { error: 'Method Not Allowed' }, 'no-store');
  }

  return sendJSON(res, 200, {
    source: 'sketchfab',
    publicDiscoveryReady: true,
    downloadWorkflowApproved: SKETCHFAB_DOWNLOAD_ENABLED,
    oauthConfigured: Boolean(process.env.SKETCHFAB_CLIENT_ID && process.env.SKETCHFAB_CLIENT_SECRET && process.env.SKETCHFAB_REDIRECT_URI),
    personalApiTokenPolicy: 'Disabled — OAuth 2.0 Authorization Code flow only (personal API tokens are never requested or stored).',
    localOAuthRoutes: {
      authorize: 'GET /api/sketchfab/oauth/authorize',
      callback: 'GET /api/sketchfab/oauth/callback',
      refresh: 'POST /api/sketchfab/oauth/refresh',
      downloadGate: 'GET /api/sketchfab/download/{uid}',
    },
    endpoints: {
      publicNoAuth: [
        'GET /v3/search?type=models',
        'GET /v3/models/{uid}',
        'GET /v3/licenses',
        'GET /v3/categories',
      ],
      requiresAuth: [
        'GET /v3/models/{uid}/download (HTTP 401 without OAuth2 Bearer or API Token)',
        'GET /v3/me (HTTP 401 without OAuth2 Bearer or API Token)',
      ],
    },
    oauth2Flow: {
      registerAppUrl: 'https://sketchfab.com/developers/oauth',
      authorizeUrl: 'https://sketchfab.com/oauth2/authorize/',
      tokenUrl: 'https://sketchfab.com/oauth2/token/',
      recommendedGrantType: 'authorization_code',
      tokenLifetime: '1 month (renewable with refresh_token)',
      presignedArchiveExpirySeconds: 300,
    },
  }, 'no-store');
}
