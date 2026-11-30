/**
 * SketchfabClient.js
 * ---------------------------------------------------------------------------
 * Browser-side client for Naija Open World's server-side Sketchfab Data API v3
 * endpoints (/api/sketchfab/*) and local attribution manifest
 * (/assets/sketchfab/manifest.json).
 *
 * Security & Compliance:
 *  - Never holds or sends private API tokens or OAuth client secrets.
 *  - Never automatically downloads models during gameplay.
 *  - Always preserves per-model creator & licence metadata separate from Poly Haven.
 */
class SketchfabClient {
  constructor() {
    this._manifestCache = null;
    this._metaCache = null;
    this._authStatusCache = null;
  }

  /**
   * Search Sketchfab public models via server-side /api/sketchfab/search.
   */
  async search({
    q = '',
    preset = '',
    category = '',
    downloadable = true,
    commercialOnly = true,
    includeShareAlike = false,
    license = '',
    glbOnly = false,
    animated = false,
    pbrOnly = false,
    hasTextures = false,
    maxFaces = '',
    sortBy = 'relevance',
    cursor = '',
    count = 18,
    includeMeta = false,
  } = {}) {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (preset) params.set('preset', preset);
    if (category) params.set('category', category);
    params.set('downloadable', String(downloadable));
    params.set('commercialOnly', String(commercialOnly));
    if (includeShareAlike) params.set('includeShareAlike', 'true');
    if (license) params.set('license', license);
    if (glbOnly) params.set('glbOnly', 'true');
    if (animated) params.set('animated', 'true');
    if (pbrOnly) params.set('pbrOnly', 'true');
    if (hasTextures) params.set('hasTextures', 'true');
    if (maxFaces) params.set('maxFaces', String(maxFaces));
    if (sortBy) params.set('sortBy', sortBy);
    if (cursor) params.set('cursor', cursor);
    params.set('count', String(count));
    if (includeMeta) params.set('includeMeta', '1');

    const res = await fetch(`/api/sketchfab/search?${params.toString()}`);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.message || data?.error || `Sketchfab search failed (${res.status})`);
    }
    if (data.meta) this._metaCache = data.meta;
    return data;
  }

  /**
   * Fetch authoritative model detail, verified licence record, and mobile compatibility assessment.
   */
  async getModelDetail(uid) {
    const res = await fetch(`/api/sketchfab/models/${encodeURIComponent(uid)}`);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.message || data?.error || `Sketchfab detail failed (${res.status})`);
    }
    return data;
  }

  /**
   * Check server-side auth & download workflow status (never returns secrets).
   */
  async getAuthStatus() {
    if (this._authStatusCache) return this._authStatusCache;
    try {
      const res = await fetch('/api/sketchfab/auth-status');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this._authStatusCache = await res.json();
    } catch {
      this._authStatusCache = {
        publicDiscoveryReady: false,
        downloadWorkflowApproved: false,
      };
    }
    return this._authStatusCache;
  }

  /**
   * Read local approved Sketchfab attribution registry (strictly separate from Poly Haven).
   */
  async getLocalManifest(force = false) {
    if (this._manifestCache && !force) return this._manifestCache;
    try {
      const res = await fetch('/assets/sketchfab/manifest.json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this._manifestCache = await res.json();
    } catch {
      this._manifestCache = {
        schemaVersion: 1,
        source: 'sketchfab',
        downloadWorkflowApproved: false,
        assets: {},
      };
    }
    return this._manifestCache;
  }

  getCachedMeta() {
    return this._metaCache;
  }
}

const sketchfabClient = new SketchfabClient();
export default sketchfabClient;
