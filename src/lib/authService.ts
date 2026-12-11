import {
  GoogleAuthProvider,
  User as FirebaseUser,
  getRedirectResult,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  browserPopupRedirectResolver,
  db,
  ensureAuthPersistence,
  googleProvider,
} from './firebase';
import { formatUserErrorMessage, handleFirestoreError, OperationType } from './errorHandler';
import { AuthorizedFullName, ParticipantRole, UserProfile } from '../types';

export const OFICIO_FULL_NAME: AuthorizedFullName = 'Ofício Faustino Rachide';
export const ALICE_FULL_NAME: AuthorizedFullName = 'Alice Samuel Banda';
export const ASSISTANT_EXPECTED_ANSWER = 'tayamikah';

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
      registrationClosed: boolean;
    }
  | {
      status: 'assistant_question_required';
      profile: UserProfile;
      registrationClosed: boolean;
    }
  | {
      status: 'identity_required';
      fbUser: FirebaseUser;
      registrationClosed: boolean;
    }
  | {
      status: 'denied';
      title: string;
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

export function formatFirebaseAuthError(
  error: unknown,
  fallback = 'Não foi possível concluir a autenticação com Google. Tente novamente.'
): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const hostname =
    typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : 'este domínio';

  switch (code) {
    case 'auth/unauthorized-domain':
      return `O domínio "${hostname}" não está autorizado no Firebase Authentication. Adicione-o em Firebase Console → Authentication → Settings → Authorized domains.`;
    case 'auth/popup-closed-by-user':
      return 'A janela de início de sessão foi fechada antes de concluir.';
    case 'auth/cancelled-popup-request':
      return 'Já existe uma tentativa de login em curso. Conclua a janela aberta ou tente novamente.';
    case 'auth/popup-blocked':
      return 'O navegador bloqueou a janela do Google. Permita pop-ups para este site e tente novamente.';
    case 'auth/operation-not-allowed':
      return 'O início de sessão com Google não está ativado no Firebase Console (Authentication → Sign-in method).';
    case 'auth/operation-not-supported-in-this-environment':
      return 'Este ambiente restringe pop-ups ou armazenamento de terceiros. Abra a aplicação diretamente num separador do navegador.';
    case 'auth/network-request-failed':
      return 'Erro de ligação ao comunicar com o Google Firebase. Verifique a sua internet e tente novamente.';
    default: {
      const formatted = formatUserErrorMessage(error, fallback);
      if (
        formatted.includes('Missing or insufficient permissions') ||
        formatted.includes('permission-denied')
      ) {
        return 'O Firebase autenticou a conta Google, mas o Firestore recusou o acesso ao perfil (verifique se as regras de segurança estão publicadas no projeto Firebase ativo).';
      }
      if (formatted.includes('the client is offline') || formatted.includes('Failed to get document')) {
        return 'A sessão Google foi autorizada, mas não foi possível contactar o Firestore. Verifique o projectId e a base de dados configurados.';
      }
      return formatted;
    }
  }
}

export async function processAuthRedirectResult(): Promise<{
  user: FirebaseUser | null;
  error: string | null;
}> {
  await ensureAuthPersistence();
  try {
    const redirectResult = await getRedirectResult(auth, browserPopupRedirectResolver);
    if (!redirectResult) {
      return { user: null, error: null };
    }
    const oauthCredential = GoogleAuthProvider.credentialFromResult(redirectResult);
    if (oauthCredential?.accessToken) {
      setDriveAccessToken(oauthCredential.accessToken);
    }
    return { user: redirectResult.user, error: null };
  } catch (error: unknown) {
    return {
      user: null,
      error: formatFirebaseAuthError(
        error,
        'O callback de autenticação Google falhou ao validar a sessão.'
      ),
    };
  }
}

export async function signInWithGoogleExclusive(): Promise<FirebaseUser | null> {
  isSigningIn = true;
  try {
    await ensureAuthPersistence();
    const credentialResult = await signInWithPopup(
      auth,
      googleProvider,
      browserPopupRedirectResolver
    );
    const oauthCredential = GoogleAuthProvider.credentialFromResult(credentialResult);
    setDriveAccessToken(oauthCredential?.accessToken ?? null);
    return credentialResult.user;
  } catch (err: any) {
    const isTopWindow = typeof window !== 'undefined' && window.self === window.top;
    if (
      isTopWindow &&
      (err?.code === 'auth/popup-blocked' ||
        err?.code === 'auth/operation-not-supported-in-this-environment')
    ) {
      await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
      return null;
    }
    throw err;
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
    await ensureAuthPersistence();
    const current = auth.currentUser;
    const result = current
      ? await reauthenticateWithPopup(current, googleProvider, browserPopupRedirectResolver)
      : await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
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

export async function fetchRegistrationClosedStatus(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'system', 'registration'));
    return Boolean(snap.exists() && snap.data()?.registrationClosed === true);
  } catch {
    return false;
  }
}

async function syncRegistrationClosedIfBothClaimed(): Promise<boolean> {
  try {
    const regSnap = await getDoc(doc(db, 'system', 'registration'));
    if (regSnap.exists() && regSnap.data()?.registrationClosed === true) {
      return true;
    }

    const [oficioSnap, aliceSnap] = await Promise.all([
      getDoc(doc(db, 'slots', 'oficio')).catch(() => null),
      getDoc(doc(db, 'slots', 'alice')).catch(() => null),
    ]);

    if (oficioSnap?.exists() && aliceSnap?.exists()) {
      const batch = writeBatch(db);
      batch.set(doc(db, 'system', 'registration'), {
        registrationClosed: true,
        closedAt: serverTimestamp(),
      });
      await batch.commit().catch(() => undefined);
      return true;
    }
    return false;
  } catch {
    return false;
  }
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
    assistantQuestionVerified: false,
    assistantQuestionVerifiedAt: null,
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
  fbUser: FirebaseUser
): Promise<AuthEvaluationResult> {
  const email = (fbUser.email || '').trim().toLowerCase();

  if (!fbUser.emailVerified || !email) {
    await signOut(auth);
    return {
      status: 'denied',
      title: 'CONTA NÃO VERIFICADA',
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
      const registrationClosed = await syncRegistrationClosedIfBothClaimed();
      if (profile.assistantQuestionVerified === true) {
        return {
          status: 'authenticated',
          profile,
          registrationClosed,
        };
      }
      return {
        status: 'assistant_question_required',
        profile,
        registrationClosed,
      };
    }

    await signOut(auth);
    return {
      status: 'denied',
      title: 'NOME INVÁLIDO',
      reason: 'Nome inválido. Esta conta não possui autorização para utilizar esta plataforma.',
    };
  }

  // 2. Restore if slot already belongs to this Google UID (e.g. profile recovery)
  const oficioStatus = await tryGetOwnSlot('oficio', fbUser.uid);
  if (oficioStatus === 'owned') {
    const profile = await syncUserProfileFromSlot(fbUser, 'oficio', OFICIO_FULL_NAME);
    const registrationClosed = await syncRegistrationClosedIfBothClaimed();
    if (profile.assistantQuestionVerified === true) {
      return {
        status: 'authenticated',
        profile,
        registrationClosed,
      };
    }
    return {
      status: 'assistant_question_required',
      profile,
      registrationClosed,
    };
  }

  const aliceStatus = await tryGetOwnSlot('alice', fbUser.uid);
  if (aliceStatus === 'owned') {
    const profile = await syncUserProfileFromSlot(fbUser, 'alice', ALICE_FULL_NAME);
    const registrationClosed = await syncRegistrationClosedIfBothClaimed();
    if (profile.assistantQuestionVerified === true) {
      return {
        status: 'authenticated',
        profile,
        registrationClosed,
      };
    }
    return {
      status: 'assistant_question_required',
      profile,
      registrationClosed,
    };
  }

  // 3. Reject immediately if both authorized accounts are already bound (3rd account protection)
  const remoteClosed = await fetchRegistrationClosedStatus();
  const effectiveClosed = remoteClosed || (oficioStatus === 'taken' && aliceStatus === 'taken');
  if (effectiveClosed) {
    await signOut(auth);
    return {
      status: 'denied',
      title: 'NOME INVÁLIDO',
      reason: 'Nome inválido. Esta conta não possui autorização para utilizar esta plataforma.',
    };
  }

  // 4. Open registration: unbound verified Google account must validate authorized identity
  return {
    status: 'identity_required',
    fbUser,
    registrationClosed: false,
  };
}

export async function claimOficioIdentity(
  fbUser: FirebaseUser,
  enteredName: string
): Promise<{ profile: UserProfile; registrationClosed: boolean }> {
  if (matchAuthorizedName(enteredName) !== OFICIO_FULL_NAME) {
    throw new Error('Esta identidade não está autorizada a entrar no VAMOS AMOR!.');
  }

  const remoteClosed = await fetchRegistrationClosedStatus();
  if (remoteClosed) {
    throw new Error('Nome inválido. Esta conta não possui autorização para utilizar esta plataforma.');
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
    assistantQuestionVerified: false,
    assistantQuestionVerifiedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', fbUser.uid, 'private', 'account'), {
    userId: fbUser.uid,
    email,
    createdAt: serverTimestamp(),
  });

  const closingNow = aliceStatus === 'taken';
  if (closingNow) {
    batch.set(doc(db, 'system', 'registration'), {
      registrationClosed: true,
      closedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `slots/oficio`);
  }

  const createdSnap = await getDoc(doc(db, 'users', fbUser.uid));
  return {
    profile: createdSnap.data() as UserProfile,
    registrationClosed: closingNow,
  };
}

export async function claimAliceIdentity(
  fbUser: FirebaseUser,
  enteredName: string
): Promise<{ profile: UserProfile; registrationClosed: boolean }> {
  if (matchAuthorizedName(enteredName) !== ALICE_FULL_NAME) {
    throw new Error('Esta identidade não está autorizada a entrar no VAMOS AMOR!.');
  }

  const remoteClosed = await fetchRegistrationClosedStatus();
  if (remoteClosed) {
    throw new Error('Nome inválido. Esta conta não possui autorização para utilizar esta plataforma.');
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
    const profile = await syncUserProfileFromSlot(fbUser, 'alice', ALICE_FULL_NAME);
    const closed = await syncRegistrationClosedIfBothClaimed();
    return { profile, registrationClosed: closed };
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
    assistantQuestionVerified: false,
    assistantQuestionVerifiedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', fbUser.uid, 'private', 'account'), {
    userId: fbUser.uid,
    email,
    createdAt: serverTimestamp(),
  });

  const closingNow = oficioStatus === 'taken';
  if (closingNow) {
    batch.set(doc(db, 'system', 'registration'), {
      registrationClosed: true,
      closedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `slots/alice`);
  }

  const createdSnap = await getDoc(doc(db, 'users', fbUser.uid));
  return {
    profile: createdSnap.data() as UserProfile,
    registrationClosed: closingNow,
  };
}

export async function verifyAssistantDaughterQuestion(
  profile: UserProfile,
  answer: string
): Promise<UserProfile> {
  const normalized = answer.trim().toLowerCase();
  if (normalized !== ASSISTANT_EXPECTED_ANSWER) {
    throw new Error('A resposta não está correcta. Tenta novamente.');
  }

  const userRef = doc(db, 'users', profile.userId);
  try {
    await updateDoc(userRef, {
      assistantQuestionVerified: true,
      assistantQuestionVerifiedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${profile.userId}`);
  }

  const updatedSnap = await getDoc(userRef);
  if (updatedSnap.exists()) {
    return updatedSnap.data() as UserProfile;
  }
  return {
    ...profile,
    assistantQuestionVerified: true,
  };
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
