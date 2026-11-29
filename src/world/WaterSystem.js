import * as THREE from 'three';
import assets from '../core/AssetManager.js';
import { LAGOS_MAP_CONFIG } from './LagosRegions.js';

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
      width  = 1400,
      length = 420,
      x      = 0,
    } = options;

    // Lagos Lagoon shoreline starts cleanly south of the 12x12 city grid (z = 432)
    const shoreZ = LAGOS_MAP_CONFIG.shoreZ;
    const lagoonCenterZ = shoreZ + length / 2;

    this._normalTex = this._createWaterNormalTexture();

    const waterGeo = new THREE.PlaneGeometry(width, length, 2, 2);
    waterGeo.rotateX(-Math.PI / 2);

    // Lightweight reflective PBR Lagos Lagoon water (authentic deep coastal green-blue!)
    const waterMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#195d6e'),
      roughness: 0.14,
      metalness: 0.28,
      normalMap: this._normalTex,
      normalScale: new THREE.Vector2(0.55, 0.55),
    });

    const lagoon = new THREE.Mesh(waterGeo, waterMat);
    lagoon.position.set(x, -0.25, lagoonCenterZ);
    lagoon.receiveShadow = false;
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

    // Flush waterfront promenade walkway (zero foot sinking!)
    const promMat = assets.createPBRMaterial('pavers', {
      color: '#c4bcb0',
      repeatX: 50,
      repeatY: 2,
      roughness: 0.86,
      cacheKey: 'lagos_marina_promenade',
    });
    const promGeo = new THREE.PlaneGeometry(width, 6.4);
    promGeo.rotateX(-Math.PI / 2);
    const promenade = new THREE.Mesh(promGeo, promMat);
    promenade.position.set(x, 0.018, shoreZ - 4.8);
    promenade.receiveShadow = true;
    this._group.add(promenade);

    // Authentic Lagos Lagoon White Concrete Yacht Jetty & Moored Lagos Speedboats!
    const jettyMat = new THREE.MeshStandardMaterial({ color: '#eef2f6', roughness: 0.65 });
    const postMat  = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6, metalness: 0.5 });
    const boatWhite = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3, metalness: 0.25 });
    const boatRed   = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.35, metalness: 0.3 });

    for (const jx of [-90, 95]) {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(16, 0.45, 22), jettyMat);
      deck.position.set(jx, 0.12, shoreZ + 11);
      deck.receiveShadow = true;
      this._group.add(deck);

      for (const px of [-7.2, 0, 7.2]) {
        for (const pz of [4, 12, 20]) {
          const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 2.2, 6), postMat);
          piling.position.set(jx + px, -0.8, shoreZ + pz);
          this._group.add(piling);
        }
      }

      // Moored Lagos Lagoon speedboat drifting beside jetty!
      const bx = jx + 14;
      const bz = shoreZ + 28;
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, 7.2), boatWhite);
      hull.position.set(bx, -0.05, bz);
      hull.rotation.y = 0.25;
      this._group.add(hull);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.24, 6.8), boatRed);
      stripe.position.set(bx, 0.14, bz);
      stripe.rotation.y = 0.25;
      this._group.add(stripe);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.9, 2.8), boatWhite);
      cabin.position.set(bx, 0.72, bz - 0.5);
      cabin.rotation.y = 0.25;
      this._group.add(cabin);
    }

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
  }

  dispose() {
    this._normalTex?.dispose();
    this.scene.remove(this._group);
  }
}
