# Bouncerback — Cycle 3 Archive

Completed phases of the third development cycle, moved here from `docs/implementation-plan.md` once done. History only: the other docs are the source of truth for how the game works now; read this only when working on, or asked about, one of these phases.

---

## Third Development Cycle

Builds on top of the second cycle's current state. It starts with game controller support.

### Game controller support (Phases 30–32)
Three phases that add controller support (see `docs/game-controller.md`, "Game controller" in Decisions and graphical-specs "Game controller selection"). Button names follow `docs/game-controller.md`, which also lists their `BUTTONS.*` code names. Mouse, touch and keyboard keep working exactly as today, alongside the controller. New folder `src/input/` for code shared by the menus (React domain) and the game (PixiJS domain): it imports neither React nor PixiJS.

### Phase 30 — Gamepad API fundamentals
- New `src/input/gamepad.js`, pure JS:
  - Constants: `STICK_ENGAGE = 0.75`, `STICK_RELEASE = 0.35`, `TRIGGER_THRESHOLD = 0.5`, and `BUTTONS` (`A`, `B`, `LT`, `RT`, `L3`, `R3`, `UP`, `DOWN`, `LEFT`, `RIGHT` → standard-mapping indices) as an enum-like object.
  - `watchGamepads(onChange)`: listens to `gamepadconnected` / `gamepaddisconnected` and calls `onChange(hasGamepad())`; returns an unsubscribe function. `hasGamepad()`: whether at least one `standard` controller is connected. Both are safe where the API is missing (`navigator.getGamepads?.()`, e.g. an insecure context): no controller, no errors.
  - `class GamepadReader`, one per consumer (the menus and each `GameEngine` have their own, so their press detection never interferes):
    - `poll()`: reads `navigator.getGamepads()` and picks the active controller (see `docs/game-controller.md`). Stores each button's state (digital buttons: `pressed`; LT / RT: `value ≥ TRIGGER_THRESHOLD`) and keeps the previous poll's. Updates each stick's state: `engaged` turns on at magnitude ≥ `STICK_ENGAGE` and off below `STICK_RELEASE`; `angle` = `Math.atan2(y, x)`, updated only while the magnitude is ≥ `STICK_ENGAGE`; `justEngaged` is true on the poll where `engaged` turns on.
    - `isDown(button)`, `wasPressed(button)` (down now, up on the previous poll), `stick('left' | 'right')` → `{ engaged, justEngaged, angle }`.
    - `reset()`: the next poll only records the state (no presses, no `justEngaged`). Also applied to the first poll after creation and whenever the active controller changes, so a button already held never counts as a press.
- No other file changes. Nothing is visible yet: check it on the dev server with a temporary `console.log` of the reader's state (removed before committing), then through Phases 31–32.
- `docs/project-structure.md` gets the new `src/input/` folder.

### Phase 31 — Menu navigation
- New `src/input/menuNavigation.js` (DOM only, like `Logo.jsx`'s blink: it toggles a class, no React state):
  - `startMenuNavigation(root)` → `stop()`. `root` is the `.screen-transition` wrapper. It owns one `GamepadReader`, runs a `requestAnimationFrame` loop only while `hasGamepad()` (started and stopped through `watchGamepads`), and listens to `pointerdown` on `window` (capture phase) to leave controller mode. A `gamepadconnected` turns controller mode on; the last controller disconnecting stops the loop and leaves controller mode. `stop()` cancels the loop and removes the listeners.
  - Selectable items: `root.querySelectorAll('.screen button:not([data-gamepad="ignore"])')`, in DOM order.
  - Every frame: `poll()`; drop the selection if its element is no longer in the document (the screen changed); in controller mode with nothing selected, select the first item, if any. Then, if `root` has the `screen-transition--out` or `screen-transition--in` class, stop here (input is ignored during transitions; the poll above keeps press detection up to date). Otherwise:
    - Direction: d-pad `wasPressed`, or the left stick's `justEngaged` reduced to 4 directions (its dominant axis). With nothing selected, it turns controller mode on and selects the first item. Otherwise it moves to the nearest item in that direction: candidates are items whose center lies beyond the selected item's center on that axis; the score is the distance along that axis + 2 × the offset across it, lowest wins, ties go to DOM order. No candidate: nothing happens.
    - `A` or `RT` `wasPressed`: with an item selected, `item.click()`; with nothing selected, select the first item (it doesn't activate anything).
    - `B` `wasPressed`: `root.querySelector('.screen [data-gamepad="back"]')?.click()`.
    - Any of the above turns controller mode on.
  - Selecting an item moves the `gamepad-selected` class to it; leaving controller mode removes it and clears the selection.
- `src/App.jsx`: a ref on the `.screen-transition` wrapper and a mount-only `useEffect(() => startMenuNavigation(wrapperRef.current), [])` (returns `stop`, so StrictMode's double effect is clean). No other change: activation goes through each button's `onClick`, so `navigate()` and its transition guard work as for a click.
- `src/screens/IntroScreen.jsx`: `data-gamepad="ignore"` on the `ENTER BOUNCERBACK` button (`Button` already spreads extra props), with a comment: controller input can't unlock audio (see `docs/game-controller.md`).
- `src/screens/LevelSelectionMenuScreen.jsx`, `src/screens/SettingsMenuScreen.jsx`: `data-gamepad="back"` on the `<<< BACK` button.
- `src/index.css`, new `/* Game controller selection */` block after `/* Settings: volume dual-button */`:
  - `.button.gamepad-selected, .volume-control__step.gamepad-selected { outline: var(--border-width) solid var(--fg); outline-offset: var(--border-width); }`. Two classes, so it wins over `.button:focus-visible`'s `outline: none`. `var(--fg)` rather than `currentColor`: a focused (inverted) button's text is `--bg`.
  - `.volume-control__step.gamepad-selected { outline-offset: calc(-2 * var(--border-width)); }`: inside the step, leaving a one-border gap to the control's outer border and to the label's side border.
- Game Screen, Game Over, You Win!: no change. The Game Screen has no buttons, so the menu navigation does nothing there (the engine handles the controller); the result screens' TRY AGAIN / MAIN MENU are reachable, and they have no `data-gamepad="back"`, so the right face button does nothing there.

### Phase 32 — Gameplay
- `src/game/entities/Paddle.js`: a `stick` property (`'left'`, `'right'` or `null`) that tells which stick set the paddle. `start()` resets it to `null`, so a paddle reused from the pool never keeps an old owner. *(Removed in Phase 33.)*
- `src/game/GameEngine.js`:
  - Import `GamepadReader` and `BUTTONS`. The constructor creates `this.gamepad = new GamepadReader()`.
  - Pull the paddle logic out of the pointer handlers into methods keyed by an input id (the `pointerId`, or `'left'` / `'right'` for the sticks), so both inputs share it; `draggedPaddles` holds both kinds:
    - `startPaddleDrag(input, angle)`: today's `onPointerDown` paddle part (release any paddle already dragged by that input, take one from the pool, `start(angle)`).
    - `dragPaddle(input, angle)`: `setAngle`.
    - `setPaddle(input, stick = null)`: today's `onPointerUp`. With a `stick`, it first releases the active paddle with the same `stick` (each stick owns one paddle), then tags the new one, activates it and pushes it; the `MAX_ACTIVE_PADDLES` FIFO stays as it is. *(Phase 33 removes the per-stick ownership: `setPaddle(input)` only.)*
    - The pointer handlers call these; their behavior doesn't change.
  - `update()`: `this.gamepad.poll()` every frame, before the state switch (so press detection stays up to date during the start delay and the core collapse), then `this.handleGamepad()` only in `STATE.PLAYING`.
  - `handleGamepad()`:
    - Capture: if any of `A`, `LT`, `RT`, `L3`, `R3` `wasPressed`, call `captureAtCore()` once.
    - For each stick: `engaged` → `startPaddleDrag` the first time, then `dragPaddle` with its `angle`; not `engaged` while it's dragging a paddle → `setPaddle(name, name)`. The stick's angle maps straight to the paddle angle: both have y pointing down.
  - `togglePause()`: on resume, `this.gamepad.reset()`, so a button pressed during the pause doesn't fire on resume. While paused the ticker is stopped, so nothing is polled.
  - `clearPaddles()` already clears every dragged paddle (sticks included) at the core collapse and on Game Over. Afterwards `handleGamepad()` isn't called, so a stick still pushed doesn't bring one back.
- No React changes, no state to React (AGENTS.md rule 2). No listeners to remove on `destroy()`: the reader is polled, not event-driven.

### Phase 33 — Shared paddles for both sticks
- Either stick places the next paddle, like a finger on a touch screen: the two-paddle limit (first in, first out) decides which paddle goes, whatever set it (see "Game controller" in Decisions and `docs/game-controller.md`). The stick controls themselves (push, move, release, thresholds) don't change.
- `src/game/entities/Paddle.js`: remove the `stick` property (constructor, `start()`) and its sentence in the class comment.
- `src/game/GameEngine.js`:
  - `setPaddle(input)`: drop the `stick` parameter and the block that releases the same stick's previous paddle. It's back to today's pointer behavior: set, push, trim to `MAX_ACTIVE_PADDLES` from the oldest. Update its comment ("a third paddle removes the oldest").
  - `handleGamepad()`: `this.setPaddle(stick)`. Update the comments of `STICKS` ("each stick drags and sets a paddle, like a finger") and of `handleGamepad()`.
  - `draggedPaddles` keeps both kinds of input; nothing else changes.
- Docs: `docs/game-controller.md` ("Gameplay") and `docs/game-rules.md` ("Game controller") already describe the shared paddles.

### Phase 34 — Paddle replacement warning
- A set paddle that will be pushed out when the paddle being dragged is released turns red (see "Paddle replacement warning" in Decisions, graphical-specs "Visual feedback" and game-rules "Paddles"). Works the same for mouse, touch and controller sticks. Rules, timing and scoring don't change.
- `src/game/entities/Paddle.js`:
  - Constant `WARNING_COLOR = 0xff0000`.
  - `setWarning(on)`: stores `this.warning` and, only when it changes, sets `this.view.tint` to `WARNING_COLOR` or `0xffffff`. The paddle is drawn white, so the tint makes it red without a redraw (the same approach as the atom pulses). The lifetime fade keeps working through `view.alpha`.
  - `start()` calls `setWarning(false)`, so a paddle reused from the pool (after being pushed out red) is white again.
  - `PaddleFlash` is a separate `Graphics`: the echo stays white.
- `src/game/GameEngine.js`:
  - `updatePaddleWarnings()`: `const pushedOut = this.activePaddles.length + this.draggedPaddles.size - MAX_ACTIVE_PADDLES`, then `this.activePaddles.forEach((paddle, i) => paddle.setWarning(i < pushedOut))`. `activePaddles` is ordered oldest first (push / shift), so the first ones are the ones the FIFO removes. A negative or zero count warns none, and the count can't exceed the active paddles that exist.
  - Call it in `updatePlaying(dt)` right after the paddle expiry loop, so it sees this frame's paddles. Input happens before it in the frame (pointer events between frames, `handleGamepad()` at the start of `update`), so a press shows the warning on the next frame and a release removes the red paddle at once (`releasePaddle` hides it).
  - `BACKGROUND_COLORS.ONE_LIFE_LEFT`: `0x660000` → `0x550000`, so the red paddle stands out on the one-life-left background.
  - Nothing else: `clearPaddles()` hides every paddle at the core collapse and on Game Over, and `start()` resets the color on reuse. Pause freezes it with the ticker. Pointer presses are ignored while paused, as today. No state goes to React.

### Phase 35 — Controller press feedback
- Menu buttons pressed with the controller show the same pressed look as with the mouse, and activate on release (see "Press feedback" in the Game controller Decisions, `docs/game-controller.md` "Menus" and graphical-specs "Game controller selection"). Navigation, the selection and gameplay don't change.
- `src/input/gamepad.js`: `GamepadReader.wasReleased(button)`: up now, down on the previous poll. A record-only poll (first poll, `reset()`, controller switch) never reports a release, and neither does a poll with no controller.
- `src/input/menuNavigation.js`:
  - A `press` state: `{ element, button }` or `null`, and a `PRESSED_CLASS = 'gamepad-pressed'`.
  - Starting a press, only when no press is running:
    - Bottom face button or RT `wasPressed` with an item selected: `press = { element: selected, button }`, and the class goes on the element. With nothing selected it still only selects the first item (no press).
    - Right face button `wasPressed`: if the screen has a `[data-gamepad="back"]` button, `press = { element: thatButton, button: BUTTONS.B }` with the class. Otherwise nothing.
  - Ending it, checked every frame before any other input:
    - `wasReleased(press.button)` and the element is still in the document: remove the class, then `element.click()`.
    - The button isn't down any more without a release (the controller was switched, reset or disconnected), or the element left the document: cancel (remove the class, no click).
    - While a press runs, other activate / back presses are ignored, so holding both the bottom face button and RT activates once.
  - Cancelling (`cancelPress()`: remove the class, `press = null`): on any direction input (the selection then moves as usual), in `leaveControllerMode()` (mouse click, touch, last controller disconnected), and when a screen transition is running (a safety net: nothing can start one while the press is held).
  - `click()` now happens on release, so the existing transition guard and `navigate()` work as before.
- `src/index.css`: add `.button.gamepad-pressed` and `.volume-control__step.gamepad-pressed` to the existing `:active` / `:focus-visible` rule (`background: var(--fg); color: var(--bg)`). Same look as the mouse. The `gamepad-selected` outline uses `--fg`, so it stays visible around the inverted button; on the `-` / `+` steps the inward outline matches the inverted fill and is hidden while held (accepted: it's brief).
- `src/App.jsx`, screens, `GameEngine.js`: no change. Gameplay captures still fire on the press.

### Phase 36 — Last life zoom
- Losing the last life freezes the playfield, then zooms 8× on the last atom and where it crossed the ring (see "Last life zoom" in the Gameplay Decisions, graphical-specs "Visual feedback" and game-rules "Game over condition"). Lives, scoring and the Game Over screen don't change. *(Revised after the first version: see the Decision.)*
- New `src/game/geometry.js`: `circlePoints(radius, segments = CIRCLE_SEGMENTS)` returns a flat `[x0, y0, x1, y1, …]` list for `Graphics.poly()`. `CIRCLE_SEGMENTS = 128`: at 8× the ring's sides are well under 1 px off a true circle on screen, and an atom's much less.
- `src/game/entities/Atom.js`: the constructor draws `.poly(circlePoints(ATOM_RADIUS))` instead of `.circle()`. Fill, tint and scale work as before.
- `src/game/entities/ContainmentRing.js`: `draw(radius)` strokes `.poly(circlePoints(radius))` (closed) instead of `.circle()`. The start animation redraws it as before.
- `src/game/entities/AtomPulse.js`, `AtomEmitter.js`, `PaddleFlash.js`, `Paddle.js`: no change. The pulses and the core are near the center, far from the focus, and paddles are hidden at the loss. An echo could still be in view but lasts 0.2 s at most.
- `src/game/GameEngine.js`:
  - Constants: `LAST_ESCAPE_TIME = 0.5`, `ZOOM_SCALE = 8`, `ZOOM_TIME = 0.5`, `ZOOM_HOLD = 1`. `GAME_OVER_DELAY` becomes `LAST_ESCAPE_TIME + ZOOM_TIME + ZOOM_HOLD` (1 → 2 s).
  - Camera: `this.zoom = { scale: 1, focusX: 0, focusY: 0, offset: 1 }` in the constructor (`offset` is the share of the focus point's normal offset from the screen center still left). `layout()` uses it: with `base = min(width, height) / REFERENCE_SIZE` and `s = base × zoom.scale`, `playfield.scale = s` and `playfield.position = (width / 2 + focusX × base × offset − focusX × s, height / 2 + focusY × base × offset − focusY × s)`. At `scale 1, offset 1` that's the current centered layout, so nothing changes before the loss, and resizing during the zoom keeps the framing.
  - `checkContact()`: when an escape takes `lives` to 0 and `this.lastAtom` isn't set yet, store `this.lastAtom = atom`. With several escapes on the same frame, the first one to reach 0 is the one zoomed on; the others escape and then freeze.
  - `updateLost(dt)`: replaces `updateVanishingAtoms(dt)`. Until `LAST_ESCAPE_TIME`, only `lastAtom` moves (`move()` + `render()`, no `updateEscape()`, so it doesn't fade), with the last step cut so it stops at exactly 0.5 s; on that frame `focusLastAtom()` stores the focus: `(RING_RADIUS + |distance|) / 2` along its position angle. After it, `e = easeOutQuad(min(1, (stateTime − LAST_ESCAPE_TIME) / ZOOM_TIME))`, `zoom.scale = ZOOM_SCALE ** e`, `zoom.offset = 1 − e` and `layout()`. Game Over is emitted at `GAME_OVER_DELAY` as today. The atom stays in `this.atoms` at full opacity until the engine is destroyed.
  - `updateVanishingAtoms()` stays for the core collapse, unchanged.
  - Pause (`P`) freezes the zoom and the slow motion through `app.ticker`, as before. Try Again builds a new `GameEngine`, so the camera starts at 1× without a reset.
- `src/screens/GameScreen.jsx`, HUD, `soundManager.js`: no change. The HUD stays on top at its normal size; the screen-out starts 2 s after the loss (was 1 s).

### CRT effect (Phases 37–38)
Split in two so the blur can be judged on its own before the CRT layers go on top. See "CRT effect" in Decisions and graphical-specs "CRT effect (game arena)".

### Phase 37 — Post-processing pipeline & zoom blur
- New module `src/effects/crt/` (PixiJS only; no import from `src/game/`):
  - `crtSettings.js`: `CRT_SETTINGS`, frozen, every value with a comment (unit, effect on screen, range). Starting values for this phase:
    - `MAX_RESOLUTION = 2`: cap on the device pixel ratio for the scene texture and the canvas.
    - `BLUR_ENABLED = true`: the zoom blur's switch (see "Switches" in Decisions).
    - `BLUR_TEXTURE_HEIGHT = 360`: height of the blur texture in pixels; its width follows the screen's aspect ratio.
    - `BLUR_SAMPLES = 24`: points averaged per blur pixel (built into the shader source).
    - `BLUR_STRENGTH = 0.38`: streak length as a share of the distance to the center (measured on the Resolume reference).
    - `BLUR_MIX = 0.15`: blur opacity over the scene.
    - `BLUR_JITTER = 1`: per-pixel random sample offset, 0–1 (0 shows the stepping, for comparison).
  - `fullscreen.vert.glsl`: shared vertex shader. The rectangle goes from (0, 0) to (1, 1) and the mesh is scaled to the screen; the shader places it with PixiJS's projection (`uProjectionMatrix × uWorldTransformMatrix × uTransformMatrix`) and hands the fragment shaders a 0–1 `vUV`. *(Planned as a straight pass-through to clip space; changed because WebGL stores render textures upside down compared to the canvas, and PixiJS's projection already handles that for every target.)*
  - `zoomBlur.frag.glsl`: the blur pass (pipeline step 2). Uniforms: `uScene`, `uCenter` (0–1), `uStrength`, `uJitter`. The jitter is a fixed hash of the pixel position, the same every frame, so it doesn't sparkle.
  - `crt.frag.glsl`: the final pass. In this phase it only mixes the scene and the blur (`mix(scene, blur, uBlurMix)`); Phase 38 adds the CRT steps. The blur read and mix are wrapped in `#ifdef BLUR`, defined in the source when `BLUR_ENABLED` is on. With the blur off, the shader has no blur texture to read and the step doesn't exist.
  - `CrtEffect.js`: the PixiJS glue, the module's only public entry point.
    - `new CrtEffect(renderer, overrides = {})`: merges the overrides over `CRT_SETTINGS`, creates the scene texture (`RenderTexture.create({ …, antialias: true })`), the blur texture and mesh only when `BLUR_ENABLED` is on, and the CRT mesh, so up to two full-screen meshes (`Mesh` + `Geometry` with `aPosition` / `aUV` + `Shader.from({ gl, resources })` with a `UniformGroup`). The shaders are imported with Vite's `?raw`; `BLUR_SAMPLES` is written into the blur shader's source.
    - `view`: the CRT mesh, to be added to the stage.
    - `resize(width, height)`: resizes both textures (the blur one to `BLUR_TEXTURE_HEIGHT`) and updates the size uniforms.
    - The blur mesh sits in its own `blurPass` container (never on the stage), because a container passed to `renderer.render()` is drawn as is: the mesh's scale must go on a child.
    - `render(scene, { background, center })`: renders `scene` into the scene texture cleared with `background` (`renderer.render({ container, target, clearColor })`), then (with the blur on) the blur mesh into the blur texture, with `center` (screen pixels, default the screen center) converted to 0–1. The stage render that PixiJS does after the ticker then draws `view`.
    - `destroy()`: destroys the meshes, shaders and both textures.
  - Every shader file starts with a comment explaining what the pass does and how, and comments each step, pointing to the matching section of `docs/crt-effect.md`.
- `src/game/GameEngine.js`:
  - `CRT_ENABLED = true` (`POST_PROCESSING_ENABLED` from Phase 39).
  - `app.init`: `preference: 'webgl'`; `resolution: Math.min(devicePixelRatio, CRT_SETTINGS.MAX_RESOLUTION)`.
  - `buildScene()`: a new `arena` container holds `playfield` (for the same reason: the root passed to `renderer.render()` is drawn as is, and `playfield` carries the layout's position and scale). With the effect on, `this.crt = new CrtEffect(this.app.renderer)` and only `this.crt.view` goes on the stage; the arena stays off it. With it off, the arena goes on the stage.
  - `renderArena()`: `this.crt?.render(this.arena, { background: this.backgroundColor, center: this.playfield.position })`, called at the end of `update()`. `playfield.position` is the core's screen position, so the streaks follow it during the last life zoom.
  - `updateBackground()`: with the effect on, the color goes to `crt.render()` and the renderer background stays black (shown outside the glass from Phase 38).
  - `onResize(width, height)` replaces `layout` as the renderer's `resize` listener: `layout()`, then `crt.resize()` and `renderArena()`. Resizing empties the textures, and PixiJS draws the stage right after a resize, even while paused. `layout()` stays free of it, since the last life zoom calls it every frame.
  - The delayed teardown in `destroy()` calls `this.crt?.destroy()` and `this.arena.destroy({ children: true })` (off the stage, `app.destroy()` doesn't reach it) before `app.destroy(…)`.
  - Pointer input: no change yet (no curvature in this phase). `playfield.toLocal()` works off the stage: its transform only depends on its own position and scale.
- New `docs/crt-effect.md` (the learning resource; started here, completed in Phase 38): what post-processing is, render textures and why the scene is drawn into one, full-screen quads vs filters, texture coordinates (0–1, centered −1…1, aspect correction), how a fragment shader runs once per pixel, the zoom blur step by step (the sampling line, why jitter beats more samples, why low resolution is fine), how the passes fit into PixiJS's frame, how to reuse the module elsewhere (a minimal example), and a tuning table for each constant.
- Docs: `AGENTS.md` (Documentation Map row for `docs/crt-effect.md`; the visual rules mention the CRT post-process), `docs/project-structure.md` (`src/effects/crt/` and its files), `docs/tech-stack.md` (a "Post-processing" row: custom GLSL shaders on PixiJS full-screen meshes, WebGL only).
- `GameScreen.jsx`, the HUD, the input modules: no change.

### Phase 38 — CRT layers & input mapping
- `crtSettings.js`, new starting values:
  - `CURVATURE = 0.08`: how much the corners are pushed out (0 = flat).
  - `CORNER_RADIUS = 0.03`: rounding of the glass's corners, as a share of the screen height.
  - `EDGE_SOFTNESS = 0.004`: width of the glass edge's fade to black, same unit.
  - `ABERRATION = 0.002`: red is read this share farther from the center at the corners, blue this share closer (about 2 px at the corners of a 1080p screen), growing from 0 at the center.
  - `SCANLINE_COUNT = 270`: lines per screen height, on every device (about 240p arcade; at least about 2.9 device pixels per line on a landscape phone at 2×, so they don't flicker).
  - `SCANLINE_INTENSITY = 0.3`: how dark the gap between lines gets.
  - `MASK_PITCH = 3`: width of one red-green-blue stripe group in device pixels (a whole number, so it lines up with the pixels and makes no moiré).
  - `MASK_INTENSITY = 0.12`.
  - `VIGNETTE = 0.3`: darkening at the corners.
  - `BRIGHTNESS = 1.2`: gain that makes up for the darkening.
- `src/effects/crt/curvature.js`: `warp(x, y, width, height, curvature)`, the curvature formula in JavaScript. A comment names `crt.frag.glsl`'s `warp()` as its twin.
- `crt.frag.glsl`, in this order:
  1. Center the pixel's coordinates (−1…1), measure `r²` in pixels (aspect-corrected, 1 at the corners), and bend: `p × (1 + uCurvature × r²)`.
  2. Outside −1…1 after bending, or outside the rounded corners: black, softened over `uEdgeSoftness`.
  3. Scene: red read at `p × (1 + uAberration × r²)`, green at `p`, blue at `p × (1 − uAberration × r²)`.
  4. Blur read at `p` and mixed (`uBlurMix`), only when `BLUR` is defined.
  5. Scanlines from the bent `y` (so they curve): a smooth `cos²` profile, not hard on/off lines. They fade out when a line would be thinner than 2 device pixels (small windows), instead of shimmering.
  6. Mask from `gl_FragCoord.x` (device pixels).
  7. Vignette, brightness gain, output with alpha 1.
- `CrtEffect.js`: one `UniformGroup` with every CRT uniform (plus `uBlurMix` only with the blur on), and `uAspect` updated on resize. `MASK_PITCH` is already in device pixels (`gl_FragCoord`). The scanline fade is computed in JavaScript on each resize (`scanlineFade()`: device pixels per line, smoothstep from 1.5 to 2.5) and applied to `uScanlineIntensity`, instead of per pixel. New `toScene(point)`: returns the scene point shown at a screen point (`warp()`), for input.
- `GameEngine.js`: `onPointerDown` / `onPointerMove` call `this.playfield.toLocal(this.scenePoint(event.global))`, where `scenePoint()` returns `this.crt?.toScene(global) ?? global`. The capture tap and paddle angles then follow what's on screen. Sticks: no change.
- `docs/crt-effect.md`: completed with curvature (the formula, why it preserves angles, why corners go black, why input needs the same formula and no inverse), chromatic aberration, scanlines (fixed count, the smooth profile, moiré and the thin-line fade), the phosphor mask (whole-pixel pitch), vignette and brightness, the order of the steps and why it matters, the performance budget, and the tuning table for the new constants.

### Phase 39 — Old TV setting
- The Settings screen gets an **OLD TV** switch that turns the CRT layers on and off; the zoom blur stays on either way (graphical-specs "CRT effect (game arena)", `SETTINGS MENU.png`, `navigation.md`). **Choices made with the user:** off by default, since the CRT layers' values still need tuning; the blur looks right and isn't part of the switch.
- `src/effects/crt/crtSettings.js`: `CRT_ENABLED = true`, the CRT layers' switch, like `BLUR_ENABLED`. The module stays game-agnostic: it doesn't know about the Settings screen.
- `crt.frag.glsl`: the CRT steps (1–3 and 5–7) are wrapped in `#ifdef CRT`. Without it, the pass reads the scene at the pixel's own UV and mixes the blur there (with neither, it copies the scene).
- `CrtEffect.js`: writes `#define CRT` when `CRT_ENABLED` is on; `toScene()` returns the point unchanged when it's off (flat screen, nothing to bend).
- New `src/game/oldTv.js`: `getOldTv()` / `setOldTv(on)`, persisted in `localStorage` (`bouncerback.oldTv`, `on` / `off`; missing or unavailable storage = off), like the high score.
- `src/App.jsx`: `oldTv` state (from `getOldTv`), `toggleOldTv()` saves and updates it; passed to the Settings screen and to the Game Screen.
- `src/screens/SettingsMenuScreen.jsx`: a `Button` below the SFX control, `OLD TV ON` / `OLD TV OFF`, toggling on click. The menu already stretches its items to the widest one, so it matches the volume controls' width. Controller navigation picks it up as any other menu button (spatial, from the SFX steps down to it and from it to BACK).
- `src/screens/GameScreen.jsx`: passes `{ oldTv }` to `GameEngine` (and lists it in the effect's dependencies; it can't change during a level).
- `src/game/GameEngine.js`: the master switch is renamed `POST_PROCESSING_ENABLED` (the module's `CRT_ENABLED` now means the CRT layers only). The constructor takes `{ oldTv = false }` and creates the effect with `{ CRT_ENABLED: oldTv }`.
- Docs: `docs/crt-effect.md` (the `CRT_ENABLED` setting and `#ifdef CRT`), `docs/project-structure.md` (`oldTv.js`).

### Phase 40 — Effects split
- **Why (choices made with the user):** the zoom blur's values lived in `crtSettings.js` and its mix in `crt.frag.glsl`. Each effect now owns its folder (settings, GLSL, JavaScript), so they're tidy and more effects can be added without touching the others. **No extra GPU time:** a first version chained the effects as separate full-screen passes with a texture in between (~0.3–0.8 ms more per effect on a mid-range phone); the user rejected the cost, so the effects stay in **one final pass**, as in Phases 37–38.
- **How: the final pass is composed from per-effect GLSL chunks.** Each effect provides a chunk defining `vec3 <name>(vec2 uv)`, which returns its image at `uv` and reads the previous image through `INPUT(uv)`. `PostProcessing` builds the final shader's source from a template (`postProcessing.frag.glsl`: `vec3 scene(vec2 uv)` reads the scene texture; `main()` calls `LAST(vUV)`), inserting the chunks in chain order with `#define INPUT <previous function>` before each (`scene` for the first) and `#define LAST <last function>` after them. The chain becomes nested function calls in one pass: no texture between effects. An effect can read its input anywhere and several times (the CRT's curvature and aberration), and the previous effects run at those points. Effects needing another resolution (the zoom blur's low-res blur) still run that part in `prepare()`, before the final pass; that pass reads the scene texture (`setScene()`).
- **Naming rules** (all chunks share one shader): an effect's uniforms and helper functions start with its name (`uCrtCurvature`, `crtWarp()`, `uZoomBlurMix`); chunks read the image only through `INPUT`. `PostProcessing` throws on two resources with the same name.
- New layout (see `docs/project-structure.md`):
  - `src/effects/PostProcessing.js` (was `crt/CrtEffect.js`): `new PostProcessing(renderer, effects, overrides)`. Owns the MSAA scene texture and the final pass (`view`, on the stage); merges the effects' `resources` into it; `render(scene, { background })` draws the scene and runs the effects' `prepare()`; `toScene()` asks the effects last first; `destroy()` destroys the effects too. An effect: `name`, `glsl`, `resources`, `resize()`, `toScene()`, `destroy()`, optional `setScene()` / `prepare()`.
  - `src/effects/postProcessing.frag.glsl` (new template), `postProcessingSettings.js` (`MAX_RESOLUTION`, moved out of `crtSettings.js`), `FullscreenPass.js` (the full-screen quad, used by the final pass and the zoom blur's own pass), `fullscreen.vert.glsl` (moved from `crt/`).
  - `src/effects/zoomBlur/`: `ZoomBlurEffect.js` (its own blur pass in `prepare()`; `center` property, set every frame), `zoomBlurSettings.js` (`TEXTURE_HEIGHT`, `SAMPLES`, `STRENGTH`, `MIX`, `JITTER`: the old `BLUR_*` values without the prefix, same values), `zoomBlur.frag.glsl` (moved from `crt/`, reads `uScene`), `zoomBlurMix.glsl` (its chunk).
  - `src/effects/crt/`: `CrtEffect.js` (new: uniforms, scanline fade, `toScene()`), `crtSettings.js` (the CRT values only, same values), `crt.glsl` (was `crt.frag.glsl`: now a chunk, `vec3 crt(vec2 uv)`, prefixed names, no `#ifdef BLUR` / `#ifdef CRT`, no blur mix; steps renumbered 1–6), `curvature.js` (unchanged but for the twin's name).
  - The `BLUR_ENABLED` and `CRT_ENABLED` settings are gone: an effect is on when it's in the chain.
- `src/game/GameEngine.js`: `ZOOM_BLUR_ENABLED = true`; `buildScene()` builds the chain (zoom blur if enabled, then `CrtEffect` if `oldTv`) and a `PostProcessing` with it; with no effect (or `POST_PROCESSING_ENABLED = false`) the arena goes on the stage. `renderArena()` sets `zoomBlur.center` to the core's screen position, then `post.render()`. `this.crt` becomes `this.post`.
- GPU cost: as in Phases 37–38. The final pass reads the blur at each of the CRT's three aberration points (6 reads per pixel instead of 4), so the aberration now also fringes the streaks, which matches a real CRT; that's the only visual change.
- `docs/crt-effect.md` becomes `docs/post-processing.md`, reorganized: the pipeline (including how the final pass is composed), one section per effect, and "Adding an effect". References updated in `AGENTS.md`, `project-structure.md`, `tech-stack.md`, `graphical-specs.md`.

### Phase 41 — How To Play screen
- Adds the `HOW TO` button and the How To Play screen (see "How To Play screen" in Decisions, `HOW TO PLAY.png`, `MAIN MENU.png`). Nothing else changes: the other screens, the transitions and the music stay as they are.
- `src/screens/HowToPlayScreen.jsx` (new): `<Screen variant="light" transparent className="how-to-play-screen">`, props `{ onBack }`.
  - Left column: the instructions as `<p>` elements, written in mixed case exactly as in `game-instructions.md`; `MOUSE` and `GAMEPAD` are their own paragraphs, uppercase. 24 px (`--font-hud`), line height 1, no border, left-aligned, with one blank line (24 px) between paragraphs.
  - Right column: `<HowToPlayDiagram />` with `<Button data-gamepad="back" onClick={onBack}>&lt;&lt;&lt; BACK</Button>` below it (so the controller's right face button works with no extra wiring). The button stays single-line.
  - The two columns and the button are direct children of `.screen`, or of one wrapper that is, so the screen transitions animate them without changes.
- `src/components/HowToPlayDiagram.jsx` (new): the inline SVG of `HOW TO PLAY example vector.svg`, with `fill`/`stroke` `#000` → `currentColor`, the bounding `<rect>` removed, `viewBox` cropped to the drawing, `aria-hidden="true"` and `draggable`-proof (no `<img>`). Sized with `--u`: the SVG's units are about 0.24 mockup pixels each (ring radius 1118.75 units = 269 px in the mockup), so its width is about 580 px at the reference size; measure it against the mockup when implementing.
- `src/screens/MainMenuScreen.jsx`: new prop `onHowTo`; `<Button onClick={onHowTo}>HOW TO</Button>` after SETTINGS.
- `src/App.jsx`: `SCREENS.HOW_TO = 'howTo'`; added to `MENU_BACKGROUND_SCREENS`; `onHowTo={() => navigate(SCREENS.HOW_TO)}` on the Main Menu; a `case SCREENS.HOW_TO` that renders `<HowToPlayScreen onBack={goToMainMenu} />`. The music effect needs no change: its default branch already plays the menu track.
- `src/index.css`:
  - Main Menu (derived from the mockup; check against it): with three buttons, PLAY's top goes from 538 to 443 px, SETTINGS is at 575 and HOW TO at 706 px, and the logo stays at 182 px. Keeping the logo + buttons group centered, that gives `.main-menu__logo { margin-bottom: calc(132 * var(--u)) }` (was 229) and `.main-menu-screen .menu { margin-bottom: calc(123 * var(--u)) }` (was 159). HOW TO ends at 774 px, clear of the credits at 900 px.
  - `/* How To Play */` block, in `calc(N * var(--u))`, measured on the mockup at 1920x1080: the text column starts at x = 202 and is about 710 px wide, which wraps at 38 characters (the font is monospaced; set the width in `ch` and check that every line breaks as in the mockup); its first line is at about y = 178 and the last ends near 946. The diagram's left edge is at x = 1083 and its top at about 170; the BACK button's top is at 903, centered under the ring (x = 1352). Safe-area padding must still apply on devices with notches. The mockup's BACK is 361 px wide; the shared `.button` has `min-width: 283`, so check whether the button's text width gives the same size.
  - Narrow screens (4:3, wide phones): `--u` follows the smaller dimension, so the two columns scale together; check that the text doesn't overlap the diagram.
- `docs/` (as part of the implementation): `navigation.md` (HOW TO button, How To Play screen with its Back button), `graphical-specs.md` (the background animation section says four screens; a new "How To Play screen" section; the single-line rule is for buttons only, instructions text is exempt), `project-structure.md` (new files, `game-instructions.md`, the SVG), `game-controller.md` (the right face button's back list), `implementation-status.md` (Phase 41).

### CRT on the menus (Phases 42–44)
Three phases, so each step can be compared with the menus' current look before the CRT changes it: Phases 42 and 43 move the background and the logo into PixiJS with no visible change; Phase 44 turns the effect on. See "CRT on the menus" in Decisions.

### Phase 42 — Menu background in PixiJS
- New `src/menu/menuSettings.js`: frozen `MENU_SETTINGS`, each value commented with its unit, effect on screen and range. This phase: `MAX_RESOLUTION` (cap on the device pixel ratio for the menu canvas and the off-screen Lottie canvas; lower than the arena's if the upload costs too much on phones).
- New `src/menu/MenuScene.js`, PixiJS only (no React):
  - `mount(container)`: `app.init({ resizeTo: container, preference: 'webgl', resolution: min(devicePixelRatio, MAX_RESOLUTION), background: --color-white-bg })`, same async guard as `GameEngine.mount()` (a `destroyed` flag, for React's double mount in development).
  - The animation: `lottie.loadAnimation({ renderer: 'canvas', loop: true, autoplay: false, animationData, rendererSettings: { context, clearCanvas: true, preserveAspectRatio: 'xMidYMid slice' } })` from `lottie-web/build/player/esm/lottie_canvas.min.js` (expressions included), drawing into an off-screen canvas sized to the screen × resolution. That canvas is a `Texture.from(canvas)` sprite filling the screen.
  - Upload only on change: Lottie's `enterFrame` sets a dirty flag; the PixiJS ticker calls `texture.source.update()` when it's set. Lottie keeps its own frame loop, so the start on the menu track and the loop segment are unchanged (at most one frame between Lottie drawing and the upload).
  - `play()`: `playSegments([0, LOOP_END_FRAME], true)` (the constant moves here from `MenuBackground.jsx`).
  - Resize: the off-screen canvas and Lottie (`animation.resize()`) follow the screen, then the sprite.
  - `destroy()`: `animation.destroy()`, ticker stopped, then `GameEngine`'s delayed teardown (two frames, then the delay) before `app.destroy(true, { children: true, texture: true })`, so losing the WebGL context never flashes the canvas white.
- `src/components/MenuBackground.jsx`: creates and mounts a `MenuScene` in its container; keeps the "wait for the menu track" logic, which now calls `scene.play()`; destroys it on unmount. The container keeps `.menu-background` (absolute, `#D8D8D8` background, so nothing flashes before PixiJS's first frame) and gets `touch-action: none` (AGENTS rule 4); `.menu-background svg` goes.
- Docs: `docs/project-structure.md` (`src/menu/` and its files), `docs/tech-stack.md` (the menu background is drawn by PixiJS from Lottie's canvas renderer), graphical-specs "Menu background animation" (how it's drawn, no change to how it looks).

### Phase 43 — Logo in the menu scene
- New `src/menu/logoPieces.js`: the logo's path data, moved from `Logo.jsx`, one entry per piece in the same grouping (each letter, each of the E's three bars, the O's ring and dot as one piece), with the `viewBox` size.
- New `src/menu/MenuLogo.js`, a PixiJS `Container`:
  - One `Graphics` per piece, filled white and colored with `tint`. Each subpath starts with an absolute `M`; one inside an odd number of others (by bounds) is cut as a hole, the rest are filled, outermost first (the O's dot is filled inside its ring's hole). *(Planned with `Graphics.svg()`; changed because its hole detection measures relative path commands wrongly: the O and a B came out solid and the A as just its counter.)*
  - `setRect({ x, y, width, height })`: scales and places the logo in the box measured in the DOM.
  - Blink, moved from `Logo.jsx` (same rules and constants: 0.5–3.5 s apart, never the same piece twice in a row, never two at once): the piece turns white at once, then blends back to the logo's **current** color in 0.15 s, so during the screen-out it ends on the tint. Runs on the ticker; stops while hidden.
  - `setState(state)`, with `hidden`, `in`, `shown` and `out`: `in` fades in over 0.5 s; `out` fades out over 1 s while the color blends from black to transition dark yellow (0.5 → 0.75 s) then transition dark red (0.75 → 1 s), and shakes 2 px up then down (in units of the 1080 px reference: `rect.width / 1518`) from 0.875 s. Linear, as the CSS. A state that arrives before `mount()` has finished is applied when it does.
- `MenuScene.js`: adds the logo above the background sprite; `setLogo(state)` and `setLogoRect(rect)` pass through to it.
- `src/components/Logo.jsx`: becomes the invisible box: `.main-menu__logo` with `visibility: hidden` (it still takes part in the layout and in the CSS transitions, unseen), `role="img"`, `aria-label="BOUNCERBACK"`. It measures its box (`getBoundingClientRect()` relative to the transition root) on mount and on window resize, and reports it with an `onRect` prop. The blink code and `.logo__piece--blink` / `@keyframes logo-blink` go.
- `src/App.jsx`: `logoRect` state (set by the Main Menu's `Logo`), and the logo's state worked out from the screen and the transition: `hidden` unless the screen is the Main Menu; then `out` / `in` while those transitions run, `shown` otherwise. Both go to `MenuBackground` (which calls the scene). Low frequency: they change on screen changes and resizes only.
- `src/index.css`: the transition keyframes and the logo constants in `MenuLogo.js` name each other in comments.
- Docs: graphical-specs "Game logo" (drawn by PixiJS from the same vector paths, one shape per piece, instead of inline SVG; same look and behavior), `docs/project-structure.md`, `AGENTS.md` rule 1 (the menu background and the Main Menu logo are PixiJS's; the rest of the menus stays React's).

### Phase 44 — CRT on the menus
- `src/effects/crt/crtSettings.js`: new `EDGE_COLOR` (color outside the glass, as a hex number; black by default). `CrtEffect.js`: `uCrtEdgeColor` (`vec3`, from the hex). `crt.glsl`: outside the glass it returns `uCrtEdgeColor`, and the edge fades with `mix(uCrtEdgeColor, color, inside)` instead of `color * inside` (the same result with black). The arena doesn't override it: no visible change in the game.
- `src/menu/menuSettings.js`: `MENU_CRT_OVERRIDES`, the CRT values that differ on the menus (brightness, vignette), tuned by eye so the background stays `#D8D8D8`-ish and its light-grey and white lines stay distinct.
- `MenuScene.js`: `oldTv` constructor option and `setOldTv(on)`, built like `GameEngine.buildPostProcessing()`. On: a scene container (background sprite + logo) kept off the stage, rendered each tick through `new PostProcessing(renderer, [new CrtEffect(renderer, MENU_CRT_OVERRIDES)])` with `background: --color-white-bg`, `post.view` on the stage, `post.resize()` and a render on resize. Off: the scene container on the stage, as in Phases 42–43. The ticker renders every frame while on (the logo and the animation both move).
- `MenuBackground.jsx` / `App.jsx`: `oldTv` passed down; a change calls `scene.setOldTv()`, so the Settings screen's switch shows its effect at once.
- No input mapping: nothing in the menu scene is interactive (the buttons are DOM, flat, on top).
- Docs: graphical-specs "CRT effect (game arena)" becomes "CRT effect" (the arena, plus the menu background and the Main Menu logo on the four menu-background screens; buttons, texts and the How To Play drawing stay flat; the glass-edge color) and its OLD TV wording; `AGENTS.md` visual rules (the CRT also on the menus when OLD TV is on); `docs/post-processing.md` (`EDGE_COLOR` in the CRT section and tuning table; the menu scene as a second user of the pipeline, with its overrides); `docs/navigation.md` (the Settings screen's OLD TV switch: the arena and the menu screens).

### Phase 45 — Mobile back button
- Makes the Android system back button (and gesture) follow "Mobile back button" in `docs/navigation.md`. iOS has no such button. Nothing else changes.
- Why code is needed: once a `backButton` listener is registered, Capacitor drops its default handling (leaving the app), so the listener decides every case, including Intro and Main Menu.
- `src/native.js`: new `onBackButton(handler)`. On native it registers `App.addListener('backButton', handler)` and returns a cleanup that removes the listener; in the browser it does nothing and returns a no-op cleanup. Also exports `exitApp()` (`App.exitApp()`).
- `src/App.jsx`: one `useEffect` registers `onBackButton` once (the handler is a `useEffectEvent`, so it always sees the current screen and transition without re-registering). The handler:
  - does nothing while `transition` is set (like taps);
  - Intro and Main Menu: `exitApp()`;
  - Level Select, Settings, How To Play, Game Over and You Win!: `goToMainMenu()`;
  - Game: calls the back handler the game screen has registered (a ref, `gameBackRef`).
- `src/screens/GameScreen.jsx`: new prop `backRef`. On mount it sets `backRef.current` to a function that calls `engine.resume()` if the game is paused and `engine.pause()` otherwise; on unmount it clears it. `GameEngine.pause()` already returns early outside `STATE.PLAYING` (start delay, core collapse, Game Over delay) and after `leave()`, so back does nothing there. `resume()` already ignores a leaving engine. No engine change. The pause state stays in the engine and `GameScreen`, so React still reads no frame-by-frame state (rule 1).
- The controller needs no change: its right face button presses `<<< BACK` / `<<< RESUME`, which does the same as the back button.
- Docs (as part of the implementation): `docs/implementation-status.md` (Phase 45), `docs/project-structure.md` (only if `native.js`'s description needs it), `docs/mobile-build.md` (how to test it: `adb shell input keyevent KEYCODE_BACK`).

### Phase 46 — Capture burst
- A second animation plays together with the atom's pull-in when the player captures an atom (see "Capture burst" in `docs/graphical-specs.md`): a ring grows from the center behind everything, in the captured atom's color, and fades out. Purely visual: no score, SFX or capture-rule change. Its numbers are constants at the top of `CaptureCircle.js`, which are the source of truth; the values here are the current ones, as examples.
- New `src/game/entities/CaptureCircle.js`: one instance per capture, so several captures close in time overlap and none interrupts another (unlike `AtomPulse` and `PaddleFlash`, which are one per atom / paddle and restart). It has its own `Graphics` view at the playfield's origin and a timer. The constructor takes the color, a snapshot of the atom's `color` at the moment of capture (later color changes don't matter).
  - Opacity is animated on `view.alpha` (a color fade was considered and dropped: it isn't cheaper in PixiJS, it would have to follow the background color, and overlapping circles would cover each other instead of blending).
  - The geometry is drawn only when the radius changes, never scaled (scaling would thicken the stroke), like `AtomEmitter.draw()`: `clear().circle(0, 0, radius).stroke({ width: CORE_RADIUS, color })`, so the stroke keeps the core's radius as its width at every size. It is drawn once at radius 0 in the constructor and stays untouched through the fade-in; it is redrawn each frame only during the growth. At most about three circles are alive at once, so this costs next to nothing.
  - Phase 1, 0 to `FADE_IN_TIME` (0.1 s): radius 0 (no redraw), alpha rises linearly from 0 to `PEAK_ALPHA` (0.5).
  - Phase 2, `FADE_IN_TIME` to `DURATION` (0.5 s, the same as the atom's pull-in, so it ends as the atom reaches the core): with `p` the progress through this phase, radius is `MAX_RADIUS_FACTOR` (1.25) × `RING_RADIUS` × `easeOutQuad(p)`, and alpha falls linearly from `PEAK_ALPHA` to 0.
  - `update(dt)` returns `false` once `DURATION` has passed. Imports `CORE_RADIUS` and `RING_RADIUS` from the entity files, like `PaddleFlash` does, taking care with circular imports (read the constants only inside methods if needed).
- `src/game/GameEngine.js`:
  - `buildScene()`: a `captureCircleLayer` container added first to `playfield`, so the circles are behind every gameplay element (the ring, paddles and their echoes, core, pulses and atoms): `captureCircleLayer, ring.view, flashLayer, paddleLayer, emitter.view, pulseLayer, atomLayer`. The ring and the core are outlines with no fill, so the burst shows through them.
  - A `captureCircles` array, empty at construction.
  - `captureAtCore()`: right after `target.startCapture()`, create a `CaptureCircle` with `target.color`, add its view to the layer and the circle to the array.
  - `update()`: tick every circle next to the paddle flashes, before the state `switch`, so they run in every state (a capture just before the timer ends still finishes during the core collapse). A finished circle leaves the array and its view is destroyed (`view.destroy()`), so nothing piles up in the scene. Pause freezes them, since everything runs on `app.ticker`. No state goes to React (rule 1).
  - Try Again and unmount need nothing extra: Try Again builds a new engine, and `arena.destroy({ children: true })` takes any leftover circle with it.
- Notes: a 25 px stroke on a radius-0 circle is a disc of about half that radius, and the outer edge at the end is about `1.25 × RING_RADIUS` plus half the stroke. Both are accepted. The post-processing (zoom blur, bloom, CRT) applies as with everything in the arena.
- Docs (as part of the implementation): `docs/graphical-specs.md` ("Capture burst" under "Visual feedback"; the "Capture" bullet points to it), `docs/project-structure.md` (`CaptureCircle.js`), `docs/implementation-status.md` (Phase 46).

### Phase 47 — Gameplay tips
- A level can show a tip before it starts (see "Gameplay tips" in `docs/graphical-specs.md` and the GAMEPLAY TIPS mockup; the rule is in `docs/game-rules.md`): the tip's lines and a READY button over the Game Screen, with the HUD already visible and an empty arena. READY fades them out, then the level starts as usual (start animation and 3-second start delay). Levels without a tip start straight away. This phase had no written plan: it was designed in the GAMEPLAY TIPS mockup and specified in those two docs, and this section was written afterwards from what was built.
- `docs/level-file-schema.json`: an optional `tip`, an array of strings, one item per line.
- `src/game/levelLoader.js`: `loadLevel` exposes `tip`, `null` when the level file has none.
- `src/game/GameEngine.js`: a new `WAITING` state, before `STARTING`. The constructor takes a `waitForBegin` option and starts in `WAITING` when it is true; nothing is drawn or updated in that state. `begin()` moves it to `STARTING`, so the ring and core start animation and the start delay only run from READY.
- New `src/screens/GameplayTips.jsx`: an `Overlay` with the tip's lines and a READY `Button`. READY disables the button and plays the screen-out keyframes on the content (it isn't a screen change, so `App` isn't involved); the overlay calls `onReady` when the `screen-out` animation ends. It stops that `animationend` event from bubbling, since the animation's name is also `App`'s screen-change signal.
- `src/screens/GameScreen.jsx`: when the level has a tip, it creates the engine with `waitForBegin` and shows `GameplayTips`; `onReady` hides it and calls `engine.begin()`.
- `src/index.css`: the `.gameplay-tips` layout from the mockup at the 1080px-tall reference (the tip's top edge 359px from the top, 54px between the tip and READY, menu font size, mixed case with `text-transform: none`); `.gameplay-tips--out` reuses the screen-out, shake and tint animations.
- `src/levels/level2.json`: the capture tip, the first one. (Levels 3 and 4 got tips later, for their own mechanics.)
- Docs: `docs/game-rules.md`, `docs/graphical-specs.md` ("Gameplay tips"), `docs/level-file-schema.json`, `docs/implementation-status.md` (Phase 47).


### Additional game mechanics (Phases 48 onward)
A larger task, done in steps: bouncing atoms back with paddles is the only core mechanic, and every other mechanic becomes an additional one, chosen per level in `additionalGameMechanics` (see "Additional game mechanics" in `docs/game-rules.md`). Phase 48 is the first step: the infrastructure (the list of names, validation and the flag the engine reads) plus the first mechanic, `atom capture`. The other two names, `supercharged atom` and `charged atom hold`, get their own phases once they are defined (Phase 49 is `charged atom hold`, Phase 50 is `supercharged atom`). Mechanics never change while a level is played.

### Phase 48 — Additional mechanics infrastructure & atom capture
- Makes the charge-and-capture mechanic an additional one, under the name `atom capture`, and sets up the list of additional mechanics (see "Additional game mechanics" in `docs/game-rules.md`). Without the mechanic, atoms don't get a charge on a bounce, so they stay white at charge 1 and can't be captured. Bounces still reverse the atom and score `10 × level`; containment still scores `200 × level` per atom.
- New `src/game/additionalMechanics.js`: a frozen enum constant `ADDITIONAL_MECHANICS` with, in this order, `ATOM_CAPTURE: 'atom capture'`, `SUPERCHARGED_ATOM: 'supercharged atom'` and `CHARGED_ATOM_HOLD: 'charged atom hold'`. Only the first one has behavior; the other two are reserved names.
- `docs/level-file-schema.json`: `additionalGameMechanics.items` gets an `enum` with the same three strings, and its description lists them.
- `src/game/levelLoader.js`: `checkSchema` learns `enum`, so an unknown name makes the level invalid. `loadLevel` exposes `atomCapture` (a boolean: the array includes `ADDITIONAL_MECHANICS.ATOM_CAPTURE`) and freezes `additionalGameMechanics`. Both are computed once, when the level is loaded, and never written again: the mechanics can't change during a level. The engine reads the boolean and never compares names. A check that the schema's enum and the constant hold the same names keeps them from drifting.
- `src/levels/`: `level1.json` stays `[]`; `level2.json` to `level5.json` get `["atom capture"]`.
- `src/game/entities/Atom.js`: `bounce(contact, charges)` reverses the atom always, and adds a charge and starts the color transition only when `charges` is true.
- `src/game/GameEngine.js`: `checkContact()` passes `this.level.atomCapture`; `isCapturable()` returns false when it is off. That one check covers `captureAtCore()`, the capture windows pulses (`pulseCapturableAtoms()`) and the press on the core in `onPointerDown`. `handleGamepad()` needs no change: with nothing capturable, `captureAtCore()` finds no target and plays no sound.
- Docs (as part of the implementation): `docs/game-rules.md`, `docs/graphical-specs.md`, `docs/game-controller.md`, `docs/audio-map.md`, `docs/implementation-status.md` (Phase 48). `docs/game-instructions.md` (How To Play) is not touched; it is updated by hand.

### Phase 49 — Charged atom hold
- Adds the behavior of `charged atom hold` (see "Charged atom hold" in `docs/game-rules.md`): pressing a capture input while a charged atom crosses the core holds it; it stops, shakes and scores while held; releasing captures it as usual.
- New `src/game/chargedAtomHoldSettings.js`: `POINTS_PER_SECOND` (initially 60) and `SCORE_STEP` (initially 1), with comments saying what each does. The only place that holds the values; the docs never restate them.
- `src/game/levelLoader.js`: `loadLevel` exposes `chargedAtomHold` (boolean, computed once like `atomCapture`). The check that the schema's enum and the constant hold the same names stays. The "reserved" comment in `additionalMechanics.js` is updated.
- `src/levels/`: `level3.json`, `level4.json` and `level5.json` get `"charged atom hold"` after `"atom capture"`. `level3.json` already has the tip that explains it.
- `src/game/entities/Atom.js`: new state `HELD`. `startHold()` freezes the atom and hides its pulse; `render` loops the escape shake pattern (same cycle time and distance, no limit, no tint) while held; `startCapture()` works from `HELD` and ends the shake.
- `src/game/GameEngine.js`: `held`, the one atom being held (with the input that holds it and its unpaid points). The press (`onPointerDown`, and the capture buttons' press in `handleGamepad`) holds the nearest capturable atom; the release captures that atom through a `captureAtom(atom)` split from `captureAtCore()`. While an atom is held, other presses hold nothing. Each frame adds `POINTS_PER_SECOND × dt` to the held atom's earnings and calls `addScore` for every whole `SCORE_STEP` reached. Whatever is left is paid, rounded, whenever the hold ends. `pause()` ends the hold and the atom is captured on resume; the core collapse and the last life lost end it without a capture. Levels without the mechanic keep the capture-on-release behavior (including for controller buttons).
- Docs (as part of the implementation): `docs/game-rules.md`, `docs/graphical-specs.md`, `docs/game-controller.md`, `docs/audio-map.md`, `docs/project-structure.md`, `docs/implementation-status.md` (Phase 49). `docs/game-instructions.md` (How To Play) is not touched; it is updated by hand.

### Phase 50 — Supercharged atom
- Adds the behavior of `supercharged atom` (see "Supercharged atom" in `docs/game-rules.md`): halfway through the level one extra atom is generated, at double the speed of the others, with twenty charges (twice the limit of the other atoms) and its own color, supercharged purple.
- `src/game/levelLoader.js`: `loadLevel` exposes `superchargedAtom` (boolean, computed once like the other two flags). The "reserved" comment in `additionalMechanics.js` is removed.
- `src/game/entities/Atom.js`: new constants `SUPERCHARGED_SPEED_FACTOR` (initially 2) and `SUPERCHARGED_CHARGE` (initially 20), and `ATOM_COLORS.SUPERCHARGED` (`0xBB00FF`, "Supercharged purple" in `docs/graphical-specs.md`); they are the only places that hold those values. `spawn(angle, supercharged = false)` sets a new `supercharged` property on the atom, and everything that differs is derived from it: `charge` starts at `SUPERCHARGED_CHARGE` instead of 1, the color (with its transition endpoints and tint) starts at purple with no transition, and a `speedFactor` getter returns `SUPERCHARGED_SPEED_FACTOR` or 1. `bounce` reverses the atom and returns early when `supercharged` is set, just as it does without the `atom capture` mechanic: this way the atom keeps its 20 charges (the `Math.min(MAX_CHARGE, …)` cap would otherwise drop it to 10 on its first bounce) and its purple. The score formulas already take the atom's `charge`, so they need no change.
- `src/game/GameEngine.js`: a `superchargedSpawned` flag, reset with the rest of the level state. `updatePlaying` generates the atom once, when `this.time` reaches half of `level.timerTenths` (in seconds), through `spawnAtom(supercharged)`, which plays `launch`. Every use of the global `atomSpeed` per atom becomes `atomSpeed * atom.speedFactor`: the main move loop, the escape step (`updateEscapingAtom` and `updateVanishingAtoms`), the last life escape and `startCollapse`. Contact detection needs no change: `Atom.bounce` already corrects any overshoot. Without `atom capture` the atom keeps charge 20 for the score, and `isCapturable()` (which depends on `atomCapture`) keeps it uncapturable.
- `src/levels/`: `level4.json` and `level5.json` get `"supercharged atom"` after `"atom capture"`. The schema already lists the name.
- Docs (as part of the implementation): `docs/game-rules.md`, `docs/graphical-specs.md` and `docs/audio-map.md` (written together with this plan), `docs/implementation-status.md` (Phase 50 ticked once the code is done). `docs/game-instructions.md` (How To Play) is not touched; it is updated by hand.

### Phase 51 — Hold sound effects
- Two new sound effects (see `docs/audio-map.md`), `hold_trigger.flac` and `hold_loop.flac`, already in `assets/audio/`. The supercharged atom keeps using `launch` and `capture`: its own sounds are not ready, and may get a phase of their own (its launch sound came in Phase 52). Holding an atom was silent until now. Howler can't read loop regions from a WAV/FLAC file, so a hold is two sounds: the one-shot trigger and a loop that is a whole file trimmed to loop. Both are the same for standard and supercharged atoms.
- `src/audio/soundManager.js`: the `import.meta.glob` for effects takes `*.{mp3,wav,flac}`. New `startLoopSfx(name)` plays the effect with `loop(true, id)`, fades it in from 0 over `STEAL_FADE_MS` (15 ms) and returns the voice id; it is tracked in `liveVoices`, so pausing the game pauses it like any other effect. New `stopLoopSfx(id)` fades the voice out and stops it through the existing `stealVoice`, with the same `STEAL_FADE_MS`: no new constant.
- `src/game/GameEngine.js`: `holdNearest(input)` plays `hold_trigger` and starts `hold_loop` through `startLoopSfx`, both at the press, and keeps the loop's voice id in `held`. Every place a hold ends stops the loop: release (`finishHold`), `pause()`, the core collapse and the last life lost.
- Docs (as part of the implementation): `docs/audio-map.md` and `docs/game-rules.md` (written together with this plan), `docs/implementation-status.md` (Phase 51 ticked once the code is done). `docs/game-instructions.md` (How To Play) is not touched; it is updated by hand.

### Phase 52 — Supercharged launch sound
- A new sound effect (see `docs/audio-map.md`), `launch_super.flac`, already in `assets/audio/`. It is the launch sound of the supercharged atom and **replaces** `launch` for that atom: the two never play together. `capture` is still shared for now.
- `src/game/GameEngine.js`: `spawnAtom(supercharged)` plays `launch_super` when the atom is supercharged and `launch` otherwise. Nothing else changes: the supercharged atom is only spawned halfway through the level, and `soundManager.js` already loads every effect in `assets/audio/` by file name (FLAC included since Phase 51).
- Docs (as part of the implementation): `docs/audio-map.md` and `docs/game-rules.md` (written together with this plan), `docs/implementation-status.md` (Phase 52 ticked once the code is done). `docs/game-instructions.md` (How To Play) is not touched.

### Phase 53 — Konami Code
- A reliable way for testers to unlock every level without code or developer tools, the same on the web and on the native apps (see "Level unlocking" in `docs/info-for-testers.md`). It assumes a game controller is at hand.
- **The code:** up, up, down, down, left, right, left, right on the d-pad. The classic code ends in B A, but in the menus the right face button goes back and the bottom face button activates the selection, so entering them would leave Level Select or start a level; decided with the user to drop them. The d-pad keeps moving the selection while the code is entered, which is harmless.
- **Only on Level Select**, where its effect shows at once. **A toggle:** entered with some levels locked, it unlocks every tier and keeps the beaten levels; entered with every level unlocked (by the code or by playing), it resets the progress to a fresh install's (only tier 0 unlocked, no beaten levels). The high score and the settings are not touched. No sound or other feedback: the level names showing, or turning to dashes, is enough.
- **In every build**, store releases included (decided with the user: a player who knows the code deserves the levels). A development-only switch wouldn't have worked anyway: the Android and iOS test builds are production `vite build`s.
- New `src/input/konamiCode.js`: `KonamiCode`, no DOM or React. `press(button)` keeps the last eight d-pad presses and returns true when they spell the code (then starts over); comparing the latest presses, instead of counting steps, lets an extra press restart it in the middle (up up up down down…). `reset()` clears it.
- `src/input/menuNavigation.js`: `startMenuNavigation(root, { onKonamiCode })`. Each frame, after the transition check (presses during a transition don't count), and only while the screen shown is marked `data-konami-code`, the d-pad presses go to the detector; any other button press or a stick push resets it, and so does a new menu. Since a reset can disable the selected level button, a disabled selected button is deselected and the first button selected instead.
- `src/screens/LevelSelectionMenuScreen.jsx`: the `Screen` gets `data-konami-code` (`Screen` already passes extra props to its element).
- `src/game/levelProgress.js`: `toggleAllLevelsUnlocked()` saves the new progress and returns it, like `registerLevelWin`. `src/App.jsx` passes `onKonamiCode: () => setLevelProgress(toggleAllLevelsUnlocked())`, so Level Select re-renders from React state as after a win.
- Docs (as part of the implementation): `docs/game-controller.md` (Menus, code map), `docs/game-rules.md` (Level unlocking), `docs/info-for-testers.md` (the code becomes the recommended method; the developer tools stay as the fallback), `docs/implementation-status.md` (Phase 53).

### Phase 54 — Gamepad indicator on the Main Menu

**Why.** The menus and the game can be played with a controller, but nothing tells the player so. The Main Menu now shows whether a controller is detected (MAIN MENU and MAIN MENU - gamepad not detected mockups).

**The component: `src/components/GamepadIndicator.jsx`** (React, menus' HTML layer)

- It shows one line of text with a controller drawing below it. It has two states: `gamepadDetected` true shows "Gamepad detected" with `assets/images/gamepad_detected.svg`, and false shows "You can use a gamepad" with `assets/images/gamepad_not_detected.svg` (the outline with a `?`). The false text is a hint, not a warning: once the player presses any button on a controller (any menu interaction does), the indicator switches to the detected state.
- **Live state.** `useState(hasGamepad)` sets the starting state, and `useEffect(() => watchGamepads(setGamepadDetected), [])` keeps it current (both from `src/input/gamepad.js`; the unsubscribe it returns is the cleanup). It switches as soon as the browser reports a controller connecting or disconnecting. This is a low-frequency event, so React state is fine (rule 2). No polling.
  - Browsers only expose a controller after one of its buttons is pressed on the page. A controller that is plugged in but untouched shows "You can use a gamepad" until its first button press, then switches. Only `standard`-mapping controllers count (the same rule as menu navigation), so a controller the game can't use is never "detected".
- **Drawing.** The two SVGs become inline SVG in JSX (not `<img>`), drawn in `currentColor` like `HowToPlayDiagram.jsx`, so they follow the screen's foreground color and the screen transitions' tint. The source art's black `fill` and `stroke` become `currentColor`, and Affinity's metadata is dropped. Both share the outline and the L1/R1 bumpers, so these are written once and only the inner details change (sticks, d-pad and face buttons, or the `?`).
  - The `viewBox` is cropped from `0 0 1000 1000` to the drawing's own bounds (about `91 199 818 569`, to be checked against the paths). The element's box is then the drawing itself, and the 350px offset and the vertical alignment apply to the visible lines, as in the mockup.
- **Text.** It's 24px (`TextBox size="hud"`), with no border, in sentence case exactly as written above (`text-transform: none`). It's a non-interactive informative text, like the How To Play instructions and the credits. It's one line, horizontally centered over the drawing; it's wider than the drawing and overflows it equally on both sides. Its bottom is about 27px above the drawing's top (about 548 → 575 in the mockup; to be confirmed against the mockup when it's built).
- The drawing is `aria-hidden`; the text is what screen readers read.
- **Not on mobile devices.** The component renders nothing on phones and tablets: in the native apps (`isNative` from `src/native.js`) and in mobile browsers. Mobile browsers are detected by a touch-only primary input, `matchMedia('(hover: none) and (pointer: coarse)')`. This is read once, when the component mounts. A touch-screen laptop still shows the indicator, because its primary input is the mouse or trackpad.

**On the Main Menu: `MainMenuScreen.jsx`, `index.css`**

- Placed inside the menu's `<nav>`, after the buttons, as an absolutely positioned element. `.main-menu-screen .menu` gets `position: relative`. The `<nav>` is horizontally centered on the screen, so its 50% is the screen's center, and its bottom is the HOW TO button's bottom.
- **Horizontal:** the drawing's left edge is at `left: calc(50% + 350 * var(--u))`.
- **Vertical:** the drawing runs from the SETTINGS button's top to the HOW TO button's bottom: `bottom: 0` and `top:` one button height plus one gap (`calc(2 * var(--font-menu) + 2 * var(--border-width) + 64 * var(--u))`: a button is 1em of text plus 0.5em of padding top and bottom, plus its borders). The drawing's height fills that span, and its width follows from the `viewBox`'s aspect ratio. The text sits above the drawing, positioned absolutely so it doesn't push the drawing down.
- Positioned with `left` / `top` / `bottom`, not with a `transform`: the screen-out's shake animates `transform` on the screen's children. Being inside the `<nav>`, it fades, tints and shakes with the buttons in the screen transitions, like the other elements.
- It has no buttons, so controller menu navigation never selects it, and it catches no taps.
- The logo, the buttons and the credits don't move.

**Docs**

- `docs/graphical-specs.md`: a new "Main Menu gamepad indicator" section (texts, sizes, position, the two drawings, live switching, not shown on mobile devices, part of the screen transitions). Also, in "Text and menus", add it to the mixed-case texts and to the 24px texts.
- `AGENTS.md`, "Visual & Style Rules": add the indicator to the mixed-case exceptions and to the 24px sizes.
- `docs/game-controller.md`: one line under "How controllers are read" (the indicator uses `hasGamepad` / `watchGamepads`, and the first press exposes a controller), and the component in its code map.
- `docs/project-structure.md`: add `GamepadIndicator.jsx` under `src/components/`.

### Phase 55 — Blinking buttons: ENTER BOUNCERBACK and pending levels

**Why.** Players unlock tiers by beating every level of the current one, but Level Select doesn't show which levels of a tier are already beaten. The name of an unlocked level that still needs beating now blinks. Decided with the user, after rejecting lowercase names (it breaks the uppercase rule), a filled / empty dot next to the name (no room beside the longest names, such as CHRONOSAEDR0N) and an underline on beaten levels (cluttered once most levels are beaten). Blinking marks the pending levels, which are always few: few levels are unlocked early on, and few are left late in the game. It's also an early arcade cue (the blinking 1UP).

The Intro's `ENTER BOUNCERBACK` button blinks too. It's the player's first click, so it teaches the cue from the start: a blinking button is the one to press next. Level Select then uses the same cue without explaining it.

**The blink** (the same everywhere)

- Only the button's text blinks: visible for 1 s, invisible for 1 s, with no fade (a hard on/off). It starts visible.
- The button's border, its size, the game controller's double border and the pressed look stay as they are, so nothing moves.
- Every blinking text on a screen is in sync, also when one starts blinking while the screen is shown (on Level Select, after the Konami Code's reset, see `docs/info-for-testers.md`).
- It keeps blinking while the button is selected with the game controller, and while a controller button or the mouse is held on it (the pressed look: inverted colors, with the text blinking in the inverted color).
- **On activation it stops:** when the button is activated (click, tap, or the controller's release, see Phase 35), its text becomes steadily visible and stays so through the screen-out, so the choice is readable as it fades out. Nothing is saved. Other blinking buttons keep blinking during the screen-out.

**Where it's used**

- **Intro:** `ENTER BOUNCERBACK` blinks from the screen-in on. The note above it ("Grab your best headphones first ;)") stays steady. The controller can't select this button (unchanged), so only the mouse and touch apply.
- **Level Select**, where a level button has three states:
  - Locked: `------------`, steady (unchanged).
  - Unlocked and not beaten (pending): the name blinks.
  - Beaten: the name is steady.
  - A pending level activated and then lost blinks again the next time Level Select is shown.
- No other button blinks.

**Implementation** (React / CSS only: menus' HTML layer; no PixiJS, no per-frame state)

- `src/components/Button.jsx`: a new `blinking` prop. The children always go in a `<span className="button__label">`, so the DOM never changes; `blinking` only adds `button__label--blinking` to it.
- `src/index.css`:
  - One shared clock per menu, so every blinking text stays in sync: a registered custom property `--blink` (`@property`, `<number>`, inherited, initial value 1), animated on `.menu__items` with `@keyframes blink` (1 for the first half, 0 for the second), 2 s, `step-end`, infinite.
  - `.button__label--blinking { opacity: var(--blink); }`. A button that starts blinking later reads the same clock, so it's in phase at once. Using `opacity`, not `visibility` or `display`, keeps the box and the layout fixed, and screen readers always read the text.
  - The clock is on `.menu__items`, not on `.screen` or its direct children: those get the screen transitions' `animation` (screen-out, shake, tint, screen-in), which would replace it. The texts still fade, tint and shake with their buttons as before. Both the Intro button and the level buttons are inside a `Menu`'s `.menu__items`; BACK is in `.menu__footer` and never blinks.
  - No new constants file: the 1 s / 1 s timing is in the CSS keyframes, like the screen transitions.
- `src/screens/IntroScreen.jsx`: `useState` for "activated", set in the button's `onClick` before `onEnter()`; the button gets `blinking={!activated}`.
- `src/screens/LevelSelectionMenuScreen.jsx`:
  - A level is pending when it's unlocked and its number isn't in `levelProgress.beatenLevels` (already passed in from `App.jsx`; `src/game/levelProgress.js` doesn't change).
  - `useState` for the activated level's number, set in the button's `onClick` before `onSelectLevel(level)`. The button gets `blinking={pending && level.number !== activatedLevel}`.
- Both are single, low-frequency changes (rule 2). A second activation can't happen: taps and controller presses are ignored during the screen-out.

**Docs** (as part of the implementation)

- `docs/graphical-specs.md`: a new "Blinking buttons" section (the blink, its timing, sync, the controller selection and pressed look, the steady text on activation, and where it's used), referenced from "Intro screen note" (the button blinks, the note doesn't) and from "Level Select" (the three states).
- `docs/game-rules.md`, "Level unlocking": one line saying Level Select shows the levels still to beat by blinking their name (see `graphical-specs.md`).
- `docs/design-decisions.md`, "Layout & UI": the decision and the rejected options (lowercase, dot, underline) with their reasons; why ENTER BOUNCERBACK blinks too; why How To Play doesn't mention it and why there's no reduced-motion fallback.
- `docs/info-for-testers.md`: the Konami Code reset makes every tier 0 level blink again.
- `docs/implementation-status.md`: Phase 55.
- `docs/game-instructions.md` is not changed (decided with the user): How To Play doesn't explain the blink, and players work it out from the Intro and from how Level Select changes as they progress. No reduced-motion fallback either: the game, the menu animation and the transitions don't follow that setting, and a 0.5 Hz text blink isn't the motion it protects from.

### Phase 56 — Paddle count per level

**Goal**

How many paddles can be set at the same time becomes a per-level value instead of a fixed two, so fast, dense levels can allow more (four, say). The level file's `paddles` object gets an optional integer `count` (see `docs/level-file-schema.json`, "Paddles" in `docs/game-rules.md` and "Paddle count" in `docs/design-decisions.md`). Setting one more paddle than the count removes the oldest (first in, first out), as today. If `count` is missing it is 2, so every existing level plays exactly as before.

Out of scope: changing any level's count (a level design choice, made afterwards by editing its file), and the How To Play text (`docs/game-instructions.md` says "Use the two paddles"; it is updated by hand, only if the user asks).

**Implementation**

- `docs/level-file-schema.json`: `paddles.count`, integer, optional, `"minimum": 1`, `"default": 2` (done with the docs). `npm run validate:levels` checks it with Ajv, `minimum` included.
- `src/game/levelLoader.js`:
  - `checkRanges`: `paddles.count`, when present, must be at least 1. The in-game schema check supports only a subset of JSON Schema, without `minimum`, so the game repeats the range here like the others.
  - `loadLevel`: a new runtime value `paddleCount: data.paddles.count ?? DEFAULT_PADDLE_COUNT`, with `DEFAULT_PADDLE_COUNT = 2` as a named constant next to the loader's other constants, and a comment that it matches the schema's default.
- `src/game/GameEngine.js`:
  - Remove `MAX_ACTIVE_PADDLES`; `setPaddle` and `updatePaddleWarnings` use `this.level.paddleCount`. Their comments say "the level's paddle count" instead of "a third one".
  - Nothing else changes: paddles come from the pool or are created on demand, so more paddles need no preallocation; the warning formula (`active + dragged − count`, oldest first) already handles any count, including two sticks dragging at once.
- No change in the level files.

**Docs** (with the plan)

- `docs/level-file-schema.json`: `paddles.count`.
- `docs/game-rules.md` ("Core mechanics", "Paddles"), `docs/game-controller.md` ("Gameplay"), `docs/graphical-specs.md` ("Paddle replacement warning") and `docs/design-decisions.md` ("Paddle count"): the paddle limit is the level's count, two by default.
- `docs/game-instructions.md`: "Use the paddles" instead of "Use the two paddles" (updated by the user).

### Storytelling: end-of-level interstitials (Phases 57–58)

First step of the storytelling elements: a level can show a full-screen picture after it is won or lost, before the You Win! or Game Over screen. Phase 57 adds the level file fields and their checks (no visible change); Phase 58 shows the picture. There are no pictures yet (`assets/interstitials/` is empty), so no level file gets the fields in these phases.

**Choices** (confirmed with the user)

- **Two optional level file fields**, `youWinInterstitial` and `gameOverInterstitial`: the file name of a PNG in `assets/interstitials/` (just the name, e.g. `level3_win.png`, no folder). Missing or blank (empty, or only spaces) means no picture: the level goes straight to the result screen, exactly as now.
- **Drawn in the PixiJS game canvas**, not in React, so it goes through the same post-processing as the arena and follows OLD TV (curved glass, scanlines… with it on; flat with it off). No zoom blur: it radiates from the core, which the picture doesn't have.
- **Cut in, cut out.** When the end animation finishes (after the last life zoom on a loss, after the core collapse on a win: the moment the result screen's screen-out starts today), the picture replaces the arena at once and the HUD disappears at once. On continue, the result screen replaces it at once and plays only its usual screen-in (no screen-out: nothing is left on the Game Screen to animate).
- **Press to continue.** Tap or click anywhere, the controller's bottom face button or RT (the menus' activate buttons), or Enter / Space. It continues on the release, like the menus, so the release can't land on the result screen. Presses are ignored for a short moment after the picture appears, so a stray tap at the end of the level doesn't skip it; only a press that starts after that moment counts (a button held from gameplay doesn't). The moment's length goes in a new settings file, `src/game/interstitialSettings.js`.
- **Contain fit.** The whole picture is always visible, scaled to fit the screen and centered, with black bars where the screen's shape differs from the picture's (e.g. the Steam Deck's 16:10, wide phones). Pictures are meant to be made at 1920×1080, like the mockups.
- **Complete silence during the picture.** The level track and any sound effect still playing stop the moment the picture appears (cut, with only the few milliseconds of fade that keep a stop from clicking); nothing plays until the result screen, which plays its ambience as now. How the result ambiences are used will be reconsidered later.
- **The result is saved when the level ends, not on continue.** The win (level progress) and the score are registered when the end animation finishes, as now, so closing the app on the picture loses nothing.
- **Mobile back button and desktop Escape do nothing on the picture**, as during the other moments when the game can't be paused (core collapse, Game Over delay).
- **An exception to "no images"** (`AGENTS.md`, "Visual & Style Rules", and `docs/graphical-specs.md`, "The background"): the interstitials are bitmaps. They come between player actions, after the level has ended, so gameplay itself (and the menus) still follows the rule: 2D vector only.
- **Same CRT and bloom values as the arena.** The pictures are deliberately low fidelity, so they need no values of their own.

### Phase 57 — Interstitial fields in the level files

**Goal**

The level files can name a You Win! and a Game Over picture; the loader checks them and gives the engine their URLs. No visible change.

**Implementation**

- `docs/level-file-schema.json`: two optional string properties, `youWinInterstitial` and `gameOverInterstitial`, not in `required`. Each has a `pattern` allowing a blank value or a single file name ending in `.png` (no `/` or `\`), and a description: the PNG in `assets/interstitials/` shown after the level is won / lost, before the result screen; missing or blank means none.
- `src/game/levelLoader.js`:
  - `checkSchema()` learns `pattern` (its subset of JSON Schema doesn't have it yet; without it the in-game check would silently skip the rule).
  - Collects the pictures with `import.meta.glob('../../assets/interstitials/*.png', { eager: true, query: '?url', import: 'default' })`: file name → bundled URL (an empty folder gives an empty map). Only the PNGs there are bundled.
  - `checkRanges()` adds a problem when a non-blank name isn't one of those files (catches typos when the game starts, like the other level checks).
  - `loadLevel()` returns `youWinInterstitial` and `gameOverInterstitial`: the URL, or `null` when missing or blank.
- `scripts/validate-levels.js`: after the schema check, checks that each non-blank name exists in `assets/interstitials/`, with the same kind of error line, so `npm run validate:levels` catches a missing picture too.
- No level file changes (there are no pictures yet).

**Docs** (as part of the implementation)

- `AGENTS.md`, "Level Files": the two fields are optional and name a PNG that must exist in `assets/interstitials/`; `validate:levels` checks it.
- `docs/project-structure.md`: `assets/interstitials/` (end-of-level PNGs named by the level files).
- `docs/game-rules.md`, "Game over condition" and "Level end condition": a level can show a picture before the result screen (details in Phase 58's docs).

### Phase 58 — Interstitial display

**Goal**

After a level that names a picture for its outcome, the picture is shown in the game canvas, through the post-processing, until the player continues; then the result screen.

**Implementation**

- `src/game/interstitialSettings.js` (new): the input lock time after the picture appears.
- `src/game/GameEngine.js`:
  - **Loading.** At mount, starts loading the level's pictures with PixiJS `Assets.load()` (both, if present; it doesn't hold up the level). *(As implemented: with an `Image` and the engine's own `Texture`, outside `Assets`' cache; see the Teardown note.)* If the end comes before a picture is ready, the frozen last frame stays until it is; if it fails to load, a console warning and straight to the result screen, as with no picture.
  - **New state `INTERSTITIAL`**, after `LOST` (Game Over delay) and `COLLAPSING` (core collapse), in place of going to `ENDED` when the outcome has a picture. Entering it: cuts the level track and every sound effect still playing (see `soundManager.js` below), resets the controller reader (no press carries over), shows the picture, and emits the result (`onGameOver` / `onLevelWin`) with `{ score, interstitial: true }`. Without a picture, `ENDED` and the result as now, with `interstitial: false`.
  - **Drawing.** The picture is a `Sprite` in its own container, kept off the arena. With a picture shown, `buildPostProcessing()` builds the picture's chain instead of the arena's: the same effects minus the zoom blur (with OLD TV on: bloom and CRT, as on the arena; with it off: no effects, the container straight on the stage), cleared to black. `layout()` sizes the sprite with the contain fit; it follows resizes. The effects use the arena's settings as they are (no overrides).
  - **Continue.** Once the lock time has passed: a pointer pressed on the stage and released, an Enter / Space press and release, or the controller's bottom face button or RT pressed and released (through the engine's `GamepadReader`). Then emits `onContinue` (once) and goes to `ENDED`.
  - **Teardown.** The picture's textures come from `Assets`' cache: they're taken off the stage and released with `Assets.unload()` instead of being destroyed by `app.destroy(… texture: true)`, which would leave a broken texture in the cache for the next play of the level. *(As implemented: the shared cache was dropped, because an engine torn down late (StrictMode's double mount, the delayed WebGL teardown) would unload the texture the next engine uses. Each engine loads its own textures and destroys them in its teardown. `PostProcessing.destroy()` now destroys its final pass before the effects' textures, which also removed the PixiJS "textureSource destroyed while still bound" warning that every level teardown and every chain rebuild printed.)*
  - The class comment's callback list gets `onContinue()` and the results' `interstitial` flag.
- `src/screens/GameScreen.jsx`: hides the HUD at once when a result comes with `interstitial: true`; passes `onContinue` up. The back button and Escape handlers do nothing while the picture is shown.
- `src/App.jsx`:
  - `endLevel()` / `winLevel()` register the score and the win at once as now; with `interstitial: true` they keep the result screen pending instead of navigating.
  - `onContinue` from the Game Screen goes to the pending result screen with a cut: `navigate()` gets an option to skip the screen-out (the screen changes at once and plays its screen-in). Taps are still ignored while that screen-in runs.
- `src/audio/soundManager.js`: `stopTrack()` gets a `{ cut: true }` option that stops the track at once with the short anti-click fade the SFX voices already use, instead of the screen-change fade; and a `stopAllSfx()` that stops every SFX voice (one-shots and loops) the same way.
- Music otherwise unchanged: the result screens start their ambience when they appear, as now (the ambience is still preloaded when the outcome is known).

**Docs** (as part of the implementation)

- `docs/graphical-specs.md`: a new "End-of-level interstitials" section (full screen in the game canvas, contain fit with black bars, made at 1920×1080, cut in and out, HUD hidden, through the CRT with OLD TV on and never the zoom blur); "The background" and "CRT effect" mention them; the "no textures" wording notes the interstitials as the exception.
- `AGENTS.md`, "Visual & Style Rules": the interstitial PNGs are the one bitmap exception: shown between player actions, after a level ends, through the CRT post-process like the arena; gameplay stays vector only.
- `docs/navigation.md`: the interstitial between the Game Screen and Game Over / You Win! (not a screen: drawn on the Game Screen's canvas), how to continue, the cut, and that the back button and Escape do nothing on it.
- `docs/game-rules.md`, "Game over condition" and "Level end condition": the picture comes in place of going straight to the result screen; the result is saved when the level ends.
- `docs/audio-map.md`, "Audio Lifecycle Rules": complete silence during an interstitial: the level track and any sound effect are cut when it appears; the result ambience still starts on the result screen.
- `docs/game-controller.md`: bottom face button or RT continue from an interstitial.
- `docs/post-processing.md`, "The chain in the game": the interstitial's chain (no zoom blur).
- `docs/project-structure.md`: `interstitialSettings.js`.
- `docs/design-decisions.md`: a new "Storytelling (interstitials)" section with the choices above and their reasons (PixiJS for OLD TV, contain for pictures with text, release to continue, saving at the level's end).
- `docs/info-for-testers.md`: how to try an interstitial before the real pictures exist (put a PNG in `assets/interstitials/`, name it in a level file, don't commit it).
- `docs/implementation-status.md`: Phases 57 and 58.

---

### Phase 59 — Ring collapse at the end of the last level

**Goal**

A bigger ending for the last level (Neutronika, level 9). When the player wins:

1. The normal core collapse plays and takes the core and the atoms with it.
2. The empty containment ring holds for a moment, then collapses to the center with the `ring_collapse` sound.
3. Then every ring collapses: eight big rings, one after another, each one starting outside the screen and collapsing to the center with `ring_collapse`. Each ring is faster than the one before, and so is its sound.
4. The You Win! interstitial or screen follows as usual.

No other level changes.

**Choices** (confirmed with the user)

- **Only the ring collapses in step 2.** The core collapse already shrinks the core to radius zero, so no core comes back. The ring plays the level start's ring step in reverse: from full size to radius zero, over `RING_GROW_TIME`, with the ease mirrored, as in the Anticoherence ending (which plays the whole reversed start; this ending plays only its last part, the ring).
- **A level file flag**, `ringCollapse` (optional boolean, false if missing), set on `level9.json`. It works like `timeGoesBackwards` and stays with the level if levels are reordered or added. It turns on steps 2 and 3 together.
- **A tunable pause** between the end of the core collapse and the start of step 2: a constant in a new settings file (`src/game/ringCollapseSettings.js`).
- **The big rings (step 3):**
  - Each one starts with **half the canvas diagonal as its radius**, so it is fully outside the screen and sweeps in from the corners. The radius is worked out from the canvas size in arena units (the arena is scaled by `min(width, height) / REFERENCE_SIZE` in `layout()`), so it is right on any screen shape.
  - **Same duration as the ring collapse**, whatever the size: at factor 1 a big ring takes `RING_GROW_TIME`, like the containment ring, with the same ease. At factor `f` it takes `RING_GROW_TIME / f`.
  - **Eight rings, back to back:** each new ring appears in the frame where the previous one reaches the center, with no pause between them. Factors 1, 1.2, 1.4 … 2.4 (the factor goes up by 0.2 per ring).
  - **Sound:** `ring_collapse` plays as each ring starts, at a playback rate equal to its factor (Howler's `rate`, which also raises the pitch, like speeding up a tape). Each sound plays to its end, so if it lasts longer than its ring, the sounds overlap. The user adjusts the sound file itself if needed; the code doesn't depend on its length.
  - The ring count, the first factor and the factor step are in `ringCollapseSettings.js` as tunable values.
- **The sound file** is `assets/audio/ring_collapse.flac` (already in the repo). `vortex_creation` still plays at the start of the core collapse, as in every level.

**Implementation**

- `docs/level-file-schema.json`: `ringCollapse`, boolean, default false. Its description says what it does and that it has no effect together with `timeGoesBackwards` (that level has its own ending).
- `src/game/levelLoader.js`: `ringCollapse: data.ringCollapse ?? false`.
- `src/levels/level9.json`: `"ringCollapse": true`. Run `npm run validate:levels`.
- `src/game/ringCollapseSettings.js` (new): `RING_COLLAPSE_SETTINGS = Object.freeze({ DELAY_SECONDS, OUTER_RING_COUNT, OUTER_RING_FIRST_SPEED, OUTER_RING_SPEED_STEP })`. Comments say what each one does and label any number as an example, like `timeBackwardsSettings.js`.
- `src/audio/soundManager.js`: `playSfx(name, { playbackRate } = {})`. With a playback rate other than 1 it sets `howl.rate(playbackRate, id)` on the voice it just started. Existing calls don't change. The rate only touches that voice, so later plays of the same sound are back at normal speed.
- `src/game/GameEngine.js`:
  - A new state, `RING_COLLAPSING`, covering steps 2 and 3, included in the `update` switch. Pause and input stay off, as in `COLLAPSING` (the existing `state !== PLAYING` checks already cover it). The You Win! track preload is unchanged (it starts at the core collapse).
  - `updateCollapsing`: when the core collapse ends, a level with `ringCollapse` (and not `timeGoesBackwards`) goes to `RING_COLLAPSING` with `stateTime` reset. The others call `win()` as now.
  - A shared formula for a ring collapsing: `ringCollapseRadius(startRadius, progress)` = `startRadius * easeOutQuad(1 - progress)`, the level start's ring step in reverse. `drawStartAnimation`, the Anticoherence ending, the containment ring collapse and the big rings all go through it, so they can't drift apart.
  - `updateRingCollapsing(dt)` keeps `updateVanishingAtoms(dt)` running and works through a short list of collapses, built when the state starts:
    - the containment ring: after `DELAY_SECONDS`, radius `RING_RADIUS`, factor 1;
    - then the big rings: start radius from the canvas diagonal, factors from the settings.
    Each collapse plays `ring_collapse` at its factor in its first frame, then draws `this.ring.draw(ringCollapseRadius(radius, t * factor / RING_GROW_TIME))` (the containment ring's own `Graphics` is reused for every ring, so the line width and color are the same). Time left over at the end of one collapse carries over into the next, so the steps keep exact timing regardless of the frame rate. After the last big ring it calls `win()`.
  - The big ring's start radius is read from `this.app.screen` when that ring starts. A resize during the sequence only affects the next ring.
  - The collapsed atoms: `win()` still pays containment points for the atoms in `COLLAPSING` and releases them. They are at radius zero by then, so nothing shows. The new state doesn't redraw them.
  - `playSfx` goes through `sfxName`, which only changes names in `timeGoesBackwards` levels, and the two flags never act together.
- Check during implementation: a ring of that radius at the arena's 128 circle segments looks smooth at the screen edge. If it doesn't, the ring draws more segments for big radii.

**Docs** (as part of the implementation)

- `docs/game-rules.md`, "Level end condition": in levels with `ringCollapse`, the ring collapse and the big rings follow the core collapse, and the win counts when the last ring reaches the center.
- `docs/graphical-specs.md`, "Visual feedback": a "Level end, ring collapse (levels with `ringCollapse`)" item after the core collapse item, describing the pause, the containment ring collapse and the accelerating big rings (from half the canvas diagonal, back to back, sound sped up with each ring). Behavior and formulas only, no values from the settings file.
- `docs/audio-map.md`: a `ring_collapse.flac` row (played at the containment ring collapse and at each big ring, at the ring's speed factor), and a note that `playSfx` accepts a playback rate.
- `docs/project-structure.md`: `src/game/ringCollapseSettings.js`.
- `docs/design-decisions.md`: a short entry with the choices above and their reasons.
- `docs/implementation-status.md`: Phase 59.
- `docs/game-instructions.md`: nothing (it doesn't describe level endings).

### Phase 60 — Final sound for the ring collapse

**Goal**

In the ring collapse ending (levels with `ringCollapse`, see Phase 59 in `docs/archive/cycle-3.md`), the last big ring plays its own sound, `assets/audio/ring_collapse_final.flac` (already in the repo), instead of `ring_collapse`. Every other ring keeps `ring_collapse`, sped up as now. Nothing else changes: the rings, their timing and the pause before the You Win! picture stay the same.

**Choices**

- **Only the last big ring** (the last of `OUTER_RING_COUNT`) gets the final sound. The containment ring and every other big ring keep `ring_collapse`.
- **At normal speed** (playback rate 1), not at the rate the sped-up step would give it. It is a separate sound made for the ending, and at about 4 s long it fits in the empty-arena pause after the last ring (`END_DELAY_SECONDS`), so it rings out before the picture cuts in. This is a proposal: if the final sound should be sped up like the others, it takes the last ring's playback rate instead (a one-line difference).
- **No new setting.** The sound's name is fixed in the engine, like every other effect's name. If the final sound turns out longer than the pause, the picture's cut silences it, as it does every other sound. The user adjusts the file or `END_DELAY_SECONDS`.

**Implementation**

- `src/game/GameEngine.js`, `startRingCollapse`: each entry in `this.ringCollapses` also gets its sound's name: `ring_collapse` for all of them, `ring_collapse_final` with playback rate 1 for the last big ring. `updateRingCollapsing` plays `ring.sound` at `ring.playbackRate`, in place of the fixed `ring_collapse`. With `OUTER_RING_COUNT` at 0, nothing gets the final sound: the containment ring keeps `ring_collapse`.
- `src/audio/soundManager.js`: nothing. The glob already loads `ring_collapse_final.flac` under the name `ring_collapse_final`.
- `src/game/ringCollapseSettings.js`: nothing, apart from the comment on `END_DELAY_SECONDS`, which says that the final sound plays during that pause.

**Docs** (as part of the implementation)

- `docs/audio-map.md`: a `ring_collapse_final.flac` row (the last big ring of the ring collapse, at normal speed, plays through the pause before the picture). The `ring_collapse.flac` row says that it plays for every ring but the last big one.
- `docs/graphical-specs.md`, "Level end, ring collapse": the last big ring plays `ring_collapse_final` at normal speed instead.
- `docs/design-decisions.md`, "Ring collapse ending": a line on the final sound and why it isn't sped up.
- `docs/implementation-status.md`: Phase 60.

### Phase 61 — Phosphor persistence

**Goal**

Bright moving things in the arena leave short trails that fade out, like the afterglow of a CRT's phosphor (most visible on vector arcade monitors). Atoms streak behind their path, paddle flashes and capture bursts linger for a moment, and anything still looks exactly as it does today. It's part of the OLD TV look, so it's part of the arena's post-processing chain.

Out of scope: the menus, the end-of-level interstitials, per-color decay times (real phosphors fade at different speeds per color), and any change to the shapes themselves.

**Choices** (approved with the plan; the values are starting points, to tune by eye)

- **With OLD TV only.** It's a trait of the tube, like the bloom and the CRT layers, so the OLD TV switch turns it on and off with them. With OLD TV off the arena is as today.
- **Arena only, not the interstitials or the menus.** The interstitial is a still picture, so there's nothing to trail. Leaving it out also avoids a ghost of the arena fading over the picture when it cuts in: the chain is rebuilt without the effect, so the history is gone. The menus already move slowly, and trails would blur the animation.
- **Max, not additive.** Each frame the history becomes `max(scene, history × decay)`. Adding the scene instead would make anything still grow brighter every frame until it clips to white. With `max`, a still shape stays at its own brightness and only what has moved away leaves a fading copy.
- **The decay is set in seconds, not per frame.** The decay factor is `0.5 ^ (dt / HALF_LIFE)`, from the frame's real `dt`, so trails have the same length at 60 Hz, at 120 Hz and on the Steam Deck. A frame with `dt = 0` (redraws while paused, after a resize or an OLD TV switch) doesn't decay, so the trails freeze with the game.
- **A cut-off for faint values.** With 8-bit textures, a value like 1/255 times a decay close to 1 rounds back to 1/255 and never reaches black, leaving permanent faint ghosts. Each step also subtracts a small floor (`CUTOFF`, about one 8-bit step) before the `max`. A half-float texture was the alternative; it isn't guaranteed on every mobile GPU, and the cut-off is enough.
- **Its own resolution setting.** The history is two textures the size of the screen. At full resolution, capped at 2×, a 1080p screen needs two 4K RGBA textures (about 33 MB each) plus a full-resolution pass, which is too much for phones. `TEXTURE_HEIGHT` sets their height in pixels, like the bloom and the zoom blur. A lower height makes softer trails, a little dimmer on the 2 px lines, and a faint soft halo around shapes that don't move. The starting value is chosen by eye during implementation, in the half-screen range. Below about 360 px the thin lines flicker as they move, the problem the bloom solves with its two-point taps; the same trick can be used here if needed.

**Implementation**

- `src/effects/phosphor/` (new effect, following "Adding an effect" in `docs/post-processing.md`):
  - `phosphorSettings.js`, `PHOSPHOR_SETTINGS`:
    - `HALF_LIFE`: seconds for a trail to lose half its brightness.
    - `MIX`: how strong the trails are over the image, 0–1.
    - `CUTOFF`: the floor subtracted each step.
    - `TEXTURE_HEIGHT`: the history's height.
    
    Each value gets its unit, its effect on screen and a range, with any numbers labelled as examples.
  - `phosphor.frag.glsl`, its own pass: `history = max(scene, history × uDecay − uCutoff)`, clamped at 0.
  - `phosphor.glsl`, its chunk of the final pass: `max(INPUT(uv), trail(uv) × uPhosphorMix)`. The trail it reads is the history from the **previous** frame times the decay. That way the current frame comes only from `INPUT`, at full sharpness and with the zoom blur's mix intact, and the history only adds what has moved away.
  - `PhosphorEffect.js`:
    - Two history textures used in turn (ping-pong): the pass reads one and writes the other.
    - `setScene()` as in the bloom.
    - A `dt` property the owner sets before each render, 0 by default, from which `prepare()` computes `uDecay`.
    - `prepare()` runs the pass, then swaps the two textures.
    - `toScene()` returns the point unchanged, since nothing moves.
    - `resize()` reallocates both textures, which empties them, so a resize clears the trails.
    - `destroy()`.
- `src/effects/PostProcessing.js`: the final pass must read the texture written last frame, which changes every frame. Its resources are only collected once, at construction, so the effect contract gets one optional hook, `setFinalPass(resources)`. `PostProcessing` calls it once with the final pass's resources, and the effect reassigns its texture there after each swap (the same kind of reassignment as `setScene()`). The alternative was a third texture and a copy pass every frame, a full-resolution write that the hook avoids. The contract comment at the top of the file lists the hook.
- `src/game/GameEngine.js`:
  - `buildPostProcessing()`: with OLD TV on and no interstitial, add `this.phosphor = new PhosphorEffect(renderer)` after the zoom blur and before the bloom (order below). Reset it to null with the others.
  - `renderArena(dt = 0)`: set `this.phosphor.dt = dt` before `post.render()`. The ticker's `update` passes its `dt`. The calls from `setOldTv()` while paused and from `onResize` keep 0, so they don't decay the trails.
- **Order: zoom blur, phosphor, bloom, CRT.**
  - The CRT comes last as always: the trails curve with the glass and get the scanlines, like the rest of the picture.
  - The trails sit before the bloom's chunk and the CRT's three reads, so their colors get the chromatic aberration fringes too.
  - Like the bloom's and the zoom blur's own passes, the history records the **scene**, not the other effects. The zoom blur's streaks and the bloom's glow leave no trails of their own, so the image doesn't smear into a haze.

**Things to check on screen**

- Atoms at the fastest level speed and the supercharged atom: trail length, and whether a fast atom shows separate copies instead of a streak at 60 Hz. If it does, shorten `HALF_LIFE` rather than adding samples.
- **The last life zoom.** The camera moves the whole arena, so the ring, the core and the paddles will smear while it moves. This is the most likely place for the effect to look wrong. If it does, the engine can lower `MIX` or skip the effect while the zoom moves, which would be a follow-up decision.
- The core collapse and the ring collapse ending (level 9): the rings collapse quickly, so check that their trails read as a CRT and not as a blur.
- The dark red background: trails of white and colored shapes over `#550000`, and the background's fade between black and red (`max` slows a fade from red to black slightly, by the decay).
- Level 6 (time goes backwards): trails follow the motion on screen, so they point the "wrong" way for a reversed world. Accept it as a trait of the screen, or note it.
- Pause and resume: the frozen frame keeps its trails, and they continue fading on resume. Switching OLD TV in the Pause overlay starts with no trails.
- Performance on a mid-range phone and on the Steam Deck, at the chosen `TEXTURE_HEIGHT`: one extra pass per frame, one extra texture read per CRT read in the final pass (each of the CRT's three reads runs the chain), and the two textures' memory.

**Docs** (as part of the implementation)

- `docs/post-processing.md`:
  - A new section, "Phosphor persistence" (the idea, max vs additive, the decay in seconds, the cut-off, ping-pong and the `setFinalPass` hook).
  - The chain order in "The chain in the game".
  - The effect contract in "What an effect is" and in "Adding an effect".
  - A tuning table.
  - The performance rows.
  - A pitfall: 8-bit decay never reaching zero.
  - The intro's list of effects and phases.
- `docs/graphical-specs.md`, "CRT effect": a phosphor persistence layer, after the zoom blur, arena only, with OLD TV on, and listed in the OLD TV bullet. The settings file is added to the list of settings files.
- `docs/design-decisions.md`, "CRT effect": persistence, the choices above and the reasons. The earlier flicker trial on the interstitials was tried and rejected (it added nothing, even at small amounts).
- `docs/project-structure.md`: `src/effects/phosphor/`.
- `docs/implementation-status.md`: Phase 61.

### Phase 62 — No paddles from presses near the core

**Goal**

A player who taps or clicks the core to capture an atom, and misses (too early, too late, or slightly off the core), must not move a paddle. Today, in `GameEngine.onPointerDown`, a press within `CAPTURE_TAP_RADIUS` of the core with nothing to capture, or any press just outside that radius, falls through to `startPaddleDrag`, so a paddle appears and is set on release.

**Choices** (confirmed with the user)

- **Every pointer:** mouse, touch and pen. The controller is unaffected (its sticks give an angle, not a position).
- **Every level**, with or without a core action, so the controls work the same everywhere.
- **Dead zone:** a circle around the core whose radius is two thirds of `RING_RADIUS` (a new constant, `PADDLE_DEAD_ZONE_RADIUS = RING_RADIUS * 2 / 3`, in `GameEngine.js`). A press closer to the core than that places no paddle and does nothing else, unless the core checks before it take the press.

**Implementation**

- `onPointerDown`: the core checks run first and are unchanged: capture (on release), the charged atom hold, and atom creation in the time-backwards level. After them, a press at `Math.hypot(x, y) < PADDLE_DEAD_ZONE_RADIUS` returns. The press is in the arena's local coordinates, through the CRT's curved glass, as now. This also removes the paddle that a press on the core used to place in the time-backwards level when it couldn't create an atom.
- A press outside the dead zone places and drags a paddle as before; once dragging, the pointer may move into the dead zone (only the angle counts).
- `onPointerUp` needs no change: an ignored press leaves no dragged paddle, so `setPaddle` does nothing.

**Docs** (as part of the implementation)

- `docs/game-rules.md`, "Player input mechanics → Paddles": presses inside the inner circle (two thirds of the ring's radius) place no paddle.
- `docs/design-decisions.md`: the reason (missed core taps moved paddles) and the choices above.
- `docs/game-instructions.md` (How To Play): unchanged, by the user's choice. The dead zone only prevents occasional mistakes, and players will assume the controls work as expected.
- `docs/implementation-status.md`: Phase 62.

### Phase 63 — Core press animation

**Goal**

A press on the core when nothing can happen (no atom to capture, hold or create) gave no visual feedback, so the player couldn't tell the core is interactive and responds only at certain moments. Every press on the core now animates it.

**Choices** (from the user)

- On the press, the core's radius shrinks to 90% in 0.25 s, linear, and stays there until the release. On the release it grows back to its normal radius in 0.1 s, linear. Values in `src/game/corePressSettings.js`.
- Every press on the core, whatever it does: mouse, touch, pen, and the controller's capture buttons.

**Implementation**

- `GameEngine.coreInputs`: the inputs pressing the core (`pointer:<id>`, `button:<button>`). A pointer press within `CAPTURE_TAP_RADIUS` adds itself (the area the core's actions already use); a capture button pressed during play adds itself. Their release removes them; a pause clears the set.
- `updateCorePress` (each frame of play): moves `corePressScale` linearly toward `PRESSED_SCALE` while any input is pressing, toward 1 otherwise, and redraws the core only when the size changes (redrawn, not scaled, so the outline keeps its width).

**Docs**

- `docs/graphical-specs.md`, "Visual feedback": the core press.
- `docs/design-decisions.md`, `docs/project-structure.md`, `docs/implementation-status.md`.

---

### Phase 64 — Web demo: demo build mode, levels 1–4 only

The web demo is the same code built with `vite build --mode demo`, with only levels 1–4 and the music, sound effects and pictures they use. The rest isn't in `dist/` at all. The general choices for the demo are in `docs/design-decisions.md`, "Web demo". `src/demo.js` (`isDemo`) and `npm run dev:demo` already existed, from Phase 67.

**Implementation**

- `scripts/vite-game-content.js` (new), registered in `vite.config.js`: reads the level files in Node and generates the virtual module `virtual:game-content`, with `levelFiles`, `lockedLevels` (number and tier of the levels left out, for Phase 65), `trackUrls`, `sfxUrls` and `interstitialUrls`. `DEMO_LAST_LEVEL` sets where the demo ends, and the `SOUND_RULES` table which levels can play each sound. A sound without a rule, or a track that doesn't exist, makes the build fail. In the dev server the module is made again when a level file changes, or when a sound or picture is added or removed.
- `src/game/levelLoader.js` and `src/audio/soundManager.js` import from it instead of using `import.meta.glob`. `highestTier` follows from the levels in the build, so the progress saved by the full game is held at tier 1 in the demo, with no change in `levelProgress.js`. The Konami Code needed no change either.
- `src/audio/screenTracks.js` (new): `MENU_TRACK`, `GAME_OVER_TRACK` and `YOU_WIN_TRACK`, moved out of `soundManager.js` (which exports them again) so the plugin can read them in Node.
- `scripts/check-demo-build.js` (new), run by `build:demo`: compares by content what is in `dist/` with the demo's list. It also looks inside the scripts, because Vite writes files under 4 kB (several sound effects) into them as base64 instead of giving them a file.
- `package.json`: `build:demo`, and `build:deploy` now builds the demo.
- The full build no longer ships the pictures no level uses (`circles_5.png`, `doctor_1.png`, `void.png`).

---

### Phase 65 — Locked levels 5–9 on the demo's Level Select

The demo's Level Select shows the levels it doesn't have as locked buttons, in their tier rows, so it looks like the full game's with those tiers locked. They never unlock. The demo has only their number and tier (`lockedLevels` in `virtual:game-content`, from Phase 64), not their names or data.

**Implementation**

- `src/game/levelLoader.js` exports `lockedLevels`, empty in the full game, and `App.jsx` passes it to the screen. It's apart from `levels`, so the level progress and the Konami Code know only the levels that can be played.
- `src/screens/LevelSelectionMenuScreen.jsx`: draws both lists in the tier rows. A level in `lockedLevels` is locked whatever the progress says, so it would stay locked even if the demo ended in the middle of a tier. The controller skips it as it does any disabled button.

---

### Phase 66 — Web demo: level 4's interstitial

Beating level 4, the demo's last level, shows a picture and text of the demo's own, which send the player to the full game at itch.io. The full game keeps its own picture and text.

**Implementation**

- `docs/level-file-schema.json`: an optional `demo` object, holding what replaces the level's own properties in the demo. For now only `youWinInterstitial`, with the same shape as the level's own. Only `level4.json` has it.
- `scripts/vite-game-content.js`: in the demo, `demo` replaces the level's own properties; in the full game it's removed. So neither build has the other's picture or text, and `levelLoader.js`, the engine and `InterstitialText` didn't change. (The plan had the loader choose, which would have left both texts in both builds.)
- `assets/interstitials/bouncerback_grid.png`: the picture, next to the others. The plan had a `demo/` subfolder, but it isn't needed: only the pictures a build uses go into it.
- `scripts/validate-levels.js`: checks the `demo` picture too.
- The text's web address is plain text, not a link: taps pass through the interstitial's text, and continue to the You Win! screen.

---

### Phase 67 — "DEMO" in the Main Menu logo

The demo's Main Menu logo has the word DEMO, uppercase, under the end of the wordmark (`docs/mockups/MAIN MENU (demo).png`). It's part of the logo's vector art, drawn by PixiJS with the letters, so the CRT effect processes it when OLD TV is on.

It needs only `isDemo` and `dev:demo` from Phase 64. It was done before Phase 64, so it added those two.

**Geometry** (measured on the mockup, at the 1920x1080 reference)

- "C64 Angled" at 51px, the font's own letter spacing. Outlines generated from `c64_angled.ttf` at this size match the mockup.
- Right edge: the O's visible edge is flush with the K's, the wordmark's right edge (x = 1719). The glyph's blank side margin goes past it.
- Baseline at y = 356: the letters go from about y = 321 to 356, 10px below the wordmark's lowest point (the N's, 311) and 86px above PLAY.
- In the logo's viewBox units (965.894 wide = 1518px): x from 870.823 to 965.894, y from 88.532 to 110.715.
- The wordmark, the buttons and the gamepad indicator are where they are in the full game.

**Implementation**

- **Outlines, not live text.** The four letters become path data, like the wordmark's. PixiJS text would be a texture (the project is vector only), it would need the font loaded first, and it couldn't go into the SVG as a shape. The font's outlines are straight lines only, so the paths are short and exact.
- `assets/images/game_logo_demo.svg` (new): the source art, the wordmark plus the DEMO path, with the viewBox made taller to hold it. `game_logo.svg` stays as it is for the full game. Neither is bundled: the game draws from `logoPieces.js`.
- `src/menu/logoPieces.js`: a `DEMO_PIECES` constant with the word's path data, one string per letter, in the same viewBox units, marked `/* @__PURE__ */` (without it the bundler kept the unused array in the full build):

  ```
  M870.823,88.532L883.499,88.532L886.668,91.701L889.837,94.870L889.837,104.377L886.668,107.546L883.499,110.715L870.823,110.715z
  M877.161,91.701L877.161,107.546L880.330,107.546L883.499,104.377L883.499,94.870L880.330,91.701z
  M896.175,88.532L915.189,88.532L915.189,91.701L902.513,91.701L902.513,98.039L908.851,98.039L908.851,101.208L902.513,101.208L902.513,107.546L915.189,107.546L915.189,110.715L896.175,110.715z
  M921.527,88.532L924.696,88.532L927.866,91.701L931.035,94.870L934.204,94.870L937.373,91.701L940.542,88.532L943.711,88.532L943.711,110.715L937.373,110.715L937.373,98.039L934.204,101.208L931.035,101.208L927.866,98.039L927.866,110.715L921.527,110.715z
  M946.880,91.701L950.049,88.532L962.725,88.532L965.894,91.701L965.894,107.546L962.725,110.715L950.049,110.715L946.880,107.546z
  M953.218,91.701L953.218,107.546L959.556,107.546L959.556,91.701z
  ```

  (D and its hole, E, M, O and its hole.) The plan had the word as a single shape, but `pieceGraphics` can't do that: it fills every outer shape first, and PixiJS cuts a hole only from the last shape filled, so the D's hole stayed filled.
- `src/menu/MenuLogo.js`: when `isDemo` is set, draws `DEMO_PIECES`, kept apart from `this.pieces`, the list the blink picks from. They're children of the same container, so they scale, fade and shake with the wordmark; `update()` also gives them the logo's current color every frame, so they take the screen-out's tint.
- **DEMO doesn't blink** (decided with the user). The wordmark's pieces keep blinking as in the full game.
- **The layout doesn't change.** `LOGO_VIEWBOX` and the `.main-menu__logo` box stay the wordmark's, and DEMO is drawn below the box, in the gap above PLAY. Making the box taller would move the buttons or need new margins. The word is at the far right and the buttons are centered, so they don't overlap on any screen shape: both scale with the same unit.
- `src/components/Logo.jsx`: the box's `aria-label` is "BOUNCERBACK DEMO" in the demo.

---

### Phase 68 — Interstitials always with the OLD TV look

The end-of-level pictures always get the bloom and the CRT, even with OLD TV off. They are still, so the frame rate doesn't matter, and the darker picture keeps the white text readable. The switch itself, the arena and the menus don't change.

- `src/game/GameEngine.js`: the getter `crtShown` (OLD TV on, or an interstitial on screen) decides whether the chain has the bloom and the CRT. `postProcessing` is now a getter too, derived from it.

---

### Phase 69 — FULL GAME button on the demo's You Win! screen

A player who beats the demo's last level can open the full game's page at itch.io with one press. Level 4's interstitial gives the address only as plain text.

- **Where:** only in the demo, on You Win! after its last level, as the first button, above TRY AGAIN, so a controller arrives with it selected. Not after levels 1–3, and never on Game Over. It doesn't blink. It opens a new tab, like the Credits screen's buttons.
- `src/utils/openLink.js` (new): `openLink(url)`, moved out of `CreditsScreen.jsx`.
- `src/demo.js`: `FULL_GAME_URL`. It was planned in `YouWinScreen.jsx`, but the Main Menu will need it too. Level 4's `demo` text has the same address.
- `src/screens/ResultScreen.jsx`: `children`, extra buttons above the usual two.
- `src/screens/YouWinScreen.jsx`: the button, with `isDemo` and the new `isLastLevel` prop, which `App.jsx` sets. The full game's bundle has neither the button nor the address.

---

### Phase 70 — FULL GAME button on the demo's Main Menu

The player can open the full game's itch.io page from the demo's Main Menu at any time, not only after beating level 4 (Phase 69).

- **Layout:** the last button, under CREDITS (`docs/mockups/MAIN MENU (demo).png`). The buttons are 32px apart, like the desktop's five, but PLAY stays 132px below the logo: the logo, DEMO, PLAY and the gamepad indicator don't move. (The first version used the desktop's layout whole, with PLAY 96px below the logo, until the user's mockup.) It opens a new tab, and it doesn't blink. The web demo and the desktop builds each add one button, and no build is both, so there are never six.
- `src/screens/MainMenuScreen.jsx`: the button, with `isDemo`, `FULL_GAME_URL` and `openLink()`. `layoutClass()` picks the layout.
- `src/index.css`: `.main-menu-screen--demo` shares the desktop's button gap and count, not its logo gap.


### Phase 71 — FULLSCREEN button in Settings and the Pause overlay (web)

A `FULLSCREEN ON` / `FULLSCREEN OFF` button below OLD TV on the Settings screen and the Pause overlay (SETTINGS MENU and GAMEPLAY PAUSE MENU (desktop and web) mockups). The desktop build plugs into it in Phase D6.

- `src/fullscreen.js`: `canToggleFullscreen()` (false in the native apps and the desktop build, and where the API is missing), `isFullscreen()`, `toggleFullscreen()` (a refused request changes nothing) and `onFullscreenChange()`; the `webkit` prefix is covered.
- `src/App.jsx`: `fullscreen` state, kept in sync through `onFullscreenChange`; `onFullscreenToggle` in the shared `settings`. `src/components/SettingsControls.jsx`: the button.
- `src/index.css`: the Settings screen is five fixed slots (first button at 238px, BACK at 774px, centered); the Pause overlay's `EXIT TO MENU` extra gap only where the button is hidden (`.pause-overlay__exit--spaced`); the HUD above the panel.

---

### Phase 72 — CAPACITY on the Game Over and You Win! screens

**Goal**

Bring the level's score ceiling back to the result screens as **CAPACITY**: the score as a percentage of that ceiling, in place of the hidden MAX (GAME OVER and YOU WIN! mockups: a third row under SCORE and HI-SCORE, for example `0.6%`).

**Behavior**

- Capacity = score / level's max score × 100, floored to one decimal and capped at 100, followed by `%`.
- Always one decimal digit: `0.0%`, `37.0%`, `100.0%`.
- The score ceiling is `maxScore()` as it is today. It is an estimate that play can beat (hold points, atoms the player creates where time runs backwards), so the cap matters.
- Shown on both screens, in every build (web, demo, mobile, desktop). Nothing new is saved.

**Implementation**

- `src/game/maxScore.js`: a new pure function, `capacity(score, max)`, returning the text (`Math.floor(score * 1000 / max)`, capped at 1000, then divided by 10 with one decimal). Multiplying before dividing keeps exact values from being floored a tenth too low: scores are whole numbers. Update the header comment (MAX → CAPACITY).
- `src/screens/ResultScreen.jsx`: remove `SHOW_MAX_SCORE` and show the CAPACITY row from `capacity(score, maxScore)`. `App.jsx` already passes `maxScore`.
- `src/game/levelLoader.js`: update the comment on `maxScore`.
- `src/index.css`: no change expected (the margins and row gap date from when the screen had three rows). Check it against the mockups.

**Docs**

- `docs/navigation.md`: "Max" → "Capacity" on both result screens, with what it means.
- `docs/level-difficulty-table.md` ("Max score"): the game shows the ceiling only as CAPACITY; drop the text about MAX being hidden. The table itself doesn't change.
- `docs/project-structure.md`: the `maxScore.js` line.
- `docs/design-decisions.md`: why a percentage instead of the raw ceiling (players found MAX confusing), and the floor, cap and one-decimal rules.
- `docs/implementation-status.md`: Phase 72, when done.

### Phase 73 — Supercharged atom: later, and worth an extra life

**Goal**

Two rule changes to the `supercharged atom` mechanic (levels 7 to 9):

1. It is generated when three quarters of the level's time have been consumed, instead of half.
2. Capturing it gives the player one extra life.

**Choices**

- **The life comes with the capture itself**, when the input is released (`captureAtom`), not when a hold starts. A hold cancelled by a pause still captures on resume, so it gives the life too. If the core collapse or the last life lost ends the hold, there is no capture and no life.
- **No maximum:** the player can end up with more lives than the level's starting `lives` (e.g. 5 in a level of 4). It can only happen once per level, since there is one supercharged atom per level.
- **The extra life counts in the lives bonus** like any other life left (`livesBonus` doesn't change). Containing the atom still scores more than capturing it, so the player chooses between points and safety. With the current formulas, containing pays 10000 × level, and capturing pays 2000 × level plus 1000 × level for the life, not counting bounces and hold points.
- **Feedback:** the HUD shows one more life, and if the player was on the last one the background goes back from dark red to black with its usual 0.5 s transition. No new sound or animation: the usual capture sound and burst play.
- **CAPACITY:** the score ceiling still assumes the supercharged atom is contained, so it doesn't count the extra life. It drops about 1.5% in levels 7 to 9, because the atom has less time to bounce.
- **Levels where time runs backwards:** none uses this mechanic, and the lives shown there count up, so an extra life would need its own rule. Out of scope.

**Implementation**

- `src/game/entities/Atom.js`: new constant `SUPERCHARGED_SPAWN_POINT` (0.75, the share of the level's time consumed when the atom is generated), next to the other `SUPERCHARGED_*` constants. The only place that holds it.
- `src/game/GameEngine.js`:
  - `updatePlaying`: the spawn check uses `SUPERCHARGED_SPAWN_POINT` instead of the hard-coded half (`timerTenths / 20`). Update the "halfway" comment on `superchargedSpawned`.
  - `captureAtom`: if `atom.supercharged`, call a new `gainLife()`, which adds one to `this.lives`, emits `onLivesChange` and calls `fadeBackgroundTo(this.backgroundTarget())`. Every capture (tap, controller, hold release, resume after a pause) already goes through `captureAtom`.
- `src/game/maxScore.js`: the supercharged atom's start time uses the same constant instead of `durationSeconds / 2`, and its comment is updated.
- No change needed in `HUD.jsx` (it draws as many lives as it receives), `scoring.js`, the level schema or the level loader.
- `src/levels/level7.json`: add a third line to the tip: "Capture it to get an extra life." (the first two lines stay). Then run `npm run validate:levels`.
- Docs:
  - `docs/game-rules.md`: the mechanics table, "Supercharged atom" (when it appears, the extra life), "Lives" (how one is gained) and "Score" (the lives bonus can include it).
  - `docs/graphical-specs.md`: "supercharged atom" (when it appears) and the one-life background (it goes back to black when a life is gained).
  - `docs/audio-map.md`: when `launch_super` plays.
  - `docs/level-difficulty-table.md`: when the atom appears in the maximum score. Regenerate the table with `npm run level:table`.
  - `docs/design-decisions.md`: the choices above, under "Gameplay".
  - `docs/game-instructions.md`: no change (it doesn't mention the supercharged atom).

### Phase 74 — Interrupted input (RT1-01, RT1-02)

**Goal**

An input that ends without a release (a touch the system cancels, a controller that disconnects or is replaced) never leaves a paddle, the core or a hold stuck. A controller that disconnects during play pauses the game.

**Choices** (all confirmed with the user)

- **A cancelled touch isn't a release.** A cancelled drag places no paddle: its outline disappears, since the system took the touch, not the player. A pending capture (atom capture mechanic) doesn't fire.
- **A cancelled hold ends as a pause ends it:** the held atom is captured and the hold's points are paid. In ANTICOHERENCE the created atom is launched, as on a release. Rejected: letting a held atom go back to moving, which would be a new rule for players to learn.
- **A controller that disconnects during play pauses the game**, like losing focus (only while playing, as every pause). A controller taken over by another doesn't pause: that's the player's choice.
- **A lost controller's buttons are reported as released** during play: a stick sets its paddle and a capture button captures, as when the player lets go. *(The plan proposed a separate "cancelled" report, so a lost controller would capture nothing; the user chose releases.)* The menus' reader doesn't get those releases, so a disconnect still never clicks a menu button.

**Implementation**

- `src/game/GameEngine.js`:
  - A native `pointercancel` listener on the window, in the capture phase (PixiJS v8 doesn't forward it; its events carry the native `pointerId`), added in `bindInput()` and removed in `destroy()`. `onPointerCancel()` removes the pointer from `continuePresses`, `coreInputs` and `corePresses` without capturing, ends its hold (`releaseHold()`), and drops its dragged paddle (`releaseDraggedPaddle()`, then `updatePaddleWarnings()`).
  - The engine's reader is created with `releaseOnLoss`. `handleGamepad()` pauses on `justDisconnected`, after the released buttons and sticks have been handled.
  - The plan's shared `cancelInput()` wasn't needed: controller inputs go through their normal release path.
- `src/input/gamepad.js` (`GamepadReader`): when the active controller disappears or another one takes over, its sticks are released, and with the new `releaseOnLoss` option its buttons that were down are reported by `wasReleased()` for one poll; the controller taking over is read from the next poll. `justDisconnected` is true for one poll when no controller is left.
- Docs: `game-rules.md` ("Paddles", "Charged atom hold"), `game-controller.md` ("Gameplay", "How controllers are read"), `design-decisions.md` ("Gameplay", "Game controller").

## Verification

- Game controller, menus (test with the Trust GXT pad; terms as in `docs/game-controller.md`): on the Intro the controller does nothing; clicking the button still starts the music. On the Main Menu nothing is selected until the controller is used; the first push or bottom face button press selects PLAY without activating it. The d-pad and the left stick move the selection (one step per push, holding doesn't repeat, no wrap-around); the bottom face button and RT activate it with the same transition as a click; the new screen arrives with its first item selected. Level Select: all five levels and BACK are reachable. Settings: up / down between MUSIC, SFX and BACK, left / right between `-` and `+`; the bottom face button on `-` / `+` changes the volume one step per press and keeps it selected. The right face button on Level Select / Settings goes back to the Main Menu; it does nothing on the Main Menu, Game Over and You Win!. The credit links are never selected. The selected button shows line, gap, line, all the same thickness, outside its border, and the layout doesn't move; the `-` / `+` steps show it inside. The selection fades, tints and shakes with its button during the screen-out. Presses during a transition do nothing. A mouse click or tap hides the selection, and the next controller press brings it back on the first item. A controller with a slightly drifting stick at rest doesn't move the selection.
- Game controller, gameplay: pushing the left stick fully in any direction shows an inactive paddle at that angle on the ring, matching the stick's direction on screen; rotating the stick rotates it; letting go sets it where the stick last pointed fully (not skewed by the spring-back) and starts its lifetime. The right stick does the same with its own paddle. Both sticks can drag at the same time. *(From Phase 33: either stick places the next paddle; with two paddles set, setting a third with either stick, the mouse or touch removes the oldest, whichever input set it.)* A stick resting slightly off-center never creates a paddle. The bottom face button, LT, RT, L3 and R3 each capture a charged atom crossing the core, one per press; holding doesn't capture repeatedly, and a press with nothing to capture does nothing. Nothing happens during the 3-second start delay, the core collapse or the Game Over delay; a stick held through the start delay produces its paddle as soon as play starts; holding the bottom face button from the TRY AGAIN press doesn't capture at the start. Pausing with `P` freezes controller input, and a button pressed during the pause doesn't fire on resume. Mouse / touch and the controller work together. Check in Chrome, Safari and Firefox (`localhost` and the deployed `https://` site), and unplug / reconnect the controller mid-game and in the menus (no errors; it works again after reconnecting).
- Controller press feedback: holding the bottom face button or RT on a selected button inverts it like a held mouse button, with the double border still around it, and nothing happens until release; releasing activates it (the screen-out starts then). The Settings `-` / `+` steps invert while held and change the volume once per release. Holding the right face button on Level Select / Settings inverts BACK, and releasing goes back; on the other screens it shows and does nothing. Holding and pushing the d-pad or the stick cancels the press: the selection moves and nothing is activated. A mouse click while holding cancels it too. A quick tap still shows the pressed look briefly and activates. Holding both the bottom face button and RT activates once. Pressing the bottom face button with nothing selected only selects the first button, with no pressed look.
- Paddle replacement warning: with two paddles set, starting a third (mouse press, touch or pushing a stick) turns the oldest one red at once; it keeps fading with its lifetime while red, and disappears the moment the new paddle is set. With one paddle set, dragging a second one turns nothing red. With two set and both sticks dragging, both turn red, and releasing one stick removes only the oldest. If the red paddle expires during the drag, it disappears as usual and the other one doesn't turn red. A paddle pushed out red comes back white when reused. The bounce echo of a red paddle is still white. Clearly visible on the black and on the one-life-left background, which is now a darker red (`#550000`) than before. Pausing with `P` during a drag keeps the red paddle red. Nothing stays red after the core collapse, Game Over or Try Again.
- Last life zoom: losing the last life plays `destroy` and every other atom stops at once (including any that were fading out or being captured), while the escaping atom keeps moving out at its normal speed, fully visible, for 0.5 s, then stops too. Then, over 0.5 s, the playfield zooms in smoothly (fast at first, slowing at the end) to 8× on the point midway between where the atom crossed the ring and where it stopped; that point glides to the center of the screen, and both the ring crossing and the whole atom are in view at the end (also on level 4, the fastest). The ring's outline ends 8× thicker. The zoomed view holds, with the atom fully visible, until the Game Over screen-out starts 2 s after the loss. The atom and the ring look round at 8×, with no visible flat sides or corners, and look exactly as before during play. Check with the atom escaping at different angles (top, bottom, left, right, diagonals) and at a 16:9 and a 4:3 window; resizing the window during the zoom keeps the framing. Two atoms escaping on the same frame with one life left zooms on one of them. Pausing with `P` during the freeze or the zoom freezes it, and resuming finishes it. The HUD doesn't zoom. Losing a life with lives to spare and the core collapse don't zoom. Try Again starts at normal size. Check in Safari, Firefox and Chrome, and on a phone.
- Post-processing & zoom blur (Phase 37): the paddles and atoms show faint streaks pointing away from the core, like the Resolume reference; the streaks reach past the ring without being cut off. The core and ring only get a faint halo. Atoms show no stacked ghost copies (compare with `BLUR_JITTER = 0`). The ring, atoms and paddles are as sharp and smooth-edged as before (no jagged lines: MSAA kept), and their colors (white, yellow–red, the red paddle warning) and the black / dark red background look the same. During the last life zoom the streaks keep coming from the core as it moves. The HUD has no streaks. Resizing the window keeps everything aligned. Pausing freezes the picture. No errors, leftover canvases or growing memory after a few Try Agains and returns to the menu. With `CRT_ENABLED = false` (`POST_PROCESSING_ENABLED` from Phase 39) the game looks and plays exactly as before. With `BLUR_ENABLED = false` the streaks are gone and the arena looks exactly as before (the final pass passes the scene through), with no blur texture created. Steady 60 fps on a mid-range phone.
- CRT layers & input mapping (Phase 38): the arena looks like a curved CRT: the image bulges toward the corners, the corners and edges outside the glass are black and rounded, red / blue fringes appear toward the edges, scanlines curve with the glass, faint RGB stripes and a slight vignette are visible. The arena's whites and colors keep about their brightness. The ring and its contents are all inside the glass at 16:9, 4:3 and wide phone ratios. Scanlines don't shimmer while the window is resized or on a phone, and fade out on a very small window. The HUD stays flat and sharp. Pressing, dragging and the capture tap land exactly where things are shown, including on paddles near the screen edge. Changing each constant in `crtSettings.js` changes only its own layer, and `CURVATURE = 0` gives a flat screen with touch still matching. `BLUR_ENABLED = false` removes only the streaks: every CRT layer stays. Check in Safari, Firefox and Chrome, and on a phone (60 fps).
- Old TV setting (Phase 39): a fresh install shows `OLD TV OFF` on the Settings screen, below SFX and as wide as the volume controls (compare with `SETTINGS MENU.png`); a level then shows the zoom blur only: no curvature, black border, scanlines, stripes or vignette. Clicking the button switches it to `OLD TV ON` (and back); the choice survives a reload. With it on, a level shows the CRT layers as in Phase 38, and pressing near the screen edge still lands where things are shown. The controller reaches the switch (down from the SFX steps, down again to BACK) and the bottom face button toggles it with the pressed look. The switch fades, tints and shakes with the rest of the Settings screen in the transitions. Check in Safari, Firefox and Chrome, and in the iOS/Android apps.
- Effects split (Phase 40): the game looks as after Phase 39. OLD TV off: the zoom blur's streaks as before, no CRT. OLD TV on: blur and CRT layers, the streaks curve with the glass (and get faint red / blue fringes near the edges). Touch still lands where things are shown. Changing a value in `zoomBlurSettings.js` changes only the blur, and in `crtSettings.js` only the CRT. No console errors; no leftover canvases or growing memory after a few Try Agains.
- How To Play screen (Phase 41): the Main Menu shows `PLAY`, `SETTINGS` and `HOW TO` as in `MAIN MENU.png` (logo top at 182 px, PLAY at 443, SETTINGS at 575, HOW TO at 706, credits unchanged). `HOW TO` plays the usual screen transition and opens a screen that matches `HOW TO PLAY.png` at 1920x1080: the seven paragraphs of `game-instructions.md` on the left, wrapping at the same words as the mockup, with `MOUSE` and `GAMEPAD` in uppercase and the rest in mixed case; the drawing on the right with its ring, paddles, atoms, core and labels, all black; `<<< BACK` under it on a single line. The menu background animation keeps playing without a jump or restart on the way in and on the way back (Main Menu → How To Play → Main Menu, and also through Settings and Level Select), and the music doesn't restart. BACK, the controller's right face button and `Enter` on the selected button go back to the Main Menu; the controller can select HOW TO from the Main Menu. In the screen-out, the text, the drawing and the button fade, tint and shake together like any other screen's elements (the drawing follows the tint). The text doesn't overlap the drawing at 4:3 and at a wide phone ratio, and stays within the safe areas. No console errors.
- Menu background in PixiJS (Phase 42): the menus look exactly as before: the animation's light-grey and white lines on `#D8D8D8`, same position, crop and timing (compare side by side with the previous build, including the parts that use `loopOut`). It still waits on frame 0 until the menu track starts, plays without a jump or restart through Main Menu → Level Select / Settings / How To Play → back in any order, loops at frame 7785, and fills the screen with no bars at 16:9, 4:3 and wide phone ratios (cropped top/bottom). Resizing keeps it sharp and in place. Starting a level removes the menu canvas with no white flash; after Game Over / You Win! it starts from the beginning. No errors, leftover canvases, WebGL context warnings or growing memory after a few round trips to a level. Steady 60 fps on a mid-range phone. Check in Safari, Firefox and Chrome, and in the iOS/Android apps.
- Logo in the menu scene (Phase 43): the Main Menu matches `MAIN MENU.png` at 1920x1080 as before (logo 1518 px wide, top at 182 px; PLAY, SETTINGS and HOW TO unmoved at 443, 575 and 706 px), and stays in place and sharp at 4:3, wide phone ratios and while resizing. The letters' holes (B, O, A, R) are holes. The blink behaves as in Phase 27 (one piece about every 2 s, white then back to black in 0.15 s; every piece, never the same twice in a row, never two at once). Transitions: the logo fades, tints to yellow then red and shakes together with the buttons on PLAY / SETTINGS / HOW TO, and fades in with them when coming back from Level Select, Settings, How To Play or a finished level; a piece blinking during the screen-out fades to the tint. No logo on Level Select, Settings or How To Play, and no piece left white. A screen reader still reads BOUNCERBACK. Check in Safari, Firefox and Chrome, and in the iOS/Android apps.
- CRT on the menus (Phase 44): with OLD TV off, the menus look exactly as after Phase 43. With it on, the animation and the logo are curved like the arena (scanlines curving with the glass, red / blue fringes toward the edges, faint RGB stripes, slight vignette) with black rounded corners and edges outside the glass; the background still reads as `#D8D8D8` and its light-grey and white lines stay distinct (nothing clipped to white). Buttons, texts, credits and the How To Play instructions and drawing stay flat, sharp and fully inside the glass at 16:9, 4:3 and wide phone ratios (the How To Play text column's bottom-left and BACK, nearest the black corners, included), and clicks, taps and the controller work as before. On Settings, toggling OLD TV changes the background at once, without restarting the animation. The logo's blink and transitions still match the buttons. The game looks as after Phase 40 (`EDGE_COLOR` defaults to black); setting `EDGE_COLOR` to another color changes what's outside the glass on the arena and the menus, edge fade included. Scanlines don't shimmer or show moiré against the animation's lines. Steady 60 fps on a mid-range phone. Check in Safari, Firefox and Chrome, and in the iOS/Android apps.
- Mobile back button (Phase 45, Android; `adb shell input keyevent KEYCODE_BACK` or the system gesture): on Level Select, How To Play, Settings, Game Over and You Win! it goes to the Main Menu with the usual transition. During play it opens the Pause Overlay (music and SFX pause, as with `P`); pressed again it resumes (music and SFX continue). Repeated presses just toggle between the two; the level is never lost, and only EXIT TO MENU leaves it. During the 3-second start delay, the core collapse and the Game Over delay it does nothing. On the Main Menu and the Intro it leaves the app. During a screen transition it does nothing, and a fast double press never navigates twice. After a Try Again, a level start and a return to the menu it still works (no duplicate listener: one press, one action). Backgrounding the app still pauses the game. The browser build is unaffected.
- Capture burst (Phase 46): capturing an atom adds a ring in the atom's color at the center of the scene, behind everything: the containment ring, paddles, core and atoms are all drawn over it. For the first 0.1 s it is a small disc (the stroke has the core's radius as its width) fading in linearly to 50% opacity. From 0.1 s to 0.5 s it grows to 1.25 times the containment ring's radius (fast at first, slowing at the end) while its opacity falls linearly to 0, and it is gone at 0.5 s, as the atom reaches the core. The color is the atom's at the moment of capture (yellow at 3 charges up to red). Capturing several atoms in quick succession shows one ring per capture, each playing to the end without restarting or cutting another. A capture just before the timer ends finishes during the core collapse. Pausing freezes the rings and resuming continues them. The scene holds no ring afterwards (no growth in children or memory after many captures and a few Try Agains). The score, the `capture` SFX and the atom's pull-in are unchanged. Check with OLD TV on and off.
- Gameplay tips (Phase 47): level 1 starts straight away, as before. Level 2 (and TRY AGAIN on it) shows the HUD with score 0, full time and all the lives over an empty arena, with the capture tip in mixed case and READY below it, matching `GAMEPLAY TIPS.png` at 1920x1080 (tip top at 359px, 54px to READY). Nothing moves and the timer doesn't run until READY; READY fades the tip and the button out like a screen-out, taps during the fade do nothing, then the ring and core grow in and the 3-second start delay runs as usual.
- Additional game mechanics, first step (Phase 48): level 1 (`[]`): atoms stay white and gain no charge however many times they bounce, there are no pulses, a tap or click on the core does nothing (and places no paddle), the controller capture buttons do nothing and `capture` never plays; bounces still score `10 × level` and contained atoms `200 × level`. Levels 2–5 (`["atom capture"]`) behave as before. A level file with an unknown mechanic name (or a camelCase one like `atomCapture`) fails to load with a clear message. Pausing, resuming and TRY AGAIN keep the level's mechanics.
- Charged atom hold (Phase 49): in level 2 (`atom capture` only) a press on the core does nothing to the atom and the release captures it, as before. In levels 3–5, pressing on a charged atom crossing the core (mouse, touch, and each of the bottom face button, LT, RT, L3 and R3) stops it where it is, with no pulse, and it shakes vertically without stopping until released; the score rises while held, at the rate and in the steps of `chargedAtomHoldSettings.js`, each step showing on the HUD at once; releasing plays the usual capture (points, pull-in, burst, `capture` sound), and the shake stops. Holding for less than one step's worth of time still pays the points earned on release. Changing the step to a larger number gives bigger jumps with the same total. While an atom is held, pressing another input holds nothing: a second click or touch places a paddle and a second button does nothing, and releasing the second input captures nothing; only releasing the first one captures the held atom. A press with nothing capturable places a paddle (mouse, touch) or does nothing (buttons), and a button pressed with nothing capturable captures nothing on release even if an atom is crossing by then. Pause with an atom held: on RESUME the atom is captured at once, so none stays stuck. Timer reaching 0 while holding: the core collapse takes the atom with its containment points and the release does nothing. Losing the last life while holding: everything freezes, no errors on release. TRY AGAIN restarts with the mechanic.
- Supercharged launch sound: in level 4 or 5, every regular atom plays `launch`. Halfway through the level the supercharged atom plays `launch_super` once, and `launch` does not play for it (the two never overlap). Levels 1 to 3 never play `launch_super`. TRY AGAIN plays it again at the next halfway point. The SFX volume setting scales it, and pausing right after the launch pauses it like any other effect. Check in the production build too (hashed file name).
- Konami Code (Phase 53, Trust GXT pad): on Level Select with only tier 0 unlocked, up up down down left right left right on the d-pad unlocks every level at once (names replace the dashes) and nothing else happens: no level starts, the screen doesn't change. Entered again, every level but LEARN turns back to dashes; if the selection was on a level that got locked, it moves to the first button. The state survives a reload and an app restart; the high score and the settings don't change. An extra up at the start still works (up up up down down…); a wrong d-pad press, any other button or a stick push in the middle means starting over. The code does nothing on any other screen, and half a code entered there doesn't carry over to Level Select. Beating levels after the reset unlocks tiers as usual. Check in Chrome and Safari, and in the Android and iOS apps (also the first controller check in the native apps).
- Gamepad indicator (Phase 54): With no controller connected, the Main Menu matches the MAIN MENU - gamepad not detected mockup (as updated to "You can use a gamepad"): text, `?` drawing, the drawing's left edge 350px right of the center, and its top and bottom level with the SETTINGS top and the HOW TO bottom at 1920x1080. Pressing a button on a connected controller while on the Main Menu switches it at once to "Gamepad detected" with the full drawing (MAIN MENU mockup). Unplugging it switches it back at once. A controller already exposed (a button pressed on the Intro) shows "Gamepad detected" as soon as the Main Menu appears. It fades, tints and shakes with the buttons in the screen transitions to and from the Main Menu. It scales with the viewport and stays in place at other desktop aspect ratios (4:3, and a narrow window at the 0.4px `--u` floor). It isn't shown in the Android or iOS app, or in a mobile browser (the browser's device emulation with touch). The rest of the Main Menu is unchanged there. Controller navigation of the Main Menu is unchanged (PLAY → SETTINGS → HOW TO only).
- Blinking buttons (Phase 55): on launch, `ENTER BOUNCERBACK` blinks (1 s visible, 1 s invisible, hard on/off) inside its steady border, from the screen-in on; the headphones note doesn't blink. Holding the mouse on it shows the pressed look with the text still blinking; releasing makes the text steady at once, and it stays steady through the screen-out. On Level Select, on a fresh install, LEARN blinks and the locked rows show steady dashes. After beating LEARN, it's steady and the three tier 1 levels blink, all in sync; after beating one of them, only the other two blink. With every level beaten, nothing blinks. BACK, the Main Menu, Settings, How To Play, Game Over and You Win! buttons never blink. The buttons' borders and the layout never move, and the width is the same as before. With the controller, the selected level keeps blinking inside its double border; holding the bottom face button on it shows the inverted pressed look with the name still blinking. Activating a pending level (mouse click, tap, controller release) makes its name steady at once; it fades, tints and shakes steadily through the screen-out while the other pending names keep blinking. Back on Level Select after losing it (Game Over → Main Menu → PLAY), it blinks again; after winning it, it's steady. The Konami Code unlocking every level makes the newly unlocked unbeaten levels blink in sync with the others; entering it again turns them to dashes and LEARN blinks. Check in Safari, Firefox and Chrome, and in the iOS/Android apps.
- Paddle count per level (Phase 56): `npm run validate:levels` passes for every level (levels 5 and 6 set `count` to 4 since the implementation; the others leave it out). A level file with `"count": 0`, `-1` or `2.5` is reported as invalid by `npm run validate:levels`; `"count": "4"` too. With no `count`, play a level: two paddles at a time, the third removes the oldest, the warning turns the oldest red while dragging, exactly as before. Set `"count": 4` on a level temporarily: four paddles stay on the ring at once; the fifth removes the oldest; while dragging a fifth the oldest turns red, and with both controller sticks dragging the two oldest turn red. Revert the file afterwards. `"count": 1`: each new paddle replaces the previous one, and the set paddle turns red as soon as a new one is being dragged. `npm run lint` passes.
- Interstitial level fields (Phase 57): `npm run validate:levels` passes on the five level files.
- Interstitial level fields (Phase 57): With a temporary test PNG in `assets/interstitials/` (removed afterwards, not committed): a level copy naming it passes; one naming a missing file, a name with a folder, or a `.jpg` fails with a clear error line; `""` and `"  "` pass. The same cases in-game: the missing file makes the loader throw at startup with the level's number; blank gives `null`.
- Interstitial level fields (Phase 57): The game plays exactly as before (build and dev run, no console errors).
- Interstitial display (Phase 58, with a temporary test PNG named in a level): Losing that level: after the last life zoom, the picture replaces the arena at once, the HUD vanishes, and the music and any sound effect stop at once (silence until the result screen, no click). Winning: the same after the core collapse. A level with no picture (or a blank name) goes to the result screen with the usual transition, unchanged.
- Interstitial display (Phase 58, with a temporary test PNG named in a level): Contain fit at 16:9, 16:10 (Steam Deck size) and a wide phone shape, in portrait-sized windows during a resize too: the whole picture visible, centered, black bars.
- Interstitial display (Phase 58, with a temporary test PNG named in a level): OLD TV on: curved glass, scanlines and the rest on the picture; no zoom blur streaks. OLD TV off: flat and sharp.
- Interstitial display (Phase 58, with a temporary test PNG named in a level): Taps, clicks, Enter / Space and the controller during the lock time do nothing; a button held from gameplay doesn't continue; after it, a press and release continues; the result screen appears at once with its screen-in, shows the right score and hi-score, and its buttons don't react to that release. The result ambience plays on the result screen.
- Interstitial display (Phase 58, with a temporary test PNG named in a level): The level counts as won (Level Select) even if the app is reloaded while the picture is shown.
- Interstitial display (Phase 58, with a temporary test PNG named in a level): Mobile back button (Android) and Escape (desktop) do nothing on the picture. Auto-pause doesn't trigger on it.
- Interstitial display (Phase 58, with a temporary test PNG named in a level): Playing the same level again (TRY AGAIN) shows the picture again with no broken texture; no console errors or warnings; no leftover canvas after leaving.
- Interstitial display (Phase 58, with a temporary test PNG named in a level): On the Android emulator and the desktop build as well as the browser.
- Ring collapse ending (Phase 59): `npm run validate:levels` passes. A level file with `"ringCollapse": "yes"` is rejected.
- Ring collapse ending (Phase 59): Level 9, won: the core collapse plays with `vortex_creation` as before. Then the empty ring holds for `DELAY_SECONDS` and collapses with `ring_collapse`. Then eight rings sweep in from beyond the screen corners, each one faster and each sound higher and faster, back to back. Then the You Win! interstitial cuts in. Score, containment points and level progress are as before, and the result is saved.
- Ring collapse ending (Phase 59): The big rings start fully off-screen and enter from the corners, on 16:9, 16:10 (Steam Deck), 4:3 (iPad) and a phone in landscape.
- Ring collapse ending (Phase 59): The sequence keeps the same timing at 30, 60 and 120 fps (e.g. the browser's CPU throttling, or a high refresh rate display).
- Ring collapse ending (Phase 59): An atom escaping or being captured when the timer runs out finishes its fade during the ring collapse, and no life is lost.
- Ring collapse ending (Phase 59): Pause (button, Escape, Android back, app in background) does nothing during the core and ring collapses.
- Ring collapse ending (Phase 59): With OLD TV on and off, the rings collapse through the CRT as the rest of the arena does.
- Ring collapse ending (Phase 59): Every other sound effect still plays at normal speed after the ending (e.g. play level 9 again).
- Ring collapse ending (Phase 59): Levels 1–8: unchanged ending. Level 6 (Anticoherence): unchanged ending.
- Ring collapse ending (Phase 59): Losing level 9: the last life zoom and Game Over, unchanged.
- Final ring collapse sound (Phase 60): Level 9, won: every ring plays `ring_collapse`, faster each time, except the last big ring, which plays `ring_collapse_final` at normal pitch. It plays to its end during the pause, then the You Win! picture cuts in.
- Final ring collapse sound (Phase 60): `ring_collapse_final` plays once, never for the containment ring or another big ring.
- Final ring collapse sound (Phase 60): Playing level 9 again plays it again, the same way. No console warning about an unknown sound effect, in the dev run and in the production build (hashed file name).
- Final ring collapse sound (Phase 60): Levels 1–8 and Anticoherence: unchanged, and `ring_collapse_final` never plays.
- Phosphor persistence (Phase 61): OLD TV on: moving atoms leave fading trails, still shapes look exactly as with the effect left out, and nothing leaves a permanent ghost (after a long level, the background is pure black or `#550000` where nothing has been for a while).
- Phosphor persistence (Phase 61): Trails are the same length at 60 Hz and 120 Hz (or with the browser's frame rate throttled).
- Phosphor persistence (Phase 61): OLD TV off, the interstitials, the menus and the HUD are unchanged. Switching OLD TV mid-level works both ways. A resize mid-level doesn't break the image.
- Phosphor persistence (Phase 61): Touch input still lands where the shapes are shown (`toScene` unchanged).
- Phosphor persistence (Phase 61): No console warnings on leaving a level (teardown order: the final pass is destroyed before the history textures).
- Phosphor persistence (Phase 61): `npm run lint` passes.
- No paddles near the core (Phase 62): `npm run lint` and `npm run build` pass.
- No paddles near the core (Phase 62): In the browser, with the mouse and with touch (device emulation): in a capture level, a press inside the dead zone with nothing to capture does nothing; a press outside it places a paddle; a capture at the core still works; a drag started outside the dead zone follows the pointer inside it.
- No paddles near the core (Phase 62): Levels without capture: a press inside the dead zone does nothing.
- No paddles near the core (Phase 62): Charged atom hold and time-backwards levels: holding and creating atoms still work; a press on the core that can't hold or create does nothing.
- No paddles near the core (Phase 62): Controller: unchanged.
- Core press animation (Phase 63): `npm run lint` and `npm run build` pass.
- Core press animation (Phase 63): In every level, a mouse or touch press on the core shrinks it to 90% in 0.25 s and keeps it there while held; the release grows it back in 0.1 s. A quick tap shrinks it partly and grows it back from there. The outline keeps its width.
- Core press animation (Phase 63): It plays whatever the press does: capture, hold, atom creation (time-backwards level) or nothing. A press away from the core (a paddle) doesn't move the core.
- Core press animation (Phase 63): Controller: each capture button does the same. Two presses at once: the core grows back only after the last release.
- Core press animation (Phase 63): Pausing with the core pressed: on resume it grows back. Not during the start delay, the core collapse or the interstitials.
- Demo build (Phase 64): `npm run build:demo`: the check passes, and the build has only the four tracks of levels 1–4, the three menu and result tracks, `circles_1.png`, level 4's picture (the demo's own, since Phase 66), and the sound effects `bounce`, `capture`, `destroy`, `launch`, `vortex_creation` and `silence` (inside the script: it's under 4 kB).
- Demo build (Phase 64): Levels 1–4 play from start to end with music and effects, and with no "unknown sound effect" warning in the console. Level Select shows two rows (until Phase 65), also with the full game's progress saved in the browser.
- Demo build (Phase 64): `node scripts/check-demo-build.js` fails on a full build, and lists the files that shouldn't be there.
- Demo build (Phase 64): `npm run build`: all nine levels, all music, all sound effects, every picture a level uses. `npm run lint` and `npm run validate:levels` pass.
- Demo's locked levels (Phase 65): demo Level Select with nothing beaten, with levels 1–4 beaten, with the full game's progress saved, and after the Konami Code (once and twice): rows of 1, 3, 2, 2 and 1 buttons, with 5–9 always locked.
- Demo's locked levels (Phase 65): Clicking or tapping a locked level does nothing, and the controller goes from the last playable row to `<<< BACK`.
- Demo's locked levels (Phase 65): No name of levels 5–9 is in the demo's scripts. In the full build, Level Select doesn't change, and the Konami Code unlocks all nine levels.
- Demo's interstitial (Phase 66): demo: beating level 4 shows `bouncerback_grid.png` and the demo's text, inside the picture's width, at a desktop and a phone size; a tap continues to You Win!. Level 1 still shows `circles_1.png`.
- Demo's interstitial (Phase 66): Full build: level 4 shows `circles_2.png` with its own text, and neither the demo's picture nor its text is in the build. The demo build has neither of the full game's.
- Demo's interstitial (Phase 66): `npm run validate:levels` passes, and fails on a `demo` picture that doesn't exist.
- DEMO in the logo (Phase 67): `npm run dev:demo` at 1920x1080 with OLD TV off: a screenshot over the mockup matches, for the word and the buttons.
- DEMO in the logo (Phase 67): OLD TV on: DEMO gets the scanlines, curvature and color fringes with the letters. Switching OLD TV in Settings and coming back keeps it so.
- DEMO in the logo (Phase 67): Screen-in, screen-out (tint and shake in step with the letters), and DEMO steady while the letters blink, with the holes of the D and the O open throughout.
- DEMO in the logo (Phase 67): 1280x800, a wide phone shape and a small window: the word keeps its place relative to the K, and touches neither PLAY nor the gamepad indicator's text.
- DEMO in the logo (Phase 67): Full build: the logo is unchanged and the bundle doesn't contain the DEMO path. `npm run lint` passes.
- Interstitials' OLD TV look (Phase 68): with OLD TV off, the arena is drawn flat and the interstitial after it has the bloom and the CRT. A tap continues to the result screen as before. With OLD TV on nothing changes.
- FULL GAME button (Phase 69): demo: after level 4, You Win! shows FULL GAME, TRY AGAIN and MAIN MENU; FULL GAME opens the itch.io page in a new tab, and the game stays on You Win!. After levels 1–3, and on Game Over, only the two usual buttons. Nothing is cut off at 1280x720, 844x390 and 640x480.
- FULL GAME button (Phase 69): Controller: FULL GAME is selected on arrival. Check with a real one, in Chrome, Firefox and Safari, that the new tab opens: browsers may block a tab that doesn't come from a click, a tap or a key. The Credits screen's buttons work the same way.
- FULL GAME button (Phase 69): Full build: You Win! doesn't change, after level 9 included, and the itch.io address isn't in the build.
- FULL GAME on the Main Menu (Phase 70): demo: the five buttons match the MAIN MENU (demo) mockup, and the logo, DEMO, PLAY and the gamepad indicator are where they are in the full web game. Nothing is cut off or overlaps at 1920x1080, 1280x800, 844x390 and 640x480.
- FULL GAME on the Main Menu (Phase 70): it opens the itch.io page in a new tab, and the game stays on the Main Menu. The controller starts on PLAY and reaches it going down from CREDITS. The screen-in and screen-out include it.
- FULL GAME on the Main Menu (Phase 70): the full web build keeps its four buttons, and the desktop build its five with EXIT GAME last. The itch.io address isn't in the full build.
- FULLSCREEN button (Phase 71): Settings and Pause overlay at 1920x1080: `FULLSCREEN OFF` turns to `ON` on a click and the page goes fullscreen; leaving with `document.exitFullscreen()` flips the label with no click. The Settings buttons are at 238, 372, 506, 640 and 774px (first and BACK match the mockups to within about 6px).
- FULLSCREEN button (Phase 71): With the API disabled the button is gone and the other slots stay at 238, 372, 506 and 774px. Checked at 1920x1080, 844x390 and 640x480.
- FULLSCREEN button (Phase 71): Pause overlay in level 1: toggling fullscreen keeps the game paused, TIME stays visible above the panel, and RESUME works. Not checked: a real controller, Safari and Firefox, the Capacitor builds.
- CAPACITY (Phase 72): `capacity()` gives `0.0%` for 0, `99.9%` just under the ceiling, `100.0%` at and above it, and exact tenths aren't floored down. `npm run lint` and `npm run build` pass.
- CAPACITY (Phase 72): Game Over and You Win! in headless Chrome at 1920x1080, 844x390 and 640x480, and the demo's You Win! after level 4 with FULL GAME: everything fits. The buttons match the mockups; the score rows are 56px apart, against about 44px in the mockups (`row-gap` unchanged). The screens were opened directly, not reached by playing a level.
- Supercharged atom (Phase 73): `npm run lint`, `npm run validate:levels` and `npm run build` pass. With the engine's drawing and sound stubbed out, the atom spawns once at three quarters of the timer of levels 7, 8 and 9, and capturing it adds one life (from 4 and from 1, with the background black) while capturing another atom adds none. The level table changes only in levels 7 to 9. Not checked in the running game.
- Supercharged atom (Phase 73), in the game: Levels 7, 8 and 9: the supercharged atom appears once, with a quarter of the timer left, and not at the halfway point. Pausing doesn't change the moment. TRY AGAIN generates it again.
- Supercharged atom (Phase 73), in the game: Capturing it adds exactly one life to the HUD, with the mouse, touch and a controller, and also when a pause cancels the hold (the life comes on resume). Capturing any other atom adds none.
- Supercharged atom (Phase 73), in the game: With no life lost, the HUD shows one more than the starting lives, and its layout holds.
- Supercharged atom (Phase 73), in the game: On the last life, capturing it turns the background black; losing a life again turns it dark red.
- Supercharged atom (Phase 73), in the game: If it escapes, it costs a life as before. If it is held or still in the ring when the timer runs out, it scores the containment points and gives no life.
- Supercharged atom (Phase 73), in the game: Winning after the capture pays the lives bonus with the extra life included. TRY AGAIN starts with the level's own lives.
- Supercharged atom (Phase 73), in the game: The level table's maximum scores drop only in levels 7 to 9. Levels 1 to 6 play as before.
- Interrupted input (Phase 74), checked in headless Chrome with synthetic `pointerdown` / `pointercancel` events and a stubbed `navigator.getGamepads()`: a cancelled paddle drag leaves no outline and the next tap sets a paddle; a cancelled core press in a capture level captures nothing; a cancelled hold captures the atom and stops scoring. A controller disconnecting while a stick drags sets the paddle and pauses; while a capture button is down in a capture level, it captures and pauses; while holding, the atom is captured, scoring stops, and after RESUME nothing is held and the core is at full size. The reader, tested in Node: one release per button on a disconnect or takeover with `releaseOnLoss`, none without it, one `justDisconnected` poll.
- Interrupted input (Phase 74), still to check: on a phone (iOS and Android), start a drag or a hold, then the home or back gesture from the screen edge, and pulling down the notification shade. With a real controller: switch it off during play (hold level, stick drag); with two controllers, hold a button on one and take over with the other; in the menus, switching a controller off while pressing a button doesn't click it (not confirmed in the automated run).
