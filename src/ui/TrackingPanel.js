/**
 * TrackingPanel.js
 * Dedicated Split-Screen Live Capture Hand Camera Interface with 3x3 (9-Square) Motion Control Grid.
 *
 * Screen is divided into 9 distinct squares:
 * - [0, 0] UP-LEFT     | [0, 1] UP (JUMP)            | [0, 2] UP-RIGHT
 * - [1, 0] LEFT (MOVE) | [1, 1] CENTER (NEUTRAL)     | [1, 2] RIGHT (MOVE)
 * - [2, 0] DOWN-LEFT   | [2, 1] DOWN (SLIDE)         | [2, 2] DOWN-RIGHT
 *
 * Highlights the active square in real-time, displays live viewfinder HUD,
 * renders 21 skeletal joints, neon bones, targeting reticle, and 3x3 telemetry grid.
 */

export class TrackingPanel {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks; // onSwapSides, onRecalibrate, onSensitivityChange, onCameraChange, onStartCamera

    // State
    this.currentLane = 0; // -1: Left, 0: Center, 1: Right
    this.currentAction = 'RUNNING';
    this.controllerState = 'IDLE';
    this.isCameraActive = false;

    // 9-Square tracking state
    this.activeSquare = {
      row: 1,
      col: 1,
      id: 'CENTER',
      name: 'CENTER SQUARE (NEUTRAL)',
      icon: '🎯'
    };

    // Skeletal landmark connections (pairs of joint indices)
    this.CONNECTIONS = [
      // Thumb
      [0, 1], [1, 2], [2, 3], [3, 4],
      // Index finger
      [0, 5], [5, 6], [6, 7], [7, 8],
      // Middle finger
      [0, 9], [9, 10], [10, 11], [11, 12],
      // Ring finger
      [0, 13], [13, 14], [14, 15], [15, 16],
      // Pinky finger
      [0, 17], [17, 18], [18, 19], [19, 20],
      // Palm knuckles
      [5, 9], [9, 13], [13, 17]
    ];

    this.createElements();
    this.bindEvents();
    this.setupResizeObserver();

    // Bound camera feed controls
    this.startCameraFeed = () => this.setCameraActive(true);
    this.stopCameraFeed = () => this.setCameraActive(false);
  }

  createElements() {
    this.wrapper = document.createElement('div');
    this.wrapper.className = 'camera-interface-container';

    this.wrapper.innerHTML = `
      <!-- 1. Header Toolbar -->
      <div class="cam-interface-header">
        <div class="cam-status-pill" id="tp-status-badge">
          <span class="cam-rec-dot" id="tp-rec-dot"></span>
          <span class="cam-status-title" id="tp-status-text">HAND TRACKING CAMERA</span>
          <span class="cam-fps-badge" id="tp-fps-badge">30 FPS</span>
        </div>

        <div class="cam-header-tools">
          <button id="btn-tp-swap" class="cam-tool-btn" title="Swap Game & Camera Sides">
            <span>⇄ Swap Sides</span>
          </button>
          <button id="btn-tp-recalib" class="cam-tool-btn" title="Recalibrate Hand Position">
            <span>🎯 Recalibrate</span>
          </button>
        </div>
      </div>

      <!-- 2. Live Capture Viewport (Dominates the screen) -->
      <div class="cam-live-viewport" id="tp-feed-mount">
        <!-- Live Mirrored Video Stream -->
        <video id="tp-video" class="cam-video" autoplay playsinline muted></video>

        <!-- Overlay Canvas for 9 Squares, Hand Skeleton & Targeting Reticle -->
        <canvas id="tp-canvas" class="cam-canvas"></canvas>

        <!-- Cyber Viewfinder Corner Brackets -->
        <div class="cam-bracket bracket-tl"></div>
        <div class="cam-bracket bracket-tr"></div>
        <div class="cam-bracket bracket-bl"></div>
        <div class="cam-bracket bracket-br"></div>

        <!-- Prominent Live 9-Square Identification HUD Badge -->
        <div class="cam-square-hud-badge" id="tp-square-hud-badge">
          <span class="square-badge-icon" id="tp-square-icon">🎯</span>
          <div class="square-badge-details">
            <strong id="tp-square-name">CENTER SQUARE (NEUTRAL)</strong>
            <small id="tp-square-desc">RESTING POSITION &bull; RUNNER RUNS STEADY</small>
          </div>
        </div>

        <!-- Floating Action Flash Badge -->
        <div class="cam-action-flash hidden" id="tp-action-flash">
          <span class="flash-icon" id="tp-flash-icon">🏃</span>
          <span class="flash-text" id="tp-flash-text">RUNNING</span>
        </div>

        <!-- Camera Standby / Activation Overlay -->
        <div class="cam-standby-overlay" id="tp-standby-overlay">
          <div class="standby-card glass-panel">
            <div class="standby-icon">📷</div>
            <h3 class="standby-title">9-SQUARE LIVE CAMERA TRACKING</h3>
            <p class="standby-desc">The screen is divided into 9 squares. Place your hand in the Center Square to stay neutral. Move to Left/Right to steer, Up to jump, Down to slide!</p>
            <button id="btn-activate-camera" class="btn btn-primary btn-glow">
              <span>▶ START CAMERA FEED</span>
            </button>
            <div class="standby-hint">
              <span>🎯 Center: Steady</span> &bull; <span>⬅️ Left: Turn</span> &bull; <span>➡️ Right: Turn</span> &bull; <span>⬆️ Up: Jump</span> &bull; <span>⬇️ Down: Slide</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 3. Bottom Telemetry & 9-Square Control Drawer -->
      <div class="cam-telemetry-drawer">
        <!-- 3x3 Motion Control Grid (9 Squares) -->
        <div class="cam-9grid-container">
          <div class="cam-9grid-caption">
            <span>3×3 MOTION CONTROL GRID (9 SQUARES)</span>
            <span class="grid-active-tag" id="tp-grid-active-tag">ACTIVE: CENTER [1, 1]</span>
          </div>

          <div class="cam-9grid">
            <!-- Row 0: Top -->
            <div class="grid-square" id="sq-0-0" title="Top-Left: Jump + Move Left">
              <span class="sq-icon">↖️</span>
              <span class="sq-name">JUMP + LEFT</span>
            </div>
            <div class="grid-square" id="sq-0-1" title="Top-Center: Up Square (Jump)">
              <span class="sq-icon">⬆️</span>
              <span class="sq-name">▲ JUMP</span>
            </div>
            <div class="grid-square" id="sq-0-2" title="Top-Right: Jump + Move Right">
              <span class="sq-icon">↗️</span>
              <span class="sq-name">JUMP + RIGHT</span>
            </div>

            <!-- Row 1: Middle -->
            <div class="grid-square" id="sq-1-0" title="Middle-Left: Left Square (Move Left)">
              <span class="sq-icon">⬅️</span>
              <span class="sq-name">◀ MOVE LEFT</span>
            </div>
            <div class="grid-square active sq-center" id="sq-1-1" title="Middle-Center: Center Square (Neutral Position)">
              <span class="sq-icon">🎯</span>
              <span class="sq-name">CENTER (NEUTRAL)</span>
            </div>
            <div class="grid-square" id="sq-1-2" title="Middle-Right: Right Square (Move Right)">
              <span class="sq-icon">➡️</span>
              <span class="sq-name">MOVE RIGHT ▶</span>
            </div>

            <!-- Row 2: Bottom -->
            <div class="grid-square" id="sq-2-0" title="Bottom-Left: Slide + Move Left">
              <span class="sq-icon">↙️</span>
              <span class="sq-name">SLIDE + LEFT</span>
            </div>
            <div class="grid-square" id="sq-2-1" title="Bottom-Center: Down Square (Slide / Duck)">
              <span class="sq-icon">⬇️</span>
              <span class="sq-name">▼ SLIDE</span>
            </div>
            <div class="grid-square" id="sq-2-2" title="Bottom-Right: Slide + Move Right">
              <span class="sq-icon">↘️</span>
              <span class="sq-name">SLIDE + RIGHT</span>
            </div>
          </div>
        </div>

        <!-- Hand Coordinates & Telemetry Row -->
        <div class="cam-metrics-row">
          <div class="metric-gauge">
            <div class="gauge-header">
              <span>HORIZONTAL (X)</span>
              <span id="metric-x-val">0.50</span>
            </div>
            <div class="gauge-track">
              <div class="gauge-fill" id="metric-x-bar" style="width: 50%;"></div>
              <div class="gauge-notch notch-center"></div>
            </div>
          </div>

          <div class="metric-gauge">
            <div class="gauge-header">
              <span>VERTICAL (Y)</span>
              <span id="metric-y-val">0.50</span>
            </div>
            <div class="gauge-track">
              <div class="gauge-fill gauge-fill-cyan" id="metric-y-bar" style="width: 50%;"></div>
              <div class="gauge-notch notch-jump"></div>
              <div class="gauge-notch notch-slide"></div>
            </div>
          </div>

          <div class="metric-gauge gauge-conf">
            <div class="gauge-header">
              <span>TRACKING</span>
              <span id="metric-conf-val">100%</span>
            </div>
            <div class="gauge-track">
              <div class="gauge-fill gauge-fill-green" id="metric-conf-bar" style="width: 100%;"></div>
            </div>
          </div>
        </div>

        <!-- Quick Settings & Controls Strip -->
        <div class="cam-controls-strip">
          <div class="ctrl-group">
            <label for="cam-sensitivity-select">SENSITIVITY:</label>
            <select id="cam-sensitivity-select" class="cam-select">
              <option value="low">Low (Deliberate)</option>
              <option value="medium" selected>Medium (Standard)</option>
              <option value="high">High (Quick Swipe)</option>
            </select>
          </div>

          <div class="ctrl-group">
            <label for="cam-device-select">CAMERA INPUT:</label>
            <select id="cam-device-select" class="cam-select">
              <option value="default">Default Camera</option>
            </select>
          </div>
        </div>
      </div>
    `;

    this.container.appendChild(this.wrapper);

    // Cache elements
    this.video = this.wrapper.querySelector('#tp-video');
    this.canvas = this.wrapper.querySelector('#tp-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.feedMount = this.wrapper.querySelector('#tp-feed-mount');
    this.standbyOverlay = this.wrapper.querySelector('#tp-standby-overlay');

    this.statusBadge = this.wrapper.querySelector('#tp-status-badge');
    this.statusText = this.wrapper.querySelector('#tp-status-text');
    this.recDot = this.wrapper.querySelector('#tp-rec-dot');

    this.squareBadge = this.wrapper.querySelector('#tp-square-hud-badge');
    this.squareIcon = this.wrapper.querySelector('#tp-square-icon');
    this.squareName = this.wrapper.querySelector('#tp-square-name');
    this.squareDesc = this.wrapper.querySelector('#tp-square-desc');
    this.gridActiveTag = this.wrapper.querySelector('#tp-grid-active-tag');

    // Cache 3x3 grid cells
    this.gridCells = [];
    for (let r = 0; r < 3; r++) {
      this.gridCells[r] = [];
      for (let c = 0; c < 3; c++) {
        this.gridCells[r][c] = this.wrapper.querySelector(`#sq-${r}-${c}`);
      }
    }

    this.actionFlash = this.wrapper.querySelector('#tp-action-flash');
    this.flashIcon = this.wrapper.querySelector('#tp-flash-icon');
    this.flashText = this.wrapper.querySelector('#tp-flash-text');

    this.metricXVal = this.wrapper.querySelector('#metric-x-val');
    this.metricXBar = this.wrapper.querySelector('#metric-x-bar');
    this.metricYVal = this.wrapper.querySelector('#metric-y-val');
    this.metricYBar = this.wrapper.querySelector('#metric-y-bar');
    this.metricConfVal = this.wrapper.querySelector('#metric-conf-val');
    this.metricConfBar = this.wrapper.querySelector('#metric-conf-bar');
  }

  bindEvents() {
    // Start Camera Feed button
    const btnActivate = this.wrapper.querySelector('#btn-activate-camera');
    if (btnActivate) {
      btnActivate.addEventListener('click', () => {
        if (this.callbacks.onStartCamera) {
          this.callbacks.onStartCamera();
        }
      });
    }

    // Swap Sides
    const btnSwap = this.wrapper.querySelector('#btn-tp-swap');
    if (btnSwap) {
      btnSwap.addEventListener('click', () => {
        if (this.callbacks.onSwapSides) {
          this.callbacks.onSwapSides();
        } else {
          this.toggleSwapSides();
        }
      });
    }

    // Recalibrate
    const btnRecalib = this.wrapper.querySelector('#btn-tp-recalib');
    if (btnRecalib && this.callbacks.onRecalibrate) {
      btnRecalib.addEventListener('click', () => this.callbacks.onRecalibrate());
    }

    // Sensitivity Select
    const sensSelect = this.wrapper.querySelector('#cam-sensitivity-select');
    if (sensSelect && this.callbacks.onSensitivityChange) {
      sensSelect.addEventListener('change', (e) => {
        this.callbacks.onSensitivityChange(e.target.value);
      });
    }

    // Camera Input Select
    const camSelect = this.wrapper.querySelector('#cam-device-select');
    if (camSelect && this.callbacks.onCameraChange) {
      camSelect.addEventListener('change', (e) => {
        this.callbacks.onCameraChange(e.target.value);
      });
    }
  }

  setupResizeObserver() {
    if (typeof ResizeObserver === 'undefined') return;
    this.resizeObserver = new ResizeObserver(() => this.updateCanvasDimensions());
    if (this.feedMount) {
      this.resizeObserver.observe(this.feedMount);
    }
  }

  updateCanvasDimensions() {
    if (!this.feedMount || !this.canvas) return;
    const rect = this.feedMount.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = rect.width * dpr;
    this.canvas.height = rect.height * dpr;

    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  getVideoElement() {
    return this.video;
  }

  setCameraActive(active) {
    this.isCameraActive = active;
    if (this.standbyOverlay) {
      this.standbyOverlay.style.display = active ? 'none' : 'flex';
    }
    if (this.recDot) {
      this.recDot.classList.toggle('live', active);
      this.recDot.classList.toggle('rec-live', active);
    }
  }

  startCameraFeed() {
    this.setCameraActive(true);
  }

  stopCameraFeed() {
    this.setCameraActive(false);
  }

  updateCameraList(cameras) {
    const camSelect = this.wrapper.querySelector('#cam-device-select');
    if (!camSelect || !cameras || cameras.length === 0) return;

    camSelect.innerHTML = '';
    cameras.forEach((cam, idx) => {
      const opt = document.createElement('option');
      opt.value = cam.deviceId;
      opt.textContent = cam.label || `Camera ${idx + 1}`;
      camSelect.appendChild(opt);
    });
  }

  toggleSwapSides() {
    const app = document.getElementById('app-container');
    if (app) {
      app.classList.toggle('layout-swapped');
    }
  }

  /**
   * Main render update called each vision frame from Game.js
   * @param {Object} detection - MediaPipe detection result
   * @param {string} controllerState - IDLE, TRACKING, ACTION_TRIGGERED, LOST
   * @param {number} currentLane - -1: Left, 0: Center, 1: Right
   * @param {Object} activeSquare - { row, col, id, name, icon }
   */
  render(detection, controllerState = 'IDLE', currentLane = 0, activeSquare = null) {
    this.controllerState = controllerState;
    this.currentLane = currentLane;

    // Ensure standby overlay is hidden once we receive frames
    if (detection || (this.video && this.video.readyState >= 2)) {
      if (this.standbyOverlay && this.standbyOverlay.style.display !== 'none') {
        this.setCameraActive(true);
      }
    }

    const hasHand = detection && detection.detected && detection.palmCenter;
    const px = hasHand ? detection.palmCenter.x : 0.5;
    const py = hasHand ? detection.palmCenter.y : 0.5;

    // Compute active square row and col
    let activeRow = 1;
    let activeCol = 1;
    if (hasHand) {
      activeCol = px < 0.38 ? 0 : (px > 0.62 ? 2 : 1);
      activeRow = py < 0.35 ? 0 : (py > 0.65 ? 2 : 1);
    }

    // 1. Render Overlay Canvas with 9 Squares, Bones, Skeleton & Target Reticle
    this.renderCanvas(detection, activeRow, activeCol);

    // 2. Update 3x3 Motion Grid Widget
    this.update9Grid(hasHand ? activeRow : -1, hasHand ? activeCol : -1);

    // 3. Update Status Header
    this.updateStatusHeader(controllerState, hasHand);

    // 4. Update Square HUD Badge & Action Flash
    if (hasHand) {
      const pc = detection.palmCenter;
      const xPercent = Math.round(pc.x * 100);
      const yPercent = Math.round(pc.y * 100);
      const confPercent = Math.round((detection.confidence || 0.95) * 100);

      this.metricXVal.textContent = pc.x.toFixed(2);
      this.metricXBar.style.width = `${xPercent}%`;

      this.metricYVal.textContent = pc.y.toFixed(2);
      this.metricYBar.style.width = `${yPercent}%`;

      this.metricConfVal.textContent = `${confPercent}%`;
      this.metricConfBar.style.width = `${confPercent}%`;

      // Update HUD Square Badge
      this.updateSquareBadge(activeRow, activeCol);

      // Determine active action flash
      if (activeRow === 0 && activeCol === 1) {
        this.flashAction('⬆️', 'JUMPING UP', 'flash-jump');
      } else if (activeRow === 2 && activeCol === 1) {
        this.flashAction('⬇️', 'SLIDING DOWN', 'flash-slide');
      } else if (activeRow === 1 && activeCol === 0) {
        this.flashAction('⬅️', 'STEERING LEFT', 'flash-left');
      } else if (activeRow === 1 && activeCol === 2) {
        this.flashAction('➡️', 'STEERING RIGHT', 'flash-right');
      } else if (activeRow === 1 && activeCol === 1) {
        this.flashAction('🎯', 'CENTER &bull; RUNNING STEADY', 'flash-center');
      } else if (activeRow === 0 && activeCol === 0) {
        this.flashAction('↖️', 'JUMP + LEFT', 'flash-jump');
      } else if (activeRow === 0 && activeCol === 2) {
        this.flashAction('↗️', 'JUMP + RIGHT', 'flash-jump');
      } else if (activeRow === 2 && activeCol === 0) {
        this.flashAction('↙️', 'SLIDE + LEFT', 'flash-slide');
      } else if (activeRow === 2 && activeCol === 2) {
        this.flashAction('↘️', 'SLIDE + RIGHT', 'flash-slide');
      }
    } else {
      this.metricXVal.textContent = '--';
      this.metricYVal.textContent = '--';
      this.metricConfVal.textContent = '0%';
      this.metricConfBar.style.width = '0%';

      if (this.squareIcon) this.squareIcon.textContent = '✋';
      if (this.squareName) this.squareName.textContent = 'PLACE HAND IN CENTER';
      if (this.squareDesc) this.squareDesc.textContent = 'AWAITING HAND TRACKING IN 3×3 GRID';
      if (this.gridActiveTag) this.gridActiveTag.textContent = 'AWAITING HAND...';

      this.flashAction('✋', 'SHOW HAND IN CAMERA', 'flash-wait');
    }
  }

  updateSquareBadge(row, col) {
    if (!this.squareName || !this.squareDesc || !this.squareIcon) return;

    const SQUARE_TITLES = [
      [
        { icon: '↖️', name: 'TOP-LEFT SQUARE', desc: 'JUMP + STEER LEFT' },
        { icon: '⬆️', name: 'UP SQUARE (JUMP)', desc: 'RUNNER JUMPS OVER HURDLES' },
        { icon: '↗️', name: 'TOP-RIGHT SQUARE', desc: 'JUMP + STEER RIGHT' }
      ],
      [
        { icon: '⬅️', name: 'LEFT SQUARE', desc: 'RUNNER MOVES TO LEFT LANE' },
        { icon: '🎯', name: 'CENTER SQUARE (NEUTRAL)', desc: 'HOME POSITION &bull; RUNNER RUNS STEADY' },
        { icon: '➡️', name: 'RIGHT SQUARE', desc: 'RUNNER MOVES TO RIGHT LANE' }
      ],
      [
        { icon: '↙️', name: 'BOTTOM-LEFT SQUARE', desc: 'SLIDE + STEER LEFT' },
        { icon: '⬇️', name: 'DOWN SQUARE (SLIDE)', desc: 'RUNNER SLIDES UNDER PIPES' },
        { icon: '↘️', name: 'BOTTOM-RIGHT SQUARE', desc: 'SLIDE + STEER RIGHT' }
      ]
    ];

    const info = SQUARE_TITLES[row]?.[col] || SQUARE_TITLES[1][1];
    this.squareIcon.textContent = info.icon;
    this.squareName.textContent = info.name;
    this.squareDesc.textContent = info.desc;

    if (this.gridActiveTag) {
      this.gridActiveTag.textContent = `ACTIVE: ${info.name.split(' (')[0]} [${row}, ${col}]`;
    }
  }

  update9Grid(activeRow, activeCol) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const cell = this.gridCells[r]?.[c];
        if (cell) {
          const isActive = (r === activeRow && c === activeCol);
          cell.classList.toggle('active', isActive);
        }
      }
    }
  }

  /**
   * Render Canvas Overlay:
   * Draws the 9 Squares, dividers, active square glow, targeting laser, and 21 skeletal joints.
   */
  renderCanvas(detection, activeRow = -1, activeCol = -1) {
    if (!this.ctx || !this.feedMount) return;
    const rect = this.feedMount.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;

    this.ctx.clearRect(0, 0, w, h);

    const hasHand = detection && detection.detected && detection.palmCenter;

    // Grid boundary coordinates on canvas
    const x1 = w * 0.38;
    const x2 = w * 0.62;
    const y1 = h * 0.35;
    const y2 = h * 0.65;

    const colX = [0, x1, x2, w];
    const rowY = [0, y1, y2, h];

    // 1. Draw 9 Squares with subtle cyber frames and vibrant active square glow
    const SQUARE_COLORS = [
      [
        { name: '↖️ JUMP + LEFT', color: '#c084fc', bg: 'rgba(192, 132, 252, 0.22)' },
        { name: '⬆️ JUMP SQUARE', color: '#ffd700', bg: 'rgba(255, 215, 0, 0.28)' },
        { name: '↗️ JUMP + RIGHT', color: '#c084fc', bg: 'rgba(192, 132, 252, 0.22)' }
      ],
      [
        { name: '⬅️ LEFT SQUARE', color: '#ff0055', bg: 'rgba(255, 0, 85, 0.24)' },
        { name: '🎯 CENTER (NEUTRAL)', color: '#00ff88', bg: 'rgba(0, 255, 136, 0.22)' },
        { name: '➡️ RIGHT SQUARE', color: '#00f0ff', bg: 'rgba(0, 240, 255, 0.24)' }
      ],
      [
        { name: '↙️ SLIDE + LEFT', color: '#fb923c', bg: 'rgba(251, 146, 60, 0.22)' },
        { name: '⬇️ DOWN SQUARE', color: '#ff6b00', bg: 'rgba(255, 107, 0, 0.28)' },
        { name: '↘️ SLIDE + RIGHT', color: '#fb923c', bg: 'rgba(251, 146, 60, 0.22)' }
      ]
    ];

    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const sx = colX[c];
        const sy = rowY[r];
        const sw = colX[c + 1] - sx;
        const sh = rowY[r + 1] - sy;
        const def = SQUARE_COLORS[r][c];
        const isActive = (hasHand && r === activeRow && c === activeCol);

        if (isActive) {
          // Vibrant glowing fill
          this.ctx.fillStyle = def.bg;
          this.ctx.fillRect(sx, sy, sw, sh);

          // Glowing border
          this.ctx.strokeStyle = def.color;
          this.ctx.lineWidth = 3.5;
          this.ctx.shadowColor = def.color;
          this.ctx.shadowBlur = 18;
          this.ctx.strokeRect(sx + 2, sy + 2, sw - 4, sh - 4);
          this.ctx.shadowBlur = 0;
        } else {
          // Faint resting square tint
          if (r === 1 && c === 1) {
            this.ctx.fillStyle = 'rgba(0, 255, 136, 0.05)';
            this.ctx.fillRect(sx, sy, sw, sh);
          } else {
            this.ctx.fillStyle = 'rgba(255, 255, 255, 0.012)';
            this.ctx.fillRect(sx, sy, sw, sh);
          }
        }

        // Corner tick marks on each square
        this.ctx.strokeStyle = isActive ? def.color : 'rgba(0, 240, 255, 0.35)';
        this.ctx.lineWidth = isActive ? 2.5 : 1.5;
        const tick = Math.min(12, Math.min(sw, sh) * 0.16);

        // Top-left tick
        this.ctx.beginPath();
        this.ctx.moveTo(sx + 5, sy + 5 + tick);
        this.ctx.lineTo(sx + 5, sy + 5);
        this.ctx.lineTo(sx + 5 + tick, sy + 5);
        this.ctx.stroke();

        // Bottom-right tick
        this.ctx.beginPath();
        this.ctx.moveTo(sx + sw - 5 - tick, sy + sh - 5);
        this.ctx.lineTo(sx + sw - 5, sy + sh - 5);
        this.ctx.lineTo(sx + sw - 5, sy + sh - 5 - tick);
        this.ctx.stroke();

        // Cell Watermark Title
        this.ctx.fillStyle = isActive ? '#ffffff' : 'rgba(255, 255, 255, 0.50)';
        this.ctx.font = isActive ? 'bold 12px system-ui' : '10px system-ui';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(def.name, sx + sw / 2, sy + sh / 2 + 4);
      }
    }

    // 2. Draw 9-Square Grid Divider Lines
    this.ctx.strokeStyle = 'rgba(0, 240, 255, 0.60)';
    this.ctx.lineWidth = 2.0;
    this.ctx.setLineDash([8, 6]);

    // Vertical Divider 1 & 2
    this.ctx.beginPath();
    this.ctx.moveTo(x1, 0);
    this.ctx.lineTo(x1, h);
    this.ctx.moveTo(x2, 0);
    this.ctx.lineTo(x2, h);
    this.ctx.stroke();

    // Horizontal Divider 1 & 2
    this.ctx.beginPath();
    this.ctx.moveTo(0, y1);
    this.ctx.lineTo(w, y1);
    this.ctx.moveTo(0, y2);
    this.ctx.lineTo(w, y2);
    this.ctx.stroke();

    this.ctx.setLineDash([]);

    // If no hand detected, render center calibration reticle
    if (!detection || !detection.detected || !detection.landmarks) {
      this.ctx.strokeStyle = 'rgba(0, 240, 255, 0.35)';
      this.ctx.lineWidth = 1.5;
      this.ctx.beginPath();
      this.ctx.arc(w / 2, h / 2, 40, 0, Math.PI * 2);
      this.ctx.moveTo(w / 2 - 55, h / 2);
      this.ctx.lineTo(w / 2 + 55, h / 2);
      this.ctx.moveTo(w / 2, h / 2 - 55);
      this.ctx.lineTo(w / 2, h / 2 + 55);
      this.ctx.stroke();

      this.ctx.fillStyle = '#00f0ff';
      this.ctx.font = 'bold 13px system-ui';
      this.ctx.textAlign = 'center';
      this.ctx.fillText('✋ PLACE HAND IN CENTER SQUARE', w / 2, h / 2 + 65);
      return;
    }

    const landmarks = detection.landmarks;
    const toCanvasX = (rawX) => (1.0 - rawX) * w; // Mirrored coordinate matching video scaleX(-1)
    const toCanvasY = (rawY) => rawY * h;

    // 3. Draw Laser Targeting Vector from Palm Center to Active Square Center
    if (detection.palmCenter && activeRow >= 0 && activeCol >= 0) {
      const pc = detection.palmCenter;
      const screenX = pc.x * w;
      const screenY = pc.y * h;
      const targetSqCenterX = (colX[activeCol] + colX[activeCol + 1]) / 2;
      const targetSqCenterY = (rowY[activeRow] + rowY[activeRow + 1]) / 2;

      this.ctx.strokeStyle = SQUARE_COLORS[activeRow][activeCol].color;
      this.ctx.lineWidth = 2.0;
      this.ctx.setLineDash([5, 4]);
      this.ctx.beginPath();
      this.ctx.moveTo(screenX, screenY);
      this.ctx.lineTo(targetSqCenterX, targetSqCenterY);
      this.ctx.stroke();
      this.ctx.setLineDash([]);
    }

    // 4. Draw Hand Skeleton Bones
    this.ctx.strokeStyle = '#00f0ff';
    this.ctx.lineWidth = 3.5;
    this.ctx.shadowColor = '#00f0ff';
    this.ctx.shadowBlur = 10;

    for (const [startIdx, endIdx] of this.CONNECTIONS) {
      const p1 = landmarks[startIdx];
      const p2 = landmarks[endIdx];
      if (p1 && p2) {
        this.ctx.beginPath();
        this.ctx.moveTo(toCanvasX(p1.x), toCanvasY(p1.y));
        this.ctx.lineTo(toCanvasX(p2.x), toCanvasY(p2.y));
        this.ctx.stroke();
      }
    }

    this.ctx.shadowBlur = 0;

    // 5. Draw 21 Landmark Nodes
    for (let i = 0; i < landmarks.length; i++) {
      const lm = landmarks[i];
      const isTip = [4, 8, 12, 16, 20].includes(i);
      const isWrist = (i === 0);

      if (isTip) {
        // Fingertip radiant beacon
        this.ctx.fillStyle = '#ff0055';
        this.ctx.beginPath();
        this.ctx.arc(toCanvasX(lm.x), toCanvasY(lm.y), 6.5, 0, Math.PI * 2);
        this.ctx.fill();

        this.ctx.strokeStyle = '#ffffff';
        this.ctx.lineWidth = 2;
        this.ctx.stroke();
      } else if (isWrist) {
        // Wrist anchor
        this.ctx.fillStyle = '#ffd700';
        this.ctx.beginPath();
        this.ctx.arc(toCanvasX(lm.x), toCanvasY(lm.y), 6, 0, Math.PI * 2);
        this.ctx.fill();
      } else {
        // Knuckle joints
        this.ctx.fillStyle = '#00ff88';
        this.ctx.beginPath();
        this.ctx.arc(toCanvasX(lm.x), toCanvasY(lm.y), 4.5, 0, Math.PI * 2);
        this.ctx.fill();

        this.ctx.strokeStyle = '#050b14';
        this.ctx.lineWidth = 1;
        this.ctx.stroke();
      }
    }

    // 6. Draw Palm Center Targeting Reticle
    if (detection.palmCenter) {
      const pc = detection.palmCenter;
      const screenX = pc.x * w;
      const screenY = pc.y * h;

      // Glow pulse
      this.ctx.fillStyle = 'rgba(255, 234, 0, 0.35)';
      this.ctx.beginPath();
      this.ctx.arc(screenX, screenY, 18, 0, Math.PI * 2);
      this.ctx.fill();

      // Outer targeting crosshair
      this.ctx.strokeStyle = '#ffd700';
      this.ctx.lineWidth = 2.0;
      this.ctx.beginPath();
      this.ctx.arc(screenX, screenY, 16, 0, Math.PI * 2);
      this.ctx.moveTo(screenX - 22, screenY);
      this.ctx.lineTo(screenX + 22, screenY);
      this.ctx.moveTo(screenX, screenY - 22);
      this.ctx.lineTo(screenX, screenY + 22);
      this.ctx.stroke();

      // Center point
      this.ctx.fillStyle = '#ff0055';
      this.ctx.beginPath();
      this.ctx.arc(screenX, screenY, 5, 0, Math.PI * 2);
      this.ctx.fill();

      // Live Coordinates HUD Tag
      this.ctx.fillStyle = 'rgba(7, 10, 18, 0.90)';
      this.ctx.fillRect(screenX + 22, screenY - 14, 96, 24);
      this.ctx.strokeStyle = '#00f0ff';
      this.ctx.lineWidth = 1;
      this.ctx.strokeRect(screenX + 22, screenY - 14, 96, 24);

      this.ctx.fillStyle = '#00f0ff';
      this.ctx.font = 'bold 11px system-ui';
      this.ctx.textAlign = 'left';
      this.ctx.fillText(`SQ:[${activeRow},${activeCol}] (${pc.x.toFixed(2)})`, screenX + 26, screenY + 2);
    }
  }

  updateStatusHeader(state, isDetected) {
    if (!this.statusBadge || !this.statusText) return;

    if (!isDetected || state === 'LOST') {
      this.statusBadge.className = 'cam-status-pill status-lost';
      this.statusText.textContent = 'NO HAND DETECTED';
    } else if (state === 'REARMING') {
      this.statusBadge.className = 'cam-status-pill status-rearm';
      this.statusText.textContent = 'RETURNING TO NEUTRAL';
    } else {
      this.statusBadge.className = 'cam-status-pill status-active';
      this.statusText.textContent = '9-SQUARE TRACKING ACTIVE';
    }
  }

  flashAction(icon, text, styleClass) {
    if (!this.actionFlash) return;
    this.flashIcon.textContent = icon;
    this.flashText.innerHTML = text;
    this.actionFlash.className = `cam-action-flash ${styleClass || ''}`;
  }

  dispose() {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }
    if (this.wrapper) {
      this.wrapper.remove();
    }
  }
}
