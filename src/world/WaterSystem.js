import * as THREE from 'three';
import assets from '../core/AssetManager.js';

/**
 * WaterSystem.js
 * ---------------------------------------------------------------------------
 * Reflective PBR Lagos Lagoon with animated procedural normal-map waves,
 * sky IBL reflections, and a concrete Victoria Island / Marina embankment
 * seawall along the shoreline.
 */
export default class WaterSystem {
  constructor(scene) {
    this.scene   = scene;
    this._group  = new THREE.Group();
    this._group.name = 'water';
    this._clock  = new THREE.Clock();
    this._normalTex = null;
    scene.add(this._group);
  }

  _createWaterNormalTexture() {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const d = img.data;

    // Seamless periodic multi-octave wave heightfield -> tangent-space normal map
    const h = (u, v) => {
      const a = Math.PI * 2;
      return (
        Math.sin(u * a * 3 + v * a * 2) * 0.35 +
        Math.cos(u * a * 5 - v * a * 4) * 0.25 +
        Math.sin(u * a * 8 + v * a * 7) * 0.15 +
        Math.cos(u * a * 12 + v * a * 3) * 0.10
      );
    };

    const eps = 1 / size;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const dx = (h(u + eps, v) - h(u - eps, v)) * 2.2;
        const dy = (h(u, v + eps) - h(u, v - eps)) * 2.2;
        const nx = -dx, ny = -dy, nz = 1.0;
        const len = Math.hypot(nx, ny, nz);
        const idx = (y * size + x) * 4;
        d[idx]     = Math.round(((nx / len) * 0.5 + 0.5) * 255);
        d[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
        d[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(28, 18);
    return tex;
  }

  build(options = {}) {
    const {
      width  = 700,
      length = 340,
      x      = 0,
      z      = 375,
    } = options;

    // Position lagoon right behind the southern edge of the 8x8 city (z ~ +205)
    const shoreZ = Math.max(206, z - length / 2);
    const lagoonCenterZ = shoreZ + length / 2;

    this._normalTex = this._createWaterNormalTexture();

    const waterGeo = new THREE.PlaneGeometry(width, length, 24, 16);
    waterGeo.rotateX(-Math.PI / 2);
    const pos = waterGeo.attributes.position;
    const originY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) originY[i] = pos.getY(i);
    waterGeo.userData.originY = originY;

    const waterMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#0c4c68'),
      roughness: 0.14,
      metalness: 0.12,
      reflectivity: 0.9,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      normalMap: this._normalTex,
      normalScale: new THREE.Vector2(0.55, 0.55),
      transparent: true,
      opacity: 0.92,
    });

    const lagoon = new THREE.Mesh(waterGeo, waterMat);
    lagoon.position.set(x, -0.35, lagoonCenterZ);
    lagoon.receiveShadow = true;
    lagoon.name = 'lagoon';
    this._group.add(lagoon);

    // ── Marina / Victoria Island Concrete Waterfront Embankment Wall ──────
    const wallMat = assets.createPBRMaterial('concrete_wall', {
      color: '#aba294',
      repeatX: 45,
      repeatY: 1,
      roughness: 0.9,
      normalScale: 0.7,
      cacheKey: 'lagos_marina_seawall',
    });

    const seawall = new THREE.Mesh(new THREE.BoxGeometry(width, 1.4, 3.2), wallMat);
    seawall.position.set(x, 0.1, shoreZ - 0.8);
    seawall.receiveShadow = true;
    seawall.castShadow = true;
    this._group.add(seawall);

    // Waterfront promenade walkway
    const promMat = assets.createPBRMaterial('pavers', {
      color: '#bdb19e',
      repeatX: 50,
      repeatY: 2,
      roughness: 0.88,
      cacheKey: 'lagos_marina_promenade',
    });
    const promenade = new THREE.Mesh(new THREE.BoxGeometry(width, 0.25, 6.0), promMat);
    promenade.position.set(x, 0.12, shoreZ - 4.8);
    promenade.receiveShadow = true;
    this._group.add(promenade);

    // Shoreline whitewater foam strip along seawall base
    const foamMat = new THREE.MeshStandardMaterial({
      color: '#cbe8f2',
      transparent: true,
      opacity: 0.35,
      roughness: 0.6,
    });
    const foam = new THREE.Mesh(new THREE.PlaneGeometry(width, 2.6), foamMat);
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(x, -0.22, shoreZ + 1.8);
    this._group.add(foam);

    return this._group;
  }

  update() {
    const t = this._clock.getElapsedTime();

    if (this._normalTex) {
      this._normalTex.offset.set(t * 0.025, t * 0.018);
    }

    const lagoon = this._group.getObjectByName('lagoon');
    if (!lagoon) return;

    const pos = lagoon.geometry.attributes.position;
    const originY = lagoon.geometry.userData.originY;
    if (!originY) return;

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const wave = Math.sin(vx * 0.03 + t * 0.9) * 0.12 +
                   Math.cos(vz * 0.05 + t * 0.7) * 0.09;
      pos.setY(i, originY[i] + wave);
    }
    pos.needsUpdate = true;
  }

  dispose() {
    this._normalTex?.dispose();
    this.scene.remove(this._group);
  }
}
