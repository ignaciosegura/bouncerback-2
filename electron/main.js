// Electron main process: the desktop wrapper around the web build in dist/ (see docs/desktop-build.md).
// It never touches game state: it only opens the window and serves the files.
import { app, BrowserWindow, ipcMain, Menu, net, protocol, screen, shell } from 'electron'
import { appendFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DIST = path.join(HERE, '..', 'dist')
const PRELOAD = path.join(HERE, 'preload.cjs')
const SCHEME = 'app'
const ORIGIN = `${SCHEME}://bouncerback/`
const START_URL = `${ORIGIN}index.html`

// The game is served from app://bouncerback/ rather than file://: fetch / XHR (Howler, the hashed
// asset URLs) work as on the web site, and localStorage gets one fixed origin
protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true }
}])

// X11 on Linux, also where Wayland is available: the Deck's Game Mode runs games through Xwayland,
// and the Steam overlay approach planned later needs X11
if (process.platform === 'linux') app.commandLine.appendSwitch('ozone-platform', 'x11')

function serveDist () {
  protocol.handle(SCHEME, (request) => {
    const { pathname } = new URL(request.url)
    const filePath = path.join(DIST, decodeURIComponent(pathname))
    // Nothing outside dist/ is ever served
    const relative = path.relative(DIST, filePath)
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      return new Response('Not found', { status: 404 })
    }
    return net.fetch(pathToFileURL(filePath).toString())
  })
}

function createWindow () {
  const win = new BrowserWindow({
    title: 'Bouncerback',
    fullscreen: true,
    // Black from the first frame, so there's no white flash before the Intro is painted
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // Audio needs no user gesture (Electron's default, set so it never changes under us): the
      // Intro button is pressed with the controller here, and controller input isn't a user gesture
      autoplayPolicy: 'no-user-gesture-required',
      preload: PRELOAD
    }
  })

  // The credit links (target="_blank") open in the system browser, never in a second window
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${SCHEME}://`)) event.preventDefault()
  })

  // F11 toggles fullscreen; Ctrl+Shift+I opens DevTools, only when run unpackaged
  // (npm run desktop:start), never in a build players get
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return
    if (input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen())
      event.preventDefault()
    } else if (!app.isPackaged && input.control && input.shift && input.key.toLowerCase() === 'i') {
      win.webContents.toggleDevTools()
      event.preventDefault()
    }
  })

  // A crashed page would leave a black fullscreen window with nothing to press: the game quits
  // instead (the saved data is on disk). A hung page often recovers, so it's only logged
  win.webContents.on('render-process-gone', (event, details) => {
    logProblem(`page gone: ${details.reason} (exit code ${details.exitCode})`).finally(() => app.quit())
  })
  win.on('unresponsive', () => logProblem('page unresponsive'))
  win.on('responsive', () => logProblem('page responsive again'))

  // Once the page has loaded, the GPU process has started and its status is the real one
  win.webContents.once('did-finish-load', writeLaunchInfo)
  win.loadURL(START_URL)
  return win
}

// Appends a line to problems.txt, next to launch-info.txt
function logProblem (message) {
  const file = path.join(app.getPath('userData'), 'problems.txt')
  return appendFile(file, `${new Date().toISOString()} ${message}\n`).catch(() => {})
}

// A short report in the user-data folder (~/.config/bouncerback/ on Linux), to check on the Deck,
// where there are no DevTools at hand, whether WebGL runs with hardware acceleration
async function writeLaunchInfo () {
  const display = screen.getPrimaryDisplay()
  const info = {
    date: new Date().toISOString(),
    app: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    platform: `${process.platform} ${process.arch}`,
    sessionType: process.env.XDG_SESSION_TYPE ?? null,
    display: { size: display.size, scaleFactor: display.scaleFactor },
    gpuFeatureStatus: app.getGPUFeatureStatus(),
    gpuInfo: await app.getGPUInfo('complete').catch((error) => String(error))
  }
  const file = path.join(app.getPath('userData'), 'launch-info.txt')
  await writeFile(file, JSON.stringify(info, null, 2)).catch(() => {})
}

Menu.setApplicationMenu(null)

// The Main Menu's EXIT GAME button (through the preload bridge), only from the game's own pages
ipcMain.on('quit', (event) => {
  if (event.senderFrame?.url.startsWith(ORIGIN)) app.quit()
})

// One copy at a time: a second launch (Steam's Play pressed twice, a double-click) would share
// the saved data, and the two copies could overwrite each other's progress. It quits at once,
// and the first copy's window comes to the front
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  let win = null
  app.on('second-instance', () => {
    if (!win || win.isDestroyed()) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  })

  app.whenReady().then(() => {
    serveDist()
    win = createWindow()
  })
}

app.on('window-all-closed', () => app.quit())
