/* === START OF js/core/i18n.js (ကုတ်အစ) === */
const LANG_KEY = 'smartwms_lang';

const DICT = {
  en: {
    // Main Groups
    grp_dash_rep: 'Dashboard & Report',
    grp_txn: 'Transactions',
    grp_master: 'Master Data',
    grp_settings: 'System Settings',

    // Sub Menus
    nav_bi_dashboard: 'BI Dashboard',
    nav_reports: 'Reports & Analytics',
    nav_txn_in: 'Stock IN (+)',
    nav_txn_out: 'Stock OUT (-)',
    nav_txn_transfer: 'Stock Transfer (→)',
    nav_master_items: 'Items Catalog',
    nav_master_locations: 'Locations (3-Layer)',
    nav_master_categories: 'Categories (3-Layer)',
    set_company: 'Company Profile',
    set_users: 'Users & Roles',
    set_telegram: 'Telegram Alerts',
    set_print: 'Print & Barcode',
    set_activity: 'Activity Log',
    set_backup: 'Backup & Cache',

    // Actions & KPIs
    sync_cloud: 'Sync Cloud',
    logout: 'Logout',
    kpi_total_items: 'Active SKUs',
    kpi_total_stock: 'Total Units in Stock',
    kpi_today_in: 'Today Stock IN',
    kpi_today_out: 'Today Stock OUT',
    kpi_low_stock: 'Low Stock Alerts',
    txn_in: 'STOCK IN (+)',
    txn_out: 'STOCK OUT (-)',
    txn_transfer: 'STOCK TRANSFER (→)',
    scan_barcode: 'Scan Barcode / QR'
  },
  my: {
    // Main Groups
    grp_dash_rep: 'ဒက်ရှ်ဘုတ်နှင့် အစီရင်ခံစာ',
    grp_txn: 'အဝင် / အထွက် စာရင်း',
    grp_master: 'ပစ္စည်းနှင့် တည်နေရာ',
    grp_settings: 'စနစ်ဆက်တင်များ',

    // Sub Menus
    nav_bi_dashboard: 'BI ဒက်ရှ်ဘုတ်',
    nav_reports: 'အစီရင်ခံစာ အမျိုးမျိုး',
    nav_txn_in: 'ပစ္စည်းအဝင် (+ IN)',
    nav_txn_out: 'ပစ္စည်းအထွက် (- OUT)',
    nav_txn_transfer: 'ဂိုဒေါင်ပြောင်းရွှေ့ (→)',
    nav_master_items: 'ပစ္စည်းစာရင်း (Items)',
    nav_master_locations: 'တည်နေရာ (၃ ဆင့်)',
    nav_master_categories: 'အမျိုးအစား (၃ ဆင့်)',
    set_company: 'ကုမ္ပဏီ အချက်အလက်',
    set_users: 'အသုံးပြုသူနှင့် လုပ်ပိုင်ခွင့်',
    set_telegram: 'Telegram အသိပေးချက်',
    set_print: 'ပရင့်နှင့် ဘားကုဒ်',
    set_activity: 'လုပ်ဆောင်မှုမှတ်တမ်း',
    set_backup: 'Backup နှင့် Cache',

    // Actions & KPIs
    sync_cloud: 'ဒေတာပြန်ယူမည်',
    logout: 'ထွက်မည်',
    kpi_total_items: 'ပစ္စည်းအမျိုးအစား စုစုပေါင်း',
    kpi_total_stock: 'လက်ကျန်အရေအတွက် စုစုပေါင်း',
    kpi_today_in: 'ယနေ့ အဝင် (IN)',
    kpi_today_out: 'ယနေ့ အထွက် (OUT)',
    kpi_low_stock: 'လက်ကျန်နည်း သတိပေးချက်',
    txn_in: 'ပစ္စည်းအဝင် (+ IN)',
    txn_out: 'ပစ္စည်းအထွက် (- OUT)',
    txn_transfer: 'ဂိုဒေါင်ပြောင်းရွှေ့ (→ TRANSFER)',
    scan_barcode: 'ကင်မရာဖြင့် ဖတ်မည်'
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
/* === END OF js/core/i18n.js (ကုတ်အဆုံး) === */
