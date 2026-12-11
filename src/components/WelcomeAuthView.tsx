import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Heart,
  Loader2,
  Lock,
  LogOut,
  ShieldAlert,
  Sparkles,
  User,
} from 'lucide-react';
import welcomeHeroImg from '../assets/images/vamos_amor_welcome_hero_1796932893460.jpg';
import {
  MAX_QUESTION_ATTEMPTS,
  formatFirebaseAuthError,
  getQuestionAttemptState,
  getRoleForAuthorizedName,
  matchAuthorizedName,
  matchesExpectedDaughterName,
  matchesExpectedFavoriteFood,
  matchesExpectedPartnerName,
  recordFailedQuestionAttempt,
  verifyAssistantDaughterQuestion,
} from '../lib/authService';
import { formatUserErrorMessage } from '../lib/errorHandler';
import { AuthorizedFullName, UserProfile } from '../types';

export interface InvalidAccessState {
  title: string;
  message: string;
}

interface WelcomeAuthViewProps {
  pendingAssistantProfile: UserProfile | null;
  invalidAccess: InvalidAccessState | null;
  loadingAuth: boolean;
  errorMessage: string | null;
  onCompleteNameQuestionsAuth: (params: {
    fullName: AuthorizedFullName;
    daughterName: string;
    partnerName: string;
    favoriteFood: string;
  }) => Promise<void>;
  onAssistantVerified: (profile: UserProfile) => void;
  onClearInvalidAccess: () => void;
  onSignOutAll: () => Promise<void>;
}

export const WelcomeAuthView: React.FC<WelcomeAuthViewProps> = ({
  pendingAssistantProfile,
  invalidAccess,
  loadingAuth,
  errorMessage: externalError,
  onCompleteNameQuestionsAuth,
  onAssistantVerified,
  onClearInvalidAccess,
  onSignOutAll,
}) => {
  const [fullNameInput, setFullNameInput] = useState('');
  const [matchedName, setMatchedName] = useState<AuthorizedFullName | null>(null);
  const [questionIndex, setQuestionIndex] = useState<0 | 1 | 2>(0);

  const [daughterAnswer, setDaughterAnswer] = useState('');
  const [partnerNameAnswer, setPartnerNameAnswer] = useState('');
  const [favoriteFoodAnswer, setFavoriteFoodAnswer] = useState('');

  const [attemptState, setAttemptState] = useState(() => getQuestionAttemptState());
  const [localError, setLocalError] = useState<string | null>(null);
  const [invalidIdentityRejected, setInvalidIdentityRejected] = useState(false);
  const [verifyingLegacy, setVerifyingLegacy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const errorMessage = localError || externalError;

  const handleResetToNameScreen = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      setMatchedName(null);
      setQuestionIndex(0);
      setDaughterAnswer('');
      setPartnerNameAnswer('');
      setFavoriteFoodAnswer('');
      setLocalError(null);
      setInvalidIdentityRejected(false);
      onClearInvalidAccess();
      await onSignOutAll();
    } finally {
      setSigningOut(false);
    }
  };

  const handleSubmitFullName = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInvalidIdentityRejected(false);

    const currentAttemptState = getQuestionAttemptState();
    setAttemptState(currentAttemptState);
    if (currentAttemptState.blocked) {
      return;
    }

    const authorized = matchAuthorizedName(fullNameInput);
    if (!authorized) {
      setInvalidIdentityRejected(true);
      return;
    }

    setMatchedName(authorized);
    setQuestionIndex(0);
    setDaughterAnswer('');
    setPartnerNameAnswer('');
    setFavoriteFoodAnswer('');
  };

  const registerWrongAttempt = (specificPrefix: string) => {
    const nextState = recordFailedQuestionAttempt();
    setAttemptState(nextState);
    if (nextState.blocked) {
      setLocalError(null);
      return;
    }
    const remaining = Math.max(0, MAX_QUESTION_ATTEMPTS - nextState.failedAttempts);
    setLocalError(
      remaining === 1
        ? `${specificPrefix} Atenção: resta apenas 1 tentativa antes do bloqueio de acesso.`
        : `${specificPrefix} Restam ${remaining} tentativas.`
    );
  };

  const handleSubmitQuestionStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedName || loadingAuth) return;
    setLocalError(null);

    const role = getRoleForAuthorizedName(matchedName);

    if (questionIndex === 0) {
      if (!matchesExpectedDaughterName(daughterAnswer)) {
        setDaughterAnswer('');
        registerWrongAttempt('Resposta incorrecta.');
        return;
      }
      setQuestionIndex(1);
      return;
    }

    if (questionIndex === 1) {
      if (!matchesExpectedPartnerName(role, partnerNameAnswer)) {
        setPartnerNameAnswer('');
        registerWrongAttempt('Nome completo incorrecto.');
        return;
      }
      setQuestionIndex(2);
      return;
    }

    if (!matchesExpectedFavoriteFood(favoriteFoodAnswer)) {
      setFavoriteFoodAnswer('');
      registerWrongAttempt('Prato favorito incorrecto.');
      return;
    }

    try {
      await onCompleteNameQuestionsAuth({
        fullName: matchedName,
        daughterName: daughterAnswer,
        partnerName: partnerNameAnswer,
        favoriteFood: favoriteFoodAnswer,
      });
    } catch (err: unknown) {
      setLocalError(
        formatFirebaseAuthError(err, 'Não foi possível concluir a entrada. Tente novamente.')
      );
    }
  };

  const handleSubmitLegacyAssistantQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingAssistantProfile || verifyingLegacy) return;

    setLocalError(null);
    setVerifyingLegacy(true);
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
      setVerifyingLegacy(false);
    }
  };

  // 1. Blocked / Invalid Name Rejection Screen
  const activeInvalidState: InvalidAccessState | null = attemptState.blocked
    ? {
        title: 'ACESSO BLOQUEADO',
        message:
          'Esgotou as 3 tentativas permitidas. O acesso foi bloqueado por segurança por tentativa não autorizada.',
      }
    : invalidIdentityRejected
      ? {
          title: 'NOME INVÁLIDO',
          message: 'Esta identidade não está autorizada a entrar no VAMOS AMOR!.',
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

          {!attemptState.blocked && (
            <button
              type="button"
              disabled={signingOut}
              onClick={handleResetToNameScreen}
              className="va-btn-primary w-full min-h-[48px] py-3.5 px-6 rounded-2xl disabled:opacity-60 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {signingOut ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowLeft className="w-4 h-4" />
              )}
              <span>Voltar</span>
            </button>
          )}
        </motion.div>
      </div>
    );
  }

  // 2. Legacy Assistant Security Question (for previously authenticated session pending verification)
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
              onClick={handleResetToNameScreen}
              className="min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              style={{ color: 'var(--va-text-muted)' }}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair</span>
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
              disabled={verifyingLegacy}
              className="va-btn-primary w-full min-h-[48px] py-3.5 px-6 rounded-2xl disabled:opacity-60 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {verifyingLegacy ? (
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

  // 3. Security Questions Step (after writing authorized Full Name)
  if (matchedName) {
    const role = getRoleForAuthorizedName(matchedName);
    const firstName = matchedName.split(' ')[0];
    const attemptsRemaining = Math.max(0, MAX_QUESTION_ATTEMPTS - attemptState.failedAttempts);

    return (
      <div className="min-h-screen va-canvas flex items-center justify-center p-4 sm:p-6">
        <motion.div
          key={`question-step-${questionIndex}`}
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
              disabled={loadingAuth}
              onClick={() => {
                setMatchedName(null);
                setQuestionIndex(0);
                setDaughterAnswer('');
                setPartnerNameAnswer('');
                setFavoriteFoodAnswer('');
                setLocalError(null);
              }}
              className="min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              style={{ color: 'var(--va-text-muted)' }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Trocar nome</span>
            </button>
          </div>

          <div className="space-y-3">
            <div
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em]"
              style={{ color: 'var(--va-gold)' }}
            >
              <Sparkles className="w-4 h-4" />
              <span>Pergunta {questionIndex + 1} de 3</span>
            </div>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold" style={{ color: 'var(--va-text)' }}>
              Seja bem-vindo, {firstName}! ❤️
            </h1>
            <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
              Responda às perguntas do casal para confirmar a sua identidade.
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
              {attemptsRemaining} de {MAX_QUESTION_ATTEMPTS}
            </span>
          </div>

          {questionIndex > 0 && (
            <div
              className="p-3.5 rounded-2xl border flex items-center gap-2.5 text-sm font-semibold"
              style={{
                backgroundColor: 'var(--va-gold-soft)',
                borderColor: 'var(--va-gold)',
                color: 'var(--va-text)',
              }}
            >
              <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--va-gold)' }} />
              <span>
                {questionIndex === 1
                  ? 'Muito bem! ❤️ Próxima pergunta:'
                  : 'Muito bem! ❤️ Última pergunta:'}
              </span>
            </div>
          )}

          <form onSubmit={handleSubmitQuestionStep} className="space-y-5">
            {questionIndex === 0 && (
              <div className="space-y-2">
                <label
                  htmlFor="question-daughter"
                  className="block text-base font-medium"
                  style={{ color: 'var(--va-text)' }}
                >
                  Qual é o nome da vossa futura filha?
                </label>
                <input
                  id="question-daughter"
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
            )}

            {questionIndex === 1 && (
              <div className="space-y-2">
                <label
                  htmlFor="question-partner-name"
                  className="block text-base font-medium"
                  style={{ color: 'var(--va-text)' }}
                >
                  {role === 'alice'
                    ? 'Qual é o nome completo do seu parceiro?'
                    : 'Qual é o nome completo da sua parceira?'}
                </label>
                <input
                  id="question-partner-name"
                  type="text"
                  required
                  autoFocus
                  autoComplete="off"
                  value={partnerNameAnswer}
                  onChange={(e) => {
                    setPartnerNameAnswer(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder="Escreva o nome completo"
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl border text-sm focus:outline-none"
                  style={{
                    backgroundColor: 'var(--va-surface-soft)',
                    borderColor: 'var(--va-border)',
                    color: 'var(--va-text)',
                  }}
                />
              </div>
            )}

            {questionIndex === 2 && (
              <div className="space-y-2">
                <label
                  htmlFor="question-favorite-food"
                  className="block text-base font-medium"
                  style={{ color: 'var(--va-text)' }}
                >
                  {role === 'alice'
                    ? 'Qual é o prato favorito dele em termos de comida?'
                    : 'Qual é o prato favorito dela em termos de comida?'}
                </label>
                <input
                  id="question-favorite-food"
                  type="text"
                  required
                  autoFocus
                  autoComplete="off"
                  value={favoriteFoodAnswer}
                  onChange={(e) => {
                    setFavoriteFoodAnswer(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder="Escreva o prato favorito"
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl border text-sm focus:outline-none"
                  style={{
                    backgroundColor: 'var(--va-surface-soft)',
                    borderColor: 'var(--va-border)',
                    color: 'var(--va-text)',
                  }}
                />
              </div>
            )}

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

            <div className="flex items-center gap-2.5">
              {questionIndex > 0 && (
                <button
                  type="button"
                  disabled={loadingAuth}
                  onClick={() => {
                    setLocalError(null);
                    setQuestionIndex((prev) => (prev > 0 ? ((prev - 1) as 0 | 1) : 0));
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
              )}
              <button
                type="submit"
                disabled={loadingAuth}
                className="va-btn-primary flex-1 min-h-[48px] py-3.5 px-6 rounded-2xl disabled:opacity-60 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {loadingAuth ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>A verificar acesso...</span>
                  </>
                ) : (
                  <>
                    <span>{questionIndex === 2 ? 'Confirmar e entrar' : 'Prosseguir'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    );
  }

  // 4. Primary Name-Only Entry Screen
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
              Escreva o seu nome completo para continuar.
            </p>
          </div>

          <div className="va-glass-card p-6 sm:p-7 space-y-5">
            <div className="flex items-center gap-2 pb-1">
              <Heart className="w-4 h-4 fill-current" style={{ color: 'var(--va-accent)' }} />
              <h2 className="font-editorial text-2xl font-semibold" style={{ color: 'var(--va-text)' }}>
                Identificação
              </h2>
            </div>

            <form onSubmit={handleSubmitFullName} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="entry-full-name" className="block text-sm font-medium" style={{ color: 'var(--va-text)' }}>
                  Nome completo
                </label>
                <div className="relative">
                  <User
                    className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--va-text-muted)' }}
                  />
                  <input
                    id="entry-full-name"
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
                    className="w-full min-h-[48px] pl-10 pr-4 py-2.5 rounded-2xl border text-sm focus:outline-none"
                    style={{
                      backgroundColor: 'var(--va-surface-soft)',
                      borderColor: 'var(--va-border)',
                      color: 'var(--va-text)',
                    }}
                  />
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
                  De seguida, responderá às perguntas secretas do casal.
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
                disabled={loadingAuth}
                className="va-btn-primary w-full min-h-[48px] px-6 py-3.5 rounded-2xl disabled:opacity-60 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Prosseguir</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          <p className="text-xs leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
            Acesso exclusivo para Ofício &amp; Alice mediante nome completo e perguntas de segurança.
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
              fetchPriority="high"
              decoding="async"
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
