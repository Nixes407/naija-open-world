import crypto from 'crypto';
import { SKETCHFAB_DOWNLOAD_ENABLED, sendJSON } from '../_client.js';

/**
 * Vercel Serverless Function: GET /api/sketchfab/oauth/authorize
 *
 * Step 1 of official Sketchfab OAuth 2.0 Authorization Code flow:
 * https://sketchfab.com/developers/oauth#implement-auth-code
 *
 * Security & Phase 1C Compliance:
 *  - Never requests, stores, or accepts a personal Sketchfab API token.
 *  - Remains strictly disabled while SKETCHFAB_DOWNLOAD_APPROVED !== 'true'.
 *  - Uses server-side env vars (SKETCHFAB_CLIENT_ID, SKETCHFAB_REDIRECT_URI)
 *    and a cryptographic CSRF `state` token stored in an HttpOnly cookie.
 */
export default async function handler(req, res) {
  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJSON(res, 405, { error: 'Method Not Allowed' }, 'no-store');
  }

  if (!SKETCHFAB_DOWNLOAD_ENABLED) {
    return sendJSON(res, 503, {
      source: 'sketchfab',
      status: 'oauth_disabled_pending_approval',
      downloadWorkflowApproved: false,
      message:
        'Sketchfab OAuth2 Authorization Code flow is prepared but disabled while SKETCHFAB_DOWNLOAD_APPROVED=false. Register an OAuth2 app with Sketchfab, configure server-side env vars, and explicitly enable approval before authorizing.',
      requiredServerEnvVars: [
        'SKETCHFAB_CLIENT_ID',
        'SKETCHFAB_CLIENT_SECRET',
        'SKETCHFAB_REDIRECT_URI',
        'SKETCHFAB_DOWNLOAD_APPROVED=true',
      ],
      officialEndpoints: {
        authorize: 'https://sketchfab.com/oauth2/authorize/',
        token: 'https://sketchfab.com/oauth2/token/',
        docs: 'https://sketchfab.com/developers/oauth',
      },
    }, 'no-store');
  }

  const clientId = process.env.SKETCHFAB_CLIENT_ID;
  const redirectUri = process.env.SKETCHFAB_REDIRECT_URI;
  if (!clientId || !redirectUri) {
    return sendJSON(res, 503, {
      error: 'Sketchfab OAuth2 not configured',
      message: 'Set SKETCHFAB_CLIENT_ID and SKETCHFAB_REDIRECT_URI in Vercel server environment variables.',
    }, 'no-store');
  }

  const state = crypto.randomBytes(24).toString('hex');
  const isProd = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
  const cookieFlags = `Path=/api/sketchfab/oauth; HttpOnly; SameSite=Lax; Max-Age=600${isProd ? '; Secure' : ''}`;
  res.setHeader('Set-Cookie', `sf_oauth_state=${state}; ${cookieFlags}`);

  const authUrl = new URL('https://sketchfab.com/oauth2/authorize/');
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('state', state);

  res.statusCode = 302;
  res.setHeader('Location', authUrl.toString());
  res.end();
}
