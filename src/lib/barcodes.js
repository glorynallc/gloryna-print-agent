const bwipjs = require('bwip-js');
const QRCode = require('qrcode');

const BWIP_MAP = {
  code128: 'code128',
  code39: 'code39',
  ean13: 'ean13',
  ean8: 'ean8',
  upca: 'upca',
  qrcode: 'qrcode'
};

async function renderBarcodeDataUrl({ text, symbology = 'code128', scale = 3, height = 18, includetext = true, textsize = undefined, width = undefined }) {
  if (!text) return '';
  const bcid = BWIP_MAP[symbology] || 'code128';
  const options = {
    bcid,
    text: String(text),
    scale,
    height,
    includetext,
    textxalign: 'center',
    backgroundcolor: 'FFFFFF'
  };
  
  // Add textsize if provided
  if (textsize !== undefined) {
    options.textsize = textsize;
  }
  
  // Add width (bar width) if provided
  if (width !== undefined) {
    options.width = width;
  }
  
  const png = await bwipjs.toBuffer(options);
  return `data:image/png;base64,${png.toString('base64')}`;
}

async function renderQrDataUrl(text, options = {}) {
  if (!text) return '';
  return QRCode.toDataURL(String(text), {
    margin: 1,
    width: options.width || 180,
    errorCorrectionLevel: 'M'
  });
}

module.exports = { renderBarcodeDataUrl, renderQrDataUrl };
