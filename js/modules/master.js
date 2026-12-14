import { DB } from '../core/db.js';
import { Auth } from '../core/auth.js';
import { Utils } from '../core/utils.js';
import { ExcelTool } from '../core/excel.js';
import { BarcodeTool } from '../core/barcode.js';
import { Audit } from '../core/audit.js';
import { storage } from '../config/firebase-config.js';
import { ref, uploadString, getDownloadURL } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js';

export async function renderMaster(container, activeTab = 'items') {
  const [items, categories, locations, settingsList] = await Promise.all([
    DB.getAll('items'),
    DB.getAll('categories'),
    DB.getAll('locations'),
    DB.getAll('settings')
  ]);
  const s = settingsList[0] || {};
  const canEdit = Auth.can('all') || Auth.can('master');

  container.innerHTML = `
    <div class="card p-2 mb-4 flex gap-1.5 overflow-x-auto">
      <button data-mtab="items" class="tab-btn ${activeTab === 'items' ? 'active' : ''}"><i class="fa-solid fa-boxes-stacked mr-1.5"></i>Items Catalog (${items.length})</button>
      <button data-mtab="locations" class="tab-btn ${activeTab === 'locations' ? 'active' : ''}"><i class="fa-solid fa-warehouse mr-1.5"></i>Locations (${locations.length})</button>
      <button data-mtab="categories" class="tab-btn ${activeTab === 'categories' ? 'active' : ''}"><i class="fa-solid fa-sitemap mr-1.5"></i>Categories (${categories.length})</button>
    </div>
    <div id="master-panel"></div>
  `;

  container.querySelectorAll('[data-mtab]').forEach(btn => {
    btn.onclick = () => renderMaster(container, btn.dataset.mtab);
  });

  const panel = document.getElementById('master-panel');

  // TAB 1: ITEMS CATALOG
  if (activeTab === 'items') {
    const uniqueCats = [...new Set(items.map(i => i.cat).filter(Boolean))];
    panel.innerHTML = `
      <div class="card p-4 space-y-3">
        <div class="flex flex-wrap gap-2 justify-between items-center">
          <div class="flex flex-wrap gap-2 items-center">
            <input id="itm-q" class="input-field text-xs w-56" placeholder="Search code, name, other name...">
            <select id="itm-cat" class="input-field text-xs w-40">
              <option value="">All Categories</option>
              ${uniqueCats.map(c => `<option value="${c}">${c}</option>`).join('')}
            </select>
            <select id="itm-st" class="input-field text-xs w-32">
              <option value="Active">Active Only</option>
              <option value="">All Status</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
          <div class="flex flex-wrap gap-2">
            ${canEdit ? `<button id="btn-new-item" class="btn-primary text-xs"><i class="fa-solid fa-plus"></i> Add New Item</button>` : ''}
            <button id="btn-exp-items" class="btn-secondary text-xs"><i class="fa-solid fa-file-excel text-emerald-600"></i> Export</button>
            ${canEdit ? `<label class="btn-secondary text-xs cursor-pointer"><i class="fa-solid fa-file-import text-blue-600"></i> Import<input type="file" id="imp-items" accept=".xlsx,.csv" class="hidden"></label>` : ''}
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left">
            <thead class="bg-slate-50 border-b text-slate-600">
              <tr>
                <th class="p-2.5">Photo</th>
                <th class="p-2.5">Item Code</th>
                <th class="p-2.5">Name / Other Name</th>
                <th class="p-2.5">Category</th>
                <th class="p-2.5">Size / Unit</th>
                <th class="p-2.5 text-right">Min Stock</th>
                <th class="p-2.5">Status</th>
                <th class="p-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody id="itm-tbody" class="divide-y"></tbody>
          </table>
        </div>
      </div>
    `;

    const drawTable = () => {
      const q = document.getElementById('itm-q').value.toLowerCase();
      const cat = document.getElementById('itm-cat').value;
      const st = document.getElementById('itm-st').value;

      const filtered = items.filter(it => {
        if (st && (it.status || 'Active') !== st) return false;
        if (cat && it.cat !== cat) return false;
        if (q && !`${it.code} ${it.name} ${it.other || ''} ${it.desc_text || ''}`.toLowerCase().includes(q)) return false;
        return true;
      }).sort((a, b) => String(a.code).localeCompare(String(b.code)));

      document.getElementById('itm-tbody').innerHTML = filtered.length ? filtered.map(it => `
        <tr class="hover:bg-slate-50">
          <td class="p-2.5">
            ${it.photoUrl
              ? `<img src="${it.photoUrl}" class="w-10 h-10 object-cover rounded-lg border">`
              : `<div class="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400"><i class="fa-solid fa-box"></i></div>`}
          </td>
          <td class="p-2.5 font-mono font-bold text-blue-700">${it.code}</td>
          <td class="p-2.5">
            <div class="font-bold text-slate-800">${it.name}</div>
            ${it.other ? `<div class="text-[11px] text-slate-500">${it.other}</div>` : ''}
          </td>
          <td class="p-2.5"><span class="badge bg-slate-100 text-slate-700">${it.cat || '-'}</span> ${it.subcat ? `<span class="text-slate-400">› ${it.subcat}</span>` : ''}</td>
          <td class="p-2.5">${[it.size, it.unit].filter(Boolean).join(' / ') || '-'}</td>
          <td class="p-2.5 text-right font-semibold">${it.minStock || 0}</td>
          <td class="p-2.5"><span class="badge ${(it.status || 'Active') === 'Active' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${it.status || 'Active'}</span></td>
          <td class="p-2.5 text-right whitespace-nowrap space-x-2">
            <button data-pr-itm="${it.code}" class="text-indigo-600 font-semibold" title="Print QR & Barcode"><i class="fa-solid fa-qrcode"></i> Label</button>
            ${canEdit ? `<button data-ed-itm="${it.code}" class="text-blue-600 font-semibold">Edit</button>` : ''}
          </td>
        </tr>
      `).join('') : `<tr><td colspan="8" class="p-6 text-center text-slate-400">No items found.</td></tr>`;

      panel.querySelectorAll('[data-pr-itm]').forEach(btn => {
        btn.onclick = () => {
          const item = items.find(x => x.code === btn.dataset.prItm);
          const qty = Number(prompt(`How many labels to print for ${item.code}?`, '2')) || 0;
          if (qty > 0) BarcodeTool.printLabels(item, qty, s.companyName || 'SmartWMS', s.barcodeConfig);
        };
      });

      panel.querySelectorAll('[data-ed-itm]').forEach(btn => {
        btn.onclick = () => openItemModal(items.find(x => x.code === btn.dataset.edItm));
      });
    };

    const openItemModal = (existing = null) => {
      const isEdit = !!existing;
      const it = existing || { code: '', name: '', cat: '', subcat: '', size: '', unit: 'PCS', minStock: 0, other: '', desc_text: '', remark: '', photoUrl: '', status: 'Active' };
      const catNames = [...new Set(categories.map(c => c.cat).filter(Boolean))];

      Utils.openModal(isEdit ? `Edit Item: ${it.code}` : 'Create New Item', `
        <form id="f-item" class="space-y-3 text-xs">
          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div><label class="font-semibold block mb-1">Item Code *</label><input id="im-code" class="input-field font-mono uppercase" value="${it.code}" ${isEdit ? 'readonly' : ''} required></div>
            <div class="md:col-span-2"><label class="font-semibold block mb-1">Item Name *</label><input id="im-name" class="input-field" value="${it.name}" required></div>
            <div>
              <label class="font-semibold block mb-1">Category *</label>
              <input id="im-cat" list="cat-dl" class="input-field" value="${it.cat}" required>
              <datalist id="cat-dl">${catNames.map(c => `<option value="${c}">`).join('')}</datalist>
            </div>
            <div>
              <label class="font-semibold block mb-1">Sub-Category</label>
              <input id="im-subcat" list="subcat-dl" class="input-field" value="${it.subcat || ''}">
              <datalist id="subcat-dl"></datalist>
            </div>
            <div><label class="font-semibold block mb-1">Size / Spec</label><input id="im-size" class="input-field" value="${it.size || ''}"></div>
            <div><label class="font-semibold block mb-1">Unit (PCS/BOX/SET)</label><input id="im-unit" class="input-field" value="${it.unit || 'PCS'}"></div>
            <div><label class="font-semibold block mb-1">Min Stock Alert Level</label><input id="im-min" type="number" min="0" class="input-field" value="${it.minStock || 0}"></div>
            <div><label class="font-semibold block mb-1">Other Name / Alias</label><input id="im-other" class="input-field" value="${it.other || ''}"></div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div><label class="font-semibold block mb-1">Description</label><input id="im-desc" class="input-field" value="${it.desc_text || ''}"></div>
            <div>
              <label class="font-semibold block mb-1">Status</label>
              <select id="im-status" class="input-field">
                <option value="Active" ${it.status !== 'Inactive' ? 'selected' : ''}>Active</option>
                <option value="Inactive" ${it.status === 'Inactive' ? 'selected' : ''}>Inactive (Deactivated)</option>
              </select>
            </div>
          </div>

          <div class="flex items-center gap-4 p-3 bg-slate-50 rounded-xl border">
            <img id="im-preview" src="${it.photoUrl || ''}" class="w-16 h-16 object-cover rounded-lg border bg-white ${it.photoUrl ? '' : 'hidden'}">
            <div class="flex-1">
              <label class="font-semibold block mb-1">Item Photo (Auto-compressed)</label>
              <input type="file" id="im-file" accept="image/*" class="text-xs">
            </div>
          </div>

          <div><label class="font-semibold block mb-1">Remark</label><textarea id="im-remark" rows="2" class="input-field">${it.remark || ''}</textarea></div>
          <button type="submit" id="btn-im-save" class="btn-primary w-full justify-center py-2.5">Save Item</button>
        </form>
      `, 'lg');

      let pendingBase64 = '';
      const syncSubcatList = (catVal) => {
        const subs = categories.filter(c => c.cat === catVal && c.subcat).map(c => c.subcat);
        document.getElementById('subcat-dl').innerHTML = [...new Set(subs)].map(sc => `<option value="${sc}">`).join('');
      };
      syncSubcatList(it.cat);
      document.getElementById('im-cat').oninput = (e) => syncSubcatList(e.target.value);

      document.getElementById('im-file').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        pendingBase64 = await Utils.compressImage(f, 700, 0.78);
        const prev = document.getElementById('im-preview');
        prev.src = pendingBase64;
        prev.classList.remove('hidden');
      };

      document.getElementById('f-item').onsubmit = async (e) => {
        e.preventDefault();
        const btn = document.getElementById('btn-im-save');
        btn.disabled = true;
        btn.textContent = 'Saving...';

        try {
          const code = document.getElementById('im-code').value.trim().toUpperCase();
          if (!isEdit && items.some(x => x.code.toUpperCase() === code)) {
            throw new Error(`Item Code ${code} already exists!`);
          }

          let photoUrl = it.photoUrl || '';
          if (pendingBase64) {
            try {
              const sRef = ref(storage, `wms_photos/item_${code}_${Date.now()}.jpg`);
              await uploadString(sRef, pendingBase64, 'data_url');
              photoUrl = await getDownloadURL(sRef);
            } catch (_) {
              photoUrl = pendingBase64;
            }
          }

          await DB.save('items', {
            ...it,
            id: code,
            code,
            name: document.getElementById('im-name').value.trim(),
            cat: document.getElementById('im-cat').value.trim(),
            subcat: document.getElementById('im-subcat').value.trim(),
            size: document.getElementById('im-size').value.trim(),
            unit: document.getElementById('im-unit').value.trim() || 'PCS',
            minStock: Number(document.getElementById('im-min').value) || 0,
            other: document.getElementById('im-other').value.trim(),
            desc_text: document.getElementById('im-desc').value.trim(),
            remark: document.getElementById('im-remark').value.trim(),
            status: document.getElementById('im-status').value,
            photoUrl
          });

          await Audit.log(isEdit ? 'ITEM_UPDATED' : 'ITEM_CREATED', 'master', `${code} - ${document.getElementById('im-name').value.trim()}`);
          Utils.closeModal();
          Utils.toast('Item saved!');
          renderMaster(container, 'items');
        } catch (err) {
          Utils.toast(err.message, 'error');
          btn.disabled = false;
          btn.textContent = 'Save Item';
        }
      };
    };

    ['itm-q', 'itm-cat', 'itm-st'].forEach(id => document.getElementById(id).oninput = drawTable);
    if (document.getElementById('btn-new-item')) document.getElementById('btn-new-item').onclick = () => openItemModal();

    // Base64 photoUrl (>32,767 chars) ကို Excel cell overflow မဖြစ်စေရန် ရှင်းထုတ်ပြီး Export လုပ်ခြင်း
    document.getElementById('btn-exp-items').onclick = () => {
      const cleanRows = items.map(({ photoUrl, ...rest }) => ({
        ...rest,
        photoUrl: String(photoUrl || '').startsWith('http') ? photoUrl : ''
      }));
      ExcelTool.exportJSON(cleanRows, `WMS_Items_${Utils.today()}.xlsx`, 'Items');
    };

    if (document.getElementById('imp-items')) {
      document.getElementById('imp-items').onchange = (e) => ExcelTool.importFile(e.target.files[0], async (rows) => {
        const batchList = rows.filter(r => r.code && r.name).map(r => {
          const code = String(r.code).trim().toUpperCase();
          return {
            id: code, code,
            name: String(r.name).trim(),
            cat: String(r.cat || 'General').trim(),
            subcat: String(r.subcat || '').trim(),
            size: String(r.size || '').trim(),
            unit: String(r.unit || 'PCS').trim(),
            minStock: Number(r.minStock) || 0,
            other: String(r.other || '').trim(),
            desc_text: String(r.desc_text || '').trim(),
            remark: String(r.remark || '').trim(),
            status: r.status || 'Active'
          };
        });
        await DB.batchSave('items', batchList);
        renderMaster(container, 'items');
      });
    }
    drawTable();
  }

  // TAB 2: LOCATIONS
  else if (activeTab === 'locations') {
    panel.innerHTML = `
      <div class="card p-4 space-y-3 max-w-4xl">
        <div class="flex justify-between items-center">
          <h3 class="font-bold text-sm">Warehouse & Bin Locations</h3>
          ${canEdit ? `<button id="btn-add-loc" class="btn-primary text-xs"><i class="fa-solid fa-plus"></i> Add Location</button>` : ''}
        </div>
        <table class="w-full text-xs text-left">
          <thead class="bg-slate-50 border-b text-slate-600">
            <tr><th class="p-2.5">Main Warehouse</th><th class="p-2.5">Sub Location / Rack</th><th class="p-2.5">Full Code</th><th class="p-2.5 text-right">Actions</th></tr>
          </thead>
          <tbody class="divide-y">
            ${locations.map(l => `
              <tr class="hover:bg-slate-50">
                <td class="p-2.5 font-bold">${l.main}</td>
                <td class="p-2.5">${l.sub}</td>
                <td class="p-2.5 font-mono text-blue-700">${l.main} - ${l.sub}</td>
                <td class="p-2.5 text-right">
                  ${canEdit ? `<button data-dl-loc="${l.id}" class="text-rose-600 font-semibold">Delete</button>` : '-'}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
    if (document.getElementById('btn-add-loc')) {
      document.getElementById('btn-add-loc').onclick = () => {
        const mains = [...new Set(locations.map(l => l.main).filter(Boolean))];
        Utils.openModal('Add Warehouse Location', `
          <form id="f-loc" class="space-y-3 text-xs">
            <div>
              <label class="font-semibold block mb-1">Main Warehouse *</label>
              <input id="loc-main" list="loc-m-dl" class="input-field" placeholder="e.g. Warehouse A" required>
              <datalist id="loc-m-dl">${mains.map(m => `<option value="${m}">`).join('')}</datalist>
            </div>
            <div><label class="font-semibold block mb-1">Sub Location / Shelf *</label><input id="loc-sub" class="input-field" placeholder="e.g. Rack-01" required></div>
            <button type="submit" class="btn-primary w-full justify-center">Save Location</button>
          </form>
        `, 'sm');
        document.getElementById('f-loc').onsubmit = async (e) => {
          e.preventDefault();
          const main = document.getElementById('loc-main').value.trim();
          const sub = document.getElementById('loc-sub').value.trim();
          await DB.save('locations', { main, sub, fullName: `${main} - ${sub}` });
          Utils.closeModal();
          Utils.toast('Location added!');
          renderMaster(container, 'locations');
        };
      };
    }
    panel.querySelectorAll('[data-dl-loc]').forEach(b => b.onclick = async () => {
      if (confirm('Delete this location?')) {
        await DB.remove('locations', b.dataset.dlLoc);
        renderMaster(container, 'locations');
      }
    });
  }

  // TAB 3: CATEGORIES
  else if (activeTab === 'categories') {
    panel.innerHTML = `
      <div class="card p-4 space-y-3 max-w-4xl">
        <div class="flex justify-between items-center">
          <h3 class="font-bold text-sm">Product Categories & Sub-Categories</h3>
          ${canEdit ? `<button id="btn-add-cat" class="btn-primary text-xs"><i class="fa-solid fa-plus"></i> Add Category</button>` : ''}
        </div>
        <table class="w-full text-xs text-left">
          <thead class="bg-slate-50 border-b text-slate-600">
            <tr><th class="p-2.5">Main Category</th><th class="p-2.5">Sub-Category</th><th class="p-2.5 text-right">Actions</th></tr>
          </thead>
          <tbody class="divide-y">
            ${categories.map(c => `
              <tr class="hover:bg-slate-50">
                <td class="p-2.5 font-bold">${c.cat}</td>
                <td class="p-2.5 text-slate-600">${c.subcat || '-'}</td>
                <td class="p-2.5 text-right">
                  ${canEdit ? `<button data-dl-cat="${c.id}" class="text-rose-600 font-semibold">Delete</button>` : '-'}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
    if (document.getElementById('btn-add-cat')) {
      document.getElementById('btn-add-cat').onclick = () => {
        const cats = [...new Set(categories.map(c => c.cat).filter(Boolean))];
        Utils.openModal('Add Category Pair', `
          <form id="f-cat" class="space-y-3 text-xs">
            <div>
              <label class="font-semibold block mb-1">Category *</label>
              <input id="c-main" list="c-m-dl" class="input-field" placeholder="e.g. Battery" required>
              <datalist id="c-m-dl">${cats.map(c => `<option value="${c}">`).join('')}</datalist>
            </div>
            <div><label class="font-semibold block mb-1">Sub-Category (Optional)</label><input id="c-sub" class="input-field" placeholder="e.g. Din"></div>
            <button type="submit" class="btn-primary w-full justify-center">Save Category</button>
          </form>
        `, 'sm');
        document.getElementById('f-cat').onsubmit = async (e) => {
          e.preventDefault();
          await DB.save('categories', {
            cat: document.getElementById('c-main').value.trim(),
            subcat: document.getElementById('c-sub').value.trim()
          });
          Utils.closeModal();
          Utils.toast('Category saved!');
          renderMaster(container, 'categories');
        };
      };
    }
    panel.querySelectorAll('[data-dl-cat]').forEach(b => b.onclick = async () => {
      if (confirm('Delete category?')) {
        await DB.remove('categories', b.dataset.dlCat);
        renderMaster(container, 'categories');
      }
    });
  }

  Utils.enableTableSort(panel);
}