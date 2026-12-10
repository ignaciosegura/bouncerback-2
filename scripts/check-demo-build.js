// Checks that dist/ holds the demo and nothing of the full game: fails when it has a track, a sound
// effect or a picture that the demo doesn't use (see scripts/vite-game-content.js).
// Files are compared by content, because the build renames them. Small ones have no file of their
// own: Vite writes them into the scripts as base64, so those are searched too.
// Usage: node scripts/check-demo-build.js   (run by npm run build:demo)
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { ROOT, gameContent } from './vite-game-content.js'

const DIST_DIR = join(ROOT, 'dist')
const MEDIA_FILE = /\.(mp3|wav|flac|ogg|m4a|png|jpe?g|webp|gif)$/i
const TEXT_FILE = /\.(js|css|html)$/

// Every media file in a folder, as { path, content }
function readMedia (dir) {
  return listFiles(dir)
    .filter((path) => MEDIA_FILE.test(path))
    .map((path) => ({ path, content: readFileSync(path) }))
}

function listFiles (dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
}

if (!existsSync(DIST_DIR)) {
  console.error('dist/ not found. Run "npm run build:demo".')
  process.exit(1)
}

const { tracks, sounds, interstitials } = gameContent({ demo: true })
const demoPaths = new Set([tracks, sounds, interstitials].flatMap((files) => Object.values(files)).map((path) => join(ROOT, path)))

const gameMedia = ['assets/audio', 'assets/interstitials'].flatMap((dir) => readMedia(join(ROOT, dir)))
const demoMedia = gameMedia.filter(({ path }) => demoPaths.has(path))
const otherMedia = gameMedia.filter(({ content }) => !demoMedia.some((file) => file.content.equals(content)))
// The app's own images (the icon) are in every build
const allowedMedia = [...demoMedia, ...readMedia(join(ROOT, 'assets/images'))]

const problems = []
for (const { path, content } of readMedia(DIST_DIR)) {
  if (!allowedMedia.some((file) => file.content.equals(content))) problems.push(relative(ROOT, path))
}
for (const path of listFiles(DIST_DIR).filter((file) => TEXT_FILE.test(file))) {
  const text = readFileSync(path, 'utf8')
  for (const { path: source, content } of otherMedia) {
    if (text.includes(content.toString('base64'))) problems.push(`${relative(ROOT, source)}, inside ${relative(ROOT, path)}`)
  }
}

if (problems.length > 0) {
  console.error('The demo build has assets the demo does not use:')
  for (const problem of problems) console.error(`  ${problem}`)
  process.exit(1)
}
console.log(`Demo build checked: only the demo's ${demoMedia.length} tracks, sound effects and pictures are in dist/.`)
