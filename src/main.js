import './styles.css';
import { SceneManager } from './engine/SceneManager.js';
import { PyramidBuilder, TOTAL_BLOCKS } from './engine/PyramidBuilder.js';
import { PhysicsSystem } from './physics/PhysicsSystem.js';
import { AutoCarverMachine } from './gameplay/AutoCarverMachine.js';
import { RenaultMasterVan } from './vehicles/RenaultMasterVan.js';
import { VillageBuilder, FUEL_TYPES } from './world/VillageBuilder.js';
import { InteractionLoop } from './gameplay/InteractionLoop.js';
import { QuestCodex } from './ui/QuestCodex.js';
import { RadialToolWheel } from './ui/RadialToolWheel.js';
import {
  UpgradesDrawer,
  PICKAXE_TIERS,
  BACKPACK_TIERS,
  VACUUM_TIERS,
  AUTOCARVER_TIERS,
  SLED_TIERS
} from './ui/UpgradesDrawer.js';
import { SynthAudio } from './audio/SynthAudio.js';

const SAVE_KEY = 'pharaoh_monolith_3d_save_v1';

const ACTION_ICONS = {
  pickaxe: '⛏️',
  drill: '🔩',
  chisel: '🔨',
  grab: '🪨',
  load: '📦',
  sled: '🛷',
  place: '🧱',
  remove: '✖️',
  vacuum: '🌀',
  spit: '🔥',
  carver: '⚙️',
  compass: '𓂀',
  door: '🚪',
  light: '💡',
  fuel: '⛽',
  keys: '🔑',
  hands: '🤲'
};

class GameState {
  constructor() {
    this.mode = 'MENU'; // Strict state machine: 'MENU' | 'PLAYING'
    this.modalOpen = false;
    this.deben = 0;
    this.sandbox = false;
    this.selectedBrush = '1x1';
    this.activeTool = 'hands'; // 'hands' | 'drill' | 'vacuum' | 'carver' | 'truck_keys'
    this.inventory = { rough: 0, carved: 0 };
    this.upgrades = {
      pickaxe: 1,
      backpack: 1,
      vacuum: 0,
      autoCarver: 0,
      sled: 1,
      brush: 1
    };
    this.claimedQuests = [];
    this.stats = {
      stonesQuarried: 0,
      stonesCarved: 0,
      blocksPlacedTotal: 0,
      sledDeliveriesTotal: 0,
      sledDeliveriesNoSandbox: 0,
      immortalVizierUnlocked: false
    };
    this.settings = {
      muted: false,
      volume: 0.72,
      sensitivity: 1.0
    };
  }

  getPickaxeStats() {
    return PICKAXE_TIERS[Math.min(PICKAXE_TIERS.length - 1, Math.max(0, this.upgrades.pickaxe - 1))];
  }

  getBackpackStats() {
    return BACKPACK_TIERS[Math.min(BACKPACK_TIERS.length - 1, Math.max(0, this.upgrades.backpack - 1))];
  }

  getVacuumStats() {
    const lv = Math.max(1, Math.min(VACUUM_TIERS.length - 1, this.upgrades.vacuum || 1));
    return VACUUM_TIERS[lv];
  }

  getAutoCarverStats() {
    const lv = Math.max(0, Math.min(AUTOCARVER_TIERS.length - 1, this.upgrades.autoCarver || 0));
    return AUTOCARVER_TIERS[lv];
  }

  getSledStats() {
    return SLED_TIERS[Math.min(SLED_TIERS.length - 1, Math.max(0, this.upgrades.sled - 1))];
  }

  getCarryCapacity() {
    return this.getBackpackStats().capacity;
  }
}

class PharaohMonolithApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.audio = new SynthAudio();
    this.state = new GameState();

    // Core 3D Engine & Systems
    this.sceneManager = new SceneManager(this.canvas);
    this.pyramid = new PyramidBuilder(this.sceneManager.scene);
    this.physics = new PhysicsSystem(this.sceneManager, this.pyramid, this.audio);
    this.autoCarver = new AutoCarverMachine(this.sceneManager, this.physics, this.audio);
    this.truck = new RenaultMasterVan(this.sceneManager, this.physics, this.audio);
    this.physics.registerVehicle(this.truck);
    this.village = new VillageBuilder(this.sceneManager, this.physics, this.audio);

    this.interaction = new InteractionLoop({
      sceneManager: this.sceneManager,
      pyramidBuilder: this.pyramid,
      physics: this.physics,
      autoCarver: this.autoCarver,
      truck: this.truck,
      village: this.village,
      audio: this.audio,
      gameState: this.state,
      callbacks: {
        onStatsChanged: () => this.refreshHud(),
        onToast: (msg) => this.showToast(msg),
        onActionContextChanged: (ctx, placeMode, vacuumMode) => this.updateActionControls(ctx, placeMode, vacuumMode),
        onSelectTool: (toolId) => this.selectTool(toolId),
        onToggleWheel: () => this.radialWheel.toggle(),
        onDrivingChanged: (driving) => this.setDrivingMode(driving),
        onTruckHudTick: () => this.refreshDrivingHud(),
        onTruckIgnition: () => this.handleTruckIgnition(),
        onTruckLights: () => this.handleTruckLights(),
        onTruckHandbrake: () => this.handleTruckHandbrake()
      }
    });

    // Sleek 5-Wedge Radial Tool Wheel ("Roue des Outils")
    this.radialWheel = new RadialToolWheel({
      triggerEl: document.getElementById('btn-radial-wheel'),
      overlayEl: document.getElementById('radial-wheel-overlay'),
      gameState: this.state,
      autoCarver: this.autoCarver,
      audio: this.audio,
      onSelect: (toolId) => this.selectTool(toolId)
    });

    // Modals
    this.codex = new QuestCodex(
      document.getElementById('modal-codex'),
      this.state,
      this.pyramid,
      this.audio,
      (evt, quest) => {
        if (evt === 'CLOSE') {
          this.state.modalOpen = false;
        } else if (evt === 'CLAIM') {
          this.showToast(`Quest Claimed: ${quest.title} (+${quest.reward} 🪙)`);
          this.saveGame();
        }
        this.refreshHud();
      }
    );

    this.upgradesDrawer = new UpgradesDrawer(
      document.getElementById('modal-upgrades'),
      this.state,
      this.audio,
      (evt) => {
        if (evt === 'CLOSE') {
          this.state.modalOpen = false;
        } else {
          this.applyUpgradeStats();
          this.saveGame();
          if (evt === 'SANDBOX') {
            this.showToast(this.state.sandbox ? 'Sandbox Mode Enabled (Unlimited Blocks & Free Tools)' : 'Sandbox Mode Disabled');
          } else if (evt === 'UNLOCK_VACUUM') {
            this.showToast('Block Vacuum & Launcher Cannon Unlocked! Select it in Roue des Outils.');
          } else if (evt === 'UNLOCK_CARVER') {
            this.showToast('Automatic Stone-Carving Machine Ready! Tap PLACE SAW on desert sand.');
          } else if (evt === 'UPGRADE') {
            this.showToast('Equipment Upgraded!');
          }
        }
        this.refreshHud();
      }
    );

    this.optionsModalEl = document.getElementById('modal-options');
    this.toastEl = document.getElementById('toast-banner');
    this.toastTimer = null;
    this.lastSaveLabel = 'Not saved yet';

    // Load saved progress from localStorage before first render
    this.loadGame();
    this.applyUpgradeStats();

    // Bind Menu, HUD, Radial Wheel, Driving Cockpit, Joystick & Action Seal controls
    this._bindUI();
    this.setMode('MENU');
    this.refreshHud();

    // Auto-save timer (every 15s) + iOS Safari lifecycle save
    setInterval(() => {
      if (this.state.mode === 'PLAYING') this.saveGame(true);
    }, 15000);
    window.addEventListener('pagehide', () => this.saveGame(true));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.saveGame(true);
    });

    // Inspection hook for QA & automated verification
    window.__PHARAOH_GAME__ = {
      app: this,
      truck: this.truck,
      village: this.village,
      radialWheel: this.radialWheel,
      getMode: () => this.state.mode,
      getPlacedCount: () => this.pyramid.placedCount,
      getMaxInstances: () => this.pyramid.instancedMesh.instanceMatrix.count,
      getFps: () => this.fps
    };

    // Start locked 60 FPS game loop
    this.lastTime = performance.now();
    this.fps = 60;
    this._fpsFrames = 0;
    this._fpsAccum = 0;
    requestAnimationFrame((now) => this._loop(now));
  }

  _bindUI() {
    // MAIN MENU buttons
    document.getElementById('btn-menu-play').addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playUiClick();
      this.setMode('PLAYING');
    });

    document.getElementById('btn-menu-quests').addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playUiClick();
      this.state.modalOpen = true;
      this.codex.open();
    });

    document.getElementById('btn-menu-upgrades').addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playUiClick();
      this.state.modalOpen = true;
      this.upgradesDrawer.open();
    });

    const openOptions = () => {
      this.audio.unlock();
      this.audio.playUiClick();
      this.openOptionsModal();
    };
    document.getElementById('btn-menu-options').addEventListener('click', openOptions);
    document.getElementById('menu-quick-options').addEventListener('click', openOptions);

    // IN-GAME HUD top bar buttons
    document.getElementById('hud-home').addEventListener('click', () => {
      this.audio.playUiClick();
      if (this.physics.sled.isTowed) this.physics.sled.isTowed = false;
      if (this.truck.driverSeated) this.interaction.exitTruckCab();
      this.saveGame(true);
      this.setMode('MENU');
    });

    document.getElementById('hud-sound').addEventListener('click', () => {
      this.audio.unlock();
      this.state.settings.muted = !this.state.settings.muted;
      this.audio.setMuted(this.state.settings.muted);
      if (!this.state.settings.muted) this.audio.playUiClick();
      this.refreshHud();
      this.saveGame(true);
    });

    document.getElementById('hud-quests').addEventListener('click', () => {
      this.audio.playUiClick();
      this.radialWheel.close();
      this.state.modalOpen = true;
      this.codex.open();
    });

    document.getElementById('hud-pinned-quest').addEventListener('click', () => {
      this.audio.playUiClick();
      this.radialWheel.close();
      const pinned = this.codex.getPinnedQuest();
      this.state.modalOpen = true;
      this.codex.open(pinned?.quest?.id || null);
    });

    document.getElementById('hud-upgrades').addEventListener('click', () => {
      this.audio.playUiClick();
      this.radialWheel.close();
      this.state.modalOpen = true;
      this.upgradesDrawer.open();
    });

    // Bottom-Left Floating Virtual Thumbstick
    this.interaction.bindJoystickElement(
      document.getElementById('joystick-zone'),
      document.getElementById('joystick-base'),
      document.getElementById('joystick-knob')
    );

    // Bottom-Right Terracotta Circular Action Seal
    const sealBtn = document.getElementById('btn-action');
    const pressSeal = (e) => {
      e.preventDefault();
      e.stopPropagation();
      sealBtn.classList.add('pressed');
      this.interaction.setActionHeld(true);
    };
    const releaseSeal = (e) => {
      if (e) e.stopPropagation();
      sealBtn.classList.remove('pressed');
      this.interaction.setActionHeld(false);
    };
    sealBtn.addEventListener('touchstart', pressSeal, { passive: false });
    sealBtn.addEventListener('touchend', releaseSeal, { passive: true });
    sealBtn.addEventListener('touchcancel', releaseSeal, { passive: true });
    sealBtn.addEventListener('mousedown', pressSeal);
    window.addEventListener('mouseup', () => {
      if (sealBtn.classList.contains('pressed')) releaseSeal();
    });

    // Contextual pills: TRUCK ENTER, BED LOAD, FUEL TYPE, RETURN NOZZLE, PULL SLED, VACUUM, PLACE/REMOVE
    document.getElementById('btn-enter-truck').addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.interaction.enterTruckCab();
    });

    document.getElementById('btn-truck-bed-load').addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.interaction.interactTruckCargoBed();
    });

    document.getElementById('btn-fuel-type').addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.interaction.cycleFuelType();
    });

    document.getElementById('btn-return-nozzle').addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.interaction.returnFuelNozzle();
    });

    document.getElementById('btn-pull-sled').addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.interaction.togglePullSled();
    });

    document.getElementById('btn-vacuum-mode').addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.interaction.toggleVacuumMode();
    });

    document.getElementById('btn-place-mode').addEventListener('click', (e) => {
      e.stopPropagation();
      this.interaction.togglePlaceMode();
    });

    // Diegetic Cargo Truck Driving Cockpit Controls
    document.getElementById('drv-ignition').addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.handleTruckIgnition();
    });

    document.getElementById('drv-handbrake').addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.handleTruckHandbrake();
    });

    document.getElementById('drv-lights').addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.handleTruckLights();
    });

    document.getElementById('drv-door-l').addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      const open = this.truck.toggleLeftDoor();
      this.showToast(open ? 'Porte conducteur ouverte' : 'Porte conducteur fermée');
      this.refreshDrivingHud();
    });

    document.getElementById('drv-door-r').addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      const open = this.truck.toggleRightDoor();
      this.showToast(open ? 'Porte passager ouverte' : 'Porte passager fermée');
      this.refreshDrivingHud();
    });

    document.getElementById('drv-door-slide').addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      const open = this.truck.toggleSlidingDoor();
      this.showToast(open ? 'Porte latérale coulissante ouverte' : 'Porte latérale coulissante fermée');
      this.refreshDrivingHud();
    });

    document.getElementById('drv-door-rear').addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      const open = this.truck.toggleRearDoorsBoth();
      this.showToast(open ? 'Doubles portes arrière ouvertes (110°)' : 'Doubles portes arrière fermées');
      this.refreshDrivingHud();
    });

    document.getElementById('drv-exit').addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.interaction.exitTruckCab();
    });

    // Tactile Driving Pedals (Gas & Brake/Reverse)
    const bindPedal = (id, prop) => {
      const btn = document.getElementById(id);
      const down = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        btn.classList.add('pressed');
        this.interaction[prop] = true;
      };
      const up = (e) => {
        if (e) e.stopPropagation();
        btn.classList.remove('pressed');
        this.interaction[prop] = false;
      };
      btn.addEventListener('touchstart', down, { passive: false });
      btn.addEventListener('touchend', up, { passive: true });
      btn.addEventListener('touchcancel', up, { passive: true });
      btn.addEventListener('mousedown', down);
      window.addEventListener('mouseup', () => {
        if (btn.classList.contains('pressed')) up();
      });
    };
    bindPedal('drv-gas', 'pedalGas');
    bindPedal('drv-brake', 'pedalBrake');
  }

  setDrivingMode(driving) {
    document.body.classList.toggle('driving-truck', driving);
    document.getElementById('driving-hud').classList.toggle('hidden', !driving);
    if (driving) {
      this.radialWheel.close();
      this.refreshDrivingHud();
    } else {
      this.interaction.pedalGas = false;
      this.interaction.pedalBrake = false;
      document.getElementById('drv-gas').classList.remove('pressed');
      document.getElementById('drv-brake').classList.remove('pressed');
      this.refreshHud();
    }
  }

  refreshDrivingHud() {
    if (!this.truck.driverSeated) return;
    const kmh = Math.round(Math.abs(this.truck.speed) * 3.6);
    const fuelPct = Math.round((this.truck.fuel / this.truck.maxFuel) * 100);
    document.getElementById('drv-speed').textContent = `${kmh} km/h`;
    document.getElementById('drv-fuel').textContent = `⛽ ${fuelPct}%`;
    document.getElementById('drv-cargo').textContent = `🧱 ${this.truck.blocksCount}/${this.truck.maxCapacity}`;

    const ignBtn = document.getElementById('drv-ignition');
    ignBtn.textContent = `🔑 ${this.truck.getIgnitionLabel()}`;
    ignBtn.classList.toggle('running', this.truck.engineRunning);

    const hbBtn = document.getElementById('drv-handbrake');
    hbBtn.textContent = this.truck.handbrake ? '🅿️ FREIN' : '🅿️ OFF';
    hbBtn.classList.toggle('active', this.truck.handbrake);

    document.getElementById('drv-lights').classList.toggle('active', this.truck.headlightsOn);
    document.getElementById('drv-door-l').classList.toggle('active', this.truck.leftDoorOpen);
    document.getElementById('drv-door-r').classList.toggle('active', this.truck.rightDoorOpen);
    document.getElementById('drv-door-slide').classList.toggle('active', this.truck.slidingDoorOpen);
    document.getElementById('drv-door-rear').classList.toggle('active', this.truck.rearLeftDoorOpen || this.truck.rearRightDoorOpen);
  }

  handleTruckIgnition() {
    const res = this.truck.cycleIgnition();
    if (res === 'NO_FUEL') {
      this.showToast('Réservoir vide ! Allez à la Station-Essence.');
    } else if (res === 'START') {
      this.showToast('Moteur diesel démarré ! Desserrer le frein pour rouler.');
    } else if (res === 'OFF') {
      this.showToast('Contact coupé.');
    } else {
      this.showToast(`Contact: ${res}`);
    }
    this.refreshDrivingHud();
  }

  handleTruckHandbrake() {
    const engaged = this.truck.toggleHandbrake();
    this.showToast(engaged ? 'Frein à main serré' : 'Frein à main desserré');
    this.refreshDrivingHud();
  }

  handleTruckLights() {
    const on = this.truck.toggleHeadlights();
    this.showToast(on ? 'Phares allumés' : 'Phares éteints');
    this.refreshDrivingHud();
  }

  selectTool(toolId) {
    this.audio.playUiClick();

    if (toolId === 'vacuum' && this.state.upgrades.vacuum <= 0) {
      this.showToast('Unlock the Block Vacuum & Launcher in Tools!');
      this.state.modalOpen = true;
      this.upgradesDrawer.open();
      return;
    }

    if (toolId === 'carver' && this.state.upgrades.autoCarver <= 0) {
      this.showToast('Unlock the Automatic Stone-Carving Machine in Tools!');
      this.state.modalOpen = true;
      this.upgradesDrawer.open();
      return;
    }

    this.state.activeTool = toolId;
    this.interaction.actionHeld = false;
    this.refreshHud();
  }

  setMode(newMode) {
    this.state.mode = newMode;
    document.body.classList.toggle('state-menu', newMode === 'MENU');
    document.body.classList.toggle('state-playing', newMode === 'PLAYING');

    if (newMode === 'PLAYING') {
      this.interaction.actionHeld = false;
      this.refreshHud();
      this.updateActionControls(
        this.interaction.currentAction,
        this.interaction.placeMode,
        this.interaction.vacuumMode
      );
    } else {
      this.radialWheel.close();
      if (this.truck.driverSeated) {
        this.truck.driverSeated = false;
        this.setDrivingMode(false);
      }
      this.audio.updateDieselEngine(false, 0, 0);
      this.interaction.actionHeld = false;
      this.interaction.vmRoot.visible = false;
      this.autoCarver.hideGhost();
      for (const s of this.interaction.ghostSlots) s.group.visible = false;
      this.refreshHud();
    }
  }

  applyUpgradeStats() {
    const sledStats = this.state.getSledStats();
    this.physics.sled.maxCapacity = sledStats.capacity;
    this.physics.sled.speedBoost = sledStats.speedBoost;

    const acStats = this.state.getAutoCarverStats();
    if (acStats.level > 0) {
      this.autoCarver.applyTierStats(acStats);
    }

    this.audio.setMuted(this.state.settings.muted);
    this.audio.setVolume(this.state.settings.volume);
  }

  refreshHud() {
    const placed = this.pyramid.placedCount;
    const layer = Math.max(1, this.pyramid.highestLayer);
    const sled = this.physics.sled;
    const inv = this.state.inventory;
    const carryCap = this.state.getCarryCapacity();
    const carriedTotal = inv.rough + inv.carved;

    // 2-Row Top Bar with Backpack Slot Counter
    document.getElementById('hud-blocks').textContent = `${placed.toLocaleString()} / ${TOTAL_BLOCKS.toLocaleString()}`;
    document.getElementById('hud-layer').textContent = `${layer} / 144`;
    document.getElementById('hud-deben').textContent = `🪙 ${this.state.deben.toLocaleString()}`;
    document.getElementById('hud-sound').textContent = this.state.settings.muted ? '🔇' : '🔊';
    document.getElementById('hud-carry').textContent = this.state.sandbox
      ? `∞ · 🎒${carryCap} 🚛${this.truck.blocksCount}`
      : `🎒${carriedTotal}/${carryCap} 🪨${inv.rough} 🧱${inv.carved} 🛷${sled.blocksCount}`;

    // Sync Radial Tool Wheel ("Roue des Outils") badges & active tool trigger icon
    this.radialWheel.sync();

    // Immortal Vizier badge on Menu
    document.getElementById('menu-vizier-ribbon')
      .classList.toggle('hidden', !this.state.stats.immortalVizierUnlocked);

    // Quest notification dots
    const hasClaim = this.codex.hasClaimableQuests();
    document.getElementById('hud-quest-dot').classList.toggle('hidden', !hasClaim);
    document.getElementById('menu-quest-dot').classList.toggle('hidden', !hasClaim);

    // Pinned Active Quest Scroll Card
    const pinned = this.codex.getPinnedQuest();
    if (pinned) {
      const scrollEl = document.getElementById('hud-pinned-quest');
      scrollEl.classList.toggle('claimable', pinned.status === 'claimable');
      document.getElementById('pinned-q-title').textContent =
        pinned.status === 'claimable' ? `★ CLAIM: ${pinned.quest.title}` : pinned.quest.title;
      const pct = Math.min(100, Math.round((pinned.progress.cur / Math.max(1, pinned.progress.max)) * 100));
      document.getElementById('pinned-q-bar').style.width = `${pct}%`;
      document.getElementById('pinned-q-prog').textContent =
        pinned.status === 'claimable'
          ? `+${pinned.quest.reward}🪙`
          : `${pinned.progress.cur.toLocaleString()}/${pinned.progress.max.toLocaleString()}`;
    }

    this.updateActionControls(
      this.interaction.currentAction,
      this.interaction.placeMode,
      this.interaction.vacuumMode
    );
  }

  updateActionControls(ctx, placeMode, vacuumMode = 'SUCTION') {
    document.getElementById('action-seal-icon').textContent = ACTION_ICONS[ctx.icon] || '⛏️';
    document.getElementById('action-seal-label').textContent = ctx.label;

    const enterTruckPill = document.getElementById('btn-enter-truck');
    enterTruckPill.classList.toggle('hidden', !ctx.showEnterTruck);

    const bedLoadPill = document.getElementById('btn-truck-bed-load');
    bedLoadPill.classList.toggle('hidden', !ctx.showTailgateBedLoad);
    if (ctx.bedLoadLabel) bedLoadPill.textContent = ctx.bedLoadLabel;

    const fuelPill = document.getElementById('btn-fuel-type');
    fuelPill.classList.toggle('hidden', !ctx.showFuelTypeToggle);
    const fInfo = FUEL_TYPES.find((f) => f.id === this.interaction.selectedFuelId) || FUEL_TYPES[0];
    fuelPill.textContent = `⛽ ${fInfo.label}`;
    fuelPill.classList.toggle('fuel-sans_plomb', fInfo.id === 'sans_plomb');
    fuelPill.classList.toggle('fuel-ecolo', fInfo.id === 'ecolo');

    const retNozzlePill = document.getElementById('btn-return-nozzle');
    retNozzlePill.classList.toggle('hidden', !ctx.showReturnNozzle);

    const sledPill = document.getElementById('btn-pull-sled');
    sledPill.classList.toggle('hidden', !ctx.canSledToggle);
    sledPill.textContent = this.physics.sled.isTowed ? '🛷 RELEASE SLED' : '🛷 PULL SLED';

    const vacPill = document.getElementById('btn-vacuum-mode');
    vacPill.classList.toggle('hidden', !ctx.showVacuumToggle);
    vacPill.classList.toggle('vacuum-suction', vacuumMode === 'SUCTION');
    vacPill.classList.toggle('vacuum-spit', vacuumMode === 'SPIT');
    vacPill.textContent = vacuumMode === 'SUCTION' ? '🌀 Mode: SUCTION' : '🔥 Mode: SPIT';

    const modePill = document.getElementById('btn-place-mode');
    modePill.classList.toggle('hidden', !ctx.showModeToggle);
    modePill.classList.toggle('remove-active', placeMode === 'REMOVE');
    modePill.textContent = `Mode: ${placeMode} · ${this.state.selectedBrush}`;
  }

  openOptionsModal() {
    this.state.modalOpen = true;
    let confirmReset = false;

    const renderOptions = () => {
      this.optionsModalEl.innerHTML = `
        <div class="papyrus-modal options-modal">
          <div class="modal-header">
            <div class="modal-title-wrap">
              <div class="modal-title">OPTIONS &amp; SAUVEGARDE</div>
              <div class="modal-sub">Last Saved: ${this.lastSaveLabel}</div>
            </div>
            <button class="icon-chip close-btn" id="opt-close">✕</button>
          </div>
          <div class="options-scroll">
            <div class="option-card">
              <div class="opt-row">
                <span class="opt-label">Audio &amp; Sound Effects</span>
                <label class="papyrus-switch">
                  <input type="checkbox" id="opt-audio" ${!this.state.settings.muted ? 'checked' : ''} />
                  <span class="switch-slider"></span>
                </label>
              </div>
              <div class="opt-row">
                <span class="opt-label">Master Volume</span>
                <input class="opt-slider" type="range" id="opt-vol" min="0" max="1" step="0.05" value="${this.state.settings.volume}" />
              </div>
              <div class="opt-row">
                <span class="opt-label">Touch Look Sensitivity</span>
                <input class="opt-slider" type="range" id="opt-sens" min="0.5" max="2.0" step="0.1" value="${this.state.settings.sensitivity}" />
              </div>
            </div>

            <div class="option-card">
              <div class="upg-name">Progress Summary</div>
              <div class="upg-stats">
                Blocks Laid: <b>${this.pyramid.placedCount.toLocaleString()} / 1,005,840</b><br/>
                Highest Layer: <b>${Math.max(1, this.pyramid.highestLayer)} / 144</b> · Deben: <b>🪙 ${this.state.deben.toLocaleString()}</b><br/>
                Backpack Capacity: <b>${this.state.getCarryCapacity()} slots</b> · Full Sleds: <b>${this.state.stats.sledDeliveriesNoSandbox} / 500</b>
              </div>
              <button class="upg-buy-btn" id="opt-save-now">💾 SAVE NOW (LOCAL STORAGE)</button>
              <button class="opt-danger-btn" id="opt-reset-btn">
                ${confirmReset ? '⚠️ TAP AGAIN TO WIPE ALL PROGRESS' : '🗑️ RESET MONOLITH SAVE'}
              </button>
            </div>
          </div>
        </div>
      `;

      this.optionsModalEl.querySelector('#opt-close').addEventListener('click', () => {
        this.audio.playUiClick();
        this.optionsModalEl.classList.add('hidden');
        this.state.modalOpen = false;
      });

      this.optionsModalEl.querySelector('#opt-audio').addEventListener('change', (e) => {
        this.state.settings.muted = !e.target.checked;
        this.audio.setMuted(this.state.settings.muted);
        this.refreshHud();
        this.saveGame(true);
      });

      this.optionsModalEl.querySelector('#opt-vol').addEventListener('input', (e) => {
        this.state.settings.volume = parseFloat(e.target.value);
        this.audio.setVolume(this.state.settings.volume);
      });

      this.optionsModalEl.querySelector('#opt-sens').addEventListener('input', (e) => {
        this.state.settings.sensitivity = parseFloat(e.target.value);
      });

      this.optionsModalEl.querySelector('#opt-save-now').addEventListener('click', () => {
        this.saveGame(false);
        this.audio.playQuestChime();
        renderOptions();
      });

      this.optionsModalEl.querySelector('#opt-reset-btn').addEventListener('click', () => {
        if (!confirmReset) {
          confirmReset = true;
          this.audio.playUiClick();
          renderOptions();
          return;
        }
        this.resetSave();
        this.optionsModalEl.classList.add('hidden');
        this.state.modalOpen = false;
      });
    };

    renderOptions();
    this.optionsModalEl.classList.remove('hidden');
  }

  showToast(message) {
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, 2600);
  }

  saveGame(silent = false) {
    try {
      const p = this.physics.player;
      const s = this.physics.sled;
      const payload = {
        v: 3,
        deben: this.state.deben,
        sandbox: this.state.sandbox,
        selectedBrush: this.state.selectedBrush,
        activeTool: this.state.activeTool,
        inventory: this.state.inventory,
        upgrades: this.state.upgrades,
        claimedQuests: this.state.claimedQuests,
        stats: this.state.stats,
        settings: this.state.settings,
        player: { x: p.position.x, y: p.position.y, z: p.position.z, yaw: p.yaw, pitch: p.pitch },
        sled: { x: s.position.x, y: s.position.y, z: s.position.z, yaw: s.yaw, blocksCount: s.blocksCount },
        truck: this.truck.serialize(),
        autoCarver: this.autoCarver.serialize(),
        blocksRle: this.pyramid.serializePlacedBlocks()
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
      this.lastSaveLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      if (!silent) this.showToast('Progress Saved to Papyrus Scroll!');
    } catch (err) {
      console.warn('Save failed:', err);
    }
  }

  loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || (data.v !== 1 && data.v !== 2 && data.v !== 3)) return;

      this.state.deben = data.deben ?? 0;
      this.state.sandbox = !!data.sandbox;
      this.state.selectedBrush = data.selectedBrush || '1x1';
      this.state.activeTool = data.activeTool || 'hands';
      if (data.inventory) Object.assign(this.state.inventory, data.inventory);
      if (data.upgrades) {
        Object.assign(this.state.upgrades, data.upgrades);
        // Clamp pickaxe safely to 3-tier Rock-Breaker/Drill line if migrating from v1
        this.state.upgrades.pickaxe = Math.min(PICKAXE_TIERS.length, Math.max(1, this.state.upgrades.pickaxe || 1));
        this.state.upgrades.backpack = Math.min(BACKPACK_TIERS.length, Math.max(1, this.state.upgrades.backpack || 1));
        this.state.upgrades.vacuum = Math.min(VACUUM_TIERS.length - 1, Math.max(0, this.state.upgrades.vacuum || 0));
        this.state.upgrades.autoCarver = Math.min(AUTOCARVER_TIERS.length - 1, Math.max(0, this.state.upgrades.autoCarver || 0));
      }
      if (Array.isArray(data.claimedQuests)) this.state.claimedQuests = data.claimedQuests;
      if (data.stats) Object.assign(this.state.stats, data.stats);
      if (data.settings) Object.assign(this.state.settings, data.settings);

      if (data.player) {
        this.physics.player.position.set(data.player.x, data.player.y, data.player.z);
        this.physics.player.visualY = data.player.y;
        this.physics.player.yaw = data.player.yaw ?? 0.16;
        this.physics.player.pitch = data.player.pitch ?? -0.06;
      }
      if (data.sled) {
        this.physics.sled.position.set(data.sled.x, data.sled.y, data.sled.z);
        this.physics.sled.yaw = data.sled.yaw ?? Math.PI;
        this.physics.sled.blocksCount = data.sled.blocksCount ?? 0;
        this.physics.syncSledCargoVisuals();
      }
      if (data.truck) {
        this.truck.deserialize(data.truck);
      }
      if (data.autoCarver) {
        this.autoCarver.deserialize(data.autoCarver);
      }
      if (Array.isArray(data.blocksRle)) {
        this.pyramid.deserializePlacedBlocks(data.blocksRle);
      }
      this.lastSaveLabel = 'Loaded from device';
    } catch (err) {
      console.warn('Load failed, starting fresh:', err);
    }
  }

  resetSave() {
    localStorage.removeItem(SAVE_KEY);
    this.pyramid.clearAll();
    this.autoCarver.deserialize(null);
    if (this.truck.driverSeated) {
      this.truck.driverSeated = false;
      this.setDrivingMode(false);
    }
    this.truck.engineRunning = false;
    this.truck.ignitionIndex = 0;
    this.truck.speed = 0;
    this.truck.deserialize({});
    Object.assign(this.state, new GameState());
    this.physics.player.position.set(-4, 0, 129.5);
    this.physics.player.visualY = 0;
    this.physics.player.yaw = 0.16;
    this.physics.player.pitch = -0.06;
    this.physics.sled.position.copy(this.sceneManager.stations.sledStart);
    this.physics.sled.yaw = Math.PI;
    this.physics.sled.blocksCount = 0;
    this.physics.sled.isTowed = false;
    this.physics.syncSledCargoVisuals();
    this.applyUpgradeStats();
    this.refreshHud();
    this.showToast('Monolith reset to fresh desert sand.');
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    this._fpsFrames++;
    this._fpsAccum += dt;
    if (this._fpsAccum >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsAccum);
      this._fpsFrames = 0;
      this._fpsAccum = 0;
    }

    if (this.state.mode === 'PLAYING' && !this.state.modalOpen) {
      this.interaction.update(dt);
    }

    this.sceneManager.update(dt, this.state.mode, this.pyramid, this.physics.player.position);
    this.sceneManager.render();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new PharaohMonolithApp();
});
