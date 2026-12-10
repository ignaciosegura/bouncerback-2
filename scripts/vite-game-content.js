// Vite plugin: decides from the level files what goes into the bundle, and gives it to the game as
// one virtual module, `virtual:game-content`. An asset it doesn't import isn't in dist/ at all.
// In the demo (`--mode demo`) only the first levels, and what they use, are in.
// See "Game content and the web demo" in docs/tech-stack.md.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, parse, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GAME_OVER_TRACK, MENU_TRACK, YOU_WIN_TRACK } from '../src/audio/screenTracks.js'
import { ADDITIONAL_MECHANICS } from '../src/game/additionalMechanics.js'

// The last level that can be played in the demo. It must be the last one of its tier
const DEMO_LAST_LEVEL = 4

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const LEVELS_DIR = 'src/levels'
const AUDIO_DIR = 'assets/audio'
const TRACKS_DIR = 'assets/audio/tracks'
const INTERSTITIALS_DIR = 'assets/interstitials'

const LEVEL_FILE = /^level(\d+)\.json$/
const SOUND_FILE = /\.(mp3|wav|flac)$/
const INTERSTITIAL_FIELDS = ['youWinInterstitial', 'gameOverInterstitial']

const MODULE_ID = 'virtual:game-content'
const RESOLVED_ID = `\0${MODULE_ID}`

const always = () => true
const hasMechanic = (name) => (level) => Boolean(level.additionalGameMechanics?.includes(name))

// Which levels can play each sound effect: it's in the bundle when one of the bundle's levels can.
// Every sound in assets/audio/ needs a rule here, or the build fails
const SOUND_RULES = {
  silence: always, // unlocks the audio on the Intro screen
  bounce: always,
  destroy: always,
  launch: always,
  vortex_creation: always,
  capture: hasMechanic(ADDITIONAL_MECHANICS.ATOM_CAPTURE),
  hold_trigger: hasMechanic(ADDITIONAL_MECHANICS.CHARGED_ATOM_HOLD),
  hold_loop: hasMechanic(ADDITIONAL_MECHANICS.CHARGED_ATOM_HOLD),
  launch_super: hasMechanic(ADDITIONAL_MECHANICS.SUPERCHARGED_ATOM),
  ring_collapse: (level) => Boolean(level.ringCollapse),
  ring_collapse_final: (level) => Boolean(level.ringCollapse)
}
// The copies played instead of the sounds above in the levels where time runs backwards
const REVERSED_SUFFIX = '_reversed'
const isReversedLevel = (level) => Boolean(level.timeGoesBackwards)

function soundRule (name) {
  const reversed = name.endsWith(REVERSED_SUFFIX)
  const rule = SOUND_RULES[reversed ? name.slice(0, -REVERSED_SUFFIX.length) : name]
  if (!rule) throw new Error(`${AUDIO_DIR}: the sound effect "${name}" has no rule in SOUND_RULES (scripts/vite-game-content.js)`)
  return reversed ? isReversedLevel : rule
}

// A level's data as the build uses it: in the demo, what its `demo` field has replaces the level's own
function buildLevelData ({ demo: replacements, ...data }, demo) {
  return demo ? { ...data, ...replacements } : data
}

function readLevels () {
  return readdirSync(join(ROOT, LEVELS_DIR))
    .filter((file) => LEVEL_FILE.test(file))
    .map((file) => {
      try {
        return { number: Number(file.match(LEVEL_FILE)[1]), data: JSON.parse(readFileSync(join(ROOT, LEVELS_DIR, file), 'utf8')) }
      } catch (error) {
        throw new Error(`${LEVELS_DIR}/${file}: ${error.message}`, { cause: error })
      }
    })
    .sort((a, b) => a.number - b.number)
}

/**
 * What goes into the bundle: `levels` ({ number, data }), `lockedLevels` (the ones left out of the
 * demo: { number, tier }) and the asset files, as { key: path from the project's root }: `tracks` and
 * `interstitials` keyed by file name, `sounds` by name without extension.
 */
export function gameContent ({ demo }) {
  const allLevels = readLevels()
  const levels = allLevels
    .filter(({ number }) => !demo || number <= DEMO_LAST_LEVEL)
    .map(({ number, data }) => ({ number, data: buildLevelData(data, demo) }))
  const lockedLevels = allLevels
    .filter(({ number }) => demo && number > DEMO_LAST_LEVEL)
    .map(({ number, data }) => ({ number, tier: data.tier }))

  const trackNames = new Set([MENU_TRACK, GAME_OVER_TRACK, YOU_WIN_TRACK])
  const pictureNames = new Set()
  for (const { data } of levels) {
    if (data.soundTrack) trackNames.add(data.soundTrack)
    for (const field of INTERSTITIAL_FIELDS) {
      const picture = data[field]?.screen?.trim()
      // A picture that doesn't exist is left to levelLoader.js, which reports it with the level's other problems
      if (picture && existsSync(join(ROOT, INTERSTITIALS_DIR, picture))) pictureNames.add(picture)
    }
  }

  const sounds = {}
  for (const file of readdirSync(join(ROOT, AUDIO_DIR)).filter((name) => SOUND_FILE.test(name))) {
    const { name } = parse(file)
    const canPlay = soundRule(name)
    if (levels.some(({ data }) => canPlay(data))) sounds[name] = `${AUDIO_DIR}/${file}`
  }

  return {
    levels,
    lockedLevels,
    tracks: Object.fromEntries([...trackNames].map((name) => [name, `${TRACKS_DIR}/${name}`])),
    interstitials: Object.fromEntries([...pictureNames].map((name) => [name, `${INTERSTITIALS_DIR}/${name}`])),
    sounds
  }
}

// The virtual module's code: the levels as data, and each group of assets as { key: bundled URL }
function moduleCode ({ levels, lockedLevels, tracks, sounds, interstitials }) {
  const imports = []
  const urls = (files) => {
    const entries = Object.entries(files).map(([key, path]) => {
      const variable = `url${imports.length}`
      imports.push(`import ${variable} from ${JSON.stringify(`/${path}?url`)}`)
      return `${JSON.stringify(key)}: ${variable}`
    })
    return `{ ${entries.join(', ')} }`
  }
  const exports = [
    `export const levelFiles = ${JSON.stringify(levels)}`,
    `export const lockedLevels = ${JSON.stringify(lockedLevels)}`,
    `export const trackUrls = ${urls(tracks)}`,
    `export const sfxUrls = ${urls(sounds)}`,
    `export const interstitialUrls = ${urls(interstitials)}`
  ]
  return [...imports, ...exports].join('\n')
}

// Whether a change to a file can change the virtual module: any change to a level file, and adding
// or removing a sound or a picture
function affectsContent (file, type) {
  if (file.startsWith(join(ROOT, LEVELS_DIR, '/'))) return true
  return type !== 'update' && [AUDIO_DIR, INTERSTITIALS_DIR].some((dir) => file.startsWith(join(ROOT, dir, '/')))
}

export default function viteGameContent () {
  let demo = false
  return {
    name: 'game-content',
    configResolved (config) {
      // The same test as `isDemo` in src/demo.js
      demo = config.mode === 'demo'
    },
    resolveId (id) {
      return id === MODULE_ID ? RESOLVED_ID : null
    },
    load (id) {
      return id === RESOLVED_ID ? moduleCode(gameContent({ demo })) : null
    },
    // Dev server only: the module is made again when the level files change
    hotUpdate ({ file, type, modules }) {
      const module = this.environment.moduleGraph.getModuleById(RESOLVED_ID)
      return module && affectsContent(file, type) ? [...modules, module] : undefined
    }
  }
}
