import { useEffect, useEffectEvent, useRef, useState } from 'react'
import * as soundManager from './audio/soundManager.js'
import { levels, lockedLevels } from './game/levelLoader.js'
import { getHiScore, beatHiScore } from './game/highScore.js'
import { getOldTv, setOldTv } from './game/oldTv.js'
import { getLevelProgress, registerLevelWin, toggleAllLevelsUnlocked } from './game/levelProgress.js'
import IntroScreen from './screens/IntroScreen.jsx'
import MainMenuScreen from './screens/MainMenuScreen.jsx'
import LevelSelectionMenuScreen from './screens/LevelSelectionMenuScreen.jsx'
import SettingsMenuScreen from './screens/SettingsMenuScreen.jsx'
import HowToPlayScreen from './screens/HowToPlayScreen.jsx'
import CreditsScreen from './screens/CreditsScreen.jsx'
import GameScreen from './screens/GameScreen.jsx'
import GameOverScreen from './screens/GameOverScreen.jsx'
import YouWinScreen from './screens/YouWinScreen.jsx'
import MenuBackground from './components/MenuBackground.jsx'
import { startMenuNavigation } from './input/menuNavigation.js'
import { onBackButton, exitApp } from './native.js'
import { isDesktop, quitDesktop } from './desktop.js'
import { isFullscreen, onFullscreenChange, toggleFullscreen } from './fullscreen.js'

const SCREENS = Object.freeze({
  INTRO: 'intro',
  MAIN_MENU: 'mainMenu',
  LEVEL_SELECT: 'levelSelect',
  SETTINGS: 'settings',
  HOW_TO: 'howTo',
  CREDITS: 'credits',
  GAME: 'game',
  GAME_OVER: 'gameOver',
  YOU_WIN: 'youWin'
})

// Not a screen: the screen-out started by EXIT GAME (desktop builds) ends by quitting the game
const EXIT_GAME = 'exitGame'

// Screens drawn over the menu background animation; it plays uninterrupted between them
const MENU_BACKGROUND_SCREENS = [SCREENS.MAIN_MENU, SCREENS.LEVEL_SELECT, SCREENS.SETTINGS, SCREENS.HOW_TO, SCREENS.CREDITS]

export default function App () {
  const [screen, setScreen] = useState(SCREENS.INTRO)
  // Screen changes play the old-TV transition on the screen's elements (CSS keyframes in index.css):
  // the current screen stays up during the screen-out, then `nextScreen` replaces it and its
  // elements play the screen-in. The Intro starts with a screen-in on launch.
  const [nextScreen, setNextScreen] = useState(null)
  const [transition, setTransition] = useState('in')
  const previousScreenRef = useRef(null)
  const transitionRootRef = useRef(null)
  const [level, setLevel] = useState(null)
  // The result screen waiting for the player to leave the level's end-of-level interstitial
  const pendingResultRef = useRef(null)
  const [score, setScore] = useState(0)
  const [hiScore, setHiScore] = useState(getHiScore)
  const [levelProgress, setLevelProgress] = useState(getLevelProgress)
  const [musicVolume, setMusicVolume] = useState(soundManager.getMusicVolume)
  const [sfxVolume, setSfxVolume] = useState(soundManager.getSfxVolume)
  const [oldTv, setOldTvState] = useState(getOldTv)
  // The real state of the page, which the browser can change by itself (Esc, F11)
  const [fullscreen, setFullscreen] = useState(isFullscreen)
  useEffect(() => onFullscreenChange(setFullscreen), [])
  // The Main Menu logo's box, measured in the layout, for the menu scene that draws it
  const [logoRect, setLogoRect] = useState(null)

  // Menus play the menu track; Game Over and You Win! are silent (their ambience belongs to the
  // end-of-level interstitial, which the GameEngine plays). The game screen fades the music out and the GameEngine starts the level's track when its start delay ends.
  // The music follows the screen actually shown, so it changes when the new screen appears, not on
  // the tap. Nothing plays before the Intro's button unlocks audio. Coming from the Intro, the menu
  // track starts with no fade-in, together with the menu background animation; coming back from
  // Game Over / You Win! it fades in.
  useEffect(() => {
    const previousScreen = previousScreenRef.current
    previousScreenRef.current = screen
    switch (screen) {
    case SCREENS.INTRO:
      return
    case SCREENS.GAME:
    case SCREENS.GAME_OVER:
    case SCREENS.YOU_WIN:
      soundManager.stopTrack()
      return
    default:
      soundManager.playTrack(soundManager.MENU_TRACK, { fadeIn: previousScreen !== SCREENS.INTRO })
    }
  }, [screen])

  // Game controller navigation of the menus: it clicks the screens' buttons, so they need no wiring.
  // The Konami Code on Level Select unlocks every level, or locks them again if they all are
  useEffect(() => startMenuNavigation(transitionRootRef.current, {
    onKonamiCode: () => setLevelProgress(toggleAllLevelsUnlocked())
  }), [])

  // Ignored while a transition runs, so a second tap can't navigate twice. With `cut`, there's no
  // screen-out: the next screen replaces the current one at once and plays its screen-in.
  const navigate = (next, { cut = false } = {}) => {
    if (transition) return
    setNextScreen(next)
    if (cut) setScreen(next)
    setTransition(cut ? 'in' : 'out')
  }

  // The screen's and its elements' animations end here. The tint (on the screen itself, once)
  // marks the end of the screen-out; every element ends its screen-in at the same time.
  const handleTransitionEnd = (event) => {
    if (event.animationName === 'screen-tint') {
      if (nextScreen === EXIT_GAME) {
        quitDesktop()
        return
      }
      setScreen(nextScreen)
      setTransition('in')
    } else if (event.animationName === 'screen-in') {
      setTransition(null)
    }
  }

  const goToMainMenu = () => navigate(SCREENS.MAIN_MENU)

  // EXIT GAME (desktop builds only): the screen-out plays as for any screen change and the music
  // fades out during it; the game quits when it ends, on the empty screen
  const exitGame = () => {
    if (transition) return
    soundManager.stopTrack()
    navigate(EXIT_GAME)
  }

  // The Android back button (see "Mobile back button" in docs/navigation.md). The Game screen sets
  // `gameBackRef`: back pauses the game or resumes it, and never leaves the level.
  const gameBackRef = useRef(null)
  const handleBackButton = useEffectEvent(() => {
    if (transition) return
    switch (screen) {
    case SCREENS.INTRO:
    case SCREENS.MAIN_MENU:
      exitApp()
      return
    case SCREENS.GAME:
      gameBackRef.current?.()
      return
    default:
      goToMainMenu()
    }
  })
  useEffect(() => onBackButton(() => handleBackButton()), [])

  // The Escape key, desktop builds only: the browser keeps it on the web (see "Desktop Escape key"
  // in docs/navigation.md). The Game screen sets `gameEscapeRef`: Escape pauses the game or resumes
  // it, and leaves the level only from the Gameplay Tips.
  const gameEscapeRef = useRef(null)
  const handleEscapeKey = useEffectEvent(() => {
    if (transition) return
    switch (screen) {
    case SCREENS.INTRO:
    case SCREENS.MAIN_MENU:
      return
    case SCREENS.GAME:
      gameEscapeRef.current?.()
      return
    default:
      goToMainMenu()
    }
  })
  useEffect(() => {
    if (!isDesktop) return
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !event.repeat) handleEscapeKey()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // The unlock must happen inside the button's click; the menu track starts when the Main Menu appears
  const enter = () => {
    soundManager.unlock()
    navigate(SCREENS.MAIN_MENU)
  }

  const changeMusicVolume = (value) => {
    soundManager.setMusicVolume(value)
    setMusicVolume(soundManager.getMusicVolume())
  }

  const changeSfxVolume = (value) => {
    soundManager.setSfxVolume(value)
    setSfxVolume(soundManager.getSfxVolume())
  }

  const toggleOldTv = () => {
    setOldTv(!oldTv)
    setOldTvState(!oldTv)
  }

  // Shown on the Settings screen and on the Pause overlay
  const settings = {
    musicVolume,
    sfxVolume,
    oldTv,
    fullscreen,
    onMusicVolumeChange: changeMusicVolume,
    onSfxVolumeChange: changeSfxVolume,
    onOldTvToggle: toggleOldTv,
    onFullscreenToggle: toggleFullscreen
  }

  // `score` isn't reset: only the result screens show it and endLevel always sets it first.
  // Resetting it here would show 0 on Game Over / You Win! while it fades out after Try Again.
  const startLevel = (selectedLevel) => {
    setLevel(selectedLevel)
    navigate(SCREENS.GAME)
  }

  // Saves the high score to localStorage the instant it's beaten, live during gameplay
  const registerScore = (currentScore) => setHiScore(beatHiScore(currentScore))

  // With an interstitial, the result screen waits until the player leaves it, then cuts in
  const endLevel = (resultScreen) => ({ score: finalScore, interstitial }) => {
    setScore(finalScore)
    if (interstitial) pendingResultRef.current = resultScreen
    else navigate(resultScreen)
  }

  const continueToResult = () => navigate(pendingResultRef.current, { cut: true })

  // Saves the win to localStorage as You Win! starts, unlocking the next tier when it completes one
  const winLevel = (result) => {
    setLevelProgress(registerLevelWin(level.number))
    endLevel(SCREENS.YOU_WIN)(result)
  }

  const renderScreen = () => {
    switch (screen) {
    case SCREENS.INTRO:
      return <IntroScreen onEnter={enter} />

    case SCREENS.MAIN_MENU:
      return (
        <MainMenuScreen
          onPlay={() => navigate(SCREENS.LEVEL_SELECT)}
          onSettings={() => navigate(SCREENS.SETTINGS)}
          onHowTo={() => navigate(SCREENS.HOW_TO)}
          onCredits={() => navigate(SCREENS.CREDITS)}
          onExit={exitGame}
          onLogoRect={setLogoRect}
        />
      )

    case SCREENS.LEVEL_SELECT:
      return (
        <LevelSelectionMenuScreen
          levels={levels}
          lockedLevels={lockedLevels}
          levelProgress={levelProgress}
          onSelectLevel={startLevel}
          onBack={goToMainMenu}
        />
      )

    case SCREENS.SETTINGS:
      return (
        <SettingsMenuScreen settings={settings} onBack={goToMainMenu} />
      )

    case SCREENS.HOW_TO:
      return <HowToPlayScreen onBack={goToMainMenu} />

    case SCREENS.CREDITS:
      return <CreditsScreen onBack={goToMainMenu} />

    case SCREENS.GAME:
      return (
        <GameScreen
          level={level}
          hiScore={hiScore}
          settings={settings}
          onScoreChange={registerScore}
          onGameOver={endLevel(SCREENS.GAME_OVER)}
          onLevelWin={winLevel}
          onContinue={continueToResult}
          onExitToMenu={goToMainMenu}
          backRef={gameBackRef}
          escapeRef={gameEscapeRef}
        />
      )

    case SCREENS.GAME_OVER:
    case SCREENS.YOU_WIN: {
      const ResultScreen = screen === SCREENS.GAME_OVER ? GameOverScreen : YouWinScreen
      return (
        <ResultScreen
          score={score}
          hiScore={hiScore}
          maxScore={level.maxScore}
          isLastLevel={level === levels.at(-1)}
          onTryAgain={() => startLevel(level)}
          onMainMenu={goToMainMenu}
        />
      )
    }

    default:
      return null
    }
  }

  // The background always sits at the same place in the tree, so switching between menu screens
  // keeps the same instance (and the animation) instead of remounting it. The transition wrapper
  // never animates itself: only the screen's elements do.
  const transitionClass = transition ? `screen-transition--${transition}` : ''
  // The menu scene draws the Main Menu logo, so it plays the Main Menu's transitions itself
  const logoState = screen === SCREENS.MAIN_MENU ? (transition ?? 'shown') : 'hidden'
  return (
    <div ref={transitionRootRef} className={`screen-transition ${transitionClass}`} onAnimationEnd={handleTransitionEnd}>
      {MENU_BACKGROUND_SCREENS.includes(screen) ? <MenuBackground logo={logoState} logoRect={logoRect} oldTv={oldTv} /> : null}
      {renderScreen()}
    </div>
  )
}
