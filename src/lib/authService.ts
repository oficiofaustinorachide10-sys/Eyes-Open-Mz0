import {
  GoogleAuthProvider,
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  reauthenticateWithPopup,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  browserPopupRedirectResolver,
  db,
  ensureAuthPersistence,
  getDriveOAuthAuth,
  googleProvider,
} from './firebase';
import { formatUserErrorMessage, handleFirestoreError, OperationType } from './errorHandler';
import {
  AuthorizedFullName,
  ParticipantRole,
  PendingOnboardingRecord,
  UserProfile,
} from '../types';

export const OFICIO_FULL_NAME: AuthorizedFullName = 'Ofício Faustino Rachide';
export const ALICE_FULL_NAME: AuthorizedFullName = 'Alice Samuel Banda';
export const ASSISTANT_EXPECTED_ANSWER = 'tayamikah';
export const MAX_DAUGHTER_QUESTION_ATTEMPTS = 3;

const REMEMBERED_EMAIL_KEY = 'vamos_amor_remembered_email';
const EMAIL_BLOCKED_CODE = 'VAMOS_EMAIL_BLOCKED';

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

const FRESH_START_RESET_KEY = 'vamos_amor_clean_start_20261211_v1';

export function getRememberedEmail(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(REMEMBERED_EMAIL_KEY) || '';
  } catch {
    return '';
  }
}

export function setRememberedEmail(email: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized = (email || '').trim().toLowerCase();
    if (normalized) {
      window.localStorage.setItem(REMEMBERED_EMAIL_KEY, normalized);
    } else {
      window.localStorage.removeItem(REMEMBERED_EMAIL_KEY);
    }
  } catch {
    // Ignore restricted storage errors
  }
}

export async function clearStaleBrowserAuthCacheOnce(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage.getItem(FRESH_START_RESET_KEY) === '1') {
      return;
    }
    window.localStorage.removeItem(REMEMBERED_EMAIL_KEY);
    window.localStorage.setItem(FRESH_START_RESET_KEY, '1');
  } catch {
    return;
  }
  setDriveAccessToken(null);
  if (auth.currentUser) {
    await signOut(auth).catch(() => undefined);
  }
}

export function normalizeEmailInput(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmailInput(email));
}

export async function hashEmail(email: string): Promise<string> {
  const normalized = normalizeEmailInput(email);
  const bytes = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function checkEmailBlocked(
  email: string
): Promise<{ blocked: boolean; emailHash: string }> {
  const emailHash = await hashEmail(email);
  try {
    const snap = await getDoc(doc(db, 'blockedEmails', emailHash));
    return { blocked: snap.exists(), emailHash };
  } catch {
    return { blocked: false, emailHash };
  }
}

export class EmailBlockedError extends Error {
  code = EMAIL_BLOCKED_CODE;
  constructor(
    message = 'Este e-mail foi identificado como invasor após esgotar as 3 tentativas permitidas e está permanentemente bloqueado.'
  ) {
    super(message);
    this.name = 'EmailBlockedError';
  }
}

export function isEmailBlockedError(err: unknown): boolean {
  return (
    err instanceof EmailBlockedError ||
    (typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: unknown }).code === EMAIL_BLOCKED_CODE)
  );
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
      status: 'onboarding_question_required';
      fbUser: FirebaseUser;
      pendingOnboarding: PendingOnboardingRecord;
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

export type OnboardingAnswerOutcome =
  | {
      status: 'verified';
      profile: UserProfile;
      registrationClosed: boolean;
    }
  | {
      status: 'wrong_attempt';
      failedAttempts: number;
      attemptsRemaining: number;
      message: string;
    }
  | {
      status: 'blocked';
      title: string;
      message: string;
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
  fallback = 'Não foi possível concluir a autenticação. Tente novamente.'
): string {
  if (isEmailBlockedError(error)) {
    return (error as Error).message;
  }

  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const hostname =
    typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : 'este domínio';

  switch (code) {
    case 'auth/email-already-in-use':
      return 'Este e-mail já está registado. Volte ao ecrã de início de sessão e entre com a sua senha.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorrectos. Verifique os seus dados e tente novamente.';
    case 'auth/weak-password':
      return 'A senha é demasiado fraca. Utilize pelo menos 6 caracteres.';
    case 'auth/invalid-email':
      return 'Introduza um endereço de e-mail Gmail válido.';
    case 'auth/too-many-requests':
      return 'Demasiadas tentativas seguidas. Aguarde alguns instantes antes de tentar novamente.';
    case 'auth/user-disabled':
      return 'Esta conta foi desactivada.';
    case 'auth/requires-recent-login':
      return 'Por segurança, volte a iniciar sessão antes de concluir esta operação.';
    case 'auth/unauthorized-domain':
      return `O domínio "${hostname}" não está autorizado no Firebase Authentication. Adicione-o em Firebase Console → Authentication → Settings → Authorized domains.`;
    case 'auth/popup-closed-by-user':
      return 'A janela de autorização Google foi fechada antes de concluir.';
    case 'auth/cancelled-popup-request':
      return 'Já existe uma tentativa de autorização em curso. Conclua a janela aberta ou tente novamente.';
    case 'auth/popup-blocked':
      return 'O navegador bloqueou a janela do Google. Permita pop-ups para este site e tente novamente.';
    case 'auth/operation-not-allowed':
      return 'O método E-mail/Senha (ou Google) não está activado no Firebase Console (Authentication → Sign-in method).';
    case 'auth/operation-not-supported-in-this-environment':
      return 'Este ambiente restringe pop-ups ou armazenamento de terceiros. Abra a aplicação diretamente num separador do navegador.';
    case 'auth/network-request-failed':
      return 'Erro de ligação ao comunicar com o Firebase. Verifique a sua internet e tente novamente.';
    default: {
      const formatted = formatUserErrorMessage(error, fallback);
      if (
        formatted.includes('Missing or insufficient permissions') ||
        formatted.includes('permission-denied')
      ) {
        return 'A sessão foi autenticada, mas o Firestore recusou o acesso (verifique se as regras de segurança atualizadas estão publicadas no projeto Firebase ativo).';
      }
      if (formatted.includes('the client is offline') || formatted.includes('Failed to get document')) {
        return 'A sessão foi autorizada, mas não foi possível contactar o Firestore. Verifique o projectId e a base de dados configurados.';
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
        'O callback de autenticação falhou ao validar a sessão.'
      ),
    };
  }
}

export async function loginWithEmailAndPassword(params: {
  email: string;
  password: string;
  rememberEmail: boolean;
}): Promise<FirebaseUser> {
  const email = normalizeEmailInput(params.email);
  if (!isValidEmailFormat(email)) {
    throw new Error('Introduza um endereço de e-mail Gmail válido.');
  }
  if (!params.password) {
    throw new Error('Introduza a sua senha.');
  }

  setRememberedEmail(params.rememberEmail ? email : null);

  isSigningIn = true;
  try {
    await ensureAuthPersistence();
    const { blocked } = await checkEmailBlocked(email);
    if (blocked) {
      throw new EmailBlockedError();
    }
    const credential = await signInWithEmailAndPassword(auth, email, params.password);
    return credential.user;
  } finally {
    isSigningIn = false;
  }
}

export async function registerWithEmailAndPassword(params: {
  fullName: string;
  email: string;
  password: string;
  rememberEmail: boolean;
}): Promise<{ fbUser: FirebaseUser; pendingOnboarding: PendingOnboardingRecord }> {
  const matchedName = matchAuthorizedName(params.fullName);
  if (!matchedName) {
    throw new Error('NOME_INVALIDO');
  }

  const email = normalizeEmailInput(params.email);
  if (!isValidEmailFormat(email)) {
    throw new Error('Introduza um endereço de e-mail Gmail válido.');
  }
  if (params.password.length < 6) {
    throw new Error('A senha deve ter pelo menos 6 caracteres.');
  }

  setRememberedEmail(params.rememberEmail ? email : null);

  const remoteClosed = await fetchRegistrationClosedStatus();
  if (remoteClosed) {
    throw new Error('As duas contas autorizadas já foram criadas nesta plataforma.');
  }

  const { blocked, emailHash } = await checkEmailBlocked(email);
  if (blocked) {
    throw new EmailBlockedError();
  }

  const targetRole: ParticipantRole = matchedName === OFICIO_FULL_NAME ? 'oficio' : 'alice';

  isSigningIn = true;
  let createdUser: FirebaseUser | null = null;
  try {
    await ensureAuthPersistence();
    const credential = await createUserWithEmailAndPassword(auth, email, params.password);
    createdUser = credential.user;

    await updateProfile(createdUser, { displayName: matchedName }).catch(() => undefined);

    const existingTargetSlot = await tryGetOwnSlot(targetRole, createdUser.uid);
    if (existingTargetSlot === 'taken') {
      await createdUser.delete().catch(() => signOut(auth));
      throw new Error(
        `A conta de ${matchedName} já foi criada por outro utilizador. Utilize "Entrar" se já tem conta.`
      );
    }

    await setDoc(doc(db, 'onboardingAttempts', createdUser.uid), {
      userId: createdUser.uid,
      targetRole,
      emailHash,
      failedAttempts: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      fbUser: createdUser,
      pendingOnboarding: {
        userId: createdUser.uid,
        targetRole,
        fullName: matchedName,
        emailHash,
        failedAttempts: 0,
      },
    };
  } catch (err) {
    if (createdUser) {
      await createdUser.delete().catch(() => signOut(auth));
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
}

export async function beginOnboardingAttemptForSignedInUser(
  fbUser: FirebaseUser,
  enteredName: string
): Promise<PendingOnboardingRecord> {
  const matchedName = matchAuthorizedName(enteredName);
  if (!matchedName) {
    throw new Error('NOME_INVALIDO');
  }

  const email = normalizeEmailInput(fbUser.email || '');
  const { blocked, emailHash } = await checkEmailBlocked(email);
  if (blocked) {
    throw new EmailBlockedError();
  }

  const targetRole: ParticipantRole = matchedName === OFICIO_FULL_NAME ? 'oficio' : 'alice';
  const targetSlotStatus = await tryGetOwnSlot(targetRole, fbUser.uid);
  if (targetSlotStatus === 'taken') {
    throw new Error(`A conta de ${matchedName} já está associada a outro utilizador.`);
  }

  const attemptRef = doc(db, 'onboardingAttempts', fbUser.uid);
  const existing = await getDoc(attemptRef).catch(() => null);
  if (existing?.exists()) {
    const data = existing.data();
    return {
      userId: fbUser.uid,
      targetRole: (data.targetRole as ParticipantRole) || targetRole,
      fullName: data.targetRole === 'alice' ? ALICE_FULL_NAME : OFICIO_FULL_NAME,
      emailHash: String(data.emailHash || emailHash),
      failedAttempts: Number(data.failedAttempts || 0),
    };
  }

  await setDoc(attemptRef, {
    userId: fbUser.uid,
    targetRole,
    emailHash,
    failedAttempts: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    userId: fbUser.uid,
    targetRole,
    fullName: matchedName,
    emailHash,
    failedAttempts: 0,
  };
}

export async function submitOnboardingDaughterAnswer(
  pending: PendingOnboardingRecord,
  fbUser: FirebaseUser,
  answer: string
): Promise<OnboardingAnswerOutcome> {
  const normalizedAnswer = normalizePersonName(answer);

  if (normalizedAnswer === ASSISTANT_EXPECTED_ANSWER) {
    const partnerRole: ParticipantRole = pending.targetRole === 'oficio' ? 'alice' : 'oficio';
    const [ownStatus, partnerStatus] = await Promise.all([
      tryGetOwnSlot(pending.targetRole, fbUser.uid),
      tryGetOwnSlot(partnerRole, fbUser.uid),
    ]);

    if (partnerStatus === 'owned') {
      throw new Error('Esta conta já está associada ao outro perfil autorizado.');
    }
    if (ownStatus === 'taken') {
      throw new Error(`A conta de ${pending.fullName} já foi criada por outro utilizador.`);
    }

    const email = normalizeEmailInput(fbUser.email || '');
    const batch = writeBatch(db);

    if (ownStatus === 'unclaimed') {
      batch.set(doc(db, 'slots', pending.targetRole), {
        slotId: pending.targetRole,
        uid: fbUser.uid,
        role: pending.targetRole,
        fullName: pending.fullName,
        emailHash: pending.emailHash,
        claimedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'users', fbUser.uid), {
      userId: fbUser.uid,
      fullName: pending.fullName,
      role: pending.targetRole,
      photoURL: (fbUser.photoURL || '').slice(0, 1000),
      bio: '',
      assistantQuestionVerified: true,
      assistantQuestionVerifiedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', fbUser.uid, 'private', 'account'), {
      userId: fbUser.uid,
      email,
      createdAt: serverTimestamp(),
    });

    const closingNow = partnerStatus === 'taken';
    if (closingNow) {
      batch.set(doc(db, 'system', 'registration'), {
        registrationClosed: true,
        closedAt: serverTimestamp(),
      });
    }

    batch.delete(doc(db, 'onboardingAttempts', fbUser.uid));

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `slots/${pending.targetRole}`);
    }

    const profileSnap = await getDoc(doc(db, 'users', fbUser.uid));
    return {
      status: 'verified',
      profile: profileSnap.data() as UserProfile,
      registrationClosed: closingNow,
    };
  }

  // Wrong answer path -> read authoritative failed count & increment
  const attemptRef = doc(db, 'onboardingAttempts', fbUser.uid);
  const currentSnap = await getDoc(attemptRef).catch(() => null);
  const currentFailed = currentSnap?.exists()
    ? Number(currentSnap.data()?.failedAttempts ?? pending.failedAttempts)
    : pending.failedAttempts;
  const nextFailed = Math.min(MAX_DAUGHTER_QUESTION_ATTEMPTS, currentFailed + 1);

  if (nextFailed >= MAX_DAUGHTER_QUESTION_ATTEMPTS) {
    const email = normalizeEmailInput(fbUser.email || '');
    if (getRememberedEmail() === email) {
      setRememberedEmail(null);
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'blockedEmails', pending.emailHash), {
      emailHash: pending.emailHash,
      blockedByUid: fbUser.uid,
      reason: 'failed_daughter_question',
      failedAttempts: MAX_DAUGHTER_QUESTION_ATTEMPTS,
      blockedAt: serverTimestamp(),
    });
    batch.delete(attemptRef);

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `blockedEmails/${pending.emailHash}`);
    }

    await fbUser.delete().catch(() => signOut(auth));
    await signOut(auth).catch(() => undefined);

    return {
      status: 'blocked',
      title: 'E-MAIL BLOQUEADO',
      message:
        'Esgotou as 3 tentativas permitidas. O seu e-mail foi identificado como invasor e foi permanentemente bloqueado de criar conta aqui.',
    };
  }

  try {
    await updateDoc(attemptRef, {
      failedAttempts: nextFailed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `onboardingAttempts/${fbUser.uid}`);
  }

  const attemptsRemaining = MAX_DAUGHTER_QUESTION_ATTEMPTS - nextFailed;
  return {
    status: 'wrong_attempt',
    failedAttempts: nextFailed,
    attemptsRemaining,
    message:
      attemptsRemaining === 1
        ? 'Resposta incorrecta. Atenção: resta apenas 1 tentativa antes de o seu e-mail ser bloqueado.'
        : `Resposta incorrecta. Restam ${attemptsRemaining} tentativas.`,
  };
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
  const email = normalizeEmailInput(fbUser.email || '');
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
  const email = normalizeEmailInput(fbUser.email || '');
  const isPasswordUser = fbUser.providerData.some((p) => p.providerId === 'password');

  if (!email || (!isPasswordUser && !fbUser.emailVerified)) {
    await signOut(auth);
    return {
      status: 'denied',
      title: 'CONTA NÃO VERIFICADA',
      reason: 'Esta conta precisa de um endereço de e-mail válido para aceder a VAMOS AMOR!.',
    };
  }

  // 0. Check permanent intruder blocklist first
  const { blocked, emailHash } = await checkEmailBlocked(email);
  if (blocked) {
    await signOut(auth);
    return {
      status: 'denied',
      title: 'E-MAIL BLOQUEADO',
      reason:
        'Este e-mail foi identificado como invasor após esgotar as 3 tentativas e está permanentemente bloqueado de criar conta aqui.',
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

  // 2. Restore if slot already belongs to this UID (e.g. profile recovery)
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

  // 3. Resume pending onboarding attempt (cannot reset 3 attempts by refreshing)
  const attemptSnap = await getDoc(doc(db, 'onboardingAttempts', fbUser.uid)).catch(() => null);
  if (attemptSnap?.exists()) {
    const data = attemptSnap.data();
    const failedAttempts = Number(data.failedAttempts ?? 0);
    if (failedAttempts >= MAX_DAUGHTER_QUESTION_ATTEMPTS) {
      const batch = writeBatch(db);
      batch.set(doc(db, 'blockedEmails', emailHash), {
        emailHash,
        blockedByUid: fbUser.uid,
        reason: 'failed_daughter_question',
        failedAttempts: MAX_DAUGHTER_QUESTION_ATTEMPTS,
        blockedAt: serverTimestamp(),
      });
      batch.delete(doc(db, 'onboardingAttempts', fbUser.uid));
      await batch.commit().catch(() => undefined);
      await fbUser.delete().catch(() => signOut(auth));
      await signOut(auth).catch(() => undefined);
      return {
        status: 'denied',
        title: 'E-MAIL BLOQUEADO',
        reason:
          'Esgotou as 3 tentativas permitidas. O seu e-mail foi identificado como invasor e foi permanentemente bloqueado de criar conta aqui.',
      };
    }

    const targetRole: ParticipantRole = data.targetRole === 'alice' ? 'alice' : 'oficio';
    const remoteClosed = await fetchRegistrationClosedStatus();
    return {
      status: 'onboarding_question_required',
      fbUser,
      pendingOnboarding: {
        userId: fbUser.uid,
        targetRole,
        fullName: targetRole === 'oficio' ? OFICIO_FULL_NAME : ALICE_FULL_NAME,
        emailHash: String(data.emailHash || emailHash),
        failedAttempts,
      },
      registrationClosed: remoteClosed,
    };
  }

  // 4. Reject immediately if both authorized accounts are already bound (3rd account protection)
  const remoteClosed = await fetchRegistrationClosedStatus();
  const effectiveClosed = remoteClosed || (oficioStatus === 'taken' && aliceStatus === 'taken');
  if (effectiveClosed) {
    await signOut(auth);
    return {
      status: 'denied',
      title: 'ACESSO RESTRITO',
      reason: 'As duas contas autorizadas já estão registadas. Esta conta não possui autorização.',
    };
  }

  // 5. Fallback for any existing unbound Auth user (must confirm authorized name to enter 3-attempt check)
  return {
    status: 'identity_required',
    fbUser,
    registrationClosed: false,
  };
}

export async function verifyAssistantDaughterQuestion(
  profile: UserProfile,
  answer: string
): Promise<UserProfile> {
  const normalized = normalizePersonName(answer);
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

export function matchesExpectedPartnerName(
  recoveringRole: ParticipantRole,
  enteredPartnerName: string
): boolean {
  const normalized = normalizePersonName(enteredPartnerName);
  const expected =
    recoveringRole === 'alice' ? 'oficio faustino rachide' : 'alice samuel banda';
  return normalized === expected;
}

export function matchesExpectedFavoriteFood(answer: string): boolean {
  const cleaned = answer.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  return normalizePersonName(cleaned) === 'massa';
}

export class AdminIamRequiredError extends Error {
  code = 'ADMIN_IAM_REQUIRED';
  constructor(message: string) {
    super(message);
    this.name = 'AdminIamRequiredError';
  }
}

export async function recoverPasswordBySecurityQuestions(params: {
  role: ParticipantRole;
  email: string;
  partnerName: string;
  favoriteFood: string;
}): Promise<{ role: ParticipantRole; email: string; password: string }> {
  const email = normalizeEmailInput(params.email);
  if (!isValidEmailFormat(email)) {
    throw new Error('Introduza um endereço de e-mail Gmail válido.');
  }

  const { blocked } = await checkEmailBlocked(email);
  if (blocked) {
    throw new EmailBlockedError();
  }

  if (!matchesExpectedPartnerName(params.role, params.partnerName)) {
    throw new Error('O nome completo do parceiro não está correcto. Tente novamente.');
  }

  if (!matchesExpectedFavoriteFood(params.favoriteFood)) {
    throw new Error('A resposta sobre o prato favorito não está correcta. Tente novamente.');
  }

  const response = await fetch('/api/auth/recover-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      role: params.role,
      email,
      partnerName: params.partnerName.trim(),
      favoriteFood: params.favoriteFood.trim(),
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    code?: string;
    error?: string;
    role?: ParticipantRole;
    email?: string;
    password?: string;
  };

  if (!response.ok) {
    if (payload.code === 'ADMIN_IAM_REQUIRED') {
      throw new AdminIamRequiredError(
        payload.error ||
          'O servidor ainda precisa de autorização administrativa no Firebase para redefinir a senha automaticamente.'
      );
    }
    throw new Error(
      payload.error || 'Não foi possível recuperar a senha. Tente novamente.'
    );
  }

  if (!payload.password || !payload.email || !payload.role) {
    throw new Error('Resposta inválida do servidor ao gerar a nova senha.');
  }

  setRememberedEmail(payload.email);
  return {
    role: payload.role,
    email: payload.email,
    password: payload.password,
  };
}

export async function sendPasswordResetEmailForAccount(email: string): Promise<string> {
  const normalized = normalizeEmailInput(email);
  if (!isValidEmailFormat(normalized)) {
    throw new Error('Introduza um endereço de e-mail Gmail válido.');
  }
  const { blocked } = await checkEmailBlocked(normalized);
  if (blocked) {
    throw new EmailBlockedError();
  }
  await sendPasswordResetEmail(auth, normalized);
  return normalized;
}


