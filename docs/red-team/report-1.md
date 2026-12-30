# Red-Team Report 1

**Date:** 2026-12-28 · **Version reviewed:** 1.0.4 (commit `169de6f`, "FULLSCREEN implementation")

A review that tried to break the game on purpose, looking for ways it could fail in a player's hands or cause trouble for whoever works on the code next. Nothing here breaks the normal path through the game: every issue needs an interruption (a cancelled touch, an unplugged controller, a lost focus), a weak device, a slow network, or a change to the code or the level files.

**Method.** The code was read, with the relevant parts of PixiJS 8.21 and Howler 2.2.4 (`node_modules/`) to confirm how they behave. Two checks were run: `npm run lint` (passes) and `npm run validate:levels` on a deliberately broken level file (RT1-05). Nothing was run on a device. Each issue says how it was established:

- **Verified:** reproduced with a command.
- **Code reading:** traced through the code and the libraries' code, not run.
- **To check on a device:** depends on how a platform behaves; the code shows the risk but not the outcome.

The fixes are planned in `docs/implementation-plan.md` (Phases 74–82 and D7). When an issue is fixed, its phase goes in the **Status** column of the summary.

---

## Summary

| ID | Severity | Area | Issue | Planned in | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| RT1-01 | High | Input | Cancelled touches leave paddles, the core and holds stuck | Phase 74 | Fixed (Phase 74) |
| RT1-02 | High | Input | An unplugged or switched controller leaves its buttons stuck | Phase 74 | Fixed (Phase 74) |
| RT1-03 | High | Rendering | If WebGL can't start, the player is trapped on the Game screen | Phase 75 | Open |
| RT1-04 | High | Saved data | The Konami Code's reset erases a player's real progress | Phase 76 | Open |
| RT1-05 | Medium | Level files | `validate:levels` accepts levels the game refuses to start with | Phase 77 | Open |
| RT1-06 | Medium | Audio / timing | Game time and the music drift apart, for good | Phase 82 | Open |
| RT1-07 | Medium | Pause / audio | Focus lost before play starts doesn't pause; menu music isn't paused in the background | Phase 78 | Open |
| RT1-08 | Medium | Performance | During holds, every frame re-renders the whole React tree and reads `localStorage` | Phase 79 | Open |
| RT1-09 | Medium | Navigation | Two waits with no way out: screen transitions and the end-of-level picture | Phase 80 | Open |
| RT1-10 | Medium | Deploy | The FTP deploy doesn't check the server's certificate, and breaks the live site while it runs | — | Deferred (plan's \"Deferred Issues\") |
| RT1-11 | Low | Desktop | DevTools shortcut in release builds, no single-instance lock, no recovery from a renderer crash | Phase D7 | Fixed (Phase D7) |
| RT1-12 | Low | Audio | Sound-effect listeners pile up; looping voices drop out of the bookkeeping | Phase 81 | Open |
| RT1-13 | Low | Tooling | No automated tests | — | Deferred (plan's "Deferred Issues") |
| RT1-14 | Low | Rendering | No React error boundary: any render error leaves a blank screen | Phase 75 | Open |
| RT1-15 | Low | Memory | Music is fully decoded in memory | Device check | Open |

---

## High

### RT1-01 — Cancelled touches leave input stuck

**Code reading** (PixiJS source checked).

**What happens.** A touch can end with `pointercancel` instead of `pointerup`. This happens with the iOS home and edge swipes, Android gesture navigation, pulling down the notification shade, an incoming-call banner, palm rejection, or too many fingers at once. PixiJS v8 doesn't listen for `pointercancel` when the browser supports pointer events (`node_modules/pixi.js/lib/events/EventSystem.mjs`, `_addEvents`: only `pointerdown`, `pointermove`, `pointerup` and the over/out events are bound). The game only handles `pointerup` and `pointerupoutside` (`GameEngine.bindInput()`). So, for the cancelled touch:

- the paddle it was dragging stays on screen as an outline for the rest of the level, and still counts in `updatePaddleWarnings()`, so set paddles turn red when nothing will push them out;
- the core stays shrunk (`coreInputs` keeps the press);
- in levels with the atom capture mechanic, a pending capture (`corePresses`) never fires;
- in levels with the charged atom hold (levels 5–9), **the held atom stays held for the rest of the level** (in ANTICOHERENCE, where the press creates the atom, until the cutoff launches it). It keeps scoring at the hold rate (`POINTS_PER_SECOND × level × charge`; for example about 9,000 points a second on level 9 at charge 10, with the values at the time of this report) until the timer runs out, and no other atom can be held meanwhile. The inflated score goes straight into the saved high score, which is shared by every level and can't be told apart from a real one.

Touch pointer IDs are never reused, so a later touch doesn't clean it up. (The mouse always has ID 1, so its next press does.) `pause()` clears the core presses and the hold but not `draggedPaddles`.

This is a different problem from the accepted "Anticoherence score balance" deferred issue in `docs/implementation-plan.md`: that one is a scoring rule the player uses on purpose, this one is a bug that inflates the score without the player doing anything.

**Where.** `src/game/GameEngine.js`: `bindInput()`, `onPointerDown()`, `onPointerUp()`, `pause()`.

### RT1-02 — An unplugged or switched controller leaves its buttons stuck

**Code reading.**

**What happens.** When the active controller disconnects (a Bluetooth pad going to sleep or running out of battery), `GamepadReader.poll()` clears its state without reporting any release. The same happens when another controller takes over. `docs/game-controller.md` describes the reset ("Presses, not holds"), but the game never gets a release for the button that was down. During play this is the same stuck state as RT1-01: the core stays shrunk, and in hold levels the held atom stays held and keeps scoring until the level ends.

Nothing pauses the game when the controller disconnects, so a player whose pad dies mid-level keeps losing lives.

The menus are fine: `menuNavigation.js` cancels a held menu press when the button stops being down any other way. Any fix must keep that: a disconnect must never *click* a menu button.

**Where.** `src/input/gamepad.js` (`poll()`), `src/game/GameEngine.js` (`handleGamepad()`).

### RT1-03 — If WebGL can't start, the player is trapped on the Game screen

**Code reading** (PixiJS source checked).

**What happens.** Both PixiJS applications ask for `preference: 'webgl'`. With a single string, PixiJS tries WebGL first and then falls back to WebGPU and the Canvas renderer (`node_modules/pixi.js/lib/rendering/renderers/autoDetectRenderer.mjs`). The post-processing is GLSL for WebGL only, so with a fallback renderer the engine fails while building its scene; with no renderer at all, `app.init()` throws.

`GameScreen` calls `engine.mount()` without awaiting or catching it, so the failure is an unhandled promise rejection and nothing on screen changes. The state stays `WAITING` or `STARTING`. READY on the tip does nothing visible. `pause()` only works in `PLAYING`, so the Pause overlay (and its EXIT TO MENU) can't open. The Android back button and the desktop Escape key (after the tip) both go through `pause()`. The player has to kill the app or close the tab.

**When.** Devices whose GPU the browser blocklists, browsers with hardware acceleration turned off (Chrome has been phasing out its software WebGL fallback), old Android phones, some virtual machines and remote desktops. Also possible: running out of WebGL contexts, or the GPU process crashing.

The menu scene (`MenuScene.mount()`) fails the same way, but there the menus are HTML and keep working without their background.

**Related, to check on a device.** Nothing in `src/` handles `webglcontextlost` / `webglcontextrestored`. PixiJS lets the browser restore a lost context and recreates its own resources, but whether the custom passes in `src/effects/` (meshes with custom shaders, MSAA render textures, the phosphor's ping-pong textures) come back has never been tried. On mobile, a context can be lost after the app has been in the background for a long time.

**Where.** `src/game/GameEngine.js` (`mount()`), `src/menu/MenuScene.js` (`mount()`), `src/screens/GameScreen.jsx` (the mount effect).

### RT1-04 — The Konami Code's reset erases a player's real progress

**Code reading.** This is the behavior designed in Phase 53 and documented in `docs/game-rules.md` and `docs/info-for-testers.md`. It's listed here for the risk it carries in a released game, not as a bug against its spec.

**What happens.** On Level Select, with every tier already unlocked, the code resets the progress to a fresh install's: only tier 0 unlocked and **no beaten levels** (`toggleAllLevelsUnlocked()` returns `DEFAULT_PROGRESS`). It works in every build, with no confirmation and no undo. A player who unlocked everything by playing, and then tries the most famous cheat code in games, or enters it by accident while moving around Level Select with the d-pad, loses everything they earned.

**Where.** `src/game/levelProgress.js` (`toggleAllLevelsUnlocked()`), `src/App.jsx` (`onKonamiCode`).

---

## Medium

### RT1-05 — `validate:levels` accepts levels the game refuses to start with

**Verified.** A copy of `level1.json` with a 16-character name, `paddles.angle: 400` and `duration: 0` passes `npm run validate:levels` ("OK"). The game's own check (`checkRanges()` in `src/game/levelLoader.js`) refuses all three.

**What happens.** The game validates its levels when `levelLoader.js` is first imported, and throws if one is invalid. The import fails, so React never renders: a blank page. On mobile it's worse: `initNative()` never runs, and the splash screen (`launchAutoHide: false` in `capacitor.config.json`) stays up forever.

There are two validators, and they don't agree:

- `scripts/validate-levels.js`: the full JSON Schema (Ajv) and the interstitial files, but none of `checkRanges()`'s rules (positive values, the paddle angle under 360°, at least one paddle, a non-empty name of at most 14 characters, tier 0 or more) and not the tier-gap check either;
- `levelLoader.js`: its own subset of JSON Schema plus those rules, at run time only.

`vite build` (and with it `cap:sync` and the desktop builds) checks nothing, so a level that crashes the game at launch can be built and shipped. `AGENTS.md` tells agents to rely on `validate:levels` after every level change, which makes the gap more likely to bite.

**Where.** `scripts/validate-levels.js`, `src/game/levelLoader.js`, `scripts/vite-game-content.js`.

### RT1-06 — Game time and the music drift apart, for good

**Code reading;** track and level lengths measured (`afinfo` on the MP3s, level lengths from the level files).

**What happens.** `docs/design-decisions.md` ("Capture window pulse") assumes that game time "starts together with the music". It does only if everything goes well:

- **The music can start late.** `soundManager.playTrack()` is called when the start delay ends, whether or not the track has finished loading and decoding. It was preloaded when the level mounted, but nothing waits for it. Over a slow network (the web demo downloads each level's 0.8–3.3 MB track when the level starts) or on a slow phone, the track starts late by any amount.
- **The game can fall behind.** Game time comes from the PixiJS ticker, which caps each frame at 100 ms (`Ticker._maxElapsedMS`). Any frame longer than that (a garbage-collection pause, a texture upload, a hitch on a weak device, the window being dragged) puts the game behind the music.

Nothing ever corrects the drift. The beat pulses come off the beat, and atom spawns and travel times stop matching the music. The tracks are cut to end with their levels, so there's almost no margin. At the time of this report:

| Level | Level length (timer) | Track length |
| :--- | :--- | :--- |
| LEARN | 51.7 s | 51.75 s |
| ANTICOHERENCE | 55.7 s | 55.78 s |
| MEKANOMANCER | 34.0 s | 34.7 s |
| SOLITONIQ | 105.7 s | 110.3 s |
| NEUTRONIKA | 132.0 s | 136.5 s |

If the game falls behind, the end of the level plays in silence; if the music starts late, it plays on over the core collapse.

**Related.** Audio output latency isn't taken into account. Bluetooth headphones typically add 100–300 ms, so the beat pulses show before the beat is heard, and the Intro tells players to use headphones.

**Where.** `src/game/GameEngine.js` (`updateStarting()`, `updateStartingBackwards()`, `updatePlaying()`), `src/audio/soundManager.js` (`playTrack()`, `preloadTrack()`).

### RT1-07 — Focus lost before play starts doesn't pause; menu music isn't paused in the background

**Code reading;** Android background audio **to check on a device**.

**What happens.**

- `pause()` does nothing unless the state is `PLAYING`, and nothing remembers a pause that was refused. If the window loses focus during the tip's fade-out or the 3-second start delay, the level starts and plays without the player. This needs a window that stays visible while it isn't focused (another monitor, a notification taking focus, a desktop window behind another): when the page is hidden, `requestAnimationFrame` stops and time stands still anyway.
- Only the `GameEngine` reacts to the app going to the background. On the menus and the result screens the music keeps going. On Android, a Capacitor WebView usually keeps playing Web Audio in the background (to confirm on a device); in a desktop browser the music keeps playing in a hidden tab.

**Where.** `src/game/GameEngine.js` (`pause()`, the two transitions to `PLAYING`), `src/native.js` (`appStateChange`), `src/audio/soundManager.js`.

### RT1-08 — During holds, every frame re-renders the whole React tree and reads `localStorage`

**Code reading.**

**What happens.** With the hold's score step (`SCORE_STEP` in `src/game/chargedAtomHoldSettings.js`) at its smallest value, as it was at the time of this report, a hold adds points on every frame. Each `addScore()` emits `onScoreChange`, which:

1. re-renders `GameScreen` and the HUD (`setScore`). The settings file's comment accepts this: "updates the HUD on every frame";
2. calls `App`'s `registerScore()` → `beatHiScore()`, which **reads and parses `localStorage`** every time, and writes it whenever the score is above the record;
3. once the score is above the high score, calls `setHiScore` in `App`, which **re-renders the whole app** (`App` has no memoized children) on every frame.

That's against the spirit of architectural rule 2 in `AGENTS.md` (only low-frequency updates go to React), and it's at its worst exactly when it costs most: during a record run, on a weak Android phone with a 120 Hz screen.

**Where.** `src/game/GameEngine.js` (`addScore()`, `payHeld()`), `src/App.jsx` (`registerScore`), `src/game/highScore.js`.

### RT1-09 — Two waits with no way out

**Code reading.**

**Screen transitions.** `App` moves between screens only when the CSS animations report `animationend` (`screen-tint` for the screen-out, `screen-in` for the screen-in). While `transition` is set, `navigate()` ignores everything and a transparent layer (`.screen-transition--in::after`, `--out::after`) covers the screen. If an animation ever doesn't run or doesn't report its end (a screen whose elements don't get the animation, a future CSS change, an animation cancelled by a style change, a browser setting), the app freezes for good with no error. Nothing currently breaks it; it's a single point of failure with no fallback.

**The end-of-level picture.** `GameEngine.end()` waits for the picture's promise before it emits the result, with no timeout. If the request stalls (slow or broken network on the web demo), the last frame stays on screen with no input, and the win isn't saved until the picture arrives. The comment above `end()` says "The result is emitted at once either way, so React saves it now", which is only true once the picture has loaded or failed.

**Where.** `src/App.jsx` (`navigate()`, `handleTransitionEnd()`), `src/game/GameEngine.js` (`end()`).

### RT1-10 — The FTP deploy doesn't check the server's certificate, and breaks the live site while it runs

**Code reading.**

**What happens.**

- `secureOptions: { rejectUnauthorized: false }` turns off certificate checking on the FTPS connection. Anyone in the middle of the network (public Wi-Fi, a compromised router) can pose as the server and get the FTP user name and password.
- The deploy empties the remote `assets/` folder (`clearWorkingDir()`) **before** uploading. Until the upload finishes, the live `index.html` points at files that are gone, so anyone opening the demo gets a broken page, and players in the middle of a session get errors on the next track or picture they load. If the upload fails halfway, the site stays broken.

**Where.** `scripts/deploy-ftp.js`.

---

## Low

### RT1-11 — Desktop release loose ends

**Code reading.**

- **Ctrl+Shift+I opens DevTools** in every desktop build. `docs/desktop-build.md` and the Phase D1 plan both say "reconsider before release".
- **No single-instance lock** (`app.requestSingleInstanceLock()`). A double launch (Steam's Play pressed twice, a double-click) opens a second window sharing the same saved data, and the two can overwrite each other's progress.
- **No handler for a crashed or hung page** (`render-process-gone`, `unresponsive`). A renderer crash leaves a black fullscreen window with nothing to press, which is a poor result on the Steam Deck.

**Where.** `electron/main.js`.

### RT1-12 — Sound-effect listeners pile up; looping voices drop out of the bookkeeping

**Code reading** (Howler source checked).

**What happens.** `trackVoice()` registers `once('end')` and `once('stop')` for every voice it plays. Only one of the two ever fires, and Howler never reuses voice IDs, so the other listener stays in the Howl's list forever: one dead entry for every sound played, thousands over a long session, scanned on every event. Also, Howler emits `end` at the end of every cycle of a looping voice, so the hold loop drops out of `liveVoices` after its first cycle. That's harmless today, because the engine always stops the loop itself before `pauseSfx()` or `stopAllSfx()` could need it, but it's a trap for the next change.

**Where.** `src/audio/soundManager.js` (`trackVoice()`, `startLoopSfx()`).

### RT1-13 — No automated tests

There is no test framework and no `npm test`, only lint. `docs/design-decisions.md` ("Tooling & architecture") lists Vitest tests for the pure logic as an optional nice-to-have. The modules where a silent regression would hurt most are pure and cheap to test: `scoring.js`, `timeBackwards.js`, `maxScore.js`, `levelProgress.js` and `highScore.js` (saved data), `konamiCode.js`, `GamepadReader`, and the level validation.

### RT1-14 — No React error boundary

Any error thrown while rendering unmounts the whole React tree (React 19's default): a blank screen with no way back but reloading.

**Where.** `src/main.jsx`, `src/App.jsx`.

### RT1-15 — Music is fully decoded in memory

**To check on a device.** Howler plays the tracks through Web Audio (not HTML5 audio), so each track is decoded whole into memory as 32-bit floats: for example, the 164-second menu track is about 60 MB at 48 kHz stereo. Tracks are unloaded when they stop, but the menu track and the level's track overlap during the change of screens. That's fine on desktop; on the lowest-end target phone it should be measured, because iOS ends a WebView's content process that uses too much memory, and the app then restarts from the Intro.

---

## Open device checks

Points the code can't settle. Each one belongs with the phase listed, as part of its verification.

| Check | How | Phase |
| :--- | :--- | :--- |
| WebGL context loss and restore, in a level and on the menus, OLD TV on and off | `app.renderer.context.forceContextLoss()` from DevTools, and real backgrounding on an Android and an iOS device for a long time | 75 |
| Audio after an iOS interruption (phone call, Siri, alarm) in the menus and in a paused level | On an iPhone | 78 |
| Menu music when the Android app goes to the background | On an Android device | 78 |
| Memory peak when a level starts from the menus | Safari Web Inspector (iOS) and Chrome remote debugging (Android), on the lowest-end target phones | — (RT1-15) |

---

## Checked and holding up

Probed in this review and found sound, so the next one doesn't need to start there:

- **Atoms can't slip through paddles on long frames.** Contact is checked on every frame from the contact distance on, and the bounce mirrors the overshoot, so even a 100 ms frame can't carry an atom past a paddle.
- **React StrictMode's double mount.** `GameEngine` and `MenuScene` both handle being destroyed while `app.init()` is still running.
- **Saved data.** Every `localStorage` access is wrapped in `try`/`catch`; bad saved values fall back to the defaults; saved progress is checked against the build's levels.
- **Pause.** It clears the core presses, the capture buttons and the hold; the controller reader is reset on resume, so a button pressed during the pause doesn't fire.
- **Navigation during transitions.** `navigate()`, the back button and Escape are ignored while a transition runs, and the Gameplay Tips stop their own tint animation from reaching `App`.
- **Electron.** Context isolation and the sandbox are on, with no Node in the page; the `app://` handler refuses paths outside `dist/`; navigation away is blocked and only `https://` links open, in the system browser; the quit message is accepted only from the game's own pages.
- **Lint** passes with no warnings.
