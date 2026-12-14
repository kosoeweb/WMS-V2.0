import { Utils } from './utils.js';

export const BarcodeTool = {
  PAPER_PRESETS: [
    { id: 'A4_3X8', name: 'A4 Sheet — 3 × 8 Labels (70 × 35 mm)', w: 210, h: 297, cols: 3, lw: 64, lh: 34, gx: 3, gy: 2, mt: 8, ml: 6 },
    { id: 'THERMAL_50X30', name: 'Thermal Roll — 50 × 30 mm (1 Col)', w: 50, h: 30, cols: 1, lw: 48, lh: 28, gx: 0, gy: 0, mt: 1, ml: 1 },
    { id: 'THERMAL_2COL', name: 'Thermal Roll — 2 Cols (40 × 25 mm)', w: 84, h: 25, cols: 2, lw: 40, lh: 24, gx: 2, gy: 0, mt: 0.5, ml: 1 },
    { id: 'CUSTOM', name: 'Custom Size (mm)', w: 210, h: 297, cols: 3, lw: 50, lh: 30, gx: 2, gy: 2, mt: 5, ml: 5 }
  ],

  defaultConfig(cfg = {}) {
    return {
      paperPreset: 'A4_3X8',
      paperWidthMm: 210,
      paperHeightMm: 297,
      labelWidthMm: 64,
      labelHeightMm: 34,
      columns: 3,
      gapXMm: 3,
      gapYMm: 2,
      pageMarginTopMm: 8,
      pageMarginLeftMm: 6,
      barcodeFormat: 'CODE128',
      barWidth: 1.4,
      barcodeHeightPx: 34,
      fontSizePx: 10,
      showCompany: true,
      showName: true,
      showBarcodeText: true,
      showSku: true,
      showQR: true,
      showBorder: true,
      ...cfg
    };
  },

  printLabels(itemsOrItem, copies = 1, companyName = 'SmartWMS', rawCfg = {}) {
    const cfg = this.defaultConfig(rawCfg);
    const list = Array.isArray(itemsOrItem) ? itemsOrItem : [itemsOrItem];
    const expanded = [];
    list.forEach(item => {
      for (let i = 0; i < copies; i++) expanded.push(item);
    });

    const baseUrl = window.location.href.substring(0, window.location.href.lastIndexOf('/'));
    const win = window.open('', '_blank', 'width=900,height=700');

    const labelsHTML = expanded.map((item, idx) => {
      const codeVal = item.barcode || item.code || item.sku || 'ITEM-001';
      const checkerUrl = `${baseUrl}/checker.html?item=${encodeURIComponent(item.code || codeVal)}`;
      const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&margin=2&data=${encodeURIComponent(checkerUrl)}`;
      return `
        <div class="label-box">
          ${cfg.showCompany ? `<div class="co-title">${companyName}</div>` : ''}
          ${cfg.showName ? `<div class="item-name">${item.name || ''}</div>` : ''}
          <div style="display:flex;align-items:center;justify-content:center;gap:4px;margin:2px 0;">
            <svg id="bc-${idx}"></svg>
            ${cfg.showQR !== false ? `<img src="${qrImg}" style="width:${Math.min(44, cfg.barcodeHeightPx + 8)}px;height:${Math.min(44, cfg.barcodeHeightPx + 8)}px;">` : ''}
          </div>
          <div class="meta-line">
            ${cfg.showSku ? `<span>${item.code || item.sku || ''}</span>` : ''}
            ${item.size ? `<span>• ${item.size}</span>` : ''}
          </div>
        </div>
      `;
    }).join('');

    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Barcode & QR Labels</title>
        <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"><\/script>
        <style>
          @page { size: ${cfg.paperWidthMm}mm ${cfg.paperHeightMm}mm; margin: ${cfg.pageMarginTopMm}mm 0 0 ${cfg.pageMarginLeftMm}mm; }
          body { margin: 0; font-family: sans-serif; }
          .grid {
            display: grid;
            grid-template-columns: repeat(${cfg.columns}, ${cfg.labelWidthMm}mm);
            column-gap: ${cfg.gapXMm}mm;
            row-gap: ${cfg.gapYMm}mm;
          }
          .label-box {
            width: ${cfg.labelWidthMm}mm;
            height: ${cfg.labelHeightMm}mm;
            box-sizing: border-box;
            padding: 1.5mm;
            border: ${cfg.showBorder ? '1px dashed #94a3b8' : 'none'};
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            text-align: center;
            overflow: hidden;
            page-break-inside: avoid;
          }
          .co-title { font-size: ${Math.max(7, cfg.fontSizePx - 2)}px; font-weight: 700; color: #334155; }
          .item-name { font-size: ${cfg.fontSizePx}px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
          .meta-line { font-size: ${Math.max(7, cfg.fontSizePx - 1)}px; font-weight: 600; color: #1e293b; }
        </style>
      </head>
      <body>
        <div class="grid">${labelsHTML}</div>
        <script>
          window.onload = () => {
            const items = ${JSON.stringify(expanded)};
            items.forEach((it, idx) => {
              const val = String(it.barcode || it.code || it.sku || '0000');
              try {
                JsBarcode('#bc-' + idx, val, {
                  format: '${cfg.barcodeFormat}',
                  width: ${cfg.barWidth},
                  height: ${cfg.barcodeHeightPx},
                  displayValue: ${cfg.showBarcodeText},
                  fontSize: ${cfg.fontSizePx},
                  margin: 0
                });
              } catch (e) {}
            });
            setTimeout(() => window.print(), 400);
          };
        <\/script>
      </body>
      </html>
    `);
    win.document.close();
  },

  openScanner(onScanSuccess) {
    Utils.openModal('<i class="fa-solid fa-camera text-blue-600 mr-1.5"></i> Scan QR Code or Barcode', `
      <div class="space-y-3 text-center">
        <div id="qr-reader" class="w-full max-w-sm mx-auto rounded-xl overflow-hidden border"></div>
        <p class="text-xs text-slate-500">Point your camera at the Item QR Code or Barcode label.</p>
      </div>
    `, 'sm');

    if (!window.Html5Qrcode) {
      Utils.toast('Scanner library loading, please try again', 'warning');
      return;
    }

    const html5QrCode = new window.Html5Qrcode('qr-reader');
    const stopAndClose = async (decoded) => {
      try { await html5QrCode.stop(); } catch (_) {}
      Utils.closeModal();
      if (decoded) {
        // Extract ?item=CODE if a full checker URL was scanned
        let code = decoded.trim();
        if (code.includes('item=')) {
          try {
            const u = new URL(code);
            code = u.searchParams.get('item') || code;
          } catch (_) {
            code = code.split('item=')[1].split('&')[0];
          }
        }
        onScanSuccess(decodeURIComponent(code));
      }
    };

    document.getElementById('modal-close-btn').onclick = () => stopAndClose(null);

    html5QrCode.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 240, height: 240 } },
      (decodedText) => stopAndClose(decodedText),
      () => {}
    ).catch(err => {
      Utils.toast('Camera access denied or unavailable: ' + err, 'error');
    });
  }
};