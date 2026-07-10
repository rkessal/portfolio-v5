import gsap from 'gsap';
import { prefersReducedMotion } from './device.js';

export function applyMagnetic(el, strength = 0.3) {
  if (prefersReducedMotion()) return () => {};

  const moveX = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'power3' });
  const moveY = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'power3' });

  function onMove(e) {
    const bounds = el.getBoundingClientRect();
    moveX((e.clientX - (bounds.left + bounds.width / 2)) * strength);
    moveY((e.clientY - (bounds.top + bounds.height / 2)) * strength);
  }

  function onLeave() {
    moveX(0);
    moveY(0);
  }

  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerleave', onLeave);

  return () => {
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointerleave', onLeave);
  };
}
