// Lifecycle for each route's scene: unloaded -> loading -> loaded -> active -> disposed.
// Only ACTIVE scenes get update() called.
export const SceneState = {
  UNLOADED: 'unloaded',
  LOADING: 'loading',
  LOADED: 'loaded',
  ACTIVE: 'active',
  PAUSED: 'paused',
  DISPOSED: 'disposed',
};

export class Scene {
  constructor({ name, engine }) {
    this.name = name;
    this.engine = engine;
    this.state = SceneState.UNLOADED;
  }

  async init(_params) {}
  enter(_params) {}
  update(_deltaTime, _ctx) {}
  /** Called on the outgoing scene the instant a navigation away from it starts. */
  onTransition() {}
  leave() {}
  pause() {}
  resume() {}
  destroy() {}
  onResize(_width, _height) {}
}
