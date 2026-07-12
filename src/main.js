import './style.css';
import gsap from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Engine } from './engine/Engine.js';
import { Events } from './engine/EventBus.js';
import { HomeScene } from './scenes/HomeScene.js';
import { AboutScene } from './scenes/AboutScene.js';
import { ProjectScene } from './scenes/ProjectScene.js';
import { NotFoundScene } from './scenes/NotFoundScene.js';
import { Router } from './router.js';
import { Cursor } from './components/Cursor.js';
import { Starfield } from './components/Starfield.js';
import { Preloader } from './components/Preloader.js';
import { MobileNav } from './components/MobileNav.js';
import { TransitionIndicator } from './components/TransitionIndicator.js';
import { applyMagnetic } from './utils/magnetic.js';
import { PROJECTS } from './data/projects.js';

gsap.registerPlugin(SplitText, ScrollTrigger);

const SITE_TITLE = 'errka';
const DEFAULT_DESCRIPTION =
  'ERRKA is a creative frontend developer collaborating with agencies and designers on interaction-focused digital experiences.';

function updateActiveNavLink() {
  const path = window.location.pathname;
  document.querySelectorAll('.nav__menu a').forEach((link) => {
    link.classList.toggle('active', link.getAttribute('href') === path);
  });
}

function updateMeta({ name }, sceneManager) {
  let title = `${SITE_TITLE} - Dev partner for designers`;
  let description = DEFAULT_DESCRIPTION;

  if (name === 'about') {
    title = `About - ${SITE_TITLE}`;
  } else if (name === 'notfound') {
    title = `404 - ${SITE_TITLE}`;
    description = 'This page doesn\'t exist.';
  } else if (name === 'project') {
    const id = sceneManager.current?.projectId;
    const data = PROJECTS[id];
    if (data) {
      title = `${id} - ${SITE_TITLE}`;
      description = data.description;
    }
  }

  document.title = title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  document
    .querySelector('meta[name="robots"]')
    ?.setAttribute('content', name === 'notfound' ? 'noindex, follow' : 'index, follow');
}

async function main() {
  const engine = new Engine(document.getElementById('gl-canvas'));
  engine.start();

  const { sceneManager } = engine;
  sceneManager.register('home', HomeScene);
  sceneManager.register('about', AboutScene);
  sceneManager.register('project', ProjectScene);
  sceneManager.register('notfound', NotFoundScene);

  const preloader = new Preloader();
  const offPreloader = engine.eventBus.on(Events.SCENE_INITIALIZED, () => {
    offPreloader();
    preloader.finish();
  });

  engine.eventBus.on(Events.SCENE_ENTERED, updateActiveNavLink);
  engine.eventBus.on(Events.SCENE_ENTERED, (payload) => updateMeta(payload, sceneManager));

  const starfield = new Starfield(engine.renderer);
  engine.onTick((deltaTime, ctx) => starfield.update(deltaTime, ctx));
  engine.eventBus.on(Events.SCENE_ENTERED, ({ name }) => {
    const current = sceneManager.current;
    starfield.setTheme(name === 'project' ? current.projectId : name);
    starfield.setDepth(name !== 'home');
  });

  new Cursor(engine);
  new MobileNav(engine);
  new TransitionIndicator(engine);
  document.querySelectorAll('.nav__menu a').forEach((el) => applyMagnetic(el, 0.1));

  const router = new Router(sceneManager, {
    onNavigate: ({ name }) => starfield.setDepth(name !== 'home'),
  });
  await router.init();

  if (import.meta.env.DEV) window.__engine = engine;
}

main();
