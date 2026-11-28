/**
 * GestureController.js
 * 3x3 (9-Square) Hand Motion Controller with High-Responsiveness Grid Tracking.
 *
 * Screen is divided into 9 distinct squares (3 rows x 3 columns):
 * - [0, 0] UP-LEFT     | [0, 1] UP (JUMP)            | [0, 2] UP-RIGHT
 * - [1, 0] LEFT (MOVE) | [1, 1] CENTER (NEUTRAL)     | [1, 2] RIGHT (MOVE)
 * - [2, 0] DOWN-LEFT   | [2, 1] DOWN (SLIDE)         | [2, 2] DOWN-RIGHT
 *
 * - Center Square [1, 1]: Home/Neutral zone. Runner does nothing extra, stays steady.
 * - Left Square [1, 0]: Steers runner to the left lane.
 * - Right Square [1, 2]: Steers runner to the right lane.
 * - Up Square [0, 1]: Causes runner to jump.
 * - Down Square [2, 1]: Causes runner to slide/duck.
 * - Returning to Center Square rearms vertical actions and resets neutral lane.
 */

import { Gestures } from './GestureRecognizer.js';

export const ControllerState = Object.freeze({
  IDLE: 'IDLE',
  TRACKING: 'TRACKING',
  ACTION_TRIGGERED: 'ACTION_TRIGGERED',
  LOST: 'LOST'
});

export const GameActions = Object.freeze({
  MOVE_LEFT: 'MOVE_LEFT',
  MOVE_RIGHT: 'MOVE_RIGHT',
  JUMP: 'JUMP',
  SLIDE: 'SLIDE',
  SET_LANE: 'SET_LANE'
});

export const GridSquares = Object.freeze({
  UP_LEFT: 'UP_LEFT',         // Row 0, Col 0
  UP: 'UP',                   // Row 0, Col 1: JUMP
  UP_RIGHT: 'UP_RIGHT',       // Row 0, Col 2
  LEFT: 'LEFT',               // Row 1, Col 0: MOVE LEFT
  CENTER: 'CENTER',           // Row 1, Col 1: NEUTRAL
  RIGHT: 'RIGHT',             // Row 1, Col 2: MOVE RIGHT
  DOWN_LEFT: 'DOWN_LEFT',     // Row 2, Col 0
  DOWN: 'DOWN',               // Row 2, Col 1: SLIDE
  DOWN_RIGHT: 'DOWN_RIGHT'    // Row 2, Col 2
});

export const GRID_CONFIG = Object.freeze({
  X_LEFT: 0.38,
  X_RIGHT: 0.62,
  Y_UP: 0.35,
  Y_DOWN: 0.65
});

export class GestureController {
  constructor(movementTracker, gestureRecognizer, calibration) {
    this.movementTracker = movementTracker;
    this.gestureRecognizer = gestureRecognizer;
    this.calibration = calibration;

    this.state = ControllerState.IDLE;
    this.currentLane = 0; // -1: Left, 0: Center, 1: Right

    // 9-Square tracking state
    this.currentSquare = GridSquares.CENTER;
    this.activeSquareInfo = {
      row: 1,
      col: 1,
      id: GridSquares.CENTER,
      name: 'CENTER SQUARE (NEUTRAL)',
      icon: '🎯'
    };
    this.verticalArmed = true;

    // Vertical cooldowns (jump / slide)
    this.lastVerticalActionTime = 0;
    this.verticalCooldownMs = 450;

    // Loss debouncing
    this.consecutiveLostFrames = 0;

    this.onActionCallback = null;
    this.onStateChangeCallback = null;
    this.lastRecognizedGesture = Gestures.NONE;
  }

  setState(newState) {
    if (this.state !== newState) {
      const prev = this.state;
      this.state = newState;
      if (this.onStateChangeCallback) {
        this.onStateChangeCallback(newState, prev);
      }
    }
  }

  getState() {
    return this.state;
  }

  getActiveSquareInfo() {
    return this.activeSquareInfo;
  }

  /**
   * Determine exact 3x3 square [row, col] from normalized mirrored coordinates (0.0 to 1.0)
   */
  identifySquare(x, y) {
    let col = 1; // Center column (0.38 <= x <= 0.62)
    if (x < GRID_CONFIG.X_LEFT) col = 0; // Left column
    else if (x > GRID_CONFIG.X_RIGHT) col = 2; // Right column

    let row = 1; // Middle row (0.35 <= y <= 0.65)
    if (y < GRID_CONFIG.Y_UP) row = 0; // Top row (Up)
    else if (y > GRID_CONFIG.Y_DOWN) row = 2; // Bottom row (Down)

    const SQUARE_METADATA = [
      [
        { id: GridSquares.UP_LEFT, name: 'TOP-LEFT (JUMP+LEFT)', icon: '↖️', targetLane: -1, isJump: true, isSlide: false },
        { id: GridSquares.UP, name: 'UP SQUARE (JUMP)', icon: '⬆️', targetLane: null, isJump: true, isSlide: false },
        { id: GridSquares.UP_RIGHT, name: 'TOP-RIGHT (JUMP+RIGHT)', icon: '↗️', targetLane: 1, isJump: true, isSlide: false }
      ],
      [
        { id: GridSquares.LEFT, name: 'LEFT SQUARE (MOVE LEFT)', icon: '⬅️', targetLane: -1, isJump: false, isSlide: false },
        { id: GridSquares.CENTER, name: 'CENTER SQUARE (NEUTRAL)', icon: '🎯', targetLane: 0, isJump: false, isSlide: false },
        { id: GridSquares.RIGHT, name: 'RIGHT SQUARE (MOVE RIGHT)', icon: '➡️', targetLane: 1, isJump: false, isSlide: false }
      ],
      [
        { id: GridSquares.DOWN_LEFT, name: 'BOTTOM-LEFT (SLIDE+LEFT)', icon: '↙️', targetLane: -1, isJump: false, isSlide: true },
        { id: GridSquares.DOWN, name: 'DOWN SQUARE (SLIDE)', icon: '⬇️', targetLane: null, isJump: false, isSlide: true },
        { id: GridSquares.DOWN_RIGHT, name: 'BOTTOM-RIGHT (SLIDE+RIGHT)', icon: '↘️', targetLane: 1, isJump: false, isSlide: true }
      ]
    ];

    const meta = SQUARE_METADATA[row][col];
    return {
      row,
      col,
      id: meta.id,
      name: meta.name,
      icon: meta.icon,
      targetLane: meta.targetLane,
      isJump: meta.isJump,
      isSlide: meta.isSlide
    };
  }

  process(detection, timestampMs) {
    // 1. Check Hand Tracking Loss with debouncing
    const hasHand = detection && detection.detected && detection.palmCenter;
    if (!hasHand) {
      this.consecutiveLostFrames++;
      if (this.consecutiveLostFrames >= 4) {
        if (this.state !== ControllerState.LOST) {
          this.setState(ControllerState.LOST);
          this.movementTracker.reset();
          this.currentSquare = GridSquares.CENTER;
          this.activeSquareInfo = {
            row: 1,
            col: 1,
            id: GridSquares.CENTER,
            name: 'SEARCHING HAND...',
            icon: '✋'
          };
        }
      }
      return { state: this.state, action: null, square: this.activeSquareInfo };
    }

    this.consecutiveLostFrames = 0;
    this.setState(ControllerState.TRACKING);

    // 2. Update Movement Tracking
    const movement = this.movementTracker.update(detection, timestampMs);
    const palm = detection.palmCenter;

    // 3. Identify which of the 9 squares the hand is in
    const square = this.identifySquare(palm.x, palm.y);
    this.currentSquare = square.id;
    this.activeSquareInfo = square;

    let dispatchedAction = null;

    // 4. CENTER SQUARE IDENTIFICATION:
    // If in Center Square: Runner does not jump/slide; stays in center neutral position.
    // Rearms vertical actions.
    if (square.id === GridSquares.CENTER) {
      this.verticalArmed = true;

      // If returning to center from another lane, steer back to center lane
      if (this.currentLane !== 0) {
        const prevLane = this.currentLane;
        this.currentLane = 0;
        const action = prevLane < 0 ? GameActions.MOVE_RIGHT : GameActions.MOVE_LEFT;
        this.lastRecognizedGesture = action === GameActions.MOVE_LEFT ? Gestures.LEFT : Gestures.RIGHT;

        if (this.onActionCallback) {
          this.onActionCallback(action, {
            source: 'CENTER_SQUARE',
            targetLane: 0,
            palmX: palm.x
          });
        }
        return {
          state: ControllerState.ACTION_TRIGGERED,
          action,
          targetLane: 0,
          square
        };
      }

      return { state: this.state, action: null, currentLane: 0, square };
    }

    // 5. HORIZONTAL LANE CONTROL (Left Square vs Right Square)
    // Left column: col === 0 -> Left Lane (-1)
    // Right column: col === 2 -> Right Lane (+1)
    let targetLane = this.currentLane;
    if (square.col === 0) {
      targetLane = -1; // Left Lane
    } else if (square.col === 2) {
      targetLane = 1;  // Right Lane
    } else if (square.row === 1 && square.col === 1) {
      targetLane = 0;  // Center Lane
    }

    if (targetLane !== this.currentLane) {
      const prevLane = this.currentLane;
      this.currentLane = targetLane;

      const action = targetLane < prevLane ? GameActions.MOVE_LEFT : GameActions.MOVE_RIGHT;
      this.lastRecognizedGesture = action === GameActions.MOVE_LEFT ? Gestures.LEFT : Gestures.RIGHT;
      dispatchedAction = action;

      if (this.onActionCallback) {
        this.onActionCallback(action, {
          source: square.col === 0 ? 'LEFT_SQUARE' : 'RIGHT_SQUARE',
          targetLane,
          palmX: palm.x,
          square: square.id
        });
      }
    }

    // 6. VERTICAL ACTIONS (Up Square for Jump, Down Square for Slide)
    // Rearm vertical whenever hand is in middle row (row === 1)
    if (square.row === 1) {
      this.verticalArmed = true;
    }

    const canDoVertical = (timestampMs - this.lastVerticalActionTime) > this.verticalCooldownMs;
    const velY = movement ? movement.velocityY : 0;
    const deltaY = movement ? movement.deltaY : 0;

    if (canDoVertical) {
      // UP SQUARE (Jump): row === 0 OR upward flick
      if (square.isJump || palm.y < GRID_CONFIG.Y_UP || velY < -0.22 || deltaY < -0.06) {
        if (this.verticalArmed || (palm.y < GRID_CONFIG.Y_UP && (timestampMs - this.lastVerticalActionTime) > 600)) {
          this.verticalArmed = false;
          this.lastVerticalActionTime = timestampMs;
          this.lastRecognizedGesture = Gestures.UP;
          dispatchedAction = GameActions.JUMP;

          if (this.onActionCallback) {
            this.onActionCallback(GameActions.JUMP, {
              source: 'UP_SQUARE',
              palmY: palm.y,
              square: square.id
            });
          }
          return { state: ControllerState.ACTION_TRIGGERED, action: GameActions.JUMP, square };
        }
      }

      // DOWN SQUARE (Slide): row === 2 OR downward flick
      if (square.isSlide || palm.y > GRID_CONFIG.Y_DOWN || velY > 0.22 || deltaY > 0.06) {
        if (this.verticalArmed || (palm.y > GRID_CONFIG.Y_DOWN && (timestampMs - this.lastVerticalActionTime) > 600)) {
          this.verticalArmed = false;
          this.lastVerticalActionTime = timestampMs;
          this.lastRecognizedGesture = Gestures.DOWN;
          dispatchedAction = GameActions.SLIDE;

          if (this.onActionCallback) {
            this.onActionCallback(GameActions.SLIDE, {
              source: 'DOWN_SQUARE',
              palmY: palm.y,
              square: square.id
            });
          }
          return { state: ControllerState.ACTION_TRIGGERED, action: GameActions.SLIDE, square };
        }
      }
    }

    if (dispatchedAction) {
      return {
        state: ControllerState.ACTION_TRIGGERED,
        action: dispatchedAction,
        targetLane: this.currentLane,
        square
      };
    }

    return { state: this.state, action: null, currentLane: this.currentLane, square };
  }

  reset() {
    this.state = ControllerState.IDLE;
    this.currentLane = 0;
    this.currentSquare = GridSquares.CENTER;
    this.verticalArmed = true;
    this.lastVerticalActionTime = 0;
    this.consecutiveLostFrames = 0;
    this.lastRecognizedGesture = Gestures.NONE;
    this.movementTracker.reset();
  }
}
