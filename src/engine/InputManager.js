import { Events } from './EventBus.js';

// Polling-based input: listeners just write state, everything else reads
// one snapshot per tick. Wheel deltas accumulate here and drain once per
// tick too, since Home's gallery scroll is hand-rolled (not native scroll).
export class InputManager {
  constructor(eventBus) {
    this.eventBus = eventBus;

    this.x = 0;
    this.y = 0;
    this.nx = 0;
    this.ny = 0;
    this.isDown = false;
    this.keys = new Set();
    this.wheelDeltaY = 0; // drained once per tick by update()
    this._wheelAccum = 0;

    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onWheel = this._onWheel.bind(this);

    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    window.addEventListener('pointerdown', this._onPointerDown, { passive: true });
    window.addEventListener('pointerup', this._onPointerUp, { passive: true });
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('wheel', this._onWheel, { passive: true });
  }

  _onPointerMove(e) {
    this.x = e.clientX;
    this.y = e.clientY;
    this.nx = (e.clientX / window.innerWidth) * 2 - 1;
    this.ny = -(e.clientY / window.innerHeight) * 2 + 1;
  }

  _onPointerDown() {
    this.isDown = true;
  }

  _onPointerUp() {
    this.isDown = false;
  }

  _onWheel(e) {
    // normalize line/page delta units to pixels
    const multiplier = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? window.innerHeight : 1;
    this._wheelAccum += e.deltaY * multiplier;
  }

  _onKeyDown(e) {
    this.keys.add(e.code);
    if (e.code === 'KeyD') this.eventBus.emit(Events.DEBUG_TOGGLE_REQUEST);
    if (e.code === 'KeyL') this.eventBus.emit(Events.SIMULATE_LOAD_TOGGLE_REQUEST);
  }

  _onKeyUp(e) {
    this.keys.delete(e.code);
  }

  /** Called once per tick by the Engine, before scenes update. */
  update() {
    this.wheelDeltaY = this._wheelAccum;
    this._wheelAccum = 0;
  }

  isKeyDown(code) {
    return this.keys.has(code);
  }

  destroy() {
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('wheel', this._onWheel);
  }
}
