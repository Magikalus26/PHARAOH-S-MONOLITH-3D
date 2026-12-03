import * as THREE from 'three';
import { createBeveledBlockGeometry } from '../engine/PyramidBuilder.js';

const MAX_HOPPER_VISUALS = 10;
const MAX_OUTPUT_VISUALS = 12;

export class AutoCarverMachine {
  constructor(sceneManager, physics, audio) {
    this.sceneManager = sceneManager;
    this.scene = sceneManager.scene;
    this.physics = physics;
    this.audio = audio;

    this.placed = false;
    this.position = new THREE.Vector3(-12, 0, 117);
    this.yaw = 0;

    this.inputQueue = 0;
    this.outputStack = 0;
    this.hopperCapacity = 50;
    this.outputCapacity = 150;
    this.carveRate = 1.0; // blocks per second (1 -> 3 -> 8)

    this._progress = 0;
    this._sparkTimer = 0;
    this._tmpV = new THREE.Vector3();

    this.hopperMeshes = [];
    this.outputMeshes = [];

    this._buildMachineMesh();
    this._buildPlacementGhost();
  }

  _buildMachineMesh() {
    const g = new THREE.Group();
    const wood = this.sceneManager.woodMaterial;
    const bronze = this.sceneManager.bronzeMaterial;
    const copper = this.sceneManager.copperMaterial;
    const gold = this.sceneManager.goldMaterial;

    // 1. Heavy cedar machine table & legs
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.24, 1.85), wood);
    deck.position.set(0, 0.96, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    g.add(deck);

    const legGeo = new THREE.BoxGeometry(0.24, 0.96, 0.24);
    for (const lx of [-1.55, 1.55]) {
      for (const lz of [-0.72, 0.72]) {
        const leg = new THREE.Mesh(legGeo, wood);
        leg.position.set(lx, 0.48, lz);
        leg.castShadow = true;
        g.add(leg);

        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.16, 0.29), bronze);
        plate.position.set(lx, 0.82, lz);
        g.add(plate);
      }
    }

    // 2. Left Wooden Input Hopper (-X side)
    const hopperGroup = new THREE.Group();
    hopperGroup.position.set(-1.25, 1.42, 0);
    const wallFB = new THREE.BoxGeometry(1.15, 0.72, 0.12);
    const wallLR = new THREE.BoxGeometry(0.12, 0.72, 1.25);
    const wF = new THREE.Mesh(wallFB, wood); wF.position.z = 0.58; hopperGroup.add(wF);
    const wB = new THREE.Mesh(wallFB, wood); wB.position.z = -0.58; hopperGroup.add(wB);
    const wL = new THREE.Mesh(wallLR, wood); wL.position.x = -0.54; hopperGroup.add(wL);
    const wR = new THREE.Mesh(wallLR, wood); wR.position.x = 0.54; wR.scale.y = 0.55; wR.position.y = -0.16; hopperGroup.add(wR);
    // Bronze rim highlight on hopper
    const hRim = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.08, 1.32), bronze);
    hRim.position.y = 0.36;
    hopperGroup.add(hRim);
    g.add(hopperGroup);

    // Visual rough stones inside input hopper
    const roughGeo = new THREE.DodecahedronGeometry(0.22, 0);
    for (let i = 0; i < MAX_HOPPER_VISUALS; i++) {
      const m = new THREE.Mesh(roughGeo, this.sceneManager.roughStoneMaterial);
      const col = i % 2;
      const row = Math.floor(i / 2) % 2;
      const layer = Math.floor(i / 4);
      m.position.set(-1.25 + (col - 0.5) * 0.42, 1.24 + layer * 0.28, (row - 0.5) * 0.42);
      m.visible = false;
      g.add(m);
      this.hopperMeshes.push(m);
    }

    // 3. Central Mechanical Bronze Saw Arch & Spinning Serrated Copper Sawblade
    for (const sz of [-0.76, 0.76]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.35, 0.22), bronze);
      pillar.position.set(0, 1.65, sz);
      pillar.castShadow = true;
      g.add(pillar);
    }
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 1.78), bronze);
    archTop.position.set(0, 2.32, 0);
    archTop.castShadow = true;
    g.add(archTop);

    // Spinning circular copper sawblade with forged teeth
    this.sawBladeGroup = new THREE.Group();
    this.sawBladeGroup.position.set(0, 1.56, 0);

    const bladeDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.045, 20), copper);
    bladeDisc.rotation.x = Math.PI * 0.5;
    bladeDisc.castShadow = true;
    this.sawBladeGroup.add(bladeDisc);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 10), gold);
    hub.rotation.x = Math.PI * 0.5;
    this.sawBladeGroup.add(hub);

    const toothGeo = new THREE.ConeGeometry(0.065, 0.14, 4);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const tooth = new THREE.Mesh(toothGeo, copper);
      tooth.position.set(Math.cos(a) * 0.57, Math.sin(a) * 0.57, 0);
      tooth.rotation.z = a - Math.PI * 0.5;
      this.sawBladeGroup.add(tooth);
    }
    g.add(this.sawBladeGroup);

    // Side geared brass flywheel + bronze axle
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.92, 8), bronze);
    axle.rotation.x = Math.PI * 0.5;
    axle.position.set(0, 1.56, 0);
    g.add(axle);

    this.flywheelGroup = new THREE.Group();
    this.flywheelGroup.position.set(0, 1.56, 0.94);
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 6, 16), gold);
    this.flywheelGroup.add(wheelRim);
    const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.04), bronze);
    const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.04), bronze);
    this.flywheelGroup.add(spoke1, spoke2);
    g.add(this.flywheelGroup);

    // Active stone block feeding beneath the sawblade while carving
    const feedGeo = createBeveledBlockGeometry(0.56, 0.055);
    this.activeFeedBlock = new THREE.Mesh(feedGeo, this.sceneManager.carvedStoneMaterial);
    this.activeFeedBlock.position.set(0, 1.32, 0);
    this.activeFeedBlock.visible = false;
    g.add(this.activeFeedBlock);

    // 4. Right Output Chute & Carved Block Tray (+X side)
    const chute = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 1.36), wood);
    chute.position.set(1.22, 1.06, 0);
    chute.rotation.z = -0.06;
    chute.receiveShadow = true;
    g.add(chute);

    const stopRail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.24, 1.38), bronze);
    stopRail.position.set(1.78, 1.15, 0);
    g.add(stopRail);

    // Visual carved beveled limestone blocks stacked on the output tray
    const outBlockGeo = createBeveledBlockGeometry(0.42, 0.045);
    for (let i = 0; i < MAX_OUTPUT_VISUALS; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2) % 2;
      const layer = Math.floor(i / 4);
      const bm = new THREE.Mesh(outBlockGeo, this.sceneManager.carvedStoneMaterial);
      bm.position.set(1.04 + col * 0.45, 1.32 + layer * 0.43, (row - 0.5) * 0.46);
      bm.castShadow = true;
      bm.receiveShadow = true;
      bm.visible = false;
      g.add(bm);
      this.outputMeshes.push(bm);
    }

    g.visible = false;
    this.group = g;
    this.scene.add(g);
  }

  _buildPlacementGhost() {
    const g = new THREE.Group();
    const box = new THREE.BoxGeometry(3.7, 2.35, 1.95);
    const edges = new THREE.EdgesGeometry(box);
    this.ghostWireMat = new THREE.LineBasicMaterial({ color: 0xffd754, transparent: true, opacity: 0.95 });
    this.ghostFillMat = new THREE.MeshBasicMaterial({ color: 0xffd24d, transparent: true, opacity: 0.2, depthWrite: false });

    const fill = new THREE.Mesh(box, this.ghostFillMat);
    fill.position.y = 1.18;
    const wire = new THREE.LineSegments(edges, this.ghostWireMat);
    wire.position.y = 1.18;
    g.add(fill, wire);
    g.visible = false;
    this.ghostGroup = g;
    this.scene.add(g);
  }

  applyTierStats(tierInfo) {
    if (!tierInfo) return;
    this.carveRate = tierInfo.rate;
    this.hopperCapacity = tierInfo.hopperCap;
    this.outputCapacity = Math.max(150, tierInfo.hopperCap * 2);
  }

  placeAt(x, z, yaw) {
    this.position.set(x, 0, z);
    this.yaw = yaw;
    this.placed = true;
    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;
    this.group.visible = true;
    this.syncVisuals();
  }

  hideGhost() {
    this.ghostGroup.visible = false;
  }

  updateGhost(x, z, yaw, valid) {
    this.ghostGroup.position.set(x, 0, z);
    this.ghostGroup.rotation.y = yaw;
    this.ghostWireMat.color.setHex(valid ? 0xffd754 : 0xe65336);
    this.ghostFillMat.color.setHex(valid ? 0xffd24d : 0xd94b2b);
    this.ghostGroup.visible = true;
  }

  /** Load rough sandstone into the input hopper; returns how many blocks were loaded */
  loadRough(count) {
    if (!this.placed || count <= 0) return 0;
    const space = Math.max(0, this.hopperCapacity - this.inputQueue);
    const added = Math.min(space, count);
    this.inputQueue += added;
    this.syncVisuals();
    return added;
  }

  /** Collect finished carved limestone blocks from the output tray */
  takeCarved(maxCount) {
    if (!this.placed || maxCount <= 0 || this.outputStack <= 0) return 0;
    const taken = Math.min(maxCount, this.outputStack);
    this.outputStack -= taken;
    this.syncVisuals();
    return taken;
  }

  getHopperWorldPos(out = new THREE.Vector3()) {
    out.set(-1.25, 1.65, 0);
    out.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    out.add(this.position);
    return out;
  }

  getOutputWorldPos(out = new THREE.Vector3()) {
    out.set(1.25, 1.55, 0);
    out.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    out.add(this.position);
    return out;
  }

  syncVisuals() {
    const hopVis = this.inputQueue <= 0
      ? 0
      : Math.min(MAX_HOPPER_VISUALS, Math.ceil((this.inputQueue / Math.max(1, this.hopperCapacity)) * MAX_HOPPER_VISUALS));
    for (let i = 0; i < MAX_HOPPER_VISUALS; i++) {
      this.hopperMeshes[i].visible = i < hopVis;
    }

    const outVis = Math.min(MAX_OUTPUT_VISUALS, this.outputStack);
    for (let i = 0; i < MAX_OUTPUT_VISUALS; i++) {
      this.outputMeshes[i].visible = i < outVis;
    }
  }

  update(dt, playerPos, state, onCarvedCallback) {
    if (!this.placed) return;

    const processing = this.inputQueue > 0 && this.outputStack < this.outputCapacity;
    this.activeFeedBlock.visible = processing;

    if (!processing) {
      // Gently coast blade to a stop
      this._progress = 0;
      return;
    }

    // Spin circular copper sawblade & brass flywheel smoothly
    const spinSpeed = 10 + this.carveRate * 2.2;
    this.sawBladeGroup.rotation.z -= dt * spinSpeed;
    this.flywheelGroup.rotation.z -= dt * spinSpeed * 0.65;

    this._progress += dt * this.carveRate;
    const frac = this._progress % 1;
    this.activeFeedBlock.position.x = -0.55 + frac * 1.1;

    // Emit flying limestone dust & golden saw sparks + mechanical sawing audio
    this._sparkTimer -= dt;
    if (this._sparkTimer <= 0) {
      this._sparkTimer = Math.max(0.11, 0.28 - this.carveRate * 0.018);
      this._tmpV.set(this.position.x, this.position.y + 1.48, this.position.z);
      this.physics.spawnParticles(this._tmpV, 3, 0xf3d79b, 2.2, -11.0, 0.34, 0.6);
      this.physics.spawnParticles(this._tmpV, 2, 0xffe27a, 3.2, -12.0, 0.22, 0.45);
      this.physics.spawnDustCloud(this._tmpV, 1, 0xf5e3bc, 0.95);

      const dist = Math.hypot(playerPos.x - this.position.x, playerPos.z - this.position.z);
      if (dist < 18) {
        this.audio.playAutoSaw(1 - dist / 18);
      }
    }

    // Complete carved blocks
    if (this._progress >= 1) {
      const done = Math.min(
        Math.floor(this._progress),
        this.inputQueue,
        this.outputCapacity - this.outputStack
      );
      if (done > 0) {
        this._progress -= done;
        this.inputQueue -= done;
        this.outputStack += done;
        state.stats.stonesCarved += done;
        state.deben += done;
        this.syncVisuals();
        onCarvedCallback?.(done);
      }
    }
  }

  serialize() {
    return {
      placed: this.placed,
      x: this.position.x,
      z: this.position.z,
      yaw: this.yaw,
      inputQueue: this.inputQueue,
      outputStack: this.outputStack
    };
  }

  deserialize(data) {
    if (!data) {
      this.placed = false;
      this.group.visible = false;
      this.inputQueue = 0;
      this.outputStack = 0;
      return;
    }
    this.inputQueue = data.inputQueue || 0;
    this.outputStack = data.outputStack || 0;
    if (data.placed) {
      this.placeAt(data.x ?? -12, data.z ?? 117, data.yaw ?? 0);
    } else {
      this.placed = false;
      this.group.visible = false;
    }
  }
}
