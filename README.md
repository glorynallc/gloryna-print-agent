# Gloryna Print Agent v0.2

Windows local print agent for:
- Silent receipt printing
- Invoice printing
- Barcode label printing
- RAW ESC/POS
- ZPL direct
- Tray startup / auto-run with Windows
- Direct localhost integration with Next.js

## What is included
- Electron desktop app
- Light dashboard UI
- Local API on `127.0.0.1:3920`
- Windows installer config via electron-builder (NSIS)
- Portable build target
- Local barcode and QR generation using `bwip-js` and `qrcode`
- RAW printing to:
  - installed Windows printers via Winspool / PowerShell bridge
  - network printers over TCP port 9100

## Endpoints
- `GET /health`
- `GET /printers`
- `GET /settings`
- `POST /settings`
- `POST /print/receipt`
- `POST /print/invoice`
- `POST /print/label`
- `POST /print/raw`
- `POST /print/escpos`
- `POST /print/zpl`
- `POST /test/receipt`

## Install for development
```bash
npm install
npm run start
```

## Build Windows installer
Run this on a Windows machine:
```bash
npm install
npm run dist
```

Expected output:
- `dist/Gloryna-Print-Agent-Setup-0.2.0.exe`
- `dist/Gloryna-Print-Agent-Portable-0.2.0.exe`

## Auto-start with Windows
This is controlled from the app UI using **Start with Windows**. The app uses Electron login-item settings, so after installation and first launch, it can start automatically and stay in the tray after restart.

## Notes about RAW printing
### Installed Windows USB printers
For RAW printing to installed printers, the app sends bytes directly through the Windows print spooler using a PowerShell + Winspool bridge. This is for local Windows usage only.

### Network printers
For ZPL or other raw jobs over network, set:
- host: printer IP
- port: usually `9100`

## Next.js example
See `examples/nextjs-client.ts`

Typical usage:
```ts
await printReceipt({
  title: 'Gloryna Valet',
  subtitle: 'Parking receipt',
  items: [
    { name: 'Vehicle', qty: '1', total: 'ABC-123' }
  ],
  totals: [
    { label: 'Status', value: 'Checked In', strong: true }
  ],
  footer: 'Thank you'
});
```

## Important practical note
- HTML-based printing is the best path for most installed Windows receipt, invoice, and barcode printers.
- RAW ESC/POS and ZPL are included, but exact device behavior can still vary by printer firmware and driver.
- For some USB thermal printers, installed-driver HTML printing will be more reliable than direct raw mode.
