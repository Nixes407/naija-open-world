import polyHavenClient from './PolyHavenClient.js';
import sketchfabClient from './SketchfabClient.js';

/**
 * UnifiedAssetRegistry.js (Phase 7)
 * ---------------------------------------------------------------------------
 * Combines Poly Haven (CC0) and Sketchfab (Data API v3) discovery results into
 * ONE unified search & inspection facade while strictly enforcing:
 *
 *  1. Original source provenance (`source: 'polyhaven' | 'sketchfab'`) retained on every record.
 *  2. Separate licence and attribution metadata — NEVER mixed together.
 *  3. Separate local registries (`/assets/polyhaven/manifest.json` vs
 *     `/assets/sketchfab/manifest.json`).
 *  4. Separate acquisition & validation pipelines (`scripts/polyhaven-acquire.mjs` vs
 *     `scripts/sketchfab-curate.mjs` + OAuth2-gated Sketchfab Download API).
 */
class UnifiedAssetRegistry {
  constructor() {
    this.polyHaven = polyHavenClient;
    this.sketchfab = sketchfabClient;
  }

  /**
   * Load BOTH local attribution manifests without merging or erasing their source provenance.
   */
  async getSeparateRegistries() {
    const [polyhavenManifest, sketchfabManifest, sketchfabAuth] = await Promise.all([
      this.polyHaven.getLocalManifest(),
      this.sketchfab.getLocalManifest(),
      this.sketchfab.getAuthStatus(),
    ]);
    return {
      polyhaven: {
        source: 'polyhaven',
        credit: 'Powered by Poly Haven',
        creditUrl: 'https://polyhaven.com',
        license: 'CC0 Public Domain',
        pipeline: 'scripts/polyhaven-acquire.mjs (Public API, no auth required)',
        manifestPath: '/assets/polyhaven/manifest.json',
        assets: Object.values(polyhavenManifest?.assets || {}),
      },
      sketchfab: {
        source: 'sketchfab',
        credit: 'Sketchfab Data API v3 (Per-Model Creator Attribution)',
        creditUrl: 'https://sketchfab.com',
        license: 'Per-model verified commercial licence (CC0 / CC BY / Free Standard)',
        pipeline: 'scripts/sketchfab-curate.mjs + Sketchfab OAuth2 Download API (disabled pending approval)',
        manifestPath: '/assets/sketchfab/manifest.json',
        downloadWorkflowApproved: Boolean(sketchfabAuth?.downloadWorkflowApproved),
        assets: Object.values(sketchfabManifest?.assets || {}),
      },
    };
  }

  /**
   * Unified search across 'all' | 'polyhaven' | 'sketchfab'.
   * Every returned item carries a consistent card shape while preserving its full raw source record.
   */
  async discover({
    source = 'all',
    q = '',
    // Poly Haven options
    phType = 'models',
    phPreset = 'lagos_urban',
    // Sketchfab options
    sfPreset = '',
    sfCategory = '',
    sfDownloadable = true,
    sfCommercialOnly = true,
    sfIncludeShareAlike = false,
    sfLicense = '',
    sfGlbOnly = false,
    sfAnimated = false,
    sfPbrOnly = false,
    sfHasTextures = false,
    sfMaxFaces = '',
    sfSortBy = 'relevance',
    sfCursor = '',
    limit = 16,
  } = {}) {
    const runPh = source === 'all' || source === 'polyhaven';
    const runSf = source === 'all' || source === 'sketchfab';

    const [phRes, sfRes] = await Promise.all([
      runPh
        ? this.polyHaven
            .discover({
              type: phType,
              preset: phPreset,
              q,
              maxPoly: phType === 'models' ? 25000 : undefined,
              limit: source === 'all' ? Math.ceil(limit / 2) : limit,
            })
            .catch((err) => ({ error: err.message, items: [] }))
        : Promise.resolve(null),
      runSf
        ? this.sketchfab
            .search({
              q,
              preset: sfPreset,
              category: sfCategory,
              downloadable: sfDownloadable,
              commercialOnly: sfCommercialOnly,
              includeShareAlike: sfIncludeShareAlike,
              license: sfLicense,
              glbOnly: sfGlbOnly,
              animated: sfAnimated,
              pbrOnly: sfPbrOnly,
              hasTextures: sfHasTextures,
              maxFaces: sfMaxFaces,
              sortBy: sfSortBy,
              cursor: sfCursor,
              count: source === 'all' ? Math.ceil(limit / 2) : limit,
              includeMeta: !this.sketchfab.getCachedMeta(),
            })
            .catch((err) => ({ error: err.message, items: [] }))
        : Promise.resolve(null),
    ]);

    const phCards = (phRes?.items || []).map((it) => ({
      source: 'polyhaven',
      uid: it.id,
      name: it.name,
      creatorName: Object.keys(it.authors || {}).join(', ') || 'Poly Haven',
      thumbnailUrl: it.thumbnailUrl,
      previewUrl: `https://polyhaven.com/a/${encodeURIComponent(it.id)}`,
      polycount: it.polycount || null,
      vertexCount: null,
      isAnimated: false,
      animationCount: 0,
      isDownloadable: true,
      glbAvailable: false,
      gltfAvailable: it.type === 'model',
      licenseLabel: 'CC0',
      licenseTier: 'cc0',
      commercialAllowed: true,
      attributionRequired: false,
      mobileTier: it.polycount && it.polycount > 20000 ? 'needs-optimization' : 'mobile-ready',
      assetType: it.type,
      raw: it,
    }));

    const sfCards = (sfRes?.items || []).map((it) => ({
      source: 'sketchfab',
      uid: it.uid,
      name: it.name,
      creatorName: it.creator?.displayName || it.creator?.username || 'Unknown',
      creatorUsername: it.creator?.username || null,
      thumbnailUrl: it.thumbnailUrl,
      previewUrl: it.viewerUrl,
      polycount: it.faceCount,
      vertexCount: it.vertexCount,
      isAnimated: it.isAnimated,
      animationCount: it.animationCount,
      isDownloadable: it.isDownloadable,
      glbAvailable: it.mobile?.glbAvailable || false,
      gltfAvailable: it.mobile?.gltfAvailable || false,
      licenseLabel: it.license?.label || 'Unverified',
      licenseSlug: it.license?.slug || null,
      licenseTier: it.license?.tier || 'unverified',
      commercialAllowed: it.license?.commercialAllowed || false,
      commercialSafeForPipeline: it.license?.commercialSafeForPipeline || false,
      attributionRequired: it.license?.attributionRequired ?? true,
      mobileTier: it.mobile?.tier || 'needs-optimization',
      estimatedSizeMB: it.mobile?.estimatedSizeMB ?? null,
      assetType: 'model',
      raw: it,
    }));

    // Interleave cleanly when browsing unified 'all' so neither source hides the other
    let items = [];
    if (source === 'all') {
      const maxLen = Math.max(phCards.length, sfCards.length);
      for (let i = 0; i < maxLen; i++) {
        if (sfCards[i]) items.push(sfCards[i]);
        if (phCards[i]) items.push(phCards[i]);
      }
    } else {
      items = source === 'polyhaven' ? phCards : sfCards;
    }

    return {
      source,
      items,
      counts: {
        total: items.length,
        polyhaven: phCards.length,
        sketchfab: sfCards.length,
      },
      sketchfabPagination: sfRes?.pagination || null,
      sketchfabExcluded: sfRes?.excludedCounts || null,
      sketchfabMeta: sfRes?.meta || this.sketchfab.getCachedMeta() || null,
      errors: [
        phRes?.error ? `Poly Haven: ${phRes.error}` : null,
        sfRes?.error ? `Sketchfab: ${sfRes.error}` : null,
      ].filter(Boolean),
    };
  }

  /**
   * Dispatch inspection to the matching source's independent detail pipeline.
   */
  async inspect(source, uid) {
    if (source === 'polyhaven') {
      const [infoRes, filesRes] = await Promise.all([
        this.polyHaven.getInfo(uid),
        this.polyHaven.getFiles(uid),
      ]);
      return {
        source: 'polyhaven',
        uid,
        asset: infoRes.asset,
        analysis: filesRes.naijaAnalysis,
      };
    }
    if (source === 'sketchfab') {
      const detail = await this.sketchfab.getModelDetail(uid);
      return {
        source: 'sketchfab',
        uid,
        model: detail.model,
        licenceAuditRecord: detail.licenceAuditRecord,
        downloadAuthRequirements: detail.downloadAuthRequirements,
      };
    }
    throw new Error(`Unknown asset source: ${source}`);
  }
}

const unifiedAssetRegistry = new UnifiedAssetRegistry();
export default unifiedAssetRegistry;
