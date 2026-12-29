import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  measurementId?: string;
  firestoreDatabaseId?: string;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  code?: string;
  operationType: OperationType;
  path: string | null;
  projectId?: string;
  databaseId?: string;
  clientIso?: string;
  authInfo: {
    userId?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
  };
}

// Optional local/generated config file via glob so Vite builds cleanly when absent.
const configModules = import.meta.glob<Partial<FirebaseClientConfig>>(
  '../../firebase-applet-config.json',
  { eager: true, import: 'default' }
);

function nonEmpty(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function readEnvConfig(): FirebaseClientConfig | null {
  const env = import.meta.env;
  const apiKey = nonEmpty(env.VITE_FIREBASE_API_KEY);
  const projectId = nonEmpty(env.VITE_FIREBASE_PROJECT_ID);
  if (!apiKey || !projectId) return null;

  return {
    apiKey,
    projectId,
    authDomain: nonEmpty(env.VITE_FIREBASE_AUTH_DOMAIN),
    storageBucket: nonEmpty(env.VITE_FIREBASE_STORAGE_BUCKET),
    messagingSenderId: nonEmpty(env.VITE_FIREBASE_MESSAGING_SENDER_ID),
    appId: nonEmpty(env.VITE_FIREBASE_APP_ID),
    measurementId: nonEmpty(env.VITE_FIREBASE_MEASUREMENT_ID),
    firestoreDatabaseId:
      nonEmpty(env.VITE_FIREBASE_FIRESTORE_DATABASE_ID) ??
      nonEmpty(env.VITE_FIREBASE_DATABASE_ID),
  };
}

function readAppletConfig(): FirebaseClientConfig | null {
  const raw = Object.values(configModules)[0];
  if (!raw || typeof raw !== 'object') return null;

  const apiKey = nonEmpty(raw.apiKey);
  const projectId = nonEmpty(raw.projectId);
  if (!apiKey || !projectId) return null;

  return {
    apiKey,
    projectId,
    authDomain: nonEmpty(raw.authDomain),
    storageBucket: nonEmpty(raw.storageBucket),
    messagingSenderId: nonEmpty(raw.messagingSenderId),
    appId: nonEmpty(raw.appId),
    measurementId: nonEmpty(raw.measurementId),
    firestoreDatabaseId: nonEmpty(raw.firestoreDatabaseId),
  };
}

const resolvedConfig: FirebaseClientConfig | null =
  readEnvConfig() ?? readAppletConfig();

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (resolvedConfig) {
  try {
    const existing = getApps();
    app = existing.length > 0 ? existing[0] : initializeApp(resolvedConfig);
    authInstance = getAuth(app);
    // Use named Firestore Enterprise DB when configured; avoid hardcoding '(default)'.
    dbInstance = resolvedConfig.firestoreDatabaseId
      ? getFirestore(app, resolvedConfig.firestoreDatabaseId)
      : getFirestore(app);
  } catch (err) {
    console.warn('Firebase initialization failed; falling back to local mode.', err);
    app = null;
    authInstance = null;
    dbInstance = null;
  }
}

export const isFirebaseConfigured: boolean = Boolean(
  resolvedConfig && app && authInstance && dbInstance
);
export const firebaseAuth: Auth | null = authInstance;
export const firestoreDb: Firestore | null = dbInstance;

export function getFirebaseConfig(): FirebaseClientConfig | null {
  return resolvedConfig ? { ...resolvedConfig } : null;
}

export function getAuthStandaloneUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === '127.0.0.1') {
    standaloneUrl.hostname = 'localhost';
  }
  return standaloneUrl.toString();
}

export function isPopupFallbackError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/unauthorized-domain'
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const u = firebaseAuth?.currentUser ?? null;
  const code =
    error && typeof error === 'object' && typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : undefined;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    ...(code ? { code } : {}),
    operationType,
    path,
    ...(resolvedConfig?.projectId ? { projectId: resolvedConfig.projectId } : {}),
    ...(resolvedConfig?.firestoreDatabaseId ? { databaseId: resolvedConfig.firestoreDatabaseId } : {}),
    clientIso: new Date().toISOString(),
    authInfo: {
      userId: u?.uid ?? null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId ?? null,
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
}

function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

function guardLocalhostLoopback(): void {
  // Firebase Auth authorizes localhost rather than numeric IPv4 127.0.0.1.
  if (typeof window !== 'undefined') {
    const standaloneUrl = new URL(window.location.href);
    if (standaloneUrl.hostname === '127.0.0.1') {
      standaloneUrl.hostname = 'localhost';
      window.location.replace(standaloneUrl.toString());
      throw new Error('Redirecting from 127.0.0.1 to localhost for Google Sign-In.');
    }
  }
}

export async function completeRedirectSignIn(): Promise<User | null> {
  if (!firebaseAuth) return null;
  try {
    const result = await getRedirectResult(firebaseAuth);
    return result?.user ?? null;
  } catch (err) {
    const code =
      err && typeof err === 'object' && typeof (err as { code?: unknown }).code === 'string'
        ? (err as { code: string }).code
        : '';
    if (code === 'auth/no-auth-event' || code === 'auth/null-user') {
      return null;
    }
    throw err;
  }
}

export async function signInWithGoogleRedirect(): Promise<never> {
  if (!firebaseAuth) {
    throw new Error('Firebase is not configured. Using Local Live-Sync mode.');
  }
  guardLocalhostLoopback();
  await signInWithRedirect(firebaseAuth, createGoogleProvider());
  throw new Error('Redirecting to Google Sign-In...');
}

export async function signInWithGoogle(): Promise<User> {
  if (!firebaseAuth) {
    throw new Error('Firebase is not configured. Using Local Live-Sync mode.');
  }

  guardLocalhostLoopback();

  const provider = createGoogleProvider();
  try {
    const result = await signInWithPopup(firebaseAuth, provider);
    return result.user;
  } catch (err) {
    const code =
      err && typeof err === 'object' && typeof (err as { code?: unknown }).code === 'string'
        ? (err as { code: string }).code
        : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(firebaseAuth, provider);
      throw new Error('Popup blocked — redirecting to Google Sign-In...');
    }
    throw err;
  }
}

export async function signOutUser(): Promise<void> {
  if (!firebaseAuth) return;
  await signOut(firebaseAuth);
}

export function subscribeAuth(cb: (user: User | null) => void): Unsubscribe {
  if (!firebaseAuth) {
    cb(null);
    return () => {
      /* no-op when Firebase is not configured */
    };
  }
  return onAuthStateChanged(firebaseAuth, cb);
}
