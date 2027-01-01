# Bouncerback — Implementation Status

Tracks progress against the phases: pending ones are in `docs/implementation-plan.md`, completed ones in `docs/archive/` (one file per development cycle). Update this file whenever a phase is completed.

Legend: `[x]` done · `[ ]` pending · `[~]` won't do

---

## First Development Cycle (MVP) — ✅ Complete

- [x] **Phase 0** — Project scaffolding
- [x] **Phase 1** — App shell & navigation
- [x] **Phase 2** — Audio manager
- [x] **Phase 3** — Level data & loader
- [x] **Phase 4** — PixiJS GameEngine & entities
- [x] **Phase 5** — Screens & HUD wiring
- [x] **Phase 6** — Scoring & rules
- [x] **Phase 7** — QA pass (web)

## Second Development Cycle (Quality of Life) — ✅ Complete

- [x] **Phase 8** — Pause functionality (`PauseOverlay` over the frozen game: MUSIC / SFX / OLD TV, EXIT TO MENU, RESUME, on a panel in the gameplay background's color; `P` or the controller's menu button toggles it, only while playing; auto-pause when the tab is hidden or the window loses focus; music and SFX pause with the game. The on-screen Pause button for touch-only devices is left for a later phase)
- [x] **Phase 9** — Screen transitions (old-TV effect on every screen change, pure CSS, on the screen's elements only — backgrounds, the menu animation and the game canvas stay still: 1 s screen-out — fade out, color blends to transition dark yellow `#666600` then transition dark red `#660000`, vertical shake at the end — then 0.5 s fade-in)
- [x] **Phase 10** — Mobile packaging (Capacitor `ios/` and `android/` added; landscape-only in `Info.plist` and the Android manifest plus a runtime lock; icons and a logo-on-black splash generated from `assets/native/`; Android fullscreen with the system bars hidden; the game pauses when the app goes to the background; `npm run cap:*` scripts. Checked on the Android emulator, and on the iOS simulator up to the splash and Intro; the iOS credit links and background pause still need a manual check)
- [~] **Phase 11** — Rotate-device overlay — **won't do** (the native apps are locked to landscape in Phase 10; the web build is not a supported play target, so a portrait warning isn't needed)
- [~] **Phase 12** — Optional visual effects — **won't do** (`palette_invert`, `glow_pulse`, level `vfx` timelines; the `vfx` arrays in the level files stay empty)
- [x] **Phase 13** — Level unlocking (levels grouped in tiers by a required `tier` in the level file; tier 0 is unlocked from the start, beating every level of the highest unlocked tier unlocks the next; progress saved in `localStorage`. Level Select shows one row per tier, equal-width buttons sized for 14-character names, locked levels as 12 dashes that can't be clicked or selected with the controller)
- [x] **Phase 14** — Results ambience track (Game Over plays `game_over_lose.mp3`, You Win! plays `game_over_win.mp3`, once with no loop; preloaded when the outcome is known)
- [x] **Phase 15** — Capturable atom cue (charge ≥ 3 yellow → red)
- [x] **Phase 16** — One-life-left background (fade to dark red `#660000`; `#550000` from Phase 34)
- [x] **Phase 17** — Late-paddle grace window (atoms escape only once their center crosses the ring)
- Paddle visual feedback:
  - [x] **Phase 18** — Paddle lifetime fade (set paddles fade 100% → 20% opacity over the second half of their lifetime)
  - [x] **Phase 19** — Paddle bounce flash (subtle arc echo drifting outward from the paddle, outside the ring; restarts on each bounce)
- [x] **Phase 20** — Capture window feedback (core 25% larger; charged atoms crossing the core pulse once per beat in their color, 50% → 0% opacity)
- [x] **Phase 21** — Core collapse animation (2 s: core grows to ring size with grey fill while atoms ease to a stop, then everything collapses into the center)
- [x] **Phase 22** — Capture animation (a captured atom moves to the center of the core while shrinking to 0 over 0.5 s, ease-in)
- [x] **Phase 23** — Menu background animation (Lottie `intro_animation.json` plays uninterrupted behind Intro, Main Menu, Level Select and Settings; loops frames 0–7785)
- [x] **Phase 24** — Enter screen & menu music start (`ENTER BOUNCERBACK` screen before the Intro unlocks audio; the menu track starts on the Intro with no fade-in, and the menu animation starts with it)
- [x] **Phase 25** — Level start animation (the ring grows from radius 0 in 0.25 s, then the core grows from radius 0 in 0.5 s, both ease-out, inside the 3 s start delay)
- [x] **Phase 26** — Intro & Main Menu merge (the `ENTER BOUNCERBACK` screen becomes the Intro; the old logo-only Intro is removed; the logo moves to the top of the Main Menu, where the menu track and animation now start)
- [x] **Phase 27** — Logo blink (about once every 2 seconds, at random moments, a random logo piece turns white and fades back to black in 0.15 s)
- [x] **Phase 28** — Intro headphones note ("GRAB YOUR BEST HEADPHONES FIRST ;)" above the `ENTER BOUNCERBACK` button, 32px, no border; the button stays centered)
- [x] **Phase 29** — Main Menu credits & mixed-case text ("A game by NIK NAK STUDIO" / "Music and sfx by MAN FROM SPACE" at the bottom of the Main Menu, 24px, mixed case, the names link to niknak.es / manfromspace.com in a new tab with no link styling or feedback; the Intro note becomes "Grab your best headphones first ;)")

## Third Development Cycle — ✅ Complete

- Game controller support (see `docs/game-controller.md`):
  - [x] **Phase 30** — Gamepad API fundamentals (`src/input/gamepad.js`: polled reader, one active controller, press detection, stick engage/release thresholds against drift)
  - [x] **Phase 31** — Menu navigation (d-pad / left stick move, bottom face button or RT activate, right face button back; selected item gets a double border via `outline`; not on the Intro, which must unlock audio)
  - [x] **Phase 32** — Gameplay (each stick drags and sets its own paddle; bottom face button, LT, RT, L3 or R3 captures; no pause action yet)
  - [x] **Phase 33** — Shared paddles for both sticks (either stick places the next paddle; the two-paddle FIFO decides which one goes, replacing one paddle per stick)
- [x] **Phase 34** — Paddle replacement warning (while a new paddle is being dragged, the set paddle its release will push out turns red `#FF0000` at once; mouse, touch and sticks; the one-life-left background darkens to `#550000` so the red stands out)
- [x] **Phase 35** — Controller press feedback (a menu button activated with the controller shows the mouse's pressed look while held and activates on release; a press can be cancelled)
- [x] **Phase 36** — Last life zoom (on the loss of the last life, the other atoms freeze; the last atom keeps escaping without fading for 0.5 s, then freezes; the camera then zooms 8× in 0.5 s, ease-out, on the point midway between the atom and where it crossed the ring, panning it to the center; Game Over 2 s after the loss)
- CRT effect on the game arena (reusable post-processing in `src/effects/`, one folder and settings file per effect, documented in `docs/post-processing.md`; the HUD stays flat in React):
  - [x] **Phase 37** — Post-processing pipeline & zoom blur (arena rendered to a texture; low-res zoom blur from the core mixed at 15%)
  - [x] **Phase 38** — CRT layers & input mapping (curved glass, chromatic aberration, scanlines, phosphor mask, vignette; touch and mouse follow the curved image)
  - [x] **Phase 39** — Old TV setting (Settings switch for the CRT layers, off by default and saved; the zoom blur stays on)
  - [x] **Phase 40** — Effects split (`zoomBlur/` and `crt/` each with their own settings, GLSL chunk and code; `PostProcessing` composes the chunks into one final pass, so no extra GPU time)
- [x] **Phase 41** — How To Play screen (`HOW TO` button on the Main Menu below SETTINGS; opens a screen with the instructions from `docs/game-instructions.md`, the example drawing and Back, over the menu background animation like the other menu screens)
- CRT on the menus (the OLD TV switch also covers the menu background animation and the Main Menu logo on Main Menu, Level Select, Settings and How To Play; buttons and texts stay flat in React):
  - [x] **Phase 42** — Menu background in PixiJS (Lottie's canvas renderer into a texture in a new `src/menu/MenuScene`; no visible change)
  - [x] **Phase 43** — Logo in the menu scene (the logo's pieces drawn by PixiJS with their blink and screen transitions; an invisible DOM box keeps its layout; no visible change)
  - [x] **Phase 44** — CRT on the menus (the menu scene through `CrtEffect` with its own brightness and vignette, following OLD TV, live on Settings; new configurable glass-edge color, black by default)
- [x] **Phase 45** — Mobile back button (Android back goes to the Main Menu from Level Select, How To Play, Settings, Game Over and You Win!; it opens the Pause Overlay during play and resumes from it; leaves the app on Intro and Main Menu; does nothing while the game can't be paused or during transitions)
- [x] **Phase 46** — Capture burst (a ring in the captured atom's color grows from the center behind the core and fades out in 0.5 s, together with the atom's pull-in; one per capture, overlapping)
- [x] **Phase 47** — Gameplay tips (optional `tip` lines in the level file, shown with a READY button over the empty arena before the level starts; READY fades them out, then the start animation and start delay run; level 2 has the capture tip as the first one)
- Additional game mechanics (bouncing atoms back with paddles is the only core mechanic; every other mechanic is an additional one and each level chooses its own in `additionalGameMechanics`; the names are `atom capture`, `supercharged atom` and `charged atom hold`):
  - [x] **Phase 48** — Additional mechanics infrastructure & atom capture (names come from one enum constant and the level file schema lists the same ones; `atom capture` makes bouncing charge atoms and enables capture; level 1 doesn't have it, levels 2–5 do; `supercharged atom` and `charged atom hold` are reserved names with no behavior yet)
  - [x] **Phase 49** — Charged atom hold (pressing a capture input holds a capturable atom: it stops, shakes and scores at a rate set in `chargedAtomHoldSettings.js`, paid in steps also set there; releasing captures it as usual; levels 3–5)
  - [x] **Phase 50** — Supercharged atom (halfway through the level one extra atom is generated, at double the speed of the others, with twenty charges and its own color, supercharged purple; levels 4 and 5)
  - [x] **Phase 51** — Hold sound effects (a hold plays the one-shot `hold_trigger` and starts the looped `hold_loop` at the same moment; the loop fades in and out over 15 ms and stops when the hold ends; the supercharged atom keeps using `launch` and `capture`)
  - [x] **Phase 52** — Supercharged launch sound (the supercharged atom plays its own `launch_super` when it is generated, instead of `launch`, never both)
- [x] **Phase 53** — Konami Code (on Level Select, up up down down left right left right on the d-pad unlocks every level, or locks them again as on a fresh install when they're all unlocked; no B A; in every build)
- [x] **Phase 54** — Gamepad indicator (Main Menu: a controller drawing with "You can use a gamepad" or "Gamepad detected", switching as soon as a controller is detected; 350px right of center, from the SETTINGS top to the HOW TO bottom; not on phones and tablets)
- [x] **Phase 55** — Blinking buttons (the text of `ENTER BOUNCERBACK` and of unlocked levels not yet beaten blinks, 1 s on / 1 s off, all in sync; it keeps blinking under the controller's selection and the pressed look, and turns steady on activation)
- [x] **Phase 56** — Paddle count per level (optional `paddles.count` in the level file: how many paddles can be set at once before setting one more removes the oldest; 2 if missing, at least 1; replaces the fixed `MAX_ACTIVE_PADDLES`, the replacement warning follows it)
- Storytelling, end-of-level interstitials (optional `youWinInterstitial` / `gameOverInterstitial` objects in the level file, with a `screen`: a PNG in `assets/interstitials/`, and an optional `text`; missing or blank screen, no picture):
  - [x] **Phase 57** — Interstitial fields in the level files (schema `pattern` for a `.png` file name with no folder; the loader and `validate:levels` check the file exists; the loader gives the engine its URL)
  - [x] **Phase 58** — Interstitial display (after the last life zoom or the core collapse the picture cuts in, in the game canvas, contain fit with black bars, through the arena's bloom and CRT with OLD TV on, never the zoom blur; HUD hidden, complete silence; continues on release of a tap, click, bottom face button, RT, Enter or Space after a short input lock, then the result screen cuts in with its screen-in; the result is saved when the picture appears; back and Escape do nothing on it)
- [x] **Phase 59** — Ring collapse ending (optional `ringCollapse` in the level file, set on level 9: after the core collapse the containment ring holds and collapses, then a series of big rings (`OUTER_RING_COUNT`) from half the canvas diagonal collapse back to back, each faster, with `ring_collapse` sped up to match; tunable in `ringCollapseSettings.js`) — *checked in an automated Chrome run at 1280x720 with OLD TV on; sound, pause, other screen shapes and frame rates not checked yet*
- [x] **Phase 60** — Final ring collapse sound (the last big ring of the ring collapse plays `ring_collapse_final` instead of `ring_collapse`, at normal speed, ringing out over the pause before the You Win! picture) — *not checked by ear yet*
- [x] **Phase 61** — Phosphor persistence (with OLD TV on, bright things that move in the arena leave fading trails, like a CRT phosphor's afterglow; history kept in two low-resolution textures taking turns, `max` of the scene and the faded history, decay set in seconds as a half-life, a per-frame cut-off so faint values reach black; trails drift to cyan as they fade (freshness in the history's alpha); not on the interstitials or the menus; tunable in `phosphorSettings.js`, switch `PHOSPHOR_ENABLED`) — *lint and build pass; not checked on screen yet, values to tune by eye*
- [x] **Phase 62** — No paddles from presses near the core (a mouse, touch or pen press closer to the core than two thirds of the ring's radius places no paddle, in every level; the core's capture, hold and atom creation still come first; the controller is unchanged; How To Play text unchanged) — *lint and build pass; not checked on screen yet*
- [x] **Phase 63** — Core press animation (every press on the core, mouse, touch, pen or a controller capture button, shrinks it linearly while held and grows it back linearly on release, whatever the press does; during play only; tunable in `corePressSettings.js`) — *lint passes; not checked on screen yet*
- [x] **Phase 68** — Interstitials always with the OLD TV look (bloom and CRT on the end-of-level pictures even with OLD TV off; the arena and the menus still follow the switch) — *checked in headless Chrome with OLD TV off*

## Web Demo (Phases 64–67, 69 and 70) — ✅ Complete

The demo build for the web (`vite --mode demo`), now complete; its phases are in `docs/archive/cycle-3.md`.

- [x] **Phase 64** — Demo build mode, levels 1–4 only (`npm run build:demo`; unused music, pictures and sounds left out of the build by a Vite plugin that reads the level files, and checked after every demo build; `build:deploy` now uploads the demo) — *levels 1–4 played to the end in headless Chrome, with extra lives; not deployed yet*
- [x] **Phase 65** — Locked levels 5–9 on the demo's Level Select (drawn like any locked level, they never unlock; only their number and tier are in the demo) — *checked in headless Chrome with mouse, touch and a simulated controller, Konami Code included; not tried with a real one*
- [x] **Phase 66** — Demo interstitial for level 4 (a picture and text that send the player to the full game at itch.io, set by the level file's optional `demo` object; each build has only its own) — *checked in headless Chrome at 1280x720 and 844x390; not checked on a real phone*
- [x] **Phase 67** — "DEMO" in the Main Menu logo (vector outlines of the game's font at 51px, under the wordmark and flush with its right edge, drawn with the logo so the CRT processes it; it doesn't blink; adds `isDemo` and `npm run dev:demo`) — *checked in headless Chrome at 1920x1080, 1280x800, 844x390 and 640x480; not checked on a real phone*
- [x] **Phase 69** — FULL GAME button on the demo's You Win! screen (first button, only after the demo's last level; opens the itch.io page in a new tab) — *checked in headless Chrome with mouse and a simulated controller; not checked whether browsers let a real controller open the tab*
- [x] **Phase 70** — FULL GAME button on the demo's Main Menu (under CREDITS, following the MAIN MENU (demo) mockup; opens the itch.io page in a new tab) — *checked in headless Chrome at 1920x1080, 1280x800, 844x390 and 640x480, with mouse and a simulated controller; not checked on a real phone*
- [x] **Phase 71** — FULLSCREEN button in Settings and the Pause overlay (web: Fullscreen API on the whole page, label follows the browser, not saved; hidden in the mobile apps and the desktop build until Phase D6; Settings is five fixed slots) — *checked in headless Chrome at 1920x1080, 844x390 and 640x480 with the mouse; not checked with a real controller, Safari, Firefox or a phone*
- [x] **Phase 72** — CAPACITY on the Game Over and You Win! screens (the score as a percentage of the level's score ceiling, floored to one decimal and capped at 100%, in place of the hidden MAX) — *checked in headless Chrome at 1920x1080, 844x390 and 640x480, the screens opened directly; not reached by playing a level*
- [x] **Phase 73** — Supercharged atom: later, and worth an extra life (generated when three quarters of the level's time are consumed instead of half; capturing it gives one life, with no maximum) — *spawn timing and life gain checked with a stubbed engine; not played in the running game*

## Red-Team Report 1 fixes (Phases 74–82) — ⏳ Pending

The fixes for `docs/red-team/report-1.md`, planned in `docs/implementation-plan.md`; the choices marked "proposed" there are still to confirm with the user. RT1-10 (FTP deploy) and RT1-13 (tests) are deferred. Completed phases go to `docs/archive/cycle-3.md`.

- [x] **Phase 74** — Interrupted input: cancelled touches, controllers disconnected or replaced (RT1-01, RT1-02) — *checked in headless Chrome with synthetic touches and a stubbed controller; not yet on a phone or with a real controller*
- [ ] **Phase 75** — When the game can't run: no WebGL, React render errors, lost WebGL context (RT1-03, RT1-14)
- [ ] **Phase 76** — The Konami Code keeps the real progress (RT1-04)
- [ ] **Phase 77** — One level validator for the script, the build and the game (RT1-05)
- [ ] **Phase 78** — Pausing and silence while the player is away (RT1-07)
- [ ] **Phase 79** — Score updates and the high score (RT1-08)
- [ ] **Phase 80** — No waits without a way out: screen transitions, end-of-level picture (RT1-09)
- [ ] **Phase 81** — Sound voice bookkeeping (RT1-12)
- [ ] **Phase 82** — Game time follows the music: the start waits for the track (RT1-06)

## Visual restyle (Phase 83) — ⏳ On hold

- [ ] **Phase 83** — Visual restyle after the promo art, gameplay (on hold: the visuals must be changed and approved first; proposal mockups in `docs/mockups/restyle/`)

## Time Goes Backwards (Anticoherence) — ✅ Complete

Planned in `docs/time-goes-backwards-implementation-plan.md`, with its own numbering (T1, T2…); completed phases go to `docs/archive/time-goes-backwards.md`.

- [x] **Phase T1** — Level property, lives and timer (optional `timeGoesBackwards` in the level file; lives are computed as usual, but the HUD shows them counting up from 1 and the dark red background follows what it shows; the HUD shows elapsed time; set on level 6) — *TIME reaching the level's full time wasn't seen in the automated run*
- [x] **Phase T2** — Atom creation, charge loss and disappearing (a press on the core creates an atom that grows and launches on release, or at the cutoff; atoms are born with a random charge limited by the time left, lose one per bounce and disappear at the core at charge 1; the core stops emitting at the cutoff; `CORE_EMITS_ATOMS` setting) — *the reversed sounds waited for T5*
- [x] **Phase T3** — Reversed effects during play (capture burst, paddle bounce echo, atom pulse and paddle lifetime fade run their normal formula on mirrored progress, through a `reversed` option)
- [x] **Phase T4** — Reversed level start and end (the core collapse plays in reverse with initial atoms defined by first-contact time; the timer reaching zero goes to an `ENDING` state that plays the level start in reverse; the collapse frame is shared by both directions)
- [x] **Phase T5** — Audio (every effect plays its `_reversed` copy in this level, added by the engine; voice limits unchanged)
- [x] **Phase T6** — Safe initial atoms (an initial atom heading outward starts at most 75% of the way to the paddles, by raising the lower end of the first-contact range; `INITIAL_ATOM_MAX_OUTWARD_PROGRESS` setting)

## Desktop & Steam Cycle (parallel) — ⏳ Pending

Runs on its own, in parallel with the numbered cycles (see `docs/desktop-build.md`). Phases numbered D1, D2…; completed ones go to `docs/archive/desktop-steam.md`.

- [ ] **Phase D1** — Desktop test build for the Steam Deck (Electron 44 with electron-builder, Linux x64 `.tar.gz` built on the Mac, copied to the Deck by hand and run in Desktop Mode and as a non-Steam game in Game Mode; no Steamworks, no Proton; collects feedback on display, performance, audio, controller, touch and saved data) — *build done (`npm run desktop:build:linux`); waiting for the Steam Deck test, whose results go into `docs/desktop-build.md`*
- [x] **Phase D2** — EXIT GAME button on the desktop Main Menu (fourth button under HOW TO, desktop builds only, MAIN MENU - desktop mockup: gaps of a third of a button's height, the logo → PLAY gap shrunk to keep the group's height; detected through a new Electron preload bridge; quits through the main process after the screen-out) — *checked on the Mac; the Steam Deck check goes with the Phase D1 test*
- [x] **Phase D3** — Escape key on desktop (desktop builds only: menus → Main Menu, nothing on the Main Menu and the Intro, pauses in a level and resumes on the Pause Overlay, leaves the level from the Gameplay Tips; the web and mobile builds ignore it)
- [x] **Phase D4** — ENTER BOUNCERBACK with the controller on desktop (desktop builds only: the Intro button is selectable, and the press that connects the controller, bottom face button or RT, enters on its release; the autoplay policy is set explicitly in Electron; the web and mobile builds still ignore the controller on the Intro) — *checked on the Mac; the Steam Deck check goes with the Phase D1 test*
- [x] **Phase D5** — Windows test build (Windows x64 `.zip` of the unpacked app, `Bouncerback.exe` with icon and version information, built on the Mac with electron-builder, unsigned; no change in `src/`) — *checked under CrossOver on the Mac (bottle on DXVK, launched with `--in-process-gpu`); a real Windows PC test is still needed before release*
- [x] **Phase D7** — Desktop release hardening (DevTools only in unpackaged runs, one copy at a time, a crashed page quits and is logged in `problems.txt`; RT1-11 of `docs/red-team/report-1.md`) — *crash and second launch checked on the Mac with Electron unpackaged; the packaged builds still to check on the Deck and Windows*
