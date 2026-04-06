const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');

const DEFAULT_SETTINGS = {
  serverPort: 3920,
  startWithWindows: true,
  minimizeToTray: true,
  closeToTray: true,
  defaultPrinterName: '',
  allowOrigins: ['http://localhost:3000', 'http://127.0.0.1:3000'],
  ui: {
    showRawSection: false,
    previewKind: 'receipt'
  },
  receipt: {
    paperWidth: '80mm',
    copies: 1,
    margin: 'none'
  },
  invoice: {
    pageSize: 'A4',
    copies: 1,
    margin: 'default',
    showLogo: true
  },
  label: {
    size: '100x150mm',
    copies: 1,
    margin: 'none',
    barcodeSymbology: 'code128'
  },
  raw: {
    enabled: false,
    printerName: '',
    networkHost: '',
    networkPort: 9100,
    encoding: 'binary',
    lineEndings: 'lf'
  },
  printerProfiles: {}
};

function getStorePath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function deepMerge(base, patch) {
  if (!patch || typeof patch !== 'object') return base;
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      typeof out[key] === 'object' &&
      out[key] !== null &&
      !Array.isArray(out[key])
    ) {
      out[key] = deepMerge(out[key], value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
}

function loadSettings() {
  try {
    const raw = fs.readFileSync(getStorePath(), 'utf8');
    return deepMerge(cloneDefaults(), JSON.parse(raw));
  } catch {
    return cloneDefaults();
  }
}

function saveSettings(nextSettings) {
  const merged = deepMerge(cloneDefaults(), nextSettings || {});
  fs.mkdirSync(path.dirname(getStorePath()), { recursive: true });
  fs.writeFileSync(getStorePath(), JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}

function savePrinterProfile(printerName, settings) {
  if (!printerName) return null;
  const current = loadSettings();
  current.printerProfiles ||= {};
  current.printerProfiles[printerName] = {
    receipt: settings.receipt,
    invoice: settings.invoice,
    label: settings.label,
    raw: settings.raw,
    savedAt: Date.now()
  };
  return saveSettings(current);
}

function loadPrinterProfile(printerName) {
  if (!printerName) return null;
  const settings = loadSettings();
  return settings.printerProfiles?.[printerName] || null;
}

module.exports = {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  deepMerge,
  getStorePath,
  savePrinterProfile,
  loadPrinterProfile
};
