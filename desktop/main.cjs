'use strict';

const { app, BrowserWindow, Menu, dialog, nativeTheme, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');
const http = require('node:http');

const APP_NAME = 'Queryfern';
app.setName(APP_NAME);
nativeTheme.themeSource = 'light';
if (process.platform === 'win32') app.setAppUserModelId('com.piotrowskiadam.queryfern');

// Keep the Linux desktop app stable on a wide range of GPU/driver setups (including VMs and
// containers): the UI is 2D and does not need GPU compositing, and /dev/shm can be tiny.
if (process.platform === 'linux') {
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('disable-gpu');
  app.commandLine.appendSwitch('disable-software-rasterizer');
  app.commandLine.appendSwitch('disable-dev-shm-usage');
}

let mainWindow = null;
let serverPort = 8787;
let iconPath = '';

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });
}

function resolvePaths() {
  const appPath = app.getAppPath();
  const dataDir = process.env.QUERYFERN_DATA_DIR || (app.isPackaged ? path.join(app.getPath('userData'), 'data') : path.join(appPath, '.data'));
  const envFile = process.env.QUERYFERN_ENV_FILE || (app.isPackaged ? path.join(app.getPath('userData'), 'queryfern.env') : path.join(appPath, '.env'));
  return {
    appPath,
    dataDir,
    envFile,
    staticDir: path.join(appPath, 'dist'),
    serverEntry: path.join(appPath, 'desktop', 'server.cjs'),
    icon: path.join(appPath, 'desktop', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
  };
}

function findFreePort(startPort) {
  return new Promise((resolve) => {
    const tryPort = (port) => {
      const tester = net.createServer();
      tester.once('error', () => {
        tester.close();
        if (port < startPort + 40) tryPort(port + 1);
        else resolve(startPort);
      });
      tester.once('listening', () => {
        tester.close(() => resolve(port));
      });
      tester.listen(port, '127.0.0.1');
    };
    tryPort(startPort);
  });
}

function waitForServer(baseUrl, timeoutMs = 20000) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(`${baseUrl}/api/status`, { timeout: 1500 }, (res) => {
        res.resume();
        if (res.statusCode === 200) resolve();
        else retry();
      });
      req.on('error', retry);
      req.on('timeout', () => {
        req.destroy();
        retry();
      });
    };
    const retry = () => {
      if (Date.now() - startedAt > timeoutMs) {
        reject(new Error('The local Queryfern server did not start in time.'));
        return;
      }
      setTimeout(attempt, 200);
    };
    attempt();
  });
}

async function startServer() {
  const paths = resolvePaths();
  if (!fs.existsSync(paths.serverEntry)) {
    throw new Error(`Missing server bundle: ${paths.serverEntry}. Run "npm run desktop:prepare" first.`);
  }
  if (!fs.existsSync(path.join(paths.staticDir, 'index.html'))) {
    throw new Error(`Missing frontend build: ${paths.staticDir}. Run "npm run desktop:prepare" first.`);
  }

  fs.mkdirSync(paths.dataDir, { recursive: true });
  const requestedPort = Number(process.env.QUERYFERN_DESKTOP_PORT) || 8787;
  serverPort = await findFreePort(requestedPort);

  process.env.PORT = String(serverPort);
  process.env.QUERYFERN_APP_VERSION = app.getVersion();
  process.env.QUERYFERN_HOST = '127.0.0.1';
  process.env.QUERYFERN_DATA_DIR = paths.dataDir;
  process.env.QUERYFERN_STATIC_DIR = paths.staticDir;
  if (paths.envFile && fs.existsSync(paths.envFile)) {
    process.env.QUERYFERN_ENV_FILE = paths.envFile;
  } else {
    delete process.env.QUERYFERN_ENV_FILE;
  }

  // The server bundle is built with esbuild and starts listening as soon as it is required.
  require(paths.serverEntry);
  await waitForServer(`http://127.0.0.1:${serverPort}`);
  return paths;
}

function createWindow(paths) {
  iconPath = paths.icon;
  const win = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 1024,
    minHeight: 700,
    title: 'Queryfern — Keyword research',
    backgroundColor: '#f3f0e8',
    icon: fs.existsSync(paths.icon) ? paths.icon : undefined,
    show: true,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  // ready-to-show can be delayed on software-rendered Linux sessions, so the window is created
  // visible and we additionally focus it once the page has painted.
  win.webContents.once('did-finish-load', () => {
    if (!win.isDestroyed()) {
      win.show();
      win.focus();
    }
  });
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  // External links open in the user's default browser, never inside the app shell.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      const target = new URL(targetUrl);
      const current = new URL(win.webContents.getURL());
      if (target.origin !== current.origin) {
        event.preventDefault();
        if (/^https?:$/.test(target.protocol)) shell.openExternal(targetUrl);
      }
    } catch {
      event.preventDefault();
    }
  });
  win.webContents.on('will-attach-webview', (event) => event.preventDefault());

  win.loadURL(`http://127.0.0.1:${serverPort}/`);
  mainWindow = win;
  return win;
}

function buildMenu(paths) {
  const isMac = process.platform === 'darwin';
  const showAbout = () =>
    dialog.showMessageBox(mainWindow || undefined, {
      type: 'info',
      title: 'About Queryfern',
      message: 'Queryfern — Keyword research',
      detail: [
        'A local keyword research workspace powered by the DataForSEO API.',
        '',
        `Version ${app.getVersion()}`,
        `Data folder: ${paths.dataDir}`,
        '',
        'Not affiliated with DataForSEO.',
      ].join('\n'),
      buttons: ['OK'],
    });

  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { label: 'About Queryfern', click: showAbout },
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'New Window',
          accelerator: 'CmdOrCtrl+N',
          click: () => createWindow(resolvePaths()),
        },
        { type: 'separator' },
        { role: 'close', label: 'Close Window' },
        ...(isMac ? [] : [{ role: 'quit', label: 'Quit Queryfern' }]),
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'DataForSEO API Access',
          click: () => shell.openExternal('https://app.dataforseo.com/api-access'),
        },
        ...(isMac ? [] : [{ label: 'About Queryfern', click: showAbout }]),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

if (gotSingleInstanceLock) {
  app.whenReady().then(async () => {
    try {
      const paths = await startServer();
      buildMenu(paths);
      createWindow(paths);
    } catch (error) {
      dialog.showErrorBox('Queryfern failed to start', String((error && error.stack) || error));
      app.quit();
      return;
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow(resolvePaths());
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
