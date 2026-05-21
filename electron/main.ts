import { app, BrowserWindow, shell, Tray, Menu, nativeImage } from 'electron'
import { join } from 'path'
import { registerIpcHandlers } from './ipc/index'
import { cliService } from './services/CliService'
import { schedulerService } from './services/SchedulerService'
import { setupService } from './services/SetupService'
import { settingsService } from './services/SettingsService'

// Pre-detect Node.js + claude CLI synchronously so the result is cached
// before any renderer requests it via IPC.
setupService.check()

let tray: Tray | null = null
let mainWindow: BrowserWindow | null = null
let isQuitting = false

function createTray() {
  // In dev: icons are in build/; in production: extraResources puts them in process.resourcesPath
  const isDev = !!process.env['ELECTRON_RENDERER_URL']
  const trayIconPath = isDev
    ? join(__dirname, '../../build/trayTemplate.png')
    : join(process.resourcesPath, 'trayTemplate.png')
  const icon = nativeImage.createFromPath(trayIconPath)
  tray = new Tray(icon)
  tray.setToolTip('ClaudeDesk')

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '打开 ClaudeDesk',
      click: () => { if (mainWindow) { mainWindow.show(); mainWindow.focus() } },
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => { isQuitting = true; app.quit() },
    },
  ])
  tray.setContextMenu(contextMenu)

  tray.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        mainWindow.focus()
      } else {
        mainWindow.show()
      }
    }
  })
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#1a1a1a',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 14 },
    webPreferences: {
      preload: join(__dirname, '../preload/preload.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  // electron-vite injects ELECTRON_RENDERER_URL in dev mode
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    win.loadURL(devUrl)
    win.webContents.openDevTools({ mode: 'detach' })
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  // Open external links in browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  registerIpcHandlers(win)

  // On macOS: closing window hides it instead of quitting (if closeToTray is enabled)
  win.on('close', (e) => {
    if (process.platform === 'darwin' && !isQuitting && settingsService.get().closeToTray) {
      e.preventDefault()
      win.hide()
    }
  })

  mainWindow = win
  return win
}

app.whenReady().then(() => {
  createWindow()
  if (process.platform === 'darwin') createTray()

  app.on('activate', () => {
    // Dock click or app activate: show window
    if (mainWindow) {
      mainWindow.show()
    } else {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  cliService.abortAll()
  schedulerService.stopAll()  // Bug #8 fix: stop cron jobs on all platforms
  // macOS: don't quit when all windows close — stay in tray
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  isQuitting = true
  cliService.abortAll()
  schedulerService.stopAll()
})
