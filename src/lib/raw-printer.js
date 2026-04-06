const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');

function normalizeLineEndings(input, lineEndings = 'lf') {
  const normalized = String(input).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (lineEndings === 'crlf') return normalized.replace(/\n/g, '\r\n');
  if (lineEndings === 'cr') return normalized.replace(/\n/g, '\r');
  return normalized;
}

function toBuffer(payload, encoding = 'binary', lineEndings = 'lf') {
  if (Buffer.isBuffer(payload)) return payload;
  if (typeof payload !== 'string') {
    return Buffer.from(JSON.stringify(payload), 'utf8');
  }

  if (encoding === 'base64') return Buffer.from(payload, 'base64');
  if (encoding === 'hex') return Buffer.from(payload.replace(/\s+/g, ''), 'hex');
  if (encoding === 'utf8') return Buffer.from(normalizeLineEndings(payload, lineEndings), 'utf8');
  return Buffer.from(payload, 'binary');
}

function sendToTcp({ host, port = 9100, data, timeoutMs = 5000 }) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    socket.setTimeout(timeoutMs);
    socket.once('error', reject);
    socket.once('timeout', () => {
      socket.destroy();
      reject(new Error('Raw TCP printer timed out'));
    });
    socket.connect(port, host, () => {
      socket.write(data, (error) => {
        if (error) return reject(error);
        socket.end();
        resolve({ ok: true, mode: 'tcp', host, port });
      });
    });
  });
}

function buildPowerShellRawScript(filePath, printerName) {
  const safePrinter = printerName.replace(/'/g, "''");
  const safeFile = filePath.replace(/'/g, "''");
  return [
    "$ErrorActionPreference = 'Stop'",
    "Add-Type -TypeDefinition @\"",
    "using System;",
    "using System.Runtime.InteropServices;",
    "public class RawPrinterHelper {",
    "  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]",
    "  public class DOCINFO {",
    "    [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;",
    "    [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;",
    "    [MarshalAs(UnmanagedType.LPWStr)] public string pDataType;",
    "  }",
    "  [DllImport(\"winspool.drv\", EntryPoint=\"OpenPrinterW\", SetLastError=true, CharSet=CharSet.Unicode)]",
    "  public static extern bool OpenPrinter(string src, out IntPtr hPrinter, IntPtr pd);",
    "  [DllImport(\"winspool.drv\", SetLastError=true)] public static extern bool ClosePrinter(IntPtr hPrinter);",
    "  [DllImport(\"winspool.drv\", SetLastError=true, CharSet=CharSet.Unicode)]",
    "  public static extern bool StartDocPrinter(IntPtr hPrinter, int level, [In] DOCINFO di);",
    "  [DllImport(\"winspool.drv\", SetLastError=true)] public static extern bool EndDocPrinter(IntPtr hPrinter);",
    "  [DllImport(\"winspool.drv\", SetLastError=true)] public static extern bool StartPagePrinter(IntPtr hPrinter);",
    "  [DllImport(\"winspool.drv\", SetLastError=true)] public static extern bool EndPagePrinter(IntPtr hPrinter);",
    "  [DllImport(\"winspool.drv\", SetLastError=true)]",
    "  public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, int dwCount, out int dwWritten);",
    "  public static bool SendBytesToPrinter(string printerName, byte[] bytes) {",
    "    IntPtr hPrinter;",
    "    DOCINFO di = new DOCINFO();",
    "    di.pDocName = \"Gloryna RAW Job\";",
    "    di.pDataType = \"RAW\";",
    "    if (!OpenPrinter(printerName, out hPrinter, IntPtr.Zero)) return false;",
    "    try {",
    "      if (!StartDocPrinter(hPrinter, 1, di)) return false;",
    "      try {",
    "        if (!StartPagePrinter(hPrinter)) return false;",
    "        IntPtr pUnmanagedBytes = Marshal.AllocCoTaskMem(bytes.Length);",
    "        try {",
    "          Marshal.Copy(bytes, 0, pUnmanagedBytes, bytes.Length);",
    "          int written;",
    "          return WritePrinter(hPrinter, pUnmanagedBytes, bytes.Length, out written) && written == bytes.Length;",
    "        } finally { Marshal.FreeCoTaskMem(pUnmanagedBytes); EndPagePrinter(hPrinter); }",
    "      } finally { EndDocPrinter(hPrinter); }",
    "    } finally { ClosePrinter(hPrinter); }",
    "  }",
    "}",
    "\"@",
    `$bytes = [System.IO.File]::ReadAllBytes('${safeFile}')`,
    `$ok = [RawPrinterHelper]::SendBytesToPrinter('${safePrinter}', $bytes)`,
    "if (-not $ok) { throw 'Failed to send RAW data to printer.' }"
  ].join('\n');
}

function sendToWindowsPrinter({ printerName, data }) {
  return new Promise((resolve, reject) => {
    if (process.platform !== 'win32') {
      reject(new Error('Windows RAW printing is only supported on Windows.'));
      return;
    }
    if (!printerName) {
      reject(new Error('printerName is required for installed-printer RAW printing.'));
      return;
    }

    const tempFile = path.join(os.tmpdir(), `gpa-raw-${Date.now()}.bin`);
    fs.writeFileSync(tempFile, data);
    const script = buildPowerShellRawScript(tempFile, printerName);
    const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', script], {
      windowsHide: true
    });

    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    child.on('close', (code) => {
      try { fs.unlinkSync(tempFile); } catch {}
      if (code === 0) return resolve({ ok: true, mode: 'windows-raw', printerName });
      reject(new Error(stderr.trim() || `PowerShell RAW printing failed with exit code ${code}`));
    });
  });
}

async function sendRaw({ payload, encoding = 'binary', lineEndings = 'lf', printerName, host, port }) {
  const data = toBuffer(payload, encoding, lineEndings);
  if (host) return sendToTcp({ host, port, data });
  return sendToWindowsPrinter({ printerName, data });
}

module.exports = { sendRaw, toBuffer, normalizeLineEndings };
