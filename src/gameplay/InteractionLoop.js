import * as THREE from 'three';
import { BLOCK_SIZE, PYRAMID_LAYERS, createBeveledBlockGeometry } from '../engine/PyramidBuilder.js';
import { FUEL_TYPES } from '../world/VillageBuilder.js';

const BASE_RAYCAST_RANGE = 8.5;
const VACUUM_RAYCAST_RANGE = 13.0;
const ANIM_DURATION = 0.28;

function easeOutCubic(t) {
  const u = 1 - Math.max(0, Math.min(1, t));
  return 1 - u * u * u;
}

export class InteractionLoop {
  constructor({ sceneManager, pyramidBuilder, physics, autoCarver, truck, village, audio, gameState, callbacks }) {
    this.sceneManager = sceneManager;
    this.scene = sceneManager.scene;
    this.camera = sceneManager.camera;
    this.pyramid = pyramidBuilder;
    this.physics = physics;
    this.autoCarver = autoCarver;
    this.truck = truck;
    this.village = village;
    this.audio = audio;
    this.state = gameState;
    this.callbacks = callbacks;

    // Input state
    this.keys = new Set();
    this.joyActive = false;
    this.joyId = null;
    this.joyOrigin = { x: 0, y: 0 };
    this.joyVec = { x: 0, y: 0 };

    // Touch driving pedals (when seated in truck)
    this.pedalGas = false;
    this.pedalBrake = false;
    this.driverLookYaw = 0;   // free head look inside cab relative to truck forward
    this.driverLookPitch = -0.14;

    this.lookTouchId = null;
    this.lookLast = { x: 0, y: 0 };
    this.mouseDragging = false;

    this.actionHeld = false;
    this.actionCooldown = 0;
    this.placeMode = 'PLACE';     // 'PLACE' | 'REMOVE'
    this.vacuumMode = 'SUCTION';  // 'SUCTION' | 'SPIT'
    this.wantsJump = false;

    // Gas Station active refueling state
    this.activePump = null;
    this.selectedFuelId = 'gazole'; // 'gazole' | 'sans_plomb' | 'ecolo'

    // Multi-phase Pickaxe & Tool Procedural Animation state
    this.pickAnim = {
      phase: 'idle', // 'idle' | 'windup' | 'strike' | 'hitstop' | 'recover'
      t: 0,
      pendingImpact: null
    };
    this.handReachT = 0;
    this.vacRecoilT = 0;
    this.keyJingleT = 0;
    this.drillSpin = 0;
    this.drillVibe = 0;
    this.vacSpin = 0;
    this.vacVortexUniforms = { uTime: { value: 0 }, uIntensity: { value: 0 } };

    // Smooth 0.3s sled attach lerp state
    this.sledAttachLerp = {
      active: false,
      t: 0,
      startPos: new THREE.Vector3(),
      targetPos: new THREE.Vector3(),
      startYaw: 0,
      targetYaw: 0
    };

    // Active animated flying blocks
    this.flyingBlocks = [];
    this._flyGeoCarved = createBeveledBlockGeometry(BLOCK_SIZE * 0.96, 0.12);
    this._flyGeoRough = new THREE.DodecahedronGeometry(0.40, 0);

    // Current context & targets
    this.rayResult = null;
    this.carverPreview = { x: 0, z: 0, yaw: 0, valid: false };
    this.nearDoor = null;
    this.nearSwitch = null;
    this.nearPump = null;
    this.nearTruckPart = null;

    this.currentAction = {
      id: 'NONE',
      label: 'MINE',
      icon: 'pickaxe',
      canSledToggle: false,
      showModeToggle: false,
      showVacuumToggle: false,
      showEnterTruck: false,
      showFuelTypeToggle: false,
      showReturnNozzle: false,
      showTailgateBedLoad: false,
      bedLoadLabel: ''
    };
    this.sledLoadedAtCamp = false;

    this._buildFirstPersonViewmodels();
    this._buildGhostPreviewPool();

    this._rayOrigin = new THREE.Vector3();
    this._rayDir = new THREE.Vector3();
    this._tmpV = new THREE.Vector3();
    this._tmpV2 = new THREE.Vector3();

    this._bindInputs();
  }

  _buildFirstPersonViewmodels() {
    this.vmRoot = new THREE.Group();

    const wood = this.sceneManager.woodMaterial;
    const bronze = this.sceneManager.bronzeMaterial;
    const rope = this.sceneManager.ropeMaterial;
    const gold = this.sceneManager.goldMaterial;

    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x4b2917,
      normalMap: rope.normalMap,
      roughness: 0.78,
      metalness: 0.06
    });
    const copperBladeMat = new THREE.MeshStandardMaterial({
      color: 0xe38a46,
      emissive: 0x3b1b06,
      emissiveIntensity: 0.22,
      metalness: 0.84,
      roughness: 0.24
    });
    const lapisGlowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x1d8cf8,
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.3
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc98b5b, roughness: 0.78 });
    const cuffMat = new THREE.MeshStandardMaterial({ color: 0xf4e4c1, roughness: 0.88 });

    // =========================================================================
    // 1. TIER 1: SCULPTED COPPER PICKAXE (with wrist-pivot group for weighty swing!)
    // =========================================================================
    this.vmPickaxePivot = new THREE.Group();
    this.vmPickaxePivot.position.set(0.28, -0.32, -0.74);

    this.vmPickaxe = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.028, 0.64, 10), wood);
    shaft.position.set(0, -0.04, 0);
    this.vmPickaxe.add(shaft);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.031, 0.22, 10), leatherMat);
    grip.position.set(0, -0.22, 0);
    this.vmPickaxe.add(grip);

    for (let i = 0; i < 4; i++) {
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.030, 0.0055, 6, 12), leatherMat);
      wrap.rotation.x = Math.PI * 0.5 + 0.16;
      wrap.position.set(0, -0.29 + i * 0.048, 0);
      this.vmPickaxe.add(wrap);
    }

    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), bronze);
    pommel.position.set(0, -0.35, 0);
    this.vmPickaxe.add(pommel);

    const lashing = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.031, 0.07, 10), rope);
    lashing.position.set(0, 0.21, 0);
    this.vmPickaxe.add(lashing);

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.27, -0.065);
    bladeShape.quadraticCurveTo(-0.12, 0.025, 0.0, 0.032);
    bladeShape.quadraticCurveTo(0.11, 0.025, 0.21, -0.022);
    bladeShape.lineTo(0.225, -0.062);
    bladeShape.quadraticCurveTo(0.10, -0.022, 0.0, -0.022);
    bladeShape.quadraticCurveTo(-0.11, -0.024, -0.27, -0.065);
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.036, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.009, bevelThickness: 0.009
    });
    bladeGeo.center();
    const bladeMesh = new THREE.Mesh(bladeGeo, copperBladeMat);
    bladeMesh.position.set(0, 0.26, 0);
    this.vmPickaxe.add(bladeMesh);

    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.075, 0.072), bronze);
    collar.position.set(0, 0.265, 0);
    this.vmPickaxe.add(collar);

    this.vmPickaxe.rotation.set(0.18, -0.42, 0.20);
    this.vmPickaxePivot.add(this.vmPickaxe);
    this.vmRoot.add(this.vmPickaxePivot);

    // =========================================================================
    // 2. TIER 2: HEAVY BRONZE QUARRY DRILL / AUGER
    // =========================================================================
    this.vmDrill = new THREE.Group();
    const drillHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.095, 0.34, 12), bronze);
    drillHousing.rotation.x = Math.PI * 0.5;
    this.vmDrill.add(drillHousing);

    const drillBand = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.08, 12), copperBladeMat);
    drillBand.rotation.x = Math.PI * 0.5;
    drillBand.position.z = -0.05;
    this.vmDrill.add(drillBand);

    for (const sx of [-0.125, 0.125]) {
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.14, 8), leatherMat);
      h.rotation.z = Math.PI * 0.5;
      h.position.set(sx, -0.02, 0.08);
      this.vmDrill.add(h);
    }

    this.vmDrillGear = new THREE.Group();
    this.vmDrillGear.position.set(-0.095, 0.02, -0.02);
    const gearRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 12), gold);
    gearRing.rotation.y = Math.PI * 0.5;
    this.vmDrillGear.add(gearRing);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.13, 0.014), gold);
      spoke.rotation.x = a;
      this.vmDrillGear.add(spoke);
    }
    this.vmDrill.add(this.vmDrillGear);

    this.vmDrillAuger = new THREE.Group();
    this.vmDrillAuger.position.set(0, 0, -0.18);
    const bitCore = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.36, 8), copperBladeMat);
    bitCore.rotation.x = -Math.PI * 0.5;
    bitCore.position.z = -0.18;
    this.vmDrillAuger.add(bitCore);
    for (let i = 0; i < 5; i++) {
      const r = 0.072 - i * 0.012;
      const flute = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 5, 10), gold);
      flute.position.z = -0.04 - i * 0.062;
      flute.rotation.x = 0.35;
      this.vmDrillAuger.add(flute);
    }
    this.vmDrill.add(this.vmDrillAuger);

    this.vmDrill.position.set(0.24, -0.26, -0.68);
    this.vmDrill.rotation.set(0.06, -0.18, 0);
    this.vmDrill.visible = false;
    this.vmRoot.add(this.vmDrill);

    // =========================================================================
    // 3. TIER 3: PNEUMATIC / ANCIENT-TECH JACKHAMMER DRILL
    // =========================================================================
    this.vmJackhammer = new THREE.Group();
    const jBody = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.075, 0.42, 10), bronze);
    jBody.rotation.x = Math.PI * 0.5;
    this.vmJackhammer.add(jBody);

    const jCore = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.18, 10), lapisGlowMat);
    jCore.rotation.x = Math.PI * 0.5;
    jCore.position.set(0, 0.055, -0.03);
    this.vmJackhammer.add(jCore);

    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.022, 10), copperBladeMat);
      fin.rotation.x = Math.PI * 0.5;
      fin.position.z = -0.14 + i * 0.085;
      this.vmJackhammer.add(fin);
    }
    const tBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 8), leatherMat);
    tBar.rotation.z = Math.PI * 0.5;
    tBar.position.set(0, 0.06, 0.21);
    this.vmJackhammer.add(tBar);

    this.vmJackGear = new THREE.Group();
    this.vmJackGear.position.set(-0.10, 0.0, -0.04);
    const jGear = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.014, 6, 12), gold);
    jGear.rotation.y = Math.PI * 0.5;
    this.vmJackGear.add(jGear);
    this.vmJackGear.add(new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.15, 0.018), gold));
    this.vmJackhammer.add(this.vmJackGear);

    this.vmJackBit = new THREE.Group();
    this.vmJackBit.position.set(0, -0.01, -0.24);
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.28, 8), gold);
    piston.rotation.x = Math.PI * 0.5;
    piston.position.z = -0.12;
    this.vmJackBit.add(piston);
    const chiselTip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 4), copperBladeMat);
    chiselTip.rotation.x = -Math.PI * 0.5;
    chiselTip.position.z = -0.31;
    this.vmJackBit.add(chiselTip);
    this.vmJackhammer.add(this.vmJackBit);

    this.vmJackhammer.position.set(0.22, -0.25, -0.66);
    this.vmJackhammer.rotation.set(0.05, -0.15, 0);
    this.vmJackhammer.visible = false;
    this.vmRoot.add(this.vmJackhammer);

    // =========================================================================
    // 4. BLOCK VACUUM & LAUNCHER CANNON
    // =========================================================================
    this.vmVacuum = new THREE.Group();
    const vacBody = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.088, 0.34, 12), bronze);
    vacBody.rotation.x = Math.PI * 0.5;
    this.vmVacuum.add(vacBody);

    const vacNozzleMat = copperBladeMat.clone();
    vacNozzleMat.side = THREE.DoubleSide;
    const vacNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.085, 0.22, 14, 1, true), vacNozzleMat);
    vacNozzle.rotation.x = Math.PI * 0.5;
    vacNozzle.position.z = -0.26;
    this.vmVacuum.add(vacNozzle);

    const nozzleRim = new THREE.Mesh(new THREE.TorusGeometry(0.134, 0.014, 6, 16), gold);
    nozzleRim.position.z = -0.37;
    this.vmVacuum.add(nozzleRim);

    this.vmVacuumFan = new THREE.Group();
    this.vmVacuumFan.position.z = -0.20;
    this.vmVacuumFan.add(new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), gold));
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.026, 0.012), gold);
      blade.rotation.z = (i / 4) * Math.PI;
      blade.rotation.y = 0.35;
      this.vmVacuumFan.add(blade);
    }
    this.vmVacuum.add(this.vmVacuumFan);

    this.vmVacGaugeMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8, emissive: 0x2563eb, emissiveIntensity: 0.95, roughness: 0.18
    });
    const gaugeRim = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 12), gold);
    gaugeRim.position.set(0, 0.105, -0.02);
    const gaugeFace = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.035, 12), this.vmVacGaugeMat);
    gaugeFace.position.set(0, 0.108, -0.02);
    this.vmVacuum.add(gaugeRim, gaugeFace);

    const vacGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.17, 8), leatherMat);
    vacGrip.position.set(0, -0.12, 0.06);
    vacGrip.rotation.x = 0.25;
    this.vmVacuum.add(vacGrip);

    const vortexGeo = new THREE.ConeGeometry(0.62, 2.35, 16, 1, true);
    vortexGeo.rotateX(Math.PI * 0.5);
    vortexGeo.translate(0, 0, -1.55);
    const vortexMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: this.vacVortexUniforms,
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uTime; uniform float uIntensity; varying vec2 vUv;
        void main() {
          float angle = vUv.x * 6.28318 * 3.0 + vUv.y * 10.0 - uTime * 11.0;
          float swirl = smoothstep(0.2, 0.92, sin(angle) * 0.5 + 0.5);
          float fade = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.65, 1.0, vUv.y));
          vec3 col = mix(vec3(0.24, 0.72, 1.0), vec3(1.0, 0.84, 0.42), vUv.y);
          gl_FragColor = vec4(col, swirl * fade * uIntensity * 0.55);
        }
      `
    });
    this.vmVacuumVortex = new THREE.Mesh(vortexGeo, vortexMat);
    this.vmVacuumVortex.visible = false;
    this.vmVacuum.add(this.vmVacuumVortex);

    this.vmVacuum.position.set(0.24, -0.25, -0.66);
    this.vmVacuum.rotation.set(0.04, -0.14, 0);
    this.vmVacuum.visible = false;
    this.vmRoot.add(this.vmVacuum);

    // =========================================================================
    // 5. EMPTY HANDS (Stylized Forearms with Grab/Place Reach Arc)
    // =========================================================================
    this.vmHands = new THREE.Group();
    const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.34, 8), skinMat);
    rArm.rotation.x = Math.PI * 0.42;
    rArm.position.set(0.26, -0.32, -0.52);
    const rCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.06, 8), cuffMat);
    rCuff.rotation.x = Math.PI * 0.42;
    rCuff.position.set(0.28, -0.36, -0.38);
    const rPalm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.05, 0.11), skinMat);
    rPalm.position.set(0.24, -0.28, -0.68);
    this.vmHands.add(rArm, rCuff, rPalm);
    this.vmHands.visible = false;
    this.vmRoot.add(this.vmHands);

    // =========================================================================
    // 6. TRUCK KEYS VIEWMODEL (Brass Expedition Key Ring)
    // =========================================================================
    this.vmTruckKeys = new THREE.Group();
    const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.008, 6, 14), gold);
    const fob = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.095, 0.02), leatherMat);
    fob.position.set(0, -0.07, 0);
    const keyBlade = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.10, 0.008), gold);
    keyBlade.position.set(0.032, 0.06, 0);
    keyBlade.rotation.z = -0.35;
    this.vmTruckKeys.add(keyRing, fob, keyBlade);
    this.vmTruckKeys.position.set(0.24, -0.26, -0.60);
    this.vmTruckKeys.visible = false;
    this.vmRoot.add(this.vmTruckKeys);

    // =========================================================================
    // 7. COLOR-CODED FUEL NOZZLE VIEWMODEL (Gazole / Sans Plomb / Écolo)
    // =========================================================================
    this.vmFuelNozzle = new THREE.Group();
    this.vmNozzleBodyMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.3 });
    const nGrip = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.18, 0.12), this.vmNozzleBodyMat);
    const nSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.28, 8), gold);
    nSpout.rotation.x = Math.PI * 0.45;
    nSpout.position.set(0, 0.07, -0.18);
    const nGuard = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 5, 10), bronze);
    nGuard.rotation.y = Math.PI * 0.5;
    nGuard.position.set(0, -0.02, -0.07);
    this.vmFuelNozzle.add(nGrip, nSpout, nGuard);
    this.vmFuelNozzle.position.set(0.24, -0.25, -0.64);
    this.vmFuelNozzle.visible = false;
    this.vmRoot.add(this.vmFuelNozzle);

    // =========================================================================
    // 8. CHISEL + CARRIED BLOCKS
    // =========================================================================
    this.vmChisel = new THREE.Group();
    const malletHead = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.17, 10), wood);
    malletHead.rotation.z = Math.PI * 0.5;
    malletHead.position.set(0.24, -0.26, -0.66);
    const malletBand = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.04, 10), bronze);
    malletBand.rotation.z = Math.PI * 0.5;
    malletBand.position.set(0.24, -0.26, -0.66);
    const malletShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.24, 8), wood);
    malletShaft.position.set(0.24, -0.39, -0.66);
    const chiselBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.28, 6), copperBladeMat);
    chiselBar.position.set(-0.18, -0.30, -0.66);
    chiselBar.rotation.set(Math.PI * 0.5 + 0.25, 0, -0.32);
    this.vmChisel.add(malletHead, malletBand, malletShaft, chiselBar);
    this.vmChisel.visible = false;
    this.vmRoot.add(this.vmChisel);

    const heldCarvedGeo = createBeveledBlockGeometry(0.24, 0.028);
    this.vmCarvedBlock = new THREE.Mesh(heldCarvedGeo, this.sceneManager.carvedStoneMaterial);
    this.vmCarvedBlock.position.set(0.25, -0.30, -0.68);
    this.vmCarvedBlock.rotation.set(0.18, -0.35, 0.05);
    this.vmCarvedBlock.visible = false;
    this.vmRoot.add(this.vmCarvedBlock);

    const heldRoughGeo = new THREE.DodecahedronGeometry(0.15, 0);
    this.vmRoughBlock = new THREE.Mesh(heldRoughGeo, this.sceneManager.roughStoneMaterial);
    this.vmRoughBlock.position.set(0.25, -0.30, -0.68);
    this.vmRoughBlock.visible = false;
    this.vmRoot.add(this.vmRoughBlock);

    this.swingT = 0;
    this.bobPhase = 0;

    this.camera.add(this.vmRoot);
    this.scene.add(this.camera);
  }

  _buildGhostPreviewPool() {
    this.ghostGroup = new THREE.Group();
    const boxGeo = new THREE.BoxGeometry(BLOCK_SIZE * 1.005, BLOCK_SIZE * 1.005, BLOCK_SIZE * 1.005);
    const edgesGeo = new THREE.EdgesGeometry(boxGeo);

    this.ghostWireMatValid = new THREE.LineBasicMaterial({ color: 0xffd754, transparent: true, opacity: 0.95 });
    this.ghostWireMatRemove = new THREE.LineBasicMaterial({ color: 0xe65336, transparent: true, opacity: 0.95 });
    this.ghostFillMatValid = new THREE.MeshBasicMaterial({ color: 0xffd24d, transparent: true, opacity: 0.22, depthWrite: false });
    this.ghostFillMatRemove = new THREE.MeshBasicMaterial({ color: 0xd94b2b, transparent: true, opacity: 0.24, depthWrite: false });

    this.ghostSlots = [];
    for (let i = 0; i < 25; i++) {
      const slot = new THREE.Group();
      const wire = new THREE.LineSegments(edgesGeo, this.ghostWireMatValid);
      const fill = new THREE.Mesh(boxGeo, this.ghostFillMatValid);
      slot.add(fill, wire);
      slot.visible = false;
      this.ghostGroup.add(slot);
      this.ghostSlots.push({ group: slot, wire, fill });
    }
    this.scene.add(this.ghostGroup);
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      if (this.state.mode !== 'PLAYING' || this.state.modalOpen) return;
      this.keys.add(e.code);

      if (this.truck.driverSeated) {
        if (e.code === 'KeyI') { this.audio.unlock(); this.callbacks.onTruckIgnition?.(); }
        else if (e.code === 'KeyL') { this.audio.unlock(); this.callbacks.onTruckLights?.(); }
        else if (e.code === 'Space') { e.preventDefault(); this.audio.unlock(); this.callbacks.onTruckHandbrake?.(); }
        else if (e.code === 'KeyH') { this.audio.unlock(); this.truck.honkAndFlash(); }
        else if (e.code === 'KeyE' || e.code === 'KeyF') { this.audio.unlock(); this.exitTruckCab(); }
        return;
      }

      if (e.code === 'KeyE') {
        this.audio.unlock();
        this._evaluateContext();
        this.triggerPrimaryAction(true);
      } else if (e.code === 'KeyF') {
        this.audio.unlock();
        if (this.currentAction.showEnterTruck) this.enterTruckCab();
        else this.togglePullSled();
      } else if (e.code === 'KeyR' || e.code === 'KeyM') {
        if (this.activePump) this.cycleFuelType();
        else if (this.state.activeTool === 'vacuum') this.toggleVacuumMode();
        else this.togglePlaceMode();
      } else if (e.code === 'Tab' || e.code === 'KeyQ') {
        e.preventDefault();
        this.callbacks.onToggleWheel?.();
      } else if (e.code === 'Digit1') this.callbacks.onSelectTool?.('hands');
      else if (e.code === 'Digit2') this.callbacks.onSelectTool?.('drill');
      else if (e.code === 'Digit3') this.callbacks.onSelectTool?.('vacuum');
      else if (e.code === 'Digit4') this.callbacks.onSelectTool?.('carver');
      else if (e.code === 'Digit5') this.callbacks.onSelectTool?.('truck_keys');
      else if (e.code === 'Space') this.wantsJump = true;
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyE') this.actionHeld = false;
      if (e.code === 'Space') this.wantsJump = false;
    });

    const canvas = this.sceneManager.canvas;
    canvas.addEventListener('touchstart', (e) => {
      if (this.state.mode !== 'PLAYING' || this.state.modalOpen) return;
      this.audio.unlock();
      for (const touch of e.changedTouches) {
        if (this.lookTouchId === null && touch.identifier !== this.joyId) {
          this.lookTouchId = touch.identifier;
          this.lookLast.x = touch.clientX;
          this.lookLast.y = touch.clientY;
        }
      }
    }, { passive: true });

    canvas.addEventListener('touchmove', (e) => {
      if (this.state.mode !== 'PLAYING' || this.state.modalOpen) return;
      const sens = 0.0052 * (this.state.settings.sensitivity || 1.0);
      for (const touch of e.changedTouches) {
        if (touch.identifier === this.lookTouchId) {
          const dx = touch.clientX - this.lookLast.x;
          const dy = touch.clientY - this.lookLast.y;
          this.lookLast.x = touch.clientX;
          this.lookLast.y = touch.clientY;
          if (this.truck.driverSeated) {
            this.driverLookYaw = Math.max(-1.25, Math.min(1.25, this.driverLookYaw - dx * sens));
            this.driverLookPitch = Math.max(-0.68, Math.min(0.45, this.driverLookPitch - dy * sens));
          } else {
            this.physics.player.yaw -= dx * sens;
            this.physics.player.pitch = Math.max(-1.36, Math.min(1.36, this.physics.player.pitch - dy * sens));
          }
        }
      }
    }, { passive: true });

    const endLook = (e) => {
      for (const touch of e.changedTouches) {
        if (touch.identifier === this.lookTouchId) this.lookTouchId = null;
      }
    };
    canvas.addEventListener('touchend', endLook, { passive: true });
    canvas.addEventListener('touchcancel', endLook, { passive: true });

    canvas.addEventListener('mousedown', (e) => {
      if (this.state.mode !== 'PLAYING' || this.state.modalOpen) return;
      if (e.button !== 0) return;
      this.audio.unlock();
      this.mouseDragging = true;
      this.lookLast.x = e.clientX;
      this.lookLast.y = e.clientY;
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.mouseDragging || this.state.mode !== 'PLAYING' || this.state.modalOpen) return;
      const sens = 0.0045 * (this.state.settings.sensitivity || 1.0);
      const dx = e.clientX - this.lookLast.x;
      const dy = e.clientY - this.lookLast.y;
      this.lookLast.x = e.clientX;
      this.lookLast.y = e.clientY;
      if (this.truck.driverSeated) {
        this.driverLookYaw = Math.max(-1.25, Math.min(1.25, this.driverLookYaw - dx * sens));
        this.driverLookPitch = Math.max(-0.68, Math.min(0.45, this.driverLookPitch - dy * sens));
      } else {
        this.physics.player.yaw -= dx * sens;
        this.physics.player.pitch = Math.max(-1.36, Math.min(1.36, this.physics.player.pitch - dy * sens));
      }
    });
    window.addEventListener('mouseup', () => { this.mouseDragging = false; });
  }

  bindJoystickElement(zoneEl, baseEl, knobEl) {
    const maxRadius = 40;
    const updateStick = (clientX, clientY) => {
      const dx = clientX - this.joyOrigin.x;
      const dy = clientY - this.joyOrigin.y;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(maxRadius, dist);
      const ang = Math.atan2(dy, dx);
      const nx = Math.cos(ang) * clamped;
      const ny = Math.sin(ang) * clamped;
      knobEl.style.transform = `translate(${nx}px, ${ny}px)`;
      this.joyVec.x = nx / maxRadius;
      this.joyVec.y = -ny / maxRadius;
    };

    const startStick = (id, x, y) => {
      this.audio.unlock();
      this.joyActive = true;
      this.joyId = id;
      const rect = zoneEl.getBoundingClientRect();
      const relX = Math.max(46, Math.min(rect.width - 46, x - rect.left));
      const relY = Math.max(46, Math.min(rect.height - 46, y - rect.top));
      this.joyOrigin.x = rect.left + relX;
      this.joyOrigin.y = rect.top + relY;
      baseEl.style.left = `${relX}px`;
      baseEl.style.top = `${relY}px`;
      baseEl.classList.add('active');
      updateStick(x, y);
    };

    const endStick = () => {
      this.joyActive = false;
      this.joyId = null;
      this.joyVec.x = 0;
      this.joyVec.y = 0;
      knobEl.style.transform = 'translate(0px, 0px)';
      baseEl.classList.remove('active');
    };

    zoneEl.addEventListener('touchstart', (e) => {
      if (this.state.mode !== 'PLAYING' || this.state.modalOpen) return;
      e.preventDefault();
      e.stopPropagation();
      const t = e.changedTouches[0];
      if (!this.joyActive && t) startStick(t.identifier, t.clientX, t.clientY);
    }, { passive: false });

    zoneEl.addEventListener('touchmove', (e) => {
      if (!this.joyActive) return;
      e.preventDefault();
      e.stopPropagation();
      for (const t of e.changedTouches) {
        if (t.identifier === this.joyId) { updateStick(t.clientX, t.clientY); break; }
      }
    }, { passive: false });

    const onTouchEnd = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.joyId) { endStick(); break; }
      }
    };
    zoneEl.addEventListener('touchend', onTouchEnd, { passive: true });
    zoneEl.addEventListener('touchcancel', onTouchEnd, { passive: true });

    zoneEl.addEventListener('mousedown', (e) => {
      if (this.state.mode !== 'PLAYING' || this.state.modalOpen) return;
      e.preventDefault();
      e.stopPropagation();
      startStick('mouse', e.clientX, e.clientY);
    });
    window.addEventListener('mousemove', (e) => {
      if (this.joyActive && this.joyId === 'mouse') updateStick(e.clientX, e.clientY);
    });
    window.addEventListener('mouseup', () => {
      if (this.joyActive && this.joyId === 'mouse') endStick();
    });
  }

  setActionHeld(held) {
    this.audio.unlock();
    if (held && !this.actionHeld) {
      this._evaluateContext();
      this.triggerPrimaryAction(true);
    }
    this.actionHeld = held;
  }

  togglePlaceMode() {
    this.audio.playUiClick();
    this.placeMode = this.placeMode === 'PLACE' ? 'REMOVE' : 'PLACE';
    this.callbacks.onActionContextChanged?.(this.currentAction, this.placeMode, this.vacuumMode);
  }

  toggleVacuumMode() {
    this.audio.playUiClick();
    this.vacuumMode = this.vacuumMode === 'SUCTION' ? 'SPIT' : 'SUCTION';
    if (this.vacuumMode === 'SUCTION') {
      this.vmVacGaugeMat.color.setHex(0x38bdf8);
      this.vmVacGaugeMat.emissive.setHex(0x2563eb);
    } else {
      this.vmVacGaugeMat.color.setHex(0xfde047);
      this.vmVacGaugeMat.emissive.setHex(0xd97706);
    }
    this.callbacks.onActionContextChanged?.(this.currentAction, this.placeMode, this.vacuumMode);
  }

  cycleFuelType() {
    const idx = FUEL_TYPES.findIndex((f) => f.id === this.selectedFuelId);
    const next = FUEL_TYPES[(idx + 1) % FUEL_TYPES.length];
    this.selectedFuelId = next.id;
    this.vmNozzleBodyMat.color.setHex(next.colorHex);
    this.audio.playUiClick();
    if (this.activePump) {
      this.village.setActivePumpVisual(this.activePump, this.selectedFuelId, this.activePump.litersDispensed, this.activePump.eurosCost);
    }
    this.callbacks.onToast?.(`Pistolet sélectionné: ${next.label} (${next.pricePerLiter.toFixed(2)} €/L)`);
    this.callbacks.onActionContextChanged?.(this.currentAction, this.placeMode, this.vacuumMode);
  }

  returnFuelNozzle() {
    if (!this.activePump) return;
    this.activePump = null;
    this.village.setActivePumpVisual(null, null, 0, 0);
    this.village.updateActiveHose(null, null);
    this.truck.setFuelCapOpen(false);
    this.audio.playDoorClose(true);
    this.callbacks.onToast?.('Pistolet raccroché à la pompe.');
    this._evaluateContext();
    this.callbacks.onActionContextChanged?.(this.currentAction, this.placeMode, this.vacuumMode);
  }

  /** Enter the Cargo Truck driver's seat (requires an open cab door!) */
  enterTruckCab() {
    if (this.truck.driverSeated) return;
    if (!this.truck.leftDoorOpen && !this.truck.rightDoorOpen) {
      this.truck.toggleLeftDoor();
    }
    if (this.physics.sled.isTowed) this.physics.sled.isTowed = false;
    if (this.activePump) this.returnFuelNozzle();

    this.truck.driverSeated = true;
    this.driverLookYaw = 0;
    this.driverLookPitch = -0.14;
    this.actionHeld = false;
    this.audio.playUiClick();
    this.callbacks.onDrivingChanged?.(true);
    this.callbacks.onToast?.('Dans la cabine ! Tournez la clé (OFF→ACC→ON→START) & lâchez le frein.');
  }

  /** Exit the Cargo Truck driver's seat back onto desert ground */
  exitTruckCab() {
    if (!this.truck.driverSeated) return;
    if (Math.abs(this.truck.speed) > 1.8) {
      this.callbacks.onToast?.('Freinez d’abord avant de descendre du camion !');
      return;
    }
    if (!this.truck.leftDoorOpen && !this.truck.rightDoorOpen) {
      this.truck.toggleLeftDoor();
    }
    this.truck.driverSeated = false;
    this.truck.inputThrottle = 0;
    this.truck.inputSteer = 0;
    this.pedalGas = false;
    this.pedalBrake = false;

    const exitPos = this.truck.getExitWorldPos();
    this.physics.player.position.set(exitPos.x, 0, exitPos.z);
    this.physics.player.visualY = 0;
    this.physics.player.velocity.set(0, 0, 0);
    this.physics.player.yaw = this.truck.yaw + Math.PI;
    this.physics.player.pitch = -0.05;

    this.callbacks.onDrivingChanged?.(false);
    this.callbacks.onStatsChanged?.();
  }

  /** Load or unload carved blocks on the Cargo Truck bed (when rear tailgate is lowered) */
  interactTruckCargoBed() {
    const inv = this.state.inventory;
    const cap = this.state.getCarryCapacity();
    if (inv.carved > 0 && this.truck.blocksCount < this.truck.maxCapacity) {
      const send = Math.min(inv.carved, this.truck.maxCapacity - this.truck.blocksCount, 6);
      inv.carved -= send;
      this.audio.playPickup(1);
      this._spawnFlyingBlock(this._getHandWorldPos(), this.truck.getCargoBedWorldPos(), false, 0.72, () => {
        this.truck.loadBlocks(send);
        this.audio.playStoneThud(1.25);
        this.callbacks.onStatsChanged?.();
      });
      this.callbacks.onStatsChanged?.();
    } else if (this.truck.blocksCount > 0 && (inv.rough + inv.carved) < cap) {
      const free = cap - (inv.rough + inv.carved);
      const take = this.truck.unloadBlocks(Math.min(free, 6));
      this.audio.playPickup(3);
      this._spawnFlyingBlock(this.truck.getCargoBedWorldPos(), this._getHandWorldPos(), false, 0.52, () => {
        inv.carved += take;
        this.callbacks.onStatsChanged?.();
      });
      this.callbacks.onStatsChanged?.();
    }
  }

  togglePullSled() {
    const s = this.physics.sled;
    const p = this.physics.player;
    if (s.isTowed) {
      s.isTowed = false;
      this.sledAttachLerp.active = false;
      this.audio.playUiClick();
      this.callbacks.onToast?.('Sled released — gliding to a halt');
      return;
    }

    const dist = Math.hypot(p.position.x - s.position.x, p.position.z - s.position.z);
    if (dist > 5.4) {
      this.callbacks.onToast?.('Move closer to the wooden sled');
      return;
    }

    const fwdX = Math.sin(s.yaw);
    const fwdZ = Math.cos(s.yaw);
    this.sledAttachLerp.active = true;
    this.sledAttachLerp.t = 0;
    this.sledAttachLerp.startPos.copy(p.position);
    this.sledAttachLerp.targetPos.set(s.position.x + fwdX * 2.85, p.position.y, s.position.z + fwdZ * 2.85);
    this.sledAttachLerp.startYaw = p.yaw;
    this.sledAttachLerp.targetYaw = Math.atan2(-fwdX, -fwdZ);

    s.isTowed = true;
    if (s.blocksCount > 0) this.sledLoadedAtCamp = true;
    this.audio.playWaterSplash();
    this.callbacks.onToast?.('Pulling Wet-Sand Sled!');
  }

  raycastPyramid(maxRange = BASE_RAYCAST_RANGE) {
    this.camera.getWorldPosition(this._rayOrigin);
    this.camera.getWorldDirection(this._rayDir);

    const ox = this._rayOrigin.x, oy = this._rayOrigin.y, oz = this._rayOrigin.z;
    const dx = this._rayDir.x, dy = this._rayDir.y, dz = this._rayDir.z;
    const eps = 1e-6;
    let t = 0.05;
    let prevCell = null;

    for (let iter = 0; iter < 56 && t <= maxRange; iter++) {
      const px = ox + dx * t;
      const py = oy + dy * t;
      const pz = oz + dz * t;

      if (py <= 0.001) {
        if (dy < -eps) {
          const tFloor = (0.01 - oy) / dy;
          if (tFloor > 0 && tFloor <= maxRange) {
            const fx = ox + dx * tFloor;
            const fz = oz + dz * tFloor;
            const halfSpan0 = PYRAMID_LAYERS * 0.5;
            const gx0 = Math.floor(fx / BLOCK_SIZE + halfSpan0);
            const gz0 = Math.floor(fz / BLOCK_SIZE + halfSpan0);
            if (this.pyramid.isValidCell(gx0, 0, gz0) && !this.pyramid.isOccupied(gx0, 0, gz0)) {
              return { hitCell: null, placeCell: { gx: gx0, y: 0, gz: gz0 }, dist: tFloor };
            }
          }
        }
        return null;
      }

      const y = Math.floor(py / BLOCK_SIZE);
      if (y >= 0 && y < PYRAMID_LAYERS) {
        const halfSpan = (PYRAMID_LAYERS - y) * 0.5;
        const gx = Math.floor(px / BLOCK_SIZE + halfSpan);
        const gz = Math.floor(pz / BLOCK_SIZE + halfSpan);

        if (this.pyramid.isOccupied(gx, y, gz)) {
          let placeCell = null;
          if (prevCell && this.pyramid.isValidCell(prevCell.gx, prevCell.y, prevCell.gz) &&
              !this.pyramid.isOccupied(prevCell.gx, prevCell.y, prevCell.gz)) {
            placeCell = prevCell;
          } else if (y + 1 < PYRAMID_LAYERS) {
            const sideAbove = PYRAMID_LAYERS - (y + 1);
            const topHalf = sideAbove * 0.5;
            const tgx = Math.max(0, Math.min(sideAbove - 1, Math.floor(px / BLOCK_SIZE + topHalf)));
            const tgz = Math.max(0, Math.min(sideAbove - 1, Math.floor(pz / BLOCK_SIZE + topHalf)));
            if (this.pyramid.isValidCell(tgx, y + 1, tgz) && !this.pyramid.isOccupied(tgx, y + 1, tgz)) {
              placeCell = { gx: tgx, y: y + 1, gz: tgz };
            }
          }
          return { hitCell: { gx, y, gz }, placeCell, dist: t };
        }

        prevCell = { gx, y, gz };

        const minX = (gx - halfSpan) * BLOCK_SIZE, maxX = minX + BLOCK_SIZE;
        const minY = y * BLOCK_SIZE, maxY = minY + BLOCK_SIZE;
        const minZ = (gz - halfSpan) * BLOCK_SIZE, maxZ = minZ + BLOCK_SIZE;

        const dtX = dx > eps ? (maxX - px) / dx : (dx < -eps ? (minX - px) / dx : Infinity);
        const dtY = dy > eps ? (maxY - py) / dy : (dy < -eps ? (minY - py) / dy : Infinity);
        const dtZ = dz > eps ? (maxZ - pz) / dz : (dz < -eps ? (minZ - pz) / dz : Infinity);

        t += Math.max(0.015, Math.min(dtX, dtY, dtZ) + 0.002);
      } else {
        if (dy < -eps) {
          const tTop = (PYRAMID_LAYERS * BLOCK_SIZE - 0.01 - oy) / dy;
          if (tTop > t && tTop <= maxRange) { t = tTop; continue; }
        }
        return null;
      }
    }
    return null;
  }

  _isAimingNear(targetPos, maxDist, maxConeRad = 0.42) {
    this.camera.getWorldPosition(this._rayOrigin);
    this.camera.getWorldDirection(this._rayDir);
    this._tmpV.subVectors(targetPos, this._rayOrigin);
    const dist = this._tmpV.length();
    if (dist > maxDist || dist < 0.2) return false;
    this._tmpV.divideScalar(dist);
    return this._tmpV.dot(this._rayDir) >= Math.cos(maxConeRad);
  }

  _spawnFlyingBlock(startPos, endPos, isRough, arcHeight, onArrive, duration = ANIM_DURATION) {
    const mesh = new THREE.Mesh(
      isRough ? this._flyGeoRough : this._flyGeoCarved,
      isRough ? this.sceneManager.roughStoneMaterial : this.sceneManager.carvedStoneMaterial
    );
    mesh.position.copy(startPos);
    mesh.castShadow = true;
    this.scene.add(mesh);

    this.flyingBlocks.push({
      mesh, start: startPos.clone(), end: endPos.clone(),
      t: 0, duration, arcHeight, isRough, onArrive
    });
  }

  _getHandWorldPos(out = new THREE.Vector3()) {
    out.set(0.14, -0.25, -0.80);
    out.applyMatrix4(this.camera.matrixWorld);
    return out;
  }

  _evaluateContext() {
    const p = this.physics.player.position;
    const s = this.physics.sled;
    const ac = this.autoCarver;
    const tool = this.state.activeTool;
    const qPos = this.sceneManager.stations.quarry.position;
    const bPos = this.sceneManager.stations.bench.position;
    const inv = this.state.inventory;
    const carryCap = this.state.getCarryCapacity();
    const totalHeld = inv.rough + inv.carved;

    const distQuarry = Math.hypot(p.x - qPos.x, p.z - qPos.z);
    const distBench = Math.hypot(p.x - bPos.x, p.z - bPos.z);
    const distSled = Math.hypot(p.x - s.position.x, p.z - s.position.z);
    const distCarver = ac.placed ? Math.hypot(p.x - ac.position.x, p.z - ac.position.z) : Infinity;

    const canSledToggle = s.isTowed || distSled < 4.8;
    const nearPyramid = p.z <= 118 && Math.abs(p.x) <= 118;

    this.nearDoor = this.village.findNearestDoor(p, 2.55);
    this.nearSwitch = this.village.findNearestSwitch(p, 2.25);
    this.nearPump = this.village.findNearestPump(p, 3.3);
    this.nearTruckPart = this.truck.findNearestInteractable(p, !!this.activePump);

    // Check if player can enter cab (near left/right open cab door)
    const showEnterTruck =
      !this.truck.driverSeated &&
      this.nearTruckPart &&
      ((this.nearTruckPart.kind === 'TRUCK_DOOR_L' && this.truck.leftDoorOpen) ||
       (this.nearTruckPart.kind === 'TRUCK_DOOR_R' && this.truck.rightDoorOpen));

    const nearCargoDoor =
      this.nearTruckPart?.kind === 'VAN_SLIDING_DOOR' ||
      this.nearTruckPart?.kind === 'VAN_REAR_L' ||
      this.nearTruckPart?.kind === 'VAN_REAR_R' ||
      (this.truck.getWalkableCargoFloorY && this.truck.getWalkableCargoFloorY(p) > 0);

    const showTailgateBedLoad =
      !this.truck.driverSeated &&
      nearCargoDoor &&
      this.truck.cargoAccessible &&
      ((inv.carved > 0 && this.truck.blocksCount < this.truck.maxCapacity) ||
       (this.truck.blocksCount > 0 && totalHeld < carryCap));
    const bedLoadLabel = inv.carved > 0
      ? `📦 CHARGER (${this.truck.blocksCount}/${this.truck.maxCapacity})`
      : `🧱 PRENDRE (${this.truck.blocksCount}/${this.truck.maxCapacity})`;

    const baseCtx = {
      canSledToggle,
      showModeToggle: false,
      showVacuumToggle: false,
      showEnterTruck: !!showEnterTruck,
      showFuelTypeToggle: !!this.activePump || !!this.nearPump,
      showReturnNozzle: !!this.activePump,
      showTailgateBedLoad: !!showTailgateBedLoad,
      bedLoadLabel
    };

    if (tool !== 'carver') ac.hideGhost();

    // 0. Holding Gas Station Fuel Nozzle -> Refuel Renault Master or Return to Pump
    if (this.activePump) {
      this.rayResult = null;
      if (this.nearTruckPart?.kind === 'TRUCK_FUEL_CAP') {
        this.truck.setFuelCapOpen(true);
        this.currentAction = { ...baseCtx, id: 'REFUEL_TRUCK', label: 'REMPLIR', icon: 'fuel' };
        return;
      }
      if (this.nearPump && this.nearPump.id === this.activePump.id) {
        this.currentAction = { ...baseCtx, id: 'RETURN_NOZZLE', label: 'RACCROCHER', icon: 'fuel' };
        return;
      }
      this.currentAction = { ...baseCtx, id: 'HOLDING_NOZZLE', label: 'VERS FOURGON', icon: 'fuel' };
      return;
    }

    // 1. Sled towing
    if (s.isTowed) {
      this.rayResult = null;
      this.currentAction = { ...baseCtx, id: 'RELEASE_SLED', label: 'RELEASE', icon: 'sled', canSledToggle: true };
      return;
    }

    // 2. VAN KEYS TOOL MODE
    if (tool === 'truck_keys') {
      this.rayResult = null;
      if (showEnterTruck) {
        this.currentAction = { ...baseCtx, id: 'ENTER_TRUCK', label: 'CONDUIRE', icon: 'keys' };
        return;
      }
      this.currentAction = { ...baseCtx, id: 'TRUCK_KEYS_HONK', label: 'KLX / CLÉS', icon: 'keys' };
      return;
    }

    // 3. PLACE AUTO-CARVER TOOL MODE
    if (tool === 'carver') {
      this.rayResult = null;
      const sinY = Math.sin(this.physics.player.yaw);
      const cosY = Math.cos(this.physics.player.yaw);
      const gx = p.x - sinY * 4.8;
      const gz = p.z - cosY * 4.8;
      const gyaw = this.physics.player.yaw + Math.PI;
      const qb = this.sceneManager.stations.quarry.bounds;
      const bb = this.sceneManager.stations.bench.bounds;
      const valid =
        gx > -115 && gx < 120 && gz > 106 && gz < 142 &&
        !(gx > qb.minX - 2 && gx < qb.maxX + 2 && gz > qb.minZ - 2 && gz < qb.maxZ + 2) &&
        !(gx > bb.minX - 2.2 && gx < bb.maxX + 2.2 && gz > bb.minZ - 2.2 && gz < bb.maxZ + 2);
      this.carverPreview = { x: gx, z: gz, yaw: gyaw, valid };
      ac.updateGhost(gx, gz, gyaw, valid);
      this.currentAction = { ...baseCtx, id: 'PLACE_CARVER', label: ac.placed ? 'MOVE SAW' : 'PLACE SAW', icon: 'carver' };
      return;
    }

    // 4. BLOCK VACUUM & LAUNCHER CANNON TOOL MODE
    if (tool === 'vacuum') {
      this.rayResult = this.vacuumMode === 'SPIT' ? this.raycastPyramid(VACUUM_RAYCAST_RANGE) : null;
      this.currentAction = {
        ...baseCtx,
        id: this.vacuumMode === 'SUCTION' ? 'VAC_SUCTION' : 'VAC_SPIT',
        label: this.vacuumMode === 'SUCTION' ? 'ASPIRER' : 'EXPULSER',
        icon: this.vacuumMode === 'SUCTION' ? 'vacuum' : 'spit',
        showVacuumToggle: true
      };
      return;
    }

    // 5. ROCK DRILL / JACKHAMMER TOOL MODE
    if (tool === 'drill') {
      this.rayResult = null;
      const pTier = this.state.getPickaxeStats();
      const label = pTier.toolKind === 'jackhammer' ? 'MARTEAU' : (pTier.toolKind === 'drill' ? 'FOREUSE' : 'PIOCHER');
      this.currentAction = {
        ...baseCtx,
        id: distQuarry < 8.0 ? 'MINE' : 'SWING_PICK',
        label,
        icon: pTier.toolKind === 'pickaxe' ? 'pickaxe' : 'drill'
      };
      return;
    }

    // 6. HANDS / INTERACTIVE WORLD MODE (Renault Master doors, Village doors, Light switches, Gas Pumps, Stations, Pyramid)
    const showModeToggle = nearPyramid || inv.carved > 0 || this.state.sandbox;

    // 6a. Renault Master L2H2 Four Independent Articulated Door Systems
    if (this.nearTruckPart) {
      if (this.nearTruckPart.kind === 'TRUCK_DOOR_L') {
        this.currentAction = {
          ...baseCtx,
          id: 'TOGGLE_TRUCK_DOOR_L',
          label: this.truck.leftDoorOpen ? 'FERMER G' : 'OUVRIR G',
          icon: 'door',
          showModeToggle
        };
        return;
      }
      if (this.nearTruckPart.kind === 'TRUCK_DOOR_R') {
        this.currentAction = {
          ...baseCtx,
          id: 'TOGGLE_TRUCK_DOOR_R',
          label: this.truck.rightDoorOpen ? 'FERMER D' : 'OUVRIR D',
          icon: 'door',
          showModeToggle
        };
        return;
      }
      if (this.nearTruckPart.kind === 'VAN_SLIDING_DOOR') {
        this.currentAction = {
          ...baseCtx,
          id: 'TOGGLE_VAN_SLIDING',
          label: this.truck.slidingDoorOpen ? 'FERMER LAT.' : 'COULISSANTE',
          icon: 'door',
          showModeToggle
        };
        return;
      }
      if (this.nearTruckPart.kind === 'VAN_REAR_L') {
        this.currentAction = {
          ...baseCtx,
          id: 'TOGGLE_VAN_REAR_L',
          label: this.truck.rearLeftDoorOpen ? 'FERMER AR G' : 'PORTE AR G',
          icon: 'door',
          showModeToggle
        };
        return;
      }
      if (this.nearTruckPart.kind === 'VAN_REAR_R') {
        this.currentAction = {
          ...baseCtx,
          id: 'TOGGLE_VAN_REAR_R',
          label: this.truck.rearRightDoorOpen ? 'FERMER AR D' : 'PORTE AR D',
          icon: 'door',
          showModeToggle
        };
        return;
      }
    }

    // 6b. Gas Station Pump Nozzle Grab (any of the 12 pumps!)
    if (this.nearPump) {
      this.currentAction = {
        ...baseCtx,
        id: 'GRAB_NOZZLE',
        label: `POMPE #${this.nearPump.id}`,
        icon: 'fuel',
        showFuelTypeToggle: true
      };
      return;
    }

    // 6c. Village Building Hinged Doors & Interior Light Switches
    if (this.nearSwitch) {
      this.currentAction = {
        ...baseCtx,
        id: 'TOGGLE_LIGHT',
        label: this.nearSwitch.isOn ? 'ÉTEINDRE' : 'ALLUMER',
        icon: 'light'
      };
      return;
    }
    if (this.nearDoor) {
      this.currentAction = {
        ...baseCtx,
        id: 'TOGGLE_BUILDING_DOOR',
        label: this.nearDoor.open ? 'FERMER' : 'OUVRIR',
        icon: 'door'
      };
      return;
    }

    // 6d. Pyramid manual placement / removal
    this.rayResult = this.raycastPyramid(BASE_RAYCAST_RANGE);
    if (this.placeMode === 'REMOVE' && this.rayResult?.hitCell) {
      this.currentAction = { ...baseCtx, id: 'REMOVE', label: 'REMOVE', icon: 'remove', showModeToggle: true };
      return;
    }
    if (this.placeMode === 'PLACE' && this.rayResult?.placeCell && (inv.carved > 0 || this.state.sandbox)) {
      this.currentAction = { ...baseCtx, id: 'PLACE', label: 'PLACE', icon: 'place', showModeToggle: true };
      return;
    }

    // 6e. Placed Auto-Carver machine
    if (distCarver < 4.5) {
      if (inv.rough > 0 && ac.inputQueue < ac.hopperCapacity) {
        this.currentAction = { ...baseCtx, id: 'FEED_CARVER', label: 'FEED SAW', icon: 'carver', showModeToggle };
        return;
      }
      if (ac.outputStack > 0 && totalHeld < carryCap) {
        this.currentAction = { ...baseCtx, id: 'TAKE_CARVER', label: 'GRAB SAW', icon: 'grab', showModeToggle };
        return;
      }
    }

    // 6f. Carving workbench
    if (distBench < 4.2 && inv.rough > 0) {
      this.currentAction = { ...baseCtx, id: 'CARVE', label: 'CARVE', icon: 'chisel', showModeToggle };
      return;
    }

    // 6g. Wooden cargo sled
    if (distSled < 4.5) {
      if (inv.carved > 0 && s.blocksCount < s.maxCapacity) {
        this.currentAction = { ...baseCtx, id: 'LOAD', label: 'LOAD', icon: 'load', canSledToggle: true, showModeToggle };
        return;
      }
      if (s.blocksCount > 0 && totalHeld < carryCap) {
        this.currentAction = { ...baseCtx, id: 'UNLOAD', label: 'GRAB', icon: 'grab', canSledToggle: true, showModeToggle };
        return;
      }
      this.currentAction = { ...baseCtx, id: 'PULL_SLED', label: 'PULL SLED', icon: 'sled', canSledToggle: true, showModeToggle };
      return;
    }

    // 6h. Quarry cliff proximity
    if (distQuarry < 7.2) {
      const pTier = this.state.getPickaxeStats();
      this.currentAction = {
        ...baseCtx,
        id: 'MINE',
        label: pTier.toolKind === 'jackhammer' ? 'MARTEAU' : (pTier.toolKind === 'drill' ? 'FOREUSE' : 'PIOCHER'),
        icon: pTier.toolKind === 'pickaxe' ? 'pickaxe' : 'drill',
        showModeToggle
      };
      return;
    }

    // 6i. Fallen rocks nearby
    const nearRock = this.physics.findNearestQuarryRock(p, 3.6);
    if (nearRock && totalHeld < carryCap) {
      this.currentAction = { ...baseCtx, id: 'GRAB', label: 'GRAB', icon: 'grab', showModeToggle };
      return;
    }

    if (this.rayResult?.placeCell) {
      this.currentAction = { ...baseCtx, id: 'PLACE', label: 'PLACE', icon: 'place', showModeToggle: true };
    } else {
      this.currentAction = { ...baseCtx, id: 'SWING_PICK', label: 'ACTION', icon: 'hands', showModeToggle };
    }
  }

  /** Starts the crisp multi-phase procedural Pickaxe swing (windup -> strike -> hitstop -> recover) */
  _startPickaxeSwing(onImpact) {
    if (this.pickAnim.phase !== 'idle' && this.pickAnim.phase !== 'recover') return;
    this.pickAnim.phase = 'windup';
    this.pickAnim.t = 0;
    this.pickAnim.pendingImpact = onImpact || null;
  }

  triggerPrimaryAction(isInitialPress = false) {
    if (this.actionCooldown > 0) return;

    const act = this.currentAction.id;
    const inv = this.state.inventory;
    const s = this.physics.sled;
    const ac = this.autoCarver;
    const pickStats = this.state.getPickaxeStats();
    const bpStats = this.state.getBackpackStats();
    const vacStats = this.state.getVacuumStats();

    // RENAULT MASTER UTILITY VAN INTERACTIONS
    if (act === 'TOGGLE_TRUCK_DOOR_L' && isInitialPress) {
      const open = this.truck.toggleLeftDoor();
      this.handReachT = 1.0;
      this.callbacks.onToast?.(open ? 'Portière conducteur ouverte — appuyez sur CONDUIRE !' : 'Portière conducteur fermée');
      this.actionCooldown = 0.28;
      this.callbacks.onActionContextChanged?.(this.currentAction, this.placeMode, this.vacuumMode);
      return;
    }
    if (act === 'TOGGLE_TRUCK_DOOR_R' && isInitialPress) {
      const open = this.truck.toggleRightDoor();
      this.handReachT = 1.0;
      this.callbacks.onToast?.(open ? 'Portière passager ouverte' : 'Portière passager fermée');
      this.actionCooldown = 0.28;
      return;
    }
    if (act === 'TOGGLE_VAN_SLIDING' && isInitialPress) {
      const open = this.truck.toggleSlidingDoor();
      this.handReachT = 1.0;
      this.callbacks.onToast?.(open ? 'Porte latérale coulissante ouverte — chargez jusqu’à 80 blocs !' : 'Porte latérale coulissante fermée');
      this.actionCooldown = 0.40;
      return;
    }
    if (act === 'TOGGLE_VAN_REAR_L' && isInitialPress) {
      const open = this.truck.toggleRearLeftDoor();
      this.handReachT = 1.0;
      this.callbacks.onToast?.(open ? 'Porte arrière gauche ouverte (110°)' : 'Porte arrière gauche fermée');
      this.actionCooldown = 0.28;
      return;
    }
    if (act === 'TOGGLE_VAN_REAR_R' && isInitialPress) {
      const open = this.truck.toggleRearRightDoor();
      this.handReachT = 1.0;
      this.callbacks.onToast?.(open ? 'Porte arrière droite ouverte (110°)' : 'Porte arrière droite fermée');
      this.actionCooldown = 0.28;
      return;
    }
    if (act === 'ENTER_TRUCK' && isInitialPress) {
      this.enterTruckCab();
      this.actionCooldown = 0.35;
      return;
    }
    if (act === 'TRUCK_KEYS_HONK' && isInitialPress) {
      this.keyJingleT = 1.0;
      const locked = this.truck.honkAndFlash();
      const dist = Math.round(Math.hypot(this.physics.player.position.x - this.truck.position.x, this.physics.player.position.z - this.truck.position.z));
      this.callbacks.onToast?.(`🔑 Renault Master (${dist}m) — ${locked ? 'Verrouillé' : 'Déverrouillé'} · Klaxon !`);
      this.actionCooldown = 0.4;
      return;
    }

    // VILLAGE DOORS, LIGHT SWITCHES & 12-PUMP GAS STATION
    if (act === 'TOGGLE_BUILDING_DOOR' && isInitialPress && this.nearDoor) {
      this.handReachT = 1.0;
      const open = this.nearDoor.toggle();
      if (this.nearDoor.partner) {
        this.nearDoor.partner.open = open;
      }
      this.actionCooldown = 0.25;
      return;
    }
    if (act === 'TOGGLE_LIGHT' && isInitialPress && this.nearSwitch) {
      this.handReachT = 1.0;
      const isOn = this.nearSwitch.toggle();
      this.callbacks.onToast?.(`${this.nearSwitch.name}: Lumière ${isOn ? 'allumée 💡' : 'éteinte'}`);
      this.actionCooldown = 0.25;
      return;
    }
    if (act === 'GRAB_NOZZLE' && isInitialPress && this.nearPump) {
      this.activePump = this.nearPump;
      this.activePump.litersDispensed = 0;
      this.activePump.eurosCost = 0;
      const ft = FUEL_TYPES.find((f) => f.id === this.selectedFuelId) || FUEL_TYPES[0];
      this.vmNozzleBodyMat.color.setHex(ft.colorHex);
      this.village.setActivePumpVisual(this.activePump, this.selectedFuelId, 0, 0);
      this.audio.playDoorOpen(true);
      this.callbacks.onToast?.(`Pompe #${this.activePump.id} (${ft.label}) en main — approchez du réservoir du camion !`);
      this.actionCooldown = 0.3;
      this.callbacks.onActionContextChanged?.(this.currentAction, this.placeMode, this.vacuumMode);
      return;
    }
    if (act === 'RETURN_NOZZLE' && isInitialPress) {
      this.returnFuelNozzle();
      this.actionCooldown = 0.3;
      return;
    }
    if (act === 'REFUEL_TRUCK' && this.activePump) {
      const ft = FUEL_TYPES.find((f) => f.id === this.selectedFuelId) || FUEL_TYPES[0];
      const added = this.truck.addFuel(1.6);
      if (added > 0.001) {
        this.activePump.litersDispensed += added;
        this.activePump.eurosCost = this.activePump.litersDispensed * ft.pricePerLiter;
        this.village.setActivePumpVisual(this.activePump, this.selectedFuelId, this.activePump.litersDispensed, this.activePump.eurosCost);
        this.audio.playFuelFlow();
        this.actionCooldown = 0.1;
      } else {
        if (isInitialPress) this.callbacks.onToast?.('Réservoir plein (F) ! Raccrochez le pistolet.');
        this.actionCooldown = 0.35;
      }
      return;
    }

    if (act === 'RELEASE_SLED' || act === 'PULL_SLED') {
      if (isInitialPress) this.togglePullSled();
      this.actionCooldown = 0.35;
      return;
    }

    // PLACE AUTO-CARVER MACHINE
    if (act === 'PLACE_CARVER') {
      if (!isInitialPress) return;
      if (!this.carverPreview.valid) {
        this.callbacks.onToast?.('Placez la machine sur du sable plat près du chantier !');
        this.actionCooldown = 0.35;
        return;
      }
      ac.placeAt(this.carverPreview.x, this.carverPreview.z, this.carverPreview.yaw);
      ac.hideGhost();
      this.audio.playStoneThud(0.82);
      this.physics.spawnDustCloud(ac.position, 6, 0xf2dab0, 2.4);
      this.callbacks.onToast?.('Machine de taille posée !');
      this.callbacks.onSelectTool?.(this.state.upgrades.vacuum > 0 ? 'vacuum' : 'hands');
      this.callbacks.onStatsChanged?.();
      this.actionCooldown = 0.4;
      return;
    }

    // VACUUM SUCTION MODE
    if (act === 'VAC_SUCTION') {
      const cap = this.state.getCarryCapacity();
      const freeSpace = cap - (inv.rough + inv.carved);
      if (freeSpace <= 0) {
        if (isInitialPress) this.callbacks.onToast?.('Sac plein ! Passez en mode EXPULSER.');
        this.actionCooldown = 0.35;
        return;
      }

      const nozzlePos = this._getHandWorldPos();
      let pulled = 0;

      // 1. Pull from Auto-Carver output
      if (ac.placed && ac.outputStack > 0 && this._isAimingNear(ac.getOutputWorldPos(this._tmpV2), vacStats.range, 0.55)) {
        const take = ac.takeCarved(Math.min(freeSpace, vacStats.batch));
        if (take > 0) {
          pulled += take;
          this._spawnFlyingBlock(ac.getOutputWorldPos(), nozzlePos, false, 0.28, () => {
            inv.carved += take;
            this.callbacks.onStatsChanged?.();
          }, 0.22);
        }
      }
      // 2. Pull from open Cargo Truck bed
      if (pulled === 0 && this.truck.tailgateOpen && this.truck.blocksCount > 0 &&
          this._isAimingNear(this.truck.getCargoBedWorldPos(this._tmpV2), vacStats.range, 0.55)) {
        const take = this.truck.unloadBlocks(Math.min(freeSpace, vacStats.batch));
        if (take > 0) {
          pulled += take;
          this._spawnFlyingBlock(this.truck.getCargoBedWorldPos(), nozzlePos, false, 0.28, () => {
            inv.carved += take;
            this.callbacks.onStatsChanged?.();
          }, 0.22);
        }
      }
      // 3. Pull from Wooden Sled
      if (pulled === 0 && s.blocksCount > 0 && this._isAimingNear(s.position, vacStats.range, 0.52)) {
        const take = Math.min(s.blocksCount, freeSpace, vacStats.batch);
        if (take > 0) {
          s.blocksCount -= take;
          this.physics.syncSledCargoVisuals();
          pulled += take;
          const deckPos = s.position.clone().add(new THREE.Vector3(0, 0.9, 0));
          this._spawnFlyingBlock(deckPos, nozzlePos, false, 0.25, () => {
            inv.carved += take;
            this.callbacks.onStatsChanged?.();
          }, 0.22);
        }
      }
      // 4. Pull fallen quarry rocks
      if (pulled === 0) {
        const pPos = this.physics.player.position;
        for (const r of this.physics.quarryRocks) {
          if (pulled >= Math.min(freeSpace, vacStats.batch)) break;
          if (!r.active || r.age < 0.14) continue;
          const d = Math.hypot(r.pos.x - pPos.x, r.pos.z - pPos.z);
          if (d <= vacStats.range && (d < 3.6 || this._isAimingNear(r.pos, vacStats.range, 0.65))) {
            const start = r.pos.clone();
            this.physics.consumeQuarryRock(r);
            pulled++;
            this._spawnFlyingBlock(start, nozzlePos, true, 0.35, () => {
              if (inv.rough + inv.carved < this.state.getCarryCapacity()) {
                inv.rough++;
                this.callbacks.onStatsChanged?.();
              }
            }, 0.22);
          }
        }
      }

      this.audio.playVacuumSuction();
      this.actionCooldown = vacStats.rate;
      if (pulled > 0) {
        this.audio.playPickup(2);
        this.callbacks.onStatsChanged?.();
      }
      return;
    }

    // VACUUM SPIT LAUNCHER MODE (supports Auto-Carver, Bench, Open Truck Bed, Sled, & Pyramid!)
    if (act === 'VAC_SPIT') {
      const nozzlePos = this._getHandWorldPos();

      // Target A: Auto-Carver Hopper
      if (ac.placed && inv.rough > 0 && ac.inputQueue < ac.hopperCapacity &&
          this._isAimingNear(ac.position, vacStats.range + 1.5, 0.52)) {
        const send = Math.min(inv.rough, ac.hopperCapacity - ac.inputQueue, vacStats.batch);
        inv.rough -= send;
        this.vacRecoilT = 1.0;
        this.audio.playVacuumSpit();
        this.actionCooldown = vacStats.rate;
        this._spawnFlyingBlock(nozzlePos, ac.getHopperWorldPos(), true, 0.85, () => {
          ac.loadRough(send);
          this.audio.playRockClack(0.7);
          this.callbacks.onStatsChanged?.();
        }, 0.25);
        this.callbacks.onStatsChanged?.();
        return;
      }

      // Target B: Open Cargo Truck Bed (60 blocks!)
      if (this.truck.tailgateOpen && inv.carved > 0 && this.truck.blocksCount < this.truck.maxCapacity &&
          this._isAimingNear(this.truck.getCargoBedWorldPos(this._tmpV2), vacStats.range + 2.0, 0.55)) {
        const send = Math.min(inv.carved, this.truck.maxCapacity - this.truck.blocksCount, vacStats.batch);
        inv.carved -= send;
        this.vacRecoilT = 1.0;
        this.audio.playVacuumSpit();
        this.actionCooldown = vacStats.rate;
        this._spawnFlyingBlock(nozzlePos, this.truck.getCargoBedWorldPos(), false, 1.05, () => {
          this.truck.loadBlocks(send);
          this.audio.playStoneThud(1.25);
          this.callbacks.onStatsChanged?.();
        }, 0.26);
        this.callbacks.onStatsChanged?.();
        return;
      }

      // Target C: Carving Bench
      const bPos = this.sceneManager.stations.bench.position;
      if (inv.rough > 0 && this._isAimingNear(bPos, vacStats.range, 0.45)) {
        const send = Math.min(inv.rough, vacStats.batch);
        inv.rough -= send;
        this.vacRecoilT = 1.0;
        this.audio.playVacuumSpit();
        this.actionCooldown = vacStats.rate * 1.2;
        const target = new THREE.Vector3(bPos.x - 0.2, bPos.y + 1.5, bPos.z);
        this._spawnFlyingBlock(nozzlePos, target, true, 0.75, () => {
          inv.carved += send;
          this.state.stats.stonesCarved += send;
          this.state.deben += send;
          this.audio.playChiselScrape();
          this.physics.spawnParticles(target, 6, 0xf3d79b, 2.5, -11, 0.35, 0.7);
          this.callbacks.onStatsChanged?.();
        }, 0.24);
        this.callbacks.onStatsChanged?.();
        return;
      }

      // Target D: Wooden Sled
      if (inv.carved > 0 && s.blocksCount < s.maxCapacity &&
          this._isAimingNear(s.position, vacStats.range + 1.5, 0.5)) {
        const send = Math.min(inv.carved, s.maxCapacity - s.blocksCount, vacStats.batch);
        inv.carved -= send;
        this.vacRecoilT = 1.0;
        this.audio.playVacuumSpit();
        this.actionCooldown = vacStats.rate;
        const deckPos = s.position.clone().add(new THREE.Vector3(0, 1.0, 0));
        this._spawnFlyingBlock(nozzlePos, deckPos, false, 0.95, () => {
          s.blocksCount = Math.min(s.maxCapacity, s.blocksCount + send);
          this.physics.syncSledCargoVisuals();
          this.audio.playStoneThud(1.3);
          this.callbacks.onStatsChanged?.();
        }, 0.25);
        this.callbacks.onStatsChanged?.();
        return;
      }

      // Target E: Pyramid Ghost Slot
      if (this.rayResult?.placeCell && (inv.carved > 0 || this.state.sandbox)) {
        this.vacRecoilT = 1.0;
        this._executePyramidPlacement(vacStats.rate, true);
        return;
      }

      if (isInitialPress) {
        this.callbacks.onToast?.('Visez la Machine, la Benne ouverte, le Traîneau ou la Pyramide !');
      }
      this.actionCooldown = 0.28;
      return;
    }

    // STEP 1: QUARRYING (Weighty Multi-Phase Pickaxe Swing / Auger Drill / Pneumatic Jackhammer)
    if (act === 'MINE') {
      this.actionCooldown = pickStats.swingCooldown;
      const strikePt = this.sceneManager.stations.quarry.strikeTarget.clone();
      strikePt.y = Math.max(1.5, Math.min(4.8, this.physics.player.position.y + 2.1));
      strikePt.z = Math.max(115, Math.min(129, this.physics.player.position.z));

      const applyRockImpact = () => {
        this.drillVibe = 1.0;
        if (pickStats.toolKind === 'jackhammer') this.audio.playJackhammer();
        else if (pickStats.toolKind === 'drill') this.audio.playDrillAuger();
        else this.audio.playPickaxeStrike();

        this.physics.spawnQuarryRocks(strikePt, pickStats.rocksPerStrike);
        const sparkCount = pickStats.toolKind === 'jackhammer' ? 12 : (pickStats.toolKind === 'drill' ? 9 : 7);
        this.physics.spawnParticles(strikePt, sparkCount, 0xffe07d, 4.6, -12.0, 0.34, 0.68);
        this.physics.spawnDustCloud(strikePt, pickStats.toolKind === 'jackhammer' ? 6 : 4, 0xebd09a, 1.95);
        this.state.stats.stonesQuarried += pickStats.rocksPerStrike;
        this.callbacks.onStatsChanged?.();
      };

      if (pickStats.toolKind === 'pickaxe') {
        this._startPickaxeSwing(applyRockImpact);
      } else {
        applyRockImpact();
      }
      return;
    }

    // Practice/Air Pickaxe Swing or Hand Reach when not at quarry
    if (act === 'SWING_PICK') {
      if (this.state.activeTool === 'drill' && pickStats.toolKind === 'pickaxe') {
        this._startPickaxeSwing(() => { this.audio.playUiClick(); });
        this.actionCooldown = pickStats.swingCooldown;
      } else {
        this.handReachT = 1.0;
        if (isInitialPress && this.state.activeTool === 'drill') {
          this.callbacks.onToast?.('Approchez-vous de la falaise de la Carrière à l’Ouest !');
        }
        this.actionCooldown = 0.35;
      }
      return;
    }

    if (act === 'GRAB') {
      const rock = this.physics.findNearestQuarryRock(this.physics.player.position, 3.8);
      if (rock && inv.rough + inv.carved < this.state.getCarryCapacity()) {
        this.handReachT = 1.0;
        this._scoopRock(rock);
        this.actionCooldown = 0.1;
      }
      return;
    }

    if (act === 'FEED_CARVER') {
      if (inv.rough <= 0 || ac.inputQueue >= ac.hopperCapacity) return;
      const send = Math.min(inv.rough, ac.hopperCapacity - ac.inputQueue, Math.max(pickStats.transferBatch, bpStats.pickupBatch));
      inv.rough -= send;
      this.handReachT = 1.0;
      this.actionCooldown = 0.14;
      this.audio.playPickup(1);
      this._spawnFlyingBlock(this._getHandWorldPos(), ac.getHopperWorldPos(), true, 0.55, () => {
        ac.loadRough(send);
        this.audio.playRockClack(0.75);
        this.callbacks.onStatsChanged?.();
      });
      this.callbacks.onStatsChanged?.();
      return;
    }

    if (act === 'TAKE_CARVER') {
      const free = this.state.getCarryCapacity() - (inv.rough + inv.carved);
      if (ac.outputStack <= 0 || free <= 0) return;
      const take = ac.takeCarved(Math.min(free, Math.max(pickStats.transferBatch, bpStats.pickupBatch)));
      this.handReachT = 1.0;
      this.actionCooldown = 0.12;
      this.audio.playPickup(3);
      this._spawnFlyingBlock(ac.getOutputWorldPos(), this._getHandWorldPos(), false, 0.45, () => {
        inv.carved += take;
        this.callbacks.onStatsChanged?.();
      });
      this.callbacks.onStatsChanged?.();
      return;
    }

    if (act === 'CARVE') {
      if (inv.rough <= 0) return;
      this.swingT = 1.0;
      this.actionCooldown = pickStats.carveCooldown;
      this.audio.playChiselScrape();

      const bp = this.sceneManager.stations.bench.position;
      this.sceneManager.benchRoughBlockMesh.visible = false;
      this.sceneManager.benchCarvedBlockMesh.visible = true;
      const chipPt = this._tmpV.set(bp.x - 0.2, bp.y + 1.55, bp.z);
      this.physics.spawnParticles(chipPt, 8, 0xf3d79b, 2.8, -11.5, 0.42, 0.72);
      this.physics.spawnParticles(chipPt, 3, 0xffe48a, 3.6, -12.0, 0.25, 0.48);
      this.physics.spawnDustCloud(chipPt, 2, 0xf6e4be, 1.05);

      const batch = Math.min(inv.rough, pickStats.carveBatch);
      inv.rough -= batch;
      inv.carved += batch;
      this.state.stats.stonesCarved += batch;
      this.state.deben += batch;
      this.audio.playPickup(2);
      this.callbacks.onStatsChanged?.();
      return;
    }

    if (act === 'LOAD') {
      if (inv.carved <= 0 || s.blocksCount >= s.maxCapacity) return;
      const toLoad = Math.min(inv.carved, s.maxCapacity - s.blocksCount, Math.max(pickStats.transferBatch, bpStats.pickupBatch));
      inv.carved -= toLoad;
      this.handReachT = 1.0;
      this.actionCooldown = 0.12;
      this.audio.playPickup(1);

      const deckPos = s.position.clone().add(new THREE.Vector3(0, 0.9, 0));
      this._spawnFlyingBlock(this._getHandWorldPos(), deckPos, false, 0.72, () => {
        s.blocksCount = Math.min(s.maxCapacity, s.blocksCount + toLoad);
        this.physics.syncSledCargoVisuals();
        this.audio.playStoneThud(1.35);
        this.callbacks.onStatsChanged?.();
      });
      this.callbacks.onStatsChanged?.();
      return;
    }

    if (act === 'UNLOAD') {
      const freeSpace = this.state.getCarryCapacity() - (inv.rough + inv.carved);
      if (s.blocksCount <= 0 || freeSpace <= 0) return;
      const toGrab = Math.min(s.blocksCount, freeSpace, Math.max(pickStats.transferBatch, bpStats.pickupBatch));
      s.blocksCount -= toGrab;
      this.physics.syncSledCargoVisuals();
      this.handReachT = 1.0;
      this.actionCooldown = 0.12;
      this.audio.playPickup(3);

      const deckPos = s.position.clone().add(new THREE.Vector3(0, 0.95, 0));
      this._spawnFlyingBlock(deckPos, this._getHandWorldPos(), false, 0.55, () => {
        inv.carved += toGrab;
        this.callbacks.onStatsChanged?.();
      });
      this.callbacks.onStatsChanged?.();
      return;
    }

    if (act === 'PLACE') {
      if (!this.rayResult?.placeCell) return;
      if (!this.state.sandbox && inv.carved <= 0) {
        if (isInitialPress) this.callbacks.onToast?.('Taillez des blocs ou prenez-en depuis le camion / traîneau !');
        this.actionCooldown = 0.35;
        return;
      }
      this.handReachT = 1.0;
      this._executePyramidPlacement(bpStats.placeCooldown, false);
      return;
    }

    if (act === 'REMOVE' && this.rayResult?.hitCell) {
      const { gx, y, gz } = this.rayResult.hitCell;
      if (this.pyramid.removeBlock(gx, y, gz)) {
        this.handReachT = 1.0;
        this.actionCooldown = 0.18;
        const wc = this.pyramid.cellToWorld(gx, y, gz);
        this.physics.spawnParticles(wc, 6, 0xe8c78a, 2.5, -8.5, 0.4, 0.85);
        this.audio.playRockClack(0.85);
        if (!this.state.sandbox && inv.rough + inv.carved < this.state.getCarryCapacity()) inv.carved++;
        this.callbacks.onStatsChanged?.();
      }
      return;
    }
  }

  _executePyramidPlacement(cooldown, fromVacuumLauncher = false) {
    const inv = this.state.inventory;
    const { gx, y, gz } = this.rayResult.placeCell;
    const brushCells = this.pyramid.getBrushCells(gx, y, gz, this.state.selectedBrush, this.physics.player.yaw);

    const pPos = this.physics.player.position;
    const validTargets = [];
    for (const c of brushCells) {
      if (this.pyramid.isOccupied(c.gx, c.y, c.gz)) continue;
      const wc = this.pyramid.cellToWorld(c.gx, c.y, c.gz, this._tmpV);
      const insidePlayer =
        Math.abs(wc.x - pPos.x) < BLOCK_SIZE * 0.5 + 0.25 &&
        Math.abs(wc.z - pPos.z) < BLOCK_SIZE * 0.5 + 0.25 &&
        wc.y + BLOCK_SIZE * 0.5 > pPos.y + 0.15 &&
        wc.y - BLOCK_SIZE * 0.5 < pPos.y + this.physics.player.height - 0.1;
      if (!insidePlayer) validTargets.push(c);
    }

    if (validTargets.length === 0) return;
    const maxPlace = this.state.sandbox ? validTargets.length : Math.min(validTargets.length, inv.carved);
    if (maxPlace <= 0) return;

    if (!this.state.sandbox) inv.carved -= maxPlace;
    this.actionCooldown = cooldown;
    if (fromVacuumLauncher) this.audio.playVacuumSpit();

    const handPos = this._getHandWorldPos();
    for (let i = 0; i < maxPlace; i++) {
      const cell = validTargets[i];
      const targetWorld = this.pyramid.cellToWorld(cell.gx, cell.y, cell.gz);
      const isFirst = i === 0;
      this._spawnFlyingBlock(handPos, targetWorld, false, fromVacuumLauncher ? 0.95 : 0.65, () => {
        if (this.pyramid.placeBlock(cell.gx, cell.y, cell.gz)) {
          this.state.stats.blocksPlacedTotal++;
          if (!this.state.sandbox) this.state.deben += 4;
          if (isFirst) {
            this.audio.playStoneThud(0.95 + Math.random() * 0.12);
            this.physics.spawnParticles(targetWorld, 8, 0xf1d69c, 2.2, -9.5, 0.45, 0.9);
            this.physics.spawnDustCloud(targetWorld, 5, 0xf5e2b8, 2.15);
          }
          if (this.pyramid.apexPlaced && !this.state.stats.immortalVizierUnlocked) {
            this.state.stats.immortalVizierUnlocked = true;
            this.audio.playQuestChime();
            this.callbacks.onToast?.('CROWNED THE GOLDEN PYRAMIDION! IMMORTAL VIZIER!');
          }
          this.callbacks.onStatsChanged?.();
        }
      }, fromVacuumLauncher ? 0.24 : ANIM_DURATION);
    }
    this.callbacks.onStatsChanged?.();
  }

  _scoopRock(rock) {
    const startPos = rock.pos.clone();
    this.physics.consumeQuarryRock(rock);
    this.audio.playPickup(0);

    const handPos = this._getHandWorldPos();
    this._spawnFlyingBlock(startPos, handPos, true, 0.42, () => {
      if (this.state.inventory.rough + this.state.inventory.carved < this.state.getCarryCapacity()) {
        this.state.inventory.rough++;
        this.callbacks.onStatsChanged?.();
      }
    }, 0.24);
  }

  update(dt) {
    const p = this.physics.player;
    const s = this.physics.sled;

    // A. DRIVING MODE (Seated inside the Diegetic Cargo Truck Cab!)
    if (this.truck.driverSeated) {
      let throttle = 0;
      if (this.pedalGas || this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
      if (this.pedalBrake || this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;
      if (Math.abs(this.joyVec.y) > 0.25 && !this.pedalGas && !this.pedalBrake) {
        throttle = this.joyVec.y;
      }

      let steer = -this.joyVec.x; // joy left (-x) -> positive steerAngle (turn left)
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
      this.truck.inputThrottle = Math.max(-1, Math.min(1, throttle));
      this.truck.inputSteer = Math.max(-1, Math.min(1, steer));

      this.truck.update(dt);
      this.village.update(dt, this.truck.position);
      this.autoCarver.update(dt, this.truck.position, this.state, () => this.callbacks.onStatsChanged?.());
      this.physics._updateParticles(dt);

      // Lock player coordinates to truck cab & position camera cleanly in driver's seat!
      p.position.copy(this.truck.position);
      const eye = this.truck.getDriverEyeWorldPos(this._tmpV);
      this.camera.position.copy(eye);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.truck.yaw + Math.PI + this.driverLookYaw;
      this.camera.rotation.x = this.driverLookPitch;
      this.camera.rotation.z = 0;

      this.vmRoot.visible = false;
      for (const gs of this.ghostSlots) gs.group.visible = false;
      this._updateFlyingBlocks(dt);
      this.callbacks.onTruckHudTick?.();
      return;
    }

    // B. ON-FOOT MODE
    // 1. Update truck doors/idle physics & village doors/lights
    this.truck.update(dt);
    this.village.update(dt, p.position);

    // 2. Smooth 0.3s sled attach lerp
    if (this.sledAttachLerp.active) {
      this.sledAttachLerp.t += dt / ANIM_DURATION;
      const e = easeOutCubic(this.sledAttachLerp.t);
      p.position.lerpVectors(this.sledAttachLerp.startPos, this.sledAttachLerp.targetPos, e);
      p.visualY = p.position.y;
      if (this.sledAttachLerp.t >= 1) this.sledAttachLerp.active = false;
    }

    // 3. Movement input
    let moveFwd = this.joyVec.y;
    let moveRight = this.joyVec.x;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveFwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

    if (!this.sledAttachLerp.active) {
      this.physics.update(dt, moveFwd, moveRight, this.wantsJump);
    }

    // Auto-return fuel nozzle if player walks too far from pump (> 10m hose length)
    if (this.activePump) {
      const hoseDist = Math.hypot(p.position.x - this.activePump.position.x, p.position.z - this.activePump.position.z);
      if (hoseDist > 10.5) {
        this.returnFuelNozzle();
      }
    }

    // 4. First-person camera with subtle drilling/impact shake
    const horizSpeed = Math.hypot(p.velocity.x, p.velocity.z);
    if (horizSpeed > 0.35 && p.grounded) {
      this.bobPhase += dt * (s.isTowed ? 7.2 : 10.2);
    }
    const bobY = Math.sin(this.bobPhase) * 0.035 * Math.min(1, horizSpeed / 5);
    let shakeX = 0, shakeY = 0;
    if (this.drillVibe > 0) {
      this.drillVibe = Math.max(0, this.drillVibe - dt * 5.2);
      const amp = this.drillVibe * (this.state.upgrades.pickaxe >= 3 ? 0.022 : 0.013);
      shakeX = (Math.random() - 0.5) * amp;
      shakeY = (Math.random() - 0.5) * amp;
    }
    this.camera.position.set(p.position.x + shakeX, p.visualY + p.eyeHeight + bobY + shakeY, p.position.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = p.yaw;
    this.camera.rotation.x = p.pitch;
    this.camera.rotation.z = 0;

    // 5. Update dynamic black gas pump hose if holding a fuel nozzle
    if (this.activePump) {
      const hoseEnd = this.currentAction.id === 'REFUEL_TRUCK'
        ? this.truck.getFuelCapWorldPos(this._tmpV2)
        : this._getHandWorldPos(this._tmpV2);
      this.village.updateActiveHose(this.activePump, hoseEnd);
    }

    // 6. Auto-scoop fallen quarry rocks
    const cap = this.state.getCarryCapacity();
    const bpStats = this.state.getBackpackStats();
    let heldNow = this.state.inventory.rough + this.state.inventory.carved;
    if (!s.isTowed && !this.activePump && heldNow < cap) {
      const scoops = Math.min(bpStats.pickupBatch, cap - heldNow);
      for (let k = 0; k < scoops; k++) {
        const rock = this.physics.findNearestQuarryRock(p.position, 2.6);
        if (!rock) break;
        this._scoopRock(rock);
        heldNow++;
      }
    }

    // 7. Update Auto-Carver machine
    this.autoCarver.update(dt, p.position, this.state, () => this.callbacks.onStatsChanged?.());

    // 8. Sled delivery detection
    if (this.sledLoadedAtCamp && s.position.z <= 111.5 && s.blocksCount > 0) {
      this.sledLoadedAtCamp = false;
      this.state.stats.sledDeliveriesTotal++;
      const isFullSled = s.blocksCount >= s.maxCapacity;
      if (isFullSled && !this.state.sandbox) {
        this.state.stats.sledDeliveriesNoSandbox++;
        this.state.deben += 25;
        this.audio.playQuestChime();
        this.callbacks.onToast?.('Full Sled Delivered! +25 Deben');
      } else {
        this.state.deben += 8;
        this.callbacks.onToast?.('Sled Arrived at Pyramid Site! +8 Deben');
      }
      this.callbacks.onStatsChanged?.();
    } else if (!this.sledLoadedAtCamp && s.position.z >= 116 && s.blocksCount > 0) {
      this.sledLoadedAtCamp = true;
    }

    // 9. Context evaluation & hold actions
    const prevKey = `${this.currentAction.id}|${this.currentAction.canSledToggle}|${this.currentAction.showModeToggle}|${this.currentAction.showVacuumToggle}|${this.currentAction.showEnterTruck}|${this.currentAction.showFuelTypeToggle}|${this.currentAction.showTailgateBedLoad}|${this.currentAction.label}`;
    this._evaluateContext();
    const nextKey = `${this.currentAction.id}|${this.currentAction.canSledToggle}|${this.currentAction.showModeToggle}|${this.currentAction.showVacuumToggle}|${this.currentAction.showEnterTruck}|${this.currentAction.showFuelTypeToggle}|${this.currentAction.showTailgateBedLoad}|${this.currentAction.label}`;
    if (prevKey !== nextKey) {
      this.callbacks.onActionContextChanged?.(this.currentAction, this.placeMode, this.vacuumMode);
    }

    if (this.actionCooldown > 0) this.actionCooldown -= dt;
    if (this.actionHeld && this.actionCooldown <= 0) {
      this.triggerPrimaryAction(false);
    }

    // 10. Workbench block indicator
    const distBench = Math.hypot(
      p.position.x - this.sceneManager.stations.bench.position.x,
      p.position.z - this.sceneManager.stations.bench.position.z
    );
    if (distBench < 5 && this.state.inventory.rough > 0 && !this.sceneManager.benchCarvedBlockMesh.visible) {
      this.sceneManager.benchRoughBlockMesh.visible = true;
    } else if (distBench >= 5.5) {
      this.sceneManager.benchRoughBlockMesh.visible = false;
      this.sceneManager.benchCarvedBlockMesh.visible = false;
    }

    // 11. Ghost previews, procedural first-person viewmodels, & flying blocks
    this._updateGhostPreview();
    this._updateViewmodel(dt, horizSpeed);
    this._updateFlyingBlocks(dt);
  }

  _updateGhostPreview() {
    for (const s of this.ghostSlots) s.group.visible = false;
    if (this.state.mode !== 'PLAYING' || this.physics.sled.isTowed || this.truck.driverSeated || !this.rayResult) return;

    const pulse = 0.72 + Math.sin(this.sceneManager.elapsed * 5.2) * 0.24;

    if (this.state.activeTool === 'hands' && this.placeMode === 'REMOVE' && this.rayResult.hitCell) {
      const { gx, y, gz } = this.rayResult.hitCell;
      const slot = this.ghostSlots[0];
      this.pyramid.cellToWorld(gx, y, gz, slot.group.position);
      slot.wire.material = this.ghostWireMatRemove;
      slot.fill.material = this.ghostFillMatRemove;
      this.ghostWireMatRemove.opacity = pulse;
      slot.group.visible = true;
      return;
    }

    const canShowPlace =
      (this.state.activeTool === 'hands' && this.placeMode === 'PLACE') ||
      (this.state.activeTool === 'vacuum' && this.vacuumMode === 'SPIT');

    if (canShowPlace && this.rayResult.placeCell) {
      const { gx, y, gz } = this.rayResult.placeCell;
      const cells = this.pyramid.getBrushCells(gx, y, gz, this.state.selectedBrush, this.physics.player.yaw);
      const hasBlocks = this.state.sandbox || this.state.inventory.carved > 0;
      this.ghostWireMatValid.opacity = pulse;
      this.ghostFillMatValid.opacity = hasBlocks ? 0.24 : 0.08;

      let idx = 0;
      for (const c of cells) {
        if (idx >= this.ghostSlots.length) break;
        if (this.pyramid.isOccupied(c.gx, c.y, c.gz)) continue;
        const slot = this.ghostSlots[idx++];
        this.pyramid.cellToWorld(c.gx, c.y, c.gz, slot.group.position);
        slot.wire.material = hasBlocks ? this.ghostWireMatValid : this.ghostWireMatRemove;
        slot.fill.material = hasBlocks ? this.ghostFillMatValid : this.ghostFillMatRemove;
        slot.group.visible = true;
      }
    }
  }

  /**
   * Fluid, weighty procedural viewmodel animations:
   * - Pickaxe: Idle breathing sway -> anticipation wind-up raise -> fast downward chop + wrist snap ->
   *   45ms hit-stop impact freeze -> smooth damped recovery!
   * - Drill / Jackhammer: rapid vibration, spinning auger/gears, reciprocating chisel head.
   * - Vacuum: spinning turbine fan, swirling vortex cone, spring recoil kick.
   * - Hands / Fuel Nozzle / Truck Keys: dedicated tactile animations.
   */
  _updateViewmodel(dt, horizSpeed) {
    const act = this.currentAction.id;
    const inv = this.state.inventory;
    const tool = this.state.activeTool;
    const pKind = this.state.getPickaxeStats().toolKind;
    const isTowing = this.physics.sled.isTowed;

    this.vmRoot.visible = this.state.mode === 'PLAYING' && !isTowing && !this.truck.driverSeated;
    if (!this.vmRoot.visible) return;

    // Hide all first
    this.vmPickaxePivot.visible = false;
    this.vmDrill.visible = false;
    this.vmJackhammer.visible = false;
    this.vmVacuum.visible = false;
    this.vmChisel.visible = false;
    this.vmCarvedBlock.visible = false;
    this.vmRoughBlock.visible = false;
    this.vmHands.visible = false;
    this.vmTruckKeys.visible = false;
    this.vmFuelNozzle.visible = false;
    this.vmVacuumVortex.visible = false;

    const elapsed = this.sceneManager.elapsed;
    const breathY = Math.sin(elapsed * 2.2) * 0.008;
    const breathRot = Math.cos(elapsed * 1.6) * 0.015;

    if (this.activePump) {
      this.vmFuelNozzle.visible = true;
      const pumpVibe = this.actionHeld && act === 'REFUEL_TRUCK' ? Math.sin(elapsed * 45) * 0.006 : 0;
      this.vmFuelNozzle.position.set(0.24, -0.25 + breathY + pumpVibe, -0.64);
      this.vmFuelNozzle.rotation.set(act === 'REFUEL_TRUCK' ? -0.35 : 0.05, -0.25, 0);
    } else if (tool === 'truck_keys') {
      this.vmTruckKeys.visible = true;
      if (this.keyJingleT > 0) this.keyJingleT = Math.max(0, this.keyJingleT - dt * 3.5);
      const jingle = Math.sin(this.keyJingleT * Math.PI * 5) * 0.25 * this.keyJingleT;
      this.vmTruckKeys.position.set(0.24, -0.26 + breathY, -0.60 - this.keyJingleT * 0.06);
      this.vmTruckKeys.rotation.set(0.15 + jingle, -0.35, jingle * 1.4);
    } else if (tool === 'vacuum') {
      this.vmVacuum.visible = true;
      const spinRate = this.actionHeld ? (this.vacuumMode === 'SUCTION' ? 24 : -28) : 4.5;
      this.vacSpin += dt * spinRate;
      this.vmVacuumFan.rotation.z = this.vacSpin;
      const sucking = this.actionHeld && this.vacuumMode === 'SUCTION';
      this.vmVacuumVortex.visible = sucking;
      this.vacVortexUniforms.uTime.value = elapsed;
      this.vacVortexUniforms.uIntensity.value = sucking ? 1.0 : 0.0;

      if (this.vacRecoilT > 0) this.vacRecoilT = Math.max(0, this.vacRecoilT - dt * 6.0);
      const recoil = Math.sin(this.vacRecoilT * Math.PI) * 0.075;
      this.vmVacuum.position.set(0.24, -0.25 + breathY, -0.66 + recoil);
      this.vmVacuum.rotation.set(0.04 + recoil * 1.4, -0.14, 0);
    } else if (tool === 'drill' || act === 'MINE') {
      if (pKind === 'jackhammer') {
        this.vmJackhammer.visible = true;
        const speed = this.actionHeld ? 36 : 4;
        this.drillSpin += dt * speed;
        this.vmJackGear.rotation.x = this.drillSpin;
        const stroke = this.actionHeld ? Math.sin(elapsed * 58) * 0.065 : 0;
        this.vmJackBit.position.z = -0.24 + stroke;
        this.vmJackhammer.position.set(0.22, -0.25 + breathY + (this.actionHeld ? (Math.random() - 0.5) * 0.016 : 0), -0.66 + stroke * 0.25);
      } else if (pKind === 'drill') {
        this.vmDrill.visible = true;
        const speed = this.actionHeld ? 26 : 3.5;
        this.drillSpin += dt * speed;
        this.vmDrillAuger.rotation.z = this.drillSpin;
        this.vmDrillGear.rotation.x = this.drillSpin * 0.7;
        const push = this.actionHeld ? 0.045 : 0;
        const vib = this.actionHeld ? (Math.random() - 0.5) * 0.012 : 0;
        this.vmDrill.position.set(0.24 + vib, -0.26 + breathY + vib, -0.68 - push);
      } else {
        this.vmPickaxePivot.visible = true;
        this._stepPickaxeProceduralSwing(dt, breathY, breathRot);
      }
    } else if (act === 'CARVE') {
      this.vmChisel.visible = true;
    } else if (inv.carved > 0 || this.state.sandbox) {
      this.vmCarvedBlock.visible = true;
      this.vmCarvedBlock.position.set(0.25, -0.30 + breathY, -0.68 - Math.sin(this.handReachT * Math.PI) * 0.14);
    } else if (inv.rough > 0) {
      this.vmRoughBlock.visible = true;
      this.vmRoughBlock.position.set(0.25, -0.30 + breathY, -0.68 - Math.sin(this.handReachT * Math.PI) * 0.14);
    } else {
      // Empty Hands with smooth grab/place/door-open reach arc!
      this.vmHands.visible = true;
      const reach = Math.sin(this.handReachT * Math.PI);
      this.vmHands.position.set(-reach * 0.06, breathY + reach * 0.07, -reach * 0.22);
      this.vmHands.rotation.set(reach * 0.28, reach * 0.18, 0);
    }

    // Decay hand reach arc & chisel tap
    if (this.handReachT > 0) this.handReachT = Math.max(0, this.handReachT - dt * 4.5);

    const swayX = Math.cos(this.bobPhase * 0.5) * 0.018 * Math.min(1, horizSpeed / 5);
    const swayY = Math.abs(Math.sin(this.bobPhase * 0.5)) * 0.02 * Math.min(1, horizSpeed / 5);
    this.vmRoot.position.set(swayX, -swayY, 0);

    if (this.swingT > 0) {
      this.swingT = Math.max(0, this.swingT - dt * 4.2);
      const swingCurve = Math.sin(this.swingT * Math.PI);
      this.vmChisel.position.y = -swingCurve * 0.12;
      this.vmChisel.rotation.x = swingCurve * 0.45;
    } else {
      this.vmChisel.position.y = 0;
      this.vmChisel.rotation.x = 0;
    }
  }

  /**
   * 5-phase procedural Pickaxe swing:
   * idle (breathing) -> windup (0.085s raise) -> strike (0.09s fast downward arc + wrist snap)
   * -> hitstop (0.045s freeze + impact callback!) -> recover (0.22s smooth ease back to idle).
   */
  _stepPickaxeProceduralSwing(dt, breathY, breathRot) {
    const a = this.pickAnim;
    let rotX = 0, rotY = 0, rotZ = 0;
    let posX = 0.28, posY = -0.32 + breathY, posZ = -0.74;

    if (a.phase === 'idle') {
      rotZ = breathRot;
    } else if (a.phase === 'windup') {
      a.t += dt / 0.085;
      const e = easeOutCubic(Math.min(1, a.t));
      // Raise pickaxe upward & cock wrist back in anticipation
      rotX = e * 0.52;
      rotY = e * 0.16;
      rotZ = -e * 0.22;
      posY += e * 0.14;
      posZ += e * 0.07;
      if (a.t >= 1) {
        a.phase = 'strike';
        a.t = 0;
      }
    } else if (a.phase === 'strike') {
      a.t += dt / 0.09;
      const e = Math.min(1, a.t * a.t); // accelerating downward heavy strike!
      rotX = 0.52 - e * 1.72; // fast downward chop to -1.20 rad!
      rotY = 0.16 + e * 0.22;
      rotZ = -0.22 + e * 0.46; // crisp wrist snap diagonally across screen
      posX -= e * 0.11;
      posY += 0.14 - e * 0.24;
      posZ += 0.07 - e * 0.23;
      if (a.t >= 1) {
        a.phase = 'hitstop';
        a.t = 0;
        if (a.pendingImpact) {
          const fn = a.pendingImpact;
          a.pendingImpact = null;
          fn();
        }
      }
    } else if (a.phase === 'hitstop') {
      a.t += dt / 0.045;
      // Micro-freeze at point of contact with tiny metallic quiver
      const quiver = (Math.random() - 0.5) * 0.03;
      rotX = -1.20 + quiver;
      rotY = 0.38;
      rotZ = 0.24 + quiver;
      posX -= 0.11;
      posY -= 0.10;
      posZ -= 0.16;
      if (a.t >= 1) {
        a.phase = 'recover';
        a.t = 0;
      }
    } else if (a.phase === 'recover') {
      a.t += dt / 0.22;
      const e = easeOutCubic(Math.min(1, a.t));
      const inv = 1 - e;
      rotX = -1.20 * inv;
      rotY = 0.38 * inv;
      rotZ = 0.24 * inv + breathRot * e;
      posX -= 0.11 * inv;
      posY -= 0.10 * inv;
      posZ -= 0.16 * inv;
      if (a.t >= 1) {
        a.phase = 'idle';
        a.t = 0;
      }
    }

    this.vmPickaxePivot.position.set(posX, posY, posZ);
    this.vmPickaxePivot.rotation.set(rotX, rotY, rotZ);
  }

  _updateFlyingBlocks(dt) {
    for (let i = this.flyingBlocks.length - 1; i >= 0; i--) {
      const fb = this.flyingBlocks[i];
      fb.t += dt / fb.duration;
      const e = easeOutCubic(fb.t);

      fb.mesh.position.lerpVectors(fb.start, fb.end, e);
      fb.mesh.position.y += Math.sin(e * Math.PI) * fb.arcHeight;

      if (fb.isRough) {
        fb.mesh.rotation.x += dt * 8;
        fb.mesh.rotation.y += dt * 6;
        fb.mesh.scale.setScalar(1 - e * 0.45);
      } else {
        const settle = fb.t > 0.8 ? 1 - Math.sin(((fb.t - 0.8) / 0.2) * Math.PI) * 0.09 : 1;
        fb.mesh.scale.set(1 / Math.sqrt(settle), settle, 1 / Math.sqrt(settle));
      }

      if (fb.t >= 1) {
        this.scene.remove(fb.mesh);
        this.flyingBlocks.splice(i, 1);
        fb.onArrive?.();
      }
    }
  }
}
