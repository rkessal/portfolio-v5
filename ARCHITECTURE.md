# Architecture & rewrite notes

This project is a rewrite of the original `errka` portfolio (vanilla JS + `ogl` +
Lenis + GSAP) onto a small, reusable "game engine" — the same architecture
explored in the `custom-engine` prototype (Scene lifecycle, streaming,
adaptive quality, a single central loop) — applied to real content instead of
a generic demo. This doc explains what the engine actually does and where
this rewrite diverges from the original site, and why.

## 1. The core engine (`src/engine/`)

| Module | Role | Game-engine equivalent |
|---|---|---|
| `Engine.js` | Owns the **one** `requestAnimationFrame` loop. Everything else is driven from here. | The game loop |
| `EventBus.js` | Pub/sub so systems don't hold direct references to each other. | Message/signal bus |
| `Scene.js` | Base class: `init/enter/update/leave/destroy/onResize`. | Level/Actor lifecycle |
| `SceneManager.js` | Builds a **fresh** scene instance per navigation, runs the transition between old and new, then destroys the old one. | Level streaming manager |
| `Renderer.js` | One `THREE.WebGLRenderer`, one scene graph, one camera, for the whole site. | The render device |
| `AssetManager.js` | Texture load/cache/de-dupe, with downsizing + mipmaps. | Asset streaming system |
| `QualityManager.js` | Watches frame time, trims pixel ratio then plane geometry subdivision under load, restores gradually. | Dynamic resolution scaling |
| `LODManager.js` | Per-item detail tiers by visibility ratio. | Level-of-detail |
| `InputManager.js` | Polled input (mouse, keys, wheel) — read once per tick, not event-flood driven. | Input polling |
| `ScrollController.js` | Wraps Lenis, ticked manually from the engine's own loop. | — |
| `PerformanceManager.js` / `DebugOverlay.js` | Frame-time breakdown, `D` to toggle a debug HUD, `L` to simulate a slow device. | Engine profiler/HUD |

### Why one loop matters

The original site had **three independent animation loops** running at once:
the `ogl` canvas's own `requestAnimationFrame`, Lenis's `autoRaf`, and GSAP's
internal ticker. Each schedules its own callback, unaware of the others'
timing — a classic source of jank once enough systems stack up.

Here there is exactly one `requestAnimationFrame` call, in `Engine._tick()`.
GSAP and Lenis are both **manually stepped** from inside it:

```js
this.scroll.raf(now);        // Lenis, stepped manually (autoRaf: false)
this.sceneManager.update(...) // active scene's own logic
gsap.ticker.tick();           // GSAP, stepped manually
gsap.ticker.sleep();          // see note below
this.renderer.render();
```

One non-obvious wrinkle: GSAP's `Animation` base class **auto-wakes its own
internal rAF** the instant any tween or timeline is created (`_tickerActive ||
_ticker.wake()`), regardless of whether you've called `gsap.ticker.sleep()`
once at startup. Left alone, the very first `gsap.to(...)` a scene creates
would silently spin up a second, independent animation loop. The fix is to
call `gsap.ticker.sleep()` again **every single frame**, right after the
manual `tick()` — it cancels the pending rAF GSAP just scheduled before the
browser ever gets a chance to fire it, so GSAP stays purely reactive to the
engine's own tick.

### Scenes are rebuilt per navigation, not reused

Unlike the `custom-engine` prototype (one persistent `Scene` instance per
scroll section, streamed in/out by distance), `SceneManager` here builds a
**new instance** of the target Scene class on every navigation — matching
what the original site actually did (it reconstructs its page + canvas module
on every visit; only the texture cache persists). This is also what makes
page transitions possible: the outgoing and incoming scene are two distinct
objects that can coexist in the DOM/WebGL scene graph for the transition's
duration, then the old one is torn down.

```
SceneManager.activate(name, params)
  → new SceneClass()
  → next.init(params)      // builds its own DOM container + WebGL meshes
  → next.enter(params)     // starts its own entrance animations
  → transition.run(...)    // crossfades / morphs old → new
  → previous.destroy()     // only now — old container + meshes are freed
  → next becomes current
```

Each scene mounts its **own** container (`utils/dom.js:mountPageContainer`)
appended into a persistent wrapper, instead of overwriting one shared
`#page_content` element. That's the difference between "can fade old and new
side by side" and "old is already gone by the time a transition could
reference it."

## 2. What's different from the original site

| Concern | Original (`errka`) | This rewrite |
|---|---|---|
| Renderer | `ogl` | `three.js` (`RawShaderMaterial`, same GLSL ported ~verbatim) |
| Initial preload | Globs **every** image on the whole site (~5.3MB) before Home is interactive | Only Home's 4 preview images (~700KB) — other routes load their own images when visited |
| Texture size | Uploaded 1:1 regardless of display size (e.g. a 3372×1700 source for a ~600px-wide slot), no mipmaps | Capped to 1600px on the long edge + real mipmaps (`AssetManager._downsizeIfNeeded`) |
| Animation loops | 3 independent rAFs (canvas, Lenis `autoRaf`, GSAP ticker) | 1 rAF; Lenis and GSAP both stepped manually from it |
| Page DOM | One `#page_content`, overwritten per navigation | Each scene mounts its own container; old + new coexist during a transition |
| Adaptive quality | None | `QualityManager` scales pixel ratio, then plane subdivision, based on measured frame time, with hysteresis so it doesn't thrash |
| Resize handling | Un-throttled `resize` listener, synchronous bounds recompute for every media on every event | Debounced (150ms) |
| Mobile | WebGL fully skipped, plain DOM images shown | Same approach, decided per-scene (`utils/device.js:isMobile`) |

## 3. The debugging journey

Several of these only showed up once real interaction (not just "does it
build") was exercised — worth recording since the fixes are non-obvious:

1. **`SceneManager.onResize` crash on project→project.** It called
   `onResize()` on every registered scene, including ones never initialized
   in this session. A debounced native resize event (even one triggered
   indirectly, e.g. a scrollbar appearing/disappearing) crashed on a scene
   whose fields were never set. Fixed by only touching scenes that have
   actually been built — the same rule `update()` already followed.

2. **project→project was a silent no-op.** `SceneManager.activate()` treated
   "same Scene instance already active" as "nothing to do" — but
   `/projects/juri → /projects/limeears` is the *same* `ProjectScene` class
   with different `params.id`. Fixed by tracking params, then by moving to
   the fresh-instance-per-navigation model entirely (which made the whole
   class of bug structurally impossible).

3. **Transition containers positioned wrong / meshes invisible until
   resize.** The incoming container was only set to `position: fixed` inside
   the transition function — but `DomSyncedPlane` reads
   `getBoundingClientRect()` at construction time, during `init()`, *before*
   the transition ever ran. Every mesh baked in coordinates from the
   container's transient "pushed below the outgoing page" layout. Fixed by
   applying the fixed positioning the moment the container is *mounted*
   (`mountPageContainer`), not later.

4. **The destination image appeared before the flying thumbnail arrived.**
   `next.enter()` set the destination hero image to full alpha *immediately*,
   at its final size/position — while the flying thumbnail was still
   traveling from its source position, they don't overlap at all for most of
   the flight, so the "finished" image was visible the whole time. Fixed by
   having the transition itself decide *when* `enter()` fires
   (`enterNext` callback), invoked only once the flying mesh has actually
   landed (`tl.call(enterNext, [], '>')`).

5. **Project planes visibly "snapped" into their tilted state on load.**
   `uRotation`/`uSaturation` are normally kept correct by `update()` reading
   each plane's live x-position — but `update()` only runs once a scene is
   `ACTIVE`, and there's a real gap between meshes being built and the scene
   becoming active. Fixed with `_syncRestingUniforms()`, computing the same
   "scroll at rest" values `update()` would converge to, run once right after
   bounds are known — nothing to snap because it's correct from frame one.

6. **`defaultTransition` didn't fade WebGL planes.** It only faded the DOM
   container's opacity — but the WebGL canvas is a separate, always-on-top
   layer, untouched by that. The outgoing scene's planes just popped out
   instantly when destroyed. Fixed by fading `previous.medias[].uniforms.uAlpha`
   alongside the container.

7. **About page scroll felt laggy and over-distorted.** Two compounding
   issues: recomputing `getBoundingClientRect()` for every plane on *every
   frame* (a synchronous layout read, unlike the original which only
   recomputes bounds on resize — see `about-media.js`), and driving the
   vertex-wave distortion off a raw, un-smoothed `scrollY` delta. Fixed by
   matching the original's actual split: bounds only recomputed on resize,
   per-frame motion is just `mesh.position.y` incrementally offset by Lenis's
   already-smoothed `velocity`.

8. **That offset then drifted out of sync the longer you scrolled.** Lenis's
   `velocity` is a raw pixel delta; `mesh.position.y` is in Three.js
   world-space units. Adding pixels directly to world units compounds a small
   error every frame. Fixed with the same `* sizes.ratioY` conversion
   Home/Project already apply to their own wheel deltas, using the original's
   `scroll.strength: 1` for About (vs. `0.4`/`0.5` elsewhere).

9. **Project's scroll feel was a disconnected magic number.** Home/Project
   originally hardcoded their own `SCROLL_EASE = 0.1`. The original site
   instead set `ease: lenis.lenis.options.lerp` — borrowing Lenis's
   configured smoothing coefficient so every scroll surface on the site
   shares one tunable "feel". `ScrollController` now exposes `.lerp`, and
   `ProjectScene` reads it instead of a local constant.

## 4. Deliberate simplifications

- **Only two routes have a bespoke shared-element transition**
  (home↔project via the clicked thumbnail, project↔project via the "next
  project" preview). Anything touching About falls back to a plain crossfade
  (`transitions.js:defaultTransition`) rather than the original's dedicated
  per-pair choreography for that page.
- **Hover-prefetch was removed.** `SceneManager.preload()` runs a scene's
  full `init()`, which mutates the shared DOM — calling it speculatively on
  link hover would corrupt the currently-visible page. The seam is
  documented in `SceneManager.js` for later if `init()` is ever split into a
  DOM-safe "warm assets only" step.
- **Home's own scroll ease is still a local constant**, not yet synced to
  `ScrollController.lerp` the way Project's now is — a one-line follow-up if
  wanted.
