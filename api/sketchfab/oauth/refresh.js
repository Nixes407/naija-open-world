import { SKETCHFAB_DOWNLOAD_ENABLED, SKETCHFAB_USER_AGENT, sendJSON } from '../_client.js';

/**
 * Vercel Serverless Function: POST /api/sketchfab/oauth/refresh
 *
 * Renews an expired OAuth 2.0 access token using the HttpOnly `sf_refresh_token`
 * cookie via POST https://sketchfab.com/oauth2/token/ (`grant_type=refresh_token`).
 * Disabled while SKETCHFAB_DOWNLOAD_APPROVED !== 'true'.
 */
function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

export default async function handler(req, res) {
  if (req.method && req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJSON(res, 405, { error: 'Method Not Allowed' }, 'no-store');
  }

  if (!SKETCHFAB_DOWNLOAD_ENABLED) {
    return sendJSON(res, 503, {
      source: 'sketchfab',
      status: 'oauth_disabled_pending_approval',
      downloadWorkflowApproved: false,
      message: 'OAuth2 token refresh is disabled while SKETCHFAB_DOWNLOAD_APPROVED=false.',
    }, 'no-store');
  }

  const cookies = parseCookies(req.headers?.cookie || '');
  const refreshToken = cookies.sf_refresh_token;
  if (!refreshToken) {
    return sendJSON(res, 401, { error: 'No Sketchfab refresh session cookie present' }, 'no-store');
  }

  const clientId = process.env.SKETCHFAB_CLIENT_ID;
  const clientSecret = process.env.SKETCHFAB_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return sendJSON(res, 503, { error: 'Incomplete server-side Sketchfab OAuth2 configuration' }, 'no-store');
  }

  try {
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
    });
    const tokenRes = await fetch('https://sketchfab.com/oauth2/token/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': SKETCHFAB_USER_AGENT,
      },
      body: body.toString(),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      return sendJSON(res, tokenRes.status || 502, {
        error: 'Sketchfab token refresh failed',
        detail: tokenData?.error_description || tokenData?.error || 'Refresh rejected',
      }, 'no-store');
    }

    const isProd = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
    const secure = isProd ? '; Secure' : '';
    const expiresIn = Math.max(60, Number(tokenData.expires_in) || 2592000);
    res.setHeader(
      'Set-Cookie',
      `sf_access_token=${encodeURIComponent(tokenData.access_token)}; Path=/api/sketchfab; HttpOnly; SameSite=Lax; Max-Age=${expiresIn}${secure}`
    );

    return sendJSON(res, 200, {
      source: 'sketchfab',
      refreshed: true,
      expiresInSeconds: expiresIn,
    }, 'no-store');
  } catch (err) {
    return sendJSON(res, 502, { error: 'OAuth2 refresh error', message: err?.message }, 'no-store');
  }
}
