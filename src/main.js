const path = require('node:path');
const fs = require('node:fs');
const { app, BrowserWindow, ipcMain, Menu, Tray, nativeImage, shell } = require('electron');
const { createServer } = require('./server');
const { loadSettings, saveSettings, deepMerge, savePrinterProfile, loadPrinterProfile } = require('./store');
const { analyzePrinterList, getPrinterCapabilities, autoConfigurePrinter } = require('./lib/printer-intelligence');

let mainWindow;
let tray;
let serverInstance;
let expressApp;
let settings = loadSettings();
let logs = [];
let serverError = null;
let isRestarting = false;

function addLog(message, level = 'info') {
  logs.push({ ts: Date.now(), level, message });
  logs = logs.slice(-200);
  broadcastState().catch(() => {});
}

function getLogsFolder() {
  const dir = path.join(app.getPath('userData'), 'logs');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function syncStartupSetting() {
  app.setLoginItemSettings({
    openAtLogin: !!settings.startWithWindows,
    openAsHidden: true
  });
}

async function getPrinters() {
  if (!mainWindow || mainWindow.isDestroyed()) return [];
  const printers = await mainWindow.webContents.getPrintersAsync();
  return printers.map((p) => ({
    name: p.name,
    displayName: p.displayName,
    isDefault: p.isDefault,
    status: p.status,
    options: p.options
  }));
}

async function buildState() {
  return {
    settings,
    logs,
    printers: await getPrinters(),
    server: {
      running: !!serverInstance,
      port: settings.serverPort,
      error: serverError
    }
  };
}

async function broadcastState() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('state:changed', await buildState());
  }
}

async function restartServer() {
  if (isRestarting) {
    addLog('Server restart already in progress, skipping...', 'info');
    return;
  }
  
  isRestarting = true;
  serverError = null;
  
  try {
    if (serverInstance) {
      await new Promise((resolve) => {
        serverInstance.close(() => {
          serverInstance = null;
          resolve();
        });
      });
      // Wait a bit for port to be released
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    expressApp = createServer({
      getSettings: () => settings,
      saveSettings: (patch) => {
        settings = saveSettings(deepMerge(settings, patch));
        syncStartupSetting();
        broadcastState().catch(() => {});
        return settings;
      },
      getPrinters,
      addLog,
    });

    await new Promise((resolve, reject) => {
      serverInstance = expressApp.listen(settings.serverPort, '127.0.0.1', () => {
        addLog(`Local API running on http://127.0.0.1:${settings.serverPort}`, 'success');
        resolve();
      });
      
      // Increase max listeners to prevent memory leak warning
      serverInstance.setMaxListeners(20);
      
      serverInstance.on('error', reject);
    }).catch((error) => {
      serverError = error.message;
      addLog(`Failed to start local API: ${error.message}`, 'error');
      throw error;
    });
  } finally {
    isRestarting = false;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1180,
    minHeight: 760,
    title: 'Gloryna Print Agent',
    backgroundColor: '#07111f',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  mainWindow.on('close', (event) => {
    if (settings.closeToTray && !app.isQuiting) {
      event.preventDefault();
      mainWindow.hide();
      addLog('Window hidden to tray', 'info');
    }
  });

  mainWindow.once('ready-to-show', async () => {
    if (!app.getLoginItemSettings().wasOpenedAsHidden) mainWindow.show();
    await broadcastState();
  });
}

function createTray() {
  const iconPath = app.isPackaged
    ? path.join(process.resourcesPath, 'assets', 'icon.ico')
    : path.join(__dirname, '..', 'assets', 'icon.ico');

  let icon = nativeImage.createFromPath(iconPath);
  
  if (icon.isEmpty()) {
    icon = nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'icon.ico'));
  }
  
  if (!icon.isEmpty()) {
    icon = icon.resize({ width: 16, height: 16 });
  }
  
  tray = new Tray(icon);
  tray.setToolTip('Gloryna Print Agent');
  tray.setTitle('GPA');
  const menu = Menu.buildFromTemplate([
    { label: 'Open', click: () => mainWindow.show() },
    { label: 'Print receipt preview', click: () => fetch(`http://127.0.0.1:${settings.serverPort}/test/receipt`, { method: 'POST' }).catch(() => {}) },
    { label: 'Print label preview', click: () => fetch(`http://127.0.0.1:${settings.serverPort}/test/label`, { method: 'POST' }).catch(() => {}) },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.isQuiting = true; app.quit(); } }
  ]);
  tray.setContextMenu(menu);
  tray.on('click', () => (mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show()));
}

app.whenReady().then(async () => {
  createWindow();
  createTray();
  syncStartupSetting();
  try {
    await restartServer();
  } catch {}
});

ipcMain.handle('state:get', async () => buildState());
ipcMain.handle('printers:list', async () => getPrinters());
ipcMain.handle('printers:analyze', async () => analyzePrinterList(await getPrinters()));
ipcMain.handle('printer:get-capabilities', async (_, printerName) => {
  const printers = await getPrinters();
  const printer = printers.find((p) => p.name === printerName);
  if (!printer) return null;
  return getPrinterCapabilities(printer);
});
ipcMain.handle('printer:auto-configure', async (_, printerName) => {
  const printers = await getPrinters();
  const printer = printers.find((p) => p.name === printerName);
  if (!printer) return null;
  const newSettings = autoConfigurePrinter(printer, settings);
  settings = saveSettings(newSettings);
  syncStartupSetting();
  await restartServer();
  addLog(`Auto-configured settings for ${printerName}`, 'success');
  return buildState();
});
ipcMain.handle('printer:save-profile', async (_, printerName, printerSettings) => {
  savePrinterProfile(printerName, printerSettings);
  addLog(`Saved profile for ${printerName}`, 'info');
  return true;
});
ipcMain.handle('printer:load-profile', async (_, printerName) => loadPrinterProfile(printerName));
ipcMain.handle('window:hide', async () => mainWindow.hide());
ipcMain.handle('logs:open-folder', async () => shell.openPath(getLogsFolder()));
ipcMain.handle('external:open', async (_, url) => shell.openExternal(url));
ipcMain.handle('settings:save', async (_, patch) => {
  settings = saveSettings(deepMerge(settings, patch || {}));
  syncStartupSetting();
  await restartServer();
  addLog('Settings saved from app UI', 'success');
  return buildState();
});
ipcMain.handle('print:test', async (_, kind = 'receipt') => {
  const endpoint = kind === 'label' ? 'label' : kind === 'invoice' ? 'invoice' : 'receipt';
  const response = await fetch(`http://127.0.0.1:${settings.serverPort}/test/${endpoint}`, { method: 'POST' });
  return response.json();
});
ipcMain.handle('print:test-zpl', async () => {
  const r = await fetch(`http://127.0.0.1:${settings.serverPort}/test/zpl`, { method: 'POST' });
  return r.json();
});

app.on('before-quit', async () => {
  app.isQuiting = true;
  if (serverInstance) await new Promise((resolve) => serverInstance.close(resolve));
});
