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
- The native `@capacitor/screen-orientation` hard lock (cycle 1 forces landscape via CSS/layout only; the "rotate your device" portrait overlay was later dropped, see Phase 11).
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

---

## Pending Phases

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

### Phase 71 — FULLSCREEN button in Settings and the Pause overlay (web, shared UI)

**Goal**

A `FULLSCREEN ON` / `FULLSCREEN OFF` button, below OLD TV, on the Settings screen and the Pause overlay, as in the SETTINGS MENU (desktop and web) and GAMEPLAY PAUSE MENU (desktop and web) mockups. This phase builds the button and makes it work in the browser (the web build and the demo); Phase D6 plugs the desktop build into it. The mobile builds don't show it (their mockups have no such button, and the apps are always fullscreen).

**Choices**

- **The label shows the current state**, like OLD TV (`ON` = the game is fullscreen now); pressing toggles it.
- **Not saved on the web.** Browsers only allow fullscreen after a user gesture, so it can't be restored at launch. The label follows the real state through the `fullscreenchange` event, so leaving with the browser's own Esc or F11 updates it at once.
- **The button is hidden where there is nothing to toggle:** native apps (`isNative`) and browsers without the Fullscreen API (`document.fullscreenEnabled` false, e.g. iPhone Safari). Where the API exists only with the `webkit` prefix (older Safari, iPad), use it. The hidden button changes the menu's layout (4 buttons instead of 5), so the menu takes its position from its own height.
- **Fullscreen target: `document.documentElement`**, so the HTML layer (menus, HUD, Pause overlay) and the canvas go fullscreen together.
- **A controller press doesn't count as a user gesture** for browsers (same reason as the Intro's audio unlock, see `docs/game-controller.md`). Activating FULLSCREEN with the controller can therefore fail on the web: the request's promise is rejected, the state doesn't change and the label stays `OFF` (no error shown). Accepted, and written in `docs/game-controller.md`. Entering with mouse, touch or keyboard works; leaving always works.
- **Escape on the web** stays the browser's (leaves fullscreen) and the game still ignores it, as `docs/navigation.md` says. No change.
- **Pause:** a browser can send `blur` when fullscreen starts or ends. Check that it doesn't pause a running level or double-pause; the button is only reachable from the Pause overlay in gameplay, so the game is already paused there.

**Implementation**

- `src/fullscreen.js` (new, plain module like `src/desktop.js`): `canToggleFullscreen()`, `isFullscreen()`, `toggleFullscreen()` (request or exit, errors swallowed) and `onFullscreenChange(handler)` (returns the cleanup; listens to `fullscreenchange` and `webkitfullscreenchange`). The desktop branch is added in D6, so `App` only knows this module.
- `src/App.jsx`: `fullscreen` state initialized from `isFullscreen()`, kept in sync by an effect on `onFullscreenChange`; `onFullscreenToggle` added to the shared `settings` object (like `onOldTvToggle`). This is low-frequency state, so it belongs in React.
- `src/components/SettingsControls.jsx`: the `Button` after OLD TV, rendered only if `canToggleFullscreen()`. The Settings screen and the Pause overlay both use it, so one change covers both.
- `src/index.css`: re-measure against both mockups with five buttons (Settings: first button at about 245px, 131px pitch; Pause: panel and buttons vertically centered, the arc cut at the panel's edges, 64px padding) and check the mobile and four-button cases still match their mockups. The existing `.settings-menu .menu__items` margin (217u) is for one button count only.
- The controller needs no change (it selects any `Button` by position), but check up/down order and that `<<< BACK` / `<<< RESUME` still work with the right face button.
- The demo build: same behavior (no `isDemo` branch). The demo is never embedded in an iframe, so no `allow="fullscreen"` is needed.

**Docs**

- `docs/navigation.md`: the button in the Settings Screen and Pause Overlay lists, with "web and desktop only".
- `docs/graphical-specs.md`: Settings and "Pause overlay" sections (button list, new heights, mockup names).
- `docs/game-controller.md`: the web limitation above.
- `docs/project-structure.md`: `src/fullscreen.js`.
- `docs/design-decisions.md`: the choices above, under a new "Fullscreen" heading.
- `docs/implementation-status.md`: Phase 71, when done.

**Verification** (headless Chrome, plus a real Safari and Firefox if available)

- Settings and Pause: the button shows `FULLSCREEN OFF`, enters fullscreen on click and tap, shows `ON`; leaving with the browser's Esc flips the label with no click; the layout matches both mockups at 1920x1080, 1280x800 and 640x480.
- With the Fullscreen API disabled (or iPhone Safari), and in the Capacitor builds, the button is absent and the menus match the mobile mockups.
- Pause overlay: entering and leaving fullscreen in a running level keeps it paused, the canvas and the menu background resize with no CRT artifacts, and the game resumes normally.
- Controller: the button can be selected and pressed; on the web a failed request leaves `OFF` and nothing breaks.
- `npm run build`, `npm run build:demo`, `npm run cap:sync` unchanged otherwise.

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
