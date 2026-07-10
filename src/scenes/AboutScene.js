import * as THREE from 'three';
import gsap from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Scene } from '../engine/Scene.js';
import { Events } from '../engine/EventBus.js';
import { DomSyncedPlane } from '../components/DomSyncedPlane.js';
import { isMobile, prefersReducedMotion } from '../utils/device.js';
import { mountPageContainer } from '../utils/dom.js';
import { applyMagnetic } from '../utils/magnetic.js';

const IMAGES = ['/lisboa-1.webp', '/lisboa-2.webp', '/argelia-1.webp', '/argelia-2.webp'];
const SCROLL_STRENGTH = 1; // matches the original's scroll.strength for About (Home/Project use 0.4/0.5)

const SHAPE_RADIUS_RATIO = 0.22; // relative to renderer.sizes.height
const SHAPE_SCREEN_X = 0.13; // fraction of viewport width - sits in the gap between the title and description columns
const SHAPE_SCREEN_Y = 0.56; // fraction of viewport height
const SHAPE_DEPTH = -3;
const SHAPE_COLOR = 0x171717;
const SHAPE_OPACITY = 0.1;
const SHAPE_FLOAT_RATIO = 0.06; // ambient drift amplitude, relative to sizes.height
const SHAPE_SCROLL_DRIFT_RATIO = 0.12; // extra vertical drift across full scroll progress
const SHAPE_INTRO_DURATION = 2.2;
const SHAPE_INTRO_DELAY = 0.6;

const AWARDS = [
  { name: 'JURI', award: 'Ecommerce Design<br /> awards', result: 'Store of the day' },
  { name: 'JURI', award: 'Motion Web Awards', result: 'Website of the day<br />Honors' },
  { name: 'JURI', award: 'Awwwards', result: 'Honors' },
  { name: 'JURI', award: 'CSS Design Awards', result: 'Best innovation<br />best ui<br />best ux' },
];

const PROCESS = [
  { step: '01', title: 'discover', description: 'Understanding the brief, the brand and the real constraints before any code gets written.' },
  {
    step: '02',
    title: 'design handoff',
    description: 'Reading a file for what is implied, not just what is drawn - spacing rhythm, motion intent, the details worth flagging early.',
  },
  {
    step: '03',
    title: 'build',
    description: 'Interaction-first development: shader and motion detail, performance kept in check from the first commit.',
  },
  { step: '04', title: 'ship', description: 'Cross-device QA and a final pass before launch.' },
];

function template() {
  const awards = AWARDS.map(
    (a) => `
      <div class="about__awards__line">
        <p class="about__awards__line-col-1">${a.name}</p>
        <p class="about__awards__line-col-2">${a.award}</p>
        <p class="about__awards__line-col-3">${a.result}</p>
      </div>`
  ).join('');

  const process = PROCESS.map(
    (p) => `
      <div class="about__process__line">
        <p class="about__process__line-col-1">${p.step}</p>
        <p class="about__process__line-col-2">${p.title}</p>
        <p class="about__process__line-col-3">${p.description}</p>
      </div>`
  ).join('');

  return `
    <section class="full-height container pad-x about">
      <div class="about__hero">
        <div class="about__left"><h1 class="about__title">ABOUT <br /> ERRKA.</h1></div>
        <div class="about__description">
          <p>ERRKA is a creative frontend developer collaborating with agencies and designers on
            interaction-focused digital experiences.</p>
          <br /><br />
          <p>He crafts distinctive websites where detail is never accidental.</p>

          <div class="about__process">
            <span>process.</span>
            ${process}
          </div>

          <div class="about__collaboration">
            <span>collaboration.</span>
            <p>Most projects start with a designer's file, not a blank page. ERRKA reads it for what's
              implied as much as what's drawn - spacing rhythm, motion intent, the small inconsistencies
              worth flagging before they reach the browser.</p>
            <p>Feedback runs both ways: revisions are expected, but so is pushing back when an idea
              doesn't survive contact with real interaction.</p>
          </div>

          <div class="about__break__1">
            <span>Currently based in Portugal.</span>
            <figure class="about__break__1-img-1"><img data-src="${IMAGES[0]}" src="${IMAGES[0]}" /></figure>
            <figure class="about__break__1-img-2"><img data-src="${IMAGES[1]}" src="${IMAGES[1]}" /></figure>
          </div>

          <div class="about__awards">
            <span>awards.</span>
            ${awards}
          </div>

          <div class="about__break__2">
            <span>With roots from Algeria.</span>
            <figure class="about__break__2-img-1"><img data-src="${IMAGES[2]}" src="${IMAGES[2]}" /></figure>
            <figure class="about__break__2-img-2"><img data-src="${IMAGES[3]}" src="${IMAGES[3]}" /></figure>
          </div>

          <div class="about__socials">
            <span>socials.</span>
            <ul class="about__socials__platform">
              <li><a class="link" href="https://www.linkedin.com/in/rayhan-kessal/" data-cursor="external">linkedin</a></li>
              <li><a class="link" href="https://t.me/errka_d" data-cursor="external">telegram</a></li>
              <li><a class="link" href="mailto:hello@errka.dev" data-cursor="external">email</a></li>
            </ul>
          </div>
        </div>
      </div>
    </section>`;
}

// Real native scroll (smoothed via Lenis), so per-frame motion nudges the
// cached mesh position by scroll velocity instead of re-reading layout every frame.
export class AboutScene extends Scene {
  async init() {
    const { renderer, assets, quality } = this.engine;

    this.containerEl = mountPageContainer('about', template());

    this.mobile = isMobile();
    this.reducedMotion = prefersReducedMotion();
    this.wrapperEl = this.containerEl.querySelector('.about__description');
    this.medias = [];
    this.imageKeys = [];
    if (this.mobile) return;

    const imgEls = [...this.wrapperEl.querySelectorAll('img')];
    this.geometry = new THREE.PlaneGeometry(1, 1, quality.getSettings().segments, quality.getSettings().segments);

    this.medias = await Promise.all(
      imgEls.map(async (element) => {
        const key = element.getAttribute('data-src');
        const texture = await assets.load(key, () => key);
        const plane = new DomSyncedPlane({
          element,
          geometry: this.geometry,
          scene: renderer.scene,
          texture,
          imageWidth: texture.image.width,
          imageHeight: texture.image.height,
          renderer,
        });
        plane.element.addEventListener('mouseenter', () => this._onMouseEnter(plane));
        plane.element.addEventListener('mouseleave', () => this._onMouseLeave(plane));
        return plane;
      })
    );

    this.imageKeys = imgEls.map((el) => el.getAttribute('data-src'));

    this._offQuality = this.engine.eventBus.on(Events.QUALITY_CHANGED, (s) => this._onQualityChanged(s));

    this._offMagnetic = [...this.containerEl.querySelectorAll('.about__socials__platform a')].map((el) =>
      applyMagnetic(el, 0.01)
    );

    this._buildShape();
  }

  _buildShape() {
    const sizes = this.engine.renderer.sizes;
    this._shapeBaseHeight = sizes.height;
    this._shapeElapsed = 0;
    this._shapeScrollProgress = 0;
    this._shapeOriginsFade = 1;
    this._shapeState = { intro: 0 };

    this.shapeGeometry = new THREE.IcosahedronGeometry(sizes.height * SHAPE_RADIUS_RATIO, 1);
    this.shapeMaterial = new THREE.MeshBasicMaterial({
      color: SHAPE_COLOR,
      wireframe: true,
      transparent: true,
      opacity: 0,
    });
    this.shape = new THREE.Mesh(this.shapeGeometry, this.shapeMaterial);
    this.shape.scale.setScalar(0);
    this.engine.renderer.scene.add(this.shape);
    this._positionShape();

    this._shapeScrollTrigger = ScrollTrigger.create({
      trigger: this.containerEl,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      onUpdate: (self) => {
        this._shapeScrollProgress = self.progress;
      },
    });

    this._shapeOriginsTrigger = ScrollTrigger.create({
      trigger: this.containerEl.querySelector('.about__break__1'),
      start: 'top bottom',
      end: 'top center',
      scrub: true,
      onUpdate: (self) => {
        this._shapeOriginsFade = 1 - self.progress;
      },
    });
  }

  _positionShape() {
    if (!this.shape) return;
    const sizes = this.engine.renderer.sizes;
    this._shapeBase = {
      x: -sizes.width / 2 + SHAPE_SCREEN_X * sizes.width,
      y: sizes.height / 2 - SHAPE_SCREEN_Y * sizes.height,
    };
    this.shape.position.x = this._shapeBase.x;
    this.shape.position.y = this._shapeBase.y;
    this.shape.position.z = SHAPE_DEPTH;
    this._shapeResizeScale = sizes.height / this._shapeBaseHeight;
  }

  enter() {
    const t = this.containerEl.querySelectorAll(
      '.about__title, .about__description p, .about__process span, .about__collaboration span, .about__break__1 span, .about__awards span, .about__socials span, .about__awards__line p, .about__socials__platform li'
    );

    this.splitText = SplitText.create(t, {
      type: 'lines, words',
      mask: 'lines',
      autoSplit: true,
    });

    gsap.set(this.splitText.lines, { yPercent: 100, autoAlpha: 0 });

    this.scrollTriggers = ScrollTrigger.batch(this.splitText.lines, {
      onEnter: (batch) =>
        gsap.to(batch, { duration: 1.5, force3D: true, ease: 'expo.out', yPercent: 0, autoAlpha: 1, stagger: 0.05 }),
    });

    this.medias.forEach((media, index) => {
      const delay = 0.8 + index * 0.1;
      gsap.fromTo(media.uniforms.uStrength, { value: 0.05 }, { value: 0, duration: 2, delay, ease: 'expo.out' });
      gsap.to(media.uniforms.uAlpha, { value: 1, duration: 2, delay, ease: 'expo.out' });
      gsap.to(media.uniforms.uProgress, { value: 1, duration: 2, delay, ease: 'expo.out' });
    });

    if (this.shape) {
      gsap.to(this._shapeState, {
        intro: 1,
        duration: SHAPE_INTRO_DURATION,
        delay: SHAPE_INTRO_DELAY,
        ease: 'expo.out',
      });
    }
  }

  update(deltaTime, ctx) {
    if (this.mobile) return;
    const diff = ctx.scroll.velocity * this.engine.renderer.sizes.ratioY * SCROLL_STRENGTH;

    this.medias.forEach((media) => {
      media.mesh.position.y += diff;
      if (!this.reducedMotion) {
        media.uniforms.uStrength.value = (diff / this.engine.renderer.sizes.height) * 0.25;
      }
      const distFromCenter = media.mesh.position.y / this.engine.renderer.sizes.height + 0.5;
      media.uniforms.uSaturation.value = gsap.utils.clamp(0, 1, distFromCenter);
    });

    this._shapeElapsed += deltaTime;
    const sizes = this.engine.renderer.sizes;
    if (!this.reducedMotion) {
      const floatX = Math.sin(this._shapeElapsed * 0.35) * sizes.height * SHAPE_FLOAT_RATIO;
      const floatY = Math.cos(this._shapeElapsed * 0.5) * sizes.height * SHAPE_FLOAT_RATIO * 0.6;
      this.shape.position.x = this._shapeBase.x + floatX;
      this.shape.position.y = this._shapeBase.y + floatY - this._shapeScrollProgress * sizes.height * SHAPE_SCROLL_DRIFT_RATIO;
      this.shape.rotation.x = this._shapeElapsed * 0.04 + this._shapeScrollProgress * Math.PI * 0.5;
      this.shape.rotation.y = this._shapeElapsed * 0.06 + this._shapeScrollProgress * Math.PI * 0.75;
    }

    const visibility = this._shapeState.intro * this._shapeOriginsFade;
    this.shape.scale.setScalar(this._shapeResizeScale * visibility);
    this.shapeMaterial.opacity = SHAPE_OPACITY * visibility;
  }

  onTransition() {
    if (this._shapeState) {
      gsap.to(this._shapeState, { intro: 0, duration: 0.6, ease: 'power2.inOut' });
    }
  }

  leave() { }
  pause() { }
  resume() { }

  destroy() {
    this.containerEl.remove();
    this._offQuality?.();
    this._offMagnetic?.forEach((off) => off());
    this.scrollTriggers?.forEach((t) => t.kill());
    this.splitText?.revert();
    this.medias.forEach((m) => m.destroy());
    this.geometry?.dispose();
    this.imageKeys.forEach((key) => this.engine.assets.release(key));

    this._shapeScrollTrigger?.kill();
    this._shapeOriginsTrigger?.kill();
    if (this.shape) {
      this.engine.renderer.scene.remove(this.shape);
      this.shapeGeometry.dispose();
      this.shapeMaterial.dispose();
    }
  }

  onResize() {
    this.medias?.forEach((m) => m.updateBounds());
    this._positionShape();
  }

  _onQualityChanged(settings) {
    const oldGeometry = this.geometry;
    this.geometry = new THREE.PlaneGeometry(1, 1, settings.segments, settings.segments);
    this.medias.forEach((m) => m.setGeometry(this.geometry));
    oldGeometry.dispose();
  }

  _onMouseEnter(media) {
    gsap.to(media.mesh.scale, { x: media.originalScale.x * 1.15, y: media.originalScale.y * 1.15, duration: 1.5, ease: 'expo.out' });
  }

  _onMouseLeave(media) {
    gsap.to(media.mesh.scale, { x: media.originalScale.x, y: media.originalScale.y, duration: 1.5, ease: 'expo.out' });
  }
}
