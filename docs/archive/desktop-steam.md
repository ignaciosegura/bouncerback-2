# Bouncerback — Desktop & Steam Archive

Completed phases of the desktop & Steam cycle, moved here from `docs/implementation-plan.md` once done. History only: the other docs are the source of truth for how the game works now; read this only when working on, or asked about, one of these phases.

---

## Desktop & Steam Cycle

### Phase D2 — EXIT GAME button on the desktop Main Menu

**Goal**

Desktop games need a way to quit from the Main Menu (`docs/desktop-build.md`, section 3, "Quit option"). The desktop builds get a fourth Main Menu button, `EXIT GAME`, under `HOW TO`, that closes the game (MAIN MENU - desktop mockup). The web and mobile builds keep the three-button Main Menu exactly as it is.

Out of scope: the rest of section 3 (keyboard controls, window size memory, save files), an Escape key or a controller button to quit, and the Steam integration. The bridge added here is the one the Steam phases will extend.

**Layout** (MAIN MENU - desktop mockup; sizes at the 1920x1080 reference)

| | Web / mobile (MAIN MENU) | Desktop (MAIN MENU - desktop) |
| :--- | :--- | :--- |
| Buttons | PLAY, SETTINGS, HOW TO | PLAY, SETTINGS, HOW TO, EXIT GAME |
| Button height | 70px (32px text, 0.5em padding top and bottom, two 3px borders) | 70px |
| Gap between buttons | 64px | a third of a button's height: 70 / 3 ≈ 23.3px |
| Logo bottom → PLAY top | 132px | 120px |
| Logo top, last button's bottom | — | unchanged |

Three buttons and two gaps of about a button's height make room for four buttons and three gaps of a third of a button: 3 × 70 + 2 × 64 = 338px on web / mobile, 4 × 70 + 3 × 70/3 = 350px on desktop. The 12px left over (the 64px gap is 6px short of a button) come out of the space between the logo and PLAY, so the logo, the last button's bottom, the credits and the gamepad indicator stay where they are. The mockup was drawn with 32px gaps and a 96px logo gap; the gap rule above is the one to implement, and the mockup is the reference for everything else. The block from the logo's top to the last button's bottom keeps its height, so the group stays centered with no other change. The gamepad indicator keeps its size and place: its bottom stays level with the last button's bottom (now EXIT GAME's), and its top no longer lines up with a button's top (it sits about 53px below SETTINGS' top).

EXIT GAME is a normal menu button: same width as the others (they stretch to the widest, and EXIT GAME is the widest label at 9 characters; check that the column doesn't get wider than in the mockup, 283px), uppercase, single line.

**Choices** (confirmed with the user)

- **Desktop detection through a preload bridge**, not by sniffing the user agent or the `app:` protocol. `docs/design-decisions.md` already plans "a small preload bridge" for Steamworks; this phase creates it with its first message. The page asks one question, "is the bridge there?", so the web and mobile builds need no flag: the bridge simply isn't there.
- **Quitting plays the screen-out.** EXIT GAME behaves like any other Main Menu button: the screen-out transition plays (elements fade, tint and shake, 1 s) and the music fades out (`soundManager.stopTrack()`, 0.5 s) during it, then the app quits at the end of the screen-out, on the tinted, empty background. No confirmation dialog for now: nothing is lost by quitting from the Main Menu (progress and settings are saved as they change).
- **Quitting is done by the main process** (`app.quit()`), not `window.close()` from the page: the main process is the one that will also have to shut Steamworks down cleanly later.

**Implementation**

- `electron/preload.cjs` (new): CommonJS, since a sandboxed preload can't be an ES module. With `contextBridge.exposeInMainWorld('bouncerbackDesktop', { quit: () => ipcRenderer.send('quit') })`. Nothing else is exposed: no `ipcRenderer`, no Node.
- `electron/main.js`:
  - `webPreferences.preload` set to the preload (context isolation and the sandbox stay on).
  - `ipcMain.on('quit', …)` calls `app.quit()`, only for messages from the game's own frame (`event.senderFrame.url` on `app://bouncerback/`).
- `src/desktop.js` (new, next to `src/native.js` and in its style): `isDesktop` (the bridge exists) and `quitDesktop()` (a no-op without the bridge).
- `src/App.jsx`: an `exitGame` handler for the Main Menu, ignored while a transition runs like `navigate`. It fades the music out and starts the screen-out with no next screen to show; `handleTransitionEnd` calls `quitDesktop()` when the screen-out ends instead of swapping screens. The screen stays on its tinted, empty state until the window closes.
- `src/screens/MainMenuScreen.jsx`: `EXIT GAME` button after `HOW TO`, rendered only when `isDesktop`; the screen gets a `main-menu-screen--desktop` class in that case. The gamepad indicator stays the last child of the menu.
- `src/index.css`, Main Menu section:
  - `--button-height` (now defined on `.gamepad-indicator` only) moves up to `.main-menu-screen`, so both use it.
  - `.main-menu-screen--desktop .menu__items`: gap `calc(var(--button-height) / 3)`, so it follows the button's real height (the border has a 1px floor on small screens).
  - `.main-menu-screen--desktop .main-menu__logo`: bottom margin 120px, written as 132px minus the extra height (`calc(132 * var(--u) - (var(--button-height) + var(--button-height) - 2 * 64 * var(--u)))`, i.e. the fourth button plus the three new gaps minus the two old ones), so the group's height stays the same at any scale.
  - `.gamepad-indicator`: its height stays two buttons plus 64px, written as its own value and not from the menu's gap (it must not shrink with the desktop gap). Update its comment ("from the SETTINGS top to the HOW TO bottom" holds on web / mobile only).
- Controller navigation needs no change: it moves between every button of the screen, so EXIT GAME is reachable with the d-pad and activated with the bottom face button like the others. The right face button still does nothing on the Main Menu (it never quits).

**Docs** (as part of the implementation)

- `docs/navigation.md`, Main Menu: `Exit Game Button (desktop builds only; quits the game after the screen-out)`.
- `docs/graphical-specs.md`:
  - "Game logo": the three buttons on web / mobile, four on desktop; the desktop gaps (a third of a button's height between buttons, the logo → PLAY gap shrunk by the extra height so the logo and the last button's bottom don't move), MAIN MENU - desktop mockup (its gaps are drawn at 32px; the rule wins).
  - "Main Menu gamepad indicator": the drawing's size and place don't change on desktop; it keeps its bottom level with the last button's.
- `docs/desktop-build.md`, section 3: tick "Quit option".
- `docs/design-decisions.md`, "Desktop build (Steam)": the preload bridge created (detection by its presence), quitting through the main process after the screen-out, and the desktop Main Menu layout taking the room from the logo gap.
- `docs/project-structure.md`: `electron/preload.cjs`, `src/desktop.js`.
- `docs/implementation-status.md`: Phase D2.

**Verification**

- `npm run desktop:start`: the Main Menu shows four buttons and matches the MAIN MENU - desktop mockup at 1920x1080 (gaps of 23.3px between buttons, logo → PLAY 120px; the logo, EXIT GAME's bottom, the gamepad indicator and the credits exactly where the logo, HOW TO's bottom, the indicator and the credits are on the web build), and scales with the window (F11, then resize the window).
- EXIT GAME with the mouse and with the controller (d-pad down to it, bottom face button): the screen-out plays, the music fades, the window closes, and no Electron process is left running. Clicking it twice or pressing it during a transition does nothing more.
- Other screens are unchanged on desktop; the credit links still open in the system browser.
- `npm run dev` in a browser and the mobile builds (`npm run cap:sync`, a quick Android check): three buttons, layout exactly as the MAIN MENU mockup, and `window.bouncerbackDesktop` is undefined.
- `npm run lint` passes. `npm run desktop:build:linux` still builds, and the archive contains `electron/preload.cjs`. On the Deck (with the next D1 test): EXIT GAME closes the game in Desktop Mode and returns to the library in Game Mode.

### Phase D3 — Escape key on desktop

**Goal**

The desktop builds handle the Escape key, as desktop players expect: it backs out of the menus to the Main Menu, and in a level it pauses the game. This is the first part of "Keyboard and mouse controls" in `docs/desktop-build.md`, section 3. The web and mobile builds don't change: in a browser, Escape already has its own uses (leaving fullscreen, among others), so the game leaves it alone there.

Out of scope: the rest of the keyboard and mouse controls (menu navigation with the arrow keys, Enter, gameplay keys), quitting with Escape, and the Android back button, which keeps working exactly as today.

**Behavior** (desktop builds only)

| Screen | Escape |
| :--- | :--- |
| Intro, Main Menu | Nothing |
| Level Selection, How To Play, Settings, Game Over, You Win! | → Main Menu |
| Game Screen, while the game can be paused | Pauses the game and opens the Pause Overlay |
| Pause Overlay | Resumes the game (same as `<<< RESUME`) |
| Gameplay Tips | Leaves the level → Main Menu (same as the Pause Overlay's EXIT TO MENU) |
| Gameplay Tips, after READY (while the tip fades out) | Nothing |
| Game Screen, while the game can't be paused (the 3-second start delay, the core collapse, the Game Over delay) | Nothing |

Like taps, Escape is ignored while a screen transition runs. A key held down acts once (key repeats are ignored).

**Choices** (confirmed with the user)

- **Desktop only.** The listener exists only when the preload bridge is there (`isDesktop`, `src/desktop.js`), so the web build never takes Escape away from the browser.
- **The Main Menu and the Intro do nothing.** Quitting stays the deliberate EXIT GAME button; Escape never closes the game.
- **On the Pause Overlay, Escape resumes**, like `P`, the controller's menu button and the Android back button, so the same key opens and closes the overlay.
- **On the Gameplay Tips, Escape leaves the level.** The level hasn't started, so nothing is lost; it's the quick way out after choosing the wrong level. During play, Escape only pauses: leaving a level that has started still takes the Pause Overlay's EXIT TO MENU, so a stray key press can't lose a game. Once READY is pressed the level is about to start, so Escape does nothing during the tip's fade-out (it would race with the engine's `begin()`).
- **Electron's fullscreen isn't affected.** The window is fullscreen through `BrowserWindow` (`fullscreen: true`, F11), not the page's Fullscreen API, so Escape doesn't take it out of fullscreen. No change in `electron/`.

**Implementation**

- `src/App.jsx`:
  - A `keydown` listener on `window`, added only when `isDesktop`, acting on `event.key === 'Escape'` without `event.repeat`. It goes through a `useEffectEvent` handler, like `handleBackButton`.
  - The handler is ignored while a transition runs, and follows the table: Intro and Main Menu do nothing; the Game Screen calls `gameEscapeRef`; every other screen calls `goToMainMenu()`.
- `src/screens/GameScreen.jsx`:
  - A new `escapeRef` prop, next to `backRef`. `backRef` keeps its behavior (it does nothing during the tips, as today). While the tip is up and READY hasn't been pressed, `escapeRef` calls `exitToMenu()` (`engine.leave()` and back to the Main Menu). Otherwise it pauses or resumes, like `backRef` (the engine ignores a pause outside play).
  - The tip's state moves up from `GameplayTips`, so the Game Screen knows when READY has been pressed: `tipShown` becomes a three-way state (shown, leaving, gone). `GameplayTips` receives `leaving` and an `onLeave` callback in place of its own `useState`.
- `src/screens/GameplayTips.jsx`: uses the `leaving` prop and calls `onLeave` on READY; nothing else changes (same fade-out, same `onReady` at its end).
- No change to `GameEngine`: `P` and the controller's menu button keep their own handling there.

**Docs** (as part of the implementation)

- `docs/navigation.md`: a "Desktop Escape key" section after "Mobile back button", with the table above, the reason for the Gameplay Tips / Game Screen difference, and a note that the web build ignores Escape.
- `docs/desktop-build.md`, section 3: under "Keyboard and mouse controls", note that Escape is handled (Phase D3); the item stays open for the rest.
- `docs/design-decisions.md`, "Desktop build (Steam)": Escape is desktop only, never quits, resumes on the Pause Overlay, and leaves from the Gameplay Tips but only pauses during play, with the reasons.
- `docs/implementation-status.md`: Phase D3.

**Verification**

- `npm run desktop:start`, Escape on every row of the table: Level Selection, How To Play, Settings, Game Over and You Win! go to the Main Menu with the screen transition; the Main Menu and the Intro do nothing; in a level, Escape opens the Pause Overlay and Escape again resumes; on a level with a tip (e.g. level 2), Escape leaves to the Main Menu and the menu music comes back; after READY, Escape during the fade does nothing; during the start delay, the core collapse and the Game Over delay it does nothing.
- Escape held down: one action only (it doesn't open and close the Pause Overlay repeatedly). Escape pressed during a screen transition: ignored.
- The window stays fullscreen after every Escape press; F11 still toggles it.
- `P`, the controller's menu button and the controller's right face button behave as before.
- `npm run dev` in a browser: Escape does nothing in the game (and still leaves the browser's fullscreen). The Android back button behaves as before, including doing nothing on the Gameplay Tips.
- `npm run lint` passes.

### Phase D4 — ENTER BOUNCERBACK with the controller on desktop

**Goal**

On the desktop builds, the Intro's `ENTER BOUNCERBACK` button works with the game controller, so the Steam Deck can be played from launch with its built-in controls only (a Steam Deck Verified requirement, `docs/desktop-build.md` section 6). A single press of the bottom face button (or RT) enters, even though that press is also the one that makes the controller visible to the game. The web and mobile builds don't change: there the Intro still ignores the controller, because browsers don't unlock audio on controller input.

Out of scope: any other screen's controller behavior, keyboard controls on the Intro, and skipping the Intro on desktop.

**The problem**

- The Intro button has `data-gamepad="ignore"`, so the menu navigation never selects it (`docs/game-controller.md`, "Intro"). The reason (audio needs a click, tap or key press) is a browser rule; Electron's autoplay policy doesn't need a user gesture, so on desktop the reason doesn't hold.
- Chromium only exposes a controller once one of its buttons is pressed on the page, also on the Deck in Game Mode where Steam's virtual controller exists from launch. That press fires `gamepadconnected`, but it never counts as a press: the reader's first poll only records the state, and the first frame with a new menu resets the reader. Making the button selectable alone would therefore need two presses: the first shows the selection, the second enters.

**Choices** (confirmed with the user)

- **Desktop only.** The Intro button stays ignored by the controller on the web and in the native apps (`isDesktop`, `src/desktop.js`).
- **The connecting press enters, on the Intro only.** When a controller connects while the Intro is up and the press that connected it is the bottom face button or RT, it becomes a held press on `ENTER BOUNCERBACK` (pressed look at once) and activates on release, like any other controller press (Phase 35). Any other button, the d-pad or a stick only shows the selection, as on every screen today.
- **Only on a button marked for it.** A new `data-gamepad` role, `connect-press`, marks the one button the connecting press may activate. On every other screen the connecting press still only shows the selection: on the Main Menu, picking up the controller must not start PLAY.
- **Missed presses are accepted.** A press during the Intro's screen-in (the first 0.5 s), or a tap so short it's released before the first poll after `gamepadconnected`, only shows the selection, or nothing during the transition; the player presses again.
- **The autoplay policy is set explicitly** in the Electron window (`autoplayPolicy: 'no-user-gesture-required'`, Electron's current default), so the game never depends on a default that could change.

**Implementation**

- `electron/main.js`: `autoplayPolicy: 'no-user-gesture-required'` in the window's `webPreferences`, with a comment (the Intro button is pressed with the controller on desktop, and controller input isn't a user gesture).
- `src/screens/IntroScreen.jsx`: the button's `data-gamepad` is `connect-press` when `isDesktop`, `ignore` otherwise. The comment explains both.
- `src/input/menuNavigation.js`:
  - A `connectPress` flag, set by the `watchGamepads` callback when a controller connects (next to `controllerMode = true`). The loop starting at mount because a controller is already exposed doesn't set it.
  - In `update()`, once the frame gets past the new-menu reset and the transition check: if the flag is set, it is cleared, and when the selected item has the `connect-press` role and the bottom face button or RT is down (`reader.isDown`, not `wasPressed`), `startPress(selected, button)` runs. The existing `updatePress()` activates it on release. The flag is also cleared when the frame stops at the transition check, so a connection during a transition never turns into a press later.
  - A `CONNECT_PRESS_SELECTOR` (`[data-gamepad~="connect-press"]`) next to the other role selectors; `ITEMS_SELECTOR` is unchanged (the role isn't `ignore`, so the button is selectable).
- No change in `src/input/gamepad.js`, the Intro's layout or its audio code: `unlock()` runs from the button's `onClick`, which `click()` triggers as it does for a mouse.

**Docs** (as part of the implementation)

- `docs/game-controller.md`: the "Intro" bullet (ignored on the web and in the apps; on desktop selectable, and the connecting press enters, with the reason); the `data-gamepad` row of the file table gets the `connect-press` role and notes that `ignore` is web and mobile only.
- `docs/design-decisions.md`, "Desktop build (Steam)": why the Intro takes the controller on desktop (Electron's autoplay policy; Steam Deck Verified), why the connecting press enters only on the Intro, and that missed presses during the screen-in are accepted.
- `docs/desktop-build.md`: section 6's "fully playable with the Deck's built-in controls" item notes the Intro is covered by Phase D4; the "Steam Deck test results" Controller item asks whether one press enters from the Intro.
- `docs/implementation-status.md`: Phase D4.

**Verification**

- `npm run desktop:start` with a controller connected to the Mac, and no button pressed since launch:
  - After the Intro's screen-in, one press and release of the bottom face button enters: the button shows selected and pressed while held, activates on release, and the Main Menu's music starts as usual. Same with RT.
  - Restart; first press on the d-pad, B or a stick: the selection shows, nothing else. The bottom face button then enters.
  - Restart; first press during the screen-in: nothing happens; a later press works.
  - Restart; click `ENTER BOUNCERBACK` with the mouse: works as before. On the Main Menu, the first controller press (bottom face button) only shows the selection on PLAY; it doesn't start a level.
- `npm run dev` in a browser: the controller still can't select or press the Intro button; the other menus behave as before.
- On the Deck (with the Phase D1 test, Game Mode and Desktop Mode): one press of A on the Intro enters, and the music plays.
- `npm run lint` passes.

### Phase D5 — Windows test build

**Goal**

A Windows x64 build of the game, wrapped in Electron like the Linux one, made on the Mac and tried on the Mac under CrossOver. It is the first pass of the Windows row in `docs/desktop-build.md`, section 5 (step 5 of "Suggested order", moved forward: it needs no Steam work and shows early whether anything in the wrapper behaves differently on Windows).

Out of scope: code signing, an installer, CI, Steamworks, Windows on ARM, and testing on a real Windows PC (none is available for now; it stays open in `docs/desktop-build.md`, section 8). The game runs exactly as in the Linux build; no change in `src/`.

**Choices** (confirmed with the user)

- **Output: a `.zip` of the unpacked app**, like the Linux `.tar.gz`: extract it and run `Bouncerback.exe`. No NSIS installer or portable `.exe`: Steam installs a depot's folder itself, so the zip is closest to what ships, and a portable `.exe` unpacks itself to a temporary folder on every launch.
- **x64 only.** Steam's Windows build is x64; Windows on ARM PCs run it under emulation.
- **Built on the Mac**, as the Linux build. electron-builder 26 edits the `.exe` (icon, version information) in JavaScript (`resedit`), so no Wine is needed to build; there are still no native modules. CI is left for a later phase.
- **Unsigned.** On a real Windows PC, SmartScreen warns on the first launch ("Windows protected your PC" → More info → Run anyway). Signing becomes its own phase once a certificate is bought (`docs/desktop-build.md`, section 2).
- **Tested under CrossOver on this Mac** (Wine, with the x64 code running through Rosetta 2). It shows whether the build is sound: it starts, the files and the saved-data folder are in place, the Windows code paths of Electron work (fullscreen, F11, quitting, links), the controller and the keyboard reach the game. It does **not** show how the game performs on Windows: the GPU calls go through translation layers (Direct3D → Metal) and the CPU through Rosetta, so frame rate, GPU status and controller details are noted but not taken as Windows results.
- **Executable name `Bouncerback.exe`** (the product name, as Windows apps usually are), not the Linux build's lowercase `bouncerback`.

**Implementation**

- `package.json`: a `desktop:build:win` script (`vite build`, then `electron-builder --win zip --x64`).
- `electron-builder.json`:
  - A `win` section: target `zip` x64, icon from `assets/native/icon-only.png` (1024×1024; electron-builder makes the `.ico` from it), `artifactName` `bouncerback-${version}-win-x64.${ext}` so it sits next to the Linux archive in `release/` without confusion.
  - A top-level `copyright` (`© 2026 Nik Nak Studio`), shown in the `.exe`'s file properties with the version and the company (`author` in `package.json`).
  - `files` stays as it is: only `dist/`, `electron/` and `package.json`, no `node_modules`.
- `electron/main.js`: nothing Windows-specific is expected. The Linux-only X11 switch is already behind `process.platform === 'linux'`; the user-data folder becomes `%APPDATA%\bouncerback\` by itself. If the CrossOver test needs a change in the wrapper (and not only a launch flag, see below), it is discussed before being made.
- No change in `src/`.

**Running it in CrossOver**: see "Test builds" in `docs/desktop-build.md` (Windows x64). Found during the test: the bottle needs Graphics set to DXVK, and the game the `--in-process-gpu` launch option, or the window stays blank (the reason is written there).

**Feedback to collect** (results go into `docs/desktop-build.md`, a new "Windows test results (CrossOver)" section)

- Starts? Which launch flags and graphics backend were needed; time to the Intro; any white flash; the log file and `launch-info.txt` (Electron and Chromium versions, GPU feature status: is WebGL hardware-accelerated?).
- Display: fullscreen on the Mac's screen, the whole UI scaled and nothing cut off; F11 to windowed and back; resizing the window.
- Rendering: the CRT and zoom blur look as in the browser (OLD TV off and on), no missing shapes or black screen. Frame rate noted, not judged.
- Audio: music and effects play, no crackle, volume steps work.
- Controller (the one used with the Mac): seen by the game, menus, ENTER BOUNCERBACK with it (Phase D4), gameplay, pause with the menu button.
- Keyboard and mouse: Escape on the menus and in a level (Phase D3), `P`, F11; mouse in menus and gameplay.
- Saved data survives closing and reopening, and is in the folder above.
- Quitting: EXIT GAME (Phase D2) and closing the window; no `Bouncerback.exe` left running in the bottle (CrossOver → the bottle → Quit / task list).
- Credit links: open in the Mac's default browser (CrossOver hands URLs to macOS)?
- The `.exe`'s icon and file properties (version, company, copyright) as shown under CrossOver, if it shows them.

**Docs** (as part of the implementation)

- `docs/desktop-build.md`:
  - Section 1, "Where the build runs": the Linux and Windows test builds are made on the Mac; CI still open.
  - Section 5: the Windows row's first pass (zip, unsigned, built on the Mac); the npm scripts item notes `desktop:build:win` (Phase D5), macOS to come.
  - "Test builds": a "Windows x64 (Phase D5)" part with "Running it in CrossOver" above, and an empty "Windows test results (CrossOver)" section with the feedback list, to fill after the test.
  - Section 8: note that a real Windows 10/11 PC test is still needed before release, since CrossOver isn't representative.
- `docs/tech-stack.md`: the Desktop Packaging row (Windows x64 zip next to the Linux build); the development environment row (the Windows build is made on the Mac too; CrossOver for a first test); `desktop:build:win` in the desktop commands.
- `docs/project-structure.md`: `electron-builder.json`'s comment names both build scripts.
- `docs/design-decisions.md`, "Desktop build (Steam)": Windows zip, x64 only, built on the Mac, unsigned, CrossOver as a smoke test only, with the reasons.
- `docs/implementation-status.md`: Phase D5.

**Verification**

- `npm run desktop:build:win` on the Mac produces `release/bouncerback-<version>-win-x64.zip` containing `Bouncerback.exe`, with no project `node_modules` inside the app's `resources/app.asar`; size noted next to the Linux archive's (about 130 MB).
- `npm run desktop:build:linux`, `npm run desktop:start`, the web build (`npm run build`) and the mobile builds (`npm run cap:sync`) are unchanged.
- In CrossOver: the steps in "Running it in CrossOver" work, and every item in "Feedback to collect" has an answer written into `docs/desktop-build.md`.
- `npm run lint` passes.

### Phase D7 — Desktop release hardening (RT1-11)

**Goal**

The desktop build closes the three loose ends found by `docs/red-team/report-1.md` before the Steam release: DevTools open to every player, a second copy of the game running on the same saved data, and a black window with no way out when the page crashes.

**Choices** (confirmed with the user)

- **DevTools only in unpackaged runs** (`npm run desktop:start`, `!app.isPackaged`). Packaged builds, test builds included, never open them. *(Proposed and rejected: a `--devtools` launch option for packaged builds.)*
- **One copy at a time:** a second launch quits at once and brings the first window to the front (`app.requestSingleInstanceLock()`, `second-instance`).
- **A crashed page quits the game** (the saved data is on disk). *(Proposed and rejected: reloading once, quitting on a second crash.)* A hung page (`unresponsive`) is only logged: it often recovers.

**Implementation**

- `electron/main.js`: the DevTools shortcut checks `app.isPackaged` in `before-input-event`; the single-instance lock wraps `app.whenReady()`, and `second-instance` restores, shows and focuses the window `createWindow()` returns; `render-process-gone` logs and quits, and the window's `unresponsive` / `responsive` events are logged. The log is `problems.txt`, next to `launch-info.txt` in the user-data folder, one timestamped line per event.
- Docs: `docs/desktop-build.md` ("Test builds", section 3), `docs/design-decisions.md` ("Desktop build (Steam)").

**Verification**

- Checked on the Mac with Electron run from a scratch entry file that imports `electron/main.js` (unpackaged, own user-data folder): a renderer crash forced with `webContents.forcefullyCrashRenderer()` writes `page gone: killed` to `problems.txt` and quits the game. A second launch on the same user-data folder quits at once (exit code 0), and the first copy gets `second-instance` and keeps a single window. On the Mac the first window doesn't come to the front over the terminal: macOS doesn't let a background app take focus that way.
- Still to check: on the Steam Deck and Windows, a second launch brings the first window to the front; a packaged build ignores Ctrl+Shift+I, and `npm run desktop:start` still opens DevTools.
