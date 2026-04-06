const { renderBarcodeDataUrl, renderQrDataUrl } = require('./barcodes');
const { resolvePrintLayout } = require('./layout-engine');

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatCurrency(value, code = '') {
  if (value === null || value === undefined || value === '') return '';
  return `${escapeHtml(code)} ${escapeHtml(String(value))}`.trim();
}

function sharedStyles(layout) {
  return `
    @page { size: ${layout.pageSizeCss}; margin: 0; }
    * { box-sizing: border-box; }
    html, body { 
      ${layout.bodyCss}
      font-family: "Arial", "Helvetica", "Liberation Sans", "FreeSans", sans-serif;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    body { width: ${layout.size.widthMm}mm; }
    .page { ${layout.wrapperCss} }
    .muted { color:#6b7280; }
    .mono { font-family: "Courier New", "Courier", "Liberation Mono", "FreeMono", monospace; }
    
    /* Optimize images for print quality */
    img {
      image-rendering: -webkit-optimize-contrast;
      image-rendering: crisp-edges;
      image-rendering: pixelated;
      -ms-interpolation-mode: nearest-neighbor;
    }
    
    /* Ensure text is crisp and clear */
    div, span, p {
      text-rendering: optimizeLegibility;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }
  `;
}

async function buildReceiptHtml(payload = {}, settings = {}) {
  const layout = resolvePrintLayout(settings, 'receipt');
  const items = Array.isArray(payload.items) ? payload.items : [];
  const totals = Array.isArray(payload.totals) ? payload.totals : [];
  const notes = Array.isArray(payload.notes) ? payload.notes : [];
  const barcodeSymbology = payload.barcodeSymbology || settings?.label?.barcodeSymbology || 'code128';
  const barcodeSrc = payload.barcodeValue
    ? await renderBarcodeDataUrl({ text: payload.barcodeValue, symbology: barcodeSymbology, includetext: true, scale: layout.size.widthMm <= 58 ? 2 : 3, height: layout.size.widthMm <= 58 ? 14 : 18 })
    : '';
  const qrSrc = payload.qrText ? await renderQrDataUrl(payload.qrText, { width: layout.size.widthMm <= 58 ? 112 : 136 }) : '';

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(payload.title || 'Receipt')}</title>
<style>
${sharedStyles(layout)}
.receipt-brand { font-size:${layout.size.widthMm <= 58 ? 15 : 18}px; font-weight:800; letter-spacing:-.02em; }
.receipt-subtitle, .receipt-meta { font-size:${layout.size.widthMm <= 58 ? 10 : 11}px; }
.divider { border-top:1px dashed #9ca3af; margin:7px 0; }
.line-pair { display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin:4px 0; font-size:${layout.size.widthMm <= 58 ? 10.5 : 11.5}px; }
.items-head, .item-row { display:grid; grid-template-columns:minmax(0,1fr) auto auto; gap:8px; align-items:start; }
.items-head { font-size:10px; color:#6b7280; text-transform:uppercase; letter-spacing:.08em; margin-bottom:4px; }
.item-row { padding:4px 0; font-size:${layout.size.widthMm <= 58 ? 10.5 : 11.5}px; }
.item-name { font-weight:700; text-align:left; }
.item-sub { font-size:10px; color:#6b7280; font-weight:500; margin-top:1px; }
.total-row { display:flex; justify-content:space-between; gap:10px; margin:5px 0; font-size:${layout.size.widthMm <= 58 ? 11 : 12}px; }
.total-row strong { font-size:${layout.size.widthMm <= 58 ? 12 : 13}px; }
.code-wrap { display:flex; flex-direction:column; align-items:center; justify-content:center; margin-top:7px; }
img.barcode { max-width:100%; height:auto; object-fit:contain; }
img.qr { width:${layout.size.widthMm <= 58 ? 26 : 30}mm; height:${layout.size.widthMm <= 58 ? 26 : 30}mm; object-fit:contain; }
.notes { font-size:10.5px; color:#374151; text-align:left; line-height:1.45; }
.footer { margin-top:8px; font-size:10px; color:#6b7280; text-align:center; }
</style>
</head>
<body>
  <div class="page">
    <div class="receipt-brand">${escapeHtml(payload.title || 'Gloryna Receipt')}</div>
    ${payload.subtitle ? `<div class="receipt-subtitle muted">${escapeHtml(payload.subtitle)}</div>` : ''}
    ${payload.meta ? `<div class="receipt-meta muted">${escapeHtml(payload.meta)}</div>` : ''}
    <div class="divider"></div>
    ${(payload.headerLines || []).map((line) => `<div class="line-pair"><div>${escapeHtml(line.label || '')}</div><div>${escapeHtml(line.value || '')}</div></div>`).join('')}
    ${items.length ? '<div class="items-head"><div>Item</div><div>Qty</div><div>Total</div></div>' : ''}
    ${items.map((item) => `<div class="item-row"><div class="item-name">${escapeHtml(item.name || '')}${item.subtitle ? `<div class="item-sub">${escapeHtml(item.subtitle)}</div>` : ''}</div><div>${escapeHtml(item.qty || '')}</div><div>${escapeHtml(item.total || '')}</div></div>`).join('')}
    ${totals.length ? '<div class="divider"></div>' : ''}
    ${totals.map((line) => `<div class="total-row"><div>${escapeHtml(line.label || '')}</div><div>${line.strong ? `<strong>${escapeHtml(line.value || '')}</strong>` : escapeHtml(line.value || '')}</div></div>`).join('')}
    ${notes.length ? `<div class="divider"></div><div class="notes">${notes.map((n) => `<div>${escapeHtml(n)}</div>`).join('')}</div>` : ''}
    ${barcodeSrc ? `<div class="code-wrap"><img class="barcode" src="${barcodeSrc}" /></div>` : ''}
    ${qrSrc ? `<div class="code-wrap"><img class="qr" src="${qrSrc}" /></div>` : ''}
    ${payload.footer ? `<div class="footer">${escapeHtml(payload.footer)}</div>` : ''}
  </div>
</body>
</html>`;
}

async function buildLabelHtml(payload = {}, settings = {}) {
  const layout = resolvePrintLayout(settings, 'label');
  const barcodeText = String(payload.barcodeValue || payload.sku || payload.value || '1234567890').trim();
  const barcodeSymbology = payload.barcodeSymbology || settings?.label?.barcodeSymbology || 'code128';
  const barcodeSrc = await renderBarcodeDataUrl({
    text: barcodeText,
    symbology: barcodeSymbology,
    includetext: true,
    scale: layout.size.widthMm <= 60 ? 2 : 3,
    height: layout.size.widthMm <= 60 ? 16 : 24
  });
  const qrSrc = payload.qrText ? await renderQrDataUrl(payload.qrText, { width: Math.max(120, Math.round(layout.safeWidthMm * 2.2)) }) : '';

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(payload.title || 'Label')}</title>
<style>
${sharedStyles(layout)}
body { height:${layout.size.heightMm ? `${layout.size.heightMm}mm` : 'auto'}; }
.page { height:${layout.size.heightMm ? `calc(${layout.size.heightMm}mm)` : 'auto'}; display:flex; align-items:center; justify-content:center; }
.label-card { width:100%; min-height:${layout.safeHeightMm ? `${layout.safeHeightMm}mm` : 'auto'}; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2.5mm; text-align:center; }
.label-title { font-size:${layout.size.widthMm <= 60 ? 13 : 18}px; font-weight:800; letter-spacing:-.02em; }
.label-subtitle { font-size:${layout.size.widthMm <= 60 ? 10 : 12}px; color:#4b5563; }
.label-price { font-size:${layout.size.widthMm <= 60 ? 18 : 28}px; font-weight:800; }
.barcode-shell { width:100%; display:flex; align-items:center; justify-content:center; padding:2mm 0; }
img.barcode { max-width:100%; max-height:${layout.size.heightMm ? Math.max(20, layout.safeHeightMm * 0.38) : 34}mm; object-fit:contain; }
img.qr { width:${Math.max(20, Math.min(32, layout.safeWidthMm * 0.26))}mm; height:${Math.max(20, Math.min(32, layout.safeWidthMm * 0.26))}mm; object-fit:contain; }
.label-meta { font-size:${layout.size.widthMm <= 60 ? 9.5 : 11}px; color:#6b7280; line-height:1.4; word-break:break-word; }
</style>
</head>
<body>
  <div class="page">
    <div class="label-card">
      <div class="label-title">${escapeHtml(payload.title || 'GLORYNA LABEL')}</div>
      ${payload.subtitle ? `<div class="label-subtitle">${escapeHtml(payload.subtitle)}</div>` : ''}
      ${payload.price ? `<div class="label-price">${escapeHtml(payload.price)}</div>` : ''}
      <div class="barcode-shell"><img class="barcode" src="${barcodeSrc}" /></div>
      <div class="label-meta mono">${escapeHtml(barcodeText)}</div>
      ${qrSrc ? `<img class="qr" src="${qrSrc}" />` : ''}
      <div class="label-meta">${escapeHtml(settings?.label?.size || '100x150mm')} • ${escapeHtml(barcodeSymbology.toUpperCase())}</div>
      ${payload.meta ? `<div class="label-meta">${escapeHtml(payload.meta)}</div>` : ''}
    </div>
  </div>
</body>
</html>`;
}

async function buildInvoiceHtml(payload = {}, settings = {}) {
  const layout = resolvePrintLayout(settings, 'invoice');
  const items = Array.isArray(payload.items) ? payload.items : [];
  const totals = Array.isArray(payload.totals) ? payload.totals : [];
  const accent = payload.accentColor || '#0d63f3';
  const barcodeSrc = payload.invoiceNumber
    ? await renderBarcodeDataUrl({ text: payload.invoiceNumber, symbology: 'code128', includetext: true, scale: 2, height: 18 })
    : '';
  const qrSrc = payload.qrText ? await renderQrDataUrl(payload.qrText, { width: 180 }) : '';

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(payload.title || 'Invoice')}</title>
<style>
${sharedStyles(layout)}
body { color:#0f172a; }
.page { padding:${layout.padding.top}mm ${layout.padding.right}mm ${layout.padding.bottom}mm ${layout.padding.left}mm; }
.header { display:flex; justify-content:space-between; align-items:flex-start; gap:20px; margin-bottom:18px; }
.title { font-size:28px; font-weight:800; color:${accent}; letter-spacing:-.03em; }
.subtitle { color:#64748b; margin-top:4px; }
.qr img { width:34mm; height:34mm; }
.grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; margin-bottom:16px; }
.box { border:1px solid #dbe4f0; border-radius:14px; padding:14px; }
.box h3 { margin:0 0 10px; font-size:12px; color:#64748b; text-transform:uppercase; letter-spacing:.08em; }
.table { width:100%; border-collapse:collapse; }
.table th, .table td { padding:10px 8px; border-bottom:1px solid #e6edf5; }
.table th { font-size:11px; color:#64748b; text-transform:uppercase; letter-spacing:.08em; text-align:left; }
.table .num { text-align:right; }
.totals { width:320px; margin-left:auto; margin-top:16px; }
.total-row { display:flex; justify-content:space-between; padding:6px 0; }
.total-row.grand { border-top:2px solid ${accent}; padding-top:10px; margin-top:8px; font-size:18px; font-weight:800; }
.footer { margin-top:18px; display:flex; justify-content:space-between; gap:20px; align-items:flex-end; }
.note { max-width:60%; color:#475569; white-space:pre-wrap; line-height:1.5; }
.barcode { width:220px; height:auto; }
</style>
</head>
<body>
  <div class="page">
    <div class="header">
      <div>
        <div class="title">${escapeHtml(payload.title || 'Invoice')}</div>
        ${payload.subtitle ? `<div class="subtitle">${escapeHtml(payload.subtitle)}</div>` : ''}
      </div>
      <div class="qr">${qrSrc ? `<img src="${qrSrc}" />` : ''}</div>
    </div>
    <div class="grid">
      <div class="box"><h3>From</h3><div>${escapeHtml(payload.from?.name || 'Gloryna LLC')}</div><div>${escapeHtml(payload.from?.address || '')}</div><div>${escapeHtml(payload.from?.phone || '')}</div><div>${escapeHtml(payload.from?.email || '')}</div></div>
      <div class="box"><h3>Invoice details</h3><div><strong>Invoice #:</strong> ${escapeHtml(payload.invoiceNumber || '')}</div><div><strong>Date:</strong> ${escapeHtml(payload.invoiceDate || '')}</div><div><strong>Customer:</strong> ${escapeHtml(payload.billTo?.name || '')}</div><div><strong>Due:</strong> ${escapeHtml(payload.dueDate || '')}</div></div>
    </div>
    <div class="box" style="margin-bottom:16px;"><h3>Bill to</h3><div>${escapeHtml(payload.billTo?.name || '')}</div><div>${escapeHtml(payload.billTo?.address || '')}</div><div>${escapeHtml(payload.billTo?.phone || '')}</div><div>${escapeHtml(payload.billTo?.email || '')}</div></div>
    <table class="table">
      <thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Total</th></tr></thead>
      <tbody>
      ${items.map((item) => `<tr><td>${escapeHtml(item.name || '')}${item.subtitle ? `<div class="subtitle">${escapeHtml(item.subtitle)}</div>` : ''}</td><td class="num">${escapeHtml(item.qty || '')}</td><td class="num">${formatCurrency(item.price, payload.currencyCode)}</td><td class="num">${formatCurrency(item.total, payload.currencyCode)}</td></tr>`).join('')}
      </tbody>
    </table>
    <div class="totals">
      ${totals.map((row) => `<div class="total-row ${row.strong ? 'grand' : ''}"><span>${escapeHtml(row.label || '')}</span><span>${escapeHtml(row.value || '')}</span></div>`).join('')}
    </div>
    <div class="footer">
      <div class="note">${escapeHtml(payload.note || '')}</div>
      <div>${barcodeSrc ? `<img class="barcode" src="${barcodeSrc}" />` : ''}</div>
    </div>
  </div>
</body>
</html>`;
}

async function buildCustomLabelHtml(payload = {}, settings = {}) {
  const design = payload.design || {};
  const itemData = payload.itemData || {};
  const elements = Array.isArray(design.elements) ? design.elements : [];
  
  const labelWidth = design.labelWidth || 60;
  const labelHeight = design.labelHeight || 40;
  
  const barcodeSymbology = payload.barcodeSymbology || settings?.label?.barcodeSymbology || 'code128';
  
  // Generate barcode for barcode elements
  const barcodeElement = elements.find(el => el.type === 'barcode' && el.visible);
  let barcodeSrc = '';
  if (barcodeElement && itemData.barcode) {
    // Priority 1: Use barcodeWidth and barcodeHeight if provided (frontend calculated)
    // Priority 2: Use scale and barcodeHeight if provided (legacy)
    // Priority 3: Calculate from fontSize
    let scale, barcodeHeight, barcodeWidthMm;
    
    if (barcodeElement.barcodeWidth !== undefined && barcodeElement.barcodeHeight !== undefined) {
      // Frontend provided exact dimensions in mm
      barcodeWidthMm = barcodeElement.barcodeWidth;
      barcodeHeight = barcodeElement.barcodeHeight;
      
      // Smart sizing: if barcodeWidth is much smaller than container, 
      // it's likely the barcode should fill the container
      const containerWidth = barcodeElement.width || 60;
      const containerHeight = barcodeElement.height || 40;
      
      // If barcode dimensions are less than 50% of container, use container size
      const shouldFillContainer = (barcodeWidthMm < containerWidth * 0.5) || 
                                   (barcodeHeight < containerHeight * 0.5);
      
      if (shouldFillContainer) {
        // Use container dimensions with small padding
        barcodeWidthMm = containerWidth * 0.95;
        barcodeHeight = containerHeight * 0.8;
      }
      
      // Calculate scale based on barcode length and desired width
      const barcodeLength = itemData.barcode.length;
      const isCode39 = (barcodeSymbology || '').toLowerCase().includes('39');
      const pixelsPerChar = isCode39 ? 13 : 11;
      const baseWidthPx = barcodeLength * pixelsPerChar;
      const desiredWidthPx = barcodeWidthMm * 3.78;
      
      scale = Math.max(0.5, Math.min(5, desiredWidthPx / baseWidthPx));
      
    } else if (barcodeElement.scale !== undefined && barcodeElement.barcodeHeight !== undefined) {
      // Legacy: use provided scale and height
      scale = barcodeElement.scale;
      barcodeHeight = barcodeElement.barcodeHeight;
      
    } else {
      // Calculate from fontSize
      const fontSize = barcodeElement.fontSize || 12;
      scale = Math.max(1, Math.min(5, (fontSize / 12) * 2));
      barcodeHeight = Math.max(10, Math.round((fontSize / 12) * 15));
    }
    
    barcodeSrc = await renderBarcodeDataUrl({
      text: String(itemData.barcode),
      symbology: barcodeSymbology,
      includetext: true,
      scale: scale,
      height: barcodeHeight,
      textsize: barcodeElement.barcodeNumberFontSize || undefined
    });
  }
  
  // Build HTML for each element
  const elementsHtml = elements
    .filter(el => el.visible)
    .map(el => {
      const style = `position: absolute; left: ${el.x}mm; top: ${el.y}mm; width: ${el.width}mm; height: ${el.height}mm; font-size: ${el.fontSize || 12}px;`;
      
      if (el.type === 'company') {
        return `<div style="${style} font-weight: 800; display: flex; align-items: center; justify-content: center; text-align: center; line-height: 1.1;">${escapeHtml(payload.title || 'Company Name')}</div>`;
      }
      
      if (el.type === 'barcode' && barcodeSrc) {
        const barcodeGap = el.barcodeGap || 0;
        // Container fills the full width/height, barcode image scales to fit
        return `<div style="${style} padding-top: ${barcodeGap}mm; overflow: hidden; display: flex; align-items: center; justify-content: center;"><img src="${barcodeSrc}" style="max-width: 100%; max-height: 100%; object-fit: contain;" /></div>`;
      }
      
      if (el.type === 'itemName') {
        return `<div style="${style} font-weight: 700; display: flex; align-items: center; justify-content: center; text-align: center; line-height: 1.1; overflow: hidden;">${escapeHtml(itemData.itemName || payload.subtitle || 'Item Name')}</div>`;
      }
      
      if (el.type === 'price' && payload.price) {
        return `<div style="${style} font-weight: 800; display: flex; align-items: center; justify-content: center; text-align: center;">${escapeHtml(payload.price)}</div>`;
      }
      
      if (el.type === 'text' && el.text) {
        return `<div style="${style} display: flex; align-items: center; justify-content: center; text-align: center;">${escapeHtml(el.text)}</div>`;
      }
      
      return '';
    })
    .filter(html => html)
    .join('\n');
  
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(payload.title || 'Custom Label')}</title>
<style>
@page { size: ${labelWidth}mm ${labelHeight}mm; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }

/* Professional fonts for printing */
html, body { 
  margin: 0; 
  padding: 0; 
  /* Use system fonts optimized for printing and clarity */
  font-family: "Arial", "Helvetica", "Liberation Sans", "FreeSans", sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

body { 
  width: ${labelWidth}mm; 
  height: ${labelHeight}mm; 
  position: relative;
  overflow: hidden;
  background: white;
}

.label-container {
  width: ${labelWidth}mm;
  height: ${labelHeight}mm;
  position: relative;
  background: white;
}

/* Optimize barcode image rendering for print quality */
img {
  image-rendering: -webkit-optimize-contrast;
  image-rendering: crisp-edges;
  image-rendering: pixelated;
  -ms-interpolation-mode: nearest-neighbor;
}

/* Ensure text is crisp and clear for printing */
div {
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
</style>
</head>
<body>
  <div class="label-container">
    ${elementsHtml}
  </div>
</body>
</html>`;
}

module.exports = { buildReceiptHtml, buildLabelHtml, buildInvoiceHtml, buildCustomLabelHtml, escapeHtml };
