// Minimal pub/sub event bus so systems don't hold direct references to each other.
export class EventBus {
  constructor() {
    this._listeners = new Map();
  }

  on(event, handler) {
    if (!this._listeners.has(event)) this._listeners.set(event, new Set());
    this._listeners.get(event).add(handler);
    return () => this.off(event, handler);
  }

  once(event, handler) {
    const off = this.on(event, (...args) => {
      off();
      handler(...args);
    });
    return off;
  }

  off(event, handler) {
    this._listeners.get(event)?.delete(handler);
  }

  emit(event, payload) {
    const handlers = this._listeners.get(event);
    if (!handlers) return;
    // Copy to array: a handler might unsubscribe itself (or another
    // handler) mid-iteration, which would corrupt a live Set iterator.
    for (const handler of Array.from(handlers)) {
      handler(payload);
    }
  }

  clear(event) {
    if (event) this._listeners.delete(event);
    else this._listeners.clear();
  }
}

export const Events = {
  SCENE_ACTIVATING: 'SceneActivating',
  SCENE_INITIALIZED: 'SceneInitialized',
  SCENE_ENTERED: 'SceneEntered',
  SCENE_LEFT: 'SceneLeft',
  SCENE_PAUSED: 'ScenePaused',
  SCENE_RESUMED: 'SceneResumed',
  SCENE_DISPOSED: 'SceneDisposed',
  PERFORMANCE_SAMPLE: 'PerformanceChanged',
  QUALITY_CHANGED: 'QualityChanged',
  ASSETS_LOADED: 'AssetsLoaded',
  RESIZE: 'Resize',
  DEBUG_TOGGLE_REQUEST: 'DebugToggleRequest',
  DEBUG_TOGGLED: 'DebugToggled',
  SIMULATE_LOAD_TOGGLE_REQUEST: 'SimulateLoadToggleRequest',
  ENGINE_VISIBILITY: 'EngineVisibilityChanged',
};
