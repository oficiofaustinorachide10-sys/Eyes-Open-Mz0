import React, { useEffect, useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  Heart,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
} from 'lucide-react';
import welcomeHeroImg from '../assets/images/vamos_amor_welcome_hero_1796932893460.jpg';
import {
  AdminIamRequiredError,
  MAX_DAUGHTER_QUESTION_ATTEMPTS,
  beginOnboardingAttemptForSignedInUser,
  formatFirebaseAuthError,
  getRememberedEmail,
  isValidEmailFormat,
  matchAuthorizedName,
  matchesExpectedFavoriteFood,
  matchesExpectedPartnerName,
  recoverPasswordBySecurityQuestions,
  sendPasswordResetEmailForAccount,
  setRememberedEmail,
  submitOnboardingDaughterAnswer,
  verifyAssistantDaughterQuestion,
} from '../lib/authService';
import { formatUserErrorMessage } from '../lib/errorHandler';
import { ParticipantRole, PendingOnboardingRecord, UserProfile } from '../types';

export interface InvalidAccessState {
  title: string;
  message: string;
}

interface WelcomeAuthViewProps {
  registrationClosed: boolean;
  pendingOnboarding: { fbUser: FirebaseUser; record: PendingOnboardingRecord } | null;
  pendingIdentityUser: FirebaseUser | null;
  pendingAssistantProfile: UserProfile | null;
  invalidAccess: InvalidAccessState | null;
  loadingAuth: boolean;
  errorMessage: string | null;
  onEmailLogin: (params: {
    email: string;
    password: string;
    rememberEmail: boolean;
  }) => Promise<void>;
  onEmailRegister: (params: {
    fullName: string;
    email: string;
    password: string;
    rememberEmail: boolean;
  }) => Promise<void>;
  onOnboardingStarted: (fbUser: FirebaseUser, record: PendingOnboardingRecord) => void;
  onOnboardingFailedAttempt: (failedAttempts: number) => void;
  onOnboardingCompleted: (profile: UserProfile, registrationClosed: boolean) => void;
  onOnboardingBlocked: (title: string, message: string) => void;
  onAssistantVerified: (profile: UserProfile) => void;
  onClearInvalidAccess: () => void;
  onSignOutAll: () => Promise<void>;
}

export const WelcomeAuthView: React.FC<WelcomeAuthViewProps> = ({
  registrationClosed,
  pendingOnboarding,
  pendingIdentityUser,
  pendingAssistantProfile,
  invalidAccess,
  loadingAuth,
  errorMessage: externalError,
  onEmailLogin,
  onEmailRegister,
  onOnboardingStarted,
  onOnboardingFailedAttempt,
  onOnboardingCompleted,
  onOnboardingBlocked,
  onAssistantVerified,
  onClearInvalidAccess,
  onSignOutAll,
}) => {
  const initialRemembered = getRememberedEmail();
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'recover'>('login');

  const [fullNameInput, setFullNameInput] = useState('');
  const [emailInput, setEmailInput] = useState(initialRemembered);
  const [passwordInput, setPasswordInput] = useState('');
  const [rememberEmail, setRememberEmail] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  // Password recovery state
  const [recoveryRole, setRecoveryRole] = useState<ParticipantRole>('alice');
  const [recoveryStep, setRecoveryStep] = useState<'partner' | 'food' | 'released'>('partner');
  const [recoveryPartnerName, setRecoveryPartnerName] = useState('');
  const [recoveryFavoriteFood, setRecoveryFavoriteFood] = useState('');
  const [recoveringPassword, setRecoveringPassword] = useState(false);
  const [releasedCredentials, setReleasedCredentials] = useState<{
    role: ParticipantRole;
    email: string;
    password: string;
  } | null>(null);
  const [copiedPassword, setCopiedPassword] = useState(false);
  const [iamFallbackNeeded, setIamFallbackNeeded] = useState(false);
  const [sendingResetLink, setSendingResetLink] = useState(false);
  const [resetLinkSentTo, setResetLinkSentTo] = useState<string | null>(null);

  const [localError, setLocalError] = useState<string | null>(null);
  const [invalidIdentityRejected, setInvalidIdentityRejected] = useState(false);
  const [verifyingIdentity, setVerifyingIdentity] = useState(false);

  const [daughterAnswer, setDaughterAnswer] = useState('');
  const [verifyingQuestion, setVerifyingQuestion] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (registrationClosed && authMode === 'register') {
      setAuthMode('login');
    }
  }, [registrationClosed, authMode]);

  const errorMessage = localError || externalError;

  const resetRecoveryState = () => {
    setRecoveryStep('partner');
    setRecoveryPartnerName('');
    setRecoveryFavoriteFood('');
    setReleasedCredentials(null);
    setCopiedPassword(false);
    setIamFallbackNeeded(false);
    setResetLinkSentTo(null);
  };

  const handleResetAndSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      setFullNameInput('');
      setPasswordInput('');
      setDaughterAnswer('');
      resetRecoveryState();
      setLocalError(null);
      setInvalidIdentityRejected(false);
      onClearInvalidAccess();
      await onSignOutAll();
      setEmailInput(getRememberedEmail());
    } finally {
      setSigningOut(false);
    }
  };

  const handleSwitchMode = (nextMode: 'login' | 'register' | 'recover') => {
    setAuthMode(nextMode);
    setLocalError(null);
    setInvalidIdentityRejected(false);
    setPasswordInput('');
    setShowPassword(false);
    resetRecoveryState();
    onClearInvalidAccess();
    const remembered = getRememberedEmail();
    if (nextMode !== 'register' && remembered && !emailInput) {
      setEmailInput(remembered);
    }
  };

  const handleSubmitRecoveryPartnerStep = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!isValidEmailFormat(emailInput)) {
      setLocalError('Introduza o endereço de e-mail Gmail da sua conta.');
      return;
    }

    if (!matchesExpectedPartnerName(recoveryRole, recoveryPartnerName)) {
      setLocalError(
        'O nome completo indicado não está correcto. Verifique e tente novamente.'
      );
      return;
    }

    setRecoveryFavoriteFood('');
    setRecoveryStep('food');
  };

  const handleSubmitRecoveryFoodStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recoveringPassword) return;
    setLocalError(null);

    if (!matchesExpectedFavoriteFood(recoveryFavoriteFood)) {
      setLocalError('Resposta incorrecta. Tente novamente.');
      return;
    }

    setRecoveringPassword(true);
    setIamFallbackNeeded(false);
    setResetLinkSentTo(null);
    try {
      const result = await recoverPasswordBySecurityQuestions({
        role: recoveryRole,
        email: emailInput,
        partnerName: recoveryPartnerName,
        favoriteFood: recoveryFavoriteFood,
      });
      setReleasedCredentials(result);
      setEmailInput(result.email);
      setPasswordInput(result.password);
      setRecoveryStep('released');
    } catch (err: unknown) {
      if (err instanceof AdminIamRequiredError) {
        setIamFallbackNeeded(true);
      }
      setLocalError(
        formatFirebaseAuthError(
          err,
          'Não foi possível concluir a recuperação de senha. Tente novamente.'
        )
      );
    } finally {
      setRecoveringPassword(false);
    }
  };

  const handleSendResetLinkFallback = async () => {
    if (sendingResetLink) return;
    setLocalError(null);
    setSendingResetLink(true);
    try {
      const targetEmail = await sendPasswordResetEmailForAccount(emailInput);
      setResetLinkSentTo(targetEmail);
    } catch (err: unknown) {
      setLocalError(
        formatFirebaseAuthError(
          err,
          'Não foi possível enviar o e-mail de redefinição. Tente novamente.'
        )
      );
    } finally {
      setSendingResetLink(false);
    }
  };

  const handleCopyRecoveredPassword = async () => {
    if (!releasedCredentials?.password || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(releasedCredentials.password);
      setCopiedPassword(true);
      setTimeout(() => setCopiedPassword(false), 2500);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const handleSubmitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loadingAuth) return;
    setLocalError(null);
    setInvalidIdentityRejected(false);

    try {
      await onEmailLogin({
        email: emailInput,
        password: passwordInput,
        rememberEmail,
      });
      setPasswordInput('');
    } catch (err: unknown) {
      setLocalError(
        formatFirebaseAuthError(err, 'Não foi possível iniciar sessão. Tente novamente.')
      );
    }
  };

  const handleSubmitRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loadingAuth) return;
    setLocalError(null);
    setInvalidIdentityRejected(false);

    if (!matchAuthorizedName(fullNameInput)) {
      setInvalidIdentityRejected(true);
      return;
    }

    try {
      await onEmailRegister({
        fullName: fullNameInput,
        email: emailInput,
        password: passwordInput,
        rememberEmail,
      });
      setPasswordInput('');
      setDaughterAnswer('');
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'NOME_INVALIDO') {
        setInvalidIdentityRejected(true);
        return;
      }
      setLocalError(
        formatFirebaseAuthError(err, 'Não foi possível criar a conta. Tente novamente.')
      );
    }
  };

  const handleSubmitFallbackIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingIdentityUser || verifyingIdentity) return;

    setLocalError(null);
    if (!matchAuthorizedName(fullNameInput)) {
      setInvalidIdentityRejected(true);
      return;
    }

    setVerifyingIdentity(true);
    try {
      const record = await beginOnboardingAttemptForSignedInUser(
        pendingIdentityUser,
        fullNameInput
      );
      setFullNameInput('');
      onOnboardingStarted(pendingIdentityUser, record);
    } catch (err: unknown) {
      setLocalError(
        formatUserErrorMessage(err, 'Não foi possível validar a sua identidade. Tente novamente.')
      );
    } finally {
      setVerifyingIdentity(false);
    }
  };

  const handleSubmitOnboardingQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingOnboarding || verifyingQuestion) return;

    setLocalError(null);
    setVerifyingQuestion(true);
    try {
      const outcome = await submitOnboardingDaughterAnswer(
        pendingOnboarding.record,
        pendingOnboarding.fbUser,
        daughterAnswer
      );

      if (outcome.status === 'verified') {
        setDaughterAnswer('');
        onOnboardingCompleted(outcome.profile, outcome.registrationClosed);
      } else if (outcome.status === 'wrong_attempt') {
        setDaughterAnswer('');
        onOnboardingFailedAttempt(outcome.failedAttempts);
        setLocalError(outcome.message);
      } else {
        setDaughterAnswer('');
        onOnboardingBlocked(outcome.title, outcome.message);
      }
    } catch (err: unknown) {
      setLocalError(
        formatFirebaseAuthError(err, 'Não foi possível validar a resposta. Tente novamente.')
      );
    } finally {
      setVerifyingQuestion(false);
    }
  };

  const handleSubmitLegacyAssistantQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingAssistantProfile || verifyingQuestion) return;

    setLocalError(null);
    setVerifyingQuestion(true);
    try {
      const verified = await verifyAssistantDaughterQuestion(
        pendingAssistantProfile,
        daughterAnswer
      );
      setDaughterAnswer('');
      onAssistantVerified(verified);
    } catch (err: unknown) {
      setLocalError(
        formatUserErrorMessage(err, 'A resposta não está correcta. Tenta novamente.')
      );
    } finally {
      setVerifyingQuestion(false);
    }
  };

  // 1. Blocked / Invalid Name Rejection Screen
  const activeInvalidState: InvalidAccessState | null = invalidIdentityRejected
    ? {
        title: 'NOME INVÁLIDO',
        message: 'Esta identidade não está autorizada a criar conta ou entrar no VAMOS AMOR!.',
      }
    : invalidAccess;

  if (activeInvalidState) {
    return (
      <div className="min-h-screen va-canvas flex items-center justify-center p-4 sm:p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="va-glass-card max-w-lg w-full p-7 sm:p-10 text-center space-y-6"
        >
          <div
            className="w-14 h-14 mx-auto rounded-full border flex items-center justify-center"
            style={{
              backgroundColor: 'var(--va-surface-soft)',
              borderColor: 'var(--va-border-strong)',
              color: 'var(--va-accent)',
            }}
          >
            <AlertTriangle className="w-6 h-6" />
          </div>

          <div className="space-y-3">
            <p
              className="text-xs uppercase tracking-[0.22em] font-semibold"
              style={{ color: 'var(--va-gold)' }}
            >
              VAMOS AMOR!
            </p>
            <h1
              className="font-editorial text-3xl sm:text-4xl font-semibold"
              style={{ color: 'var(--va-accent)' }}
            >
              {activeInvalidState.title}
            </h1>
            <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
              {activeInvalidState.message}
            </p>
          </div>

          <button
            type="button"
            disabled={signingOut}
            onClick={handleResetAndSignOut}
            className="va-btn-primary w-full min-h-[48px] py-3.5 px-6 rounded-2xl disabled:opacity-60 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {signingOut ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ArrowLeft className="w-4 h-4" />
            )}
            <span>Voltar</span>
          </button>
        </motion.div>
      </div>
    );
  }

  // 2. New Onboarding Security Question ("Seja bem-vindo X — Qual é o nome da vossa futura filha?" with 3 attempts)
  if (pendingOnboarding) {
    const firstName = pendingOnboarding.record.fullName.split(' ')[0];
    const failedCount = pendingOnboarding.record.failedAttempts;
    const attemptsRemaining = Math.max(0, MAX_DAUGHTER_QUESTION_ATTEMPTS - failedCount);

    return (
      <div className="min-h-screen va-canvas flex items-center justify-center p-4 sm:p-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="va-glass-card max-w-lg w-full p-6 sm:p-10 space-y-6"
        >
          <div
            className="flex items-center justify-between border-b pb-4"
            style={{ borderColor: 'var(--va-border)' }}
          >
            <span className="font-editorial text-2xl font-semibold" style={{ color: 'var(--va-accent)' }}>
              VAMOS AMOR!
            </span>
            <button
              type="button"
              disabled={signingOut}
              onClick={handleResetAndSignOut}
              className="min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              style={{ color: 'var(--va-text-muted)' }}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair</span>
            </button>
          </div>

          <div className="space-y-3">
            <div
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em]"
              style={{ color: 'var(--va-gold)' }}
            >
              <Sparkles className="w-4 h-4" />
              <span>ASSISTENTE VAMOS AMOR</span>
            </div>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold" style={{ color: 'var(--va-text)' }}>
              Seja bem-vindo, {firstName}! ❤️
            </h1>
            <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
              Só uma última pergunta para confirmar que esta conta pertence mesmo ao casal:
            </p>
          </div>

          <div
            className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-xs sm:text-sm"
            style={{
              backgroundColor: 'var(--va-surface-soft)',
              borderColor: attemptsRemaining === 1 ? 'var(--va-accent)' : 'var(--va-border)',
              color: attemptsRemaining === 1 ? 'var(--va-accent)' : 'var(--va-text-muted)',
            }}
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Tentativas restantes</span>
            </span>
            <span className="font-semibold" style={{ color: 'var(--va-text)' }}>
              {attemptsRemaining} de {MAX_DAUGHTER_QUESTION_ATTEMPTS}
            </span>
          </div>

          <form onSubmit={handleSubmitOnboardingQuestion} className="space-y-5">
            <div className="space-y-2">
              <label
                htmlFor="onboarding-daughter-question"
                className="block text-base font-medium"
                style={{ color: 'var(--va-text)' }}
              >
                Qual é o nome da vossa futura filha?
              </label>
              <input
                id="onboarding-daughter-question"
                type="text"
                required
                autoFocus
                autoComplete="off"
                value={daughterAnswer}
                onChange={(e) => {
                  setDaughterAnswer(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="Escreva a resposta"
                className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl border text-sm focus:outline-none"
                style={{
                  backgroundColor: 'var(--va-surface-soft)',
                  borderColor: 'var(--va-border)',
                  color: 'var(--va-text)',
                }}
              />
              <p className="text-xs leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
                Tem apenas 3 tentativas. Se errar todas, o seu e-mail será considerado invasor e bloqueado permanentemente.
              </p>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="p-3.5 rounded-2xl border text-xs sm:text-sm leading-relaxed"
                style={{
                  backgroundColor: 'var(--va-surface-soft)',
                  borderColor: 'var(--va-border-strong)',
                  color: 'var(--va-accent)',
                }}
              >
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={verifyingQuestion}
              className="va-btn-primary w-full min-h-[48px] py-3.5 px-6 rounded-2xl disabled:opacity-60 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {verifyingQuestion ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>A verificar resposta...</span>
                </>
              ) : (
                <>
                  <span>Confirmar e entrar</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  // 3. Legacy Assistant Security Question (for previously registered accounts pending verification)
  if (pendingAssistantProfile) {
    const firstName = pendingAssistantProfile.role === 'oficio' ? 'Ofício' : 'Alice';

    return (
      <div className="min-h-screen va-canvas flex items-center justify-center p-4 sm:p-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="va-glass-card max-w-lg w-full p-6 sm:p-10 space-y-6"
        >
          <div
            className="flex items-center justify-between border-b pb-4"
            style={{ borderColor: 'var(--va-border)' }}
          >
            <span className="font-editorial text-2xl font-semibold" style={{ color: 'var(--va-accent)' }}>
              VAMOS AMOR!
            </span>
            <button
              type="button"
              disabled={signingOut}
              onClick={handleResetAndSignOut}
              className="min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              style={{ color: 'var(--va-text-muted)' }}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair da conta</span>
            </button>
          </div>

          <div className="space-y-2.5">
            <div
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em]"
              style={{ color: 'var(--va-gold)' }}
            >
              <Sparkles className="w-4 h-4" />
              <span>ASSISTENTE VAMOS AMOR</span>
            </div>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold" style={{ color: 'var(--va-text)' }}>
              Seja bem-vindo, {firstName}! ❤️
            </h1>
            <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
              Antes de entrarmos, só uma última pergunta.
            </p>
          </div>

          <form onSubmit={handleSubmitLegacyAssistantQuestion} className="space-y-5">
            <div className="space-y-2">
              <label
                htmlFor="assistant-daughter-question"
                className="block text-base font-medium"
                style={{ color: 'var(--va-text)' }}
              >
                Qual é o nome da vossa futura filha?
              </label>
              <input
                id="assistant-daughter-question"
                type="text"
                required
                autoFocus
                autoComplete="off"
                value={daughterAnswer}
                onChange={(e) => {
                  setDaughterAnswer(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="Escreva a resposta"
                className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl border text-sm focus:outline-none"
                style={{
                  backgroundColor: 'var(--va-surface-soft)',
                  borderColor: 'var(--va-border)',
                  color: 'var(--va-text)',
                }}
              />
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="p-3.5 rounded-2xl border text-xs sm:text-sm leading-relaxed"
                style={{
                  backgroundColor: 'var(--va-surface-soft)',
                  borderColor: 'var(--va-border-strong)',
                  color: 'var(--va-accent)',
                }}
              >
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={verifyingQuestion}
              className="va-btn-primary w-full min-h-[48px] py-3.5 px-6 rounded-2xl disabled:opacity-60 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {verifyingQuestion ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>A confirmar...</span>
                </>
              ) : (
                <>
                  <span>Confirmar e entrar</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  // 4. Unbound session fallback (asks authorized name before entering 3-attempt daughter question)
  if (pendingIdentityUser) {
    return (
      <div className="min-h-screen va-canvas flex items-center justify-center p-4 sm:p-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="va-glass-card max-w-lg w-full p-6 sm:p-10 space-y-6"
        >
          <div
            className="flex items-center justify-between border-b pb-4"
            style={{ borderColor: 'var(--va-border)' }}
          >
            <span className="font-editorial text-2xl font-semibold" style={{ color: 'var(--va-accent)' }}>
              VAMOS AMOR!
            </span>
            <button
              type="button"
              disabled={signingOut}
              onClick={handleResetAndSignOut}
              className="min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              style={{ color: 'var(--va-text-muted)' }}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair da conta</span>
            </button>
          </div>

          <div className="space-y-3">
            <div
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em]"
              style={{ color: 'var(--va-gold)' }}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Validação de Identidade</span>
            </div>
            <h1 className="font-editorial text-3xl font-semibold" style={{ color: 'var(--va-text)' }}>
              Confirme o seu nome ❤️
            </h1>
            {pendingIdentityUser.email && (
              <p className="text-xs sm:text-sm truncate" style={{ color: 'var(--va-text-muted)' }}>
                {pendingIdentityUser.email}
              </p>
            )}
          </div>

          <form onSubmit={handleSubmitFallbackIdentity} className="space-y-5">
            <div className="space-y-1.5">
              <label htmlFor="fallback-full-name" className="block text-sm font-medium" style={{ color: 'var(--va-text)' }}>
                Nome completo autorizado <span style={{ color: 'var(--va-accent)' }}>*</span>
              </label>
              <input
                id="fallback-full-name"
                type="text"
                required
                autoFocus
                value={fullNameInput}
                onChange={(e) => {
                  setFullNameInput(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="Escreva o seu nome completo"
                className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border text-sm focus:outline-none"
                style={{
                  backgroundColor: 'var(--va-surface-soft)',
                  borderColor: 'var(--va-border)',
                  color: 'var(--va-text)',
                }}
              />
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="p-3.5 rounded-2xl border text-xs sm:text-sm leading-relaxed"
                style={{
                  backgroundColor: 'var(--va-surface-soft)',
                  borderColor: 'var(--va-border-strong)',
                  color: 'var(--va-accent)',
                }}
              >
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={verifyingIdentity}
              className="va-btn-primary w-full min-h-[48px] py-3.5 px-6 rounded-2xl disabled:opacity-60 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {verifyingIdentity ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>A validar...</span>
                </>
              ) : (
                <>
                  <span>Prosseguir</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  // 5. Primary Gmail + Password Auth Screen (Login + Create Account view)
  const hasRemembered = Boolean(getRememberedEmail());

  return (
    <div className="min-h-screen va-canvas flex flex-col">
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-14 items-center">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="space-y-6 max-w-xl w-full"
        >
          <div className="space-y-3">
            <div
              className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.22em] font-semibold"
              style={{ color: 'var(--va-gold)' }}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Espaço Privado · Acesso Exclusivo</span>
            </div>

            <h1
              className="font-editorial text-5xl sm:text-6xl font-semibold tracking-tight leading-[1.03]"
              style={{ color: 'var(--va-accent)' }}
            >
              VAMOS AMOR! ❤️
            </h1>

            <p className="font-editorial italic text-xl sm:text-2xl leading-snug" style={{ color: 'var(--va-text)' }}>
              {authMode === 'recover'
                ? 'Recupere o acesso respondendo às duas perguntas do casal.'
                : registrationClosed
                  ? 'Que bom ter-te de volta.'
                  : authMode === 'register'
                    ? 'Crie a sua conta para entrar no nosso refúgio.'
                    : 'Entre com o seu Gmail e senha para continuar.'}
            </p>
          </div>

          <div className="va-glass-card p-6 sm:p-7 space-y-5">
            {authMode === 'recover' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4" style={{ color: 'var(--va-accent)' }} />
                    <h2 className="font-editorial text-2xl font-semibold" style={{ color: 'var(--va-text)' }}>
                      Recuperar senha
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSwitchMode('login')}
                    className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                    style={{ color: 'var(--va-text-muted)' }}
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Voltar ao login</span>
                  </button>
                </div>

                {recoveryStep === 'partner' && (
                  <form onSubmit={handleSubmitRecoveryPartnerStep} className="space-y-4">
                    <div className="space-y-1.5">
                      <span className="block text-sm font-medium" style={{ color: 'var(--va-text)' }}>
                        Quem está a recuperar a senha?
                      </span>
                      <div className="grid grid-cols-2 gap-2.5">
                        {(
                          [
                            { role: 'alice', label: 'Sou a Alice' },
                            { role: 'oficio', label: 'Sou o Ofício' },
                          ] as const
                        ).map((option) => {
                          const selected = recoveryRole === option.role;
                          return (
                            <button
                              key={option.role}
                              type="button"
                              onClick={() => {
                                setRecoveryRole(option.role);
                                if (localError) setLocalError(null);
                              }}
                              className="min-h-[44px] px-4 py-2 rounded-2xl border text-sm font-medium transition-colors cursor-pointer"
                              style={{
                                backgroundColor: selected
                                  ? 'var(--va-accent-soft)'
                                  : 'var(--va-surface-soft)',
                                borderColor: selected
                                  ? 'var(--va-accent)'
                                  : 'var(--va-border)',
                                color: selected ? 'var(--va-accent)' : 'var(--va-text)',
                              }}
                            >
                              {option.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="recover-email" className="block text-sm font-medium" style={{ color: 'var(--va-text)' }}>
                        O seu E-mail (Gmail)
                      </label>
                      <div className="relative">
                        <Mail
                          className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                          style={{ color: 'var(--va-text-muted)' }}
                        />
                        <input
                          id="recover-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={emailInput}
                          onChange={(e) => {
                            setEmailInput(e.target.value);
                            if (localError) setLocalError(null);
                          }}
                          placeholder="seunome@gmail.com"
                          className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-2xl border text-sm focus:outline-none"
                          style={{
                            backgroundColor: 'var(--va-surface-soft)',
                            borderColor: 'var(--va-border)',
                            color: 'var(--va-text)',
                          }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="recover-partner-name" className="block text-sm font-medium" style={{ color: 'var(--va-text)' }}>
                        {recoveryRole === 'alice'
                          ? 'Qual é o nome completo do seu parceiro?'
                          : 'Qual é o nome completo da sua parceira?'}
                      </label>
                      <input
                        id="recover-partner-name"
                        type="text"
                        required
                        autoFocus
                        autoComplete="off"
                        value={recoveryPartnerName}
                        onChange={(e) => {
                          setRecoveryPartnerName(e.target.value);
                          if (localError) setLocalError(null);
                        }}
                        placeholder="Escreva o nome completo"
                        className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border text-sm focus:outline-none"
                        style={{
                          backgroundColor: 'var(--va-surface-soft)',
                          borderColor: 'var(--va-border)',
                          color: 'var(--va-text)',
                        }}
                      />
                    </div>

                    {errorMessage && (
                      <div
                        role="alert"
                        className="p-3.5 rounded-2xl border text-xs sm:text-sm leading-relaxed"
                        style={{
                          backgroundColor: 'var(--va-surface-soft)',
                          borderColor: 'var(--va-border-strong)',
                          color: 'var(--va-accent)',
                        }}
                      >
                        {errorMessage}
                      </div>
                    )}

                    <button
                      type="submit"
                      className="va-btn-primary w-full min-h-[48px] px-6 py-3.5 rounded-2xl text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Prosseguir</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>
                )}

                {recoveryStep === 'food' && (
                  <form onSubmit={handleSubmitRecoveryFoodStep} className="space-y-4">
                    <div
                      className="p-3.5 rounded-2xl border flex items-center gap-2.5 text-sm font-semibold"
                      style={{
                        backgroundColor: 'var(--va-gold-soft)',
                        borderColor: 'var(--va-gold)',
                        color: 'var(--va-text)',
                      }}
                    >
                      <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--va-gold)' }} />
                      <span>Muito bem! ❤️ Próxima pergunta:</span>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="recover-favorite-food" className="block text-sm font-medium" style={{ color: 'var(--va-text)' }}>
                        {recoveryRole === 'alice'
                          ? 'Qual é o prato favorito dele em termos de comida?'
                          : 'Qual é o prato favorito dela em termos de comida?'}
                      </label>
                      <input
                        id="recover-favorite-food"
                        type="text"
                        required
                        autoFocus
                        autoComplete="off"
                        value={recoveryFavoriteFood}
                        onChange={(e) => {
                          setRecoveryFavoriteFood(e.target.value);
                          if (localError) setLocalError(null);
                        }}
                        placeholder="Escreva o prato favorito"
                        className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border text-sm focus:outline-none"
                        style={{
                          backgroundColor: 'var(--va-surface-soft)',
                          borderColor: 'var(--va-border)',
                          color: 'var(--va-text)',
                        }}
                      />
                    </div>

                    {errorMessage && (
                      <div
                        role="alert"
                        className="p-3.5 rounded-2xl border text-xs sm:text-sm leading-relaxed space-y-2.5"
                        style={{
                          backgroundColor: 'var(--va-surface-soft)',
                          borderColor: 'var(--va-border-strong)',
                          color: 'var(--va-accent)',
                        }}
                      >
                        <p>{errorMessage}</p>
                        {iamFallbackNeeded && !resetLinkSentTo && (
                          <button
                            type="button"
                            disabled={sendingResetLink}
                            onClick={handleSendResetLinkFallback}
                            className="min-h-[40px] px-4 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
                            style={{
                              backgroundColor: 'var(--va-surface)',
                              borderColor: 'var(--va-accent)',
                              color: 'var(--va-accent)',
                            }}
                          >
                            {sendingResetLink ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Mail className="w-3.5 h-3.5" />
                            )}
                            <span>Enviar link de redefinição para o Gmail</span>
                          </button>
                        )}
                      </div>
                    )}

                    {resetLinkSentTo && (
                      <div
                        className="p-3.5 rounded-2xl border text-xs sm:text-sm leading-relaxed"
                        style={{
                          backgroundColor: 'var(--va-gold-soft)',
                          borderColor: 'var(--va-gold)',
                          color: 'var(--va-text)',
                        }}
                      >
                        Enviámos um e-mail de redefinição de senha para <strong>{resetLinkSentTo}</strong>. Abra a sua caixa de entrada para escolher a nova senha e voltar a entrar.
                      </div>
                    )}

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setLocalError(null);
                          setRecoveryStep('partner');
                        }}
                        className="min-h-[48px] px-4 rounded-2xl border text-sm font-medium cursor-pointer"
                        style={{
                          backgroundColor: 'var(--va-surface-soft)',
                          borderColor: 'var(--va-border)',
                          color: 'var(--va-text-muted)',
                        }}
                      >
                        Voltar
                      </button>
                      <button
                        type="submit"
                        disabled={recoveringPassword}
                        className="va-btn-primary flex-1 min-h-[48px] px-6 py-3.5 rounded-2xl disabled:opacity-60 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {recoveringPassword ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>A liberar nova senha...</span>
                          </>
                        ) : (
                          <>
                            <span>Liberar nova senha</span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}

                {recoveryStep === 'released' && releasedCredentials && (
                  <div className="space-y-4">
                    <div
                      className="p-4 rounded-2xl border space-y-2"
                      style={{
                        backgroundColor: 'var(--va-gold-soft)',
                        borderColor: 'var(--va-gold)',
                      }}
                    >
                      <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] font-semibold" style={{ color: 'var(--va-gold)' }}>
                        <Sparkles className="w-4 h-4" />
                        <span>Muito bem! Nova senha liberada</span>
                      </div>
                      <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--va-text)' }}>
                        Pode passar a utilizar esta senha aleatória para entrar na sua conta ({releasedCredentials.email}):
                      </p>
                      <div
                        className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border"
                        style={{
                          backgroundColor: 'var(--va-surface)',
                          borderColor: 'var(--va-border-strong)',
                        }}
                      >
                        <code className="text-lg sm:text-xl font-bold tracking-wider" style={{ color: 'var(--va-accent)' }}>
                          {releasedCredentials.password}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopyRecoveredPassword}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                          style={{
                            backgroundColor: 'var(--va-surface-soft)',
                            borderColor: 'var(--va-border)',
                            color: 'var(--va-text)',
                          }}
                        >
                          {copiedPassword ? (
                            <>
                              <Check className="w-3.5 h-3.5" style={{ color: 'var(--va-accent)' }} />
                              <span>Copiada</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const targetEmail = releasedCredentials.email;
                        const targetPassword = releasedCredentials.password;
                        setAuthMode('login');
                        setLocalError(null);
                        setEmailInput(targetEmail);
                        setPasswordInput(targetPassword);
                        setShowPassword(true);
                        resetRecoveryState();
                      }}
                      className="va-btn-primary w-full min-h-[48px] px-6 py-3.5 rounded-2xl text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Entrar agora com esta senha</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ) : authMode === 'register' && !registrationClosed ? (
              <form onSubmit={handleSubmitRegister} className="space-y-4">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <div className="flex items-center gap-2">
                    <UserPlus className="w-4 h-4" style={{ color: 'var(--va-accent)' }} />
                    <h2 className="font-editorial text-2xl font-semibold" style={{ color: 'var(--va-text)' }}>
                      Criar conta
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSwitchMode('login')}
                    className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                    style={{ color: 'var(--va-text-muted)' }}
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Já tenho conta</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="register-name" className="block text-sm font-medium" style={{ color: 'var(--va-text)' }}>
                    Nome
                  </label>
                  <div className="relative">
                    <User
                      className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: 'var(--va-text-muted)' }}
                    />
                    <input
                      id="register-name"
                      type="text"
                      required
                      autoFocus
                      autoComplete="name"
                      value={fullNameInput}
                      onChange={(e) => {
                        setFullNameInput(e.target.value);
                        if (localError) setLocalError(null);
                      }}
                      placeholder="Escreva o seu nome completo"
                      className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-2xl border text-sm focus:outline-none"
                      style={{
                        backgroundColor: 'var(--va-surface-soft)',
                        borderColor: 'var(--va-border)',
                        color: 'var(--va-text)',
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="register-email" className="block text-sm font-medium" style={{ color: 'var(--va-text)' }}>
                    E-mail
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: 'var(--va-text-muted)' }}
                    />
                    <input
                      id="register-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={emailInput}
                      onChange={(e) => {
                        setEmailInput(e.target.value);
                        if (localError) setLocalError(null);
                      }}
                      placeholder="seunome@gmail.com"
                      className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-2xl border text-sm focus:outline-none"
                      style={{
                        backgroundColor: 'var(--va-surface-soft)',
                        borderColor: 'var(--va-border)',
                        color: 'var(--va-text)',
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="register-password" className="block text-sm font-medium" style={{ color: 'var(--va-text)' }}>
                    Senha
                  </label>
                  <div className="relative">
                    <Lock
                      className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: 'var(--va-text-muted)' }}
                    />
                    <input
                      id="register-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={passwordInput}
                      onChange={(e) => {
                        setPasswordInput(e.target.value);
                        if (localError) setLocalError(null);
                      }}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full min-h-[46px] pl-10 pr-11 py-2.5 rounded-2xl border text-sm focus:outline-none"
                      style={{
                        backgroundColor: 'var(--va-surface-soft)',
                        borderColor: 'var(--va-border)',
                        color: 'var(--va-text)',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 cursor-pointer"
                      style={{ color: 'var(--va-text-muted)' }}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2.5 text-xs sm:text-sm cursor-pointer select-none" style={{ color: 'var(--va-text-muted)' }}>
                  <input
                    type="checkbox"
                    checked={rememberEmail}
                    onChange={(e) => setRememberEmail(e.target.checked)}
                    className="h-4 w-4 rounded accent-[var(--va-accent)]"
                  />
                  <span>Lembrar o meu Gmail neste dispositivo</span>
                </label>

                {errorMessage && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-2xl border text-xs sm:text-sm leading-relaxed"
                    style={{
                      backgroundColor: 'var(--va-surface-soft)',
                      borderColor: 'var(--va-border-strong)',
                      color: 'var(--va-accent)',
                    }}
                  >
                    {errorMessage}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loadingAuth}
                  className="va-btn-primary w-full min-h-[48px] px-6 py-3.5 rounded-2xl disabled:opacity-60 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loadingAuth ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>A validar dados...</span>
                    </>
                  ) : (
                    <>
                      <span>Prosseguir</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSubmitLogin} className="space-y-4">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <div className="flex items-center gap-2">
                    <Heart className="w-4 h-4 fill-current" style={{ color: 'var(--va-accent)' }} />
                    <h2 className="font-editorial text-2xl font-semibold" style={{ color: 'var(--va-text)' }}>
                      Iniciar sessão
                    </h2>
                  </div>
                  {hasRemembered && (
                    <button
                      type="button"
                      onClick={() => {
                        setRememberedEmail(null);
                        setEmailInput('');
                        setRememberEmail(false);
                      }}
                      className="text-xs hover:underline cursor-pointer"
                      style={{ color: 'var(--va-text-muted)' }}
                    >
                      Usar outro Gmail
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="login-email" className="block text-sm font-medium" style={{ color: 'var(--va-text)' }}>
                    E-mail (Gmail)
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: 'var(--va-text-muted)' }}
                    />
                    <input
                      id="login-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={emailInput}
                      onChange={(e) => {
                        setEmailInput(e.target.value);
                        if (localError) setLocalError(null);
                      }}
                      placeholder="seunome@gmail.com"
                      className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-2xl border text-sm focus:outline-none"
                      style={{
                        backgroundColor: 'var(--va-surface-soft)',
                        borderColor: 'var(--va-border)',
                        color: 'var(--va-text)',
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="login-password" className="block text-sm font-medium" style={{ color: 'var(--va-text)' }}>
                    Senha
                  </label>
                  <div className="relative">
                    <Lock
                      className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: 'var(--va-text-muted)' }}
                    />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={passwordInput}
                      onChange={(e) => {
                        setPasswordInput(e.target.value);
                        if (localError) setLocalError(null);
                      }}
                      placeholder="Introduza a sua senha"
                      className="w-full min-h-[46px] pl-10 pr-11 py-2.5 rounded-2xl border text-sm focus:outline-none"
                      style={{
                        backgroundColor: 'var(--va-surface-soft)',
                        borderColor: 'var(--va-border)',
                        color: 'var(--va-text)',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 cursor-pointer"
                      style={{ color: 'var(--va-text-muted)' }}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <label className="flex items-center gap-2.5 text-xs sm:text-sm cursor-pointer select-none" style={{ color: 'var(--va-text-muted)' }}>
                    <input
                      type="checkbox"
                      checked={rememberEmail}
                      onChange={(e) => setRememberEmail(e.target.checked)}
                      className="h-4 w-4 rounded accent-[var(--va-accent)]"
                    />
                    <span>Lembrar o meu Gmail</span>
                  </label>

                  <button
                    type="button"
                    disabled={loadingAuth}
                    onClick={() => handleSwitchMode('recover')}
                    className="text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 hover:underline cursor-pointer"
                    style={{ color: 'var(--va-accent)' }}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Recuperar senha</span>
                  </button>
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-2xl border text-xs sm:text-sm leading-relaxed"
                    style={{
                      backgroundColor: 'var(--va-surface-soft)',
                      borderColor: 'var(--va-border-strong)',
                      color: 'var(--va-accent)',
                    }}
                  >
                    {errorMessage}
                  </div>
                )}

                <div className="space-y-3 pt-1">
                  <button
                    type="submit"
                    disabled={loadingAuth}
                    className="va-btn-primary w-full min-h-[48px] px-6 py-3.5 rounded-2xl disabled:opacity-60 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {loadingAuth ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>A entrar...</span>
                      </>
                    ) : (
                      <>
                        <span>Entrar</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  {!registrationClosed && (
                    <button
                      type="button"
                      disabled={loadingAuth}
                      onClick={() => handleSwitchMode('register')}
                      className="w-full min-h-[46px] px-6 py-3 rounded-2xl border text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      style={{
                        backgroundColor: 'var(--va-surface-soft)',
                        borderColor: 'var(--va-border)',
                        color: 'var(--va-accent)',
                      }}
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Criar conta</span>
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>

          <p className="text-xs leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
            Acesso exclusivo para Ofício &amp; Alice com Gmail e senha · Armazenamento privado no Google Drive.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.55 }}
          className="va-glass-card p-2.5 sm:p-3 overflow-hidden"
        >
          <div className="relative overflow-hidden rounded-[20px] aspect-[4/3] lg:aspect-[16/12]">
            <img
              src={welcomeHeroImg}
              alt="Cartas seladas com lacre cor de vinho, rosa suave e caneta dourada"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/60 via-black/20 to-transparent text-white">
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#F3D9A4] font-semibold">
                Ofício &amp; Alice
              </p>
              <p className="font-editorial text-xl sm:text-2xl leading-snug">
                O nosso santuário privado de memórias
              </p>
            </div>
          </div>
        </motion.div>
      </main>

      <footer
        className="max-w-6xl w-full mx-auto px-6 py-6 border-t text-xs flex flex-col sm:flex-row items-center justify-between gap-2"
        style={{ borderColor: 'var(--va-border)', color: 'var(--va-text-muted)' }}
      >
        <span>VAMOS AMOR! — Cada momento merece ficar para sempre. ❤️</span>
        <span>Espaço Privado</span>
      </footer>
    </div>
  );
};
