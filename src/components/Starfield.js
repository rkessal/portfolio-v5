import * as THREE from 'three';
import gsap from 'gsap';
import { prefersReducedMotion } from '../utils/device.js';

const COUNT = 220;
const BASE_OPACITY = 0.55;

const COLORS = {
  home: 0x171717,
  about: 0x171717,
  juri: 0xe082a8,
  limeears: 0x98a57d,
  gilbalfas: 0xe0e0e0,
  kyoto: 0xc9749a,
  klbeton: 0x0d5ba4,
};

export class Starfield {
  constructor(renderer) {
    this.renderer = renderer;
    this.reducedMotion = prefersReducedMotion();

    const positions = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
      positions[i * 3] = (Math.random() * 2 - 1) * 20;
      positions[i * 3 + 1] = (Math.random() * 2 - 1) * 12;
      positions[i * 3 + 2] = -8 - Math.random() * 22;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    this.material = new THREE.PointsMaterial({
      color: COLORS.home,
      size: 0.09,
      transparent: true,
      opacity: BASE_OPACITY,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    renderer.scene.add(this.points);

    this._elapsed = 0;
    this._scrollVelocity = 0;
    this._closer = null;
  }

  update(deltaTime, ctx) {
    this._elapsed += deltaTime;
    this.points.rotation.y = this._elapsed * 0.004;

    if (this.reducedMotion) {
      this.material.opacity = BASE_OPACITY;
      return;
    }

    this._scrollVelocity += ctx.input.wheelDeltaY * 0.0006;
    this._scrollVelocity *= 0.9;

    const targetX = ctx.input.nx * 1.5;
    const targetY = ctx.input.ny * 1;
    const damp = Math.min(1, deltaTime * 2);
    this.points.position.x += (targetX - this.points.position.x) * damp;
    this.points.position.y += (targetY - this.points.position.y) * damp;

    this.points.rotation.z += this._scrollVelocity * deltaTime;

    const twinkle = Math.sin(this._elapsed * 0.5) * 0.08;
    const scrollFlash = Math.min(0.25, Math.abs(this._scrollVelocity) * 3);
    this.material.opacity = BASE_OPACITY + twinkle + scrollFlash;
  }

  setTheme(name) {
    const color = new THREE.Color(COLORS[name] ?? COLORS.home);
    gsap.to(this.material.color, { r: color.r, g: color.g, b: color.b, duration: 1.2, ease: 'power2.out' });
  }

  setDepth(closer) {
    if (this._closer === closer) return;
    this._closer = closer;
    gsap.to(this.points.position, { z: closer ? 4 : 0, duration: 1.4, ease: 'power2.inOut' });
  }

  destroy() {
    this.renderer.scene.remove(this.points);
    this.points.geometry.dispose();
    this.material.dispose();
  }
}
