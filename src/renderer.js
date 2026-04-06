const els = {
  statusDot: document.getElementById('statusDot'),
  statusTitle: document.getElementById('statusTitle'),
  statusSub: document.getElementById('statusSub'),
  defaultPrinter: document.getElementById('defaultPrinter'),
  serverPort: document.getElementById('serverPort'),
  receiptPaperWidth: document.getElementById('receiptPaperWidth'),
  receiptPaperCustom: document.getElementById('receiptPaperCustom'),
  labelSize: document.getElementById('labelSize'),
  labelSizeCustom: document.getElementById('labelSizeCustom'),
  invoicePageSize: document.getElementById('invoicePageSize'),
  invoicePageCustom: document.getElementById('invoicePageCustom'),
  barcodeSymbology: document.getElementById('barcodeSymbology'),
  startWithWindows: document.getElementById('startWithWindows'),
  minimizeToTray: document.getElementById('minimizeToTray'),
  closeToTray: document.getElementById('closeToTray'),
  allowOrigins: document.getElementById('allowOrigins'),
  rawEnabled: document.getElementById('rawEnabled'),
  rawPanel: document.getElementById('rawPanel'),
  rawPrinterName: document.getElementById('rawPrinterName'),
  rawNetworkHost: document.getElementById('rawNetworkHost'),
  rawNetworkPort: document.getElementById('rawNetworkPort'),
  rawEncoding: document.getElementById('rawEncoding'),
  rawLineEndings: document.getElementById('rawLineEndings'),
  saveBtn: document.getElementById('saveBtn'),
  testReceiptBtn: document.getElementById('testReceiptBtn'),
  testZplBtn: document.getElementById('testZplBtn'),
  logsBtn: document.getElementById('logsBtn'),
  hideBtn: document.getElementById('hideBtn'),
  reloadPrintersBtn: document.getElementById('reloadPrintersBtn'),
  resetToDefaultsBtn: document.getElementById('resetToDefaultsBtn'),
  refreshPreviewBtn: document.getElementById('refreshPreviewBtn'),
  apiUrl: document.getElementById('apiUrl'),
  apiUrlBox: document.getElementById('apiUrlBox'),
  selectedPrinterText: document.getElementById('selectedPrinterText'),
  logs: document.getElementById('logs'),
  printerHint: document.getElementById('printerHint'),
  previewFrame: document.getElementById('previewFrame'),
  previewButtons: Array.from(document.querySelectorAll('[data-preview-kind]')),
  companyModal: document.getElementById('companyModal'),
  modalScrim: document.getElementById('modalScrim'),
  closeModal: document.getElementById('closeModal'),
  companyFrame: document.getElementById('companyFrame')
};

let currentState = null;
let printerCapabilities = {};
let currentPreviewKind = 'receipt';
let lastPrinterName = '';
let previewTimer;

function prettyType(type) {
  const map = {
    thermal58: '58mm thermal receipt printer',
    thermal: '80mm thermal receipt printer',
    labelPrinter: 'barcode / label printer',
    a4Printer: 'A4 office printer',
    letterPrinter: 'Letter office printer',
    unknown: 'general printer'
  };
  return map[type] || map.unknown;
}

function toggleCustomInput(selectEl, inputEl) {
  inputEl.style.display = selectEl.value === 'custom' ? 'block' : 'none';
}

function fillSelectOrCustom(selectEl, inputEl, value, presets) {
  if (presets.includes(value)) {
    selectEl.value = value;
    inputEl.value = '';
    inputEl.style.display = 'none';
  } else {
    selectEl.value = 'custom';
    inputEl.value = value || '';
    inputEl.style.display = 'block';
  }
}

function addUiLog(message, level = 'info') {
  const row = document.createElement('div');
  row.className = 'log-item';
  row.innerHTML = `
    <div>${new Date().toLocaleString()}</div>
    <div class="log-level ${level}">${String(level).toUpperCase()}</div>
    <div>${message}</div>
  `;
  els.logs.prepend(row);
}

function renderLogs(logs = []) {
  els.logs.innerHTML = '';
  for (const item of logs.slice().reverse()) {
    const row = document.createElement('div');
    row.className = 'log-item';
    row.innerHTML = `
      <div>${new Date(item.ts).toLocaleString()}</div>
      <div class="log-level ${item.level}">${item.level}</div>
      <div>${item.message}</div>
    `;
    els.logs.appendChild(row);
  }
}

async function renderPrinters(printers = [], selectedName = '') {
  els.defaultPrinter.innerHTML = '';
  const systemOption = document.createElement('option');
  systemOption.value = '';
  systemOption.textContent = 'System default printer';
  els.defaultPrinter.appendChild(systemOption);

  const analyzed = await window.printAgent.analyzePrinters();
  printerCapabilities = {};

  for (const printer of printers) {
    const analysis = analyzed.find((item) => item.name === printer.name);
    const option = document.createElement('option');
    option.value = printer.name;

    if (analysis) {
      printerCapabilities[printer.name] = analysis;
      option.textContent = `${analysis.icon} ${printer.name} · ${analysis.description}`;
    } else {
      option.textContent = printer.name;
    }

    if (printer.name === selectedName) option.selected = true;
    els.defaultPrinter.appendChild(option);
  }
}

function collectForm() {
  const receiptPaper = els.receiptPaperWidth.value === 'custom' ? els.receiptPaperCustom.value.trim() : els.receiptPaperWidth.value;
  const labelSize = els.labelSize.value === 'custom' ? els.labelSizeCustom.value.trim() : els.labelSize.value;
  const invoicePage = els.invoicePageSize.value === 'custom' ? els.invoicePageCustom.value.trim() : els.invoicePageSize.value;

  return {
    ...currentState.settings,
    serverPort: Number(els.serverPort.value || 3920),
    defaultPrinterName: els.defaultPrinter.value,
    startWithWindows: els.startWithWindows.checked,
    minimizeToTray: els.minimizeToTray.checked,
    closeToTray: els.closeToTray.checked,
    allowOrigins: els.allowOrigins.value.split('\n').map((v) => v.trim()).filter(Boolean),
    ui: {
      ...(currentState.settings.ui || {}),
      showRawSection: els.rawEnabled.checked,
      previewKind: currentPreviewKind
    },
    receipt: { ...(currentState.settings.receipt || {}), paperWidth: receiptPaper },
    invoice: { ...(currentState.settings.invoice || {}), pageSize: invoicePage },
    label: { ...(currentState.settings.label || {}), size: labelSize, barcodeSymbology: els.barcodeSymbology.value },
    raw: {
      ...(currentState.settings.raw || {}),
      enabled: els.rawEnabled.checked,
      printerName: els.rawPrinterName.value.trim(),
      networkHost: els.rawNetworkHost.value.trim(),
      networkPort: Number(els.rawNetworkPort.value || 9100),
      encoding: els.rawEncoding.value,
      lineEndings: els.rawLineEndings.value
    }
  };
}

function updatePreviewButtons() {
  els.previewButtons.forEach((button) => {
    button.classList.toggle('active', button.dataset.previewKind === currentPreviewKind);
  });
}

function updateRawVisibility(enabled) {
  els.rawPanel.classList.toggle('hidden', !enabled);
}

function getPrinterHint(printerName) {
  const caps = printerCapabilities[printerName];
  if (!printerName) return 'Choose a printer to apply smart defaults.';
  if (!caps) return `Selected printer: ${printerName}`;
  return `${caps.icon} ${printerName} looks like a ${prettyType(caps.detectedType)}. Smart defaults and previews are optimized for it.`;
}

async function renderState(state) {
  currentState = state;
  currentPreviewKind = state.settings.ui?.previewKind || currentPreviewKind || 'receipt';

  await renderPrinters(state.printers, state.settings.defaultPrinterName);

  els.serverPort.value = state.settings.serverPort;
  fillSelectOrCustom(els.receiptPaperWidth, els.receiptPaperCustom, state.settings.receipt.paperWidth, ['58mm', '80mm']);
  fillSelectOrCustom(els.invoicePageSize, els.invoicePageCustom, state.settings.invoice.pageSize, ['A4', 'Letter', '80mm']);
  fillSelectOrCustom(els.labelSize, els.labelSizeCustom, state.settings.label.size, ['100x150mm', '100x100mm', '50x25mm', 'A4', 'Letter']);

  els.barcodeSymbology.value = state.settings.label.barcodeSymbology || 'code128';
  els.startWithWindows.checked = !!state.settings.startWithWindows;
  els.minimizeToTray.checked = !!state.settings.minimizeToTray;
  els.closeToTray.checked = !!state.settings.closeToTray;
  els.allowOrigins.value = (state.settings.allowOrigins || []).join('\n');

  els.rawEnabled.checked = !!(state.settings.ui?.showRawSection || state.settings.raw?.enabled);
  els.rawPrinterName.value = state.settings.raw.printerName || '';
  els.rawNetworkHost.value = state.settings.raw.networkHost || '';
  els.rawNetworkPort.value = state.settings.raw.networkPort || 9100;
  els.rawEncoding.value = state.settings.raw.encoding || 'binary';
  els.rawLineEndings.value = state.settings.raw.lineEndings || 'lf';

  const apiUrl = `http://127.0.0.1:${state.settings.serverPort}`;
  els.apiUrl.textContent = apiUrl;
  els.companyFrame.src = apiUrl;
  const selectedPrinterName = state.settings.defaultPrinterName || 'System default printer';
  const printerInfo = printerCapabilities[state.settings.defaultPrinterName];
  els.selectedPrinterText.textContent = printerInfo
    ? `${printerInfo.icon} ${selectedPrinterName} • ${printerInfo.description}`
    : selectedPrinterName;
  els.printerHint.textContent = getPrinterHint(state.settings.defaultPrinterName);

  renderLogs(state.logs);
  updatePreviewButtons();
  updateRawVisibility(els.rawEnabled.checked);
  renderStatus(state);
  renderPreview();

  if (!lastPrinterName && state.settings.defaultPrinterName) {
    lastPrinterName = state.settings.defaultPrinterName;
  }
}

function renderStatus(state) {
  if (state.server.running) {
    els.statusDot.className = 'dot online';
    els.statusTitle.textContent = 'Agent is online';
    els.statusSub.textContent = `Listening on port ${state.settings.serverPort}`;
  } else {
    els.statusDot.className = 'dot offline';
    els.statusTitle.textContent = 'Agent is offline';
    els.statusSub.textContent = state.server.error || 'Local API is not running';
  }
}

async function applyPrinterSettings(printerName, { forceDefaults = false } = {}) {
  const baseState = await window.printAgent.getState();
  let updated;

  if (!forceDefaults) {
    const profile = await window.printAgent.loadPrinterProfile(printerName);
    if (profile) {
      updated = await window.printAgent.saveSettings({
        ...baseState.settings,
        defaultPrinterName: printerName,
        receipt: profile.receipt || baseState.settings.receipt,
        invoice: profile.invoice || baseState.settings.invoice,
        label: profile.label || baseState.settings.label,
        raw: profile.raw || baseState.settings.raw,
        ui: { ...(baseState.settings.ui || {}), previewKind: currentPreviewKind }
      });
      addUiLog(`Loaded saved profile for ${printerName}.`, 'success');
      await renderState(updated);
      return updated;
    }
  }

  const autoConfigured = await window.printAgent.autoConfigurePrinter(printerName);
  if (autoConfigured) {
    updated = await window.printAgent.saveSettings({
      ...autoConfigured.settings,
      defaultPrinterName: printerName,
      ui: { ...(autoConfigured.settings.ui || {}), previewKind: currentPreviewKind }
    });
    addUiLog(`Applied smart defaults for ${printerName}.`, 'info');
    await renderState(updated);
    return updated;
  }

  return baseState;
}

async function saveCurrentPrinterProfile() {
  if (!currentState?.settings?.defaultPrinterName) return;
  const form = collectForm();
  await window.printAgent.savePrinterProfile(form.defaultPrinterName, {
    receipt: form.receipt,
    invoice: form.invoice,
    label: form.label,
    raw: form.raw
  });
}

function renderPreview() {
  if (!currentState) return;
  const port = currentState.settings.serverPort || 3920;
  els.previewFrame.src = `http://127.0.0.1:${port}/preview/${currentPreviewKind}?t=${Date.now()}`;
}

function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(async () => {
    if (!currentState) return;
    const saved = await window.printAgent.saveSettings(collectForm());
    await renderState(saved);
  }, 220);
}

async function boot() {
  const state = await window.printAgent.getState();
  await renderState(state);
  const printerName = state.settings.defaultPrinterName;
  if (printerName) {
    await applyPrinterSettings(printerName, { forceDefaults: false });
    lastPrinterName = printerName;
  }
}

els.receiptPaperWidth.addEventListener('change', () => { toggleCustomInput(els.receiptPaperWidth, els.receiptPaperCustom); schedulePreview(); });
els.labelSize.addEventListener('change', () => { toggleCustomInput(els.labelSize, els.labelSizeCustom); schedulePreview(); });
els.invoicePageSize.addEventListener('change', () => { toggleCustomInput(els.invoicePageSize, els.invoicePageCustom); schedulePreview(); });
[els.receiptPaperCustom, els.labelSizeCustom, els.invoicePageCustom, els.serverPort, els.rawPrinterName, els.rawNetworkHost, els.rawNetworkPort, els.allowOrigins]
  .forEach((el) => el.addEventListener('input', schedulePreview));
[els.barcodeSymbology, els.rawEncoding, els.rawLineEndings, els.startWithWindows, els.minimizeToTray, els.closeToTray, els.rawEnabled]
  .forEach((el) => el.addEventListener('change', schedulePreview));

els.previewButtons.forEach((button) => {
  button.addEventListener('click', async () => {
    currentPreviewKind = button.dataset.previewKind;
    updatePreviewButtons();
    if (currentState) {
      const saved = await window.printAgent.saveSettings({ ...collectForm(), ui: { ...(collectForm().ui || {}), previewKind: currentPreviewKind } });
      await renderState(saved);
    }
  });
});

els.saveBtn.addEventListener('click', async () => {
  const updated = await window.printAgent.saveSettings(collectForm());
  await renderState(updated);
  await saveCurrentPrinterProfile();
  addUiLog('Current printer profile saved.', 'success');
});

els.reloadPrintersBtn.addEventListener('click', async () => {
  const state = await window.printAgent.getState();
  await renderState(state);
  addUiLog('Printer list reloaded.', 'info');
});

els.resetToDefaultsBtn.addEventListener('click', async () => {
  const printerName = els.defaultPrinter.value || currentState?.settings?.defaultPrinterName;
  if (!printerName) return;
  await applyPrinterSettings(printerName, { forceDefaults: true });
});

els.defaultPrinter.addEventListener('change', async (e) => {
  const printerName = e.target.value;
  if (!printerName || printerName === lastPrinterName) return;
  await saveCurrentPrinterProfile();
  await applyPrinterSettings(printerName, { forceDefaults: false });
  lastPrinterName = printerName;
});

els.refreshPreviewBtn.addEventListener('click', async () => {
  const saved = await window.printAgent.saveSettings(collectForm());
  await renderState(saved);
  addUiLog('Preview refreshed.', 'info');
});

els.testReceiptBtn.addEventListener('click', async () => {
  const saved = await window.printAgent.saveSettings(collectForm());
  await renderState(saved);
  await saveCurrentPrinterProfile();
  const result = await window.printAgent.printTest(currentPreviewKind);
  if (result?.ok) addUiLog(`Printed ${currentPreviewKind} preview.`, 'success');
  else addUiLog(result?.error || `Failed to print ${currentPreviewKind} preview.`, 'error');
});

els.testZplBtn.addEventListener('click', async () => {
  const saved = await window.printAgent.saveSettings(collectForm());
  await renderState(saved);
  const result = await window.printAgent.printTestZpl();
  if (result?.ok) addUiLog('Test ZPL sent.', 'success');
  else addUiLog(result?.error || 'Failed to send ZPL.', 'error');
});

els.logsBtn.addEventListener('click', async () => window.printAgent.openLogsFolder());
els.hideBtn.addEventListener('click', async () => window.printAgent.hideToTray());
els.rawEnabled.addEventListener('change', () => updateRawVisibility(els.rawEnabled.checked));

function openCompanyModal() {
  els.companyModal.classList.remove('hidden');
}
function closeCompanyModal() {
  els.companyModal.classList.add('hidden');
}

els.apiUrlBox.addEventListener('click', openCompanyModal);
els.closeModal.addEventListener('click', closeCompanyModal);
els.modalScrim.addEventListener('click', closeCompanyModal);

window.printAgent.onState(async (state) => {
  await renderState(state);
});

boot();
