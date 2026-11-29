import * as THREE from 'three';
import assets from '../core/AssetManager.js';
import { mulberry32 } from '../core/Renderer.js';
import { getRegionForCell, LAGOS_MAP_CONFIG } from './LagosRegions.js';

/**
 * RoadNetwork.js (4-Region Expanded 1,300m Lagos Road System)
 * ---------------------------------------------------------------------------
 * Builds region-authentic Lagos roads & pavements across the 12x12 grid
 * (54m blocks, 14m wide avenues -> 830m x 830m road network):
 *
 *   - RURAL (Epe/Ibeju, NW):       Dusty red laterite earth tracks, sandy verges,
 *                                  no painted markings, no concrete gutters
 *   - GHETTO (Ajegunle/Mushin, NE): Cracked weathered asphalt, dark potholes,
 *                                  open concrete drainage gutters + plank slabs
 *   - FIRST CLASS (Lekki/VI, SW):  Smooth dark tarred roads, crisp zebra crossings,
 *                                  yellow/black painted kerbs & paver sidewalks
 *   - CELEBRITIES (Banana Island): Immaculate luxury estate charcoal boulevards,
 *                                  pristine travertine stone kerbs & walkways
 *
 * All curbs are visual 9cm step-ups (no sharp vertical CANNON walls) so players
 * walk smoothly between pavements and roads everywhere. Static meshes batch
 * into 4 regional spatial quadrants for mobile 60fps frustum culling!
 */
export default class RoadNetwork {
  constructor(scene, physicsWorld) {
    this.scene   = scene;
    this._world  = physicsWorld;
    this._group  = new THREE.Group();
    this._group.name = 'roads';
    scene.add(this._group);
    this._bodies = [];
  }

  _createKerbTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 32;
    const ctx = c.getContext('2d');
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#E8B923' : '#1E2022';
      ctx.fillRect(i * 32, 0, 32, 32);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(8, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  build(options = {}) {
    const {
      gridCols  = LAGOS_MAP_CONFIG.gridCols,
      gridRows  = LAGOS_MAP_CONFIG.gridRows,
      blockSize = LAGOS_MAP_CONFIG.blockSize,
      roadWidth = LAGOS_MAP_CONFIG.roadWidth,
    } = options;

    const rand = mulberry32(0x40AD51A6);
    const step = blockSize + roadWidth;
    const offX = -(gridCols - 1) * step / 2;
    const offZ = -(gridRows - 1) * step / 2;
    const halfCity = (gridCols * step + roadWidth) / 2;

    // ── Region-Specific Road & Sidewalk Materials (New Poly Haven PBR!) ───
    const lateriteRoadMat = assets.createPBRMaterial('laterite_road', {
      color: '#c88b5a',
      repeatX: 4,
      repeatY: 1,
      roughness: 0.96,
      normalScale: 1.0,
      cacheKey: 'road_rural_laterite',
    });

    const ghettoAsphaltMat = assets.createPBRMaterial('road_damaged', {
      color: '#9c9e9f',
      repeatX: 4,
      repeatY: 1,
      roughness: 0.94,
      normalScale: 1.05,
      cacheKey: 'road_ghetto_worn',
    });

    const firstClassAsphaltMat = assets.createPBRMaterial('asphalt', {
      color: '#52565c',
      repeatX: 4,
      repeatY: 1,
      roughness: 0.84,
      normalScale: 0.72,
      cacheKey: 'road_first_class',
    });

    const luxuryAsphaltMat = assets.createPBRMaterial('asphalt', {
      color: '#3e434a',
      repeatX: 4,
      repeatY: 1,
      roughness: 0.76,
      normalScale: 0.52,
      cacheKey: 'road_celebrity_luxury',
    });

    const highwayMat = assets.createPBRMaterial('asphalt', {
      color: '#4c5056',
      repeatX: 55,
      repeatY: 1,
      roughness: 0.85,
      normalScale: 0.75,
      cacheKey: 'road_central_highway',
    });

    const ghettoPaverMat = assets.createPBRMaterial('concrete_wall', {
      color: '#a3998b',
      repeatX: 4,
      repeatY: 1,
      roughness: 0.95,
      normalScale: 0.85,
      cacheKey: 'sidewalk_ghetto',
    });

    const firstClassPaverMat = assets.createPBRMaterial('interlock_pavers', {
      color: '#cec6b8',
      repeatX: 6,
      repeatY: 1,
      roughness: 0.86,
      normalScale: 0.78,
      cacheKey: 'sidewalk_first_class',
    });

    const luxuryStoneWalkMat = assets.createPBRMaterial('luxury_stone', {
      color: '#e5e0d5',
      repeatX: 6,
      repeatY: 1,
      roughness: 0.72,
      normalScale: 0.52,
      cacheKey: 'sidewalk_luxury',
    });

    const kerbMat = new THREE.MeshStandardMaterial({
      map: this._createKerbTexture(),
      roughness: 0.78,
    });
    const luxuryKerbMat = new THREE.MeshStandardMaterial({
      color: '#e6e1d6',
      roughness: 0.65,
    });
    const gutterMat = new THREE.MeshStandardMaterial({
      color: '#2b2d2f',
      roughness: 0.95,
    });
    const slabMat = assets.createPBRMaterial('concrete_wall', {
      color: '#aba396',
      repeatX: 1,
      repeatY: 1,
      roughness: 0.92,
      cacheKey: 'lagos_gutter_slab',
    });
    const potholeMat = new THREE.MeshStandardMaterial({
      color: '#241f1c',
      roughness: 0.98,
    });
    const yellowLineMat = new THREE.MeshStandardMaterial({ color: '#E8B923', roughness: 0.82 });
    const whitePaintMat = new THREE.MeshStandardMaterial({ color: '#EAEAEA', roughness: 0.84 });

    const roadMatForRegion = (reg) => {
      const t = reg?.tierId || reg;
      if (t === 'rural') return lateriteRoadMat;
      if (t === 'ghetto') return ghettoAsphaltMat;
      if (t === 'first_class') return firstClassAsphaltMat;
      return luxuryAsphaltMat;
    };

    // ── 2 Cross-Lagos Spine Expressways dividing the 4 Regions (x=0 & z=0) ─
    const spineH = new THREE.Mesh(new THREE.PlaneGeometry(halfCity * 2, roadWidth), highwayMat);
    spineH.rotation.x = -Math.PI / 2;
    spineH.position.set(0, 0.022, 0);
    spineH.receiveShadow = true;
    this._group.add(spineH);

    const spineV = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth, halfCity * 2), highwayMat);
    spineV.rotation.x = -Math.PI / 2;
    spineV.position.set(0, 0.023, 0);
    spineV.receiveShadow = true;
    this._group.add(spineV);

    // ── Per-Region Street Segments & Intersections ─────────────────────────
    const segHGeo = new THREE.PlaneGeometry(step, roadWidth);
    segHGeo.rotateX(-Math.PI / 2);
    const segVGeo = new THREE.PlaneGeometry(roadWidth, step);
    segVGeo.rotateX(-Math.PI / 2);
    const interGeo = new THREE.PlaneGeometry(roadWidth + 0.5, roadWidth + 0.5);
    interGeo.rotateX(-Math.PI / 2);

    const dashMatrices = [];
    const zebraMatrices = [];
    const slabMatrices = [];
    const potholeMatrices = [];
    const dummy = new THREE.Object3D();

    // Horizontal road segments between block rows
    for (let r = 0; r <= gridRows; r++) {
      const z = offZ - roadWidth / 2 - blockSize / 2 + r * step;
      if (Math.abs(z) < 1) continue; // handled by central E-W expressway
      const rowIdx = Math.min(gridRows - 1, Math.max(0, r === gridRows ? gridRows - 1 : r));
      for (let c = 0; c < gridCols; c++) {
        const cx = offX + c * step;
        const reg = getRegionForCell(rowIdx, c, gridRows, gridCols);
        const seg = new THREE.Mesh(segHGeo, roadMatForRegion(reg));
        seg.position.set(cx, 0.016, z);
        seg.receiveShadow = true;
        this._group.add(seg);

        // Dashed center markings (skipped in unpaved Rural Epe!)
        if (reg.roads.hasMarkings) {
          for (let dx = -blockSize / 2 + 5; dx <= blockSize / 2 - 5; dx += 8) {
            dummy.position.set(cx + dx, 0.028, z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(3.5, 1, 0.18);
            dummy.updateMatrix();
            dashMatrices.push(dummy.matrix.clone());
          }
        }

        // Authentic weathered potholes ONLY on Ghetto (Ajegunle/Mushin) roads!
        if (reg.roads.hasPotholes && rand() < 0.65) {
          for (let p = 0; p < 2; p++) {
            dummy.position.set(cx + (rand() - 0.5) * 32, 0.026, z + (rand() - 0.5) * 8);
            dummy.rotation.set(0, rand() * Math.PI, 0);
            dummy.scale.set(0.9 + rand() * 1.1, 1, 0.7 + rand() * 0.9);
            dummy.updateMatrix();
            potholeMatrices.push(dummy.matrix.clone());
          }
        }
      }
    }

    // Vertical road segments between block columns
    for (let c = 0; c <= gridCols; c++) {
      const x = offX - roadWidth / 2 - blockSize / 2 + c * step;
      if (Math.abs(x) < 1) continue; // handled by central N-S spine
      const colIdx = Math.min(gridCols - 1, Math.max(0, c === gridCols ? gridCols - 1 : c));
      for (let r = 0; r < gridRows; r++) {
        const cz = offZ + r * step;
        const reg = getRegionForCell(r, colIdx, gridRows, gridCols);
        const seg = new THREE.Mesh(segVGeo, roadMatForRegion(reg));
        seg.position.set(x, 0.019, cz);
        seg.receiveShadow = true;
        this._group.add(seg);

        if (reg.roads.hasMarkings) {
          for (let dz = -blockSize / 2 + 5; dz <= blockSize / 2 - 5; dz += 8) {
            dummy.position.set(x, 0.028, cz + dz);
            dummy.rotation.set(0, Math.PI / 2, 0);
            dummy.scale.set(3.5, 1, 0.18);
            dummy.updateMatrix();
            dashMatrices.push(dummy.matrix.clone());
          }
        }

        if (reg.roads.hasPotholes && rand() < 0.55) {
          dummy.position.set(x + (rand() - 0.5) * 8, 0.026, cz + (rand() - 0.5) * 32);
          dummy.rotation.set(0, rand() * Math.PI, 0);
          dummy.scale.set(0.9 + rand() * 1.1, 1, 0.7 + rand() * 0.9);
          dummy.updateMatrix();
          potholeMatrices.push(dummy.matrix.clone());
        }
      }
    }

    // Intersections + Zebra Crossings (First Class, Celebrities & Spine Expressways)
    for (let r = 0; r <= gridRows; r++) {
      for (let c = 0; c <= gridCols; c++) {
        const x = offX - roadWidth / 2 - blockSize / 2 + c * step;
        const z = offZ - roadWidth / 2 - blockSize / 2 + r * step;
        const reg = getRegionForCell(
          Math.min(gridRows - 1, r),
          Math.min(gridCols - 1, c),
          gridRows, gridCols
        );
        const onSpine = Math.abs(x) < 1 || Math.abs(z) < 1;
        const padMat = onSpine ? firstClassAsphaltMat : roadMatForRegion(reg);
        const pad = new THREE.Mesh(interGeo, padMat);
        pad.position.set(x, 0.024, z);
        pad.receiveShadow = true;
        this._group.add(pad);

        if (reg.roads.hasKerbs || onSpine) {
          const stripes = [-4.0, -2.4, -0.8, 0.8, 2.4, 4.0];
          const edgeDist = roadWidth / 2 + 1.5;
          if (c < gridCols) {
            for (const s of stripes) {
              dummy.position.set(x + edgeDist, 0.030, z + s);
              dummy.rotation.set(0, 0, 0);
              dummy.scale.set(2.2, 1, 0.6);
              dummy.updateMatrix();
              zebraMatrices.push(dummy.matrix.clone());
            }
          }
          if (r < gridRows) {
            for (const s of stripes) {
              dummy.position.set(x + s, 0.030, z + edgeDist);
              dummy.rotation.set(0, Math.PI / 2, 0);
              dummy.scale.set(2.2, 1, 0.6);
              dummy.updateMatrix();
              zebraMatrices.push(dummy.matrix.clone());
            }
          }
        }
      }
    }

    // ── Block Sidewalks, Kerbs & Ghetto Open Drainage Gutters ──────────────
    // Sleek 2.4cm flush kerbs so player feet NEVER sink into sidewalks or aprons!
    const paveH = 0.024;
    const paveW = 2.4;
    const kerbW = 0.24;
    const gutterW = 0.52;
    const sideLen = blockSize - 0.6;

    const paveHGeo = new THREE.BoxGeometry(sideLen, paveH, paveW);
    const paveVGeo = new THREE.BoxGeometry(paveW, paveH, sideLen - paveW * 2);
    const kerbHGeo = new THREE.BoxGeometry(sideLen, paveH + 0.01, kerbW);
    const kerbVGeo = new THREE.BoxGeometry(kerbW, paveH + 0.01, sideLen);
    const gutterHGeo = new THREE.BoxGeometry(sideLen, 0.05, gutterW);
    const gutterVGeo = new THREE.BoxGeometry(gutterW, 0.05, sideLen);

    for (let r = 0; r < gridRows; r++) {
      for (let c = 0; c < gridCols; c++) {
        const cx = offX + c * step;
        const cz = offZ + r * step;
        const reg = getRegionForCell(r, c, gridRows, gridCols);

        // Rural Epe has natural dusty laterite verges (no urban concrete sidewalks!)
        if (reg.tierId === 'rural') continue;

        const walkMat = reg.tierId === 'ghetto'
          ? ghettoPaverMat
          : reg.tierId === 'first_class'
            ? firstClassPaverMat
            : luxuryStoneWalkMat;
        const kMat = reg.tierId === 'celebrities' ? luxuryKerbMat : kerbMat;
        const edge = blockSize / 2;

        // North & South sidewalks
        for (const sign of [-1, 1]) {
          const pz = cz + sign * (edge - paveW / 2);
          const pave = new THREE.Mesh(paveHGeo, walkMat);
          pave.position.set(cx, paveH / 2, pz);
          pave.receiveShadow = true;
          this._group.add(pave);

          if (reg.roads.hasKerbs) {
            const kerb = new THREE.Mesh(kerbHGeo, kMat);
            kerb.position.set(cx, paveH / 2, cz + sign * (edge - kerbW / 2));
            kerb.receiveShadow = true;
            this._group.add(kerb);
          }

          // Open Lagos concrete drainage gutters + crossing slabs in Ghetto!
          if (reg.roads.hasGutters) {
            const gutter = new THREE.Mesh(gutterHGeo, gutterMat);
            gutter.position.set(cx, 0.025, cz + sign * (edge + gutterW / 2));
            this._group.add(gutter);

            for (const bx of [-12, 0, 12]) {
              dummy.position.set(cx + bx, 0.018, cz + sign * (edge + gutterW / 2));
              dummy.rotation.set(0, 0, 0);
              dummy.scale.set(2.8, 0.03, gutterW + 0.35);
              dummy.updateMatrix();
              slabMatrices.push(dummy.matrix.clone());
            }
          }
        }

        // East & West sidewalks
        for (const sign of [-1, 1]) {
          const px = cx + sign * (edge - paveW / 2);
          const pave = new THREE.Mesh(paveVGeo, walkMat);
          pave.position.set(px, paveH / 2, cz);
          pave.receiveShadow = true;
          this._group.add(pave);

          if (reg.roads.hasKerbs) {
            const kerb = new THREE.Mesh(kerbVGeo, kMat);
            kerb.position.set(cx + sign * (edge - kerbW / 2), paveH / 2, cz);
            kerb.receiveShadow = true;
            this._group.add(kerb);
          }

          if (reg.roads.hasGutters) {
            const gutter = new THREE.Mesh(gutterVGeo, gutterMat);
            gutter.position.set(cx + sign * (edge + gutterW / 2), 0.025, cz);
            this._group.add(gutter);

            for (const bz of [-12, 12]) {
              dummy.position.set(cx + sign * (edge + gutterW / 2), 0.08, cz + bz);
              dummy.rotation.set(0, Math.PI / 2, 0);
              dummy.scale.set(2.8, 0.10, gutterW + 0.35);
              dummy.updateMatrix();
              slabMatrices.push(dummy.matrix.clone());
            }
          }
        }
      }
    }

    // ── Emit Instanced Markings, Slabs & Ghetto Potholes ───────────────────
    const markGeo = new THREE.PlaneGeometry(1, 1);
    markGeo.rotateX(-Math.PI / 2);

    if (dashMatrices.length > 0) {
      const dashInst = new THREE.InstancedMesh(markGeo, yellowLineMat, dashMatrices.length);
      dashMatrices.forEach((m, i) => dashInst.setMatrixAt(i, m));
      dashInst.instanceMatrix.needsUpdate = true;
      this._group.add(dashInst);
    }

    if (zebraMatrices.length > 0) {
      const zebraInst = new THREE.InstancedMesh(markGeo, whitePaintMat, zebraMatrices.length);
      zebraMatrices.forEach((m, i) => zebraInst.setMatrixAt(i, m));
      zebraInst.instanceMatrix.needsUpdate = true;
      this._group.add(zebraInst);
    }

    if (potholeMatrices.length > 0) {
      const holeGeo = new THREE.CircleGeometry(0.9, 8);
      holeGeo.rotateX(-Math.PI / 2);
      const holeInst = new THREE.InstancedMesh(holeGeo, potholeMat, potholeMatrices.length);
      potholeMatrices.forEach((m, i) => holeInst.setMatrixAt(i, m));
      holeInst.instanceMatrix.needsUpdate = true;
      this._group.add(holeInst);
    }

    if (slabMatrices.length > 0) {
      const slabGeo = new THREE.BoxGeometry(1, 1, 1);
      const slabInst = new THREE.InstancedMesh(slabGeo, slabMat, slabMatrices.length);
      slabMatrices.forEach((m, i) => slabInst.setMatrixAt(i, m));
      slabInst.instanceMatrix.needsUpdate = true;
      this._group.add(slabInst);
    }

    // Batch all static roads/sidewalks/kerbs into 4 regional quadrants for mobile 60fps!
    assets.batchStaticGroup(this._group, { quadrants: true, cellSize: 430 });
    return this._group;
  }

  dispose() {
    this.scene.remove(this._group);
  }
}
