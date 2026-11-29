import * as THREE from 'three';
import assets from '../core/AssetManager.js';

/**
 * OkadaBuilder.js
 * ---------------------------------------------------------------------------
 * Builds an authentic, detailed 3D Lagos Bajaj Boxer / Qlink Okada motorcycle:
 *   - Front & rear spoked rubber tires, alloy rims, brake rotors & mudguards
 *     (batched strictly around local (0,0,0) axle BEFORE placement so tires
 *      NEVER detach, disappear, or roll over!)
 *   - Angled chrome telescopic front forks, handlebars, wing mirrors & gauges
 *   - Glowing round halogen headlight, amber turn indicators & red brake light
 *   - Glossy teardrop fuel tank, finned 125cc engine block, chrome exhaust pipe,
 *     stepped black leather saddle, rear steel carrier rack & Lagos plate
 *   - REAL rigged 3D Human NPC Rider (from AssetManager.loadCharacter +
 *     styleHumanRig with high-vis vest, jeans, sneakers & crash helmet —
 *     ZERO block-shape primitive riders!)
 */

let _sharedMats = null;
function getMats() {
  if (_sharedMats) return _sharedMats;
  _sharedMats = {
    tire:       new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.90, metalness: 0.05 }),
    chrome:     new THREE.MeshStandardMaterial({ color: '#d8dee6', roughness: 0.22, metalness: 0.88 }),
    engine:     new THREE.MeshStandardMaterial({ color: '#7a828c', roughness: 0.42, metalness: 0.72 }),
    frame:      new THREE.MeshStandardMaterial({ color: '#1e2228', roughness: 0.55, metalness: 0.60 }),
    seat:       new THREE.MeshStandardMaterial({ color: '#1a1a1d', roughness: 0.82, metalness: 0.08 }),
    headlight:  new THREE.MeshStandardMaterial({ color: '#fffbe6', emissive: '#ffeb99', emissiveIntensity: 1.8, roughness: 0.15 }),
    amber:      new THREE.MeshStandardMaterial({ color: '#ff9800', emissive: '#ff8f00', emissiveIntensity: 0.9, roughness: 0.25 }),
    plate:      new THREE.MeshStandardMaterial({ color: '#f5f7f5', roughness: 0.5 }),
    plateGreen: new THREE.MeshStandardMaterial({ color: '#008751', roughness: 0.5 }),
    visor:      new THREE.MeshStandardMaterial({ color: '#11161e', roughness: 0.10, metalness: 0.85 }),
  };
  return _sharedMats;
}

/**
 * Builds one spoked motorcycle wheel strictly centered at local (0, 0, 0)
 * and batches it BEFORE parenting/positioning so `wheel.rotation.x += spin`
 * rotates smoothly around the true axle with ZERO offset wobble or rollover!
 */
function makeSpokedWheel(mats) {
  const wg = new THREE.Group();
  wg.name = 'okada_wheel';

  // Thick rubber motorcycle tire (Torus in YZ plane -> rotates cleanly around X!)
  const tireGeo = new THREE.TorusGeometry(0.28, 0.074, 8, 18);
  tireGeo.rotateY(Math.PI / 2);
  wg.add(new THREE.Mesh(tireGeo, mats.tire));

  // Alloy rim inner ring
  const rimGeo = new THREE.TorusGeometry(0.212, 0.024, 6, 16);
  rimGeo.rotateY(Math.PI / 2);
  wg.add(new THREE.Mesh(rimGeo, mats.chrome));

  // Center brake drum / hub
  const hubGeo = new THREE.CylinderGeometry(0.078, 0.078, 0.13, 10);
  hubGeo.rotateZ(Math.PI / 2);
  wg.add(new THREE.Mesh(hubGeo, mats.engine));

  // 4 crossed metallic spokes
  const spokeGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.42, 4);
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Mesh(spokeGeo, mats.chrome);
    sp.rotation.x = (i * Math.PI) / 4;
    wg.add(sp);
  }

  // Batch strictly at origin (0, 0, 0) BEFORE setting position!
  assets.batchStaticGroup(wg, { quadrants: false });
  wg.userData.skipBatch = true;
  return wg;
}

const RIDER_SKINS = ['#4e2b18', '#6b3e26', '#8d5524', '#3b2113'];
let _riderSeq = 0;

/**
 * Attaches a REAL rigged 3D Human NPC Rider (NO block primitives!) seated cleanly
 * on the Okada saddle, gripping the handlebars with a glossy crash helmet.
 */
function attachRealHumanRider(parentGroup, { color = '#c62828', isPassenger = false } = {}) {
  const holder = new THREE.Group();
  holder.name = isPassenger ? 'okada_human_passenger' : 'okada_human_rider';
  holder.userData.skipBatch = true;
  parentGroup.add(holder);

  const idx = _riderSeq++;
  const skinColor = RIDER_SKINS[idx % RIDER_SKINS.length];
  const shirtColor = isPassenger ? '#1d4ed8' : '#84cc16'; // Bright Lagos reflective vest for rider!
  const pantsColor = isPassenger ? '#1f2937' : '#172554';

  assets.loadRiggedHuman('male').then(({ scene: model, animations: clips }) => {
    if (!model) return;
    assets.styleHumanRig(model, {
      gender: 'male',
      skinColor,
      shirtColor,
      shirtStyle: 'streetwear',
      pantsColor,
      hairStyle: 'fade',
    });

    // Prime upright Idle_Loop first so the human rider sits cleanly upright facing +Z!
    if (clips?.length) {
      const mixer = new THREE.AnimationMixer(model);
      const idleClip =
        clips.find((c) => /^idle_loop$|^idle$/i.test(c.name)) ||
        clips[0];
      if (idleClip) {
        const clean = idleClip.clone();
        clean.tracks = clean.tracks.filter((tr) => tr.name !== 'root.position');
        mixer.clipAction(clean).play();
        mixer.update(0.08);
      }
    }

    // Apply mathematically exact world-axis bone rotations so ANY bone roll in character.glb
    // poses into an authentic upright seated motorcycle stance holding the handlebars!
    const mats = getMats();
    const helmetMat = new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.45 });
    const worldX = new THREE.Vector3(1, 0, 0);
    const worldZ = new THREE.Vector3(0, 0, 1);
    const rotateBoneWorld = (bone, axis, angle) => {
      if (!bone?.parent) return;
      bone.parent.updateMatrixWorld(true);
      const pq = new THREE.Quaternion();
      bone.parent.getWorldQuaternion(pq);
      const localAxis = axis.clone().applyQuaternion(pq.invert()).normalize();
      bone.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(localAxis, angle));
      bone.updateMatrixWorld(true);
    };

    const bones = {};
    model.traverse((obj) => {
      if (obj.isBone) bones[(obj.name || '').toLowerCase()] = obj;
    });

    model.updateMatrixWorld(true);
    // 1. Slight upright athletic forward lean on torso (keeps head & shoulders proudly upright!)
    if (bones.spine_01) rotateBoneWorld(bones.spine_01, worldX, isPassenger ? 0.08 : 0.16);
    // 2. Straddle saddle cleanly with thighs forward & spread slightly apart, knees bent to footpegs
    if (bones.thigh_l) {
      rotateBoneWorld(bones.thigh_l, worldX, -1.05);
      rotateBoneWorld(bones.thigh_l, worldZ, -0.26);
    }
    if (bones.thigh_r) {
      rotateBoneWorld(bones.thigh_r, worldX, -1.05);
      rotateBoneWorld(bones.thigh_r, worldZ, 0.26);
    }
    if (bones.calf_l) rotateBoneWorld(bones.calf_l, worldX, 1.15);
    if (bones.calf_r) rotateBoneWorld(bones.calf_r, worldX, 1.15);
    // 3. Arms reach forward cleanly to grip the chrome handlebars (or rider waist if passenger)
    if (bones.upperarm_l) {
      rotateBoneWorld(bones.upperarm_l, worldX, isPassenger ? -0.58 : -0.95);
      rotateBoneWorld(bones.upperarm_l, worldZ, -0.14);
    }
    if (bones.upperarm_r) {
      rotateBoneWorld(bones.upperarm_r, worldX, isPassenger ? -0.58 : -0.95);
      rotateBoneWorld(bones.upperarm_r, worldZ, 0.14);
    }
    if (bones.lowerarm_l) rotateBoneWorld(bones.lowerarm_l, worldX, -0.25);
    if (bones.lowerarm_r) rotateBoneWorld(bones.lowerarm_r, worldX, -0.25);

    // 4. Glossy Lagos motorcycle crash helmet + tinted visor mounted cleanly on the Head bone!
    if (bones.head && !isPassenger) {
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.148, 12, 10), helmetMat);
      helmet.position.set(0, 0.105, -0.005);
      bones.head.add(helmet);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.075, 0.115), mats.visor);
      visor.position.set(0, 0.095, 0.095);
      bones.head.add(visor);
    }

    model.scale.setScalar(0.92);
    // Hips seated squarely on top of the y=0.81 leather saddle, boots resting right near footpegs!
    model.position.set(0, 0.28, isPassenger ? -0.46 : -0.16);
    holder.add(model);
  }).catch(() => {});

  return holder;
}

/**
 * Build a complete 3D Lagos Okada Motorcycle oriented facing +Z!
 * @returns {{ group: THREE.Group, wheels: THREE.Object3D[], brakeMat: THREE.MeshStandardMaterial }}
 */
export function buildLagosOkada({
  color = '#c62828',
  includeRider = true,
  includePassenger = false,
} = {}) {
  const mats = getMats();
  const group = new THREE.Group();
  group.name = 'lagos_okada_motorcycle';

  const tankMat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.24,
    metalness: 0.45,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: '#8b0000',
    emissive: '#ff1744',
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });

  // 1. Curved Front & Rear Metal Mudguards
  const frontFender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.36, 0.14, 10, 1, true, -0.7, 1.5),
    tankMat
  );
  frontFender.rotation.z = Math.PI / 2;
  frontFender.position.set(0, 0.37, 0.68);
  group.add(frontFender);

  const rearFender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.37, 0.37, 0.16, 10, 1, true, 0.6, 1.6),
    tankMat
  );
  rearFender.rotation.z = Math.PI / 2;
  rearFender.position.set(0, 0.39, -0.66);
  group.add(rearFender);

  // 2. Angled Twin Chrome Telescopic Front Forks + Triple Clamp
  const forkGeo = new THREE.CylinderGeometry(0.024, 0.022, 0.80, 6);
  for (const sx of [-0.11, 0.11]) {
    const fork = new THREE.Mesh(forkGeo, mats.chrome);
    fork.position.set(sx, 0.68, 0.56);
    fork.rotation.x = -0.34;
    group.add(fork);
  }
  const tripleClamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.12), mats.frame);
  tripleClamp.position.set(0, 1.02, 0.45);
  group.add(tripleClamp);

  // 3. Wide Chrome Handlebars + Rubber Grips + Dual Side Mirrors + Speedometer
  const hbar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 6), mats.chrome);
  hbar.rotation.z = Math.PI / 2;
  hbar.position.set(0, 1.08, 0.42);
  group.add(hbar);

  for (const sx of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.15, 6), mats.seat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(sx * 0.34, 1.08, 0.42);
    group.add(grip);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 4), mats.chrome);
    stem.position.set(sx * 0.25, 1.18, 0.43);
    stem.rotation.z = sx * -0.25;
    group.add(stem);

    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.03), mats.frame);
    mir.position.set(sx * 0.28, 1.27, 0.43);
    group.add(mir);

    const fTurn = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), mats.amber);
    fTurn.position.set(sx * 0.18, 0.96, 0.56);
    group.add(fTurn);

    const rTurn = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), mats.amber);
    rTurn.position.set(sx * 0.14, 0.76, -0.94);
    group.add(rTurn);
  }

  // Round Halogen Headlight Assembly
  const headBucket = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.075, 0.16, 10), mats.frame);
  headBucket.rotation.x = Math.PI / 2;
  headBucket.position.set(0, 0.96, 0.57);
  group.add(headBucket);

  const headLens = new THREE.Mesh(new THREE.CircleGeometry(0.095, 12), mats.headlight);
  headLens.position.set(0, 0.96, 0.655);
  group.add(headLens);

  const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8), mats.frame);
  gauge.position.set(0, 1.08, 0.49);
  gauge.rotation.x = 0.5;
  group.add(gauge);

  // 4. Sculpted Glossy Bajaj Boxer Teardrop Fuel Tank + Side Fairings
  const tankGeo = new THREE.SphereGeometry(0.22, 10, 8);
  tankGeo.scale(0.88, 0.68, 1.48);
  const tank = new THREE.Mesh(tankGeo, tankMat);
  tank.position.set(0, 0.87, 0.16);
  group.add(tank);

  const sideBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.48), tankMat);
  sideBody.position.set(0, 0.68, -0.18);
  group.add(sideBody);

  // 5. Tubular Frame, Finned 125cc Engine Block & Chrome Side Exhaust Pipe
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.34), mats.engine);
  engineBlock.position.set(0, 0.46, 0.08);
  group.add(engineBlock);

  const cylHead = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 8), mats.chrome);
  cylHead.position.set(0, 0.60, 0.16);
  cylHead.rotation.x = 0.22;
  group.add(cylHead);

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.036, 0.92, 8), mats.chrome);
  exhaust.rotation.x = Math.PI / 2 - 0.14;
  exhaust.position.set(0.18, 0.40, -0.34);
  group.add(exhaust);

  for (const sx of [-0.14, 0.14]) {
    const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 6), mats.chrome);
    shock.position.set(sx, 0.56, -0.58);
    shock.rotation.x = 0.32;
    group.add(shock);
  }

  // 6. Stepped Padded Black Leather Saddle + Rear Steel Carrier + Tail Light + Lagos Plate
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.13, 0.72), mats.seat);
  seat.position.set(0, 0.81, -0.32);
  group.add(seat);

  const carrier = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.28), mats.chrome);
  carrier.position.set(0, 0.84, -0.82);
  group.add(carrier);

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.02), mats.plate);
  plate.position.set(0, 0.63, -0.97);
  plate.rotation.x = -0.22;
  group.add(plate);
  const plateTop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.022), mats.plateGreen);
  plateTop.position.set(0, 0.67, -0.972);
  plateTop.rotation.x = -0.22;
  group.add(plateTop);

  // Batch static chassis FIRST (while wheels, brake light & human riders are NOT yet attached!)
  assets.batchStaticGroup(group, { quadrants: false });

  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.075, 0.06), brakeMat);
  tailLight.position.set(0, 0.76, -0.96);
  tailLight.userData.skipBatch = true;
  group.add(tailLight);

  // 7. Attach Front & Rear Spoked Rubber Wheels AFTER batching (each batched at local 0,0,0!)
  //    Guarantees BOTH tires always stay in the forks and spin cleanly around their true axle!
  const frontWheel = makeSpokedWheel(mats);
  frontWheel.position.set(0, 0.354, 0.68);
  group.add(frontWheel);

  const rearWheel = makeSpokedWheel(mats);
  rearWheel.position.set(0, 0.354, -0.66);
  group.add(rearWheel);

  // 8. Attach REAL Rigged 3D Human NPC Rider & Optional Passenger (NO block shapes!)
  if (includeRider) {
    attachRealHumanRider(group, { color, isPassenger: false });
  }
  if (includePassenger) {
    attachRealHumanRider(group, { color, isPassenger: true });
  }

  return { group, wheels: [frontWheel, rearWheel], brakeMat };
}
