/* =========================================================
   DATASTORE — thin abstraction so every dashboard calls the
   same functions whether Firebase is configured or not.
   In DEMO_MODE, data lives in localStorage under "gwa_db" and
   changes are broadcast to onSnapshot-style listeners via a
   simple pub/sub, so the UI behaves like real-time Firestore.
   ========================================================= */
import {
  DEMO_MODE, db, collection, doc, setDoc, getDoc, getDocs, addDoc,
  updateDoc, deleteDoc, query, where, orderBy, onSnapshot, serverTimestamp
} from "./firebase-config.js";

const LS_KEY = "gwa_db";
const listeners = {}; // collectionName -> Set of callbacks

function loadLocal() {
  try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; }
  catch { return {}; }
}
function saveLocal(data) {
  localStorage.setItem(LS_KEY, JSON.stringify(data));
}
function notify(col) {
  const data = loadLocal();
  (listeners[col] || new Set()).forEach((cb) => cb(Object.values(data[col] || {})));
}
function uid() {
  return "id_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export const now = () => (DEMO_MODE ? Date.now() : serverTimestamp());

/** Add a new document, returns its id */
export async function dsAdd(col, data) {
  if (DEMO_MODE) {
    const store = loadLocal();
    store[col] = store[col] || {};
    const id = uid();
    store[col][id] = { id, ...data, createdAt: Date.now() };
    saveLocal(store);
    notify(col);
    return id;
  }
  const ref = await addDoc(collection(db, col), { ...data, createdAt: serverTimestamp() });
  return ref.id;
}

/** Set/overwrite a document at a known id */
export async function dsSet(col, id, data) {
  if (DEMO_MODE) {
    const store = loadLocal();
    store[col] = store[col] || {};
    store[col][id] = { id, ...(store[col][id] || {}), ...data };
    saveLocal(store);
    notify(col);
    return;
  }
  await setDoc(doc(db, col, id), data, { merge: true });
}

export async function dsUpdate(col, id, data) {
  return dsSet(col, id, data);
}

export async function dsGet(col, id) {
  if (DEMO_MODE) {
    const store = loadLocal();
    return (store[col] || {})[id] || null;
  }
  const snap = await getDoc(doc(db, col, id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function dsList(col, filterFn) {
  if (DEMO_MODE) {
    const store = loadLocal();
    const arr = Object.values(store[col] || {});
    return filterFn ? arr.filter(filterFn) : arr;
  }
  const snap = await getDocs(collection(db, col));
  const arr = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return filterFn ? arr.filter(filterFn) : arr;
}

export async function dsDelete(col, id) {
  if (DEMO_MODE) {
    const store = loadLocal();
    if (store[col]) delete store[col][id];
    saveLocal(store);
    notify(col);
    return;
  }
  await deleteDoc(doc(db, col, id));
}

/** Live subscription. Returns an unsubscribe function. */
export function dsWatch(col, cb, filterFn) {
  if (DEMO_MODE) {
    listeners[col] = listeners[col] || new Set();
    const wrapped = (arr) => cb(filterFn ? arr.filter(filterFn) : arr);
    listeners[col].add(wrapped);
    dsList(col, filterFn).then(cb); // initial fire
    return () => listeners[col].delete(wrapped);
  }
  return onSnapshot(collection(db, col), (snap) => {
    let arr = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (filterFn) arr = arr.filter(filterFn);
    cb(arr);
  });
}

/** Auto-incrementing ID generator, e.g. GWA/STU/2026/0007 */
export async function generateHumanId(prefix, col) {
  const all = await dsList(col);
  const n = (all.length + 1).toString().padStart(4, "0");
  const year = new Date().getFullYear();
  return `GWA-${prefix}-${year}-${n}`;
}

export function generatePasscode(len = 8) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export { DEMO_MODE };
