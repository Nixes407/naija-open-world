import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import assets from '../core/AssetManager.js';

/**
 * CharacterController.js
 * ---------------------------------------------------------------------------
 * Real rigged & skeletally animated 3D Lagos protagonist using Quaternius CC0
 * humanoid (`character.glb` + `animations.glb`) with:
 *   - Built-in CANNON-ES physics world (`this.world`) shared by RoadNetwork &
 *     CollisionSystem
 *   - Bone-partitioned PBR materials (Skin, Nigerian Outfit/Ankara/Agbada/Suit,
 *     Trousers, Shoes) customized live by CharacterCreator
 *   - Head/neck bone-attached 3D Nigerian hairstyles, beard & accessories
 *   - Smooth THREE.AnimationMixer crossfading (Idle, Walk, Jog, Sprint, Jump)
 *   - GTA V-style over-the-shoulder third-person camera (`V` cycles presets,
 *     mouse wheel zooms, pointer-lock + click-drag + Q/E + MobileControls)
 */

const CAMERA_MODES = [
  { name: 'GTA Close',  dist: 3.4, height: 1.62, shoulder: 0.48 },
  { name: 'GTA Medium', dist: 5.2, height: 1.85, shoulder: 0.42 },
  { name: 'GTA Wide',   dist: 7.4, height: 2.25, shoulder: 0.25 },
];

export class CharacterController {
  constructor({ renderer, input, mobileControls } = {}) {
    this.renderer       = renderer;
    this.scene          = renderer.scene;
    this.camera         = renderer.camera;
    this.input          = input;
    this.mobileControls = mobileControls;

    // ── CANNON-ES Physics World (shared with RoadNetwork & CollisionSystem) ──
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -22, 0),
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = false;

    const groundMat = new CANNON.Material('ground');
    const playerMat = new CANNON.Material('player');
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(groundMat, playerMat, {
        friction: 0.0,
        restitution: 0.0,
      })
    );
    const groundPlane = new CANNON.Body({
      type: CANNON.Body.STATIC,
      material: groundMat,
    });
    groundPlane.addShape(new CANNON.Plane());
    groundPlane.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(groundPlane);
    this._playerPhysicsMat = playerMat;

    // ── Movement tuning ──────────────────────────────────────────────────
    this.walkSpeed   = 4.8;
    this.sprintSpeed = 9.6;
    this.jumpForce   = 8.2;
    this.isGrounded  = false;
    this.isSprinting = false;
    this.isMoving    = false;

    // ── GTA V Over-the-shoulder Camera ───────────────────────────────────
    this.cameraYaw      = Math.PI;
    this.cameraPitch    = 0.16;
    this.cameraModeIdx  = 1;
    this.cameraDist     = CAMERA_MODES[1].dist;
    this.cameraHeight   = CAMERA_MODES[1].height;
    this.cameraShoulder = CAMERA_MODES[1].shoulder;
    this._smoothCamPos  = new THREE.Vector3(0, 3.2, 6);
    this._smoothLookAt  = new THREE.Vector3(0, 1.4, 0);
    this._camInit       = false;

    /** Live world position vector read by Renderer & MiniMap. */
    this.position = new THREE.Vector3(-25, 0, 25);

    // ── Appearance state (updated live by CharacterCreator) ──────────────
    this._appearance = {
      gender: 'male',
      skinTone: '#8D5524',
      hairStyle: 'fade',
      hairColor: '#1a1a1a',
      beard: 'clean',
      clothes: 'streetwear',
      shoes: 'sneakers',
      accessory: 'none',
    };

    // ── Root visual group & skeletal animation rig ───────────────────────
    this.mesh = new THREE.Group();
    this.mesh.name = 'player';
    this.scene.add(this.mesh);

    this._rigContainer = new THREE.Group();
    this.mesh.add(this._rigContainer);

    this._mixer = null;
    this._actions = {};
    this._activeAnim = null;
    this._rigLoaded = false;
    this._loadedGender = null;
    this._rigModel = null;
    this._rigLoadSeq = 0;
    this._headBone = null;
    this._neckBone = null;
    this._headDecorGroup = null;
    this._neckDecorGroup = null;

    this._charMats = {
      skin: new THREE.MeshStandardMaterial({
        color: '#8D5524',
        roughness: 0.62,
        metalness: 0.02,
      }),
      shirt: new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.80,
        metalness: 0.04,
      }),
      trousers: new THREE.MeshStandardMaterial({
        color: '#223142',
        roughness: 0.85,
        metalness: 0.04,
      }),
      shoes: new THREE.MeshStandardMaterial({
        color: '#1b1d20',
        roughness: 0.52,
        metalness: 0.12,
      }),
      hair: new THREE.MeshStandardMaterial({
        color: '#181512',
        roughness: 0.88,
        metalness: 0.04,
      }),
    };

    this._fallbackMesh = null;

    this._buildPhysicsBody();
    this._buildTempFallback();
    this._loadRiggedCharacter();

    // Start on open central avenue right beside Oshodi Motor Park & Pedestrian Bridge
    this.setPosition(-25, 0.2, 25);
  }

  /* ------------------------------------------------------------------------ */
  /* Physics Capsule Body                                                     */
  /* ------------------------------------------------------------------------ */

  _buildPhysicsBody() {
    this.body = new CANNON.Body({
      mass: 72,
      fixedRotation: true,
      linearDamping: 0.06,
      allowSleep: false,
      material: this._playerPhysicsMat,
    });

    const radius = 0.36;
    this.body.addShape(new CANNON.Sphere(radius), new CANNON.Vec3(0, -0.54, 0));
    this.body.addShape(new CANNON.Cylinder(radius, radius, 0.9, 8), new CANNON.Vec3(0, 0.0, 0));
    this.body.addShape(new CANNON.Sphere(radius), new CANNON.Vec3(0, 0.54, 0));

    this.body.position.set(-25, 1.4, 25);
    this.world.addBody(this.body);

    this.body.addEventListener('collide', (e) => {
      const normal = new CANNON.Vec3();
      if (e.contact.bi.id === this.body.id) {
        e.contact.ni.negate(normal);
      } else {
        normal.copy(e.contact.ni);
      }
      if (normal.y > 0.45) {
        this.isGrounded = true;
      }
    });
  }

  _buildTempFallback() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.28, 1.15, 6, 12),
      this._charMats.shirt
    );
    body.position.y = 0.88;
    body.castShadow = true;
    g.add(body);
    this._fallbackMesh = g;
    this._rigContainer.add(g);
  }

  /* ------------------------------------------------------------------------ */
  /* Load Real Rigged Quaternius Humanoid + Partition Clothing Groups         */
  /* ------------------------------------------------------------------------ */

  async _loadRiggedCharacter(gender = 'male') {
    const seq = ++this._rigLoadSeq;
    const targetGender = gender === 'female' ? 'female' : 'male';
    try {
      const { scene: model, animations: clips } = await assets.loadRiggedHuman(targetGender);
      // Ignore stale load if gender changed while fetching
      if (seq !== this._rigLoadSeq) return;

      if (this._fallbackMesh) {
        this._rigContainer.remove(this._fallbackMesh);
        this._fallbackMesh = null;
      }
      if (this._rigModel) {
        this._rigContainer.remove(this._rigModel);
        this._rigModel = null;
      }
      if (this._mixer) {
        this._mixer.stopAllAction();
        this._mixer = null;
      }
      this._actions = {};
      this._activeAnim = null;
      this._headBone = null;
      this._neckBone = null;
      this._headDecorGroup = null;
      this._neckDecorGroup = null;

      // Normalize height: 1.68m for female, 1.78m for male, feet flush at y = 0
      const targetHeight = targetGender === 'female' ? 1.68 : 1.78;
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      box.getSize(size);
      if (size.y > 0.1) {
        const s = targetHeight / size.y;
        model.scale.setScalar(s);
        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        model.position.y -= scaledBox.min.y;
      }

      model.traverse((obj) => {
        if (obj.isBone) {
          if (obj.name === 'Head') this._headBone = obj;
          if (obj.name === 'neck_01') this._neckBone = obj;
        }
        if (!obj.isSkinnedMesh) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;

        if (obj.name === 'Eyebrows') {
          obj.material = this._charMats.hair;
        } else if (obj.name === 'Eyes') {
          const origMap = obj.material?.map || null;
          obj.material = new THREE.MeshStandardMaterial({
            map: origMap,
            roughness: 0.25,
            metalness: 0.05,
          });
        } else {
          this._partitionBodyMesh(obj);
        }
      });

      this._rigModel = model;
      this._loadedGender = targetGender;
      this._rigContainer.add(model);

      if (this._headBone) {
        this._headDecorGroup = new THREE.Group();
        this._headBone.add(this._headDecorGroup);
      }
      if (this._neckBone) {
        this._neckDecorGroup = new THREE.Group();
        this._neckBone.add(this._neckDecorGroup);
      }

      this._mixer = new THREE.AnimationMixer(model);
      for (const rawClip of clips) {
        const clip = rawClip.clone();
        clip.tracks = clip.tracks.filter((tr) => tr.name !== 'root.position');
        this._actions[clip.name] = this._mixer.clipAction(clip);
      }

      this._rigLoaded = true;
      this._rebuildHeadDecor();
      this._playAnim('Idle_Loop', 0.0);
      this._mixer.update(0.05);
    } catch (err) {
      console.warn('Failed to load rigged character GLB:', err);
    }
  }

  _partitionBodyMesh(skinnedMesh) {
    const geom = skinnedMesh.geometry.clone();
    const index = geom.getIndex();
    const skinIdx = geom.getAttribute('skinIndex');
    const skinWgt = geom.getAttribute('skinWeight');
    const bones = skinnedMesh.skeleton?.bones || [];

    if (!index || !skinIdx || !skinWgt || bones.length === 0) {
      skinnedMesh.material = this._charMats.skin;
      return;
    }

    const boneToGroup = bones.map((b) => {
      const n = (b.name || '').toLowerCase();
      if (n.includes('foot') || n.includes('ball')) return 3; // shoes
      if (n.includes('pelvis') || n.includes('thigh') || n.includes('calf')) return 2; // trousers
      if (n.includes('spine') || n.includes('clavicle') || n.includes('upperarm')) return 1; // shirt
      return 0; // head, neck, lowerarm, hand, fingers -> skin
    });

    const buckets = [[], [], [], []];
    const arr = index.array;

    for (let i = 0; i < arr.length; i += 3) {
      const score = [0, 0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const v = arr[i + k];
        for (let w = 0; w < 4; w++) {
          const wt = skinWgt.getComponent(v, w);
          if (wt > 0) {
            const bi = skinIdx.getComponent(v, w);
            const g = boneToGroup[bi] ?? 0;
            score[g] += wt;
          }
        }
      }
      let best = 0;
      for (let g = 1; g < 4; g++) {
        if (score[g] > score[best]) best = g;
      }
      buckets[best].push(arr[i], arr[i + 1], arr[i + 2]);
    }

    const newIndices = new Uint32Array(arr.length);
    geom.clearGroups();
    let offset = 0;
    for (let g = 0; g < 4; g++) {
      const b = buckets[g];
      newIndices.set(b, offset);
      if (b.length > 0) {
        geom.addGroup(offset, b.length, g);
        offset += b.length;
      }
    }
    geom.setIndex(new THREE.BufferAttribute(newIndices, 1));

    skinnedMesh.geometry = geom;
    skinnedMesh.material = [
      this._charMats.skin,
      this._charMats.shirt,
      this._charMats.trousers,
      this._charMats.shoes,
    ];
  }

  /* ------------------------------------------------------------------------ */
  /* Apply CharacterCreator Customization                                     */
  /* ------------------------------------------------------------------------ */

  applyAppearance(config = {}) {
    if (!config) return;

    const rawSkin = config.skinTone;
    const skinHex = typeof rawSkin === 'string'
      ? rawSkin
      : (rawSkin?.color || rawSkin?.hex || this._appearance.skinTone);

    const originLook = config.origin?.autoLook || {};
    const gender = config.gender === 'female' ? 'female' : (config.gender === 'male' ? 'male' : this._appearance.gender);
    let chosenHair = config.hairStyle || originLook.hair || this._appearance.hairStyle;
    if (gender === 'female' && (chosenHair === 'fade' || chosenHair === 'waves' || chosenHair === 'low-cut') && config.autoGenerated) {
      chosenHair = 'braids';
    }

    this._appearance = {
      gender,
      skinTone: skinHex,
      hairStyle: chosenHair,
      hairColor: config.hairColor || originLook.hairColor || this._appearance.hairColor,
      beard: gender === 'female' ? 'clean' : (config.beard || originLook.beard || this._appearance.beard),
      clothes: config.clothes || originLook.clothes || this._appearance.clothes,
      shoes: config.shoes || originLook.shoes || this._appearance.shoes,
      accessory: config.accessory || originLook.accessory || this._appearance.accessory,
    };

    // Hot-swap the true 3D Female (character_female.glb) or Male (character.glb) skeleton!
    if (this._loadedGender !== gender) {
      this._loadRiggedCharacter(gender);
    }

    this._charMats.skin.color.set(this._appearance.skinTone);
    this._charMats.hair.color.set(this._appearance.hairColor);

    const clothStyle = this._appearance.clothes;
    let outfitKey = 'streetwear';
    let shirtBase = '#0b6623';
    let shirtAccent = '#FFD700';
    let trouserHex = '#1f2b3a';

    switch (clothStyle) {
      case 'ankara':
        outfitKey = 'ankara'; shirtBase = '#006837'; shirtAccent = '#FFD700'; trouserHex = '#1b2631';
        break;
      case 'agbada':
        outfitKey = 'agbada'; shirtBase = '#f4efe6'; shirtAccent = '#d4af37'; trouserHex = '#e8e0d2';
        break;
      case 'suit':
      case 'smart-casual':
        outfitKey = 'suit'; shirtBase = '#1c2536'; shirtAccent = '#8b1e24'; trouserHex = '#19202e';
        break;
      case 'designer':
        outfitKey = 'streetwear'; shirtBase = '#151518'; shirtAccent = '#d4af37'; trouserHex = '#202226';
        break;
      case 'foreign-brand':
        outfitKey = 'streetwear'; shirtBase = '#1d4e89'; shirtAccent = '#e63946'; trouserHex = '#2b3d54';
        break;
      case 'simple':
        outfitKey = 'streetwear'; shirtBase = '#4b6b53'; shirtAccent = '#d6c7a1'; trouserHex = '#2f2d2a';
        break;
      default:
        outfitKey = 'streetwear'; shirtBase = '#0b6623'; shirtAccent = '#FFD700'; trouserHex = '#1f2b3a';
        break;
    }

    const shirtTex = assets.getClothTexture(outfitKey, shirtBase, shirtAccent);
    this._charMats.shirt.map = shirtTex;
    this._charMats.shirt.color.set('#ffffff');
    this._charMats.shirt.needsUpdate = true;

    this._charMats.trousers.color.set(trouserHex);

    const shoeColors = {
      loafers: '#4e2e16',
      'dress-shoes': '#141414',
      trainers: '#e8e8e8',
      sneakers: '#d9d9d9',
      slippers: '#2a4d69',
      sandals: '#5c3c1e',
    };
    this._charMats.shoes.color.set(shoeColors[this._appearance.shoes] || '#1e1e1e');

    this._rebuildHeadDecor();
  }

  _rebuildHeadDecor() {
    if (!this._headDecorGroup) return;
    while (this._headDecorGroup.children.length > 0) {
      this._headDecorGroup.remove(this._headDecorGroup.children[0]);
    }
    if (this._neckDecorGroup) {
      while (this._neckDecorGroup.children.length > 0) {
        this._neckDecorGroup.remove(this._neckDecorGroup.children[0]);
      }
    }

    const hairMat = this._charMats.hair;
    const style = this._appearance.hairStyle;
    const isFemale = this._appearance.gender === 'female';

    if (style === 'afro') {
      const afro = new THREE.Mesh(new THREE.DodecahedronGeometry(isFemale ? 0.155 : 0.145, 2), hairMat);
      afro.position.set(0, 0.145, -0.015);
      afro.scale.set(1.08, 0.98, 1.06);
      afro.castShadow = true;
      this._headDecorGroup.add(afro);
    } else if (style === 'afro-puffs') {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.106, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.54), hairMat);
      cap.position.set(0, 0.12, -0.008);
      this._headDecorGroup.add(cap);
      const puffGeo = new THREE.DodecahedronGeometry(0.088, 2);
      for (const sx of [-1, 1]) {
        const puff = new THREE.Mesh(puffGeo, hairMat);
        puff.position.set(sx * 0.115, 0.195, -0.025);
        this._headDecorGroup.add(puff);
      }
    } else if (style === 'wig') {
      // Sleek Nigerian Bone-Straight shoulder-length wig
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.116, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
      crown.position.set(0, 0.122, -0.006);
      this._headDecorGroup.add(crown);
      const backCurtain = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.128, 0.30, 14, 1, true, Math.PI * 0.22, Math.PI * 1.56), hairMat);
      backCurtain.position.set(0, -0.015, -0.018);
      this._headDecorGroup.add(backCurtain);
    } else if (style === 'gele') {
      // Royal Nigerian Gele Headtie (sculpted layered gold/burgundy wrap)
      const geleMat = new THREE.MeshStandardMaterial({ color: '#b71c1c', roughness: 0.45, metalness: 0.25 });
      const goldBand = new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.35, metalness: 0.55 });
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.042, 10, 18), geleMat);
      wrap.rotation.x = Math.PI / 2 - 0.18;
      wrap.position.set(0, 0.155, -0.012);
      this._headDecorGroup.add(wrap);
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.105, 0.11, 16, 1, false, Math.PI * 0.15, Math.PI * 1.7), geleMat);
      fan.position.set(0, 0.205, -0.02);
      fan.rotation.x = -0.15;
      this._headDecorGroup.add(fan);
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.012, 8, 18), goldBand);
      trim.rotation.x = Math.PI / 2 - 0.18;
      trim.position.set(0, 0.145, -0.008);
      this._headDecorGroup.add(trim);
    } else if (style === 'dreadlocks' || style === 'braids') {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.112, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
      cap.position.set(0, 0.12, -0.008);
      this._headDecorGroup.add(cap);

      const count = style === 'dreadlocks' ? 14 : (isFemale ? 22 : 18);
      const rad = style === 'dreadlocks' ? 0.017 : 0.011;
      const len = style === 'dreadlocks' ? 0.21 : (isFemale ? 0.34 : 0.23);
      const strandGeo = new THREE.CylinderGeometry(rad * 0.85, rad, len, 6);
      for (let i = 0; i < count; i++) {
        const a = Math.PI * 0.22 + (i / (count - 1)) * Math.PI * 1.56;
        const strand = new THREE.Mesh(strandGeo, hairMat);
        strand.position.set(Math.sin(a) * 0.105, 0.12 - len * 0.45, -Math.cos(a) * 0.105);
        strand.rotation.z = -Math.sin(a) * 0.12;
        strand.rotation.x = Math.cos(a) * 0.14;
        this._headDecorGroup.add(strand);
      }
    } else if (style === 'low-cut' || style === 'fade' || style === 'waves') {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.108, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        hairMat
      );
      cap.position.set(0, 0.125, -0.006);
      cap.scale.set(1.02, style === 'fade' ? 1.12 : 0.98, 1.04);
      this._headDecorGroup.add(cap);
    }

    // Gold hoop earrings for female character
    if (isFemale) {
      const hoopMat = new THREE.MeshStandardMaterial({ color: '#FFD700', roughness: 0.22, metalness: 0.92 });
      const hoopGeo = new THREE.TorusGeometry(0.019, 0.0032, 6, 14);
      for (const sx of [-1, 1]) {
        const hoop = new THREE.Mesh(hoopGeo, hoopMat);
        hoop.position.set(sx * 0.095, 0.058, 0.006);
        hoop.rotation.y = Math.PI / 2;
        this._headDecorGroup.add(hoop);
      }
    }

    if (!isFemale && this._appearance.beard === 'goatee') {
      const goatee = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.036, 0.03), hairMat);
      goatee.position.set(0, 0.025, 0.088);
      this._headDecorGroup.add(goatee);
    } else if (!isFemale && this._appearance.beard === 'full-beard') {
      const beard = new THREE.Mesh(
        new THREE.SphereGeometry(0.088, 10, 8, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48),
        hairMat
      );
      beard.position.set(0, 0.055, 0.025);
      beard.scale.set(1.0, 0.95, 1.05);
      this._headDecorGroup.add(beard);
    }

    const acc = this._appearance.accessory;
    if (acc === 'durag') {
      const duragMat = new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.45, metalness: 0.15 });
      const wrap = new THREE.Mesh(new THREE.SphereGeometry(0.114, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), duragMat);
      wrap.position.set(0, 0.122, -0.005);
      this._headDecorGroup.add(wrap);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.015), duragMat);
      tail.position.set(0, 0.05, -0.115);
      tail.rotation.x = 0.22;
      this._headDecorGroup.add(tail);
    } else if (this._appearance.clothes === 'agbada') {
      const filaMat = new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.65, metalness: 0.2 });
      const fila = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.106, 0.09, 14), filaMat);
      fila.position.set(0.01, 0.185, -0.008);
      fila.rotation.z = -0.22;
      this._headDecorGroup.add(fila);
    } else if (acc === 'gold-chain' && this._neckDecorGroup) {
      const goldMat = new THREE.MeshStandardMaterial({ color: '#FFD700', roughness: 0.22, metalness: 0.92 });
      const chain = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.008, 8, 20), goldMat);
      chain.rotation.x = Math.PI / 2 + 0.3;
      chain.position.set(0, 0.02, 0.015);
      this._neckDecorGroup.add(chain);
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Animation Crossfader                                                     */
  /* ------------------------------------------------------------------------ */

  _playAnim(name, fadeDuration = 0.18) {
    if (!this._mixer || this._activeAnim === name) return;
    const next = this._actions[name];
    if (!next) return;

    const prev = this._activeAnim ? this._actions[this._activeAnim] : null;
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (prev && prev !== next) {
      next.crossFadeFrom(prev, fadeDuration, true);
    }
    this._activeAnim = name;
  }

  /* ------------------------------------------------------------------------ */
  /* Per-Frame Update (Input -> Physics -> Skeletal Anim -> GTA Camera)       */
  /* ------------------------------------------------------------------------ */

  update(dt) {
    const safeDt = Math.min(dt, 0.05);
    // Safety guarantee: whenever walking on foot, player body ALWAYS collides solidly!
    if (this.body) this.body.collisionResponse = true;

    // 1. Camera look & zoom from InputManager + MobileControls
    if (this.input) {
      const look = this.input.consumeLookDelta();
      this.cameraYaw   += look.yaw;
      this.cameraPitch  = Math.max(-0.32, Math.min(0.85, this.cameraPitch - look.pitch));

      const keyTurn = this.input.getLookAxis();
      if (keyTurn !== 0) {
        this.cameraYaw -= keyTurn * 2.1 * safeDt;
      }

      const wheel = this.input.consumeWheel();
      if (wheel !== 0) {
        this.cameraDist = Math.max(2.6, Math.min(9.5, this.cameraDist + wheel * 0.004));
      }

      if (this.input.wasPressed('KeyV')) {
        this.cameraModeIdx = (this.cameraModeIdx + 1) % CAMERA_MODES.length;
        const m = CAMERA_MODES[this.cameraModeIdx];
        this.cameraDist     = m.dist;
        this.cameraHeight   = m.height;
        this.cameraShoulder = m.shoulder;
      }
    }

    let inputX = 0;
    let inputZ = 0;
    let wantsSprint = false;
    let wantsJump = false;

    if (this.input) {
      const mv = this.input.getMoveVector();
      inputX = mv.x;
      inputZ = mv.z;
      wantsSprint = this.input.sprinting;
      wantsJump = this.input.wantsJump;
    }

    if (this.mobileControls?.isActive()) {
      const mob = this.mobileControls.getMobileInput();
      if (Math.abs(mob.moveX) > 0.05 || Math.abs(mob.moveY) > 0.05) {
        inputX = mob.moveX;
        inputZ = mob.moveY;
      }
      // Intuitive 4-way mobile swipe look (raw pixel deltas from full-screen lookZone):
      //   swipe LEFT  (dx < 0) -> cameraYaw increases -> camera pans LEFT
      //   swipe RIGHT (dx > 0) -> cameraYaw decreases -> camera pans RIGHT
      //   swipe UP    (dy < 0) -> cameraPitch decreases -> camera tilts UP
      //   swipe DOWN  (dy > 0) -> cameraPitch increases -> camera tilts DOWN
      if (mob.lookDeltaX || mob.lookDeltaY) {
        this.cameraYaw  -= mob.lookDeltaX * 0.0055;
        this.cameraPitch = Math.max(-0.38, Math.min(0.92, this.cameraPitch + mob.lookDeltaY * 0.0042));
      }
      if (mob.sprint) wantsSprint = true;
      if (mob.jump)   wantsJump = true;
    }

    // 2. Horizontal movement relative to GTA camera basis
    const inputMag = Math.min(1, Math.hypot(inputX, inputZ));
    this.isMoving = inputMag > 0.08;
    this.isSprinting = this.isMoving && wantsSprint;
    const speed = this.isSprinting ? this.sprintSpeed : this.walkSpeed;

    const forward = new THREE.Vector3(-Math.sin(this.cameraYaw), 0, -Math.cos(this.cameraYaw));
    const right   = new THREE.Vector3(Math.cos(this.cameraYaw), 0, -Math.sin(this.cameraYaw));

    if (this.isMoving) {
      const moveDir = new THREE.Vector3()
        .addScaledVector(right, inputX)
        .addScaledVector(forward, -inputZ);
      if (moveDir.lengthSq() > 0.0001) moveDir.normalize();

      this.body.velocity.x = moveDir.x * speed * inputMag;
      this.body.velocity.z = moveDir.z * speed * inputMag;

      const targetAngle = Math.atan2(moveDir.x, moveDir.z);
      let diff = targetAngle - this._rigContainer.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this._rigContainer.rotation.y += diff * Math.min(1, safeDt * 12);
    } else {
      const damp = Math.max(0, 1 - safeDt * 14);
      this.body.velocity.x *= damp;
      this.body.velocity.z *= damp;
    }

    if (wantsJump && this.isGrounded) {
      this.body.velocity.y = this.jumpForce;
      this.isGrounded = false;
      this._playAnim('Jump_Start', 0.08);
    }

    // 3. Step CANNON-ES physics world (5 substeps prevents thin-wall tunneling at low mobile FPS)
    this.world.step(1 / 60, safeDt, 5);

    if (this.body.position.y < 0.88) {
      this.body.position.y = 0.90;
      if (this.body.velocity.y < 0) this.body.velocity.y = 0;
      this.isGrounded = true;
    }

    // Sync mesh & public position vector (feet sit at body.y - 0.90)
    // Smoothly step visual height +0.09m when on a raised urban sidewalk/block
    // (12x12 Lagos grid: step=68m, block=54m, road=14m, half=408m; Rural NW has flat dirt verges)
    const footY = this.body.position.y - 0.90;
    const isRuralNW = this.body.position.x < 0 && this.body.position.z < 0;
    const modX = ((((this.body.position.x + 408) % 68) + 68) % 68);
    const modZ = ((((this.body.position.z + 408) % 68) + 68) % 68);
    const onSidewalkBlock =
      !isRuralNW &&
      Math.abs(this.body.position.x) < 404 &&
      Math.abs(this.body.position.z) < 404 &&
      modX > 7 && modX < 61 && modZ > 7 && modZ < 61;
    const targetLift = onSidewalkBlock ? 0.09 : 0.0;
    this._curbLift = (this._curbLift ?? 0) + (targetLift - (this._curbLift ?? 0)) * Math.min(1, safeDt * 18);

    this.position.set(this.body.position.x, footY + this._curbLift, this.body.position.z);
    this.mesh.position.copy(this.position);

    // 4. Drive skeletal AnimationMixer
    if (this._rigLoaded && this._mixer) {
      const horizSpeed = Math.hypot(this.body.velocity.x, this.body.velocity.z);
      if (!this.isGrounded && Math.abs(this.body.velocity.y) > 1.2) {
        this._playAnim('Jump_Loop', 0.14);
      } else if (horizSpeed > 6.8) {
        this._playAnim('Sprint_Loop', 0.15);
      } else if (horizSpeed > 3.2) {
        this._playAnim('Jog_Fwd_Loop', 0.16);
      } else if (horizSpeed > 0.35) {
        this._playAnim('Walk_Loop', 0.16);
      } else {
        this._playAnim('Idle_Loop', 0.22);
      }
      this._mixer.update(safeDt);
    }

    // 4b. Snappy 3D Combat Punch / Lunge Animation when Fight button is tapped!
    if (this._fightTimer > 0) {
      this._fightTimer = Math.max(0, this._fightTimer - safeDt);
      const p = 1 - this._fightTimer / 0.34;
      const swing = Math.sin(p * Math.PI);
      const side = (this._fightCombo % 2 === 0) ? 1 : -1;
      if (this._rigContainer) {
        this._rigContainer.rotation.x = swing * 0.24;
        this._rigContainer.rotation.z = side * swing * 0.28;
        this._rigContainer.position.z = swing * 0.22;
      }
      if (this._fightTimer === 0 && this._rigContainer) {
        this._rigContainer.rotation.x = 0;
        this._rigContainer.rotation.z = 0;
        this._rigContainer.position.z = 0;
      }
    }

    // 5. Smooth GTA V Over-the-Shoulder Third-Person Camera
    const pPos = this.position;
    const shoulderRight = new THREE.Vector3(
      Math.cos(this.cameraYaw) * this.cameraShoulder,
      0,
      -Math.sin(this.cameraYaw) * this.cameraShoulder
    );

    const desiredLookAt = new THREE.Vector3(
      pPos.x + shoulderRight.x,
      pPos.y + 1.48,
      pPos.z + shoulderRight.z
    );

    const horizDist = Math.cos(this.cameraPitch) * this.cameraDist;
    const vertDist  = Math.sin(this.cameraPitch) * this.cameraDist;
    const desiredCamPos = new THREE.Vector3(
      desiredLookAt.x + Math.sin(this.cameraYaw) * horizDist,
      Math.max(0.65, pPos.y + this.cameraHeight + vertDist),
      desiredLookAt.z + Math.cos(this.cameraYaw) * horizDist
    );

    if (!this._camInit) {
      this._smoothCamPos.copy(desiredCamPos);
      this._smoothLookAt.copy(desiredLookAt);
      this._camInit = true;
    } else {
      const lerpAmt = 1 - Math.exp(-safeDt * 12);
      this._smoothCamPos.lerp(desiredCamPos, lerpAmt);
      this._smoothLookAt.lerp(desiredLookAt, lerpAmt);
    }

    this.camera.position.copy(this._smoothCamPos);
    this.camera.lookAt(this._smoothLookAt);
  }

  triggerFight() {
    if ((this._fightTimer ?? 0) > 0.08) return false;
    this._fightCombo = ((this._fightCombo ?? 0) + 1) % 3;
    this._fightTimer = 0.34;
    // Play real skeletal Punch_Jab / Punch_Cross clip when loaded!
    const punchClip = this._fightCombo % 2 === 0 ? 'Punch_Jab' : 'Punch_Cross';
    if (this._actions?.[punchClip]) {
      this._playAnim(punchClip, 0.06);
    }
    // Slight forward combat step in player facing direction
    if (this.body && this._rigContainer) {
      const yaw = this._rigContainer.rotation.y;
      this.body.velocity.x += Math.sin(yaw) * 2.8;
      this.body.velocity.z += Math.cos(yaw) * 2.8;
    }
    return true;
  }

  getPosition() {
    return this.position.clone();
  }

  setPosition(x, y, z) {
    this.body.position.set(x, y + 0.90, z);
    this.body.velocity.set(0, 0, 0);
    this.position.set(x, y, z);
    this.mesh.position.copy(this.position);
    this._camInit = false;
  }

  respawn(x = -25, z = 25) {
    this.setPosition(x, 0.3, z);
  }

  dispose() {
    this.world.removeBody(this.body);
    this.scene.remove(this.mesh);
  }
}

export default CharacterController;
