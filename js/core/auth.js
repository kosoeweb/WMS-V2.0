import { auth, getSecondaryAuth } from '../config/firebase-config.js';
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { DB } from './db.js';
import { Utils } from './utils.js';

let currentProfile = null;

export const Auth = {
  getProfile() {
    return currentProfile;
  },

  can(perm) {
    if (!currentProfile) return false;
    const perms = currentProfile.permissions || [];
    return perms.includes('all') || perms.includes(perm);
  },

  async login(email, password) {
    return await signInWithEmailAndPassword(auth, email, password);
  },

  async logout() {
    currentProfile = null;
    await signOut(auth);
  },

  async createEmployeeLogin(email, password) {
    const secAuth = getSecondaryAuth();
    const cred = await createUserWithEmailAndPassword(secAuth, email, password);
    await signOut(secAuth);
    return cred.user;
  },

  init(onReady) {
    onAuthStateChanged(auth, async (user) => {
      if (!user) {
        currentProfile = null;
        onReady(null, null);
        return;
      }

      const employees = await DB.getAll('employees').catch(() => []);
      let profile = employees.find(e => String(e.email || '').toLowerCase() === String(user.email || '').toLowerCase());

      if (!profile && employees.length === 0) {
        profile = await DB.save('employees', {
          id: user.uid,
          name: user.email.split('@')[0],
          email: user.email,
          tier: 'Admin',
          department: 'Management',
          active: true,
          canEditDelete: true,
          allowedWarehouses: ['all'],
          permissions: ['all']
        });
      } else if (!profile) {
        profile = {
          name: user.email.split('@')[0],
          email: user.email,
          tier: 'Staff',
          active: true,
          canEditDelete: false,
          allowedWarehouses: ['all'],
          permissions: ['dashboard', 'transactions', 'reports']
        };
      }

      if (profile.active === false) {
        Utils.toast('Your account is disabled. Contact Administrator.', 'error');
        await signOut(auth);
        currentProfile = null;
        onReady(null, null);
        return;
      }

      currentProfile = profile;
      onReady(user, profile);
    });
  }
};