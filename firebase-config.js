/* =========================================================
   FIREBASE INITIALIZATION
   -----------------------------------------------------------
   1) Create a free Firebase project: https://console.firebase.google.com
   2) Enable: Authentication (Email/Password), Firestore, Storage,
      Hosting, Cloud Messaging, Analytics.
   3) Paste your web app config into firebaseConfig below.
   4) Deploy firestore.rules and storage.rules from this project
      with: firebase deploy --only firestore:rules,storage:rules
   ========================================================= */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut,
  createUserWithEmailAndPassword, updatePassword, sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, enableIndexedDbPersistence, collection, doc, setDoc, getDoc,
  getDocs, addDoc, updateDoc, deleteDoc, query, where, orderBy, onSnapshot,
  serverTimestamp, increment, limit
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getStorage, ref, uploadBytesResumable, getDownloadURL, deleteObject
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";
import { getAnalytics, isSupported as analyticsSupported } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-analytics.js";
import { getMessaging, getToken, onMessage, isSupported as messagingSupported } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js";

// STEP 3 — replace with your own project's config (Firebase Console > Project settings)
export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID",
  measurementId: "YOUR_MEASUREMENT_ID"
};

// The template ships with a placeholder config so the UI can be evaluated
// immediately. DEMO_MODE turns on a local (IndexedDB/localStorage) data layer
// automatically until real keys are supplied, so nothing here is a dead end.
export const DEMO_MODE = firebaseConfig.apiKey === "YOUR_API_KEY";

let app, auth, db, storage, analytics, messaging;

if (!DEMO_MODE) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  storage = getStorage(app);

  enableIndexedDbPersistence(db).catch((err) => {
    console.warn("Offline persistence unavailable:", err.code);
  });

  analyticsSupported().then((ok) => { if (ok) analytics = getAnalytics(app); });
  messagingSupported().then((ok) => { if (ok) messaging = getMessaging(app); });
}

export {
  app, auth, db, storage, analytics, messaging,
  onAuthStateChanged, signInWithEmailAndPassword, signOut,
  createUserWithEmailAndPassword, updatePassword, sendPasswordResetEmail,
  collection, doc, setDoc, getDoc, getDocs, addDoc, updateDoc, deleteDoc,
  query, where, orderBy, onSnapshot, serverTimestamp, increment, limit,
  ref, uploadBytesResumable, getDownloadURL, deleteObject,
  getToken, onMessage
};

/* -----------------------------------------------------------
   FIRESTORE COLLECTION SCHEMA (created lazily on first write)
   -----------------------------------------------------------
   admins           { uid, name, email, role:'admin', createdAt }
   teachers         { uid, teacherId, name, email, passcode, courseIds[], active, createdAt }
   students         { uid, studentId, name, email, passcode, courseIds[], active, createdAt }
   courses          { id, title, description, teacherId, coverUrl, createdAt }
   ebooks           { id, courseId, title, fileUrl, format, createdAt }
   handbooks        { id, courseId, title, content/fileUrl }
   syllabus         { id, courseId, objectives[], weeklyTopics[], readings[] }
   audio            { id, courseId, teacherId, title, storagePath, duration, createdAt }
   videos           { id, courseId, teacherId, title, storagePath, duration, createdAt }
   attendance       { id, studentId, courseId, date, timeIn, device, browser, durationSec, synced }
   feedback         { id, courseId, studentId, rating, comment, type:'course'|'teacher', createdAt }
   questions        { id, courseId, studentId, text, answers:[{teacherId,text,createdAt,pinned}], createdAt }
   examQuestions    { id, courseId, lang:'en'|'yo', type:'objective'|'theory', question, options[], answer, marks }
   results          { id, examId, studentId, courseId, score, breakdown, gradedAt }
   certificates     { id, studentId, courseId, grade, issuedAt, qrCode }
   notifications    { id, toUid/toRole, title, body, type, read, createdAt }
   settings         { id:'global', theme, languages[], collegeName, ... }
   analytics        { id:'daily'|'weekly'|'monthly', activeUsers, ... }
   activityLogs     { id, uid, action, meta, createdAt }
   ----------------------------------------------------------- */
