/* === START OF js/modules/reports.js (ကုတ်အစ) === */
import { DB } from '../core/db.js';
import { Utils } from '../core/utils.js';
import { ExcelTool } from '../core/excel.js';

function isDateInRange(dateStr, fromISO, toISO) {
  if (!fromISO && !toISO) return true;
  const clean = String(dateStr || '').split(',')[0].split(' ')[0].trim();
  const parts = clean.split('/');
  if (parts.length !== 3) return true;
  const rowISO = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
  if (fromISO && rowISO < fromISO) return false;
  if (toISO && rowISO > toISO) return false;
  return true;
}

export async function renderReports(container, tab = 'summary') {
  const [items, txns, settingsList] = await Promise.all([
    DB.getAll('items'),
    DB.getAll('transactions'),
    DB.getAll('settings')
  ]);
  const s = settingsList[0] || {};
  const activeItems = items.filter(i => i.status !== 'Inactive');
  const itemMap = new Map(activeItems.map(i => [i.code.toUpperCase(), i]));

  container.innerHTML = `
    <div class="card p-2 mb-4 flex gap-1.5 overflow-x-auto">
      <button data-rtab="summary" class="tab-btn ${tab === 'summary' ? 'active' : ''}"><i class="fa-solid fa-boxes-stacked"></i> Stock Balance Summary</button>
      <button data-rtab="loc_matrix" class="tab-btn ${tab === 'loc_matrix' ? 'active' : ''}"><i class="fa-solid fa-warehouse"></i> Location Valuation &amp; Stock</button>
      <button data-rtab="cat_summary" class="tab-btn ${tab === 'cat_summary' ? 'active' : ''}"><i class="fa-solid fa-sitemap"></i> Category Stock Breakdown</button>
      <button data-rtab="item_detail" class="tab-btn ${tab === 'item_detail' ? 'active' : ''}"><i class="fa-solid fa-magnifying-glass-chart"></i> Item Card &amp; Specs</button>
      <button data-rtab="ledger" class="tab-btn ${tab === 'ledger' ? 'active' : ''}"><i class="fa-solid fa-list-check"></i> Transaction Ledger</button>
      <button data-rtab="movement" class="tab-btn ${tab === 'movement' ? 'active' : ''}"><i class="fa-solid fa-arrows-rotate"></i> Movement &amp; Slow-Moving</button>
    </div>
    <div id="report-panel"></div>
  `;

  container.querySelectorAll('[data-rtab]').forEach(b => {
    b.onclick = () => renderReports(container, b.dataset.rtab);
  });

  const panel = document.getElementById('report-panel');

  // 1. STOCK BALANCE SUMMARY
  if (tab === 'summary') {
    const locNames = [...new Set(txns.map(t => t.location).filter(Boolean))].sort();
    const sumMap = {};
    txns.forEach(t => {
      const code = String(t.item || '').toUpperCase();
      if (!itemMap.has(code)) return;
      const key = `${code}|||${t.location}`;
      if (!sumMap[key]) sumMap[key] = { code, location: t.location, bal: 0, lastIn: '-' };
      const qty = Number(t.qty) || 0;
      if (t.type === 'IN') { sumMap[key].bal += qty; sumMap[key].lastIn = t.date_str; }
      else if (t.type === 'OUT') { sumMap[key].bal -= qty; }
    });

    const rows = Object.values(sumMap).filter(r => r.bal !== 0).map(r => {
      const it = itemMap.get(r.code);
      return {
        ...r,
        name: it?.name || r.code,
        cat: [it?.cat, it?.subcat, it?.childcat].filter(Boolean).join(' › ') || '-',
        photoUrl: it?.photoUrl || '',
        minStock: Number(it?.minStock) || 0
      };
    });

    panel.innerHTML = `
      <div class="card p-4 space-y-3">
        <div class="flex flex-wrap gap-2 justify-between items-center">
          <div class="flex flex-wrap gap-2">
            <input id="rs-q" class="input-field text-xs w-52" placeholder="Search Item Code / Name...">
            <select id="rs-loc" class="input-field text-xs w-52">
              <option value="">All Locations</option>
              ${locNames.map(l => `<option value="${l}">${l}</option>`).join('')}
            </select>
            <label class="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 bg-amber-50 border border-amber-200 rounded-lg cursor-pointer">
              <input type="checkbox" id="rs-low"> Low Stock Only
            </label>
          </div>
          <div class="flex gap-2">
            <button id="rs-print" class="btn-secondary text-xs"><i class="fa-solid fa-print"></i> Print A4</button>
            <button id="rs-exp" class="btn-primary text-xs"><i class="fa-solid fa-file-excel"></i> Export Excel</button>
          </div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left">
            <thead class="bg-slate-800 text-white">
              <tr><th class="p-2.5">Photo</th><th class="p-2.5">Item Code</th><th class="p-2.5">Item Name</th><th class="p-2.5">Category</th><th class="p-2.5">Location</th><th class="p-2.5 text-right">Balance</th><th class="p-2.5">Latest IN</th></tr>
            </thead>
            <tbody id="rs-tbody" class="divide-y"></tbody>
          </table>
        </div>
      </div>
    `;

    let currentFiltered = [];
    const draw = () => {
      const q = document.getElementById('rs-q').value.toLowerCase();
      const loc = document.getElementById('rs-loc').value;
      const lowOnly = document.getElementById('rs-low').checked;

      currentFiltered = rows.filter(r => {
        if (loc && r.location !== loc) return false;
        if (lowOnly && !(r.minStock > 0 && r.bal <= r.minStock)) return false;
        if (q && !`${r.code} ${r.name} ${r.cat}`.toLowerCase().includes(q)) return false;
        return true;
      }).sort((a, b) => a.code.localeCompare(b.code));

      document.getElementById('rs-tbody').innerHTML = currentFiltered.length ? currentFiltered.map(r => `
        <tr class="hover:bg-slate-50">
          <td class="p-2.5">${r.photoUrl ? `<img src="${r.photoUrl}" class="prod-thumb">` : '-'}</td>
          <td class="p-2.5 font-mono font-bold text-blue-700">${r.code}</td>
          <td class="p-2.5 font-semibold">${r.name}</td>
          <td class="p-2.5 text-slate-500">${r.cat}</td>
          <td class="p-2.5">${r.location}</td>
          <td class="p-2.5 text-right font-extrabold ${r.bal > 0 ? 'text-emerald-600' : 'text-rose-600'}">${r.bal}</td>
          <td class="p-2.5 text-slate-400">${r.lastIn}</td>
        </tr>
      `).join('') : `<tr><td colspan="7" class="p-6 text-center text-slate-400">No matching stock balances.</td></tr>`;
    };

    ['rs-q', 'rs-loc', 'rs-low'].forEach(id => document.getElementById(id).oninput = draw);
    document.getElementById('rs-exp').onclick = () => ExcelTool.exportJSON(
      currentFiltered.map(({ photoUrl, ...rest }) => rest),
      `Stock_Balance_Summary_${Utils.today()}.xlsx`,
      'StockSummary'
    );
    document.getElementById('rs-print').onclick = () => Utils.printDocument({
      title: 'STOCK BALANCE SUMMARY REPORT',
      docNo: `RPT-${Utils.today()}`,
      date: Utils.nowStr(),
      forceLayout: 'a4_modern',
      bodyHTML: `<table><thead><tr><th>Code</th><th>Item Name</th><th>Location</th><th style="text-align:right;">Balance</th><th>Latest IN</th></tr></thead><tbody>${currentFiltered.map(r => `<tr><td>${r.code}</td><td>${r.name}</td><td>${r.location}</td><td style="text-align:right;font-weight:700;">${r.bal}</td><td>${r.lastIn}</td></tr>`).join('')}</tbody></table>`,
      settings: s
    });
    draw();
  }

  // 2. LOCATION STOCK SUMMARY
  else if (tab === 'loc_matrix') {
    const locStats = {};
    txns.forEach(t => {
      const code = String(t.item || '').toUpperCase();
      if (!itemMap.has(code)) return;
      const loc = t.location || 'Unassigned';
      if (!locStats[loc]) locStats[loc] = { location: loc, skus: new Set(), totalIn: 0, totalOut: 0, netBalance: 0 };
      const q = Number(t.qty) || 0;
      locStats[loc].skus.add(code);
      if (t.type === 'IN') { locStats[loc].totalIn += q; locStats[loc].netBalance += q; }
      else if (t.type === 'OUT') { locStats[loc].totalOut += q; locStats[loc].netBalance -= q; }
    });

    const list = Object.values(locStats).map(x => ({
      Location: x.location,
      ActiveSKUs: x.skus.size,
      TotalIN: x.totalIn,
      TotalOUT: x.totalOut,
      CurrentBalance: x.netBalance
    }));

    panel.innerHTML = `
      <div class="card p-4 space-y-3">
        <div class="flex justify-between items-center">
          <h3 class="font-bold text-sm">Warehouse / Location Stock Summary</h3>
          <button id="rloc-exp" class="btn-primary text-xs"><i class="fa-solid fa-file-excel"></i> Export Excel</button>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left">
            <thead class="bg-slate-800 text-white">
              <tr><th class="p-2.5">Location Path</th><th class="p-2.5 text-right">Distinct SKUs</th><th class="p-2.5 text-right">Total IN</th><th class="p-2.5 text-right">Total OUT</th><th class="p-2.5 text-right">Current Stock</th></tr>
            </thead>
            <tbody class="divide-y">
              ${list.map(r => `
                <tr class="hover:bg-slate-50">
                  <td class="p-2.5 font-bold text-blue-800">${r.Location}</td>
                  <td class="p-2.5 text-right font-semibold">${r.ActiveSKUs}</td>
                  <td class="p-2.5 text-right text-emerald-600 font-bold">+${r.TotalIN}</td>
                  <td class="p-2.5 text-right text-rose-600 font-bold">-${r.TotalOUT}</td>
                  <td class="p-2.5 text-right font-extrabold text-slate-900">${r.CurrentBalance}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
    document.getElementById('rloc-exp').onclick = () => ExcelTool.exportJSON(list, `Location_Stock_Summary_${Utils.today()}.xlsx`, 'Locations');
  }

  // 3. CATEGORY STOCK BREAKDOWN
  else if (tab === 'cat_summary') {
    const catStats = {};
    txns.forEach(t => {
      const code = String(t.item || '').toUpperCase();
      const it = itemMap.get(code);
      if (!it) return;
      const catKey = [it.cat, it.subcat, it.childcat].filter(Boolean).join(' › ') || 'Uncategorized';
      if (!catStats[catKey]) catStats[catKey] = { CategoryPath: catKey, skus: new Set(), TotalIN: 0, TotalOUT: 0, CurrentStock: 0 };
      const q = Number(t.qty) || 0;
      catStats[catKey].skus.add(code);
      if (t.type === 'IN') { catStats[catKey].TotalIN += q; catStats[catKey].CurrentStock += q; }
      else if (t.type === 'OUT') { catStats[catKey].TotalOUT += q; catStats[catKey].CurrentStock -= q; }
    });

    const list = Object.values(catStats).map(x => ({
      CategoryPath: x.CategoryPath,
      SKUCount: x.skus.size,
      TotalIN: x.TotalIN,
      TotalOUT: x.TotalOUT,
      CurrentStock: x.CurrentStock
    }));

    panel.innerHTML = `
      <div class="card p-4 space-y-3">
        <div class="flex justify-between items-center">
          <h3 class="font-bold text-sm">3-Layer Category Stock Breakdown</h3>
          <button id="rcat-exp" class="btn-primary text-xs"><i class="fa-solid fa-file-excel"></i> Export Excel</button>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left">
            <thead class="bg-slate-800 text-white">
              <tr><th class="p-2.5">Category Path</th><th class="p-2.5 text-right">SKU Count</th><th class="p-2.5 text-right">Total IN</th><th class="p-2.5 text-right">Total OUT</th><th class="p-2.5 text-right">Current Stock</th></tr>
            </thead>
            <tbody class="divide-y">
              ${list.map(r => `
                <tr class="hover:bg-slate-50">
                  <td class="p-2.5 font-bold">${r.CategoryPath}</td>
                  <td class="p-2.5 text-right">${r.SKUCount}</td>
                  <td class="p-2.5 text-right text-emerald-600 font-bold">+${r.TotalIN}</td>
                  <td class="p-2.5 text-right text-rose-600 font-bold">-${r.TotalOUT}</td>
                  <td class="p-2.5 text-right font-extrabold">${r.CurrentStock}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
    document.getElementById('rcat-exp').onclick = () => ExcelTool.exportJSON(list, `Category_Stock_Breakdown_${Utils.today()}.xlsx`, 'Categories');
  }

  // 4. ITEM CARD & SPECS BREAKDOWN
  else if (tab === 'item_detail') {
    panel.innerHTML = `
      <div class="card p-4 space-y-4">
        <div class="max-w-md">
          <label class="text-xs font-bold block mb-1">Select Item Code</label>
          <input list="rd-items-dl" id="rd-item-inp" class="input-field" placeholder="Type or select item code...">
          <datalist id="rd-items-dl">${activeItems.map(i => `<option value="${i.code}">${i.code} - ${i.name}</option>`).join('')}</datalist>
        </div>
        <div id="rd-content" class="text-xs text-slate-400 py-8 text-center">Select an item above to inspect location balances &amp; specifications.</div>
      </div>
    `;

    document.getElementById('rd-item-inp').oninput = (e) => {
      let code = e.target.value.trim().toUpperCase();
      if (code.includes(' - ')) code = code.split(' - ')[0].trim();
      const it = itemMap.get(code);
      if (!it) return;

      const locSum = {};
      let total = 0;
      txns.filter(t => String(t.item || '').toUpperCase() === code).forEach(t => {
        if (!locSum[t.location]) locSum[t.location] = { bal: 0, lastIn: '-', remark: '-' };
        const q = Number(t.qty) || 0;
        if (t.type === 'IN') {
          locSum[t.location].bal += q;
          total += q;
          locSum[t.location].lastIn = t.date_str;
          if (t.lineremark) locSum[t.location].remark = t.lineremark;
        } else if (t.type === 'OUT') {
          locSum[t.location].bal -= q;
          total -= q;
        }
      });

      document.getElementById('rd-content').className = 'space-y-4 text-xs text-left';
      document.getElementById('rd-content').innerHTML = `
        <div class="p-4 bg-slate-50 rounded-xl border flex flex-wrap gap-4 items-center">
          ${it.photoUrl ? `<img src="${it.photoUrl}" class="w-24 h-24 object-cover rounded-xl border bg-white">` : ''}
          <div class="flex-1 space-y-1">
            <div class="text-base font-extrabold text-blue-900">${it.name} <span class="font-mono text-xs text-slate-500">(${it.code})</span></div>
            <div><strong>Category:</strong> ${[it.cat, it.subcat, it.childcat].filter(Boolean).join(' › ') || '-'} • <strong>Size:</strong> ${it.size || '-'}</div>
            <div><strong>Other Name:</strong> ${it.other || '-'} • <strong>Description:</strong> ${it.desc_text || '-'}</div>
          </div>
          <div class="px-5 py-3 bg-blue-600 text-white rounded-xl text-center">
            <div class="text-[11px] uppercase opacity-80">Total Balance</div>
            <div class="text-2xl font-extrabold">${total}</div>
          </div>
        </div>
        <table class="w-full text-xs text-left border rounded-xl overflow-hidden">
          <thead class="bg-slate-800 text-white"><tr><th class="p-2.5">Location</th><th class="p-2.5">Latest IN</th><th class="p-2.5">Latest Remark</th><th class="p-2.5 text-right">Balance</th></tr></thead>
          <tbody class="divide-y">
            ${Object.entries(locSum).map(([loc, d]) => `<tr><td class="p-2.5 font-bold">${loc}</td><td class="p-2.5">${d.lastIn}</td><td class="p-2.5 text-slate-500">${d.remark}</td><td class="p-2.5 text-right font-extrabold text-emerald-600">${d.bal}</td></tr>`).join('')}
          </tbody>
        </table>
      `;
    };
  }

  // 5. DETAILED TRANSACTION LEDGER
  else if (tab === 'ledger') {
    panel.innerHTML = `
      <div class="card p-4 space-y-3">
        <div class="flex flex-wrap gap-2 justify-between items-end">
          <div class="flex flex-wrap gap-2">
            <div><label class="text-[11px] font-semibold block">Item Code</label><input id="rl-item" class="input-field text-xs w-32" placeholder="All Items"></div>
            <div><label class="text-[11px] font-semibold block">Txn ID</label><input id="rl-txn" class="input-field text-xs w-32" placeholder="Txn ID"></div>
            <div><label class="text-[11px] font-semibold block">Type</label><select id="rl-type" class="input-field text-xs w-24"><option value="">All</option><option value="IN">IN</option><option value="OUT">OUT</option></select></div>
            <div><label class="text-[11px] font-semibold block">From Date</label><input id="rl-from" type="date" class="input-field text-xs w-36"></div>
            <div><label class="text-[11px] font-semibold block">To Date</label><input id="rl-to" type="date" class="input-field text-xs w-36"></div>
          </div>
          <button id="rl-exp" class="btn-primary text-xs"><i class="fa-solid fa-file-excel"></i> Export Ledger</button>
        </div>
        <div class="overflow-x-auto max-h-[520px]">
          <table class="w-full text-xs text-left">
            <thead class="bg-slate-800 text-white sticky top-0">
              <tr><th class="p-2.5">Date</th><th class="p-2.5">Txn ID</th><th class="p-2.5">Type</th><th class="p-2.5">Item</th><th class="p-2.5">Name</th><th class="p-2.5">Location</th><th class="p-2.5 text-right">Qty</th><th class="p-2.5">Line Remark</th><th class="p-2.5">Global Remark</th></tr>
            </thead>
            <tbody id="rl-tbody" class="divide-y"></tbody>
          </table>
        </div>
      </div>
    `;

    let filtered = [];
    const draw = () => {
      const fi = document.getElementById('rl-item').value.trim().toUpperCase();
      const ft = document.getElementById('rl-txn').value.trim().toUpperCase();
      const ftype = document.getElementById('rl-type').value;
      const dFrom = document.getElementById('rl-from').value;
      const dTo = document.getElementById('rl-to').value;

      filtered = txns.slice().reverse().filter(t => {
        if (fi && !String(t.item || '').toUpperCase().includes(fi)) return false;
        if (ft && !String(t.txn_id || '').toUpperCase().includes(ft)) return false;
        if (ftype && t.type !== ftype) return false;
        if (!isDateInRange(t.date_str, dFrom, dTo)) return false;
        return true;
      });

      document.getElementById('rl-tbody').innerHTML = filtered.slice(0, 300).map(t => {
        const it = itemMap.get(String(t.item || '').toUpperCase());
        return `
          <tr class="hover:bg-slate-50">
            <td class="p-2.5 whitespace-nowrap text-slate-500">${t.date_str}</td>
            <td class="p-2.5 font-mono font-bold">${t.txn_id}</td>
            <td class="p-2.5"><span class="badge ${t.type === 'IN' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${t.type}</span></td>
            <td class="p-2.5 font-mono font-bold text-blue-700">${t.item}</td>
            <td class="p-2.5">${it?.name || '-'}</td>
            <td class="p-2.5">${t.location}</td>
            <td class="p-2.5 text-right font-bold">${t.qty}</td>
            <td class="p-2.5 text-slate-500">${t.lineremark || ''}</td>
            <td class="p-2.5 text-slate-500">${t.globalremark || ''}</td>
          </tr>
        `;
      }).join('');
    };

    ['rl-item', 'rl-txn', 'rl-type', 'rl-from', 'rl-to'].forEach(id => document.getElementById(id).oninput = draw);
    document.getElementById('rl-exp').onclick = () => ExcelTool.exportJSON(filtered, `Transaction_Ledger_${Utils.today()}.xlsx`, 'Ledger');
    draw();
  }

  // 6. MOVEMENT & SLOW-MOVING STOCK ANALYSIS
  else if (tab === 'movement') {
    const mov = activeItems.map(it => {
      const code = it.code.toUpperCase();
      let totalIn = 0, totalOut = 0, lastMove = '-';
      txns.forEach(t => {
        if (String(t.item || '').toUpperCase() === code) {
          const q = Number(t.qty) || 0;
          if (t.type === 'IN') totalIn += q;
          else if (t.type === 'OUT') totalOut += q;
          lastMove = t.date_str;
        }
      });
      return { code: it.code, name: it.name, cat: it.cat || '-', totalIn, totalOut, netStock: totalIn - totalOut, lastMove };
    });

    panel.innerHTML = `
      <div class="card p-4 space-y-3">
        <div class="flex justify-between items-center">
          <h3 class="font-bold text-sm">Item Movement &amp; Slow-Moving Stock Analysis</h3>
          <button id="rm-exp" class="btn-primary text-xs"><i class="fa-solid fa-file-excel"></i> Export Movement</button>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left">
            <thead class="bg-slate-800 text-white">
              <tr><th class="p-2.5">Code</th><th class="p-2.5">Name</th><th class="p-2.5">Category</th><th class="p-2.5 text-right">Total IN</th><th class="p-2.5 text-right">Total OUT</th><th class="p-2.5 text-right">Current Stock</th><th class="p-2.5">Last Movement</th></tr>
            </thead>
            <tbody class="divide-y">
              ${mov.map(m => `
                <tr class="hover:bg-slate-50">
                  <td class="p-2.5 font-mono font-bold text-blue-700">${m.code}</td>
                  <td class="p-2.5 font-semibold">${m.name}</td>
                  <td class="p-2.5 text-slate-500">${m.cat}</td>
                  <td class="p-2.5 text-right text-emerald-600 font-bold">+${m.totalIn}</td>
                  <td class="p-2.5 text-right text-rose-600 font-bold">-${m.totalOut}</td>
                  <td class="p-2.5 text-right font-extrabold">${m.netStock}</td>
                  <td class="p-2.5 text-slate-400">${m.lastMove}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
    document.getElementById('rm-exp').onclick = () => ExcelTool.exportJSON(mov, `Movement_Analysis_${Utils.today()}.xlsx`, 'Movement');
  }

  Utils.enableTableSort(panel);
}
/* === END OF js/modules/reports.js (ကုတ်အဆုံး) === */
