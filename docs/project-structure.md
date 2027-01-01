## 1. Project Folder Structure

```text
root/
├── android/                        # Capacitor Android native project
├── ios/                            # Capacitor iOS native project
├── capacitor.config.json           # Capacitor configuration
├── electron/                       # Desktop wrapper (Electron main process)
│   ├── main.js                     # Opens the window, serves dist/ through app://bouncerback/, writes launch-info.txt, quits on the game's request
│   └── preload.cjs                 # Preload bridge: exposes `window.bouncerbackDesktop` (quit) to the game
├── electron-builder.json           # Desktop packaging config (`npm run desktop:build:linux`, `npm run desktop:build:win`)
├── release/                        # Desktop builds made by electron-builder (not committed)
├── package.json                  
├── scripts/                        # Node scripts run through npm (deploy-ftp.js, validate-levels.js: checks src/levels/*.json against docs/level-file-schema.json, `npm run validate:levels`; level-difficulty-table.js: writes the level difficulty table to docs/level-table.md, `npm run level:table`, see docs/level-difficulty-table.md; third-party-licenses.js: regenerates THIRD-PARTY-LICENSES.md from the installed dependencies, `npm run licenses`; sync-android-version.js: copies the version from package.json into the Android versionName in android/app/build.gradle, `npm run version:android`; vite-game-content.js: Vite plugin that puts the build's levels and only the music, sounds and pictures they use into the bundle, as `virtual:game-content`; check-demo-build.js: checks that the demo build has nothing of the full game, run by `npm run build:demo`; see "Game content and the web demo" in docs/tech-stack.md)
└── assets/                         # Static assets
    ├── audio/                      # Sound effects & music files for Howler.js
    ├── images/                     # SVG vector assets and mobile app icon
    ├── interstitials/              # End-of-level PNG pictures, named by the level files' youWinInterstitial / gameOverInterstitial (the web demo's too, in their `demo` object)
    ├── motion/                     # Lottie animations (menu background)
    ├── native/                     # Sources for the native icons and splash (`npm run cap:assets` generates them into android/ and ios/)
    └── fonts/                      # Font files for the game (TTF and OTF formats).
└── docs/                           # Documentation for the implementation
    ├── mockups/                    # Reference images for layout and style
    │   └── restyle/                # Proposal mockups for the visual restyle (Phase 83, not the current look) and the script that draws them
    ├── archive/                    # Completed implementation phases, one file per development cycle (history only)
    ├── red-team/                   # Red-team reports (report-1.md, …): issues found by trying to break the game, with IDs, severities and the phases that fix them
    ├── design-decisions.md         # Design decisions taken while planning, with their reasons
    ├── tech-stack.md               # Tech stack & architectural boundaries
    ├── game-instructions.md        # The How To Play screen's text (the screen renders it)
    ├── navigation.md               # Navigation flow
    ├── game-controller.md          # Game controller terms, controls and input reading
    ├── graphical-specs.md          # Graphical specifications
    ├── project-structure.md        # Project structure
    ├── mobile-build.md             # Where the iOS / Android test builds are and how to launch them
    ├── desktop-build.md            # Overview of what is needed to publish the desktop versions on Steam (Windows, Linux; macOS to be considered)
    ├── implementation-guidelines.md  # Implementation guidelines
    ├── coding-style.md             # Code structure and style: modules vs classes, helpers, constants, naming, comments
    ├── level-file-schema.json      # Level file schema
    ├── react-pixi-example.jsx      # Example of a React Pixi component
    ├── post-processing.md          # How the post-processing (zoom blur, CRT) works (learning resource) and how to tune it
    └── react-pixi-usage-example.jsx  # Example of a React Pixi usage example
└── src/
    ├── audio/
    │   ├── screenTracks.js         # Names of the music tracks that belong to screens (menus, Game Over, You Win!), not to levels
    │   └── soundManager.js         # Centralized Howler.js sound controller
    ├── components/                 # React UI components (HUD, Menus, Modals)
    │   ├── Button.jsx              # Reusable button component
    │   ├── HUD.jsx                 # Heads-Up Display for in-game information
    │   ├── GamepadIndicator.jsx    # Main Menu's gamepad indicator: controller drawing (inline SVG) and text, switches when a controller is detected; hidden on mobile
    │   ├── HowToPlayDiagram.jsx    # Inline SVG example drawing of the arena for the How To Play screen
    │   ├── Logo.jsx                # The Main Menu logo's empty box in the layout: reports its position to the menu scene, which draws the logo
    │   ├── Menu.jsx                # Generic menu container component
    │   ├── MenuBackground.jsx      # Mounts the menu scene (src/menu/) behind the menu screens (mounted in App.jsx, persists across them)
    │   ├── SettingsControls.jsx    # MUSIC / SFX volume controls and the OLD TV button (Settings screen and Pause overlay)
    │   ├── Screen.jsx              # Base screen wrapper component (handles transitions, safe areas, etc.)
    │   ├── Overlay.jsx             # Generic overlay component to be placed on top of current screen content
    │   └── TextBox.jsx             # Floating text box component.
    ├── effects/                    # Reusable PixiJS post-processing; no game logic, no React (see docs/post-processing.md)
    │   ├── PostProcessing.js       # The pipeline: scene texture, builds the final pass from the effects' chunks, input mapping
    │   ├── postProcessing.frag.glsl  # The final pass's template, where the effects' GLSL chunks go
    │   ├── postProcessingSettings.js  # Values shared by the whole pipeline (resolution cap)
    │   ├── FullscreenPass.js       # One full-screen pass: a screen-covering rectangle + a fragment shader
    │   ├── fullscreen.vert.glsl    # Vertex shader shared by every pass
    │   ├── color.js                # Color helpers shared by the effects (0xRRGGBB to vec3, full-brightness hue)
    │   ├── zoomBlur/               # Zoom blur effect: streaks pointing away from a center
    │   │   ├── ZoomBlurEffect.js   # The effect
    │   │   ├── zoomBlurSettings.js # Its tunable values
    │   │   ├── zoomBlur.frag.glsl  # Its own pass: the blurred copy (low resolution)
    │   │   └── zoomBlurMix.glsl    # Its chunk of the final pass: the blur mixed over the image
    │   ├── phosphor/               # Phosphor persistence effect: fading trails behind what moves
    │   │   ├── PhosphorEffect.js   # The effect
    │   │   ├── phosphorSettings.js # Its tunable values
    │   │   ├── phosphor.frag.glsl  # Its own pass: the next history (low resolution)
    │   │   └── phosphor.glsl       # Its chunk of the final pass: the trails over the image
    │   ├── bloom/                  # Bloom effect: a soft glow around bright shapes
    │   │   ├── BloomEffect.js      # The effect
    │   │   ├── bloomSettings.js    # Its tunable values
    │   │   ├── bloom.frag.glsl     # Its own passes: one direction of a blur (low resolution), run twice
    │   │   └── bloom.glsl          # Its chunk of the final pass: the glow added over the image
    │   └── crt/                    # CRT effect: curved glass, chromatic aberration, scanlines, mask, vignette
    │       ├── CrtEffect.js        # The effect
    │       ├── crtSettings.js      # Its tunable values
    │       ├── crt.glsl            # Its chunk of the final pass
    │       └── curvature.js        # The curved glass's formula in JavaScript, for pointer input (twin of crtWarp() in crt.glsl)
    ├── utils/                      # Helpers shared by every layer; no React, no PixiJS
    │   ├── math.js                 # Number helpers (clamp)
    │   ├── openLink.js             # Opens a web page in a new tab (Credits, the demo's FULL GAME button)
    │   └── savedData.js            # What the game remembers between sessions (localStorage), safe when storage is unavailable
    ├── input/                      # Game controller (Gamepad API); no React, no PixiJS
    │   ├── gamepad.js              # Polled controller reader: button presses, sticks with drift thresholds
    │   ├── konamiCode.js           # Detects the Konami Code in the d-pad presses
    │   └── menuNavigation.js       # Controller navigation of the menu screens (selection class + click())
    ├── menu/                       # The menu screens' PixiJS scene, behind their HTML layer; no React
    │   ├── MenuScene.js            # PixiJS application: the Lottie background animation (canvas renderer) as a texture, and the logo
    │   ├── MenuLogo.js             # The Main Menu logo: one shape per piece, blink, and the screen transitions (twin of index.css's)
    │   ├── logoPieces.js           # The logo's vector paths, one per piece, and the web demo's word DEMO
    │   └── menuSettings.js         # Its tunable values (resolution cap)
    ├── game/                       # Pure game logic & PixiJS implementation
    │   ├── GameEngine.js           # Main PixiJS application orchestrator
    │   ├── timeBackwards.js        # Time goes backwards: the charge limit, the cutoff and the random charge (no PixiJS)
    │   ├── timeBackwardsSettings.js # Tunable values of the time goes backwards property
    │   ├── ringCollapseSettings.js # Tunable values of the ring collapse ending (the last level)
    │   ├── corePressSettings.js    # Tunable values of the core press animation (pressed size, shrink and release times)
    │   ├── levelLoader.js          # Validates level JSON and derives runtime values (timer, speeds, intervals, interstitial URLs)
    │   ├── additionalMechanics.js    # Enum constant with the names of the additional game mechanics
    │   ├── chargedAtomHoldSettings.js # Its tunable values (points per second while an atom is held, size of each score step)
    │   ├── interstitialSettings.js # Tunable values of the end-of-level interstitials (input lock time)
    │   ├── scoring.js              # Pure score formulas and high-score persistence
    │   ├── maxScore.js             # A level's score ceiling (behind CAPACITY on the result screens, and the level difficulty table)
    │   ├── oldTv.js                # The Settings "OLD TV" switch (the CRT effect), persisted
    │   ├── levelProgress.js        # Level unlocking: the unlocked tier and beaten levels, persisted
    │   ├── color.js                # Color helpers (interpolation for the gameplay color transitions)
    │   ├── easing.js               # Easing curves for the gameplay animations (quadratic in / out / in-out)
    │   └── entities/               # Game objects
    │   │   ├── AtomEmitter.js      # The central element that stays in place and spawns atoms.
    │   │   ├── ContainmentRing.js  # The ring where the atoms are escaping from
    │   │   ├── Paddle.js           # The paddles to be spawned by the player
    │   │   ├── PaddleFlash.js      # Subtle echo arc drawn outside the ring when a paddle bounces an atom
    │   │   ├── CaptureCircle.js    # Expanding ring in the atom's color behind the core, one per capture (capture burst)
    │   │   ├── AtomPulse.js        # Beat pulse around a charged atom while it crosses the core (capture window)
    │   │   └── Atom.js             # The balls moving around
    ├── levels/                     # Levels
    │   ├── level1.json             # Level 1 data
    │   ├── level2.json             # Level 2 data
    │   ├── level3.json             # Level 3 data
    │   ├── level4.json             # Level 4 data
    │   ├── level5.json             # Level 5 data
    │   ├── level6.json             # Level 6 data
    │   ├── level7.json             # Level 7 data
    │   ├── level8.json             # Level 8 data
    │   └── level9.json             # Level 9 data
    ├── screens/                    # React screens, built from the generic components above
    │   ├── IntroScreen.jsx         # First screen: ENTER BOUNCERBACK button (unlocks audio)
    │   ├── MainMenuScreen.jsx      # Main menu screen with the game logo (menu music and background animation start here)
    │   ├── SettingsMenuScreen.jsx  # Settings menu screen
    │   ├── CreditsScreen.jsx       # Credits screen: who made the game, LICENSES (opens the licenses file on GitHub), Back
    │   ├── HowToPlayScreen.jsx     # How To Play screen: instructions text, example drawing, Back
    │   ├── LevelSelectionMenuScreen.jsx  # Level selection menu screen
    │   ├── GameScreen.jsx          # Houses the PixiCanvas component & HUD overlay
    │   ├── GameOverScreen.jsx      # Game over screen (replaces the Game Screen)
    │   ├── YouWinScreen.jsx        # You win screen (replaces the Game Screen)
    │   ├── ResultScreen.jsx        # Shared layout of the Game Over and You Win screens
    │   ├── PauseOverlay.jsx        # Pause overlay on top of the Game Screen (second development cycle)
    │   └── InterstitialText.jsx    # The text over an end-of-level interstitial picture (plain HTML over the canvas)
    ├── App.jsx                     # React top-level router / screen switcher
    ├── main.jsx                    # React entry point
    ├── demo.js                     # `isDemo`: whether this is the web demo build (`vite --mode demo`), and the full game's address
    ├── fullscreen.js               # Fullscreen API for the web build (Phase 71): `canToggleFullscreen()`, `isFullscreen()`, `toggleFullscreen()`, `onFullscreenChange()`; hidden in the native apps
    ├── desktop.js                  # Desktop (Electron) builds: `isDesktop` and `quitDesktop()` through the preload bridge; no-ops elsewhere
    └── index.css                   # Global styles & mobile safe-area setup
└── project-files/                  # non-code files for asset building (project files). Affinity, Ableton Live project files, 
