import Lenis from 'lenis';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

// Wraps Lenis, driven by the engine's own tick (raf()) instead of Lenis's
// own rAF loop, so real window scroll stays smoothed for anything reading
// window.scrollY / getBoundingClientRect().
export class ScrollController {
  constructor(lerp = 0.1) {
    this.lenis = new Lenis({ autoRaf: false, lerp });
    this.lenis.on('scroll', ScrollTrigger.update);
  }

  raf(time) {
    this.lenis.raf(time);
  }

  stop() {
    this.lenis.stop();
  }

  start() {
    this.lenis.start();
  }

  get velocity() {
    return this.lenis.velocity;
  }

  get scroll() {
    return this.lenis.scroll;
  }

  // Home/Project borrow this as their own lerp factor so every scroll
  // surface on the site shares one tunable "feel".
  get lerp() {
    return this.lenis.options.lerp;
  }

  destroy() {
    this.lenis.destroy();
  }
}
