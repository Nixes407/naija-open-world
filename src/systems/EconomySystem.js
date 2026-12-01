import * as THREE from 'three';
import assets from '../core/AssetManager.js';
import NPCVisibilityBudget from '../graphics/NPCVisibilityBudget.js';
import cloudSave from './CloudSaveService.js';
import { PHONE_CATALOG, getPhoneById, getSwapDifference } from './PhoneCatalog.js';

/**
 * EconomySystem.js
 * ---------------------------------------------------------------------------
 * Authentic Lagos Street Economy, Stocked Mama Put Bukas, Nigerian Bank Branch
 * Compounds (with recessed 24/7 ATM Galleries & Security Guards), Shops, and
 * Live Supabase Cloud Save / Recovery!
 */

export const LAGOS_ECONOMY_SPOTS = [
  // Stocked Mama Put Bukas & Suya Spots (100% zero-overlap open plaza coordinates)
  { id: 'buka_oshodi', kind: 'food', name: 'Mama Put Buka & Suya (Oshodi)', x:  122, z: -126, color: '#e65100', badge: 'MAMA PUT BUKA' },
  { id: 'buka_yaba',   kind: 'food', name: 'Yaba Jollof & Suya Spot',       x:  -80, z:  -58, color: '#d84315', badge: 'JOLLOF & SUYA' },
  { id: 'buka_lekki',  kind: 'food', name: 'Lekki Grill & Chapman Lounge',  x:  -56, z:  146, color: '#ad1457', badge: 'LEKKI GRILL' },

  // Full Dedicated 44m x 40m Gated Nigerian Bank HQ Compounds (set deep back on full 52m commercial blocks!)
  { id: 'atm_ikeja',   kind: 'atm',  bankBrand: 'GTBank',      name: 'GTBank Ikeja HQ Compound & ATMs',      x: -102, z: -238, interactX: -94,  interactZ: -242, color: '#dd4f05', accent: '#ffffff', badge: 'GTBANK HQ COMPOUND' },
  { id: 'atm_lekki',   kind: 'atm',  bankBrand: 'Access Bank', name: 'Access Bank Lekki HQ Compound & ATMs', x: -102, z:  102, interactX: -94,  interactZ:   98, color: '#0a3b7a', accent: '#ff7a00', badge: 'ACCESS BANK HQ' },
  { id: 'atm_vi',      kind: 'atm',  bankBrand: 'Zenith Bank', name: 'Zenith Bank VI HQ Compound & ATMs',    x: -238, z:  238, interactX: -230, interactZ:  234, color: '#b71c1c', accent: '#ffffff', badge: 'ZENITH BANK VI HQ' },

  // Lagos Retail, Computer Village Phone Market & Education Shops
  { id: 'shop_comp_village', kind: 'shop', isPhoneShop: true, name: 'Computer Village Phone & Swap Hub (Ikeja)', x: -124, z: -206, color: '#0284c7', badge: 'COMPUTER VILLAGE PHONES' },
  { id: 'shop_yaba',         kind: 'shop', isPhoneShop: true, name: 'Yaba Tech Hub, Phones & Bags',             x:  -56, z:  -78, color: '#00695c', badge: 'YABA TECH SHOP' },
  { id: 'shop_balogun',      kind: 'shop',                    name: 'Balogun Ankara, Bags & Style Shop',        x: -282, z:  112, color: '#6a1b9a', badge: 'BALOGUN STYLE' },
];

const FOOD_MENU = [
  { id: 'gala_water', icon: '🥨', name: 'Gala & Cold Pure Water',       price: 500,   effects: { energy: 16, health: 5 },  desc: '+16 Energy · +5 Health' },
  { id: 'suya',       icon: '🍢', name: 'Peppered Beef Suya + Onions',  price: 2500,  effects: { energy: 26, sanity: 15 }, desc: '+26 Energy · +15 Sanity' },
  { id: 'jollof',     icon: '🍛', name: 'Smoky Lagos Jollof & Chicken', price: 3500,  effects: { energy: 40, health: 28, sanity: 15 }, desc: '+40 Energy · +28 Health · +15 Sanity' },
  { id: 'chapman',    icon: '🍹', name: 'Lekki Special Grill & Chapman',price: 15000, effects: { energy: 65, health: 45, sanity: 40, reputation: 4 }, desc: 'Full Boost +4 Rep' },
];

const SHOP_MENU = [
  // Wearable Bags (expand your carry capacity beyond your clothing pockets!)
  { id: 'bag_sling',     icon: '🎒', name: 'Crossbody Street Sling (+4 Slots)', price: 8500,  bagId: 'sling_bag',     desc: 'Wearable shoulder sling · +4 inventory slots' },
  { id: 'bag_backpack',  icon: '🎒', name: 'Lagos Tech Backpack (+8 Slots)',    price: 18000, bagId: 'backpack',      desc: 'Worn on your back · +8 inventory slots' },
  { id: 'bag_ghana',     icon: '🧳', name: 'Ghana-Must-Go Duffel (+14 Slots)',  price: 35000, bagId: 'ghana_must_go', desc: 'Heavy Lagos market pack · +14 inventory slots' },

  // Pocketed Outfits (each outfit gives its realistic pocket count!)
  { id: 'casual_jeans',  icon: '👖', name: 'Ikeja Denim Jeans & Polo (4 Pockets)', price: 11000, outfitId: 'casual_jeans',  effects: { reputation: 6 }, desc: '4 real jeans pockets · +6 Rep' },
  { id: 'cargo_hustler', icon: '🧥', name: 'Oshodi Cargo Pants & Jacket (6 Pockets)', price: 16500, outfitId: 'cargo_hustler', effects: { reputation: 8, streetCred: 6 }, desc: '6 cargo pockets · +8 Rep · +6 Cred' },
  { id: 'ankara_fit',    icon: '🧥', name: 'Original Hollandis Ankara (3 Pockets)', price: 24000, outfitId: 'ankara_fit',    effects: { reputation: 14, streetCred: 8, sanity: 12 }, credit: 10, desc: '3 pockets · +14 Rep · +10 Credit' },
  { id: 'vi_suit',       icon: '👔', name: 'Executive Bespoke Suit (5 Pockets)',    price: 65000, outfitId: 'vi_suit',       effects: { reputation: 24, education: 5 }, credit: 20, desc: '5 suit pockets · +24 Rep · +20 Credit' },

  // Consumables & Education
  { id: 'clinic_pack',   icon: '🩺', name: 'Lagos Pharmacy Wellness Pack',      price: 6000,  packable: true, effects: { health: 60, energy: 45 }, credit: 0, desc: '+60 Health · +45 Energy (Pack or Use)' },
  { id: 'tech_course',   icon: '💻', name: 'Yaba Coding & Business Course',     price: 12000, effects: { education: 15, sanity: -5 }, credit: 12, desc: '+15 Education · +12 Credit Score' },
];

export default class EconomySystem {
  constructor(scene, playerState, { onToast, getDistrictName, camera = null } = {}) {
    this.scene = scene;
    this._npcBudget = new NPCVisibilityBudget(camera);
    this.playerState = playerState;
    this.onToast = onToast || (() => {});
    this.getDistrictName = getDistrictName || (() => 'Lagos');

    this._group = new THREE.Group();
    this._group.name = 'lagos_economy_booths';
    scene.add(this._group);

    // Separate un-batched group for live rigged Mama Put Madams, Bank Guards & Shopkeepers!
    this._npcGroup = new THREE.Group();
    this._npcGroup.name = 'lagos_economy_npcs';
    scene.add(this._npcGroup);

    /** Solid physics colliders exported to CollisionSystem! */
    this.colliders = [];

    this._npcMixers = [];
    this._nearSpot = null;
    this._nearSpotDist = Infinity;
    this._modalOpen = false;
    this._inventory = null;
    this._build3DSpots();
    this._buildUI();
  }

  setInventory(inv) {
    this._inventory = inv;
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
        // GRAND 44m x 40m GATED NIGERIAN BANK HQ COMPOUND (FULL COMMERCIAL PLOT!)
        // Set deep back from the road with drive-in customer parking lot,
        // security gatehouse, 2-story banking hall, 4-ATM gallery & Mikano gen!
        // ===================================================================
        const asphaltMat = new THREE.MeshStandardMaterial({ color: '#333840', roughness: 0.88 });
        const lineMat    = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.65 });
        const hedgeMat   = new THREE.MeshStandardMaterial({ color: '#2e6b34', roughness: 0.90 });
        const mikanoMat  = new THREE.MeshStandardMaterial({ color: '#1b5e20', roughness: 0.45, metalness: 0.35 });
        const carCols    = ['#1e293b', '#b91c1c', '#e2e8f0', '#1d4ed8'];

        // 1. Flush Compound Paved Lot (44m wide x 40m deep) + Driveway Apron to Road!
        //    Placed strictly flush at y = 0.012..0.016m so player shoes stand ON TOP cleanly (zero foot sinking!).
        const compoundFloorGeo = new THREE.PlaneGeometry(44, 40);
        compoundFloorGeo.rotateX(-Math.PI / 2);
        const compoundFloor = new THREE.Mesh(compoundFloorGeo, tileMat);
        compoundFloor.position.set(0, 0.012, 0);
        compoundFloor.receiveShadow = true;
        g.add(compoundFloor);

        // Asphalt Customer Car Park & Drive Lane inside Compound
        const parkGeo = new THREE.PlaneGeometry(36, 17);
        parkGeo.rotateX(-Math.PI / 2);
        const parkingLot = new THREE.Mesh(parkGeo, asphaltMat);
        parkingLot.position.set(0, 0.016, 10.5);
        parkingLot.receiveShadow = true;
        g.add(parkingLot);

        // Driveway Apron connecting wide open front gate smoothly to the street
        const apronGeo = new THREE.PlaneGeometry(11.0, 6.4);
        apronGeo.rotateX(-Math.PI / 2);
        const apron = new THREE.Mesh(apronGeo, asphaltMat);
        apron.position.set(0, 0.015, 22.8);
        apron.receiveShadow = true;
        g.add(apron);

        // Crisp Painted Customer Parking Bays (Left & Right rows!)
        for (const side of [-1, 1]) {
          for (let b = 0; b < 4; b++) {
            const bx = side * (6.2 + b * 3.1);
            const stripeGeo = new THREE.PlaneGeometry(0.14, 5.2);
            stripeGeo.rotateX(-Math.PI / 2);
            const stripe = new THREE.Mesh(stripeGeo, lineMat);
            stripe.position.set(bx, 0.020, 13.5);
            g.add(stripe);
          }
        }

        // Parked Customer Sedans inside the Bank Compound Parking Lot
        const parkedSpots = [
          { x: -10.8, z: 13.5, col: carCols[0] },
          { x: -13.9, z: 13.5, col: carCols[2] },
          { x:  10.8, z: 13.5, col: carCols[1] },
        ];
        for (const pc of parkedSpots) {
          const carMat = new THREE.MeshStandardMaterial({ color: pc.col, roughness: 0.28, metalness: 0.65 });
          const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 4.3), carMat);
          chassis.position.set(pc.x, 0.56, pc.z);
          g.add(chassis);
          const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.62, 2.2), glassMat);
          cabin.position.set(pc.x, 1.18, pc.z - 0.1);
          g.add(cabin);
          for (const wx of [-0.95, 0.95]) {
            for (const wz of [-1.35, 1.35]) {
              const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 8), metalMat);
              wh.rotation.z = Math.PI / 2;
              wh.position.set(pc.x + wx, 0.32, pc.z + wz);
              g.add(wh);
            }
          }
          this.colliders.push({ x: s.x + pc.x, z: s.z + pc.z, w: 2.1, d: 4.5, h: 1.5, rotY: 0, kind: 'bank_parked_car' });
        }

        // 2. High 2.6m Perimeter Security Walls + Coping Cap + Electric Fence Stanchions!
        const wallH = 2.6;
        const backWall = new THREE.Mesh(new THREE.BoxGeometry(44, wallH, 0.42), concreteMat);
        backWall.position.set(0, wallH / 2, -19.8);
        g.add(backWall);
        const backCap = new THREE.Mesh(new THREE.BoxGeometry(44.2, 0.16, 0.56), brandMat);
        backCap.position.set(0, wallH + 0.08, -19.8);
        g.add(backCap);

        for (const sx of [-21.8, 21.8]) {
          const sw = new THREE.Mesh(new THREE.BoxGeometry(0.42, wallH, 40), concreteMat);
          sw.position.set(sx, wallH / 2, 0);
          g.add(sw);
          const sc = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 40.2), brandMat);
          sc.position.set(sx, wallH + 0.08, 0);
          g.add(sc);
        }

        // Front Perimeter Wall with WIDE 10m Open Drive-In/Walk-In Gate (x = -5..+5)
        for (const side of [-1, 1]) {
          const fw = new THREE.Mesh(new THREE.BoxGeometry(16.8, wallH, 0.42), concreteMat);
          fw.position.set(side * 13.4, wallH / 2, 19.8);
          g.add(fw);
          const fc = new THREE.Mesh(new THREE.BoxGeometry(17.0, 0.16, 0.56), brandMat);
          fc.position.set(side * 13.4, wallH + 0.08, 19.8);
          g.add(fc);
          // Grand Branded Entrance Gate Pillars
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.8, 1.1), brandMat);
          pillar.position.set(side * 5.2, 1.9, 19.8);
          g.add(pillar);
        }

        // Entrance Overhead Branded Gate Archway Sign ("GTBank · WELCOME")
        const gateTex = assets.createSignBoardTexture(
          s.bankBrand || 'GTBank',
          'CUSTOMER COMPOUND · 24/7 ATM ACCESS',
          s.color,
          '#FFFFFF',
          '#FFD700'
        );
        const gateArch = new THREE.Mesh(
          new THREE.BoxGeometry(11.4, 1.15, 0.34),
          new THREE.MeshStandardMaterial({ map: gateTex, emissiveMap: gateTex, emissive: '#ffffff', emissiveIntensity: 0.38, roughness: 0.3 })
        );
        gateArch.position.set(0, 4.35, 19.8);
        g.add(gateArch);

        // Manned Compound Security Gatehouse inside left of Entrance Gate
        const gateHouse = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.9, 2.8), wallMat);
        gateHouse.position.set(-7.6, 1.45, 17.5);
        g.add(gateHouse);
        const ghRoof = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.32, 3.2), brandMat);
        ghRoof.position.set(-7.6, 3.05, 17.5);
        g.add(ghRoof);
        const ghWin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 0.12), glassMat);
        ghWin.position.set(-5.9, 1.85, 17.5);
        ghWin.rotation.y = Math.PI / 2;
        g.add(ghWin);

        // Landscaped Green Compound Hedges flanking driveway & building
        for (const hx of [-18.5, 18.5]) {
          const hedge = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.85, 18), hedgeMat);
          hedge.position.set(hx, 0.55, 6);
          g.add(hedge);
        }

        // 3. GRAND 2-STORY NIGERIAN BANK HEADQUARTERS BUILDING (Set 28m back from front street!)
        const bankW = 20.5;
        const bankH = 8.4;
        const bankD = 10.6;
        const bankZ = -10.0;
        const bankBody = new THREE.Mesh(new THREE.BoxGeometry(bankW, bankH, bankD), wallMat);
        bankBody.position.set(0, bankH / 2 + 0.1, bankZ);
        g.add(bankBody);

        // Corporate Brand Roof Fascia Crown
        const fascia = new THREE.Mesh(new THREE.BoxGeometry(bankW + 0.9, 1.45, bankD + 0.8), brandMat);
        fascia.position.set(0, bankH + 0.8, bankZ);
        g.add(fascia);

        // Upper-Floor Corporate Blue Curtain Glass Wall + Vertical Aluminum Mullions!
        const upperGlass = new THREE.Mesh(new THREE.BoxGeometry(17.8, 3.1, 0.18), glassMat);
        upperGlass.position.set(0, 6.2, bankZ + bankD / 2 + 0.08);
        g.add(upperGlass);
        for (let m = -8; m <= 8; m += 2.6) {
          const mul = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.25, 0.24), metalMat);
          mul.position.set(m, 6.2, bankZ + bankD / 2 + 0.11);
          g.add(mul);
        }

        // Ground-Floor Grand Banking Hall Entrance Portico + Columns + Revolving/Sliding Glass Doors
        const portico = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.42, 3.6), brandMat);
        portico.position.set(-2.5, 3.9, bankZ + bankD / 2 + 1.8);
        g.add(portico);
        for (const px of [-6.3, 1.3]) {
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.85, 0.65), concreteMat);
          col.position.set(px, 1.98, bankZ + bankD / 2 + 3.2);
          g.add(col);
        }
        const doors = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.2, 0.16), glassMat);
        doors.position.set(-2.5, 1.72, bankZ + bankD / 2 + 0.08);
        g.add(doors);

        // Big Illuminated Rooftop Bank HQ Signboard
        const signTex = assets.createSignBoardTexture(
          s.bankBrand || 'GTBank',
          'LAGOS HQ BRANCH & 24/7 ATM GALLERY',
          s.color,
          '#FFFFFF',
          '#FFD700'
        );
        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(14.5, 1.25, 0.18),
          new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffffff', emissiveIntensity: 0.48, roughness: 0.28 })
        );
        sign.position.set(0, bankH + 0.82, bankZ + bankD / 2 + 0.48);
        g.add(sign);

        // 4. DEDICATED COVERED 4-MACHINE 24/7 ATM GALLERY PAVILION (Right Wing of Bank Forecourt!)
        const atmX = 8.0;
        const atmZ = bankZ + bankD / 2 + 1.1; // z = -3.6
        const atmCanopy = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.28, 3.2), brandMat);
        atmCanopy.position.set(atmX, 3.35, atmZ + 0.6);
        g.add(atmCanopy);
        for (const px of [atmX - 3.3, atmX + 3.3]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.25, 6), metalMat);
          post.position.set(px, 1.7, atmZ + 1.9);
          g.add(post);
        }
        const atmBackWall = new THREE.Mesh(new THREE.BoxGeometry(7.0, 3.2, 0.45), wallMat);
        atmBackWall.position.set(atmX, 1.7, atmZ - 0.85);
        g.add(atmBackWall);

        for (let ai = 0; ai < 4; ai++) {
          const mx = atmX - 2.25 + ai * 1.5;
          const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.05, 0.48), brandMat);
          body.position.set(mx, 1.18, atmZ - 0.45);
          g.add(body);
          const scr = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.45, 0.06), screenMat);
          scr.position.set(mx, 1.55, atmZ - 0.20);
          g.add(scr);
          const pad = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.24), metalMat);
          pad.position.set(mx, 1.18, atmZ - 0.16);
          g.add(pad);
        }

        // Glowing Turquoise ATM Interaction Ring right inside the ATM Gallery Pavilion!
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.06, 6, 22), ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(atmX, 0.035, atmZ + 1.3);
        g.add(ring);

        // 5. Rear-Left Standby Mikano Generator House (authentic Nigerian bank compound!)
        const genBody = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.3, 2.8), mikanoMat);
        genBody.position.set(-15.5, 1.25, -13.0);
        g.add(genBody);

        // 6. Two Standing REAL Rigged 3D Bank Security Guards (1 at Entrance Gate, 1 at Banking Hall Doors!)
        this._spawnSpotNpc(s.x - 4.1, s.z + 18.2, {
          gender: 'male',
          yaw: 0.35,
          shirtColor: '#102542',
          shirtStyle: 'suit',
          pantsColor: '#0b1628',
          hatColor: '#0c1b33',
        });
        this._spawnSpotNpc(s.x - 5.2, s.z + bankZ + bankD / 2 + 1.9, {
          gender: 'male',
          yaw: 0.15,
          shirtColor: '#102542',
          shirtStyle: 'suit',
          pantsColor: '#0b1628',
          hatColor: '#0c1b33',
        });

        // 7. Register 100% SOLID Physics Colliders for EVERY compound wall, gatehouse, HQ building, ATM wall & generator!
        //    Front entrance gate (x = -5..+5 at z = +19.8) stays 100% OPEN so players can walk or drive right in!
        this.colliders.push({ x: s.x,         z: s.z + bankZ, w: bankW + 0.4, d: bankD + 0.4, h: bankH + 1.0, rotY: 0, kind: 'bank_building' });
        this.colliders.push({ x: s.x + atmX,  z: s.z + atmZ - 0.7, w: 7.2, d: 1.0, h: 3.3, rotY: 0, kind: 'bank_atm_wall' });
        this.colliders.push({ x: s.x - 7.6,   z: s.z + 17.5,  w: 3.6,  d: 3.0,  h: 3.2, rotY: 0, kind: 'bank_gatehouse' });
        this.colliders.push({ x: s.x - 15.5,  z: s.z - 13.0,  w: 4.6,  d: 3.0,  h: 2.5, rotY: 0, kind: 'bank_generator' });
        // Perimeter Walls (Back, Left, Right, and Front Left/Right Wings flanking 10m open gate)
        this.colliders.push({ x: s.x,         z: s.z - 19.8,  w: 44.2, d: 0.65, h: 2.8, rotY: 0, kind: 'bank_wall' });
        this.colliders.push({ x: s.x - 21.8,  z: s.z,         w: 0.65, d: 40.2, h: 2.8, rotY: 0, kind: 'bank_wall' });
        this.colliders.push({ x: s.x + 21.8,  z: s.z,         w: 0.65, d: 40.2, h: 2.8, rotY: 0, kind: 'bank_wall' });
        this.colliders.push({ x: s.x - 13.4,  z: s.z + 19.8,  w: 17.2, d: 0.65, h: 2.8, rotY: 0, kind: 'bank_wall' });
        this.colliders.push({ x: s.x + 13.4,  z: s.z + 19.8,  w: 17.2, d: 0.65, h: 2.8, rotY: 0, kind: 'bank_wall' });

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

        // 9. REAL Animated Rigged 3D Mama Put Madam standing full height serving behind the Jollof pots!
        this._spawnSpotNpc(s.x - 0.15, s.z - 0.72, {
          gender: 'female',
          yaw: 0,
          shirtColor: '#0d735c',
          shirtStyle: 'ankara',
          accentColor: '#FFD600',
          pantsColor: '#1c2c4a',
          hatColor: '#facc15',
          isGele: true,
        });

        // Register 100% SOLID physics colliders for Buka serving counter, Suya grill & dining table!
        this.colliders.push({ x: s.x - 0.3,  z: s.z + 0.2,  w: 4.4, d: 1.45, h: 1.4, rotY: 0, kind: 'buka_counter' });
        this.colliders.push({ x: s.x + 2.35, z: s.z + 0.35, w: 1.3, d: 0.85, h: 1.3, rotY: 0, kind: 'suya_grill' });
        this.colliders.push({ x: s.x - 0.3,  z: s.z + 2.15, w: 1.9, d: 1.35, h: 0.9, rotY: 0, kind: 'buka_table' });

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
        this._spawnSpotNpc(s.x, s.z - 1.0, {
          gender: s.id === 'shop_balogun' ? 'female' : 'male',
          yaw: 0,
          shirtColor: s.color,
          shirtStyle: s.id === 'shop_balogun' ? 'ankara' : 'streetwear',
          isGele: s.id === 'shop_balogun',
          hatColor: s.id === 'shop_balogun' ? '#880e4f' : null,
        });

        // Register 100% SOLID physics collider for Shop counter!
        this.colliders.push({ x: s.x, z: s.z, w: 4.0, d: 1.7, h: 2.8, rotY: 0, kind: 'shop_booth' });
      }

      this._group.add(g);
    }

    // Batch all static Buka pots, Bank compounds, counters & walls into minimal GPU draw calls!
    assets.batchStaticGroup(this._group, { quadrants: false });
  }

  _spawnSpotNpc(worldX, worldZ, {
    gender = 'female',
    yaw = 0,
    shirtColor = '#1e3a5f',
    shirtStyle = 'ankara',
    accentColor = '#FFD700',
    pantsColor = '#1c2838',
    hatColor = null,
    isGele = false,
  }) {
    const holder = new THREE.Group();
    holder.position.set(worldX, 0.14, worldZ);
    holder.rotation.y = yaw;
    this._npcGroup.add(holder);

    assets.loadRiggedHuman(gender).then(({ scene: model, animations }) => {
      if (!holder.parent) return;
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const rawH = Math.max(0.5, box.max.y - box.min.y);
      const targetH = gender === 'female' ? 1.72 : 1.82;
      model.scale.setScalar(targetH / rawH);
      model.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(model);
      model.position.y -= scaledBox.min.y;

      assets.styleHumanRig(model, {
        gender,
        skinColor: '#5a341c',
        shirtColor,
        shirtStyle,
        accentColor,
        pantsColor,
        hatColor,
        isGele,
        castShadow: false,
      });

      holder.add(model);

      const mixer = new THREE.AnimationMixer(model);
      const rawIdle =
        animations?.find((c) => /^idle_loop$|^idle$/i.test(c.name)) ||
        animations?.find((c) => /idle/i.test(c.name) && !/crouch|swim|spell/i.test(c.name)) ||
        animations?.[0];
      let clip = null;
      if (rawIdle) {
        // Strip root.position so Idle_Loop never shifts Mama Put Madam / Bank Guard underground!
        clip = rawIdle.clone();
        clip.tracks = clip.tracks.filter((tr) => tr.name !== 'root.position');
        mixer.clipAction(clip).play();
      }
      assets.prepareNPCIdleCulling(model, mixer, clip);
      this._npcBudget.add(model, mixer);
      this._npcMixers.push(mixer);
    }).catch(() => {});
  }

  _buildUI() {
    if (typeof document === 'undefined') return;

    // Floating center prompt removed — EconomySystem feeds the contextual ACT button!
    this._promptBtn = null;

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

  buyItem(item, packIntoInventory = false) {
    if (!this.playerState?.canAfford(item.price)) {
      this.onToast(`Insufficient cash! You need ₦${item.price.toLocaleString()}.`);
      return false;
    }

    // Wearable Bag purchase
    if (item.bagId && this._inventory) {
      if (this._inventory.hasBag(item.bagId)) {
        this._inventory.equipBag(item.bagId);
        return true;
      }
      this.playerState.spend(item.price);
      this._inventory.unlockAndEquipBag(item.bagId);
      this.onToast(`Equipped ${item.name}!`);
      return true;
    }

    // Pocketed Outfit purchase
    if (item.outfitId && this._inventory) {
      if (this._inventory.hasOutfit(item.outfitId)) {
        this._inventory.equipOutfit(item.outfitId);
        return true;
      }
      this.playerState.spend(item.price);
      this._inventory.unlockAndEquipOutfit(item.outfitId);
      for (const [k, delta] of Object.entries(item.effects || {})) this.playerState.modStat(k, delta);
      if (item.credit) this.playerState.modCreditScore(item.credit);
      this.onToast(`Bought & equipped ${item.name}!`);
      return true;
    }

    // Pack consumable into realistic Clothing Pockets / Carried Bag!
    if (packIntoInventory && this._inventory) {
      const added = this._inventory.addItem({
        id: item.id,
        name: item.name,
        category: 'consumable',
        desc: item.desc,
        effects: item.effects,
      });
      if (!added.ok) return false;
      this.playerState.spend(item.price);
      this.onToast(`Packed ${item.name} into Pockets/Bag!`);
      return true;
    }

    this.playerState.spend(item.price);
    for (const [k, delta] of Object.entries(item.effects || {})) {
      this.playerState.modStat(k, delta);
    }
    if (item.credit) this.playerState.modCreditScore(item.credit);
    this.onToast(`Bought ${item.name} (${item.desc})!`);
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
      <div style="display:flex;flex-wrap:wrap;gap:12px;padding:7px 10px;border-radius:8px;background:rgba(255,255,255,0.05);font-size:11.5px;margin-bottom:11px">
        <span>CASH: <b style="color:#69f0ae">₦${cash.toLocaleString()}</b></span>
        <span>BANK: <b style="color:#4fc3f7">₦${bank.toLocaleString()}</b></span>
        <span>CREDIT: <b style="color:#FFD700">${credit}</b></span>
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

      // ── COMPUTER VILLAGE / YABA TECH SMARTPHONE MARKET (BUY & SWAP / TRADE-IN!) ──
      if (spot.isPhoneShop) {
        const curPhone = getPhoneById(this.playerState?.phoneModelId);
        const phoneHdr = document.createElement('div');
        Object.assign(phoneHdr.style, {
          padding: '8px 10px', borderRadius: '9px', marginBottom: '2px',
          background: 'rgba(14,165,233,0.14)', border: '1px solid rgba(56,189,248,0.4)',
          fontSize: '11.5px', color: '#e0f2fe',
        });
        phoneHdr.innerHTML = curPhone
          ? `<div style="font-weight:900;color:#38bdf8;margin-bottom:2px">SMARTPHONES · BUY OR TRADE-IN SWAP</div>
             <div>Your Phone: <b>${curPhone.name}</b> (${curPhone.os.toUpperCase()}) · Trade-In Value: <b style="color:#4ade80">₦${curPhone.tradeIn.toLocaleString()}</b></div>`
          : `<div style="font-weight:900;color:#fbbf24;margin-bottom:2px">BUY YOUR FIRST SMARTPHONE</div>
             <div>You currently have <b>No Phone</b>. Buy any Android or iPhone below to unlock your <b>PHONE</b> app!</div>`;
        list.appendChild(phoneHdr);

        for (const p of PHONE_CATALOG) {
          const isCurrent = curPhone?.id === p.id;
          const swapCost = getSwapDifference(curPhone?.id, p.id);
          const pRow = document.createElement('div');
          Object.assign(pRow.style, {
            display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px',
            padding: '8px 10px', borderRadius: '9px',
            background: isCurrent ? 'rgba(34,197,94,0.12)' : 'rgba(255,255,255,0.05)',
            border: `1px solid ${isCurrent ? 'rgba(34,197,94,0.45)' : 'rgba(255,255,255,0.12)'}`,
          });
          const osTag = p.os === 'ios'
            ? `<span style="padding:1px 5px;border-radius:4px;background:#38bdf8;color:#082f49;font-size:9px;font-weight:900">iOS</span>`
            : `<span style="padding:1px 5px;border-radius:4px;background:#22c55e;color:#052e16;font-size:9px;font-weight:900">ANDROID</span>`;
          pRow.innerHTML = `
            <div>
              <div style="font-size:12px;font-weight:800;display:flex;align-items:center;gap:6px">${p.name} ${osTag}</div>
              <div style="font-size:10px;color:#9eb0cc">${p.tier} · ${p.storage} · ${p.network}</div>
            </div>
            <div style="display:flex;gap:5px;flex-shrink:0">
              ${isCurrent
                ? `<span style="padding:6px 10px;border-radius:8px;background:rgba(34,197,94,0.22);color:#4ade80;font-size:10.5px;font-weight:900">OWNED</span>`
                : `
                  ${curPhone
                    ? `<button data-phone-swap="${p.id}" type="button" style="padding:6px 9px;border-radius:8px;border:none;background:#f59e0b;color:#111;font-weight:900;font-size:10.5px;cursor:pointer;white-space:nowrap">Swap ₦${swapCost.toLocaleString()}</button>`
                    : ''}
                  <button data-phone-buy="${p.id}" type="button" style="padding:6px 9px;border-radius:8px;border:none;background:#0284c7;color:#fff;font-weight:800;font-size:10.5px;cursor:pointer;white-space:nowrap">Buy ₦${p.price.toLocaleString()}</button>
                `}
            </div>
          `;
          pRow.querySelector('[data-phone-buy]')?.addEventListener('click', () => {
            if (!this.playerState?.spend(p.price)) {
              this.onToast(`Need ₦${p.price.toLocaleString()} to buy ${p.name}!`);
              return;
            }
            this.playerState.setPhone(p.id);
            this.onToast(`Bought ${p.name} (${p.os.toUpperCase()})! PHONE app unlocked!`);
            this.openSpotModal(spot);
          });
          pRow.querySelector('[data-phone-swap]')?.addEventListener('click', () => {
            if (swapCost > 0 && !this.playerState?.spend(swapCost)) {
              this.onToast(`Need ₦${swapCost.toLocaleString()} top-up to swap for ${p.name}!`);
              return;
            }
            const oldName = curPhone?.name || 'Old Phone';
            this.playerState.setPhone(p.id);
            this.onToast(`Swapped ${oldName} -> ${p.name} (${p.os.toUpperCase()}) for ₦${swapCost.toLocaleString()}!`);
            this.openSpotModal(spot);
          });
          list.appendChild(pRow);
        }

        const gearHdr = document.createElement('div');
        gearHdr.textContent = 'BAGS, CLOTHES & GEAR';
        Object.assign(gearHdr.style, { fontSize: '10.5px', fontWeight: '900', color: '#fbbf24', letterSpacing: '0.7px', marginTop: '6px' });
        list.appendChild(gearHdr);
      }

      for (const item of items) {
        const canPack = spot.kind === 'food' || item.packable;
        const ownedBag = item.bagId && this._inventory?.hasBag(item.bagId);
        const ownedFit = item.outfitId && this._inventory?.hasOutfit(item.outfitId);
        const primaryLabel = (ownedBag || ownedFit)
          ? 'Equip'
          : (spot.kind === 'food' ? `Eat ₦${item.price.toLocaleString()}` : `₦${item.price.toLocaleString()}`);

        const row = document.createElement('div');
        Object.assign(row.style, {
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px',
          padding: '9px 10px', borderRadius: '9px', background: 'rgba(255,255,255,0.05)',
          border: '1px solid rgba(255,255,255,0.12)',
        });
        row.innerHTML = `
          <div>
            <div style="font-size:12.5px;font-weight:800">${item.name}</div>
            <div style="font-size:10.5px;color:#9eb0cc">${item.desc}</div>
          </div>
          <div style="display:flex;gap:5px;flex-shrink:0">
            <button data-act="buy" type="button" style="padding:7px 10px;border-radius:8px;border:none;background:#008751;color:#fff;font-weight:800;font-size:11px;cursor:pointer;white-space:nowrap">
              ${primaryLabel}
            </button>
            ${canPack ? `<button data-act="pack" type="button" style="padding:7px 9px;border-radius:8px;border:1px solid #38bdf8;background:rgba(14,165,233,0.18);color:#38bdf8;font-weight:800;font-size:11px;cursor:pointer;white-space:nowrap">Pack</button>` : ''}
          </div>
        `;
        row.querySelector('[data-act="buy"]').addEventListener('click', () => {
          if (this.buyItem(item, false)) this.openSpotModal(spot);
        });
        row.querySelector('[data-act="pack"]')?.addEventListener('click', () => {
          if (this.buyItem(item, true)) this.openSpotModal(spot);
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

  setGraphicsProfile(profile) { this._npcBudget.setGraphicsProfile(profile); }

  getGraphicsStats() { return this._npcBudget.getStats(); }

  update(playerPos, dt = 0.016) {
    // Animate Mama Put Madam & Bank Security Guards cleanly!
    const safeDt = Math.min(dt || 0.016, 0.05);
    const presentation = this._npcBudget.update(safeDt, playerPos);
    presentation.proximityChecks = playerPos ? LAGOS_ECONOMY_SPOTS.length : 0;
    presentation.aiUpdates = 0; // Vendors/guards are stationary, not crowd locomotion AI.

    if (!playerPos) return;
    let best = null;
    let bestD = 9.5;
    for (const s of LAGOS_ECONOMY_SPOTS) {
      const ix = s.interactX ?? s.x;
      const iz = s.interactZ ?? s.z;
      const d = Math.hypot(playerPos.x - ix, playerPos.z - iz);
      if (d < bestD) { bestD = d; best = s; }
    }
    this._nearSpot = best;
    this._nearSpotDist = best ? bestD : Infinity;
  }

  getNearbyPrompt() {
    if (!this._nearSpot || this._modalOpen) return null;
    const s = this._nearSpot;
    if (s.kind === 'atm') {
      return {
        kind: 'bank',
        label: 'BANK',
        sub: (s.bankBrand || 'ATM').toUpperCase(),
        color: 'linear-gradient(145deg, #dd4f05, #f97316)',
        fg: '#ffffff',
        border: '#fed7aa',
        dist: this._nearSpotDist ?? 5,
        trigger: () => this.openSpotModal(s),
      };
    }
    if (s.kind === 'food') {
      return {
        kind: 'food',
        label: 'EAT',
        sub: 'BUKA',
        color: 'linear-gradient(145deg, #c2410c, #fb923c)',
        fg: '#ffffff',
        border: '#fed7aa',
        dist: this._nearSpotDist ?? 5,
        trigger: () => this.openSpotModal(s),
      };
    }
    return {
      kind: 'shop',
      label: 'SHOP',
      sub: 'BAGS/FIT',
      color: 'linear-gradient(145deg, #0f766e, #14b8a6)',
      fg: '#ffffff',
      border: '#99f6e4',
      dist: this._nearSpotDist ?? 5,
      trigger: () => this.openSpotModal(s),
    };
  }
}
