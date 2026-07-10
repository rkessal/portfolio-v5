import gsap from 'gsap';

const FAKE_DURATION = 3.5;
const FAKE_TARGET = 92; // eases toward this and waits - real completion snaps the rest of the way

export class Preloader {
  constructor() {
    this.el = document.getElementById('preloader');
    this.countEl = this.el?.querySelector('.preloader__count');
    this._progress = { value: 0 };
    this._tween = gsap.to(this._progress, {
      value: FAKE_TARGET,
      duration: FAKE_DURATION,
      ease: 'power1.out',
      onUpdate: () => this._render(),
    });
  }

  _render() {
    if (this.countEl) this.countEl.textContent = `${Math.round(this._progress.value)}%`;
  }

  finish() {
    if (!this.el) return;
    this._tween.kill();
    gsap.to(this._progress, {
      value: 100,
      duration: 0.4,
      ease: 'power2.out',
      onUpdate: () => this._render(),
      onComplete: () => {
        gsap.to(this.el, {
          autoAlpha: 0,
          duration: 0.8,
          delay: 0.2,
          ease: 'power2.inOut',
          onComplete: () => this.el.remove(),
        });
      },
    });
  }
}
