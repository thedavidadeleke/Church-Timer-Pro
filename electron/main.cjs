const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, screen, shell } = require('electron');

process.env.CHURCH_TIMER_EMBEDDED = '1';
process.env.NODE_ENV = 'production';

let mainWindow = null;
let serverHandle = null;
let activeOrigin = 'http://localhost:3000';

function getAppIconPath() {
  const iconFile = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  return path.join(__dirname, '..', 'build', iconFile);
}

async function bootBackendServer() {
  const serverModuleUrl = pathToFileURL(path.join(__dirname, '..', 'dist-server', 'server.mjs')).href;
  const { startServer } = await import(serverModuleUrl);
  const distDir = path.join(__dirname, '..', 'dist');

  try {
    serverHandle = await startServer({ port: 3000, distDir, forceProduction: true });
  } catch {
    // Fallback to an ephemeral free port if 3000 is already occupied
    serverHandle = await startServer({ port: 0, distDir, forceProduction: true });
  }

  activeOrigin = `http://localhost:${serverHandle.port}`;
}

function getSecondaryDisplay() {
  const primaryId = screen.getPrimaryDisplay().id;
  const allDisplays = screen.getAllDisplays();
  return allDisplays.find((d) => d.id !== primaryId) || null;
}

function createStageWindow(targetUrl) {
  const secondary = getSecondaryDisplay();
  const bounds = secondary
    ? secondary.bounds
    : { width: 1280, height: 720, x: undefined, y: undefined };

  const stageWin = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    fullscreen: Boolean(secondary),
    title: 'Church Timer Pro — Pulpit Screen',
    autoHideMenuBar: true,
    backgroundColor: '#000000',
    icon: getAppIconPath(),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  stageWin.loadURL(targetUrl);
  return stageWin;
}

function attachWindowNavigationHandlers(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      const originParsed = new URL(activeOrigin);

      if (parsed.origin === originParsed.origin) {
        if (parsed.searchParams.get('view') === 'stage') {
          createStageWindow(url);
        } else {
          const child = new BrowserWindow({
            width: 440,
            height: 780,
            title: 'Church Timer Pro',
            autoHideMenuBar: true,
            icon: getAppIconPath(),
            webPreferences: {
              contextIsolation: true,
              nodeIntegration: false,
            },
          });
          child.loadURL(url);
        }
        return { action: 'deny' };
      }

      if (
        parsed.protocol === 'https:' ||
        parsed.protocol === 'http:' ||
        parsed.protocol === 'mailto:'
      ) {
        void shell.openExternal(url);
      }
    } catch {
      // Ignore malformed URLs
    }
    return { action: 'deny' };
  });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'Church Timer Pro',
    backgroundColor: '#060A13',
    icon: getAppIconPath(),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  attachWindowNavigationHandlers(mainWindow);
  mainWindow.loadURL(activeOrigin);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  process.env.CHURCH_TIMER_DATA_DIR = app.getPath('userData');
  await bootBackendServer();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (serverHandle?.server) {
    serverHandle.server.close();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
