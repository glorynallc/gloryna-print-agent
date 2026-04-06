const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('printAgent', {
  getState: () => ipcRenderer.invoke('state:get'),
  saveSettings: (patch) => ipcRenderer.invoke('settings:save', patch),
  openLogsFolder: () => ipcRenderer.invoke('logs:open-folder'),
  openExternal: (url) => ipcRenderer.invoke('external:open', url),
  listPrinters: () => ipcRenderer.invoke('printers:list'),
  analyzePrinters: () => ipcRenderer.invoke('printers:analyze'),
  getPrinterCapabilities: (printerName) => ipcRenderer.invoke('printer:get-capabilities', printerName),
  autoConfigurePrinter: (printerName) => ipcRenderer.invoke('printer:auto-configure', printerName),
  savePrinterProfile: (printerName, settings) => ipcRenderer.invoke('printer:save-profile', printerName, settings),
  loadPrinterProfile: (printerName) => ipcRenderer.invoke('printer:load-profile', printerName),
  hideToTray: () => ipcRenderer.invoke('window:hide'),
  printTest: (kind) => ipcRenderer.invoke('print:test', kind),
  printTestZpl: () => ipcRenderer.invoke('print:test-zpl'),
  onState: (cb) => ipcRenderer.on('state:changed', (_, state) => cb(state))
});
