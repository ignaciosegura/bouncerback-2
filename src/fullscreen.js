// Fullscreen for the browser (web build and demo), through the Fullscreen API on the whole page, so
// the HTML layer (menus, HUD) and the canvas go together. Not saved: browsers only allow it after a
// user gesture, so it can't be restored at launch. Everything here is a no-op where the API doesn't
// exist (iPhone Safari) and in the native apps, which are always fullscreen: the button is hidden.
import { isNative } from './native.js'
import { isDesktop } from './desktop.js'

// Safari before 16.4 (and iPad) only has the prefixed API
function getElement () {
  return document.fullscreenElement ?? document.webkitFullscreenElement ?? null
}

export function canToggleFullscreen () {
  // The desktop build's window is toggled through its own bridge (Phase D6): hidden until then
  if (isNative || isDesktop) return false
  return Boolean(document.fullscreenEnabled || document.webkitFullscreenEnabled)
}

export function isFullscreen () {
  return getElement() !== null
}

// Enters or leaves fullscreen. A failed request (the browser refuses one that doesn't come from a
// user gesture, such as a controller press) leaves everything as it was
export async function toggleFullscreen () {
  try {
    if (isFullscreen()) {
      await (document.exitFullscreen ?? document.webkitExitFullscreen).call(document)
    } else {
      const root = document.documentElement
      await (root.requestFullscreen ?? root.webkitRequestFullscreen).call(root)
    }
  } catch {
    // Refused: the label stays as it was
  }
}

// Calls `handler` with the new state whenever it changes, also when the browser changes it (Esc,
// F11). Returns the cleanup
export function onFullscreenChange (handler) {
  const listener = () => handler(isFullscreen())
  document.addEventListener('fullscreenchange', listener)
  document.addEventListener('webkitfullscreenchange', listener)
  return () => {
    document.removeEventListener('fullscreenchange', listener)
    document.removeEventListener('webkitfullscreenchange', listener)
  }
}
