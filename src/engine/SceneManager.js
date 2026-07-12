import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Events } from './EventBus.js';
import { SceneState } from './Scene.js';
import { getTransition } from '../transitions.js';

// Builds a fresh scene instance per navigation (matches the original site
// rebuilding its page + canvas on every visit) so the outgoing and incoming
// scene can briefly coexist during a transition before the old one is destroyed.
export class SceneManager {
  constructor(engine) {
    this.engine = engine;
    this.eventBus = engine.eventBus;
    this.sceneClasses = new Map();
    this.current = null;
  }

  register(name, SceneClass) {
    this.sceneClasses.set(name, SceneClass);
  }

  get isBusy() {
    return !!this.current?.isTransitioning;
  }

  async activate(name, params = {}) {
    const SceneClass = this.sceneClasses.get(name);
    if (!SceneClass) throw new Error(`SceneManager: no scene registered as "${name}"`);

    this.eventBus.emit(Events.SCENE_ACTIVATING, { name });
    this.engine.scroll.stop();

    try {
      const previous = this.current;
      const previousName = previous?.name ?? null;
      previous?.onTransition();

      const next = new SceneClass({ name, engine: this.engine });
      next.state = SceneState.LOADING;

      const transition = getTransition(previousName, name);
      if (transition.skipHeroReveal) next.skipHeroReveal = true;

      await next.init(params);
      next.state = SceneState.LOADED;
      this.eventBus.emit(Events.SCENE_INITIALIZED, { name });

      // transition decides when next.enter() fires - a flying-thumbnail transition
      // needs the hero reveal to wait until the mesh has actually landed.
      const enterNext = () => next.enter(params);
      await transition.run({ previous, next, params, engine: this.engine, enterNext });

      if (previous) {
        previous.state = SceneState.LOADED;
        previous.leave();
        previous.destroy();
        previous.state = SceneState.DISPOSED;
        this.eventBus.emit(Events.SCENE_LEFT, { name: previous.name });
      }

      // next.containerEl is fixed/full-viewport until previous is gone, or it'd
      // render in normal flow alongside it and land wherever document order puts it.
      gsap.set(next.containerEl, { clearProps: true });
      ScrollTrigger.refresh(); // container just moved from fixed to static flow

      next.state = SceneState.ACTIVE;
      this.current = next;
      this.eventBus.emit(Events.SCENE_ENTERED, { name });
    } finally {
      this.engine.scroll.start();
    }
  }

  onResize(width, height) {
    if (this.current?.state === SceneState.ACTIVE) this.current.onResize?.(width, height);
  }

  update(deltaTime, ctx) {
    if (this.current?.state === SceneState.ACTIVE) this.current.update(deltaTime, ctx);
  }

  pauseAll() {
    if (this.current?.state === SceneState.ACTIVE) {
      this.current.pause();
      this.current.state = SceneState.PAUSED;
      this.eventBus.emit(Events.SCENE_PAUSED, { name: this.current.name });
    }
  }

  resumeAll() {
    if (this.current?.state === SceneState.PAUSED) {
      this.current.resume();
      this.current.state = SceneState.ACTIVE;
      this.eventBus.emit(Events.SCENE_RESUMED, { name: this.current.name });
    }
  }
}
