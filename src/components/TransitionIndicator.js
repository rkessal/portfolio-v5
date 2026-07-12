import gsap from 'gsap';
import { Events } from '../engine/EventBus.js';

// A slim fixed top bar that pulses while a scene is activating - the one
// transition cue that stays visible regardless of page (Project hides the
// global nav/logo entirely, so anything nav-anchored can't do this job).
export class TransitionIndicator {
  constructor(engine) {
    this.el = document.getElementById('transition-indicator');
    if (!this.el) return;

    this._pulse = null;
    this._offStart = engine.eventBus.on(Events.SCENE_ACTIVATING, () => this.show());
    this._offEnd = engine.eventBus.on(Events.SCENE_ENTERED, () => this.hide());
  }

  show() {
    if (!this.el) return;
    this._pulse?.kill();
    gsap.set(this.el, { opacity: 0 });
    this._pulse = gsap.to(this.el, { opacity: 1, duration: 0.6, ease: 'sine.inOut', repeat: -1, yoyo: true });
  }

  hide() {
    if (!this.el) return;
    this._pulse?.kill();
    this._pulse = null;
    gsap.to(this.el, { opacity: 0, duration: 0.3, ease: 'power1.out' });
  }

  destroy() {
    this._pulse?.kill();
    this._offStart?.();
    this._offEnd?.();
  }
}
