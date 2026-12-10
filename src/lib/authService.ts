import {
  User as FirebaseUser,
  onAuthStateChanged,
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
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function logoutExclusive(): Promise<void> {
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
    photoURL: fbUser.photoURL || '',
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
    throw new Error(
      'Nome não aceite. Apenas Ofício Faustino Rachide ou Alice Samuel Banda podem aceder a VAMOS AMOR!.'
    );
  }

  const aliceStatus = await tryGetOwnSlot('alice', fbUser.uid);
  if (aliceStatus === 'owned') {
    throw new Error('Esta conta Google já está associada permanentemente a Alice Samuel Banda.');
  }

  const oficioStatus = await tryGetOwnSlot('oficio', fbUser.uid);
  if (oficioStatus === 'taken') {
    throw new Error('O perfil de Ofício Faustino Rachide já está associado a outra conta Google.');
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
    photoURL: fbUser.photoURL || '',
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

export async function prepareAliceVerification(
  fbUser: FirebaseUser,
  enteredName: string
): Promise<{ alreadyBound: boolean; profile?: UserProfile }> {
  if (matchAuthorizedName(enteredName) !== ALICE_FULL_NAME) {
    throw new Error(
      'Nome não aceite. Apenas Ofício Faustino Rachide ou Alice Samuel Banda podem aceder a VAMOS AMOR!.'
    );
  }

  const oficioStatus = await tryGetOwnSlot('oficio', fbUser.uid);
  if (oficioStatus === 'owned') {
    throw new Error('Esta conta Google já está associada permanentemente a Ofício Faustino Rachide.');
  }

  const aliceStatus = await tryGetOwnSlot('alice', fbUser.uid);
  if (aliceStatus === 'taken') {
    throw new Error(
      'A identidade de Alice Samuel Banda já foi associada permanentemente à sua conta Google autorizada.'
    );
  }

  if (aliceStatus === 'owned') {
    const profile = await syncUserProfileFromSlot(fbUser, 'alice', ALICE_FULL_NAME);
    return { alreadyBound: true, profile };
  }

  return { alreadyBound: false };
}

export async function verifyAliceAnswersOnServer(
  fbUser: FirebaseUser,
  answers: { answer1: string; answer2: string; answer3: string }
): Promise<{ verified: boolean; inviteCode?: string; message?: string; errors?: { answer1?: boolean; answer2?: boolean; answer3?: boolean } }> {
  const idToken = await fbUser.getIdToken();
  const response = await fetch('/api/auth/verify-alice-answers', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      fullName: ALICE_FULL_NAME,
      ...answers,
    }),
  });
  return await response.json();
}

export async function completeAliceBinding(fbUser: FirebaseUser, inviteCode: string): Promise<UserProfile> {
  const idToken = await fbUser.getIdToken();
  const validationRes = await fetch('/api/auth/verify-alice-code', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      fullName: ALICE_FULL_NAME,
      code: inviteCode,
    }),
  });

  const validationJson = await validationRes.json();
  if (!validationRes.ok || !validationJson.valid) {
    throw new Error(validationJson.message || 'Código de convite inválido.');
  }

  const email = (fbUser.email || '').trim().toLowerCase();
  const batch = writeBatch(db);

  batch.set(doc(db, 'slots', 'alice'), {
    slotId: 'alice',
    uid: fbUser.uid,
    role: 'alice',
    fullName: ALICE_FULL_NAME,
    inviteCode: inviteCode.trim().toLowerCase(),
    claimedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', fbUser.uid), {
    userId: fbUser.uid,
    fullName: ALICE_FULL_NAME,
    role: 'alice',
    photoURL: fbUser.photoURL || '',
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
  return onAuthStateChanged(auth, callback);
}
