import { DB } from './db.js';
import { auth } from '../config/firebase-config.js';

export const Audit = {
  async log(action, module, details) {
    try {
      const user = auth.currentUser;
      await DB.save('auditLogs', {
        action,
        module,
        details,
        employeeName: user?.email || 'System',
        timestamp: new Date().toISOString()
      });
    } catch (_) {}
  }
};