# Game Controller

Single source of truth for game controller (gamepad) support: the terms the docs use, the controls, and how the game reads controllers. Other docs use the terms below as they are and link here instead of repeating brand names or rules. The look of the menu selection is a visual spec, so it lives in `graphical-specs.md` ("Game controller selection").

Mouse, touch and keyboard keep working alongside the controller.

---

## Terminology

Buttons are named by **position**, not by the label printed on them, because that's how the browser reports them (the Gamepad API's `standard` mapping) and what the code reads. The docs always use the names in the first column.

| Term in the docs | Xbox | PlayStation | Standard index | Code (`BUTTONS.*`) |
| :--- | :--- | :--- | :--- | :--- |
| **bottom face button** | A | Cross | 0 | `A` |
| **right face button** | B | Circle | 1 | `B` |
| **LT / RT** (left / right trigger) | LT / RT | L2 / R2 | 6 / 7 | `LT` / `RT` |
| **L3 / R3** (pressing a stick down) | LS / RS | L3 / R3 | 10 / 11 | `L3` / `R3` |
| **menu button** | Menu (≡) | Options | 9 | `MENU` |
| **d-pad** up / down / left / right | d-pad | d-pad | 12 / 13 / 14 / 15 | `UP` / `DOWN` / `LEFT` / `RIGHT` |
| **left / right stick** | left / right stick | left / right stick | axes 0–1 / 2–3 | `stick('left' \| 'right')` |

Other terms:

* **Press:** a button going down. Actions fire once per press; holding does nothing more.
* **Pushed / released** (sticks): a stick is pushed from 75% deflection and released again below 35% (see "How controllers are read").
* **Controller mode** (menus): the state in which a menu item is shown as selected.

---

## Controls

### Menus

* **d-pad or left stick:** moves the selection to the nearest button in that direction. One step per push: holding doesn't repeat, and there's no wrap-around. Up and down only go to the nearest row, so on Level Select they never skip a tier (a row with every level locked is passed over). Only buttons can be selected (menu buttons and the Settings `-` / `+` steps).
* **bottom face button or RT:** activates the selected button, exactly like a click: the button shows pressed (inverted, as under a held mouse button) while the control is held, and it activates on release.
* **right face button:** goes back, by activating the screen's `<<< BACK` button (Level Select, Settings, How To Play and Credits) or the Pause overlay's `<<< RESUME` button, with the same press and release: the button shows pressed while it's held. It does nothing on the other screens.
* **FULLSCREEN on the web:** browsers don't count a controller press as a user gesture, so FULLSCREEN can't be turned on with the controller there: the request is refused and the button stays `FULLSCREEN OFF`. Mouse, touch and keyboard work, and leaving fullscreen always works. (Same reason as the Intro's audio unlock.)
* **Cancelling a press:** like dragging the mouse off a button before releasing it, a held press is cancelled without activating anything if the selection moves, a mouse click or touch happens, the button leaves the screen, or the controller is disconnected or another one takes over.
* **Selection:** nothing is selected until the controller is used. Connecting a controller counts as using it: browsers only expose a controller after one of its buttons has been pressed. The first push or press on a screen with nothing selected only selects its first button. In controller mode, every new screen arrives with its first button selected. A mouse click, a touch or disconnecting the last controller leaves controller mode and hides the selection.
* **Screen transitions:** controller input is ignored while a transition runs, like taps and clicks.
* **Konami Code (Level Select only):** up, up, down, down, left, right, left, right on the d-pad (the classic code without its final B A, since those buttons go back and activate in the menus). Entered with some levels locked, it unlocks every level; entered with every level unlocked, it locks them again as on a fresh install (see "Level unlocking" in `game-rules.md`). The level names show or turn to dashes at once. The d-pad still moves the selection while the code is entered; any other button or a stick push starts the code over, and so does leaving the screen. In every build: a player who knows the code deserves the levels.
* **Intro:** on the web and in the native apps the controller doesn't work there. Browsers don't count controller input as a user interaction for unlocking audio (only keyboard, mouse and touch count), so pressing `ENTER BOUNCERBACK` with the controller would leave the game silent. The Intro needs a click, tap or key press. In the desktop builds (Phase D4) Electron plays audio without a user interaction, so the button works with the controller, and the press that makes the controller visible to the game (browsers only expose a controller once one of its buttons is pressed) enters at once: if it's the bottom face button or RT, the button shows pressed and activates on release. Any other first press only shows the selection. A press during the Intro's screen-in is ignored, like any press during a transition.

### Gameplay

* **Left and right stick:** each stick places a paddle the same way the mouse does. Pushed → an inactive paddle appears on the ring at the angle the stick points to; moved → it follows; released → it's set and its lifetime starts. It's set at the angle where the stick was last fully pushed, not where it lands while springing back.
* **The sticks share the paddles:** either stick places the next paddle, like a finger on a touch screen. With the level's paddle count reached (`paddles.count`, two by default), setting one more removes the oldest (first in, first out), whichever stick, mouse or touch set it. Until then, the paddle that will be removed is shown in red (see "Paddles" in `game-rules.md`).
* **bottom face button, LT, RT, L3 or R3:** captures the charged atom crossing the core, like a tap at the core, when the button is released. One capture per press. Only in levels with the `atom capture` additional mechanic; in the others, these buttons do nothing during play. A press with nothing to capture does nothing (unlike a tap, it never places a paddle). In levels with the `charged atom hold` additional mechanic, the press holds the atom (it stops and shakes, and scores while the button stays pressed) and the release captures that same atom; a press that held nothing captures nothing on release, even if an atom is crossing the core by then. Only one atom can be held at a time: while one is held, pressing another button holds nothing (see "Charged atom hold" in `game-rules.md`). Pausing cancels the hold: the held atom is captured when the game resumes.
* **When it's ignored:** during the 3-second start delay, the core collapse and the Game Over delay. A stick held through the start delay places its paddle as soon as play starts.
* **End-of-level interstitial:** the bottom face button or RT continues, on release, once the picture's short input lock has passed; a button held from gameplay or pressed during the lock doesn't count. The other buttons and the sticks do nothing (see "End-of-level interstitial" in `navigation.md`).
* **menu button:** pauses the game and opens the Pause overlay; on the overlay, it resumes (like `<<< RESUME`). Same as `P` on the keyboard. Pausing also freezes gameplay controller input, and a button pressed during the pause doesn't fire on resume. On the overlay, the controller navigates the menu as on any other menu screen (see "Menus").
* **Controller lost during play:** when the controller in use disconnects (a wireless pad switched off, asleep or out of battery) or another controller takes over, what it held is released, as if the player had let go: a stick sets its paddle, a capture button captures (in levels with the `charged atom hold` mechanic, the held atom), so nothing stays held. A disconnect with no controller left also pauses the game and opens the Pause overlay, as losing focus does (only while playing). Another controller taking over doesn't pause: that's the player's choice.

---

## How controllers are read

* **Gamepad API, no library.** It has no input events: the state is read by polling `navigator.getGamepads()` once per frame. The `gamepadconnected` / `gamepaddisconnected` events are only used to start and stop polling in the menus, and to switch the Main Menu's gamepad indicator (see "Main Menu gamepad indicator" in `docs/graphical-specs.md`). Browsers only expose a controller once one of its buttons has been pressed on the page, so that first press is what connects it.
* **Only the `standard` mapping.** Controllers the browser doesn't report with the `standard` mapping are ignored.
* **Secure context only.** Browsers hide controllers outside `https://` and `localhost`.
* **One controller at a time.** With several connected, the one used last drives the game (the last one with a button pressed or a stick pushed).
* **Presses, not holds.** A button already held when reading starts never counts as a press: on the first read, after a pause, or when another controller takes over. For example, the bottom face button still held from the level's menu button doesn't capture when it's released after play starts. A button held into a pause doesn't capture when released either.
* **A controller that goes away.** Its sticks always count as released. During play its buttons that were down are reported as released too, so nothing stays held (see "Gameplay"). In the menus they just stop being down, so a held menu press is cancelled, never activated: a disconnect never clicks a menu button.
* **Triggers** are analog: they count as pressed from half travel (`TRIGGER_THRESHOLD = 0.5`).
* **Sticks and drift.** A stick counts as pushed from 75% deflection (`STICK_ENGAGE = 0.75`) and as released below 35% (`STICK_RELEASE = 0.35`). Worn sticks often rest at 10–30%: they never count as pushed, and a stick resting a bit off-center still counts as released. The gap between the two thresholds stops a stick near one of them from toggling. The angle only follows the stick while it's pushed past 75%, since the reading during the spring-back to the center is noise. Stick y points down, as on screen, so the stick's angle is the paddle's angle.
* **Each consumer reads on its own.** The menus and the game each own a `GamepadReader`, so their press detection never interferes. The menus poll in their own `requestAnimationFrame` loop (React domain, DOM only, no React state); the game polls in `app.ticker` (PixiJS domain).

### Code map

| File | Role |
| :--- | :--- |
| `src/input/gamepad.js` | `GamepadReader` (polling, presses, sticks), `BUTTONS`, thresholds, `watchGamepads` / `hasGamepad` |
| `src/input/menuNavigation.js` | Menu navigation: marks the selected button with the `gamepad-selected` class and activates it with `click()`; feeds the Konami Code on the screen marked `data-konami-code` |
| `src/input/konamiCode.js` | `KonamiCode`: detects the code in the d-pad presses |
| `src/App.jsx` | Starts the menu navigation on the screen-transition wrapper; the Konami Code calls `toggleAllLevelsUnlocked()` (`src/game/levelProgress.js`) |
| `src/components/GamepadIndicator.jsx` | The Main Menu's gamepad indicator: `hasGamepad` for its first state, `watchGamepads` to switch it; not rendered on phones and tablets |
| `src/game/GameEngine.js` | `handleGamepad()`: stick paddles and capture during play; `handleInterstitialGamepad()`: continue from an end-of-level interstitial |
| Screens | `data-gamepad="ignore"` (Intro button on the web and in the apps: never selected), `data-gamepad="connect-press"` (Intro button on desktop: the press that connects a controller activates it; on any other button that press only shows the selection), `data-gamepad="back"` (the `<<< BACK` buttons), `data-konami-code` (Level Select) |

---

## Supported controllers and known limitations

* **Supported:** controllers the browser reports with the `standard` mapping. That covers Xbox controllers and, in Chrome and Safari, PlayStation controllers (DualShock 4, DualSense); PlayStation controllers haven't been tested yet. Firefox recognizes fewer controllers, especially on macOS.
* **Test device:** a Trust GXT pad with an Xbox layout, which macOS sees as an *Xbox Wireless Controller* (Bluetooth, vendor `045E`, product `02E0`).
* **Not supported yet:**
    * Controllers without the `standard` mapping (generic or DirectInput pads, many cheap and retro pads, arcade sticks, wheels): ignored.
    * Controllers without two analog sticks (SNES-style pads, a single Joy-Con): they can use the menus and capture, but can't place paddles (a single stick gets one paddle).
    * **Nintendo layout:** Nintendo prints A on the right and B on the bottom, so on a Nintendo controller the bottom face button (labelled B) confirms and the right face button (labelled A) goes back: the opposite of what Nintendo players expect. Gameplay isn't affected. To be addressed later.
    * The native iOS / Android apps (Capacitor) haven't been tested with controllers (see Phase 10).
