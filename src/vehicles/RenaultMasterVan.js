import * as THREE from 'three';
import { createBeveledBlockGeometry } from '../engine/PyramidBuilder.js';

const MAX_VAN_BLOCKS = 80;
const MAX_CARGO_VISUALS = 48; // 4 wide x 6 deep x 2 layers of beveled limestone inside wooden cargo hold
const CAB_DOOR_OPEN_RAD = (72 * Math.PI) / 180;
const REAR_BARN_OPEN_RAD = (110 * Math.PI) / 180;
const SLIDE_OUT_METERS = 0.09;
const SLIDE_BACK_METERS = 1.18;

const IGNITION_STATES = ['OFF', 'ACC', 'ON', 'START'];

/** Procedural high-contrast Renault Master utility van analog speedometer (0..120 km/h) */
function createSpeedoTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#14171B';
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Ticks from 135° (0 km/h) to 405° (120 km/h), step 20 km/h (6 major ticks)
  for (let i = 0; i <= 6; i++) {
    const a = ((135 + i * (270 / 6)) * Math.PI) / 180;
    const x0 = 128 + Math.cos(a) * 86;
    const y0 = 128 + Math.sin(a) * 86;
    const x1 = 128 + Math.cos(a) * 108;
    const y1 = 128 + Math.sin(a) * 108;
    ctx.strokeStyle = i >= 5 ? '#EF4444' : '#F8FAFC';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    const tx = 128 + Math.cos(a) * 65;
    const ty = 128 + Math.sin(a) * 65 + 6;
    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 19px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(i * 20), tx, ty);
  }

  // Minor 10 km/h ticks
  for (let i = 0; i < 6; i++) {
    const a = ((135 + (i + 0.5) * (270 / 6)) * Math.PI) / 180;
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 95, 128 + Math.sin(a) * 95);
    ctx.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108);
    ctx.stroke();
  }

  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KM/H', 128, 206);
  ctx.fillStyle = '#F59E0B';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('MASTER dCi', 128, 158);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural high-contrast analog fuel gauge dial texture (E -> 1/2 -> F) */
function createFuelGaugeTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#14171B';
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Arc colored band (red reserve on left E, crisp white full on right F)
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#EF4444';
  ctx.beginPath();
  ctx.arc(128, 128, 95, (145 * Math.PI) / 180, (195 * Math.PI) / 180);
  ctx.stroke();

  ctx.strokeStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.arc(128, 128, 95, (195 * Math.PI) / 180, (395 * Math.PI) / 180);
  ctx.stroke();

  for (let i = 0; i <= 4; i++) {
    const a = ((145 + i * (250 / 4)) * Math.PI) / 180;
    ctx.strokeStyle = i === 0 ? '#EF4444' : '#F8FAFC';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 76, 128 + Math.sin(a) * 76);
    ctx.lineTo(128 + Math.cos(a) * 106, 128 + Math.sin(a) * 106);
    ctx.stroke();
  }

  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#EF4444';
  ctx.fillText('E', 62, 184);
  ctx.fillStyle = '#4ADE80';
  ctx.fillText('F', 194, 184);
  ctx.fillStyle = '#F59E0B';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('GAZOLE', 128, 198);
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText('1/2', 128, 66);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Crisp French utility license plate texture ("F | PM-144-EG") */
function createLicensePlateTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, 256, 64);

  // Blue EU/France left & right bands
  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(4, 4, 28, 56);
  ctx.fillRect(224, 4, 28, 56);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('F', 18, 46);
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('75', 238, 42);

  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 252, 60);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 32px monospace';
  ctx.fillText('PM-144-EG', 128, 44);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Authentic 100% Diegetic White Renault Master L2H2 High-Roof Panel Van
 * - Glossy white clearcoat bodywork (#F5F6F8) with stamped side body panels & black roof rails
 * - Matte-black plastic bumpers, wheel arch moldings, side rubbing strips, handles, dual-arm mirrors, rear tow hitch & reflectors
 * - 4 Independent Articulated Door Systems:
 *   1. Front Driver Cab Door (Left +X, hinged 0° -> 72°)
 *   2. Front Passenger Cab Door (Right -X, hinged 0° -> 72°)
 *   3. Right-Side Sliding Cargo Door (Right -X, pops out 0.09m & glides back 1.18m along exterior black rail!)
 *   4. Rear Double Hinged Barn Doors (Left & Right independently hinged 0° -> 110° with tinted glass windows!)
 * - Hinged Side Fuel Flap on driver's left flank for live 12-pump Station-Essence refueling
 * - Walkable Wooden Cargo Hold holding up to 80 carved sandstone blocks
 */
export class RenaultMasterVan {
  constructor(sceneManager, physics, audio) {
    this.sceneManager = sceneManager;
    this.scene = sceneManager.scene;
    this.physics = physics;
    this.audio = audio;

    // World transform (local +Z = front nose; +X = left/driver side; -X = right/passenger/sliding-door side)
    // Parked near construction plaza facing South (+Z) down the paved road toward Station-Essence & Village
    this.position = new THREE.Vector3(18, 0, 136);
    this.yaw = 0;
    this.speed = 0;         // m/s signed (+ forward, - reverse)
    this.steerAngle = 0;    // radians [-0.52, +0.52]
    this.wheelSpin = 0;

    // Four Independent Articulated Door Systems + Side Fuel Flap
    this.leftDoorOpen = false;
    this.rightDoorOpen = false;
    this.slidingDoorOpen = false;
    this.rearLeftDoorOpen = false;
    this.rearRightDoorOpen = false;
    this.fuelCapOpen = false;

    this.leftDoorAngle = 0;
    this.rightDoorAngle = 0;
    this.slidingProgress = 0;    // 0 (closed flush) -> 0.22 (popped outward) -> 1.0 (slid back 1.18m)
    this.rearLeftDoorAngle = 0;
    this.rearRightDoorAngle = 0;
    this.fuelCapAngle = 0;

    // Diegetic cockpit state
    this.driverSeated = false;
    this.ignitionIndex = 0;  // 0: OFF, 1: ACC, 2: ON, 3: START
    this.engineRunning = false;
    this.crankTimer = 0;
    this.handbrake = true;
    this.handbrakeAngle = 0.56;
    this.headlightsOn = false;
    this.locked = false;

    // Diesel Fuel & 80-Block Wooden Cargo Hold
    this.fuel = 62;          // Starts at 62% so player sees fuel drop & can refuel at Station-Essence
    this.maxFuel = 100;
    this.blocksCount = 0;
    this.maxCapacity = MAX_VAN_BLOCKS;

    // Driving inputs
    this.inputThrottle = 0;  // -1..+1
    this.inputSteer = 0;     // -1 (right) .. +1 (left)

    // Visual handles
    this.frontWheelPivots = [];
    this.wheelMeshes = [];
    this.cargoMeshes = [];
    this.headlightSpotL = null;
    this.headlightSpotR = null;

    this._tmpV = new THREE.Vector3();
    this._tmpV2 = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);

    this._buildVanMesh();
    this.syncTransform();
    this.syncCargoVisuals();
  }

  /** Convenience compatibility getter: true if ANY cargo door (sliding or rear barn) is open */
  get cargoAccessible() {
    return this.slidingDoorOpen || this.rearLeftDoorOpen || this.rearRightDoorOpen;
  }

  /** Backwards-compatible alias for tailgateOpen checks */
  get tailgateOpen() {
    return this.cargoAccessible;
  }

  _buildVanMesh() {
    const g = new THREE.Group();
    g.name = 'RenaultMasterL2H2UtilityVan';

    const wood = this.sceneManager.woodMaterial;
    const gold = this.sceneManager.goldMaterial;

    // Glossy Clearcoat White Bodywork (#F5F6F8)
    const whiteBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xf5f6f8,
      roughness: 0.24,
      metalness: 0.06,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12
    });
    // Subtle stamped panel crease tone so sheet-metal recesses catch desert sunlight
    const stampedMat = new THREE.MeshPhysicalMaterial({
      color: 0xe8ecf0,
      roughness: 0.28,
      metalness: 0.08,
      clearcoat: 0.78,
      clearcoatRoughness: 0.16
    });
    // Iconic matte-black utility van plastic trim (bumpers, arches, rubbing strips, handles, mirrors, rails)
    const blackTrimMat = new THREE.MeshStandardMaterial({
      color: 0x1e2024,
      roughness: 0.80,
      metalness: 0.10
    });
    const darkChassisMat = new THREE.MeshStandardMaterial({
      color: 0x18191c,
      roughness: 0.88,
      metalness: 0.28
    });
    const steelWheelMat = new THREE.MeshStandardMaterial({
      color: 0xcbd1d9,
      roughness: 0.34,
      metalness: 0.78
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe5e9ee,
      roughness: 0.18,
      metalness: 0.92
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x191a1d,
      roughness: 0.92,
      metalness: 0.04
    });
    const interiorMetalMat = new THREE.MeshStandardMaterial({
      color: 0xd9dde2,
      roughness: 0.56,
      metalness: 0.16
    });
    const dashMat = new THREE.MeshStandardMaterial({
      color: 0x22252a,
      roughness: 0.76,
      metalness: 0.10
    });
    const seatFabricMat = new THREE.MeshStandardMaterial({
      color: 0x30353d,
      roughness: 0.92,
      metalness: 0.02
    });
    const tintedGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x16222c,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide
    });
    const windshieldMat = new THREE.MeshPhysicalMaterial({
      color: 0x8cc2d8,
      roughness: 0.06,
      metalness: 0.06,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide
    });
    const plateMat = new THREE.MeshStandardMaterial({
      map: createLicensePlateTexture(),
      roughness: 0.35
    });

    // =========================================================================
    // 1. UNDERBODY CHASSIS, 4 SILVER STEEL WHEELS WITH LUG BOLTS & BLACK ARCHES
    // =========================================================================
    const underbody = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.20, 5.42), darkChassisMat);
    underbody.position.set(0, 0.42, 0.02);
    underbody.castShadow = true;
    g.add(underbody);

    const tireGeo = new THREE.CylinderGeometry(0.40, 0.40, 0.26, 18);
    tireGeo.rotateZ(Math.PI * 0.5);
    const rimGeo = new THREE.CylinderGeometry(0.255, 0.255, 0.276, 16);
    rimGeo.rotateZ(Math.PI * 0.5);
    const hubCapGeo = new THREE.CylinderGeometry(0.082, 0.082, 0.296, 12);
    hubCapGeo.rotateZ(Math.PI * 0.5);
    const lugGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.292, 6);
    lugGeo.rotateZ(Math.PI * 0.5);
    const archGeo = new THREE.TorusGeometry(0.48, 0.055, 6, 14, Math.PI);
    archGeo.rotateY(Math.PI * 0.5);

    const addWheel = (wx, wz, isFront) => {
      const steerPiv = new THREE.Group();
      steerPiv.position.set(wx, 0.40, wz);

      const spinGroup = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, steelWheelMat);
      const hub = new THREE.Mesh(hubCapGeo, blackTrimMat);
      spinGroup.add(tire, rim, hub);

      // 5 lug bolts arranged cleanly on the steel rim
      for (let b = 0; b < 5; b++) {
        const ang = (b / 5) * Math.PI * 2;
        const lug = new THREE.Mesh(lugGeo, blackTrimMat);
        lug.position.set(0, Math.sin(ang) * 0.135, Math.cos(ang) * 0.135);
        spinGroup.add(lug);
      }

      steerPiv.add(spinGroup);
      g.add(steerPiv);
      if (isFront) this.frontWheelPivots.push(steerPiv);
      this.wheelMeshes.push(spinGroup);

      // Iconic black plastic flared wheel arch molding hugging the body flank
      const arch = new THREE.Mesh(archGeo, blackTrimMat);
      arch.position.set(wx > 0 ? 1.055 : -1.055, 0.42, wz);
      g.add(arch);
    };

    // Exact L2H2 wheelbase (3.64m: front +1.86, rear -1.78)
    addWheel(0.95, 1.86, true);
    addWheel(-0.95, 1.86, true);
    addWheel(0.95, -1.78, false);
    addWheel(-0.95, -1.78, false);

    // =========================================================================
    // 2. ICONIC RENAULT MASTER FRONT NOSE, GRILLE, BUMPER & SPOTLIGHT HEADLIGHTS
    // =========================================================================
    // Thick matte-black plastic front bumper with recessed lower intake & corner steps
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.42, 0.34), blackTrimMat);
    frontBumper.position.set(0, 0.48, 2.78);
    frontBumper.castShadow = true;
    g.add(frontBumper);

    const lowerIntake = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 0.08), darkChassisMat);
    lowerIntake.position.set(0, 0.40, 2.93);
    g.add(lowerIntake);

    // Front License Plate centered on black bumper
    const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.13), plateMat);
    frontPlate.position.set(0, 0.56, 2.96);
    g.add(frontPlate);

    // White front fender fascia & upper nose panel (seamlessly meeting sloped hood cowl)
    const frontUpperMask = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.68, 0.90), whiteBodyMat);
    frontUpperMask.position.set(0, 0.99, 2.45);
    frontUpperMask.castShadow = true;
    frontUpperMask.receiveShadow = true;
    g.add(frontUpperMask);

    // Sculpted white hood & side fender cowl shoulders (zero side gap!)
    const hoodCowlFill = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.24, 0.56), whiteBodyMat);
    hoodCowlFill.position.set(0, 1.38, 2.18);
    g.add(hoodCowlFill);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.20, 0.94), whiteBodyMat);
    hood.position.set(0, 1.39, 2.40);
    hood.rotation.x = 0.22;
    hood.castShadow = true;
    g.add(hood);

    // Wide dark trapezoidal Renault Master grille + silver bar + central chrome diamond emblem!
    const grilleBox = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.42, 0.08), blackTrimMat);
    grilleBox.position.set(0, 0.94, 2.89);
    g.add(grilleBox);

    for (let i = -1; i <= 1; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.04, 0.09), i === 1 ? chromeMat : darkChassisMat);
      slat.position.set(0, 0.94 + i * 0.12, 2.91);
      g.add(slat);
    }

    // Iconic Chrome Diamond Emblem centered in the upper grille notch
    const diamondOuter = new THREE.Mesh(new THREE.OctahedronGeometry(0.115, 0), chromeMat);
    diamondOuter.scale.set(0.76, 1.08, 0.26);
    diamondOuter.position.set(0, 1.02, 2.94);
    g.add(diamondOuter);

    // Swept-back vertical Renault Master headlights + amber outer turn corner + dual SpotLights
    this.headlightLensMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff3cc,
      emissiveIntensity: 0.14,
      roughness: 0.10,
      metalness: 0.15
    });
    const amberCornerMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.22,
      roughness: 0.22
    });
    for (const sx of [0.85, -0.85]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.14), this.headlightLensMat);
      hl.position.set(sx, 1.04, 2.86);
      hl.rotation.y = sx > 0 ? 0.18 : -0.18;
      g.add(hl);

      const corner = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.16), amberCornerMat);
      corner.position.set(sx + (sx > 0 ? 0.14 : -0.14), 1.08, 2.82);
      g.add(corner);

      // Bumper fog-light bezel
      const fog = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 10), chromeMat);
      fog.rotation.x = Math.PI * 0.5;
      fog.position.set(sx * 0.94, 0.44, 2.94);
      g.add(fog);
    }

    this.headlightTarget = new THREE.Object3D();
    this.headlightTarget.position.set(0, 0.35, 28);
    g.add(this.headlightTarget);

    this.headlightSpotL = new THREE.SpotLight(0xfff5dc, 0, 56, Math.PI * 0.25, 0.45, 1.15);
    this.headlightSpotL.position.set(0.85, 1.06, 2.98);
    this.headlightSpotL.target = this.headlightTarget;
    g.add(this.headlightSpotL);

    this.headlightSpotR = new THREE.SpotLight(0xfff5dc, 0, 56, Math.PI * 0.25, 0.45, 1.15);
    this.headlightSpotR.position.set(-0.85, 1.06, 2.98);
    this.headlightSpotR.target = this.headlightTarget;
    g.add(this.headlightSpotR);

    // =========================================================================
    // 3. L2H2 HIGH-ROOF PANEL VAN SHELL (WALKABLE CARGO HOLD + STAMPED PANELS)
    // =========================================================================
    // Cab floor pan (z = 0.72..2.02) & Wooden Plywood Cargo Floor (z = -2.84..0.72, y = 0.54)
    const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.10, 1.32), darkChassisMat);
    cabFloor.position.set(0, 0.54, 1.38);
    g.add(cabFloor);

    const cargoWoodFloor = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.09, 3.56), wood);
    cargoWoodFloor.position.set(0, 0.54, -1.06);
    cargoWoodFloor.receiveShadow = true;
    g.add(cargoWoodFloor);

    // Protective wooden interior side wall kick-slats inside the cargo bay
    for (const wy of [0.88, 1.32]) {
      const slatL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 3.44), wood);
      slatL.position.set(0.99, wy, -1.06);
      g.add(slatL);
      const slatR = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 2.12), wood);
      slatR.position.set(-0.99, wy, -1.72);
      g.add(slatR);
    }

    // Steel Bulkhead Partition Wall separating cab & cargo hold (z = 0.72) with inspection window!
    const bhBot = new THREE.Mesh(new THREE.BoxGeometry(2.04, 1.06, 0.08), interiorMetalMat);
    bhBot.position.set(0, 1.09, 0.72);
    g.add(bhBot);
    const bhTop = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.34, 0.08), interiorMetalMat);
    bhTop.position.set(0, 2.38, 0.72);
    g.add(bhTop);
    for (const sx of [0.76, -0.76]) {
      const bhSide = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.08), interiorMetalMat);
      bhSide.position.set(sx, 1.92, 0.72);
      g.add(bhSide);
    }
    const bhGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.60), tintedGlassMat);
    bhGlass.position.set(0, 1.92, 0.72);
    g.add(bhGlass);

    // Front A-Pillars, B-Pillars & steeply raked Windshield
    for (const sx of [1.02, -1.02]) {
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.08, 0.10), whiteBodyMat);
      aPillar.position.set(sx, 1.94, 1.90);
      aPillar.rotation.x = -0.34;
      aPillar.castShadow = true;
      g.add(aPillar);

      const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.98, 0.12), whiteBodyMat);
      bPillar.position.set(sx, 1.54, 0.70);
      bPillar.castShadow = true;
      g.add(bPillar);
    }
    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.96, 1.02), windshieldMat);
    windshield.position.set(0, 1.94, 1.92);
    windshield.rotation.x = -0.34;
    g.add(windshield);

    // Windshield wipers in matte black
    for (const wx of [-0.34, 0.36]) {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.025, 0.025), blackTrimMat);
      wiper.position.set(wx, 1.54, 2.08);
      wiper.rotation.z = 0.08;
      g.add(wiper);
    }

    // LEFT SOLID CARGO FLANK (+X = +1.04, z = -2.84..+0.68) with stamped sheet-metal panels & black rubbing strip
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.98, 3.52), whiteBodyMat);
    leftWall.position.set(1.04, 1.55, -1.08);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    g.add(leftWall);

    // 3 iconic Renault Master stamped recessed side body panels on Left Flank
    for (const pz of [-2.22, -1.06, 0.08]) {
      const upperStamp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.72, 0.98), stampedMat);
      upperStamp.position.set(1.082, 1.94, pz);
      g.add(upperStamp);
      const midCrease = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.42, 0.98), stampedMat);
      midCrease.position.set(1.082, 1.24, pz);
      g.add(midCrease);
    }
    // Wide matte-black lower protective side rubbing strip (Left flank: between wheel arches + rear skirt)
    const rubLeftMid = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.30, 2.00), blackTrimMat);
    rubLeftMid.position.set(1.075, 0.72, -0.30);
    g.add(rubLeftMid);
    const rubLeftRear = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.30, 0.56), blackTrimMat);
    rubLeftRear.position.set(1.075, 0.72, -2.56);
    g.add(rubLeftRear);

    // RIGHT CARGO FLANK (-X = -1.04) — Rear Quarter Panel (z = -2.84..-0.64) + Open Sliding Doorway (z = -0.64..+0.64)
    const rightRearWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.98, 2.20), whiteBodyMat);
    rightRearWall.position.set(-1.04, 1.55, -1.74);
    rightRearWall.castShadow = true;
    rightRearWall.receiveShadow = true;
    g.add(rightRearWall);

    // Stamped body panels on right rear quarter
    for (const pz of [-2.26, -1.20]) {
      const upperStamp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.72, 0.94), stampedMat);
      upperStamp.position.set(-1.082, 1.94, pz);
      g.add(upperStamp);
    }
    // Right rear lower black rubbing strip + sill step under sliding doorway
    const rubRightMid = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.30, 0.66), blackTrimMat);
    rubRightMid.position.set(-1.075, 0.72, -0.96);
    g.add(rubRightMid);
    const rubRightRear = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.30, 0.56), blackTrimMat);
    rubRightRear.position.set(-1.075, 0.72, -2.56);
    g.add(rubRightRear);
    const slideStepSill = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 1.30), blackTrimMat);
    slideStepSill.position.set(-1.00, 0.48, 0.00);
    g.add(slideStepSill);

    // Header lintel above right sliding cargo doorway (y = 2.38..2.54)
    const slideHeader = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.18, 1.32), whiteBodyMat);
    slideHeader.position.set(-1.04, 2.45, 0.00);
    g.add(slideHeader);

    // ICONIC EXTERIOR MATTE-BLACK HORIZONTAL SLIDING DOOR ROLLER TRACK RAIL (Right -X side!)
    const slideRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.075, 2.10), blackTrimMat);
    slideRail.position.set(-1.09, 1.38, -1.68);
    g.add(slideRail);
    const slideRailGroove = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.025, 2.04), darkChassisMat);
    slideRailGroove.position.set(-1.095, 1.38, -1.68);
    g.add(slideRailGroove);

    // HIGH-ROOF L2H2 TAPERED WHITE ROOF + FOREHEAD BROW + BLACK ROOF RAILS & CROSSBARS
    const mainRoof = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.14, 4.58), whiteBodyMat);
    mainRoof.position.set(0, 2.58, -0.55);
    mainRoof.castShadow = true;
    g.add(mainRoof);

    const roofCrown = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.14, 4.44), whiteBodyMat);
    roofCrown.position.set(0, 2.68, -0.56);
    g.add(roofCrown);

    // Aerodynamic front brow sloping smoothly into top of windshield
    const brow = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.24, 0.34), whiteBodyMat);
    brow.position.set(0, 2.50, 1.72);
    brow.rotation.x = 0.42;
    g.add(brow);

    // Cargo bay interior ceiling LED light strip (so interior wood floor & blocks glow warmly!)
    const cargoDome = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.04, 1.10),
      new THREE.MeshBasicMaterial({ color: 0xfff8dc })
    );
    cargoDome.position.set(0, 2.49, -1.05);
    g.add(cargoDome);

    // Iconic Black Longitudinal Utility Roof Rails + Stanchions + 3 Crossbars
    for (const rx of [-0.84, 0.84]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 4.02), blackTrimMat);
      rail.position.set(rx, 2.84, -0.58);
      g.add(rail);
      for (const rz of [-2.42, -1.16, 0.10, 1.28]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.13, 0.09), blackTrimMat);
        post.position.set(rx, 2.76, rz);
        g.add(post);
      }
    }
    for (const cz of [-2.05, -0.58, 0.88]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.045, 0.075), blackTrimMat);
      bar.position.set(0, 2.86, cz);
      g.add(bar);
    }

    // REAR FRAME, VERTICAL RED-AND-CLEAR TAILLIGHTS, BLACK BUMPER, REFLECTORS & TOW HITCH BALL
    const rearHeader = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.18, 0.12), whiteBodyMat);
    rearHeader.position.set(0, 2.47, -2.84);
    g.add(rearHeader);

    // Left & Right rear structural corner pillars framing the 1.88m wide barn doorway
    for (const sx of [1.01, -1.01]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.92, 0.14), whiteBodyMat);
      pillar.position.set(sx, 1.54, -2.84);
      pillar.castShadow = true;
      g.add(pillar);
    }

    // Iconic Tall Vertical Renault Master Rear Taillights (Red brake top/bottom + Clear reverse middle + Amber strip)
    this.tailLightMat = new THREE.MeshStandardMaterial({
      color: 0xcc1818,
      emissive: 0xff1a1a,
      emissiveIntensity: 0.25,
      roughness: 0.22
    });
    const tailClearMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.15,
      roughness: 0.18
    });
    const tailAmberMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.20,
      roughness: 0.22
    });
    for (const sx of [1.015, -1.015]) {
      // Dark housing bezel
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.90, 0.10), blackTrimMat);
      housing.position.set(sx, 1.18, -2.89);
      g.add(housing);
      // Top crimson red lens
      const redTop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.06), this.tailLightMat);
      redTop.position.set(sx, 1.44, -2.93);
      g.add(redTop);
      // Clear white reverse lens
      const clearMid = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.17, 0.06), tailClearMat);
      clearMid.position.set(sx, 1.18, -2.93);
      g.add(clearMid);
      // Amber turn signal lens
      const amberBand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.06), tailAmberMat);
      amberBand.position.set(sx, 1.03, -2.93);
      g.add(amberBand);
      // Lower crimson brake lens
      const redBot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.20, 0.06), this.tailLightMat);
      redBot.position.set(sx, 0.86, -2.93);
      g.add(redBot);
    }

    // Thick Matte-Black Plastic Rear Bumper + Integrated Step + Red Reflectors + Tow Hitch Ball!
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.34, 0.26), blackTrimMat);
    rearBumper.position.set(0, 0.44, -2.92);
    rearBumper.castShadow = true;
    g.add(rearBumper);

    // Anti-slip rear loading step plate
    const rearStep = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.04, 0.18), darkChassisMat);
    rearStep.position.set(0, 0.62, -2.96);
    g.add(rearStep);

    // Left & right red rear bumper reflectors
    const reflectorMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.45,
      roughness: 0.20
    });
    for (const rx of [-0.86, 0.86]) {
      const refl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.065, 0.03), reflectorMat);
      refl.position.set(rx, 0.46, -3.055);
      g.add(refl);
    }

    // Steel Tow Hitch Bar + Neck + Gleaming Chrome Tow Hitch Ball!
    const hitchBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.09), darkChassisMat);
    hitchBar.position.set(0, 0.26, -2.94);
    g.add(hitchBar);
    const hitchArm = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.065, 0.22), darkChassisMat);
    hitchArm.position.set(0, 0.28, -3.06);
    g.add(hitchArm);
    const hitchNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.030, 0.12, 8), darkChassisMat);
    hitchNeck.position.set(0, 0.35, -3.14);
    g.add(hitchNeck);
    const hitchBall = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), chromeMat);
    hitchBall.position.set(0, 0.43, -3.14);
    g.add(hitchBall);

    // =========================================================================
    // 4A. ARTICULATED FRONT DRIVER & PASSENGER CAB DOORS (HINGED 0° -> 72°)
    // =========================================================================
    const buildCabDoor = (isLeft) => {
      const sx = isLeft ? 1.05 : -1.05;
      const sign = isLeft ? 1 : -1;
      const pivot = new THREE.Group();
      pivot.position.set(sx, 0.56, 1.84); // Exact front A-pillar hinge!

      // Glossy white lower door skin (length 1.12m extending backward -Z from hinge)
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.94, 1.12), whiteBodyMat);
      lower.position.set(0, 0.47, -0.56);
      lower.castShadow = true;
      pivot.add(lower);

      // Matte-black lower protective rubbing strip matching body flank
      const rub = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.28, 1.08), blackTrimMat);
      rub.position.set(sign * 0.012, 0.16, -0.56);
      pivot.add(rub);

      // Upper door window frame (top rail + rear B-pillar upright + front triangular corner)
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.09, 1.06), whiteBodyMat);
      topRail.position.set(0, 1.88, -0.59);
      pivot.add(topRail);

      const rearPost = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.98, 0.09), whiteBodyMat);
      rearPost.position.set(0, 1.42, -1.07);
      pivot.add(rearPost);

      const frontSlopePost = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.96, 0.08), whiteBodyMat);
      frontSlopePost.position.set(0, 1.40, -0.06);
      frontSlopePost.rotation.x = -0.26;
      pivot.add(frontSlopePost);

      // Tinted cab side window glass
      const winGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.88), tintedGlassMat);
      winGlass.rotation.y = Math.PI * 0.5;
      winGlass.position.set(0, 1.40, -0.58);
      pivot.add(winGlass);

      // Iconic Renault Master Dual-Arm Black Side Mirror (upper + lower arms + tall utility mirror housing)
      for (const my of [1.26, 0.98]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.036, 0.04), blackTrimMat);
        arm.position.set(sign * 0.14, my, -0.18);
        pivot.add(arm);
      }
      const mirrorHead = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.38, 0.18), blackTrimMat);
      mirrorHead.position.set(sign * 0.26, 1.12, -0.18);
      mirrorHead.castShadow = true;
      pivot.add(mirrorHead);
      const mirrorFace = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.32), chromeMat);
      mirrorFace.rotation.y = Math.PI;
      mirrorFace.position.set(sign * 0.26, 1.12, -0.275);
      pivot.add(mirrorFace);

      // Matte-black vertical exterior cab door handle + interior grab handle
      const extHandle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.16, 0.055), blackTrimMat);
      extHandle.position.set(sign * 0.06, 0.78, -0.94);
      pivot.add(extHandle);

      const intHandle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.05, 0.22), blackTrimMat);
      intHandle.position.set(-sign * 0.06, 0.72, -0.78);
      pivot.add(intHandle);

      g.add(pivot);
      return pivot;
    };

    this.leftDoorPivot = buildCabDoor(true);
    this.rightDoorPivot = buildCabDoor(false);

    // =========================================================================
    // 4B. RIGHT-SIDE SLIDING CARGO DOOR (PORTE LATÉRALE COULISSANTE, -X FLANK)
    // =========================================================================
    this.slidingDoorGroup = new THREE.Group();
    this.slidingDoorGroup.position.set(-1.05, 0.56, 0.00);

    const sdPanel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.82, 1.28), whiteBodyMat);
    sdPanel.position.set(0, 0.91, 0);
    sdPanel.castShadow = true;
    sdPanel.receiveShadow = true;
    this.slidingDoorGroup.add(sdPanel);

    // Stamped sheet-metal creases matching body flank
    const sdStampTop = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.70, 1.08), stampedMat);
    sdStampTop.position.set(-0.042, 1.36, 0);
    this.slidingDoorGroup.add(sdStampTop);
    const sdStampMid = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.42, 1.08), stampedMat);
    sdStampMid.position.set(-0.042, 0.68, 0);
    this.slidingDoorGroup.add(sdStampMid);

    // Matte-black lower rubbing strip matching flank
    const sdRub = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.30, 1.24), blackTrimMat);
    sdRub.position.set(-0.012, 0.16, 0);
    this.slidingDoorGroup.add(sdRub);

    // Iconic Matte-Black Vertical Sliding Door Pull Handle at front edge (+Z)
    const sdHandle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.20, 0.06), blackTrimMat);
    sdHandle.position.set(-0.06, 0.76, 0.48);
    this.slidingDoorGroup.add(sdHandle);

    // Rear roller-arm bracket visually riding along the black exterior rail!
    const sdRollerArm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.12), blackTrimMat);
    sdRollerArm.position.set(-0.045, 0.82, -0.62);
    this.slidingDoorGroup.add(sdRollerArm);

    g.add(this.slidingDoorGroup);

    // =========================================================================
    // 4C. REAR DOUBLE HINGED BARN DOORS (LEFT & RIGHT INDEPENDENT, 0° -> 110°)
    // =========================================================================
    const buildRearBarnDoor = (isLeft) => {
      // Left rear door hinged at +0.94 (leaf extends -X); Right rear door hinged at -0.94 (leaf extends +X)
      const hingeX = isLeft ? 0.94 : -0.94;
      const dir = isLeft ? -1 : 1; // leaf direction toward center seam x = 0
      const leafW = 0.93;

      const pivot = new THREE.Group();
      pivot.position.set(hingeX, 0.58, -2.84);

      // Glossy white lower steel panel (y = 0..1.04)
      const lower = new THREE.Mesh(new THREE.BoxGeometry(leafW, 1.04, 0.08), whiteBodyMat);
      lower.position.set(dir * leafW * 0.5, 0.52, 0);
      lower.castShadow = true;
      pivot.add(lower);

      // Glossy white upper window header & side frames (y = 1.04..1.82)
      const winTop = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.16, 0.08), whiteBodyMat);
      winTop.position.set(dir * leafW * 0.5, 1.74, 0);
      pivot.add(winTop);

      const outerStyle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.66, 0.08), whiteBodyMat);
      outerStyle.position.set(dir * 0.06, 1.35, 0);
      pivot.add(outerStyle);

      const innerStyle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.66, 0.08), whiteBodyMat);
      innerStyle.position.set(dir * (leafW - 0.055), 1.35, 0);
      pivot.add(innerStyle);

      // Black rubber window gasket + recessed tinted rear door glass window!
      const gasket = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.19, 0.66, 0.086), blackTrimMat);
      gasket.position.set(dir * leafW * 0.5, 1.35, 0);
      pivot.add(gasket);

      const glass = new THREE.Mesh(new THREE.PlaneGeometry(leafW - 0.25, 0.60), tintedGlassMat);
      glass.rotation.y = Math.PI;
      glass.position.set(dir * leafW * 0.5, 1.35, -0.048);
      pivot.add(glass);

      // Subtle black center weatherseal strip + exterior hinge knuckles
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.82, 0.088), blackTrimMat);
      seam.position.set(dir * (leafW - 0.008), 0.91, 0);
      pivot.add(seam);
      for (const hy of [0.34, 1.48]) {
        const hingePin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.06), blackTrimMat);
        hingePin.position.set(0, hy, -0.04);
        pivot.add(hingePin);
      }

      // Rear License Plate on Left Barn Door; Black Vertical Latch Handle on Right Barn Door (authentic Renault Master!)
      if (isLeft) {
        const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.13), plateMat);
        rearPlate.rotation.y = Math.PI;
        rearPlate.position.set(dir * 0.48, 0.64, -0.048);
        pivot.add(rearPlate);
        // Black plate lamp brow above license plate
        const plateBrow = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.04, 0.06), blackTrimMat);
        plateBrow.position.set(dir * 0.48, 0.73, -0.05);
        pivot.add(plateBrow);
      } else {
        const rearHandle = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.22, 0.065), blackTrimMat);
        rearHandle.position.set(dir * (leafW - 0.12), 0.84, -0.065);
        pivot.add(rearHandle);
      }

      g.add(pivot);
      return pivot;
    };

    this.rearLeftDoorPivot = buildRearBarnDoor(true);
    this.rearRightDoorPivot = buildRearBarnDoor(false);

    // =========================================================================
    // 5. HINGED SIDE FUEL FLAP (LEFT FLANK +X BEHIND DRIVER DOOR, z = +0.52)
    // =========================================================================
    const fuelRecess = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.24), darkChassisMat);
    fuelRecess.position.set(1.06, 0.96, 0.52);
    g.add(fuelRecess);

    const fuelNozzlePort = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.06, 10), blackTrimMat);
    fuelNozzlePort.rotation.z = Math.PI * 0.5;
    fuelNozzlePort.position.set(1.075, 0.96, 0.52);
    g.add(fuelNozzlePort);

    // Hinged white painted body fuel flap swinging open outward (0° -> 85°)
    this.fuelCapPivot = new THREE.Group();
    this.fuelCapPivot.position.set(1.085, 0.96, 0.64); // hinged at front edge
    const flapMesh = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.25, 0.24), whiteBodyMat);
    flapMesh.position.set(0, 0, -0.12);
    const flapFingerNotch = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.06, 0.025), blackTrimMat);
    flapFingerNotch.position.set(0.004, 0, -0.22);
    this.fuelCapPivot.add(flapMesh, flapFingerNotch);
    g.add(this.fuelCapPivot);

    // =========================================================================
    // 6. 100% DIEGETIC UTILITY VAN COCKPIT (DASH, STEERING, GAUGES, KEY, HANDBRAKE)
    // =========================================================================
    // Driver seat (+0.52) & dual passenger bench (-0.42)
    const drvCushion = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.56), seatFabricMat);
    drvCushion.position.set(0.52, 1.04, 1.12);
    const drvBack = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.76, 0.14), seatFabricMat);
    drvBack.position.set(0.52, 1.46, 0.84);
    drvBack.rotation.x = -0.10;
    const passBenchCushion = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.16, 0.56), seatFabricMat);
    passBenchCushion.position.set(-0.38, 1.04, 1.12);
    const passBenchBack = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.76, 0.14), seatFabricMat);
    passBenchBack.position.set(-0.38, 1.46, 0.84);
    passBenchBack.rotation.x = -0.10;
    g.add(drvCushion, drvBack, passBenchCushion, passBenchBack);

    // Sculpted Charcoal Renault Master Dashboard + Center Gear Lever Console
    const dash = new THREE.Mesh(new THREE.BoxGeometry(2.00, 0.44, 0.46), dashMat);
    dash.position.set(0, 1.38, 1.76);
    g.add(dash);

    const gaugeHood = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.28, 0.24), dashMat);
    gaugeHood.position.set(0.52, 1.67, 1.78);
    g.add(gaugeHood);

    // Dashboard-mounted utility van gearshift knob
    const gearBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.14, 8), blackTrimMat);
    gearBoot.rotation.x = -0.45;
    gearBoot.position.set(0.06, 1.32, 1.54);
    const gearKnob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), chromeMat);
    gearKnob.position.set(0.06, 1.38, 1.48);
    g.add(gearBoot, gearKnob);

    // Steering Column & Rotating Steering Wheel (Driver side: x = +0.52)
    const colShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.046, 0.40, 8), darkChassisMat);
    colShaft.rotation.x = Math.PI * 0.38;
    colShaft.position.set(0.52, 1.40, 1.54);
    g.add(colShaft);

    this.steeringWheelPivot = new THREE.Group();
    this.steeringWheelPivot.position.set(0.52, 1.48, 1.39);
    this.steeringWheelPivot.rotation.x = -0.44;

    const swRim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.022, 8, 22), blackTrimMat);
    const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.036, 10), dashMat);
    swHub.rotation.x = Math.PI * 0.5;
    const swBadge = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), chromeMat);
    swBadge.scale.set(0.75, 1.05, 0.3);
    swBadge.position.z = -0.02;
    const swSpokeH = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.028, 0.02), chromeMat);
    const swSpokeV = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.185, 0.02), chromeMat);
    swSpokeV.position.y = -0.088;
    this.steeringWheelPivot.add(swRim, swHub, swBadge, swSpokeH, swSpokeV);
    g.add(this.steeringWheelPivot);

    // Analog Speedometer (left dial at x = +0.65, facing driver -Z)
    const dialGeo = new THREE.CircleGeometry(0.102, 22);
    const speedoFace = new THREE.Mesh(dialGeo, new THREE.MeshBasicMaterial({ map: createSpeedoTexture() }));
    speedoFace.rotation.y = Math.PI;
    speedoFace.position.set(0.65, 1.66, 1.655);
    g.add(speedoFace);

    this.speedoNeedlePivot = new THREE.Group();
    this.speedoNeedlePivot.position.set(0.65, 1.66, 1.648);
    const needleMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const sNeedle = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.080, 0.008), needleMat);
    sNeedle.position.y = 0.033;
    this.speedoNeedlePivot.add(sNeedle);
    g.add(this.speedoNeedlePivot);

    // Analog Fuel Gauge (right dial at x = +0.39, facing driver -Z)
    const fuelFace = new THREE.Mesh(dialGeo, new THREE.MeshBasicMaterial({ map: createFuelGaugeTexture() }));
    fuelFace.rotation.y = Math.PI;
    fuelFace.position.set(0.39, 1.66, 1.655);
    g.add(fuelFace);

    this.fuelNeedlePivot = new THREE.Group();
    this.fuelNeedlePivot.position.set(0.39, 1.66, 1.648);
    const fNeedle = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.076, 0.008), needleMat);
    fNeedle.position.y = 0.031;
    this.fuelNeedlePivot.add(fNeedle);
    g.add(this.fuelNeedlePivot);

    // Physical Ignition Key Switch on steering column (OFF -> ACC -> ON -> START)
    const ignHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.05, 10), chromeMat);
    ignHousing.rotation.x = Math.PI * 0.5;
    ignHousing.position.set(0.26, 1.48, 1.54);
    g.add(ignHousing);

    this.ignitionKeyPivot = new THREE.Group();
    this.ignitionKeyPivot.position.set(0.26, 1.48, 1.51);
    const keyBow = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.034, 0.014), gold);
    keyBow.position.z = -0.025;
    this.ignitionKeyPivot.add(keyBow);
    g.add(this.ignitionKeyPivot);

    // Physical Headlight Toggle Switch + glowing green indicator LED
    this.lightSwitchPivot = new THREE.Group();
    this.lightSwitchPivot.position.set(0.12, 1.59, 1.55);
    const swBase = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.04), blackTrimMat);
    this.lightLedMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
    const swLed = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.022, 0.05), this.lightLedMat);
    swLed.position.y = 0.02;
    this.lightSwitchPivot.add(swBase, swLed);
    g.add(this.lightSwitchPivot);

    // Physical Handbrake Lever beside driver seat (x = 0.14, z = 1.18)
    const hbBase = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.30), blackTrimMat);
    hbBase.position.set(0.14, 0.82, 1.18);
    g.add(hbBase);

    this.handbrakePivot = new THREE.Group();
    this.handbrakePivot.position.set(0.14, 0.86, 1.26);
    const hbArm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.020, 0.42, 8), chromeMat);
    hbArm.rotation.x = Math.PI * 0.5;
    hbArm.position.z = -0.21;
    const hbGrip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.030, 0.028, 0.15, 8),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.6 })
    );
    hbGrip.rotation.x = Math.PI * 0.5;
    hbGrip.position.z = -0.42;
    this.handbrakePivot.add(hbArm, hbGrip);
    g.add(this.handbrakePivot);

    // =========================================================================
    // 7. 80-BLOCK SANDSTONE CARGO STACK INSIDE WOODEN CARGO HOLD (48 VISUAL SLOTS)
    // =========================================================================
    const blockGeo = createBeveledBlockGeometry(0.41, 0.045);
    for (let i = 0; i < MAX_CARGO_VISUALS; i++) {
      const col = i % 4;                    // 4 wide across wooden floor (-0.69 .. +0.69)
      const row = Math.floor(i / 4) % 6;    // 6 rows deep from front bulkhead toward rear barn doors (+0.32 .. -2.08)
      const layer = Math.floor(i / 24);     // 2 stacked layers high
      const mesh = new THREE.Mesh(blockGeo, this.sceneManager.carvedStoneMaterial);
      mesh.position.set(
        -0.66 + col * 0.44,
        0.80 + layer * 0.43,
        0.26 - row * 0.45
      );
      mesh.castShadow = true;
      mesh.visible = false;
      g.add(mesh);
      this.cargoMeshes.push(mesh);
    }

    this.group = g;
    this.scene.add(this.group);
  }

  /** Transform a van-local point into world space */
  localToWorld(lx, ly, lz, out = new THREE.Vector3()) {
    out.set(lx, ly, lz).applyAxisAngle(this._up, this.yaw).add(this.position);
    return out;
  }

  /** Transform a world point into van-local space */
  worldToLocal(wx, wy, wz, out = new THREE.Vector3()) {
    out.set(wx - this.position.x, wy - this.position.y, wz - this.position.z).applyAxisAngle(this._up, -this.yaw);
    return out;
  }

  /** Walkable wooden cargo floor height when player steps inside open van hold! */
  getWalkableCargoFloorY(worldPos) {
    if (this.driverSeated) return 0;
    const local = this.worldToLocal(worldPos.x, worldPos.y, worldPos.z, this._tmpV);
    const inCargoFootprint =
      local.x > -0.94 && local.x < 0.94 &&
      local.z > -2.86 && local.z < 0.62;
    if (!inCargoFootprint) return 0;
    // Allow walking smoothly onto the wooden floor when inside or entering via open rear/sliding door
    if (this.cargoAccessible || worldPos.y > 0.32) {
      return 0.58;
    }
    return 0;
  }

  getLeftDoorWorldPos(out = new THREE.Vector3()) {
    return this.localToWorld(1.26, 1.25, 1.18, out);
  }

  getRightDoorWorldPos(out = new THREE.Vector3()) {
    return this.localToWorld(-1.26, 1.25, 1.18, out);
  }

  getSlidingDoorWorldPos(out = new THREE.Vector3()) {
    // Handle shifts backward as the sliding door opens so you can always grab it to close!
    const zShift = this.slidingDoorOpen ? -0.96 : 0.24;
    return this.localToWorld(-1.32, 1.28, zShift, out);
  }

  getRearLeftDoorWorldPos(out = new THREE.Vector3()) {
    return this.localToWorld(0.52, 1.32, -3.02, out);
  }

  getRearRightDoorWorldPos(out = new THREE.Vector3()) {
    return this.localToWorld(-0.52, 1.32, -3.02, out);
  }

  getCargoBedWorldPos(out = new THREE.Vector3()) {
    return this.localToWorld(0, 1.28, -1.10, out);
  }

  getFuelCapWorldPos(out = new THREE.Vector3()) {
    return this.localToWorld(1.16, 0.96, 0.52, out);
  }

  getDriverEyeWorldPos(out = new THREE.Vector3()) {
    return this.localToWorld(0.52, 1.92, 0.88, out);
  }

  getExitWorldPos(out = new THREE.Vector3()) {
    const side = this.leftDoorOpen || !this.rightDoorOpen ? 1.85 : -1.85;
    return this.localToWorld(side, 0, 1.18, out);
  }

  // ---- FOUR INDEPENDENT ARTICULATED DOOR CONTROLS ----
  toggleLeftDoor() {
    this.leftDoorOpen = !this.leftDoorOpen;
    if (this.leftDoorOpen) this.audio.playDoorOpen(true);
    else this.audio.playDoorClose(true);
    return this.leftDoorOpen;
  }

  toggleRightDoor() {
    this.rightDoorOpen = !this.rightDoorOpen;
    if (this.rightDoorOpen) this.audio.playDoorOpen(true);
    else this.audio.playDoorClose(true);
    return this.rightDoorOpen;
  }

  toggleSlidingDoor() {
    this.slidingDoorOpen = !this.slidingDoorOpen;
    this.audio.playSlidingDoor(this.slidingDoorOpen);
    return this.slidingDoorOpen;
  }

  toggleRearLeftDoor() {
    this.rearLeftDoorOpen = !this.rearLeftDoorOpen;
    if (this.rearLeftDoorOpen) this.audio.playDoorOpen(true);
    else this.audio.playDoorClose(true);
    return this.rearLeftDoorOpen;
  }

  toggleRearRightDoor() {
    this.rearRightDoorOpen = !this.rearRightDoorOpen;
    if (this.rearRightDoorOpen) this.audio.playDoorOpen(true);
    else this.audio.playDoorClose(true);
    return this.rearRightDoorOpen;
  }

  /** Convenience toggle for cockpit quick button: opens both rear barn doors or closes both */
  toggleRearDoorsBoth() {
    const target = !(this.rearLeftDoorOpen || this.rearRightDoorOpen);
    this.rearLeftDoorOpen = target;
    this.rearRightDoorOpen = target;
    if (target) this.audio.playDoorOpen(true);
    else this.audio.playDoorClose(true);
    return target;
  }

  setFuelCapOpen(open) {
    if (this.fuelCapOpen !== open) {
      this.fuelCapOpen = open;
      this.audio.playLightSwitch(open);
    }
  }

  /** Cycle physical ignition key: OFF -> ACC -> ON -> START -> OFF */
  cycleIgnition() {
    if (this.engineRunning) {
      this.ignitionIndex = 0;
      this.engineRunning = false;
      this.crankTimer = 0;
      this.audio.playLightSwitch(false);
      return 'OFF';
    }
    this.ignitionIndex = (this.ignitionIndex + 1) % IGNITION_STATES.length;
    const label = IGNITION_STATES[this.ignitionIndex];
    if (label === 'START') {
      if (this.fuel <= 0.1) {
        this.audio.playIgnitionCrank();
        this.ignitionIndex = 2;
        return 'NO_FUEL';
      }
      this.audio.playIgnitionCrank();
      this.crankTimer = 0.52;
      this.engineRunning = true;
      return 'START';
    }
    this.audio.playLightSwitch(true);
    return label;
  }

  getIgnitionLabel() {
    if (this.crankTimer > 0) return 'START';
    if (this.engineRunning) return 'ON';
    return IGNITION_STATES[this.ignitionIndex] || 'OFF';
  }

  toggleHandbrake() {
    this.handbrake = !this.handbrake;
    this.audio.playHandbrake(this.handbrake);
    return this.handbrake;
  }

  toggleHeadlights() {
    this.headlightsOn = !this.headlightsOn;
    this.audio.playLightSwitch(this.headlightsOn);
    this._syncHeadlights();
    return this.headlightsOn;
  }

  _syncHeadlights() {
    const active = this.headlightsOn && (this.ignitionIndex >= 1 || this.engineRunning || !this.driverSeated);
    const intensity = active ? 30 : 0;
    if (this.headlightSpotL) this.headlightSpotL.intensity = intensity;
    if (this.headlightSpotR) this.headlightSpotR.intensity = intensity;
    this.headlightLensMat.emissiveIntensity = active ? 2.0 : 0.14;
    this.tailLightMat.emissiveIntensity = active ? 1.4 : 0.25;
  }

  honkAndFlash() {
    this.audio.playTruckHorn();
    this.locked = !this.locked;
    this.headlightLensMat.emissiveIntensity = 2.6;
    setTimeout(() => this._syncHeadlights(), 220);
    return this.locked;
  }

  addFuel(liters) {
    const prev = this.fuel;
    this.fuel = Math.min(this.maxFuel, this.fuel + liters);
    return this.fuel - prev;
  }

  loadBlocks(count) {
    const free = Math.max(0, this.maxCapacity - this.blocksCount);
    const added = Math.min(free, count);
    this.blocksCount += added;
    this.syncCargoVisuals();
    return added;
  }

  unloadBlocks(maxCount) {
    const taken = Math.min(maxCount, this.blocksCount);
    this.blocksCount -= taken;
    this.syncCargoVisuals();
    return taken;
  }

  syncCargoVisuals() {
    const visCount = this.blocksCount <= 0
      ? 0
      : Math.min(MAX_CARGO_VISUALS, Math.ceil((this.blocksCount / this.maxCapacity) * MAX_CARGO_VISUALS));
    for (let i = 0; i < MAX_CARGO_VISUALS; i++) {
      this.cargoMeshes[i].visible = i < visCount;
    }
  }

  syncTransform() {
    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;
  }

  /**
   * Returns nearest interactive handle/zone on the Renault Master van for on-foot player proximity.
   */
  findNearestInteractable(playerPos, isHoldingFuelNozzle = false) {
    const distCenter = Math.hypot(playerPos.x - this.position.x, playerPos.z - this.position.z);
    if (distCenter > 6.5) return null;

    // Priority 1: Hinged Fuel Flap when player is holding a gas station fuel nozzle!
    if (isHoldingFuelNozzle) {
      const fp = this.getFuelCapWorldPos(this._tmpV);
      if (Math.hypot(playerPos.x - fp.x, playerPos.z - fp.z) < 2.8) {
        return { kind: 'TRUCK_FUEL_CAP', label: 'REMPLIR', icon: 'fuel', pos: fp.clone() };
      }
    }

    const candidates = [
      { kind: 'TRUCK_DOOR_L', pos: this.getLeftDoorWorldPos(new THREE.Vector3()), maxD: 2.15 },
      { kind: 'TRUCK_DOOR_R', pos: this.getRightDoorWorldPos(new THREE.Vector3()), maxD: 2.15 },
      { kind: 'VAN_SLIDING_DOOR', pos: this.getSlidingDoorWorldPos(new THREE.Vector3()), maxD: 2.35 },
      { kind: 'VAN_REAR_L', pos: this.getRearLeftDoorWorldPos(new THREE.Vector3()), maxD: 2.35 },
      { kind: 'VAN_REAR_R', pos: this.getRearRightDoorWorldPos(new THREE.Vector3()), maxD: 2.35 }
    ];

    let best = null;
    let bestD = Infinity;
    for (const c of candidates) {
      const d = Math.hypot(playerPos.x - c.pos.x, playerPos.z - c.pos.z);
      if (d < c.maxD && d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  update(dt) {
    // 1. Smoothly animate all 4 articulated door systems + hinged side fuel flap + handbrake!
    const lTarget = this.leftDoorOpen ? -CAB_DOOR_OPEN_RAD : 0;
    const rTarget = this.rightDoorOpen ? CAB_DOOR_OPEN_RAD : 0;
    const rlTarget = this.rearLeftDoorOpen ? -REAR_BARN_OPEN_RAD : 0;  // verified outward -110°!
    const rrTarget = this.rearRightDoorOpen ? REAR_BARN_OPEN_RAD : 0;  // verified outward +110°!
    const fTarget = this.fuelCapOpen ? 1.48 : 0;                       // hinged fuel flap swings outward 85°
    const hbTarget = this.handbrake ? 0.56 : 0.06;

    const blend = Math.min(1, dt * 8.5);
    this.leftDoorAngle += (lTarget - this.leftDoorAngle) * blend;
    this.rightDoorAngle += (rTarget - this.rightDoorAngle) * blend;
    this.rearLeftDoorAngle += (rlTarget - this.rearLeftDoorAngle) * blend;
    this.rearRightDoorAngle += (rrTarget - this.rearRightDoorAngle) * blend;
    this.fuelCapAngle += (fTarget - this.fuelCapAngle) * blend;
    this.handbrakeAngle += (hbTarget - this.handbrakeAngle) * blend;

    this.leftDoorPivot.rotation.y = this.leftDoorAngle;
    this.rightDoorPivot.rotation.y = this.rightDoorAngle;
    this.rearLeftDoorPivot.rotation.y = this.rearLeftDoorAngle;
    this.rearRightDoorPivot.rotation.y = this.rearRightDoorAngle;
    this.fuelCapPivot.rotation.y = this.fuelCapAngle;
    this.handbrakePivot.rotation.x = this.handbrakeAngle;

    // 2-Stage Authentic Right-Side Sliding Cargo Door Kinematics (pop outward 0.09m -> glide backward 1.18m!)
    const slideTarget = this.slidingDoorOpen ? 1.0 : 0.0;
    const slideSpeed = 1.85;
    if (this.slidingProgress < slideTarget) {
      this.slidingProgress = Math.min(slideTarget, this.slidingProgress + dt * slideSpeed);
    } else if (this.slidingProgress > slideTarget) {
      this.slidingProgress = Math.max(slideTarget, this.slidingProgress - dt * slideSpeed);
    }
    const popPhase = Math.min(1, this.slidingProgress / 0.22);
    const glidePhase = Math.max(0, (this.slidingProgress - 0.22) / 0.78);
    // Smooth ease-in-out on track glide
    const easeGlide = glidePhase * glidePhase * (3 - 2 * glidePhase);
    this.slidingDoorGroup.position.set(
      -1.05 - popPhase * SLIDE_OUT_METERS,
      0.56,
      -easeGlide * SLIDE_BACK_METERS
    );

    // 2. Ignition starter crank timer -> springs from START back to ON
    if (this.crankTimer > 0) {
      this.crankTimer = Math.max(0, this.crankTimer - dt);
      if (this.crankTimer === 0 && this.engineRunning) {
        this.ignitionIndex = 2;
      }
    }
    const keyAngles = [0, -0.45, -0.95, -1.45];
    this.ignitionKeyPivot.rotation.z = keyAngles[this.crankTimer > 0 ? 3 : this.ignitionIndex] || 0;

    this.lightLedMat.color.setHex(this.headlightsOn ? 0x4ade80 : 0x334155);
    this._syncHeadlights();

    // 3. Driving Physics (responsive modern Renault Master 2.3 dCi van handling!)
    const targetSteer = this.driverSeated ? this.inputSteer * 0.54 : 0;
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, dt * 8.0);

    const maxFwd = 24.5; // ~88 km/h crisp road cruise
    const maxRev = -8.2;

    if (this.driverSeated && this.engineRunning && this.fuel > 0 && !this.handbrake) {
      if (this.inputThrottle > 0.02) {
        this.speed += this.inputThrottle * 13.0 * dt;
      } else if (this.inputThrottle < -0.02) {
        const brakeRate = this.speed > 0.4 ? 22.0 : 9.0;
        this.speed += this.inputThrottle * brakeRate * dt;
      } else {
        this.speed *= Math.exp(-1.45 * dt);
      }
    } else {
      const drag = this.handbrake ? 11.5 : 2.1;
      this.speed *= Math.exp(-drag * dt);
    }

    this.speed = Math.max(maxRev, Math.min(maxFwd, this.speed));
    if (Math.abs(this.speed) < 0.03 && Math.abs(this.inputThrottle) < 0.02) {
      this.speed = 0;
    }

    // Smooth diesel fuel consumption
    if (this.engineRunning && this.fuel > 0) {
      const burn = (0.075 + Math.abs(this.speed) * 0.048 + Math.abs(this.inputThrottle) * 0.13) * dt;
      this.fuel = Math.max(0, this.fuel - burn);
      if (this.fuel <= 0.01) {
        this.fuel = 0;
        this.engineRunning = false;
        this.ignitionIndex = 2;
      }
    }

    // Ackermann bicycle kinematics + front/rear vehicle collision checks
    if (Math.abs(this.speed) > 0.02) {
      const wheelbase = 3.64;
      const yawRate = (this.speed / wheelbase) * Math.tan(this.steerAngle);
      const nextYaw = this.yaw + yawRate * dt;
      const fwdX = Math.sin(nextYaw);
      const fwdZ = Math.cos(nextYaw);
      const nx = this.position.x + fwdX * this.speed * dt;
      const nz = this.position.z + fwdZ * this.speed * dt;

      const fHit = this.physics.collidesVehicleAt(nx + fwdX * 1.85, nz + fwdZ * 1.85, 1.25);
      const rHit = this.physics.collidesVehicleAt(nx - fwdX * 1.95, nz - fwdZ * 1.95, 1.25);
      if (!fHit && !rHit) {
        this.yaw = nextYaw;
        this.position.x = nx;
        this.position.z = nz;
      } else {
        this.speed *= -0.15;
        this.audio.playDoorClose(true);
      }

      this.wheelSpin += (this.speed / 0.40) * dt;
    }

    // 4. Sync wheels, steering wheel, Speedometer (0..120 km/h) & Fuel Gauge (E..F)
    for (const piv of this.frontWheelPivots) piv.rotation.y = this.steerAngle;
    for (const wm of this.wheelMeshes) wm.rotation.x = this.wheelSpin;

    this.steeringWheelPivot.rotation.z = -this.steerAngle * 3.8;

    // Speedometer needle: 0 km/h = -135° (-2.356 rad left) -> 120 km/h = +135° (+2.356 rad right)
    const kmh = Math.min(120, Math.abs(this.speed) * 3.6);
    const speedFrac = kmh / 120;
    this.speedoNeedlePivot.rotation.z = -2.356 + speedFrac * 4.712;

    // Fuel gauge needle: E (0%) = -2.18 rad (left) -> F (100%) = +2.18 rad (right)
    const fuelFrac = this.fuel / this.maxFuel;
    const fuelNeedleFrac = (this.ignitionIndex === 0 && !this.engineRunning) ? 0 : fuelFrac;
    this.fuelNeedlePivot.rotation.z = -2.18 + fuelNeedleFrac * 4.36;

    // Subtle diesel engine idle vibration
    const vib = this.engineRunning ? Math.sin(this.sceneManager.elapsed * 46) * 0.003 : 0;
    this.group.position.set(this.position.x, this.position.y + vib, this.position.z);
    this.group.rotation.y = this.yaw;

    this.audio.updateDieselEngine(this.engineRunning, this.speed / maxFwd, this.driverSeated ? this.inputThrottle : 0);
  }

  serialize() {
    return {
      x: this.position.x,
      z: this.position.z,
      yaw: this.yaw,
      fuel: this.fuel,
      blocksCount: this.blocksCount,
      leftDoorOpen: this.leftDoorOpen,
      rightDoorOpen: this.rightDoorOpen,
      slidingDoorOpen: this.slidingDoorOpen,
      rearLeftDoorOpen: this.rearLeftDoorOpen,
      rearRightDoorOpen: this.rearRightDoorOpen,
      headlightsOn: this.headlightsOn,
      handbrake: this.handbrake
    };
  }

  deserialize(data) {
    if (!data) return;
    this.position.set(data.x ?? 18, 0, data.z ?? 136);
    this.yaw = data.yaw ?? 0;
    this.fuel = data.fuel ?? 62;
    this.blocksCount = Math.min(this.maxCapacity, data.blocksCount ?? 0);
    this.leftDoorOpen = !!data.leftDoorOpen;
    this.rightDoorOpen = !!data.rightDoorOpen;
    this.slidingDoorOpen = !!data.slidingDoorOpen;
    this.rearLeftDoorOpen = !!data.rearLeftDoorOpen;
    this.rearRightDoorOpen = !!data.rearRightDoorOpen;
    this.headlightsOn = !!data.headlightsOn;
    this.handbrake = data.handbrake !== undefined ? !!data.handbrake : true;
    this.syncTransform();
    this.syncCargoVisuals();
  }
}
