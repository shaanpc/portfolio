import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  browserLocalPersistence,
  connectAuthEmulator,
  getAuth,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
  type User,
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  getFirestore,
  type Firestore,
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined)?.trim(),
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined)?.trim(),
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined)?.trim(),
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined)?.trim(),
  messagingSenderId: (
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined
  )?.trim(),
  appId: (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined)?.trim(),
};

export const isFirebaseEmulatorFlagSet =
  (import.meta.env.VITE_USE_FIREBASE_EMULATOR as string | undefined)?.trim() === "true";

export const isFirebaseEmulatorEnabled =
  !import.meta.env?.PROD && isFirebaseEmulatorFlagSet;

const useEmulator = isFirebaseEmulatorEnabled;

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId,
);

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let emulatorsConnected = false;

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured) return null;
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  return appInstance;
}

function connectLocalEmulatorsIfEnabled(auth: Auth, db: Firestore) {
  if (import.meta.env?.PROD || !useEmulator || emulatorsConnected) return;
  const authHost =
    (import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_HOST as string | undefined)?.trim() ||
    "http://127.0.0.1:9099";
  const firestoreHostPort =
    (import.meta.env.VITE_FIRESTORE_EMULATOR_HOST as string | undefined)?.trim() ||
    "127.0.0.1:8080";
  const [host, portStr] = firestoreHostPort.split(":");
  const port = Number(portStr || 8080);

  connectAuthEmulator(auth, authHost, { disableWarnings: true });
  connectFirestoreEmulator(db, host || "127.0.0.1", Number.isFinite(port) ? port : 8080);
  emulatorsConnected = true;
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!authInstance) {
    authInstance = getAuth(app);
    void setPersistence(authInstance, browserLocalPersistence).catch(() => {
      // Fallback to default memory/session persistence in restricted browser contexts
    });
    if (!dbInstance) {
      dbInstance = getFirestore(app);
    }
    connectLocalEmulatorsIfEnabled(authInstance, dbInstance);
  }
  return authInstance;
}

export function getFirebaseDb(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!dbInstance) {
    dbInstance = getFirestore(app);
  }
  if (!authInstance) {
    authInstance = getAuth(app);
  }
  connectLocalEmulatorsIfEnabled(authInstance, dbInstance);
  return dbInstance;
}

export async function signInFirebaseEmail(email: string, password: string): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error("Firebase Authentication is not configured.");
  }
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function signOutFirebase(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) return;
  await signOut(auth);
}

export async function getFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  const auth = getFirebaseAuth();
  const user = auth?.currentUser;
  if (!user) return null;
  return user.getIdToken(forceRefresh);
}
