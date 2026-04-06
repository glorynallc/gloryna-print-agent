function toNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function mmToMicrons(mm) {
  return Math.round(toNumber(mm, 0) * 1000);
}

function parseFlexibleSize(input, fallback = { widthMm: 80, heightMm: null, unitLabel: '80mm' }) {
  // Normalize input: replace × (multiplication sign) and * (asterisk) with x
  const raw = String(input || '').trim().toLowerCase().replace(/[×*]/g, 'x');
  if (!raw) return { ...fallback };

  if (raw === '58mm') return { widthMm: 58, heightMm: null, unitLabel: '58mm' };
  if (raw === '80mm') return { widthMm: 80, heightMm: null, unitLabel: '80mm' };
  if (raw === 'a4') return { widthMm: 210, heightMm: 297, unitLabel: 'A4' };
  if (raw === 'letter') return { widthMm: 216, heightMm: 279, unitLabel: 'Letter' };

  let match = raw.match(/^(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*mm$/i);
  if (match) {
    return {
      widthMm: toNumber(match[1], fallback.widthMm),
      heightMm: toNumber(match[2], fallback.heightMm),
      unitLabel: `${match[1]}x${match[2]}mm`
    };
  }

  match = raw.match(/^(\d+(?:\.\d+)?)\s*mm$/i);
  if (match) {
    return {
      widthMm: toNumber(match[1], fallback.widthMm),
      heightMm: null,
      unitLabel: `${match[1]}mm`
    };
  }

  match = raw.match(/^(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*(in|inch|inches)$/i);
  if (match) {
    return {
      widthMm: Math.round(toNumber(match[1]) * 25.4),
      heightMm: Math.round(toNumber(match[2]) * 25.4),
      unitLabel: `${match[1]}x${match[2]}in`
    };
  }

  match = raw.match(/^(\d+(?:\.\d+)?)\s*(in|inch|inches)$/i);
  if (match) {
    return {
      widthMm: Math.round(toNumber(match[1]) * 25.4),
      heightMm: null,
      unitLabel: `${match[1]}in`
    };
  }

  return { ...fallback };
}

function clampPadding(widthMm, heightMm, requestedPaddingMm = 3) {
  const width = Math.max(20, toNumber(widthMm, 80));
  const height = heightMm ? Math.max(20, toNumber(heightMm, 120)) : null;

  const maxHorizontal = Math.max(2, Math.min(8, Math.floor(width * 0.12)));
  const maxVertical = height ? Math.max(2, Math.min(10, Math.floor(height * 0.1))) : 8;

  const base = Math.max(2, Math.min(toNumber(requestedPaddingMm, 3), Math.min(maxHorizontal, maxVertical)));

  return {
    top: base,
    right: base,
    bottom: base,
    left: base
  };
}

function resolvePrintLayout(settings = {}, mode = 'receipt') {
  const family = String(mode || 'receipt').toLowerCase();

  let size;
  let padding;
  let contentAlign = 'center';

  if (family === 'label') {
    size = parseFlexibleSize(settings?.label?.size, { widthMm: 100, heightMm: 150, unitLabel: '100x150mm' });
    padding = clampPadding(size.widthMm, size.heightMm, 4);
  } else if (family === 'invoice') {
    size = parseFlexibleSize(settings?.invoice?.pageSize, { widthMm: 210, heightMm: 297, unitLabel: 'A4' });
    padding = clampPadding(size.widthMm, size.heightMm, 12);
    contentAlign = 'left';
  } else {
    size = parseFlexibleSize(settings?.receipt?.paperWidth, { widthMm: 80, heightMm: null, unitLabel: '80mm' });
    padding = clampPadding(size.widthMm, size.heightMm, size.widthMm <= 58 ? 2.5 : 3.5);
  }

  const safeWidthMm = Math.max(30, size.widthMm - padding.left - padding.right);
  const safeHeightMm = size.heightMm ? Math.max(20, size.heightMm - padding.top - padding.bottom) : null;

  return {
    mode: family,
    size,
    padding,
    safeWidthMm,
    safeHeightMm,
    contentAlign,
    pageSizeCss: size.heightMm ? `${size.widthMm}mm ${size.heightMm}mm` : `${size.widthMm}mm auto`,
    pageSizeElectron: size.heightMm
      ? { width: mmToMicrons(size.widthMm), height: mmToMicrons(size.heightMm) }
      : { width: mmToMicrons(size.widthMm), height: mmToMicrons(220) },
    wrapperCss: `width:${size.widthMm}mm;box-sizing:border-box;padding:${padding.top}mm ${padding.right}mm ${padding.bottom}mm ${padding.left}mm;margin:0 auto;text-align:${contentAlign};`,
    bodyCss: 'margin:0;padding:0;background:#fff;color:#111827;font-family:Inter,Segoe UI,Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact;'
  };
}

module.exports = {
  parseFlexibleSize,
  resolvePrintLayout,
  mmToMicrons
};
