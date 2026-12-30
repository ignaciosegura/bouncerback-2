# Bouncerback — Implementation Plan

## Context

Bouncerback is a React + PixiJS + Capacitor game, documented in `AGENTS.md` and `docs/*`. The first three development cycles are implemented (see `docs/implementation-status.md`).

If this plan and another doc disagree, the other doc is the source of truth and this plan should be corrected.

---

## How this file works

This file holds only the phases still pending and the issues deferred for later. Completed phases are in `docs/archive/` (`cycle-1.md`, `cycle-2.md`, `cycle-3.md`), and the design decisions are in `docs/design-decisions.md`. New phases are planned here, numbered after the last one in `docs/implementation-status.md`; once a phase is done, its section and its verification items move to its cycle's archive file. The desktop & Steam cycle has its own numbering (Phase D1, D2…) and its own archive file, `docs/archive/desktop-steam.md` (see "Development Cycles").

---

## Development Cycles

Implementation is split into development cycles. The **first development cycle** builds a fully playable MVP in the browser: core navigation, audio, level data, the PixiJS game engine, and scoring. The following are deferred to the **second development cycle**:

- Pause game functionality and overlay (no Pause screen/button in cycle 1; the game simply runs until win/loss).
- Transitions between screens (all screen changes are immediate swaps in cycle 1).
- The native `capacitor/screen-orientation` hard lock (cycle 1 forces landscape via CSS/layout only; the "rotate your device" portrait overlay was later dropped, see Phase 11).
- VFX (`palette_invert`, `glow_pulse`, and the "one life left" dark red background). The `vfx` field stays in the level files as an empty array (`[]`) in cycle 1.
- Level unlocking (all levels are playable from the start in cycle 1).
- Results ambience track (Game Over and You Win! are silent in cycle 1: the music just fades out).
- Visual cue for capturable atoms (charge ≥ 3). In cycle 1 all atoms look the same.
- Mobile build (Capacitor `ios`/`android` packaging, native icons/splash, native orientation lock). Cycle 1 targets the web build only; Capacitor deps are installed in Phase 0 but `cap add`/`cap sync` and everything native happen in cycle 2.

The **third development cycle** started with game controller support (Phases 30–32). All cycle 2 phases are done or won't-do. The Time Goes Backwards feature (Phases T1–T6) was planned in `docs/time-goes-backwards-implementation-plan.md` and is complete.

The **desktop & Steam cycle** runs in parallel with the numbered cycles, on its own: the Electron desktop build and the Steam release planned in `docs/desktop-build.md`. Its phases are numbered separately (Phase D1, D2…) so they never clash with the main cycles' numbers, are listed in their own section of `docs/implementation-status.md`, and move to `docs/archive/desktop-steam.md` when done.

---

## Deferred Issues

Known issues the user chose to deal with later. Don't fix them unprompted.

- **Intro screen layout (noted 2026-09-30):** the note and the button don't match `docs/mockups/INTRO.png`. When measured, the note's box was at 368–400px and the button at about 497–567px, against about 415–447px and 506–573px (button centered) in the mockup. `src/index.css` uses `.intro-screen__note { margin-bottom: 96u }` and `.intro-screen .menu { margin-bottom: 145u }`, while the Phase 28 plan specified 59 and 91. When this is picked up, first check whether 96 and 145 were intentional.
- **Anticoherence atom escape (noted 2026-11-06):** the escape keeps its normal animation in the time-backwards level (Phases T1–T5) until a reversed version that still shows the player where the atom left is designed.
- **Anticoherence score balance (noted 2026-11-06):** creating atoms scores capture points with no limit, and hold points are paid while one is held, so tapping the core can inflate the high score shared by all levels. Accepted for now; review it if it turns out to be a problem.
- **FTP deploy safety (noted 2026-12-28, RT1-10 in `docs/red-team/report-1.md`):** `scripts/deploy-ftp.js` doesn't check the server's TLS certificate (`rejectUnauthorized: false`), and empties the remote `assets/` folder before uploading, so the live demo is broken during the upload, or for good if it fails halfway. The FTP settings are recent and work; the user chose to leave them as they are for now. When picked up: check the certificate by default (an explicit opt-out setting only if the host's certificate can't match `FTP_HOST`), and upload the new assets first, then the root files with `index.html` last, then delete the assets the new build doesn't use.
- **Automated tests (noted 2026-12-28, RT1-13 in `docs/red-team/report-1.md`):** there are none; the user sees them as a project of their own, for later. The plan drafted with the report: Vitest (it reads `vite.config.js`, so `virtual:game-content` resolves), test files next to their modules, no DOM library (stub `localStorage` and `navigator.getGamepads()`), pure logic only. First modules to cover: `scoring.js`, `timeBackwards.js`, `levelLoader.js` (and the shared level validation of Phase 77), `levelProgress.js`, `highScore.js`, `konamiCode.js`, `GamepadReader` (with the cancel reports of Phase 74).

---

## Pending Phases

### Red-Team Report 1 fixes (Phases 74–82) — overview

The fixes for the issues found by `docs/red-team/report-1.md` (IDs RT1-01 … RT1-15, referenced in each phase). Each phase says which of its choices are confirmed with the user; **the ones marked "proposed" must be confirmed before that phase is implemented**, then marked "(confirmed with the user)".

Suggested order: the High issues first (74–76), then 77–81 in any order. Phase 82 goes last: it's the largest change and needs checking by ear. RT1-11 is Phase D7, in the desktop & Steam cycle. RT1-10 (FTP deploy) and RT1-13 (tests) are deferred (see "Deferred Issues"). RT1-15 needs no code, only the device check listed in the report.

When a phase is done, set its issues to "Fixed (Phase N)" in the report's summary table, then archive the phase as usual (to `docs/archive/cycle-3.md`) and mark it in `docs/implementation-status.md`.

---

### Phase 74 — Interrupted input (RT1-01, RT1-02)

**Progress:** the touch part (RT1-01) is done: `GameEngine.onPointerCancel()`, with its docs in `game-rules.md` ("Paddles", "Charged atom hold") and `design-decisions.md` ("Gameplay"), verified with the automated Chrome run below. The controller part (RT1-02) is pending, and its two proposed choices still need confirming. The shared `cancelInput()` below is still to be extracted from `onPointerCancel()` when the controller part is done.

**Goal**

An input that ends without a release (a touch the system cancels, a controller that disconnects or is replaced) never leaves a paddle, the core or a hold stuck. A controller that disconnects during play pauses the game.

**Choices**

The first two are confirmed with the user; the last two are proposed.

- **A cancel isn't a release.** A cancelled drag places no paddle: its outline disappears, since the system took the touch, not the player. A pending capture (atom capture mechanic) doesn't fire.
- **A cancelled hold ends as a pause ends it:** the held atom is captured and the hold's points are paid (`docs/game-controller.md`: "Pausing cancels the hold: the held atom is captured when the game resumes"). In ANTICOHERENCE the created atom is launched, as on a release. Rejected: letting a held atom go back to moving, which would be a new rule for players to learn.
- **A controller that disconnects during play pauses the game**, like losing focus (only while playing, as every pause). A controller taken over by another doesn't pause: that's the player's choice.
- **The controller reader reports cancelled buttons apart from released ones**, so a disconnect can never click a menu button. The menus keep what they do now (`menuNavigation.js` cancels a held menu press).

**Implementation**

- `src/game/GameEngine.js`:
  - A native `pointercancel` listener (PixiJS v8 doesn't forward it), added in `bindInput()` and removed in `destroy()`. The native `pointerId` is the one PixiJS's events carry; check it while implementing.
  - One `cancelInput(input)` path, shared by pointers and controller inputs: removes the input from `coreInputs`, `corePresses` and `heldCaptureButtons` without capturing; ends the hold if this input holds it (`releaseHold()`); drops its dragged paddle (`releaseDraggedPaddle()`) and calls `updatePaddleWarnings()`.
  - `handleGamepad()`: cancelled buttons and sticks go to `cancelInput()`; a disconnect pauses.
- `src/input/gamepad.js` (`GamepadReader`): when the active controller disappears or another one takes over, the buttons that were down are reported for one poll by a new `wasCancelled(button)`, while `wasReleased()` stays false for them; an engaged stick lost the same way is reported in `stick(name)` as `cancelled`; a disconnect with no controller left is reported for one poll (`justDisconnected`).

**Docs**

- `docs/game-controller.md`: "Gameplay" (a disconnect pauses), "How controllers are read" ("Presses, not holds": a button down when its controller goes away is cancelled, not released).
- `docs/game-rules.md`, the "Charged atom hold" and "Paddles" sections: what a cancelled touch does.
- `docs/design-decisions.md`, "Gameplay" and "Game controller": the choices above.

**Verification**

- Automated Chrome run: a synthetic `pointerdown` on the canvas, then a `pointercancel` with the same `pointerId`, while dragging a paddle, while pressing the core in a capture level and while holding an atom in a hold level: nothing stays stuck (no outline, the core grows back, the hold ends with its capture), and the next touches work normally.
- On a phone (iOS and Android): start a drag or a hold, then the home or back gesture from the screen edge, and pulling down the notification shade.
- Controller: in a hold level, hold a capture button and switch the controller off: the game pauses, and after RESUME nothing is held and the core is at full size. The same while dragging a paddle with a stick. With two controllers: hold a button on one, take over with the other. In the menus, switching a controller off while pressing a button doesn't click it.

---

### Phase 75 — When the game can't run (RT1-03, RT1-14)

**Goal**

If the graphics can't start, or a React screen hits an error, the player sees a short message and has a way back, instead of a frozen or blank screen. A lost WebGL context is survived.

**Choices** (the Game screen message is confirmed with the user; the rest is proposed)

- **WebGL only, said explicitly:** `preference: ['webgl']` in both PixiJS applications. The array form makes PixiJS throw instead of falling back to WebGPU or the Canvas renderer, which the GLSL post-processing can't use.
- **Game screen** (confirmed with the user): the failure is caught and reported to React, which shows a one-line message and a `<<< MAIN MENU` button in place of the tip, laid out like the Gameplay Tips (mockup `GAMEPLAY TIPS`). The text is `GRAPHICS NOT SUPPORTED`, uppercase like every other menu text. The back button and Escape go to the Main Menu from it.
- **Menu scene:** a failure is caught and logged; the menus work without their background, as they would now but with no unhandled error.
- **Error boundary** around the app, showing the same kind of message (`SOMETHING WENT WRONG`, to confirm) and a `RELOAD` button. React only offers error boundaries as class components, so this is the one class component in the project.
- **Lost WebGL context:** the game pauses when the context is lost during play. When it's restored, the post-processing chain is rebuilt (`buildPostProcessing()`) and the frame redrawn, in the game and in the menu scene, unless the device check in the report shows PixiJS restores everything by itself.

**Implementation**

- `src/game/GameEngine.js`: `mount()` catches failures from `app.init()` and from building the scene, cleans up what exists, and emits `onError`; `destroy()` copes with a failed mount; `webglcontextlost` / `webglcontextrestored` listeners on the canvas (pause, rebuild), removed in `destroy()`.
- `src/screens/GameScreen.jsx`: on `onError`, the message and its button; `backRef` / `escapeRef` go to the Main Menu while it's shown.
- `src/menu/MenuScene.js`: `mount()` catches and logs; the same context listeners.
- `src/components/ErrorBoundary.jsx` (new), wrapping `<App />` in `src/main.jsx`.

**Docs**

- `docs/navigation.md`: the failure message on the Game screen and its way back; the error screen.
- `docs/graphical-specs.md`: only if the message needs layout rules beyond the Gameplay Tips'.
- `docs/tech-stack.md`, the Post-processing row: WebGL only, no fallback renderer.
- `docs/coding-style.md`, "React components": the error boundary as the one class component, and why.
- `docs/project-structure.md`: `ErrorBoundary.jsx`.
- `docs/design-decisions.md`: the choices above.

**Verification**

- Chrome started with `--disable-webgl`: the Intro and the menus work with no background and no unhandled error; starting a level shows the message, and its button, the back button (Android) and Escape (desktop) return to the Main Menu.
- An error thrown on purpose in a screen's render (then removed) shows the error screen; `RELOAD` brings the game back on the Intro.
- The report's context-loss check: `app.renderer.context.forceContextLoss()` from DevTools in a level (OLD TV on and off) and on the menus, then a real long backgrounding on an Android and an iOS device. The game pauses, and after RESUME the arena and its effects are drawn correctly.

---

### Phase 76 — The Konami Code keeps the real progress (RT1-04)

**Goal**

The Konami Code can never erase what a player earned.

**Choices** (confirmed with the user; they change the Phase 53 behavior)

- **The code unlocks without touching the progress.** It turns on a separate saved switch, "every level unlocked", on top of the real progress; entered again, it turns the switch off and the real progress shows again. Levels beaten while it's on are recorded in the real progress as usual. Testers who need a fresh install clear the saved progress instead (the methods already in `docs/info-for-testers.md`).
- Rejected: keeping today's reset only in development builds (`import.meta.env.DEV`), and keeping it as it is.
- Saved progress from before this change can't tell an unlock earned by playing from one made with the code: it stays as it is.

**Implementation**

- `src/game/levelProgress.js`: a second saved value, `bouncerback.allLevelsUnlocked`, through `utils/savedData.js`. `getLevelProgress()` adds `allUnlocked` to the progress, `isLevelUnlocked()` honors it, and `toggleAllLevelsUnlocked()` only flips it. `registerLevelWin()` writes the real progress only.

**Docs**

- `docs/game-rules.md` ("Konami Code" and "Web demo" bullets), `docs/game-controller.md` (Konami Code bullet), `docs/info-for-testers.md` ("Konami Code", and how to get a fresh install), `docs/design-decisions.md` (the change and its reason).

**Verification**

- With a simulated controller on Level Select: from a fresh install, the code unlocks every level, and again locks them back; with one level beaten, the code twice keeps it beaten; with every tier earned by playing, the code twice changes nothing. The same in the demo build.

---

### Phase 77 — One level validator (RT1-05)

**Goal**

`npm run validate:levels`, the build and the game apply the same rules, so a level the game would refuse can't be built.

**Choices** (proposed)

- **The rules live in one pure module,** used by the game, the validation script and the Vite plugin. It takes the schema and the list of existing pictures as arguments, so it imports neither `virtual:game-content` nor JSON, and Node scripts can load it.
- **The script keeps Ajv** as the complete JSON Schema check and adds the shared rules. The game keeps its small schema checker (Ajv at run time would weigh on the bundle); the verification checks that both agree on the shipped levels and on broken ones.
- **The build fails on an invalid level**: the Vite plugin validates the build's levels (the demo's with their `demo` replacements), so `build`, `build:demo`, `cap:sync` and the desktop builds stop with the same messages as `validate:levels`.

**Implementation**

- `src/game/levelValidation.js` (new): `checkSchema`, the range rules of today's `checkRanges`, the tier-gap check over a set of levels, and the mechanics agreement check, moved out of `levelLoader.js`.
- `src/game/levelLoader.js`: uses it; its behavior is unchanged.
- `scripts/validate-levels.js`: Ajv, then the shared rules on each file and on its demo version, then the tier check on the full set and on the demo set.
- `scripts/vite-game-content.js`: `gameContent()` validates and throws with every problem listed.

**Docs**

- `AGENTS.md`, "Level Files": `validate:levels` runs the same checks as the game, and the build refuses invalid levels.
- `docs/project-structure.md`: `levelValidation.js`. `docs/tech-stack.md`, "Game content and the web demo": the build-time check.

**Verification**

- The report's broken file (16-character name, `paddles.angle: 400`, `duration: 0`) fails `validate:levels` with three messages; copied into `src/levels/`, it makes `npm run build` and `npm run build:demo` fail with the same messages (then removed).
- Every shipped level passes; the game and the demo are unchanged.

---

### Phase 78 — Pausing and silence while the player is away (RT1-07)

**Goal**

A level never starts playing while the player is away, and the music never plays on while the app or tab is in the background.

**Choices** (proposed)

- **A refused auto-pause is caught up:** when play starts (both start paths), the game pauses at once if the page is hidden or the window doesn't have focus.
- **Silence in the background, on every screen:** the music and the sound effects are muted while the app or the tab is in the background, and unmuted when it comes back, through Howler's global mute. It's separate from the volume settings and from the game's pause, so it changes neither: a paused level stays paused until RESUME.
- **Triggers:** `visibilitychange` on the web and the desktop, the Capacitor app state in the native apps.

**Implementation**

- `src/game/GameEngine.js`: one `startPlaying()` shared by `updateStarting()` and `updateStartingBackwards()` (state, track, first update), ending with the focus check.
- `src/audio/soundManager.js`: `setBackground(on)` (`Howler.mute(on)`).
- `src/native.js`: an `onAppActiveChange(handler)` listener (a no-op in the browser), next to the existing `blur` dispatch.
- `src/App.jsx`: one effect connecting `visibilitychange` and `onAppActiveChange` to `setBackground()`.

**Docs**

- `docs/audio-map.md`, "Audio Lifecycle Rules": the background mute.
- `docs/navigation.md` or `docs/game-rules.md`, wherever the auto-pause is described: the catch-up at the start of play.
- `docs/design-decisions.md`: the choices.

**Verification**

- Desktop Chrome with two windows side by side: press READY, then click in the other window during the start delay: when play starts, the level is paused.
- A hidden tab on the menus mutes the music; back on the tab, it continues where it was.
- On Android: the home button on the Main Menu → silence; back → music. On iOS the same, plus the report's interruption check (a phone call or Siri in the menus and in a paused level).

---

### Phase 79 — Score updates and the high score (RT1-08)

**Goal**

A hold costs React one small update per frame at most, and nothing in `localStorage` is read during play.

**Choices** (proposed)

- **The engine sends the score at most once per frame:** score changes are collected and emitted at the end of the frame. The HUD still shows every point, which the hold's score step setting already accepts.
- **`App` doesn't follow the high score during play.** The HUD already shows `max(high score, score)`; `App` reads the saved high score again when the player leaves the Game screen.
- **The high score is still saved the moment it's beaten,** as `docs/design-decisions.md` says, but `highScore.js` keeps the value in memory, so checking a score doesn't read storage. It reads storage again when a level starts, so a record set in another tab isn't overwritten by a lower one.

**Implementation**

- `src/game/GameEngine.js`: `addScore()` marks the score as changed; the end of `update()` emits it, and `end()` emits it before the result.
- `src/App.jsx`: `registerScore` only calls `beatHiScore()`; the high-score state is refreshed on screen changes away from the Game screen.
- `src/game/highScore.js`: the in-memory value, read at the start of a level.

**Docs**

- `docs/design-decisions.md`, "High score": the in-memory value (the rule itself doesn't change).

**Verification**

- React DevTools Profiler during a long hold in a hold level, above the high score: `App` doesn't render during play; `GameScreen` renders at most once a frame.
- No `localStorage` reads during play (logged by a temporary wrapper).
- The high score is right on the HUD, on the result screens, after leaving a level from the Pause overlay, and after a reload.

---

### Phase 80 — No waits without a way out (RT1-09)

**Goal**

Neither a screen transition nor a slow end-of-level picture can freeze the game.

**Choices** (proposed)

- **Screen transitions get a fallback timer.** If the end of a screen-out or a screen-in hasn't been reported a margin after its length, `App` goes on as if it had. The animations stay the normal path; the timer only rescues a stuck one, and only one of the two can act per step.
- **The transition lengths move to one JS module,** used by `App.jsx` and `MenuLogo.js` (which already repeats them); `index.css` points to it in its comment, as it points to `MenuLogo.js` now.
- **The end-of-level picture gets a load time limit** (a new value in `interstitialSettings.js`): past it, the level ends without its picture, as when it fails to load. The comment above `end()` is corrected.

**Implementation**

- `src/transitionTimings.js` (new; the place is to confirm): the screen-out and screen-in lengths.
- `src/App.jsx`: the fallback timer in `navigate()` and at the swap, cleared by `handleTransitionEnd()` and on unmount.
- `src/menu/MenuLogo.js`: imports the lengths.
- `src/game/GameEngine.js`: `end()` waits for the picture or the time limit, whichever comes first.

**Docs**

- `docs/navigation.md`, end-of-level interstitial: no picture after the time limit.
- `docs/graphical-specs.md`, "Screen transitions": where the lengths live.
- `docs/project-structure.md`: the new module.

**Verification**

- With the screen animations turned off in DevTools (`animation: none` on the screens), every navigation still completes after the fallback; with them on, transitions are unchanged and no screen is swapped twice.
- With the picture's request blocked (DevTools request blocking, after the level has started), the result screen comes after the time limit; normally, the picture shows as before.

---

### Phase 81 — Sound voice bookkeeping (RT1-12)

**Goal**

The sound manager's list of live voices stays exact, and no listener outlives its voice.

**Implementation**

- `src/audio/soundManager.js`: `trackVoice()`'s forget step removes both of its listeners (`howl.off('end', …, id)` and `howl.off('stop', …, id)`). A looping voice doesn't listen for `end` (Howler emits it on every cycle); it's forgotten when it's stopped (`stopLoopSfx()`, `stopAllSfx()`).

**Docs**

- None beyond the report's status.

**Verification**

- In DevTools, the Howls' listener lists (`_onend`, `_onstop`) stay flat over a whole level.
- The hold loop still fades in and out; pausing during a hold, the end-of-level silence and leaving a paused level all still stop every sound.

---

### Phase 82 — Game time follows the music (RT1-06)

**Goal**

The beat grid the game plays on stays on the music's beat, whatever the network, the device or the frame rate, as `docs/design-decisions.md` ("Capture window pulse") assumes.

**Choices**

- **The start waits for the music** (confirmed with the user). The start delay doesn't end until the level's track is loaded and decoded (Howler's `loaded` state: with Web Audio, its `load` event comes after decoding); while it waits, the ring and the core stay as at the end of the start animation, with nothing else shown. So that a broken track can't freeze the game (see RT1-09), if it fails to load, or hasn't loaded after a time limit (a setting), the level starts without it.
- **Game time is pulled toward the music while playing** (proposed; **still to confirm**). Each frame compares the game time with the track's position (`howl.seek()`) and runs the game slightly faster or slower to close the gap, with a capped rate (settings in a new `musicSyncSettings.js`, for example at most a few percent), so atoms never jump. The timer, the spawns, the paddles and the pulses all follow the corrected time. Without it, the wait fixes a late start but not the drift from long frames.
- **No audio output latency compensation** (Bluetooth headphones) for now (confirmed with the user).

**Implementation**

- `src/audio/soundManager.js`: `isTrackReady(name)` (loaded, or failed to load) and `trackPosition(name)` (seconds, or null when not playing).
- `src/game/GameEngine.js`: the two start paths hold until the track is ready or the time limit; `updatePlaying()` scales its `dt` by the correction; pause and resume unchanged.
- `src/game/musicSyncSettings.js` (new): the correction's cap, the gap ignored as noise, the load time limit.

**Docs**

- `docs/design-decisions.md`, "Capture window pulse" and "Timing math": how game time follows the music.
- `docs/audio-map.md`, "Audio Lifecycle Rules": the start waits for the track.
- `docs/game-rules.md`, wherever the start delay is described: it can last longer while the music loads.
- `docs/project-structure.md`: `musicSyncSettings.js`.

**Verification** (by ear, with the gap logged)

- Web demo build with DevTools network throttling (Slow 3G): the level waits for its track, then the pulses are on the beat.
- With CPU throttling and a forced 300 ms stall during a level (a busy loop from the console), the gap closes within a few beats, with no visible jump.
- LEARN and ANTICOHERENCE: the music and the timer end together.
- Pausing and resuming many times during a level doesn't add up to any drift.
- On a fast connection, the start of a level feels exactly as before.

---

### Phase D1 — Desktop test build for the Steam Deck

**Goal**

A native Linux x64 build of the game, wrapped in Electron, that can be copied to the Steam Deck by hand and run there, to see how the game behaves on the Deck's hardware before any Steam work. This is step 2 of "Suggested order" in `docs/desktop-build.md`.

Out of scope: Steamworks, the overlay, Proton, Steam depots, Windows and macOS builds, signing, CI, and the desktop game changes of `docs/desktop-build.md` section 3 (quit option, keyboard controls, window size memory, save files). The game runs exactly as in the browser; this phase only wraps it and collects feedback. The feedback decides what the next phases fix first.

**Choices** (confirmed with the user)

- **Packaging tool: electron-builder.** It builds Linux, Windows and macOS packages from one config, which the later phases need, and it is the usual choice for Electron games on Steam. Electron Forge was the alternative; it adds a more opinionated project layout for no gain here.
- **Electron 44**, pinned to an exact version: its latest patch at implementation time (44.9.3 when planned). Electron 45.0.0 came out on 2026-10-21, too fresh to start on; moving up is a later, separate step.
- **Output: a `.tar.gz` of the unpacked app**, not an AppImage. An archive keeps the files' executable permissions through a USB stick formatted as exFAT or FAT, it needs nothing on the Deck to run (an AppImage needs FUSE), and it is closest to what goes into a Steam depot later.
- **Built on the Mac.** electron-builder can make the Linux x64 package on macOS, since the game has no native modules. No Linux machine or CI needed yet.
- **The game is served through a custom `app://` protocol**, not opened as `file://`. Under `file://` Chromium blocks or limits `fetch` / XHR, which Howler and the hashed asset URLs rely on, and the page has no stable origin for `localStorage`. With `app://bouncerback/` the build behaves like the deployed web site, and the saved data (settings, unlocked levels, high score) lives in one fixed place.
- **X11 forced on Linux** (`--ozone-platform=x11`). Recent Electron versions choose Wayland on their own when they find it; the Deck's Game Mode (gamescope) runs games through Xwayland, and the overlay approach planned later (`steamworks-ffi-node`) needs X11. Using X11 from the start means the test matches what will ship.
- **Fullscreen from launch.** F11 toggles windowed mode for testing on a desktop. No menu bar.

**Implementation**

- `package.json`:
  - `electron` and `electron-builder` as exact-version dev dependencies.
  - `"main": "electron/main.js"` (Electron's entry point; Vite ignores it).
  - Scripts: `desktop:start` (`vite build`, then run Electron on it, for a check on the Mac before copying) and `desktop:build:linux` (`vite build`, then `electron-builder --linux tar.gz --x64`).
- `electron/main.js` (new folder; ES module, like the rest of the project):
  - Registers the `app://` scheme as privileged (standard, secure, fetch, streaming for audio) and serves files from `dist/` through it, refusing any path that leaves `dist/`.
  - Creates one `BrowserWindow`: fullscreen, black background (no white flash at start), no menu bar, the window title "Bouncerback", context isolation and the sandbox on, no Node in the page, no preload.
  - Loads `app://bouncerback/index.html`.
  - Links that open a new window (the Credits screen's LICENSES button) go to the system browser (`shell.openExternal`), and the app never opens a second Electron window.
  - F11 toggles fullscreen. Ctrl+Shift+I opens DevTools (test build convenience; reconsider before release).
  - On Linux, appends the `ozone-platform=x11` switch.
  - At startup writes a short `launch-info.txt` to the app's user-data folder (`~/.config/bouncerback/` on Linux): Electron and Chromium versions, `app.getGPUFeatureStatus()`, the display size and scale factor. On the Deck in Game Mode there are no DevTools at hand, so this is how to tell whether WebGL is hardware-accelerated.
- `electron-builder.json` (new): app ID, product name `Bouncerback`, executable name `bouncerback`, Linux target `tar.gz` x64, icon from `assets/native/icon-only.png`, output to `release/`. Packs only `dist/` and `electron/`: the game is fully bundled by Vite, so no `node_modules` go into the app (in particular none of the Capacitor packages). Check the archive's contents and size after the first build.
- `.gitignore`: `release/`.
- No change in `src/`. On Electron, `Capacitor.isNativePlatform()` is false, so `src/native.js` already does nothing, as in a browser.

**Running it on the Deck** (goes into `docs/desktop-build.md`, "Test builds")

1. On the Mac: `npm run desktop:start` to check the build, then `npm run desktop:build:linux`; the archive is in `release/`.
2. Copy the archive to the Deck (USB stick, or a network share in Desktop Mode) and extract it, e.g. to `~/Games/Bouncerback/`, keeping the permissions (Dolphin's "Extract here" does).
3. **Desktop Mode:** run `./bouncerback` from the folder (double click, or from Konsole to see the console output). If it stops at once with a message about the sandbox (`chrome-sandbox`), try `./bouncerback --no-sandbox` and note it in the feedback: it is fixed in the packaging, not on the Deck.
4. **Game Mode:** Game Mode can only start things from the Steam library, so in Desktop Mode add the executable as a non-Steam game (Steam → Add a Game → Add a Non-Steam Game → Browse). It is still the native Linux build with no Steamworks and no Proton (check that "Force the use of a specific Steam Play compatibility tool" stays off). Then switch to Game Mode and start it from the library. Steam Input will give the game a virtual controller, as it will on release.

**Feedback to collect** (on the Deck, in both modes unless noted; results go into `docs/desktop-build.md`, "Steam Deck test results")

- Starts? Time to the Intro; any white flash; the console output and `launch-info.txt` (WebGL and GPU status).
- Fullscreen at 1280x800: is the whole UI scaled correctly at 16:10, nothing cut off, menu background cropped as expected; the arena and the CRT glass fit.
- Text legibility at the Deck's size: HUD, credits, How To Play, the tips (the smallest text).
- Performance (Game Mode: the Deck's performance overlay, Quick Access → Performance, shows FPS and GPU load): smooth 60 fps in menus and in level 9, with OLD TV off and on; the last life zoom; any stutter when a level starts. Battery draw if visible.
- Audio: music and effects play, no crackle, volume steps work; audio after the Deck sleeps and wakes.
- Controller: is the built-in controller seen by the game at all in Desktop Mode (where Steam applies its desktop configuration) and in Game Mode; menus (d-pad, A to activate, B to go back), gameplay (both sticks, captures, holds), pause with the menu button; does any button do something in Steam and in the game at once.
- Main Menu gamepad indicator: shown or hidden on the Deck (it hides on touch-only devices, and the Deck has a touchscreen and trackpads), and does it switch to "Gamepad detected".
- Touchscreen: menus and gameplay by touch; trackpad as mouse in Desktop Mode.
- Saved data survives closing and reopening (OLD TV, volumes, unlocked levels, high score).
- Pause when leaving the game: Steam button / Quick Access in Game Mode, switching windows in Desktop Mode.
- Quitting: in Game Mode, Steam button → Exit game; in Desktop Mode, closing the window. Does it close cleanly (no process left running)?
- Credit links: what happens on each mode (Game Mode has no desktop browser in front).
- Sleep and resume during a level and in the menus.

**Docs** (as part of the implementation)

- `docs/desktop-build.md`: a "Test builds" section (how to build, copy and run, as above) and an empty "Steam Deck test results" section with the feedback list, to fill after the test. Tick the first pass of section 5's Linux row where it applies.
- `docs/project-structure.md`: `electron/`, `electron-builder.json`, `release/`.
- `docs/tech-stack.md`: the Desktop Packaging row (electron-builder, the `app://` protocol); the development environment table gets a Desktop row (nothing beyond Node and npm; the Linux build is made on the Mac).
- `AGENTS.md`: `docs/desktop-build.md` added to the Documentation Map (read it when building, running or changing the desktop build or the Steam integration), and `electron/` noted as the desktop wrapper's main process, outside the React / PixiJS split (it never touches game state).
- `docs/design-decisions.md`, "Desktop build (Steam)": electron-builder, Electron 44, tar.gz, `app://`, forced X11, with their reasons.
- `docs/implementation-status.md`: Phase D1, in the desktop & Steam section.

**Verification**

- On the Mac: `npm run desktop:start` opens the game fullscreen, with no white flash, no menu bar and no console errors; it plays as in the browser (music from the Intro button, menus, a level with the controller and the mouse, OLD TV on and off). The credit links open in the default browser and no second window appears. F11 leaves and re-enters fullscreen. Settings and progress survive a restart. `launch-info.txt` is written. The web build (`npm run build`, `npm run dev`) and the mobile builds (`npm run cap:sync`) are unchanged.
- `npm run desktop:build:linux` produces a `.tar.gz` in `release/` containing an executable `bouncerback`, with no `node_modules` from the project inside the app archive.
- On the Deck: the steps in "Running it on the Deck" work in both modes, and every item in "Feedback to collect" has an answer written into `docs/desktop-build.md`.

---

### Phase D6 — Fullscreen toggle on desktop

**Goal**

The same button, in the Electron build, controlling the real window. Completes the "Window behavior: fullscreen toggle, windowed resizing…" item of `docs/desktop-build.md` section 3 (the remembered window size stays out of scope).

**Choices**

- **The window state lives in the main process**, the only one that can change it, and the page asks and listens through the preload bridge. Same pattern as `quit`: no `ipcRenderer` exposed, only named functions, and messages accepted only from `app://bouncerback/` pages (`event.senderFrame.url`).
- **Starts fullscreen, as now, unless the player chose otherwise last time.** The choice is saved in the main process (a small `settings.json` in `app.getPath('userData')`, read before the window is created), not in the page's `localStorage`: the window must open in the right mode on the first frame, with no flash from fullscreen to windowed. This is the first desktop-only saved value; it is not mixed into the game's saved data (the web and mobile builds don't have it).
- **Windowed mode** opens as a resizable 1280x720 window centered on the screen, with a 16:9-friendly minimum (e.g. 640x360). The UI already scales with the viewport and was checked at several sizes, so nothing else is needed. The remembered window size and position are not part of this phase.
- **F11 and the button are the same thing:** F11 keeps working (`before-input-event` in `electron/main.js`) and calls the same function, so the label can't disagree with the window. The label follows the window's `enter-full-screen` / `leave-full-screen` events, which also cover the OS's own ways out (macOS green button, Win+Up, Alt+Enter, window managers).
- **Escape still doesn't leave fullscreen** (`docs/navigation.md`, "Desktop Escape key"): the button and F11 are the ways.
- **Steam Deck Game Mode:** the button is shown there like anywhere else, with no special case. Many games offer windowed mode on the Deck without knowing the device, and gamescope handles the window; what the Deck does with it is only noted in the Phase D1 test results.
- **Controller on desktop:** works, since Electron needs no user gesture for fullscreen, unlike the browser.

**Implementation**

- `electron/main.js`: a `getFullscreen` handler (`ipcMain.handle`) and a `setFullscreen` handler (`ipcMain.on`), both checking the sender; the window's `enter-full-screen` / `leave-full-screen` events send `fullscreen-changed` with the state to the page and save it; F11 reuses the same setter; read the saved choice and pass `fullscreen` plus the windowed size and `show: false` until `ready-to-show` if a flash shows up.
- `electron/preload.cjs`: `getFullscreen()`, `setFullscreen(on)` and `onFullscreenChange(callback)`, the last wrapping `ipcRenderer.on` and returning an unsubscribe function, so the event object never reaches the page.
- `src/desktop.js`: thin wrappers of the three bridge calls (no-ops without the bridge).
- `src/fullscreen.js` (from Phase 71): in the desktop build, `canToggleFullscreen()` is true, and the other four functions go through `src/desktop.js` instead of the browser API. `isFullscreen()` is async on desktop; initialize the React state from the bridge's answer on mount, or expose the initial value synchronously from the preload (read once at load) to avoid a wrong first label.
- `docs/desktop-build.md`: update "Test builds" ("starts fullscreen unless it was left windowed"), tick the section 3 row, and add a line to "Steam Deck test results" to note what the toggle does there. Mention the saved `settings.json`'s location next to `launch-info.txt`.
- `docs/design-decisions.md`: the choices above, under "Desktop build (Steam)".
- `docs/project-structure.md`: only if a new file is added.
- `docs/implementation-status.md`: Phase D6 in the desktop & Steam section, when done.

**Verification** (on the Mac; Windows under CrossOver where it applies; Deck in Phase D1's test)

- Fresh start: fullscreen, label `FULLSCREEN ON`. Button to windowed: a 1280x720 window, label `OFF`, UI scaled, no artifacts in the CRT or the menu background; resize the window; back to fullscreen.
- F11, the macOS green button and Ctrl+Cmd+F all keep the label right.
- Quit while windowed and relaunch: it opens windowed with `OFF` and no flash; the same for fullscreen. A missing or corrupt `settings.json` falls back to fullscreen.
- Pause overlay in a running level: the toggle works and the game stays paused; Escape never leaves fullscreen; the controller can press the button.
- The web, demo and mobile builds are unchanged by D6 (no bridge: the web path of Phase 71 runs).

---

### Phase D7 — Desktop release hardening (RT1-11)

**Goal**

The desktop build closes the three loose ends found by `docs/red-team/report-1.md` before the Steam release: DevTools open to every player, a second copy of the game running on the same saved data, and a black window with no way out when the page crashes.

**Choices** (proposed)

- **DevTools only on request:** always in an unpackaged run (`npm run desktop:start`, `!app.isPackaged`), and in a packaged build only when started with `--devtools` (on Steam, through the game's launch options), so testers keep them.
- **One copy at a time:** a second launch quits at once and brings the first window to the front (`app.requestSingleInstanceLock()`, `second-instance`).
- **A crashed page reloads the game once** (back on the Intro; the saved data is on disk and survives). A second crash shortly after quits instead of looping. A hung page (`unresponsive`) is only logged next to `launch-info.txt`: it often recovers.

**Implementation**

- `electron/main.js`: the DevTools condition in `before-input-event`; the single-instance lock before `app.whenReady()`; `render-process-gone` and `unresponsive` handlers on the window's `webContents`.

**Docs**

- `docs/desktop-build.md`: "Test builds" (DevTools with `--devtools`), and the release items of sections 3 and 5 where they apply.
- `docs/design-decisions.md`, "Desktop build (Steam)": the choices.
- `docs/implementation-status.md`: Phase D7 in the desktop & Steam section, when done.

**Verification** (on the Mac; Windows under CrossOver where it applies)

- A packaged build without `--devtools` ignores Ctrl+Shift+I; with it, DevTools open; `npm run desktop:start` still opens them.
- Launching the game twice brings the first window to the front and leaves a single process.
- A renderer crash forced from a temporary debug hook (`webContents.forcefullyCrashRenderer()`) brings the game back on the Intro with its saved data; two in a row quit the game.
