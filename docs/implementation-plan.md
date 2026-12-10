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

### Web demo (Phases 64–67)

**Goal**

A demo build for the web, deployed in place of the full web version. It differs from the full game in three things only, and everything else is unchanged:

1. The Main Menu logo has the word "DEMO" below "BOUNCERBACK", aligned to its right end (`docs/mockups/MAIN MENU (demo).png`).
2. Only levels 1–4 are playable. Level Select still shows levels 5–9, as locked buttons that never unlock.
3. Level 4's You Win! interstitial uses a demo picture and text. Level 1's interstitial stays as it is.

Assets the demo doesn't use (the music of levels 5–9, their interstitial pictures, level 4's full-game picture) are **not in the demo build**: not in `dist/`, and not uploaded.

The mobile (Capacitor) and desktop (Electron) builds stay the full game. Level 4's demo picture and text are still to come from the user, so Phase 66 waits for them. The other phases don't.

**Choices**

- **One codebase, a Vite build mode.** `vite build --mode demo` makes the demo, and a plain `vite build` makes the full game. The code reads the mode through one exported flag, `isDemo` in a new `src/demo.js` (like `isDesktop` in `src/desktop.js`), set from `import.meta.env.MODE`. A separate branch or a copy of the project would drift.
- **Levels 1–4 are tiers 0 and 1**, so the demo stops cleanly at a tier boundary. Unlocking works as it does now: beating levels 2–4 unlocks nothing, because no playable tier comes after them.
- **What goes into the bundle is decided at build time, from the level files.** Today `import.meta.glob` bundles every level, every track and every interstitial picture, whatever uses them. Not importing an asset is the only sure way to keep it out of `dist/`: code that is never reached after the `isDemo` check can still leave its asset files behind. A small Vite plugin (`scripts/vite-game-content.js`) reads `src/levels/*.json` in Node and generates one virtual module, `virtual:game-content`, with:
  - the level data: all levels in the full build, levels 1 to the demo's last level in the demo;
  - URL imports for only the tracks those levels' `soundTrack` names, plus the menu and result tracks (`main_title`, `game_over_lose`, `game_over_win`);
  - URL imports for only the interstitial pictures those levels use, taking each level's `demo` replacement in the demo build (see Phase 66);
  - in the demo, the number and tier of each level left out (no names, no other data), for the locked buttons of Phase 65.

  `levelLoader.js` and `soundManager.js` import from it instead of using their globs. The demo's last level is one constant in the plugin. A side effect: the full build also stops shipping interstitial pictures that no level uses (today `doctor_1.png`, `void.png`, `circles_5.png`).
- **Sound effects used only by levels 5–9 are left out too**: the `_reversed` copies (only where time goes backwards, level 6) and `ring_collapse` / `ring_collapse_final` (only with `ringCollapse`, level 9). The plugin includes them only when a level it includes needs them (`timeGoesBackwards`, `ringCollapse`). `launch_super` stays: level 4 has the supercharged atom. *To confirm with the user: the request names music and pictures, and these are the same kind of unused asset.*
- **Commands.** `npm run build:demo` and `npm run dev:demo` (`--mode demo`). `build:deploy` builds the demo before uploading it, so the web site becomes the demo. `build` / `cap:sync` / `desktop:*` / `build:desktop:*` stay full. `build:all` keeps working as it is, since it deploys through `build:deploy`.
- **A check after every demo build**: `scripts/check-demo-build.js`, run by `build:demo`, fails when `dist/` has any track or picture that isn't on the plugin's list for the demo. Without it, a stray glob added later would bring the files back without anyone noticing.

---

#### Phase 64 — Demo build mode, levels 1–4 only

- `src/demo.js` with `isDemo`.
- `scripts/vite-game-content.js` (the plugin above), registered in `vite.config.js`. In `npm run dev` / `dev:demo` it watches `src/levels/` and reloads the module when a level file changes, as the glob does now.
- `levelLoader.js`: levels and interstitial URLs come from `virtual:game-content`. `highestTier` and the tier gap check then use only the levels in the build, so `getLevelProgress` holds the saved tier at 1 in the demo. Progress saved by the full web version (same site) loads without errors.
- `soundManager.js`: tracks and sound effects from `virtual:game-content`.
- `scripts/check-demo-build.js`, and the `package.json` scripts above.
- The Konami Code (Phase 53) unlocks levels 1–4 in the demo, and locks them again as on a fresh install. It needs no change.

**Verification**

- `npm run build:demo`: the check passes, and `dist/assets/` has only the four tracks of levels 1–4, the three menu and result tracks, `circles_1.png` and level 4's picture (its full-game one until Phase 66), and no `_reversed` or `ring_collapse` sounds. Levels 1–4 play from start to end with music. Level Select shows two rows (until Phase 65).
- `npm run build`: the full game is unchanged (all nine levels, all music, every picture a level uses). `npm run lint` and `npm run validate:levels` pass.

#### Phase 65 — Locked levels 5–9 on the demo's Level Select

- `LevelSelectionMenuScreen` gets, in the demo, the left-out levels' numbers and tiers. It draws them in their tier rows like any locked level (`LOCKED_LABEL`, disabled), so the screen looks like the full game's `LEVEL MENU (LOCKED LEVELS)` mockup. They can never unlock, and the controller's menu navigation skips them as it does other locked buttons.
- No level name or data of levels 5–9 is in the demo bundle.

**Verification**: demo Level Select with nothing beaten, with levels 1–4 beaten, and after the Konami Code: rows of 1, 3, 2, 2 and 1 buttons, with 5–9 always locked. Mouse, touch and controller. In the full build, nothing changes.

#### Phase 66 — Demo interstitial for level 4 *(waits for the picture and text)*

- Level file schema: optional `demo` object, `additionalProperties: false`, holding the replacements the demo uses for this level: for now only `youWinInterstitial`, the same shape as the existing field. It goes only into `level4.json`. `validate:levels` checks its picture exists like the others.
- Demo pictures go in `assets/interstitials/demo/`. The full build never imports them (the plugin skips `demo` fields when not building the demo).
- The loader gives the engine the demo replacement when `isDemo` is set. The engine and `InterstitialText` stay unchanged.

**Verification**: demo: beating level 4 shows the demo picture and text, and level 1 still shows `circles_1.png`. Full build: level 4 shows `circles_2.png`, and the demo picture isn't in `dist/`. `validate:levels` passes and fails on a demo picture that doesn't exist.

#### Phase 67 — "DEMO" in the Main Menu logo

The demo's Main Menu logo has the word DEMO, uppercase, under the end of the wordmark (`docs/mockups/MAIN MENU (demo).png`). It's part of the logo's vector art, drawn by PixiJS with the letters, so the CRT effect processes it when OLD TV is on.

It needs only `isDemo` and `dev:demo` from Phase 64. If this phase is done first, it adds those two and Phase 64 builds on them.

**Geometry** (measured on the mockup, at the 1920x1080 reference)

- "C64 Angled" at 51px, the font's own letter spacing. Outlines generated from `c64_angled.ttf` at this size match the mockup.
- Right edge: the O's visible edge is flush with the K's, the wordmark's right edge (x = 1719). The glyph's blank side margin goes past it.
- Baseline at y = 356: the letters go from about y = 321 to 356, 10px below the wordmark's lowest point (the N's, 311) and 86px above PLAY.
- In the logo's viewBox units (965.894 wide = 1518px): x from 870.823 to 965.894, y from 88.532 to 110.715.
- The wordmark, the buttons and the gamepad indicator are where they are in the full game.

**Implementation**

- **Outlines, not live text.** The four letters become path data, like the wordmark's. PixiJS text would be a texture (the project is vector only), it would need the font loaded first, and it couldn't go into the SVG as a shape. The font's outlines are straight lines only, so the paths are short and exact.
- `assets/images/game_logo_demo.svg` (new): the source art, the wordmark plus the DEMO path, with the viewBox made taller to hold it. `game_logo.svg` stays as it is for the full game. Neither is bundled: the game draws from `logoPieces.js`.
- `src/menu/logoPieces.js`: a `DEMO_PIECE` constant with the word's path data, in the same viewBox units:

  ```
  M870.823,88.532L883.499,88.532L886.668,91.701L889.837,94.870L889.837,104.377L886.668,107.546L883.499,110.715L870.823,110.715z
  M877.161,91.701L877.161,107.546L880.330,107.546L883.499,104.377L883.499,94.870L880.330,91.701z
  M896.175,88.532L915.189,88.532L915.189,91.701L902.513,91.701L902.513,98.039L908.851,98.039L908.851,101.208L902.513,101.208L902.513,107.546L915.189,107.546L915.189,110.715L896.175,110.715z
  M921.527,88.532L924.696,88.532L927.866,91.701L931.035,94.870L934.204,94.870L937.373,91.701L940.542,88.532L943.711,88.532L943.711,110.715L937.373,110.715L937.373,98.039L934.204,101.208L931.035,101.208L927.866,98.039L927.866,110.715L921.527,110.715z
  M946.880,91.701L950.049,88.532L962.725,88.532L965.894,91.701L965.894,107.546L962.725,110.715L950.049,110.715L946.880,107.546z
  M953.218,91.701L953.218,107.546L959.556,107.546L959.556,91.701z
  ```

  (D and its hole, E, M, O and its hole. `pieceGraphics` already cuts holes this way.)
- `src/menu/MenuLogo.js`: when `isDemo` is set, draws `DEMO_PIECE` as one more shape, kept apart from `this.pieces`, the list the blink picks from. It's a child of the same container, so it scales, fades and shakes with the letters; `update()` also gives it the logo's current color every frame, so it takes the screen-out's tint.
- **DEMO doesn't blink** (decided with the user). The wordmark's pieces keep blinking as in the full game.
- **The layout doesn't change.** `LOGO_VIEWBOX` and the `.main-menu__logo` box stay the wordmark's, and DEMO is drawn below the box, in the gap above PLAY. Making the box taller would move the buttons or need new margins. The word is at the far right and the buttons are centered, so they don't overlap on any screen shape: both scale with the same unit.
- `src/components/Logo.jsx`: the box's `aria-label` is "BOUNCERBACK DEMO" in the demo.

**Verification**

- `npm run dev:demo` at 1920x1080 with OLD TV off: a screenshot over the mockup matches, for the word and the buttons.
- OLD TV on: DEMO gets the scanlines, curvature and color fringes with the letters. Switching OLD TV in Settings and coming back keeps it so.
- Screen-in, screen-out (tint and shake in step with the letters), and DEMO steady while the letters blink, with the holes of the D and the O open throughout.
- 1280x800, a wide phone shape and a small window: the word keeps its place relative to the K, and touches neither PLAY nor the gamepad indicator's text.
- Full build: the logo is unchanged and the bundle doesn't contain the DEMO path. `npm run lint` passes.

**Docs** (as part of each phase)

- `docs/tech-stack.md`: the build modes, the content plugin, the demo check. `docs/project-structure.md`: `src/demo.js`, the two scripts, `assets/interstitials/demo/`, `assets/images/game_logo_demo.svg`.
- `docs/game-rules.md`, "Level unlocking": the demo's levels and its locked levels 5–9.
- `docs/level-file-schema.json` and AGENTS.md's "Level Files": the `demo` field (Phase 66).
- `docs/graphical-specs.md`, "Game logo" (Phase 67: the word, its 51px size as part of the logo art rather than a UI text size, its place, and that it doesn't blink) and "End-of-level interstitials" (Phase 66).
- `docs/info-for-testers.md`: how to run the demo (`dev:demo`) and what the Konami Code does there.
- `docs/design-decisions.md`: a "Web demo" section with the choices above and their reasons.
- `docs/implementation-status.md`: Phases 64–67.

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
