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

export const AUTHORIZED_OFICIO_EMAIL = 'oficiofaustinorachide10@gmail.com';
export const OFICIO_FULL_NAME: AuthorizedFullName = 'Ofício Faustino Rachide';
export const ALICE_FULL_NAME: AuthorizedFullName = 'Alice Samuel Banda';

export type AuthEvaluationResult =
  | {
      status: 'authenticated';
      profile: UserProfile;
      showOficioWelcome: boolean;
    }
  | {
      status: 'alice_quiz';
      fbUser: FirebaseUser;
    }
  | {
      status: 'denied';
      reason: string;
    };

export async function signInWithGoogleExclusive(): Promise<FirebaseUser> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function logoutExclusive(): Promise<void> {
  await signOut(auth);
}

export async function evaluateSignedInUser(
  fbUser: FirebaseUser,
  intent: 'onboarding' | 'returning' = 'returning'
): Promise<AuthEvaluationResult> {
  const email = (fbUser.email || '').trim().toLowerCase();
  const displayName = (fbUser.displayName || '').trim();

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

    let slotSnap;
    try {
      slotSnap = await getDoc(doc(db, 'slots', expectedSlotId));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `slots/${expectedSlotId}`);
    }

    if (slotSnap.exists() && slotSnap.data().uid === fbUser.uid) {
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

  // 2. First-time check for Ofício (strictly bound to pre-authorized email, never name-only)
  if (email === AUTHORIZED_OFICIO_EMAIL) {
    let oficioSlotSnap;
    try {
      oficioSlotSnap = await getDoc(doc(db, 'slots', 'oficio'));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'slots/oficio');
    }

    if (oficioSlotSnap.exists() && oficioSlotSnap.data().uid !== fbUser.uid) {
      await signOut(auth);
      return {
        status: 'denied',
        reason: 'O perfil de Ofício Faustino Rachide já está associado a outra conta Google.',
      };
    }

    const batch = writeBatch(db);
    if (!oficioSlotSnap.exists()) {
      batch.set(doc(db, 'slots', 'oficio'), {
        slotId: 'oficio',
        uid: fbUser.uid,
        role: 'oficio',
        fullName: OFICIO_FULL_NAME,
        email,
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
      handleFirestoreError(error, OperationType.WRITE, `users/${fbUser.uid}`);
    }

    const createdSnap = await getDoc(doc(db, 'users', fbUser.uid));
    return {
      status: 'authenticated',
      profile: createdSnap.data() as UserProfile,
      showOficioWelcome: true,
    };
  }

  // 3. First-time check for Alice (must match exact name "Alice Samuel Banda" and unclaimed slot)
  if (displayName === ALICE_FULL_NAME) {
    let aliceSlotSnap;
    try {
      aliceSlotSnap = await getDoc(doc(db, 'slots', 'alice'));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'slots/alice');
    }

    if (aliceSlotSnap.exists()) {
      if (aliceSlotSnap.data().uid === fbUser.uid) {
        const batch = writeBatch(db);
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
        await batch.commit();
        const synced = await getDoc(doc(db, 'users', fbUser.uid));
        return {
          status: 'authenticated',
          profile: synced.data() as UserProfile,
          showOficioWelcome: false,
        };
      }

      await signOut(auth);
      return {
        status: 'denied',
        reason: 'A identidade de Alice Samuel Banda já foi associada permanentemente à sua conta Google autorizada.',
      };
    }

    return {
      status: 'alice_quiz',
      fbUser,
    };
  }

  // 4. Reject everyone else (including name spoofing for Ofício on a non-authorized email)
  await signOut(auth);
  return {
    status: 'denied',
    reason:
      displayName === OFICIO_FULL_NAME
        ? 'O acesso ao perfil de Ofício Faustino Rachide é exclusivo à conta Google previamente autorizada.'
        : 'Acesso restrito. Esta plataforma privada pertence exclusivamente a Ofício Faustino Rachide e Alice Samuel Banda.',
  };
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
    body: JSON.stringify(answers),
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
    body: JSON.stringify({ code: inviteCode }),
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
    email,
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
