import { db } from '../config/firebase-config.js';
import {
  collection, doc, getDocs, setDoc, deleteDoc, writeBatch
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const IDB_NAME = 'smartwms_cache_v3';
const IDB_STORE = 'collections';
const TTL_KEY = 'smartwms_cache_ttl_mins';

const memCache = new Map();
let readsThisSession = 0;

function openIDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE, { keyPath: 'col' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(col) {
  try {
    const idb = await openIDB();
    return await new Promise((resolve) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(col);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch (_) {
    return null;
  }
}

async function idbSet(col, rows) {
  try {
    const idb = await openIDB();
    await new Promise((resolve) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({ col, rows, updatedAt: Date.now() });
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  } catch (_) {}
}

export const DB = {
  getCacheTtlMinutes() {
    const v = localStorage.getItem(TTL_KEY);
    return v !== null ? Number(v) : 15;
  },

  setCacheTtlMinutes(mins) {
    localStorage.setItem(TTL_KEY, String(Math.max(0, Number(mins) || 0)));
  },

  getCacheStats() {
    let totalCachedDocs = 0;
    memCache.forEach(entry => { totalCachedDocs += (entry.rows?.length || 0); });
    return {
      cachedCollections: memCache.size,
      totalCachedDocs,
      readsThisSession,
      ttlMinutes: this.getCacheTtlMinutes()
    };
  },

  async clearCache() {
    memCache.clear();
    try {
      const idb = await openIDB();
      await new Promise((resolve) => {
        const tx = idb.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).clear();
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    } catch (_) {}
  },

  async getAll(colName, forceRefresh = false) {
    const ttlMs = this.getCacheTtlMinutes() * 60 * 1000;
    const now = Date.now();

    if (!forceRefresh && ttlMs > 0) {
      const mem = memCache.get(colName);
      if (mem && (now - mem.updatedAt) < ttlMs) {
        return mem.rows;
      }
      const disk = await idbGet(colName);
      if (disk && (now - disk.updatedAt) < ttlMs) {
        memCache.set(colName, { rows: disk.rows, updatedAt: disk.updatedAt });
        return disk.rows;
      }
    }

    const snap = await getDocs(collection(db, colName));
    readsThisSession += snap.size || 1;
    const rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    memCache.set(colName, { rows, updatedAt: now });
    await idbSet(colName, rows);
    return rows;
  },

  async save(colName, data) {
    const id = data.id ? String(data.id) : `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const payload = { ...data, id, updatedAt: new Date().toISOString() };
    await setDoc(doc(db, colName, id), payload, { merge: true });

    const existing = await this.getAll(colName).catch(() => []);
    const idx = existing.findIndex(r => r.id === id);
    const next = [...existing];
    if (idx >= 0) next[idx] = payload;
    else next.push(payload);
    memCache.set(colName, { rows: next, updatedAt: Date.now() });
    await idbSet(colName, next);
    return payload;
  },

  async batchSave(colName, items) {
    if (!items || !items.length) return;
    const chunkSize = 450;
    const savedMap = new Map();

    for (let i = 0; i < items.length; i += chunkSize) {
      const chunk = items.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      chunk.forEach(item => {
        const id = item.id ? String(item.id) : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const payload = { ...item, id, updatedAt: new Date().toISOString() };
        batch.set(doc(db, colName, id), payload, { merge: true });
        savedMap.set(id, payload);
      });
      await batch.commit();
    }

    const existing = await this.getAll(colName).catch(() => []);
    const mergedMap = new Map(existing.map(r => [r.id, r]));
    savedMap.forEach((val, key) => mergedMap.set(key, val));
    const next = Array.from(mergedMap.values());

    memCache.set(colName, { rows: next, updatedAt: Date.now() });
    await idbSet(colName, next);
  },

  async remove(colName, id) {
    await deleteDoc(doc(db, colName, String(id)));
    const existing = await this.getAll(colName).catch(() => []);
    const next = existing.filter(r => r.id !== String(id));
    memCache.set(colName, { rows: next, updatedAt: Date.now() });
    await idbSet(colName, next);
  }
};