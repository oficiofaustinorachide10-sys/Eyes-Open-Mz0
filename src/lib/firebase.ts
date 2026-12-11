import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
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
} from 'firebase/auth';
import { Firestore, getFirestore, initializeFirestore } from 'firebase/firestore';
import firebaseAppletConfig from '../../firebase-applet-config.json';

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
  apiKey: firebaseAppletConfig.apiKey,
  authDomain: firebaseAppletConfig.authDomain,
  projectId: firebaseAppletConfig.projectId,
  storageBucket: firebaseAppletConfig.storageBucket,
  messagingSenderId: firebaseAppletConfig.messagingSenderId,
  appId: firebaseAppletConfig.appId,
};

export const FIREBASE_PROJECT_ID = firebaseAppletConfig.projectId;
export const FIREBASE_DATABASE_ID = firebaseAppletConfig.firestoreDatabaseId || '';

const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);

const databaseId =
  FIREBASE_DATABASE_ID && FIREBASE_DATABASE_ID !== '(default)' ? FIREBASE_DATABASE_ID : undefined;

function createFirestoreInstance(firebaseApp: FirebaseApp, dbId?: string): Firestore {
  try {
    return dbId
      ? initializeFirestore(firebaseApp, { experimentalAutoDetectLongPolling: true }, dbId)
      : initializeFirestore(firebaseApp, { experimentalAutoDetectLongPolling: true });
  } catch {
    return dbId ? getFirestore(firebaseApp, dbId) : getFirestore(firebaseApp);
  }
}

export const db: Firestore = createFirestoreInstance(app, databaseId);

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
    persistenceReadyPromise = auth.authStateReady();
  }
  return persistenceReadyPromise;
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
