import { initializeApp, getApps } from 'firebase/app';
import { 
  getAuth, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signInWithRedirect,
  getRedirectResult,
  signOut, 
  onAuthStateChanged,
  type User 
} from 'firebase/auth';
import { 
  getFirestore, 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc, 
  arrayUnion, 
  arrayRemove,
  onSnapshot,
  collection,
  query,
  where,
  getDocs
} from 'firebase/firestore';

// Official Config from your Firebase Project 'ytify-c18ed'
export const firebaseConfig = {
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "ytify-c18ed",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:261417286363:web:5b4fd30a6582277fb76afe",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "ytify-c18ed.firebasestorage.app",
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyCnjYRViNVoiSOzl682ISJXb8G2hBddkvc",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "ytify-c18ed.firebaseapp.com",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "261417286363",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-QHVT5YZDZG"
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApps()[0];
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();

// Custom parameters to ensure smooth Google OAuth
googleProvider.setCustomParameters({
  prompt: 'select_account'
});

export { 
  signInWithPopup, 
  signInWithRedirect,
  getRedirectResult,
  signOut, 
  onAuthStateChanged, 
  type User,
  doc, 
  getDoc, 
  setDoc, 
  updateDoc, 
  arrayUnion, 
  arrayRemove,
  onSnapshot,
  collection,
  query,
  where,
  getDocs
};
