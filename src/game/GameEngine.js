import { Application, Container, ImageSource, Sprite, Texture } from 'pixi.js'
import * as soundManager from '../audio/soundManager.js'
import { bouncePoints, capturePoints, containmentPoints, livesBonus, timeBonus } from './scoring.js'
import { lerpColor } from './color.js'
import { livesShown } from './levelLoader.js'
import { CHARGED_ATOM_HOLD_SETTINGS } from './chargedAtomHoldSettings.js'
import { INTERSTITIAL_SETTINGS, INTERSTITIAL_CRT_OVERRIDES } from './interstitialSettings.js'
import { TIME_BACKWARDS_SETTINGS } from './timeBackwardsSettings.js'
import { RING_COLLAPSE_SETTINGS } from './ringCollapseSettings.js'
import { CORE_PRESS_SETTINGS } from './corePressSettings.js'
import { cutoffSeconds, initialAtomPlan, maxChargeFor, randomCharge } from './timeBackwards.js'
import { easeInOutQuad, easeInQuad, easeOutQuad } from './easing.js'
import { clamp } from '../utils/math.js'
import ContainmentRing, { RING_RADIUS } from './entities/ContainmentRing.js'
import AtomEmitter, { CORE_RADIUS } from './entities/AtomEmitter.js'
import Atom, { ATOM_RADIUS, ATOM_STATE, CAPTURE_MIN_CHARGE, CORE_COLLAPSE_SETTLE_TIME, CREATE_TIME, SUPERCHARGED_SPAWN_POINT } from './entities/Atom.js'
import CaptureCircle from './entities/CaptureCircle.js'
import Paddle, { PADDLE_THICKNESS } from './entities/Paddle.js'
import { BUTTONS, GamepadReader } from '../input/gamepad.js'
import PostProcessing from '../effects/PostProcessing.js'
import { POST_PROCESSING_SETTINGS } from '../effects/postProcessingSettings.js'
import ZoomBlurEffect from '../effects/zoomBlur/ZoomBlurEffect.js'
import BloomEffect from '../effects/bloom/BloomEffect.js'
import PhosphorEffect from '../effects/phosphor/PhosphorEffect.js'
import CrtEffect from '../effects/crt/CrtEffect.js'

// The playfield is laid out in mockup pixels for a 1080px-tall screen, then scaled to fit
const REFERENCE_SIZE = 1080

// Distance from the core at which an atom touches a paddle. Atoms cover it in exactly
// `atoms.travelTime` beats.
const CONTACT_DISTANCE = RING_RADIUS - PADDLE_THICKNESS / 2 - ATOM_RADIUS
// An atom escapes once its center crosses the ring. Until then a late paddle still bounces it.
const ESCAPE_DISTANCE = RING_RADIUS
// Angular half-size of an atom at the paddles: a paddle blocks any atom it overlaps
const ATOM_ANGULAR_RADIUS = ATOM_RADIUS / (RING_RADIUS - PADDLE_THICKNESS / 2)
// An atom can be captured while it overlaps the core
const CORE_CROSSING_DISTANCE = CORE_RADIUS + ATOM_RADIUS
// Pulses per core crossing: later beats would come as the atom leaves the core, when most of
// the pulse plays after it can no longer be captured
const MAX_PULSES_PER_CROSSING = 3
// Taps this close to the core target the atom crossing it (generous for small touch screens)
const CAPTURE_TAP_RADIUS = 60
// Presses closer to the core than this place no paddle, so a missed tap on the core doesn't move one
const PADDLE_DEAD_ZONE_RADIUS = RING_RADIUS * 2 / 3

const START_DELAY = 3 // seconds before the timer, spawns and music start: the menu music fades out, the player gets ready
// Level start animation, inside the start delay: the ring grows in, then the core
const RING_GROW_TIME = 0.25
const CORE_GROW_TIME = 0.5
const START_ANIMATION_TIME = RING_GROW_TIME + CORE_GROW_TIME // must stay ≤ START_DELAY
// Controller: each stick drags and sets a paddle, like a finger; any of these buttons captures
const STICKS = ['left', 'right']
const CAPTURE_BUTTONS = [BUTTONS.A, BUTTONS.LT, BUTTONS.RT, BUTTONS.L3, BUTTONS.R3]
// Continue from an interstitial: the menus' activate buttons and keys
const CONTINUE_BUTTONS = [BUTTONS.A, BUTTONS.RT]
const CONTINUE_KEYS = ['Enter', 'NumpadEnter', 'Space']
// Core collapse: the core grows to the ring while the atoms settle (CORE_COLLAPSE_SETTLE_TIME, in
// Atom.js), then it collapses with them
const CORE_COLLAPSE_TIME = 2
// Last life zoom: the other atoms freeze at once; the last atom keeps escaping (without fading),
// then freezes too, and the view zooms on the point midway between it and where it crossed the ring
const LAST_ESCAPE_TIME = 0.5
const ZOOM_SCALE = 8
const ZOOM_TIME = 0.5
const ZOOM_HOLD = 1
const GAME_OVER_DELAY = LAST_ESCAPE_TIME + ZOOM_TIME + ZOOM_HOLD
const TEARDOWN_DELAY = 100 // ms: margin for the GPU to display the next screen before the WebGL context is lost
// The arena is shown through the post-processing of src/effects/: the zoom blur, then the CRT
// effect with the Settings "OLD TV" switch on. With it off (or no effect on), it's drawn straight
// to the canvas.
const POST_PROCESSING_ENABLED = true
const ZOOM_BLUR_ENABLED = true
// The phosphor persistence's trails, with OLD TV on (false: to compare, or to save its pass)
const PHOSPHOR_ENABLED = true

// The background turns dark red while the player has only one life left
const BACKGROUND_COLORS = Object.freeze({
  DEFAULT: 0x000000,
  ONE_LIFE_LEFT: 0x550000 // dark enough for the red paddle replacement warning to stand out
})
const BACKGROUND_TRANSITION_TIME = 0.5

// A ring collapsing to the center, `progress` (0 → 1) into its collapse: the level start's ring
// step in reverse. Shared by the level start, the time goes backwards ending and the ring collapse
function ringCollapseRadius (startRadius, progress) {
  return startRadius * easeOutQuad(clamp(1 - progress))
}

const STATE = Object.freeze({
  WAITING: 'waiting', // the gameplay tip is on screen: nothing is drawn until begin()
  STARTING: 'starting',
  PLAYING: 'playing',
  COLLAPSING: 'collapsing',
  ENDING: 'ending', // time goes backwards: the level start played in reverse
  RING_COLLAPSING: 'ringCollapsing', // levels with ringCollapse: the ring, then the big rings, collapse after the core
  LOST: 'lost',
  INTERSTITIAL: 'interstitial', // the level's end-of-level picture is shown until the player continues
  ENDED: 'ended'
})

/**
 * Owns the PixiJS application and the game loop. Only low-frequency events reach React,
 * through the callbacks: onScoreChange(score), onLivesChange(lives), onTimeChange(tenths),
 * onPauseChange({ paused, backgroundColor }), onGameOver({ score, interstitial }),
 * onLevelWin({ score, interstitial }) and onContinue(). With `interstitial` true, the level's picture
 * for that outcome is on screen, and onContinue() comes when the player leaves it.
 */
export default class GameEngine {
  // `oldTv`: the Settings "OLD TV" switch (the CRT layers); changed mid-level with setOldTv()
  constructor (level, callbacks, { oldTv = true, waitForBegin = false } = {}) {
    this.oldTv = oldTv
    this.level = level
    this.callbacks = callbacks
    this.app = new Application()
    this.mounted = false
    this.destroyed = false
    this.paused = false
    this.leaving = false // EXIT TO MENU pressed: stays paused until unmounted

    this.state = waitForBegin ? STATE.WAITING : STATE.STARTING
    this.time = 0
    this.stateTime = 0
    this.score = 0
    this.lives = level.lives
    this.timeTenths = level.timerTenths
    this.lastBeat = -1 // last beat of the music on which capturable atoms pulsed
    this.atomSpeed = CONTACT_DISTANCE * level.atomSpeed
    this.travelTime = 1 / level.atomSpeed // seconds from the core to the paddles
    this.superchargedSpawned = false // the supercharged atom is generated once
    this.initialCharges = [] // time goes backwards: the charges of the atoms the level starts with
    // Camera for the last life zoom. `offset` is the share of the focus point's normal offset from
    // the screen center still left (1: centered layout, 0: the focus is at the center)
    this.zoom = { scale: 1, focusX: 0, focusY: 0, offset: 1 }
    this.lastAtom = null // the atom that took the last life

    // Starts on its target color: no fade if the level begins with a single life
    this.backgroundColor = this.backgroundTarget()
    this.backgroundFrom = this.backgroundColor
    this.backgroundTo = this.backgroundColor
    this.backgroundTime = BACKGROUND_TRANSITION_TIME

    this.atoms = []
    this.atomPool = []
    this.activePaddles = []
    this.draggedPaddles = new Map() // input (pointerId, or a controller stick: 'left' / 'right') → inactive paddle
    this.paddlePool = []
    this.captureCircles = [] // capture bursts in progress
    this.corePresses = new Set() // pointers pressed on a capturable atom: they capture on release
    this.heldCaptureButtons = new Set() // controller capture buttons pressed during play: they capture on release
    // Inputs pressing the core ('pointer:<id>' or 'button:<button>'), whatever the press does:
    // the core shrinks while there is at least one. `corePressScale` is its current radius factor
    this.coreInputs = new Set()
    this.corePressScale = 1
    // Charged atom hold: only one atom can be held at a time. `input` ('pointer:<id>' or
    // 'button:<button>') is what holds it, `atomHoldScoringPerSecond` the points it earns per
    // second, `owed` the points earned and not paid yet
    // { input, atom, atomHoldScoringPerSecond, owed, loop, created } (loop: the hold loop's sound
    // voice; created: the atom was created by the press, time goes backwards)
    this.held = null
    this.pausedHeld = null // the hold cancelled by the pause: its atom is captured (or launched) on resume
    this.paddles = [] // every paddle instance, active or pooled, to update their flashes
    // A controller that goes away releases what was down, so nothing stays held
    this.gamepad = new GamepadReader({ releaseOnLoss: true })

    // End-of-level pictures: URL → promise of its texture (null if it failed to load). They are
    // this engine's own textures, outside PixiJS' Assets cache, so they're destroyed with it.
    this.interstitialTextures = new Map()
    this.interstitialScene = null // the picture shown, in place of the arena
    this.interstitialSprite = null
    this.continuePresses = new Set() // inputs pressed after the input lock: they continue on release
  }

  async mount (container) {
    // Ready to start the moment the start delay ends
    soundManager.preloadTrack(this.level.soundTrack)
    this.loadInterstitials()

    await this.app.init({
      resizeTo: container,
      // With post-processing, the canvas shows black only outside the CRT effect's glass; the
      // arena's own background goes to post.render()
      background: this.postProcessing ? 0x000000 : this.backgroundColor,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, POST_PROCESSING_SETTINGS.MAX_RESOLUTION),
      autoDensity: true,
      // The post-processing shaders are GLSL (WebGL only)
      preference: 'webgl'
    })

    // Unmounted while initializing (e.g. React StrictMode's double effect)
    if (this.destroyed) {
      this.app.destroy(true, { children: true, texture: true })
      this.destroyInterstitials()
      return
    }

    this.mounted = true
    container.appendChild(this.app.canvas)
    this.buildScene()
    this.bindInput()
    this.layout()
    this.app.renderer.on('resize', this.onResize)
    this.app.ticker.add(this.update)

    this.emit('onScoreChange', this.score)
    this.emit('onLivesChange', this.lives)
    this.emit('onTimeChange', this.timeTenths)
  }

  destroy () {
    this.destroyed = true
    if (!this.mounted) return
    this.mounted = false
    window.removeEventListener('pointercancel', this.onPointerCancel, true)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onAutoPause)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    if (this.paused) soundManager.stopPausedSfx()
    this.stopHoldLoop(this.held)
    this.app.ticker.stop()
    // Losing the WebGL context while the canvas is still on screen flashes it white: wait until
    // the next screen has been painted (two frames), then until the GPU has put it on screen
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => {
      // Off the stage with post-processing, so app.destroy() wouldn't reach them
      this.post?.destroy()
      this.arena.destroy({ children: true })
      this.interstitialScene?.destroy({ children: true })
      this.app.destroy(true, { children: true, texture: true })
      this.destroyInterstitials()
    }, TEARDOWN_DELAY)))
  }

  emit (name, ...args) {
    this.callbacks[name]?.(...args)
  }

  buildScene () {
    this.playfield = new Container()
    this.ring = new ContainmentRing()
    this.emitter = new AtomEmitter(this.level.spawnInterval)
    this.captureCircleLayer = new Container() // behind everything
    this.flashLayer = new Container()
    this.paddleLayer = new Container()
    this.pulseLayer = new Container() // over the core, behind every atom
    this.atomLayer = new Container()
    this.playfield.addChild(this.captureCircleLayer, this.ring.view, this.flashLayer, this.paddleLayer, this.emitter.view, this.pulseLayer, this.atomLayer)
    // Everything the post-processing processes. Its root is rendered as is, so the playfield's
    // layout (position, scale) goes on a child.
    this.arena = new Container()
    this.arena.addChild(this.playfield)
    this.buildPostProcessing()
  }

  // Whether the CRT layers are on: the OLD TV switch, but always on an interstitial. It's a still
  // picture, so their cost doesn't matter there
  get crtShown () {
    return this.oldTv || this.interstitialScene !== null
  }

  // Whether what's on screen goes through the post-processing
  get postProcessing () {
    return POST_PROCESSING_ENABLED && (ZOOM_BLUR_ENABLED || this.crtShown)
  }

  // Puts the arena (or the interstitial picture in its place) on the stage, through the
  // post-processing or straight. Called again when the OLD TV switch changes mid-level and when the
  // picture appears, so it first takes down the previous chain.
  buildPostProcessing () {
    const { renderer, stage } = this.app
    this.post?.destroy()
    this.post = null
    this.zoomBlur = null
    this.phosphor = null
    stage.removeChild(this.arena)
    if (this.interstitialScene) stage.removeChild(this.interstitialScene)

    if (this.postProcessing) {
      const effects = []
      // The picture gets the arena's effects but the zoom blur, which radiates from the core
      if (ZOOM_BLUR_ENABLED && !this.interstitialScene) {
        this.zoomBlur = new ZoomBlurEffect(renderer)
        effects.push(this.zoomBlur)
      }
      if (this.crtShown) {
        // The trails go before the bloom and the CRT, so they're fringed and curved like the rest.
        // The still picture has nothing to trail, and the arena's history would linger over it.
        if (PHOSPHOR_ENABLED && !this.interstitialScene) {
          this.phosphor = new PhosphorEffect(renderer)
          effects.push(this.phosphor)
        }
        // The bloom goes before the CRT, so the chromatic aberration fringes the glow too
        effects.push(new BloomEffect(renderer))
        effects.push(new CrtEffect(renderer, this.interstitialScene ? INTERSTITIAL_CRT_OVERRIDES : {}))
      }
      // Only the processed image goes on the stage; the arena is drawn into it by renderArena()
      if (effects.length > 0) {
        this.post = new PostProcessing(renderer, effects)
        stage.addChild(this.post.view)
      }
    }
    if (!this.post) stage.addChild(this.interstitialScene ?? this.arena)
    renderer.background.color = this.post ? 0x000000 : this.sceneBackground()
  }

  // The color behind the arena, or black behind the interstitial picture (its bars)
  sceneBackground () {
    return this.interstitialScene ? 0x000000 : this.backgroundColor
  }

  // The Settings "OLD TV" switch, from the Settings screen or the Pause overlay. The effects are
  // rebuilt in place, so the level goes on.
  setOldTv (on) {
    if (on === this.oldTv) return
    this.oldTv = on
    // Not mounted yet: buildScene() picks it up
    if (!this.mounted) return
    this.buildPostProcessing()
    // Paused, the ticker doesn't draw: the frozen frame behind the overlay shows the change now
    if (this.paused) {
      this.renderArena()
      this.app.render()
    }
  }

  // Draws the arena through the post-processing, which the stage then shows. The blur's streaks
  // come from the core: the playfield's position on screen, also during the last life zoom. `dt` is
  // the frame's time, for the phosphor trails to fade; redraws outside the game loop (paused,
  // resized) leave it at 0, so the trails don't fade.
  renderArena (dt = 0) {
    if (!this.post) return
    if (this.zoomBlur) this.zoomBlur.center = this.playfield.position
    if (this.phosphor) this.phosphor.dt = dt
    this.post.render(this.interstitialScene ?? this.arena, { background: this.sceneBackground() })
  }

  // Centres the playfield and scales it with the screen, applying the last life zoom; game state
  // is unaffected
  layout = () => {
    const { width, height } = this.app.screen
    const { scale, focusX, focusY, offset } = this.zoom
    const base = Math.min(width, height) / REFERENCE_SIZE
    const s = base * scale
    this.playfield.position.set(
      width / 2 + focusX * (base * offset - s),
      height / 2 + focusY * (base * offset - s)
    )
    this.playfield.scale.set(s)

    // The interstitial picture fits the screen whole, centered (black bars where the shapes differ)
    const sprite = this.interstitialSprite
    if (sprite) {
      sprite.scale.set(Math.min(width / sprite.texture.width, height / sprite.texture.height))
      sprite.position.set(width / 2, height / 2)
    }
  }

  // PixiJS draws the stage right after a resize, also while paused: the post-processing textures are
  // reallocated empty, so the arena is drawn into them again first
  onResize = (width, height) => {
    this.layout()
    if (!this.post) return
    this.post.resize(width, height)
    this.renderArena()
  }

  // Input

  bindInput () {
    const { stage } = this.app
    stage.eventMode = 'static'
    stage.hitArea = this.app.screen
    stage.on('pointerdown', this.onPointerDown)
    stage.on('globalpointermove', this.onPointerMove)
    stage.on('pointerup', this.onPointerUp)
    stage.on('pointerupoutside', this.onPointerUp)
    // PixiJS v8 doesn't forward pointercancel where the browser has pointer events. Native, on the
    // window and in the capture phase like PixiJS's own pointerup: the native pointerId is the one
    // its events carry
    window.addEventListener('pointercancel', this.onPointerCancel, true)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    // Auto-pause while the player is away (another tab, window or app)
    window.addEventListener('blur', this.onAutoPause)
    document.addEventListener('visibilitychange', this.onVisibilityChange)
  }

  onAutoPause = () => this.pause()

  onVisibilityChange = () => {
    if (document.hidden) this.pause()
  }

  onKeyDown = (event) => {
    if (event.repeat) return
    if (CONTINUE_KEYS.includes(event.code)) this.pressContinue(`key:${event.code}`)
    else if (event.code === 'KeyP') this.togglePause()
  }

  onKeyUp = (event) => {
    if (CONTINUE_KEYS.includes(event.code)) this.releaseContinue(`key:${event.code}`)
  }

  togglePause () {
    if (this.paused) this.resume()
    else this.pause()
  }

  // Pause freezes the game loop (and with it the clock and the rendering), the music and the SFX.
  // Only while playing: from the core collapse on, the level is over for the player.
  pause () {
    if (this.state !== STATE.PLAYING || this.paused || this.leaving) return

    this.paused = true
    // A press held into the pause doesn't capture when released
    this.corePresses.clear()
    this.heldCaptureButtons.clear()
    this.coreInputs.clear()
    this.stopHoldLoop(this.held)
    this.pausedHeld = this.held
    this.held = null
    this.app.ticker.stop()
    soundManager.pauseTrack()
    soundManager.pauseSfx()
    this.emit('onPauseChange', {
      paused: true,
      backgroundColor: `#${this.backgroundColor.toString(16).padStart(6, '0')}`
    })
  }

  resume () {
    if (!this.paused || this.leaving) return

    this.paused = false
    // A controller button pressed during the pause doesn't fire on resume
    this.gamepad.reset()
    this.app.ticker.start()
    soundManager.resumeTrack()
    soundManager.resumeSfx()
    this.emit('onPauseChange', { paused: false })
    // The hold was cancelled by the pause: the atom it held is captured now
    if (this.pausedHeld) this.finishHold(this.pausedHeld)
    this.pausedHeld = null
  }

  // READY on the gameplay tip: the start delay (and its ring and core animation) begins
  begin () {
    if (this.state === STATE.WAITING) this.state = STATE.STARTING
  }

  // EXIT TO MENU: the game stays paused until it's unmounted, so it can't resume during the screen-out
  leave () {
    this.leaving = true
  }

  onPointerDown = (event) => {
    if (this.state === STATE.INTERSTITIAL) this.pressContinue(`pointer:${event.pointerId}`)
    if (this.state !== STATE.PLAYING || this.paused) return

    const { x, y } = this.playfield.toLocal(this.scenePoint(event.global))
    // A press on a capturable atom places no paddle: with the hold mechanic it holds the atom,
    // otherwise it captures it on release
    const distance = Math.hypot(x, y)
    if (distance <= CAPTURE_TAP_RADIUS) {
      this.coreInputs.add(`pointer:${event.pointerId}`)
      if (this.level.timeGoesBackwards) {
        // Nothing is captured: a press on the core creates an atom (if it can't, it does nothing)
        if (this.createHeldAtom(`pointer:${event.pointerId}`)) return
      } else if (this.level.chargedAtomHold) {
        if (this.holdNearest(`pointer:${event.pointerId}`)) return
      } else if (this.atoms.some((atom) => this.isCapturable(atom))) {
        this.corePresses.add(event.pointerId)
        return
      }
    }
    if (distance < PADDLE_DEAD_ZONE_RADIUS) return

    this.startPaddleDrag(event.pointerId, Math.atan2(y, x))
  }

  onPointerMove = (event) => {
    if (!this.draggedPaddles.has(event.pointerId) || this.paused) return

    const { x, y } = this.playfield.toLocal(this.scenePoint(event.global))
    this.dragPaddle(event.pointerId, Math.atan2(y, x))
  }

  // Where the pointer is in the arena: the point shown under it, through the effects (the CRT
  // effect's curved glass)
  scenePoint (global) {
    return this.post?.toScene(global) ?? global
  }

  onPointerUp = (event) => {
    this.coreInputs.delete(`pointer:${event.pointerId}`)
    if (this.releaseContinue(`pointer:${event.pointerId}`)) return
    if (this.corePresses.delete(event.pointerId)) {
      if (!this.paused) this.captureAtCore()
      return
    }
    if (this.releaseHold(`pointer:${event.pointerId}`)) return
    this.setPaddle(event.pointerId)
  }

  // The system took the touch (an edge swipe, the notification shade, palm rejection…): it isn't a
  // release. Its paddle isn't set, a pending capture or continue doesn't fire, and a hold ends as
  // a pause ends it, with its capture
  onPointerCancel = (event) => {
    const input = `pointer:${event.pointerId}`
    this.continuePresses.delete(input)
    this.coreInputs.delete(input)
    this.corePresses.delete(event.pointerId)
    this.releaseHold(input)
    if (this.draggedPaddles.has(event.pointerId)) {
      this.releaseDraggedPaddle(event.pointerId)
      this.updatePaddleWarnings()
    }
  }

  // Controller: a stick pushed past its engage threshold drags a paddle, released it sets it
  // (the angle maps straight to the paddle: both have y pointing down). A capture button captures
  // when released, like a tap at the core, but a press with nothing to capture does nothing. With
  // the hold mechanic the press holds the atom and the release captures that same atom. The
  // menu button pauses, and so does a controller disconnecting, after what it held is released.
  handleGamepad () {
    // Resuming goes through the Pause overlay's RESUME button: the ticker (and this poll) is stopped
    if (this.gamepad.wasPressed(BUTTONS.MENU)) {
      this.pause()
      return
    }

    // A button already held when play starts never captures: only one pressed during play does
    let released = false
    const backwards = this.level.timeGoesBackwards
    for (const button of CAPTURE_BUTTONS) {
      if (this.gamepad.wasPressed(button)) {
        this.coreInputs.add(`button:${button}`)
        if (backwards) this.createHeldAtom(`button:${button}`)
        else if (this.level.chargedAtomHold) this.holdNearest(`button:${button}`)
        else this.heldCaptureButtons.add(button)
      } else if (this.gamepad.wasReleased(button)) {
        this.coreInputs.delete(`button:${button}`)
        if (backwards || this.level.chargedAtomHold) this.releaseHold(`button:${button}`)
        else if (this.heldCaptureButtons.delete(button)) released = true
      }
    }
    if (released) this.captureAtCore()

    for (const stick of STICKS) {
      const { engaged, angle } = this.gamepad.stick(stick)
      if (engaged) {
        if (this.draggedPaddles.has(stick)) this.dragPaddle(stick, angle)
        else this.startPaddleDrag(stick, angle)
      } else {
        this.setPaddle(stick)
      }
    }

    // A pad that dies mid-level would otherwise keep losing lives. Another controller taking over
    // doesn't pause: that's the player's choice
    if (this.gamepad.justDisconnected) this.pause()
  }

  // Paddle input, shared by the pointer and the controller's sticks. `input` is the pointerId or
  // the stick's name.

  // Press: an inactive paddle appears at `angle`
  startPaddleDrag (input, angle) {
    this.releaseDraggedPaddle(input)
    const paddle = this.paddlePool.pop() ?? this.createPaddle()
    paddle.start(angle)
    this.draggedPaddles.set(input, paddle)
    this.updatePaddleWarnings()
  }

  dragPaddle (input, angle) {
    this.draggedPaddles.get(input)?.setAngle(angle)
  }

  // Release: the paddle is set and its lifetime starts; one beyond the level's paddle count removes
  // the oldest, whatever input set it
  setPaddle (input) {
    const paddle = this.draggedPaddles.get(input)
    if (!paddle) return

    this.draggedPaddles.delete(input)
    paddle.activate()
    this.activePaddles.push(paddle)
    while (this.activePaddles.length > this.level.paddleCount) {
      this.releasePaddle(this.activePaddles.shift())
    }
    this.updatePaddleWarnings()
  }

  // Set paddles that the paddles being dragged will push out when released turn red: the oldest
  // ones beyond the level's paddle count (activePaddles is ordered oldest first). Called whenever
  // a paddle is dragged, set or expires: the only changes to the two lists during play
  updatePaddleWarnings () {
    const pushedOut = this.activePaddles.length + this.draggedPaddles.size - this.level.paddleCount
    this.activePaddles.forEach((paddle, i) => paddle.setWarning(i < pushedOut))
  }

  // Game loop

  update = (ticker) => {
    const dt = ticker.deltaMS / 1000
    // Polled every frame, so a button held through the start delay doesn't count as a press later
    this.gamepad.poll()
    if (this.state === STATE.PLAYING) this.handleGamepad()
    else if (this.state === STATE.INTERSTITIAL) this.handleInterstitialGamepad()
    this.updateBackground(dt)
    // Flashes outlive their paddles and finish during the core collapse
    for (const paddle of this.paddles) paddle.flash.update(dt)
    this.updateCaptureCircles(dt)

    switch (this.state) {
    case STATE.WAITING:
      break
    case STATE.STARTING:
      this.updateStarting(dt)
      break
    case STATE.PLAYING:
      this.updatePlaying(dt)
      break
    case STATE.COLLAPSING:
      this.updateCollapsing(dt)
      break
    case STATE.ENDING:
      this.updateEnding(dt)
      break
    case STATE.RING_COLLAPSING:
      this.updateRingCollapsing(dt)
      break
    case STATE.LOST:
      this.updateLost(dt)
      break
    case STATE.INTERSTITIAL:
      this.stateTime += dt
      break
    default:
      break
    }

    this.renderArena(dt)
  }

  // Start delay: the ring and core grow in, but the timer, spawns, music and input wait
  updateStarting (dt) {
    if (this.level.timeGoesBackwards) {
      this.updateStartingBackwards(dt)
      return
    }
    this.stateTime += dt
    // Progress is clamped, so the last call draws both at full size; no redraws after that
    if (this.stateTime - dt < START_ANIMATION_TIME) this.drawStartAnimation(this.stateTime)
    if (this.stateTime < START_DELAY) return

    this.state = STATE.PLAYING
    soundManager.playTrack(this.level.soundTrack)
    this.updatePlaying(this.stateTime - START_DELAY)
  }

  // Time goes backwards: the full ring waits empty, then the core collapse plays in reverse so it
  // ends exactly with the start delay. The atoms come out of the core and accelerate to full speed
  updateStartingBackwards (dt) {
    if (!this.reversedStartBuilt) {
      this.reversedStartBuilt = true
      this.startReversedCollapse()
    }
    this.stateTime += dt
    const animationStart = START_DELAY - CORE_COLLAPSE_TIME
    const t = clamp(this.stateTime - animationStart, 0, CORE_COLLAPSE_TIME)
    if (t > 0 && !this.vortexPlayed) {
      this.vortexPlayed = true
      this.playSfx('vortex_creation')
    }
    if (t > 0) this.drawCollapseFrame(CORE_COLLAPSE_TIME - t)
    if (this.stateTime < START_DELAY) return

    // Same frame as the first of the collapse: the atoms are where play starts
    for (const atom of this.atoms) {
      atom.state = ATOM_STATE.MOVING
      atom.direction = atom.playDirection
      atom.view.scale.set(1)
    }
    this.state = STATE.PLAYING
    soundManager.playTrack(this.level.soundTrack)
    this.updatePlaying(this.stateTime - START_DELAY)
  }

  // The ring at full size, no core, and the initial atoms in the core collapse's mirrored state
  startReversedCollapse () {
    this.ring.draw(RING_RADIUS)
    const timer = this.level.timerTenths / 10
    const plan = initialAtomPlan({
      count: TIME_BACKWARDS_SETTINGS.INITIAL_ATOM_COUNT,
      minContact: TIME_BACKWARDS_SETTINGS.INITIAL_FIRST_CONTACT_MIN_BEATS * this.level.secondsPerBeat,
      maxOutwardProgress: TIME_BACKWARDS_SETTINGS.INITIAL_ATOM_MAX_OUTWARD_PROGRESS,
      travel: this.travelTime,
      settle: CORE_COLLAPSE_SETTLE_TIME,
      speed: this.atomSpeed,
      contactDistance: CONTACT_DISTANCE,
      timer
    })
    // Reversed, these are the atoms the player contained: the win pays their containment points
    this.initialCharges = plan.map(({ charge }) => charge)
    for (const { distance, direction, charge } of plan) {
      const atom = this.addAtom(false, charge)
      atom.distance = distance
      atom.playDirection = direction
      // The drift of the forward collapse runs against the direction of play
      atom.direction = -direction
      atom.startCollapse(this.atomSpeed, CORE_COLLAPSE_SETTLE_TIME)
    }
  }

  // One frame of the core collapse, `t` seconds into it. Played forward at the end of a level, and
  // with reversed time at the start of the levels where time goes backwards
  drawCollapseFrame (t) {
    const settleProgress = Math.min(1, t / CORE_COLLAPSE_SETTLE_TIME)
    const grow = easeInOutQuad(settleProgress)
    const settle = easeOutQuad(settleProgress)
    const collapse = easeInQuad(clamp((t - CORE_COLLAPSE_SETTLE_TIME) / (CORE_COLLAPSE_TIME - CORE_COLLAPSE_SETTLE_TIME)))

    const radius = t < CORE_COLLAPSE_SETTLE_TIME
      ? CORE_RADIUS + (RING_RADIUS - CORE_RADIUS) * grow
      : RING_RADIUS * (1 - collapse)
    this.emitter.draw(radius, grow)

    for (const atom of this.atoms) {
      if (atom.state !== ATOM_STATE.COLLAPSING) continue
      atom.updateCollapse(settle, collapse)
      atom.render(0)
    }
  }

  drawStartAnimation (t) {
    const core = easeOutQuad(clamp((t - RING_GROW_TIME) / CORE_GROW_TIME))
    this.ring.draw(ringCollapseRadius(RING_RADIUS, 1 - t / RING_GROW_TIME))
    this.emitter.draw(CORE_RADIUS * core)
  }

  // The core shrinks linearly while pressed and grows back linearly when released, from whatever
  // size it has. Redrawn (not scaled) like every core size change, only while the size changes
  updateCorePress (dt) {
    const { PRESSED_SCALE, PRESS_SECONDS, RELEASE_SECONDS } = CORE_PRESS_SETTINGS
    const travel = 1 - PRESSED_SCALE
    const scale = this.coreInputs.size > 0
      ? Math.max(PRESSED_SCALE, this.corePressScale - travel * dt / PRESS_SECONDS)
      : Math.min(1, this.corePressScale + travel * dt / RELEASE_SECONDS)
    if (scale === this.corePressScale) return
    this.corePressScale = scale
    this.emitter.draw(CORE_RADIUS * scale)
  }

  updatePlaying (dt) {
    this.time += dt
    const timeLeft = this.level.timerTenths / 10 - this.time

    const emitted = this.emitter.update(this.time)
    if (this.coreEmits(timeLeft)) {
      for (let due = emitted; due > 0; due--) this.spawnAtom(false, timeLeft)
    }
    // Past the cutoff the player can't create atoms: a held one is launched
    if (this.held?.created && this.pastCutoff(timeLeft)) this.releaseHold(this.held.input)
    if (this.level.superchargedAtom && !this.superchargedSpawned && this.time >= this.level.timerTenths / 10 * SUPERCHARGED_SPAWN_POINT) {
      this.superchargedSpawned = true
      this.spawnAtom(true)
    }

    let expired = false
    for (let i = this.activePaddles.length - 1; i >= 0; i--) {
      const paddle = this.activePaddles[i]
      if (!paddle.update(dt)) {
        this.activePaddles.splice(i, 1)
        this.releasePaddle(paddle)
        expired = true
      }
    }
    if (expired) this.updatePaddleWarnings()

    this.payHeld(dt)
    this.updateCorePress(dt)

    const step = this.atomSpeed * dt
    for (let i = this.atoms.length - 1; i >= 0; i--) {
      const atom = this.atoms[i]
      if (atom.state === ATOM_STATE.ESCAPING) {
        this.updateEscapingAtom(atom, dt, step)
        continue
      }
      if (atom.state === ATOM_STATE.HELD) {
        atom.render(dt)
        continue
      }
      if (atom.state === ATOM_STATE.CAPTURING) {
        this.updateCapturingAtom(atom, dt)
        continue
      }
      if (atom.state === ATOM_STATE.CREATING) {
        this.updateCreatingAtom(atom, dt)
        continue
      }
      const previous = atom.distance
      atom.move(step * atom.speedFactor)
      // Time goes backwards: an atom with no charge left disappears at the center of the core
      if (this.level.timeGoesBackwards && atom.charge === 1 && previous * atom.distance < 0) {
        this.releaseAtom(atom)
        this.playSfx('launch')
        continue
      }
      if (atom.movingOutward && Math.abs(atom.distance) >= CONTACT_DISTANCE) this.checkContact(atom)
      atom.render(dt)
    }

    this.pulseCapturableAtoms()

    if (this.lives === 0) {
      this.lose()
      return
    }

    const timeTenths = Math.max(0, this.level.timerTenths - Math.floor(this.time * 10))
    if (timeTenths !== this.timeTenths) {
      this.timeTenths = timeTenths
      this.emit('onTimeChange', timeTenths)
    }
    if (timeTenths === 0) {
      if (this.level.timeGoesBackwards) this.startEnding()
      else this.startCoreCollapse()
    }
  }

  // An atom between the paddles and the ring: bounced if a paddle covers it (mirrored around the
  // contact distance, so it stays on the beat even when the paddle is set late), escapes once its
  // center crosses the ring, otherwise keeps moving
  checkContact (atom) {
    // The atom's direction from the core: along its axis, or the opposite way past the core
    const side = atom.distance >= 0 ? 1 : -1
    const x = atom.axisX * side
    const y = atom.axisY * side
    const paddle = this.activePaddles.find((p) => p.covers(x, y, ATOM_ANGULAR_RADIUS))
    if (paddle) {
      paddle.bounce()
      this.addScore(bouncePoints(this.level.number, atom.charge))
      atom.bounce(CONTACT_DISTANCE, this.level.timeGoesBackwards ? -1 : this.level.atomCapture ? 1 : 0)
      this.playSfx('bounce')
    } else if (Math.abs(atom.distance) >= ESCAPE_DISTANCE) {
      atom.escape()
      this.lives = Math.max(0, this.lives - 1)
      this.emit('onLivesChange', this.lives)
      if (this.lives === 0 && !this.lastAtom) this.lastAtom = atom
      this.fadeBackgroundTo(this.backgroundTarget())
      this.playSfx('destroy')
    }
  }

  updateEscapingAtom (atom, dt, step) {
    if (atom.updateEscape(dt, step * atom.speedFactor)) {
      atom.render(dt)
    } else {
      this.releaseAtom(atom)
    }
  }

  updateCapturingAtom (atom, dt) {
    if (!atom.updateCapture(dt)) this.releaseAtom(atom)
  }

  // Sound effects: where time goes backwards each one plays its `_reversed` copy (the supercharged
  // launch has none: that mechanic isn't used there)
  sfxName (name) {
    return this.level.timeGoesBackwards && name !== 'launch_super' ? `${name}_reversed` : name
  }

  playSfx (name, playbackRate) {
    soundManager.playSfx(this.sfxName(name), playbackRate)
  }

  startLoopSfx (name) {
    return soundManager.startLoopSfx(this.sfxName(name))
  }

  // Time goes backwards

  // Whether the core emits atoms now: not past the cutoff, and only if the settings allow it
  coreEmits (timeLeft) {
    if (!this.level.timeGoesBackwards) return true
    return TIME_BACKWARDS_SETTINGS.CORE_EMITS_ATOMS && !this.pastCutoff(timeLeft)
  }

  pastCutoff (timeLeft) {
    return timeLeft < cutoffSeconds(this.travelTime)
  }

  timeLeft () {
    return this.level.timerTenths / 10 - this.time
  }

  // A press on the core creates an atom that grows at the center and is held until the input is
  // released. Returns false if it can't: one is already held, or too little time is left for the
  // atom to grow before the cutoff
  createHeldAtom (input) {
    if (this.held || this.timeLeft() < cutoffSeconds(this.travelTime) + CREATE_TIME) return false

    const charge = randomCharge(this.timeLeft(), this.travelTime)
    const atom = this.addAtom(false, charge)
    atom.startCreate()
    this.playSfx('capture')
    this.held = {
      input,
      atom,
      created: true,
      atomHoldScoringPerSecond: CHARGED_ATOM_HOLD_SETTINGS.POINTS_PER_SECOND * this.level.number * charge,
      owed: 0,
      loop: this.startLoopSfx('hold_loop')
    }
    return true
  }

  // The hold of a created atom ends: it launches now, or as soon as it has grown
  launchCreated (held) {
    this.stopHoldLoop(held)
    this.payRemainder(held)
    if (held.atom.state === ATOM_STATE.CREATING) held.atom.launchPending = true
    else this.launchAtom(held.atom)
  }

  // Leaves the core outward. Time has passed since the charge was drawn, so it is limited again
  launchAtom (atom) {
    atom.setCharge(Math.min(atom.charge, maxChargeFor(this.timeLeft(), this.travelTime)))
    atom.launch()
    this.addScore(capturePoints(this.level.number, atom.charge))
    this.playSfx('hold_trigger')
  }

  updateCreatingAtom (atom, dt) {
    if (!atom.updateCreate(dt)) {
      if (atom.launchPending) this.launchAtom(atom)
      else atom.startHold()
    }
    atom.render(dt)
  }

  // A charged atom overlapping the core. Shared by the capture and its pulse, so the cue always
  // matches what a tap does
  isCapturable (atom) {
    return this.level.atomCapture &&
      atom.state === ATOM_STATE.MOVING &&
      atom.charge >= CAPTURE_MIN_CHARGE &&
      Math.abs(atom.distance) <= CORE_CROSSING_DISTANCE
  }

  // On each beat of the music, every capturable atom emits one pulse lasting a beat, up to
  // MAX_PULSES_PER_CROSSING per crossing. An atom takes several beats to come back to the core,
  // so checking the count on the beat is enough to reset it between crossings
  pulseCapturableAtoms () {
    const beat = Math.floor(this.time / this.level.secondsPerBeat)
    if (beat === this.lastBeat) return
    this.lastBeat = beat
    for (const atom of this.atoms) {
      if (!this.isCapturable(atom)) {
        atom.pulseCount = 0
      } else if (atom.pulseCount < MAX_PULSES_PER_CROSSING) {
        atom.startPulse(this.level.secondsPerBeat)
        atom.pulseCount++
      }
    }
  }

  startCaptureCircle (color) {
    const circle = new CaptureCircle(color, this.level.timeGoesBackwards)
    this.captureCircleLayer.addChild(circle.view)
    this.captureCircles.push(circle)
  }

  // Bursts outlive the capture and finish in any state; finished ones are destroyed
  updateCaptureCircles (dt) {
    for (let i = this.captureCircles.length - 1; i >= 0; i--) {
      const circle = this.captureCircles[i]
      if (circle.update(dt)) continue
      this.captureCircles.splice(i, 1)
      circle.view.destroy()
    }
  }

  // The capturable atom nearest to the center of the core, if any
  nearestCapturable () {
    let target = null
    for (const atom of this.atoms) {
      if (this.isCapturable(atom) && (!target || Math.abs(atom.distance) < Math.abs(target.distance))) target = atom
    }
    return target
  }

  // Destroys the charged atom crossing the core, if any; returns whether one was captured
  captureAtCore () {
    const target = this.nearestCapturable()
    if (!target) return false

    this.captureAtom(target)
    return true
  }

  captureAtom (atom) {
    this.addScore(capturePoints(this.level.number, atom.charge))
    atom.startCapture()
    this.startCaptureCircle(atom.color)
    this.playSfx('capture')
    if (atom.supercharged) this.gainLife()
  }

  // Capturing the supercharged atom gives a life, with no maximum
  gainLife () {
    this.lives++
    this.emit('onLivesChange', this.lives)
    this.fadeBackgroundTo(this.backgroundTarget())
  }

  // Charged atom hold

  // `input` presses on the core: holds the capturable atom nearest to its center, if any. Only
  // one atom can be held at a time, so while one is held other presses hold nothing
  holdNearest (input) {
    if (this.held) return false
    const atom = this.nearestCapturable()
    if (!atom) return false

    atom.startHold()
    // The trigger and the loop are made to fit together and start at the same moment
    this.playSfx('hold_trigger')
    this.held = {
      input,
      atom,
      // A held atom can't bounce, so its charge, and with it the rate, is fixed for the whole hold
      atomHoldScoringPerSecond: CHARGED_ATOM_HOLD_SETTINGS.POINTS_PER_SECOND * this.level.number * atom.charge,
      owed: 0,
      loop: this.startLoopSfx('hold_loop')
    }
    return true
  }

  // `input` is released: if it is the one holding the atom, the atom is captured
  releaseHold (input) {
    if (this.held?.input !== input) return false

    const held = this.held
    this.held = null
    this.finishHold(held)
    return true
  }

  // Ends a hold with a capture: pays what is left, then the capture
  finishHold (held) {
    if (held.created) {
      this.launchCreated(held)
      return
    }
    this.stopHoldLoop(held)
    this.payRemainder(held)
    this.captureAtom(held.atom)
  }

  // The held atom earns points at its rate (set when the hold starts), paid in whole steps (see
  // chargedAtomHoldSettings.js); the part of a step not reached yet is carried to the next frame
  payHeld (dt) {
    if (!this.held) return

    const { SCORE_STEP } = CHARGED_ATOM_HOLD_SETTINGS
    this.held.owed += this.held.atomHoldScoringPerSecond * dt
    const steps = Math.floor(this.held.owed / SCORE_STEP)
    if (steps === 0) return

    this.held.owed -= steps * SCORE_STEP
    this.addScore(steps * SCORE_STEP)
  }

  // A hold ends: what it earned since its last step is paid, so the total is the rate times the
  // time held, whatever the step
  payRemainder (held) {
    const points = Math.round(held.owed)
    held.owed = 0
    if (points > 0) this.addScore(points)
  }

  // The level is over for the player (core collapse, last life lost): the hold ends without a capture
  endHold () {
    if (this.held) this.payRemainder(this.held)
    this.stopHoldLoop(this.held)
    this.held = null
  }

  // The hold loop fades out; safe to call again once it has stopped
  stopHoldLoop (held) {
    if (!held?.loop) return

    soundManager.stopLoopSfx(held.loop)
    held.loop = null
  }

  // The zoom frames both the frozen atom and the exact point where its center crossed the ring
  focusLastAtom () {
    const atom = this.lastAtom
    const distance = (RING_RADIUS + Math.abs(atom.distance)) / 2
    this.zoom.focusX = Math.cos(atom.positionAngle) * distance
    this.zoom.focusY = Math.sin(atom.positionAngle) * distance
  }

  // Lives reached 0: every other atom freezes, the last one keeps escaping for a moment, then it
  // freezes too and the view zooms on it; then Game Over
  lose () {
    this.state = STATE.LOST
    this.stateTime = 0
    this.clearPaddles()
    this.endHold()
    // Ready to start when the Game Over screen appears
    soundManager.preloadTrack(soundManager.GAME_OVER_TRACK)
  }

  updateLost (dt) {
    const escapeLeft = Math.max(0, LAST_ESCAPE_TIME - this.stateTime)
    this.stateTime += dt
    if (escapeLeft > 0) {
      // Full speed and opacity, cut at exactly LAST_ESCAPE_TIME
      const escapeDt = Math.min(dt, escapeLeft)
      this.lastAtom.move(this.atomSpeed * this.lastAtom.speedFactor * escapeDt)
      this.lastAtom.render(escapeDt)
      if (this.stateTime >= LAST_ESCAPE_TIME) this.focusLastAtom()
      return
    }
    const e = easeOutQuad(Math.min(1, (this.stateTime - LAST_ESCAPE_TIME) / ZOOM_TIME))
    this.zoom.scale = ZOOM_SCALE ** e
    this.zoom.offset = 1 - e
    this.layout()
    if (this.stateTime >= GAME_OVER_DELAY) this.end('onGameOver', this.level.gameOverInterstitial, soundManager.GAME_OVER_TRACK)
  }

  // Timer reached 0: no spawns, paddles or input; the core takes every atom inside the ring
  startCoreCollapse () {
    this.state = STATE.COLLAPSING
    this.stateTime = 0
    this.clearPaddles()
    this.endHold()
    for (const atom of this.atoms) {
      atom.pulse.hide()
      if (atom.state === ATOM_STATE.MOVING || atom.state === ATOM_STATE.HELD) atom.startCollapse(this.atomSpeed * atom.speedFactor, CORE_COLLAPSE_SETTLE_TIME)
    }
    this.playSfx('vortex_creation')
    // Ready to start when the You Win! screen appears
    soundManager.preloadTrack(soundManager.YOU_WIN_TRACK)
  }

  // Settle: the core grows to the ring and turns grey while the atoms slow to a stop (no
  // collisions, nothing escapes). Collapse: the core shrinks to 0, taking the atoms with it.
  updateCollapsing (dt) {
    this.stateTime += dt
    this.updateVanishingAtoms(dt)
    this.drawCollapseFrame(this.stateTime)
    if (this.stateTime < CORE_COLLAPSE_TIME) return

    if (this.level.ringCollapse && !this.level.timeGoesBackwards) this.startRingCollapse()
    else this.win()
  }

  // Levels with ringCollapse, after the core collapse: the empty ring holds, then collapses, then
  // the big rings collapse one after another, back to back, each one faster than the one before
  startRingCollapse () {
    this.state = STATE.RING_COLLAPSING
    const {
      DELAY_SECONDS, OUTER_RING_COUNT, OUTER_RING_FIRST_SPEED, OUTER_RING_SPEED_STEP, OUTER_RING_SOUND_SPEED_STEP
    } = RING_COLLAPSE_SETTINGS
    // Time into the current ring's collapse: negative during the hold
    this.stateTime = -DELAY_SECONDS
    // The sound speeds up with its own step, so it can stay within Howler's playback rate range
    // while the rings keep accelerating. The last big ring has its own sound, at normal speed: it
    // rings out over the pause before the win
    this.ringCollapses = [{ radius: RING_RADIUS, speed: 1, sound: 'ring_collapse', playbackRate: 1 }]
    for (let i = 0; i < OUTER_RING_COUNT; i++) {
      const last = i === OUTER_RING_COUNT - 1
      this.ringCollapses.push({
        radius: null,
        speed: OUTER_RING_FIRST_SPEED + i * OUTER_RING_SPEED_STEP,
        sound: last ? 'ring_collapse_final' : 'ring_collapse',
        playbackRate: last ? 1 : OUTER_RING_FIRST_SPEED + i * OUTER_RING_SOUND_SPEED_STEP
      })
    }
    this.ringCollapseStarted = false
  }

  updateRingCollapsing (dt) {
    this.updateVanishingAtoms(dt)
    this.stateTime += dt
    if (this.stateTime < 0) return

    // Time left over at the end of one ring goes into the next, so the timing doesn't depend on
    // the frame rate
    let ring = this.ringCollapses[0]
    while (ring) {
      if (!this.ringCollapseStarted) {
        this.ringCollapseStarted = true
        // A big ring starts at half the canvas diagonal, fully outside the screen
        ring.radius ??= this.outerRingRadius()
        this.playSfx(ring.sound, ring.playbackRate)
      }
      const duration = RING_GROW_TIME / ring.speed
      if (this.stateTime < duration) {
        this.ring.draw(ringCollapseRadius(ring.radius, this.stateTime / duration))
        return
      }
      this.stateTime -= duration
      this.ringCollapses.shift()
      this.ringCollapseStarted = false
      ring = this.ringCollapses[0]
    }
    // All the rings are gone: the empty arena holds, then the win. stateTime is now the time since
    // the last ring reached the center
    this.ring.draw(0)
    if (this.stateTime >= RING_COLLAPSE_SETTINGS.END_DELAY_SECONDS) this.win()
  }

  // Half the canvas diagonal, in arena units (the zoom is at rest at the end of a level)
  outerRingRadius () {
    const { width, height } = this.app.screen
    return Math.hypot(width, height) / 2 / (Math.min(width, height) / REFERENCE_SIZE)
  }

  // Time goes backwards, timer reached 0: no atoms are left apart from those finishing an escape.
  // After a pause the level start plays in reverse: the core shrinks away, then the ring
  startEnding () {
    this.state = STATE.ENDING
    this.stateTime = 0
    this.clearPaddles()
    this.endHold()
    // Frame timing can leave an atom a fraction of a second from the core: it goes now
    for (const atom of [...this.atoms]) {
      if (atom.state === ATOM_STATE.MOVING || atom.state === ATOM_STATE.HELD || atom.state === ATOM_STATE.CREATING) this.releaseAtom(atom)
    }
    soundManager.preloadTrack(soundManager.YOU_WIN_TRACK)
  }

  updateEnding (dt) {
    this.stateTime += dt
    this.updateVanishingAtoms(dt)
    const t = this.stateTime - TIME_BACKWARDS_SETTINGS.END_DELAY_SECONDS
    if (t <= 0) return

    this.drawStartAnimation(Math.max(0, START_ANIMATION_TIME - t))
    if (t >= START_ANIMATION_TIME) {
      this.win()
    }
  }

  win () {
    const { number, timerTenths, lives } = this.level
    let bonus = timeBonus(number, timerTenths) + livesBonus(number, this.lives, lives)
    // Time goes backwards: the atoms the level started with, at the charge each started with
    for (const charge of this.initialCharges) bonus += containmentPoints(number, charge)
    for (const atom of this.atoms.filter((a) => a.state === ATOM_STATE.COLLAPSING)) {
      bonus += containmentPoints(number, atom.charge)
      this.releaseAtom(atom)
    }
    this.addScore(bonus)
    this.end('onLevelWin', this.level.youWinInterstitial, soundManager.YOU_WIN_TRACK)
  }

  // End-of-level interstitials

  // Loading starts with the level, so the pictures are ready when it ends
  loadInterstitials () {
    for (const url of [this.level.youWinInterstitial?.screen, this.level.gameOverInterstitial?.screen]) {
      if (!url || this.interstitialTextures.has(url)) continue
      const image = new Image()
      image.src = url
      this.interstitialTextures.set(url, image.decode().then(
        () => new Texture({ source: new ImageSource({ resource: image }) }),
        () => {
          console.warn(`GameEngine: interstitial ${url} couldn't be loaded`)
          return null
        }
      ))
    }
  }

  // Textures not on the stage (never shown, or shown through the post-processing) aren't reached
  // by app.destroy()
  destroyInterstitials () {
    for (const texture of this.interstitialTextures.values()) texture.then((t) => t?.destroy(true))
  }

  // The end animation is over: the outcome's picture, if it has one, else straight to the result.
  // The result is emitted at once either way, so React saves it now. If the picture isn't loaded
  // yet, the last frame stays until it is; if it failed, there's no picture.
  end (event, interstitial, track) {
    this.state = STATE.ENDED
    const texture = interstitial && this.interstitialTextures.get(interstitial.screen)
    if (!texture) {
      this.emit(event, { score: this.score, interstitial: false })
      return
    }
    texture.then((loaded) => {
      if (this.destroyed) return
      if (loaded) this.showInterstitial(loaded, track)
      // The text is HTML, drawn by React over the canvas
      this.emit(event, { score: this.score, interstitial: Boolean(loaded), interstitialText: loaded ? interstitial.text : null })
    })
  }

  // Cut in: the picture replaces the arena at once; the level's sounds are cut and the outcome's
  // ambience (played once, no loop) starts
  showInterstitial (texture, track) {
    this.state = STATE.INTERSTITIAL
    this.stateTime = 0
    soundManager.stopTrack({ cut: true })
    soundManager.stopAllSfx()
    soundManager.playTrack(track)
    // A controller button held from gameplay never continues
    this.gamepad.reset()
    this.interstitialSprite = new Sprite({ texture, anchor: 0.5 })
    this.interstitialScene = new Container()
    this.interstitialScene.addChild(this.interstitialSprite)
    this.buildPostProcessing()
    this.layout()
  }

  // Presses during the input lock are ignored, and so are their releases
  pressContinue (input) {
    if (this.state !== STATE.INTERSTITIAL || this.stateTime < INTERSTITIAL_SETTINGS.INPUT_LOCK_TIME) return
    this.continuePresses.add(input)
  }

  // Continues on the release, like the menus, so it doesn't reach the result screen
  releaseContinue (input) {
    if (!this.continuePresses.delete(input)) return false
    if (this.state === STATE.INTERSTITIAL) {
      this.state = STATE.ENDED
      this.emit('onContinue')
    }
    return true
  }

  handleInterstitialGamepad () {
    for (const button of CONTINUE_BUTTONS) {
      if (this.gamepad.wasPressed(button)) this.pressContinue(`button:${button}`)
      else if (this.gamepad.wasReleased(button)) this.releaseContinue(`button:${button}`)
    }
  }

  // Escaping and captured atoms finish their animations after play has stopped
  updateVanishingAtoms (dt) {
    const step = this.atomSpeed * dt
    for (let i = this.atoms.length - 1; i >= 0; i--) {
      const atom = this.atoms[i]
      if (atom.state === ATOM_STATE.ESCAPING) this.updateEscapingAtom(atom, dt, step)
      else if (atom.state === ATOM_STATE.CAPTURING) this.updateCapturingAtom(atom, dt)
    }
  }

  // Background

  // Follows the lives the HUD shows. Stays dark red at 0 lives, through the Game Over delay
  backgroundTarget () {
    return livesShown(this.level, this.lives) <= 1 ? BACKGROUND_COLORS.ONE_LIFE_LEFT : BACKGROUND_COLORS.DEFAULT
  }

  fadeBackgroundTo (color) {
    if (color === this.backgroundTo) return
    this.backgroundFrom = this.backgroundColor
    this.backgroundTo = color
    this.backgroundTime = 0
  }

  updateBackground (dt) {
    if (this.backgroundTime >= BACKGROUND_TRANSITION_TIME) return
    this.backgroundTime = Math.min(BACKGROUND_TRANSITION_TIME, this.backgroundTime + dt)
    this.backgroundColor = lerpColor(this.backgroundFrom, this.backgroundTo, this.backgroundTime / BACKGROUND_TRANSITION_TIME)
    if (!this.post) this.app.renderer.background.color = this.sceneBackground()
  }

  addScore (points) {
    this.score += points
    this.emit('onScoreChange', this.score)
  }

  // Entity pools

  // `timeLeft` (seconds) sets the random starting charge where time goes backwards
  spawnAtom (supercharged = false, timeLeft = 0) {
    const backwards = this.level.timeGoesBackwards
    this.addAtom(supercharged, backwards ? randomCharge(timeLeft, this.travelTime) : 1)
    this.playSfx(supercharged ? 'launch_super' : 'launch')
  }

  // A new atom at the core, in a random direction
  addAtom (supercharged, charge) {
    const atom = this.atomPool.pop() ?? this.createAtom()
    // New atoms go behind all the others, so fresh atoms never hide charged ones. Pooled atoms
    // keep their old slot in the layer, so they are moved to the back too
    this.atomLayer.addChildAt(atom.view, 0)
    atom.spawn(Math.random() * 2 * Math.PI, supercharged, charge)
    this.atoms.push(atom)
    return atom
  }

  createAtom () {
    const atom = new Atom(this.level.timeGoesBackwards)
    this.pulseLayer.addChild(atom.pulse.view)
    return atom
  }

  releaseAtom (atom) {
    this.atoms.splice(this.atoms.indexOf(atom), 1)
    atom.hide()
    this.atomPool.push(atom)
  }

  createPaddle () {
    const paddle = new Paddle(this.level.paddleArc, this.level.paddleDuration, this.level.timeGoesBackwards)
    this.paddleLayer.addChild(paddle.view)
    this.flashLayer.addChild(paddle.flash.view)
    this.paddles.push(paddle)
    return paddle
  }

  releasePaddle (paddle) {
    paddle.hide()
    this.paddlePool.push(paddle)
  }

  releaseDraggedPaddle (pointerId) {
    const paddle = this.draggedPaddles.get(pointerId)
    if (!paddle) return
    this.draggedPaddles.delete(pointerId)
    this.releasePaddle(paddle)
  }

  clearPaddles () {
    for (const paddle of this.activePaddles) this.releasePaddle(paddle)
    for (const paddle of this.draggedPaddles.values()) this.releasePaddle(paddle)
    this.activePaddles = []
    this.draggedPaddles.clear()
  }
}
