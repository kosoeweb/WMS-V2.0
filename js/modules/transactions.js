import { DB } from '../core/db.js';
import { i18n } from '../core/i18n.js';
import { Utils } from '../core/utils.js';
import { BarcodeTool } from '../core/barcode.js';
import { TelegramAlert } from '../core/telegram.js';
import { Audit } from '../core/audit.js';

export async function renderTransactions(container) {
  const [items, locations, txns, settingsList] = await Promise.all([
    DB.getAll('items'),
    DB.getAll('locations'),
    DB.getAll('transactions'),
    DB.getAll('settings')
  ]);
  const s = settingsList[0] || {};
  const activeItems = items.filter(i => i.status !== 'Inactive');
  const validCodes = new Set(activeItems.map(i => i.code.toUpperCase()));
  const locOptions = locations.map(l => {
    const label = `${l.main} - ${l.sub}`;
    return `<option value="${label}">${label}</option>`;
  }).join('');

  let isEditMode = false;
  let originalTxnId = '';
  let originalDateStr = '';

  const autoTxnNo = () => `TXN-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${String(txns.length + 1).padStart(3, '0')}`;

  container.innerHTML = `
    <div id="txn-card" class="card p-4 md:p-5 border-t-4 border-blue-700 space-y-4">
      <div class="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h3 id="txn-title" class="font-bold text-base text-blue-900">Stock Transaction &amp; Warehouse Transfer</h3>
          <p class="text-xs text-slate-500">Record Stock IN, Stock OUT, or Inter-Warehouse Transfers with live balance validation.</p>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <button type="button" id="btn-scan-add" class="btn-secondary text-xs">
            <i class="fa-solid fa-camera text-blue-600"></i> ${i18n.t('scan_barcode')}
          </button>
          <label class="flex items-center gap-2 text-xs font-bold text-amber-700 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200 cursor-pointer">
            <input type="checkbox" id="chk-edit-mode"> Edit Existing Txn
          </label>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-4 gap-3 p-3.5 bg-slate-50 rounded-xl border text-xs">
        <div>
          <label class="font-bold block mb-1">Transaction Type *</label>
          <select id="sel-txn-type" class="input-field font-bold text-emerald-700 border-emerald-400">
            <option value="IN">${i18n.t('txn_in')}</option>
            <option value="OUT">${i18n.t('txn_out')}</option>
            <option value="TRANSFER">${i18n.t('txn_transfer')}</option>
          </select>
        </div>
        <div>
          <label class="font-bold block mb-1">Transaction / Voucher ID *</label>
          <input id="inp-txn-id" class="input-field font-mono font-bold" value="${autoTxnNo()}">
          <select id="sel-edit-txn" class="input-field font-mono hidden border-amber-400"></select>
        </div>
        <div class="md:col-span-2">
          <label class="font-bold block mb-1">Global Remark (PO / Reference / Reason)</label>
          <input id="inp-global-rem" class="input-field" placeholder="e.g. PO-2026-089 / Branch Transfer">
        </div>
      </div>

      <datalist id="txn-items-dl">
        ${activeItems.map(i => `<option value="${i.code}">${i.code} — ${i.name}</option>`).join('')}
      </datalist>

      <div class="overflow-x-auto border rounded-xl">
        <table class="w-full text-xs text-left">
          <thead class="bg-slate-800 text-white">
            <tr>
              <th class="p-2.5 w-60">Item Code *</th>
              <th class="p-2.5 w-48" id="th-from-loc">Location *</th>
              <th class="p-2.5 w-48 hidden" id="th-to-loc">Destination Location *</th>
              <th class="p-2.5 w-24 text-center">Avail. Bal</th>
              <th class="p-2.5 w-24">Qty *</th>
              <th class="p-2.5">Line Remark</th>
              <th class="p-2.5 w-16 text-center">Del</th>
            </tr>
          </thead>
          <tbody id="txn-tbody" class="divide-y bg-white"></tbody>
          <tfoot class="bg-slate-50 font-bold border-t">
            <tr>
              <td colspan="3" id="tf-span" class="p-2.5 text-right">Total Quantity:</td>
              <td id="tf-total-qty" class="p-2.5 text-base text-blue-700">0</td>
              <td colspan="2"></td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div class="flex flex-wrap justify-between items-center gap-2 pt-1">
        <button type="button" id="btn-add-row" class="btn-secondary text-xs"><i class="fa-solid fa-plus"></i> Add Row</button>
        <button type="button" id="btn-submit-txn" class="btn-primary text-xs px-6 py-2.5"><i class="fa-solid fa-check"></i> Submit Transaction</button>
      </div>
    </div>
  `;

  const getAvailableBalance = (code, loc, excludeTxnId = '') => {
    let bal = 0;
    txns.forEach(t => {
      if (excludeTxnId && t.txn_id === excludeTxnId) return;
      if (String(t.item || '').toUpperCase() === code && t.location === loc) {
        if (t.type === 'IN') bal += Number(t.qty) || 0;
        else if (t.type === 'OUT') bal -= Number(t.qty) || 0;
      }
    });
    return bal;
  };

  const recalcTotal = () => {
    let sum = 0;
    container.querySelectorAll('.r-qty').forEach(el => { sum += Number(el.value) || 0; });
    document.getElementById('tf-total-qty').textContent = sum.toLocaleString();
  };

  const addRow = (itemVal = '', locVal = '', toLocVal = '', qtyVal = 1, remVal = '') => {
    const isTransfer = document.getElementById('sel-txn-type').value === 'TRANSFER';
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50';
    tr.innerHTML = `
      <td class="p-2">
        <div class="flex gap-1">
          <input list="txn-items-dl" class="input-field text-xs font-mono r-item" placeholder="Code..." value="${itemVal}">
          <button type="button" class="btn-secondary px-2 py-1 text-xs r-scan" title="Scan"><i class="fa-solid fa-barcode"></i></button>
        </div>
      </td>
      <td class="p-2"><select class="input-field text-xs r-loc"><option value="">Select Location...</option>${locOptions}</select></td>
      <td class="p-2 r-toloc-td ${isTransfer ? '' : 'hidden'}"><select class="input-field text-xs r-toloc"><option value="">Select Dest...</option>${locOptions}</select></td>
      <td class="p-2 text-center r-bal"><span class="badge bg-slate-100 text-slate-500">-</span></td>
      <td class="p-2"><input type="number" min="1" class="input-field text-xs font-bold r-qty" value="${qtyVal}"></td>
      <td class="p-2"><input class="input-field text-xs r-rem" placeholder="Remark..." value="${remVal}"></td>
      <td class="p-2 text-center"><button type="button" class="text-rose-500 hover:text-rose-700 r-del"><i class="fa-solid fa-trash"></i></button></td>
    `;
    document.getElementById('txn-tbody').appendChild(tr);

    const itemInp = tr.querySelector('.r-item');
    const locSel = tr.querySelector('.r-loc');
    const toLocSel = tr.querySelector('.r-toloc');
    if (locVal) locSel.value = locVal;
    if (toLocVal) toLocSel.value = toLocVal;

    const updateRowBalance = () => {
      let code = itemInp.value.trim().toUpperCase();
      if (code.includes(' — ')) { code = code.split(' — ')[0].trim(); itemInp.value = code; }
      const loc = locSel.value;
      const balCell = tr.querySelector('.r-bal');
      if (!code || !loc) {
        balCell.innerHTML = `<span class="badge bg-slate-100 text-slate-500">-</span>`;
        tr.dataset.avail = '0';
        return;
      }
      if (!validCodes.has(code)) {
        balCell.innerHTML = `<span class="badge bg-rose-100 text-rose-700">Invalid</span>`;
        tr.dataset.avail = '0';
        return;
      }
      const avail = getAvailableBalance(code, loc, isEditMode ? originalTxnId : '');
      tr.dataset.avail = String(avail);
      balCell.innerHTML = `<span class="badge ${avail > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${avail}</span>`;
    };

    itemInp.oninput = updateRowBalance;
    locSel.onchange = updateRowBalance;
    tr.querySelector('.r-qty').oninput = recalcTotal;
    tr.querySelector('.r-del').onclick = () => { tr.remove(); recalcTotal(); };
    tr.querySelector('.r-scan').onclick = () => {
      BarcodeTool.openScanner((scannedCode) => {
        itemInp.value = scannedCode.toUpperCase();
        updateRowBalance();
      });
    };

    if (itemVal && locVal) updateRowBalance();
    recalcTotal();
  };

  const syncTypeUI = () => {
    const type = document.getElementById('sel-txn-type').value;
    const sel = document.getElementById('sel-txn-type');
    const isTr = type === 'TRANSFER';
    sel.className = `input-field font-bold ${type === 'IN' ? 'text-emerald-700 border-emerald-400' : type === 'OUT' ? 'text-rose-700 border-rose-400' : 'text-blue-700 border-blue-400'}`;
    document.getElementById('th-from-loc').textContent = isTr ? 'From Location *' : 'Location *';
    document.getElementById('th-to-loc').classList.toggle('hidden', !isTr);
    document.getElementById('tf-span').colSpan = isTr ? 4 : 3;
    container.querySelectorAll('.r-toloc-td').forEach(td => td.classList.toggle('hidden', !isTr));
  };

  document.getElementById('sel-txn-type').onchange = syncTypeUI;
  document.getElementById('btn-add-row').onclick = () => addRow();
  document.getElementById('btn-scan-add').onclick = () => {
    BarcodeTool.openScanner((code) => {
      addRow(code.toUpperCase(), locations[0] ? `${locations[0].main} - ${locations[0].sub}` : '', '', 1, '');
    });
  };

  // Edit mode toggle
  document.getElementById('chk-edit-mode').onchange = (e) => {
    isEditMode = e.target.checked;
    const inpId = document.getElementById('inp-txn-id');
    const selEdit = document.getElementById('sel-edit-txn');
    const card = document.getElementById('txn-card');

    if (isEditMode) {
      card.classList.replace('border-blue-700', 'border-amber-500');
      inpId.classList.add('hidden');
      selEdit.classList.remove('hidden');
      const uniqueIds = [...new Set(txns.slice().reverse().map(t => t.txn_id))];
      selEdit.innerHTML = `<option value="">-- Select Transaction ID --</option>` + uniqueIds.map(id => `<option value="${id}">${id}</option>`).join('');
    } else {
      card.classList.replace('border-amber-500', 'border-blue-700');
      inpId.classList.remove('hidden');
      selEdit.classList.add('hidden');
      originalTxnId = '';
      originalDateStr = '';
      inpId.value = autoTxnNo();
      document.getElementById('inp-global-rem').value = '';
      document.getElementById('txn-tbody').innerHTML = '';
      addRow();
    }
  };

  document.getElementById('sel-edit-txn').onchange = (e) => {
    const tId = e.target.value;
    if (!tId) return;
    const matched = txns.filter(t => t.txn_id === tId);
    if (!matched.length) return;
    originalTxnId = tId;
    originalDateStr = matched[0].date_str;
    document.getElementById('inp-global-rem').value = matched[0].globalremark || '';

    const hasIn = matched.some(m => m.type === 'IN');
    const hasOut = matched.some(m => m.type === 'OUT');
    const detType = (hasIn && hasOut) ? 'TRANSFER' : matched[0].type;
    document.getElementById('sel-txn-type').value = detType;
    syncTypeUI();

    document.getElementById('txn-tbody').innerHTML = '';
    if (detType === 'TRANSFER') {
      const outs = matched.filter(m => m.type === 'OUT');
      const ins = matched.filter(m => m.type === 'IN');
      outs.forEach(o => {
        const idx = ins.findIndex(x => x.item === o.item && Number(x.qty) === Number(o.qty));
        const toLoc = idx >= 0 ? ins.splice(idx, 1)[0].location : '';
        addRow(o.item, o.location, toLoc, o.qty, o.lineremark || '');
      });
    } else {
      matched.forEach(m => addRow(m.item, m.location, '', m.qty, m.lineremark || ''));
    }
  };

  // Submit Transaction
  document.getElementById('btn-submit-txn').onclick = async () => {
    const type = document.getElementById('sel-txn-type').value;
    const txnId = isEditMode ? document.getElementById('sel-edit-txn').value : document.getElementById('inp-txn-id').value.trim();
    const globalremark = document.getElementById('inp-global-rem').value.trim();
    if (!txnId) return Utils.toast('Transaction ID is required', 'error');

    const rows = [...container.querySelectorAll('#txn-tbody tr')];
    if (!rows.length) return Utils.toast('Add at least one item row', 'warning');

    const records = [];
    const reqTotals = {};
    const date_str = isEditMode ? originalDateStr : Utils.nowStr();
    const created_at = new Date().toISOString();

    for (const r of rows) {
      const item = r.querySelector('.r-item').value.trim().toUpperCase();
      const loc = r.querySelector('.r-loc').value;
      const toLoc = r.querySelector('.r-toloc').value;
      const qty = Number(r.querySelector('.r-qty').value) || 0;
      const lineremark = r.querySelector('.r-rem').value.trim();
      const avail = Number(r.dataset.avail) || 0;

      if (!item || !loc || qty <= 0) return Utils.toast('Fill Item, Location, and Qty on all rows', 'error');
      if (!validCodes.has(item)) return Utils.toast(`Invalid or Inactive Item Code: ${item}`, 'error');
      if (type === 'TRANSFER') {
        if (!toLoc) return Utils.toast('Select Destination Location for Transfer', 'error');
        if (loc === toLoc) return Utils.toast('Source and Destination locations cannot be identical', 'error');
      }

      const key = `${item}|||${loc}`;
      reqTotals[key] = { req: (reqTotals[key]?.req || 0) + qty, avail };

      if (type === 'TRANSFER') {
        records.push({ date_str, created_at, txn_id: txnId, type: 'OUT', item, location: loc, qty, lineremark, globalremark });
        records.push({ date_str, created_at, txn_id: txnId, type: 'IN', item, location: toLoc, qty, lineremark, globalremark });
      } else {
        records.push({ date_str, created_at, txn_id: txnId, type, item, location: loc, qty, lineremark, globalremark });
      }
    }

    if (type === 'OUT' || type === 'TRANSFER') {
      for (const [key, info] of Object.entries(reqTotals)) {
        if (info.req > info.avail) {
          const [c, l] = key.split('|||');
          return Utils.toast(`Insufficient stock for ${c} at ${l} (Avail: ${info.avail}, Req: ${info.req})`, 'error');
        }
      }
    }

    const btn = document.getElementById('btn-submit-txn');
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Saving...`;

    try {
      if (isEditMode && originalTxnId) {
        const oldRows = txns.filter(t => t.txn_id === originalTxnId);
        for (const old of oldRows) await DB.remove('transactions', old.id);
      }

      await DB.batchSave('transactions', records);
      await Audit.log(isEditMode ? 'TXN_UPDATED' : 'TXN_CREATED', 'transactions', `${txnId} (${type}) - ${records.length} entries`);

      // Telegram Notification
      const linesSummary = records.map(r => `• <b>${r.item}</b> (${r.type}): ${r.qty} @ ${r.location}`).join('\n');
      TelegramAlert.sendMessage(
        `📦 <b>WMS Stock ${type}</b>\n<b>Voucher:</b> ${txnId}\n<b>Date:</b> ${date_str}\n${globalremark ? `<b>Note:</b> ${globalremark}\n` : ''}\n${linesSummary}`
      ).catch(() => {});

      Utils.toast(`Transaction ${txnId} saved!`);

      // Offer Voucher Print
      if (confirm('Transaction saved! Do you want to print the Stock Voucher?')) {
        Utils.printDocument({
          title: `STOCK ${type} VOUCHER`,
          docNo: txnId,
          date: date_str,
          statusBadge: type,
          partyTitle: 'Reference / Remark',
          partyName: globalremark || '-',
          bodyHTML: `
            <table>
              <thead><tr><th>#</th><th>Type</th><th>Item Code</th><th>Location</th><th style="text-align:right;">Qty</th><th>Line Remark</th></tr></thead>
              <tbody>
                ${records.map((r, i) => `
                  <tr>
                    <td>${i + 1}</td>
                    <td><strong>${r.type}</strong></td>
                    <td>${r.item}</td>
                    <td>${r.location}</td>
                    <td style="text-align:right;font-weight:700;">${r.qty}</td>
                    <td>${r.lineremark || '-'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `,
          totalsHTML: `<strong>Total Entries: ${records.length}</strong>`,
          settings: s
        });
      }

      renderTransactions(container);
    } catch (err) {
      Utils.toast('Save failed: ' + err.message, 'error');
      btn.disabled = false;
      btn.innerHTML = `<i class="fa-solid fa-check"></i> Submit Transaction`;
    }
  };

  addRow();
}