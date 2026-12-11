import {
  GoogleAuthProvider,
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  FIREBASE_DATABASE_ID,
  FIREBASE_PROJECT_ID,
  auth,
  browserPopupRedirectResolver,
  db,
  ensureAuthPersistence,
  getDriveOAuthAuth,
  googleProvider,
} from './firebase';
import { formatUserErrorMessage, handleFirestoreError, OperationType } from './errorHandler';
import { AuthorizedFullName, ParticipantRole, UserProfile } from '../types';

export const OFICIO_FULL_NAME: AuthorizedFullName = 'Ofício Faustino Rachide';
export const ALICE_FULL_NAME: AuthorizedFullName = 'Alice Samuel Banda';
export const ASSISTANT_EXPECTED_ANSWER = 'tayamikah';
export const MAX_QUESTION_ATTEMPTS = 3;

const LEGACY_REMEMBERED_EMAIL_KEY = 'vamos_amor_remembered_email';
const LEGACY_RESET_KEY = 'vamos_amor_clean_start_20261211_v1';
const NAME_ONLY_RESET_KEY = 'vamos_amor_name_only_auth_v1';
const QUESTION_ATTEMPTS_KEY = 'vamos_amor_question_attempts_v1';
const INTERNAL_EMAIL_SUFFIX = '@vamos-amor.internal';

// In-memory cache only for Google Drive media uploads (never stored in localStorage/sessionStorage)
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

export interface QuestionAttemptState {
  failedAttempts: number;
  blocked: boolean;
}

export function getQuestionAttemptState(): QuestionAttemptState {
  if (typeof window === 'undefined') {
    return { failedAttempts: 0, blocked: false };
  }
  try {
    const raw = window.localStorage.getItem(QUESTION_ATTEMPTS_KEY);
    if (!raw) return { failedAttempts: 0, blocked: false };
    const parsed = JSON.parse(raw) as Partial<QuestionAttemptState>;
    const failedAttempts = Math.max(
      0,
      Math.min(MAX_QUESTION_ATTEMPTS, Number(parsed.failedAttempts || 0))
    );
    const blocked = Boolean(parsed.blocked) || failedAttempts >= MAX_QUESTION_ATTEMPTS;
    return { failedAttempts, blocked };
  } catch {
    return { failedAttempts: 0, blocked: false };
  }
}

export function recordFailedQuestionAttempt(): QuestionAttemptState {
  const current = getQuestionAttemptState();
  const nextFailed = Math.min(MAX_QUESTION_ATTEMPTS, current.failedAttempts + 1);
  const nextState: QuestionAttemptState = {
    failedAttempts: nextFailed,
    blocked: nextFailed >= MAX_QUESTION_ATTEMPTS,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(QUESTION_ATTEMPTS_KEY, JSON.stringify(nextState));
    } catch {
      // Ignore restricted storage errors
    }
  }
  return nextState;
}

export function resetQuestionAttemptState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(QUESTION_ATTEMPTS_KEY);
  } catch {
    // Ignore restricted storage errors
  }
}

export async function clearStaleBrowserAuthCacheOnce(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage.getItem(NAME_ONLY_RESET_KEY) === '1') {
      return;
    }
    window.localStorage.removeItem(LEGACY_REMEMBERED_EMAIL_KEY);
    window.localStorage.removeItem(LEGACY_RESET_KEY);
    window.localStorage.removeItem(QUESTION_ATTEMPTS_KEY);
    window.localStorage.setItem(NAME_ONLY_RESET_KEY, '1');
  } catch {
    return;
  }
  setDriveAccessToken(null);
  if (auth.currentUser) {
    await signOut(auth).catch(() => undefined);
  }
}

export function normalizePersonName(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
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

export function getRoleForAuthorizedName(fullName: AuthorizedFullName): ParticipantRole {
  return fullName === OFICIO_FULL_NAME ? 'oficio' : 'alice';
}

export function matchesExpectedDaughterName(answer: string): boolean {
  return normalizePersonName(answer) === ASSISTANT_EXPECTED_ANSWER;
}

export function matchesExpectedPartnerName(
  role: ParticipantRole,
  enteredPartnerName: string
): boolean {
  const normalized = normalizePersonName(enteredPartnerName);
  const expected = role === 'alice' ? 'oficio faustino rachide' : 'alice samuel banda';
  return normalized === expected;
}

export function matchesExpectedFavoriteFood(answer: string): boolean {
  return normalizePersonName(answer) === 'massa';
}

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value.trim().toLowerCase());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveInternalRoleCredentialsLocal(role: ParticipantRole): Promise<{
  internalAccount: string;
  internalSecret: string;
}> {
  const seed = `vamos-amor-exclusive:${FIREBASE_PROJECT_ID || 'gen-lang-client-0308276179'}:${FIREBASE_DATABASE_ID || 'default'}`;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(seed),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(`couple-slot:${role}:v1`));
  const hex = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return {
    internalAccount: `${role}${INTERNAL_EMAIL_SUFFIX}`,
    internalSecret: hex.slice(0, 48),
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
      status: 'denied';
      title: string;
      reason: string;
    };

export function formatFirebaseAuthError(
  error: unknown,
  fallback = 'Não foi possível concluir a verificação. Tente novamente.'
): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/too-many-requests':
      return 'Demasiadas tentativas seguidas. Aguarde alguns instantes antes de tentar novamente.';
    case 'auth/user-disabled':
      return 'Esta conta foi desactivada.';
    case 'auth/email-already-in-use':
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'Não foi possível validar o acesso automático para este perfil. Tente novamente ou limpe as contas antigas na consola.';
    case 'auth/operation-not-allowed':
      return 'O serviço de autenticação ainda não está activado no Firebase Console.';
    case 'auth/network-request-failed':
      return 'Erro de ligação ao comunicar com o servidor. Verifique a sua internet e tente novamente.';
    default: {
      const formatted = formatUserErrorMessage(error, fallback);
      if (
        formatted.includes('Missing or insufficient permissions') ||
        formatted.includes('permission-denied')
      ) {
        return 'Não foi possível aceder à base de dados. Verifique as regras de segurança do Firestore.';
      }
      if (formatted.includes('the client is offline') || formatted.includes('Failed to get document')) {
        return 'Não foi possível contactar a base de dados. Verifique a sua ligação e tente novamente.';
      }
      return formatted;
    }
  }
}

export async function completeNameQuestionsSignIn(params: {
  fullName: AuthorizedFullName;
  daughterName: string;
  partnerName: string;
  favoriteFood: string;
}): Promise<{ profile: UserProfile; registrationClosed: boolean }> {
  const attemptState = getQuestionAttemptState();
  if (attemptState.blocked) {
    throw new Error(
      'Esgotou as 3 tentativas permitidas. O acesso foi bloqueado por segurança.'
    );
  }

  const authorizedName = matchAuthorizedName(params.fullName);
  if (!authorizedName) {
    throw new Error('NOME INVÁLIDO');
  }

  const role: ParticipantRole = getRoleForAuthorizedName(authorizedName);
  const fullName: AuthorizedFullName = authorizedName;

  if (!matchesExpectedDaughterName(params.daughterName)) {
    throw new Error('O nome da vossa futura filha não está correcto.');
  }
  if (!matchesExpectedPartnerName(role, params.partnerName)) {
    throw new Error(
      role === 'alice'
        ? 'O nome completo do seu parceiro não está correcto.'
        : 'O nome completo da sua parceira não está correcto.'
    );
  }
  if (!matchesExpectedFavoriteFood(params.favoriteFood)) {
    throw new Error('O prato favorito indicado não está correcto.');
  }

  let internalAccount = '';
  let internalSecret = '';

  const controller = new AbortController();
  const timeoutId =
    typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), 1800)
      : null;

  try {
    const response = await fetch('/api/auth/verify-name-questions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        fullName,
        daughterName: params.daughterName.trim(),
        partnerName: params.partnerName.trim(),
        favoriteFood: params.favoriteFood.trim(),
      }),
    });

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        internalAccount?: string;
        internalSecret?: string;
      };

      if (response.status === 403 || response.status === 429) {
        throw new Error(payload.error || 'Não foi possível validar as respostas.');
      }

      if (response.ok && payload.internalAccount && payload.internalSecret) {
        internalAccount = payload.internalAccount;
        internalSecret = payload.internalSecret;
      }
    }
  } catch (err: unknown) {
    if (
      err instanceof Error &&
      err.name !== 'AbortError' &&
      (err.message.includes('NOME INVÁLIDO') ||
        err.message.includes('Demasiadas tentativas') ||
        err.message.includes('não está correcto'))
    ) {
      throw err;
    }
    // Endpoint unavailable/timeout/static proxy fallback -> derive deterministically via Web Crypto
  } finally {
    if (timeoutId !== null) {
      window.clearTimeout(timeoutId);
    }
  }

  if (!internalAccount || !internalSecret) {
    const derived = await deriveInternalRoleCredentialsLocal(role);
    internalAccount = derived.internalAccount;
    internalSecret = derived.internalSecret;
  }

  isSigningIn = true;
  try {
    await ensureAuthPersistence();

    let fbUser: FirebaseUser;
    try {
      const cred = await signInWithEmailAndPassword(auth, internalAccount, internalSecret);
      fbUser = cred.user;
    } catch (signInErr: unknown) {
      const errCode =
        typeof signInErr === 'object' && signInErr !== null && 'code' in signInErr
          ? String((signInErr as { code?: unknown }).code || '')
          : '';
      if (
        errCode === 'auth/user-not-found' ||
        errCode === 'auth/invalid-credential' ||
        errCode === 'auth/wrong-password'
      ) {
        const created = await createUserWithEmailAndPassword(
          auth,
          internalAccount,
          internalSecret
        );
        fbUser = created.user;
        void updateProfile(fbUser, { displayName: fullName }).catch(() => undefined);
      } else {
        throw signInErr;
      }
    }

    const partnerRole: ParticipantRole = role === 'oficio' ? 'alice' : 'oficio';
    const [ownStatus, partnerStatus] = await Promise.all([
      tryGetOwnSlot(role, fbUser.uid),
      tryGetOwnSlot(partnerRole, fbUser.uid),
    ]);

    if (partnerStatus === 'owned') {
      await signOut(auth).catch(() => undefined);
      throw new Error('Esta sessão pertence ao outro perfil autorizado.');
    }

    if (ownStatus === 'taken') {
      await signOut(auth).catch(() => undefined);
      throw new Error(`O acesso de ${fullName} já está registado noutra conta.`);
    }

    let finalProfile: UserProfile;

    if (ownStatus === 'unclaimed') {
      const emailHash = await sha256Hex(internalAccount);
      const attemptRef = doc(db, 'onboardingAttempts', fbUser.uid);

      await deleteDoc(attemptRef).catch(() => undefined);
      try {
        await setDoc(attemptRef, {
          userId: fbUser.uid,
          targetRole: role,
          emailHash,
          failedAttempts: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `onboardingAttempts/${fbUser.uid}`);
      }

      const closingNow = partnerStatus === 'taken';
      const batch = writeBatch(db);

      batch.set(doc(db, 'slots', role), {
        slotId: role,
        uid: fbUser.uid,
        role,
        fullName,
        emailHash,
        claimedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'users', fbUser.uid), {
        userId: fbUser.uid,
        fullName,
        role,
        photoURL: '',
        bio: '',
        assistantQuestionVerified: true,
        assistantQuestionVerifiedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'users', fbUser.uid, 'private', 'account'), {
        userId: fbUser.uid,
        email: internalAccount,
        createdAt: serverTimestamp(),
      });

      if (closingNow) {
        batch.set(doc(db, 'system', 'registration'), {
          registrationClosed: true,
          closedAt: serverTimestamp(),
        });
      }

      batch.delete(attemptRef);

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `slots/${role}`);
      }

      const nowTs = Timestamp.now();
      finalProfile = {
        userId: fbUser.uid,
        fullName,
        role,
        photoURL: '',
        bio: '',
        assistantQuestionVerified: true,
        assistantQuestionVerifiedAt: nowTs,
        createdAt: nowTs,
        updatedAt: nowTs,
      };
    } else {
      const userRef = doc(db, 'users', fbUser.uid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        finalProfile = await syncUserProfileFromSlot(fbUser, role, fullName, true);
      } else {
        const existing = userSnap.data() as UserProfile;
        if (existing.assistantQuestionVerified !== true) {
          await updateDoc(userRef, {
            assistantQuestionVerified: true,
            assistantQuestionVerifiedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          finalProfile = {
            ...existing,
            assistantQuestionVerified: true,
          };
        } else {
          finalProfile = existing;
        }
      }
    }

    resetQuestionAttemptState();
    void syncRegistrationClosedIfBothClaimed();

    return {
      profile: finalProfile,
      registrationClosed: partnerStatus === 'taken',
    };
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
    const usesGoogleProvider = Boolean(
      current?.providerData.some((p) => p.providerId === 'google.com')
    );

    const result =
      current && usesGoogleProvider
        ? await reauthenticateWithPopup(current, googleProvider, browserPopupRedirectResolver)
        : await signInWithPopup(
            getDriveOAuthAuth(),
            googleProvider,
            browserPopupRedirectResolver
          );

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
  await Promise.all([
    signOut(auth),
    signOut(getDriveOAuthAuth()).catch(() => undefined),
  ]);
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

async function tryGetOwnSlot(
  slotId: ParticipantRole,
  uid: string
): Promise<'owned' | 'unclaimed' | 'taken'> {
  try {
    const snap = await getDoc(doc(db, 'slots', slotId));
    if (!snap.exists()) {
      return 'unclaimed';
    }
    return snap.data().uid === uid ? 'owned' : 'taken';
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: unknown }).code === 'permission-denied'
    ) {
      return 'taken';
    }
    handleFirestoreError(err, OperationType.GET, `slots/${slotId}`);
  }
}

async function syncUserProfileFromSlot(
  fbUser: FirebaseUser,
  role: ParticipantRole,
  fullName: AuthorizedFullName,
  verified = false
): Promise<UserProfile> {
  const accountEmail = (fbUser.email || `${role}${INTERNAL_EMAIL_SUFFIX}`).trim().toLowerCase();
  const batch = writeBatch(db);

  batch.set(doc(db, 'users', fbUser.uid), {
    userId: fbUser.uid,
    fullName,
    role,
    photoURL: '',
    bio: '',
    assistantQuestionVerified: verified,
    assistantQuestionVerifiedAt: verified ? serverTimestamp() : null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', fbUser.uid, 'private', 'account'), {
    userId: fbUser.uid,
    email: accountEmail,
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
  if (!email.endsWith(INTERNAL_EMAIL_SUFFIX)) {
    await signOut(auth).catch(() => undefined);
    return {
      status: 'denied',
      title: 'SESSÃO REINICIADA',
      reason: 'Escreva o seu nome completo para entrar no VAMOS AMOR!.',
    };
  }

  let userSnap;
  try {
    userSnap = await getDoc(doc(db, 'users', fbUser.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${fbUser.uid}`);
  }

  if (userSnap.exists()) {
    const profile = userSnap.data() as UserProfile;
    const slotStatus = await tryGetOwnSlot(profile.role, fbUser.uid);

    if (slotStatus === 'owned') {
      void syncRegistrationClosedIfBothClaimed();
      if (profile.assistantQuestionVerified === true) {
        return {
          status: 'authenticated',
          profile,
          registrationClosed: false,
        };
      }
      return {
        status: 'assistant_question_required',
        profile,
        registrationClosed: false,
      };
    }

    await signOut(auth);
    return {
      status: 'denied',
      title: 'NOME INVÁLIDO',
      reason: 'Esta sessão não possui autorização para utilizar esta plataforma.',
    };
  }

  const [oficioStatus, aliceStatus] = await Promise.all([
    tryGetOwnSlot('oficio', fbUser.uid),
    tryGetOwnSlot('alice', fbUser.uid),
  ]);

  if (oficioStatus === 'owned') {
    const profile = await syncUserProfileFromSlot(fbUser, 'oficio', OFICIO_FULL_NAME);
    void syncRegistrationClosedIfBothClaimed();
    return {
      status: 'assistant_question_required',
      profile,
      registrationClosed: false,
    };
  }

  if (aliceStatus === 'owned') {
    const profile = await syncUserProfileFromSlot(fbUser, 'alice', ALICE_FULL_NAME);
    void syncRegistrationClosedIfBothClaimed();
    return {
      status: 'assistant_question_required',
      profile,
      registrationClosed: false,
    };
  }

  await signOut(auth).catch(() => undefined);
  return {
    status: 'denied',
    title: 'ACESSO NECESSÁRIO',
    reason: 'Escreva o seu nome completo e responda às perguntas do casal para entrar.',
  };
}

export async function verifyAssistantDaughterQuestion(
  profile: UserProfile,
  answer: string
): Promise<UserProfile> {
  if (!matchesExpectedDaughterName(answer)) {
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
