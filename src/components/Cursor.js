import gsap from 'gsap';
import { isMobile } from '../utils/device.js';

const LABELS = {
  view: 'View',
  next: 'Next',
  external: '↗',
  zoom: 'Zoom',
  close: 'Close',
};

export class Cursor {
  constructor(engine) {
    this.enabled = !isMobile();
    if (!this.enabled) return;

    this.el = document.createElement('div');
    this.el.className = 'cursor';
    this.label = document.createElement('span');
    this.label.className = 'cursor__label';
    this.el.appendChild(this.label);
    document.body.appendChild(this.el);

    this.moveX = gsap.quickTo(this.el, 'x', { duration: 0.5, ease: 'power3' });
    this.moveY = gsap.quickTo(this.el, 'y', { duration: 0.5, ease: 'power3' });

    this._onOver = this._onOver.bind(this);
    this._onOut = this._onOut.bind(this);
    document.addEventListener('pointerover', this._onOver);
    document.addEventListener('pointerout', this._onOut);
    // Fired manually when a hovered element's data-cursor changes mid-hover
    // (e.g. zoom -> close on click), since pointerover won't refire on its own.
    document.addEventListener('cursorrefresh', this._onOver);

    this._offTick = engine.onTick(() => {
      this.moveX(engine.input.x);
      this.moveY(engine.input.y);
    });
  }

  _onOver(e) {
    const target = e.target.closest('[data-cursor]');
    if (!target) return;
    const state = target.dataset.cursor;
    this.el.dataset.state = state;
    this.label.textContent = LABELS[state] || '';
  }

  _onOut(e) {
    const target = e.target.closest('[data-cursor]');
    if (!target || target.contains(e.relatedTarget)) return;
    this.el.dataset.state = '';
    this.label.textContent = '';
  }

  destroy() {
    if (!this.enabled) return;
    this._offTick();
    document.removeEventListener('pointerover', this._onOver);
    document.removeEventListener('pointerout', this._onOut);
    document.removeEventListener('cursorrefresh', this._onOver);
    this.el.remove();
  }
}
