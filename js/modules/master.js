// === START OF js/modules/master.js (ကုတ်အစ) ===
import { DB } from '../core/db.js';
import { Auth } from '../core/auth.js';
import { Utils } from '../core/utils.js';
import { ExcelTool } from '../core/excel.js';
import { BarcodeTool } from '../core/barcode.js';
import { Audit } from '../core/audit.js';

// Helper: Build full 3-layer path for Categories
export function getCategoryPath(c, allCats) {
  if (!c) return '';
  if (!c.level) return c.subcat ? `${c.cat} > ${c.subcat}` : (c.cat || '');
  const name = c.name || c.cat || '';
  if (c.level === 1) return name;
  const p1 = allCats.find(x => x.id === c.parentId);
  if (c.level === 2) return `${p1?.name || p1?.cat || '?'} > ${name}`;
  const p0 = allCats.find(x => x.id === p1?.parentId);
  return `${p0?.name || p0?.cat || '?'} > ${p1?.name || p1?.cat || '?'} > ${name}`;
}

// Helper: Build full 3-layer path for Locations
export function getLocationPath(l, allLocs) {
  if (!l) return '';
  if (!l.level) return l.fullName || (l.sub ? `${l.main} - ${l.sub}` : (l.main || ''));
  if (l.level === 1) return l.name;
  const p1 = allLocs.find(x => x.id === l.parentId);
  if (l.level === 2) return `${p1?.name || '?'} > ${l.name}`;
  const p0 = allLocs.find(x => x.id === p1?.parentId);
  return `${p0?.name || '?'} > ${p1?.name || '?'} > ${l.name}`;
}

export async function renderMaster(container, activeTab = 'items') {
  const [items, rawCategories, rawLocations, settingsList] = await Promise.all([
    DB.getAll('items'),
    DB.getAll('categories'),
    DB.getAll('locations'),
    DB.getAll('settings')
  ]);
  const s = settingsList[0] || {};
  const canEdit = Auth.can('all') || Auth.can('master');

  const categories = rawCategories.map(c => ({
    ...c,
    level: c.level || (c.subcat ? 2 : 1),
    name: c.name || c.subcat || c.cat || ''
  }));

  const locations = rawLocations.map(l => ({
    ...l,
    level: l.level || (l.sub ? 2 : 1),
    name: l.name || l.sub || l.main || ''
  }));

  container.innerHTML = `
    <div class="card p-2 mb-4 flex gap-1.5 overflow-x-auto">
      <button data-mtab="items" class="tab-btn ${activeTab === 'items' ? 'active' : ''}"><i class="fa-solid fa-boxes-stacked"></i> Items Catalog (${items.length})</button>
      <button data-mtab="locations" class="tab-btn ${activeTab === 'locations' ? 'active' : ''}"><i class="fa-solid fa-warehouse"></i> Locations 3-Layer (${locations.length})</button>
      <button data-mtab="categories" class="tab-btn ${activeTab === 'categories' ? 'active' : ''}"><i class="fa-solid fa-sitemap"></i> Categories 3-Layer (${categories.length})</button>
    </div>
    <div id="master-panel"></div>
  `;

  container.querySelectorAll('[data-mtab]').forEach(btn => {
    btn.onclick = () => renderMaster(container, btn.dataset.mtab);
  });

  const panel = document.getElementById('master-panel');

  // ==========================================
  // TAB 1: ITEMS CATALOG
  // ==========================================
  if (activeTab === 'items') {
    const uniqueCats = [...new Set(items.map(i => i.cat).filter(Boolean))];
    panel.innerHTML = `
      <div class="card p-4 space-y-3">
        <div class="flex flex-wrap gap-2 justify-between items-center">
          <div class="flex flex-wrap gap-2 items-center">
            <input id="itm-q" class="input-field text-xs w-56" placeholder="Search code, name, other name...">
            <select id="itm-cat" class="input-field text-xs w-44">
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
                <th class="p-2.5">Category Path</th>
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

      document.getElementById('itm-tbody').innerHTML = filtered.length ? filtered.map(it => {
        const catDisplay = [it.cat, it.subcat, it.childcat].filter(Boolean).join(' › ') || '-';
        return `
          <tr class="hover:bg-slate-50">
            <td class="p-2.5">
              ${it.photoUrl
                ? `<img src="${it.photoUrl}" class="prod-thumb">`
                : `<div class="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400"><i class="fa-solid fa-box"></i></div>`}
            </td>
            <td class="p-2.5 font-mono font-bold text-blue-700">${it.code}</td>
            <td class="p-2.5">
              <div class="font-bold text-slate-800">${it.name}</div>
              ${it.other ? `<div class="text-[11px] text-slate-500">${it.other}</div>` : ''}
            </td>
            <td class="p-2.5 text-slate-600">${catDisplay}</td>
            <td class="p-2.5">${[it.size, it.unit].filter(Boolean).join(' / ') || '-'}</td>
            <td class="p-2.5 text-right font-semibold">${it.minStock || 0}</td>
            <td class="p-2.5"><span class="badge ${(it.status || 'Active') === 'Active' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${it.status || 'Active'}</span></td>
            <td class="p-2.5 text-right whitespace-nowrap space-x-2">
              <button data-pr-itm="${it.code}" class="text-indigo-600 font-semibold" title="Print QR & Barcode"><i class="fa-solid fa-qrcode"></i> Label</button>
              ${canEdit ? `<button data-ed-itm="${it.code}" class="text-blue-600 font-semibold">Edit</button>` : ''}
            </td>
          </tr>
        `;
      }).join('') : `<tr><td colspan="8" class="p-6 text-center text-slate-400">No items found.</td></tr>`;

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
      const it = existing || { code: '', name: '', cat: '', subcat: '', childcat: '', size: '', unit: 'PCS', minStock: 0, other: '', desc_text: '', remark: '', photoUrl: '', status: 'Active' };
      const l1Names = [...new Set(categories.filter(c => c.level === 1).map(c => c.name))];

      Utils.openModal(isEdit ? `Edit Item: ${it.code}` : 'Create New Item', `
        <form id="f-item" class="space-y-3 text-xs">
          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div><label class="font-semibold block mb-1">Item Code *</label><input id="im-code" class="input-field font-mono uppercase" value="${it.code}" ${isEdit ? 'readonly' : ''} required></div>
            <div class="md:col-span-2"><label class="font-semibold block mb-1">Item Name *</label><input id="im-name" class="input-field" value="${it.name}" required></div>
            <div>
              <label class="font-semibold block mb-1">Layer 1: Main Category *</label>
              <input id="im-cat" list="cat-l1-dl" class="input-field" value="${it.cat}" required>
              <datalist id="cat-l1-dl">${l1Names.map(c => `<option value="${c}">`).join('')}</datalist>
            </div>
            <div>
              <label class="font-semibold block mb-1">Layer 2: Sub-Category</label>
              <input id="im-subcat" list="cat-l2-dl" class="input-field" value="${it.subcat || ''}">
              <datalist id="cat-l2-dl"></datalist>
            </div>
            <div>
              <label class="font-semibold block mb-1">Layer 3: Child Category</label>
              <input id="im-childcat" list="cat-l3-dl" class="input-field" value="${it.childcat || ''}">
              <datalist id="cat-l3-dl"></datalist>
            </div>
            <div><label class="font-semibold block mb-1">Size / Spec</label><input id="im-size" class="input-field" value="${it.size || ''}"></div>
            <div><label class="font-semibold block mb-1">Unit (PCS/BOX/SET)</label><input id="im-unit" class="input-field" value="${it.unit || 'PCS'}"></div>
            <div><label class="font-semibold block mb-1">Min Stock Alert Level</label><input id="im-min" type="number" min="0" class="input-field" value="${it.minStock || 0}"></div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div><label class="font-semibold block mb-1">Other Name / Alias</label><input id="im-other" class="input-field" value="${it.other || ''}"></div>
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
            <div class="flex-1 space-y-1.5">
              <label class="font-semibold block">Item Photo (Auto-compressed for fast Firestore storage)</label>
              <div class="flex flex-wrap items-center gap-2">
                <input type="file" id="im-file" accept="image/*" class="text-xs">
                ${it.photoUrl ? `<button type="button" id="im-clear-photo" class="text-rose-600 font-semibold text-[11px] hover:underline">Remove Photo</button>` : ''}
              </div>
            </div>
          </div>

          <div><label class="font-semibold block mb-1">Remark</label><textarea id="im-remark" rows="2" class="input-field">${it.remark || ''}</textarea></div>
          <button type="submit" id="btn-im-save" class="btn-primary w-full justify-center py-2.5">Save Item</button>
        </form>
      `, 'lg');

      let currentPhotoUrl = it.photoUrl || '';
      const syncCatLists = () => {
        const l1Val = document.getElementById('im-cat').value.trim();
        const l2Val = document.getElementById('im-subcat').value.trim();
        const l1Obj = categories.find(c => c.level === 1 && c.name.toLowerCase() === l1Val.toLowerCase());
        const l2List = categories.filter(c => c.level === 2 && (!l1Obj || c.parentId === l1Obj.id));
        document.getElementById('cat-l2-dl').innerHTML = [...new Set(l2List.map(x => x.name))].map(n => `<option value="${n}">`).join('');

        const l2Obj = l2List.find(c => c.name.toLowerCase() === l2Val.toLowerCase());
        const l3List = categories.filter(c => c.level === 3 && (!l2Obj || c.parentId === l2Obj.id));
        document.getElementById('cat-l3-dl').innerHTML = [...new Set(l3List.map(x => x.name))].map(n => `<option value="${n}">`).join('');
      };
      syncCatLists();
      document.getElementById('im-cat').oninput = syncCatLists;
      document.getElementById('im-subcat').oninput = syncCatLists;

      // Compress image to 420px / 0.72 quality (~30KB Base64) so it saves directly to Firestore without Firebase Storage
      document.getElementById('im-file').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        currentPhotoUrl = await Utils.compressImage(f, 420, 0.72);
        const prev = document.getElementById('im-preview');
        prev.src = currentPhotoUrl;
        prev.classList.remove('hidden');
      };

      const clrBtn = document.getElementById('im-clear-photo');
      if (clrBtn) {
        clrBtn.onclick = () => {
          currentPhotoUrl = '';
          const prev = document.getElementById('im-preview');
          prev.src = '';
          prev.classList.add('hidden');
        };
      }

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

          await DB.save('items', {
            ...it,
            id: code,
            code,
            name: document.getElementById('im-name').value.trim(),
            cat: document.getElementById('im-cat').value.trim(),
            subcat: document.getElementById('im-subcat').value.trim(),
            childcat: document.getElementById('im-childcat').value.trim(),
            size: document.getElementById('im-size').value.trim(),
            unit: document.getElementById('im-unit').value.trim() || 'PCS',
            minStock: Number(document.getElementById('im-min').value) || 0,
            other: document.getElementById('im-other').value.trim(),
            desc_text: document.getElementById('im-desc').value.trim(),
            remark: document.getElementById('im-remark').value.trim(),
            status: document.getElementById('im-status').value,
            photoUrl: currentPhotoUrl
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
            childcat: String(r.childcat || '').trim(),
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

  // ==========================================
  // TAB 2: 3-LAYER LOCATIONS SETUP
  // ==========================================
  else if (activeTab === 'locations') {
    panel.innerHTML = `
      <div class="flex flex-wrap gap-2 justify-between items-center mb-3">
        <div class="flex flex-wrap gap-2">
          ${canEdit ? `<button id="btn-add-loc" class="btn-primary text-xs"><i class="fa-solid fa-plus"></i> Add Location (L1 / L2 / L3)</button>` : ''}
          <button id="btn-exp-loc" class="btn-secondary text-xs"><i class="fa-solid fa-file-excel text-emerald-600"></i> Export</button>
          ${canEdit ? `<label class="btn-secondary text-xs cursor-pointer"><i class="fa-solid fa-file-import text-blue-600"></i> Import<input type="file" id="imp-loc" accept=".xlsx,.csv" class="hidden"></label>` : ''}
        </div>
        <span class="text-xs text-slate-500">Layer 1 (Warehouse) → Layer 2 (Zone/Floor) → Layer 3 (Rack/Bin)</span>
      </div>
      <div class="card overflow-x-auto">
        <table class="w-full text-xs text-left">
          <thead class="bg-slate-50 border-b text-slate-600">
            <tr><th class="p-3">Layer</th><th class="p-3">Location Name</th><th class="p-3">Full 3-Layer Path</th><th class="p-3 text-right">Actions</th></tr>
          </thead>
          <tbody class="divide-y">
            ${locations.sort((a, b) => a.level - b.level || getLocationPath(a, locations).localeCompare(getLocationPath(b, locations))).map(l => `
              <tr class="hover:bg-slate-50">
                <td class="p-3"><span class="badge ${l.level === 1 ? 'bg-blue-100 text-blue-800' : l.level === 2 ? 'bg-indigo-100 text-indigo-700' : 'bg-emerald-100 text-emerald-700'}">Layer ${l.level}</span></td>
                <td class="p-3 font-bold">${l.name}</td>
                <td class="p-3 font-mono text-slate-600">${getLocationPath(l, locations)}</td>
                <td class="p-3 text-right space-x-2 whitespace-nowrap">
                  ${canEdit ? `<button data-ed-loc="${l.id}" class="text-blue-600 font-semibold">Edit</button>` : ''}
                  ${canEdit ? `<button data-dl-loc="${l.id}" class="text-rose-600">Delete</button>` : ''}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    const openLocModal = (existing = null) => {
      const l = existing || { name: '', level: 1, parentId: '' };
      Utils.openModal(existing ? 'Edit Location' : 'Add 3-Layer Warehouse Location', `
        <form id="f-loc" class="space-y-3 text-xs">
          <div>
            <label class="font-semibold block mb-1">Location Layer</label>
            <select id="loc-lvl" class="input-field">
              <option value="1" ${l.level === 1 ? 'selected' : ''}>Layer 1 — Main Warehouse / Branch</option>
              <option value="2" ${l.level === 2 ? 'selected' : ''}>Layer 2 — Zone / Floor / Aisle (Under L1)</option>
              <option value="3" ${l.level === 3 ? 'selected' : ''}>Layer 3 — Rack / Shelf / Bin (Under L2)</option>
            </select>
          </div>
          <div id="loc-par-wrap" class="${l.level === 1 ? 'hidden' : ''}">
            <label class="font-semibold block mb-1">Parent Location</label>
            <select id="loc-par" class="input-field"></select>
          </div>
          <div><label class="font-semibold block mb-1">Location Name *</label><input id="loc-name" class="input-field" value="${l.name}" placeholder="e.g. Warehouse A / Zone 1 / Rack-B2" required></div>
          <button type="submit" class="btn-primary w-full justify-center">Save Location</button>
        </form>
      `, 'md');

      const fillParents = () => {
        const lvl = Number(document.getElementById('loc-lvl').value);
        const wrap = document.getElementById('loc-par-wrap');
        const sel = document.getElementById('loc-par');
        wrap.classList.toggle('hidden', lvl === 1);
        if (lvl > 1) {
          const parents = locations.filter(x => x.level === lvl - 1 && x.id !== l.id);
          sel.innerHTML = parents.map(p => `<option value="${p.id}" ${p.id === l.parentId ? 'selected' : ''}>${getLocationPath(p, locations)}</option>`).join('');
        }
      };
      document.getElementById('loc-lvl').onchange = fillParents;
      fillParents();

      document.getElementById('f-loc').onsubmit = async (e) => {
        e.preventDefault();
        const level = Number(document.getElementById('loc-lvl').value);
        const parentId = level === 1 ? '' : document.getElementById('loc-par').value;
        if (level > 1 && !parentId) return Utils.toast(`Create a Layer ${level - 1} location first`, 'error');
        const name = document.getElementById('loc-name').value.trim();
        const saved = await DB.save('locations', { ...l, name, level, parentId });
        const fullName = getLocationPath(saved, [...locations.filter(x => x.id !== saved.id), saved]);
        await DB.save('locations', { ...saved, fullName });
        Utils.closeModal();
        Utils.toast('Location saved!');
        renderMaster(container, 'locations');
      };
    };

    if (document.getElementById('btn-add-loc')) document.getElementById('btn-add-loc').onclick = () => openLocModal();
    document.getElementById('btn-exp-loc').onclick = () => ExcelTool.exportJSON(
      locations.map(l => ({ ID: l.id, Layer: l.level, Name: l.name, FullPath: getLocationPath(l, locations) })),
      `Locations_3Layer_${Utils.today()}.xlsx`,
      'Locations'
    );
    if (document.getElementById('imp-loc')) {
      document.getElementById('imp-loc').onchange = (e) => ExcelTool.importFile(e.target.files[0], async (rows) => {
        let cur = [...locations];
        const ensure = async (name, level, parentId) => {
          let found = cur.find(x => x.level === level && x.parentId === parentId && x.name.toLowerCase() === name.toLowerCase());
          if (!found) {
            found = await DB.save('locations', { name, level, parentId });
            cur.push(found);
          }
          return found;
        };
        for (const r of rows) {
          if (r.Layer1) {
            const l1 = await ensure(String(r.Layer1).trim(), 1, '');
            if (r.Layer2) {
              const l2 = await ensure(String(r.Layer2).trim(), 2, l1.id);
              if (r.Layer3) await ensure(String(r.Layer3).trim(), 3, l2.id);
            }
          }
        }
        renderMaster(container, 'locations');
      });
    }
    panel.querySelectorAll('[data-ed-loc]').forEach(b => b.onclick = () => openLocModal(locations.find(x => x.id === b.dataset.edLoc)));
    panel.querySelectorAll('[data-dl-loc]').forEach(b => b.onclick = async () => {
      if (confirm('Delete location?')) { await DB.remove('locations', b.dataset.dlLoc); renderMaster(container, 'locations'); }
    });
  }

  // ==========================================
  // TAB 3: 3-LAYER PRODUCT CATEGORIES SETUP
  // ==========================================
  else if (activeTab === 'categories') {
    panel.innerHTML = `
      <div class="flex flex-wrap gap-2 justify-between items-center mb-3">
        <div class="flex flex-wrap gap-2">
          ${canEdit ? `<button id="btn-add-cat" class="btn-primary text-xs"><i class="fa-solid fa-plus"></i> Add Category (L1 / L2 / L3)</button>` : ''}
          <button id="btn-exp-cat" class="btn-secondary text-xs"><i class="fa-solid fa-file-excel text-emerald-600"></i> Export</button>
          ${canEdit ? `<label class="btn-secondary text-xs cursor-pointer"><i class="fa-solid fa-file-import text-blue-600"></i> Import<input type="file" id="imp-cat" accept=".xlsx,.csv" class="hidden"></label>` : ''}
        </div>
        <span class="text-xs text-slate-500">Layer 1 (Main) → Layer 2 (Sub) → Layer 3 (Child)</span>
      </div>
      <div class="card overflow-x-auto">
        <table class="w-full text-xs text-left">
          <thead class="bg-slate-50 border-b text-slate-600">
            <tr><th class="p-3">Layer</th><th class="p-3">Category Name</th><th class="p-3">Full 3-Layer Path</th><th class="p-3 text-right">Actions</th></tr>
          </thead>
          <tbody class="divide-y">
            ${categories.sort((a, b) => a.level - b.level || getCategoryPath(a, categories).localeCompare(getCategoryPath(b, categories))).map(c => `
              <tr class="hover:bg-slate-50">
                <td class="p-3"><span class="badge ${c.level === 1 ? 'bg-blue-100 text-blue-800' : c.level === 2 ? 'bg-indigo-100 text-indigo-700' : 'bg-emerald-100 text-emerald-700'}">Layer ${c.level}</span></td>
                <td class="p-3 font-bold">${c.name}</td>
                <td class="p-3 text-slate-600">${getCategoryPath(c, categories)}</td>
                <td class="p-3 text-right space-x-2 whitespace-nowrap">
                  ${canEdit ? `<button data-ed-cat="${c.id}" class="text-blue-600 font-semibold">Edit</button>` : ''}
                  ${canEdit ? `<button data-dl-cat="${c.id}" class="text-rose-600">Delete</button>` : ''}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    const openCatModal = (existing = null) => {
      const c = existing || { name: '', level: 1, parentId: '' };
      Utils.openModal(existing ? 'Edit Category' : 'Add 3-Layer Product Category', `
        <form id="f-cat" class="space-y-3 text-xs">
          <div>
            <label class="font-semibold block mb-1">Category Layer</label>
            <select id="cat-lvl" class="input-field">
              <option value="1" ${c.level === 1 ? 'selected' : ''}>Layer 1 — Main Category</option>
              <option value="2" ${c.level === 2 ? 'selected' : ''}>Layer 2 — Sub Category (Under L1)</option>
              <option value="3" ${c.level === 3 ? 'selected' : ''}>Layer 3 — Child Category (Under L2)</option>
            </select>
          </div>
          <div id="cat-par-wrap" class="${c.level === 1 ? 'hidden' : ''}">
            <label class="font-semibold block mb-1">Parent Category</label>
            <select id="cat-par" class="input-field"></select>
          </div>
          <div><label class="font-semibold block mb-1">Category Name *</label><input id="cat-name" class="input-field" value="${c.name}" required></div>
          <button type="submit" class="btn-primary w-full justify-center">Save Category</button>
        </form>
      `, 'md');

      const fillParents = () => {
        const lvl = Number(document.getElementById('cat-lvl').value);
        const wrap = document.getElementById('cat-par-wrap');
        const sel = document.getElementById('cat-par');
        wrap.classList.toggle('hidden', lvl === 1);
        if (lvl > 1) {
          const parents = categories.filter(x => x.level === lvl - 1 && x.id !== c.id);
          sel.innerHTML = parents.map(p => `<option value="${p.id}" ${p.id === c.parentId ? 'selected' : ''}>${getCategoryPath(p, categories)}</option>`).join('');
        }
      };
      document.getElementById('cat-lvl').onchange = fillParents;
      fillParents();

      document.getElementById('f-cat').onsubmit = async (e) => {
        e.preventDefault();
        const level = Number(document.getElementById('cat-lvl').value);
        const parentId = level === 1 ? '' : document.getElementById('cat-par').value;
        if (level > 1 && !parentId) return Utils.toast(`Create a Layer ${level - 1} category first`, 'error');
        const name = document.getElementById('cat-name').value.trim();
        await DB.save('categories', { ...c, name, cat: name, level, parentId });
        Utils.closeModal();
        Utils.toast('Category saved!');
        renderMaster(container, 'categories');
      };
    };

    if (document.getElementById('btn-add-cat')) document.getElementById('btn-add-cat').onclick = () => openCatModal();
    document.getElementById('btn-exp-cat').onclick = () => ExcelTool.exportJSON(
      categories.map(c => ({ ID: c.id, Layer: c.level, Name: c.name, Path: getCategoryPath(c, categories) })),
      `Categories_3Layer_${Utils.today()}.xlsx`,
      'Categories'
    );
    if (document.getElementById('imp-cat')) {
      document.getElementById('imp-cat').onchange = (e) => ExcelTool.importFile(e.target.files[0], async (rows) => {
        let cur = [...categories];
        const ensure = async (name, level, parentId) => {
          let found = cur.find(x => x.level === level && x.parentId === parentId && x.name.toLowerCase() === name.toLowerCase());
          if (!found) {
            found = await DB.save('categories', { name, cat: name, level, parentId });
            cur.push(found);
          }
          return found;
        };
        for (const r of rows) {
          if (r.Layer1) {
            const l1 = await ensure(String(r.Layer1).trim(), 1, '');
            if (r.Layer2) {
              const l2 = await ensure(String(r.Layer2).trim(), 2, l1.id);
              if (r.Layer3) await ensure(String(r.Layer3).trim(), 3, l2.id);
            }
          }
        }
        renderMaster(container, 'categories');
      });
    }
    panel.querySelectorAll('[data-ed-cat]').forEach(b => b.onclick = () => openCatModal(categories.find(x => x.id === b.dataset.edCat)));
    panel.querySelectorAll('[data-dl-cat]').forEach(b => b.onclick = async () => {
      if (confirm('Delete category?')) { await DB.remove('categories', b.dataset.dlCat); renderMaster(container, 'categories'); }
    });
  }

  Utils.enableTableSort(panel);
}
// === END OF js/modules/master.js (ကုတ်အဆုံး) ===
