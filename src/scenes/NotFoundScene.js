import { Scene } from '../engine/Scene.js';
import { mountPageContainer } from '../utils/dom.js';

function template() {
  return `
    <section class="full-height container pad-x notfound">
      <div class="notfound__content">
        <h1 class="notfound__title">404.</h1>
        <p class="notfound__text">This page doesn't exist.</p>
        <a class="link" href="/" data-cursor="link">Back to home</a>
      </div>
    </section>`;
}

export class NotFoundScene extends Scene {
  async init() {
    this.containerEl = mountPageContainer('notfound', template());
  }

  enter() { }
  leave() { }
  pause() { }
  resume() { }

  destroy() {
    this.containerEl.remove();
  }

  onResize() { }
}
