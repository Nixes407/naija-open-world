import * as THREE from 'three';
import assets from '../../core/AssetManager.js';
import { batchStaticMeshes25 } from '../systems/VertexBatcher25.js';

/**
 * MainlandStreetProps25.js (Phase 2.5 — Lagos Street Props, Working Traffic Signal & Batched Market)
 * ---------------------------------------------------------------------------
 * Incremental upgrade over Phase 2:
 *  - Live 3-phase Lagos Traffic Light Controller at the Yaba junction (`x=-20`)
 *    emitting live RED / AMBER / GREEN lenses and exposing `trafficState` so
 *    both vehicles AND crosswalk pedestrians obey the real signal!
 *  - Upgraded NEPA/EKEDC electrical infrastructure: concrete poles, double
 *    cross-arms, ceramic pin insulators, sagging overhead wires + fenced
 *    EKEDC step-down transformer enclosure.
 *  - Upgraded Mushin Market Stalls with vibrant produce trays, garri/rice
 *    sacks, plastic kegs, corrugated roofs & striped umbrellas — collapsed via
 *    `batchStaticMeshes25` to keep Android draw calls tiny!
 *  - Ojuelegba BRT/Danfo bus stop shelter with route board & waiting bench.
 */

function makeBusStopSignTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 512, 34);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 22px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LAMATA · LAGOS BUS STOP', 256, 25);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px Inter, Arial, sans-serif';
  ctx.fillText('OJUELEGBA UNDERBRIDGE', 256, 88);
  ctx.fillStyle = '#bae6fd';
  ctx.font = 'bold 20px Inter, Arial, sans-serif';
  ctx.fillText('YABA · OSHODI · IKEJA · CMS · SURULERE', 256, 130);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoadSignTexture(line1, line2, bg = '#0f5132') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 36px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(line1, 256, 72);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 24px Inter, Arial, sans-serif';
  ctx.fillText(line2, 256, 120);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default class MainlandStreetProps25 {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'phase25_street_props';
    scene.add(this.group);

    this._staticBatchGroup = new THREE.Group();
    this._staticBatchGroup.name = 'phase25_props_static_batch';
    this.group.add(this._staticBatchGroup);

    this._polyHavenGroup = new THREE.Group();
    this._polyHavenGroup.name = 'phase25_polyhaven_props';
    this.group.add(this._polyHavenGroup);

    this._extraDetailGroup = new THREE.Group(); // toggled on HIGH/MED
    this._extraDetailGroup.name = 'phase25_props_extra_detail';
    this.group.add(this._extraDetailGroup);

    this._polyLods = [];
    this._lampLights = [];
    this._ownedDisposables = [];

    // Live Lagos Traffic Signal state at Yaba Junction (x = -20, z = 0)
    // ewPhase: 'GREEN' | 'AMBER' | 'RED'
    this._signalTimer = 0;
    this.trafficSignal = {
      ewPhase: 'GREEN',
      nsPhase: 'RED',
      crosswalkWalk: false,
      stopLineEastX: -14.8,
      stopLineWestX: -25.2,
    };
    this._signalMats = {};
  }

  async build() {
    this._buildElectricalInfrastructure();
    this._buildWorkingTrafficLights();
    this._buildOjuelegbaBusStop();
    this._buildRoadDirectionSigns();
    this._buildMushinMarketStalls();
    this._buildRoadsideLifeProps();

    // Batch all procedural poles, market stalls, umbrellas, bus stop, kiosk & transformer cleanly!
    batchStaticMeshes25(this._staticBatchGroup, {
      splitByShadowCaster: true,
      allowVertexColorBake: true,
    });

    await this._placePolyHavenStreetProps();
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
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 8.6, 6), poleMat);
      pole.position.set(px, 4.3, pz);
      pole.castShadow = true;
      this._staticBatchGroup.add(pole);

      // Concrete foundation collar
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.40, 0.55), poleMat);
      base.position.set(px, 0.20, pz);
      this._staticBatchGroup.add(base);

      // Double NEPA/EKEDC steel cross-arms + ceramic insulators
      for (const cy of [7.65, 8.15]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 2.2), crossArmMat);
        arm.position.set(px, cy, pz);
        this._staticBatchGroup.add(arm);
        for (const iz of [-0.9, 0, 0.9]) {
          const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.16, 6), insulatorMat);
          ins.position.set(px, cy + 0.11, pz + iz);
          this._staticBatchGroup.add(ins);
        }
      }

      // Streetlight outreach arm toward road
      const roadDir = pz < 0 ? 1 : -1;
      const outreach = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.2), crossArmMat);
      outreach.position.set(px, 6.85, pz + roadDir * 1.05);
      this._staticBatchGroup.add(outreach);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.62), lampMat);
      head.position.set(px, 6.76, pz + roadDir * 2.02);
      this._staticBatchGroup.add(head);
    }

    // Overhead drooping Lagos NEPA power wires along both sides of arterial highway
    for (const sideZ of [-10.2, 10.2]) {
      const xs = sideZ < 0 ? [-64, -44, -27, -10, 14, 34, 56] : [-64, -44, -27, 14, 32, 56];
      for (let i = 0; i < xs.length - 1; i++) {
        const x1 = xs[i]; const x2 = xs[i + 1];
        const span = x2 - x1;
        for (const zOff of [-0.85, 0, 0.85]) {
          // 2-segment gentle catenary sag
          const midX = (x1 + x2) / 2;
          const sag = 0.42;
          const half = Math.hypot(span / 2, sag);
          const ang = Math.atan2(sag, span / 2);

          const wA = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, half, 4), wireMat);
          wA.position.set((x1 + midX) / 2, 7.95 - sag / 2, sideZ + zOff);
          wA.rotation.z = Math.PI / 2 - ang;
          this._staticBatchGroup.add(wA);

          const wB = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, half, 4), wireMat);
          wB.position.set((midX + x2) / 2, 7.95 - sag / 2, sideZ + zOff);
          wB.rotation.z = Math.PI / 2 + ang;
          this._staticBatchGroup.add(wB);
        }
      }
    }

    // Authentic EKEDC / NEPA Step-Down Transformer Substation (near Yaba junction NW)
    const tx = -27.2; const tz = -15.6;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.32, 2.6), poleMat);
    pad.position.set(tx, 0.16, tz);
    this._staticBatchGroup.add(pad);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.85, 1.25), transMat);
    body.position.set(tx, 1.25, tz);
    body.castShadow = true;
    this._staticBatchGroup.add(body);
    // Cooling radiator fins + HV bushings
    for (let f = -0.65; f <= 0.65; f += 0.26) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.45, 1.48), crossArmMat);
      fin.position.set(tx + f, 1.25, tz);
      this._staticBatchGroup.add(fin);
    }
    for (const bx of [-0.45, 0, 0.45]) {
      const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.48, 6), insulatorMat);
      bush.position.set(tx + bx, 2.40, tz);
      this._staticBatchGroup.add(bush);
    }
    // Yellow/black danger perimeter posts
    for (const [fx, fz] of [[-1.6, -1.2], [1.6, -1.2], [-1.6, 1.2], [1.6, 1.2]]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.45, 0.10), hazardMat);
      p.position.set(tx + fx, 0.88, tz + fz);
      this._staticBatchGroup.add(p);
    }
  }

  _buildWorkingTrafficLights() {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.52, metalness: 0.62 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.58 });
    const housingMat = new THREE.MeshStandardMaterial({ color: '#17191c', roughness: 0.64 });

    // Dynamic emissive lenses (kept unbatched in main group so their emissiveIntensity animates live!)
    this._signalMats = {
      ewRed: new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.08, roughness: 0.25 }),
      ewAmber: new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.08, roughness: 0.25 }),
      ewGreen: new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 2.2, roughness: 0.25 }),
      nsRed: new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 2.2, roughness: 0.25 }),
      nsAmber: new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.08, roughness: 0.25 }),
      nsGreen: new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 0.08, roughness: 0.25 }),
    };

    this._ownedDisposables.push(
      poleMat, stripeMat, housingMat,
      ...Object.values(this._signalMats)
    );

    const posts = [
      { x: -14.8, z: -9.3, rotY: 0, axis: 'ew' },
      { x: -25.2, z: 9.3, rotY: Math.PI, axis: 'ew' },
      { x: -25.2, z: -9.3, rotY: Math.PI / 2, axis: 'ns' },
    ];

    for (const p of posts) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.4, 7), poleMat);
      mast.position.set(p.x, 2.7, p.z);
      mast.castShadow = true;
      this._staticBatchGroup.add(mast);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.75, 7), stripeMat);
      band.position.set(p.x, 1.35, p.z);
      this._staticBatchGroup.add(band);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.12), poleMat);
      arm.position.set(p.x + (p.rotY === 0 ? -1.2 : p.rotY === Math.PI ? 1.2 : 0), 5.2, p.z + (p.axis === 'ns' ? 1.2 : 0));
      if (p.axis === 'ns') arm.rotation.y = Math.PI / 2;
      this._staticBatchGroup.add(arm);

      // Signal head housing (static) + 3 emissive lens orbs (live)
      const hx = p.x + (p.rotY === 0 ? -2.2 : p.rotY === Math.PI ? 2.2 : 0);
      const hz = p.z + (p.axis === 'ns' ? 2.1 : 0);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.18, 0.36), housingMat);
      box.position.set(hx, 4.95, hz);
      this._staticBatchGroup.add(box);

      const redM = p.axis === 'ew' ? this._signalMats.ewRed : this._signalMats.nsRed;
      const ambM = p.axis === 'ew' ? this._signalMats.ewAmber : this._signalMats.nsAmber;
      const grnM = p.axis === 'ew' ? this._signalMats.ewGreen : this._signalMats.nsGreen;

      const lensGeo = new THREE.SphereGeometry(0.115, 8, 6);
      this._ownedDisposables.push(lensGeo);
      const lensOffsets = [[0.34, redM], [0.0, ambM], [-0.34, grnM]];
      for (const [dy, mat] of lensOffsets) {
        const orb = new THREE.Mesh(lensGeo, mat);
        orb.position.set(hx + (p.axis === 'ew' ? (p.rotY === 0 ? 0.18 : -0.18) : 0), 4.95 + dy, hz + (p.axis === 'ns' ? -0.16 : 0));
        this.group.add(orb);
      }
    }
  }

  _buildOjuelegbaBusStop() {
    const steelMat = new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.44, metalness: 0.62 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.56, metalness: 0.35 });
    const benchMat = new THREE.MeshStandardMaterial({ color: '#c98827', roughness: 0.55 });
    const signTex = makeBusStopSignTexture();
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 });
    this._ownedDisposables.push(steelMat, roofMat, benchMat, signTex, signMat);

    // Located on the North sidewalk near Ojuelegba underbridge (x = 8.5, z = -11.9)
    const bx = 8.5; const bz = -12.0;
    for (const sx of [-2.4, 0, 2.4]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.75, 6), steelMat);
      col.position.set(bx + sx, 1.45, bz - 0.85);
      col.castShadow = true;
      this._staticBatchGroup.add(col);
    }
    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(5.1, 1.55, 0.08), steelMat);
    backPanel.position.set(bx, 1.25, bz - 0.90);
    this._staticBatchGroup.add(backPanel);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.11, 2.1), roofMat);
    roof.position.set(bx, 2.86, bz - 0.15);
    roof.rotation.x = 0.09;
    roof.castShadow = true;
    this._staticBatchGroup.add(roof);

    const sign = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.72, 0.12), signMat);
    sign.position.set(bx, 2.52, bz + 0.82);
    this._staticBatchGroup.add(sign);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.10, 0.48), benchMat);
    bench.position.set(bx, 0.58, bz - 0.48);
    this._staticBatchGroup.add(bench);
  }

  _buildRoadDirectionSigns() {
    const steelMat = new THREE.MeshStandardMaterial({ color: '#4b5563', roughness: 0.55, metalness: 0.55 });
    const tex1 = makeRoadSignTexture('← YABA / SURULERE', 'OJUELEGBA FLYOVER ↑   MUSHIN →');
    const tex2 = makeRoadSignTexture('MUSHIN MARKET', 'NO PARKING · LASTMA TOW ZONE', '#1e3a8a');
    const mat1 = new THREE.MeshStandardMaterial({ map: tex1, roughness: 0.58 });
    const mat2 = new THREE.MeshStandardMaterial({ map: tex2, roughness: 0.58 });
    this._ownedDisposables.push(steelMat, tex1, tex2, mat1, mat2);

    for (const [x, z, rotY, m] of [
      [-15.5, 11.4, Math.PI, mat1],
      [25.5, 11.2, Math.PI, mat2],
    ]) {
      for (const sx of [-1.45, 1.45]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 4.1, 6), steelMat);
        post.position.set(x + sx, 2.05, z);
        this._staticBatchGroup.add(post);
      }
      const board = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.15, 0.12), m);
      board.position.set(x, 3.65, z);
      board.rotation.y = rotY;
      this._staticBatchGroup.add(board);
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

    this._ownedDisposables.push(
      woodMat, sackMat, tomatoMat, plantainMat, pepperMat, kegMat, basinMat,
      ...tarpMats
    );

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

      // 4 timber stall posts + angled colorful Nigerian tarpaulin roof
      for (const [px, pz] of [[-1.65, -1.0], [1.65, -1.0], [-1.65, 1.0], [1.65, 1.0]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.38, 5), woodMat);
        post.position.set(px, 1.19, pz);
        g.add(post);
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.08, 2.55), tarpMats[idx % tarpMats.length]);
      roof.position.set(0, 2.46, 0);
      roof.rotation.x = 0.14;
      roof.castShadow = true;
      g.add(roof);

      // Display table counter
      const table = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.84, 1.02), woodMat);
      table.position.set(0, 0.42, 0.25);
      g.add(table);

      // Colorful Nigerian market wares: basins of tomatoes, plantains, green peppers
      const wareMats = [tomatoMat, plantainMat, pepperMat];
      for (let w = 0; w < 3; w++) {
        const wx = -0.95 + w * 0.95;
        const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.16, 8), basinMat);
        basin.position.set(wx, 0.92, 0.28);
        g.add(basin);
        const mound = new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 5), wareMats[(w + idx) % 3]);
        mound.scale.set(1, 0.55, 1);
        mound.position.set(wx, 1.01, 0.28);
        g.add(mound);
      }

      // Garri/rice jute sacks + yellow palm-oil jerrycan beside stall
      for (let s = 0; s < 2; s++) {
        const sack = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.29, 0.72, 7), sackMat);
        sack.position.set(-1.35 + s * 0.54, 0.36, -0.58);
        g.add(sack);
      }
      const keg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.46, 0.22), kegMat);
      keg.position.set(1.38, 0.23, 0.65);
      g.add(keg);

      this._staticBatchGroup.add(g);
    });

    // Iconic Nigerian Market Umbrellas scattered near Mushin & Ojuelegba underbridge
    const umbrellas = [
      [19.5, 13.8, 0], [33.5, 13.8, 1], [-8.5, 13.2, 2], [-37.5, -13.5, 3], [22.0, -13.6, 0],
    ];
    for (const [ux, uz, cIdx] of umbrellas) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 2.35, 5), woodMat);
      pole.position.set(ux, 1.18, uz);
      this._staticBatchGroup.add(pole);
      const dome = new THREE.Mesh(new THREE.ConeGeometry(1.32, 0.45, 8), tarpMats[cIdx % tarpMats.length]);
      dome.position.set(ux, 2.38, uz);
      dome.castShadow = true;
      this._staticBatchGroup.add(dome);
    }
  }

  _buildRoadsideLifeProps() {
    // Authentic Lagos POS / Recharge Card Kiosks & Roadside Vulcanizer Tyre Stack
    const kioskBlue = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.60 });
    const kioskYellow = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.55 });
    const metalDark = new THREE.MeshStandardMaterial({ color: '#272b30', roughness: 0.65, metalness: 0.45 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: '#1f2124', roughness: 0.90 });
    this._ownedDisposables.push(kioskBlue, kioskYellow, metalDark, rubberMat);

    // MTN/POS street kiosks
    for (const [kx, kz, mat] of [[-29.5, -13.2, kioskYellow], [20.2, 13.4, kioskBlue]]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.15, 1.45), mat);
      box.position.set(kx, 1.08, kz);
      box.castShadow = true;
      this._staticBatchGroup.add(box);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.12, 1.85), metalDark);
      roof.position.set(kx, 2.22, kz);
      this._staticBatchGroup.add(roof);
    }

    // Vulcanizer roadside tyre stack (iconic on every Lagos mainland road!)
    const vx = -38.5; const vz = 13.2;
    for (let t = 0; t < 4; t++) {
      const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.12, 6, 12), rubberMat);
      tyre.rotation.x = Math.PI / 2;
      tyre.position.set(vx, 0.12 + t * 0.22, vz);
      this._staticBatchGroup.add(tyre);
    }
  }

  async _placePolyHavenStreetProps() {
    // Uses the 4 verified Phase 1 CC0 Poly Haven LOD models registered in manifest.json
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
        console.warn(`[MainlandStreetProps25] Could not load ${id}:`, err?.message);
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
        if (c.isMesh) {
          c.castShadow = false; // huge Android shadow-pass saving on tiny street clutter!
          c.receiveShadow = true;
        }
      });
      if (p.tier === 'extra') this._extraDetailGroup.add(clone);
      else this._polyHavenGroup.add(clone);
      if (clone.isLOD) this._polyLods.push(clone);
    }
  }

  setMood(moodKey) {
    if (this._lampGlowMat) {
      this._lampGlowMat.emissiveIntensity = moodKey === 'sunset' ? 1.85 : 0.18;
    }
  }

  applyQualityPreset(preset) {
    this._extraDetailGroup.visible = preset.id !== 'LOW';
  }

  update(dt, camera) {
    // 21-second Lagos Traffic Signal Cycle:
    //  0..11s  : EW GREEN,  NS RED,   Crosswalk WAIT
    // 11..13.5s: EW AMBER,  NS RED,   Crosswalk WAIT
    // 13.5..21s: EW RED,    NS GREEN, Crosswalk WALK (safe pedestrian road crossing!)
    this._signalTimer = (this._signalTimer + dt) % 21.0;
    let ew = 'GREEN';
    let ns = 'RED';
    let walk = false;

    if (this._signalTimer < 11.0) {
      ew = 'GREEN'; ns = 'RED'; walk = false;
    } else if (this._signalTimer < 13.5) {
      ew = 'AMBER'; ns = 'RED'; walk = false;
    } else {
      ew = 'RED'; ns = 'GREEN'; walk = true;
    }

    if (ew !== this.trafficSignal.ewPhase) {
      this.trafficSignal.ewPhase = ew;
      this.trafficSignal.nsPhase = ns;
      this.trafficSignal.crosswalkWalk = walk;

      const s = this._signalMats;
      if (s.ewRed) {
        s.ewRed.emissiveIntensity = ew === 'RED' ? 2.4 : 0.08;
        s.ewAmber.emissiveIntensity = ew === 'AMBER' ? 2.4 : 0.08;
        s.ewGreen.emissiveIntensity = ew === 'GREEN' ? 2.4 : 0.08;
        s.nsRed.emissiveIntensity = ns === 'RED' ? 2.4 : 0.08;
        s.nsAmber.emissiveIntensity = ns === 'AMBER' ? 2.4 : 0.08;
        s.nsGreen.emissiveIntensity = ns === 'GREEN' ? 2.4 : 0.08;
      }
    }

    for (const lod of this._polyLods) {
      lod.update(camera);
    }
  }

  dispose() {
    for (const d of this._ownedDisposables) d.dispose?.();
    assets.disposeObject3D(this.group, { disposeSharedTextures: false });
    this.scene.remove(this.group);
  }
}
