import unifiedAssetRegistry from '../systems/UnifiedAssetRegistry.js';

/**
 * PolyHavenBrowserModal.js
 * ---------------------------------------------------------------------------
 * Unified Asset Discovery Browser & Separate Source Credits Modal for
 * Naija Open World (Phase 5 & Phase 7):
 *
 *  - Source 1: Poly Haven Public API (CC0 — "Powered by Poly Haven")
 *  - Source 2: Sketchfab Data API v3 (per-model verified commercial licences)
 *
 * Strictly maintains SEPARATE attribution registries and SEPARATE validation /
 * download pipelines for Poly Haven and Sketchfab. Never auto-downloads assets
 * into the live world during gameplay; Sketchfab downloading stays disabled
 * until OAuth2 authentication and the curated shortlist are approved.
 */
export default class PolyHavenBrowserModal {
  constructor() {
    this._open = false;
    this._tab = 'credits'; // 'credits' | 'discover'
    this._source = 'sketchfab'; // 'all' | 'sketchfab' | 'polyhaven'

    // Shared search text
    this._query = '';

    // Poly Haven state
    this._phPreset = 'lagos_urban';
    this._phType = 'models';

    // Sketchfab state (Phase 2 & Phase 3 filters)
    this._sfGroup = 'vehicles';
    this._sfPreset = 'minibus';
    this._sfCategory = '';
    this._sfDownloadable = true;
    this._sfCommercialOnly = true;
    this._sfGlbOnly = true;
    this._sfAnimated = false;
    this._sfPbrOnly = false;
    this._sfHasTextures = false;
    this._sfMaxFaces = '40000';
    this._sfLicense = '';
    this._sfSortBy = 'relevance';
    this._sfCursor = '';
    this._sfPagination = null;
    this._sfExcluded = null;
    this._sfMeta = null;

    // Results & inspector state
    this._items = [];
    this._counts = { total: 0, polyhaven: 0, sketchfab: 0 };
    this._loading = false;
    this._errors = [];
    this._selectedInspect = null;
    this._registries = null;

    this._buildDom();
    window.addEventListener('naija:togglePause', () => this.toggle());
  }

  _buildDom() {
    const el = document.createElement('div');
    el.id = 'naija-settings-credits-modal';
    Object.assign(el.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '4800',
      display: 'none',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(6, 10, 20, 0.84)',
      backdropFilter: 'blur(8px)',
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      padding: '10px',
    });
    el.addEventListener('click', (e) => {
      if (e.target === el) this.close();
    });
    document.body.appendChild(el);
    this._el = el;
  }

  async open(tab = 'credits', source = null) {
    this._open = true;
    this._tab = tab;
    if (source) this._source = source;
    this._el.style.display = 'flex';
    if (document.pointerLockElement) document.exitPointerLock?.();
    this._registries = await unifiedAssetRegistry.getSeparateRegistries();
    this._render();
    if (this._tab === 'discover' && this._items.length === 0) {
      await this._runDiscover();
    }
  }

  close() {
    this._open = false;
    this._el.style.display = 'none';
  }

  toggle() {
    if (this._open) this.close();
    else this.open('credits');
  }

  async _runDiscover({ keepCursor = false } = {}) {
    if (!keepCursor) this._sfCursor = '';
    this._loading = true;
    this._errors = [];
    this._selectedInspect = null;
    this._render();
    try {
      const res = await unifiedAssetRegistry.discover({
        source: this._source,
        q: this._query,
        phType: this._phType,
        phPreset: this._phPreset,
        sfPreset: this._query ? '' : this._sfPreset,
        sfCategory: this._sfCategory,
        sfDownloadable: this._sfDownloadable,
        sfCommercialOnly: this._sfCommercialOnly,
        sfLicense: this._sfLicense,
        sfGlbOnly: this._sfGlbOnly,
        sfAnimated: this._sfAnimated,
        sfPbrOnly: this._sfPbrOnly,
        sfHasTextures: this._sfHasTextures,
        sfMaxFaces: this._sfMaxFaces,
        sfSortBy: this._sfSortBy,
        sfCursor: this._sfCursor,
        limit: this._source === 'all' ? 16 : 18,
      });
      this._items = res.items || [];
      this._counts = res.counts || { total: 0, polyhaven: 0, sketchfab: 0 };
      this._sfPagination = res.sketchfabPagination;
      this._sfExcluded = res.sketchfabExcluded;
      if (res.sketchfabMeta) this._sfMeta = res.sketchfabMeta;
      this._errors = res.errors || [];
    } catch (err) {
      this._errors = [err?.message || 'Asset discovery request failed'];
      this._items = [];
    } finally {
      this._loading = false;
      this._render();
    }
  }

  async _inspectItem(source, uid) {
    this._selectedInspect = { source, uid, loading: true };
    this._render();
    try {
      const detail = await unifiedAssetRegistry.inspect(source, uid);
      this._selectedInspect = { source, uid, loading: false, ...detail };
    } catch (err) {
      this._selectedInspect = { source, uid, loading: false, error: err?.message || 'Inspection failed' };
    }
    this._render();
  }

  _esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  _licenseBadgeStyle(tier) {
    switch (tier) {
      case 'cc0': return 'background:rgba(34,197,94,0.2);color:#4ade80;border:1px solid rgba(74,222,128,0.4)';
      case 'cc-by': return 'background:rgba(56,189,248,0.2);color:#7dd3fc;border:1px solid rgba(56,189,248,0.4)';
      case 'free-standard': return 'background:rgba(20,184,166,0.2);color:#5eead4;border:1px solid rgba(45,212,191,0.4)';
      case 'share-alike': return 'background:rgba(245,158,11,0.2);color:#fcd34d;border:1px solid rgba(251,191,36,0.4)';
      default: return 'background:rgba(239,68,68,0.2);color:#fca5a5;border:1px solid rgba(248,113,113,0.4)';
    }
  }

  _mobileBadge(tier) {
    if (tier === 'mobile-ready') return `<span style="padding:1px 5px;border-radius:4px;background:rgba(34,197,94,0.2);color:#4ade80;font-size:9px;font-weight:800">MOBILE OK</span>`;
    if (tier === 'needs-optimization') return `<span style="padding:1px 5px;border-radius:4px;background:rgba(245,158,11,0.2);color:#fcd34d;font-size:9px;font-weight:800">OPT NEEDED</span>`;
    return `<span style="padding:1px 5px;border-radius:4px;background:rgba(239,68,68,0.22);color:#fca5a5;font-size:9px;font-weight:800">HEAVY</span>`;
  }

  _renderInspector() {
    const sel = this._selectedInspect;
    if (!sel) return '';

    if (sel.loading) {
      return `<div style="padding:10px;border-radius:10px;background:rgba(255,255,255,0.06);font-size:11px;color:#38bdf8;margin-bottom:10px">
        Inspecting ${this._esc(sel.source.toUpperCase())} asset <code>${this._esc(sel.uid)}</code> live via server API...
      </div>`;
    }
    if (sel.error) {
      return `<div style="padding:10px;border-radius:10px;background:rgba(239,68,68,0.14);font-size:11px;color:#fca5a5;margin-bottom:10px">
        ${this._esc(sel.error)}
        <button type="button" data-ph-close-inspect="1" style="float:right;background:none;border:none;color:#fca5a5;cursor:pointer;font-weight:800">✕</button>
      </div>`;
    }

    if (sel.source === 'polyhaven') {
      const { asset, analysis } = sel;
      return `
        <div style="padding:11px;border-radius:10px;background:rgba(12,22,42,0.96);border:1px solid rgba(56,189,248,0.5);margin-bottom:10px;font-size:10.5px;color:#e2e8f0">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">
            <b style="color:#38bdf8;font-size:12px">[POLY HAVEN · CC0] ${this._esc(asset?.name || analysis.assetId)} (${this._esc(analysis.assetType.toUpperCase())})</b>
            <button type="button" data-ph-close-inspect="1" style="background:none;border:none;color:#94a3b8;cursor:pointer;font-weight:800">✕</button>
          </div>
          <div>Formats: <b>${this._esc((analysis.availableFormats || []).join(', '))}</b> · Mobile Plan: <b>${this._esc(analysis.recommendedResolution?.toUpperCase())} (${analysis.totalEstimatedMB} MB)</b></div>
          <div>Three.js Ready: <b style="color:${analysis.threeJsCompatible ? '#4ade80' : '#f87171'}">${analysis.threeJsCompatible ? 'YES' : 'NO'}</b> · Conversion: <b>${analysis.conversionRequired ? 'glTF → single Meshopt GLB recommended' : 'Direct'}</b></div>
          <div style="color:#94a3b8;margin-top:4px">${this._esc((analysis.conversionNotes || []).join(' '))}</div>
          <div style="margin-top:6px;padding:5px 7px;border-radius:6px;background:rgba(0,0,0,0.45);font-family:monospace;font-size:10px;color:#facc15">
            node scripts/polyhaven-acquire.mjs acquire ${this._esc(analysis.assetId)} --district ${this._esc(this._phPreset)}
          </div>
        </div>
      `;
    }

    // Sketchfab authoritative model inspector (Phase 4 & 6)
    const m = sel.model;
    const audit = sel.licenceAuditRecord;
    const authReq = sel.downloadAuthRequirements;
    const glbText = m.archives?.glb
      ? `GLB (${m.archives.glb.sizeMB ?? '?'} MB${m.archives.glb.textureMaxResolution ? `, max ${m.archives.glb.textureMaxResolution}px tex` : ''})`
      : 'GLB: check via download API';
    const gltfText = m.archives?.gltf
      ? `glTF ZIP (${m.archives.gltf.sizeMB ?? '?'} MB)`
      : (m.isDownloadable ? 'glTF ZIP supported' : 'Not downloadable');

    return `
      <div id="sf-detail-inspector" style="padding:12px;border-radius:11px;background:rgba(15,20,38,0.97);border:1.5px solid rgba(168,85,247,0.55);margin-bottom:10px;font-size:10.5px;color:#e2e8f0">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:6px">
          <div>
            <span style="padding:2px 6px;border-radius:5px;background:rgba(168,85,247,0.25);color:#d8b4fe;font-size:9px;font-weight:900;margin-right:6px">SKETCHFAB DETAIL · VERIFIED</span>
            <b style="color:#f8fafc;font-size:12.5px">${this._esc(m.name)}</b>
            <div style="font-size:10px;color:#94a3b8;margin-top:2px">
              UID: <code>${this._esc(m.uid)}</code> · Creator:
              <a href="${this._esc(m.creator?.profileUrl || '#')}" target="_blank" rel="noopener noreferrer" style="color:#c084fc;font-weight:700">@${this._esc(m.creator?.username || m.creator?.displayName)}</a>
            </div>
          </div>
          <button type="button" data-ph-close-inspect="1" style="background:rgba(255,255,255,0.1);border:none;color:#cbd5e1;border-radius:6px;padding:3px 8px;cursor:pointer;font-weight:800">✕</button>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:6px;margin-bottom:7px;padding:7px;border-radius:8px;background:rgba(255,255,255,0.04)">
          <div>Polygons: <b>${m.faceCount != null ? m.faceCount.toLocaleString() : 'Unknown'}</b></div>
          <div>Vertices: <b>${m.vertexCount != null ? m.vertexCount.toLocaleString() : 'Unknown'}</b></div>
          <div>Animations: <b style="color:${m.isAnimated ? '#4ade80' : '#94a3b8'}">${m.animationCount} ${m.isAnimated ? '(Animated)' : '(Static)'}</b></div>
          <div>Materials / Tex: <b>${m.materialCount ?? '?'} mats · ${m.textureCount ?? '?'} tex</b></div>
          <div>PBR Workflow: <b>${this._esc(m.pbrType || 'Standard / Inspect')}</b></div>
          <div>Downloadable: <b style="color:${m.isDownloadable ? '#4ade80' : '#f87171'}">${m.isDownloadable ? 'YES' : 'NO'}</b></div>
        </div>

        <div style="padding:7px 9px;border-radius:8px;margin-bottom:7px;${this._licenseBadgeStyle(m.license?.tier)}">
          <div style="font-weight:900;font-size:10.5px">
            LICENCE VERIFICATION: ${this._esc(m.license?.fullName)} (${this._esc(m.license?.slug || 'unverified')})
            · Commercial Pipeline Safe: <b>${m.license?.commercialSafeForPipeline ? 'YES ✓' : 'NO ✕'}</b>
          </div>
          <div style="font-size:10px;margin-top:2px;opacity:0.95">${this._esc(m.license?.policySummary)}</div>
          <div style="font-size:9.5px;margin-top:4px;padding:4px 6px;border-radius:5px;background:rgba(0,0,0,0.35);color:#f1f5f9">
            <b>Required Attribution:</b> ${this._esc(audit?.attributionText || m.license?.attributionText)}
          </div>
        </div>

        <div style="font-size:10px;color:#cbd5e1;margin-bottom:7px">
          <b>Android Mobile Assessment (Score ${m.mobile?.score ?? '?'}/100):</b> ${this._mobileBadge(m.mobile?.tier)}
          · Formats: ${this._esc(glbText)} · ${this._esc(gltfText)}
          <div style="color:#94a3b8;margin-top:3px">${this._esc((m.mobile?.notes || []).join(' '))}</div>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <a href="${this._esc(m.viewerUrl)}" target="_blank" rel="noopener noreferrer" style="padding:6px 10px;border-radius:7px;background:#7c3aed;color:#fff;font-size:10.5px;font-weight:800;text-decoration:none">
            Open 3D Preview on Sketchfab ↗
          </a>
          <button type="button" disabled title="${this._esc(authReq?.supportedAuthMethods?.join(' / ') || 'OAuth2 required')}" style="padding:6px 10px;border-radius:7px;border:1px solid rgba(251,191,36,0.4);background:rgba(251,191,36,0.12);color:#fcd34d;font-size:10px;font-weight:800;cursor:not-allowed">
            Download Locked (OAuth2 &amp; Shortlist Approval Required)
          </button>
        </div>
      </div>
    `;
  }

  _renderCreditsTab() {
    const ph = this._registries?.polyhaven || { assets: [] };
    const sf = this._registries?.sketchfab || { assets: [], downloadWorkflowApproved: false };

    return `
      <!-- SOURCE 1: POLY HAVEN (SEPARATE ATTRIBUTION RECORD) -->
      <div style="padding:11px 12px;border-radius:11px;background:rgba(14,165,233,0.12);border:1px solid rgba(56,189,248,0.4);margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px">
          <div>
            <div style="font-size:13px;font-weight:900;color:#38bdf8">1. Powered by Poly Haven (CC0 Public Domain)</div>
            <div style="font-size:10.5px;color:#cbd5e1;margin-top:2px">
              PBR textures, outdoor HDRIs &amp; environment props via Poly Haven Public API. Registry: <code>/assets/polyhaven/manifest.json</code> (${ph.assets.length} approved).
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <a href="/phase1-test.html" target="_blank" rel="noopener noreferrer" style="padding:5px 10px;border-radius:7px;background:#16a34a;color:#fff;font-size:10px;font-weight:800;text-decoration:none">Phase 1 Test Lab ↗</a>
            <a href="https://polyhaven.com" target="_blank" rel="noopener noreferrer" style="padding:5px 10px;border-radius:7px;background:#0284c7;color:#fff;font-size:10px;font-weight:800;text-decoration:none">polyhaven.com ↗</a>
          </div>
        </div>
        <div style="font-size:10px;color:#94a3b8">
          ${ph.assets.length === 0
            ? 'Zero new API models promoted to live world yet (awaiting shortlist approval). Existing bundled Poly Haven PBR textures &amp; skies remain active.'
            : ph.assets.map((a) => `<div>• <b>${this._esc(a.name)}</b> (${this._esc(a.type)} · CC0)</div>`).join('')}
        </div>
      </div>

      <!-- SOURCE 2: SKETCHFAB (STRICTLY SEPARATE ATTRIBUTION RECORD) -->
      <div style="padding:11px 12px;border-radius:11px;background:rgba(147,51,234,0.13);border:1px solid rgba(192,132,252,0.42);margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px">
          <div>
            <div style="font-size:13px;font-weight:900;color:#d8b4fe">2. Sketchfab Data API v3 (Per-Model Creator Attribution)</div>
            <div style="font-size:10.5px;color:#cbd5e1;margin-top:2px">
              Vehicles, human characters, Lagos architecture &amp; street props. Registry: <code>/assets/sketchfab/manifest.json</code> (${sf.assets.length} approved · strictly separated from Poly Haven).
            </div>
          </div>
          <a href="https://sketchfab.com" target="_blank" rel="noopener noreferrer" style="padding:5px 10px;border-radius:7px;background:#7c3aed;color:#fff;font-size:10px;font-weight:800;text-decoration:none">sketchfab.com ↗</a>
        </div>
        <div style="padding:6px 8px;border-radius:7px;background:rgba(0,0,0,0.32);font-size:10px;color:#fcd34d;margin-bottom:6px">
          <b>Download API Gate:</b> ${sf.downloadWorkflowApproved ? 'Authorized OAuth2 Workflow Active' : 'DISABLED pending OAuth 2.0 authentication &amp; shortlist approval (public search &amp; licence inspection active).'}
        </div>
        <div style="font-size:10px;color:#94a3b8">
          ${sf.assets.length === 0
            ? 'Zero Sketchfab models downloaded into the live world yet. Non-commercial (CC BY-NC*) and Editorial licences are automatically excluded from commercial collections.'
            : sf.assets.map((a) => `<div>• ${this._esc(a.attributionText)}</div>`).join('')}
        </div>
      </div>

      <div style="font-size:10px;color:#94a3b8;line-height:1.5">
        <b>Existing Bundled CC0 Credits:</b> Quaternius Universal Character Pack (CC0) · Kenney Car &amp; Urban Kits (CC0) · Three.js &amp; cannon-es.
      </div>
    `;
  }

  _renderDiscoverTab() {
    const srcBtn = (id, label, color) => `
      <button type="button" data-asset-src="${id}" style="
        padding:5px 10px;border-radius:7px;border:1px solid ${this._source === id ? color : 'rgba(255,255,255,0.14)'};
        background:${this._source === id ? `${color}33` : 'rgba(255,255,255,0.04)'};
        color:${this._source === id ? '#fff' : '#94a3b8'};font-size:10.5px;font-weight:800;cursor:pointer;
      ">${label}</button>
    `;

    // Build preset options for Sketchfab from live server meta (with immediate fallback list)
    const fallbackPresets = [
      { id: 'minibus', group: 'vehicles', label: 'Minibus (Danfo / Hiace)' },
      { id: 'city_bus', group: 'vehicles', label: 'City Bus (BRT)' },
      { id: 'three_wheeler', group: 'vehicles', label: 'Three-Wheeler (Keke Napep)' },
      { id: 'motorcycle', group: 'vehicles', label: 'Motorcycle (Okada)' },
      { id: 'sedan', group: 'vehicles', label: 'Sedan' },
      { id: 'suv', group: 'vehicles', label: 'SUV' },
      { id: 'police_vehicle', group: 'vehicles', label: 'Police Vehicle' },
      { id: 'delivery_truck', group: 'vehicles', label: 'Delivery Truck' },
      { id: 'african_male', group: 'characters', label: 'African Male Character' },
      { id: 'african_female', group: 'characters', label: 'African Female Character' },
      { id: 'pedestrian', group: 'characters', label: 'Pedestrian' },
      { id: 'street_vendor', group: 'characters', label: 'Street Vendor' },
      { id: 'police_officer', group: 'characters', label: 'Police Officer' },
      { id: 'security_guard', group: 'characters', label: 'Security Guard' },
      { id: 'rigged_human', group: 'characters', label: 'Rigged Human' },
      { id: 'animated_character', group: 'characters', label: 'Animated Character' },
      { id: 'african_residential', group: 'architecture', label: 'African Residential Building' },
      { id: 'apartment_building', group: 'architecture', label: 'Apartment Building' },
      { id: 'commercial_building', group: 'architecture', label: 'Commercial Building' },
      { id: 'market_building', group: 'architecture', label: 'Market Building' },
      { id: 'shop_facade', group: 'architecture', label: 'Shop Facade' },
      { id: 'modern_office', group: 'architecture', label: 'Modern Office Building' },
      { id: 'electricity_generator', group: 'street_props', label: 'Electricity Generator' },
      { id: 'water_tank', group: 'street_props', label: 'Water Tank' },
      { id: 'electricity_pole', group: 'street_props', label: 'Electricity Pole' },
      { id: 'roadside_kiosk', group: 'street_props', label: 'Roadside Kiosk' },
      { id: 'market_stall', group: 'street_props', label: 'Market Stall' },
      { id: 'street_furniture', group: 'street_props', label: 'Street Furniture' },
      { id: 'traffic_signs', group: 'street_props', label: 'Traffic Signs' },
    ];
    const allPresets = this._sfMeta?.presets || fallbackPresets;
    const filteredPresets = this._sfGroup ? allPresets.filter((p) => p.group === this._sfGroup) : allPresets;

    const showSf = this._source === 'sketchfab' || this._source === 'all';
    const showPh = this._source === 'polyhaven' || this._source === 'all';

    const sfControlsHtml = showSf ? `
      <div style="padding:8px;border-radius:9px;background:rgba(147,51,234,0.09);border:1px solid rgba(192,132,252,0.28);margin-bottom:8px">
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;align-items:center">
          <span style="font-size:10px;font-weight:900;color:#d8b4fe">SKETCHFAB PRESETS:</span>
          <select id="sf-group-sel" style="padding:5px 7px;border-radius:7px;background:#1e1b4b;color:#fff;border:1px solid rgba(192,132,252,0.35);font-size:10.5px">
            <option value="vehicles" ${this._sfGroup === 'vehicles' ? 'selected' : ''}>Vehicles (8)</option>
            <option value="characters" ${this._sfGroup === 'characters' ? 'selected' : ''}>Characters (8)</option>
            <option value="architecture" ${this._sfGroup === 'architecture' ? 'selected' : ''}>Architecture (6)</option>
            <option value="street_props" ${this._sfGroup === 'street_props' ? 'selected' : ''}>Street Props (7)</option>
          </select>
          <select id="sf-preset-sel" style="flex:1;min-width:155px;padding:5px 7px;border-radius:7px;background:#1e293b;color:#fff;border:1px solid rgba(255,255,255,0.16);font-size:10.5px">
            <option value="">-- Custom Search --</option>
            ${filteredPresets.map((p) => `<option value="${this._esc(p.id)}" ${this._sfPreset === p.id ? 'selected' : ''}>${this._esc(p.label)}</option>`).join('')}
          </select>
          <select id="sf-cat-sel" style="padding:5px 7px;border-radius:7px;background:#1e293b;color:#fff;border:1px solid rgba(255,255,255,0.16);font-size:10.5px">
            <option value="" ${this._sfCategory === '' ? 'selected' : ''}>Category: Auto</option>
            <option value="cars-vehicles" ${this._sfCategory === 'cars-vehicles' ? 'selected' : ''}>Cars &amp; Vehicles</option>
            <option value="characters-creatures" ${this._sfCategory === 'characters-creatures' ? 'selected' : ''}>Characters</option>
            <option value="people" ${this._sfCategory === 'people' ? 'selected' : ''}>People</option>
            <option value="architecture" ${this._sfCategory === 'architecture' ? 'selected' : ''}>Architecture</option>
            <option value="furniture-home" ${this._sfCategory === 'furniture-home' ? 'selected' : ''}>Furniture &amp; Home</option>
            <option value="nature-plants" ${this._sfCategory === 'nature-plants' ? 'selected' : ''}>Nature &amp; Plants</option>
            <option value="places-travel" ${this._sfCategory === 'places-travel' ? 'selected' : ''}>Places &amp; Travel</option>
          </select>
          <select id="sf-maxfaces-sel" style="padding:5px 7px;border-radius:7px;background:#1e293b;color:#fff;border:1px solid rgba(255,255,255,0.16);font-size:10.5px">
            <option value="15000" ${this._sfMaxFaces === '15000' ? 'selected' : ''}>Low Poly ≤15k</option>
            <option value="40000" ${this._sfMaxFaces === '40000' ? 'selected' : ''}>Mobile ≤40k</option>
            <option value="80000" ${this._sfMaxFaces === '80000' ? 'selected' : ''}>Medium ≤80k</option>
            <option value="" ${this._sfMaxFaces === '' ? 'selected' : ''}>Any Polycount</option>
          </select>
          <select id="sf-license-sel" style="padding:5px 7px;border-radius:7px;background:#1e293b;color:#fff;border:1px solid rgba(255,255,255,0.16);font-size:10.5px">
            <option value="" ${this._sfLicense === '' ? 'selected' : ''}>Licence: Commercial Safe</option>
            <option value="cc0" ${this._sfLicense === 'cc0' ? 'selected' : ''}>CC0 Public Domain</option>
            <option value="by" ${this._sfLicense === 'by' ? 'selected' : ''}>CC Attribution (BY)</option>
            <option value="free-st" ${this._sfLicense === 'free-st' ? 'selected' : ''}>Free Standard</option>
          </select>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;font-size:10px;color:#cbd5e1;align-items:center">
          <label style="cursor:pointer"><input type="checkbox" id="sf-chk-dl" ${this._sfDownloadable ? 'checked' : ''} /> Downloadable</label>
          <label style="cursor:pointer"><input type="checkbox" id="sf-chk-comm" ${this._sfCommercialOnly ? 'checked' : ''} /> Commercial Only</label>
          <label style="cursor:pointer"><input type="checkbox" id="sf-chk-glb" ${this._sfGlbOnly ? 'checked' : ''} /> GLB/glTF</label>
          <label style="cursor:pointer"><input type="checkbox" id="sf-chk-anim" ${this._sfAnimated ? 'checked' : ''} /> Animated</label>
          <label style="cursor:pointer"><input type="checkbox" id="sf-chk-pbr" ${this._sfPbrOnly ? 'checked' : ''} /> PBR</label>
          <label style="cursor:pointer"><input type="checkbox" id="sf-chk-tex" ${this._sfHasTextures ? 'checked' : ''} /> Textured</label>
        </div>
      </div>
    ` : '';

    const phControlsHtml = showPh ? `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;align-items:center;padding:7px 8px;border-radius:8px;background:rgba(14,165,233,0.09);border:1px solid rgba(56,189,248,0.28)">
        <span style="font-size:10px;font-weight:900;color:#7dd3fc">POLY HAVEN (CC0):</span>
        <select id="ph-type-sel" style="padding:5px 7px;border-radius:7px;background:#1e293b;color:#fff;border:1px solid rgba(255,255,255,0.16);font-size:10.5px">
          <option value="models" ${this._phType === 'models' ? 'selected' : ''}>3D Models</option>
          <option value="textures" ${this._phType === 'textures' ? 'selected' : ''}>PBR Textures</option>
          <option value="hdris" ${this._phType === 'hdris' ? 'selected' : ''}>Outdoor HDRIs</option>
        </select>
        <select id="ph-preset-sel" style="padding:5px 7px;border-radius:7px;background:#1e293b;color:#fff;border:1px solid rgba(255,255,255,0.16);font-size:10.5px">
          <option value="lagos_urban" ${this._phPreset === 'lagos_urban' ? 'selected' : ''}>Lagos Urban</option>
          <option value="lagos_island" ${this._phPreset === 'lagos_island' ? 'selected' : ''}>Lagos Island</option>
          <option value="ikeja" ${this._phPreset === 'ikeja' ? 'selected' : ''}>Ikeja</option>
          <option value="victoria_island" ${this._phPreset === 'victoria_island' ? 'selected' : ''}>Victoria Island</option>
        </select>
      </div>
    ` : '';

    const cardsHtml = this._items.map((it) => {
      const isSf = it.source === 'sketchfab';
      const srcBadge = isSf
        ? `<span style="padding:1px 5px;border-radius:4px;background:#7c3aed;color:#fff;font-size:8.5px;font-weight:900">SKETCHFAB</span>`
        : `<span style="padding:1px 5px;border-radius:4px;background:#0284c7;color:#fff;font-size:8.5px;font-weight:900">POLY HAVEN</span>`;
      const animBadge = it.isAnimated
        ? `<span style="padding:1px 5px;border-radius:4px;background:rgba(16,185,129,0.22);color:#34d399;font-size:8.5px;font-weight:800">ANIM (${it.animationCount})</span>`
        : '';
      const dlBadge = it.isDownloadable
        ? `<span style="padding:1px 5px;border-radius:4px;background:rgba(56,189,248,0.16);color:#7dd3fc;font-size:8.5px;font-weight:800">${it.glbAvailable ? 'GLB ✓' : (it.gltfAvailable ? 'glTF ✓' : 'DL ✓')}</span>`
        : `<span style="padding:1px 5px;border-radius:4px;background:rgba(239,68,68,0.2);color:#fca5a5;font-size:8.5px;font-weight:800">NO DL</span>`;

      return `
        <div style="border-radius:10px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.12);overflow:hidden;display:flex;flex-direction:column">
          <div style="position:relative;height:94px;background:#0b1120">
            ${it.thumbnailUrl
              ? `<img src="${this._esc(it.thumbnailUrl)}" alt="${this._esc(it.name)}" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block" />`
              : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#475569;font-size:10px">No Preview</div>`}
            <div style="position:absolute;top:5px;left:5px;display:flex;gap:4px">${srcBadge}${animBadge}</div>
            <div style="position:absolute;bottom:5px;right:5px">${this._mobileBadge(it.mobileTier)}</div>
          </div>
          <div style="padding:7px 8px;flex:1;display:flex;flex-direction:column;gap:4px">
            <div style="font-size:11px;font-weight:800;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${this._esc(it.name)}">${this._esc(it.name)}</div>
            <div style="font-size:9.5px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">by ${this._esc(it.creatorName)}</div>
            <div style="font-size:9.5px;color:#cbd5e1">
              ${it.polycount != null ? `${it.polycount.toLocaleString()} tris` : this._esc(it.assetType || '3D')}
              ${it.estimatedSizeMB != null ? ` · ${it.estimatedSizeMB} MB` : ''}
            </div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;align-items:center">
              <span style="padding:1px 5px;border-radius:4px;font-size:8.5px;font-weight:800;${this._licenseBadgeStyle(it.licenseTier)}">${this._esc(it.licenseLabel)}</span>
              ${dlBadge}
            </div>
            <div style="margin-top:auto;padding-top:4px;display:grid;grid-template-columns:1fr auto;gap:5px">
              <button type="button" data-inspect-src="${this._esc(it.source)}" data-inspect-uid="${this._esc(it.uid)}" style="padding:5px 6px;border-radius:6px;border:none;background:${isSf ? 'rgba(168,85,247,0.28)' : 'rgba(56,189,248,0.24)'};color:${isSf ? '#e9d5ff' : '#bae6fd'};font-size:9.5px;font-weight:800;cursor:pointer">Inspect</button>
              <a href="${this._esc(it.previewUrl)}" target="_blank" rel="noopener noreferrer" style="padding:5px 7px;border-radius:6px;background:rgba(255,255,255,0.08);color:#e2e8f0;font-size:9.5px;font-weight:800;text-decoration:none" title="Open live 3D preview">3D ↗</a>
            </div>
          </div>
        </div>
      `;
    }).join('');

    const excludedNote = this._sfExcluded && this._sfExcluded.nonCommercialOrUnverified > 0
      ? ` · ${this._sfExcluded.nonCommercialOrUnverified} non-commercial/unverified filtered out`
      : '';

    return `
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px">
        ${srcBtn('sketchfab', 'Sketchfab (Data API v3)', '#a855f7')}
        ${srcBtn('polyhaven', 'Poly Haven (CC0)', '#38bdf8')}
        ${srcBtn('all', 'Unified (Both Sources)', '#22c55e')}
        <div style="flex:1;min-width:160px;display:flex;gap:5px">
          <input id="ph-q-input" value="${this._esc(this._query)}" placeholder="Search Lagos models (danfo, keke, generator, palm...)" style="flex:1;padding:6px 8px;border-radius:7px;background:#0f172a;color:#fff;border:1px solid rgba(255,255,255,0.16);font-size:11px" />
          <button type="button" id="ph-search-btn" style="padding:6px 12px;border-radius:7px;border:none;background:#0284c7;color:#fff;font-weight:800;font-size:11px;cursor:pointer">Search</button>
        </div>
      </div>

      ${sfControlsHtml}
      ${phControlsHtml}
      ${this._renderInspector()}

      ${this._errors.length ? `<div style="padding:9px;border-radius:8px;background:rgba(239,68,68,0.16);color:#fca5a5;font-size:10.5px;margin-bottom:8px">${this._esc(this._errors.join(' | '))}</div>` : ''}

      ${this._loading
        ? `<div style="padding:22px;text-align:center;color:#38bdf8;font-size:12px">Querying live asset API (${this._esc(this._source.toUpperCase())})...</div>`
        : this._items.length === 0
          ? `<div style="padding:20px;text-align:center;color:#94a3b8;font-size:11.5px">No commercial-safe models matched these filters. Try widening Max Polygons or selecting another Lagos preset.</div>`
          : `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(178px,1fr));gap:9px;max-height:330px;overflow-y:auto;padding-right:3px">${cardsHtml}</div>`}

      <div style="margin-top:9px;font-size:10px;color:#94a3b8;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
        <span>Powered by Poly Haven (CC0) &amp; Sketchfab Data API v3 · Showing ${this._counts.total} (SF: ${this._counts.sketchfab}, PH: ${this._counts.polyhaven})${this._esc(excludedNote)}</span>
        ${showSf && this._sfPagination ? `
          <div style="display:flex;gap:5px">
            <button type="button" id="sf-prev-page" ${this._sfPagination.hasPrevious ? '' : 'disabled'} style="padding:3px 8px;border-radius:6px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.06);color:#e2e8f0;font-size:10px;cursor:${this._sfPagination.hasPrevious ? 'pointer' : 'not-allowed'};opacity:${this._sfPagination.hasPrevious ? 1 : 0.4}">← Prev</button>
            <button type="button" id="sf-next-page" ${this._sfPagination.hasNext ? '' : 'disabled'} style="padding:3px 8px;border-radius:6px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.06);color:#e2e8f0;font-size:10px;cursor:${this._sfPagination.hasNext ? 'pointer' : 'not-allowed'};opacity:${this._sfPagination.hasNext ? 1 : 0.4}">Next →</button>
          </div>
        ` : ''}
      </div>
    `;
  }

  _render() {
    const tabBtn = (id, label) => `
      <button type="button" data-ph-tab="${id}" style="
        padding:6px 12px;border-radius:8px;border:1px solid ${this._tab === id ? '#38bdf8' : 'rgba(255,255,255,0.14)'};
        background:${this._tab === id ? 'rgba(56,189,248,0.22)' : 'rgba(255,255,255,0.05)'};
        color:${this._tab === id ? '#e0f2fe' : '#94a3b8'};font-size:11px;font-weight:800;cursor:pointer;
      ">${label}</button>
    `;

    this._el.innerHTML = `
      <div style="
        width:820px;max-width:97vw;max-height:94vh;overflow-y:auto;
        border-radius:16px;background:rgba(10,15,28,0.97);
        border:1.5px solid rgba(56,189,248,0.38);
        box-shadow:0 24px 64px rgba(0,0,0,0.88);padding:14px 16px;color:#fff;
      ">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <div>
            <div style="font-size:14.5px;font-weight:900;letter-spacing:0.4px;color:#facc15">NAIJA OPEN WORLD · UNIFIED ASSET PIPELINE &amp; CREDITS</div>
            <div style="font-size:10.5px;color:#94a3b8">Powered by Poly Haven (CC0) · Sketchfab Data API v3 · Separate Attribution Registries · Zero Runtime Auto-Downloads</div>
          </div>
          <button type="button" id="ph-modal-close" style="background:rgba(255,255,255,0.1);border:none;color:#fff;border-radius:8px;padding:5px 10px;font-weight:900;cursor:pointer">✕</button>
        </div>

        <div style="display:flex;gap:8px;margin-bottom:11px;flex-wrap:wrap">
          ${tabBtn('credits', 'Settings & Separate Credits')}
          ${tabBtn('discover', 'Unified Asset Browser (Poly Haven + Sketchfab)')}
        </div>

        ${this._tab === 'credits' ? this._renderCreditsTab() : this._renderDiscoverTab()}
      </div>
    `;

    this._bindEvents();
  }

  _bindEvents() {
    this._el.querySelector('#ph-modal-close')?.addEventListener('click', () => this.close());

    this._el.querySelectorAll('[data-ph-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        this._tab = b.dataset.phTab;
        this._render();
        if (this._tab === 'discover' && this._items.length === 0) this._runDiscover();
      });
    });

    this._el.querySelectorAll('[data-asset-src]').forEach((b) => {
      b.addEventListener('click', () => {
        this._source = b.dataset.assetSrc;
        this._runDiscover();
      });
    });

    this._el.querySelector('#ph-search-btn')?.addEventListener('click', () => {
      this._query = this._el.querySelector('#ph-q-input')?.value?.trim() || '';
      this._runDiscover();
    });
    this._el.querySelector('#ph-q-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        this._query = e.target.value?.trim() || '';
        this._runDiscover();
      }
    });

    // Poly Haven controls
    this._el.querySelector('#ph-type-sel')?.addEventListener('change', (e) => {
      this._phType = e.target.value;
      this._runDiscover();
    });
    this._el.querySelector('#ph-preset-sel')?.addEventListener('change', (e) => {
      this._phPreset = e.target.value;
      this._runDiscover();
    });

    // Sketchfab controls
    this._el.querySelector('#sf-group-sel')?.addEventListener('change', (e) => {
      this._sfGroup = e.target.value;
      const firstByGroup = {
        vehicles: 'minibus',
        characters: 'african_male',
        architecture: 'african_residential',
        street_props: 'electricity_generator',
      };
      this._sfPreset = firstByGroup[this._sfGroup] || '';
      this._query = '';
      this._runDiscover();
    });
    this._el.querySelector('#sf-preset-sel')?.addEventListener('change', (e) => {
      this._sfPreset = e.target.value;
      if (this._sfPreset) this._query = '';
      this._runDiscover();
    });
    this._el.querySelector('#sf-cat-sel')?.addEventListener('change', (e) => {
      this._sfCategory = e.target.value;
      this._runDiscover();
    });
    this._el.querySelector('#sf-maxfaces-sel')?.addEventListener('change', (e) => {
      this._sfMaxFaces = e.target.value;
      this._runDiscover();
    });
    this._el.querySelector('#sf-license-sel')?.addEventListener('change', (e) => {
      this._sfLicense = e.target.value;
      this._runDiscover();
    });

    const bindChk = (sel, key) => {
      this._el.querySelector(sel)?.addEventListener('change', (e) => {
        this[key] = e.target.checked;
        this._runDiscover();
      });
    };
    bindChk('#sf-chk-dl', '_sfDownloadable');
    bindChk('#sf-chk-comm', '_sfCommercialOnly');
    bindChk('#sf-chk-glb', '_sfGlbOnly');
    bindChk('#sf-chk-anim', '_sfAnimated');
    bindChk('#sf-chk-pbr', '_sfPbrOnly');
    bindChk('#sf-chk-tex', '_sfHasTextures');

    // Pagination
    this._el.querySelector('#sf-prev-page')?.addEventListener('click', () => {
      if (!this._sfPagination?.cursors?.previous) return;
      this._sfCursor = this._sfPagination.cursors.previous;
      this._runDiscover({ keepCursor: true });
    });
    this._el.querySelector('#sf-next-page')?.addEventListener('click', () => {
      if (!this._sfPagination?.cursors?.next) return;
      this._sfCursor = this._sfPagination.cursors.next;
      this._runDiscover({ keepCursor: true });
    });

    // Inspectors
    this._el.querySelectorAll('[data-inspect-uid]').forEach((b) => {
      b.addEventListener('click', () => this._inspectItem(b.dataset.inspectSrc, b.dataset.inspectUid));
    });
    this._el.querySelector('[data-ph-close-inspect]')?.addEventListener('click', () => {
      this._selectedInspect = null;
      this._render();
    });
  }
}
