import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAnalytics, isSupported, Analytics } from 'firebase/analytics';
import {
  Auth,
  GoogleAuthProvider,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  inMemoryPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
  setPersistence,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

export const SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts',
] as const;

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyAu2ILKsCTRoiqh-dNshrrl6eFBli5k5Ag',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'eyes-open-mz.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'eyes-open-mz',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'eyes-open-mz.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '456558061409',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:456558061409:web:882fa4fb484426eb2cc720',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-RJVX60326F',
};

const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);

const databaseId = import.meta.env.VITE_FIREBASE_DATABASE_ID;
export const db = databaseId ? getFirestore(app, databaseId) : getFirestore(app);

function createPersistentAuth(firebaseApp: FirebaseApp): Auth {
  if (typeof window === 'undefined') {
    return getAuth(firebaseApp);
  }
  try {
    return initializeAuth(firebaseApp, {
      persistence: [
        browserLocalPersistence,
        indexedDBLocalPersistence,
        browserSessionPersistence,
        inMemoryPersistence,
      ],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(firebaseApp);
  }
}

export const auth: Auth = createPersistentAuth(app);

let persistenceReadyPromise: Promise<void> | null = null;

export function ensureAuthPersistence(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.resolve();
  }
  if (!persistenceReadyPromise) {
    persistenceReadyPromise = (async () => {
      try {
        await setPersistence(auth, browserLocalPersistence);
      } catch {
        try {
          await setPersistence(auth, indexedDBLocalPersistence);
        } catch {
          try {
            await setPersistence(auth, browserSessionPersistence);
          } catch {
            // Keep existing fallback persistence when storage APIs are restricted
          }
        }
      }
      await auth.authStateReady();
    })();
  }
  return persistenceReadyPromise;
}

export let analytics: Analytics | null = null;
if (typeof window !== 'undefined') {
  isSupported()
    .then((supported) => {
      if (supported) {
        analytics = getAnalytics(app);
      }
    })
    .catch(() => {
      analytics = null;
    });
}

export const googleProvider = new GoogleAuthProvider();
SCOPES.forEach((scope) => {
  googleProvider.addScope(scope);
});
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

const DRIVE_OAUTH_APP_NAME = 'vamos-amor-drive-oauth';
let driveOAuthAuthInstance: Auth | null = null;

export function getDriveOAuthAuth(): Auth {
  if (driveOAuthAuthInstance) {
    return driveOAuthAuthInstance;
  }
  const existing = getApps().find((a) => a.name === DRIVE_OAUTH_APP_NAME);
  const driveApp = existing ?? initializeApp(firebaseConfig, DRIVE_OAUTH_APP_NAME);
  try {
    driveOAuthAuthInstance = initializeAuth(driveApp, {
      persistence: inMemoryPersistence,
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    driveOAuthAuthInstance = getAuth(driveApp);
  }
  return driveOAuthAuthInstance;
}

export { app, browserPopupRedirectResolver };
