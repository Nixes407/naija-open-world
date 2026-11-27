import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import assets from '../core/AssetManager.js';

/**
 * RoadNetwork.js
 * ---------------------------------------------------------------------------
 * Builds realistic Lagos asphalt avenues, intersections with zebra crossings,
 * interlocking-paver raised sidewalks, painted yellow/black kerbs, and iconic
 * Lagos concrete roadside drainage gutters with concrete bridge slabs.
 *
 * Uses Poly Haven CC0 PBR textures (asphalt + concrete pavers) and instanced
 * road markings to stay sharp at high framerates on mobile devices.
 */
export default class RoadNetwork {
  constructor(scene, world = null) {
    this.scene  = scene;
    this._world = world;
    this._group = new THREE.Group();
    this._group.name = 'roads';
    scene.add(this._group);
    this._bodies = [];
  }

  _addPavementBody(px, py, pz, halfX, halfY, halfZ) {
    if (!this._world) return null;
    const shape = new CANNON.Box(new CANNON.Vec3(halfX, halfY, halfZ));
    const body = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
    body.addShape(shape);
    body.position.set(px, py, pz);
    this._world.addBody(body);
    this._bodies.push(body);
    return body;
  }

  _createKerbStripeTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 32;
    const ctx = c.getContext('2d');
    for (let x = 0; x < 256; x += 64) {
      ctx.fillStyle = '#e5b822'; // Lagos yellow kerb paint
      ctx.fillRect(x, 0, 32, 32);
      ctx.fillStyle = '#242629'; // Charcoal kerb stripe
      ctx.fillRect(x + 32, 0, 32, 32);
    }
    // Slight tropical road grime along bottom
    ctx.fillStyle = 'rgba(80, 62, 42, 0.35)';
    ctx.fillRect(0, 22, 256, 10);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  build(options = {}) {
    const {
      gridCols  = 8,
      gridRows  = 8,
      blockSize = 40,
      roadWidth = 10,
    } = options;

    const step   = blockSize + roadWidth;
    const offX   = -(gridCols - 1) * step / 2;
    const offZ   = -(gridRows - 1) * step / 2;
    const totalW = gridCols * step + roadWidth;
    const totalL = gridRows * step + roadWidth;

    // ── Shared PBR Materials ───────────────────────────────────────────────
    const asphaltHMat = assets.createPBRMaterial('asphalt', {
      color: '#6b6f75',
      repeatX: Math.round(totalW / 8),
      repeatY: 1.5,
      roughness: 0.88,
      metalness: 0.04,
      normalScale: 0.9,
      cacheKey: 'lagos_asphalt_h',
    });

    const asphaltVMat = assets.createPBRMaterial('asphalt', {
      color: '#6b6f75',
      repeatX: 1.5,
      repeatY: Math.round(totalL / 8),
      roughness: 0.88,
      metalness: 0.04,
      normalScale: 0.9,
      cacheKey: 'lagos_asphalt_v',
    });

    const intersectionMat = assets.createPBRMaterial('asphalt', {
      color: '#5f636a',
      repeatX: 2,
      repeatY: 2,
      roughness: 0.86,
      metalness: 0.04,
      normalScale: 0.85,
      cacheKey: 'lagos_asphalt_cross',
    });

    const paverBlockMat = assets.createPBRMaterial('pavers', {
      color: '#b8aa96',
      repeatX: Math.round(blockSize / 3),
      repeatY: 1,
      roughness: 0.92,
      metalness: 0.02,
      normalScale: 0.8,
      cacheKey: 'lagos_paver_sidewalk',
    });

    const kerbTex = this._createKerbStripeTexture();
    kerbTex.repeat.set(Math.round(blockSize / 4), 1);
    const kerbMat = new THREE.MeshStandardMaterial({
      map: kerbTex,
      roughness: 0.85,
      metalness: 0.05,
    });

    const gutterMat = new THREE.MeshStandardMaterial({
      color: '#2c2925',
      roughness: 0.95,
      metalness: 0.02,
    });

    const slabMat = assets.createPBRMaterial('concrete_wall', {
      color: '#9e9589',
      repeatX: 1,
      repeatY: 1,
      roughness: 0.92,
      normalScale: 0.6,
      cacheKey: 'lagos_gutter_slab',
    });

    const yellowLineMat = new THREE.MeshStandardMaterial({
      color: '#f2c12e',
      roughness: 0.72,
      metalness: 0.02,
    });

    const whitePaintMat = new THREE.MeshStandardMaterial({
      color: '#e6e4dc',
      roughness: 0.78,
      metalness: 0.02,
    });

    // ── Main Asphalt Ribbons (Horizontal + Vertical) ───────────────────────
    const hRoadGeo = new THREE.PlaneGeometry(totalW, roadWidth);
    hRoadGeo.rotateX(-Math.PI / 2);
    for (let r = 0; r <= gridRows; r++) {
      const z = offZ - roadWidth / 2 - blockSize / 2 + r * step;
      const road = new THREE.Mesh(hRoadGeo, asphaltHMat);
      road.position.set(0, 0.012, z);
      road.receiveShadow = true;
      this._group.add(road);
    }

    const vRoadGeo = new THREE.PlaneGeometry(roadWidth, totalL);
    vRoadGeo.rotateX(-Math.PI / 2);
    for (let c = 0; c <= gridCols; c++) {
      const x = offX - roadWidth / 2 - blockSize / 2 + c * step;
      const road = new THREE.Mesh(vRoadGeo, asphaltVMat);
      road.position.set(x, 0.016, 0);
      road.receiveShadow = true;
      this._group.add(road);
    }

    // ── Clean Intersection Asphalt Pads + Zebra Crossings ──────────────────
    const interGeo = new THREE.PlaneGeometry(roadWidth + 0.4, roadWidth + 0.4);
    interGeo.rotateX(-Math.PI / 2);

    const zebraMatrices = [];
    const dummy = new THREE.Object3D();

    for (let r = 0; r <= gridRows; r++) {
      for (let c = 0; c <= gridCols; c++) {
        const x = offX - roadWidth / 2 - blockSize / 2 + c * step;
        const z = offZ - roadWidth / 2 - blockSize / 2 + r * step;

        const pad = new THREE.Mesh(interGeo, intersectionMat);
        pad.position.set(x, 0.022, z);
        pad.receiveShadow = true;
        this._group.add(pad);

        // Zebra crosswalk stripes on interior road approaches
        const stripeOffsets = [-3.0, -1.8, -0.6, 0.6, 1.8, 3.0];
        const edgeDist = roadWidth / 2 + 1.3;
        if (c < gridCols) {
          for (const s of stripeOffsets) {
            dummy.position.set(x + edgeDist, 0.028, z + s);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(2.0, 1, 0.55);
            dummy.updateMatrix();
            zebraMatrices.push(dummy.matrix.clone());
          }
        }
        if (r < gridRows) {
          for (const s of stripeOffsets) {
            dummy.position.set(x + s, 0.028, z + edgeDist);
            dummy.rotation.set(0, Math.PI / 2, 0);
            dummy.scale.set(2.0, 1, 0.55);
            dummy.updateMatrix();
            zebraMatrices.push(dummy.matrix.clone());
          }
        }
      }
    }

    // ── Instanced Dashed Center Lines + Edge Lines ─────────────────────────
    const dashMatrices = [];
    const dashLen = 3.2;
    const dashStep = 6.5;

    // Horizontal segment dashes between intersections
    for (let r = 0; r <= gridRows; r++) {
      const z = offZ - roadWidth / 2 - blockSize / 2 + r * step;
      for (let c = 0; c < gridCols; c++) {
        const segCenterX = offX + c * step;
        const startX = segCenterX - blockSize / 2 + 4;
        const endX = segCenterX + blockSize / 2 - 4;
        for (let dx = startX; dx <= endX; dx += dashStep) {
          dummy.position.set(dx, 0.028, z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(dashLen, 1, 0.16);
          dummy.updateMatrix();
          dashMatrices.push(dummy.matrix.clone());
        }
      }
    }

    // Vertical segment dashes between intersections
    for (let c = 0; c <= gridCols; c++) {
      const x = offX - roadWidth / 2 - blockSize / 2 + c * step;
      for (let r = 0; r < gridRows; r++) {
        const segCenterZ = offZ + r * step;
        const startZ = segCenterZ - blockSize / 2 + 4;
        const endZ = segCenterZ + blockSize / 2 - 4;
        for (let dz = startZ; dz <= endZ; dz += dashStep) {
          dummy.position.set(x, 0.028, dz);
          dummy.rotation.set(0, Math.PI / 2, 0);
          dummy.scale.set(dashLen, 1, 0.16);
          dummy.updateMatrix();
          dashMatrices.push(dummy.matrix.clone());
        }
      }
    }

    const markGeo = new THREE.PlaneGeometry(1, 1);
    markGeo.rotateX(-Math.PI / 2);

    if (dashMatrices.length > 0) {
      const dashInst = new THREE.InstancedMesh(markGeo, yellowLineMat, dashMatrices.length);
      dashMatrices.forEach((m, i) => dashInst.setMatrixAt(i, m));
      dashInst.instanceMatrix.needsUpdate = true;
      dashInst.receiveShadow = true;
      this._group.add(dashInst);
    }

    if (zebraMatrices.length > 0) {
      const zebraInst = new THREE.InstancedMesh(markGeo, whitePaintMat, zebraMatrices.length);
      zebraMatrices.forEach((m, i) => zebraInst.setMatrixAt(i, m));
      zebraInst.instanceMatrix.needsUpdate = true;
      zebraInst.receiveShadow = true;
      this._group.add(zebraInst);
    }

    // ── Block Perimeter Sidewalks, Painted Kerbs & Lagos Drainage Gutters ─
    // Built cleanly around each city block (never blocking intersections!).
    // No sharp vertical-wall CANNON boxes so the player walks freely between
    // sidewalks and roadways without getting trapped on curbs.
    const paveH = 0.09;
    const paveW = 2.0;
    const kerbW = 0.22;
    const gutterW = 0.48;
    const sideLen = blockSize - 0.6;

    const paveHGeo = new THREE.BoxGeometry(sideLen, paveH, paveW);
    const paveVGeo = new THREE.BoxGeometry(paveW, paveH, sideLen - paveW * 2);
    const kerbHGeo = new THREE.BoxGeometry(sideLen, paveH + 0.01, kerbW);
    const kerbVGeo = new THREE.BoxGeometry(kerbW, paveH + 0.01, sideLen - paveW * 2);
    const gutterHGeo = new THREE.BoxGeometry(sideLen, 0.05, gutterW);
    const gutterVGeo = new THREE.BoxGeometry(gutterW, 0.05, sideLen - paveW * 2);

    const slabMatrices = [];

    for (let r = 0; r < gridRows; r++) {
      for (let c = 0; c < gridCols; c++) {
        const cx = offX + c * step;
        const cz = offZ + r * step;
        const edge = blockSize / 2;

        // Top & Bottom sidewalks (along X)
        for (const sign of [-1, 1]) {
          const pz = cz + sign * (edge - paveW / 2);
          const pave = new THREE.Mesh(paveHGeo, paverBlockMat);
          pave.position.set(cx, paveH / 2, pz);
          pave.receiveShadow = true;
          this._group.add(pave);

          // Yellow/black painted kerb facing road
          const kerb = new THREE.Mesh(kerbHGeo, kerbMat);
          kerb.position.set(cx, paveH / 2, cz + sign * (edge - kerbW / 2));
          kerb.receiveShadow = true;
          this._group.add(kerb);

          // Concrete drainage gutter tucked beside kerb on road side
          const gutter = new THREE.Mesh(gutterHGeo, gutterMat);
          gutter.position.set(cx, 0.025, cz + sign * (edge + gutterW / 2));
          gutter.receiveShadow = true;
          this._group.add(gutter);

          // Concrete bridge slabs spanning gutter at shop/compound entrances
          for (const bx of [-10, 0, 10]) {
            dummy.position.set(cx + bx, 0.09, cz + sign * (edge + gutterW / 2));
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(2.4, 0.12, gutterW + 0.35);
            dummy.updateMatrix();
            slabMatrices.push(dummy.matrix.clone());
          }

          // Static physics collider for raised sidewalk
          // Visually steppable curb — intentionally no sharp blocking side-wall body
        }

        // Left & Right sidewalks (along Z)
        for (const sign of [-1, 1]) {
          const px = cx + sign * (edge - paveW / 2);
          const pave = new THREE.Mesh(paveVGeo, paverBlockMat);
          pave.position.set(px, paveH / 2, cz);
          pave.receiveShadow = true;
          this._group.add(pave);

          const kerb = new THREE.Mesh(kerbVGeo, kerbMat);
          kerb.position.set(cx + sign * (edge - kerbW / 2), paveH / 2, cz);
          kerb.receiveShadow = true;
          this._group.add(kerb);

          const gutter = new THREE.Mesh(gutterVGeo, gutterMat);
          gutter.position.set(cx + sign * (edge + gutterW / 2), 0.025, cz);
          gutter.receiveShadow = true;
          this._group.add(gutter);

          for (const bz of [-8, 8]) {
            dummy.position.set(cx + sign * (edge + gutterW / 2), 0.09, cz + bz);
            dummy.rotation.set(0, Math.PI / 2, 0);
            dummy.scale.set(2.4, 0.12, gutterW + 0.35);
            dummy.updateMatrix();
            slabMatrices.push(dummy.matrix.clone());
          }
        }
      }
    }

    if (slabMatrices.length > 0) {
      const slabGeo = new THREE.BoxGeometry(1, 1, 1);
      const slabInst = new THREE.InstancedMesh(slabGeo, slabMat, slabMatrices.length);
      slabMatrices.forEach((m, i) => slabInst.setMatrixAt(i, m));
      slabInst.instanceMatrix.needsUpdate = true;
      slabInst.castShadow = false;
      slabInst.receiveShadow = true;
      this._group.add(slabInst);
    }

    // Batch ~860 static road/sidewalk/kerb/gutter meshes into ~10 draw calls!
    assets.batchStaticGroup(this._group, { quadrants: false });

    return this._group;
  }

  dispose() {
    if (this._world) {
      this._bodies.forEach(b => this._world.removeBody(b));
      this._bodies = [];
    }
    this.scene.remove(this._group);
  }
}
