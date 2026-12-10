# Tech Stack & Architecture Specification: Casual Arcade Game

This document defines the core technology stack, architectural boundaries, project structure, and implementation guidelines for developing a cross-platform (Web and Mobile via Capacitor) casual arcade game. It is designed to guide AI agents and developers working on the codebase.

---

## 1. Core Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **UI & Screens** | **React.js** | Manages application routing, menus, settings, HUD overlays, and modal screens. |
| **Rendering & Graphics** | **PixiJS** | High-performance WebGL 2D rendering engine utilizing `PIXI.Graphics` for real-time vector graphics and shape drawing. |
| **Animations** | **PixiJS Ticker (`app.ticker`)** | Drives the 60 FPS game loop, physics steps, frame-by-frame updates, and continuous animations. |
| **Input Management** | **PixiJS Event System / Vanilla JS** | Handles touch and mouse interactions seamlessly across desktop browsers and mobile webviews (`touchAction: 'none'`). |
| **Game Controller** | **Gamepad API** (browser, no library) | Polled once per frame: by the `GameEngine` in `app.ticker` during gameplay, and by a small DOM module (`src/input/`) for menu navigation. Only controllers with the `standard` mapping. See `docs/game-controller.md`. |
| **Post-processing** | **Custom GLSL shaders** on PixiJS full-screen meshes (WebGL only) | The zoom blur and CRT effects on the game arena, and the CRT on the menu screens (`src/effects/`, see `docs/post-processing.md`). |
| **Menu Background Animation** | **lottie-web** (canvas player) | Draws the Lottie vector animation behind the menu screens into an off-screen canvas, shown by the menus' own PixiJS application as a texture (`src/menu/`). |
| **Audio** | Manages cross-platform sound effects and background music playback. |
| **Mobile Packaging** | **Capacitor** | Wraps the web application into native iOS and Android packages. Native-only setup (landscape lock, splash, background pause) lives in `src/native.js` and does nothing in the browser. |
| **Desktop Packaging** | **Electron 44** + **electron-builder** | Wraps the web build into Windows, Linux and (to be considered) macOS builds for Steam. The main process (`electron/main.js`) serves `dist/` through a custom `app://bouncerback/` protocol and never touches game state; a preload bridge (`electron/preload.cjs`, read by `src/desktop.js`) is the only way the game talks to it (so far: quit); so far the Linux x64 `.tar.gz` and Windows x64 `.zip` test builds exist. See `docs/desktop-build.md`. |
| **Steam Integration** *(planned)* | **Steamworks SDK** through a Node binding (`steamworks-ffi-node` likely; chosen in its phase, see `docs/desktop-build.md`) | Runs in Electron's main process only. Minimum scope: launch through Steam and the overlay. See `docs/desktop-build.md`. |

---

## 2. Architectural Division of Labor

To maintain high performance (60 FPS) and clean code organization, a **strict separation of concerns** is enforced between React and PixiJS:

### React Domain (DOM Layer)
* **Responsibility:** Static UI layouts, state-driven menus, pause overlays, score HUDs, and screen transitions.
* **Rule:** React sits *on top* of the game canvas as an absolute or fixed HTML layer. It does not control frame-by-frame game object properties.

### PixiJS Domain (Canvas Layer)
* **Responsibility:** The isolated game loop, scene management, asset loading, vector rendering, physics calculations, and in-game touch/mouse event handling.
* **Rule:** PixiJS owns the canvas entirely. 

---

## 3. Critical Architectural Rules & Guidelines

1. **Avoid the "Two Loops" Trap:**
   * Never bind fast-moving game state (player coordinates, particle positions, active enemy loops) to React's `useState`. 
   * Let PixiJS run its internal `app.ticker` loop completely decoupled from React state. Only emit low-frequency updates (e.g., scoring milestones, game-over triggers, lives counter changes) outward to React when necessary.

2. **Mobile Touch & Viewport Handling:**
   * The container hosting the PixiJS canvas must have `touchAction: 'none'` applied via CSS or inline styles to prevent default mobile browser gestures like rubber-band scrolling, panning, or pinch-to-zoom.
   * Ensure mobile safe areas (`env(safe-area-inset-top)`, etc.) are respected in the root layout styling.

3. **Audio Context Initialization (Howler.js):**
   * Mobile browsers block audio playback until an explicit user interaction occurs. Ensure Howler sounds are initialized or unlocked upon clicking the "Start Game" or main menu button within React. Howler audio manager must be available across all screens, as there will be music and sound effects on all screens, not only during gameplay.

4. **Lifecycle Cleanup:**
   * Always properly destroy the PixiJS application instance on React component unmount (`app.destroy(true, { children: true, texture: true })`) to prevent memory leaks or duplicate canvases inside mobile WebViews.

---

## 4. Development Environment Prerequisites

| Target | Requirement | Notes |
| :--- | :--- | :--- |
| **Web dev (Vite)** | Node.js + npm | No Docker, VMs, or background daemons needed. `npm run dev` is a plain foreground process. |
| **iOS packaging (Capacitor)** | Full **Xcode** app (from the App Store), not just Xcode Command Line Tools | `npx cap add ios` and running/building in the iOS Simulator require the full Xcode app. CLI tools alone are insufficient — `xcodebuild` fails if `xcode-select` still points at a Command Line Tools-only install. After installing Xcode, run `xcode-select -s /Applications/Xcode.app`. |
| **Desktop packaging (Electron)** | Node.js + npm only | `npm install` downloads Electron. The Linux x64 and Windows x64 builds are made on the Mac (no Linux or Windows machine, and no Wine, needed); the Windows build is tried on the Mac under CrossOver. When running Electron from a VS Code terminal, unset `ELECTRON_RUN_AS_NODE` (VS Code sets it, and it makes Electron run as plain Node). |
| **Android packaging (Capacitor)** | Android Studio + Android SDK (API 36, Build-Tools 36.0.0) + **JDK 21** | Separate toolchain from iOS; not needed for the iOS path. Android Studio's bundled JDK may be newer (25) and Gradle 8.14 can't run on it ("Unsupported class file major version"): install a JDK 21 (`brew install openjdk@21`) and set `JAVA_HOME` to it for terminal builds. Set `ANDROID_HOME` to the SDK folder. |

Web development (Vite dev server, Phases 0–7) does not require any of the mobile toolchains above. They are only needed for mobile packaging (Phase 10).

**Web demo commands:** `npm run dev:demo` runs the dev server as the web demo (Vite's `demo` mode, read through `isDemo` in `src/demo.js`). `npm run build:demo` builds it into `dist/` and checks the result. `npm run build:deploy` builds the demo and uploads it: the web site is the demo. Every other command makes the full game, in the same `dist/`, so don't run `npm run deploy:ftp` on its own after one of them: it uploads whatever is there.

**Game content and the web demo:** the code doesn't import levels, music, sound effects or interstitial pictures directly. A Vite plugin, `scripts/vite-game-content.js`, reads the level files and generates the module `virtual:game-content` with the build's levels and the URLs of only the assets they use. In the demo these are the levels up to `DEMO_LAST_LEVEL`, with what a level file's `demo` object has in place of the level's own properties. An asset the module doesn't import isn't in the build. Don't import these assets with `import.meta.glob`: it would bring all of them back. After a demo build, `scripts/check-demo-build.js` fails if `dist/` has any sound or picture the demo doesn't use.

**Desktop commands:** `npm run desktop:start` (build the web app and run it in Electron on this machine), `npm run desktop:build:linux` (build the Linux x64 `.tar.gz` into `release/`), `npm run desktop:build:win` (build the Windows x64 `.zip` into `release/`). See "Test builds" in `docs/desktop-build.md`.

**Mobile commands:** `npm run cap:sync` (build the web app and copy it into `ios/` and `android/`), `npm run cap:ios` / `npm run cap:android` (sync and open Xcode / Android Studio), `npm run cap:assets` (regenerate the native icons and splash from `assets/native/`). After changing web code, run `cap:sync` and rebuild from the IDE. The native config changes made by hand: landscape-only orientation (`Info.plist`, `AndroidManifest.xml`), the Android theme in `res/values/styles.xml` (black window, drawn into the camera cutout, black system splash) and the adaptive icon files in `res/`; keep them when regenerating.

---
