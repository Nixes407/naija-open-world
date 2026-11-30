import { SKETCHFAB_DOWNLOAD_ENABLED, SKETCHFAB_USER_AGENT, sendJSON } from '../_client.js';

/**
 * Vercel Serverless Function: GET /api/sketchfab/oauth/callback
 *
 * Step 2 of official Sketchfab OAuth 2.0 Authorization Code flow:
 * Validates CSRF `state` cookie and exchanges `code` server-side via
 * POST https://sketchfab.com/oauth2/token/ without exposing Client Secret
 * or tokens to client-side JavaScript.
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
  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJSON(res, 405, { error: 'Method Not Allowed' }, 'no-store');
  }

  if (!SKETCHFAB_DOWNLOAD_ENABLED) {
    return sendJSON(res, 503, {
      source: 'sketchfab',
      status: 'oauth_disabled_pending_approval',
      downloadWorkflowApproved: false,
      message: 'OAuth2 callback is locked while SKETCHFAB_DOWNLOAD_APPROVED=false.',
    }, 'no-store');
  }

  const { code, state, error, error_description: errDesc } = req.query || {};
  if (error) {
    return sendJSON(res, 400, { error: 'Sketchfab OAuth authorization denied', detail: errDesc || error }, 'no-store');
  }
  if (!code || !state) {
    return sendJSON(res, 400, { error: 'Missing required OAuth2 `code` or `state` query parameter' }, 'no-store');
  }

  const cookies = parseCookies(req.headers?.cookie || '');
  if (!cookies.sf_oauth_state || cookies.sf_oauth_state !== state) {
    return sendJSON(res, 403, { error: 'Invalid or expired OAuth2 CSRF state token' }, 'no-store');
  }

  const clientId = process.env.SKETCHFAB_CLIENT_ID;
  const clientSecret = process.env.SKETCHFAB_CLIENT_SECRET;
  const redirectUri = process.env.SKETCHFAB_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    return sendJSON(res, 503, { error: 'Incomplete server-side Sketchfab OAuth2 configuration' }, 'no-store');
  }

  try {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code: String(code),
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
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
        error: 'Sketchfab token exchange failed',
        detail: tokenData?.error_description || tokenData?.error || 'Upstream rejected code',
      }, 'no-store');
    }

    const isProd = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
    const secure = isProd ? '; Secure' : '';
    const expiresIn = Math.max(60, Number(tokenData.expires_in) || 2592000);

    // Store tokens strictly in HttpOnly cookies (never exposed to browser JS)
    const setCookies = [
      `sf_oauth_state=; Path=/api/sketchfab/oauth; HttpOnly; Max-Age=0${secure}`,
      `sf_access_token=${encodeURIComponent(tokenData.access_token)}; Path=/api/sketchfab; HttpOnly; SameSite=Lax; Max-Age=${expiresIn}${secure}`,
    ];
    if (tokenData.refresh_token) {
      setCookies.push(
        `sf_refresh_token=${encodeURIComponent(tokenData.refresh_token)}; Path=/api/sketchfab/oauth; HttpOnly; SameSite=Lax; Max-Age=5184000${secure}`
      );
    }
    res.setHeader('Set-Cookie', setCookies);

    return sendJSON(res, 200, {
      source: 'sketchfab',
      authorized: true,
      tokenType: tokenData.token_type || 'Bearer',
      expiresInSeconds: expiresIn,
      scope: tokenData.scope || null,
      note: 'Session stored strictly in HttpOnly server cookies; never exposed to browser JavaScript.',
    }, 'no-store');
  } catch (err) {
    return sendJSON(res, 502, { error: 'OAuth2 exchange error', message: err?.message }, 'no-store');
  }
}
