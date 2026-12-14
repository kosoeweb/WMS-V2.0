import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { getStorage } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js';

export const firebaseConfig = {
  apiKey: "AIzaSyB0_nh6aWDolHIBb9uzmMKiscoFvn4RASg",
  authDomain: "my-apps-cdcc0.firebaseapp.com",
  projectId: "my-apps-cdcc0",
  storageBucket: "my-apps-cdcc0.firebasestorage.app",
  messagingSenderId: "181848956054",
  appId: "1:181848956054:web:63914447eceede549676b7"
};

export const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

// Admin session မပျက်စေဘဲ ဝန်ထမ်းအကောင့်အသစ် ဖွင့်ပေးနိုင်ရန် Secondary App
export function getSecondaryAuth() {
  const secName = 'SecondaryAuthApp';
  const existing = getApps().find(a => a.name === secName);
  const secApp = existing || initializeApp(firebaseConfig, secName);
  return getAuth(secApp);
}