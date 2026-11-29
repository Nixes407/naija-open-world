import * as THREE from 'three';
import assets from '../core/AssetManager.js';

/**
 * LagosBillboards.js
 * ---------------------------------------------------------------------------
 * Unmistakable Lagos visual identity along every major avenue & expressway:
 *   1. 16 Towering Steel-Truss Monopole Highway Billboards (double-sided,
 *      with steel columns, catwalk beams & glowing overhead floodlights)
 *   2. 4 Overhead Green/White Lagos Expressway Directional Gantries spanning
 *      cleanly across the 14m Spine, Oshodi & VI roads (7.4m clearance)
 *   3. 16 Vivid Eye-Level Nigerian Street Shop Signboards & POS/Salon Pylons
 *
 * Every mesh is collapsed via `assets.batchStaticGroup()` for minimal GPU draw calls.
 */

const BILLBOARD_ADS = [
  { brand: 'MTN 5G', headline: 'EVERYWHERE YOU GO', sub: 'LAGOS ULTRA-FAST 5G · *312#', bg: '#FFCC00', fg: '#111111', accent: '#FFFFFF', pill: '#111111', pillFg: '#FFCC00' },
  { brand: 'AIRTEL 5G', headline: 'THE SMARTPHONE NETWORK', sub: 'DOUBLE DATA DEY FOR LAGOS!', bg: '#E40000', fg: '#FFFFFF', accent: '#FFEB3B', pill: '#FFFFFF', pillFg: '#D50000' },
  { brand: 'GTBank', headline: 'PROUDLY AFRICAN', sub: 'BANKING MADE EASY · *737#', bg: '#DD4F05', fg: '#FFFFFF', accent: '#FFE0B2', pill: '#FFFFFF', pillFg: '#DD4F05' },
  { brand: 'DANGOTE', headline: 'BUILDING AFRICA TOGETHER', sub: 'CEMENT · REFINERY · SUGAR · SALT', bg: '#0D2C54', fg: '#FFFFFF', accent: '#F4A261', pill: '#E63946', pillFg: '#FFFFFF' },
  { brand: 'INDOMIE', headline: 'NO.1 NOODLES IN NAIJA!', sub: 'BELLEFULL · ONION CHICKEN · JOLLOF', bg: '#C62828', fg: '#FFF59D', accent: '#FFD600', pill: '#FFD600', pillFg: '#B71C1C' },
  { brand: 'EKO HOTEL', headline: 'AFROBEATS LIVE IN VI', sub: 'TONIGHT 9PM · VIP TABLES ₦2M', bg: '#160D28', fg: '#FFD700', accent: '#00E5FF', pill: '#FF1744', pillFg: '#FFFFFF' },
  { brand: 'LAGOS STATE', headline: 'EKO ONI BAJE!', sub: 'CENTRE OF EXCELLENCE · OBEY LASTMA', bg: '#006B3C', fg: '#FFFFFF', accent: '#FFD700', pill: '#FFD700', pillFg: '#004D2A' },
  { brand: 'SLOT NIGERIA', headline: 'COMPUTER VILLAGE IKEJA', sub: 'ORIGINAL PHONES · LAPTOPS · SWAP', bg: '#B71C1C', fg: '#FFFFFF', accent: '#FFCA28', pill: '#111111', pillFg: '#FFCA28' },
  { brand: 'glo 5G', headline: 'RULE YOUR WORLD', sub: 'UNLIMITED LAGOS DATA · *777#', bg: '#008B3D', fg: '#FFFFFF', accent: '#B9F6CA', pill: '#FFFFFF', pillFg: '#006B2E' },
  { brand: 'access bank', headline: 'MORE THAN BANKING', sub: 'LAGOS BRANCHES & 24/7 ATMs', bg: '#0A3B7A', fg: '#FFFFFF', accent: '#FF7A00', pill: '#FF7A00', pillFg: '#FFFFFF' },
];

const BILLBOARD_SPOTS = [
  // Yaba / Tejuosho & Central Spine (cleanly positioned away from poles!)
  { x: -26,  z:  -18, yaw:  0.30, ad: 0 }, // MTN 5G clear of street poles!
  { x:  18,  z:  -48, yaw: -0.45, ad: 1 }, // Airtel 5G
  { x: -52,  z:  -84, yaw:  0.0,  ad: 7 }, // SLOT Computer Village in Yaba
  { x: -84,  z:  -22, yaw:  Math.PI / 2, ad: 4 }, // Indomie
  // Oshodi Express & Motor Park
  { x: 118,  z:  -96, yaw:  Math.PI / 2, ad: 0 }, // MTN Oshodi
  { x: 152,  z: -168, yaw: -Math.PI / 2, ad: 4 }, // Indomie Oshodi
  { x: 118,  z: -230, yaw:  Math.PI / 2, ad: 3 }, // Dangote
  // Ikeja Capital & Computer Village
  { x: -50,  z: -242, yaw:  0.0,  ad: 7 }, // SLOT Ikeja
  { x: -90,  z: -292, yaw:  Math.PI / 2, ad: 2 }, // GTBank Ikeja
  // Balogun / Lagos Island
  { x: -242, z:   84, yaw:  0.0,  ad: 9 }, // Access Bank Balogun
  { x: -292, z:  124, yaw:  Math.PI / 2, ad: 8 }, // Glo 5G Island
  // Victoria Island & Lekki Admiralty Way
  { x: -182, z:  184, yaw:  0.0,  ad: 5 }, // Eko Hotel Afrobeats VI
  { x: -224, z:  224, yaw:  Math.PI / 2, ad: 2 }, // GTBank VI
  { x: -50,  z:  156, yaw:  0.0,  ad: 1 }, // Airtel Lekki
  // Mile 12 & Banana Island Approach
  { x: 252,  z: -152, yaw:  Math.PI / 2, ad: 3 }, // Dangote Mile 12
  { x:  36,  z:   18, yaw: -0.3,  ad: 6 }, // Lagos State Eko Oni Baje near Island bridge
];

const OVERHEAD_GANTRIES = [
  // Spanning cleanly over the 14m Spine Road (clearance 7.4m, columns at ±9.2m off-road, clear of Pedestrian Bridge!)
  { x:  -18, z:    0, axis: 'x', top: '← IKEJA / YABA / OSHODI',     bot: 'VICTORIA ISLAND / LEKKI / BANANA ISLAND →' },
  { x:    0, z:  -96, axis: 'z', top: '↑ IKEJA / COMPUTER VILLAGE',  bot: 'LAGOS ISLAND / BALOGUN / VI ↓' },
  { x:  136, z: -112, axis: 'z', top: 'OSHODI INTERCHANGE EXPRESS',  bot: '← AIRPORT / IKEJA   |   MILE 12 →' },
  { x: -168, z:  204, axis: 'x', top: 'VICTORIA ISLAND · ADEOLA ODEKU', bot: '← EKO HOTEL / BAR BEACH   |   LEKKI →' },
];

const STREET_SIGNS = [
  { x:  -14, z:   16, yaw:  0.0,         title: 'POS CASH AGENT',     sub: 'WITHDRAW · TRANSFER · AIRTIME', bg: '#0D47A1', fg: '#FFFFFF', ac: '#FFD600' },
  { x:  -54, z:  -54, yaw:  Math.PI / 2, title: 'YABA SHARP CUTZ',    sub: 'BARBING SALON · SKIN FADE',    bg: '#1A1A1A', fg: '#FFD700', ac: '#00E676' },
  { x:  -82, z:  -54, yaw: -Math.PI / 2, title: 'HEALTHPLUS PHARMACY',sub: '24/7 DRUGS & PROVISIONS',      bg: '#00695C', fg: '#FFFFFF', ac: '#B2DFDB' },
  { x:  116, z: -112, yaw:  Math.PI / 2, title: 'OSHODI ELECTRONICS', sub: 'PHONES · CHARGERS · SPEAKERS', bg: '#B71C1C', fg: '#FFFFFF', ac: '#FFEB3B' },
  { x:  150, z: -148, yaw: -Math.PI / 2, title: 'COLD DRINKS DEPOT',  sub: 'STAR · MALT · PURE WATER',     bg: '#1B5E20', fg: '#FFFFFF', ac: '#FFCA28' },
  { x:  -54, z: -256, yaw:  0.0,         title: 'OTIGBA PHONE HUB',   sub: 'IPHONE · SAMSUNG · REPAIRS',   bg: '#263238', fg: '#00E5FF', ac: '#FFD600' },
  { x:  -96, z: -278, yaw:  Math.PI,     title: 'IKEJA SUPERMART',    sub: 'GROCERIES · FRESH BREAD',      bg: '#E65100', fg: '#FFFFFF', ac: '#FFF59D' },
  { x: -256, z:   88, yaw:  0.0,         title: 'MAMA CHIDI FABRICS', sub: 'HOLLANDIS ANKARA · SWISS LACE',bg: '#880E4F', fg: '#FFFFFF', ac: '#FFD700' },
  { x: -190, z:  190, yaw:  0.0,         title: 'VI LOUNGE & GRILL',  sub: 'PEPPER SOUP · SUYA · VIP BAR', bg: '#1B102E', fg: '#FFD700', ac: '#FF4081' },
  { x:  -54, z:  122, yaw:  Math.PI / 2, title: 'LEKKI AUTO SPA',     sub: 'CAR WASH · DETAILING · TINT',  bg: '#01579B', fg: '#FFFFFF', ac: '#40C4FF' },
  { x:  258, z: -184, yaw:  Math.PI / 2, title: 'MILE 12 AGRO DEPOT', sub: 'RICE · GARRI · TOMATOES',      bg: '#33691E', fg: '#FFFFFF', ac: '#FFEB3B' },
  { x: -256, z:  -54, yaw:  0.0,         title: 'ALABA SOUND & TV',   sub: 'INVERTERS · SOLAR · 4K TV',    bg: '#311B92', fg: '#FFFFFF', ac: '#FFD600' },
];

function makeBillboardTexture(ad) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 440;
  const ctx = c.getContext('2d');

  // Rich gradient backdrop
  const grad = ctx.createLinearGradient(0, 0, 1024, 440);
  grad.addColorStop(0, ad.bg);
  grad.addColorStop(1, ad.bg);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 440);

  // Subtle diagonal modern Lagos advertising graphic slash
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.beginPath();
  ctx.moveTo(640, 0);
  ctx.lineTo(1024, 0);
  ctx.lineTo(1024, 440);
  ctx.lineTo(480, 440);
  ctx.closePath();
  ctx.fill();

  // Outer crisp border
  ctx.strokeStyle = ad.accent;
  ctx.lineWidth = 14;
  ctx.strokeRect(12, 12, 1000, 416);

  // Brand Badge Pill top-left
  ctx.fillStyle = ad.pill;
  ctx.fillRect(48, 42, 340, 82);
  ctx.fillStyle = ad.pillFg;
  ctx.font = '900 48px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ad.brand, 218, 84);

  // Bold Main Headline
  ctx.fillStyle = ad.fg;
  ctx.font = '900 72px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(ad.headline, 48, 232);

  // Subtitle Strip
  ctx.fillStyle = ad.accent;
  ctx.font = 'bold 38px Arial, sans-serif';
  ctx.fillText(ad.sub, 48, 336);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeGantryTexture(topText, botText) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Authentic Nigerian Federal Highway Emerald Green Signboard
  ctx.fillStyle = '#006837';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 12;
  ctx.strokeRect(10, 10, 1004, 236);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 48px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(topText, 512, 86);

  ctx.fillStyle = '#FFE066';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText(botText, 512, 174);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildLagosBillboards(scene) {
  const group = new THREE.Group();
  group.name = 'lagos_billboards_and_signboards';
  const colliders = [];

  const steelMat = new THREE.MeshStandardMaterial({ color: '#3b424d', roughness: 0.45, metalness: 0.72 });
  const darkFrameMat = new THREE.MeshStandardMaterial({ color: '#1b1f26', roughness: 0.55, metalness: 0.55 });
  const floodLampMat = new THREE.MeshStandardMaterial({
    color: '#fffbe6',
    emissive: '#ffe9a8',
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  assets.registerNepaMaterial(floodLampMat, { maxIntensity: 1.4, generatorBacked: true });

  // Cache one emissive PBR billboard material per unique ad brand (max 10 materials!)
  const adMats = BILLBOARD_ADS.map((ad) => {
    const tex = makeBillboardTexture(ad);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.36,
      roughness: 0.32,
      metalness: 0.08,
    });
    assets.registerNepaMaterial(mat, { maxIntensity: 0.45, generatorBacked: true });
    return mat;
  });

  // 1. 16 Towering Double-Sided Lagos Highway Monopole Billboards
  const poleGeo = new THREE.CylinderGeometry(0.42, 0.55, 8.6, 10);
  const footGeo = new THREE.BoxGeometry(1.8, 0.7, 1.8);
  const boardBackGeo = new THREE.BoxGeometry(13.8, 5.8, 0.55);
  const faceGeo = new THREE.PlaneGeometry(13.2, 5.3);
  const catwalkGeo = new THREE.BoxGeometry(14.0, 0.14, 1.3);
  const lampArmGeo = new THREE.BoxGeometry(0.12, 0.12, 1.4);
  const lampHeadGeo = new THREE.BoxGeometry(0.65, 0.16, 0.28);

  for (const sp of BILLBOARD_SPOTS) {
    const b = new THREE.Group();
    b.position.set(sp.x, 0, sp.z);
    b.rotation.y = sp.yaw;

    const foot = new THREE.Mesh(footGeo, steelMat);
    foot.position.y = 0.35;
    b.add(foot);

    const pole = new THREE.Mesh(poleGeo, steelMat);
    pole.position.y = 4.6;
    b.add(pole);

    const back = new THREE.Mesh(boardBackGeo, darkFrameMat);
    back.position.y = 11.4;
    b.add(back);

    const adMat = adMats[sp.ad % adMats.length];
    const frontFace = new THREE.Mesh(faceGeo, adMat);
    frontFace.position.set(0, 11.4, 0.30);
    b.add(frontFace);

    const backFace = new THREE.Mesh(faceGeo, adMat);
    backFace.position.set(0, 11.4, -0.30);
    backFace.rotation.y = Math.PI;
    b.add(backFace);

    // Steel maintenance catwalk & twin overhead floodlights
    const cat = new THREE.Mesh(catwalkGeo, steelMat);
    cat.position.set(0, 8.35, 0);
    b.add(cat);

    for (const lx of [-4.2, 0, 4.2]) {
      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(lampArmGeo, steelMat);
        arm.position.set(lx, 14.45, side * 0.75);
        b.add(arm);
        const lamp = new THREE.Mesh(lampHeadGeo, floodLampMat);
        lamp.position.set(lx, 14.36, side * 1.4);
        b.add(lamp);
      }
    }

    group.add(b);
    colliders.push({ x: sp.x, z: sp.z, w: 1.9, d: 1.9, h: 9.0, rotY: sp.yaw, kind: 'billboard_pole' });
  }

  // 2. 4 Overhead Green/White Lagos Expressway Directional Gantries
  const gantryLegGeo = new THREE.CylinderGeometry(0.28, 0.34, 8.6, 8);
  const gantryBeamGeo = new THREE.BoxGeometry(19.2, 0.45, 0.55);
  const gantrySignGeo = new THREE.BoxGeometry(14.6, 2.5, 0.22);
  const gantryFaceGeo = new THREE.PlaneGeometry(14.3, 2.35);

  for (const g of OVERHEAD_GANTRIES) {
    const gg = new THREE.Group();
    gg.position.set(g.x, 0, g.z);
    // axis 'x' road runs along X -> gantry spans across Z (rotate 90 deg)
    gg.rotation.y = g.axis === 'x' ? Math.PI / 2 : 0;

    for (const sx of [-9.2, 9.2]) {
      const leg = new THREE.Mesh(gantryLegGeo, steelMat);
      leg.position.set(sx, 4.3, 0);
      gg.add(leg);
    }

    const truss = new THREE.Mesh(gantryBeamGeo, steelMat);
    truss.position.set(0, 8.35, 0);
    gg.add(truss);

    const signBox = new THREE.Mesh(gantrySignGeo, darkFrameMat);
    signBox.position.set(0, 8.5, 0);
    gg.add(signBox);

    const gTex = makeGantryTexture(g.top, g.bot);
    const gMat = new THREE.MeshStandardMaterial({
      map: gTex,
      emissiveMap: gTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.28,
      roughness: 0.35,
    });

    const f1 = new THREE.Mesh(gantryFaceGeo, gMat);
    f1.position.set(0, 8.5, 0.13);
    gg.add(f1);
    const f2 = new THREE.Mesh(gantryFaceGeo, gMat);
    f2.position.set(0, 8.5, -0.13);
    f2.rotation.y = Math.PI;
    gg.add(f2);

    group.add(gg);
    for (const sx of [-9.2, 9.2]) {
      const lx = g.axis === 'x' ? g.x : g.x + sx;
      const lz = g.axis === 'x' ? g.z + sx : g.z;
      colliders.push({ x: lx, z: lz, w: 0.9, d: 0.9, h: 8.6, rotY: 0, kind: 'gantry_leg' });
    }
  }

  // 3. 12 Vivid Eye-Level Street Shop Signboards & POS/Salon Pylons
  const pylonPostGeo = new THREE.CylinderGeometry(0.11, 0.13, 3.8, 8);
  const pylonBoxGeo = new THREE.BoxGeometry(3.4, 1.15, 0.24);
  const pylonFaceGeo = new THREE.PlaneGeometry(3.25, 1.02);

  for (const s of STREET_SIGNS) {
    const sg = new THREE.Group();
    sg.position.set(s.x, 0, s.z);
    sg.rotation.y = s.yaw;

    const p1 = new THREE.Mesh(pylonPostGeo, steelMat);
    p1.position.set(-1.35, 1.9, 0);
    sg.add(p1);
    const p2 = new THREE.Mesh(pylonPostGeo, steelMat);
    p2.position.set(1.35, 1.9, 0);
    sg.add(p2);

    const box = new THREE.Mesh(pylonBoxGeo, darkFrameMat);
    box.position.set(0, 3.7, 0);
    sg.add(box);

    const tex = assets.createSignBoardTexture(s.title, s.sub, s.bg, s.fg, s.ac);
    const smat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.24,
      roughness: 0.35,
    });
    const fa = new THREE.Mesh(pylonFaceGeo, smat);
    fa.position.set(0, 3.7, 0.135);
    sg.add(fa);
    const fb = new THREE.Mesh(pylonFaceGeo, smat);
    fb.position.set(0, 3.7, -0.135);
    fb.rotation.y = Math.PI;
    sg.add(fb);

    group.add(sg);
    colliders.push({ x: s.x, z: s.z, w: 3.0, d: 0.5, h: 4.0, rotY: s.yaw, kind: 'street_sign' });
  }

  scene.add(group);
  assets.batchStaticGroup(group, { quadrants: false });
  group.userData.colliders = colliders;
  return group;
}

export default buildLagosBillboards;
