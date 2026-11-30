import * as THREE from 'three';
import assets from '../../core/AssetManager.js';
import {
  batchStaticMeshes261,
  remapAtlasUVs261,
  prepareMobileLambertTwins261,
} from '../systems/VertexBatcher261.js';

/**
 * NigerianBuildingSystem261.js (Phase 2.6.1 — Occlusion-Culled Hysteresis-LOD 19 Lagos Buildings)
 * ---------------------------------------------------------------------------
 * Preserves ALL 19 authentic Lagos buildings, 10-signboard atlas, and 6-shutter
 * atlas from Phase 2.6 while cutting building draw calls by ~50% and preventing
 * camera-movement LOD thrashing:
 *
 *  1. Separates the 4 Backstreet Residential Compounds (`z = -53`) into their own
 *     occludable spatial cluster (`North_Backstreet`): automatically occluded
 *     whenever the camera is on the main Ojuelegba/Mushin corridor (`z > -16` &
 *     `y < 11.5`) behind the North commercial row!
 *  2. Uses `splitByShadowCaster: false` + `collapseVertexColorTiers: true` on
 *     building trim geometry -> halves draw calls per cluster (~6–7 draws vs ~14!).
 *  3. Manual Hysteresis LOD (`±5m` deadband between upgrade/downgrade thresholds)
 *     prevents expensive LOD popping & shadow-pass churn while moving the camera!
 *  4. Bounding-sphere frustum culling per cluster skips behind-camera clusters.
 */

const SIGN_SPECS_261 = [
  ['ALHAJI MUSA PHARMACY', 'WHOLESALE & CHEMIST · YABA', '#0f4c35', '#ffffff', '#fde047'],
  ['MAMA NKECHI BUKA', 'JOLLOF · AMALA · PEPPER SOUP', '#991b1b', '#ffffff', '#fde047'],
  ['CHUKWUMA ELECTRONICS', 'SOLAR · INVERTERS · TV SALES', '#1e3a8a', '#ffffff', '#38bdf8'],
  ['BABA TUNDES BARBING', 'CLASSIC CUTS & SALON · AC', '#18181b', '#facc15', '#22c55e'],
  ['OJUELEGBA SUPERMART', 'PROVISIONS · COLD DRINKS · POS', '#047857', '#ffffff', '#fef08a'],
  ['ADEBAYO CHAMBERS', 'SOLICITORS & ESTATE SURVEYORS', '#1e293b', '#f8fafc', '#fbbf24'],
  ['MUSHIN TEXTILE PLAZA', 'ANKARA · LACE · GUINEA BROCADE', '#7c2d12', '#ffffff', '#fde047'],
  ['SURULERE DIAGNOSTICS', 'LABORATORY & CLINIC · 24 HRS', '#0c4a6e', '#ffffff', '#34d399'],
  ['EMEKAS PHONE VILLAGE', 'REPAIRS · ACCESSORIES · SIMS', '#111827', '#facc15', '#f97316'],
  ['BLESSED GRACE BAKERY', 'AGEGE BREAD · MEAT PIE · CAKE', '#7f1d1d', '#fef3c7', '#fbbf24'],
];

function makeSignboardAtlasTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');
  const cw = 512;
  const ch = 204;

  SIGN_SPECS_261.forEach(([title, sub, bg, fg, accent], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const ox = col * cw;
    const oy = row * ch;

    ctx.fillStyle = bg;
    ctx.fillRect(ox, oy, cw, ch);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 7;
    ctx.strokeRect(ox + 10, oy + 10, cw - 20, ch - 20);

    const grad = ctx.createLinearGradient(ox, oy, ox, oy + ch);
    grad.addColorStop(0, 'rgba(255,255,255,0.09)');
    grad.addColorStop(0.75, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(20,14,10,0.34)');
    ctx.fillStyle = grad;
    ctx.fillRect(ox, oy, cw, ch);

    ctx.fillStyle = fg;
    ctx.font = '900 32px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, ox + cw / 2, oy + 92);

    ctx.fillStyle = accent;
    ctx.font = 'bold 19px Inter, Arial, sans-serif';
    ctx.fillText(sub, ox + cw / 2, oy + 142);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeShopfrontAtlasTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const cw = 170;
  const ch = 256;

  const shutterCols = ['#2f5276', '#2b5c43', '#4f575f'];
  shutterCols.forEach((base, col) => {
    const ox = col * cw;
    ctx.fillStyle = base;
    ctx.fillRect(ox, 0, cw, ch);
    for (let y = 0; y < ch; y += 12) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(ox, y, cw, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(ox, y + 4, cw, 2);
    }
    const dust = ctx.createLinearGradient(ox, ch - 60, ox, ch);
    dust.addColorStop(0, 'rgba(72,54,38,0)');
    dust.addColorStop(1, 'rgba(64,48,34,0.45)');
    ctx.fillStyle = dust;
    ctx.fillRect(ox, ch - 60, cw, 60);
  });

  const awningCols = ['#b91c1c', '#15803d', '#1d4ed8'];
  awningCols.forEach((stripeA, col) => {
    const ox = col * cw;
    for (let x = 0; x < cw; x += 22) {
      ctx.fillStyle = Math.floor(x / 22) % 2 === 0 ? stripeA : '#f3efe6';
      ctx.fillRect(ox + x, ch, Math.min(22, cw - x), ch);
    }
    ctx.fillStyle = 'rgba(20,16,12,0.18)';
    ctx.fillRect(ox, ch * 2 - 44, cw, 44);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignBoxGeo(w, h, d, signIndex) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const col = signIndex % 2;
  const row = Math.floor(signIndex / 2);
  const pad = 0.004;
  const u0 = col * 0.5 + pad;
  const u1 = (col + 1) * 0.5 - pad;
  const v1 = 1.0 - (row * 204) / 1024 - pad;
  const v0 = 1.0 - ((row + 1) * 204) / 1024 + pad;
  return remapAtlasUVs261(geo, u0, v0, u1, v1);
}

function makeShopfrontAtlasBoxGeo(w, h, d, isAwning, variantIdx) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const col = variantIdx % 3;
  const pad = 0.008;
  const u0 = (col * 170) / 512 + pad;
  const u1 = ((col + 1) * 170) / 512 - pad;
  const v0 = isAwning ? pad : 0.5 + pad;
  const v1 = isAwning ? 0.5 - pad : 1.0 - pad;
  return remapAtlasUVs261(geo, u0, v0, u1, v1);
}

export default class NigerianBuildingSystem261 {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'phase261_nigerian_buildings';
    scene.add(this.group);

    this.clusters = [];
    this._ownedDisposables = [];
    this.lodCounts = { lod0: 0, lod1: 0, lod2: 0, occluded: 0 };
    this._d1 = 52;
    this._d2 = 90;

    // Zero-GC scratch frustum & bounding sphere
    this._frustum = new THREE.Frustum();
    this._projMatrix = new THREE.Matrix4();
  }

  async build() {
    const [plasterCream, plasterOchre, plasterTerracotta, facadeBlue, roofZinc, roofRust] = await Promise.all([
      assets.createPolyHavenPBRMaterial('yellow_plaster_02', { repeatX: 2.2, repeatY: 1.8, roughness: 0.90 }),
      assets.createPolyHavenPBRMaterial('yellow_plaster_02', { repeatX: 2.2, repeatY: 1.8, roughness: 0.91 }),
      assets.createPolyHavenPBRMaterial('yellow_plaster_02', { repeatX: 2.2, repeatY: 1.8, roughness: 0.91 }),
      assets.createPolyHavenPBRMaterial('concrete_tile_facade', { repeatX: 2.4, repeatY: 2.0, roughness: 0.86 }),
      assets.createPolyHavenPBRMaterial('corrugated_iron', { repeatX: 3.2, repeatY: 2.2, roughness: 0.60, metalness: 0.56 }),
      assets.createPolyHavenPBRMaterial('corrugated_iron', { repeatX: 3.2, repeatY: 2.2, roughness: 0.78, metalness: 0.42 }),
    ]);

    plasterCream.color.set('#e5dbc7');
    plasterOchre.color.set('#d5ae6d');
    plasterTerracotta.color.set('#bd795c');
    facadeBlue.color.set('#8ca9c4');
    roofZinc.color.set('#b6bcc2');
    roofRust.color.set('#905d40');

    const signAtlasTex = makeSignboardAtlasTexture();
    const signAtlasMat = new THREE.MeshStandardMaterial({ map: signAtlasTex, roughness: 0.64, name: 'sign_atlas261' });
    const shopAtlasTex = makeShopfrontAtlasTexture();
    const shopAtlasMat = new THREE.MeshStandardMaterial({ map: shopAtlasTex, roughness: 0.72, metalness: 0.22, name: 'shop_atlas261' });

    this._mats = {
      plasters: [plasterCream, plasterOchre, plasterTerracotta, facadeBlue],
      roofZinc,
      roofRust,
      signAtlasMat,
      shopAtlasMat,
      concreteTrim: new THREE.MeshStandardMaterial({ color: '#c4bdb0', roughness: 0.90 }),
      plinthDirty: new THREE.MeshStandardMaterial({ color: '#6b665d', roughness: 0.95 }),
      balconyRail: new THREE.MeshStandardMaterial({ color: '#272c32', roughness: 0.52, metalness: 0.65 }),
      gateGreen: new THREE.MeshStandardMaterial({ color: '#1b4733', roughness: 0.50, metalness: 0.58 }),
      glassDark: new THREE.MeshStandardMaterial({ color: '#1a2d3d', roughness: 0.14, metalness: 0.58 }),
      glassWarmLit: new THREE.MeshStandardMaterial({ color: '#d49a4c', roughness: 0.32, metalness: 0.18 }),
      shopInterior: new THREE.MeshStandardMaterial({ color: '#8f6532', roughness: 0.85 }),
      windowFrame: new THREE.MeshStandardMaterial({ color: '#e2dcd2', roughness: 0.72 }),
      gpTankBlue: new THREE.MeshStandardMaterial({ color: '#155db8', roughness: 0.36, metalness: 0.08 }),
      gpTankBlack: new THREE.MeshStandardMaterial({ color: '#1f2428', roughness: 0.40, metalness: 0.10 }),
      pvcPipe: new THREE.MeshStandardMaterial({ color: '#d4d6d8', roughness: 0.58 }),
      acBody: new THREE.MeshStandardMaterial({ color: '#e4e2dc', roughness: 0.64 }),
      acGrill: new THREE.MeshStandardMaterial({ color: '#25292e', roughness: 0.65, metalness: 0.45 }),
      meterBox: new THREE.MeshStandardMaterial({ color: '#3d454c', roughness: 0.55, metalness: 0.45 }),
      dishGrey: new THREE.MeshStandardMaterial({ color: '#cfd3d8', roughness: 0.46, metalness: 0.35 }),
      lampGlobe: new THREE.MeshStandardMaterial({ color: '#fff3cf', roughness: 0.35 }),
    };

    this._ownedDisposables.push(
      signAtlasTex, signAtlasMat, shopAtlasTex, shopAtlasMat,
      this._mats.concreteTrim, this._mats.plinthDirty, this._mats.balconyRail,
      this._mats.gateGreen, this._mats.glassDark, this._mats.glassWarmLit,
      this._mats.shopInterior, this._mats.windowFrame,
      this._mats.gpTankBlue, this._mats.gpTankBlack, this._mats.pvcPipe,
      this._mats.acBody, this._mats.acGrill, this._mats.meterBox,
      this._mats.dishGrey, this._mats.lampGlobe
    );

    // ALL 19 Authentic Lagos Mainland Buildings preserved!
    const specs = [
      // NORTH ROW — Yaba Commercial Strip
      { x: -64, z: -21, w: 12.5, d: 10, floors: 2, type: 'shop_flat', plaster: 0, sign: 0, rotY: 0, roof: 'pitched', tank: 'blue', awning: 0, cluster: 'NW_Yaba' },
      { x: -49, z: -21, w: 13.5, d: 10.5, floors: 3, type: 'plaza', plaster: 3, sign: 2, rotY: 0, roof: 'parapet', tank: 'black', awning: 2, cluster: 'NW_Yaba' },
      { x: -34, z: -20.5, w: 11.5, d: 9.8, floors: 2, type: 'shop_flat', plaster: 1, sign: 1, rotY: 0, roof: 'pitched', tank: 'blue', awning: 1, cluster: 'NW_Yaba' },
      { x: -11.5, z: -21, w: 9.5, d: 9.2, floors: 2, type: 'shop_flat', plaster: 2, sign: 4, rotY: 0, roof: 'pitched', tank: 'blue', awning: 0, cluster: 'NW_Yaba' },
      { x: 15, z: -21, w: 13.0, d: 10.2, floors: 3, type: 'plaza', plaster: 0, sign: 5, rotY: 0, roof: 'parapet', tank: 'blue', awning: 2, cluster: 'NE_Commercial' },
      { x: 31, z: -21, w: 12.5, d: 10.0, floors: 2, type: 'shop_flat', plaster: 1, sign: 6, rotY: 0, roof: 'pitched', tank: 'black', awning: 1, cluster: 'NE_Commercial' },
      { x: 47, z: -21, w: 13.5, d: 10.5, floors: 3, type: 'office', plaster: 3, sign: 7, rotY: 0, roof: 'parapet', tank: 'blue', awning: 0, cluster: 'NE_Commercial' },
      { x: 64, z: -21, w: 12.5, d: 10.0, floors: 2, type: 'shop_flat', plaster: 2, sign: 8, rotY: 0, roof: 'pitched', tank: 'blue', awning: 1, cluster: 'NE_Commercial' },

      // SOUTH ROW — Mushin Market & Ojuelegba Frontage
      { x: -63, z: 21, w: 13.0, d: 10.0, floors: 2, type: 'shop_flat', plaster: 1, sign: 3, rotY: Math.PI, roof: 'pitched', tank: 'blue', awning: 1, cluster: 'SW_Ojuelegba' },
      { x: -48, z: 21, w: 12.5, d: 10.2, floors: 3, type: 'plaza', plaster: 0, sign: 9, rotY: Math.PI, roof: 'parapet', tank: 'black', awning: 0, cluster: 'SW_Ojuelegba' },
      { x: -33.5, z: 20.5, w: 11.2, d: 9.6, floors: 2, type: 'shop_flat', plaster: 2, sign: 4, rotY: Math.PI, roof: 'pitched', tank: 'blue', awning: 2, cluster: 'SW_Ojuelegba' },
      { x: -11.5, z: 21, w: 9.5, d: 9.2, floors: 2, type: 'shop_flat', plaster: 2, sign: 1, rotY: Math.PI, roof: 'pitched', tank: 'blue', awning: 0, cluster: 'SW_Ojuelegba' },
      { x: 15.5, z: 22.5, w: 12.8, d: 10.0, floors: 3, type: 'plaza', plaster: 1, sign: 6, rotY: Math.PI, roof: 'parapet', tank: 'blue', awning: 1, cluster: 'SE_Mushin' },
      { x: 51, z: 21.5, w: 13.5, d: 10.2, floors: 2, type: 'shop_flat', plaster: 2, sign: 8, rotY: Math.PI, roof: 'pitched', tank: 'black', awning: 0, cluster: 'SE_Mushin' },
      { x: 66.5, z: 21.5, w: 12.5, d: 10.0, floors: 3, type: 'office', plaster: 0, sign: 5, rotY: Math.PI, roof: 'parapet', tank: 'blue', awning: 2, cluster: 'SE_Mushin' },

      // BACKSTREET RESIDENTIAL COMPOUNDS (Dedicated occludable cluster behind North row!)
      { x: -48, z: -53, w: 13.5, d: 10.0, floors: 2, type: 'compound', plaster: 1, sign: -1, rotY: 0, roof: 'pitched', tank: 'blue', compoundGate: true, cluster: 'North_Backstreet' },
      { x: -31, z: -53, w: 12.5, d: 9.5, floors: 1, type: 'face_me', plaster: 2, sign: -1, rotY: 0, roof: 'rust', tank: 'black', compoundGate: true, cluster: 'North_Backstreet' },
      { x: 18, z: -53, w: 13.5, d: 10.0, floors: 2, type: 'compound', plaster: 0, sign: -1, rotY: 0, roof: 'pitched', tank: 'blue', compoundGate: true, cluster: 'North_Backstreet' },
      { x: 37, z: -53, w: 12.5, d: 9.5, floors: 1, type: 'face_me', plaster: 2, sign: -1, rotY: 0, roof: 'rust', tank: 'blue', compoundGate: false, cluster: 'North_Backstreet' },
    ];

    const grouped = {
      NW_Yaba: [],
      NE_Commercial: [],
      SW_Ojuelegba: [],
      SE_Mushin: [],
      North_Backstreet: [],
    };
    for (const s of specs) grouped[s.cluster].push(s);

    for (const [cName, list] of Object.entries(grouped)) {
      if (list.length === 0) continue;
      let cx = 0; let cz = 0;
      for (const s of list) { cx += s.x; cz += s.z; }
      cx /= list.length; cz /= list.length;

      let maxR = 16;
      for (const s of list) {
        const d = Math.hypot(s.x - cx, s.z - cz) + Math.max(s.w, s.d) * 0.8 + 4;
        if (d > maxR) maxR = d;
      }

      const wrapper = new THREE.Group();
      wrapper.name = `phase261_cluster_${cName}`;
      wrapper.position.set(cx, 0, cz);

      const lod0Root = new THREE.Group();
      const lod1Root = new THREE.Group();
      const lod2Root = new THREE.Group();

      for (let i = 0; i < list.length; i++) {
        const spec = list[i];
        const b0 = this._buildBuildingTier(spec, 0, i);
        const b1 = this._buildBuildingTier(spec, 1, i);
        const b2 = this._buildBuildingTier(spec, 2, i);
        for (const b of [b0, b1, b2]) {
          b.position.set(spec.x - cx, 0, spec.z - cz);
          b.rotation.y = spec.rotY;
        }
        lod0Root.add(b0);
        lod1Root.add(b1);
        lod2Root.add(b2);
      }

      // Single-pass static batching: eliminates shadow/non-shadow material splits (~50% fewer building draws!)
      batchStaticMeshes261(lod0Root, { splitByShadowCaster: false, allowVertexColorBake: true, collapseVertexColorTiers: true });
      batchStaticMeshes261(lod1Root, { splitByShadowCaster: false, allowVertexColorBake: true, collapseVertexColorTiers: true });
      batchStaticMeshes261(lod2Root, { splitByShadowCaster: false, allowVertexColorBake: true, collapseVertexColorTiers: true });

      lod0Root.visible = true;
      lod1Root.visible = false;
      lod2Root.visible = false;
      wrapper.add(lod0Root, lod1Root, lod2Root);
      this.group.add(wrapper);

      this.clusters.push({
        name: cName,
        isBackstreet: cName === 'North_Backstreet',
        wrapper,
        levels: [lod0Root, lod1Root, lod2Root],
        curLevel: 0,
        count: list.length,
        sphere: new THREE.Sphere(new THREE.Vector3(cx, 5.5, cz), maxR),
      });
    }

    prepareMobileLambertTwins261(this.group, this._ownedDisposables);
  }

  _buildBuildingTier(spec, tier, idx) {
    const g = new THREE.Group();
    const { w, d, floors, type } = spec;
    const floorH = type === 'plaza' || type === 'office' ? 3.55 : 3.2;
    const totalH = floors * floorH;
    const wallMat = this._mats.plasters[spec.plaster % this._mats.plasters.length];
    const roofMat = spec.roof === 'rust' ? this._mats.roofRust : this._mats.roofZinc;
    const castMain = tier < 2;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, 0.42, d + 0.22), this._mats.plinthDirty);
    plinth.position.y = 0.21;
    plinth.receiveShadow = true;
    g.add(plinth);

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, totalH, d), wallMat);
    body.position.y = totalH / 2 + 0.34;
    body.castShadow = castMain;
    body.receiveShadow = true;
    g.add(body);

    if (tier <= 1) {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.46, totalH + 0.2, 0.46), this._mats.concreteTrim);
          pilaster.position.set(sx * (w / 2 - 0.08), totalH / 2 + 0.34, sz * (d / 2 - 0.08));
          g.add(pilaster);
        }
      }
    }

    const roofTopY = totalH + 0.34;
    if (spec.roof === 'parapet') {
      const parapetH = 0.78;
      for (const [px, pz, pw, pd] of [
        [0, d / 2 - 0.16, w + 0.24, 0.34],
        [0, -d / 2 + 0.16, w + 0.24, 0.34],
        [-w / 2 + 0.16, 0, 0.34, d],
        [w / 2 - 0.16, 0, 0.34, d],
      ]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(pw, parapetH, pd), this._mats.concreteTrim);
        wall.position.set(px, roofTopY + parapetH / 2, pz);
        wall.castShadow = castMain;
        g.add(wall);
      }
    } else {
      const pitchH = 1.65;
      const slopeLen = Math.hypot(d / 2 + 0.75, pitchH);
      const slopeAngle = Math.atan2(pitchH, d / 2 + 0.75);
      for (const dir of [-1, 1]) {
        const slope = new THREE.Mesh(new THREE.BoxGeometry(w + 0.85, 0.11, slopeLen), roofMat);
        slope.position.set(0, roofTopY + pitchH / 2 + 0.06, dir * (d / 4 + 0.14));
        slope.rotation.x = dir * slopeAngle;
        slope.castShadow = castMain;
        g.add(slope);
      }
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.92, 0.20, 0.28), this._mats.concreteTrim);
      ridge.position.set(0, roofTopY + pitchH + 0.08, 0);
      g.add(ridge);
      for (const sx of [-1, 1]) {
        const gable = new THREE.Mesh(new THREE.BoxGeometry(0.24, pitchH * 0.68, d * 0.56), wallMat);
        gable.position.set(sx * (w / 2 - 0.04), roofTopY + pitchH * 0.34, 0);
        g.add(gable);
      }
    }

    if (tier === 2) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, 0.24, d + 0.25), this._mats.concreteTrim);
      trim.position.y = roofTopY;
      g.add(trim);
      if (spec.sign >= 0) {
        const sign = new THREE.Mesh(makeSignBoxGeo(w * 0.66, 0.88, 0.14, spec.sign % 10), this._mats.signAtlasMat);
        sign.position.set(0, floorH + 0.86, d / 2 + 0.22);
        g.add(sign);
      }
      return g;
    }

    for (let f = 1; f <= floors; f++) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.26, d + 0.34), this._mats.concreteTrim);
      band.position.y = f * floorH + 0.32;
      g.add(band);
    }

    const isCommercial = type === 'shop_flat' || type === 'plaza' || type === 'office';
    if (isCommercial) {
      const bays = Math.max(2, Math.floor(w / 3.8));
      const baySpacing = (w - 1.4) / bays;
      for (let b = 0; b < bays; b++) {
        const bx = -((bays - 1) * baySpacing) / 2 + b * baySpacing;
        const isOpenShop = (b + idx) % 3 === 1;
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(baySpacing - 0.38, 0.22, 0.24), this._mats.concreteTrim);
        lintel.position.set(bx, 2.86, d / 2 + 0.08);
        g.add(lintel);

        if (isOpenShop) {
          const interior = new THREE.Mesh(new THREE.BoxGeometry(baySpacing - 0.56, 2.38, 0.16), this._mats.shopInterior);
          interior.position.set(bx, 1.56, d / 2 + 0.02);
          g.add(interior);
          const halfRoll = new THREE.Mesh(
            makeShopfrontAtlasBoxGeo(baySpacing - 0.54, 0.56, 0.18, false, (b + idx) % 3),
            this._mats.shopAtlasMat
          );
          halfRoll.position.set(bx, 2.52, d / 2 + 0.06);
          g.add(halfRoll);
          if (tier === 0) {
            const counter = new THREE.Mesh(new THREE.BoxGeometry(baySpacing - 0.72, 0.85, 0.28), this._mats.concreteTrim);
            counter.position.set(bx, 0.80, d / 2 + 0.08);
            g.add(counter);
          }
        } else {
          const shutter = new THREE.Mesh(
            makeShopfrontAtlasBoxGeo(baySpacing - 0.54, 2.42, 0.12, false, (b + idx) % 3),
            this._mats.shopAtlasMat
          );
          shutter.position.set(bx, 1.58, d / 2 + 0.05);
          g.add(shutter);
        }
      }

      const step = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.30, 1.65), this._mats.plinthDirty);
      step.position.set(0, 0.15, d / 2 + 0.82);
      step.receiveShadow = true;
      g.add(step);

      const canopy = new THREE.Mesh(
        makeShopfrontAtlasBoxGeo(w + 0.25, 0.09, 1.85, true, (spec.awning ?? idx) % 3),
        this._mats.shopAtlasMat
      );
      canopy.position.set(0, 3.16, d / 2 + 0.92);
      canopy.rotation.x = 0.17;
      g.add(canopy);

      if (tier === 0) {
        for (const px of [-w / 2 + 0.3, 0, w / 2 - 0.3]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.95, 6), this._mats.balconyRail);
          post.position.set(px, 1.62, d / 2 + 1.58);
          g.add(post);
        }
      }

      if (spec.sign >= 0) {
        const hasBalcony = floors >= 2;
        const signW = hasBalcony ? Math.min(w * 0.68, 8.2) : Math.min(w * 0.76, 8.8);
        const signY = hasBalcony ? floorH + 0.88 : floorH + 0.36;
        const signZ = hasBalcony ? d / 2 + 1.50 : d / 2 + 0.22;
        const signBoard = new THREE.Mesh(
          makeSignBoxGeo(signW, 0.94, 0.12, spec.sign % 10),
          this._mats.signAtlasMat
        );
        signBoard.position.set(0, signY, signZ);
        g.add(signBoard);
      }
    } else {
      const veranda = new THREE.Mesh(new THREE.BoxGeometry(w, 0.34, 1.95), this._mats.plinthDirty);
      veranda.position.set(0, 0.17, d / 2 + 0.96);
      g.add(veranda);
      for (const vx of [-w * 0.42, -w * 0.14, w * 0.14, w * 0.42]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, floorH, 0.24), this._mats.concreteTrim);
        col.position.set(vx, floorH / 2 + 0.30, d / 2 + 1.72);
        g.add(col);
      }
      const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.10, 2.1), roofMat);
      porchRoof.position.set(0, floorH + 0.26, d / 2 + 1.0);
      porchRoof.rotation.x = 0.12;
      g.add(porchRoof);

      if (spec.compoundGate && tier === 0) {
        const gateZ = d / 2 + 3.45;
        for (const sx of [-1, 1]) {
          const wallSeg = new THREE.Mesh(new THREE.BoxGeometry(w * 0.34, 2.25, 0.28), wallMat);
          wallSeg.position.set(sx * (w * 0.35), 1.12, gateZ);
          wallSeg.castShadow = true;
          g.add(wallSeg);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.34 + 0.12, 0.12, 0.36), this._mats.concreteTrim);
          cap.position.set(sx * (w * 0.35), 2.30, gateZ);
          g.add(cap);
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 2.65, 0.46), this._mats.concreteTrim);
          pillar.position.set(sx * 1.95, 1.32, gateZ);
          g.add(pillar);
          const globe = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 5), this._mats.lampGlobe);
          globe.position.set(sx * 1.95, 2.78, gateZ);
          g.add(globe);
        }
        const gateLeaf = new THREE.Mesh(new THREE.BoxGeometry(3.45, 2.15, 0.10), this._mats.gateGreen);
        gateLeaf.position.set(0, 1.14, gateZ);
        g.add(gateLeaf);
        const gateBar = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.12, 0.14), this._mats.balconyRail);
        gateBar.position.set(0, 2.26, gateZ);
        g.add(gateBar);
      }
    }

    const startFloor = isCommercial ? 1 : 0;
    const winCount = Math.max(2, Math.floor(w / 3.1));
    const winSpan = (w - 2.0) / Math.max(1, winCount - 1);

    for (let f = startFloor; f < floors; f++) {
      const fy = f * floorH + 1.85;
      if (f >= 1) {
        const balW = w * 0.72;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(balW, 0.22, 1.48), this._mats.concreteTrim);
        slab.position.set(0, f * floorH + 0.34, d / 2 + 0.74);
        g.add(slab);

        const railTop = new THREE.Mesh(new THREE.BoxGeometry(balW, 0.07, 0.08), this._mats.balconyRail);
        railTop.position.set(0, f * floorH + 1.32, d / 2 + 1.42);
        g.add(railTop);
        const railMid = new THREE.Mesh(new THREE.BoxGeometry(balW, 0.05, 0.06), this._mats.balconyRail);
        railMid.position.set(0, f * floorH + 0.84, d / 2 + 1.42);
        g.add(railMid);

        const postCount = tier === 0 ? 5 : 3;
        for (let p = 0; p < postCount; p++) {
          const px = -balW / 2 + 0.12 + (p / (postCount - 1)) * (balW - 0.24);
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.94, 0.05), this._mats.balconyRail);
          post.position.set(px, f * floorH + 0.85, d / 2 + 1.42);
          g.add(post);
        }
        for (const sx of [-1, 1]) {
          const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 1.42), this._mats.balconyRail);
          sideRail.position.set(sx * (balW / 2 - 0.04), f * floorH + 1.32, d / 2 + 0.72);
          g.add(sideRail);
        }
      }

      for (let wi = 0; wi < winCount; wi++) {
        const wx = winCount === 1 ? 0 : -(w - 2.0) / 2 + wi * winSpan;
        const isLit = (wi + f + idx) % 4 === 0;
        const glassMat = isLit ? this._mats.glassWarmLit : this._mats.glassDark;

        for (const fz of [1, -1]) {
          if (tier === 1 && fz === -1) continue;
          const zFace = fz * (d / 2);
          const frame = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.42, 0.14), this._mats.windowFrame);
          frame.position.set(wx, fy, zFace + fz * 0.04);
          g.add(frame);
          const glass = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.22, 0.08), glassMat);
          glass.position.set(wx, fy, zFace + fz * 0.09);
          g.add(glass);

          if (tier === 0) {
            const hood = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.12, 0.34), this._mats.concreteTrim);
            hood.position.set(wx, fy + 0.76, zFace + fz * 0.14);
            g.add(hood);
            const sill = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.10, 0.24), this._mats.concreteTrim);
            sill.position.set(wx, fy - 0.74, zFace + fz * 0.10);
            g.add(sill);
            for (const by of [-0.26, 0.24]) {
              const bar = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.035, 0.035), this._mats.balconyRail);
              bar.position.set(wx, fy + by, zFace + fz * 0.14);
              g.add(bar);
            }
          }
        }
      }

      if (tier === 0) {
        for (const sx of [-1, 1]) {
          const sw = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.25, 1.35), this._mats.glassDark);
          sw.position.set(sx * (w / 2 + 0.04), fy, 0);
          g.add(sw);
        }
        if (f >= 1) {
          const acX = w * 0.35;
          const ac = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.56, 0.36), this._mats.acBody);
          ac.position.set(acX, fy - 0.45, d / 2 + 0.22);
          g.add(ac);
          const grill = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.04, 6), this._mats.acGrill);
          grill.rotation.x = Math.PI / 2;
          grill.position.set(acX - 0.12, fy - 0.45, d / 2 + 0.41);
          g.add(grill);
          if (f === 1) {
            const meter = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.20), this._mats.meterBox);
            meter.position.set(-w / 2 - 0.08, 2.2, d / 2 - 1.1);
            g.add(meter);
            const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, totalH - 0.6, 5), this._mats.pvcPipe);
            conduit.position.set(-w / 2 - 0.06, totalH / 2 + 0.3, d / 2 - 1.1);
            g.add(conduit);
          }
        }
      }
    }

    const tankY = roofTopY + (spec.roof === 'parapet' ? 0.65 : 1.05);
    const tx = -w * 0.26;
    const tz = -d * 0.18;
    const stand = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.05, 1.48), this._mats.balconyRail);
    stand.position.set(tx, tankY + 0.52, tz);
    g.add(stand);

    const tankMat = spec.tank === 'black' ? this._mats.gpTankBlack : this._mats.gpTankBlue;
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.78, 1.62, 8), tankMat);
    tank.position.set(tx, tankY + 1.85, tz);
    g.add(tank);

    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 0.18, 6), tankMat);
    lid.position.set(tx, tankY + 2.74, tz);
    g.add(lid);

    if (tier === 0) {
      const pvcPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, totalH + 1.4, 5), this._mats.pvcPipe);
      pvcPipe.position.set(w / 2 + 0.08, totalH / 2 + 0.7, -d / 2 + 0.7);
      g.add(pvcPipe);
      const dishPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.05, 5), this._mats.balconyRail);
      dishPole.position.set(w * 0.30, roofTopY + 0.85, d * 0.22);
      g.add(dishPole);
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.16, 0.12, 8), this._mats.dishGrey);
      dish.position.set(w * 0.30, roofTopY + 1.38, d * 0.22);
      dish.rotation.set(0.72, 0.4, 0);
      g.add(dish);
    }

    return g;
  }

  applyQualityPreset(preset) {
    const bias = preset.lodBias || 1.0;
    this._d1 = Math.round(52 * bias);
    this._d2 = Math.round(92 * bias);
  }

  update(camera) {
    this._projMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._projMatrix);

    const camPos = camera.position;
    // Corridor Occlusion: when camera is on the main street (z > -14) and below North commercial rooflines (y < 11.5),
    // the 4 Backstreet compounds (z = -53) are physically occluded behind the 2-3 story North row!
    const hideBackstreetByOcclusion = camPos.z > -14 && camPos.y < 11.5 && (Math.abs(camPos.x + 20) > 6.5 || camPos.z > 10);

    let lod0 = 0;
    let lod1 = 0;
    let lod2 = 0;
    let occluded = 0;
    const hyst = 5.0; // ±5m hysteresis deadband prevents LOD thrashing during camera movement!

    for (let i = 0; i < this.clusters.length; i++) {
      const c = this.clusters[i];
      if (c.isBackstreet && hideBackstreetByOcclusion) {
        c.wrapper.visible = false;
        occluded++;
        continue;
      }
      if (!this._frustum.intersectsSphere(c.sphere)) {
        c.wrapper.visible = false;
        occluded++;
        continue;
      }
      c.wrapper.visible = true;

      const dist = c.sphere.center.distanceTo(camPos);
      let nextLvl = c.curLevel;
      if (c.curLevel === 0) {
        if (dist > this._d2 + hyst) nextLvl = 2;
        else if (dist > this._d1 + hyst) nextLvl = 1;
      } else if (c.curLevel === 1) {
        if (dist < this._d1 - hyst) nextLvl = 0;
        else if (dist > this._d2 + hyst) nextLvl = 2;
      } else {
        if (dist < this._d1 - hyst) nextLvl = 0;
        else if (dist < this._d2 - hyst) nextLvl = 1;
      }

      if (nextLvl !== c.curLevel) {
        c.levels[c.curLevel].visible = false;
        c.levels[nextLvl].visible = true;
        c.curLevel = nextLvl;
      }

      if (c.curLevel === 0) lod0 += c.count;
      else if (c.curLevel === 1) lod1 += c.count;
      else lod2 += c.count;
    }

    this.lodCounts.lod0 = lod0;
    this.lodCounts.lod1 = lod1;
    this.lodCounts.lod2 = lod2;
    this.lodCounts.occluded = occluded;
    return this.lodCounts;
  }

  dispose() {
    for (const d of this._ownedDisposables) d.dispose?.();
    assets.disposeObject3D(this.group, { disposeSharedTextures: false });
    this.scene.remove(this.group);
  }
}
