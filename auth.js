import {
  DEMO_MODE, auth, onAuthStateChanged, signInWithEmailAndPassword, signOut as fbSignOut
} from "./firebase-config.js";
import { dsList } from "./datastore.js";

const SESSION_KEY = "gwa_session";

export function getSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)); }
  catch { return null; }
}

function setSession(sess) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
}

export function logout() {
  localStorage.removeItem(SESSION_KEY);
  if (!DEMO_MODE) fbSignOut(auth);
  window.location.href = "/index.html";
}

/**
 * Admin login: email + password (Firebase Auth in production).
 */
export async function loginAdmin(email, password) {
  if (DEMO_MODE) {
    const admins = await dsList("admins");
    const match = admins.find((a) => a.email === email && a.password === password);
    if (!match) throw new Error("Invalid admin credentials.");
    setSession({ role: "admin", uid: match.uid, name: match.name, email: match.email });
    return match;
  }
  const cred = await signInWithEmailAndPassword(auth, email, password);
  setSession({ role: "admin", uid: cred.user.uid, email: cred.user.email });
  return cred.user;
}

/**
 * Teacher / Student login: system-generated ID + passcode (as issued by Admin).
 * In production this maps to a Firebase Auth custom-token flow issued by a
 * Cloud Function that verifies the ID/passcode pair server-side; the client
 * call shape below is what that function should accept.
 */
export async function loginWithIdAndPasscode(role, idValue, passcode) {
  const col = role === "teacher" ? "teachers" : "students";
  const idField = role === "teacher" ? "teacherId" : "studentId";

  if (DEMO_MODE) {
    const all = await dsList(col);
    const match = all.find((u) => u[idField] === idValue.trim() && u.passcode === passcode.trim());
    if (!match) throw new Error(`Invalid ${role} ID or passcode.`);
    if (match.active === false) throw new Error("This account has been deactivated by the administrator.");
    setSession({ role, uid: match.uid, name: match.name, courseIds: match.courseIds || [] });
    return match;
  }

  // Production: call your Cloud Function endpoint, e.g.
  // POST /verifyIdPasscode { role, idValue, passcode } -> { customToken }
  const res = await fetch("/api/verifyIdPasscode", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role, idValue, passcode })
  });
  if (!res.ok) throw new Error(`Invalid ${role} ID or passcode.`);
  const { customToken, profile } = await res.json();
  const { signInWithCustomToken } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js");
  const cred = await signInWithCustomToken(auth, customToken);
  setSession({ role, uid: cred.user.uid, name: profile?.name, courseIds: profile?.courseIds || [] });
  return cred.user;
}

/** Route guard: call at the top of every dashboard page. */
export function requireRole(role) {
  const sess = getSession();
  if (!sess || sess.role !== role) {
    window.location.href = "/index.html";
    return null;
  }
  return sess;
}

if (!DEMO_MODE) {
  onAuthStateChanged(auth, (user) => {
    if (!user) {
      const sess = getSession();
      if (sess) localStorage.removeItem(SESSION_KEY);
    }
  });
}
