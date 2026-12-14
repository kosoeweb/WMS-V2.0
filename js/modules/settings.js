import { DB } from '../core/db.js';
import { Auth } from '../core/auth.js';
import { i18n } from '../core/i18n.js';
import { Utils } from '../core/utils.js';
import { ExcelTool } from '../core/excel.js';
import { BarcodeTool } from '../core/barcode.js';
import { Audit } from '../core/audit.js';
import { TelegramAlert } from '../core/telegram.js';

const ALL_PERMS = ['dashboard', 'transactions', 'master', 'reports', 'settings'];
const WMS_COLLECTIONS = ['items', 'transactions', 'locations', 'categories', 'auditLogs'];
const BRAND_CACHE_KEY = 'smartwms_brand_cache';

export async function renderSettings(container, initialTab = 'company') {
  const [settingsList, employees, locations, logs] = await Promise.all([
    DB.getAll('settings'),
    DB.getAll('employees'),
    DB.getAll('locations'),
    DB.getAll('auditLogs')
  ]);
  const s = settingsList[0] || { id: 'main', printConfig: {}, barcodeConfig: {} };
  const pc = s.printConfig || {};

  const TABS = [
    { id: 'company', label: i18n.t('set_company'), icon: 'fa-building' },
    { id: 'users', label: i18n.t('set_users'), icon: 'fa-user-shield' },
    { id: 'telegram', label: i18n.t('set_telegram'), icon: 'fa-paper-plane' },
    { id: 'print', label: i18n.t('set_print'), icon: 'fa-print' },
    { id: 'activity', label: i18n.t('set_activity'), icon: 'fa-clock-rotate-left' },
    { id: 'backup', label: i18n.t('set_backup'), icon: 'fa-database' }
  ];

  container.innerHTML = `
    <div class="card p-2 mb-4 flex gap-1.5 overflow-x-auto">
      ${TABS.map(t => `
        <button data-stab="${t.id}" class="tab-btn ${initialTab === t.id ? 'active' : ''}">
          <i class="fa-solid ${t.icon} mr-1.5"></i>${t.label}
        </button>
      `).join('')}
    </div>
    <div id="settings-panel"></div>
  `;

  container.querySelectorAll('[data-stab]').forEach(btn => {
    btn.onclick = () => renderSettings(container, btn.dataset.stab);
  });

  const panel = document.getElementById('settings-panel');

  // 1. COMPANY PROFILE & WHITE-LABEL BRANDING
  if (initialTab === 'company') {
    panel.innerHTML = `
      <form id="f-company" class="card p-5 max-w-3xl space-y-4">
        <h3 class="font-bold text-base border-b pb-2">Company Profile &amp; White-Label Branding</h3>
        <div class="flex flex-wrap items-center gap-4 p-4 bg-slate-50 rounded-xl border">
          <div id="logo-preview-box" class="w-24 h-20 rounded-lg bg-white border flex items-center justify-center overflow-hidden p-1">
            ${s.logoUrl ? `<img src="${s.logoUrl}" class="max-h-full max-w-full object-contain">` : `<i class="fa-solid fa-image text-slate-300 text-2xl"></i>`}
          </div>
          <div class="flex-1 min-w-[200px] space-y-2">
            <label class="text-xs font-semibold block">Company Logo (Used on Login, Navbar, Vouchers &amp; Stock Checker)</label>
            <div class="flex flex-wrap gap-2">
              <label class="btn-secondary text-xs cursor-pointer"><i class="fa-solid fa-upload"></i> Upload Logo<input type="file" id="co-logo-file" accept="image/*" class="hidden"></label>
              <button type="button" id="co-logo-clear" class="btn-secondary text-xs text-rose-600">Remove</button>
            </div>
            <input id="co-logo-url" class="input-field text-xs" value="${s.logoUrl || ''}" placeholder="Or paste image URL (https://...)">
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div><label class="text-xs font-semibold">Company Name *</label><input id="co-name" class="input-field" value="${s.companyName || ''}" required></div>
          <div><label class="text-xs font-semibold">Tax / Registration ID</label><input id="co-taxid" class="input-field" value="${s.taxId || ''}"></div>
          <div><label class="text-xs font-semibold">Phone</label><input id="co-phone" class="input-field" value="${s.phone || ''}"></div>
          <div><label class="text-xs font-semibold">Email</label><input id="co-email" class="input-field" value="${s.email || ''}"></div>
        </div>
        <div><label class="text-xs font-semibold">Company Address</label><textarea id="co-addr" rows="2" class="input-field">${s.address || ''}</textarea></div>
        <button type="submit" class="btn-primary"><i class="fa-solid fa-floppy-disk"></i> Save Company &amp; Logo</button>
      </form>
    `;

    document.getElementById('co-logo-file').onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const data = await Utils.compressImage(file, 360, 0.85);
      document.getElementById('co-logo-url').value = data;
      document.getElementById('logo-preview-box').innerHTML = `<img src="${data}" class="max-h-full max-w-full object-contain">`;
    };
    document.getElementById('co-logo-clear').onclick = () => {
      document.getElementById('co-logo-url').value = '';
      document.getElementById('logo-preview-box').innerHTML = `<i class="fa-solid fa-image text-slate-300 text-2xl"></i>`;
    };
    document.getElementById('f-company').onsubmit = async (e) => {
      e.preventDefault();
      const updated = {
        ...s,
        id: 'main',
        companyName: document.getElementById('co-name').value.trim(),
        taxId: document.getElementById('co-taxid').value.trim(),
        phone: document.getElementById('co-phone').value.trim(),
        email: document.getElementById('co-email').value.trim(),
        address: document.getElementById('co-addr').value.trim(),
        logoUrl: document.getElementById('co-logo-url').value.trim()
      };
      await DB.save('settings', updated);
      localStorage.setItem(BRAND_CACHE_KEY, JSON.stringify({ companyName: updated.companyName, logoUrl: updated.logoUrl }));
      Utils.applyBrandIdentity(updated);
      await Audit.log('COMPANY_UPDATED', 'settings', 'Updated company branding');
      Utils.toast('Company profile saved!');
    };
  }

  // 2. USERS, AUTO FIREBASE LOGIN & MODULE ACCESS
  else if (initialTab === 'users') {
    panel.innerHTML = `
      <div class="flex flex-wrap gap-2 justify-between items-center mb-3">
        <div class="flex gap-2">
          <button id="btn-add-usr" class="btn-primary text-xs"><i class="fa-solid fa-user-plus"></i> Add User + Auto Login</button>
          <button id="btn-exp-usr" class="btn-secondary text-xs"><i class="fa-solid fa-file-excel text-emerald-600"></i> Export</button>
        </div>
        <span class="text-xs text-slate-500"><i class="fa-solid fa-shield-halved text-blue-600 mr-1"></i>Creates Firebase Auth login automatically</span>
      </div>
      <div class="card overflow-x-auto">
        <table class="w-full text-xs text-left">
          <thead class="bg-slate-50 border-b text-slate-600">
            <tr><th class="p-3">User / Email</th><th class="p-3">Role / Tier</th><th class="p-3">Module Access</th><th class="p-3">Status</th><th class="p-3 text-right">Actions</th></tr>
          </thead>
          <tbody class="divide-y">
            ${employees.map(u => {
              const isAll = (u.permissions || []).includes('all');
              return `
                <tr class="hover:bg-slate-50">
                  <td class="p-3"><strong>${u.name}</strong><div class="text-slate-400">${u.email}</div></td>
                  <td class="p-3"><span class="badge bg-indigo-100 text-indigo-700">${u.tier || 'Staff'}</span></td>
                  <td class="p-3 text-slate-600">${isAll ? 'Full Admin Access' : (u.permissions || []).join(', ')}</td>
                  <td class="p-3"><span class="badge ${u.active !== false ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${u.active !== false ? 'Active' : 'Disabled'}</span></td>
                  <td class="p-3 text-right space-x-2">
                    <button data-ed-u="${u.id}" class="text-blue-600 font-semibold">Edit</button>
                    <button data-dl-u="${u.id}" class="text-rose-600">Delete</button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;

    const openUserModal = (u = null) => {
      const isEdit = !!u;
      const user = u || { name: '', email: '', tier: 'Staff', active: true, permissions: ['dashboard', 'transactions', 'reports'] };
      const isAll = (user.permissions || []).includes('all');

      Utils.openModal(isEdit ? `Edit User: ${user.name}` : 'Create User + Firebase Login', `
        <form id="f-usr" class="space-y-3 text-xs">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div><label class="font-semibold block mb-1">Full Name *</label><input id="u-name" class="input-field" value="${user.name}" required></div>
            <div><label class="font-semibold block mb-1">Login Email *</label><input id="u-email" type="email" class="input-field" value="${user.email}" ${isEdit ? 'readonly' : ''} required></div>
            <div><label class="font-semibold block mb-1">Role / Tier *</label><input id="u-tier" class="input-field" value="${user.tier || 'Staff'}" required></div>
            <div><label class="font-semibold block mb-1">Initial Password (min 6 chars)</label><input id="u-pw" type="password" class="input-field" placeholder="${isEdit ? 'Leave blank to keep existing' : 'e.g. Wms@2026'}"></div>
          </div>

          <div class="p-3 bg-slate-50 rounded-xl border space-y-2">
            <div class="flex justify-between items-center">
              <span class="font-bold">Module Permissions</span>
              <label class="flex items-center gap-1.5 font-bold text-blue-700"><input id="u-all" type="checkbox" ${isAll ? 'checked' : ''}> Full Admin (All)</label>
            </div>
            <div class="grid grid-cols-2 md:grid-cols-3 gap-2">
              ${ALL_PERMS.map(p => `<label class="flex items-center gap-1.5"><input type="checkbox" name="uperm" value="${p}" ${isAll || (user.permissions || []).includes(p) ? 'checked' : ''}> ${p}</label>`).join('')}
            </div>
          </div>
          <label class="flex items-center gap-2 font-semibold"><input id="u-act" type="checkbox" ${user.active !== false ? 'checked' : ''}> Active Account</label>
          <button type="submit" class="btn-primary w-full justify-center">Save User &amp; Rights</button>
        </form>
      `, 'md');

      document.getElementById('f-usr').onsubmit = async (e) => {
        e.preventDefault();
        const name = document.getElementById('u-name').value.trim();
        const email = document.getElementById('u-email').value.trim();
        const pw = document.getElementById('u-pw').value;

        if (!isEdit || pw.length >= 6) {
          if (pw.length < 6) return Utils.toast('Password must be at least 6 characters', 'error');
          try {
            await Auth.createEmployeeLogin(email, pw);
          } catch (err) {
            if (!String(err.message).includes('email-already-in-use')) {
              return Utils.toast(err.message, 'error');
            }
          }
        }

        const isAdmin = document.getElementById('u-all').checked;
        const perms = isAdmin ? ['all'] : [...document.querySelectorAll('input[name="uperm"]:checked')].map(c => c.value);

        await DB.save('employees', {
          ...user,
          name,
          email,
          tier: document.getElementById('u-tier').value.trim(),
          active: document.getElementById('u-act').checked,
          permissions: perms
        });
        await Audit.log(isEdit ? 'USER_UPDATED' : 'USER_CREATED', 'settings', email);
        Utils.closeModal();
        Utils.toast('User saved!');
        renderSettings(container, 'users');
      };
    };

    document.getElementById('btn-add-usr').onclick = () => openUserModal();
    document.getElementById('btn-exp-usr').onclick = () => ExcelTool.exportJSON(employees, 'WMS_Users.xlsx', 'Users');
    panel.querySelectorAll('[data-ed-u]').forEach(b => b.onclick = () => openUserModal(employees.find(x => x.id === b.dataset.edU)));
    panel.querySelectorAll('[data-dl-u]').forEach(b => b.onclick = async () => {
      if (confirm('Delete user?')) { await DB.remove('employees', b.dataset.dlU); renderSettings(container, 'users'); }
    });
  }

  // 3. TELEGRAM BOT ALERTS
  else if (initialTab === 'telegram') {
    const cfg = await TelegramAlert.getConfig();
    panel.innerHTML = `
      <form id="f-tg" class="card p-5 max-w-2xl space-y-4 text-xs">
        <div class="border-b pb-2">
          <h3 class="font-bold text-base"><i class="fa-solid fa-paper-plane text-sky-600 mr-1.5"></i>Telegram Bot Alerts</h3>
          <p class="text-slate-500">Get instant Telegram notifications whenever Stock IN, Stock OUT, or Transfers occur.</p>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div><label class="font-semibold block mb-1">Bot Token</label><input name="botToken" value="${cfg.botToken}" class="input-field font-mono" placeholder="123456789:ABCdef..."></div>
          <div><label class="font-semibold block mb-1">Chat / Group ID</label><input name="chatId" value="${cfg.chatId}" class="input-field font-mono" placeholder="-1001234567890"></div>
        </div>
        <div class="p-3 bg-slate-50 rounded-xl border space-y-2 font-semibold">
          <label class="flex items-center gap-2"><input type="checkbox" name="enabled" ${cfg.enabled ? 'checked' : ''}> Enable Telegram Alerts</label>
          <label class="flex items-center gap-2"><input type="checkbox" name="onStockIn" ${cfg.onStockIn ? 'checked' : ''}> Notify on Stock IN</label>
          <label class="flex items-center gap-2"><input type="checkbox" name="onStockOut" ${cfg.onStockOut ? 'checked' : ''}> Notify on Stock OUT &amp; Transfer</label>
        </div>
        <div class="flex gap-2">
          <button type="submit" class="btn-primary"><i class="fa-solid fa-floppy-disk"></i> Save Telegram Settings</button>
          <button type="button" id="btn-tg-test" class="btn-secondary"><i class="fa-solid fa-paper-plane text-sky-600"></i> Send Test Message</button>
        </div>
      </form>
    `;

    const form = document.getElementById('f-tg');
    const readTg = () => {
      const fd = new FormData(form);
      return {
        botToken: String(fd.get('botToken') || '').trim(),
        chatId: String(fd.get('chatId') || '').trim(),
        enabled: fd.get('enabled') === 'on',
        onStockIn: fd.get('onStockIn') === 'on',
        onStockOut: fd.get('onStockOut') === 'on'
      };
    };

    document.getElementById('btn-tg-test').onclick = async () => {
      try {
        await TelegramAlert.sendMessage(`<b>SmartWMS v3.0</b>\nTest alert successful at ${Utils.nowStr()}`, { ...readTg(), enabled: true });
        Utils.toast('Test message sent!');
      } catch (err) {
        Utils.toast('Telegram test failed: ' + err.message, 'error');
      }
    };

    form.onsubmit = async (e) => {
      e.preventDefault();
      await TelegramAlert.saveConfig(readTg());
      Utils.toast('Telegram settings saved!');
    };
  }

  // 4. PRINT & BARCODE STICKER SETUP
  else if (initialTab === 'print') {
    const bc = BarcodeTool.defaultConfig(s.barcodeConfig || {});
    panel.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <form id="f-print" class="card p-5 space-y-3">
          <div class="flex justify-between items-center border-b pb-2">
            <h3 class="font-bold text-sm"><i class="fa-solid fa-file-invoice text-blue-600 mr-1"></i>Voucher &amp; Letterhead Setup</h3>
            <button type="button" id="btn-test-print" class="btn-secondary text-xs"><i class="fa-solid fa-print"></i> Test Print</button>
          </div>
          <div class="grid grid-cols-3 gap-2">
            <div><label class="font-semibold block mb-1">Paper Size</label>
              <select id="pc-paper" class="input-field">
                <option value="A4" ${pc.paperSize !== 'A5' ? 'selected' : ''}>A4</option>
                <option value="A5" ${pc.paperSize === 'A5' ? 'selected' : ''}>A5</option>
              </select>
            </div>
            <div><label class="font-semibold block mb-1">Accent Color</label><input id="pc-color" type="color" class="input-field h-9 p-1" value="${pc.accentColor || '#1e3a8a'}"></div>
            <div><label class="font-semibold block mb-1">Divider Line (px)</label><input id="pc-linepx" type="number" min="0" max="6" class="input-field" value="${pc.headerLinePx ?? 2}"></div>
          </div>
          <div><label class="font-semibold block mb-1">Footer Note</label><textarea id="pc-foot" rows="2" class="input-field">${pc.footerNote || ''}</textarea></div>
          <button type="submit" class="btn-primary w-full justify-center">Save Print Settings</button>
        </form>

        <form id="f-bc" class="card p-5 space-y-3">
          <div class="flex justify-between items-center border-b pb-2">
            <h3 class="font-bold text-sm"><i class="fa-solid fa-barcode text-blue-600 mr-1"></i>QR &amp; Barcode Label Setup (mm)</h3>
            <button type="button" id="btn-test-bc" class="btn-secondary text-xs"><i class="fa-solid fa-print"></i> Test Label</button>
          </div>
          <div>
            <label class="font-semibold block mb-1">Preset</label>
            <select id="bc-preset" class="input-field font-semibold">
              ${BarcodeTool.PAPER_PRESETS.map(p => `<option value="${p.id}" ${bc.paperPreset === p.id ? 'selected' : ''}>${p.name}</option>`).join('')}
            </select>
          </div>
          <div class="grid grid-cols-3 gap-2">
            <div><label class="font-semibold block mb-1">Label Width (mm)</label><input id="bc-w" type="number" step="0.5" class="input-field" value="${bc.labelWidthMm}"></div>
            <div><label class="font-semibold block mb-1">Label Height (mm)</label><input id="bc-h" type="number" step="0.5" class="input-field" value="${bc.labelHeightMm}"></div>
            <div><label class="font-semibold block mb-1">Columns</label><input id="bc-cols" type="number" min="1" max="6" class="input-field" value="${bc.columns}"></div>
          </div>
          <div class="flex flex-wrap gap-4 p-2.5 bg-slate-50 rounded-xl border font-semibold">
            <label class="flex items-center gap-1.5"><input id="bc-sco" type="checkbox" ${bc.showCompany ? 'checked' : ''}> Company</label>
            <label class="flex items-center gap-1.5"><input id="bc-sqr" type="checkbox" ${bc.showQR !== false ? 'checked' : ''}> QR Code</label>
            <label class="flex items-center gap-1.5"><input id="bc-sbdr" type="checkbox" ${bc.showBorder ? 'checked' : ''}> Cut Border</label>
          </div>
          <button type="submit" class="btn-primary w-full justify-center">Save Barcode Setup</button>
        </form>
      </div>
    `;

    document.getElementById('f-print').onsubmit = async (e) => {
      e.preventDefault();
      await DB.save('settings', {
        ...s, id: 'main',
        printConfig: {
          ...pc,
          paperSize: document.getElementById('pc-paper').value,
          accentColor: document.getElementById('pc-color').value,
          headerLinePx: Number(document.getElementById('pc-linepx').value),
          footerNote: document.getElementById('pc-foot').value
        }
      });
      Utils.toast('Print settings saved!');
    };

    document.getElementById('f-bc').onsubmit = async (e) => {
      e.preventDefault();
      await DB.save('settings', {
        ...s, id: 'main',
        barcodeConfig: {
          ...bc,
          paperPreset: document.getElementById('bc-preset').value,
          labelWidthMm: Number(document.getElementById('bc-w').value),
          labelHeightMm: Number(document.getElementById('bc-h').value),
          columns: Number(document.getElementById('bc-cols').value),
          showCompany: document.getElementById('bc-sco').checked,
          showQR: document.getElementById('bc-sqr').checked,
          showBorder: document.getElementById('bc-sbdr').checked
        }
      });
      Utils.toast('Barcode setup saved!');
    };

    document.getElementById('btn-test-bc').onclick = () => {
      BarcodeTool.printLabels({ code: 'UT-1001', name: 'Sample Hydraulic Filter', size: 'Standard' }, 3, s.companyName || 'SmartWMS', bc);
    };
  }

  // 5. ACTIVITY LOG
  else if (initialTab === 'activity') {
    panel.innerHTML = `
      <div class="card p-4 space-y-3 text-xs">
        <div class="flex justify-between items-center">
          <h3 class="font-bold text-sm">System Activity &amp; Audit Trail</h3>
          <button id="btn-exp-al" class="btn-secondary text-xs"><i class="fa-solid fa-file-excel text-emerald-600"></i> Export Log</button>
        </div>
        <div class="max-h-[450px] overflow-y-auto divide-y border rounded-xl">
          ${logs.slice().reverse().map(l => `
            <div class="p-2.5 flex justify-between gap-2 hover:bg-slate-50">
              <div><span class="badge bg-blue-50 text-blue-700 mr-1">${l.module}</span><span class="badge bg-slate-100 text-slate-700 mr-1">${l.action}</span><strong>${l.employeeName}</strong>: ${l.details}</div>
              <span class="text-slate-400 font-mono whitespace-nowrap">${(l.timestamp || '').replace('T', ' ').slice(0, 16)}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    document.getElementById('btn-exp-al').onclick = () => ExcelTool.exportJSON(logs, `WMS_Audit_Log_${Utils.today()}.xlsx`, 'Audit');
  }

  // 6. BACKUP & CACHE MANAGER
  else if (initialTab === 'backup') {
    const stats = DB.getCacheStats();
    panel.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div class="card p-5 space-y-3">
          <h3 class="font-bold text-sm">Full JSON Database Backup &amp; Restore</h3>
          <p class="text-slate-500">Download a complete JSON backup of all items, transactions, locations, categories, and settings.</p>
          <div class="flex gap-2">
            <button id="btn-bk-down" class="btn-primary text-xs"><i class="fa-solid fa-download"></i> Download Full JSON Backup</button>
            <label class="btn-secondary text-xs cursor-pointer"><i class="fa-solid fa-upload text-blue-600"></i> Restore JSON<input type="file" id="inp-bk-up" accept=".json" class="hidden"></label>
          </div>
        </div>

        <div class="card p-5 space-y-3">
          <div class="flex justify-between items-center">
            <h3 class="font-bold text-sm"><i class="fa-solid fa-gauge-high text-emerald-600 mr-1"></i>IndexedDB Cache Optimizer</h3>
            <span class="badge bg-emerald-100 text-emerald-700">${stats.totalCachedDocs} docs cached • ${stats.readsThisSession} reads</span>
          </div>
          <p class="text-slate-500">Minimizes Firestore read costs and makes all screens load instantaneously.</p>
          <div class="flex items-center gap-2">
            <label class="font-semibold">Cache TTL (mins):</label>
            <input id="inp-ttl" type="number" min="0" max="1440" class="input-field w-24" value="${stats.ttlMinutes}">
            <button id="btn-save-ttl" class="btn-secondary">Save</button>
            <button id="btn-clr-cache" class="btn-secondary text-amber-700">Clear Cache</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-bk-down').onclick = async () => {
      const payload = {};
      for (const col of [...WMS_COLLECTIONS, 'settings', 'employees']) {
        payload[col] = await DB.getAll(col).catch(() => []);
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `SmartWMS_Backup_${Utils.today()}.json`;
      a.click();
    };

    document.getElementById('inp-bk-up').onchange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const r = new FileReader();
      r.onload = async (ev) => {
        try {
          const data = JSON.parse(ev.target.result);
          for (const [col, rows] of Object.entries(data)) {
            if (Array.isArray(rows) && rows.length) await DB.batchSave(col, rows);
          }
          await DB.clearCache();
          Utils.toast('Backup restored! Reloading...');
          setTimeout(() => window.location.reload(), 900);
        } catch (err) {
          Utils.toast('Restore error: ' + err.message, 'error');
        }
      };
      r.readAsText(file);
    };

    document.getElementById('btn-save-ttl').onclick = () => {
      DB.setCacheTtlMinutes(document.getElementById('inp-ttl').value);
      Utils.toast('Cache TTL updated!');
    };
    document.getElementById('btn-clr-cache').onclick = async () => {
      await DB.clearCache();
      Utils.toast('Local cache cleared!');
      renderSettings(container, 'backup');
    };
  }
}