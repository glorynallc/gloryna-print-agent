const PRINTER_PATTERNS = {
  thermal58: {
    keywords: ['58mm', '58 mm', 'rp58', 'xp-58', '58 thermal'],
    defaultSettings: {
      receipt: { paperWidth: '58mm', copies: 1, margin: 'none' },
      invoice: { pageSize: '58mm', copies: 1, margin: 'none' },
      label: { size: '50x25mm', copies: 1, margin: 'none', barcodeSymbology: 'code128' }
    }
  },
  thermal: {
    keywords: ['thermal', 'receipt', 'pos', 'tm-', 'rp-', 'tsp', 'star', 'epson tm', 'xprinter', 'bixolon', 'citizen ct', 'rongta', 'vkp', 'posiflex', 'snbc', 'sewoo', 'metapace'],
    defaultSettings: {
      receipt: { paperWidth: '80mm', copies: 1, margin: 'none' },
      invoice: { pageSize: '80mm', copies: 1, margin: 'none' },
      label: { size: '50x25mm', copies: 1, margin: 'none', barcodeSymbology: 'code128' }
    }
  },
  labelPrinter: {
    keywords: ['zebra', 'zpl', 'label', 'barcode', 'gk420', 'zd', 'zt', 'gc420', 'godex', 'tsc', 'argox', 'datamax', 'sato', 'cab', 'intermec', 'avery dennison', 'primera', 'pc42', 'pm43', 'px4', 'pd45', 'honeywell pc', 'honeywell pm', 'honeywell px', 'honeywell pd'],
    defaultSettings: {
      receipt: { paperWidth: '80mm', copies: 1, margin: 'none' },
      invoice: { pageSize: 'A4', copies: 1, margin: 'default' },
      label: { size: '100x150mm', copies: 1, margin: 'none', barcodeSymbology: 'code128' }
    }
  },
  a4Printer: {
    keywords: ['laserjet', 'laser', 'canon', 'brother', 'samsung', 'xerox', 'kyocera', 'ricoh', 'lexmark', 'dell', 'ecotank', 'oki', 'fujitsu', 'pantum', 'konica', 'sharp', 'toshiba', 'office'],
    defaultSettings: {
      receipt: { paperWidth: '80mm', copies: 1, margin: 'default' },
      invoice: { pageSize: 'A4', copies: 1, margin: 'default' },
      label: { size: 'A4', copies: 1, margin: 'default', barcodeSymbology: 'code128' }
    }
  },
  letterPrinter: {
    keywords: ['letter', 'us letter'],
    defaultSettings: {
      receipt: { paperWidth: '80mm', copies: 1, margin: 'default' },
      invoice: { pageSize: 'Letter', copies: 1, margin: 'default' },
      label: { size: 'Letter', copies: 1, margin: 'default', barcodeSymbology: 'code128' }
    }
  }
};

function detectPrinterType(printerName = '', printerOptions = {}) {
  if (!printerName) {
    return {
      type: 'unknown',
      confidence: 'low',
      detectedBy: 'empty name',
      suggestedSettings: PRINTER_PATTERNS.a4Printer.defaultSettings
    };
  }

  const nameLower = printerName.toLowerCase();

  if (nameLower.includes('pc42') || nameLower.includes('zebra') || nameLower.includes('barcode') || nameLower.includes('label')) {
    return {
      type: 'labelPrinter',
      confidence: 'high',
      detectedBy: 'strong label model match',
      suggestedSettings: PRINTER_PATTERNS.labelPrinter.defaultSettings
    };
  }

  if (nameLower.includes('58')) {
    return {
      type: 'thermal58',
      confidence: 'high',
      detectedBy: '58mm match',
      suggestedSettings: PRINTER_PATTERNS.thermal58.defaultSettings
    };
  }

  for (const [type, config] of Object.entries(PRINTER_PATTERNS)) {
    for (const keyword of config.keywords) {
      if (nameLower.includes(keyword.toLowerCase())) {
        return {
          type,
          confidence: 'high',
          detectedBy: keyword,
          suggestedSettings: config.defaultSettings
        };
      }
    }
  }

  if (printerOptions?.paperSizes && Array.isArray(printerOptions.paperSizes)) {
    const sizes = printerOptions.paperSizes.map((size) => String(size).toLowerCase());
    if (sizes.some((s) => s.includes('100') && s.includes('150'))) {
      return {
        type: 'labelPrinter',
        confidence: 'medium',
        detectedBy: 'paper size analysis',
        suggestedSettings: PRINTER_PATTERNS.labelPrinter.defaultSettings
      };
    }
    if (sizes.some((s) => s.includes('80'))) {
      return {
        type: 'thermal',
        confidence: 'medium',
        detectedBy: 'paper size analysis',
        suggestedSettings: PRINTER_PATTERNS.thermal.defaultSettings
      };
    }
    if (sizes.some((s) => s.includes('58'))) {
      return {
        type: 'thermal58',
        confidence: 'medium',
        detectedBy: 'paper size analysis',
        suggestedSettings: PRINTER_PATTERNS.thermal58.defaultSettings
      };
    }
  }

  return {
    type: 'unknown',
    confidence: 'low',
    detectedBy: 'default',
    suggestedSettings: PRINTER_PATTERNS.a4Printer.defaultSettings
  };
}

function getPrinterDescription(type) {
  const descriptions = {
    thermal58: 'Thermal receipt printer (58mm)',
    thermal: 'Thermal receipt printer (80mm)',
    labelPrinter: 'Barcode / label printer',
    a4Printer: 'Standard A4 office printer',
    letterPrinter: 'Standard Letter office printer',
    unknown: 'General printer'
  };
  return descriptions[type] || descriptions.unknown;
}

function getPrinterIcon(type) {
  const icons = {
    thermal58: '🧾',
    thermal: '🧾',
    labelPrinter: '🏷️',
    a4Printer: '🖨️',
    letterPrinter: '🖨️',
    unknown: '🖨️'
  };
  return icons[type] || icons.unknown;
}

function getPrinterCapabilities(printer) {
  if (!printer) return null;
  const detection = detectPrinterType(printer.name, printer.options);
  return {
    name: printer.name,
    displayName: printer.displayName || printer.name,
    isDefault: !!printer.isDefault,
    detectedType: detection.type,
    confidence: detection.confidence,
    detectedBy: detection.detectedBy,
    suggestedSettings: detection.suggestedSettings,
    description: getPrinterDescription(detection.type),
    icon: getPrinterIcon(detection.type)
  };
}

function autoConfigurePrinter(printer, currentSettings = {}) {
  const capabilities = getPrinterCapabilities(printer);
  if (!capabilities?.suggestedSettings) return currentSettings;
  return {
    ...currentSettings,
    receipt: { ...(currentSettings.receipt || {}), ...capabilities.suggestedSettings.receipt },
    invoice: { ...(currentSettings.invoice || {}), ...capabilities.suggestedSettings.invoice },
    label: { ...(currentSettings.label || {}), ...capabilities.suggestedSettings.label }
  };
}

function analyzePrinterList(printers = []) {
  return printers.map((printer) => getPrinterCapabilities(printer));
}

module.exports = {
  PRINTER_PATTERNS,
  detectPrinterType,
  getPrinterCapabilities,
  autoConfigurePrinter,
  analyzePrinterList,
  getPrinterDescription,
  getPrinterIcon
};
