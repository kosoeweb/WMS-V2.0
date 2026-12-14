/* === START OF js/modules/dashboard.js (ကုတ်အစ) === */
import { DB } from '../core/db.js';
import { i18n } from '../core/i18n.js';

let chartTrend = null;
let chartLoc = null;

export async function renderDashboard(container, onNavigate) {
  const [items, txns, locations] = await Promise.all([
    DB.getAll('items'),
    DB.getAll('transactions'),
    DB.getAll('locations')
  ]);

  const activeItems = items.filter(i => i.status !== 'Inactive');
  const activeMap = new Map(activeItems.map(i => [i.code.toUpperCase(), i]));

  const itemBalances = {};
  const locBalances = {};
  let totalStockUnits = 0;

  const todayISO = new Date().toISOString().slice(0, 10);
  const todayGB = new Date().toLocaleDateString('en-GB');
  let todayIn = 0;
  let todayOut = 0;

  const trendMap = {};
  for (let d = 13; d >= 0; d--) {
    const dt = new Date(Date.now() - d * 86400000);
    const key = dt.toLocaleDateString('en-GB').slice(0, 5);
    trendMap[key] = { in: 0, out: 0 };
  }

  txns.forEach(t => {
    const code = String(t.item || '').trim().toUpperCase();
    if (!activeMap.has(code)) return;
    const qty = Number(t.qty) || 0;
    const loc = t.location || 'Unassigned';
    const dStr = String(t.date_str || '');

    if (!itemBalances[code]) itemBalances[code] = 0;
    if (!locBalances[loc]) locBalances[loc] = 0;

    if (t.type === 'IN') {
      itemBalances[code] += qty;
      locBalances[loc] += qty;
      totalStockUnits += qty;
      if (dStr.startsWith(todayGB) || String(t.created_at || '').startsWith(todayISO)) todayIn += qty;
    } else if (t.type === 'OUT') {
      itemBalances[code] -= qty;
      locBalances[loc] -= qty;
      totalStockUnits -= qty;
      if (dStr.startsWith(todayGB) || String(t.created_at || '').startsWith(todayISO)) todayOut += qty;
    }

    const shortDay = dStr.slice(0, 5);
    if (trendMap[shortDay]) {
      if (t.type === 'IN') trendMap[shortDay].in += qty;
      if (t.type === 'OUT') trendMap[shortDay].out += qty;
    }
  });

  const lowStockList = activeItems
    .map(it => ({
      ...it,
      bal: itemBalances[it.code.toUpperCase()] || 0,
      min: Number(it.minStock) || 0
    }))
    .filter(it => it.min > 0 && it.bal <= it.min)
    .sort((a, b) => a.bal - b.bal);

  container.innerHTML = `
    <div class="space-y-5">
      <!-- KPI Cards -->
      <div class="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div class="kpi-card interactive border-l-4 border-l-blue-600" id="kpi-items">
          <div class="text-xs font-semibold text-slate-500">${i18n.t('kpi_total_items')}</div>
          <div class="text-2xl font-extrabold text-slate-800 mt-1">${activeItems.length.toLocaleString()}</div>
          <div class="text-[11px] text-blue-600 mt-1 font-medium">${locations.length} Location Nodes</div>
        </div>
        <div class="kpi-card interactive border-l-4 border-l-indigo-600" id="kpi-stock">
          <div class="text-xs font-semibold text-slate-500">${i18n.t('kpi_total_stock')}</div>
          <div class="text-2xl font-extrabold text-indigo-700 mt-1">${totalStockUnits.toLocaleString()}</div>
          <div class="text-[11px] text-slate-400 mt-1">Across all warehouses</div>
        </div>
        <div class="kpi-card interactive border-l-4 border-l-emerald-600" id="kpi-in">
          <div class="text-xs font-semibold text-slate-500">${i18n.t('kpi_today_in')}</div>
          <div class="text-2xl font-extrabold text-emerald-600 mt-1">+${todayIn.toLocaleString()}</div>
          <div class="text-[11px] text-slate-400 mt-1">Received units today</div>
        </div>
        <div class="kpi-card interactive border-l-4 border-l-rose-600" id="kpi-out">
          <div class="text-xs font-semibold text-slate-500">${i18n.t('kpi_today_out')}</div>
          <div class="text-2xl font-extrabold text-rose-600 mt-1">-${todayOut.toLocaleString()}</div>
          <div class="text-[11px] text-slate-400 mt-1">Issued units today</div>
        </div>
        <div class="kpi-card interactive border-l-4 border-l-amber-500 col-span-2 lg:col-span-1" id="kpi-low">
          <div class="text-xs font-semibold text-slate-500">${i18n.t('kpi_low_stock')}</div>
          <div class="text-2xl font-extrabold text-amber-600 mt-1">${lowStockList.length}</div>
          <div class="text-[11px] text-amber-700 mt-1 font-medium">Items at/below Min Stock</div>
        </div>
      </div>

      <!-- Charts Row -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div class="card p-4 lg:col-span-2">
          <div class="flex justify-between items-center mb-3">
            <h3 class="font-bold text-sm text-slate-800"><i class="fa-solid fa-chart-column text-blue-600 mr-1.5"></i>14-Day Stock IN vs OUT Movement</h3>
            <button id="dash-new-txn" class="btn-primary text-xs"><i class="fa-solid fa-plus"></i> New Stock IN</button>
          </div>
          <div class="h-64"><canvas id="bi-trend-chart"></canvas></div>
        </div>

        <div class="card p-4">
          <h3 class="font-bold text-sm text-slate-800 mb-3"><i class="fa-solid fa-warehouse text-indigo-600 mr-1.5"></i>Stock Share by Location</h3>
          <div class="h-64 flex items-center justify-center"><canvas id="bi-loc-chart"></canvas></div>
        </div>
      </div>

      <!-- Low Stock & Recent Transactions -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="card p-4">
          <div class="flex justify-between items-center mb-3">
            <h3 class="font-bold text-sm text-amber-700"><i class="fa-solid fa-triangle-exclamation mr-1.5"></i>Low Stock Alert Items</h3>
            <span class="badge bg-amber-100 text-amber-800">${lowStockList.length} Alerts</span>
          </div>
          <div class="overflow-x-auto max-h-64">
            <table class="w-full text-xs text-left">
              <thead class="bg-slate-50 border-b text-slate-600">
                <tr><th class="p-2.5">Code</th><th class="p-2.5">Item Name</th><th class="p-2.5 text-right">Current</th><th class="p-2.5 text-right">Min</th></tr>
              </thead>
              <tbody class="divide-y">
                ${lowStockList.length ? lowStockList.map(it => `
                  <tr class="hover:bg-amber-50/40">
                    <td class="p-2.5 font-mono font-bold text-blue-700">${it.code}</td>
                    <td class="p-2.5 font-medium">${it.name}</td>
                    <td class="p-2.5 text-right font-bold text-rose-600">${it.bal}</td>
                    <td class="p-2.5 text-right text-slate-500">${it.min}</td>
                  </tr>
                `).join('') : `<tr><td colspan="4" class="p-6 text-center text-slate-400">All items are above minimum stock threshold.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card p-4">
          <div class="flex justify-between items-center mb-3">
            <h3 class="font-bold text-sm text-slate-800"><i class="fa-solid fa-clock-rotate-left text-blue-600 mr-1.5"></i>Latest Warehouse Movements</h3>
            <button id="dash-view-rep" class="text-xs font-semibold text-blue-600 hover:underline">Full Reports →</button>
          </div>
          <div class="overflow-x-auto max-h-64">
            <table class="w-full text-xs text-left">
              <thead class="bg-slate-50 border-b text-slate-600">
                <tr><th class="p-2.5">Txn ID</th><th class="p-2.5">Type</th><th class="p-2.5">Item</th><th class="p-2.5">Location</th><th class="p-2.5 text-right">Qty</th></tr>
              </thead>
              <tbody class="divide-y">
                ${txns.slice().reverse().slice(0, 10).map(t => `
                  <tr class="hover:bg-slate-50">
                    <td class="p-2.5 font-mono font-bold">${t.txn_id}</td>
                    <td class="p-2.5"><span class="badge ${t.type === 'IN' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${t.type}</span></td>
                    <td class="p-2.5 font-semibold">${t.item}</td>
                    <td class="p-2.5 text-slate-500">${t.location}</td>
                    <td class="p-2.5 text-right font-bold">${t.qty}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('kpi-items').onclick = () => onNavigate('master_items');
  document.getElementById('kpi-stock').onclick = () => onNavigate('reports');
  document.getElementById('kpi-in').onclick = () => onNavigate('txn_in');
  document.getElementById('kpi-out').onclick = () => onNavigate('txn_out');
  document.getElementById('kpi-low').onclick = () => onNavigate('reports');
  document.getElementById('dash-new-txn').onclick = () => onNavigate('txn_in');
  document.getElementById('dash-view-rep').onclick = () => onNavigate('reports');

  if (window.Chart) {
    if (chartTrend) chartTrend.destroy();
    const labels = Object.keys(trendMap);
    chartTrend = new window.Chart(document.getElementById('bi-trend-chart'), {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'Stock IN', data: labels.map(k => trendMap[k].in), backgroundColor: '#10b981', borderRadius: 4 },
          { label: 'Stock OUT', data: labels.map(k => trendMap[k].out), backgroundColor: '#f43f5e', borderRadius: 4 }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'top' } } }
    });

    if (chartLoc) chartLoc.destroy();
    const locEntries = Object.entries(locBalances).filter(([, v]) => v > 0);
    chartLoc = new window.Chart(document.getElementById('bi-loc-chart'), {
      type: 'doughnut',
      data: {
        labels: locEntries.map(([k]) => k),
        datasets: [{
          data: locEntries.map(([, v]) => v),
          backgroundColor: ['#1e3a8a', '#2563eb', '#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899']
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
    });
  }
}
/* === END OF js/modules/dashboard.js (ကုတ်အဆုံး) === */
