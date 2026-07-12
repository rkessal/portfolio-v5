import gsap from 'gsap';
import { Events } from '../engine/EventBus.js';
import { isMobile, prefersReducedMotion } from '../utils/device.js';

export class MobileNav {
  constructor(engine) {
    this.toggle = document.querySelector('.nav__toggle');
    this.menu = document.querySelector('.nav__menu');
    if (!this.toggle || !this.menu || !isMobile()) return;

    this.reducedMotion = prefersReducedMotion();
    this.items = [...this.menu.querySelectorAll('li')];
    this.isOpen = false;

    gsap.set(this.menu, { autoAlpha: 0 });
    gsap.set(this.items, { yPercent: this.reducedMotion ? 0 : 100, autoAlpha: 0 });

    this._onToggle = this._onToggle.bind(this);
    this.toggle.addEventListener('click', this._onToggle);
    this.menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => this.close()));

    this._offSceneEntered = engine.eventBus.on(Events.SCENE_ENTERED, () => this.close());
  }

  _onToggle() {
    this.isOpen ? this.close() : this.open();
  }

  open() {
    if (!this.menu || this.isOpen) return;
    this.isOpen = true;
    document.body.classList.add('is-menu-open');
    this.toggle.setAttribute('aria-expanded', 'true');
    this.toggle.textContent = 'Close';

    gsap.to(this.menu, { autoAlpha: 1, duration: 0.4, ease: 'power2.inOut' });
    gsap.to(this.items, {
      yPercent: 0,
      autoAlpha: 1,
      duration: this.reducedMotion ? 0.3 : 0.6,
      stagger: this.reducedMotion ? 0 : 0.06,
      delay: this.reducedMotion ? 0 : 0.15,
      ease: 'expo.out',
    });
  }

  close() {
    if (!this.menu || !this.isOpen) return;
    this.isOpen = false;
    document.body.classList.remove('is-menu-open');
    this.toggle.setAttribute('aria-expanded', 'false');
    this.toggle.textContent = 'Menu';

    gsap.to(this.items, { yPercent: this.reducedMotion ? 0 : 100, autoAlpha: 0, duration: 0.3, ease: 'power2.in' });
    gsap.to(this.menu, { autoAlpha: 0, duration: 0.4, ease: 'power2.inOut', delay: 0.15 });
  }

  destroy() {
    this._offSceneEntered?.();
  }
}
