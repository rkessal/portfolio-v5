import gsap from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { prefersReducedMotion } from './utils/device.js';

// next.containerEl is already fixed/full-viewport/opacity:0 from mountPageContainer -
// each transition below only needs to handle its own reveal (opacity and/or clip-path).

// Project has its own nav bar occupying the same fixed top strip as the global .nav.
function toggleGlobalNav(tl, previousName, nextName) {
  const nav = document.querySelector('.nav');
  const enteringProject = nextName === 'project';
  const leavingProject = previousName === 'project' && !enteringProject;

  if (enteringProject) {
    if (previousName) tl.to(nav, { autoAlpha: 0, yPercent: -100, duration: 0.5 }, 0);
    else gsap.set(nav, { autoAlpha: 0, yPercent: -100 });
  } else if (leavingProject) {
    // clearProps: a lingering transform (even translateY(0)) on nav would make it the
    // containing block for .nav__menu's position:fixed mobile overlay, breaking it.
    tl.to(nav, { autoAlpha: 1, yPercent: 0, duration: 0.5, clearProps: 'transform' }, 0);
  }
}

// Fallback: plain crossfade. Covers anything involving About, the initial
// page load (previous === null), and any pair without a dedicated shared-element
// transition below.
async function defaultTransition({ previous, next, previousName, nextName, enterNext }) {
  enterNext();
  const tl = gsap.timeline();
  toggleGlobalNav(tl, previousName, nextName);
  if (previous) {
    // Container fade only affects DOM - WebGL planes live on their own canvas
    // layer and need their own fade or they'd pop out when previous.destroy() runs.
    previous.medias?.forEach((media) => {
      tl.to(media.uniforms.uAlpha, { value: 0, duration: 0.7, ease: 'power2.inOut' }, 0);
    });
    tl.to(previous.containerEl, { autoAlpha: 0, duration: 0.7, ease: 'power2.inOut' }, 0);
  }
  tl.to(next.containerEl, { opacity: 1, duration: 0.7, ease: 'power2.inOut' }, 0);
  return tl;
}

// Home -> Project: clicked thumbnail flies to become the project's hero image.
// enterNext() (skipHeroReveal set for this pair) only fires once the mesh lands,
// or the destination image would already be sitting there during the flight.
async function homeToProject({ previous, next, params, enterNext }) {
  const clickedMedia = previous?.getMediaForProjectId?.(params.id) ?? null;
  const mainImageEl = next.containerEl.querySelector('.project__main-image img');
  const bounds = mainImageEl.getBoundingClientRect();

  gsap.set(next.containerEl, { opacity: 1, clipPath: 'inset(0% 0% 100% 0%)' });

  const tl = gsap.timeline();
  toggleGlobalNav(tl, 'home', 'project');

  if (previous) {
    tl.to(previous.containerEl, { autoAlpha: 0.6, duration: 1.6, ease: 'power2.inOut' }, 0);
    tl.to(previous.leftEl, { autoAlpha: 0, duration: 0.6, ease: 'power2.inOut' }, 0);
    previous.medias
      .filter((m) => m !== clickedMedia)
      .forEach((media) => {
        media.mesh.position.z = 0.00001;
        tl.to(media.uniforms.uAlpha, { value: 0, duration: 0.6 }, 0);
      });
  }

  if (clickedMedia) {
    clickedMedia.transitionToProject(tl, bounds);
    tl.call(enterNext, [], '>');
  } else {
    enterNext();
  }

  tl.to(next.containerEl, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.6, ease: 'power2.inOut' }, clickedMedia ? '-=0.6' : 0);
  const textEls = next.containerEl.querySelectorAll('.project__details__description, .project__details__table__line p');
  const split = SplitText.create(textEls, { type: 'lines, words', mask: 'lines', autoSplit: true });
  gsap.set(split.lines, { yPercent: 100, autoAlpha: 0 });
  tl.to(split.lines, { duration: 1.5, force3D: true, ease: 'expo.out', yPercent: 0, autoAlpha: 1, stagger: 0.05 }, '<');

  return tl;
}

// Project -> Home: plain crossfade, no shared element (the gallery doesn't
// correspond 1:1 to "the project you just left").
async function projectToHome({ previous, next, enterNext }) {
  enterNext();
  gsap.set(next.containerEl, { opacity: 1, clipPath: 'inset(100% 0% 0% 0%)' });

  const tl = gsap.timeline();
  toggleGlobalNav(tl, 'project', 'home');

  if (previous) {
    previous.medias.forEach((media) => tl.to(media.uniforms.uAlpha, { value: 0, duration: 0.6 }, 0));
    tl.to(previous.containerEl.querySelector('.project__nav'), { autoAlpha: 0, yPercent: -100, duration: 0.5 }, 0);
    tl.to(previous.containerEl.querySelector('.project__link'), { autoAlpha: 0, yPercent: 100, duration: 0.5 }, 0);
    tl.to(previous.containerEl, { autoAlpha: 0.6, duration: 0.6, ease: 'power2.inOut' }, 0);

    const textEls = previous.containerEl.querySelectorAll('.project__details__description, .project__details__table__line p');
    const split = SplitText.create(textEls, { type: 'lines, words', mask: 'lines', autoSplit: true });
    tl.to(split.lines, { duration: 1.5, force3D: true, ease: 'expo.out', yPercent: 100, autoAlpha: 0, stagger: 0.005 }, '<');
  }

  gsap.set(next.leftEl, { autoAlpha: 0 });
  tl.to(next.leftEl, { autoAlpha: 1, duration: 0.6, ease: 'power2.inOut' }, 0.3);
  tl.to(next.containerEl, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.6, ease: 'power2.inOut' }, 0);

  return tl;
}

// Project -> Project: the "next project" preview thumbnail flies to become
// the new project's hero image. Same landing-first sequencing as homeToProject.
async function projectToProject({ previous, next, enterNext }) {
  const currentMedia = previous?.getNextPreviewMedia?.() ?? null;
  const mainImageEl = next.containerEl.querySelector('.project__main-image img');
  const bounds = mainImageEl.getBoundingClientRect();

  const tl = gsap.timeline();
  toggleGlobalNav(tl, 'project', 'project');

  if (previous) {
    previous.medias
      .filter((m) => m !== currentMedia)
      .forEach((media) => {
        media.mesh.position.z = 0.0001;
        tl.to(media.uniforms.uAlpha, { value: 0, duration: 0.6 }, 0);
      });
    tl.to(previous.containerEl.querySelector('.project__next-project__bottom'), { autoAlpha: 0, yPercent: -100, duration: 0.6 }, 0.3);
    tl.to(previous.containerEl.querySelector('.project__nav'), { autoAlpha: 0, yPercent: -100, duration: 0.5 }, 0);
    tl.to(previous.containerEl.querySelector('.project__link'), { autoAlpha: 0, yPercent: 100, duration: 0.5 }, 0);
  }

  if (currentMedia) {
    // project-plane-fragment.glsl inverts uSaturation (0 = full color).
    currentMedia.transitionToProject(tl, bounds, 0);
    tl.call(enterNext, [], '>');
  } else {
    enterNext();
  }

  tl.to(next.containerEl, { opacity: 1, duration: 0.4 }, currentMedia ? '-=0.4' : 0);
  tl.from(next.containerEl.querySelector('.project__link'), { autoAlpha: 0, yPercent: 100, duration: 0.5 }, '<');
  tl.from(next.containerEl.querySelector('.project__nav'), { autoAlpha: 0, yPercent: -100, duration: 0.5 }, '<');

  const textEls = next.containerEl.querySelectorAll('.project__details__description, .project__details__table__line p');
  const split = SplitText.create(textEls, { type: 'lines, words', mask: 'lines', autoSplit: true });
  gsap.set(split.lines, { yPercent: 100, autoAlpha: 0 });
  tl.to(split.lines, { duration: 1.5, force3D: true, ease: 'expo.out', yPercent: 0, autoAlpha: 1, stagger: 0.05 }, '<');

  return tl;
}

const TRANSITIONS = {
  'home->project': { run: homeToProject, skipHeroReveal: true },
  'project->home': { run: projectToHome, skipHeroReveal: false },
  'project->project': { run: projectToProject, skipHeroReveal: true },
};

export function getTransition(previousName, nextName) {
  // Flying-thumbnail morphs and sliding text reveals are the biggest motion on
  // the site - reduced motion always falls back to the plain crossfade instead.
  if (prefersReducedMotion()) {
    return { run: (ctx) => defaultTransition({ ...ctx, previousName, nextName }), skipHeroReveal: false };
  }

  const entry = TRANSITIONS[`${previousName}->${nextName}`];
  if (entry) return { run: (ctx) => entry.run({ ...ctx, previousName, nextName }), skipHeroReveal: entry.skipHeroReveal };
  return { run: (ctx) => defaultTransition({ ...ctx, previousName, nextName }), skipHeroReveal: false };
}
