const { BrowserWindow } = require('electron');
const { parseFlexibleSize, mmToMicrons } = require('./layout-engine');

function normalizePageSize(pageSize) {
  const raw = String(pageSize || '').trim();
  if (!raw) return undefined;
  if (raw === 'A4' || raw === 'Letter') return raw;
  const size = parseFlexibleSize(raw, { widthMm: 80, heightMm: null, unitLabel: '80mm' });
  return {
    width: mmToMicrons(size.widthMm),
    height: mmToMicrons(size.heightMm || 220)
  };
}

async function printHtml({ html, printerName, options = {} }) {
  return new Promise((resolve, reject) => {
    const printWindow = new BrowserWindow({
      show: false,
      frame: false,
      backgroundColor: '#ffffff',
      webPreferences: { sandbox: true, backgroundThrottling: false }
    });

    const cleanup = () => {
      if (!printWindow.isDestroyed()) {
        printWindow.close();
      }
    };

    printWindow.webContents.on('did-finish-load', () => {
      printWindow.webContents.print({
        silent: true,
        printBackground: true,
        deviceName: printerName || undefined,
        copies: Number(options.copies || 1),
        landscape: Boolean(options.landscape),
        margins: { marginType: options.margin || 'none' },
        pageSize: normalizePageSize(options.pageSize),
      }, (success, reason) => {
        cleanup();
        if (!success) return reject(new Error(reason || 'Unknown print failure'));
        resolve({ ok: true });
      });
    });

    printWindow.webContents.on('did-fail-load', (_, code, description) => {
      cleanup();
      reject(new Error(`Failed to load printable HTML: ${code} ${description}`));
    });

    printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  });
}

module.exports = { printHtml, normalizePageSize };
