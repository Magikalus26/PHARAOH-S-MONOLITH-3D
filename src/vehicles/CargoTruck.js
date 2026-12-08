import * as THREE from 'three';
import { createBeveledBlockGeometry } from '../engine/PyramidBuilder.js';

const MAX_TRUCK_BLOCKS = 60;
const MAX_BED_VISUALS = 36;
const DOOR_OPEN_RAD = (75 * Math.PI) / 180;
const TAILGATE_OPEN_RAD = Math.PI * 0.5;

const IGNITION_STATES = ['OFF', 'ACC', 'ON', 'START'];

/** Procedural high-contrast analog speedometer dial texture (0..80 km/h) */
function createSpeedoTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#181411';
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#D9A441';
  ctx.lineWidth = 8;
  ctx.stroke();

  // Ticks from 135° to 405° (270° sweep)
  for (let i = 0; i <= 8; i++) {
    const a = ((135 + i * (270 / 8)) * Math.PI) / 180;
    const x0 = 128 + Math.cos(a) * 86;
    const y0 = 128 + Math.sin(a) * 86;
    const x1 = 128 + Math.cos(a) * 108;
    const y1 = 128 + Math.sin(a) * 108;
    ctx.strokeStyle = i >= 7 ? '#EF4444' : '#F8E6BE';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    const tx = 128 + Math.cos(a) * 66;
    const ty = 128 + Math.sin(a) * 66 + 6;
    ctx.fillStyle = '#F6E5BE';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(i * 10), tx, ty);
  }

  ctx.fillStyle = '#E5B454';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KM/H', 128, 198);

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

  ctx.fillStyle = '#181411';
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#D9A441';
  ctx.lineWidth = 8;
  ctx.stroke();

  // Arc colored band (red reserve on left E, green/gold full on right F)
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#EF4444';
  ctx.beginPath();
  ctx.arc(128, 128, 95, (145 * Math.PI) / 180, (195 * Math.PI) / 180);
  ctx.stroke();

  ctx.strokeStyle = '#F6E5BE';
  ctx.beginPath();
  ctx.arc(128, 128, 95, (195 * Math.PI) / 180, (395 * Math.PI) / 180);
  ctx.stroke();

  for (let i = 0; i <= 4; i++) {
    const a = ((145 + i * (250 / 4)) * Math.PI) / 180;
    ctx.strokeStyle = i === 0 ? '#EF4444' : '#F8E6BE';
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
  ctx.fillStyle = '#E5B454';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('FUEL', 128, 198);
  ctx.fillText('1/2', 128, 66);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CargoTruck {
  constructor(sceneManager, physics, audio) {
    this.sceneManager = sceneManager;
    this.scene = sceneManager.scene;
    this.physics = physics;
    this.audio = audio;

    // World transform (local +Z = front of truck; yaw = 0 faces South +Z down desert road toward Village)
    this.position = new THREE.Vector3(18, 0, 136);
    this.yaw = 0;
    this.speed = 0;         // m/s signed (+ forward, - reverse)
    this.steerAngle = 0;    // radians [-0.52, +0.52]
    this.wheelSpin = 0;

    // Articulated doors & tailgate
    this.leftDoorOpen = false;
    this.rightDoorOpen = false;
    this.tailgateOpen = false;
    this.fuelCapOpen = false;
    this.leftDoorAngle = 0;
    this.rightDoorAngle = 0;
    this.tailgateAngle = 0;
    this.fuelCapAngle = 0;

    // Diegetic cockpit state
    this.driverSeated = false;
    this.ignitionIndex = 0;  // 0: OFF, 1: ACC, 2: ON, 3: START (auto-springs back to ON with engineRunning=true)
    this.engineRunning = false;
    this.crankTimer = 0;
    this.handbrake = true;
    this.handbrakeAngle = 0.55;
    this.headlightsOn = false;
    this.locked = false;

    // Fuel & Cargo Bed
    this.fuel = 62;          // Start at ~62% so player notices gauge drop & can refuel at Station-Essence!
    this.maxFuel = 100;
    this.blocksCount = 0;
    this.maxCapacity = MAX_TRUCK_BLOCKS;

    // Driving input state (from touch pedals/steering or keyboard)
    this.inputThrottle = 0;  // -1..+1
    this.inputSteer = 0;     // -1 (right) .. +1 (left)

    // Visual handles
    this.frontWheelPivots = [];
    this.wheelMeshes = [];
    this.bedCargoMeshes = [];
    this.headlightSpotL = null;
    this.headlightSpotR = null;

    this._tmpV = new THREE.Vector3();
    this._tmpV2 = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);

    this._buildTruckMesh();
    this.syncTransform();
    this.syncCargoVisuals();
  }

  _buildTruckMesh() {
    const g = new THREE.Group();
    g.name = 'DesertExpeditionCargoTruck';

    const wood = this.sceneManager.woodMaterial;
    const bronze = this.sceneManager.bronzeMaterial;
    const gold = this.sceneManager.goldMaterial;

    // Stylized Fortnite-PBR Desert Expedition Ochre-Terracotta & Slate Metallic Paint
    const paintBodyMat = new THREE.MeshStandardMaterial({
      color: 0xc97b36,
      roughness: 0.42,
      metalness: 0.28
    });
    const paintAccentMat = new THREE.MeshStandardMaterial({
      color: 0x3b4d42, // rugged desert olive expedition trim
      roughness: 0.52,
      metalness: 0.22
    });
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x262320,
      roughness: 0.72,
      metalness: 0.48
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd8d2c5,
      roughness: 0.22,
      metalness: 0.85
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x1d1c1b,
      roughness: 0.92,
      metalness: 0.05
    });
    const seatMat = new THREE.MeshStandardMaterial({
      color: 0x5c361d,
      roughness: 0.82
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x9bd6f0,
      roughness: 0.08,
      metalness: 0.25,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide
    });
    const dashMat = new THREE.MeshStandardMaterial({
      color: 0x2a241f,
      roughness: 0.76,
      metalness: 0.15
    });

    // =========================================================================
    // 1. HEAVY LADDER CHASSIS, BUMPERS & 6 EXPEDITION WHEELS
    // =========================================================================
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 6.4), chassisMat);
    frameL.position.set(0.68, 0.62, -0.2);
    frameL.castShadow = true;
    g.add(frameL);

    const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 6.4), chassisMat);
    frameR.position.set(-0.68, 0.62, -0.2);
    frameR.castShadow = true;
    g.add(frameR);

    // Front steel bullbar bumper & rear bumper
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.34, 0.34), chassisMat);
    frontBumper.position.set(0, 0.68, 3.06);
    frontBumper.castShadow = true;
    g.add(frontBumper);

    const bullBar = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.045, 6, 12, Math.PI), chromeMat);
    bullBar.position.set(0, 0.88, 3.20);
    g.add(bullBar);

    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.26, 0.24), chassisMat);
    rearBumper.position.set(0, 0.66, -3.52);
    g.add(rearBumper);

    // 6 Heavy Off-Road Wheels (Front steering pair + Dual rear tandem axles)
    const wheelGeo = new THREE.CylinderGeometry(0.50, 0.50, 0.38, 16);
    wheelGeo.rotateZ(Math.PI * 0.5);
    const rimGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.41, 10);
    rimGeo.rotateZ(Math.PI * 0.5);
    const lugGeo = new THREE.BoxGeometry(0.42, 0.08, 0.34);

    const addWheel = (wx, wz, isFront) => {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wx, 0.50, wz);

      const spinGroup = new THREE.Group();
      const tire = new THREE.Mesh(wheelGeo, tireMat);
      tire.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, chromeMat);
      const lug = new THREE.Mesh(lugGeo, bronze);
      spinGroup.add(tire, rim, lug);

      steerPivot.add(spinGroup);
      g.add(steerPivot);
      this.wheelMeshes.push(spinGroup);
      if (isFront) this.frontWheelPivots.push(steerPivot);
    };

    addWheel(1.16, 2.02, true);
    addWheel(-1.16, 2.02, true);
    addWheel(1.16, -1.55, false);
    addWheel(-1.16, -1.55, false);
    addWheel(1.16, -2.68, false);
    addWheel(-1.16, -2.68, false);

    // =========================================================================
    // 2. ENGINE HOOD, RADIATOR GRILLE & FUNCTIONAL HEADLIGHTS
    // =========================================================================
    const hood = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.82, 1.48), paintBodyMat);
    hood.position.set(0, 1.30, 2.24);
    hood.castShadow = true;
    hood.receiveShadow = true;
    g.add(hood);

    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 1.42), paintAccentMat);
    hoodStripe.position.set(0, 1.72, 2.24);
    g.add(hoodStripe);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.58, 0.08), chromeMat);
    grille.position.set(0, 1.24, 2.98);
    g.add(grille);

    for (let i = -2; i <= 2; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.04, 0.10), chassisMat);
      slat.position.set(0, 1.24 + i * 0.10, 2.99);
      g.add(slat);
    }

    // Headlight housings + emissive lenses + 2 functional SpotLights
    this.headlightLensMat = new THREE.MeshStandardMaterial({
      color: 0xfff4cc,
      emissive: 0xffe49a,
      emissiveIntensity: 0.1,
      roughness: 0.15
    });
    const lensGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12);
    lensGeo.rotateX(Math.PI * 0.5);
    for (const sx of [0.84, -0.84]) {
      const lens = new THREE.Mesh(lensGeo, this.headlightLensMat);
      lens.position.set(sx, 1.24, 2.99);
      g.add(lens);
    }

    // Dual front headlight SpotLights (toggled by physical dashboard switch)
    this.headlightTarget = new THREE.Object3D();
    this.headlightTarget.position.set(0, 0.4, 26);
    g.add(this.headlightTarget);

    this.headlightSpotL = new THREE.SpotLight(0xfff1c4, 0, 52, Math.PI * 0.24, 0.45, 1.2);
    this.headlightSpotL.position.set(0.84, 1.26, 3.05);
    this.headlightSpotL.target = this.headlightTarget;
    g.add(this.headlightSpotL);

    this.headlightSpotR = new THREE.SpotLight(0xfff1c4, 0, 52, Math.PI * 0.24, 0.45, 1.2);
    this.headlightSpotR.position.set(-0.84, 1.26, 3.05);
    this.headlightSpotR.target = this.headlightTarget;
    g.add(this.headlightSpotR);

    // Tail brake/running lights
    this.tailLightMat = new THREE.MeshStandardMaterial({
      color: 0xcc2211,
      emissive: 0xff2200,
      emissiveIntensity: 0.2,
      roughness: 0.3
    });
    for (const sx of [0.95, -0.95]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.08), this.tailLightMat);
      tl.position.set(sx, 0.84, -3.50);
      g.add(tl);
    }

    // =========================================================================
    // 3. OPEN-FRAME WALKABLE CAB SHELL (FLOOR, ROOF, BACK WALL, WINDSHIELD, PILLARS)
    // =========================================================================
    // Cab floor pan (z from 0.18 to 1.54)
    const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.12, 1.44), chassisMat);
    cabFloor.position.set(0, 0.84, 0.86);
    g.add(cabFloor);

    // Side running-board entry steps
    for (const sx of [1.24, -1.24]) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 1.22), chassisMat);
      step.position.set(sx, 0.48, 0.86);
      g.add(step);
    }

    // Cab rear bulkhead wall (with rear cabin window looking into cargo bed!)
    const rearLower = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.92, 0.12), paintBodyMat);
    rearLower.position.set(0, 1.32, 0.16);
    rearLower.castShadow = true;
    g.add(rearLower);

    const rearHeader = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.24, 0.12), paintBodyMat);
    rearHeader.position.set(0, 2.48, 0.16);
    g.add(rearHeader);

    for (const sx of [0.96, -0.96]) {
      const rearPost = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.64, 0.12), paintBodyMat);
      rearPost.position.set(sx, 2.08, 0.16);
      g.add(rearPost);
    }
    const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.62), glassMat);
    rearGlass.position.set(0, 2.08, 0.16);
    g.add(rearGlass);

    // Front A-pillars & windshield frame
    for (const sx of [1.10, -1.10]) {
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.98, 0.12), paintBodyMat);
      aPillar.position.set(sx, 2.12, 1.50);
      aPillar.rotation.x = -0.14;
      aPillar.castShadow = true;
      g.add(aPillar);
    }
    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(2.12, 0.86), glassMat);
    windshield.position.set(0, 2.10, 1.52);
    windshield.rotation.x = -0.14;
    g.add(windshield);

    // Cab roof with amber expedition clearance beacons
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.14, 1.48), paintBodyMat);
    cabRoof.position.set(0, 2.60, 0.82);
    cabRoof.castShadow = true;
    g.add(cabRoof);

    const amberMat = new THREE.MeshStandardMaterial({
      color: 0xffb020,
      emissive: 0xff8800,
      emissiveIntensity: 0.65
    });
    for (const sx of [-0.65, 0, 0.65]) {
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.10), amberMat);
      beacon.position.set(sx, 2.70, 1.48);
      g.add(beacon);
    }

    // =========================================================================
    // 4. ARTICULATED HINGED LEFT & RIGHT CAB DOORS (0° -> 75° ON EXACT HINGE PIVOTS)
    // =========================================================================
    const buildCabDoor = (isLeft) => {
      const sx = isLeft ? 1.15 : -1.15;
      const pivot = new THREE.Group();
      pivot.position.set(sx, 0.90, 1.48); // Exact front A-pillar hinge pivot!

      // Lower steel door skin extending backward along -Z from hinge (width 1.24m)
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.84, 1.24), paintBodyMat);
      lower.position.set(0, 0.42, -0.62);
      lower.castShadow = true;
      pivot.add(lower);

      // Olive accent stripe
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.14, 1.20), paintAccentMat);
      stripe.position.set(0, 0.48, -0.62);
      pivot.add(stripe);

      // Door window frame (top rail + rear post + glass)
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.10, 1.24), paintBodyMat);
      topRail.position.set(0, 1.60, -0.62);
      pivot.add(topRail);

      const bPost = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.78, 0.10), paintBodyMat);
      bPost.position.set(0, 1.22, -1.19);
      pivot.add(bPost);

      const dGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.70), glassMat);
      dGlass.rotation.y = Math.PI * 0.5;
      dGlass.position.set(0, 1.20, -0.60);
      pivot.add(dGlass);

      // Side mirror arm & mirror glass
      const sign = isLeft ? 1 : -1;
      const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.04), chassisMat);
      mirrorArm.position.set(sign * 0.14, 1.12, -0.14);
      pivot.add(mirrorArm);

      const mirrorHead = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.16), chassisMat);
      mirrorHead.position.set(sign * 0.26, 1.12, -0.14);
      pivot.add(mirrorHead);

      // Exterior & Interior physical chrome door handles (interactive targets!)
      const extHandle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.22), chromeMat);
      extHandle.position.set(sign * 0.08, 0.68, -0.96);
      pivot.add(extHandle);

      const intHandle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.20), chromeMat);
      intHandle.position.set(-sign * 0.07, 0.66, -0.82);
      pivot.add(intHandle);

      g.add(pivot);
      return { pivot, extHandle, intHandle };
    };

    const leftDoor = buildCabDoor(true);
    const rightDoor = buildCabDoor(false);
    this.leftDoorPivot = leftDoor.pivot;
    this.rightDoorPivot = rightDoor.pivot;
    this.leftHandleObj = leftDoor.extHandle;
    this.rightHandleObj = rightDoor.extHandle;

    // =========================================================================
    // 5. 100% DIEGETIC COCKPIT INTERIOR (SEATS, STEERING, GAUGES, KEY, HANDBRAKE, SWITCH)
    // =========================================================================
    // Driver & passenger leather seats (driver at x = +0.56, facing +Z)
    for (const sx of [0.56, -0.56]) {
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 0.62), seatMat);
      cushion.position.set(sx, 1.16, 0.66);
      g.add(cushion);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.16), seatMat);
      back.position.set(sx, 1.58, 0.36);
      back.rotation.x = -0.12;
      g.add(back);
    }

    // Sculpted Dashboard Console
    const dash = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.44, 0.46), dashMat);
    dash.position.set(0, 1.46, 1.36);
    g.add(dash);

    const gaugeHood = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.30, 0.24), dashMat);
    gaugeHood.position.set(0.56, 1.76, 1.38);
    g.add(gaugeHood);

    // Steering Column & Rotating Steering Wheel (Driver side: x = +0.56)
    const colShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.42, 8), chassisMat);
    colShaft.rotation.x = Math.PI * 0.38;
    colShaft.position.set(0.56, 1.48, 1.16);
    g.add(colShaft);

    this.steeringWheelPivot = new THREE.Group();
    this.steeringWheelPivot.position.set(0.56, 1.56, 1.00);
    this.steeringWheelPivot.rotation.x = -0.44; // angled naturally toward driver eyes

    const swRim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 22), chassisMat);
    const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.036, 10), bronze);
    swHub.rotation.x = Math.PI * 0.5;
    const swSpokeH = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.028, 0.020), chromeMat);
    const swSpokeV = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.19, 0.020), chromeMat);
    swSpokeV.position.y = -0.09;
    this.steeringWheelPivot.add(swRim, swHub, swSpokeH, swSpokeV);
    g.add(this.steeringWheelPivot);

    // Analog Speedometer (left dial at x = +0.69, facing driver -Z)
    const dialGeo = new THREE.CircleGeometry(0.105, 22);
    const speedoMat = new THREE.MeshBasicMaterial({ map: createSpeedoTexture() });
    const speedoFace = new THREE.Mesh(dialGeo, speedoMat);
    speedoFace.rotation.y = Math.PI; // faces -Z toward driver
    speedoFace.position.set(0.69, 1.75, 1.255);
    g.add(speedoFace);

    this.speedoNeedlePivot = new THREE.Group();
    this.speedoNeedlePivot.position.set(0.69, 1.75, 1.248);
    const needleMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const sNeedle = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.082, 0.008), needleMat);
    sNeedle.position.y = 0.034;
    this.speedoNeedlePivot.add(sNeedle);
    g.add(this.speedoNeedlePivot);

    // Analog Fuel Gauge (right dial at x = +0.43, facing driver -Z)
    const fuelMat = new THREE.MeshBasicMaterial({ map: createFuelGaugeTexture() });
    const fuelFace = new THREE.Mesh(dialGeo, fuelMat);
    fuelFace.rotation.y = Math.PI;
    fuelFace.position.set(0.43, 1.75, 1.255);
    g.add(fuelFace);

    this.fuelNeedlePivot = new THREE.Group();
    this.fuelNeedlePivot.position.set(0.43, 1.75, 1.248);
    const fNeedle = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.078, 0.008), needleMat);
    fNeedle.position.y = 0.032;
    this.fuelNeedlePivot.add(fNeedle);
    g.add(this.fuelNeedlePivot);

    // Physical Ignition Key Switch on steering column (OFF -> ACC -> ON -> START)
    const ignHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.05, 10), chromeMat);
    ignHousing.rotation.x = Math.PI * 0.5;
    ignHousing.position.set(0.28, 1.56, 1.15);
    g.add(ignHousing);

    this.ignitionKeyPivot = new THREE.Group();
    this.ignitionKeyPivot.position.set(0.28, 1.56, 1.12);
    const keyBow = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.036, 0.014), gold);
    keyBow.position.z = -0.025;
    this.ignitionKeyPivot.add(keyBow);
    g.add(this.ignitionKeyPivot);

    // Physical Headlight Rocker Switch + glowing green dash indicator
    this.lightSwitchPivot = new THREE.Group();
    this.lightSwitchPivot.position.set(0.14, 1.68, 1.16);
    const swBase = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.04), chassisMat);
    this.lightLedMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
    const swLed = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.022, 0.05), this.lightLedMat);
    swLed.position.y = 0.02;
    this.lightSwitchPivot.add(swBase, swLed);
    g.add(this.lightSwitchPivot);

    // Physical Handbrake Lever between seats (x = 0.08, z = 0.78)
    const hbBase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.34), chassisMat);
    hbBase.position.set(0.06, 0.96, 0.76);
    g.add(hbBase);

    this.handbrakePivot = new THREE.Group();
    this.handbrakePivot.position.set(0.06, 1.00, 0.86);
    const hbArm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.44, 8), chromeMat);
    hbArm.rotation.x = Math.PI * 0.5;
    hbArm.position.z = -0.22;
    const hbGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.030, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.6 }));
    hbGrip.rotation.x = Math.PI * 0.5;
    hbGrip.position.z = -0.44;
    this.handbrakePivot.add(hbArm, hbGrip);
    g.add(this.handbrakePivot);

    // =========================================================================
    // 6. SIDE FUEL TANK & ARTICULATED FUEL CAP (LEFT FLANK AT x = +1.18, z = -0.58)
    // =========================================================================
    const fuelTank = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.18, 12), chassisMat);
    fuelTank.rotation.x = Math.PI * 0.5;
    fuelTank.position.set(0.98, 0.72, -0.58);
    g.add(fuelTank);

    const fuelNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.22, 10), chromeMat);
    fuelNeck.rotation.z = -Math.PI * 0.38;
    fuelNeck.position.set(1.18, 0.90, -0.58);
    g.add(fuelNeck);

    this.fuelCapPivot = new THREE.Group();
    this.fuelCapPivot.position.set(1.24, 0.98, -0.52);
    const capDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.04, 10), gold);
    capDisc.rotation.z = Math.PI * 0.5;
    capDisc.position.set(0.02, -0.04, -0.06);
    this.fuelCapPivot.add(capDisc);
    g.add(this.fuelCapPivot);

    // =========================================================================
    // 7. WOOD-AND-STEEL CARGO BED (60 BLOCKS) + ARTICULATED 90° REAR TAILGATE
    // =========================================================================
    // Bed floor (z from -3.45 to -0.02)
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.14, 3.46), wood);
    bedFloor.position.set(0, 0.92, -1.72);
    bedFloor.castShadow = true;
    bedFloor.receiveShadow = true;
    g.add(bedFloor);

    // Front headboard & left/right cargo bed walls with wooden stake rails
    const headBoard = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.88, 0.12), paintBodyMat);
    headBoard.position.set(0, 1.38, -0.04);
    headBoard.castShadow = true;
    g.add(headBoard);

    for (const sx of [1.14, -1.14]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.72, 3.46), paintBodyMat);
      sideWall.position.set(sx, 1.30, -1.72);
      sideWall.castShadow = true;
      sideWall.receiveShadow = true;
      g.add(sideWall);

      const topWoodRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 3.44), wood);
      topWoodRail.position.set(sx, 1.82, -1.72);
      g.add(topWoodRail);

      for (const sz of [-0.35, -1.35, -2.35, -3.28]) {
        const stake = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.98, 0.10), bronze);
        stake.position.set(sx, 1.44, sz);
        g.add(stake);
      }
    }

    // Articulated Rear Tailgate (exact bottom hinge pivot at y = 0.92, z = -3.44 -> opens 90° downward!)
    this.tailgatePivot = new THREE.Group();
    this.tailgatePivot.position.set(0, 0.94, -3.44);

    const tgPanel = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.78, 0.10), paintBodyMat);
    tgPanel.position.set(0, 0.39, 0);
    tgPanel.castShadow = true;
    tgPanel.receiveShadow = true;
    this.tailgatePivot.add(tgPanel);

    const tgTrim = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.14, 0.12), paintAccentMat);
    tgTrim.position.set(0, 0.42, -0.01);
    this.tailgatePivot.add(tgTrim);

    // Physical rear tailgate chrome latch handle
    this.tailgateHandleObj = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.08), chromeMat);
    this.tailgateHandleObj.position.set(0, 0.66, -0.08);
    this.tailgatePivot.add(this.tailgateHandleObj);

    g.add(this.tailgatePivot);

    // Visual carved sand-yellow limestone cargo stack inside the truck bed (up to 36 visible blocks = 60 cap)
    const bedBlockGeo = createBeveledBlockGeometry(0.62, 0.06);
    const carvedMat = this.sceneManager.carvedStoneMaterial;
    for (let i = 0; i < MAX_BED_VISUALS; i++) {
      const layer = Math.floor(i / 12);
      const rem = i % 12;
      const col = rem % 3;
      const row = Math.floor(rem / 3);
      const bm = new THREE.Mesh(bedBlockGeo, carvedMat);
      bm.position.set(
        (col - 1) * 0.68,
        1.30 + layer * 0.63,
        -0.56 - row * 0.74
      );
      bm.castShadow = true;
      bm.receiveShadow = true;
      bm.visible = false;
      g.add(bm);
      this.bedCargoMeshes.push(bm);
    }

    this.group = g;
    this.scene.add(g);
  }

  /** Transform a truck-local point into world space */
  localToWorld(lx, ly, lz, out = new THREE.Vector3()) {
    out.set(lx, ly, lz);
    out.applyAxisAngle(this._up, this.yaw);
    out.add(this.position);
    return out;
  }

  getLeftDoorWorldPos(out = new THREE.Vector3()) {
    return this.localToWorld(1.38, 1.35, 0.78, out);
  }

  getRightDoorWorldPos(out = new THREE.Vector3()) {
    return this.localToWorld(-1.38, 1.35, 0.78, out);
  }

  getTailgateWorldPos(out = new THREE.Vector3()) {
    return this.localToWorld(0, 1.30, -3.65, out);
  }

  getCargoBedWorldPos(out = new THREE.Vector3()) {
    return this.localToWorld(0, 1.55, -1.85, out);
  }

  getFuelCapWorldPos(out = new THREE.Vector3()) {
    return this.localToWorld(1.26, 0.96, -0.58, out);
  }

  getDriverEyeWorldPos(out = new THREE.Vector3()) {
    return this.localToWorld(0.56, 2.02, 0.44, out);
  }

  getExitWorldPos(out = new THREE.Vector3()) {
    // Exit on whichever side has an open door (default left driver side)
    const side = this.leftDoorOpen || !this.rightDoorOpen ? 1.98 : -1.98;
    return this.localToWorld(side, 0, 0.85, out);
  }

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

  toggleTailgate() {
    this.tailgateOpen = !this.tailgateOpen;
    if (this.tailgateOpen) this.audio.playDoorOpen(true);
    else this.audio.playDoorClose(true);
    return this.tailgateOpen;
  }

  setFuelCapOpen(open) {
    if (this.fuelCapOpen !== open) {
      this.fuelCapOpen = open;
      this.audio.playLightSwitch(open);
    }
  }

  /** Cycle physical ignition key: OFF -> ACC -> ON -> START (starts diesel engine!) -> OFF */
  cycleIgnition() {
    if (this.engineRunning) {
      this.ignitionIndex = 0; // OFF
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
        this.ignitionIndex = 2; // stays ON, no fuel!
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
    const intensity = active ? 28 : 0;
    if (this.headlightSpotL) this.headlightSpotL.intensity = intensity;
    if (this.headlightSpotR) this.headlightSpotR.intensity = intensity;
    this.headlightLensMat.emissiveIntensity = active ? 1.8 : 0.1;
    this.tailLightMat.emissiveIntensity = active ? 1.2 : 0.2;
  }

  honkAndFlash() {
    this.audio.playTruckHorn();
    this.locked = !this.locked;
    this.headlightLensMat.emissiveIntensity = 2.5;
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
      : Math.min(MAX_BED_VISUALS, Math.ceil((this.blocksCount / this.maxCapacity) * MAX_BED_VISUALS));
    for (let i = 0; i < MAX_BED_VISUALS; i++) {
      this.bedCargoMeshes[i].visible = i < visCount;
    }
  }

  syncTransform() {
    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;
  }

  /**
   * Returns nearest interactive handle/zone on the truck for on-foot player proximity.
   */
  findNearestInteractable(playerPos, isHoldingFuelNozzle = false) {
    const distCenter = Math.hypot(playerPos.x - this.position.x, playerPos.z - this.position.z);
    if (distCenter > 6.5) return null;

    // Priority: Fuel Cap when player is holding a gas station nozzle!
    if (isHoldingFuelNozzle) {
      const fp = this.getFuelCapWorldPos(this._tmpV);
      if (Math.hypot(playerPos.x - fp.x, playerPos.z - fp.z) < 2.8) {
        return { kind: 'TRUCK_FUEL_CAP', label: 'REMPLIR', icon: 'fuel', pos: fp.clone() };
      }
    }

    const candidates = [
      { kind: 'TRUCK_DOOR_L', pos: this.getLeftDoorWorldPos(new THREE.Vector3()), maxD: 2.35 },
      { kind: 'TRUCK_DOOR_R', pos: this.getRightDoorWorldPos(new THREE.Vector3()), maxD: 2.35 },
      { kind: 'TRUCK_TAILGATE', pos: this.getTailgateWorldPos(new THREE.Vector3()), maxD: 2.85 }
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
    // 1. Smoothly animate articulated left/right doors, tailgate, fuel cap, and handbrake
    const lTarget = this.leftDoorOpen ? -DOOR_OPEN_RAD : 0;
    const rTarget = this.rightDoorOpen ? DOOR_OPEN_RAD : 0;
    const tTarget = this.tailgateOpen ? -TAILGATE_OPEN_RAD : 0;
    const fTarget = this.fuelCapOpen ? 1.35 : 0;
    const hbTarget = this.handbrake ? 0.58 : 0.08;

    const blend = Math.min(1, dt * 8.5);
    this.leftDoorAngle += (lTarget - this.leftDoorAngle) * blend;
    this.rightDoorAngle += (rTarget - this.rightDoorAngle) * blend;
    this.tailgateAngle += (tTarget - this.tailgateAngle) * blend;
    this.fuelCapAngle += (fTarget - this.fuelCapAngle) * blend;
    this.handbrakeAngle += (hbTarget - this.handbrakeAngle) * blend;

    this.leftDoorPivot.rotation.y = this.leftDoorAngle;
    this.rightDoorPivot.rotation.y = this.rightDoorAngle;
    this.tailgatePivot.rotation.x = this.tailgateAngle;
    this.fuelCapPivot.rotation.y = this.fuelCapAngle;
    this.handbrakePivot.rotation.x = this.handbrakeAngle;

    // 2. Ignition starter crank timer -> springs from START back to ON
    if (this.crankTimer > 0) {
      this.crankTimer = Math.max(0, this.crankTimer - dt);
      if (this.crankTimer === 0 && this.engineRunning) {
        this.ignitionIndex = 2; // ON
      }
    }
    const keyAngles = [0, -0.45, -0.95, -1.45];
    this.ignitionKeyPivot.rotation.z = keyAngles[this.crankTimer > 0 ? 3 : this.ignitionIndex] || 0;

    // Headlight indicator LED
    this.lightLedMat.color.setHex(this.headlightsOn ? 0x4ade80 : 0x334155);
    this._syncHeadlights();

    // 3. Driving Physics (only accelerates when driver seated + engine running + handbrake off + fuel > 0)
    const targetSteer = this.driverSeated ? this.inputSteer * 0.52 : 0;
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, dt * 7.5);

    const maxFwd = 19.5; // ~70 km/h
    const maxRev = -7.5;

    if (this.driverSeated && this.engineRunning && this.fuel > 0 && !this.handbrake) {
      if (this.inputThrottle > 0.02) {
        this.speed += this.inputThrottle * 11.5 * dt;
      } else if (this.inputThrottle < -0.02) {
        // Braking if moving forward, reverse gear if stopped/reversing
        const brakeRate = this.speed > 0.4 ? 20.0 : 8.5;
        this.speed += this.inputThrottle * brakeRate * dt;
      } else {
        // Natural rolling resistance
        this.speed *= Math.exp(-1.55 * dt);
      }
    } else {
      // Strong braking when handbrake engaged or engine off
      const drag = this.handbrake ? 11.0 : 2.2;
      this.speed *= Math.exp(-drag * dt);
    }

    this.speed = Math.max(maxRev, Math.min(maxFwd, this.speed));
    if (Math.abs(this.speed) < 0.03 && Math.abs(this.inputThrottle) < 0.02) {
      this.speed = 0;
    }

    // Consume fuel smoothly while engine runs (more under throttle, noticeable during village round-trips!)
    if (this.engineRunning && this.fuel > 0) {
      const burn = (0.08 + Math.abs(this.speed) * 0.055 + Math.abs(this.inputThrottle) * 0.14) * dt;
      this.fuel = Math.max(0, this.fuel - burn);
      if (this.fuel <= 0.01) {
        this.fuel = 0;
        this.engineRunning = false;
        this.ignitionIndex = 2;
      }
    }

    // Integrate Ackermann bicycle steering kinematics + collision check
    if (Math.abs(this.speed) > 0.02) {
      const wheelbase = 4.1;
      const yawRate = (this.speed / wheelbase) * Math.tan(this.steerAngle);
      const nextYaw = this.yaw + yawRate * dt;
      const fwdX = Math.sin(nextYaw);
      const fwdZ = Math.cos(nextYaw);
      const nx = this.position.x + fwdX * this.speed * dt;
      const nz = this.position.z + fwdZ * this.speed * dt;

      // Check both front & rear bounding circles against pyramid, quarry, and village walls
      const fHit = this.physics.collidesVehicleAt(nx + fwdX * 1.9, nz + fwdZ * 1.9, 1.35);
      const rHit = this.physics.collidesVehicleAt(nx - fwdX * 2.1, nz - fwdZ * 2.1, 1.35);
      if (!fHit && !rHit) {
        this.yaw = nextYaw;
        this.position.x = nx;
        this.position.z = nz;
      } else {
        this.speed *= -0.15;
        this.audio.playDoorClose(true);
      }

      this.wheelSpin += (this.speed / 0.50) * dt;
    }

    // 4. Sync physical wheels, steering wheel, speedometer needle & fuel gauge needle!
    for (const piv of this.frontWheelPivots) piv.rotation.y = this.steerAngle;
    for (const wm of this.wheelMeshes) wm.rotation.x = this.wheelSpin;

    // Steering wheel rotates cleanly with steering angle
    this.steeringWheelPivot.rotation.z = -this.steerAngle * 3.8;

    // Speedometer needle: 0 km/h = -135° (-2.356 rad left) -> 80 km/h = +135° (+2.356 rad right)
    const kmh = Math.min(80, Math.abs(this.speed) * 3.6);
    const speedFrac = kmh / 80;
    this.speedoNeedlePivot.rotation.z = -2.356 + speedFrac * 4.712;

    // Fuel gauge needle: E (0%) = -2.18 rad (left) -> F (100%) = +2.18 rad (right)
    const fuelFrac = this.fuel / this.maxFuel;
    const fuelNeedleFrac = (this.ignitionIndex === 0 && !this.engineRunning) ? 0 : fuelFrac;
    this.fuelNeedlePivot.rotation.z = -2.18 + fuelNeedleFrac * 4.36;

    // Engine idle vibration + diesel audio synthesis
    const vib = this.engineRunning ? Math.sin(this.sceneManager.elapsed * 42) * 0.004 : 0;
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
      tailgateOpen: this.tailgateOpen,
      headlightsOn: this.headlightsOn,
      handbrake: this.handbrake
    };
  }

  deserialize(data) {
    if (!data) return;
    this.position.set(data.x ?? 18, 0, data.z ?? 136);
    this.yaw = data.yaw ?? 0;
    this.fuel = data.fuel ?? 62;
    this.blocksCount = data.blocksCount ?? 0;
    this.leftDoorOpen = !!data.leftDoorOpen;
    this.rightDoorOpen = !!data.rightDoorOpen;
    this.tailgateOpen = !!data.tailgateOpen;
    this.headlightsOn = !!data.headlightsOn;
    this.handbrake = data.handbrake !== undefined ? !!data.handbrake : true;
    this.syncTransform();
    this.syncCargoVisuals();
  }
}
