# Audio Map

This document maps every audio file to the game event or context that triggers it. The `soundManager.js` module must implement this mapping.

Music tracks are **not** listed here — they are mapped per-level inside each `src/levels/levelN.json` file via the `soundTrack` field.

---

## Sound Effects (`assets/audio/`)

| File | Event | Notes |
| :--- | :--- | :--- |
| `bounce.mp3` | An atom is deflected by a paddle | Plays every time a paddle successfully reverses an atom's direction. |
| `capture.mp3` | An atom is captured (tap released) and destroyed at the core | Plays when the player destroys a charged atom by tapping it while it crosses the core. Only in levels with the `atom capture` additional mechanic; elsewhere it never plays. With `charged atom hold` it plays when a held atom is released, not when it's held (the hold has its own looped sound). It is also the sound for capturing the supercharged atom. |
| `destroy.mp3` | An atom escapes the containment ring | Plays when an atom exits the ring and the player loses a life. |
| `launch.mp3` | An atom is emitted from the core | Plays each time the atom emitter spawns a new atom. The supercharged atom doesn't use it: it has its own launch sound (`launch_super`). |
| `launch_super.flac` | The supercharged atom is generated | Plays once, when the supercharged atom is generated halfway through the level (only in levels with the `supercharged atom` additional mechanic). It replaces `launch` for that atom: the two never play together. |
| `hold_trigger.flac` | An atom is held (the press holds it) | A one-shot, played once at the moment the atom is held. Same sound for standard and supercharged atoms. Played at the same moment as `hold_loop`. Only in levels with the `charged atom hold` additional mechanic. |
| `hold_loop.flac` | An atom is being held | A **loop**, started at the same moment as `hold_trigger` (the two sounds were made to fit together) and sustained for as long as the atom is held. It fades in over 15 ms when it starts and out over 15 ms when the hold ends (`STEAL_FADE_MS` in `soundManager.js`). Same sound for standard and supercharged atoms. Two files are needed because Howler can't read the loop regions of a WAV/FLAC file. |
| `vortex_creation.mp3` | Level end — core collapse takes all remaining atoms | Plays once when the timer runs out and the core begins attracting all atoms. |
| `ring_collapse.flac` | Level end, ring collapse (levels with `ringCollapse`, the last level) | Plays as each ring of the ring collapse starts to collapse: once for the containment ring, at normal speed, then once for each big ring but the last, faster each time (`OUTER_RING_FIRST_SPEED` plus `OUTER_RING_SOUND_SPEED_STEP` per ring, in `ringCollapseSettings.js`; a separate step from the rings', to stay within Howler's playback rate range of up to 4). The playback rate raises the pitch too (`playSfx(name, playbackRate)` in `soundManager.js`, for that voice only). The voices play to their end and can overlap. See "Level end, ring collapse" in `graphical-specs.md`. |
| `ring_collapse_final.flac` | Level end, ring collapse: the last big ring (levels with `ringCollapse`) | Plays once, in place of `ring_collapse`, as the last big ring starts to collapse, at normal speed (not sped up like the rings before it). It rings out over the empty-arena pause after the last ring (`END_DELAY_SECONDS` in `ringCollapseSettings.js`); the You Win! picture's cut silences whatever is still playing. |
| `silence.mp3` | Reserved / fallback | A near-silent stub used to unlock the audio context on first user interaction (mobile browsers). Must be played on the first tap/click before any other sound. |

**Formats.** Sound effects can be MP3, WAV or FLAC, found by file name without extension (hence names must be unique across formats). The hold sounds and `launch_super` are FLAC (the hold sounds because they are lossless, so the loop has no gap, which MP3's encoder padding can't guarantee). `hold_loop.flac` is trimmed so that the whole file loops from its first to its last sample; loop points or regions stored inside a file are ignored, which is why the hold is split into a trigger and a loop.

**What goes into the build.** A sound effect is bundled only if a level in the build can play it, so the web demo leaves out the ones of later levels. The rules are the `SOUND_RULES` table in `scripts/vite-game-content.js`: a new sound effect needs a rule there, or the build fails. A `_reversed` copy needs none of its own.

**Time runs backwards.** In levels with `timeGoesBackwards` every effect above plays its reversed copy, found by adding `_reversed` to the name: `bounce_reversed`, `capture_reversed`, `destroy_reversed`, `launch_reversed`, `hold_trigger_reversed`, `hold_loop_reversed` (FLAC, for the same gapless loop) and `vortex_creation_reversed`. The engine adds the suffix (`GameEngine.sfxName`), so `soundManager.js` has no mode. `launch_super` has no reversed copy (that mechanic isn't used there). The reversed names aren't voice-limited. The events change meaning there: `launch_reversed` plays when the core emits an atom and when an atom disappears at the core; `capture_reversed` and `hold_loop_reversed` start together on a press on the core, which creates an atom; `hold_trigger_reversed` plays when that atom is launched. `vortex_creation_reversed` plays only at the level start (the reversed core collapse). The level end is silent, and so is the level start in every other level.

**Hold loop.** Each hold ends in one of these ways, and each stops the loop with the 15 ms fadeout: release (followed by the capture sound), pause, core collapse, or the last life lost. Pausing the game pauses the loop like any other effect, until the hold is cancelled.

---

## Music Tracks (`assets/audio/tracks/`)

Tracks are assigned to screens or levels. Each level's track is declared in its level file (`soundTrack` field). The menu and interstitial tracks are hardcoded in `screenTracks.js` (`MENU_TRACK`, `GAME_OVER_TRACK`, `YOU_WIN_TRACK`).

No track loops: each plays once to its end, then leaves silence until the next screen change. Only the tracks named by a level in the build or by `screenTracks.js` are bundled; anything else kept in `assets/audio/tracks/` is not.

| File | Screen / Level |
| :--- | :--- |
| `main_title.mp3` | Main Menu, Settings, Level Selection (the Intro screen is silent) |
| `game_over_lose.mp3` | Game Over interstitial — an ambience, played once (no loop); when it ends, silence. Without an interstitial, nothing plays |
| `game_over_win.mp3` | You Win! interstitial — an ambience, played once (no loop); when it ends, silence. Without an interstitial, nothing plays |
| `learn.mp3` | Level 1 |
| `femtocosmos.mp3` | Level 2 |
| `chronosaedron.mp3` | Level 3 |
| `mekanomancer.mp3` | Level 4 |
| `protoglyph.mp3` | Level 5 |
| `anticoherence.mp3` | Level 6 |
| `quantamorphica.mp3` | Level 7 |
| `solitoniq.mp3` | Level 8 |
| `neutronika.mp3` | Level 9 |

> [!NOTE]
> The track assignment for levels 2–9 above is a suggested default. Adjust the `soundTrack` field in each level file to change the mapping without touching code.

---

## Audio Lifecycle Rules

1. **Unlock on first interaction** — Play `silence.mp3` immediately when the player presses ENTER BOUNCERBACK on the Intro screen. This satisfies the mobile browser audio policy and ensures all subsequent sounds play without delay.
2. **Music crossfade** — When transitioning between screens, fade out the current track before fading in the new one. When the destination screen has no track (the Game Screen, until its level track starts), just fade out. Exception: the menu track's first start, when ENTER BOUNCERBACK takes the player to the Main Menu, has no fade-in (it starts together with the menu background animation).
3. **Level start** — Entering the Game Screen fades the music out. The level's track starts when the level's 3-second start delay ends, at the same moment as the timer (see `game-rules.md`); it is preloaded during the delay so it starts on time.
4. **Result ambiences** — The Game Over and You Win! ambiences are preloaded as soon as the outcome is known (the last life lost, the core collapse starts), so they start without a loading delay when the interstitial appears. The Game Over and You Win! screens themselves have no track: the music fades out when they appear.
5. **End-of-level interstitials** — The level track and every sound effect still playing stop the moment the picture appears (a cut, with only the few milliseconds of fade that keep it from clicking), then the outcome's ambience (`game_over_win` or `game_over_lose`) plays once. Leaving the interstitial fades it out.
6. **Music continuity** — If the destination screen uses the same track as the origin (e.g., navigating Settings → Main Menu), do **not** restart or crossfade the track; let it continue playing seamlessly.
7. **SFX volume and music volume** — Controlled independently via the Settings screen buttons and persisted in `soundManager.js`. Both are capped at -6 dB (setting 9), so music and SFX at full volume sum to at most 0 dB instead of clipping.
