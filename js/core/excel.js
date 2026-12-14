import { Utils } from './utils.js';

export const ExcelTool = {
  exportJSON(rows, filename = 'Export.xlsx', sheetName = 'Sheet1') {
    if (!window.XLSX) return Utils.toast('XLSX library not loaded', 'error');
    if (!rows || !rows.length) return Utils.toast('No data to export', 'warning');
    const ws = window.XLSX.utils.json_to_sheet(rows);
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, sheetName);
    window.XLSX.writeFile(wb, filename);
    Utils.toast(`Exported ${filename}`);
  },

  importFile(file, callback) {
    if (!file || !window.XLSX) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const wb = window.XLSX.read(e.target.result, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = window.XLSX.utils.sheet_to_json(ws, { defval: '' });
        await callback(rows);
        Utils.toast(`Imported ${rows.length} row(s) successfully!`);
      } catch (err) {
        Utils.toast('Import failed: ' + err.message, 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  }
};