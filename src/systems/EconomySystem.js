import * as THREE from 'three';
import assets from '../core/AssetManager.js';
import cloudSave from './CloudSaveService.js';

/**
 * EconomySystem.js
 * ---------------------------------------------------------------------------
 * Authentic Lagos Street Economy, Stocked Mama Put Bukas, Nigerian Bank Branch
 * Compounds (with recessed 24/7 ATM Galleries & Security Guards), Shops, and
 * Live Supabase Cloud Save / Recovery!
 */

export const LAGOS_ECONOMY_SPOTS = [
  // Stocked Mama Put Bukas & Suya Spots (positioned on clear wide sidewalks away from poles)
  { id: 'buka_oshodi', kind: 'food', name: 'Mama Put Buka & Suya (Oshodi)', x:  122, z: -132, color: '#e65100', badge: '🍲 MAMA PUT BUKA' },
  { id: 'buka_yaba',   kind: 'food', name: 'Yaba Jollof & Suya Spot',       x:  -78, z:  -58, color: '#d84315', badge: '🍲 JOLLOF & SUYA' },
  { id: 'buka_lekki',  kind: 'food', name: 'Lekki Grill & Chapman Lounge',  x:  -56, z:  146, color: '#ad1457', badge: '🍹 LEKKI GRILL' },

  // Full Fenced Nigerian Bank Branch Compounds with Recessed 24/7 ATM Galleries!
  { id: 'atm_ikeja',   kind: 'atm',  bankBrand: 'GTBank',      name: 'GTBank Branch & ATM Gallery (Ikeja)',      x:  -82, z: -260, color: '#dd4f05', accent: '#ffffff', badge: '🏦 GTBANK COMPOUND' },
  { id: 'atm_lekki',   kind: 'atm',  bankBrand: 'Access Bank', name: 'Access Bank Branch & ATM Gallery (Lekki)', x:  -82, z:  124, color: '#0a3b7a', accent: '#ff7a00', badge: '🏦 ACCESS BANK COMPOUND' },
  { id: 'atm_vi',      kind: 'atm',  bankBrand: 'GTBank VI',   name: 'GTBank Executive Branch & ATMs (VI)',      x: -194, z:  192, color: '#dd4f05', accent: '#ffffff', badge: '🏦 GTBANK VI COMPOUND' },

  // Lagos Retail & Education Shops
  { id: 'shop_yaba',   kind: 'shop', name: 'Yaba Tech Hub & Bookstore',     x:  -56, z:  -78, color: '#00695c', badge: '📚 YABA TECH SHOP' },
  { id: 'shop_balogun',kind: 'shop', name: 'Balogun Ankara & Style Shop',   x: -278, z:  112, color: '#6a1b9a', badge: '🛍️ BALOGUN STYLE' },
];

const FOOD_MENU = [
  { id: 'gala_water', icon: '🥨', name: 'Gala & Cold Pure Water',       price: 500,   effects: { energy: 16, health: 5 },  desc: '+16 Energy · +5 Health' },
  { id: 'suya',       icon: '🍢', name: 'Peppered Beef Suya + Onions',  price: 2500,  effects: { energy: 26, sanity: 15 }, desc: '+26 Energy · +15 Sanity' },
  { id: 'jollof',     icon: '🍛', name: 'Smoky Lagos Jollof & Chicken', price: 3500,  effects: { energy: 40, health: 28, sanity: 15 }, desc: '+40 Energy · +28 Health · +15 Sanity' },
  { id: 'chapman',    icon: '🍹', name: 'Lekki Special Grill & Chapman',price: 15000, effects: { energy: 65, health: 45, sanity: 40, reputation: 4 }, desc: 'Full Boost +4 Rep' },
];

const SHOP_MENU = [
  { id: 'clinic_pack', icon: '🩺', name: 'Lagos Pharmacy Wellness Pack',  price: 6000,  effects: { health: 60, energy: 45 }, credit: 0,  desc: '+60 Health · +45 Energy' },
  { id: 'tech_course', icon: '💻', name: 'Yaba Coding & Business Course', price: 12000, effects: { education: 15, sanity: -5 }, credit: 12, desc: '+15 Education · +12 Credit Score' },
  { id: 'ankara_fit',  icon: '🧥', name: 'Original Hollandis Ankara Fit', price: 24000, effects: { reputation: 14, streetCred: 8, sanity: 12 }, credit: 10, desc: '+14 Rep · +8 Street Cred · +10 Credit' },
  { id: 'vi_suit',     icon: '👔', name: 'Executive Tailor Bespoke Suit', price: 65000, effects: { reputation: 24, education: 5 }, credit: 20, desc: '+24 VIP Rep · +20 Credit Score' },
];

export default class EconomySystem {
  constructor(scene, playerState, { onToast, getDistrictName } = {}) {
    this.scene = scene;
    this.playerState = playerState;
    this.onToast = onToast || (() => {});
    this.getDistrictName = getDistrictName || (() => 'Lagos');

    this._group = new THREE.Group();
    this._group.name = 'lagos_economy_booths';
    scene.add(this._group);

    this._npcMixers = [];
    this._nearSpot = null;
    this._modalOpen = false;
    this._build3DSpots();
    this._buildUI();
  }

  _build3DSpots() {
    const metalMat   = new THREE.MeshStandardMaterial({ color: '#2b3440', roughness: 0.42, metalness: 0.65 });
    const chromeMat  = new THREE.MeshStandardMaterial({ color: '#d7dde5', roughness: 0.22, metalness: 0.85 });
    const woodMat    = new THREE.MeshStandardMaterial({ color: '#6d4c41', roughness: 0.82 });
    const tileMat    = new THREE.MeshStandardMaterial({ color: '#d8d5ce', roughness: 0.72 });
    const concreteMat= new THREE.MeshStandardMaterial({ color: '#ebe8e0', roughness: 0.84 });
    const wallMat    = new THREE.MeshStandardMaterial({ color: '#f3f1eb', roughness: 0.78 });
    const glassMat   = new THREE.MeshStandardMaterial({ color: '#1b3854', roughness: 0.12, metalness: 0.78 });
    const screenMat  = new THREE.MeshStandardMaterial({
      color: '#4fc3f7', emissive: '#29b6f6', emissiveIntensity: 1.45, roughness: 0.18,
    });
    const emberMat   = new THREE.MeshStandardMaterial({
      color: '#ff3d00', emissive: '#ff5722', emissiveIntensity: 1.9, roughness: 0.6,
    });
    const jollofMat  = new THREE.MeshStandardMaterial({ color: '#d84315', roughness: 0.68 });
    const egusiMat   = new THREE.MeshStandardMaterial({ color: '#c0a12b', roughness: 0.65 });
    const stewMat    = new THREE.MeshStandardMaterial({ color: '#9c2212', roughness: 0.55 });
    const coolerRed  = new THREE.MeshStandardMaterial({ color: '#c62828', roughness: 0.36 });
    const coolerBlue = new THREE.MeshStandardMaterial({ color: '#1565c0', roughness: 0.36 });
    const packWhite  = new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.45 });
    const crateGreen = new THREE.MeshStandardMaterial({ color: '#2e7d32', roughness: 0.6 });
    const bottleGold = new THREE.MeshStandardMaterial({ color: '#5d4037', roughness: 0.25, metalness: 0.2 });
    const waterBag   = new THREE.MeshStandardMaterial({ color: '#b3e5fc', roughness: 0.2 });
    const ringMat    = new THREE.MeshStandardMaterial({
      color: '#29b6f6', emissive: '#0288d1', emissiveIntensity: 1.4, roughness: 0.3,
    });

    for (const s of LAGOS_ECONOMY_SPOTS) {
      const g = new THREE.Group();
      g.position.set(s.x, 0.02, s.z);

      const brandMat = new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.42, metalness: 0.18 });

      if (s.kind === 'atm') {
        // ===================================================================
        // FULL 3D FENCED NIGERIAN BANK BRANCH COMPOUND + RECESSED ATM GALLERY
        // ===================================================================
        // 1. Paved compound courtyard floor (10.6m x 8.8m)
        const floor = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.14, 8.8), tileMat);
        floor.position.set(0, 0.07, -0.4);
        floor.receiveShadow = true;
        g.add(floor);

        // 2. Perimeter concrete compound wall with wide front pedestrian entrance!
        const backWall = new THREE.Mesh(new THREE.BoxGeometry(10.6, 1.5, 0.28), concreteMat);
        backWall.position.set(0, 0.75, -4.7);
        g.add(backWall);
        for (const sx of [-5.2, 5.2]) {
          const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.4, 8.8), concreteMat);
          sideWall.position.set(sx, 0.7, -0.4);
          g.add(sideWall);
          // Compound gate pillar
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.0, 0.55), brandMat);
          pillar.position.set(sx > 0 ? 2.4 : -2.4, 1.0, 3.9);
          g.add(pillar);
        }
        // Front compound fence wings flanking entrance opening
        for (const sx of [-3.8, 3.8]) {
          const fw = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.25, 0.28), concreteMat);
          fw.position.set(sx, 0.62, 3.9);
          g.add(fw);
        }

        // 3. Main Nigerian Bank Branch Building (seated cleanly inside compound)
        const bankBody = new THREE.Mesh(new THREE.BoxGeometry(8.6, 4.4, 4.2), wallMat);
        bankBody.position.set(0, 2.2, -2.1);
        g.add(bankBody);

        // Bold Brand Fascia Crown (GTBank Orange / Access Bank Blue)
        const fascia = new THREE.Mesh(new THREE.BoxGeometry(9.0, 1.05, 4.6), brandMat);
        fascia.position.set(0, 4.75, -2.0);
        g.add(fascia);

        // Tinted Glass Banking-Hall Double Doors + Entry Canopy (left half)
        const doors = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.5, 0.14), glassMat);
        doors.position.set(-2.0, 1.35, 0.04);
        g.add(doors);
        const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.16, 1.2), brandMat);
        doorFrame.position.set(-2.0, 2.8, 0.55);
        g.add(doorFrame);

        // 4. Recessed 3-Unit Covered ATM Gallery Alcove (right half of Bank front wall!)
        const atmCanopy = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.2, 1.45), brandMat);
        atmCanopy.position.set(2.05, 2.85, 0.68);
        g.add(atmCanopy);
        for (const px of [0.2, 3.9]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.75, 6), metalMat);
          post.position.set(px, 1.4, 1.28);
          g.add(post);
        }

        // 3 Recessed ATM Machines side-by-side inside the Bank ATM Gallery!
        for (const ax of [0.95, 2.05, 3.15]) {
          const body = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.95, 0.42), brandMat);
          body.position.set(ax, 1.08, 0.12);
          g.add(body);
          const scr = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.06), screenMat);
          scr.position.set(ax, 1.44, 0.34);
          g.add(scr);
          const pad = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.22), metalMat);
          pad.position.set(ax, 1.08, 0.38);
          g.add(pad);
        }

        // Illuminated Bank Branch Fascia Signboard
        const signTex = assets.createSignBoardTexture(
          s.bankBrand || 'GTBank',
          'BRANCH & 24/7 ATM GALLERY',
          s.color,
          '#FFFFFF',
          '#FFD700'
        );
        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(6.8, 0.85, 0.14),
          new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffffff', emissiveIntensity: 0.42, roughness: 0.3 })
        );
        sign.position.set(0, 4.75, 0.36);
        g.add(sign);

        // Glowing blue interaction marker inside the ATM Gallery walkway
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.08, 6, 20), ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(2.0, 0.18, 2.1);
        g.add(ring);

        // Spawn REAL Rigged 3D Bank Security Guard outside the banking-hall doors!
        this._spawnSpotNpc(g, {
          gender: 'male',
          x: -3.25,
          z: 1.55,
          yaw: 0.35,
          outfitColor: '#102542',
          hatColor: '#0c1b33',
        });

      } else if (s.kind === 'food') {
        // ===================================================================
        // FULL STOCKED 3D MAMA PUT BUKA & SUYA COMPOUND WITH SELLING MADAM!
        // ===================================================================
        // 1. Concrete stall slab
        const slab = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.12, 4.8), tileMat);
        slab.position.set(0, 0.06, 0.4);
        slab.receiveShadow = true;
        g.add(slab);

        // 2. Main Serving Counter + Rear Prep Shelf + Corrugated Pavilion Roof
        const counter = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.05, 1.25), brandMat);
        counter.position.set(-0.3, 0.56, 0.2);
        g.add(counter);

        const counterTop = new THREE.Mesh(new THREE.BoxGeometry(4.32, 0.08, 1.35), woodMat);
        counterTop.position.set(-0.3, 1.12, 0.2);
        g.add(counterTop);

        // 4 Metal Pavilion Posts + Sloped Corrugated Roof
        for (const px of [-2.4, 2.4]) {
          for (const pz of [-1.45, 1.25]) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.85, 6), metalMat);
            post.position.set(px, 1.45, pz);
            g.add(post);
          }
        }
        const roof = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.2, 3.3), brandMat);
        roof.position.set(0, 2.9, -0.1);
        roof.rotation.x = 0.06;
        g.add(roof);

        // 3. BIG SILVER ALUMINUM COOKING POTS WITH VISIBLE JOLLOF, EGUSI & STEW!
        const potData = [
          { x: -1.6, z: 0.25, food: jollofMat, r: 0.30, h: 0.34 },
          { x: -0.82, z: 0.25, food: egusiMat,  r: 0.26, h: 0.30 },
          { x: -0.12, z: 0.25, food: stewMat,   r: 0.24, h: 0.28 },
        ];
        for (const pd of potData) {
          const pot = new THREE.Mesh(new THREE.CylinderGeometry(pd.r, pd.r * 0.9, pd.h, 12), chromeMat);
          pot.position.set(pd.x, 1.16 + pd.h / 2, pd.z);
          g.add(pot);
          // Visible hot food surface right on top!
          const foodDisk = new THREE.Mesh(new THREE.CylinderGeometry(pd.r * 0.88, pd.r * 0.88, 0.05, 12), pd.food);
          foodDisk.position.set(pd.x, 1.16 + pd.h + 0.01, pd.z);
          g.add(foodDisk);
        }

        // 4. Red & Blue Thermocool Cooler Flasks + Stacked White Takeaway Packs!
        const cooler1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.56, 10), coolerRed);
        cooler1.position.set(0.62, 1.44, 0.22);
        g.add(cooler1);
        const cooler2 = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.20, 0.50, 10), coolerBlue);
        cooler2.position.set(1.18, 1.41, 0.22);
        g.add(cooler2);
        for (let st = 0; st < 4; st++) {
          const pk = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.24), packWhite);
          pk.position.set(1.62, 1.2 + st * 0.075, 0.25);
          g.add(pk);
        }

        // 5. Cold Drinks Bottle Crates & Pure Water Bags beside counter!
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.48), crateGreen);
        crate.position.set(-2.35, 0.32, 0.35);
        g.add(crate);
        for (let bx = 0; bx < 3; bx++) {
          for (let bz = 0; bz < 2; bz++) {
            const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.28, 6), bottleGold);
            bot.position.set(-2.5 + bx * 0.15, 0.62, 0.24 + bz * 0.18);
            g.add(bot);
          }
        }
        const pwBag = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, 0.42), waterBag);
        pwBag.position.set(-2.35, 0.28, -0.35);
        g.add(pwBag);

        // 6. Glowing Charcoal Suya Grill Stand on the right side!
        const grillBody = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 0.65), metalMat);
        grillBody.position.set(2.35, 0.96, 0.35);
        g.add(grillBody);
        for (const lx of [1.85, 2.85]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.78, 5), metalMat);
          leg.position.set(lx, 0.42, 0.35);
          g.add(leg);
        }
        const embers = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.08, 0.50), emberMat);
        embers.position.set(2.35, 1.18, 0.35);
        g.add(embers);

        // 7. Customer Wooden Dining Table & Two Benches out front!
        const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.09, 0.85), woodMat);
        tableTop.position.set(-0.3, 0.82, 2.15);
        g.add(tableTop);
        for (const tx of [-1.05, 0.45]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.75, 0.75), woodMat);
          leg.position.set(tx, 0.42, 2.15);
          g.add(leg);
        }
        for (const bz of [1.55, 2.75]) {
          const bench = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.08, 0.32), woodMat);
          bench.position.set(-0.3, 0.46, bz);
          g.add(bench);
        }

        // 8. Bright Overhead Buka Signboard
        const signTex = assets.createSignBoardTexture(s.badge, 'JOLLOF · EGUSI · SUYA · DRINKS', s.color, '#FFFFFF', '#FFD700');
        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(4.6, 0.68, 0.12),
          new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffffff', emissiveIntensity: 0.45, roughness: 0.35 })
        );
        sign.position.set(0, 3.25, 1.38);
        g.add(sign);

        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.08, 6, 20), ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(1.6, 0.14, 1.9);
        g.add(ring);

        // 9. REAL Animated Rigged 3D Mama Put Madam NPC selling behind the Jollof pots!
        this._spawnSpotNpc(g, {
          gender: 'female',
          x: -0.55,
          z: -0.78,
          yaw: 0,
          hatColor: '#FFD600', // Bright Lagos Gele head-tie!
        });

      } else {
        // ===================================================================
        // LAGOS SHOP BOOTH (Yaba Tech Hub / Balogun Ankara & Style Shop)
        // ===================================================================
        const counter = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.05, 1.5), brandMat);
        counter.position.y = 0.52;
        g.add(counter);
        for (const px of [-1.75, 1.75]) {
          for (const pz of [-0.75, 0.75]) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.7, 5), metalMat);
            post.position.set(px, 1.35, pz);
            g.add(post);
          }
        }
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.22, 2.3), brandMat);
        canopy.position.y = 2.75;
        g.add(canopy);

        // Display merchandise boxes/fabrics on counter
        const merchColors = ['#FFD600', '#00C853', '#FF5252', '#29B6F6'];
        for (let m = 0; m < 4; m++) {
          const itemBox = new THREE.Mesh(
            new THREE.BoxGeometry(0.45, 0.32, 0.45),
            new THREE.MeshStandardMaterial({ color: merchColors[m], roughness: 0.5 })
          );
          itemBox.position.set(-1.1 + m * 0.72, 1.22, 0.15);
          g.add(itemBox);
        }

        const signTex = assets.createSignBoardTexture(s.badge, s.name.slice(0, 32).toUpperCase(), s.color, '#FFFFFF', '#FFD700');
        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(3.8, 0.58, 0.12),
          new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffffff', emissiveIntensity: 0.45, roughness: 0.35 })
        );
        sign.position.set(0, 3.12, 0.95);
        g.add(sign);

        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.08, 6, 20), ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, 0.1, 1.65);
        g.add(ring);

        // Shop Attendant Rigged NPC behind counter!
        this._spawnSpotNpc(g, {
          gender: s.id === 'shop_balogun' ? 'female' : 'male',
          x: 0,
          z: -1.0,
          yaw: 0,
          outfitColor: s.color,
        });
      }

      this._group.add(g);
    }

    // Batch all static Buka pots, Bank compounds, counters & walls into minimal GPU draw calls!
    assets.batchStaticGroup(this._group, { quadrants: true, cellSize: 220 });
  }

  _spawnSpotNpc(parentGroup, { gender = 'female', x = 0, z = 0, yaw = 0, outfitColor = '#1e3a5f', hatColor = null }) {
    const holder = new THREE.Group();
    holder.userData.skipBatch = true;
    holder.position.set(x, 0.12, z);
    holder.rotation.y = yaw;
    parentGroup.add(holder);

    assets.loadRiggedHuman(gender).then(({ scene: model, animations }) => {
      if (!holder.parent) return;
      const box = new THREE.Box3().setFromObject(model);
      const rawH = Math.max(0.5, box.max.y - box.min.y);
      const targetH = gender === 'female' ? 1.66 : 1.78;
      model.scale.setScalar(targetH / rawH);
      model.position.y = -box.min.y * (targetH / rawH);

      const outfitCol = new THREE.Color(outfitColor);
      const skinCol = new THREE.Color('#5a341c');
      model.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = false;
        o.receiveShadow = true;
        const nm = (o.name || '').toLowerCase();
        if (nm.includes('eye')) return;
        const mat = o.material ? o.material.clone() : new THREE.MeshStandardMaterial();
        if (gender === 'female' && nm.includes('superhero')) {
          // Keep crisp baked Ankara blouse + Indigo jeans + rich warm melanin skin!
          mat.color = new THREE.Color('#ffffff');
        } else {
          mat.color = nm.includes('head') ? skinCol : outfitCol;
        }
        mat.roughness = 0.72;
        o.material = mat;
      });
      holder.add(model);

      // Optional Lagos Gele / Security Guard Cap
      if (hatColor) {
        const cap = new THREE.Mesh(
          gender === 'female'
            ? new THREE.TorusGeometry(0.16, 0.065, 6, 12)
            : new THREE.CylinderGeometry(0.15, 0.16, 0.10, 10),
          new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.65 })
        );
        if (gender === 'female') cap.rotation.x = Math.PI / 2;
        cap.position.set(0, targetH - 0.05, 0);
        holder.add(cap);
      }

      if (animations?.length) {
        const mixer = new THREE.AnimationMixer(model);
        const idle = animations.find((c) => /idle/i.test(c.name)) || animations[0];
        if (idle) mixer.clipAction(idle).play();
        this._npcMixers.push(mixer);
      }
    }).catch(() => {});
  }

  _buildUI() {
    if (typeof document === 'undefined') return;

    const btn = document.createElement('button');
    btn.id = 'lagos-economy-prompt';
    btn.type = 'button';
    Object.assign(btn.style, {
      position: 'fixed',
      bottom: '180px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '1940',
      display: 'none',
      padding: '9px 17px',
      borderRadius: '999px',
      border: '2px solid #29b6f6',
      background: 'rgba(10, 20, 36, 0.94)',
      color: '#ffffff',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '12.5px',
      fontWeight: '800',
      cursor: 'pointer',
      boxShadow: '0 8px 24px rgba(41, 182, 246, 0.35)',
    });
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this._nearSpot) this.openSpotModal(this._nearSpot);
    });
    document.body.appendChild(btn);
    this._promptBtn = btn;

    const modal = document.createElement('div');
    modal.id = 'lagos-economy-modal';
    Object.assign(modal.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2620',
      display: 'none',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(4, 8, 18, 0.74)',
      backdropFilter: 'blur(6px)',
      padding: '14px',
    });
    modal.addEventListener('click', (e) => {
      if (e.target === modal) this.closeModal();
    });
    document.body.appendChild(modal);
    this._modal = modal;
  }

  buyItem(item) {
    if (!this.playerState?.canAfford(item.price)) {
      this.onToast(`❌ Insufficient cash! You need ₦${item.price.toLocaleString()}.`);
      return false;
    }
    this.playerState.spend(item.price);
    for (const [k, delta] of Object.entries(item.effects || {})) {
      this.playerState.modStat(k, delta);
    }
    if (item.credit) this.playerState.modCreditScore(item.credit);
    this.onToast(`✅ Bought ${item.name} (${item.desc})!`);
    return true;
  }

  openSpotModal(spot) {
    if (!this._modal) return;
    this._modalOpen = true;
    if (document.pointerLockElement) document.exitPointerLock?.();

    this._modal.innerHTML = '';
    const card = document.createElement('div');
    Object.assign(card.style, {
      width: 'min(500px, 95vw)',
      maxHeight: '86vh',
      overflowY: 'auto',
      borderRadius: '14px',
      border: `2px solid ${spot.color}`,
      background: 'rgba(11, 16, 28, 0.97)',
      color: '#f8fafc',
      padding: '15px 16px',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      boxShadow: '0 16px 46px rgba(0,0,0,0.65)',
    });

    const cash = Math.round(this.playerState?.money ?? 0);
    const bank = Math.round(this.playerState?.bankBalance ?? 0);
    const credit = this.playerState?.creditScore ?? 620;

    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <div>
          <div style="font-size:15px;font-weight:900;color:#FFD700">${spot.badge}</div>
          <div style="font-size:11px;color:#9eb0cc">${spot.name}</div>
        </div>
        <button id="eco-close" type="button" style="background:rgba(255,255,255,0.1);border:none;color:#fff;border-radius:8px;padding:6px 10px;font-weight:800;cursor:pointer">✕</button>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;padding:7px 10px;border-radius:8px;background:rgba(255,255,255,0.05);font-size:11.5px;margin-bottom:11px">
        <span>💵 Cash: <b style="color:#69f0ae">₦${cash.toLocaleString()}</b></span>
        <span>🏦 Bank: <b style="color:#4fc3f7">₦${bank.toLocaleString()}</b></span>
        <span>📊 Credit: <b style="color:#FFD700">${credit}</b></span>
      </div>
    `;

    if (spot.kind === 'atm') {
      const atmBox = document.createElement('div');
      Object.assign(atmBox.style, { display: 'flex', flexDirection: 'column', gap: '8px' });
      atmBox.innerHTML = `
        <div style="font-size:11.5px;color:#b8c7df">Depositing Naira inside the Bank Compound builds your <b>Credit Score</b> for top Lagos NPC bosses!</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <button data-dep="10000"  type="button" style="padding:9px;border-radius:8px;border:none;background:#008751;color:#fff;font-weight:800;cursor:pointer">Deposit ₦10,000</button>
          <button data-dep="50000"  type="button" style="padding:9px;border-radius:8px;border:none;background:#00695c;color:#fff;font-weight:800;cursor:pointer">Deposit ₦50,000</button>
          <button data-wd="10000"   type="button" style="padding:9px;border-radius:8px;border:none;background:#1565c0;color:#fff;font-weight:800;cursor:pointer">Withdraw ₦10,000</button>
          <button data-wd="50000"   type="button" style="padding:9px;border-radius:8px;border:none;background:#283593;color:#fff;font-weight:800;cursor:pointer">Withdraw ₦50,000</button>
        </div>

        <div style="margin-top:8px;padding:10px;border-radius:10px;background:rgba(41,182,246,0.09);border:1px solid rgba(41,182,246,0.35)">
          <div style="font-size:12px;font-weight:900;color:#4fc3f7;margin-bottom:4px">☁️ SUPABASE CLOUD SAVE & RECOVERY</div>
          <div style="font-size:11px;color:#cbd5e1;margin-bottom:7px">Your Cloud ID: <b id="cloud-id-label" style="color:#FFD700;letter-spacing:0.6px">${cloudSave.saveId}</b></div>
          <div style="display:flex;flex-wrap:wrap;gap:7px">
            <button id="atm-cloud-save" type="button" style="padding:7px 11px;border-radius:7px;border:none;background:#008751;color:#fff;font-weight:800;font-size:11px;cursor:pointer">☁️ Save to Cloud</button>
            <button id="atm-cloud-load" type="button" style="padding:7px 11px;border-radius:7px;border:1px solid #4fc3f7;background:transparent;color:#4fc3f7;font-weight:800;font-size:11px;cursor:pointer">📥 Recover Cloud ID</button>
            <button id="atm-export-save" type="button" style="padding:7px 10px;border-radius:7px;border:1px solid #FFD700;background:transparent;color:#FFD700;font-weight:700;font-size:11px;cursor:pointer">📋 Offline Code</button>
          </div>
          <div id="atm-cloud-lb" style="margin-top:8px;font-size:10.5px;color:#9eb0cc">🏆 Loading Top Lagos Tycoons...</div>
        </div>
      `;

      atmBox.querySelectorAll('button[data-dep]').forEach((b) => {
        b.addEventListener('click', () => {
          const amt = Number(b.dataset.dep);
          if (this.playerState?.depositBank(amt)) {
            this.onToast(`🏦 Deposited ₦${amt.toLocaleString()}! Credit Score -> ${this.playerState.creditScore}`);
            this.openSpotModal(spot);
          } else {
            this.onToast('❌ Not enough cash on hand!');
          }
        });
      });
      atmBox.querySelectorAll('button[data-wd]').forEach((b) => {
        b.addEventListener('click', () => {
          const amt = Number(b.dataset.wd);
          if (this.playerState?.withdrawBank(amt)) {
            this.onToast(`💵 Withdrew ₦${amt.toLocaleString()} from Bank!`);
            this.openSpotModal(spot);
          } else {
            this.onToast('❌ Not enough balance in Bank!');
          }
        });
      });

      atmBox.querySelector('#atm-cloud-save')?.addEventListener('click', async () => {
        const playerName = this.playerState?.get?.('character')?.name || 'Lagos Hustler';
        const res = await cloudSave.saveToCloud(this.playerState, {
          playerName,
          district: this.getDistrictName(),
        });
        if (res.ok) {
          this.onToast(`☁️ Saved to Supabase Cloud! ID: ${res.saveId}`);
          this.openSpotModal(spot);
        } else {
          this.onToast('⚠️ Cloud save failed — local save is safe!');
        }
      });

      atmBox.querySelector('#atm-cloud-load')?.addEventListener('click', async () => {
        const targetId = typeof prompt === 'function' ? prompt('Enter your Cloud Save ID (e.g. LAGOS-AB1234):', cloudSave.saveId) : '';
        if (!targetId) return;
        const res = await cloudSave.loadFromCloud(targetId);
        if (res.ok && this.playerState?.applySnapshot?.(res.record)) {
          this.onToast(`✅ Cloud Save ${res.record.save_id} restored from Supabase!`);
          this.openSpotModal(spot);
        } else {
          this.onToast(`❌ ${res.error || 'Could not restore Cloud ID'}`);
        }
      });

      atmBox.querySelector('#atm-export-save')?.addEventListener('click', () => {
        const code = this.playerState?.exportSaveCode?.() || '';
        if (code && navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(code).catch(() => {});
          this.onToast('📋 Offline Backup Code copied to clipboard!');
        }
      });

      // Fetch live Supabase Lagos Wealth Leaderboard cleanly in the background!
      cloudSave.fetchLeaderboard(4).then((rows) => {
        const lbEl = atmBox.querySelector('#atm-cloud-lb');
        if (!lbEl) return;
        if (!rows.length) {
          lbEl.textContent = '🏆 Be the first Lagos Tycoon on the Cloud Leaderboard — hit Save to Cloud!';
          return;
        }
        lbEl.innerHTML =
          '<div style="font-weight:800;color:#FFD700;margin-bottom:3px">🏆 TOP LAGOS TYCOONS (CLOUD)</div>' +
          rows
            .map(
              (r, i) =>
                `<div>#${i + 1} <b>${r.player_name}</b> (${r.district}) — ₦${Number(r.money_kobo || 0).toLocaleString()} · Credit ${r.credit_score}</div>`
            )
            .join('');
      });

      card.appendChild(atmBox);
    } else {
      const items = spot.kind === 'food' ? FOOD_MENU : SHOP_MENU;
      const list = document.createElement('div');
      Object.assign(list.style, { display: 'flex', flexDirection: 'column', gap: '7px' });
      for (const item of items) {
        const row = document.createElement('div');
        Object.assign(row.style, {
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px',
          padding: '9px 10px', borderRadius: '9px', background: 'rgba(255,255,255,0.05)',
          border: '1px solid rgba(255,255,255,0.12)',
        });
        row.innerHTML = `
          <div>
            <div style="font-size:12.5px;font-weight:800">${item.icon} ${item.name}</div>
            <div style="font-size:10.5px;color:#9eb0cc">${item.desc}</div>
          </div>
          <button type="button" style="padding:7px 12px;border-radius:8px;border:none;background:#008751;color:#fff;font-weight:800;font-size:11.5px;cursor:pointer;white-space:nowrap">
            ₦${item.price.toLocaleString()}
          </button>
        `;
        row.querySelector('button').addEventListener('click', () => {
          if (this.buyItem(item)) this.openSpotModal(spot);
        });
        list.appendChild(row);
      }
      card.appendChild(list);
    }

    this._modal.appendChild(card);
    this._modal.style.display = 'flex';
    card.querySelector('#eco-close')?.addEventListener('click', () => this.closeModal());
  }

  closeModal() {
    this._modalOpen = false;
    if (this._modal) this._modal.style.display = 'none';
  }

  update(playerPos, dt = 0.016) {
    // Animate Mama Put Madam & Bank Security Guards cleanly!
    const safeDt = Math.min(dt || 0.016, 0.05);
    for (const m of this._npcMixers) m.update(safeDt);

    if (!playerPos) return;
    let best = null;
    let bestD = 9.5;
    for (const s of LAGOS_ECONOMY_SPOTS) {
      const d = Math.hypot(playerPos.x - s.x, playerPos.z - s.z);
      if (d < bestD) { bestD = d; best = s; }
    }
    this._nearSpot = best;
    if (this._promptBtn) {
      if (best && !this._modalOpen) {
        this._promptBtn.textContent = `${best.badge} — Open`;
        this._promptBtn.style.display = 'block';
      } else {
        this._promptBtn.style.display = 'none';
      }
    }
  }
}
