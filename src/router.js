import { PROJECTS } from './data/projects.js';

const routes = [
  { pattern: /^\/$/, name: 'home' },
  { pattern: /^\/about$/, name: 'about' },
  { pattern: /^\/projects\/(?<id>[^/]+)$/, name: 'project' },
];

// Client-side router: matches a path to a registered scene name + params,
// then hands off to SceneManager.activate(). Intercepts same-origin link
// clicks and popstate so navigation never triggers a full page reload.
export class Router {
  constructor(sceneManager, { onNavigate } = {}) {
    this.sceneManager = sceneManager;
    this.onNavigate = onNavigate;
    this.isTransitioning = false;
  }

  match(path) {
    for (const route of routes) {
      const m = path.match(route.pattern);
      if (!m) continue;
      if (route.name === 'project' && !PROJECTS[m.groups.id]) break;
      return { name: route.name, params: m.groups ?? {} };
    }
    return { name: 'notfound', params: {} };
  }

  async init() {
    await this._go(window.location.pathname);

    document.addEventListener('click', (e) => {
      const link = e.target.closest('a');
      if (!link || !link.href.startsWith(window.location.origin)) return;
      e.preventDefault();
      this.navigate(new URL(link.href).pathname);
    });

    window.addEventListener('popstate', () => this._go(window.location.pathname));
  }

  get isBlocked() {
    return this.isTransitioning || this.sceneManager.isBusy;
  }

  async navigate(path) {
    if (this.isBlocked || path === window.location.pathname) return;
    this.onNavigate?.(this.match(path));
    window.history.pushState({}, '', path);
    await this._go(path);
  }

  async _go(path) {
    if (this.isBlocked) return;
    this.isTransitioning = true;
    const { name, params } = this.match(path);
    try {
      await this.sceneManager.activate(name, params);
      window.scrollTo({ top: 0 });
    } finally {
      this.isTransitioning = false;
    }
  }
}
