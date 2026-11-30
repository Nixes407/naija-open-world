import * as THREE from 'three';
import assets from '../../core/AssetManager.js';
import {
  batchStaticMeshes261,
  remapAtlasUVs261,
  prepareMobileLambertTwins261,
} from '../systems/VertexBatcher261.js';

/**
 * MainlandStreetProps261.js (Phase 2.6.1 — Spatially-Split Props, 1-Draw Traffic Lenses & Distance-Culled Poly Haven LODs)
 * ---------------------------------------------------------------------------
 * Preserves 100% of street infrastructure (NEPA poles + wires, EKEDC transformer,
 * Ojuelegba Bus Stop, live 3-phase Yaba traffic signal, road signs, Mushin market
 * stalls + produce + umbrellas, POS kiosks, vulcanizer tyres, and all 4 Phase 1
 * CC0 Poly Haven models) while cutting draw calls and high-poly prop overdraw:
 *
 *  1. Spatial West/East Prop Batches (`splitByShadowCaster: false`,
 *     `collapseVertexColorTiers: true`) + frustum bounding spheres -> skips
 *     offscreen Mushin stalls when standing in Yaba!
 *  2. ALL 9 live traffic-signal lenses packed into ONE `InstancedMesh`
 *     (`1 draw call` instead of `9` separate orb meshes!).
 *  3. Hysteresis distance + frustum culling on the multi-mesh Poly Haven props
 *     (`potted_plant_04` = 8,929 tris × 4 meshes!) forces LOD1 at 14m on LOW
 *     and cleanly culls small decorative props beyond 44m on LOW!
 */

function makeStreetSignAtlasTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(0, 0, 512, 170);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 512, 36);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 22px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LAMATA · LAGOS BUS STOP', 256, 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 36px Inter, Arial, sans-serif';
  ctx.fillText('OJUELEGBA UNDERBRIDGE', 256, 94);
  ctx.fillStyle = '#bae6fd';
  ctx.font = 'bold 20px Inter, Arial, sans-serif';
  ctx.fillText('YABA · OSHODI · IKEJA · CMS · SURULERE', 256, 138);

  ctx.fillStyle = '#0f5132';
  ctx.fillRect(0, 170, 512, 170);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 178, 496, 154);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px Inter, Arial, sans-serif';
  ctx.fillText('← YABA / SURULERE', 256, 244);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 22px Inter, Arial, sans-serif';
  ctx.fillText('OJUELEGBA FLYOVER ↑   MUSHIN →', 256, 294);

  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(0, 340, 512, 172);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 348, 496, 156);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px Inter, Arial, sans-serif';
  ctx.fillText('MUSHIN MARKET', 256, 414);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 22px Inter, Arial, sans-serif';
  ctx.fillText('NO PARKING · LASTMA TOW ZONE', 256, 466);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStreetSignBoxGeo(w, h, d, rowIdx) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const pad = 0.008;
  const v1 = 1.0 - (rowIdx * 170) / 512 - pad;
  const v0 = 1.0 - ((rowIdx + 1) * 170) / 512 + pad;
  return remapAtlasUVs261(geo, pad, v0, 1.0 - pad, v1);
}

export default class MainlandStreetProps261 {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'phase261_street_props';
    scene.add(this.group);

    this._westBatch = new THREE.Group();
    this._westBatch.name = 'phase261_props_west';
    this._eastBatch = new THREE.Group();
    this._eastBatch.name = 'phase261_props_east';
    this.group.add(this._westBatch, this._eastBatch);

    this._westSphere = new THREE.Sphere(new THREE.Vector3(-34, 4, 0), 46);
    this._eastSphere = new THREE.Sphere(new THREE.Vector3(32, 4, 8), 46);

    this._polyItems = [];
    this._ownedDisposables = [];
    this._lodFrameCounter = 0;
    this._preset = null;

    this._frustum = new THREE.Frustum();
    this._projMatrix = new THREE.Matrix4();
    this._tmpColor = new THREE.Color();

    this._signalTimer = 0;
    this.trafficSignal = {
      ewPhase: 'GREEN',
      nsPhase: 'RED',
      crosswalkWalk: false,
      stopLineEastX: -14.8,
      stopLineWestX: -25.2,
    };
    this._lensMeta = [];
    this._lensPool = null;
  }

  _pickBatch(x) {
    return x < 2 ? this._westBatch : this._eastBatch;
  }

  async build() {
    const signAtlasTex = makeStreetSignAtlasTexture();
    this._streetSignMat = new THREE.MeshStandardMaterial({ map: signAtlasTex, roughness: 0.56, name: 'street_sign_atlas261' });
    this._ownedDisposables.push(signAtlasTex, this._streetSignMat);

    this._buildElectricalInfrastructure();
    this._buildWorkingTrafficLights();
    this._buildOjuelegbaBusStopAndSigns();
    this._buildMushinMarketStalls();
    this._buildRoadsideLifeProps();

    batchStaticMeshes261(this._westBatch, {
      splitByShadowCaster: false,
      allowVertexColorBake: true,
      collapseVertexColorTiers: true,
    });
    batchStaticMeshes261(this._eastBatch, {
      splitByShadowCaster: false,
      allowVertexColorBake: true,
      collapseVertexColorTiers: true,
    });

    await this._placePolyHavenStreetProps();
    prepareMobileLambertTwins261(this.group, this._ownedDisposables);
  }

  _buildElectricalInfrastructure() {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#aba69c', roughness: 0.90 });
    const crossArmMat = new THREE.MeshStandardMaterial({ color: '#3b4046', roughness: 0.60, metalness: 0.55 });
    const insulatorMat = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.28, metalness: 0.1 });
    const wireMat = new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.72 });
    const lampMat = new THREE.MeshStandardMaterial({ color: '#e5e7eb', emissive: '#ffcf78', emissiveIntensity: 0.25, roughness: 0.35 });
    const transMat = new THREE.MeshStandardMaterial({ color: '#274d3b', roughness: 0.56, metalness: 0.45 });
    const hazardMat = new THREE.MeshStandardMaterial({ color: '#e5b312', roughness: 0.65 });
    this._lampGlowMat = lampMat;
    this._ownedDisposables.push(poleMat, crossArmMat, insulatorMat, wireMat, lampMat, transMat, hazardMat);

    const poleCoords = [
      [-64, -10.2], [-44, -10.2], [-27, -10.2], [-10, -10.2], [14, -10.2], [34, -10.2], [56, -10.2],
      [-64, 10.2], [-44, 10.2], [-27, 10.2], [14, 10.2], [32, 10.2], [56, 10.2],
      [-25.5, -28], [-25.5, 28],
    ];

    for (const [px, pz] of poleCoords) {
      const target = this._pickBatch(px);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 8.6, 6), poleMat);
      pole.position.set(px, 4.3, pz);
      target.add(pole);

      const base = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.40, 0.55), poleMat);
      base.position.set(px, 0.20, pz);
      target.add(base);

      for (const cy of [7.65, 8.15]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 2.2), crossArmMat);
        arm.position.set(px, cy, pz);
        target.add(arm);
        for (const iz of [-0.9, 0, 0.9]) {
          const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.16, 5), insulatorMat);
          ins.position.set(px, cy + 0.11, pz + iz);
          target.add(ins);
        }
      }

      const roadDir = pz < 0 ? 1 : -1;
      const outreach = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.2), crossArmMat);
      outreach.position.set(px, 6.85, pz + roadDir * 1.05);
      target.add(outreach);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.62), lampMat);
      head.position.set(px, 6.76, pz + roadDir * 2.02);
      target.add(head);
    }

    for (const sideZ of [-10.2, 10.2]) {
      const xs = sideZ < 0 ? [-64, -44, -27, -10, 14, 34, 56] : [-64, -44, -27, 14, 32, 56];
      for (let i = 0; i < xs.length - 1; i++) {
        const x1 = xs[i]; const x2 = xs[i + 1];
        const midX = (x1 + x2) / 2;
        const target = this._pickBatch(midX);
        const span = x2 - x1;
        for (const zOff of [-0.85, 0, 0.85]) {
          const sag = 0.42;
          const half = Math.hypot(span / 2, sag);
          const ang = Math.atan2(sag, span / 2);

          const wA = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, half, 4), wireMat);
          wA.position.set((x1 + midX) / 2, 7.95 - sag / 2, sideZ + zOff);
          wA.rotation.z = Math.PI / 2 - ang;
          target.add(wA);

          const wB = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, half, 4), wireMat);
          wB.position.set((midX + x2) / 2, 7.95 - sag / 2, sideZ + zOff);
          wB.rotation.z = Math.PI / 2 + ang;
          target.add(wB);
        }
      }
    }

    const tx = -27.2; const tz = -15.6;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.32, 2.6), poleMat);
    pad.position.set(tx, 0.16, tz);
    this._westBatch.add(pad);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.85, 1.25), transMat);
    body.position.set(tx, 1.25, tz);
    this._westBatch.add(body);
    for (let f = -0.65; f <= 0.65; f += 0.26) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.45, 1.48), crossArmMat);
      fin.position.set(tx + f, 1.25, tz);
      this._westBatch.add(fin);
    }
    for (const bx of [-0.45, 0, 0.45]) {
      const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.48, 5), insulatorMat);
      bush.position.set(tx + bx, 2.40, tz);
      this._westBatch.add(bush);
    }
    for (const [fx, fz] of [[-1.6, -1.2], [1.6, -1.2], [-1.6, 1.2], [1.6, 1.2]]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.45, 0.10), hazardMat);
      p.position.set(tx + fx, 0.88, tz + fz);
      this._westBatch.add(p);
    }
  }

  _buildWorkingTrafficLights() {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.52, metalness: 0.62 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.58 });
    const housingMat = new THREE.MeshStandardMaterial({ color: '#17191c', roughness: 0.64 });
    const lensGeo = new THREE.SphereGeometry(0.115, 7, 5);
    const lensMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this._ownedDisposables.push(poleMat, stripeMat, housingMat, lensGeo, lensMat);

    const posts = [
      { x: -14.8, z: -9.3, rotY: 0, axis: 'ew' },
      { x: -25.2, z: 9.3, rotY: Math.PI, axis: 'ew' },
      { x: -25.2, z: -9.3, rotY: Math.PI / 2, axis: 'ns' },
    ];

    // ALL 9 signal lenses share ONE InstancedMesh (1 draw call instead of 9!)
    this._lensPool = new THREE.InstancedMesh(lensGeo, lensMat, posts.length * 3);
    this._lensPool.name = 'phase261_traffic_lenses';
    const m = new THREE.Matrix4();
    let idx = 0;

    for (const p of posts) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.4, 6), poleMat);
      mast.position.set(p.x, 2.7, p.z);
      this._westBatch.add(mast);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.75, 6), stripeMat);
      band.position.set(p.x, 1.35, p.z);
      this._westBatch.add(band);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.12), poleMat);
      arm.position.set(p.x + (p.rotY === 0 ? -1.2 : p.rotY === Math.PI ? 1.2 : 0), 5.2, p.z + (p.axis === 'ns' ? 1.2 : 0));
      if (p.axis === 'ns') arm.rotation.y = Math.PI / 2;
      this._westBatch.add(arm);

      const hx = p.x + (p.rotY === 0 ? -2.2 : p.rotY === Math.PI ? 2.2 : 0);
      const hz = p.z + (p.axis === 'ns' ? 2.1 : 0);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.18, 0.36), housingMat);
      box.position.set(hx, 4.95, hz);
      this._westBatch.add(box);

      for (const [dy, role] of [[0.34, 'RED'], [0.0, 'AMBER'], [-0.34, 'GREEN']]) {
        m.makeTranslation(
          hx + (p.axis === 'ew' ? (p.rotY === 0 ? 0.18 : -0.18) : 0),
          4.95 + dy,
          hz + (p.axis === 'ns' ? -0.16 : 0)
        );
        this._lensPool.setMatrixAt(idx, m);
        this._lensMeta.push({ idx, axis: p.axis, role });
        idx++;
      }
    }
    this._lensPool.instanceMatrix.needsUpdate = true;
    this._applySignalLensColors('GREEN', 'RED');
    this.group.add(this._lensPool);
  }

  _applySignalLensColors(ew, ns) {
    if (!this._lensPool) return;
    for (let i = 0; i < this._lensMeta.length; i++) {
      const lm = this._lensMeta[i];
      const active = (lm.axis === 'ew' ? ew : ns) === lm.role;
      let hex = 0x222222;
      if (lm.role === 'RED') hex = active ? 0xef4444 : 0x451212;
      else if (lm.role === 'AMBER') hex = active ? 0xf59e0b : 0x472f07;
      else hex = active ? 0x22c55e : 0x0d3d1e;
      this._tmpColor.setHex(hex);
      this._lensPool.setColorAt(lm.idx, this._tmpColor);
    }
    if (this._lensPool.instanceColor) this._lensPool.instanceColor.needsUpdate = true;
  }

  _buildOjuelegbaBusStopAndSigns() {
    const steelMat = new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.44, metalness: 0.62 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.56, metalness: 0.35 });
    const benchMat = new THREE.MeshStandardMaterial({ color: '#c98827', roughness: 0.55 });
    const postMat = new THREE.MeshStandardMaterial({ color: '#4b5563', roughness: 0.55, metalness: 0.55 });
    this._ownedDisposables.push(steelMat, roofMat, benchMat, postMat);

    const bx = 8.5; const bz = -12.0;
    for (const sx of [-2.4, 0, 2.4]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.75, 6), steelMat);
      col.position.set(bx + sx, 1.45, bz - 0.85);
      this._eastBatch.add(col);
    }
    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(5.1, 1.55, 0.08), steelMat);
    backPanel.position.set(bx, 1.25, bz - 0.90);
    this._eastBatch.add(backPanel);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.11, 2.1), roofMat);
    roof.position.set(bx, 2.86, bz - 0.15);
    roof.rotation.x = 0.09;
    this._eastBatch.add(roof);

    const busSign = new THREE.Mesh(makeStreetSignBoxGeo(4.4, 0.72, 0.12, 0), this._streetSignMat);
    busSign.position.set(bx, 2.52, bz + 0.82);
    this._eastBatch.add(busSign);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.10, 0.48), benchMat);
    bench.position.set(bx, 0.58, bz - 0.48);
    this._eastBatch.add(bench);

    for (const [x, z, rotY, rowIdx] of [[-15.5, 11.4, Math.PI, 1], [25.5, 11.2, Math.PI, 2]]) {
      const target = this._pickBatch(x);
      for (const sx of [-1.45, 1.45]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 4.1, 5), postMat);
        post.position.set(x + sx, 2.05, z);
        target.add(post);
      }
      const board = new THREE.Mesh(makeStreetSignBoxGeo(3.8, 1.15, 0.12, rowIdx), this._streetSignMat);
      board.position.set(x, 3.65, z);
      board.rotation.y = rotY;
      target.add(board);
    }
  }

  _buildMushinMarketStalls() {
    const woodMat = new THREE.MeshStandardMaterial({ color: '#785032', roughness: 0.90 });
    const tarpColors = ['#b91c1c', '#15803d', '#1d4ed8', '#d97706', '#7e22ce'];
    const tarpMats = tarpColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
    const sackMat = new THREE.MeshStandardMaterial({ color: '#bfa67e', roughness: 0.95 });
    const tomatoMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55 });
    const plantainMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.65 });
    const pepperMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.60 });
    const kegMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.42 });
    const basinMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.48 });

    this._ownedDisposables.push(woodMat, sackMat, tomatoMat, plantainMat, pepperMat, kegMat, basinMat, ...tarpMats);

    const stalls = [
      { x: 25.0, z: 16.5, rotY: Math.PI },
      { x: 29.8, z: 16.5, rotY: Math.PI },
      { x: 43.2, z: 16.5, rotY: Math.PI },
      { x: 25.5, z: 24.5, rotY: -Math.PI / 2 },
      { x: 30.8, z: 24.5, rotY: Math.PI / 2 },
      { x: 30.8, z: 30.2, rotY: Math.PI / 2 },
      { x: 42.5, z: 26.8, rotY: -Math.PI / 2 },
      { x: -16.2, z: 14.5, rotY: Math.PI },
    ];

    stalls.forEach((st, idx) => {
      const g = new THREE.Group();
      g.position.set(st.x, 0, st.z);
      g.rotation.y = st.rotY;

      for (const [px, pz] of [[-1.65, -1.0], [1.65, -1.0], [-1.65, 1.0], [1.65, 1.0]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.38, 5), woodMat);
        post.position.set(px, 1.19, pz);
        g.add(post);
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.08, 2.55), tarpMats[idx % tarpMats.length]);
      roof.position.set(0, 2.46, 0);
      roof.rotation.x = 0.14;
      g.add(roof);

      const table = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.84, 1.02), woodMat);
      table.position.set(0, 0.42, 0.25);
      g.add(table);

      const wareMats = [tomatoMat, plantainMat, pepperMat];
      for (let w = 0; w < 3; w++) {
        const wx = -0.95 + w * 0.95;
        const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.16, 7), basinMat);
        basin.position.set(wx, 0.92, 0.28);
        g.add(basin);
        const mound = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 5), wareMats[(w + idx) % 3]);
        mound.scale.set(1, 0.55, 1);
        mound.position.set(wx, 1.01, 0.28);
        g.add(mound);
      }

      for (let s = 0; s < 2; s++) {
        const sack = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.29, 0.72, 6), sackMat);
        sack.position.set(-1.35 + s * 0.54, 0.36, -0.58);
        g.add(sack);
      }
      const keg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.46, 0.22), kegMat);
      keg.position.set(1.38, 0.23, 0.65);
      g.add(keg);
      this._pickBatch(st.x).add(g);
    });

    const umbrellas = [
      [19.5, 13.8, 0], [33.5, 13.8, 1], [-8.5, 13.2, 2], [-37.5, -13.5, 3], [22.0, -13.6, 0],
    ];
    for (const [ux, uz, cIdx] of umbrellas) {
      const target = this._pickBatch(ux);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 2.35, 5), woodMat);
      pole.position.set(ux, 1.18, uz);
      target.add(pole);
      const dome = new THREE.Mesh(new THREE.ConeGeometry(1.32, 0.45, 7), tarpMats[cIdx % tarpMats.length]);
      dome.position.set(ux, 2.38, uz);
      target.add(dome);
    }
  }

  _buildRoadsideLifeProps() {
    const kioskBlue = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.60 });
    const kioskYellow = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.55 });
    const metalDark = new THREE.MeshStandardMaterial({ color: '#272b30', roughness: 0.65, metalness: 0.45 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: '#1f2124', roughness: 0.90 });
    this._ownedDisposables.push(kioskBlue, kioskYellow, metalDark, rubberMat);

    for (const [kx, kz, mat] of [[-29.5, -13.2, kioskYellow], [20.2, 13.4, kioskBlue]]) {
      const target = this._pickBatch(kx);
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.15, 1.45), mat);
      box.position.set(kx, 1.08, kz);
      target.add(box);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.12, 1.85), metalDark);
      roof.position.set(kx, 2.22, kz);
      target.add(roof);
    }

    const vx = -38.5; const vz = 13.2;
    for (let t = 0; t < 4; t++) {
      const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.12, 5, 10), rubberMat);
      tyre.rotation.x = Math.PI / 2;
      tyre.position.set(vx, 0.12 + t * 0.22, vz);
      this._westBatch.add(tyre);
    }
  }

  async _placePolyHavenStreetProps() {
    const placements = [
      { id: 'utility_box_01', pos: [-26.2, 0.14, -12.8], rotY: 0, scale: 1.0, tier: 'base' },
      { id: 'utility_box_01', pos: [14.2, 0.14, -12.8], rotY: 0, scale: 1.0, tier: 'base' },
      { id: 'utility_box_01', pos: [-27.0, 0.14, 12.8], rotY: Math.PI, scale: 1.0, tier: 'extra' },
      { id: 'potted_plant_04', pos: [-44.5, 0.14, -14.4], rotY: 0.3, scale: 1.15, tier: 'base' },
      { id: 'potted_plant_04', pos: [18.5, 0.14, -14.4], rotY: 1.1, scale: 1.15, tier: 'base' },
      { id: 'potted_plant_04', pos: [49.0, 0.14, -14.4], rotY: 2.0, scale: 1.15, tier: 'extra' },
      { id: 'security_light', pos: [-49.0, 3.55, -15.6], rotY: 0, scale: 1.2, tier: 'base' },
      { id: 'security_light', pos: [15.0, 3.55, -15.6], rotY: 0, scale: 1.2, tier: 'extra' },
      { id: 'rollershutter_door', pos: [-34.0, 0.15, -15.48], rotY: 0, scale: 0.92, tier: 'base' },
    ];

    const uniqueIds = [...new Set(placements.map((p) => p.id))];
    const loadedMap = new Map();
    await Promise.all(uniqueIds.map(async (id) => {
      try {
        const lod = await assets.loadPolyHavenLODModel(id);
        loadedMap.set(id, lod);
      } catch (err) {
        console.warn(`[MainlandStreetProps261] Could not load ${id}:`, err?.message);
      }
    }));

    for (const p of placements) {
      const proto = loadedMap.get(p.id);
      if (!proto) continue;
      const clone = proto.clone(true);
      clone.position.set(...p.pos);
      clone.rotation.y = p.rotY;
      clone.scale.setScalar(p.scale);
      clone.traverse((c) => {
        if (c.isMesh) { c.castShadow = false; c.receiveShadow = true; }
      });
      this.group.add(clone);
      this._polyItems.push({
        id: p.id,
        obj: clone,
        tier: p.tier,
        sphere: new THREE.Sphere(new THREE.Vector3(p.pos[0], p.pos[1] + 1.0, p.pos[2]), 2.6),
        shown: true,
      });
    }
  }

  setMood(moodKey) {
    if (this._lampGlowMat) {
      this._lampGlowMat.emissiveIntensity = moodKey === 'sunset' ? 1.85 : 0.18;
    }
  }

  applyQualityPreset(preset) {
    this._preset = preset;
    const lod1Dist = preset.propLod1Dist ?? 18;
    for (let i = 0; i < this._polyItems.length; i++) {
      const it = this._polyItems[i];
      if (it.obj.isLOD && it.obj.levels.length >= 2) {
        it.obj.levels[1].distance = lod1Dist;
      }
    }
    this._lodFrameCounter = 0;
  }

  update(dt, camera) {
    this._signalTimer = (this._signalTimer + dt) % 21.0;
    let ew = 'GREEN';
    let ns = 'RED';
    let walk = false;

    if (this._signalTimer < 11.0) { ew = 'GREEN'; ns = 'RED'; walk = false; }
    else if (this._signalTimer < 13.5) { ew = 'AMBER'; ns = 'RED'; walk = false; }
    else { ew = 'RED'; ns = 'GREEN'; walk = true; }

    if (ew !== this.trafficSignal.ewPhase) {
      this.trafficSignal.ewPhase = ew;
      this.trafficSignal.nsPhase = ns;
      this.trafficSignal.crosswalkWalk = walk;
      this._applySignalLensColors(ew, ns);
    }

    // Staggered frustum + hysteresis distance culling (every 4th frame -> 0 camera-pan churn!)
    if (this._lodFrameCounter === 0) {
      this._projMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      this._frustum.setFromProjectionMatrix(this._projMatrix);

      this._westBatch.visible = this._frustum.intersectsSphere(this._westSphere);
      this._eastBatch.visible = this._frustum.intersectsSphere(this._eastSphere);

      const isLow = this._preset?.id === 'LOW';
      const maxD = this._preset?.propCullDistance ?? 52;
      const enterD = maxD - 4;
      const exitD = maxD + 4;

      for (let i = 0; i < this._polyItems.length; i++) {
        const it = this._polyItems[i];
        if (isLow && it.tier === 'extra') {
          it.obj.visible = false;
          it.shown = false;
          continue;
        }
        const d = it.sphere.center.distanceTo(camera.position);
        const allowDist = it.shown ? d <= exitD : d <= enterD;
        const vis = allowDist && this._frustum.intersectsSphere(it.sphere);
        it.shown = vis;
        it.obj.visible = vis;
        if (vis && it.obj.isLOD) it.obj.update(camera);
      }
    }
    this._lodFrameCounter = (this._lodFrameCounter + 1) & 3;
  }

  dispose() {
    for (const d of this._ownedDisposables) d.dispose?.();
    assets.disposeObject3D(this.group, { disposeSharedTextures: false });
    this.scene.remove(this.group);
  }
}
