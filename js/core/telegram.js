import { DB } from './db.js';

export const TelegramAlert = {
  async getConfig() {
    const list = await DB.getAll('settings').catch(() => []);
    const s = list[0] || {};
    return {
      botToken: '',
      chatId: '',
      enabled: false,
      onStockIn: true,
      onStockOut: true,
      onTransfer: true,
      onLowStock: true,
      ...(s.telegramConfig || {})
    };
  },

  async saveConfig(telegramConfig) {
    const list = await DB.getAll('settings').catch(() => []);
    const s = list[0] || { id: 'main' };
    await DB.save('settings', { ...s, id: s.id || 'main', telegramConfig });
  },

  async sendMessage(htmlText, overrideCfg = null) {
    const cfg = overrideCfg || await this.getConfig();
    if (!cfg.enabled || !cfg.botToken || !cfg.chatId) return;
    const url = `https://api.telegram.org/bot${cfg.botToken}/sendMessage`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: cfg.chatId,
        text: htmlText,
        parse_mode: 'HTML'
      })
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.description || 'Telegram API Error');
    return data;
  }
};