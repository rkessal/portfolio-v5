import * as THREE from 'three';
import gsap from 'gsap';
import { Scene } from '../engine/Scene.js';
import { Events } from '../engine/EventBus.js';
import { DomSyncedPlane } from '../components/DomSyncedPlane.js';
import { isMobile, prefersReducedMotion } from '../utils/device.js';
import { mountPageContainer } from '../utils/dom.js';
import projectVertex from '../shaders/project-plane-vertex.glsl';
import projectFragment from '../shaders/project-plane-fragment.glsl';
import { PROJECTS } from '../data/projects.js';

const SCROLL_STRENGTH = 1;
const OVERFLOW_THRESHOLD = window.innerWidth * 0.01;
const MAX_SPEED = 0.025;
const ZOOM_SCALE = 2.0;
const ZOOM_MOUSE_STRENGTH = 0.58;
const ZOOM_MOUSE_LERP = 0.08;

function template(id, data) {
  const table = data.table
    .map(
      ([label, value]) => `
      <div class="project__details__table__line${label === 'role' ? ' line-role' : ''}">
        <p class="project__details__table__line-col-1">${label}</p>
        <p class="project__details__table__line-col-2">${value}</p>
      </div>`
    )
    .join('');

  const media = data.media
    .map(
      (n) =>
        `<figure class="project__media__item"><img src="/${id}/${n}.webp" data-src="/${id}/${n}.webp" data-cursor="zoom" /></figure>`
    )
    .join('');

  return `
    <section class="container project" data-project-id="${id}">
      <div class="project__overlay">
        <nav class="project__nav">
          <div class="project__nav__number"><p>${data.number}</p></div>
          <div class="project__nav__title">${id}.</div>
          <div class="project__nav__close"><a data-cursor="close" class="link" href="/">( X )</a></div>
        </nav>
        <div class="project__link"><a data-cursor="external" class="link" href="${data.liveUrl}" target="_blank">live site</a></div>
      </div>
      <div class="project__wrapper">
        <div class="project__container">
          <figure class="project__main-image"><img src="/${id}/${id}-preview.webp" data-src="/${id}/${id}-preview.webp" /></figure>
          <div class="project__details">
            <div class="project__details__description"><p>${data.description}</p></div>
            <div class="project__details__table">
              ${table}
              <div class="project__details__table__line mobile">
                <p class="project__details__table__line-col-1"><a class="link" href="${data.liveUrl}" target="_blank">live site</a></p>
              </div>
            </div>
          </div>
          <div class="project__media">${media}</div>
          <div class="pad-x project__next-project__wrapper">
            <div class="project__next-project">
              <a href="/projects/${data.next}" class="project__next-project__link__wrapper" data-cursor="next"></a>
              <figure class="project__next-project__image">
                <img src="/${data.next}/${data.next}-preview.webp" data-src="/${data.next}/${data.next}-preview.webp" />
              </figure>
              <div class="project__next-project__bottom">
                <div class="project__next-project__link">next project</div>
                <div class="project__next-project__name">${data.next}</div>
                <div class="project__next-project__counter">0%</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>`;
}

// Horizontal-scroll case-study layout, scroll hijacked like Home's gallery.
// Lerp factor is borrowed from the engine's ScrollController (Lenis's own
// configured lerp) so it still "feels like" the rest of the site's scrolling.
export class ProjectScene extends Scene {
  async init(params) {
    const { renderer, assets, quality } = this.engine;
    const id = params.id;
    const data = PROJECTS[id];
    this.projectId = id;

    this.containerEl = mountPageContainer('project', template(id, data));

    this.mobile = isMobile();
    this.reducedMotion = prefersReducedMotion();
    this.wrapperEl = this.containerEl.querySelector('.project__container');
    this.nextLinkEl = this.containerEl.querySelector('.project__next-project__link__wrapper');
    this.nextCounterEl = this.containerEl.querySelector('.project__next-project__counter');
    this.medias = [];
    this.imageKeys = [];
    this.scroll = { current: 0, target: 0, last: 0, limit: 0, direction: 'stopped', overscroll: 0 };
    this.isTransitioning = false;
    this.zoomedIndex = null;
    this._zoomOffsetIndex = null;
    this._zoomOffset = { x: 0, y: 0 };
    if (this.mobile) return;

    const imgEls = [
      ...this.containerEl.querySelectorAll(
        '.project__main-image img, .project__media__item img, .project__next-project__image img'
      ),
    ];

    this.geometry = new THREE.PlaneGeometry(1, 1, quality.getSettings().segments, quality.getSettings().segments);

    this.medias = await Promise.all(
      imgEls.map(async (element, index) => {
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
          vertex: projectVertex,
          fragment: projectFragment,
          extraUniforms: { uRotation: 0.08 },
        });
        if (element.closest('.project__media__item')) {
          plane.element.addEventListener('click', () => this._onMediaClick(index));
        }
        return plane;
      })
    );
    this.imageKeys = imgEls.map((el) => el.getAttribute('data-src'));

    this._offQuality = this.engine.eventBus.on(Events.QUALITY_CHANGED, (s) => this._onQualityChanged(s));

    this._onResize();
  }

  /** The main hero image plane - used by transitions.js as the "landing spot" for a flying thumbnail. */
  getMainMedia() {
    return this.medias[0] ?? null;
  }

  /** The next-project preview plane - used by transitions.js as the flying source for project->project. */
  getNextPreviewMedia() {
    return this.medias[this.medias.length - 1] ?? null;
  }

  enter() {
    this.isTransitioning = true;
    let remaining = this.medias.length;
    this.medias.forEach((media, index) => {
      // When arriving via a flying-thumbnail transition, the hero image's
      // alpha is already implicitly "revealed" by the mesh landing on it -
      // fading it in again from 0 would visibly double up with that landing.
      if (index === 0 && this.skipHeroReveal) {
        media.uniforms.uAlpha.value = 1;
        remaining--;
        return;
      }
      gsap.to(media.uniforms.uAlpha, {
        value: 1,
        duration: 1.6,
        ease: 'expo.out',
        onComplete: () => {
          if (--remaining === 0) this.isTransitioning = false;
        },
      });
    });
    if (remaining === 0) this.isTransitioning = false;
  }

  update(deltaTime, ctx) {
    if (this.mobile) return;
    if (!this.isTransitioning && this.zoomedIndex === null) {
      const delta = ctx.input.wheelDeltaY * this.engine.renderer.sizes.ratioX * SCROLL_STRENGTH;

      if (this.scroll.target <= -this.scroll.limit) {
        this.scroll.overscroll = gsap.utils.clamp(0, OVERFLOW_THRESHOLD, this.scroll.overscroll + delta);
        if (delta <= 0 && this.scroll.overscroll <= 0) {
          this.scroll.target -= delta;
        }
      } else {
        this.scroll.target -= delta;
      }
    }

    this.scroll.target = gsap.utils.clamp(-this.scroll.limit, 0, this.scroll.target);
    this.scroll.current = gsap.utils.interpolate(this.scroll.current, this.scroll.target, this.engine.scroll.lerp);
    const diff = this.scroll.current - this.scroll.last;
    this.scroll.direction = diff > 0 ? 'down' : diff < 0 ? 'up' : 'stopped';

    const speed = Math.abs(diff);
    let overscrollPercent = 0;
    if (speed <= MAX_SPEED) {
      overscrollPercent = Math.round((this.scroll.overscroll / OVERFLOW_THRESHOLD) * 100);
      if (overscrollPercent > 0) this._onOverscroll(overscrollPercent);
    } else {
      this.scroll.overscroll = 0;
    }

    this.medias.forEach((media, i) => {
      media.mesh.position.x += diff;
      const distFromCenter = media.mesh.position.x / this.engine.renderer.sizes.width;
      if (this.reducedMotion) {
        media.uniforms.uStrength.value = 0;
      } else {
        media.uniforms.uStrength.value = diff / this.engine.renderer.sizes.height;
        media.uniforms.uRotation.value = gsap.utils.clamp(0, 1, distFromCenter);
      }

      if (i !== this.medias.length - 1) {
        media.uniforms.uSaturation.value = gsap.utils.clamp(0, 1, distFromCenter);
      } else if (!this.isTransitioning) {
        media.uniforms.uSaturation.value = -0.5 * (overscrollPercent / 100) + 0.5;
      }
    });

    gsap.set(this.wrapperEl, { x: this.scroll.current / this.engine.renderer.sizes.ratioX });
    this.scroll.last = this.scroll.current;

    if (!this.reducedMotion && this._zoomOffsetIndex !== null) {
      const active = this.zoomedIndex === this._zoomOffsetIndex;
      const sizes = this.engine.renderer.sizes;
      const targetX = active ? ctx.input.nx * ZOOM_MOUSE_STRENGTH * sizes.width : 0;
      const targetY = active ? ctx.input.ny * ZOOM_MOUSE_STRENGTH * sizes.height : 0;
      const nextX = gsap.utils.interpolate(this._zoomOffset.x, targetX, ZOOM_MOUSE_LERP);
      const nextY = gsap.utils.interpolate(this._zoomOffset.y, targetY, ZOOM_MOUSE_LERP);
      const media = this.medias[this._zoomOffsetIndex];
      media.mesh.position.x -= nextX - this._zoomOffset.x;
      media.mesh.position.y -= nextY - this._zoomOffset.y;
      this._zoomOffset.x = nextX;
      this._zoomOffset.y = nextY;
    }
  }

  onTransition() {
    this.isTransitioning = true;
  }

  leave() { }
  pause() { }
  resume() { }

  destroy() {
    this.containerEl.remove();
    this._offQuality?.();
    this.medias.forEach((m) => m.destroy());
    this.geometry?.dispose();
    this.imageKeys.forEach((key) => this.engine.assets.release(key));
  }

  onResize() {
    this._onResize();
  }

  _onResize() {
    if (this.mobile) return;
    this.medias?.forEach((m) => m.updateBounds());
    if (!this.wrapperEl) return;
    this.scroll.limit = (this.wrapperEl.scrollWidth - window.innerWidth) * this.engine.renderer.sizes.ratioX;
    this.scroll.current = 0;
    this.scroll.target = 0;
    this.scroll.last = 0;
    this.scroll.overscroll = 0;
    this._syncRestingUniforms();
  }

  // update() normally keeps uRotation/uSaturation in sync with x position, but it
  // only runs once ACTIVE - without this, planes flash the shader's default
  // uRotation during the gap between mesh build and scene activation.
  _syncRestingUniforms() {
    const lastIndex = this.medias.length - 1;
    this.medias.forEach((media, i) => {
      const distFromCenter = media.mesh.position.x / this.engine.renderer.sizes.width;
      media.uniforms.uRotation.value = gsap.utils.clamp(0, 1, distFromCenter);
      media.uniforms.uSaturation.value = i === lastIndex ? 0.5 : gsap.utils.clamp(0, 1, distFromCenter);
    });
  }

  _onQualityChanged(settings) {
    const oldGeometry = this.geometry;
    this.geometry = new THREE.PlaneGeometry(1, 1, settings.segments, settings.segments);
    this.medias.forEach((m) => m.setGeometry(this.geometry));
    oldGeometry.dispose();
  }

  _onOverscroll(percent) {
    const clean = gsap.utils.clamp(0, 100, percent);
    this.nextCounterEl.textContent = `${clean}%`;
    if (percent >= 100) this.nextLinkEl.click();
  }

  _onMediaClick(index) {
    if (this.isTransitioning) return;
    if (this.zoomedIndex === index) this._zoomOut(index);
    else if (this.zoomedIndex === null) this._zoomIn(index);
  }

  _setCursorState(media, state) {
    media.element.dataset.cursor = state;
    media.element.dispatchEvent(new Event('cursorrefresh', { bubbles: true }));
  }

  _zoomIn(index) {
    const media = this.medias[index];
    this.zoomedIndex = index;
    this._zoomOffsetIndex = index;
    this._setCursorState(media, 'close');
    media.mesh.position.z = 0.001;
    gsap.to(media.mesh.scale, {
      x: media.originalScale.x * ZOOM_SCALE,
      y: media.originalScale.y * ZOOM_SCALE,
      duration: 0.8,
      ease: 'expo.out',
    });
  }

  _zoomOut(index) {
    const media = this.medias[index];
    this.zoomedIndex = null;
    this._setCursorState(media, 'zoom');
    gsap.to(media.mesh.scale, {
      x: media.originalScale.x,
      y: media.originalScale.y,
      duration: 0.8,
      ease: 'expo.out',
      onComplete: () => {
        media.mesh.position.z = 0;
      },
    });
  }
}
