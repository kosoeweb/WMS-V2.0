const LANG_KEY = 'smartwms_lang';

const DICT = {
  en: {
    nav_dashboard: 'BI Dashboard',
    nav_transactions: 'Transactions',
    nav_master: 'Master Data',
    nav_reports: 'Reports & Ledger',
    nav_checker: 'Stock Checker',
    nav_settings: 'System Settings',
    sync_cloud: 'Sync Cloud',
    logout: 'Logout',
    set_company: 'Company',
    set_users: 'Users & Roles',
    set_telegram: 'Telegram Alerts',
    set_categories: 'Categories',
    set_warehouses: 'Locations',
    set_print: 'Print & Barcode',
    set_activity: 'Activity Log',
    set_backup: 'Backup & Cache',
    kpi_total_items: 'Active SKUs',
    kpi_total_stock: 'Total Units in Stock',
    kpi_today_in: 'Today Stock IN',
    kpi_today_out: 'Today Stock OUT',
    kpi_low_stock: 'Low Stock Alerts',
    txn_in: 'STOCK IN (+)',
    txn_out: 'STOCK OUT (-)',
    txn_transfer: 'STOCK TRANSFER (→)',
    scan_barcode: 'Scan Barcode / QR',
    export_excel: 'Export Excel',
    import_excel: 'Import Excel'
  },
  my: {
    nav_dashboard: 'BI ဒက်ရှ်ဘုတ်',
    nav_transactions: 'အဝင်/အထွက် စာရင်း',
    nav_master: 'ပစ္စည်းနှင့် တည်နေရာ',
    nav_reports: 'အစီရင်ခံစာများ',
    nav_checker: 'လက်ကျန်စစ်ရန် (QR)',
    nav_settings: 'စနစ်ဆက်တင်များ',
    sync_cloud: 'ဒေတာပြန်ယူမည်',
    logout: 'ထွက်မည်',
    set_company: 'ကုမ္ပဏီ အချက်အလက်',
    set_users: 'အသုံးပြုသူနှင့် လုပ်ပိုင်ခွင့်',
    set_telegram: 'Telegram အသိပေးချက်',
    set_categories: 'ပစ္စည်းအမျိုးအစား',
    set_warehouses: 'ဂိုဒေါင်/တည်နေရာ',
    set_print: 'ပရင့်နှင့် ဘားကုဒ်',
    set_activity: 'လုပ်ဆောင်မှုမှတ်တမ်း',
    set_backup: 'Backup နှင့် Cache',
    kpi_total_items: 'ပစ္စည်းအမျိုးအစား စုစုပေါင်း',
    kpi_total_stock: 'လက်ကျန်အရေအတွက် စုစုပေါင်း',
    kpi_today_in: 'ယနေ့ အဝင် (IN)',
    kpi_today_out: 'ယနေ့ အထွက် (OUT)',
    kpi_low_stock: 'လက်ကျန်နည်း သတိပေးချက်',
    txn_in: 'ပစ္စည်းအဝင် (+ IN)',
    txn_out: 'ပစ္စည်းအထွက် (- OUT)',
    txn_transfer: 'ဂိုဒေါင်ပြောင်းရွှေ့ (→ TRANSFER)',
    scan_barcode: 'ကင်မရာဖြင့် ဖတ်မည်',
    export_excel: 'Excel ထုတ်မည်',
    import_excel: 'Excel သွင်းမည်'
  }
};

export const i18n = {
  getLang() {
    return localStorage.getItem(LANG_KEY) || 'en';
  },
  setLang(lang) {
    localStorage.setItem(LANG_KEY, lang === 'my' ? 'my' : 'en');
  },
  t(key) {
    const lang = this.getLang();
    return DICT[lang]?.[key] || DICT.en[key] || key;
  }
};