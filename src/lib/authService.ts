import {
  GoogleAuthProvider,
  User as FirebaseUser,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider } from './firebase';
import { handleFirestoreError, OperationType } from './errorHandler';
import { AuthorizedFullName, ParticipantRole, UserProfile } from '../types';

export const OFICIO_FULL_NAME: AuthorizedFullName = 'Ofício Faustino Rachide';
export const ALICE_FULL_NAME: AuthorizedFullName = 'Alice Samuel Banda';

// In-memory cache only (never stored in localStorage/sessionStorage)
let cachedDriveAccessToken: string | null = null;
let isSigningIn = false;
const driveTokenListeners = new Set<(connected: boolean) => void>();

function notifyDriveTokenListeners() {
  const connected = Boolean(cachedDriveAccessToken);
  driveTokenListeners.forEach((listener) => listener(connected));
}

export function setDriveAccessToken(token: string | null): void {
  cachedDriveAccessToken = token && token.trim() ? token.trim() : null;
  notifyDriveTokenListeners();
}

export function getDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function hasDriveAccessToken(): boolean {
  return Boolean(cachedDriveAccessToken);
}

export function invalidateDriveAccessToken(): void {
  setDriveAccessToken(null);
}

export function subscribeDriveTokenStatus(
  listener: (connected: boolean) => void
): () => void {
  driveTokenListeners.add(listener);
  listener(Boolean(cachedDriveAccessToken));
  return () => {
    driveTokenListeners.delete(listener);
  };
}

export type AuthEvaluationResult =
  | {
      status: 'authenticated';
      profile: UserProfile;
      showOficioWelcome: boolean;
    }
  | {
      status: 'identity_required';
      fbUser: FirebaseUser;
    }
  | {
      status: 'denied';
      reason: string;
    };

export function normalizePersonName(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchAuthorizedName(input: string): AuthorizedFullName | null {
  const normalized = normalizePersonName(input);
  if (normalized === 'oficio faustino rachide') {
    return OFICIO_FULL_NAME;
  }
  if (normalized === 'alice samuel banda') {
    return ALICE_FULL_NAME;
  }
  return null;
}

export async function signInWithGoogleExclusive(): Promise<FirebaseUser> {
  isSigningIn = true;
  try {
    const credentialResult = await signInWithPopup(auth, googleProvider);
    const oauthCredential = GoogleAuthProvider.credentialFromResult(credentialResult);
    setDriveAccessToken(oauthCredential?.accessToken ?? null);
    return credentialResult.user;
  } finally {
    isSigningIn = false;
  }
}

export async function connectGoogleDriveSession(): Promise<string> {
  if (cachedDriveAccessToken) {
    return cachedDriveAccessToken;
  }

  isSigningIn = true;
  try {
    const current = auth.currentUser;
    const result = current
      ? await reauthenticateWithPopup(current, googleProvider)
      : await signInWithPopup(auth, googleProvider);
    const oauthCredential = GoogleAuthProvider.credentialFromResult(result);
    if (!oauthCredential?.accessToken) {
      throw new Error(
        'Não foi possível obter a autorização de acesso ao Google Drive. Tente novamente.'
      );
    }
    setDriveAccessToken(oauthCredential.accessToken);
    return oauthCredential.accessToken;
  } finally {
    isSigningIn = false;
  }
}

export async function logoutExclusive(): Promise<void> {
  setDriveAccessToken(null);
  await signOut(auth);
}

async function tryGetOwnSlot(slotId: ParticipantRole, uid: string): Promise<'owned' | 'unclaimed' | 'taken'> {
  try {
    const snap = await getDoc(doc(db, 'slots', slotId));
    if (!snap.exists()) {
      return 'unclaimed';
    }
    return snap.data().uid === uid ? 'owned' : 'taken';
  } catch (err: any) {
    if (err?.code === 'permission-denied') {
      return 'taken';
    }
    handleFirestoreError(err, OperationType.GET, `slots/${slotId}`);
  }
}

async function syncUserProfileFromSlot(
  fbUser: FirebaseUser,
  role: ParticipantRole,
  fullName: AuthorizedFullName
): Promise<UserProfile> {
  const email = (fbUser.email || '').trim().toLowerCase();
  const batch = writeBatch(db);

  batch.set(doc(db, 'users', fbUser.uid), {
    userId: fbUser.uid,
    fullName,
    role,
    photoURL: (fbUser.photoURL || '').slice(0, 1000),
    bio: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', fbUser.uid, 'private', 'account'), {
    userId: fbUser.uid,
    email,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${fbUser.uid}`);
  }

  const synced = await getDoc(doc(db, 'users', fbUser.uid));
  return synced.data() as UserProfile;
}

export async function evaluateSignedInUser(
  fbUser: FirebaseUser,
  intent: 'onboarding' | 'returning' = 'returning'
): Promise<AuthEvaluationResult> {
  const email = (fbUser.email || '').trim().toLowerCase();

  if (!fbUser.emailVerified || !email) {
    await signOut(auth);
    return {
      status: 'denied',
      reason: 'A sua conta Google precisa de ter um endereço de e-mail verificado para aceder a VAMOS AMOR!.',
    };
  }

  // 1. Check if user profile already exists in Firestore
  let userSnap;
  try {
    userSnap = await getDoc(doc(db, 'users', fbUser.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${fbUser.uid}`);
  }

  if (userSnap.exists()) {
    const profile = userSnap.data() as UserProfile;
    const expectedSlotId: ParticipantRole = profile.role;
    const slotStatus = await tryGetOwnSlot(expectedSlotId, fbUser.uid);

    if (slotStatus === 'owned') {
      return {
        status: 'authenticated',
        profile,
        showOficioWelcome: profile.role === 'oficio' && intent === 'onboarding',
      };
    }

    await signOut(auth);
    return {
      status: 'denied',
      reason: 'Esta conta não tem permissão para aceder a este perfil privado.',
    };
  }

  // 2. Restore if slot already belongs to this Google UID (e.g. profile recovery)
  const oficioStatus = await tryGetOwnSlot('oficio', fbUser.uid);
  if (oficioStatus === 'owned') {
    const profile = await syncUserProfileFromSlot(fbUser, 'oficio', OFICIO_FULL_NAME);
    return {
      status: 'authenticated',
      profile,
      showOficioWelcome: intent === 'onboarding',
    };
  }

  const aliceStatus = await tryGetOwnSlot('alice', fbUser.uid);
  if (aliceStatus === 'owned') {
    const profile = await syncUserProfileFromSlot(fbUser, 'alice', ALICE_FULL_NAME);
    return {
      status: 'authenticated',
      profile,
      showOficioWelcome: false,
    };
  }

  // 3. Any unbound verified Google account must pass the mandatory name identification form
  return {
    status: 'identity_required',
    fbUser,
  };
}

export async function claimOficioIdentity(fbUser: FirebaseUser, enteredName: string): Promise<UserProfile> {
  if (matchAuthorizedName(enteredName) !== OFICIO_FULL_NAME) {
    throw new Error('Nome não aceite.');
  }

  const aliceStatus = await tryGetOwnSlot('alice', fbUser.uid);
  if (aliceStatus === 'owned') {
    throw new Error('Esta conta Google já está associada ao outro perfil autorizado.');
  }

  const oficioStatus = await tryGetOwnSlot('oficio', fbUser.uid);
  if (oficioStatus === 'taken') {
    throw new Error('Este perfil já está associado a outra conta Google.');
  }

  const email = (fbUser.email || '').trim().toLowerCase();
  const batch = writeBatch(db);

  if (oficioStatus === 'unclaimed') {
    batch.set(doc(db, 'slots', 'oficio'), {
      slotId: 'oficio',
      uid: fbUser.uid,
      role: 'oficio',
      fullName: OFICIO_FULL_NAME,
      claimedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'users', fbUser.uid), {
    userId: fbUser.uid,
    fullName: OFICIO_FULL_NAME,
    role: 'oficio',
    photoURL: (fbUser.photoURL || '').slice(0, 1000),
    bio: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', fbUser.uid, 'private', 'account'), {
    userId: fbUser.uid,
    email,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `slots/oficio`);
  }

  const createdSnap = await getDoc(doc(db, 'users', fbUser.uid));
  return createdSnap.data() as UserProfile;
}

export async function claimAliceIdentity(fbUser: FirebaseUser, enteredName: string): Promise<UserProfile> {
  if (matchAuthorizedName(enteredName) !== ALICE_FULL_NAME) {
    throw new Error('Nome não aceite.');
  }

  const oficioStatus = await tryGetOwnSlot('oficio', fbUser.uid);
  if (oficioStatus === 'owned') {
    throw new Error('Esta conta Google já está associada ao outro perfil autorizado.');
  }

  const aliceStatus = await tryGetOwnSlot('alice', fbUser.uid);
  if (aliceStatus === 'taken') {
    throw new Error('Este perfil já está associado permanentemente a outra conta Google.');
  }

  if (aliceStatus === 'owned') {
    return await syncUserProfileFromSlot(fbUser, 'alice', ALICE_FULL_NAME);
  }

  const email = (fbUser.email || '').trim().toLowerCase();
  const batch = writeBatch(db);

  batch.set(doc(db, 'slots', 'alice'), {
    slotId: 'alice',
    uid: fbUser.uid,
    role: 'alice',
    fullName: ALICE_FULL_NAME,
    claimedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', fbUser.uid), {
    userId: fbUser.uid,
    fullName: ALICE_FULL_NAME,
    role: 'alice',
    photoURL: (fbUser.photoURL || '').slice(0, 1000),
    bio: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', fbUser.uid, 'private', 'account'), {
    userId: fbUser.uid,
    email,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `slots/alice`);
  }

  const createdSnap = await getDoc(doc(db, 'users', fbUser.uid));
  return createdSnap.data() as UserProfile;
}

export function subscribeFirebaseAuthState(
  callback: (fbUser: FirebaseUser | null) => void
): () => void {
  return onAuthStateChanged(auth, (fbUser) => {
    if (!fbUser && !isSigningIn) {
      setDriveAccessToken(null);
    }
    callback(fbUser);
  });
}
