import * as THREE from 'three';

export const FUEL_TYPES = [
  { id: 'gazole', label: 'Gazole', colorHex: 0xfacc15, accentHex: 0x1e1e1e, css: '#FACC15', pricePerLiter: 1.74 },
  { id: 'sans_plomb', label: 'Sans Plomb', colorHex: 0x22c55e, accentHex: 0x14532d, css: '#22C55E', pricePerLiter: 1.88 },
  { id: 'ecolo', label: 'Écolo', colorHex: 0x0ea5e9, accentHex: 0x34d399, css: '#0EA5E9', pricePerLiter: 1.12 }
];

/** Procedural crisp painted French storefront / road sign CanvasTexture */
function createSignTexture(title, subtitle = '', bgHex = '#2A1D12', fgHex = '#FFE799', borderHex = '#D99B2E') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = fgHex;
  ctx.textAlign = 'center';
  ctx.font = subtitle ? 'bold 44px Georgia, serif' : 'bold 50px Georgia, serif';
  ctx.fillText(title, 256, subtitle ? 62 : 82, 464);

  if (subtitle) {
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = borderHex;
    ctx.fillText(subtitle, 256, 100, 464);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Framed Pyramid Architectural Blueprint texture for the Mairie wall */
function createBlueprintTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#143B6B';
  ctx.fillRect(0, 0, 512, 320);

  // Blueprint grid
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.22)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 512; x += 24) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 320); ctx.stroke();
  }
  for (let y = 0; y < 320; y += 24) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
  }

  ctx.strokeStyle = '#E0F2FE';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, 484, 292);

  // Stepped Great Pyramid elevation drawing (left-centered cleanly)
  ctx.beginPath();
  ctx.moveTo(54, 255);
  ctx.lineTo(174, 75);
  ctx.lineTo(294, 255);
  ctx.closePath();
  ctx.stroke();

  // Horizontal courses
  ctx.lineWidth = 1.5;
  for (let i = 1; i <= 7; i++) {
    const frac = i / 8;
    const y = 255 - frac * 180;
    const halfW = (1 - frac) * 120;
    ctx.beginPath();
    ctx.moveTo(174 - halfW, y);
    ctx.lineTo(174 + halfW, y);
    ctx.stroke();
  }

  // Golden apex detail + technical callouts (generous right margin)
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(159, 97);
  ctx.lineTo(174, 75);
  ctx.lineTo(189, 97);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = '#E0F2FE';
  ctx.textAlign = 'left';
  ctx.font = 'bold 17px monospace';
  ctx.fillText('PLAN DU MONOLITHE', 302, 74, 188);
  ctx.font = 'bold 13.5px monospace';
  ctx.fillText('144 x 144 BASE', 302, 114, 188);
  ctx.fillText('1,005,840 BLOCS', 302, 142, 188);
  ctx.fillText('HAUTEUR: 216.0 M', 302, 170, 188);
  ctx.fillStyle = '#FDE047';
  ctx.fillText('PYRAMIDION OR', 302, 198, 188);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural weathered desert asphalt road texture with center dashes */
function createRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#5B534B';
  ctx.fillRect(0, 0, 256, 512);

  // Dusty sand-swept edges
  const edgeL = ctx.createLinearGradient(0, 0, 44, 0);
  edgeL.addColorStop(0, 'rgba(218, 178, 114, 0.85)');
  edgeL.addColorStop(1, 'rgba(218, 178, 114, 0)');
  ctx.fillStyle = edgeL;
  ctx.fillRect(0, 0, 44, 512);

  const edgeR = ctx.createLinearGradient(256, 0, 212, 0);
  edgeR.addColorStop(0, 'rgba(218, 178, 114, 0.85)');
  edgeR.addColorStop(1, 'rgba(218, 178, 114, 0)');
  ctx.fillStyle = edgeR;
  ctx.fillRect(212, 0, 44, 512);

  // Subtle asphalt grain
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,240,210,0.08)' : 'rgba(20,18,16,0.14)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Painted warm white shoulder stripes & dashed centerline
  ctx.fillStyle = 'rgba(246, 232, 198, 0.65)';
  ctx.fillRect(26, 0, 5, 512);
  ctx.fillRect(225, 0, 5, 512);

  ctx.fillStyle = 'rgba(250, 224, 140, 0.85)';
  for (let y = 24; y < 512; y += 128) {
    ctx.fillRect(124, y, 8, 68);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 16);
  return tex;
}

/** Diegetic Gas Pump LCD Canvas Screen generator */
function createPumpLcdCanvas(pumpNumber, fuelLabel = 'GAZOLE', liters = 0, euros = 0, active = false) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d');
  drawPumpLcd(ctx, pumpNumber, fuelLabel, liters, euros, active);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas: c, ctx, texture: tex };
}

function drawPumpLcd(ctx, pumpNumber, fuelLabel, liters, euros, active) {
  ctx.fillStyle = active ? '#0A251B' : '#101B18';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = active ? '#4ADE80' : '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 152);

  ctx.fillStyle = active ? '#FACC15' : '#94A3B8';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`POMPE #${pumpNumber}`, 16, 30);

  ctx.textAlign = 'right';
  ctx.fillStyle = fuelLabel === 'Écolo' ? '#38BDF8' : (fuelLabel === 'Sans Plomb' ? '#4ADE80' : '#FACC15');
  ctx.fillText(fuelLabel.toUpperCase(), 240, 30);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#CBD5E1';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('LITRES', 16, 72);
  ctx.fillText('TOTAL', 16, 124);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#86EFAC';
  ctx.font = 'bold 34px monospace';
  ctx.fillText(`${liters.toFixed(1)} L`, 240, 78);
  ctx.fillStyle = '#FDE047';
  ctx.fillText(`${euros.toFixed(2)} €`, 240, 130);
}

export class VillageBuilder {
  constructor(sceneManager, physics, audio) {
    this.sceneManager = sceneManager;
    this.scene = sceneManager.scene;
    this.physics = physics;
    this.audio = audio;

    this.root = new THREE.Group();
    this.root.name = 'DistantDesertVillage';
    this.scene.add(this.root);

    // Interactive registries
    this.doors = [];       // Hinged doors across all 8 buildings
    this.switches = [];    // Wall light switches inside every building
    this.pumps = [];       // All 12 triple-fuel gas pumps (2 rows x 6)
    this.buildings = [];   // Metadata for camera inspection & map guidance

    // Shared 2-light mobile-safe interior lighting pool (zero shader recompiles!)
    this.interiorLightPool = [
      new THREE.PointLight(0xffe1a8, 0, 16, 1.4),
      new THREE.PointLight(0xffe1a8, 0, 16, 1.4)
    ];
    this.scene.add(this.interiorLightPool[0], this.interiorLightPool[1]);

    // Shared active pump dynamic LCD texture (updates in real time when refueling)
    this.activeLcd = createPumpLcdCanvas(1, 'Gazole', 0, 0, true);
    this.idleLcdTex = createPumpLcdCanvas(0, 'PRÊT', 0, 0, false).texture;

    // Animated bakery oven flame
    this.ovenFlame = null;

    this._initSharedMaterials();
    this._buildRoadAndStreetlights();
    this._buildAllBuildings();
    this._buildGasStation();
  }

  _initSharedMaterials() {
    const sm = this.sceneManager;
    this.mats = {
      plasterWarm: new THREE.MeshStandardMaterial({ color: 0xeed9b1, roughness: 0.88 }),
      plasterOchre: new THREE.MeshStandardMaterial({ color: 0xe6be7e, roughness: 0.88 }),
      plasterRose: new THREE.MeshStandardMaterial({ color: 0xe8cab0, roughness: 0.88 }),
      plasterCivic: new THREE.MeshStandardMaterial({ map: sm.sandstoneTexture, color: 0xf4e3be, roughness: 0.82 }),
      plasterBakery: new THREE.MeshStandardMaterial({ color: 0xd98a5b, roughness: 0.85 }),
      plasterShop: new THREE.MeshStandardMaterial({ color: 0xf0e4cd, roughness: 0.84 }),
      interiorWall: new THREE.MeshStandardMaterial({ color: 0xf6ebd4, roughness: 0.90 }),
      floorTile: new THREE.MeshStandardMaterial({ color: 0xc9b493, roughness: 0.85 }),
      floorWood: sm.woodMaterial,
      concrete: new THREE.MeshStandardMaterial({ color: 0xa69d8f, roughness: 0.92 }),
      roofTerracotta: new THREE.MeshStandardMaterial({ color: 0xb04c2c, roughness: 0.80 }),
      roofSlate: new THREE.MeshStandardMaterial({ color: 0x4c5866, roughness: 0.78 }),
      wood: sm.woodMaterial,
      darkWood: new THREE.MeshStandardMaterial({ color: 0x5c391e, roughness: 0.82 }),
      bronze: sm.bronzeMaterial,
      gold: sm.goldMaterial,
      shutterBlue: new THREE.MeshStandardMaterial({ color: 0x2c669e, roughness: 0.72 }),
      shutterGreen: new THREE.MeshStandardMaterial({ color: 0x3f7a4c, roughness: 0.72 }),
      shutterAmber: new THREE.MeshStandardMaterial({ color: 0xb86d25, roughness: 0.72 }),
      glass: new THREE.MeshStandardMaterial({
        color: 0xa8dff5,
        roughness: 0.08,
        metalness: 0.25,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide
      }),
      tabacRed: new THREE.MeshStandardMaterial({ color: 0xd62828, emissive: 0x6b0f0f, emissiveIntensity: 0.45, roughness: 0.35 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xdad4c8, metalness: 0.82, roughness: 0.24 }),
      blackMetal: new THREE.MeshStandardMaterial({ color: 0x242629, metalness: 0.45, roughness: 0.62 }),
      whiteMetal: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.22, roughness: 0.38 }),
      breadCrust: new THREE.MeshStandardMaterial({ color: 0xc97b2c, roughness: 0.86 }),
      pastryGold: new THREE.MeshStandardMaterial({ color: 0xe8a838, roughness: 0.78 }),
      brickOven: new THREE.MeshStandardMaterial({ color: 0x8f3a24, roughness: 0.92 }),
      foliage: new THREE.MeshStandardMaterial({ color: 0x4c8a34, roughness: 0.8 }),
      flowerRed: new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.7 }),
      flowerGold: new THREE.MeshStandardMaterial({ color: 0xf4a261, roughness: 0.7 }),
      bedLinen: new THREE.MeshStandardMaterial({ color: 0x386699, roughness: 0.9 }),
      pillow: new THREE.MeshStandardMaterial({ color: 0xfaf3e0, roughness: 0.9 })
    };
  }

  /**
   * Builds the paved desert road from Pyramid Plaza (z=132) down to Village Square (z=332),
   * Gas Station driveway turnout, Cross Avenue, road signs, and streetlights.
   */
  _buildRoadAndStreetlights() {
    const roadMat = new THREE.MeshStandardMaterial({
      map: createRoadTexture(),
      roughness: 0.92,
      metalness: 0.02
    });

    // Main North-South Boulevard from Pyramid Plaza (z=132) to Mairie Plaza (z=334)
    const mainRoad = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 204), roadMat);
    mainRoad.rotation.x = -Math.PI * 0.5;
    mainRoad.position.set(18, 0.03, 234);
    mainRoad.receiveShadow = true;
    this.root.add(mainRoad);

    // Village Cross Avenue (z = 290, x = -28..64)
    const crossMat = roadMat.clone();
    crossMat.map = roadMat.map.clone();
    crossMat.map.repeat.set(1, 7);
    crossMat.map.needsUpdate = true;
    const crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 92), crossMat);
    crossRoad.rotation.x = -Math.PI * 0.5;
    crossRoad.rotation.z = Math.PI * 0.5;
    crossRoad.position.set(18, 0.025, 290);
    crossRoad.receiveShadow = true;
    this.root.add(crossRoad);

    // Gas Station Forecourt Connector Apron (x = 18..82, z = 206..250)
    const forecourt = new THREE.Mesh(new THREE.PlaneGeometry(66, 46), this.mats.concrete);
    forecourt.rotation.x = -Math.PI * 0.5;
    forecourt.position.set(52, 0.028, 228);
    forecourt.receiveShadow = true;
    this.root.add(forecourt);

    // Village Cobblestone / Sandstone Plaza around Mairie & central square
    const plaza = new THREE.Mesh(new THREE.PlaneGeometry(86, 108), this.mats.floorTile);
    plaza.rotation.x = -Math.PI * 0.5;
    plaza.position.set(18, 0.015, 306);
    plaza.receiveShadow = true;
    this.root.add(plaza);

    // Road Signs along the Desert Road
    const addRoadSign = (x, z, rotY, title, sub, bg = '#1E3A5F') => {
      const sg = new THREE.Group();
      sg.position.set(x, 0, z);
      sg.rotation.y = rotY;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.2, 6), this.mats.bronze);
      pole.position.y = 1.6;
      sg.add(pole);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.85, 0.08),
        new THREE.MeshStandardMaterial({ map: createSignTexture(title, sub, bg, '#FFF4D2', '#E5B454'), roughness: 0.5 })
      );
      board.position.y = 2.85;
      board.castShadow = true;
      sg.add(board);
      this.root.add(sg);
    };

    addRoadSign(11.5, 146, 0.15, 'VILLAGE → 120m', 'STATION • BOULANGERIE • MAIRIE');
    addRoadSign(24.5, 206, -0.35, 'STATION-ESSENCE →', '12 POMPES · GAZOLE · SP · ÉCOLO', '#14452F');
    addRoadSign(11.5, 252, 0.08, 'BIENVENUE AU VILLAGE', 'MAIRIE · MAGASIN · TABAC', '#6E3219');

    // Instanced Desert Road & Village Streetlights (1 draw call for poles, 1 for warm globes!)
    const lampSpots = [
      [11.8, 162], [24.2, 162], [11.8, 186], [24.2, 186], [11.8, 210],
      [11.8, 240], [11.8, 264], [24.2, 264], [11.8, 298], [24.2, 298],
      [11.8, 326], [24.2, 326], [-2, 284], [36, 284]
    ];
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 4.8, 7);
    const globeGeo = new THREE.SphereGeometry(0.26, 8, 6);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe8a3 });

    const poleInst = new THREE.InstancedMesh(poleGeo, this.mats.bronze, lampSpots.length);
    const globeInst = new THREE.InstancedMesh(globeGeo, lampMat, lampSpots.length);
    const d = new THREE.Object3D();
    lampSpots.forEach(([lx, lz], i) => {
      d.position.set(lx, 2.4, lz);
      d.updateMatrix();
      poleInst.setMatrixAt(i, d.matrix);

      d.position.set(lx, 4.9, lz);
      d.updateMatrix();
      globeInst.setMatrixAt(i, d.matrix);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    globeInst.instanceMatrix.needsUpdate = true;
    this.root.add(poleInst, globeInst);
  }

  /**
   * Core Walkable Building Shell Builder!
   * Builds a 4-walled room rotated by `rotY` with exact doorway cutouts, windows, roof,
   * hinged door(s), ceiling light fixture + wall switch, and registers wall/door AABBs in PhysicsSystem!
   *
   * Convention: In building local space, front facade is at local +Z (facing +Z outward),
   * width along X (`-w/2..+w/2`), depth along Z (`-d/2..+d/2`).
   */
  _createBuildingShell({
    id, name, cx, cz, rotY, width, depth, height = 3.8,
    exteriorMat, roofType = 'pitched', roofMat = this.mats.roofTerracotta,
    doubleDoor = false, doorWidth = doubleDoor ? 2.2 : 1.25, doorHeight = 2.45,
    glassDoor = false, shutterMat = this.mats.shutterBlue,
    signText = '', signSub = '', signBg = '#2A1D12',
    wideStorefront = false, porchDepth = 0, steps = false
  }) {
    const group = new THREE.Group();
    group.position.set(cx, 0, cz);
    group.rotation.y = rotY;
    this.root.add(group);

    const hw = width * 0.5;
    const hd = depth * 0.5;
    const wt = 0.28; // wall thickness

    // Helper: convert building-local AABB to world AABB (exact for 0, ±90°, 180° rotations!)
    const addLocalCollider = (lx0, lx1, lz0, lz1, maxY = height) => {
      const pts = [
        new THREE.Vector3(lx0, 0, lz0),
        new THREE.Vector3(lx1, 0, lz0),
        new THREE.Vector3(lx0, 0, lz1),
        new THREE.Vector3(lx1, 0, lz1)
      ];
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const p of pts) {
        p.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
        p.x += cx;
        p.z += cz;
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
      }
      this.physics.registerStaticBox(minX, maxX, minZ, maxZ, maxY);
    };

    const addLocalMesh = (geo, mat, lx, ly, lz, cast = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(lx, ly, lz);
      m.castShadow = cast;
      m.receiveShadow = true;
      group.add(m);
      return m;
    };

    // 1. Walkable Floor Slab + Ceiling
    addLocalMesh(new THREE.BoxGeometry(width + 0.2, 0.12, depth + 0.2), this.mats.floorTile, 0, 0.04, 0, false);
    addLocalMesh(new THREE.BoxGeometry(width, 0.14, depth), this.mats.interiorWall, 0, height - 0.05, 0, false);

    // 2. Back Wall (-Z) & Side Walls (-X, +X)
    addLocalMesh(new THREE.BoxGeometry(width, height, wt), exteriorMat, 0, height * 0.5, -hd + wt * 0.5);
    addLocalCollider(-hw, hw, -hd, -hd + wt);

    addLocalMesh(new THREE.BoxGeometry(wt, height, depth), exteriorMat, -hw + wt * 0.5, height * 0.5, 0);
    addLocalCollider(-hw, -hw + wt, -hd, hd);

    addLocalMesh(new THREE.BoxGeometry(wt, height, depth), exteriorMat, hw - wt * 0.5, height * 0.5, 0);
    addLocalCollider(hw - wt, hw, -hd, hd);

    // 3. Front Wall (+Z) split around the real open doorway!
    const halfDoor = doorWidth * 0.5;
    const sideWallW = (width - doorWidth) * 0.5;

    if (wideStorefront) {
      // Lower masonry knee-wall + wide transparent display glass on both sides of doorway!
      for (const s of [-1, 1]) {
        const sx = s * (halfDoor + sideWallW * 0.5);
        addLocalMesh(new THREE.BoxGeometry(sideWallW, 0.95, wt), exteriorMat, sx, 0.475, hd - wt * 0.5);
        addLocalMesh(new THREE.BoxGeometry(sideWallW, height - 2.65, wt), exteriorMat, sx, 2.65 + (height - 2.65) * 0.5, hd - wt * 0.5);
        const winGlass = new THREE.Mesh(new THREE.PlaneGeometry(sideWallW - 0.22, 1.7), this.mats.glass);
        winGlass.position.set(sx, 1.80, hd - wt * 0.5);
        group.add(winGlass);
        // Corner pilaster
        addLocalMesh(new THREE.BoxGeometry(0.28, height, wt + 0.06), exteriorMat, s * (hw - 0.14), height * 0.5, hd - wt * 0.5);
        addLocalCollider(s < 0 ? -hw : halfDoor, s < 0 ? -halfDoor : hw, hd - wt, hd);
      }
    } else {
      // Residential/Civic front wall with framed windows, shutters & flower boxes
      for (const s of [-1, 1]) {
        const sx = s * (halfDoor + sideWallW * 0.5);
        addLocalMesh(new THREE.BoxGeometry(sideWallW, height, wt), exteriorMat, sx, height * 0.5, hd - wt * 0.5);
        addLocalCollider(s < 0 ? -hw : halfDoor, s < 0 ? -halfDoor : hw, hd - wt, hd);

        if (sideWallW >= 2.2) {
          // Framed window + shutters + flower box on front facade
          const winFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.18, 0.08), this.mats.darkWood);
          winFrame.position.set(sx, 1.85, hd + 0.03);
          group.add(winFrame);

          const winPane = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.02), this.mats.glass);
          winPane.position.set(sx, 1.85, hd + 0.08);
          group.add(winPane);

          if (shutterMat) {
            for (const sh of [-1, 1]) {
              const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.2, 0.06), shutterMat);
              shutter.position.set(sx + sh * 0.76, 1.85, hd + 0.04);
              group.add(shutter);
            }
            // Flower box under window
            const box = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.24, 0.28), this.mats.roofTerracotta);
            box.position.set(sx, 1.12, hd + 0.16);
            group.add(box);
            const bush = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.18, 0.22), this.mats.foliage);
            bush.position.set(sx, 1.28, hd + 0.16);
            group.add(bush);
            for (let f = -2; f <= 2; f++) {
              const fl = new THREE.Mesh(new THREE.SphereGeometry(0.065, 5, 4), f % 2 === 0 ? this.mats.flowerRed : this.mats.flowerGold);
              fl.position.set(sx + f * 0.21, 1.38, hd + 0.18);
              group.add(fl);
            }
          }
        }
      }
    }

    // Header lintel above doorway + door jamb trim
    const lintelH = height - doorHeight;
    if (lintelH > 0.05) {
      addLocalMesh(new THREE.BoxGeometry(doorWidth + 0.12, lintelH, wt), exteriorMat, 0, doorHeight + lintelH * 0.5, hd - wt * 0.5);
    }
    addLocalMesh(new THREE.BoxGeometry(0.12, doorHeight, wt + 0.06), this.mats.darkWood, -halfDoor, doorHeight * 0.5, hd - wt * 0.5);
    addLocalMesh(new THREE.BoxGeometry(0.12, doorHeight, wt + 0.06), this.mats.darkWood, halfDoor, doorHeight * 0.5, hd - wt * 0.5);

    // 4. Optional Front Porch or Civic Steps
    if (porchDepth > 0) {
      addLocalMesh(new THREE.BoxGeometry(width * 0.85, 0.12, porchDepth), this.mats.wood, 0, 0.06, hd + porchDepth * 0.5, false);
      addLocalMesh(new THREE.BoxGeometry(width * 0.88, 0.12, porchDepth + 0.2), roofMat, 0, 2.95, hd + porchDepth * 0.5);
      for (const px of [-width * 0.38, width * 0.38]) {
        addLocalMesh(new THREE.CylinderGeometry(0.10, 0.12, 2.9, 8), this.mats.wood, px, 1.45, hd + porchDepth - 0.18);
      }
    }
    if (steps) {
      addLocalMesh(new THREE.BoxGeometry(width * 0.65, 0.14, 1.6), this.mats.concrete, 0, 0.07, hd + 0.8, false);
      addLocalMesh(new THREE.BoxGeometry(width * 0.52, 0.14, 0.85), this.mats.concrete, 0, 0.16, hd + 0.42, false);
    }

    // 5. Roof Silhouette (pitched tiled roof OR flat desert timber-beamed parapet roof)
    if (roofType === 'pitched') {
      const roofH = 2.05;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(Math.max(width, depth) * 0.74, roofH, 4), roofMat);
      cone.rotation.y = Math.PI * 0.25;
      cone.scale.set(width / Math.max(width, depth), 1, depth / Math.max(width, depth));
      cone.position.set(0, height + roofH * 0.5 - 0.05, 0);
      cone.castShadow = true;
      cone.receiveShadow = true;
      group.add(cone);
    } else {
      // Parapet flat desert roof with exposed horizontal cedar roof beams high above signage
      const pH = 0.68;
      addLocalMesh(new THREE.BoxGeometry(width + 0.3, pH, 0.28), exteriorMat, 0, height + pH * 0.5, hd);
      addLocalMesh(new THREE.BoxGeometry(width + 0.3, pH, 0.28), exteriorMat, 0, height + pH * 0.5, -hd);
      addLocalMesh(new THREE.BoxGeometry(0.28, pH, depth + 0.3), exteriorMat, -hw, height + pH * 0.5, 0);
      addLocalMesh(new THREE.BoxGeometry(0.28, pH, depth + 0.3), exteriorMat, hw, height + pH * 0.5, 0);
      const beamGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.42, 6);
      beamGeo.rotateX(Math.PI * 0.5);
      for (let bx = -hw + 1.2; bx <= hw - 1.2; bx += 1.6) {
        addLocalMesh(beamGeo, this.mats.darkWood, bx, height + 0.38, hd + 0.16);
      }
    }

    // 6. Storefront / Building Signboard (cleanly mounted clear of roof eaves, porch roofs, and portico columns!)
    if (signText) {
      const signMat = new THREE.MeshStandardMaterial({
        map: createSignTexture(signText, signSub, signBg, '#FFF3CC', '#E5B454'),
        roughness: 0.42
      });
      const signW = Math.min(width * 0.78, 5.4);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(signW, 0.86, 0.12), signMat);
      if (porchDepth > 0) {
        // Mounted proudly on the front porch roof fascia (zero overhang clipping!)
        sign.position.set(0, 3.26, hd + porchDepth + 0.14);
      } else if (steps) {
        // Mounted on front civic portico entablature clearly in front of & above columns
        sign.position.set(0, height - 0.36, hd + 0.68);
      } else {
        // Mounted cleanly on front storefront facade below parapet vigas & above doorway/awning
        sign.position.set(0, height - 0.50, hd + 0.12);
      }
      sign.castShadow = true;
      group.add(sign);
    }

    // 7. Hinged Physical Front Door(s) with exact Hinge Pivot + Dynamic Door Collider!
    const registerHingedDoor = (label, pivotLocalX, pivotLocalZ, leafW, leafH, swingDir, isGlass, isMetal = false) => {
      const pivot = new THREE.Group();
      pivot.position.set(pivotLocalX, 0.08, pivotLocalZ);
      const offsetDir = swingDir > 0 ? 1 : -1;

      const panelMat = isGlass ? this.mats.glass : this.mats.darkWood;
      if (isGlass) {
        // Glass door with dark bronze perimeter frame
        const frameTop = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.10, 0.08), this.mats.bronze);
        frameTop.position.set(offsetDir * leafW * 0.5, leafH - 0.05, 0);
        const frameBot = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.24, 0.08), this.mats.bronze);
        frameBot.position.set(offsetDir * leafW * 0.5, 0.12, 0);
        const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.09, leafH, 0.08), this.mats.bronze);
        frameL.position.set(offsetDir * 0.045, leafH * 0.5, 0);
        const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.09, leafH, 0.08), this.mats.bronze);
        frameR.position.set(offsetDir * (leafW - 0.045), leafH * 0.5, 0);
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(leafW - 0.16, leafH - 0.32), panelMat);
        pane.position.set(offsetDir * leafW * 0.5, leafH * 0.5 + 0.06, 0);
        pivot.add(frameTop, frameBot, frameL, frameR, pane);
      } else {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, 0.09), panelMat);
        panel.position.set(offsetDir * leafW * 0.5, leafH * 0.5, 0);
        panel.castShadow = true;
        pivot.add(panel);
      }

      // Brass door handle on both exterior and interior sides
      const handleX = offsetDir * (leafW - 0.16);
      const hExt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.16), this.mats.gold);
      hExt.position.set(handleX, 1.05, 0);
      pivot.add(hExt);

      group.add(pivot);

      // Compute world-space door center & closed collider box
      const midLocal = new THREE.Vector3(pivotLocalX + offsetDir * leafW * 0.5, 1.15, pivotLocalZ);
      const worldCenter = midLocal.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY).add(new THREE.Vector3(cx, 0, cz));

      const doorObj = {
        label,
        pivot,
        open: false,
        angle: 0,
        openAngle: (swingDir > 0 ? -1 : 1) * (Math.PI * 0.52), // swings cleanly inward/outward
        isMetal,
        worldCenter,
        toggle: () => {
          doorObj.open = !doorObj.open;
          if (doorObj.open) this.audio.playDoorOpen(isMetal);
          else this.audio.playDoorClose(isMetal);
          return doorObj.open;
        },
        isClosed: () => Math.abs(doorObj.angle) < 0.45
      };

      // World AABB for closed door leaf
      const c0 = new THREE.Vector3(pivotLocalX, 0, pivotLocalZ - 0.16).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      const c1 = new THREE.Vector3(pivotLocalX + offsetDir * leafW, 0, pivotLocalZ + 0.16).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      doorObj.minX = cx + Math.min(c0.x, c1.x);
      doorObj.maxX = cx + Math.max(c0.x, c1.x);
      doorObj.minZ = cz + Math.min(c0.z, c1.z);
      doorObj.maxZ = cz + Math.max(c0.z, c1.z);
      doorObj.maxY = leafH;

      this.doors.push(doorObj);
      this.physics.registerDoorCollider(doorObj);
      return doorObj;
    };

    if (doubleDoor) {
      const leafW = doorWidth * 0.5 - 0.03;
      const dLeft = registerHingedDoor(`Porte ${name}`, -halfDoor, hd - wt * 0.5, leafW, doorHeight - 0.06, 1, glassDoor, glassDoor);
      const dRight = registerHingedDoor(`Porte ${name}`, halfDoor, hd - wt * 0.5, leafW, doorHeight - 0.06, -1, glassDoor, glassDoor);
      // Sync double doors so opening one opens both gracefully!
      dLeft.partner = dRight;
      dRight.partner = dLeft;
    } else {
      registerHingedDoor(`Porte ${name}`, -halfDoor, hd - wt * 0.5, doorWidth - 0.04, doorHeight - 0.06, 1, glassDoor, glassDoor);
    }

    // 8. Interior Ceiling Light Fixture + Working Wall Light Switch inside entrance!
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff3cc,
      emissive: 0xffd275,
      emissiveIntensity: 1.4,
      roughness: 0.25
    });
    const fixture = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.14, 10), bulbMat);
    fixture.position.set(0, height - 0.18, 0);
    group.add(fixture);

    // Wall Light Switch Plate mounted right beside the interior doorway (+X side)
    const swX = halfDoor + 0.42;
    const swZ = hd - wt - 0.04;
    const swPlate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.05), this.mats.whiteMetal);
    swPlate.position.set(swX, 1.32, swZ);
    group.add(swPlate);
    const swRocker = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, 0.08), this.mats.gold);
    swRocker.position.set(swX, 1.32, swZ - 0.02);
    group.add(swRocker);

    const swWorldPos = new THREE.Vector3(swX, 1.32, swZ).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY).add(new THREE.Vector3(cx, 0, cz));
    const roomLightPos = new THREE.Vector3(cx, height - 0.6, cz);

    const lightSwitch = {
      buildingId: id,
      name,
      isOn: true, // Warm lights welcoming by default — click switch to toggle OFF/ON!
      worldPos: swWorldPos,
      roomPos: roomLightPos,
      bulbMat,
      rocker: swRocker,
      toggle: () => {
        lightSwitch.isOn = !lightSwitch.isOn;
        lightSwitch.bulbMat.emissiveIntensity = lightSwitch.isOn ? 1.45 : 0.04;
        lightSwitch.rocker.rotation.x = lightSwitch.isOn ? 0.25 : -0.25;
        this.audio.playLightSwitch(lightSwitch.isOn);
        return lightSwitch.isOn;
      }
    };
    this.switches.push(lightSwitch);

    const meta = {
      id, name, cx, cz, rotY, width, depth, height,
      group, addLocalMesh, addLocalCollider, registerHingedDoor, lightSwitch
    };
    this.buildings.push(meta);
    return meta;
  }

  /** Helper: Furnish a residential Village House (living room, kitchen counter, bedroom) */
  _furnishHouse(b, rugColorHex) {
    const { addLocalMesh } = b;
    // Woven Living Room Rug
    addLocalMesh(
      new THREE.BoxGeometry(3.2, 0.03, 2.4),
      new THREE.MeshStandardMaterial({ color: rugColorHex, roughness: 0.95 }),
      -1.8, 0.11, 0.8, false
    );
    // Wooden Dining Table + 4 Chairs
    addLocalMesh(new THREE.BoxGeometry(1.7, 0.10, 1.05), this.mats.wood, -1.8, 0.86, 0.8);
    for (const lx of [-0.72, 0.72]) {
      for (const lz of [-0.42, 0.42]) {
        addLocalMesh(new THREE.BoxGeometry(0.09, 0.78, 0.09), this.mats.darkWood, -1.8 + lx, 0.45, 0.8 + lz);
      }
    }
    for (const [chX, chZ] of [[-1.8, 1.55], [-1.8, 0.05], [-2.9, 0.8], [-0.7, 0.8]]) {
      addLocalMesh(new THREE.BoxGeometry(0.46, 0.08, 0.46), this.mats.wood, chX, 0.50, chZ);
      addLocalMesh(new THREE.BoxGeometry(0.44, 0.44, 0.08), this.mats.darkWood, chX, 0.76, chZ + (chZ > 0.8 ? 0.2 : -0.2));
    }

    // Kitchen Counter + Basin Sink + Upper Shelf along Back-Left Wall
    addLocalMesh(new THREE.BoxGeometry(2.8, 0.92, 0.78), this.mats.wood, -2.5, 0.52, -3.25);
    addLocalMesh(new THREE.BoxGeometry(2.86, 0.08, 0.84), this.mats.floorTile, -2.5, 0.99, -3.25);
    addLocalMesh(new THREE.BoxGeometry(0.68, 0.10, 0.46), this.mats.chrome, -1.8, 1.04, -3.25);
    addLocalMesh(new THREE.BoxGeometry(2.2, 0.10, 0.34), this.mats.darkWood, -2.5, 2.05, -3.45);
    for (let j = 0; j < 4; j++) {
      addLocalMesh(new THREE.CylinderGeometry(0.09, 0.10, 0.24, 8), j % 2 === 0 ? this.mats.roofTerracotta : this.mats.gold, -3.2 + j * 0.45, 2.22, -3.45);
    }

    // Bedroom Corner (Back-Right): Wooden Bed + Mattress + Pillows + Nightstand
    addLocalMesh(new THREE.BoxGeometry(1.75, 0.40, 2.25), this.mats.darkWood, 2.9, 0.28, -2.3);
    addLocalMesh(new THREE.BoxGeometry(1.62, 0.22, 2.12), this.mats.bedLinen, 2.9, 0.58, -2.3);
    addLocalMesh(new THREE.BoxGeometry(0.66, 0.14, 0.40), this.mats.pillow, 2.55, 0.74, -3.05);
    addLocalMesh(new THREE.BoxGeometry(0.66, 0.14, 0.40), this.mats.pillow, 3.25, 0.74, -3.05);
    addLocalMesh(new THREE.BoxGeometry(1.82, 0.95, 0.12), this.mats.darkWood, 2.9, 0.72, -3.45);
    // Nightstand + bedside lamp
    addLocalMesh(new THREE.BoxGeometry(0.55, 0.62, 0.55), this.mats.wood, 1.65, 0.38, -3.15);
    addLocalMesh(new THREE.CylinderGeometry(0.14, 0.18, 0.26, 8), this.mats.gold, 1.65, 0.82, -3.15);
  }

  _buildAllBuildings() {
    // =========================================================================
    // 1. THREE VISITABLE VILLAGE HOUSES (Maison 1, Maison 2, Maison 3)
    // =========================================================================
    const h1 = this._createBuildingShell({
      id: 'maison1', name: 'Maison 1',
      cx: -12, cz: 266, rotY: Math.PI * 0.5, width: 9, depth: 8, height: 3.7,
      exteriorMat: this.mats.plasterWarm, roofType: 'pitched', roofMat: this.mats.roofTerracotta,
      shutterMat: this.mats.shutterBlue, porchDepth: 1.5,
      signText: 'MAISON 1', signBg: '#5A3416'
    });
    this._furnishHouse(h1, 0x9e3c24);

    const h2 = this._createBuildingShell({
      id: 'maison2', name: 'Maison 2',
      cx: -12, cz: 316, rotY: Math.PI * 0.5, width: 9, depth: 8, height: 3.7,
      exteriorMat: this.mats.plasterOchre, roofType: 'flat', roofMat: this.mats.roofTerracotta,
      shutterMat: this.mats.shutterGreen, porchDepth: 1.4,
      signText: 'MAISON 2', signBg: '#2F5233'
    });
    this._furnishHouse(h2, 0x26547c);

    const h3 = this._createBuildingShell({
      id: 'maison3', name: 'Maison 3',
      cx: 46, cz: 316, rotY: -Math.PI * 0.5, width: 9, depth: 8, height: 3.7,
      exteriorMat: this.mats.plasterRose, roofType: 'pitched', roofMat: this.mats.roofSlate,
      shutterMat: this.mats.shutterAmber, porchDepth: 1.5,
      signText: 'MAISON 3', signBg: '#6B2F20'
    });
    this._furnishHouse(h3, 0xb87a24);

    // =========================================================================
    // 2. GENERAL STORE / GROCERY (Magasin)
    // =========================================================================
    const store = this._createBuildingShell({
      id: 'magasin', name: 'Magasin',
      cx: 46, cz: 266, rotY: -Math.PI * 0.5, width: 12, depth: 10, height: 4.1,
      exteriorMat: this.mats.plasterShop, roofType: 'flat',
      doubleDoor: true, glassDoor: true, wideStorefront: true,
      signText: 'MAGASIN GÉNÉRAL', signSub: 'ÉPICERIE • OUTILS • PROVISIONS', signBg: '#1D4682'
    });

    // 3 Stocked Wooden Shelving Aisles (crates, jars, bread, drinks, copper supplies) with welcoming front lobby
    const itemColors = [0xd9534f, 0x5cb85c, 0xf0ad4e, 0x3b82f6, 0xe8a838, 0xc97b2c];
    const itemMats = itemColors.map((hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.65 }));
    for (const ax of [-3.6, 0.0, 3.6]) {
      const aisleLen = ax === 0.0 ? 3.2 : 4.2;
      const aisleZ = ax === 0.0 ? -2.2 : -1.4;
      store.addLocalMesh(new THREE.BoxGeometry(0.76, 2.25, aisleLen), this.mats.wood, ax, 1.18, aisleZ);
      for (let shelfY of [0.65, 1.25, 1.85]) {
        const zStart = aisleZ - aisleLen * 0.42;
        const zEnd = aisleZ + aisleLen * 0.42;
        for (let iz = zStart; iz <= zEnd; iz += 0.68) {
          const mat = itemMats[Math.abs(Math.round(ax * 3 + iz * 5)) % itemMats.length];
          store.addLocalMesh(new THREE.BoxGeometry(0.84, 0.28, 0.34), mat, ax, shelfY + 0.14, iz);
        }
      }
    }
    // Checkout Counter + Diegetic Cash Register & Digital LCD
    store.addLocalMesh(new THREE.BoxGeometry(3.2, 1.05, 0.85), this.mats.darkWood, -3.6, 0.58, 3.1);
    store.addLocalMesh(new THREE.BoxGeometry(0.55, 0.32, 0.42), this.mats.chrome, -3.2, 1.26, 3.1);
    store.addLocalMesh(
      new THREE.BoxGeometry(0.32, 0.16, 0.06),
      new THREE.MeshBasicMaterial({ color: 0x4ade80 }),
      -3.2, 1.48, 3.24
    );

    // =========================================================================
    // 3. BUREAU DE TABAC (Medium-Large Corner Shop + Rear Storage Room Door)
    // =========================================================================
    const tabac = this._createBuildingShell({
      id: 'tabac', name: 'Bureau de Tabac',
      cx: -14, cz: 290, rotY: Math.PI * 0.5, width: 11.5, depth: 9.5, height: 4.0,
      exteriorMat: this.mats.plasterOchre, roofType: 'flat',
      doubleDoor: false, doorWidth: 1.5, glassDoor: true, wideStorefront: true,
      signText: 'BUREAU DE TABAC', signSub: 'PRESSE • LOTO • JOURNAUX', signBg: '#991B1B'
    });

    // Iconic illuminated Red/Amber French Tabac "Carotte" diamond beacon outside!
    const carotte = new THREE.Group();
    carotte.position.set(4.9, 3.05, 5.2);
    const cTop = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.72, 4), this.mats.tabacRed);
    cTop.position.y = 0.36;
    const cBot = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.72, 4), this.mats.tabacRed);
    cBot.rotation.z = Math.PI;
    cBot.position.y = -0.36;
    const cArm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.08), this.mats.blackMetal);
    cArm.position.set(-0.35, 0, 0);
    carotte.add(cTop, cBot, cArm);
    tabac.group.add(carotte);

    // Tiered Magazine & Newspaper Racks along Left Wall (-X)
    tabac.addLocalMesh(new THREE.BoxGeometry(0.72, 2.1, 4.6), this.mats.darkWood, -5.0, 1.1, 0.8);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 6; col++) {
        const coverMat = itemMats[(row * 3 + col) % itemMats.length];
        tabac.addLocalMesh(new THREE.BoxGeometry(0.06, 0.34, 0.52), coverMat, -4.60, 0.55 + row * 0.42, -1.0 + col * 0.72);
      }
    }

    // L-Shaped Glass Display Counter & Press/Lottery Stand (+X side)
    tabac.addLocalMesh(new THREE.BoxGeometry(4.2, 1.05, 0.92), this.mats.darkWood, 2.4, 0.58, 0.8);
    tabac.addLocalMesh(new THREE.BoxGeometry(4.1, 0.42, 0.88), this.mats.glass, 2.4, 1.28, 0.8);
    // Lottery / Press Display Kiosk
    tabac.addLocalMesh(new THREE.BoxGeometry(1.1, 1.65, 0.75), this.mats.shutterBlue, -1.6, 0.88, 1.6);
    tabac.addLocalMesh(new THREE.BoxGeometry(0.95, 0.55, 0.08), this.mats.gold, -1.6, 1.45, 2.0);

    // Rear Storage Partition Wall + Internal Hinged Rear Storage Door (z = -1.6)
    tabac.addLocalMesh(new THREE.BoxGeometry(4.2, 3.9, 0.24), this.mats.interiorWall, -3.5, 1.95, -1.6);
    tabac.addLocalMesh(new THREE.BoxGeometry(4.2, 3.9, 0.24), this.mats.interiorWall, 3.5, 1.95, -1.6);
    tabac.addLocalMesh(new THREE.BoxGeometry(2.8, 1.5, 0.24), this.mats.interiorWall, 0, 3.15, -1.6);
    tabac.addLocalCollider(-5.7, -1.4, -1.72, -1.48);
    tabac.addLocalCollider(1.4, 5.7, -1.72, -1.48);
    tabac.registerHingedDoor('Réserve Tabac', -0.62, -1.6, 1.22, 2.38, 1, false, false);

    // Stocked Back Storeroom Supply Crates
    for (let cx = -3.8; cx <= 3.8; cx += 1.9) {
      tabac.addLocalMesh(new THREE.BoxGeometry(1.05, 0.85, 0.95), this.mats.wood, cx, 0.52, -3.6);
    }

    // =========================================================================
    // 4. MAIRIE (Town Hall — Civic Centerpiece with Steps, Flagpoles & Pyramid Blueprints!)
    // =========================================================================
    const mairie = this._createBuildingShell({
      id: 'mairie', name: 'Mairie',
      cx: 18, cz: 344, rotY: Math.PI, width: 14, depth: 11, height: 4.8,
      exteriorMat: this.mats.plasterCivic, roofType: 'pitched', roofMat: this.mats.roofSlate,
      doubleDoor: true, doorWidth: 2.5, doorHeight: 2.8, glassDoor: false, shutterMat: this.mats.shutterBlue,
      steps: true, signText: 'MAIRIE DU VILLAGE', signSub: 'ADMINISTRATION • GRAND PROJET', signBg: '#1E3A8A'
    });

    // Civic Stone Columns supporting front stone portico entablature cleanly underneath the sign
    for (const px of [-3.6, -1.9, 1.9, 3.6]) {
      mairie.addLocalMesh(new THREE.CylinderGeometry(0.22, 0.26, 3.95, 10), this.mats.plasterCivic, px, 2.02, 5.95);
    }
    mairie.addLocalMesh(new THREE.BoxGeometry(8.2, 0.96, 0.65), this.mats.plasterCivic, 0, 4.44, 5.82);
    // Two Tall Outdoor Flagpoles with Fluttering Banners
    const flagColors = [0x1d4ed8, 0xd97706];
    [-5.6, 5.6].forEach((fx, idx) => {
      mairie.addLocalMesh(new THREE.CylinderGeometry(0.06, 0.09, 6.2, 8), this.mats.chrome, fx, 3.1, 6.8);
      mairie.addLocalMesh(new THREE.SphereGeometry(0.14, 8, 6), this.mats.gold, fx, 6.25, 6.8);
      mairie.addLocalMesh(
        new THREE.BoxGeometry(1.4, 0.88, 0.05),
        new THREE.MeshStandardMaterial({ color: flagColors[idx], roughness: 0.7 }),
        fx + 0.72, 5.55, 6.8
      );
    });

    // Reception Desk in Lobby
    mairie.addLocalMesh(new THREE.BoxGeometry(3.4, 1.08, 0.9), this.mats.darkWood, -3.6, 0.60, 2.2);
    // Mayor's Grand Desk + Chair + Filing Cabinets
    mairie.addLocalMesh(new THREE.BoxGeometry(2.6, 0.86, 1.15), this.mats.darkWood, 0, 0.49, -3.4);
    mairie.addLocalMesh(new THREE.BoxGeometry(0.72, 1.15, 0.65), this.mats.roofTerracotta, 0, 0.64, -4.35);
    for (let f = 0; f < 3; f++) {
      mairie.addLocalMesh(new THREE.BoxGeometry(0.62, 1.65, 0.68), this.mats.bronze, -5.8 + f * 0.75, 0.88, -4.45);
    }
    // Framed Pyramid Blueprint on the Back Civic Wall!
    const bpMat = new THREE.MeshStandardMaterial({ map: createBlueprintTexture(), roughness: 0.4 });
    mairie.addLocalMesh(new THREE.BoxGeometry(3.6, 2.25, 0.10), this.mats.gold, 0, 2.55, -5.24);
    mairie.addLocalMesh(new THREE.PlaneGeometry(3.38, 2.04), bpMat, 0, 2.55, -5.18);

    // Long Council Meeting Table + 6 Chairs (East Wing)
    mairie.addLocalMesh(new THREE.BoxGeometry(1.6, 0.12, 4.4), this.mats.wood, 4.2, 0.86, -0.4);
    mairie.addLocalMesh(new THREE.BoxGeometry(0.32, 0.78, 3.6), this.mats.darkWood, 4.2, 0.45, -0.4);
    for (let mz = -1.8; mz <= 1.2; mz += 1.4) {
      mairie.addLocalMesh(new THREE.BoxGeometry(0.5, 0.56, 0.5), this.mats.shutterBlue, 3.0, 0.36, mz);
      mairie.addLocalMesh(new THREE.BoxGeometry(0.5, 0.56, 0.5), this.mats.shutterBlue, 5.4, 0.36, mz);
    }

    // =========================================================================
    // 5. BOULANGERIE (Bakery — Pastry Counter, Bread Racks & Glowing Brick Oven!)
    // =========================================================================
    const bakery = this._createBuildingShell({
      id: 'boulangerie', name: 'Boulangerie',
      cx: 46, cz: 292, rotY: -Math.PI * 0.5, width: 10, depth: 8.5, height: 3.9,
      exteriorMat: this.mats.plasterBakery, roofType: 'pitched', roofMat: this.mats.roofTerracotta,
      doubleDoor: false, doorWidth: 1.45, glassDoor: true, wideStorefront: true,
      signText: 'BOULANGERIE', signSub: 'PAIN CHAUD • BAGUETTES • CROISSANTS', signBg: '#7C2D12'
    });

    // Striped Bakery Awning above storefront
    const awning = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.12, 1.5), this.sceneManager.linenMaterial);
    awning.position.set(0, 2.85, 4.9);
    awning.rotation.x = 0.24;
    bakery.group.add(awning);

    // Glass Display Counter filled with Baguettes, Croissants & Round Loaves!
    bakery.addLocalMesh(new THREE.BoxGeometry(5.6, 0.96, 0.95), this.mats.wood, -0.4, 0.54, 0.65);
    bakery.addLocalMesh(new THREE.BoxGeometry(5.5, 0.52, 0.90), this.mats.glass, -0.4, 1.26, 0.65);

    // Golden baguettes
    for (let i = 0; i < 6; i++) {
      const bag = bakery.addLocalMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.62, 7), this.mats.breadCrust, -2.6 + i * 0.24, 1.12, 0.62);
      bag.rotation.x = Math.PI * 0.45;
      bag.rotation.z = 0.22;
    }
    // Crescent croissants
    for (let i = 0; i < 5; i++) {
      const cr = bakery.addLocalMesh(new THREE.TorusGeometry(0.09, 0.04, 6, 10, Math.PI * 1.25), this.mats.pastryGold, -0.6 + i * 0.30, 1.09, 0.68);
      cr.rotation.x = Math.PI * 0.5;
    }
    // Round sourdough loaves
    for (let i = 0; i < 4; i++) {
      const loaf = bakery.addLocalMesh(new THREE.SphereGeometry(0.18, 10, 8), this.mats.breadCrust, 1.0 + i * 0.42, 1.12, 0.64);
      loaf.scale.set(1.0, 0.62, 1.0);
    }

    // Multi-tier Wooden Bread Racks behind counter
    bakery.addLocalMesh(new THREE.BoxGeometry(3.8, 2.2, 0.55), this.mats.darkWood, -2.6, 1.15, -3.75);
    for (let sy of [0.7, 1.3, 1.9]) {
      for (let lx = -4.1; lx <= -1.1; lx += 0.6) {
        const l = bakery.addLocalMesh(new THREE.SphereGeometry(0.17, 8, 6), this.mats.pastryGold, lx, sy + 0.12, -3.65);
        l.scale.set(1.2, 0.65, 0.9);
      }
    }

    // Glowing Arched Brick Baking Oven in Back-Right Room!
    bakery.addLocalMesh(new THREE.BoxGeometry(2.6, 2.4, 2.0), this.mats.brickOven, 2.8, 1.25, -3.0);
    const ovenDome = bakery.addLocalMesh(new THREE.SphereGeometry(1.25, 12, 8), this.mats.brickOven, 2.8, 2.35, -3.0);
    ovenDome.scale.set(1, 0.75, 0.85);
    // Glowing hearth opening & fire embers
    const hearthMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a });
    bakery.addLocalMesh(new THREE.BoxGeometry(1.15, 0.72, 0.14), hearthMat, 2.8, 1.25, -1.96, false);
    this.ovenFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.52, 6),
      new THREE.MeshBasicMaterial({ color: 0xffe066 })
    );
    this.ovenFlame.position.set(2.8, 1.18, -1.92);
    bakery.group.add(this.ovenFlame);
  }

  /**
   * 6. VISITABLE GAS STATION (Station-Essence + Convenience Shop + Canopy with 2x6 Triple-Fuel Pumps!)
   */
  _buildGasStation() {
    // A. Visitable Convenience Shop Building (x = 76, z = 228, facing West -X toward forecourt)
    const shop = this._createBuildingShell({
      id: 'station_shop', name: 'Station-Essence',
      cx: 76, cz: 228, rotY: -Math.PI * 0.5, width: 12, depth: 9, height: 4.1,
      exteriorMat: this.mats.whiteMetal, roofType: 'flat',
      doubleDoor: true, doorWidth: 2.3, glassDoor: true, wideStorefront: true,
      signText: 'STATION-ESSENCE', signSub: 'BOUTIQUE • HUILES • CAFÉ • 24/24', signBg: '#0F3D2E'
    });

    // Convenience Shop Interior: Motor-oil cans, snack shelves, beverage cooler, cashier desk
    for (const sx of [-3.4, 0.4]) {
      shop.addLocalMesh(new THREE.BoxGeometry(0.75, 2.1, 3.8), this.mats.blackMetal, sx, 1.1, -0.8);
      for (let sy of [0.65, 1.25, 1.85]) {
        for (let sz = -2.2; sz <= 0.6; sz += 0.65) {
          const isOil = (Math.round(sz * 10) % 2 === 0);
          shop.addLocalMesh(
            new THREE.BoxGeometry(0.82, 0.28, 0.26),
            isOil ? this.mats.gold : this.mats.shutterBlue,
            sx, sy + 0.14, sz
          );
        }
      }
    }
    // Cold drink cooler along back wall
    shop.addLocalMesh(new THREE.BoxGeometry(2.8, 2.35, 0.82), this.mats.whiteMetal, 3.6, 1.22, -3.9);
    shop.addLocalMesh(new THREE.BoxGeometry(2.5, 1.85, 0.08), this.mats.glass, 3.6, 1.35, -3.46);
    // Cashier desk & terminal
    shop.addLocalMesh(new THREE.BoxGeometry(2.8, 1.05, 0.85), this.mats.darkWood, 3.6, 0.58, 2.4);
    shop.addLocalMesh(new THREE.BoxGeometry(0.5, 0.36, 0.36), this.mats.blackMetal, 3.4, 1.26, 2.4);
    shop.addLocalMesh(new THREE.BoxGeometry(0.4, 0.24, 0.05), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }), 3.4, 1.32, 2.60);

    // B. Covered Canopy Forecourt (spanning BOTH rows of 6 dispensers!)
    const canopyGroup = new THREE.Group();
    canopyGroup.position.set(47, 0, 228);
    this.root.add(canopyGroup);

    const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(28, 0.65, 34), this.mats.whiteMetal);
    canopyRoof.position.y = 4.95;
    canopyRoof.castShadow = true;
    canopyRoof.receiveShadow = true;
    canopyGroup.add(canopyRoof);

    // Terracotta & Gold fascia trim band around canopy perimeter
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(28.3, 0.36, 34.3), this.mats.roofTerracotta);
    fascia.position.y = 5.05;
    canopyGroup.add(fascia);

    // Illuminated Canopy Sign Faces (North, South, West)
    const canopySignMat = new THREE.MeshStandardMaterial({
      map: createSignTexture('STATION-ESSENCE', 'GAZOLE • SANS PLOMB • ÉCOLO', '#14452F', '#FFF4C2', '#FACC15'),
      roughness: 0.35
    });
    const signW = new THREE.Mesh(new THREE.PlaneGeometry(18, 1.05), canopySignMat);
    signW.rotation.y = -Math.PI * 0.5;
    signW.position.set(-14.22, 5.05, 0);
    canopyGroup.add(signW);

    const signN = new THREE.Mesh(new THREE.PlaneGeometry(16, 1.05), canopySignMat);
    signN.rotation.y = Math.PI;
    signN.position.set(0, 5.05, -17.22);
    canopyGroup.add(signN);

    const signS = new THREE.Mesh(new THREE.PlaneGeometry(16, 1.05), canopySignMat);
    signS.position.set(0, 5.05, 17.22);
    canopyGroup.add(signS);

    // 4 Heavy Canopy Support Columns (aligned cleanly with Row 1 & Row 2 ends so drive lanes are 100% unobstructed!)
    for (const px of [-8, 8]) {
      for (const pz of [-15.2, 15.2]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.72, 4.8, 0.72), this.mats.plasterCivic);
        col.position.set(px, 2.4, pz);
        col.castShadow = true;
        canopyGroup.add(col);
        this.physics.registerStaticBox(47 + px - 0.4, 47 + px + 0.4, 228 + pz - 0.4, 228 + pz + 0.4, 4.8);
      }
    }

    // Overhead glowing canopy ceiling LED strips
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xfff8e1 });
    for (const lx of [-8, 0, 8]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 28), ledMat);
      strip.position.set(lx, 4.60, 0);
      canopyGroup.add(strip);
    }

    // C. TWO PARALLEL ROWS OF 6 TRIPLE-FUEL DISPENSERS (12 PUMPS TOTAL!)
    // Row 1 (West): x = 39  |  Row 2 (East): x = 55
    // 6 Pumps per row along Z = [215.5, 220.5, 225.5, 230.5, 235.5, 240.5]
    const rowXs = [39, 55];
    const pumpZs = [215.5, 220.5, 225.5, 230.5, 235.5, 240.5];

    const islandGeo = new THREE.BoxGeometry(1.75, 0.18, 2.55);
    const bodyGeo = new THREE.BoxGeometry(1.05, 1.95, 0.72);
    const headerGeo = new THREE.BoxGeometry(1.16, 0.34, 0.78);
    const lcdGeo = new THREE.PlaneGeometry(0.84, 0.52);
    const nozzleBodyGeo = new THREE.BoxGeometry(0.11, 0.24, 0.14);
    const hoseGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.92, 6);

    const nozzleMats = FUEL_TYPES.map((ft) =>
      new THREE.MeshStandardMaterial({ color: ft.colorHex, roughness: 0.35, metalness: 0.25 })
    );
    const hoseMat = this.mats.blackMetal;
    const gradeBandGeo = new THREE.BoxGeometry(0.32, 0.14, 0.06);

    let pumpNumber = 1;
    rowXs.forEach((px, rowIdx) => {
      pumpZs.forEach((pz, colIdx) => {
        const pGroup = new THREE.Group();
        pGroup.position.set(px, 0, pz);

        // Raised safety curb island
        const island = new THREE.Mesh(islandGeo, this.mats.concrete);
        island.position.y = 0.09;
        island.receiveShadow = true;
        pGroup.add(island);

        // Dispenser cabinet & colored top fascia
        const cabinet = new THREE.Mesh(bodyGeo, this.mats.whiteMetal);
        cabinet.position.y = 1.12;
        cabinet.castShadow = true;
        cabinet.receiveShadow = true;
        pGroup.add(cabinet);

        const cap = new THREE.Mesh(headerGeo, this.mats.roofTerracotta);
        cap.position.y = 2.22;
        pGroup.add(cap);

        // Diegetic LCD Screens on both West (-X) and East (+X) faces!
        const lcdMat = new THREE.MeshBasicMaterial({ map: this.idleLcdTex });
        const lcdW = new THREE.Mesh(lcdGeo, lcdMat);
        lcdW.rotation.y = -Math.PI * 0.5;
        lcdW.position.set(-0.535, 1.56, 0);
        pGroup.add(lcdW);

        const lcdE = new THREE.Mesh(lcdGeo, lcdMat);
        lcdE.rotation.y = Math.PI * 0.5;
        lcdE.position.set(0.535, 1.56, 0);
        pGroup.add(lcdE);

        // 3 Color-Coded Fuel Nozzles + Hanging Hoses + Grade Badges (Gazole, Sans Plomb, Écolo)!
        const nozzleMeshes = {};
        FUEL_TYPES.forEach((ft, fIdx) => {
          const nzOff = (fIdx - 1) * 0.24; // -0.24, 0, +0.24 along Z

          // Colored fuel grade badge stripe on both sides
          for (const side of [-1, 1]) {
            const badge = new THREE.Mesh(gradeBandGeo, nozzleMats[fIdx]);
            badge.rotation.y = Math.PI * 0.5;
            badge.position.set(side * 0.535, 2.02, nzOff);
            pGroup.add(badge);
          }

          // Physical holstered nozzle & curved hose hanging cleanly on the West/Drive side
          const nSide = rowIdx === 0 ? 1 : -1; // face inward toward the wide central drive aisle!
          const holster = new THREE.Group();
          holster.position.set(nSide * 0.58, 1.10, nzOff);
          const nBody = new THREE.Mesh(nozzleBodyGeo, nozzleMats[fIdx]);
          const nSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.22, 6), this.mats.chrome);
          nSpout.position.y = 0.16;
          holster.add(nBody, nSpout);
          pGroup.add(holster);

          const hose = new THREE.Mesh(hoseGeo, hoseMat);
          hose.position.set(nSide * 0.62, 0.72, nzOff);
          hose.rotation.z = nSide * 0.12;
          pGroup.add(hose);

          nozzleMeshes[ft.id] = holster;
        });

        this.root.add(pGroup);
        this.physics.registerStaticBox(px - 0.62, px + 0.62, pz - 0.62, pz + 0.62, 2.4);

        this.pumps.push({
          id: pumpNumber,
          row: rowIdx + 1,
          indexInRow: colIdx + 1,
          position: new THREE.Vector3(px, 0, pz),
          hoseAnchor: new THREE.Vector3(px + (rowIdx === 0 ? 0.6 : -0.6), 1.45, pz),
          lcdMat,
          nozzleMeshes,
          litersDispensed: 0,
          eurosCost: 0
        });
        pumpNumber++;
      });
    });

    // Dynamic flexible black fuel hose connecting active pump to player/truck when fueling!
    const activeHoseGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 6);
    activeHoseGeo.rotateX(Math.PI * 0.5);
    this.activeHoseMesh = new THREE.Mesh(activeHoseGeo, hoseMat);
    this.activeHoseMesh.visible = false;
    this.scene.add(this.activeHoseMesh);
  }

  /** Activate a pump's live diegetic LCD screen and hide its holstered nozzle while held */
  setActivePumpVisual(pump, fuelTypeId, liters, euros) {
    for (const p of this.pumps) {
      const isThis = pump && p.id === pump.id;
      p.lcdMat.map = isThis ? this.activeLcd.texture : this.idleLcdTex;
      p.lcdMat.needsUpdate = true;
      for (const ft of FUEL_TYPES) {
        p.nozzleMeshes[ft.id].visible = !(isThis && ft.id === fuelTypeId);
      }
    }

    if (pump) {
      const ft = FUEL_TYPES.find((f) => f.id === fuelTypeId) || FUEL_TYPES[0];
      drawPumpLcd(this.activeLcd.ctx, pump.id, ft.label, liters, euros, true);
      this.activeLcd.texture.needsUpdate = true;
    }
  }

  updateActiveHose(pump, endWorldPos) {
    if (!pump || !endWorldPos) {
      this.activeHoseMesh.visible = false;
      return;
    }
    const start = pump.hoseAnchor;
    const dist = start.distanceTo(endWorldPos);
    this.activeHoseMesh.position.lerpVectors(start, endWorldPos, 0.5);
    this.activeHoseMesh.scale.set(1, 1, Math.max(0.05, dist));
    this.activeHoseMesh.lookAt(endWorldPos);
    this.activeHoseMesh.visible = true;
  }

  findNearestDoor(pos, maxDist = 2.45) {
    let best = null;
    let bestD = maxDist;
    for (const d of this.doors) {
      const dist = Math.hypot(pos.x - d.worldCenter.x, pos.z - d.worldCenter.z);
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best;
  }

  findNearestSwitch(pos, maxDist = 2.2) {
    let best = null;
    let bestD = maxDist;
    for (const sw of this.switches) {
      const dist = Math.hypot(pos.x - sw.worldPos.x, pos.z - sw.worldPos.z);
      if (dist < bestD) {
        bestD = dist;
        best = sw;
      }
    }
    return best;
  }

  findNearestPump(pos, maxDist = 3.2) {
    let best = null;
    let bestD = maxDist;
    for (const p of this.pumps) {
      const dist = Math.hypot(pos.x - p.position.x, pos.z - p.position.z);
      if (dist < bestD) {
        bestD = dist;
        best = p;
      }
    }
    return best;
  }

  update(dt, playerPos) {
    // 1. Smoothly rotate all hinged village building doors
    const blend = Math.min(1, dt * 8.0);
    for (const d of this.doors) {
      const target = d.open ? d.openAngle : 0;
      if (Math.abs(target - d.angle) > 0.001) {
        d.angle += (target - d.angle) * blend;
        d.pivot.rotation.y = d.angle;
      }
    }

    // 2. Flicker bakery brick oven flame
    if (this.ovenFlame) {
      const f = 0.85 + Math.sin(this.sceneManager.elapsed * 11.5) * 0.18;
      this.ovenFlame.scale.set(0.95, f, 0.95);
    }

    // 3. Snap our 2 pooled mobile-safe interior PointLights to the 2 closest toggled-ON rooms!
    if (playerPos) {
      const litRooms = [];
      for (const sw of this.switches) {
        if (!sw.isOn) continue;
        const d2 = (playerPos.x - sw.roomPos.x) ** 2 + (playerPos.z - sw.roomPos.z) ** 2;
        if (d2 < 32 * 32) litRooms.push({ sw, d2 });
      }
      litRooms.sort((a, b) => a.d2 - b.d2);

      for (let i = 0; i < this.interiorLightPool.length; i++) {
        const light = this.interiorLightPool[i];
        if (litRooms[i]) {
          light.position.copy(litRooms[i].sw.roomPos);
          light.intensity = 6.5;
        } else {
          light.intensity = 0;
        }
      }
    }
  }
}
