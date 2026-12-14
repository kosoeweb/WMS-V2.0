/* === START OF js/core/utils.js (ကုတ်အစ) === */
export const Utils = {
  today() {
    return new Date().toISOString().split('T')[0];
  },

  nowStr() {
    return new Date().toLocaleString('en-GB');
  },

  nl2br(str) {
    return String(str || '').replace(/\n/g, '<br>');
  },

  toast(msg, type = 'success') {
    const colors = {
      success: 'bg-emerald-600',
      error: 'bg-rose-600',
      warning: 'bg-amber-600',
      info: 'bg-blue-600'
    };
    const el = document.createElement('div');
    el.className = `${colors[type] || colors.success} text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 transition-all duration-300`;
    el.innerHTML = `<i class="fa-solid ${type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check'}"></i><span>${msg}</span>`;
    let box = document.getElementById('toast-container');
    if (!box) {
      box = document.createElement('div');
      box.id = 'toast-container';
      box.className = 'fixed bottom-5 right-5 z-[9999] flex flex-col gap-2';
      document.body.appendChild(box);
    }
    box.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, 3200);
  },

  openModal(title, bodyHTML, size = 'lg') {
    const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' };
    let modal = document.getElementById('app-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'app-modal';
      document.body.appendChild(modal);
    }
    modal.className = 'fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-3 overflow-y-auto';
    modal.innerHTML = `
      <div id="modal-box" class="bg-white rounded-2xl shadow-xl border w-full ${widths[size] || widths.lg} overflow-hidden my-auto">
        <div class="px-5 py-3.5 bg-slate-50 border-b flex justify-between items-center">
          <h3 class="font-bold text-sm text-slate-800">${title}</h3>
          <button type="button" id="modal-close-btn" class="text-slate-400 hover:text-rose-600 text-lg leading-none">&times;</button>
        </div>
        <div class="p-5 max-h-[82vh] overflow-y-auto">${bodyHTML}</div>
      </div>
    `;
    document.getElementById('modal-close-btn').onclick = () => this.closeModal();
  },

  closeModal() {
    const modal = document.getElementById('app-modal');
    if (modal) modal.remove();
  },

  compressImage(file, maxWidth = 720, quality = 0.78) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let w = img.width, h = img.height;
          if (w > maxWidth) {
            h = Math.round((h * maxWidth) / w);
            w = maxWidth;
          }
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = reject;
        img.src = e.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  },

  enableTableSort(container = document) {
    container.querySelectorAll('table').forEach(table => {
      const headers = table.querySelectorAll('thead th');
      headers.forEach((th, colIdx) => {
        if (th.innerText.trim() === '' || th.innerText.toLowerCase().includes('action') || th.innerText.toLowerCase().includes('photo')) return;
        th.setAttribute('data-sortable', '1');
        th.setAttribute('data-sort', 'asc');
        th.title = 'Click to sort';
        th.onclick = () => {
          const tbody = table.querySelector('tbody');
          if (!tbody) return;
          const rows = Array.from(tbody.querySelectorAll('tr'));
          const asc = th.getAttribute('data-sort') === 'asc';
          th.setAttribute('data-sort', asc ? 'desc' : 'asc');
          rows.sort((a, b) => {
            const av = a.children[colIdx]?.innerText.trim() || '';
            const bv = b.children[colIdx]?.innerText.trim() || '';
            const an = Number(av.replace(/,/g, ''));
            const bn = Number(bv.replace(/,/g, ''));
            if (!isNaN(an) && !isNaN(bn) && av !== '' && bv !== '') {
              return asc ? an - bn : bn - an;
            }
            return asc ? av.localeCompare(bv) : bv.localeCompare(av);
          });
          rows.forEach(r => tbody.appendChild(r));
        };
      });
    });
  },

  applyBrandIdentity(s) {
    if (!s) return;
    document.querySelectorAll('[data-brand-name]').forEach(el => {
      if (s.companyName) el.textContent = s.companyName;
    });
    document.querySelectorAll('[data-brand-logo]').forEach(el => {
      if (s.logoUrl) {
        el.src = s.logoUrl;
        el.classList.remove('hidden');
      }
    });
  },

  // Supports 'a4_modern', 'thermal' (80mm), and 'waybill' (DHL-Style Waybill)
  printDocument({ title, docNo, date, statusBadge, partyTitle, partyName, partyMeta, bodyHTML, totalsHTML, settings, forceLayout = null }) {
    const s = settings || {};
    const pc = s.printConfig || {};
    const layout = forceLayout || pc.layout || 'a4_modern';
    const accent = pc.accentColor || '#0f172a';
    const fontSize = pc.fontSize || 12;
    const linePx = pc.headerLinePx ?? 2;
    const sigGap = pc.signatureGapPx ?? 64;
    const lhMode = pc.letterheadMode || 'standard';

    let contentHTML = '';

    if (layout === 'thermal') {
      contentHTML = `
        <div class="print-thermal">
          <div style="text-align:center;border-bottom:1px dashed #334155;padding-bottom:6px;margin-bottom:6px;">
            ${pc.showLogo !== false && s.logoUrl ? `<img src="${s.logoUrl}" style="max-height:42px;margin:0 auto 4px;display:block;">` : ''}
            <div style="font-weight:800;font-size:13px;">${s.companyName || 'Warehouse Management'}</div>
            ${s.phone ? `<div style="font-size:10px;">Tel: ${s.phone}</div>` : ''}
          </div>
          <div style="font-size:11px;margin-bottom:6px;">
            <div><strong>${title}</strong></div>
            <div>No: <strong>${docNo}</strong></div>
            <div>Date: ${date}</div>
            ${partyName ? `<div>${partyTitle || 'Ref'}: ${partyName}</div>` : ''}
          </div>
          ${bodyHTML}
          <div style="margin-top:8px;text-align:right;font-weight:700;">${totalsHTML || ''}</div>
          ${pc.footerNote ? `<div style="margin-top:10px;text-align:center;font-size:10px;border-top:1px dashed #64748b;padding-top:4px;">${this.nl2br(pc.footerNote)}</div>` : ''}
        </div>
      `;
    } else if (layout === 'waybill') {
      contentHTML = `
        <div class="dhl-waybill">
          <div class="dhl-header">
            <div style="display:flex;align-items:center;gap:10px;">
              ${s.logoUrl ? `<img src="${s.logoUrl}" style="height:40px;background:#fff;padding:2px;border-radius:4px;">` : ''}
              <div>
                <div style="font-size:16px;font-weight:900;letter-spacing:0.5px;">${s.companyName || 'LOGISTICS DISPATCH'}</div>
                <div style="font-size:10px;font-weight:700;">WAREHOUSE DISPATCH &amp; TRANSFER WAYBILL</div>
              </div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:14px;font-weight:900;">${title}</div>
              <div style="font-size:11px;font-weight:700;">${date}</div>
            </div>
          </div>

          <div class="dhl-grid-2">
            <div class="dhl-cell">
              <div style="font-size:9px;font-weight:800;text-transform:uppercase;color:#475569;">FROM (ORIGIN / ISSUER)</div>
              <div style="font-weight:800;font-size:12px;margin-top:2px;">${s.companyName || 'Main Warehouse'}</div>
              <div style="font-size:10px;color:#334155;">${this.nl2br(s.address || '')}</div>
              <div style="font-size:10px;color:#334155;">${[s.phone, s.email].filter(Boolean).join(' • ')}</div>
            </div>
            <div class="dhl-cell">
              <div style="font-size:9px;font-weight:800;text-transform:uppercase;color:#475569;">${partyTitle || 'TO / DESTINATION / REFERENCE'}</div>
              <div style="font-weight:800;font-size:12px;margin-top:2px;">${partyName || '-'}</div>
              <div style="font-size:10px;color:#334155;">${partyMeta || ''}</div>
              ${statusBadge ? `<div style="margin-top:4px;"><span style="background:#0f172a;color:#ffcc00;padding:2px 8px;font-weight:800;font-size:10px;border-radius:3px;">${statusBadge}</span></div>` : ''}
            </div>
          </div>

          <div class="dhl-barcode-band">
            <svg id="waybill-barcode"></svg>
            <div style="font-family:monospace;font-weight:800;font-size:12px;margin-top:2px;">${docNo}</div>
          </div>

          <div style="padding:8px;">
            ${bodyHTML.replace('<table>', '<table class="dhl-table">')}
            <div style="margin-top:8px;text-align:right;font-size:12px;">${totalsHTML || ''}</div>
          </div>

          <div class="dhl-grid-2" style="border-top:1.5px solid #0f172a;border-bottom:none;">
            <div class="dhl-cell" style="padding-top:28px;"><strong>Dispatched By (Sign &amp; Date):</strong></div>
            <div class="dhl-cell" style="padding-top:28px;"><strong>Received By (Sign &amp; Stamp):</strong></div>
          </div>
        </div>
      `;
    } else {
      // Standard Enterprise A4 Document
      let headerBlock = '';
      if (lhMode === 'preprinted') {
        headerBlock = `<div style="height:${pc.letterheadBlankTopMm ?? 35}mm;"></div>`;
      } else if (lhMode === 'banner' && pc.letterheadBannerUrl) {
        headerBlock = `<div style="text-align:center;margin-bottom:8px;"><img src="${pc.letterheadBannerUrl}" style="max-height:${pc.letterheadBannerHeightMm ?? 32}mm;max-width:100%;object-fit:contain;"></div>`;
      } else {
        headerBlock = `
          <div style="display:flex;align-items:center;justify-content:${pc.logoAlign === 'center' ? 'center' : 'space-between'};gap:16px;margin-bottom:8px;">
            <div style="display:flex;align-items:center;gap:12px;">
              ${pc.showLogo !== false && s.logoUrl ? `<img src="${s.logoUrl}" class="print-logo" style="max-height:${pc.logoHeight || 54}px;">` : ''}
              <div>
                <div style="font-size:18px;font-weight:800;color:${accent};">${s.companyName || 'Warehouse Management System'}</div>
                ${pc.showCompanyAddress !== false && s.address ? `<div style="font-size:11px;color:#475569;">${this.nl2br(s.address)}</div>` : ''}
                ${pc.showCompanyContact !== false ? `<div style="font-size:11px;color:#475569;">${[s.phone, s.email].filter(Boolean).join(' • ')}</div>` : ''}
                ${pc.showTaxId !== false && s.taxId ? `<div style="font-size:11px;color:#475569;">Reg/Tax ID: ${s.taxId}</div>` : ''}
              </div>
            </div>
          </div>
        `;
      }

      contentHTML = `
        <div class="print-a4">
          ${headerBlock}
          ${linePx > 0 ? `<div style="border-bottom:${linePx}px solid ${accent};margin:8px 0 14px;"></div>` : ''}
          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px;">
            <div>
              <div style="font-size:16px;font-weight:800;color:${accent};">${title}</div>
              ${partyName ? `<div style="margin-top:4px;"><strong>${partyTitle || 'Details'}:</strong> ${partyName}</div>` : ''}
              ${partyMeta ? `<div style="font-size:11px;color:#475569;">${partyMeta}</div>` : ''}
            </div>
            <div style="text-align:right;">
              <div><strong>Doc No:</strong> ${docNo}</div>
              <div><strong>Date:</strong> ${date}</div>
              ${statusBadge ? `<div style="margin-top:4px;"><span style="background:${accent};color:#fff;padding:2px 8px;border-radius:4px;font-size:10px;font-weight:700;">${statusBadge}</span></div>` : ''}
            </div>
          </div>
          ${pc.headerNote ? `<div style="margin-bottom:8px;font-size:11px;color:#334155;">${this.nl2br(pc.headerNote)}</div>` : ''}
          ${bodyHTML}
          <div style="margin-top:14px;text-align:right;">${totalsHTML || ''}</div>
          ${pc.termsText ? `<div style="margin-top:14px;padding-top:8px;border-top:1px dashed #cbd5e1;font-size:10px;color:#475569;"><strong>Terms:</strong><br>${this.nl2br(pc.termsText)}</div>` : ''}
          ${pc.showSignatures !== false ? `
            <div style="display:flex;justify-content:space-between;margin-top:${sigGap}px;text-align:center;font-size:11px;">
              <div style="width:30%;border-top:1px solid #334155;padding-top:4px;">Prepared By</div>
              <div style="width:30%;border-top:1px solid #334155;padding-top:4px;">Checked By</div>
              <div style="width:30%;border-top:1px solid #334155;padding-top:4px;">Approved / Received By</div>
            </div>
          ` : ''}
          ${pc.footerNote ? `<div style="margin-top:16px;text-align:center;font-size:10px;color:#64748b;">${this.nl2br(pc.footerNote)}</div>` : ''}
        </div>
      `;
    }

    const win = window.open('', '_blank', 'width=950,height=720');
    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>${title} - ${docNo}</title>
        <link rel="stylesheet" href="css/style.css">
        <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"><\/script>
        <style>
          @page {
            size: ${layout === 'thermal' ? '80mm auto' : (pc.paperSize === 'Custom' ? `${pc.customPaperWidthMm || 210}mm ${pc.customPaperHeightMm || 297}mm` : (pc.paperSize || 'A4'))};
            margin: ${layout === 'thermal' ? '2mm' : `${pc.marginTopMm ?? 8}mm ${pc.marginRightMm ?? 8}mm ${pc.marginBottomMm ?? 8}mm ${pc.marginLeftMm ?? 8}mm`};
          }
          body { font-size: ${fontSize}px; background: #fff !important; }
        </style>
      </head>
      <body class="print-only">
        ${contentHTML}
        <script>
          window.onload = () => {
            if (document.getElementById('waybill-barcode') && window.JsBarcode) {
              try {
                JsBarcode('#waybill-barcode', '${String(docNo).replace(/'/g, '')}', {
                  format: 'CODE128', width: 2, height: 55, displayValue: false, margin: 0
                });
              } catch (e) {}
            }
            setTimeout(() => window.print(), 250);
          };
        <\/script>
      </body>
      </html>
    `);
    win.document.close();
  }
};
/* === END OF js/core/utils.js (ကုတ်အဆုံး) === */
