import gsap from 'gsap';
import { Events } from './EventBus.js';

const HUD_UPDATE_MS = 250; // HUD text only needs to refresh a few times a second

// Lightweight debug HUD, toggled with [D]. Updates on a throttled interval
// rather than every frame so the HUD itself doesn't skew the numbers it's showing.
export class DebugOverlay {
  constructor(engine) {
    this.engine = engine;
    this.visible = false;
    this._sinceUpdate = 0;

    this.root = document.createElement('div');
    this.root.className = 'debug-overlay';
    this.root.style.display = 'none';
    document.body.appendChild(this.root);

    this.hud = document.createElement('pre');
    this.hud.className = 'debug-hud';
    this.root.appendChild(this.hud);

    engine.eventBus.on(Events.DEBUG_TOGGLED, (enabled) => this._setVisible(!!enabled));
  }

  _setVisible(visible) {
    this.visible = visible;
    this.root.style.display = visible ? 'block' : 'none';
  }

  update(deltaTime) {
    if (!this.visible) return;
    this._sinceUpdate += deltaTime * 1000;
    if (this._sinceUpdate < HUD_UPDATE_MS) return;
    this._sinceUpdate = 0;
    this._updateHud();
  }

  _updateHud() {
    const { performance: perf, quality, sceneManager, renderer, assets } = this.engine;
    const info = renderer.getInfo();
    const settings = quality.getSettings();
    const simulated = this.engine.simulatedLoadMs;

    const current = sceneManager.current;
    const scenes = current ? `${current.name}:${current.state}` : '-';
    const gsapAnims = gsap.globalTimeline.getChildren().length;

    this.hud.textContent = [
      'ENGINE DEBUG HUD  [D] toggle  [L] simulate load',
      '─'.repeat(34),
      `FPS            ${perf.fps}`,
      `Frame time     ${perf.frameTime.toFixed(2)} ms`,
      `Update         ${perf.updateTime.toFixed(2)} ms`,
      `Render         ${perf.renderTime.toFixed(2)} ms`,
      `WebGL (approx) ${perf.webglTime.toFixed(2)} ms`,
      `GSAP           ${perf.gsapTime.toFixed(2)} ms`,
      `Simulated load ${simulated > 0 ? `+${simulated}ms/frame (${perf.simulatedTime.toFixed(2)} ms)` : 'off'}`,
      '─'.repeat(34),
      `Quality level  ${settings.level}`,
      `Pixel ratio    ${info.pixelRatio.toFixed(2)}`,
      `Plane segments ${settings.segments}`,
      '─'.repeat(34),
      `Draw calls     ${info.drawCalls}`,
      `Triangles      ${info.triangles}`,
      `Textures       ${info.textures} (cache ${assets.stats.cached})`,
      `Geometries     ${info.geometries}`,
      '─'.repeat(34),
      `Scene          ${scenes}`,
      `GSAP tweens    ${gsapAnims}`,
    ].join('\n');
  }
}
