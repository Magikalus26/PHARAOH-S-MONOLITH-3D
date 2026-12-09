/**
 * RadialToolWheel ("Roue des Outils") — Sleek tactile 5-wedge Egyptian papyrus & gold
 * radial tool selector replacing the rectangular bottom tool bar.
 * Supports both hold-drag-release radial gesture AND tap-to-open / tap-wedge selection.
 */

const WEDGES = [
  { id: 'hands',      label: 'Mains',        icon: '🤲', angleDeg: -90 },
  { id: 'drill',      label: 'Pioche',       icon: '⛏️', angleDeg: -18 },
  { id: 'vacuum',     label: 'Aspirateur',   icon: '🌀', angleDeg: 54 },
  { id: 'carver',     label: 'Machine',      icon: '⚙️', angleDeg: 126 },
  { id: 'truck_keys', label: 'Clés Master',  icon: '🔑', angleDeg: 198 }
];

function polarToXY(cx, cy, r, deg) {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + Math.cos(rad) * r, y: cy + Math.sin(rad) * r };
}

function buildWedgePath(cx, cy, rInner, rOuter, startDeg, endDeg) {
  const p1 = polarToXY(cx, cy, rOuter, startDeg);
  const p2 = polarToXY(cx, cy, rOuter, endDeg);
  const p3 = polarToXY(cx, cy, rInner, endDeg);
  const p4 = polarToXY(cx, cy, rInner, startDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${large} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z'
  ].join(' ');
}

export class RadialToolWheel {
  constructor({ triggerEl, overlayEl, gameState, autoCarver, audio, onSelect }) {
    this.triggerEl = triggerEl;
    this.overlayEl = overlayEl;
    this.state = gameState;
    this.autoCarver = autoCarver;
    this.audio = audio;
    this.onSelect = onSelect;

    this.isOpen = false;
    this.isDragging = false;
    this.dragTouchId = null;
    this.openedAt = 0;
    this.hoveredId = null;
    this.wheelCenter = { x: 0, y: 0 };

    this._renderWheelDOM();
    this._bindEvents();
    this.sync();
  }

  _renderWheelDOM() {
    const cx = 130, cy = 130, rIn = 42, rOut = 120;
    const step = 360 / WEDGES.length; // 72 deg

    const svgPaths = WEDGES.map((w, idx) => {
      const a0 = w.angleDeg - step * 0.5 + 2.2;
      const a1 = w.angleDeg + step * 0.5 - 2.2;
      const d = buildWedgePath(cx, cy, rIn, rOut, a0, a1);
      return `<path class="rw-wedge" data-tool="${w.id}" data-idx="${idx}" d="${d}" />`;
    }).join('');

    const labelsHtml = WEDGES.map((w) => {
      const pos = polarToXY(cx, cy, 82, w.angleDeg);
      return `
        <div class="rw-wedge-content" data-tool="${w.id}" style="left:${pos.x}px; top:${pos.y}px;">
          <span class="rw-icon" id="rw-icon-${w.id}">${w.icon}</span>
          <span class="rw-name" id="rw-name-${w.id}">${w.label}</span>
          <span class="rw-badge" id="rw-badge-${w.id}"></span>
        </div>
      `;
    }).join('');

    this.overlayEl.innerHTML = `
      <div class="rw-backdrop" id="rw-backdrop"></div>
      <div class="rw-wheel" id="rw-wheel" role="menu" aria-label="Roue des Outils">
        <svg class="rw-svg" viewBox="0 0 260 260" width="260" height="260">
          <circle cx="130" cy="130" r="125" class="rw-outer-ring" />
          ${svgPaths}
          <circle cx="130" cy="130" r="40" class="rw-center-disc" />
        </svg>
        <div class="rw-labels">${labelsHtml}</div>
        <div class="rw-hub" id="rw-hub">
          <span class="rw-hub-title" id="rw-hub-title">OUTILS</span>
          <span class="rw-hub-sub" id="rw-hub-sub">Glisser</span>
        </div>
      </div>
    `;

    this.wheelEl = this.overlayEl.querySelector('#rw-wheel');
    this.backdropEl = this.overlayEl.querySelector('#rw-backdrop');
    this.hubTitleEl = this.overlayEl.querySelector('#rw-hub-title');
    this.hubSubEl = this.overlayEl.querySelector('#rw-hub-sub');
    this.wedgeEls = Array.from(this.overlayEl.querySelectorAll('.rw-wedge'));
    this.contentEls = Array.from(this.overlayEl.querySelectorAll('.rw-wedge-content'));
  }

  _bindEvents() {
    // 1. Trigger button: supports hold-and-drag radial selection OR single tap toggle!
    const beginDrag = (clientX, clientY, touchId = null) => {
      this.audio.unlock();
      if (this.isOpen && !this.isDragging) {
        this.close();
        return;
      }
      this.open();
      this.isDragging = true;
      this.dragTouchId = touchId;
      this.openedAt = performance.now();
      this._measureWheelCenter();
      this._updateHoverFromPoint(clientX, clientY);
    };

    const moveDrag = (clientX, clientY) => {
      if (!this.isOpen || !this.isDragging) return;
      this._updateHoverFromPoint(clientX, clientY);
    };

    const endDrag = () => {
      if (!this.isDragging) return;
      this.isDragging = false;
      this.dragTouchId = null;
      const elapsed = performance.now() - this.openedAt;
      if (this.hoveredId) {
        const chosen = this.hoveredId;
        this.close();
        this.onSelect?.(chosen);
      } else if (elapsed > 260) {
        // Released on center hub after holding -> cancel cleanly
        this.close();
      }
      // Short tap (<260ms) leaves wheel open so user can tap any wedge directly!
    };

    this.triggerEl.addEventListener('touchstart', (e) => {
      if (this.state.mode !== 'PLAYING' || this.state.modalOpen) return;
      e.preventDefault();
      e.stopPropagation();
      const t = e.changedTouches[0];
      if (t) beginDrag(t.clientX, t.clientY, t.identifier);
    }, { passive: false });

    window.addEventListener('touchmove', (e) => {
      if (!this.isDragging || this.dragTouchId === null) return;
      for (const t of e.changedTouches) {
        if (t.identifier === this.dragTouchId) {
          moveDrag(t.clientX, t.clientY);
          break;
        }
      }
    }, { passive: true });

    const onTouchEnd = (e) => {
      if (this.dragTouchId === null) return;
      for (const t of e.changedTouches) {
        if (t.identifier === this.dragTouchId) {
          endDrag();
          break;
        }
      }
    };
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });

    // Mouse / Desktop pointer support
    this.triggerEl.addEventListener('mousedown', (e) => {
      if (this.state.mode !== 'PLAYING' || this.state.modalOpen) return;
      e.preventDefault();
      e.stopPropagation();
      beginDrag(e.clientX, e.clientY, 'mouse');
    });
    window.addEventListener('mousemove', (e) => {
      if (this.isDragging && this.dragTouchId === 'mouse') moveDrag(e.clientX, e.clientY);
    });
    window.addEventListener('mouseup', () => {
      if (this.isDragging && this.dragTouchId === 'mouse') endDrag();
    });

    // Direct tap/click on any wedge when wheel is opened in tap mode
    this.wheelEl.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = e.target.closest('[data-tool]');
      if (target) {
        const id = target.dataset.tool;
        this.close();
        this.onSelect?.(id);
      } else {
        this.close();
      }
    });

    this.backdropEl.addEventListener('click', () => this.close());
  }

  _measureWheelCenter() {
    const rect = this.wheelEl.getBoundingClientRect();
    this.wheelCenter.x = rect.left + rect.width * 0.5;
    this.wheelCenter.y = rect.top + rect.height * 0.5;
  }

  _updateHoverFromPoint(px, py) {
    const dx = px - this.wheelCenter.x;
    const dy = py - this.wheelCenter.y;
    const dist = Math.hypot(dx, dy);

    let nextId = null;
    if (dist >= 32) {
      let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
      // Find closest wedge center angle
      let bestDiff = 999;
      for (const w of WEDGES) {
        let diff = ((deg - w.angleDeg + 540) % 360) - 180;
        if (Math.abs(diff) < bestDiff) {
          bestDiff = Math.abs(diff);
          nextId = w.id;
        }
      }
    }

    if (nextId !== this.hoveredId) {
      this.hoveredId = nextId;
      if (nextId) {
        const idx = WEDGES.findIndex((w) => w.id === nextId);
        this.audio.playWheelTick(idx);
      }
      this._applyHoverVisuals();
    }
  }

  _applyHoverVisuals() {
    this.wedgeEls.forEach((el) => {
      el.classList.toggle('hovered', el.dataset.tool === this.hoveredId);
    });
    this.contentEls.forEach((el) => {
      el.classList.toggle('hovered', el.dataset.tool === this.hoveredId);
    });
    const w = WEDGES.find((item) => item.id === this.hoveredId);
    if (w) {
      this.hubTitleEl.textContent = w.icon;
      this.hubSubEl.textContent = this._getDisplayName(w.id);
    } else {
      this.hubTitleEl.textContent = 'ROUE';
      this.hubSubEl.textContent = 'Outils';
    }
  }

  _getDisplayName(toolId) {
    if (toolId === 'drill') {
      const k = this.state.getPickaxeStats().toolKind;
      return k === 'jackhammer' ? 'Marteau' : (k === 'drill' ? 'Foreuse' : 'Pioche');
    }
    if (toolId === 'vacuum') return 'Aspirateur';
    if (toolId === 'carver') return 'Machine';
    if (toolId === 'truck_keys') return 'Master';
    return 'Mains';
  }

  open() {
    this.sync();
    this.isOpen = true;
    this.hoveredId = null;
    this.overlayEl.classList.remove('hidden');
    requestAnimationFrame(() => {
      this.wheelEl.classList.add('open');
      this._measureWheelCenter();
    });
    this.audio.playUiClick();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.isDragging = false;
    this.dragTouchId = null;
    this.hoveredId = null;
    this.wheelEl.classList.remove('open');
    this._applyHoverVisuals();
    setTimeout(() => {
      if (!this.isOpen) this.overlayEl.classList.add('hidden');
    }, 170);
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  /** Sync active selection highlight, dynamic tier/lock badges, and trigger button readout */
  sync() {
    const pStats = this.state.getPickaxeStats();
    const drillName = pStats.toolKind === 'jackhammer' ? 'Marteau' : (pStats.toolKind === 'drill' ? 'Foreuse' : 'Pioche');
    const drillIcon = pStats.toolKind === 'pickaxe' ? '⛏️' : '🔩';

    const vacLv = this.state.upgrades.vacuum;
    const acLv = this.state.upgrades.autoCarver;

    const badges = {
      hands: 'Sled',
      drill: `T${this.state.upgrades.pickaxe}`,
      vacuum: vacLv > 0 ? `T${vacLv}` : '🔒',
      carver: acLv > 0 ? (this.autoCarver?.placed ? `${this.autoCarver.inputQueue}/${this.autoCarver.outputStack}` : `T${acLv}`) : '🔒',
      truck_keys: 'L2H2'
    };

    const nameMap = {
      hands: 'Mains',
      drill: drillName,
      vacuum: 'Aspirateur',
      carver: 'Machine',
      truck_keys: 'Clés Master'
    };
    const iconMap = {
      hands: '🤲',
      drill: drillIcon,
      vacuum: '🌀',
      carver: '⚙️',
      truck_keys: '🔑'
    };

    for (const w of WEDGES) {
      const iconEl = this.overlayEl.querySelector(`#rw-icon-${w.id}`);
      const nameEl = this.overlayEl.querySelector(`#rw-name-${w.id}`);
      const badgeEl = this.overlayEl.querySelector(`#rw-badge-${w.id}`);
      if (iconEl) iconEl.textContent = iconMap[w.id];
      if (nameEl) nameEl.textContent = nameMap[w.id];
      if (badgeEl) badgeEl.textContent = badges[w.id];

      const locked = (w.id === 'vacuum' && vacLv <= 0) || (w.id === 'carver' && acLv <= 0);
      const active = this.state.activeTool === w.id;
      const wEl = this.overlayEl.querySelector(`.rw-wedge[data-tool="${w.id}"]`);
      const cEl = this.overlayEl.querySelector(`.rw-wedge-content[data-tool="${w.id}"]`);
      if (wEl) {
        wEl.classList.toggle('active', active);
        wEl.classList.toggle('locked', locked);
      }
      if (cEl) {
        cEl.classList.toggle('active', active);
        cEl.classList.toggle('locked', locked);
      }
    }

    // Update HUD circular wheel trigger icon & short label
    const activeTool = this.state.activeTool || 'hands';
    const trigIcon = this.triggerEl.querySelector('#wheel-trigger-icon');
    const trigLabel = this.triggerEl.querySelector('#wheel-trigger-label');
    if (trigIcon) trigIcon.textContent = iconMap[activeTool] || '🛠️';
    if (trigLabel) trigLabel.textContent = nameMap[activeTool] || 'OUTILS';
  }
}
