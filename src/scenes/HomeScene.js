import * as THREE from 'three';
import gsap from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { Scene } from '../engine/Scene.js';
import { Events } from '../engine/EventBus.js';
import { DomSyncedPlane } from '../components/DomSyncedPlane.js';
import { isMobile, prefersReducedMotion } from '../utils/device.js';
import { mountPageContainer } from '../utils/dom.js';

const SCROLL_EASE = 0.1;
const SCROLL_STRENGTH = 0.4;

export const PROJECTS = [
  { id: 'juri', key: '/juri/juri-preview.webp', href: '/projects/juri', name: 'JURI' },
  { id: 'klbeton', key: '/klbeton/klbeton-preview.webp', href: '/projects/klbeton', name: 'KL BETON' },
  { id: 'limeears', key: '/limeears/limeears-preview.webp', href: '/projects/limeears', name: 'LIMEEARS' },
  { id: 'gilbalfas', key: '/gilbalfas/gilbalfas-preview.webp', href: '/projects/gilbalfas', name: 'GILBALFAS' },
  { id: 'kyoto', key: '/kyoto/kyoto-preview.webp', href: '/projects/kyoto', name: 'KYOTO' },
];

function template() {
  const items = PROJECTS.map(
    ({ key, href, name }, index) => `
      <div class="home__projects__item">
        <a href="${href}" data-cursor="view">
          <figure class="home__projects__item__img">
            <img src="${key}" data-src="${key}" />
          </figure>
          <div class="home__projects__item__caption">
            <span>${name}</span>
            <span>0${index + 1}</span>
          </div>
        </a>
      </div>`
  ).join('');

  return `
    <section class="full-height container pad-x home">
      <div class="home__projects">
        <div class="home__projects__left">
          <h1 class="home__projects__title">FEATURED<br />PROJECTS.</h1>
          <div class="home__projects__list">
            <span class="home__projects__list__name"></span>
            <span class="home__projects__list__number"></span>
          </div>
        </div>
        <div class="home__projects__gallery">${items}</div>
      </div>
    </section>`;
}

export class HomeScene extends Scene {
  async init() {
    const { renderer, assets, quality } = this.engine;

    this.containerEl = mountPageContainer('home', template());

    this.mobile = isMobile();
    this.reducedMotion = prefersReducedMotion();
    this.sectionEl = this.containerEl.querySelector('.home');
    this.galleryEl = this.containerEl.querySelector('.home__projects__gallery');
    this.leftEl = this.containerEl.querySelector('.home__projects__left');
    this.titleEl = this.containerEl.querySelector('.home__projects__title');
    this.itemEls = [...this.containerEl.querySelectorAll('.home__projects__item__img img')];

    this.nameBlocks = this._buildLetterBlocks(
      this.containerEl.querySelector('.home__projects__list__name'),
      PROJECTS.map((p) => p.name)
    );
    this.numberBlocks = this._buildLetterBlocks(
      this.containerEl.querySelector('.home__projects__list__number'),
      PROJECTS.map((p, i) => `0${i + 1}`)
    );

    this.scroll = { current: 0, target: 0, last: 0, limit: 0, direction: 'stopped', offsetY: 0 };
    this.currentProjectIndex = 0;
    this.hovering = false;
    this.isTransitioning = false;
    this.medias = [];

    if (this.mobile) return;

    this.geometry = new THREE.PlaneGeometry(1, 1, quality.getSettings().segments, quality.getSettings().segments);

    this.medias = await Promise.all(
      PROJECTS.map(async ({ key }, index) => {
        const texture = await assets.load(key, () => key);
        const plane = new DomSyncedPlane({
          element: this.itemEls[index],
          geometry: this.geometry,
          scene: renderer.scene,
          texture,
          imageWidth: texture.image.width,
          imageHeight: texture.image.height,
          renderer,
        });
        plane.element.addEventListener('mouseenter', () => this._onMouseEnter(index));
        plane.element.addEventListener('mouseleave', () => this._onMouseLeave(index));
        return plane;
      })
    );

    this._offQuality = this.engine.eventBus.on(Events.QUALITY_CHANGED, (s) => this._onQualityChanged(s));

    this._onResize();
  }

  /** Used by transitions.js to find the thumbnail that should morph into the clicked project's hero image. */
  getMediaForProjectId(id) {
    const index = PROJECTS.findIndex((p) => p.id === id);
    return index >= 0 ? this.medias[index] : null;
  }

  enter() {
    SplitText.create(this.titleEl, {
      type: 'lines, words',
      mask: 'lines',
      autoSplit: true,
      onSplit: (self) =>
        gsap.from(self.words, {
          duration: 1.5,
          ease: 'expo.out',
          y: this.reducedMotion ? 0 : 100,
          autoAlpha: 0,
          stagger: this.reducedMotion ? 0 : 0.05,
        }),
    });

    if (this.mobile) return;
    this.isTransitioning = true;

    let remaining = this.medias.length;
    this.medias.forEach((media, index) => {
      const delay = 0.8 + index * 0.1;
      gsap.fromTo(
        media.uniforms.uStrength,
        { value: this.reducedMotion ? 0 : 0.05 },
        {
          value: 0,
          duration: 2,
          delay,
          ease: 'expo.out',
          onComplete: () => {
            if (--remaining === 0) this.isTransitioning = false;
          },
        }
      );
      gsap.to(media.uniforms.uAlpha, { value: 1, duration: 2, delay, ease: 'expo.out' });
      gsap.to(media.uniforms.uProgress, { value: 1, duration: 2, delay, ease: 'expo.out' });
    });
  }

  update(deltaTime, ctx) {
    if (this.mobile) return;
    if (!this.isTransitioning) {
      this.scroll.target -= ctx.input.wheelDeltaY * this.engine.renderer.sizes.ratioY * SCROLL_STRENGTH;
    }
    this.scroll.target = gsap.utils.clamp(-this.scroll.limit, 0, this.scroll.target);
    this.scroll.current = gsap.utils.interpolate(this.scroll.current, this.scroll.target, SCROLL_EASE);
    const diff = this.scroll.current - this.scroll.last;
    this.scroll.direction = diff > 0 ? 'down' : diff < 0 ? 'up' : 'stopped';

    this.medias.forEach((media, i) => {
      media.mesh.position.y -= diff;
      if (!this.reducedMotion) {
        media.uniforms.uStrength.value = diff / this.engine.renderer.sizes.height;
      }

      if (!this.hovering && !this.isTransitioning) {
        const target = i === this.currentProjectIndex ? 1 : 0;
        media.uniforms.uSaturation.value = gsap.utils.interpolate(media.uniforms.uSaturation.value, target, 0.05);
      }
    });

    gsap.set(this.galleryEl, { y: this.scroll.current / this.engine.renderer.sizes.ratioY });

    const wrapperTop = this.sectionEl.querySelector('.home__projects').getBoundingClientRect().top;
    const firstHeight = this.itemEls[0].getBoundingClientRect().height;
    this.scroll.offsetY = ((wrapperTop + firstHeight / 2) / window.innerHeight) * this.engine.renderer.sizes.height;

    if (!this.hovering) this._selectProjectByScroll();

    this.scroll.last = this.scroll.current;
  }

  onTransition() {
    this.isTransitioning = true;
  }

  leave() { }
  pause() { }
  resume() { }

  destroy() {
    this.containerEl.remove();
    if (this.mobile) return;
    this._offQuality?.();
    this.medias.forEach((m) => m.destroy());
    this.geometry.dispose();
    PROJECTS.forEach(({ key }) => this.engine.assets.release(key));
  }

  onResize() {
    this._onResize();
  }

  _onResize() {
    if (this.mobile || this.medias.length === 0) return;
    this.medias.forEach((m) => m.updateBounds());
    const first = this.medias[0].mesh;
    const last = this.medias[this.medias.length - 1].mesh;
    this.scroll.limit = Math.abs(last.position.y - first.position.y) + last.scale.y / 2 - first.scale.y / 2;
    this.scroll.current = 0;
    this.scroll.target = 0;
    this.scroll.last = 0;
  }

  _onQualityChanged(settings) {
    const oldGeometry = this.geometry;
    this.geometry = new THREE.PlaneGeometry(1, 1, settings.segments, settings.segments);
    this.medias.forEach((m) => m.setGeometry(this.geometry));
    oldGeometry.dispose();
  }

  _onMouseEnter(index) {
    if (this.isTransitioning) return;
    this.hovering = true;
    const media = this.medias[index];
    media.mesh.position.z = 0.001;

    this._switchProjectIndex(index);

    gsap.to(media.uniforms.uSaturation, { value: 1, duration: 0.5, ease: 'expo.out' });
    gsap.to(media.mesh.scale, {
      x: media.originalScale.x * 1.1,
      y: media.originalScale.y * 1.1,
      duration: 1.5,
      ease: 'expo.out',
    });
    this.medias.forEach((m, i) => {
      if (i === index) return;
      gsap.to(m.uniforms.uSaturation, { value: 0, duration: 0.5, ease: 'expo.out' });
    });
  }

  _onMouseLeave(index) {
    if (this.isTransitioning) return;
    this.hovering = false;
    const media = this.medias[index];
    media.mesh.position.z = 0;

    gsap.to(media.uniforms.uSaturation, { value: 0, duration: 0.5, ease: 'expo.out' });
    gsap.to(media.mesh.scale, {
      x: media.originalScale.x,
      y: media.originalScale.y,
      duration: 1.5,
      ease: 'expo.out',
    });
  }

  _selectProjectByScroll() {
    const threshold = this.engine.renderer.sizes.height / 2 - this.scroll.offsetY;
    const index = this.medias.reduce((closest, media, i) => {
      const current = Math.abs(this.medias[closest].mesh.position.y - threshold);
      const next = Math.abs(media.mesh.position.y - threshold);
      return next < current ? i : closest;
    }, 0);

    if (index !== this.currentProjectIndex) this._switchProjectIndex(index);
  }

  _switchProjectIndex(index) {
    if (index === this.currentProjectIndex) return;
    this.currentProjectIndex = index;
    this._animateLetterBlocks(this.nameBlocks, index);
    this._animateLetterBlocks(this.numberBlocks, index);
  }

  _buildLetterBlocks(container, texts) {
    return texts.map((text, i) => {
      const wrapper = document.createElement('span');
      wrapper.className = 'letter-block';
      const chars = [...text].map((ch) => {
        const span = document.createElement('span');
        span.className = 'letter-char';
        span.textContent = ch === ' ' ? ' ' : ch;
        wrapper.appendChild(span);
        return span;
      });
      gsap.set(chars, { yPercent: i * 100 });
      container.appendChild(wrapper);
      return chars;
    });
  }

  _animateLetterBlocks(blocks, index) {
    blocks.forEach((chars, i) => {
      gsap.to(chars, {
        yPercent: (i - index) * 100,
        duration: this.reducedMotion ? 0 : 0.6,
        stagger: this.reducedMotion ? 0 : 0.02,
        ease: 'power2.out',
      });
    });
  }
}
