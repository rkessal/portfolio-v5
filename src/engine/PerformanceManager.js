import { Events } from './EventBus.js';

const HISTORY_LENGTH = 90; // ~1.5s at 60fps, enough to smooth noise without lagging too much
const SAMPLE_INTERVAL_MS = 500; // publish aggregated stats twice a second, not every frame

// Tracks per-frame timing breakdown (update/render/gsap/webgl) and
// flushes an aggregated sample every SAMPLE_INTERVAL_MS instead of
// emitting an event every frame.
export class PerformanceManager {
  constructor(eventBus) {
    this.eventBus = eventBus;

    this.frameTimes = new Array(HISTORY_LENGTH).fill(16.67);
    this._frameIndex = 0;

    this.fps = 60;
    this.frameTime = 16.67;
    this.updateTime = 0;
    this.renderTime = 0;
    this.webglTime = 0;
    this.gsapTime = 0;
    this.scrollTime = 0;
    this.simulatedTime = 0;

    this._marks = new Map();
    this._accum = { update: 0, render: 0, webgl: 0, gsap: 0, scroll: 0, simulated: 0 };
    this._accumFrames = 0;
    this._sinceLastSample = 0;

    this._frameStart = 0;
  }

  beginFrame() {
    this._frameStart = performance.now();
  }

  mark(name) {
    this._marks.set(name, performance.now());
  }

  /** Records elapsed time since the matching mark() into this frame's accumulator. */
  measure(name, accumKey) {
    const start = this._marks.get(name);
    if (start === undefined) return 0;
    const elapsed = performance.now() - start;
    this._accum[accumKey] += elapsed;
    return elapsed;
  }

  endFrame(deltaTimeMs) {
    this.frameTime = performance.now() - this._frameStart;
    this.frameTimes[this._frameIndex] = this.frameTime;
    this._frameIndex = (this._frameIndex + 1) % HISTORY_LENGTH;

    this._accumFrames++;
    this._sinceLastSample += deltaTimeMs;

    if (this._sinceLastSample >= SAMPLE_INTERVAL_MS) {
      this._flushSample();
      this._sinceLastSample = 0;
    }
  }

  _flushSample() {
    const avgFrameTime = this.frameTimes.reduce((a, b) => a + b, 0) / HISTORY_LENGTH;
    this.fps = Math.round(1000 / avgFrameTime);
    this.updateTime = this._accum.update / this._accumFrames || 0;
    this.renderTime = this._accum.render / this._accumFrames || 0;
    this.webglTime = this._accum.webgl / this._accumFrames || 0;
    this.gsapTime = this._accum.gsap / this._accumFrames || 0;
    this.scrollTime = this._accum.scroll / this._accumFrames || 0;
    this.simulatedTime = this._accum.simulated / this._accumFrames || 0;

    this._accum = { update: 0, render: 0, webgl: 0, gsap: 0, scroll: 0, simulated: 0 };
    this._accumFrames = 0;

    this.eventBus.emit(Events.PERFORMANCE_SAMPLE, this.getStats());
  }

  getStats() {
    return {
      fps: this.fps,
      frameTime: this.frameTime,
      avgFrameTime: this.frameTimes.reduce((a, b) => a + b, 0) / HISTORY_LENGTH,
      updateTime: this.updateTime,
      renderTime: this.renderTime,
      webglTime: this.webglTime,
      gsapTime: this.gsapTime,
      scrollTime: this.scrollTime,
      simulatedTime: this.simulatedTime,
    };
  }
}
