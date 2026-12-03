import * as THREE from 'three';
import { BLOCK_SIZE, PYRAMID_LAYERS, createBeveledBlockGeometry } from '../engine/PyramidBuilder.js';

const BASE_RAYCAST_RANGE = 8.5;
const VACUUM_RAYCAST_RANGE = 13.0;
const ANIM_DURATION = 0.28; // Smooth cubic ease-out pickup / placement / attach animations

function easeOutCubic(t) {
  const u = 1 - Math.max(0, Math.min(1, t));
  return 1 - u * u * u;
}

export class InteractionLoop {
  constructor({ sceneManager, pyramidBuilder, physics, autoCarver, audio, gameState, callbacks }) {
    this.sceneManager = sceneManager;
    this.scene = sceneManager.scene;
    this.camera = sceneManager.camera;
    this.pyramid = pyramidBuilder;
    this.physics = physics;
    this.autoCarver = autoCarver;
    this.audio = audio;
    this.state = gameState;
    this.callbacks = callbacks;

    // Input state
    this.keys = new Set();
    this.joyActive = false;
    this.joyId = null;
    this.joyOrigin = { x: 0, y: 0 };
    this.joyVec = { x: 0, y: 0 };

    this.lookTouchId = null;
    this.lookLast = { x: 0, y: 0 };
    this.mouseDragging = false;

    this.actionHeld = false;
    this.actionCooldown = 0;
    this.placeMode = 'PLACE';     // 'PLACE' | 'REMOVE'
    this.vacuumMode = 'SUCTION';  // 'SUCTION' | 'SPIT'
    this.wantsJump = false;

    // Smooth 0.3s sled attach lerp state (zero teleporting!)
    this.sledAttachLerp = {
      active: false,
      t: 0,
      startPos: new THREE.Vector3(),
      targetPos: new THREE.Vector3(),
      startYaw: 0,
      targetYaw: 0
    };

    // Active animated flying blocks (pickup / vacuum / launch / placement arc)
    this.flyingBlocks = [];
    this._flyGeoCarved = createBeveledBlockGeometry(BLOCK_SIZE * 0.96, 0.12);
    this._flyGeoRough = new THREE.DodecahedronGeometry(0.40, 0);

    // Current raycast target, carver placement preview, & contextual action
    this.rayResult = null;
    this.carverPreview = { x: 0, z: 0, yaw: 0, valid: false };
    this.currentAction = {
      id: 'NONE',
      label: 'MINE',
      icon: 'pickaxe',
      canSledToggle: false,
      showModeToggle: false,
      showVacuumToggle: false
    };
    this.sledLoadedAtCamp = false;

    // First-person viewmodels & ghost wireframe preview pool (up to 25 blocks for 5x5 brush)
    this.drillSpin = 0;
    this.drillVibe = 0;
    this.vacSpin = 0;
    this.vacVortexUniforms = { uTime: { value: 0 }, uIntensity: { value: 0 } };
    this._buildFirstPersonViewmodels();
    this._buildGhostPreviewPool();

    // Scratch vectors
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

    // =========================================================================
    // 1. TIER 1: SCULPTED COPPER PICKAXE
    // =========================================================================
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

    this.vmPickaxe.position.set(0.28, -0.32, -0.78);
    this.vmPickaxe.rotation.set(0.22, -0.44, 0.22);
    this.vmRoot.add(this.vmPickaxe);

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

    // Twin leather side handles
    for (const sx of [-0.125, 0.125]) {
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.14, 8), leatherMat);
      h.rotation.z = Math.PI * 0.5;
      h.position.set(sx, -0.02, 0.08);
      this.vmDrill.add(h);
    }

    // Spinning side brass gear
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

    // Rotating helical copper auger drill bit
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

    // Glowing ancient-tech lapis pneumatic pressure chamber
    const jCore = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.18, 10), lapisGlowMat);
    jCore.rotation.x = Math.PI * 0.5;
    jCore.position.set(0, 0.055, -0.03);
    this.vmJackhammer.add(jCore);

    // Golden cooling fins & twin leather T-bar handles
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
    const jSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.15, 0.018), gold);
    this.vmJackGear.add(jSpoke);
    this.vmJackhammer.add(this.vmJackGear);

    // Reciprocating forged pneumatic chisel bit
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
    // 4. BLOCK VACUUM & LAUNCHER CANNON ("ASPIRATEUR / EXPULSEUR")
    // =========================================================================
    this.vmVacuum = new THREE.Group();

    // Bronze turbine canister
    const vacBody = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.088, 0.34, 12), bronze);
    vacBody.rotation.x = Math.PI * 0.5;
    this.vmVacuum.add(vacBody);

    // Flared copper vacuum/launcher nozzle
    const vacNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.085, 0.22, 14, 1, true), copperBladeMat);
    vacNozzle.rotation.x = Math.PI * 0.5;
    vacNozzle.position.z = -0.26;
    vacNozzle.material = copperBladeMat.clone();
    vacNozzle.material.side = THREE.DoubleSide;
    this.vmVacuum.add(vacNozzle);

    const nozzleRim = new THREE.Mesh(new THREE.TorusGeometry(0.134, 0.014, 6, 16), gold);
    nozzleRim.position.z = -0.37;
    this.vmVacuum.add(nozzleRim);

    // Spinning intake turbine fan inside nozzle
    this.vmVacuumFan = new THREE.Group();
    this.vmVacuumFan.position.z = -0.20;
    const fanHub = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), gold);
    this.vmVacuumFan.add(fanHub);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.026, 0.012), gold);
      blade.rotation.z = (i / 4) * Math.PI;
      blade.rotation.y = 0.35;
      this.vmVacuumFan.add(blade);
    }
    this.vmVacuum.add(this.vmVacuumFan);

    // Glowing lapis-lazuli pressure gauge on top (switches glow color for SUCTION vs SPIT!)
    this.vmVacGaugeMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x2563eb,
      emissiveIntensity: 0.95,
      roughness: 0.18
    });
    const gaugeRim = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 12), gold);
    gaugeRim.position.set(0, 0.105, -0.02);
    this.vmVacuum.add(gaugeRim);
    const gaugeFace = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.035, 12), this.vmVacGaugeMat);
    gaugeFace.position.set(0, 0.108, -0.02);
    this.vmVacuum.add(gaugeFace);

    // Wrapped leather grip
    const vacGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.17, 8), leatherMat);
    vacGrip.position.set(0, -0.12, 0.06);
    vacGrip.rotation.x = 0.25;
    this.vmVacuum.add(vacGrip);

    // Swirling golden-blue vortex cone extending from nozzle during SUCTION
    const vortexGeo = new THREE.ConeGeometry(0.62, 2.35, 16, 1, true);
    vortexGeo.rotateX(Math.PI * 0.5);
    vortexGeo.translate(0, 0, -1.55);
    const vortexMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: this.vacVortexUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        varying vec2 vUv;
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
    // 5. STONEMASON MALLET & CHISEL + CARRIED BLOCKS
    // =========================================================================
    this.vmChisel = new THREE.Group();
    const malletHead = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.17, 10), wood);
    malletHead.rotation.z = Math.PI * 0.5;
    malletHead.position.set(0.24, -0.26, -0.66);
    this.vmChisel.add(malletHead);

    const malletBand = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.04, 10), bronze);
    malletBand.rotation.z = Math.PI * 0.5;
    malletBand.position.set(0.24, -0.26, -0.66);
    this.vmChisel.add(malletBand);

    const malletShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.24, 8), wood);
    malletShaft.position.set(0.24, -0.39, -0.66);
    this.vmChisel.add(malletShaft);

    const chiselBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.28, 6), copperBladeMat);
    chiselBar.position.set(-0.18, -0.30, -0.66);
    chiselBar.rotation.set(Math.PI * 0.5 + 0.25, 0, -0.32);
    this.vmChisel.add(chiselBar);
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
      if (e.code === 'KeyE') {
        this.audio.unlock();
        this.triggerPrimaryAction(true);
      } else if (e.code === 'KeyF') {
        this.audio.unlock();
        this.togglePullSled();
      } else if (e.code === 'KeyR' || e.code === 'KeyM') {
        if (this.state.activeTool === 'vacuum') this.toggleVacuumMode();
        else this.togglePlaceMode();
      } else if (e.code === 'Digit1') {
        this.callbacks.onSelectTool?.('hands');
      } else if (e.code === 'Digit2') {
        this.callbacks.onSelectTool?.('drill');
      } else if (e.code === 'Digit3') {
        this.callbacks.onSelectTool?.('vacuum');
      } else if (e.code === 'Digit4') {
        this.callbacks.onSelectTool?.('carver');
      } else if (e.code === 'Space') {
        this.wantsJump = true;
      }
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
          this.physics.player.yaw -= dx * sens;
          this.physics.player.pitch = Math.max(-1.36, Math.min(1.36, this.physics.player.pitch - dy * sens));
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
      this.physics.player.yaw -= dx * sens;
      this.physics.player.pitch = Math.max(-1.36, Math.min(1.36, this.physics.player.pitch - dy * sens));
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

  /**
   * 3D DDA Voxel Raycast through the 144-layer stepped pyramid grid.
   */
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

  /** Helper: check if camera forward ray points near a 3D world point within dist & cone angle */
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
      mesh,
      start: startPos.clone(),
      end: endPos.clone(),
      t: 0,
      duration,
      arcHeight,
      isRough,
      onArrive
    });
  }

  _getHandWorldPos(out = new THREE.Vector3()) {
    out.set(0.12, -0.26, -0.82);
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

    // Always hide auto-carver placement ghost unless 'carver' tool is equipped
    if (tool !== 'carver') {
      ac.hideGhost();
    }

    // 0. Sled towing overrides tool actions
    if (s.isTowed) {
      this.rayResult = null;
      this.currentAction = {
        id: 'RELEASE_SLED', label: 'RELEASE', icon: 'sled',
        canSledToggle: true, showModeToggle: false, showVacuumToggle: false
      };
      return;
    }

    // 1. PLACE AUTO-CARVER TOOL MODE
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
      this.currentAction = {
        id: 'PLACE_CARVER',
        label: ac.placed ? 'MOVE SAW' : 'PLACE SAW',
        icon: 'carver',
        canSledToggle,
        showModeToggle: false,
        showVacuumToggle: false
      };
      return;
    }

    // 2. BLOCK VACUUM & LAUNCHER CANNON TOOL MODE
    if (tool === 'vacuum') {
      this.rayResult = this.vacuumMode === 'SPIT' ? this.raycastPyramid(VACUUM_RAYCAST_RANGE) : null;
      if (this.vacuumMode === 'SUCTION') {
        this.currentAction = {
          id: 'VAC_SUCTION',
          label: 'SUCTION',
          icon: 'vacuum',
          canSledToggle,
          showModeToggle: false,
          showVacuumToggle: true
        };
      } else {
        this.currentAction = {
          id: 'VAC_SPIT',
          label: 'SPIT',
          icon: 'spit',
          canSledToggle,
          showModeToggle: false,
          showVacuumToggle: true
        };
      }
      return;
    }

    // 3. ROCK DRILL / JACKHAMMER TOOL MODE
    if (tool === 'drill') {
      this.rayResult = null;
      const pTier = this.state.getPickaxeStats();
      const label = pTier.toolKind === 'jackhammer' ? 'JACKHAM' : (pTier.toolKind === 'drill' ? 'DRILL' : 'MINE');
      this.currentAction = {
        id: distQuarry < 8.0 ? 'MINE' : 'MINE_HINT',
        label,
        icon: pTier.toolKind === 'pickaxe' ? 'pickaxe' : 'drill',
        canSledToggle,
        showModeToggle: false,
        showVacuumToggle: false
      };
      return;
    }

    // 4. HANDS / SLED DEFAULT INTERACTIVE MODE
    const showModeToggle = nearPyramid || inv.carved > 0 || this.state.sandbox;
    this.rayResult = this.raycastPyramid(BASE_RAYCAST_RANGE);

    if (this.placeMode === 'REMOVE' && this.rayResult?.hitCell) {
      this.currentAction = {
        id: 'REMOVE', label: 'REMOVE', icon: 'remove',
        canSledToggle, showModeToggle: true, showVacuumToggle: false
      };
      return;
    }
    if (this.placeMode === 'PLACE' && this.rayResult?.placeCell && (inv.carved > 0 || this.state.sandbox)) {
      this.currentAction = {
        id: 'PLACE', label: 'PLACE', icon: 'place',
        canSledToggle, showModeToggle: true, showVacuumToggle: false
      };
      return;
    }

    // Placed Auto-Carver machine interaction
    if (distCarver < 4.5) {
      if (inv.rough > 0 && ac.inputQueue < ac.hopperCapacity) {
        this.currentAction = {
          id: 'FEED_CARVER', label: 'FEED SAW', icon: 'carver',
          canSledToggle, showModeToggle, showVacuumToggle: false
        };
        return;
      }
      if (ac.outputStack > 0 && totalHeld < carryCap) {
        this.currentAction = {
          id: 'TAKE_CARVER', label: 'GRAB SAW', icon: 'grab',
          canSledToggle, showModeToggle, showVacuumToggle: false
        };
        return;
      }
    }

    // Carving workbench
    if (distBench < 4.2 && inv.rough > 0) {
      this.currentAction = {
        id: 'CARVE', label: 'CARVE', icon: 'chisel',
        canSledToggle, showModeToggle, showVacuumToggle: false
      };
      return;
    }

    // Wooden cargo sled
    if (distSled < 4.5) {
      if (inv.carved > 0 && s.blocksCount < s.maxCapacity) {
        this.currentAction = {
          id: 'LOAD', label: 'LOAD', icon: 'load',
          canSledToggle: true, showModeToggle, showVacuumToggle: false
        };
        return;
      }
      if (s.blocksCount > 0 && totalHeld < carryCap) {
        this.currentAction = {
          id: 'UNLOAD', label: 'GRAB', icon: 'grab',
          canSledToggle: true, showModeToggle, showVacuumToggle: false
        };
        return;
      }
      this.currentAction = {
        id: 'PULL_SLED', label: 'PULL SLED', icon: 'sled',
        canSledToggle: true, showModeToggle, showVacuumToggle: false
      };
      return;
    }

    // Quarry cliff proximity
    if (distQuarry < 7.2) {
      const pTier = this.state.getPickaxeStats();
      this.currentAction = {
        id: 'MINE',
        label: pTier.toolKind === 'jackhammer' ? 'JACKHAM' : (pTier.toolKind === 'drill' ? 'DRILL' : 'MINE'),
        icon: pTier.toolKind === 'pickaxe' ? 'pickaxe' : 'drill',
        canSledToggle, showModeToggle, showVacuumToggle: false
      };
      return;
    }

    // Fallen quarry rocks nearby
    const nearRock = this.physics.findNearestQuarryRock(p, 3.6);
    if (nearRock && totalHeld < carryCap) {
      this.currentAction = {
        id: 'GRAB', label: 'GRAB', icon: 'grab',
        canSledToggle, showModeToggle, showVacuumToggle: false
      };
      return;
    }

    if (this.rayResult?.placeCell) {
      this.currentAction = {
        id: 'PLACE', label: 'PLACE', icon: 'place',
        canSledToggle, showModeToggle: true, showVacuumToggle: false
      };
    } else {
      this.currentAction = {
        id: 'MINE_HINT', label: 'MINE', icon: 'pickaxe',
        canSledToggle, showModeToggle, showVacuumToggle: false
      };
    }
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

    if (act === 'RELEASE_SLED' || act === 'PULL_SLED') {
      if (isInitialPress) this.togglePullSled();
      this.actionCooldown = 0.35;
      return;
    }

    // PLACE / RELOCATE AUTOMATIC STONE-CARVING MACHINE
    if (act === 'PLACE_CARVER') {
      if (!isInitialPress) return;
      if (!this.carverPreview.valid) {
        this.callbacks.onToast?.('Move to open desert sand to place the Auto-Carver!');
        this.actionCooldown = 0.35;
        return;
      }
      ac.placeAt(this.carverPreview.x, this.carverPreview.z, this.carverPreview.yaw);
      ac.hideGhost();
      this.audio.playStoneThud(0.82);
      this.physics.spawnDustCloud(ac.position, 6, 0xf2dab0, 2.4);
      this.callbacks.onToast?.('Auto-Carver Placed! Feed or spit rough stone into hopper.');
      this.callbacks.onSelectTool?.(this.state.upgrades.vacuum > 0 ? 'vacuum' : 'hands');
      this.callbacks.onStatsChanged?.();
      this.actionCooldown = 0.4;
      return;
    }

    // VACUUM SUCTION MODE — Vortex pull rocks, auto-carver output, or sled cargo!
    if (act === 'VAC_SUCTION') {
      const cap = this.state.getCarryCapacity();
      const freeSpace = cap - (inv.rough + inv.carved);
      if (freeSpace <= 0) {
        if (isInitialPress) this.callbacks.onToast?.('Backpack full! Upgrade Backpack or switch to SPIT mode.');
        this.actionCooldown = 0.35;
        return;
      }

      const nozzlePos = this._getHandWorldPos();
      let pulled = 0;

      // 1. Pull finished carved blocks from Auto-Carver output tray if aiming near it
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

      // 2. Pull carved blocks off the Wooden Sled if aiming near it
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

      // 3. Pull ALL nearby fallen quarry rocks in front vortex cone!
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

    // VACUUM EJECT / SPIT LAUNCHER MODE — Parabolic launch to Carver, Bench, Sled, or Pyramid!
    if (act === 'VAC_SPIT') {
      const nozzlePos = this._getHandWorldPos();

      // Target A: Spit rough sandstone straight into Auto-Carver Machine hopper!
      if (ac.placed && inv.rough > 0 && ac.inputQueue < ac.hopperCapacity &&
          this._isAimingNear(ac.position, vacStats.range + 1.5, 0.52)) {
        const send = Math.min(inv.rough, ac.hopperCapacity - ac.inputQueue, vacStats.batch);
        inv.rough -= send;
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

      // Target B: Spit rough sandstone onto Stonemason Carving Bench (remote instant carve!)
      const bPos = this.sceneManager.stations.bench.position;
      if (inv.rough > 0 && this._isAimingNear(bPos, vacStats.range, 0.45)) {
        const send = Math.min(inv.rough, vacStats.batch);
        inv.rough -= send;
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

      // Target C: Spit carved blocks onto the Wooden Sled deck from a distance!
      if (inv.carved > 0 && s.blocksCount < s.maxCapacity &&
          this._isAimingNear(s.position, vacStats.range + 1.5, 0.5)) {
        const send = Math.min(inv.carved, s.maxCapacity - s.blocksCount, vacStats.batch);
        inv.carved -= send;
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

      // Target D: Rapid-fire carved blocks straight into highlighted golden ghost slots on Pyramid!
      if (this.rayResult?.placeCell && (inv.carved > 0 || this.state.sandbox)) {
        this._executePyramidPlacement(vacStats.rate, true);
        return;
      }

      if (isInitialPress) {
        this.callbacks.onToast?.('Aim at Auto-Carver, Sled, or Pyramid ghost slot to Spit blocks!');
      }
      this.actionCooldown = 0.28;
      return;
    }

    // STEP 1: QUARRYING (Copper Pickaxe / Bronze Drill / Pneumatic Jackhammer)
    if (act === 'MINE') {
      this.swingT = 1.0;
      this.drillVibe = 1.0;
      this.actionCooldown = pickStats.swingCooldown;

      if (pickStats.toolKind === 'jackhammer') this.audio.playJackhammer();
      else if (pickStats.toolKind === 'drill') this.audio.playDrillAuger();
      else this.audio.playPickaxeStrike();

      const strikePt = this.sceneManager.stations.quarry.strikeTarget.clone();
      strikePt.y = Math.max(1.5, Math.min(4.8, this.physics.player.position.y + 2.1));
      strikePt.z = Math.max(115, Math.min(129, this.physics.player.position.z));

      this.physics.spawnQuarryRocks(strikePt, pickStats.rocksPerStrike);
      const sparkCount = pickStats.toolKind === 'jackhammer' ? 12 : (pickStats.toolKind === 'drill' ? 9 : 6);
      this.physics.spawnParticles(strikePt, sparkCount, 0xffe07d, 4.6, -12.0, 0.34, 0.68);
      this.physics.spawnDustCloud(strikePt, pickStats.toolKind === 'jackhammer' ? 6 : 4, 0xebd09a, 1.95);
      this.state.stats.stonesQuarried += pickStats.rocksPerStrike;
      this.callbacks.onStatsChanged?.();
      return;
    }

    // STEP 1b: MANUAL GRAB OF FALLEN ROCKS
    if (act === 'GRAB') {
      const rock = this.physics.findNearestQuarryRock(this.physics.player.position, 3.8);
      if (rock && inv.rough + inv.carved < this.state.getCarryCapacity()) {
        this._scoopRock(rock);
        this.actionCooldown = 0.1;
      }
      return;
    }

    // FEED / TAKE AUTO-CARVER (HANDS MODE)
    if (act === 'FEED_CARVER') {
      if (inv.rough <= 0 || ac.inputQueue >= ac.hopperCapacity) return;
      const send = Math.min(inv.rough, ac.hopperCapacity - ac.inputQueue, Math.max(pickStats.transferBatch, bpStats.pickupBatch));
      inv.rough -= send;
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
      this.actionCooldown = 0.12;
      this.audio.playPickup(3);
      this._spawnFlyingBlock(ac.getOutputWorldPos(), this._getHandWorldPos(), false, 0.45, () => {
        inv.carved += take;
        this.callbacks.onStatsChanged?.();
      });
      this.callbacks.onStatsChanged?.();
      return;
    }

    // STEP 2: STONEMASON CARVING WORKBENCH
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

    // STEP 3a: LOAD CARVED BLOCKS ONTO WOODEN SLED
    if (act === 'LOAD') {
      if (inv.carved <= 0 || s.blocksCount >= s.maxCapacity) return;
      const toLoad = Math.min(inv.carved, s.maxCapacity - s.blocksCount, Math.max(pickStats.transferBatch, bpStats.pickupBatch));
      inv.carved -= toLoad;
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

    // STEP 3b: UNLOAD / GRAB CARVED BLOCKS FROM SLED
    if (act === 'UNLOAD') {
      const freeSpace = this.state.getCarryCapacity() - (inv.rough + inv.carved);
      if (s.blocksCount <= 0 || freeSpace <= 0) return;
      const toGrab = Math.min(s.blocksCount, freeSpace, Math.max(pickStats.transferBatch, bpStats.pickupBatch));
      s.blocksCount -= toGrab;
      this.physics.syncSledCargoVisuals();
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

    // STEP 4: INSIDE-THE-PYRAMID MANUAL PLACEMENT
    if (act === 'PLACE') {
      if (!this.rayResult?.placeCell) return;
      if (!this.state.sandbox && inv.carved <= 0) {
        if (isInitialPress) this.callbacks.onToast?.('Carve limestone or grab blocks from your sled!');
        this.actionCooldown = 0.35;
        return;
      }
      this._executePyramidPlacement(bpStats.placeCooldown, false);
      return;
    }

    // STEP 4b: REMOVE MODE
    if (act === 'REMOVE' && this.rayResult?.hitCell) {
      const { gx, y, gz } = this.rayResult.hitCell;
      if (this.pyramid.removeBlock(gx, y, gz)) {
        this.actionCooldown = 0.18;
        const wc = this.pyramid.cellToWorld(gx, y, gz);
        this.physics.spawnParticles(wc, 6, 0xe8c78a, 2.5, -8.5, 0.4, 0.85);
        this.audio.playRockClack(0.85);
        if (!this.state.sandbox && inv.rough + inv.carved < this.state.getCarryCapacity()) {
          inv.carved++;
        }
        this.callbacks.onStatsChanged?.();
      }
      return;
    }

    if (act === 'MINE_HINT' && isInitialPress) {
      this.callbacks.onToast?.('Walk West to the Quarry Cliff to drill sandstone!');
      this.actionCooldown = 0.45;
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

    // 1. Smooth 0.3s sled attach lerp
    if (this.sledAttachLerp.active) {
      this.sledAttachLerp.t += dt / ANIM_DURATION;
      const e = easeOutCubic(this.sledAttachLerp.t);
      p.position.lerpVectors(this.sledAttachLerp.startPos, this.sledAttachLerp.targetPos, e);
      p.visualY = p.position.y;
      if (this.sledAttachLerp.t >= 1) this.sledAttachLerp.active = false;
    }

    // 2. Movement input
    let moveFwd = this.joyVec.y;
    let moveRight = this.joyVec.x;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveFwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

    if (!this.sledAttachLerp.active) {
      this.physics.update(dt, moveFwd, moveRight, this.wantsJump);
    }

    // 3. First-person camera with subtle drilling percussion micro-shake
    const horizSpeed = Math.hypot(p.velocity.x, p.velocity.z);
    if (horizSpeed > 0.35 && p.grounded) {
      this.bobPhase += dt * (s.isTowed ? 7.2 : 10.2);
    }
    const bobY = Math.sin(this.bobPhase) * 0.035 * Math.min(1, horizSpeed / 5);
    let shakeX = 0, shakeY = 0;
    if (this.drillVibe > 0) {
      this.drillVibe = Math.max(0, this.drillVibe - dt * 5.0);
      const amp = this.drillVibe * (this.state.upgrades.pickaxe >= 3 ? 0.022 : 0.011);
      shakeX = (Math.random() - 0.5) * amp;
      shakeY = (Math.random() - 0.5) * amp;
    }
    this.camera.position.set(p.position.x + shakeX, p.visualY + p.eyeHeight + bobY + shakeY, p.position.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = p.yaw;
    this.camera.rotation.x = p.pitch;
    this.camera.rotation.z = 0;

    // 4. Rapid multi-block auto-scoop of nearby fallen quarry rocks (scales with Backpack tier!)
    const cap = this.state.getCarryCapacity();
    const bpStats = this.state.getBackpackStats();
    let heldNow = this.state.inventory.rough + this.state.inventory.carved;
    if (!s.isTowed && heldNow < cap) {
      const scoops = Math.min(bpStats.pickupBatch, cap - heldNow);
      for (let k = 0; k < scoops; k++) {
        const rock = this.physics.findNearestQuarryRock(p.position, 2.6);
        if (!rock) break;
        this._scoopRock(rock);
        heldNow++;
      }
    }

    // 5. Update Automatic Stone-Carving Machine processing in real time!
    this.autoCarver.update(dt, p.position, this.state, () => {
      this.callbacks.onStatsChanged?.();
    });

    // 6. Detect Sled Delivery into Pyramid Construction Zone (z <= 111.5)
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

    // 7. Evaluate contextual action & continuous hold
    const prevId = this.currentAction.id;
    const prevSled = this.currentAction.canSledToggle;
    const prevMode = this.currentAction.showModeToggle;
    const prevVac = this.currentAction.showVacuumToggle;
    this._evaluateContext();
    if (
      prevId !== this.currentAction.id ||
      prevSled !== this.currentAction.canSledToggle ||
      prevMode !== this.currentAction.showModeToggle ||
      prevVac !== this.currentAction.showVacuumToggle
    ) {
      this.callbacks.onActionContextChanged?.(this.currentAction, this.placeMode, this.vacuumMode);
    }

    if (this.actionCooldown > 0) this.actionCooldown -= dt;
    if (this.actionHeld && this.actionCooldown <= 0) {
      this.triggerPrimaryAction(false);
    }

    // 8. Workbench visual block indicator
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

    // 9. Ghost preview, 3D tool viewmodels, & flying blocks
    this._updateGhostPreview();
    this._updateViewmodel(dt, horizSpeed);
    this._updateFlyingBlocks(dt);
  }

  _updateGhostPreview() {
    for (const s of this.ghostSlots) s.group.visible = false;
    if (this.state.mode !== 'PLAYING' || this.physics.sled.isTowed || !this.rayResult) return;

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

  _updateViewmodel(dt, horizSpeed) {
    const act = this.currentAction.id;
    const inv = this.state.inventory;
    const tool = this.state.activeTool;
    const pKind = this.state.getPickaxeStats().toolKind;
    const isTowing = this.physics.sled.isTowed;

    this.vmRoot.visible = this.state.mode === 'PLAYING' && !isTowing;
    if (!this.vmRoot.visible) return;

    // Hide all first, then activate the exact equipped tool or held block
    this.vmPickaxe.visible = false;
    this.vmDrill.visible = false;
    this.vmJackhammer.visible = false;
    this.vmVacuum.visible = false;
    this.vmChisel.visible = false;
    this.vmCarvedBlock.visible = false;
    this.vmRoughBlock.visible = false;
    this.vmVacuumVortex.visible = false;

    if (tool === 'vacuum') {
      this.vmVacuum.visible = true;
      const spinRate = this.actionHeld ? (this.vacuumMode === 'SUCTION' ? 24 : -28) : 4.5;
      this.vacSpin += dt * spinRate;
      this.vmVacuumFan.rotation.z = this.vacSpin;
      const sucking = this.actionHeld && this.vacuumMode === 'SUCTION';
      this.vmVacuumVortex.visible = sucking;
      this.vacVortexUniforms.uTime.value = this.sceneManager.elapsed;
      this.vacVortexUniforms.uIntensity.value = sucking ? 1.0 : 0.0;
      // Subtle recoil kick in SPIT mode
      const kick = (this.actionHeld && this.vacuumMode === 'SPIT') ? Math.sin(this.sceneManager.elapsed * 38) * 0.02 : 0;
      this.vmVacuum.position.z = -0.66 + kick;
    } else if (tool === 'drill' || act === 'MINE') {
      if (pKind === 'jackhammer') {
        this.vmJackhammer.visible = true;
        const speed = this.actionHeld ? 36 : 4;
        this.drillSpin += dt * speed;
        this.vmJackGear.rotation.x = this.drillSpin;
        const stroke = this.actionHeld ? Math.sin(this.sceneManager.elapsed * 58) * 0.06 : 0;
        this.vmJackBit.position.z = -0.24 + stroke;
        this.vmJackhammer.position.y = -0.25 + (this.actionHeld ? (Math.random() - 0.5) * 0.015 : 0);
      } else if (pKind === 'drill') {
        this.vmDrill.visible = true;
        const speed = this.actionHeld ? 26 : 3.5;
        this.drillSpin += dt * speed;
        this.vmDrillAuger.rotation.z = this.drillSpin;
        this.vmDrillGear.rotation.x = this.drillSpin * 0.7;
        this.vmDrill.position.z = -0.68 - (this.actionHeld ? 0.035 : 0);
      } else {
        this.vmPickaxe.visible = true;
      }
    } else if (act === 'CARVE') {
      this.vmChisel.visible = true;
    } else if (inv.carved > 0 || this.state.sandbox) {
      this.vmCarvedBlock.visible = true;
    } else if (inv.rough > 0) {
      this.vmRoughBlock.visible = true;
    } else {
      // Empty hands default to showing current starter/drill tool
      if (pKind === 'jackhammer') this.vmJackhammer.visible = true;
      else if (pKind === 'drill') this.vmDrill.visible = true;
      else this.vmPickaxe.visible = true;
    }

    // Smooth walk sway
    const swayX = Math.cos(this.bobPhase * 0.5) * 0.018 * Math.min(1, horizSpeed / 5);
    const swayY = Math.abs(Math.sin(this.bobPhase * 0.5)) * 0.02 * Math.min(1, horizSpeed / 5);
    this.vmRoot.position.set(swayX, -swayY, 0);

    // Pickaxe & chisel swing arc
    if (this.swingT > 0) {
      this.swingT = Math.max(0, this.swingT - dt * 4.2);
      const swingCurve = Math.sin(this.swingT * Math.PI);
      this.vmPickaxe.rotation.x = 0.22 - swingCurve * 1.15;
      this.vmPickaxe.position.z = -0.78 - swingCurve * 0.14;
      this.vmChisel.position.y = -swingCurve * 0.12;
      this.vmChisel.rotation.x = swingCurve * 0.45;
    } else {
      this.vmPickaxe.rotation.x = 0.22;
      this.vmPickaxe.position.z = -0.78;
      this.vmChisel.position.y = 0;
      this.vmChisel.rotation.x = 0;
    }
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
