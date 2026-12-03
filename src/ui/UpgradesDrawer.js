/**
 * UpgradesDrawer — High-Speed Construction Tools, Expedition Backpack,
 * Block Vacuum/Launcher Cannon, Placeable Automatic Stone-Carving Machine,
 * Wet-Sand Sled, Master Architect Brushes & Sandbox Mode.
 */

export const PICKAXE_TIERS = [
  {
    level: 1,
    toolKind: 'pickaxe',
    name: 'Copper Pickaxe',
    speedLabel: '1× Speed',
    cost: 0,
    rocksPerStrike: 2,
    swingCooldown: 0.48,
    carveCooldown: 0.34,
    carveBatch: 1,
    transferBatch: 2
  },
  {
    level: 2,
    toolKind: 'drill',
    name: 'Heavy Bronze Quarry Drill / Auger',
    speedLabel: '2.5× Speed',
    cost: 120,
    rocksPerStrike: 5,
    swingCooldown: 0.22,
    carveCooldown: 0.22,
    carveBatch: 3,
    transferBatch: 4
  },
  {
    level: 3,
    toolKind: 'jackhammer',
    name: 'Pneumatic Ancient-Tech Jackhammer',
    speedLabel: '5× Speed',
    cost: 480,
    rocksPerStrike: 10,
    swingCooldown: 0.13,
    carveCooldown: 0.14,
    carveBatch: 6,
    transferBatch: 8
  }
];

export const BACKPACK_TIERS = [
  { level: 1, name: 'Linen Satchel', capacity: 8, cost: 0, pickupBatch: 1, placeCooldown: 0.20 },
  { level: 2, name: 'Reinforced Leather Pack', capacity: 24, cost: 110, pickupBatch: 2, placeCooldown: 0.15 },
  { level: 3, name: 'Royal Architect Harness', capacity: 64, cost: 420, pickupBatch: 4, placeCooldown: 0.11 },
  { level: 4, name: 'Monolith Titan Pack', capacity: 150, cost: 1350, pickupBatch: 8, placeCooldown: 0.08 }
];

export const VACUUM_TIERS = [
  { level: 0, name: 'Locked', cost: 0, range: 0, rate: 0, batch: 0 },
  { level: 1, name: 'Sandstone Vacuum & Launcher', cost: 220, range: 11.5, rate: 0.12, batch: 2 },
  { level: 2, name: 'Lapis-Turbine Hyper Vacuum', cost: 680, range: 14.5, rate: 0.075, batch: 4 }
];

export const AUTOCARVER_TIERS = [
  { level: 0, name: 'Locked', cost: 0, rate: 0, hopperCap: 0 },
  { level: 1, name: 'Copper Rotary Stone-Saw', cost: 300, rate: 1, hopperCap: 50 },
  { level: 2, name: 'Twin-Blade Bronze Carver', cost: 750, rate: 3, hopperCap: 100 },
  { level: 3, name: 'Royal Solar Auto-Mason', cost: 1900, rate: 8, hopperCap: 200 }
];

export const SLED_TIERS = [
  { level: 1, name: 'Acacia Runner Sled', cost: 0, capacity: 8, speedBoost: 1.25 },
  { level: 2, name: 'Lebanon Cedar Sled', cost: 120, capacity: 16, speedBoost: 1.45 },
  { level: 3, name: 'Double-Jar Wet Sled', cost: 360, capacity: 30, speedBoost: 1.65 },
  { level: 4, name: 'Heavy Quarry Barge-Sled', cost: 950, capacity: 50, speedBoost: 1.85 },
  { level: 5, name: 'Pharaoh’s Golden Sled', cost: 2400, capacity: 80, speedBoost: 2.10 }
];

export const BRUSH_TIERS = [
  { level: 1, mode: '1x1', name: '1×1 Single Stone', cost: 0, desc: 'Classic single-block hand placement.' },
  { level: 2, mode: '1x3', name: '1×3 Mason’s Course', cost: 150, desc: 'Lay 3 aligned limestone blocks at once.' },
  { level: 3, mode: '3x3', name: '3×3 Terrace Square', cost: 520, desc: 'Lay up to 9 blocks in a 3×3 square.' },
  { level: 4, mode: '5x5', name: '5×5 Master Architect', cost: 1600, desc: 'Lay up to 25 blocks in one grand sweep.' }
];

export class UpgradesDrawer {
  constructor(modalEl, gameState, audio, onChangeCallback) {
    this.modalEl = modalEl;
    this.state = gameState;
    this.audio = audio;
    this.onChange = onChangeCallback;
  }

  open() {
    this.modalEl.classList.remove('hidden');
    this.render();
  }

  close() {
    this.modalEl.classList.add('hidden');
  }

  render() {
    const pLv = this.state.upgrades.pickaxe;
    const bpLv = this.state.upgrades.backpack;
    const vLv = this.state.upgrades.vacuum;
    const acLv = this.state.upgrades.autoCarver;
    const sLv = this.state.upgrades.sled;
    const bLv = this.state.upgrades.brush;

    const pCur = PICKAXE_TIERS[Math.min(PICKAXE_TIERS.length - 1, pLv - 1)];
    const pNext = PICKAXE_TIERS[pLv] || null;

    const bpCur = BACKPACK_TIERS[Math.min(BACKPACK_TIERS.length - 1, bpLv - 1)];
    const bpNext = BACKPACK_TIERS[bpLv] || null;

    const vCur = VACUUM_TIERS[Math.min(VACUUM_TIERS.length - 1, vLv)];
    const vNext = VACUUM_TIERS[vLv + 1] || null;

    const acCur = AUTOCARVER_TIERS[Math.min(AUTOCARVER_TIERS.length - 1, acLv)];
    const acNext = AUTOCARVER_TIERS[acLv + 1] || null;

    const sCur = SLED_TIERS[Math.min(SLED_TIERS.length - 1, sLv - 1)];
    const sNext = SLED_TIERS[sLv] || null;

    const bCur = BRUSH_TIERS[Math.min(BRUSH_TIERS.length - 1, bLv - 1)];
    const bNext = BRUSH_TIERS[bLv] || null;

    const canAfford = (cost) => this.state.sandbox || this.state.deben >= cost;

    this.modalEl.innerHTML = `
      <div class="papyrus-modal upgrades-modal">
        <div class="modal-header">
          <div class="modal-title-wrap">
            <div class="modal-title">AMÉLIORATIONS &amp; OUTILS</div>
            <div class="modal-sub">Gold Deben: <strong>🪙 ${this.state.deben.toLocaleString()}</strong>${this.state.sandbox ? ' · <b>SANDBOX FREE</b>' : ''}</div>
          </div>
          <button class="icon-chip close-btn" id="upg-close">✕</button>
        </div>

        <div class="upgrades-scroll">
          <!-- 1. ROCK-BREAKER & DRILL TOOLS -->
          <div class="upgrade-card">
            <div class="upg-top">
              <div class="upg-icon">⛏️</div>
              <div class="upg-info">
                <div class="upg-name">${pCur.name} <span class="tier-tag">Tier ${pLv}/3</span></div>
                <div class="upg-stats">Quarry Rate: <b>${pCur.speedLabel}</b> · Drop: <b>${pCur.rocksPerStrike} rocks/burst</b></div>
              </div>
            </div>
            ${
              pNext
                ? `<button class="upg-buy-btn" id="buy-pick" ${canAfford(pNext.cost) ? '' : 'disabled'}>
                    Upgrade → ${pNext.name} (${pNext.speedLabel}) · ${this.state.sandbox ? 'FREE' : '🪙 ' + pNext.cost}
                  </button>`
                : `<div class="upg-max">★ PNEUMATIC JACKHAMMER MASTERED</div>`
            }
          </div>

          <!-- 2. MULTI-TIER EXPEDITION BACKPACK -->
          <div class="upgrade-card">
            <div class="upg-top">
              <div class="upg-icon">🎒</div>
              <div class="upg-info">
                <div class="upg-name">${bpCur.name} <span class="tier-tag">Tier ${bpLv}/4</span></div>
                <div class="upg-stats">Carry Slots: <b>${bpCur.capacity} blocks</b> · Rapid pickup &amp; continuous placement</div>
              </div>
            </div>
            ${
              bpNext
                ? `<button class="upg-buy-btn" id="buy-backpack" ${canAfford(bpNext.cost) ? '' : 'disabled'}>
                    Upgrade → ${bpNext.name} (${bpNext.capacity} slots) · ${this.state.sandbox ? 'FREE' : '🪙 ' + bpNext.cost}
                  </button>`
                : `<div class="upg-max">★ MONOLITH TITAN PACK (150 SLOTS)</div>`
            }
          </div>

          <!-- 3. BLOCK VACUUM & LAUNCHER CANNON -->
          <div class="upgrade-card highlight-card">
            <div class="upg-top">
              <div class="upg-icon">🌀</div>
              <div class="upg-info">
                <div class="upg-name">${vLv === 0 ? 'Block Vacuum & Launcher Cannon' : vCur.name} <span class="tier-tag">${vLv === 0 ? 'LOCKED' : `Tier ${vLv}/2`}</span></div>
                <div class="upg-stats">${
                  vLv === 0
                    ? 'Aspirateur / Expulseur: Vortex-pull nearby blocks into backpack or rapid-fire blocks into carver, sled, & pyramid!'
                    : `Range: <b>${vCur.range}m</b> · Flow: <b>×${vCur.batch}/pulse</b> · Suction &amp; Spit Launcher ready in Hotbar!`
                }</div>
              </div>
            </div>
            ${
              vNext
                ? `<button class="upg-buy-btn" id="buy-vacuum" ${canAfford(vNext.cost) ? '' : 'disabled'}>
                    ${vLv === 0 ? 'Unlock' : 'Upgrade →'} ${vNext.name} · ${this.state.sandbox ? 'FREE' : '🪙 ' + vNext.cost}
                  </button>`
                : `<div class="upg-max">★ LAPIS-TURBINE HYPER VACUUM MAXED</div>`
            }
          </div>

          <!-- 4. PLACEABLE AUTOMATIC STONE-CARVING MACHINE -->
          <div class="upgrade-card highlight-card">
            <div class="upg-top">
              <div class="upg-icon">⚙️</div>
              <div class="upg-info">
                <div class="upg-name">${acLv === 0 ? 'Automatic Stone-Carving Machine' : acCur.name} <span class="tier-tag">${acLv === 0 ? 'LOCKED' : `Tier ${acLv}/3`}</span></div>
                <div class="upg-stats">${
                  acLv === 0
                    ? 'Placeable mechanical copper saw table: drop/spit rough stone into hopper & auto-saw smooth blocks onto output tray!'
                    : `Saw Speed: <b>${acCur.rate} blocks/sec</b> · Hopper: <b>${acCur.hopperCap}</b> · Select ⚙️ in Hotbar to place!`
                }</div>
              </div>
            </div>
            ${
              acNext
                ? `<button class="upg-buy-btn" id="buy-carver" ${canAfford(acNext.cost) ? '' : 'disabled'}>
                    ${acLv === 0 ? 'Craft & Unlock' : 'Upgrade →'} ${acNext.name} (${acNext.rate}/s, ${acNext.hopperCap} cap) · ${this.state.sandbox ? 'FREE' : '🪙 ' + acNext.cost}
                  </button>`
                : `<div class="upg-max">★ ROYAL SOLAR AUTO-MASON (8 BLOCKS/SEC)</div>`
            }
          </div>

          <!-- 5. WET-SAND SLED & WATER JAR -->
          <div class="upgrade-card">
            <div class="upg-top">
              <div class="upg-icon">🛷</div>
              <div class="upg-info">
                <div class="upg-name">${sCur.name} <span class="tier-tag">Tier ${sLv}/5</span></div>
                <div class="upg-stats">Cargo Deck: <b>${sCur.capacity} blocks</b> · Wet-Sand Glide: <b>+${Math.round((sCur.speedBoost - 1) * 100)}%</b></div>
              </div>
            </div>
            ${
              sNext
                ? `<button class="upg-buy-btn" id="buy-sled" ${canAfford(sNext.cost) ? '' : 'disabled'}>
                    Upgrade → ${sNext.name} (${sNext.capacity} cap) · ${this.state.sandbox ? 'FREE' : '🪙 ' + sNext.cost}
                  </button>`
                : `<div class="upg-max">★ PHARAOH’S GOLDEN SLED MASTERED</div>`
            }
          </div>

          <!-- 6. MASTER ARCHITECT MANUAL BRUSH -->
          <div class="upgrade-card">
            <div class="upg-top">
              <div class="upg-icon">📐</div>
              <div class="upg-info">
                <div class="upg-name">Master Architect Brush <span class="tier-tag">Tier ${bLv}/4</span></div>
                <div class="upg-stats">${bCur.desc}</div>
              </div>
            </div>
            <div class="brush-selector">
              ${BRUSH_TIERS.map((bt) => {
                const unlocked = bt.level <= bLv || this.state.sandbox;
                const active = this.state.selectedBrush === bt.mode;
                return `
                  <button class="brush-pill ${active ? 'active' : ''}" data-brush="${bt.mode}" ${unlocked ? '' : 'disabled'}>
                    ${bt.mode}${unlocked ? '' : ' 🔒'}
                  </button>
                `;
              }).join('')}
            </div>
            ${
              bNext
                ? `<button class="upg-buy-btn" id="buy-brush" ${canAfford(bNext.cost) ? '' : 'disabled'}>
                    Unlock ${bNext.name} · ${this.state.sandbox ? 'FREE' : '🪙 ' + bNext.cost}
                  </button>`
                : `<div class="upg-max">★ 5×5 GRAND ARCHITECT UNLOCKED</div>`
            }
          </div>

          <!-- 7. FREE BUILD / SANDBOX TOGGLE -->
          <div class="upgrade-card sandbox-card">
            <div class="upg-top">
              <div class="upg-icon">🏛️</div>
              <div class="upg-info">
                <div class="upg-name">FREE BUILD / SANDBOX MODE</div>
                <div class="upg-stats">Unlimited carved blocks &amp; free tool unlocks for creative building. <em>(Pauses credit for "The Eternal Sled" no-Sandbox trial while active.)</em></div>
              </div>
              <label class="papyrus-switch">
                <input type="checkbox" id="sandbox-toggle" ${this.state.sandbox ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>
          </div>
        </div>
      </div>
    `;

    this.modalEl.querySelector('#upg-close').addEventListener('click', () => {
      this.audio.playUiClick();
      this.close();
      this.onChange?.('CLOSE');
    });

    const wireBuy = (selector, nextTier, onApply, eventName = 'UPGRADE') => {
      const btn = this.modalEl.querySelector(selector);
      if (!btn || !nextTier) return;
      btn.addEventListener('click', () => {
        if (!canAfford(nextTier.cost)) return;
        if (!this.state.sandbox) this.state.deben -= nextTier.cost;
        onApply();
        this.audio.playQuestChime();
        this.onChange?.(eventName);
        this.render();
      });
    };

    wireBuy('#buy-pick', pNext, () => {
      this.state.upgrades.pickaxe++;
      this.state.activeTool = 'drill';
    });
    wireBuy('#buy-backpack', bpNext, () => {
      this.state.upgrades.backpack++;
    });
    wireBuy('#buy-vacuum', vNext, () => {
      this.state.upgrades.vacuum++;
      this.state.activeTool = 'vacuum';
    }, 'UNLOCK_VACUUM');
    wireBuy('#buy-carver', acNext, () => {
      this.state.upgrades.autoCarver++;
      if (this.state.upgrades.autoCarver === 1) {
        this.state.activeTool = 'carver';
      }
    }, 'UNLOCK_CARVER');
    wireBuy('#buy-sled', sNext, () => {
      this.state.upgrades.sled++;
    });
    wireBuy('#buy-brush', bNext, () => {
      this.state.upgrades.brush++;
      this.state.selectedBrush = bNext.mode;
    });

    this.modalEl.querySelectorAll('.brush-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        this.audio.playUiClick();
        this.state.selectedBrush = pill.dataset.brush;
        this.onChange?.('BRUSH');
        this.render();
      });
    });

    const sb = this.modalEl.querySelector('#sandbox-toggle');
    sb.addEventListener('change', () => {
      this.audio.playUiClick();
      this.state.sandbox = sb.checked;
      this.onChange?.('SANDBOX');
      this.render();
    });
  }
}
