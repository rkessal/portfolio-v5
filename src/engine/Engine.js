import gsap from 'gsap';
import { EventBus, Events } from './EventBus.js';
import { PerformanceManager } from './PerformanceManager.js';
import { QualityManager } from './QualityManager.js';
import { AssetManager } from './AssetManager.js';
import { InputManager } from './InputManager.js';
import { Renderer } from './Renderer.js';
import { SceneManager } from './SceneManager.js';
import { DebugOverlay } from './DebugOverlay.js';
import { ScrollController } from './ScrollController.js';

const MAX_DELTA = 1 / 15;
const SIMULATED_LOAD_LEVELS_MS = [0, 8, 16, 30]; // [L] key cycles these, see DebugOverlay

// Single rAF loop: Input -> SceneManager (active scene only) -> GSAP -> Render -> Performance.
// GSAP's ticker auto-wakes its own rAF whenever a tween/timeline is created, so it gets put
// back to sleep every frame (see _tick) instead of once at startup.
export class Engine {
  constructor(canvas) {
    this.eventBus = new EventBus();
    this.performance = new PerformanceManager(this.eventBus);
    this.quality = new QualityManager(this.eventBus);
    this.assets = new AssetManager(this.eventBus);
    this.input = new InputManager(this.eventBus);
    this.scroll = new ScrollController();
    this.renderer = new Renderer(canvas);
    this.sceneManager = new SceneManager(this);
    this.debugOverlay = new DebugOverlay(this);

    this.debugMode = false;
    this._running = false;
    this._lastTime = 0;
    this._tick = this._tick.bind(this);
    this._tickCallbacks = new Set();
    this._simulatedLoadIndex = 0;

    gsap.ticker.sleep();
    gsap.ticker.lagSmoothing(false);

    this.eventBus.on(Events.QUALITY_CHANGED, (settings) => this._applyQuality(settings));
    this.eventBus.on(Events.DEBUG_TOGGLE_REQUEST, () => this.setDebugMode(!this.debugMode));
    this.eventBus.on(Events.SIMULATE_LOAD_TOGGLE_REQUEST, () => this._cycleSimulatedLoad());
    this._applyQuality(this.quality.getSettings());

    this._onResize = this._debounce(() => this._resize(), 150);
    window.addEventListener('resize', this._onResize);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.sceneManager.pauseAll();
        this.stop();
      } else {
        this.start();
        this.sceneManager.resumeAll();
      }
      this.eventBus.emit(Events.ENGINE_VISIBILITY, { hidden: document.hidden });
    });
  }

  _applyQuality(settings) {
    this.renderer.setPixelRatio(settings.pixelRatio);
  }

  onTick(fn) {
    this._tickCallbacks.add(fn);
    return () => this._tickCallbacks.delete(fn);
  }

  setDebugMode(enabled) {
    this.debugMode = enabled;
    this.eventBus.emit(Events.DEBUG_TOGGLED, enabled);
  }

  _cycleSimulatedLoad() {
    this._simulatedLoadIndex = (this._simulatedLoadIndex + 1) % SIMULATED_LOAD_LEVELS_MS.length;
  }

  get simulatedLoadMs() {
    return SIMULATED_LOAD_LEVELS_MS[this._simulatedLoadIndex];
  }

  _resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.resize(width, height);
    this.sceneManager.onResize(width, height);
    this.eventBus.emit(Events.RESIZE, { width, height });
  }

  _debounce(fn, ms) {
    let handle;
    return (...args) => {
      clearTimeout(handle);
      handle = setTimeout(() => fn(...args), ms);
    };
  }

  start() {
    if (this._running) return;
    this._running = true;
    this._lastTime = performance.now();
    requestAnimationFrame(this._tick);
  }

  stop() {
    this._running = false;
  }

  _tick(now) {
    if (!this._running) return;
    requestAnimationFrame(this._tick);

    this.performance.beginFrame();

    let deltaTime = (now - this._lastTime) / 1000;
    this._lastTime = now;
    deltaTime = Math.min(deltaTime, MAX_DELTA);

    this.input.update();

    this.performance.mark('scroll');
    this.scroll.raf(now);
    this.performance.measure('scroll', 'scroll');

    const ctx = { deltaTime, input: this.input, scroll: this.scroll };

    this.performance.mark('update');
    this.sceneManager.update(deltaTime, ctx);
    for (const fn of this._tickCallbacks) fn(deltaTime, ctx);
    this.performance.measure('update', 'update');

    if (this.simulatedLoadMs > 0) {
      this.performance.mark('simulate');
      const target = now + this.simulatedLoadMs;
      // eslint-disable-next-line no-empty -- intentional busy-wait for the [L] debug toggle
      while (performance.now() < target) {}
      this.performance.measure('simulate', 'simulated');
    }

    this.performance.mark('gsap');
    gsap.ticker.tick();
    gsap.ticker.sleep();
    this.performance.measure('gsap', 'gsap');

    this.performance.mark('render');
    this.renderer.render();
    this.performance.measure('render', 'render');
    this.performance.measure('render', 'webgl');

    this.performance.endFrame(deltaTime * 1000);
    this.debugOverlay.update(deltaTime);
  }

  destroy() {
    this.stop();
    window.removeEventListener('resize', this._onResize);
    this.input.destroy();
    this.scroll.destroy();
    this.renderer.destroy();
  }
}
