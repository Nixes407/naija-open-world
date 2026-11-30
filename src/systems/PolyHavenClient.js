/**
 * PolyHavenClient.js
 * ---------------------------------------------------------------------------
 * Client-side Poly Haven Public API discovery & inspection wrapper.
 * Talks exclusively to our Vercel Serverless Functions (`/api/polyhaven/*`),
 * never downloads assets automatically during gameplay, and reads approved
 * local assets from `/assets/polyhaven/manifest.json`.
 *
 * Credit: Powered by Poly Haven (https://polyhaven.com — CC0 License)
 */

class PolyHavenClient {
  constructor() {
    this._cache = new Map();
    this._manifest = null;
  }

  async _getJson(url, ttlMs = 300_000) {
    const hit = this._cache.get(url);
    if (hit && Date.now() < hit.exp) return hit.data;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      this._cache.set(url, { data, exp: Date.now() + ttlMs });
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Discover Poly Haven assets with optional Lagos urban presets & mobile polygon caps.
   * @param {{ type?: 'all'|'hdris'|'textures'|'models', category?: string, q?: string, preset?: string, maxPoly?: number, limit?: number, offset?: number, includeCategories?: boolean }} opts
   */
  async discover(opts = {}) {
    const p = new URLSearchParams();
    if (opts.type && opts.type !== 'all') p.set('t', opts.type);
    if (opts.category) p.set('c', opts.category);
    if (opts.q) p.set('q', opts.q);
    if (opts.preset) p.set('preset', opts.preset);
    if (opts.maxPoly) p.set('maxPoly', String(opts.maxPoly));
    if (opts.limit) p.set('limit', String(opts.limit));
    if (opts.offset) p.set('offset', String(opts.offset));
    if (opts.includeCategories) p.set('includeCategories', '1');
    const qs = p.toString();
    return this._getJson(`/api/polyhaven/assets${qs ? `?${qs}` : ''}`);
  }

  /** Fetch detailed metadata for one Poly Haven asset via `/api/polyhaven/info/{id}`. */
  async getInfo(assetId) {
    return this._getJson(`/api/polyhaven/info/${encodeURIComponent(assetId)}`, 900_000);
  }

  /** Fetch file download links + mobile Three.js compatibility analysis via `/api/polyhaven/files/{id}`. */
  async getFiles(assetId) {
    return this._getJson(`/api/polyhaven/files/${encodeURIComponent(assetId)}`, 900_000);
  }

  /** Load locally approved & persisted Poly Haven manifest (`/assets/polyhaven/manifest.json`). */
  async getLocalManifest(force = false) {
    if (this._manifest && !force) return this._manifest;
    try {
      const res = await fetch('/assets/polyhaven/manifest.json');
      if (!res.ok) return { credit: 'Powered by Poly Haven', assets: {} };
      this._manifest = await res.json();
      return this._manifest;
    } catch {
      return { credit: 'Powered by Poly Haven', assets: {} };
    }
  }
}

export const polyHavenClient = new PolyHavenClient();
export default polyHavenClient;
