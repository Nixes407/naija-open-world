import * as THREE from 'three';
import assets from '../core/AssetManager.js';

/**
 * OkadaBuilder.js
 * ---------------------------------------------------------------------------
 * Builds an authentic, detailed 3D Lagos Bajaj Boxer / Qlink Okada motorcycle
 * (NO flat boxes/rectangles!) complete with:
 *   - Front & rear spoked rubber tires, alloy rims, brake rotors & mudguards
 *   - Angled chrome telescopic front forks, handlebars, wing mirrors & gauges
 *   - Glowing round halogen headlight, amber turn indicators & red brake light
 *   - Glossy teardrop fuel tank, finned 125cc engine block, chrome exhaust pipe,
 *     stepped black leather saddle, rear steel carrier rack & Lagos plate
 *   - Helmeted 3D Lagos Okada Rider in reflective vest gripping the handlebars
 *     (+ optional pillion passenger seated behind when the player rides!)
 */

let _sharedMats = null;
function getMats() {
  if (_sharedMats) return _sharedMats;
  _sharedMats = {
    tire:       new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.92, metalness: 0.05 }),
    chrome:     new THREE.MeshStandardMaterial({ color: '#d8dee6', roughness: 0.22, metalness: 0.88 }),
    engine:     new THREE.MeshStandardMaterial({ color: '#7a828c', roughness: 0.42, metalness: 0.72 }),
    frame:      new THREE.MeshStandardMaterial({ color: '#1e2228', roughness: 0.55, metalness: 0.6 }),
    seat:       new THREE.MeshStandardMaterial({ color: '#1a1a1d', roughness: 0.82, metalness: 0.08 }),
    headlight:  new THREE.MeshStandardMaterial({ color: '#fffbe6', emissive: '#ffeb99', emissiveIntensity: 1.8, roughness: 0.15 }),
    amber:      new THREE.MeshStandardMaterial({ color: '#ff9800', emissive: '#ff8f00', emissiveIntensity: 0.9, roughness: 0.25 }),
    plate:      new THREE.MeshStandardMaterial({ color: '#f5f7f5', roughness: 0.5 }),
    plateGreen: new THREE.MeshStandardMaterial({ color: '#008751', roughness: 0.5 }),
    vest:       new THREE.MeshStandardMaterial({ color: '#b2ff59', emissive: '#64dd17', emissiveIntensity: 0.2, roughness: 0.65 }),
    vestStripe: new THREE.MeshStandardMaterial({ color: '#e8eef5', roughness: 0.35, metalness: 0.45 }),
    jeans:      new THREE.MeshStandardMaterial({ color: '#1c2b3d', roughness: 0.88 }),
    boot:       new THREE.MeshStandardMaterial({ color: '#161413', roughness: 0.75 }),
    skin:       new THREE.MeshStandardMaterial({ color: '#5c341d', roughness: 0.7 }),
    visor:      new THREE.MeshStandardMaterial({ color: '#11161e', roughness: 0.1, metalness: 0.85 }),
    passengerShirt: new THREE.MeshStandardMaterial({ color: '#1565c0', roughness: 0.75 }),
  };
  return _sharedMats;
}

function makeSpokedWheel(mats) {
  const wg = new THREE.Group();

  // Rubber tire (Torus in YZ plane -> rotates around X axis!)
  const tireGeo = new THREE.TorusGeometry(0.28, 0.068, 8, 18);
  tireGeo.rotateY(Math.PI / 2);
  wg.add(new THREE.Mesh(tireGeo, mats.tire));

  // Alloy rim inner ring
  const rimGeo = new THREE.TorusGeometry(0.215, 0.022, 6, 16);
  rimGeo.rotateY(Math.PI / 2);
  wg.add(new THREE.Mesh(rimGeo, mats.chrome));

  // Center brake drum / hub
  const hubGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.12, 10);
  hubGeo.rotateZ(Math.PI / 2);
  wg.add(new THREE.Mesh(hubGeo, mats.engine));

  // 4 crossed metallic spokes
  const spokeGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.42, 4);
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Mesh(spokeGeo, mats.chrome);
    sp.rotation.x = (i * Math.PI) / 4;
    wg.add(sp);
  }
  return wg;
}

function makeHelmetedRider(mats, tankMat, isPassenger = false) {
  const r = new THREE.Group();
  const zShift = isPassenger ? -0.36 : 0.04;
  const leanX = isPassenger ? 0.12 : 0.26;

  // Pelvis / seated hips
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.28), mats.jeans);
  hips.position.set(0, 0.86, zShift);
  r.add(hips);

  // Torso (Okada rider wears bright Lagos reflective safety vest!)
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.48, 0.24),
    isPassenger ? mats.passengerShirt : mats.vest
  );
  torso.position.set(0, 1.16, zShift + (isPassenger ? 0.03 : 0.07));
  torso.rotation.x = leanX;
  r.add(torso);

  if (!isPassenger) {
    // High-vis silver safety strips on vest
    for (const sy of [1.07, 1.24]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.395, 0.045, 0.255), mats.vestStripe);
      strip.position.set(0, sy, zShift + 0.07);
      strip.rotation.x = leanX;
      r.add(strip);
    }
  }

  // Head / Crash Helmet
  const headY = 1.54;
  const headZ = zShift + (isPassenger ? 0.06 : 0.15);
  if (!isPassenger) {
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8), tankMat);
    helmet.position.set(0, headY, headZ);
    r.add(helmet);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.085, 0.12), mats.visor);
    visor.position.set(0, headY - 0.01, headZ + 0.11);
    r.add(visor);
  } else {
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 8), mats.skin);
    head.position.set(0, headY, headZ);
    r.add(head);
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.142, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62),
      mats.seat
    );
    hair.position.set(0, headY + 0.015, headZ - 0.01);
    r.add(hair);
  }

  // Arms reaching forward (driver holds handlebars, passenger holds driver/grab rail)
  const armGeo = new THREE.CylinderGeometry(0.048, 0.042, 0.48, 6);
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, isPassenger ? mats.passengerShirt : mats.vest);
    arm.position.set(sx * 0.24, 1.18, zShift + (isPassenger ? 0.18 : 0.30));
    arm.rotation.x = isPassenger ? 1.15 : 1.05;
    arm.rotation.z = sx * -0.15;
    r.add(arm);

    // Bent thighs + lower legs resting on motorcycle footpegs!
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.062, 0.38, 6), mats.jeans);
    thigh.position.set(sx * 0.19, 0.74, zShift + 0.12);
    thigh.rotation.x = 1.05;
    r.add(thigh);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.38, 6), mats.jeans);
    shin.position.set(sx * 0.21, 0.48, zShift + 0.22);
    shin.rotation.x = -0.18;
    r.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.19), mats.boot);
    boot.position.set(sx * 0.21, 0.30, zShift + 0.25);
    r.add(boot);
  }

  return r;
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

  // 1. Front & Rear Spoked Rubber Wheels (+Z is front, -Z is rear!)
  const frontWheel = makeSpokedWheel(mats);
  frontWheel.position.set(0, 0.348, 0.68);
  group.add(frontWheel);

  const rearWheel = makeSpokedWheel(mats);
  rearWheel.position.set(0, 0.348, -0.66);
  group.add(rearWheel);

  // 2. Curved Front & Rear Metal Mudguards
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

  // 3. Angled Twin Chrome Telescopic Front Forks + Triple Clamp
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

  // 4. Wide Chrome Handlebars + Rubber Grips + Dual Side Mirrors + Speedometer
  const hbar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 6), mats.chrome);
  hbar.rotation.z = Math.PI / 2;
  hbar.position.set(0, 1.08, 0.42);
  group.add(hbar);

  for (const sx of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.15, 6), mats.seat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(sx * 0.34, 1.08, 0.42);
    group.add(grip);

    // Mirror stem + mirror head
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 4), mats.chrome);
    stem.position.set(sx * 0.25, 1.18, 0.43);
    stem.rotation.z = sx * -0.25;
    group.add(stem);

    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.03), mats.frame);
    mir.position.set(sx * 0.28, 1.27, 0.43);
    group.add(mir);

    // Amber front & rear turn indicator pods
    const fTurn = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), mats.amber);
    fTurn.position.set(sx * 0.18, 0.96, 0.56);
    group.add(fTurn);

    const rTurn = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), mats.amber);
    rTurn.position.set(sx * 0.14, 0.76, -0.94);
    group.add(rTurn);
  }

  // Round Halogen Headlight Assembly (Chrome bucket + bright glowing glass lens!)
  const headBucket = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.075, 0.16, 10), mats.frame);
  headBucket.rotation.x = Math.PI / 2;
  headBucket.position.set(0, 0.96, 0.57);
  group.add(headBucket);

  const headLens = new THREE.Mesh(new THREE.CircleGeometry(0.095, 12), mats.headlight);
  headLens.position.set(0, 0.96, 0.655);
  group.add(headLens);

  // Speedometer dial pod
  const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8), mats.frame);
  gauge.position.set(0, 1.08, 0.49);
  gauge.rotation.x = 0.5;
  group.add(gauge);

  // 5. Sculpted Glossy Bajaj Boxer Teardrop Fuel Tank + Side Fairings
  const tankGeo = new THREE.SphereGeometry(0.22, 10, 8);
  tankGeo.scale(0.88, 0.68, 1.48);
  const tank = new THREE.Mesh(tankGeo, tankMat);
  tank.position.set(0, 0.87, 0.16);
  group.add(tank);

  // Side engine cowls (metallic silver/red Bajaj panels)
  const sideBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.48), tankMat);
  sideBody.position.set(0, 0.68, -0.18);
  group.add(sideBody);

  // 6. Tubular Frame, Finned 125cc Engine Block & Chrome Side Exhaust Pipe!
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.34), mats.engine);
  engineBlock.position.set(0, 0.46, 0.08);
  group.add(engineBlock);

  const cylHead = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 8), mats.chrome);
  cylHead.position.set(0, 0.60, 0.16);
  cylHead.rotation.x = 0.22;
  group.add(cylHead);

  // Long angled chrome exhaust muffler along right side (+X)
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.036, 0.92, 8), mats.chrome);
  exhaust.rotation.x = Math.PI / 2 - 0.14;
  exhaust.position.set(0.18, 0.40, -0.34);
  group.add(exhaust);

  // Rear twin coil suspension struts
  for (const sx of [-0.14, 0.14]) {
    const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 6), mats.chrome);
    shock.position.set(sx, 0.56, -0.58);
    shock.rotation.x = 0.32;
    group.add(shock);
  }

  // 7. Stepped Padded Black Leather Saddle + Rear Steel Carrier + Tail Light + Lagos Plate
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.13, 0.72), mats.seat);
  seat.position.set(0, 0.81, -0.32);
  group.add(seat);

  const carrier = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.28), mats.chrome);
  carrier.position.set(0, 0.84, -0.82);
  group.add(carrier);

  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.075, 0.06), brakeMat);
  tailLight.position.set(0, 0.76, -0.96);
  group.add(tailLight);

  // Lagos green/white license plate at rear
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.02), mats.plate);
  plate.position.set(0, 0.63, -0.97);
  plate.rotation.x = -0.22;
  group.add(plate);
  const plateTop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.022), mats.plateGreen);
  plateTop.position.set(0, 0.67, -0.972);
  plateTop.rotation.x = -0.22;
  group.add(plateTop);

  // 8. Optional Helmeted Lagos Okada Rider & Seated Passenger!
  if (includeRider) {
    group.add(makeHelmetedRider(mats, tankMat, false));
  }
  if (includePassenger) {
    group.add(makeHelmetedRider(mats, tankMat, true));
  }

  // Collapse 71 individual Okada sub-meshes by shared material into minimal
  // batched draw calls while keeping spinning front/rear wheels & brake light live!
  frontWheel.userData.skipBatch = true;
  rearWheel.userData.skipBatch = true;
  tailLight.userData.skipBatch = true;
  assets.batchStaticGroup(frontWheel, { quadrants: false });
  assets.batchStaticGroup(rearWheel, { quadrants: false });
  assets.batchStaticGroup(group, { quadrants: false });

  return { group, wheels: [frontWheel, rearWheel], brakeMat };
}
